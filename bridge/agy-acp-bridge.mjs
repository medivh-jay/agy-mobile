#!/usr/bin/env node
/**
 * Antigravity ACP WebSocket Bridge (agy acp --stdio <-> WebSocket JSON-RPC 2.0)
 *
 * Usage:
 *   node bridge/agy-acp-bridge.mjs --port 4242 --cwd /path/to/repo [--token secret]
 */

import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { WebSocketServer } from 'ws';

function parseArgs(argv) {
  const opts = {
    port: Number(process.env.ACP_BRIDGE_PORT || 4242),
    host: process.env.ACP_BRIDGE_HOST || '0.0.0.0',
    cwd: process.env.ACP_WORKSPACE || process.cwd(),
    token: process.env.ACP_BRIDGE_TOKEN || '',
    agyBin: process.env.AGY_BIN || 'agy',
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (a === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (a === '--cwd' && argv[i + 1]) opts.cwd = path.resolve(argv[++i]);
    else if (a === '--token' && argv[i + 1]) opts.token = argv[++i];
    else if (a === '--agy' && argv[i + 1]) opts.agyBin = argv[++i];
  }
  return opts;
}

const config = parseArgs(process.argv);

function execGit(args, cwd = config.cwd) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

function parseUnifiedDiff(rawDiff) {
  if (!rawDiff.trim()) return [];
  const files = [];
  const chunks = rawDiff.split(/^diff --git /m).filter(Boolean);

  for (let fIdx = 0; fIdx < chunks.length; fIdx++) {
    const chunk = chunks[fIdx];
    const lines = chunk.split('\n');
    const headerMatch = lines[0]?.match(/a\/(.+?)\s+b\/(.+)/);
    const filePath = headerMatch ? headerMatch[2] : `file-${fIdx}`;

    let additions = 0;
    let deletions = 0;
    let oldNum = 0;
    let newNum = 0;
    const diffLines = [];
    let contextBuffer = [];

    const flushContext = () => {
      if (contextBuffer.length > 6) {
        const head = contextBuffer.slice(0, 2);
        const tail = contextBuffer.slice(-2);
        const middle = contextBuffer.slice(2, -2);
        diffLines.push(...head);
        diffLines.push({
          id: `fold-${fIdx}-${diffLines.length}`,
          type: 'fold',
          content: `... 已折叠 ${middle.length} 行未修改代码 ...`,
          foldedCount: middle.length,
          foldedLines: middle.map((m) => ({
            oldLine: m.oldLine,
            newLine: m.newLine,
            content: m.content,
          })),
        });
        diffLines.push(...tail);
      } else {
        diffLines.push(...contextBuffer);
      }
      contextBuffer = [];
    };

    for (const line of lines.slice(1)) {
      if (line.startsWith('@@')) {
        flushContext();
        const m = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (m) {
          oldNum = Number(m[1]);
          newNum = Number(m[2]);
        }
        continue;
      }
      if (
        line.startsWith('index ') ||
        line.startsWith('--- ') ||
        line.startsWith('+++ ') ||
        line.startsWith('new file mode') ||
        line.startsWith('deleted file mode')
      ) {
        continue;
      }
      if (line.startsWith('+')) {
        flushContext();
        additions++;
        diffLines.push({
          id: `l-${fIdx}-${diffLines.length}`,
          newLine: newNum++,
          type: 'add',
          content: line.slice(1),
        });
      } else if (line.startsWith('-')) {
        flushContext();
        deletions++;
        diffLines.push({
          id: `l-${fIdx}-${diffLines.length}`,
          oldLine: oldNum++,
          type: 'del',
          content: line.slice(1),
        });
      } else if (line.startsWith(' ')) {
        contextBuffer.push({
          id: `l-${fIdx}-${diffLines.length}-${contextBuffer.length}`,
          oldLine: oldNum++,
          newLine: newNum++,
          type: 'context',
          content: line.slice(1),
        });
      }
    }
    flushContext();

    files.push({
      id: `diff-${fIdx}-${filePath}`,
      path: filePath,
      additions,
      deletions,
      lines: diffLines,
    });
  }

  return files;
}

async function listWorkspaceFiles(rootDir, maxDepth = 2) {
  const result = [];
  const statusRes = await execGit(['status', '--porcelain'], rootDir);
  const statusMap = new Map();
  for (const row of statusRes.stdout.split('\n')) {
    if (!row.trim()) continue;
    const code = row.slice(0, 2).trim();
    const rel = row.slice(3).trim();
    statusMap.set(rel, code === '??' ? 'untracked' : 'modified');
  }

  async function walk(dir, depth, relPrefix) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'android' || ent.name === 'ios') {
        continue;
      }
      const relPath = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      result.push({
        id: `f-${relPath}`,
        path: relPath,
        name: ent.name,
        type: ent.isDirectory() ? 'dir' : 'file',
        depth,
        gitStatus: statusMap.get(relPath),
      });
      if (ent.isDirectory()) {
        await walk(path.join(dir, ent.name), depth + 1, relPath);
      }
    }
  }

  await walk(rootDir, 0, '');
  return result.slice(0, 120);
}

async function handleBridgeRpc(req, ws) {
  const sendResult = (result) => {
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }));
  };
  const sendError = (code, message) => {
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: req.id, error: { code, message } }));
  };

  try {
    switch (req.method) {
      case 'bridge.ping': {
        sendResult({ pong: true, serverTime: Date.now(), cwd: config.cwd });
        return;
      }
      case 'bridge.workspace.info': {
        const branchRes = await execGit(['rev-parse', '--abbrev-ref', 'HEAD']);
        const statusRes = await execGit(['status', '--porcelain']);
        const dirtyCount = statusRes.stdout.split('\n').filter(Boolean).length;
        sendResult({
          id: `ws-${path.basename(config.cwd)}`,
          name: path.basename(config.cwd),
          cwd: config.cwd,
          branch: branchRes.ok ? branchRes.stdout.trim() : 'main',
          dirtyCount,
        });
        return;
      }
      case 'bridge.files.list': {
        const files = await listWorkspaceFiles(config.cwd);
        sendResult({ files });
        return;
      }
      case 'bridge.files.create': {
        const rel = String(req.params?.fileName || '').replace(/^\/+/, '');
        if (!rel || rel.includes('..')) {
          sendError(-32602, 'Invalid file path');
          return;
        }
        const full = path.join(config.cwd, rel);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, '', { flag: 'wx' }).catch(() => undefined);
        sendResult({ created: rel });
        return;
      }
      case 'bridge.git.diff': {
        const diffRes = await execGit(['diff', '--no-color']);
        const files = parseUnifiedDiff(diffRes.stdout);
        sendResult({ files });
        return;
      }
      case 'bridge.git.commit': {
        const message = String(req.params?.message || 'chore: update via agy-mobile');
        await execGit(['add', '-A']);
        const commitRes = await execGit(['commit', '-m', message]);
        if (!commitRes.ok) {
          sendError(-32001, commitRes.stderr || commitRes.stdout || 'Git commit failed');
          return;
        }
        sendResult({ ok: true, output: commitRes.stdout.trim() });
        return;
      }
      case 'bridge.terminal.exec': {
        const command = String(req.params?.command || '').trim();
        if (!command) {
          sendError(-32602, 'Empty command');
          return;
        }
        const child = spawn('bash', ['-lc', command], { cwd: config.cwd });
        let combined = '';
        const pushLine = (stream, chunk) => {
          const text = chunk.toString('utf8');
          combined += text;
          for (const line of text.split('\n')) {
            if (!line) continue;
            ws.send(
              JSON.stringify({
                jsonrpc: '2.0',
                method: 'bridge.terminal.output',
                params: { stream, text: line },
              }),
            );
          }
        };
        child.stdout.on('data', (d) => pushLine('stdout', d));
        child.stderr.on('data', (d) => pushLine('stderr', d));
        child.on('close', (code) => {
          sendResult({ exitCode: code ?? 0, output: combined });
        });
        return;
      }
      default:
        sendError(-32601, `Unknown bridge method: ${req.method}`);
    }
  } catch (err) {
    sendError(-32603, err instanceof Error ? err.message : String(err));
  }
}

const wss = new WebSocketServer({ host: config.host, port: config.port, path: '/acp' });

wss.on('listening', () => {
  console.log(`[agy-acp-bridge] Listening on ws://${config.host}:${config.port}/acp`);
  console.log(`[agy-acp-bridge] Workspace CWD: ${config.cwd}`);
  console.log(`[agy-acp-bridge] ACP binary: ${config.agyBin} acp --stdio`);
});

wss.on('connection', (ws, req) => {
  if (config.token) {
    const url = new URL(req.url || '/acp', 'http://localhost');
    const supplied = url.searchParams.get('token') || req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (supplied !== config.token) {
      ws.close(4001, 'Unauthorized');
      return;
    }
  }

  console.log('[agy-acp-bridge] Client connected, spawning agy acp --stdio');
  const agy = spawn(config.agyBin, ['acp', '--stdio'], {
    cwd: config.cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const rl = readline.createInterface({ input: agy.stdout });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (ws.readyState === ws.OPEN) {
      ws.send(trimmed);
    }
  });

  agy.stderr.on('data', (chunk) => {
    const text = chunk.toString('utf8').trim();
    if (!text) return;
    if (ws.readyState === ws.OPEN) {
      ws.send(
        JSON.stringify({
          jsonrpc: '2.0',
          method: 'bridge.terminal.output',
          params: { stream: 'stderr', text },
        }),
      );
    }
  });

  agy.on('exit', (code) => {
    console.log(`[agy-acp-bridge] agy acp exited with code ${code}`);
    if (ws.readyState === ws.OPEN) {
      ws.send(
        JSON.stringify({
          jsonrpc: '2.0',
          method: 'bridge.terminal.output',
          params: { stream: 'sys', text: `agy acp 进程已退出（code=${code}）` },
        }),
      );
    }
  });

  ws.on('message', (raw) => {
    const text = raw.toString('utf8').trim();
    if (!text) return;
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed.method === 'string' && parsed.method.startsWith('bridge.')) {
        handleBridgeRpc(parsed, ws);
        return;
      }
    } catch {
      // Forward raw line
    }
    if (agy.stdin.writable) {
      agy.stdin.write(`${text}\n`);
    }
  });

  ws.on('close', () => {
    console.log('[agy-acp-bridge] Client disconnected, closing agy acp');
    rl.close();
    agy.kill('SIGTERM');
  });
});

import {
  ACP_HOST_PYTHON_SCRIPT,
  ACP_HOST_VERSION,
  buildPersistentAcpShellSnippet,
} from './acpHostScript';
import {
  getActiveSshConfig,
  runSshCommand,
  SSH_VIRTUAL_AGENT_ID,
  SSH_VIRTUAL_BASE_URL,
} from './sshClient';
import {
  AcpLaunchOptions,
  AgyConversationItem,
  AgyCustomizationItem,
  AgyPluginItem,
  ArtifactItem,
  BackgroundTaskItem,
  CoderAgyProbeResult,
  CoderWorkspaceItem,
  DiffFile,
  DiffLine,
  FilePreviewResult,
  GitCommitItem,
  McpTool,
  ModelFamilyOption,
  QuotaGroup,
  ScheduleItem,
  SessionTokenUsage,
  StreamEvent,
  SwarmWorkerItem,
  ThinkingEffort,
  WorkspaceFileNode,
  WorkspaceProject,
} from '../types/acp';

// React Native's WebSocket constructor accepts a 3rd options argument `{ headers }`
type RNWebSocketConstructor = new (
  url: string,
  protocols?: string | string[],
  options?: { headers?: Record<string, string> },
) => WebSocket;

export function normalizeCoderBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function toCoderWsUrl(baseUrl: string, pathAndQuery: string): string {
  const normalized = normalizeCoderBaseUrl(baseUrl);
  const wsBase = normalized.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  return `${wsBase}${pathAndQuery}`;
}

export function stripAnsi(input: string): string {
  // Remove ANSI escape sequences and carriage returns
  return input
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\x1B\][^\x07]*\x07/g, '')
    .replace(/\r/g, '');
}

export async function loginCoderWithPassword(
  baseUrl: string,
  email: string,
  password: string,
): Promise<string> {
  const url = `${normalizeCoderBaseUrl(baseUrl)}/api/v2/users/login`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.session_token) {
    throw new Error(data?.message || `Coder 登录失败 (HTTP ${res.status})`);
  }
  return String(data.session_token);
}

export async function listCoderWorkspaces(
  baseUrl: string,
  token: string,
): Promise<CoderWorkspaceItem[]> {
  const url = `${normalizeCoderBaseUrl(baseUrl)}/api/v2/workspaces?q=owner%3Ame`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Coder-Session-Token': token.trim(),
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `拉取 Coder Workspaces 失败 (HTTP ${res.status})`);
  }

  const data = await res.json();
  const list = Array.isArray(data?.workspaces) ? data.workspaces : [];

  return list.map((ws: Record<string, unknown>) => {
    const latestBuild = (ws.latest_build ?? {}) as Record<string, unknown>;
    const resources = Array.isArray(latestBuild.resources)
      ? (latestBuild.resources as Record<string, unknown>[])
      : [];

    let primaryAgent: Record<string, unknown> | undefined;
    for (const r of resources) {
      const agents = Array.isArray(r.agents) ? (r.agents as Record<string, unknown>[]) : [];
      if (agents.length > 0) {
        primaryAgent = agents[0];
        break;
      }
    }

    return {
      id: String(ws.id ?? ''),
      name: String(ws.name ?? 'workspace'),
      ownerName: String(ws.owner_name ?? 'me'),
      templateName: String(ws.template_display_name ?? ws.template_name ?? 'Coder'),
      buildStatus: String(latestBuild.status ?? 'unknown'),
      agentId: primaryAgent?.id ? String(primaryAgent.id) : undefined,
      agentName: primaryAgent?.name ? String(primaryAgent.name) : undefined,
      agentStatus: primaryAgent?.status ? String(primaryAgent.status) : undefined,
      directory: primaryAgent?.directory ? String(primaryAgent.directory) : undefined,
    };
  });
}

export async function startCoderWorkspace(
  baseUrl: string,
  token: string,
  workspaceId: string,
): Promise<void> {
  const url = `${normalizeCoderBaseUrl(baseUrl)}/api/v2/workspaces/${encodeURIComponent(workspaceId)}/builds`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Coder-Session-Token': token.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ transition: 'start' }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `启动 Workspace 失败 (HTTP ${res.status})`);
  }
}

export function encodeUtf8(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    try {
      return new TextEncoder().encode(str);
    } catch {
      // fall through
    }
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let codePoint = str.charCodeAt(i);
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

export function decodeWsData(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) {
    const bytes = new Uint8Array(data);
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('utf-8').decode(bytes);
      } catch {
        // fall through to manual UTF-8 decoder
      }
    }
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      if (c < 0x80) {
        out += String.fromCharCode(c);
      } else if (c >= 0xc0 && c < 0xe0 && i + 1 < bytes.length) {
        out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[++i] & 0x3f));
      } else if (c >= 0xe0 && c < 0xf0 && i + 2 < bytes.length) {
        out += String.fromCharCode(
          ((c & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f),
        );
      } else if (c >= 0xf0 && i + 3 < bytes.length) {
        const cp =
          (((c & 0x07) << 18) |
            ((bytes[++i] & 0x3f) << 12) |
            ((bytes[++i] & 0x3f) << 6) |
            (bytes[++i] & 0x3f)) -
          0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      }
    }
    return out;
  }
  return '';
}

export function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildCoderPtyHeaders(baseUrl: string, token: string): Record<string, string> {
  const cleanToken = token.trim();
  const origin = normalizeCoderBaseUrl(baseUrl);
  return {
    'Coder-Session-Token': cleanToken,
    Cookie: `coder_session_token=${cleanToken}`,
    Origin: origin,
  };
}

export async function ensureRemoteAcpHostScript(
  baseUrl: string,
  token: string,
  agentId: string,
): Promise<void> {
  const bytes = encodeUtf8(ACP_HOST_PYTHON_SCRIPT);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }
  const script =
    `mkdir -p "$HOME/.cache/agy-mobile"; ` +
    `if ! grep -q 'acp host daemon (${ACP_HOST_VERSION})' "$HOME/.cache/agy-mobile/acp_host.py" 2>/dev/null; then ` +
    `printf '%s' '${b64}' | base64 -d > "$HOME/.cache/agy-mobile/acp_host.py" && chmod +x "$HOME/.cache/agy-mobile/acp_host.py"; ` +
    `fi; echo "__HOST_OK__"`;
  await runCoderPtyCommand(baseUrl, token, agentId, script, 12000);
}

export function buildCoderAcpPtyUrl(
  baseUrl: string,
  agentId: string,
  agyBin: string,
  cwd?: string,
  bypassPermissions = false,
  launchOptions?: AcpLaunchOptions,
  autoApprove = false,
): string {
  const snippet = buildPersistentAcpShellSnippet(
    agyBin,
    cwd,
    bypassPermissions,
    launchOptions,
    autoApprove,
  );
  const inner = `stty -echo raw 2>/dev/null; ${snippet}`;
  const cmd = `bash -lc '${inner.replace(/'/g, "'\\''")}'`;
  const reconnect = generateUuidV4();
  const query = `reconnect=${encodeURIComponent(reconnect)}&width=240&height=40&command=${encodeURIComponent(cmd)}`;
  return toCoderWsUrl(baseUrl, `/api/v2/workspaceagents/${encodeURIComponent(agentId)}/pty?${query}`);
}

export function buildCoderFileDownloadPtyUrl(
  baseUrl: string,
  agentId: string,
  absPath: string,
): string {
  const safePath = absPath.replace(/'/g, "'\\''");
  const inner = `stty -echo raw 2>/dev/null; printf '__DL_S__'; (base64 -w0 '${safePath}' 2>/dev/null || base64 '${safePath}'); printf '__DL_E__'`;
  const cmd = `sh -c '${inner.replace(/'/g, "'\\''")}'`;
  const reconnect = generateUuidV4();
  const query = `reconnect=${encodeURIComponent(reconnect)}&width=240&height=40&command=${encodeURIComponent(cmd)}`;
  return toCoderWsUrl(baseUrl, `/api/v2/workspaceagents/${encodeURIComponent(agentId)}/pty?${query}`);
}

export function runCoderPtyCommand(
  baseUrl: string,
  token: string,
  agentId: string,
  shellScript: string,
  timeoutMs = 15000,
): Promise<string> {
  // Unified remote command transport: transparently route to native SSH when connected via SSH!
  if (agentId === SSH_VIRTUAL_AGENT_ID || baseUrl === SSH_VIRTUAL_BASE_URL) {
    const sshCfg = getActiveSshConfig();
    if (!sshCfg) return Promise.reject(new Error('未配置活跃的 SSH 连接'));
    return runSshCommand(sshCfg, shellScript, timeoutMs);
  }

  return new Promise((resolve, reject) => {
    const startMarker = '__AGY_PTY_START__';
    const eofMarker = '__AGY_PTY_EOF__';
    const reconnect = generateUuidV4();
    const query = `reconnect=${encodeURIComponent(reconnect)}&width=240&height=40&command=${encodeURIComponent('bash --norc --noprofile')}`;
    const url = toCoderWsUrl(
      baseUrl,
      `/api/v2/workspaceagents/${encodeURIComponent(agentId)}/pty?${query}`,
    );

    const WS = WebSocket as unknown as RNWebSocketConstructor;
    const ws = new WS(url, undefined, {
      headers: buildCoderPtyHeaders(baseUrl, token),
    });
    ws.binaryType = 'arraybuffer';

    let buffer = '';
    let settled = false;
    let opened = false;
    let commandSent = false;

    const extractResult = (raw: string): string => {
      const cleaned = stripAnsi(raw);
      const startIdx = cleaned.indexOf(startMarker);
      if (startIdx < 0) return cleaned.trim();
      const afterStart = cleaned.slice(startIdx + startMarker.length);
      const endIdx = afterStart.indexOf(eofMarker);
      return (endIdx >= 0 ? afterStart.slice(0, endIdx) : afterStart).trim();
    };

    const sendCommandOnce = () => {
      if (commandSent || settled || ws.readyState !== WebSocket.OPEN) return;
      commandSent = true;
      // Split markers with quotes so PTY echo never matches the literal marker
      const oneLine = [
        'stty -echo 2>/dev/null',
        `printf '\\n__AGY''_PTY_START__\\n'`,
        shellScript.replace(/\n+/g, '; '),
        `printf '\\n__AGY''_PTY_EOF__\\n'`,
        'exit 0',
      ].join('; ');
      ws.send(encodeUtf8(JSON.stringify({ data: `${oneLine}\r` })));
    };

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(fallbackSendTimer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (err) {
        reject(err);
      } else {
        resolve(extractResult(buffer));
      }
    };

    const timer = setTimeout(() => {
      finish(buffer.length > 0 ? undefined : new Error('Coder PTY 命令超时'));
    }, timeoutMs);

    // Fallback in case the shell produces no initial prompt
    let fallbackSendTimer: ReturnType<typeof setTimeout> | undefined;

    ws.onopen = () => {
      opened = true;
      fallbackSendTimer = setTimeout(() => sendCommandOnce(), 800);
    };

    ws.onmessage = (event) => {
      const chunk = decodeWsData(event.data);
      if (chunk) buffer += chunk;

      // Wait until bash prints its initial prompt before writing stdin
      if (!commandSent && buffer.length > 0) {
        clearTimeout(fallbackSendTimer);
        setTimeout(() => sendCommandOnce(), 120);
      }

      const cleaned = stripAnsi(buffer);
      const sIdx = cleaned.indexOf(startMarker);
      if (sIdx >= 0 && cleaned.indexOf(eofMarker, sIdx + startMarker.length) >= 0) {
        finish();
      }
    };

    ws.onerror = (ev) => {
      const detail = (ev as unknown as { message?: string })?.message;
      finish(new Error(detail ? `Coder PTY 连接失败: ${detail}` : 'Coder PTY WebSocket 连接失败'));
    };

    ws.onclose = (ev) => {
      if (!opened && !buffer) {
        finish(new Error(`Coder PTY 握手被拒绝 (code=${ev.code}${ev.reason ? `, ${ev.reason}` : ''})`));
      } else {
        finish();
      }
    };
  });
}

export async function scanWorkspaceForAgy(
  baseUrl: string,
  token: string,
  agentId: string,
  preferredDir?: string,
): Promise<CoderAgyProbeResult> {
  const cdCmd = preferredDir ? `cd '${preferredDir.replace(/'/g, "'\\''")}' 2>/dev/null || true` : '';
  const probeScript = [
    'export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.bun/bin:$HOME/.npm-global/bin:$HOME/.volta/bin:$HOME/.asdf/shims:$PATH"',
    cdCmd,
    'AGY_BIN=$(command -v agy 2>/dev/null || true)',
    'if [ -z "$AGY_BIN" ]; then for p in "$HOME/.local/bin/agy" "$HOME/bin/agy" "/opt/homebrew/bin/agy" "/usr/local/bin/agy" "$HOME/.npm-global/bin/agy" "$HOME/.bun/bin/agy" "$HOME/.volta/bin/agy" $HOME/.nvm/versions/node/*/bin/agy; do if [ -x "$p" ]; then AGY_BIN="$p"; break; fi; done; fi',
    'echo "__AGY_BIN__=$AGY_BIN"',
    'if [ -n "$AGY_BIN" ]; then echo "__AGY_VER__=$($AGY_BIN --version 2>/dev/null | head -n1)"; fi',
    'echo "__CWD__=$(pwd)"',
    'echo "__BRANCH__=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")"',
  ]
    .filter(Boolean)
    .join('\n');

  const output = await runCoderPtyCommand(baseUrl, token, agentId, probeScript, 15000);
  const getField = (key: string) => {
    const match = output.match(new RegExp(`^__${key}__=(.*)$`, 'm'));
    return match ? match[1].trim() : '';
  };

  const agyBin = getField('AGY_BIN');
  const agyVersion = getField('AGY_VER');
  const cwd = getField('CWD');
  const branch = getField('BRANCH');

  return {
    found: Boolean(agyBin),
    agyBin: agyBin || undefined,
    agyVersion: agyVersion || undefined,
    cwd: cwd || preferredDir || undefined,
    branch: branch || undefined,
    error: !agyBin ? (output ? output.slice(0, 120) : 'PTY 无返回输出') : undefined,
    scannedAt: new Date().toTimeString().slice(0, 8),
  };
}

export function parseUnifiedDiffText(rawDiff: string): DiffFile[] {
  if (!rawDiff || !rawDiff.includes('diff --git ')) return [];
  const files: DiffFile[] = [];
  // Drop any preamble/PTY noise before the first real `diff --git ` header
  const firstIdx = rawDiff.search(/^diff --git /m);
  if (firstIdx < 0) return [];
  const chunks = rawDiff
    .slice(firstIdx)
    .split(/^diff --git /m)
    .filter((c) => c.trim().length > 0);

  for (let fIdx = 0; fIdx < chunks.length; fIdx++) {
    const lines = chunks[fIdx].split('\n');
    const headerMatch = lines[0]?.match(/^a\/(.+?)\s+b\/(.+)/);
    if (!headerMatch) continue;
    const filePath = headerMatch[2].trim();
    if (!filePath) continue;

    let additions = 0;
    let deletions = 0;
    let oldNum = 0;
    let newNum = 0;
    const diffLines: DiffLine[] = [];
    let ctxBuf: DiffLine[] = [];

    const flushCtx = () => {
      if (ctxBuf.length > 6) {
        const head = ctxBuf.slice(0, 2);
        const tail = ctxBuf.slice(-2);
        const mid = ctxBuf.slice(2, -2);
        diffLines.push(...head);
        diffLines.push({
          id: `fold-${fIdx}-${diffLines.length}`,
          type: 'fold',
          content: `... 已折叠 ${mid.length} 行未修改代码 ...`,
          foldedCount: mid.length,
          foldedLines: mid.map((m) => ({
            oldLine: m.oldLine ?? 0,
            newLine: m.newLine ?? 0,
            content: m.content,
          })),
        });
        diffLines.push(...tail);
      } else {
        diffLines.push(...ctxBuf);
      }
      ctxBuf = [];
    };

    for (const line of lines.slice(1)) {
      if (line.startsWith('@@')) {
        flushCtx();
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
        flushCtx();
        additions++;
        diffLines.push({
          id: `l-${fIdx}-${diffLines.length}`,
          newLine: newNum++,
          type: 'add',
          content: line.slice(1),
        });
      } else if (line.startsWith('-')) {
        flushCtx();
        deletions++;
        diffLines.push({
          id: `l-${fIdx}-${diffLines.length}`,
          oldLine: oldNum++,
          type: 'del',
          content: line.slice(1),
        });
      } else if (line.startsWith(' ')) {
        ctxBuf.push({
          id: `l-${fIdx}-${diffLines.length}-${ctxBuf.length}`,
          oldLine: oldNum++,
          newLine: newNum++,
          type: 'context',
          content: line.slice(1),
        });
      }
    }
    flushCtx();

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

export async function fetchCoderGitDiff(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd?: string,
): Promise<DiffFile[]> {
  const cdCmd = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, `${cdCmd}git diff --no-color`, 12000);
  return parseUnifiedDiffText(raw);
}

export async function fetchCoderWorkspaceFiles(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd?: string,
): Promise<WorkspaceFileNode[]> {
  const cdCmd = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
  const script = `${cdCmd}git status --porcelain 2>/dev/null | sed 's/^/__GIT__ /'; find . -maxdepth 2 -not -path '*/.*' -not -path './node_modules*' -not -path './android*' -not -path './ios*' | sed 's|^\\./||' | sort | head -n 80`;
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, script, 12000);

  const gitStatusMap = new Map<string, 'modified' | 'untracked'>();
  const nodes: WorkspaceFileNode[] = [];

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === '.') continue;
    if (trimmed.startsWith('__GIT__ ')) {
      const rest = trimmed.slice(8);
      const code = rest.slice(0, 2).trim();
      const file = rest.slice(3).trim();
      if (file) gitStatusMap.set(file, code === '??' ? 'untracked' : 'modified');
      continue;
    }
    const parts = trimmed.split('/');
    const name = parts[parts.length - 1];
    const depth = Math.max(0, parts.length - 1);
    const isLikelyDir = !name.includes('.') && depth === 0;
    nodes.push({
      id: `cf-${trimmed}`,
      path: trimmed,
      name,
      type: isLikelyDir ? 'dir' : 'file',
      depth,
      gitStatus: gitStatusMap.get(trimmed),
    });
  }

  return nodes;
}

export async function scanAntigravityProjects(
  baseUrl: string,
  token: string,
  agentId: string,
  coderWorkspaceId: string,
  agyVersion?: string,
): Promise<{ projects: WorkspaceProject[]; dailyTokens: Record<string, number> }> {
  // Read Antigravity's native project categories, conversations & daily token usage (read-only)
  const pyCode = [
    'import glob, json, os, sqlite3, subprocess',
    'daily = {}',
    'for tp in glob.glob(os.path.expanduser("~/.gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl")):',
    '  try:',
    '    with open(tp, "r", encoding="utf-8", errors="ignore") as f:',
    '      for line in f:',
    '        if "PLANNER_RESPONSE" not in line: continue',
    '        try: o = json.loads(line)',
    '        except Exception: continue',
    '        day = str(o.get("created_at") or "")[:10]',
    '        if len(day) == 10:',
    '          daily[day] = daily.get(day, 0) + int(o.get("input_tokens") or 0) + int(o.get("output_tokens") or 0)',
    '  except Exception: pass',
    'db = os.path.expanduser("~/.gemini/antigravity-cli/conversation_summaries.db")',
    'out = []',
    'if os.path.exists(db):',
    '  conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)',
    '  cur = conn.cursor()',
    '  rows = cur.execute("""SELECT cs.project_id, COALESCE(MAX(f.project), ""), cs.workspace_uris, cs.conversation_id, cs.title, cs.preview, cs.step_count, cs.not_fully_idle, cs.last_modified_time FROM conversation_summaries cs LEFT JOIN conversations_fts f ON f.conversation_id = cs.conversation_id AND f.chunk_index = -1 GROUP BY cs.conversation_id ORDER BY cs.last_modified_time DESC""").fetchall()',
    '  groups = {}',
    '  for pid, pname, uris_raw, cid, title, preview, steps, active, mtime in rows:',
    '    pid = pid or "default-cli-project"',
    '    cwd = ""',
    '    try:',
    '      u = json.loads(uris_raw or "[]")',
    '      if u and isinstance(u[0], str): cwd = u[0].replace("file://", "")',
    '    except Exception: pass',
    '    g = groups.get(pid)',
    '    if not g:',
    '      name = pname.strip() if pname and pname.strip() else (os.path.basename(cwd.rstrip("/")) if cwd else pid)',
    '      if pid == "default-cli-project" and not pname.strip(): name = "CLI Project"',
    '      g = {"projectId": pid, "name": name, "cwd": cwd, "count": 0, "active": 0, "latestId": cid, "latestTitle": (title or preview or "(未命名对话)")[:60], "steps": 0, "conversations": []}',
    '      groups[pid] = g',
    '    g["count"] += 1',
    '    if active: g["active"] += 1',
    '    g["steps"] += int(steps or 0)',
    '    if len(g["conversations"]) < 15:',
    '      g["conversations"].append({"id": cid, "projectId": pid, "title": (title or preview or "(未命名对话)")[:70], "preview": (preview or "")[:90], "stepCount": int(steps or 0), "isActive": bool(active), "lastModified": str(mtime or "")[:16].replace("T", " "), "cwd": cwd})',
    '    if not g["cwd"] and cwd: g["cwd"] = cwd',
    '    if pname and pname.strip() and g["name"] == pid: g["name"] = pname.strip()',
    '  for g in groups.values():',
    '    branch = ""',
    '    if g["cwd"] and os.path.isdir(g["cwd"]):',
    '      try: branch = subprocess.check_output(["git", "-C", g["cwd"], "rev-parse", "--abbrev-ref", "HEAD"], stderr=subprocess.DEVNULL, text=True).strip()',
    '      except Exception: pass',
    '    g["branch"] = branch or "agy"',
    '    out.append(g)',
    'print("__AGY_PROJS__" + json.dumps({"projects": out, "dailyTokens": daily}, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    15000,
  );

  const markerLine = raw.split('\n').find((l) => l.includes('__AGY_PROJS__'));
  if (!markerLine) {
    const fallback = await scanCoderProjects(baseUrl, token, agentId, coderWorkspaceId, agyVersion);
    return { projects: fallback, dailyTokens: {} };
  }

  try {
    const jsonText = markerLine.slice(markerLine.indexOf('__AGY_PROJS__') + '__AGY_PROJS__'.length).trim();
    const payload = JSON.parse(jsonText) as {
      projects: {
        projectId: string;
        name: string;
        cwd: string;
        branch: string;
        count: number;
        active: number;
        latestId: string;
        latestTitle: string;
        steps: number;
        conversations: AgyConversationItem[];
      }[];
      dailyTokens: Record<string, number>;
    };

    const parsed = payload.projects ?? [];
    const dailyTokens = payload.dailyTokens ?? {};

    if (parsed.length === 0) {
      const fallback = await scanCoderProjects(baseUrl, token, agentId, coderWorkspaceId, agyVersion);
      return { projects: fallback, dailyTokens };
    }

    const projects: WorkspaceProject[] = parsed.map((p) => ({
      id: `agyproj-${coderWorkspaceId}-${p.projectId}`,
      name: p.name,
      subtitle: p.latestTitle || `${p.count} 个对话`,
      cwd: p.cwd || '/home/coder',
      branch: p.branch || 'agy',
      activeWorkers: p.active > 0 ? p.active : p.count,
      status: p.active > 0 ? 'active' : 'idle',
      icon: p.projectId === 'default-cli-project' ? 'database' : 'code',
      tokensUsed: p.steps * 100,
      health: 100,
      sessionId: p.latestId,
      coderWorkspaceId,
      coderAgentId: agentId,
      coderBuildStatus: 'running',
      agyVersion,
      agyProjectId: p.projectId,
      conversationCount: p.count,
      latestConversationId: p.latestId,
      latestConversationTitle: p.latestTitle,
      conversations: p.conversations ?? [],
    }));
    return { projects, dailyTokens };
  } catch {
    const fallback = await scanCoderProjects(baseUrl, token, agentId, coderWorkspaceId, agyVersion);
    return { projects: fallback, dailyTokens: {} };
  }
}

export async function createCoderProjectDir(
  baseUrl: string,
  token: string,
  agentId: string,
  projectName: string,
): Promise<{ name: string; cwd: string; branch: string }> {
  const safeName = projectName.trim().replace(/[^a-zA-Z0-9._-]/g, '-');
  if (!safeName) throw new Error('请输入合法的项目名称');
  const script = `mkdir -p "$HOME/projects/${safeName}" && cd "$HOME/projects/${safeName}" && ([ -d .git ] || git init -q) && echo "__NEW_CWD__=$(pwd)" && echo "__NEW_BR__=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo main)"`;
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, script, 12000);
  const cwd = raw.match(/__NEW_CWD__=(.*)/)?.[1]?.trim() || `/home/coder/projects/${safeName}`;
  const branch = raw.match(/__NEW_BR__=(.*)/)?.[1]?.trim() || 'main';
  return { name: safeName, cwd, branch };
}

export interface RemoteDirEntry {
  name: string;
  path: string;
  isGit: boolean;
}

export async function listRemoteDirectories(
  baseUrl: string,
  token: string,
  agentId: string,
  targetPath?: string,
): Promise<{ currentPath: string; parentPath: string | null; dirs: RemoteDirEntry[] }> {
  const safePath = (targetPath || '$HOME').replace(/'/g, "'\\''");
  const pyCode = [
    'import json, os',
    `raw = "${safePath}"`,
    'cur = os.path.abspath(os.path.expanduser(raw if raw != "$HOME" else "~"))',
    'if not os.path.isdir(cur): cur = os.path.expanduser("~")',
    'parent = os.path.dirname(cur) if cur != "/" else None',
    'dirs = []',
    'try:',
    '  for name in sorted(os.listdir(cur)):',
    '    if name.startswith(".") or name == "node_modules": continue',
    '    full = os.path.join(cur, name)',
    '    if os.path.isdir(full):',
    '      dirs.append({"name": name, "path": full, "isGit": os.path.isdir(os.path.join(full, ".git"))})',
    'except Exception: pass',
    'print("__DIR_LIST__" + json.dumps({"currentPath": cur, "parentPath": parent, "dirs": dirs[:80]}, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__DIR_LIST__'));
  if (!line) {
    return { currentPath: targetPath || '/home/coder', parentPath: '/', dirs: [] };
  }
  const jsonStr = line.slice(line.indexOf('__DIR_LIST__') + '__DIR_LIST__'.length).trim();
  return JSON.parse(jsonStr);
}

export async function createRemoteDirectory(
  baseUrl: string,
  token: string,
  agentId: string,
  parentDir: string,
  folderName: string,
): Promise<string> {
  const safeName = folderName.trim().replace(/[/\\]/g, '-');
  if (!safeName || safeName === '.' || safeName === '..') {
    throw new Error('文件夹名称不合法');
  }
  const fullPath = `${parentDir.replace(/\/+$/, '')}/${safeName}`;
  const escaped = fullPath.replace(/'/g, "'\\''");
  await runCoderPtyCommand(baseUrl, token, agentId, `mkdir -p '${escaped}'`, 10000);
  return fullPath;
}

export async function inspectRemoteProjectDir(
  baseUrl: string,
  token: string,
  agentId: string,
  dirPath: string,
): Promise<{ name: string; cwd: string; branch: string }> {
  const escaped = dirPath.replace(/'/g, "'\\''");
  const script = `cd '${escaped}' && echo "__P_CWD__=$(pwd)" && echo "__P_BR__=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo local)"`;
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, script, 10000);
  const cwd = raw.match(/__P_CWD__=(.*)/)?.[1]?.trim() || dirPath;
  const branch = raw.match(/__P_BR__=(.*)/)?.[1]?.trim() || 'local';
  const parts = cwd.replace(/\/+$/, '').split('/');
  const name = parts[parts.length - 1] || 'project';
  return { name, cwd, branch };
}

export async function readRemoteFileContent(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  relPath: string,
): Promise<string> {
  const safeCwd = (cwd || '/home/coder').replace(/'/g, "'\\''");
  const safeRel = relPath.replace(/^\/+/, '').replace(/'/g, "'\\''");
  const script = `cd '${safeCwd}' 2>/dev/null; head -c 24000 '${safeRel}' 2>&1`;
  return runCoderPtyCommand(baseUrl, token, agentId, script, 12000);
}

export interface RemoteFileStatResult {
  absPath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export async function statRemoteFile(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  relPath: string,
): Promise<RemoteFileStatResult> {
  const safeCwd = (cwd || '/home/coder').replace(/'/g, "'\\''");
  const pyCode = [
    'import json, mimetypes, os, sys',
    `target = os.path.abspath(os.path.join(${JSON.stringify(cwd || '/home/coder')}, ${JSON.stringify(relPath.replace(/^\/+/, ''))}))`,
    'if not os.path.isfile(target):',
    '  print("__STAT_ERR__文件不存在或不是普通文件")',
    '  sys.exit(0)',
    'mime, _ = mimetypes.guess_type(target)',
    'print("__STAT_OK__" + json.dumps({"absPath": target, "fileName": os.path.basename(target), "mimeType": mime or "application/octet-stream", "sizeBytes": os.path.getsize(target)}, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `cd '${safeCwd}' 2>/dev/null; echo '${b64}' | base64 -d | python3`,
    12000,
  );
  const errMatch = raw.match(/__STAT_ERR__(.*)/);
  if (errMatch) throw new Error(errMatch[1].trim());
  const okMatch = raw.match(/__STAT_OK__(.*)/);
  if (okMatch) {
    return JSON.parse(okMatch[1].trim()) as RemoteFileStatResult;
  }
  // Fallback without python3
  const cleanRel = relPath.replace(/^\/+/, '');
  const absPath = `${(cwd || '/home/coder').replace(/\/+$/, '')}/${cleanRel}`;
  return {
    absPath,
    fileName: cleanRel.split('/').pop() || 'download',
    mimeType: 'application/octet-stream',
    sizeBytes: -1,
  };
}

export async function readRemoteFileChunkBase64(
  baseUrl: string,
  token: string,
  agentId: string,
  absPath: string,
  offset: number,
  length: number,
): Promise<{ base64: string; eof: boolean }> {
  const pyCode = [
    'import base64, os',
    `p = ${JSON.stringify(absPath)}`,
    `off = ${Math.max(0, Math.floor(offset))}`,
    `ln = ${Math.max(1, Math.floor(length))}`,
    'with open(p, "rb") as f:',
    '  f.seek(off)',
    '  chunk = f.read(ln)',
    '  eof = len(chunk) < ln',
    'print("__CHK_EOF__" + ("1" if eof else "0"))',
    'print("__CHK_START__")',
    'print(base64.b64encode(chunk).decode("ascii"))',
    'print("__CHK_END__")',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    25000,
  );
  const startIdx = raw.indexOf('__CHK_START__');
  const endIdx = raw.indexOf('__CHK_END__');
  if (startIdx < 0 || endIdx <= startIdx) {
    throw new Error('读取远端文件分片失败');
  }
  const chunkB64 = raw
    .slice(startIdx + '__CHK_START__'.length, endIdx)
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const eofMatch = raw.match(/__CHK_EOF__([01])/);
  return {
    base64: chunkB64,
    eof: eofMatch ? eofMatch[1] === '1' : chunkB64.length === 0,
  };
}

export interface RemoteFileDownloadResult {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64: string;
}

export async function downloadRemoteFileBase64(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  relPath: string,
): Promise<RemoteFileDownloadResult> {
  const safeCwd = (cwd || '/home/coder').replace(/'/g, "'\\''");
  const safeRel = relPath.replace(/^\/+/, '').replace(/'/g, "'\\''");
  const pyCode = [
    'import base64, json, mimetypes, os, sys',
    `target = os.path.join(${JSON.stringify(cwd || '/home/coder')}, ${JSON.stringify(relPath.replace(/^\/+/, ''))})`,
    'if not os.path.isfile(target):',
    '  print("__DL_ERR__文件不存在或不是普通文件")',
    '  sys.exit(0)',
    'sz = os.path.getsize(target)',
    'if sz > 15 * 1024 * 1024:',
    '  print(f"__DL_ERR__文件过大 ({sz // (1024*1024)} MB)，单次下载上限 15 MB")',
    '  sys.exit(0)',
    'mime, _ = mimetypes.guess_type(target)',
    'with open(target, "rb") as f:',
    '  raw = f.read()',
    'meta = {"fileName": os.path.basename(target), "mimeType": mime or "application/octet-stream", "sizeBytes": sz}',
    'print("__DL_META__" + json.dumps(meta, ensure_ascii=False))',
    'print("__DL_B64_START__")',
    'print(base64.b64encode(raw).decode("ascii"))',
    'print("__DL_B64_END__")',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64Script = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64Script += chars[a >> 2];
    b64Script += chars[((a & 3) << 4) | (b >> 4)];
    b64Script += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64Script += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `cd '${safeCwd}' 2>/dev/null; echo '${b64Script}' | base64 -d | python3`,
    30000,
  );

  const errMatch = raw.match(/__DL_ERR__(.*)/);
  if (errMatch) {
    throw new Error(errMatch[1].trim());
  }

  const metaMatch = raw.match(/__DL_META__(.*)/);
  const startIdx = raw.indexOf('__DL_B64_START__');
  const endIdx = raw.indexOf('__DL_B64_END__');
  if (!metaMatch || startIdx < 0 || endIdx <= startIdx) {
    // Fallback for hosts without python3: use standard base64 command
    const fallbackOut = await runCoderPtyCommand(
      baseUrl,
      token,
      agentId,
      `cd '${safeCwd}' 2>/dev/null; echo "__DL_B64_START__"; (base64 -w0 '${safeRel}' 2>/dev/null || base64 '${safeRel}'); echo ""; echo "__DL_B64_END__"`,
      30000,
    );
    const fbStart = fallbackOut.indexOf('__DL_B64_START__');
    const fbEnd = fallbackOut.indexOf('__DL_B64_END__');
    if (fbStart < 0 || fbEnd <= fbStart) {
      throw new Error('读取远端文件内容失败');
    }
    const fbB64 = fallbackOut
      .slice(fbStart + '__DL_B64_START__'.length, fbEnd)
      .replace(/[^A-Za-z0-9+/=]/g, '');
    const fileName = relPath.split('/').pop() || 'download';
    return {
      fileName,
      mimeType: 'application/octet-stream',
      sizeBytes: Math.floor((fbB64.length * 3) / 4),
      base64: fbB64,
    };
  }

  const meta = JSON.parse(metaMatch[1].trim()) as {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  };
  const base64 = raw
    .slice(startIdx + '__DL_B64_START__'.length, endIdx)
    .replace(/[^A-Za-z0-9+/=]/g, '');

  return {
    fileName: meta.fileName || relPath.split('/').pop() || 'download',
    mimeType: meta.mimeType || 'application/octet-stream',
    sizeBytes: meta.sizeBytes || 0,
    base64,
  };
}

export async function fetchRemoteMcpServers(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin = 'agy',
): Promise<McpTool[]> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const pyCode = [
    'import json, os, subprocess',
    'servers = {}',
    // 1. Read user settings.json mcpServers if present
    'for cfg_path in [os.path.expanduser("~/.gemini/antigravity-cli/settings.json"), os.path.expanduser("~/.gemini/settings.json")]:',
    '  if os.path.exists(cfg_path):',
    '    try:',
    '      d = json.load(open(cfg_path))',
    '      for k, v in (d.get("mcpServers") or {}).items():',
    '        if isinstance(v, dict):',
    '          servers[k] = {"id": k, "name": k, "disabled": bool(v.get("disabled")), "desc": str(v.get("command") or v.get("url") or "MCP Server")}',
    '    except Exception: pass',
    // 2. Scan plugin MCP dirs under ~/.gemini/antigravity-cli/mcp
    'mcp_dir = os.path.expanduser("~/.gemini/antigravity-cli/mcp")',
    'if os.path.isdir(mcp_dir):',
    '  for name in sorted(os.listdir(mcp_dir)):',
    '    if os.path.isdir(os.path.join(mcp_dir, name)) and name not in servers:',
    '      servers[name] = {"id": name, "name": name, "disabled": False, "desc": "Antigravity Plugin MCP"}',
    // 3. Also run `agy mcp list`
    'env = dict(os.environ)',
    'env["PATH"] = f"{os.path.expanduser(\'~/.local/bin\')}:{os.path.expanduser(\'~/bin\')}:/usr/local/bin:" + env.get("PATH", "")',
    'try:',
    `  out = subprocess.check_output(["${safeBin}", "mcp", "list"], stderr=subprocess.DEVNULL, text=True, env=env, timeout=8)`,
    '  for line in out.splitlines():',
    '    s = line.strip()',
    '    if not s or "No MCP" in s or s.startswith("NAME") or s.startswith("---"): continue',
    '    parts = s.split()',
    '    if parts:',
    '      name = parts[0]',
    '      disabled = "disabled" in s.lower() or "off" in s.lower()',
    '      if name not in servers:',
    '        servers[name] = {"id": name, "name": name, "disabled": disabled, "desc": " ".join(parts[1:])[:60] or "CLI MCP"}',
    '      else:',
    '        servers[name]["disabled"] = disabled',
    'except Exception: pass',
    'print("__MCP_LIST__" + json.dumps(list(servers.values()), ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__MCP_LIST__'));
  if (!line) return [];
  try {
    const jsonStr = line.slice(line.indexOf('__MCP_LIST__') + '__MCP_LIST__'.length).trim();
    const list = JSON.parse(jsonStr) as { id: string; name: string; disabled: boolean; desc: string }[];
    return list.map((item) => {
      const lower = item.name.toLowerCase();
      const icon: McpTool['icon'] = lower.includes('git')
        ? 'git'
        : lower.includes('db') || lower.includes('sql') || lower.includes('pg')
          ? 'database'
          : lower.includes('web') || lower.includes('doc') || lower.includes('browser')
            ? 'globe'
            : lower.includes('fs') || lower.includes('file')
              ? 'folder'
              : 'box';
      const category: McpTool['category'] =
        icon === 'git' ? 'Git' : icon === 'database' ? 'Database' : icon === 'globe' ? 'Web' : 'Core';
      return {
        id: item.id,
        name: item.name,
        category,
        description: item.desc || 'MCP Server',
        policy: item.disabled ? 'OFF' : 'ON',
        icon,
        callsToday: 0,
      };
    });
  } catch {
    return [];
  }
}

export async function toggleRemoteMcpServer(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  serverName: string,
  enable: boolean,
): Promise<void> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeName = serverName.replace(/'/g, "'\\''");
  const sub = enable ? 'enable' : 'disable';
  const script = `export PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:$PATH"; '${safeBin}' mcp ${sub} '${safeName}' 2>&1`;
  await runCoderPtyCommand(baseUrl, token, agentId, script, 10000);
}

export async function fetchBackgroundTasks(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId?: string | null,
): Promise<BackgroundTaskItem[]> {
  const safeId = (conversationId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const pyCode = [
    'import datetime, glob, json, os, time',
    `cid = "${safeId}"`,
    'my_pid = os.getpid()',
    'agy_pids = set()',
    'procs = []',
    'for entry in os.listdir("/proc"):',
    '  if not entry.isdigit(): continue',
    '  pid = int(entry)',
    '  try:',
    '    with open(f"/proc/{pid}/stat", "r") as f: stat = f.read()',
    '    rp = stat.rfind(")")',
    '    fields = stat[rp+2:].split()',
    '    state = fields[0]',
    '    ppid = int(fields[1])',
    '    if state == "Z": continue',
    '    with open(f"/proc/{pid}/cmdline", "rb") as f:',
    '      cmd = f.read().replace(b"\\x00", b" ").decode("utf-8", "ignore").strip()',
    '    if not cmd: continue',
    '    if "/agy" in cmd.split()[0] or cmd.split()[0] == "agy":',
    '      agy_pids.add(pid)',
    '    procs.append((pid, ppid, state, cmd))',
    '  except Exception: pass',
    'log_paths = []',
    'if cid:',
    '  log_paths = glob.glob(os.path.expanduser(f"~/.gemini/antigravity-cli/brain/{cid}/.system_generated/tasks/*.log"))',
    'if not log_paths:',
    '  log_paths = glob.glob(os.path.expanduser("~/.gemini/antigravity-cli/brain/*/.system_generated/tasks/*.log"))',
    'log_paths.sort(key=lambda p: os.path.getmtime(p), reverse=True)',
    'items = []',
    'for pid, ppid, state, cmd in procs:',
    '  if pid == my_pid: continue',
    '  if ppid not in agy_pids: continue',
    '  if "base64 -d" in cmd or "agy acp" in cmd or "agy remote-control" in cmd: continue',
    '  matched_log = ""',
    '  size_bytes = 0',
    '  for lp in log_paths[:20]:',
    '    try:',
    '      st = os.stat(lp)',
    '      matched_log = lp',
    '      size_bytes = st.st_size',
    '      break',
    '    except Exception: pass',
    '  try:',
    '    st_p = os.stat(f"/proc/{pid}")',
    '    ts = datetime.datetime.fromtimestamp(st_p.st_mtime).strftime("%m-%d %H:%M")',
    '  except Exception:',
    '    ts = ""',
    '  short_name = cmd.split()[0].split("/")[-1]',
    '  if len(cmd.split()) > 1: short_name += " " + " ".join(cmd.split()[1:4])',
    '  items.append({"id": f"pid-{pid}", "name": short_name[:48], "status": "running", "pid": pid, "sizeBytes": size_bytes, "updatedAt": ts, "preview": cmd[:120], "logPath": matched_log})',
    'print("__BG_TASKS__" + json.dumps(items, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__BG_TASKS__'));
  if (!line) return [];
  try {
    const jsonStr = line.slice(line.indexOf('__BG_TASKS__') + '__BG_TASKS__'.length).trim();
    return (JSON.parse(jsonStr) as BackgroundTaskItem[]).filter((t) => t.status === 'running');
  } catch {
    return [];
  }
}

export async function readBackgroundTaskLog(
  baseUrl: string,
  token: string,
  agentId: string,
  logPath: string,
): Promise<string> {
  const safePath = logPath.replace(/'/g, "'\\''");
  return runCoderPtyCommand(baseUrl, token, agentId, `tail -n 120 '${safePath}' 2>&1`, 12000);
}

export async function fetchAgyQuotaViaPty(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin = 'agy',
): Promise<QuotaGroup[]> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' usage --json 2>/dev/null`,
    18000,
  );
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as {
      command?: {
        data?: {
          groups?: {
            name?: string;
            description?: string;
            buckets?: {
              id?: string;
              name?: string;
              window?: string;
              remaining_fraction?: number;
              reset_time?: string;
              description?: string;
            }[];
          }[];
        };
      };
    };
    const groups = parsed.command?.data?.groups ?? [];
    return groups.map((g, gi) => ({
      name: g.name || `Model Group ${gi + 1}`,
      description: g.description,
      buckets: (g.buckets ?? []).map((b, bi) => ({
        id: b.id || `b-${gi}-${bi}`,
        name: b.name || b.window || 'Limit',
        window: b.window || '',
        remainingFraction:
          typeof b.remaining_fraction === 'number'
            ? Math.max(0, Math.min(1, b.remaining_fraction))
            : 0,
        resetTime: b.reset_time,
        description: b.description,
      })),
    }));
  } catch {
    return [];
  }
}

const EFFORT_ORDER: ThinkingEffort[] = ['low', 'medium', 'high', 'xhigh'];

export function groupRawModelsToFamilies(
  entries: { modelId: string; displayName: string }[],
): ModelFamilyOption[] {
  const map = new Map<string, ModelFamilyOption>();

  for (const { modelId, displayName } of entries) {
    const id = modelId.trim();
    const label = displayName.trim() || id;
    if (!id) continue;

    const effortMatch = id.match(/^(.*)-(low|medium|high|xhigh)$/i);
    const provider = id.toLowerCase().includes('claude')
      ? 'Claude'
      : id.toLowerCase().includes('gemini')
        ? 'Gemini'
        : 'Antigravity';

    if (effortMatch) {
      const baseId = effortMatch[1];
      const effort = effortMatch[2].toLowerCase() as ThinkingEffort;
      const baseLabel = label.replace(/\s*\((Low|Medium|High|XHigh)\)\s*$/i, '').trim() || baseId;
      let fam = map.get(baseId);
      if (!fam) {
        fam = {
          id: baseId,
          label: baseLabel,
          provider,
          supportedEfforts: [],
          effortModelIds: {},
        };
        map.set(baseId, fam);
      }
      if (!fam.supportedEfforts.includes(effort)) {
        fam.supportedEfforts.push(effort);
        fam.supportedEfforts.sort((a, b) => EFFORT_ORDER.indexOf(a) - EFFORT_ORDER.indexOf(b));
      }
      fam.effortModelIds[effort] = id;
    } else {
      if (!map.has(id)) {
        map.set(id, {
          id,
          label,
          provider,
          supportedEfforts: [],
          effortModelIds: {},
          standaloneModelId: id,
        });
      }
    }
  }

  return Array.from(map.values());
}

export async function fetchAgyModelsViaPty(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin = 'agy',
): Promise<ModelFamilyOption[]> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const script = `export PATH="$HOME/.local/bin:$HOME/bin:/usr/local/bin:$PATH"; '${safeBin}' models 2>/dev/null`;
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, script, 20000);

  const entries: { modelId: string; displayName: string }[] = [];
  for (const line of raw.split('\n')) {
    const cleaned = line.trim();
    if (!cleaned || cleaned.includes('Fetching available models')) continue;
    // Matches lines like: "gemini-4-neon-high             Gemini 4 Neon (High)"
    const m = cleaned.match(/^([a-z0-9][a-z0-9._-]+)\s{2,}(.+)$/i);
    if (m) {
      entries.push({ modelId: m[1].trim(), displayName: m[2].trim() });
    }
  }

  return groupRawModelsToFamilies(entries);
}

export async function fetchAntigravityTranscript(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId: string,
): Promise<StreamEvent[]> {
  const safeId = conversationId.replace(/[^a-zA-Z0-9_-]/g, '');
  const pyCode = [
    'import json, os, re',
    `p = os.path.expanduser("~/.gemini/antigravity-cli/brain/${safeId}/.system_generated/logs/transcript.jsonl")`,
    'if not os.path.exists(p): raise SystemExit(0)',
    'def clean_user(txt):',
    '  m = re.search(r"<USER_REQUEST>\\s*(.*?)\\s*</USER_REQUEST>", txt, re.S)',
    '  if m:',
    '    body = m.group(1).strip()',
    '    if body: return body',
    '    if "approved this document" in txt: return "✓ 已批准方案文档"',
    '    return ""',
    '  txt = re.sub(r"<ADDITIONAL_METADATA>.*?</ADDITIONAL_METADATA>", "", txt, flags=re.S)',
    '  txt = re.sub(r"<SYSTEM_MESSAGE>.*?</SYSTEM_MESSAGE>", "", txt, flags=re.S)',
    '  return txt.strip()',
    'def unq(v):',
    '  s = str(v or "").strip()',
    '  if len(s) >= 2 and s[0] == \'"\' and s[-1] == \'"\':',
    '    try: return json.loads(s)',
    '    except Exception: return s[1:-1]',
    '  return s',
    'def tool_summary(tc):',
    '  name = tc.get("name") or "tool"',
    '  args = tc.get("args") or {}',
    '  if args.get("toolSummary"): return unq(args.get("toolSummary"))',
    '  if args.get("Path"): return f"{name}: {os.path.basename(unq(args.get(\'Path\')))}"',
    '  if args.get("query"): return f"搜索: {unq(args.get(\'query\'))[:48]}"',
    '  if args.get("CommandLine"): return unq(args.get("CommandLine"))[:54]',
    '  return name',
    'turns = []',
    'cur_turn = None',
    'pending_tcs = []',
    'sum_in = 0',
    'sum_out = 0',
    'sum_cache = 0',
    'planner_turns = 0',
    'with open(p, "r", encoding="utf-8", errors="ignore") as f:',
    '  for line in f:',
    '    line = line.strip()',
    '    if not line: continue',
    '    try: obj = json.loads(line)',
    '    except Exception: continue',
    '    t = obj.get("type")',
    '    ts = str(obj.get("created_at") or "")[11:16]',
    '    if t == "SYSTEM_MESSAGE": continue',
    '    if t == "USER_INPUT":',
    '      body = clean_user(str(obj.get("content") or ""))',
    '      if not body: continue',
    '      cur_turn = None',
    '      pending_tcs = []',
    '      turns.append({"isUser": True, "ts": ts, "message": body[:1600]})',
    '    elif t == "PLANNER_RESPONSE":',
    '      thinking = str(obj.get("thinking") or "").strip()',
    '      content = str(obj.get("content") or "").strip()',
    '      tcs = obj.get("tool_calls") or []',
    '      model = str(obj.get("model") or "")',
    '      in_t = int(obj.get("input_tokens") or 0)',
    '      out_t = int(obj.get("output_tokens") or 0)',
    '      cache_t = int(obj.get("cache_read_tokens") or 0)',
    '      sum_in += in_t',
    '      sum_out += out_t',
    '      sum_cache += cache_t',
    '      planner_turns += 1',
    '      toks = in_t + out_t',
    '      if cur_turn is None or cur_turn.get("message"):',
    '        cur_turn = {"isUser": False, "ts": ts, "thinking": "", "message": "", "toolCalls": [], "model": model, "tokens": toks}',
    '        turns.append(cur_turn)',
    '      if thinking:',
    '        cur_turn["thinking"] = (cur_turn["thinking"] + "\\n\\n" + thinking).strip()[:1200]',
    '      if model: cur_turn["model"] = model',
    '      if toks: cur_turn["tokens"] = toks',
    '      for idx, tc in enumerate(tcs):',
    '        item = {"id": f"tc-{obj.get(\'step_index\',0)}-{idx}", "name": tc.get("name") or "tool", "summary": tool_summary(tc), "status": "done", "output": ""}',
    '        cur_turn["toolCalls"].append(item)',
    '        pending_tcs.append(item)',
    '      if content:',
    '        cur_turn["message"] = content[:3500]',
    '        cur_turn["ts"] = ts or cur_turn["ts"]',
    '    elif t == "GENERIC":',
    '      ec = obj.get("exit_code")',
    '      out = str(obj.get("content") or "").strip()',
    '      if pending_tcs:',
    '        item = pending_tcs.pop(0)',
    '        if ec is not None and int(ec) != 0: item["status"] = "error"',
    '        item["output"] = out[:360]',
    'clean_turns = [x for x in turns if x.get("message") or x.get("toolCalls") or x.get("thinking")]',
    'print("__AGY_USAGE__" + json.dumps({"inputTokens": sum_in, "outputTokens": sum_out, "cacheReadTokens": sum_cache, "turns": planner_turns}))',
    'print("__AGY_HIST__" + json.dumps(clean_turns[-24:], ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    15000,
  );
  const markerLine = raw.split('\n').find((l) => l.includes('__AGY_HIST__'));
  if (!markerLine) return [];

  try {
    const jsonText = markerLine.slice(markerLine.indexOf('__AGY_HIST__') + '__AGY_HIST__'.length).trim();
    const list = JSON.parse(jsonText) as {
      isUser: boolean;
      ts: string;
      message: string;
      thinking?: string;
      model?: string;
      tokens?: number;
      toolCalls?: { id: string; name: string; summary: string; status: 'done' | 'running' | 'error'; output?: string }[];
    }[];

    return list.map((m, idx) => ({
      id: `hist-${safeId}-${idx}`,
      timestamp: m.ts || '--:--',
      agentId: 'agent-acp-main',
      agentName: m.isUser ? '我' : 'Antigravity',
      role: 'Orchestrator',
      thoughtSummary: m.thinking ? m.thinking.slice(0, 80) : '',
      thinking: m.thinking || undefined,
      message: m.message || '',
      toolCalls: m.toolCalls && m.toolCalls.length > 0 ? m.toolCalls : undefined,
      model: m.model && m.model.toLowerCase() !== 'unknown' ? m.model : undefined,
      tokens: m.tokens || undefined,
      isUser: m.isUser,
    }));
  } catch {
    return [];
  }
}

export async function scanCoderProjects(
  baseUrl: string,
  token: string,
  agentId: string,
  coderWorkspaceId: string,
  agyVersion?: string,
): Promise<WorkspaceProject[]> {
  const script =
    'for root in "$HOME/projects" "$HOME/workspace" "$HOME/work" "$HOME/code" "$HOME"; do [ -d "$root" ] || continue; for d in "$root"/*; do [ -d "$d" ] || continue; base=$(basename "$d"); case "$base" in .*|Android|go|node_modules) continue ;; esac; if [ -d "$d/.git" ] || [ -f "$d/package.json" ] || [ -f "$d/go.mod" ] || [ -f "$d/pyproject.toml" ] || [ -f "$d/Cargo.toml" ]; then b=$(git -C "$d" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "local"); dirty=$(git -C "$d" status --porcelain 2>/dev/null | wc -l | tr -d " "); echo "__PROJ__|$base|$d|$b|$dirty"; fi; done; done | awk -F"|" \'!seen[$3]++\' | head -n 16';

  const raw = await runCoderPtyCommand(baseUrl, token, agentId, script, 15000);
  const projects: WorkspaceProject[] = [];

  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('__PROJ__|')) continue;
    const parts = trimmed.split('|');
    if (parts.length < 5) continue;
    const [, name, cwd, branch, dirtyStr] = parts;
    const dirty = Number(dirtyStr) || 0;
    projects.push({
      id: `proj-${coderWorkspaceId}-${cwd}`,
      name,
      subtitle: cwd.replace(/^\/home\/[^/]+/, '~'),
      cwd,
      branch: branch || 'main',
      activeWorkers: 1,
      status: dirty > 0 ? 'review-needed' : 'active',
      icon: 'code',
      tokensUsed: 0,
      health: 100,
      coderWorkspaceId,
      coderAgentId: agentId,
      coderBuildStatus: 'running',
      agyVersion,
    });
  }

  return projects;
}

export async function listWorkspaceDirectory(
  baseUrl: string,
  token: string,
  agentId: string,
  rootCwd: string,
  relSubDir = '',
): Promise<WorkspaceFileNode[]> {
  const safeRoot = rootCwd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const safeSub = relSubDir.replace(/^\/+|\/+$/g, '').replace(/\.\./g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const pyCode = [
    'import json, os, subprocess',
    `root = "${safeRoot}"`,
    `sub = "${safeSub}"`,
    'target = os.path.normpath(os.path.join(root, sub)) if sub else root',
    'git_map = {}',
    'try:',
    '  out = subprocess.check_output(["git", "-C", root, "status", "--porcelain"], stderr=subprocess.DEVNULL).decode("utf-8", "ignore")',
    '  for ln in out.splitlines():',
    '    if len(ln) < 4: continue',
    '    st = ln[:2]',
    '    p = ln[3:].strip().strip("\\"")',
    '    git_map[p] = "untracked" if "?" in st else ("active" if "A" in st else "modified")',
    'except Exception: pass',
    'dirs, files = [], []',
    'try:',
    '  for ent in os.scandir(target):',
    '    if ent.name in (".git", "node_modules", ".expo"):',
    '      continue',
    '    rel = f"{sub}/{ent.name}" if sub else ent.name',
    '    node = {"id": f"wf-{rel}", "path": rel, "name": ent.name, "type": "dir" if ent.is_dir() else "file", "depth": 0}',
    '    if rel in git_map: node["gitStatus"] = git_map[rel]',
    '    if ent.is_dir(): dirs.append(node)',
    '    else: files.append(node)',
    'except Exception: pass',
    'dirs.sort(key=lambda x: x["name"].lower())',
    'files.sort(key=lambda x: x["name"].lower())',
    'print("__DIR_LIST__" + json.dumps(dirs + files, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__DIR_LIST__'));
  if (!line) return [];
  try {
    return JSON.parse(line.slice(line.indexOf('__DIR_LIST__') + '__DIR_LIST__'.length).trim()) as WorkspaceFileNode[];
  } catch {
    return [];
  }
}

export async function previewRemoteWorkspaceFile(
  baseUrl: string,
  token: string,
  agentId: string,
  rootCwd: string,
  relPath: string,
): Promise<FilePreviewResult> {
  const safeRoot = rootCwd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const safeRel = relPath.replace(/^\/+/, '').replace(/\.\./g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const pyCode = [
    'import base64, json, mimetypes, os',
    `path = os.path.normpath(os.path.join("${safeRoot}", "${safeRel}"))`,
    'if not os.path.isfile(path):',
    '  print("__FILE_PREV__" + json.dumps({"kind": "binary", "sizeBytes": 0, "message": "文件不存在或不是普通文件"}, ensure_ascii=False))',
    '  raise SystemExit(0)',
    'size = os.path.getsize(path)',
    'ext = os.path.splitext(path)[1].lower()',
    'mime = mimetypes.guess_type(path)[0] or "application/octet-stream"',
    'IMG_EXTS = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp", ".ico": "image/x-icon"}',
    'BIN_EXTS = {".apk", ".zip", ".gz", ".tar", ".tgz", ".7z", ".rar", ".pdf", ".so", ".o", ".a", ".dll", ".exe", ".dex", ".jar", ".class", ".wasm", ".ttf", ".otf", ".woff", ".woff2", ".mp3", ".mp4", ".mov", ".avi", ".sqlite", ".db", ".pb", ".bin", ".dat", ".keystore", ".jks", ".hprof"}',
    'if ext in IMG_EXTS:',
    '  if size > 4 * 1024 * 1024:',
    '    res = {"kind": "binary", "mimeType": IMG_EXTS[ext], "sizeBytes": size, "message": "图片超过 4MB，暂不支持在移动端直接预览"}',
    '  else:',
    '    with open(path, "rb") as f: data = base64.b64encode(f.read()).decode("ascii")',
    '    res = {"kind": "image", "mimeType": IMG_EXTS[ext], "base64": data, "sizeBytes": size}',
    'elif ext in BIN_EXTS:',
    '  res = {"kind": "binary", "mimeType": mime, "sizeBytes": size, "message": f"二进制文件 ({ext}) 不支持直接预览"}',
    'else:',
    '  with open(path, "rb") as f: sample = f.read(8192)',
    '  is_bin = b"\\x00" in sample',
    '  if not is_bin and sample:',
    '    non_print = sum(1 for b in sample if b < 9 or (13 < b < 32))',
    '    if (non_print / len(sample)) > 0.15: is_bin = True',
    '  if is_bin:',
    '    res = {"kind": "binary", "mimeType": mime, "sizeBytes": size, "message": "检测到二进制内容，已阻止乱码展示"}',
    '  else:',
    '    MAX_BYTES = 100 * 1024',
    '    with open(path, "rb") as f: raw = f.read(MAX_BYTES)',
    '    txt = raw.decode("utf-8", "replace")',
    '    res = {"kind": "text", "content": txt, "mimeType": mime, "sizeBytes": size, "truncated": size > MAX_BYTES}',
    'print("__FILE_PREV__" + json.dumps(res, ensure_ascii=False))',
  ].join('\n');

  const bytes = encodeUtf8(pyCode);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }

  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${b64}' | base64 -d | python3`,
    15000,
  );
  const line = raw.split('\n').find((l) => l.includes('__FILE_PREV__'));
  if (!line) {
    return { kind: 'binary', sizeBytes: 0, message: '读取文件预览失败' };
  }
  try {
    return JSON.parse(line.slice(line.indexOf('__FILE_PREV__') + '__FILE_PREV__'.length).trim()) as FilePreviewResult;
  } catch {
    return { kind: 'binary', sizeBytes: 0, message: '解析文件预览失败' };
  }
}

function toBase64Utf8(str: string): string {
  const bytes = encodeUtf8(str);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let b64 = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    b64 += chars[a >> 2];
    b64 += chars[((a & 3) << 4) | (b >> 4)];
    b64 += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    b64 += i + 2 < bytes.length ? chars[c & 63] : '=';
  }
  return b64;
}

export async function saveRemoteWorkspaceFile(
  baseUrl: string,
  token: string,
  agentId: string,
  rootCwd: string,
  relPath: string,
  content: string,
): Promise<void> {
  const safeRoot = rootCwd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const safeRel = relPath.replace(/^\/+/, '').replace(/\.\./g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const payloadB64 = toBase64Utf8(content);
  const pyCode = [
    'import base64, os',
    `path = os.path.normpath(os.path.join("${safeRoot}", "${safeRel}"))`,
    'os.makedirs(os.path.dirname(path), exist_ok=True)',
    `data = base64.b64decode("${payloadB64}")`,
    'with open(path, "wb") as f: f.write(data)',
    'print("__SAVED__")',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    15000,
  );
  if (!raw.includes('__SAVED__')) {
    throw new Error('保存文件失败');
  }
}

export async function listRemoteGitBranches(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
): Promise<{ current: string; branches: string[] }> {
  const safeCwd = cwd.replace(/'/g, "'\\''");
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `git -C '${safeCwd}' branch --format='%(HEAD)|%(refname:short)' 2>/dev/null`,
    10000,
  );
  let current = '';
  const branches: string[] = [];
  for (const ln of raw.split('\n')) {
    const trimmed = ln.trim();
    if (!trimmed.includes('|')) continue;
    const [head, name] = trimmed.split('|');
    if (!name) continue;
    if (head === '*') current = name;
    branches.push(name);
  }
  return { current, branches };
}

export async function checkoutRemoteGitBranch(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  branch: string,
): Promise<string> {
  const safeCwd = cwd.replace(/'/g, "'\\''");
  const safeBranch = branch.replace(/'/g, "'\\''");
  return runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `git -C '${safeCwd}' checkout '${safeBranch}' 2>&1`,
    12000,
  );
}

export async function discardRemoteGitFile(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  relPath: string,
): Promise<void> {
  const safeCwd = cwd.replace(/'/g, "'\\''");
  const safePath = relPath.replace(/'/g, "'\\''");
  await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `git -C '${safeCwd}' checkout -- '${safePath}' 2>&1 || git -C '${safeCwd}' clean -fd -- '${safePath}' 2>&1`,
    10000,
  );
}

export async function fetchRemoteGitLog(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  limit = 15,
): Promise<GitCommitItem[]> {
  const safeCwd = cwd.replace(/'/g, "'\\''");
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `git -C '${safeCwd}' log -n ${limit} --pretty=format:'__LOG__|%H|%h|%an|%ad|%s' --date=short 2>/dev/null`,
    12000,
  );
  const items: GitCommitItem[] = [];
  for (const ln of raw.split('\n')) {
    const trimmed = ln.trim();
    if (!trimmed.startsWith('__LOG__|')) continue;
    const parts = trimmed.split('|');
    if (parts.length < 6) continue;
    items.push({
      hash: parts[1],
      shortHash: parts[2],
      author: parts[3],
      date: parts[4],
      subject: parts.slice(5).join('|'),
    });
  }
  return items;
}

export async function fetchRemoteCommitDiff(
  baseUrl: string,
  token: string,
  agentId: string,
  cwd: string,
  commitHash: string,
): Promise<DiffFile[]> {
  const safeCwd = cwd.replace(/'/g, "'\\''");
  const safeHash = commitHash.replace(/[^a-fA-F0-9]/g, '');
  if (!safeHash) return [];
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `git -C '${safeCwd}' show --format= --unified=3 '${safeHash}' 2>/dev/null | head -c 160000`,
    15000,
  );
  return parseUnifiedDiffText(raw);
}

export async function fetchConversationArtifacts(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId?: string | null,
): Promise<ArtifactItem[]> {
  const safeId = (conversationId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const pyCode = [
    'import datetime, glob, json, os',
    `cid = "${safeId}"`,
    'roots = []',
    'if cid:',
    '  d = os.path.expanduser(f"~/.gemini/antigravity-cli/brain/{cid}")',
    '  if os.path.isdir(d): roots.append(d)',
    'if not roots:',
    '  all_d = sorted(glob.glob(os.path.expanduser("~/.gemini/antigravity-cli/brain/*")), key=lambda x: os.path.getmtime(x), reverse=True)',
    '  roots = [d for d in all_d if os.path.isdir(d)][:3]',
    'items = []',
    'IMG = {".png", ".jpg", ".jpeg", ".gif", ".webp"}',
    'for r in roots:',
    '  for dirpath, dirnames, filenames in os.walk(r):',
    '    dirnames[:] = [dn for dn in dirnames if not dn.startswith(".") and dn != "scratch"]',
    '    for fn in filenames:',
    '      if fn.endswith(".metadata.json") or fn.startswith("."): continue',
    '      full = os.path.join(dirpath, fn)',
    '      try:',
    '        st = os.stat(full)',
    '        ext = os.path.splitext(fn)[1].lower()',
    '        kind = "markdown" if ext in (".md", ".markdown", ".txt") else ("image" if ext in IMG else "other")',
    '        ts = datetime.datetime.fromtimestamp(st.st_mtime).strftime("%m-%d %H:%M")',
    '        items.append({"id": full, "name": fn, "path": full, "kind": kind, "sizeBytes": st.st_size, "updatedAt": ts, "mtime": st.st_mtime})',
    '      except Exception: pass',
    'items.sort(key=lambda x: x["mtime"], reverse=True)',
    'for x in items: x.pop("mtime", None)',
    'print("__ARTIFACTS__" + json.dumps(items[:30], ensure_ascii=False))',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__ARTIFACTS__'));
  if (!line) return [];
  try {
    return JSON.parse(line.slice(line.indexOf('__ARTIFACTS__') + '__ARTIFACTS__'.length).trim()) as ArtifactItem[];
  } catch {
    return [];
  }
}

export async function previewAbsoluteFile(
  baseUrl: string,
  token: string,
  agentId: string,
  absPath: string,
): Promise<FilePreviewResult> {
  return previewRemoteWorkspaceFile(baseUrl, token, agentId, '/', absPath.replace(/^\/+/, ''));
}

export async function deleteRemoteConversation(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  convId: string,
): Promise<void> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeId = convId.replace(/[^a-zA-Z0-9_-]/g, '');
  await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' conversations clean --yes '${safeId}' 2>&1`,
    15000,
  );
}

export async function compactRemoteConversation(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  convId: string,
): Promise<string> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeId = convId.replace(/[^a-zA-Z0-9_-]/g, '');
  return runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' conversations compact --yes '${safeId}' 2>&1`,
    18000,
  );
}

export async function killRemoteProcess(
  baseUrl: string,
  token: string,
  agentId: string,
  pid: number,
): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 1) return;
  await runCoderPtyCommand(baseUrl, token, agentId, `kill -TERM ${pid} 2>&1 || true`, 8000);
}

export async function fetchRemoteSchedules(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId?: string | null,
): Promise<ScheduleItem[]> {
  const safeId = (conversationId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const pyCode = [
    'import glob, json, os',
    `cid = "${safeId}"`,
    'paths = glob.glob(os.path.expanduser(f"~/.gemini/antigravity-cli/brain/{cid or \'*\'}/.system_generated/*schedule*.json"))',
    'paths += glob.glob(os.path.expanduser("~/.gemini/antigravity-cli/*schedule*.json"))',
    'items = []',
    'for p in paths[:20]:',
    '  try:',
    '    with open(p, "r", encoding="utf-8") as f: d = json.load(f)',
    '    arr = d if isinstance(d, list) else (d.get("schedules") or [d])',
    '    for i, s in enumerate(arr):',
    '      if not isinstance(s, dict): continue',
    '      items.append({"id": str(s.get("id") or f"{os.path.basename(p)}-{i}"), "expression": str(s.get("cron") or s.get("CronExpression") or s.get("expression") or s.get("DurationSeconds") or "定时任务"), "prompt": str(s.get("prompt") or s.get("Prompt") or "")[:120], "status": str(s.get("status") or "active"), "isDaemon": bool(s.get("isDaemon") or s.get("IsDaemon"))})',
    '  except Exception: pass',
    'print("__SCHEDULES__" + json.dumps(items, ensure_ascii=False))',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    10000,
  );
  const line = raw.split('\n').find((l) => l.includes('__SCHEDULES__'));
  if (!line) return [];
  try {
    return JSON.parse(line.slice(line.indexOf('__SCHEDULES__') + '__SCHEDULES__'.length).trim()) as ScheduleItem[];
  } catch {
    return [];
  }
}

export async function fetchRemotePlugins(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin = 'agy',
): Promise<AgyPluginItem[]> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const raw = await runCoderPtyCommand(baseUrl, token, agentId, `'${safeBin}' plugin list --json 2>/dev/null`, 12000);
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  try {
    const arr = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>[];
    return arr.map((p) => ({
      name: String(p.name ?? ''),
      enabled: Boolean(p.enabled),
      version: String(p.version ?? ''),
      path: String(p.path ?? ''),
      skills: Array.isArray(p.skills) ? p.skills.map(String) : [],
      mcpServers: Array.isArray(p.mcpServers) ? p.mcpServers.map(String) : [],
    }));
  } catch {
    return [];
  }
}

export async function toggleRemotePlugin(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  name: string,
  enable: boolean,
): Promise<void> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeName = name.replace(/'/g, "'\\''");
  await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' plugin ${enable ? 'enable' : 'disable'} '${safeName}' 2>&1`,
    12000,
  );
}

export async function installRemotePlugin(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  target: string,
): Promise<string> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeTarget = target.replace(/'/g, "'\\''");
  return runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' plugin install '${safeTarget}' 2>&1`,
    25000,
  );
}

export async function uninstallRemotePlugin(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  name: string,
): Promise<void> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeName = name.replace(/'/g, "'\\''");
  await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `'${safeBin}' plugin uninstall '${safeName}' 2>&1`,
    15000,
  );
}

export async function addRemoteMcpServer(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  name: string,
  target: string,
  transport: 'http' | 'stdio',
): Promise<string> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeName = name.trim().replace(/'/g, "'\\''");
  const trimmedTarget = target.trim();
  const cmd =
    transport === 'http'
      ? `'${safeBin}' mcp add -t http '${safeName}' '${trimmedTarget.replace(/'/g, "'\\''")}' 2>&1`
      : `'${safeBin}' mcp add -t stdio '${safeName}' -- ${trimmedTarget} 2>&1`;
  return runCoderPtyCommand(baseUrl, token, agentId, cmd, 15000);
}

export async function removeRemoteMcpServer(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  name: string,
): Promise<void> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const safeName = name.replace(/'/g, "'\\''");
  await runCoderPtyCommand(baseUrl, token, agentId, `'${safeBin}' mcp remove '${safeName}' 2>&1`, 12000);
}

export async function fetchRemoteCustomizations(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin = 'agy',
  cwd = '',
): Promise<AgyCustomizationItem[]> {
  const safeBin = agyBin.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const safeCwd = cwd.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const pyCode = [
    'import glob, json, os, subprocess',
    'items = []',
    'try:',
    `  out = subprocess.check_output(["${safeBin}", "agents"], stderr=subprocess.DEVNULL, text=True)`,
    '  for ln in out.splitlines():',
    '    s = ln.strip()',
    '    if s and not s.startswith("Available") and not s.startswith("No "):',
    '      name = s.split()[0]',
    '      items.append({"id": f"ag-{name}", "name": name, "kind": "agent", "path": "agy agents", "description": s[:90]})',
    'except Exception: pass',
    'skill_globs = [',
    '  os.path.expanduser("~/.gemini/antigravity-cli/builtin/skills/*/SKILL.md"),',
    '  os.path.expanduser("~/.gemini/antigravity-cli/skills/*/SKILL.md"),',
    '  os.path.expanduser("~/.gemini/config/plugins/*/skills/*/SKILL.md"),',
    '  os.path.expanduser("~/.gemini/config/plugins/*/skills/SKILL.md"),',
    ']',
    'seen_s = set()',
    'for pat in skill_globs:',
    '  for p in glob.glob(pat):',
    '    name = os.path.basename(os.path.dirname(p))',
    '    if name == "skills": name = os.path.basename(os.path.dirname(os.path.dirname(p)))',
    '    if name in seen_s: continue',
    '    seen_s.add(name)',
    '    desc = ""',
    '    try:',
    '      with open(p, "r", encoding="utf-8", errors="ignore") as f:',
    '        for ln in f.readlines()[:12]:',
    '          if ln.lower().startswith("description:"): desc = ln.split(":", 1)[1].strip()[:90]; break',
    '    except Exception: pass',
    '    items.append({"id": f"sk-{name}", "name": name, "kind": "skill", "path": p, "description": desc or "Skill 技能"})',
    `cwd = "${safeCwd}"`,
    'rule_paths = [os.path.expanduser("~/.gemini/GEMINI.md")]',
    'if cwd:',
    '  for fn in ("AGENTS.md", "GEMINI.md", ".cursorrules"):',
    '    rp = os.path.join(cwd, fn)',
    '    if os.path.isfile(rp): rule_paths.append(rp)',
    'for rp in rule_paths:',
    '  if os.path.isfile(rp):',
    '    items.append({"id": f"rl-{rp}", "name": os.path.basename(rp), "kind": "rule", "path": rp, "description": rp.replace(os.path.expanduser("~"), "~")})',
    'settings_p = os.path.expanduser("~/.gemini/antigravity-cli/settings.json")',
    'if os.path.isfile(settings_p):',
    '  try:',
    '    with open(settings_p, "r", encoding="utf-8") as f: cfg = json.load(f)',
    '    hooks = cfg.get("hooks") or {}',
    '    if isinstance(hooks, dict):',
    '      for hk, hv in hooks.items():',
    '        items.append({"id": f"hk-{hk}", "name": hk, "kind": "hook", "path": settings_p, "description": str(hv)[:80]})',
    '  except Exception: pass',
    'print("__CUSTOM__" + json.dumps(items, ensure_ascii=False))',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    12000,
  );
  const line = raw.split('\n').find((l) => l.includes('__CUSTOM__'));
  if (!line) return [];
  try {
    return JSON.parse(line.slice(line.indexOf('__CUSTOM__') + '__CUSTOM__'.length).trim()) as AgyCustomizationItem[];
  } catch {
    return [];
  }
}

export async function fetchSwarmWorkers(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId?: string | null,
): Promise<SwarmWorkerItem[]> {
  const safeId = (conversationId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const pyCode = [
    'import glob, json, os',
    `cid = "${safeId}"`,
    'workers = []',
    'paths = []',
    'if cid:',
    '  paths = glob.glob(os.path.expanduser(f"~/.gemini/antigravity-cli/brain/{cid}/**/swarm*.json"), recursive=True)',
    'if not paths:',
    '  paths = glob.glob(os.path.expanduser("~/.gemini/antigravity-cli/brain/*/swarm*.json"))',
    'for p in paths[:5]:',
    '  try:',
    '    with open(p, "r", encoding="utf-8") as f: d = json.load(f)',
    '    members = d.get("members") or d.get("workers") or []',
    '    if isinstance(members, dict): members = list(members.values())',
    '    for m in members:',
    '      if not isinstance(m, dict): continue',
    '      workers.append({"id": str(m.get("id") or m.get("name") or len(workers)), "name": str(m.get("name") or "worker"), "role": str(m.get("role") or "Worker"), "model": str(m.get("model") or ""), "status": str(m.get("status") or "waiting"), "task": str(m.get("brief") or m.get("task") or "")[:90]})',
    '  except Exception: pass',
    'print("__SWARM__" + json.dumps(workers, ensure_ascii=False))',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    10000,
  );
  const line = raw.split('\n').find((l) => l.includes('__SWARM__'));
  if (!line) return [];
  try {
    return JSON.parse(line.slice(line.indexOf('__SWARM__') + '__SWARM__'.length).trim()) as SwarmWorkerItem[];
  } catch {
    return [];
  }
}

export async function runAgyCliCommand(
  baseUrl: string,
  token: string,
  agentId: string,
  agyBin: string,
  subArgs: string,
): Promise<string> {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  return runCoderPtyCommand(baseUrl, token, agentId, `'${safeBin}' ${subArgs} 2>&1`, 25000);
}

export async function syncRemoteToolPermissionSetting(
  baseUrl: string,
  token: string,
  agentId: string,
  toolPermissionValue: '' | 'always-proceed',
): Promise<void> {
  const pyCode = [
    'import json, os',
    'p = os.path.expanduser("~/.gemini/antigravity-cli/settings.json")',
    'os.makedirs(os.path.dirname(p), exist_ok=True)',
    'data = {}',
    'if os.path.isfile(p):',
    '  try:',
    '    with open(p, "r", encoding="utf-8") as f: data = json.load(f) or {}',
    '  except Exception: data = {}',
    `val = "${toolPermissionValue}"`,
    'if val: data["toolPermission"] = val',
    'else: data.pop("toolPermission", None)',
    'with open(p, "w", encoding="utf-8") as f: json.dump(data, f, indent=2, ensure_ascii=False)',
    'print("__PERM_SYNCED__")',
  ].join('\n');
  await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    10000,
  );
}

export async function fetchSessionTokenUsage(
  baseUrl: string,
  token: string,
  agentId: string,
  conversationId: string,
): Promise<SessionTokenUsage | null> {
  const safeId = conversationId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const pyCode = [
    'import json, os',
    `p = os.path.expanduser("~/.gemini/antigravity-cli/brain/${safeId}/.system_generated/logs/transcript.jsonl")`,
    'if not os.path.isfile(p): raise SystemExit(0)',
    'si = so = sc = turns = 0',
    'with open(p, "r", encoding="utf-8", errors="ignore") as f:',
    '  for ln in f:',
    '    if "PLANNER_RESPONSE" not in ln: continue',
    '    try: o = json.loads(ln)',
    '    except Exception: continue',
    '    si += int(o.get("input_tokens") or 0)',
    '    so += int(o.get("output_tokens") or 0)',
    '    sc += int(o.get("cache_read_tokens") or 0)',
    '    turns += 1',
    'total_in = si + sc',
    'hit = round((sc / total_in) * 100) if total_in > 0 else 0',
    'print("__SESS_USAGE__" + json.dumps({"inputTokens": total_in, "outputTokens": so, "cacheReadTokens": sc, "cacheHitRate": min(100, hit), "turns": turns}))',
  ].join('\n');
  const raw = await runCoderPtyCommand(
    baseUrl,
    token,
    agentId,
    `echo '${toBase64Utf8(pyCode)}' | base64 -d | python3`,
    10000,
  );
  const line = raw.split('\n').find((l) => l.includes('__SESS_USAGE__'));
  if (!line) return null;
  try {
    return JSON.parse(
      line.slice(line.indexOf('__SESS_USAGE__') + '__SESS_USAGE__'.length).trim(),
    ) as SessionTokenUsage;
  } catch {
    return null;
  }
}

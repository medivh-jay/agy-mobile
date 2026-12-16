import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { AcpLaunchOptions, SshConnectionConfig } from '../types/acp';

interface SshNativeInterface {
  execCommand(
    host: string,
    port: number,
    username: string,
    password: string | null,
    privateKey: string | null,
    passphrase: string | null,
    command: string,
    timeoutMs: number,
  ): Promise<string>;
  openAcpStream(
    streamId: string,
    host: string,
    port: number,
    username: string,
    password: string | null,
    privateKey: string | null,
    passphrase: string | null,
    command: string,
  ): Promise<boolean>;
  writeAcpStream(streamId: string, data: string): Promise<boolean>;
  closeAcpStream(streamId: string): void;
  saveBase64ToDownloads(fileName: string, mimeType: string | null, base64Data: string): Promise<string>;
  downloadSftpToDownloads(
    downloadId: string,
    host: string,
    port: number,
    username: string,
    password: string | null,
    privateKey: string | null,
    passphrase: string | null,
    remotePath: string,
    fileName: string,
    mimeType: string | null,
  ): Promise<string>;
  beginLocalDownload(downloadId: string, fileName: string, mimeType: string | null): Promise<string>;
  downloadCoderPtyToDownloads(
    downloadId: string,
    wsUrl: string,
    sessionToken: string,
    fileName: string,
    mimeType: string | null,
    totalBytes: number,
  ): Promise<string>;
  appendLocalDownloadBase64(downloadId: string, base64Chunk: string): Promise<number>;
  finishLocalDownload(downloadId: string): Promise<string>;
  abortLocalDownload(downloadId: string): void;
}

const SshNative: SshNativeInterface | undefined = NativeModules.SshNative;

export const SSH_VIRTUAL_BASE_URL = 'ssh://native';
export const SSH_VIRTUAL_TOKEN = '__SSH_TOKEN__';
export const SSH_VIRTUAL_AGENT_ID = '__SSH__';

let activeSshConfig: SshConnectionConfig | null = null;

export function setActiveSshConfig(cfg: SshConnectionConfig | null): void {
  activeSshConfig = cfg;
}

export function getActiveSshConfig(): SshConnectionConfig | null {
  return activeSshConfig;
}

export function isSshNativeAvailable(): boolean {
  return Platform.OS === 'android' && Boolean(SshNative);
}

export function getSshEventEmitter(): NativeEventEmitter | null {
  if (!SshNative) return null;
  return new NativeEventEmitter(NativeModules.SshNative);
}

function shellSingleQuote(script: string): string {
  return `'${script.replace(/'/g, "'\\''")}'`;
}

export async function runSshCommand(
  cfg: SshConnectionConfig,
  command: string,
  timeoutMs = 15000,
): Promise<string> {
  if (!SshNative) {
    throw new Error('当前平台暂不支持内置原生 SSH 模块（请使用 Android 客户端）');
  }
  const envPrefix =
    'export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.bun/bin:$HOME/.npm-global/bin:$HOME/.volta/bin:$HOME/.cargo/bin:$PATH"; ' +
    '[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc" >/dev/null 2>&1 || true; ';
  const fullScript = `${envPrefix}\n${command}`;
  const quoted = shellSingleQuote(fullScript);
  const wrapped = `if command -v bash >/dev/null 2>&1; then bash -lc ${quoted}; else sh -lc ${quoted}; fi`;
  return SshNative.execCommand(
    cfg.host.trim(),
    cfg.port || 22,
    cfg.username.trim(),
    cfg.authType === 'password' ? cfg.password ?? '' : null,
    cfg.authType === 'key' ? cfg.privateKey ?? '' : null,
    cfg.authType === 'key' ? cfg.passphrase ?? null : null,
    wrapped,
    timeoutMs,
  );
}

export function buildSshAcpCommand(
  agyBin: string,
  cwd?: string,
  bypassPermissions = false,
  launchOptions?: AcpLaunchOptions,
): string {
  const safeBin = agyBin.replace(/'/g, "'\\''");
  const cdPrefix = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
  const extraFlags: string[] = [];
  if (bypassPermissions) extraFlags.push('--dangerously-skip-permissions');
  if (launchOptions?.sandbox) extraFlags.push('--sandbox');
  if (launchOptions?.agent?.trim()) {
    extraFlags.push(`--agent '${launchOptions.agent.trim().replace(/'/g, "'\\''")}'`);
  }
  for (const dir of launchOptions?.extraDirs ?? []) {
    const clean = dir.trim();
    if (clean) extraFlags.push(`--add-dir '${clean.replace(/'/g, "'\\''")}'`);
  }
  const flagStr = extraFlags.length > 0 ? ` ${extraFlags.join(' ')}` : '';
  const inner = `export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.bun/bin:$HOME/.npm-global/bin:$HOME/.volta/bin:$PATH"; ${cdPrefix}exec '${safeBin}' acp --stdio${flagStr}`;
  const quoted = shellSingleQuote(inner);
  return `if command -v bash >/dev/null 2>&1; then bash -lc ${quoted}; else sh -lc ${quoted}; fi`;
}

export async function openNativeSshAcpStream(
  streamId: string,
  cfg: SshConnectionConfig,
  command: string,
): Promise<void> {
  if (!SshNative) {
    throw new Error('当前平台暂不支持内置原生 SSH 模块');
  }
  await SshNative.openAcpStream(
    streamId,
    cfg.host.trim(),
    cfg.port || 22,
    cfg.username.trim(),
    cfg.authType === 'password' ? cfg.password ?? '' : null,
    cfg.authType === 'key' ? cfg.privateKey ?? '' : null,
    cfg.authType === 'key' ? cfg.passphrase ?? null : null,
    command,
  );
}

export async function writeNativeSshAcpStream(streamId: string, data: string): Promise<void> {
  if (!SshNative) throw new Error('SSH 模块未就绪');
  await SshNative.writeAcpStream(streamId, data);
}

export function closeNativeSshAcpStream(streamId: string): void {
  if (!SshNative) return;
  SshNative.closeAcpStream(streamId);
}

export async function saveBase64ToLocalDownloads(
  fileName: string,
  mimeType: string,
  base64Data: string,
): Promise<string> {
  if (!SshNative?.saveBase64ToDownloads) {
    throw new Error('当前平台暂不支持直接保存到系统下载目录');
  }
  return SshNative.saveBase64ToDownloads(fileName, mimeType || 'application/octet-stream', base64Data);
}

export async function downloadSftpFileToDownloads(
  cfg: SshConnectionConfig,
  remotePath: string,
  fileName: string,
  mimeType: string,
  onProgress?: (percent: number, bytesWritten: number, totalBytes: number) => void,
): Promise<string> {
  if (!SshNative?.downloadSftpToDownloads) {
    throw new Error('当前平台暂不支持 SFTP 流式下载');
  }
  const downloadId = `sftp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const emitter = getSshEventEmitter();
  const sub =
    emitter && onProgress
      ? emitter.addListener('fileDownloadProgress', (rawEv: unknown) => {
          const ev = rawEv as { downloadId?: string; bytesWritten?: number; totalBytes?: number; percent?: number };
          if (ev.downloadId === downloadId) {
            onProgress(ev.percent ?? -1, ev.bytesWritten ?? 0, ev.totalBytes ?? -1);
          }
        })
      : null;

  try {
    return await SshNative.downloadSftpToDownloads(
      downloadId,
      cfg.host.trim(),
      cfg.port || 22,
      cfg.username.trim(),
      cfg.authType === 'password' ? cfg.password ?? '' : null,
      cfg.authType === 'key' ? cfg.privateKey ?? '' : null,
      cfg.authType === 'key' ? cfg.passphrase ?? null : null,
      remotePath,
      fileName,
      mimeType || 'application/octet-stream',
    );
  } finally {
    sub?.remove();
  }
}

export async function beginNativeLocalDownload(
  downloadId: string,
  fileName: string,
  mimeType: string,
): Promise<string> {
  if (!SshNative?.beginLocalDownload) {
    throw new Error('当前平台暂不支持流式保存到本地');
  }
  return SshNative.beginLocalDownload(downloadId, fileName, mimeType || 'application/octet-stream');
}

export async function downloadCoderPtyFileToDownloads(
  wsUrl: string,
  sessionToken: string,
  fileName: string,
  mimeType: string,
  totalBytes: number,
  onProgress?: (percent: number, bytesWritten: number, totalBytes: number) => void,
): Promise<string> {
  if (!SshNative?.downloadCoderPtyToDownloads) {
    throw new Error('当前平台暂不支持 Coder 原生流式下载');
  }
  const downloadId = `coderdl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const emitter = getSshEventEmitter();
  const sub =
    emitter && onProgress
      ? emitter.addListener('fileDownloadProgress', (rawEv: unknown) => {
          const ev = rawEv as {
            downloadId?: string;
            bytesWritten?: number;
            totalBytes?: number;
            percent?: number;
          };
          if (ev.downloadId === downloadId) {
            onProgress(ev.percent ?? -1, ev.bytesWritten ?? 0, ev.totalBytes ?? -1);
          }
        })
      : null;

  try {
    return await SshNative.downloadCoderPtyToDownloads(
      downloadId,
      wsUrl,
      sessionToken,
      fileName,
      mimeType || 'application/octet-stream',
      totalBytes > 0 ? totalBytes : -1,
    );
  } finally {
    sub?.remove();
  }
}

export async function appendNativeLocalDownloadBase64(
  downloadId: string,
  base64Chunk: string,
): Promise<number> {
  if (!SshNative?.appendLocalDownloadBase64) {
    throw new Error('当前平台暂不支持流式写入');
  }
  return SshNative.appendLocalDownloadBase64(downloadId, base64Chunk);
}

export async function finishNativeLocalDownload(downloadId: string): Promise<string> {
  if (!SshNative?.finishLocalDownload) {
    throw new Error('当前平台暂不支持完成保存');
  }
  return SshNative.finishLocalDownload(downloadId);
}

export function abortNativeLocalDownload(downloadId: string): void {
  SshNative?.abortLocalDownload?.(downloadId);
}

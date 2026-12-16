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

export async function runSshCommand(
  cfg: SshConnectionConfig,
  command: string,
  timeoutMs = 15000,
): Promise<string> {
  if (!SshNative) {
    throw new Error('当前平台暂不支持内置原生 SSH 模块（请使用 Android 客户端）');
  }
  const wrapped = `bash -lc ${JSON.stringify(command)}`;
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
  return `bash -lc "export PATH=\\"$HOME/.local/bin:$HOME/bin:/usr/local/bin:$PATH\\"; ${cdPrefix}exec '${safeBin}' acp --stdio${flagStr}"`;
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

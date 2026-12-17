import { EmitterSubscription } from 'react-native';
import {
  ConnectionMode,
  ConnectionStatus,
  JsonRpcNotification,
  JsonRpcRequest,
  JsonRpcResponse,
  ProtocolLogEntry,
  SshConnectionConfig,
} from '../types/acp';
import { decodeWsData, encodeUtf8, stripAnsi } from './coderClient';
import {
  closeNativeSshAcpStream,
  getSshEventEmitter,
  openNativeSshAcpStream,
  writeNativeSshAcpStream,
} from './sshClient';

export interface AcpClientConfig {
  mode: ConnectionMode;
  endpoint: string;
  token?: string;
  headers?: Record<string, string>;
  sshConfig?: SshConnectionConfig;
  sshCommand?: string;
}

type RNWebSocketConstructor = new (
  url: string,
  protocols?: string | string[],
  options?: { headers?: Record<string, string> },
) => WebSocket;

type NotificationHandler = (notification: JsonRpcNotification) => void;
type ServerRequestHandler = (request: JsonRpcRequest) => void;
type StatusHandler = (status: ConnectionStatus, latencyMs: number, errorMessage?: string) => void;
type LogHandler = (entry: ProtocolLogEntry) => void;

/**
 * Real Antigravity ACP v1 WebSocket JSON-RPC 2.0 Client.
 * Supports:
 * - Standard WebSocket / SSH Tunnel / LAN Bridge (`agy-acp-bridge`)
 * - Coder PTY WebSocket (`mode: 'coder-pty'`) talking directly to `agy acp --stdio`
 */
export class AgyAcpClient {
  private config: AcpClientConfig;
  private ws: WebSocket | null = null;
  private requestId = 1;
  private pending = new Map<
    number | string,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private notificationHandlers = new Set<NotificationHandler>();
  private serverRequestHandlers = new Set<ServerRequestHandler>();
  private statusHandlers = new Set<StatusHandler>();
  private logHandlers = new Set<LogHandler>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private status: ConnectionStatus = 'disconnected';
  private latencyMs = 0;
  private lineBuffer = '';
  private sshStreamId: string | null = null;
  private sshConnected = false;
  private sshSubs: EmitterSubscription[] = [];

  constructor(config: AcpClientConfig) {
    this.config = config;
  }

  public updateConfig(next: Partial<AcpClientConfig>) {
    this.config = { ...this.config, ...next };
  }

  public getConfig(): AcpClientConfig {
    return this.config;
  }

  public isConnected(): boolean {
    if (this.config.mode === 'ssh') return this.sshConnected;
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public onNotification(handler: NotificationHandler): () => void {
    this.notificationHandlers.add(handler);
    return () => this.notificationHandlers.delete(handler);
  }

  public onServerRequest(handler: ServerRequestHandler): () => void {
    this.serverRequestHandlers.add(handler);
    return () => this.serverRequestHandlers.delete(handler);
  }

  public onStatus(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.status, this.latencyMs);
    return () => this.statusHandlers.delete(handler);
  }

  public onLog(handler: LogHandler): () => void {
    this.logHandlers.add(handler);
    return () => this.logHandlers.delete(handler);
  }

  private emitStatus(status: ConnectionStatus, latencyMs = this.latencyMs, errorMessage?: string) {
    this.status = status;
    this.latencyMs = latencyMs;
    this.statusHandlers.forEach((fn) => fn(status, latencyMs, errorMessage));
  }

  private emitLog(direction: 'in' | 'out', method: string, payload: unknown) {
    const timestamp = new Date().toTimeString().slice(0, 8);
    const entry: ProtocolLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      direction,
      timestamp,
      method,
      payload: typeof payload === 'string' ? payload : JSON.stringify(payload ?? {}),
    };
    this.logHandlers.forEach((fn) => fn(entry));
  }

  private dispatchJsonMessage(line: string) {
    const trimmed = line.trim();
    if (!trimmed) return;

    // Extract JSON object even if PTY prefixed control text
    const jsonStart = trimmed.indexOf('{');
    if (jsonStart < 0) return;
    const candidate = trimmed.slice(jsonStart);

    try {
      const msg = JSON.parse(candidate);
      if (msg.jsonrpc !== '2.0') return;

      // Response to our outgoing request
      if (msg.id !== undefined && msg.method === undefined) {
        const waiter = this.pending.get(msg.id);
        if (waiter) {
          this.pending.delete(msg.id);
          const res = msg as JsonRpcResponse;
          this.emitLog('in', `res#${res.id}`, res.error ?? res.result);
          if (res.error) {
            waiter.reject(new Error(res.error.message || `RPC Error ${res.error.code}`));
          } else {
            waiter.resolve(res.result);
          }
        }
        return;
      }

      // Server -> Client RPC Request (e.g. session/request_permission)
      if (msg.id !== undefined && typeof msg.method === 'string') {
        this.emitLog('in', `req:${msg.method}`, msg.params ?? {});
        this.serverRequestHandlers.forEach((fn) => fn(msg as JsonRpcRequest));
        return;
      }

      // Server -> Client Notification (e.g. session/update)
      if (typeof msg.method === 'string') {
        this.emitLog('in', msg.method, msg.params ?? {});
        this.notificationHandlers.forEach((fn) => fn(msg as JsonRpcNotification));
      }
    } catch {
      // Ignore non-JSON PTY banner/prompt lines
    }
  }

  public connect() {
    this.disconnect();
    this.lineBuffer = '';

    // Native SSH ACP transport (runs `agy acp --stdio` directly over SSH exec channel)
    if (this.config.mode === 'ssh') {
      const sshCfg = this.config.sshConfig;
      const sshCmd = this.config.sshCommand;
      if (!sshCfg || !sshCmd) {
        this.emitStatus('disconnected', 0, '未配置 SSH 连接信息');
        return;
      }
      const emitter = getSshEventEmitter();
      if (!emitter) {
        this.emitStatus('disconnected', 0, '当前平台不支持内置原生 SSH 模块');
        return;
      }

      const sid = `ssh-acp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      this.sshStreamId = sid;
      this.sshConnected = false;
      this.emitStatus('connecting', 0);

      this.sshSubs = [
        emitter.addListener('sshAcpOpen', (ev: { streamId?: string; latencyMs?: number }) => {
          if (ev.streamId !== this.sshStreamId) return;
          this.sshConnected = true;
          this.emitStatus('connected', ev.latencyMs ?? 1);
        }),
        emitter.addListener('sshAcpData', (ev: { streamId?: string; data?: string }) => {
          if (ev.streamId !== this.sshStreamId || !ev.data) return;
          this.lineBuffer += stripAnsi(ev.data);
          const parts = this.lineBuffer.split('\n');
          this.lineBuffer = parts.pop() ?? '';
          for (const line of parts) {
            this.dispatchJsonMessage(line);
          }
        }),
        emitter.addListener('sshAcpError', (ev: { streamId?: string; message?: string }) => {
          if (ev.streamId !== this.sshStreamId) return;
          this.sshConnected = false;
          this.emitStatus('disconnected', 0, ev.message || 'SSH 连接失败');
        }),
        emitter.addListener('sshAcpClose', (ev: { streamId?: string; reason?: string }) => {
          if (ev.streamId !== this.sshStreamId) return;
          this.sshConnected = false;
          this.emitStatus('disconnected', 0, ev.reason);
        }),
      ];

      openNativeSshAcpStream(sid, sshCfg, sshCmd).catch((err) => {
        if (this.sshStreamId !== sid) return;
        this.sshConnected = false;
        this.emitStatus('disconnected', 0, err instanceof Error ? err.message : 'SSH 连接失败');
      });
      return;
    }

    if (!this.config.endpoint.trim()) {
      this.emitStatus('disconnected', 0, '未配置 WebSocket 地址');
      return;
    }

    this.emitStatus('connecting', 0);

    try {
      const base = this.config.endpoint.trim();
      const isCoderPty = this.config.mode === 'coder-pty';
      const url =
        !isCoderPty && this.config.token
          ? `${base}${base.includes('?') ? '&' : '?'}token=${encodeURIComponent(this.config.token)}`
          : base;

      const headers = this.config.headers ? { ...this.config.headers } : undefined;
      const WS = WebSocket as unknown as RNWebSocketConstructor;
      const ws = headers ? new WS(url, undefined, { headers }) : new WebSocket(url);
      if (isCoderPty) {
        ws.binaryType = 'arraybuffer';
      }
      this.ws = ws;

      const connectStart = Date.now();

      ws.onopen = () => {
        if (this.ws !== ws) return;
        const rtt = Math.max(1, Date.now() - connectStart);
        this.emitStatus('connected', rtt);
        if (!isCoderPty) {
          this.startPingLoop();
        }
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws) return;
        const raw = decodeWsData(event.data);
        if (!raw) return;

        if (isCoderPty) {
          this.lineBuffer += stripAnsi(raw);
          const parts = this.lineBuffer.split('\n');
          this.lineBuffer = parts.pop() ?? '';
          for (const line of parts) {
            this.dispatchJsonMessage(line);
          }
        } else {
          for (const line of raw.split('\n')) {
            this.dispatchJsonMessage(line);
          }
        }
      };

      ws.onerror = (ev) => {
        if (this.ws !== ws) return;
        const detail = (ev as unknown as { message?: string })?.message;
        this.emitStatus(
          'disconnected',
          0,
          detail ? `WebSocket 连接失败: ${detail}` : 'WebSocket 连接失败，请检查地址、Token 或网络',
        );
      };

      ws.onclose = (ev) => {
        if (this.ws !== ws) return;
        this.stopPingLoop();
        const reason = ev.reason || (ev.code === 4001 ? '鉴权 Token 无效' : undefined);
        this.emitStatus('disconnected', 0, reason);
      };
    } catch (err) {
      this.emitStatus('disconnected', 0, err instanceof Error ? err.message : '连接异常');
    }
  }

  public disconnect() {
    this.stopPingLoop();
    this.lineBuffer = '';
    if (this.sshStreamId) {
      closeNativeSshAcpStream(this.sshStreamId);
      this.sshStreamId = null;
    }
    this.sshConnected = false;
    this.sshSubs.forEach((s) => s.remove());
    this.sshSubs = [];
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.pending.forEach((p) => p.reject(new Error('连接已断开')));
    this.pending.clear();
  }

  private startPingLoop() {
    this.stopPingLoop();
    const doPing = async () => {
      if (!this.isConnected()) return;
      const start = Date.now();
      try {
        await this.sendRequest('bridge.ping', {});
        const rtt = Math.max(1, Date.now() - start);
        this.emitStatus('connected', rtt);
      } catch {
        // Pure ACP endpoint without bridge.ping
      }
    };
    doPing();
    this.pingTimer = setInterval(doPing, 6000);
  }

  private stopPingLoop() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private writeWire(payload: unknown) {
    const serialized = JSON.stringify(payload);
    if (this.config.mode === 'ssh') {
      if (!this.sshConnected || !this.sshStreamId) return;
      writeNativeSshAcpStream(this.sshStreamId, `${serialized}\n`).catch(() => undefined);
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (this.config.mode === 'coder-pty') {
      // Coder PTY WebSocket enforces a per-frame size limit (sending multi-MB payloads like
      // 4 base64 images in a single frame triggers WS 1009 Message Too Big and drops the connection).
      // Split into 16 KB chunks — the remote stdin stream reassembles up to the trailing `\n`.
      const line = `${serialized}\n`;
      const CHUNK_CHARS = 16384;
      for (let i = 0; i < line.length; i += CHUNK_CHARS) {
        const slice = line.slice(i, i + CHUNK_CHARS);
        this.ws.send(encodeUtf8(JSON.stringify({ data: slice })));
      }
    } else {
      this.ws.send(serialized);
    }
  }

  public async sendRequest<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
    timeoutMs?: number,
  ): Promise<T> {
    if (!this.isConnected()) {
      throw new Error('未连接到 agy acp 服务端');
    }
    const id = this.requestId++;
    const req: JsonRpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };
    this.emitLog('out', method, params);

    return new Promise<T>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      if (timeoutMs && timeoutMs > 0) {
        timer = setTimeout(() => {
          if (this.pending.has(id)) {
            this.pending.delete(id);
            reject(new Error(`RPC 请求超时 (${method})`));
          }
        }, timeoutMs);
      }
      this.pending.set(id, {
        resolve: (v) => {
          if (timer) clearTimeout(timer);
          resolve(v as T);
        },
        reject: (err) => {
          if (timer) clearTimeout(timer);
          reject(err);
        },
      });
      this.writeWire(req);
    });
  }

  public async checkAlive(timeoutMs = 4500): Promise<boolean> {
    if (!this.isConnected()) return false;
    const start = Date.now();
    try {
      await this.sendRequest('session/list', {}, timeoutMs);
      const rtt = Math.max(1, Date.now() - start);
      this.emitStatus('connected', rtt);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // An auth-required JSON-RPC error still proves the TCP/PTY pipe is alive!
      if (msg.toLowerCase().includes('auth')) return true;
      return false;
    }
  }

  public sendResponse(id: number | string, result?: unknown, error?: { code: number; message: string }) {
    if (!this.isConnected()) return;
    const payload: JsonRpcResponse = error
      ? { jsonrpc: '2.0', id, error }
      : { jsonrpc: '2.0', id, result: result ?? {} };
    this.emitLog('out', `res#${id}`, error ?? result ?? {});
    this.writeWire(payload);
  }
}

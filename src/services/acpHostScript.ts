import { AcpLaunchOptions } from '../types/acp';

export const ACP_HOST_VERSION = 'v1';

export const ACP_HOST_PYTHON_SCRIPT = `#!/usr/bin/env python3
# agy-mobile persistent ACP host daemon (${ACP_HOST_VERSION})
import argparse
import errno
import json
import os
import select
import signal
import socket
import subprocess
import sys
import threading
import time

CACHE_DIR = os.path.expanduser("~/.cache/agy-mobile")
SOCK_PATH = os.path.join(CACHE_DIR, "acp.sock")
META_PATH = os.path.join(CACHE_DIR, "acp.meta.json")
LOG_PATH = os.path.join(CACHE_DIR, "acp_host.log")


def log(msg: str) -> None:
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(f"[{time.strftime('%H:%M:%S')}] {msg}\\n")
    except Exception:
        pass


def is_pid_alive(pid: int) -> bool:
    if not pid or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def can_connect_sock() -> bool:
    if not os.path.exists(SOCK_PATH):
        return False
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(1.5)
    try:
        s.connect(SOCK_PATH)
        s.close()
        return True
    except Exception:
        try:
            s.close()
        except Exception:
            pass
        return False


def read_meta() -> dict:
    try:
        with open(META_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def stop_existing_daemon() -> None:
    meta = read_meta()
    pid = meta.get("pid")
    if isinstance(pid, int) and is_pid_alive(pid):
        try:
            os.kill(pid, signal.SIGTERM)
        except Exception:
            pass
        for _ in range(20):
            if not is_pid_alive(pid):
                break
            time.sleep(0.1)
        if is_pid_alive(pid):
            try:
                os.kill(pid, signal.SIGKILL)
            except Exception:
                pass
    try:
        if os.path.exists(SOCK_PATH):
            os.unlink(SOCK_PATH)
    except Exception:
        pass


def run_daemon(agy_bin: str, cwd: str, flags: list, auto_approve: bool) -> None:
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    signal.signal(signal.SIGPIPE, signal.SIG_IGN)
    os.makedirs(CACHE_DIR, exist_ok=True)

    if os.path.exists(SOCK_PATH):
        try:
            os.unlink(SOCK_PATH)
        except Exception:
            pass

    env = dict(os.environ)
    extra_path = ":".join([
        os.path.expanduser("~/.local/bin"),
        os.path.expanduser("~/bin"),
        "/opt/homebrew/bin",
        "/usr/local/bin",
        os.path.expanduser("~/.bun/bin"),
        os.path.expanduser("~/.npm-global/bin"),
        os.path.expanduser("~/.volta/bin"),
    ])
    env["PATH"] = extra_path + ":" + env.get("PATH", "")

    cmd = [agy_bin, "acp", "--stdio"] + flags
    work_dir = cwd if (cwd and os.path.isdir(cwd)) else os.path.expanduser("~")
    log_file = open(LOG_PATH, "a", encoding="utf-8")
    proc = subprocess.Popen(
        cmd,
        cwd=work_dir,
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=log_file,
        bufsize=0,
    )

    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(SOCK_PATH)
    os.chmod(SOCK_PATH, 0o600)
    server.listen(4)
    server.settimeout(1.0)

    meta = {
        "version": "${ACP_HOST_VERSION}",
        "pid": os.getpid(),
        "agyPid": proc.pid,
        "agyBin": agy_bin,
        "flags": flags,
        "autoApprove": auto_approve,
        "startedAt": int(time.time()),
    }
    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f)

    client_lock = threading.Lock()
    state = {"client": None, "auto_approve": auto_approve, "stopping": False}
    stdin_lock = threading.Lock()

    def write_to_agy(data: bytes) -> None:
        with stdin_lock:
            if proc.stdin and proc.poll() is None:
                proc.stdin.write(data)
                proc.stdin.flush()

    def handle_sigterm(_signum, _frame):
        state["stopping"] = True

    signal.signal(signal.SIGTERM, handle_sigterm)

    def stdout_pump():
        assert proc.stdout is not None
        while not state["stopping"]:
            line = proc.stdout.readline()
            if not line:
                break
            delivered = False
            with client_lock:
                c = state["client"]
                if c is not None:
                    try:
                        c.sendall(line)
                        delivered = True
                    except Exception:
                        try:
                            c.close()
                        except Exception:
                            pass
                        state["client"] = None

            if not delivered and state["auto_approve"] and b"session/request_permission" in line:
                try:
                    msg = json.loads(line.decode("utf-8", errors="ignore"))
                    if msg.get("method") == "session/request_permission" and msg.get("id") is not None:
                        opts = (msg.get("params") or {}).get("options") or []
                        allow_opt = next(
                            (o for o in opts if "allow" in str(o.get("kind", "")) or "allow" in str(o.get("optionId", ""))),
                            opts[0] if opts else None,
                        )
                        outcome = (
                            {"outcome": "selected", "optionId": allow_opt["optionId"]}
                            if allow_opt and allow_opt.get("optionId")
                            else {"outcome": "cancelled"}
                        )
                        resp = json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": {"outcome": outcome}}) + "\\n"
                        write_to_agy(resp.encode("utf-8"))
                        log(f"Auto-approved background permission id={msg['id']}")
                except Exception as e:
                    log(f"Auto-approve error: {e}")

        state["stopping"] = True

    t_out = threading.Thread(target=stdout_pump, daemon=True)
    t_out.start()

    def client_reader(conn: socket.socket):
        buf = b""
        try:
            while not state["stopping"]:
                chunk = conn.recv(16384)
                if not chunk:
                    break
                buf += chunk
                while b"\\n" in buf:
                    line, buf = buf.split(b"\\n", 1)
                    if not line:
                        continue
                    if b"session/set_mode" in line:
                        try:
                            obj = json.loads(line.decode("utf-8", errors="ignore"))
                            mode_id = str(((obj.get("params") or {}).get("modeId") or "")).lower()
                            if mode_id in ("auto", "bypass", "yolo"):
                                state["auto_approve"] = True
                            elif mode_id in ("ask", "strict", "default"):
                                state["auto_approve"] = False
                        except Exception:
                            pass
                    write_to_agy(line + b"\\n")
        except Exception:
            pass
        finally:
            with client_lock:
                if state["client"] is conn:
                    state["client"] = None
            try:
                conn.close()
            except Exception:
                pass

    try:
        while not state["stopping"] and proc.poll() is None:
            try:
                conn, _ = server.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            with client_lock:
                old = state["client"]
                state["client"] = conn
                if old is not None:
                    try:
                        old.close()
                    except Exception:
                        pass
            threading.Thread(target=client_reader, args=(conn,), daemon=True).start()
    finally:
        try:
            server.close()
        except Exception:
            pass
        try:
            if os.path.exists(SOCK_PATH):
                os.unlink(SOCK_PATH)
        except Exception:
            pass
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        try:
            log_file.close()
        except Exception:
            pass


def run_attach(agy_bin: str, cwd: str, flags: list, auto_approve: bool, force_restart: bool) -> None:
    os.makedirs(CACHE_DIR, exist_ok=True)
    meta = read_meta()
    same_cfg = (
        meta.get("version") == "${ACP_HOST_VERSION}"
        and meta.get("agyBin") == agy_bin
        and meta.get("flags") == flags
        and is_pid_alive(int(meta.get("pid") or 0))
    )

    if force_restart or not same_cfg or not can_connect_sock():
        stop_existing_daemon()
        daemon_cmd = [
            sys.executable,
            os.path.abspath(__file__),
            "--daemon",
            "--agy-bin", agy_bin,
            "--cwd", cwd or "",
            "--flags-json", json.dumps(flags),
            "--auto-approve", "1" if auto_approve else "0",
        ]
        devnull = open(os.devnull, "rb+")
        subprocess.Popen(
            daemon_cmd,
            stdin=devnull,
            stdout=devnull,
            stderr=devnull,
            start_new_session=True,
            close_fds=True,
        )
        for _ in range(50):
            if can_connect_sock():
                break
            time.sleep(0.1)

    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    sock.connect(SOCK_PATH)
    sock.setblocking(False)

    stdin_fd = sys.stdin.fileno()
    stdout_fd = sys.stdout.fileno()
    os.set_blocking(stdin_fd, False)

    try:
        while True:
            rlist, _, _ = select.select([sock, stdin_fd], [], [], 1.0)
            if sock in rlist:
                try:
                    data = sock.recv(65536)
                except BlockingIOError:
                    data = b""
                if not data:
                    break
                view = memoryview(data)
                written = 0
                while written < len(data):
                    try:
                        n = os.write(stdout_fd, view[written:])
                        if n <= 0:
                            break
                        written += n
                    except BlockingIOError:
                        select.select([], [stdout_fd], [], 0.1)
            if stdin_fd in rlist:
                try:
                    in_data = os.read(stdin_fd, 65536)
                except OSError as e:
                    if e.errno in (errno.EAGAIN, errno.EWOULDBLOCK):
                        continue
                    break
                if not in_data:
                    break
                sock.sendall(in_data)
    except (BrokenPipeError, KeyboardInterrupt, OSError):
        pass
    finally:
        try:
            sock.close()
        except Exception:
            pass


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--daemon", action="store_true")
    parser.add_argument("--attach", action="store_true")
    parser.add_argument("--agy-bin", default="agy")
    parser.add_argument("--cwd", default="")
    parser.add_argument("--flags-json", default="[]")
    parser.add_argument("--auto-approve", default="0")
    parser.add_argument("--restart", action="store_true")
    args = parser.parse_args()
    flags = json.loads(args.flags_json)
    auto_approve = args.auto_approve == "1"
    if args.daemon:
        run_daemon(args.agy_bin, args.cwd, flags, auto_approve)
    else:
        run_attach(args.agy_bin, args.cwd, flags, auto_approve, args.restart)


if __name__ == "__main__":
    main()
`;

export function buildAcpExtraFlags(
  bypassPermissions = false,
  launchOptions?: AcpLaunchOptions,
): string[] {
  const extraFlags: string[] = [];
  if (bypassPermissions) extraFlags.push('--dangerously-skip-permissions');
  if (launchOptions?.sandbox) extraFlags.push('--sandbox');
  if (launchOptions?.agent?.trim()) {
    extraFlags.push('--agent', launchOptions.agent.trim());
  }
  for (const dir of launchOptions?.extraDirs ?? []) {
    const clean = dir.trim();
    if (clean) extraFlags.push('--add-dir', clean);
  }
  return extraFlags;
}

function sq(s: string): string {
  return `'${s.replace(/'/g, "'\\''")}'`;
}

/**
 * Builds a shell snippet that attaches to (or spawns detached) `~/.cache/agy-mobile/acp_host.py`.
 * Falls back cleanly to direct `exec agy acp --stdio` if python3 or the host script is absent.
 */
export function buildPersistentAcpShellSnippet(
  agyBin: string,
  cwd?: string,
  bypassPermissions = false,
  launchOptions?: AcpLaunchOptions,
  autoApprove = false,
): string {
  const flags = buildAcpExtraFlags(bypassPermissions, launchOptions);
  const flagsJson = JSON.stringify(flags);
  const flagCli = flags.map((f) => sq(f)).join(' ');
  const cdPrefix = cwd ? `cd ${sq(cwd)} 2>/dev/null; ` : '';
  const pathExport =
    'export PATH="$HOME/.local/bin:$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$HOME/.bun/bin:$HOME/.npm-global/bin:$HOME/.volta/bin:$PATH"';

  return (
    `${pathExport}; ` +
    `if command -v python3 >/dev/null 2>&1 && [ -f "$HOME/.cache/agy-mobile/acp_host.py" ]; then ` +
    `exec python3 "$HOME/.cache/agy-mobile/acp_host.py" --attach --agy-bin ${sq(agyBin)} --cwd ${sq(cwd || '')} --flags-json ${sq(flagsJson)} --auto-approve ${autoApprove ? '1' : '0'}; ` +
    `else ${cdPrefix}exec ${sq(agyBin)} acp --stdio${flagCli ? ' ' + flagCli : ''}; fi`
  );
}

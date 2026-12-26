"""Start the prediction API, then open the dashboard on the local network."""

from contextlib import ExitStack, closing
import errno
from http.client import HTTPConnection, HTTPException
from importlib.util import find_spec
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
from time import monotonic, sleep
from urllib.parse import urlsplit
import webbrowser

if os.name == "nt":
    import msvcrt
else:
    import fcntl


API_HOST = "127.0.0.1"
API_PORT = 8000
API_URL = f"http://{API_HOST}:{API_PORT}"
BACKEND_STARTUP_TIMEOUT = 30


def claim_launcher(lock):
    """Let one launcher own startup and release the lock on exit."""
    try:
        if os.name == "nt":
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as error:
        if error.errno not in {errno.EACCES, errno.EAGAIN, errno.EDEADLK}:
            raise
        return False
    return True


def get_local(url, path=None):
    try:
        address = urlsplit(url)
        if address.scheme != "http" or address.hostname not in {"127.0.0.1", "localhost", "::1"}:
            return None, b""
        with closing(HTTPConnection(address.hostname, address.port, timeout=1)) as connection:
            connection.request("GET", path or address.path or "/")
            response = connection.getresponse()
            return response.status, response.read(64 * 1024)
    except (ValueError, OSError, HTTPException):
        return None, b""


def get_local_json(url, path):
    status, body = get_local(url, path)
    try:
        payload = json.loads(body)
    except ValueError:
        payload = None
    return status, payload if isinstance(payload, dict) else {}


def api_status(url):
    status, payload = get_local_json(url, "/api/health")
    if (status, payload.get("status")) in ((200, "ok"), (503, "degraded")):
        return payload["status"]
    return None


def serves_dashboard(url):
    status, html = get_local(url)
    return status == 200 and b'"/@vite/client"' in html and b'<main id="prediction"' in html


def find_running_dashboard(frontend):
    # Vite records the actual port after it starts listening. During startup
    # the lock exists but its URL has not been published yet.
    lock_directory = frontend / "node_modules" / ".vite" / "lock"
    deadline = monotonic() + 2

    while True:
        starting = False
        for lock in lock_directory.glob("*.json"):
            try:
                record = json.loads(lock.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            if not isinstance(record, dict) or record.get("command") != "dev":
                continue
            if record.get("root") != str(frontend):
                continue
            urls = record.get("urls")
            if urls is None:
                starting = True
                continue
            local_urls = urls.get("local") if isinstance(urls, dict) else None
            if not isinstance(local_urls, list):
                continue
            network_urls = urls.get("network", [])
            for url in local_urls:
                if isinstance(url, str) and serves_dashboard(url):
                    return url, network_urls

        if not starting or monotonic() >= deadline:
            return None
        sleep(0.1)


def open_dashboard(dashboard):
    url, network_urls = dashboard
    print(f"Smart Loan is already running at {url}", flush=True)
    if not network_urls:
        print(
            "For network access, stop the local-only Vite process and run this script again.",
            file=sys.stderr,
        )
    for network_url in network_urls:
        print(f"Network: {network_url}", flush=True)
    if os.environ.get("BROWSER", "").lower() != "none":
        webbrowser.open(url)


def stop_process(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def wait_for_backend(process):
    deadline = monotonic() + BACKEND_STARTUP_TIMEOUT
    while monotonic() < deadline:
        if (code := process.poll()) is not None:
            raise RuntimeError(f"The backend exited during startup (status {code}). Check its output above.")
        match api_status(API_URL):
            case "ok":
                return
            case "degraded":
                raise RuntimeError("The backend is missing one or more model files. Check its output above.")
        sleep(0.1)
    raise RuntimeError(f"The backend did not become ready within {BACKEND_STARTUP_TIMEOUT} seconds.")


def start_backend(project, processes):
    state = api_status(API_URL)
    if state:
        status, schema = get_local_json(API_URL, "/openapi.json")
        info = schema.get("info")
        if status != 200 or not isinstance(info, dict) or info.get("title") != "Smart Loan Prediction":
            raise RuntimeError(f"Port {API_PORT} is already in use by another service.")
        if state == "degraded":
            raise RuntimeError("The running backend is missing one or more model files.")
        print(f"Using the running backend at {API_URL}", flush=True)
        return None

    if find_spec("uvicorn") is None:
        raise RuntimeError("Install backend dependencies with python -m pip install -r backend/requirements.txt.")
    print(f"Starting the backend at {API_URL}", flush=True)
    command = [
        sys.executable, "-m", "uvicorn", "backend.main:app",
        "--host", API_HOST, "--port", str(API_PORT), "--no-access-log",
    ]
    backend = subprocess.Popen(command, cwd=project)
    processes.callback(stop_process, backend)
    wait_for_backend(backend)
    return backend


def run_dashboard(project, frontend, frontend_command):
    dashboard = find_running_dashboard(frontend)
    if dashboard and api_status(dashboard[0]) == "ok":
        open_dashboard(dashboard)
        return 0

    with ExitStack() as processes:
        backend = start_backend(project, processes)
        if dashboard:
            if api_status(dashboard[0]) != "ok":
                raise RuntimeError("The running Vite server cannot reach the backend. Stop Vite and try again.")
            open_dashboard(dashboard)
            return backend.wait() if backend is not None else 0

        print("Backend ready. Starting the frontend.", flush=True)
        env = {**os.environ, "SMART_LOAN_API_URL": API_URL}
        dashboard_process = subprocess.Popen(frontend_command, cwd=frontend, env=env)
        processes.callback(stop_process, dashboard_process)

        if backend is None:
            return dashboard_process.wait()

        while True:
            if (code := dashboard_process.poll()) is not None:
                return code
            if (code := backend.poll()) is not None:
                raise RuntimeError(f"The backend stopped (status {code}). Check its output above.")
            sleep(0.1)


def main():
    project = Path(__file__).resolve().parent
    frontend = project / "frontend"
    node = shutil.which("node")
    vite = frontend / "node_modules" / "vite" / "bin" / "vite.js"

    if node is None:
        print("Node.js was not found. Install Node.js and make sure node is on PATH.", file=sys.stderr)
        return 1

    if not vite.is_file():
        print("Frontend dependencies are missing. Run npm ci inside frontend/ first.", file=sys.stderr)
        return 1

    command = [node, str(vite), "--host", "0.0.0.0", "--mode", "live"]
    if os.environ.get("BROWSER", "").lower() != "none":
        command.append("--open")
    try:
        lock_path = frontend / "node_modules" / ".smart-loan-launcher.lock"
        with lock_path.open("a+b") as lock:
            while not claim_launcher(lock):
                dashboard = find_running_dashboard(frontend)
                if dashboard and api_status(dashboard[0]) == "ok":
                    open_dashboard(dashboard)
                    return 0
                sleep(0.1)
            return run_dashboard(project, frontend, command)
    except KeyboardInterrupt:
        return 130
    except (OSError, RuntimeError) as error:
        print(f"Could not run Smart Loan. {error}", file=sys.stderr)
        return 1


def exit_on_terminate(signum, _frame):
    raise SystemExit(128 + signum)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, exit_on_terminate)
    sys.exit(main())

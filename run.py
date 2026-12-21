"""Start the Vite frontend for access from this computer and the local network."""

import errno
from http.client import HTTPConnection, HTTPException
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from time import monotonic, sleep
from urllib.parse import urlsplit
import webbrowser

if os.name == "nt":
    import msvcrt
else:
    import fcntl


def claim_launcher(lock):
    """Let one run.py process start Vite, with the lock released on exit."""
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


def serves_dashboard(url):
    try:
        address = urlsplit(url)
        if address.scheme != "http" or address.hostname not in {"127.0.0.1", "localhost", "::1"}:
            return False
        connection = HTTPConnection(address.hostname, address.port, timeout=1)
        try:
            connection.request("GET", address.path or "/")
            response = connection.getresponse()
            if response.status != 200:
                return False
            html = response.read(64 * 1024)
            return b'"/@vite/client"' in html and b'<main id="prediction"' in html
        finally:
            connection.close()
    except (ValueError, OSError, HTTPException):
        return False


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


def main():
    frontend = Path(__file__).resolve().parent / "frontend"
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")

    if npm is None:
        print("npm was not found. Install Node.js and make sure npm is on PATH.", file=sys.stderr)
        return 1

    if not (frontend / "node_modules" / "vite" / "package.json").is_file():
        print("Frontend dependencies are missing. Run npm ci inside frontend/ first.", file=sys.stderr)
        return 1

    command = [npm, "run", "dev", "--", "--host", "0.0.0.0", "--open"]
    try:
        lock_path = frontend / "node_modules" / ".smart-loan-launcher.lock"
        with lock_path.open("a+b") as lock:
            while True:
                if running_dashboard := find_running_dashboard(frontend):
                    running_url, network_urls = running_dashboard
                    print(f"Smart Loan is already running at {running_url}", flush=True)
                    if not network_urls:
                        print(
                            "No network URL is available. If Vite was started for local access only, "
                            "stop it in its terminal and run this script again.",
                            file=sys.stderr,
                        )
                    for network_url in network_urls:
                        print(f"Network: {network_url}", flush=True)
                    if os.environ.get("BROWSER", "").lower() != "none":
                        webbrowser.open(running_url)
                    return 0
                if claim_launcher(lock):
                    return subprocess.run(command, cwd=frontend).returncode
                sleep(0.1)
    except KeyboardInterrupt:
        return 130
    except OSError as error:
        print(f"Could not start the frontend. {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

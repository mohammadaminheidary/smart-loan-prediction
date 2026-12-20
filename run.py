"""Start the Vite frontend and open it in the default browser."""

import os
from pathlib import Path
import shutil
import subprocess
import sys


def main():
    frontend = Path(__file__).resolve().parent / "frontend"
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")

    if npm is None:
        print("npm was not found. Install Node.js and make sure npm is on PATH.", file=sys.stderr)
        return 1

    if not (frontend / "node_modules" / "vite" / "package.json").is_file():
        print("Frontend dependencies are missing. Run npm ci inside frontend/ first.", file=sys.stderr)
        return 1

    command = [npm, "run", "dev", "--", "--host", "127.0.0.1", "--open"]
    try:
        return subprocess.run(command, cwd=frontend).returncode
    except KeyboardInterrupt:
        return 130
    except OSError as error:
        print(f"Could not start the frontend. {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

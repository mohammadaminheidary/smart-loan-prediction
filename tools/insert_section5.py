"""Insert (or refresh) Section 5 in the team notebook WITHOUT touching anybody else's cells.

Usage (from the repo root, after `git pull`):
    python tools/insert_section5.py                # edits src/main.ipynb in place
    python tools/insert_section5.py path/to/other.ipynb

It replaces everything from the heading '# 5. Hyperparameter Optimization' up to (not
including) '# 6. Model Evaluation' with the cells of
tools/section5_hyperparameter_optimization.ipynb.

The notebook is edited as plain JSON and written back with the same layout as before
(Colab/Jupyter style, key order kept), so `git diff` only shows Section 5.
Only the Python standard library is needed.
"""
import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
target = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "src" / "main.ipynb"
section = json.loads((here / "section5_hyperparameter_optimization.ipynb").read_text(encoding="utf-8"))["cells"]

raw = target.read_text(encoding="utf-8")
nb = json.loads(raw)
cells = nb["cells"]


def find(prefix):
    for k, c in enumerate(cells):
        if c["cell_type"] == "markdown" and "".join(c["source"]).lstrip().startswith(prefix):
            return k
    return None


start = find("# 5. Hyperparameter")
if start is None:
    raise SystemExit(f"Heading '# 5. Hyperparameter' not found in {target}")
end = find("# 6. Model Evaluation")
if end is None or end <= start:
    end = start + 1            # only the empty heading exists
cells[start:end] = section

text = json.dumps(nb, indent=2, ensure_ascii=False)
if raw.endswith("\n"):
    text += "\n"
target.write_text(text, encoding="utf-8")
print(f"Section 5 inserted into {target} ({len(section)} cells).")

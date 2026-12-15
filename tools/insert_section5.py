"""Insert (or refresh) Section 5 in the team notebook WITHOUT touching anybody else's cells.

Usage (from the repo root, after `git pull`):
    python tools/insert_section5.py                # edits src/main.ipynb in place
    python tools/insert_section5.py path/to/other.ipynb

It replaces everything from the heading '# 5. Hyperparameter Optimization' up to (not
including) '# 6. Model Evaluation' with the cells of
tools/section5_hyperparameter_optimization.ipynb, and keeps the file format
(indent=2, list-style sources) so `git diff` only shows Section 5.
"""
import json
import sys
from pathlib import Path

import nbformat as nbf

here = Path(__file__).resolve().parent
target = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "src" / "main.ipynb"
section = nbf.read(here / "section5_hyperparameter_optimization.ipynb", 4)
nb = nbf.read(target, 4)


def find(prefix):
    hits = [k for k, c in enumerate(nb.cells) if c.cell_type == "markdown" and c.source.lstrip().startswith(prefix)]
    if not hits:
        raise SystemExit(f"Heading '{prefix}' not found in {target}")
    return hits[0]


start = find("# 5. Hyperparameter")
try:
    end = find("# 6. Model Evaluation")
except SystemExit:
    end = start + 1            # only the empty heading exists
nb.cells[start:end] = section.cells
nbf.validate(nb)
obj = json.loads(nbf.writes(nb, version=4))
target.write_text(json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
print(f"Section 5 inserted into {target} ({len(section.cells)} cells).")

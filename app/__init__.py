"""Loose Ends application package.

The Python modules live here; the repo root keeps a thin ``serve.py`` entry
point so ``python3 serve.py`` (the README quickstart) is unchanged.

REPO_ROOT is the single source of truth for on-disk state that must live at
the repo root, NOT inside this package: the SQLite DB (loose-ends.db), the
log dir (logs/), and the UI (index.html). Since this package sits directly
under the repo root, the root is the parent of this file's directory.
"""

import os

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

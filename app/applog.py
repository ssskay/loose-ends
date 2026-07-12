"""One shared logger, writing to logs/loose-ends.log.

Spec guardrail: heavy logging from slice 1, one line per verdict/close
decision. Everything routes through this single logger so the log is a
faithful, append-only record of what happened and why.
"""

import logging
import os

from . import REPO_ROOT

# Anchored to the repo root, not this module's package dir — the log stays at
# logs/loose-ends.log next to the code, wherever the package moves.
_LOG_DIR = os.path.join(REPO_ROOT, "logs")
os.makedirs(_LOG_DIR, exist_ok=True)
LOG_PATH = os.path.join(_LOG_DIR, "loose-ends.log")

logger = logging.getLogger("loose-ends")
if not logger.handlers:
    logger.setLevel(logging.INFO)

    _fh = logging.FileHandler(LOG_PATH)
    _fh.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    logger.addHandler(_fh)

    _ch = logging.StreamHandler()
    _ch.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
    logger.addHandler(_ch)

    logger.propagate = False

#!/usr/bin/env python3
"""Loose Ends entry point.

The server (and every other module) lives in the ``app/`` package now; this
thin shim keeps the README quickstart unchanged:

    python3 serve.py   (then open http://localhost:8765)

All the real work is in app/server.py. Paths (loose-ends.db, logs/,
index.html) still anchor to this repo root — see app/__init__.py.
"""

from app.server import main

if __name__ == "__main__":
    main()

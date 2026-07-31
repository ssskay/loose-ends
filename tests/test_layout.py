"""Layout guardrails for the app/ package refactor.

Two things must survive the move of the Python modules into app/:

  1. On-disk state stays at the REPO ROOT, not inside the package. If store's
     DB path (or the log / index.html) ever resolved to app/ instead, every
     existing user's notes would silently "disappear." These asserts pin the
     anchoring.

  2. The thin root serve.py still boots the real server and serves the two
     Safari-free endpoints: GET / (the dashboard HTML) and GET /api/done-log
     (JSON). We deliberately do NOT touch GET /api/tabs — that would drive
     Safari via AppleScript, and the test suite never touches Safari.

The server boot uses the actual `python3 serve.py` entry point on a spare
port, so this is a real end-to-end check that the README quickstart works.
"""

import json
import os
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import REPO_ROOT  # noqa: E402
from app import applog, server, store  # noqa: E402


class TestStateAnchoredToRepoRoot(unittest.TestCase):
    def test_db_path_resolves_to_repo_root(self):
        self.assertEqual(store.DB_PATH, os.path.join(REPO_ROOT, "loose-ends.db"))
        # the directory of the DB is the repo root itself, not app/
        self.assertEqual(os.path.dirname(store.DB_PATH), REPO_ROOT)

    def test_log_path_resolves_to_repo_root(self):
        self.assertEqual(applog.LOG_PATH,
                         os.path.join(REPO_ROOT, "logs", "loose-ends.log"))

    def test_index_html_served_from_repo_root(self):
        self.assertEqual(server.HERE, REPO_ROOT)
        self.assertTrue(os.path.exists(os.path.join(REPO_ROOT, "index.html")))


def _free_port():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


class TestServeEntryPointBoots(unittest.TestCase):
    """`python3 serve.py` from the root serves GET / and /api/done-log."""

    @classmethod
    def setUpClass(cls):
        cls.port = _free_port()
        env = dict(os.environ, LOOSE_ENDS_PORT=str(cls.port))
        cls.proc = subprocess.Popen(
            [sys.executable, os.path.join(REPO_ROOT, "serve.py")],
            cwd=REPO_ROOT, env=env,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        cls.base = f"http://127.0.0.1:{cls.port}"
        # Wait for the server to accept connections. The budget is generous
        # because this races a cold Python start plus the DB/schema init in
        # main() — on a CI runner with a cold filesystem that took more than
        # the 5s this used to allow. The loop breaks the moment it connects,
        # so a fast machine pays nothing for the headroom.
        deadline = time.time() + 30
        while time.time() < deadline:
            if cls.proc.poll() is not None:
                out = cls.proc.stdout.read().decode("utf-8", "replace")
                raise RuntimeError(f"serve.py exited early:\n{out}")
            try:
                with urllib.request.urlopen(cls.base + "/", timeout=0.5) as r:
                    r.read()
                break
            except (urllib.error.URLError, ConnectionError, OSError):
                time.sleep(0.1)
        else:
            # Show what the child said — a silent timeout is undebuggable.
            cls.proc.terminate()
            try:
                out = cls.proc.communicate(timeout=5)[0].decode("utf-8", "replace")
            except subprocess.TimeoutExpired:
                cls.proc.kill()
                out = "(serve.py did not terminate)"
            raise RuntimeError(
                f"serve.py did not start listening within 30s.\nchild output:\n{out}")

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
            cls.proc.wait(timeout=5)

    def test_get_root_is_200_html(self):
        with urllib.request.urlopen(self.base + "/", timeout=2) as r:
            self.assertEqual(r.status, 200)
            self.assertTrue(r.headers.get("Content-Type", "").startswith("text/html"))
            body = r.read().decode("utf-8", "replace")
        self.assertIn("Loose Ends", body)

    def test_get_done_log_is_200_json(self):
        with urllib.request.urlopen(self.base + "/api/done-log", timeout=2) as r:
            self.assertEqual(r.status, 200)
            self.assertIn("application/json", r.headers.get("Content-Type", ""))
            data = json.loads(r.read().decode("utf-8"))
        # shape: {"entries": [...]}
        self.assertIn("entries", data)
        self.assertIsInstance(data["entries"], list)


if __name__ == "__main__":
    unittest.main()

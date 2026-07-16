"""The three UI surfaces must stay byte-identical.

Loose Ends renders the same dashboard from three places:

  * ``index.html``                              — the localhost Python app
  * ``extension/``                              — the Chrome-first dev copy
  * ``safari/.../Resources/``                   — what ships in Safari

They are hand-synced, and hand-syncing is exactly what let them drift apart
before: the July 2026 redesign landed in the extension only, so the Python app
sat on the old light UI for days while everyone assumed the two were "copies".

These tests make that failure loud and immediate instead of invisible:

  * index.html must CONTAIN ``extension/boot.js``, ``extension/app.js`` and
    ``dashboard.html``'s ``<style>`` block verbatim — index.html is those files
    inlined, plus nothing but the <script> tags that wrap them.
  * every shared extension file must be byte-identical to its Safari twin.

If you edited one copy, edit the others. To rebuild index.html mechanically,
inline extension/{boot.js,app.js} and dashboard.html's <style> + body between
the same <script>/<style> tags this test asserts.

``manifest.json`` is deliberately NOT compared: the two manifests differ by
design (the Safari bundle carries icons and its own version).
"""

import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension")
RES = os.path.join(ROOT, "safari", "Loose Ends", "Loose Ends Extension", "Resources")

# Every file the two extension copies share. manifest.json is excluded on purpose.
SHARED = ["app.js", "boot.js", "dashboard.html", "store.js", "keys.js",
          "clustering.js", "tabs.js", "payload.js", "backend.js", "brief.js", "sw.js"]


def read(*parts):
    with open(os.path.join(*parts), encoding="utf-8") as f:
        return f.read()


class TestIndexHtmlIsTheExtensionFrontend(unittest.TestCase):
    """index.html is the extension's frontend inlined — not a lookalike."""

    @classmethod
    def setUpClass(cls):
        cls.index = read(ROOT, "index.html")

    def assertInlined(self, source_name, source_text):
        self.assertIn(
            source_text.rstrip("\n"), self.index,
            f"index.html no longer contains {source_name} verbatim — the UI copies "
            f"have drifted. Re-inline {source_name} into index.html (see this "
            f"module's docstring).",
        )

    def test_boot_js_is_inlined_verbatim(self):
        self.assertInlined("extension/boot.js", read(EXT, "boot.js"))

    def test_app_js_is_inlined_verbatim(self):
        self.assertInlined("extension/app.js", read(EXT, "app.js"))

    def test_dashboard_style_block_is_inlined_verbatim(self):
        dash = read(EXT, "dashboard.html")
        style = dash[dash.index("<style>"):dash.index("</style>") + len("</style>")]
        self.assertInlined("dashboard.html's <style> block", style)

    def test_index_html_inlines_rather_than_links_scripts(self):
        # the Python app has no keys.js/backend.js next to it — those are the
        # extension's ported backend. index.html talks to serve.py over fetch.
        self.assertNotIn("<script src=", self.index)


class TestExtensionCopiesAreIdentical(unittest.TestCase):
    """extension/ and the Safari Resources bundle must not diverge."""

    def test_shared_files_are_byte_identical(self):
        for name in SHARED:
            with self.subTest(file=name):
                a, b = read(EXT, name), read(RES, name)
                self.assertEqual(
                    a, b,
                    f"extension/{name} and the Safari Resources copy have drifted. "
                    f"Copy one over the other.",
                )

    def test_no_shared_file_is_missing_from_either_copy(self):
        for name in SHARED:
            with self.subTest(file=name):
                self.assertTrue(os.path.exists(os.path.join(EXT, name)),
                                f"extension/{name} is missing")
                self.assertTrue(os.path.exists(os.path.join(RES, name)),
                                f"safari Resources/{name} is missing")


if __name__ == "__main__":
    unittest.main()

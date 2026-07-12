"""Integration tests for build_payload() with a MOCKED extractor.

Safari is never touched here — we monkeypatch server.extract_tabs to feed a
fixed set of tabs, then assert the assembled dashboard payload. This pins the
inputs the UI relies on:

  * per-window `safe_to_close` (the F11 "Ready to close" shelf floats up exactly
    the windows this flag marks true),
  * windows emitted in stable Safari order (window_index),
  * the remembered-splits list the F12 "pulled out of topics" footnote renders,
  * duplicates / homepages / localhost grouping.
"""

import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import server  # noqa: E402
from app import store  # noqa: E402
from app.brief import build_brief  # noqa: E402


def rawtab(widx, wid, tidx, title, url="", is_current=False):
    return {
        "window_index": widx, "window_id": wid, "tab_index": tidx,
        "is_current": is_current, "title": title, "url": url,
    }


class PayloadTest(unittest.TestCase):
    def setUp(self):
        fd, self.db = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        self.conn = store.connect(self.db)
        self._orig_extract = server.extract_tabs

    def tearDown(self):
        server.extract_tabs = self._orig_extract
        self.conn.close()
        os.remove(self.db)

    def mock_extract(self, tabs):
        server.extract_tabs = lambda: tabs

    def build(self):
        # build_payload opens its own connection via store.connect(); point it
        # at our temp DB so stored verdicts/splits are visible.
        orig_connect = store.connect
        store.connect = lambda *_a, **_k: orig_connect(self.db)
        try:
            conn = store.connect()
            try:
                return server.build_payload(conn)
            finally:
                conn.close()
        finally:
            store.connect = orig_connect


class TestReadyShelfInputs(PayloadTest):
    def test_window_marked_safe_when_every_tab_settled(self):
        self.mock_extract([
            rawtab(1, "w1", 1, "Rhythm Heaven Fever guide",
                   "https://example.com/rh1"),
            rawtab(1, "w1", 2, "Rhythm Heaven Megamix tips",
                   "https://example.com/rh2"),
        ])
        # Settle both tabs (read needs only the verdict).
        store.set_verdict(self.conn, "https://example.com/rh1",
                          "Rhythm Heaven Fever guide", "read")
        store.set_verdict(self.conn, "https://example.com/rh2",
                          "Rhythm Heaven Megamix tips", "read")
        payload = self.build()
        w1 = next(w for w in payload["windows"] if w["window_id"] == "w1")
        self.assertTrue(w1["safe_to_close"])

    def test_window_not_safe_while_a_tab_is_unsettled(self):
        self.mock_extract([
            rawtab(1, "w1", 1, "Settled one", "https://example.com/a"),
            rawtab(1, "w1", 2, "Unsettled two", "https://example.com/b"),
        ])
        store.set_verdict(self.conn, "https://example.com/a", "Settled one", "read")
        payload = self.build()
        w1 = next(w for w in payload["windows"] if w["window_id"] == "w1")
        self.assertFalse(w1["safe_to_close"])

    def test_windows_stay_in_safari_order(self):
        self.mock_extract([
            rawtab(3, "wc", 1, "Third window tab", "https://example.com/c"),
            rawtab(1, "wa", 1, "First window tab", "https://example.com/a"),
            rawtab(2, "wb", 1, "Second window tab", "https://example.com/b"),
        ])
        payload = self.build()
        self.assertEqual([w["window_index"] for w in payload["windows"]], [1, 2, 3])

    def test_do_without_note_keeps_window_unsafe(self):
        # mirrors is_settled: a "do" needs a note, so its window isn't closeable.
        self.mock_extract([rawtab(1, "w1", 1, "Do this", "https://example.com/a")])
        store.set_verdict(self.conn, "https://example.com/a", "Do this", "do")
        payload = self.build()
        w1 = payload["windows"][0]
        self.assertFalse(w1["safe_to_close"])
        store.set_note(self.conn, "https://example.com/a", "Do this", "email vendor")
        w1 = self.build()["windows"][0]
        self.assertTrue(w1["safe_to_close"])


class TestSplitsFootnoteInputs(PayloadTest):
    def test_remembered_split_surfaces_in_payload(self):
        # Three same-topic tabs so a seed cluster forms, then pull one out.
        tabs = [
            rawtab(1, "w1", 1, "Steven Universe Future finale", "https://x.com/1"),
            rawtab(1, "w1", 2, "Steven Universe gem timeline", "https://x.com/2"),
            rawtab(1, "w1", 3, "Steven Universe Peridot arc", "https://x.com/3"),
        ]
        self.mock_extract(tabs)
        payload = self.build()
        su = next(c for c in payload["clusters"] if c["label"] == "Steven Universe")
        victim = su["tab_keys"][0]
        store.add_split(self.conn, "steven universe", victim)
        payload = self.build()
        self.assertEqual(len(payload["splits"]), 1)
        s = payload["splits"][0]
        self.assertEqual(s["tab_key"], victim)
        self.assertEqual(s["seed_titleized"], "Steven Universe")
        self.assertTrue(s["title"])  # the footnote shows a real title, not a key
        # and the tab is gone from the seed cluster
        su2 = next(c for c in payload["clusters"] if c["label"] == "Steven Universe")
        self.assertNotIn(victim, su2["tab_keys"])

    def test_no_splits_means_empty_list(self):
        self.mock_extract([rawtab(1, "w1", 1, "Lonely tab", "https://x.com/1")])
        self.assertEqual(self.build()["splits"], [])


class TestAmbientGrouping(PayloadTest):
    def test_duplicates_homepages_localhost(self):
        self.mock_extract([
            rawtab(1, "w1", 1, "Dupe", "https://example.com/dup"),
            rawtab(2, "w2", 1, "Dupe", "https://example.com/dup"),
            rawtab(1, "w1", 2, "Gmail", "https://mail.google.com/mail/u/0/"),
            rawtab(1, "w1", 3, "Dev server", "http://localhost:3000/"),
        ])
        g = self.build()["groups"]
        self.assertEqual(len(g["duplicates"]), 1)
        self.assertEqual(g["duplicates"][0]["count"], 2)
        self.assertEqual(len(g["homepages"]), 1)
        self.assertEqual(len(g["localhost"]), 1)
        self.assertEqual(g["localhost"][0]["port"], "3000")

    def test_searches_and_media_set_aside_from_clusters(self):
        search_url = "https://google.com/search?q=ditto+plush"
        watch_url = "https://www.youtube.com/watch?v=abc123"
        self.mock_extract([
            rawtab(1, "w1", 1, "ditto plush - Google Search", search_url),
            rawtab(1, "w1", 2, "Some Cool Video", watch_url),
            rawtab(1, "w1", 3, "A normal article", "https://example.com/article"),
        ])
        payload = self.build()
        g = payload["groups"]
        self.assertEqual(len(g["searches"]), 1)
        self.assertEqual(len(g["media"]), 1)
        # neither the search nor the watch tab should land in a topic cluster
        clustered = {k for c in payload["clusters"] for k in c["tab_keys"]}
        clustered |= set(payload["unclustered"])
        self.assertFalse(clustered & set(g["searches"]))
        self.assertFalse(clustered & set(g["media"]))


class TestBriefFromPayload(PayloadTest):
    """The /api/brief path: pick a cluster from the live payload, render it.

    This mirrors what _handle_brief does (cluster lookup by id -> map tab_keys
    to tab dicts -> build_brief) without HTTP plumbing, so it stays Safari-free.
    """

    def test_seed_cluster_renders_notes_and_verdicts(self):
        self.mock_extract([
            rawtab(1, "w1", 1, "Steven Universe Future finale", "https://x.com/1"),
            rawtab(1, "w1", 2, "Steven Universe gem timeline", "https://x.com/2"),
            rawtab(1, "w1", 3, "Steven Universe Peridot arc", "https://x.com/3"),
        ])
        store.set_note(self.conn, "https://x.com/1",
                       "Steven Universe Future finale", "watch the finale first")
        store.set_verdict(self.conn, "https://x.com/1",
                          "Steven Universe Future finale", "do")
        store.set_verdict(self.conn, "https://x.com/2",
                          "Steven Universe gem timeline", "read")
        payload = self.build()
        c = next(c for c in payload["clusters"] if c["label"] == "Steven Universe")
        tabs = [payload["tabs"][k] for k in c["tab_keys"] if k in payload["tabs"]]
        md = build_brief(c["label"], tabs)

        self.assertIn("# Loose end: Steven Universe", md)
        self.assertIn("3 tabs", md)
        self.assertIn('note: "watch the finale first"', md)
        self.assertIn("verdict: do", md)
        self.assertIn("verdict: read", md)
        self.assertTrue(md.rstrip().endswith("Help me knock out these loose ends."))


if __name__ == "__main__":
    unittest.main()

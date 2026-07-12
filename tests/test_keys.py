"""Unit tests for the keying + classification logic.

The keying tests are the important ones: they protect the promise that a note
survives Safari napping a tab (URL -> `missing value`) and reappears when it
wakes.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import keys  # noqa: E402
from app.extractor import parse_extract_output  # noqa: E402


class TestKeying(unittest.TestCase):
    def test_url_present_keys_on_url(self):
        pk, uh, th = keys.tab_key("https://example.com/page", "Some Title")
        self.assertIsNotNone(uh)
        self.assertIsNotNone(th)
        self.assertEqual(pk, uh)  # url wins when present

    def test_napped_tab_keys_on_title(self):
        # Safari hands us the sentinel for a napped tab.
        pk, uh, th = keys.tab_key("missing value", "Rhythm Heaven Fever - Wikipedia")
        self.assertIsNone(uh)
        self.assertIsNotNone(th)
        self.assertEqual(pk, th)  # title carries the identity

    def test_blank_url_treated_as_missing(self):
        self.assertTrue(keys.is_missing_url(""))
        self.assertTrue(keys.is_missing_url("   "))
        self.assertTrue(keys.is_missing_url("missing value"))
        self.assertFalse(keys.is_missing_url("https://x.com"))

    def test_wake_backfill_matches_earlier_note(self):
        # While napped, the note was stored under the title-hash. When the tab
        # wakes, the url-hash appears but the title-hash is still the same, so
        # a lookup that tries url-hash THEN title-hash still finds it.
        title = "Steven Universe - Lars' Head"
        _, uh_napped, th_napped = keys.tab_key("missing value", title)
        _, uh_awake, th_awake = keys.tab_key("https://cartoon.fandom.com/lars", title)
        self.assertIsNone(uh_napped)
        self.assertIsNotNone(uh_awake)
        self.assertEqual(th_napped, th_awake)  # the fallback key is stable

    def test_url_normalization_ignores_fragment_and_trailing_slash(self):
        a = keys.url_hash("https://example.com/path/")
        b = keys.url_hash("https://example.com/path#section")
        self.assertEqual(a, b)

    def test_url_normalization_keeps_query(self):
        # Search pages ARE the intent — the query must not be normalized away.
        a = keys.url_hash("https://google.com/search?q=ditto")
        b = keys.url_hash("https://google.com/search?q=pikachu")
        self.assertNotEqual(a, b)

    def test_title_hash_case_insensitive(self):
        self.assertEqual(keys.title_hash("Ditto Plush"), keys.title_hash("ditto plush"))


class TestClassification(unittest.TestCase):
    def test_registered_domain(self):
        self.assertEqual(keys.registered_domain("https://www.rhythm.fandom.com/x"), "fandom.com")
        self.assertEqual(keys.registered_domain("https://shop.example.co.uk/x"), "example.co.uk")
        self.assertEqual(keys.registered_domain("http://localhost:5173/"), "localhost")

    def test_localhost_port(self):
        self.assertEqual(keys.localhost_port("http://localhost:5173/app"), "5173")
        self.assertEqual(keys.localhost_port("http://127.0.0.1:8000"), "8000")
        self.assertIsNone(keys.localhost_port("https://example.com"))

    def test_homepage_detection(self):
        self.assertEqual(keys.homepage_label("https://mail.google.com/mail/u/0/"), "Gmail")
        self.assertEqual(keys.homepage_label("https://x.com/home"), "X")
        self.assertEqual(keys.homepage_label("https://www.youtube.com/"), "YouTube")
        # A specific video is NOT a homepage — it's an intent.
        self.assertIsNone(keys.homepage_label("https://www.youtube.com/watch?v=abc"))

    def test_search_query_extraction(self):
        self.assertEqual(keys.search_query("https://google.com/search?q=ditto+plush"), "ditto plush")
        self.assertEqual(keys.search_query("https://www.ebay.com/sch/i.html?_nkw=ditto"), "ditto")
        self.assertIsNone(keys.search_query("https://example.com/?q=nope"))

    def test_media_detection(self):
        self.assertEqual(keys.media_label("https://www.youtube.com/watch?v=abc"), "YouTube")
        self.assertEqual(keys.media_label("https://youtube.com/shorts/xyz"), "YouTube")
        self.assertEqual(keys.media_label("https://youtu.be/abc123"), "YouTube")
        # a homepage / feed / search is NOT media
        self.assertIsNone(keys.media_label("https://www.youtube.com/"))
        self.assertIsNone(keys.media_label("https://youtu.be/"))
        self.assertIsNone(keys.media_label("https://www.youtube.com/results?search_query=x"))
        self.assertIsNone(keys.media_label("https://example.com/watch"))

    def test_categories(self):
        self.assertEqual(keys.classify_category("https://github.com/a/b"), "Dev")
        self.assertEqual(keys.classify_category("https://www.ebay.com/itm/1"), "Shopping")
        self.assertEqual(keys.classify_category("https://www.youtube.com/watch?v=x"), "Entertainment")
        self.assertEqual(keys.classify_category("https://some-unknown-site.net/x"), "Uncategorized")


class TestExtractParsing(unittest.TestCase):
    def test_parse_delimited_output(self):
        fs, rs = "\x1f", "\x1e"
        raw = fs.join(["3", "4821", "2", "1", "Ditto Plush - eBay", "https://ebay.com/x"]) + rs
        raw += fs.join(["3", "4821", "3", "0", "Napped Tab Title", ""]) + rs
        tabs = parse_extract_output(raw)
        self.assertEqual(len(tabs), 2)
        self.assertEqual(tabs[0]["window_index"], 3)
        self.assertEqual(tabs[0]["window_id"], "4821")
        self.assertEqual(tabs[0]["tab_index"], 2)
        self.assertTrue(tabs[0]["is_current"])       # active tab of its window
        self.assertEqual(tabs[0]["url"], "https://ebay.com/x")
        self.assertFalse(tabs[1]["is_current"])
        self.assertTrue(keys.is_missing_url(tabs[1]["url"]))

    def test_parse_empty(self):
        self.assertEqual(parse_extract_output(""), [])
        self.assertEqual(parse_extract_output(None), [])


if __name__ == "__main__":
    unittest.main()

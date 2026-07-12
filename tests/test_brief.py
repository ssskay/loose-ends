"""Unit tests for the AI-brief builder (app/brief.py).

The brief is a PURE function of a cluster's label + its tabs' stored
notes/verdicts/dates — no network, no LLM, no DB. These tests pin the exact
markdown so the shape a user pastes into an AI can't silently drift, and cover
the awkward inputs: a note with embedded quotes and a newline, a dated tab
(date shown), a verdict-less tab (verdict line omitted), and a url-less
(asleep) tab with neither note nor verdict (falls back to the title, no detail
line at all).
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.brief import build_brief  # noqa: E402


CLUSTER_TABS = [
    # note with an embedded newline AND double-quotes, kept verbatim; verdict read
    {"url": "https://google.com/search?q=ditto+plush",
     "title": "ditto plush - Google Search",
     "note": 'which one is the legit\n"Pokémon Center" one?',
     "verdict": "read", "verdict_date": ""},
    # a dated tab: the date rides along with the verdict
    {"url": "https://www.ebay.com/itm/123",
     "title": "Ditto Plush | eBay",
     "note": "$28, third-party seller",
     "verdict": "dated", "verdict_date": "2026-07-15"},
    # verdict-less tab: has a note, no verdict -> only the note shows
    {"url": "https://pokemoncenter.com/ditto",
     "title": "Ditto Plush - Pokémon Center",
     "note": "official, $34, in stock",
     "verdict": "", "verdict_date": ""},
    # asleep tab: no url (falls back to title), no note, no verdict -> bare line
    {"url": "", "title": "Some asleep tab",
     "note": "", "verdict": "", "verdict_date": ""},
]

EXPECTED = (
    "# Loose end: Ditto Plush\n"
    "4 tabs · noted 2026-07-10\n"
    "\n"
    "- https://google.com/search?q=ditto+plush\n"
    '  note: "which one is the legit\n'
    '"Pokémon Center" one?"  verdict: read\n'
    "- https://www.ebay.com/itm/123\n"
    '  note: "$28, third-party seller"  verdict: dated 2026-07-15\n'
    "- https://pokemoncenter.com/ditto\n"
    '  note: "official, $34, in stock"\n'
    "- Some asleep tab\n"
    "\n"
    "Help me knock out these loose ends.\n"
)


class TestBuildBrief(unittest.TestCase):
    def test_full_fixture_exact_markdown(self):
        self.assertEqual(build_brief("Ditto Plush", CLUSTER_TABS, today="2026-07-10"),
                         EXPECTED)

    def test_note_quotes_and_newline_kept_verbatim(self):
        md = build_brief("X", CLUSTER_TABS, today="2026-07-10")
        self.assertIn('note: "which one is the legit\n"Pokémon Center" one?"', md)

    def test_dated_tab_shows_its_date(self):
        md = build_brief("X", CLUSTER_TABS, today="2026-07-10")
        self.assertIn("verdict: dated 2026-07-15", md)

    def test_verdictless_tab_has_no_verdict_line(self):
        md = build_brief("X", [CLUSTER_TABS[2]], today="2026-07-10")
        self.assertIn('note: "official, $34, in stock"', md)
        self.assertNotIn("verdict:", md)

    def test_bare_tab_has_no_detail_line(self):
        # a tab with neither note nor verdict is just its reference, no 2nd line
        md = build_brief("X", [CLUSTER_TABS[3]], today="2026-07-10")
        self.assertIn("- Some asleep tab\n", md)
        self.assertNotIn("note:", md)
        self.assertNotIn("verdict:", md)

    def test_singular_tab_count(self):
        md = build_brief("Solo", [CLUSTER_TABS[0]], today="2026-07-10")
        self.assertIn("1 tab · noted 2026-07-10", md)

    def test_closing_line_always_present(self):
        md = build_brief("X", CLUSTER_TABS, today="2026-07-10")
        self.assertTrue(md.rstrip().endswith("Help me knock out these loose ends."))


if __name__ == "__main__":
    unittest.main()

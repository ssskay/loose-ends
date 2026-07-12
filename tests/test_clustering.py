"""Unit tests for topic clustering.

The headline test builds the exact fixture the spec calls out — "rhythm heaven"
x11, "steven universe" x8, "ditto" scattered across a Google search + eBay + a
plush listing in different windows — and asserts the clusters come out right,
window-blind.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.clustering import cluster_tabs, tokenize  # noqa: E402


def make_tab(i, title, url="", window_index=1):
    return {
        "key": f"k{i}",
        "title": title,
        "url": url,
        "window_index": window_index,
    }


class TestTokenize(unittest.TestCase):
    def test_stopwords_and_short_tokens_dropped(self):
        self.assertEqual(tokenize("The Rhythm of a Heaven"), ["rhythm", "heaven"])

    def test_browser_junk_dropped(self):
        # "- YouTube", "Search", "Wikipedia" are all junk
        self.assertEqual(tokenize("Ditto - Search - Google"), ["ditto"])


class TestSpecFixture(unittest.TestCase):
    def setUp(self):
        tabs = []
        idx = 0
        # 11 rhythm heaven tabs, deliberately scattered across windows
        rh_titles = [
            "Rhythm Heaven Fever - Wikipedia",
            "Rhythm Heaven Megamix (3DS) walkthrough",
            "Best Rhythm Heaven minigames ranked",
            "Rhythm Heaven Fever ROM",
            "How hard is Rhythm Heaven really",
            "Rhythm Heaven Silver medals guide",
            "Rhythm Heaven Fever - Night Walk",
            "buy Rhythm Heaven Megamix",
            "Rhythm Heaven remix 10 tips",
            "Rhythm Heaven Fever ost",
            "Rhythm Heaven tier list",
        ]
        for w, t in enumerate(rh_titles):
            tabs.append(make_tab(idx, t, window_index=(w % 4) + 1)); idx += 1

        # 8 steven universe tabs
        su_titles = [
            "Steven Universe Future finale explained",
            "Steven Universe - Lars' Head",
            "Steven Universe episode list",
            "Steven Universe the Movie songs",
            "Steven Universe Garnet fusion",
            "Steven Universe gem timeline",
            "Steven Universe Peridot arc",
            "Steven Universe review",
        ]
        for w, t in enumerate(su_titles):
            tabs.append(make_tab(idx, t, window_index=(w % 3) + 2)); idx += 1

        # 3 ditto tabs across a google search, an ebay listing, a plush page,
        # each in a DIFFERENT window (the window-blind stress case)
        tabs.append(make_tab(idx, "ditto - Google Search",
                             "https://google.com/search?q=ditto", window_index=1)); idx += 1
        tabs.append(make_tab(idx, "Pokemon Ditto Plush 12in - eBay",
                             "https://www.ebay.com/itm/123", window_index=5)); idx += 1
        tabs.append(make_tab(idx, "Ditto plush official Pokemon Center",
                             "https://pokemoncenter.com/ditto", window_index=6)); idx += 1

        # some genuine noise that should NOT cluster
        tabs.append(make_tab(idx, "How to make sourdough starter", window_index=2)); idx += 1
        tabs.append(make_tab(idx, "Weather tomorrow", window_index=3)); idx += 1

        self.tabs = tabs
        self.clusters, self.unclustered = cluster_tabs(tabs)
        self.by_label = {c["label"]: c for c in self.clusters}

    def test_rhythm_heaven_cluster(self):
        self.assertIn("Rhythm Heaven", self.by_label)
        self.assertEqual(len(self.by_label["Rhythm Heaven"]["tab_keys"]), 11)

    def test_steven_universe_cluster(self):
        self.assertIn("Steven Universe", self.by_label)
        self.assertEqual(len(self.by_label["Steven Universe"]["tab_keys"]), 8)

    def test_ditto_cluster_spans_windows(self):
        self.assertIn("Ditto", self.by_label)
        ditto = self.by_label["Ditto"]
        self.assertEqual(len(ditto["tab_keys"]), 3)
        # prove it's window-blind: the three tabs came from windows 1, 5, 6
        windows = {t["window_index"] for t in self.tabs if t["key"] in ditto["tab_keys"]}
        self.assertEqual(windows, {1, 5, 6})

    def test_search_query_folds_into_cluster(self):
        # The google tab's title is "ditto - Google Search"; "ditto" as a token
        # plus the query both point at the Ditto cluster.
        ditto = self.by_label["Ditto"]
        google_key = next(t["key"] for t in self.tabs if "Google Search" in t["title"])
        self.assertIn(google_key, ditto["tab_keys"])

    def test_noise_stays_unclustered(self):
        sourdough = next(t["key"] for t in self.tabs if "sourdough" in t["title"])
        weather = next(t["key"] for t in self.tabs if "Weather" in t["title"])
        self.assertIn(sourdough, self.unclustered)
        self.assertIn(weather, self.unclustered)

    def test_phrase_beats_its_own_words(self):
        # "rhythm" and "heaven" alone must not create separate clusters that
        # steal from "Rhythm Heaven".
        self.assertNotIn("Rhythm", self.by_label)
        self.assertNotIn("Heaven", self.by_label)

    def test_deterministic(self):
        c2, u2 = cluster_tabs(self.tabs)
        self.assertEqual([c["id"] for c in self.clusters], [c["id"] for c in c2])
        self.assertEqual(self.unclustered, u2)


class TestDomainFallback(unittest.TestCase):
    def test_shared_domain_clusters_when_no_phrase(self):
        tabs = [
            make_tab(0, "Some random article xyz", "https://news.example.com/1"),
            make_tab(1, "Another totally different piece", "https://news.example.com/2"),
        ]
        clusters, unclustered = cluster_tabs(tabs)
        self.assertEqual(len(clusters), 1)
        self.assertEqual(clusters[0]["kind"], "domain")
        self.assertEqual(clusters[0]["label"], "example.com")


class TestSplits(unittest.TestCase):
    def test_split_removes_tab_from_seed_cluster(self):
        tabs = [
            make_tab(0, "Steven Universe Future finale"),
            make_tab(1, "Steven Universe gem timeline"),
            make_tab(2, "Steven Universe Peridot arc"),
        ]
        clusters, _ = cluster_tabs(tabs)
        self.assertEqual(len(clusters[0]["tab_keys"]), 3)
        # user splits k2 out of the "steven universe" seed
        clusters2, unclustered2 = cluster_tabs(tabs, splits={("steven universe", "k2")})
        su = next(c for c in clusters2 if c["label"] == "Steven Universe")
        self.assertNotIn("k2", su["tab_keys"])
        self.assertIn("k2", unclustered2)


if __name__ == "__main__":
    unittest.main()

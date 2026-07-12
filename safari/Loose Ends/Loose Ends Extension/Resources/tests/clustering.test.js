/* Ports the key cases from tests/test_clustering.py to the JS clustering port.
 * Run: node --test  (from extension/) */
const { test } = require("node:test");
const assert = require("node:assert");
const { clusterTabs, tokenize, splitId } = require("../clustering.js");

function makeTab(i, title, url = "", window_index = 1) {
  return { key: `k${i}`, title, url, window_index };
}

test("tokenize drops stopwords and short tokens", () => {
  assert.deepStrictEqual(tokenize("The Rhythm of a Heaven"), ["rhythm", "heaven"]);
});

test("tokenize drops browser junk", () => {
  assert.deepStrictEqual(tokenize("Ditto - Search - Google"), ["ditto"]);
});

function specFixture() {
  const tabs = [];
  let idx = 0;
  const rh = [
    "Rhythm Heaven Fever - Wikipedia", "Rhythm Heaven Megamix (3DS) walkthrough",
    "Best Rhythm Heaven minigames ranked", "Rhythm Heaven Fever ROM",
    "How hard is Rhythm Heaven really", "Rhythm Heaven Silver medals guide",
    "Rhythm Heaven Fever - Night Walk", "buy Rhythm Heaven Megamix",
    "Rhythm Heaven remix 10 tips", "Rhythm Heaven Fever ost", "Rhythm Heaven tier list",
  ];
  rh.forEach((t, w) => tabs.push(makeTab(idx++, t, "", (w % 4) + 1)));
  const su = [
    "Steven Universe Future finale explained", "Steven Universe - Lars' Head",
    "Steven Universe episode list", "Steven Universe the Movie songs",
    "Steven Universe Garnet fusion", "Steven Universe gem timeline",
    "Steven Universe Peridot arc", "Steven Universe review",
  ];
  su.forEach((t, w) => tabs.push(makeTab(idx++, t, "", (w % 3) + 2)));
  tabs.push(makeTab(idx++, "ditto - Google Search", "https://google.com/search?q=ditto", 1));
  tabs.push(makeTab(idx++, "Pokemon Ditto Plush 12in - eBay", "https://www.ebay.com/itm/123", 5));
  tabs.push(makeTab(idx++, "Ditto plush official Pokemon Center", "https://pokemoncenter.com/ditto", 6));
  tabs.push(makeTab(idx++, "How to make sourdough starter", "", 2));
  tabs.push(makeTab(idx++, "Weather tomorrow", "", 3));
  return tabs;
}

test("rhythm heaven clusters all 11 (phrase beats its own words)", () => {
  const tabs = specFixture();
  const { clusters } = clusterTabs(tabs);
  const byLabel = Object.fromEntries(clusters.map(c => [c.label, c]));
  assert.ok(byLabel["Rhythm Heaven"], "Rhythm Heaven cluster exists");
  assert.strictEqual(byLabel["Rhythm Heaven"].tab_keys.length, 11);
  assert.ok(!byLabel["Rhythm"], "bare Rhythm must not steal");
  assert.ok(!byLabel["Heaven"], "bare Heaven must not steal");
});

test("steven universe clusters all 8", () => {
  const { clusters } = clusterTabs(specFixture());
  const byLabel = Object.fromEntries(clusters.map(c => [c.label, c]));
  assert.strictEqual(byLabel["Steven Universe"].tab_keys.length, 8);
});

test("ditto cluster is window-blind (windows 1,5,6) and folds the search query", () => {
  const tabs = specFixture();
  const { clusters } = clusterTabs(tabs);
  const ditto = clusters.find(c => c.label === "Ditto");
  assert.ok(ditto, "Ditto cluster exists");
  assert.strictEqual(ditto.tab_keys.length, 3);
  const windows = new Set(tabs.filter(t => ditto.tab_keys.includes(t.key)).map(t => t.window_index));
  assert.deepStrictEqual([...windows].sort(), [1, 5, 6]);
  const googleKey = tabs.find(t => t.title.includes("Google Search")).key;
  assert.ok(ditto.tab_keys.includes(googleKey), "the typed query folds in");
});

test("noise stays unclustered", () => {
  const tabs = specFixture();
  const { unclustered } = clusterTabs(tabs);
  const sourdough = tabs.find(t => t.title.includes("sourdough")).key;
  const weather = tabs.find(t => t.title.includes("Weather")).key;
  assert.ok(unclustered.includes(sourdough));
  assert.ok(unclustered.includes(weather));
});

test("deterministic across runs", () => {
  const tabs = specFixture();
  const a = clusterTabs(tabs), b = clusterTabs(tabs);
  assert.deepStrictEqual(a.clusters.map(c => c.id), b.clusters.map(c => c.id));
  assert.deepStrictEqual(a.unclustered, b.unclustered);
});

test("shared domain clusters when no phrase repeats", () => {
  const tabs = [
    makeTab(0, "Some random article xyz", "https://news.example.com/1"),
    makeTab(1, "Another totally different piece", "https://news.example.com/2"),
  ];
  const { clusters } = clusterTabs(tabs);
  assert.strictEqual(clusters.length, 1);
  assert.strictEqual(clusters[0].kind, "domain");
  assert.strictEqual(clusters[0].label, "example.com");
});

test("a split removes a tab from its seed cluster", () => {
  const tabs = [
    makeTab(0, "Steven Universe Future finale"),
    makeTab(1, "Steven Universe gem timeline"),
    makeTab(2, "Steven Universe Peridot arc"),
  ];
  const before = clusterTabs(tabs);
  assert.strictEqual(before.clusters[0].tab_keys.length, 3);
  const splits = new Set([splitId("steven universe", "k2")]);
  const after = clusterTabs(tabs, 2, splits);
  const su = after.clusters.find(c => c.label === "Steven Universe");
  assert.ok(!su.tab_keys.includes("k2"));
  assert.ok(after.unclustered.includes("k2"));
});

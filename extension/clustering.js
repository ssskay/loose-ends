/* Window-blind topic clustering — a faithful JS port of clustering.py.
 * IIFE + LE namespace so nothing leaks into the global scope shared with app.js.
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});
  const keys = (typeof require !== "undefined") ? require("./keys.js") : NS;
  const registeredDomain = keys.registeredDomain;
  const searchQuery = keys.searchQuery;

  const STOPWORDS = new Set([
    "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for",
    "with", "at", "by", "from", "up", "about", "into", "over", "after",
    "is", "are", "was", "were", "be", "been", "being", "am", "do", "does",
    "did", "how", "what", "why", "when", "where", "who", "which", "this",
    "that", "these", "those", "it", "its", "as", "if", "then", "than", "so",
    "no", "not", "you", "your", "my", "me", "we", "our", "us", "i",
    "home", "search", "google", "youtube", "www", "com", "http", "https",
    "page", "results", "result", "official", "site", "web", "online", "new",
    "watch", "video", "videos", "wiki", "wikipedia", "amazon", "ebay", "etsy",
    "reddit", "twitter", "log", "sign", "login", "buy", "shop", "free",
  ]);

  // Unit-separator delimiter for split-membership ids (Sets can't hold tuples).
  // Built with fromCharCode so no raw control byte lands in source.
  const SPLIT_SEP = String.fromCharCode(31);

  function tokenize(text) {
    const words = ((text || "").toLowerCase().match(/[a-z0-9]+/g)) || [];
    return words.filter(w => w.length > 1 && !STOPWORDS.has(w));
  }

  function ngrams(tokens, nmax = 3) {
    const grams = new Set();
    const n = tokens.length;
    for (let size = 1; size <= nmax; size++) {
      for (let i = 0; i <= n - size; i++) grams.add(tokens.slice(i, i + size).join(" "));
    }
    return grams;
  }

  function tabTokens(tab) {
    const tokens = [];
    const q = searchQuery(tab.url || "");
    if (q) tokens.push(...tokenize(q));
    tokens.push(...tokenize(tab.title || ""));
    return tokens;
  }

  function titleize(gram) {
    return gram.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }

  function splitId(seedLabel, tabKey) { return seedLabel + SPLIT_SEP + tabKey; }

  function clusterTabs(tabs, minDf = 2, splits = null) {
    const splitSet = splits instanceof Set ? splits : new Set(splits || []);
    const total = tabs.length;
    if (total === 0) return { clusters: [], unclustered: [] };

    const tabGrams = new Map();
    for (const tab of tabs) tabGrams.set(tab.key, ngrams(tabTokens(tab)));

    const df = new Map();
    for (const grams of tabGrams.values()) {
      for (const g of grams) df.set(g, (df.get(g) || 0) + 1);
    }

    const rareCeiling = Math.max(minDf, total * 0.5);
    const candidates = [];
    for (const [gram, count] of df) {
      if (count < minDf) continue;
      const words = gram.split(" ").length;
      if (words === 1 && count > rareCeiling) continue;
      candidates.push([words, count, gram]);
    }
    candidates.sort((a, b) => (b[1] - a[1]) || (b[0] - a[0]) || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));

    const claimed = new Map();
    const clusters = [];
    for (const [, , gram] of candidates) {
      const members = [];
      for (const tab of tabs) {
        const k = tab.key;
        if (claimed.has(k)) continue;
        if (splitSet.has(splitId(gram, k))) continue;
        if (tabGrams.get(k).has(gram)) members.push(k);
      }
      if (members.length >= minDf) {
        const cid = "seed:" + gram;
        for (const k of members) claimed.set(k, cid);
        clusters.push({ id: cid, label: titleize(gram), kind: "seed", tab_keys: members });
      }
    }

    const byDomain = new Map();
    for (const tab of tabs) {
      const k = tab.key;
      if (claimed.has(k)) continue;
      const dom = registeredDomain(tab.url || "");
      if (!dom) continue;
      if (!byDomain.has(dom)) byDomain.set(dom, []);
      byDomain.get(dom).push(k);
    }
    for (const dom of [...byDomain.keys()].sort()) {
      const members = byDomain.get(dom);
      if (members.length >= minDf) {
        const cid = "domain:" + dom;
        for (const k of members) claimed.set(k, cid);
        clusters.push({ id: cid, label: dom, kind: "domain", tab_keys: members });
      }
    }

    const unclustered = tabs.filter(t => !claimed.has(t.key)).map(t => t.key);
    clusters.sort((a, b) =>
      (b.tab_keys.length - a.tab_keys.length) ||
      ((a.kind !== "seed") - (b.kind !== "seed")) ||
      (a.label.toLowerCase() < b.label.toLowerCase() ? -1 : a.label.toLowerCase() > b.label.toLowerCase() ? 1 : 0));
    return { clusters, unclustered };
  }

  const api = { clusterTabs, tokenize, titleize, splitId, STOPWORDS };
  Object.assign(NS, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

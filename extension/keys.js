/* Pure keying + classification helpers — a faithful JS port of keys.py.
 *
 * Everything is wrapped in an IIFE and exposed on a single `LE` namespace
 * (browser) or module.exports (Node), so the backend never leaks bare globals
 * that could collide with app.js's identically-named frontend functions.
 *
 * The one intentional difference from keys.py: hashing uses cyrb53 (sync, no
 * deps) instead of SHA-256. The extension keeps its OWN store, so hash values
 * never need to match the Python app. The asleep-tab rule (key by url-hash
 * first, fall back to title-hash) is preserved exactly.
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});

  const MISSING = "missing value";
  const _normText = (s) => (s || "").trim().toLowerCase();

  function isMissingUrl(url) {
    const u = (url || "").trim();
    return u === "" || u.toLowerCase() === MISSING;
  }

  function normalizeUrl(url) {
    if (isMissingUrl(url)) return null;
    const u = url.trim();
    try {
      const p = new URL(u);
      const scheme = (p.protocol.replace(/:$/, "") || "http").toLowerCase();
      const netloc = p.host.toLowerCase();
      const path = p.pathname.replace(/\/+$/, "");
      let norm = `${scheme}://${netloc}${path}`;
      if (p.search) norm += p.search;
      return norm;
    } catch (e) { return u; }
  }

  // cyrb53 — small, well-distributed 53-bit string hash (public domain).
  function cyrb53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return n.toString(16).padStart(14, "0");
  }

  function urlHash(url) { const n = normalizeUrl(url); return n ? cyrb53(n) : null; }
  function titleHash(title) { const t = _normText(title); return t ? cyrb53(t) : null; }

  function tabKey(url, title) {
    const uh = urlHash(url);
    const th = titleHash(title);
    return [uh || th, uh, th];
  }

  const TWO_PART_TLDS = new Set([
    "co.uk", "org.uk", "ac.uk", "com.au", "com.br", "co.jp", "co.nz", "co.in", "com.mx",
  ]);

  function hostOf(url) {
    if (isMissingUrl(url)) return null;
    let host;
    try { host = new URL(url.trim()).host.toLowerCase(); } catch (e) { return null; }
    if (!host) return null;
    host = host.split("@").pop().split(":")[0];
    return host || null;
  }

  function registeredDomain(url) {
    const host = hostOf(url);
    if (!host) return null;
    if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(host)) return "localhost";
    let h = host.startsWith("www.") ? host.slice(4) : host;
    const labels = h.split(".");
    if (labels.length <= 2) return h;
    const lastTwo = labels.slice(-2).join(".");
    if (TWO_PART_TLDS.has(lastTwo) && labels.length >= 3) return labels.slice(-3).join(".");
    return lastTwo;
  }

  function localhostPort(url) {
    const host = hostOf(url);
    if (!["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(host)) return null;
    try { const p = new URL(url.trim()); return p.port ? String(p.port) : "80"; }
    catch (e) { return "80"; }
  }

  const HOMEPAGES = [
    ["mail.google.com", ["/mail", "/mail/u/0"], "Gmail"],
    ["gmail.com", ["", "/"], "Gmail"],
    ["x.com", ["", "/", "/home"], "X"],
    ["twitter.com", ["", "/", "/home"], "X"],
    ["youtube.com", ["", "/", "/feed/subscriptions", "/feed/you"], "YouTube"],
    ["www.youtube.com", ["", "/", "/feed/subscriptions"], "YouTube"],
    ["reddit.com", ["", "/"], "Reddit"],
    ["www.reddit.com", ["", "/"], "Reddit"],
    ["news.ycombinator.com", ["", "/", "/news"], "Hacker News"],
    ["github.com", ["", "/"], "GitHub"],
    ["facebook.com", ["", "/"], "Facebook"],
    ["www.facebook.com", ["", "/"], "Facebook"],
    ["linkedin.com", ["", "/", "/feed"], "LinkedIn"],
    ["www.linkedin.com", ["", "/", "/feed"], "LinkedIn"],
  ];

  function homepageLabel(url) {
    const host = hostOf(url);
    if (!host) return null;
    let path = "";
    try { path = new URL(url.trim()).pathname.replace(/\/+$/, ""); } catch (e) { path = ""; }
    for (const [h, prefixes, label] of HOMEPAGES) if (host === h && prefixes.includes(path)) return label;
    return null;
  }

  const SEARCH_PARAMS = {
    "google.com": "q", "www.google.com": "q", "bing.com": "q", "www.bing.com": "q",
    "duckduckgo.com": "q", "search.brave.com": "q",
    "youtube.com": "search_query", "www.youtube.com": "search_query",
    "ebay.com": "_nkw", "www.ebay.com": "_nkw", "amazon.com": "k", "www.amazon.com": "k",
    "etsy.com": "q", "www.etsy.com": "q", "reddit.com": "q", "www.reddit.com": "q",
  };

  function searchQuery(url) {
    const host = hostOf(url);
    if (!host || !(host in SEARCH_PARAMS)) return null;
    let q;
    try { q = new URL(url.trim()).searchParams.get(SEARCH_PARAMS[host]); } catch (e) { return null; }
    q = (q || "").trim();
    return q || null;
  }

  // Media / watch surfaces — a video page is an intent of its own ("watch this"),
  // not a topic loose end, so it's set aside like a homepage. (host, path-prefixes
  // that mean "a video"; null = any non-root path is a video) -> label
  // MIRRORS keys.py _MEDIA / media_label().
  const MEDIA = [
    ["youtube.com", ["/watch", "/shorts", "/live", "/embed"], "YouTube"],
    ["www.youtube.com", ["/watch", "/shorts", "/live", "/embed"], "YouTube"],
    ["m.youtube.com", ["/watch", "/shorts", "/live"], "YouTube"],
    ["youtu.be", null, "YouTube"],
  ];

  function mediaLabel(url) {
    const host = hostOf(url);
    if (!host) return null;
    let path;
    try { path = new URL(url.trim()).pathname; } catch (e) { return null; }
    for (const [h, prefixes, label] of MEDIA) {
      if (host !== h) continue;
      if (prefixes === null) return path.replace(/^\/+|\/+$/g, "") ? label : null;
      if (prefixes.some(p => path.startsWith(p))) return label;
    }
    return null;
  }

  const CATEGORY_RULES = [
    ["Dev", ["github.com", "gitlab.com", "stackoverflow.com", "stackexchange.com",
             "developer.", "docs.", "npmjs.com", "pypi.org", "readthedocs",
             "localhost", "127.0.0.1", "mdn", "codepen.io", "vercel.com",
             "netlify.com", "huggingface.co"]],
    ["Job Stuff", ["indeed.com", "greenhouse.io", "lever.co", "ashbyhq.com",
                   "workday.com", "glassdoor.com", "linkedin.com/jobs",
                   "wellfound.com", "angel.co"]],
    ["Shopping", ["amazon.", "ebay.", "etsy.", "aliexpress.", "mercari.",
                  "walmart.", "target.com", "bestbuy.com", "shop", "depop.com",
                  "poshmark.com"]],
    ["Entertainment", ["youtube.com", "youtu.be", "netflix.com", "twitch.tv",
                       "hulu.com", "disneyplus.com", "spotify.com", "soundcloud",
                       "crunchyroll.com", "fandom.com"]],
    ["Events", ["eventbrite.", "meetup.com", "ticketmaster.", "dice.fm",
                "calendar.google.com", "lu.ma", "partiful.com"]],
    ["Social", ["x.com", "twitter.com", "reddit.com", "instagram.com",
                "facebook.com", "tiktok.com", "mastodon", "bsky.app",
                "threads.net", "discord.com"]],
    ["Reading", ["medium.com", "substack.com", "nytimes.com", "washingtonpost",
                 "wikipedia.org", "theverge.com", "arstechnica.com", "blog",
                 "news.ycombinator.com", "goodreads.com"]],
  ];

  function classifyCategory(url) {
    const host = hostOf(url);
    if (!host) return "Uncategorized";
    let hostpath = host;
    try { hostpath = host + new URL(url.trim()).pathname.toLowerCase(); } catch (e) {}
    for (const [label, needles] of CATEGORY_RULES) {
      for (const n of needles) if (hostpath.includes(n)) return label;
    }
    return "Uncategorized";
  }

  const api = {
    isMissingUrl, normalizeUrl, cyrb53, urlHash, titleHash, tabKey,
    hostOf, registeredDomain, localhostPort, homepageLabel, searchQuery, mediaLabel,
    classifyCategory,
  };
  Object.assign(NS, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

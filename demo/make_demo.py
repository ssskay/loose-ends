#!/usr/bin/env python3
"""Generate the static demo (docs/index.html) from index.html + simulated tabs.

The demo is the REAL dashboard — same index.html, byte for byte — with two
injections:

  1. A canned payload, produced by running the actual pipeline
     (server.build_payload + clustering + keys) over a fixture of invented
     tabs. Nothing in the fixture is anyone's real browsing.
  2. A fetch shim that answers the /api/* calls from memory, so every
     interaction works — notes, verdicts, the green flip, closing a window
     (with the sound) — without a server and without touching any browser.

Run from the repo root or from demo/:   python3 demo/make_demo.py
Output: docs/index.html  (GitHub Pages serves docs/ → the live demo URL)
"""

import json
import os
import sys
import tempfile
from datetime import date, datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

from app import server  # noqa: E402
from app import store   # noqa: E402

# ---------------------------------------------------------------- fixture --
# Simulated tabs only. The one recurring character is the Ditto plush hunt,
# because that's the story the README already tells. Everything else is
# generic-relatable: sourdough, a ceramics class, CSS grid, a standing desk.
#
# The narrative the fixture is built to demonstrate:
#   * Topics view: one topic scattered across three windows (window-blind).
#   * Windows view: W4 is green on load (the Ready-to-close shelf works);
#     W3 is ONE click from green (the visitor gets the flip + toast + close).
#   * First-run checklist: duplicates exist, so the quick-win opener shows.
#   * To dos: an overdue date, a this-week date, and noted "do"s.
#   * Set aside: a homepage, a localhost, a search, a media tab.

TODAY = date.today()


def _d(days):
    return (TODAY + timedelta(days=days)).isoformat()


def T(w, i, url, title, current=False):
    return {"url": url, "title": title, "window_index": w, "window_id": 9000 + w,
            "tab_index": i, "is_current": current}


FIXTURE_TABS = [
    # -- Window 1: the sprawl window --------------------------------------
    T(1, 1, "https://www.ebay.com/itm/335772619", "Ditto Plush Pokemon 8 inch Sekiguchi 2018 excellent condition | eBay"),
    T(1, 2, "https://www.seriouseats.com/how-to-revive-sourdough-starter", "How to Revive a Neglected Sourdough Starter | Serious Eats"),
    T(1, 3, "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout", "CSS grid layout - CSS | MDN"),
    T(1, 4, "https://www.google.com/search?q=best+budget+standing+desk+2026", "best budget standing desk 2026 - Google Search"),
    T(1, 5, "https://www.ikea.com/us/en/p/bekant-desk-sit-stand-white-s49022538/", "BEKANT Desk sit/stand, white - IKEA"),

    # -- Window 2: the other sprawl window ---------------------------------
    T(2, 1, "https://www.pokemoncenter.com/product/701-06923/ditto-plush-8-in", "Ditto Plush - 8 In | Pokémon Center Official Site", current=True),
    T(2, 2, "https://www.kingarthurbaking.com/recipes/sourdough-starter-recipe", "Sourdough Starter Recipe | King Arthur Baking"),
    T(2, 3, "https://www.claybarnstudio.com/classes/supply-list", "Beginner Wheel Throwing — ceramics class supply list"),
    T(2, 4, "https://www.ikea.com/us/en/p/bekant-desk-sit-stand-white-s49022538/", "BEKANT Desk sit/stand, white - IKEA"),

    # -- Window 3: ONE click from green ------------------------------------
    T(3, 1, "https://css-tricks.com/snippets/css/complete-guide-grid/", "A Complete Guide to CSS Grid | CSS-Tricks"),
    T(3, 2, "https://www.claybarnstudio.com/gallery/glaze-combinations", "Glaze combination gallery — Clay Barn Studio"),

    # -- Window 4: fully settled = green on load ---------------------------
    T(4, 1, "https://www.reddit.com/r/pokeplush/comments/1abc23/is_this_ditto_plush_legit/", "Is this Ditto plush legit? bootleg comparison thread : r/pokeplush"),
    T(4, 2, "https://library.citylib.example.org/account/loans", "Your loans — City Library | renew books"),

    # -- Window 5: the always-open window ----------------------------------
    T(5, 1, "https://mail.google.com/mail/u/0/", "Inbox (3) - Gmail"),
    T(5, 2, "https://www.youtube.com/", "YouTube"),
    T(5, 3, "http://localhost:3000/", "Vite + React"),
    T(5, 4, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "How to center clay — beginner wheel throwing (10:03) - YouTube"),
    T(5, 5, "https://www.claybarnstudio.com/classes/wheel-throwing-signup", "Wheel Throwing for Beginners — spring session signup"),
]

# (url, title) -> note / verdict / date. Verdicts: do / read / dated / done / let go
SEEDED_STATE = [
    # Ditto hunt: one tab noted (mid-triage), the eBay one left for the visitor.
    ("https://www.pokemoncenter.com/product/701-06923/ditto-plush-8-in",
     "Ditto Plush - 8 In | Pokémon Center Official Site",
     {"note": "the legit one — $24.99, restocks Fridays"}),
    ("https://www.reddit.com/r/pokeplush/comments/1abc23/is_this_ditto_plush_legit/",
     "Is this Ditto plush legit? bootleg comparison thread : r/pokeplush",
     {"note": "answer: seam on the face = fake", "verdict": "let go"}),
    # Sourdough: one read-later, one untouched.
    ("https://www.kingarthurbaking.com/recipes/sourdough-starter-recipe",
     "Sourdough Starter Recipe | King Arthur Baking",
     {"verdict": "read"}),
    # Ceramics: a dated signup (this week) and a noted "do".
    ("https://www.claybarnstudio.com/classes/wheel-throwing-signup",
     "Wheel Throwing for Beginners — spring session signup",
     {"note": "session B — Tuesdays. Ask about the wheel fee", "verdict": "dated", "date": _d(3)}),
    ("https://www.claybarnstudio.com/classes/supply-list",
     "Beginner Wheel Throwing — ceramics class supply list",
     {"note": "buy: sponge, rib, wire tool. Skip the $40 kit", "verdict": "do"}),
    # CSS grid: the settled half of window 3.
    ("https://css-tricks.com/snippets/css/complete-guide-grid/",
     "A Complete Guide to CSS Grid | CSS-Tricks",
     {"verdict": "read"}),
    # Library: overdue date -> the Overdue bucket in To dos. Also settles W4.
    ("https://library.citylib.example.org/account/loans",
     "Your loans — City Library | renew books",
     {"note": "renew the two knitting books", "verdict": "dated", "date": _d(-2)}),
]

# The payoff view: things already tied off this week.
SEEDED_DONE_LOG = [
    ("Compare flight prices for the October trip", "booked the Tuesday 9am — $214", -1),
    ("Dana's housewarming evite", "RSVP'd yes +1, bringing the lemon bars", -2),
    ("Return the jeans", "label printed, box by the door", -3),
    ("Email the plumber the leak photos", "sent — he's coming Thursday", -4),
]

# ------------------------------------------------------------- the build --

DEMO_BANNER = """
<div id="demo-banner">
  <span>🧶 <strong>Live demo</strong> — every tab here is simulated. Notes, verdicts, and closes all work; nothing real is touched, and nothing you type leaves this page.</span>
  <a href="https://github.com/ssskay/loose-ends" target="_blank" rel="noopener">Get the real thing →</a>
</div>
<style>
  #demo-banner { position: fixed; bottom: 14px; right: 14px; z-index: 99;
    max-width: 340px; background: var(--panel, #fff); border: 1px solid var(--line, #ddd);
    border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.12); padding: 10px 12px;
    font-size: 12.5px; line-height: 1.45; }
  #demo-banner a { display: inline-block; margin-top: 4px; color: var(--accent, #3a5fa8); font-weight: 600; }
</style>
"""


def build_shim(payload, done_entries):
    return """
<script>
// ---- Loose Ends demo shim -------------------------------------------------
// The real app, fed from memory. All /api/* calls are answered here; there is
// no server and no network. State lives (and dies) in this page.
(function () {
  const DEMO = %s;
  const DONE = %s;

  function isSettled(t) {   // mirrors app/server.py is_settled()
    const v = t.verdict;
    if (v === "done" || v === "let go" || v === "read") return true;
    if (v === "dated") return !!(t.verdict_date && t.verdict_date.trim());
    if (v === "do") return !!(t.note && t.note.trim());
    return false;
  }

  function buildBrief(label, tabs, today) {   // mirrors app/brief.py build_brief()
    const n = tabs.length;
    const lines = [
      "# Loose end: " + label,
      n + " tab" + (n === 1 ? "" : "s") + " · noted " + today,
      "",
    ];
    for (const t of tabs) {
      const ref = (t.url || "").trim() || (t.title || "").trim() || "(untitled)";
      lines.push("- " + ref);
      const parts = [];
      const note = t.note || "";
      if (note.trim()) parts.push('note: "' + note + '"');   // verbatim
      const v = (t.verdict || "").trim();
      let vs = "";
      if (v === "dated") { const d = (t.verdict_date || "").trim(); vs = d ? "dated " + d : "dated"; }
      else if (v) vs = v;
      if (vs) parts.push("verdict: " + vs);
      if (parts.length) lines.push("  " + parts.join("  "));
    }
    lines.push("");
    lines.push("Help me knock out these loose ends.");
    return lines.join("\\n") + "\\n";
  }

  function findTab(url, title) {
    const tabs = Object.values(DEMO.tabs);
    return tabs.find(t => (url && t.url === url) || (!t.url && title && t.title === title))
        || tabs.find(t => title && t.title === title);
  }

  function removeKeys(keys) {
    const gone = new Set(keys);
    for (const k of gone) delete DEMO.tabs[k];
    DEMO.tab_order = DEMO.tab_order.filter(k => !gone.has(k));
    DEMO.windows = DEMO.windows
      .map(w => ({ ...w, tab_keys: w.tab_keys.filter(k => !gone.has(k)) }))
      .filter(w => w.tab_keys.length);
    DEMO.clusters = DEMO.clusters
      .map(c => ({ ...c, tab_keys: c.tab_keys.filter(k => !gone.has(k)) }))
      .filter(c => c.tab_keys.length);
    DEMO.unclustered = DEMO.unclustered.filter(k => !gone.has(k));
    const g = DEMO.groups;
    g.homepages = g.homepages.filter(k => !gone.has(k));
    g.searches = (g.searches || []).filter(k => !gone.has(k));
    g.media = (g.media || []).filter(k => !gone.has(k));
    g.localhost = g.localhost.filter(x => !gone.has(x.key));
    g.duplicates = g.duplicates
      .map(d => ({ ...d, keys: d.keys.filter(k => !gone.has(k)), count: d.keys.filter(k => !gone.has(k)).length }))
      .filter(d => d.count >= 2);
  }

  function snapshot() {
    DEMO.windows.forEach(w => {
      w.safe_to_close = w.tab_keys.length > 0 && w.tab_keys.every(k => isSettled(DEMO.tabs[k]));
    });
    DEMO.counts = { windows: DEMO.windows.length, tabs: DEMO.tab_order.length };
    return JSON.parse(JSON.stringify(DEMO));
  }

  function handle(path, body, url) {
    if (path === "/api/tabs") return snapshot();
    if (path === "/api/done-log") return { entries: DONE.slice() };
    if (path === "/api/brief") {
      const m = /[?&]cluster=([^&]*)/.exec(url || "");
      const cid = m ? decodeURIComponent(m[1]) : "";
      const c = DEMO.clusters.find(c => c.id === cid);
      if (!c) return { error: "cluster_not_found" };
      const tabs = c.tab_keys.map(k => DEMO.tabs[k]).filter(Boolean);
      const today = new Date().toISOString().slice(0, 10);
      return buildBrief(c.label, tabs, today);   // a string -> served as markdown
    }
    if (path === "/api/note") {
      const t = findTab(body.url, body.title);
      if (t) t.note = body.note || "";
      return { ok: true, key: t ? t.key : null };
    }
    if (path === "/api/verdict") {
      const t = findTab(body.url, body.title);
      if (t) {
        t.verdict = body.verdict || "";
        t.verdict_date = body.verdict === "dated" ? (body.date || "") : "";
        if (body.verdict === "done")
          DONE.unshift({ url: t.url, title: t.title, note: t.note || "", verdict: "done",
                         done_at: new Date().toISOString().slice(0, 19) });
      }
      return { ok: true, key: t ? t.key : null };
    }
    if (path === "/api/split") {
      const c = DEMO.clusters.find(c => c.id === "seed:" + body.seed);
      if (c) {
        c.tab_keys = c.tab_keys.filter(k => k !== body.key);
        if (!c.tab_keys.length) DEMO.clusters = DEMO.clusters.filter(x => x !== c);
        if (!DEMO.unclustered.includes(body.key)) DEMO.unclustered.push(body.key);
        DEMO.splits.push({ seed_label: body.seed, seed_titleized: body.seed, tab_key: body.key,
                           title: (DEMO.tabs[body.key] || {}).title || body.key, present: true });
      }
      return { ok: true };
    }
    if (path === "/api/unsplit") {
      DEMO.splits = DEMO.splits.filter(s => !(s.seed_label === body.seed && s.tab_key === body.key));
      let c = DEMO.clusters.find(c => c.id === "seed:" + body.seed);
      if (!c) {
        c = { id: "seed:" + body.seed, label: body.seed, kind: "seed", tab_keys: [] };
        DEMO.clusters.push(c);
      }
      if (!c.tab_keys.includes(body.key)) c.tab_keys.push(body.key);
      DEMO.unclustered = DEMO.unclustered.filter(k => k !== body.key);
      return { ok: true };
    }
    if (path === "/api/focus") return { ok: true, result: { focused: true } };
    if (path === "/api/close") {
      if (body.confirm !== true) return { error: "confirm_required" };
      if (body.type === "window") {
        const w = DEMO.windows.find(w => w.window_id === body.window_id);
        if (w) removeKeys(w.tab_keys.slice());
        return { ok: true, result: { closed: true } };
      }
      if (body.type === "dupes") {
        // Duplicate tabs share ONE key (same url+title hash), so the "extras"
        // exist only as a count — closing them just dissolves the group. The
        // kept tab stays exactly where it is.
        const d = DEMO.groups.duplicates.find(d => d.url === body.url);
        if (!d) return { ok: true, result: { count: 0 } };
        const extras = d.count - 1;
        DEMO.groups.duplicates = DEMO.groups.duplicates.filter(x => x !== d);
        return { ok: true, result: { count: extras } };
      }
      if (body.type === "tab") {
        const t = findTab(body.url, "");
        if (t) removeKeys([t.key]);
        return { ok: true, result: { closed: true } };
      }
    }
    return { error: "not_found" };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = function (input, opt) {
    const url = typeof input === "string" ? input : input.url;
    if (!url.startsWith("/api/")) return realFetch(input, opt);
    let body = {};
    try { body = opt && opt.body ? JSON.parse(opt.body) : {}; } catch (e) {}
    const res = handle(url.split("?")[0], body, url);
    if (typeof res === "string") {   // the brief comes back as raw markdown
      return Promise.resolve(new Response(res, {
        status: 200, headers: { "Content-Type": "text/markdown; charset=utf-8" },
      }));
    }
    return Promise.resolve(new Response(JSON.stringify(res), {
      status: 200, headers: { "Content-Type": "application/json" },
    }));
  };
})();
</script>
""" % (json.dumps(payload), json.dumps(done_entries))


def main():
    fd, db = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    conn = store.connect(db)

    for url, title, st in SEEDED_STATE:
        if "note" in st:
            store.set_note(conn, url, title, st["note"])
        if "verdict" in st:
            store.set_verdict(conn, url, title, st["verdict"], st.get("date", ""))

    done_entries = []
    for title, note, days_ago in SEEDED_DONE_LOG:
        done_at = (datetime.now() + timedelta(days=days_ago)).isoformat(timespec="seconds")
        done_entries.append({"url": "", "title": title, "note": note,
                             "verdict": "done", "done_at": done_at})

    orig_extract, orig_connect = server.extract_tabs, store.connect
    server.extract_tabs = lambda: FIXTURE_TABS
    store.connect = lambda *_a, **_k: orig_connect(db)
    try:
        payload = server.build_payload(store.connect())
    finally:
        server.extract_tabs, store.connect = orig_extract, orig_connect
        conn.close()
        os.remove(db)

    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        html = f.read()

    html = html.replace("<title>Loose Ends</title>",
                        "<title>Loose Ends — live demo (simulated tabs)</title>", 1)
    # The shim must be installed before the app script runs; the app's main
    # script is the SECOND <script> tag (the first is the spool bootstrap).
    first = html.index("<script>")
    second = html.index("<script>", first + 1)
    html = html[:second] + build_shim(payload, done_entries) + html[second:]
    # index.html never closes <body> (that's valid HTML), so append the banner.
    if "</body>" in html:
        html = html.replace("</body>", DEMO_BANNER + "\n</body>", 1)
    else:
        html += "\n" + DEMO_BANNER + "\n"

    out_dir = os.path.join(ROOT, "docs")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)

    n_clusters = len(payload["clusters"])
    green = sum(1 for w in payload["windows"] if w["safe_to_close"])
    print(f"wrote {out}")
    print(f"  {payload['counts']['tabs']} tabs · {payload['counts']['windows']} windows · "
          f"{n_clusters} topic clusters · {green} window(s) green on load")
    for c in payload["clusters"]:
        print(f"  cluster: {c['label']} ({c['kind']}) — {len(c['tab_keys'])} tabs")
    g = payload["groups"]
    print(f"  set aside: {len(g['homepages'])} homepages, {len(g['localhost'])} localhost, "
          f"{len(g['duplicates'])} dupe group(s), {len(g['searches'])} searches, {len(g['media'])} media")


if __name__ == "__main__":
    main()

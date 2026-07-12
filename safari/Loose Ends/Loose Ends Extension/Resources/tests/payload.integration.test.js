/* End-to-end backend port check WITHOUT a browser: mock chrome.storage +
 * chrome.tabs, then drive the real ported modules (store -> payload ->
 * clustering) and assert the assembled dashboard payload. Proves the whole
 * fetch-less backend works before it ever loads in Chrome.
 * Run: node --test  (from extension/) */
const { test } = require("node:test");
const assert = require("node:assert");

// --- mock the extension APIs BEFORE requiring modules (they bind at load) ---
const mem = {};
let TABS = [];
const WINDOWS = [{ id: 100 }, { id: 200 }];
globalThis.chrome = {
  storage: {
    local: {
      async get(keys) {
        const ks = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of ks) if (k in mem) out[k] = mem[k];
        return out;
      },
      async set(obj) { Object.assign(mem, structuredClone(obj)); },
    },
  },
  tabs: { async query() { return TABS; } },
  windows: { async getAll() { return WINDOWS; } },
  runtime: { getURL: (p) => "chrome-extension://test/" + p },
};

const LE = require("../payload.js") && globalThis.LE;   // pulls in the whole chain

function tab(windowId, index, title, url, active = false) {
  return { windowId, index, title, url, active };
}

test("buildPayload assembles windows, clusters, and safe_to_close from live tabs + stored verdicts", async () => {
  TABS = [
    tab(100, 0, "Rhythm Heaven Fever - Wikipedia", "https://en.wikipedia.org/wiki/RHF", true),
    tab(100, 1, "Rhythm Heaven Megamix tips", "https://example.com/rh"),
    tab(200, 0, "Some unrelated article", "https://news.example.org/x", true),
  ];

  // Nothing settled yet -> no window is safe.
  let p = await LE.buildPayload();
  assert.strictEqual(p.counts.tabs, 3);
  assert.strictEqual(p.counts.windows, 2);
  assert.ok(p.windows.every(w => w.safe_to_close === false));

  // The two rhythm-heaven tabs cluster window-blind.
  const rh = p.clusters.find(c => c.label === "Rhythm Heaven");
  assert.ok(rh, "Rhythm Heaven cluster forms");
  assert.strictEqual(rh.tab_keys.length, 2);

  // Settle both tabs in window 100 (read needs only the verdict).
  await LE.setVerdict("https://en.wikipedia.org/wiki/RHF", "Rhythm Heaven Fever - Wikipedia", "read");
  await LE.setVerdict("https://example.com/rh", "Rhythm Heaven Megamix tips", "read");

  p = await LE.buildPayload();
  const w100 = p.windows.find(w => w.window_id === 100);
  const w200 = p.windows.find(w => w.window_id === 200);
  assert.strictEqual(w100.safe_to_close, true, "window 100 becomes closeable");
  assert.strictEqual(w200.safe_to_close, false, "window 200 stays open");
});

test("a 'done' verdict archives to the done log", async () => {
  TABS = [tab(300, 0, "Finish the port", "https://example.com/done-me", true)];
  await LE.setVerdict("https://example.com/done-me", "Finish the port", "done");
  const log = await LE.doneLog();
  assert.ok(log.some(e => e.title === "Finish the port" && e.verdict === "done"));
});

test("asleep tab (no url) keeps its note via the title-hash fallback", async () => {
  // note written while the tab had a URL...
  await LE.setNote("https://example.com/sleepy", "Sleepy Tab Title", "come back to this");
  // ...Safari naps it: URL gone, title survives. buildPayload must still show the note.
  TABS = [tab(400, 0, "Sleepy Tab Title", "")];
  const p = await LE.buildPayload();
  const t = Object.values(p.tabs).find(x => x.title === "Sleepy Tab Title");
  assert.ok(t, "the asleep tab appears");
  assert.strictEqual(t.url_missing, true);
  assert.strictEqual(t.note, "come back to this", "note reattaches by title");
});

/* Concurrency guards on store.js.
 *
 * storage.local has no atomic read-modify-write: every mutation reads a whole
 * key, edits it, writes it back. Overlapping mutations therefore RACE, and the
 * loser is silently dropped — a lost note. These tests reproduce the two paths
 * a real user hits:
 *   1. pagehide flushing several pending notes at once,
 *   2. blurring a note (flush save) while clicking a verdict on the same tab.
 *
 * The fake store below deliberately awaits between get() and set() to widen the
 * interleaving window that the real async storage API also has.
 */
const test = require("node:test");
const assert = require("node:assert");

let data = {};
const tick = () => new Promise(r => setTimeout(r, 5));
const clone = v => JSON.parse(JSON.stringify(v));

global.chrome = {
  storage: {
    local: {
      async get(keys) {
        await tick();
        const out = {};
        (Array.isArray(keys) ? keys : [keys]).forEach(k => { if (k in data) out[k] = clone(data[k]); });
        return out;
      },
      async set(obj) {
        await tick();                 // the gap where a racing writer can slip in
        Object.assign(data, clone(obj));
      },
    },
  },
};

const store = require("../store.js");

test("two notes saved at once (pagehide flush) both survive", async () => {
  data = {};
  await Promise.all([
    store.setNote("https://a.example", "A", "note A"),
    store.setNote("https://b.example", "B", "note B"),
  ]);
  const { tabState } = await store.loadAll();
  assert.deepStrictEqual(
    Object.values(tabState).map(r => r.note).sort(),
    ["note A", "note B"],
    "a concurrent save clobbered the other note"
  );
});

test("a note flush racing a verdict on the SAME tab keeps both", async () => {
  data = {};
  const url = "https://x.example", title = "X";
  await Promise.all([
    store.setNote(url, title, "why it's open"),
    store.setVerdict(url, title, "do"),
  ]);
  const rows = Object.values((await store.loadAll()).tabState);
  assert.strictEqual(rows.length, 1, "the same tab should be one row, not duplicated");
  assert.strictEqual(rows[0].note, "why it's open", "the note was lost by the verdict write");
  assert.strictEqual(rows[0].verdict, "do", "the verdict was lost by the note write");
});

test("many concurrent notes all persist", async () => {
  data = {};
  const n = 8;
  await Promise.all(
    Array.from({ length: n }, (_, i) => store.setNote(`https://t${i}.example`, `T${i}`, `note ${i}`))
  );
  const { tabState } = await store.loadAll();
  assert.strictEqual(Object.keys(tabState).length, n, `expected ${n} rows to survive`);
});

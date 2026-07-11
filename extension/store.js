/* Notes / verdicts / dates / done-log / splits over chrome.storage.local —
 * the extension's stand-in for store.py + its SQLite file. IIFE + LE namespace.
 *
 * Keying is preserved exactly: url-hash first, then title-hash, so a note
 * written while a tab is asleep still attaches when it wakes (and we backfill
 * the other hash once we learn it).
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});
  const keys = (typeof require !== "undefined") ? require("./keys.js") : NS;
  const tabKey = keys.tabKey;

  const store = (typeof browser !== "undefined" && browser.storage) ? browser.storage
              : (typeof chrome !== "undefined" && chrome.storage) ? chrome.storage : null;

  const VALID_VERDICTS = new Set(["", "do", "read", "dated", "done", "let go"]);

  async function loadAll() {
    const r = await store.local.get(["tab_state", "done_log", "splits"]);
    return { tabState: r.tab_state || {}, doneLogArr: r.done_log || [], splits: r.splits || [] };
  }

  function findRow(tabState, uh, th) {
    const rows = Object.values(tabState);
    if (uh) { const r = rows.find(x => x.url_hash === uh); if (r) return r; }
    if (th) { const r = rows.find(x => x.title_hash === th); if (r) return r; }
    return null;
  }

  function getStateFrom(tabState, url, title) {
    const [, uh, th] = tabKey(url, title);
    const row = findRow(tabState, uh, th);
    return row
      ? { note: row.note || "", verdict: row.verdict || "", verdict_date: row.verdict_date || "" }
      : { note: "", verdict: "", verdict_date: "" };
  }

  async function upsert(url, title, fields) {
    const [pk, uh, th] = tabKey(url, title);
    const { tabState } = await loadAll();
    const now = new Date().toISOString();
    let row = findRow(tabState, uh, th);
    if (!row) {
      row = { key: pk, url: url || "", title: title || "", url_hash: uh, title_hash: th,
              note: "", verdict: "", verdict_date: "", updated_at: now };
      Object.assign(row, fields);
      tabState[pk] = row;
    } else {
      row.url = url || row.url;
      row.title = title || row.title;
      row.url_hash = uh || row.url_hash;
      row.title_hash = th || row.title_hash;
      row.updated_at = now;
      Object.assign(row, fields);
    }
    await store.local.set({ tab_state: tabState });
    return row.key;
  }

  async function setNote(url, title, note) { return upsert(url, title, { note: note || "" }); }

  async function setVerdict(url, title, verdict, verdict_date = "") {
    verdict = (verdict || "").trim();
    if (!VALID_VERDICTS.has(verdict)) throw new Error(`invalid verdict: ${verdict}`);
    if (verdict !== "dated") verdict_date = "";
    const key = await upsert(url, title, { verdict, verdict_date: verdict_date || "" });
    if (verdict === "done") {
      const { tabState, doneLogArr } = await loadAll();
      const st = getStateFrom(tabState, url, title);
      doneLogArr.unshift({ url: url || "", title: title || "", note: st.note, verdict: "done",
                           done_at: new Date().toISOString() });
      await store.local.set({ done_log: doneLogArr });
    }
    return key;
  }

  async function doneLog(limit = 500) {
    const { doneLogArr } = await loadAll();
    return doneLogArr.slice(0, limit);
  }

  async function addSplit(seedLabel, tabKeyStr) {
    const { splits } = await loadAll();
    if (!splits.some(([s, k]) => s === seedLabel && k === tabKeyStr)) {
      splits.push([seedLabel, tabKeyStr]);
      await store.local.set({ splits });
    }
  }

  async function removeSplit(seedLabel, tabKeyStr) {
    const { splits } = await loadAll();
    await store.local.set({ splits: splits.filter(([s, k]) => !(s === seedLabel && k === tabKeyStr)) });
  }

  const api = { loadAll, findRow, getStateFrom, setNote, setVerdict, doneLog, addSplit, removeSplit, VALID_VERDICTS };
  Object.assign(NS, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

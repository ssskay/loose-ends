/* The browser-tabs bridge — replaces extractor.py (AppleScript read) and
 * closer.py (AppleScript close) with the WebExtension tabs API. IIFE + LE.
 *
 * The close fence is unchanged: the UI shows a confirm() before any close, and
 * backend.js double-checks confirm===true before calling these.
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});
  const api = (typeof browser !== "undefined" && browser.tabs) ? browser
            : (typeof chrome !== "undefined" && chrome.tabs) ? chrome : null;

  function selfUrl() {
    try { return api.runtime.getURL("dashboard.html"); } catch (e) { return null; }
  }

  // Read every open tab, shaped like extractor.py's output.
  async function extractTabs() {
    const wins = await api.windows.getAll({ populate: false });
    const winOrder = new Map();
    wins.forEach((w, i) => winOrder.set(w.id, i + 1));

    const tabs = await api.tabs.query({});
    const self = selfUrl();
    const out = [];
    for (const t of tabs) {
      if (self && t.url === self) continue;   // don't list our own dashboard
      out.push({
        window_index: winOrder.get(t.windowId) || null,
        window_id: t.windowId,
        tab_index: t.index,
        is_current: !!t.active,
        title: t.title || "",
        url: t.url || "",
      });
    }
    return out;
  }

  async function focusTab(window_id, tab_index) {
    const matches = await api.tabs.query({ windowId: window_id, index: tab_index });
    const tab = matches[0];
    if (!tab) return { focused: false };
    await api.tabs.update(tab.id, { active: true });
    try { await api.windows.update(window_id, { focused: true }); } catch (e) {}
    return { focused: true };
  }

  async function closeWindow(window_id) { await api.windows.remove(window_id); return { ok: true }; }

  async function closeTab(url) {
    const all = await api.tabs.query({});
    const match = all.find(t => t.url === url);
    if (!match) return { count: 0 };
    await api.tabs.remove(match.id);
    return { count: 1 };
  }

  async function closeDuplicates(url) {
    const all = (await api.tabs.query({})).filter(t => t.url === url);
    all.sort((a, b) => (a.windowId - b.windowId) || (a.index - b.index));
    const doomed = all.slice(1).map(t => t.id);
    if (doomed.length) await api.tabs.remove(doomed);
    return { count: doomed.length };
  }

  const exp = { extractTabs, focusTab, closeWindow, closeTab, closeDuplicates };
  Object.assign(NS, exp);
  if (typeof module !== "undefined" && module.exports) module.exports = exp;
})();

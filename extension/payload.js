/* buildPayload() — the JS port of serve.py's build_payload + is_settled.
 * Assembles the exact dashboard JSON that index.html expects. IIFE + LE.
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});
  const dep = (typeof require !== "undefined")
    ? Object.assign({}, require("./keys.js"), require("./clustering.js"),
                    require("./store.js"), require("./tabs.js"))
    : NS;
  const {
    extractTabs, loadAll, getStateFrom, tabKey, isMissingUrl, classifyCategory,
    registeredDomain, homepageLabel, localhostPort, searchQuery, mediaLabel,
    clusterTabs, splitId, titleize,
  } = dep;

  // MIRRORS index.html isSettled() and serve.py is_settled(). read/dated/done/
  // let-go settle on their own; a "do" needs a note.
  function isSettled(tab) {
    const v = tab.verdict || "";
    if (v === "done" || v === "let go" || v === "read") return true;
    if (v === "dated") return !!((tab.verdict_date || "").trim());
    if (v === "do") return !!((tab.note || "").trim());
    return false;
  }

  async function buildPayload() {
    const rawTabs = await extractTabs();
    const { tabState, splits } = await loadAll();

    const tabs = {};
    const order = [];
    const dupIndex = {};

    for (const rt of rawTabs) {
      const url = rt.url || "", title = rt.title || "";
      const [key, uh] = tabKey(url, title);
      if (key == null) continue;
      if (!(key in tabs)) {
        const st = getStateFrom(tabState, url, title);
        order.push(key);
        tabs[key] = {
          key,
          url: isMissingUrl(url) ? "" : url,
          title,
          url_missing: isMissingUrl(url),
          window_index: rt.window_index,
          window_id: rt.window_id,
          tab_index: rt.tab_index,
          is_current: rt.is_current,
          note: st.note, verdict: st.verdict, verdict_date: st.verdict_date,
          category: classifyCategory(url),
          domain: registeredDomain(url),
          homepage_label: homepageLabel(url),
          localhost_port: localhostPort(url),
          search_query: searchQuery(url),
          media_label: mediaLabel(url),
        };
      }
      if (uh) (dupIndex[uh] = dupIndex[uh] || []).push(key);
    }

    const tabList = order.map(k => tabs[k]);

    const windows = {};
    for (const t of tabList) {
      const wid = t.window_id;
      if (!(wid in windows)) windows[wid] = { window_id: wid, window_index: t.window_index, tab_keys: [] };
      windows[wid].tab_keys.push(t.key);
    }
    const windowList = Object.values(windows);
    for (const w of windowList) {
      const wtabs = w.tab_keys.map(k => tabs[k]);
      w.safe_to_close = wtabs.length > 0 && wtabs.every(isSettled);
    }
    windowList.sort((a, b) => {
      const an = a.window_index == null, bn = b.window_index == null;
      if (an !== bn) return an ? 1 : -1;
      return (a.window_index || 0) - (b.window_index || 0);
    });

    const homepageKeys = tabList.filter(t => t.homepage_label).map(t => t.key);
    const localhostTabs = tabList.filter(t => t.localhost_port).map(t => ({ key: t.key, port: t.localhost_port }));
    const homepageSet = new Set(homepageKeys);
    const localhostSet = new Set(localhostTabs.map(l => l.key));

    // Searches and media are ambient too — the typed query / "watch this" IS the
    // intent, so they're set aside from topic clustering (no note needed). Assign
    // each tab to exactly one bucket, earliest wins, so nothing double-lists.
    // MIRRORS server.py build_payload().
    const searchKeys = tabList.filter(t => t.search_query
      && !homepageSet.has(t.key) && !localhostSet.has(t.key)).map(t => t.key);
    const searchSet = new Set(searchKeys);
    const mediaKeys = tabList.filter(t => t.media_label
      && !homepageSet.has(t.key) && !localhostSet.has(t.key)
      && !searchSet.has(t.key)).map(t => t.key);
    const mediaSet = new Set(mediaKeys);

    const duplicates = [];
    for (const uh in dupIndex) {
      const ks = dupIndex[uh];
      if (ks.length >= 2) {
        const first = tabs[ks[0]];
        duplicates.push({ url: first.url, title: first.title, keys: ks, count: ks.length });
      }
    }
    duplicates.sort((a, b) => b.count - a.count);

    // Topic clustering runs over everything that isn't ambient.
    const clusterable = tabList.filter(t => !homepageSet.has(t.key) && !localhostSet.has(t.key)
      && !searchSet.has(t.key) && !mediaSet.has(t.key));
    const splitSet = new Set(splits.map(([s, k]) => splitId(s, k)));
    const { clusters, unclustered } = clusterTabs(clusterable, 2, splitSet);

    const splitsList = splits.map(([seed_label, tab_key]) => {
      const live = tabs[tab_key];
      const stored = tabState[tab_key];
      const title = (live ? live.title : "") || (stored ? stored.title : "") || tab_key;
      return { seed_label, seed_titleized: titleize(seed_label), tab_key, title, present: !!live };
    });

    return {
      counts: { windows: windowList.length, tabs: tabList.length },
      tabs, tab_order: order,
      windows: windowList,
      clusters, unclustered,
      splits: splitsList,
      groups: {
        homepages: homepageKeys,
        localhost: localhostTabs,
        duplicates,
        searches: searchKeys,
        media: mediaKeys,
      },
    };
  }

  const exp = { isSettled, buildPayload };
  Object.assign(NS, exp);
  if (typeof module !== "undefined" && module.exports) module.exports = exp;
})();

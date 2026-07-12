/* Service worker (MV3). Its only job: open — or focus, if already open — the
 * Loose Ends dashboard tab when the toolbar button is clicked. All the real
 * work happens in the dashboard page itself (dashboard.html + the LE modules).
 *
 * Safari note: Safari can't override the new-tab page, so a toolbar-button
 * full-page tab is the right shape there too (and matches the localhost app).
 * On Chrome you can additionally set "chrome_url_overrides": { "newtab":
 * "dashboard.html" } in the manifest to make it the new-tab page.
 */
const B = globalThis.browser ?? globalThis.chrome;
const DASH = B.runtime.getURL("dashboard.html");

B.action.onClicked.addListener(async () => {
  const open = (await B.tabs.query({})).find(t => t.url === DASH);
  if (open) {
    await B.tabs.update(open.id, { active: true });
    try { await B.windows.update(open.windowId, { focused: true }); } catch (e) {}
  } else {
    await B.tabs.create({ url: DASH });
  }
});

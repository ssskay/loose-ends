const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
let STATE = null;
let VIEW = "topics";
let DENSITY = localStorage.getItem("le_density") || "comfortable";
let COLLAPSED = new Set(JSON.parse(localStorage.getItem("le_collapsed") || "[]"));

// The first element is the stored VALUE (never rename — logic + storage key off
// it), the second is the display LABEL. "do" shows as "To-do".
const VERDICTS = [
  ["do", "To-do", "A to-do — an action to take"],
  ["read", "Read", "Read it later"],
  ["dated", "Date", "Schedule it for a date — pick when"],
  ["done", "Done", "Done — archive it to your done log"],
  ["let go", "Let go", "Let it go — fine to close, no note needed"],
];

// Which appearance + note-filter are active. Theme defaults to dark (boot.js
// already stamped data-theme before paint; this just mirrors the stored value).
let THEME = localStorage.getItem("le_theme") || "dark";
let NOTE_FILTER = localStorage.getItem("le_notefilter") || "all";   // all | has | none

function saveCollapsed() { localStorage.setItem("le_collapsed", JSON.stringify([...COLLAPSED])); }

function toast(msg) {
  const t = $("#toast"); t.textContent = msg;
  t.classList.remove("actionable"); t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1600);
}

// A toast that stays a beat longer and offers one click-through action (Undo,
// jump-to-view, etc.). The action fires once, then the toast dismisses.
function toastAction(msg, actionLabel, fn, ms = 5000) {
  const t = $("#toast");
  t.textContent = "";
  t.append(document.createTextNode(msg));
  const b = el("button", "toast-action", actionLabel);
  b.onclick = () => { clearTimeout(t._h); t.classList.remove("show", "actionable"); fn(); };
  t.append(b);
  t.classList.add("show", "actionable");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show", "actionable"), ms);
}

async function api(path, body) {
  const opt = body ? { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) } : {};
  const r = await fetch(path, opt);
  return r.json();
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.append(ta); ta.focus(); ta.select();
  try { document.execCommand("copy"); } finally { ta.remove(); }
}

// Export a topic cluster as a markdown brief and copy it. The AI stays OUTSIDE
// Loose Ends: this is pure text you paste wherever you already work.
async function exportBrief(c) {
  try {
    const res = await fetch(`/api/brief?cluster=${encodeURIComponent(c.id)}`);
    if (!res.ok) { toast("Couldn't build the brief — hit Refresh and try again"); return; }
    const md = await res.text();
    await copyText(md);
    toast("Brief copied — paste it into any AI.");
  } catch (e) {
    toast("Couldn't copy the brief — check clipboard permission");
  }
}

// MIRRORS serve.py is_settled() — the two MUST stay in lockstep. If you change
// the per-verdict rule here, change it there (search "MIRRORED in index.html").
//   done / let go : settled on the verdict alone (no note needed)
//   read          : settled on the verdict alone — a read-later needs no essay
//   dated         : settled once a date is set — the date IS the note
//   do            : still needs a note — an action without a what is a trap
//   (no verdict)  : never settled
function isSettled(t) {
  const v = t.verdict;
  if (v === "done" || v === "let go" || v === "read") return true;
  if (v === "dated") return !!(t.verdict_date && t.verdict_date.trim());
  if (v === "do") return !!(t.note && t.note.trim());
  return false;
}

// Shared copy so the banner, the window state line, and the meter tooltip can't
// drift from the rule above.
const SETTLE_TIP = "settled = read / dated / done / let-go on their own; a “do” also needs a note";
const WIN_SAFE = "safe to close — every tab is settled";
const WIN_UNSAFE = "not yet — settle every tab first";

// How close a section (window or topic) is to being fully handled.
function prog(tabKeys) {
  const total = tabKeys.length;
  const settled = tabKeys.reduce((n, k) => n + (isSettled(tabByKey(k)) ? 1 : 0), 0);
  return { settled, total, remaining: total - settled, ratio: total ? settled / total : 0,
           ready: total > 0 && settled === total };
}

function makeMeter(tabKeys) {
  const p = prog(tabKeys);
  const m = el("span", "meter");
  m.title = `${p.settled} of ${p.total} tabs settled — ${SETTLE_TIP}`;
  const track = el("span", "meter-track");
  const fill = el("span", "meter-fill" + (p.ready ? " full" : ""));
  fill.style.width = Math.round(p.ratio * 100) + "%";
  track.append(fill);
  m.append(track);
  m.append(el("span", "meter-num", `${p.settled}/${p.total}`));
  return m;
}

function repaintMeter(headEl, tabKeys) {
  if (!headEl) return;
  const m = headEl.querySelector(".meter"); if (!m) return;
  const p = prog(tabKeys);
  m.title = `${p.settled} of ${p.total} tabs settled — ${SETTLE_TIP}`;
  const fill = m.querySelector(".meter-fill");
  fill.style.width = Math.round(p.ratio * 100) + "%";
  fill.classList.toggle("full", p.ready);
  m.querySelector(".meter-num").textContent = `${p.settled}/${p.total}`;
}

function playCloseSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(523, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(784, ctx.currentTime + 0.09);
    g.gain.setValueAtTime(0.14, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.24);
  } catch (e) {}
}

async function load() {
  $("#main").innerHTML = '<div class="empty">Reading Safari&hellip;</div>';
  let data;
  try { data = await api("/api/tabs"); }
  catch (e) { $("#main").innerHTML = '<div class="empty">Could not read your open tabs.</div>'; return; }
  // Part of /api/tabs' contract: the localhost app answers safari_unavailable
  // until macOS grants Automation. The extension reads tabs through the
  // browser API instead, so its backend never emits this and the branch is
  // simply never taken there — same file, one honest code path.
  if (data.error === "safari_unavailable") { renderPermission(data.detail); return; }
  STATE = data;
  $("#counts").textContent = `${data.counts.tabs} tabs · ${data.counts.windows} windows`;
  render();
}

// The first-run Automation screen for the localhost app (see load()). macOS
// gates AppleScript behind a per-app switch, and a stranger's first sight of
// Loose Ends should explain that, not look broken.
function renderPermission(detail) {
  STATE = null; $("#counts").textContent = "";
  const m = $("#main"); m.innerHTML = "";
  const box = el("div", "perm");
  box.append(el("h2", null, "Let Loose Ends read your Safari windows"));
  const p = el("p"); p.style.color = "var(--muted-ink)";
  p.textContent = "This is macOS asking permission the first time — not a bug. Loose Ends only reads your tabs (and only closes a window when you click close). Grant it once:";
  box.append(p);
  const ol = el("ol");
  ["Open System Settings → Privacy & Security → Automation.",
   "Find Terminal (or whichever app is running python3).",
   "Turn on the switch for Safari underneath it.",
   "Come back and hit Refresh."].forEach(s => ol.append(el("li", null, s)));
  box.append(ol);
  const path = el("p"); path.innerHTML = 'Full path: <code>System Settings → Privacy &amp; Security → Automation → Terminal → Safari</code>';
  box.append(path);
  if (detail) { const d = el("p"); d.style.color = "var(--muted-ink)"; d.style.fontSize = "12.5px"; d.textContent = "macOS said: " + detail; box.append(d); }
  const btn = el("button", "btn", "Refresh"); btn.onclick = load; box.append(btn);
  m.append(box);
}

function render() {
  renderSidebar();
  if (!STATE) return;
  const sy = window.scrollY;
  const main = $("#main"); main.innerHTML = "";
  maybeFirstWin(main);
  if (VIEW === "done") { renderDone(main); return; }
  if (VIEW === "todos") { renderTodos(main); window.scrollTo(0, sy); return; }
  if (VIEW === "reading") { renderReading(main); window.scrollTo(0, sy); return; }
  if (VIEW === "calendar") { renderCalendar(main); window.scrollTo(0, sy); return; }
  if (VIEW === "duplicates") { renderDuplicates(main); window.scrollTo(0, sy); return; }
  if (VIEW === "localhost") { renderLocalhost(main); window.scrollTo(0, sy); return; }
  if (VIEW === "homepages") { renderHomepages(main); window.scrollTo(0, sy); return; }
  if (VIEW === "searches") { renderSearches(main); window.scrollTo(0, sy); return; }
  if (VIEW === "media") { renderMedia(main); window.scrollTo(0, sy); return; }
  main.append(makeCollapseLink());     // F15: a text link above the list, not header chrome
  if (VIEW === "topics") renderTopics(main);
  else if (VIEW === "category") renderByCategory(main);
  else renderWindows(main);
  syncCollapseAllLabel();
  window.scrollTo(0, sy);
}

// Switch the active source (view or ambient group) from the sidebar.
function setView(v) { VIEW = v; render(); }

function tabByKey(k) { return STATE.tabs[k]; }

// ---- macOS sidebar source list. Three groups: Triage (where you work through
// tabs — Topics and By category are two lenses on the same pile), Queues (where
// settled tabs collect — one home per verdict), and Set aside (the ambient tabs
// that are open anyway and need no note).
const TRIAGE_ITEMS = [["topics", "Topics"], ["category", "By category"], ["windows", "Windows"]];
const QUEUE_ITEMS  = [["todos", "To-dos"], ["reading", "Reading"], ["calendar", "Calendar"], ["done", "Archive"]];
const ASIDE_ITEMS  = [["duplicates", "Duplicates"], ["localhost", "Localhost"],
                      ["homepages", "Homepages"], ["searches", "Searches"], ["media", "Media"]];

// How many live tabs sit in each queue — shown as a count next to the label.
// Archive is the done-log (not live tabs), so it carries no count here.
function queueCount(id) {
  if (!STATE) return 0;
  const tabs = Object.values(STATE.tabs);
  if (id === "todos")    return tabs.filter(t => t.verdict === "do").length;
  if (id === "reading")  return tabs.filter(t => t.verdict === "read").length;
  if (id === "calendar") return tabs.filter(t => t.verdict === "dated").length;
  return 0;
}

function asideCount(id) {
  if (!STATE) return 0;
  const g = STATE.groups;
  if (id === "duplicates") return g.duplicates.length;
  if (id === "localhost") return g.localhost.length;
  if (id === "homepages") return g.homepages.length;
  if (id === "searches") return (g.searches || []).length;
  if (id === "media") return (g.media || []).length;
  return 0;
}

function sideItem(id, label, container, count) {
  const b = el("button", "side-item" + (VIEW === id ? " on" : "")); b.dataset.view = id;
  b.append(el("span", "si-label", label));
  if (count) b.append(el("span", "si-count", String(count)));
  b.onclick = () => setView(id);
  container.append(b);
}

function renderSidebar() {
  const views = $("#side-views"); if (!views) return;
  views.innerHTML = "";
  TRIAGE_ITEMS.forEach(([id, label]) => sideItem(id, label, views, 0));
  const q = $("#side-queues"); q.innerHTML = "";
  QUEUE_ITEMS.forEach(([id, label]) => sideItem(id, label, q, queueCount(id)));
  // Set aside only earns its space when something is actually set aside.
  const a = $("#side-aside"); a.innerHTML = "";
  let any = false;
  ASIDE_ITEMS.forEach(([id, label]) => {
    const n = asideCount(id); if (!n) return;
    any = true;
    sideItem(id, label, a, n);
  });
  const al = $("#side-aside-label"); if (al) al.style.display = any ? "" : "none";
  renderSpools();
}

// ---- Yarn-spool picker. Accent cascades through --accent, so switching a spool
// needs no re-render — just flip the attribute + persist. Green/amber untouched.
const SPOOLS = [
  ["denim", "Denim", "#3B6FB5"],
  ["thread", "Thread teal", "#17836B"],
  ["violet", "Violet", "#7F77DD"],
  ["rose", "Rose", "#D4537E"],
  ["terracotta", "Terracotta", "#c1543a"],
];
function currentSpool() { return document.documentElement.dataset.spool || "denim"; }
function renderSpools() {
  const row = $("#spools"); if (!row) return;
  row.innerHTML = "";
  const cur = currentSpool();
  SPOOLS.forEach(([id, name, color]) => {
    const dot = el("button", "spool" + (id === cur ? " on" : ""));
    dot.style.background = color; dot.title = name;
    dot.onclick = () => setSpool(id);
    row.append(dot);
  });
}
function setSpool(id) {
  document.documentElement.dataset.spool = id;
  localStorage.setItem("le_spool", id);
  renderSpools();
}

// (The old ambient views — Duplicates / Localhost / Homepages, once grouped
// under "Always open anyway" — were removed to keep the focus on the Triage and
// Queue views. The underlying groups still exist in STATE for the first-win
// quick-win hint; they just no longer have their own sidebar destinations.)

// F13 — guided first win. The note -> verdict -> green-window -> close loop is
// only learnable by osmosis otherwise, so a stranger gets a live 3-step
// checklist that checks itself off as they do the REAL thing (not a tour). It
// leads with a zero-risk quick win when one exists (duplicates / an empty
// window), self-dismisses forever once all three are done, and is dismissible
// anytime. Remembered per browser via localStorage.
const FIRSTWIN_STEPS = [
  ["note",   "Write a why-note on any tab"],
  ["verdict","Pick what it is: To-do, Read, Date, Done, or Let go"],
  ["green",  "When every tab in a window is settled it turns green — close it and nothing is lost"],
];

function firstWinDone() { return !!localStorage.getItem("le_firstwin_done"); }
function dismissFirstWin() {
  localStorage.setItem("le_firstwin_done", "1");
  const c = $("#firstwin"); if (c) c.remove();
}

// Live step state, read straight from STATE so it reflects real actions.
function firstWinState() {
  const tabs = STATE ? Object.values(STATE.tabs) : [];
  return {
    note:    tabs.some(t => t.note && t.note.trim()),
    verdict: tabs.some(t => t.verdict),
    green:   (STATE && STATE.windows || []).some(w => prog(w.tab_keys).ready),
  };
}

// The zero-risk opener: prefer duplicates (closing extras keeps the first), then
// a genuinely empty window (a lone blank/new tab). null when there's no freebie.
function firstWinQuickWin() {
  if (!STATE) return null;
  const extras = (STATE.groups.duplicates || []).reduce((n, d) => n + (d.count - 1), 0);
  if (extras > 0)
    return `Start easy: you have ${extras} duplicate tab${extras !== 1 ? "s" : ""} — closing extras keeps one and risks nothing.`;
  const empty = (STATE.windows || []).filter(w => {
    return w.tab_keys.every(k => {
      const t = tabByKey(k); if (!t) return false;
      const title = (t.title || "").trim().toLowerCase();
      return !t.url && (title === "" || title === "(untitled)" || title === "new tab" || title === "start page" || title === "favorites");
    });
  }).length;
  if (empty > 0)
    return `Start easy: you have ${empty} empty window${empty !== 1 ? "s" : ""} — closing ${empty !== 1 ? "them" : "it"} risks nothing.`;
  return null;
}

function maybeFirstWin(main) {
  if (firstWinDone()) return;
  const st = firstWinState();
  const box = el("div", "firstwin"); box.id = "firstwin";

  const head = el("div", "fw-head");
  head.append(el("b", null, "First win"));
  head.append(el("span", "fw-sub", "— three steps, then this disappears."));
  const x = el("button", "x", "×"); x.title = "Dismiss"; x.onclick = dismissFirstWin;
  head.append(x);
  box.append(head);

  const qw = firstWinQuickWin();
  if (qw) box.append(el("div", "fw-quickwin", qw));

  const ol = el("div", "fw-steps");
  FIRSTWIN_STEPS.forEach(([id, label]) => {
    const step = el("div", "fw-step" + (st[id] ? " done" : "")); step.dataset.step = id;
    step.append(el("span", "fw-check", st[id] ? "✓" : "○"));
    step.append(el("span", "fw-label", label));
    ol.append(step);
  });
  box.append(ol);
  main.append(box);
}

// Surgically re-check the card between full renders (note save, verdict flip),
// and fire the one-time celebration + permanent dismiss when all three land.
function refreshFirstWin() {
  if (firstWinDone()) return;
  const card = $("#firstwin"); if (!card) return;
  const st = firstWinState();
  let allDone = true;
  FIRSTWIN_STEPS.forEach(([id]) => {
    if (!st[id]) allDone = false;
    const step = card.querySelector(`.fw-step[data-step="${id}"]`); if (!step) return;
    step.classList.toggle("done", st[id]);
    step.querySelector(".fw-check").textContent = st[id] ? "✓" : "○";
  });
  if (allDone) celebrateFirstWin(card);
}

function celebrateFirstWin(card) {
  card.classList.add("celebrate");
  const sub = card.querySelector(".fw-sub");
  if (sub) sub.textContent = "— you've got the loop. 🎉";
  setTimeout(dismissFirstWin, 2400);
}

// F12: remembered splits are demoted from a top panel to a quiet one-line link
// at the BOTTOM of Topics view. The toast Undo covers the misclick moment; this
// is only for the rare "where did that tab go?" archaeology. The word "split"
// stays a code term — the UI says "pulled out of topics".
function makePulledOutFootnote() {
  const wrap = el("div", "pulled-foot");
  const n = STATE.splits.length;
  const link = el("button", "pulled-link", `${n} tab${n !== 1 ? "s" : ""} pulled out of topics — review`);
  const list = el("div", "pulled-list"); list.style.display = "none";
  link.onclick = () => {
    const open = list.style.display !== "none";
    list.style.display = open ? "none" : "block";
    link.classList.toggle("open", !open);
  };
  STATE.splits.forEach(s => {
    const row = el("div", "pulled-row");
    row.append(el("span", "pulled-title", s.title));
    row.append(el("span", "pulled-was", "was in " + s.seed_titleized));
    const btn = el("button", "btn", "Put back"); btn.style.marginLeft = "auto";
    btn.title = "Put this tab back in “" + s.seed_titleized + "”";
    btn.onclick = async () => {
      await api("/api/unsplit", { seed: s.seed_label, key: s.tab_key });
      toast("Back in the topic"); load();
    };
    row.append(btn);
    list.append(row);
  });
  wrap.append(link); wrap.append(list);
  return wrap;
}

function sectionCollapsed(id) { return COLLAPSED.has(id); }
function toggleSection(id, box) {
  if (COLLAPSED.has(id)) COLLAPSED.delete(id); else COLLAPSED.add(id);
  box.classList.toggle("collapsed", COLLAPSED.has(id));
  saveCollapsed(); syncCollapseAllLabel();
}

// ---- Notes filter (toolbar): show all tabs, only ones with a why-note, or
// only ones without. Applies to the card views (Topics, Windows). The meter and
// tab counts still reflect the FULL section — the filter is a lens, not a count.
function hasNote(t) { return !!(t.note && t.note.trim()); }
function noteFilterActive() { return NOTE_FILTER !== "all"; }
function passesNoteFilter(t) {
  if (NOTE_FILTER === "has") return hasNote(t);
  if (NOTE_FILTER === "none") return !hasNote(t);
  return true;
}
function visibleKeys(keys) { return keys.filter(k => { const t = tabByKey(k); return t && passesNoteFilter(t); }); }
function noteFilterEmptyMsg() {
  return NOTE_FILTER === "has"
    ? "No tabs with a note in this view."
    : "No un-noted tabs in this view — everything here has a why-note.";
}

function renderTopics(main) {
  // Order is always biggest-cluster-first (fixed server-side) — no sort mode.
  let shown = 0;
  STATE.clusters.forEach(c => {
    const keys = visibleKeys(c.tab_keys);
    if (noteFilterActive() && !keys.length) return;   // hide sections with nothing matching the filter
    shown += keys.length;
    const box = el("div", "cluster"); if (sectionCollapsed(c.id)) box.classList.add("collapsed");
    const head = el("div", "cluster-head"); head.dataset.cluster = c.id;
    head.append(el("span", "chev", "▾"));
    head.append(el("h2", null, c.label));
    head.append(el("span", "kind", c.kind === "seed" ? "topic" : "domain"));
    head.append(makeMeter(c.tab_keys));
    head.append(el("span", "n", `${c.tab_keys.length} tabs`));
    const brief = el("button", "linkbtn brief-btn", "Export as AI brief");
    brief.title = "Copy this topic's notes + verdicts as a markdown brief to paste into any AI";
    brief.onclick = (e) => { e.stopPropagation(); exportBrief(c); };
    head.append(brief);
    head.onclick = () => toggleSection(c.id, box);
    box.append(head);
    const body = el("div", "cluster-body");
    keys.forEach(k => { const t = tabByKey(k); if (t) body.append(tabCard(t, { seed: c })); });
    box.append(body); main.append(box);
  });
  if (STATE.unclustered.length) {
    const keys = visibleKeys(STATE.unclustered);
    if (!(noteFilterActive() && !keys.length)) {
      shown += keys.length;
      const id = "unclustered";
      const box = el("div", "cluster"); if (sectionCollapsed(id)) box.classList.add("collapsed");
      const head = el("div", "cluster-head");
      head.append(el("span", "chev", "▾"));
      head.append(el("h2", null, "Everything else"));
      head.append(el("span", "n", `${STATE.unclustered.length} tabs — no shared topic yet`));
      head.onclick = () => toggleSection(id, box);
      box.append(head);
      const body = el("div", "cluster-body");
      keys.forEach(k => { const t = tabByKey(k); if (t) body.append(tabCard(t, {})); });
      box.append(body); main.append(box);
    }
  }
  if (!STATE.clusters.length && !STATE.unclustered.length)
    main.append(el("div", "empty", "No open tabs to triage. You're all tied off."));
  else if (noteFilterActive() && shown === 0)
    main.append(el("div", "empty", noteFilterEmptyMsg()));
  if (STATE.splits && STATE.splits.length) main.append(makePulledOutFootnote());
}

// Windows always stay in Safari order. The only movement is the pinned green
// "Ready to close" shelf at the very top: any fully-settled window floats up
// into it automatically (no sort mode, no choice). Everything else stays put.
function renderWindows(main) {
  const windows = STATE.windows;   // already Safari order, server-side
  if (!windows.length) { main.append(el("div", "empty", "No open windows.")); return; }

  // With a note filter on, hide windows that have no tabs matching the filter.
  const vis = w => !noteFilterActive() || visibleKeys(w.tab_keys).length > 0;
  const ready = windows.filter(w => prog(w.tab_keys).ready && vis(w));
  const rest  = windows.filter(w => !prog(w.tab_keys).ready && vis(w));

  if (noteFilterActive() && !ready.length && !rest.length) {
    main.append(el("div", "empty", noteFilterEmptyMsg())); return;
  }

  if (ready.length) {
    const shelf = el("div", "ready-shelf");
    const head = el("div", "ready-shelf-head");
    head.append(el("span", "rs-n", String(ready.length)));
    head.append(el("span", null,
      `of ${windows.length} window${windows.length !== 1 ? "s" : ""} ready to close — every tab settled.`));
    shelf.append(head);
    ready.forEach(w => shelf.append(windowCard(w)));
    main.append(shelf);
  } else if (!noteFilterActive()) {
    const b = el("div", "ready-banner");
    b.append(el("span", null,
      "No windows fully settled yet. Settle every tab in a window to make it closeable — the bars show how close each one is."));
    main.append(b);
  }

  rest.forEach(w => main.append(windowCard(w)));
}

function windowCard(w) {
  const id = "win:" + w.window_id;
  const box = el("div", "cluster"); if (sectionCollapsed(id)) box.classList.add("collapsed");
  const settledNow = prog(w.tab_keys).ready;
  const head = el("div", "win-head" + (settledNow ? " safe" : "")); head.dataset.winid = w.window_id;
  const chev = el("span", "chev", "▾"); chev.onclick = () => toggleSection(id, box); head.append(chev);
  const h2 = el("h2", null, `Window ${w.window_index ?? "?"}`); h2.onclick = () => toggleSection(id, box); head.append(h2);
  head.append(el("span", "state", settledNow ? WIN_SAFE : WIN_UNSAFE));
  head.append(el("span", "spacer"));
  head.append(makeMeter(w.tab_keys));
  const btn = el("button", "btn danger", "Close window…"); btn.onclick = () => closeWindow(w); head.append(btn);
  box.append(head);
  const body = el("div", "cluster-body");
  visibleKeys(w.tab_keys).forEach(k => { const t = tabByKey(k); if (t) body.append(tabCard(t, { window: true })); });
  box.append(body);
  return box;
}

function paintVerdicts(card, t) {
  card.querySelectorAll(".verdict").forEach(b => {
    const v = b.dataset.verdict;
    b.classList.toggle("on", t.verdict === v);
  });
  // date field lives right after the verdicts row
  let holder = card.querySelector(".datewrap");
  if (t.verdict === "dated") {
    if (!holder) {
      holder = el("span", "datewrap");
      const d = el("input", "datefield"); d.type = "date"; d.value = t.verdict_date || "";
      d.onchange = () => setVerdict(t, "dated", d.value);
      holder.append(d);
      card.querySelector(".verdicts").after(holder);
      d.focus();
    }
  } else if (holder) holder.remove();

  // "Let go" earns a kill switch: a ✕ to close the real tab now. Only when we
  // have a URL to match on (a napped tab can't be closed by itself). Managed
  // here so it appears/disappears the instant the verdict flips.
  let x = card.querySelector(".letgo-close");
  if (t.verdict === "let go" && t.url) {
    if (!x) (card.querySelector(".controls") || card).append(mkLetGoClose(t));
  } else if (x) x.remove();
}

function mkLetGoClose(t) {
  const x = el("button", "letgo-close", "✕ close now");
  x.title = "You let this go — close the real Safari tab";
  x.onclick = () => confirmCloseTab(t);
  return x;
}

async function confirmCloseTab(t) {
  if (!t.url) { toast("Can't close an asleep tab by itself — close its window instead"); return; }
  if (!confirm(`Close this tab now?\n\n${t.title || t.url}\n\nThis closes the real Safari tab. Your notes and done log stay.`)) return;
  const res = await api("/api/close", { type: "tab", url: t.url, confirm: true });
  if (res.ok) { playCloseSound(); toast("Tab closed"); load(); }
  else toast(res.detail || res.error || "Close failed");
}

function tabCard(t, ctx) {
  const compact = DENSITY === "compact";
  const card = el("div", "tab" + (compact ? " compact" : "")); card.dataset.key = t.key;

  const badge = el("span", "wbadge", "W" + (t.window_index ?? "?"));
  const titleBtn = el("button", "title-btn", t.title || "(untitled)");
  titleBtn.title = t.url ? "Jump to this tab in Safari\n" + t.url : "Jump to this tab in Safari";
  titleBtn.onclick = () => focusTab(t);

  const verdicts = el("div", "verdicts");
  VERDICTS.forEach(([val, label, tip]) => {
    const on = t.verdict === val;
    const b = el("button", "verdict" + (on ? " on" : "") + (val === "let go" ? " letgo" : "") + (val === "done" ? " done" : ""), label);
    b.dataset.verdict = val; b.title = tip;
    b.onclick = () => setVerdict(t, on ? "" : val);
    verdicts.append(b);
  });

  if (compact) {
    card.append(badge);
    if (t.is_current) card.append(mkCurDot());
    card.append(titleBtn);
    card.append(mkJumpArrow(t));
    if (t.url_missing) card.append(mkAsleep());
    card.append(verdicts);
    const noteToggle = el("button", "note-toggle" + (t.note && t.note.trim() ? " has" : ""), "✎");
    noteToggle.title = "Add a why-note";
    noteToggle.onclick = () => {
      let cn = card.querySelector(".compact-note");
      if (cn) {
        const ta = cn.querySelector("textarea");
        if (ta && ta._flushNote) ta._flushNote();   // don't drop the last keystrokes
        cn.remove(); return;
      }
      cn = el("div", "compact-note"); cn.append(makeNoteArea(t, noteToggle));
      card.append(cn); cn.querySelector("textarea").focus();
    };
    card.append(noteToggle);
    if (ctx.seed && ctx.seed.kind === "seed") card.append(mkSplit(ctx, t));
    paintVerdicts(card, t);   // renders the date field / let-go ✕ for this state
    return card;
  }

  const l1 = el("div", "line1");
  l1.append(badge);
  if (t.is_current) { l1.append(mkCurDot()); l1.append(el("span", "curlabel", "current")); }
  l1.append(titleBtn);
  l1.append(mkJumpArrow(t));
  if (t.url_missing) l1.append(mkAsleep());
  l1.append(el("span", "cat", t.category));
  card.append(l1);
  if (t.url) { const u = el("div", "url"); u.textContent = t.url; card.append(u); }
  card.append(makeNoteArea(t));
  const controls = el("div", "controls");
  controls.append(verdicts);
  if (ctx.seed && ctx.seed.kind === "seed") controls.append(mkSplit(ctx, t));
  card.append(controls);
  paintVerdicts(card, t);   // renders the date field / let-go ✕ for this state
  return card;
}

function mkCurDot() { const d = el("span", "curdot"); d.title = "The active tab in its window — what you'd see if you switched to it"; return d; }

function mkJumpArrow(t) {
  const a = el("span", "jump-arrow", "↗");
  a.title = "Jump to this tab in Safari";
  a.onclick = () => focusTab(t);
  return a;
}

// A Safari-suspended tab: title survives, URL doesn't. "asleep" is self-evident
// where the old "napped" needed founder-brain.
function mkAsleep() {
  const s = el("span", "napped", "asleep");
  s.title = "Safari hasn't loaded this tab since restart — its address comes back when you visit it";
  return s;
}

function mkSplit(ctx, t) {
  const sp = el("button", "split", "not this topic");
  sp.title = "This tab doesn't belong in this topic — move it out (remembered, undoable)";
  sp.onclick = () => splitTab(ctx.seed, t);
  return sp;
}

function makeNoteArea(t, noteToggle) {
  const ta = el("textarea");
  ta.placeholder = "why is this open? (the note is the point)";
  ta.value = t.note || "";
  if (t.note && t.note.trim()) ta.classList.add("noted");
  let h, pending = false;
  // Debounced save; `keepalive` lets a save survive the page unloading.
  const save = (keepalive) => {
    if (!pending) return;
    clearTimeout(h); pending = false;
    fetch("/api/note", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: t.url, title: t.title, note: ta.value }),
      keepalive: !!keepalive,
    });
  };
  ta.addEventListener("input", () => {
    t.note = ta.value; ta.classList.toggle("noted", !!ta.value.trim());
    if (noteToggle) noteToggle.classList.toggle("has", !!ta.value.trim());
    clearTimeout(h); pending = true;
    h = setTimeout(save, 500);
    refreshFirstWin();   // step 1 checks off the moment a note has content
  });
  // Flush the debounce on any exit path: losing focus, and (via _flushNote)
  // right before a caller removes the node. Without this the last keystrokes
  // typed inside the 500ms window are lost.
  ta.addEventListener("blur", () => save(false));
  ta._flushNote = () => save(true);
  return ta;
}

async function focusTab(t) {
  if (t.window_id == null || t.tab_index == null) { toast("Can't locate that tab"); return; }
  toast("Jumping to Safari…");
  const res = await api("/api/focus", { window_id: t.window_id, tab_index: t.tab_index, url: t.url, title: t.title });
  if (res && res.error) { toast(res.detail || res.error); return; }
  if (res && res.result && res.result.focused === false)
    toast("That window seems to have closed — hit Refresh");
}

async function setVerdict(t, verdict, date) {
  // Capture window readiness BEFORE the change so we can spot the flip to ready.
  const w = (STATE && STATE.windows || []).find(w => w.tab_keys.includes(t.key));
  const wasReady = w ? prog(w.tab_keys).ready : false;

  t.verdict = verdict; t.verdict_date = date || "";
  const card = document.querySelector(`.tab[data-key="${cssEsc(t.key)}"]`);
  if (card) paintVerdicts(card, t);          // surgical, snappy — no full re-render
  // Live-update the section's progress meter, but DON'T reorder — cards
  // jumping mid-triage is worse than a stale order until the next refresh.
  if (VIEW === "windows") updateWindowSafe(t);
  else if (VIEW === "topics") updateClusterMeter(t);
  refreshQueueCounts();                       // do/dated/read may shift a queue count
  refreshFirstWin();                          // steps 2 (verdict) & 3 (green window)
  const res = await api("/api/verdict", { url: t.url, title: t.title, verdict, date: date || "" });
  if (res && res.error) { toast(res.error); return; }

  // F4: settling a tab in Topics/To dos can quietly flip a whole window to
  // closeable — closeability lives in Windows view, so bridge to it. When both
  // could fire, the window-ready toast wins (it implies the archive succeeded).
  const nowReady = w ? prog(w.tab_keys).ready : false;
  if (w && !wasReady && nowReady && VIEW !== "windows") {
    toastAction(`Window ${w.window_index} is now safe to close`, "Show it →", () => jumpToWindow(w.window_id));
  } else if (verdict === "done") {
    toast("Archived to your done log");
  }
}

// Switch to Windows view and scroll the named window into view, expanded.
function jumpToWindow(window_id) {
  VIEW = "windows";
  COLLAPSED.delete("win:" + window_id); saveCollapsed();
  render();   // re-renders the sidebar highlight + the Windows list
  const head = document.querySelector(`.win-head[data-winid="${cssEsc(String(window_id))}"]`);
  if (head) head.scrollIntoView({ behavior: "smooth", block: "center" });
}

function updateWindowSafe(t) {
  const w = STATE.windows.find(w => w.tab_keys.includes(t.key));
  if (!w) return;
  const head = document.querySelector(`.win-head[data-winid="${cssEsc(String(w.window_id))}"]`);
  if (!head) return;
  const p = prog(w.tab_keys);
  head.classList.toggle("safe", p.ready);
  head.querySelector(".state").textContent = p.ready ? WIN_SAFE : WIN_UNSAFE;
  repaintMeter(head, w.tab_keys);
}

function updateClusterMeter(t) {
  const c = STATE.clusters.find(c => c.tab_keys.includes(t.key));
  if (!c) return;
  repaintMeter(document.querySelector(`.cluster-head[data-cluster="${cssEsc(c.id)}"]`), c.tab_keys);
}

function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/"/g, '\\"'); }

async function splitTab(seed, t) {
  const gram = seed.id.replace(/^seed:/, "");
  await api("/api/split", { seed: gram, key: t.key });
  await load();                       // re-cluster so the tab lands in its new home
  const dest = destinationOf(t.key);  // ...then tell the user WHERE it went
  toastAction(`Moved to ${dest}`, "Undo", () => unsplitTab(gram, t.key));
}

async function unsplitTab(gram, key) {
  await api("/api/unsplit", { seed: gram, key });
  await load();
  toast("Back in the topic");
}

// Where a key lives now, for the "Moved to X" toast after a split.
function destinationOf(key) {
  const c = (STATE.clusters || []).find(c => c.tab_keys.includes(key));
  if (c) return c.label;
  if ((STATE.unclustered || []).includes(key)) return "Everything else";
  return "elsewhere";
}

async function closeWindow(w) {
  const n = w.tab_keys.length;
  if (!confirm(`Close Window ${w.window_index}? It has ${n} tab${n>1?"s":""}. This closes the real Safari window. Your notes and done log stay.`)) return;
  const res = await api("/api/close", { type: "window", window_id: w.window_id, confirm: true });
  if (res.ok) { playCloseSound(); toast("Window closed"); load(); } else toast(res.detail || res.error || "Close failed");
}

async function closeDupes(d) {
  const n = d.count - 1;
  if (!confirm(`Close ${n} duplicate tab${n>1?"s":""} of this URL, keeping one?\n\n${d.url}`)) return;
  const res = await api("/api/close", { type: "dupes", url: d.url, confirm: true });
  if (res.ok) { playCloseSound(); toast(`Closed ${res.result.count} extra${res.result.count!==1?"s":""}`); load(); }
  else toast(res.detail || res.error || "Close failed");
}

// -- Set-aside views: Duplicates / Localhost / Homepages / Searches / Media.
// These are open anyway and carry their own intent, so they sit out of topic
// triage entirely — no note needed, nothing to settle.
function asideHeader(title, sub) {
  const head = el("div", "viewhead");
  head.append(el("h2", null, title));
  head.append(el("span", "sub", sub));
  return head;
}

function renderDuplicates(main) {
  const dups = STATE.groups.duplicates;
  main.append(asideHeader("Duplicates", "same URL open more than once — closing keeps the first one"));
  if (!dups.length) { main.append(el("div", "empty", "No duplicate tabs.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  dups.forEach(d => {
    const row = el("div", "dup-row");
    row.append(el("span", "u", d.title || d.url));
    row.append(el("span", "n", `×${d.count}`));
    const btn = el("button", "btn danger", `Close ${d.count - 1} extra${d.count - 1 > 1 ? "s" : ""}`);
    btn.onclick = () => closeDupes(d);
    row.append(btn); b.append(row);
  });
  card.append(b); main.append(card);
}

function renderLocalhost(main) {
  const list = STATE.groups.localhost;
  main.append(asideHeader("Localhost", "your dev servers"));
  if (!list.length) { main.append(el("div", "empty", "No localhost tabs open.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  list.forEach(lt => {
    const t = tabByKey(lt.key); if (!t) return;
    const row = el("div", "dup-row");
    row.append(el("span", "n mono", `:${lt.port}`));
    const btn = el("button", "title-btn", t.title || t.url); btn.onclick = () => focusTab(t);
    row.append(btn); b.append(row);
  });
  card.append(b); main.append(card);
}

function renderHomepages(main) {
  const list = STATE.groups.homepages;
  main.append(asideHeader("Homepages", "always open anyway"));
  if (!list.length) { main.append(el("div", "empty", "No homepage tabs open.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  list.forEach(k => {
    const t = tabByKey(k); if (!t) return;
    const row = el("div", "dup-row");
    row.append(el("span", "n", t.homepage_label));
    const btn = el("button", "title-btn", t.title || t.url); btn.onclick = () => focusTab(t);
    row.append(btn); b.append(row);
  });
  card.append(b); main.append(card);
}

function renderSearches(main) {
  const list = STATE.groups.searches || [];
  main.append(asideHeader("Searches", "the query you typed is the intent — no note needed"));
  if (!list.length) { main.append(el("div", "empty", "No search tabs open.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  list.forEach(k => {
    const t = tabByKey(k); if (!t) return;
    const row = el("div", "dup-row");
    row.append(el("span", "n", "“" + (t.search_query || "?") + "”"));
    const btn = el("button", "title-btn", t.title || t.url); btn.onclick = () => focusTab(t);
    row.append(btn); b.append(row);
  });
  card.append(b); main.append(card);
}

function renderMedia(main) {
  const list = STATE.groups.media || [];
  main.append(asideHeader("Media", "videos and watch pages, set aside from topics"));
  if (!list.length) { main.append(el("div", "empty", "No media tabs open.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  list.forEach(k => {
    const t = tabByKey(k); if (!t) return;
    const row = el("div", "dup-row");
    row.append(el("span", "n", t.media_label));
    const btn = el("button", "title-btn", t.title || t.url); btn.onclick = () => focusTab(t);
    row.append(btn); b.append(row);
  });
  card.append(b); main.append(card);
}

// "By category" — a second lens on the same triageable tabs (everything that
// isn't set aside), grouped under the honest category each tab already carries
// instead of by topic cluster. Reuses the collapsible section + tab card.
const CATEGORY_ORDER = ["Dev", "Shopping", "Entertainment", "Reading",
                        "Events", "Job Stuff", "Social", "Uncategorized"];
function renderByCategory(main) {
  const keys = [];
  STATE.clusters.forEach(c => keys.push(...c.tab_keys));
  keys.push(...STATE.unclustered);
  const byCat = new Map();
  visibleKeys(keys).forEach(k => {
    const t = tabByKey(k); if (!t) return;
    const cat = t.category || "Uncategorized";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat).push(t);
  });
  if (!byCat.size) {
    main.append(el("div", "empty", noteFilterActive()
      ? "No tabs match this filter."
      : "No tabs to group."));
    return;
  }
  const cats = [...byCat.keys()].sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  cats.forEach(cat => {
    const tabs = byCat.get(cat);
    const id = "cat:" + cat;
    const box = el("div", "cluster"); if (sectionCollapsed(id)) box.classList.add("collapsed");
    const head = el("div", "cluster-head");
    head.append(el("span", "chev", "▾"));
    head.append(el("h2", null, cat));
    head.append(el("span", "kind", "category"));
    head.append(makeMeter(tabs.map(t => t.key)));
    head.append(el("span", "n", `${tabs.length} tab${tabs.length !== 1 ? "s" : ""}`));
    head.onclick = () => toggleSection(id, box);
    box.append(head);
    const body = el("div", "cluster-body");
    tabs.forEach(t => body.append(tabCard(t, {})));
    box.append(body); main.append(box);
  });
}

// -- Queue views (act mode): each verdict has one home. To-dos = undated
// actions, Reading = the read-later pile, Calendar = anything with a date.
function localISO(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
       + "-" + String(d.getDate()).padStart(2, "0");
}
function todayISO() { return localISO(new Date()); }

function doTabs()      { return STATE ? Object.values(STATE.tabs).filter(t => t.verdict === "do")    : []; }
function readingTabs() { return STATE ? Object.values(STATE.tabs).filter(t => t.verdict === "read")  : []; }
function datedTabs()   { return STATE ? Object.values(STATE.tabs).filter(t => t.verdict === "dated") : []; }

// After a verdict flips, a queue's count in the sidebar can change — the cheapest
// correct refresh is to repaint the sidebar (also preserves the active highlight).
function refreshQueueCounts() { renderSidebar(); }

function clusterLabelOf(key) {
  const c = (STATE.clusters || []).find(c => c.tab_keys.includes(key));
  return c ? c.label : null;
}

// Group a bucket's tabs by their topic cluster — clusters ARE projects in act
// mode. Keep STATE.clusters order; ungrouped tabs fall to the end.
function groupByCluster(list) {
  const UNGROUPED = Symbol("ungrouped");
  const byLabel = new Map();
  list.forEach(t => {
    const k = clusterLabelOf(t.key) || UNGROUPED;
    if (!byLabel.has(k)) byLabel.set(k, []);
    byLabel.get(k).push(t);
  });
  const groups = [];
  (STATE.clusters || []).forEach(c => {
    if (byLabel.has(c.label)) { groups.push({ label: c.label, tabs: byLabel.get(c.label) }); byLabel.delete(c.label); }
  });
  byLabel.forEach((tabs, k) => groups.push({ label: k === UNGROUPED ? null : k, tabs }));
  return groups;
}

function fmtDate(iso) {
  const p = (iso || "").split("-");
  if (p.length !== 3) return iso;
  return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// To-dos view — undated "to-do" actions, grouped by topic (clusters are the
// projects). Dated actions live on the Calendar; read-laters in Reading.
function renderTodos(main) {
  const tabs = doTabs();
  if (!tabs.length) {
    main.append(el("div", "empty",
      "No to-dos yet. Give a tab the “To-do” verdict in Topics and it lands here to knock out."));
    return;
  }
  main.append(makeTodoBucket("todos", "To-dos", "actions to take — check one off when it's done", tabs));
}

// Reading view — the read-later pile.
function renderReading(main) {
  const tabs = readingTabs();
  if (!tabs.length) {
    main.append(el("div", "empty",
      "Your reading pile is empty. Give a tab the “Read” verdict and it collects here for when you have a minute."));
    return;
  }
  main.append(makeTodoBucket("reading", "Reading pile", "read it when you get a minute", tabs));
}

// Calendar view — dated tabs laid out on a month grid. State: which month is
// shown (null = current) and which day is selected (null = whole month).
let CAL_CURSOR = null;   // { y, m } of the displayed month
let CAL_SEL = null;      // selected ISO day, or null for the whole month
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function calMonth() {
  if (CAL_CURSOR) return CAL_CURSOR;
  const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() };
}
function calStep(delta) {
  const c = calMonth(); let y = c.y, m = c.m + delta;
  if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
  CAL_CURSOR = { y, m }; CAL_SEL = null; render();
}
function calToday() { CAL_CURSOR = null; CAL_SEL = todayISO(); render(); }

function renderCalendar(main) {
  const dated = datedTabs();
  const undated = dated.filter(t => !(t.verdict_date || "").trim());
  const byDay = new Map();
  dated.forEach(t => {
    const d = (t.verdict_date || "").trim(); if (!d) return;
    if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(t);
  });

  const { y, m } = calMonth();
  const today = todayISO();
  const wrap = el("div", "cal");

  // Header: ‹ Month Year › ............ Today
  const head = el("div", "cal-head");
  const nav = el("div", "cal-nav");
  const prev = el("button", null, "‹"); prev.title = "Previous month"; prev.onclick = () => calStep(-1);
  const next = el("button", null, "›"); next.title = "Next month"; next.onclick = () => calStep(1);
  nav.append(prev, next);
  head.append(nav);
  head.append(el("h2", null, `${MONTH_NAMES[m]} ${y}`));
  const todayBtn = el("button", "cal-today", "Today"); todayBtn.onclick = calToday;
  head.append(todayBtn);
  wrap.append(head);

  // Month grid.
  const grid = el("div", "cal-grid");
  DOW.forEach(d => grid.append(el("div", "cal-dow", d)));
  const startPad = new Date(y, m, 1).getDay();          // 0 = Sunday
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  for (let i = 0; i < startPad; i++) grid.append(el("div", "cal-cell blank"));
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = localISO(new Date(y, m, day));
    const items = byDay.get(iso) || [];
    const cls = "cal-cell"
      + (iso === today ? " today" : "")
      + (items.length ? " has" : "")
      + (items.length && iso < today ? " overdue" : "")
      + (iso === CAL_SEL ? " sel" : "");
    const cell = el("div", cls);
    cell.append(el("span", "cal-daynum", String(day)));
    if (items.length) {
      cell.append(el("span", "cal-dot"));
      cell.append(el("span", "cal-count", String(items.length)));
      cell.title = `${items.length} tab${items.length !== 1 ? "s" : ""} scheduled`;
      cell.onclick = () => { CAL_SEL = (CAL_SEL === iso ? null : iso); render(); };
    }
    grid.append(cell);
  }
  wrap.append(grid);

  // List below: the selected day, or all of this month's scheduled tabs.
  const monthPrefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const list = el("div", "cal-list");
  if (CAL_SEL) {
    list.append(el("div", "cal-list-head", fmtFullDate(CAL_SEL)));
    (byDay.get(CAL_SEL) || []).forEach(t => list.append(todoRow(t)));
  } else {
    const monthDays = [...byDay.keys()].filter(k => k.startsWith(monthPrefix)).sort();
    if (monthDays.length) {
      list.append(el("div", "cal-list-head", `${MONTH_NAMES[m]} — everything scheduled`));
      monthDays.forEach(d => byDay.get(d).forEach(t => list.append(todoRow(t))));
    } else {
      list.append(el("div", "empty",
        "Nothing scheduled this month. Use ‹ › to look around, or give a tab the “Date” verdict."));
    }
  }
  wrap.append(list);

  // Dated but no date picked yet — they can't land on the grid until dated.
  if (undated.length) {
    const box = el("div", "cal-undated");
    box.append(el("div", "cal-list-head", "Needs a date"));
    undated.forEach(t => box.append(todoRow(t)));
    wrap.append(box);
  }

  main.append(wrap);
}

function fmtFullDate(iso) {
  const p = (iso || "").split("-"); if (p.length !== 3) return iso;
  return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

function makeTodoBucket(id, label, sub, list) {
  const box = el("div", "cluster todo-bucket" + (id === "overdue" ? " overdue" : ""));
  const head = el("div", "cluster-head");
  head.append(el("h2", null, label));
  head.append(el("span", "bsub", sub));
  head.append(el("span", "n", `${list.length} ${list.length === 1 ? "tab" : "tabs"}`));
  box.append(head);
  const body = el("div", "cluster-body");
  groupByCluster(list).forEach(g => {
    if (g.label) body.append(el("div", "todo-group-label", g.label));
    g.tabs.forEach(t => body.append(todoRow(t)));
  });
  box.append(body);
  return box;
}

function todoRow(t) {
  const row = el("div", "todo-row"); row.dataset.key = t.key;
  const check = el("button", "todo-check", "✓");
  check.title = "Check off — archive to your done log";
  check.onclick = () => checkOffTodo(t);
  row.append(check);

  const mid = el("div", "todo-mid");
  const hasNote = !!(t.note && t.note.trim());
  const task = el("div", "todo-task" + (hasNote ? "" : " untitled"), hasNote ? t.note.trim() : (t.title || "(untitled)"));
  mid.append(task);
  // The title is the reference (small); if it's already the task text, skip it.
  if (hasNote && (t.title || t.url)) {
    const ref = el("button", "todo-ref", t.title || t.url);
    ref.title = "Jump to this tab in Safari";
    ref.onclick = () => focusTab(t);
    mid.append(ref);
  } else {
    // no note: make the task text itself the jump target
    task.style.cursor = "pointer";
    task.title = "Jump to this tab in Safari";
    task.onclick = () => focusTab(t);
  }
  row.append(mid);

  if (t.verdict === "dated" && (t.verdict_date || "").trim()) {
    const overdue = t.verdict_date.trim() < todayISO();
    row.append(el("span", "todo-date" + (overdue ? " overdue" : ""), fmtDate(t.verdict_date)));
  }
  return row;
}

async function checkOffTodo(t) {
  const res = await api("/api/verdict", { url: t.url, title: t.title, verdict: "done", date: "" });
  if (res && res.error) { toast(res.error); return; }
  t.verdict = "done"; t.verdict_date = "";
  await load();                          // it leaves the to-do list; re-read + re-render
  if (t.url) toastAction("Checked off — archived", "Close its tab too?", () => closeTabNow(t));
  else toast("Checked off — archived to your done log");
}

async function closeTabNow(t) {
  if (!t.url) { toast("Can't close an asleep tab by itself — close its window instead"); return; }
  const res = await api("/api/close", { type: "tab", url: t.url, confirm: true });
  if (res.ok) { playCloseSound(); toast("Tab closed"); load(); }
  else toast(res.detail || res.error || "Close failed");
}

async function renderDone(main) {
  main.innerHTML = '<div class="empty">Loading&hellip;</div>';
  const data = await api("/api/done-log");
  main.innerHTML = "";
  // Header echoes the sidebar label ("Archive"); the brand line rides along as
  // the subtitle, same shape as the other queue views.
  const head = el("div", "cluster-head"); head.style.cursor = "default";
  head.append(el("h2", null, "Archive"));
  head.append(el("span", "bsub", "what you tied off"));
  main.append(head);
  if (!data.entries.length) { main.append(el("div", "empty", "Nothing in the done log yet. Mark a tab done to start the record.")); return; }
  const card = el("div", "panel"); const b = el("div", "body");
  data.entries.forEach(e => {
    const row = el("div", "log-entry");
    row.append(el("div", "lt", e.title || e.url || "(untitled)"));
    row.append(el("div", "lm", (e.note ? e.note + "  ·  " : "") + (e.done_at || "")));
    b.append(row);
  });
  card.append(b); main.append(card);
}

function currentSectionIds() {
  if (!STATE) return [];
  if (VIEW === "topics") {
    const ids = STATE.clusters.map(c => c.id);
    if (STATE.unclustered.length) ids.push("unclustered");
    return ids;
  }
  if (VIEW === "windows") return STATE.windows.map(w => "win:" + w.window_id);
  return [];
}
// F15: "Collapse all" is a quiet right-aligned text link above the list (only
// in views with collapsible sections), no longer header chrome.
function makeCollapseLink() {
  const row = el("div", "listtools");
  if (VIEW === "topics" || VIEW === "windows") {
    const btn = el("button", "linkbtn", "Collapse all"); btn.id = "collapse-all";
    btn.onclick = toggleCollapseAll;
    row.append(btn);
  }
  return row;
}

function toggleCollapseAll() {
  const ids = currentSectionIds();
  const allCollapsed = ids.length && ids.every(id => COLLAPSED.has(id));
  if (allCollapsed) ids.forEach(id => COLLAPSED.delete(id));
  else ids.forEach(id => COLLAPSED.add(id));
  saveCollapsed(); render();
}

function syncCollapseAllLabel() {
  const link = $("#collapse-all"); if (!link) return;
  const ids = currentSectionIds();
  const allCollapsed = ids.length && ids.every(id => COLLAPSED.has(id));
  link.textContent = allCollapsed ? "Expand all" : "Collapse all";
}

// (View switching lives on each sidebar item's onclick, wired in renderSidebar.)
// Reflect the active choice in a segmented control (the ".on" pill).
function syncSeg(sel, attr, val) {
  document.querySelectorAll(`${sel} button`).forEach(x => x.classList.toggle("on", x.dataset[attr] === val));
}

$("#density").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-density]"); if (!b) return;
  DENSITY = b.dataset.density; localStorage.setItem("le_density", DENSITY);
  syncSeg("#density", "density", DENSITY);
  render();
});
$("#theme").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-theme]"); if (!b) return;
  THEME = b.dataset.theme; localStorage.setItem("le_theme", THEME);
  document.documentElement.dataset.theme = THEME;   // flips every --var live, no re-render needed
  syncSeg("#theme", "theme", THEME);
});
$("#notefilter").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-note]"); if (!b) return;
  NOTE_FILTER = b.dataset.note; localStorage.setItem("le_notefilter", NOTE_FILTER);
  syncSeg("#notefilter", "note", NOTE_FILTER);
  render();
});
$("#refresh").onclick = load;

// Closing/hiding the page flushes any note still inside its 500ms debounce.
window.addEventListener("pagehide", () => {
  document.querySelectorAll(".tab textarea").forEach(ta => ta._flushNote && ta._flushNote());
});

syncSeg("#density", "density", DENSITY);
syncSeg("#theme", "theme", THEME);
syncSeg("#notefilter", "note", NOTE_FILTER);
renderSidebar();   // paint the source list + spool picker before the first extract lands
load();

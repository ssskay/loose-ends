# 📦 Batch report — July 11, 2026

Autonomous run implementing three queued increments on top of `330a0dd`:
the F11/F12 design-audit addendum, the F13–F15 stranger audit, and the
Mac-native + yarn-spool polish. One HTML file, zero deps, no build step; the
machine still never closes anything in Safari without a user-clicked confirm.

**Setup:** backed up the DB to `loose-ends.db.backup-pre-batch` (git-ignored),
confirmed a green baseline, and verified `python3 serve.py` boots clean (HTTP
200, no errors) before and after every batch. Safari was never touched during
testing — a mock extractor (`store.connect` + `serve.extract_tabs` monkey-
patched onto a throwaway temp DB) fed fixtures for both the unit tests and the
live browser walkthroughs.

**Test count: 31 → 38 → 52 → 60.** All green at every boundary.

| Boundary | Tests | New coverage |
|----------|-------|--------------|
| Baseline | 31 | (existing) |
| After Batch 1 | 38 | `test_payload.py` — mocked-extractor `build_payload`: `safe_to_close`, Safari-order windows, splits list, ambient grouping |
| After Batch 2 | 52 | `test_ui_copy.py` — renamed/removed-string guards (also back-covers F11/F12 copy) |
| After Batch 3 | 60 | `test_ui_copy.py` — theme/sidebar/mac-native invariants |

Commits: `bd9d393` (Batch 1), `19b6c37` (Batch 2), `426d094` (Batch 3).

---

## Batch 1 — F11 / F12 (design-audit addendum) · `bd9d393`

**Shipped**

- **F11 — killed the sort toggle.** Removed the "Safari order / Closeable
  first" segmented control and every `SORT` / `le_sort` / `readyCompare`
  reorder path. Windows always render in Safari order. Any fully-settled
  window floats up into a pinned green **Ready to close** shelf at the top of
  the Windows view; the old ready-banner is merged in as the shelf's header
  ("N of M windows ready to close — every tab settled."). When nothing is
  ready, a muted informational banner shows instead. Per-window rendering was
  refactored into a reusable `windowCard()`.
- **F12 — demoted remembered splits to a footnote.** Removed the top panel.
  Splits now surface as a quiet, right-collapsible one-line link at the
  **bottom** of Topics — "N tabs pulled out of topics — review" — expanding
  inline to per-row `title · was in [topic] · Put back`. The word "split" no
  longer appears in any user-visible string (it remains a code term).

**Judgment calls**

- The shelf re-sorts on a full render (view switch / Refresh / verdict that
  archives), **not** mid-triage. This is deliberate and consistent with the
  codebase's existing rule ("cards jumping mid-triage is worse than a stale
  order") — `updateWindowSafe()` still recolors a window green in place the
  instant its last tab settles; it simply doesn't leap into the shelf until the
  next render. "Wins float up automatically" is honored on render, not on every
  keystroke.
- The Duplicates / Localhost / Homepages panels still rendered at the top of
  Windows/Topics after Batch 1. That was intentional — Batch 3's sidebar is
  where they were slated to move, so I didn't build throwaway intermediate
  chrome.

---

## Batch 2 — F13 / F14 / F15 + hover ↗ (stranger audit) · `19b6c37`

**Shipped**

- **F14 renames** (metaphor that teaches stays; coined founder-words leave the
  UI): `Dated` chip → **Date** (value stays `dated`); `napped` → **asleep**
  with a plain tooltip ("Safari hasn't loaded this tab since restart — its
  address comes back when you visit it"); "ambient — not really intents" →
  **always open anyway**; `Unclustered` → **Everything else**; the Done-log
  view tab → **Done**; the To-dos empty state follows suit. Grepped the whole
  file for each old term. A faint **↗** now appears after a tab title on hover
  (the title-click jumps to Safari — surprising for web-natives, so the
  affordance is surfaced); implemented as a sibling glyph so the title's
  ellipsis can't clip it.
- **F13 guided first win.** The passive intro line is replaced by a live
  3-step checklist card that checks itself off on the **real** action — a note
  gaining content (step 1), any verdict (step 2), any window turning green
  (step 3). It leads with a zero-risk quick-win line when one exists
  ("Start easy: you have N duplicate tabs — closing extras keeps one and risks
  nothing"), celebrates once all three land, and self-dismisses **forever**
  via `localStorage.le_firstwin_done`. Dismissible anytime via ×.
- **F15 header diet.** Header reduced to views + density + Refresh; "Collapse
  all" moved out of header chrome into a right-aligned text link above the
  list. (Superseded hours later by Batch 3's sidebar — see below.)

**Judgment calls**

- **"Empty windows" for the quick-win opener** is defined narrowly: a window
  whose only tab has no URL and a blank/new-tab/start-page/favorites title.
  Duplicates take priority (they're the surer freebie). Documented rather than
  guessed at a broader definition.
- **Step 1 checks off on note *content* (on input), not on the debounced
  save.** This is strictly snappier and the note is still persisted by the
  existing 500ms debounce / blur / pagehide flush — no correctness cost.
- **Manual dismiss (×) also persists `le_firstwin_done`.** "Dismissible
  anytime" reads as "make it go away and stay away," so a dismiss is treated
  like a completion for persistence purposes — it won't nag on the next load.
- The F14 line "intro copy names the chips" is satisfied by checklist **step
  2**, which literally names "Do, Read, Date, Done, or Let go." The old intro
  sentence was removed entirely, so there was no separate string left to edit.

---

## Batch 3 — Mac-native polish + yarn spools · `426d094`

**Shipped**

- **Theme plumbing.** `--yarn`/`--yarn-soft` → `--accent`/`--accent-soft`
  (soft derived via `color-mix`, so it never needs per-spool tuning). Neutral
  Apple base — light `#f5f5f7` page / `#fff` cards, dark `#1d1d1f` / `#2a2a2d`.
  `color-scheme: light dark` + `accent-color: var(--accent)` so native controls
  (the date input, scrollbars) render correctly in dark mode and pick up the
  theme. The v0 terracotta-on-cream no longer reads as an Anthropic skin.
- **Yarn spools.** denim (default) / thread teal / violet / rose / terracotta,
  as `[data-spool]` blocks with light+dark values, applied **pre-first-paint**
  by an inline boot script (no flash), saved to `localStorage.le_spool`, picked
  from a row of spool dots in the sidebar footer. **Green (settled/safe) and
  amber (asleep/date urgency) are semantic — reserved, never themed, byte-for-
  byte identical across every spool.** Verified live: switching to violet
  re-tinted the brand/selection/badge instantly while the Ready-to-close shelf
  stayed green.
- **Sidebar source list — this SUPERSEDES the Batch-2 header diet.** A macOS
  left sidebar with a **Views** section (Topics / To dos + badge / Windows /
  Done) and an **Always open anyway** ambient section (Duplicates / Localhost /
  Homepages with counts). The top tab bar and the top ambient panels are gone;
  ambient groups became their own sidebar-selectable views. Selected row = soft
  accent tint, not a fill. Batch 1's Ready-to-close shelf lives inside the
  Windows view, unchanged.
- **The rest of Part 1:** translucent sticky toolbar (`backdrop-filter` blur +
  saturate); macOS segmented control (inset track, raised card pill when on —
  not accent-filled); 13px body type scale with 15px/600 section headers;
  theme-tinted `:focus-visible` rings on interactive elements;
  `prefers-reduced-motion` gating. No SF Symbols anywhere — Unicode glyphs only.

**Judgment calls**

- **Empty ambient sources are hidden**, not shown greyed at "0" — matches how
  macOS source lists reveal a source only when it has contents, and keeps the
  sidebar quiet.
- **Kept thread teal** at `#17836B` (the doc's own distance-from-green
  adjustment) rather than dropping it; in practice it reads clearly distinct
  from settled-green.
- **`prefers-reduced-motion` is a blunt `* { transition/animation: none }`.**
  Simplest correct implementation; it gates the meter/chevron/card transitions
  the doc calls out, and the close **sound** is audio (not motion) so it stays.
- **13px scale applied to the body with 15px section headers;** existing
  12–13px captions already sit inside that scale, so I didn't micro-tune every
  one and risk churn.

---

## Skipped / not done (and why)

- **F16 (the hallway test).** Explicitly labelled "Not code" in the stranger
  audit — it's a plan to watch three real window-hoarders use the tool. Nothing
  to implement; left for Sara to run.
- **F1–F10.** Prior work, already in the build at `330a0dd`. This run only
  touched them where the addendum/stranger audit revised them (e.g. F1's split
  button copy is now consistent with F12).
- **Deep mobile responsiveness.** This is a localhost Mac tool; I added a single
  720px breakpoint that stacks the sidebar on top rather than a full mobile
  redesign.

---

## Stranger walkthrough — first 5 minutes, reading every visible string out loud

1. **Sidebar top:** "✦ Loose Ends" + "why is it open, and how do I close it
   without losing the intent?" — the promise lands in one read. ✅
2. **Views list:** Topics / To dos (with a "1" badge) / Windows / Done — all
   predictable from the word alone; nothing needs a tooltip. ✅
3. **First-win card** greets me: "Start easy: you have 1 duplicate tab — closing
   extras keeps one and risks nothing," then three plain steps. A stranger knows
   exactly the safe first move. ✅
4. **A tab card:** "why is this open? (the note is the point)" placeholder, then
   **Do / Read / Date / Done / Let go** — verb-first, self-evident; the note is
   visibly the centerpiece. ✅
5. **"asleep"** on a suspended tab now explains itself on hover instead of the
   old hamster-brained "napped." ✅
6. **"not this topic"** describes the outcome, not the mechanism; "Everything
   else" says what the leftover pile is. ✅
7. **Windows view:** a green shelf — "1 of 3 windows ready to close — every tab
   settled" — and "safe to close — every tab is settled." Green reads as
   permission, exactly as intended. ✅
8. **"Always open anyway"** (Gmail, dev servers) is honest and un-precious; the
   ambient rows are counts I can ignore or click. ✅
9. **Minor flags I'd still watch in a real test:** the `DOMAIN` kind-tag and the
   `W1` window badge are the two most system-ish strings left; both are tiny,
   context-adjacent, and low-stakes, but they'd be the next rename candidates.
10. **"Yarn spool"** is playful voice, not a control a stranger must decode — the
    color dots make it self-explanatory, and it's the one place the yarn
    identity lives in chrome rather than in a label. Verdict: **it ships.** ✅

# 🔍 Loose Ends — design audit (July 11, 2026)

Audited: index.html (754), serve.py, clustering.py, store.py, closer.py, focuser.py, at commit `c8e0e13`.

**Overall: the build is solid.** Clean separation, confirmed-only closer, surgical re-renders instead of jumpy full repaints, splits remembered, napped-tab keying handled, permission screen is friendly. The findings below are UX clarity + one real copy bug + the missing to-do layer.

---

## Findings (priority order)

### F1 — "Split out" is the confusing thing (Sara: "pop out is confusing even to me")

Four compounding problems:

- **Label describes the mechanism, not the outcome.** "Split out"… from what? to where?
- **The tab silently vanishes.** After splitting, `load()` re-renders and the tab lands in some domain cluster or Unclustered — nothing tells you where it went.
- **No undo.** `store.add_split` exists; `remove_split` doesn't. A misclick is permanent with no UI to see or unmake remembered splits.
- **Inconsistent presence.** Only seed clusters get the button; domain clusters don't, so it appears/disappears without explanation.

**Fix:** rename to **"not this topic"**; toast the destination ("Moved to Unclustered — Undo"); add `remove_split` + undo in the toast; a small "remembered splits (N)" list (collapsible panel) to review/unmake them.

### F2 — Real copy bug: "or" vs "and" (settled rule)

The window banner says *"note **or** verdict every tab first"* but `isSettled()` / `settled()` require note **AND** verdict (unless done/let-go). Users will note a tab, see the meter not move, and distrust the meter.

**Fix — recommend relaxing the rule per verdict instead of fixing the copy:**

- `done`, `let go` → settled (as now)
- `read` → settled with verdict alone (a read-later needs no essay)
- `dated` → settled once the date is set (the date IS the note)
- `do` → still requires a note (an action without a what is a trap)

Then the copy becomes "settle every tab first" with the meter tooltip explaining per-verdict rules. One `settled()` definition should live server-side and be mirrored knowingly in JS (they already match — keep them matching with a comment pointing at each other).

### F3 — "Dated" goes nowhere (and this is the to-do feature Sara wants)

Choosing `dated` + a date currently does… nothing downstream. No view sorts by date, nothing resurfaces. But the whole thesis is "the date does the reminding, not the open window."

**Fix — add a 4th view: "To dos" (see feature section below).** This is the biggest win in the audit.

### F4 — No bridge from triage (Topics) to payoff (Windows)

You settle tabs in Topics view, but closeability lives in Windows view. When a verdict makes a window fully settled, nothing tells you.

**Fix:** in Topics view, when `setVerdict` flips a window to ready, toast: "Window 12 is now safe to close → " (click = switch to Windows view, scrolled to it).

### F5 — Compact-view ✎ can eat keystrokes

The ✎ toggle removes the textarea node on second click; the note save is a 500ms debounce with no flush. Type, immediately toggle closed (or close the browser tab) → last keystrokes lost.

**Fix:** flush the pending save on textarea `blur` and before `cn.remove()`.

### F6 — "Let go" has no payoff

`/api/close type:tab` exists and is unused by the UI. Marking a tab "let go" should offer the kill: a small ✕ appears on let-go tabs ("close this tab now"), confirm, swoosh.

### F7 — Header control overload (polish)

Seven controls in one row. "Given order" is dev-speak. Fold Comfortable/Compact + sort into one ⋯ menu; rename "Given order" → "Safari order".

### F8 — No first-run explainer (polish)

The loop (note → verdict → green window → close) is only learnable by osmosis. One dismissible line under the header on first run: *"Every tab is a loose end. Note why it's open, give it a verdict — when a whole window is settled it turns green and you can close it without losing anything."*

### F9 — Duplicates copy (polish)

"Keep one, close the rest" — say which: closer keeps the **first**. Copy: "keeps the first one".

### F10 — Unlabeled green dot (polish)

`curdot` = active tab, tooltip-only. Consider dropping it in comfortable view or labeling "current".

---

## ✅ The To-dos feature (Sara's ask: windows are open to remind her of to-dos)

The verdicts are already proto-to-dos. What's missing is the **act mode**. Three modes, one loop:

- **Topics** = triage mode (what is all this?)
- **To dos** = act mode (knock them out) ← new
- **Windows** = cleanup mode (close what's settled)

**To dos view spec:**

- Pulls every tab with verdict `do` or `dated` (+ optionally a "Reading shelf" section for `read`).
- Buckets, top to bottom: **Overdue** (dated < today) · **This week** · **Later** (dated beyond) · **Someday** (do, no date). Same urgency-bucket pattern as any good todo tool.
- **Clustered by topic within buckets** — the existing cluster labels ride along, so "SGDQ craft idea" shows as one group of 3 tabs, not 3 orphan rows. (This is the "plus clustering" integration: clusters ARE projects in act mode.)
- Each row: note (big, it's the task text) · title (small, it's the reference) · jump-to-tab · **check off** → done-log archive + toast offering "close its tab too?" (uses `/api/close type:tab`).
- Done log moves to the bottom of this view (keeps 3 view tabs + new one = still 4; or Done stays its own tab, fine either way).
- Count badge on the "To dos" view tab: number overdue+this-week — the gentle pressure that replaces 51 open windows.

---

## 🧩 The Safari-extension question

Short answer: **the localhost app is the right v0/v1 shape; a real Safari extension is a worthy v2 once the Apple Developer license lands — but Zara's exact shape cannot port.**

- Safari Web Extensions **can't reliably override the new-tab page** — `chrome_url_overrides.newtab` is unsupported/broken in Safari (service-worker load failures reported on Apple's own forums). Zara's "dashboard replaces your new tab" is a Chrome-only trick. A Safari extension version would be a toolbar-button full-page tab instead — which is exactly what the localhost app already is.
- What an extension WOULD buy: no python server, no Automation-permission dance, event-driven refresh (no polling), per-tab favicons, and App Store distribution to other Safari people.
- What it costs: Xcode wrapper app, $99/yr developer account, App Store review, and porting the AppleScript bridge to `browser.tabs.*`.
- **Recommendation:** keep shipping the app shape now; when the license arrives, the extension port becomes the first real project of the Chrome→Safari conversion thread (SPEC "Related thread"), with the advantage that the UI/store/clustering are already written and mostly portable.

Sources: [MDN chrome_url_overrides compatibility](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/chrome_url_overrides) · [Apple Developer Forums — newtab override error in Safari](https://developer.apple.com/forums/thread/728313)

---

## Addendum (July 11, post-revision review) — F11/F12: system concepts wearing user clothes

Sara's read of the revised build: "Safari order vs Closeable first" and "Remembered splits" still don't make sense to her. Root cause: both are system concepts (a sort mode; a persistence memory) surfaced as primary UI. New rule for every control: **if the label needs a tooltip to be understood, redesign the control, don't write the tooltip.**

### F11 — Kill the sort toggle entirely

- Remove "Safari order / Closeable first" from the header. Order is ALWAYS Safari order (stable, matches what she sees in Safari).
- Replace with a pinned **"Ready to close" shelf**: in Windows view, when ≥1 window is fully settled, those windows render in a green-tinted section at the very top (the existing ready-banner merges into it as its header). No mode, no choice — wins float up automatically, everything else stays put.
- Topics view loses sorting altogether (clusters are already biggest-first, that's fine).
- Delete `SORT`, `le_sort`, `readyCompare` reordering paths — less code, fewer states.

### F12 — Demote "Remembered splits" to a footnote

- The toast Undo already covers the misclick moment; the panel is for the rare archaeology case.
- Remove it from the top panels. Instead: a quiet one-line link at the BOTTOM of Topics view, only when splits exist: "N tabs pulled out of topics — review". Clicking expands the list inline (row: tab title · was in [topic] · "put back").
- Rename everywhere: "Remembered splits" → "Pulled out of topics". Never say "split" in UI copy again; it stays a code term.

### 📋 CC prompt for the addendum

```
Read the Addendum in DESIGN_AUDIT_2026-07-11.md (F11, F12) — implement both.
F11: delete the sort toggle and all SORT/le_sort/readyCompare reorder paths;
Windows view gets a pinned green "Ready to close" section at top (merges the
ready banner) whenever any window is fully settled; everything else keeps
Safari order. F12: remove the Remembered-splits top panel; add a bottom-of-
Topics one-line link "N tabs pulled out of topics — review" that expands
inline with per-row "put back"; purge the word "split" from all UI copy.
Keep guardrails (zero deps, one file, confirmed closes, logging). Done
check: header has only views + density + refresh; a settled window appears
in the green shelf without touching any control; pulling a tab out of a
topic and putting it back works entirely from toast + footnote link.
```

## 📋 Paste-ready Claude Code prompt (fix batch + To dos)

```
Read DESIGN_AUDIT_2026-07-11.md — it is authoritative for this increment.
Implement findings F1–F6 and the To-dos view exactly as specified there.
Keep all existing guardrails: zero deps, one HTML file, confirmed-only
closes, heavy logging, no AI. Do NOT touch clustering.py's algorithm.

Order (commit per slice):
  1. F2: per-verdict settled() rule — change server settled() and JS
     isSettled() together (comments cross-referencing each other), fix all
     banner/meter copy to match. Update tests.
  2. F1: rename split button to "not this topic"; add store.remove_split +
     /api/unsplit; toast with destination + Undo; collapsible "remembered
     splits (N)" panel listing seed → tab with an unmake button.
  3. F5: flush pending note save on blur and before removing the textarea.
  4. To-dos view (audit spec): 4th view tab with overdue/this-week/later/
     someday buckets, topic-cluster grouping inside buckets, note-first rows,
     check-off → done log + optional single-tab close (existing
     /api/close type:tab), count badge on the view tab.
  5. F6: ✕ on let-go tabs → confirmed single-tab close.
  6. F4: cross-view toast when a verdict makes a window fully settled,
     click-through to Windows view.
Polish (only if time): F7 header menu fold, F8 first-run explainer line,
F9 dupes copy "keeps the first one", F10 current-dot treatment.

Done check: mark a read tab settled with one click; date a tab and find it
in To dos under the right bucket grouped with its topic; check it off and
close its tab from the toast; split a tab out of a topic, see where it
went, undo it; a window flips green from Topics view and tells you.
```

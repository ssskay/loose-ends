# 🧶 Loose Ends — intent-first window triage for Safari

Name: Loose Ends (decided July 10, 2026 — "that is how I see my windows"). Every open window is a loose end: something Past You meant to do. The tool ties them off.

Inspired by [tab-out](https://github.com/zarazhangrui/tab-out) by Zara Zhang — the Chrome extension that turns your open tabs into a dashboard. Not a fork (see Fork status below). Credit prominently in README.

## Philosophy (this goes in the README, in this voice)

I build tools that fit how I actually work, and this project is me opening up about that. There's no B2B AI SaaS goal here. It's just: this is how I work, and this is how it could be just a bit better.

Who even uses Safari? Hello — me. I'm always sad there aren't nearly as many extensions for Safari. So I build my own.

Tab Out answers "what do I have open?" Loose Ends answers "why is it open, and how do I close it without losing the intent?"

Every Safari window exists because Past You wanted something. The window IS the to-do; that's why you can't close it. Loose Ends lets each tab's intent become a note + verdict + (optional) date, so the window can close and the intent survives. Inventory → intent → action.

Second thesis: topics, not containers. A window is just where things happened to land — tangents open in whatever window is frontmost, and one real topic scatters across many windows (design input from Sara, the target user: do NOT assume tabs in a window are related). So clustering is topic-first and window-blind; windows exist in the UI only as physical metadata — a badge on each tab, and the unit you actually close.

## Fork status (and when that would change)

Not a fork, ever, probably. A GitHub fork is for (a) contributing PRs back upstream, or (b) a project that is substantially the upstream codebase, modified. Loose Ends shares zero code with tab-out — different browser, different language (Python/AppleScript vs. Chrome MV3 JS), different data model, different thesis. Legally, MIT only requires carrying Zara's license/copyright IF her code gets copied; inspiration costs nothing but the credit we're giving anyway.

Chrome support is a non-goal. The README says it in one line: "On Chrome? Use [tab-out] — it's great. Loose Ends exists because Safari people deserve tools too." That's better positioning than absorbing her audience: two tools, two browsers, mutual credit.

## Audience

General public (Safari users). No hamsters. Categories are universal: Dev, Shopping, Entertainment, Reading, Events, Job Stuff, Social, Uncategorized (honest bucket, no fake confidence).

## Architecture (v0)

No AI. No extension. No account. No deps. Runs locally.

```
Safari ──AppleScript (read-only poll)──▶ Python stdlib server ──▶ localhost dashboard
  ▲                                            │
  └──AppleScript close (explicit click ──── SQLite (notes, verdicts,
      + confirm, only ever user-initiated)     dates, done-log)
```

* Extractor: `osascript` reads every window → tab (title, URL, window index). Polled (Safari has no event API from outside).
* Server: single `serve.py`, Python 3 stdlib only (`http.server` + `sqlite3` + `subprocess` for osascript). No Flask, no npm, no build step.
* UI: one `index.html`, vanilla JS + CSS.
* Store: SQLite. Notes/verdicts keyed by URL hash, with title-hash fallback — critical Safari quirk: suspended tabs return `missing value` for URL but keep their title. Never lose a note because Safari napped the tab.

## Safari quirks to design around (learned the hard way)

1. `URL of tab` → `missing value` for tabs not loaded this session. Title survives. Key on title when URL is missing; backfill the URL hash when the tab wakes.
2. First run triggers a macOS Automation permission prompt (System Settings → Privacy & Security → Automation → Terminal/Python → Safari). README must say this or users think it's broken.
3. No tab events → poll on dashboard load + manual refresh button. Don't poll in the background; it's a triage tool, not a daemon.

## Features

### Stolen with pride (they're good, credit Zara)

* Domain grouping within the category layer
* Homepages group (Gmail inbox, X home, YouTube home = ambient, not intents)
* Localhost group with port numbers (vibe-coder essential)
* Duplicate detection + one-click "close the extras" (keeps one, confirm first)
* Satisfying close feedback (own sound, not hers)

### The new spine (the intent layer — none of this exists in tab-out)

* Topic cards, not tab soup. Primary view = topic clusters (see clustering below), window-blind. Every tab wears a small `W12` badge showing where it physically lives. A secondary "by window" view exists because closing is physical.
* Why-notes per tab or per cluster. One tap, plain text. The note is the product.
* Verdicts: `do` · `read` · `dated` (with a date field) · `done` · `let go`. Chips, one click.
* Safe-to-close indicator: in the by-window view, a window turns green when every tab in it is noted+verdicted or marked let-go — regardless of which topic clusters those tabs belong to. THE rule: nothing is ever closed by the machine. Green = you may close it, via the explicit close button, with confirm.
* Done log: checking `done` archives the entry (URL + note + date) to the DB. Closing a window never deletes history. "What did I actually tie off this week?" is a query.
* Topic clustering (no AI, window-blind): priority order — (1) repeated-rare-phrase seeds: n-grams (1–3 words, stopwords stripped) appearing in ≥2 tab titles but rare across the whole set become cluster seeds ("rhythm heaven" ×11, "steven universe" ×8, "ditto" across a Google search + eBay + plush listings in different windows). Search-query tabs are the strongest signal — the user typed the intent themselves. (2) shared domain as the fallback layer for whatever seeding didn't claim. (3) Leftovers → honest "Unclustered." Window co-location is NEVER a clustering signal. Merges are suggestions rendered as one cluster card; a tap splits a bad merge, and splits are remembered.
* v1 clustering upgrade (still no LLM): local embeddings (macOS NLEmbedding or a small sentence-transformer) + cosine similarity — semantic clustering ("Lars Turns Pink" joins the Steven Universe cluster without shared tokens), fully offline and deterministic. Costs a dependency, hence v1.

## Explicitly NOT in v0 (fence)

AI/LLM anything · auto-close · background daemons · browser extension · accounts/sync · Chrome support (see Fork status — link to tab-out instead) · notifications. Queued for v1: "Export cluster as AI brief" — one button that turns a cluster into a markdown brief (URLs + notes + verdicts) you can paste into any AI ("help me knock out these loose ends"). That's the differentiator; it lands in v1 so v0 stays a weekend ship.

## Guardrails (build style)

Heavy logging to `logs/loose-ends.log` (one line per verdict/close decision) · every destructive action = explicit click + confirm + logged · zero deps · one HTML file · no emoji-as-UI · MIT license · README credits tab-out in the first screen of text.

## Done check (v0 ships when…)

Open dashboard → real tabs cluster by topic ≤2s, each with a window badge → add a note + verdict → refresh → they persist → suspended (`missing value`) tab still shows its note → by-window view: mark a whole window done/let-go → turns green → click close → confirm → Safari window actually closes → done log shows the entries → duplicates panel finds a real dupe. Zero pip installs on a fresh Mac.

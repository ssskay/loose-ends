# QUEUED for v1 — Export cluster as AI brief

**Status:** not built. This is the v0 fence talking — v0 ships with zero AI so it
stays a weekend project. This file is the placeholder so the idea has a home.

## The one feature

A single button on each topic cluster card: **Export as AI brief.**

It turns the cluster into a markdown brief you can paste into any AI chat:

```markdown
# Loose end: Ditto plush
3 tabs · noted 2026-07-10

- https://google.com/search?q=ditto+plush
  note: "which one is the legit Pokémon Center one?"  verdict: read
- https://www.ebay.com/itm/123
  note: "$28, third-party seller, check reviews"       verdict: dated 2026-07-15
- https://pokemoncenter.com/ditto
  note: "official, $34, in stock"                        verdict: do

Help me knock out these loose ends.
```

That's the differentiator over just-a-dashboard: the notes + verdicts you already
wrote become a portable brief. The AI doesn't run *inside* Loose Ends — you paste
the brief wherever you already work. No API key, no network calls in the app.

## Why v1, not v0

- v0's whole pitch is "no AI, no deps, no account, runs locally." The brief export
  keeps that true (it's just markdown generation — no LLM call in-app), but the
  *framing* is AI-adjacent and it's the natural moment to also ship the v1
  clustering upgrade below. Bundling them keeps v0 honest and small.

## Also queued for v1 (still no LLM at runtime)

- **Semantic clustering.** Local embeddings (macOS `NLEmbedding` or a small
  offline sentence-transformer) + cosine similarity, so "Lars Turns Pink" joins
  the Steven Universe cluster without sharing a token. Fully offline and
  deterministic. Costs one dependency — hence v1.

- **Cluster on page *content*, not just titles.** Safari's AppleScript exposes
  `text of t` — the full rendered visible text of each tab (~24k chars on a
  typical page). Feeding that (or its embedding) into clustering is a stronger
  signal than the title alone, and unlocks reading-time estimates per tab. It's
  heavier to extract (don't pull it on every poll — do it lazily, per cluster,
  on demand) and only works on awake tabs (napped tabs have no live content),
  so it's a v1 enrichment layer over the title/n-gram base, not a replacement.

## Build notes for later

- The brief is a pure function of a cluster's tabs + their stored notes/verdicts.
  Add `GET /api/brief?cluster=<id>` returning `text/markdown`, and a copy button
  in the cluster head. No new tables.
- Keep it copy-to-clipboard first. No "send to X" integration — that would drag in
  accounts/network and break the v0 promise this project is built on.

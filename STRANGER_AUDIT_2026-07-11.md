# 🚪 Stranger audit — "someone with too many windows, who has never met Sara"

Lens: cold user, 60+ windows, zero context. Goal: intuitive for them, without sanding off how Sara actually works. Test used: simulate the first 5 minutes, flag every word/control that requires the founder's brain.

**Verdict: the concept lands, the dialect doesn't.** Tagline + intro communicate the promise fast. The permission screen is excellent. What fails a stranger: coined vocabulary stacking, no labeled connection between the intro's instructions and the chips, and no guided first win that builds trust before asking for work.

Prerequisite: run the F11/F12 addendum first (sort toggle + splits panel are two of the biggest jargon offenders and they're already sentenced).

---

## F13 — Guided first win (the big one)

A stranger's trust arc must be: *close something, lose nothing, within 2 minutes.* Today the intro is one passive sentence, then a wall of 140 tabs.

Replace the one-line intro with a **live 3-step checklist card** that checks itself off as they do the real thing (not a tour — the actual UI):

1. "Write a why-note on any tab" → checks when their first note saves
2. "Pick what it is: Do, Read, Date, Done, or Let go" → checks on first verdict
3. "When every tab in a window is settled it turns green — close it and nothing is lost" → checks on first green window, small confetti-adjacent moment, card dismisses itself forever

Plus a **quick-win opener**: if duplicates or empty windows exist on first load, the checklist card leads with "Start easy: you have N duplicate tabs — closing extras keeps one and risks nothing." Zero-risk close first = trust earned before effort asked.

## F14 — De-dialect the surface (keep the yarn, cut the jargon)

Rule: metaphor words that TEACH stay ("loose end", "tied off", green = safe). Coined words that require the founder stay in code, not UI. Renames:

| Now | Stranger-safe | Why |
|-----|---------------|-----|
| `Dated` chip | **`Date`** | verb-first like its siblings (Do/Read/Date/Done/Let go); "Dated" reads as "old-fashioned" |
| `napped` | **`asleep`** + tooltip "Safari hasn't loaded this tab since restart — its address comes back when you visit it" | "napped" is hamster-brain; "asleep" is self-evident |
| "ambient — not really intents" | **"always open anyway"** | "ambient"/"intents" is designer-speak |
| `Unclustered` | **"Everything else"** | says what it is |
| "Unmake" | **"Put back"** | (F12 already specifies) |
| "settled" | KEEP — it's the one coined term worth teaching | but every use gets the same definition, and the checklist step 3 defines it in context |
| intro "give it a verdict" | "pick what it is: Do, Read, Date, Done, or Let go" | the instruction must name things the user can actually see |

Also: "Done log" view tab → "Done". Tab-title click jumps to Safari (surprising for web-natives) — add a faint ↗ after the title on hover as affordance.

## F15 — Header diet (after F11)

Post-F11 the header should be exactly: Loose Ends · tagline · counts · [Topics | To dos | Windows | Done] · density toggle · Refresh. "Collapse all" moves into a right-aligned text link above the list, not header chrome. Nothing in the header a stranger can't predict from its label.

## F16 — Not code: the hallway test

Before shipping public, run the real version of this audit: 3 people who hoard windows (WWC / BobaTalks orbit is full of them), 10 minutes each, screen-shared, Sara silent. Script: (1) "open it and tell me what you think it does" (2) "handle one window however feels right" (3) "close a window you're sure about." Watch where they hesitate; every hesitation is a rename or a cut, not a tooltip. (Also: this is a great build-in-public post — "I watched 3 strangers use my tool.")

---

## What must NOT change (the Sara-behavior core)

- Topics-first default view — the window-blind clustering IS the product's opinion
- The note as the centerpiece of the card ("the note is the point")
- Nothing ever auto-closes; green is permission, not action
- The done log as memory; closing never deletes history
- The yarn identity — voice in the tagline/intro, not in control labels

## 📋 Paste-ready Claude Code prompt

```
Read STRANGER_AUDIT_2026-07-11.md — authoritative. Precondition: the F11/F12
addendum from DESIGN_AUDIT_2026-07-11.md must already be merged; if not, do
it first.

Implement, committing per slice:
  1. F14 renames exactly per the table (Dated→Date, napped→asleep with new
     tooltip, ambient copy, Unclustered→"Everything else", Done log→Done,
     intro copy names the chips). Grep the whole file for each old term.
  2. F13 guided first win: replace the intro line with a live 3-step
     checklist card (steps check off on real actions: first note save, first
     verdict, first fully-green window; then it self-dismisses permanently
     via localStorage). Quick-win opener line when duplicates or empty
     windows exist on first load. Keep it ONE card, dismissible anytime.
  3. F15 header diet: post-F11 header = views + density + Refresh only;
     "Collapse all" becomes a text link above the list.
  4. Add the hover ↗ affordance on tab titles.
Guardrails unchanged: zero deps, one file, confirmed-only closes, logging,
no AI. Done check: read every visible string in the UI out loud — if a
stranger with 60 windows couldn't predict what it does from the words
alone, it doesn't ship.
```

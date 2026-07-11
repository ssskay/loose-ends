# 🎨 POLISH — Mac-native pass + yarn spool themes

Queued after the DESIGN_AUDIT batch. Two goals: read as a Mac app, stop reading as a Claude skin (the v0 terracotta-on-cream palette is accidentally Anthropic's exact vibe).

## Part 1 — Mac-native borrows (in payoff-per-effort order)

1. **Sidebar source list replaces the top view tabs.** Left sidebar, macOS-style: Views section (Topics / To dos / Windows / Done log, To-dos gets the count badge) + Ambient section (Localhost / Homepages / Duplicates with counts — these stop being top-of-page panels). Selected row = soft accent tint, not filled.
2. **Translucent toolbar.** Sticky header gets `background: color-mix(in srgb, var(--bg) 72%, transparent); backdrop-filter: saturate(180%) blur(20px); -webkit-backdrop-filter: …`.
3. **`:root { color-scheme: light dark; }`** — makes Safari render native controls (the DATE INPUT, scrollbars, confirm dialogs) correctly in dark mode. Also set `accent-color: var(--accent)` so native controls pick up the theme.
4. **macOS segmented control.** `.seg`: inset gray track (`--muted` bg, padding 2px), selected segment = raised card-colored pill with 0.5px border — NOT accent-filled.
5. **Type scale:** body 13px, captions 11px, section headers 15px/600. Keep tabular-nums.
6. **Focus rings:** `:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent); }` on inputs, buttons, chips.
7. **Respect `prefers-reduced-motion`** — gate the meter/chevron transitions and the close sound stays (audio ≠ motion).

**Licensing note:** SF Symbols are licensed for Apple-platform app dev only — do NOT embed them in the web UI. Unicode/own glyphs now; SF Symbols become legit in the v2 Xcode extension. `-apple-system` font stack is fine (nothing shipped).

## Part 2 — Yarn spool themes (user-customizable accent)

**Design logic:** the base goes quiet Apple-neutral (light `#f5f5f7` page / `#fff` cards; dark `#1d1d1f` / `#2a2a2d`), and ONE accent does all brand work. Semantic colors are reserved and never themed: green = settled/safe-to-close, amber = napped/date urgency. Accent therefore comes from the blue/teal/violet/rose family — calm, non-status colors.

**Spools (presets):**

| id | name | light | dark |
|----|------|-------|------|
| denim | Denim (default) | #3B6FB5 | #6FA3E0 |
| thread | Thread teal | #1D9E75 → use #17836B to keep distance from settled-green | #5DCAA5 |
| violet | Violet | #7F77DD | #AFA9EC |
| rose | Rose | #D4537E | #ED93B1 |
| terracotta | Terracotta (the v0 original, for the sentimental) | #c1543a | #e07a5f |

(If thread teal proves too close to settled-green in practice, drop it — semantics win.)

**Mechanics:**

- Rename `--yarn`/`--yarn-soft` → `--accent`/`--accent-soft` (soft = `color-mix(in srgb, var(--accent) 12%, var(--card))` so it derives automatically).
- Presets = `[data-spool="denim"] { --accent: … }` blocks; light/dark values via the existing `prefers-color-scheme` split.
- Picker = row of spool dots in the sidebar footer, one click, saved to `localStorage.le_spool`, applied on boot before first paint (inline script, no flash).
- Everything already flows through the two variables, so the theme system is ~30 lines total.

## 📋 Paste-ready Claude Code prompt

```
Read POLISH_mac-native.md — authoritative for this increment. Run it ONLY
after the DESIGN_AUDIT_2026-07-11.md batch is merged and tests pass.
Keep all guardrails: zero deps, one HTML file, no build step, confirmed-only
closes, heavy logging.

Order (commit per slice):
  1. Theme plumbing: rename --yarn/--yarn-soft to --accent/--accent-soft
     (soft derived via color-mix), neutral Apple base colors light+dark,
     color-scheme: light dark, accent-color: var(--accent).
  2. Spool presets + picker per Part 2 (data-spool attr, localStorage
     le_spool, boot-applied before first paint, spool dots UI). Default
     denim. Green/amber semantics untouched and untheme-able.
  3. Sidebar source list per Part 1.1 (views + ambient groups move in;
     To-dos badge count). Remove the top view tabs and top panels.
  4. Translucent toolbar, macOS segmented control restyle, 13px type
     scale, focus-visible rings, prefers-reduced-motion.
Done check: switch spools → every accent surface follows instantly and
survives reload; dark mode date input renders dark; settled-green and
napped-amber identical across all spools; sidebar navigation works with
keyboard; no SF Symbols anywhere in the web UI.
```

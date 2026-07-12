"""Turn a topic cluster into a markdown brief you can paste into any AI.

This is the one AI-adjacent feature that keeps the v0 promise intact: it's
pure text generation — no LLM, no network, no DB. The AI stays OUTSIDE Loose
Ends. You export the notes and verdicts you already wrote as a portable brief
and paste it wherever you already work:

    # Loose end: Ditto Plush
    3 tabs · noted 2026-07-10

    - https://www.ebay.com/itm/123
      note: "$28, third-party seller, check reviews"  verdict: dated 2026-07-15
    ...

    Help me knock out these loose ends.

The brief is a pure function of the cluster's label and its tabs' stored
notes/verdicts/dates. Notes are copied verbatim (quotes and newlines and all);
empty note/verdict parts are omitted rather than printed blank.
"""

from datetime import date

CLOSING_LINE = "Help me knock out these loose ends."


def _verdict_str(tab):
    """The verdict as the user set it, with the date appended for dated tabs."""
    v = (tab.get("verdict") or "").strip()
    if not v:
        return ""
    if v == "dated":
        d = (tab.get("verdict_date") or "").strip()
        return f"dated {d}" if d else "dated"
    return v


def build_brief(label, tabs, today=None):
    """Render a cluster into a paste-ready markdown brief.

    label: the cluster's display label (e.g. "Ditto Plush").
    tabs:  list of tab dicts with url / title / note / verdict / verdict_date.
    today: ISO date string for the header; defaults to today (injectable so
           the brief is a deterministic, testable pure function).
    """
    today = today or date.today().isoformat()
    n = len(tabs)
    lines = [
        f"# Loose end: {label}",
        f"{n} tab{'' if n == 1 else 's'} · noted {today}",
        "",
    ]
    for t in tabs:
        # url is the anchor; an asleep tab has none, so fall back to the title.
        ref = (t.get("url") or "").strip() or (t.get("title") or "").strip() or "(untitled)"
        lines.append(f"- {ref}")
        parts = []
        note = t.get("note") or ""
        if note.strip():
            parts.append(f'note: "{note}"')   # verbatim — quotes/newlines kept
        vs = _verdict_str(t)
        if vs:
            parts.append(f"verdict: {vs}")
        if parts:
            lines.append("  " + "  ".join(parts))
    lines.append("")
    lines.append(CLOSING_LINE)
    return "\n".join(lines) + "\n"

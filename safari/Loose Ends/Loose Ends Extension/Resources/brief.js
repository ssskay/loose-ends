/* buildBrief() — the JS port of brief.py's build_brief. IIFE + LE namespace.
 *
 * Turns a topic cluster into a markdown brief you can paste into any AI. This
 * is the one AI-adjacent feature that keeps the v0 promise intact: pure text
 * generation — no LLM, no network, no storage. The AI stays OUTSIDE Loose Ends.
 *
 * MIRRORS brief.py — the two MUST stay in lockstep. Notes are copied verbatim
 * (quotes and newlines and all); empty note/verdict parts are omitted rather
 * than printed blank.
 */
(function () {
  const G = (typeof globalThis !== "undefined") ? globalThis : this;
  const NS = G.LE || (G.LE = {});

  const CLOSING_LINE = "Help me knock out these loose ends.";

  // The verdict as the user set it, with the date appended for dated tabs.
  function verdictStr(tab) {
    const v = ((tab.verdict || "") + "").trim();
    if (!v) return "";
    if (v === "dated") {
      const d = ((tab.verdict_date || "") + "").trim();
      return d ? `dated ${d}` : "dated";
    }
    return v;
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
         + "-" + String(d.getDate()).padStart(2, "0");
  }

  // label: the cluster's display label. tabs: url/title/note/verdict/verdict_date.
  // today: ISO date for the header — injectable so the brief stays a
  // deterministic, testable pure function.
  function buildBrief(label, tabs, today) {
    today = today || todayISO();
    const n = tabs.length;
    const lines = [
      `# Loose end: ${label}`,
      `${n} tab${n === 1 ? "" : "s"} · noted ${today}`,
      "",
    ];
    for (const t of tabs) {
      // url is the anchor; an asleep tab has none, so fall back to the title.
      const ref = ((t.url || "") + "").trim() || ((t.title || "") + "").trim() || "(untitled)";
      lines.push(`- ${ref}`);
      const parts = [];
      const note = (t.note || "") + "";
      if (note.trim()) parts.push(`note: "${note}"`);   // verbatim — quotes/newlines kept
      const vs = verdictStr(t);
      if (vs) parts.push(`verdict: ${vs}`);
      if (parts.length) lines.push("  " + parts.join("  "));
    }
    lines.push("");
    lines.push(CLOSING_LINE);
    return lines.join("\n") + "\n";
  }

  const exp = { buildBrief, CLOSING_LINE };
  Object.assign(NS, exp);
  if (typeof module !== "undefined" && module.exports) module.exports = exp;
})();

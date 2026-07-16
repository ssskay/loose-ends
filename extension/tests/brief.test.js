/* AI-brief builder port checks (brief.js).
 *
 * The fixture and the EXPECTED markdown below are copied VERBATIM from
 * tests/test_brief.py. That's the point: both builders are fed identical input
 * and must emit byte-identical markdown, so the Python app and the extension
 * can never drift on what a user pastes into an AI.
 *
 * Run: node extension/tests/brief.test.js
 */
const { test } = require("node:test");
const assert = require("node:assert");
const B = require("../brief.js");

const CLUSTER_TABS = [
  // note with an embedded newline AND double-quotes, kept verbatim; verdict read
  { url: "https://google.com/search?q=ditto+plush",
    title: "ditto plush - Google Search",
    note: 'which one is the legit\n"Pokémon Center" one?',
    verdict: "read", verdict_date: "" },
  // a dated tab: the date rides along with the verdict
  { url: "https://www.ebay.com/itm/123",
    title: "Ditto Plush | eBay",
    note: "$28, third-party seller",
    verdict: "dated", verdict_date: "2026-07-15" },
  // verdict-less tab: has a note, no verdict -> only the note shows
  { url: "https://pokemoncenter.com/ditto",
    title: "Ditto Plush - Pokémon Center",
    note: "official, $34, in stock",
    verdict: "", verdict_date: "" },
  // asleep tab: no url (falls back to title), no note, no verdict -> bare line
  { url: "", title: "Some asleep tab", note: "", verdict: "", verdict_date: "" },
];

const EXPECTED =
  "# Loose end: Ditto Plush\n" +
  "4 tabs · noted 2026-07-10\n" +
  "\n" +
  "- https://google.com/search?q=ditto+plush\n" +
  '  note: "which one is the legit\n' +
  '"Pokémon Center" one?"  verdict: read\n' +
  "- https://www.ebay.com/itm/123\n" +
  '  note: "$28, third-party seller"  verdict: dated 2026-07-15\n' +
  "- https://pokemoncenter.com/ditto\n" +
  '  note: "official, $34, in stock"\n' +
  "- Some asleep tab\n" +
  "\n" +
  "Help me knock out these loose ends.\n";

test("full fixture renders the exact markdown brief.py renders", () => {
  assert.strictEqual(B.buildBrief("Ditto Plush", CLUSTER_TABS, "2026-07-10"), EXPECTED);
});

test("a dated tab with no date set says just 'dated'", () => {
  const md = B.buildBrief("X", [{ url: "https://a.example", note: "n",
                                  verdict: "dated", verdict_date: "" }], "2026-07-10");
  assert.ok(md.includes("verdict: dated\n"));
  assert.ok(!md.includes("dated undefined"));
});

test("one tab is singular", () => {
  const md = B.buildBrief("X", [{ url: "https://a.example" }], "2026-07-10");
  assert.ok(md.includes("1 tab · noted 2026-07-10"));
});

test("a tab with neither url nor title falls back to (untitled)", () => {
  const md = B.buildBrief("X", [{}], "2026-07-10");
  assert.ok(md.includes("- (untitled)"));
});

test("today defaults to a real ISO date when not injected", () => {
  const md = B.buildBrief("X", [{ url: "https://a.example" }]);
  assert.match(md, /^1 tab · noted \d{4}-\d{2}-\d{2}$/m);
});

/* Keying + classification port checks. The crown jewel is the asleep-tab
 * fallback: a tab stays identifiable by title when Safari nulls its URL.
 * Run: node --test  (from extension/) */
const { test } = require("node:test");
const assert = require("node:assert");
const K = require("../keys.js");

test("isMissingUrl detects blanks and the sentinel", () => {
  assert.ok(K.isMissingUrl(""));
  assert.ok(K.isMissingUrl("   "));
  assert.ok(K.isMissingUrl("missing value"));
  assert.ok(!K.isMissingUrl("https://example.com"));
});

test("normalizeUrl drops the trailing slash but keeps the query", () => {
  assert.strictEqual(K.normalizeUrl("https://Example.com/path/"), "https://example.com/path");
  assert.strictEqual(K.normalizeUrl("https://google.com/search?q=ditto"),
                     "https://google.com/search?q=ditto");
  assert.strictEqual(K.normalizeUrl("missing value"), null);
});

test("tabKey prefers url-hash, falls back to title-hash when the tab is asleep", () => {
  const [pk, uh, th] = K.tabKey("https://example.com/x", "Some Title");
  assert.strictEqual(pk, uh);              // awake: keyed by URL
  assert.ok(uh && th);
  const [pk2, uh2, th2] = K.tabKey("missing value", "Some Title");
  assert.strictEqual(uh2, null);           // asleep: no URL
  assert.strictEqual(pk2, th2);            // still identifiable by title
  assert.strictEqual(th2, th);             // and it's the SAME title-hash as when awake
});

test("registeredDomain sees through subdomains, www, and two-part TLDs", () => {
  assert.strictEqual(K.registeredDomain("https://www.rhythm-heaven.fandom.com/wiki/X"), "fandom.com");
  assert.strictEqual(K.registeredDomain("https://news.example.co.uk/a"), "example.co.uk");
  assert.strictEqual(K.registeredDomain("http://localhost:3000/"), "localhost");
  assert.strictEqual(K.registeredDomain("missing value"), null);
});

test("localhostPort", () => {
  assert.strictEqual(K.localhostPort("http://localhost:5173/app"), "5173");
  assert.strictEqual(K.localhostPort("http://localhost/"), "80");
  assert.strictEqual(K.localhostPort("https://example.com"), null);
});

test("homepageLabel flags ambient surfaces only at their root", () => {
  assert.strictEqual(K.homepageLabel("https://mail.google.com/mail/u/0/"), "Gmail");
  assert.strictEqual(K.homepageLabel("https://x.com/"), "X");
  assert.strictEqual(K.homepageLabel("https://x.com/some/thread/123"), null);
});

test("searchQuery pulls the typed intent from known search hosts", () => {
  assert.strictEqual(K.searchQuery("https://google.com/search?q=ditto%20plush"), "ditto plush");
  assert.strictEqual(K.searchQuery("https://www.ebay.com/sch/i.html?_nkw=steven+universe"), "steven universe");
  assert.strictEqual(K.searchQuery("https://example.com/?q=nope"), null);
});

test("classifyCategory", () => {
  assert.strictEqual(K.classifyCategory("https://github.com/foo/bar"), "Dev");
  assert.strictEqual(K.classifyCategory("https://www.amazon.com/dp/123"), "Shopping");
  assert.strictEqual(K.classifyCategory("https://www.youtube.com/watch?v=1"), "Entertainment");
  assert.strictEqual(K.classifyCategory("https://unknown-site.example/x"), "Uncategorized");
});

// mediaLabel — mirrors tests/test_keys.py test_media_label, case for case. A
// watch page is media; a homepage / feed / search on the same host is not.
test("mediaLabel spots watch pages but not feeds or searches", () => {
  assert.strictEqual(K.mediaLabel("https://www.youtube.com/watch?v=abc"), "YouTube");
  assert.strictEqual(K.mediaLabel("https://youtube.com/shorts/xyz"), "YouTube");
  assert.strictEqual(K.mediaLabel("https://youtu.be/abc123"), "YouTube");
  // a homepage / feed / search is NOT media
  assert.strictEqual(K.mediaLabel("https://www.youtube.com/"), null);
  assert.strictEqual(K.mediaLabel("https://youtu.be/"), null);
  assert.strictEqual(K.mediaLabel("https://www.youtube.com/results?search_query=x"), null);
  assert.strictEqual(K.mediaLabel("https://example.com/watch"), null);
  assert.strictEqual(K.mediaLabel("missing value"), null);
});

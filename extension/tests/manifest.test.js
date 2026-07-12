/* Manifest guards — the Safari-critical config that the whole extension leans
 * on. Run: node --test  (from extension/)
 *
 * The one that matters most is host_permissions: <all_urls>. In Chrome the
 * "tabs" permission alone populates tab.url/tab.title; in Safari it does NOT —
 * those fields come back undefined for any tab the extension lacks host access
 * to. Loose Ends reads EVERY tab's title/url, so without <all_urls> (and the
 * user's "Allow on Every Website" grant) Safari hands back untitled, unkeyable
 * tabs and the dashboard is empty. This test keeps that permission from being
 * dropped by accident.
 */
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8")
);

test("manifest is MV3", () => {
  assert.strictEqual(manifest.manifest_version, 3);
});

test("host_permissions grants <all_urls> — required for Safari to read tab titles/urls", () => {
  assert.ok(Array.isArray(manifest.host_permissions), "host_permissions must be present");
  assert.ok(manifest.host_permissions.includes("<all_urls>"),
    "Safari returns undefined tab.url/tab.title without <all_urls> host access");
});

test("keeps the tabs + storage permissions", () => {
  assert.ok(manifest.permissions.includes("tabs"));
  assert.ok(manifest.permissions.includes("storage"));
});

test("background is the MV3 service worker (sw.js)", () => {
  assert.strictEqual(manifest.background.service_worker, "sw.js");
});

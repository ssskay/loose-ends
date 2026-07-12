# 🧶 Loose Ends — browser-extension scaffold (v2 direction)

The same Loose Ends, with the Python-server-and-AppleScript backend swapped for
the WebExtension `tabs` API. **No server, no Automation-permission dance**, and
it reaches beyond Safari. Chrome-first (needs no Apple account); the **Safari
build works too** — the generated Xcode project is committed under
[`safari/`](../safari) and runs locally unsigned (see [Safari](#safari-macos--build-and-run-locally) below).

> Status: **working scaffold.** The pure logic (clustering, keying) is ported
> and unit-tested; the dashboard reuses the localhost app's exact frontend. Load
> it unpacked and try it. Not yet packaged for a store.

---

## Load it unpacked (Chrome / Edge / Brave) — ~60 seconds, no fees

1. Go to `chrome://extensions`.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the **Loose Ends** toolbar button (pin it from the puzzle-piece menu).
   The dashboard opens in a full tab, reading your real open tabs.

To reload after edits: hit the ↻ on the extension card, then reopen the tab.

### Firefox

`about:debugging` → **This Firefox** → **Load Temporary Add-on** → pick
`manifest.json`. (Firefox uses the same `browser.*` API this code already
targets.)

### Safari (macOS) — build and run locally

Working, and no paid account needed for local use. The generated Xcode project
is committed under [`safari/`](../safari); regenerate it any time you edit
something in `extension/`.

**Prerequisites:** Xcode 16+ and its command-line tools. Signing into the Apple
Developer Program is only needed to *distribute* — local unsigned testing needs
no paid account and no team.

1. **Convert** (already done; re-run after editing anything in `extension/`):
   ```sh
   xcrun safari-web-extension-converter extension/ \
     --project-location safari/ --app-name "Loose Ends" \
     --bundle-identifier me.sarakay.LooseEnds \
     --macos-only --copy-resources --no-open --force
   ```
2. **Build** — open `safari/Loose Ends/Loose Ends.xcodeproj` and hit Run (⌘R),
   or from the command line:
   ```sh
   cd "safari/Loose Ends"
   xcodebuild -scheme "Loose Ends" -configuration Debug build
   ```
   Running the app once registers the extension with Safari.
3. **Allow unsigned extensions:** Safari → Settings → Advanced → “Show features
   for web developers”, then **Develop → Allow Unsigned Extensions** (this resets
   on each Safari launch).
4. **Enable it:** Safari → Settings → Extensions → turn on **Loose Ends**.
5. **Grant site access — REQUIRED:** in that same Extensions pane, set Loose
   Ends to **Allow on Every Website**. That is the `<all_urls>` host permission.
   Without it, Safari returns *undefined* `url`/`title` for your tabs and the
   dashboard opens empty — the one non-obvious Safari gotcha.
6. Click the **Loose Ends** toolbar button → the dashboard opens in a tab,
   reading your real Safari windows. No Python, no AppleScript, no localhost.

**Why the site-access grant matters (Safari ≠ Chrome).** On Chrome the `tabs`
permission alone fills in each tab’s `url` and `title`. Safari withholds both
unless the extension has host access to that page — so a tab-inventory
extension *must* hold `<all_urls>` and be allowed on every site. This is the
whole reason the manifest gained `host_permissions` for the Safari build
(guarded by `tests/manifest.test.js`).

**Asleep tabs carry over cleanly.** Safari naps background tabs, but once site
access is granted the `tabs` API still reports their `title` (and usually
`url`), and the keying already falls back to a title-hash when the URL is
missing — so a note survives a tab going to sleep and reattaches when it wakes
(`keys.js`, covered by `tests/keys.test.js`).

**The hard rule carries over.** Nothing closes except a close you clicked and
confirmed — the UI shows a `confirm()` and `backend.js` refuses any close
without `confirm === true`. No auto-close, ever.

**Not yet done (queued):** icons + screenshots for review, store
packaging/signing, TestFlight, and migrating existing localhost `loose-ends.db`
notes into the extension’s `storage.local`.

---

## How it maps to the localhost app

| localhost app | extension | file |
|---|---|---|
| `index.html` frontend | reused **verbatim** (scripts externalized for MV3 CSP) | `dashboard.html` + `app.js` + `boot.js` |
| `serve.py` `build_payload` / `is_settled` | ported | `payload.js` |
| `clustering.py` (window-blind topics) | ported, unit-tested | `clustering.js` |
| `keys.py` (hashing + classification) | ported, unit-tested | `keys.js` |
| `store.py` (SQLite) | `chrome.storage.local` | `store.js` |
| `extractor.py` / `closer.py` / `focuser.py` (AppleScript) | `browser.tabs` / `browser.windows` | `tabs.js` |
| the `/api/*` HTTP contract | a `window.fetch` shim, same JSON | `backend.js` |
| `serve.py` HTTP server | **gone** | — |

**The trick:** the frontend still calls `fetch("/api/tabs")`, `"/api/verdict"`,
etc. `backend.js` monkeypatches `window.fetch` to answer those paths locally
from the ported modules — so `app.js` is byte-for-byte the localhost frontend,
and the two can't drift.

Everything the backend defines lives on a single `window.LE` namespace, so it
never collides with the frontend's globals.

## Guardrails (unchanged)

- **Zero dependencies. No build step.** Plain `.js`/`.html`/`.json` — what you
  see is what loads.
- **Nothing closes without a confirmed, user-clicked close.** The UI shows a
  `confirm()` and `backend.js` refuses any close without `confirm === true` —
  the same fence as the Python `closer`.
- **Your data stays local.** Notes/verdicts/dates/done-log live in
  `chrome.storage.local` on your machine. No network, no account, no telemetry.
- **No AI.** Clustering is deterministic repeated-phrase detection.

## Tests

```sh
cd extension && node --test        # 17 tests: the clustering + keys ports
```

They mirror the Python suite's headline cases (the rhythm-heaven / steven-
universe / ditto window-blind fixture; the asleep-tab keying fallback). The
browser-only modules (`store`/`tabs`/`payload`/`backend`) are exercised live in
the extension.

## Known gaps / next steps (it's a scaffold)

- **Window ordering** uses `windows.getAll()` order as a display ordinal;
  Safari's z-order isn't reproduced (window *actions* use the real window id, so
  this is cosmetic).
- **No icons yet** — Chrome shows a generic action icon.
- **New-tab override** (the Zara "dashboard replaces your new tab" trick) is
  Chrome-only; add `chrome_url_overrides` to the manifest to enable it.
- **Not store-packaged** — no signing, listing copy, or screenshots yet.

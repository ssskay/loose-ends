# 🧶 Loose Ends — browser-extension scaffold (v2 direction)

The same Loose Ends, with the Python-server-and-AppleScript backend swapped for
the WebExtension `tabs` API. **No server, no Automation-permission dance**, and
it reaches beyond Safari. Chrome-first (needs no Apple account); a Safari build
is a converter step once the Apple Developer license lands.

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

### Safari (later)

Needs the Apple Developer Program ($99/yr) for distribution. Convert the same
folder with Xcode's tool:

```sh
xcrun safari-web-extension-converter /path/to/loose-ends/extension
```

That produces an Xcode project wrapping this code. Local testing works unsigned
via Safari's **Develop → Allow Unsigned Extensions**.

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

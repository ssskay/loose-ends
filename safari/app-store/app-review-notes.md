# App Review notes — Loose Ends

Paste the section below into **App Store Connect → your version → App Review
Information → Notes**. It pre-empts the two questions a reviewer is most likely
to raise: the broad host permission, and where the data goes.

---

## Notes for the App Review team

Loose Ends is a Safari web extension that helps a person triage their own open
Safari tabs: it groups related tabs and lets the user attach a note or a verdict
(read / do / done / dated / let go) to each, so they can close a crowded window
without losing track of why the tabs were open.

**Everything runs and stays on the user's Mac. The extension makes no network
requests of any kind.** There are no servers, no accounts, no analytics, no
tracking, and no remote code. Notes and verdicts are saved locally with the
standard extension `storage.local` API.

**Why the extension requests `<all_urls>` host access:**
The core feature is clustering the user's open tabs, which requires reading each
tab's **title and URL**. Safari only exposes tab titles and URLs to an extension
that holds host access for those tabs, so `<all_urls>` is the permission that
makes reading the full tab list possible.

Please note what this permission is **not** used for:

- The extension declares **no content scripts** and injects **no code** into web
  pages. It never reads page contents.
- The tab titles and URLs it reads are used only, on-device, to group and display
  the user's tabs. They are never transmitted, logged remotely, or shared.

**How to test:**
1. Build/run the app, then enable "Loose Ends" in Safari ▸ Settings ▸ Extensions
   and grant it access when Safari prompts.
2. Open several Safari tabs across one or more windows.
3. Click the Loose Ends button in the Safari toolbar. A dashboard tab opens
   showing your tabs grouped by topic, plus Duplicates / Localhost / Homepages
   views.
4. Add a note or set a verdict on a tab; reopen the dashboard to confirm it
   persists locally.
5. (Optional) Confirm with a network monitor that the extension issues no
   outbound requests.

Contact for review questions: **sara@sarakay.me**.

---

## Internal verification backing these claims

These are notes for us, not for Apple — evidence that the statements above are
true in the shipped code:

- **No network APIs are called.** `manifest.json` declares only a background
  `service_worker` (`sw.js`), whose sole job is to open/focus the dashboard tab.
- **All `fetch()` calls are local.** The dashboard's frontend (`app.js`) only ever
  calls `fetch("/api/…")`. `backend.js` monkey-patches `window.fetch` and answers
  every `/api/*` request in-process from the ported backend (tabs + storage +
  clustering). No `/api/*` request ever reaches the network; there is no server
  to reach.
- **No remote code / no CDNs.** `dashboard.html` loads only local scripts
  (boot / keys / clustering / tabs / store / payload / backend / app). The
  container app's `Main.html` sets `Content-Security-Policy: default-src 'self'`.
- **On-device storage only.** `store.js` uses `chrome.storage.local` /
  `browser.storage.local`; `boot.js` uses `localStorage` for one display
  preference.
- **No page injection.** `manifest.json` declares no `content_scripts`. Tab data
  comes from the `tabs`/`windows` APIs in `tabs.js` (title + URL only).

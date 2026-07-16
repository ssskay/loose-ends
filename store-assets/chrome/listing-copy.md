# Chrome Web Store — paste-ready listing copy

Adapted from `safari/app-store/listing-copy.md` for the Chrome dashboard fields.
Upload `dist/loose-ends-chrome-1.0.0.zip` (built by `extension/pack-chrome.sh`).

---

**Name** (≤75)
```
Loose Ends: Tab Triage
```

**Summary** (≤132 — the short line under the name)
```
Close windows without losing why the tabs were open. Cluster tabs by topic, give each a verdict and a note, close with confidence.
```

**Description**
```
Too many tabs, and no memory of why half of them are open? Loose Ends reads your open tabs, clusters the related ones, and lets you give each a quick verdict — read, do, done, dated, or let go — plus a note in your own words. Now you can close a crowded window without losing the intent behind it.

WHAT IT DOES
• Groups your open tabs by topic automatically — no AI, just repeated-phrase detection on the titles and searches you typed
• Verdicts and why-notes for anything you want to come back to
• A Windows view that tells you when every tab in a window is settled — so it's safe to close
• Sets aside duplicates, localhost dev servers, homepages, searches, and media so the noise doesn't distract you
• Export any topic cluster as a markdown brief you can paste into any AI
• A calm dark dashboard, one click from the toolbar

PRIVATE BY DESIGN
Everything stays on your machine. Loose Ends has no account, no server, and no tracking. It never sends your tabs, titles, or URLs anywhere — there's nowhere for them to go. It reads only tab titles and URLs (never page contents) and only to group them for you. Nothing is ever closed except a close you clicked and confirmed.
```

**Category:** Productivity → Workflow & Planning
**Language:** English

---

## Privacy tab (required before submit)

**Single purpose description:**
```
Loose Ends turns your open tabs into a triage dashboard: it clusters tabs by topic, stores a note and verdict per tab, and shows when a window is safe to close. Everything runs and stays locally.
```

**Permission justifications:**
- `tabs`:
  ```
  Reads the titles and URLs of open tabs to build the triage dashboard (clustering by topic, showing which windows are settled). Titles/URLs are processed locally and never transmitted.
  ```
- `storage`:
  ```
  Stores the user's own notes, verdicts, and done-log locally in extension storage. Nothing is synced or transmitted.
  ```

**Data usage certifications:** check "none of the above" / **does not collect user data** across the board.

**Privacy policy URL:** `https://ssskay.github.io/loose-ends/privacy.html`

## Additional fields

| Field | Value |
|---|---|
| Homepage URL | `https://ssskay.github.io/loose-ends/` |
| Support URL | `https://github.com/ssskay/loose-ends/issues` |
| Official URL | (skip — needs a verified domain) |
| Mature content | No |
| Visibility | Public |

## Screenshots (1280×800 PNG, 1–5)

⚠️ Capture FRESH from the redesigned dark dashboard (chrome://extensions →
Load unpacked → the dashboard on your real or demo tabs). The old
`safari/app-store/screenshots/` captures are pre-redesign — do not upload them.
Suggested three: Topics clustered · a queue view with notes · Windows/Archive
with a settled window.

## Notes

- No `<all_urls>` in this package — Chrome's `tabs` permission covers titles/URLs,
  so review should be the fast lane. (Safari keeps `host_permissions`; the pack
  script strips it for Chrome only.)
- New-item review typically hours→days. Rejections arrive by email with reasons.

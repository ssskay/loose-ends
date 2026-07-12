# Loose Ends — Mac App Store Submission Checklist

_Updated 2026-07-12. **Everything that can be automated is done.** Code, config,
icon, screenshots, privacy policy (hosted + live), review notes, and paste-ready
listing copy are all committed and pushed to `main`. The Release build compiles
clean (app + embedded extension, min macOS 13.0). Only two human-gated steps
remain — both require your Apple ID / App Store Connect login, which I can't do
for you. See `safari/app-store/SUBMISSION.md` for the detailed walkthrough and
`safari/app-store/listing-copy.md` for copy-paste listing text._

## ✅ Done (committed + pushed — commit `2895bfe`)

- **Committed + pushed** all Xcode/session changes, `safari/app-store/`, the
  populated `AppIcon.appiconset/`, and `docs/privacy.html` to `main`.
- **GitHub Pages** was already enabled (`main` / `/docs`, HTTPS). Privacy policy
  is **live and verified (HTTP 200)**:
  `https://ssskay.github.io/loose-ends/privacy.html`
  Support URL: `https://github.com/ssskay/loose-ends/issues`
- **Screenshots** — three 2560×1600 shots in `safari/app-store/screenshots/`
  (topics/clustering, by-category, close-a-settled-window), generated from the
  live dashboard on realistic data. Submission-ready.
- **Icon** — full macOS AppIcon set (16→1024). `actool` compiles `AppIcon.icns`
  with no warnings. (Alpha/transparent corners are correct for a Mac icon.)
- **Build validated** — `xcodebuild … Release build` = **BUILD SUCCEEDED**.
- **Listing copy** — paste-ready in `safari/app-store/listing-copy.md`.

## ⬜ 1. Archive → Upload  (needs you — Xcode + your Apple ID signing)

Xcode: open `safari/Loose Ends/Loose Ends.xcodeproj` → select "Any Mac"
destination → **Product ▸ Archive** → **Distribute App ▸ App Store Connect ▸
Upload**. Signing is automatic (Apple Distribution cert — Xcode manages it, NOT
Developer ID). Detailed steps + failure modes in `SUBMISSION.md §4`.

_Why I can't: uploading needs your Apple ID's signing certs / App Store Connect
session. I validated that the project builds and archives cleanly so this step
should be smooth._

## ⬜ 2. App Store Connect listing + submit  (needs you — appstoreconnect.apple.com)

Create the app record (bundle ID `me.sarakay.LooseEnds`), then paste from
`listing-copy.md`:

- Name / subtitle / description / keywords / what's-new — all in `listing-copy.md`
- Screenshots: upload the three PNGs from `safari/app-store/screenshots/`
- Privacy nutrition label: **"Data Not Collected"** across the board
- Privacy Policy URL + Support URL (above)
- App Review notes: paste from `safari/app-store/app-review-notes.md`
  (the `<all_urls>` justification + test steps)
- Category: Productivity · Price: your call
- Select the `1.0.0 (1)` build once it finishes processing → **Submit for Review**

## Most likely review pushback (pre-answered)

`<all_urls>` scope (review notes explain: reads only tab titles/URLs, on-device,
no content scripts, nothing transmitted) and container-app substance (rebuilt to
be a real landing screen). Rejections come with specific reasons — paste them
into Claude Code and iterate.

## Done when

- [x] Committed + pushed
- [x] Pages live, privacy URL renders
- [x] Screenshots ready
- [ ] Build uploaded to App Store Connect  ← **you, step 1**
- [ ] Listing complete, submitted  ← **you, step 2**
- [ ] ...review queue. Start Chiikawa/Yaha victory laps while you wait.

# Loose Ends — Mac App Store Submission Checklist

_Updated 2026-07-12. State: code-complete. Bundle IDs, sandbox, versions (1.0.0),
deployment target 13.0, container app, dead Python copy — all done, 20/20 tests
pass. Icon set generated today (all 10 sizes, macOS rounded-rect style) — the
archive blocker is gone. `docs/privacy.html` is ready to host. See
`safari/app-store/SUBMISSION.md` for the detailed walkthrough._

## 1. Commit everything

Uncommitted right now: the Xcode/session changes, `safari/app-store/` (submission
docs + `icon-source-1254.png`), the populated `AppIcon.appiconset/`, and
`docs/privacy.html`.

## 2. Enable GitHub Pages (one toggle)

Repo → Settings → Pages → Deploy from branch → `main`, `/docs` folder.

- Privacy policy URL: `https://ssskay.github.io/loose-ends/privacy.html`
- Support URL: `https://github.com/ssskay/loose-ends/issues`

Open the privacy URL once to confirm it renders before pasting it into App Store
Connect.

## 3. Screenshots (only you can do this)

2–3 shots at **2560×1600 or 2880×1800**, from the running app/extension:
the dashboard with a realistic pile of windows grouped, a verdict being set,
the container app landing screen. Tip: full-screen the window on a Retina
display and use ⌘⇧3, or crop ⌘⇧4 shots to exact size.

## 4. Archive → Upload

Xcode: Product → Archive → Distribute App → App Store Connect → Upload.
Signing is automatic (Apple Distribution cert — NOT the Developer ID one; Xcode
handles it). Follow SUBMISSION.md §4 if anything prompts.

## 5. App Store Connect listing

- App name, subtitle, description (windows/tabs triage story)
- Screenshots from step 3
- Privacy nutrition label: **"Data Not Collected"** across the board
- Privacy policy URL + support URL from step 2
- App Review notes: paste from `safari/app-store/app-review-notes.md`
  (the `<all_urls>` justification + test steps)
- Category: Productivity · Price: your call

## 6. Submit for review

Expect days, possibly a rejection→resubmit cycle. Most likely pushback:
`<all_urls>` scope (the review notes pre-answer it) and container-app substance
(already rebuilt to be real). Rejections come with specific reasons — paste them
into Claude Code and iterate.

## Done when

- [ ] Committed + pushed
- [ ] Pages live, privacy URL renders
- [ ] Screenshots taken
- [ ] Build uploaded to App Store Connect
- [ ] Listing complete, submitted
- [ ] ...review queue. Start Chiikawa/Yaha victory laps while you wait.

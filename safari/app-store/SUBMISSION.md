# Loose Ends — Mac App Store submission guide

Everything you need to get Loose Ends from this repo into App Store Connect.
Written 12 July 2026.

- **Team ID:** `AH785WYH3F`
- **Apple ID for submission:** saraxykay@gmail.com
- **App bundle ID:** `me.sarakay.LooseEnds`
- **Extension bundle ID:** `me.sarakay.LooseEnds.Extension` (child of the app ID ✓)
- **Version / build:** `1.0.0` (marketing) / `1` (build)
- **Distribution:** Mac App Store → **Apple Distribution** certificate (not Developer ID)

---

## 1. What's already done in the repo

These are committed in the Xcode project and code — no further action needed:

- [x] **No network / no phone-home.** Audited `manifest.json` + all extension JS.
      Zero `fetch` to the network, zero remote code, on-device storage only. See
      `app-review-notes.md` for the evidence trail.
- [x] **Bundle IDs set** on both targets (app + extension), extension is a child.
- [x] **Development team** set (`AH785WYH3F`) at the project level; both targets
      inherit it. Signing style is Automatic — Xcode will select the Apple
      Distribution cert during Distribute.
- [x] **App Sandbox enabled** on both targets (it already was; confirmed). The
      unused `com.apple.security.network.client` entitlement was **removed** from
      the container app to match the "nothing is transmitted" story.
- [x] **Hardened Runtime enabled** on both targets (harmless for MAS).
- [x] **Versions synced.** `manifest.json` = `1.0.0`; `MARKETING_VERSION` = `1.0.0`
      on every target. No mismatch.
- [x] **Container app is no longer a stub.** `Main.html` now explains what Loose
      Ends is, shows live enabled/disabled status, gives numbered "enable in
      Safari ▸ Settings ▸ Extensions" steps, an open-settings button, and usage
      instructions.
- [x] **Minimum macOS set to 13.0** on both targets — a real floor for this MV3
      / service-worker extension (see former rejection risk #1, now resolved).
- [x] **Leftover localhost/Python copy removed.** The dead `renderPermission`
      screen (which referenced "Terminal / python3 / Automation") and its
      unreachable trigger are stripped from `app.js`. Nothing user-facing in the
      bundle references Python or a server now. (Two internal source-code comments
      still mention the Python origin as architectural history — not user-visible.)

---

## 2. Blockers — status

- [x] **App icon — DONE.** `AppIcon.appiconset/` now has all 10 macOS sizes
      (16→512@2x, i.e. up to 1024×1024). The store icon is derived from the
      1024 (`icon_512x512@2x.png`). **Note on alpha:** these PNGs *do* carry an
      alpha channel, and that is **correct for macOS** — macOS app icons are a
      rounded rectangle with transparent corners. (The "no alpha" rule is an
      **iOS** rule; it does not apply to Mac apps. My earlier note said "no
      alpha" — that was the iOS rule bleeding in; disregard it for this Mac app.)
- [x] **Screenshots — DONE.** Three 2560×1600 shots generated from the live
      dashboard demo and saved to `safari/app-store/screenshots/`:
      `01-topics-clustered.png`, `02-by-category.png`,
      `03-close-settled-window.png`. Upload these as-is. (If you'd rather shoot
      the real installed extension for authenticity, you can replace them later —
      but these are the real dashboard UI on realistic data and are submission-ready.)
- [~] **Privacy policy — READY, needs Pages turned on.** `docs/privacy.html`
      exists; enabling GitHub Pages (done via CLI in this pass if it succeeded —
      see the run log) serves it at
      `https://ssskay.github.io/loose-ends/privacy.html`. Open it once to confirm
      it renders before pasting into App Store Connect.
- [x] **Support URL — DONE (no work needed).** Use
      `https://github.com/ssskay/loose-ends/issues`.

---

## 3. App Store Connect checklist

Create the app record at <https://appstoreconnect.apple.com> → **Apps → +**.
Platform **macOS**, bundle ID `me.sarakay.LooseEnds`, SKU e.g. `looseends-mac`.

### App information
- [ ] **Name:** Loose Ends (must be unique on the store — have a backup like
      "Loose Ends — Tab Triage" ready in case it's taken).
- [ ] **Subtitle** (30 chars): e.g. "Intent-first tab triage".
- [ ] **Primary category:** Productivity.
- [ ] **Content rights / age rating:** answer the questionnaire → 4+.
- [ ] **Copyright:** `2026 Sara Kay`.

### Version metadata
- [ ] **Description.** Draft below in §5 — paste and tweak.
- [ ] **Keywords** (100 chars): e.g. `tabs,triage,safari,productivity,focus,declutter,notes,tab manager`.
- [ ] **Promotional text** (optional, 170 chars).
- [ ] **Support URL** (required): `https://github.com/ssskay/loose-ends/issues`.
- [ ] **Marketing URL** (optional): `https://ssskay.github.io/loose-ends/`.
- [ ] **Privacy Policy URL** (required — the extension accesses browsing data):
      `https://ssskay.github.io/loose-ends/privacy.html` (live once Pages is on).

### App icon (store)
- [x] macOS pulls the **1024×1024** store icon **from the app binary's asset
      catalog** — you do not upload it separately in App Store Connect. The
      AppIcon set is populated, so this is covered by the build.

### Screenshots (required — macOS)
- [x] Three **2560×1600** screenshots are ready in
      `safari/app-store/screenshots/` — topics/clustering, by-category, and the
      "close a settled window" view. Accepted sizes are 1280×800 / 1440×900 /
      2560×1600 / 2880×1800; these are 2560×1600. Just upload them.

### App privacy ("nutrition label")
- [ ] In **App Privacy**, answer **"Do you or your third-party partners collect
      data from this app?" → No.** Loose Ends collects nothing, so you declare
      **Data Not Collected**. (Everything is on-device and never leaves the Mac;
      on-device-only data does not count as "collected.")
- [ ] Keep the Privacy Policy URL consistent with this answer.

### Pricing & availability
- [ ] Set price (Free is simplest) and territories.

### Build
- [ ] After you upload from Xcode (§4), select the `1.0.0 (1)` build on the
      version page. Answer the **export-compliance** question: Loose Ends uses no
      encryption beyond Apple/OS defaults → you can add
      `ITSAppUsesNonExemptEncryption = NO` to the app `Info.plist` to skip the
      prompt each time (optional but tidy).

### Review information
- [ ] Paste the **Notes for Review** from `app-review-notes.md`.
- [ ] Sign-in not required (there are no accounts) — say so.

---

## 4. Archive → Distribute → App Store Connect (step by step)

Prerequisites: you're signed into Xcode with the Apple ID on the
`AH785WYH3F` team (**Xcode ▸ Settings ▸ Accounts**), and the app record from §3
exists (or you'll create it during upload).

1. **Open the project:** `safari/Loose Ends/Loose Ends.xcodeproj`.
2. **Select the scheme** "Loose Ends" and set the run destination to **"Any Mac
   (Apple Silicon, Intel)"** — Archive is disabled while a simulator/specific
   device is selected.
3. **Set the configuration to Release** for archiving (Product ▸ Scheme ▸ Edit
   Scheme ▸ Archive ▸ Build Configuration = Release — it already defaults to
   Release).
4. **Confirm signing:** select the project → each target → Signing & Capabilities
   → "Automatically manage signing" is on and Team = your team. You should see
   App Sandbox listed under Capabilities on both targets.
5. **Product ▸ Archive.** Xcode builds and, on success, opens the **Organizer**
   with the new archive.
   - If Archive is greyed out, the destination is still a specific device — go
     back to step 2.
6. In the Organizer, select the archive → **Distribute App**.
7. Choose **App Store Connect** → **Upload** (not Export).
8. Distribution options: leave **"Upload your app's symbols"** checked; keep
   **"Manage Version and Build Number"** off unless you want Xcode to bump it.
9. Signing: **"Automatically manage signing"** → Xcode provisions the **Apple
   Distribution** cert + App Store profile for both the app and the appex. Let it.
10. Review the summary (bundle IDs, version 1.0.0, entitlements) → **Upload**.
11. Wait for "Upload Successful." The build then shows as **"Processing"** in App
    Store Connect for a few minutes to ~an hour.
12. Back in App Store Connect → your app → the `1.0.0` version → **Build** section
    → **+ / Select build** → pick `1.0.0 (1)` once processing finishes.
13. Fill any remaining metadata (§3), answer export compliance, then
    **Add for Review → Submit for Review.**

**Common upload failures to expect:**
- *"Missing App Icon"* → the empty AppIcon set (blocker above). Fix before archiving.
- *"App sandbox not enabled"* → both targets already have it; only appears if an
  entitlements file gets unlinked.
- *"Invalid bundle — extension identifier must be prefixed with the app id"* →
  already satisfied (`me.sarakay.LooseEnds.Extension`).

---

## 5. Draft store description

> **Loose Ends — intent-first tab triage for Safari**
>
> Too many tabs, and no memory of why half of them are open? Loose Ends reads your
> open Safari tabs, clusters the related ones, and lets you give each a quick
> verdict — read, do, done, dated, or let go — plus a note in your own words. Now
> you can close a crowded window without losing the intent behind it.
>
> • Groups your tabs by topic automatically
> • Verdicts and notes for anything you want to come back to
> • Surfaces duplicates, localhost dev servers, and homepages
> • A calm dashboard that opens right in Safari
>
> Everything stays on your Mac. Loose Ends has no account, no server, and no
> tracking — it never sends your tabs, titles, or URLs anywhere.

---

## 6. Honest rejection-risk assessment

**Overall: low-to-moderate.** The privacy story is genuinely clean, which
defuses the usual Safari-extension objection. The realistic risks, ranked:

1. **Minimum-OS mismatch — RESOLVED.** The deployment target was **macOS 10.14**,
   which cannot run this MV3 / service-worker extension at all (Safari didn't
   support MV3 service workers until ~Safari 15.4 / macOS 12.3, maturing in
   Safari 16.4 / macOS 13.3). It is now set to **macOS 13.0** on both targets, so
   any Mac that can install the app can actually run the extension. No longer a
   risk.

2. **The `<all_urls>` permission.** Reviewers scrutinize broad host access on
   Safari extensions. Your mitigation is strong: **no content scripts**, page
   contents are never read, and the permission is used only to read tab titles/
   URLs on-device. The review note in `app-review-notes.md` states exactly this.
   Expect them to possibly ask "why do you need access to every website?" — the
   answer is ready. Moderate chance they ask, low chance they reject once they
   read it.

3. **Container-app substance.** App Review rejects Safari-extension apps whose
   container window is empty boilerplate. The rewritten `Main.html` now explains
   the product, shows status, and gives enable + usage instructions, which clears
   the common "your app doesn't do enough on its own" bar for this app category.
   Low risk now.

4. **Leftover localhost/AppleScript copy — RESOLVED.** The dead `renderPermission`
   screen that referenced "Terminal / python3 / Automation" has been removed from
   `app.js`, along with its unreachable trigger. Nothing user-facing in the
   bundle mentions Python or a server. (Two source-code comments note the Python
   origin as history — not user-visible, left as developer documentation.)

5. **Icon quality — RESOLVED / non-issue.** The icon set is in place (macOS
   rounded-rect with transparent corners, which is exactly right for a Mac app).
   The iOS "no alpha" rule does **not** apply here. Not a risk.

**What they'll most likely ask about:** the `<all_urls>` host permission and
where tab data goes. Both are answered head-on in the review notes. Have a
one-line reply ready: *"It reads only tab titles and URLs, on-device, to group
tabs; no content scripts, nothing is transmitted."*

**Non-issues:** no accounts/login to test, no in-app purchases, no third-party
SDKs, no encryption to declare beyond OS defaults, no data collection to disclose.

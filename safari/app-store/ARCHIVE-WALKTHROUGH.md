# Archive → Upload → Submit — the never-done-this-before guide

Written for a first submission. Every menu location is spelled out. Where Xcode's
exact wording differs by version, I say what the choice *means* so you can adapt.

Your setup is already good: you're enrolled in the Apple Developer Program, you
have the **Apple Distribution** certificate, and Xcode 16.2 is signed to team
`AH785WYH3F`. So this is mostly clicking.

---

## Part 0 — 60-second pre-check (do this once)

1. Xcode is open with the **Loose Ends** project.
2. Top menu bar (the black bar at the very top of your screen, not inside the
   window) → **Xcode ▸ Settings…** → **Accounts** tab.
3. You should see your Apple ID (**saraxykay@gmail.com**) listed with the team
   **Sara Kay (AH785WYH3F)**. If it's there, close Settings — you're set.
   - If it's *not* there: click the **+** at the bottom-left, choose **Apple ID**,
     sign in with saraxykay@gmail.com. Then close Settings.

That Apple ID sign-in is what lets Xcode hand your build to Apple. The
certificate in your keychain isn't enough on its own.

---

## Part A — Make the Archive

An "archive" is a sealed, release build of your app that Xcode can upload. You
make it from the menu bar, not a button in the window.

1. **Set the destination to "My Mac".**
   Look at the toolbar row at the top of the Xcode *window*. Near the left you'll
   see the scheme and destination — it reads something like **`Loose Ends > My
   Mac`**. If the right half doesn't say **My Mac**, click it and choose **My
   Mac**. (Archive is greyed out if a simulator or a specific test device is
   selected — for a Mac app you want "My Mac".)

2. **Menu bar → Product ▸ Archive.**
   "Product" is in the black menu bar at the very top of the screen. Click it, then
   click **Archive** (near the bottom of that menu).
   - If **Archive is greyed out**: the destination isn't "My Mac" — redo step 1.
     (Also make sure you clicked into the project window first so "Product" refers
     to the app, not a test target.)

3. **Wait.** Xcode builds for release — a minute or three. You'll see "Archiving"
   in the top status bar. Don't touch anything until it finishes.

4. When it's done, the **Organizer** window opens by itself, showing your new
   archive (dated today, version 1.0.0). 
   - If it doesn't pop up, open it manually: menu bar → **Window ▸ Organizer**,
     then pick the **Archives** tab on the left.

---

## Part B — Distribute & Upload

You're now in the Organizer with your archive selected (highlighted) in the list.

1. On the **right side** of the Organizer, click the blue **Distribute App**
   button.

2. A sheet slides down asking how to distribute. Pick **App Store Connect**
   (in some Xcode 16 builds this reads **“TestFlight & App Store Connect”** — same
   thing, that's the App Store path). Click **Distribute** / **Next**.
   - Do **not** pick "Direct Distribution" or "Developer ID" — those are for
     selling outside the App Store.

3. If it asks **Upload vs. Export** → choose **Upload** (Export just saves a file
   to your disk; Upload sends it to Apple). Next.

4. **Options screen** — leave the defaults:
   - ✅ "Upload your app's symbols…" (helps crash reports) — leave checked.
   - "Manage Version and Build Number" — leave **unchecked**.
   Click **Next**.

5. **Signing screen** → choose **Automatically manage signing**. Xcode now creates
   an App Store provisioning profile using your Apple Distribution cert (for both
   the app and the extension). Let it. Click **Next**.
   - This is the step that would fail without Developer Program enrollment — you're
     enrolled, so it just works. It may take 10–20 seconds.

6. **Review screen** — a summary: bundle ID `me.sarakay.LooseEnds`, version 1.0.0,
   the embedded extension, entitlements. Skim it, then click **Upload**.

7. Progress bar → **“Upload Successful.”** Click **Done**.
   - If you get an error here, jump to Troubleshooting below — most are one-line
     fixes and you just click Distribute again.

**What just happened:** your build is now in Apple's system. It shows as
**“Processing”** in App Store Connect for a few minutes up to ~an hour. You can
start Part C while it processes. Uploading also **registered the bundle ID**
`me.sarakay.LooseEnds` for you — which matters for the next step.

---

## Part C — App Store Connect (the website)

This is where you write the listing and press Submit. All the text you need is in
`listing-copy.md` — copy/paste it.

1. Go to **https://appstoreconnect.apple.com** and sign in with
   **saraxykay@gmail.com**.

2. Click **Apps**, then the blue **➕** (top-left) → **New App**.

3. Fill the New App dialog:
   - **Platforms:** tick **macOS**.
   - **Name:** `Loose Ends` (if it says the name is taken, use
     `Loose Ends: Tab Triage`).
   - **Primary Language:** English (U.S.).
   - **Bundle ID:** pick **me.sarakay.LooseEnds** from the dropdown. *(If it's not
     in the list yet, your upload from Part B hasn't registered it — wait a couple
     minutes after the upload finished, reload the page, and it'll appear.)*
   - **SKU:** `looseends-mac` (any unique text; it's just your internal id).
   - **User Access:** Full Access.
   - Click **Create**.

4. You're on the app page. In the left sidebar under the **1.0.0** version, fill:
   - **Description, Keywords, Promotional Text** → paste from `listing-copy.md`.
   - **Support URL:** `https://github.com/ssskay/loose-ends/issues`
   - **What's New** (may be optional for a first version) → from `listing-copy.md`.
   - **App Screenshots:** drag in the three PNGs from
     `safari/app-store/screenshots/`. (macOS screenshots go under the
     "App Previews and Screenshots" area — it accepts 2560×1600, which is what
     these are.)
   - **App Icon:** you do **not** upload one here for macOS — it comes from the
     build. Skip it.

5. **General → App Information** (left sidebar):
   - **Category:** Primary = **Productivity**.
   - **Content Rights, Age Rating:** answer the short questionnaire → 4+.
   - **Privacy Policy URL:** `https://ssskay.github.io/loose-ends/privacy.html`

6. **App Privacy** (left sidebar) → **Get Started** / **Edit**:
   - "Do you or your third-party partners collect data from this app?" → **No**.
   - That yields a **“Data Not Collected”** label. Publish it.

7. **Build:** back on the 1.0.0 version page, scroll to **Build** → click
   **Add Build** / the **➕** and select **1.0.0 (1)**. *(It only appears once
   processing from Part B finishes — if it's not there yet, wait and reload.)*
   - After adding, it may ask an **export-compliance** question: does your app use
     encryption? → **No** (you use nothing beyond Apple's defaults).

8. **Review Information** (lower on the version page):
   - Sign-in required? **No** (there are no accounts).
   - **Notes:** paste the block from `app-review-notes.md` (the `<all_urls>`
     justification + test steps).

9. **Pricing and Availability** (left sidebar): set a price (**Free** is simplest)
   and territories (all).

10. Top-right of the version page → **Add for Review** → then **Submit for
    Review**. If a field is missing, it tells you which — fill it and submit again.

Done. Status becomes **“Waiting for Review.”** Typical wait is 1–3 days. A
rejection isn't failure — it comes with a specific reason; paste it to me and
we fix it.

---

## Troubleshooting (the common ones)

- **"Archive" is greyed out** → destination isn't "My Mac" (Part A step 1), or a
  test target is active. Click the project first, set destination, retry.
- **Upload error: "No profiles for 'me.sarakay.LooseEnds' were found" or signing
  fails** → make sure "Automatically manage signing" was selected (Part B step 5).
  Also check Signing & Capabilities on both targets has your team set.
- **Upload error: missing / invalid icon** → shouldn't happen (the icon set is in
  place and the build compiles clean), but if it does, it names the missing size.
- **Bundle ID not in the New App dropdown** → the Part B upload registers it; wait
  a few minutes and reload App Store Connect. You do not need to create it by hand.
- **Build never shows under "Build" in App Store Connect** → it's still
  "Processing," or Apple emailed you about an issue (check the email tied to your
  Apple ID). Processing can take up to ~1 hour.
- **"An App Store Connect Agreement needs to be accepted"** → first-time only: in
  App Store Connect go to **Business** / **Agreements, Tax, and Banking** and
  accept the free-apps agreement. You can't submit until that's accepted.

---

### The one thing that might genuinely stop you

If this is your very first app ever, App Store Connect may require you to accept
the **Paid/Free Apps agreement** (and, for paid apps, tax/banking info) before it
will let you submit. For a **free** app you just need to accept the free-apps
agreement under **Business ▸ Agreements, Tax, and Banking**. If Submit is blocked
with an agreement message, that's where to go.

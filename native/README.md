# ScoreAtlas for the App Store (the iPad and iPhone app)

This folder turns the ScoreAtlas web app into a real app for iPad and, since version 1.2, iPhone, with [Capacitor](https://capacitorjs.com) 8. The app is
the same web app (copied into `ios/App/App/public/`) in a full-screen web view, plus a little native code
(`ios/App/App/SceneDelegate.swift`) for what only an app can do: open files sent to ScoreAtlas from Files, AirDrop or
Mail, and keep the screen on. The microphone works as on the website; iOS asks for permission the first time, with the
text in `Info.plist` (`NSMicrophoneUsageDescription`).

Everything is already built and kept in git, so a Mac needs only **Xcode**: no Node.js, no Terminal.

## Running it on your iPad (the owner's steps)

**Once:**

1. Get the project onto the Mac. The easiest way is **GitHub Desktop** (free, desktop.github.com): sign in, then
   **File → Clone repository → Atlas619/ScoreAtlas** (the folder may be called `page-turner` or `ScoreAtlas`).
   Later, to get updates, open GitHub Desktop and click **Fetch origin**, then **Pull origin**.
2. On the iPad: **Settings → Privacy & Security → Developer Mode → On** (the iPad restarts; confirm when asked). This
   option appears after the iPad has been connected to Xcode once (step 5), so come back to it if you don't see it.
3. In Xcode: **Xcode → Settings → Accounts → +** → Apple ID, and sign in (your developer account once you have it; a
   plain Apple ID works too, but then the app stops opening after 7 days until you run it from Xcode again).

**Each time:** (GitHub Desktop will list `project.pbxproj` as changed after you pick your Team: that's fine, leave it
uncommitted.)

4. In Finder, open the project folder, then `native` → `ios` → `App` and double-click **App.xcodeproj**. The first
   time, Xcode downloads Capacitor (a minute; you'll see "Fetching" at the top).
5. Connect the iPad with its cable. Trust the computer on the iPad if it asks.
6. In Xcode, click **App** in the left list (blue icon) → **Signing & Capabilities** → **Team**: pick your dad's team
   (the one without "(Personal Team)" after it), and check the Bundle Identifier is `com.atlas619.scoreatlas.app`.
7. At the top of the Xcode window, choose your iPad as the device (next to "App"), then press the **▶ Run** button.
   ScoreAtlas appears on the iPad (ScoreAtlasDev once you've done the steps in "ScoreAtlasDev" below). The first time, the iPad may say the developer isn't trusted: **Settings → General
   → VPN & Device Management → your Apple ID → Trust**.

The App Store app keeps its own library, separate from the website's. To bring your pieces over: on the website,
**Settings → Save a backup**, then in the app **Library → Add music** and pick the backup file (or AirDrop it to the
iPad and choose ScoreAtlas).

## ScoreAtlasDev: your test builds next to the App Store app

What you build with Xcode's **▶ Run** button becomes **ScoreAtlasDev** (its own app ID
`com.atlas619.scoreatlas.app.dev`, the name ScoreAtlasDev, the icon with a teal **DEV** band, Settings → Testing).
**Product → Archive** still makes the App Store app exactly as before (ScoreAtlas, `com.atlas619.scoreatlas.app`, the
normal icon, no Testing). The name and the Testing switch come from the project files in GitHub; the app ID and the
icon are two settings you make once in Xcode, for Run builds only.

**Once (in Xcode, after pulling):**

1. Open **App.xcodeproj**, click **App** (blue icon) at the top of the left list, then under **TARGETS** click
   **App**.
2. Open the **Build Settings** tab and choose **All** and **Combined** just below it.
3. In the search box type **Product Bundle Identifier**. Click the small triangle beside it: it shows **Debug** and
   **Release**. Double-click the **Debug** value and type `com.atlas619.scoreatlas.app.dev`, then press Return.
   **Release** must stay `com.atlas619.scoreatlas.app`.
4. In the search box type **APPICON** (the setting's code name; its title differs between Xcode versions:
   "App Icon", "Primary App Icon Set Name"...). One row appears, under **Asset Catalog Compiler**, with the value
   `AppIcon`. Click its triangle; set **Debug** to `AppIconDev`. **Release** stays `AppIcon`.
5. Open the **Signing & Capabilities** tab. Just under it are **All / Debug / Release**:
   - **Debug**: tick **Automatically manage signing**, Team: your dad's team. The Bundle
     Identifier shows `com.atlas619.scoreatlas.app.dev`; Xcode registers it for that team (a few seconds).
   - **Release**: Team the same, Bundle Identifier `com.atlas619.scoreatlas.app` (no `.dev`).
   Never pick "(Personal Team)", not even for a moment: Xcode would register the `.dev` ID to the personal team and
   your dad's team could no longer use it (it happened with two IDs before). If that ever happens, tell Claude.
6. Check that Run uses Debug: **Product → Scheme → Edit Scheme…** → **Run** → **Build Configuration: Debug**, and
   **Archive** → **Release** (these are Xcode's normal choices).
7. Choose your iPad at the top and press **▶ Run**. ScoreAtlasDev appears next to ScoreAtlas; the App Store app isn't
   touched.

**The project file:** these settings, like your Team, are saved in `project.pbxproj` on your Mac. GitHub Desktop lists
it as changed: leave it unticked and never commit it. Claude never changes that file in GitHub, so pulling can't
conflict with it. If GitHub Desktop ever says it can't pull because of that file, ask Claude before discarding
anything (discarding it would undo steps 3–5).

**The two apps are separate:** each has its own library (pieces, sheet music, markings, setlists, practice history,
kept takes, learned tempo), its own settings, and its own Listen for notes set-up (the first listen in
ScoreAtlasDev takes a little longer once). Settings → Testing and its password are only in ScoreAtlasDev. To copy your
pieces over: **Settings → Save a backup** in one app, then **Library → Add music** with that file in the other. When
you open a PDF from another app, both apps are offered. Run builds aren't speed-optimized like App Store builds, so
note listening (Transkun) can be slower in ScoreAtlasDev.

**It brings itself up to date** (ScoreAtlasDev only, from the build that has this on): when you open it or come back to it,
it looks for a newer version from Claude and downloads what changed. If you haven't touched anything yet it starts with it at
once; otherwise it says so, and the next start uses it (close the app and open it again). A line at the bottom says what changed, and Settings → Testing lists it, with **Check
for updates** and **Use the update now**. So a test build needs Xcode only when the Swift part of the app changes (Claude says
so). If an update doesn't start, open the app once more: it then runs what Xcode built in. Pulling and pressing Run still works.

**Test sessions are saved as you play and sent in the background** (ScoreAtlasDev only): every minute of a Follow is
saved on the iPad, so a session isn't lost if the app closes, the iPad runs out of battery or the app is stopped by
the system; what was saved is sent the next time the app opens. After Stop, the session is handed to the iPad itself,
which keeps sending it with ScoreAtlasDev in the background or closed (Settings → Testing shows how far it got). Swiping
the app away in the app switcher pauses the sending until you open it again; that's all.

## Sending it to the App Store (needs the developer account)

1. In Xcode: device menu → **Any iOS Device (arm64)**, then **Product → Archive**.
2. When it finishes, the Organizer opens. Check the archive's name is **ScoreAtlas** and its identifier
   `com.atlas619.scoreatlas.app` (never `.dev`), then **Distribute App → App Store Connect → Upload**.
3. On appstoreconnect.apple.com: make the app (name ScoreAtlas, bundle ID as in step 6), paste the texts from
   `release/app-store.md`, add screenshots, and pick the uploaded build. TestFlight (in App Store Connect) lets you and
   a few friends try it before you submit it for review.

## For Claude: updating the app

**ScoreAtlasDev alone:** `cd native && npm run build`, commit, `node tools/dev_release.mjs "what changed, in plain words" ["more"]`
(branch `dev-build`: `dev.json` and the files by SHA-256; the web app, the website and the App Store app don't look there). Then
tell the owner what changed. `DevUpdate` in `SceneDelegate.swift` does the rest; its rules are in the comment above it.

The web app is the source; this folder only wraps it. After changing the web app:

```
cd native && npm install && npm run build
```

`npm run build` copies the files the website keeps offline (`../sw.js`'s list, plus licenses) into `www/`
(`copy-web.mjs`) and runs `npx cap sync ios`, which puts them in `ios/App/App/public/`. It also writes the files' fingerprints into `../sw.js`, without which no update of the web app arrives. Commit `../sw.js` and `ios/App/App/public/`
with the change. `node tests/native-sim.cjs` (from the repository root) runs the copied app with stand-ins for
Capacitor. App icon and launch screen: `NODE_PATH="$(npm root -g)" node tools/make_icons.cjs` (from `icons/logo.svg`; `--dev`
makes only ScoreAtlasDev's icon, `AppIconDev.appiconset`). ScoreAtlasDev: `debug.xcconfig` (Debug only) sets
`SA_NAME_SUFFIX = Dev` for Info.plist's `CFBundleDisplayName` "ScoreAtlas$(SA_NAME_SUFFIX)"; `SceneDelegate.swift` turns
Testing on only under `#if DEBUG` with an app ID ending in `.dev`; `node tests/devapp-unit.js` checks that Release
builds stay the App Store app. Background sending of test sessions: the local plugin `plugins/tester-upload` (wired by
`npx cap sync`, like Transkun's; every call refused unless the app ID ends in `.dev`; see
`docs/superpowers/specs/2026-12-18-background-sending-design.md`). Version: `CFBundleShortVersionString` and
`CFBundleVersion` (raise it for each upload) in `ios/App/App/Info.plist`. Don't change `project.pbxproj`: the
owner's Xcode writes their Team into it, and our edits there would conflict with their copy when they pull.

What's set up: iPad and iPhone, all orientations, iOS 15 or later; `Info.plist` has the microphone text, opens PDF,
MusicXML (.mxl, .musicxml) and `.scoreatlas` files (copied in, not edited in place), and declares no non-exempt
encryption (no export compliance question). The fonts are built into the web app (`vendor/fonts/`), so the app's only
network requests are to ScoreAtlas's reader (api.atlas619.com), and only when the pianist asks it to read a PDF.

## After the app ID changed (version 0.6)

The app's ID changed (it is now `com.atlas619.scoreatlas.app`). The project file (`project.pbxproj`) changed with it, so GitHub Desktop
may say your copy has changes in that file (your Team) that conflict. If it does:

1. In GitHub Desktop, right-click `native/ios/App/App.xcodeproj/project.pbxproj` in the Changes list → **Discard
   Changes…** → **Discard Changes**.
2. Click **Pull origin**.
3. Open the project in Xcode again: **App → Signing & Capabilities → Team**: pick your name again. Run.

The iPad then gets ScoreAtlas as a new app (a new ID), next to the old one. Delete the old one (its library doesn't
carry over; use Settings → Backup in the old app first if you want to keep what's in it, then open the backup file in
the new app).

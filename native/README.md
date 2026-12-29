# The iPad and iPhone app

This folder wraps the ScoreAtlas web app as an app for iPad and iPhone, with [Capacitor](https://capacitorjs.com) 8. The app is the same web app, copied into `ios/App/App/public/` and shown in a full-screen web view. A little native code does what only an app can:

- `ios/App/App/SceneDelegate.swift` opens files sent from Files, AirDrop or Mail, and keeps the screen on.
- `plugins/transkun` hears notes with [Transkun](https://github.com/Yujia-Yan/Transkun) on Core ML.
- `plugins/tester-upload` sends test sessions in the background (test builds only).

Everything is built and kept in git, so running the app needs only a Mac with **Xcode**: no Node.js and no Terminal.

## Running it on an iPad or iPhone

**Once:**

1. Clone the repository, for example with [GitHub Desktop](https://desktop.github.com).
2. In Xcode, open **Settings → Accounts**, click **+** and sign in with an Apple ID. With a free Apple ID, the app stops opening after 7 days until it is run from Xcode again.
3. Open `native/ios/App/App.xcodeproj`. The first time, Xcode downloads Capacitor, which takes a minute.
4. In the list on the left, click **App** (the blue icon), then **Signing & Capabilities**. Choose your own **Team**, and enter a bundle identifier of your own if you aren't on the ScoreAtlas team.

**Each time:**

5. Connect the device with its cable and trust the computer if it asks. The first time, also turn on **Settings → Privacy & Security → Developer Mode** on the device. The option appears once it has been connected to Xcode.
6. Choose the device at the top of Xcode's window and press **▶ Run**.
7. If the device says that the developer isn't trusted, open **Settings → General → VPN & Device Management**, tap the Apple ID, then **Trust**.

Xcode writes the team into `project.pbxproj`. Leave that change uncommitted, so that pulling updates never conflicts with it.

The app has its own library, separate from the web app's. To move pieces over, use **Settings → Save a backup** in one and **Library → Add music** with that file in the other.

## ScoreAtlasDev: test builds next to the App Store app

Builds made with **▶ Run** are called **ScoreAtlasDev**, and **Product → Archive** makes the App Store app. The name comes from `ios/debug.xcconfig`, which only Debug builds read. Two more settings give the test build its own app ID and icon, so that both apps can be installed side by side. They are made once in Xcode, for Debug only, and stay on that Mac:

1. Click **App** (the blue icon), then **App** under **TARGETS**, then the **Build Settings** tab with **All** and **Combined** chosen.
2. Search for **Product Bundle Identifier** and open its triangle. Set **Debug** to `com.atlas619.scoreatlas.app.dev` (or your own ID with `.dev` at the end). **Release** stays as it is.
3. Search for **APPICON**. Set **Debug** to `AppIconDev`. **Release** stays `AppIcon`.
4. In **Signing & Capabilities**, choose the team for Debug and for Release. Xcode registers a new app ID to the first team it is used with, and another team can't use it afterwards.
5. In **Product → Scheme → Edit Scheme…**, check that **Run** uses Debug and **Archive** uses Release. These are Xcode's normal choices.

The two apps don't share anything: each has its own library and settings. Run builds aren't optimized for speed, so note listening can be slower in them.

**Updates by itself.** ScoreAtlasDev looks for a newer version of the web part on the branch `dev-build`, downloads what changed, checks every file, and uses it at the next start. **Settings → Testing** shows what changed. Only changes to the Swift code need Xcode. `node tools/dev_release.mjs "what changed"` puts the current web app on that branch. The rules are in the comment above `DevUpdate` in `SceneDelegate.swift`.

**Test sessions.** With a password set in **Settings → Testing**, each Follow session (the sound, what the app showed, and the sheet music) goes to a private test box on the reading server (see [server/README.md](../server/README.md)). It is saved every minute and sent in the background. The App Store app and the website never do this.

## After changing the web app

```bash
cd native && npm install && npm run build
```

This copies the files listed in `../sw.js` into `www/` (`copy-web.mjs`), writes their fingerprints into `../sw.js`, and runs `npx cap sync ios`, which puts them into `ios/App/App/public/`. Commit `sw.js` and `ios/App/App/public/` together with the change. Without the new fingerprints, no update of the web app reaches anyone.

- `node tests/native-sim.cjs` runs the copied app with stand-ins for Capacitor.
- `node tests/devapp-unit.js` checks that Release builds stay the App Store app.
- `node tools/make_icons.cjs` makes the app icons and the launch screen from `icons/logo.svg`. With `--dev` it makes only the test app's icon.

The version is in `ios/App/App/Info.plist`: `CFBundleShortVersionString`, and `CFBundleVersion`, which goes up with every upload.

## What is set up

- iPad and iPhone, every orientation, iOS 15 or later.
- `Info.plist` has the texts for the microphone and the camera, and opens PDF, MusicXML (`.mxl`, `.musicxml`) and `.scoreatlas` files.
- The fonts are part of the app (`vendor/fonts/`). The App Store app only contacts the ScoreAtlas reader (api.atlas619.com), and only to have a PDF, or the bar numbers printed on its pages, read.

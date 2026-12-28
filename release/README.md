# Getting ScoreAtlas onto the App Store

Everything written so far for the release, and what's left. The app will launch free.

## Ready

- `app-store.md`: name, subtitle, description, promotional text, keywords, category, age rating, what's new, the
  microphone permission text, the App Privacy answers (since 0.6: User Content, not linked to you, for the reader),
  notes for Apple's reviewer and a list of the screenshots. All within Apple's length limits.
- Screenshots: `screenshots/` (10, iPad 13-inch size) and `screenshots/iphone/` (5), made by `tools/make_screenshots.cjs` from a
  public-domain Chopin edition.
- Website (live): https://atlas619.com, with privacy (https://atlas619.com/privacy.html), support, terms and open-source pages (`site/`, written by `tools/make_site_pages.py`; the web app's own addresses for the first two lead there).
- The music reader: `server/` (Audiveris on the rented server; owner's steps in `server/README.md`).
- In the app: a first-launch tour, Settings (page-turn timing, highlight, tap to turn, appearance, open-source
  licenses) and Help; no test labels or version tag in the top bar; Check my notes marked Beta.
- Accessibility: `tests/a11y.cjs` (axe-core, WCAG 2.1 A and AA) passes on every main screen, light and dark.
- Speed: `tests/speed.cjs` with the CPU slowed 4x and 6x (a stand-in for older iPads): listening keeps up, page turns
  under 0.15 s, first launch with the sample ready in about 8–13 s.
- App icons: `icons/`, including `icon-1024.png` for the App Store (no transparency), drawn from `icons/logo.svg` by `tools/make_icons.cjs`,
  which also fills the iPad app's icon and launch screen.

## The iPhone (from version 1.2; the owner, 2026-12-25)

- **Once, in Xcode, before the archive:** click **App** in the left list (blue icon), under TARGETS **App**, tab **General**, **Supported Destinations**: it lists iPad;
  press **+** and choose **iPhone** (this is `TARGETED_DEVICE_FAMILY` in `project.pbxproj`, which Claude never edits). Run on the iPhone once: scan, follow, send a piece to the iPad.
- **There is no way back:** Apple doesn't accept an update that runs on fewer devices than the version before (Technical Q&A QA1623).
- **App Store Connect** then asks for iPhone pictures too: at least one of 1206 × 2622 (iPhone with Dynamic Island, medium display); ours are in `screenshots/iphone/`.
- Since 1.2 is out (2026-12-26) the website's front page says "for iPad and iPhone" (`site/index.html`).
- Checked for every release: GitHub's Macs compile the app for both and start it in both simulators (`docs/testing.md`, `native REF`).

## Still to do

0. ~~The server and the domain~~: done (Hetzner CX23 in Helsinki, atlas619.com at Cloudflare), checked live.
1. ~~Apple Developer account~~: done.
2. **Try the packaged app on the iPad** (`native/README.md`: GitHub Desktop, open `native/ios/App/App.xcodeproj`,
   pick the team, Run). Check: the microphone permission prompt, the Bluetooth pedal, Apple Pencil, pinch to zoom,
   opening PDFs and MusicXML from Files and AirDrop, Check my notes (speed on the iPad's graphics chip), Hear the
   music, Edit pages, holding a bar (I'm here), talking while following, and that the library survives restarts.
3. ~~Set the version to 1.0~~: done (Info.plist 1.0, **build 18**, 2026-12-04: following keeps several guesses alive;
   Settings → About says 1.0). Builds 16 and 17, uploaded earlier as 1.0, were renumbered 0.8.0.2 and 0.8.0.3
   (pre-launch); build 18 replaces them as 1.0: in App Store Connect, pick build 18 for version 1.0 (if 16 or 17 is
   already waiting for review, remove it from review first). If App Store Connect has a draft version with another
   number (1.0.1, 1.1, 1.2), change its number to 1.0 there (or delete it) before attaching the build.
4. ~~Fill in App Store Connect~~: done (2026-12-08/09; build 18 uploaded from Terminal with `xcodebuild -exportArchive`
   because Distribute App did nothing). For the record: create the app (bundle ID `com.atlas619.scoreatlas.app`), paste the texts from
   `app-store.md`, upload the 10 screenshots from `screenshots/` (in the order listed in `app-store.md`), answer the privacy (see `app-store.md`) and age (4+)
   questions, set the price to Free, upload the build from Xcode (Product →
   Archive → Distribute App), and submit for review (usually a day or two).
5. **Optional: TestFlight** first, to let a friend or teacher try the build before the public release.
6. **The server must be running** during Apple's review (the reviewer may try Read the music).
7. Done (2026-12-09): live at https://apps.apple.com/us/app/scoreatlas/id6844851225; the website, support page and
   README link to it.
8. The Mac helper (`mac/`) is no longer needed now that the app reads music itself; it stays in the project but is no
   longer mentioned in the app or the support page.
9. Done (live since 2026-12-17): **version 1.1, build 37** (owner, 2026-12-15: "The upload is called 1.1"; everything since 1.0:
   the development versions numbered 1.1 to 1.2.7 were never uploaded, and together with the four additions of
   2026-12-15 (version 1.1, pieces read again with the new reader, the What's New page, Listen for notes on by default)
   they are this one update). Checked on 2026-12-15 against the app: the description (with the features since 1.0,
   "you need it- a little" fixed) and What's New in `app-store.md` (the same as the app's own What's New page), the
   privacy answers (the same data type and purpose; pieces already read are sent once more when the reader improves),
   the screenshots (see `app-store.md`), the website and its privacy, support, terms and open-source pages, Help and
   the tour, and every test. In App Store Connect: a new version 1.1, paste the description and What's New, pick build
   37, submit. Releases after this one are numbered from the App Store's 1.1. Upload from Xcode as at 1.0 (if Distribute App does nothing, `xcodebuild -exportArchive` from
   Terminal), always with the paid team (not the Personal Team) selected.
10. Done (live since 2026-12-26): **version 1.2, build 38**, for iPad and iPhone, with new pictures and the new icon. Same privacy answers as 1.1.
11. **Version 1.3, build 39** (owner's yes, 2026-12-28): the timer, Pause and flat scans of curled pages. In App Store Connect: a new version 1.3, What's New and the reviewer notes from `app-store.md`, all pictures new
   (the bar at the bottom shows the time and Pause); description, keywords, subtitle and privacy answers as in 1.2. On the web before the App Store this time.

## Done since the groundwork

- Backup and restore (Settings → Backup), and sharing a setlist with its music (versions 0.4.2 and 0.5.1).
- Wrong-note detection (0.5), trouble spots, hands separately, hear the music, page tools, stamps and text notes
  (0.5.1); pinch to zoom and kept takes (0.5.2).
- Launch polish (0.5.4.2): What's new and the version tag removed (What's New back in 1.1, at the owner's request), Beta label, licenses in Settings, accessibility
  fixes, the sample's sheet music fixed (its bar boxes were wrong), speed check, final texts and screenshots.
- Read the music for me (0.6): the reading server (`server/`, Audiveris 5.9.0 in Docker, Caddy HTTPS, setup and
  self-updating scripts), the app side (`reader.js`: permission card, progress in the Piece panel and library, sheet
  music added when ready, carries on after a restart), the website (`site/`), privacy/support/terms/open-source
  pages, app ID `com.atlas619.scoreatlas.app`.
- Readings of hard scans and printed bar numbers (0.6.2): the server straightens curved pages and evens out the ink
  before reading; the app reads the bar numbers printed on the pianist's pages; pages turn during rests at a page's end.
- Following (0.7–0.8): Learn from my playing, talking ignored, I'm here (hold a bar), picking up where you left off,
  run-throughs, misread notes corrected from your playing (strictly); pencil marks taken out before reading.
- 0.8.0.2–0.8.0.3: calibration (tried in 0.8) removed; fixes from a whole practice session (rest turns on two-piano
  scores, stuck following, boxes on badly read pages).
- 1.2.1 to 1.2.7 (builds 23 to 36, 2026-12-11 to 12-15; development versions, uploaded together as the App Store's 1.1,
  build 37): bars read too long
  fitted to the meter; the notes vouch for the place; your tempo learned from your playing, and tried at other tempos
  when a session doesn't show it; false ending brackets ignored; restarts from the top found faster and D.S. al Coda
  followed; a missed turn after a jump fixed; near copies of a passage recognized by notes; steadier performances by
  notes; a library bug fixed; the copy of a passage on the page showing kept when the same music is written elsewhere too (1.2.7). The reader (server, Readers 11 to 13): fifteen fixes to Audiveris.
- 1.2 (build 22): following by notes (Settings →
  Listen for notes, beta): in the iPad app Transkun (MIT) listens on the Neural Engine through Core ML (the app's own
  plugin, `native/plugins/transkun`: Xcode fetches nothing new, the model is inside it); in Safari Basic Pitch. The
  first time Follow listens for notes, Core ML prepares the model for the iPad (a few seconds, once).
- 1.1.2 (build 21; builds 19 (1.1) and 20 (1.1.1) only if they weren't sent: send 1.1.2 instead): what it
  learned from your playing can now overrule the tracker when they clearly disagree (finding the pianist again after a
  restart in a passage practiced before).
- 1.1.1 (build 20): a scroll bar under the music
  for long pieces (slide along it: a picture of each page with its bars and bookmarks; let go to go there).
- 1.1 (build 19): Learn from my playing looks back over each session with hindsight and keeps the
  passages it is sure of; following then listens for the pianist's own playing there beside the sheet music (on the
  owner's Schumann recordings about +1 to +4 points of the right bar, more with more practice recorded).
- 1.0 (build 18, live): following keeps several guesses about where you are alive and moves only when one
  clearly wins (on a 43-minute practice recording the right bar 58.7% → about 65% of the time), and every document checked
  against the app.

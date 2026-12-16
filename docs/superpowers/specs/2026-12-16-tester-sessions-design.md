# Test sessions sent to Claude (tester builds only): design

**Status:** approved by the owner (2026-12-16).

## Why
The owner tests new versions on their iPad, installed from Xcode. Today Claude learns how a test went from Voice Memos
and the owner's description. The owner wants each Follow session sent by itself, with the recording and what the screen
showed, so Claude can see exactly where following went wrong and use it as feedback.

## Goals
- After Stop, every Follow session of at least 20 s is sent without the owner doing anything: the sound, a record of
  what the app showed, and a picture of the screen at the moments that matter.
- Claude can list, fetch and delete these sessions from a cloud session, and replay them through the follower.
- Only in builds installed from Xcode. The App Store version and the website never send anything.

## Non-goals and anti-goals
- No screen video (the owner chose "record plus pictures").
- Not for other users, ever. A test feature showing up in the App Store build would be a failure even if it worked.
- Nothing private in the public repository: no passwords, no recordings.
- No new permission prompts on the iPad.

## Approaches considered
1. **Record plus pictures, sent to our own reading server** (chosen by the owner, 2026-12-16): a timeline of what the
   app showed, a picture at each page turn, and the session's sound, uploaded to a private "test box" on api.atlas619.com.
   Small (about 40 MB for 20 minutes, mostly the sound), exact to a tenth of a second, no prompts.
2. Screen video (ReplayKit): an iPad permission prompt every session, hundreds of MB, and the highlighted bar has to be
   worked out from the picture. Not chosen.
3. Sent to the owner's Google Drive: the app would need a Google sign-in. Not chosen: the server is ours, already
   running, and reachable from Claude's cloud sessions.

## Design

**Turning it on (tester builds only).** The iPad app's Swift code knows whether it was built by Xcode's Run button
(`#if DEBUG`); it tells the web app at start (the existing `scoreAtlas` message: `{ ready, testerBuild: true }`). Only
then does Settings show a **Testing** group: "Send my sessions to Claude" (on), the test password, and the last
session's status ("sent 3 min ago", "waiting for Wi-Fi"). A browser or an App Store build never gets `testerBuild`, so
the group and the sending code never run there.

**What is sent, per session** (Follow, both kinds of sheet music or taught, at least 20 s of playing):
- **Sound:** the session's recording (the app already keeps it: 16 kHz, 16-bit, up to 30 minutes).
- **Timeline, every 0.1 s:** page(s) showing, bar highlighted, the follower's state (sure, unsure, searching, lost), its
  place, and with Listen for notes the notes heard and where the notes pointed.
- **Events:** every page turn with its reason (automatic, a rest turn, the pianist's pedal or tap, a page they flipped
  to, a jump), Stop, "I'm here" holds, loops.
- **Pictures** (JPEG, about 900 px wide, the page as on screen with the highlight): when Follow starts, at every page
  turn, and whenever the pianist turns the page themselves (a sign the app may have been wrong).
- **Context:** the piece's name and key, the sheet music it followed (the MusicXML and options), settings, the app's
  version and build, the iPad model, the recognizer (Transkun or Basic Pitch) and its speed.

**Sending.** After Stop, it's packed and uploaded in the background in pieces of about 8 MB. If there's no internet, it
waits and tries again the next time the app opens (at most the last 5 sessions are kept waiting, then the oldest is
dropped). Sending never slows following: it waits while Follow is running.

**The test box on the server** (`server/reader.mjs`, new routes under `/v1/test/`): upload pieces, finish a session,
list sessions, fetch a file, delete a session. Every call needs the **test password** in a header. The password is set
once, the first time the owner types it into the app; the server keeps only its fingerprint (a hash) in its data
folder, so nothing secret is in the public repository. Limits: 2 GB in total, sessions deleted after 14 days or when
Claude has fetched and saved them, about 60 MB a session. Readings go on as before; uploads are light work for the
2-core server.

**Claude's side.** The same password is saved as this environment's network secret for api.atlas619.com (the owner
types it into a secure form once; it's never pasted in chat). A small tool lists new sessions, downloads them to the
scratchpad, copies them to the Drive "ScoreAtlas/Recordings" folder, deletes them from the server, and replays them
through the follower to compare with what the app showed. Claude checks for new sessions when the owner says they've
tested (or in the hourly task, when it's running).

**Storage (owner, 2026-12-16):** "make sure that after you're done using the uploaded session, you either move it into my
drive or somewhere else to free up space in the cloud, or you can delete it." Claude's choice: every session is kept
in the owner's Drive (`ScoreAtlas/Recordings/Tester sessions`), because real sessions are the best test material later,
then deleted from the server at once. The sound goes to Drive losslessly as FLAC (about half the WAV), split into
parts under the connector's 7.5 MB limit; the rest (timeline, events, pictures, context) as one more part. About
20 MB of Drive a 20-minute session. Nothing stays on the server after Claude has saved it.

**Privacy.** Only the owner's own playing, from builds only they install. The App Store privacy answers don't change:
the App Store build never sends anything. The repository stays clean of recordings and passwords.

## Calls made by Claude (the owner can change any of them)
- Our server rather than Drive; one password typed once in the app and once in a secure form.
- 20 s minimum per session; pictures at start, at every turn and at every manual turn; no note box after Stop (tell
  Claude in chat instead).
- 14 days / 2 GB limits; on by default in tester builds, with a switch.

## Owner steps (once)
1. Choose a test password (any long phrase).
2. In the iPad app built from Xcode: Settings → Testing → type it.
3. When Claude asks, type the same password into the secure form that appears in the chat.

## Left to the builder
The upload format (a small JSON manifest plus files), exact timeline fields, picture size and quality, retry timing.
Tests: a unit test for the timeline; a browser test with a stand-in tester flag and a local server (session sent after
Stop, waits offline, sent after a reload, nothing sent without the flag); server tests (password, limits, delete);
native-sim checks that a release build never shows the Testing group.

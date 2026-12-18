# Test sessions saved as you play, sent in the background

Date: 2026-12-18. Owner's request (after a 30-minute session never reached the test box): "make it so that the
recordings upload even when the app is not on", and a bigger limit for long sessions. Tester builds (ScoreAtlasDev)
only; nothing changes for the App Store app or the website.

## Why the 30-minute session was lost

A session was built and saved only at Stop: the whole sound joined into one WAV in memory (about 58 MB for 30 minutes,
next to the recorder's own copy and the Listen back copy), then stored as one IndexedDB record of about 90 MB. Any
failure there (memory, storage, the app stopped by the system or closed while following, the page reloaded) lost the
whole session silently: the error was only written to the console. Tonight's session never reached the send queue.

## What changes

1. **Saved as you play** (`engine/testsession.js` `flush`, app `saveTape`): at the start (sheet music, context) and every
   minute of playing (`TEST_SETTINGS.flushEvery` 60 s) the tape hands over what's new: the sound since the last save as
   a new part (`sound.wav.001` starts with a WAV header whose sizes are left open; `tools/tester_fetch.mjs` fills them in
   after joining), the pictures taken since, and session.json again. At Stop only the last minute and session.json are
   left. The recorder keeps whole seconds as single arrays (not one small array per audio block) and gives `slice()`.
2. **One record per file** (`tester.js`): `tester|<id>|<name>` per file, `tester|<id>` lists sizes (and, once finished,
   the manifest), `tester|open` lists sessions still being recorded. A session left open (the app closed, crashed or
   was stopped while following) is finished at the next start with what was saved (`recover`; its session.json says
   `finished: false`) and sent. Sending re-saves only the small header after each file.
3. **Errors shown**: a session that couldn't be saved says so in Settings → Testing (out of room, or the error).
4. **Test box** (`server/testbox.mjs`): a session may hold 250 MB (was 100). `POST …/done?wait=1` with files still
   missing keeps the manifest waiting (202, `pending.json`); the PUT that brings the last file lists the session. So
   files may arrive in any order. Without `wait=1` the old answer (409) stays.
5. **Background sending** (`native/plugins/tester-upload`, a local Capacitor plugin like Transkun's, wired by
   `npx cap sync`; `project.pbxproj` untouched): `status`, `add`, `submit`, `setKey`. The page hands each finished
   session's files over (base64, one at a time, while idle) and submits it; iOS uploads them with a background
   URLSession (`<app id>.tester-upload`), the manifest with `?wait=1`, so they go on with the app in the background,
   suspended or closed by the system. A force-quit cancels them until the app opens again, when they are scheduled
   again. Network failures and server errors are retried a minute later; 400/403/413 wait (a new password through
   `setKey` retries). Every call is refused unless the app ID ends in `.dev`, so the App Store app never creates the
   session. Without the plugin (the website, the browser tests) the page sends as before.
6. **What moved the follower** (follower `moveTo(j, why)`, `lastMove`): each jump is in session.json's events as
   `move` with its cause (lookup…, belief…, check…, notes…, here) and the bars and pages from and to.

## Not done

- No `handleEventsForBackgroundURLSession` in the app delegate: uploads finish in the system either way; the app learns
  about them the next time it opens.
- Never compiled here (no Xcode): the owner's next Run is the real test. `tests/tester.cjs` covers the page's side with a
  stand-in plugin.

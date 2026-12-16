# Tester sessions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In builds installed from Xcode only, every Follow session of 20 s or more is sent after Stop to a private
test box on the reading server: its sound, a timeline of what the app showed, events, and pictures of the screen.

**Architecture:** a pure module records the session (`engine/testsession.js`); a browser module queues the package in
IndexedDB and uploads it (`tester.js`); the server stores it behind a password (`server/testbox.mjs`); the Swift app
switches it on only in Debug builds; a Node tool lets Claude list, fetch and delete sessions.

**Tech Stack:** plain ES modules, Node's http, IndexedDB via store.js, Swift (`#if DEBUG`).

**Spec:** `docs/superpowers/specs/2026-12-16-tester-sessions-design.md`

## Global Constraints
- The App Store build and the website never send anything: the feature runs only after `window.scoreAtlasTester(true)`,
  which only Debug builds of the iPad app call.
- Nothing secret in the repository: the server keeps only a SHA-256 of the password (set on first use, at least 12 characters).
- Sending never runs while `mode !== "idle"`; following is never slowed.
- Server limits: a file at most 12 MB, a session at most 100 MB, all sessions at most 2 GB, sessions older than 14 days deleted.
- App queue: at most 5 sessions waiting; the oldest dropped.
- No version change (nothing user-facing); `project.pbxproj` untouched; sw.js cache bumped (new files in its list).

## Review Focus
- No password typed yet: sessions wait in the queue, the status says "Type the test password".
- Wrong password (box claimed with another): status says so, the session stays queued.
- Offline at Stop: queued; sent after a reload once online.
- A session shorter than 20 s, or Teach/Hear/replay: nothing kept.
- The 30-minute recorder limit: the sound part stops there; the timeline still covers the whole session.

---

### Task 1: Session tape (engine/testsession.js)
**Files:** Create `engine/testsession.js`; Test `tests/testsession-unit.js`.
**Produces:** `class SessionTape { constructor(context); sample(t, s); event(t, kind, data); picture(t, why, bytes); package({ samples: Int16Array, rate, startTime }) → { id, manifest, files: [{ name, bytes }] } }`;
`wavBytes(int16, rate) → Uint8Array`; `splitParts(name, bytes, max = 8e6) → [{ name, bytes }]` (names `sound.wav.001`…).
Timeline is columnar (`t`, `page`, `bar`, `status`, `pos`) at 0.1 s; `manifest.files` lists every file with its size.
- [ ] Tests: columns line up; parts rejoin to the same bytes; WAV header (44 bytes, rate, length); pictures named `pic-<n>-<why>.jpg`.
- [ ] Implement; run `node tests/testsession-unit.js`; commit.

### Task 2: Test box on the server (server/testbox.mjs)
**Files:** Create `server/testbox.mjs`; Modify `server/reader.mjs` (route `/v1/test/`, CORS PUT + `X-ScoreAtlas-Test`), `server/README.md`; Test `tests/testbox-server.mjs`.
Routes (all need header `X-ScoreAtlas-Test`): `PUT /v1/test/sessions/:id/files/:name`, `POST /v1/test/sessions/:id/done`
(manifest JSON), `GET /v1/test/sessions`, `GET /v1/test/sessions/:id/files/:name`, `DELETE /v1/test/sessions/:id`.
Storage `DATA/test/` (kept across restarts), key fingerprint `DATA/test/key`.
- [ ] Tests: no password 401; first password claims (≥ 12 chars, else 400); another password 403; upload, done, list,
      fetch identical bytes, delete; a session not done isn't listed; limits (13 MB file 413); bad names 400.
- [ ] Implement; run `node tests/testbox-server.mjs` and `node tests/reader-server.mjs`; commit.

### Task 3: Queue and upload in the app (tester.js) and wiring in app.js
**Files:** Create `tester.js`; Modify `app.js`, `index.html` (Settings → Testing group, hidden), `sw.js` (list, cache v35); Test `tests/tester.cjs`.
**Consumes:** Task 1's `SessionTape`, Task 2's routes.
`Tester` keeps `tester|queue` (ids) and `tester|<id>` ({ manifest, files }) with store.js; `send()` uploads one session
at a time when online and idle, deletes it from the queue after `done` succeeds; status text for Settings.
app.js: `window.scoreAtlasTester(on)` shows the group; during Follow a 0.1 s sampler, events for turns (turnLog's how),
I'm here and Stop; pictures (the stand drawn with its pages, markings and highlight, 900 px JPEG) at start, at each
turn (0.6 s after) and at each turn the pianist makes; `keepRecording` hands the tape and the recorder's Int16 chunks to
`tester.keep()` when ≥ 20 s.
- [ ] Browser test with a local reader.mjs and the Warm-ups recording through the fake microphone: nothing sent and no
      Testing group without the flag; with the flag and a password, a session arrives with sound parts, timeline,
      pictures and manifest; offline → queued, sent after a reload; wrong password → stays queued.
- [ ] Implement; run the test, long-text, a11y, run-tests; commit.

### Task 4: The iPad app switches it on in Debug builds
**Files:** Modify `native/ios/App/App/SceneDelegate.swift`; rebuild `native/ios/App/App/public` (`npm run build`); Test `tests/native-sim.cjs` (no Testing group without the flag).
- [ ] On `ready`, `#if DEBUG` evaluate `window.scoreAtlasTester && window.scoreAtlasTester(true)`.
- [ ] Rebuild, native-sim; commit.

### Task 5: Claude's fetch tool
**Files:** Create `tools/tester_fetch.mjs` (`list`, `get <id> <dir>` rejoins the sound to `sound.wav`, `delete <id>`; password from `SCOREATLAS_TEST_KEY` or the proxy-injected header).
- [ ] Test against a local server from Task 2's test; commit.

### Task 6: Release
- [ ] Every test that touches the app (units, browser tests incl. long-text, a11y, native-sim, reader-server); CLAUDE.md
      (status, code, testing), server README; merge to main; check the live server after its deploy (`/v1/test/sessions` → 401).

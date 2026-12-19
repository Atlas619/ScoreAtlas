# One Follower Implementation Plan (stages 1–3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One probability estimate over (place, tempo) that weighs sound, notes, a fitted pianist model and the pianist's
own flips, judged against today's follower in the lab and then run silently beside it in ScoreAtlasDev.

**Architecture:** A pure engine module `engine/onebelief.js` (`OneBelief`) keeps the estimate; `engine/oneshow.js`
(`OneShow`) turns it into the page and bar to show. Stage 1–2 run both in the lab by replaying recordings through today's
`Follower` and feeding `OneBelief` the same search rows and note costs (captured, not recomputed). Stage 3 runs them
inside tester builds only, recording what they would show next to what the app showed. Stages 4–5 (taking over pages,
then the bar; removing old rules) get their own plan once stage 3's numbers are in.

**Tech Stack:** plain ES modules (Node and the browser), the repo's tests (node scripts, Playwright), the lab's replay and
judge tools in the scratchpad (`ts3/fm7.mjs`, `ts3/rjudge.sh`, `tsjudge.mjs`, `owner/harness*.sh`, `ab/runf.sh`).

**Spec:** `docs/superpowers/specs/2026-12-19-one-follower-design.md`

## Global Constraints

- `engine/` stays free of browser APIs (runs in Node).
- Nothing private in the repository: recordings, transcriptions, readings, answer keys, tester data and fitted-on-them
  intermediate files stay in the scratchpad and Drive. Only fitted numbers (a few dozen constants) go into the repo.
- Ship rule (owner): "A change ships only if it helps on the big database and doesn't hurt on my recordings"; judged on
  three tempo seeds (base, +0.01, −0.01), pooled; twins judged with twin-strict or twin-lenient keys; EOA verses with
  either-verse keys.
- Anti-goals (spec): no page turn later than today in run-throughs; no page change while the pianist plays steadily on
  the page showing; no more work than following uses today (6x slower CPU: following busy about 3%, longest task
  ≤ 0.2 s; `tests/speed.cjs`).
- Nothing changes on screen for anyone in stages 1–3 (stage 3 records only, tester builds only).
- Never edit `native/ios/App/App.xcodeproj/project.pbxproj`; a web-file change bumps the `sw.js` cache and rebuilds
  `native/ios/App/App/public/`.
- Fit and test sets are kept apart: fit on the Schumann tester sessions and Schumann memos; check on the EOA memos and
  the public set (whose restarts are random, so a model of the owner's habits can't overfit to them).

## Review Focus

1. **Taught sections mixed with sheet music, or several sections** (`lesson.startOf`, the searcher's `first`): moves and restarts never cross a
   section boundary; a taught lesson has no `played`/bars, so the pianist model falls back to seconds
   (back 2–15 s instead of back 1–8 bars). Test in Task 1 (`taught-only lesson`).
2. **Very long pieces** (the Henle: about 6 000 coarse places × 5 tempos): one update must stay under 2 ms in Node here
   (about 12 ms at 6x on an old iPad). Test in Task 1 (`henle-size update time`).
3. **Long silence or talking**: no motion and no evidence when nothing was played (`frames = 0`, speech frames not
   counted); the estimate must not drift or decay into the floor. Test in Task 1 (`silence keeps the estimate`).
4. **Partner and one-hand lessons** (both parts, one hand): the shadow is built from whatever lesson the follower uses,
   and is rebuilt when the follower is replaced. Test in Task 5 (`shadow follows the follower's lesson`).
5. **Rows of all-equal or zero cost** (start, quiet room, background 0): no NaN, the estimate falls back to its prior.
   Test in Task 1 (`flat and zero rows`).

---

### Task 1: `OneBelief`, the estimate over (place, tempo)

**Files:**
- Create: `engine/onebelief.js`
- Test: `tests/onebelief-unit.js`

**Interfaces:**
- Consumes: a flattened lesson (`flatten()` in follower.js: `pageAt`, `played`, `startOf`, `order` and `layout` when
  there; a bar starts a line when its `layout` box is lower on the page than the previous bar's, or on a new page; with
  no layout, every 4 bars) and the follower's `Searcher` (`coarse.length`, `endFrame`, `first`, `factor`,
  `coarse.sound`).
- Produces:
  - `export const ONE_SETTINGS` — `{ tempos: [0.5, 0.71, 1, 1.41, 2], spread: 0.15, tempoStep: 0.05, stay: 0.1,
    back: [w1..w8], lineStart: w, prevLineStart: w, pageStart: w, pieceStart: w, restartMemory: w, floor: 1e-4,
    pauseBoost: 8, flipWeight: 20, tauSound: 0.1, tauNotes: 0.05 }` (move weights per update while playing; after a
    pause the jump weights × `pauseBoost`). Initial values from today's `belief.js` / `notebelief.js`; Task 4 fits them.
  - `new OneBelief(searcher, lesson, settings = ONE_SETTINGS)`
  - `update({ frames, row, background, notes = null }) -> { coarse, frame, conf, tempo }` — `frames`: playing frames
    since the last update (0 = nothing played: no motion, no evidence); `row`/`background`: the sound search's cost
    per coarse place; `notes`: `{ row, lowest }` from the note matcher when a look came in.
  - `pause()` (the next update uses the jump weights × `pauseBoost`), `flip(page)` (mass on that page ×
    `flipWeight`, then a pause), `tellPlace(coarse)` (all mass near it), `pageMass() -> Map(page -> share)`,
    `massNear(coarse, seconds = 2) -> share`.

- [ ] **Step 1: Write the failing tests** in `tests/onebelief-unit.js` with a synthetic lesson of 3 pages × 12 bars,
  4 bars a line, 8 coarse places a bar, page 3 a written copy of page 1 (built from the same template as
  `tests/copycont-unit.js`), and rows that are 0.2 at the true place and 1 elsewhere (background 1):
  - `forward at the tempo`: true place moving 8 places a second for 10 s → estimate within 1 bar of it, `tempo` 1.
  - `twice as fast`: moving 16 a second → within 1 bar, `tempo` 2.
  - `back four bars`: after 10 s at bar 10, true place jumps to the start of bar 6 → estimate there within 2 s.
  - `line start after a pause`: `pause()`, then rows true at the start of the current line → within 1 s.
  - `copy next to where they were`: playing page 1 bars 1–4, then rows equal on bar 5 of page 1 and bar 29 (page 3)
    → estimate on bar 5.
  - `flip`: `flip(3)` with rows equal on both copies → estimate on page 3.
  - `silence keeps the estimate`: 30 updates with `frames = 0` → same coarse place, `conf` not below 0.9 × before.
  - `flat and zero rows`: rows all 0, background 0 → no NaN, estimate defined.
  - `taught-only lesson` (no `played`): back 5 s after a pause is found within 2 s.
  - `henle-size update time`: 6 000 places, 200 updates → mean under 2 ms.
- [ ] **Step 2:** `node tests/onebelief-unit.js` — FAIL (module missing).
- [ ] **Step 3: Implement.** The state is `Float64Array(M × T)`. Motion per tempo state: the mass moves
  `frames / factor × tempo` places, spread ±`spread` (a box over the range, by prefix sums, never past `first[c]`);
  tempo changes to a neighbor with `tempoStep`. Jumps (`stay`, `back[k]`, line/page/piece starts, `restartMemory`:
  places this session restarted from after a pause, `floor` uniform): aggregate the moving mass per bar, send each
  share to the destination bar's first coarse place (tempo kept), so the cost is O(M·T + bars·8). Evidence: multiply
  every tempo state of place c by `exp(-(row[c]/background)/tauSound)` and, with notes,
  `exp(-(notes.row[c] - notes.lowest)/tauNotes)`; normalize; fall back to the prior when the sum isn't finite.
- [ ] **Step 4:** `node tests/onebelief-unit.js` — all PASS.
- [ ] **Step 5: Commit** (`engine/onebelief.js`, `tests/onebelief-unit.js`; nothing imports it yet).

### Task 2: `OneShow`, the page and bar to show

**Files:**
- Create: `engine/oneshow.js`
- Test: `tests/oneshow-unit.js`

**Interfaces:**
- Consumes: `OneBelief` (`pageMass`, `update` result), the lesson's `pageAt`/`played`, the follower's turn times
  (`turns`, for the next page).
- Produces: `export const SHOW_SETTINGS = { leave: 0.7, dwellNext: 0, dwellNear: 0.6, dwellFar: 1.2, farPages: 2 }`;
  `new OneShow(lesson, settings)`; `step(time, est, pageMass, trackerTurnDue) -> { page, bar, sure }`;
  `flipped(page)` (the pianist turned: show it at once).
- Rule: the shown page changes when another page holds ≥ `leave` of the estimate for the dwell of its distance (the
  next page: as soon as the tracker's own turn is due or the estimate is there, so turns are never later than today;
  1 page back: `dwellNear` s; 2+ pages: `dwellFar` s); the bar is the likeliest bar on the shown page; `sure` when the
  estimate's `conf` ≥ 0.5.

- [ ] **Step 1: Write the failing tests:** `steady play never moves the page` (mass 0.6/0.4 swapping each update for
  20 s: no change), `next page turns with the tracker` (turn due at t → page changes at t), `a leap waits dwellFar`,
  `a flip shows at once`, `bar is the likeliest on the shown page`.
- [ ] **Step 2:** run — FAIL. **Step 3:** implement. **Step 4:** run — PASS. **Step 5:** commit.

### Task 3: Shadow replay in the lab (stage 1)

**Files (scratchpad, not the repo):**
- Create: `onef/replay.mjs` (from `ts3/fm7.mjs`), `onef/memos.sh`, `onef/sessions.sh`, `onef/public.sh`,
  `onef/table.mjs`

**Interfaces:**
- Consumes: Task 1–2 modules from `REPO`; today's follower unchanged. Rows are captured by wrapping
  `Belief.prototype.update` (sound row, background) and `NoteMatcher` (note row, lowest) for the follower being replayed
  — the shadow sees exactly the evidence the follower saw.
- Produces: per recording two timelines in the `fm7` format (`{ t, bar, page, st, moves }`): `*.today.json` and
  `*.one.json`, judged by `ts3/rjudge.sh` (sessions) and the memo/public judges; `onef/table.mjs` prints right bar and
  right page per recording and pooled, today vs one, with three tempo seeds for the public set.

- [ ] **Step 1:** replay tester session 5 (`ts5`) both ways; check `*.today.json` matches the stored `ts5/cont.json`
  byte for byte (the wrapping changes nothing).
- [ ] **Step 2:** run all sessions (1–6, lesson sessions with both parts), the Schumann memos and EOA memos (fair keys),
  the public practice and run-through sets at three seeds; write `onef/STAGE1.md` with the table and the five worst
  stretches each way.
- [ ] **Step 3:** upload `onef/` and `STAGE1.md` to Drive "ScoreAtlas/Lab (Claude)".

### Task 4: Fit the pianist model and likelihoods, then freeze (stage 2)

**Files:**
- Create (scratchpad): `onef/moves.mjs` (move statistics from answer keys), `onef/fit.mjs` (grid search)
- Modify: `engine/onebelief.js` (`ONE_SETTINGS` values only), `engine/oneshow.js` (`SHOW_SETTINGS` values only)

**Interfaces:**
- `onef/moves.mjs KEY.json...` prints, per 0.5 s of playing on the fit set: shares of forward, stay, back 1–8 bars,
  line start, page start, piece start, restart-memory, other; and after pauses separately.
- `onef/fit.mjs` replays the fit set with candidate settings (captured rows, no audio: seconds per run) and scores the
  log-likelihood of the key's places plus right page.

- [ ] **Step 1:** move statistics on the fit set → initial weights.
- [ ] **Step 2:** grid over `tauSound`, `tauNotes`, `pauseBoost`, `flipWeight`, `leave`, `dwellNear`, `dwellFar`
  on the fit set only.
- [ ] **Step 3:** freeze into the repo defaults; rerun Task 3 Step 2 on the check sets (EOA memos, public at three
  seeds); update `STAGE1.md` → `STAGE2.md`.
- [ ] **Step 4:** decision written into the lab notes and CLAUDE.md: go to stage 3 if one is better than today on the
  fit set and not worse on the check sets; otherwise the next idea from the spec's approaches, with the numbers.
- [ ] **Step 5:** commit the constants (`npm`-free; `tests/onebelief-unit.js` still passes).

### Task 5: Shadow mode in ScoreAtlasDev (stage 3)

**Files:**
- Modify: `engine/follower.js` (an optional `shadow` built from the same searcher and lesson; fed from
  `searchRecent`/belief and note updates; no effect on decisions), `engine/testsession.js` (timeline columns
  `oneBar`, `onePage`, `oneSure`), `app.js` (`followSettings()` turns `shadow` on only when the tester flag is on),
  `sw.js` (cache bump), `native/ios/App/App/public/` (rebuilt)
- Modify (scratchpad): `tsjudge.mjs` (`--shadow` judges the one columns)
- Test: `tests/shadow-unit.js`, `tests/testsession-unit.js`, `tests/tester.cjs`

**Interfaces:**
- `new Follower(lesson, { ..., shadow: true })` → `follower.shadow` (`{ belief: OneBelief, show: OneShow, last:
  { page, bar, sure } }`); `null` when off. `SessionTape` reads `follower.shadow.last` at each timeline sample.

- [ ] **Step 1: Write the failing tests:** `shadow-unit`: with `shadow` off, a replay of the engine-eval `ref`
  performance gives identical positions and turns to today; with it on, positions and turns are still identical and
  `shadow.last` follows the playing (within 2 bars 90% of the time); `shadow follows the follower's lesson` (a partner
  lesson and a one-hand lesson build their own shadow). `testsession-unit`: the columns exist and are null without a
  shadow. `tester.cjs`: a tester session's `session.json` has the columns filled; the App Store path (no tester flag)
  has none.
- [ ] **Step 2:** run — FAIL. **Step 3:** implement. **Step 4:** run — PASS, plus engine-eval 24/24, practice
  43/45 31/32 1 stray, sections 14/14 10/10 0, score-eval, rondo, `speed.cjs 6` with the tester flag (busy ≤ 4%,
  longest task ≤ 0.2 s), native-sim, long-text, a11y.
- [ ] **Step 5:** commit and push to main (nothing changes for App Store users); CLAUDE.md status entry; tell the owner
  their next sessions record both.
- [ ] **Step 6 (after a week of sessions):** the nightly review judges both columns; the decision on stage 4 (pages)
  goes to the owner with the numbers.

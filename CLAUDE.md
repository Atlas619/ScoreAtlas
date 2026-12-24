# ScoreAtlas

An iPad app (and web app) that shows sheet music and turns the pages by listening to the piano. The owner is a pianist
with little coding experience: Claude writes the code and explains it in plain language; the owner tests on their iPad.

This file holds the rules and the current state. Everything else is one step away:
- `docs/history.md`: every release, experiment and number, newest first. **Search it before testing an idea.**
- `docs/code.md`: the code, file by file. `docs/testing.md`: every test, what it needs, what it gives today; building Audiveris here.
- `server/README.md`, `native/README.md`, `release/README.md`: the server, the iPad build, the App Store checklist.
- `maintenance-log.md`: the daily maintenance task's log. The lab (notes, tools, keys, readings) is in the private repository `scoreatlas-lab`; recordings and sheet music are on Drive (below).

## Rules that never bend

- **The repository is public.** Never commit the owner's sheet music, recordings, transcriptions, readings, answer keys,
  tester sessions or pictures of them. They live in the scratchpad, the private repository `scoreatlas-lab` (no recordings or sheet music there) and on Drive only.
- **Never edit `native/ios/App/App.xcodeproj/project.pbxproj`**: Xcode keeps the owner's Team and dev-app settings there, and
  their next pull would conflict.
- **Ask before anything changes what users see.** The web app, website and reading server go live from `main` by
  themselves (Pages at once, the server within 15 minutes), so nothing users would notice goes to `main` without the
  owner's yes to that change. Tests, docs and lab tools may. No App Store upload until the owner says so.
- **A following change ships only if it helps on the big public set and doesn't hurt the owner's recordings.**
- **What makes things worse goes** (owner, 2026-12-21): "when my practice sessions or your testing show that something we
  shipped is making following (or anything else) worse, fix it or remove it. Don't keep it just because it passed the
  tests before it shipped. Tell me what you changed and why, with the numbers. Ask me first if it changes what users see."
- Passwords, tokens and keys never go into chat or the repository.
- **The owner's decisions, not to reopen unless they ask:** no piano calibration; the Pencil marks only while Mark is on;
  US spelling; the app is free. The learned piano sound (trained on MAESTRO, CC BY-NC-SA 4.0) is approved for use with
  credit on the open-source page and in About; it is in the code but switched off (`engine/lref.js`). **If it is ever switched
  on, the app must stay free without ads: remind the owner before they charge for anything.**

## Working with the owner

- Plain language, short: "what you found, what it means for me, and what's next." Step-by-step instructions for anything
  they do in Xcode, on GitHub or on the iPad. Upload guides go in the chat only.
- **Every message ends with a to-do list**, short, finished things dropped: 1. **For me** (numbered steps, or "Nothing for
  you right now."). 2. **For you (Claude)**, most important first. 3. **Waiting on**.
- "If you find a mistake in your own results, tell me and correct it everywhere."
- **"stop."** means credits are low: reach a checkpoint (commit and push what works, note where things stand), send a full
  report and the to-do list, pause the auto-continue task. "report" means everything since the last report.
- **Nonstop on the roadmap** (owner, 2026-12-21, in force): "keep on working nonstop through the roadmap to improve our score
  following as much as possible ... don't stop unless I ask you to. If you make it through the whole roadmap do another
  diagnostic to find out what exactly is missing from making our score following perfect, then remake the roadmap to
  reflect that. Iterate through this continuously until I tell you otherwise." The hourly auto-continue task carries it.
- **A new tester session comes first** once the current step is at a checkpoint.
- **Saving** ("lose as little as possible, keep as much context as possible, and keep the work fast and good"): the lab
  goes to the private repository `scoreatlas-lab` about hourly and after every important result or decision (`python3 save.py "what"` there), and once a day
  from there to Drive (the daily maintenance task, `daily.py`; owner, 2026-12-22); tested code goes to a work branch
  as soon as it passes; lasting decisions go into this file; results and what didn't work go into the lab notes and
  `docs/history.md`. Recordings and sheet music that can't be made again go to Drive (at most 7.5 MB a file). Big outputs go to files, not the chat.
- **Keep it tidy** (owner, 2026-12-22: "add a simple rule so things don't pile up again"): what is finished goes the day it ends. One work branch,
  `claude/next`, for everything that waits for the owner's yes; a dropped experiment leaves the app's code and the work computer; an old copy, build or
  result goes once a newer one replaces it. First look (`drive/uniq.py --keep` in the lab: what no repository has) and pack what only it holds into
  `scoreatlas-lab/archive`. Not sure: keep it. The owner's recordings, sheet music and practice sessions are never removed.

## How to work on following

The owner (2026-12-21): "work as efficiently as you can while keeping the quality as high as possible. If the two ever
conflict, quality wins."

1. "Start from my real mistakes: the long wrong stretches and repeated errors in my sessions, not just the averages."
2. "Look up what you've already tried first, so nothing gets tested twice."
3. "Before building an idea, test its best possible case. If even that gains little, drop it and move on."
4. "Try ideas in quick simulations first. Save full replays for the ones that survive, and the full public test with three
   tempo seeds for finalists." (Noise: the same follower with tempos moved by 0.01 swings about half a point, single pieces by 10.)
5. "Always report wrong bars next to right bars, and check that the scoring is fair before trusting a big gain." "Right
   bar" alone rewards always showing a guess. Test inputs must come from what the app would really have, never from the answer key.
6. "Stop a test early once it clearly can't pass." "While a long test runs, work on something else useful."
7. "Run all the usual tests before anything goes live." "Ask me before anything changes what users see."

**Lab speed** (2026-12-22): lab runs keep a recording's frames and a sheet music's reference on disk (`ab/cache.mjs`) and run the
follower's hot loops in C (`fast/`), bit for bit the same results, about 2.5 times faster; `ab/verdict.mjs` says whether a gain is
real or luck, and refuses two runs that differ in more than what is tested (every run writes down what it ran with, `ab/prov.mjs`). If those loops change in the engine, `fast/fast.c` has to change with them (it refuses to run otherwise).
**GitHub's free computers** (the owner's yes, 2026-12-22: "run the public tests on GitHub's free computers"): 20 at once with 4 cores each, for readings and following of the
public pieces and for the app's own tests; same results as in the lab. Everything sent there is public (branch `lab-runs`): only through `gh/pack.sh`, whose guard stops on anything
private. The owner's recordings, sheet music, sessions, keys and readings never go there. How: `docs/testing.md`. **Macs too** (2026-12-24): the iPad app compiled and started, the real Safari of an iPad and an iPhone, the
browser tests in Safari's engine (the lab's own browser is Chrome's, the owner's iPad is Safari's): before every release that changes the look or the native part.
**Usage** (measured 2026-12-24): 62% of a day's cost is re-reading the conversation at every step, 13% is what gets written. So: calls that don't depend on each other go in one step; never look whether something is done (one step in
ten was that): start it in the background, or `gh/wait.sh RUN`, and work on something else; screenshots small and side by side. `tools/usage.py` in the lab measures it.

**Two standing checks** (owner, 2026-12-22), for every session and scheduled task:
1. **The test material, before every big test:** `node ab/check.mjs --readings SET --logs nadd2/pubown5` (public) or `--keys nadd2/keys7` (the owner's
   sessions): pages printed right and matching the true score; readings complete, in one piece, with the live reader's settings; answer keys fair where the
   same music comes twice. Anything wrong: it says what, and the test doesn't start. `gh/pack.sh` and `nadd2/judge7.sh` run it themselves. A new kind of
   mistake gets a line in `ab/check.test.sh` (7 s), which proves that the check would have caught every one we had.
2. **A number that decides something** (publish, drop, what next) **is worked out a second way**, with separate code from the raw results (`ab/again.py`;
   `ab/verdict.mjs` and `judge7.sh` do it by themselves). If the two disagree, find out why before telling the owner anything; the report says "checked twice".

Fair scoring: judge whole recordings, never one half; a page turned early in a page's last two bars is right; answer keys
lean toward the reading they were made from, so compare readings with a neutral key; the owner's sessions are judged with keys made from the whole path of the playing
(`ab/pathkey.mjs`, `nadd2/keys8`, since 2026-12-24: 1.0 to 1.7% of its moments wrong where the truth is known; the keys before, 5.4 to 5.9%, made wrong bars look three times as many); twin passages (the Schumann's
exposition and recapitulation) need twin-strict or twin-lenient keys. The owner's sessions: also what is on the screen (`ab/again.py screen`), where the highlight
stays on its bar for 1.5 s while the follower is unsure; the older figures count those moments as nothing shown (wrong bars look fewer than they are). Pieces with exact copies: `nadd2/copies.py`.

**Test material:** 36 public pieces (ASAP/MAESTRO: true scores, other pianists' recordings; pages engraved by the lab with
MuseScore 3 and made to look scanned: `ab/mu6`, since 2026-12-22 17:15; the LilyPond, `mu3` and `mu5` pages before were faulty), in practice with
restarts, with and without page flips, and in run-throughs; the owner's memos and tester sessions (Henle Schumann concerto, Encourage One Another,
Prince of Peace). Tools, keys and readings in `scoreatlas-lab`, recordings on Drive.

## Where things stand (2026-12-24; keep this current)

- **App Store: 1.1** (build 37), live since 2026-12-17.
- **Web app: cache v81**, everything on `main`: the transitions (`motion.js`; two rounds, 2026-12-24), the redesign of app and website, and the website that plays (it turns pages to your own piano: `site/ear/`), the new sign, library and setlist fixes, clearer privacy and terms (published 2026-12-24, owner's yes; the look's rules: `docs/code.md`). v70 and v72 to v74: what attacking app and website found, pianos out of tune, noisy rooms (`docs/history.md`). The owner, 2026-12-24: "You have my permission to publish all your fixes to the website/app": tested fixes only; new features and changes still need a yes. The App Store's 1.1 still has the old look: the next upload brings the new one and needs new App Store pictures (`tools/make_screenshots.cjs`). **ScoreAtlasDev updates itself** (web part; `tools/dev_release.mjs`, branch `dev-build`; owner's yes 2026-12-22):
  publish there whatever goes live or is worth trying, and tell the owner each time what changed. **Reader: version 17, patches 33** (2026-12-24, owner's yes).
- **Live on the web and in the owner's test builds, not yet in the App Store** (since 1.1; numbered at the next upload):
  typing in search and password boxes; staying on the copy on your page; playing with a partner (Automatic, Alone, With a
  partner); marking holds the page; markings selected, recolored, resized, turned, edited; a movable Mark toolbar; the
  microphone-taken-away notice; Edit pages for locked PDFs; steadier note listening; the three session-8 fixes; calmer
  following with random playing; second endings and D.S. al Coda followed; missed clefs corrected from playing; badly read bars learned from playing; reader 14; a page turn at a page's end kept; a line whose brace was missed kept; a D.S. back over two pages; readers 15 to 17; notes of bars read too long placed by where they are printed, key signatures put right; five followers that vote; listening for notes in bursts; the new look; bar numbers read in Safari; pianos out of tune; trills learned from playing; the metronome's click no longer disturbs following; setlists changed while played; big backups; sheet music that landed on the wrong piece; updates that come whole; the new ear for noisy rooms; sessions longer than half an hour (the last half hour is kept).
- **Waiting for the owner:** the six-second listener (`claude/next`; on their iPad since 2026-12-24, practice session to come) before it goes to `main`. **Next App Store upload: Friday 25 or Saturday 26 December** (owner), version 1.2 by the rule.
- **App icon: decided** (owner, 2026-12-24: "I like icon 1a and 1b but make the world on top of the music note a globe with lines going around it"): two joined notes carry the globe, by day, dark and tinted (`icons/logo*.svg`, drawn in the lab by `icon/fin5.py`), on `main`; it changes on the iPad only with an App Store upload.
- **The last session (2026-12-24, 72 min, six-second listener), what the iPad showed:** right bar 91.9%, wrong 2.1%, right page 97.8%; in the first 2 s after a jump 61% right, 12% wrong (the day before, with the old listener, 34 and 30). A listen takes 0.19 s (0.38 before), the iPad listens 32% of the time (50 before) and kept its pace to the end.
- **To check on the next tester session:** bars learned (right, and none learned wrongly); second endings and D.S. on Prince of Peace; bars 435-439 of the Schumann taken for 14-16 for 3 s (twice on 2026-12-24).

### Following roadmap (rebuilt 2026-12-24 after the seventh diagnostic)

At the pace the owner's iPad listens, with reader 17 and web app v74, right/wrong bar and right page, with page flips / without: 23 scans 89.8/6.0/97.4 / 84.5/10.4/88.9; 13 pieces never used for tuning (`ab/holdout.txt` in the lab) 84.8/9.2/96.6 / 74.7/17.9/81.7; 36 lab pages 89.2/6.6/98.6 / 84.0/11.1/89.3.
The owner's eight sessions with the fair keys 93.4/1.9/97.4, on the screen 96.1 right and 3.3 wrong (the 90.6/5.4/93.6 and 91.9/7.6 written here before came from faulty keys). What is missing with page flips: the first 2 seconds after a jump are half of it (4.8 of 10.1 points on the scans, the same with a perfect reading). A perfect reading would bring +2.2/-1.5 on the scans and +5.4/-4.0 on the unseen pieces, nearly all of it in a few bars of five pieces: cadenzas in small notes, bars without bar lines, sextuplets.

1. **Hear the notes sooner:** the six-second listener (`claude/next`): +0.4/-0.1 with flips, +1.0/-0.4 without, the owner's sessions +1.0/-0.5. Waits for the owner's Xcode; then a session with it.
2. **Read hard music better:** Transcoda (an open reader of December 2026) on real scans, alone and beside ours; how much learned bars win back on the unseen pieces (Mephisto, Islamey, Schubert op. 90/2 and Beethoven 4-1 have two and more other recordings).
3. **The first two seconds after a jump, and exact copies without page flips:** only with a new idea.

The first five roadmaps (2026-12-21 to 24) are done. When this one is done: a new diagnostic and a new roadmap. Last of all, some day: accompaniment that follows the pianist.

### Tried and dropped (numbers in `docs/history.md`; don't test again without a new reason)

- **Following:** the one follower and its hybrids (its lead was a scoring artifact), a note-first follower, letting a belief
  decide alone, hiding unsure guesses, restart memory, recently played places favored, line starts favored, a longer
  search, two agreeing note looks, pedal filter, tempo per bar, tempo guessed from density, a limit to how much one note look can say, far moves only when the sound agrees clearly, a half step at half price, the tempo limit of 3 raised (2026-12-24), the highlight going on by itself while unsure (2026-12-23), a noise that starts later learned as the room (2026-12-24).
- **Sound:** a trained comparison model, learned reference sound, sampled piano, sound translation, calibration, bass and
  treble apart, rhythm (onset density), low-trust bars counting less.
- **Reading:** notes placed by where they are printed in the bar (2026-12-22), Audiveris 5.10 and 5.11, 400 dpi, black-and-white pages, implicit tuplets, "poor quality" mode, keeping ledger
  lines, accidentals by likeness, Legato 2, homr, oemer, several readers voting, two editions combined, one bar read as two joined again, bar lengths and meters corrected (2026-12-23), misread bars mended from their copy in the same piece (2026-12-24).
- **Learning from playing:** within a session, learned sections as places, single missed notes, trills as one note, bars read mostly
  right put right too (2026-12-22).
- **Claude Code plug-ins** (over 30 tested or read 2026-12-22, `docs/history.md`). In use: **Ponytail** (the smallest change that does the job: same fixes, a third of the code) and the built-in `code-review`, two independent rounds before a
  release. Off for this project in `.claude/settings.json` (read only from the folder a chat starts in: a chat that starts above the repository needs the same file there, `/home/user/.claude/settings.json`): Superpowers and data, and the connectors Canva, Google Docs, Sheets and Slides (owner, 2026-12-22; Drive and Gmail stay: backups, daily maintenance). Left out: Graphify, OmniRoute, Free Claude Code (send our code to other companies' AI or other models), Caveman, Headroom, Claude-Mem, gstack, ECC, GSD, BMAD.

## Versions

Numbered from the App Store's 1.1 by the biggest change: **0.1** big, **0.0.1** a small addition, **0.0.0.1** fixes and UI
moves; set when the owner uploads. The numbers 1.1 to 1.2.7 in the history before 2026-12-15 were development steps that
became the App Store's 1.1. The iPad app's version is in `native/ios/App/App/Info.plist` (`CFBundleShortVersionString`, at
most three numbers, and `CFBundleVersion`, raised for every upload) and in Settings → About.

## How it's built

Plain ES modules, no build step. `engine/` has no browser APIs, so it runs in Node.

**Following, in one breath:** microphone → `engine/features.js` (50 frames a second of 12-note chroma) → `engine/follower.js`,
which tracks by online time warping against a reference synthesized from the sheet music (`scorelesson.js`, `synth.js`), and
finds the pianist again with lookups of the last 2.5 s in the whole piece (`search.js`), a probability over all places
(`belief.js`), and, with Listen for notes, the notes heard (Basic Pitch in browsers, Transkun on the iPad) lined up with the
written ones (`notematch.js`, `notebelief.js`). Page turns come about a beat early and wait while unsure. The settings, each
with its reason and numbers, are in `FOLLOW_SETTINGS`.

| Where | What |
|---|---|
| `app.js` | the viewer, pedal and taps, Teach, Follow, all panels; `window.pageTurner` for tests |
| `engine/score.js`, `xml.js` | MusicXML → measures, play order (repeats, endings, D.S., coda), parts, meters fitted |
| `engine/layout.js` (copied to `server/layout.js`), `barnumbers.js` | bar boxes on the page; printed bar numbers |
| `engine/clefs.js`, `autocorrect.js`, `hindsight.js`, `tempo.js` | learned from playing: clefs, notes, takes, tempo |
| `engine/practice.js`, `trouble.js`, `notecheck.js`, `recorder.js`, `marker.js` | report, trouble spots, note check, recording, highlight |
| `engine/voters.js` | five followers at tempos a little apart vote on the place |
| `engine/partnerwatch.js`, `reread.js`, `testsession.js` | hearing a partner; pieces read again; tester sessions |
| `listen.js`, `notelisten.js`, `pitch.js`, `engine/transkun.js` | microphone; listening for notes |
| `reader.js`, `server/` | "Read the music for me": Audiveris 5.9.0 with our patches (`server/audiveris-patches/`), page cleaning (`clean.mjs`), the test box (`testbox.mjs`) |
| `motion.js` | what moves on the screen, and how: the page's turn, a piece opening, rows finding their place |
| `store.js`, `library.js`, `marks.js`, `pages.js`, `pager.js`, `share.js`, `importer.js`, `journal.js`, `metronome.js`, `tester.js` | storage (IndexedDB) and the rest of the screens |
| `tempoworker.js`, `partnerworker.js` | slow work off the screen's thread |
| `native/` | the iPad app (Capacitor 8, Swift plugins for Transkun and background sending) |
| `site/`, `release/` | atlas619.com (documents made by `tools/make_site_pages.py`); App Store texts |

## Before anything goes live

1. **Tests:** every unit and browser test in one go (what fails is run once more by itself):
   ```bash
   AXE=/path/to/axe.min.js node tests/all.mjs
   ```
   Or on GitHub's computers, away from the lab's own work (`docs/testing.md`, "On GitHub's computers").
   For a follower change also the synthetic suites, unchanged from their baselines: engine 24/24, practice 43/45 and 31/32
   with 0 stray, sections 14/14, rondo 42/42, score 34/34 (`docs/testing.md` says how).
2. **`node tests/release-unit.js`** passes: it checks the points that went wrong before. So: new files go in `sw.js`'s list and
   the cache version goes up; `cd native && npm run build` (last, after every other change: it writes the files' fingerprints into `sw.js`, without which no update arrives) and commit `sw.js` and `native/ios/App/App/public/`; `engine/layout.js` is
   copied to `server/layout.js`; versions agree; nothing private is tracked.
3. A fresh look at the whole change: the `code-review` skill on the branch, for anything bigger than a small fix.
4. `marks.js` changed in a way `app.js` needs: raise `MARKS_BUILD`. The reader changed for most pieces: raise `VERSION` in
   `server/reader.mjs` (every app then reads its older pieces again); otherwise only `PATCHES`.
5. Help, the privacy and support pages and the store texts still say what the app does.
6. The owner's yes, then push to `main`; check that the web app or `https://api.atlas619.com/v1/health` shows it; update
   "Where things stand" and add the numbers to the top of `docs/history.md`.

## Services and places

- **Repository:** Atlas619/ScoreAtlas (the owner's GitHub name was GodIsGood-code until 2026-12-24); cloud sessions push to the old addresses, which forward. The web app's old address doesn't: whoever kept a library there opens it with the internet off and saves a backup. A chat that has the repositories under the old name can't use GitHub's API (`gh`); a new one can.
- **Web app:** https://atlas619.github.io/ScoreAtlas/ · **Site:** https://atlas619.com · **Reader:** https://api.atlas619.com
  (Hetzner, 2 cores, 4 GB: one reading at a time; pulls `main` every 15 minutes).
- **App Store:** https://apps.apple.com/us/app/scoreatlas/id6844851225, app ID `com.atlas619.scoreatlas.app` (the older IDs in
  `project.pbxproj` stay as they are), built with the owner's dad's team. Xcode's Run button builds **ScoreAtlasDev**
  (`….app.dev`, Settings → Testing), Archive builds ScoreAtlas.
- **Tester sessions:** ScoreAtlasDev sends each Follow to a private test box on the reader; `tools/tester_fetch.mjs
  list | get | drive | delete` (the password is this environment's network secret). Copy a session to Drive, then delete it there.
- **Drive, folder "ScoreAtlas":** `Recordings` (with `Tester sessions`), `Sheet music`, `Daily copies of the lab` (a full copy every 30 days, then
  the older ones go to the trash), `What's where.txt`. **Lab:** https://github.com/Atlas619/scoreatlas-lab (private). After a lost container: `add_repo` it, `restore.sh`; `lab/onef/STAGE2.md` says what was running.
- **Scheduled tasks:** auto-continue (hourly, this roadmap), tester review (23:00 Pacific), daily maintenance (09:47 UTC, with the lab's copy to Drive).
- **The owner's setup:** iPad, Bluetooth page-turn pedal, a Mac with Xcode; mostly scans and PDFs.

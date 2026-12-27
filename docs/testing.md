# Testing ScoreAtlas

Every test, what it needs and what it gives today. The short list is in `CLAUDE.md`. Browser tests need
`NODE_PATH="$(npm root -g)"`. Outputs go to `tests/output/` (never committed; lost when the container goes).

- `node tests/all.mjs [name ...] [--units] [--jobs 3]`: every unit and browser test, side by side, each browser test on its own
  port (`PORT`); what fails is run once more by itself and reported apart. Needs `AXE` for a11y, tesseract for reader-server and
  barnumbers-app, and the recordings in `tests/output/` for the tests that play music.
- `bun tests/NAME-unit.js` (`npm i bun` in a folder of the lab): the same unit tests in Safari's JavaScript engine by itself, which is what Bun runs on. All 38 pass (2026-12-25), in 38 s (Node: 49). What is heavy is timed there too: a loop
  that is fast in Node can be ten times slower in it (`docs/scanner.md`).
- `node tests/release-unit.js`: what went wrong at releases before (files missing offline, iPad files left behind, versions
  that disagree, private files in the repository).

- `NODE_PATH="$(npm root -g)" node tests/run-tests.cjs`: quick browser checks (viewer, pedal, taps, mic check with a
  fake microphone playing a C major chord, reopening the last PDF).
- Synthetic piano performances (need `apt-get install fluidsynth fluid-soundfont-gm` and `pip install pretty_midi`):
  - `python3 tools/synth_performances.py tests/output/perf` then `node tests/engine-eval.js tests/output/perf`:
    follower accuracy on 8 cases (faster, slower, 1.6x faster, mistakes, a pause, noise, heavy voicing, no pedal).
    Currently 24/24 turns on time; position error about 0.03 to 0.13 s on average.
  - `node tests/display-eval.js tests/output/perf voicing ref no_pedal`: note display versus the notes played.
    Chroma-based display accuracy has a ceiling (about 80% of notes caught, about 60% of shown notes correct);
    reliable note-by-note recognition would need a trained model (for example Spotify's Basic Pitch).
  - `python3 tools/synth_performances.py tests/output/perf --practice` then `node tests/practice-eval.js
    tests/output/perf`: 18 practice sessions (start mid-piece with and without flipping, repeats, jump back with and
    without a flip, skip ahead, a repeated section, back over a page turn, fast, slow, noisy, and noodling: F-sharp
    pentatonic, plus scales, random notes, chords and a made-up tune in the piece's key, and a warm-up before
    starting). Currently found within 4 s after 43/45 restarts (about 0.8 s typically), 31/32 page breaks on time,
    0 stray page changes; the misses are the known identical-copy case (p_jump_back).
  - `python3 tools/synth_performances.py tests/output/perf --sections` then `node tests/sections-eval.js
    tests/output/perf`: teaching in sections (replacement, three overlapping sections, out of order, an untaught gap,
    practice sessions with sections). Currently all pass (14/14 found, 10/10 turns).
  - `node tests/recorder-unit.js`: the recorder (length, clock, a 440 Hz tone kept, the limit).
  - `node tests/practice-unit.js`: practice insights from made-up sessions (plays, hesitations, tempo, loop).
  - `NODE_PATH="$(npm root -g)" node tests/sideways.cjs`: an iPhone held sideways (24 checks; plays `tests/output/perf/faster.wav`, 1.7 minutes).
  - `NODE_PATH="$(npm root -g)" node tests/test17.cjs`: pinch to zoom (synthetic two-finger pointers: 3x, sharper
    redraw, one-finger pan without a turn, a turn keeps the zoom from the top, Whole page) and kept takes (keep after a
    session with the fake microphone, rename, play after a reload with the highlight, share as WAV, delete).
  - `NODE_PATH="$(npm root -g)" node tests/trouble.cjs`: what broke when the app was attacked on purpose: damaged files, a storage cut off or silent, music shared by somebody else, two windows, low windows. 15 s.
  - `node tests/scan-unit.js`: the scanner's engine without a camera: made-up pages found (also in an open book, and one page of it), edges, bends, tips and when the picture is taken, upright, clean, sharp, the photo check. `NODE_PATH="$(npm root -g)" node tests/scanner.cjs`: its screens with a pretend camera
    (several pages, retake, reorder, delete, corners, photos from the library, bad ones refused, Edit pages, a draft after a crash, no camera). A minute; `SHOT=file.png` keeps a picture where it stops.
  - `NODE_PATH="$(npm root -g)" node tests/update.cjs`: a new version of the web app meets a slow file, a lost connection, a second window, a broken version, kept files thrown away: it always starts, with files of one version. 4 minutes. `OLD=folder`: from that older copy.
  - `node tests/room-unit.js`: a room with a fan or the mains' hum: the playing is heard with the right notes, the empty room
    isn't music, ten minutes of hiss neither; a soft chord right after a loud one, and after a pause under a fan, is heard.
  - `node tests/tuning-unit.js`: a piano off A440 gives the same note names; one in tune isn't touched.
  - `NODE_PATH="$(npm root -g)" node tests/site-links.cjs`: every page of the website at four widths: whatever can be tapped is really on top where a finger lands, the bar at the top clicked for real, every link leads somewhere.
  - `NODE_PATH="$(npm root -g)" node tests/site-demo.cjs`: the website's moving page (silent, tapped bars, page turns, the sound on and off). `tests/site-play.cjs`: the parts one can touch (the moving keys, Ode to Joy followed through wrong notes, jumps and the page turn, the scan's bars, drawing; also with a finger on a phone).
  - `AXE=…/axe.min.js NODE_PATH="$(npm root -g)" node tests/a11y.cjs`: accessibility (WCAG 2.1 AA) on the main screens.
  - `NODE_PATH="$(npm root -g)" node tests/long-text.cjs [--shots]`: long names and messages on every screen at four sizes
    (overlaps, cut-off text, text off the screen); run it after any UI change. Screenshots in tests/output/long-text/.
  - `node tests/layout-unit.js`: where the bars are on a page, also on gray paper, with pale print, light from one side and writing that looks like a staff.
  - `node tests/barnumbers-unit.js` and `NODE_PATH="$(npm root -g)" node tests/barnumbers-app.cjs`: printed bar numbers
    (the solver on made-up OCR; the Warm-ups read in the browser through a local reader with Tesseract installed).
  - `node tests/run2-unit.js` and `node tests/autocorrect-eval.js` (needs the performances' *.bp.json): translation and
    strict corrections (see 0.8).
    `NOTES=1 node tests/engine-eval.js …` (and practice/sections): following by notes (needs *.bpraw.json).
  - `node tests/hindsight-eval.js`: Learn from my playing since 1.1 (takes by hindsight from three A A B A sessions, bars
    checked against the performances; other performances followed with the takes: turns on time, no stray turns).
  - `NODE_PATH="$(npm root -g)" node tests/learn-takes.cjs`: the same in the browser with the Warm-ups recording (takes
    kept after Stop, the Piece panel says so, Follow listens with them, Forget clears them, setting off learns nothing).
  - `NODE_PATH="$(npm root -g)" node tests/motion.cjs`: the motion (`motion.js`), with and without less motion: fast turns, library and piece in one breath, half-page turns; the right page is up at once and nothing is left over it; every row of choices: the mark glides to the chosen one and is under it; the Mark toolbar and foldouts in a hurry.
    Tests that look right after a tap ask for less motion (`reducedMotion: 'reduce'`): a menu that is going still counts as visible for a moment. `motion.cjs`, `quiet.cjs` and the rest run with it.
  - `NODE_PATH="$(npm root -g)" node tests/pager.cjs [--shots]`: the page scroll bar (opens without moving, drag and let
    go, first tap only opens, Home/End, hidden when locked or zoomed), light and dark.
  - `NODE_PATH="$(npm root -g)" node tests/im-here.cjs`: I'm here, the last place kept, the speed test, the setting.
  - `NODE_PATH="$(npm root -g)" node tests/speed.cjs 1,4,6`: timings with the CPU slowed (older iPads); `NOTES=1` with Listen for
    notes on (the default since App Store 1.1; Basic Pitch in the browser): how often it listened, how long one listen took.
  - `node tests/reader-server.mjs`: the reading server with a stand-in Audiveris (`tests/fake-audiveris.sh`): CORS,
    reading with progress, the file, deletion, not a PDF, page limit, failure, queue, daily limit (`REAL=1
    AUDIVERIS=… TESSDATA_PREFIX=…` for the real one).
  - `NODE_PATH="$(npm root -g)" node tests/reader-app.cjs`: Read the music for me in the browser (card, progress in the
    Piece panel and library, sheet music added, carries on after a reload, Always read, failure, Dismiss);
    `READER=http://localhost:8792` runs it against the real Docker image instead.
  - `NODE_PATH="$(npm root -g)" node tests/loop-turn.cjs`: a loop ending at the bottom of a page doesn't turn it; playing
    on past the loop does (Warm-ups recording).
  - `NODE_PATH="$(npm root -g)" node tests/far-jump.cjs`: playing on from page 1 to page 4 and back, with pages that take 1.2 s to draw:
    the far page is drawn while the followers are still making sure, so it stands there sooner than that.
  - `NODE_PATH="$(npm root -g)" node tests/native-sim.cjs`: `native/www` served with stand-ins for Capacitor and the
    message handler: opens, says ready and keep awake, fonts built in, a handed-over file opens, web-only help hidden,
    no missing files, no requests outside the app.
  - `node tests/test16-unit.js`: trouble spots, pairing files, one hand, markings moved with pages, the metronome's
    accents and tap tempo, notes over time.
  - `NODE_PATH="$(npm root -g)" node tests/test16.cjs`: real browser, about a minute: Practice tools off without sheet
    music, PDF + .mxl added together, left hand, Hear the music (and a new speed), trouble spots from a seeded
    history (loop, metronome, ladder), notes over time in the journal, Edit pages (a stamp moves with its page, sheet
    music matched again, library replaced) and sharing a setlist (a .scoreatlas download).
  - `node tests/notecheck-unit.js`: the note check on made-up notes (dropped, wrong, octave, rubato, soft notes,
    overtones, spill-over beside a wrong note, unheard bars, merged repeats).
  - Wrong-note detection: `npm install @tensorflow/tfjs@3.21.0` somewhere outside the repository, then
    `NODE_PATH=THERE/node_modules node tools/basic_pitch_node.mjs tests/output/perf/mistakes.wav --raw` (about 2x
    real time; `--raw` keeps the model's output so `--from-raw --onset X --frame Y` tries other thresholds in seconds),
    then `node tests/notecheck-eval.js mistakes [--follow] [--list] [--no-soft]` (truth from the performance's own
    notes; `--follow` takes bar times from following, as the app does). Currently 90% of the 29 mistakes found (89%
    following), 0–0.3% of correct notes flagged; `ref` 0%, `voicing` (soft accompaniment) 3.6%. On the owner's
    Encourage One Another (first 70 s of a run-through, 442 notes): 24 missed and 2 wrong flagged (was 54 before the
    chord alignment and soft notes), some probably repeated notes not restruck and notes the OMR misread (an F♯5 in
    bars 25–27 never heard anywhere).
  - `node tests/real-eval.js SCORE.mxl RECORDING.wav --parts 12 --end 139`: a real recording (convert a Voice Memo
    with ffmpeg to 22.05 kHz mono WAV) that begins with a run-through: truth by offline alignment, the run-through's
    turns (seconds before each new page's first bar), position error and highlight, then practice sessions cut from it
    with and without page flips. Never commit the owner's files. On the owner's Encourage One Another (Test 8 run):
    position error median 0.00 s, highlight 86% right and 99% within a bar, 0 stray changes, practice with flips
    found in about 1 s (bars 1–9 in 4.9 s, an identical copy of bars 25–33).
  - `node tests/score-unit.js`: reading MusicXML and play order (repeats, endings, D.C., D.S. al Coda, ties, voices),
    time signatures and bars fitted to the meter, ending brackets without a repeat sign ignored, stray brackets next to a real repeat ignored (1.2.5.2).
  - `NODE_PATH="$(npm root -g)" node tests/endings.cjs`: false ending brackets don't skip bars, and a piece added before
    1.2.3.1 is made again once when its play order changes.
  - `NODE_PATH="$(npm root -g)" node tests/meters.cjs`: a reading with a bar too long is followed with it fitted; a
    piece added before 1.2.1 is made again once when opened.
  - `NODE_PATH="$(npm root -g)" node tests/open-race.cjs`: files opened while another is still opening (two quick adds,
    a library piece opened during an add): every piece kept under its own name, pages and picture (1.2.6.2).
  - `node tests/nearcopy-unit.js`: near copies by notes (a return read with another rhythm or dropped notes counts as a
    copy; other bars and neighbors don't; with the rule off the note move happens) (1.2.6, 0.7 since 1.2.6.1).
  - `node tests/holdrun-unit.js`: in a run-through, while the sound tracks well, the notes don't move the follower to
    another page; they still do on the same page, outside a run-through, or when the sound isn't tracking (1.2.6.3).
  - `node tests/reread-unit.js` and `NODE_PATH="$(npm root -g)" node tests/update-reread.cjs [VERBOSE=1]`: the update
    from 1.0 keeps everything, What's New, pieces read again (failed, worse, offline, replaced, bars changed), a
    brand-new user (App Store 1.1; the update test serves git 2ff6fc9 as 1.0 and a stand-in reader on port 8794).
  - `node tests/snear-unit.js`: by sound, the copy on the page showing is kept at a restart (exact and near copies),
    and taken first while searching only once that page has been tracked well for 5 s (1.2.7).
  - `node tests/copystay-unit.js` and `NODE_PATH="$(npm root -g)" node tests/partner.cjs` (`AXE=` adds the menu's
    accessibility check): staying on the copy on the page showing, twin bridges, no note moves while talking; playing
    with a partner (2026-12-19).
  - `node tests/voters-unit.js`: which follower leads, when a page two or more away shows, the same place at another tempo, the log of places (24).
  - `node tests/partnerwatch-unit.js` and `NODE_PATH="$(npm root -g)" node tests/partner-auto.cjs`: Automatic hears a
    partner (the watch's rules; a synthesized duet switches, the solo part alone doesn't).
  - `NODE_PATH="$(npm root -g)" node tests/mark-edit.cjs`: pinch a stamp, finger number or text note to resize it; tap a
    text note with Text or Move to change or delete its words; Undo; kept after a reload.
  - `NODE_PATH="$(npm root -g)" node tests/quiet.cjs`: the controls step aside while playing and come back; panels, the page dots, marking,
    zooming, the library's menus and messages keep out of each other's way (the 2026-12-23 review's findings).
  - `NODE_PATH="$(npm root -g)" node tests/mark-dock.cjs`: the Mark toolbar dragged to each side, kept after a reload,
    the handle tapped round the sides, sliding aside while a stroke comes near it.
  - `NODE_PATH="$(npm root -g)" node tests/mic-stall.cjs`: the microphone taken away while following: the notice, Listen
    again, the clock going on, back by itself.
  - `NODE_PATH="$(npm root -g)" node tests/pause.cjs`: Pause and Resume on an iPad's, an iPhone's and a computer's screen: the microphone off, one
    session in the history with the time shown, to the second; the app left while following. `node tests/listen-unit.js`: the microphone's clock across pauses.
  - `NODE_PATH="$(npm root -g)" node tests/sheets.cjs`: pages on their side or two on a sheet, put right in Edit pages before they are read; a page that never gets drawn; Cut in two and moving pages by hand (23).
  - `NODE_PATH="$(npm root -g)" node tests/narrow.cjs`: every screen at five iPhone and three iPad sizes: nothing outside the screen, cut off or under something else (8 sizes, 15 screens each).
  - `NODE_PATH="$(npm root -g)" node tests/pages-locked.cjs`: Edit pages with a PDF locked against changes (note shown,
    Save off; Make an editable copy, then Save; its pages added to another piece as pictures) and an unlocked one.
  - `node tests/copycont-unit.js`: a far move goes to the copy next to the place last tracked well (copyCont).
  - `node tests/clefs-unit.js` and `NODE_PATH="$(npm root -g)" node tests/clefs.cjs`: clefs put right from playing.
  - `node tests/learnbars-unit.js` and `NODE_PATH="$(npm root -g)" node tests/learnbars.cjs`: badly read bars learned from playing, and trills the reader left out (`node tests/learntrills-unit.js`).
  - `node tests/pass-unit.js`: which time through a repeated bar (second endings, D.S., coda) after a jump (passStay).
  - `node tests/session8-unit.js`: the session 8 fixes (copyExtend, beliefStartCont, flipFresh).
  - `node tests/calm-unit.js`: calmer following with random playing (strayFit, startFit, pageFit).
  - `NODE_PATH="$(npm root -g)" node tests/mark-transform.cjs`: Select a marking (stamp, number, note, pen line,
    highlight): recolor, resize (corner, slider, two fingers), turn (quarter turns, knob, twisting, landing on right
    angles), Straighten, line up while moving, Edit words, Delete, Undo, kept after a reload.
  - `NODE_PATH="$(npm root -g)" node tests/mark-hold.cjs`: marking while following holds the page; the pedal still turns;
    after Done, pages turn again.
  - `node tests/devapp-unit.js`: ScoreAtlasDev (Run builds) next to the App Store app (Archive builds stay ScoreAtlas).
  - `node tests/pageend-unit.js`: started in the last bars of the page shown and played on into the next page, which copies
    the first: the follower stays there (it went back to the copy after a few right seconds); a copy they can't have reached doesn't count.
  - `node tests/s1-unit.js`: following by notes, from the owner's first tester session: passages in another order count
    as copies, no note move while quiet, a strong note start far from the start page moves its hold (switches).
  - `node tests/testsession-unit.js`, `node tests/testbox-server.mjs` and `NODE_PATH="$(npm root -g)" node tests/tester.cjs`:
    tester sessions (the tape, the test box on the reader, the app sending sessions through a local reader).
  - `node tests/notepage-unit.js`: by notes, a move to another page goes to the copy on the page showing once that page
    has been tracked well for 5 s; not before, not when the pianist turned to the target's page (App Store 1.1).
  - `node tests/turn-jump-unit.js`: a jump into a page turn's lead window still turns the page, at the new page's
    first bar (1.2.4.1).
  - `node tests/tempo-unit.js` and `NODE_PATH="$(npm root -g)" node tests/tempo-learn.cjs`: the tempo learned from
    playing (the pace measure and scale rule; in the browser, the Warm-ups played at 1.6x, see 1.2.3).
  - `node tests/tempo-tries.js` and `NODE_PATH="$(npm root -g)" node tests/tempo-tries.cjs`: tempo tries when a session
    teaches no tempo (the Warm-ups played at 3x, `tests/output/scores/warmups_3x.wav`, see 1.2.5).
  - `python3 tools/make_test_scores.py tests/output/scores`: the A A B A piece written with repeats (3 pages) and with
    D.C. al Fine (2 pages) as MusicXML and PDF, and a performance of the sample score. Then run Audiveris on the PDFs
    into `tests/output/scores/omr/` and `node tests/score-eval.js` (follow the A A B A performances from the scores and
    from Audiveris's readings, bar numbers 5, 13 on the repeat version, and a duet with an orchestra part and 8 bars
    where the piano rests, followed with the solo part only; currently all pass) and `node tests/layout-eval.js`
    (measures found on every page, also in bar-number mode against counts read off the pages by eye; it needs page
    images in `tests/output/scores/pages`, made with `pdftoppm -gray -r 130` and the PGM header stripped (see the test's
    top), and without them it skips every page and prints nothing: it did so until the 1.1 check; with them, 9 pages
    and 9 bar-number checks pass).
  - `python3 tools/synth_performances.py tests/output/perf --rondo`, the rondo in `make_test_scores.py` (A B A C A B A,
    one section per page) and Audiveris on `aba_rondo.pdf`, then `node tests/rondo-eval.js`: refrains on many pages.
    Currently 42/42 turns on time, 0 stray, highlight on the right measure 98% (always within one).
  - Audiveris in this container: `git clone https://github.com/Audiveris/audiveris`, comment out `javax.media:jai-core`
    in `app/build.gradle` (unreachable here, unused), `JAVA_HOME=/usr/lib/jvm/java-25-openjdk-amd64 ./gradlew
    :app:installDist` (apt `openjdk-25-jdk-headless`), and for text (D.C., Fine) `TESSDATA_PREFIX` pointing at
    `eng.traineddata` from tesseract-ocr/tessdata tag 4.1.0. Run: `app/build/install/app/bin/Audiveris -batch -export
    -output OUT file.pdf`.
  - `NODE_PATH="$(npm root -g)" node tests/score-follow.cjs`: real browser, `tests/fixtures/aba_dc.pdf` plus Audiveris's
    `aba_dc.mxl`, no teaching: turns to page 2 and back for the D.C., measure highlight shown, then bar numbers typed,
    applied and kept after a reload; also the practice report (dragging it), listening back (plays, highlight follows,
    seeking to 50 s shows page 2) and picking a loop.
  - `NODE_PATH="$(npm root -g)" node tests/phasec.cjs`: library, setlists (pedal to the next and previous piece),
    Pencil (a synthetic pen, a palm touch ignored, Mark mode, highlighter, Undo, fingering, kept after reload),
    half-page and two-page views, the lock, and offline (service worker, reload offline, open from the library).
  - `python3 tools/synth_performances.py tests/output/short --short` then
    `NODE_PATH="$(npm root -g)" node tests/teach-follow.cjs`: real-browser Teach, Follow and Practice with a fake
    microphone (about 2.5 minutes).
- Claude can't hear the owner's piano. Ask for their observations; for tuning, recordings of the same piece played
  two or three times (Voice Memos is fine) plus its PDF.

## On GitHub's computers

Free for a public repository: 20 jobs at once, 4 cores and 16 GB each, up to 6 hours. A push to the branch `lab-runs` starts them; that branch is made by the lab's `gh/pack.sh` and holds
the lab's tools and public material only (scores from ASAP, readings of them, note lists; the jobs fetch the MAESTRO recordings themselves). From the lab's work folder:

- `python3 gh/plan.py WHAT ...` writes the jobs: `read INST SERVER` (pieces read, and the app's own logs of their learning recordings), `reader LABEL:INST ...` (all 36 read, beams scored),
  `grid` (learned bars off and on, three tempo seeds, with and without flips), `app BRANCH WORKTREE` (the app's own unit and browser tests of a pushed branch, shared out over 15 jobs).
- `PUSH=1 bash gh/pack.sh "message" INST` packs, checks that nothing private is in it, and sends. `INST` is the reader build the jobs need.
- `bash gh/st.sh RUN` says how it is going, `gh/wait.sh RUN` waits, `gh/get.sh RUN FOLDER` fetches the results (kept there 5 days), `node gh/merge.mjs FOLDER PREFIX` puts a grid together for `ab/verdict.mjs`.
- **Macs** (`"need": "mac", "on": "macos-26"` in `gh/top/run.json`, `bash jobs/mac.sh PART REF ...`): `native REF` compiles the app unsigned for iPad and iPhone and starts it in both simulators, with pictures in light and dark; `tests REF NAME ...` runs browser tests in
  Safari's engine (not those that need a fake microphone); `safari pad` the real Safari of an iPad; `notes REF` the note listener in Swift. Macs can be short for hours; then **Safari's engine on GitHub's ordinary computers** does most of it (`"need": "mac"` without `on`, `bash jobs/webkit.sh PART ...`): `tests REF NAME ...` browser tests, `brk REF "FILE.cjs ARGS" ...` the attacks on the app, `site "FILE.cjs ARGS" ...` the attacks on the live website (tools in the lab's `brk/`). `bash jobs/speed.sh URL ...` (an ordinary job): how fast a page comes, seen from the US.
  Not mistakes of the app there: `motion` (8), `test16`, `quiet` and `sideways` need Chrome's pretend finger, its pretend microphone or a sound file; `pages-locked` "its page shows the music": only the Linux edition draws a PDF's first JPEG empty (its new picture decoder), a real Mac and the iPad's and iPhone's Safari draw it (`brk/jpeg.js` in the lab, 2026-12-24).
- Computers without AVX-512 run the plain engine: the same results, slower. GitHub e-mails the owner when a run fails; it means nothing for the app.

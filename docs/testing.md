# Testing ScoreAtlas

## All tests

```bash
AXE=/path/to/axe.min.js node tests/all.mjs
```

This runs every unit test and every browser test side by side, each browser test on its own port. Whatever fails is run once more by itself and reported separately, because a pretend microphone can miss notes on a busy computer.

`node tests/all.mjs NAME ...` runs only the tests whose file names begin like that. `--units` leaves out the browser tests. `--jobs 3` says how many browser tests run at once.

**What the tests need**

| Need | For |
|---|---|
| Node 22 or later | everything |
| `npm i -g playwright`, with Chromium | `make_test_scores.py` and the browser tests (`*.cjs`). Run one by itself with `NODE_PATH="$(npm root -g)" node tests/NAME.cjs` |
| [axe-core](https://github.com/dequelabs/axe-core) (`AXE=` its `axe.min.js`) | `a11y.cjs` |
| `tesseract` and `poppler-utils` | `reader-server.mjs`, `barnumbers-app.cjs` |
| the recordings below | tests that play music through the pretend microphone |

**Making the recordings.** They are made by scripts and go to `tests/output/`, which git ignores.

```bash
apt-get install fluidsynth fluid-soundfont-gm
pip install numpy pretty_midi music21 verovio
python3 tools/make_test_scores.py tests/output/scores
python3 tools/synth_performances.py tests/output/perf
python3 tools/synth_performances.py tests/output/short --short
node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_fast.wav 100 1.6
node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_3x.wav 100 3
npm install --prefix /tmp/tfjs @tensorflow/tfjs@3.21.0
NODE_PATH=/tmp/tfjs/node_modules node tools/basic_pitch_node.mjs tests/output/scores/warmups_play.wav   # the notes heard in it
```

Private sheet music and recordings never belong in this repository.

## Following, measured

These suites follow synthetic performances and print how well it went. They aren't part of `all.mjs`. Run them for every change to the follower; the results must not get worse.

| Test | What it follows | Result today |
|---|---|---|
| `engine-eval.js` | 8 performances: faster, slower, with mistakes, a pause, noise, no pedal | 24 of 24 turns on time |
| `practice-eval.js` (`--practice`) | 18 practice sessions: starting anywhere, repeats, jumps, warming up, random playing | found within 4 s after 43 of 45 restarts, 31 of 32 turns on time, no stray page changes |
| `sections-eval.js` (`--sections`) | a piece taught in sections | 14 of 14 found, 10 of 10 turns |
| `rondo-eval.js` (`--rondo`) | a refrain that returns on many pages | 42 of 42 turns on time, no stray ones |
| `score-eval.js` | repeats, D.C. al Fine, and a duet, from sheet music alone | all pass (33 of 33) |

Each one is run as `node tests/NAME tests/output/perf`, after `python3 tools/synth_performances.py tests/output/perf` with the option in brackets. `rondo-eval.js` and `score-eval.js` also need Audiveris's readings of the PDFs from `make_test_scores.py`, in `tests/output/scores/omr/`. The top of each file says exactly what it needs.

`HEARD=1` hands the followers the notes that Basic Pitch hears, as in the app. `tools/basic_pitch_node.mjs` makes those lists.

More of this kind: `hindsight-eval.js` (learning from playing), `autocorrect-eval.js` (reading mistakes put right), `notecheck-eval.js` (missed and wrong notes), `display-eval.js` (the note display), `layout-eval.js` (bars found on the page) and `real-eval.js`, which measures following on a real recording of your own.

## Unit tests

`node tests/NAME-unit.js`. None of them needs a browser.

| Tests | What they check |
|---|---|
| `score`, `layout`, `barnumbers` | reading MusicXML, repeats and endings; finding bars on a page; printed bar numbers |
| `clefs`, `learnbars`, `learntrills`, `autocorrect`, `reread` | reading mistakes put right, and pieces read again |
| `room`, `tuning`, `listen`, `recorder` | background noise, a piano off A440, the microphone's clock across pauses, the recording |
| `notematch`, `notebelief`, `notelisten`, `notepace`, `notepage`, `transkun` | listening for notes |
| `follow-rules`, `calm`, `voters`, `twins`, `pass`, `holdrun`, `turn-jump`, `pageend` | rules of the follower: restarts, random playing, the vote, repeats, page turns |
| `copystay`, `copycont`, `copy-order`, `copy-extend`, `nearcopy`, `belief-copy` | passages that return: staying on the right copy |
| `partnerwatch` | hearing a second player |
| `practice`, `practice-tools`, `notecheck`, `tempo`, `extras` | the practice report, trouble spots, the note check, tempo, the journal |
| `scan`, `photo` | the scanner's engine; photographed pages made even before they are read |
| `testsession`, `devapp`, `lref` | test sessions, the test app's settings, the learned piano sound |
| `release` | what has to be right before a release: files kept offline, copies in step, versions, nothing private |

`reader-server.mjs` and `testbox-server.mjs` test the server with a stand-in for Audiveris (`fake-audiveris.sh`). `REAL=1 AUDIVERIS=... node tests/reader-server.mjs` uses the real one. `node tests/tempo-tries.js` tries other tempos on a session (about a minute).

## Browser tests

| Tests | What they check |
|---|---|
| `run-tests`, `essentials`, `extras`, `practice-tools`, `zoom-takes` | the viewer, pedal and taps, library, setlists, markings, bookmarks, metronome, backup, practice tools, zoom, kept takes |
| `teach-follow`, `score-follow`, `notes-follow`, `loop-turn`, `far-jump`, `im-here`, `pause` | Teach and Follow with a pretend microphone |
| `learn-takes`, `tempo-learn`, `tempo-tries`, `learnbars`, `clefs` | what the app learns from playing |
| `partner`, `partner-auto` | playing with a partner |
| `mark-edit`, `mark-transform`, `mark-dock`, `mark-hold` | the Mark tools |
| `reader-app`, `barnumbers-app`, `endings`, `meters`, `sheets`, `pages-locked` | reading music, false endings, bars too long, sideways pages, locked PDFs |
| `scanner` | the scanner with a pretend camera |
| `a11y`, `long-text`, `narrow`, `sideways`, `quiet`, `motion`, `pager`, `mic-stall` | accessibility (WCAG 2.1 AA), long names, every screen size, controls that step aside, motion |
| `update`, `update-reread`, `open-race`, `trouble` | updates over a bad connection, updating from version 1.0, files opened at once, damaged files and full storage |
| `native-sim`, `tester` | the app's files as the iPad app runs them; test sessions |
| `site-links`, `site-demo`, `site-play` | the website: links and buttons, the moving page, the parts one can play with |

`speed.cjs 1,4,6` isn't a test: it times the app with the processor slowed down, as on older iPads.

Tests that look right after a tap ask the browser for less motion, because a menu that is closing still counts as visible for a moment.

[Bun](https://bun.sh) runs on Safari's JavaScript engine. `bun tests/NAME-unit.js` shows whether something heavy is slower there than in Node.

## Audiveris on your own computer

`server/Dockerfile` builds Audiveris 5.9.0 with the patches in `server/audiveris-patches/`; the easiest way is Docker. The second command writes the MusicXML file of `file.pdf` into `out/`:

```bash
docker build -t scoreatlas-reader server
docker run --rm --user root -v "$PWD:/work" -w /work --entrypoint /opt/audiveris/bin/Audiveris scoreatlas-reader -batch -export -output out file.pdf
```

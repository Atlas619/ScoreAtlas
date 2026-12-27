# The code, file by file

Moved out of `CLAUDE.md` word for word on 2026-12-22 (the short table is there). "See 1.2.5" and the like point to `docs/history.md`.

- No build step: plain ES modules served as static files. `package.json` only marks `.js` files as modules for Node.
- `engine/` has no browser APIs, so it runs in Node for offline tests:
  - `fft.js`: radix-2 FFT.
  - `features.js`: microphone samples → 50 frames per second: chroma (12 note names, loudness-compressed), onset
    chroma (notes just struck), `sounding` (music versus the room's learned background), display data.
  - `practice.js`: `PracticeLog` records every live frame (features, follower position when sure, jump count);
    `report()` cuts it into runs (a follower jump elsewhere or moving back over 2 s starts a new one; small
    self-corrections don't), re-aligns each run offline within 1.5 s of the follower's path for exact bar entry times,
    then gives plays per measure, hesitations (pause ≥ 0.8 s inside a bar, a bar 1.6x slower per beat than the bars
    around, or the next run starting at or before the bar a run stopped in, except at the loop's end), bar tempos
    (quarter notes a minute), the longest run and loop repetitions. `report({ refine: false })` skips the re-alignment
    (used live for the loop counter). `busiestPassages`.
  - `recorder.js`: `Recorder` keeps the session's sound (3-sample smoothing, linear resampling to 16 kHz Int16).
  - `marker.js`: `MeasureMarker` smooths the highlight in played order: one measure forward at once, further forward
    after 0.25 s, back after 0.6 s, at once after a follower jump (`moves`); keeps its measure through 1.5 s unsure.
  - `follower.js`: `makeLesson` (from teaching frames and page turns; long silences squeezed out) and `Follower`:
    tracking by online DTW (each live frame advances the lesson by 0–3 frames; turns 0.3 s before the taught
    moment) plus practice logic: states waiting → searching ↔ following (→ finished); looks up the recent 2.5 s
    in the whole piece at the start, after pauses and when lost, and every 0.5 s while following to catch jumps.
    Equally good places (repeats) are told apart by the page on screen, or the page next to it; music that
    sounds the same in several places never moves the page further than that (it may be an untaught copy).
    Costs: good matches about 0.03–0.06, wrong places 0.1 and up, identical passages differ by about 0.015, so
    jumps need a 0.03 margin and 30% better. Scale-free checks against the search's `background` (median cost over
    the piece): real playing matches at under about 0.2 of it, random playing at over about 0.5. A lookup must be
    under 0.35 of it (under 0.2 acts at once, otherwise two lookups must agree; if the full 2.5 s isn't conclusive,
    the last 0.8 s is tried alone); a page turn needs the recent playing near the turn under 0.4; two checks in a row
    over 0.5 mean the pianist is lost. Common sense (Test 8): while `trackingWell` the periodic check never jumps
    (unless the pianist flipped to another page); a lookup result on another page than the one showing must be
    strong (unless flipped there, or the next page just after a pause); re-finds prefer the copy just ahead of where
    the pianist was; turns wait while `racing` (the last second moved over 1.2x the pace of the 2 s before). After losing them, the closest good place within 3 s of where they were wins. Sections: `sectionsOf`, `addSection` (drops sections the new one
    `covers`: its opening and ending found in the new one at cost ≤ 0.08, in order, about the right length),
    `flatten` (sections end to end; tracking and search never cross a section boundary).
  - `search.js`: subsequence DTW over a coarse copy of the lesson (groups of 4 frames).
  - `xml.js`: small XML parser. `score.js`: reads MusicXML/.mxl (measures carry `time`, the quarters a bar of a time
    signature printed there; `fitMeters` squeezes bars read too long back to the meter (1.2.1); notes carry `part`; `parts` lists names and staves;
    `keepParts`, `withPageStarts` for typed page-start bar numbers, `parsePageStarts`, `barNumbers`) (fflate unzips) into measures (notes in quarters,
    page and system from `<print new-page/new-system>`, repeats, endings, segno/coda, D.C./D.S./Fine from `<sound>` or
    words, including OCR-garbled "al Fine") and `playOrder` (unfolding; ending groups without a repeat sign, D.C. or D.S.
    are ignored, 1.2.3.1; a bracket counts only as a first ending at a repeat sign followed by a higher-numbered one, or
    a lone first ending no other bracket touches, 1.2.5.2). Audiveris exports no measure
    widths, and may split a piano into extra parts, so staves per system come from the image.
  - `synth.js`: additive piano-like synth. `scorelesson.js`: score → synthesized audio (22.05 kHz, faint hiss so the
    noise learner works) → features → a section with `fromScore`, `measure` per frame and page turns half a beat
    a beat before each new page (`leadBeats`), after a quiet 1.5 s lead-in; `played` per frame (played-order index)
    and the app stores `order` (played index → measure). Score sections match real playing less closely (fit about 0.35–0.6 of the background versus
    about 0.15 for taught), so they have their own limits (`FOLLOW_SETTINGS.score`).
  - `layout.js`: finds staves (ink peaks, five evenly spaced lines scored by ink), systems (count from the score,
    staves per system by spacing), barlines (solid through every staff, credit for crossing the gap; best-spaced set)
    and returns measure boxes as page fractions. `findMeasuresByCount` (bar-number mode, and the fallback when the
    file's systems don't fit): only the page's measure count is known; staves of a size, systems by gaps, and each
    system's count chosen by dynamic programming over barline clarity plus a share-by-width prior.
  - `hearing.js`: the "Hearing" note display.
  - `trouble.js`: `troubleSpots(sessions, count)` and `troubleText` (see Test 16).
  - `belief.js`: several guesses kept alive while following (see 1.0).
  - `tempo.js`: the pianist's tempo learned from their playing (`playedPace`, `nextScale`; see 1.2.3), and tried at other
    tempos when a session teaches none (`tryTempos`, run by `tempoworker.js`; see 1.2.5; tries that agree, 1.2.5.1).
  - `testsession.js`: `SessionTape`, what a tester build records while following (tester sessions, 2026-12-16).
  - `voters.js`: `VOTE_SETTINGS`, `Vote`, `pageFor`, `placeIn`: five followers of the same sheet music, made at tempos a little apart
    (`makeVoters` in `app.js`, in the background with `partnerworker.js`); the place most of them name is shown (`takeVote`).
    A place that was jumped to counts once four of them have agreed on it for half a second (`sure`); until then the page stays (`jumpHeld`). What the pianist turned to or told counts at once (`told`).
  - `partnerwatch.js`: `PartnerWatch`, hearing a partner (Practice → Playing → Automatic, 2026-12-19).
  - `reread.js`: pieces read again with today's reader (App Store 1.1): `REREAD` limits, `rereadReason`, `clearlyWorse`,
    `readingSize`, `mapParts`, `sameBars`, the daily budget (`withinBudget`, `spend`), `due`.
  - `keys.js`: key signatures the reader misread on single lines, put right from the lines around them (2026-12-23).
  - `clefs.js`, `learnbars.js`, `learntrills.js`: the reading put right from the notes played (missed clefs, badly read bars; 2026-12-22; trills, 2026-12-23).
  - `hindsight.js`: Learn from my playing since 1.1 (takes by hindsight, `keepTakes`). `autocorrect.js`, `notes.js` (tests only): see 0.8.
  - `notecheck.js`: wrong-note detection. `expectedNotes(bars, measures)` times the written notes from the bar entry
    times; `checkNotes(expected, heard)`: written and heard chords lined up by dynamic programming (`alignTimes`, so
    rubato inside a bar doesn't count as missing), then a written note is fine if heard at its pitch within 0.15 s (or
    10% of the bar), an octave off, as a quick repeat (within 0.3 s) of the same note still sounding, or in the notes
    heard less strictly (`soft`, onset 0.25) within 0.08 s when not an overtone of a louder note below nor spill-over
    from a note a semitone or two away (which would hide a wrong note); "wrong" when
    a loud note (model amplitude ≥ 0.35) within 4 semitones was heard instead that isn't written nearby, an overtone
    or an echo; bars with over 60% missing are left out ("unsure", timing rather than playing); notes below C2 are
    not checked. `PITCH_SETTINGS` (the model's thresholds: onset 0.4, frame 0.3; soft 0.25/0.25) are shared with
    `pitch.js` and the Node tool. The model hears nearly every note played, but adds overtones and echoes, and misses
    very soft notes. `pitch.js` pads each 32 s piece with silence on WebGL: TensorFlow.js fails to build a shader
    ("getT1: no matching overloaded function") for some lengths (26–27 s in headless Chromium); it tries 32, 33, 34 s,
    then the CPU. Test 16: `checkNotes(expected, heard, cfg, soft, ignore)`; runs of playing (played index going on,
    gaps under 2.5 s) with over 40% not found become "unsure".
- `audio/capture-worklet.js` (audio thread) → `listen.js` (`Microphone`) → `FeatureExtractor`.
- `store.js`: IndexedDB on the device: lessons keyed by PDF fingerprint plus page count (also `<key>|marks`,
  `<key>|practice`), the last opened PDF, the library and setlists.
- `motion.js`: what moves, and how (2026-12-24): the page's turn (`wipe`), a piece growing out of the library and going back (`fly`), rows and pages finding their new place (`glide`), the player folding into its dot (`morph`), the mark of the chosen one of several, the same in every row of choices (`pills`: pills, tools, the ring around a color, stamps), what a choice shows (`arrive`: from the side the mark went to), boxes that grow or shrink (`stretch`), foldouts (`unfold`), a bar that changes its shape or side (`reshape`), a button whose word changes (`say`), the page let go of after a swipe (`slide`; what follows the finger is `startPull` in `app.js`). Menus, panels, bars and messages that come and go are in `styles.css` (`@starting-style`; needs Safari 18, before that they are just there).
  **One kind of motion for one kind of thing, everywhere** (owner, 2026-12-25: "These transitions need to be uniform and applied everywhere if they are applied to one place"): one of several chosen: its mark glides; what opens grows out of what opened it; what it shows comes from the side the choice went to; a list: everything goes on from where it was; a new row of choices is one of `ROWS` (`motion.js`), and `tests/motion.cjs` taps through all of them.
  **Rules for motion:** it says where a thing comes from or goes to, or it isn't there; nothing waits for it and taps go through it; under 0.45 s, leaving faster than coming; only place, size and opacity; nothing happens when the iPad asks for less motion. The website's pages turn the same way (`site/site.css`, `@view-transition`).
- `library.js`: the library panel (pieces and setlists; Share). `marks.js`: Pencil markings (stamps, text notes).
- **The scanner** (2026-12-25, `docs/scanner.md` says how and why): `scanner.js` (the screens: camera, pages, one page, corners by hand; `Scanner.open`), `scanworker.js` (everything heavy, off the screen's thread: tasks `net`, `live`, `pages`),
  `engine/pagenet.js` + `pagenet.bin` (the small network that sees where the paper is), `pagefinder.js` (its sides and corners; a book's two pages, or the one that is meant), `scanlive.js` (one tip in plain words, and when the picture is taken; `LIVE`), `scanpage.js` (real edges, cut out, clean, sharp), `scansheet.js` (how a bent sheet lies, so that it comes out flat),
  `upright.js` (which way up; for PDFs also where to cut a sheet with two pages, `sheetWays`, `waysOf`), `photocheck.js` (can the notes be read? `LIMITS`). In `app.js` only `openScanner` and `sendMusic` (one piece or a setlist to another device). `store.js` keeps a scan that isn't saved yet (`saveScan`).
  `pager.js`: the page scroll bar (1.1.1). `notelisten.js`: listening for notes (1.2). `tester.js`: sending test sessions (tester builds only, 2026-12-16). `partnerworker.js`: the partner's part made off the screen's thread (2026-12-19). `sw.js`: offline and updates, a version only as a whole (its file list is also what the iPad app copies; started in `index.html`). `pages.js`: Edit pages. `importer.js`: pairing added files.
  `metronome.js`: `Metronome` (beats, unit, subdiv, tap) and `TempoLadder`. `journal.js`: journal and `noteHistory`; `clock` writes a time (12:34) everywhere.
- `mac/`: the ScoreAtlas Reader helper for the owner's Mac (see Test 16); no longer mentioned since 0.6.
- `reader.js`: Read the music for me (see 0.6), `readNumbers` (0.6.2). `server/`: the reading server. `site/`: the website atlas619.com.
- `engine/barnumbers.js`: printed bar numbers from OCR and barline counts, and the bar map between editions (see 0.6.2).
- `native/`: the iPad app (Capacitor 8; see Test 17 and `native/README.md`). Rebuild it (`cd native && npm install &&
  npm run build`) and commit `native/ios/App/App/public/` whenever the web app changes before an App Store upload.
- `vendor/fonts/`: Atkinson Hyperlegible 700, only for text notes on the page (they must look the same on every device); everything else is the iPad's own typeface.
- **The look** (owner's redesign, 2026-12-23; `styles.css` starts with its colors and sizes). The page is the interface: thin controls float over it (`.rail` at the top, `.player` at the bottom) and step aside while playing or turning
  (`setQuiet`, `stepAside` in `app.js`; a tap in the middle brings them back; `fitStage` keeps the page clear of whatever shows). One color, blue, means "you are here" or the one main button; red only for removing. No small capitals, no decoration, no
  card inside a card; lists are grouped as in the iPad's Settings; words as few as possible; every button at least 44 points. The website (`site/site.css`) follows the same rules. It looks like the app, with the app's colors, typeface and floating buttons, and **every picture on it can be touched** (`site/play.js`, no libraries):
  the iPad on the first screen plays the étude and the keys under it go down as they were played; "Now you play" follows Ode to Joy on a keyboard and turns the page (a small follower like `engine/belief.js`, told the key instead of hearing it, or by ear with "Use my own piano": `site/ear/`, the app's own `listen.js`, `features.js`, `fft.js` and `capture-worklet.js`
  as copies that `tests/release-unit.js` compares, and `ear.js`, a small tracker for that one tune, fetched only when asked for); the bars found on
  the scan can be heard; the page under "Mark it like paper" can be drawn on; the globe of the sign at the end can be turned (`site/img/sign.svg`). Nothing moves with the scrolling, nothing makes a sound before it is asked to, and `site.css` is inside the first page (one trip to the server for everything the first screen needs).
  Pictures of it: `tools/make_site_pictures.cjs`, then `tools/site_pictures.py`; the picture for shared links: `tools/make_share_picture.cjs`; the Ode, the keys' sound and the notes of the étude: `tools/site_play/`.
- **The sign** (the app's icon, owner's pick of 2026-12-24: Atlas, two joined notes that carry the globe): `icons/logo.svg` (day), `logo-night.svg`, `logo-tinted.svg`, `logo-tiny.svg` (up to 48 pixels: fewer, bolder lines),
  `mark.svg` (without its tile); `tools/make_icons.cjs` makes every picture from them, for the app (day, dark and tinted Home Screens), the test app (`--dev`), the launch screen and the website. The drawing itself is computed: `icon/fin4.py` in the lab.
- `empty()` in `library.js`: what a list shows while there is nothing in it (a symbol, a title, how to change that); one look everywhere.
- `vendor/pdf-lib/`: pdf-lib 1.17.1 (ESM, minified; edits PDFs losslessly). MIT.
- `app.js`: viewer, pedal, taps, Teach and Follow, test card. `window.pageTurner` exposes the audio clock and a
  log of page turns for tests and troubleshooting.
- `vendor/pdfjs/`: pdfjs-dist 4.10.38, *legacy* build so older iPadOS Safari works. Apache-2.0.
- `vendor/fflate/`: fflate 0.8.2 (unzips .mxl). MIT.
- `samples/warm-ups.pdf`: the sample score, made by `tools/make_sample.py` and `tools/make_sample_pdf.cjs`.


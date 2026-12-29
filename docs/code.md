# The code

ScoreAtlas is plain ES modules served as static files. There is no build step: `package.json` only tells Node that `.js` files are modules. The iPad and iPhone app wraps the same files (`native/`).

`engine/` uses no browser APIs, so everything in it also runs in Node and can be tested there.

## How following works

```
microphone → audio/capture-worklet.js → listen.js → engine/features.js → engine/follower.js → page turns, highlight
                                      → notelisten.js → engine/notematch.js, notebelief.js ↗
```

1. **Sound becomes features.** `features.js` turns the microphone's samples into 50 frames a second. Each frame says how strongly the 12 note names sound (chroma) and which were just struck. It also learns the room's background noise, so that silence, a fan or talking isn't taken for music.
2. **Sheet music becomes a reference.** `score.js` reads the MusicXML and works out the order in which the bars are played. `synth.js` plays it with a simple piano sound, and `scorelesson.js` turns that into the same kind of features, each labeled with its bar. A piece taught by playing it through is used the same way.
3. **The two are lined up.** `follower.js` tracks the playing with online time warping. About twice a second it also looks up the last 2.5 seconds in the whole piece (`search.js`) and updates a probability for every place (`belief.js`), so it notices when the pianist stops, repeats or jumps.
4. **Notes help.** With "Listen for notes" on, a recognizer hears single notes (Transkun on the iPad, Basic Pitch in browsers). They are lined up with the written notes to settle where the pianist is.
5. **Several followers vote.** Five followers at slightly different tempos listen together (`voters.js`). A place that was jumped to counts once four of them have agreed on it for half a second.
6. **The page turns** about a beat early, and waits while the follower isn't sure.

The settings are in `FOLLOW_SETTINGS` (`engine/follower.js`), each with its reason next to it.

## engine/

**Listening and following**

| File | What it does |
|---|---|
| `fft.js`, `features.js` | sound to features; the learned background noise |
| `follower.js` | tracking, finding the pianist again, deciding when to turn the page |
| `search.js`, `belief.js` | looking up a few seconds of playing in the whole piece; the probability of every place |
| `notematch.js`, `notebelief.js`, `notepace.js` | heard notes against written notes; how often to listen for notes |
| `transkun.js` | decodes the Transkun network's output into notes |
| `voters.js` | the five followers and their vote |
| `partnerwatch.js` | notices when a second player joins or drops out |
| `marker.js`, `hearing.js` | the steady bar highlight; the display of the notes being heard |

**Sheet music**

| File | What it does |
|---|---|
| `xml.js`, `score.js` | reading MusicXML: bars, repeats, endings, D.C., D.S., coda, parts; bars fitted to the time signature |
| `synth.js`, `scorelesson.js`, `notes.js` | the sheet music as sound, and that sound as a reference to follow |
| `layout.js` | staves, systems and bar lines found on the page's picture. `server/layout.js` is a copy of it |
| `barnumbers.js` | bar numbers printed on the page, and matching the bars of two editions |
| `keys.js`, `clefs.js`, `learnbars.js`, `learntrills.js`, `autocorrect.js` | mistakes in a reading put right: from the lines around them, or from the pianist's playing |
| `reread.js` | reading older pieces again when the reader has improved |

**Practice**

| File | What it does |
|---|---|
| `practice.js`, `trouble.js` | the practice report: bars played, hesitations, tempo; the bars worth practicing slowly |
| `notecheck.js` | missed and wrong notes in a recording |
| `recorder.js` | the session's recording |
| `hindsight.js`, `tempo.js` | learning from playing: passages the app is sure of, and the pianist's own tempo |
| `testsession.js` | what a test build records for troubleshooting |

**Scanner** (see [scanner.md](scanner.md)): `pagenet.js` and `pagenet.bin`, `pagefinder.js`, `scanlive.js`, `scanpage.js`, `scansheet.js`, `upright.js`, `photocheck.js`.

**Switched off:** `lref.js` and `lrefmodel.js`, a piano sound learned from recordings (MAESTRO dataset, CC BY-NC-SA 4.0).

## The app

| File | What it does |
|---|---|
| `index.html`, `styles.css`, `app.js` | the page, its look, and the app itself: viewer, pedal and taps, Teach, Follow, all panels |
| `library.js`, `store.js` | the library and setlists; storage on the device (IndexedDB) |
| `marks.js`, `pages.js`, `pager.js`, `importer.js`, `share.js` | markings, page editing, the page scroll bar, adding files, sharing and backup |
| `journal.js`, `metronome.js` | the practice journal; the metronome and tempo ladder |
| `listen.js`, `notelisten.js`, `pitch.js` | the microphone; listening for notes; Basic Pitch |
| `reader.js` | "Read the music for me": sends a PDF to the reading server and brings back the sheet music |
| `scanner.js`, `scanworker.js` | the scanner's screens, and its heavy work off the screen's thread |
| `partnerworker.js`, `tempoworker.js` | other slow work off the screen's thread |
| `motion.js` | what moves on the screen, and how |
| `sw.js` | keeps the app offline. An update is only used once all of its files have arrived |
| `tester.js` | sends test sessions (test builds only) |

`window.pageTurner` gives the tests access to the audio clock and a log of page turns.

The app was first called Page Turner. Some names still say so (`pageTurner`, the `page-turner` database and cache, the `pt-` keys): changing them would lose what people have stored.

## Everything else

| Folder | What is in it |
|---|---|
| `server/` | the reading server, and how to set it up ([server/README.md](../server/README.md)) |
| `site/` | the website, https://atlas619.com. `site/ear/` holds copies of the app's listening code |
| `native/` | the iPad and iPhone app ([native/README.md](../native/README.md)) |
| `mac/` | an optional helper that runs Audiveris on a Mac ([mac/README.md](../mac/README.md)) |
| `tests/`, `tools/` | the tests ([testing.md](testing.md)); scripts that make icons, pictures, sample files and test material |
| `samples/`, `icons/`, `vendor/` | the sample piece, the icons, third-party libraries with their licenses |

## Copies that have to match

Some files exist twice because the app, the server and the website are deployed separately. `node tests/release-unit.js` fails when they differ:

- `engine/layout.js` and `server/layout.js`;
- `listen.js`, `engine/features.js`, `engine/fft.js`, `audio/capture-worklet.js` and their copies in `site/ear/`;
- the web app's files and `native/ios/App/App/public/`, copied by `cd native && npm run build`. The same command writes the files' fingerprints into `sw.js`; without them no update reaches anyone;
- `server/Caddyfile` and its fingerprint in `server/compose.yaml`.

When the web app changes, raise the cache version in `sw.js`. New files also go into its list.

## The look

- The page is the interface. Controls float over it and step aside while playing; a tap in the middle brings them back.
- One color, blue, means "you are here" or marks the one main button. Red is only for removing.
- Lists are grouped as in the iPad's Settings. Every button is at least 44 points. Words are as few as possible.
- Motion says where something comes from or goes to. It takes under 0.45 seconds, nothing waits for it, and it is off when the device asks for less motion.
- The website follows the same rules, and each of its pages carries its own copy of `site/site.css`.

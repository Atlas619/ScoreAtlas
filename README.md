<img src="icons/logo.svg" alt="" width="96">

# ScoreAtlas

Sheet music for iPad and iPhone that listens to the piano and turns its own pages.

[App Store](https://apps.apple.com/us/app/scoreatlas/id6844851225) · [Website](https://atlas619.com) · [Use it in a browser](https://atlas619.github.io/ScoreAtlas/)

![Two pages of Chopin's Étude Op. 10 No. 12 side by side, with the bar being played highlighted](site/img/day.webp)

ScoreAtlas opens a PDF of piano music, finds the notes on the page, and follows along while you play. You can start anywhere, stop, repeat a few bars or skip ahead, and it finds you again. The page turns about a beat before you need it. The app is free and has no ads or accounts.

## Features

- **Follow.** Highlights the bar you are playing and turns the pages. You can also turn them with a Bluetooth pedal, a tap or a swipe.
- **Read the music for me.** Sends a PDF to the ScoreAtlas server, which reads the notes and deletes the file afterwards. MusicXML files from other programs work too, and a piece can also be taught by playing it through once.
- **Scan.** Photographs printed pages, straightens them, and warns you when a photo is too blurry to be read.
- **Practice.** Loops, trouble spots, hands separately, a metronome that speeds up as you improve, recordings, and a history of what you practiced.
- **Mark.** Pens, highlighters, fingerings, stamps and text, with Apple Pencil or a finger.
- **Library.** Setlists, bookmarks, page editing, two pages side by side, dark pages, and a backup of everything in one file. It works offline.

<img src="site/img/history.webp" alt="The practice history: minutes a day, bars that got faster, and bars that are still difficult" width="420">

## How it works

The microphone's sound becomes 50 small snapshots a second of which note names are sounding. The app makes the same kind of snapshots from the sheet music and lines the two up as you play. It also keeps checking the whole piece for a better match, which is how it notices a jump. A note recognizer helps to tell similar passages apart. When it isn't sure, it leaves the page alone.

Listening happens on the device, and the sound never leaves it. Only reading a PDF needs the server.

[docs/code.md](docs/code.md) explains this in more detail, with a list of the source files. [docs/scanner.md](docs/scanner.md) describes the scanner.

## Running it

The web app is plain JavaScript modules, with no build step. Serve the folder with any web server:

```bash
git clone https://github.com/Atlas619/ScoreAtlas.git
cd ScoreAtlas
python3 -m http.server 8765
```

Then open http://localhost:8765. The library starts with a sample piece. Keep this port: the reading server only answers pages from there, atlas619.com and the web app.

- **iPad and iPhone app:** [native/README.md](native/README.md)
- **Reading server:** [server/README.md](server/README.md)

## Tests

The tests need Node 22 or later. The unit tests run without a browser; the one for the reading server also needs `poppler-utils` and `tesseract`:

```bash
node tests/all.mjs --units
```

The browser tests use Playwright, and some need recordings that are made by a script. [docs/testing.md](docs/testing.md) explains both.

## Folders

| Folder | Contents |
|---|---|
| `/` (top level) | the web app: `index.html`, `app.js` and its modules |
| `engine/` | listening, following, reading MusicXML, scanning; no browser code |
| `audio/`, `icons/`, `samples/`, `vendor/` | the microphone's audio thread, icons, the sample piece, third-party libraries |
| `native/` | the iPad and iPhone app |
| `server/` | the server that reads PDFs |
| `site/` | the website, atlas619.com |
| `mac/` | an optional helper that reads PDFs on a Mac |
| `docs/`, `tests/`, `tools/` | documentation, tests, scripts |

The web app's files are at the top level because GitHub Pages serves them from there.

## Credits

ScoreAtlas is made by Ethan. Questions and problems: see the [support page](https://atlas619.com/support.html).

It builds on the work of others:

- [Audiveris](https://github.com/Audiveris/audiveris) (AGPL-3.0) reads the sheet music on the server, with [our changes](server/audiveris-patches)
- [Transkun](https://github.com/Yujia-Yan/Transkun) (MIT) and [Basic Pitch](https://github.com/spotify/basic-pitch-ts) (Apache-2.0) recognize notes, Basic Pitch with [TensorFlow.js](https://github.com/tensorflow/tfjs) (Apache-2.0)
- [PDF.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) shows PDFs, and [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) edits them
- [fflate](https://github.com/101arrowz/fflate) (MIT) unpacks compressed files
- [Capacitor](https://capacitorjs.com) (MIT) wraps the web app for iPad and iPhone
- The music in the pictures is Chopin's Étude Op. 10 No. 12, in Roland Goretzki's edition for the [Mutopia Project](https://www.mutopiaproject.org) (public domain)

The full list, with all license texts, is on the [open source page](https://atlas619.com/open-source.html). [Privacy policy](https://atlas619.com/privacy.html).

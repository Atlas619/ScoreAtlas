# The scanner (2026-12-25)

The owner's order (2026-12-24): turn "take a photo" into a built-in scanner like Genius Scan; the limits come from how well the notes are read, not from how a photo looks. 2026-12-25: "don't stop iterating
until there's nothing left to improve", then it may go live with pictures and a report, ideally in version 1.2.

**All of it is in the web part**, so it also works in a browser and the tests run without an iPad. Only the camera's permission sentence is in the iPad app (`Info.plist`, `NSCameraUsageDescription`; `SceneDelegate.swift` tells the
page that the camera may be used, otherwise the Scan buttons stay hidden). Apple's own document scanner finds and cuts pages, but gives no live tips, can't refuse a picture, doesn't flatten or split books, and doesn't say what it
sees. Safari takes real photos since 18.4 (`ImageCapture.takePhoto`, which picks the smallest size unless told otherwise); older ones give a picture of the video, asked for as large as possible.

## From paper to a page

| Step | Where |
|---|---|
| 1. A small picture, ten times a second: where is the paper, its outline, a book's fold (a small network trained by the lab, 115 KB) | `engine/pagenet.js`, `.bin` |
| 2. Straight lines through that: one page, or the two of an open book | `engine/pagefinder.js` |
| 3. One tip in plain words, and when the picture is taken; never the same page twice | `engine/scanlive.js` (all limits in `LIVE`) |
| 4. On the photo at full size: the corners move onto the paper's real edges, bent edges are followed | `realEdges` in `engine/scanpage.js` |
| 5. The page is made flat: up and down from the edges and the staff lines (`straighten` in `engine/layout.js`), sideways from the height the bend shows (`flat`) | `engine/scanpage.js` |
| 6. Which way up: the staff lines say upright or on its side, clefs at the starts of the lines say which end is up; both pages of a book together | `engine/upright.js` |
| 7. Cut out at up to 300 dots an inch; measured for whether its notes can be read | `cutOut`, `engine/photocheck.js` (`LIMITS`) |
| 8. The clean look: light evened out, paper white, colors of markings kept; thumbs over the edge and strips of the desk removed; a slight blur taken out | `cleanLook`, `sharpen` |
| 9. All pages as one PDF, pages of nearly the same shape made the same | `pagesToPdf` in `pages.js` |

`scanworker.js` does 1, 2 and 4 to 8 off the screen's thread; `scanner.js` has the screens (camera, pages, one page, corners by hand) and keeps a scan that isn't saved yet on the device. Photos chosen from the library go through 1, 2 and 4 to 9 too.

## The page finder

Trained by the lab on made-up scenes (`lab/scan/gen.py`: a page, a stack, an open book, two pages side by side, on desks, pianos and rooms, with fingers, cables, shadows, lamps). Everything in them is free to use: pages in the
public domain or engraved by the lab, textures and rooms from Poly Haven (CC0). Never the owner's music: the network's numbers are public. The exam is SmartDoc 2015 (CC BY 4.0, real phone videos of pages; only used for testing).

RESULTS_FINDER

## The photo check

RESULTS_CHECK

## How it was tested

- `tests/scan-unit.js`: the engine without a camera. `tests/scanner.cjs`: the screens with a pretend camera, photos from the library, Edit pages, no camera.
- Lab (`lab/scan` in `scoreatlas-lab`): `eval.mjs` (finder), `book.py` + `book.mjs` (books: how flat, in pixels), `up.py` + `up.mjs` (which way up, 582 pages), `fing.py` (thumbs), `same.py` (the same page twice), `work.mjs PHOTO` (the whole worker on one photo).
- Lab on GitHub's computers: `jobs/scan.sh` (546 photographed pages through the scanner, then read, against the true score), `photo/limits.py` (the limits from that).

RESULTS_REST

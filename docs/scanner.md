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
| 5. The page is made flat: up and down from the edges and the staff lines (`straighten` in `engine/layout.js`), sideways from the sheet's own form (`howItLies`, below) | `engine/scansheet.js` |
| 6. Which way up: the staff lines say upright or on its side, clefs at the starts of the lines say which end is up (a page with a single line of piano music stays as it is); both pages of a book together (engraved pages turned every way: 98.4% set upright, old printed ones with clefs 86.5%, an upright one turned wrongly: none of 194) | `engine/upright.js` |
| 7. Cut out at up to 300 dots an inch; measured for whether its notes can be read | `cutOut`, `engine/photocheck.js` (`LIMITS`) |
| 8. The clean look: light evened out, paper white, colors of markings kept; thumbs over the edge and strips of the desk removed; a slight blur taken out | `cleanLook`, `sharpen` |
| 9. All pages as one PDF, pages of nearly the same shape made the same | `pagesToPdf` in `pages.js` |

`scanworker.js` does 1, 2 and 4 to 8 off the screen's thread; `scanner.js` has the screens (camera, pages, one page, corners by hand) and keeps a scan that isn't saved yet on the device. Photos chosen from the library go through 1, 2 and 4 to 9 too.

**The shutter is heard** (owner, 2026-12-25): one soft double click for every picture, made in code (`shutterSound` in `scanner.js`). While the scanner is open an iPhone's page is announced as "ambient"
(`soundAs` in `app.js`), so that a phone set to silent stays silent and other apps' music plays on.

## A sheet that isn't flat (2026-12-27)

Paper bends but doesn't stretch: it is a plane rolled along one direction. `rolled` in `engine/scansheet.js` looks for the sheet (how it lies before the camera, its shape, which way and how it is rolled) that agrees best with what
the photo shows: its four edges, the staff lines (each lies at one height of the page) and the staves' ends (below each other on nearly every page). An edge that isn't seen (white paper on a white table) stays about where it was and is never within the music; corners set by hand hold when they cut off a part of the paper. One look at the edges, then three turns: the page made flat with
what is known so far, the staff lines and ends found on that, and the edges looked for again where they should be. What doesn't agree counts less and less, so the edges of the sheets below in a stack don't matter.
Known limit: a sheet that curls at its top or bottom instead of its sides comes out up to 4% too wide (a second start for it was tried 2026-12-28 and made ordinary bent pages worse).
A page whose edges are straight stays flat, cut out by its corners alone, when a flat page explains the photo nearly as well as a rolled one (what is off, at most 1.2 times as much): old editions are often printed a little askew, and the staves' ends then pulled a flat page crooked (found 2026-12-28 by having scans of piano music read: bars merged).
What is left (a crease, a corner that curls) is taken out with the staff lines as before.

**Compared with Apple's own scanning engine** (Vision's document finder, its perspective correction and document enhancer, on GitHub's Macs; whether the Notes app uses exactly these isn't known): 81 iPhone photos of 10 printed pages
(Greg Clarke's "Sheet Music Scanner test set", CC BY 4.0), each scan laid over the page as it was printed. How far a spot is from where it belongs (half of them / 9 of 10 are closer), in thousandths of the page's width; the page's shape, % off:

| Photos | Before | Now | Apple's |
|---|---|---|---|
| lying flat (20) | 1.1 / 2.0, 0.6% | 1.1 / 2.0, 0.5% | 1.3 / 2.6, 1.3% |
| in shadow (10) | 1.0 / 1.8, 0.7% | 0.9 / 1.7, 0.5% | 1.2 / 2.4, 0.7% |
| from the side (10) | 1.7 / 2.7, **9.0%** | 1.4 / 2.4, 0.7% | 1.9 / 4.4, 7.0% |
| a stack on a stand (10) | 1.6 / 2.8, 0.8% | 1.0 / 1.9, 0.6% | 1.2 / 2.3, 2.7% |
| bent (21) | **8.6 / 15.6, 7.1%** | 2.3 / 4.1, 0.6% | 10.7 / 18.1, 6.7% |
| bent, in shadow (10) | **11.9 / 22.5, 7.0%** | 3.6 / 7.0, 0.5% | 11.5 / 20.6, 5.7% |

Page by page, all 81 are at least as good as Apple's in all of it (also ink that got lost, dirt, how dark the ink is; differences too small to see, under 0.4 thousandths for half of the spots, don't count).
Tried and not better: more turns, another focal length (the camera sees 0.8 of its picture's longer side far; 0.70 and 0.75 straighten bent pages a little more and spoil the shape), staves all equally tall.
Time: about 4.8 s for a photo of 12 megapixels instead of 3.8 (4 cores, all of it).

## The page finder

Trained by the lab on made-up scenes (`lab/scan/gen.py`: a page, a stack, an open book, two pages side by side, on desks, pianos and rooms, with fingers, cables, shadows, lamps). Everything in them is free to use: pages in the
public domain or engraved by the lab, textures and rooms from Poly Haven (CC0). Never the owner's music: the network's numbers are public. The exam is SmartDoc 2015 (CC BY 4.0, real phone videos of pages; only used for testing).

| Exam | right page | wrong picture | "cut off" though it isn't | nothing found |
|---|---|---|---|---|
| 240 made-up scenes it never saw | 93.8% | 3.8% | 2.5% | 0% |
| SmartDoc, cut so that the page fills the picture as a pianist holds it, a little table showing all around, four desks (173) | 96.0% | 0.6% | 2.9% | 0.6% |
| the same, a corner of the page at the picture's very edge (245) | 78% | 2% | 18% | 2% |
| SmartDoc as filmed: the page fills a tenth to a fifth of the picture (600; the app says "Move closer" there) | 71.5% | 15.5% | 0.2% | 12.8% |

Weak: loose sheets lying on each other (71%), a white page on a white desk (67%), pens and cables across the page (3%). Tried and not better: a copy of 256 instead of 192 spots (more wrong pictures from near, 1.7 times
the time), a third training with more scenes and stacks (scenes 95.0%, but SmartDoc as filmed 51%).

## The photo check

A photo's fault is one number: how wide the step from paper to ink is (in staff spaces) + the paper's grain - 0.2 x how clearly the staff lines stand out; over 0.17 it is refused (`soft` in `LIMITS`). Too small (fewer than 8 pixels between staff lines), a very deep shadow and a very slanted page are refused too.
Fitted on 420 photographed pages of 20 public pieces (1 good photo and 20 with faults of each; `photo/faults.py`), read by Audiveris and compared with the true score; at the end all 26 pieces were photographed and read again with the finished code. A photo counts as **fine** when at most 5 points of the notes (F1) are lost against the piece's own good photos (347 of 546), as **bad** from 15 points on (130); between them (69) either answer is right.

| | fine photos refused | bad ones let through |
|---|---|---|
| **the finished code, all 26 pieces** (six of them had no say in the limits) | **4.0% (14 of 347)** | **5.4% (7 of 130)** |
| the same, weights and limit chosen on half of the pieces, tried on the other half (300 random halves, separate code: `photo/half2.py`) | 3.6% | 7.4% |
| while it was fitted, 20 pieces | 3.8% (10 of 266) | 8.2% (8 of 98) |
| each number with a limit of its own (the first attempt) | 7.8% | 11.3% |

A photo that is refused wrongly can be kept with "Keep it anyway".

## How it was tested

- `tests/scan-unit.js`: the engine without a camera (also a sheet rolled around a cylinder, drawn with other code: every spot found to 2 pixels). `tests/scanner.cjs`: the screens with a pretend camera, photos from the library, Edit pages, no camera.
- Lab (`lab/scan` in `scoreatlas-lab`): `eval.mjs` (finder), `book.py` + `book.mjs` (books: how flat, in pixels), `up.py` + `up.mjs` (which way up, 582 pages), `fing.py` (thumbs), `same.py` (the same page twice), `work.mjs PHOTO` (the whole worker on one photo).
- Lab on GitHub's computers: `jobs/scan.sh` (546 photographed pages through the scanner, then read, against the true score), `photo/limits.py` (the limits from that).

**What each fault costs** (26 pieces, the finished code; notes right, F1, mean; the clean scan itself 82.7, a good photo of it 83.2): dark 81.3, shadow 83.0, angle 82.2, far away 80.8, bent page 83.3, blur 69.3 (without sharpening 41.2), camera moved 35.7. So holding still matters most, and light, shadow and angle hardly matter once the page is made even.
All 546 photos: 59.6 without sharpening, 69.3 with it.

**Strongly bent pages** (found with these photos: 3 of the 8 bad ones let through): the staff lines were followed at most 4 pixels from one strip of the page to the next, and on the gray photo. Now it looks at the cleaned page, only at lines as thin as this page's staff lines (measured first; slanted beams mislead it: without that, open books came out worse), and goes on from the slope of the strip before (`steep` in `straighten`; the reader's own use of it is unchanged).
How far spots of the page are up or down from where they belong, 9 of 10 spots, page 1000 pixels wide: strongly bent pages 12 to 18 before with staff lines lost, 1 to 2 now (12 pages, `photo/flatness.py`); open books 1 to 3 before and now (16 pages, `scan/book.mjs`).
Read again (notes right, F1): Chopin's op. 10/5 53.4 -> 92.9, Schumann's Arabeske 49.2 -> 72.1 (flat: 93.7 and 75.5).

**Safari's engine runs the same code at another speed** (found 2026-12-25 in the same test): a look at the camera picture took 0.7 s there against 0.07 s in Chrome's engine, because the network's loops worked on slices (`subarray`) of its numbers. Without slices and with several numbers in one pass: 292 -> 24 ms in Safari's
engine by itself, 52 -> 32 in Chrome's, the results the same to nine decimals. Safari's JavaScript engine by itself is what Bun runs on (`npm i bun`, then `bun tests/scan-unit.js`): measure anything heavy with it too. The followers, the sheet music's sound and the photo's own steps are as fast there or faster.

**Slow devices** (found 2026-12-25 with the scanner's test in Safari's engine on a slow computer): "hold still" compared looks at most 0.45 s old, so a device that manages fewer than two looks a second never had one to compare with, said "Hold still" forever
and never took the picture. Now the look before always counts. Times here (4 cores, no graphics chip): a look 0.03 to 0.07 s, from a photo of 12 megapixels to "Page 1 is in" 1.6 to 1.9 s (2.2 until 2026-12-25: one small picture now says which way up the page is and flattens it, instead of one each), the finished page 2 s later.

# The scanner

The scanner turns photographed pages into a clean PDF. It lives entirely in the web part of the app, so it also runs in a browser and can be tested without an iPad. Its limits come from how well the notes can be read afterwards, not from how a photo looks.

The camera needs Safari 18.4 or later to take real photos (`ImageCapture.takePhoto`). Older versions use a picture from the video instead. In the iPad and iPhone app, `Info.plist` holds the camera's permission text, and `SceneDelegate.swift` tells the page that the camera may be used. Without that, the Scan buttons stay hidden.

## From paper to a page

| Step | Where |
|---|---|
| 1. Ten times a second, a small neural network (115 KB) looks at the camera picture: where the paper is, its outline, a book's fold | `engine/pagenet.js`, `pagenet.bin` |
| 2. Straight sides are laid through that: one page, or the two pages of an open book | `engine/pagefinder.js` |
| 3. One tip in plain words, and the picture is taken by itself when everything is right. The same page is never taken twice | `engine/scanlive.js` (limits in `LIVE`) |
| 4. On the full-size photo, the corners move onto the paper's real edges, and bent edges are followed | `realEdges` in `engine/scanpage.js` |
| 5. The page is made flat, from its edges, the staff lines and the way the sheet lies | `engine/scansheet.js`, `straighten` in `engine/layout.js` |
| 6. Which way up: staff lines show whether the page lies on its side, clefs show which end is up | `engine/upright.js` |
| 7. The page is cut out at up to 300 dots an inch and checked for whether its notes can be read | `cutOut`, `engine/photocheck.js` |
| 8. The clean look: even light, white paper, colored markings kept, thumbs and strips of the desk removed | `cleanLook`, `sharpen` |
| 9. All pages become one PDF | `pagesToPdf` in `pages.js` |

`scanworker.js` does the heavy work off the screen's thread. `scanner.js` has the screens: the camera, all pages, one page, and setting corners by hand. A scan that isn't saved yet is kept on the device. Photos chosen from the library go the same way, without the live tips.

## A sheet that isn't flat

Paper bends but doesn't stretch, so a bent page is a plane rolled along one direction. `rolled` in `engine/scansheet.js` looks for the sheet that agrees best with what the photo shows: its four edges, the staff lines (each lies at one height of the page) and the ends of the staves (below each other on nearly every page). Whatever doesn't agree counts less and less, so the edges of other sheets in a stack don't matter. A page with straight edges is treated as flat when that explains the photo nearly as well.

Known limit: a sheet that curls at its top or bottom instead of its sides comes out up to 4% too wide.

### Compared with Apple's document scanning

Both were given the same 81 iPhone photos of 10 printed pages (Greg Clarke's "Sheet Music Scanner test set", CC BY 4.0). Apple's side is the Vision framework's document finder, its perspective correction and its document enhancer; whether the Notes app uses exactly these isn't known.

The first two numbers say how far a spot on the page is from where it belongs, in thousandths of the page's width: half of the spots are closer than the first, 9 of 10 closer than the second. The last one is the error in the page's shape. Smaller is better.

| Photos | ScoreAtlas | Apple |
|---|---|---|
| lying flat (20) | 1.1 / 2.0, 0.5% | 1.3 / 2.6, 1.3% |
| in shadow (10) | 0.9 / 1.7, 0.5% | 1.2 / 2.4, 0.7% |
| from the side (10) | 1.4 / 2.4, 0.7% | 1.9 / 4.4, 7.0% |
| a stack on a stand (10) | 1.0 / 1.9, 0.6% | 1.2 / 2.3, 2.7% |
| bent (21) | 2.3 / 4.1, 0.6% | 10.7 / 18.1, 6.7% |
| bent, in shadow (10) | 3.6 / 7.0, 0.5% | 11.5 / 20.6, 5.7% |

## The page finder

The network was trained on made-up scenes: a page, a stack, an open book or two pages side by side, on desks, pianos and in rooms, with fingers, cables, shadows and lamps. Everything in them is free to use: public domain or newly engraved pages, and textures and rooms from Poly Haven (CC0). It was tested on scenes it had never seen and on SmartDoc 2015 (CC BY 4.0, real phone videos of pages, used only for testing).

| Test | right page | wrong picture | "cut off" though it isn't | nothing found |
|---|---|---|---|---|
| 240 made-up scenes | 93.8% | 3.8% | 2.5% | 0% |
| SmartDoc, cropped so that the page fills the picture (173) | 96.0% | 0.6% | 2.9% | 0.6% |
| the same, with a corner of the page at the picture's very edge (245) | 78% | 2% | 18% | 2% |
| SmartDoc as filmed, with a very small page (600); the app says "Move closer" there | 71.5% | 15.5% | 0.2% | 12.8% |

Weak spots: loose sheets lying on each other, and a white page on a white desk.

## The photo check

`photocheck.js` gives a photo one number: how wide the step from paper to ink is, plus the paper's grain, minus how clearly the staff lines stand out. Above the limit (`soft` in `LIMITS`) the photo is refused, with the reason in plain words. Photos that are too small, too slanted or in very deep shadow are refused too. "Keep it anyway" overrides it.

The limits were fitted on photographed pages of public domain pieces, read by Audiveris and compared with the true score. A photo counts as fine when it costs at most 5 points of correct notes compared with a good photo of the same piece, and as bad from 15 points on. Over 546 photos of 26 pieces, 4.0% of the fine ones were refused and 5.4% of the bad ones let through. (20 of the 26 pieces were also used to choose the limits.)

What a fault costs, as the share of notes read right (a good photo gives 83%): dark 81, shadow 83, from an angle 82, far away 81, bent page 83, blurred 69, camera moved 36. So holding still matters most.

## Speed

A look at the camera picture takes 0.03 to 0.07 seconds on a computer with 4 cores. A photo of 12 megapixels is in after 1.6 to 1.9 seconds, and finished a few seconds later.

Safari's JavaScript engine can be ten times slower than Chrome's in the same loop: the network's loops were, as long as they worked on slices (`subarray`) of its numbers. [Bun](https://bun.sh) runs on Safari's engine, so `bun tests/scan-unit.js` shows such differences without an iPad.

## Tests

- `tests/scan-unit.js`: the engine without a camera, including a sheet rolled around a cylinder.
- `tests/scanner.cjs`: the screens with a pretend camera, photos from the library, Edit pages, and a device without a camera.

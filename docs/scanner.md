# The scanner (plan, 2026-12-24)

The owner's order: turn "take a photo" into a built-in scanner like Genius Scan, not in version 1.2. The Photos button comes out together with it. The owner sees it and says yes before it goes live.

## What Apple gives us, and what it doesn't

| | Apple's document scanner (`VNDocumentCameraViewController`) | Our own camera view |
|---|---|---|
| Finds the page, crops, straightens, takes the picture by itself | yes | yes: Apple's page finder (`VNDetectDocumentSegmentationRequest`, iPadOS 15 and up) on every camera picture |
| Several pages, retake, reorder, delete | in its own look | in ours |
| Live tips in plain words ("Too dark ...") | no, and it doesn't tell us what it sees | yes |
| Refuses a picture that would read badly | no | yes |

So: our own view, with Apple's page finder inside. Safari can't do it well enough: its camera gives a video picture, not the 12-megapixel photo the notes need. The web app keeps choosing photos, with the same checks.

## How it is built

- **Swift (one small plugin, `native/plugins/scanner`): only what needs the iPad.** Camera, page corners, the tilt of the iPad, and a few plain numbers per picture (the camera's own light and focus, movement, size of the page), ten times a second; the photo itself, cropped and straightened (`CIPerspectiveCorrection`).
- **Everything else in the web part:** the screens, the words, the limits. So the tests run without an iPad (a pretend camera plays recorded numbers).
- `engine/photocheck.js` (there, 2026-12-25): measures the straightened page itself: how wide the edges are, how dark the staff lines, grain, shadow, each relative to the page's own staff lines, half a second per page. **It decides**, on the photo just taken and on photos from the library alike. The camera's live tips only help to get there: they come from cheaper numbers (light and focus the camera reports, movement, corners).
- Evening out the light and sharpening: already there (`evenLight`, `sharper` in `server/clean.mjs`, tested on photographed pages 2026-12-24); it moves onto the iPad with the page finding, so what the pianist sees is what is read.
- Nothing leaves the iPad until the pianist asks for the piece to be read.

## Screens

1. **Library, +:** Scan pages, Photos, Files.
2. **Camera:** the live picture; a line around the page that was found; one tip at the top; Auto on or off; the round button; the last page as a small picture with the number of pages; Done.
3. **Pages:** all pages in order: drag to reorder, tap for Retake, Turn, Corners, Delete; Add page; Save (the name can be typed at once).
4. **Photos that aren't good enough:** the good ones are in. Each of the others with its picture, the reason, and Scan it now.

## Tips

One at a time, the most important first, up for at least a second so that it doesn't flicker, and read out by VoiceOver.

| Order | What is seen | Tip |
|---|---|---|
| 1 | no page | Point the camera at the page |
| 2 | a corner outside the picture | Part of the page is cut off |
| 3 | too little light | Too dark, move somewhere brighter |
| 4 | light uneven beyond what `evenLight` repairs | There's a shadow on the page |
| 5 | a bright spot without ink | Light is shining on the page, tilt it a little |
| 6 | corners far from a rectangle | Hold the iPad flat above the page |
| 7 | staff lines too close together for the reader | Move closer |
| 8 | moving, or not sharp yet | Hold still |
| - | all good for half a second | (takes the picture; "Page 3" and a small click) |

## Tests: limits from how well the notes are read, not from how the photo looks

1. **Material:** the 26 public pieces, printed and photographed by the lab (`photo/photo.py`), 20 times each: one fault by itself at a random strength (blur, movement, darkness, shadow, angle, distance, bend; twice each), and six mixtures; and the clean scan. 26 x 21 = 546 readings, all on GitHub's computers (`photo/faults.py`, `jobs/faults.sh` in the lab).
2. **Truth:** notes right against the true score, compared with the clean scan of the same page. **Fine:** at most 5 points worse. **Bad:** 15 or more. Between: either answer is right, counted apart.
3. **Limits** fitted on half of the pieces, judged on the other half.
4. **What the owner gets:** how often a fine photo is refused (aim: under 5%), how often a bad one gets through (aim: under 10%), per fault.
5. **Best case first:** if even the best limits can't keep both under 15%, the numbers from the picture aren't enough. Then the check looks for the staff lines themselves (five even lines, `staffSpacing` in `server/clean.mjs`).
6. **Real paper:** the lab's photos are made up. Before it goes live: about 20 photos by the owner of one printed page of old music (well and badly taken on purpose), and one real scanning session.
7. **The screens:** browser tests with the pretend camera: every tip, retake, reorder, delete, a mix of good and bad photos, camera refused, the app put away in the middle, 30 pages; the same on GitHub's Macs in the simulator (it has no camera: the pretend one).

## Order of work

1. The photos and their readings, then the limits (steps 1 to 5). No screen before the best case is known.
2. `photocheck.js` for chosen photos, with screen 4.
3. The camera plugin and screens 2 and 3 with the pretend camera; pictures to the owner.
4. The owner presses Run in Xcode once and scans a few pages; then the 20 photos.
5. The owner's yes; then live with the next upload after 1.2.

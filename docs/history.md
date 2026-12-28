# ScoreAtlas history

What was built, measured, shipped and dropped, newest first, moved out of `CLAUDE.md` word for word on 2026-12-22. Search
it before testing an idea ("Look up what you've already tried first"). Nothing here is a current instruction: the rules
and the current state are in `CLAUDE.md`. Scratchpad paths are the lab's (in the private repository `scoreatlas-lab`; what older
entries call Drive's folder "Lab (Claude)" is there too since 2026-12-22, partly in its `archive/`).
Bar figures of the "one follower" experiments (shadow, TH, THP, HYB, HYBB) from before 2026-12-21 evening are flattered:
see the correction under the following roadmap.

## Releases and experiments

- **What the review of 1.3 found in the timer, Pause and the scanner (2026-12-28, web part 102), all fixed before release:** (a) the iPad may refuse the note recognizer while the app is left; a listen that failed then ended listening for notes for the rest of
  the session. Now it is tried again after Resume (`notelisten.js`; one that fails while playing still ends it). (b) Resume didn't stop a running Check my notes, as Follow does. (c) A page turned while paused kept the highlight at its old place on the screen.
  (d) On phones up to 393 wide, Stop was pushed off the screen by Listen again when the microphone was lost: the time and Pause make room then. (e) An edge of the paper whose curve couldn't be worked out counted as seen; now as not seen.
  Checks: `tests/notelisten-unit.js`, `tests/pause.cjs`, `tests/mic-stall.cjs`. Known limit: if iPadOS closes the app during a pause, the session stays in the history, but its report and what would have been learned from it are lost. Old and new scanner on 114 public photos: the same sizes, shapes and corners.
- **"Couldn't open ..." was wiped as soon as it appeared (2026-12-28, web part 102, for 1.3):** the test "a PDF without pages is refused" failed now and then on a busy computer, also with the live version. Cause, seen in a log of the
  status line: `show()` cleared the line when a page had been drawn, whatever it said by then. The page number shows before the page is drawn, so on a slow device a PDF picked in that moment failed first, and the page behind it wiped the message
  0.2 s later. `show()` now clears only what the line said when the drawing began, and sheet music being prepared no longer writes its progress over an error. Eight of the test at once beside six busy loops: 2 of 22 failed before, 0 of 120 after. Two new checks in `tests/trouble.cjs` force the order; both fail with the old app.
- **The scanner makes bent sheets flat (2026-12-27, web part 101, for ScoreAtlasDev first):** the page is looked for as a sheet rolled along one direction that agrees with its edges, its staff lines and the staves' ends (`engine/scansheet.js`; how and all numbers: `docs/scanner.md`).
  81 public iPhone photos laid over the pages as printed: bent pages 8.6 -> 2.3 thousandths of the width off (Apple's engine 10.7), photos from the side 9.0 -> 0.7% too wide (Apple's 7.0% too narrow), all 81 at least as good as Apple's. No gain: more turns, another focal length, staves of equal height.
- **A timer and Pause while following (2026-12-27, web part 100, for ScoreAtlasDev first; design OK'd by the owner the same day):** the time counts the sound heard (the engine's clock), so it stands
  still in a pause by itself, as do the recording and the followers (their code is untouched). Pause lets go of the microphone and keeps the feature extractor (`Microphone.pause`), the session is saved in the history
  at every pause and replaced at Stop (one session); leaving the app or locking the screen pauses instead of stopping. The history shows the same seconds as the timer (before: rounded to minutes). Found on the way: a microphone
  stopped while it was still starting stayed on; after a second change of the sample rate the clock jumped back.

- **Website, 2026-12-27 (owner's yes): the sides of the page turn it,** in the Étude and in Ode to Joy, with small arrows beside the page; the music goes on from the top of the page turned to. Bars between the sides (15% each) are still tapped to jump. Only `site/` and its tests; the app is unchanged.
- **Version 1.2 (build 38) is in the App Store since 2026-12-26, 15:54 UTC, and on the web since 2026-12-27 (web app 99):** `claude/next` came to `main` with its own files taken whole, because `main` still had the 1.1 numbers and a plain merge would have kept them. The app's code is the one tested for 1.2 (commit 3987e31: all 16 jobs on GitHub's computers).
  New on the web: silence isn't music (next entry), the scanner's shutter is heard. The website's front page now says "iPad and iPhone".
- **Silence no longer moves the page (tester sessions 915h51 and 6p5r24, 2026-12-24 and 25; owner's yes to build and test, 2026-12-25; for 1.2, in ScoreAtlasDev since update 24 = web app 99; on the web together with 1.2):**
  7 minutes of almost pure silence (median -92 dB, a normal session about -40), a few taps, no piano: after 17 s the app left the chosen page 7 for page 2. Two causes, two rules, one level:
  (a) "Music" was judged only against the room's own noise, so 11.9% of the moments counted as music. Now sound under -80 dB never does (`minLevel` in `engine/features.js`).
  (b) The iPad's and the iPhone's Transkun invent notes in silence (a median of 46 a listen in the 72-minute session's quiet parts). **Cause: the 16-bit arithmetic of Apple's Neural Engine.** The very sound the phone had listened to (kept by ScoreAtlasDev since update 23: `listened.wav`, and the notes in `heard` and `all`) gives 28 notes there, 0 with the same network in 32 bit, and 0 in 27 looks with the same Swift code and 16-bit model on a Mac without that chip. Now a note in whose first 0.15 s nothing reaches -80 dB isn't handed on (`notelisten.js`): 97.5% of the invented notes, 0 to 0.05% of the real ones (0.44% in one session).
  Why -80 and not the review's -65: public set, 36 pieces, three tempo seeds, right bar with page flips, checked twice: as loud as the owner's iPad -80 / -75 / -70 / -65 dB: 0 / -0.1 / -0.2 / -0.4 points; 10 dB quieter 0 / -0.2 / -1.0 / -2.8; 20 dB quieter -0.4 / -1.9 / -5.8 / -18. (The -65 of the review was measured on 10 minutes of one session.) -80 stops every move in 915h51; in 6p5r24 the noise of putting the phone down still gives one false start, the far jumps are gone.
  The owner's nine sessions, right / wrong bar / right page: 93.34/1.41/97.54 -> 93.64/1.37/97.55, second tempo set 93.20/1.41/97.31 -> 93.42/1.32/97.34; right page after a restart within 2 / 4 s: 45 / 69 -> 48 / 72 of 79. Five sessions with the invented notes put into the long pauses (that is today's app; earlier replays never had them): 92.03/1.70/96.97 -> 92.58/1.64/97.37.
  In their long pauses (123 of them, 66 minutes) the leading follower moved 252 times, 164 of them more than 8 bars; now 48 and 22 (two separate programs; `ts18/pauses.mjs`, `pauses2.py` in the lab). Such moments aren't judged by "right bar": nobody plays.
- **The scanner's shutter is heard (owner, 2026-12-25: "I think adding a shutter sound would be cool"; "Yes, the click works, and it sounds good. In silent mode, it made no sound"):** `docs/scanner.md`.
- **ScoreAtlasDev fetches an update again after a break (2026-12-25):** its updater asked GitHub for every file the older update didn't have, although Xcode's build had most of them, and threw everything away when GitHub refused one (seen twice on the owner's iPad). Now it takes what an interrupted download, the update before and Xcode's build already have, and goes on where it stopped (`SceneDelegate.swift`, test builds only: needs a pull and Run).
- **The page check can't get stuck, and no small picture is missing (2026-12-25, web app v95, live: the owner's yes for "the page fixing (with Cut in two) and the faster page display after a jump"):** a page moved in Edit pages while the small pictures were still being drawn made the list skip the next one, which stayed blank until Edit pages was opened again (the saved pages were always right). Now always the first page without its picture is drawn. A page whose drawing never ends (never seen, only made in the test) would have held up the reading for good: after 20 seconds the check gives up and the piece is read as it is. Both in `tests/sheets.cjs`, which fails on the code before. The update from the real 1.1 (commit 784deb8) keeps everything: `OLD=784deb8 node tests/update-reread.cjs`.
- **A loop stayed on when another piece was opened (2026-12-25, web app v94; there since loops exist):** in the new piece it held page turns at bars nobody had chosen, and with a loop on a piece without sheet music didn't open at all ("Cannot read properties of null"). Now a loop ends with its piece (`tests/test16.cjs`). Found by random tapping (`brk/monkey2.cjs` in the lab: scanner, Edit pages, iPhone sizes; 13 runs, 5,000 steps, nothing else).
  With it: Edit pages tapped at random (`brk/cutmonkey.cjs`: cutting, turning, moving, then every saved page compared with what was shown: 32 rounds, all right); the look at the pages before reading stops after ten seconds when eight pages from all over the piece lie right (60 color scans: 84 -> 12 s); `tests/all.mjs` says where a test that had to be stopped stood still.
- **Every screen at every size (2026-12-25, web app v93, `tests/narrow.cjs`):** five iPhone sizes and three iPad ones, upright and on their side, 15 screens each, scrolled to the end: is anything outside the screen, cut off, or under something else? Found: on every iPhone the open metronome lay over the Mark toolbar when that sat at the bottom or a side (Done out of reach; now it steps aside while marking and goes on clicking; on a small iPad it moves up); on the narrowest screens (320) the History tabs, the metronome's tempo, the Mark tools and "Take out" in Edit pages didn't fit.
  With it: a photographed page with one line of piano music is no longer turned upside down (its two clefs differ, so they say nothing), and pages cropped in another app are read as they show (the reader saw what was cut away, too).
  `tests/far-jump.cjs` failed on GitHub because it wanted page 4 found within 8 s; careful jumping takes 4 to 11 s in these scales that sound alike, so now it may take as long as page 4 is played.
- **Pages on their side, upside down or two on a sheet are put right before reading (2026-12-25, `sheetWays`, `waysOf` in `engine/upright.js`; `oddSheets`, `putRight` in `app.js`; Cut in two in Edit pages).** Never tested before: one public sonata as people's copiers make PDFs. On its side the reader found no music at all, upside down 6.9% of the notes, and with two pages
  on a sheet it read 84.3%, but nearly every bar was marked in the wrong place. Now the app looks at the pages before it sends them (about 0.15 s each here); if some lie wrongly, Edit pages opens with them turned and cut, the pianist saves, and those are read: 94.3% from the sheets on their side, 93.9% from the double ones, 92.2% from the plain pages. Cancel: not read; asked again, read as they are.
  Measured on 414 engraved, 182 scanned and 132 wide pages and 194 made-up double sheets (`odd/ways.mjs` in the lab): none of the 922 upright sheets would be turned, no single page would be cut, the fold is found on 193 of 194 engraved double sheets (49 of 51 scanned); of 2,766 turned sheets 9 come out wrong by themselves and 211 can’t tell, and those go the way the rest of the piece goes.
  The double sheet is cut first and each half asked for itself (180 degrees: 49 -> 89 of 90 right). Found on the way: a page with one line of piano music was turned upside down by the scanner too (its two clefs differ, so they say nothing): now it stays. And a PDF cropped in another app was read with what had been cut away: the server reads only what shows. Two reviews found 17 mistakes in it, 16 fixed (two lines of melody aren't turned: they look like one line of piano music, and turning those wrongly was worse). `tests/sheets.cjs`.
- **A page without music in the middle of a piece is named (2026-12-25, `server/reader.mjs`).** One hopelessly blurred page among three: the reader leaves it out and reads the others, but the app said nothing. Pages between others on which no music was found are now named like those the reader broke down on ("No music could be read on page 2 ..."); title pages and empty
  last pages aren't. Of 546 photographed pieces only 2 passed the photo check and gave no music at all, and one of them reads well when tried again: no fault in the reader, no change to the check.
- **Bars found on gray paper (2026-12-25, `whitePaper`, `bySystemLine` in `engine/layout.js`; `LAYOUT_VERSION` 5).** Found by testing the whole chain (scanned, read, bars marked): on the public libraries' scans, whose paper is gray or yellow, the highlight sat in the wrong place on three bars of four. Everything darker than 200 counted as
  ink, and that paper is 177 to 194. Now such paper is made white first and faint print black. Second fault, older: one stray "staff" (five even lines of text) made the finder give up on the line that joins two staves, so each hand got bars of its own; the condition was the wrong way round. Measured on 116 pages of 16 public pieces, the
  archive's color photographs and its PDF against the PDF's own black-and-white layer (`scan/boxtest.mjs` in the lab): bars within 3% of the page of the right place 25.4% -> 93.2% and 24.2% -> 95.9%; the grouping alone is 8 points of it. 335 clean pages (the owner's four pieces and the 36 engraved ones): the same to the last digit on 333, two pages of
  which every hand was a line of its own now right. Checked a second way in the app itself. Tried and worse: sharpening instead of darkening (91 to 93%), both together. The darkening is limited by the paper's grain, and lines of music are only shared out when their sizes differ (two pianos stay as they are): both found by the review, both in `tests/layout-unit.js`. Pieces find their bars again when they are next opened, and keep what was learned from playing (it used to be thrown away then).
- **A far page is drawn before its place counts (2026-12-25, `takeVote` in `app.js`).** A jump had to wait for the picture as well: a scan from a public library takes 1.5 to 3 s to unpack on the lab's computer (the owner's Henle 0.1 s), and no replay ever counted that. In the owner's nine sessions
  the page shown after a far jump was the candidate of two or more followers half a second earlier in the middle case, a second in a quarter of them (`ab/foundlead.mjs`): it is drawn from then on, less than one page a minute for nothing. What is decided, and when, stays the same, so wrong jumps can't change.
  With drawing slowed to 1.2 s the page stands there after 0.01 to 0.75 s instead of 1.2 (`tests/far-jump.cjs`). Tester sessions now write down how long each page took to show (event `drawn`).
- **The scanner (owner, 2026-12-24: 'turn "take a photo" into a built-in scanner, like Genius Scan'; 2026-12-25: "you have my go-ahead with the scanner ... just show me pictures and report back").** How it works and every number: `docs/scanner.md`. In short: a small network of our own finds the page in the camera's picture (right on 94% of made-up scenes, 96% of real
  phone videos), one tip in plain words, the picture is taken by itself, the page cut out, flattened and whitened, open books as two pages; photos from the library go the same way; everything on the device. The photo check was fitted on 420 photographed pages of 20 public pieces that were really read, and tried with the finished code on 546 of 26: **4.0% of the photos that read well are refused, 5.4% of the bad ones get through**
  (worked out twice; 3.6 and 7.4% on pieces that had no say in it; the first figures told to the owner, 3.2 and 9.4%, came from 19 pieces). Sharpening brings 59.6 -> 69.3% of the notes right over all 546; movement of the camera costs most (35.7%), light, shadow and angle nearly nothing.
  Three rounds of review found 34 mistakes, all fixed; attacks on it three more (a black photo was accepted; two pages of scales in a row were taken for one; a slow device never took the picture). Learned: a page that bends strongly was flattened only in part, and the photos' numbers showed it, not the look; and a first repair of that made open books worse, seen only because the old book test was run again.
- **The iPhone (owner, 2026-12-25: "available for the iphone as well on our next app store upload so that you can scan pieces from your phone also").** The same app on a small screen: every window fits from 320 points on, Send is in the Library's "•••" menu too and one piece that arrives opens by itself, a piece or setlist can be sent to another device (`sendMusic`), texts say iPhone or iPad after the device, store pictures of its own; an iPhone set to silent plays the metronome and Hear the music all the same (`soundAs` in `app.js`: a page's sound is silenced with the ringer unless it says "playback"; only on the iPhone, on an iPad it would stop other apps' music). GitHub's Macs compile it and start it on both. The owner adds iPhone in Xcode
  (Supported Destinations; `release/README.md`): the project file is theirs. **Held sideways** the whole page was as small as a stamp (310 of 874 points wide): now it is as wide as the screen (without notes under the camera's island), a turn goes on by the lines that didn't show yet, and Follow and Hear the music bring the
  line that is played to the top, the next one below (`wide` in `app.js`; any window lower than 480 points and wider than 1.4 times that; `tests/sideways.cjs`: the played bar on the screen in 417 of 417 looks). Apple lets nobody take a device away again (Technical Q&A QA1623).
- **One kind of motion for one kind of thing (owner, 2026-12-25: "These transitions need to be uniform and applied everywhere if they are applied to one place"; web app v87, published the same day).** Measured before: the mark glided to the next
  choice in the History tabs, the appearance and the Mark tools, but in none of the hands, the library's tabs or most of the metronome's, and inks, highlighter, fingers and stamps had no moving mark at all. Now every row of choices goes through `pills`
  (`motion.js`), content comes from the side the mark went to (`arrive`), boxes change their height (`stretch`), details open like a drawer (`unfold`), the Mark toolbar changes shape (`reshape`), small panels fade in place. Heavy work after a choice waits until
  the mark has arrived (`landed`, 0.44 s): choosing a hand stuttered for 0.5 to 0.9 s before. The website's tools have the same moving mark. Tests found one real fault: the stage could be scrolled by 13 pixels, so markings sat beside the finger (now `overflow: clip`).
  The website's tab icon got a new address (`favicon.ico`): browsers went on showing the old logo they had kept.
- **Hearing the notes sooner, best possible case (2026-12-25, parked).** With notes heard half a second earlier, careful jumps would bring the right page within 2 s of a restart 58.2% instead of 53.4% of the time and within 4 s 91.1 instead of 86.3, but only
  90.4% of the jumps land right instead of 96.3%: against the owner's "sure first".
- **A scanned piece named by its printed title (2026-12-25, dropped):** the title was read right on 1 of 3 of the owner's pieces; the name stays "Scan, Dec 25" with the box ready to type.
- **Sure first (owner, 2026-12-24: "I'd rather the app wait a little longer and be sure than jump to the wrong spot"; web app v84, published 2026-12-25 with the owner's yes to these numbers: "Publish the careful jumps").**
  A place the follower in charge has jumped to (more than 4 bars back or 6 on) counts once four of the five followers have agreed on it (within 2 bars) for half a second; the time stands still while they are unsure. **Sooner when what they hear speaks clearly for it:** at a chance of 85% of being right, 0.3 s are enough;
  under 40% the page waits on, up to 9 s. The chance is a logistic model of how many are sure, how much of the notes' belief is there, how much better the notes fit there than anywhere far away, and the sound (`VOTE_SETTINGS.clear`, `chance`), fitted on 2,033 jumps in 23 public scans, never on the owner's sessions.
  Until then the page stays and the highlight waits (`Vote` in `engine/voters.js`, `evidence` in `follower.js` and `notebelief.js`; `jumpHeld`, `placeSure` in `app.js`). At once count: walking on (over a long rest too), a place on the page the pianist turned to, "I'm here"; a pause starts everything afresh.
  **Counted the owner's way** (page jumps that land right | right page after a restart within 2 s, 4 s), at the six-second listener's pace, app until now -> the simulation the owner chose -> half a second alone -> with the evidence, full replays with the app's own code, checked twice: nine own sessions 82.7% -> 92.8 -> 93.1 -> **96.3%** |
  68.4, 92.1 -> 55.7, 91.1 -> 49.3, 85.3 -> **53.4, 86.3** (73 to 79 restarts; right bar 88.5, 98.2 -> 82.3, 95.6 of 390). On the same 86 restarts the right page is there within 4 s 80 times before, 76 now: of the four, three come after 4.3 to 5.1 s, one after 7.5 (`ab/slow.py`; bars 30 to 34 of the Schumann, a look-alike passage misread there).
  23 scans without flips 75.2% -> 83.6 -> 84.2 -> **84.7%** | 70.3, 84.7 -> **55.8, 80.1**; 13 unseen pieces without flips 60.6% -> 71.3 -> 71.1 -> **74.6%** | 58.2, 70.9 -> **47.9, 71.7**. Right/wrong bars: own 94.13/1.67 -> 93.34/1.41 (right page 97.76 -> 97.54; on the screen 96.49/2.95 -> 95.58/3.04), scans 90.14/5.58 -> 89.70/4.44
  with flips, 83.08/11.61 -> 81.20/9.30 without, unseen 85.40/8.86 -> 84.83/7.50 and 76.18/16.64 -> 75.18/13.53. Wrong bar jumps an hour: scans 66.9 -> 31.7, unseen 91.6 -> 36.7 (without flips). **The simulation the owner chose from was a little too fast:** its half second began with the first follower, not with the fourth.
  Longer waits (1 to 2 s) gain 1 to 4 points more and cost 5 to 15 of the right page within 4 s. Dropped: waits by how many agree at once, a longer wait for jumps ahead, agreement within 3, 4 or 6 bars (all the same); the half second started again at every short doubt (slower), or running on through it (more wrong jumps); evidence
  from look-alike copies of the place and the time since a pause (public pieces: the same or worse, 2026-12-25). Why like ideas had been dropped before: "right bar" was the yardstick, and there waiting costs as much as being wrong. Seven rounds of review found 35 mistakes on the way, 33 fixed, two left on purpose.
  The most important: the evidence was looked up where the follower is now instead of where the pianist was when the notes were played, so that everything measured with it before 23:00 on 2026-12-24 was too weak.
- **A finding of ours that was wrong (2026-12-24):** "the page after bar 121 of the Schumann comes 1.7 s late, every time": bar 122 is bar 120 note for note, and the timing tool (`ab/turntime.mjs` in the lab) had put the page's end two bars too early. The page came 0.7 to 1.0 s before it. Over nine sessions 279 page ends: median 0.9 s early, 23 late by more than 0.3 s.
- **Transitions, second round (owner, 2026-12-24, with a reel of eleven micro-interactions and one of design references; web app v81, published with the owner's yes: "New transitions can go live for the web app and atlas619 after this next round of iterations").** In the app: **the page follows the finger** (swiping pulls the page off the next one, which lies there already; back, the page
  before comes in over it; let go early and it goes back; a quick flick is enough; at the ends it gives a little), a button that now does something else changes its word and its width (Follow and Stop, Play and Pause, Tap again), the dark disc goes to the Mark tool that is picked, a bar held down fills up until Follow is told "I'm here", the highlight and a bar pointed at
  close in on their place, a card or page taken out or put in is seen going and coming. On the website: the fingering, the circle and "Listen for the left hand" are written as one arrives, the pen's disc, buttons as in the app, a line drawn under links. From the reel taken: button text that changes, the outline that closes in, the underline. Left out: the relay of arrows, headings that
  roll letter by letter, squares filling a button, an outline that draws itself, cards that tilt, a ring around the cursor (all need a mouse or say nothing). Looked at for comparison: 60fps.design (recordings of iPhone apps; Apple Books' page hangs on the finger), styles.refero.design; Awwwards could not be opened from here. Fixed on the way: with less motion asked for, a swipe while the pedal or
  Follow turned the page made two turns. Tests: `tests/motion.cjs`, `tests/site-play.cjs`. Not checked: how it feels on a real iPad.
- **Photos of pages (2026-12-24; taken out of version 1.2, on branch `claude/scanner`: the owner wants them together with the built-in scanner):** a Photos button in the library (and in Edit pages) makes one piece out of photos chosen together; the reader makes a photographed page even and sharp before it reads (`evenLight`, `sharper` in
  `server/clean.mjs`, `tests/photo-unit.js`). Measured on 26 public pieces printed and "photographed" by the lab (`photo/photo.py`: perspective, a bent page, light from one side, a shadow, blur, noise, JPEG), notes right (F1), today's cleaning -> even light -> even light and sharper: taken with care
  75.8 -> 74.4 -> **80.9** (better on 23 of 26), in passing 22.0 -> 38.6 -> **46.6** (25 of 26); averages worked out twice. All 30 real scans come out bit for bit as before (paper that is even within a factor of 1.2 is left alone: scans at most 1.18, photos taken in passing 1.8 to 2.5). In passing, the light costs most
  (one fault at a time on Chopin's op. 10/5: bend 92.2, angle 86.2, light 82.0, blur 66.9): Help says to hold the iPad still and level over the page, in even light.
- **Motion (owner, 2026-12-24, with a reel of ten transitions: "implement any transitions that are applicable to our website/app and will make our website/app better, more aesthetic, less AI"; web app v79).** Taken from the reel: the switch whose knob stretches as it slides, the pill that glides to the chosen one (front edge first), menus that
  grow out of their button and go back into it, a page that leans as it is dragged. Our own: **the page turns from the top** (the new first line is there at once, the line still being played goes last; the website's iPad and its own pages turn the same way); a piece grows out of its small picture in the library and goes back into it; the bars light up once, in playing order, when the
  sheet music is in place; the player folds into its dot while following; rows and pages glide to their new place; on the website the stage's light pages go dark as one arrives. Left out: magnetic buttons (no cursor on an iPad), the liquid heart (nothing to like), a search behind an icon (there is room for the field), hold to confirm (tapping again is easier to find, and works with VoiceOver; the lock
  has it), pages that fade in while scrolling, a curling page (it hides the notes). An earlier half-page turn stays without motion: the page below is still in use.

- **Eighth diagnostic (2026-12-24, web app v75's engine, reader 17, the six-second listener's pace, three seeds):** right/wrong bar/right page and the points missing 0-2 s, 2-8 s, 8 s and more after a jump, as read (with the true score). 23 scans, flips: 90.32/5.63/97.30, 4.33 1.88 3.47 (92.56/4.15/98.70, 4.05 1.57 1.82); without: 84.37/10.55/88.67, 5.43 4.05 6.16 (86.46/9.70/90.29, 4.94 3.58 5.02).
  13 unseen pieces, flips: 85.59/8.74/96.89, 5.43 3.35 5.63 (90.87/5.09/97.77, 4.91 1.96 2.26); without: 76.25/16.43/83.37, 6.46 7.12 10.16 (79.93/14.53/83.31, 6.31 5.60 8.16). Against the old pace: scans +0.56/-0.35 with flips, nothing without; unseen +0.8/-0.5 and +1.6/-1.4.
  **Corrected: most of "the first 2 seconds" can't be won.** The practice test judges at 0.11, 0.61, 1.11 and 1.61 s after a jump; the first two come before a note can have arrived and make up 3.5 of the 4.3 points (0-0.5 s 2.02, 0.5-1 s 1.47, 1-1.5 s 0.56, 1.5-2 s 0.39). So the most any follower could reach is about 96%, and earlier sentences like "the first 2 seconds are half of what is missing" sounded winnable when they weren't.
  Haydn 39/1 and Paganini 6 with the true score: no wrong stretch of 6 s or more, only slips of a few bars.
- **Transcoda tried once more (2026-12-24, the owner's wish) and dropped:** 24 scans / 7 unseen pieces, notes right (F1): ours 84.57/84.88, Transcoda alone 79.89/77.12, the best rule for taking single bars from it 85.60/85.20, worth at best +0.15 right bar, for a second reader of hundreds of megabytes on the server.
- **A mistake in the answer keys, found and corrected (2026-12-24): the owner's sessions were better than every figure given so far.** The keys looked at single moments of 2 s and sometimes took a bar that only sounds alike. Tested where the truth is known (practice made of 12 public recordings, four seeds, `ab/keytest.mjs`): 5.4 to 5.9% of the old keys' moments were wrong; the new ones look at the whole path of the playing, forward and backward (`ab/pathkey.mjs`): 1.0 to 1.7% wrong, with more moments judged. The app's own timeline is never looked at.
  Today's follower on the owner's eight sessions, right/wrong bar and right page, checked twice: 93.4/1.9/97.4 (the old keys said 89.9/6.1/93.5); on the screen 96.1 right, 3.3 wrong, 0.6 nothing. The decisions made with the old keys were judged again and all stand: learned trills 91.7/2.3/96.6 -> 92.8/2.0/97.3, reader 17 93.1/1.9/97.3, the ear for noisy rooms 93.4/1.9/97.4; of 164 older experiments still on disk none beats today's app by more than 0.3. Figures on the public pieces were never affected (their truth is known). Every older figure of the owner's sessions below shows too many wrong bars.
- **Session of 2026-12-24 (Schumann concerto, 72 min, the first with the six-second listener):** what the iPad showed: 91.9/2.1/97.8 (the two sessions of the day before 91.4/2.3/97.8 and 94.0/1.6/97.8). First 2 s after a jump 61% right, 12% wrong (34 and 30 the day before), the next 2 s 93 and 5 (84 and 8). A listen takes 0.19 s instead of 0.38, 7,537 in 72 minutes, the iPad busy 32% of the time instead of 50, only 6 listens slowed. The same playing followed with either listener in the lab: 92.1/3.0/96.8 -> 92.9/2.4/97.2. Far pages flashing up: 7 times (1.0 in 10 minutes; before the five followers 5.6). The pianist turned by hand 10 times, 9 of them to start a passage again.
- **Website: "The privacy, support, terms, and open source page all still have the old color scheme and odd spacing" (owner, 2026-12-24; live the same day).** Two causes. (1) That morning's fix was in `server/Caddyfile` ("ask for every page"), but Caddy only reads it when it starts, and nothing started it again: until 16:40 UTC it still told browsers to show a kept page for up to a day. (2) The pages and their style sheet were two files, kept apart: a new page with the old style sheet gave the old white look with a gap (seen again in the lab).
  Now every page carries its styles with it, `CADDYFILE` in `server/compose.yaml` is the settings' fingerprint (a change starts Caddy again; `release-unit.js` checks it), and the pages are made of the first page's own pieces (`tests/site-links.cjs` compares colors, sizes and edges at three widths). Lesson: after a change to the server, ask the live server, not the file.
- **Seventh diagnostic (2026-12-24, web app v74's ear, reader 17, iPad's pace, three seeds; two scripts agree):** right/wrong bar, as read -> with the true score. 23 scans: with page flips 89.76/5.98 -> 91.95/4.48, without 84.51/10.41 -> 85.91/9.94. 13 pieces never used for tuning: 84.81/9.23 -> 90.17/5.26 and 74.68/17.85 -> 80.83/13.57.
  Points missing by time since the last jump (0-2 s, 2-8 s, 8 s and more), with flips: scans 4.8, 1.8, 3.6 (true score 4.6, 1.7, 1.8); unseen pieces 5.7, 3.6, 5.9 (true score 5.4, 2.0, 2.4). So the first two seconds hardly depend on the reading; the long wrong stretches do.
  They sit in few places: Liszt's Etude 11 bars 6-9, 48 and 72-77, Mephisto 678-684 (sextuplets, a missed bar line, a missed key change), Debussy's Reflets 14, 51-52 and 79-82, Glinka 56-70 (a cadenza in small notes over four lines without a bar line); on the scans Chopin's Sonata 2, 4th movement (32% missing, 10% with the true score) and the Arabeske's copies.
- **Sessions longer than half an hour (web app v75, 2026-12-24; found by letting Follow run for three hours; the App Store's 1.1 has it too).** The sound of a session was kept for its *first* 30 minutes: Listen back lacked the end, and Check my notes, which listens to
  the last 12 minutes played, had nothing to listen to (same test, sound ending early: 0 or 12 notes checked where 160 were played; no false "missed"), so long sessions taught the app no notes, clefs, bars or trills. Now the *last* 30 minutes are kept (as ScoreAtlasDev did already), and only
  bars that still have sound get a ▶ and a check. The practice log stopped after an hour, silently: loop repetitions no longer counted (450 of 1,350 in three hours), so the tempo ladder stood still. Now three hours (live report 20 ms once a second, final one 0.5 s, 60 MB). `brk/long.mjs`, `brk/longhind.mjs` in the lab; `tests/score-follow.cjs`, `tests/recorder-unit.js`.
- **Reader 17 on all eight Schumann sessions with learned bars and trills (2026-12-24, 4,944 moments, checked twice):** right bar 89.39 -> 89.94 and 89.48 -> 89.77 (two listening paces), wrong 5.86 -> 6.02 and 5.53 -> 5.90, page the same (93.57, 93.65), on the screen 91.57/7.95 -> 91.73/7.83 and 91.61/7.85 -> 91.65/7.91: no difference in following there. The 49 public pieces +0.28/-0.20, and 242 more naturals of the Schumann are known to Check my notes (340 -> 582).
- **Bars learned from other pianists, on the hard unseen pieces (2026-12-24):** +0.11/-0.05 with flips, +0.11/-0.16 without (four pieces, five other pianists each), where perfect reading brings +4.4/-3.7 and +4.6/-3.0. Why so little: `nadd2/barwhy.mjs`, `barway.mjs` in the lab: half of what is missing stands in runs of more than 6 badly read bars, in cadenza bars played far longer than read, or at the very start or end of a piece, where no well-read bar stands on one side. *Best case, 13 unseen pieces, three seeds, every bar read under 60% right given its true notes and times:* with flips 84.70/9.27/96.63 -> 85.99/8.70/97.26, without 74.73/17.76/81.72 -> 75.45/17.56/81.49, both within luck (Liszt's Etude 11 and Glinka +6, Debussy -3): **dropped**, as were larger gaps between the well-read bars (one to three more bars learned). The score file of Schubert's Impromptu op. 90 no. 2 has no 8va lines: 20 of its 282 bars are an octave too low (`ab/keyoct.mjs`; all other keys are fine), and the bars the app learns there are right.
- **Dropped 2026-12-24:** *misread bars mended from their copy elsewhere in the piece* (a quarter of the notes on the scans stand in bars printed twice; with the best-read copy for every bar +0.8 points of right pitches, with a perfect choice among the copies one can find without the true score +0.4, with a real rule +0.05: about as many bars got worse as better; note times gain more, +0.7, but right times never helped following; `ab/copymend.mjs`).
  *The tempo limit of 3* (Chopin's Sonata 2, 4th movement, is played 3.77 times as fast as read; with 3.77 allowed 68 -> 70% right, one piece: not worth it; its real trouble is one bar read as two at the return of the opening, after which the cleaner copy at the start wins).
- **Updates that come whole, and a new ear for noisy rooms (web app v74, 2026-12-24; both found by attacking the app).**
  *Updates (web app only; the App Store app carries its files with it):* until v73 every file of a new version was fetched by itself, with the old copy for a slow one, and new files replaced old ones one by one. From v65 to v74 one slow file (`store.js`)
  or a connection lost after 8 to 30 files was enough: the app didn't start, and without internet it stayed so. Now the app always starts from the kept files, all of one version; a new version is fetched beside them, every file checked by its
  fingerprint (`SUMS` in `sw.js`, written by `npm run build` in `native/`), and used only when complete: at once if nobody touched the app and it isn't busy, else at the next opening; never while a second window is in use; a version that doesn't start is replaced by the next
  (the logic is in `index.html`, not `app.js`). It also starts faster (no question to the website for each file). `tests/update.cjs`. The one load that brings v74 itself still runs under the old rules.
  *A reading is deleted on the server only once it is saved on the iPad* (before: closing the app at that moment lost it), and one that can't be saved says so. *With a partner or alone* is in the backup now (the only thing missing of 1,047 stored values, `brk/roundtrip.cjs` in the lab).
  *The ear:* a note that stands out of the room's noise for 0.1 s counts as playing, although the whole sound is no louder than the room; the room is learned while playing under a fan, but never from a louder sound at once (a soft chord right after a loud one was silent: 0% -> 100% heard); a sound that only stays
  (a hum that starts in a pause) is the room again after 3 to 9 s, where the first version of this ear took it for music for 40 s; talk and the piano's tuning are judged only by what stands out. Right/wrong bars and right page, before -> after, three seeds, checked twice:

  | | with page flips | without |
  |---|---|---|
  | 23 scans | 89.48/5.78/97.37 -> 89.77/5.98/97.37 | 84.17/10.20/88.69 -> 84.53/10.40/88.86 |
  | 36 lab pages | 88.69/6.80/98.35 -> 89.17/6.61/98.62 | 83.93/10.96/89.49 -> 83.97/11.12/89.32 |
  | scans, a fan 10 dB below the piano | 81.89/4.69/96.87 -> 87.52/4.84/97.47 | 76.54/9.30/86.12 -> 82.27/9.23/88.59 |
  | lab pages, the same fan | 80.57/5.67/96.81 -> 86.77/5.68/98.56 | 76.37/8.82/87.54 -> 81.36/9.85/88.84 |

  The owner's eight sessions: 89.39/5.86/93.57 -> 90.56/5.40/93.63 at their iPad's pace (89.48/5.53/93.68 -> 90.55/5.58/93.55 a little faster), on the screen 91.57/7.95 -> 91.85/7.61. The website's own tracker keeps the old hearing (with the new one talking moves its place).
  Costs: the inner notes of a soft chord held over 3 s under a fan fade a little sooner; a hum far louder than the room still counts as music for up to a minute, as before.
- **A half step at half price, second look (dropped for good 2026-12-24):** with reader 17 and the new ear: scans +0.08/-0.04 with flips, +0.21/-0.25 without; unseen pieces +0.47/-0.38 with, -0.62/+0.72 without: luck. Also dropped: how long a pause must be before the follower waits (no effect).
- **Sheet music that landed on the wrong piece (web app v73, 2026-12-24; found by the attack on the app, very old: the App Store's 1.1 has it too).** Preparing sheet music takes many seconds for a long piece, and the app wrote the result to whichever piece was
  open at the end: opening another one meanwhile replaced that one's sheet music and forgot what was learned from playing it. Now the preparing belongs to the piece it was begun for and is always finished: with another piece open it is saved
  where it belongs ("The sheet music for “…” is ready"), while the pianist plays it waits for the end of the playing (and of the look back over the session), one at a time (`addScore`/`makeScore` in `app.js`). Heavy work off the
  screen's thread (a 40-page concerto froze it for 11 s). Also mended, all from the same family: Edit pages saved over another piece that was opened while it saved, or although Cancel was tapped; a change made on the pages while they were being saved was
  lost; a reading from the server was thrown away when it couldn't be put in place at once, a newer one with it; Forget what it learned and Apply worked from the sheet music as it was at the tap; removed sheet music came back; several files added at once cut
  off the playing. First version of the fix (give up and say so) dropped after the review: it only moved the loss. Tests: `trouble.cjs`, part "switched" (it fails on v72). Five review rounds.
- **The metronome, setlists, big backups (web app v72, 2026-12-24; the owner: "Try as hard as you can to break it ... and fix all the problems that you end up finding").** (1) **The metronome** clicked into the app's own ear: eight pieces 88.9/6.3/96.9, with clicks of 6 times the
  average loudness 85.0/8.0/95.6; while the app listens the click is now a short soft one above the piano's notes (4.8 to 5.6 kHz): the same as without a click. Transkun never minded clicks, and still hears 97% of the notes with a
  fan 10 dB below. (2) **A setlist changed while it is played** kept the old order for the pedal (a piece added, moved or taken out, in it twice, all taken out). (3) Edit pages: one page that can't be drawn no longer stops the others; pages scroll as fast on every screen while one is dragged.
  (4) **The backup of a big library** was made in memory four times over: 320 MB of music took 1832 MB (now 406) and 1228 MB to put back (now 765); an iPad can end an app that takes that much. A backup that can't be read to its end changes nothing at all (one
  transaction over everything). (5) Website, in Safari only: a page of
  music that failed to load wasn't asked for again (Safari doesn't ask twice for one address). (6) The tempo graph's last two labels overlapped. Tests: `test16-unit.js`, `phasec.cjs`, `trouble.cjs`. All ten App Store pictures new (`tools/make_screenshots.cjs`). In work, not in this version: how the app hears in a noisy room and soft after loud (branch `claude/hearing`). **A big echoing room** (22 scans; the echo as loud as the playing): dying away in 1.5 s 88.2/8.2/97.5, 2.5 s 87.1/9.5/97.1, a church's 4 s and 3 dB louder than the
  playing 86.3/10.5/96.5, against 89.6/5.9/97.4 dry: pages stay right, not worth a change now; Transkun hears 98, 96 and 89% of the notes.
- **App attacked and mended, 2026-12-24, web app v70 (the owner: "Try as hard as you can to break it ... and fix all the problems that you end up finding"; "You have my permission to publish all your fixes").** How: 27 kinds of broken,
  huge and strange files, 12 kinds of trouble (full iPad, no storage, storage that hangs, microphone refused or silent, no web sound, races), a reader in ten kinds of trouble, every screen at 14 sizes with a finger test,
  1,400 randomly damaged MusicXML files, random users with 1,500 steps (`lab/brk/`). Found and mended, each with a test (`tests/trouble.cjs`, `score-unit.js`): (1) the iPad can cut the app's connection to its storage
  while it is in the background: from then on nothing was saved until the next start; now it connects again. A storage that never answers kept the app from starting. (2) Music shared by somebody else replaced one's own
  markings and sheet music of the same piece; now their markings are added to one's own. A shared file could also change the app's settings, the reader's address among them (so where PDFs are sent). (3) The same piece in two
  browser windows: the last one to draw erased the other's markings. (4) Sheet music and PDFs with names in other alphabets were paired wrongly (all names counted as the same empty name). (5) One damaged file kept all files
  after it out. (6) A PDF without pages opened as "1 / 0"; a file called ".pdf" had no name. (7) MusicXML: an unclosed comment was read forever (the app froze until its memory was full), a note without its letter turned the
  piece's sound into nothing, a note of a million beats filled the memory. (8) In a low window (an iPhone on its side) the player lay over the menus, and Save in Edit pages couldn't be reached. (9) A reading without a file ended without a word. (10) The reading server ended (and with it every reading under way) at a
  request whose address isn't one; an upload cut off half way was read all the same; the limit on bar number readings counted only the name an iPad gives itself. Test: `tests/reader-server.mjs`.
  The review of these repairs found six more, mended before publishing: the tuning jumping a semitone near 35 cents sharp; pieces taught before v70 are listened to at A440 as before; any shared file stopped Follow; a picked marking went stale when another window saved; dragging pages didn't scroll in low windows; twice the bar-number pictures against the same daily limit (now 80).
- **Trills learned from playing, with learned bars on, all eight sessions (web app v71, live 2026-12-24, the owner's yes: "Yes, publish the learned trills."; checked twice):** right / wrong bar / right page at pace 1.55: 88.67/6.25/92.91, with trills 89.39/5.86/93.57 (on the screen 90.66/8.70, now 91.57/7.95); at pace 1.50: 88.82/5.77/93.10, with trills 89.48/5.53/93.68 (screen 90.84/8.45, now 91.61/7.85).
- **Pianos out of tune (2026-12-24, v70):** the follower's note names were made for a piano at A440. On 18 public pieces, right / wrong bar / right page: in tune 88.6/6.3/97.9; 20 cents flat 86.2/7.5/97.2, now 88.8/6.2/98.1; 30 flat
  81.3/8.9/96.6, now 87.1/6.8/97.7; 50 flat 62.5/15.4/93.1, now 86.2/7.6/97.5. The strongest peaks of the sound say how far off the piano is (after 1.5 s of music), and from 15 cents on the notes are looked for there; the note
  model gets the sound played in tune too (at 50 cents flat Transkun hears 20% of the notes, at 20 cents 99%). A piano in tune is not touched: bit for bit the same (all references of the 36 public pieces and the owner's 24 recordings). Test: `tests/tuning-unit.js`.
- **Website attacked and mended, 2026-12-24 (the owner: "ensure that there are absolutely NO BUGS or anything wrong with the website").** Found by the owner: Practice, Privacy and Support opened the App Store
  (the blue button's taller touch area, `.pill::after`, was placed by the bar and lay over all of it: `position: relative` was missing), and the document pages looked old (browsers kept old copies: no
  Cache-Control until that morning, then a day's `stale-while-revalidate`; now `no-cache`, a question that costs a few bytes; and they were plain text on white: now the front page's gray stand and white
  list). Found by attacking it: "Page not found" without its design at an address with slashes; a page of the étude that failed to load once stayed missing; without web sound (Lockdown Mode) the small
  piano's keys threw an error; a touch that ended unseen stopped the drawing; without `play.js` a dead keyboard stayed. How: 294 page sizes (320 to 2560 wide, phones sideways), 15 kinds of bad luck, four
  monkeys with 1,617 steps (fingers, turning, other tabs, no connection, back and reload): `lab/brk/`. Why our tests had missed the buttons: they looked at links, never at what lies on top where a finger
  lands. `tests/site-links.cjs` now does, on every page at four widths.
- **Printed bar numbers in Safari (2026-12-24):** a Mac in Safari's engine numbered the sample's pages 1, 19, 36, 52 instead of 1, 17, 33, 49: of 11 printed numbers 3 were read, with the server's own Tesseract too, where Chrome's cut-outs of the same page give 9. The two browsers enlarge a little differently, and Tesseract flips on that; clef tips and sharps reaching in from below add to it.
  Now the app enlarges the corners itself (`numberCorners` in `engine/barnumbers.js`, the same in every browser) and sends the number alone as a second picture. In Chrome level (12 pieces, 185 lines, truth read by eye: number read 154 -> 160, sure 164 -> 170, right in the end 181 -> 180). The owner's iPad had 20 of 31 pages of the Schumann, all right: most of the others have no numbers printed; perfect numbers would mend 2 or 3 more bars of 541.
  *Tried and left:* Tesseract's older engine (alone 114 to 183 of 925 lines wrong), the number shown three times in a row (no better), a digit reader of our own (not worth it for 2 or 3 bars). Proven on a real Mac in Safari's engine the same day: 1, 17, 33, 49.
- **The owner's GitHub name is Atlas619 (was GodIsGood-code), 2026-12-24; web app v66, ScoreAtlasDev update 8, the owner's yes ("Publish any change that is needed to reflect my new username").** GitHub forwards the repositories' old addresses, for git and for
  ScoreAtlasDev's updates, but not the web app's: godisgood-code.github.io is gone, atlas619.github.io took its place. Broken by it: the website's Try it in Safari, and reading PDFs in the web app (the reader only answered the old address). Not touched: the
  App Store app, atlas619.com, the reader for the iPad app. Changed: the reader's list of addresses, every link, where the server and ScoreAtlasDev fetch their updates (docs.github.com: anyone may take a freed name, and a repository of the same name there ends the
  forwarding, so nothing of ours may depend on it), the Mac helper's download, the lab's tools, the three scheduled tasks. A library kept at the web app's old address isn't lost: with the internet off the page still opens there, and Settings has Save a backup
  (tried in Chrome's engine, `lab/ui/gone.cjs`).
- **App icon, fourth round: Atlas with a real globe (2026-12-24, on `claude/site`; the owner's pick: "I like icon 1a and 1b but make the world on top of the music note a globe with lines going around it").** `lab/icon/globe.py` draws a true
  globe (tilted 23.5 degrees like the earth, so its equator runs like the note heads), its lines thick in front and thinning out to the edge like slurs; `atlas.py` the notes that carry it; `fin4.py` the result. Seven rounds (`r4.py` to `r10.py`).
  Dropped: stripes instead of a grid (another company's sign), leaning right (against the heads), upright, one lit field, notes stepped like stairs, no gap between globe and notes, thin lines. Tried to break it (`break4.cjs`): among real icons
  by day and night, 16 to 76 pixels, gray, blurred, two kinds of color blindness, tinted. **Fifth round, the same day:** enlarged, the ball was slightly flat where lines ran into its edge and
  left hair-thin splinters. Now tipped 24 degrees towards you, every line starts at the pole and ends just inside the edge (`fin5.py`), corners rounded like the notes'; lines cut off at a rim looked chopped (`r11.py`). The website's turning globe is drawn the same way (`sign5.mjs`). Day, dark and tinted versions change by themselves with the Home Screen (iPadOS 18 and later); up to 48 pixels a version with fewer, bolder lines.
- **The website listens to your own piano (2026-12-24, on `claude/site`).** Under "Now you play": Use my own piano. The app's own hearing (`features.js`) and a small tracker for that one tune (`site/ear/ear.js`). Tested on made-up takes (FluidSynth; `lab/ui/ear/`): 58 to
  132 beats a minute, one hand or two, wrong notes, restarts, echo, out of tune, room noise 12 to 32 dB below the piano. Tuned on 40, judged on 24 others: right bar 90.1%, right page 96.2%; the app's own follower on the same 24 (the better of both hands and melody only): 69.5% and
  84.3%, since it is made for long pieces. **Talking near the piano (third review):** without a filter the highlight wandered over the page (32 moves per half minute of talk after playing, a bar claimed within 1.3 s before any playing). The app's speech
  filter was no answer here: right bar 90.1 -> 83.2%, because it takes a piano 20 cents or more off pitch in a noisy room for talking (0% at 24 dB above the noise, 6 to 8% at 14 dB, 20% at 35 cents; one electric piano take 98%; `lab/ui/ear/talk.mjs`, `det2.py`; in the app it hardly
  matters: in 52 real recordings, all without talk, 0.9% of the sound on average, 6% at most, `ab/spshare.mjs`). Instead the place moves only while the sound fits the tune (0.45; talk 0.43 at most, playing at least 0.51 for 99% of the time) and after a pause it listens afresh: right bar 90.0%, right page 96.2%, talk moves nothing before playing and about once instead of 32 times after it.
  **A mistake of mine on the way:** a first test set had the piano 0 to 2 dB above the noise, which no room has; the numbers from it (44%) mean nothing.
- **The app's screens looked at again (2026-12-24, on `claude/site`):** 54 pictures by day, by night and in a small window, then empty, with 150 pieces (scrolling without a slow frame) and with impossible names. Changed: the sign on the welcome screen; one look for everything that is still
  empty; a scan's black edges cut from the library's covers; music added from the open library shows up there at once (it needed closing and opening again, also in the live app); a setlist being put together keeps every change when the library draws itself again (before, pieces added after a reading had finished or music had come in were lost, also in the live app); the keyboard stays while its name is typed (each word of a reading's progress closed it); the day's minutes take the chart's title's place instead of covering it; "G-flat" stays in one piece; the launch screen has the app's own color, dark at night (it flashed white).
- **Legal check of app and website (2026-12-24; owner: "make sure that our app is good to go and 100% legal", with a reel's list of 19 points; not a lawyer's opinion).** In order already: privacy policy, terms, support and
  open-source pages; no cookies, analytics, ads, third-party embeds, forms, accounts, payments or reviews (so no consent banner and no refund policy); accessibility clean; all music and pictures on the site and in the store are public domain
  or ours; the store's privacy answers match what the server does; no privacy manifest is needed for the store build (the only `UserDefaults` is in `#if DEBUG` code, and Capacitor brings its own manifest). **Fixed on `claude/site`:** Apple's own badge
  instead of our "Download on the App Store" button and Apple's credit lines (developer.apple.com/app-store/marketing/guidelines: only its artwork, one badge per page); the privacy policy says its day, who hosts what (Hetzner in Finland, GitHub Pages,
  which records internet addresses, Apple), your rights, Do Not Track, the web version's storage; the terms say who makes the app, that nothing is sold, Apple's license, that consumer rights stay, whom to write to about a work used without permission; the
  license texts of Transkun and Capacitor, missing in `vendor/`; "eighteen fixes" to Audiveris (there are 32). Only the owner can check: the EU trader question and the privacy answers in App Store Connect. Open, low risk: an EU representative
  (GDPR art. 27: only the internet address, for a day), governing law, a trademark search by a professional (none found for ScoreAtlas; "MUSIC ATLAS", music teaching software, exists).
- **Reel DaWTq7aKSKq: NotebookLM as Claude's memory (2026-12-24): left out.** An unofficial tool drives the browser with the Google account's login and would send our private notes to Google; its authors warn Google may flag it. What it promises to
  save is small here: looking things up in our own notes is 1.8% of everything read (about 1,750 look-ups, 2,000 characters each); the cost is re-reading the running conversation, which it doesn't change.
- **The website's second review (2026-12-24, `claude/site`):** 7 findings, all fixed, each with a check: a tapped bar of the scan plays exactly that bar (its begin from the written notes lined up with the played ones, `lab/ui/onsets.mjs`: 1,292 of
  1,315 moments found); the first key sounds; no blank page on a slow connection; everything stops when the page is left; small screens; screen readers. Two of the "failures" of the first Mac run were the test server's: it couldn't answer requests for
  a part of a file, which Safari needs for sound; it can now (`tests/serve.cjs`).
- **The website again (branch `claude/site`, 2026-12-24; waits for the owner's yes).** Owner: "The website looks a bit odd and doesn't quite match the aesthetic of our new app UI, it also doesn't load quickly" and "do some deep, deep research on how to design a professional-level interactive website". **What was wrong with mine:**
  book-type headings the app doesn't have, a scroll "camera" with faded, zoomed music, empty stretches. **The research:** taking over the scrolling costs more than it brings and never belongs above the fold (nngroup.com, scrolljacking 101); simple, familiar pages are judged more beautiful within 50 ms (Google, Tuch 2012);
  something to touch only where it is the message itself, and it has to work on a phone (distill.pub 2020, communicating with interactive articles); speed pays (web.dev: Vodafone's main picture 31% sooner, 8% more sales). **So:** the app's own look, and every picture can be touched: keys that move as the étude was played,
  Ode to Joy to play on a keyboard with a page that follows and turns, bars of the scan to hear, a page to draw on. No library; 12 KB for the page and its look, 6 KB for the interactive part. The review found 9 real mistakes, all fixed, each with a check (`tests/site-play.cjs`).
  **Speed** from GitHub's computers in the US, the old page: connected after 0.15 s, first answer 0.4 s, first words 0.65 to 0.85 s; the web app on GitHub Pages: first answer 0.05 s, first words 0.1 s. Our server stands in Europe and nothing was compressed or kept: now both (`server/Caddyfile`). The rest is distance: the site on GitHub's
  network would take it away (needs the owner: a small repository and two DNS entries).
- **App icon, third round (2026-12-24, `lab/icon/marks.py`, `fin.py`):** owner: "It needs to be iconic, something that will be remembered and can stand the test of time." Research: signs that last are fitting, unlike others and simple (Chermayeff & Geismar & Haviv); 12 to 20% of people can draw a famous logo from memory, the ones with human
  figures worst (signs.com, 156 people); concrete, moderately simple signs are recognized best (Henderson & Cote 1998). Of about 290 icons looked at (music and atlas apps) nearly all use a clef, a note, keys or a page; two use the fermata; none has two notes carrying the world. Sent: Atlas (two joined notes carry the world; my pick), the globe in its stand
  (a tilted fermata), the fermata, the note whose flag holds the world. Dropped: coda sign (crosshair), segno (dollar), a figure with raised arms (podcast sign), whole note on its ledger line (Saturn, the London Underground), the letter A of two notes (stick figure), globe of pages (a ball), meridians on the world (a hot-air balloon).
- **The owner's sessions of 2026-12-23 (web app v62, five voting followers; Schumann 64 and 13 min, Prince of Peace 3 min), live, right/wrong bar and right page:** Schumann 90.9/4.8/94.5 and 94.6/1.4/96.8, Prince of Peace 94.5/3.4/99.7. The session before (before v62): 78.8/7.7/89.6 and 78.2/2.9/98.8. After starting somewhere else 68% right at the first
  moment, 83% after 2 s, 94% after 4 s, 97% later. The longest stretch not right: 10 s (before: 46 s). Still repeated: a start at bar 349 shown as 322, 69 as 97, 229 as 407; bars 31 to 40 often unsure.
- **Reader 17 on all eight Schumann sessions with learned bars and trills (2026-12-24, 4,944 moments, checked twice):** right bar 89.39 -> 89.94 and 89.48 -> 89.77 (two listening paces), wrong 5.86 -> 6.02 and 5.53 -> 5.90, page the same (93.57, 93.65), on the screen 91.57/7.95 -> 91.73/7.83 and 91.61/7.85 -> 91.65/7.91: no difference in following there. The 49 public pieces +0.28/-0.20, and 242 more naturals of the Schumann are known to Check my notes (340 -> 582).
- **Reader 17 on the two newest Schumann sessions (986 moments, three listening paces):** right 93.2 -> 93.4, wrong 3.25 -> 3.70: a little more wrong there; the six older sessions the same, all 49 public pieces +0.28/-0.20. With the notes heard sooner (below) 94.2/3.2, page 95.8. The gain is on other people's music, not on the owner's Schumann.
- **Notes heard sooner: a six-second listener (branch `claude/listen6`, 2026-12-23; needs the owner's Xcode):** Transkun over 6 instead of 16 seconds of sound, a third of the work for the iPad. The owner's six older sessions 87.6/7.0 -> 88.6/6.5, right page 92.4 -> 92.8; scans with page flips +0.41/-0.08, without +1.00/-0.42; pieces never used for tuning
  +0.87/-0.75 and +1.55/-1.61.
- **How we work, second look (2026-12-24; owner: "is our efficiency/quality at the absolute pinnacle"):** measured, not guessed (`tools/usage.py`): 62% of a day's cost is re-reading the conversation at every step, 24% taking new things in, 13% writing; one step in ten only looked whether something was done. Now: waiting in the background, independent
  calls in one step. The biggest find: GitHub's computers include **Macs**, so the iPad app can be compiled and started, and the tests run in Safari's engine, before the owner touches Xcode. Also run: oxlint over all the code (no real mistake), a search for new score-following and score-reading work (nothing newer than what we have). Nothing installed.
  **Correction:** switching off the unused plug-ins and connectors (reported as done on 2026-12-22) did not work in the main chat, because it starts one folder above the repository; it does since 2026-12-24.
- **The redesign is live (web app v65 and atlas619.com, 2026-12-24; owner, 2026-12-23: "If you are confident that the ScoreAtlas UI and website are the absolute best possible, then you can push the new UI to the web app and publish the new website"):** the page is the interface, controls float over it and step aside (`docs/code.md`, "The look").
  The website opened with the line being played, large, and went back to the whole iPad on scrolling (the owner found it odd; replaced, see above). What it plays is real: Edward Neeman's recording of Chopin's op. 10 no. 12 (Musopen), followed by the app; the highlight comes 0.2 s after each bar begins (median, measured apart with a separate alignment).
  Two independent reviews found 8 and 6 real mistakes, all fixed; 21 checks for the website's demo (`tests/site-demo.cjs`), all app tests (15 jobs on GitHub), accessibility clean on all website pages.
  **Three design reels of the owner** (2026-12-23). Five plug-ins: Hallmark (its checker was run on a copy of site and app: of 158 "FAIL"s nearly all are its house style, such as no pure white; four useful points taken: curly apostrophes, one filled button in the opening, figures of equal width, less text),
  Unslop (its list of 48 signs read and applied; almost none were left), Hairline (line figures that react to the mouse: decoration, left out), Astryx (Meta) and 21st.dev (React components; our app has no React and no build step, and the second needs an account: left out). Also read: Impeccable, Taste, UI/UX Pro Max, the GSAP skills. None installed: their advice is in the look now, and they would cost reading time in every session.
  Of the 20 website effects, four taken because they show what the app does: flying out of the page (the opening), the opening curtain, a before/after divider (light and dark pages), revealing step by step on scrolling (bars found on a scan, the practice path). Left out as decoration: liquid cursor and distortion, particles, ASCII, tunnel, carousel and spiral gallery, tentacle button, dots that explode, momentum, accordion, parallax photos, exploded view.
- **Sharps, flats and naturals that touch a note are found (reader 17 = patch 33, 2026-12-23; live 2026-12-24, the owner's yes: "Publish reader 17"):** Audiveris looks for signs in what is left once note heads and stems are taken out, so a sign that touches a head, a stem, a ledger
  line or its parentheses was in pieces. The new step (`HeadSigns.java`) compares the untouched image left of every head without a clear sign with the average of the page's own clear signs (likeness 0.88 and more). Notes a half step off / notes right, before -> after:
  34 lab pages 2.8% / 86.5% -> 2.1% / 87.2% (two pieces a little worse), 25 real scans 3.6% / 82.0% -> 3.0% / 82.6% (none worse), 12 pieces never used for tuning 3.2% / 85.0% -> 2.5% / 85.7% (none worse). Reading takes 4% longer.
  The owner's Schumann: naturals 340 -> 582, flats 334 -> 362, sharps 891 -> 896; of 97,305 notes they played at known places 92.3% stand in the reading (before 91.2%), only a half step off 5.0% (before 5.8%; `ab/ownheard.mjs`).
  Following, right/wrong bar with page flips (all checked twice): scans +0.36/-0.23, unseen pieces +0.23/-0.24 (seven tempos), lab pages +0.24/-0.17; all 49 pieces as one +0.28 (95% 0.01 to 0.57) / -0.20. Without flips: no change (exact copies counted as right +0.19/+0.03; Chopin's op. 53 falls because
  bars 64 to 79 come back note for note as 154 to 169). The owner's six sessions, three paces: 87.7/6.9 against 87.7/6.8, on the screen 89.7 against 89.6 right: the same.
  Dropped on the way: looking 3.5 staff spaces to the left instead of 2.2 (2 more found, 4 invented). Still missed: signs in some parentheses, double sharps, signs of notes that aren't read.
- **Where the page is wrong in the owner's sessions (2026-12-23, `ab/ownpage.py`, learned trills on):** 6.75% of the moments: 4.95 in the first 2 seconds after jumping somewhere else, 1.26 from 2 to 8 s, 0.54 while playing on. Wrong or empty bars in stretches of 8 s and more: 0.6% (`ab/ownlong.py`).
- **Notes heard sooner, best case (2026-12-23, 22 scans, checked twice):** notes at the follower after 0.2 s instead of 0.6 and a listen every 0.3 s after a restart instead of 0.55: +0.65/-0.43 with flips, +0.94/-0.52 without, right page +0.13/+0.88. The iPad's listen takes 0.4 s
  (sound 0.1, network 0.2, notes 0.1), always over 16 s of sound. **Transkun over 8 s works once the network is told that these are the last 8 of 16 seconds** (its time places shifted; without that it misses half the notes): being tested (`tkwin/win.py`).
- **Second review of the learned trills (2026-12-24):** they were looked for in the reading without the corrections made from playing, so a trill on a corrected note was never learned, or got lost with the correction. Now they are matched with the music as it is followed (`tests/learnbars.cjs`: failed before, passes now).
- **Trills the reader left out, learned from playing (2026-12-23, `claude/next`, in ScoreAtlasDev since update 6; waits for the owner's yes):** `engine/learntrills.js`. A trill heard (8 or more notes in turn, a half or whole step apart) is matched to a long written note, the lower of the two,
  in the bar nearest the follower's; heard three times through and in 30% of the times the bar was played, it is written out in 32nds (not where the reading has it written out already). The owner's six Schumann sessions (the cadenza's trills) at three listening paces, right/wrong bar, without -> with:
  1.55: 87.5/6.8 -> 88.6/6.3 (on the screen 89.9 -> 90.7 right), 1.50: 88.0/6.7 -> 88.6/6.4. Public pieces (the nine readings where one is learned, 7 tempo seeds, checked twice): scans -0.05/-0.09 with page flips, -0.08/-0.09 without; lab pages +0.06/-0.05 and -0.23/+0.25 (nearly all one Schubert Impromptu,
  whose three learned trills are real ones; over all 36 pieces -0.03): the same. Of 13 trills learned on the lab pages' five pieces 8 are in the true score. First version (either of the two notes, only the follower's bar): the Impromptu lost 1.5 with flips in all seven seeds, the trill sat a step too high and ended too early.
- **Correction (2026-12-23):** the redesign's report to the owner said "all app tests pass"; `tests/update-reread.cjs` had failed twice. The test was out of date (it looked for the old What's new page), the app was right; since then `tests/all.mjs` names in its last line what failed.
- **What misread notes are made of (2026-12-23):** on the 13 pieces never used for tuning 4.2% of the notes aren't there, 2.8% are a half step off, 1.7% too many, 1% an octave off. **"Not there" is overstated:** a fifth are trills and turns the true scores write out as invisible notes, half of the rest are there at another moment; truly lost are about 1%
  (`ab/hiddennotes.py`; on three Scriabin pages the reader finds 1,627 of 1,630 printed heads, `ab/headwhere.py`). Half steps are signs printed and not read. Best cases on the unseen pieces, with page flips (three seeds, checked twice): half steps right +1.6 right/-1.3 wrong bars, missing notes put in +1.1/-0.7 (could be luck).
- **Dropped 2026-12-23:** Audiveris's small notes and small beams switched on (the unseen op. 10/2 91.6 -> 86.9, Transcendental Etude 11 86.4 -> 83.5; only Glinka gained, 73.1 -> 77.3); showing the bars kept back while unsure (right only 57% of the time).
- **Without page flips there is little left to win (2026-12-23, the 23 scans, v62):** of 17.7 points not right 6.3 are "unsure", 1.0 a neighboring bar, 3.8 exact copies, 6.5 far places; of the 6.8 points in a wrong far place four seconds and more after a restart 4.75 are passages printed twice note for note (Arabeske, Haydn 48, Ballade 3): sound
  can't tell them apart. A perfect reading has the same (17.6).
- **A half-step miss at a lower price (dropped 2026-12-23):** a heard note a half step from a written one costs 0.5 of a miss: scans with page flips +0.38 right, -0.28 wrong (better), without the same; unseen pieces +0.04/-0.26 and +0.32/-0.04 (could be luck). Next: the owner's sessions, the lab pages, and again once the signs are read.
  Decided the same evening: the owner's sessions 87.5/6.8 -> 87.5/6.8 (on the screen 89.9 -> 89.7 right): nothing. Dropped.
- **Five followers vote, and note listening in real bursts (web app v62, live 2026-12-23 with reader 16 and all of v61, owner's yes):** roadmap item 1, twice reviewed (20 findings, all fixed).
  At the pace the owner's iPad really listens, right/wrong bar and right page, three tempo seeds, every number worked out twice:
  | | live (reader 15, v60) | reader 16, v61 | reader 16, v62 | v61 -> v62 |
  |---|---|---|---|---|
  | 23 real scans, with page flips | 80.5/10.1/95.7 | 86.3/7.1/96.7 | **89.0/6.1/97.6** | right +2.7 (95% 1.6 to 4.1), wrong -1.0; 14 pieces up, 1 down |
  | 23 real scans, without | 74.6/15.3/85.8 | 79.9/12.6/86.7 | **83.3/10.7/88.4** | right +3.5 (2.4 to 4.6), wrong -1.9; 20 up, 1 down |
  | 36 lab pages, with page flips | | 86.4/7.7/98.2 | **88.7/6.7/98.7** | right +2.3 (1.0 to 2.9), wrong -1.0; 23 up, 2 down |
  | 36 lab pages, without | | 81.0/12.5/88.2 | **83.2/11.3/88.9** | right +2.3 (1.0 to 3.2), wrong -1.2; 25 up, 4 down |
  | the owner's six Schumann sessions, three paces | 84.8/7.0/91.8 | 85.6/6.4/92.0 | **87.7/6.8/92.7** | on the screen right/wrong 88.6/10.5 -> 89.6/9.8 (live 88.3/10.7) |
  (The table gives every piece the same weight, the intervals every second.)
  *The vote* (`engine/voters.js`): which look-alike one follower falls for is mostly chance: the same follower 1% slower falls for another. So four more listen, at tempos .96, .98, 1.02 and 1.04, lining up the last 2, 3, 3 and 2 seconds of notes; the place most
  are sure of leads. A page two or more away shows after 0, 0.5, 1, 3 or 5 seconds of playing, the fewer agree the longer; meanwhile the one with most votes still on the page leads. Far pages that flash up in the owner's sessions: 2.9 times in 10 minutes -> 1.2.
  Alone the vote brings +1.2/+1.4 on scans. Music that comes back note for note can lose with it (Arabeske, Moment Musical 1 on the lab pages): five agree on the wrong copy as easily as one.
  *The cost:* the whole-piece search keeps its rows (2.3 to 2.7 times cheaper, bit for bit the same), so five cost 235 ms a second of playing on the owner's 541 bars on the lab's computer (one: 48), at most a third of a second at once (over 0.15 s once in 8 s). The app's speed test is level,
  also at a sixth of the speed; where frames take over 10 ms on average the extra four leave by themselves. They are made in the background after Follow starts (9 s each on 541 bars).
  *The bursts* (`burstShare` in `notelisten.js`, `engine/notepace.js`): the app listened less often than meant. The pace was made for recognizers that share the processor (at most 35% of the time) and held Transkun, 0.40 s a listen on the owner's iPad, at one listen every 1.55 s also after a restart or while
  unsure. Transkun has a processor of its own: now one every 0.55 s then (never more than two a second), the calm pace otherwise, when listens slow down (a warm or busy iPad) and after 10 s of quiet. With the vote on: scans +0.6 (could be luck) / +1.9 right bars (14 up, 0 down), wrong -0.4 / -1.5.
  About half of the owner's listens are in such moments; what it does to the battery isn't measured.
- **What a better reading could still bring with v62 (2026-12-23, holds only for these 23 scans, which the reader was tuned with; for unseen pieces see above; best cases on the 23 scans, three seeds, iPad's pace, right bars with page flips / without):** every bar's notes and times right +1.4 / +2.0 (with one follower and reader 15 it was +6), notes alone +1.2 / +1.5, missing notes put in +1.4 / +1.4, times alone -0.3 / -0.4,
  trills written out as they are played +0.5 / 0 (the app ignores trill signs, the reader finds few). Part of the "wrong times" is harmless: whole movements read evenly stretched (Chopin's Sonata 2, 4th movement).
- **Dropped 2026-12-23:** *of places that sound the same, the one played most recently* (best case on the owner's six sessions): such copies are 1.7 of the 12.5 points missing; the true one was the more recent in 0.6, the wrong one in 0.3.
- **Pieces never used for tuning (2026-12-23, 13 of the 14 in `ab/holdout.txt`, lab pages, iPad's pace, three seeds, no learned bars; corrected 2026-12-23 evening, checked twice):** the app before (reader 15, web app v60) -> v62 with reader 16, right/wrong bar and right page: with page flips 80.1/11.3/95.6 -> 84.2/10.1/97.0, without 70.9/19.0/81.2 -> 76.3/15.7/84.6.
  By seconds, right bars +4.2 [1.7; 7.2] with flips, +5.4 [3.0; 8.1] without, wrong bars -3.2 without (with flips -1.2, could be luck). So the gain is not a matter of tuning to the 36 pieces.
  *Correction:* the first version of this entry (79.9/11.4 -> 84.0/10.2 and 70.8/19.2 -> 76.2/15.9, "a few bars behind" the biggest gap) had a mistake of the lab's in it: read bars and true bars were paired one off where a passage's bar lengths were misread (Glinka 57 to 72, Mephisto 675 to 683), so the app was called
  behind where it was right. About 1% of the bars; comparisons were fair, the absolute numbers a little too low. `ab/omrcmp.mjs` is fixed, with a test in `ab/check.test.sh`.
  *What a perfect reading of these pieces would bring (best case, right/wrong bars):* right notes with flips +2.8/-1.9 [right 0.5; 4.8], notes and times +4.5/-3.4 [right 1.5; 7.7]; without flips +1.9 and +2.7, could be luck. Right bar lengths alone: nothing. So on music the reader wasn't tuned with, its notes are what is left to win.
  Reader 16 reads clean pages about as before (two pieces 1% of the notes worse, Beethoven 22 and Debussy's Reflets). Chopin op. 10/2: a last page with a single bar on it is lost ("No system found"), by both readers.
- **Dropped 2026-12-23 (evening):** *one bar read as two taken together again* (13 unseen pieces and 23 scans, three seeds: +0.05/-0.16 and +0.08/-0.08 with flips, +0.6 and 0.0 without, all could be luck); *bar lengths and meters corrected* (nothing, also with the true ones).
- **Trills in the owner's cadenza, learned from the playing of the other five sessions (2026-12-23, lab only, checked twice):** no false trill learned; all six sessions at three paces of listening (1.50, 1.55, 1.60 s): right bars 88.0, 87.5, 87.7 -> 88.7, 88.5, 88.3, wrong 6.7, 6.8, 7.1 -> 6.4, 6.2, 6.6, on the screen +0.6, +0.8, +1.0. Still to do: the public pieces, then the owner's yes.
- **Fifth diagnostic (2026-12-23, 22 scans, v62, reading against a perfect score):** right bars 89.4 against 92.0 with page flips, 82.5 against 85.4 without. So the reading costs 2.6 / 2.9, nearly all of it in steady playing (8 s and more after a restart: 4.0 points missing, 1.5 with a perfect score): bars with their notes
  right but times wrong 0.8, notes 70 to 90% and times wrong 0.6, missing bars 0.4. What a perfect score still misses with flips: 4.8 of 8.0 in the first 2 seconds; without: 5.9 of 14.6, and copies 3.5.
- **Reader 16 and web app v61 (live 2026-12-23 as part of v62, owner's yes; reader VERSION 16, patches 32):** roadmap items 1 and 2, twice reviewed. Everything below checked twice; right/wrong bar and right page; public runs with three tempo seeds.
  | | live (reader 15, app v60) | reader 16, app v61 | |
  |---|---|---|---|
  | 23 real scans, with page flips | 82.9/7.9/96.5 | **87.5/5.9/96.8** | right +4.6 (95% 1.6 to 8.2), wrong -2.0; 13 pieces up, 4 down |
  | 23 real scans, without | 76.5/13.7/86.3 | **81.1/11.5/87.1** | right +4.6 (2.0 to 8.1), wrong -2.2 |
  | 35 lab pages, with page flips | 86.9/6.9/97.7 | 87.7/6.5/98.1 | +0.75, could be luck |
  | 35 lab pages, without | 80.8/12.5/87.6 | 81.3/12.2/88.2 | +0.5, could be luck |
  | the owner's six Schumann sessions, three paces | 84.8/7.0/91.8 | 85.6/6.4/92.0 | on the screen 88.3/10.7 -> 88.6/10.5 |
  Of the gain on scans the reader brings +3.2, the app +1.3 to 1.4. Notes read right on the scans 89.2 -> **92.8%** (second way 84.6 -> 90.4), right and at their time 66.6 -> 73.5, bars missing 89 -> 63; lab pages level (94.5).
  *Reader (patches 26 to 32, `server/clean.mjs`):* patches of false clefs, beams, rests, words and page edges found on the old prints; a line of music near the binding that was cut in two (pages 26 and 30 of the owner's Schumann); the two hands
  no longer taken apart by one false bar line (17 public scan pages had it).
  *App:* notes of a bar read too long placed where they stand on the page (`printedTimes` in `engine/score.js`): above each other together, time going on evenly from the first note to the bar's end, instead of squeezed evenly; bars read far too long made
  as long as the meter says; a key signature missed or misread at a line's start put right from the other hand and the lines around it (`engine/keys.js`): 22 of 22 repairs right on the public readings, none wrong in 147,070 lines of 235 true scores.
  Not the same as "notes placed by where they are printed in the bar" of 2026-12-22 (dropped), which moved the notes of all bars. Pieces already in the app are made again once when they are opened (`METERS` in `app.js`).
  *Seen, not a fault of this version:* Beethoven op. 110 bars 25-27 (trills in the left hand) are lost now (-4 points in that piece): the bar used to be read three times too long and, by luck, waited for the pianist.
- **Dropped 2026-12-23 (nothing in the app):** *the highlight going on at the pianist's tempo while the follower is unsure* (simulated on the owner's six sessions, `ab/coast.py`): on the screen 88.88/10.18 -> 88.91/10.21, nothing. *Accidentals of the owner's bars 32-35 put
  right by hand* (best case): the screen stays 87.9; learned bars mend such bars already.
- **What right notes could still bring on real scans** (reader 16, best cases, two seeds, with page flips / without): notes missing today put in **+2.5 / +1.4** right bars, semitones put right +1.2 / +0.5, strange notes taken out +0.9 / +0.5, steps and octaves +0.8 / +0.5.
  The missing ones have no common cause (`ab/goneclass.mjs`, `ab/goneshape.py`): bars not found 3.1% of all notes, one note of a chord 1.5, single notes 1.05, trills written out in the true score 0.85, a wrong clef 0.7; hollow heads are missed twice as often as black ones (10 and 17% against 5.5%), but there are few.
- **What a better reading of real scans could bring** (23 pieces, compressed pages, best cases over all bars, with page flips / without): right times alone +0.04 / -0.14 right bars (nothing); right notes alone **+4.4 / +4.0**; both **+6.0 / +6.2**, wrong bars -2.3 / -2.5. So: notes first.
  An earlier run of these best cases covered only the bars read 50 to 90% right (+3.2 with both).
- **Dropped 2026-12-23 (nothing in the app), all on the 23 real scans, right bars with page flips / without:**
  *A limit to how much one look at the notes can lower a place* (`most` in the note belief: a misread bar can wipe the true place in one second): -0.3 to -0.8 / -0.3 to -2.9. Best case, no wrong far move ever leaving the right bar: +1.9 / +0.6.
  *A far move away from a well-followed place only when the sound agrees clearly* (rule `slight`): +0.11 / +0.01, the owner's sessions 85.64 -> 85.66; one tempo seed alone had said +0.62, which was chance.
  *Ways to let several followers vote that were worse than the one built:* all at the same tempo +0.3 / +0.4; the others listening to older notes, or each leaving out a quarter of the notes: worse or the same; three instead of five +0.9 / +0.5;
  tempos 6% apart: no better than 4%; the other tempos made by stretching the first instead of synthesizing them again: half the gain; the page of most votes shown at once: far pages flashed up 7 times in 10 minutes in the owner's sessions instead of 3.
  *How often the whole piece is searched* (every 0.4, 0.48, 0.5, 0.56 s): all level.
- **A mistake in the lab until 2026-12-23, the listening pace:** the public tests listened for notes once a second and twice in bursts, as a fast browser does. The owner's iPad needs 0.40 s a listen and did one every 1.55 s, always (3,500 listens in the sessions of 2026-12-19 to 22). Public figures before this
  entry are 1 to 3 points too good for the iPad (scans, right bars with page flips / without: reader 16 with v61 87.5 -> 86.3, 81.1 -> 79.9; live 82.9 -> 80.5, 76.5 -> 74.6). Comparisons made at the same pace stand; the owner's own sessions always ran at the iPad's. Now `NB`, `NN` (seconds between listens in bursts, else)
  and `LATS` (seconds until a note is heard, 0.6) in `ab/follow.one.mjs`. What the app makes of it: real bursts, with the five followers (branch `claude/vote`).
- **Dropped 2026-12-23, about listening (nothing in the app), 22 scans, three seeds, with page flips / without:** *listens that take half as long* (best case for a smaller note network) +0.3/+0.8 right bars; no delay at all between a note and its hearing +1.4/+1.5. *Bursts every 0.8 s* instead of 0.55 s: nothing / +1.5
  instead of +0.6/+1.9; *a burst that starts at once* instead of at the next listen: no better; *always every 0.55 s:* no better than only in bursts. *Two bars read as one, split again:* of about 4,000 bars 55 are missing on the scans, only some 15 of them merged, and 4 of 14 found that way were none.
- **Reader 15, whole pages no longer lost (live 2026-12-23, owner's yes; reader VERSION 15, patches 25):** roadmap item 1, found with the first real scans.
  *Corrected 2026-12-23:* 19 of the 26 scans had been cut out of the Internet Archive's compressed PDFs, where thin lines and stems are broken. Read again from the Archive's original pictures, reader 14 -> 15: notes right 80.9 -> **88.1%**, right and
  at their time 56.1 -> 65.6%, bars too long 33.5 -> 28.9%, bars missing 392 -> 147, bars at least 90% right 53.7 -> 66.5% (worked out a second way: 77.9 -> 84.1). The gain is real; figures below marked (compressed) are from the faulty pages. The owner's own scans and the lab pages were not touched by this mistake.
  *Following on the good scans* (23 pieces, three tempo seeds, right/wrong bar and right page, checked twice), reader 14 -> 15: with page flips 69.0/16.3/92.5 -> **82.9/7.9/96.5** (right +14.0, 95% 7.2 to 21.6), without 64.0/20.7/82.3 -> 76.5/13.7/86.3.
  The owner's six Schumann sessions stay level: 84.70/6.93/92.08 -> 85.01/6.89/91.96. App tests: 72 of 72.
  *A fault of reader 14, live since 2026-12-22 22:44 UTC:* the search for missed beams (patch 19) ran out of time where a scan shows a dark frame around the page, and the page was lost (3 of 8 pages of Schumann's Arabeske). Only
  first readings suffer: a worse re-reading is refused (`engine/reread.js`).
  *Real scans* (lab: `ab/scans.json`): 26 of the public pieces in editions printed before 1929 (Internet Archive), and 48 chunks of 12 pages of the same books read only to find lost pages.
  *Repaired:* 22 and 25: lost pages (the dark frame, a long false stem through 50 to 90 heads whose combinations were all listed, a clef box without room, a metronome mark without a note, a line where one part has no bar); 23: beams
  0.6 to 0.85 of a staff space thick, as heavy old prints have them; 24: the paper's edge taken for the bar line that joins two lines of music, which were then played at the same time.
  *Pages lost:* on the 175 pages of the 26 scans 6 -> 0; also none on 468 more pages of the same books and none on the 267 lab pages. *Lines glued together:* 7 -> 1 of 174.
  *Readings (compressed),* reader 13 -> 14 -> 15, 26 real scans: notes right 78.4 -> 80.2 -> 87.0%, right and at their time 51.6 -> 56.5 -> 64.6%, bars too long 33.3 -> 32.1 -> 28.7%, bars missing 389 -> 418 -> 158, bars at least 90% right 48.9 -> 52.5 -> 64.9%
  (worked out a second way, 14 -> 15: 75.4 -> 83.4). The 36 lab pages: unchanged (94.7/80.4). The owner's Schumann: 530 of 546 bars the same, the six sessions level (84.70/6.93/92.08 -> 85.01/6.89/91.96).
  *A mistake of mine on the way:* the first rule for the paper's edge cut lines of the owner's Schumann in two; it now asks for blank paper between the edge and a staff. Two code reviews: three findings fixed; the second found nothing.
- **Reader 14, bars and page ends (finished and live 2026-12-22, owner's yes; web app cache v60, reader VERSION 14, patches 21):** roadmap items 1, 2 and 4.
  *The reader:* the page cleaning keeps thin and faint print (ledger lines, triplet numbers, 8va dashes) and a last page with one line of music; octave lines read right (patch 17); clefs looked for by likeness
  to the ones at the line starts (18); missed beams found again (19); an empty picture no longer loses the piece (20); pages and bars lost to four small faults (21: flags counted twice, an edge removed twice, "Comparison method violates its general
  contract", a bar whose export fails took its page along). **The live reader loses whole pages in 3 of 36 public pieces** (Schumann Toccata, Chopin Ballade 3 and Etude 10/5): found by the new check, which had first called such readings right itself.
  *The app:* a line whose brace was missed is still the pianist's (`suggestParts`); started in a page's last bars and played on over the turn, the next page is where they are (`playedOver`); printed bar numbers sent with more
  contrast instead of black and white (twice as many read right on scans).
  *Readings*, 36 public pieces, today's -> new: notes right 87.5 -> 94.0%, right and at their time 69.9 -> 79.8%, bars too long 27.0 -> 22.6%, bars missing 185 -> 69, bars at least 90% right 69.6 -> 83.2%.
  *Following*, right/wrong bar and right page, three tempo seeds, 35 pieces, every number worked out twice: with page flips 82.17/9.94/95.82 -> 87.08/6.84/97.76 (right +4.91, 95% 2.56 to 7.45; wrong -3.10, -5.22 to -1.29; page +1.95, 0.54 to 4.17; 19
  pieces up, 3 down, lowest Chopin's Etude 25/5 -2.7), of which the page ends and braces +0.22/-0.20 (36 pieces, 4 up, none down); without flips 76.16/15.20/85.33 -> 81.06/12.26/87.77 (right +4.91, 2.59 to 7.58; wrong -2.94; page +2.44; 20 up, 1 down).
  *The owner's five sessions* (the Schumann read again): pace 1.50 75.28/10.75/85.22 -> 83.21/7.22/91.23, 1.55 77.02/8.42/88.40 -> 83.60/7.27/91.65, 1.60 76.62/8.99/88.14 -> 82.84/7.62/90.74; *with the sixth (2026-12-22, 58:47, the whole movement once and then practice), 3958 moments:* 77.21/9.47/86.71 -> 84.41/6.85/91.86,
  78.12/7.83/88.91 -> 84.69/6.92/92.09, 77.97/8.19/88.83 -> 84.18/7.20/91.46; in that session alone wrong page changes over two pages or more 22 -> 9.
  *Corrected 2026-12-22:* these figures count a moment as "nothing shown" while the follower is unsure, but the highlight stays on its bar for 1.5 s. What is on the screen, right/wrong/nothing, worked out twice: pace 1.50 83.2/15.0/1.8 -> 87.8/11.1/1.0,
  1.55 85.5/12.8/1.7 -> 88.5/10.6/1.0, 1.60 85.0/13.3/1.7 -> 88.2/10.9/0.9: more right, and more wrong, than the figures above say; the gain is 3 to 5 points right and 2 to 4 fewer wrong. Runs 51150389644 and
  51127119694 on GitHub's computers, app tests 51156538275 (all passed).
  *A D.S. back over two pages* (the owner's Prince of Peace session, 2026-12-22): the app turned from page 3 to page 1 a beat early for the D.S., and a check 0.3 s later took the page it was still playing on for a copy, went to the first time
  through, and the coda never came. The page before now counts as the pianist's until the music gets to the turn (`checkForJump`, `early`; two checks in `tests/pass-unit.js`). It only acts when the app itself turns two pages or more. Replayed six times each: the wrong jump 6 of 6 -> 0 of 6, the coda's page 3 s after it was needed -> just before.
  *Mistakes of mine on the way:* patch 19 first took noteheads on ledger lines for beams, and then registered a hook before its beam, which lost pages (both fixed, the full Schumann reads without errors); page figures of
  the replays were up to 0.65 too kind (judged by the reading's page labels; now by the printed page). *The code review found seven faults*, all real, each fixed with a test: faint print beside a black edge erased; a slower start in a copy at the top of the
  next page counted as played over; parts chosen by hand chosen again; a singer's bars without the piano taken for the pianist's; a bass clef change without its dots dropped; long gray scans' bar-number pictures over the 6 MB limit
  (sent 100 at a time); short fitted beams may be hooks. *Seven more reviews while testing the reels' skills (below) found seven loose ends*, fixed with tests where a small one can show it: one hand practiced alone three times or more made the follower forget the other hand's notes where that hand has far more
  of them (live since the learned bars; healed after two times with both hands; no bar learned on the public pieces changes); a badly read bar without any length kept none; a pianist's choice of every part, or of the suggested parts in another order, was lost when a piece is
  read again; bars of rest weren't looked for any more in a piece with a missed brace; other tempos were tried without the learned bars; the message about learned bars was left out when a clef was found too; a temp folder that can't be removed stopped the test run. **Don't "fix" the key-cancel error** (`getFifths` null): 7 of 8 such cancels are natural signs misread, and the error saves those lines.
- **One full clean-up (2026-12-22, the owner's request; nothing the app does changes):** three dropped experiments taken out of the app (the sound translation, the one follower in shadow, the old learner): 1,592 lines, 10 files. Drive: "Lab (Claude)" (391
  uploads, 665 MB) compared byte for byte with the private repository, what only it held packed into `scoreatlas-lab/archive`, then to the trash. The work computer: 1 -> 33 GB free. Every test cleans up its own folder; the lab's cache keeps itself under
  3 GB; a full daily copy every 30 days replaces the ones before. The rule that keeps it so: CLAUDE.md, "Keep it tidy".
- **Bars the reader got badly wrong, learned from the pianist's playing (live 2026-12-22, sw.js cache v59; owner's yes 2026-12-22 on the condition below):** roadmap item 3. Where a bar was read under half right, a far wrong place shows in 24% of moments after 4 s, against 3%
  where it was read well. `engine/learnbars.js`: after each session with Listen for notes, the bars heard as written are anchors
  (placed by their own notes: the follower's clock is up to a bar late), and what was played between two of them, in about the usual
  time, belongs to the bars between, in played order; after 3+ times through, a bar whose written notes are rarely heard there takes
  the notes heard in 70%+ of the times (`BAR_SETTINGS`); a written note heard in 25%+ stays (hands practiced apart); a bar heard as
  written in its place is never replaced and undoes one learned wrongly; a passage printed twice and read alike is learned at both places. App: `learnClefs`,
  evidence in `<key>|clefs` (`bars`), options `bars`, only in the follower's reference (Check my notes, Hear the music and one hand
  keep the reading), a toast; Learn from my playing off or Forget what it learned undoes it.
  On the lab's old LilyPond pages (partly faulty; the numbers that decided are the last ones below): learned on 14 public pieces from the follower's own logs: 43 bars, 37 better, 3 worse, notes right 41 -> 77%. Practice in the passages with learned bars, right/wrong
  bar and right page: no flips, three tempo seeds together +7.7 right (95% sure of +3.9 to +12.3), -5.0 wrong, +5.2 page (seed b 66.6/16.8/84.3 -> 75.4/11.4/89.2), 10
  pieces up, none down; with page flips 69.4/15.2/92.8 -> 77.3/10.1/95.6, 9 up, 1 down (Chopin's Ballade 1, -1.3).
  The owner's five sessions, bars learned from the other four: right/wrong bar 80.9/8.6 -> 81.8/8.3, page 89.3 -> 89.8, right bars up in
  every session; Encourage One Another: bars 24-26, read an octave low, learned right (checked on the print).
  **Two mistakes of mine corrected on the way:** the first public test gave the learner the true bar times and flattered it (with the
  follower's own log that version made 38 bars worse for 59 better); and a fresh review (the `code-review` skill) of the version after that found eight
  mistakes, each now with its test: notes placed a sixteenth late, one time through counted twice after backing up, long notes cut short, a first ending the pianist skips
  taken as played, right bars of one or two notes unguarded, copies no longer matched, learned bars kept when Sheet music options count the bars another way, and forgotten after
  Edit pages. Also fixed, live since the clef fix: Apply under Sheet music options with nothing changed dropped the learned clefs until the
  next session. **A second review found seven more**, each now with a test that fails without its fix: a jump to a look-alike place threw away the true time through; a bar
  read as one or two notes counted as heard when passed for a moment, or was skipped because the bar before had the note; a right bar kept a different bar misread the same
  way from being learned; and what waited for the look back was put in although Forget was tapped or page starts were typed meanwhile, or came back at the next note
  check. The owner's sessions learn exactly the same bars with these; two public pieces learn four more (`ab/q-bar3.sh`). Tests: `tests/learnbars-unit.js`, `tests/learnbars.cjs`.
  **What decided** (owner, 2026-12-22: "If the learned bars don't bring some kind of improvement, either to the public set or to my own recordings, with the other at least being the same if not better as well, then don't
  publish it."): off -> on, right/wrong bar and right page, three tempo seeds each, every number worked out twice. *Public set*, new pages (`mu6`), today's reader, 35 pieces, with page flips: 81.81/10.03/95.82 -> 82.17/9.94/95.82
  (right +0.37, 95% 0.02 to 0.80; wrong and page: no difference beyond luck; 4 pieces up, 1 down); without page flips 75.90/15.22/85.55 -> 76.16/15.20/85.33 (all three within luck; the page falls in Liszt's S145/1 only, lost for one stretch in
  two of three seeds). With reader 14's readings, 36 pieces: 83.04/10.37/94.11 -> 83.25/10.21/94.19 and without flips 76.98/15.95/83.75 -> 77.20/15.76/83.79. *The owner's five sessions*, bars learned from the other four: at pace 1.50
  79.78/8.77/88.66 -> 80.64/8.66/88.94, 1.55 80.31/8.15/89.68 -> 81.26/7.93/90.10, 1.60 79.74/8.93/89.28 -> 80.45/8.55/89.37. Better on both. (Corrected the same day: these absolute figures were about 2 points lower at first, because GitHub's computers had cut the wrong
  stretch of the recording for Chopin's Ballade 3; the gains are the same, and `gh/top/setup.sh` now stops at a wrong sound. The reader-14 figures of this paragraph still have it.) A small gain over whole pieces, because few bars are read that badly; large where they are. On
  GitHub's computers (runs 51127119694, 51127180182). Chopin's Etude 10/5 is not in the first: today's reader lost its last page.
- **ScoreAtlasDev brings itself up to date (2026-12-22; only in Run builds, web app cache v58):** the owner: "ScoreAtlasDev can update itself. Just make sure to tell me what you changed so that I know."
  `DevUpdate` (`SceneDelegate.swift`, `#if DEBUG` and an app ID ending in `.dev`) looks at the branch `dev-build` when the app opens or comes back (at most every 10 minutes): `dev.json` (number, sw.js's cache version,
  notes, every file's SHA-256) and the files named by SHA-256. It downloads only what differs, checks every file, and Capacitor serves the new folder from the next start, or at once if nothing has been touched, typed, pedaled or
  opened since the app started. A build that never gets its page ready isn't used again (what Xcode built in runs instead); a newer Xcode build wins. Settings → Testing says what runs and what changed.
  `tools/dev_release.mjs "what changed"` publishes. The Swift logic was compiled and run on Linux against a small server (21 checks), the file type-checked with stand-ins for UIKit and Capacitor; the owner's first Run is the test on
  the iPad. The code review found four faults, all in when the page restarts itself (a second request marked a good update as failed; the pedal didn't count as playing; a file being opened or a recording not kept yet could be lost).
- **Two standing checks, and what the first one found at once (2026-12-22; nothing in the app):** the owner asked for a quick automatic check of the test material before every big test, and for every deciding number to be
  worked out a second way. `ab/check.mjs` (pages through `ab/pagecheck.py`, readings, learning logs, keys; 10 s; `gh/pack.sh` and `nadd2/judge7.sh` run it and don't start when something is wrong), `ab/again.py` (its own judge, from
  what the replays raw showed; `ab/verdict.mjs` and `judge7.sh` compare by themselves), `ab/check.test.sh` (the 12 mistakes of the last days, all caught, 7 s). *Found on the first day:*
  (1) **the MuseScore pages `mu3` and `mu5` had notes, clefs and signs up to 19% too small for their staff in 41 of 50 pieces** (engraved in one step, MuseScore sizes only the signs: the staff stayed at 1.78 mm);
  (2) beams of hidden notes (trills written out in the score) were printed, and counted as true beams in the beam figures; a trill line without an end ran across 21 lines of music in Beethoven 31-1; one cadenza ran off the paper (3-1).
  All 50 pieces are engraved again (`ab/murender6.py`, `ab/mu6`) and right. **Every reading figure from the MuseScore pages before this (today's reader and reader 14: notes right, beams, bars) is to be measured again on them.**
  (2b) **the scan simulation (`ab/degrade2.py`) rounded thin staff lines to one dot**: it drew the pages at 300 dpi, where 1.5 dots become 1 (on the older, larger print 1.7 became 2). The first readings of `mu6` had 61% of their
  notes right for that reason alone: clefs, braces and beams unrecognised. Drawn at 900 dpi and averaged down, as a scanner sees it, the same page and reader give 94% instead of 22% (Scriabin op. 8/11). PDFs straight from
  MuseScore were never affected (96%). The check stopped the big test before it started. (2c) The lab's copy of "today's reader" lacked patch 16; now built from the server's own patches, and the check asks for it.
  (3) one more wrong moment in the owner's keys (session 5, 4:20, bar 45 taken for its twin 300): corrected, at most 0.02 points. The owner's session figures stand, now checked twice (learned bars, off -> on at three
  tempos: right 80.3 -> 81.3, 79.8 -> 80.6, 79.7 -> 80.5; wrong 8.2 -> 7.9, 8.8 -> 8.7, 8.9 -> 8.6; page 89.7 -> 90.1, 88.7 -> 88.9, 89.3 -> 89.4).
- **Mistakes of the lab's in how the owner's sessions, the test pages and a comparison were judged (2026-12-22; nothing in the app):**
  (1) *Answer keys:* in the Schumann, whose bars 3-39 come back as 258-294, some passages had been put in the wrong copy (session 9, 11:42 to 12:10; session 5, 10:52 to 11:22), and right playing
  was counted wrong. The new keys (`nadd2/keys7`) take the side from the notes that differ between the copies (bar 40 F natural, bar 295 F sharp).
  (2) *Page turns:* the replays repeated turns the pianist had made only to answer a mistake of the app of that day (8 of 78). Those are left out now; in session 8 they had cost about four minutes counted wrong.
  (3) *Pages:* MuseScore printed the pedal signs over notes and beams in 7 of the 50 pieces (first written here as 15, which is how many have pedal marks); engraved again (`ab/mu5`, then `ab/mu6`: next entry up).
  (4) *A wrong comparison given to the owner:* the learned bars "change nothing in your sessions" (78.58/10.22/87.29 -> 78.55/10.39/87.24) came from the replay of an early learner. The final one, same keys and page turns:
  78.58/10.22/87.29 -> 79.48/10.03/87.63. Every lab run now writes down what it ran with (`ab/prov.mjs`), and `ab/verdict.mjs` refuses a pair that differs in more than what is tested.
  The five sessions with fair keys and turns, no learned clefs or bars: today's reader 77.0/8.3/88.9, reader 14 83.5/7.2/91.3.
- **Faulty test pages replaced, "missing bars" withdrawn, and what the reader really does wrong (2026-12-22; nothing in the app yet):** *The mistake:* the lab's LilyPond pages were
  wrong in more places than the two pieces left out: lines ran off the paper (Schumann's Toccata, Chopin's Etude 10/8, Beethoven 17-2, 8-1, 3-1), octave signs and triplet numbers were left out. MuseScore 3 now
  engraves all 50 pieces (12 of them for the first time; `ab/murender.py`, `ab/mu3`). On those pages **9 of 5655 bars are missing, not 181**: "bars missing from the reading" (roadmap item 2, 0.9 points) was the
  lab's fault, not the reader's, and is off the roadmap. Every figure from the LilyPond pages that rests on the reading is to be measured again.
  *What the reader does wrong on good pages* (36 pieces: notes right 89.8%, right and at their time 73.8%, bars 90% and more right 73.7%):
  (1) our own page cleaning takes thin print for pencil: the dashes of octave lines, triplet numbers, ledger lines, slurs; without its dashes an 8va shifts nothing and the notes come out an octave low (a third of the notes E6-B6, 59% from C7 up);
  (2) octave lines go to the wrong staff, or lose to the word "8" the text step reads (38 "8vb" read, one of them real);
  (3) clef changes: 87 of 440 missed, 42 false. Fixes for all three are on `claude/reader-print` (reader 14), being tested.
  *The page-end fix* (`claude/page-end`): started in a page's last bars and played on over the turn, a check could take the follower back to a look-alike on the first page. 38 pieces with flips, three tempo seeds: right +0.20 (could be luck),
  wrong -0.03, page +0.34 (95%: 0.04 to 0.70); perfect score right +0.21, wrong -0.20, page +0.20 (could be luck; one piece up, none down); the owner's five sessions identical (81.5/8.5/89.4).
  *Dropped:* bars read mostly right put right from playing too ("retouching"): in the simulation notes and times right 51 -> 72% (bars 50-75% right), but following on 15 public pieces +0.21/+0.07/+0.12 (luck), two variants +0.18 and -0.67;
  the owner's sessions 81.5/8.5/89.4 -> 82.3/8.9/89.6, one session up 4.1, one down 4.4. The learned bars that wait for the owner's yes are not this: they stay as tested.
  *Steady playing with a perfect score* (2.0 points): 63 short stretches, a third of them twins, the rest 1 to 3 s long: no big lever. Tempo marks aren't the perfect score's lead (without them 90.5/4.8/99.0).
- **Notes placed by where they are printed: dropped; and a mistake in the perfect-score runs (2026-12-22; nothing in the app):** *The mistake:* every "perfect score" run so far used the
  tempo learned from the *scan*, whose bars often have other lengths: more than 10% off in 28 of 50 recordings, up to three times too fast. At the tempo learned for itself the perfect score gives (36 pieces, right/wrong
  bar, right page) 90.5/4.6/99.3 with page flips (not 88.7/6.2/99.0) and 84.9/9.6/90.3 without. So **the reading costs 6.3 points with flips and about 5.5 without** (not 4 to 4.5), and steady playing (8 s and more) with a
  perfect score loses 2.0 points (not 3.5). The scan's own figures were right.
  Where the reading's points go after the first 2 s (`nadd2/netloss.mjs`, 6.0 net): bars read 75-90% right 2.2, 90% and more 1.6, a bar missing 0.9, 50-75% 0.9, under half 0.4.
  *The idea:* 30% of the public bars (65% of the owner's Henle) come out of the reader longer than the time signature allows and are squeezed in proportion; only 55% of their notes are then at their moment, 77% when placed
  by where they are printed (MusicXML default-x). Following hardly noticed: with flips 84.1/8.0/97.2 -> 84.6/7.7/96.8 (could be luck), without 79.4/12.3/88.3 -> 78.8/13.5/87.3 (wrong bars and page worse); the owner's five sessions
  81.5/8.5/89.4 -> 82.4/8.2/89.8. The best possible case settled it, with flips: every note read at its true time 84.4/8.4/96.5, every bar its true length 84.1/8.2/97.2, the true notes at the times read 86.0/7.8/97.8, true notes and times 88.5/6.1/98.4.
  Times alone are worth 0.3 points; they pay only together with the right notes. (`nadd2/xp2`, `ab/q-ceil*.sh`, `nadd2/pairup.mjs`.)
- **The process, reviewed (2026-12-22; nothing in the app):** the owner: "Make sure that you think of and do absolutely everything to maximize
  efficiency and quality of work". `CLAUDE.md` 103,000 -> 6,000 tokens (it was read at every step); every test with one command
  (`tests/all.mjs`); the release points that went wrong before checked by `tests/release-unit.js`; lab runs about 2.5 times faster with
  identical results (disk cache, hot loops in C); `ab/verdict.mjs` says whether a gain is real or luck. The plug-ins: see the entry below.
- **A couple of bars off (roadmap item 5), closed 2026-12-22:** 264 of 3268 logged moments were 2-4 bars off with the notes right in 103 of
  them. The best rules for letting the notes move the follower a short way put 108 moments right and 70 wrong (+0.9 points at the very
  best, before any side effect); none was both sure and frequent.
- **Second diagnostic, and a mistake in the test pages (2026-12-22; nothing in the app):** the first roadmap done, the big test was run again with
  clefs and learned bars on (`ab/q-diag2.sh`, `nadd2/diag3.mjs`). Nearly half of the far-off places after 4 s (187 of 400) came from two of the 38 pieces, Chopin's
  Polonaise op. 53 and Beethoven's Sonata 22, first movement. The *pages* are wrong there, not the reader: the lab's engraving (musicxml2ly and LilyPond) had scrambled the notes and keys and
  run the music off the paper. The rule to leave such pieces out was written down on 2026-12-13 and not kept for these two. Without them, the figures of
  2026-12-21 (practice, no flips, right bar) are: perfect score and notes 83.1 (was 81.7), scan and perfect notes 79.2 (75.6), scan and sound 70.0 (66.8), so the
  reading costs about 4 points, not 6 to 7 (*corrected above: about 5.5 without flips, 6.3 with*). The clef and learned-bars results didn't use either piece. The other 36 were compared with their true scores: 31 match nearly note for
  note when played back; seven differ in timing between the hands, among them the two broken ones; the other five read well against the true score or look right.
  With page flips (36 pieces, right/wrong bar, right page): scan 84.2/7.9/97.2, perfect score 88.7/6.2/99.0 (*corrected above: 90.5/4.6/99.3*); without flips 79.5/12.3/88.4.
  What is missing with flips, in points: first 2 s after a restart 5.5, 2-4 s 1.6, 4-8 s 2.0, later 6.8 (unsure 3.0, 2-4 bars off 1.6, far 1.6, a copy 0.4; with a perfect score 3.5, *corrected above: 2.0*). Later unsure moments: the hidden
  guess is right in 149 of 313, so showing it would add more wrong bars than right ones.
  Moments right with the perfect score and wrong with the scan (`nadd2/readloss.mjs`): 15% where the bars were read 75-90% right, 23% at 50-75%, 43% under half,
  43% where a bar is missing, 4% where they were read well (about the noise).
- **The skills of three Instagram reels tested (2026-12-22, the owner's request; nothing in the app):** "only implement ones that will improve our efficiency and quality." over 30 repos and skills looked at, the ones for our kind of work run in fresh sessions.
  *Fixing six past bugs of ours,* judged by the real fixes' own tests (passed / app lines added / cost): plain Claude Code 4 of 5, 131 lines, $3.91; Superpowers + Ponytail (what we had) 3 of 5, 58 lines, $3.74; Ponytail alone 4 of 4 (stopped there, enough to decide), 34 lines where plain
  needed 100, $2.12 against $2.51. *Finding faults* in the learned bars before their reviews (15 known): built-in `/code-review` 5 ($0.91), plain request 5, Ponytail's review 6, Agent Skills 4, Matt Pocock's 3 ($1.88), Superpowers 4 ($1.60). Two built-in reviews of
  the same change find different faults (4 and 5 of 5 on another change), so: two independent rounds before a release. A checklist of our own past mistakes added nothing. **Kept: Ponytail and the built-in review. Off for this project** (`.claude/settings.json`):
  **Superpowers** (no better fixes, 2,200 tokens in every session and 8,800 after every summary) and the unused **data** plug-in. *Left out:* Caveman (replies are 5-9% of the cost: under 0.5% to win), Headroom (9% smaller, but only 29% of the numbers and names in what it
  shortened survived), ECC (63,500 tokens a session), gstack, GSD, BMAD, pstack (processes for teams; gstack sends code to another AI by default), Claude-Mem and "LLM Wiki" (our lab notes do this), Understand Anything (Graphify's kind), Impeccable (taste only); the rest
  is for other work. **find-skills** (a fourth reel, Vercel's search over the public skill directory skills.sh, "3.9 million installs"): not installed; its search run for 14 of our kinds of work (2026-12-22) found nothing for reading or following music (best match 6 installs), and the two closest for the iPad side (Capacitor best practices, App Store review) listed nothing we don't do already. **Free Claude Code** (the third reel): runs Claude Code on other companies' free models (Gemini, NVIDIA, DeepSeek ...) instead of Claude; weaker models, our code and conversations sent to them, and its "90% fewer tokens" is Headroom and RTK.
- **Claude Code plug-ins tested (2026-12-22; nothing in the app):** the owner asked for Ponytail, OmniRoute and Graphify, "genuinely helpful"
  ones only. **Graphify** (a map of the code): on 40 random functions it missed 14 of 83 uses in other files and took 49 times as long as a plain
  search; removed. **OmniRoute** isn't a plug-in but a gateway that sends the code and the conversations through other AI companies; not installed. **Ponytail** 5.4.0
  ("the smallest change that does the job"; read through first: local, no network unless a webhook is set): three past bugs of ours given to fresh sessions with and
  without it, judged by the real fix's own tests. Typing in the password box: right 2 of 2 and 3 of 3. Note listening's pace: 3 of 3 and 0 of 3 (without it, quick uneven
  listens were slowed). Two PDFs added quickly: 2 of 2 and 2 of 2. Lines added to the app 3, 4, 94 against 9, 7, 152; cost about the same. A small test, but no
  harm and less code: kept, in `.claude/settings.json`. (Both sides also had Superpowers, which the owner's claude.ai account adds: measured again without it above.) Also looked at and left out: typescript-lsp, context7, serena, chrome-devtools, security-guidance,
  memory plug-ins, RTK/Caveman (nothing our tools lack, or mixed evidence). Apple's Xcode plug-in needs Claude Code on the owner's Mac.
- **Clefs the reader missed, found from the pianist's playing (2026-12-22; web app live, iPad not uploaded):** roadmap item 2. A clef change missed inside a line, or a line's first clef taken for the other one, puts every note of
  that hand about 20 semitones off (the owner's Henle: 13 stretches, checked in print on pages 3, 4, 8, 28). `engine/clefs.js`: after
  each session with Listen for notes, the notes heard in each half-bar of each staff are compared with the notes as read and as they
  would be in the other clef; a stretch is put right once heard 3+ times, clearly closer to the other clef, with 3+ different written
  notes, and it holds to the end of its line (`CLEF_SETTINGS`). App: `learnClefs`, evidence `<key>|clefs` (tagged by the reading), fixes in
  options `clefs`, a toast, Learn from my playing off or Forget what it learned undoes it; nothing is sent anywhere. Right on 121 of 128
  half-bars it changes in 15 public pieces (5 other pianists' recordings each). Public practice of the misread passages with the app's own
  corrections, right/wrong bar: no flips 61.9/17.3 -> 67.8/13.0, with flips 63.3/16.9 -> 69.6/11.8 (page 93.1 -> 95.6; 10 pieces up, 2 down); the other two tempo seeds, no flips: 62.2/19.2 -> 66.7/13.9 and
  60.8/19.4 -> 67.1/13.6;
  whole-piece practice a tie (few bars are misread). The owner's five sessions, corrections learned from the other four: 77.7/9.0 -> 80.9/8.6,
  page 88.2 -> 89.3, right bars up in every session. Encourage One Another: nothing changed. Tests: `tests/clefs-unit.js`, `tests/clefs.cjs`. sw.js cache v57.
  Measured the same day, not shipped: a heard trill counted as one note (one look 49 -> 65% on trill moments, but following a tie).
- **Second endings, D.S. al Coda, and which time through (2026-12-22; web app and reader live, iPad not
  uploaded):** the owner's tester
  session on Prince of Peace (20261221231529-z0yqi2, 5:50, 3 pages, 41 bars): "It did follow the first ending, but it missed
  the 2nd ending and the D.S. el coda so try to fix that." Printed 1-28, 9-27, 29-31, 9-24, 32-41; the app played 1-28, 9-41.
  Three causes. **Reading:** the "2." bracket was read as another "1." and the segno above bar 9 not at all. `playOrder`
  (score.js, `PLAY_ORDER` 4, pieces remade once on opening): a bracket right after an ending *closed at its repeat sign* and read
  with the same number is the next ending (Count on Me's stray brackets are never closed: unchanged); a D.S. whose segno wasn't
  read goes to the only start-repeat sign before it (OpenScore Lieder: the segno stands there in 7 of 8 songs with one), with
  none or several it still goes nowhere. Of 4,177 readings at hand only this piece's order changes. **Following:** the right road
  map alone changed nothing (the second ending's page still never turned): after a long hold in the second time through, a
  look-alike in the introduction and then a check put the follower back in the *first* time through (the same bar sounds the same
  every time). Now `passStay` 8 / `passBack` 8 (follower `passes()`, `samePass`, `passAt`): a jump to a bar played more than once
  goes to the time through the pianist was last followed well in for 8 s, or played on into through a repeat sign; more than 8 bars
  back is starting over and left as found; "I'm here" is taken at its word. The session replayed without the three page turns
  the owner made by hand, at ten listening paces (the key is a line-up with the printed road map): page 90.9 -> 95.3%, all three
  turns by themselves in 10 of 10 (second ending 1.1 s early, D.S., coda; before: never in time for the second ending, 2.5-3.4 s
  late for the coda), right/wrong bar 63.1/19.5 -> 61.0/18.7: after the D.S. a check hops from bar 9 to bar 17 on half a second of
  a bare F after a 5 s silence (the silence was the pages being turned back by hand). Public:
  only 3 of 40 readings repeat bars: practice identical at three tempo seeds, run-throughs 1-2 moments of 913 either way.
  Pieces without repeats (the Henle): nothing to count, identical. Tests: `tests/pass-unit.js` (15), score-unit (+5), endings.cjs. sw.js
  cache v56. **Reader patch 16** (`16-segno-mid-barline.patch`; the owner put the PDF on Drive, "Sheet music"): Audiveris had found
  the segno (grade 0.78) and linked it to the start-repeat barline, which at a line's start stands inside the measure (after clef
  and key); the export only looked at the barline on the measure's left. Read again: only the segno is added; ten other saved
  books exported before and after are identical. Reader VERSION stays 13 on purpose (raising it makes every app read its older
  pieces again), `/v1/health` now also gives `patches` (16). The "2." is still read as "1." (a bracket whose number isn't recognized
  at a page's start counts as a first one); the app handles it. **Joy to the World** (20261221232501-dwhwbt, 3:02): a
  one-line lead sheet played with full chords: most of what was heard isn't written; one page, so no turn depended on it.
  Idea, not tried: the printed chord names as part of what is expected.
- **Calmer following with random playing (2026-12-21; web app live, iPad not uploaded):** the owner: "I feel like the
  follower is a little bit too sensitive. Playing random stuff makes the follower go to random places ... the app is a bit
  trigger happy"; shipped with their yes the same day. Measured in the lab (`ab/q-nz.sh`: 8 s of another piece's notes
  after half the public practice excerpts, 12.5 min of it over 38 pieces; `ab/nzpool.mjs`; `MVLOG` logs every move with
  what the follower knew): with Listen for notes, today made 13.7 far moves (> 4 bars) and 7.7 page changes a minute of
  random playing; by sound 10.7 and 3.7. Causes by notes: note moves, the sound's so-so match on the page showing
  (`lookup-weak`: 33 stray moves to 1 right one in normal practice), the first move after a restart. Shipped (Listen for
  notes only): `notes.strayFit` 0.55 / `strayFresh` 2.5 (follower `stray()`: while the last note look, at most 2.5 s ago,
  fit nowhere better than 0.55, lookup-weak, the belief's moves and its start move wait), `notes.startFit` 0.35 (a start
  by notes needs a fit of 0.35), `notes.pageFit` 0.45 (a note move to another page needs a fit of 0.45; vouching keeps
  `fitCost` 0.5). Random playing: far 13.7 -> 9.5 a minute, page changes 7.7 -> 5.3. Public practice right/page at three
  tempo seeds 75.60/85.06 -> 75.51/85.46, 75.29/84.86 -> 75.03/84.98, 74.67/84.71 -> 74.61/84.90; with flips
  80.01/93.92 -> 80.19/94.64; Transkun's notes (17 pieces) 71.35/78.93 -> 71.31/79.31; owner memos by notes fair11
  81.19 -> 80.91, twinstr 82.33 -> 82.04 (3 moments of 1069: a right restart to bar 14 of the Schumann held until the
  sound found it); tester sessions 76.13/84.61 -> 76.20/84.64. Not shipped: two agreeing note looks (`votes` 2: far
  -17% but right -2.1, 28 pieces worse), `weakVotes` 5, `score.weakRatio` 0.7 (by sound, far -20%, page changes the
  same), `fitCost` 0.4 (it also gates vouching: right -0.7), a fit for every far note move (`moveFit` 0.4: right -0.7;
  0.45: memos -3 moments, the same as pageFit). **To check on the owner's next sessions** (standing rule below): stray
  moves and page changes while playing something else, and how fast a real restart is found. `tests/calm-unit.js` (16).
  sw.js cache v55. **Checked on the owner's session 9** (2026-12-21, 20261221171022-jtw6yc, 60 min Henle, Transkun; the build had
  it: its note starts on other pages match the replay with it, 16 live vs 20, not 48 without): the same sound replayed with and
  without it, right bar/page 79.9/88.5 vs 80.2/87.4, restarts right at the first moment 66 vs 65%, by 4 s 86 vs 84%, never found
  in the stretch 4 vs 6, moves 298 vs 346 (page-changing 128 vs 168). No random playing in the session (2 of 1311 windows fit the
  piece under 0.5), so that part is still to check. Kept. Live: bar 81.7, page 91.6 (session 8 live 66.2/78.9).
- **Session 8 fixes (2026-12-21; web app live, iPad not uploaded):** the owner's 56-minute tester session
  (20261220234438-821lja, Henle, Transkun; Drive "Tester sessions/20261220234438-821lja") lost 11 minutes (24:46-36:00) on
  the recapitulation twin (bars 283-290, page 19) while the owner practiced bars 28-34 (page 3); owner: "Yes, put in the
  three fixes." **`beliefStartCont`** (follower): the belief's start move goes through `soundMove` (copyCont, copyStay)
  like the other sound moves: at 24:44, tracking bar 27 on page 3 (4 s after an auto turn, so not yet `beliefNearFirst`),
  unsure for a second after a note move, it went straight to bar 283. **`notes.flipFresh` 2**: notes whose audio ended
  less than 2 s after a hand turn don't move the follower off the page turned to (`flipAudio`; 31:01: turned back to page
  3, stale notes moved it to page 20 0.6 s later). **`notes.copyExtend` 8 / `copyExtendRun` 4 / `copyExtendLow` 0.22**
  (`nearCopy`, remembered in `extT`): bars sharing at least 0.22 of their notes at the same distance as a run of 4
  copied bars within 8 count as copies (the Henle's bars 3-14 and their return share only 0.28-0.33 as read; 13:14, 18 s
  on the exposition in a run-through). Measured: public practice without flips at three tempo seeds right/page
  75.41/84.85 -> 75.60/85.06, 75.21/84.89 -> 75.29/84.86, 74.49/84.52 -> 74.67/84.71; with flips 79.98/93.88 ->
  80.01/93.92; owner memos (twin-strict keys) by notes 82.53 -> 82.33, by sound 71.89 -> 72.18 (ties); tester sessions
  replayed (8) 75.65/84.05 -> 76.13/84.61, session 8 73.1/85.8 -> 74.5/87.9; the shadow on the sessions 82.78/86.30 ->
  83.53/86.77 (its hints come from the follower). Synthetic suites unchanged. Live session 8 (strict twin key): today
  66.2/78.9, shadow 74.8/78.6. `tests/session8-unit.js` (13); snear-unit and nearcopy-unit turn the new rules off where
  they isolate an older one. sw.js cache v54. Memo answer keys (fair11) lean toward the recapitulation in the twin bars:
  judge Schumann twin changes with `owner/res/twinstr` keys.
- **One follower in shadow (2026-12-20; tester builds only, nothing changes for anyone else):** the owner: "wait until
  its level on my memos" before recording the new follower silently in ScoreAtlasDev; candidate C is level there
  (memos 83.6/85.1 against today's 82.5/84.9; tester sessions 82.5/85.8 against 77.6/83.9; public with flips 81.9/94.5
  against 79.9/93.9 at three seeds; without flips bars +2.4, pages -0.3; with Transkun's notes a tie with flips, +1.0/+0.4
  without). `engine/oneshadow.js` (`OneShadow`, `ONE_SHADOW`): a sharp OneBelief (copyHold 6, exact far copies 120 bars
  apart) and a soft one (tauSound 0.3, tauNotes 0.15, passage-level far copies) whose estimate OneShow (lead 0.5) turns into
  a page; when the sharp belief holds under 0.1 on that page, the page both hold most is shown instead, unless the sharp's
  top bar has a copy on the page showing (agMin 4, `barLinks` worked out per bar when asked) or the pianist turned the
  page since the last pause; the bar is the sharp belief's likeliest place on the page, carried on at its tempo. It hooks
  the follower's belief (update, restart), note belief (hear) and pianistTurned, never changes them, and switches itself
  off on any error (`safe`). Same results as the lab's version on the public set with and without flips (a flip is noted
  just after the last frame heard). app.js `startShadow(aloneF)` when a tester tape runs; the tape's timeline has
  `onePage` and `oneBar` (0/-1 when off) and a `shadow` event (on, ms to start, or the error). Start-up on the 545-bar
  Schumann 0.75 s here (17 s before `nearCopy` remembered each pair's share in a table, `near.table` up to 1000 bars,
  Float64 so a share of exactly 0.7 stays 0.7, and its answers in Int8 tables: the follower's results identical on the
  public set). `tests/oneshadow-unit.js` (16: the follower identical with the shadow beside it (nudge on and off), the shadow on the right
  page 90%+, an error leaves the follower alone), tester.cjs (+2). sw.js cache v51 (onebelief, oneshow, oneshadow in the
  list). **Page hint** (2026-12-21, `pageHint` 5, sw v53): while the follower is not sure, the shadow's places on the
  follower's page get 5x the belief (a copy of a passage on a far page waits after a restart; lab THP). Public no flips at
  three tempo seeds, bar/page: 78.09/84.81 -> 78.24/85.14, 77.57/84.59 -> 77.75/84.85, 76.98/83.93 -> 77.11/84.16; with
  flips 82.91/94.96 -> 83.12/95.24; owner memos 84.28/86.53 -> 84.47/86.72 (fair page), sessions 83.33/87.43 ->
  83.22/87.43; the shadow gives the lab's results exactly (Polonaise 53, Liszt S145/2, Haydn 48-2). HEARD score-eval: 26 pass with this container's omr/aba_dc.mxl (24 bars played, not 32), the same on the
  committed code: that test reading, not the follower. **Hybrids measured the same day (lab, not in the app):** HYB, today's
  page and bar while the follower is sure (following, not unsure), the shadow's otherwise; HYBB, today's page always and
  the shadow's bar on it while today is unsure; TH (`hint` 3, on in the shadow since 21:40 UTC), while the follower is sure
  the shadow's beliefs get 3x near its bar. The owner judge counted a page right only if it held the bar played, so
  today's deliberate early turns counted wrong: `tsjudge.mjs --fair` and fit.mjs "fairpage" also accept the next page in a
  page's last two bars (the public judge already did). Bar / fair page, today vs TH3+HYB: memos 83.1/88.4 vs 85.7/88.2,
  tester sessions 81.9/86.3 vs 83.3/87.3, MasterClass 78.8/85.5 vs 80.2/86.1; public practice without flips 75.41/84.85
  vs 78.05/84.88, with flips 79.98/93.88 vs 82.89/94.33. HYBB (pages exactly today's): public 77.48/84.85 and 82.27/93.88
  (bars better on 31 and 33 pieces, none worse), memos 85.5/88.4, sessions 82.0/86.3. Both change what the pianist sees:
  only with the owner's yes. `onef/tapeviews.mjs` (lab) turns a tester tape into today/one/hyb/hybb views for tsjudge.
- **Edit pages and locked PDFs (2026-12-20; web app live, iPad not uploaded):** the owner: Edit pages "kept on telling me
  'Couldn't save the pages: Expected instance of n, but got instance of undefined'" on a PDF made by MuseScore and saved
  again by macOS (Joy to the World; never commit it). The PDF carries an owner password (AES, "change: no", printing
  allowed): PDF.js shows it, but pdf-lib can't read its locked parts (with object streams it throws that message; with a
  plain table it silently copied the locked streams, so a save came out scrambled). Now `pages.js` `lockedPdf(bytes)`
  (an `/Encrypt` entry in the trailer: the last megabyte, else the whole file): Edit pages shows a note (`.pe-locked`:
  locked by whoever made it; to get a copy you can edit, Files → Share → Print → spread two fingers on the preview →
  Share → Save to Files) and turns Save and Save as a copy off; adding pages from a locked PDF is refused with a message.
  The Edit pages panel now scrolls only its page grid (actions always in view). **Editable copy** (owner, same day: "Edit
  pages should get a button that makes an editable picture copy ... the smoothest implementation and best UI"): the lock
  note has **Make an editable copy** (`.pe-unlock`, `PageEditor.makeEditable`): `pictureCopy(doc)` (pages.js) draws each
  page with PDF.js (which reads the locked file) at 2400 px on its long side, JPEG 0.88, into a new pdf-lib PDF at the
  page's own size (markings, kept as page fractions, stay put); it replaces the piece's bytes inside the panel, so the
  pages already taken out, moved or turned stay so, the note goes and Save / Save as a copy work as usual (markings,
  sheet music, practice history kept by the usual save). Pages from a locked PDF added with Add pages are made pictures
  the same way, with a toast saying so. About 0.2 s and 260 KB (engraved) to 680 KB (scan) a page here. `tests/pages-locked.cjs` (11; the old app
  fails 5 and saved 4 scrambled pages) with `tests/fixtures/locked.pdf` (our aba_dc, AES-256, print only); long-text now
  sees buttons and pictures, like text, only where their scrolling area shows them. sw.js cache v49, v50 with the editable copy.
- **Microphone taken away (2026-12-20, from the owner's lesson, tester session ktvkgd; web app live, iPad not uploaded):**
  the owner: "the app stopped following me near the beginning of the lesson and the app only sent about 13 minutes of
  recording." At 12:36 the microphone's sound stopped arriving while ScoreAtlas stayed on screen (iPadOS gives the
  microphone to something else, e.g. a recording app in Slide Over or Split View, a call, Siri: no "background" event,
  the samples just stop); Follow ran on for 42 more minutes hearing nothing: the audio clock stood at 756.01 s, about
  100 page turns by hand and 1927 note listens (Transkun over the same last 16 s) all stamped then, so the session held
  only 12:36 of sound. Nothing in the app watched for it (no native code touches the audio session). Now: listen.js
  `Microphone` keeps `lastFeed`, reports `onTrouble` (AudioContext `onstatechange` not running, track mute/unmute/ended)
  and `relisten()` starts it again keeping the feature extractor (the clock and the room's learned noise go on; a new
  sample rate continues the clock by `timeBase`); app.js `MIC_WATCH` { stall 2.5, relisten 5, retry 15 } (`micWatch`
  every second while teaching or following): no sound 2.5 s → the audio asked to resume (tape `mic-stall`); 5 s → the
  mode bar says "Not hearing the microphone: another app may be using it" with **Listen again** (`#micAgain`, a tap the
  iPad may want) and the microphone is started again by itself every 15 s; sound back → "Listening again" (`mic-back`).
  NoteListener skips a listen with no new sound (`lastRun`). Tape events carry `w` (seconds on the wall clock: the audio
  clock stops with the microphone). `tests/mic-stall.cjs` (11: cut off, refused without a tap, Listen again, clock
  continuous, back by itself, Stop), notelisten-unit (+1), long-text and a11y with the notice. sw.js cache v48. Not
  known: what took the microphone at 12:36 (the last 20 s were quiet, talking level). The owner's own recording of the
  lesson ("MasterClass Session", 58 MB on Drive, shared by link) starts 8 min 16 s after the app's session (the app heard
  only its first 4:20): replayed (lab `mc/`), today's follower 70.8% right bar, 81.6% right page with no page flips.
- **One follower, stage 2 (2026-12-20; lab only, nothing in the app changes):** two beliefs (a soft one, evidence 0.3/0.15,
  decides the page; the sharp one's likeliest place on that page is the bar), the notes' lag (`notes.lag`), the bar
  advanced at the estimate's tempo between updates (lab XTRA), a 0.5 s turn lead. Public 38 pieces (practice by notes):
  right bar 74.5 -> 79.0%, page 93.7 -> 93.0%. Tester sessions (7, with the lesson ktvkgd) with far-copy sharing on the
  page belief after 6 s of playing (`copyHold`, new): 81.5/84.8 against today's 77.6/83.9; owner memos still behind
  (78.1/79.5 against 82.5/84.9). New switches, off: OneBelief `copyHold`, OneShow `copyStay`, `sharpOver` (rejected: it
  lost public pages). The lab's public runs had followed at the written tempo (TSCALE ignored: fixed); with it, pooled
  over three seeds: today 79.85/93.86, one follower 82.12/94.77 (every seed agrees). Sessions with the MasterClass (8,
  2189 moments): today 76.5/83.5, one follower with far copies 81.3/84.1. Still behind on the owner's memos. Notes `onef/STAGE2.md`
  (scratchpad, Drive Lab). Memo answer keys lean toward the better-read copy in the Schumann's twin bars: judge twins with
  twin-lenient or twin-strict keys.
- **One follower, stage 1 (2026-12-20; lab only, nothing in the app changes):** the owner: "Start the one-follower
  plan." Plan `docs/superpowers/plans/2026-12-19-one-follower.md` (design `docs/superpowers/specs/2026-12-19-one-follower-design.md`).
  Built: `engine/onebelief.js` (`OneBelief`: one probability over coarse place x 5 tempos, moved by a pianist model:
  playing on at a tempo, going back 0-8 bars, line/page/piece starts, restarts where this session restarted, flips,
  "I'm here"; sound and notes as evidence; `setCopies`: far copies share their evidence, off unless given) and
  `engine/oneshow.js` (`OneShow`: the page and bar shown from the estimate, turning a second ahead); tests
  `tests/onebelief-unit.js` (14), `tests/oneshow-unit.js` (7). Lab (scratchpad `onef/`, Drive `onef-tools.tgz`, notes
  `onef/STAGE1.md`): today's follower replayed on six tester sessions with the one follower beside it on the same
  evidence (parity with the tester replays exact). Untuned, pooled over 1743 moments: today 78.1/85.1 (right bar/page),
  one follower 76.3/82.9: ahead on A, T1, T2, behind on ts5 (it moved to the recapitulation twin, whose reading fits the
  playing better) and B. Copies sharing evidence fixes ts5 but costs three others. Next: fit by likelihood (plan Task
  4), copy links from the reading's own twins, memo and public harnesses; shadow mode in ScoreAtlasDev only once it is
  at least level.
- **Markings recolored, resized and turned (2026-12-19, late night; web app live, iPad not uploaded):** the owner: "make
  it so that you can edit the color and whatnot of markings, text, etc after placing them ... tilt these markings ... by
  rotating them. Have there be alignment tools so that its easy to make them line up at each 90 degree angle. Make all
  these changes and the ones we've done so far on the pen markings as well." The Move tool is now **Select**
  (`data-tool="move"`): a tap picks any marking, pen and highlighter strokes included (`marks.selected`, `select`,
  `deselect`, `onSelect`); the picked one shows a dashed outline turned with it, a round knob to turn it and a square
  corner to resize it (`handleAt`, `geometry`, `decorate`); a panel beside it (`#markEdit`, app `placeMarkEdit`) changes
  its color (inks, or highlighter colors for a highlight, and the wheel; `recolor`), its size (`#meSize`, `sizeTo`),
  turns it a quarter turn either way (`turnBy`), **Straighten**s it onto the nearest right angle (`straighten`), changes a
  note's words (Edit words; a tap on a note with Select no longer opens them at once), deletes it (`removeSelected`).
  Angles `r` in degrees, clockwise: stamps, numbers and notes are drawn turned around their middle; strokes have their
  points turned and scaled (and `w`, `z`, `r` kept). Turning lands on 0/90/180/270° within `SNAP` 7° (knob and two
  fingers twisting; blue lines along the angle while it holds); moving lines a marking's middle up with another's
  within 6 px (`alignMove`, blue line). Two fingers on a picked marking (or any note, stamp or number, as before) pinch
  and twist it; on strokes only once picked (strokes cover the page). One Undo step per change. `MARKS_BUILD` 4. A
  page turn or another tool lets go. `pageTurner.markHandles()` (tests). `tests/mark-transform.cjs` (42); mark-edit
  updated (Edit words; a note's height now measured on the page's aspect); a11y and long-text show the panel. sw.js
  cache v47.
- **Twin fix and a movable Mark toolbar (2026-12-19, night; web app live, iPad not uploaded):** from tester sessions 5
  and 6 (the owner: "Yes, ship it" for a rule that only acts on far-apart repeats, judged on their Schumann recordings,
  since the public set never meets it). **`copyCont` 8** (follower `lastGood`, `contAlt`, in `soundMove` and
  `notePageCopy`): a move to a bar more than a page away from the place last tracked well (at most 8 s of playing ago, no
  pause, flip or "I'm here" since) goes to that bar's copy next to that place. Session 5 replayed 77.1/81.0 -> 82.9/86.7
  (right bar/page; a check had jumped from bar 26 to its recapitulation twin 283 three times right after an automatic
  turn); session 6, A, identical; B bar -1.3; T2 76.8/83.1 -> 77.3/85.4; Schumann memos with twins judged strictly, by
  notes new 83.0 -> 86.7, p1 79.5 -> 79.9, p2 the same; Encourage One Another by sound t4 73.5 -> 71.7, with flips by
  notes pooled 81.9 -> 81.3; public practice and run-throughs identical (never acts); synthetic and score suites
  identical. Answer keys made from Transkun notes lean toward the recapitulation in twin bars (its reading fits the notes
  better): judge twins with twin-strict or twin-lenient keys. `tests/copycont-unit.js` (11). **Mark toolbar** (owner: "the
  toolbar is in the way if I want to mark something at the top of the page"): a handle (`#markGrip`) drags it to the top,
  bottom, left or right of the music (snaps to the nearest side, `data-dock`, localStorage `pt-markbar`; at the sides a
  176 px column, stamps wrap); a tap on the handle moves it to the next side; a stroke that began on the music coming
  within 40 px of it slides it off to its side (`.dodge`, an 8 px lip stays, writing goes through) until 0.9 s after the
  pen lifts. `tests/mark-dock.cjs` (14). Plan for the bigger change: `docs/superpowers/specs/2026-12-19-one-follower-design.md`
  (one estimate over place and tempo with a pianist model, run silently in ScoreAtlasDev first). sw.js cache v46.
- **Markings resized and edited (2026-12-19, evening; web app live, iPad not uploaded):** the owner: "when in mark mode
  can you make it so that after putting down text, stamps, etc, that you can pinch it to resize it and also make it so
  that text can be edited after putting it somewhere." In Mark mode, two fingers around (pinch midpoint on) a text note,
  stamp or finger number, or one finger on it, resize it instead of zooming (`marks.sizedAt`, `startResize`/`resizeTo`/
  `endResize`; size 0.3-8, a text note keeps its middle in place; one Undo step each; pen and highlighter strokes are
  not resized, a pinch on empty music still zooms). A tap on a text note with Text or Move opens the note box with its
  words, Save and Delete (`#noteDelete`; `marks.editNote`, empty words delete; Undo brings either back). `MARKS_BUILD`
  3. `tests/mark-edit.cjs` (20); long-text and a11y have the note box in edit mode. sw.js cache v45.
- **Automatic partner (2026-12-19, same day; web app live, iPad not uploaded):** the owner: "make it so that the app
  switches automatically between playing alone and playing with a partner depending on whether it hears the
  accompaniment part ... the toggle is just a safety"; three choices (owner): Practice → Playing **Automatic** (default)
  · Alone · With a partner (`pt-partner` per piece: absent = auto, "alone", "partner"; `true` from the morning's
  two-choice menu reads as "partner"). For a piece with a partner's part (`partnerCan`, both hands) Follow runs two
  followers on every frame, notes and flip (`aloneF`, `partnerF`; `follower` is the one in charge, the other turns no
  pages); the every-part lesson is made in `partnerworker.js` (14 s for the Henle in Node) when the piece opens and is
  idle (`warmPartner`), and joins a Follow already running when ready. Automatic: the partner's follower takes over
  once `engine/partnerwatch.js` hears a partner (its follower tracking well, notes vouching, in bars where the
  pianist's part rests and another plays, on or beside the page showing: 5 s within 30 s over 3 bars) and keeps it
  until Stop; Alone / With a partner, also while following, put that one in charge at once. The practice report follows
  the pianist's own follower; nothing is learned once a partner's follower led (`sessionPartner`). Tester sessions log
  `partner` events. **Measured** (lab `duo/`, owner sessions and memos, answer keys): playing along with the pianist's
  own part is no clue (at the same place the solo alone fit better even while the teacher played: the orchestra's
  harmonies are the solo's), only the partner's own passages; by sound alone the pianist's theme at bars 12-19 was
  taken for the oboe's 4-11 (false alarms 20 s into two solo memos, -2 and -6 points), so the notes must vouch: then
  the lesson (session 4) heard at 1 min, right bar / page 71.1/76.3 -> 76.6/84.0 (With a partner from the start
  81.2/91.1); sessions 1-2, the Schumann memos (with and without flips) and the EOA memos never switch (identical to
  Alone); by sound Automatic never switches. Tried: "partner only where you rest" as one reference (lesson 78.2/87.7,
  but solo memos -2: not shipped). Costs a second follower's work on such pieces (about double following's share).
  Tests: `tests/partnerwatch-unit.js` (16), `tests/partner.cjs` (19), `tests/partner-auto.cjs` (7: a duet heard, the
  solo part alone not; `pt-test-partner-sound` lets the watch hear by sound under webdriver). sw.js cache v44.
  **Marking while following** (owner, same day: "when the user is using the mark feature while following is on, the
  page doesn't jump to random places"): while Mark is on during Follow the app turns no page by itself (`pagesHeld`:
  turns and jumps from the follower held and logged as tape `held` events, rest turns, half-page peeks, loop pages);
  the pedal still turns; Done tells every follower the pianist is on the page showing (`pianistTurned`), flashes
  "Following from page N" (tape `markdone`). `tests/mark-hold.cjs` (7).
- **Stay on your copy, playing with a partner, talking (2026-12-19, from the owner's lesson sessions 3-4; web app live,
  iPad not uploaded; version numbers set at upload):** the owner: "Go ahead with all three things." **Stay on your copy**
  (follower): every move from the sound (lookups, the belief, the periodic check) to another page goes to the copy of
  that bar on the page showing once that page has been tracked well 5 s (`copyStay` 5, `soundMove`, why "...-copy");
  when a wrong move just took the follower off the page it was sure of, that page counts for 30 s (`copyMemory` 30,
  `lastSure`, `copyHome(wait, target)`), only for moves that themselves leave the page showing (a move that stays there
  confirms the place: a first version took a correct notes jump back of 27 bars back to the page left, Schumann memo
  part 2), forgotten when the pianist turns the page or holds a bar; the notes' copy rule (`notePageCopy`) uses the same
  home. Twin passages link across bars the reading got differently (`notes.copyBridge` 6: bars copied at the same
  distance on both sides within 6 bars, at least `copyBridgeMin` 4): the Henle's recapitulation (bars 4-40 = 259-295)
  linked only in pieces before (bars 15-25, 32-39), all of it now with both pianos. Measured: the lesson (session 4,
  both pianos) right bar 76.6 -> 80.3%, right page 82.5 -> 89.8%; public practice at three tempo seeds by notes page
  94.49/94.52/94.65 -> 94.80/94.98/95.02 (right 81.10/80.85/80.94 -> 81.80/81.52/81.49), by sound page
  96.19/95.79/95.68 -> 96.42/96.13/96.03; run-throughs page by notes 93.10 -> 93.88, by sound 93.17 -> 94.22 (no piece
  worse); owner memos a tie (Schumann by notes -2 of 635: a real jump to the identical recapitulation with page 3
  showing; Encourage One Another +1 to +2 page moments, a tie with either verse counted); synthetic suites identical.
  **Talking** (`notes.minSound` 0.2, `soundWindow` 2.5 s, follower `soundRing` counts sounding frames that aren't
  speech): no note move while less than a fifth of the last 2.5 s sounded like music; the lesson's three note moves
  during talking had 0-6% (Transkun heard notes in near silence); public identical, owner Schumann identical, Encourage
  One Another +1 moment. **Playing with a partner** (Practice menu: Playing Alone / With a partner, `#partnerRow`,
  `partnerOf` (other parts hold >= 100 notes and >= 10%), localStorage `pt-partner` per piece, `partnerLesson`: every
  part, the section's bars and order; Help line): Follow listens for every part; nothing is learned from such sessions
  (takes, tempo, corrected notes, the automatic note check); not with one hand. The lesson replayed: solo only 71.4/76.6
  (right/page), both pianos 76.6/82.5. One-hand and partner references now use the section's repaired bars
  (`scoreOf` through `scoreAsFollowed`: one-hand lessons and Hear the music had ignored `repairBars`); the hand cache is
  keyed by section. **Highlight**: the box glides only to the next bar on the same page, jumps otherwise (`markGlide`);
  tester pictures read the box with the glide off (session 4's page-19 box was a picture taken mid-glide; the boxes were
  right). Tests: `tests/copystay-unit.js` (22), `tests/partner.cjs` (13, accessibility of the menu with AXE), snear-unit
  and nearcopy-unit updated for the new defaults. sw.js cache v43.
- **Tester sessions saved as you play, sent in the background (2026-12-18; tester builds only, not a release):** the
  owner's 30-minute session never reached the iPad's send queue (a 6-minute one did). A session was built and saved
  only at Stop: the whole WAV joined in memory (about 58 MB for 30 minutes) and kept as one ~90 MB IndexedDB record,
  with every failure swallowed (console only), and nothing saved if the app was closed or stopped while following.
  Design `docs/superpowers/specs/2026-12-18-background-sending-design.md`. **Saved as you play**: `SessionTape.flush`
  (at the start, then every `TEST_SETTINGS.flushEvery` 60 s of playing, app `saveTape`): new sound as a new part
  (`sound.wav.001` begins with a WAV header with open sizes; `tools/tester_fetch.mjs` fills them in after joining),
  new pictures, session.json again (`finished` false until Stop); `package(recorder)` at Stop gives the rest and the
  whole manifest. Recorder keeps whole seconds (`blocks`, `slice()`, `chunks` getter). **tester.js**: one record per
  file (`tester|<id>|<name>`), `tester|<id>` sizes/manifest, `tester|open`; `recover()` at start finishes sessions left
  open and sends them (toast); keep errors shown in Settings → Testing (`keepError`, e.g. out of room); status says
  how much playing was kept/sent. **Test box**: 250 MB a session (400 MB since the same day's sound fix); `POST …/done?wait=1` keeps the manifest waiting (202,
  `pending.json`) until the last file arrives (any order). **Background sending**: local Capacitor plugin
  `native/plugins/tester-upload` (`TesterUpload`: status/add/submit/setKey; background URLSession
  `<app id>.tester-upload`; files in Application Support/TesterUpload; retries a minute later, waits on 400/403/413;
  every call refused unless the app ID ends in `.dev`); tester.js hands finished sessions over when `status()` says
  enabled and drops them locally. Never compiled here (no Xcode): the owner's next Run is the test. **Move causes**:
  follower `moveTo(j, why)` / `lastMove`; sessions log each jump as a `move` event (lookup…, belief…, check…, notes…,
  here; bars and pages from/to). Tests: testsession-unit (flushes join to the same WAV), testbox-server (manifest
  first, files in any order), tester.cjs (29: a session whose browser is killed mid-play recovered and sent; background
  hand-over with a stand-in plugin), native-sim, long-text. sw.js cache v39. **Following switches from session 1, off
  until measured:** `notes.nearOrder`/`nearPairs` (a passage returning with its bars in another order or read a little
  differently counts as a copy: K bars near-equal within R bars of each), `notes.quiet` (no note move after that many
  seconds of silence), `notes.reanchor` (a strong note start two or more pages from the start page moves
  that page's hold); session 1's replay: page changes in the first restart 8 → 4 with all three. `tests/s1-unit.js`.
  **Shipped 2026-12-18: `nearOrder` 3 and `reanchor` on** (Listen for notes; `quiet` stays off: identical everywhere,
  never acts). `copyFrameOnPage` tries the bar's own copies first, then copies a bar either side, then the passage rule
  (tiers; without them a copy could land up to 3 bars off inside an exact repeat, snear-unit). The passage rule also links
  bars a few apart inside one repeated passage, so a note move there is left to the tracker (notepage-unit checks it); a
  stricter rule (the bar itself returning near the other place) was identical to off on the public set and the owner's
  memos. Public by notes pooled over three seeds: practice right 80.51 → 80.96%, page 94.04 → 94.55% (every seed better);
  run-throughs right 84.50 → 85.09, page 92.52 → 93.03 (6 better, none worse); by sound identical; owner memos a tie;
  synthetic suites unchanged; session 1 replay page changes 27 → 19. sw.js cache v40. **Sound past 30 minutes (2026-12-18, session 2):** the owner's 45-minute session arrived whole
  (timeline and events to 45:23) but its sound stopped at 30:00: the Recorder's cap (`maxSeconds` 30 min, from 0.3.3,
  when the session's sound lived only in memory). Tester sessions now `recorder.extend(TEST_SETTINGS.maxSound 2 h,
  keepSound 30 min)`: after each save on the iPad `saveTape` calls `recorder.release(tape.heard)` and whole seconds
  older than the last 30 minutes leave memory (`keptStart`, `keptStartTime`, `keptDuration`; `slice` counts from the
  very start; Listen back, Check my notes and takes get the last 30 minutes); a `sound-full` event marks the cap. The App
  Store app is unchanged (no tape: no extend). Test box 400 MB a session (2 h of sound is 230 MB plus pictures).
  `pageTurner.recording()`; recorder-unit (+9), tester.cjs 4c (35 checks). sw.js cache v41. Lab note: background runs stop
  when this container is reclaimed a few minutes after a turn ends (two restarts on 2026-12-18): stay in the turn (sleep
  loops) while lab jobs run; and the lab engine copy must carry the NOTEMPO/TSCALE switches (engq lacked NOTEMPO, which
  made a run look 5 points worse).
  **Note-listening pace (2026-12-18, from session 2; a fix for the next release, 1.1.0.1):** session 2 listened for notes
  once every 10 s for the whole 45 minutes (session 1: about once a second). NotePace compared every listen with the
  first one: once listens ran 1.5x slower than that (0.45 s in session 2: the iPad warming up, or a quick first listen),
  the waits grew to their limit (8x) and came back only if listens got faster than 1.35x the first one. Now (`engine/notepace.js` `ran`): the first listen over the pianist's sound sets
  the usual time; only a listen 1.5x slower than the running average backs off, and every other listen goes back toward
  the usual pace (listens under `quick` 0.1 s never back off); a device steadily slower is paced by `share` (0.45 s listens: one every 1.3 s). `recover` removed.
  Tester sessions log every listen (`listen` events: rec, took, wait, mode, slow, notes, behind = page stutters since
  the last listen; NoteListener `onRun`); `pageTurner.tapeEvents()`. Tests: notepace-unit (the old rule gives 10.3 s on
  the new checks), notelisten-unit (+3), notes-follow.cjs (a tester session logs listens). sw.js cache v42.
- **ScoreAtlasDev (2026-12-17; not a release):** the owner asked for a second app on the iPad for test builds, next
  to the App Store app: "What I build with Xcode's Run button becomes ScoreAtlasDev. The App Store version stays exactly
  as it is when I archive and upload. Nothing about the dev version should ever end up in an App Store upload." Run
  builds (Debug): app ID `com.atlas619.scoreatlas.app.dev`, name ScoreAtlasDev, icon `AppIconDev` (the logo with a teal
  DEV band, `tools/make_icons.cjs --dev`), Settings → Testing. **Repo side:** Info.plist `CFBundleDisplayName`
  "ScoreAtlas$(SA_NAME_SUFFIX)", `native/ios/debug.xcconfig` (read only by Debug) `SA_NAME_SUFFIX = Dev`;
  `SceneDelegate.swift` turns Testing on only under `#if DEBUG` and when the app ID ends in `.dev`. **Owner side**
  (`native/README.md` "ScoreAtlasDev"): Debug's Product Bundle Identifier and Primary App Icon Set Name, set in their
  Xcode, live only in their Mac's `project.pbxproj` (never changed in the repo, so pulls don't conflict; a second
  target or scheme would have needed repo changes to it). The two apps keep separate libraries and settings.
  `tests/devapp-unit.js` (14: Release doesn't read debug.xcconfig, keeps the store ID and icon, is named ScoreAtlas;
  Run is named ScoreAtlasDev; the Dev icon; Testing gated). Not built here (no Xcode): the owner's first Run is the test.
- **1.1.0.1 (typing in boxes, 2026-12-17; web app live, iPad not uploaded; version numbers set at upload):** the owner
  couldn't type into Settings → Testing's password box. The pedal's key handler (app.js `keydown` on window) let keys
  through only for `input[type=text]` and textareas, so every key typed into a `type=password` or `type=search` box was
  taken for a pedal press and dropped (spaces and Enter turned pages): the test password box and **the library's "Find a
  piece" search, which is in the public app (1.0 and 1.1)**. Now any box that takes text (every input except checkbox,
  radio, range, button, submit, reset, file, color; textareas; contenteditable) is typing. Tests: run-tests (the library
  search typed key by key), tester.cjs (the password typed key by key: `fill()` skips key events, which hid it). sw.js
  cache v36. **Password check** (same day; the owner couldn't tell whether the app took the new password): leaving the box,
  and opening Settings with one saved, asks the test box (`Tester.check()`, GET `/v1/test/sessions`; the first password
  of 12+ characters claims the box) and says "Password saved: the test box accepts it.", "The test box doesn't accept
  this password: it was set up with another one." or "must be 12 to 200 characters"; a **Show** button (`#testShow`)
  shows what was typed. tester.cjs checks all three and Show/Hide. sw.js cache v37. **Transkun timings in sessions** (owner asked whether the review gets them): the note listener's
  status (`context.notes` in session.json) now always carries `detail` (Transkun: sound/network/notes seconds of the last
  listen and the build type), not only when it stopped; notes-follow.cjs checks it. sw.js cache v38. Note: `tests/output/perf` (test17's fake-microphone recordings) is lost when the container restarts: copy
  it from a scratch worktree or make it again with `tools/synth_performances.py`.
- **Tester sessions (2026-12-16, after the 1.1 upload; not a release: nothing changes for App Store users):** the
  owner asked that, after they test a build from Xcode, "it automatically sends a recording as well as what the screen
  shows ... so that you can use that as feedback", removed for the public; they chose sound plus pictures (not video).
  Design `docs/superpowers/specs/2026-12-16-tester-sessions-design.md`, plan `docs/superpowers/plans/2026-12-16-tester-sessions.md`.
  **Only tester builds:** `SceneDelegate.swift` calls `window.scoreAtlasTester(true)` after `ready` under `#if DEBUG`
  and only with an app ID ending in `.dev` (ScoreAtlasDev, see below; Archive for the App Store is Release,
  `SWIFT_ACTIVE_COMPILATION_CONDITIONS` empty); the website never
  calls it. Then Settings shows **Testing** (`#testGroup`: `#setTestSend` "Send my sessions to Claude", on by default
  (`settings.testSend`), `#testKey` the test password (localStorage `pt-test-key`), `#testSendNow`, `#testStatus`).
  **What is sent** (`engine/testsession.js` `SessionTape`): every Follow of 20 s or more: the recorder's sound (16 kHz
  WAV, parts of 8 MB), `session.json` (context: piece, pages, start page, version, device, settings, hands, view, the
  sheet music's facts and play order, notes listener state; a timeline every 0.1 s of the audio clock sampled at each
  heard frame: page, second page, highlighted bar, status, unsure, position, played bar; events: turns and how, I'm
  here, stop), JPEG pictures of the stand (pages, markings, the highlight; at the start and 0.7 s after every turn, at
  most 200), the sheet music file it followed. **Sending** (`tester.js` `Tester`): kept in IndexedDB (`tester|queue`,
  `tester|<id>`, at most 5 waiting, not in backups), sent one file at a time only while idle, resumed after a dropped
  connection, after Stop, at start, when back online and every 5 min. **Test box** on the reader (`server/testbox.mjs`,
  `/v1/test/sessions`, see server/README.md): the first password claims it (only a SHA-256 kept), 12 MB a file, 100 MB
  a session, 2 GB, 14 days, in the data volume. **Claude's side** (`tools/tester_fetch.mjs list | get | drive |
  delete`): the password reaches Claude as this environment's network secret for api.atlas619.com (sent as
  Authorization: Bearer, which the box also takes; asked with request_credential; never in chat or the repository). **Storage (owner: free the
  cloud space, move to Drive or delete, Claude's choice):** after looking at a session, copy it to Drive "ScoreAtlas/
  Recordings/Tester sessions/<id>" (folder id 1qHBU0MeBi7SktqIBndsQQCDaYDxkV62B; sound as FLAC in parts under 7.3 MB, the rest as is) and delete it from the server
  at once. **Nightly review** (owner, 2026-12-16: "check once a day at 11 PM after I go to sleep so that you can run
  overnight"; design `docs/superpowers/specs/2026-12-16-tester-review-design.md`): the scheduled task "ScoreAtlas tester
  review" (23:00 Pacific, a fresh session, push notification) lists the box, reviews each session (where the owner
  really was, from a transcription aligned to the sheet music; wrong pages, turns, getting lost, highlights, boxes),
  reports with a game plan and a to-do list (also `report.md` in the session's Drive folder), saves to Drive, deletes
  from the server; never fixes anything without the owner's yes. Tests: `tests/testsession-unit.js`, `tests/testbox-server.mjs`, `tests/tester.cjs` (Warm-ups through the fake
  microphone and a local reader: no Testing group or sending without the flag; a session arrives whole; offline kept and
  sent after a reload; a wrong password waits with a message, sent once fixed), native-sim (hidden unless turned on),
  a11y and long-text include the Testing group. sw.js cache v35.
- **App Store 1.1 (iPad 1.1 build 37, 2026-12-15; uploaded by the owner, live on the App Store 2026-12-17):** everything since 1.0 (the development
  versions 1.1 to 1.2.7 below) plus the owner's four additions. **Version**: Info.plist 1.1 / 37, Settings → About
  "version 1.1 (build 37)"; store listing, README, release checklist and site say 1.1. **Listen for notes on by default**
  (still Beta): `settings.notes` true unless the pianist flipped the switch (`notesSet`, set by the Settings switch: a
  stored `notes: false` from before 1.1 meant only the old default); under webdriver tests keep the old default unless
  localStorage `pt-test-notes-default` = "1". A device too slow at a Follow's first listen is remembered per
  recognizer for 14 days (`pt-notes-slow`, `notesSlowFor`/`rememberNotesSlow`): with notes on by default, a computer
  without a fast graphics chip would otherwise hold up the page 3–5 s measuring it at every Follow (headless Chromium
  here: one Basic Pitch listen 5 s, a 3.3 s long task); Transkun remembered slow → Basic Pitch first; turning the
  Settings switch on again clears it (notes-follow.cjs checks it). **What's New page** (brings back the What's New removed in 0.5.4.2, at the
  owner's request): `#whatsNew` dialog (ink header with brass glow and faint staff lines, scrolling body with Following /
  Reading your music / Also, a switch for reading again, "Start playing"), the same text as the store's What's New;
  shown once (`pt-whatsnew` = "1.1", `WHATS_NEW`) 0.4 s after start for anyone who used the app before (any of
  pt-welcomed, pt-sample-added, pt-settings, pt-device, pt-reading present); a brand-new user gets the welcome tour
  only and What's New is marked seen (everything is new to them; two dialogs in a row would be one too many); again
  from Settings → About (`#wnAgain`) and Help (`#helpNew`); Escape or Start playing closes it. **Pieces read again with
  today's reader** (`engine/reread.js`, app block "Pieces read again"): pieces whose sheet music the reader made
  (`readByApp`) with an older reader (`readerVersion` below the live `/v1/health` version; sections made before 1.1
  have none) are sent again in the background, one at a time (`reader.start(..., again)`), only when online, idle, no
  other reading running, the server idle (`health()` queued/reading 0), at most `REREAD.perDay` 4 pieces and
  `pagesPerDay` 80 pages a day (the server allows 10 readings and 200 pages; 429 waits for the next day), never pieces
  with taught sections, MusicXML added by the pianist, over 60 pages, or before What's New has been seen; each piece at
  most `tries` 2 times (`retryAfter` 20 h). A piece read from a cleaner copy is read again from it: since 1.1 the
  cleaner copy is kept (`<key>|clean`) and sections record `source` ("own"/"cleaner") and `readerVersion`; pieces read
  from a cleaner copy before 1.1 (page starts, no `source`) are left alone ("cleaner" in `pt-reread`, named in Settings → Reading your music).
  The new reading (`<key>|reread`) replaces the old only if not clearly worse (`clearlyWorse`: fewer pages, under 97%
  of the bars or 85% of the notes: "kept"); applied when the piece is open and idle (`applyReread`): page starts, parts
  (mapped by name; a note when the old choice couldn't be kept), markings and corrections kept; learned tempo and
  takes kept when the bars still match (`sameBars` on the play order), else reset with a note; a toast says what
  happened; Settings → Reading your music has the switch (`settings.reread`, also on the What's New page) and a status
  line. Privacy pages, support FAQ, store privacy notes and reviewer notes say so. **No permission tap** (Claude's
  decision): the same PDFs, for the same purpose the pianist already asked for, deleted the same way; the What's New
  page says so with the switch before anything is sent (re-reading waits until it has been seen); the App Store privacy
  answers (User Content, App Functionality, not linked) don't change. **Updating keeps everything**: IndexedDB is still
  version 1 with the same two stores; nothing clears it (only Cache Storage, the offline file copies, on a new sw.js
  cache name). `tests/update-reread.cjs` (40: a 1.0 library (git 2ff6fc9) with readings, markings, setlists, takes,
  tempo, settings, opened by 1.1: everything kept, What's New, a failed and a worse reading keep the old sheet music,
  offline nothing is sent, re-read and replaced after a reload, bars changed → learning reset with a note, the sample
  never sent, a cleaner-copy piece named in Settings, the switch, a brand-new user), `tests/reread-unit.js` (40). long-text and a11y cover What's New (long-text
  now clips text to scrolling boxes). sw.js cache v34 (`engine/reread.js` in the list; v33 was the first 1.1 build, v34 came with the vouch change below). **The copy on the page showing,
  by notes** (`FOLLOW_SETTINGS.notes.pageCopy` 5, follower `notePageCopy`, the notes' version of 1.2.7's rule): a note
  move to another page goes to the copy of that bar (written, or near by notes) on the page showing instead, once the
  follower has tracked well on that page for 5 s (`pageGood`). By notes the bar was right more often than by sound but
  the page less often (public practice: a wrong bar on another page 5.4% of moments against 2.7% by sound; traced, the
  note moves to another page made while the follower was right were all wrong). Public by notes, pooled over three
  tempo seeds: practice right 80.04 -> 80.45%, page 93.50 -> 94.04% (7 pieces better at every seed, none worse);
  run-throughs right 83.86 -> 84.24%, page 92.18 -> 92.64% (6 better, none worse). The owner's memos by notes at three
  seeds a tie (all memos and seeds: pages even, right bar -1 of 3207 moments; Schumann loses one moment at every seed, a
  jump back from page 7 to bar 70 without turning back, which the rule held on bar 97, a near copy on page 7; Encourage
  One Another +1, 0, +2). Parity: the repo engine gives the lab's results byte for byte. `tests/notepage-unit.js`.
  **The notes vouch at 0.3** (`notes.vouch` 0.5 -> 0.3, decided 01:00 UTC Dec 16 after the first 1.1 release check):
  a look that puts a third of the note belief near the follower's place (not half) keeps a poor sound match from making
  it unsure. Public practice by notes right 80.42 -> 80.48 / 80.62 -> 80.69 / 80.31 -> 80.36 at the three seeds, pages
  identical, fewer unsure moments; run-throughs right 84.24 -> 84.29, page 92.64 -> 92.61 (one piece, Liszt S145/1,
  -1.2); the owner's Schumann +4 moments of 635 (no flips) and +3, +1 (and +1 page), 0 with flips at the three seeds,
  Encourage One Another identical everywhere. Following by sound untouched; `follow-rules-unit` checks the default.
  **Measured, not shipped:** `notes.pageHold` (no note move to another page once the page showing was tracked well 8 s;
  in the code, off): Schumann by notes -0.78 right, -0.93 page; a brake on note page jumps (after 3 in 30 s the sound
  leads): six pilot pieces right 54.00 -> 53.81, page 78.19 -> 77.38; `pageCopy` 8 instead of 5: never better at any of
  the three seeds (0 pieces up, 2 down each), Encourage One Another one moment worse; `notes.anchorMass` 0.9 instead of
  0.8 (a note move two or more pages from the page turned to needs more belief): public practice by notes, page
  +0.30/+0.11/+0.16 at the three seeds (9 pieces up, 1 down, mostly Beethoven 31-1, the Arabeske and the Polonaise 53),
  bars a tie, run-throughs identical, but the owner's Schumann with simulated flips a little worse at two seeds (pooled
  -3 bar moments and -2 page moments of 1905; Encourage One Another +3 page moments): kept at 0.8 (test kept in the
  lab); `notes.over` 4 instead of 3 (public identical at two seeds, the third Scriabin 5 a few points worse; owner
  Schumann +, EOA -, with flips EOA a moment worse: almost never decides); `notes.fitCost` 0.4 (a stricter fit: public
  pages a little better, owner Schumann 6 bar and 3 page moments worse) and 0.6 (owner Schumann a moment or two worse,
  EOA identical). Following by sound untouched.
  **Screenshots** (release check): made again from 1.1, they differ from the uploaded ones only by the faint page-dot
  row under the music (1.1.1's scroll bar) and tiny wiggles in the tempo graph: still accurate, no need to replace.
  **Release check (every test on the final 1.1 code, lab paused; run twice: on the first 1.1 build and again, with the
  same results, after the vouch change, 2026-12-16 01:39 UTC):** 22 units; engine 24/24, practice 43/45 31/32 1 stray
  (the 1.2.7 baseline), sections 14/14 10/10 0, score 34/34, rondo 42/42 0 stray 98%, learn 12/12, hindsight 10/10,
  notecheck 0 of 331 flagged, autocorrect, HEARD score/rondo/hindsight unchanged, layout-eval (with its page images: 9
  pages, 9 bar-number checks), reader-server, and all 23 browser tests (teach-follow first try; long-text, a11y);
  speed at 6x CPU: by sound busy 3%, longest task 0.1 s; with Listen for notes on (`NOTES=1`), a browser without a
  graphics chip pauses once (about 3 s, the first Follow's listen) and then follows by sound.
- **1.2.7 (the copy on the page showing kept; the App Store release; iPad 1.2.7 build 36, 2026-12-15):** the last
  follower change before the owner's finish line, then the release check. By sound, when a passage is written in more
  than one place (exact copies, or near copies by their written notes, `notes.nearCopy` 0.7): the belief's move at a
  start or restart keeps the copy on the page showing (`beliefStartCopy`, lab BCOPY), near copies count as the same
  place for that move (`beliefNear` "start", SNEAR), and while searching, the copy on the page showing is taken first
  once the follower has tracked well on that page for 5 s (`beliefNearFirst` 5; `pageGood`/`pageGoodPage` counted in
  `track()`; lab SNFIRST: without the 5 s a copy on a page not yet played was taken, Chopin op. 10/5). Judged by the
  noise rule (three tempo seeds a side, pooled): public practice by sound right 74.65 → 74.88, page 94.55 → 95.18
  (every seed better, 9 pieces up, none down); run-throughs right 77.79 → 77.87, page 90.21 → 90.77 (8 up, 1 down);
  with Listen for notes ties (run 79.73/79.67, practice 78.04/78.09); owner memos ties (the repo port gives the lab
  engine's results byte for byte); synthetic suites unchanged (engine 24/24, practice 43/45 31/32 1 stray against the
  container's 42/45 30/32 1, sections 14/14 10/10 0, score/rondo/HEARD pass). `tests/snear-unit.js` (15). **Release
  check (owner's finish line):** one version for everything since 1.0 (Info.plist 1.2.7 / build 36, Settings → About the same, `project.pbxproj` untouched); `native/ios/App/App/public` rebuilt from the web app; sw.js cache v32 (its list complete); every test run with the lab paused: all units, engine 24/24, practice 43/45 31/32 1 stray, sections 14/14 10/10 0, score-eval, rondo 42/42 0 stray 98%, learn/hindsight, layout-eval, notecheck (0 of 331 correct notes flagged), autocorrect, HEARD suites, reader-server, and the browser tests (run-tests, native-sim, notes-follow, learn-takes, im-here, score-follow, meters, endings, open-race, tempo-learn, tempo-tries, phasec, test16, test17, pager, extras, loop-turn, barnumbers-app, reader-app, long-text, a11y) all pass; teach-follow failed 1 of 2 runs on 1.2.6.3 too (a stray page change in its practice part: browser timing, not this release) and passed 2 of 2 on 1.2.7; speed at 6x CPU: listening keeps up, following busy 3.4%, longest task 199 ms. Store listing: description 3973/4000 ("you need it, a little"), What's New for everything since 1.0 (1699/4000), privacy answers unchanged (nothing new leaves the iPad: notes are recognized on it). Screenshots: still accurate (made again from 1.2.7: the same apart from the faint page dots under the music, 1.1.1's scroll bar; no need to replace them). Site, privacy, support, open-source (15 Audiveris patches, Reader 13), README, release checklist and Help/tour/Settings text updated to 1.2.7; live reader healthy at version 13.

- **1.2.6.3 (no note jumps to another page in a run-through, iPad 1.2.6 build 35, 2026-12-15; not uploaded):** with
  Listen for notes, public performances (run-throughs, 38 readings) followed by notes kept the right page less often
  than by sound (89.2 vs 89.5%) although more bars were right (78.7 vs 77.4). Traces (lab follow.why3.mjs with move
  causes): the pages lost were note moves (`noteStep` moveTo) to another page, mostly back to an earlier page a second
  or two after a correct turn, made while the sound tracked the right place well (recent cost 0.3-0.5 of typical) and
  the sound belief held 0.76-0.99 where the follower was and almost nothing at the target: the reading was a little
  wrong right where the pianist played, so a look-alike passage elsewhere fit the notes better. **`notes.holdInRun`
  true**: in a run-through (`inRunThrough`: 30 s of steady following) while `trackingWell()`, a note move to another
  page is not made (same-page catch-ups still are). Public scans by notes: run-throughs right 78.7 -> 79.7%, page 89.2
  -> 89.8% (9 better, none worse; Schubert Moment musical 1 page 85.1 -> 99.6); practice a tie (right 77.9 -> 78.0,
  page 92.5 -> 92.4; the one piece lower, Scriabin 5, learned a 1% different tempo in its first session); the owner's
  memos a tie (Schumann 84.4 -> 84.3, Encourage One Another the same). Holding every note move (same page too) gained a
  little more in run-throughs (80.0 / 90.2) but cost practice (77.7, 4 pieces worse: it held catch-ups while the
  follower lagged a few bars). Following by sound untouched; HEARD suites unchanged. `tests/holdrun-unit.js` (6).
  sw.js cache v31. **Measured, not shipped:** a guard by the sound belief (sbHere 0.5 / sbTo 0.05: run-throughs pages
  89.4, 9 better 7 worse), a stricter sound fit (recent cost ≤ 0.55 of typical: a tie), a search that also matches the
  last seconds at half speed (a Grave played far slower than its reference: the Pathétique by sound worse, 85.0 -> 81.2).
- **1.2.6.2 (files opened while another is opening, iPad 1.2.6 build 34, 2026-12-14; not uploaded):** found by a full
  browser sweep before the upload (phasec's "library pieces have a picture of page 1" failed 1 run in 3). `openPdf`
  returned true even when another file finished opening while it loaded, and its callers then used `state.key`, which
  by then was the other file's: after two quick adds the first PDF was kept under the second's entry (the old app kept
  only scan-test of aba_dc + scan-test, every run of `tests/open-race.cjs`), a library piece opened during an add could
  get the added file's bytes, and pictures went missing (the document was closed mid-drawing). Now `openPdf` returns
  whether its file is still the open one (`state.key === key`); `addFiles` runs one batch at a time (`addChain`), so both
  quick adds are kept; `rememberPiece` draws the picture at once from its own document (`thumbnailOf(pdf)`);
  `openFromLibrary` draws a missing picture; a setlist only ends when its piece really failed to open (not when the
  pedal's next piece overtook it); the startup restore leaves a file the pianist opened meanwhile alone (it could put
  the sample over it). `tests/open-race.cjs` (11, fails on the old app), phasec checks each card's own picture;
  tempo-learn waits until the device holds the remade sheet music before closing the browser (closed at once, the save,
  which the app doesn't wait for, was lost 1 run in 9). Following untouched. sw.js cache v30.
- **1.2.6.1 (near copies at 70%, iPad 1.2.6 build 33, 2026-12-14; not uploaded):** following by notes still hopped
  between returns of a theme on the public Schumann Arabeske (34% right by notes, 57% by sound): its rondo returns share
  0.86-1.0 of their pitches in the true score but only 0.3-0.72 as read, below 1.2.6's 0.8. **`notes.nearCopy` 0.8 ->
  0.7.** Copy links over all 38 public readings (lab `copylinks2.mjs`, bars mapped to the true score): true links found
  799 -> 934 of 1611, false ones 4 -> 26 (mostly passages the reading itself made identical, e.g. a missed octave sign:
  harmless, the reading can't tell them apart). Public scans by notes with tempo tries (38 readings, practice): right
  77.6 -> 77.9%, page 91.9 -> 92.5%, 5 better, 2 worse, no piece loses pages (Beethoven 8-1 page 91.8 -> 98.9: its
  recapitulation reorders the exposition's bars; Arabeske 67.9 -> 72.9, right 34.1 -> 38.6); 0.6: page 92.5 too but 4
  pieces worse. Owner's memos by notes: identical at 0.7 (0.6: a tie). Following by sound untouched. Tests:
  nearcopy-unit (12: a bar with 3 of 12 notes missed now counts). sw.js cache v29. **Measured today, not shipped:**
  restart memory (the spot a restart began at favored after later pauses: owner a tie, public right 79.5 -> 79.2).
- **1.2.6 (near copies by notes, notes vouch sooner, iPad 1.2.6 build 32, 2026-12-14; not uploaded):** with Listen for
  notes, a note move to another place was left to the tracker and the page (a copy) only when the reading's bars were
  exact copies (`sameAs`); a reading often gets a passage's return slightly differently (a triplet read as plain eighths,
  a dropped chord note: one public scan kept 38 of the true score's 92 copy links), so the note belief hopped between
  returns of the same music, often to another page. **`FOLLOW_SETTINGS.notes.nearCopy` 0.8** (follower `nearCopy(a, b)`,
  cached per lesson from `L.written`, each bar's first pass): bars more than 2 apart whose written pitches share at least
  0.8 (multiset Jaccard), and so do the bars before them (or a bar beside such a pair), count as copies too. Copy links
  over 19 public readings (438 true): exact 189 (12 false), near 296 (33 false). Public scans by notes with tempo tries
  (38 readings, practice): right 76.1 -> 77.4%, page 90.9 -> 91.7%, 7 better, 1 worse (Schubert Moment musical 1 46 ->
  71, page 77 -> 93; Chopin op. 10/1 87 -> 95); owner memos by notes (fair keys, pooled): Schumann 83.6 -> 83.8,
  Encourage One Another 83.6 -> 82.7, all of it in "other verse" moments: its verses and choruses have the same piano part
  (reading bars 9-23 = 47-61, 33-46 = 71-84), so "either verse" (`owner/tools/verse.mjs` in the lab) 87.6 -> 88.0.
  **`notes.vouchAfter` 2.5 -> 2**: the notes vouch for the place from 2 s after a restart (moments 2-4 s after one where
  the follower was unsure were mostly right on the Schumann: 13 right, 4 wrong); public right 76.1 -> 76.3, page 90.9 ->
  91.1 (4 better, none worse); Schumann 83.6 -> 84.3, EOA unchanged. Both: Schumann 84.4, EOA either verse 88.0.
  Following by sound is untouched (both are in the notes path only); HEARD=1 suites unchanged (score-eval 34,
  rondo 42/42 0 stray, hindsight 10/10). `tests/nearcopy-unit.js` (10). sw.js cache v28. **Not shipped** (measured
  today): guards on note moves to another page (two looks, the sound agreeing, a reading-quality gate, a move back
  needing two looks: each helps the public scans a little but costs the owner's EOA, where those moves are mostly right),
  a near copy picked on the page showing, an 8va patch (one piece).
- **1.2.5.2 (ending brackets, iPad 1.2.5 build 31, 2026-12-14; not uploaded):** 1.2.3.1 ignored a group of ending
  brackets only when none of its bars had a repeat sign, so a stray bracket touching a real repeat sign still skipped
  bars (Schumann's Arabeske read with "2." and "1." brackets over the bars around its :|; Count on Me's reading with two
  "1." brackets in a row around its :|). `playOrder` (score.js) now keeps a bracket only as part of a real pattern: a
  first ending that ends at a repeat sign (or a D.C./D.S.) followed in the very next bar by a bracket with a higher
  number (more may follow), or a lone first ending at a repeat sign that no other bracket touches; every other bracket
  is ignored and its bars are played. Play orders: of 37 public readings (several reader versions) only the Arabeske
  changes (edits against the true order 39 -> 15 and 25 -> 4; run-through followed 47.5 -> 53.5% right, page 62.0 ->
  66.1%; practice 57.4 -> 56.9, a tie); Count on Me (printed: first ending bar 52 with :|, second bar 53) Reader 11
  reading 1-51,1-46,53-66 -> 1-51,1-66 (5 played bars skipped before, 1 bar off now), Reader 13 + patch 16 146 -> 152
  bars; an OLiMPiC page 4 -> 60 bars (true 90); the owner's Henle, Peters and Encourage One Another readings and every
  test reading (Warm-ups, A A B A, rondo, D.C., fixtures) unchanged, so the synthetic suites are the same by
  construction (score-eval 34/34, rondo 42/42, score-follow 26/26, meters 5/5, run-tests 33/33, endings 6/6). Pieces
  added before: `PLAY_ORDER` 3 (app.js `reorder` makes the sheet music again once when the order changes). Tests:
  score-unit (2 checks, both fail with the old rule), endings.cjs. sw.js cache v27. **Reader 14 candidate not shipped
  (patch 16, doubted sharps/flats/naturals accepted when they look like the page's sure ones and sit by a note head;
  scratchpad `patches-next/16-accidental-likeness.patch`):** owner Schumann better (fair key by sound 72.6 -> 73.7, by
  notes 83.6 -> 84.1; EOA's reading unchanged) but the fair public set a tie (right 70.32 -> 69.95, 8 pieces up, 7
  down; where following moved most the notes were the same, i.e. noise): the owner's rule needs a gain on the big set.
- **1.2.5.1 (agreeing tempo tries, iPad 1.2.5 build 30, 2026-12-14; not uploaded):** the owner's two long Schumann memos
  (Part 1, Part 2: practice with many restarts) still taught no tempo with 1.2.5: no tried tempo covered `minShare`
  0.25 of the session. Now (`TEMPO_TRIES.agree` { minWindows 5, tol 0.15 }, engine/tempo.js `agreeingPace`), when no try
  passes that guard, the measures taken without it (the session's own at the written tempo, passed by app.js
  `learnTempo` through `tryOtherTempos` to tempoworker.js as `own`, and each try's, `open`) count when two or more agree
  within 15%; the agreeing group with the most windows wins (its window-weighted mean; `best.scale` "agree"). Owner
  memos: Part 1 learns 1.56x, Part 2 1.81x; Schumann pooled (each memo at a tempo learned from another) by sound 66.3
  (today) -> 68.8 (1.61) / 69.3 (1.81), by notes 78.0 -> 80.6 / 82.3 (noise runs 68.8-69.1); EOA and the Schumann new
  memo unchanged (a try passes the guard there). Public scans where no try passed (7 lilyscan pieces): right 12.7 -> 14.2,
  page 70.8 -> 73.0 (Beethoven 21-2 52.9 -> 61.5, 17-2 5.3 -> 7.1, 31-1 5.0 -> 3.5); the fair set's one (17-2) a tie
  (54.5 -> 54.2). Synthetic
  suites untouched (the follower is unchanged). Tests: tempo-unit (+7), tempo-tries.js 12 (+3), tempo-tries.cjs (was
  flaky: the 61 s session at 3x sometimes measures a tempo by itself, then nothing is tried; the website version failed
  2 of 2 runs, 1.2.5.1 1 of 2; now `pt-test-notempo` (under webdriver only) makes learnTempo take the tries' path: 3 of
  3 pass). sw.js cache v26.
- **1.2.5 (tempo tries, iPad 1.2.5 build 29, 2026-12-14; not uploaded):** found while checking the owner's memos: in
  the app, **none of the owner's 8 practice memos taught a tempo** (playedPace null on Schumann new/p1/p2 and EOA t1-t5,
  followed at the written tempo): the `minShare` 0.25 guard (added after the 1.2.3 owner tests, which had used tempos
  from the answer keys) blocks practice sessions with pauses and restarts, although the pace they read was right
  (Schumann 1.44-1.54, EOA 2.0-2.36 with the guard off). So 1.2.3's tempo never got learned for the owner's pieces.
  **Shipped: tempo tries** (engine/tempo.js `TEMPO_TRIES` { scales [0.5, 0.7, 1.4, 2, 2.8], ties to the first,
  maxSeconds 600 } and `tryTempos(log, makeSection, makeFollower)`; `tempoworker.js`, a module worker, so the screen's
  thread stays free): when a session teaches no tempo, the sheet music has no learned tempo yet (no history for its
  scoreTag, tempoScale 1), the session had 40 s of music or more and fewer than 3 tries were made for this sheet music
  (`tried` in `<key>|tempo`, saved before the try), the session's last 10 minutes are followed again (PracticeLog frames
  through a new Follower) with the sheet music made at each scale (scoreAsFollowed + page starts / first page); the
  scale whose replay measures most windows wins, the pianist's pace = that replay's pace x its scale, kept as the first
  of the history, and the sheet music is made again at nextScale(1, [pace]) (`remakeAtTempo`, shared with learnTempo).
  Waits for the takes' look back and idle; Follow (or 15 minutes) stops it (`{ stopped }`, tried again after the next
  session). `sessionPage` (page Follow started on); `pageTurner.tempoTries` / `tempoTrying`. Public set (pieces whose
  first session taught no tempo, practice): 7 fair pieces right 34.3 -> 56.3% (Beethoven 8-1 9 -> 79, Chopin Sonata 2/4
  14 -> 68, Liszt S145/2 29 -> 57), 14 lilyscan pieces 23.2 -> 34.2%: 12 better, none worse. Owner memos against the app
  today (scale 1), pooled connected: EOA (each memo at the pick from another memo, 2.27-2.53) by sound 59.2 -> 70.8, by
  notes 74.8 -> 80.1; Schumann (1.61, the new memo's pick; p1's tries find nothing) 66.3 -> 68.8, notes 78.0 -> 80.6.
  Synthetic suites untouched (the follower is unchanged). Tests: `tests/tempo-tries.js` (9: the Warm-ups at 3x, made by
  `node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_3x.wav 100 3`),
  `tests/tempo-tries.cjs` (6: found in the background, remade at 3x, Follow stops it). sw.js cache v25 (tempoworker.js).
- **1.2.4.1 (missed page turn after a jump, iPad 1.2.4 build 28, 2026-12-13; not uploaded):** found while judging
  pages (not only bars) on the owner's memos: a jump (`moveTo`) that landed in a turn's lead window (the beat or so
  before a new page, where `checkTurns` fires early) set `turnIndex` past that turn, so the page never turned: the
  highlight went on to the next page's bars with the old page showing ("bar right, page behind": EOA by sound 1.6% of
  moments, Schumann 1.9–2.2%). Now `moveTo` keeps that turn due but marks it `lateTurn`: it fires when the new page's
  own first bar is reached (not a lead early on a jump's say-so; a first fix that fired it at once followed a wrong
  jump to the next page in EOA t4). Reader 11 memos (fair keys): pages EOA by sound 79.3 → 81.8, by notes 87.6 → 87.8,
  Schumann by sound 83.8 → 85.0, by notes 90.2 → 91.8; bars EOA by sound 73.7 → 74.4, the rest the same or within
  0.3; old readings and simulated page flips the same; public practice (50 pieces, random restarts, the follower
  turning pages itself): page 95.3 → 97.3% (9 pieces better, 1 a point worse), bars 84.4 → 84.5; synthetic suites
  identical. `tests/turn-jump-unit.js`. sw.js cache v24.
- **1.2.4 (restarts from the top, D.S. al Coda, iPad 1.2.4 build 27, 2026-12-13; not uploaded):** from the owner's
  "make following as good as possible" weekend (lab notes NOTES6 in Drive). **Piece start** (`FOLLOW_SETTINGS.
  pieceStartBonus` 0.3, search.js): after a restart (or the first look), a match whose path begins at the piece's first
  bar costs 0.7 as much (path origins tracked by a second pass over the same rows): the owner goes back to the very top
  often (Encourage One Another: most restarts). Owner memos pooled: EOA by sound 71.9 → 74.6, by notes 82.4 → 83.7;
  Schumann a tie (65.2 → 65.3, notes 76.9 = 76.9); with simulated page flips EOA 72.8 → 73.7, Schumann 66.8 → 66.9.
  Public (50 pieces): practice with random restarts a tie (84.41 vs 84.37), practice where 30% of restarts go to the top
  (follow.mjs `--tops`) 83.75 → 84.45, run-throughs 91.66 → 91.76; synthetic suites unchanged. **D.S. al Coda**
  (score.js `playOrder`): a D.S. whose segno wasn't read is no longer taken back to bar 1; "To Coda" goes to the bar
  after the D.S. bar when the coda sign wasn't read; "D.S. al Coda" with its D lost ("' .S. lCod") is recognized. Pieces
  added before are made again once when their order changes (app `PLAY_ORDER` 2, sections carry `endings: 2`).
  **Audiveris patch 13** (`server/audiveris-patches/13-segno-coda.patch`, on the server since Reader 12): no
  segno or coda had ever been exported (`StaffBarlineInter.getRelatedInters` ignored a barline's own relations when it
  has member bars), markers now link to the closest barline, jump texts after a bar's last chord to its closest chord;
  test pieces with D.S. al Coda read 36 bars (back to bar 1) before, the true 24 and 22 now; the test pieces, Warm-ups
  and EOA read the same; Count on Me finds its segno (111 → 146 bars played; its "2nd time To Coda" is under the
  watermark, so the second pass plays on to the D.S.). On the public scans (no D.S. in them) the play order of all 36 readings is unchanged.
  **Tempo words** (score.js `wordTempos`, `SCORE_SETTINGS.tempoWords`, off): Allegro, Andante, Tempo I... set the tempo
  where no metronome mark was read; public run-throughs 91.66 → 92.77 but all from one piece (Pathétique 36.5 → 94.6;
  Scriabin 5 80.6 → 71.6: "Languido", "Meno vivo" far slower than the words say), owner Schumann +0.9: practice
  pending. **Not shipped:** density starting tempo (a tempo guessed from how busy the music is: public first sessions
  +2–3 points, but a synthetic suite case fails: test pieces start at 143 against their performances at 90-ish);
  trackRatio 0.45 (ties); "go back a few bars" prior (the owner's Schumann restarts land > 30 bars away 62% of the
  time). Tests: follow-rules-unit (piece start), score-unit 62 (D.S., tempo words), endings.cjs (play order 2).
  sw.js cache v23.
- **1.2.3.1 (false ending brackets, iPad 1.2.3 build 26, 2026-12-13; not uploaded):** Audiveris can take an 8va line or a
  tuplet bracket for a first/second ending; `playOrder` (score.js) then skipped whole passages (no repeat sign sends
  the player back, so the bars of "ending 1" or "ending 2" were left out of one pass or the other). Now a group of
  endings counts only when one of its bars has a backward repeat, a D.C. or a D.S. (real endings always do); otherwise
  the brackets are ignored and every bar is played. Found on the public scans (Reader 11 readings of 38 LilyPond-made
  pages): 7 of 38 readings change, all toward the true scores (Chopin Ballade 3 played 96 → 241 of 241 bars, Scriabin
  Sonata 5 120 → 457, Etude op. 25/5 69 → 141, Beethoven 22-1 83 → 133, Arabeske 148 → 233); following those 7 in
  practice 21.6 → 37.7% right (Ballade 3 26 → 71, Scriabin 5 12 → 48, Arabeske 41 → 60, Beethoven 22-1 4 → 16).
  Unchanged: every test piece's order (aba_dc, aba_repeat, rondo, Warm-ups, written and read), the owner's EOA and
  Henle readings (so the memos follow exactly as before); the Peters reading 522 → 533 of 533; Count on Me (Reader 11)
  107 → 111: its real 4-bar first ending (bars 57–60) had lost its repeat sign in the reading and was skipped, now
  played. Pieces added before: `reorder` (on open, after refitMeters) makes the sheet music again when the order comes
  out differently (sections carry `endings: 1`); takes are labeled with the old order's bars, so learning starts
  afresh (the tempo learned is kept). Tests: score-unit (4 checks), `tests/endings.cjs`. sw.js cache v22.
- **Reader 13 (the reading server, 2026-12-14; live at 05:18 UTC):** Reader 12 plus patch 14 (clef changes
  inside a line: a glyph past the staff header that the classifier made no clef of is compared with the page's
  line-start clefs, 20x40 pictures, Dice >= 0.65, `SymbolsBuilder.minClefTemplateDice`, 0 turns it off; a small treble or
  bass clef is created) and patch 15 (three crashes that dropped a whole page: a text line outside every staff area, such
  as a bar number in the margin, had no closest staff; a head without stems on one side in BeamLinker; a head beyond the
  part's last measure in MeasuresBuilder's courtesy check). Measured: 18 public scans, clef changes found 26% -> 72%,
  staff-bars in the wrong clef 687 -> 451; following 15 of them in practice 70.5 -> 74.1% (8 better, 3 worse); owner memos
  not worse (Schumann by sound 69.9 -> 70.5, by notes 80.4 -> 80.5; EOA's reading identical). Confirming run on the
  whole fair public set (37 pieces, practice): right bar 67.5 -> 70.0%, right page 91.7 -> 92.7%, 18 better, 6 worse. Reader VERSION 13; the
  open-source page lists both. Pieces read before keep their reading until "Read this PDF again".
- **Reader 12 (the reading server, 2026-12-13):** Reader 11 plus patch 13 (segno, coda and "To Coda" exported; see
  1.2.4). Checked: the public scans' play orders unchanged (36 readings), the Docker image built here and read the two
  D.S. al Coda test pages through the real API (segno, coda, To Coda; 24 and 22 bars played, as written). Reader
  VERSION 12; the open-source page lists the fix. Pieces read before keep their reading until "Read this PDF again".
- **Reader 11 (the reading server, 2026-12-13):** Audiveris 5.9.0 with our patches 01–12 (`server/audiveris-patches/`,
  applied in order by the Dockerfile, each with a one-line reason at its top; switches on by default: 08 strong heads
  0.4, 09 clef clears heads 0.7, 10 chord times rescued, 11 missing opening clefs inferred; 12 a timed-out step no longer
  loses the whole book), `indentations=false`, pages Audiveris can't read at 300 dpi redrawn larger or smaller
  (`pageScale` in clean.mjs: staff lines under 13 px apart drawn at about 20; over 19.5 Mpx drawn smaller), pages that
  break down listed as `skipped` in the job (reader VERSION 11). Measured: public scans followed (32 both read) 55.6 →
  56.4% and 37 of 38 read instead of 32; owner memos pooled by sound Schumann 61.6 → 65.4, EOA 55.8 → 57.8, by notes
  70.6 → 73.2, 72.8 → 74.1. The app needs nothing new (skipped pages are shown once the app reads `skipped`).
- **1.2.3 (your tempo, iPad 1.2.3 build 25, 2026-12-13; not uploaded):** found during the owner's "make following as
  good as possible" weekend (lab notes NOTES6 in Drive). Readings without a tempo mark (both owner pieces; Audiveris
  rarely exports one) were synthesized at 90 quarter notes a minute; the owner plays Encourage One Another about 2.1–2.4x
  and the Schumann about 1.3–1.5x that (answer keys, `tools/tempo.mjs` in the lab), so the follower trailed. **Shipped:
  `engine/tempo.js`**: `playedPace(time, pos, n, frameRate, keep)` measures, after a session, how fast the follower moved
  through the reference where it was sure (samples every 0.5 s, 4 s windows every 2 s, every sample sure, catch-up jumps
  up to 4 s of the reference per 0.5 s counted (the follower creeps at about its own pace and catches up by small jumps:
  without them EOA at 90 read 1.1x, with them 2.0–2.4x), back at most 0.3 s, at least 1 s moved; trimmed mean of the
  middle 60%; at least 5 windows covering `minShare` 0.25 of the session: on the public set a Beethoven sonata followed
  39% right read 0.35x for its real 2.3x from 20% of the session, every reading covering a quarter or more was within
  about 20%); `nextScale(current, history)`: the median of the last 5 sessions (each pace × the scale it was followed
  at), clamped 0.5–3, changed only when 1.25x away. `timeline(score, order, 90, scale)`, `scoreSection` settings
  `tempoScale` (section.tempoScale). App: `learnTempo` after each session (Learn from my playing on, both hands, sheet
  music frames only) keeps `<key>|tempo` { scoreTag, history (last 10) }; when the scale changes, waits for the look
  back (takes) and idle, then `addScore(..., { tempoScale, keepLearned })` (takes and corrected notes kept, `retagTempo`);
  the scale stays in the options for the same file, another file forgets it; one hand made at the same scale; Forget
  what it learned resets it (and remakes at 1); the Piece panel says "At your tempo, learned from your playing (about N
  quarter notes a minute)"; `pageTurner.tempo`. sw.js cache v21. `tools/synth_wav.mjs` takes a tempo scale (4th
  argument) and adds a faint hiss (without it the noise learner took a clean WAV for silence). Measured (connected %
  right): **owner memos with the tempo learned from the OTHER memos** by sound: Schumann p2 59.4 → 63.7, new 59.5 →
  66.5, p1 64.9 → 67.2; by notes (+ vouching): p2 71.2 → 74.0, new 78.5 → 79.1, p1 77.0 → 78.4 (pooled 75.1 → 76.9);
  EOA with the reference at 180 (what a session teaches): by sound pooled 55.8 → 71.9 (t1 67.4 → 71.7, t2 55.9 → 61.3,
  t3 58.2 → 81.8, t4 52.2 → 71.3, t5 45.3 → 81.3), by notes t1 76.1 → 80.4, t2 74.8 → 80.2, t3 81.8 → 87.3, t4 66.1
  → 80.0, t5 73.3 → 88.0. **Public set (50 pieces, run-throughs, tempo learned from a first run)**: marks ignored (as a
  reading without them) 89.9 → 91.6 (15 better, 5 worse: Chopin Sonata 2/4 55 → 89, Liszt S145/2 72 → 99, Ballade 1
  80 → 97; Chopin op. 10/2 96 → 84 at a correct 1.92x); marks kept 92.8 → 93.5 (4 better, 2 worse: Mozart 12-1 87 → 85 and 12-3 91 → 89). Synthetic suites unchanged by construction
  (scale 1 until learned): score-eval 34/34, learn-takes 9/9, meters 5/5, run-tests 33/33. Tests `tests/tempo-unit.js`
  (21), `tests/tempo-learn.cjs` (Warm-ups played at 1.6x, `tests/output/scores/warmups_fast.wav` made by
  `node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_fast.wav 100 1.6`: learned 1.6x,
  takes kept, panel line, kept after a reload, page 2 on time, Forget, learn off). **Measured, not shipped:** ADAPT
  (tracker step costs eased when the follower's own 2 s pace is high, no learning): EOA pooled 55.8 → 61.6, Schumann
  61.6 → 63.3, but on top of the right tempo 71.9 → 70.5; a starting tempo guessed from how busy the music is (public
  fit: tempo = 242.3 × onsets per quarter^−0.764; EOA 240, Schumann 172): EOA 68.1, Schumann 65.9 pooled by sound, but
  it would remake the test pieces (143) and the Warm-ups (184, its recording is at 90) and it was fit on performance
  tempos (practice is slower): public test pending; a tempo per bar learned from the follower's path (Schumann's
  tempo varies 1.07–2.0x by 30-bar block, the same in every memo): by notes pooled 76.9 → 78.4–78.5, by sound 65.7 →
  65.6: not built into the app yet.
- **1.2.2 (the notes vouch for the place, iPad 1.2.2 build 24, 2026-12-13; not uploaded):** from the owner's "make
  following as good as possible" weekend (2026-12-12/13; lab notes NOTES6 in Drive "ScoreAtlas/Lab (Claude)"). **Shipped:
  `FOLLOW_SETTINGS.notes.vouch` 0.5** (Listen for notes only): when the last look put ≥ half of the note belief near
  where the follower is (fit good, the look ≥ `vouchAfter` 2.5 s after the last restart, pause or jump, at most
  `vouchFresh` 2.5 s old), the notes vouch for that place: a poor sound match (pedal, a dense passage) doesn't make it
  unsure or lost (`notesVouch`, in the lost count and `unsure`). Public set
  (50 ASAP/MAESTRO pieces, practice with notes): right 89.3 → 90.2%, 21 pieces up, 0 down, wrong unchanged; owner memos
  by notes (connected moments, pooled): Schumann 70.6 → 75.1%, Encourage One Another 72.8 → 73.4% (no memo with fewer
  moments right; EOA wrong +0.9); HEARD suites: score 34/34, rondo 42/42 0 stray, hindsight 10/10; following by sound
  untouched. **Also in the code, off by default** (from the branch `claude/1.2.2-wip`; parity with 1.2.1 checked on the
  owner memos): `repeatTwins` (FOLLOW_SETTINGS: repeat twins at the first lookup), `SCORE_SETTINGS.refSound`
  "learned" + `learnedMix` (engine/lref.js; the MAESTRO-trained model `engine/lrefmodel.js` is NOT in main or the app:
  it must be passed as `settings.model`, and shipping it needs the owner's MAESTRO credits, see below), `searchCache`,
  pair costs a row at a time (exact), `resound` (sheet music made with another reference sound is made again),
  `partList` bars/along, the reader's skipped pages (shown when the server sends them). **Not shipped (measured):** the
  learned sound (blend 0.5) and score `trackRatio` 0.45: both help the public set (practice with loops 74.6 → 78.7%
  with twins) and the Schumann memos (sound 61.6 → 64.1% pooled) but hurt Encourage One Another by sound (55.8 →
  54.0% pooled; each alone too): the owner's rule ("A change ships only if it helps on the big database and doesn't hurt
  on my recordings"). On EOA the learned sound adds no evidence (one search: right/best-wrong 0.97 either way; Schumann
  0.86 → 0.81) and its wrong moments are mostly far places, not verse copies. **Next on the branch:** the p11b reading
  (Audiveris patches 01–11 with constants on, clef inference) beats the live reading on every pooled owner measure (sound
  Schumann 61.6 → 65.4, EOA 55.8 → 57.8; notes 70.6 → 73.2, 72.8 → 74.1): goes to the server after its public tests
  and a Docker build. Tools: scratchpad `owner/tools/pooled.mjs`, `onelook2.mjs`, `wrongcopy.mjs`, `mdiff.mjs`. sw.js
  cache v20.

- **1.2.1 (bar lengths fitted to the meter, iPad 1.2.1 build 23, 2026-12-11; not uploaded):** the owner asked to
  improve following "any way possible" (Legato if it reads better, Audiveris as much as possible, anything else).
  **Shipped: `fitMeters`** (score.js; called in `scoreSection`, and by app.js's `scoreOf`, `scoreAsFollowed`,
  `addScore` (before barInfo), `barInfoOf`): a reader that misreads rhythm (missed triplet marks, extra voices) makes
  bars too long, rarely too short (Henle Solo part: only 269 of 545 bars as long as their meter). Stretches cut at
  double bars and time signatures (`m.time`, quarters per bar, now read by readScore; "3+2" added up); a stretch's
  meter is the signature in force (printed at its start, else the previous stretch's meter) while ≥ 15% (`rare`) of
  its bars have that length, else the shortest length held by ≥ half as many bars as the most common one; bars longer
  than the meter and ≤ 2.5× (`most`: a cadenza written as one bar stays) are squeezed to it, notes in proportion.
  Henle: 4, 6, 4, 2 as printed, also bar 185 where Audiveris missed "Allegro, Tempo I" back to C (bars 185–452 read as
  6/4: 313–452 holds 37 bars of 6 and 31 of 4): 335 bars squeezed. Memos (`deep/shipn.mjs`, PACE as shipped): sound
  64.6 → **67.0** (61.9/73.3/61.8/70.8, all four better), Basic Pitch 70.1 → **72.2** (63.8/80.6/67.4/77.0, all
  four), Transkun 74.3 → 73.8 (65.8/80.4/71.1/78.1, a tie). The file's own meters only (no missed change): 64.8 sound
  (a tie): the missed change is what mattered; stretching short bars too (FITALL): 65.2 / 73.2, worse. A first rule
  (shortest length held by ≥ 10% of a stretch, ignoring the signature) squeezed Count on Me's 4/4 to 3/4 (its reading
  has many 3-quarter bars): the signature now holds while common. Count on Me 11 bars and Encourage One Another 8
  squeezed (all > 4 to 4), the test pieces, Warm-ups and scan-test none (synthetic suites identical by construction:
  nothing to fit). Pieces added before: `refitMeters` (on open, after relayout) adds the sheet music again
  (keepLearned) when fitMeters would change a bar; sections carry `meters: 1`. `tests/meters.cjs`, score-unit (6
  checks). **Transkun speed** (9b4fa79, after the owner's first build said Transkun was too slow): a build from Xcode's
  Run button isn't optimized and the engine's plain Swift loops (about 130 million steps a look) ran many times
  slower: heavy loops through vDSP/BLAS and pointer copies; the plugin reports each step's time (sound, network,
  notes) and the build type, in the Xcode console and in Settings' too-slow message; waiting for the owner's next
  photo. **Measured, not shipped:** **pencil remover keeps ledger lines** (clean.mjs `ledgers`, `--ledgers`, off by
  default; a42089a): flat components (≤ 10 px high, 12–100 px wide, ≥ 3× wider than high at 300 dpi) aren't erased;
  the reading's notes fit the memos better (readq 81.2 → 82.5%, one look by notes 73.9 → 75.0) but following didn't
  (sound 62.6 vs 64.6, Basic Pitch 70.3 vs 70.1, Transkun 73.1 vs 74.3; also with answer keys mixed from both
  readings). **Audiveris 5.11.0** (built in the scratchpad `aud511/`): 547 bars, 26/31 pages exact (11 bars off vs 13),
  notes fit worse (readq 78.1 vs 81.2%), time signatures misplaced (155, 447, 454, 455): staying on 5.9.0. A missed
  8va isn't a cause (1 of 303 staff-bars fits an octave off). **Legato 2** (the owner gave Hugging Face access; weights
  1.9 GB, gated, Llama 3.2 license: shipping needs "Built with Llama" on the open-source page): on whole four-staff
  systems it degenerates, so the solo's two staves are cropped (`legtools/crops.mjs`: top at the first blank band above
  the staff, so high ledger notes stay), greedy, repetition penalty 1.1, 25–45 s a line on 4 cores (128 lines: about
  1.2 h here; the 2-vCPU server would need hours a piece); ABC → MusicXML by Legato's abc2xml with octave shifts
  applied (`legtools/toxml.py`), merged into Audiveris's bars system by system when the counts match
  (`legtools/merge.mjs`: replace, union, one hand, meter choice, `vote`: a note kept when 2 of 3 readings have it).
  **All 31 pages (2026-12-12): not shipped.** 115 of 128 lines had Audiveris's bar count (487 bars replaced); page 30
  (fast 2/4) fails (the crop's bottom, midway to Klavier II, cuts the solo's low octaves). Legato's notes match the
  playing better with no answer key (readq 81.2 → 87.7%; back-to-back 4 s moments landing on places that follow each
  other, `legtools/cont.mjs`, 57.5 → 63.2%, all four memos), but following doesn't gain. **Answer keys lean toward
  the reading they were made from** (one look by notes: Audiveris's key 73.9 vs 70.2 with Legato, a mixed key 73.2 vs
  76.7; following by sound 67.0 vs 64.4, mixed key 69.7 vs 72.3), so readings are compared with a fair key:
  `legtools/keyagree.mjs` (moments both readings place within 2 bars: 637 of 966) and `keyinterp.mjs` (plus moments
  between two agreed ones). With it, following by sound 81.9 → 78.8 and by Transkun's notes 89.3 → 86.6 (worse);
  Legato's notes in Audiveris's bar lengths 78.5 / 86.9, right hand only 78.0 / 88.4; one look a tie (87.6 / 87.4).
  Vote of three readings: ties. Cost: 5.9 GB of memory and 52 s a line on 2 threads (about 2 h a piece; the 4 GB
  server can't run it). **Audiveris at 400 dpi**: Audiveris draws every PDF page at 300 dpi
  (`org.audiveris.omr.image.ImageLoading.pdfResolution`), so the "400 dpi" test in 0.6.2 was really 300 dpi. With the
  constant at 400 (staff spacing 20–22 px instead of 15–16): pages 23 (GridBuilder) and 30 (a crash) fail every time,
  so nothing is exported (the others exported by `-sheets`, `legtools/splice.mjs`); same bars on the other pages, false
  first/second endings at bars 206–209 and 420, 876 s vs 727 s; notes a tie without a key (readq 81.2 / 81.2,
  continuity 57.4 / 57.5), worse with keys: stays at 300 dpi. **Audiveris switches** (`-constant
  org.audiveris.omr.sheet.ProcessingSwitches.X=true`, scratchpad `sw/`, `sw/eval.sh`): `implicitTuplets` (triplets
  whose "3" isn't printed) keeps 8% more solo notes (7827 vs 7249), 322 bars too long instead of 335, same bars per
  page, readq 82.5, continuity 59.4, one look 74.5 / 88.3 (fair key), but following ties (sound 66.3 vs 67.0, fair key
  71.3 vs 72.2; Transkun's notes 73.7 vs 73.8): off. `fingerings`: no change. Pattern: readings a little closer to the
  playing note for note haven't moved following (ledger lines, Legato, triplets); `legtools/errtypes.mjs` (labeled bars:
  19.7% of written pitches never heard, a third each a semitone off, an octave off, other; no key or system stands
  out) found nothing systematic left to repair.
  Tools for measuring readings without following: `legtools/readq.mjs` (share of 2 s moments whose Transkun notes
  match the best 1–3 bars ≥ 0.65; differences under 0.01 are noise: "poor" read 82.6 but followed worse),
  `legtools/onelook.mjs` (one look by notes per judged moment, ±2 bars, 15 s a run), `legtools/key.mjs`/`keymix.mjs`
  (answer keys from another reading, or the better of two per moment). shipn: `MXL=`, `MERGE=`, `KEY=`, `METERS=`,
  `FITALL`. Notes `deep/NOTES5.md`.
- **1.2 (following by notes, Transkun on the iPad, iPad 1.2 build 22, 2026-12-11; not uploaded):** spec/plan
  `docs/superpowers/{specs,plans}/2026-12-11-note-following*` and `…-transkun-on-ipad*`. **Following by notes**
  (Settings → Listen for notes, beta, off by default): score sections carry their written notes (`L.written`);
  `engine/notematch.js` (`NoteMatcher`: notes heard in the last 2.5 s lined up with the written ones, pitch in chord,
  octave exact, a cost per coarse place) and `engine/notebelief.js` (`NoteBelief`: a probability per coarse place moved
  by the notes, after `sym/hmm.mjs`); follower `hearNotes(notes, upTo)` / `noteStep` (moves through the usual guards:
  `startMass`, `decideMass`, `over`, `fitCost`, `anchorMass`, `runMass`, `chromaFit`, copies left to the tracker) and
  `needsNotes()` (burst after restarts, flips, searching); `useNoteSettings(over)` per recognizer (none differ yet).
  `notelisten.js` `NoteListener` with a recognizer: `basicPitch()` (pitch.js `hearWindow`, 22.05 kHz, 4 s windows, trim
  0.25) or `transkun(plugin)` (44.1 kHz, 16 s windows, trim 0.15: on the old memo Transkun's clip notes match its
  whole-recording notes 99% up to 0.1 s before a clip's end), `transkunPlugin()` only in the native app; incremental
  recognizers get only the new samples (`sent`, base64 16-bit); if Transkun stops before any run, app.js starts Basic
  Pitch instead. `engine/notepace.js` `NotePace`: about once a second, 2/s in bursts, at most 35% of the device's time,
  backs off, stops (follow by sound) when too slow. The belief's tau 0.05 was tuned with looks every 0.25 s:
  `every: 0.25` (follower `notes.belief`) scales it by the time since the last look (a fixed 0.0125 scored the same on
  the memos but made 0.25 s looks 4x too sure: stray copy jumps in score-eval HEARD=1). Settings say how often it
  listened last time and how long one listen took (the owner's iPad numbers). Memos at the real pace (notes 0.6 s late,
  `deep/shipn.mjs` PACE=1; old / part 1 / part 2 / new): sound alone 58.9/71.6/57.8/70.2 = **64.6**; Basic Pitch
  60.8/78.3/64.9/76.4 = **70.1**; Transkun's notes 67.1/80.9/69.8/79.2 = **74.3** (looks every 0.25 s 74.7; startMass
  0.35 + chromaFit 1.3 74.1; decideMass 0.4 + over 2 74.2; chromaFit 0 73.2). **Note-first follower measured, not shipped** (option 1, second
  half): the prototype's 79.9 had judged the old memo leniently (another copy's bars accepted; the follower is judged
  strictly there): strictly, with looks every 0.25 s and notes 0.6 s late, 66.8/83.0/74.8/80.9 = 76.4 against the
  follower's 75.3 at the same looks (74.3 at the app's pace): about +1, mixed (part 2 +4.6, old −2.5), within this
  test's noise, and letting a belief decide alone hopped between copies before. Notes vetoing sound-only jumps: +0.5
  (noise). Listening faster (with `every`): 1 a second / 4 in bursts 73.9, 2 / 4 74.7 (Basic Pitch 1 / 4 70.9): ties,
  pace kept. Notes matched over 4 s instead of 2.5 s: 72.8 (worse). Scratchpad `deep/NOTES4.md`; `deep/shipn.mjs` now merges `B_`/`M_` settings over the shipped ones (it
  had dropped `every` when none were given). **Transkun on the iPad** (option 1, first half): `tools/transkun_export.py` (venv with transkun,
  coremltools 9, soundfile, soxr) converts Transkun 2.0's network (MIT) to Core ML (`transkun.mlpackage`, 29 MB, iOS 15,
  fp16 inside, fp32 outputs; fp16 onsets = fp32 on 6 memo clips) and writes the front end's tables
  (`transkun-front.bin`); ONNX Runtime was dropped (CocoaPods only, would change the Xcode project). The FFT front end
  (691 frames, hop 1024, window 4096, 6 windows, 229 mel bands) and the score matrix (values to 5e4, beyond fp16) stay
  out of the model: `engine/transkun.js` (`features`, `scores`, `viterbi`, `decodeNotes`; front end matches Transkun's
  to 1e-6, decoding identical on all 88 keys of a memo clip) and its Swift copy in `native/plugins/transkun/` (a local
  Capacitor plugin, SPM: `TranskunPlugin.swift` start/push/listen/reset, `TranskunEngine.swift`: vDSP FFT checked
  against a direct DFT at start, BLAS, Viterbi; the model compiled once into Application Support; license file
  bundled). `npx cap sync` lists it in `CapApp-SPM/Package.swift` and `packageClassList`; `project.pbxproj` untouched.
  **Never compiled or run here** (no Xcode): the owner's first build is the real test. Tests: `tests/transkun-unit.js`,
  `tests/notes-follow.cjs` (Basic Pitch; recognizer missing; too slow; a stand-in Transkun plugin: 44.1 kHz pushes,
  notes reach the follower, Settings name it; Transkun failing to start falls back to Basic Pitch), notematch/notebelief/
  notepace units, `HEARD=1` score-eval/rondo/hindsight. Suites unchanged (24/24; 44/45 31/32 0 stray; 14/14; rondo
  42/42; score-eval 34, HEARD 34). Also: `longerLook` only compares places with 10 s of history behind them (three
  taught sections "faster" fixed). The iPad app's public/ files had lacked the 1.2 files: rebuilt. sw.js cache v19.
- **1.1.2 (ideas 2–7 tested, takes overrule the tracker, iPad 1.1.2 build 21, 2026-12-10):** the owner picked ideas
  2–7 from the deep dive and asked to ship every one that helps. Tested in a copy of the engine with switches
  (scratchpad `deep/eng3`, `deep/NOTES3.md`; `deep/runall.sh`: old memo 16 × 90 s, both halves and the new memo whole;
  baseline 58.9 / 71.6 / 57.8 / 70.2, mean 64.6; `deep/runown.sh`: the 8 takes pairings of 1.1, mean 64.5; one-search
  probe `deep/feat2.mjs`). **Shipped, idea 7** (`takesOverrule` 0.65, `takesOverruleTake` 0.7, follower
  `takesSayElsewhere`, search returns `takes`: the best take's scaled cost per place): while tracking well, a far place
  (not the same or next played bar) that a take covers is still taken (usual votes) when it fits ≤ 0.65× the cost here,
  the take fits it ≤ 0.7× its best near here, and the fit is good. Pairs 61.9/73.0/56.6/71.3/62.7/72.4/55.1/63.3 →
  64.9/73.0/56.6/71.3/64.1/73.0/55.4/65.2 (mean 64.5 → 65.4, none worse; the old memo's restarts gain most); a looser
  0.8/0.8 gave 65.2 with the new memo −1.1. Without takes nothing changes (synthetic suites identical). **Not shipped:**
  idea 2, places played in the last minutes favored (visit map, half-life 3 min, costs × (1 − k·share)): always on
  k 0.1 63.7, only when searching k 0.2 63.2; idea 2b, the 12 s before where they stopped favored after a stop: 64.7
  (tie; halves −1.2/+1.0); idea 6, line starts (score systems) favored after resuming: 64.3; idea 5, low and high
  registers apart (24 numbers, split at G3, cost mixed with weight b): one search 54.2 → 57.3% (b 0.3; new + old
  memos 59.7 → 63.2) but following 63.6–63.7 (search and tracking, search only, b 0.15/0.3; part 2 −3.6 to −4.3); idea
  4, rhythm (onset density): one search +0.7 at best, −0.3 stronger, not tried further; idea 3, takes learned live
  (hindsight over the last 4 min every 2 min, 20 s behind): halves 71.6 (=) / 59.1 (+1.3), new 69.7 (−0.5), a tie at
  the cost of a look back while playing. sw.js cache v17.
- **Deep research (2026-12-11): following by notes** (owner asked for the best long-term solution, even if it takes
  weeks; nothing shipped; scratchpad `deep/NOTES4.md`, `sym/`). **Bass/treble split diagnosed**: rescaling its costs to
  the chroma background (fixed thresholds) gave 64.7 (tie; old +4.9, part 2 −4.3), a silent register neutral 63.3: a
  noisy stand-in for "which octave". **Notes**: the memos transcribed with Transkun (MIT, 13.6M params, 16 s segments;
  not the truth's transcriber) and aligned note for note with the reading (pitch-in-chord, octave exact; `sym/sym.mjs`):
  one search right old 84.7 / new 76.0 / p1 79.0 / p2 71.4% vs chroma 58.6 / 60.5 / 60.5 / 47.5 (right/wrong cost 0.46–0.61
  vs 0.92–1.02); pitch classes only 30% (octaves matter); notes 1 s late 83.6, 2 s 79.0; only the last 16 s of sound
  transcribed (live-like) 84.8 (8 s clips 47, 4 s 37: the model needs its 16 s); Basic Pitch notes 67–70. In the
  current follower (notes folded into the search, w 0.5, 1 s late): 71.2 mean (67.1/73.0/78.3/66.2 vs 64.6). A
  **note-first follower prototype** (`sym/hmm.mjs`: a belief over the written timeline moved by the notes heard, 1 s
  late): 81.4/80.9/82.4/74.8 = **79.9%** (Basic Pitch 73.0; judged leniently on the old memo: strictly 76.4, see 1.2). Cost: 2.4 s per 16 s clip on 4 server cores (iPad speed
  unknown: needs Core ML). Not checked: identical copies in run-throughs, turn timing, synthetic suites.
- **1.1.1 (page scroll bar, iPad 1.1.1 build 20, 2026-12-10):** the owner asked for a scroll bar at the bottom to move
  through long pieces faster ("the best and most aesthetic way"). `pager.js` (`Pager`), `#pager` in the stand: one dot
  per page, evenly spaced (owner's follow-up; `--dot` 2–5 px, half the space between dots, `--dot-open` when open), in
  the margin under the page; the page(s) showing under a brass capsule that slides as pages turn (`.pager-fill`, from
  `--a`/`--w`/`--n`), bookmarked pages a brass ring (`.bm`; showing and bookmarked: a light dot inside the capsule);
  touched, it grows into a frosted pill, the knob sits on the dot of the page under the finger, and a card above shows a
  small picture of that page (`pageThumb`, about 150 × 194, kept per piece in `thumbs`, at most 60, drawn after the
  finger rests 60 ms), "Page n of N", its bars (`pageInfo`: printed numbers of the sheet music's boxes on that page)
  and bookmark names; letting go after a drag goes there (`goToPage`: a hint to the follower); a first tap only opens
  it (a stray touch at the bottom of the page never jumps), a tap while open goes; closes 1.6 s after. role slider
  (aria-valuetext), Home/End; arrows and Page Up/Down keep turning pages like the pedal. Only with 3+ pages, in idle
  and Follow (not Teach, replay, Hear), hidden when locked or zoomed; never a page tap (`.pager` in `isControl` and the
  tap filter). Bookmarks now load when a piece opens. `tests/pager.cjs` (light and dark, `--shots`). sw.js cache v16
  (`pager.js` in the list).
- **1.1 (Learn from my playing by hindsight, iPad 1.1 build 19, 2026-12-10):** the owner sent a new memo (10:40,
  memorized practice, scratchpad `deep/new/n.wav`, truth `tn.txt`, 178 judged moments; never commit) and asked to try
  solutions 1 and 2 from the deep dive and ship only what helps. **Shipped** (`engine/hindsight.js`, Searcher
  `opinions`, app `learnTakes`): after each session (both hands, ≥ 20 s, setting on) `hindsightTakes` runs the
  forward-backward of `sol5/hind.mjs` over the PracticeLog against the sheet music alone (block checkpoints: the
  backward pass redoes each block's searches, a few MB) and keeps takes (conf ≥ 0.9 at every update, ≥ 8 updates,
  played bar steps 0–2, ≤ 40 frames apart, ≤ 50 quiet; each frame labeled between its updates); `keepTakes` newest first
  up to 20 min (`maxSeconds`); stored as `<key>|own` { scoreTag (the score section's taughtAt), takes } (features only,
  not sound); kept with corrected notes (`keepLearned`), dropped with new sheet music, Forget what it learned (`ownGen`
  stops a look back still running), piece removal (store.js). Follow passes them as `opinions` (not with one hand):
  `Searcher.opinionTable` coarsens them and maps each position to the sheet music's position at the same share of the
  same played bar (`foldTo`); a take's first and last bars are left out (partly played, edges hold a moment of the next
  passage), except the piece's first/last bar, placed from the bar's end/start at the neighbor bar's tempo; twins (same
  measure = repeats, or `sameAs`: same notes, from `sameBars` in score.js, set by scoreSection, `ensureSameAs` for
  older sections when their bar count still matches) get the take too. In `search()` the takes' DTW row is scaled by
  median(score row)/median(takes row) and where a take covers a place its cost becomes the mean of the sheet music's and
  the best take's (`opinionWeight` 0.5: takes count for and against), takes never become places. The old learning
  (`engine/learn.js`, learned sections) is no longer called (module, sections already learned and learn-eval kept).
  Measured with the shipped code (`deep/ship.mjs`, takes learned from one recording, followed on another; base / with):
  parts 1+2 → old memo 58.9 / 61.9, 2 → 1 71.6 / 73.0, 1 → 2 57.8 / 56.6, 1+2 → new 70.2 / 71.3, new → old 58.9 / 62.7,
  new → 1 71.6 / 72.4, new → 2 57.8 / 55.1, all three → old 58.9 / 63.3: mean +1.3, halves swapped 65.0 vs 64.9 (a tie);
  the other-day memo gains most; variants (no twins, share mapping at edges, neither) on part 2 within ±1.5 (noise).
  Synthetic suites unchanged (no takes); `tests/hindsight-eval.js` (takes from three A A B A sessions labeled 0 of 1562
  frames wrong; voicing/mistakes/no_pedal with the takes on time, 0 stray: without the twin and edge rules two had
  stray turns), `tests/learn-takes.cjs`. Work: following +2.5% per minute of takes on the concerto (+55% at 20 min);
  the look back costs two searches per 0.5 s of session (about 140 s for 20 min here), in small steps while idle,
  waiting while following, queued (`learnQueue`). **Diagnosis (solution 2, `deep/ownref3.mjs` DIAG):** the takes make a
  single search right much more often (old memo 50.6% → 61.5% of moments) but almost all of that lands on moments the
  follower already had right; where it is wrong the search is wrong too (W−: wrong while tracking well and the search
  agreeing, 19–23%), mostly in bars no take covers (the reading too rough there to label: 8% right). **Not shipped:**
  min-only fold (takes only lower costs: mean +1.0, part 2 −2.1 with the new memo's takes), replace/geometric mixing,
  bridging low-confidence gaps in takes (old +4.1, halves −0.9), self-training (hindsight with earlier takes folded in:
  more labels, more wrong ones: 20.2% vs 16.3%), page-aware labels (no page record in the memos to test with).
  sw.js cache v15 (`engine/hindsight.js` in the list). Scratchpad notes `deep/NOTES.md`.
- **1.0 (App Store launch, iPad 1.0 build 18, 2026-12-04):** the owner asked for general fixes to following (not
  per-piece ones), to test solutions 1–4 from the diagnosis (5, a trained model, saved for later), and their idea of
  weighing the page showing and the first bars of the next page more. Judged on both whole-session memos (`v10/`,
  scratchpad; 666 moments, both halves reported) plus the old Schumann memo (never tuned on) and all synthetic suites.
  **Shipped, solution 1: several guesses kept alive** (`engine/belief.js`, follower `belief`): a probability for every
  coarse place, updated every 0.5 s of playing from the same 2.5 s search the lookups use (`searchRecent`, one search
  per frame shared): moves forward at 0.3–3x the written pace, 0.2% may jump anywhere (60% after a pause, toward the
  page showing), multiplied by exp(−(cost/background)/0.1). The old lookups still decide (`beliefAssist`); the belief
  adds a move only when its place holds ≥ 0.5 of the belief and ≥ 4x the belief near where the follower is, is far
  (not the same played bar), the last seconds fit there ≥ 10% and `jumpMargin` better, the fit is good, the tracker is
  not tracking well (or stalled), the page anchor allows it and no copy on the page showing is within `pageAmbiguity`.
  Whole memos 58.7% → **64.9%** right (part 1 66.3 → 71.6, part 2 50.8 → 57.8); with simulated page flips 58.9 → 64.6;
  old memo 58.4 → 62.2; by time since a restart: 0–4 s 46 → 50%, 6–10 s 58 → 69%, 12–30 s 68 → 77%. Synthetic suites
  unchanged (24/24; 44/45 31/32 0 stray; 14/14; rondo 42/42, highlight 98%; score 34/34; learn 12/12); work per second
  of music about 27 ms (old 26). Letting the belief decide alone: 66.8% on the memos but identical copies hopped
  (run-throughs 11/24): not shipped. **The owner's page idea**: the page anchor already does a broader version (the page
  turned to, and the pages beside it, hold for 30 s); weighing this page and the next page's first 4 bars in the belief
  (`pageB`/`nextB` 0, 10, 100; next 30) or narrowing the anchor to them: 64.3–65.5% either way, no measurable effect
  (kept at 10, harmless). Flips don't help the first 4 s after a restart (47% with, 50% without): the first look is
  limited by how alike the music sounds, not by which page. **Not shipped:** solution 2, learning within a session
  (`v10/learn10.mjs`, 120 s sessions): with the usual guards it learns nothing (part 1) or one 7 s stretch; loosened
  guards learned more (+1.2 / +0.6 within the session) but the next session got worse (part 2 57.8 → 51.7%: a look-alike
  learned); solution 3, hide unsure guesses (`beliefHold` 0.3/0.5): right 65.5 → 63.2/63.8%, wrong 28.5 → 29.3/29.7%
  (hiding cost right places, not wrong ones); solution 4, doubtful bars counting less (`TRUST` 0.7/0.5): 62.8/60.2%.
  Speed (`tests/speed.cjs`, CPU 6x slower): listening keeps up, following busy 12% of the time, longest task 0.21 s
  (without the belief 11%, 0.16 s; 0.5.4.2 measured under 1%: the checks added since 0.7 cost the rest).
  sw.js cache v14 (`engine/belief.js` in the list: follower.js imports it). Version back to 1.0 (owner): the builds
  called 1.0 (16) and 1.0.0.1 (17) renumbered 0.8.0.2 and 0.8.0.3.
- **Solution 5 tried after 1.0 (2026-12-09), not shipped:** a small learned comparison trained on real pianos (MAESTRO
  v3, about 35 h read by HTTP range requests, augmented with filters, reverb, noise; the app's FeatureExtractor with
  `keepEnergy`): an audio encoder (5 frames of the 76 pitch energies → MLP 192/96 → 11-d unit vector) and a score encoder
  (per pitch: held, just struck, age, released, from the written notes → same size), trained contrastively (InfoNCE,
  OMR-like errors added to the notes); the vector replaced the chroma of score sections and of live frames, with a
  constant 12th part so costs keep the chroma's scale (`a` 0.5–0.7; without it the follower's fixed costs misfired:
  42.6%). Whole memos 64.9% → 67.7% at best (a 0.5; part 1 71.6 → 72.1, part 2 57.8 → 63.1), but the old Schumann memo
  (never tuned on) 62.2% → 58.4% (a 0.6: 61.6%); single frames are told apart worse than by chroma (right/background
  0.21 vs 0.15). Not clearly better, so not shipped. Score embeddings with a sparse first layer: 3.5 s for the whole
  concerto (section build 19 s). Tools and models only in the scratchpad (`sol5/`).
- **1.1 candidates tried (2026-12-09), neither shipped** (owner picked option 1 and option A; code kept on branch
  `claude/1.1-following`, not merged). **Old-memo baseline re-measured: the shipped 1.0 code scores 58.9%** (msnotes on
  a clean worktree of main), not the 62.2% noted under 1.0 (a mid-1.0 setting); judge against 58.9. **Option A, the
  trained model for searching only** (`engine/learned.js`: encoders with a constant 12th part, `flatten` carries `emb`
  when every section has it, `Searcher` searches by `f.emb` when every query frame has one; tracking keeps the chroma):
  whole memos / old memo at scale 0.5 68.3/55.3, 0.6 67.6/59.7, 0.65 65.8/58.1, 0.7 67.1/54.8 (base 64.9/58.9): the new
  memos gain at every scale, the old memo is erratic and worse on average. **Option 1, look back over the session with
  hindsight** (forward-backward of the belief over the whole session, `sol5/hind.mjs`): right place 69.7% vs 65.5%
  forward; even at ≥ 0.9 confidence about 1 in 5 confident places are wrong, mostly copies (exposition/recapitulation
  254 bars apart, the ending taken for bars 19–24). Fed into Learn from my playing (`sol5/learnh.mjs`, one 1500 s
  session, both directions): 0–5 candidates, nothing or one 6 s stretch learned, following unchanged; what blocks
  learning is uneven practice tempo (54 of ~70 stretches) and the look-alike guard, not the live path. Exact written
  copies in the reading: 46 of 545 bars (reading errors break the recapitulation's identity), so copy-aware learning
  wouldn't unlock it. Scratchpad notes `sol5/NOTES11.md`.
- **Deep dive (2026-12-09/10): what limits following** (owner asked for a breakdown and the best fixes; nothing shipped).
  Shipped follower on both whole memos: 65.0% right (69.9% against a best-path truth that keeps a passage on one copy),
  wrong 29.5%, unsure 5.6%. One 2.5 s search finds the right place 54% (median right/best-wrong cost 0.967: 3% apart);
  knowing the page 73%; hindsight over the whole session 69.7%: the rules are near their ceiling, the synthesized
  reference is the bottleneck. Wrong moments: 70% another passage fits better, 8% a written copy, 21% the rules (mostly
  flickers); 83% of wrong places > 8 bars away. By time since a restart: 0–4 s 48%, 4–8 s 56%, 8–15 s 63%, 15–30 s 68%,
  30–60 s 72%; restarts every 13 s (median), 47% go > 30 bars. Reading F1 0.65–0.75 (2/3 of moments) 58% vs ≥ 0.75 80%;
  67% of moments have a place whose notes match within 0.1. Not causes: one hand (0.9% of moments), speech (2.9%), slow
  tempo, mic processing (off in listen.js), page flips at restarts (65.2%), "keep my page" (anchor never expires, 65.3%).
  A 5 s search: 59.2% whole memos, 58.1% old memo (the follower already integrates over time). Features (one-search
  evidence): CRP 54.3–56.7%, smoothing 54.3%, log compression 51.9–54.9% (chroma 54.0). **The pianist's own playing as
  the reference** (stretches of the new memos labeled by hindsight, `sol5/hpath.json`, conf ≥ 0.9, no truth): one-search
  evidence on the old memo 59.4% → 72.2% (own costs scaled to the sheet music's median); the same stretches' Basic Pitch
  notes played by the app's synth: 60.2% alone, 68.4% with the sheet music, so the real sound matters most. In the
  follower (old memo base 58.9%): own stretches as separate sections 53.4–58.4%, one hybrid timeline (own bars where they
  exist) 58.4–58.9%: recorded bars pull the follower (covered bars 71.9 → 76.2%, the others 35 → 26%). **As a second
  opinion folded onto the sheet music's places** (`deep/eng/search.js` FOLD: each own coarse position maps to the same
  share of the same played bar, the lower of the two costs after median scaling; own positions never become places):
  old memo 60.3% (+1.4; truth labels 62.2%), part 2 → part 1 73.6% vs 71.6, part 1 → part 2 58.8% vs 57.8 (halves
  swapped 66.4% vs 64.9). Takes vouching only where the sheet music finds the place within V× its best (FOLDV): 1.4 old
  61.4 / halves 66.1; 1.2 old 64.4 / halves 64.7 (the old memo's +5.5 didn't hold); quantile mapping 56.7%. So about +1.5
  points, consistently, far below the evidence's +13: using the pianist's own playing well is the open problem.
  Scratchpad `deep/` (NOTES.md, deep.mjs, ownref.mjs, eng/).
- **0.8.0.3 (the owner's whole-session test, iPad 1.0 build 17, 2026-12-03; was called 1.0.0.1):** a whole practice session on the Henle Schumann in two
  Voice Memos (20 + 23 min, scratchpad `v10/`; never commit). Owner: much better than before, follows 60–70%, still gets
  lost (a missed turn when that's near a page's end), jumps elsewhere, highlights the wrong bar or something that isn't
  a bar; page 1's seven bars of rest after the opening didn't turn; the trill in bar 456 isn't heard. Replay
  (`v10/follow10.mjs`: the whole memo through the follower, judged every 2 s against Basic Pitch notes matched to the
  reading's bars, either of two near-equal places accepted): **57.8% right** (part 1 66.6%, part 2 48.6%; wrong 34%,
  mostly far places, not following 8%). Found and fixed: **no rest bar was ever found on the Henle** (`pianistStaves`
  only knew another edition's four-staff lines; this PDF's reading has stray misread parts besides Solo): now a single
  kept two-staff part whose earlier parts are all strays (< 2% of the notes, `keptOnTop`) takes the top pair of a
  four-staff line; and a line's first bar (clef, key) never counted as a rest: `staffInkInBoxes` skips 7 spaces for
  boxes that start a line (`start`). 37 rest bars on 10 pages, none wrong by eye (page 1: bars 5–11). **Page 30 boxed
  staff by staff** (the reading broke it into 8 lines for 4): `measuresFlat` returns null when the page's joined lines
  are fewer than the file's and all of one size, so the caller boxes by count. **Stuck** (part 2, 820–836 s: bar 344 for
  16 s while the pianist went back to 329; a held chord in the reading fit well enough for `trackingWell`, which blocks
  every jump): follower `stalled()` (moved < `stallShare` 0.2 of the time in the last `stallSeconds` 4 s of playing,
  `stallTrail`) lifts that block in `checkForJump`. New memos 57.8 → 58.7%, old memo 58.6 → 58.4% (2.5 s: +1.5 / −1.1;
  6 s: +0.2); synthetic suites unchanged. `LAYOUT_VERSION` 4 (pieces re-laid when opened). **Not fixed / measured:**
  Learn from my playing learned nothing from 20 min (part 1) and one 7 s stretch from part 2: practice tempo is uneven
  and most stretches fail the look-alike check; loosening steadiness/length changed nothing (the look-alike guard
  binds; not loosened). Modeling page flips at restarts: 56.9% (no help). The bar-456 trill isn't in either reading
  (with or without pencil removal: Audiveris misses it; neither reading has a trill there). What limits following is
  still how well the synthesized reading matches real playing (0.4–0.6 of the background): wrong places fit nearly as
  well as the right one.
- **0.8.0.2 (iPad 1.0 build 16, 2026-12-02; was called 1.0):** the owner chose this version for the upload: version back to
  1.0 and the earlier pre-launch numbers renumbered (1.0 → 0.6.1.1, 1.0.1 → 0.6.2, 1.1 → 0.7, 1.2 → 0.8, 1.2.0.1 →
  0.8.0.1). **Calibration removed** (owner's decision): Settings group, card, flow, `engine/fingerprint.js`,
  `tests/calibrate.cjs`, the exercise; `pt-calibration` cleared at start; a piece whose sheet music carries a `voiceTag`
  is made again with the standard sound when opened (relayout). Coherence check: README, store listing (new following
  features; description 3973/4000; privacy answers also cover the bar-number pictures), release checklist (build 16;
  if App Store Connect has a draft version numbered 1.0.1/1.1/1.2, renumber it 1.0), website (following bullets, bar-number
  pictures), privacy (December 2026: what's learned from playing, last place), support (hold a bar, Learn from my
  playing), offline note web-only, sw.js cache v12 (`engine/notes.js` must stay in its list: scorelesson.js imports it;
  leaving it out stopped the iPad app from starting in native-sim), native rebuilt. All suites pass (engine 24/24,
  practice 44/45 31/32 0 stray, sections 14/14, rondo 42/42, score-eval 34, learn-eval 12, units, run-tests, native-sim,
  im-here, phasec, score-follow, test16, test17, reader-app, barnumbers-app, loop-turn, long-text, a11y); screenshots
  regenerated and unchanged, originals kept; server version 8 and all site pages up.
- **0.8.0.1 (corrections, build 15; was called 1.2.0.1):** the owner asked for an automatic pedal-style choice and option 4 (faster
  learning) if it truly helps. Checking more carefully showed that **one half of the memo is not a reliable test**
  (281–434 moments: about ±7 points by chance): pedal-by-the-bar was +7.8 on the second half but 57.5% vs 58.6% on the
  whole memo; doubtful bars +6.7 → −5.2 whole; calibration learned on the second half and tested on the first 61.5% →
  52.3%, on the whole memo 54.0% / 47.4% vs 58.6%; translation learned on the second half, tested on the first 61.5% →
  58.5%. So: **translation off** (`TRANSLATE_ON` false in app.js), **pedal option removed** (no real effect to detect,
  so no automatic choice either; two unbiased measures, best-fit ratio and best/second-best, also disagreed), and
  **calibration hidden** (`CALIBRATION_SHOWN`, localStorage `pt-calibrate-test` = "1" shows it; tests set it) until a
  real scale recording on the owner's piano is tested: what was learned from busy concerto playing may differ from a
  clean scale. **Calibration exercise**: `samples/calibration.pdf` (`tools/make_calibration.py` → MusicXML + Verovio SVG,
  `tools/make_calibration_pdf.cjs`): chromatic scale E2–C6 at quarter = 60, then four chords with the pedal. **Owner's
  decision (2026-12-02): no calibration** (it would mislead the app on another piano or in another room): removed in 1.0
  (UI, flow, `engine/fingerprint.js`, its test and exercise), no intro step; don't bring it back unless the owner asks. Option 4 not built: learning never fired on the memo, so its effect can't be measured without
  two separate recordings of the same passages. **Rule from now on: judge by the whole memo, or by both halves swapped,
  never by one half.** Run-through mode (fumble test, memo unchanged at 30 s) and strict corrections stay.
- **0.8 (the owner's second big run, build 14; was called 1.2):** asked (iPad note speed 11.7x): following by notes with an automatic
  per-device choice, a piano fingerprint ("calibration"), sound translation, expecting the tempo in run-throughs only,
  trusting doubtful bars less, pedal as you pedal, and correcting misread notes from playing strictly (same deviation
  in several run-throughs on several days). Measured with `notes/msnotes.mjs` (scratchpad; memo multistart, 16 × 90 s,
  or the second half 270–480 s every 15 s when something is learned from the first half) and the synthetic suites
  (all unchanged at the end: 24/24, 44/45 31/32 0 stray, 14/14, rondo 42/42, score-eval, learn-eval). **Shipped:**
  **Calibrate to my piano** (Settings → Your piano, `#calibBtn`, `#calibCard`; `engine/fingerprint.js`): a minute of a
  slow chromatic scale and chords recorded at the microphone's rate; `hearFrames` (pitch.js, the model's 88-key output)
  says which keys sound, a FeatureExtractor with `keepEnergy` gives each frame's 76 pitch energies; `learnTemplates`
  (non-negative least squares, multiplicative updates, frames with ≤ 3 keys) → `voiceFrom(…, { shape: true })` (overtone
  shape per key, loudness left out; full learned loudness was worse, 49.1%) → `pt-calibration` (≥ 24 keys); synth.js
  `synthesize(…, voice)` uses it; sections carry `voiceTag`, and `relayout` remakes a piece's sheet music when the tag
  differs (keeping learned sections). Memo second half 52.7% → 55.2% (learned from the memo's first half with ≤ 3 keys;
  ≤ 2 keys: too little, 34.9%). `tests/calibrate.cjs` (a synthesized scale through the fake microphone: 40 keys).
  **Sound translation** (`engine/translate.js`): 12 × 12 table, live ≈ T × reference, ridge least squares (pull to the
  identity scaled to the data: a fixed 0.5 swamped it), sums kept per device in `pt-translate` (`addPairs`, older
  sessions × 0.9), learned after each session from confident score-section moments against the untranslated reference
  (`followRef`), applied to score sections at Follow start (`translated`); reset by a (new) calibration; with Learn
  from my playing. Memo second half 52.7% → 55.9%, with calibration **59.4%**; EOA run-through highlight 87% → 90%.
  **Run-throughs** (follower `steady`, `inRunThrough`, `runThrough` 30 s; 15 s cost practice 4 points on the memo):
  after 30 s of steady following with no stop/jump/flip, a jump needs 0.6× the cost and 3 checks; lost mid-run-through
  (`lostAt.runThrough`), for `runThroughHold` 8 s lookups prefer the place the pace points to and a far place needs a
  strong fit agreed for `runThroughAgree` 2 s, and `turnOnTempo` turns a page when the pace reaches it. Fumble test
  (`notes/fumble.mjs`: 3 s of random playing in 5 performances × 3 places): turns on time 38 → 41/45, stray 17 → 6.
  **Misread notes corrected** (`engine/autocorrect.js`, app `correctFromPlaying`, `scoreAsFollowed`): every note check
  (Check my notes, or a quiet one after a session ≥ 60 s on a device whose measured speed `pt-note-speed` ≥ 6) adds
  evidence `<key>|evidence`; a written note is corrected only when, in ≥ 3 passes on ≥ 2 days, it was always missing
  (taken out) or always the same other note (replaced), never played as written; kept in options `fixes`, sheet music
  re-added with `keepLearned`; evidence dropped when another file is added. `tests/autocorrect-eval.js` (6 misread
  pitches and 2 added notes undone, a mistakes performance never "corrected", nothing after one day), `tests/run2-unit.js`.
  Check my notes now uses `scoreAsFollowed` (bar repair, corrections) so its bars match the follower's.
  **Pedal option** (Sheet music options `#pedalInput`, options `pedal` → scoreSection `pedal: "bar"`): notes held to the
  bar's end. Memo second half 52.0% → 59.8%, but EOA practice 9/12 → 5/12 found: not automatic; choosing by the fit of
  confident moments picked "as written" for both pieces (biased toward the reference being followed), so manual.
  **Not shipped:** following by notes (`engine/notes.js`: `HeardNotes`, `writtenNotes`, `noteView`; scoreSection
  `withNotes`; tests: `NOTES=1` in engine-eval's featuresOf hears every recording by notes, 0.75 s late): memo 54.9% at
  best (onsets 0.3; floor 0.2/0.3, ring 0.25 worse) against sound 58.6%; practice suite 34/45 against 44/45; run-throughs
  24/24 either way; the delay isn't the cause (54.0% with none); the live listener was built and removed. So no
  automatic method choice is needed (sound everywhere). Doubtful bars counting less (`barTrust`, follower `trust`,
  search `trust`; 181 of 545 Henle bars by length): whole memo 58.6% → 53.4% (the second half's +6 was chance); EOA and
  synthetic unchanged; plumbing kept, off.
- **0.7 (the owner's big run, build 13; was called 1.1):** the owner asked to try note listening, six reading ideas, Learn from my playing
  (guards against the wrong place and mistakes "really really good"), a speech filter, an "I'm here" tap, rhythm,
  picking up where they left off; implement only what measures better. Measured on the Schumann memo by
  `multistart` (follow from 16 starting points, 90 s each, right bars ±2 against the note-transcription truth; one
  pass through the memo swings ±5 points by chance) plus all synthetic suites (unchanged: 24/24, 44/45 31/32 0 stray,
  14/14, rondo 42/42, score-eval all pass). **Shipped:**
  **Learn from my playing** (`engine/learn.js`, `learnFromSession` after Stop, Settings `setLearn` on by default,
  `#forgetLearnedBtn`): `candidates()` takes runs of the PracticeLog (refined path), whole bars only, cut at pauses
  (≥ 0.6 s), slow bars (1.4x neighbors), unsteady tempo (±60%), flagged frames (speech, metronome clicking), never the
  run's first/last bar, ≥ 4 bars and 6 s; the place is checked against the sheet music alone (whole-stretch search
  lands within a bar of the follower's place, fit ≤ 0.72 of the background, a rival outside the stretch's bars ≥ 1/0.8
  worse) and bar by bar with 2.5 s windows (look-alike bars, e.g. refrains/recapitulation, are cut out); candidates wait
  in `<key>|pending` (tagged with the score section's taughtAt) until a second take matches (`agree`: subsequence DTW
  cost ≤ 0.075 on the shared bars); `learnedSection` makes a taught-like section with `learned`, `bars`, `played`,
  `measure`, turns from the sheet music's pages a beat early (follower: `barTurns` gives them scoreLead and earliest);
  newer replaces older learned sections of mostly the same bars; ≤ 20 min learned, 10 min pending; not with one hand;
  dropped when the sheet music is re-added. `tests/learn-eval.js` (A A B A: 0 wrong bars, A's copies never learned, B
  learned, turns still on time with wrong notes). On the memo nothing passes yet (following isn't sure for long enough;
  one stretch refused for a look-alike place 0.51 vs 0.56): learning needs confident following first.
  **Speech filter** (features.js `speech()`): a piano's strongest peaks sit on the semitone grid (memo: 10 cents median),
  a voice's don't (25), and a voice's spectrum keeps changing: averaged over the last 0.5 s of sound (window restarts
  after 1 s of quiet), deviation > 20 cents and correlation with 40 ms before < 0.88, on after 8 frames, off after 25
  (the gaps between words; 8 left 2 talk jumps, 25 left 1 and scored best, 50.1%); the
  piano's own tuning is learned. `frame.speech`: the follower ignores such frames entirely (treating talk as silence
  cost 3 points through pause logic); teach/learn skip them. Memo: page changes while talking 3 → 1; talking that
  reaches the follower 47% → 23%; no false alarms on any synthetic performance.
  **Longer look** (`longerLook`, `longQuery` 10 s, `longRatio` 0.85): when several places fit the last 2.5 s alike
  (copies), the one fitting the last 10 s clearly better wins. Memo 46.0% → 47.9% (with the speech filter 47.4%).
  **I'm here**: press and hold a bar 0.5 s (`holdBar`, `barAt`): following → `follower.tellPlace(p)` (moveTo the bar's
  first frame, a learned copy preferred, anchor on that page as if turned to, `seen`); idle → starts Follow there.
  **Pick up where you left off**: `<key>|last` { played, page } saved at Stop (`noteLastPlace`), passed as `resume` when
  Follow starts on that page ±1: `choose()` uses it as `from` for copies. `tests/im-here.cjs`.
  **Pencil removal** on the server (clean.mjs `removePencil`, default on, `--no-pencil`): marks whose darkest pixel never
  reaches near-black (8-connected components under 230 with < 2% pixels under 40) are erased; thin printed slurs and
  accents go too. Henle 26/31 pages exact (25 before); memo following 47.4% → **57.8%**. Reader VERSION 8.
  **Bar repair** (`repairBars` in barnumbers.js; app: `printedCounts` from `pageBarNumbers` when the reader read the
  pianist's own PDF, kept in options): too few bars on a page → the longest bar ≥ 1.7x the page's median cut into
  pieces; too many → the shortest < 0.6x joined to its shorter neighbor on the line; pages that can't be made right are
  left. Test set (18 pages): 9 → 13 exact (with real Audiveris 5.9 output 9 → 11–12).
  **Note listening speed test** (Help → microphone check, `#noteSpeedBtn`) for the owner to report the iPad's number.
  **Not shipped (measured):** following by notes (Basic Pitch frames → chroma, reference straight from the written notes,
  floor 0.2): memo lookups 52% → 58% right, single pass 47% → 50%, but the model runs at 0.6x real time on a 4-core
  processor here (needs ~3x live); iPad graphics-chip speed unknown → the speed test. Mixing sound and notes: no
  better. Pedal filter: worse (see below). Audiveris "poor quality" (`-constant
  org.audiveris.omr.sheet.Profiles.defaultQuality=Poor`): 54.2% alone, 55.3% with pencil removal (pencil alone 57.8%).
  Combining two editions (Henle ∩ Peters notes by bar alignment): 47% → 31–37%. OpenScore: no Schumann concerto
  (songs and string quartets). homr (vision transformer OMR, pip, onnxruntime): bar counts 28/31 Henle pages (with every
  other line kept where it joins the solo and Klavier II into one part), memo 59.7% (59.5% on pencil-cleaned pages) ≈
  pencil-Audiveris 58.6%, but
  30–100 s a page on 4 busy cores (Audiveris ~20 s): over the 45 min job limit on the 2-vCPU server for 31 pages, no
  repeats/structure checked, extra Python stack. Scratchpad tools: `notes/noteeval.mjs`, `notes/multistart.mjs`,
  `notes/learneval.mjs`, `notes/speech.mjs`, `full/renum.mjs`, `homr/assemble.mjs`.
- **0.6.2 (the Schumann test, build 11; was called 1.0.1):** the owner read their Henle two-piano Schumann concerto (31 pages, scanned from
  a bound book: curved staff lines, pencil markings, four staves a line) from a cleaner copy (Edition Peters solo edition,
  21 pages, tutti printed in the piano staves, no bar numbers); memo of a practice session (files only in the scratchpad).
  Their points: the bar estimates in "Match the bars" were off (wanted the app to read the bar numbers), following jumped
  around, the highlight was wrong or missing or between lines (double bars?), a page with 3 bars of rest at its end didn't
  turn. Findings and fixes:
  **Bar boxes** (`engine/layout.js`): the scan's curve hid most staff lines from the row search (pages 1 and 13 found no
  bars, page 14 took each staff for a line of music). `straighten()` measures, in narrow strips, how far the lines move up
  or down from the strip beside (row profiles matched region by region), adds the shifts up from the middle and moves
  each column back; `findMeasures`/`findMeasuresByCount` work on the straightened page and `unstraighten` maps boxes back.
  Count mode now groups staves by the line joining a system at its left (`joinedStaves`, search window widened to
  +2.5 spaces, 88% ink) with `cleanGroups` dropping weak extra "staves" (pencil writing between staves) so systems are
  one size; else the old spacing rule. All 31 Henle pages: systems of 4 found (the cadenza 2). Count on Me / Encourage
  One Another: same or better (EOA page 6 now 12/12 on barlines; Count on Me page 6, half-width D.S./Coda systems, wrong
  before and after). `LAYOUT_VERSION` 3 (relayout reads the printed bar numbers first for pieces with page starts).
  **Printed bar numbers** (`engine/barnumbers.js`, `POST /v1/numbers`): `systemsOnPage` gives each system's place,
  staves, barline count (`bars`) and double bars; the app (`pageBarNumbers`, kept as `<key>|bars`) cuts out the corner
  above each system's start (`numberCorner`: −4 to +9 spaces, 5 spaces above, 3x, threshold 150, PNG) and the reader runs
  Tesseract (`--psm 6`, digits, `OMP_THREAD_LIMIT=1`, two at a time; the Dockerfile installs `tesseract-ocr`; pictures
  deleted at once; `DAILY_NUMBERS` 40; it runs without `TESSDATA_PREFIX`, i.e. with the Ubuntu package's own data: the
  4.1.0 data kept for Audiveris reads stray 1s into small numbers, "101" for 10, seen live; reader VERSION 6). `solveBarNumbers` picks one number per system by dynamic programming: OCR tokens
  (exact 0, a digit dropped or two tokens joined 0.8, last/first digits matching 1.2/1.4, read-but-different 3.2, unread
  1.4) and steps by the barline count (0.8 per bar off, believed only for 1–10 bars); states (bar counted from the start,
  printed offset) so numbering that starts again (movements, the sample's exercises) costs 2.5 (at an unnumbered line too).
  Henle: all 31 page starts right; Warm-ups 17, 33, 49 right; the blurry scan-test within 1. The Match card fills its
  boxes from it (`#barsReadNote`, boxes the pianist changed are kept; started already when the cleaner copy is sent);
  Sheet music options has **Read them from my pages** (`#barsReadBtn`). With printed numbers known, each page's boxes come
  from `findMeasures` with the printed bars per line and each measure goes into the box of its own (printed) number.
  **Edition drift** (`barMap`): the Peters reading has 511 bars numbered to 534 (Audiveris split some, dropped others: two
  page breaks and some systems missing) against 544 printed: 4 behind at letter G, 6 at H, 10 at the end, so page turns
  would come bars late. Typed/read page starts (printed) go through anchors (first bar, double bars both have within 4% of
  the even-spread guess, last bar; `MusicXML` double bars now `m.doubleBar` in score.js) to the reading's numbers; between
  anchors the difference is spread evenly (185→180, true 181; 205→199 and 458→449 exact). `barInfo` numbers (reports,
  Go to bar) are the printed ones then. Double bars at line ends are too faint at 1100 px to find reliably (4 of ~8 found).
  **Rest turns** (`restTurn` in app.js): `staffInkInBoxes` measures ink besides the staff lines per staff per box (rest
  bars ~0.3–0.7%, bars with notes 3%+); addScore marks `rests[measure]` when all the pianist's staves (ticked parts' staves
  for the same PDF; all staves when they match; the top pair of a 4-staff line for another edition) are under 1.5% (boxes
  over 6% of the page wide). Following, when the rest of the page is rests for the pianist and they've been quiet 0.6 s (or
  1.5 s with one bar of slack), the page turns ("rest" in the turn log); not in two-up or half-page view, not past a loop.
  Checked with the memo: Henle page 3, bars 29–41 played, then quiet: turned to page 4 at once.
  **Following**: a so-so match on the page showing (`weakRatio` 0.76 for score sections) is taken after 3 lookups in a row
  agree and move on with the playing (`weakOnPage`, `weakVotes`): the Peters reading fits real playing at only 0.45–0.7 of
  the background, so nothing passed as good and the follower could search 17 s on the right page; synthetic suites
  unchanged (24/24, 44/45 31/32 0 stray, 14/14, rondo 42/42, score-eval all pass). Not fixed: the recapitulation repeats
  the exposition note for note (bars 22–41 = 271–290) and the reading is rough, so after a restart without flipping the
  page it can pick the other copy; talking makes it jump (the memo has speech). Audiveris on the Henle pages themselves
  (2 pages tried): 15 bars for 12, parts garbled; the cleaner copy is the right route for that scan.
  Also: the setlist chip shows " · 2/5" again (phasec), `layoutOnPage` gives each box's bar number and rest flag. Tests:
  `tests/barnumbers-unit.js`, `tests/barnumbers-app.cjs` (Warm-ups read in the browser through a local reader, Read
  them from my pages), reader-app (the card fills from the scan's numbers, within 2 bars), reader-server (numbers).
  Privacy, support and open-source pages and the About line mention the corner pictures. Version 0.6.2 (then called 1.0.1), iPad build 11.
  **Reading disclaimer** (owner, before the App Store upload): a quiet `.caveat` box (info icon, `--well` background)
  "Reading isn't perfect yet … We're working on making it better" in the Read the music card and in the Piece panel
  (`#readCaveat`) for sheet music the reader made (`readByApp` on the section, kept when the same file is added again),
  plus a line in Help → When the music can't be read.
- **0.6.1.1, build 10 (long names; was called 1.0):** the owner's long piece title ("Ethan Piano Concerto-Konzert I") with "Reading the
  cleaner copy: page 1 of 21…" ran into Rename/Remove in the library (the actions were pulled up with a negative
  margin). Library cards now keep room for the actions under the words (`.lib-open` padding-bottom, actions absolute
  at the bottom), names and statuses are clamped to three lines (full text in `title`), Rename hides while "Tap again
  to remove" asks; the setlist chip keeps its count ("2/5") while the name gives way; setlist rows wrap; bookmarks
  wrap; replay/hear titles ellipsize; names without spaces wrap anywhere (eyebrows, titles, lesson info, toasts); on
  narrow screens the menus sit under the top bar across the screen (`--rail-bottom`, set from the rail's size).
  `tests/long-text.cjs` opens 25 screens with very long names and messages at iPad portrait, landscape, iPad mini and
  phone sizes and fails on text overlapping text or buttons, cut off without an ellipsis, spilling out of its box or
  off the screen. iPad build 10.
- **0.6.1.1 (planned launch, 2026-11-29; was called 1.0):** the owner tested 0.6.1 and meant to submit it (builds were
  uploaded to App Store Connect, none released; the launch is the 1.0 above). Build 9. Checked live first: reader version 4,
  Count on Me read through api.atlas619.com in 192 s (6 pages, the Audiveris patch works), site and support guide up.
  Coherence pass: README (version, reading/cleaner copy, no Mac helper, privacy and server links), store description
  (cleaner copy line; 3895 characters), release checklist (account and 1.0 done, 10 screenshots, after approval swap
  the website's "Coming soon to the App Store" for the App Store link). A daily scheduled task ("ScoreAtlas daily maintenance", 09:47 UTC,
  a fresh session each day) checks feedback (App Store reviews via the iTunes lookup/RSS for `com.atlas619.scoreatlas.app`,
  GitHub issues via REST `repos/GodIsGood-code/ScoreAtlas/...`, the owner's Gmail if the task has the connector, a web
  search), does a health checkup (`/v1/health`, a live Warm-ups reading, site and web app pages, Pages deploys, the
  quick tests) and the Audiveris check (tests a new release against the pinned one and switches `AUDIVERIS_TAG` only
  when it reads at least as well). Feedback is reported with a game plan, never fixed without the owner's approval.
  Each run reads `maintenance-log.md` first (decisions that carry over, e.g. Audiveris tags already tested: never test
  those again) and ends by adding a few dated lines to it and pushing (public repo: nothing personal).
- **0.6.1:** owner: Audiveris couldn't read their Schumann PDF; they want to send a cleaner PDF instead, see why a
  reading failed, a troubleshooting page, and the best possible UI. **Failure reasons**: the reader keeps the log
  lines that explain a failure (`j.signs`: too low interline, no regularly spaced / significant black lines, flagged as
  invalid, raw line clusters: 0, Error in performing; page from "[name#N]", page 1 for a one-page PDF) and
  `failureReason` → `{ code: no-staves|low-res|page-error|timeout|unknown, pages }` in `GET /v1/jobs/:id` (`reason`);
  checked on real Audiveris failures (a tiny scan: no-staves; a page of words: low-res; the old Count on Me crash:
  page-error). Reader VERSION 4. App: `failureText` (reader.js) in plain words; the failure box offers **Try a cleaner
  copy**, **What can I do?** (`openHelpAt("readHelp")`: Help → "When the music can't be read", each reason with what
  helps; same on the support page) and Dismiss; the button says Try again. **Cleaner copy** (`#cleanBtn` link under
  the button for pieces without sheet music, `#readClean` on failure, `#cleanAgain` in Sheet music options; hidden
  `#cleanInput`): `readCleanerCopy` counts its pages with PDF.js and sends it with `other: { name, pages }`
  (`Reader.start(key, name, bytes, other)`, kept on the job and in `<key>|read`); progress says "Reading the cleaner
  copy". Same page count → added as it is; otherwise `openBarsAsk`: the "Match the bars to your pages" card shows the
  top-left corner of each of the pianist's pages (`drawCorner`) with the first bar, guessed by sharing the bars out
  evenly; Follow with these → `addScore(..., { pageStarts })`; Later → `pendingMatch` and the `#matchStatus` box
  ("Match the bars"). (Counting barlines on the pianist's pages to guess better was tried and dropped: stems in choir
  scores counted as barlines, pages off by up to 55.) **UI pass**: Piece panel status chip (`#readyChip`: Ready to
  follow / Not ready yet), the note under the buttons depends on readiness (`#turnNote`), "Or" row for the other ways
  (Add a sheet music file, Teach), library cards wider (280 px) with Rename/Remove side by side. Tests: reader-app
  (stand-in fails "on page 2", the guide opens, a same-pages cleaner copy, a 4-page copy for a 3-page piece matched
  with 6, 11); the stand-in reader in tests now waits for the old one to exit (a leftover held the port).
  Version 0.6.1, iPad build 8.
- **0.6.0.3:** the owner's 0.6.0.2 test (Encourage One Another read by the server and followed well on a run-through;
  Count on Me not read; memo of the run-through, files kept only in the scratchpad). **Count on Me**: Audiveris 5.9.0
  crashed in `MetronomeInter.create` (IndexOutOfBounds: a tempo marking whose "=" is in the line's first word makes
  it look at word −1), the sheet failed and the book wasn't exported at all; still in Audiveris master. The server's
  Dockerfile now patches it (perl, with a grep check; open-source page says so); read here it gives 70 bars on 6
  pages. Reader VERSION 3. **Start flicker** (reproduced from the memo: page 3 at 13.7 s, back at 14.2 s): the first
  lookup may leave the start page when strong and ≤ 0.6× the best there; until the music has been heard on the anchor
  page (`anchor.seen`) that now also needs two lookups ≥ 0.4 s apart agreeing (`anchorVote` in `leavesAnchor`); memo
  replays from several start points: no flicker; engine 24/24, practice 44/45 31/32 0 stray, sections 14/14
  unchanged. **Bar boxes** (`engine/layout.js`): `extent` was the first 20-px dark run per line in a ±1-row band, so
  hole punches in the margin became the staff start (a "bar" over the margin and two bars merged) and a slightly
  tilted scan's lines left the band (last bar cut short); now a column is staff when ≥ 3 of 5 lines are inked within
  ±0.3 space and the spaces aren't all solid (solid columns = blob/thick barline, neutral), the staff is the longest
  run with gaps ≤ 2 spaces, and a system's edges are the median of its staves'. Systems: `bySystemLine` groups
  staves joined by an inked column near their left ends (choir staves with lyrics have gaps as big as between
  systems; Count on Me's page 4 was grouped wrongly by spacing), used when it gives exactly the wanted count (only
  weak lone staves may be dropped), else the old spacing rule. `LAYOUT_VERSION` 2 on score sections: `relayout` re-adds
  the sheet music of pieces with older boxes when opened. **Loops**: an automatic turn to a page past the loop's last
  bar's page is held (`onTurn` sets `follower.page` back), half-page turns too; `loopCatchUp` turns once the pianist
  is heard past the loop. `tests/loop-turn.cjs`. iPad build 7.
- **0.6.0.2:** owner (first time on the iPad app): tapping Read the music for me several times queued the piece
  several times. Cause: the reading was only counted once the upload (a few seconds) had finished, so the button
  stayed tappable and each tap (with "always read" on) POSTed again. Fixes: `Reader.start` counts the job at once
  (`state: "sending"`, no id; a second start for the key returns it), the constructor keeps one job per piece (the
  newest; the others DELETEd on the server) and marks an interrupted "sending" as failed; **the button is the
  progress** (`#readBtn` with `.read-fill` scaled by `--p` from `readingShare`, `#readLabel` "Sending the PDF…" /
  "Waiting to be read" / "page 3 of 8" / "Almost ready", disabled while busy or while the card is open
  (`readAsking`); `#readStop` Cancel beside it; on failure the button says Try again and `#readStatus` shows the
  error with Dismiss; `#readRetry` gone); the server reuses a queued/reading job for the same PDF (sha256) from the
  same sender. Tests: reader-server (twin), reader-app (ten taps, one reading). iPad build 6.
- **0.6.0.1:** the owner asked for the most aesthetic website possible, a logo with an atlas, and complicated classical
  music in the hero instead of the Warm-ups. **Logo** (`icons/logo.svg`): an eighth note whose head is a brass globe
  (meridians, parallels, a faint orbit) on deep ink; `tools/make_icons.cjs` (Chromium) renders every icon from it
  (App Store 1024 RGB, AppIcon, launch screen, web icons, site favicon); `tools/make_icons.py` removed. **Hero music**:
  Chopin's Étude Op. 10 No. 12 in the Mutopia Project edition by Roland Goretzki (public domain; mutopiaproject.org
  ChopinFF/O10/op-10-12-wfi), read by Audiveris here (all 84 bars), played to the fake microphone by
  `tools/synth_wav.mjs` (the app's synth), shot by `make_screenshots.cjs hero` (`HERO_DIR` with etude.pdf, etude.mxl,
  play.wav; files hand-delivered inside the page because Playwright's setInputFiles drops accented names; the app
  itself handles them). **Website** redesigned (`site/index.html`, `site/site.css`): ink hero with a faint atlas
  (meridians) and brass glow, Fraunces 400/600 with italics (added to `site/fonts/`), gold gradient italic accents,
  the Étude on a tilting iPad that settles flat on scroll and overlaps the paper section, promises strip, roman-numeral
  steps, alternating features in iPad frames, an ink quote band with staff lines, privacy cards, closing call, ink
  footer with the image credit; scroll reveals (IntersectionObserver, off with reduced motion), paper grain; document
  pages restyled (`tools/make_site_pages.py`). The server picks the site up from GitHub by itself. App Store
  screenshots: 10 (the two Étude shots first). iPad build 5.
- **0.6 live (server up 2026-11-29):** Hetzner **CX23** (2 vCPU, 4 GB, Helsinki, about $7/month: US locations cost
  several times more and CX33 was unavailable), so the setup chose 1 reading at a time (`-Xmx2500m`); the owner can
  Rescale to CX33/CPX32 later and then set `WORKERS=2` and `JAVA_OPTS=-Xmx3g …` in `/opt/scoreatlas/server/.env`.
  Domain at Cloudflare (DNS only), IP 2.29.212.135. Checked from here: site, www redirect, api health, a real reading
  (Warm-ups, 4 pages in 56 s) and `tests/reader-app.cjs` with `READER=https://api.atlas619.com` all pass. The app's
  Privacy/Support buttons (Settings → About) now point at atlas619.com, plus Terms.
- **0.6 (built before the server was up):** the owner and their dad decided the biggest UI problem was having
  to find a MusicXML file for every piece; solution: run Audiveris on a rented server, with a website, **atlas619.com**
  (owner rents the server: Hetzner suggested, Ubuntu 24.04, 4 vCPU / 8 GB; owner buys the domain; app ID now
  `com.atlas619.scoreatlas`; all before the App Store launch). **Server** (`server/`, owner steps in
  `server/README.md`): `reader.mjs` (Node, no dependencies; API and limits in the README; files deleted once read /
  fetched / after `KEEP_MIN`), `Dockerfile` (Audiveris 5.9.0 built from its tag with jai-core commented out, Java 25,
  Tesseract eng+ita data from raw.githubusercontent.com (github.com/…/raw/ is refused through this container's proxy),
  node copied from node:22-bookworm-slim, non-root user), `Caddyfile` (atlas619.com serves `site/`, www redirects,
  api. proxies the reader, certificates automatic), `compose.yaml` (no capabilities, no-new-privileges, 7 GB limit),
  `setup.sh` (curl | bash on a fresh Ubuntu: Docker, ufw 22/80/443, 4 GB swap, unattended upgrades, clone to
  /opt/scoreatlas, `.env` DOMAIN, cron every 15 min → `update.sh`: hard reset to origin/main, rebuild only when
  `server/` changed; so pushing to main deploys). Measured: 4 clean pages 43 s, a 3-page phone scan 47 s; the
  Warm-ups sample came back as 55 of its 64 bars (Audiveris's accuracy). **App** (`reader.js`: `Reader` keeps jobs in
  localStorage `pt-reading`, polls every 3 s (15 s when offline), fetches the files, DELETEs the job, `onReady`; the
  server URL is `READER_URL`, overridable by localStorage `pt-reader-url`; a random `pt-device` id for the daily
  limit): `addFiles` offers to read PDFs that came without sheet music (`offerReading`: the `#readAsk` card, "Always
  read" → `pt-read-always`; skipped under `navigator.webdriver` unless `pt-test-read`), Piece panel `#readBtn` "Read
  the music for me" and `#readStatus` (progress, Try again, Cancel/Dismiss), library cards show `.lib-reading`
  (`LibraryUI` option `reading(key)`); the result is kept as `<key>|read` and added by `applyRead` when that piece is
  open and idle (now, or when it's next opened: `openPdf` calls it); several movements → the first is added (toast).
  `reader` is created at the top of app.js (screens can update before the rest of the module runs). **Website**
  (`site/`: index, privacy, support, terms, open-source (the Audiveris AGPL notice and source links), 404; `site.css`,
  fonts, screenshots resized; the document pages and the app's own privacy.html/support.html are written by
  `tools/make_site_pages.py`). Help, tour, store texts (privacy label: User Content, not linked, App Functionality;
  reviewer notes), checklists updated; the Mac helper is no longer mentioned. Version 0.6, iPad build 4. **Testing
  Docker here**: start `dockerd` by hand; Docker Hub rate-limits this container, so pull from
  `mirror.gcr.io/library/…` and retag; builds can't reach the internet directly: build a scratch copy of the Dockerfile
  with `--network host`, proxy build args, the proxy CA (`/root/.ccr/ca-bundle.crt`) and the host Java truststore
  (`/etc/ssl/certs/java/cacerts`) via JAVA_TOOL_OPTIONS, and apt pointed at https://mirrors.edge.kernel.org. (The links were switched once the server was live; see above.)
- **0.5.4.2:** the owner's launch polish list (free for the foreseeable future; no competitor comparison wanted).
  Top-bar version tag and "What's new" removed; a **Beta** pill on Check my notes (`.beta`); **open-source licenses**
  in Settings → About (`details.licenses`; Capacitor line `app-only`). **Accessibility**: `tests/a11y.cjs` (axe-core
  4.10.3 from `npm pack`, path in `AXE`) on ten screens in light and dark, all pass: the library card is now a
  `div.lib-piece[data-piece=NAME]` holding a `button.lib-open` (picture and name) beside Rename/Remove (tests select
  `.lib-piece[data-piece="…"]`), the color wheels' label moved to the inputs and their chosen state is `data-on`.
  **Speed** (`tests/speed.cjs`, Chromium CPU throttled 1/4/6x): listening keeps up at 6x (1.00), page turns 75–140 ms,
  following busy under 1% of the time, first launch with the sample ready 2.6/8.4/12.7 s, Hear the music starts in
  1–5 s, adding PDF+sheet music 1.2–6.2 s; nothing needed fixing. **Bug found by the screenshots**: the sample's
  MusicXML had no `<print new-system>`, so all of a page's bars were boxed as one line (wrong highlight, loops,
  tints): `make_sample_xml.py` now adds line breaks from Verovio's SVG systems, addScore finds the lines from the
  picture (`findMeasuresByCount`) when a file never starts a new system, and `fixSample()` re-adds the corrected
  sheet music when an old copy of the sample is opened. **Store**: `release/app-store.md` final for 1.0 (description
  3504 characters), `release/screenshots/` (8, 2064×2752 and one 2752×2064, made by `tools/make_screenshots.cjs`
  from the sample only), checklist updated; privacy page mentions kept takes. iPad app CFBundleVersion 3.
- **0.5.4.1:** owner: in Move mode the Pencil drew and markings wouldn't move. Cause: GitHub Pages serves files with
  `max-age=600`, so right after a publish the browser can mix new files (index.html/app.js with the Move tool) with an
  old cached marks.js (no "move": unknown tools draw like the pen); reproduced by serving 0.5.3's marks.js with the
  new app. Fixes: sw.js fetches the app's own files with `cache: "no-cache"` (revalidate; cache `page-turner-v5`);
  marks.js exports `MARKS_BUILD` (2), read through a namespace import in app.js (a missing named import would stop the
  app), and a mismatch clears the kept caches and reloads once (`pt-reloaded` in sessionStorage). Bump `MARKS_BUILD`
  (and app.js's check) when app.js starts relying on something new in marks.js. iPad app: CURRENT_PROJECT_VERSION 2.
- **0.5.4:** the owner's tweak request: move markings after placing them, and pinch while marking (they zoom in to
  write small). **Move** tool in Mark (`data-tool="move"`, first in the row): `hitAt` finds the topmost marking within
  16 px (`bounds` for text/stamps/notes, points for strokes), dragging shifts it (`shift`) with a dashed brass outline
  (`drawWith(page, null, picked)`), undo entry `{ moved, from }`; on an empty spot it lets the stand handle the touch
  (one-finger pan when zoomed; a tap never turns the page while Mark is on). **Pinch in Mark mode**: the stand's
  capture handler counts only non-Pencil pointers; a second finger starts a pinch with any tool and
  `marks.cancelActive()` drops the stroke/tap/drag the first finger began (erasing so far stays undoable); marks are
  disabled while `pinch`. Stamps, finger numbers and text are placed on pointerup (a tap: under 14 px of movement), not
  pointerdown. test17.cjs covers it (pinch draws nothing, a stamp dragged 120×60 px, Undo, no page turns).
- **0.5.3:** the owner's picks from Claude's clutter review. **Practice → History**: the report panel (`#report`) became
  "Practice history" with tabs (`#historyTabs`, `historyTab`, `setHistoryTab`, `openHistory`): Last session (the
  report; heat tints and note badges show only on this tab), Kept takes (`showTakes` renders into `#takesBody`) and
  Journal (`showJournal`); Stop opens it on Last session; the journal and takes panels and the menu's report /
  listen back / takes / journal items are gone (Listen back sits in the panel's head). **Microphone check** moved from
  the Piece panel to Help → "Check the microphone and the pedal" (`#micCheck`; drawn only while open; a microphone
  problem opens it, with app-specific wording in the iPad app). **Stamps**: the owner wanted more, not fewer: 41
  (`STAMPS`: ppp…fff, fp, sf, sfz, rf, hairpins, cresc./dim./rit./accel./a tempo/una corda/tre corde in italic words,
  accent, marcato, staccato, tenuto, fermata, tr, mordent, turn, arpeggio, 8va/8vb, breath, caesura, Ped., release,
  segno, coda, circle, check, glasses); the stamp row scrolls sideways inside the toolbar (`.markbar` no longer
  wraps: in a wrapping column flex each line grew to its content). **Sample with sheet music**:
  `samples/warm-ups.musicxml` (`tools/make_sample_xml.py` joins make_sample.py's four pages with `<print new-page>`,
  parts named Piano right/left hand); on first launch `addSample` puts the sample in the library and adds its sheet
  music (`pt-sample-added`; skipped under `navigator.webdriver` unless `pt-test-sample` is set; native-sim checks it);
  followed from `warmups_play.wav`, each page turns about 1.3 s ahead. Reviewer notes updated.
- **Test 17:** the two features the owner picked from Claude's short list, and **App Store packaging** (owner has
  Xcode). **Pinch to zoom** (`zoom` { z, x, y, res } in app.js): two pointers on the stand zoom around their midpoint
  (`zoomTo`, CSS transform on `.sheet`, 1–4x), one pointer pans while zoomed (taps still turn pages; a drag isn't a
  swipe), clamped so the music covers the screen (`clampZoom`), Ctrl+wheel on a computer; 300 ms after the fingers
  stop the pages are drawn again at 1.5/2/3/4x resolution (`zoom.res` in `layoutKey` and the render scale); a turn
  keeps the zoom and shows the new page from its top; "Whole page" chip (`#zoomChip`); not in Mark mode or locked;
  a new piece starts unzoomed. **Kept takes**: Keep this take (report, or the replay bar's `#rpKeep`) saves the last
  session as `<key>|take|<id>` { name, date, rate, duration, startTime, samples: Int16 16 kHz (about 2 MB a minute),
  track: bar every 0.1 s (`barTrack`), turns, firstPage, hand } with an index `<key>|takes`; Practice → Kept takes
  (`showTakes`): play (replay now takes any recording: `startReplay(at, R)`, `replay.R`, `R.track` for the
  highlight, `#rpTitle`), rename, share as WAV, delete; removed with the piece, moved by Edit pages, in backups.
  **Fonts** built in (`vendor/fonts/`, Fontsource woff2, OFL) instead of Google Fonts; privacy page updated.
  **iPad app** (`native/`, Capacitor 8.6.0, Swift Package Manager): `npm run build` = `copy-web.mjs` (sw.js's file
  list + licenses → `www/`) + `npx cap sync ios`; `ios/App/App/public/`, `capacitor.config.json` and `config.xml` are
  committed so the owner's Mac needs only Xcode (Capacitor itself comes from GitHub through SPM). App ID
  `io.github.godisgoodcode.scoreatlas` (owner may change it), iPad only (`TARGETED_DEVICE_FAMILY = 2`), iOS 15+.
  `SceneDelegate.swift`: `ScoreAtlasViewController` (a `CAPBridgeViewController`) with a `scoreAtlas` message handler
  ({ ready } → hands over waiting files; { keepAwake } → `isIdleTimerDisabled`); files opened with ScoreAtlas (cold
  start or later) are copied to tmp/Opened and passed to `window.scoreAtlasOpen(fileURL, name)`, which fetches them
  through `Capacitor.convertFileSrc` and calls `addFiles`. Info.plist: microphone text, PDF / MusicXML / .scoreatlas
  document types (imported UTIs com.recordare.musicxml[.compressed], exported io.github.godisgoodcode.scoreatlas.bundle),
  `LSSupportsOpeningDocumentsInPlace` false, `ITSAppUsesNonExemptEncryption` false, arm64. Web side: `NATIVE`,
  `native(msg)`, `.native` on `<html>` (`.web-only` / `.app-only` help lines), links to privacy/support/the Mac
  helper are absolute (they open in Safari). Icon and launch screen drawn by `tools/make_icons.cjs` from `icons/logo.svg` (since 0.6.0.1: a note whose head is a globe).
  `native/README.md`: the owner's steps (GitHub Desktop, open App.xcodeproj, Team, Run; Developer Mode; archive and
  upload) and how to update. Not built here (no Xcode in the container): the Swift was checked against Capacitor 8's
  sources; the owner's first run is the real test.
- **Test 16:** the owner's Test 15 feedback (liked everything; following tracked well on run-throughs and better in
  practice, but still went to the wrong place at times while they played something on the page; asked for a pen-size
  slider, a color wheel, typed metronome tempo and more beat types; couldn't verify Check my notes, so Claude was to
  verify it from their recording) plus features 1–6 and 8 of the suggestions, the easier sheet-music import, a Mac
  helper, and a UI remap ("the absolute best possible"). **UI:** top bar Library · page · Mark · **Practice** (menu:
  Hands Both/Left/Right, Loop a passage, Trouble spots, Hear the music, Metronome; Last session's report, Listen back,
  Practice journal) · View (display, lock, Settings/Help) · Follow · Piece (page turning, **Pages → Edit pages**,
  Share, microphone). Under 1060 px the tools' labels sit under their icons (`.btn.tool` column). A brass dot on
  Practice while a loop, one hand or the music is on. **Mark toolbar**: tools row (Pen, Highlight, Text, Stamps, 1–5,
  Eraser; Undo, Clear page, Done) and an options row (3 inks + `<input type=color>` wheel; highlighter colors + wheel;
  fingers; stamps drawn on canvases; size slider 0.3–3), kept in `pt-pen`. Stamps (`STAMPS`, `drawStamp`: pp…ff, sfz,
  hairpins, accent, staccato, tenuto, fermata, breath, caesura, Ped., release, circle, check, glasses) as
  `{ t: "stamp", k, x, y, c, z }`; text notes `{ t: "note", s, ... }` typed in `#noteInput`. **Metronome card**: typed
  tempo (`#metroTempo`), slider 20–300, tap tempo, beats 1–12 over 2/4/8 (compound x/8 grouped in threes), 1–4 clicks
  a beat, tempo name, beat dots, draggable; `pt-metro`; the ladder compares in the metronome's own beats.
  **Hands** (`keepHand` in score.js; notes now carry `staff`): one-hand reference built by `handLesson` (cached per
  piece and hand), used by Follow, Hear the music and Check my notes; session summaries keep `hand`. **Hear the music**
  (`startHear`): the score (one hand if chosen) synthesized from the first bar on the page showing, up to 4 minutes,
  speed 40–150% (re-synthesized from the playing bar), highlight and pages follow; mode `hear`. **Trouble spots**
  (`engine/trouble.js`): bars scored from the last 8 sessions (hesitations, Check my notes results kept as
  `notes.byMeasure`, bars under 0.75x the tempo around), passages of up to 4 bars; tapping one sets the loop, opens the
  metronome at 70% of the pianist's tempo there with the ladder up to it, and moves to the next spot at the goal.
  **Mistake history**: Check my notes results saved in the session summary (`keepNoteCheck`); the journal's "Notes over
  time" (`noteHistory`: per-100 rate chart, bars still tripping, bars fixed). **Not in my music** (report) adds notes to
  `<key>|ignore`, skipped by `checkNotes`. **Edit pages** (`pages.js`, pdf-lib 1.17.1 in `vendor/pdf-lib/`): thumbnails,
  move, turn, take out (blank pages found by ink), add pages from PDFs; Save replaces the piece (new key: markings
  remapped with rotation by `remapMarks`, bookmarks, practice history, setlists moved, old piece removed, sheet music
  re-added with its options; taught sections dropped), or Save as a copy. **Add music** (Library; `importer.js`
  `pairFiles`): several files at once; PDFs paired with .mxl by name (`baseName` drops `.mvt1`, `(1)`, punctuation),
  sheet music for a kept piece of that name, a lone PDF + lone .mxl together, `.scoreatlas` bundles restored.
  **Share a setlist**: `makeBackup({ keys, setlist })` (those pieces' PDFs, lessons, markings; no practice or
  settings), opened with Add music. **Mac helper** (`mac/`): `Install ScoreAtlas Reader.command` finds Audiveris,
  writes `~/Library/Application Support/ScoreAtlas Reader/read.sh` (Audiveris `-batch -export`, copies the PDF and its
  .mxl into iCloud Drive/ScoreAtlas, notifications, log in ~/Library/Logs) and compiles a droplet app on the Desktop
  with `osacompile`; `mac/ScoreAtlas-Reader.zip` keeps the executable bit; tested here with stand-in Mac tools.
  **Following** (their recording, 6.8 min of practice): the reference built from sheet music had no quiet before
  bar 1 while the live query began with quiet, so starting at bar 1 matched badly and Follow jumped to identical bars
  25–27 on page 3: `search()` now drops quiet before the playing (when 0.8 s+ of it remains); the page on screen when
  Follow starts holds like a flipped page (`anchor` from the constructor's `page`; the clock runs only while
  playing), and the periodic check goes back to the anchor's copy when it fits within `pageAmbiguity` of where the
  follower is (on rec3 with flips 93% → 95%, rec4 95%; synthetic suites unchanged); once the music has been heard
  on the anchor's page (`seen`), a jump elsewhere drops the anchor (the pianist moved on; teach-follow's restart). **Check my notes verified** on
  that recording: an independent onset-energy check from the audio (FFT at the written pitch's harmonics) shows
  flagged-missed notes have little new energy (median 0.6 versus 2.3 for notes judged played; about 88% look truly
  absent); the false flags came from wrong bar times (follower on another copy, squeezed bars): runs of playing with
  over 40% of notes not found are now left out (`runUnsure`): 204 → 127 missed of 1249; 13 notes flagged every time
  (likely OMR additions or notes the owner leaves out) → Not in my music. Release checklist updated
  (`release/README.md`), store description (3278 characters) and support page mention the new features and the helper.
- **Test 15:** the owner's Test 13/14 feedback ("really like all the features", UI good; followed well on
  run-throughs but had trouble finding them in practice: even after flipping to the page, it skipped to a section that
  was only similar), plus **wrong-note detection** (roadmap step 14). US spelling everywhere ("Practice", the owner
  lives in the U.S.). **Pen sizes** in Mark (thin, medium, thick: `marks.size` scales pen, highlighter and fingering
  numbers). **Page anchor** (follower): the page the pianist turned to holds for 30 s (`anchorTime`, renewed while
  they play on over natural turns); a lookup or the periodic check may leave it only with a strong match at most 0.6x
  the cost of the best place on that page or the pages beside it (`anchorRatio`, `anchorBest`, `leavesAnchor`;
  otherwise a lookup takes the anchor's best place if it is good, or waits); score sections' `alikeMargin` 0.03. On
  their recording with flips simulated at each restart: right page 86% → 93% (without flips 76% → 83%); synthetic
  suites unchanged. **Check my notes** (practice report, with sheet music): `pitch.js` runs Spotify's Basic Pitch
  (`vendor/basic-pitch/`, Apache-2.0, patched to free its tensors) on TensorFlow.js 3.21.0 (`vendor/tfjs/`, WebGL,
  else CPU), loaded on first use, over the session's recording (the stretches played with sheet music, the last 12
  minutes) in 30 s pieces; `engine/notecheck.js` compares the notes heard with the written ones timed from the
  report's bar entry times (see Code). Results in the report (worst bars, "missed E5 · played F5 for E5") and red
  badges on those bars while it's open; `pageTurner.notecheck`. `tools/basic_pitch_node.mjs` runs the same model in
  Node; `tests/notecheck-eval.js` scores it on the synthetic `mistakes` performance.
- **Test 14:** features the owner picked (1, 3–7 of the suggestions): **backup and restore** (`share.js`:
  `makeBackup` zips both IndexedDB stores (typed arrays as binary entries) plus settings into a `.scoreatlas` file;
  `restoreBackup` puts them back, merging setlists; Settings → Backup), **practice journal** (`journal.js`: minutes a
  day for two weeks, bars getting faster, still-tricky bars, recent sessions; Piece → Practice journal), **metronome
  and tempo ladder** (`metronome.js`: visible beat, optional click (the mic hears it); with a loop, each clean
  repetition at ≥ 93% of the ladder tempo steps it up toward a goal; View → Metronome), **go to** a page, a bar
  (with sheet music) or a bookmark (`<key>|bookmarks`; tap the page number), **trim margins** (ink bounds per page
  from a small render, PDF.js viewport offset; `canvas.crop`; boxes and markings go through `shownX/shownY` and the
  markings layer's crop) and **dark pages** (CSS invert on `.page`), **share with a teacher** (a PDF with markings
  drawn in, built by `buildPdf` from JPEG pages; the last recording as WAV; through the share sheet or a download).
  `tests/extras.cjs` and `tests/extras-unit.js`. The owner's name and email are on the privacy/support pages at
  their request.
- **Test 13:** release groundwork. `release/` holds the App Store listing (`app-store.md`: name, subtitle,
  description, promotional text, keywords, category, age rating, microphone permission text, App Privacy answers
  "Data Not Collected", reviewer notes, screenshot plan; lengths checked) and a release checklist (`release/README.md`).
  `privacy.html` and `support.html` (styled by `doc.css`) are the policy and support URLs on the live site; contact
  is the owner's name and email, which the owner asked to publish (Ethan Chen, heart.of.Eitanium@gmail.com), plus the GitHub issues page. The app will launch free (owner). In the app: **Settings**
  (View menu or the Piece panel): turn pages earlier/later (`turnShift`, −1 to +1 s, applied through
  `followSettings()` to `anticipation`/`scoreLead` at the next Follow), bar highlight, tap/swipe to turn, keep the
  screen on, appearance Automatic/Light/Dark (`data-theme` on `<html>`, dark tokens also under
  `:root[data-theme="dark"]`); kept in localStorage `pt-settings`. **Help** panel (guide plus troubleshooting).
  **Welcome tour** (6 steps) on first launch (`pt-welcomed`; skipped when `navigator.webdriver`, i.e. in tests;
  `pageTurner.showTour()`), again from Settings or Help.
- **Test 12:** a design pass at the owner's request ("make it look and feel as good as possible", full
  liberty) plus the name ScoreAtlas. Warm paper-and-ink palette with one brass accent (tokens on `:root`, dark mode
  redefined), Fraunces for titles, inline SVG icons (a `<symbol>` sprite in index.html). Top bar: the piece's name is
  the Library button; a page pill in the middle; Mark, View, Loop with labels (icons only under 760 px), Follow as the
  main pill button (brass and a pulsing microphone while listening), Piece. Without sheet music or teaching, Follow
  opens the Piece panel and explains (`data-ready="false"`) instead of being disabled. The Piece panel (`#card`)
  holds page turning (lesson info, Add sheet music, Teach, Forget, Sheet music options as a fold-out), practice
  (report, listen back), the microphone check and "What's new". Teach closes the panel; a Done button sits in the
  "Teaching…" bar (`#teachDone`). One panel at a time (`closePanels`), the library dims the music (`#scrim`), Esc
  closes things. The Pencil marks only while Mark is on (owner's request: no accidental marks); the page gets a brass
  outline in marking mode. Live address after the rename: https://godisgood-code.github.io/ScoreAtlas/.
- **Test 11:** Phase C everyday essentials (roadmap steps 10–13), built at the owner's request without
  waiting for Test 10 feedback (they'll send it with a recording). **Library** (`library.js`, storage in `store.js`:
  `piece|<key>` bytes, `meta|<key>` { name, pages, added, opened, thumb }, `setlists`): every PDF opened is kept (also
  the one left open from before); open, rename, remove (also its lesson, markings, practice history); "Add a PDF";
  replaces the Open PDF button. **Setlists**: make, add pieces, reorder, play; the pedal past a piece's last page opens
  the next (back before page 1: the previous, at its end), Follow carries on (the pedal press allows the microphone);
  a chip in the top bar (app and file name hidden meanwhile). **Pencil** (`marks.js`): the Pencil draws any time;
  ✎ opens the Mark toolbar (black/red/blue pen with pressure, highlighter, fingering 1–5, eraser removing whole
  strokes, Undo, Clear page) and lets a finger draw; touches within 0.6 s of the Pencil are ignored (palm); strokes in
  page fractions, saved as `<key>|marks`. **View** menu: two pages side by side when sideways (pairs 1–2, 3–4; turns
  by two), half-page turns (the next page's top over this page's bottom, split at the blank gap between systems
  nearest the middle; forward goes half then full; while following, half when the highlight reaches the bottom half,
  or halfway through the page's stretch of a taught lesson), and Lock for performing (taps and Pencil do nothing,
  controls hidden, the pedal still works, hold the lock button ~1 s to unlock). Pages are drawn as `.page` units
  (PDF canvas + markings canvas); `shown` lists what is on screen and which part of each page, and highlights,
  loops and practice tints are placed through `entryFor`. Controls over the music no longer count as page taps
  (a tap on the Mark toolbar used to turn the page). **Offline** (`sw.js`): keeps the app's files (network first
  with a 4 s fallback to the kept copy, so updates show at once online; vendor files and fonts kept as they are);
  `manifest.webmanifest` and icons for Add to Home Screen; a "works without Wi-Fi" line in the card.
- **Test 10:** record and replay (roadmap step 9) and a "music starts on page" option. Follow records the
  microphone (`engine/recorder.js`: 16 kHz, 16-bit, on the engine's clock, up to 30 minutes, in memory only); after
  Stop, "▶ Listen back" (practice report or steps card) plays the last session with the highlight (from the
  PracticeLog's positions) and the pages (from the highlight, else the session's turn log) following; −5 s / +5 s,
  a slider, Done; ▶ next to bars in the report plays that moment (a second early). Sheet music options: "The music
  starts on page" (`firstPage`: `shiftPages` for the file's own pages, `withPageStarts(score, starts, first)` with
  bar numbers) so one movement of a multi-movement PDF can be added at a time (only one sheet music per PDF).
- **Test 9 feedback and fixes (published before Test 10):** the owner: "went pretty well"; turns and following much
  better; a little trouble from the bottom of page 5 to the top of page 6; refrains still occasionally jumped to a
  copy on another page although the page showing had one; flipped practice skips went decently; loops worked; report
  "somewhat accurate"; asked for a movable report panel. Their recording: the page 6 turn came during bar 55, they
  held bar 56 for 4.4 s and the follower was then lost 3.5 s (bars 49–60 repeat the same 4 piano bars). Fixes: a
  sheet-music turn never comes before the old page's last bar has begun (`earliest` per turn, 0.2 s into that bar);
  just after losing the pianist, the last 0.8 s is matched against the 5 s after where they were (`nearLost`, two
  agreeing checks) — lost 0.5 s there now; a copy on the page showing (or the next) wins within 1.3x of the best
  (`pageAmbiguity`); the report panel and the steps card can be dragged by their title (place kept).
- **Test 9:** practice tools (roadmap steps 6–8) plus fixes from the owner's Test 8 run. Practice: Follow
  with sheet music keeps a `PracticeLog`; Stop opens a practice report (bars practiced most, where they hesitated:
  slowed down, paused, or stopped and went back; tempo bar by bar for the longest run as a graph with a tap tooltip
  and a table; bars on the page tinted by how often they were played); a summary of each session is kept on the iPad
  (`<piece key>|practice` in the lessons store, last 50). Loop: the Loop button, then tap the first and last bar;
  Follow counts repetitions with each one's tempo (shown in the top bar and the report) and, when the pianist stops
  after the loop's last bar, shows the loop's first page again (as a flip hint). The fixes from the Test 8 run (Encourage One Another, a piano accompaniment with a
  two-part choir, scanned with Genius Scan; Audiveris split the choir into 12 parts with garbled names, which made
  "Parts I play" confusing; with only Piano ticked it followed much better; turns felt late; page 2 and 8 trouble;
  slow to find them after skipping in practice). Their recording showed the run-through tracked to within about
  0.1 s, but they lingered on the last bar of pages waiting for the turn (eyes read ahead of the hands). Fixes:
  piano parts ticked by default (`suggestParts`: named piano or 2+ staves, if they hold half the notes) and tiny
  misread parts grouped as one line, with note counts; sheet-music turns 0.5 s earlier (`scoreLead`) and the turn
  lead scaled by the pianist's pace (`pace()`); layout works on crooked phone scans (barlines may drift 2 px between
  staves, two-pixel-wide gray barlines, the staff's real top and bottom line found at each column, outer lines at
  their real positions, title text no longer taken for a staff) — all 10 pages exact now, was about half; practice:
  when copies of the music exist only on far pages, the earliest is picked instead of none, picks stay with the
  copy already chosen, and lookups agreeing for 1.2 s (`farAgree`) move to another page without a flip.
  `tests/real-eval.js` follows a real recording with offline-aligned truth (run-through plus practice sessions cut
  from it, with and without page flips); the owner's files are never committed.
- **Test 8:** fixes from the owner's Test 7 feedback plus two features they asked for. Feedback: "works
  pretty decent", but with passages that recur through the piece it jumped to other copies; turns sometimes came late
  enough that they had to pause; the highlight lagged and jumped back and forth; they couldn't try practice moves
  because the run-through had trouble. Fixes: common-sense rules (while the tracker matches well it never jumps; a
  lookup that lands on another page needs a strong match, or a page flip, or a just-after-pause neighbor page; after a
  pause or when lost, prefer the copy right ahead of where they were), sheet-music turns a full beat early, a quiet
  1.5 s lead-in so bar 1 isn't lost to the room-noise warm-up, page turns wait while the tracking races ahead of the
  pianist's pace (`racing`), and a smoothed highlight (`engine/marker.js`). Features: **bar numbers per page** (sheet
  music from anywhere, e.g. MuseScore, with the owner's own PDF: they type the first bar of each page from page 2; the
  measures are found on the PDF by counting barlines) and **parts I play** (only those parts are in the reference;
  passages where the pianist rests are squeezed out like silences). Both are under "Sheet music options" in the card,
  stored with the sheet music (`scoreFile`, `options`, `partList` on the section), and Apply rebuilds the section.
  The owner is working on Schumann's Piano Concerto (Henle two-piano edition); Audiveris couldn't finish reading it,
  so MuseScore MusicXML plus bar numbers plus the solo part is the suggested route (or Teach).
- **Test 7:** sheet music, no teaching (roadmap steps 4 and 5). "Add sheet music" takes the piece's MusicXML
  (.mxl from Audiveris on the owner's Mac; the owner chose Audiveris), finds its measures on the PDF's pages, synthesizes
  a reference performance in the played order (repeats, endings, D.C./D.S., coda, Fine) and adds it as a section;
  Follow then turns pages without teaching and highlights the measure being played. Taught sections still work and win
  where they fit better. Also fixes from extra turn-critical tests (see Test 6 feedback below).
- **Test 6:** Test 5 plus steadier following. Owner's feedback: sections joined seamlessly, it found them, random
  playing rarely fooled it; twice a turn came late or not at all; asked for more tests to iron out bugs. Turn-critical
  tests found a late turn when resuming right before a turn (pause hold released too slowly); turns are now confirmed
  by either the search check or the tracker's own match versus a random moment (`trackRatio`), which also releases
  the pause hold after 0.3 s of good tracking. The owner's Test 4 feedback: found them in about a second
  after a skip, corrected wrong pages quickly, no early/late/missed turns, but random playing sometimes changed the
  page; they asked for fewer false matches and faster finding. Test 6 checks matches against how well a typical
  place fits (see below), confirms each page turn, notices being lost, and looks up after 0.8 s instead of 1.2 s.
  The owner also asked for bigger checkpoints: do several roadmap steps before each test.
- **Test 5:** teach in sections. Teach starts from the page on screen; each Teach adds a section to the
  piece's lesson (`{ version: 2, sections }`), a new section that fully covers an older one replaces it, and a Forget
  button clears the piece. Follow tracks within one section and searches all of them; at a section's end it looks
  for the pianist again (in the next section, if taught). Lessons from Tests 3 and 4 load as one section.
- **Test 4:** practice mode. Follow starts from the page on screen and finds the pianist anywhere in the
  piece; it keeps up with stops, repeats, jumps back (turning back a page when needed) and skips ahead, and holds
  still while the pianist plays something that isn't in the piece. A page flip by the pianist is a hint.
- **Test 3:** Teach and Follow. The owner tested it on their piano: every page turned by itself at the taught
  moments, no wrong turns, never stuck. The pedal keys work (the "Pedal keys received" line showed them correctly).
- Live at https://godisgood-code.github.io/ScoreAtlas/ through GitHub Pages (repository GodIsGood-code/ScoreAtlas)
  (in cloud sessions, push to the old URL github.com/GodIsGood-code/page-turner: GitHub forwards it, while the new name
  was refused by the session's access), deployed from `main`, root folder.
- The owner approved publishing tested updates straight to `main` (no need to ask each time).
- Test 2 feedback from the owner: single notes without pedal were read well; pedaled chords with uneven voicing
  were not; the display felt slightly delayed. Test 1 was a claude.ai artifact (artifacts can't use the mic).

## Version numbers (the owner's scheme, replacing "Test N")

0.1 was the very first version. Each release adds, by its biggest change: **0.1** for a big change (like Teach, or
following straight from the sheet music), **0.0.1** for a smaller addition (like the metronome), **0.0.0.1** for bug fixes
and UI remaps. The App Store launch is **1.0** (owner, 2026-12-02: the numbers that had jumped to 1.0–1.2.0.1 before
the app was on the store were renumbered as 0.6.1.1–0.8.0.1; owner, 2026-12-04: the next upload is 1.0 again, so the
releases called 1.0 (build 16) and 1.0.0.1 (build 17) became 0.8.0.2 and 0.8.0.3). Shown in Settings → About (the top bar's tag and "What's new" were removed for 1.0); the iPad
app's version is set in `native/ios/App/App/Info.plist` (`CFBundleShortVersionString`, and `CFBundleVersion`, the build
number: raise it for every upload; App Store versions allow at most three numbers, so a fix-only 0.x.y.z release keeps
the iPad app at 0.x.y with a higher build number). Never edit `project.pbxproj` for versions: Xcode writes the owner's
Team into it, and their local copy then conflicts with our changes when they pull (happened at 0.5.4.1). History, by release: Test 1 (artifact) 0.1 · Test 2
0.1.1 · Test 3 (Teach and Follow) 0.2 · Test 4 (practice mode) 0.2.1 · Test 5 (sections) 0.2.2 · Test 6 (fixes)
0.2.2.1 · Test 7 (sheet music) 0.3 · Test 8 0.3.1 · Test 9 0.3.2 and its fixes 0.3.2.1 · Test 10 0.3.3 · Test 11
(library, Pencil, display, offline) 0.4 · Test 12 (design pass) 0.4.0.1 · Test 13 0.4.1 · Test 14 0.4.2 · Test 15
(wrong-note detection) 0.5 · Test 16 0.5.1 · Test 17 0.5.2 · 0.5.3 · 0.5.4 · 0.5.4.1 · 0.5.4.2 · 0.6 (reading music on the server) · 0.6.0.1 (new logo and website) · 0.6.0.2 (one reading per piece) · 0.6.0.3 (start flicker, bar boxes, loops, Count on Me) · 0.6.1 (cleaner copies, failure reasons, UI pass) · 0.6.1.1 (coherence pass, long names; was called 1.0) · 0.6.2 (printed bar numbers, curved scans, rest turns, cleaner pages on the server; was 1.0.1) · 0.7 (Learn from my playing, speech filter, I'm here, pencil removal; was 1.1) · 0.8 (calibration, sound translation, run-throughs, misread notes corrected, pedal option; was 1.2) · 0.8.0.1 (translation and pedal off, calibration hidden; was 1.2.0.1) · 0.8.0.2 (calibration removed, coherence check; iPad build 16; was 1.0) · 0.8.0.3 (the owner's whole-session test: rest turns on two-piano scores, stuck following, boxes on a page read with too many lines; iPad build 17; was 1.0.0.1) · 1.0 (App Store launch: several guesses kept alive while following; iPad 1.0 build 18) · 1.1 (Learn from my playing by hindsight: the pianist's takes as a second opinion; iPad 1.1 build 19) · 1.1.1 (page scroll bar; iPad 1.1.1 build 20) · 1.1.2 (takes overrule the tracker; iPad 1.1.2 build 21) · 1.2 (following by notes: Basic Pitch in Safari, Transkun on the iPad's Neural Engine; iPad 1.2 build 22) · 1.2.1 (bar lengths fitted to the meter, Transkun through Accelerate; iPad 1.2.1 build 23) · 1.2.2 (the notes vouch for the place while following by notes; iPad 1.2.2 build 24) · 1.2.3 (your tempo: the sheet music made again at the pace the pianist plays it; iPad 1.2.3 build 25) · 1.2.3.1 (false ending brackets no longer skip passages; iPad 1.2.3 build 26) · 1.2.4 (restarts from the top found faster, D.S. al Coda followed; iPad 1.2.4 build 27) · 1.2.4.1 (a jump into a page turn's lead window keeps that turn; iPad 1.2.4 build 28) · 1.2.5 (tempo tries: a session that teaches no tempo is followed again at other tempos; iPad 1.2.5 build 29) · 1.2.5.1 (tempo tries that agree count when none covers enough of the session; iPad 1.2.5 build 30) · 1.2.5.2 (a stray ending bracket next to a real repeat sign no longer skips bars; iPad 1.2.5 build 31) · 1.2.6 (Listen for notes: near copies of a passage count as copies, the notes vouch sooner after a restart; iPad 1.2.6 build 32) · 1.2.6.1 (near copies at 70% of the notes in common: returns a scan read more differently; iPad 1.2.6 build 33) · 1.2.6.2 (a file opened while another was still opening is no longer kept under the other piece; iPad 1.2.6 build 34) · 1.2.6.3 (in a performance, the notes no longer move the follower to another page while the sound tracks the place well; iPad 1.2.6 build 35) · 1.2.7 (the copy on the page showing kept when the same music is written elsewhere; the App Store release check; iPad 1.2.7 build 36) · **App Store 1.1** (owner, 2026-12-15: "The upload is called 1.1"; iPad 1.1 build 37; current, live on the App Store since 2026-12-17). **The versions numbered 1.1 to 1.2.7 above were development versions, never uploaded: together, plus the four additions of 2026-12-15 (pieces read again by themselves with today's reader, a What's New page, Listen for notes on by default), they make up the App Store's 1.1.** From now on releases are numbered from the App Store's 1.1 (a fix 1.1.0.1, a small addition 1.1.1, a big change 1.2); a dev number in the Status below (1.1, 1.1.1, ... 1.2.7) means that development step, not an App Store version. The "Test N" entries below are those releases.

## Roadmap agreed with the owner

### Following roadmap (owner, 2026-12-21)

The owner: "Please save your deep-research results as our long-term roadmap for improving following. This is the order
we'll go through over time, alongside whatever else comes up." Take these one at a time, in this order, when working on
following. The usual rules still apply: a change ships only if it helps on the big public test set and doesn't hurt the
owner's recordings, judged on three tempo seeds, and ask the owner before anything changes what users see. Keep this
list and the full report on Drive (Lab folder, `following-roadmap-2026-12-21.md`) up to date as items get done: what
shipped, what didn't, and why.

The measurement (2026-12-21, lab `ab/q-grid.sh`, `ab/gridpool.mjs`, `ab/moman.mjs` with `MOMLOG`): 38 public pieces in
practice, no page flips, right bar: perfect score + perfect notes 81.7%, scan reading + perfect notes 75.6%, perfect
score + sound only 74.2%, scan reading + sound only 66.8%; heard notes (Transkun) instead of perfect ones about -1
(17 pieces: truth 75.9 vs 75.0, reading 71.4 vs 72.4). So the following logic loses about 18 points even with perfect
inputs, the reading about 6-7, Listen for notes adds about 8, hearing is not the problem. The 18 points with perfect
inputs: 8.2 in the first 4 s after a restart (unsure 3.6, a wrong first guess 2.7, still searching 0.8, a copy 0.7),
identical copies 4.7, a far wrong place after 4 s 3.1 (5.8 in all), a couple of bars off 2.1. With the scan reading
the extra loss is mid-passage: moments 8 s+ after a restart 7.5 -> 11.8, unsure 4.9 -> 8.2, far 5.8 -> 8.6.

1. **The first 4 seconds after a restart (about 8 points):** still unsure, or the first guess wrong. The "one follower" (`engine/oneshadow.js`)
   was the lead idea ("about 7 points better on the owner's sessions"); that lead was a scoring artifact, see Progress.
2. **Score reading (about 6-7 points):** the follower drifts off or becomes unsure mid-passage where the scan read notes
   wrong.
3. **A far-off wrong place later in a passage (about 6 points).**
4. **Identical copies of a bar elsewhere (about 5 points):** what can be done beyond the pianist turning the page.
5. **A couple of bars off (about 2 points).**

Progress (calmer following with random playing shipped 2026-12-21 alongside, not a roadmap item):
- **Item 1, 2026-12-21, CORRECTED the same evening (lab, nothing shipped): the one follower is not the lead idea.** Its
  "about 7 points better on the owner's sessions" was a scoring artifact: "right bar" counts a moment where today's
  follower shows nothing (unsure) as not right, and the one follower always shows a bar. Fair test: today's own guess taken
  also while unsure (`ug` in MOMLOG; lab `ab/forced.mjs`, `onef/forcedsess.mjs`, `forcedage.mjs`, `forced5.mjs`), today / one:
  owner sessions (3208 moments) 83.3 / 83.8 (as shown today 77.6), owner memos (1069) 83.5 / 84.1 (80.9), public practice
  without flips 77.8 / 78.4 (75.5), with flips 82.6 / 83.5 (80.2); by time since a restart on the sessions: first moment
  67.1 / 66.1, next 2 s 82.8 / 83.6, 3-5 s 88.7 / 88.7. So about +0.5 to +0.9 (one tempo seed), no lead after restarts.
  Also not shipped: the display mix (today's page always, the one follower's bar while today is unsure; HYBB): its extra
  bars on the public test are right 37% of the time (303 of 830; 1 of 273 in the first second), so wrong bars shown go
  10.6 -> 15.3%. Sound guesses after a pause waiting 1.5 s for the notes: no gain, later -0.5.
  Next for item 1: today's own wrong first guesses (after restarts, sound lookups at about 0.8 s: 37 right, 47 wrong).
- **Item 1 closed, 2026-12-21 20:25 UTC: near its limit.** What the notes played since a restart say by themselves (oracle
  restart time, window up to 6 s; lab `FRESHLOG`, `ab/freshan.mjs`) is about what the follower already shows (3-4 s after a
  restart 77% best place right vs 80 with flips / 73 without). Overruling it only on clear matches: +0.4 to +0.5 points at
  most, within noise. The rest is hearing delay: with no lag the notes find the place 65% at 1-1.5 s instead of 47%.
- **Item 2 started, 2026-12-21: correcting the reading from the pianist's own playing** (lab `nadd2/`: Transkun's notes in the
  follower's sure bars, no answer key). All the owner's Henle sessions share one reading: 312 of 548 bars clearly heard 3+
  times, 137 pitches missed by the scan (heard in 60%+ of passes), 467 written pitches never heard. Checked on the page: bars
  34 and 35 (missed B flat, F sharps) right. The app's own correction (`autocorrect.js`) has never fixed a note for the owner.
- **Item 2, first part shipped, 2026-12-22: clefs the reader missed** (see Status). Learned missed notes in bars already mostly read right:
  too little to ship (public a tie). Trills as one note: a tie, closed. With the clefs right, the owner's Henle after 8 s of playing shows a wrong
  bar in 0.7% of moments; what is left is the first 4 s after a restart (unsure 7.4%, wrong 6.4%).
- **Item 3 started, 2026-12-22:** public practice, after 4 s: a far wrong place in 3% of moments where the bar was read well (85%+ of its notes)
  and 24% where it was read under half right (an eighth of the moments, 43% of these mistakes). Testing: badly read bars learned from what is
  played between two well-read ones (lab nadd2/badbars.mjs).
- **Rule for judging (2026-12-21): always report wrong bars shown next to right bars** (or make both sides always
  guess). "Right bar" alone rewards showing a guess all the time. Older one-follower numbers in the Status (shadow, TH, THP,
  HYB, HYBB against "today") carry this bias in their bar figures; their page figures don't (a page is always shown).

### Earlier roadmap

Steps are numbered across phases, in order. Work through them in that order unless the owner says otherwise.

### Done so far

1. **Basics:** PDF display, pedal and tap turns, microphone check.
2. **Teach it once:** automatic page turns after one taught playthrough. Confirmed on the owner's piano (Test 3).
3. **Practice mode (Test 4):** start anywhere, stops, repeats, jumps. Waiting for the owner's feedback.
   **Teaching in sections (Test 5)** was added at the owner's request: teach any section from any page.
   Waiting for feedback.
   Known limit: when the same music appears in two places (a written-out repeat on another page) and the pianist
   jumps between them without flipping the page, the follower may guess the copy on the page that's showing; it
   corrects itself a couple of seconds later, and a page flip by the pianist settles it at once.

### Phase A: Reading the sheet music (the foundation) — built in Test 7, fixed and extended in Test 8

4. **Page turning without teaching.** Turn scans into notes with a reader that also records where each measure sits
   on the page (for example an OMR tool with measure positions, such as Audiveris), build the follower's reference
   from the notes, and handle repeats, D.S. and codas. Teach stays available as a backup for scans the reader
   struggles with.
5. **Measure highlighting.** Highlight the measure being played, live. Comes cheaply once step 4 gives measure
   positions.

### Phase B: Practice tools — steps 6–8 built in Test 9 (owner: worked well), step 9 in Test 10

6. **Practice insights:** which bars were repeated most, and where the pianist hesitated.
7. **Loop a passage:** mark some bars; the app counts repetitions and shows the tempo of each one.
8. **Tempo graph:** tempo bar by bar after a run-through.
9. **Record and replay:** play back a practice run with the measure highlight following along.

### Phase C: Everyday essentials and getting ready to release — steps 10–13 built in Test 11; release groundwork in Test 13

10. **Library and setlists.**
11. **Annotations with Apple Pencil:** fingerings and markings.
12. **Display options:** two pages side by side in landscape, half-page turns, and a performance lock against
    accidental taps.
13. **Offline mode:** works without Wi-Fi at a venue.
14. **Wrong-note detection:** mark the notes that were missed. Needs a trained note-recognition model (for example
    Spotify's Basic Pitch) plus the score from step 4. Moved here at the owner's request (one of the last Phase C
    features).
15. **Release prep:** polish, App Store packaging (for example Capacitor), a look at competing apps, pricing.

### Better readings of hard scans (worked on after 0.6.2, in 0.6.2's build 12; reader VERSION 7)

- **Pages cleaned before Audiveris** (`server/clean.mjs`, on by default, `CLEAN=0` off): `pdftoppm -r 300 -gray`, the
  curve measured on a 1100-px copy with the app's `straighten` (`server/layout.js` is a copy of `engine/layout.js`;
  reader-server.mjs fails if they differ: copy it after every layout change) and applied at full size, levels stretched
  (paper at the median, ink at the 1% point), written back as a Flate-compressed grayscale PDF; ~1 s a page. If nothing
  is read from the cleaned PDF, the original is tried (`j.retried`). Job limit 45 min. Measured (local Audiveris 5.9.0):
  the owner's Henle Schumann (31 pages, which failed outright before): read in 10.5 min, 547 bars for 544 printed,
  25/31 pages exact, the solo part named "(Solo)" (7488 notes) and Klavier II separate; phone scan-test 32 → 47 of 48
  bars; Warm-ups 55 → 59 of 64; aba_dc 16 = 16; Encourage One Another 111 = 111; Count on Me 71 → 66 (its page 6 with
  half-width D.S./Coda systems swings 10–14 with any change: contrast only 68, straightening only 68). Straightening
  is what fixes the curved Henle pages (contrast alone left them split into three "movements"); contrast makes part
  names readable.
- **Cleanup variants compared** (`clean.mjs --dpi=400`, `--bw`; test set: 8 Henle pages incl. the hard ones, Count on
  Me 4–6, the phone scan, the Warm-ups, 18 pages with printed bar counts): 300 dpi gray 9/18 pages exact, 21 bars off;
  400 dpi 10/18, 21 off (the scan worse, Henle 30 better/worse by page); black-and-white wrecks the phone scan (0 bars)
  at 300 and 400. Kept 300 dpi gray. What's left wrong (Henle 26, the cadenza, the fast 2/4 page 30) is Audiveris's
  recognition, not the page images.
- **Following diagnosed on the memo** (Henle reading, solo part, windows where Basic Pitch's notes say which bars were
  played): fit at the right bars 0.61 of the background; a reference synthesized from the notes actually played (perfect
  notes and timing) 0.40; a sampled piano (FluidR3 via fluidsynth) instead of the app's synth 0.65 (worse); a reference
  made from the pianist's own other take of bars 213–221 fit 0.35 (0.20 at best) and found the right place 6/6 against
  1/6 for the sheet music. So: reading errors cost 0.40 → 0.61, synthesized-versus-real sound costs the rest, and
  learning from the pianist's own playing is the big lever. Fit is a little better where the reading's notes are right
  (0.57 at note match ≥ 0.75 versus 0.65 below 0.55).
- **Read this PDF again** (`#readAgain` in Sheet music options): reads the pianist's own PDF again; the new reading
  replaces the sheet music (no page starts, default parts).
- **Concerto parts** (`suggestParts`): a part named Solo (with enough notes) is the pianist's; otherwise of several
  piano parts those named for the orchestra / Tutti / Piano II / "II" are dropped.
- **Start on the page shown** (`leavesAnchor`, `neighborRatio` 0.75): before the pianist is heard on the anchor's page
  (`seen`, now only on that page itself), the page beside it needs a match under 0.75x the best on the anchor page;
  the periodic check also brings the follower back from the neighbor page then. Henle memo excerpt: back on page 3 after
  2.5 s instead of 7 (the first lookup still takes a look-alike bar on page 4: the sound match is confused there).
  Synthetic suites unchanged.
- **Onsets count less for sheet music** (`scoreOnsetWeight` 0.1 in follower.js, per coarse row in search.js; taught
  lessons keep `onsetWeight` 0.3): a real pedaled piano's "just struck" notes match the synthesized ones poorly. Memo:
  fit 0.61 → 0.57, right place best 49% → 52%, following the whole memo on the right bars 45% → 47%. Lowering it for
  taught lessons too made practice worse (41/45, 5 stray), so only score sections. Synthetic suites unchanged.
- **Pedal filter tried and dropped** (owner asked): taking away what was already ringing before the chroma (a decaying
  hold per pitch, 20–100%) made the memo fit worse every way (0.67–0.78, best 32–45%): the held notes are most of what
  identifies a place. Chroma compression 10/100: no change.
- **Tried and dropped**: fitting misread bar lengths to the time signature (memo fit 0.604 → 0.599, neutral); notes ringing
  to the bar's end like a pedal (fit 0.61 → 0.63, mixed); oemer (5–6 min a page on 4 cores, crashes with current
  OpenCV/onnxruntime even after patches: too slow for the server). The memo fits the Henle reading about as well as
  the Peters one (0.61 vs 0.60 of the background) although its bars are far better: what limits following now is how
  the synthesized reference sounds next to a real pedaled piano in dense music, not the reading's structure.

### App ID (changed at the first App Store upload)

The App Store app's bundle ID is **`com.atlas619.scoreatlas.app`** (2026-12-08, build 18, the first upload that
reached App Store Connect: there was no app record before). `com.atlas619.scoreatlas` and then
`com.atlas619.scoreatlas.ipad` were both taken by the owner's free Personal Team (Xcode registers an ID whenever the app
is built with the Personal Team selected), so the paid team (the owner's dad's individual membership; the owner is an Admin there, and his dad's Apple ID is signed in to Xcode for signing) couldn't register them.
Always build with the dad's team selected. Xcode's Distribute App button did nothing on the owner's Mac (Validate
worked); build 18 was uploaded from Terminal with `xcodebuild -exportArchive` and an ExportOptions.plist (method
app-store-connect, destination upload, signingStyle automatic, `-allowProvisioningUpdates`). Submitted for App Review on 2026-12-09 and **live on the App Store the same day** (https://apps.apple.com/us/app/scoreatlas/id6844851225, automatic release); the website's buttons (hero, nav, closing), the support page and the README link to it. Launch coherence check (same day): the site's pages carry a Smart App Banner (`apple-itunes-app` meta, `site_page()` in make_site_pages.py), Settings → About has **Get the iPad app** (`web-only`) and **Rate ScoreAtlas** (`app-only`, `?action=write-review`), Help's offline section names the app; `release/app-store.md` holds the live description (the owner's commas; fix "you need it- a little" with the next version). The owner set the GitHub repo's homepage to atlas619.com (2026-12-09; repo settings can't be changed from a cloud session). The owner changed it in Xcode's Signing tab; `project.pbxproj` in the repository
still says the old one: don't edit it (the owner's local copy has their changes; see Versions). Capacitor configs,
release docs and the daily maintenance task use the new ID; the document type `com.atlas619.scoreatlas.bundle` stays.

### Done after 0.6.2 (see "Better readings of hard scans" above): better readings of hard scans

Owner agreed (after seeing Audiveris's reading of the Schumann engraved back into a PDF: "pretty off"). In order:
1. **Clean pages before Audiveris** (server): straighten curved scans (reuse `straighten()` from engine/layout.js),
   sharpen faint lines, raise the resolution, maybe remove pencil marks; Audiveris itself unchanged.
2. **Repair Audiveris's output** (our code, before the app uses it): bars too long or short for the time signature
   (misread rhythms/tuplets), bars split in two, lost bar numbers.
3. **Compare another reader**: run oemer (open-source, machine-learning) on the Henle pages against Audiveris.
Measure on the owner's Schumann (files only in the scratchpad: Henle scan, Peters copy, memo): bars counted right,
how well the memo fits the reading (0.45–0.7 of the background now), following on the memo. Goal: Audiveris reads the
Henle copy directly, no cleaner copy needed. Not realistic: retraining Audiveris's symbol recognizer.

### Phase D: Accompaniment (last)

16. **Accompaniment that follows the pianist:** duet partner, orchestra, or whatever the piece needs. Main problems
    to solve: predicting the pianist's next beat (not just reacting to it), the iPad's audio delay, the microphone
    hearing the app's own sound, and good-sounding instruments.

## Working with the owner: the notes as they stood on 2026-12-22 (plans of Dec 11 to 16 included)

- Use plain language and give step-by-step instructions for anything they must do on GitHub or the iPad.
- **Now (owner, 2026-12-21):** "After you ship the calmer following, start working through our long-term roadmap; once
  I tell you that a new session is in, finish what you were working on, then go review and research the new session."
  Roadmap item 1 (the first seconds after a restart) is next; a new tester session takes over once the current step is
  at a checkpoint.
- **Nonstop on the roadmap** (owner, 2026-12-21, about 20:30 UTC): "keep on working nonstop through the roadmap to improve our
  score following as much as possible. Set up the auto-continue and don't stop unless I ask you to. If you make it through the
  whole roadmap do another diagnostic to find out what exactly is missing from making our score following perfect, then
  remake the roadmap to reflect that. Iterate through this continuously until I tell you otherwise." The other rules stay:
  ship only what helps on the public set and doesn't hurt the owner's recordings, ask before users see a change, a new
  tester session comes first once the current step is at a checkpoint, "stop." pauses everything.
- **How to work on following** (owner, 2026-12-21; every session and the nightly review follow it): "work as efficiently as you
  can while keeping the quality as high as possible. If the two ever conflict, quality wins."
  - Choosing what to work on: 1. "Start from my real mistakes: the long wrong stretches and repeated errors in my sessions,
    not just the averages." 2. "Before building an idea, test its best possible case. If even that gains little, drop it and
    move on." 3. "Look up what you've already tried first, so nothing gets tested twice."
  - Testing: 1. "Try ideas in quick simulations first. Save full replays for the ones that survive, and the full public test
    with three tempo seeds for finalists." 2. "Always report wrong bars next to right bars, and check that the scoring is
    fair before trusting a big gain." 3. "Stop a test early once it clearly can't pass." 4. "While a long test runs, work on
    something else useful."
  - Not to cut: 1. "A change still ships only if it helps on the big public test set and doesn't hurt my recordings." 2. "Run
    all the usual tests before anything goes live." 3. "Ask me before anything changes what users see." 4. "If you find a
    mistake in your own results, tell me and correct it everywhere, like you did with the one follower."
  - Reporting: "keep updates short: what you found, what it means for me, and what's next."
- **Standing rule: what makes things worse goes** (owner, 2026-12-21): "when my practice sessions or your testing show
  that something we shipped is making following (or anything else) worse, fix it or remove it. Don't keep it just
  because it passed the tests before it shipped. Tell me what you changed and why, with the numbers. Ask me first if it
  changes what users see." This applies to everything in the app, in every session and the nightly review. First
  check: after the owner practices with the calmer following (2026-12-21), compare from their session data how often
  the app jumped away or changed pages while they played something random, and how quickly it found them again after
  a real restart; if it made following worse on their piano, report it and fix it or switch it off.
- **Every message ends with a to-do list** (owner, 2026-12-17: "From now on, please end every message to me with a to-do
  list"; also the nightly review and every later session): 1. **For me:** anything the owner needs to do or decide, as
  numbered steps (e.g. in Xcode or on the iPad), or "Nothing for you right now." 2. **For you (Claude):** what Claude is
  working on next or waiting on, most important first. 3. **Waiting on:** anything pending (Apple's review, tonight's
  review, a test session, a screenshot). Short; drop anything already finished.
- When the owner says **"stop."** they are running low on credits for the week: get to a checkpoint where a break makes
  sense (commit and push what works, note where things stand), then send a full report of where we are and an updated
  to-do list, and pause the auto-continue scheduled task. Pick it up again when they say so.
- **Next (owner, 2026-12-11 night):** the owner gave Hugging Face access (a read token saved as the environment's network
  secret for huggingface.co; never in chat or the repository) and asked to go "full steam ahead" on following and
  score reading: Legato if it reads better, Audiveris improved as much as possible, anything else; reports and a
  to-do list at the end. Done (2026-12-12): meters fitted (1.2.1, shipped); Legato over all 31 pages, several readers
  voting, Audiveris at a real 400 dpi, its implicit-triplet and fingering switches, the ledger-kept reading with a fair
  key: none helps following (see 1.2.1), nothing systematic left to repair. Waiting on the owner: (4) Transkun on the
  iPad: the owner's next Settings photo or the Xcode console's "ScoreAtlas Transkun:" line; (5) idea 3/6 after the
  owner's weekend recordings; the upload of 1.2.1 when they say. Earlier (2026-12-11): ideas 1 (notes learned from playing), 2 (reading
  errors, meter fit with the file's meters), 4 (notes sooner: flat) measured, not shipped; written note-for-note
  copies cause almost none of the wrong moments; what remains is look-alike passages the reading got slightly wrong
  (scratchpad `deep/NOTES4.md`). The auto-continue scheduled task ("ScoreAtlas auto-continue (better score reading)",
  hourly) carries this list; turn it off when done. No App Store upload until the owner says.
- **Then (owner, 2026-12-12, until Monday 2026-12-14; extended to the finish line below):** "our goal is get our score following to be as good as possible"
  through better score reading ("Look into the Audiveris code and fix it to read better. Basically make a better version of
  Audiveris") and deep research on following; "Keep on working continuously and never stop"; on "report": everything since
  the last report plus a to-do list. No recordings or App Store upload until Monday. **Testing plan (owner):** develop and
  tune on the big public set (50 ASAP/MAESTRO pieces with correct scores, OLiMPiC scanned pages), final test on the owner's
  Schumann recordings; "A change ships only if it helps on the big database and doesn't hurt on my recordings." Work lives
  on branch `claude/1.2.2-wip` until it ships. **Noise floor (2026-12-15):** the follower itself unchanged, with every
  learned tempo moved by 0.01, the public run-throughs move 77.4 → 77.9% right (11 pieces up, 12 down, one piece +11) and
  practice 74.4 → 74.6 (13 up, 19 down); the owner's EOA by sound swings 72.5–74.1 pooled. So a follower change is judged
  on three tempo seeds a side (base, +0.01, −0.01), pooled, never on one run.
- **Finish line (owner, 2026-12-15):** "Plan the work so everything wraps up by 9 PM Pacific time on Tuesday, Dec 15
  (05:00 UTC Wednesday, Dec 16). What we have at 9 PM is what I'll upload to the App Store, so the end has to be
  release-ready." By then:
  1. A full coherence check, "so it's all up to date, consistent, and ready for the App Store": **one final version** for
     everything since 1.0 (Info.plist `CFBundleShortVersionString` and `CFBundleVersion`, the build raised from the last
     one; Settings → About shows the same; never `project.pbxproj`); the iPad app's files rebuilt from the final web app
     (`native/ios/App/App/public`), sw.js's list complete and its cache name bumped, native-sim passing; **every test**
     (units, synthetic suites unchanged from their baselines, all browser tests including long-text and accessibility);
     the store listing (`release/app-store.md`): description accurate and under the limit, "you need it- a little" fixed,
     **What's New covering everything since 1.0** (1.1 through the final version were never uploaded), privacy answers
     matching what the app does, and a verdict on whether the screenshots are still accurate; the website, privacy,
     support, terms and open-source pages agree with the app (the open-source page lists every Audiveris patch the live
     reader uses, and every feature the app has is described); in-app text (Help, the welcome tour, Settings, the reading
     disclaimer) describes the current behavior; the live reader is healthy and matches what the app and site say;
     README, release checklist and CLAUDE.md current; the work branch merged with main; anything that says something
     different in two places (versions, feature names, settings, limits) fixed.
  2. At the end: a full report of the whole run from the Dec 12 request to the end (what shipped, what was tried and not
     shipped and why, how following changed on the public set and on the owner's recordings, the Audiveris
     improvements); a to-do list for after this release; a step-by-step App Store upload guide for this version as an
     artifact "in the chat only, not anywhere public"; a recommendation on the owner's open question "should Listen for
     notes be on by default in the iPad app?"; everything saved to Drive; then pause the auto-continue task.
  Plan (Claude): the copy-rule decision by three seeds; a feature freeze at about 13:00 UTC Dec 15; then the coherence
  check (lab jobs paused for browser tests), merge, and the final deliverables well before 05:00 UTC.
  **Done (2026-12-15):** the copy rule decided (SNFIRST, shipped as 1.2.7, iPad 1.2.7 build 36) and the release check
  passed (see 1.2.7); the work branch merged with main. (Superseded the same day by the four additions below: the upload is 1.1.)
- **Four additions for the release (owner, 2026-12-15, after 1.2.7; before any new following experiments; finish them
  before the coherence check, all by the same 05:00 UTC Dec 16 finish line):**
  1. **The version is 1.1.** "The upload is called 1.1": Info.plist `CFBundleShortVersionString` 1.1, the build raised
     above the last one used (36), Settings → About says 1.1, never `project.pbxproj`. The versions numbered 1.1 to
     1.2.7 during this run were never uploaded: they are **development versions that together make up the App Store's
     1.1** (the history says so). "From now on, number releases from the App Store's 1.1" (fixes 1.1.0.1, small
     additions 1.1.1, big changes 1.2). Store listing, What's New, README, release checklist and every other place agree.
  2. **Pieces kept when the app updates, and read again with the new Audiveris by themselves.** "Keep everything":
     updating from 1.0 keeps every piece, its sheet music, markings, setlists, practice history and settings (bumping
     the sw.js cache name only touches the offline file copies). "Read again on its own": pieces whose sheet music the
     ScoreAtlas reader made with an older reader are read again with today's reader, in the background, one at a time,
     when online; only pieces the owner already asked it to read, never MusicXML files they added or pieces they taught.
     "Keep what I set up": the old sheet music stays until the new reading arrives; page starts, chosen parts and
     markings kept; learned tempo and takes kept when the bars still match, and say so if they had to be reset. "Don't
     replace with something worse": a failed or clearly worse reading (fewer pages or bars read) keeps the old one.
     Cleaner copies: re-read the cleaner copy if the app still has it; if not, leave the piece alone and tell the owner
     in the report. "Respect the server": daily limits (queue the rest for later days), don't overload the 2-core server.
     "Tell me what happened": a small notice when pieces were updated. Fix the privacy texts (privacy page, support page,
     store privacy answers): only PDFs the owner already asked it to read, sent again once to read them better; decide
     whether a one-time permission tap on the What's New page is needed and tell the owner which and why. Test: an update
     from a 1.0-style library keeps everything, pieces re-read and replaced, a failed reading keeps the old sheet music,
     offline and after a reload.
  3. **A "What's New" page** (brings back the What's New removed in 0.5.4.2, at the owner's request): shown once,
     automatically, the first time the app opens after the update (a brand-new user: the welcome tour first, then What's
     New, "or whichever order you think is better"); opened again any time from Settings → About and Help; everything
     since 1.0 in plain words, matching the App Store What's New text, mentioning the re-reading; passes long-text and
     accessibility in light and dark at every size; "maximally aesthetic".
  4. **Listen for notes on by default** in the iPad and web app, still marked Beta; users who never touched the switch
     get the new default; Help, Settings and the store text updated.
  Everything else from the finish line still stands (coherence check, full report, to-do, a new upload guide for 1.1 in
  the chat only, Drive save, auto-continue paused by 05:00 UTC Dec 16).
- **Plan for the rest of Dec 15 (owner, 2026-12-15 ~15:50 UTC):** "Plan the rest of today so the work ends as close to
  9 PM Pacific as possible (05:00 UTC Wednesday, Dec 16), not early." Auto-continue back on, hourly, until the deadline.
  Order: (1) the four additions above, each built and tested properly; (2) then keep improving following with the time
  left, shipping only what passes the usual rule (helps the big public set, doesn't hurt the owner's recordings); (3) the
  full coherence check from the finish line, everything, with every test run on the final version; (4) the deliverables
  (full report of the whole run since Dec 12, to-do list, the new App Store upload guide for 1.1 in the chat only, the
  Drive save, then pause the auto-continue task), sent "as close as you can to 9 PM, not hours early". "If something is
  running late, protect the coherence check and the deliverables first. A finished, checked release matters more than
  one more experiment." Claude's timetable (UTC): additions until about 23:00; following experiments until about 00:30
  (a candidate must be decided by then); coherence check 00:30–03:30 (every test on the final version); deliverables
  03:30–04:50, sent about 04:50.
  **Done (2026-12-15):** the four additions (16:22 UTC); following: the copy on the page by notes shipped
  (`notes.pageCopy` 5), pageCopy 8, the anchor-page copy rule and `anchorMass` 0.9 measured and not shipped (see App
  Store 1.1); every test passed on the 1.1 code (see its release check); 1.1 (iPad 1.1 build 37) is what the owner
  uploads. The last candidate (the notes vouching at 0.3) passed and shipped at 01:41 UTC after every test ran again;
  then the feature freeze. **Finished (2026-12-16 ~04:50 UTC):** the deliverables were sent in the chat (full report,
  to-do list, Listen-for-notes recommendation, the private 1.1 upload guide), the lab notes and the report saved to
  Drive, and the auto-continue task paused. **Next:** wait for the owner (the 1.1 upload, their iPad results, the
  Transkun console line, new recordings); new releases are numbered from the App Store's 1.1.
- **Private files: Google Drive folder "ScoreAtlas"** (owner's, 2026-12-12): `Recordings` (Schumann memos Part 1, Part 2,
  V1.0 Test; Encourage One Another Tests 1–5; the first Schumann memo no longer exists), `Sheet music` (Henle, Peters,
  Encourage One Another, Count on Me), `Lab (Claude)` (lab notes NOTES6 with the current-state page on top, lab-bundle
  tarballs: tools, answer keys, transcriptions, readings, trained sound models, Audiveris patches). Pull what's needed from
  there at the start of a session; nothing private goes into this public repository.
- **Saving and context (owner's standing rule, 2026-12-12):** "lose as little as possible, keep as much context as
  possible, and keep the work fast and good."
  1. The auto-continue scheduled task runs every hour; each run starts by re-reading the current-state page (top of the lab
     notes) and CLAUDE.md and ends by saving (2). Keep its prompt matching the current-state page.
  2. Upload the lab notes and any new or changed tools to the Drive folder every hour, every time the owner sends "report",
     and right after any important result or decision. Push tested code to the work branch as soon as it passes its tests,
     even when it's switched off. Write lasting decisions and rules into CLAUDE.md right away (e.g. the owner's choices about
     what ships).
  3. Keep a "current state" page at the top of the lab notes: what's running, latest results, decisions and why, things
     tried that didn't work and why, open questions, next steps, how to restart everything after a machine restart. Keep a
     dated decision log (the owner's choices and Claude's, with reasons). Write the important part of the owner's questions
     and instructions into the notes or CLAUDE.md, in their own words where it matters. Update the current-state page
     before and after context compaction; after compacting, re-read it and CLAUDE.md and check nothing is missing.
  4. Everything that can't be recreated goes to Drive: the owner's recordings and PDFs, answer keys, transcriptions, trained
     piano-sound models, Audiveris patches. The Drive connector takes about 7.5 MB a file. **Readings bundle (owner,
     2026-12-13):** "split it into two files, each under the size limit ... Put my readings and transcriptions (Schumann,
     Encourage One Another) in one file and the public test scans' readings in the other. Keep doing it this way whenever
     the bundle grows past the limit, and tell me if a single file is ever too big to split." (S/save.sh does it:
     lab-readings-owner, lab-readings-public, each split again into -1, -2, ... past the limit.)
  5. Keep working memory lean: big logs and outputs go to files; only the summary lines in chat. Write results into the notes
     as they come.
  6. Quality stays the same: test on the big public set and the owner's recordings; ship only what helps on both.
- **Learned piano sound: license approved (owner's decision, 2026-12-12):** "I approve using the learned piano sound
  trained on MAESTRO, under its license (CC BY-NC-SA 4.0)." Conditions: credit MAESTRO on the app's open-source page and
  in Settings → About → open-source licenses (the dataset name, Google, and the paper: Hawthorne et al., 2019); the model
  file (`engine/lrefmodel.js`) carries the same license, stated at its top; **ScoreAtlas stays free with no ads while the
  learned sound is in the app: if the owner ever wants to charge for the app or add paid features, remind them first**
  (the model would then have to be retrained on other recordings or removed). This approves the license only: ship the
  learned sound only once it passes the usual bar (synthetic suites unchanged, better on the big public set, not worse on
  the owner's recordings), with the best setting by those tests (pure or a mix, with or without the repeat-twins rule and
  trackRatio 0.45).
- The repository is public: never commit the owner's sheet music or recordings.

# ScoreAtlas: App Store listing (version 1.3, ready to upload; 1.2 is live since 2026-12-26)

Everything App Store Connect asks for, written and checked against Apple's length limits (checked again on 2026-12-25 for
version 1.2: subtitle 29/30, promotional text 152/170, description 3,996/4,000, keywords 94/100; none of them changes for 1.3).
The screenshots are in `release/screenshots/` (see the end). Change anything you like.

## Basics

| Field | Text | Limit |
|---|---|---|
| App name | ScoreAtlas | 30 |
| Subtitle | Sheet music that turns itself | 30 (29 used) |
| Primary category | Music | |
| Secondary category | Education | |
| Price | Free | |
| Age rating | 4+ (answer "None" to every content question) | |
| Copyright | © 2026 Ethan Chen | |
| Contact email (for Apple and the support page) | heart.of.Eitanium@gmail.com | |
| Support URL | https://atlas619.com/support.html | |
| Marketing URL (optional) | https://atlas619.com | |
| Privacy Policy URL | https://atlas619.com/privacy.html | |
| Bundle ID | com.atlas619.scoreatlas.app | |

## Promotional text (170 characters; can be changed any time without a new review)

Play, and ScoreAtlas turns the page. It reads your sheet music, listens to your piano, follows along and shows how your practice went. Free and private.

## Description (4,000 characters)

Unchanged for 1.3. For version 1.2 (3,996 characters; the description can only change together with a new version): the text of 1.1 with the iPhone and the scanner. That was the 1.0 text with the owner's commas,
"you need it- a little ahead" fixed to "you need it, a little ahead", and the features added since 1.0 (Listen for notes,
on by default, your tempo, learning from your playing, pieces read again when the reader improves, the scroll bar for long
pieces); a few lines shortened to stay under the limit.
Paste everything from "ScoreAtlas shows" to "for pianists.":

ScoreAtlas shows your sheet music on iPad and iPhone and turns the pages for you by listening to you play.

Put your iPad on the music stand, open a piece, and tap Follow. As you play, ScoreAtlas follows along in the music, highlights the bar you're playing, and turns the page just before you need it, a little ahead, the way your eyes read ahead of your hands. No foot pedal or tapping needed (though your Bluetooth page-turn pedal works too).

FOLLOWS YOUR PLAYING, NOT A METRONOME
• Speed up, slow down, pause: ScoreAtlas keeps up.
• Practice your way: start anywhere, repeat a passage, go back, skip ahead. It finds you again quickly.
• Repeats, first and second endings, D.C., D.S., coda, and Fine are followed in the order you play them.
• Playing something that isn't in the piece, like warming up, doesn't move the page.
• It learns your playing and your tempo as you practice, and ignores talking. Lost? Hold your finger on the bar you're at.
• Listen for notes (beta, on by default): ScoreAtlas also hears the notes you play, on the device's own AI chip, to find you faster in busy music.

IT READS YOUR MUSIC FOR YOU
• Add a PDF (scans work too) and tap Read the music. In a minute or two, ScoreAtlas knows every note and bar, and can follow you.
• Only on paper? Scan it: the camera finds the page, takes the picture by itself and makes it flat and white, open books too, and tells you when a photo is too dark or blurry to read.
• Have it as MusicXML (MuseScore, Sibelius, Finale, Dorico)? ScoreAtlas follows straight away, even with a choir or orchestra part, listening only for the parts you play.
• A scan it can't read? It tells you why, and can read the notes from a cleaner copy while your own marked-up pages stay on screen. Your pieces are read again when the reader improves.
• Or teach it: play the piece once (or just a section) while turning pages yourself, and ScoreAtlas remembers where to turn.

PRACTICE TOOLS
• Practice history: after a session, see which bars you practiced most, where you hesitated, and your tempo bar by bar.
• Loop a passage: tap the first and last bar, and ScoreAtlas counts each repetition and shows its tempo.
• Trouble spots: the bars you stumble on, looped one at a time with the metronome, a little faster each clean time.
• Hands separately: play one hand alone, and ScoreAtlas follows just that hand.
• Hear the music from any page, at any speed.
• Listen back to your session with the pages following, and keep the good takes.
• Check my notes (beta): missed and wrong notes in your session, marked on the music. The practice journal shows your progress.
• A metronome with any time signature, tap tempo, and a tempo ladder.

EVERYTHING A MUSIC STAND NEEDS
• Library: every PDF is kept.
• Setlists for a service, lesson or concert: at the end of a piece, the next one opens.
• Apple Pencil: pens in any color and size, highlighters, text notes, fingerings, and over 40 stamps for dynamics, accents, ornaments, and pedal marks. Move any marking, and zoom in to write small. Markings stay with the piece.
• Edit pages: take out blank pages, reorder, turn sideways scans, add pages from another PDF, or scan more.
• Share a setlist with its music, or a marked-up PDF with your teacher. Scan on your iPhone and send the piece to your iPad.
• Two pages side by side when held sideways, and half-page turns that show the next page's top half early.
• Pinch to zoom, dark pages for dim stages, and trimmed margins so the notes are bigger.
• Lock for performing: only the pedal turns pages, so a stray touch can't.
• Works offline: no account, no Wi-Fi needed.

PRIVATE BY DESIGN
Your library, recordings, and markings stay on your device. When you ask ScoreAtlas to read a PDF, it goes to ScoreAtlas's own reader (and again when it improves) and is deleted as soon as the notes are read. The microphone only follows your playing and the camera only scans, both on the device. No account, no ads, no tracking.

Made by a pianist, for pianists.

## Keywords (100 characters; commas, no spaces needed)

sheet music,page turner,piano,score,pdf,practice,follow,metronome,music stand,setlist,annotate

(94 characters.)

## What's New (version 1.3, build 39)

Everything since 1.2. The app's own What's New page (`index.html`, `WHATS_NEW` in `app.js`) says the same in short. 805 of 4,000 characters:

```
This update adds a timer and a Pause button while you play, and makes scans of curled pages come out flat.

WHILE YOU PLAY
• A timer shows how long you've played, to the second. Your practice history shows the same time.
• Need a break? Tap Pause: the microphone turns off and the timer stops. Tap Resume to go on from the same bar, or play from somewhere else. It all stays one session in your history.
• Leaving the app or locking the screen now pauses your session instead of ending it.

SCAN YOUR MUSIC
• Curled and bent pages come out flat.
• Pages photographed from the side keep their true shape.

FIXED
• If a PDF couldn't be opened, the message could disappear before you had read it. It stays now.
• If you tapped Stop while the microphone was still starting, it could stay on. It can't anymore.
```

## What's New (version 1.2, build 38; upload planned for Friday 25 or Saturday 26 December 2026)

Everything since 1.1 (the list in `CLAUDE.md`, "Live on the web"). The app's own What's New page (`index.html`, `WHATS_NEW` in `app.js`) says the same in short. With the scanner (owner, 2026-12-25). 2,981 of 4,000 characters:

```
This update makes following steadier, reads your music better, and gives ScoreAtlas a new look.

FOLLOWING
• Steadier in busy music: five followers now vote on where you are.
• Surer when you start somewhere else: the page waits until ScoreAtlas knows where you are, instead of jumping to the wrong spot. A page you turn yourself still counts at once.
• Hears the notes you play sooner: listening to them takes half the time it did.
• Hears you better: soft notes after loud ones, a fan or air conditioner in the room, a piano that is a little out of tune, and a clicking metronome no longer throw it off.
• In a quiet room the page stays where it is: silence is no longer taken for music.
• Playing with a partner: ScoreAtlas notices a second pianist by itself, or you choose Alone or With a partner.
• Second endings, D.S. and coda are followed more reliably.
• Learns more from your playing: clefs, bars and trills that were read wrong are corrected after you've played them a few times.
• Playing something else for a moment moves the page less often.

ON YOUR IPHONE
• ScoreAtlas now runs on iPhone too. Scan your music with your phone, then send the piece to your iPad: in the Library tap ••• at the piece, then Send, and choose the iPad in AirDrop. It opens there.
• Hold it sideways and the page is as wide as the screen. As you play, the next lines come by themselves.

SCAN YOUR MUSIC
• Only have it on paper? Tap Scan in the Library. The camera finds the page, tells you in plain words what to change, and takes the picture by itself.
• Pages come out straight, flat and white. An open book is cut into its two pages, and thumbs at the edges disappear.
• Retake, reorder, turn or delete pages before you save. Photos you already have work too: any that can't be read are turned down, with the reason.

READING YOUR MUSIC
• A better reader for scans: clefs, key signatures, braces and note lengths are read right more often. Your pieces are read again by themselves (you can turn that off in Settings → Reading your music).
• Pages on their side, upside down or two on a sheet are put right before they're read.
• Edit pages works with locked PDFs too, and can cut a sheet with two pages in two.

MARKINGS
• Select a marking to move, resize, turn, recolor or edit it.
• Put the Mark toolbar where you like. While you mark, the page stays where it is.

FIXED
• On scans with gray or yellow paper, the highlight is on the right bar now.
• Opening another piece while sheet music was being prepared could give that piece the wrong sheet music. It can't anymore.
• A finished reading can't be lost anymore when the app is closed at the wrong moment.
• Setlists can be changed while you play from them, and big backups work.
• ScoreAtlas tells you when another app takes the microphone away.

ALSO
• A new look, easier to read on the music stand, in light and dark.
• Pages turn from the top down: the next lines are there at once, and the line you're still playing goes last.
```

## What's New (version 1.1: everything since 1.0)

The development versions numbered 1.1 to 1.2.7 were never uploaded; together they are this one update, 1.1. It matches
the What's New page the app shows once after the update. Paste this into "What's New in This Version" (1979 of 4,000
characters):

```
This update brings everything we've added since the first release.

FOLLOWING
• Listen for notes (beta): ScoreAtlas also hears the notes you play, on the device's own AI chip, and finds the bars they belong to, so it finds you faster and gets lost less in busy music. It's now on by default; you can turn it off in Settings.
• It learns your tempo: after a session, the sheet music is made again at the pace you really play, so following keeps up with you.
• Learn from my playing: after each session, ScoreAtlas looks back and learns how you play the passages it's sure of, so it gets better where you practice.
• Finds you faster when you start again from the top, and follows D.S. al Coda.
• Steadier when you play straight through. When the same music is written in more than one place, it stays with the copy on the page you're playing from, and a theme that comes back is recognized even when it was read a little differently.
• A page turn is no longer missed after a quick jump near the end of a page.

READING YOUR MUSIC
• Scans are read better: fifteen fixes to Audiveris, the open-source reader ScoreAtlas uses (clefs, key signatures, notes on ledger lines, chords, segno and coda signs, and pages that used to fail).
• Bar lengths are checked against the time signature, and misread first and second endings no longer skip passages.
• Your pieces are read again, by themselves: pieces ScoreAtlas read for you are sent once more, one at a time, when you're online, and read with the new reader. Your page starts, chosen parts and markings stay, and if a new reading comes out worse, the old one stays. Only PDFs you already asked it to read; turn it off in Settings → Reading your music.

ALSO
• A scroll bar for long pieces: slide along the line under the music to see each page and jump there.
• Adding several files quickly keeps each piece in its own place in the library.
• A What's New page shows what changed; open it again any time from Settings → About or Help.
```

## What's New (version 1.0)

First release. Play, and ScoreAtlas turns the page. Add a PDF and tap Read the music, or start with the Warm-ups sample in your library: tap Follow and play.

## Microphone permission text (goes in the app's Info.plist as NSMicrophoneUsageDescription)

ScoreAtlas listens to your playing so it can follow along in the music and turn the pages for you. The sound stays on your device.

## App Privacy questionnaire ("nutrition label")

The app sends only sheet music off the device: a PDF the pianist asks it to read (Read the music for me), and, to match
the bars of another edition to their pages, small pictures of the printed bar numbers, to ScoreAtlas's own reader at
api.atlas619.com. Since 1.1, a PDF the pianist already asked it to read (or the cleaner copy they sent for it) is sent
once more when the reader improves, to read it better, unless they turn that off in Settings → Reading your music (the
What's New page says so before anything is sent). It is the same data, for the same purpose, so the answers below don't
change. It's deleted once read (the sheet music once fetched; leftovers within an
hour), with no account, name or contact details. Apple counts data as "collected" when it can be accessed longer than
needed to handle the request in real time. A reading takes a minute or two and waits up to an hour for the app, so
the safe, honest answer is to declare it:

- Do you or your third-party partners collect data from this app? **Yes.**
- Data type: **User Content → Other User Content** (the PDF of sheet music, also when it is read again with an improved
  reader, and, when matching an edition to the pianist's own pages, small pictures of where each line's bar number is
  printed). Nothing else.
- Used for: **App Functionality** only.
- Linked to the user's identity? **No.** Used for tracking? **No.**

The store then shows **Data Not Linked to You: User Content**, which is accurate and still reassuring. (Everything
else stays on the device: sheet music, lessons, markings, practice history and recordings; microphone sound is analyzed
on the device and never sent. The random device number and internet address the reader sees are used only for the
daily limit, not stored with the file, and forgotten at the end of the day.)

## Notes for Apple's reviewer (App Review Information)

ScoreAtlas follows a pianist's playing through the microphone and turns the pages of the sheet music.
The sample piece "Warm-ups" opens on first launch with its sheet music already added: tap Follow and play its scales
on a piano (or play a recording of them near the device): the bar being played is highlighted and the pages turn by
themselves. Without a piano: tap the piece's name at the top, then Teach, play or hum along for a few seconds while tapping the right side
of the page to turn, then tap Done. Tap Follow and play or hum the same thing again: the page turns by itself.
To try reading sheet music: in the Library, tap Add music and pick any PDF of piano music, then tap Read the music.
ScoreAtlas's reader (api.atlas619.com, run by the developer with the open-source Audiveris) sends back its notes in a
minute or two, and the piece is ready to follow. No account or sign-in is needed.
Listen for notes (beta, on by default; Settings → Listen for notes) also recognizes the notes being played, on the iPad
itself (a Core ML model bundled with the app); nothing is sent anywhere. When the reader improves, pieces it read
before are read again in the background (only PDFs the user already asked it to read; Settings → Reading your music
turns it off).
New in version 1.3: a timer and a Pause button while following. Tap Follow, then the round button beside the time: the microphone
is off until you tap Resume. Leaving the app pauses too; it never listens in the background.
The app also scans paper sheet music. In the Library, tap Scan and hold the camera
over any printed page (sheet music or not): it finds the page, says what to change, and takes the picture by itself; or tap the
round button. Then tap Done and save. The camera is used only there, and the pictures stay on the device unless the user taps
Read the music.

## Screenshots (made, in `release/screenshots/`)

iPad 13-inch size (2064 × 2752 portrait, 2752 × 2064 landscape), which App Store Connect also uses for the smaller
iPads. Only a public-domain edition (Chopin, Mutopia Project) is shown. Ten, Apple's maximum. Upload them in this order; the captions are suggestions if you later
want text over them.

1. `0-hero-portrait.png`: Chopin's Revolutionary Étude, read from a PDF and followed, the bar highlighted ("Play. It turns the page.")
2. `0-hero-landscape.png`: the same, two pages side by side ("Reads your music, even Chopin")
3. `1-following.png`: the moment the page turns by itself ("Turned to page 3")
4. `2-practice-history.png`: practice history with the tempo graph and bars tinted by practice ("See how your practice went")
5. `3-markings.png`: Pencil markings: fingering, dynamics, a pedal mark, a circle, a text note ("Mark it like paper")
6. `4-scan.png`: the scanner has found the page on the desk and is about to take the picture ("Only on paper? Scan it")
7. `5-practice-menu.png`: the Practice menu ("Practice tools built in")
8. `6-trouble-spots.png`: trouble spots from recent sessions ("Practice what needs it")
9. `7-loop-metronome.png`: a trouble spot looped with the metronome and tempo ladder ("A little faster each clean time")
10. `8-dark.png`: dark appearance with dark pages ("Easy on the eyes")

**iPhone** (since 1.2; `screenshots/iphone/`, 1206 × 2622, "iPhone with Dynamic Island (medium display)", the size Apple asks for since 2026; the other sizes are made from it), in this order:

1. `1-following.png`: the étude followed, the bar highlighted ("Play. It turns the page.")
2. `2-scan.png`: the scanner has found the page and is about to take the picture ("Scan your music")
3. `3-pages.png`: the scanned pages, flat and white, before they are saved ("Straight, flat, white")
4. `4-practice-history.png`: practice history with the tempo graph
5. `5-dark.png`: dark pages

Made by `tools/make_screenshots.cjs` (the iPhone's: `phone`); run it again after UI changes.

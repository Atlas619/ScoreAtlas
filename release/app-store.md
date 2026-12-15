# ScoreAtlas: App Store listing (1.0 live since 2026-12-09; this file is ready for version 1.2.7)

Everything App Store Connect asks for, written and checked against Apple's length limits (checked again on 2026-12-15 for
version 1.2.7: subtitle 29/30, promotional text 152/170, description 3973/4,000, keywords 94/100, What's New 1699/4,000).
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

For version 1.2.7 (the description can only change together with a new version): the 1.0 text with the owner's commas,
"you need it- a little ahead" fixed to "you need it, a little ahead", and the features added since 1.0 (Listen for notes,
your tempo, learning from your playing, the scroll bar for long pieces); a few lines shortened to stay under the limit.
Paste everything from "ScoreAtlas shows" to "for pianists.":

ScoreAtlas shows your sheet music on iPad and turns the pages for you by listening to you play.

Put your iPad on the music stand, open a piece, and tap Follow. As you play, ScoreAtlas follows along in the music, highlights the bar you're playing, and turns the page just before you need it, a little ahead, the way your eyes read ahead of your hands. No foot pedal or tapping needed (though your Bluetooth page-turn pedal works too).

FOLLOWS YOUR PLAYING, NOT A METRONOME
• Speed up, slow down, pause, take a breath: ScoreAtlas keeps up.
• Practice the way you really practice: start anywhere, repeat a passage, go back a few bars, skip ahead. It finds you again quickly.
• Repeats, first and second endings, D.C., D.S., coda, and Fine are followed in the order you play them.
• Playing something that isn't in the piece, like warming up, doesn't move the page.
• It learns your playing and your tempo as you practice, and ignores talking. Lost? Hold your finger on the bar you're at.
• Listen for notes (beta): ScoreAtlas also hears the notes you play, on the iPad's own AI chip, to find you faster in busy music.

IT READS YOUR MUSIC FOR YOU
• Add a PDF (scans and phone photos of music work) and tap Read the music. In a minute or two, ScoreAtlas knows every note and bar, and can follow you. Keep practicing meanwhile.
• Have the sheet music as MusicXML (MuseScore, Sibelius, Finale, Dorico)? Add it and ScoreAtlas follows straight away, even with a choir or orchestra part, listening only for the parts you play.
• A scan it can't read? It tells you why, and can read the notes from a cleaner copy while your own marked-up pages stay on screen.
• Or teach it: play the piece once (or just a section) while turning pages yourself, and ScoreAtlas remembers where to turn.

PRACTICE TOOLS
• Practice history: after a session, see which bars you practiced most, where you hesitated, and your tempo bar by bar.
• Loop a passage: tap the first and last bar, and ScoreAtlas counts each repetition and shows its tempo.
• Trouble spots: the bars you stumble on, looped one at a time with the metronome, a little faster each clean time.
• Hands separately: practice the left or right hand alone, and ScoreAtlas follows just that hand.
• Hear the music: the sheet music played from any page, at any speed, with the bar highlighted.
• Listen back to your session with the pages following, and keep the good takes.
• Check my notes (beta): missed and wrong notes in your session, marked on the music. The practice journal shows your progress over the days.
• A metronome with any time signature, subdivisions, tap tempo, and a tempo ladder.

EVERYTHING A MUSIC STAND NEEDS
• Library: every PDF you open is kept. Long pieces get a scroll bar with a picture of each page.
• Setlists: line up pieces for a service, lesson or concert; at the end of a piece, the next one opens.
• Apple Pencil: pens in any color and size, highlighters, text notes, fingerings, and over 40 stamps for dynamics, accents, ornaments, fermatas, breath, and pedal marks. Move any marking, and zoom in to write small. Markings stay with the piece.
• Edit pages: take out blank pages, reorder, turn sideways scans, or add pages from another PDF.
• Share a setlist with its music, or a marked-up PDF with your teacher.
• Two pages side by side when your iPad is sideways, and half-page turns that show the next page's top half early.
• Pinch to zoom into the music, dark pages for dim stages, and margins trimmed so the notes are bigger.
• Lock for performing: only the pedal turns pages, so a stray touch can't.
• Works offline at the venue, with no account and no Wi-Fi needed.

PRIVATE BY DESIGN
Your library, recordings, and markings stay on your iPad. When you ask ScoreAtlas to read a PDF, it goes to ScoreAtlas's own reader and is deleted as soon as the notes are read. The microphone is used only to follow your playing on the device. No account, no ads, no tracking.

Made by a pianist, for pianists.

## Keywords (100 characters; commas, no spaces needed)

sheet music,page turner,piano,score,pdf,practice,follow,metronome,music stand,setlist,annotate

(94 characters.)

## What's New (version 1.2.7: everything since 1.0)

Versions 1.1 to 1.2.6 were never uploaded, so this one update (1.2.7) brings all of it. Paste this into "What's New in This
Version" (1699 of 4,000 characters):

```
This update brings everything we've added since the first release.

FOLLOWING
• Listen for notes (beta, in Settings): ScoreAtlas also hears the notes you play, on the iPad's own AI chip, and finds the bars they belong to, so it finds you faster and gets lost less in busy music.
• It learns your tempo: after a session, the sheet music is made again at the pace you really play, so following keeps up with you.
• Learn from my playing: after each session, ScoreAtlas looks back and learns how you play the passages it's sure of, so it gets better where you practice. (Settings → Learn from my playing; Piece → Forget what it learned.)
• Finds you faster when you start again from the top, and follows D.S. al Coda.
• Steadier when you play straight through, and when the same music is written in more than one place, it stays with the copy on the page you're playing from.
• A theme that comes back is recognized even when the reader read it a little differently.
• A page turn is no longer missed after a quick jump near the end of a page.

READING YOUR MUSIC
• Scans are read better: fifteen fixes to Audiveris, the open-source reader ScoreAtlas uses (clefs, key signatures, notes on ledger lines, chords, segno and coda signs, and pages that used to fail).
• Bar lengths are checked against the time signature, and misread first and second endings no longer skip passages.
• Pieces read before keep their reading. For the better one, open the piece and tap Piece → Sheet music options → Read this PDF again.

ALSO
• A scroll bar for long pieces: slide along the line under the music to see each page and jump there.
• Adding several files quickly keeps each piece in its own place in the library.
```

## What's New (version 1.0)

First release. Play, and ScoreAtlas turns the page. Add a PDF and tap Read the music, or start with the Warm-ups sample in your library: tap Follow and play.

## Microphone permission text (goes in the app's Info.plist as NSMicrophoneUsageDescription)

ScoreAtlas listens to your playing so it can follow along in the music and turn the pages for you. The sound stays on your iPad.

## App Privacy questionnaire ("nutrition label")

The app sends only sheet music off the iPad: a PDF the pianist asks it to read (Read the music for me), and, to match
the bars of another edition to their pages, small pictures of the printed bar numbers, to ScoreAtlas's own reader at
api.atlas619.com. It's deleted once read (the sheet music once fetched; leftovers within an
hour), with no account, name or contact details. Apple counts data as "collected" when it can be accessed longer than
needed to handle the request in real time. A reading takes a minute or two and waits up to an hour for the app, so
the safe, honest answer is to declare it:

- Do you or your third-party partners collect data from this app? **Yes.**
- Data type: **User Content → Other User Content** (the PDF of sheet music, and, when matching an edition to the
  pianist's own pages, small pictures of where each line's bar number is printed). Nothing else.
- Used for: **App Functionality** only.
- Linked to the user's identity? **No.** Used for tracking? **No.**

The store then shows **Data Not Linked to You: User Content**, which is accurate and still reassuring. (Everything
else stays on the iPad: sheet music, lessons, markings, practice history and recordings; microphone sound is analyzed
on the device and never sent. The random device number and internet address the reader sees are used only for the
daily limit, not stored with the file, and forgotten at the end of the day.)

## Notes for Apple's reviewer (App Review Information)

ScoreAtlas follows a pianist's playing through the microphone and turns the pages of the sheet music.
The sample piece "Warm-ups" opens on first launch with its sheet music already added: tap Follow and play its scales
on a piano (or play a recording of them near the iPad): the bar being played is highlighted and the pages turn by
themselves. Without a piano: tap Piece, then Teach, play or hum along for a few seconds while tapping the right side
of the page to turn, then tap Done. Tap Follow and play or hum the same thing again: the page turns by itself.
To try reading sheet music: in the Library, tap Add music and pick any PDF of piano music, then tap Read the music.
ScoreAtlas's reader (api.atlas619.com, run by the developer with the open-source Audiveris) sends back its notes in a
minute or two, and the piece is ready to follow. No account or sign-in is needed.
Settings → Listen for notes (beta, off by default) also recognizes the notes being played, on the iPad itself (a
Core ML model bundled with the app); nothing is sent anywhere.

## Screenshots (made, in `release/screenshots/`)

iPad 13-inch size (2064 × 2752 portrait, 2752 × 2064 landscape), which App Store Connect also uses for the smaller
iPads. Only the app's own sample music and a public-domain edition (Chopin, Mutopia Project) are shown. Ten, Apple's maximum. Upload them in this order; the captions are suggestions if you later
want text over them.

1. `0-hero-portrait.png`: Chopin's Revolutionary Étude, read from a PDF and followed, the bar highlighted ("Play. It turns the page.")
2. `0-hero-landscape.png`: the same, two pages side by side ("Reads your music, even Chopin")
3. `1-following.png`: following the Warm-ups sample
4. `2-practice-history.png`: practice history with the tempo graph and bars tinted by practice ("See how your practice went")
5. `3-markings.png`: Pencil markings: fingering, dynamics, a pedal mark, a circle, a text note ("Mark it like paper")
6. `4-two-pages-landscape.png`: two pages side by side, iPad sideways ("Your whole music stand")
7. `5-practice-menu.png`: the Practice menu ("Practice tools built in")
8. `6-trouble-spots.png`: trouble spots from recent sessions ("Practice what needs it")
9. `7-loop-metronome.png`: a trouble spot looped with the metronome and tempo ladder ("A little faster each clean time")
10. `8-dark.png`: dark appearance with dark pages ("Easy on the eyes")

Made by `tools/make_screenshots.cjs`; run it again after UI changes.

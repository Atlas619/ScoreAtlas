"""Builds the website's document pages (privacy, support, terms, open source, 404) from the texts below, with the
site's header and footer. Run after changing a text:  python3 tools/make_site_pages.py
The web app's own addresses for the privacy policy and support (../privacy.html, ../support.html) lead there."""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, "site")
EMAIL = "ethan@atlas619.com"  # the public contact address
UPDATED = "December 30, 2026"  # the day the privacy policy or the terms last changed

# every page carries its style sheet with it: it shows after one trip to the server, and a browser can't put a new page together
# with an old style sheet it had kept (old colors and odd spacing until it was loaded again)
CSS = open(os.path.join(HERE, "site.css")).read()

def rows(body):
    """The page's opening on the gray stand, then the first page's white list: each part's heading on the left, its text on the right"""
    top, *parts = re.split(r"<h2>", body.strip())
    cells = "".join(f"<section>\n<h2>{h}</h2>\n<div>\n{t.strip()}\n</div>\n</section>\n" for h, t in (x.split("</h2>", 1) for x in parts))
    return f'<div class="start">\n<div class="wrap">\n{top.strip()}\n</div>\n</div>' + (f'\n<div class="wrap list">\n<div class="cells">\n{cells}</div>\n</div>' if cells else "")

def site_page(name, title, desc, body):
    # (a wrong address can have slashes in it: that page finds its files from the top)
    base = '<base href="/">\n' if name == "404.html" else ""
    here = lambda html: html.replace(f'href="{name}"', f'href="{name}" aria-current="page"')
    return f"""<!doctype html>
<html lang="en">
<head>
{base}<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#e8e8ec">
<meta name="apple-itunes-app" content="app-id=6844851225">
<link rel="icon" href="favicon.ico" sizes="96x96">
<link rel="apple-touch-icon" href="apple-touch-icon.png?2">
<style>
{CSS}</style>
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="./"><img src="img/icon-64.png" alt="" width="30" height="30">ScoreAtlas</a>
    <nav aria-label="Site"><a href="./#practice">Practice</a>{here('<a href="privacy.html">Privacy</a><a class="always" href="support.html">Support</a>')}<a class="pill always" href="https://apps.apple.com/us/app/scoreatlas/id6844851225">Get the app</a></nav>
  </div>
</header>
<main class="doc">
{rows(body)}
</main>
<footer>
  <div class="wrap">
    <a class="brand" href="./"><img src="img/icon-64.png" alt="" width="24" height="24">ScoreAtlas</a>
    <nav aria-label="More">{here('<a href="privacy.html">Privacy</a><a href="support.html">Support</a><a href="terms.html">Terms</a><a href="open-source.html">Open source</a>')}</nav>
    <small>© 2026 <a href="ethan/">Ethan Chen</a></small>
  </div>
</footer>
</body>
</html>
"""

def app_page(name, title):
    """The web app's address for this page leads to the website's"""
    return f'''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>{title}</title>
<meta http-equiv="refresh" content="0; url=https://atlas619.com/{name}">
<p><a href="https://atlas619.com/{name}">{title}</a></p>
</html>
'''

PRIVACY = f"""<h1>Privacy Policy</h1>
<p class="updated">Last updated: {UPDATED}</p>
<p>ScoreAtlas is made by <a href="ethan/">Ethan Chen</a>.</p>
<p class="short"><b>In short:</b> your music, recordings and markings stay on your iPad or iPhone. The only time anything leaves it is when you
ask ScoreAtlas to read the music in a PDF: then that PDF goes to ScoreAtlas's own reader, which deletes it as soon as the notes
are read (and when the reader improves, a PDF you already asked it to read may be sent once more, to read it better). No
account, no ads, no tracking.</p>

<h2>What the app keeps, and where</h2>
<p>ScoreAtlas stores the following only on your device, in the app's own storage:</p>
<ul>
<li>the PDFs you open (your library) and your setlists;</li>
<li>sheet music (MusicXML), whether you added it or ScoreAtlas read it for you, and what the app learns when you teach it a piece
or from your playing (a description of how passages sounded, not a recording, and the tempo you play each piece at),
including notes it corrected from your playing;</li>
<li>a cleaner copy you sent for a piece, so it can be read again when the reader improves;</li>
<li>your Apple Pencil markings;</li>
<li>summaries of your practice sessions (which bars you played, tempo, hesitations, notes checked) and where you last stopped;</li>
<li>recordings you chose to keep (Keep this take);</li>
<li>your settings.</li>
</ul>
<p>Deleting a piece from the library deletes what the app kept about it; deleting the app deletes everything. The web version keeps
the same things in your browser's own storage on your device; clearing the website's data in the browser deletes them.</p>

<h2>Reading the music in a PDF</h2>
<p>When you tap <b>Read the music for me</b> (or allow ScoreAtlas to read PDFs as you add them), the app sends that PDF over a
secure (HTTPS) connection to ScoreAtlas's reader at api.atlas619.com, a server run by ScoreAtlas, where the open-source program
Audiveris reads the notes. Then:</p>
<ul>
<li>the PDF is deleted from the server as soon as it has been read, and the sheet music as soon as the app has fetched it
(anything left over is deleted within an hour, for example if the app was closed);</li>
<li>nothing is kept, looked at, shared or used for anything else, and nothing is used to train any software;</li>
<li>the request carries no name, account or contact information. The app sends a random number made on your device, and the
server sees your internet address as every website does; both are used only to keep anyone from overloading the reader (a daily
limit), are not stored with the file, and are forgotten at the end of the day.</li>
</ul>
<p><b>Read again when the reader improves.</b> When ScoreAtlas's reader gets better, the app may send a PDF it already read for
you once more, so its sheet music can be read again with the better reader: only PDFs you already asked it to read (or the
cleaner copy you sent for one), never sheet music files you added yourself or pieces you taught. It happens in the
background, one piece at a time, only after the app has said so on its What's New page, and you can turn it off in Settings
→ Reading your music. The same rules apply: the PDF is deleted as soon as it has been read, and nothing is kept.</p>
<h2>Reading the bar numbers on your pages</h2>
<p>When ScoreAtlas reads the music in a PDF for you (to check the reader's bars against the numbers printed on the pages), when
the notes come from a cleaner copy laid out differently from your PDF, or when you tap <b>Read them from my pages</b> in Sheet
music options, the app reads the bar numbers printed on your own pages to match the bars to them. It sends only small
pictures of the corner where each line of music starts (a few centimeters, where the bar number is printed), never the whole
page, to the same reader, which reads the digits and deletes the pictures at once. The same rules apply: nothing is kept,
and the daily limit counts the request the same way.</p>
<p>The server keeps no record of what was read. Nothing is read without you asking for it first: the only PDFs sent again
are ones you already asked it to read (see above).</p>

<h2>The microphone</h2>
<p>ScoreAtlas uses the microphone only while you have Follow or Teach turned on (or the microphone check), to follow your playing
and turn the pages. The sound is analyzed on your device as you play and never sent anywhere. The most recent session is kept in the
device's memory so you can listen back to it or check your notes (the note recognition runs on your device too), and is discarded
when you start a new session or close the app, unless you tap Keep this take: then it is saved on your device until you delete it.
With Listen for notes (on unless you turn it off in Settings), the notes you play are also recognized on your device as you play (in the app, on its own
AI chip); they are used only to follow you and are never sent anywhere.
Recordings leave your device only when you share one yourself.</p>
<p>Our website, atlas619.com, listens only if you tap Use my own piano and your browser's question is answered with yes, and only until you
stop it or leave the page. The sound is worked out in your browser as you play. It is not recorded or sent anywhere.</p>

<h2>The camera</h2>
<p>ScoreAtlas uses the camera only while the scanner is open (Library → Scan), to photograph pages of your sheet music. Finding the page,
straightening it and checking whether its notes can be read all happen on your device. The pictures are not sent anywhere. Saved pages become a PDF in
your library, which goes to the reader only if you ask for it to be read, as described above. Choosing photos you already have works the
same way: ScoreAtlas sees only the ones you choose.</p>

<h2>No accounts, ads or tracking</h2>
<p>There is no sign-in. ScoreAtlas contains no advertising, no analytics and no third-party tracking, and it does not sell or
share personal information of any kind. This website sets no cookies and uses no analytics. Since nobody is tracked, everything
works the same whether or not your browser sends a Do Not Track or Global Privacy Control signal.</p>

<h2>Network use</h2>
<p>Apart from reading PDFs as described above, the app works without an internet connection. On the website version, when online,
it may download its own updated files. These requests contain no information about you or your music beyond the internet address
every request has.</p>

<h2>The companies whose computers we use</h2>
<ul>
<li><b>Hetzner</b> runs the computer, in Finland, that this website and ScoreAtlas's reader are on.</li>
<li><b>GitHub</b> (GitHub Pages) hosts the web version of the app. GitHub records visitors' internet addresses for security, as its
<a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">privacy statement</a> explains.</li>
<li><b>Apple</b> delivers the app through the App Store, under
<a href="https://www.apple.com/legal/privacy/">Apple's privacy policy</a>.</li>
</ul>

<h2>Your rights</h2>
<p>You decide what is sent: the reader works only on what you ask it to read, and uses your internet address only to answer you and to
keep the service from being overloaded. In many places, such as the European Union, the United Kingdom and California, the law gives you
the right to see, correct or delete what someone holds about you, and to complain to your data protection authority. ScoreAtlas keeps
nothing about you on its server, so everything there is to see or delete is on your own device. If you write to us, we keep your
message only to answer it, and delete it if you ask. For any question or request, use the address below.</p>

<h2>Children</h2>
<p>ScoreAtlas is suitable for all ages. It never asks anyone, children included, for a name, an address or anything else about
themselves.</p>

<h2>Changes</h2>
<p>If this policy ever changes, the new version will be posted on this page with a new date, and an important change is announced on
the app's What's New page.</p>

<h2>Contact</h2>
<p>Questions? Email <a href="ethan/">Ethan Chen</a> at <a href="mailto:{EMAIL}">{EMAIL}</a>, or <a href="https://github.com/Atlas619/ScoreAtlas/issues">open an issue on GitHub</a>.</p>
"""

SUPPORT = f"""<h1>Support</h1>
<p>ScoreAtlas shows your sheet music on iPad and iPhone and turns the pages by listening to you play. Get it free on the
<a href="https://apps.apple.com/us/app/scoreatlas/id6844851225">App Store</a>. Inside the app, tap ⋯ at the top right (View in version 1.1), then Help, for a full guide.</p>

<h2>Common questions</h2>
<details><summary>How do I get a piece ready to follow?</summary>
<p>Add its PDF (Library → Add music). ScoreAtlas offers to read the music for you: tap Read the music. In a minute or two (about ten for a
30-page piece) the sheet music is added and Follow is ready. You can keep using the app meanwhile, or close it: the reading carries on and is added
the next time you open the piece.</p></details>
<details><summary>The reading failed. Why, and what can I do?</summary>
<p>When a reading fails, the app says why (tap the piece's name, then <b>What can I do?</b>, for the full guide; in version 1.1 the button is called Piece):</p>
<ul>
<li><b>No staff lines found on a page:</b> a cover, title or text page, a photo, or a very faint scan. Take non-music pages
out with Edit pages and try again; scan faint pages darker, or with Scan in the Library (version 1.2) if you have them on paper.</li>
<li><b>Staff lines too small or blurry:</b> a low-resolution scan or a distant phone photo. Use Scan in the Library (version 1.2), which tells you
when a page is too small or blurry, or scan at 300 dpi, flat and straight.</li>
<li><b>The reader got stuck on a page:</b> handwriting, stamps or stickers over the music, or a curled page. A cleaner copy
usually works, or take that page out.</li>
<li><b>Took too long:</b> a very long or dense score. Read one movement at a time (Edit pages → Save as a copy).</li>
</ul>
<p><b>Try a cleaner copy:</b> pick a sharper scan or a clean edition of the same music (IMSLP has free public-domain
editions of most classical pieces). Your own pages and markings stay on screen; only the notes come from the cleaner copy.
If its pages are laid out differently, the app reads the bar numbers printed on your pages to match the bars to them, and
shows each page's corner so you can check. Or add a MusicXML file, or Teach the piece: play it once while turning the pages yourself.</p></details>
<details><summary>Follow gets lost in some places.</summary>
<p>The reader can misread a few bars on a difficult scan. If it loses you, press and hold the bar you're playing for half
a second and it carries on from there; turning to the page you're on yourself also helps. A cleaner copy (the piece's name → Sheet
music options → Read the notes again from a cleaner copy) usually helps; Teach is the backup for pieces that won't read
well. With Learn from my playing on (Settings), the app looks back over each session and keeps the passages it is sure
of, so following gets better where you practice, and learns the tempo you play the piece at. Listen for notes (beta, on
unless you turn it off in Settings) also follows the notes you play, which helps most in dense music. Settings → Turn pages earlier or later adjusts the
timing.</p></details>
<details><summary>The app doesn't turn pages when I play.</summary>
<p>Each piece needs its sheet music (read by ScoreAtlas, or a MusicXML file you add) or one taught playthrough. Tap the piece's name to
see which it has. Then tap Follow and play.</p></details>
<details><summary>The microphone doesn't work.</summary>
<p>Open the Settings app, find ScoreAtlas (or Safari, if you use the website), and allow the microphone. Then try Help →
Check the microphone and the pedal: the note names should light up as you play.</p></details>
<details><summary>Pages turn too early or too late for me.</summary>
<p>Open Settings in the app and move Turn pages earlier or later.</p></details>
<details><summary>I already have the sheet music as a file.</summary>
<p>Add it with its PDF (Library → Add music, pick both), or open the piece, tap its name, then <b>Add a sheet music file</b>. MusicXML files
(.mxl, .musicxml) from MuseScore, Audiveris, Sibelius, Finale or Dorico work.</p></details>
<details><summary>Does my music leave my device?</summary>
<p>Only when ScoreAtlas reads the music in a PDF for you: the PDF goes to ScoreAtlas's reader and is deleted as soon as it has
been read (and, to match the bars to your pages, small pictures of where the bar numbers are printed). When the reader
improves, a PDF you already asked it to read may be sent once more to read it better (Settings → Reading your music turns
this off). Everything else stays on your device. See the <a href="privacy.html">privacy policy</a>.</p></details>
<details><summary>A piece's sheet music changed by itself.</summary>
<p>When ScoreAtlas's reader improves, pieces it read for you are read again with the better reader, one at a time, and the
new reading is put in place the next time you open the piece (a short note says so). Your page starts, chosen parts and
markings stay. What it learned from your playing stays too, unless the new reading has different bars; then it starts
afresh. If a new reading comes out worse, the old one stays. Settings → Reading your music turns this off; What's new
(Settings → About, or Help) tells you what changed in the app.</p></details>

<h2>Contact</h2>
<p>Found a problem or have an idea? Email <a href="ethan/">Ethan Chen</a> at <a href="mailto:{EMAIL}">{EMAIL}</a>, or <a href="https://github.com/Atlas619/ScoreAtlas/issues">open an issue on GitHub</a>.</p>
"""

TERMS = f"""<h1>Terms of Use</h1>
<p class="updated">Last updated: {UPDATED}</p>
<p>ScoreAtlas is made by <a href="ethan/">Ethan Chen</a> and is free: there is nothing to buy, so nothing to refund. By using the app or its music reader
you agree to these few terms. The app from the App Store also comes with
<a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Apple's standard license agreement</a>.</p>
<h2>Your music</h2>
<p>Use ScoreAtlas with music you have the right to use: music you bought, own, wrote, or that is in the public domain. ScoreAtlas
reads a PDF only to give you its notes for your own practice and performance; it doesn't keep, publish or share your files.</p>
<h2>The music reader</h2>
<p>The reader is offered as is, for personal use, with daily limits so it stays available to everyone. Please don't use it in
bulk, automate it, or use it for anything other than ScoreAtlas. Readings can contain mistakes; check important passages.</p>
<h2>No warranty</h2>
<p>ScoreAtlas is provided as is, without warranty of any kind. Page turns, readings and note checks are done by software and
can be wrong, so keep your own copy of the music close at hand when it matters, such as on stage. To the extent the law allows,
the maker of ScoreAtlas isn't liable for any loss from using it. Nothing here takes away rights the law where you live gives you.</p>
<h2>If something here is yours</h2>
<p>The music, recordings and pictures on this website are in the public domain, licensed, or our own. If you believe something of yours is
used here without permission, write to the address below, say what it is and where, and it will be looked at right away.</p>
<h2>Changes</h2>
<p>These terms may be updated; the new version will be posted here with a new date.</p>
<h2>Contact</h2>
<p><a href="mailto:{EMAIL}">{EMAIL}</a></p>
"""

OPEN_SOURCE = """<h1>Open source</h1>
<p>ScoreAtlas's own code is public at <a href="https://github.com/Atlas619/ScoreAtlas">github.com/Atlas619/ScoreAtlas</a>.
It is built on the following open-source software, with thanks.</p>
<h2>The music reader: Audiveris</h2>
<p>ScoreAtlas's reader (api.atlas619.com) runs <a href="https://github.com/Audiveris/audiveris">Audiveris</a> 5.9.0, an
optical music recognition program by Hervé Bitteur and contributors, licensed under the
<a href="https://www.gnu.org/licenses/agpl-3.0.html">GNU Affero General Public License, version 3</a>. Its complete source code is
at <a href="https://github.com/Audiveris/audiveris/tree/5.9.0">github.com/Audiveris/audiveris (tag 5.9.0)</a>. ScoreAtlas uses it
as a separate program, built with these changes of ours:</p>
<ul>
<li>One optional library Audiveris doesn't use for exporting (jai-core) is left out.</li>
<li>A one-line fix stops a crash on some tempo markings (in <code>MetronomeInter.java</code>; it made a whole PDF fail to read).</li>
</ul>
<p>And our fixes to how it reads scans, each a patch file in
<a href="https://github.com/Atlas619/ScoreAtlas/tree/main/server/audiveris-patches">server/audiveris-patches</a> that says what
it changes and why. The main ones:</p>
<ol>
<li>Octave lines (8va, 8vb) cover the whole dashed line, so the notes under it aren't read an octave off.</li>
<li>Three crashes that stopped a whole page (at the image border, past a stem's end, a slur with no staff around).</li>
<li>When one page can't be read, the other pages are still kept.</li>
<li>Beams measured on the page are trusted, so eighth notes on scans with thick beams aren't read as quarters.</li>
<li>Notes on ledger lines that sit a pixel or two off are found.</li>
<li>Key signatures with closely packed flats are read in full.</li>
<li>Faint note heads no longer take strokes away from a clef or note at the top of the page.</li>
<li>A clef printed over a doubtful note head is kept.</li>
<li>A clear clef in the middle of a line is no longer lost to a fake note read from its strokes.</li>
<li>Chords the rhythm step couldn't place in time are kept instead of left out.</li>
<li>A staff whose opening clef isn't recognized takes it from its partner staff or the line above, instead of treble.</li>
<li>A slow step on a busy server no longer stops the whole PDF from being exported.</li>
<li>Segno and coda signs, and "To Coda", are exported, so D.S. al Coda is followed.</li>
<li>The smaller clefs printed inside a line are found.</li>
<li>Three more crashes that dropped a whole page (a bar number in the margin, a note head without stems, a note past
the last bar).</li>
<li>A segno printed over a start-repeat sign at the beginning of a line is exported too.</li>
<li>Octave signs are told apart from other text, belong to the right staff, and shift every note under their line.</li>
<li>Clef changes are looked for first, by their likeness to the clefs at the start of the lines, before parts of them are
taken for notes; clefs at the start of a line are told by their size and place when they aren't recognized.</li>
<li>Beams that stick together, touch something else or lost a stem at one end are found, and their thickness isn't measured on
the thinner beams of small notes.</li>
<li>An empty picture saved with a page no longer loses the whole piece at the end.</li>
<li>Three rare faults no longer lose a page, and a bar that can't be written out no longer moves the bars after it.</li>
</ol>
<p>The source of our build is Audiveris 5.9.0 plus those files, under the same license. Before Audiveris reads a PDF,
ScoreAtlas's own code straightens curved pages, evens out their contrast, takes out pencil marks, and draws pages with
very small or very large print at a size Audiveris can read; the program itself is unchanged by that. Exactly how the reader is built and run (the
build recipe, Docker image and the small service around it) is public in
<a href="https://github.com/Atlas619/ScoreAtlas/tree/main/server">ScoreAtlas's server folder</a>. Its text recognition uses
<a href="https://github.com/tesseract-ocr/tesseract">Tesseract</a> language data (Apache 2.0), and the bar numbers printed on your
pages are read by the Tesseract program itself (Apache 2.0, the Ubuntu package).</p>
<h2>In the app</h2>
<ul>
<li><a href="https://github.com/mozilla/pdf.js">PDF.js</a>: shows PDFs. Apache 2.0.</li>
<li><a href="https://github.com/Hopding/pdf-lib">pdf-lib</a>: edits pages and builds marked-up PDFs. MIT.</li>
<li><a href="https://github.com/tensorflow/tfjs">TensorFlow.js</a> and <a href="https://github.com/spotify/basic-pitch-ts">Basic Pitch</a>:
hear the notes for Check my notes, on the device. Apache 2.0.</li>
<li><a href="https://github.com/Yujia-Yan/Transkun">Transkun</a> (Yujia Yan): hears the notes for Listen for notes in the app,
on the device's AI chip. MIT.</li>
<li><a href="https://github.com/101arrowz/fflate">fflate</a>: unzips sheet music files. MIT.</li>
<li><a href="https://capacitorjs.com">Capacitor</a>: the app around the web app. MIT.</li>
<li>Atkinson Hyperlegible (Braille Institute): the typeface of text notes on the page. SIL Open Font License.</li>
</ul>
<p>Their license texts are in the app's <a href="https://github.com/Atlas619/ScoreAtlas/tree/main/vendor">vendor folder</a>.</p>
<h2>On this website</h2>
<ul>
<li>The piano you can play: FluidR3 GM by Frank Wen. MIT.</li>
<li>The Ode to Joy pages: engraved with <a href="https://lilypond.org">LilyPond</a>, whose Emmentaler music typeface is under the SIL Open Font License.</li>
<li>The handwriting on the page to draw on: Caveat, by the Caveat Project Authors. SIL Open Font License.</li>
</ul>
<p>The license texts for this website: <a href="licenses.txt">licenses.txt</a>.</p>
"""

NOT_FOUND = """<h1>Page not found</h1>
<p>That page isn't here.</p>
<p class="cta"><a class="btn" href="./">Go to the home page</a></p>
"""

# curly apostrophes, as in print
PRIVACY, SUPPORT, TERMS, OPEN_SOURCE, NOT_FOUND = (re.sub(r"(?<=[A-Za-z])'(?=[A-Za-z])", "’", t) for t in (PRIVACY, SUPPORT, TERMS, OPEN_SOURCE, NOT_FOUND))

pages = {
    "privacy.html": ("ScoreAtlas Privacy Policy", "How ScoreAtlas handles your music: it stays on your device.", PRIVACY),
    "support.html": ("ScoreAtlas Support", "Help with ScoreAtlas, the sheet music app that turns its own pages.", SUPPORT),
    "terms.html": ("ScoreAtlas Terms of Use", "The terms for using ScoreAtlas and its music reader.", TERMS),
    "open-source.html": ("ScoreAtlas Open Source", "The open-source software ScoreAtlas is built on, including Audiveris.", OPEN_SOURCE),
    "404.html": ("Page not found · ScoreAtlas", "Page not found.", NOT_FOUND),
}
for name, (title, desc, body) in pages.items():
    with open(os.path.join(HERE, name), "w") as f:
        f.write(site_page(name, title, desc, body))
for name in ("privacy.html", "support.html"):
    with open(os.path.join(ROOT, name), "w") as f:
        f.write(app_page(name, pages[name][0]))
print("pages written")

page = open(os.path.join(HERE, "index.html")).read()
a = page.index("<style>") + 7
open(os.path.join(HERE, "index.html"), "w").write(page[:a] + "\n" + CSS + page[page.index("</style>"):])

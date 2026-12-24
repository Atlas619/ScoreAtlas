// Unit checks of reading MusicXML and the order measures are played in.  node tests/score-unit.js
import { readScore, playOrder, keepParts, withPageStarts, parsePageStarts, suggestParts, shiftPages, fitMeters, sameBars, tempoWord, wordTempos, timeline } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { clefUnits } from "../engine/clefs.js";
import { repairBars } from "../engine/barnumbers.js";

// A one-staff score; each measure: { notes: "C4 D4" (quarters), marks: MusicXML to put first, end: MusicXML to put last }
function xml(measures, { divisions = 1 } = {}) {
  const body = measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? `<attributes><divisions>${divisions}</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>` : ""}${m.marks || ""}${
    (m.notes || "C4 C4 C4 C4").split(" ").map((n) => `<note><pitch><step>${n[0]}</step><octave>${n.slice(-1)}</octave></pitch><duration>${divisions}</duration></note>`).join("")
  }${m.end || ""}${m.raw || ""}</measure>`).join("");
  return `<?xml version="1.0"?><!DOCTYPE score-partwise><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
}
const fwd = `<barline location="left"><repeat direction="forward"/></barline>`;
const back = (times) => `<barline location="right"><repeat direction="backward"${times ? ` times="${times}"` : ""}/></barline>`;
const ending = (num, type, loc = "left") => `<barline location="${loc}"><ending number="${num}" type="${type}"/></barline>`;
const dir = (inner) => `<direction><direction-type>${inner}</direction-type></direction>`;
const sound = (attrs) => `<sound ${attrs}/>`;

let fails = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`);
};
const order = (ms) => playOrder(readScore(xml(ms))).map((i) => i + 1);

check("plain", order([{}, {}, {}]), [1, 2, 3]);
check("repeat from the start", order([{}, { end: back() }, {}]), [1, 2, 1, 2, 3]);
check("repeat a middle passage", order([{}, { marks: fwd }, { end: back() }, {}]), [1, 2, 3, 2, 3, 4]);
check("repeat three times", order([{ marks: fwd }, { end: back(3) }, {}]), [1, 2, 1, 2, 1, 2, 3]);
check("first and second endings", order([{ marks: fwd }, {}, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, { marks: ending("2", "start"), end: ending("2", "stop", "right") }, {}]), [1, 2, 3, 1, 2, 4, 5]);
check("two repeats in a row", order([{ marks: fwd }, { end: back() }, { marks: fwd }, { end: back() }]), [1, 2, 1, 2, 3, 4, 3, 4]);
// endings a reader saw where there are none (an 8va line or a tuplet bracket taken for a volta bracket) have no repeat
// sign: they mustn't make bars be skipped
check("endings without a repeat sign are ignored", order([{}, { marks: ending("1", "start"), end: ending("1", "stop", "right") }, { marks: ending("2", "start") }, {}, {}]), [1, 2, 3, 4, 5]);
check("a second ending that never stops skips nothing", order([{}, { marks: ending("1", "start"), end: ending("1", "stop", "right") }, {}, { marks: ending("2", "start") }, {}, {}, { marks: ending("1", "start"), end: ending("1", "stop", "right") }, {}]), [1, 2, 3, 4, 5, 6, 7, 8]);
check("first ending without a second bracket", order([{ marks: fwd }, {}, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, {}]), [1, 2, 3, 1, 2, 4]);
// a stray bracket just before real endings (Schumann's Arabeske read with a "2." over the bar before the "1.") is ignored,
// the real endings still work (1.2.5.2)
check("a stray bracket before real endings is ignored", order([{ marks: fwd }, { marks: ending("2", "start"), end: ending("2", "stop", "right") }, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, { marks: ending("2", "start"), end: ending("2", "stop", "right") }, {}, {}]), [1, 2, 3, 1, 2, 4, 5, 6]);
// two first-ending brackets in a row around a repeat sign (Count on Me's reading) aren't a first and second ending: the
// repeat is played and nothing is skipped (1.2.5.2; the first bracket there is never closed)
check("two first-ending brackets in a row skip nothing", order([{}, { marks: ending("1", "start") }, { end: back() }, { marks: ending("1", "start"), end: ending("1", "stop", "right") }, {}, {}]), [1, 2, 3, 1, 2, 3, 4, 5, 6]);
// Prince of Peace as read (2026-12-21): the "2." read as another "1.", the segno not read; printed 1-4, 2-3 5, 2, 6-7
check("a second ending read as another 1.", order([{ marks: fwd }, {}, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, { marks: ending("1", "start") }, {}, {}]), [1, 2, 3, 1, 2, 4, 5, 6]);
{
  const read = (extra = {}) => order([{}, { marks: fwd }, { raw: sound('tocoda="c"') }, { marks: ending("1", "start"), end: ending("1", "stop", "right") + back() }, { marks: ending("1", "start") }, { raw: sound('dalsegno="s"') }, { ...extra }, {}]);
  check("endings, then D.S. al Coda with the segno not read: back to the only start-repeat sign", read(), [1, 2, 3, 4, 2, 3, 5, 6, 2, 3, 7, 8]);
}
check("a D.S. with no segno and no start-repeat sign goes nowhere", order([{}, {}, { raw: sound('dalsegno="s"') }, {}]), [1, 2, 3, 4]);
check("a D.S. with no segno and two start-repeat signs goes nowhere", order([{ marks: fwd }, { end: back() }, { marks: fwd }, { end: back() }, { raw: sound('dalsegno="s"') }, {}]), [1, 2, 1, 2, 3, 4, 3, 4, 5, 6]);
check("a segno that was read is used, not the start-repeat sign", order([{ marks: fwd }, { end: back() }, { marks: dir("<segno/>") + sound('segno="s"') }, { raw: sound('dalsegno="s"') }, {}]), [1, 2, 1, 2, 3, 4, 3, 4, 5]);
check("first ending ending with D.C.", order([{}, { marks: ending("1", "start"), end: ending("1", "stop", "right"), raw: sound('dacapo="yes"') }, { marks: ending("2", "start"), end: ending("2", "stop", "right") }, {}]), [1, 2, 1, 3, 4]);
check("D.C. al Fine (sound marks)", order([{}, { raw: sound('fine="yes"') }, {}, { raw: sound('dacapo="yes"') }]), [1, 2, 3, 4, 1, 2]);
check("D.C. al Fine (words only)", order([{}, { marks: dir("<words>Fine</words>") }, {}, { marks: dir("<words>D.C. al Fine</words>") }]), [1, 2, 3, 4, 1, 2]);
check("D.C. with repeats skipped after the jump", order([{ marks: fwd }, { end: back() }, { raw: sound('dacapo="yes"') }]), [1, 2, 1, 2, 3, 1, 2, 3]);
check("D.S. al Coda", order([{}, { marks: dir("<segno/>") + sound('segno="s"') }, { raw: sound('tocoda="c"') }, { raw: sound('dalsegno="s"') }, { marks: dir("<coda/>") + sound('coda="c"') }, {}]), [1, 2, 3, 4, 2, 3, 5, 6]);
check("To Coda with the coda sign not read: the coda starts after the D.S.", order([{}, { marks: dir("<segno/>") + sound('segno="s"') }, { marks: dir("<words>To Coda</words>") }, {}, { raw: sound('dalsegno="s"') }, {}, {}]), [1, 2, 3, 4, 5, 2, 3, 6, 7]);
check("only the To Coda sign read: still the bar after the D.S.", order([{}, { marks: dir("<segno/>") + sound('segno="s"') }, { marks: dir("<words>To Coda</words>") + dir("<coda/>") + sound('coda="c"') }, { raw: sound('dalsegno="s"') }, {}]), [1, 2, 3, 4, 2, 3, 5]);
check("D.S. al Coda read with its D lost", order([{}, { marks: dir("<segno/>") + sound('segno="s"') }, { marks: dir("<words>To Coda</words>") }, { marks: dir("<words>‘ .S. lCod</words>") }, {}]), [1, 2, 3, 4, 2, 3, 5]);
check("al Fine with the Fine not read: stop at the repeat sign", order([{ marks: fwd }, { end: back() }, {}, { marks: dir("<words>Da Capo a ine</words>") }]), [1, 2, 1, 2, 3, 4, 1, 2]);

// Reading notes: chords, two voices (backup), ties, rests
{
  const s = readScore(`<?xml version="1.0"?><score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>2</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>
    <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration></note>
    <note><rest/><duration>2</duration></note>
    <note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><tie type="start"/></note>
    <backup><duration>8</duration></backup>
    <note><pitch><step>C</step><octave>3</octave></pitch><duration>8</duration></note>
  </measure><measure number="2">
    <note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch><duration>2</duration><tie type="stop"/></note>
    <note><pitch><step>A</step><octave>4</octave></pitch><duration>6</duration></note>
  </measure></part></score-partwise>`);
  const m1 = s.measures[0].notes.map((n) => `${n.midi}@${n.start}+${n.length}`);
  check("chord, rest, second voice", m1, ["60@0+1", "64@0+1", "68@2+3", "48@0+4"]);
  check("a tied note isn't struck again", s.measures[1].notes.map((n) => `${n.midi}@${n.start}`), ["69@1"]);
  check("measure length", s.measures.map((m) => m.quarters), [4, 4]);
}
// Parts, and the pianist's own page breaks given as bar numbers
{
  const note = (step, octave, dur = 4) => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${dur}</duration></note>`;
  const bar = (n, body) => `<measure number="${n}">${n === 1 ? "<attributes><divisions>1</divisions></attributes>" : ""}${body}</measure>`;
  const s = readScore(`<?xml version="1.0"?><score-partwise><part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part><score-part id="P2"><part-name>Violin</part-name></score-part></part-list>
    <part id="P1">${bar(1, note("C", 4))}${bar(2, note("D", 4))}${bar(3, note("E", 4))}${bar(4, note("F", 4))}</part>
    <part id="P2">${bar(1, note("G", 5))}${bar(2, note("A", 5))}${bar(3, note("B", 5))}${bar(4, note("C", 6))}</part></score-partwise>`);
  check("part names", s.parts.map((p) => p.name), ["Piano", "Violin"]);
  check("notes know their part", s.measures[0].notes.map((n) => n.part), [0, 1]);
  check("keep only the piano part", keepParts(s, [0]).measures.map((m) => m.notes.map((n) => n.midi).join()), ["60", "62", "64", "65"]);
  check("keeping no parts means all of them", keepParts(s, []).measures[0].notes.length, 2);
  const paged = withPageStarts(s, [3]);
  check("bar numbers give the pages", paged.measures.map((m) => m.page), [1, 1, 2, 2]);
  check("... and the page count", paged.pages, 2);
  check("reading typed bar numbers", parsePageStarts("12, 27 41;  60"), [12, 27, 41, 60]);
  check("page turns from bar numbers", playOrder(paged).map((i) => paged.measures[i].page), [1, 1, 2, 2]);
}
// Which parts the pianist plays: the piano (by name or two staves), and tiny misread bits grouped
check("piano suggested among choir parts", suggestParts([{ name: "Part I", staves: 1, notes: 97 }, { name: "l ;", staves: 1, notes: 7 }, { name: "Piano", staves: 2, notes: 960 }]), { mine: [2], fragments: [1], split: [] });
check("a two-staff part counts as piano", suggestParts([{ name: "", staves: 2, notes: 300 }, { name: "Orchestra", staves: 1, notes: 200 }]).mine, [0]);
check("a concerto: only the solo part, not the orchestra or bits of it", suggestParts([{ name: "Voice", staves: 1, notes: 19 }, { name: "(Solo)", staves: 2, notes: 7488 }, { name: "Klavier II", staves: 2, notes: 2153 }, { name: "II", staves: 2, notes: 489 }, { name: "H", staves: 2, notes: 387 }]).mine, [1]);
check("two pianos without a solo label: Piano II is the orchestra", suggestParts([{ name: "Piano I", staves: 2, notes: 900 }, { name: "Piano II", staves: 2, notes: 800 }]).mine, [0]);
// a two-piano score whose labels the reader garbled: parts playing beside the main one are the orchestra or bits of it;
// a piano split by the reader on other lines keeps all its bits; similar sizes keep both (a duet, say)
check("garbled two-piano labels: the main piano part alone", suggestParts([
  { name: "Voice", staves: 1, notes: 20, bars: 5, along: [0, 0, 0, 0] },
  { name: "Klawer l", staves: 2, notes: 7253, bars: 493, along: [0, 0, 215, 68] },
  { name: "Klawer [I", staves: 2, notes: 2439, bars: 241, along: [0, 215, 0, 0] },
  { name: "11", staves: 2, notes: 231, bars: 24, along: [0, 19, 0, 0] }]).mine, [1]);
check("one piano split by the reader on other lines: all its bits", suggestParts([
  { name: "Piano", staves: 2, notes: 900, bars: 40, along: [0, 0] },
  { name: "Pianc", staves: 2, notes: 300, bars: 12, along: [0, 0] }]).mine, [0, 1]);
check("a line whose brace was missed: its two staves are the pianist's too, the singer isn't", suggestParts([
  { name: "Voice", staves: 1, notes: 60, bars: 9, along: [0, 9, 0, 0] },
  { name: "Piano", staves: 2, notes: 900, bars: 40, along: [9, 0, 0, 0] },
  { name: "Voice", staves: 1, notes: 40, bars: 4, along: [0, 0, 0, 4] },
  { name: "Voice", staves: 1, notes: 8, bars: 4, along: [0, 0, 4, 0] }]), { mine: [1, 2, 3], fragments: [], split: [2, 3] });
check("a singer's bars without the piano are not the pianist's", suggestParts([
  { name: "Voice", staves: 1, notes: 120, bars: 30, along: [0, 28, 0] }, { name: "Piano", staves: 2, notes: 900, bars: 40, along: [28, 0, 0] },
  { name: "Voice", staves: 1, notes: 40, bars: 8, along: [0, 0, 0] }]).mine, [1]);
check("two pianos of similar size side by side: both", suggestParts([
  { name: "Piano A", staves: 2, notes: 900, bars: 40, along: [0, 40] },
  { name: "Piano B", staves: 2, notes: 800, bars: 40, along: [40, 0] }]).mine, [0, 1]);
{
  const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>A</part-name></score-part><score-part id="P2"><part-name>B</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note></measure></part>
<part id="P2"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>E</step><octave>3</octave></pitch><duration>4</duration></note></measure><measure number="2"><note><rest/><duration>4</duration></note></measure></part></score-partwise>`;
  const s = readScore(new TextEncoder().encode(xml));
  check("parts know the bars they play in, and with whom", s.parts.map((p) => [p.bars, p.along]), [[2, [0, 1]], [1, [1, 0]]]);
}
check("no clear piano: keep everything", suggestParts([{ name: "Flute", staves: 1, notes: 300 }, { name: "Piano", staves: 2, notes: 100 }]).mine, null);
{
  const one = { measures: [1, 2, 3, 4].map((n) => ({ number: String(n), page: n < 3 ? 1 : 2, notes: [] })), pages: 2 };
  check("music starting on page 5, bar numbers", withPageStarts(one, [3], 5).measures.map((m) => m.page), [5, 5, 6, 6]);
  check("music starting on page 5, its own pages", shiftPages(one, 5).measures.map((m) => m.page), [5, 5, 6, 6]);
  check("... and the last page", [withPageStarts(one, [3], 5).pages, shiftPages(one, 5).pages], [6, 6]);
}
// Bars read too long squeezed back to the meter (1.2.1)
{
  const ts = (b, t) => `<attributes><time><beats>${b}</beats><beat-type>${t}</beat-type></time></attributes>`;
  const dbl = `<barline location="right"><bar-style>light-light</bar-style></barline>`;
  check("time signatures read (3+2/8 adds up)", readScore(xml([{}, { marks: ts("3+2", 8), notes: "C4" }, {}])).measures.map((m) => m.time), [4, 2.5, 0]);
  const long = "C4 D4 E4 F4 G4 A4"; // six quarters where four fit (a missed triplet mark)
  // 4/4, a few bars read too long: squeezed to 4, notes kept in proportion
  const a = readScore(xml([{}, { notes: long }, {}, {}, {}, {}, {}, {}, {}, {}]));
  const fa = fitMeters(a);
  check("4/4 with a bar too long: squeezed to 4", [fa.fitted, fa.score.measures[1].quarters, fa.score.measures[1].notes.map((n) => Math.round(n.start * 300) / 300)], [1, 4, [0, 0.6667, 1.3333, 2, 2.6667, 3.3333].map((x) => Math.round(x * 300) / 300)]);
  check("... the others left alone, and fitting again changes nothing", [fa.score.measures[0] === a.measures[0], fitMeters(fa.score).fitted], [true, 0]);
  // the same bar with the printed places given: two notes above each other sound together, the rest by their places
  const at = [100, 104, 200, 300, 400, 450];
  const e = readScore(xml([{}, { notes: long }, {}, {}, {}, {}, {}, {}, {}, {}]).replace(/<measure number="2">.*?<\/measure>/, (m) => { let i = 0; return m.replace('number="2"', 'number="2" width="500"').replace(/<note>/g, () => `<note default-x="${at[i++]}">`); }));
  check("... with the printed places: above each other together, the others by their place", fitMeters(e).score.measures[1].notes.map((n) => n.start), [0, 0, 1, 2, 3, 3.5]);
  check("... a note without a place: in proportion, as before", fitMeters({ ...e, measures: e.measures.map((m) => ({ ...m, notes: m.notes.map((n, j) => (j === 3 ? { ...n, x: undefined } : n)) })) }).score.measures[1].notes[1].start.toFixed(3), "0.667");
  const bar = (over, i = 1) => ({ ...e, measures: e.measures.map((m, j) => (j === i ? { ...m, ...over(m) } : m)) }), start = (sc, i = 1) => fitMeters(sc).score.measures[i].notes.map((n) => +n.start.toFixed(2));
  // after a rest (three quarters read) the first note stays after it, the others by their places up to the bar's end
  check("... a bar that starts with a rest keeps it", start(bar((m) => ({ notes: m.notes.slice(2).map((n) => ({ ...n, start: n.start + 1 })), quarters: 8 }))), [1.5, 2.33, 3.17, 3.58]);
  check("... a note held over the bar's end keeps its length", fitMeters(bar((m) => ({ notes: m.notes.map((n, j) => (j === 5 ? { ...n, length: 7 } : n)) }))).score.measures[1].notes.map((n) => +n.length.toFixed(2)), [0.67, 0.67, 0.67, 0.67, 0.67, 4.67].map((x, j) => (j === 5 ? x : Math.min(x, 4 - [0, 0, 1, 2, 3, 3.5][j]))));
  // printed twice, spaced a little differently: still the same bar, for the ear's copies and for what was learned
  const twice = { ...e, measures: e.measures.map((m, j) => (j === 4 ? { ...e.measures[1], width: 520, notes: e.measures[1].notes.map((n) => ({ ...n, x: n.x * 1.03, measure: 4 })) } : m)) };
  check("... a misread bar printed twice is the same bar twice", sameBars(fitMeters(twice).score)[4], 1);
  // a note read in the bar's first half and printed in its second: a missed clef is learned for the half it was read in (applyClefs works on the bars as read)
  const late = fitMeters(bar((m) => ({ notes: m.notes.map((n, j) => ({ ...n, x: [100, 104, 350, 400, 420, 450][j] })) }))).score;
  check("... learned clefs: the half as read", [late.measures[1].notes[2].start, ...[...clefUnits(late).values()].filter((u) => u.measure === 1).map((u) => u.n)], [2.5, 3, 3]);
  // a bar the reader cut in two, joined again (barnumbers.js): the second piece stands after the first
  const cut = { ...e, measures: [e.measures[0], { ...e.measures[1], notes: e.measures[1].notes.slice(0, 4), quarters: 4, width: 350 }, { ...e.measures[1], notes: e.measures[1].notes.slice(4).map((n, j) => ({ ...n, start: j, x: 50 + 50 * j })), quarters: 2, width: 150 }, ...e.measures.slice(2)] };
  const joined = repairBars(cut, { 1: e.measures.length });
  check("... a bar cut in two, joined: one after the other", [joined.changed, start(joined.score)], [1, [0, 0, 1, 2, 3, 3.5]]);
  // a grace note sounds with the note after it, which keeps the downbeat
  check("... a grace note before the first note", start(bar((m) => ({ notes: [{ midi: 50, start: 0, length: 0.1, measure: 1, part: 0, staff: 1, x: 20, grace: true }, ...m.notes] }))), [0, 0, 0, 1, 2, 3, 3.5]);
  // many bars read short (3 quarters) in 4/4 don't make it 3/4: the printed meter holds while its bars are common
  const b = readScore(xml([{}, { notes: "C4 C4 C4" }, { notes: "C4 C4 C4" }, { notes: "C4 C4 C4" }, {}, { notes: long }, {}, {}]));
  check("4/4 with short bars stays 4/4", [fitMeters(b).meter[0], fitMeters(b).fitted], [4, 1]);
  // a missed change back to 4/4 after a double bar: the stretch read as "6/4" has hardly any 6-quarter bars
  const c = readScore(xml([{ marks: ts(6, 4), notes: long }, { notes: long }, { notes: long, end: dbl }, {}, {}, {}, { notes: long }, {}, { notes: "C4 C4 C4 C4 C4" }, {}]));
  const fc = fitMeters(c);
  check("a missed 4/4 after a 6/4 passage: 6 then 4", [fc.meter, fc.fitted], [[6, 6, 6, 4, 4, 4, 4, 4, 4, 4], 2]);
  // a cadenza written as one long bar is left as it is
  const d = readScore(xml([{}, {}, { notes: "C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5" }, {}]));
  check("a cadenza bar (12 quarters in 4/4) left alone", fitMeters(d).fitted, 0);
  // ... with the widths given: left alone when it is wide, squeezed when it is no wider than the bars around it
  const wide = (w) => fitMeters({ ...d, measures: d.measures.map((m, i) => ({ ...m, width: i === 2 ? w : 300 })) }).fitted;
  check("... with its width: only a wide one", [wide(700), wide(330)], [0, 1]);
  // (typed page starts put it among other bars: judged by the file's own page, or it would be long in one place and short in another)
  const moved = withPageStarts({ ...d, measures: d.measures.map((m, i) => ({ ...m, page: 1, width: i === 2 ? 700 : i > 2 ? 900 : 300 })) }, [3]);
  check("... with typed page starts: still left alone", fitMeters(moved).fitted, 0);
}
// Tempo words where no metronome mark was read (off in the app until it measures better; score.js wordTempos)
{
  const ts = (b, t) => `<attributes><time><beats>${b}</beats><beat-type>${t}</beat-type></time></attributes>`;
  const w = (t) => dir(`<words>${t}</words>`);
  const r = (t) => { const x = tempoWord(t); return x.bpm ? Math.round(x.bpm) : x; };
  check("tempo words: Allegro, Andante, Grave", [r("Allegro"), r("Andante"), r("Grave")], [132, 76, 35]);
  check("... molto, non troppo, OCR-garbled letters", [r("Allegro molto"), r("Allegro ma non troppo"), r("Allegromoltoeconbrio"), r("FAndante espressxvo")], [152, 122, 152, 76]);
  check("... Tempo I, a tempo, più mosso, attacca", [tempoWord("Tempo I").first, tempoWord("a tempo").back, tempoWord("Più mosso").mul, tempoWord("Attacca subito l'Allegro")], [true, true, 1.15, {}]);
  check("... not violento, lentamente or allargando", [tempoWord("violento").bpm, tempoWord("allargando").bpm, tempoWord("lentamente").bpm], [undefined, undefined, undefined]);
  // Grave (in 4/4: quarters) then Allegro in 2/2 (halves) then Tempo I
  const s = readScore(xml([{ marks: w("Grave") }, {}, { marks: ts(2, 2) + w("Allegro di molto") }, {}, { marks: ts(4, 4) + w("Tempo I") }, {}]));
  const wt = wordTempos(s, 90).map((x) => Math.round(x));
  check("Grave, Allegro in 2/2 (a half note a beat), Tempo I back to the Grave", wt, [35, 0, 304, 0, 35, 0]);
  check("... timeline: off by default", Math.round(timeline(s, playOrder(s), 90, 1).tempoAt(2)), 90);
  check("... timeline with tempo words", [0, 2, 4].map((k) => Math.round(timeline(s, playOrder(s), 90, 1, true).tempoAt(k))), [35, 304, 35]);
  // a metronome mark wins over the words beside it, and is the tempo Tempo I goes back to
  const m = readScore(xml([{ marks: w("Allegro") + sound('tempo="120"') }, {}, { marks: w("Adagio") }, { marks: w("Tempo I") }]));
  check("a metronome mark wins over its words, and Tempo I goes back to it", wordTempos(m, 90).map((x) => Math.round(x)), [120, 0, 60, 120]);
  // a printed 6/4 the reader kept after the music went back to 4/4: the beat stays a quarter
  const stale = readScore(xml([{ marks: ts(6, 4), notes: "C4 C4 C4 C4 C4 C4" }, { marks: w("Andante"), notes: "C4 C4 C4 C4" }, {}, {}, {}]));
  check("a stale 6/4 (bars of 4 quarters around): Andante's beat is a quarter", Math.round(wordTempos(stale, 90)[1]), 76);
}
// Pages: Audiveris numbers each page by its sheet in the PDF (a sheet it couldn't read leaves a gap); other files count new-page
{
  const pr = (attrs) => `<print ${attrs}/>`;
  const aud = (x) => x.replace("<score-partwise version=\"3.1\">", "<score-partwise version=\"3.1\"><identification><encoding><software>Audiveris 5.9.0</software></encoding></identification>");
  const ms = [{ marks: pr('page-number="1"') }, { marks: pr('new-system="yes"') }, { marks: pr('new-page="yes" page-number="3"') }, { marks: pr('new-system="yes"') }, { marks: pr('new-page="yes" page-number="4"') }];
  const pages = (sc) => sc.measures.map((m) => [m.page, m.system]);
  check("Audiveris page numbers: sheet 2 missing leaves page 2 empty", pages(readScore(aud(xml(ms)))), [[1, 1], [1, 2], [3, 1], [3, 2], [4, 1]]);
  check("... other software: pages counted", pages(readScore(xml(ms))), [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1]]);
  const first = [{ marks: pr('page-number="2"') }, { marks: pr('new-page="yes" page-number="3"') }];
  check("... sheet 1 missing: the music starts on page 2", pages(readScore(aud(xml(first)))), [[2, 1], [3, 1]]);
  const same = [{ marks: pr('page-number="1"') }, { marks: pr('new-page="yes" page-number="1"') }];
  check("... two Audiveris pages on one sheet stay on that page", pages(readScore(aud(xml(same)))), [[1, 1], [1, 2]]);
  check("... music starts on page 3: a file starting on page 2 moves by one", pages(shiftPages(readScore(aud(xml(first))), 3)), [[3, 1], [4, 1]]);
  check("... music starts on page 3: a plain file moves by two", pages(shiftPages(readScore(xml([{}, { marks: pr('new-page="yes"') }])), 3)), [[3, 1], [4, 1]]);
}
// Key signatures the reader missed on one line are put right from the lines around it (engine/keys.js); every bar here is a line of its own
{
  const aud = (x) => x.replace("<score-partwise version=\"3.1\">", "<score-partwise version=\"3.1\"><identification><encoding><software>Audiveris 5.9.0</software></encoding></identification>");
  const key = (k, staff) => `<attributes>${staff ? "<staves>2</staves>" : ""}<key${staff ? ` number="${staff}"` : ""}><fifths>${k}</fifths></key></attributes>`, line = `<print new-system="yes"/>`;
  const note = (step, alter, extra = "") => `<note><pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>4</octave></pitch><duration>1</duration><voice>1</voice>${extra}</note>`;
  const score = (list) => readScore(aud(xml(list.map(([marks, raw]) => ({ marks, raw })))).replace(/<note><pitch><step>C<\/step><octave>4<\/octave><\/pitch><duration>1<\/duration><\/note>/g, "")).measures.map((m) => m.notes); // (without xml's own notes)
  const midis = (notes) => notes.map((n) => n.midi).join(" "), bars = (list) => score(list.map(([marks, raw], i) => [(i ? line : "") + marks, raw])).map(midis);
  const sharp = note("F", 1), read0 = note("F") + note("G"), natural = `<accidental>natural</accidental>`;
  check("a line read without its two sharps: F is F sharp there too", bars([[key(2), sharp], [key(0), read0], [key(2), sharp]]), ["66", "66 67", "66"]);
  check("... a note with an accidental of its own stays, and so do the ones after it in the bar", bars([[key(2), sharp], [key(0), note("F", 0, natural) + note("F")], [key(2), sharp]])[1], "65 65");
  check("... a key that really changes stays", bars([[key(2), sharp], [key(0), read0], [key(0), read0]]), ["66", "65 67", "65 67"]);
  check("... a line really in another key for once stays", bars([[key(2), sharp], [key(-3), note("B", -1)], [key(2), sharp]])[1], "70");
  check("... staves that disagree: the one with the key of the line before is right", bars([[key(3), sharp], [key(0, 1) + key(3, 2), read0], [key(0), read0]])[1], "66 68");
  check("... staves that disagree where the key changes: part of the new key was read", bars([[key(-5), note("G", -1)], [key(2, 1) + key(-5, 2), note("D")], [key(4), sharp]])[1], "63");
  // (found by the review, 2026-12-23)
  const page = `<print new-page="yes"/>`, low = (x) => x.replace(/<\/note>/g, "<staff>2</staff></note>"), two = key(3, 1) + key(3, 2);
  check("... a hand whose key was missed at the top of a page doesn't keep the page before's", midis(score([[key(2, 1) + key(2, 2), sharp], [page + key(2, 1), sharp + low(note("F"))], [line + key(2, 1) + key(2, 2), sharp]])[1]), "66 66");
  check("... a change to fewer sharps that only one hand shows", bars([[two, sharp], [key(1, 1), note("C") + sharp], [key(1, 1) + key(1, 2), sharp]])[1], "60 66");
  check("... a change on the last line that only one hand shows", bars([[key(2, 1) + key(2, 2), sharp], [key(-3, 1), note("B", -1) + note("F")]])[1], "70 65");
  const tie = (type) => `<tie type="${type}"/>`;
  const long = (a, b, k = 2) => score([[key(k), sharp], [line + key(0), a], ["", b], [line + key(k), sharp]]).slice(1, 3).map(midis);
  check("... tied over the bar line: a natural of its own stays, tied on", long(note("F", 0, natural + tie("start")), note("F", 0, tie("stop"))), ["65", ""]);
  check("... tied over the bar line: both notes changed", long(note("F", 0, tie("start")), note("F", 0, tie("stop"))), ["66", ""]);
  const back = (n) => `<backup><duration>${n}</duration></backup>`, on = (n) => `<forward><duration>${n}</duration></forward>`;
  check("... an accidental in the other voice counts from its beat on", long(back(4) + on(2) + note("F") + back(3) + note("F", 0, natural), note("G"))[0], "65 65");
  const minor = note("G", 1, `<accidental>sharp</accidental>`) + note("A") + note("C");
  check("... A minor between lines of A major, with G sharps of its own", long(minor, note("A") + minor, 3), ["68 69 60", "69 68 69 60"]);
  const duo = (list) => `<part id="P1">${list.map(([a, b]) => `<measure>${a}${b}</measure>`).join("")}</part>`, rest = `<note><rest/><duration>1</duration></note>`;
  const clarinet = duo([[key(2), sharp], [line, rest], [line, note("C", 1)], [line, sharp]]), piano = duo([[key(0), note("G")], [line, note("G")], [line, note("G")], [line, note("G")]]).replace("P1", "P2");
  check("... a clarinet in another key than the piano", midis(readScore(aud(`<score-partwise version="3.1"><part-list><score-part id="P1"/><score-part id="P2"/></part-list>${clarinet}${piano}</score-partwise>`)).measures[2].notes), "61 67");
  check("... other software's files are left alone", readScore(xml([{ marks: key(2) }, { marks: line + key(0), notes: "F4" }, { marks: line + key(2) }])).measures[1].notes[0].midi, 65);
}

// Damaged files (random damage, 2026-12-24): read or refused in plain words, never an endless loop, never the iPad's whole memory
{
  const enc = (t) => new TextEncoder().encode(t), said = (f) => { try { f(); return "read"; } catch (e) { return e.message; } };
  const one = (notes) => enc(`<score-partwise><part-list><score-part id="P1"/></part-list><part id="P1"><measure number="1">${notes}</measure></part></score-partwise>`);
  const note = (step, dur = 1) => `<note><pitch>${step}<octave>4</octave></pitch><duration>${dur}</duration></note>`;
  for (const cut of ["<!-- no end", "<![CDATA[ no end", "<?no end", "&#x110000;"]) check(`damaged: "${cut}" doesn't loop forever`, typeof said(() => readScore(enc(`<score-partwise><part id="P1"><measure>${cut}`))), "string");
  check("damaged: a note without its letter is left out, the others stay", readScore(one(note("") + note("<step>A</step>"))).measures[0].notes.map((n) => n.midi), [69]);
  check("damaged: music without bars", said(() => readScore(enc(`<score-partwise><part id="P1"></part></score-partwise>`))), "This MusicXML file has no music in it.");
  check("damaged: a note of ten million beats", /two hours/.test(said(() => scoreSection(readScore(one(note("<step>A</step>", 1e7)))))), true);
}
process.exit(fails ? 1 : 0);

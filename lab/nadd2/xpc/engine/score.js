// Reads sheet music from MusicXML (what Audiveris exports, as .mxl or .musicxml/.xml) and works out
// the order the measures are played in (repeats, first and second endings, D.C., D.S., coda, Fine).
//
// readScore(bytes or text) -> {
//   measures: [{ number, page, system, width, quarters, notes: [{ midi, start, length }] (in quarter notes),
//                tempo, repeat/ending/jump marks }],
//   pages, stavesPerSystem, title }
// playOrder(score) -> the indices of the measures in the order they're played

import { parseXml, child, children, textOf } from "./xml.js";
import { unzipSync, strFromU8 } from "../vendor/fflate/fflate.js";

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function xmlText(input) {
  if (typeof input === "string") return input;
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    // .mxl: a zip; META-INF/container.xml says which file holds the score
    const files = unzipSync(bytes);
    let path = null;
    if (files["META-INF/container.xml"]) {
      const rf = /full-path\s*=\s*"([^"]+)"/.exec(strFromU8(files["META-INF/container.xml"]));
      if (rf) path = rf[1];
    }
    if (!path || !files[path]) path = Object.keys(files).find((f) => !f.startsWith("META-INF") && /\.(xml|musicxml)$/i.test(f));
    if (!path) throw new Error("This .mxl file has no music inside.");
    return strFromU8(files[path]);
  }
  return strFromU8(bytes);
}

const words = (el) => children(el, "direction-type").flatMap((dt) => children(dt, "words").map((w) => w.text.trim())).join(" ");

export function readScore(input) {
  const root = parseXml(xmlText(input));
  if (root.name === "score-timewise") throw new Error("This MusicXML layout (timewise) isn't supported yet.");
  if (root.name !== "score-partwise") throw new Error("This doesn't look like a MusicXML file.");
  const parts = children(root, "part");
  const partNames = {};
  for (const sp of children(child(root, "part-list"), "score-part")) partNames[sp.attrs.id] = textOf(sp, "part-name") || "";
  const partInfo = [];
  if (!parts.length) throw new Error("This MusicXML file has no music in it.");
  const title = textOf(child(root, "work"), "work-title") || textOf(root, "movement-title") || "";
  // Audiveris (ours, patched) numbers each page by its sheet in the PDF: a sheet it couldn't read leaves a gap
  // instead of shifting the pages after it. Other programs' page numbers may be printed ones, so only Audiveris's.
  const software = textOf(child(child(root, "identification"), "encoding"), "software") || "";
  const sheetNumbers = /audiveris/i.test(software);

  const count = Math.max(...parts.map((p) => children(p, "measure").length));
  const measures = Array.from({ length: count }, () => ({
    number: "", page: 1, system: 1, width: 0, quarters: 0, notes: [], tempo: 0, time: 0,
    forward: false, backward: false, times: 2, ending: null, segno: false, coda: false,
    dacapo: false, dalsegno: false, tocoda: false, fine: false, alFine: false, finalBar: false, doubleBar: false,
  }));
  let stavesPerSystem = 0;

  parts.forEach((part, pi) => {
    let divisions = 1, staves = 1;
    let page = 1, system = 1;
    const open = new Map(); // tied notes still sounding: key -> note
    children(part, "measure").forEach((mx, mi) => {
      const m = measures[mi];
      if (pi === 0) {
        m.number = mx.attrs.number || String(mi + 1);
      }
      m.width = Math.max(m.width, parseFloat(mx.attrs.width) || 0); // (often given with one part only)
      let cursor = 0, longest = 0, lastStart = 0, lastX = 0;
      for (const el of mx.children) {
        switch (el.name) {
          case "print":
            if (pi === 0) {
              const sheet = sheetNumbers ? parseInt(el.attrs["page-number"], 10) : NaN;
              if (sheet > 0 && (mi === 0 || el.attrs["new-page"] === "yes")) { if (sheet !== page) { page = sheet; system = 1; } else if (mi > 0) system++; }
              else if (el.attrs["new-page"] === "yes" && mi > 0) { page++; system = 1; }
              else if (el.attrs["new-system"] === "yes" && mi > 0) system++;
            }
            break;
          case "attributes": {
            const d = parseFloat(textOf(el, "divisions"));
            if (d > 0) divisions = d;
            const s = parseInt(textOf(el, "staves"), 10);
            if (s > 0) staves = s;
            // a time signature: quarter notes a bar (beats like "3+2" added up)
            const tm = child(el, "time");
            if (tm && !m.time) {
              const beats = (textOf(tm, "beats") || "").split("+").reduce((a, b) => a + (parseFloat(b) || 0), 0);
              const type = parseFloat(textOf(tm, "beat-type"));
              if (beats > 0 && type > 0) { m.time = (4 * beats) / type; m.beats = beats; m.beatType = type; }
            }
            break;
          }
          case "backup":
            cursor -= parseFloat(textOf(el, "duration")) || 0;
            break;
          case "forward":
            cursor += parseFloat(textOf(el, "duration")) || 0;
            longest = Math.max(longest, cursor);
            break;
          case "note": {
            const dur = parseFloat(textOf(el, "duration")) || 0;
            const isChord = !!child(el, "chord"), isGrace = !!child(el, "grace");
            const start = isChord ? lastStart : cursor;
            if (!isChord) { lastStart = cursor; lastX = parseFloat(el.attrs["default-x"]); }
            if (!isChord && !isGrace && lastX > 0 && dur > 0) (m.printed || (m.printed = [])).push({ x: lastX, length: dur / divisions, part: pi }); // notes and rests, as printed
            const pitch = child(el, "pitch");
            if (pitch && !child(el, "rest")) {
              const midi = 12 * (parseInt(textOf(pitch, "octave"), 10) + 1) + STEPS[textOf(pitch, "step")] + (parseFloat(textOf(pitch, "alter")) || 0);
              const ties = children(el, "tie").map((t) => t.attrs.type);
              const key = `${midi}|${textOf(el, "staff") || 1}|${textOf(el, "voice") || 1}`;
              const length = isGrace ? 0.1 : dur / divisions;
              if (ties.includes("stop") && open.has(key)) {
                open.get(key).length += length; // a tied note keeps sounding: no new attack
                if (!ties.includes("start")) open.delete(key);
              } else {
                const note = { midi: Math.round(midi), start: start / divisions, length, measure: mi, part: pi, staff: parseInt(textOf(el, "staff"), 10) || 1 };
                if (lastX > 0) note.x = lastX; // where it is printed in the bar (its chord's place)
                m.notes.push(note);
                if (ties.includes("start")) open.set(key, note);
              }
            }
            if (!isChord && !isGrace) cursor += dur;
            longest = Math.max(longest, cursor);
            break;
          }
          case "direction": {
            const sound = child(el, "sound");
            markSound(m, sound);
            if (children(el, "direction-type").some((dt) => child(dt, "segno"))) m.segno = true;
            if (children(el, "direction-type").some((dt) => child(dt, "coda"))) m.coda = true;
            const w = words(el);
            if (w) (m.words || (m.words = [])).push(w); // kept for tempo words (wordTempos)
            markWords(m, w);
            break;
          }
          case "sound":
            markSound(m, el);
            break;
          case "barline": {
            const style = textOf(el, "bar-style");
            if (style === "light-heavy" || style === "light-light") m.finalBar = true;
            // a double bar ends a section: at the right of this measure, or at the left of the next one
            if (/^(light-light|light-heavy|heavy-light|heavy-heavy)$/.test(style)) {
              if (el.attrs.location === "left" && mi > 0) measures[mi - 1].doubleBar = true;
              else m.doubleBar = true;
            }
            const rep = child(el, "repeat");
            if (rep && rep.attrs.direction === "forward") m.forward = true;
            if (rep && rep.attrs.direction === "backward") {
              m.backward = true;
              if (rep.attrs.times) m.times = parseInt(rep.attrs.times, 10) || 2;
            }
            const end = child(el, "ending");
            if (end) {
              const numbers = (end.attrs.number || "1").split(/[,\s]+/).map(Number).filter((x) => x > 0);
              if (end.attrs.type === "start") m.ending = { ...(m.ending || {}), numbers, start: true };
              else m.ending = { ...(m.ending || { numbers }), stop: true };
            }
            if (child(el, "segno")) m.segno = true;
            if (child(el, "coda")) m.coda = true;
            break;
          }
        }
      }
      m.quarters = Math.max(m.quarters, longest / divisions);
      if (pi === 0) { m.page = page; m.system = system; }
    });
    stavesPerSystem += staves;
    const notes = measures.reduce((n, m) => n + m.notes.filter((x) => x.part === pi).length, 0);
    partInfo.push({ id: part.attrs.id || `P${pi + 1}`, name: partNames[part.attrs.id] || "", staves, notes });
  });
  // bars: measures where a part has notes; along[j]: measures where it plays together with part j (a second piano
  // playing beside the first, versus bits of one piano that a reader split off on other lines; see suggestParts)
  for (const p of partInfo) { p.bars = 0; p.along = new Array(partInfo.length).fill(0); }
  for (const m of measures) {
    const has = [...new Set(m.notes.map((n) => n.part))];
    for (const i of has) { partInfo[i].bars++; for (const j of has) if (j !== i) partInfo[i].along[j]++; }
  }
  return { title, measures, parts: partInfo, pages: measures.length ? measures[measures.length - 1].page : 0, stavesPerSystem };
}

function markSound(m, s) {
  if (!s) return;
  const a = s.attrs;
  if (a.tempo) m.tempo = parseFloat(a.tempo) || m.tempo;
  if (a.dacapo === "yes") m.dacapo = true;
  if (a.dalsegno) m.dalsegno = true;
  if (a.tocoda) m.tocoda = true;
  if (a.fine) m.fine = true;
  if (a.segno) m.segno = true;
  if (a.coda) m.coda = true;
}

// Jump instructions that are only written as text
function markWords(m, w) {
  if (!w) return;
  const t = w.toLowerCase().replace(/\s+/g, " ");
  if (/\bd\.? ?c\.?\b|da capo/.test(t)) m.dacapo = true;
  if (/\bd\.? ?s\.?\b|dal segno/.test(t)) m.dalsegno = true;
  // "D.S. al Coda" with the D lost to the reader (Count on Me's "' .S. lCod")
  else if (/(^|[^a-z])\.? ?s\. ?a?l ?cod/.test(t)) m.dalsegno = true;
  if (/to coda|al coda/.test(t) && !/\bd\.? ?[cs]\.?\b|da capo|dal segno/.test(t)) m.tocoda = true;
  if (/^fine\b/.test(t.trim())) m.fine = true;
  // "D.C. al Fine" (text reading sometimes garbles it, e.g. "Da Capo a ine")
  if ((m.dacapo || m.dalsegno) && /fine|\bine\b|al f/.test(t)) m.alFine = true;
}

// The order the measures are played in
export function playOrder(score) {
  const M = score.measures, n = M.length;
  // which ending (if any) each measure belongs to, and the highest number in its group of endings
  const endingOf = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (!M[i].ending || !M[i].ending.start) continue;
    let j = i;
    while (j < n && !(M[j].ending && M[j].ending.stop && j >= i)) j++;
    for (let k = i; k <= Math.min(j, n - 1); k++) endingOf[k] = M[i].ending.numbers;
  }
  // Written endings always send the player back: a first ending ends with a repeat sign (or a D.C./D.S.) and the next
  // ending starts in the very next bar with a higher number. Brackets a reader took for endings where there are none
  // (an 8va line, a tuplet bracket, a slur) don't make that pattern and would make whole passages be skipped, so they
  // are ignored (1.2.3.1: groups without any repeat sign; 1.2.5.2: also brackets that only touch a real repeat sign,
  // e.g. a stray "1." bracket over the bar of a :| with more brackets around it). A first ending printed (or read)
  // without a second bracket still counts when no other bracket touches it.
  {
    const spans = [];
    for (let i = 0; i < n; i++) {
      if (!endingOf[i] || (i > 0 && endingOf[i - 1] === endingOf[i])) continue;
      let j = i;
      while (j + 1 < n && endingOf[j + 1] === endingOf[i]) j++;
      spans.push({ a: i, b: j, nums: endingOf[i] });
    }
    const back = (k) => M[k].backward || M[k].dacapo || M[k].dalsegno;
    const top = (nums) => (nums.length ? Math.max(...nums) : 0);
    const keep = new Set();
    for (let s = 0; s < spans.length; s++) {
      if (!back(spans[s].b)) continue;
      const chain = [spans[s]];
      let prev = spans[s];
      for (let t = s + 1; t < spans.length && spans[t].a === prev.b + 1; t++) {
        // a bracket right after an ending with its repeat sign is the next ending, also when its "2." was read as the
        // same number again ("1." :| "1."); only when the first bracket is closed at its repeat sign (stray ones aren't)
        const next = top(spans[t].nums) === top(prev.nums) && M[prev.b].backward && M[prev.b].ending?.stop ? { ...spans[t], nums: [top(prev.nums) + 1], read: spans[t] } : spans[t];
        if (top(next.nums) <= top(prev.nums)) break;
        chain.push(next);
        prev = next;
        if (!back(spans[t].b)) break;
      }
      if (chain.length > 1) for (const c of chain) {
        keep.add(c.read || c);
        if (c.read) for (let k = c.a; k <= c.b; k++) endingOf[k] = c.nums;
      }
      else if (!(spans[s].b + 1 < n && endingOf[spans[s].b + 1]) && !(spans[s].a > 0 && endingOf[spans[s].a - 1])) keep.add(spans[s]);
    }
    for (const sp of spans) if (!keep.has(sp)) for (let k = sp.a; k <= sp.b; k++) endingOf[k] = null;
  }
  const lastEnding = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (!endingOf[i]) continue;
    // the group: consecutive ending spans
    let a = i;
    while (a > 0 && endingOf[a - 1]) a--;
    let b = i;
    while (b < n - 1 && endingOf[b + 1]) b++;
    let max = 0;
    for (let k = a; k <= b; k++) max = Math.max(max, ...endingOf[k]);
    lastEnding[i] = max;
  }
  let segnoAt = M.findIndex((m) => m.segno && !m.dalsegno);
  if (segnoAt < 0) {
    // the segno wasn't read: it nearly always stands at the start of the repeated part (7 of the 8 OpenScore songs with
    // a D.S. and one start-repeat sign), so with exactly one start-repeat sign before the D.S. it is taken to be there
    const ds = M.findIndex((m) => m.dalsegno), starts = [];
    for (let k = 0; k < ds; k++) if (M[k].forward) starts.push(k);
    if (starts.length === 1) segnoAt = starts[0];
  }
  // the coda sign is usually written twice (at "To Coda" and where the coda starts): jump to the last one
  let codaAt = -1;
  for (let k = n - 1; k >= 0; k--) if (M[k].coda) { codaAt = k; break; }

  // "al Fine" without a Fine that was read: Fine almost always sits at a repeat sign or double bar
  const anyFine = M.some((m) => m.fine);
  let stopAfterJumpAt = -1;

  const order = [];
  let i = 0, pass = 1, repeatStart = 0, jumped = false, jumpedFrom = -1, guard = 0;
  let backFromRepeat = false;
  while (i < n && guard++ < 20 * n + 100) {
    const m = M[i];
    if (m.forward && !backFromRepeat) { repeatStart = i; pass = 1; }
    backFromRepeat = false;
    if (endingOf[i]) {
      const want = jumped ? lastEnding[i] : pass;
      if (!endingOf[i].includes(want)) { i++; continue; }
    }
    order.push(i);
    if (m.backward && !jumped && pass < m.times) {
      pass++;
      i = repeatStart;
      backFromRepeat = true;
      continue;
    }
    if (m.backward) { pass = 1; repeatStart = i + 1; }
    if (m.fine && jumped) break;
    if (jumped && i === stopAfterJumpAt) break;
    if (m.tocoda && jumped) {
      // the coda is the last coda sign after the D.S. / D.C.; a reader often misses that sign, and the coda then
      // starts right after the D.S. / D.C. bar (where it is written in nearly every score)
      const to = codaAt > jumpedFrom ? codaAt : jumpedFrom + 1;
      if (to > i && to < n) { i = to; continue; }
    }
    // a D.S. whose segno wasn't read (and has no place to stand, see segnoAt) isn't taken (not to the start: that would turn back to page 1 while the pianist
    // goes back to the segno; until 1.2.3.1 no reading had a segno at all, see audiveris-patches/13)
    if ((m.dacapo || (m.dalsegno && segnoAt >= 0)) && !jumped) {
      jumped = true;
      jumpedFrom = i;
      const to = m.dacapo ? 0 : segnoAt;
      if (m.alFine && !anyFine) stopAfterJumpAt = M.findIndex((x, k) => k >= to && k < i && (x.backward || x.finalBar));
      i = to;
      pass = 1;
      continue;
    }
    i++;
  }
  return order;
}

// Seconds for each played measure at the written tempo (quarter notes per minute; 90 if none is written),
// and every note's start and end in seconds
export function timeline(score, order, defaultTempo = 90, scale = 1, tempoWords = false) {
  // scale: every tempo multiplied (the sheet music made at the pianist's own tempo, engine/tempo.js); tempoWords: the
  // tempo words (Allegro, Andante, Tempo I...) set the tempo where no metronome mark was read (wordTempos)
  const WT = tempoWords ? wordTempos(score, defaultTempo) : null;
  let tempo = defaultTempo;
  const starts = new Float64Array(order.length + 1);
  const notes = [];
  let t = 0;
  order.forEach((mi, k) => {
    const m = score.measures[mi];
    if (m.tempo > 0) tempo = m.tempo;
    else if (WT && WT[mi] > 0) tempo = WT[mi];
    const q = 60 / (tempo * scale);
    starts[k] = t;
    for (const note of m.notes) notes.push({ midi: note.midi, t0: t + note.start * q, t1: t + (note.start + note.length) * q, played: k });
    t += Math.max(m.quarters, 0.25) * q;
  });
  starts[order.length] = t;
  return { starts, notes, tempoAt: (k) => {
    let tp = defaultTempo;
    for (let j = 0; j <= k; j++) {
      const m = score.measures[order[j]];
      if (m.tempo > 0) tp = m.tempo;
      else if (WT && WT[order[j]] > 0) tp = WT[order[j]];
    }
    return tp * scale;
  } };
}

// Tempo words: Grave, Andante, Allegro molto, Tempo I, più mosso... as a tempo in quarter notes a minute, for readings
// without metronome marks (Audiveris rarely reads one). OCR-garbled words are matched on their letters only.
const TEMPO_WORDS = [["prestissimo", 200], ["presto", 176], ["vivacissimo", 168], ["vivace", 152], ["allegretto", 110],
  ["allegro", 132], ["moderato", 100], ["andantino", 84], ["andante", 76], ["adagietto", 70], ["adagio", 60],
  ["larghetto", 60], ["largo", 50], ["lento", 50], ["grave", 35], ["maestoso", 84]];
const TEMPO_REL = /(piu|poco|meno)(mosso|animato|allegro|vivo|presto|lento|adagio|largo|tranquillo|sostenuto)|doppiomovimento|stretto|animato/g;
// { bpm } a tempo in beats a minute, { first } back to the opening tempo (Tempo I), { back } back to the tempo before
// (a tempo), { mul } faster or slower than the tempo before (più mosso, meno mosso, doppio movimento)
export function tempoWord(text) {
  const t = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const L = t.replace(/[^a-z]/g, ""), A = t.replace(/[^a-z0-9]/g, "");
  const out = {};
  if (/attacca|segue/.test(L)) return out;
  if (/tempo(i|l|1|primo)(?!n)|comeprima|tempodelprincipio/.test(A)) out.first = true;
  else if (/(^|[^a-z])a ?tempo/.test(t) || /^atempo/.test(L)) out.back = true;
  for (const r of L.match(TEMPO_REL) || []) {
    if (r === "doppiomovimento") out.mul = 2;
    else if (/^(meno(mosso|allegro|vivo|presto)|piu(lento|adagio|largo|tranquillo|sostenuto))/.test(r)) out.mul = 0.87;
    else if (/^meno/.test(r)) out.mul = 1.15; // meno lento
    else out.mul = /poco/.test(L) ? 1.08 : 1.15;
  }
  const found = [];
  let rest = L.replace(TEMPO_REL, "");
  for (const [w, v] of TEMPO_WORDS) {
    const i = rest.indexOf(w);
    if (i < 0) continue;
    if (w === "lento" && /(vio|lentamente)/.test(rest.slice(Math.max(0, i - 3), i + 10))) continue; // violento, lentamente
    if (w === "largo" && rest.slice(Math.max(0, i - 3), i).endsWith("al")) continue; // allargando
    found.push(v);
    rest = rest.slice(0, i) + rest.slice(i + w.length);
  }
  if (found.length) {
    let v = Math.exp(found.reduce((a, b) => a + Math.log(b), 0) / found.length);
    if (/nontroppo|nontanto|nonmolto|poco/.test(L)) v = 100 + (v - 100) * 0.7;
    else if (/molto|assai/.test(L)) v = v >= 100 ? v * 1.15 : v * 0.85;
    if (/conmoto/.test(L)) v *= 1.1;
    out.bpm = v;
  }
  return out;
}
// quarter notes in a beat of a meter (2/2: a half; 6/8: a dotted quarter; 3/8: a dotted quarter when fast)
function beatQuarters(beats, type, bpm) {
  if (!beats || !type) return 1;
  const compound = beats % 3 === 0 && beats > 3;
  if (type === 2) return compound ? 3 : 2;
  if (type === 4) return compound ? 3 : 1;
  if (type === 8) return compound ? 1.5 : beats === 3 && bpm >= 100 ? 1.5 : 0.5;
  if (type === 16) return compound ? 0.75 : 0.25;
  return 1;
}
// The tempo (quarter notes a minute) per measure where tempo words or a metronome mark set one, else 0. A printed
// meter counts only while the bars around have its length (a reader can miss a change back); "Tempo I" goes back to
// the opening tempo (a word or mark in the first two bars, else defaultTempo), "a tempo" to the tempo before.
export function wordTempos(score, defaultTempo = 90) {
  const M = score.measures, out = new Array(M.length).fill(0);
  let beats = 4, type = 4, first = 0, firstAt = -1, base = defaultTempo, cur = defaultTempo;
  const len = (i) => {
    const q = [];
    for (let j = i; j < Math.min(M.length, i + 8); j++) if (M[j].notes.length) q.push(M[j].quarters);
    q.sort((a, b) => a - b);
    return q.length ? q[q.length >> 1] : 0;
  };
  M.forEach((m, i) => {
    if (m.beats) { beats = m.beats; type = m.beatType; }
    let q = 0;
    for (const w of m.words || []) {
      const r = tempoWord(w);
      if (r.bpm) { const l = len(i); q = r.bpm * (l && Math.abs(l - (4 * beats) / type) > 0.3 ? 1 : beatQuarters(beats, type, r.bpm)); }
      else if (r.first) q = first || defaultTempo;
      else if (r.back) q = base;
      if (r.mul) q = (q || cur) * r.mul;
      else if (q) { base = q; if (!first && i < 2) { first = q; firstAt = i; } }
    }
    if (m.tempo > 0) { // a metronome mark wins over the words beside it
      q = m.tempo;
      base = q;
      if (i < 2 && (!first || firstAt === i)) { first = q; firstAt = i; }
    }
    if (q) { out[i] = q; cur = q; }
  });
  return out;
}

// Only the notes of the parts the pianist plays (part indices; null or empty keeps every part)
// Bars read too long, squeezed back to the meter of their stretch of music (stretches cut at double bars and time
// signatures). A reader that misreads rhythm (a missed triplet mark, an extra voice) mostly makes a bar too long. The
// meter of a stretch is the time signature in force (the one printed at its start, else the previous stretch's meter)
// while at least rare of its bars have that length; otherwise the reader probably missed a time signature, and the
// meter is the shortest length held by at least half as many bars as the most common one. On the owner's Henle
// Schumann reading that gives 4, 6, 4, 2 as printed, also where the reader missed the change back to 4/4 (bar 185:
// the following 268 bars were read as "6/4"). Bars over most times the meter (a cadenza written as one bar) are left
// as they are. Following on the owner's memos: by sound 64.6 -> 67.0, with Basic Pitch's notes 70.1 -> 72.2 (all
// four memos better), with Transkun's 74.3 -> 73.8. Returns the score (the same object when nothing changes), how
// many bars were squeezed and the meter of each bar.
// When the notes of a bar are played whose lengths were misread, so they don't add up to the bar (Map: place in the bar → quarters).
// Two things tell it: from one place where something is printed to the next, the shortest note or rest still sounding passes (a length may be
// misread: a missed triplet sign, dot or flag), and time goes on about evenly with the print. The cheapest way through the bar that ends
// at the bar's end; without one, the print alone.
const STEPS_READ = [[1, 0], [2 / 3, 1], [1 / 2, 1.5], [3 / 2, 1.5], [2, 1.5], [1 / 3, 2], [3 / 4, 2], [4 / 3, 2]], UNIT = 48;
export const COL = { w: +(process.env.CW ?? 40), pen: +(process.env.CP ?? 0.3), solved: 0, all: 0, exact: 0 };
function printedTimes(m, quarters) {
  const ev = m.printed || [];
  const xs = [...new Set([...m.notes.map((n) => n.x), ...ev.filter((e) => e.length < quarters).map((e) => e.x)])].sort((a, b) => a - b);
  if (xs.length < 2 || xs.some((x) => !(x > 0)) || !(m.width > xs[xs.length - 1])) return null;
  const cols = [], col = new Map();
  for (const x of xs) { if (!cols.length || x - cols[cols.length - 1] > 9) cols.push(x); col.set(x, cols.length - 1); }
  const print = cols.map((x) => (quarters * (x - cols[0])) / (m.width - cols[0])), end = Math.round(quarters * UNIT), n = cols.length;
  const starts = cols.map(() => []);
  for (const e of ev) if (col.has(e.x)) starts[col.get(e.x)].push(e.length);
  COL.all++;
  // states: time (in 1/UNIT quarters) at each place → {cost, from, sounding: when what sounds there ends}
  let S = new Map([[0, { cost: 0, times: [0], ends: [] }]]);
  for (let i = 0; i < n && S.size; i++) {
    const next = new Map(), goal = i + 1 < n ? print[i + 1] : quarters;
    for (const [at, s] of S) {
      const ends = [...s.ends.filter((e) => e > at), ...starts[i].map((l) => at + l * UNIT)];
      const step = ends.length ? Math.min(...ends) - at : 0;
      if (!(step > 0)) continue;
      for (const [k, c] of STEPS_READ) {
        const to = Math.round(at + step * k);
        if (to <= at || to > end || (i + 1 === n && to !== end)) continue;
        const cost = s.cost + c * COL.pen + (COL.w * Math.abs(to / UNIT - goal)) / quarters, old = next.get(to);
        if (!old || cost < old.cost) next.set(to, { cost, times: [...s.times, to], ends: k === 1 ? ends : ends.map((e) => at + (e - at) * k) });
      }
    }
    S = next;
  }
  const best = S.get(end);
  if (best) COL.solved++;
  return new Map([...col].map(([x, c]) => [x, best ? best.times[c] / UNIT : print[c]]));
}

export function fitMeters(score, { rare = 0.15, most = 2.5 } = {}) {
  const ms = score.measures, meter = new Array(ms.length).fill(0);
  const cuts = [0];
  for (let i = 1; i < ms.length; i++) if (ms[i - 1].doubleBar || ms[i].time) cuts.push(i);
  cuts.push(ms.length);
  let prev = 0;
  for (let c = 0; c + 1 < cuts.length; c++) {
    const a = cuts[c], b = cuts[c + 1], count = new Map();
    for (let i = a; i < b; i++) {
      const q = Math.round(ms[i].quarters * 4) / 4;
      if (q > 0) count.set(q, (count.get(q) || 0) + 1);
    }
    const sig = ms[a].time || prev;
    let m = sig;
    if (!sig || (count.get(sig) || 0) < rare * (b - a)) {
      const top = Math.max(0, ...count.values());
      m = top >= 2 ? [...count.keys()].sort((x, y) => x - y).find((q) => count.get(q) >= top / 2) : sig;
    }
    meter.fill(m, a, b);
    if (m) prev = m;
  }
  let fitted = 0;
  const measures = ms.map((m, i) => {
    const t = meter[i];
    if (!t || !(m.quarters > t + 0.01) || m.quarters > most * t) return m;
    fitted++;
    const k = t / m.quarters, at = printedTimes(m, t);
    return { ...m, quarters: t, notes: m.notes.map((n) => { const start = at ? at.get(n.x) : n.start * k; return { ...n, start, length: at ? Math.max(0.05, Math.min(n.length * k, t - start)) : n.length * k }; }) };
  });
  return { score: fitted ? { ...score, measures } : score, fitted, meter };
}

export function keepParts(score, parts) {
  if (!parts || !parts.length) return score;
  const keep = new Set(parts);
  return { ...score, measures: score.measures.map((m) => ({ ...m, notes: m.notes.filter((n) => keep.has(n.part)), printed: (m.printed || []).filter((e) => keep.has(e.part)) })) };
}

// One hand only: "right" or "left" (anything else keeps both). A part written on two staves: the upper staff is the
// right hand, the lower ones the left. Single-staff parts (a reader may split a piano in two): the lower-sounding
// half of them is the left hand.
export function keepHand(score, hand) {
  if (hand !== "left" && hand !== "right") return score;
  const parts = new Map(); // part -> { staves: Set, sum, n }
  for (const m of score.measures) for (const n of m.notes) {
    const p = parts.get(n.part) || { staves: new Set(), sum: 0, n: 0 };
    p.staves.add(n.staff || 1); p.sum += n.midi; p.n++;
    parts.set(n.part, p);
  }
  const single = [...parts].filter(([, p]) => p.staves.size < 2).map(([k, p]) => [k, p.sum / p.n]).sort((a, b) => b[1] - a[1]);
  const upper = new Set(single.slice(0, Math.ceil(single.length / 2)).map(([k]) => k));
  const isRight = (n) => (parts.get(n.part).staves.size >= 2 ? (n.staff || 1) === 1 : upper.has(n.part));
  return { ...score, measures: score.measures.map((m) => ({ ...m, notes: m.notes.filter((n) => isRight(n) === (hand === "right")) })) };
}

// Which parts the pianist probably plays, and which are tiny bits a reader like Audiveris split off by mistake.
// mine: the piano parts (named so, or written on two or more staves) if they hold at least half the notes, else null
// (keep everything); fragments: other parts with only a handful of notes; split: those of mine that are one staff of a line
// whose brace was missed.
export function suggestParts(parts) {
  const piano = parts.map((p, i) => (/piano|pno|klavier|keyboard|accomp|\bpf\b/i.test(p.name || "") || p.staves >= 2 ? i : -1)).filter((i) => i >= 0);
  if (parts.some((p) => p.notes === undefined)) return { mine: piano.length ? piano : null, fragments: [], split: [] }; // no counts kept
  const total = parts.reduce((n, p) => n + p.notes, 0);
  const pianoNotes = piano.reduce((n, i) => n + (parts[i].notes || 0), 0);
  let mine = piano.length && pianoNotes >= 0.5 * total ? piano : null;
  // a concerto's two-piano score: the soloist's part ("Klavier I (Solo)", "Solo"), not the orchestra's
  // ("Klavier II (Orchester)", "Piano II", "Tutti") nor bits of it split off by the reader
  const big = (i) => (parts[i].notes || 0) >= Math.max(12, 0.03 * total);
  const solo = parts.map((p, i) => (/solo/i.test(p.name || "") && big(i) ? i : -1)).filter((i) => i >= 0);
  if (solo.length) mine = solo;
  else if (mine && mine.length > 1) {
    // a two-piano score whose labels the reader garbled ("Klawer l", "[I", "11"): parts that play in the same bars as
    // the main piano part (the one with the most notes, and clearly more than any of them) are the second piano or
    // bits of it; parts on other lines (one piano split by the reader) are kept
    if (mine.every((i) => parts[i].along)) {
      const main = mine.reduce((a, i) => (parts[i].notes > parts[a].notes ? i : a), mine[0]);
      const beside = (i) => i !== main && parts[i].bars > 0 && (parts[i].along[main] || 0) >= 0.5 * parts[i].bars;
      const others = mine.filter(beside);
      if (others.length && parts[main].notes >= 1.5 * Math.max(...others.map((i) => parts[i].notes))) mine = mine.filter((i) => !beside(i));
    }
  }
  if (!solo.length && mine && mine.length > 1) {
    const orch = (i) => /orch|tutti|(piano|klavier|pf|pno)\.?\s*(ii|2)\b|\bii\b|second/i.test(parts[i].name || "");
    const first = mine.filter((i) => !orch(i));
    if (first.length && first.length < mine.length) mine = first;
  }
  // a line whose brace the reader missed becomes two one-staff parts: still the pianist's, as they play only where the
  // piano has nothing (not with a second piano in the score: there they may be the orchestra's; and with a singer, who also
  // sings without the piano, only two parts that play together)
  if (!solo.length && mine && mine.length === piano.length && parts.every((p) => p.along)) {
    const main = mine, others = parts.map((p, i) => i).filter((i) => !piano.includes(i) && parts[i].bars > 0);
    const alone = others.filter((i) => main.reduce((n, j) => n + parts[i].along[j], 0) <= 0.1 * parts[i].bars);
    const singer = alone.length < others.length;
    mine = parts.map((p, i) => i).filter((i) => main.includes(i) || (alone.includes(i) && (!singer || alone.some((j) => parts[i].along[j] >= 0.5 * parts[i].bars))));
  }
  const small = Math.max(12, 0.03 * total);
  const fragments = parts.map((p, i) => (!piano.includes(i) && !(mine || []).includes(i) && (p.notes || 0) < small ? i : -1)).filter((i) => i >= 0);
  return { mine, fragments, split: (mine || []).filter((i) => !solo.length && !piano.includes(i)) };
}

// The bar number a measure carries (repeated or unnumbered measures take the last number seen)
export function barNumbers(score) {
  let last = 0;
  return score.measures.map((m) => {
    const n = parseInt(m.number, 10);
    if (Number.isFinite(n)) last = n;
    return last;
  });
}

// Pages from the pianist's own edition: starts = the first bar number on page 2, 3, ... Every measure gets the page
// its bar number falls on; systems are then unknown (the measures are found on the page image instead).
// first: the PDF page the music starts on (a later movement, say); starts then name the first bar of each page after it.
export function withPageStarts(score, starts, first = 1) {
  const sorted = starts.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  const bars = barNumbers(score);
  const measures = score.measures.map((m, i) => ({ ...m, page: first + sorted.filter((s) => bars[i] >= s).length, system: 0 }));
  return { ...score, measures, pages: first + sorted.length, pageStarts: sorted };
}

// The sheet music's own pages moved later in the PDF (it starts on PDF page `first`)
export function shiftPages(score, first = 1) {
  if (first <= 1) return score;
  // the first bar lands on page `first` (a file that already numbers its pages, like ours from Audiveris, may start later)
  const d = first - (score.measures.length ? score.measures[0].page : 1);
  if (!d) return score;
  return { ...score, measures: score.measures.map((m) => ({ ...m, page: Math.max(1, m.page + d) })), pages: Math.max(1, score.pages + d) };
}

// "12, 27 41" -> [12, 27, 41]
export function parsePageStarts(text) {
  return (text.match(/\d+/g) || []).map(Number).filter((n) => n > 0);
}

// Bars with the same notes as an earlier bar (a written-out repeat, a recapitulation): for each measure, the first
// measure with exactly its notes and length (itself if none). Bars without notes are left alone.
export function sameBars(score) {
  const first = new Map(), out = new Int32Array(score.measures.length);
  score.measures.forEach((m, i) => {
    out[i] = i;
    if (!m.notes.length) return;
    const r = (x) => Math.round(x * 48);
    const key = `${r(m.quarters || 0)}|${m.notes.map((n) => `${n.midi}:${r(n.start)}:${r(n.length)}`).sort().join(",")}`;
    if (first.has(key)) out[i] = first.get(key);
    else first.set(key, i);
  });
  return out;
}

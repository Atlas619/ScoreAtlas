// Key signatures the reader misread, put right from the lines around them.

import { child, children, textOf } from "./xml.js";

// How a key signature changes a written note: 1 (sharp), -1 (flat) or 0.
const keyAlter = (fifths, step) => { const i = "FCGDAEB".indexOf(step); return fifths > 0 && i < fifths ? 1 : fifths < 0 && 6 - i < -fifths ? -1 : 0; };
const SIGNS = { sharp: 1, natural: 0, flat: -1 };

// Audiveris reads the key signature of every line by itself, and misses some of them or parts of them. A line whose
// staves disagree, or whose key is neither that of the line before nor of the line after while those two agree, gets the
// key around it: its notes without an accidental of their own are changed (in the parsed file, before anything is read
// from it). Each part by itself: a clarinet's key isn't the piano's. Returns what was changed:
// [{ from, to, part, staff, was, key, notes }].
export function mendKeys(parts) {
  const bars = parts.map((p) => children(p, "measure"));
  const starts = (i, what) => bars.some((b) => child(b[i], "print")?.attrs[what] === "yes");
  const count = Math.max(...bars.map((b) => b.length));
  const top = Array.from({ length: count }, (_, i) => (i === 0 || starts(i, "new-page") ? "page" : starts(i, "new-system") ? "line" : ""));
  return bars.flatMap((b, part) => mendPart(b, top).map((x) => ({ ...x, part })));
}

function mendPart(bars, top) {
  const staves = Math.max(1, ...bars.flatMap((m) => children(m, "attributes")).map((a) => parseInt(textOf(a, "staves"), 10) || 1));
  const now = Array(staves + 1).fill(0), all = [];
  bars.forEach((bar, i) => {
    if (top[i] === "page") now.fill(0); // (at the top of a page the reader writes a key only where it read one)
    if (top[i]) all.push({ from: i, to: i, start: null, end: null, change: [], played: false });
    const line = all[all.length - 1];
    line.to = i;
    let atStart = !!top[i];
    for (const el of bar.children) {
      if (el.name === "note") {
        if (atStart) { line.start = now.slice(); atStart = false; }
        if (child(el, "pitch")) line.played = true;
      } else if (el.name === "attributes") {
        for (const k of children(el, "key")) {
          const fifths = parseInt(textOf(k, "fifths"), 10), staff = parseInt(k.attrs.number, 10);
          if (!Number.isFinite(fifths)) continue;
          for (let st = staff || 1; st <= Math.min(staff || staves, staves); st++) { now[st] = fifths; if (!atStart) line.change[st] ??= i; }
        }
      }
    }
    if (atStart) line.start = now.slice();
    line.end = now.slice();
  });
  const lines = all.filter((l) => l.played); // (a part that rests for a line shows no key there)
  const one = (keys) => (keys.slice(1).every((k) => k === keys[1]) ? keys[1] : null);
  const partOf = (k, whole) => k === whole || (k * whole > 0 && Math.abs(k) < Math.abs(whole)); // (some of its signs missed)
  const read = lines.map((l) => one(l.start)), key = read.slice(), plan = [];
  lines.forEach((l, i) => {
    const before = i ? (lines[i - 1].change.length ? one(lines[i - 1].end) : key[i - 1]) : null, after = read.slice(i + 1).find((k) => k !== null) ?? null;
    const odd = l.start.slice(1).filter((k) => k && k !== before), missed = odd.every((k) => partOf(k, before)); // (0: nothing read there, which proves nothing)
    if (read[i] === null) {
      const changes = after !== null && after !== before && (odd.includes(after) || (odd.some((k) => partOf(k, after)) && !missed));
      key[i] = changes ? after : before === after || (missed && l.start.includes(before, 1)) ? before : null;
    }
    // (a line really in another key for once shows signs of its own: more of them, or of the other kind)
    else if (!l.change.length && before !== null && before === after && (partOf(read[i], before) || !read[i] || (!before && Math.abs(read[i]) === 1))) key[i] = before;
    if (key[i] === null) return;
    const mends = l.start.flatMap((was, staff) => (staff && was !== key[i] ? [{ from: l.from, to: Math.min(l.to, (l.change[staff] ?? Infinity) - 1), staff, was, key: key[i], notes: 0 }] : []));
    if (mends.some((m) => shows(bars, m, staves))) key[i] = read[i]; else plan.push(...mends);
  });
  for (let staff = 1; staff <= staves; staff++) change(bars, staff, plan.filter((m) => m.staff === staff));
  return plan;
}

// The pitched notes of a bar on one staff: { el, at (when it is played), step, place, alter, sign (its printed accidental) }
function notesOf(bar, staff) {
  const out = [];
  let cursor = 0, at = 0;
  for (const el of bar.children) {
    const length = parseFloat(textOf(el, "duration")) || 0;
    if (el.name === "backup") cursor -= length;
    else if (el.name === "forward") cursor += length;
    else if (el.name === "note") {
      if (!child(el, "chord")) { at = cursor; cursor += length; }
      const pitch = child(el, "pitch");
      if (!pitch || (parseInt(textOf(el, "staff"), 10) || 1) !== staff) continue;
      const step = textOf(pitch, "step");
      out.push({ el, pitch, at, step, place: step + textOf(pitch, "octave"), alter: parseFloat(textOf(pitch, "alter")) || 0, sign: SIGNS[textOf(el, "accidental")], printed: !!child(el, "accidental") });
    }
  }
  return out;
}

// Whether the line itself speaks against the key around it: accidentals nobody would print in that key (A minor's G sharp
// between lines of A major), more of them than of those nobody would print in the key as read
function shows(bars, { from, to, was, key }, staves) {
  const signs = (i) => (i < 0 ? [] : Array.from({ length: staves }, (_, st) => notesOf(bars[i], st + 1)).flat().filter((n) => n.printed));
  const against = (k, other) => {
    let count = 0, last = signs(from - 1);
    for (let i = from; i <= to; i++) {
      const here = signs(i), changed = new Set([...last, ...here].filter((n) => n.sign !== keyAlter(k, n.step)).map((n) => n.step));
      count += here.filter((n) => n.sign === keyAlter(k, n.step) && n.sign !== keyAlter(other, n.step) && !changed.has(n.step)).length;
      last = here;
    }
    return count;
  };
  return against(key, was) > against(was, key) + 1; // (one alone may be a courtesy)
}

function change(bars, staff, plan) {
  const tied = new Map(); // place -> what a note tied over from there was changed to
  bars.forEach((bar, i) => {
    const mend = plan.find((m) => i >= m.from && i <= m.to);
    if (!mend && !tied.size) return;
    const notes = notesOf(bar, staff), own = new Map(); // place -> when it first has an accidental of its own in this bar
    for (const n of notes) if (n.printed) own.set(n.place, Math.min(n.at, own.get(n.place) ?? Infinity));
    for (const n of notes) {
      const tie = (type) => children(n.el, "tie").some((t) => t.attrs.type === type);
      const ours = mend && n.alter === keyAlter(mend.was, n.step) && !(own.get(n.place) <= n.at);
      const next = tie("stop") ? tied.get(n.place) : ours ? keyAlter(mend.key, n.step) : undefined;
      tied.delete(n.place);
      if (next !== undefined && next !== n.alter) {
        const alter = child(n.pitch, "alter");
        if (alter) alter.text = String(next); else n.pitch.children.push({ name: "alter", attrs: {}, children: [], text: String(next) });
        if (mend) mend.notes++;
        if (tie("start")) tied.set(n.place, next);
      }
    }
  });
}

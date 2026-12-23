// Key signatures the reader misread, put right from the lines around them.

import { child, children, textOf } from "./xml.js";

// How a key signature changes a written note: 1 (sharp), -1 (flat) or 0.
const keyAlter = (fifths, step) => { const i = "FCGDAEB".indexOf(step); return fifths > 0 && i < fifths ? 1 : fifths < 0 && 6 - i < -fifths ? -1 : 0; };

// Audiveris reads the key signature of every line by itself, and misses some of them or parts of them. A line whose
// staves disagree, or whose key is neither that of the line before nor of the line after while those two agree, gets the
// key around it: its notes without an accidental of their own are changed (in the parsed file, before anything is read
// from it). Returns what was changed: [{ from, to, part, staff, was, key, notes }].
export function mendKeys(parts) {
  const bars = parts.map((p) => children(p, "measure")), lines = [], now = new Map(), mended = [];
  const staves = parts.map((p, pi) => Math.max(1, ...bars[pi].flatMap((m) => children(m, "attributes")).map((a) => parseInt(textOf(a, "staves"), 10) || 1)));
  const breaks = (i, what) => bars.some((b) => child(b[i], "print")?.attrs[what] === "yes");
  for (let i = 0; i < Math.max(...bars.map((b) => b.length)); i++) {
    const page = i === 0 || breaks(i, "new-page"), first = page || breaks(i, "new-system");
    if (first) lines.push({ from: i, to: i, start: null, end: null, change: new Map(), played: new Set() });
    const line = lines[lines.length - 1];
    line.to = i;
    const inside = [];
    bars.forEach((b, pi) => {
      let atStart = first, any = false;
      for (const el of b[i] ? b[i].children : []) {
        if (el.name === "note") { atStart = false; if (child(el, "pitch")) line.played.add(pi); }
        if (el.name !== "attributes") continue;
        for (const k of children(el, "key")) {
          const fifths = parseInt(textOf(k, "fifths"), 10), staff = parseInt(k.attrs.number, 10);
          if (!Number.isFinite(fifths)) continue;
          if (atStart) any = true;
          for (let st = staff || 1; st <= (staff || staves[pi]); st++) (atStart ? now.set(`${pi}|${st}`, fifths) : inside.push([`${pi}|${st}`, fifths]));
        }
      }
      if (page && !any) for (let st = 1; st <= staves[pi]; st++) now.set(`${pi}|${st}`, 0); // (at the top of a page it writes a key only where it read one)
    });
    if (first) line.start = new Map(now);
    for (const [at, fifths] of inside) { now.set(at, fifths); if (!line.change.has(at)) line.change.set(at, i); }
    line.end = new Map(now);
  }
  const keysOf = (line, map) => new Set([...map].filter(([at]) => line.played.has(parseInt(at, 10))).map(([, k]) => k));
  const partOf = (k, whole) => k === whole || (k * whole > 0 && Math.abs(k) < Math.abs(whole)); // (some of its signs missed)
  const one = (keys) => (keys.size === 1 ? [...keys][0] : null);
  const read = lines.map((l) => one(keysOf(l, l.start))), key = read.slice();
  lines.forEach((l, i) => {
    const before = i ? (lines[i - 1].change.size ? one(keysOf(lines[i - 1], lines[i - 1].end)) : key[i - 1]) : null, after = read.slice(i + 1).find((k) => k !== null) ?? null;
    const all = keysOf(l, l.start), odd = [...all].filter((k) => k && k !== before); // (0: nothing read there, which proves nothing)
    if (read[i] === null) {
      const changes = before !== after && odd.some((k) => partOf(k, after)) && !odd.every((k) => partOf(k, before));
      key[i] = changes ? after : before === after || all.has(before) ? before : null;
    }
    // (a line really in another key for once shows signs of its own: more of them, or of the other kind)
    else if (!l.change.size && before !== null && before === after && (!read[i] || partOf(read[i], before) || (!before && Math.abs(read[i]) === 1))) key[i] = before;
    if (key[i] === null) return;
    for (const [at, was] of l.start) {
      const [pi, st] = at.split("|").map(Number);
      if (was === key[i] || !l.played.has(pi)) continue;
      let notes = 0;
      const to = Math.min(l.to, (l.change.get(at) ?? Infinity) - 1);
      for (let m = l.from; m <= to; m++) {
        const own = new Set(); // written with an accidental in this bar
        for (const el of bars[pi][m] ? children(bars[pi][m], "note") : []) {
          const pitch = child(el, "pitch");
          if (!pitch || (parseInt(textOf(el, "staff"), 10) || 1) !== st) continue;
          const step = textOf(pitch, "step"), place = step + textOf(pitch, "octave"), alter = child(pitch, "alter"), next = keyAlter(key[i], step);
          if (child(el, "accidental")) own.add(place);
          if (own.has(place) || (alter ? parseFloat(alter.text) || 0 : 0) !== keyAlter(was, step) || next === keyAlter(was, step)) continue;
          if (alter) alter.text = String(next); else pitch.children.push({ name: "alter", attrs: {}, children: [], text: String(next) });
          notes++;
        }
      }
      mended.push({ from: l.from, to, part: pi, staff: st, was, key: key[i], notes });
    }
  });
  return mended;
}

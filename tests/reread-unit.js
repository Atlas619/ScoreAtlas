// Reading pieces again with today's reader (1.1): which pieces, the daily budget, and never a worse reading.
// node tests/reread-unit.js
import { rereadReason, isCleaner, readingSize, clearlyWorse, mapParts, choiceOfParts, sameBars, withinBudget, spend, due, REREAD } from "../engine/reread.js";

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log("FAIL", name); } };

const file = new Uint8Array([1, 2, 3]);
const scoreSec = (extra = {}) => ({ fromScore: true, readByApp: true, scoreFile: file, options: { pageStarts: [] }, ...extra });
const lesson = (...sections) => ({ version: 2, sections });

// which pieces
check("reader-made, before 1.1 (no version): read again", rereadReason(lesson(scoreSec()), { pages: 8, version: "13" }) === "old");
check("reader-made by an older reader: read again", rereadReason(lesson(scoreSec({ readerVersion: "12" })), { pages: 8, version: "13" }) === "old");
check("already read by today's reader: left", rereadReason(lesson(scoreSec({ readerVersion: "13" })), { pages: 8, version: "13" }) === null);
check("sheet music the pianist added: never", rereadReason(lesson(scoreSec({ readByApp: false })), { pages: 8, version: "13" }) === null);
check("taught piece: never", rereadReason(lesson(scoreSec(), { fromScore: false }), { pages: 8, version: "13" }) === null);
check("taught only: never", rereadReason(lesson({ fromScore: false }), { pages: 8, version: "13" }) === null);
check("0.7 learned sections don't count as taught", rereadReason(lesson(scoreSec(), { fromScore: false, learned: true }), { pages: 8, version: "13" }) === "old");
check("no sheet music: nothing", rereadReason(null, { pages: 8, version: "13" }) === null);
check("longer than the server's limit: left", rereadReason(lesson(scoreSec()), { pages: REREAD.maxPages + 1, version: "13" }) === null);
check("cleaner copy (page starts, before 1.1), not kept: reported", rereadReason(lesson(scoreSec({ options: { pageStarts: [5, 12] } })), { pages: 8, version: "13" }) === "cleaner");
check("cleaner copy kept since 1.1: read again", rereadReason(lesson(scoreSec({ source: "cleaner", options: { pageStarts: [5, 12] } })), { pages: 8, version: "13", clean: true }) === "old");
check("own PDF with typed page starts (1.1 notes the source): read again", rereadReason(lesson(scoreSec({ source: "own", options: { pageStarts: [5] } })), { pages: 8, version: "13" }) === "old");
check("isCleaner", isCleaner({ source: "cleaner" }) && !isCleaner({ source: "own", options: { pageStarts: [3] } }) && isCleaner({ options: { pageStarts: [3] } }) && !isCleaner({ options: { pageStarts: [] } }));

// never a worse reading
const m = (page, n) => ({ page, notes: new Array(n).fill(0) });
const size = readingSize({ measures: [m(1, 10), m(1, 10), m(2, 10), m(3, 12)] });
check("size", size.bars === 4 && size.pages === 3 && size.notes === 42);
const base = { bars: 100, pages: 8, notes: 1000 };
check("same size: fine", !clearlyWorse(base, { ...base }).worse);
check("more bars and notes: fine", !clearlyWorse(base, { bars: 104, pages: 8, notes: 1100 }).worse);
check("a page fewer: worse", clearlyWorse(base, { bars: 100, pages: 7, notes: 1000 }).worse);
check("98 bars of 100: fine (a bar joined)", !clearlyWorse(base, { bars: 98, pages: 8, notes: 1000 }).worse);
check("96 bars of 100: worse", clearlyWorse(base, { bars: 96, pages: 8, notes: 1000 }).worse);
check("80% of the notes: worse", clearlyWorse(base, { bars: 100, pages: 8, notes: 800 }).worse);
check("nothing read: worse", clearlyWorse(base, { bars: 0, pages: 0, notes: 0 }).worse);

// the parts the pianist chose, found by name
const oldList = [{ name: "Voice" }, { name: "Piano" }], newList = [{ name: "Voice" }, { name: "Voice 2" }, { name: "Piano" }];
check("parts mapped by name", JSON.stringify(mapParts([1], oldList, newList)) === "[2]");
{ // a piano with one brace missed (parts 1 and 2: a line of its own, played where the piano has nothing) and a singer's few notes
  const P = [{ name: "Piano", staves: 2, notes: 900, bars: 90, along: [90, 0, 0, 40] }, { name: "", staves: 1, notes: 40, bars: 5, along: [0, 5, 5, 0] }, { name: "", staves: 1, notes: 30, bars: 5, along: [0, 5, 5, 0] }, { name: "Voice", staves: 1, notes: 200, bars: 40, along: [40, 0, 0, 40] }];
  const c = (p, before = false) => JSON.stringify(choiceOfParts(p, P, before));
  check("parts: the app's own suggestion, in any order", c([0, 1, 2]) === undefined && c([2, 0, 1]) === undefined);
  check("parts: what the app suggested before reader 14", c([0], true) === undefined && c([0]) === "[0]");
  check("parts: every part ticked stays every part", c(null) === "null" && c([0, 1, 2, 3], true) === "null");
  check("parts: the pianist's own choice", c([0, 3], true) === "[0,3]");
  check("parts: all of them suggested and kept", choiceOfParts(null, [P[0]], false) === undefined);
}
check("parts not found: null", mapParts([1], oldList, [{ name: "Pno." }]) === null);
check("default choice: null", mapParts(null, oldList, newList) === null);

// same bars
check("same bars", sameBars(Int16Array.from([0, 1, 2, 0, 1]), 3, Int16Array.from([0, 1, 2, 0, 1]), 3));
check("a bar more", !sameBars(Int16Array.from([0, 1, 2]), 3, Int16Array.from([0, 1, 2, 3]), 4));
check("another order", !sameBars(Int16Array.from([0, 1, 2, 0]), 3, Int16Array.from([0, 1, 2, 1]), 3));

// the daily budget
let b = null;
const day = "2026-12-16";
for (let i = 0; i < REREAD.perDay; i++) { check(`budget allows reading ${i + 1}`, withinBudget(b, day, 10)); b = spend(b, day, 10); }
check("budget: no more readings today", !withinBudget(b, day, 1));
check("budget: a new day", withinBudget(b, "2026-12-17", 10));
check("budget: pages", !withinBudget({ day, jobs: 0, pages: 75 }, day, 10) && withinBudget({ day, jobs: 0, pages: 70 }, day, 10));

// tries
const now = Date.now();
check("never tried: due", due(null, "13", now));
check("done with this reader: not due", !due({ v: "13", result: "updated" }, "13", now) && !due({ v: "13", result: "kept" }, "13", now));
check("a newer reader: due again", due({ v: "12", result: "updated" }, "13", now));
check("failed just now: not yet", !due({ v: "13", result: "failed", tries: 1, at: now - 1000 }, "13", now));
check("failed yesterday: once more", due({ v: "13", result: "failed", tries: 1, at: now - 21 * 3600 * 1000 }, "13", now));
check("failed twice: left", !due({ v: "13", result: "failed", tries: 2, at: now - 48 * 3600 * 1000 }, "13", now));

console.log(`reread-unit: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

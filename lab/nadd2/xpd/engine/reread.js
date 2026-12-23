// Reading pieces again with today's reader (1.1, owner): pieces whose sheet music ScoreAtlas's reader made, with an
// older reader, are sent again in the background, one at a time, and the new reading replaces the old one only when
// it isn't clearly worse. This file holds the rules (no browser APIs, so the tests run them in Node); app.js does the
// sending, keeping and replacing.
import { suggestParts } from "./score.js";
import { sectionsOf } from "./follower.js";

export const REREAD = {
  perDay: 4, // readings a day from the app's own side (the server allows 10 jobs and 200 pages a day per iPad: the rest
  pagesPerDay: 80, //  is left for the pieces the pianist asks it to read)
  maxPages: 60, // the server's page limit
  minBars: 0.97, // a new reading with fewer than 97% of the old one's bars is clearly worse
  minNotes: 0.85, // ... or fewer than 85% of its notes
  tries: 2, // a piece whose reading failed is tried again once (a day later), then left until the next reader
  retryAfter: 20 * 3600 * 1000,
  busyWait: 10 * 60 * 1000, // the server reading someone else's music: look again in 10 minutes
  gap: 60 * 1000, // a minute between two readings
};

// Why a piece would (or wouldn't) be read again with the reader of `version`:
//   "old"      its sheet music was made by an older reader (or one from before 1.1, which didn't note its version)
//   "cleaner"  it was read from a cleaner copy the app doesn't have (copies weren't kept before 1.1)
//   null       nothing to do: no sheet music, sheet music the pianist added themselves, a taught piece, too long, or
//              already read by this reader
// `clean`: whether the app keeps the cleaner copy this piece was read from (`<key>|clean`, since 1.1)
export function rereadReason(lesson, { pages = 0, version = null, clean = false } = {}) {
  const sections = sectionsOf(lesson);
  const sec = sections.find((s) => s.fromScore);
  if (!sec || !sec.readByApp || !sec.scoreFile) return null;
  // taught by playing (the 0.7 "learned" sections are the app's own): never touched
  if (sections.some((s) => !s.fromScore && !s.learned)) return null;
  if (pages > REREAD.maxPages) return null;
  if (version != null && sec.readerVersion != null && Number(sec.readerVersion) >= Number(version)) return null;
  if (isCleaner(sec) && !clean) return "cleaner";
  return "old";
}

// Read from a cleaner copy: noted since 1.1 (`source`); before, a cleaner copy laid out differently from the pianist's
// pages is the only reading that comes with page starts (a cleaner copy with the same pages can't be told apart).
export function isCleaner(sec) {
  if (sec.source) return sec.source === "cleaner";
  return !!(sec.options && sec.options.pageStarts && sec.options.pageStarts.length);
}

// How much of the music a reading holds: { bars, pages, notes } (score from readScore)
export function readingSize(score) {
  const pages = new Set();
  let notes = 0;
  for (const m of score.measures) { pages.add(m.page || 1); notes += m.notes.length; }
  return { bars: score.measures.length, pages: pages.size, notes };
}

const count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// Is the new reading clearly worse than the old one? { worse, why }
export function clearlyWorse(oldSize, newSize) {
  if (!newSize.bars || !newSize.notes) return { worse: true, why: "no music read" };
  if (newSize.pages < oldSize.pages) return { worse: true, why: `${count(newSize.pages, "page")} read instead of ${oldSize.pages}` };
  if (newSize.bars < REREAD.minBars * oldSize.bars) return { worse: true, why: `${count(newSize.bars, "bar")} read instead of ${oldSize.bars}` };
  if (newSize.notes < REREAD.minNotes * oldSize.notes) return { worse: true, why: `${count(newSize.notes, "note")} read instead of ${oldSize.notes}` };
  return { worse: false, why: "" };
}

// What the pianist chose of a reading's parts: a list, null for every part, undefined when it is what the app suggested itself
// (before: the reading is from before reader 14, when the app left out the one-staff parts of a line whose brace was missed)
export function choiceOfParts(parts, list, before) {
  if (!list) return undefined;
  const { mine, split } = suggestParts(list), which = (p) => (!p || !p.length || p.length === list.length ? "all" : [...p].sort((x, y) => x - y).join());
  if (which(parts) === which(mine) || (before && mine && which(parts) === which(mine.filter((i) => !split.includes(i))))) return undefined;
  return which(parts) === "all" ? null : parts;
}

// The parts the pianist chose in the old reading (indices into its parts), found by name in the new one: indices, or
// null when the old choice was the default or can't be found
export function mapParts(oldParts, oldList, newList) {
  if (!oldParts || !oldParts.length || !oldList || !newList) return null;
  const names = oldParts.map((i) => oldList[i] && oldList[i].name);
  if (names.some((n) => !n)) return null;
  const used = new Set(), out = [];
  for (const n of names) {
    const j = newList.findIndex((p, k) => !used.has(k) && p.name === n);
    if (j < 0) return null;
    used.add(j); out.push(j);
  }
  return out;
}

// Same bars in the same order: what was learned from the pianist's playing (takes, tempo, corrected notes) still fits
export function sameBars(oldOrder, oldMeasures, newOrder, newMeasures) {
  if (!oldOrder || !newOrder || oldMeasures !== newMeasures || oldOrder.length !== newOrder.length) return false;
  for (let i = 0; i < oldOrder.length; i++) if (oldOrder[i] !== newOrder[i]) return false;
  return true;
}

// The daily budget (kept as { day, jobs, pages }): may a reading of `pages` pages start today?
export function withinBudget(budget, day, pages) {
  const b = budget && budget.day === day ? budget : { day, jobs: 0, pages: 0 };
  return b.jobs < REREAD.perDay && b.pages + pages <= REREAD.pagesPerDay;
}
export function spend(budget, day, pages) {
  const b = budget && budget.day === day ? budget : { day, jobs: 0, pages: 0 };
  return { day, jobs: b.jobs + 1, pages: b.pages + pages };
}

// Should this piece be tried now? (its record from earlier tries with this reader version)
export function due(record, version, now) {
  if (!record || record.v !== version) return true;
  if (record.result !== "failed") return false; // updated, kept the old one, or waiting to be opened
  return record.tries < REREAD.tries && now - (record.at || 0) >= REREAD.retryAfter;
}

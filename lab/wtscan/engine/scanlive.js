// The scanner while the camera is on (docs/scanner.md): from what is seen in each camera picture (scanworker.js "live") to one tip in plain
// words, and to when the picture is taken by itself. No camera in here, so every case is tested without one (tests/scan-unit.js).
import { alike, faces } from "./scanpage.js";

export const LIVE = {
  tilt: 24, // degrees: how slanted the page may be seen
  small: 1900, // pixels along the page's longer side in the photo: fewer, and the notes get too small to read
  paper: 70, // how bright the paper is in the picture (0-255): darker, and the camera can't make up for it
  uneven: 3.2, // brightest paper / darkest: beyond it, the shadow stays in the page
  glare: 0.05, // share of the page where a lamp's reflection has wiped the notes out
  edge: 0.42, // how wide the step from paper to ink is, in staff spaces of the video (the photo is sharper)
  only: 0.2, // the same where the video itself is the photo (older Safari): what the photo check lets through
  still: 0.012, // how far a corner may move in a third of a second, in parts of the picture
  hold: 0.65, // seconds all is good before the picture is taken
  same: 0.68, // how alike two looks at a page are when it is the same page (50 pages and 4 of exercises in the lab, seen differently and in other light: the same one 0.74 and up, two of them 0.60 at most)
  blank: 0.004, // how much ink a page has at least
  least: 0.9, // seconds a tip stays up
  patient: 10, // seconds a page is there without a picture: then the tip adds that the button works too
};
const WORDS = (it) => ({
  look: "Point the camera at the page",
  cut: "Part of the page is cut off. Move back a little",
  dark: "Too dark. Move somewhere brighter",
  shadow: "There’s a shadow on the page",
  glare: `Light is shining on the page. Tilt the ${it} a little`,
  tilt: `Hold the ${it} flat above the page`,
  close: "Move closer",
  still: "Hold still",
  good: "Hold still…",
  ready: "Good. Tap the button",
  taking: "Hold still…",
  next: "Turn to the next page",
  blank: "This page is blank",
  checking: "Checking the photo…",
});

const HELPS = new Set(["cut", "dark", "shadow", "glare", "tilt", "close", "still", "blank"]);

export class Live {
  constructor({ auto = true, device = "iPad", cfg = LIVE } = {}) { Object.assign(this, { auto, cfg, words: WORDS(device), past: [], goodSince: null, shown: { what: "look", since: -9 }, want: null, last: null, busy: null, note: null, waiting: null }); }

  // f: { page: { pages, cut } or null, tilt, long, paper, uneven, glare, edge, ink, face }, now in seconds.
  // Returns { what, words, pages, progress (0-1, how soon the picture is taken), shoot }
  see(f, now) {
    const c = this.cfg, p = f.page; let what = "good";
    this.past.push({ now, pages: p && p.pages }); while (this.past.length && now - this.past[0].now > 0.45) this.past.shift();
    const moved = this.moved(p), like = p && this.last ? alike(f.face, this.last) : 0;
    if (this.last && (!p || (moved > 0.05 && moved < 1) || like < 0.5)) this.turned = true; // (something happened to the page taken last: it may be another one now)
    this.twice = p && p.pages.length === 2 && this.last && this.last.length < f.face.length ? p.pages.find((_, k) => alike(faces(f.face)[k], this.last) > c.same) : null; // (this one of a book's two pages was taken alone before: only the other one is new)
    const seen = p && this.last && (!this.turned || like > c.same);
    if (!p) what = "look";
    else if (p.cut) what = "cut";
    else if (seen) what = "next";
    else if (f.paper < c.paper) what = "dark";
    else if (f.glare > c.glare) what = "glare";
    else if (f.uneven > c.uneven) what = "shadow";
    else if (f.tilt > c.tilt) what = "tilt";
    else if (f.long < c.small) what = "close";
    else if (moved > c.still || f.edge > c.edge) what = "still";
    else if (f.ink < c.blank) what = "blank";
    if (this.busy) what = this.busy;
    if (what !== "good") this.goodSince = null; else this.goodSince ??= now;
    if (!p || seen || this.busy) this.waiting = null; else this.waiting ??= now;
    const progress = this.auto && this.goodSince !== null ? Math.min(1, (now - this.goodSince) / c.hold) : 0, shoot = progress >= 1 && !this.busy;
    if (what === "good" && !this.auto) what = "ready";
    // one tip at a time, and none that only flickers by: a new one has to last a moment, and the old one stays up long enough to be read
    if (what !== this.shown.what) {
      if (!this.want || this.want.what !== what) this.want = { what, since: now };
      const quick = what === "good" || what === "ready" || what === "taking" || what === "checking" || what === "next", from = this.shown.what;
      if (quick || (now - this.want.since >= (what === "look" ? 0.5 : 0.25) && (from === "good" || from === "ready" || from === "next" || now - this.shown.since >= c.least))) { this.shown = { what, since: now }; this.want = null; }
    } else this.want = null;
    if (this.note && now >= this.note.until) this.note = null;
    return { what: this.shown.what, words: this.note ? this.note.words : this.words[this.shown.what] + (this.auto && this.waiting !== null && now - this.waiting > c.patient && HELPS.has(this.shown.what) ? ". Or tap the button" : ""), pages: p ? p.pages : null, progress, shoot };
  }

  // the picture is being taken; then: it was good (face: how the page looked, so that it isn't taken twice) or not (why)
  taking() { this.busy = "taking"; this.goodSince = null; }
  checking() { this.busy = "checking"; }
  took(face, words, now) { Object.assign(this, { busy: null, goodSince: null, last: face, turned: false, note: { words, until: now + 1.4 } }); }
  refused(words, now) { Object.assign(this, { busy: null, goodSince: null, note: { words, until: now + 2.6 } }); }

  moved(p) {
    if (!p || this.past[this.past.length - 1].now - this.past[0].now < 0.25) return 1;
    return Math.max(...this.past.map((old) => (!old.pages || old.pages.length !== p.pages.length ? 1 : Math.max(...p.pages.map((q, i) => q.reduce((s, c, k) => s + Math.hypot(c.x - old.pages[i][k].x, c.y - old.pages[i][k].y), 0) / 4)))));
  }
}

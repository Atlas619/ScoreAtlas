// The website's ear: with "Use my own piano" the page follows Ode to Joy through the microphone. listen.js, engine/ and audio/ here are the app's own files
// (tests/release-unit.js checks that): they turn the sound into the strength of the twelve note names, 50 times a second. Which note of the piece that
// is, is worked out below, in the browser; nothing is recorded or sent. (The app's follower is made for long pieces: on this tune of 60 notes this small
// one shows the right bar 90% of the time and the right page 96%, the app's 70% and 84%: 24 made-up takes it was not tuned on, docs/history.md.)
export { Microphone } from "./listen.js";

const LEFT = "C3 E3 4|G2 B2 4|E2 C3 2,G2 B2 2|G2 C3 2,G2 B2 2|C3 E3 4|G2 B2 4|E2 C3 2,G2 B2 2|G2 B2 2,E2 C3 2|G2 B2 4|G2 B2 2,G2 C3 2|G2 B2 2,E2 G#2 2|A2 F#2 2,G2 B2 2|C3 E3 4|G2 B2 4|E2 C3 2,G2 B2 2|G2 B2 2,E2 C3 2".split("|").map((b) => b.split(",").map((c) => c.split(" ")));
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// found by trying: 40 made-up takes (58 to 132 beats a minute, one hand or two, wrong notes, restarts, echo, out of tune), judged on 24 others
const S = { k: .289, floor: .735, on: 8.87, up: .696, wait: 5, go: .963, any: .533, skip: .026, slip: .0114, jump: .00539, creep: 1.45e-6, pause: 74.7, sure: .418, first: 12 };
const TALK = .45; // how well the sound has to fit the tune before the place shown moves: talking fits .43 at most, playing at least .51 for 99% of the time

export class Ear {
  // tune: every note of the right hand, { n: its key, d: how many beats, bar }
  constructor(tune) {
    this.tune = tune; let beat = 0, bar = -1;
    // how each note sounds: twelve strengths, for the melody alone and with the left hand, just struck and fading
    this.sounds = [[], [], []];
    this.first = tune.map((t) => {
      if (t.bar !== bar) { beat = 0; bar = t.bar; }
      let a = 0; const low = LEFT[bar].find((c) => (a += +c[c.length - 1]) > beat).slice(0, -1);
      this.sounds.forEach((s, v) => {
        const w = new Float64Array(12), add = (n, g) => { for (const [h, x] of [[0, 1], [12, .45], [19, .3], [24, .2], [28, .12]]) w[(n + h) % 12] += g * x; };
        add(t.n, 1); if (v) for (const x of low) add(NAMES[x[0]] + (x[1] === "#") + 12, v === 2 ? .8 : .62 * .86 ** beat);
        const size = Math.hypot(...w); s.push(w.map((x) => x / size));
      });
      const starts = beat ? 0 : t.bar % 4 ? 1 : 6; beat += t.d; return starts; // (people start at a phrase, or at least at a bar)
    });
    this.from(-1, 0);
  }
  // begin again: at this note when it was tapped, else anywhere, most likely on the page they see
  from(i, page) { this.p = null; this.tapped = i; this.page = page; this.at = -1; this.quiet = 99; this.last = this.wait = this.heard = this.fit = 0; }
  begins() {
    const w = this.first.map((x, i) => (i === this.tapped ? 200 : x * (this.tune[i].bar >> 3 === this.page ? 5 : 1) * (i ? 1 : 6))), s = w.reduce((a, b) => a + b); return w.map((x) => x / s);
  }
  // one moment of sound (engine/features.js): which note of the tune it is most likely in; -1 while unsure
  push({ sounding, chroma, onset, onsetStrength }) {
    const { tune, sounds } = this, N = tune.length, V = sounds.length, before = this.quiet;
    if (!sounding) { this.last *= .85; if (++this.quiet === 40 && this.at === N - 1) this.from(-1, 0); return this.at; } // (the piece is over: from the top)
    this.quiet = 0; this.heard = before > 35 ? 1 : this.heard + 1; // (after a pause: listen afresh)
    const begins = this.begins(); if (!this.p) this.p = sounds.map(() => begins.map((x) => x / V));
    const struck = this.wait-- <= 0 && onsetStrength > Math.max(S.on, this.last * S.up); this.last = Math.max(onsetStrength, this.last * .85); if (struck) this.wait = S.wait;
    const jump = (struck ? S.jump : S.creep) * (before > 35 ? S.pause : 1), fits = (i) => (i < N ? onset[tune[i].n % 12] : 0);
    const next = (i) => (i < 0 || i >= N - 1 ? 0 : struck ? S.go * (S.any + (1 - S.any) * fits(i + 1)) : S.slip), over = (i) => (i < 0 || !struck ? 0 : S.skip * fits(i + 2));
    const moved = this.p.map((p) => p.map((x, i) => x * (1 - next(i) - over(i)) + (p[i - 1] || 0) * next(i - 1) + (p[i - 2] || 0) * over(i - 2)));
    let all = 0, match = 0; const fit = moved.map((q, v) => q.map((x, i) => {
      let c = 0; for (let k = 0; k < 12; k++) c += chroma[k] * sounds[v][i][k];
      const others = (moved[(v + 1) % V][i] + moved[(v + 2) % V][i]) / 2, y = ((x * .998 + others * .002) * (1 - jump) + begins[i] * jump / V) * Math.exp(S.k * Math.max(c - 1, -S.floor));
      all += y; match += y * c; return y;
    }));
    this.fit += (match / all - this.fit) * Math.max(.04, 1 / this.heard);
    this.p = fit.map((q) => q.map((x) => x / all));
    const notes = tune.map((t, i) => this.p[0][i] + this.p[1][i] + this.p[2][i]), bars = []; notes.forEach((x, i) => { bars[tune[i].bar] = (bars[tune[i].bar] || 0) + x; });
    const bar = bars.indexOf(Math.max(...bars));
    if (this.heard > S.first && this.fit > TALK && bars[bar] > S.sure) { this.at = notes.reduce((b, x, i) => (tune[i].bar === bar && (b < 0 || x > notes[b]) ? i : b), -1); this.page = bar >> 3; this.tapped = -1; } // (found: the tapped note has done its work)
    return this.at;
  }
}

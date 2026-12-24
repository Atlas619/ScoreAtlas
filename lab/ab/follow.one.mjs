// Follow real performances (MAESTRO audio, ASAP bar annotations) with a score, as the app does, and judge every 0.5 s.
// node follow.mjs SCORE [--mode run|practice|both] [--flip] [--tags a,b] [--out results.json] [--par N --part k]
//   SCORE: "truth" (the ASAP MusicXML, pages as rendered) or a folder of readings (omr/VARIANT/<tag>.mxl)
// A judgment is right when the follower's bar (mapped to the true score) is within one bar of the bar being played.
import { trillRuns as TRILLS } from "./trills.mjs";
import fs from "node:fs";
const { cached, code, packFrames, unpackFrames, fastEngine } = await import("./cache.mjs"); const ENG = fastEngine(process.env.ENGINE || "/home/user/scoreatlas/engine");
const { shifter: SHIFTER, guessKey: GUESSKEY } = await import("../nadd2/clefshift.mjs");
const { feat: FEATF } = await import("../nadd2/feat.mjs");
const { NoteMatcher: FreshMatcher } = await import(ENG + "/notematch.js");
import path from "node:path";
const { readScore, keepParts, suggestParts, playOrder } = await import(ENG + "/score.js");
const { scoreSection: scoreSection0, SCORE_SETTINGS } = await import(ENG + "/scorelesson.js");
// the repo engine takes the tempo as a setting (the lab engines read TSCALE): pass it on
const scoreSection = (sc, st) => { const sec = (() => { const set = { ...SCORE_SETTINGS, ...(st || {}), tempoScale: Number(process.env.TSCALE || 1) }; return cached("sec", [JSON.stringify(sc), JSON.stringify(set), code(ENG, ["scorelesson.js", "synth.js", "features.js", "fft.js", "score.js", "follower.js", "notes.js"])], () => scoreSection0(sc, set)); })(); if (process.env.ONEORDER) sec.order = Int16Array.from(playOrder(sc)); return sec; }; // ONEORDER: as app.js addScore (the one follower's bars and copies need it)
const { Follower, FOLLOW_SETTINGS } = await import(ENG + "/follower.js");
// FS='{"checkEvery":0.25,"score":{"goodRatio":0.65}}': settings over FOLLOW_SETTINGS (objects merged one level deep)
const FS = process.env.FS ? JSON.parse(process.env.FS) : null;
// VOTE="0.98,1.02" (lab, 2026-12-23): more followers at these tempos beside the first, and the place most of them name is shown (engine/voters.js); VCOUPLE=1: the others are told every page shown; VFIRST=1: no two agree -> back to the first
const TRK = [], EVI = process.env.EV ? (await import("./evid.mjs")).evid : null; // (EV=1: what speaks for each follower's place, ab/evid.mjs)
const VOTE = process.env.VOTE ? process.env.VOTE.split(/[,_]/).map(Number) : null, VM = VOTE ? await import(process.env.ENGINE + "/voters.js") : null; let VL = null;
// how the voters differ besides their tempo (written down by prov.mjs: process.env.VWIN, process.env.VOFF): VWIN=2_3_2_3 the seconds of notes each lines up, VOFF=.25_.5 how much older the notes are that each goes by, VBAG=4 each leaves out another 4th of the notes
const vl = (k, i) => (process.env[k] ? +process.env[k].split("_")[i - 1] : 0), vset = (st, i) => (vl("VWIN", i) ? { ...st, notes: { ...st.notes, match: { ...(st.notes.match || {}), window: vl("VWIN", i) } } } : st);
const vhear = (F, i, q, upTo) => { const up = upTo - vl("VOFF", i), n = +process.env.VBAG || 0; F.hearNotes(q.filter((x) => x.t <= up && !(n && (Math.round(x.t * 1000) + x.midi) % n === i % n)), up); };
const SETTINGS = FS ? Object.fromEntries(Object.entries({ ...FOLLOW_SETTINGS, ...FS }).map(([k, v]) => [k, FS[k] && typeof FS[k] === "object" && FOLLOW_SETTINGS[k] && typeof FOLLOW_SETTINGS[k] === "object" ? { ...FOLLOW_SETTINGS[k], ...FS[k] } : v])) : FOLLOW_SETTINGS;
const { FeatureExtractor } = await import(ENG + "/features.js");
// ONE=1 (one follower, stage 2): OneBelief + OneShow (from ONEREPO, default onef/one: dropped from the app on 2026-12-22) run on the follower's own evidence
// and the judged bar/page are theirs. ONEJ / SHOWJ: their settings as JSON.
const ONEON = !!process.env.ONE, ONEREPO = process.env.ONEREPO || "../onef/one";
const CL = process.env.CLEFPUB ? await import("/tmp/claude-0/s/336006528899/scratchpad/wtclef/engine/clefs.js") : null, FM = process.env.CLEFPUB ? await import(process.env.FMENG || "/home/user/scoreatlas/engine/score.js") : null;
const TRILLM = process.env.TRILLPUB ? await import("../nadd2/ltr/engine/learntrills.js") : null;
const BARM = process.env.BARPUB ? await import(process.env.LBMOD || "../nadd2/lb2/engine/learnbars.js") : null;
const XT2 = process.env.XT ? await import("../nadd2/xplace.mjs") : null;
// TOUCH={...} (lab, with LBMOD=nadd2/lb4): bars read mostly right retouched from playing (touchFixes), these settings over BAR_SETTINGS
const TOUCHCFG = process.env.TOUCH ? { ...BARM.BAR_SETTINGS, touch: true, ...JSON.parse(process.env.TOUCH) } : null;
const PAIR = process.env.OREAD ? (await import("../nadd2/pairup.mjs")).pairUp : null;
const BADM = process.env.BADPUB ? await import("../nadd2/badbars.mjs") : null;
const { OneBelief } = await import(ONEREPO + "/onebelief.js");
const { OneShow } = await import(ONEREPO + "/oneshow.js");
const { OneShadow } = process.env.ONESHADOW ? await import(ONEREPO + "/oneshadow.js") : {}; let SH = null;
const { Belief } = await import(ENG + "/belief.js");
const { NoteBelief } = await import(ENG + "/notebelief.js");
const ONEJ = process.env.ONEJ ? JSON.parse(process.env.ONEJ) : {}, SHOWJ = process.env.SHOWJ ? JSON.parse(process.env.SHOWJ) : { sure: 0, leave: 0.4, dwellNear: 0, dwellFar: 0 };
let CUR = null; // { fol, one, show, shown, pending }
if (ONEON) {
  // TH=w (lab): while today's follower is sure, the one follower's places within a bar of its bar get w times the belief
  const thHint = (C, B) => { const fol = C.fol; if (!(fol.status === "following" && !fol.unsure)) { if (!process.env.THP || !(fol.page >= 1)) return false; const wp = +process.env.THP, { M, T } = B; let z = 0; for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) { const k = t * M + c; if (B.page[c] === fol.page) B.b[k] *= wp; z += B.b[k]; } if (z > 0) for (let k = 0; k < B.b.length; k++) B.b[k] /= z; return true; } const L = fol.lesson, se = fol.searcher, bar = L.measure[fol.position]; if (!(bar >= 0)) return false;
    if (!C.thBar) { C.thBar = new Int32Array(B.M); for (let c = 0; c < B.M; c++) C.thBar[c] = L.measure[se.endFrame[c]]; }
    const w = +process.env.TH, { M, T } = B; let z = 0; for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) { const k = t * M + c, m = C.thBar[c]; if (m >= 0 && Math.abs(m - bar) <= 1) B.b[k] *= w; z += B.b[k]; } if (z > 0) for (let k = 0; k < B.b.length; k++) B.b[k] /= z; return true; };
  const ou = Belief.prototype.update;
  Belief.prototype.update = function (row, background) {
    const frames = this.played0, r = ou.call(this, row, background);
    if (CUR && this === CUR.fol.belief) { const pn = CUR.pending; if (pn && process.env.NLAG && CUR.fol.lastTime !== undefined) pn.lag = Math.max(0, (CUR.fol.lastTime - pn.upTo) * 50); let est = CUR.one.update({ frames, row, background, notes: pn }); if (process.env.TH && thHint(CUR, CUR.one)) est = CUR.one.estimate(); CUR.pending = null; CUR.tU = CUR.fol.lastTime ?? 0; CUR.tempo = est ? est.tempo : 1;
      if (CUR.two) { let est2 = CUR.two.update({ frames, row, background, notes: pn }); if (process.env.TH && thHint(CUR, CUR.two)) est2 = CUR.two.estimate(); const sh = CUR.show.step(CUR.fol.lastTime ?? 0, est2); if (process.env.SHARPOVR && est && est.conf >= +process.env.SHARPOVR && CUR.one.page[est.coarse] !== sh.page && (!process.env.SHARPPAUSE || ((CUR.fol.lastTime ?? 0) - (CUR.pauseT ?? -1e9)) <= +process.env.SHARPPAUSE) && (!process.env.SHARPSOFT || (() => { const P = CUR.one.page[est.coarse]; let m = 0; for (let c = 0; c < CUR.two.pm.length; c++) if (CUR.two.page[c] === P) m += CUR.two.pm[c]; return m >= +process.env.SHARPSOFT; })())) { const pg = CUR.one.page[est.coarse], tt = CUR.fol.lastTime ?? 0; if (CUR.sharpPg !== pg) { CUR.sharpPg = pg; CUR.sharpT = tt; } if (tt - CUR.sharpT >= +(process.env.SHARPDWELL || 0) - 1e-9) { CUR.show.flipped(pg); sh.page = CUR.show.page; CUR.sharpPg = -1; } } else CUR.sharpPg = -1; if (process.env.AGREE && (() => { const tt = CUR.fol.lastTime ?? 0, af = process.env.AGREEFLIP; if (!af) return true; const ft = CUR.flipT ?? -1e9; return af === 'pause' ? !(ft > (CUR.pauseT ?? -1e9)) : tt - ft > +af; })()) { const [x, d] = process.env.AGREE.split(',').map(Number), tt = CUR.fol.lastTime ?? 0; const sm = CUR.one.pageMass(), fm = CUR.two.pageMass(); if ((sm.get(sh.page) || 0) < x) { let bp = sh.page, bv = (fm.get(sh.page) || 0) * (sm.get(sh.page) || 0); for (const [pp, w] of sm) { const v = w * (fm.get(pp) || 0); if (v > bv) { bv = v; bp = pp; } } if (bp !== sh.page && process.env.AGREECOPY && CUR.agLinks && CUR.agLinks.has(sh.page + ',' + bp)) bp = sh.page; if (bp !== sh.page && process.env.AGBAR && est) { const f0 = CUR.fol.searcher.endFrame[est.coarse], mm = CUR.fol.lesson.measure[f0], bl = barLinks(CUR.fol, CUR.fol.lesson).get(mm); if (bl && bl.has(sh.page)) { const tt2 = CUR.fol.lastTime ?? 0, D = +(process.env.AGBARD || 0), sp = CUR.one.page[est.coarse]; if (CUR.agbP !== sp || !(est.conf >= 0.99)) { CUR.agbP = est.conf >= 0.99 ? sp : -1; CUR.agbT = tt2; } if (!(D > 0 && CUR.agbP === sp && tt2 - CUR.agbT >= D)) bp = sh.page; } else CUR.agbP = -1; } if (bp !== sh.page) { if (CUR.agP !== bp) { CUR.agP = bp; CUR.agT = tt; } if (tt - CUR.agT >= d - 1e-9) { CUR.show.flipped(bp); sh.page = CUR.show.page; CUR.agP = -1; } } else CUR.agP = -1; } else CUR.agP = -1; } const B = CUR.one, pm = B.pm; let top = -1; for (let c = 0; c < B.M; c++) if (B.page[c] === sh.page && (top < 0 || pm[c] > pm[top])) top = c; CUR.shown = { ...sh, coarse: top, sure: top >= 0 }; CUR.one.setPage(sh.page); CUR.two.setPage(sh.page); }
      else { CUR.shown = CUR.show.step(CUR.fol.lastTime ?? 0, est); if (CUR.shown) CUR.one.setPage(CUR.shown.page); } }
    return r;
  };
  const oh = NoteBelief.prototype.hear;
  NoteBelief.prototype.hear = function (...a) { const ok = oh.apply(this, a); if (CUR && ok && this.cost) CUR.pending = { row: Float64Array.from(this.cost), lowest: this.low, upTo: a[1] }; return ok; };
  const orr = Belief.prototype.restart;
  Belief.prototype.restart = function (flip) { if (CUR && !flip && this === CUR.fol.belief) { CUR.one.pause(); if (CUR.two) CUR.two.pause(); CUR.pauseT = CUR.fol.lastTime ?? 0; } return orr.call(this, flip); };
}
const { playedPace, nextScale, TEMPO_SETTINGS } = await import(ENG + "/tempo.js");
const OPEN = { ...TEMPO_SETTINGS, minShare: 0 }; // tt2 (lab): the measure with the share guard off, for the agreement rule // the app's tempo measure (1.2.3), for --selftempo
import { compare } from "./omrcmp.mjs";
import { tempoMap } from "../owner/tools/tmapcore.mjs"; // --selfmap (lab)

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ASAP = path.join(HERE, "../asap");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SCORE = args[0];
const MODE = opt("--mode", "both");

// far copy links for the one follower (as onef/copies.mjs): exact (true) for the sharp belief, passage (false) for the soft
const COPYCACHE = new WeakMap();
function copyGroups(fol, lesson) {
  if (COPYCACHE.has(lesson)) return COPYCACHE.get(lesson);
  const ms = fol.lesson.measure, frameOf = new Map(), mn = +(process.env.COPYMIN || 120);
  for (let f = 0; f < ms.length; f++) if (ms[f] >= 0 && !frameOf.has(ms[f])) frameOf.set(ms[f], f);
  const meas = [...frameOf.keys()].sort((a, b) => a - b), out = {};
  for (const [key, level] of [["t", true], ["f", false]]) { const g = {}; let n = 0;
    for (const a of meas) for (const b of meas) if (b - a >= mn && fol.copyOf(frameOf.get(a), frameOf.get(b), level)) { (g[a] ||= []).push(b); (g[b] ||= []).push(a); n++; }
    out[key] = n ? g : null; if (process.env.CPDBG) console.error('copyGroups', key, n); }
  COPYCACHE.set(lesson, out); return out;
}

const LINKCACHE = new WeakMap();
const BARCACHE = new Map();
function barLinks(fol, lesson) {
  if (BARCACHE.has(lesson)) return BARCACHE.get(lesson);
  const L = fol.lesson, ms = L.measure, frameOf = new Map(), mn = +(process.env.AGMIN || 4), lv = process.env.AGLEVEL === "true" ? true : process.env.AGLEVEL === "bar" ? "bar" : false;
  for (let f = 0; f < ms.length; f++) if (ms[f] >= 0 && !frameOf.has(ms[f])) frameOf.set(ms[f], f);
  const meas = [...frameOf.keys()].sort((a, b) => a - b), out = new Map();
  for (const a of meas) for (const b of meas) if (Math.abs(b - a) >= mn) { const fa = frameOf.get(a), fb = frameOf.get(b), pa = L.pageAt[fa], pb = L.pageAt[fb]; if (pa !== pb && fol.copyOf(fa, fb, lv)) { if (!out.has(a)) out.set(a, new Set()); out.get(a).add(pb); } }
  BARCACHE.set(lesson, out); return out;
}
function pageLinks(fol, lesson) {
  if (LINKCACHE.has(lesson)) return LINKCACHE.get(lesson);
  const L = fol.lesson, ms = L.measure, frameOf = new Map(), mn = +(process.env.AGMIN || 4), lv = process.env.AGLEVEL === "true" ? true : process.env.AGLEVEL === "bar" ? "bar" : false;
  for (let f = 0; f < ms.length; f++) if (ms[f] >= 0 && !frameOf.has(ms[f])) frameOf.set(ms[f], f);
  const meas = [...frameOf.keys()].sort((a, b) => a - b), set = new Set();
  for (const a of meas) for (const b of meas) if (b - a >= mn) { const fa = frameOf.get(a), fb = frameOf.get(b), pa = L.pageAt[fa], pb = L.pageAt[fb]; if (pa !== pb && fol.copyOf(fa, fb, lv)) { set.add(pa + "," + pb); set.add(pb + "," + pa); } }
  LINKCACHE.set(lesson, set); return set;
}
const FLIP = args.includes("--flip");
const DEBUG = args.includes("--debug");
const GAPNOISE = +opt("--gapnoise", 2e-4);
const NOTES = opt("--notes"), LAT = +(process.env.LATS || opt("--lat", 0.6)); // (LATS: seconds between a note and its arrival at the follower; the iPad: 0.15 trimmed + 0.4 a listen)
const perfs = JSON.parse(fs.readFileSync(path.join(HERE, "perfs.json"), "utf8"));
const ann = JSON.parse(fs.readFileSync(path.join(HERE, "ann.json"), "utf8"));
let tags = perfs.map((p) => p.folder.replace(/\//g, "_"));
if (opt("--tags")) tags = opt("--tags").split(",");
const par = +opt("--par", 1), part = +opt("--part", 0);
tags = tags.filter((_, i) => i % par === part);

// --- audio ---
function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, rate = 22050, bits = 16, ch = 1, data = null;
  while (p < b.length) {
    const id = b.toString("ascii", p, p + 4), len = b.readUInt32LE(p + 4);
    if (id === "fmt ") { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
    if (id === "data") { data = b.subarray(p + 8, p + 8 + len); break; }
    p += 8 + len + (len & 1);
  }
  const n = data.length / 2 / ch, s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = data.readInt16LE(i * 2 * ch) / 32768;
  return { rate, samples: s };
}
const features = (samples, rate) => cached("frames", [samples, rate, code(ENG, ["features.js", "fft.js"]), ...(process.env.SND || process.env.NOTECLEAR ? ["1" + process.env.SND + "," + process.env.NOTECLEAR] : [])], () => features0(samples, rate), packFrames, unpackFrames);
function features0(samples, rate) {
  const frames = [];
  // SND="clip=12,fan=10,hum=20,low=30": loudest passages 12 dB over what the microphone can take (cut off), a fan or air conditioner 10 dB below the playing (brown noise), mains hum 20 dB below, playing 30 dB quieter into a microphone with 16 bits and its own hiss
  if (process.env.SND) { const Q = Object.fromEntries(process.env.SND.split(/[,+]/).map((x) => x.split("="))), x = Float32Array.from(samples), n = x.length; let e = 0, top = 0; for (const v of x) { e += v * v; top = Math.max(top, Math.abs(v)); } const rms = Math.sqrt(e / n), db = (d) => 10 ** (-d / 20), R = rng("noise"), add = (f, d) => { const y = new Float32Array(n); let q = 0; for (let i = 0; i < n; i++) { y[i] = f(i); q += y[i] ** 2; } const g = rms * db(d) / Math.sqrt(q / n); for (let i = Math.round(n * (+Q.late || 0) / 100); i < n; i++) x[i] += g * y[i]; };
    if (Q.fan) { let b = 0; add(() => (b = 0.985 * b + (2 * R() - 1)), +Q.fan); } if (Q.hum) add((i) => [1, .7, .5, .35, .2, .15].reduce((a, w, h) => a + w * Math.sin(2 * Math.PI * 60 * (h + 1) * i / rate), 0), +Q.hum);
    if (+Q.hall) { // a big room: hall=2.5 the seconds its echo takes to die away (60 dB), drr=0 the playing itself that many dB above the echo; eight delay lines feeding each other, the highs dying sooner
      const L = [1123, 1381, 1663, 1949, 2281, 2609, 2963, 3331].map((l) => Math.round(l * rate / 22050)), B = L.map((l) => new Float64Array(l)), G = L.map((l) => 10 ** (-3 * l / (+Q.hall * rate))), P = L.map(() => 0), Z = L.map(() => 0), w = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0, v = 0; const o = L.map((l, k) => { const y = B[k][P[k]]; Z[k] += 0.7 * (y - Z[k]); s += Z[k]; v += (k & 1 ? -1 : 1) * Z[k]; return Z[k]; }); w[i] = v; for (let k = 0; k < 8; k++) { B[k][P[k]] = x[i] + G[k] * (o[k] - s / 4); if (++P[k] === L[k]) P[k] = 0; } }
      let a = 0, b = 0; for (let i = 0; i < n; i++) { a += x[i] ** 2; b += w[i] ** 2; } const g = Math.sqrt(a / b) * 10 ** (-(+Q.drr || 0) / 20); let m = 0; for (let i = 0; i < n; i++) { x[i] += g * w[i]; m = Math.max(m, Math.abs(x[i])); } if (m > 1) for (let i = 0; i < n; i++) x[i] /= m; }
    if (Q.clip) { const g = 10 ** (Q.clip / 20) / top; for (let i = 0; i < n; i++) x[i] = Math.max(-1, Math.min(1, x[i] * g)); } if (Q.low) { const g = 0.1 / rms * db(+Q.low); for (let i = 0; i < n; i++) x[i] = Math.round((x[i] * g + 1e-4 * (2 * R() - 1)) * 32768) / 32768; } samples = x; }
  const fx = new FeatureExtractor(rate, (f) => frames.push(f));
  for (let i = 0; i < samples.length; i += 1024) fx.push(samples.subarray(i, i + 1024));
  return frames;
}
// a seeded random number generator (the same excerpts every run)
function rng(seed) { let s = 0; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// --- truth: the bar being played at time t (ASAP downbeats and their score bars) ---
function truthOf(p) {
  const a = ann[p.midi_performance];
  const db = a.performance_downbeats, map = a.downbeats_score_map;
  const bars = map.map((v) => (typeof v === "number" ? v : parseInt(String(v).split("-")[0], 10)));
  return { db, bars, at: (t) => { if (t < db[0]) return -1; let lo = 0, hi = db.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (db[m] <= t) lo = m; else hi = m - 1; } return bars[lo]; } };
}

// --- the score, as the app would make it ---
function scoreFor(tag, p) {
  const print = JSON.parse(fs.readFileSync(path.join(HERE, process.env.PAGESET || "mu6", tag + ".pages.json"), "utf8")), printed = (i) => print.pageOf[i] || print.pages; // the page a true bar is printed on (mu6pages.py)
  if (SCORE.startsWith("truth:")) {
    // the true notes, laid out on the pages of a reading (so page flips match that reading's pages)
    const s = readScore(fs.readFileSync(path.join(ASAP, p.xml_score)));
    const file = path.join(SCORE.slice(6), tag + ".mxl");
    if (!fs.existsSync(file)) return null;
    const full = readScore(fs.readFileSync(file));
    const { t2r, r2t } = compare(s, full);
    const pageOf = s.measures.map((_, i) => { const r = t2r[i] >= 0 ? t2r[i] : r2t.findIndex((t) => t >= i); return r >= 0 ? full.measures[r].page : 1; });
    s.measures.forEach((m, i) => { m.page = pageOf[i]; });
    s.pages = Math.max(...pageOf);
    return { score: s, toTruth: (i) => i, pageOfTruth: (i) => pageOf[i] || s.pages };
  }
  if (SCORE === "truth") {
    const s = readScore(fs.readFileSync(path.join(ASAP, p.xml_score)));
    s.measures.forEach((m, i) => { m.page = printed(i); });
    s.pages = print.pages;
    return { score: s, toTruth: (i) => i, pageOfTruth: printed };
  }
  const file = path.join(SCORE, tag + ".mxl");
  if (!fs.existsSync(file)) return null;
  const full = readScore(fs.readFileSync(file));
  const score = keepParts(full, suggestParts(full.parts).mine);
  const T = readScore(fs.readFileSync(path.join(ASAP, p.xml_score)));
  const { r2t } = compare(T, score);
  return { score, toTruth: (i) => (i >= 0 && i < r2t.length ? r2t[i] : -1), pageOfTruth: printed };
}

// excerpts for practice: K stretches of 12-35 s starting on downbeats
let PRACBARS = null;
function excerpts(tag, tr, dur) {
  const R = rng(tag + (process.env.EXSEED || "")), out = []; // EXSEED (lab): other stretches of the same recordings
  // PRACFIX (lab): practicing the misread passages: every excerpt starts 0-3 bars before a bar with a misread clef, 10 of them, 8-16 s
  if (process.env.PRACFIX) { if (!PRACBARS || !PRACBARS.size) return []; const c = tr.db.filter((t) => { const b = tr.at(t); return [0, 1, 2, 3].some((k) => PRACBARS.has(b + k)); }); for (let k = 0; k < 10 && c.length; k++) { const t0 = c[Math.floor(R() * c.length)], len = 8 + 8 * R(); if (t0 + len <= tr.db[tr.db.length - 1]) out.push({ t0, t1: t0 + len }); } return out; }
  // --short: the way people practice (restarts every 4-15 s, more of them)
  const SHORT = args.includes("--short");
  // --loops: practicing a passage: play 5-15 s, then (2 times in 3) go back to a downbeat 3-12 s before where they
  // stopped and play again, else start somewhere new
  if (args.includes("--loops")) {
    const K = Math.max(8, Math.min(20, Math.round(dur / 12))), last = tr.db[tr.db.length - 1];
    let prevEnd = null;
    for (let k = 0; k < K; k++) {
      const len = 5 + 10 * R();
      let cands = tr.db.filter((t) => t + len <= last);
      if (prevEnd !== null && R() < 0.67) {
        const back = 3 + 9 * R(), near = cands.filter((t) => t <= prevEnd - 1 && t >= prevEnd - back - 2);
        if (near.length) cands = [near.reduce((a, t) => (Math.abs(t - (prevEnd - back)) < Math.abs(a - (prevEnd - back)) ? t : a), near[0])];
      }
      if (!cands.length) break;
      const t0 = cands[Math.floor(R() * cands.length)];
      out.push({ t0, t1: t0 + len });
      prevEnd = t0 + len;
    }
    return out;
  }
  const K = SHORT ? Math.max(6, Math.min(16, Math.round(dur / 15))) : Math.max(3, Math.min(8, Math.round(dur / 35)));
  // --tops P: each excerpt after the first goes back to the piece's first downbeat with probability P (the owner's EOA
  // practice: 45% of restarts went to the very top); a separate random stream, so the other excerpts stay the same
  const ti = args.indexOf("--tops"), TOPS = ti >= 0 ? Number(args[ti + 1]) : 0, RT = rng(tag + "|tops");
  const ri = args.indexOf("--reps"), REPS = ri >= 0 ? Number(args[ri + 1]) : 0, RP = rng(tag + "|reps");
  for (let k = 0; k < K; k++) {
    const len = SHORT ? 4 + 11 * R() : 12 + 23 * R();
    const cands = tr.db.filter((t) => t + len <= tr.db[tr.db.length - 1]);
    if (!cands.length) break;
    let t0 = cands[Math.floor(R() * cands.length)];
    if (TOPS > 0 && k > 0 && RT() < TOPS) t0 = tr.db[0];
    // --reps P: practicing a passage again: with probability P the excerpt starts where an earlier one started (the
    // owner's memos: 28% (Schumann) to 53% (EOA) of restarts land within 2 bars of an earlier restart); separate stream
    if (REPS > 0 && k > 0 && RP() < REPS) { const e = out[Math.floor(RP() * out.length)]; if (e.t0 + len <= tr.db[tr.db.length - 1]) t0 = e.t0; }
    out.push({ t0, t1: t0 + len });
  }
  return out;
}

function run(tag) {
  const p = perfs.find((x) => x.folder.replace(/\//g, "_") === tag);
  const tr = truthOf(p);
  const S = scoreFor(tag, p);
  // XT=1 (roadmap of 2026-12-22, item 1; needs ENGINE=../nadd2/xpos/engine, whose reader keeps where each note is printed): bars read longer than the
  // time signature get their notes' times from where they are printed instead of the read lengths squeezed into the bar
  if (process.env.XT && S && !SCORE.startsWith("truth")) { const { meter } = FM.fitMeters(S.score); let nb = 0; S.score = { ...S.score, measures: S.score.measures.map((m, r) => { const q = meter[r]; if (!q || !(m.quarters > q + 0.01)) return m; const at = XT2.place(m, XT2.power(m, q, 1)); if (!at) return m; nb++; const k = Math.min(1, q / m.quarters); return { ...m, quarters: q, notes: m.notes.map((n, i) => ({ ...n, start: at[i], length: Math.max(0.05, Math.min(n.length * k, q - at[i])) })) }; }) }; console.error("XT", tag, "bars placed", nb, "of", S.score.measures.length); }
  // CLEFPUB=1 (roadmap 2): clefs put right as the app would (engine/clefs.js), from other pianists' recordings; FIXBARS: the true bars touched
  if (process.env.CLEFPUB && S) { const f = path.join(HERE, "../nadd2/pub", tag + ".json"); if (fs.existsSync(f)) { const U = CL.clefUnits(FM.fitMeters(S.score).score), t2 = new Map(); for (let r = 0; r < S.score.measures.length; r++) { const t = S.toTruth(r); if (t >= 0 && !t2.has(t)) t2.set(t, r); } let ev = {}; for (const q of JSON.parse(fs.readFileSync(f, "utf8"))) { const sp = []; for (let i = 0; i + 1 < q.db.length; i++) { const r = t2.get(q.bars[i]); if (r !== undefined) sp.push({ measure: r, a: q.db[i], b: q.db[i + 1] }); } ev = CL.addClefEvidence(ev, U, sp, q.notes.filter((n) => n[2] >= 15).map((n) => ({ t: n[0], midi: n[1] }))); }
    const { fixes } = CL.clefFixes(U, ev); S.fixed = new Set(fixes.map((x) => S.toTruth(x.measure))); if (process.env.CLEFPUB === "1") S.score = CL.applyClefs(S.score, fixes); console.error("CLEFPUB", tag, "half-bars", fixes.length); } }
  // BARPUB=0|1 (roadmap 3): the app's own module (engine/learnbars.js), after the clefs; S.fixed: the true bars learned, either way
  if (process.env.BARPUB && S) { const f = path.join(HERE, "../nadd2/pub", tag + ".json"); S.fixed = new Set(); if (fs.existsSync(f)) { const B = BARM, ms = S.score.measures, t3 = new Map(); for (let r = 0; r < ms.length; r++) { const t = S.toTruth(r); if (t >= 0 && !t3.has(t)) t3.set(t, r); } let ev = {}; const base = FM.fitMeters(S.score).score; const QS = JSON.parse(fs.readFileSync(f, "utf8")); for (let qi = 0; qi < QS.length; qi++) { const q = QS[qi], of = path.join(HERE, `${process.env.OWNDIR || "../nadd2/pubown"}/${tag}.${qi}.json`); if (!fs.existsSync(of)) continue; const sp = JSON.parse(fs.readFileSync(of, "utf8")).spans; ev = B.addBarEvidence(ev, base, sp, q.notes.filter((n) => n[2] >= 15).map((n) => ({ t: n[0], midi: n[1] })), TOUCHCFG || B.BAR_SETTINGS); } const fixes = B.barFixes(base, ev, null, TOUCHCFG || B.BAR_SETTINGS), nb0 = fixes.length; if (TOUCHCFG) fixes.push(...B.touchFixes(base, ev, new Set(fixes.map((x) => x.measure)), TOUCHCFG)); for (const x of fixes) S.fixed.add(S.toTruth(x.measure)); S.fixed.delete(-1); if (process.env.BARPUB === "1") S.score = B.applyBars(S.score, fixes); console.error("BARPUB", tag, "bars learned", nb0, "touched", fixes.length - nb0); } }
  // TRILLPUB=0|1: trills the reader left out, learned from the same recordings (engine/learntrills.js), after the clefs and bars; S.fixed: the true bars that got one, either way
  if (process.env.TRILLPUB && S) { const f = path.join(HERE, "../nadd2/pub", tag + ".json"); S.fixed = new Set(); if (fs.existsSync(f)) { const TM = TRILLM, base = FM.fitMeters(S.score).score; let ev = {}; JSON.parse(fs.readFileSync(f, "utf8")).forEach((q, qi) => { const of = path.join(HERE, `${process.env.OWNDIR || "../nadd2/pubown"}/${tag}.${qi}.json`); if (fs.existsSync(of)) ev = TM.addTrillEvidence(ev, base, JSON.parse(fs.readFileSync(of, "utf8")).spans, q.notes.filter((n) => n[2] >= 15).map((n) => ({ t: n[0], midi: n[1] }))); }); const fixes = ev.h ? TM.trillFixes(base, ev) : []; for (const x of fixes) S.fixed.add(S.toTruth(x.measure)); S.fixed.delete(-1); if (process.env.TRILLPUB === "1" && fixes.length) S.score = TM.applyTrills(base, fixes); console.error("TRILLPUB", tag, "trills learned", fixes.length, "notes", base.measures.reduce((n, m) => n + m.notes.length, 0), "->", S.score.measures.reduce((n, m) => n + m.notes.length, 0)); } }
  // BADPUB=0|1|full (roadmap 3): badly read bars learned between well-read ones from other pianists' recordings (nadd2/badbars.mjs), after the clefs; full: the true notes in the same bars
  if (process.env.BADPUB && S) { const f = path.join(HERE, "../nadd2/pub", tag + ".json"); S.fixed = new Set(); if (fs.existsSync(f)) { const B = BADM, ms = S.score.measures, t3 = new Map(); for (let r = 0; r < ms.length; r++) { const t = S.toTruth(r); if (t >= 0 && !t3.has(t)) t3.set(t, r); } const L = B.learnBad(ms, JSON.parse(fs.readFileSync(f, "utf8")).map((q) => { const sp = []; for (let i = 0; i + 1 < q.db.length; i++) { const r = t3.get(q.bars[i]); if (r !== undefined) sp.push({ r, a: q.db[i], b: q.db[i + 1] }); } return { spans: sp, notes: q.notes }; }), process.env.BADCFG ? JSON.parse(process.env.BADCFG) : {}); for (const r of L.keys()) S.fixed.add(S.toTruth(r)); S.fixed.delete(-1); if (process.env.BADPUB === "full") { const TS = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))); for (const [r, x] of L) { const t = S.toTruth(r); if (t >= 0 && TS.measures[t]) x.notes = TS.measures[t].notes.map((n) => ({ midi: n.midi, start: n.start, length: n.length })); } } if (process.env.BADPUB !== "0") B.applyBad(ms, L); console.error("BADPUB", tag, "bars learned", L.size); } }
  // CLEFOR=1 (lab ceiling, roadmap 2): each bar's staff read in the wrong clef put right, by the true notes
  if (process.env.CLEFOR && S && !SCORE.startsWith("truth")) { const TT = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))), ms = S.score.measures, pcs = new Map(); for (const m of TT.measures) for (const n of m.notes) pcs.set(n.midi % 12, (pcs.get(n.midi % 12) || 0) + 1); const sh = SHIFTER(GUESSKEY(pcs)); let nf = 0, nn = 0, na = 0;
    ms.forEach((m, r) => { const t = S.toTruth(r); if (t < 0) return; const W = new Set(); for (const x of [t - 1, t, t + 1]) if (TT.measures[x]) for (const n of TT.measures[x].notes) W.add(n.midi); for (const st of new Set(m.notes.map((n) => n.staff + "|" + n.part))) { const q = m.notes.filter((n) => n.staff + "|" + n.part === st); if (q.length < 3) continue; na++; const hit = (d) => q.filter((n) => W.has(d ? sh(n.midi, d) : n.midi)).length / q.length, h0 = hit(0); let b = 0, bh = h0; for (const d of [12, -12]) { const h = hit(d); if (h > bh) { bh = h; b = d; } } if (b && bh >= h0 + 0.3 && bh >= 0.5) { (S.fixed ||= new Set()).add(t); if (process.env.CLEFOR !== 'list') for (const n of q) n.midi = sh(n.midi, b); nf++; nn += q.length; } } });
    console.error("CLEFOR", tag, "staff-bars", na, "put right", nf, "notes", nn); }
  // NADDPUB=add|rep|del (lab, roadmap 2): the reading corrected from other pianists' recordings of the piece (nadd2/pub), as learned from a pianist's own sessions
  if (process.env.NADDPUB && S && SCORE !== "truth") { const f = path.join(HERE, "../nadd2/pub", tag + ".json"); if (fs.existsSync(f)) { const kind = process.env.NADDPUB, ms = S.score.measures, W = ms.map((m) => new Set(m.notes.map((n) => n.midi))), r4 = new Map(); for (let r = 0; r < ms.length; r++) { const t = S.toTruth(r); if (t >= 0 && !r4.has(t)) r4.set(t, r); }
    const passes = new Map(), heard = new Map(); for (const P of JSON.parse(fs.readFileSync(f, "utf8"))) { let k = 0; for (let i = 0; i + 1 < P.db.length; i++) { const a = P.db[i], b = P.db[i + 1], r = r4.get(P.bars[i]); while (k < P.notes.length && P.notes[k][0] < a) k++; if (r === undefined || (kind !== "full" && (b - a < 0.6 || W[r].size < 2))) continue; const at = new Map(); for (let j = k; j < P.notes.length && P.notes[j][0] < b - 0.15; j++) { const [t, m, v] = P.notes[j]; if (t < a + 0.0 || v < 20) continue; if (!at.has(m)) at.set(m, (t - a) / (b - a)); } let both = 0; for (const x of at.keys()) if (W[r].has(x)) both++; if (kind !== "full" && (both / W[r].size < 0.6 || both / at.size < 0.5)) continue; passes.set(r, (passes.get(r) || 0) + 1); if (!heard.has(r)) heard.set(r, new Map()); const H = heard.get(r); for (const [m, x] of at) { if (!H.has(m)) H.set(m, []); H.get(m).push(x); } } }
    let nA = 0, nD = 0; for (const [r, P] of passes) { if (P < 3) continue; const H = heard.get(r), nearW = new Set(W[r]); if (kind !== "full") for (const d of [-1, 1]) if (W[r + d]) for (const x of W[r + d]) nearW.add(x); const q = ms[r].quarters || 4, add = []; for (const [m, at] of H) { if (nearW.has(m) || at.length < Math.max(3, Math.ceil(0.6 * P))) continue; const o = [...at].sort((a, b) => a - b); add.push({ midi: m, at: Math.round(o[o.length >> 1] * q * 4) / 4 }); }
      if (kind !== "add") { const del = [...W[r]].filter((x) => !H.has(x) && (kind === "del" || kind === "full" || add.some((y) => Math.abs(y.midi - x) <= 2))); if (del.length) { ms[r].notes = ms[r].notes.filter((n) => !del.includes(n.midi)); nD += del.length; } }
      const part = ms[r].notes.length ? ms[r].notes[0].part : (S.score.parts && S.score.parts[0] ? S.score.parts[0].index ?? 0 : 0); for (const y of add) { ms[r].notes.push({ midi: y.midi, start: Math.min(y.at, Math.max(0, q - 0.25)), length: 0.5, measure: r, part, staff: y.midi >= 60 ? 1 : 2 }); nA++; } ms[r].notes.sort((x, y) => x.start - y.start || x.midi - y.midi); }
    console.error("NADDPUB", tag, "bars", passes.size, "of", ms.length, "added", nA, "taken out", nD); } }
  // OREAD=time|notes|both (roadmap of 2026-12-22, item 1, lab ceiling): bars read OMIN..OMAX right (F1 of the notes) get the true timing of
  // the notes read (time), the true notes at the times read (notes), or both
  if (process.env.OREAD && S && !SCORE.startsWith("truth")) { const TT = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))), ms = FM.fitMeters(S.score).score.measures, kind = process.env.OREAD, lo = +(process.env.OMIN ?? 0.5), hi = +(process.env.OMAX ?? 0.9); let nb = 0, nt = 0, nTr = 0; S.score = { ...S.score, measures: ms.map((m, r) => { const t = S.toTruth(r), T = t >= 0 && TT.measures[t]; if (!T || !T.notes.length || !m.notes.length) return m; nt++; const W = new Set(T.notes.map((n) => n.midi)), H = new Set(m.notes.map((n) => n.midi)); let k = 0; for (const x of W) if (H.has(x)) k++; const f = (2 * k) / (W.size + H.size); if (f < lo || f >= hi) return m; nb++;
      const q = m.quarters || 4, Q = T.quarters || 4, near = (list, midi, at) => list.filter((n) => n.midi === midi).sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at))[0], one = m.notes[0], mk = (n) => ({ ...n, measure: r, part: one.part, staff: n.midi >= 60 ? 1 : 2 });
      // (the bar keeps the length it was read with: the tempo learned for the piece, RATIOFROM, belongs to those lengths)
      const z = q / Q; if (kind === "both") return { ...m, notes: T.notes.map((n) => mk({ ...n, start: n.start * z, length: n.length * z })) };
      const pair = PAIR(m.notes, T.notes, z); // (each true note once: matching the nearest put repeated notes on one place)
      if (kind === "time") return { ...m, notes: m.notes.map((n) => { const y = pair.get(n); return y ? { ...n, start: y.start * z, length: y.length * z } : n; }).sort((a, b) => a.start - b.start || a.midi - b.midi) };
      // semi: notes read a semitone off put right; miss: true notes put in for which nothing stands; extra: notes that stand for nothing taken out; near: everything but a semitone (steps, octaves, thirds) put right
      // trill: only the trills of the true score written out: their quick notes put in, the notes read on those two pitches meanwhile taken out
      if (kind === "trill") { const runs = TRILLS(T.notes).filter((R) => R.filter((n) => m.notes.some((y) => y.midi === n.midi && Math.abs(y.start - n.start * z) < 0.06)).length < R.length / 2); /* (printed as notes and read: no trill sign) */ if (!runs.length) return m; nTr += runs.length; let ns = m.notes; for (const R of runs) { const a = R[0].start * z - 0.13, b = R.at(-1).start * z + 0.13, ps = new Set(R.map((n) => n.midi)); ns = ns.filter((n) => !(ps.has(n.midi) && n.start >= a && n.start <= b)); } return { ...m, notes: [...ns, ...runs.flat().map((n) => mk({ ...n, start: n.start * z, length: n.length * z }))].sort((x, y) => x.start - y.start || x.midi - y.midi) }; }
      if (["semi", "miss", "extra", "near"].includes(kind)) { const left = m.notes.filter((n) => !pair.has(n)), used = new Set(pair.values()), open = T.notes.filter((n) => !used.has(n)), sub = new Map(); const by = (ds) => { for (const u of left) { if (sub.has(u)) continue; const c = open.filter((v) => ds.includes(Math.abs(v.midi - u.midi))).sort((x, y) => Math.abs(x.start * z - u.start) - Math.abs(y.start * z - u.start))[0]; if (c) { sub.set(u, [c, ds[0] === 1]); open.splice(open.indexOf(c), 1); } } }; by([1]); by([2, 12, 3, 4, 5]);
        let ns = m.notes; if (kind === "extra") ns = ns.filter((n) => pair.has(n) || sub.has(n)); if (kind === "semi" || kind === "near") ns = ns.map((n) => (sub.has(n) && sub.get(n)[1] === (kind === "semi") ? { ...n, midi: sub.get(n)[0].midi } : n)); if (kind === "miss") ns = [...ns, ...open.map((n) => mk({ ...n, start: n.start * z, length: n.length * z }))]; return { ...m, notes: ns.sort((x, y) => x.start - y.start || x.midi - y.midi) }; }
      const back = new Map([...pair].map(([x, y]) => [y, x]));
      return { ...m, notes: T.notes.map((n) => { const at = (n.start * q) / Q, y = back.get(n); return y ? { ...y } : mk({ ...n, start: at, length: (n.length * q) / Q }); }).sort((a, b) => a.start - b.start || a.midi - b.midi) }; }) }; console.error("OREAD", kind, tag, "bars", nb, "of", nt, "trills", nTr); }
  // TMARKS=strip: no tempo marks at all (the true score's files hold playback tempos that aren't printed); TMARKS=true: the reading gets the true score's tempo changes
  if (process.env.TMARKS && S) { const strip = (sc) => ({ ...sc, measures: sc.measures.map((m) => (m.tempo ? { ...m, tempo: 0 } : m)) }); if (process.env.TMARKS === "strip") S.score = strip(S.score); else { const TT = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))); let cur = 0; const at = TT.measures.map((m) => (cur = m.tempo > 0 ? m.tempo : cur)); let last = 0; S.score = { ...S.score, measures: S.score.measures.map((m, r) => { const t = S.toTruth(r), w = t >= 0 ? at[t] : 0; if (!w || w === last) return { ...m, tempo: 0 }; last = w; return { ...m, tempo: w }; }) }; } console.error("TMARKS", tag, S.score.measures.filter((m) => m.tempo).length); }
  // LENOR=1 (lab ceiling): every bar as long as in the true score, times the usual ratio between the reading's bars and the true ones (so the tempo learned
  // for the piece still holds); the notes keep their place in the bar in proportion
  if (process.env.LENOR && S && !SCORE.startsWith("truth")) { const TT = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))), ms = FM.fitMeters(S.score).score.measures, Q = (r) => { const t = S.toTruth(r); return t >= 0 && TT.measures[t] ? TT.measures[t].quarters : 0; }; const rat = ms.map((m, r) => (Q(r) && m.quarters ? m.quarters / Q(r) : 0)).filter(Boolean).sort((x, y) => x - y), c = rat[rat.length >> 1] || 1; let off = 0; S.score = { ...S.score, measures: ms.map((m, r) => { if (!Q(r) || !m.quarters) return m; const q = Q(r) * c, k = q / m.quarters; if (Math.abs(k - 1) < 0.02) return m; off++; return { ...m, quarters: q, time: 0, notes: m.notes.map((n) => ({ ...n, start: n.start * k, length: n.length * k })) }; }) }; console.error("LENOR", tag, "bars", ms.length, "length put right", off, "ratio", c.toFixed(2)); }
  if (!S) return { tag, missing: true };
  const t0 = Date.now();
  const lesson = { version: 2, sections: [scoreSection(S.score)] };
  const L = { measure: lesson.sections[0].measure };
  const tLesson = Date.now() - t0;
  const { rate, samples } = readWav(path.join(HERE, opt("--audio", "audio"), tag + ".wav"));
  const out = { tag, lessonMs: tLesson };
  const perfNotes = NOTES ? JSON.parse(fs.readFileSync(path.join(NOTES, tag + ".json"), "utf8")) : null;
  const judgeRun = (frames, segs, flips, rec = null, noodles = []) => {
    // segs: [{ a, b, off }] stretches of the stream (seconds) where audio time = stream time - a + off
    let now = 0, k = 0;
    const fol = new Follower(lesson, { page: flips.length ? flips[0].page : 1, settings: SETTINGS });
    const V = VL ? [fol, ...(process.env.VSTRETCH ? VOTE.map((v) => ({ version: 2, sections: lesson.sections.map((s) => (s.fromScore ? VM.atTempo(s, v) : s)) })) : VL).map((l, i) => new Follower(l, { page: flips.length ? flips[0].page : 1, settings: vset(SETTINGS, i + 1) }))] : null; let lead = fol, vpage = fol.page; if (V && process.env.VSTAG) V.forEach((F, i) => { F.sinceLookup = i * +process.env.VSTAG; });
    const vshow = (pg) => { vpage = pg; if (process.env.VCOUPLE) for (const F of V) if (F !== lead && F.page !== pg) { F.page = pg; if (F.belief) F.belief.setPage(pg); if (F.noteBelief) F.noteBelief.setPage(pg); } };
    const vote = V && new VM.Vote([vpage]); if (V) for (const F of V) F.onTurn = (pg, why) => { if (F === lead) { if ((why !== "jump" && (vote.counts?.length !== 1 || vote.counts(F))) || (!vote.told && Math.abs(pg - vpage) < 2)) vshow(pg); } else if (process.env.VCOUPLE) F.page = vpage; }; // (a jump two or more pages away waits for the vote)
    SH = process.env.ONESHADOW ? new OneShadow(fol, flips.length ? flips[0].page : 1, process.env.SHJ ? JSON.parse(process.env.SHJ) : {}) : null;
    if (ONEON) { const one = new OneBelief(fol.searcher, fol.lesson, ONEJ), p0 = flips.length ? flips[0].page : 1; one.flip(p0); let two = null; if (process.env.ONE2J) { two = new OneBelief(fol.searcher, fol.lesson, JSON.parse(process.env.ONE2J)); two.flip(p0); } if (process.env.PCOPIES) { const g = copyGroups(fol, lesson); if (g.t) one.setCopies(g.t); if (two && g.f) two.setCopies(g.f); } CUR = { fol, one, two, show: new OneShow(two || one, p0, SHOWJ), shown: null, pending: null, agLinks: process.env.AGREECOPY ? pageLinks(fol, lesson) : null }; }
    const js = [];
    let next = 0, nextNote = 1, lastNote = 0;
    // the notes heard, on the stream's clock
    const sn = [];
    if (perfNotes) for (const sg of segs) for (const [t, midi, vel] of perfNotes) if (t >= sg.off && t < sg.off + (sg.b - sg.a)) sn.push({ t: sg.a + t - sg.off, midi, vel });
    // NOODLE (lab, 2026-12-21: "playing random stuff makes the follower go to random places"): another piece's notes heard
    for (const nd of noodles) if (nd.notes) for (const [t, midi, vel] of nd.notes) if (t >= nd.off && t < nd.off + (nd.b - nd.a)) sn.push({ t: nd.a + t - nd.off, midi, vel });
    const NZ = { moves: 0, far: 0, pageChanges: 0, ticks: 0, lastPage: null, inN: false, why: {} };
    if (noodles.length) { const mv = fol.moveTo.bind(fol); fol.moveTo = (j, why) => { const t = fol.lastTime ?? 0, nd = noodles.find((x) => t >= x.a && t < x.b + 1); if (nd) { NZ.moves++; const m0 = fol.lesson.measure[fol.position], m1 = fol.lesson.measure[j]; if (m0 >= 0 && m1 >= 0 && Math.abs(m1 - m0) > 4) { NZ.far++; const w = String(why).replace(/-(cont|copy)$/, ""); NZ.why[w] = (NZ.why[w] || 0) + 1; } } return mv(j, why); }; }
    // OHOLD=1 (lab, 2026-12-23, best case): a far move that leaves the right bar for a wrong one never happens
    if (process.env.OHOLD && segs.length > 1) { const mv3 = fol.moveTo.bind(fol); fol.moveTo = (j, why) => { const t = fol.lastTime ?? 0, sg = segs.find((x) => t >= x.a && t < x.b), tru = sg ? tr.at(t - sg.a + sg.off) : -1, m0 = fol.lesson.measure[fol.position], m1 = fol.lesson.measure[j], fr = m0 >= 0 ? S.toTruth(m0) : -1, to = m1 >= 0 ? S.toTruth(m1) : -1; if (fol.status === "following" && tru >= 0 && fr >= 0 && Math.abs(fr - tru) <= 1 && !(to >= 0 && Math.abs(to - tru) <= 1)) return; return mv3(j, why); }; }
    const nh0 = (f) => (f.noteHere ? +f.noteHere.cost.toFixed(3) : null);
    // MVLOG (lab, 2026-12-21): every move with what the follower knew when it made it, and whether it was right
    const NR = []; if (process.env.MVLOG && segs.length > 1) { const hn = fol.hearNotes.bind(fol); fol.hearNotes = (q, upTo) => { const r = hn(q, upTo); if (fol.noteEst) NR.push([+upTo.toFixed(2), +fol.noteEst.cost.toFixed(3), +fol.noteEst.mass.toFixed(3)]); fol.heardQ = q.map((x) => [+x.t.toFixed(2), x.midi]); if (process.env.MVQ && fol.noteHere) { const T = fol.lesson.measure, x = NR.at(-1); if (x) x.push(+fol.noteHere.cost.toFixed(3), +fol.noteHere.mass.toFixed(3), S.toTruth(T[fol.noteEst.frame]) + 1, S.toTruth(T[fol.position]) + 1); } if (NR.length > (process.env.MVQ ? 14 : 6)) NR.shift(); return r; }; }
    if (process.env.MVLOG && segs.length > 1) { const mv2 = fol.moveTo.bind(fol); fol.moveTo = (j, why) => { try { const t = fol.lastTime ?? 0, nd = noodles.find((x) => t >= x.a && t < x.b + 1), sg = segs.find((x) => t >= x.a && t < x.b), tru = sg ? tr.at(t - sg.a + sg.off) : -1, m0 = fol.lesson.measure[fol.position], m1 = fol.lesson.measure[j], to = m1 >= 0 ? S.toTruth(m1) : -1;
      let sr = null; const ls = fol.lastSearch; if (ls && ls.row) { let mn = Infinity; for (const c of ls.row) if (c < mn) mn = c; sr = +(mn / ls.background).toFixed(3); }
      const ne = fol.noteEst, nh = fol.noteHere;
      const fr = m0 >= 0 ? S.toTruth(m0) : -1; fs.appendFileSync(process.env.MVLOG, JSON.stringify({ tag, t: +t.toFixed(2), to, fr, ring: NR.slice(process.env.MVQ ? -14 : -4), ...(process.env.MVQ ? { cf: (() => { try { const { row } = fol.searchRecent(); return row ? [+fol.searcher.costNear(row, j, fol.frames.jump).toFixed(3), +fol.searcher.costNear(row, fol.position, fol.frames.jump).toFixed(3)] : null; } catch (e) { return null; } })(), hc: nh0(fol) } : {}), ...(process.env.MVQ ? { q: fol.heardQ } : {}), wasOk: fol.status === "following" && !fol.unsure && tru >= 0 && fr >= 0 && Math.abs(fr - tru) <= 1, nz: !!nd, sinceSeg: sg ? +(t - sg.a).toFixed(2) : null, why, st: fol.status, far: m0 >= 0 && m1 >= 0 && Math.abs(m1 - m0) > 4, pgCh: fol.pageAt[j] !== fol.page, tru, ok: tru >= 0 && to >= 0 && Math.abs(to - tru) <= 1, nc: ne ? +ne.cost.toFixed(3) : null, nm: ne ? +ne.mass.toFixed(3) : null, hm: nh ? +nh.mass.toFixed(3) : null, sr, rc: fol.typicalCost > 0 ? +(fol.recentCost / fol.typicalCost).toFixed(3) : null }) + "\n"); } catch (e) {} return mv2(j, why); }; }
    sn.sort((x, y) => x.t - y.t);
    let lo = 0;
    for (const f of frames) {
      now = f.time;
      while (k < flips.length && flips[k].t <= now) { if ((k > 0 && !process.env.NOFLIP) || FLIP) { fol.pianistTurned(flips[k].page); if (V) { for (const F of V) if (F !== fol) F.pianistTurned(flips[k].page); vpage = flips[k].page; vote.told?.([vpage]); } if (CUR) CUR.flipT = now; if (ONEON) { CUR.one.flip(flips[k].page); if (CUR.two) CUR.two.flip(flips[k].page); CUR.show.flipped(flips[k].page); if (CUR.shown) CUR.shown = { ...CUR.shown, page: flips[k].page }; } } k++; }
      fol.push(f);
      if (V) { for (const F of V) if (F !== fol) F.push(f); const r = vote.step(V, lead, vpage, (fol.clock || 0) / 50); lead = r.lead; if (r.page !== vpage) vshow(r.page); }
      if (perfNotes && (now >= nextNote || (process.env.HURRY && now >= lastNote + +(process.env.NB || 0.5) && (V ? lead : fol).needsNotes() === "burst"))) { lastNote = now; // (HURRY=1: a burst starts at once, not at the next listen)
        const upTo = now - LAT;
        while (lo < sn.length && sn[lo].t < upTo - 4) lo++;
        const q = [];
        for (let j = lo; j < sn.length && sn[j].t <= upTo; j++) q.push(sn[j]);
        fol.hearNotes(q, upTo); if (V) V.forEach((F, i) => i && vhear(F, i, q, upTo));
        nextNote = now + ((V ? lead : fol).needsNotes() === "burst" ? +(process.env.NB || 0.5) : +(process.env.NN || 1)); // (NB, NN: seconds between listens in a burst and else; the owner's iPad on 2026-12-22: 1.55 both)
      }
      if (rec) rec.push({ t: now, pos: fol.status === "following" && !fol.unsure ? fol.position : -1 }); // every frame, as the app logs
      // TRACK=1 (with VOTE and RAWLOG): every 0.1 s, each follower's own bar (true count), state (2 sure) and page, with the truth -> RAWLOG.trk, for trying vote rules afterwards (ab/voterule.py)
      if (V && process.env.TRACK && segs.length > 1 && now >= (V.next || 0)) { V.next = now + 0.1; const sg = segs.find((s) => now >= s.a && now < s.b), tr0 = sg ? tr.at(now - sg.a + sg.off) : -1; TRK.push(JSON.stringify([segs.indexOf(sg), +now.toFixed(2), sg ? +(now - sg.a).toFixed(2) : -1, tr0, tr0 >= 0 ? S.pageOfTruth(tr0) : 0, tr0 >= 0 ? S.pageOfTruth(tr0 + 1) : 0, vpage, V.flatMap((F) => { const m = F.lesson.measure[F.position]; return [m >= 0 ? S.toTruth(m) : -1, F.status === "following" ? (F.unsure ? 1 : 2) : 0, F.page]; }), ((b) => (b >= 0 ? S.toTruth(b) : -1))(vote.held || Math.abs(lead.page - vpage) > 1 ? -1 : VM.sureBar(lead)), ...(EVI ? [V.flatMap(EVI)] : [])])); }
      if (now < next) continue;
      next = now + 0.5;
      if (noodles.length) { let pgN = fol.page; if (SH) { const c = SH.current(now); if (c) pgN = c.page; } const nd = noodles.find((x) => now >= x.a && now < x.b + 1);
        if (nd) { NZ.ticks++; if (NZ.inN && NZ.lastPage !== null && pgN !== NZ.lastPage) NZ.pageChanges++; NZ.inN = true; } else NZ.inN = false; NZ.lastPage = pgN; }
      const seg = segs.find((s) => now >= s.a && now < s.b);
      if (!seg) continue;
      const truth = tr.at(now - seg.a + seg.off);
      if (truth < 0) continue;
      let got = -1;
      let shownPage = V ? vpage : fol.page;
      if (SH && ONEON && process.env.PARDBG) { const c = SH.current(now), sh = CUR.shown; const lp = sh ? sh.page : -1; if (c && c.page !== lp) fs.appendFileSync(process.env.PARDBG, JSON.stringify({ tag, t: +now.toFixed(2), truth, shd: c.page, lab: lp, pz: CUR.pauseT, fl: CUR.flipT, spz: SH.pauseT, sfl: SH.flipT }) + '\n'); }
      if (SH) { const c = SH.current(now); shownPage = c ? c.page : (flips.length ? flips[0].page : 1); if (c && c.measure >= 0) got = S.toTruth(c.measure); }
      else if (ONEON) { const sh = CUR.shown; shownPage = sh ? sh.page : (flips.length ? flips[0].page : 1); if (sh && sh.sure && sh.coarse >= 0) { let f0 = fol.searcher.endFrame[sh.coarse]; if (process.env.XTRA && CUR.tU !== undefined) f0 = Math.min(fol.lesson.endOf[f0] - 1, f0 + Math.max(0, Math.round((now - CUR.tU) * 50 * (CUR.tempo || 1)))); const m = fol.lesson.measure[f0]; got = m >= 0 ? S.toTruth(m) : -1; } }
      else if (fol.status === "following" && !fol.unsure) { const m = fol.lesson.measure[fol.position]; got = m >= 0 ? S.toTruth(m) : -1; }
      if (V) { const b = vote.held || Math.abs(lead.page - vpage) > 1 ? -1 : VM.sureBar(lead); got = b >= 0 ? S.toTruth(b) : -1; }
      // the page shown (lab, 2026-12-13): right when it is the true bar's page or the next bar's (a turn a little early)
      if (process.env.HYBB) { const cPage = shownPage, cGot = got; shownPage = fol.page; if (fol.status === "following" && !fol.unsure) { const mm = fol.lesson.measure[fol.position]; got = mm >= 0 ? S.toTruth(mm) : -1; } else got = cPage === fol.page ? cGot : -1; } // HYBB (lab): today's page always; C's bar on it while today is unsure
      if (process.env.HYB && fol.status === "following" && !fol.unsure) { shownPage = fol.page; const mm = fol.lesson.measure[fol.position]; got = mm >= 0 ? S.toTruth(mm) : -1; } // HYB (lab): today's display while it is sure
      const tp = S.pageOfTruth(truth), tq = S.pageOfTruth(truth + 1);
      let kk = null;
      if (process.env.OWNKEY && perfNotes) { // the owner's keyer (owner/tools/keyer.mjs) at this moment: notes of the last 2 s vs 1-3 bar runs of the reading
        if (!S.barSets) S.barSets = S.score.measures.map((m) => new Set(m.notes.map((n) => n.midi)));
        const H = new Set(); for (const x of sn) { if (x.t >= now - 2 && x.t < now && (x.vel ?? 99) >= 15) H.add(x.midi); }
        if (H.size >= 3) { const B = S.barSets, runs = []; let best = 0;
          for (let i = 0; i < B.length; i++) { const W = new Set(); for (let L = 1; L <= 3 && i + L - 1 < B.length; L++) { for (const m of B[i + L - 1]) W.add(m); let c = 0; for (const m of H) if (W.has(m)) c++; const f1 = W.size ? 2 * c / (H.size + W.size) : 0; runs.push([f1, i + L - 1]); if (f1 > best) best = f1; } }
          if (best >= 0.65) { const ends = [...new Set(runs.filter((r) => r[0] >= best - 0.03).map((r) => r[1]))].sort((a, b) => a - b); let places = 0, last = -1e9; for (const e of ends) { if (e - last > 4) places++; last = e; }
            if (places <= 2) kk = { pg: ends.some((e) => S.score.measures[e].page === shownPage), tr: ends.some((e) => { const t = S.toTruth(e); return t >= 0 && Math.abs(t - truth) <= 2; }) }; } } }
      js.push({ since: now - seg.a, ok: got >= 0 && Math.abs(got - truth) <= 1, none: got < 0, seg: segs.indexOf(seg), got, pg: shownPage === tp || shownPage === tq, kk });
      // RAWLOG: what was shown, unjudged: [piece, stretch, s since its start, s in the recording, bar shown (the true score's count, -1 none), page shown]; again.py judges it a second way
      if (process.env.RAWLOG && segs.length > 1) RAW.push(JSON.stringify([tag, segs.indexOf(seg), +(now - seg.a).toFixed(2), +(now - seg.a + seg.off).toFixed(3), got, shownPage]));
      // FRESHLOG (lab, 2026-12-21, roadmap 1): how well ONLY the notes since the restart say the place, at the app's lag and with none
      let fresh = null;
      if (process.env.FRESHLOG && segs.length > 1 && now - seg.a < 8 && fol.lesson.written) {
        if (!fol.__fm) { fol.__fm = new FreshMatcher(fol.lesson.written); fol.__fmBar = Int32Array.from(fol.__fm.events.frame, (fr) => { const m = fol.lesson.measure[fr]; return m >= 0 ? S.toTruth(m) : -1; }); }
        fresh = {};
        for (const [k, lag] of [["l", LAT], ["z", 0]]) { const up = now - lag, q = sn.filter((x) => x.t >= seg.a && x.t <= up && x.t > up - 6); const tb = tr.at(up - seg.a + seg.off), row = q.length >= 3 && tb >= 0 ? fol.__fm.row(q) : null; if (!row) { fresh[k] = [q.length]; continue; }
          let c0 = Infinity, b0 = -1, ct = Infinity; for (let j = 0; j < row.length; j++) { const b = fol.__fmBar[j]; if (row[j] < c0) { c0 = row[j]; b0 = b; } if (b >= 0 && Math.abs(b - tb) <= 1 && row[j] < ct) ct = row[j]; }
          let c2 = Infinity, pgOk = false; for (let j = 0; j < row.length; j++) { const b = fol.__fmBar[j]; if (Math.abs(b - b0) > 2 && row[j] < c2) c2 = row[j]; }
          let cp = Infinity, bp = -1; for (let j = 0; j < row.length; j++) { const b = fol.__fmBar[j]; if (b >= 0 && S.pageOfTruth(b) === shownPage && row[j] < cp) { cp = row[j]; bp = b; } }
          fresh[k] = [q.length, b0, +c0.toFixed(3), +ct.toFixed(3), +c2.toFixed(3), tb, bp, +cp.toFixed(3)]; } }
      // MOMLOG (lab, 2026-12-21): every judged moment of a practice run, with whether the bar shown is a note-for-note copy of the true bar
      if (process.env.MOMLOG && segs.length > 1) { if (!S.tkeys) { const TS = readScore(fs.readFileSync(path.join(ASAP, p.xml_score))); S.tkeys = TS.measures.map((m) => m.notes.map((n) => n.midi).sort((a, b) => a - b).join(",")); } const K = S.tkeys;
        fs.appendFileSync(process.env.MOMLOG, JSON.stringify({ tag, since: +(now - seg.a).toFixed(2), seg: segs.indexOf(seg), ok: got >= 0 && Math.abs(got - truth) <= 1, none: got < 0, got, truth, pg: shownPage === tp || shownPage === tq, cp: got >= 0 && got !== truth && K[got] !== undefined && K[got] !== "" && K[got] === K[truth], fx: S.fixed ? S.fixed.has(truth) || undefined : undefined, st: fol.status, un: !!fol.unsure, fe: process.env.FEATLOG && fol.status === "following" ? { ...FEATF(fol), eb: fol.noteEst ? S.toTruth(fol.lesson.measure[fol.noteEst.frame]) : -1, jd: +((fol.noteEst ? Math.abs(fol.noteEst.frame - fol.position) : 0) / 50).toFixed(2), F: fol.frames.jump / 50, rt: fol.inRunThrough ? 1 : 0 } : undefined, fresh: fresh || undefined, prev: segs.indexOf(seg) > 0 ? tr.at(segs[segs.indexOf(seg) - 1].b - segs[segs.indexOf(seg) - 1].a + segs[segs.indexOf(seg) - 1].off - 0.3) : -1, why: fol.lastMove ? fol.lastMove.why : null, mvAgo: fol.lastMove ? +(((fol.clock || 0) - fol.lastMove.clock) / 50).toFixed(2) : null, ug: (fol.status === "following" && fol.position >= 0) ? (() => { const m = fol.lesson.measure[fol.position]; return m >= 0 ? S.toTruth(m) : -1; })() : -1 }) + "\n"); }
      if (process.env.PGDBG && ONEON) { const B = CUR.one, est = B.estimate(), pm = B.pageMass(); fs.appendFileSync(process.env.PGDBG, JSON.stringify({ tag, mode: segs.length > 1 ? "p" : "r", t: +now.toFixed(1), since: +(now - seg.a).toFixed(1), truth, tp, tq, shown: shownPage, today: fol.page, estPage: est ? B.page[est.coarse] : -1, conf: est ? +est.conf.toFixed(2) : 0, mTp: +(pm.get(tp) || 0).toFixed(2), mShown: +(pm.get(shownPage) || 0).toFixed(2), s2: CUR.two && est ? +(CUR.two.pageMass().get(B.page[est.coarse]) || 0).toFixed(2) : -1, pz: +(now - (CUR.pauseT ?? -1e9)).toFixed(1), got, todayGot: fol.status === "following" && !fol.unsure ? S.toTruth(fol.lesson.measure[fol.position]) : -1 }) + "\n"); }
      if (DEBUG) console.error(`seg ${segs.indexOf(seg)} t ${(now - seg.a).toFixed(1)} truth ${truth + 1} got ${got + 1} ${fol.status}${fol.unsure ? " unsure" : ""} ${got >= 0 && Math.abs(got - truth) <= 1 ? "" : "XX"}`);
    }
    if (noodles.length) js.noodle = { n: noodles.length, seconds: noodles.reduce((x, nd) => x + nd.b - nd.a, 0), moves: NZ.moves, far: NZ.far, pageChanges: NZ.pageChanges, why: NZ.why };
    return js;
  };
  // follower jumps per minute (lab, a self-measure the app could compute from a session's replay): consecutive sure
  // half-seconds whose bar goes back more than 2 or ahead more than 4 (the same rule as owner/tools on the memos)
  const jumpsPerMinute = (js) => { let prev = -1, j = 0; for (const x of js) { if (x.got >= 0) { if (prev >= 0 && (x.got < prev - 2 || x.got > prev + 4)) j++; prev = x.got; } } return +(j / ((js.length || 1) / 120)).toFixed(3); };
  const summ = (js) => {
    const n = js.length || 1;
    const late = js.filter((j) => j.since >= 4);
    const segIds = [...new Set(js.map((j) => j.seg))];
    const found = segIds.map((s) => { const f = js.find((j) => j.seg === s && j.ok); return f ? f.since : null; });
    const fs_ = found.filter((x) => x !== null).sort((a, b) => a - b);
    return { noodle: js.noodle, n: js.length, right: js.filter((j) => j.ok).length / n, none: js.filter((j) => j.none).length / n,
      rightAfter4: late.filter((j) => j.ok).length / (late.length || 1), segs: segIds.length, foundShare: fs_.length / (segIds.length || 1),
      kk: (() => { const k = js.filter((j) => j.kk); return { n: k.length, pgTruth: k.filter((j) => j.pg).length, pgKey: k.filter((j) => j.kk.pg).length, keyTrue: k.filter((j) => j.kk.tr).length }; })(),
      foundMedian: fs_.length ? fs_[fs_.length >> 1] : null, jpm: jumpsPerMinute(js), page: js.filter((j) => j.pg).length / n,
      px: { okNp: js.filter((j) => j.ok && !j.pg).length, badNp: js.filter((j) => !j.ok && !j.none && !j.pg).length, noneNp: js.filter((j) => j.none && !j.pg).length,
        early: js.filter((j) => !j.pg && j.since < 4).length, okNpE: js.filter((j) => j.ok && !j.pg && j.since < 4).length, n: js.length } };
  };
  // --selftempo (lab): a first run-through at the reference's tempo (as a previous session), the pianist's tempo from the
  // follower's own path (8 s windows of steady forward following: lesson frames advanced / live frames), then the
  // reference made again at that tempo (TSCALE) when it is off by more than 25%; the judged runs below use it
  if (args.includes("--selftempo")) {
    const rec = [];
    judgeRun(features(samples, rate), [{ a: 0, b: tr.db[tr.db.length - 1] + 2, off: 0 }], [{ t: 0, page: S.pageOfTruth(tr.bars[0]) }], rec);
    // the app's own measure and rule (engine/tempo.js, 1.2.3): playedPace over the follower's sure places, nextScale
    const pace = playedPace(Float64Array.from(rec.map((x) => x.t)), Int32Array.from(rec.map((x) => x.pos)), rec.length, 50, (j) => lesson.sections[0].played[j] >= 0);
    const r = { length: pace ? pace.windows : 0 };
    // SELFFACTOR=f (lab): the reference made at f times the measured pace (f < 1: a little slower than the playing)
    let ratio = pace ? nextScale(1, [Math.round(pace.ratio * (Number(process.env.SELFFACTOR) || 1) * 100) / 100]) : 1;
    out.selftempo = { windows: r.length, pace: pace ? pace.ratio : null, ratio: Math.round(ratio * 100) / 100 };
    { const op = playedPace(Float64Array.from(rec.map((x) => x.t)), Int32Array.from(rec.map((x) => x.pos)), rec.length, 50, (j) => lesson.sections[0].played[j] >= 0, OPEN); out.selftempo.open = op ? { windows: op.windows, share: op.share, ratio: op.ratio } : null; }
    // TTRY (lab): no tempo learned from the session: replay it with the sheet music made at other tempos and keep the
    // tempo whose replay the follower was sure of longest (the app's own measure, playedPace); the ratio is that
    // replay's measured pace times its scale. TTRY=1: 0.5, 0.7, 1.4, 2, 2.8 (or a comma list).
    if ((!pace || process.env.TTRYALL) && process.env.TTRY) {
      const list = process.env.TTRY === "1" ? [0.5, 0.7, 1.4, 2, 2.8] : process.env.TTRY.split(",").map(Number);
      const tries = {}; let best = null;
      for (const sc of list) {
        process.env.TSCALE = String(sc);
        lesson.sections = [scoreSection(S.score)]; L.measure = lesson.sections[0].measure;
        delete process.env.TSCALE;
        const rr = [];
        judgeRun(features(samples, rate), [{ a: 0, b: tr.db[tr.db.length - 1] + 2, off: 0 }], [{ t: 0, page: S.pageOfTruth(tr.bars[0]) }], rr);
        const pc = playedPace(Float64Array.from(rr.map((x) => x.t)), Int32Array.from(rr.map((x) => x.pos)), rr.length, 50, (j) => lesson.sections[0].played[j] >= 0);
        const sure = rr.filter((x) => x.pos >= 0).length / (rr.length || 1);
        tries[sc] = { windows: pc ? pc.windows : 0, pace: pc ? pc.ratio : null, sure: Math.round(sure * 1000) / 1000 };
        { const op = playedPace(Float64Array.from(rr.map((x) => x.t)), Int32Array.from(rr.map((x) => x.pos)), rr.length, 50, (j) => lesson.sections[0].played[j] >= 0, OPEN); tries[sc].open = op ? { windows: op.windows, share: op.share, ratio: Math.round(op.ratio * sc * 1000) / 1000 } : null; }
        if (pc && (!best || pc.windows > best.windows)) best = { sc, windows: pc.windows, ratio: pc.ratio * sc };
      }
      lesson.sections = [scoreSection(S.score)]; L.measure = lesson.sections[0].measure; // back to 1 before the rebuild below
      // TAGREE (lab, tt3): no try passed the share guard: take the guard-off measures (>= AGMINW windows) of the scales
      // (1 and the tries) and accept when two or more agree within AGTOL on pace x scale (the cluster with most windows,
      // its window-weighted mean). TAGREE=1: only when no try passed the guard.
      if (!best && process.env.TAGREE) {
        const minW = Number(process.env.AGMINW || 5), tol = Number(process.env.AGTOL || 0.15);
        const c = [];
        if (out.selftempo.open && out.selftempo.open.windows >= minW) c.push({ w: out.selftempo.open.windows, x: out.selftempo.open.ratio });
        for (const sc of list) { const o = tries[sc].open; if (o && o.windows >= minW) c.push({ w: o.windows, x: o.ratio }); }
        let ag = null;
        for (const a of c) { const g = c.filter((b) => Math.abs(Math.log(b.x / a.x)) <= Math.log(1 + tol)); if (g.length < 2) continue;
          const w = g.reduce((s, b) => s + b.w, 0); if (!ag || w > ag.w) ag = { w, ratio: g.reduce((s, b) => s + b.w * b.x, 0) / w, n: g.length }; }
        if (ag) { best = { sc: "agree", windows: ag.w, ratio: ag.ratio }; out.selftempo.agree = { n: ag.n, windows: ag.w, ratio: Math.round(ag.ratio * 1000) / 1000 }; }
      }
      if (best) ratio = nextScale(1, [Math.round(best.ratio * 100) / 100]);
      out.selftempo.tries = tries; out.selftempo.ratio = Math.round(ratio * 100) / 100;
    }
    // RATIOFROM=base.jsonl (lab, tt5): the tempo another run learned for this piece (its selftempo.ratio), so two engines
    // are compared at the same tempo (a 0.01 change of the rounded ratio moves a piece by several points)
    if (process.env.RATIOFROM) {
      const hit = fs.readFileSync(process.env.RATIOFROM, "utf8").trim().split("\n").map((l) => JSON.parse(l)).find((o) => o.tag === tag && o.selftempo);
      const from = fs.readFileSync(process.env.RATIOFROM, "utf8").split("\n")[0].match(/"reading":"([^"]+)"/)?.[1], mine = run0.inputs.reading;
      if (from !== mine) { console.error(`STOPPED: RATIOFROM's tempo was learned with another reading (${from}, this run reads ${mine})`); process.exit(3); }
      if (hit) { out.selftempo.own = out.selftempo.ratio; ratio = hit.selftempo.ratio; out.selftempo.ratio = ratio; }
    }
    if (ratio !== 1) {
      process.env.TSCALE = String(ratio);
      lesson.sections = [scoreSection(S.score)];
      L.measure = lesson.sections[0].measure;
      delete process.env.TSCALE;
    }
  }
  if (VOTE) { const b0 = out.selftempo ? out.selftempo.ratio : 1; VL = VOTE.map((v) => { process.env.TSCALE = String(Math.round(b0 * v * 1000) / 1000); const l = { version: 2, sections: [scoreSection(S.score)] }; delete process.env.TSCALE; return l; }); }
  if (process.env.TONLY) return out; // tt2 (lab): the tempo measures only, no judged runs
  // --selfmap (lab, needs ENGINE=eng2 for TMAP): as --selftempo, but a tempo per bar (owner/tools/tmapcore.mjs, smoothed
  // over +-5 bars) from the first run's sure path; no map when the app's guard says the session can't teach (playedPace null)
  if (args.includes("--selfmap")) {
    const rec = [];
    judgeRun(features(samples, rate), [{ a: 0, b: tr.db[tr.db.length - 1] + 2, off: 0 }], [{ t: 0, page: S.pageOfTruth(tr.bars[0]) }], rec);
    const T = Float64Array.from(rec.map((x) => x.t)), P = Int32Array.from(rec.map((x) => x.pos));
    const pace = playedPace(T, P, rec.length, 50, (j) => lesson.sections[0].played[j] >= 0);
    out.selfmap = { pace: pace ? pace.ratio : null };
    if (pace) {
      const meas = Array.from(lesson.sections[0].measure);
      const m = tempoMap([{ t: T, p: P, meas, scale: 1 }], S.score.measures.length, Number(process.env.MAPSMOOTH || 5));
      const file = path.join(HERE, "res/maps", tag + ".json"); fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ scale: m.scale }));
      out.selfmap.global = +m.global.toFixed(3); out.selfmap.covered = m.covered;
      process.env.TMAP = file;
      lesson.sections = [scoreSection(S.score)];
      L.measure = lesson.sections[0].measure;
      delete process.env.TMAP;
    }
  }
  if (MODE === "run" || MODE === "both") {
    const frames = features(samples, rate);
    const end = tr.db[tr.db.length - 1] + 2;
    out.run = summ(judgeRun(frames, [{ a: 0, b: end, off: 0 }], [{ t: 0, page: S.pageOfTruth(tr.bars[0]) }]));
  }
  if (MODE === "practice" || MODE === "both") {
    PRACBARS = S.fixed || null; const ex = excerpts(tag, tr, tr.db[tr.db.length - 1]);
    const gap = 2.5, parts = [], segs = [], flips = [];
    let at = 0;
    const R = rng(tag + "noise");
    const ND = Number(process.env.NOODLE || 0), NP = Number(process.env.NOODLEP || 0.5), noodles = [], RN = rng(tag + "noodle");
    for (const e of ex) {
      const g = new Float32Array(Math.round(gap * rate)); for (let i = 0; i < g.length; i++) g[i] = (R() - 0.5) * GAPNOISE;
      parts.push(g); at += gap;
      if (ND > 0 && segs.length && RN() < NP) { // random playing: another piece, then a gap before the next excerpt
        const others = perfs.map((p) => p.folder.replace(/\//g, "_")).filter((x) => x !== tag && fs.existsSync(path.join(HERE, opt("--audio", "audio"), x + ".wav"))), ot = others[Math.floor(RN() * others.length)];
        const w = readWav(path.join(HERE, opt("--audio", "audio"), ot + ".wav"));
        if (w.rate === rate) {
          const off = 5 + RN() * Math.max(1, w.samples.length / rate - ND - 10), j0 = Math.round(off * rate), j1 = Math.min(w.samples.length, j0 + Math.round(ND * rate));
          parts.push(w.samples.subarray(j0, j1));
          const nn = NOTES && fs.existsSync(path.join(NOTES, ot + ".json")) ? JSON.parse(fs.readFileSync(path.join(NOTES, ot + ".json"), "utf8")) : null;
          noodles.push({ a: at, b: at + (j1 - j0) / rate, off, notes: nn, from: ot });
          at += (j1 - j0) / rate;
          const g2 = new Float32Array(Math.round(gap * rate)); for (let i = 0; i < g2.length; i++) g2[i] = (R() - 0.5) * GAPNOISE;
          parts.push(g2); at += gap;
        }
      }
      const i0 = Math.round(e.t0 * rate), i1 = Math.min(samples.length, Math.round(e.t1 * rate));
      parts.push(samples.subarray(i0, i1));
      segs.push({ a: at, b: at + (i1 - i0) / rate, off: e.t0 });
      flips.push({ t: at - 0.5, page: S.pageOfTruth(tr.at(e.t0 + 0.01)) });
      at += (i1 - i0) / rate;
    }
    const total = parts.reduce((n, x) => n + x.length, 0), stream = new Float32Array(total);
    let o = 0; for (const x of parts) { stream.set(x, o); o += x.length; }
    out.practice = summ(judgeRun(features(stream, rate), segs, flips, null, noodles));
  }
  out.ms = Date.now() - t0;
  return out;
}

const results = [];
const RAW = []; if (process.env.RAWLOG) process.on("exit", () => fs.writeFileSync(process.env.RAWLOG, RAW.join("\n") + "\n"));
if (process.env.TRACK) process.on("exit", () => fs.writeFileSync(process.env.RAWLOG + ".trk", TRK.join("\n") + "\n"));
let run0; { const { stamp } = await import("./prov.mjs"), skip = new Set(["--part", "--par", "--out"]); // what this run ran with, for verdict.mjs
  console.log(JSON.stringify({ run: run0 = stamp(import.meta.url, { engine: process.env.ENGINE || "/home/user/scoreatlas/engine", args: args.filter((a, i) => i > 0 && !skip.has(a) && !skip.has(args[i - 1])), inputs: { reading: fs.existsSync(SCORE) ? SCORE : path.join(HERE, SCORE) } }) })); }
for (const tag of tags) {
  try { const r = run(tag); results.push(r); console.log(JSON.stringify(r)); }
  catch (e) { console.log(JSON.stringify({ tag, error: String(e && e.stack || e).slice(0, 300) })); }
}
if (opt("--out")) fs.writeFileSync(opt("--out"), JSON.stringify(results));

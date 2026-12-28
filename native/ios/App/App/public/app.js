// ScoreAtlas (the app; the project is called page-turner): shows a PDF one page at a time and turns pages from a Bluetooth pedal, taps or swipes.
// Teach: play the piece, or any section of it, turning pages yourself; sections add up. Sheet music: add the
// piece's MusicXML (from Audiveris) and the app learns it without teaching. Follow: play from anywhere and the app
// turns the pages by listening, keeping up with practice, and highlights the measure being played.
import { Microphone } from "./listen.js";
import { NOTE_NAMES, BLACK_KEYS, FRAME_RATE } from "./engine/features.js";
import { Hearing } from "./engine/hearing.js";
import { makeLesson, addSection, sectionsOf, Follower, FOLLOW_SETTINGS, flatten as flattenLesson } from "./engine/follower.js";
import { loadLesson, saveLesson, forgetLesson, loadLastFile, saveLastFile, keepData, savePiece, loadPiece, loadMeta, putMeta, removePiece, loadSetlists, saveSetlists, listMeta } from "./store.js";
import { Marks, INKS, STAMPS, drawStamp } from "./marks.js";
import * as marksModule from "./marks.js"; // read loosely: an old copy has no MARKS_BUILD (a missing named import would stop the app)
import { LibraryUI, keepKeys, empty } from "./library.js";
import { Metronome, TempoLadder, tempoName } from "./metronome.js";
import { PageEditor, remapMarks } from "./pages.js";
import { kindOf, pairFiles } from "./importer.js";
import { Reader, readingText, readingShare, readNumbers, READER_URL } from "./reader.js";
import { troubleSpots, troubleText } from "./engine/trouble.js";
import { synthesize } from "./engine/synth.js";
import { clock, renderJournal } from "./journal.js";
import { makeBackup, restoreBackup, shareFile, wavFile, markedPdf } from "./share.js";
import { expectedNotes, checkNotes, noteName } from "./engine/notecheck.js";
import { readScore, keepParts, keepHand, withPageStarts, shiftPages, parsePageStarts, playOrder, suggestParts, timeline, barNumbers, sameBars, fitMeters } from "./engine/score.js";
import { scoreSection, SCORE_SETTINGS, soundTag } from "./engine/scorelesson.js";
import { playedPace, nextScale, TEMPO_TRIES, TEMPO_SETTINGS } from "./engine/tempo.js";
import { sheetWays, waysOf } from "./engine/upright.js";
import { whitePaper, findMeasures, findMeasuresByCount, systemCounts, systemsOnPage, staffInkInBoxes } from "./engine/layout.js";
import { solveBarNumbers, numberCorners, barMap, printedToReading, readingToPrinted, repairBars } from "./engine/barnumbers.js";
import { MeasureMarker } from "./engine/marker.js";
import { PracticeLog, busiestPassages } from "./engine/practice.js";
import { Recorder } from "./engine/recorder.js";
import { hindsightTakes, keepTakes } from "./engine/hindsight.js";
import { addEvidence, corrections, applyCorrections } from "./engine/autocorrect.js";
import { clefUnits, addClefEvidence, clefFixes, applyClefs, HeardNotes, barSpans, readingTag } from "./engine/clefs.js";
import { addBarEvidence, barFixes, applyBars, sameBarNotes } from "./engine/learnbars.js";
import { addTrillEvidence, trillFixes, applyTrills } from "./engine/learntrills.js";
import { FeatureExtractor, SETTINGS as FX_SETTINGS } from "./engine/features.js";
import { Pager } from "./pager.js";
import { arrive, band, calm, fly, glide, landed, morph, pills, reshape, ROWS, say, slide, stretch, unfold, wipe } from "./motion.js";
import { REREAD, rereadReason, readingSize, clearlyWorse, mapParts, choiceOfParts, sameBars as sameBarsAs, withinBudget, spend, due } from "./engine/reread.js";
import { NoteListener, basicPitch, transkun, transkunPlugin } from "./notelisten.js";
import { SessionTape, TEST_SETTINGS, wavBytes } from "./engine/testsession.js";
import { Tester } from "./tester.js";
import { PartnerWatch, partnerRests } from "./engine/partnerwatch.js";
import { VOTE_SETTINGS, Vote, Steady, HeldPlaces, place, placeIn } from "./engine/voters.js";

// the reading server's jobs (see "Read the music for me" below); set up first, before anything shows a status
const reader = new Reader({
  onChange: () => { rereadFailures(); updateReading(); if (library.isOpen) library.update(); },
  onReady: async (job, files, kept) => {
    // a PDF with several movements comes back as one file per movement: the first is added, the rest kept for later
    const first = files[0];
    if (job.again) return rereadReady(job, files, kept); // read again by itself with a newer reader (1.1)
    await saveLesson(`${job.key}|read`, { name: first.name, bytes: first.bytes, more: files.length - 1, other: job.other || null, skipped: job.skipped || [], version: job.version || null });
    kept();
    if (state.key === job.key) await applyRead(job.key);
    else toast(`The sheet music for “${job.name}” is ready. Open it to follow.`, 4000);
    if (library.isOpen) library.refresh();
  },
});

const PDFJS = new URL("./vendor/pdfjs/", import.meta.url).href;
// Right after an update, the browser may hand over a mix of new and old files (it may reuse a file for a few
// minutes): if so, forget the kept copies and load again, once
if (marksModule.MARKS_BUILD !== 4) {
  let tried = false;
  try { tried = sessionStorage.getItem("pt-reloaded") === "1"; sessionStorage.setItem("pt-reloaded", "1"); } catch {}
  if (!tried) {
    Promise.resolve(window.caches ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))) : null)
      .catch(() => {}).then(() => location.reload());
  }
}
// Running as the App Store app (Capacitor, see native/): a few things go through the app instead of the browser
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const native = (msg) => { try { window.webkit.messageHandlers.scoreAtlas.postMessage(msg); } catch { /* not in the app */ } };
if (NATIVE) document.documentElement.classList.add("native");
const SAMPLE = { url: "samples/warm-ups.pdf", name: "Sample: Warm-ups", score: "samples/warm-ups.musicxml" };

const $ = (id) => document.getElementById(id);
const stand = $("stand"), sheet = $("sheet"), pageNum = $("pageNum");
const fileName = $("fileName"), fileInput = $("fileInput");
const card = $("card"), helpBtn = $("helpBtn"), keysSeen = $("keysSeen");
const teachBtn = $("teachBtn"), followBtn = $("followBtn"), micBtn = $("micBtn"), forgetBtn = $("forgetBtn"), pauseBtn = $("pauseBtn");
const scoreBtn = $("scoreBtn"), scoreInput = $("scoreInput");
const scoreOpts = $("scoreOpts"), partsBox = $("partsBox"), partsList = $("partsList"), barsInput = $("barsInput"), applyBtn = $("applyBtn");
// the measure highlight, drawn over the page
const marker = document.createElement("div");
marker.className = "measure-mark";
marker.hidden = true;
const smoother = new MeasureMarker(FRAME_RATE / 2); // drawn every other frame
// loop outlines and the practice "heat" on the bars, drawn over the page
const overlay = document.createElement("div");
overlay.className = "overlay";
const loopBtn = $("loopBtn"), reportPanel = $("report");
let historyTab = "session"; // the Practice history panel's tab: session, takes or journal
let practice = null; // PracticeLog while following with sheet music
let sessionHands = "both";
let sessionPartner = false; // the last Follow listened for a partner's part too (nothing is learned from it)
let sessionPage = 1; // the page Follow started on (the tempo tries replay the session from there)
let lastPlace = null; // where following stood when the last session stopped: { key, played, page } (kept with the piece)
let lastReport = null; // the most recent session's report
let loop = null; // { from, to } measure indices of the passage being looped
let loopPick = 0; // 1: waiting for the first bar to be tapped, 2: for the last
let loopFirst = -1;
let heatOn = true;
const modebar = $("modebar"), modeText = $("modeText"), stage = $("stage"), player = $("player"), rail = document.querySelector(".rail");

const state = { pdf: null, page: 1, count: 0, cache: new Map(), layout: "", name: "", key: null, lesson: null };
let pager = null; // the page scrubber along the bottom (made further down)
const thumbs = new Map(); // small pictures of pages for the scrubber, by piece and page
const zoom = { z: 1, x: 0, y: 0, res: 1 }; // pinch to zoom: scale, shift (screen pixels), resolution the pages are drawn at
// an iPhone held sideways (below): the page as wide as the screen; zoomed by the pianist there; the line in view; where a zoomed page is to start
// (Infinity: at its top, until it is really drawn); the last showing that was drawn; the page's music
let wide = false, byHand = false, lineAt = -1, startAt = 0, drawn = 0, inkHere = null;
const ZOOM_MAX = 4;
let mode = "idle"; // idle, teach, follow or replay
let paused = false; // following, but the microphone is off until Resume (pauseFollow)
let locked = false; // performance lock: taps and Pencil do nothing, only the pedal turns pages
let marksKey = null; // the piece the markings belong to
// The same piece in two browser windows: what is written in one shows in the other (which would otherwise save over it)
const otherWindows = window.BroadcastChannel ? new BroadcastChannel("scoreatlas-marks") : null;
if (otherWindows) otherWindows.onmessage = async ({ data: key }) => {
  const kept = key === marksKey && (await loadLesson(`${key}|marks`).catch(() => null));
  if (!kept || key !== marksKey || marks.saveTimer || marks.resizing || marks.active?.move) return;
  marks.deselect(); // (it holds a marking of the old list: changing it would change nothing)
  marks.load(kept);
};
const marks = new Marks({
  save: (data) => {
    const key = marksKey;
    if (key) saveLesson(`${key}|marks`, data).then(() => otherWindows?.postMessage(key), () => toast("Couldn’t save your markings on this device.", 3000));
  },
  enabled: () => !locked && mode !== "replay" && !pinch,
});
// text notes have a typeface of their own; nothing else on the page asks for it, so it is asked for here, and what was drawn without it is drawn again
document.fonts?.load('700 16px "Atkinson Hyperlegible"').then(() => { for (const page of marks.layers.keys()) marks.draw(page); }).catch(() => {});
let setlist = null; // { list: { id, name, items }, index, key: the piece there } while playing a setlist

// Settings (kept on this iPad)
const settings = { turnShift: 0, highlight: true, tapTurns: true, awake: true, theme: "auto", learn: true, notes: true, reread: true, testSend: true };
let storedSettings = {};
try { storedSettings = JSON.parse(localStorage.getItem("pt-settings") || "{}") || {}; Object.assign(settings, storedSettings); } catch {}
// Listen for notes is on by default since 1.1 (beta). Settings are saved whole, so a stored "notes: false" may only mean
// the pianist changed something else while it was off by default: it counts only once they have flipped the switch
// themselves (notesSet). Automated tests keep the old default (sound only, unless they turn it on) unless they ask for
// the new one (pt-test-notes-default).
{
  let testOff = false;
  try { testOff = !!navigator.webdriver && localStorage.getItem("pt-test-notes-default") !== "1"; } catch {}
  if (!settings.notesSet) settings.notes = testOff ? storedSettings.notes === true : true;
}
const saveSettings = () => { try { localStorage.setItem("pt-settings", JSON.stringify(settings)); } catch {} };
let rereadTimer = 0, rereadBusy = false; // pieces read again with today's reader (see "Pieces read again" below)
function applyTheme() {
  if (settings.theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = settings.theme;
}
applyTheme();
// The follower's settings with the pianist's page-turn timing (seconds earlier, negative for later)
function followSettings() {
  const shift = settings.turnShift || 0, base = FOLLOW_SETTINGS.anticipation;
  return { ...FOLLOW_SETTINGS, anticipation: Math.max(0, base + shift), scoreLead: Math.max(0, FOLLOW_SETTINGS.scoreLead + Math.min(0, base + shift)) };
}
let teach = null; // { frames, turns } while teaching
let follower = null;
let micCheck = false;

/* ---------- PDF loading ---------- */
let libPromise = null;
function loadPdfLib() {
  if (!libPromise) {
    libPromise = import(PDFJS + "pdf.min.mjs").then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
      return lib;
    });
    libPromise.catch(() => { libPromise = null; });
  }
  return libPromise;
}

let openToken = 0;
async function openPdf(data, name) {
  const token = ++openToken;
  setStatus(`Opening ${name}…`);
  let pdf;
  try {
    const lib = await loadPdfLib();
    pdf = await lib.getDocument({ data, isEvalSupported: false }).promise;
    if (!pdf.numPages) throw new Error("no pages");
  } catch (err) {
    if (token !== openToken) return false;
    const locked = err && err.name === "PasswordException";
    const why = locked
      ? `${name} is password-protected. Remove the password, then open it again.`
      : `Couldn’t open ${name}. Check that it’s a PDF file and try again.`;
    setStatus(why, "error");
    if (state.pdf) setTimeout(() => { if ($("statusText").textContent === why) setStatus(null); }, 6000); // (it lies over the music of the piece still open)
    if (!state.pdf) fileName.textContent = "No PDF open";
    return false;
  }
  if (token !== openToken) { pdf.destroy(); return false; } // a newer file was opened meanwhile
  stopMode(!!setlist);
  marks.flush();
  marksKey = null;
  marks.load(null);
  const old = state.pdf;
  dropCache(() => true);
  thumbs.clear();
  bookmarks = [];
  Object.assign(state, { pdf, count: pdf.numPages, page: 1, name, lesson: null });
  loop = null; loopPick = 0; // (its bars are the other piece's)
  zoom.z = 1; zoom.x = 0; zoom.y = 0; zoom.res = 1; byHand = false; applyZoom(); state.layout = layoutKey();
  state.key = `${(pdf.fingerprints && pdf.fingerprints[0]) || name}:${pdf.numPages}`;
  fileName.textContent = name.replace(/\.pdf$/i, "");
  fileName.title = name;
  if (old && !held.has(old)) old.destroy();
  await show(1);
  const key = state.key;
  const [lesson, marked, last, takes] = await Promise.all([loadLesson(key), loadLesson(`${key}|marks`), loadLesson(`${key}|last`).catch(() => null), loadLesson(`${key}|own`).catch(() => null)]);
  if (state.key === key) {
    lastPlace = last && last.key === key ? last : null;
    own = { key, tag: takes ? takes.scoreTag : null, takes: (takes && takes.takes) || [] };
    marksKey = key;
    marks.load(marked);
    state.lesson ||= lesson || null; // (or sheet music put in place this very moment, addScore)
    updateLessonInfo();
    updateButtons();
    applyRead(key).then(() => applyReread(key)); // sheet music the reader brought back while this piece was closed
    printedFirst(key).then(() => refitMeters(key)).then(() => reorder(key)).then(() => resound(key)).then(() => writtenNotes(key)).then(() => relayout(key)); // (relayout last: it keeps what was learned, and the others see to it that this still fits)
    loadLesson(`${key}|bookmarks`).then((b) => { if (state.key === key) { bookmarks = (b && b.list) || []; pager?.update(); } }, () => {});
  }
  // false when another file was opened while this one loaded: the callers keep this file in the library, add its sheet
  // music and so on under state.key, which then belongs to the other file (1.2.6.2)
  return state.key === key;
}

/* ---------- Drawing pages ---------- */
// Display options (kept on this iPad): two pages side by side when the iPad is sideways, and half-page turns (the
// top half of the next page shows while the bottom half of this one is still being played)
const view = { twoUp: false, halfTurns: false, half: false, crop: false, darkPages: false, keep: false };
try { Object.assign(view, JSON.parse(localStorage.getItem("pt-view") || "{}"), { half: false }); } catch {}
const saveView = () => { try { localStorage.setItem("pt-view", JSON.stringify({ twoUp: view.twoUp, halfTurns: view.halfTurns, crop: view.crop, darkPages: view.darkPages, keep: view.keep })); } catch {} };
const FULL = { x0: 0, y0: 0, x1: 1, y1: 1 };
// Trimming margins: the part of each page with music on it (page fractions), found once from a small picture
const cropCache = new Map();
async function cropFor(n, page) {
  const key = `${state.key}|${n}`;
  if (cropCache.has(key)) return cropCache.get(key);
  let box = FULL;
  try {
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 240 / base.width });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    const W = c.width, H = c.height;
    const rows = new Uint16Array(H), cols = new Uint16Array(W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4] < 150) { rows[y]++; cols[x]++; }
    // a row or column counts as music when it has a few dark dots (specks and scanner shadows at the edge don't)
    const firstOf = (a, lo, hi, step) => { for (let i = lo; i !== hi; i += step) if (a[i] >= 2) return i; return -1; };
    const m = 0.02; // ignore the outermost 2% (scanner edges)
    const y0 = firstOf(rows, Math.floor(H * m), H, 1), y1 = firstOf(rows, Math.ceil(H * (1 - m)) - 1, -1, -1);
    const x0 = firstOf(cols, Math.floor(W * m), W, 1), x1 = firstOf(cols, Math.ceil(W * (1 - m)) - 1, -1, -1);
    if (y0 >= 0 && x0 >= 0 && y1 > y0 && x1 > x0) {
      const pad = 0.015;
      box = { x0: Math.max(0, x0 / W - pad), y0: Math.max(0, y0 / H - pad), x1: Math.min(1, (x1 + 1) / W + pad), y1: Math.min(1, (y1 + 1) / H + pad) };
      if ((box.x1 - box.x0) * (box.y1 - box.y0) > 0.92) box = FULL; // hardly any margin: leave the page as it is
    }
    c.width = c.height = 0;
  } catch { return FULL; } // (not kept: another piece was opened meanwhile)
  cropCache.set(key, box);
  return box;
}
function isTwoUp(count = state.count) {
  const r = stand.getBoundingClientRect();
  return view.twoUp && count > 1 && r.width > r.height * 1.1;
}
// the first page of the pair showing page n (pairs 1–2, 3–4, ...)
const spreadStart = (n) => (n % 2 ? n : n - 1);
const pagesShown = (n) => (isTwoUp() ? [spreadStart(n), spreadStart(n) + 1] : [n]);

function layoutKey() {
  return `${stage.clientWidth}x${stage.clientHeight}@${window.devicePixelRatio || 1}${isTwoUp() ? "|2" : ""}${view.crop ? "|crop" : ""}${zoom.res > 1 ? `|z${zoom.res}` : ""}`;
}

let slowDrawing = 0; // (tests)
function render(n) {
  const key = `${n}|${state.layout}`;
  if (state.cache.has(key)) return state.cache.get(key);
  const pdf = state.pdf;
  const two = isTwoUp();
  const job = (async () => {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const crop = view.crop ? await cropFor(n, page) : FULL;
    const bw = base.width * (crop.x1 - crop.x0), bh = base.height * (crop.y1 - crop.y0); // the part shown, in points
    const w = Math.max(80, two ? (stage.clientWidth - 2) / 2 : stage.clientWidth), h = Math.max(80, stage.clientHeight);
    const fit = Math.min(w / bw, h / bh);
    let scale = fit * Math.min(window.devicePixelRatio || 1, 3) * zoom.res;
    const maxPixels = 16e6; // iPad Safari refuses canvases larger than about 16.7 million pixels
    if (bw * bh * scale * scale > maxPixels) scale = Math.sqrt(maxPixels / (bw * bh));
    const vp = page.getViewport({ scale, offsetX: -crop.x0 * base.width * scale, offsetY: -crop.y0 * base.height * scale });
    const canvas = document.createElement("canvas");
    canvas.crop = crop;
    canvas.width = Math.floor(bw * scale);
    canvas.height = Math.floor(bh * scale);
    canvas.style.width = `${Math.floor(bw * fit)}px`;
    canvas.style.height = `${Math.floor(bh * fit)}px`;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Page ${n}`);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    if (slowDrawing) await new Promise((r) => setTimeout(r, slowDrawing));
    page.cleanup();
    return canvas;
  })();
  job.catch(() => state.cache.delete(key));
  state.cache.set(key, job);
  return job;
}

function dropCache(shouldDrop) {
  for (const [key, job] of state.cache) {
    if (!shouldDrop(key)) continue;
    state.cache.delete(key);
    job.then((c) => { if (!c.isConnected) { c.width = 0; c.height = 0; } }, () => {});
  }
}

// What is on screen: [{ page, canvas, unit, y0, y1 }] (the part of each page that shows, as fractions of its height)
let shown = [], shownPdf = null, near = [], ahead = 0; // near: the pages kept ready around them; ahead: a page far away that may be next (takeVote)
const showing = (page, y = 0.5) => shown.find((e) => e.page === page && y >= e.y0 - 1e-6 && y <= e.y1 + 1e-6) || null;
const cropOf = (canvas) => (canvas && canvas.crop) || FULL;
// a page fraction (across or down) as a fraction of what the canvas shows
const shownX = (canvas, x) => { const k = cropOf(canvas); return (x - k.x0) / (k.x1 - k.x0); };
const shownY = (canvas, y) => { const k = cropOf(canvas); return (y - k.y0) / (k.y1 - k.y0); };
// the place on screen of a measure box, if that part of its page shows
const entryFor = (box) => {
  if (!box) return null;
  for (const e of shown) {
    if (e.page !== box.page) continue;
    const y = shownY(e.canvas, (box.y0 + box.y1) / 2);
    if (y >= e.y0 - 1e-6 && y <= e.y1 + 1e-6) return e;
  }
  return null;
};

// A page with its Pencil markings on top
function pageUnit(n, canvas) {
  const unit = document.createElement("div");
  unit.className = "page";
  unit.dataset.page = String(n);
  unit.style.width = canvas.style.width;
  unit.style.height = canvas.style.height;
  unit.append(canvas);
  const layer = marks.layer(n, parseFloat(canvas.style.width), parseFloat(canvas.style.height), cropOf(canvas), wide ? 2 : 1);
  if (layer) unit.append(layer);
  return unit;
}

// Where to split a page for half-page turns: the empty gap between lines of music nearest the middle
const splits = new Map();
function splitOf(n, canvas) {
  const key = `${n}|${state.layout}`;
  if (splits.has(key)) return splits.get(key);
  let best = 0.5;
  try {
    const w = 160, h = Math.round((canvas.height / canvas.width) * w);
    const small = document.createElement("canvas");
    small.width = w;
    small.height = h;
    const ctx = small.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const blank = (y) => { let ink = 0; for (let x = 0; x < w; x++) if (px[(y * w + x) * 4] < 170) ink++; return ink <= 1; };
    let bestDist = Infinity;
    for (let y = Math.round(h * 0.3), run = -1; y <= Math.round(h * 0.7); y++) {
      if (blank(y)) { if (run < 0) run = y; continue; }
      if (run >= 0 && y - run >= 2) {
        const mid = (run + y) / 2 / h;
        if (Math.abs(mid - 0.5) < bestDist) { bestDist = Math.abs(mid - 0.5); best = mid; }
      }
      run = -1;
    }
  } catch {}
  splits.set(key, best);
  return best;
}

let showToken = 0;
// opts.half: show the top half of the next page over the bottom half of this one
async function show(n, opts = {}) {
  if (!state.pdf) return;
  const before = state.page, half = view.half;
  state.page = Math.max(1, Math.min(state.count, n));
  const newPage = state.page !== before;
  if (newPage && marks.selected) marks.deselect(); // a picked marking is let go when the page turns
  const two = isTwoUp(), low = lowScreen(), turned = byHand && !low;
  if (turned) byHand = false;
  if (newPage || opts.end || (low && !byHand && (!wide || shownPdf !== state.pdf))) startAt = opts.end ? -Infinity : Infinity;
  if (turned || wide !== (low && !byHand) || (wide && zoom.res !== 2)) { wide = low && !byHand; Object.assign(zoom, { z: 1, x: 0, y: 0, res: wide ? 2 : 1 }); state.layout = layoutKey(); }
  view.half = !!opts.half && !two && !wide && state.page < state.count;
  updateCounter();
  const token = ++showToken, told = $("statusText").textContent;
  const first = two ? spreadStart(state.page) : state.page;
  const pages = two ? [first, first + 1].filter((p) => p <= state.count) : view.half ? [state.page, state.page + 1] : [state.page];
  let canvases, ink = FULL;
  try {
    canvases = await Promise.all(pages.map((p) => render(p)));
    if (wide && !view.crop) ink = await cropFor(first, await state.pdf.getPage(first));
  } catch {
    if (token === showToken) { drawn = token; dropPull(); setStatus(`Page ${state.page} couldn’t be drawn.`, "error"); }
    return;
  }
  if (token !== showToken) return;
  const swiped = dropPull();
  const units = pages.map((p, i) => pageUnit(p, canvases[i]));
  // a page that turns leaves the old one over the new one for a moment (motion.js); a page changed by anything else is just there,
  // and so is the next page's top half (the page it comes over is still in use below it)
  const old = (newPage || half) && !view.half && shownPdf === state.pdf && zoom.z <= 1.01 && !calm() ? [...sheet.children].filter((e) => e.matches(".page, .half-stack")) : [];
  const size = old.length ? [sheet.offsetWidth, sheet.offsetHeight] : null; // (two pages may give way to one)
  shownPdf = state.pdf;
  // (a picture that stays on screen has moved into the new sheet: the old one is empty there, and all of it when nothing really turned)
  const has = (e) => e.querySelector("canvas:not(.marks)");
  for (const e of old.flatMap((e) => [e, ...e.querySelectorAll(".page")])) if (!has(e)) e.style.visibility = "hidden";
  if (view.half) {
    // the next page's top half above this page's bottom half
    const [mine, next] = units;
    const h = parseFloat(canvases[0].style.height), h2 = parseFloat(canvases[1].style.height);
    const fMine = splitOf(pages[0], canvases[0]), fNext = splitOf(pages[1], canvases[1]);
    const top = document.createElement("div"), bottom = document.createElement("div");
    top.className = bottom.className = "half";
    top.style.height = `${fNext * h2}px`;
    bottom.style.height = `${(1 - fMine) * h}px`;
    top.style.width = bottom.style.width = canvases[0].style.width;
    top.append(next);
    bottom.append(mine);
    mine.style.marginTop = `${-fMine * h}px`;
    const stack = document.createElement("div");
    stack.className = "half-stack";
    stack.append(top, bottom);
    sheet.replaceChildren(stack, overlay, marker);
    shown = [{ page: pages[1], canvas: canvases[1], unit: next, y0: 0, y1: fNext }, { page: pages[0], canvas: canvases[0], unit: mine, y0: fMine, y1: 1 }];
  } else {
    sheet.replaceChildren(...units, overlay, marker);
    shown = pages.map((p, i) => ({ page: p, canvas: canvases[i], unit: units[i], y0: 0, y1: 1 }));
  }
  if (old.some(has)) {
    const drawn = old.flatMap((e) => [...e.querySelectorAll("canvas")]);
    // (a page far from here isn't kept: its picture's memory goes at once, iPad Safari is slow to do it)
    const back = state.page < before || (!newPage && half), done = async () => {
      const kept = new Set((await Promise.allSettled(state.cache.values())).map((x) => x.value));
      for (const c of drawn) if (!c.isConnected && !kept.has(c)) c.width = c.height = 0;
    };
    if (swiped) slide(sheet, old, size, back, swiped, done); else wipe(sheet, old, size, back, done);
  }
  sheet.classList.toggle("two-up", two);
  sheet.classList.toggle("dark-pages", !!view.darkPages);
  // zoomed in: a new page shows from its top
  sheet.classList.remove("gliding");
  if (wide) zoom.z = Math.max(1.02, wideFor(ink) / sheet.offsetWidth); else if ((turned || sheet.style.transform) && zoom.z <= 1.01) applyZoom();
  if (zoom.z > 1.01) { if (startAt) { zoom.y = startAt; lineAt = -1; panning = null; } clampZoom(); if (wide && startAt > 0) { zoom.y -= Math.max(0, ink.y0 - 0.015) * sheet.offsetHeight * zoom.z; clampZoom(); } applyZoom(); } // (wide: past an empty margin)
  startAt = 0; drawn = token; inkHere = ink;
  if (wide && newPage && !calm()) sheet.animate({ translate: [`0 ${opts.end ? -70 : 70}px`, "0 0"], opacity: [0, 1] }, { duration: 320, easing: "cubic-bezier(.23, 1, .32, 1)" });
  fitStage();
  drawOverlay();
  if (paused) drawMarker(); // (no sound comes that would move the highlight along)
  if ($("statusText").textContent === told) setStatus(null); // (not what was said while the page was being drawn: "Couldn’t open ..." was gone at once)
  // Keep the pages around ready so a turn is instant
  const around = two ? [first - 2, first - 1, first + 2, first + 3] : [state.page - 1, state.page + 1, state.page + 2];
  near = around.filter((p) => p >= 1 && p <= state.count);
  ahead = 0;
  drawAhead(near, [...pages, ...near]);
}
// draws pages that aren't on the screen yet, and keeps only these pages
function drawAhead(ready, kept) {
  const keep = new Set(kept.map((p) => `${p}|${state.layout}`));
  dropCache((key) => !keep.has(key));
  ready.forEach((p) => { render(p).catch(() => {}); if (wide) state.pdf.getPage(p).then((x) => cropFor(p, x)).catch(() => {}); });
}

// A turn by the pianist: pedal, tap, swipe or the arrow buttons
function turn(step) {
  if (!state.pdf || (wide && (drawn !== showToken || moveOn(step)))) return; // (a page that isn't drawn yet isn't passed over)
  const two = isTwoUp();
  // half-page turns: forward goes to the half view first, then to the next page; back undoes that
  if (view.halfTurns && !two && !wide) {
    if (step > 0 && !view.half && state.page < state.count) { show(state.page, { half: true }); return; }
    if (step < 0 && view.half) { show(state.page); return; }
  }
  const from = two ? spreadStart(state.page) : state.page;
  const target = from + step * (two ? 2 : 1);
  if (target < 1) { if (!setlistStep(-1)) toast("First page"); return; }
  if (target > state.count) { if (!setlistStep(1)) toast("Last page"); return; }
  show(target, { end: wide && step < 0 });
  if (mode !== "idle") turnLog.push({ page: target, time: lastFrameTime, how: "pianist" });
  if (mode === "teach" && teach) {
    teach.turns.push({ frame: Math.max(0, teach.frames.length - 1), page: target });
    updateModebar();
  } else if (mode === "follow" && follower) {
    pianistTurned(target);
  }
}

function updateCounter() {
  const two = isTwoUp(), first = spreadStart(state.page);
  pageNum.value = !state.pdf ? "– / –" : two && first < state.count ? `${first}–${first + 1} / ${state.count}` : `${state.page}${view.half ? "½" : ""} / ${state.count}`;
  $("prevBtn").disabled = !state.pdf || (!wide && state.page <= 1 && !view.half && !setlist);
  $("nextBtn").disabled = !state.pdf || (!wide && (two ? first + 1 : state.page) >= state.count && !setlist);
  pager?.update();
}

let resizeTimer = 0;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const key = layoutKey();
    fitStage();
    if (key === state.layout) return;
    state.layout = key;
    show(state.page, { half: view.half });
  }, 150);
}).observe(stand);
state.layout = layoutKey();

/* ---------- Messages ---------- */
function setStatus(text, kind) {
  const el = $("status");
  el.hidden = !text;
  el.dataset.kind = kind || "";
  $("statusText").textContent = text || "";
}
let toastTimer = 0;
function toast(text, ms = 1400) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* ---------- Teach and Follow ---------- */
const mic = new Microphone(onFrame);
let micStarting = null;

// The microphone taken away. iPadOS can stop it while ScoreAtlas stays on screen (a recording app in Slide Over or Split
// View, a call, Siri): no "went into the background" event comes, the sound simply stops (a lesson, 2026-12-20: Follow
// ran on for 42 minutes hearing nothing). While teaching or following, no sound for `stall` seconds: the audio is asked
// to resume; after `relisten` seconds the microphone is started again (the clock goes on, as after a pause; tried again
// every `retry` seconds) and the mode bar says so, with a Listen again button (the iPad may want a tap for it).
const MIC_WATCH = { stall: 2.5, relisten: 5, retry: 15 };
let micLost = null, relistening = null, micTestRefuse = false;
mic.onTrouble = (what) => { if (tape && mode === "follow") tape.event(lastFrameTime, what ? "mic-trouble" : "mic-ok", { what: what || "back" }); };
function micWatch() {
  if (paused) return;
  if (mode !== "follow" && mode !== "teach") { micLost = null; return; }
  if (micStarting || (!mic.running && !micLost)) return;
  const gap = mic.running ? (performance.now() - mic.lastFeed) / 1000 : Infinity;
  if (gap < MIC_WATCH.stall) { if (micLost) micBack(); return; }
  if (!micLost) {
    micLost = { since: mic.lastFeed, tried: 0, shown: false };
    if (tape) tape.event(lastFrameTime, "mic-stall", { state: mic.ctx ? mic.ctx.state : "none" });
    if (mic.ctx) mic.ctx.resume().catch(() => {});
  }
  if (gap >= MIC_WATCH.relisten) {
    if (!micLost.shown) { micLost.shown = true; updateModebar(); }
    if (performance.now() - micLost.tried > MIC_WATCH.retry * 1000) { micLost.tried = performance.now(); relistenNow(false); }
  }
}
function relistenNow(fromTap) {
  if (relistening) return relistening;
  relistening = (micTestRefuse ? Promise.reject(Object.assign(new Error("test"), { name: "NotAllowedError" })) : mic.relisten())
    .then(() => { if (tape) tape.event(lastFrameTime, "mic-relisten", { tap: fromTap }); })
    .catch((err) => { if (tape) tape.event(lastFrameTime, "mic-refused", { tap: fromTap, err: String((err && err.name) || err) }); })
    .finally(() => { relistening = null; });
  return relistening;
}
function micBack() {
  const was = micLost;
  micLost = null;
  if (tape) tape.event(lastFrameTime, "mic-back", { after: Math.round((performance.now() - was.since) / 100) / 10 });
  if (was.shown) toast("Listening again", 1600);
  updateModebar();
}
setInterval(micWatch, 1000);
// An iPhone set to silent silences the metronome and Hear the music too, unless the page says that it plays music. Not on the iPad:
// there it would stop the music of other apps. While the microphone is on, the system chooses.
const soundAs = (type) => { if (navigator.audioSession && /iPhone/.test(navigator.userAgent)) navigator.audioSession.type = type; };
soundAs("playback");
function startMic() {
  if (mic.running && !micStarting) return Promise.resolve();
  if (!micStarting) {
    soundAs("auto");
    const start = micStarting = mic.start().catch((err) => { soundAs("playback"); throw err; }).finally(() => { if (micStarting === start) micStarting = null; });
  }
  return micStarting;
}
function stopMic(pausing = false) {
  mic.pause();
  if (!pausing) mic.keep = null;
  micStarting = null; // (one still starting lets go of the microphone by itself)
  soundAs("playback");
}
function releaseMic() {
  if (!micCheck && mode === "idle" && mic.running) stopMic();
}

async function startTeach() {
  if (!state.pdf || mode !== "idle") return;
  mic.tune = true;
  const ready = startMic(); // must begin inside the tap
  stopNoteCheck(); // it would slow the listening down
  stopHear();
  mode = "teach";
  teach = { frames: [], turns: [], startPage: state.page }; // a section starts wherever the pianist is
  updateButtons();
  updateModebar();
  closePanels();
  stepAside(2500);
  try {
    await ready;
  } catch (err) {
    stopMode();
    showMicProblem(err);
  }
}

function finishTeach() {
  const t = teach;
  mode = "idle";
  teach = null;
  releaseMic();
  updateButtons();
  updateModebar();
  setQuiet(false);
  if (!t) return;
  let section;
  try {
    section = makeLesson(t.frames, t.turns, { startPage: t.startPage, taughtAt: Date.now(), tuned: true });
  } catch {
    toast("No music was heard, so nothing was learned. Check the microphone and try again.", 4000);
    return;
  }
  delete section.source;
  const before = sectionsOf(state.lesson).length;
  state.lesson = addSection(state.lesson, section);
  const replaced = before + 1 - sectionsOf(state.lesson).length;
  updateLessonInfo();
  updateButtons();
  toast(`Learned this section: ${clock(section.length / FRAME_RATE)} of music, ${plural(section.turns.length, "page turn")}` +
    (replaced ? `. It replaces ${replaced === 1 ? "an older section" : `${replaced} older sections`} of the same music.` : ""), 3500);
  keepData();
  saveLesson(state.key, state.lesson).catch(() => toast("Couldn’t save what was learned on this device.", 3000));
}

// Practicing one hand: the reference is the sheet music's notes for that hand only (built once per piece and hand)
let hands = "both"; // "both", "left" or "right"
const handCache = new Map(); // `${key}|${hand}` -> { sec, lesson }
// The sheet music as it was added (parts chosen, pages placed), from a section
// (bars mended to the printed counts and notes corrected as when it was added, so its bars are the section's own: the
// one-hand and partner references and Hear the music share the section's bar boxes and play order; all: every part;
// learned: with the bars and trills learned from playing too, note for note what the first follower goes by)
function scoreOf(sec, { all = false, learned = false } = {}) {
  let score = scoreAsFollowed(sec, all);
  const o = sec.options || {};
  if (learned && o.bars) score = applyBars(score, o.bars);
  if (learned && o.trills) score = applyTrills(score, o.trills);
  if (o.pageStarts && o.pageStarts.length) score = withPageStarts(score, sec.barAnchors ? o.pageStarts.map((n) => printedToReading(n, sec.barAnchors)) : o.pageStarts, o.firstPage || 1);
  else score = shiftPages(score, o.firstPage || 1);
  return score;
}
function handLesson(hand) {
  const sec = scoreSectionOf();
  if (!sec || hand === "both" || !sec.scoreFile) return state.lesson;
  const key = `${state.key}|${hand}`;
  const had = handCache.get(key);
  if (had && had.sec === sec) return had.lesson; // (the same sheet music: made again, e.g. at a new tempo, it is made again)
  const score = keepHand(scoreOf(sec), hand);
  if (!score.measures.some((m) => m.notes.length)) throw new Error(`the sheet music has no ${hand}-hand notes`);
  const hs = scoreSection(score, sec.tempoScale > 0 && sec.tempoScale !== 1 ? { ...SCORE_SETTINGS, tempoScale: sec.tempoScale } : SCORE_SETTINGS);
  for (const k of PLACE_KEYS) hs[k] = sec[k];
  hs.hand = hand;
  const lesson = { version: 2, sections: [hs] };
  handCache.set(key, { sec, lesson });
  return lesson;
}
async function setHands(hand) {
  if (mode !== "idle") return;
  hands = hand;
  updateButtons();
  if (hand === "both") { toast("Both hands", 1200); return; }
  await landed(); // (what follows takes the screen for a moment: first the mark gets to its place)
  if (hands !== hand || mode !== "idle") return; // (another hand was chosen, or Follow made it ready itself)
  setStatus(`Learning the ${hand} hand…`);
  await breathe();
  try {
    handLesson(hand);
    setStatus(null);
    toast(`${hand === "left" ? "Left" : "Right"} hand only: Follow listens for it, and Hear the music plays it`, 3000);
  } catch (err) {
    setStatus(null);
    hands = "both";
    toast(`Couldn’t: ${err.message || err}`, 3000);
  }
  updateButtons();
}
for (const b of $("handsChoice").querySelectorAll("button")) b.addEventListener("click", () => setHands(b.dataset.hand));

// Playing with a partner (2026-12-19, the owner's lesson: the teacher played the second piano while Follow listened for
// the solo part only): Follow can listen for every part of the sheet music, the pianist's and the other piano's or the
// accompaniment's. Offered when parts the pianist doesn't play hold a good share of the notes. Three choices per piece
// (localStorage pt-partner; owner, same day: "switches automatically ... the toggle is just a safety"): Automatic (the
// default), Alone, With a partner. While following such a piece a second follower listens for every part beside the
// pianist's own (`partnerF`, `aloneF`; `follower` is the one in charge). Automatic starts alone and lets the partner's
// follower lead once a partner is heard (engine/partnerwatch.js: the partner's own passages followed, where the
// pianist's part rests); choosing Alone or With a partner, even while following, puts that one in charge at once.
// Nothing is learned from a session a partner's follower led (takes, tempo, corrected notes): the partner's sound is in it.
const partnerCache = new Map(); // key -> { sec, lesson } with every part
const partnerBuilds = new Map(); // key -> Promise of the lesson (made in partnerworker.js, off the screen's thread)
let aloneF = null, partnerF = null, partnerWatch = null, followSession = 0, noteFollow = null;
// (voters: more followers of the pianist's own part, at tempos a little apart; the place most of them name is shown,
// engine/voters.js)
let voters = [], vote = new Vote(), steady = new Steady(), heldPlaces = new HeldPlaces(), voteMade = null, jumps = 0, lastLead = null, lastMoves = 0, frameWork = 0, slow = false;
function followers() { return [aloneF, ...voters, partnerF].filter(Boolean); }
// Marking while following (owner, 2026-12-19: "when the user is using the mark feature while following is on, the
// page doesn't jump to random places"): the app turns no page by itself while Mark is on (turns, jumps, rest turns,
// half-page peeks, loop pages); the pianist's own turns still work. On Done, following goes on from the page showing,
// as if the pianist had turned to it (markDone).
function pagesHeld() { return mode === "follow" && marks.markMode; }
let heldTurns = 0;
function holdTurn(page, how) {
  heldTurns++;
  if (tape) tape.event(lastFrameTime, "held", { page, how });
}
function partnerOf(sec) {
  const parts = (sec && sec.partList) || [], mine = sec && sec.options && sec.options.parts;
  if (!mine || !mine.length || parts.length < 2 || parts.some((p) => p.notes === undefined)) return false;
  const total = parts.reduce((n, p) => n + (p.notes || 0), 0);
  const other = parts.reduce((n, p, i) => n + (mine.includes(i) ? 0 : p.notes || 0), 0);
  return other >= 100 && other >= 0.1 * total;
}
function partnerMap() { try { return JSON.parse(localStorage.getItem("pt-partner") || "{}") || {}; } catch { return {}; } }
// "auto", "alone" or "partner" ("true" from the two-choice menu of the same day: With a partner)
function partnerChoice(key = state.key) {
  const v = key ? partnerMap()[key] : undefined;
  return v === true || v === "partner" ? "partner" : v === "alone" ? "alone" : "auto";
}
function partnerCan() { const sec = scoreSectionOf(); return !!(state.key && sec && sec.scoreFile && partnerOf(sec)); }
function partnerOn() { return partnerCan() && partnerChoice() === "partner"; }
function partnerLeads() { return !!(partnerF && follower === partnerF); }
function partnerSettings(sec) { return sec.tempoScale > 0 && sec.tempoScale !== 1 ? { ...SCORE_SETTINGS, tempoScale: sec.tempoScale } : SCORE_SETTINGS; }
function partnerLesson() { // the lesson with every part when it is made (else null: ensurePartnerLesson makes it)
  const sec = scoreSectionOf(), had = sec && partnerCache.get(state.key);
  return had && had.sec === sec ? had.lesson : null;
}
// sheet music made off the screen's thread (partnerworker.js)
function sectionInBackground(score, settings) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("partnerworker.js", import.meta.url), { type: "module" });
    const done = (go, x) => { worker.terminate(); go(x); };
    worker.onmessage = (e) => (e.data && e.data.ok ? done(resolve, e.data.section) : done(reject, new Error(e.data && e.data.error)));
    worker.onerror = () => done(reject, new Error("no worker"));
    worker.postMessage({ score, settings });
  });
}
const PLACE_KEYS = ["layout", "measures", "pages", "name", "order", "scoreFile", "options", "barAnchors", "partList", "barInfo"];
// The lesson followed, made again at the other followers' tempos (engine/voters.js), one after another in the background;
// join(lesson, i) as each is ready. When that fails, Follow goes by the followers it has
async function makeVoters(lesson, join) {
  const sec = sectionsOf(lesson).find((x) => x.fromScore && x.scoreFile);
  if (!sec) return;
  if (!voteMade || voteMade.sec !== sec) voteMade = { sec, sections: [] };
  let score;
  const { sections } = voteMade, make = async (tempo) => {
    score ||= sec.hand ? keepHand(scoreOf(sec), sec.hand) : scoreOf(sec, { learned: true });
    const vs = await sectionInBackground(score, { ...SCORE_SETTINGS, tempoScale: (sec.tempoScale || 1) * tempo });
    if (vs.played[vs.length - 1] !== sec.played[sec.length - 1]) throw new Error("not the same bars");
    for (const k of PLACE_KEYS) vs[k] = sec[k];
    return vs;
  };
  for (const [i, { tempo }] of VOTE_SETTINGS.others.entries()) {
    const made = (sections[i] ||= make(tempo));
    try { await made; } catch (e) { delete sections[i]; throw e; } // (the next Follow tries again)
    const vs = await made;
    join({ version: 2, sections: sectionsOf(lesson).map((x) => (x === sec ? vs : x)) }, i);
  }
}
function partnerSectionFrom(ps, sec) {
  for (const k of PLACE_KEYS) ps[k] = sec[k];
  ps.partner = true;
  return { version: 2, sections: [ps] };
}
function ensurePartnerLesson() {
  const sec = scoreSectionOf(), key = state.key;
  if (!sec || !key || !sec.scoreFile || !partnerOf(sec)) return Promise.resolve(null);
  const ready = partnerLesson();
  if (ready) return Promise.resolve(ready);
  const had = partnerBuilds.get(key);
  if (had && had.sec === sec) return had.promise;
  let score;
  try { score = scoreOf(sec, { all: true }); } catch { return Promise.resolve(null); }
  const settings = partnerSettings(sec);
  const promise = sectionInBackground(score, settings).catch(() => scoreSection(score, settings)).catch(() => null).then((ps) => {
    if (partnerBuilds.get(key)?.promise === promise) partnerBuilds.delete(key);
    if (!ps) return null;
    const lesson = partnerSectionFrom(ps, sec);
    partnerCache.set(key, { sec, lesson });
    return lesson;
  });
  partnerBuilds.set(key, { sec, promise });
  return promise;
}
// a piece with a partner's part, opened and idle: make that part ready before Follow, in the background
let warmFor = null;
function warmPartner() {
  if (mode !== "idle" || hands !== "both" || !partnerCan() || partnerChoice() === "alone") return;
  const sec = scoreSectionOf();
  if (warmFor === sec || partnerLesson()) return;
  warmFor = sec;
  setTimeout(() => { if (mode === "idle" && partnerCan() && scoreSectionOf() === sec) ensurePartnerLesson(); }, 1500);
}
// tests (under webdriver only): pt-test-partner-sound lets the watch hear a partner by sound alone (no note recognizer)
function partnerTest() { try { return navigator.webdriver && localStorage.getItem("pt-test-partner-sound") ? { notes: false } : undefined; } catch { return undefined; } }
function voting() { return voters.length > 0 && !partnerLeads() && !pagesHeld(); }
// is the follower in charge sure of its place, and are enough of them there after a jump (engine/voters.js, sure first)?
const jumpHeld = () => voting() && vote.held, placeSure = () => follower.status === "following" && !follower.unsure && !jumpHeld();
// the pianist turned to this page: what is heard on it counts at once
function pianistTurned(page) { vote.told(pagesShown(page)); for (const F of followers()) F.pianistTurned(page); }
// the page the follower in charge asks for
function followTurn(page, why) {
  if (pagesHeld()) { holdTurn(page, why === "jump" ? "jump" : "auto"); return; }
  const t = performance.now(), turn = { page, time: lastFrameTime, how: why === "jump" ? "jump" : "auto" };
  turnLog.push(turn);
  show(page).then(() => { turn.ms = Math.round(performance.now() - t); if (tape) tape.event(lastFrameTime, "drawn", { page, ms: turn.ms }); }); // (how long the pianist waited for the picture)
  flashMode(why === "jump" ? `Found you on page ${page}` : `Turned to page ${page}`);
}
// who leads while following: the partner's follower or the pianist's own
function leadWith(F, why) {
  if (!F || follower === F || mode !== "follow" || (F === aloneF && follower !== partnerF)) return;
  follower = F;
  F.page = state.page;
  vote = new Vote(pagesShown(state.page), F); // (the old one knows nothing of what was played meanwhile)
  movesSeen = -1; // the highlight goes straight to the new follower's bar
  if (F === partnerF) {
    sessionPartner = true;
    flashMode(why === "heard" ? "Hearing a partner: listening for their part too" : "Listening for your partner’s part too");
  } else flashMode("Listening for your part only");
  if (tape) tape.event(lastFrameTime, "partner", { lead: F === partnerF ? "partner" : "alone", why });
  updateButtons();
}
async function setPartner(choice) {
  if (!state.key || !partnerCan() || hands !== "both" || (mode !== "idle" && mode !== "follow")) return;
  const { key } = state, map = partnerMap();
  if (choice === "auto") delete map[key]; else map[key] = choice;
  try { localStorage.setItem("pt-partner", JSON.stringify(map)); } catch {}
  updateButtons();
  if (mode === "follow") {
    if (choice === "alone") leadWith(aloneF, "chosen");
    else if (choice === "partner") {
      if (partnerF) leadWith(partnerF, "chosen");
      else flashMode("Learning your partner’s part…");
    } else if (partnerWatch && partnerWatch.heard) leadWith(partnerF, "heard");
    else leadWith(aloneF, "chosen");
    return;
  }
  if (choice === "alone") { toast("Playing alone: Follow listens for your part", 2000); return; }
  const wasReady = !!partnerLesson();
  if (!wasReady) setStatus("Learning your partner’s part…");
  const lesson = await ensurePartnerLesson();
  if (!wasReady) setStatus(null);
  if (!lesson && choice === "partner") { const m = partnerMap(); delete m[key]; try { localStorage.setItem("pt-partner", JSON.stringify(m)); } catch {} }
  if (state.key !== key) return;
  if (!lesson) {
    toast("Couldn’t learn your partner’s part", 3000);
  } else toast(choice === "partner" ? "With a partner: Follow listens for their part too" : "Automatic: Follow listens for a partner, and for their part too once it hears one", 3000);
  updateButtons();
}
for (const b of $("partnerChoice").querySelectorAll("button")) b.addEventListener("click", () => setPartner(b.dataset.partner));

async function startFollow() {
  if (!state.lesson || mode !== "idle") return;
  closePanels();
  // (a section taught before 2026-12-24 on a piano out of tune holds what was heard at A440: the same is listened for)
  mic.tune = sectionsOf(state.lesson).every((s) => s.fromScore || s.learned || s.tuned);
  const ready = startMic();
  stopNoteCheck(); // it would slow the listening down
  stopHear();
  let lesson = state.lesson;
  try { lesson = handLesson(hands); } catch { hands = "both"; }
  // a piece with a partner's part (both hands): a second follower listens for every part (made in the background: when
  // it isn't ready yet, it joins once it is)
  const partnerChoose = hands === "both" && partnerCan() ? partnerChoice() : null;
  const withPartner = partnerChoose === "partner";
  mode = "follow"; lineAt = -1;
  // Pick up where you left off: the bar the follower was at when the last session stopped, when this is still the page
  // it was on (or the one before or after): copies of the same music elsewhere then lose to that place
  const last = lastPlace && lastPlace.key === state.key && Math.abs(lastPlace.page - state.page) <= 1 ? lastPlace : null;
  // what was learned from the pianist's playing: a second opinion on the sheet music's places (engine/hindsight.js)
  const opinions = hands === "both" ? ownTakes(scoreSectionOf()) : null;
  if (opinions) ensureSameAs(scoreSectionOf());
  // Start from the page on screen: the pianist may begin anywhere, and the page is a hint where
  const session = ++followSession;
  const followOn = (F) => (page, why) => {
      // Looping a passage that ends on this page: the music reaching the page's end means the pianist is about to go
      // back to the loop's first bar, not on to the next page (owner, 0.6.0.2). Hold the turn; if they do play on past
      // the loop, loopCatchUp turns as soon as it hears them there.
      if (why !== "jump" && page > loopEndPage() && !pagesHeld()) { F().page = state.page; return; }
      // a follower not in charge turns no pages: it stays on the page showing (one that votes keeps the page it would show)
      if (F() !== follower) { if (partnerLeads() || F() === partnerF) F().page = state.page; return; }
      if (voting() && (why === "jump" || !vote.counts(F()))) return; // (found somewhere else: the vote decides, see takeVote)
      followTurn(page, why);
    };
  const startPage = state.page;
  aloneF = new Follower(lesson, {
    page: startPage,
    opinions,
    resume: last ? resumeFrame(lesson, last.played) : -1,
    settings: followSettings(),
    onTurn: followOn(() => aloneF),
  });
  follower = lastLead = aloneF;
  partnerF = null; partnerWatch = null; noteFollow = null; jumps = lastMoves = frameWork = 0; slow = false; steady = new Steady(); heldPlaces = new HeldPlaces();
  voters = [];
  makeVoters(lesson, (l, i) => {
    if (session !== followSession || mode !== "follow" || slow) return;
    const set = followSettings(), { window } = VOTE_SETTINGS.others[i];
    const F = new Follower(l, { page: state.page, opinions, settings: { ...set, notes: { ...set.notes, match: { ...set.notes.match, window } } }, resume: last ? resumeFrame(l, last.played) : -1, onTurn: (page, why) => followOn(() => F)(page, why) });
    if (noteFollow) F.useNoteSettings(noteFollow);
    // ("I'm here" a moment ago: it goes on from where the one in charge is)
    const told = aloneF.told && (aloneF.clock || 0) - aloneF.told.clock < 30 * FRAME_RATE && follower.status === "following" ? follower.lesson.played[follower.position] : -1;
    if (told >= 0) F.tellPlace(told);
    if (!voters.length) vote = new Vote(pagesShown(state.page), follower); // (until now the first one was followed alone)
    voters.push(F);
  }).catch(() => {});
  const addPartner = (pl) => {
    if (!pl || session !== followSession || mode !== "follow" || partnerF) return;
    const ps = sectionsOf(pl)[0], sc = scoreSectionOf();
    partnerF = new Follower(pl, { page: state.page, settings: followSettings(), resume: last ? resumeFrame(pl, last.played) : -1, onTurn: followOn(() => partnerF) });
    if (noteFollow) partnerF.useNoteSettings(noteFollow);
    let rests = null;
    try { rests = partnerRests(scoreOf(sc, { all: true }), (sc.options && sc.options.parts) || []); } catch {}
    partnerWatch = rests && ps ? new PartnerWatch(rests, partnerTest()) : null;
    if (partnerChoice() === "partner") leadWith(partnerF, "chosen");
  };
  if (partnerChoose) {
    const ready = partnerLesson();
    if (ready) addPartner(ready);
    else ensurePartnerLesson().then(addPartner);
  }
  const sec = scoreSectionOf();
  practice = null;
  // the practice report follows the pianist's own part (the same bars and played order in both lessons)
  if (sec && aloneF.lesson.order) {
    const F = aloneF;
    practice = new PracticeLog(F.lesson, Array.from(F.lesson.order), barInfoOf(sec), (f, j) => F.cost(f, j));
    sessionNotes = new HeardNotes();
    if (loop) practice.setLoop(...playedRange(loop));
  }
  loopState = { endReached: false, quiet: 0, reps: 0, last: null };
  ladder.seen = 0;
  sessionHands = hands;
  sessionPartner = withPartner;
  sessionPage = state.page;
  sessionFrom = null; savedAs = 0;
  startRecording();
  startNoteListening();
  updateButtons();
  updateModebar();
  stepAside(2500);
  try {
    await ready;
  } catch (err) {
    stopMode();
    showMicProblem(err);
  }
}

// Calibrate to my piano was tried in 0.8 and removed before 1.0 (owner: it would mislead the app on another piano or in
// another room). Leftovers from a device that tried it are cleared; pieces whose sheet music was made with it (voiceTag)
// are made again with the standard sound when opened (relayout).
try { localStorage.removeItem("pt-calibration"); localStorage.removeItem("pt-calibrate-test"); } catch {}

// Pause: the microphone is off, so the engine's clock stands still, and with it the time, the recording and the
// followers. Resume goes on with the same session. What was played is saved at once: the iPad may close an app that
// was left.
function pauseFollow() {
  if (mode !== "follow" || paused) return;
  paused = true;
  micLost = null;
  micCheck = false;
  stopMic(true);
  if (noteListener) noteListener.pause();
  clearEar();
  if (practice) practice.pause();
  noteLastPlace();
  if (tape) { tape.event(lastFrameTime, "pause"); saveTape(tape); }
  saveSession(false);
  updateButtons();
  updateModebar();
  setQuiet(locked || marks.markMode);
}
async function resumeFollow() {
  if (!paused) return;
  paused = false;
  lastFrameWall = 0;
  const ready = startMic(); // must begin inside the tap
  stopNoteCheck(); // it would slow the listening down
  if (noteListener) noteListener.resume();
  if (tape) tape.event(lastFrameTime, "resume");
  updateButtons();
  updateModebar();
  stepAside(2500);
  const session = followSession;
  try {
    await ready;
  } catch (err) {
    if (session !== followSession || mode !== "follow") return;
    pauseFollow();
    showMicProblem(err);
  }
}

function resumeFrame(lesson, p) {
  const L = flattenLesson(lesson);
  for (let j = 0; j < L.length; j++) if (L.played[j] === p) return j;
  return -1;
}
// where the pianist is, in played order: while a jump is held, where they were before it; -1 when it isn't known
function playedNow() {
  if (jumpHeld()) return vote.at && vote.at.played < 1e6 ? vote.at.played : -1; // (above: a section taught by playing)
  return follower.status === "following" ? follower.lesson.played[follower.position] : -1;
}
function noteLastPlace() {
  const p = follower ? playedNow() : -1;
  if (p < 0) return;
  lastPlace = { key: state.key, played: p, page: jumpHeld() ? state.page : follower.pageAt[follower.position] };
  saveLesson(`${state.key}|last`, lastPlace).catch(() => {});
}

function stopMode(quiet = false) {
  micLost = null;
  if (mode === "teach") teach = null;
  stopNoteListening();
  if (mode === "follow") noteLastPlace();
  if (mode === "replay") { stopReplay(); return; }
  if (mode === "follow") keepRecording();
  if (mode === "follow") { if (!quiet) finishPractice(); else if (savedAs) saveSession(); }
  practice = null;
  paused = false;
  mic.keep = null;
  mode = "idle";
  follower = aloneF = partnerF = null;
  voters = [];
  partnerWatch = null;
  marker.hidden = true;
  smoother.reset();
  releaseMic();
  updateButtons();
  updateModebar();
  setQuiet(false);
}

// For automated tests and troubleshooting: the audio clock, and every page turn with its time
let lastFrameTime = 0;
let sessionFrom = null; // the clock at the session's first frame
let heardAt = 0; // the date and time of its last one
const sessionSeconds = () => (sessionFrom === null ? 0 : Math.floor(lastFrameTime - sessionFrom + 1e-6)); // (on the screen and in the history)
const turnLog = [];
window.pageTurner = {
  // for tests: the microphone taken away (its sound cut off) and the iPad refusing to start it again without a tap
  stallMic: () => { if (mic.source) mic.source.disconnect(); },
  slowDrawing: (ms) => { slowDrawing = ms; }, // a page takes this much longer to draw, as a big scan does on an iPad
  refuseMic: (on) => { micTestRefuse = !!on; },
  micLost: () => (micLost ? { shown: micLost.shown } : null),
  micTime: () => mic.time,
  // not the moment to load the app anew for an update (index.html)
  get busy() { return mode !== "idle" || reader.active.length > 0 || applying.size > 0; },
  get library() { return library; },
  get audioTime() { return lastFrameTime; },
  get mode() { return mode; },
  get paused() { return paused; },
  get micOn() { return mic.running; },
  get page() { return state.page; },
  turns: turnLog,
  // the measure boxes on the page on screen (page fractions), for tests
  layoutOnPage: () => { const sec = scoreSectionOf(); return sec && sec.layout ? sec.layout.map((b, i) => b && b.page === state.page ? { ...b, n: sec.barInfo && sec.barInfo[i] ? sec.barInfo[i].number : "", rest: !!(sec.rests && sec.rests[i]) } : null).filter(Boolean) : []; },
  get view() { return { ...view, twoUp: isTwoUp(), shown: shown.map((e) => e.page) }; },
  get locked() { return locked; },
  get quiet() { return quiet; },
  showTour: () => showTour(),
  barNumbers: () => pageBarNumbers(state.key), // the bar numbers printed on the open piece's pages, for tests
  // Learn from my playing: what was learned for the open piece, whether it is learning now, and the takes the follower
  // listens with (coarse positions), for tests
  get takes() { return { learning: learningTakes, takes: own && own.key === state.key ? own.takes.length : 0, seconds: own && own.key === state.key ? own.takes.reduce((n, t) => n + t.length, 0) / FRAME_RATE : 0, usable: !!ownTakes(scoreSectionOf()) }; },
  get opinions() { return aloneF && aloneF.searcher.opinion ? aloneF.searcher.opinion.table.length : 0; },
  get settings() { return { ...settings }; },
  set noteCheckLimit(s) { noteCheckLimit = s; },
  set soundKept(s) { soundKept = s; },
  get notecheck() { return lastReport && lastReport.notecheck ? { checked: lastReport.notecheck.checked, missed: lastReport.notecheck.missed, wrong: lastReport.notecheck.wrong } : null; },
  get setlist() { return setlist ? { name: setlist.list.name, index: setlist.index, count: setlist.list.items.length } : null; },
  marks: () => marks.data(),
  // the picked marking's handles on the screen (tests): { page, center, turn, size } in client pixels, or null
  markHandles: () => {
    const sel = marks.selected, c = sel && marks.layers.get(sel.page);
    if (!c || !c.isConnected) return null;
    const r = c.getBoundingClientRect(), k = c.crop, sx = r.width / (k.x1 - k.x0), sy = r.height / (k.y1 - k.y0);
    const g = marks.geometry(sel.s, sx, sy, 1), at = (p) => ({ x: r.left + p[0] - k.x0 * sx, y: r.top + p[1] - k.y0 * sy });
    return { page: sel.page, center: at(g.c), turn: at(g.handle), size: at(g.corner), guides: marks.guides.length };
  },
  get key() { return state.key; },
  get hands() { return hands; },
  get partner() { return partnerOn(); }, // With a partner chosen for this piece
  get partnerChoice() { return partnerCan() ? partnerChoice() : null; }, // "auto", "alone" or "partner"
  get partnerLeads() { return partnerLeads(); }, // following: the partner's follower is in charge
  get partnerReady() { return !!partnerLesson(); },
  get followers() { return followers(); }, // following: the first one, those that vote beside it, the partner's
  get heldTurns() { return heldTurns; }, // automatic turns held while marking (since Mark was turned on)
  setMarkMode: (on) => setMarkMode(!!on),
  get partnerHeard() { return partnerWatch ? (partnerWatch.heard ? partnerWatch.at : false) : null; },
  get sessionPartner() { return sessionPartner; },
  get hearing() { return hear ? { played: hearPlayed(), speed: hear.speed, seconds: hear.starts[hear.starts.length - 1] - hear.starts[hear.k0] } : null; },
  get loop() { return loop ? { ...loop } : null; },
  get zoom() { return { ...zoom }; },
  // the sheet music's bar lengths as followed (bars read too long fitted to the meter, 1.2.1), for tests
  // the tempo the sheet music is made at (1: as printed; engine/tempo.js, 1.2.3), for tests
  get tempo() { const sec = scoreSectionOf(); return sec ? { scale: sec.tempoScale || 1, taughtAt: sec.taughtAt || 0 } : null; },
  get clefHeard() { return sessionNotes ? sessionNotes.notes : []; },
  get clefs() { const sec = scoreSectionOf(); return { fixes: (sec && sec.options && sec.options.clefs) || [], bars: (sec && sec.options && sec.options.bars) || [], trills: (sec && sec.options && sec.options.trills) || [], last: lastClefs, key: state.key, heard: sessionNotes ? sessionNotes.notes.length : 0 }; },
  // the played order's length and the play order's version it was made with (1.2.3.1: 1, 1.2.4: 2), for tests
  get played() { const sec = scoreSectionOf(); return sec && sec.order ? { length: sec.order.length, endings: sec.endings || 0, taughtAt: sec.taughtAt || 0 } : null; },
  get meters() { const sec = scoreSectionOf(); return sec ? { fitted: !!sec.meters, taughtAt: sec.taughtAt || 0, quarters: (sec.barInfo || []).map((b) => b.quarters) } : null; },
  get scoreVoiceTag() { const sec = scoreSectionOf(); return sec ? sec.voiceTag || 0 : null; },
  get followBar() { const p = follower ? playedNow() : -1; return p >= 0 ? follower.lesson.order[p] : null; },
  get lastPlace() { return lastPlace ? { ...lastPlace } : null; },
  get tempoTries() { return tempoTried ? { ...tempoTried } : null; }, // the last tempo tries (1.2.5)
  get tempoTrying() { return !!tempoTry; },
  get learned() { return sectionsOf(state.lesson).filter((s) => s.learned).map((s) => s.bars); },
  get replaying() { return replay ? { title: replay.R.title || "Last session", duration: replay.R.duration } : null; },
  // pieces read again with today's reader (1.1), for tests: look now, what happened, and the open piece's reading
  rereadNow: () => rereadTick(),
  get reread() { return rereadState(); },
  get rereadAllowed() { return rereadAllowed(); },
  get reading() { const sec = scoreSectionOf(); return sec ? { readByApp: !!sec.readByApp, readerVersion: sec.readerVersion ?? null, source: sec.source ?? null, measures: sec.measures, taughtAt: sec.taughtAt || 0, parts: sec.options && sec.options.parts } : null; },
  get whatsNew() { return { open: !$("whatsNew").hidden, seen: whatsNewSeen() }; },
  get tester() { return { on: testerOn, status: tester ? { ...tester.status } : null, taping: !!tape }; }, // test sessions (tester builds)
  sendTests: () => (tester ? tester.send() : 0),
};

function onFrame(frame) {
  lastFrameTime = frame.time;
  const heard = hearing.update(frame);
  if (!$("helpPanel").hidden && $("micCheck").open) drawEar(heard); // no need to redraw the note display while it's hidden
  if (mode === "teach" && teach) {
    teach.frames.push({ chroma: frame.chroma, onset: frame.onset, sounding: frame.sounding });
    if (teach.frames.length % 25 === 0) updateModebar();
  } else if (mode === "follow" && follower) {
    sessionFrom ??= frame.time;
    heardAt = Date.now();
    showTime();
    // (frames held up a third of a second or more: the iPad is busy, page drawing stutters; listen for notes less often)
    const wall = performance.now();
    if (noteListener && lastFrameWall && wall - lastFrameWall > 330) noteListener.fellBehind();
    lastFrameWall = wall;
    const st = follower.push(frame);
    for (const F of followers()) if (F !== follower) F.push(frame);
    if (voting()) takeVote();
    // (a frame is 20 ms of playing: when the followers need more than half of that, over some seconds, the ones not in charge go)
    frameWork += (performance.now() - wall - frameWork) / 250;
    if (frameWork > 10) {
      const were = voting();
      slow = true; voters = voters.filter((F) => F === follower);
      if (were && !voting() && Math.min(follower.page, state.count) !== state.page) pianistTurned(state.page); // (at a place that doesn't count yet: it looks again, from this page)
    }
    if (follower === lastLead && (follower.moves || 0) !== lastMoves) jumps++;
    lastLead = follower; lastMoves = follower.moves || 0;
    // Automatic: the partner's follower leads once a partner is heard
    if (partnerF && partnerWatch && !partnerLeads() && partnerChoice() === "auto" && partnerWatch.update(frame, partnerF, state.page)) leadWith(partnerF, "heard");
    if (practice) {
      const F = partnerLeads() ? aloneF : follower, held = F === follower && jumpHeld(), moves = partnerLeads() ? aloneF.moves || 0 : jumps;
      const p = F.status === "following" && !F.unsure ? placeIn(aloneF, F) : -1;
      practice.record(frame, steady.step(F, held ? -1 : p, moves), moves, (metro.running && metro.sound) || frame.speech);
      for (const [i, q] of heldPlaces.step(practice.n - 1, p, held, aloneF.lesson.played)) practice.placeAt(i, q);
      if (loop) loopFrame(frame, placeSure());
    }
    restTurn(frame);
    if (tape) tapeSample(frame.time);
    if (frame.index % 5 === 0) updateModebar(st);
    if (frame.index % 5 === 0 && !(follower.lesson.layout)) halfTurnByTime();
    if (frame.index % 2 === 0) drawMarker();
  }
}

// The followers vote (engine/voters.js): another one leads once more of them are where it is. Within a bar of where the
// highlight is, nothing jumps
function takeVote() {
  // (its clock stands still in silence and while someone talks, as the followers do)
  const was = follower, { lead, page } = vote.step([aloneF, ...voters], follower, state.page, (aloneF.clock || 0) / FRAME_RATE);
  if (lead !== was) {
    const far = Math.abs(place(lead, "played") - place(was, "played")) > VOTE_SETTINGS.near;
    if (tape && far) tape.event(lastFrameTime, "move", { why: "vote", fromBar: was.lesson.played[was.position], toBar: lead.lesson.played[lead.position], fromPage: was.pageAt[was.position], toPage: lead.pageAt[lead.position] });
    if (tape) tape.lastMove = lead.lastMove;
    follower = lead;
    movesSeen = far || movesSeen !== (was.moves || 0) ? -1 : lead.moves || 0; // (a jump the highlight hasn't followed yet stays one)
    if (far) jumps++;
  }
  if (Math.min(page, state.count) !== state.page) followTurn(page, "jump"); // (sheet music can have more pages than the PDF)
  // a page that two of them name but that doesn't count yet: drawn already (a big scan takes a second), so it stands there at once when it does
  else if (vote.found?.held[1] !== undefined && vote.found.page !== ahead && drawn === showToken && !pagesHeld()) { // (not while another one is on its way)
    const far = pagesShown(ahead = vote.found.page).filter((p) => p <= state.count);
    drawAhead(far, [...shown.map((x) => x.page), ...near, ...far]);
  }
}

// The pianist's part rests from where they are to the end of the page (the orchestra plays on, in a concerto): the
// music they'll play next is on the next page, so turn once they have stopped, instead of waiting for music in the
// sheet music (the orchestra's, in a solo edition) they won't play. Bars of rest are seen on the page itself
// (addScore: their staves hold no notes). A bar of slack either way, for sheet music numbered a little differently.
let restQuiet = 0, restTurned = 0;
function restTurn(frame) {
  restQuiet = frame.sounding ? 0 : restQuiet + 1;
  const sec = follower.lesson.layout ? scoreSectionOf() : null;
  if (!sec || !sec.rests || !sec.layout || follower.status !== "following" || jumpHeld() || restTurned === state.page) return;
  if (restQuiet < 0.6 * FRAME_RATE || state.page >= state.count || isTwoUp() || view.half) return;
  const m = follower.lesson.order[follower.lesson.played[follower.position]];
  const box = sec.layout[m];
  if (!box || box.page !== state.page) return;
  const later = [];
  sec.layout.forEach((b, i) => { if (b && b.page === state.page && i > m) later.push(i); });
  if (!later.length) return;
  const resting = later.every((i) => sec.rests[i]) || (restQuiet >= 1.5 * FRAME_RATE && later.slice(1).length && later.slice(1).every((i) => sec.rests[i]));
  if (!resting) return;
  const page = state.page + 1;
  if (page > loopEndPage()) return; // looping a passage on this page: they go back, not on
  if (pagesHeld()) return;
  restTurned = state.page;
  show(page);
  for (const F of followers()) F.page = page;
  turnLog.push({ page, time: lastFrameTime, how: "rest" });
  flashMode(`Turned to page ${page}`);
}

let flash = { text: "", until: 0 };
function flashMode(text) {
  flash = { text, until: performance.now() + 1500 };
  updateModebar();
}

function showTime() {
  const text = clock(sessionSeconds());
  if ($("sessionTime").textContent !== text) $("sessionTime").textContent = text;
}

function updateModebar(st = follower && follower.state()) {
  const lost = !!(micLost && micLost.shown && mode !== "idle");
  modebar.hidden = mode === "idle" || mode === "replay" || mode === "hear";
  modebar.dataset.mode = mode;
  $("micAgain").hidden = !lost;
  if (lost && (locked || marks.markMode)) setQuiet(true); // (the warning in the corner is all that shows then)
  let sure = false;
  if (lost) {
    modeText.textContent = "Not hearing the microphone: another app may be using it";
  } else if (paused) {
    modeText.textContent = "Paused";
  } else if (mode === "teach") {
    const secs = teach ? teach.frames.length / FRAME_RATE : 0;
    modeText.textContent = `Teaching from page ${teach ? teach.startPage : state.page} · ${clock(secs)} · ${plural(teach ? teach.turns.length : 0, "page turn")}`;
  } else if (mode === "follow" && st) {
    let text;
    if (st.status === "waiting") text = "Start playing anywhere on this page";
    else if (st.status === "searching" || jumpHeld()) text = "Listening for where you are";
    else if (st.unsure) text = "Not sure where you are";
    else {
      sure = true;
      const sec = scoreSectionOf(), m = sec && follower.lesson.measure ? follower.lesson.measure[follower.position] : -1;
      text = m >= 0 ? `Bar ${barName(sec, m)}` : `${Math.round(st.progress * 100)}% through`;
    }
    if (loop && practice && st.status === "following" && loopState.reps) { text += ` · loop ${plural(loopState.reps, "time")}${loopState.last ? `, last ♩ ${Math.round(loopState.last)}` : ""}`; sure = false; }
    if (performance.now() < flash.until) { text = flash.text; sure = false; }
    if (modeText.textContent !== text) modeText.textContent = text;
  }
  if (modebar.dataset.sure !== String(sure)) { modebar.dataset.sure = String(sure); modebar.setAttribute("aria-live", sure ? "off" : "polite"); }
}

function updateButtons() {
  document.body.classList.toggle("live", mode === "follow" || mode === "teach");
  document.body.classList.toggle("paused", paused);
  $("sessionTime").hidden = pauseBtn.hidden = mode !== "follow";
  pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
  pauseBtn.querySelector("use").setAttribute("href", paused ? "#i-play" : "#i-pause");
  showTime();
  micBtn.disabled = paused;
  document.body.classList.toggle("barred", mode === "replay" || mode === "hear");
  pager?.update();
  forgetBtn.hidden = !sectionsOf(state.lesson).length || mode !== "idle";
  say(teachBtn, mode === "teach" ? "Done teaching" : "Teach");
  teachBtn.setAttribute("aria-pressed", String(mode === "teach"));
  teachBtn.disabled = !state.pdf || mode === "follow" || mode === "replay";
  say(followBtn.querySelector(".lbl"), mode === "follow" ? "Stop" : "Follow", [followBtn.querySelector("use"), mode === "follow" ? "#i-stop" : "#i-here"]);
  followBtn.setAttribute("aria-label", mode === "follow" ? "Stop" : "Follow"); // (its word hides in the corner and on phones)
  followBtn.setAttribute("aria-pressed", String(mode === "follow"));
  // without sheet music or teaching, Follow explains what to do instead of doing nothing
  followBtn.dataset.ready = String(!!state.lesson);
  followBtn.disabled = !state.pdf || mode === "teach" || mode === "replay";
  $("teachDone").hidden = mode !== "teach";
  $("pieceTitle").textContent = state.pdf ? keepKeys(fileName.textContent) : "ScoreAtlas";
  $("shareRecording").hidden = !lastRecording;
  scoreBtn.disabled = !state.pdf || mode !== "idle";
  applyBtn.disabled = mode !== "idle";
  const sec = scoreSectionOf();
  const placed = !!(sec && sec.layout && sec.layout.some(Boolean));
  loopBtn.querySelector(".lbl").textContent = loopPick ? "Cancel picking the loop" : loop ? "Turn the loop off" : "Loop a passage";
  $("loopHint").textContent = loopPick === 1 ? "Now tap the first bar on the music" : loopPick === 2 ? "Now tap the last bar" : loop ? `Bars ${barName(sec, loop.from)}–${barName(sec, loop.to)}` : "Tap Loop, then the first and the last bar";
  loopBtn.setAttribute("aria-pressed", String(!!loop || !!loopPick));
  loopBtn.disabled = !placed || mode === "teach" || mode === "replay";
  for (const id of ["troubleBtn", "hearBtn"]) $(id).disabled = !placed || mode === "teach" || mode === "replay";
  for (const b of $("handsChoice").querySelectorAll("button")) { b.disabled = !sec || mode !== "idle"; b.setAttribute("aria-pressed", String(b.dataset.hand === (sec ? hands : "both"))); }
  $("practiceNote").hidden = placed;
  {
    const can = partnerCan(), choice = can ? partnerChoice() : "auto", following = mode === "follow";
    $("partnerRow").hidden = $("partnerNote").hidden = !can;
    for (const b of $("partnerChoice").querySelectorAll("button")) { b.disabled = !can || (mode !== "idle" && !(following && sessionHands === "both")) || hands !== "both"; b.setAttribute("aria-pressed", String(b.dataset.partner === choice)); }
    $("partnerNote").textContent = hands !== "both" ? "With one hand, Follow listens for that hand only."
      : following && partnerLeads() ? (choice === "auto" ? "Hearing a partner: Follow listens for their part too." : "Follow listens for your partner’s part too.")
      : following ? (choice === "auto" ? (partnerF ? "Hearing you alone. Follow switches when it hears a partner." : "Hearing you alone.") : "Follow listens for your part only.")
      : choice === "auto" ? "Automatic: Follow listens for your part, and for a partner’s too once it hears one (the other piano or the accompaniment)."
      : choice === "partner" ? "Follow listens for your partner’s part too (the other piano or the accompaniment). Nothing is learned from these sessions."
      : "Follow listens for your part only.";
  }
  $("practiceDot").hidden = !(loop || hands !== "both" || hear || partnerOn() || partnerLeads());
  warmPartner();
  $("replayBtn").hidden = !lastRecording;
  say($("hearBtn").querySelector("b"), hear ? "Stop the music" : "Hear the music");
  say(micBtn, micCheck ? "Stop" : "Check microphone");
  micBtn.setAttribute("aria-pressed", String(micCheck));
}

function updateLessonInfo() {
  const el = $("lessonInfo"), sections = sectionsOf(state.lesson);
  forgetBtn.hidden = !sections.length || mode !== "idle";
  resetForget();
  const fromScore = sections.find((s) => s.fromScore);
  const taught = sections.filter((s) => !s.fromScore && !s.learned);
  const learnedSecs = sections.filter((s) => s.learned);
  $("forgetLearnedBtn").hidden = !(learnedSecs.length || ownTakes(fromScore) || (fromScore && ((fromScore.tempoScale || 1) !== 1 || (fromScore.options && (fromScore.options.clefs || fromScore.options.bars || fromScore.options.trills))))) || mode !== "idle";
  const parts = [];
  if (fromScore) {
    const placed = fromScore.layout ? fromScore.layout.filter(Boolean).length : 0;
    parts.push(`Sheet music: ${plural(fromScore.measures || 0, "measure")} on ${plural(fromScore.pages || 0, "page")}` +
      (placed < (fromScore.measures || 0) ? ` (${placed} found on the pages for highlighting)` : "") + ".");
  }
  if (taught.length) {
    const secs = taught.reduce((n, s) => n + s.length, 0) / FRAME_RATE;
    const turns = taught.reduce((n, s) => n + s.turns.length, 0);
    parts.push(`Taught: ${plural(taught.length, "section")}, ${clock(secs)} of music, ${plural(turns, "page turn")}.`);
  }
  if (learnedSecs.length && fromScore) {
    const bars = learnedSecs.map((x) => `${barName(fromScore, (fromScore.order || [])[x.bars[0]] ?? x.bars[0])}–${barName(fromScore, (fromScore.order || [])[x.bars[1]] ?? x.bars[1])}`);
    parts.push(`Learned from your playing: bars ${bars.join(", ")}.`);
  }
  const takes = ownTakes(fromScore);
  if (takes) {
    const bars = new Set();
    for (const t of takes) for (let j = 0; j < t.length; j += 10) if (t.measure[j] >= 0) bars.add(t.measure[j]);
    parts.push(`Learned from your playing: ${clock(takes.reduce((n, t) => n + t.length, 0) / FRAME_RATE)} of it, in ${plural(bars.size, "bar")}.`);
  }
  if (fromScore && (fromScore.tempoScale || 1) !== 1) {
    const first = (fromScore.barInfo || []).find((b) => b.tempo > 0);
    parts.push(`At your tempo, learned from your playing (about ${Math.round((first ? first.tempo : 90) * fromScore.tempoScale)} quarter notes a minute).`);
  }
  if (!state.pdf) el.textContent = "";
  else el.textContent = parts.length ? parts.join(" ") : "This piece has no sheet music and hasn’t been taught yet.";
  const chip = $("readyChip"), ready = !!(state.pdf && parts.length);
  chip.hidden = !state.pdf;
  chip.classList.toggle("ready", ready);
  chip.textContent = ready ? "Ready to follow" : "Not ready yet";
  // ways to get sheet music: in plain sight until the piece has some, folded away after
  const more = $("musicMore");
  if (more.classList.contains("bare") !== !ready) { more.classList.toggle("bare", !ready); more.open = !ready; }
  // the note under the buttons: how to get going, or (once ready) what to do now
  $("turnNote").textContent = ready
    ? "Tap Follow and play, from wherever you like."
    : "Reading takes a minute or two. The PDF goes to ScoreAtlas’s reader and is deleted right after.";
  // sheet music the reader made: say plainly that reading can be wrong in places
  $("readCaveat").hidden = !(ready && fromScore && fromScore.readByApp);
  showScoreOptions(fromScore);
  updateReading();
}

// whether this sheet music came from the reader: the same file added again (options changed, or bar boxes redone)

// Sheet music options: which parts the pianist plays, and the first bar of each page of their own edition
function showScoreOptions(section) {
  const can = !!(section && section.scoreFile);
  scoreOpts.hidden = !can;
  if (!can) return;
  const opts = section.options || {};
  const parts = section.partList || [];
  partsBox.hidden = parts.length < 2;
  partsList.textContent = "";
  const { mine, fragments } = suggestParts(parts);
  const kept = (i) => !opts.parts || !opts.parts.length || opts.parts.includes(i);
  const addBox = (indices, text) => {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = indices.join(",");
    box.checked = indices.every(kept);
    label.append(box, ` ${text}`);
    partsList.append(label);
  };
  // the piano parts first, then the others by size; Audiveris's tiny misread bits as one line
  const main = parts.map((p, i) => i).filter((i) => !fragments.includes(i))
    .sort((x, y) => Number(!!(mine && mine.includes(y))) - Number(!!(mine && mine.includes(x))) || (parts[y].notes || 0) - (parts[x].notes || 0));
  for (const i of main) {
    const p = parts[i];
    const bits = [p.staves > 1 ? `${p.staves} staves` : "", p.notes !== undefined ? plural(p.notes, "note") : ""].filter(Boolean).join(", ");
    addBox([i], `${p.name || `Part ${i + 1}`}${bits ? ` (${bits})` : ""}${mine && mine.includes(i) ? " · piano" : ""}`);
  }
  if (fragments.length) {
    const notes = fragments.reduce((n, i) => n + (parts[i].notes || 0), 0);
    addBox(fragments, `${plural(fragments.length, "small bit")} split off by mistake (${plural(notes, "note")})`);
  }
  barsInput.value = (opts.pageStarts || []).join(", ");
  $("startPageInput").value = String(opts.firstPage || 1);
}
applyBtn.addEventListener("click", () => {
  const section = sectionsOf(state.lesson).find((s) => s.fromScore);
  if (!section || !section.scoreFile) return;
  const boxes = [...partsList.querySelectorAll("input")];
  const all = boxes.flatMap((b) => b.value.split(",").map(Number));
  const chosen = boxes.filter((b) => b.checked).flatMap((b) => b.value.split(",").map(Number));
  const parts = chosen.length && chosen.length < all.length ? chosen : null;
  const pageStarts = parsePageStarts(barsInput.value);
  const firstPage = Math.max(1, parseInt($("startPageInput").value, 10) || 1);
  const { key } = state;
  addScore(null, null, { remake: (sec) => {
    if (!sec) return null; // (removed meanwhile)
    if (!sameBytes(sec.scoreFile, section.scoreFile)) { toast("The sheet music was replaced meanwhile. Please choose the options again.", 5000); return null; }
    // (what was learned is kept by bar: it goes when the bars are counted another way, e.g. page starts typed in place of the
    // printed numbers)
    const old = sec.options || {}, now = { parts, pageStarts, firstPage, printedCounts: old.printedCounts || null };
    const sameCount = mendsBars(old) === mendsBars(now), learned = sameCount && samePartsAs(sec, parts);
    if (!sameCount) { forgetLesson(`${key}|evidence`).catch(() => {}); forgetLesson(`${key}|clefs`).catch(() => {}); } // (what they rest on is by bar too)
    return { ...now, quiet: false, fixes: (sameCount && old.fixes) || null, clefs: (learned && old.clefs) || null, bars: (learned && old.bars) || null, trills: (learned && old.trills) || null };
  } });
  backToMusic();
});

// Sheet music options: fill in the first bar of each page from the numbers printed on the pianist's pages
$("barsReadBtn").addEventListener("click", async () => {
  const key = state.key, btn = $("barsReadBtn");
  if (!key) return;
  btn.disabled = true;
  const label = btn.textContent;
  try {
    const res = await pageBarNumbers(key, (p, n) => { btn.textContent = `Reading page ${p} of ${n}…`; });
    if (state.key !== key) return;
    const first = Math.max(1, parseInt($("startPageInput").value, 10) || 1);
    const starts = [];
    for (let p = first + 1; p <= state.count; p++) if (res.pageStarts[p]) starts.push(res.pageStarts[p]);
    if (starts.length) { barsInput.value = starts.join(", "); toast("Filled in from your pages: check them, then Apply.", 3500); }
    else toast("No bar numbers were found on your pages.", 3500);
  } catch {
    toast("Couldn’t read the bar numbers (are you online?).", 3500);
  } finally {
    btn.textContent = label;
    btn.disabled = false;
  }
});

// The measure being played, highlighted on the page (when the piece has sheet music)
// The follower's position wobbles a little, so the highlight is smoothed (see engine/marker.js)
let movesSeen = 0, markerBar = -1, markGlide = null, markLast = -9; // markerBar: the bar the highlight is on (-1: none), for test sessions; markGlide: the bar and page it was last placed on
function drawMarker() {
  const f = follower && follower.lesson;
  const sure = f && placeSure();
  const moves = follower ? follower.moves || 0 : 0;
  let m = -1;
  if (f && f.order) { // smoothed, in the order the measures are played
    const shown = smoother.update(sure ? f.played[follower.position] : -1, moves !== movesSeen);
    m = shown >= 0 ? f.order[shown] : -1;
  } else if (sure) m = f.measure[follower.position]; // sheet music added in Test 7
  if (!jumpHeld()) movesSeen = moves; // (once it counts, the highlight goes there at once)
  markerBar = m;
  const box = m >= 0 && f.layout ? f.layout[m] : null;
  if (box) halfTurnCheck(box);
  const at = entryFor(box);
  if (at) keepInView(box);
  if (!at || !settings.highlight) { marker.hidden = true; markGlide = null; return; }
  // (it glides to the next bar; anywhere else, after a jump, a repeat or a turn, it goes there at once instead of
  // sliding across the page: 2026-12-19, a picture of a tester session caught it mid-slide between two lines)
  const glide = !marker.hidden && markGlide && markGlide.page === box.page && Math.abs(markGlide.m - m) <= 1;
  if (!glide) marker.style.transition = "none";
  placeOnPage(marker, box, at.canvas);
  marker.hidden = false;
  if (!glide) {
    void marker.offsetWidth; marker.style.transition = "";
    if (!calm() && Math.abs(markLast - m) > 1) marker.animate({ opacity: [0, 1], scale: ["1.12 1.2", "1 1"] }, { duration: 260, easing: "cubic-bezier(.23, 1, .32, 1)" }); // (somewhere else: it closes in on its bar, so the eye finds it)
  }
  markGlide = { m, page: box.page }; markLast = m;
}

// Half-page turns while following: once the pianist is in the bottom half of the page, show the next page's top half
function halfTurnCheck(box) {
  if (!view.halfTurns || view.half || wide || isTwoUp() || mode !== "follow" || paused || state.page >= state.count || pagesHeld()) return;
  if (state.page >= loopEndPage()) return; // looping a passage that ends on this page: no peek at the next one
  const canvas = shown.length && shown[0].page === state.page ? shown[0].canvas : null;
  const split = canvas ? splitOf(state.page, canvas) : 0.5;
  if (box.page === state.page && canvas && shownY(canvas, box.y0) >= split - 0.02) show(state.page, { half: true });
}
function halfTurnByTime() {
  if (wide ? drawn !== showToken || pinch || panning : !view.halfTurns || view.half || isTwoUp() || state.page >= state.count || state.page >= loopEndPage()) return;
  if (pagesHeld()) return;
  if (!placeSure()) return;
  const f = follower.lesson, j = follower.position;
  if (f.pageAt[j] !== state.page) return;
  // the stretch of the lesson on this page: halfway through it
  let a = j, z = j;
  while (a > f.startOf[j] && f.pageAt[a - 1] === state.page) a--;
  while (z < f.endOf[j] - 1 && f.pageAt[z + 1] === state.page) z++;
  if (wide) { // (an iPhone held sideways: on by half a screen at a time)
    const { see, to } = viewHere(), part = Math.floor((j - a) / (z - a + 1) / (see / 2));
    if (part !== lineAt) { lineAt = part; to((part * see) / 2); }
  } else if (z < f.endOf[j] - 1 && j - a > (z - a) / 2) show(state.page, { half: true });
}

/* ---------- Practice: loop a passage, and the report after a session ---------- */
const scoreSectionOf = () => sectionsOf(state.lesson).find((s) => s.fromScore) || null;
// bar numbers and lengths of the sheet music's measures (kept with the sheet music since Test 9; read again before)
function barInfoOf(sec) {
  if (!sec.barInfo && sec.scoreFile) {
    try { sec.barInfo = fitMeters(readScore(sec.scoreFile)).score.measures.map((m) => ({ number: m.number, quarters: m.quarters, tempo: m.tempo })); } catch {}
  }
  return sec.barInfo || Array.from({ length: sec.measures || 0 }, (_, i) => ({ number: String(i + 1), quarters: 4 }));
}
const barName = (sec, m) => { const b = barInfoOf(sec)[m]; return b ? b.number : String(m + 1); };
// the played bars a loop over measures from..to covers (the first time through, if the passage repeats)
function playedRange(l) {
  const order = scoreSectionOf().order;
  let a = order.indexOf(l.from);
  if (a < 0) a = 0;
  let z = a;
  while (z < order.length - 1 && order[z] !== l.to) z++;
  return [a, z];
}
const playedRangeToMeasures = (l) => { const o = scoreSectionOf().order; return { from: o[l.from], to: o[l.to] }; };

// Places an element over a measure box on the page on screen
function placeOnPage(el, box, canvas) {
  const r = canvas.getBoundingClientRect(), o = sheet.getBoundingClientRect();
  const x0 = shownX(canvas, box.x0), x1 = shownX(canvas, box.x1), y0 = shownY(canvas, box.y0), y1 = shownY(canvas, box.y1);
  const k = sheet.offsetWidth / o.width || 1; // (the page may be shown smaller, beside the controls, or zoomed)
  el.style.left = `${(r.left - o.left + x0 * r.width) * k}px`;
  el.style.top = `${(r.top - o.top + y0 * r.height) * k}px`;
  el.style.width = `${(x1 - x0) * r.width * k}px`;
  el.style.height = `${(y1 - y0) * r.height * k}px`;
}

// The loop's bars outlined, and while the report is open, each bar tinted by how often it was played
function drawOverlay() {
  overlay.textContent = "";
  const sec = scoreSectionOf();
  if (!sec || !sec.layout || !shown.length) return;
  const here = (m) => entryFor(sec.layout[m]);
  if (lastReport && heatOn && !reportPanel.hidden && historyTab === "session") {
    const most = Math.max(1, ...lastReport.plays.values());
    for (const [m, count] of lastReport.plays) {
      if (!here(m)) continue;
      const el = document.createElement("div");
      el.className = "heat-mark";
      el.style.setProperty("--heat", (0.06 + 0.3 * (count / most)).toFixed(2));
      el.dataset.count = `×${count}`;
      if (lastReport.hesitations.get(m)) el.dataset.hesitated = "";
      placeOnPage(el, sec.layout[m], here(m).canvas);
      overlay.append(el);
    }
  }
  if (lastReport && lastReport.notecheck && !reportPanel.hidden && historyTab === "session") {
    for (const [m, v] of lastReport.notecheck.byMeasure) {
      const n = v.missed + v.wrong;
      if (!n || !here(m)) continue;
      const el = document.createElement("div");
      el.className = "note-mark";
      el.dataset.count = `${n} ✕`;
      placeOnPage(el, sec.layout[m], here(m).canvas);
      overlay.append(el);
    }
  }
  if (loop || loopPick === 2) {
    const a = loop ? loop.from : loopFirst, z = loop ? loop.to : loopFirst;
    for (let m = a; m <= z; m++) {
      if (!here(m)) continue;
      const el = document.createElement("div");
      el.className = "loop-mark";
      placeOnPage(el, sec.layout[m], here(m).canvas);
      overlay.append(el);
    }
  }
}

loopBtn.addEventListener("click", () => {
  if (loopPick) loopPick = 0;
  else if (loop) {
    loop = null;
    if (practice) practice.setLoop(null);
    toast("Loop off", 1200);
  } else {
    loopPick = 1;
    toast("Tap the first bar of the passage to loop", 2500);
  }
  updateButtons();
  drawOverlay();
  backToMusic();
});

// the score measure under a point of the screen, or -1
function barAt(x, y) {
  const sec = scoreSectionOf();
  if (!sec || !sec.layout) return -1;
  for (const e of shown) {
    const r = e.canvas.getBoundingClientRect(), k = cropOf(e.canvas);
    const sx = (x - r.left) / r.width, sy = (y - r.top) / r.height;
    if (sx < 0 || sx > 1 || sy < e.y0 || sy > e.y1) continue;
    const fx = k.x0 + sx * (k.x1 - k.x0), fy = k.y0 + sy * (k.y1 - k.y0); // on the whole page
    const m = sec.layout.findIndex((b) => b && b.page === e.page && fx >= b.x0 && fx <= b.x1 && fy >= b.y0 && fy <= b.y1);
    if (m >= 0) return m;
  }
  return -1;
}

// "I'm here": press and hold a bar. While following, following goes on from that bar at once; otherwise Follow starts
// there. A measure played twice (repeats) means the time through nearest ahead of where the follower is.
async function holdBar(x, y) {
  const sec = scoreSectionOf(), m = barAt(x, y);
  if (!sec || m < 0 || !state.lesson) return;
  if (mode === "idle") {
    if (hands !== "both") return; // (one-hand lessons follow differently; plain Follow handles them)
    await startFollow();
    if (mode !== "follow" || !follower) return;
  }
  if (mode !== "follow" || !follower || !follower.lesson.order) return;
  const order = follower.lesson.order, cur = playedNow();
  const ps = [];
  for (let p = 0; p < order.length; p++) if (order[p] === m) ps.push(p);
  if (!ps.length) return;
  const p = ps.find((x) => x >= cur - 1) ?? ps[0];
  if (!follower.tellPlace(p)) return;
  for (const F of followers()) if (F !== follower) F.tellPlace(p);
  vote.told([...pagesShown(state.page), sec.layout[m].page]);
  if (tape) tape.event(lastFrameTime, "imhere", { measure: m, played: p });
  if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
  flashMode(`Following from bar ${barName(sec, m)}`);
}

function pickLoopBar(x, y) {
  const sec = scoreSectionOf();
  if (!sec || !sec.layout) return;
  const m = barAt(x, y);
  if (m < 0) { toast("Tap inside a bar (turn pages with the arrows or the pedal)", 2200); return; }
  if (loopPick === 1) {
    loopFirst = m;
    loopPick = 2;
    toast(`From bar ${barName(sec, m)}. Now tap the last bar (turn the page first if it’s on the next one)`, 3000);
  } else {
    loop = { from: Math.min(loopFirst, m), to: Math.max(loopFirst, m) };
    loopPick = 0;
    if (practice) practice.setLoop(...playedRange(loop));
    loopState.reps = 0;
    loopState.last = null;
    toast(`Looping bars ${barName(sec, loop.from)}–${barName(sec, loop.to)}. Play it as often as you like; Follow counts each time`, 3500);
  }
  updateButtons();
  drawOverlay();
}

// While looping: count repetitions, and when the pianist stops after the loop's last bar, show its first page again
let loopState = { endReached: false, quiet: 0, reps: 0, last: null };
// The page the loop's last bar is on (Infinity without a loop): automatic turns past it wait while looping
function loopEndPage() {
  const sec = loop && scoreSectionOf();
  const box = sec && sec.layout && sec.layout[loop.to];
  return box ? box.page : Infinity;
}
// Played on past the end of the loop (onto a page whose turn was held): turn now
function loopCatchUp(sure) {
  if (!sure || !loop) return;
  const f = follower.lesson, [, z] = playedRange(loop);
  const p = f.played ? f.played[follower.position] : -1;
  if (!(p > z)) return;
  const sec = scoreSectionOf(), m = f.order ? f.order[p] : -1, box = sec && sec.layout && m >= 0 ? sec.layout[m] : null;
  if (box && box.page > state.page && !showing(box.page, box.y0) && !pagesHeld()) {
    show(box.page);
    for (const F of followers()) F.page = box.page;
    turnLog.push({ page: box.page, time: lastFrameTime, how: "auto" });
  }
}
function loopFrame(frame, sure) {
  loopCatchUp(sure);
  const [a, z] = playedRange(loop);
  const f = follower.lesson;
  if (sure) {
    const p = f.played[follower.position];
    if (p === z) loopState.endReached = true;
    else if (p >= a && p < z) loopState.endReached = false;
  }
  loopState.quiet = frame.sounding ? 0 : loopState.quiet + 1;
  if (loopState.endReached && loopState.quiet === Math.round(0.6 * FRAME_RATE)) {
    loopState.endReached = false;
    const sec = scoreSectionOf(), box = sec.layout && sec.layout[loop.from];
    const page = box ? box.page : null;
    if (page && !pagesHeld()) {
      if (showing(page, box.y0)) keepInView(box, true); else { show(page).then(() => keepInView(box, true)); pianistTurned(page); }
    }
  }
  if (frame.index % FRAME_RATE === 0) {
    const live = practice.report({ refine: false });
    ladderCheck(live);
    const reps = live.loopReps;
    loopState.reps = reps.length;
    loopState.last = reps.length ? reps[reps.length - 1].tempo : null;
  }
}

// The session so far, kept in the piece's history (at a pause, and again at Stop: one session, not two)
let savedAs = 0, saving = Promise.resolve(); // savedAs: the date this session was last saved under
function saveSession(refine = true) {
  if (!practice || practice.n <= 10 * FRAME_RATE) return null;
  let r;
  try { r = practice.report({ refine }); } catch (err) { console.warn("practice report failed", err); return null; }
  if (!r.bars.length) return null;
  r.seconds = sessionSeconds();
  const key = state.key, was = savedAs, date = savedAs = heardAt; // (a session left paused and stopped the next day stays on the day it was played)
  const summary = {
    date, hand: sessionHands, seconds: r.seconds, plays: [...r.plays], hesitations: [...r.hesitations],
    tempo: r.longest ? r.longest.map((b) => [b.measure, b.tempo ? Math.round(b.tempo) : null]) : [],
    loop: r.loop ? playedRangeToMeasures(r.loop) : null, loopReps: r.loopReps.map((x) => Math.round(x.tempo)),
  };
  saving = saving.then(() => loadLesson(`${key}|practice`)).then((old) => {
    const sessions = [...((old && old.sessions) || []).filter((s) => s.date !== was), summary].slice(-50);
    return saveLesson(`${key}|practice`, { sessions });
  }).catch(() => {});
  return { ...r, date, key };
}

// After a session: work out the report, keep a summary of it on the iPad, and show it
function finishPractice() {
  const r = saveSession();
  if (!r) return;
  const sec = scoreSectionOf(), { key } = r;
  lastReport = { ...r, sec, log: practice, hand: sessionHands, partner: sessionPartner };
  renderReport();
  setReport(true);
  learnTakes(practice, sec, key).catch((err) => console.warn("learning failed", err));
  const heard = sessionNotes ? sessionNotes.notes : [];
  learnTempo(practice, sec, key).catch((err) => console.warn("learning the tempo failed", err));
  learnClefs(practice, heard, sec, key).catch((err) => console.warn("learning the clefs failed", err));
  // On a device that hears notes fast (several times real time), the notes are checked by themselves after a session
  // of at least a minute: the evidence for correcting misread notes (correctFromPlaying) builds up without asking
  let speed = 0;
  try { speed = +localStorage.getItem("pt-note-speed") || 0; } catch {}
  if (settings.learn && speed >= 6 && sessionHands === "both" && !sessionPartner && r.seconds >= 60) setTimeout(() => { if (mode === "idle") checkMyNotes(true); }, 800);
}

// Clefs the reader missed, found from the notes the pianist played (engine/clefs.js): a small clef change inside a line, or
// a line's first clef taken for the other one, puts every note of that hand about 20 semitones off, and following loses
// the place there. Each session with Listen for notes adds what was heard in each bar; a stretch is put right once it was
// played a few times and clearly fits the other clef. The bars stay as they are, so what was learned is kept.
let sessionNotes = null; // the notes heard this session (HeardNotes)
const samePartsAs = (sec, parts) => {
  const all = (sec.partList || []).length, which = (p) => (!p || !p.length || p.length === all ? "all" : [...p].sort((x, y) => x - y).join()); // (every part ticked is kept as a list or as none)
  return which(sec.options && sec.options.parts) === which(parts);
};
async function learnClefs(log, heard, sec, key) {
  if (!settings.learn || !sec || !sec.scoreFile || !sec.order || sessionHands !== "both" || sessionPartner || heard.length < 50 || !log || !log.lesson || !log.lesson.played) return;
  const gen = ownGen, read = scoreAsFollowed(sec, false, true), tag = readingTag(read), units = clefUnits(read);
  const kept = await loadLesson(`${key}|clefs`).catch(() => null);
  const same = kept && kept.tag === tag, spans = barSpans(log.time, log.pos, log.n, log.lesson.played, sec.order);
  const evidence = addClefEvidence(same ? kept.evidence : {}, units, spans, heard);
  const { fixes, stretches } = clefFixes(units, evidence);
  // ... and, with the clefs right, the bars the reader still got badly wrong: what is played between the bars heard as
  // written (engine/learnbars.js). Only what the follower listens for changes: Check my notes, Hear the music and one hand
  // keep the reading (scoreAsFollowed leaves these out)
  const right = applyClefs(read, fixes), barEvidence = addBarEvidence(same && kept.bars ? kept.bars : {}, right, spans, heard);
  const bars = barFixes(right, barEvidence, sec.rests);
  // ... and the trills it left out (engine/learntrills.js), on the notes as they are followed: corrected, and in the bars learned
  const followed = applyBars(scoreAsFollowed({ ...sec, options: { ...sec.options, clefs: fixes } }), bars);
  const trillEvidence = addTrillEvidence(same ? kept.trills : null, followed, spans, heard), trills = trillFixes(followed, trillEvidence);
  if (gen !== ownGen) return; // (Forget what it learned, meanwhile)
  await saveLesson(`${key}|clefs`, { tag, evidence, bars: barEvidence, trills: trillEvidence });
  lastClefs = { key, stretches, bars, trills, heard: heard.length, spans: spans.slice(0, 40) };
  const isSame = (o) => JSON.stringify((o && o.clefs) || []) === JSON.stringify(fixes) && sameBarNotes((o && o.bars) || [], bars) && JSON.stringify((o && o.trills) || []) === JSON.stringify(trills);
  if (isSame(sec.options)) return;
  await remakeTurn(async () => {
    const now = state.key === key ? scoreSectionOf() : null;
    if (!now || gen !== ownGen || now.scoreFile !== sec.scoreFile || !samePartsAs(now, sec.options && sec.options.parts) || mendsBars(now.options || {}) !== mendsBars(sec.options || {})) return; // (changed or forgotten while it waited)
    const old = (now.options && now.options.clefs) || [];
    if (isSame(now.options)) return;
    const hadBars = new Set(((now.options && now.options.bars) || []).map((b) => b.measure)), newBars = bars.filter((b) => !hadBars.has(b.measure));
    const had = new Set(old.map((f) => `${f.measure}|${f.staff}`)), fresh = stretches.filter((s) => { for (let m = s.from; m <= s.to; m++) if (!had.has(`${m}|${s.staff}`)) return true; return false; });
    if (!(await addScore(now.scoreFile, now.name, { ...now.options, clefs: fixes.length ? fixes : null, bars: bars.length ? bars : null, trills: trills.length ? trills : null, quiet: true, keepLearned: true, readByApp: now.readByApp, from: now, still: () => gen === ownGen })) || state.key !== key) return;
    const said = [];
    if (fresh.length) said.push(`Found ${plural(fresh.length, "place")} where the reader missed a clef, from the notes you played (bar ${fresh.slice(0, 4).map((s) => (s.from === s.to ? barName(sec, s.from) : `${barName(sec, s.from)}–${barName(sec, s.to)}`)).join(", ")}${fresh.length > 4 ? "…" : ""}). They’re read right from now on.`);
    if (newBars.length) said.push(`Learned ${plural(newBars.length, "bar")} the reader got wrong, from the notes you played (bar ${newBars.slice(0, 5).map((b) => barName(sec, b.measure)).join(", ")}${newBars.length > 5 ? "…" : ""}). Following uses what you play there.`);
    const hadTrills = new Set(((now.options && now.options.trills) || []).map((x) => x.measure)), newTrills = [...new Set(trills.map((x) => x.measure))].filter((m) => !hadTrills.has(m));
    if (newTrills.length) said.push(`Learned the trills you play in ${newTrills.length === 1 ? "bar" : "bars"} ${newTrills.slice(0, 5).map((m) => barName(sec, m)).join(", ")}${newTrills.length > 5 ? "…" : ""}.`);
    if (said.length) toast(said.join(" "), 6000);
  });
}
// The sheet music made again from what was learned (its tempo, its clefs): one at a time, when the look back over the
// session is done and the app is idle
let remaking = Promise.resolve();
function remakeTurn(work) {
  const turn = async () => { while (learningTakes || mode !== "idle") await new Promise((r) => setTimeout(r, 500)); return work(); };
  return (remaking = remaking.then(turn, turn));
}
let lastClefs = null; // for tests: { key, stretches, heard }

// Learn from my playing (engine/hindsight.js, since 1.1): after a session with sheet music, the app looks back over the
// whole session and keeps the stretches it is sure of as takes of the pianist's own playing; Follow then uses them as a
// second opinion on the sheet music's places. Not with one hand only (half the music); speech and metronome clicks are
// left out. It runs in small steps while the app is idle, and waits while following.
let own = null; // { key, tag (the sheet music's taughtAt), takes }
let learningTakes = false;
let ownGen = 0; // raised by Forget what it learned: a look back still running then keeps nothing
function ownTakes(sec) {
  return settings.learn && sec && own && own.key === state.key && own.tag === sec.taughtAt && own.takes.length ? own.takes : null;
}
// Sheet music added before 1.1 doesn't know which bars have the same notes (a take of one counts for all of them):
// found from the file, when its bars are still the section's (not mended by bar repair)
function ensureSameAs(sec) {
  if (!sec || sec.sameAs || !sec.scoreFile) return;
  try {
    const score = scoreOf(sec);
    if (score.measures.length === (sec.measures || 0)) sec.sameAs = Int16Array.from(sameBars(score));
  } catch {}
}
const learnQueue = []; // sessions waiting to be looked back on (one runs at a time)
async function learnTakes(log, sec, key) {
  if (!settings.learn || !sec || sessionHands !== "both" || sessionPartner || !log || log.n < 20 * FRAME_RATE) return;
  learnQueue.push({ log, sec, key });
  if (learningTakes) return;
  learningTakes = true;
  try {
    while (learnQueue.length) {
      const next = learnQueue.shift();
      await learnFrom(next.log, next.sec, next.key);
    }
  } finally { learningTakes = false; }
}
async function learnFrom(log, sec, key) {
  const gen = ownGen;
  {
    const info = barInfoOf(sec);
    let last = performance.now();
    const pause = async () => {
      if (performance.now() - last < 40 && mode === "idle") return;
      await breathe();
      while (mode !== "idle") await new Promise((r) => setTimeout(r, 500));
      last = performance.now();
    };
    const bar = (m) => { const n = info[m] ? parseInt(info[m].number, 10) : NaN; return Number.isFinite(n) ? n : m + 1; };
    const fresh = await hindsightTakes(log, sec, followSettings(), { bar, pause });
    if (!fresh.length || gen !== ownGen) return;
    const kept = await loadLesson(`${key}|own`).catch(() => null);
    if (gen !== ownGen) return;
    const at = Date.now();
    const takes = keepTakes([...(kept && kept.scoreTag === sec.taughtAt ? kept.takes : []), ...fresh.map((t) => ({ ...t, at }))]);
    await saveLesson(`${key}|own`, { scoreTag: sec.taughtAt, takes });
    if (state.key === key) { own = { key, tag: sec.taughtAt, takes }; updateLessonInfo(); }
  }
}

// Your tempo (engine/tempo.js, 1.2.3): sheet music is made at its printed tempo (90 quarter notes a minute when none is
// printed), often far from how the piece is played. After each session the app measures how fast the pianist moved
// through the sheet music where it was sure of the place; when the last sessions settle more than 25% away from the
// tempo the sheet music is made at, it is made again at the pianist's tempo, keeping what was learned (takes, notes
// corrected). Not with one hand (a different reference), and only with Learn from my playing on.
async function learnTempo(log, sec, key) {
  if (!settings.learn || !sec || !sec.scoreFile || sessionHands !== "both" || sessionPartner || !log || !log.lesson || !log.lesson.played) return;
  const played = log.lesson.played;
  // tests: pt-test-notempo makes the session teach no tempo by itself, so the tries always run (a fast test session
  // is sometimes measured by itself and sometimes not)
  let noTempo = false;
  try { noTempo = navigator.webdriver && localStorage.getItem("pt-test-notempo") === "1"; } catch {}
  const pace = noTempo ? null : playedPace(log.time, log.pos, log.n, FRAME_RATE, (j) => played[j] >= 0);
  const now = sec.tempoScale || 1;
  const kept = await loadLesson(`${key}|tempo`).catch(() => null);
  const mine = kept && kept.scoreTag === sec.taughtAt ? kept : null;
  if (!pace) {
    // the session's own measure without the share guard, for the tries' agreement rule (TEMPO_TRIES.agree)
    const own = TEMPO_TRIES.agree ? playedPace(log.time, log.pos, log.n, FRAME_RATE, (j) => played[j] >= 0, { ...TEMPO_SETTINGS, minShare: 0 }) : null;
    await tryOtherTempos(log, sec, key, sessionPage, mine, own && { windows: own.windows, ratio: own.ratio * now });
    return;
  }
  const history = [...(mine ? mine.history : []), Math.round(pace.ratio * now * 100) / 100].slice(-10);
  await saveLesson(`${key}|tempo`, { ...(mine || {}), scoreTag: sec.taughtAt, history });
  await remakeAtTempo(sec, key, nextScale(now, history));
}
// The sheet music made again at the pianist's tempo, once the look back over the session is done and the app is idle,
// if it is still the same sheet music
async function remakeAtTempo(sec, key, next) {
  if (next === (sec.tempoScale || 1)) return;
  const gen = ownGen;
  await remakeTurn(async () => {
    const now = state.key === key ? scoreSectionOf() : null;
    if (!now || gen !== ownGen || now.scoreFile !== sec.scoreFile || (now.tempoScale || 1) !== (sec.tempoScale || 1)) return;
    if ((await addScore(now.scoreFile, now.name, { ...now.options, tempoScale: next, quiet: true, keepLearned: true, readByApp: now.readByApp, from: now, still: () => gen === ownGen })) && state.key === key) toast("Following at your tempo now: the sheet music was made again at the pace you play it.", 4500);
  });
}
// Trying other tempos (engine/tempo.js tryTempos, 1.2.5): a session that taught no tempo, on sheet music whose tempo
// was never learned (made far too slow or too fast, nothing to measure), is followed again in the background
// (tempoworker.js) with the sheet music made at other tempos; the tempo found becomes the first of the history. Only
// after a session with 40 seconds of music or more, at most 3 times for the same sheet music; Follow stops it (it is
// tried again after the next session).
const TEMPO_TRY_LIMIT = 3;
let tempoTry = null; // { worker } while trying
let tempoTried = null; // the last result, for tests: { key, best, tries } or { key, stopped } or { key, error }
async function tryOtherTempos(log, sec, key, page, mine, own = null) {
  if (mine && mine.history && mine.history.length) return; // a tempo was learned before: the sessions to come refine it
  if ((sec.tempoScale || 1) !== 1 || tempoTry || typeof Worker === "undefined") return;
  let sounding = 0;
  for (let i = 0; i < log.n; i++) sounding += log.sound[i];
  if (sounding < 40 * FRAME_RATE) return;
  const tried = (mine && mine.tried) || 0;
  if (tried >= TEMPO_TRY_LIMIT) return;
  await saveLesson(`${key}|tempo`, { scoreTag: sec.taughtAt, history: [], tried: tried + 1 });
  while (learningTakes || mode !== "idle") await new Promise((r) => setTimeout(r, 500));
  if (state.key !== key || scoreSectionOf() !== sec || tempoTry) return;
  let score;
  try {
    score = scoreOf(sec, { learned: true });
  } catch { return; }
  // the session's last minutes (copies: the worker gets them for itself)
  let from = 0;
  while (from < log.n - 1 && log.time[from] < log.time[log.n - 1] - TEMPO_TRIES.maxSeconds) from++;
  const to = log.n;
  const copy = {
    n: to - from, time: Float64Array.from(log.time.subarray(from, to)), chroma: log.chroma.slice(from * 12, to * 12),
    onset: log.onset.slice(from * 12, to * 12), sound: log.sound.slice(from, to), flag: log.flag.slice(from, to),
  };
  let worker;
  try { worker = new Worker(new URL("tempoworker.js", import.meta.url), { type: "module" }); } catch { return; }
  tempoTry = { worker };
  const result = await new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearInterval(watch); worker.terminate(); resolve(r); };
    // stopped when Follow starts (the device's time is the follower's) or after 15 minutes
    const started = Date.now();
    const watch = setInterval(() => { if (mode !== "idle" || Date.now() - started > 15 * 60e3) finish({ stopped: true }); }, 500);
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = (e) => { e.preventDefault(); finish({ error: e.message || "the worker failed" }); };
    worker.postMessage({ score, settings: followSettings(), page, log: copy, own }, [copy.time.buffer, copy.chroma.buffer, copy.onset.buffer, copy.sound.buffer, copy.flag.buffer]);
  });
  tempoTry = null;
  tempoTried = { key, ...result };
  if (!result.ok || !result.best) return;
  if (state.key !== key || scoreSectionOf() !== sec) return;
  const history = [Math.round(result.best.ratio * 100) / 100];
  await saveLesson(`${key}|tempo`, { scoreTag: sec.taughtAt, history, tried: tried + 1 });
  await remakeAtTempo(sec, key, nextScale(1, history));
}
function retagTempo(key, from, to) {
  loadLesson(`${key}|tempo`).then((t) => {
    if (t && t.scoreTag === from) return saveLesson(`${key}|tempo`, { ...t, scoreTag: to });
  }).catch(() => {});
}

function setReport(open) {
  if (open) { closePanels("report"); setHistoryTab("session"); }
  reportPanel.hidden = !open;
  drawOverlay();
  updateButtons();
}
// Practice history: the last session's report, kept takes and the journal, as tabs of one panel
function setHistoryTab(tab) {
  historyTab = tab;
  for (const b of $("historyTabs").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
  for (const d of reportPanel.querySelectorAll(".history-tab")) d.hidden = d.dataset.tab !== tab;
  $("historyPiece").textContent = state.pdf ? fileName.textContent : "This piece";
  $("replayBtn").hidden = tab !== "session" || !lastRecording || !(lastReport && lastRecording.log === lastReport.log);
  if (tab === "session") {
    if (lastReport) renderReport();
    else {
      $("reportBody").replaceChildren(empty("practice", "No session yet", "Tap Follow, play, and tap Stop: the report of your session shows here (bars you practiced most, where you hesitated, your tempo, and Check my notes)."));
    }
    $("heatWrap").hidden = !lastReport;
  }
  const filled = tab === "takes" ? showTakes() : tab === "journal" ? showJournal() : null;
  drawOverlay();
  return filled;
}
function openHistory(tab) {
  closePanels("report");
  reportPanel.hidden = false;
  setHistoryTab(tab || (lastReport ? "session" : "journal"));
  updateButtons();
}
for (const b of $("historyTabs").querySelectorAll("button")) b.addEventListener("click", async () => {
  const all = [...b.parentElement.children], side = all.indexOf(b) - all.findIndex((x) => x.dataset.tab === historyTab), was = reportPanel.offsetHeight;
  const filled = setHistoryTab(b.dataset.tab); arrive(reportPanel.querySelector(`.history-tab[data-tab="${historyTab}"]`), side);
  if (filled) { reportPanel.style.height = `${was}px`; await filled.catch(() => {}); if (historyTab !== b.dataset.tab) return; } // (what was kept is read first: until then the panel stays as it is)
  reportPanel.style.height = ""; stretch(reportPanel, was);
});
$("historyBtn").addEventListener("click", () => openHistory());

function renderReport() {
  const r = lastReport;
  if (!r) return;
  const sec = r.sec;
  const name = (m) => barName(sec, m);
  const pageOf = (m) => (sec.layout && sec.layout[m] ? sec.layout[m].page : null);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const goTo = (m, text) => {
    const b = el("button", "bar-link", text);
    b.type = "button";
    const page = pageOf(m);
    if (!page) b.disabled = true;
    b.addEventListener("click", () => { if (page && mode === "idle") { show(page); flashBar(m); } });
    return b;
  };
  // listen to that moment of the session (when this report's session was recorded)
  const listen = (t0) => {
    const b = el("button", "listen-btn", "▶");
    b.type = "button";
    b.setAttribute("aria-label", "Listen to this moment");
    b.hidden = !(lastRecording && lastRecording.log === r.log && hasSound(t0));
    b.addEventListener("click", () => replayFromClock(t0));
    return b;
  };
  const firstTime = (m, hesitation) => { const b = r.bars.find((x) => x.measure === m && hasSound(x.t0) && (!hesitation || x.hesitation)); return b ? b.t0 : null; };
  const body = $("reportBody");
  body.textContent = "";
  const played = new Set(r.bars.map((b) => b.measure)).size;
  const hesCount = [...r.hesitations.values()].reduce((x, y) => x + y, 0);
  body.append(el("p", "report-sum", `${clock(r.seconds)} of practice · ${plural(played, "bar")} played${hesCount ? ` · ${plural(hesCount, "hesitation")}` : ""}`));

  const busy = busiestPassages(r.plays, barInfoOf(sec).length);
  if (busy.length) {
    body.append(el("h3", null, "Practiced most"));
    const list = el("ul", "report-list");
    for (const b of busy) {
      const li = el("li");
      li.append(goTo(b.from, b.from === b.to ? `Bar ${name(b.from)}` : `Bars ${name(b.from)}–${name(b.to)}`), el("span", null, ` ${b.count} times`), listen(firstTime(b.from)));
      list.append(li);
    }
    body.append(list);
  }
  const words = { slow: "slowed down", paused: "paused", "went back": "stopped and went back" };
  if (r.hesitations.size) {
    body.append(el("h3", null, "Where you hesitated"));
    const list = el("ul", "report-list");
    const top = [...r.hesitations].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 6);
    for (const [m, count] of top) {
      const why = {};
      for (const b of r.bars) if (b.measure === m && b.hesitation) why[b.hesitation] = (why[b.hesitation] || 0) + 1;
      const main = Object.entries(why).sort((x, y) => y[1] - x[1])[0];
      const li = el("li");
      li.append(goTo(m, `Bar ${name(m)}`), el("span", null, ` ${count > 1 ? `${count} times, ` : ""}${main ? words[main[0]] : ""}`), listen(firstTime(m, true)));
      list.append(li);
    }
    body.append(list);
  }
  // wrong-note detection: listen to the session's recording for missed and wrong notes
  if (lastRecording && lastRecording.log === r.log) {
    const kb = el("button", "btn small", lastRecording.kept ? "Take kept ✓" : "Keep this take");
    kb.type = "button";
    kb.id = "keepTakeBtn";
    kb.disabled = !!lastRecording.kept;
    kb.addEventListener("click", () => keepTake());
    const row = el("div", "actions");
    row.append(kb);
    body.append(row);
  }
  const canCheck = lastRecording && lastRecording.log === r.log && sec.scoreFile;
  if (canCheck || r.notecheck) {
    const nh = el("h3", "notes-head", "Notes ");
    nh.append(el("span", "beta", "Beta"));
    body.append(nh);
    if (!r.notecheck) {
      const b = el("button", "btn small primary", "Check my notes");
      b.type = "button";
      b.id = "checkNotesBtn";
      b.addEventListener("click", () => checkMyNotes());
      body.append(b, el("p", "note", "Listens to the recording of this session for missed and wrong notes. Takes a little while; nothing is sent anywhere. Still learning: if a flag is wrong, tap Not in my music next to it."));
    } else {
      const nc = r.notecheck;
      body.append(el("p", "report-sum", nc.missed + nc.wrong
        ? `${plural(nc.checked, "note")} checked: ${nc.missed} missed${nc.wrong ? `, ${nc.wrong} wrong` : ""}`
        : `${plural(nc.checked, "note")} checked: all there. Well played!`));
      const worst = [...nc.byMeasure].filter(([, v]) => v.missed + v.wrong).sort((a, b) => (b[1].missed + b[1].wrong) - (a[1].missed + a[1].wrong) || a[0] - b[0]).slice(0, 8);
      if (worst.length) {
        const list = el("ul", "report-list");
        for (const [m] of worst) {
          const here = nc.notes.filter((x) => x.measure === m && (x.status === "missed" || x.status === "wrong"));
          const missed = [...new Set(here.filter((x) => x.status === "missed").map((x) => noteName(x.midi)))];
          const wrong = [...new Set(here.filter((x) => x.status === "wrong").map((x) => `${noteName(x.instead)} for ${noteName(x.midi)}`))];
          const what = [missed.length ? `missed ${missed.join(", ")}` : "", wrong.length ? `played ${wrong.join(", ")}` : ""].filter(Boolean).join(" · ");
          const li = el("li");
          li.className = "notes-item";
          const skip = el("button", "skip-btn", "Not in my music");
          skip.type = "button";
          skip.title = "The sheet music reader may have added these notes: don’t check them again";
          skip.addEventListener("click", () => ignoreNotes(r, here.filter((x) => x.status === "missed").length ? here.filter((x) => x.status === "missed") : here));
          li.append(goTo(m, `Bar ${name(m)}`), el("span", "notes-what", what), listen(here[0] ? here[0].tc : null), skip);
          list.append(li);
        }
        body.append(list);
        body.append(el("p", "note", "Bars with mistakes are marked in red on the music while this report is open. If a note is flagged every time though you play it, the sheet music reader probably misread it: tap Not in my music."));
      }
    }
  }
  if (r.loop && r.loopReps.length) {
    const lm = playedRangeToMeasures(r.loop);
    body.append(el("h3", null, `Loop, bars ${name(lm.from)}–${name(lm.to)}: ${plural(r.loopReps.length, "time")}`));
    body.append(el("p", "report-loop", r.loopReps.map((x, i) => `${i + 1}: ♩ ${Math.round(x.tempo)}`).join(" · ")));
  }
  const run = r.longest && r.longest.filter((b) => b.tempo);
  if (run && run.length >= 4) {
    body.append(el("h3", null, `Tempo in your longest run (${plural(r.longest.length, "bar")}, from bar ${name(r.longest[0].measure)} to bar ${name(r.longest[r.longest.length - 1].measure)})`));
    body.append(tempoChart(run, sec));
  }
  if (!busy.length && !r.hesitations.size && !(run && run.length >= 4)) body.append(el("p", "note", "Play a little longer for more to show here."));
}

// Tempo bar by bar for one run: a line, hesitations marked, the marked tempo as a dashed line; tap for values
function tempoChart(run, sec) {
  const NS = "http://www.w3.org/2000/svg";
  const wrap = document.createElement("div");
  wrap.className = "tempo-chart";
  const W = 340, H = 150, L = 34, R = 8, T = 12, B = 22;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  const info = barInfoOf(sec);
  const marked = (info.find((b) => b.tempo > 0) || {}).tempo || 0;
  const vals = run.map((b) => b.tempo);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (marked) { lo = Math.min(lo, marked); hi = Math.max(hi, marked); }
  const step = hi - lo > 120 ? 40 : 20;
  lo = Math.max(0, Math.floor(lo / step) * step);
  hi = Math.ceil(hi / step) * step;
  if (hi === lo) hi = lo + step;
  const x = (i) => L + (run.length === 1 ? 0 : (i * (W - L - R)) / (run.length - 1));
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const add = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    svg.append(e);
    return e;
  };
  svg.setAttribute("aria-label", `Tempo by bar, from ${Math.round(Math.min(...vals))} to ${Math.round(Math.max(...vals))} quarter notes a minute`);
  for (let v = lo; v <= hi + 1e-6; v += step) {
    add("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" });
    add("text", { x: L - 6, y: y(v) + 4, class: "axis", "text-anchor": "end" }, String(v));
  }
  const every = Math.max(1, Math.ceil(run.length / 7));
  const last = run.length - 1;
  run.forEach((b, i) => { if (i === last || (i % every === 0 && last - i > every / 2)) add("text", { x: x(i), y: H - 6, class: "axis", "text-anchor": "middle" }, barName(sec, b.measure)); });
  if (marked) {
    add("line", { x1: L, x2: W - R, y1: y(marked), y2: y(marked), class: "marked" });
    add("text", { x: W - R, y: y(marked) - 4, class: "axis", "text-anchor": "end" }, `marked ${marked}`);
  }
  add("path", { d: run.map((b, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(b.tempo).toFixed(1)}`).join(""), class: "tempo-line" });
  run.forEach((b, i) => { if (b.hesitation) add("circle", { cx: x(i), cy: y(b.tempo), r: 4, class: "tempo-dot" }); });
  const cross = add("line", { x1: 0, x2: 0, y1: T, y2: H - B, class: "cross", visibility: "hidden" });
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  const words = { slow: "slowed down", paused: "paused", "went back": "stopped" };
  const showAt = (clientX) => {
    const r = svg.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(run.length - 1, Math.round(((vx - L) / (W - L - R)) * (run.length - 1))));
    const b = run[i];
    cross.setAttribute("x1", x(i));
    cross.setAttribute("x2", x(i));
    cross.setAttribute("visibility", "visible");
    tip.textContent = `Bar ${barName(sec, b.measure)} · ♩ ${Math.round(b.tempo)}${b.hesitation ? ` · ${words[b.hesitation]}` : ""}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(r.width - 10, Math.max(10, (x(i) / W) * r.width))}px`;
  };
  svg.addEventListener("pointermove", (e) => showAt(e.clientX));
  svg.addEventListener("pointerdown", (e) => showAt(e.clientX));
  svg.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  wrap.append(svg, tip);
  // the same numbers as a table, for reading out
  const details = document.createElement("details");
  details.innerHTML = "<summary>As a table</summary>";
  const table = document.createElement("table");
  table.innerHTML = "<thead><tr><th>Bar</th><th>♩ a minute</th><th></th></tr></thead>";
  const tb = document.createElement("tbody");
  for (const b of run) {
    const tr = document.createElement("tr");
    for (const v of [barName(sec, b.measure), Math.round(b.tempo), b.hesitation ? words[b.hesitation] : ""]) { const td = document.createElement("td"); td.textContent = v; tr.append(td); }
    tb.append(tr);
  }
  table.append(tb);
  details.append(table);
  wrap.append(details);
  return wrap;
}

// Briefly highlight a bar (from the report), once its page is on screen
function flashBar(m, tries = 0) {
  const sec = scoreSectionOf();
  const box = sec && sec.layout && sec.layout[m];
  if (!box) return;
  const at = entryFor(box);
  if (!at || !at.canvas.isConnected) { if (tries < 20) setTimeout(() => flashBar(m, tries + 1), 150); return; }
  keepInView(box, true);
  const el = document.createElement("div");
  el.className = "flash-mark";
  placeOnPage(el, box, at.canvas);
  overlay.append(el);
  setTimeout(() => el.remove(), 1600);
}
// The sheet music is in place: the bars on this page light up once, in the order they are played
function lightBars() {
  const sec = scoreSectionOf(), bars = sec && sec.layout && !calm() ? Object.values(sec.layout).filter(entryFor) : [];
  const step = Math.min(50, 1100 / bars.length), all = document.createElement("div");
  bars.forEach((box, i) => {
    const el = document.createElement("div");
    el.className = "found-mark";
    el.style.animationDelay = `${Math.round(i * step)}ms`;
    placeOnPage(el, box, entryFor(box).canvas);
    all.append(el);
  });
  overlay.append(all);
  setTimeout(() => all.remove(), 2200);
}
$("reportClose").addEventListener("click", () => { setReport(false); backToMusic(); });

// Panels can be dragged by their title to anywhere on the screen (so they don't hide the music); the place is kept
function makeMovable(panel, handle, key) {
  const place = (x, y) => {
    const w = panel.offsetWidth, h = panel.offsetHeight;
    x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    y = Math.max(8, Math.min(window.innerHeight - Math.min(h, 120) - 8, y));
    Object.assign(panel.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto" });
    return { x, y };
  };
  let drag = null;
  handle.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    const r = panel.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  handle.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const at = place(e.clientX - drag.dx, e.clientY - drag.dy);
    try { localStorage.setItem(key, JSON.stringify(at)); } catch {}
  });
  const end = () => { drag = null; };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  // back where it was left (kept on screen if the iPad was turned since)
  const restore = () => {
    let at = null;
    try { at = JSON.parse(localStorage.getItem(key) || "null"); } catch {}
    if (at && !panel.hidden) place(at.x, at.y);
  };
  new ResizeObserver(restore).observe(panel);
  window.addEventListener("resize", restore);
}
makeMovable(reportPanel, reportPanel.querySelector(".report-head"), "pt-report-place");
makeMovable(card, card.querySelector(".panel-head"), "pt-card-place");
$("heatToggle").addEventListener("change", (e) => { heatOn = e.target.checked; drawOverlay(); });

/* ---------- Record and replay: listen back to the last session with the highlight and pages following ---------- */
const replayBar = $("replayBar"), rpPlay = $("rpPlay"), rpSeek = $("rpSeek"), rpTime = $("rpTime");
let recorder = null; // while following
let soundKept = 30 * 60; // seconds of a session's sound kept to listen back to and to check: the last ones
const hasSound = (t) => !!lastRecording && t !== null && t !== undefined && t >= lastRecording.startTime && t < lastRecording.startTime + lastRecording.duration;
let sessionStart = { turns: 0, page: 1 };
let lastRecording = null; // { samples, rate, startTime, duration, log, sec, turns, firstPage }
let replay = null; // { ctx, buf, src, playing, offset, t0, raf }

// Listen for notes (1.2, beta setting): while following sheet music, the notes played are heard (notelisten.js) and
// handed to the follower, at a pace that speeds up when it has lost the pianist and slows when the iPad can't keep up
let noteListener = null, notesState = null, lastFrameWall = 0; // notesState: the listener's last status, for Settings
// A device too slow to listen for notes is remembered for two weeks, per recognizer (App Store 1.1, where Listen for
// notes is on by default): measuring it again at every Follow would hold up the page for a few seconds each time on a
// computer without a fast graphics chip. Turning Listen for notes off and on in Settings tries again.
const NOTES_SLOW = "pt-notes-slow", NOTES_SLOW_DAYS = 14;
function notesSlowFor(name) {
  try {
    const all = JSON.parse(localStorage.getItem(NOTES_SLOW) || "{}") || {}, s = all[name];
    return s && Date.now() - s.at < NOTES_SLOW_DAYS * 864e5 ? s : null;
  } catch { return null; }
}
function rememberNotesSlow(name, took) {
  try { const all = JSON.parse(localStorage.getItem(NOTES_SLOW) || "{}") || {}; all[name] = { took: +took || 0, at: Date.now() }; localStorage.setItem(NOTES_SLOW, JSON.stringify(all)); } catch {}
}
function startNoteListening() {
  stopNoteListening();
  const L = follower && follower.lesson;
  if (!settings.notes || !L || !L.written || !L.written.t.length) return;
  let test = {};
  try { test = { fail: !!localStorage.getItem("pt-test-notes-fail"), slow: +localStorage.getItem("pt-test-notes-slow") || 0, anySpeed: !!localStorage.getItem("pt-test-notes-any-speed") }; } catch {}
  const session = followSession;
  // in the iPad app, Transkun on the Neural Engine (option 1); elsewhere, or if it won't load, Basic Pitch
  const plugin = transkunPlugin();
  const slowT = plugin ? notesSlowFor("Transkun") : null, slowB = notesSlowFor("Basic Pitch");
  if ((!plugin || slowT) && slowB) {
    notesState = { recognizer: "Basic Pitch", listening: false, why: `This device was too slow to listen for notes last time (one listen took ${slowB.took.toFixed(2)} s): following by sound. To try again, turn Listen for notes off and on.` };
    showNotesStatus();
    return;
  }
  let triedTranskun = !!plugin && !slowT;
  // why Transkun isn't the one listening in the iPad app (Settings says so: the owner reports it)
  let noTranskun = NATIVE && !plugin ? "this build of the app has no Transkun" : slowT ? `Transkun was too slow on this device last time (one listen took ${slowT.took.toFixed(2)} s)` : null;
  const onStatus = (st) => {
    // too slow at the first listen: remembered, so the next Follows don't measure it again
    if (!st.listening && noteListener && noteListener.pace && noteListener.pace.stopped === "too slow" && !noteListener.heardAny) rememberNotesSlow(noteListener.rec.name, noteListener.took);
    if (triedTranskun && !st.listening && st.why && noteListener && noteListener.rec.name === "Transkun" && !noteListener.heardAny) {
      // Transkun couldn't start on this iPad: listen with Basic Pitch instead
      triedTranskun = false;
      noTranskun = `Transkun didn’t start: ${String(st.why).replace(/^The note recognizer couldn’t load \((.*)\): following by sound\.$/, "$1").replace(/: following by sound\.$/, "")}`;
      noteListener = make(basicPitch());
      if (paused) noteListener.pause();
      noteListener.start();
      return;
    }
    notesState = { ...st, noTranskun }; showNotesStatus();
  };
  // (every follower hears the notes: the pianist's own and, with a partner's part, the one listening for every part)
  const make = (recognizer) => { noteFollow = recognizer.follow; for (const F of followers()) F.useNoteSettings(recognizer.follow); return new NoteListener({
    needs: () => (follower && session === followSession ? follower.needsNotes() : "normal"),
    onNotes: (notes, upTo) => { if (session === followSession && mode === "follow") { for (const F of followers()) F.hearNotes(notes, upTo); if (sessionNotes) sessionNotes.add(notes, upTo); } },
    onStatus,
    // tester sessions log every listen (how long it took, the wait until the next one, the notes), so a review sees the pace
    onRun: (r) => {
      if (!tape || session !== followSession) return;
      tape.event(lastFrameTime, "listen", { rec: recognizer.name, ...r });
      // many notes in near silence (seen on the iPad 2026-12-24, cause open): the very sound the recognizer got, once a session
      if (!(r.all && r.all.length > 40) || tape.attached.some((a) => a.name === "listened.wav")) return;
      const x = noteListener.recent(noteListener.cfg.window);
      if (x.every((v) => Math.abs(v) < 0.001)) tape.attach("listened.wav", wavBytes(Int16Array.from(x, (v) => Math.round(v * 32768)), noteListener.rate));
    },
    recognizer,
    test,
    tuning: () => mic.tuning,
  }); };
  noteListener = make(plugin && !slowT ? transkun(plugin) : basicPitch());
  noteListener.start();
}
function stopNoteListening() {
  if (noteListener) noteListener.stop();
  noteListener = null;
  // Settings then tells how the last session went (the numbers the owner reports from the iPad)
  if (notesState && notesState.listening) { notesState = { ...notesState, listening: false, last: true }; showNotesStatus(); }
}
function showNotesStatus() {
  const el = $("notesStatus");
  if (!el) return;
  const st = notesState;
  let text = "";
  if (settings.notes && st) {
    const pace = (ps) => (ps >= 1.5 ? `${Math.round(ps)} times a second` : ps >= 0.9 ? "once a second" : `every ${Math.round(1 / ps)} seconds`);
    const by = st.recognizer ? ` with ${st.recognizer}` : "";
    const why = st.noTranskun ? ` (${st.noTranskun}.)` : "";
    if (st.last && st.perSecond > 0) text = `Last time it listened for notes${by} about ${pace(st.perSecond)} (one listen took ${st.runSeconds.toFixed(2)} s).${why}`;
    else if (!st.listening) text = st.why || "Following by sound.";
    else if (st.perSecond > 0) text = `Listening for notes${by} about ${pace(st.perSecond)} (one listen takes ${st.runSeconds.toFixed(2)} s)${st.mode === "burst" ? ", faster while it finds you" : ""}.${why}`;
  } else if (settings.notes) text = "Works with sheet music. It starts listening when you tap Follow.";
  el.textContent = text;
  el.hidden = !text;
}
window.pageTurner.notes = () => ({ state: notesState, listening: !!noteListener && !noteListener.stopped, heard: noteListener ? noteListener.notes.length : 0, est: follower ? follower.noteEst || null : null });

// for tests: the sound of the session going on (in memory, and in all) and of the last one (Listen back)
window.pageTurner.tapeEvents = () => (tape ? tape.events.map((e) => ({ ...e })) : null);
window.pageTurner.recording = () => ({
  now: recorder ? { seconds: recorder.duration, kept: recorder.keptDuration, full: recorder.full } : null,
  last: lastRecording ? { seconds: lastRecording.duration, samples: lastRecording.samples.length / lastRecording.rate } : null,
});

function startRecording() {
  recorder = new Recorder();
  mic.onSamples = (block, rate, time) => { if (recorder) recorder.push(block, rate, time); if (noteListener) noteListener.push(block, rate, time); };
  sessionStart = { turns: turnLog.length, page: state.page };
  startTape();
  // a tester session records longer: the sound saved each minute is let go, so memory holds only the last 30 minutes
  if (tape) recorder.extend(TEST_SETTINGS.maxSound, TEST_SETTINGS.keepSound);
  else { recorder.extend(3 * 3600, soundKept); recorder.released = Infinity; }
}

function keepRecording() {
  mic.onSamples = null;
  keepTape();
  if (recorder && recorder.duration > 5) {
    lastRecording = {
      samples: recorder.samples(), rate: recorder.rate, startTime: recorder.keptStartTime, duration: recorder.keptDuration,
      log: practice, sec: practice ? scoreSectionOf() : null, turns: turnLog.slice(sessionStart.turns), firstPage: sessionStart.page,
    };
  }
  recorder = null;
}

/* ---------- Test sessions (tester builds only) ----------
   ScoreAtlasDev (the iPad app built with Xcode's Run button, app ID ending in .dev) turns this on when it starts; the
   App Store app and the website never do, so none of this runs there. Each Follow of 20 s or more is recorded on a SessionTape
   (engine/testsession.js): what the app showed every 0.1 s, page turns and why, I'm here, pictures of the screen; after
   Stop it is kept on the iPad with the sound and sent to the test box (tester.js, server/testbox.mjs) once idle. */
let testerOn = false, tester = null, tape = null, tapeTimer = 0, tapeTurns = 0;
window.scoreAtlasTester = (on = true) => {
  testerOn = !!on;
  $("testGroup").hidden = !testerOn;
  if (!testerOn) return;
  if (!tester) {
    const C = window.Capacitor, P = C && C.Plugins && C.Plugins.TesterUpload;
    tester = new Tester({ url: READER_URL, idle: () => mode === "idle" && !replay, onChange: showTestStatus });
    window.addEventListener("online", () => sendTestsSoon(2000));
    setInterval(() => sendTestsSoon(0), 5 * 60000);
    // background sending (ScoreAtlasDev on the iPad: native/plugins/tester-upload), when this app has it
    if (P && typeof P.status === "function") {
      P.status().then((st) => { if (st && st.enabled) { tester.background = P; tester.backgroundStatus(); sendTestsSoon(1000); } }).catch(() => {});
    }
    // a session left unfinished (the app closed or stopped while following) is sent as far as it was saved
    tester.recover(tape ? tape.id : null).then((n) => { if (n) { toast(n === 1 ? "A session that wasn’t finished was kept for sending." : `${n} sessions that weren’t finished were kept for sending.`, 3500); sendTestsSoon(2000); } }).catch(() => {});
  }
  showTestSettings();
  sendTestsSoon(3000);
};
// ScoreAtlasDev brings its web part up to date by itself (DevUpdate in native/ios/App/App/SceneDelegate.swift, tools/dev_release.mjs):
// the app downloads a newer build and says so here. The page starts again with it by itself only if nothing has been touched, typed,
// pedaled or opened since it started, so nothing can be lost; otherwise the next start uses it, or the button in Settings → Testing.
let dev = null, touched = false, devTold = 0;
window.scoreAtlasDev = (st) => {
  if (!dev) {
    for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, () => { touched = true; }, true);
    $("devCheck").addEventListener("click", () => native({ dev: "check" }));
    $("devUse").addEventListener("click", useDevUpdate);
    $("devGroup").hidden = false;
    let seen = null;
    try { seen = localStorage.getItem("pt-dev-build"); localStorage.setItem("pt-dev-build", String(st.running ? st.running.number : 0)); } catch {}
    if (st.running && seen !== String(st.running.number)) toast(`ScoreAtlasDev updated itself (update ${st.running.number}): ${st.running.notes[0]}`, 7000);
  }
  dev = st;
  const name = (b) => `update ${b.number} of ${b.date}`;
  $("devStatus").textContent = [
    st.running ? `This copy runs ${name(st.running)}.` : `This copy runs what Xcode built in (web app ${st.builtIn}).`,
    st.checking ? "Looking for updates…" : st.problem ? `Couldn’t look for updates: ${st.problem}.` : st.next ? `${name(st.next)} is ready; the next start uses it.`.replace("u", "U")
      : st.failed ? `Update ${st.failed} didn’t start here, so it isn’t used. Tell Claude.` : "It is the newest.",
  ].join(" ");
  $("devNotes").replaceChildren(...((st.next || st.running || { notes: [] }).notes).map((n) => { const li = document.createElement("li"); li.textContent = n; return li; }));
  $("devUse").hidden = !st.next;
  if (!st.next || mode !== "idle") return;
  if (!touched) useDevUpdate();
  else if (devTold !== st.next.number) { devTold = st.next.number; toast("An update for ScoreAtlasDev is ready. Close the app and open it again to use it.", 5000); }
};
function useDevUpdate() {
  if (dev.next && mode === "idle" && !replay) native({ dev: "use" });
}
function sendTestsSoon(ms) {
  setTimeout(() => { if (testerOn && tester && settings.testSend !== false && mode === "idle") tester.send(); }, ms);
}
function showTestSettings() {
  $("setTestSend").checked = settings.testSend !== false;
  $("testKey").value = tester ? tester.key : "";
  showTestStatus(tester ? tester.status : null);
  if (tester && tester.key && !tester.status.check) tester.check(); // says whether the test box takes the saved password
}
function showTestStatus(st) {
  const el = $("testStatus");
  if (!el || !st) return;
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  const parts = [];
  const playing = (sec) => { const m = Math.round(sec / 60); return sec >= 90 ? `${m} min of playing` : `${Math.round(sec)} s of playing`; };
  if (st.keepError) parts.push(st.keepError);
  if (st.sending) parts.push(tester && tester.background ? "Handing a session over for sending…" : "Sending a session…");
  else if (st.waiting) parts.push(`${st.waiting === 1 ? "One session" : `${st.waiting} sessions`} waiting to be sent.`);
  const bg = st.background && st.background.sessions ? st.background.sessions : [];
  for (const b of bg) parts.push(b.error ? `A session (${playing(b.seconds)}) is waiting: ${b.error}` : `Sending ${playing(b.seconds)} in the background (${b.total - b.left} of ${b.total} files sent; this goes on with the app closed).`);
  if (st.check) parts.push(st.check.text);
  if (st.error && !(st.check && st.check.ok === false)) parts.push(st.error);
  if (st.kept && (!st.last || st.kept.at > st.last.at)) parts.push(`${st.kept.how === "recovered" ? "Kept a session that wasn’t finished" : "Kept the last session"} ${ago(st.kept.at)} (${playing(st.kept.seconds)}).`);
  if (st.last) parts.push(`Last sent ${ago(st.last.at)} (${playing(st.last.seconds)}).`);
  if (!parts.length) parts.push(settings.testSend === false ? "Not sending sessions." : "Nothing waiting. Sessions are saved as you play and sent after Stop.");
  el.textContent = parts.join(" ");
}
$("setTestSend").addEventListener("change", (e) => { settings.testSend = e.target.checked; saveSettings(); showTestStatus(tester && tester.status); if (settings.testSend) sendTestsSoon(500); });
$("testKey").addEventListener("change", (e) => { if (tester) { tester.key = e.target.value; tester.check().then((ok) => { if (ok) sendTestsSoon(300); }); } });
$("testShow").addEventListener("click", (e) => {
  const box = $("testKey"), show = box.type === "password";
  box.type = show ? "text" : "password";
  e.currentTarget.textContent = show ? "Hide" : "Show";
  e.currentTarget.setAttribute("aria-pressed", String(show));
});
$("testSendNow").addEventListener("click", () => { if (tester && mode === "idle") tester.send(); });

function startTape() {
  tape = null;
  clearInterval(tapeTimer);
  if (!testerOn || settings.testSend === false) return;
  const sec = scoreSectionOf();
  const version = (($("aboutText").textContent || "").match(/version ([\d.]+ \(build \d+\))/) || [])[1] || "";
  tape = new SessionTape({
    piece: fileName.textContent, key: state.key, pages: state.count, startPage: state.page, version: dev && dev.running ? `${version}, update ${dev.running.number}` : version, native: NATIVE,
    userAgent: navigator.userAgent, screen: { w: innerWidth, h: innerHeight }, settings: { ...settings }, hands,
    view: { twoUp: isTwoUp(), halfTurns: view.halfTurns, crop: view.crop },
    sheetMusic: sec ? { measures: sec.measures, pages: sec.pages, options: sec.options || null, readByApp: !!sec.readByApp, readerVersion: sec.readerVersion ?? null, source: sec.source ?? null, tempoScale: sec.tempoScale || 1, taughtAt: sec.taughtAt || 0, order: sec.order ? Array.from(sec.order) : null } : null,
    taught: sectionsOf(state.lesson).filter((x) => !x.fromScore).length,
  });
  if (sec && sec.scoreFile) {
    const b = sec.scoreFile instanceof Uint8Array ? sec.scoreFile : new Uint8Array(sec.scoreFile);
    tape.attach(b[0] === 0x50 && b[1] === 0x4b ? "sheet-music.mxl" : "sheet-music.musicxml", b);
  }
  tapeTurns = turnLog.length;
  tapeTimer = setInterval(tapeTick, 100);
  snapLater("start", 400);
  tapeSaved = 0;
  saveTape(tape); // the sheet music and context at once: even a session the app never stops keeps those
}
let tapeSaved = 0;
// What's new on the tape, saved on the iPad (every minute of playing: a session is never lost whole)
function saveTape(t, info) {
  if (!t || !tester || !recorder) return Promise.resolve();
  let files;
  try { files = t.flush(recorder); } catch (e) { tapeError(e); return Promise.resolve(); }
  tapeSaved = recorder.duration;
  const rec = recorder, upTo = t.heard;
  return tester.save(t.id, files, { open: true, seconds: Math.round(recorder.duration), ...info })
    .then(() => rec.release(upTo), tapeError); // saved on the iPad: older sound may leave memory
}
function tapeError(e) {
  if (!tester) return;
  const full = e && (e.name === "QuotaExceededError" || /quota|space/i.test(e.message || ""));
  tester.status.keepError = full ? "This device is out of room for test sessions: the session couldn’t be saved." : `The session couldn’t be saved (${(e && (e.message || e.name)) || "unknown"}).`;
  console.log("test session:", e);
  showTestStatus(tester.status);
}
// What the app shows, at each heard frame (the tape keeps one every 0.1 s of the audio clock)
function tapeSample(t) {
  const f = follower.lesson, j = follower.position;
  // every jump with what made it (a lookup, the belief, a check, the notes, I'm here): which rule moved the page
  const mv = follower.lastMove;
  if (mv && mv !== tape.lastMove) {
    tape.lastMove = mv;
    const bar = (k) => (f && f.played && k >= 0 ? f.played[k] : -1);
    tape.event(t, "move", { why: mv.why || "?", fromBar: bar(mv.from), toBar: bar(mv.to), fromPage: follower.pageAt[mv.from] || 0, toPage: follower.pageAt[mv.to] || 0 });
  }
  const other = shown.find((e) => e.page !== state.page);
  tape.sample(t, { page: state.page, page2: other ? other.page : 0, bar: markerBar, status: follower.status, unsure: follower.unsure || jumpHeld(), pos: j, played: f && f.played ? f.played[j] : -1 });
}
function tapeTick() {
  if (!tape || mode !== "follow" || !follower) return;
  if (recorder && recorder.duration - tapeSaved >= TEST_SETTINGS.flushEvery) saveTape(tape);
  if (recorder && recorder.full && !tape.soundFull) { tape.soundFull = true; tape.event(lastFrameTime, "sound-full", { seconds: Math.round(recorder.duration) }); }
  while (tapeTurns < turnLog.length) {
    const e = turnLog[tapeTurns++];
    tape.event(e.time, "turn", { page: e.page, how: e.how });
    snapLater(e.how === "pianist" ? "pianist-turn" : `turn-${e.how}`, 700); // once the new page is drawn
  }
}
function snapLater(why, ms) {
  const t = tape;
  setTimeout(async () => {
    if (!t || tape !== t) return;
    const at = lastFrameTime;
    const bytes = await snapStand().catch(() => null);
    if (bytes && tape === t) t.picture(at, why, bytes);
  }, ms);
}
// The stand as it looks: the pages (with markings) and the highlight, about 900 px wide, as a JPEG
async function snapStand() {
  const box = stand.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const w = Math.min(900, Math.round(box.width)), k = w / box.width;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = Math.round(box.height * k);
  const g = c.getContext("2d");
  g.fillStyle = getComputedStyle(stand).backgroundColor || "#fff";
  g.fillRect(0, 0, c.width, c.height);
  for (const cv of sheet.querySelectorAll(".page canvas")) {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height || !cv.width || cv.closest(".leaving")) continue;
    g.drawImage(cv, (r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k);
  }
  if (!marker.hidden) {
    // (where it is going, not where a glide has got to)
    marker.style.transition = "none";
    const r = marker.getBoundingClientRect();
    marker.style.transition = "";
    g.fillStyle = "rgba(0, 113, 235, 0.18)";
    g.fillRect((r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k);
    g.strokeStyle = "rgba(0, 104, 219, 0.9)";
    g.lineWidth = 3;
    g.strokeRect((r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k);
  }
  const blob = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.72));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}
// After Stop: the session with its sound, kept on the iPad and sent when the app is idle
function keepTape() {
  clearInterval(tapeTimer);
  const t = tape;
  tape = null;
  if (!t || !recorder || !tester) return;
  t.event(lastFrameTime, "stop");
  if (recorder.duration < TEST_SETTINGS.minSeconds) { tester.serial(t.id, () => tester.forget(t.id)).catch(() => {}); return; } // too short to keep
  t.context.notes = notesState ? { ...notesState } : null;
  t.context.turnShift = settings.turnShift;
  try {
    const pkg = t.package(recorder);
    tester.save(t.id, pkg.files, { open: false, seconds: pkg.manifest.seconds })
      .then(() => tester.finish(t.id, pkg.manifest))
      .then(() => sendTestsSoon(3000), tapeError);
  } catch (e) { tapeError(e); }
}

// Play the last session from `at` seconds into it
function startReplay(at = 0, R = lastRecording) {
  if (!R || (mode !== "idle" && mode !== "replay")) return;
  if (replay && replay.R !== R) stopReplay();
  if (!replay) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const buf = ctx.createBuffer(1, R.samples.length, R.rate);
    buf.getChannelData(0).set(R.samples);
    replay = { ctx, buf, src: null, playing: false, offset: 0, t0: 0, raf: 0, lastM: -1, lastSeen: -1, R };
  }
  mode = "replay"; lineAt = -1;
  replayBar.hidden = false;
  rpSeek.max = String(R.duration);
  $("rpKeep").hidden = R !== lastRecording || !!R.kept;
  $("rpTitle").textContent = R.title || "Last session";
  updateButtons();
  playFrom(at);
}

function replayNow() {
  const r = replay;
  return r.playing ? r.offset + (r.ctx.currentTime - r.t0) : r.offset;
}

function stopSource() {
  const r = replay;
  if (r && r.src) { r.src.onended = null; try { r.src.stop(); } catch {} r.src.disconnect(); r.src = null; }
}

function playFrom(at) {
  const r = replay, R = replay.R;
  stopSource();
  at = Math.max(0, Math.min(R.duration - 0.05, at));
  const src = r.ctx.createBufferSource();
  src.buffer = r.buf;
  src.connect(r.ctx.destination);
  r.ctx.resume().catch(() => {});
  src.start(0, at);
  Object.assign(r, { src, t0: r.ctx.currentTime, offset: at, playing: true, lastM: -1 });
  src.onended = () => { if (r.src === src) { r.playing = false; r.offset = R.duration; drawReplay(); } };
  tickReplay();
}

function pauseReplay() {
  const r = replay;
  if (!r) return;
  if (r.playing) { r.offset = replayNow(); stopSource(); r.playing = false; drawReplay(); }
  else playFrom(r.offset >= r.R.duration - 0.1 ? 0 : r.offset);
}

function tickReplay() {
  const r = replay;
  if (!r) return;
  cancelAnimationFrame(r.raf);
  drawReplay();
  if (r.playing) r.raf = requestAnimationFrame(tickReplay);
}

// The bar being played at this moment of the recording (from where the follower was), and the page showing
function drawReplay() {
  const r = replay;
  if (!r) return;
  const R = r.R;
  const t = replayNow(), at = R.startTime + t;
  let m = -1;
  const log = R.log, sec = R.sec;
  if (R.track && sec && sec.layout) {
    // a kept take: the bar at each tenth of a second, worked out when it was kept
    const k = Math.min(R.track.length - 1, Math.max(0, Math.floor(t * 10)));
    m = R.track[k] >= 0 && sec.layout[R.track[k]] ? R.track[k] : -1;
  } else if (log && sec && sec.layout && log.n) {
    // the last frame at or before this moment, then back over a moment the follower wasn't sure (up to 1.5 s)
    let lo = 0, hi = log.n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (log.time[mid] <= at) lo = mid; else hi = mid - 1; }
    for (let i = lo; i >= 0 && i > lo - 75; i--) if (log.pos[i] >= 0) { m = log.lesson.measure[log.pos[i]]; break; }
  }
  let page = R.firstPage;
  for (const turn of R.turns) if (turn.time <= at) page = turn.page;
  if (m >= 0 && sec.layout[m]) page = sec.layout[m].page;
  if (!showing(page, 0.5) && !(page === state.page)) show(page);
  const box = m >= 0 && sec.layout[m];
  const where = box ? entryFor(box) : null;
  if (where) { keepInView(box); placeOnPage(marker, box, where.canvas); marker.hidden = false; } else marker.hidden = true;
  rpSeek.value = String(t);
  rpTime.textContent = `${clock(t)} / ${clock(R.duration)}`;
  say(rpPlay, r.playing ? "Pause" : "Play");
  rpPlay.setAttribute("aria-pressed", String(r.playing));
}

function stopReplay() {
  if (!replay) return;
  stopSource();
  cancelAnimationFrame(replay.raf);
  replay.ctx.close().catch(() => {});
  replay = null;
  replayBar.hidden = true;
  marker.hidden = true;
  mode = "idle";
  updateButtons();
}

rpPlay.addEventListener("click", () => { pauseReplay(); backToMusic(); });
$("rpBack").addEventListener("click", () => { if (replay) { const t = replayNow() - 5; replay.playing ? playFrom(t) : ((replay.offset = Math.max(0, t)), drawReplay()); } });
$("rpFwd").addEventListener("click", () => { if (replay) { const t = replayNow() + 5; replay.playing ? playFrom(t) : ((replay.offset = Math.min(replay.R.duration, t)), drawReplay()); } });
rpSeek.addEventListener("input", () => {
  lineAt = -1;
  if (!replay) return;
  const t = Number(rpSeek.value);
  if (replay.playing) playFrom(t);
  else { replay.offset = t; drawReplay(); }
});
$("rpClose").addEventListener("click", () => { stopReplay(); backToMusic(); });
$("replayBtn").addEventListener("click", () => startReplay(0));
// play from a moment (engine clock) of the last session, a second early
function replayFromClock(t) {
  if (!lastRecording) return;
  startReplay(Math.max(0, t - lastRecording.startTime - 1));
}

/* ---------- Kept takes: recordings saved with the piece, to listen to later (auditions, lessons, progress) ---------- */
// Kept as 16,000 samples a second, 16-bit (about 2 MB a minute), with the bar being played every tenth of a second
// (from where the follower was), so a take plays back with the highlight and the pages following.
function barTrack(R) {
  const n = Math.ceil(R.duration * 10), track = new Int16Array(n).fill(-1);
  const log = R.log;
  if (!log || !log.n) return track;
  let i = 0;
  for (let k = 0; k < n; k++) {
    const at = R.startTime + k / 10;
    while (i + 1 < log.n && log.time[i + 1] <= at) i++;
    for (let j = i; j >= 0 && j > i - 75; j--) if (log.pos[j] >= 0) { track[k] = log.lesson.measure[log.pos[j]]; break; }
  }
  return track;
}
const takeKey = (key, id) => `${key}|take|${id}`;
async function keepTake() {
  const R = lastRecording, key = state.key;
  if (!R || !key || R.kept) return;
  const samples = new Int16Array(R.samples.length);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.max(-32768, Math.min(32767, Math.round(R.samples[i] * 32767)));
  const id = Date.now();
  const when = new Date(id).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const take = { id, name: `Take, ${when}`, date: id, rate: R.rate, duration: R.duration, startTime: R.startTime, samples, track: barTrack(R), turns: R.turns, firstPage: R.firstPage, hand: sessionHands };
  try {
    await saveLesson(takeKey(key, id), take);
    const list = ((await loadLesson(`${key}|takes`)) || {}).list || [];
    list.push({ id, name: take.name, date: id, duration: R.duration });
    await saveLesson(`${key}|takes`, { list });
    R.kept = true;
    $("rpKeep").hidden = true;
    renderReport();
    toast(`Kept: ${clock(R.duration)} (Practice → Kept takes)`, 2600);
  } catch {
    toast("Couldn’t keep the take: this device may be out of space.", 3500);
  }
}
async function showTakes() {
  const body = $("takesBody");
  const key = state.key;
  const list = key ? ((await loadLesson(`${key}|takes`)) || {}).list || [] : [];
  body.textContent = "";
  if (!list.length) {
    body.append(empty("mic", "No takes kept yet", "After practicing this piece with Follow, tap Keep this take in the practice report (or while listening back)."));
    return;
  }
  const total = list.reduce((n, t) => n + t.duration, 0);
  body.append(el("p", "note", `${plural(list.length, "take")}, ${clock(total)} in all (about ${Math.max(1, Math.round((total * 32) / 1024))} MB on this device).`));
  const ul = el("ul", "takes-list");
  for (const t of [...list].sort((a, b) => b.date - a.date)) {
    const li = el("li");
    const info = el("div", "take-info");
    info.append(el("b", null, t.name), el("span", null, `${clock(t.duration)} · ${new Date(t.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`));
    const acts = el("div", "lib-actions");
    const btn = (text, cls, fn, label) => { const b = el("button", `btn small ${cls}`, text); b.type = "button"; if (label) b.setAttribute("aria-label", label); b.addEventListener("click", fn); return b; };
    acts.append(
      btn("Play", "primary", () => playTake(t.id), `Play ${t.name}`),
      btn("Share", "", () => shareTake(t.id)),
      btn("Rename", "", async () => {
        const name = window.prompt("Name for this take:", t.name);
        if (!name || !name.trim()) return;
        t.name = name.trim();
        await saveLesson(`${key}|takes`, { list });
        const full = await loadLesson(takeKey(key, t.id));
        if (full) { full.name = t.name; await saveLesson(takeKey(key, t.id), full); }
        showTakes();
      }),
      btn("Delete", "quiet", async (e) => {
        const b = e.currentTarget;
        if (!b.dataset.armed) { b.dataset.armed = "1"; say(b, "Tap again"); setTimeout(() => { b.dataset.armed = ""; say(b, "Delete"); }, 3000); return; }
        await forgetLesson(takeKey(key, t.id)).catch(() => {});
        await saveLesson(`${key}|takes`, { list: list.filter((x) => x !== t) });
        showTakes();
      }),
    );
    li.append(info, acts);
    ul.append(li);
  }
  body.append(ul);
}
async function loadTake(id) {
  const t = await loadLesson(takeKey(state.key, id));
  if (!t) { toast("That take isn’t on this device anymore", 2500); return null; }
  const samples = new Float32Array(t.samples.length);
  for (let i = 0; i < samples.length; i++) samples[i] = t.samples[i] / 32768;
  return { ...t, samples, sec: scoreSectionOf(), title: t.name, kept: true };
}
async function playTake(id) {
  if (mode !== "idle" && mode !== "replay") { toast("Stop following first", 1800); return; }
  const R = await loadTake(id);
  if (!R) return;
  closePanels();
  if (replay) stopReplay();
  startReplay(0, R);
}
async function shareTake(id) {
  const R = await loadTake(id);
  if (!R) return;
  await shareFile(wavFile(R.samples, R.rate), `${fileName.textContent} - ${R.name.replace(/[\\/:*?"<>|]+/g, " ")}.wav`, "audio/wav");
}
$("rpKeep").addEventListener("click", () => keepTake());

const breathe = () => new Promise((r) => setTimeout(r, 30)); // let the screen update between long steps

// A page of the PDF as a gray image, about 130 dots per inch, for finding the measures
async function pageImage(n, pdf = state.pdf, long = 0) { // long: its longer side instead, in dots
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: long ? long / Math.max(base.width, base.height) : 1100 / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const gray = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[4 * i] * 0.3 + rgba[4 * i + 1] * 0.59 + rgba[4 * i + 2] * 0.11) | 0;
  const { width: w, height: h } = canvas;
  canvas.width = canvas.height = 0;
  return { gray: whitePaper(gray, w, h), w, h };
}

// Add the piece's sheet music (MusicXML from Audiveris, or from anywhere): read it, find its measures on the PDF's
// pages, and learn how it sounds, so Follow works without teaching. Options: parts = the parts the pianist plays
// (the others are left out of what the app listens for); pageStarts = the first bar of each page from page 2, for
// sheet music whose pages don't match the PDF (the measures are then found on the PDF by counting barlines).
// It takes a while for a long piece, and the app can be used meanwhile. So it belongs to the piece it was begun for, also
// when another one is opened (until 2026-12-24 it then replaced that one's sheet music); it waits while the pianist plays;
// and one is made at a time. True once it is in place, false when not, null when it couldn't be kept (and that was said).
// options.key: the piece it is for, when the caller waited for something before; options.from: the section the options were
// taken from, when the app makes it again by itself (nothing happens once that one was changed, replaced or removed);
// options.remake: gives the options at its turn, from the section that is in place then (null: nothing to do)
const held = new Map(); // PDFs still needed here: how many times
let adding = Promise.resolve();
function addScore(bytes, name, options = {}) {
  if (!state.pdf || mode !== "idle") return Promise.resolve(false);
  if (options.key && options.key !== state.key) {
    if (!options.quiet) toast(`${name} wasn’t added, because another piece was opened. Please add it again.`, 7000);
    return Promise.resolve(false);
  }
  const { pdf, key } = state, title = fileName.textContent;
  held.set(pdf, (held.get(pdf) || 0) + 1);
  if (!options.quiet || $("status").dataset.kind !== "error") setStatus("Reading the sheet music…"); // (also while another piece's is still being made)
  const run = adding.then(() => makeScore(bytes, name, options, { pdf, key, title })).finally(() => {
    if (held.get(pdf) > 1) held.set(pdf, held.get(pdf) - 1);
    else { held.delete(pdf); if (state.pdf !== pdf) pdf.destroy(); }
  });
  adding = run.catch(() => {});
  return run;
}
const sameBytes = (a, b) => a === b || !!(a && b && a.length === b.length && a.every((x, i) => x === b[i])); // (a piece opened again has a copy)
async function makeScore(bytes, name, options, { pdf, key, title }) {
  const open = () => state.key === key, count = pdf.numPages;
  const say = (text) => { if (open() && $("status").dataset.kind !== "error") setStatus(text); }; // (something that went wrong meanwhile stays to be read)
  const kept = async () => (open() && state.lesson) || (await loadLesson(key).catch(() => null));
  // (not while playing, nor while the last session is looked back on: what it learns belongs to the sheet music it was played with)
  const busy = () => mode !== "idle" || (options.keepLearned && learningTakes);
  const step = async (text) => {
    say(text);
    await breathe();
    if (busy()) say(null);
    while (busy()) await new Promise((done) => setTimeout(done, 500));
  };
  const before0 = sectionsOf(await kept()).find((x) => x.fromScore) || null;
  if (options.remake) {
    const more = options.remake(before0);
    if (!more) { say(null); return true; }
    [bytes, name, options] = [before0.scoreFile, before0.name, { quiet: true, ...more, readByApp: before0.readByApp, from: before0 }];
  }
  const over = (lesson) => (options.from && (sectionsOf(lesson).find((x) => x.fromScore) || {}).taughtAt !== options.from.taughtAt) || (options.still && !options.still());
  if (over(await kept())) { say(null); return false; }
  scoreBtn.disabled = applyBtn.disabled = true;
  try {
    await step("Reading the sheet music…");
    const full = readScore(bytes);
    // new sheet music: start with the piano part(s) only, when there clearly are some
    if (options.parts === undefined) options = { ...options, parts: suggestParts(full.parts).mine };
    let score = keepParts(full, options.parts);
    const byBars = !!(options.pageStarts && options.pageStarts.length);
    // sheet music read from this very PDF: bars split or joined by the reader are mended to the counts printed on the
    // pages (a pickup bar on page 1 isn't counted by the printed numbers)
    if (mendsBars(options)) {
      const counts = { ...options.printedCounts }, ms = score.measures;
      const q = ms.map((m) => m.quarters).sort((a, b) => a - b), usual = q[q.length >> 1] || 4;
      if (counts[1] && ms.length && ms[0].quarters < 0.75 * usual) counts[1]++;
      score = repairBars(score, counts).score;
    }
    // notes the pianist's playing proved misread (engine/autocorrect.js), corrected
    if (options.clefs && options.clefs.length) score = applyClefs(score, options.clefs); // clefs the reader missed (engine/clefs.js)
    if (options.bars && options.bars.length) score = applyBars(score, options.bars); // bars read badly, as they are played (engine/learnbars.js)
    if (options.fixes && options.fixes.length) score = applyCorrections(score, options.fixes);
    // bars the reader made too long (a missed triplet mark, an extra voice) squeezed back to the meter (1.2.1)
    score = fitMeters(score).score;
    if (options.trills && options.trills.length) score = applyTrills(score, options.trills); // trills the reader left out (engine/learntrills.js)
    const firstPage = Math.max(1, Math.min(count, Math.round(options.firstPage || 1)));
    // with bar numbers typed or read from the pianist's pages: the numbers printed at the start of each line, when
    // the app has read them, say how many bars each line holds and which bar each box is
    const printed = byBars ? await loadLesson(`${key}|bars`).catch(() => null) : null;
    const lines = printed && printed.pages === count ? printed.systems : null;
    // ... and tie the sheet music's own bar numbers (another edition's, read by Audiveris) to the printed ones at the
    // first and last bar and the double bars both have, so bars a few apart don't put page turns late
    let anchors = null;
    if (byBars && lines && printed.last) {
      const nums = barNumbers(score);
      const readingDoubles = score.measures.map((m, i) => (m.doubleBar ? nums[i] : 0)).filter(Boolean);
      anchors = barMap({ printedLast: printed.last, readingLast: nums[nums.length - 1], printedDoubles: printed.doubles || [], readingDoubles, printedFirst: lines[0].start, readingFirst: nums[0] || 1 });
    }
    if (byBars) score = withPageStarts(score, anchors ? options.pageStarts.map((n) => printedToReading(n, anchors)) : options.pageStarts, firstPage);
    else score = shiftPages(score, firstPage);
    if (!score.measures.some((m) => m.notes.length)) throw new Error("the parts you chose have no notes.");
    // a file that never starts a new line of music (some exports leave the line breaks out) says nothing about the lines
    // on the page: find them from the picture, as with bar numbers
    const counts = byBars || !score.measures.some((m) => m.system > 1) ? {} : systemCounts(score);
    const barNo = byBars ? barNumbers(score).map((n) => (anchors ? readingToPrinted(n, anchors) : n)) : null; // printed numbers
    // Which staves of each line of music are the pianist's, to see the bars where their part only rests (a concerto's
    // two-piano score: the soloist's staves while the orchestra plays). Sheet music read from this very PDF: the
    // ticked parts' staves, in score order. From another edition: all of them when the staves match, or the top pair
    // of a four-staff line (a two-piano score puts the soloist on top).
    const keptIdx = options.parts && options.parts.length ? options.parts : full.parts.map((_, i) => i);
    const { split } = suggestParts(full.parts), pianos = keptIdx.filter((i) => !split.includes(i)); // (a missed brace's two one-staff parts are the same two staves)
    const keptStaves = (pianos.length ? pianos : keptIdx).reduce((n, i) => n + ((full.parts[i] && full.parts[i].staves) || 1), 0);
    const allStaves = full.parts.reduce((n, p) => n + (p.staves || 1), 0);
    const partNotes = full.parts.map(() => 0);
    for (const m of full.measures) for (const nt of m.notes) if (partNotes[nt.part] !== undefined) partNotes[nt.part]++;
    const noteSum = partNotes.reduce((a, b) => a + b, 0) || 1;
    const keptOnTop = pianos.length === 1 && partNotes.slice(0, pianos[0]).every((c) => c < 0.02 * noteSum);
    const pianistStaves = (count) => {
      if (!byBars && count === allStaves) {
        const out = [];
        let at = 0;
        full.parts.forEach((p, i) => { for (let k = 0; k < (p.staves || 1); k++, at++) if (keptIdx.includes(i)) out.push(at); });
        return out;
      }
      if (count === keptStaves) return Array.from({ length: count }, (_, k) => k);
      // a four-staff line with the pianist's two-staff part on top: another edition's two-piano score, or this PDF read
      // with a few stray misread parts besides (1.0 test: the Henle reading's extra "parts" meant no rest was ever found)
      if (count === 4 && keptStaves === 2 && (byBars || keptOnTop)) return [0, 1];
      return null;
    };
    const rests = new Uint8Array(score.measures.length);
    const markRests = (img, list) => { // list: [measure index, box]
      if (!list.length) return;
      // the first bar of a line also holds the clef and key signature: staffInkInBoxes skips them (1.0 test: those bars
      // never counted as rests)
      const starts = list.map(([, b]) => !list.some(([, o]) => o !== b && o.x1 <= b.x0 + 0.01 && o.y0 < b.y1 && o.y1 > b.y0));
      const ink = staffInkInBoxes(img.gray, img.w, img.h, list.map((x, k) => ({ ...x[1], start: starts[k] })));
      list.forEach(([mi], k) => {
        const mine = pianistStaves(ink[k].length);
        const wide = list[k][1].x1 - list[k][1].x0 >= 0.06; // a sliver of a box (a bar found wrongly) says nothing
        if (wide && mine && mine.length && mine.every((st) => ink[k][st] < 0.015)) rests[mi] = 1;
      });
    };
    // (the file's own page numbers, moved to where the music starts in the PDF)
    const layout = new Array(score.measures.length).fill(null);
    for (let page = 1; page <= Math.min(score.pages, count); page++) {
      const here = score.measures.map((m, i) => (m.page === page ? i : -1)).filter((i) => i >= 0);
      if (!here.length) continue;
      await step(`Finding the measures on page ${page} of ${score.pages}…`);
      const img = await pageImage(page, pdf);
      let boxes = counts[page] ? findMeasures(img.gray, img.w, img.h, counts[page]) : null;
      // printed bar numbers: boxes for this page's printed bars, each measure in the box of its own bar number
      const onPage = lines ? lines.filter((l) => l.page === page) : [];
      if (!boxes && onPage.length) {
        const after = lines.find((l) => l.page > page);
        const per = onPage.map((l, i) => (i + 1 < onPage.length ? onPage[i + 1].start : after ? after.start : l.start + Math.max(1, l.bars || 1)) - l.start);
        const printedBoxes = per.every((n) => n >= 1 && n <= 30) ? findMeasures(img.gray, img.w, img.h, per) : null;
        if (printedBoxes) {
          const first = onPage[0].start;
          here.forEach((mi) => {
            const b = printedBoxes[barNo[mi] - first];
            if (b) layout[mi] = { page, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
          });
          if (here.some((mi) => layout[mi])) { markRests(img, here.filter((mi) => layout[mi]).map((mi) => [mi, layout[mi]])); continue; }
        }
      }
      if (!boxes) boxes = findMeasuresByCount(img.gray, img.w, img.h, here.length);
      if (!boxes) continue;
      here.forEach((mi, k) => { if (boxes[k]) layout[mi] = { page, x0: boxes[k].x0, y0: boxes[k].y0, x1: boxes[k].x1, y1: boxes[k].y1 }; });
      markRests(img, here.filter((mi) => layout[mi]).map((mi) => [mi, layout[mi]]));
    }
    await step("Learning how the music sounds…");
    // the pianist's tempo learned from their playing (engine/tempo.js): kept while the same file is made again
    const sameFile = !!before0 && (before0.scoreFile === bytes || (!!options.from && sameBytes(before0.scoreFile, bytes))); // (made again; a file added by hand starts afresh)
    const tempoScale = options.tempoScale > 0 ? options.tempoScale : sameFile ? before0.tempoScale || 1 : 1;
    const sound = tempoScale !== 1 ? { ...SCORE_SETTINGS, tempoScale } : SCORE_SETTINGS;
    const section = await sectionInBackground(score, sound).catch(() => scoreSection(score, sound)); // (10 seconds for a long piece)
    Object.assign(section, {
      layout, rests, measures: score.measures.length, pages: score.pages, name,
      order: Int16Array.from(playOrder(score)), // played-order index -> measure, for the highlight
      scoreFile: bytes, options: { parts: options.parts || null, pageStarts: byBars ? options.pageStarts : [], firstPage, printedCounts: options.printedCounts || null, fixes: options.fixes || null, clefs: options.clefs || null, bars: options.bars || null, trills: options.trills || null, tempoScale: tempoScale !== 1 ? tempoScale : undefined },
      barAnchors: anchors,
      readByApp: !!(options.readByApp || (options.readByApp === undefined && sameFile && before0.readByApp)),
      // which reader made it, and from what (1.1: pieces are read again when the reader improves; a cleaner copy is only
      // read again when the app has kept it)
      readerVersion: options.readerVersion !== undefined ? options.readerVersion : sameFile ? before0.readerVersion : undefined,
      source: options.source !== undefined ? options.source : sameFile ? before0.source : undefined,
      layoutVersion: LAYOUT_VERSION,
      meters: METERS, // bar lengths fitted to the meter (1.2.1)
      endings: PLAY_ORDER, // the play order's version (see reorder)
      partList: full.parts.map((p) => ({ name: p.name, staves: p.staves, notes: p.notes, bars: p.bars, along: p.along })),
      // bar numbers as printed on the pianist's pages (they differ from another edition's)
      barInfo: score.measures.map((m, i) => ({ number: anchors ? String(barNo[i]) : m.number, quarters: m.quarters, tempo: m.tempo })),
    });
    // replace any earlier sheet music; taught sections stay (they're used where they fit better)
    // (what was learned from the pianist's playing belongs to the old sheet music's bars: it goes with it, unless only
    // notes were corrected, which leaves the bars as they were)
    const keepLearned = !!options.keepLearned;
    // evidence about misread notes belongs to this reading: another file starts afresh
    await step("Learning how the music sounds…"); // (nobody plays now)
    const takes = own && own.key === key ? own : await loadLesson(`${key}|own`).then((o) => o && { tag: o.scoreTag, takes: o.takes || [] }, () => null);
    const there = open() || (await loadMeta(key).catch(() => null)), old = await kept();
    if (!there || over(old)) { say(null); return false; } // (the piece was removed meanwhile, or see options.from)
    const lesson = { version: 2, sections: [section, ...sectionsOf(old).filter((s) => !s.fromScore && (keepLearned || !s.learned))] };
    if (open()) state.lesson = lesson;
    const saved = saveLesson(key, lesson);
    if (!sameFile) { forgetLesson(`${key}|evidence`).catch(() => {}); forgetLesson(`${key}|clefs`).catch(() => {}); }
    if (!keepLearned) forgetLesson(`${key}|pending`).catch(() => {});
    // (takes of the pianist's playing are labeled with this sheet music's bars: a new reading starts afresh; notes
    // corrected leave the bars as they were, so the takes keep their tag below)
    if (keepLearned && takes && before0 && takes.tag === before0.taughtAt && takes.takes.length) {
      takes.tag = section.taughtAt;
      saveLesson(`${key}|own`, { scoreTag: section.taughtAt, takes: takes.takes }).catch(() => {});
    } else if (!keepLearned) forgetLesson(`${key}|own`).catch(() => {});
    // the pace measured in earlier sessions belongs to this file's tempo markings: kept with it, forgotten with another
    // (a new reading of the same music with the same bars, 1.1: the pace still belongs to it)
    if (sameFile || (options.keepTempo && before0)) retagTempo(key, before0.taughtAt, section.taughtAt);
    else forgetLesson(`${key}|tempo`).catch(() => {});
    say(null);
    if (open()) updateLessonInfo();
    updateButtons();
    if (!options.quiet && open()) lightBars();
    let note = "";
    if (score.pages > count || (firstPage === 1 && score.pages !== count)) {
      note = byBars
        ? ` Note: your bar numbers give ${plural(score.pages, "page")}, the PDF has ${plural(count, "page")}.`
        : ` Note: the sheet music has ${plural(score.pages, "page")}, the PDF ${plural(count, "page")}. If pages turn at the wrong places, type the first bar of each page under Sheet music options.`;
    }
    if (!options.quiet && (open() || (await saved.then(() => true, () => false)))) toast(open() ? `Sheet music ready: ${plural(score.measures.length, "measure")}. Tap Follow and play.${note}` : `The sheet music for “${title}” is ready.`, note ? 8000 : 4500);
    keepData();
    return await saved.then(() => true, () => { toast("Couldn’t save the sheet music on this device.", 3000); return null; });
  } catch (err) {
    if (open()) setStatus(`Couldn’t use ${name}: ${err.message || err}`, "error");
    else if (!options.quiet) toast(`Couldn’t use ${name} for “${title}”: ${err.message || err}`, 7000);
    return false;
  } finally {
    updateButtons();
  }
}
scoreBtn.addEventListener("click", () => scoreInput.click());
scoreInput.addEventListener("change", () => {
  const file = scoreInput.files && scoreInput.files[0];
  scoreInput.value = "";
  backToMusic();
  if (!file) return;
  const { key } = state;
  file.arrayBuffer().then((buf) => addScore(new Uint8Array(buf), file.name, { key }),
    () => setStatus(`Couldn’t read ${file.name}. If it’s in iCloud, download it first.`, "error"));
});

// Forget everything this piece learned (asks for a second tap first)
let forgetTimer = 0;
function resetForget() {
  clearTimeout(forgetTimer);
  say(forgetBtn, scoreSectionOf() ? "Remove the sheet music" : "Forget what I taught");
  forgetBtn.dataset.armed = "";
}
forgetBtn.addEventListener("click", () => {
  if (!forgetBtn.dataset.armed) {
    say(forgetBtn, scoreSectionOf() ? "Tap again to remove" : "Tap again to forget");
    forgetBtn.dataset.armed = "1";
    forgetTimer = setTimeout(resetForget, 4000);
    return;
  }
  const key = state.key, music = scoreSectionOf(), taught = music ? sectionsOf(state.lesson).filter((s) => !s.fromScore && !s.learned) : [];
  state.lesson = taught.length ? { version: 2, sections: taught } : null;
  if (music) { loop = null; loopPick = 0; }
  (taught.length ? saveLesson(key, state.lesson) : forgetLesson(key)).catch(() => {});
  updateLessonInfo();
  updateButtons();
  toast(music ? "The sheet music is removed. Your PDF stays; tap Read the music for me to read it again." : "Forgot what you taught. Tap Teach to start again.", 3500);
});

// How fast this device's note recognizer runs (Help, under the microphone check): following by the notes heard would
// need it several times faster than real time. 15 s of a synthesized chord progression, timed.
$("noteSpeedBtn").addEventListener("click", async () => {
  const btn = $("noteSpeedBtn"), out = $("noteSpeedText");
  btn.disabled = true;
  out.textContent = "Loading the note recognizer…";
  try {
    const { hearNotes, loadModel } = await import("./pitch.js");
    const m = await loadModel();
    const notes = [];
    for (let k = 0; k < 30; k++) for (const d of [0, 4, 7]) notes.push({ midi: 48 + ((k * 5) % 12) + d, t0: k * 0.5, t1: k * 0.5 + 0.45 });
    const audio = synthesize(notes, 22050);
    await hearNotes(audio.subarray(0, 22050 * 2), 22050); // warm up
    out.textContent = "Listening…";
    const t0 = performance.now();
    await hearNotes(audio.subarray(0, 22050 * 15), 22050);
    const x = 15 / ((performance.now() - t0) / 1000);
    try { localStorage.setItem("pt-note-speed", String(x)); } catch {}
    out.textContent = `This device recognizes notes at ${x.toFixed(1)}× real time (${m.backend === "webgl" ? "graphics chip" : "processor"}). Listen for notes needs about 3×.`;
  } catch (err) {
    out.textContent = `The test couldn’t run: ${err.message || err}`;
  } finally { btn.disabled = false; }
});

$("forgetLearnedBtn").addEventListener("click", async () => {
  const key = state.key;
  state.lesson = { version: 2, sections: sectionsOf(state.lesson).filter((s) => !s.learned) };
  await saveLesson(key, state.lesson).catch(() => {});
  await forgetLesson(`${key}|pending`).catch(() => {});
  ownGen++;
  await forgetLesson(`${key}|own`).catch(() => {});
  if (own && own.key === key) own = { key, tag: null, takes: [] };
  await forgetLesson(`${key}|tempo`).catch(() => {});
  await forgetLesson(`${key}|clefs`).catch(() => {});
  const learned = (sec) => !!(sec && sec.scoreFile && ((sec.tempoScale || 1) !== 1 || (sec.options && (sec.options.clefs || sec.options.bars || sec.options.trills))));
  const done = !learned(scoreSectionOf()) || (await addScore(null, null, { key, quiet: true, remake: (sec) => learned(sec) && { ...sec.options, tempoScale: 1, clefs: null, bars: null, trills: null } }));
  updateLessonInfo();
  if (done) toast("Forgot what it learned from your playing. Following uses the sheet music again.", 3500);
});

teachBtn.addEventListener("click", () => {
  if (mode === "teach") finishTeach();
  else { stopHear(); startTeach(); setCard(false); }
  backToMusic();
});
$("teachDone").addEventListener("click", () => { if (mode === "teach") finishTeach(); backToMusic(); });
// the microphone taken away (see MIC_WATCH): started again from the tap the iPad may want
$("micAgain").addEventListener("click", () => { if (micLost) { micLost.tried = performance.now(); relistenNow(true); } });
followBtn.addEventListener("click", () => {
  if (!state.lesson && mode === "idle") {
    setCard(true);
    const r = reader.of(state.key);
    toast(r && r.state !== "failed" ? "The music is still being read; Follow is ready when it’s done." : "To follow this piece, tap Read the music for me (or teach it)", 3200);
    return;
  }
  if (hear) stopHear();
  if (mode === "follow") stopMode();
  else startFollow();
  backToMusic();
});
pauseBtn.addEventListener("click", () => { if (paused) resumeFollow(); else pauseFollow(); backToMusic(); });

/* ---------- Library and setlists ---------- */
pills(document.querySelectorAll(ROWS));
document.addEventListener("click", unfold);
// Pieces with their sheet music and markings as one .scoreatlas file, for another device (AirDrop opens ScoreAtlas there)
async function sendMusic(name, what) {
  toast("Packing the music…", 1500);
  try {
    marks.flush();
    const { file, pieces } = await makeBackup(what);
    const res = await shareFile(file, `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Music"}.scoreatlas`, "application/zip");
    if (res !== "cancelled") toast(`"${name}"${what.setlist ? ` with ${plural(pieces, "piece")}` : ""}: open it on the other device with Library → Add music`, 3600);
  } catch (err) { toast(`Couldn’t send it: ${err.message || err}`, 3000); }
}
const library = new LibraryUI($("library"), {
  reading: (key) => { const r = reader.of(key); return r ? { text: readingText(r), failed: r.state === "failed" } : null; },
  onOpen: (key, thumb, pages) => { setlist = null; showSetlistChip(); growing(thumb, pages, openFromLibrary(key)); },
  onAdd: () => fileInput.click(),
  onScan: () => openScanner(),
  onSend: (p) => sendMusic(p.name, { keys: [p.key] }),
  onShare: (sl) => sendMusic(sl.name, { keys: sl.items, setlist: { ...sl } }),
  onPlay: (list, index) => playSetlist(list, index),
  onClose: async () => { await freshSetlist(); if (setlist) showSetlistChip(); },
});

// A small picture of page 1, for the library (of the given document: the one open when the piece was kept)
const THUMB = 422; // pixels across: the library's covers on a sharp screen (160 until 2026-12-23; 420 until 12-24, with a scan's black edges)
async function thumbnailOf(pdf = state.pdf) {
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: THUMB / base.width });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    // a scan's black edges (the open lid of the copier) are cut away, at most a fifth from each side
    const { data } = ctx.getImageData(0, 0, c.width, c.height), dark = (x, y) => data[(y * c.width + x) * 4 + 1] < 90;
    const edge = (long, across, at) => { let cut = 0; for (let k = 0; k < long / 5; k++) { let n = 0; for (let q = 0; q < across; q++) if (at(k, q)) n++; if (n > across * 0.45) cut = k + 1; else if (k > cut + 3) break; } return cut && cut < long / 5 - 4 ? cut + 2 : 0; }; // (dark to the end: a dark page, not an edge)
    const w = c.width, h = c.height, top = edge(h, w, (k, q) => dark(q, k)), low = edge(h, w, (k, q) => dark(q, h - 1 - k)), left = edge(w, h, (k, q) => dark(k, q)), right = edge(w, h, (k, q) => dark(w - 1 - k, q));
    if (top || low || left || right) { const cut = ctx.getImageData(left, top, w - left - right, h - top - low); c.width = cut.width; c.height = cut.height; ctx.putImageData(cut, 0, 0); }
    const url = c.toDataURL("image/jpeg", 0.7);
    c.width = c.height = 0;
    return url;
  } catch { return null; }
}

// Keep the PDF just opened in the library
async function rememberPiece(name, bytes) {
  const key = state.key, pages = state.count;
  if (!key) return;
  // drawn at once from this document: a file opened meanwhile replaces (and closes) state.pdf, and the picture was
  // then missing or, worse, the other file's page 1 (1.2.6.2)
  const pic = thumbnailOf(state.pdf);
  const old = await loadMeta(key);
  const meta = {
    key, name: old ? old.name : name.replace(/\.pdf$/i, ""), pages,
    added: old ? old.added : Date.now(), opened: Date.now(), thumb: (await pic) || (old && old.thumb), wide: THUMB,
  };
  return savePiece(key, name, bytes, meta).then(() => true, () => { toast("Couldn’t keep this PDF in the library (this device may be out of space).", 3500); return false; });
}

async function openFromLibrary(key) {
  const piece = await loadPiece(key);
  if (!piece) { toast("That piece isn’t on this device anymore.", 2500); return false; }
  const ok = await openPdf(piece.bytes.slice(), piece.name);
  if (ok) {
    const pdf = state.pdf;
    saveLastFile(piece.name, piece.bytes).catch(() => {});
    const meta = await loadMeta(key);
    if (meta) {
      if (state.pdf === pdf) fileName.textContent = meta.name;
      meta.opened = Date.now();
      if ((!meta.thumb || meta.wide !== THUMB) && state.pdf === pdf) { // missed when it was added (1.2.6.2), or a small one
        const pic = await thumbnailOf(pdf);
        if (pic) { meta.thumb = pic; meta.wide = THUMB; }
      }
      putMeta(meta).catch(() => {});
    }
    fixSample();
  }
  return ok;
}

// The small page that was tapped grows into the page on the stand. What is behind it fades to the stand meanwhile; once the
// real page is drawn, it takes over.
async function growing(thumb, pages, opening) {
  const img = thumb && thumb.querySelector("img");
  const from = thumb && thumb.getBoundingClientRect();
  if (!img || !img.naturalWidth || !from.width || calm() || view.crop || zoom.z > 1.01) return; // (cut margins: the small page has another shape. No width: before iPadOS 18 the library is gone by now)
  // where the new piece's first page will stand (as render() and fitStage() put it)
  const two = isTwoUp(pages), s = stand.getBoundingClientRect(), W = stage.clientWidth, H = stage.clientHeight, q = Math.min((two ? (W - 2) / 2 : W) / img.naturalWidth, H / img.naturalHeight);
  const { k, dx, dy } = fitOf(img.naturalWidth * q * (two ? 2 : 1) + (two ? 2 : 0), img.naturalHeight * q), w = img.naturalWidth * q * k, h = img.naturalHeight * q * k;
  const to = new DOMRect(s.left + stage.offsetLeft + W / 2 + dx - (two ? w + k : w / 2), s.top + stage.offsetTop + H / 2 + dy - h / 2, w, h);
  const back = document.createElement("div"); back.className = "backdrop"; document.body.append(back);
  document.body.classList.add("growing"); thumb.classList.add("away");
  const { el, there } = fly(img.cloneNode(), from, to, "a");
  el.classList.toggle("dark", !!view.darkPages);
  await Promise.allSettled([there, Promise.race([opening, new Promise((go) => setTimeout(go, 1500))])]); // (a big file that takes longer says so on the stand)
  document.body.classList.remove("growing"); thumb.classList.remove("away");
  for (const e of [el, back]) e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).finished.finally(() => e.remove());
}
// … and the page goes back to its place in the library, turning into the small page that stands there (the piece's first) on the way
async function goingHome(canvas, from, key) {
  const thumb = [...document.querySelectorAll("#library .lib-piece")].find((e) => e.dataset.glide === key)?.querySelector(".lib-thumb"), b = thumb && thumb.getBoundingClientRect();
  if (!b || b.top < 0 || b.bottom > innerHeight) return;
  const c = document.createElement("canvas"); c.width = Math.round(from.width); c.height = Math.round(from.height); c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
  for (const e of [thumb, sheet]) e.classList.add("away");
  const { el, there } = fly(c, from, b, "b"), img = thumb.querySelector("img");
  if (img) { const first = img.cloneNode(); el.append(first); first.animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .8 }, { opacity: 1 }], { duration: 400, fill: "both" }); }
  el.classList.toggle("dark", !!view.darkPages);
  await there; el.remove(); for (const e of [thumb, sheet]) e.classList.remove("away");
}

async function playSetlist(list, index) {
  setlist = { list, index, key: list.items[index] };
  const before = openToken;
  const ok = await openFromLibrary(list.items[index]);
  if (!ok && openToken <= before + 1) setlist = null; // it didn't open (not just overtaken by the pedal's next piece)
  showSetlistChip();
}

// The pedal at the end (or start) of a piece in a setlist goes on to the next (or previous) piece. If Follow was on,
// it carries on with the next piece. Returns false when not playing a setlist.
function setlistStep(dir) {
  if (setlist) stepSetlist(dir);
  return !!setlist;
}
async function stepSetlist(dir) {
  await freshSetlist();
  if (!setlist) return;
  const i = dir > 0 ? Math.floor(setlist.index) + 1 : Math.ceil(setlist.index) - 1; // (it can be between two pieces)
  if (i < 0) { toast("First piece of the setlist"); return; }
  if (i >= setlist.list.items.length) { toast("End of the setlist"); return; }
  const wasFollowing = mode === "follow" && !paused;
  setlist.index = i;
  setlist.key = setlist.list.items[i];
  const ok = await openFromLibrary(setlist.key);
  showSetlistChip();
  if (!ok || !setlist) return;
  if (dir < 0) show(state.count, { end: wide });
  toast(`${setlist.index + 1} of ${setlist.list.items.length}: ${fileName.textContent}`, 2000);
  if (wasFollowing && state.lesson) startFollow();
}
// the setlist as it is kept now: pieces added, taken out or moved while it is played, or saved anew by Edit pages
async function freshSetlist() {
  if (!setlist) return;
  const list = (await loadSetlists()).find((s) => s.id === setlist?.list.id);
  if (!list) return;
  if (!list.items.length) { setlist = null; showSetlistChip(); return; }
  // where the piece is now (in the setlist twice: its second time stays its second). Taken out: between the last piece
  // before it that is still there and the next
  let i = Math.floor(setlist.index), between = setlist.index - i;
  const places = (items, key) => items.flatMap((k, j) => (k === key ? [j] : []));
  const now = (key) => places(list.items, key)[places(setlist.list.items.slice(0, i), key).length] ?? list.items.lastIndexOf(key);
  let at = now(setlist.key);
  while (at < 0 && --i >= 0) at = now(setlist.list.items[i]);
  if (list.items[at] !== setlist.key) between = 0.5;
  Object.assign(setlist, { list, index: at + between, key: list.items[at] });
}

function showSetlistChip() {
  const chip = $("setlistChip");
  chip.hidden = !setlist;
  document.body.classList.toggle("in-setlist", !!setlist);
  if (setlist) {
    // the setlist's name gives way (ellipsis) before the count, so "2/5" always shows
    const chipName = document.createElement("span"), chipCount = document.createElement("span");
    chipName.className = "chip-name"; chipName.textContent = setlist.list.name;
    const place = Math.floor(setlist.index) + 1, at = Math.max(1, place);
    chipCount.className = "chip-count"; chipCount.textContent = ` · ${at}/${setlist.list.items.length}`;
    $("setlistText").replaceChildren(chipName, chipCount);
    $("setlistChip").title = `${setlist.list.name} · ${at} of ${setlist.list.items.length}`;
    const next = setlist.list.items[place];
    chip.title = next ? `Next: ${library.name(next)}` : "Last piece";
  }
  updateCounter();
}
$("setlistEnd").addEventListener("click", () => { setlist = null; showSetlistChip(); toast("Setlist ended", 1200); backToMusic(); });

/* ---------- Pencil markings: the Mark toolbar ---------- */
marks.attach(sheet);
const markBar = $("markBar"), markBtn = $("markBtn");
function setMarkMode(on) {
  const was = marks.markMode;
  marks.markMode = on;
  // Done while following: go on from the page showing (the page stayed put while marking)
  if (was && !on && mode === "follow" && follower) {
    pianistTurned(state.page);
    if (tape) tape.event(lastFrameTime, "markdone", { page: state.page, held: heldTurns });
    heldTurns = 0;
    flashMode(`Following from page ${state.page}`);
  }
  markBar.hidden = !on;
  markBar.classList.remove("dodge");
  if (!on) marks.deselect();
  document.body.classList.toggle("marking", on);
  markBtn.setAttribute("aria-pressed", String(on));
  fitStage(true);
  if (on && micLost) updateModebar();
  if (was && !on) { setQuiet(false); if (mode === "follow") stepAside(2500); }
  if (on) { closePanels(); toast(mode === "follow" ? "Marking: the page stays put while you write. Tap Done to go on following from this page." : "Write with the Pencil or a finger. Tap Done when finished.", 3000); }
  else if (!$("noteInput").hidden) closeNoteInput();
}
markBtn.addEventListener("click", () => { setMarkMode(!marks.markMode); backToMusic(); });
// The Mark toolbar can sit at the top, bottom, left or right of the music: drag its handle there (it snaps to the nearest
// side and stays there next time), or tap the handle to move it to the next side. While the pen or a finger writes near
// it, it slides off to its side and lets the writing through, and comes back a moment after.
const MARK_DOCKS = ["top", "bottom", "right", "left"];
function dockMarkBar(dock, save = true) {
  if (!MARK_DOCKS.includes(dock)) dock = "top";
  markBar.dataset.dock = dock;
  markBar.style.left = markBar.style.top = markBar.style.right = markBar.style.bottom = "";
  if (marks.markMode) fitStage(true);
  if (save) try { localStorage.setItem("pt-markbar", dock); } catch {}
}
try { dockMarkBar(localStorage.getItem("pt-markbar") || "top", false); } catch { dockMarkBar("top", false); }
{
  const grip = $("markGrip");
  let drag = null;
  grip.addEventListener("pointerdown", (e) => {
    const r = markBar.getBoundingClientRect();
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
    drag.moved = true;
    const o = stand.getBoundingClientRect();
    markBar.classList.add("dragging");
    Object.assign(markBar.style, { left: `${e.clientX - drag.dx - o.left}px`, top: `${e.clientY - drag.dy - o.top}px`, right: "auto", bottom: "auto" });
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    if (!moved) return; // a tap: the click below moves it to the next side
    // the side of the music nearest to where it was let go
    const o = stand.getBoundingClientRect(), x = (e.clientX - o.left) / o.width, y = (e.clientY - o.top) / o.height;
    const near = [["top", y], ["bottom", 1 - y], ["left", x], ["right", 1 - x]].sort((a, b) => a[1] - b[1])[0][0];
    reshape(markBar, () => { markBar.classList.remove("dragging"); dockMarkBar(near); });
    grip.dataset.dragged = "1"; // not a tap
  };
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
  grip.addEventListener("click", () => {
    if (grip.dataset.dragged) { delete grip.dataset.dragged; return; }
    const next = MARK_DOCKS[(MARK_DOCKS.indexOf(markBar.dataset.dock) + 1) % MARK_DOCKS.length];
    reshape(markBar, () => dockMarkBar(next));
    toast(`Toolbar at the ${next}`, 1000);
  });
  // out of the way while writing near it: a press that began on the music (not on the toolbar) coming within 40 px of it
  let writing = null, back = 0;
  const nearBar = (x, y) => {
    const r = markBar.getBoundingClientRect(), m = 40;
    return x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m;
  };
  const dodge = (on) => {
    clearTimeout(back);
    if (on) markBar.classList.add("dodge");
    else back = setTimeout(() => markBar.classList.remove("dodge"), 900);
  };
  window.addEventListener("pointerdown", (e) => {
    if (!marks.markMode || markBar.hidden || markBar.contains(e.target) || !stand.contains(e.target) || isControl(e)) return;
    writing = e.pointerId;
    if (nearBar(e.clientX, e.clientY) || markBar.classList.contains("dodge")) dodge(true);
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (writing !== e.pointerId || !marks.markMode) return;
    if (nearBar(e.clientX, e.clientY)) dodge(true);
  }, true);
  const lift = (e) => { if (writing === e.pointerId) { writing = null; if (markBar.classList.contains("dodge")) dodge(false); } };
  window.addEventListener("pointerup", lift, true);
  window.addEventListener("pointercancel", lift, true);
}
// The Mark toolbar: a row of tools, and below it the chosen tool's options (colors, fingers, stamps) with a size slider
const pen = { color: INKS.black, size: 1 };
try { Object.assign(pen, JSON.parse(localStorage.getItem("pt-pen") || "{}")); } catch {}
const savePen = () => { try { localStorage.setItem("pt-pen", JSON.stringify({ color: pen.color, size: pen.size, hl: marks.hlColor, tool: marks.tool.kind, stamp: marks.stamp })); } catch {} };
function pickTool(kind) {
  marks.tool = { kind, color: pen.color };
  if (kind !== "move") marks.deselect();
  for (const b of markBar.querySelectorAll("[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === kind));
  $("inkRow").hidden = !["pen", "text", "stamp", "finger"].includes(kind);
  $("hlRow").hidden = kind !== "highlight";
  $("digitRow").hidden = kind !== "finger";
  $("stampRow").hidden = kind !== "stamp";
  $("sizeWrap").hidden = kind === "erase" || kind === "move";
  $("markHint").hidden = kind !== "erase" && kind !== "move";
  $("markHint").textContent = kind === "move"
    ? "Touch a marking to pick it: drag it, turn it by its round knob, resize it by its square one or with two fingers, and change its color below. Pinch elsewhere to zoom."
    : "Touch a marking to remove it.";
  drawPenChoice();
  savePen();
}
function drawPenChoice() {
  for (const b of $("inkRow").querySelectorAll("[data-color]")) b.setAttribute("aria-pressed", String(b.dataset.color === pen.color));
  const custom = !Object.values(INKS).includes(pen.color);
  $("inkCustom").style.background = custom ? pen.color : "";
  $("inkRow").querySelector(".wheel").dataset.on = String(custom);
  for (const b of $("hlRow").querySelectorAll("[data-hl]")) b.setAttribute("aria-pressed", String(b.dataset.hl === marks.hlColor));
  const hlCustom = ![...$("hlRow").querySelectorAll("[data-hl]")].some((b) => b.dataset.hl === marks.hlColor);
  $("hlCustom").style.background = hlCustom ? marks.hlColor : "";
  $("hlRow").querySelector(".wheel").dataset.on = String(hlCustom);
  // the size dot shows the line as it will be drawn
  const dot = $("sizeDot"), hl = marks.tool.kind === "highlight";
  const px = hl ? Math.max(6, 16 * pen.size) : marks.tool.kind === "pen" ? Math.max(2, 4 * pen.size) : Math.max(8, 12 * Math.sqrt(pen.size));
  dot.style.width = dot.style.height = `${Math.min(30, px)}px`;
  dot.style.background = hl ? marks.hlColor : pen.color;
  $("sizeSlider").value = String(pen.size);
  for (const b of $("stampRow").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.stamp === marks.stamp));
}
function setInk(color) {
  pen.color = color;
  marks.tool = { ...marks.tool, color };
  drawPenChoice();
  savePen();
}
for (const b of markBar.querySelectorAll("[data-tool]")) b.addEventListener("click", () => reshape(markBar, () => pickTool(b.dataset.tool)));
for (const b of $("inkRow").querySelectorAll("[data-color]")) b.addEventListener("click", () => setInk(b.dataset.color));
$("inkPicker").addEventListener("input", (e) => setInk(e.target.value));
for (const b of $("hlRow").querySelectorAll("[data-hl]")) b.addEventListener("click", () => { marks.hlColor = b.dataset.hl; drawPenChoice(); savePen(); });
$("hlPicker").addEventListener("input", (e) => { marks.hlColor = e.target.value; drawPenChoice(); savePen(); });
$("sizeSlider").addEventListener("input", (e) => { pen.size = Number(e.target.value); marks.size = pen.size; drawPenChoice(); savePen(); });
for (const b of $("digitRow").querySelectorAll("button")) b.addEventListener("click", () => {
  marks.digit = b.textContent;
  for (const x of $("digitRow").querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
});
// the stamps, each drawn as it will look on the music
for (const [k, label] of STAMPS) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "stamp-btn";
  b.dataset.stamp = k;
  b.setAttribute("aria-label", label);
  b.title = label;
  const c = document.createElement("canvas");
  c.width = 92; c.height = 48;
  b.append(c);
  b.addEventListener("click", () => { marks.stamp = k; drawPenChoice(); savePen(); });
  $("stampRow").append(b);
}
function drawStampButtons() {
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#1d1b18";
  for (const b of $("stampRow").querySelectorAll("button")) {
    const c = b.querySelector("canvas"), ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    drawStamp(ctx, b.dataset.stamp, c.width / 2, c.height / 2, b.dataset.stamp.length > 4 ? 13 : 16, ink);
  }
}
drawStampButtons();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", drawStampButtons);
$("markUndo").addEventListener("click", () => { if (!marks.undo()) toast("Nothing to undo", 1000); });
// text notes: type the words where the page was tapped
let notePlace = null;
// note: a text note already there, to change its words (tapped with Text or Move)
marks.onText = (page, x, y, cx, cy, note = null) => {
  notePlace = { page, x, y, note };
  const box = $("noteInput"), r = stand.getBoundingClientRect();
  box.hidden = false;
  box.style.left = `${Math.max(8, Math.min(r.width - 268, cx - r.left))}px`;
  box.style.top = `${Math.max(8, Math.min(r.height - 120, cy - r.top))}px`;
  $("noteText").value = note ? note.s : "";
  $("noteOk").textContent = note ? "Save" : "Add";
  $("noteDelete").hidden = !note;
  $("noteText").setAttribute("aria-label", note ? "Change the words of the note" : "Text of the note");
  if (note) marks.drawWith(page, null, note);
  $("noteText").focus();
  if (note) $("noteText").select();
};
function closeNoteInput() {
  const n = notePlace;
  $("noteInput").hidden = true;
  notePlace = null;
  if (n && n.note) marks.draw(n.page);
  backToMusic();
}
$("noteOk").addEventListener("click", () => {
  const n = notePlace;
  if (n && n.note) marks.editNote(n.page, n.note, $("noteText").value);
  else if (n) marks.addNote(n.page, n.x, n.y, $("noteText").value);
  closeNoteInput();
});
$("noteDelete").addEventListener("click", () => { const n = notePlace; if (n && n.note) marks.editNote(n.page, n.note, ""); closeNoteInput(); });
$("noteCancel").addEventListener("click", closeNoteInput);
$("noteText").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("noteOk").click(); } e.stopPropagation(); });
for (const ev of ["pointerdown", "pointerup", "click"]) $("noteInput").addEventListener(ev, (e) => e.stopPropagation());
// The panel beside a picked marking (Select): its color, size, quarter turns, Straighten, words, Delete
const markEdit = $("markEdit");
let meFor = null; // the marking the panel was filled for
function placeMarkEdit() {
  const sel = marks.selected;
  const rect = sel && marks.markMode && marks.tool.kind === "move" && !marks.active && !marks.resizing ? marks.selectionRect() : null;
  if (!rect) { markEdit.hidden = true; meFor = null; return; }
  if (meFor !== sel.s) fillMarkEdit(sel.s);
  markEdit.hidden = false;
  showMarkEditValues(sel.s);
  const r = stand.getBoundingClientRect(), w = markEdit.offsetWidth, h = markEdit.offsetHeight;
  const cx = (rect.left + rect.right) / 2 - r.left;
  let top = rect.bottom - r.top + 12; // below the marking, or above it if it doesn't fit below
  if (top + h > r.height - 8) top = rect.top - r.top - h - 12;
  markEdit.style.left = `${Math.max(8, Math.min(r.width - w - 8, cx - w / 2))}px`;
  markEdit.style.top = `${Math.max(8, Math.min(r.height - h - 8, top))}px`;
}
function fillMarkEdit(s) {
  meFor = s;
  const row = $("meColors"), hl = s.t === "hl";
  row.textContent = "";
  const choices = hl
    ? [["#ffd200", "Yellow"], ["#7ed957", "Green"], ["#ff7eb6", "Pink"], ["#6ec6ff", "Light blue"]]
    : [[INKS.black, "Black"], [INKS.red, "Red"], [INKS.blue, "Blue"]];
  for (const [c, name] of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.dataset.c = c;
    b.setAttribute("aria-label", name);
    const dot = document.createElement("i");
    dot.style.background = c;
    b.append(dot);
    b.addEventListener("click", () => marks.recolor(c));
    row.append(b);
  }
  const wheel = document.createElement("label");
  wheel.className = "swatch wheel";
  const input = document.createElement("input");
  input.type = "color";
  input.setAttribute("aria-label", "Any color for the marking");
  wheel.append(input, document.createElement("i"));
  let from = null;
  input.addEventListener("input", () => { // shown live while choosing; one Undo step when chosen
    const sel = marks.selected;
    if (!sel) return;
    if (from === null) from = sel.s.c;
    sel.s.c = input.value;
    marks.draw(sel.page);
    showMarkEditValues(sel.s);
  });
  input.addEventListener("change", () => {
    const sel = marks.selected;
    if (!sel) return;
    if (from !== null) sel.s.c = from;
    from = null;
    marks.recolor(input.value);
  });
  row.append(wheel);
  $("meWords").hidden = s.t !== "note";
}
function showMarkEditValues(s) {
  const swatches = [...$("meColors").querySelectorAll("[data-c]")];
  const custom = !swatches.some((b) => b.dataset.c === s.c);
  for (const b of swatches) b.setAttribute("aria-pressed", String(b.dataset.c === s.c));
  const wheel = $("meColors").querySelector(".wheel");
  if (wheel) {
    wheel.dataset.on = String(custom);
    wheel.querySelector("i").style.background = custom ? s.c : "";
    if (/^#[0-9a-f]{6}$/i.test(s.c || "")) wheel.querySelector("input").value = s.c;
  }
  markEdit.querySelector(".size-dot").style.background = s.c || "";
  $("meSize").value = String(s.z || 1);
  const deg = Math.round((((s.r || 0) % 360) + 360) % 360);
  $("meAngle").textContent = `${deg}°`;
  $("meStraight").disabled = deg % 90 === 0;
}
marks.onSelect = () => placeMarkEdit();
$("meSize").addEventListener("input", (e) => { marks.sizeTo(Number(e.target.value)); markEdit.style.opacity = "0.6"; });
$("meSize").addEventListener("change", (e) => { marks.sizeTo(Number(e.target.value), true); markEdit.style.opacity = ""; placeMarkEdit(); });
$("meLeft").addEventListener("click", () => marks.turnBy(-90));
$("meRight").addEventListener("click", () => marks.turnBy(90));
$("meStraight").addEventListener("click", () => marks.straighten());
$("meDelete").addEventListener("click", () => marks.removeSelected());
$("meWords").addEventListener("click", () => {
  const sel = marks.selected, rect = marks.selectionRect();
  if (!sel || sel.s.t !== "note" || !rect) return;
  const note = sel.s, page = sel.page;
  marks.deselect();
  marks.onText(page, note.x, note.y, rect.left, rect.bottom + 8, note);
});
for (const ev of ["pointerdown", "pointerup", "click"]) markEdit.addEventListener(ev, (e) => e.stopPropagation());
window.addEventListener("resize", () => { if (marks.selected) placeMarkEdit(); });
marks.size = pen.size;
try { const saved = JSON.parse(localStorage.getItem("pt-pen") || "{}"); if (saved.hl) marks.hlColor = saved.hl; if (saved.stamp) marks.stamp = saved.stamp; } catch {}
$("markClear").addEventListener("click", () => {
  const pages = shown.map((x) => x.page);
  let any = false;
  for (const pg of pages) any = marks.clearPage(pg) || any;
  toast(any ? "Cleared (Undo brings it back)" : "No markings here", 1500);
});
$("markDone").addEventListener("click", () => { setMarkMode(false); backToMusic(); });
try { pickTool(JSON.parse(localStorage.getItem("pt-pen") || "{}").tool || "pen"); } catch { pickTool("pen"); }

/* ---------- The Practice menu ---------- */
const practiceMenu = $("practiceMenu");
$("practiceBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  const open = practiceMenu.hidden;
  closePanels();
  practiceMenu.hidden = !open;
  $("practiceBtn").setAttribute("aria-expanded", String(open));
  updateButtons();
});
document.addEventListener("pointerdown", (e) => {
  if (!practiceMenu.hidden && !practiceMenu.contains(e.target) && !$("practiceBtn").contains(e.target)) { practiceMenu.hidden = true; $("practiceBtn").setAttribute("aria-expanded", "false"); }
});
// the menu's buttons do their thing and close it
for (const id of ["loopBtn", "troubleBtn", "hearBtn", "openMetro", "historyBtn"]) {
  $(id).addEventListener("click", () => { practiceMenu.hidden = true; $("practiceBtn").setAttribute("aria-expanded", "false"); });
}

/* ---------- View: two pages, half-page turns, and the performance lock ---------- */
const viewMenu = $("viewMenu");
$("viewBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  const open = viewMenu.hidden;
  closePanels();
  viewMenu.hidden = !open;
  $("viewBtn").setAttribute("aria-expanded", String(!viewMenu.hidden));
  $("twoUpToggle").checked = view.twoUp;
  $("halfToggle").checked = view.halfTurns;
});
document.addEventListener("pointerdown", (e) => {
  if (!viewMenu.hidden && !viewMenu.contains(e.target) && !$("viewBtn").contains(e.target)) { viewMenu.hidden = true; $("viewBtn").setAttribute("aria-expanded", "false"); }
});
$("twoUpToggle").addEventListener("change", (e) => {
  view.twoUp = e.target.checked;
  saveView();
  state.layout = layoutKey();
  if (view.twoUp && !isTwoUp()) toast("Two pages show when the screen is sideways", 2200);
  show(state.page);
});
$("halfToggle").addEventListener("change", (e) => {
  view.halfTurns = e.target.checked;
  saveView();
  if (!view.halfTurns && view.half) show(state.page);
  if (view.halfTurns && isTwoUp()) toast("Half-page turns work when one page shows", 2200);
});

function setLocked(on) {
  locked = on;
  document.body.classList.toggle("locked", on);
  $("unlockBtn").hidden = !on;
  if (!on) setQuiet(false);
  if (on) {
    viewMenu.hidden = true;
    setCard(false);
    library.close();
    setMarkMode(false);
    if (!reportPanel.hidden) setReport(false);
    toast("Locked: only the pedal turns pages. Hold the lock button to unlock.", 2600);
  } else toast("Unlocked", 1000);
  if (micLost) updateModebar();
  fitStage(true);
  pager?.update();
  backToMusic();
}
$("lockBtn").addEventListener("click", () => setLocked(true));
{
  // unlocking takes a press of about a second, so a stray touch can't do it
  const btn = $("unlockBtn");
  let timer = 0;
  const cancel = () => { clearTimeout(timer); btn.classList.remove("holding"); };
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    btn.classList.add("holding");
    timer = setTimeout(() => { cancel(); setLocked(false); }, 900);
  });
  btn.addEventListener("pointerup", cancel);
  btn.addEventListener("pointercancel", cancel);
  btn.addEventListener("pointerleave", cancel);
}

/* ---------- Settings and Help ---------- */
function openPanel(id) {
  closePanels(id);
  $(id).hidden = false;
  if (id === "settingsPanel") showSettings();
}
for (const b of document.querySelectorAll(".panel-close")) b.addEventListener("click", () => { b.closest(".panel").hidden = true; backToMusic(); });
$("openSettings").addEventListener("click", () => openPanel("settingsPanel"));
$("openHelp").addEventListener("click", () => openPanel("helpPanel"));
makeMovable($("settingsPanel"), $("settingsPanel").querySelector(".panel-head"), "pt-settings-place");
makeMovable($("helpPanel"), $("helpPanel").querySelector(".panel-head"), "pt-help-place");

const shiftText = (v) => (Math.abs(v) < 0.01 ? "Standard" : `${Math.abs(v)} s ${v > 0 ? "earlier" : "later"}`);
function showSettings() {
  $("turnShift").value = String(settings.turnShift);
  $("turnShiftText").textContent = shiftText(settings.turnShift);
  $("setTap").checked = settings.tapTurns;
  $("setHighlight").checked = settings.highlight;
  $("setLearn").checked = settings.learn;
  $("setNotes").checked = settings.notes;
  showNotesStatus();
  $("setAwake").checked = settings.awake;
  $("setReread").checked = settings.reread !== false;
  showRereadStatus();
  if (testerOn) showTestSettings();
  for (const b of $("themeChoice").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.theme === settings.theme));
}
$("setReread").addEventListener("change", (e) => {
  settings.reread = e.target.checked;
  saveSettings();
  if (settings.reread) rereadSoon(5000);
});
$("turnShift").addEventListener("input", (e) => {
  settings.turnShift = Number(e.target.value);
  $("turnShiftText").textContent = shiftText(settings.turnShift);
  saveSettings();
  if (mode === "follow") toast("Takes effect the next time you tap Follow", 1800);
});
$("setTap").addEventListener("change", (e) => { settings.tapTurns = e.target.checked; saveSettings(); });
$("setLearn").addEventListener("change", (e) => { settings.learn = e.target.checked; saveSettings(); });
$("setNotes").addEventListener("change", (e) => {
  settings.notes = e.target.checked;
  settings.notesSet = true;
  saveSettings();
  if (settings.notes) try { localStorage.removeItem(NOTES_SLOW); } catch {} // turned on again: measure this device again
  showNotesStatus();
  if (settings.notes) writtenNotes(state.key);
  if (mode === "follow") toast("Takes effect the next time you tap Follow", 1800);
});
$("setHighlight").addEventListener("change", (e) => { settings.highlight = e.target.checked; saveSettings(); if (!settings.highlight) marker.hidden = true; });
$("setAwake").addEventListener("change", (e) => {
  settings.awake = e.target.checked;
  saveSettings();
  keepAwake();
});
for (const b of $("themeChoice").querySelectorAll("button")) b.addEventListener("click", () => {
  settings.theme = b.dataset.theme;
  saveSettings();
  const change = () => { applyTheme(); showSettings(); };
  if (document.startViewTransition && !calm()) document.startViewTransition(change); // (light and dark blend, all at once)
  else change();
});

/* ---------- The welcome page (first launch, and from Settings or Help) ---------- */
function showTour() {
  closePanels();
  $("tour").hidden = false;
  $("tourNext").focus();
}
function endTour() {
  $("tour").hidden = true;
  try { localStorage.setItem("pt-welcomed", "1"); } catch {}
  backToMusic();
}
$("tourNext").addEventListener("click", endTour);
$("tourAgain").addEventListener("click", showTour);
$("helpTour").addEventListener("click", showTour);

/* ---------- What's new (1.1: brings back the What's new removed in 0.5.4.2, at the owner's request) ---------- */
// Shown once, by itself, the first time the app opens after an update; any time from Settings → About and Help. A
// brand-new pianist gets the welcome tour instead (everything is new to them; What's new is there when they want it).
const WHATS_NEW = "1.3";
function whatsNewSeen() { try { return localStorage.getItem("pt-whatsnew") === WHATS_NEW; } catch { return true; } }
function markWhatsNewSeen() { try { localStorage.setItem("pt-whatsnew", WHATS_NEW); } catch {} }
function showWhatsNew() {
  closePanels();
  $("tour").hidden = true;
  $("wnReread").checked = settings.reread !== false;
  try { $("wnReread").closest("label").hidden = ["1.2", WHATS_NEW].includes(localStorage.getItem("pt-whatsnew")); } catch {} // (the reader is 1.2's: only who hasn't been told yet)
  $("wnBody").scrollTop = 0;
  $("whatsNew").hidden = false;
  $("wnDone").focus();
}
function endWhatsNew() {
  $("whatsNew").hidden = true;
  markWhatsNewSeen();
  backToMusic();
  rereadSoon(5000); // pieces are read again only once the pianist has seen this page
}
$("wnReread").addEventListener("change", (e) => { settings.reread = e.target.checked; saveSettings(); });
$("wnDone").addEventListener("click", endWhatsNew);
$("wnAgain").addEventListener("click", showWhatsNew);
$("helpNew").addEventListener("click", showWhatsNew);
// first launch: the tour; after an update: What's new (automated tests skip both unless they ask)
try {
  const testing = !!navigator.webdriver;
  // someone who used an earlier version: the tour seen, the sample added, settings or a reading made (a pianist who
  // closed the app during the tour on their first day never marked it as seen)
  const used = ["pt-welcomed", "pt-sample-added", "pt-settings", "pt-device", "pt-reading"].some((k) => localStorage.getItem(k) !== null);
  if (!used) {
    markWhatsNewSeen();
    if (!testing) setTimeout(showTour, 400);
  } else if (!whatsNewSeen() && (!testing || localStorage.getItem("pt-test-whatsnew") === "1")) setTimeout(showWhatsNew, 400);
} catch {}
if (rereadAllowed()) rereadSoon(); // pieces read again with today's reader (see "Pieces read again" below)

/* ---------- Go to a page, a bar or a bookmark (tap the page number) ---------- */
const gotoMenu = $("gotoMenu");
let bookmarks = [];
const bookmarksKey = () => `${state.key}|bookmarks`;
async function openGoto() {
  if (!state.pdf) return;
  closePanels();
  $("gotoPage").placeholder = `1–${state.count}`;
  $("gotoPage").value = "";
  $("gotoBar").value = "";
  const sec = scoreSectionOf();
  const bars = !!(sec && sec.layout);
  $("gotoBarForm").hidden = !bars;
  $("gotoBarNote").hidden = bars;
  if (bars) { const info = barInfoOf(sec); $("gotoBar").placeholder = `${info[0] ? info[0].number : 1}–${info.length ? info[info.length - 1].number : ""}`; }
  gotoMenu.hidden = false;
  $("gotoPage").focus({ preventScroll: true });
  bookmarks = ((await loadLesson(bookmarksKey())) || {}).list || [];
  drawBookmarks();
}
function closeGoto() { gotoMenu.hidden = true; }
pageNum.addEventListener("click", (e) => { e.stopPropagation(); gotoMenu.hidden ? openGoto() : closeGoto(); });
pageNum.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); openGoto(); } });
document.addEventListener("pointerdown", (e) => { if (!gotoMenu.hidden && !gotoMenu.contains(e.target) && e.target !== pageNum) closeGoto(); });
// going somewhere by hand is like turning there: the follower takes it as a hint
function goToPage(n) {
  n = Math.max(1, Math.min(state.count, n));
  show(n);
  if (mode === "follow" && follower) pianistTurned(n);
}

/* ---------- The page scrubber along the bottom ---------- */
// a small picture of page n (the whole page, about 150 x 194 points)
function pageThumb(n) {
  const key = `${state.key}|${n}`;
  if (thumbs.has(key)) return thumbs.get(key);
  const pdf = state.pdf;
  const job = (async () => {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const fit = Math.min(150 / base.width, 194 / base.height), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: fit * dpr });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    c.style.width = `${Math.round(base.width * fit)}px`;
    c.style.height = `${Math.round(base.height * fit)}px`;
    const ctx = c.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  })();
  job.catch(() => thumbs.delete(key));
  thumbs.set(key, job);
  if (thumbs.size > 60) thumbs.delete(thumbs.keys().next().value); // the oldest picture goes
  return job;
}
// the bars on page n (with sheet music) and its bookmarks
function pageInfo(n) {
  const out = { bars: "", marks: bookmarks.filter((b) => b.page === n).map((b) => b.name) };
  const sec = scoreSectionOf();
  if (sec && sec.layout) {
    let lo = -1, hi = -1;
    sec.layout.forEach((b, m) => { if (b && b.page === n) { if (lo < 0) lo = m; hi = m; } });
    if (lo >= 0) { const a = barName(sec, lo), z = barName(sec, hi); out.bars = a === z ? `Bar ${a}` : `Bars ${a}–${z}`; }
  }
  return out;
}
pager = new Pager($("pager"), {
  count: () => (state.pdf ? state.count : 0),
  page: () => state.page,
  span: () => (isTwoUp() ? 2 : 1),
  visible: () => !!state.pdf && !locked && (mode === "idle" || mode === "follow") && (zoom.z <= 1.01 || wide),
  go: (n) => { goToPage(n); backToMusic(); },
  thumb: pageThumb,
  info: pageInfo,
  marks: () => bookmarks,
});
$("pager").classList.toggle("dark-pages", !!view.darkPages);
pager.update();

$("gotoPageForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const n = parseInt($("gotoPage").value, 10);
  if (!n) return;
  closeGoto();
  goToPage(n);
  backToMusic();
});
$("gotoBarForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const want = $("gotoBar").value.trim();
  const sec = scoreSectionOf();
  if (!want || !sec) return;
  const info = barInfoOf(sec);
  let m = info.findIndex((b) => String(b.number) === want);
  if (m < 0) m = info.findIndex((b) => parseInt(b.number, 10) >= parseInt(want, 10));
  const box = m >= 0 && sec.layout[m];
  if (!box) { toast(`Bar ${want} isn’t in the sheet music`, 1800); return; }
  closeGoto();
  goToPage(box.page);
  flashBar(m);
  backToMusic();
});
function drawBookmarks() {
  const ul = $("bookmarkList");
  ul.textContent = "";
  if (!bookmarks.length) { const li = document.createElement("li"); li.className = "note"; li.textContent = "No bookmarks yet."; ul.append(li); return; }
  bookmarks.forEach((b, i) => {
    const li = document.createElement("li");
    const go = document.createElement("button");
    go.type = "button";
    go.className = "btn small bm-go";
    go.textContent = `${b.name} · p. ${b.page}`;
    go.addEventListener("click", () => { closeGoto(); goToPage(b.page); backToMusic(); });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn small icon flat";
    del.setAttribute("aria-label", `Remove the bookmark ${b.name}`);
    del.textContent = "✕";
    del.addEventListener("click", async () => { bookmarks.splice(i, 1); await saveLesson(bookmarksKey(), { list: bookmarks }); drawBookmarks(); pager?.update(); });
    li.append(go, del);
    ul.append(li);
  });
}
$("addBookmark").addEventListener("click", async () => {
  const name = window.prompt("Name this bookmark (for example Coda, or Second movement):", `Page ${state.page}`);
  if (name === null) return;
  bookmarks.push({ page: state.page, name: name.trim() || `Page ${state.page}` });
  bookmarks.sort((a, b) => a.page - b.page);
  await saveLesson(bookmarksKey(), { list: bookmarks }).catch(() => {});
  drawBookmarks();
  pager?.update();
});

/* ---------- View: trimmed margins and dark pages ---------- */
$("cropToggle").addEventListener("change", (e) => {
  view.crop = e.target.checked;
  saveView();
  state.layout = layoutKey();
  splits.clear();
  show(state.page, { half: view.half });
});
$("keepToggle").addEventListener("change", (e) => { view.keep = e.target.checked; saveView(); });
$("darkPagesToggle").addEventListener("change", (e) => {
  view.darkPages = e.target.checked;
  saveView();
  sheet.classList.toggle("dark-pages", view.darkPages);
  $("pager").classList.toggle("dark-pages", view.darkPages);
});
$("viewBtn").addEventListener("click", () => {
  $("cropToggle").checked = !!view.crop;
  $("darkPagesToggle").checked = !!view.darkPages;
  $("keepToggle").checked = !!view.keep;
});

/* ---------- Metronome and the tempo ladder ---------- */
const metroBar = $("metroBar");
const metro = new Metronome({
  listening: () => mode === "follow" || mode === "teach",
  onBeat: (beat, accent, strength) => {
    const dots = $("beatRow").children, d = dots[beat];
    if (!d) return;
    d.classList.add("on");
    setTimeout(() => d.classList.remove("on"), 120);
  },
});
try { const m = JSON.parse(localStorage.getItem("pt-metro") || "{}"); for (const k of ["bpm", "beats", "unit", "subdiv"]) if (m[k]) metro[k] = m[k]; } catch {}
const saveMetro = () => { try { localStorage.setItem("pt-metro", JSON.stringify({ bpm: metro.bpm, beats: metro.beats, unit: metro.unit, subdiv: metro.subdiv })); } catch {} };
for (let n = 1; n <= 12; n++) { const o = document.createElement("option"); o.value = String(n); o.textContent = String(n); $("metroBeats").append(o); }
// the beats of a bar as dots: the first is the downbeat; in 6/8, 9/8 and 12/8 each group of three starts with a bigger one
function drawBeats() {
  const row = $("beatRow");
  row.textContent = "";
  for (let b = 0; b < metro.beats; b++) {
    const d = document.createElement("i");
    d.dataset.level = String(metro.level(b));
    row.append(d);
  }
}
const ladder = new TempoLadder();
const ladderOn = () => !metroBar.hidden && $("ladderOn").checked && !!loop;
const UNIT_SIGN = { 2: "𝅗𝅥 =", 4: "♩ =", 8: "♪ =" };
function drawMetro() {
  if (document.activeElement !== $("metroTempo")) $("metroTempo").value = String(metro.bpm);
  $("metroSlider").value = String(metro.bpm);
  $("metroName").textContent = tempoName(metro.unit === 8 ? metro.bpm / 2 : metro.unit === 2 ? metro.bpm * 2 : metro.bpm);
  $("metroUnit").textContent = UNIT_SIGN[metro.unit] || "♩ =";
  say($("metroStart"), metro.running ? "Stop" : "Start");
  $("metroStart").setAttribute("aria-pressed", String(metro.running));
  $("metroBeats").value = String(metro.beats);
  $("metroUnitSel").value = String(metro.unit);
  for (const b of $("subdivChoice").querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.sub) === metro.subdiv));
  if ($("beatRow").children.length !== metro.beats) drawBeats();
  $("ladderWrap").hidden = !loop;
  $("ladderOpts").hidden = !($("ladderOn").checked && loop);
}
$("openMetro").addEventListener("click", () => { closePanels(); metroBar.hidden = false; drawBeats(); drawMetro(); });
const setBpm = (v) => { metro.setTempo(v); if (ladderOn()) ladder.tempo = metro.bpm; drawMetro(); saveMetro(); };
$("metroSlower").addEventListener("click", () => setBpm(metro.bpm - 1));
$("metroFaster").addEventListener("click", () => setBpm(metro.bpm + 1));
$("metroSlider").addEventListener("input", (e) => setBpm(Number(e.target.value)));
// type the tempo: applied when done (Return, or leaving the box)
$("metroTempo").addEventListener("focus", (e) => e.target.select());
$("metroTempo").addEventListener("change", (e) => { const v = parseInt(e.target.value, 10); if (v > 0) setBpm(v); else drawMetro(); });
$("metroTempo").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") e.target.blur(); });
$("metroTap").addEventListener("click", () => { const v = metro.tap(); if (v) setBpm(v); else toast("Keep tapping the beat", 1000); });
$("metroStart").addEventListener("click", () => { metro.running ? metro.stop() : metro.start(); drawMetro(); backToMusic(); });
$("metroBeats").addEventListener("change", (e) => { metro.beats = Number(e.target.value); drawBeats(); drawMetro(); saveMetro(); });
$("metroUnitSel").addEventListener("change", (e) => { metro.unit = Number(e.target.value); drawBeats(); drawMetro(); saveMetro(); });
for (const b of $("subdivChoice").querySelectorAll("button")) b.addEventListener("click", () => { metro.subdiv = Number(b.dataset.sub); drawMetro(); saveMetro(); });
$("metroSound").addEventListener("change", (e) => {
  metro.sound = e.target.checked;
  if (metro.sound && mode === "follow") toast("While the app listens, the click is higher, so it isn’t taken for a note", 2600);
});
$("ladderOn").addEventListener("change", (e) => {
  if (e.target.checked) {
    ladder.start = metro.bpm;
    ladder.step = Math.max(1, parseInt($("ladderStep").value, 10) || 4);
    ladder.goal = Math.max(ladder.start, parseInt($("ladderGoal").value, 10) || 120);
    ladder.reset(metro.bpm);
    ladder.seen = practice ? practice.report({ refine: false }).loopReps.length : 0;
    toast(`Tempo ladder: play the loop at ${metro.bpm}; each clean time goes up by ${ladder.step}`, 3200);
  }
  drawMetro();
});
$("ladderStep").addEventListener("change", (e) => { ladder.step = Math.max(1, parseInt(e.target.value, 10) || 4); });
$("ladderGoal").addEventListener("change", (e) => { ladder.goal = Math.max(20, parseInt(e.target.value, 10) || 120); });
for (const id of ["ladderStep", "ladderGoal"]) $(id).addEventListener("keydown", (e) => e.stopPropagation());
$("metroClose").addEventListener("click", () => { metro.stop(); metroBar.hidden = true; backToMusic(); });
makeMovable(metroBar, metroBar.querySelector(".metro-top"), "pt-metro-place");
// after each repetition of the loop (called from loopFrame with the live report)
function ladderCheck(r) {
  if (!ladderOn()) return;
  const hesitated = (rep) => r.bars.some((b) => b.t0 !== null && b.t0 >= rep.t0 - 0.05 && b.t0 < rep.t1 && b.hesitation);
  const perBeat = metro.unit / 4; // quarter notes a minute -> the metronome's beats a minute
  const res = ladder.update(r.loopReps.map((x) => ({ ...x, tempo: x.tempo * perBeat })), hesitated);
  if (res === "up") { metro.setTempo(ladder.tempo); drawMetro(); toast(`Clean! Next time: ${ladder.tempo}`, 2000); if (trouble) trouble.clean++; }
  else if (res === "goal") { metro.setTempo(ladder.tempo); drawMetro(); toast(trouble && trouble.next ? `Goal reached: ${ladder.tempo}. On to the next trouble spot?` : `Goal reached: ${ladder.tempo}. Well done!`, 3200); if (trouble) troubleDone(); }
  else if (res === "again") toast(`Once more at ${ladder.tempo}`, 1600);
}

/* ---------- Hear the music: the sheet music played, from the page on screen, with the bar highlight ---------- */
let hear = null; // { ctx, src, startAt, starts, k0, order, sec, speed, raf, paused }
const HEAR_MAX = 240; // seconds of music made at a time
async function startHear(fromPlayed = null) {
  const sec = scoreSectionOf();
  if (!sec || !sec.scoreFile || (mode !== "idle" && mode !== "hear")) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = hear ? hear.ctx : new Ctx(); // made inside the tap, so the iPad lets it sound
  ctx.resume().catch(() => {});
  stopHear(true);
  mode = "hear";
  updateButtons();
  setStatus("Getting the music ready…");
  await breathe();
  try {
    const order = Array.from(sec.order);
    const score = keepHand(scoreOf(sec), hands);
    // at the pianist's tempo when it was learned from their playing (1.2.3), like the sheet music followed
    const { starts, notes } = timeline(score, order, 90, sec.tempoScale > 0 ? sec.tempoScale : 1);
    let k0 = fromPlayed;
    if (k0 === null) {
      // the first bar on the page showing (the first time it comes, in playing order)
      const page = shown.length ? shown[0].page : state.page;
      k0 = order.findIndex((m) => sec.layout[m] && sec.layout[m].page === page);
      if (k0 < 0) k0 = 0;
    }
    const speed = Number($("hearSpeed").value) || 1, t0 = starts[k0];
    const part = notes.filter((n) => n.played >= k0 && n.t0 - t0 < HEAR_MAX * speed).map((n) => ({ midi: n.midi, t0: (n.t0 - t0) / speed + 0.15, t1: (n.t1 - t0) / speed + 0.15 }));
    if (!part.length) throw new Error("there are no notes from here");
    const audio = synthesize(part, 22050);
    const buf = ctx.createBuffer(1, audio.length, 22050);
    buf.getChannelData(0).set(audio);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = 1.6;
    src.connect(gain).connect(ctx.destination);
    const startAt = ctx.currentTime + 0.05;
    src.start(startAt);
    lineAt = -1; hear = { ctx, src, startAt, starts: Array.from(starts, (x) => (x - t0) / speed + 0.15), k0, order, sec, speed, raf: 0, paused: false };
    src.onended = () => { if (hear && hear.src === src && !hear.paused) { toast("End of the music", 1600); stopHear(); } };
    setStatus(null);
    $("hearBar").hidden = false;
    $("hearWhat").textContent = hands === "both" ? "Both hands" : hands === "left" ? "Left hand" : "Right hand";
    tickHear();
  } catch (err) {
    setStatus(null);
    toast(`Couldn’t play the music: ${err.message || err}`, 3000);
    stopHear();
    if (mode === "hear") { mode = "idle"; updateButtons(); } // (stopped before it began)
  }
}
function hearPlayed() {
  const h = hear, t = h.ctx.currentTime - h.startAt;
  let k = h.k0;
  while (k + 1 < h.starts.length - 1 && h.starts[k + 1] <= t) k++;
  return k;
}
function tickHear() {
  const h = hear;
  if (!h) return;
  const k = hearPlayed(), m = h.order[k], box = h.sec.layout[m];
  if (box) {
    if (!showing(box.page, (box.y0 + box.y1) / 2)) show(box.page);
    const at = entryFor(box);
    if (at) { keepInView(box); placeOnPage(marker, box, at.canvas); marker.hidden = false; }
  }
  $("hearTime").textContent = `bar ${barName(h.sec, m)}`;
  h.raf = requestAnimationFrame(tickHear);
}
function stopHear(keepCtx = false) {
  if (!hear) return;
  cancelAnimationFrame(hear.raf);
  try { hear.src.onended = null; hear.src.stop(); } catch {}
  if (!keepCtx) hear.ctx.close().catch(() => {});
  hear = null;
  $("hearBar").hidden = true;
  marker.hidden = true;
  if (mode === "hear") mode = "idle";
  updateButtons();
}
$("hearBtn").addEventListener("click", () => { if (hear) stopHear(); else { closePanels(); startHear(); } });
$("hearClose").addEventListener("click", () => { stopHear(); backToMusic(); });
$("hearPlay").addEventListener("click", () => {
  const h = hear;
  if (!h) return;
  h.paused = !h.paused;
  if (h.paused) h.ctx.suspend(); else h.ctx.resume();
  $("hearPlay").querySelector("use").setAttribute("href", h.paused ? "#i-play" : "#i-pause");
  $("hearPlay").setAttribute("aria-label", h.paused ? "Play" : "Pause");
});
$("hearSpeed").addEventListener("input", (e) => { $("hearSpeedText").textContent = `${Math.round(Number(e.target.value) * 100)}%`; });
// a new speed starts again from the bar being played
$("hearSpeed").addEventListener("change", () => { if (hear) startHear(hearPlayed()); });

/* ---------- Trouble spots: loop the passages that keep tripping the pianist up, slower, then faster ---------- */
let trouble = null; // { spots, index, clean, next } while working through them
async function showTrouble() {
  const sec = scoreSectionOf();
  if (!sec) return;
  openPanel("troublePanel");
  const body = $("troubleBody");
  body.textContent = "";
  const data = state.key ? await loadLesson(`${state.key}|practice`) : null;
  const sessions = (data && data.sessions) || [];
  const spots = troubleSpots(sessions, sec.measures || sec.layout.length);
  if (!spots.length) {
    body.append(empty("target", sessions.length ? "No trouble spots" : "Nothing yet", `${sessions.length ? "Nothing tripped you up in your recent sessions. " : ""}Practice with Follow and tap Stop (and Check my notes, in the report). The bars where you hesitate, slow down or miss notes show up here.`));
    return;
  }
  const list = el("ul", "trouble-list");
  spots.forEach((sp, i) => {
    const li = el("li");
    const go = el("button", "trouble-go");
    go.type = "button";
    go.append(el("b", null, sp.from === sp.to ? `Bar ${barName(sec, sp.from)}` : `Bars ${barName(sec, sp.from)}–${barName(sec, sp.to)}`), el("span", null, troubleText(sp)));
    go.addEventListener("click", () => practiceSpot(spots, i));
    li.append(el("span", "trouble-rank", String(i + 1)), go);
    list.append(li);
  });
  body.append(list);
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
// loop a spot with the metronome and the tempo ladder: about 70% of the pianist's usual tempo there, up to it
function practiceSpot(spots, i) {
  const sp = spots[i], sec = scoreSectionOf();
  if (!sp || !sec) return;
  closePanels();
  loop = { from: sp.from, to: sp.to };
  loopPick = 0;
  if (practice) practice.setLoop(...playedRange(loop));
  const goal = Math.round((sp.tempo || 90) * (metro.unit / 4));
  metro.setTempo(Math.max(30, Math.round(goal * 0.7)));
  $("ladderStep").value = String(Math.max(2, Math.round(goal * 0.06)));
  $("ladderGoal").value = String(goal);
  metroBar.hidden = false;
  drawBeats();
  $("ladderOn").checked = true;
  $("ladderOn").dispatchEvent(new Event("change"));
  trouble = { spots, index: i, clean: 0, next: i + 1 < spots.length ? spots[i + 1] : null };
  const box = sec.layout[sp.from];
  if (box) show(box.page).then(() => keepInView(box, true));
  updateButtons();
  drawOverlay();
  toast(`Trouble spot ${i + 1}: loop ${sp.from === sp.to ? `bar ${barName(sec, sp.from)}` : `bars ${barName(sec, sp.from)}–${barName(sec, sp.to)}`} at ${metro.bpm}, then faster. Tap Follow and play.`, 4200);
}
function troubleDone() {
  const t = trouble;
  trouble = null;
  if (t && t.next) setTimeout(() => { if (mode !== "teach") practiceSpot(t.spots, t.index + 1); }, 2500);
}
$("troubleBtn").addEventListener("click", () => showTrouble());
makeMovable($("troublePanel"), $("troublePanel").querySelector(".panel-head"), "pt-trouble-place");

/* ---------- The scanner (scanner.js) ---------- */
let scanner = null;
async function openScanner(how) {
  try {
    scanner ||= new (await import("./scanner.js")).Scanner({
      toast, awake: (on) => { keepAwake(); if (!mic.running) soundAs(on ? "ambient" : "playback"); }, // (the shutter's sound: none on an iPhone set to silent, and other apps' music plays on)
      device: /iPhone|Android.*Mobile/.test(navigator.userAgent) ? "phone" : NATIVE || /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "iPad" : "camera",
      onSave: async (bytes, name) => { backToMusic(); return addFiles([new File([bytes], name)]); },
    });
  } catch { toast("The scanner couldn’t start. Check the internet connection and try again", 4000); return; }
  await scanner.open(how);
}
window.addEventListener("keydown", (e) => { if (scanner && scanner.isOpen && !e.target.closest?.("input")) { if (scanner.key(e)) e.preventDefault(); e.stopImmediatePropagation(); } }, true); // (before the page turns and Escape of the music behind it)

/* ---------- Page tools ---------- */
// A step that never ends must not hold up the reading: after so many seconds (not counting those in the background, where drawing stands still) it counts as failed
const within = (seconds, work) => { let t; return Promise.race([work, new Promise((_, no) => { t = setInterval(() => document.hidden || --seconds > 0 || no(new Error("took too long")), 1000); })]).finally(() => clearInterval(t)); };
async function sheetOf(pdf, n) { const { gray, w, h } = await within(20, pageImage(n, pdf, 1556)); return { ...sheetWays(gray, w, h), w, h }; }
// What the sheets of a piece need before it can be read: the reader finds nothing or nonsense on pages that lie on their side or upside down, or two on a sheet. null: nothing
async function oddSheets(p) {
  const own = p.key === state.key ? state.pdf : null;
  let pdf = own;
  try {
    if (!pdf) pdf = await within(30, (await loadPdfLib()).getDocument({ data: p.bytes.slice(), isEvalSupported: false }).promise);
    const N = pdf.numPages, step = Math.ceil(N / 8), sheets = [], t0 = performance.now(), odd = (l) => l.some((x) => x.turn || x.cut);
    // eight from all over the piece first: a page of a color scan can take a second, so when they and ten seconds show nothing, the rest is trusted
    const order = Array.from({ length: N }, (_, i) => i + 1).sort((a, b) => (a % step !== 1 % step) - (b % step !== 1 % step));
    for (const [i, n] of order.entries()) {
      if (i > 7 && performance.now() - t0 > 10000 && !odd(waysOf(sheets.filter(Boolean)))) break;
      sheets[n - 1] = await sheetOf(pdf, n);
      if (i % 10 === 9) toast(`Looking at the pages… ${i + 1} of ${N}`, 20000);
      await breathe();
    }
    if (own && own !== state.pdf) throw new Error("closed"); // (its last pages may have come out empty)
    const seen = sheets.filter(Boolean), fix = waysOf(seen);
    return seen.length === N && odd(fix) ? fix : null;
  } catch { return own && own !== state.pdf ? oddSheets(p) : null; } // (another piece was opened meanwhile: from its own bytes, then)
  finally { if (pdf && !own) pdf.destroy(); }
}
// Edit pages with them put right already, for the pianist to look at and save. Returns the saved piece, to be read; null: closed without saving
async function putRight(p, fix) {
  $("toast").hidden = true;
  closePanels("pages");
  const key = await new Promise((done) => pageEditor.open(state.pdf, p.bytes, fileName.textContent, p.key, { fix, done }));
  if (!key) return null;
  const piece = await loadPiece(key), meta = await loadMeta(key);
  return piece ? { key, name: (meta && meta.name) || p.name, bytes: piece.bytes } : null;
}
const pageEditor = new PageEditor($("pagesPanel"), {
  onScan: openScanner,
  ways: sheetOf,
  loadDoc: async (bytes) => (await loadPdfLib()).getDocument({ data: bytes, isEvalSupported: false }).promise,
  toast,
  onSave: async ({ bytes, mapping, asCopy, key: oldKey, still, reading }) => {
    if (held.size) toast("One moment: the sheet music is still being prepared…", 5000);
    await adding; // (it moves along)
    if (!still()) return;
    if (state.key !== oldKey) throw new Error("another piece was opened meanwhile");
    const oldName = fileName.textContent;
    const oldMeta = await loadMeta(oldKey);
    const name = asCopy ? `${oldName} (edited)` : oldName;
    const [lesson, marked, practiced, booked, heard, evidence] = await Promise.all(["", "|marks", "|practice", "|bookmarks", "|clefs", "|evidence"].map((x) => loadLesson(oldKey + x)));
    const copy = bytes.slice();
    if (!(await openPdf(bytes, `${name}.pdf`))) throw new Error("the new PDF didn’t open");
    const { key, pdf } = state; // (another piece may be opened while this one is saved)
    fileName.textContent = name;
    await savePiece(key, `${name}.pdf`, copy, { key, name, pages: pdf.numPages, added: oldMeta ? oldMeta.added : Date.now(), opened: Date.now(), thumb: await thumbnailOf(pdf).catch(() => null) });
    if (state.key === key) saveLastFile(`${name}.pdf`, copy).catch(() => {});
    // markings and bookmarks move with their pages; the practice history stays with the piece
    const moved = remapMarks(marked, mapping);
    await saveLesson(`${key}|marks`, moved);
    if (state.key === key) marks.load(moved);
    if (booked && booked.list) {
      const where = (n) => mapping.findIndex((m) => m.src === 0 && m.page === n) + 1;
      await saveLesson(`${key}|bookmarks`, { list: booked.list.map((b) => ({ ...b, page: where(b.page) })).filter((b) => b.page > 0) });
    }
    if (practiced && !asCopy) await saveLesson(`${key}|practice`, practiced);
    // the sheet music is matched to the new pages again; a taught playthrough can't be (its pages changed)
    const sec = sectionsOf(lesson).find((x) => x.fromScore);
    const taught = sectionsOf(lesson).some((x) => !x.fromScore);
    if (sec && sec.scoreFile) {
      await saveLesson(key, { version: 2, sections: [{ ...sec, layoutVersion: 1 }] }); // (its bars are found on the new pages below, or when it is opened again: relayout)
      // (what its corrections rest on goes along: without it the next session would take them back)
      if (heard) await saveLesson(`${key}|clefs`, heard);
      if (evidence) await saveLesson(`${key}|evidence`, evidence);
    }
    if (!asCopy) {
      const takes = ((await loadLesson(`${oldKey}|takes`)) || {}).list || [];
      for (const t of takes) { const full = await loadLesson(`${oldKey}|take|${t.id}`); if (full) await saveLesson(`${key}|take|${t.id}`, full); }
      if (takes.length) await saveLesson(`${key}|takes`, { list: takes });
    }
    if (!asCopy) {
      const lists = await loadSetlists();
      for (const sl of setlist ? [...lists, setlist.list] : lists) sl.items = sl.items.map((k) => (k === oldKey ? key : k));
      if (setlist?.key === oldKey) setlist.key = key;
      await saveSetlists(lists);
      await removePiece(oldKey);
    }
    if (sec && sec.scoreFile && state.key === key) await addScore(sec.scoreFile, sec.name || name, { ...sec.options, from: sec });
    toast(`Saved: ${plural(pdf.numPages, "page")}.${taught ? " Teach it again, if you had taught it (its pages changed)." : ""}`, 4000);
    // (what the reader made of a sheet with two pages has its bars on the wrong page now)
    if (!reading && sec && sec.readByApp && sec.source !== "cleaner" && mapping.some((m) => m.box)) offerReading([{ key, name, bytes: copy }]);
    return key;
  },
});
$("editPagesBtn").addEventListener("click", async () => {
  if (!state.pdf || mode !== "idle") return;
  const { key } = state, piece = key ? await loadPiece(key) : null;
  if (state.key !== key || mode !== "idle") return;
  if (!piece) { toast("Open the piece from the Library first", 2500); return; }
  closePanels("pages");
  pageEditor.open(state.pdf, piece.bytes, fileName.textContent, key);
});

/* ---------- Adding music: PDFs, their sheet music and shared setlists, several at once ---------- */
// One batch at a time: a file opened while another was still opening used to be kept in the library under the other
// file's name (1.2.6.2), so two quick adds now wait their turn.
let addChain = Promise.resolve();
function addFiles(files) {
  const run = addChain.then(() => addFilesNow(files));
  addChain = run.catch(() => {});
  return run;
}
async function addFilesNow(files) {
  // photos of printed pages: chosen together, they are the pages of one piece; the scanner cuts them out and checks them
  const photos = files.filter((f) => kindOf(f.name) === "photo"), failed = [];
  if (photos.length) { files = files.filter((f) => !photos.includes(f)); openScanner({ files: photos }); if (!files.length) return false; }
  const metas = await listMeta();
  const plan = pairFiles(files, metas.map((m) => m.name));
  const read = async (f) => new Uint8Array(await f.arrayBuffer());
  const added = new Set();
  let scores = 0;
  const unread = []; // pieces added without sheet music: offer to read them
  // (a file that can't be read doesn't keep the others out)
  let begun = false;
  const each = async (list, work) => {
    for (const x of list) try {
      while (begun && mode !== "idle") await new Promise((next) => setTimeout(next, 500)); // (the next one of several doesn't cut the playing off)
      begun = true;
      await work(x);
    }
    catch (err) {
      const why = String((err && err.message) || err).replace(/\.$/, "");
      failed.push(`Couldn’t add ${(x.name && x.arrayBuffer ? x : x.pdf || x.score).name}: ${why}.${err && err.name === "NotReadableError" ? " If it’s in iCloud, download it first." : ""}`);
    }
  };
  // (made after the playing when the pianist plays meanwhile: the other files don't wait for that)
  const made = async (making) => {
    const look = () => Promise.race([making, new Promise((next) => setTimeout(next, 500, "later"))]);
    let done = await look();
    while (done === "later" && mode === "idle") done = await look();
    if (done) scores++;
  };
  await each(plan.bundles, async (b) => {
    marks.flush();
    const res = await restoreBackup(await read(b));
    const sent = res.shared === true && res.keys.length === 1 && mode === "idle" && !setlist ? res.keys[0] : null; // (one piece from another device opens, as a PDF does)
    if (sent || res.keys.includes(state.key)) await openFromLibrary(sent || state.key); // (the open one as it is kept now, or the next marking would undo it)
    toast(res.shared ? `Added ${typeof res.shared === "string" ? `the setlist "${res.shared}"` : "the shared music"}: ${plural(res.pieces, "piece")}` : `Restored ${plural(res.pieces, "piece")}`, 3000);
    library.refresh && library.refresh();
  });
  // sheet music for pieces already kept: open each and add it
  await each(plan.toLibrary, async ({ score, name }) => {
    const meta = metas.find((m) => m.name === name);
    if (meta && (await openFromLibrary(meta.key))) await made(addScore(await read(score), score.name, { key: meta.key }));
  });
  await each(plan.pieces, async ({ pdf, score }) => {
    const data = await read(pdf), copy = data.slice(), name = /^\s*\.pdf$/i.test(pdf.name) ? "Untitled.pdf" : pdf.name;
    if (!(await openPdf(data, name))) return;
    const piece = state.key;
    saveLastFile(name, copy).catch(() => {});
    if (await rememberPiece(name, copy)) added.add(piece);
    if (score) await made(addScore(await read(score), score.name, { key: piece }));
    else unread.push({ key: piece, name: name.replace(/\.pdf$/i, ""), bytes: copy });
  });
  // sheet music that matched no PDF: for the piece that is open
  if (state.pdf) await each(plan.loose.slice(0, 1).map((score) => ({ score })), async ({ score }) => { const { key } = state; await made(addScore(await read(score), score.name, { key })); });
  if (plan.loose.length > 1) failed.push(`${plan.loose.slice(1).map((f) => f.name).join(", ")}: no piece with that name. Name sheet music like its PDF, or open the piece first and add it alone.`);
  if (failed.length) setStatus(failed.join(" "), "error");
  if (library.isOpen) library.refresh(); // (added from the open library: it shows the new pieces)
  if (added.size + scores > 1) toast(added.size ? `Added ${plural(added.size, "piece")}${scores ? ` (${scores} with sheet music)` : ""}` : `Added sheet music to ${plural(scores, "piece")}`, 3200);
  if (plan.other.length) toast(`Skipped ${plan.other.map((f) => f.name).join(", ")}: not a PDF, MusicXML or ScoreAtlas file`, 3500);
  // sheet music added by hand for the open piece afterwards wins; only offer for those still without
  const still = unread.filter((u) => !(u.key === state.key && scoreSectionOf()));
  if (still.length) offerReading(still);
  return added.size > 0;
}

// The App Store app: a file opened with ScoreAtlas from Files, AirDrop or Mail (the app hands over where it is)
window.scoreAtlasOpen = async (url, name) => {
  touched = true;
  try {
    const res = await fetch(window.Capacitor.convertFileSrc(url));
    const bytes = new Uint8Array(await res.arrayBuffer());
    await addFiles([new File([bytes], name)]);
    return true;
  } catch (err) {
    toast(`Couldn’t open ${name}: ${err.message || err}`, 3500);
    return false;
  }
};
// The scanner. An iPad app built before 2026-12-24 may not use the camera, and iPadOS would close it when it tries: there
// it stays hidden until the app itself says that it may (SceneDelegate.swift)
window.scoreAtlasCamera = () => { document.querySelector(".lib-scan").hidden = document.querySelector(".pe-scan").hidden = false; document.querySelector(".pe-file").accept += ",image/*"; };
if (!NATIVE) window.scoreAtlasCamera();
if (NATIVE) native({ ready: true });

/* ---------- Read the music for me (the reading server, reader.js) ---------- */
const applying = new Set();
// Put in place (or not). True when a newer reading came meanwhile: that one is next
async function readingDone(key, r, done) {
  const now = await loadLesson(`${key}|read`).catch(() => null), newer = !!now && !sameBytes(now.bytes, r.bytes);
  if (done && !newer) await forgetLesson(`${key}|read`);
  applying.delete(key);
  updateReading();
  if (newer) applyRead(key);
  return newer;
}
async function applyRead(key) {
  if (mode !== "idle" || state.key !== key || applying.has(key)) return;
  const r = await loadLesson(`${key}|read`);
  if (!r || state.key !== key || mode !== "idle") return;
  // read from a cleaner copy whose pages aren't laid out like the pianist's: which bar starts each of their pages?
  if (r.other && r.other.pages !== state.count) {
    pendingMatch = key;
    updateReading();
    openBarsAsk(key, r);
    return;
  }
  // the bar numbers printed on the pages say how many bars each page holds: the reading's bars are checked against them
  // (a barline the reader missed or imagined), when the numbers can be read
  setStatus("Checking the bars against the numbers printed on your pages…");
  const printed = await pageBarNumbers(key).catch(() => null);
  if (state.key !== key || mode !== "idle") return;
  // (kept until it is in place: the app may be closed meanwhile; given up the third time, so a reading the app can't take doesn't hold it up at every start)
  await (r.tries > 1 ? forgetLesson(`${key}|read`) : saveLesson(`${key}|read`, { ...r, tries: (r.tries || 0) + 1 })).catch(() => {});
  if (state.key !== key || mode !== "idle") return;
  applying.add(key);
  updateReading();
  const done = await addScore(r.bytes, r.name, { quiet: true, readByApp: true, printedCounts: printedCounts(printed), readerVersion: r.version || null, source: r.other ? "cleaner" : "own" });
  await readingDone(key, r, done);
  if (state.key !== key) return;
  const sk = r.skipped && r.skipped.length ? r.skipped : null;
  const skipped = !sk ? "" : ` No music could be read on ${sk.length === 1 ? `page ${sk[0]}` : `pages ${sk.slice(0, -1).join(", ")} and ${sk[sk.length - 1]}`}: the app follows the others${sk.length === 1 ? " and turns past it" : ""}.`;
  if (done) lightBars();
  if (done) toast(`${r.other ? "The cleaner copy is read" : "The music is read"}: tap Follow and play.${skipped}${r.more ? ` (This PDF has ${r.more + 1} movements; the first was added.)` : ""}`, sk ? 9000 : 5000);
  else if (done === false) toast("The reader sent back sheet music the app couldn’t use. Try Teach instead.", 5000);
}
// bars on each page from the numbers printed on the pages: only pages whose own first number and the next page's were
// read with certainty (a guessed number says nothing about the count). { page: bars }, or null
function printedCounts(printed) {
  if (!printed || printed.pages !== state.count || !printed.systems || !printed.systems.length) return null;
  const firstOf = {};
  for (const sys of printed.systems) if (!(sys.page in firstOf)) firstOf[sys.page] = sys;
  const counts = {};
  for (let p = 1; p <= state.count; p++) {
    const a = firstOf[p], b = firstOf[p + 1];
    if (!a || !a.sure) continue;
    if (b && b.sure && b.start > a.start) counts[p] = b.start - a.start;
    else if (!b && p === state.count && printed.last >= a.start) counts[p] = printed.last - a.start + 1;
  }
  return Object.keys(counts).length ? counts : null;
}
let pendingMatch = null; // the piece whose cleaner-copy reading waits for its bars to be matched to the pages

// The notes came from a cleaner copy with a different page layout: show the top-left corner of each of the pianist's
// pages (where bar numbers are printed) with the first bar of that page, guessed by sharing the bars out evenly
async function openBarsAsk(key, r) {
  let score;
  try { score = readScore(r.bytes); } catch { toast("The reader sent back sheet music the app couldn’t use.", 4000); return; }
  const bars = barNumbers(score), M = bars.length, P = state.count;
  $("barsAskText").textContent = `The cleaner copy has ${plural(r.other.pages, "page")}, yours has ${P}, so its bars fall on different pages. Each box is the first bar of one of your pages: the app reads the numbers printed on your pages for you. Check a few against the pictures, and change any that are wrong.`;
  const grid = $("barsGrid");
  grid.textContent = "";
  const inputs = [];
  for (let k = 1; k <= P; k++) {
    const row = document.createElement("label");
    row.className = "bars-row";
    const pic = document.createElement("canvas");
    pic.className = "bars-pic";
    const cap = document.createElement("span");
    cap.className = "bars-cap";
    cap.textContent = `Page ${k} starts at bar`;
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.value = bars[Math.min(M - 1, Math.round(((k - 1) * M) / P))] || String(k);
    input.setAttribute("aria-label", `First bar on page ${k}`);
    if (k === 1) { input.value = bars[0] || "1"; input.disabled = true; }
    inputs.push(input);
    row.append(pic, cap, input);
    grid.append(row);
    drawCorner(k, pic).catch(() => {});
  }
  const ask = $("barsAsk");
  ask.hidden = false;
  (inputs[1] || $("barsOk")).focus();
  // the bar numbers printed on the pianist's pages, read for them (the boxes they haven't changed are filled in)
  const note = $("barsReadNote");
  for (const input of inputs) input.addEventListener("input", () => { input.dataset.edited = "1"; }, { once: true });
  note.hidden = false;
  note.textContent = "Reading the bar numbers printed on your pages…";
  pageBarNumbers(key, (p, n) => { note.textContent = `Reading the bar numbers printed on your pages… page ${p} of ${n}`; })
    .then((res) => {
      if (ask.hidden || state.key !== key) return;
      let filled = 0;
      inputs.forEach((input, i) => {
        const n = res.pageStarts[i + 1];
        if (i === 0 || input.dataset.edited || !n) return;
        input.value = String(n);
        input.classList.add("read");
        filled++;
      });
      note.textContent = filled ? `Filled in from the bar numbers printed on your pages. Check a few against the pictures.` : "No bar numbers were found on your pages: type them, or keep the guesses.";
    })
    .catch(() => { if (!ask.hidden) note.textContent = "Couldn’t read the bar numbers on your pages (are you online?). Type them, or keep the guesses."; });
  $("barsLater").onclick = () => { ask.hidden = true; };
  $("barsOk").onclick = async () => {
    const starts = inputs.slice(1).map((i) => parseInt(i.value, 10)).filter((x) => Number.isFinite(x) && x > 0);
    if (starts.length !== P - 1 || starts.some((x, i) => i && x <= starts[i - 1])) { toast("Each page needs a bar number, larger than the page before’s.", 3500); return; }
    ask.hidden = true;
    if (state.key !== key) return;
    applying.add(key); // (answered: not asked again while it is made)
    if (pendingMatch === key) pendingMatch = null;
    updateReading();
    const done = await addScore(r.bytes, r.name, { pageStarts: starts, firstPage: 1, quiet: true, readByApp: true, readerVersion: r.version || null, source: "cleaner" });
    const newer = await readingDone(key, r, done);
    if (state.key !== key) return;
    if (!done) { if (!newer) pendingMatch = key; updateReading(); return; }
    toast("Matched: tap Follow and play. (The bar numbers are under Sheet music options if you need to change them.)", 5000);
  };
}
/* ---------- The bar numbers printed on the pianist's pages ---------- */
// Read once per piece and kept as `<key>|bars`: { pages, systems: [{ page, start, sure, bars }], pageStarts }. The
// app finds the lines of music on each page, cuts out the corner above where each line starts (where editions print
// the bar number), and the reading server reads the digits; engine/barnumbers.js puts them together with the barline
// counts into one number per line.
let barsReading = null; // { key, promise }
async function pageBarNumbers(key, onProgress) {
  const kept = await loadLesson(`${key}|bars`).catch(() => null);
  if (kept && kept.pages === state.count) return kept;
  if (barsReading && barsReading.key === key) return barsReading.promise;
  const promise = (async () => {
    const systems = [], crops = [];
    for (let p = 1; p <= state.count; p++) {
      if (state.key !== key) throw new Error("another piece was opened");
      if (onProgress) onProgress(p, state.count);
      const img = await pageImage(p);
      for (const sys of systemsOnPage(img.gray, img.w, img.h)) {
        const corners = numberCorners(img, sys).map(grayPng);
        systems.push({ page: p, bars: sys.bars, doubles: sys.doubles || [], crops: [crops.length, crops.push(...corners)] });
      }
      await breathe();
    }
    if (!systems.length) throw new Error("no lines of music were found on the pages");
    const texts = await readNumbers(crops);
    for (const sys of systems) sys.text = [...new Set(texts.slice(...sys.crops).join(" ").split(" "))].join(" ").trim(); // (what was read in either picture)
    const solved = solveBarNumbers(systems);
    // bars that end at a double bar (where sections end), and the last bar: landmarks for matching another edition
    const doubles = [];
    systems.forEach((sys, i) => { for (const j of sys.doubles) doubles.push(solved.starts[i] + j); });
    const lastSys = systems.length - 1;
    const out = {
      version: 1, pages: state.count, pageStarts: solved.pageStarts, doubles,
      last: solved.starts[lastSys] + Math.max(1, systems[lastSys].bars || 1) - 1,
      systems: systems.map((sys, i) => ({ page: sys.page, start: solved.starts[i], printed: solved.printed[i], sure: solved.sure[i], bars: sys.bars, text: sys.text })),
    };
    if (state.key === key) await saveLesson(`${key}|bars`, out);
    return out;
  })();
  barsReading = { key, promise };
  try { return await promise; } finally { if (barsReading && barsReading.promise === promise) barsReading = null; }
}
// a gray picture as a PNG for the reader
function grayPng({ w, h, gray }) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d"), id = ctx.createImageData(w, h);
  gray.forEach((v, i) => { id.data[4 * i] = id.data[4 * i + 1] = id.data[4 * i + 2] = v; id.data[4 * i + 3] = 255; });
  ctx.putImageData(id, 0, 0);
  const url = c.toDataURL("image/png");
  c.width = c.height = 0;
  return url.replace(/^data:image\/png;base64,/, "");
}

// the top-left part of a page, where the system's first bar number is printed
async function drawCorner(n, canvas) {
  const page = await state.pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 640 / base.width });
  const full = document.createElement("canvas");
  full.width = Math.round(vp.width);
  full.height = Math.round(vp.height * 0.3);
  const ctx = full.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, full.width, full.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const w = Math.round(full.width * 0.42), h = full.height;
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").drawImage(full, 0, 0, w, h, 0, 0, w, h);
}
function openHelpAt(id) {
  openPanel("helpPanel");
  const d = $(id);
  if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: "start", behavior: "smooth" }), 60); }
}
// A cleaner copy of the open piece: its notes are read, the pianist's own pages stay on screen
async function readCleanerCopy(file) {
  const key = state.key;
  if (!key || !file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let pages = 0;
  try {
    const lib = await loadPdfLib();
    const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    pages = doc.numPages;
    doc.destroy();
  } catch { toast(`Couldn’t open ${file.name}. Check that it’s a PDF.`, 3500); return; }
  if (state.key !== key) return;
  const name = (await loadMeta(key) || {}).name || state.name.replace(/\.pdf$/i, "");
  const old = reader.of(key);
  if (old && (old.state === "failed" || old.again)) reader.forget(key);
  // kept on this iPad (1.1): when the reader improves, the cleaner copy is what gets read again
  saveLesson(`${key}|clean`, { name: file.name, pages, bytes: bytes.slice() }).catch(() => {});
  await offerReading([{ key, name, bytes, other: { name: file.name, pages } }]);
  // meanwhile, read the bar numbers printed on the pianist's own pages, for matching the bars to them later
  if (pages !== state.count) pageBarNumbers(key).catch(() => {});
}

// The Read the music button is also the reading's progress: once tapped it can't be tapped again, and shows how the
// reading is going (sending, waiting in line, page 3 of 8, almost ready) with a bar filling up
function updateReading() {
  const r0 = state.key ? reader.of(state.key) : null;
  const r = r0 && r0.again ? null : r0; // a piece read again by itself (1.1): its sheet music stays usable meanwhile
  const btn = $("readBtn"), busy = !!(r && r.state !== "failed"), failed = !!(r && r.state === "failed");
  const placing = applying.has(state.key); // read, and being put in place
  btn.hidden = !state.pdf || (!r && (placing || !!scoreSectionOf()));
  btn.disabled = busy || readAsking || looking.has(state.key);
  btn.classList.toggle("busy", busy);
  btn.classList.toggle("primary", !busy);
  const share = readingShare(r);
  btn.style.setProperty("--p", share === null ? "0" : String(share));
  btn.classList.toggle("waiting", busy && share === null);
  $("readLabel").textContent = busy ? readingText(r) : failed ? "Try again" : "Read the music for me";
  $("readStop").hidden = !busy;
  $("readStatus").hidden = !failed;
  $("readText").textContent = failed ? readingText(r) : "";
  const matching = !r && pendingMatch === state.key && !!state.key;
  $("matchStatus").hidden = !matching;
  if (matching) btn.hidden = true;
  const hasMusic = !!scoreSectionOf();
  $("cleanBtn").hidden = !state.pdf || busy || failed || matching || placing || hasMusic;
  $("readClean").disabled = busy || readAsking || looking.has(state.key);
}
let readAsking = false; // between a tap and the reading being counted (the card, loading the PDF): more taps do nothing
// pieces: [{ key, name, bytes }]
const asItIs = new Set(); // pieces whose pages the pianist didn't want put right: the next tap reads them as they are
const looking = new Set(); // pieces whose pages are looked at or put right before they go to the reader
async function startReading(pieces) {
  const odd = [], skipped = () => (odd.length ? `Not read yet: ${odd.map((x) => `“${x}”`).join(", ")}. Some pages lie on their side, or there are two on a sheet. Open ${odd.length > 1 ? "each" : "it"} and tap Read the music for me.` : ""), fresh = pieces.filter((p) => !looking.has(p.key)); // (a second tap)
  let n = 0;
  if (!fresh.length) return;
  for (const p of fresh) looking.add(p.key);
  updateReading();
  toast("Looking at the pages…", 20000);
  try {
    for (const p of fresh) {
      const fix = p.other || asItIs.has(p.key) ? null : await oddSheets(p), here = fix && fresh.length === 1 && p.key === state.key && mode === "idle" && !pageEditor.isOpen && !marks.markMode && !(scanner && scanner.isOpen);
      const now = !fix ? p : here ? await putRight(p, fix) : null;
      if (now) { await reader.start(now.key, now.name, now.bytes, now.other || null); n++; } else if (here) { asItIs.add(p.key); return toast("Not read. Tap Read the music for me again to have the pages read as they are.", 5000); } else odd.push(p.name);
    }
  } catch (err) { toast(`${err.message || err} ${skipped()}`, odd.length ? 8000 : 4500); return; }
  finally { for (const p of fresh) looking.delete(p.key); updateReading(); }
  if (odd.length) toast(skipped(), 7000);
  else toast(n > 1 ? `Reading ${n} pieces. Keep playing; each is ready in a minute or two.` : "Reading the music. Keep playing; it’s ready in a minute or two.", 3500);
}
function offerReading(pieces) {
  let always = false, testing = false;
  try { always = localStorage.getItem("pt-read-always") === "1"; testing = navigator.webdriver && localStorage.getItem("pt-test-read") !== "1"; } catch {}
  if (testing) return; // automated tests (like the welcome tour): only the reading tests want the card
  if (always) return startReading(pieces);
  const ask = $("readAsk");
  const other = pieces.length === 1 && pieces[0].other;
  $("readAskTitle").textContent = other ? `Read the notes from “${other.name.replace(/\.pdf$/i, "")}”?` : pieces.length > 1 ? `Read the music in ${pieces.length} pieces?` : `Read the music in “${pieces[0].name}”?`;
  $("readAskText").textContent = other ? `ScoreAtlas reads the notes from this cleaner copy and uses them to follow you in your own copy of “${pieces[0].name}”, which stays on screen. It takes a minute or two.` : `ScoreAtlas can read the notes from ${pieces.length > 1 ? "these PDFs" : "this PDF"} so it can follow you and turn the pages, without teaching. It takes a minute or two${pieces.length > 1 ? " each" : ""}; you can keep playing meanwhile.`;
  $("readAlways").checked = false;
  ask.hidden = false;
  $("readYes").focus();
  // resolves once the pianist has answered (and the readings have started)
  return new Promise((resolve) => {
    const done = async (yes) => {
      ask.hidden = true;
      $("readYes").onclick = $("readNo").onclick = null;
      if (yes && $("readAlways").checked) { try { localStorage.setItem("pt-read-always", "1"); } catch {} }
      if (yes) await startReading(pieces);
      resolve();
    };
    $("readYes").onclick = () => done(true);
    $("readNo").onclick = () => done(false);
  });
}
$("readBtn").addEventListener("click", async () => {
  const key = state.key;
  if (!key || readAsking) return;
  const r = reader.of(key);
  if (r && r.state !== "failed") return; // already being read
  readAsking = true;
  updateReading();
  try {
    const piece = await loadPiece(key);
    if (!piece) { toast("Open the piece from the Library first.", 3000); return; }
    const name = (r && r.name) || (await loadMeta(key) || {}).name || state.name.replace(/\.pdf$/i, "");
    if (r) { reader.forget(key); await startReading([{ key, name, bytes: piece.bytes }]); } // Try again: no need to ask again
    else await offerReading([{ key, name, bytes: piece.bytes }]);
  } finally {
    readAsking = false;
    updateReading();
  }
});
$("readCancel").addEventListener("click", () => { if (state.key) reader.forget(state.key); });
$("cleanBtn").addEventListener("click", () => $("cleanInput").click());
$("readClean").addEventListener("click", () => $("cleanInput").click());
$("cleanAgain").addEventListener("click", () => $("cleanInput").click());
// Sheet music options: read the pianist's own PDF again (the reader improves; the new reading replaces the old one,
// and its bars are the PDF's own, so no bar numbers need matching)
$("readAgain").addEventListener("click", async () => {
  const key = state.key;
  if (!key) return;
  const r = reader.of(key);
  if (r && r.state !== "failed" && !r.again) return;
  const piece = await loadPiece(key);
  if (!piece) { toast("Open the piece from the Library first.", 3000); return; }
  const name = (await loadMeta(key) || {}).name || state.name.replace(/\.pdf$/i, "");
  if (r) reader.forget(key);
  forgetLesson(`${key}|reread`).catch(() => {});
  await startReading([{ key, name, bytes: piece.bytes }]);
});
$("cleanInput").addEventListener("change", async () => {
  const file = $("cleanInput").files && $("cleanInput").files[0];
  $("cleanInput").value = "";
  if (file) await readCleanerCopy(file);
});
$("readWhy").addEventListener("click", () => openHelpAt("readHelp"));
$("matchOpen").addEventListener("click", async () => {
  const key = state.key, r = key && (await loadLesson(`${key}|read`));
  if (r && r.other) openBarsAsk(key, r);
  else { pendingMatch = null; updateReading(); }
});
$("readStop").addEventListener("click", () => { if (state.key) reader.forget(state.key); });

/* ---------- Pieces read again with today's reader (1.1, owner) ---------- */
// Pieces whose sheet music the reader made with an older reader are read again, by themselves, in the background: one
// at a time, only when online, only when the reading server has nothing else to do, within a daily budget (engine/
// reread.js), and only once the pianist has seen What's new (which says so) with the setting on. Only PDFs the pianist
// already asked it to read: never sheet music they added, never pieces they taught. The new reading is kept as
// `<key>|reread` and put in place the next time the piece is opened (its pages are needed to find the bars); the old
// sheet music stays until then, and stays for good when the new reading fails or comes out clearly worse.
// localStorage "pt-reread": { budget: { day, jobs, pages }, until (no more today: the server's limit), pieces: { key: {
// v (reader version), result: reading|ready|updated|kept|failed|cleaner, tries, at, why, name } } }
const REREAD_KEY = "pt-reread";
const rereadState = () => { try { return JSON.parse(localStorage.getItem(REREAD_KEY) || "{}") || {}; } catch { return {}; } };
const saveRereadState = (st) => { try { localStorage.setItem(REREAD_KEY, JSON.stringify(st)); } catch {} };
const today = () => new Date().toISOString().slice(0, 10);
function noteReread(key, rec) {
  const st = rereadState();
  st.pieces = st.pieces || {};
  st.pieces[key] = { ...(st.pieces[key] || {}), ...rec, at: Date.now() };
  saveRereadState(st);
  showRereadStatus();
}
function rereadSoon(ms = 20000) { clearTimeout(rereadTimer); rereadTimer = setTimeout(rereadTick, ms); }
function rereadAllowed() {
  if (!settings.reread || !whatsNewSeen()) return false;
  try { if (navigator.webdriver && localStorage.getItem("pt-test-reread") !== "1") return false; } catch { return false; }
  return true;
}
async function rereadTick() {
  if (rereadBusy || !rereadAllowed()) return;
  if (!navigator.onLine) { rereadSoon(REREAD.busyWait); return; }
  if (mode !== "idle" || reader.active.length) { rereadSoon(REREAD.gap); return; } // the pianist's own readings first
  rereadBusy = true;
  try {
    const st = rereadState();
    if (st.until && Date.now() < st.until) { rereadSoon(Math.min(st.until - Date.now() + 1000, 3600 * 1000)); return; }
    const h = await reader.health();
    if (!h || !h.version) { rereadSoon(REREAD.busyWait); return; } // offline, or the server is restarting
    if (h.queued || h.reading) { rereadSoon(REREAD.busyWait); return; } // a 2-core server: never add to someone's wait
    const metas = (await listMeta()).sort((a, b) => (b.opened || 0) - (a.opened || 0)); // pieces played lately first
    const now = Date.now();
    const skip = []; // nothing to read again with this reader: not looked at again until the next one
    const skipAll = () => { if (!skip.length) return; const s2 = rereadState(); s2.pieces = s2.pieces || {}; for (const k of skip) s2.pieces[k] = { v: h.version, result: "skip", at: now }; saveRereadState(s2); };
    for (const meta of metas) {
      const key = meta.key;
      let rec = (st.pieces || {})[key];
      // a reading the app lost track of (closed while sending): counts as a failed try
      if (rec && rec.result === "reading" && !reader.of(key)) { noteReread(key, { result: "failed", why: "interrupted" }); rec = rereadState().pieces[key]; }
      if (!due(rec, h.version, now) || reader.of(key)) continue;
      if (await loadLesson(`${key}|reread`).catch(() => null)) continue; // read already, waiting to be opened
      if (await loadLesson(`${key}|read`).catch(() => null)) continue; // the pianist's own reading waits to be added
      const [lesson, clean] = await Promise.all([loadLesson(key).catch(() => null), loadLesson(`${key}|clean`).catch(() => null)]);
      const why = rereadReason(lesson, { pages: meta.pages || 0, version: h.version, clean: !!clean });
      if (why === "cleaner") { noteReread(key, { v: h.version, result: "cleaner", name: meta.name }); continue; }
      if (why !== "old") { skip.push(key); continue; }
      const pages = clean ? clean.pages || meta.pages || 1 : meta.pages || 1;
      if (!withinBudget(st.budget, today(), pages)) { skipAll(); rereadSoon(3600 * 1000); return; } // the rest waits for another day
      const piece = clean ? null : await loadPiece(key);
      const bytes = clean ? clean.bytes : piece && piece.bytes;
      if (!bytes) { skip.push(key); continue; }
      skipAll();
      const fresh = rereadState();
      fresh.budget = spend(fresh.budget, today(), pages);
      saveRereadState(fresh);
      noteReread(key, { v: h.version, result: "reading", tries: ((rec && rec.v === h.version && rec.tries) || 0) + 1, name: meta.name });
      try {
        await reader.start(key, meta.name, bytes, clean ? { name: clean.name, pages: clean.pages } : null, true);
      } catch (err) {
        if (err.status === 429) { const s2 = rereadState(); s2.until = new Date(today() + "T23:59:59Z").getTime() + 60000; saveRereadState(s2); } // the server's daily limit
        noteReread(key, { result: "failed", why: err.message || String(err) });
        rereadSoon(REREAD.busyWait);
      }
      return; // one at a time: the next starts after this one comes back
    }
    skipAll(); // all done for this reader
  } finally { rereadBusy = false; }
}
// a reading started by itself that failed: the old sheet music stays as it is (tried once more a day later)
function rereadFailures() {
  for (const j of reader.jobs.filter((x) => x.again && x.state === "failed")) {
    noteReread(j.key, { result: "failed", why: j.error || "the reader couldn’t read it" });
    reader.forget(j.key);
    rereadSoon(REREAD.gap);
  }
}
// a new reading came back: kept only when it isn't clearly worse than the old one, then put in place when the piece is
// opened (now, if it's open and nothing is playing)
async function rereadReady(job, files, kept) {
  const first = files[0];
  rereadSoon(REREAD.gap);
  try {
    const lesson = await loadLesson(job.key);
    const sec = sectionsOf(lesson).find((x) => x.fromScore);
    if (!sec || !sec.readByApp) { noteReread(job.key, { result: "kept", why: "its sheet music changed meanwhile" }); return; }
    const verdict = clearlyWorse(readingSize(readScore(sec.scoreFile)), readingSize(readScore(first.bytes)));
    if (verdict.worse) { noteReread(job.key, { result: "kept", why: verdict.why }); return; }
    await saveLesson(`${job.key}|reread`, { name: first.name, bytes: first.bytes, version: job.version || null, other: job.other || null, skipped: job.skipped || [], at: Date.now() });
    kept();
    noteReread(job.key, { result: "ready" });
    if (state.key === job.key) await applyReread(job.key);
  } catch (err) {
    noteReread(job.key, { result: "failed", why: err.message || String(err) });
  }
}
// put a new reading in place of the old one: the pianist's page starts, chosen parts and markings stay; what was learned
// from their playing (takes, tempo, corrected notes) stays when the bars are the same, in the same order
async function applyReread(key) {
  if (mode !== "idle" || state.key !== key) return;
  const r = await loadLesson(`${key}|reread`).catch(() => null);
  const sec = scoreSectionOf();
  if (!r || state.key !== key || mode !== "idle") return;
  if (!sec || !sec.readByApp) { await forgetLesson(`${key}|reread`); return; }
  let fresh;
  try { fresh = readScore(r.bytes); } catch { await forgetLesson(`${key}|reread`); noteReread(key, { result: "kept", why: "the new reading couldn’t be used" }); return; }
  const opts = sec.options || {};
  // (parts the app had chosen itself are simply chosen again; only a choice the pianist made is kept, or worth a word)
  const chose = choiceOfParts(opts.parts, sec.partList, !(sec.readerVersion >= 14));
  const parts = chose ? mapParts(chose, sec.partList, fresh.parts) || undefined : chose; // (undefined: chosen by the app again; null: every part)
  const partsLost = !!(chose && !parts);
  // the bars the new reading would follow, made the way addScore makes them, against the old ones
  let order = null, measures = 0;
  try {
    let sc = keepParts(fresh, parts === undefined ? suggestParts(fresh.parts).mine : parts);
    if (opts.printedCounts && !(opts.pageStarts && opts.pageStarts.length) && (opts.firstPage || 1) === 1) {
      const counts = { ...opts.printedCounts }, ms = sc.measures;
      const q = ms.map((m) => m.quarters).sort((a, b) => a - b), usual = q[q.length >> 1] || 4;
      if (counts[1] && ms.length && ms[0].quarters < 0.75 * usual) counts[1]++;
      sc = repairBars(sc, counts).score;
    }
    sc = fitMeters(sc).score;
    order = playOrder(sc);
    measures = sc.measures.length;
  } catch {}
  const same = sameBarsAs(sec.order, sec.measures, order, measures);
  const hadTakes = !!(own && own.key === key && own.takes.length);
  const hadTempo = (sec.tempoScale || 1) !== 1;
  const name = (await loadMeta(key).catch(() => null) || {}).name || r.name;
  if (!(await addScore(r.bytes, r.name, {
    ...opts, parts, fixes: same ? opts.fixes : null, clefs: null, bars: null, trills: null, tempoScale: same ? sec.tempoScale || 1 : 1,
    keepLearned: same, keepTempo: same, quiet: true, readByApp: true, readerVersion: r.version || null, source: r.other ? "cleaner" : "own", key, from: sec,
  }))) return; // (not put in place: next time)
  await forgetLesson(`${key}|reread`);
  const reset = !same && (hadTakes || hadTempo);
  noteReread(key, { result: "updated", why: reset ? "bars changed" : "", reset, partsLost });
  const bits = [];
  if (reset) bits.push(`its bars changed, so what it learned from your playing${hadTempo ? " (including your tempo)" : ""} starts afresh`);
  if (partsLost) bits.push("check the parts you play under Sheet music options");
  toast(`“${name}” was read again with the new reader.${bits.length ? ` ${bits.join("; ")[0].toUpperCase()}${bits.join("; ").slice(1)}.` : " Your page starts and markings are as they were."}`, bits.length ? 9000 : 5000);
}
// Settings → Reading your music: what happened so far
function showRereadStatus() {
  const el = $("rereadStatus");
  if (!el) return;
  const list = Object.values(rereadState().pieces || {});
  const count = (r) => list.filter((x) => x.result === r).length;
  const parts = [];
  if (count("updated")) parts.push(`${plural(count("updated"), "piece")} read again`);
  if (count("ready")) parts.push(`${count("ready")} read again, updated when you open ${count("ready") === 1 ? "it" : "them"}`);
  if (count("reading")) parts.push(`${count("reading")} being read`);
  if (count("kept")) parts.push(`${count("kept")} kept as ${count("kept") === 1 ? "it was" : "they were"} (the new reading wasn’t better)`);
  if (count("failed")) parts.push(`${count("failed")} couldn’t be read now (tried again later)`);
  if (count("cleaner")) {
    const names = list.filter((x) => x.result === "cleaner" && x.name).map((x) => `“${x.name}”`);
    const shown = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
    parts.push(`${count("cleaner")} read from a cleaner copy left as ${count("cleaner") === 1 ? "it is" : "they are"}${shown ? ` (${shown})` : ""}: to read ${count("cleaner") === 1 ? "it" : "them"} again, send the cleaner copy again under Sheet music options`);
  }
  el.textContent = parts.length ? `So far: ${parts.join("; ")}.` : "";
  el.hidden = !parts.length;
}
window.addEventListener("online", () => rereadSoon(5000));
/* ---------- Practice journal ---------- */
async function showJournal() {
  const sec = scoreSectionOf();
  const data = state.key ? await loadLesson(`${state.key}|practice`) : null;
  renderJournal($("journalBody"), (data && data.sessions) || [], (m) => (sec ? barName(sec, m) : String(m + 1)));
}

/* ---------- Backup and restore ---------- */
$("backupSave").addEventListener("click", async () => {
  try {
    setStatus("Making a backup…");
    const { file, pieces } = await makeBackup();
    setStatus(null);
    const day = new Date().toISOString().slice(0, 10);
    const how = await shareFile(file, `ScoreAtlas backup ${day}.scoreatlas`, "application/zip");
    if (how !== "cancelled") toast(`Backup of ${plural(pieces, "piece")} ${how === "shared" ? "ready" : "saved to Downloads"}`, 2600);
  } catch (err) {
    setStatus(null);
    toast(`Couldn’t make the backup: ${err.message || err}`, 3000);
  }
});
$("backupRestore").addEventListener("click", () => $("restoreInput").click());
$("restoreInput").addEventListener("change", async () => {
  const file = $("restoreInput").files && $("restoreInput").files[0];
  $("restoreInput").value = "";
  if (!file) return;
  try {
    setStatus("Restoring…");
    marks.flush();
    const { pieces } = await restoreBackup(new Uint8Array(await file.arrayBuffer()));
    setStatus(null);
    toast(`Restored ${plural(pieces, "piece")}. Reloading…`, 2000);
    setTimeout(() => location.reload(), 1500);
  } catch (err) {
    setStatus(null);
    toast(err.message || "Couldn’t restore that file.", 3200);
  }
});

/* ---------- Wrong-note detection (after a session, from its recording) ---------- */
let noteJob = null;
let noteCheckLimit = 12 * 60; // seconds of a session checked at most (the newest)
function stopNoteCheck() {
  if (noteJob) noteJob.stop = true;
}
// quiet: started by itself after a session (to gather evidence of misread notes, on a fast enough device)
async function checkMyNotes(quiet = false) {
  const r = lastReport, R = lastRecording;
  if (!r || !R || R.log !== r.log || noteJob) return;
  const sec = r.sec;
  const job = (noteJob = { stop: false });
  const say = (text) => { if (!job.stop) setStatus(text); }; // once stopped, the status line belongs to Follow
  const btn = $("checkNotesBtn");
  if (btn) btn.disabled = true;
  try {
    // the stretches that were played (with sheet music), newest last; at most the last 12 minutes
    const runs = [];
    let cur = null;
    for (const b of r.bars) {
      if (!hasSound(b.t0)) continue; // (a long session: only its last part is kept as sound)
      const end = b.t1 !== null && b.t1 !== undefined ? b.t1 : b.t0 + 2;
      if (cur && b.t0 - cur.z < 1.5) cur.z = Math.max(cur.z, end);
      else { cur = { a: b.t0, z: end }; runs.push(cur); }
    }
    let budget = noteCheckLimit;
    const chosen = [];
    for (let i = runs.length - 1; i >= 0 && budget > 0; i--) {
      const run = { ...runs[i] };
      run.a = Math.max(run.a, run.z - budget); // a long run: its last part
      chosen.unshift(run);
      budget -= run.z - run.a;
    }
    const total = chosen.reduce((n, x) => n + (x.z - x.a), 0);
    let done = 0;
    const { hearNotes } = await import("./pitch.js");
    const heard = [], soft = [];
    say(quiet ? "Checking the notes you played…" : "Getting the note listener ready…");
    const startedAt = performance.now();
    for (const run of chosen) {
      const s0 = Math.max(0, Math.floor((run.a - 0.5 - R.startTime) * R.rate));
      const s1 = Math.min(R.samples.length, Math.ceil((run.z + 0.5 - R.startTime) * R.rate));
      if (s1 <= s0) continue;
      const got = await hearNotes(R.samples.subarray(s0, s1), R.rate, {
        onProgress: (p) => say(`Listening for missed and wrong notes… ${Math.round((100 * (done + p * (run.z - run.a))) / Math.max(1, total))}%`),
        stop: () => job.stop,
      });
      if (!got || job.stop) return; // stopped: Follow or Teach started
      done += run.z - run.a;
      for (const n of got.notes) heard.push({ ...n, t: n.t + s0 / R.rate + R.startTime });
      for (const n of got.soft) soft.push({ ...n, t: n.t + s0 / R.rate + R.startTime });
    }
    if (total > 20) try { localStorage.setItem("pt-note-speed", String(total / ((performance.now() - startedAt) / 1000))); } catch {}
    const score = keepHand(scoreAsFollowed(sec), r.hand);
    const expected = expectedNotes(r.bars.filter((b) => hasSound(b.t0) && b.t0 >= (chosen[0] ? chosen[0].a - 0.01 : 0)), score.measures);
    r.noteInput = { expected, heard, soft };
    const ignore = new Set(((await loadLesson(`${r.key}|ignore`)) || {}).notes || []);
    r.notecheck = checkNotes(expected, heard, undefined, soft, ignore);
    keepNoteCheck(r);
    say(null);
    renderReport();
    drawOverlay();
  } catch (err) {
    say(null);
    if (!job.stop) toast(`Couldn’t check the notes: ${err.message || err}`, 3200);
    if (btn) btn.disabled = false;
    return;
  } finally {
    noteJob = null;
  }
  // (after the check: it may have to wait for the end of the next session)
  if (r.hand === "both" && !r.partner) await correctFromPlaying(r).catch(() => {});
}

// The sheet music as it is followed: the ticked parts, bars mended to the printed counts, corrections made (the same
// measure numbers as the follower's lesson)
// whether bars split or joined by the reader are mended to the counts printed on the pages
const mendsBars = (o) => !!o.printedCounts && !(o.pageStarts && o.pageStarts.length) && (o.firstPage || 1) === 1;
function scoreAsFollowed(sec, all = false, asRead = false) {
  const o = asRead ? { ...sec.options, fixes: null, clefs: null } : sec.options || {};
  let score = keepParts(readScore(sec.scoreFile), all ? null : o.parts);
  if (mendsBars(o)) {
    const counts = { ...o.printedCounts }, ms = score.measures;
    const q = ms.map((m) => m.quarters).sort((a, b) => a - b), usual = q[q.length >> 1] || 4;
    if (counts[1] && ms.length && ms[0].quarters < 0.75 * usual) counts[1]++;
    score = repairBars(score, counts).score;
  }
  if (o.clefs && o.clefs.length) score = applyClefs(score, o.clefs);
  return fitMeters(o.fixes && o.fixes.length ? applyCorrections(score, o.fixes) : score).score;
}

// Correcting the reading from the pianist's playing (engine/autocorrect.js): each note check adds evidence; a note is
// corrected only when it came out the same way every time, in 3 passes or more on 2 days or more
async function correctFromPlaying(r) {
  if (!settings.learn || !r.notecheck || !r.sec) return;
  const key = r.key, d = new Date(r.date);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const kept = (await loadLesson(`${key}|evidence`).catch(() => null)) || {};
  const evidence = addEvidence(kept.evidence || {}, r.notecheck, { session: String(r.date), day });
  await saveLesson(`${key}|evidence`, { evidence, scoreTag: r.sec.taughtAt });
  const sec = scoreSectionOf();
  if (!sec || state.key !== key || mode !== "idle") return;
  const old = (sec.options && sec.options.fixes) || [];
  const fixes = corrections(evidence);
  const fresh = fixes.filter((f) => !old.some((o) => o.measure === f.measure && o.beat === f.beat && o.midi === f.midi));
  if (!fresh.length) return;
  if (!(await addScore(sec.scoreFile, sec.name, { ...sec.options, fixes: [...old, ...fresh], quiet: true, keepLearned: true, readByApp: sec.readByApp, from: sec })) || state.key !== key) return;
  const bars = [...new Set(fresh.map((f) => barName(sec, f.measure)))];
  toast(`Corrected ${plural(fresh.length, "note")} the reader misread (bar ${bars.join(", ")}): you played ${fresh.length > 1 ? "them" : "it"} the same way every time, on different days.`, 6000);
}

// The check's results go with the session's summary, for the practice journal's "notes over time"
function keepNoteCheck(r) {
  const nc = r.notecheck;
  const notes = { checked: nc.checked, missed: nc.missed, wrong: nc.wrong, byMeasure: [...nc.byMeasure].map(([m, v]) => [m, v.missed + v.wrong, v.total]) };
  loadLesson(`${r.key}|practice`).then((old) => {
    const sessions = (old && old.sessions) || [];
    const s = sessions.find((x) => x.date === r.date);
    if (!s) return null;
    s.notes = notes;
    return saveLesson(`${r.key}|practice`, { sessions });
  }).catch(() => {});
}
// "Not in my music": the sheet music reader added notes the pianist's edition doesn't have; leave them out from now on
async function ignoreNotes(r, list) {
  const key = `${r.key}|ignore`;
  const old = ((await loadLesson(key)) || {}).notes || [];
  const set = new Set([...old, ...list.map((x) => `${x.measure}|${x.midi}`)]);
  await saveLesson(key, { notes: [...set] }).catch(() => {});
  const { expected, heard, soft } = r.noteInput;
  r.notecheck = checkNotes(expected, heard, undefined, soft, set);
  keepNoteCheck(r);
  renderReport();
  drawOverlay();
  toast(`Left out from now on: ${[...new Set(list.map((x) => noteName(x.midi)))].join(", ")} in bar ${barName(r.sec, list[0].measure)}`, 2600);
}

/* ---------- Share with a teacher ---------- */
$("shareMarked").addEventListener("click", async () => {
  if (!state.pdf) return;
  try {
    const bytes = await markedPdf(state.pdf, (ctx, n, w, h) => marks.drawPageInto(ctx, n, w, h), (n, t) => setStatus(`Making the PDF: page ${n} of ${t}…`));
    setStatus(null);
    await shareFile(bytes, `${fileName.textContent} (with markings).pdf`, "application/pdf");
  } catch (err) {
    setStatus(null);
    toast(`Couldn’t make the PDF: ${err.message || err}`, 3000);
  }
});
$("sendPiece").addEventListener("click", async () => {
  if (!(await listMeta()).some((m) => m.key === state.key)) { toast("Open the piece from the Library first", 2500); return; }
  sendMusic(fileName.textContent, { keys: [state.key] });
});
$("shareRecording").addEventListener("click", async () => {
  if (!lastRecording) return;
  const day = new Date().toISOString().slice(0, 10);
  await shareFile(wavFile(lastRecording.samples, lastRecording.rate), `${fileName.textContent} practice ${day}.wav`, "audio/wav");
});

/* ---------- Offline: the app keeps itself on the iPad (see sw.js) ---------- */
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) { // (started in index.html)
  navigator.serviceWorker.ready.then(async () => {
    const keys = await caches.keys();
    if (keys.some((k) => k.startsWith("page-turner"))) $("offlineNote").hidden = false;
  }).catch(() => {});
}

/* ---------- Microphone check and note display ---------- */
const hearing = new Hearing();
const earKeys = $("earKeys"), earHeard = $("earHeard"), earLevel = $("earLevel"), earNote = $("earNote");
const keyBars = NOTE_NAMES.map((name, i) => {
  const col = document.createElement("div");
  col.className = BLACK_KEYS.has(i) ? "key-col black" : "key-col";
  col.innerHTML = `<div class="bar"><i></i></div><div class="name">${name}</div>`;
  earKeys.append(col);
  return { col, fill: col.querySelector("i") };
});

function drawEar(h) {
  keyBars.forEach(({ col, fill }, q) => {
    fill.style.transform = `scaleY(${Math.min(1, h.level[q]).toFixed(3)})`;
    col.classList.toggle("on", h.heard.includes(q));
  });
  earHeard.textContent = h.quiet ? "quiet" : h.heard.length ? h.heard.map((q) => NOTE_NAMES[q]).join(" · ") : "…";
  const loud = h.quiet ? 0 : Math.max(...h.level);
  earLevel.style.width = `${(loud * 100).toFixed(0)}%`;
}

function clearEar() {
  keyBars.forEach(({ col, fill }) => { fill.style.transform = "scaleY(0)"; col.classList.remove("on"); });
  earHeard.textContent = "the microphone is off";
  earLevel.style.width = "0";
}

function showMicProblem(err) {
  const name = err && err.name;
  let text = "The microphone couldn’t start. Reload the page and try again.";
  if (name === "NotAllowedError" || name === "SecurityError") {
    text = "Microphone access is off for this page. In Safari, tap the aA button in the address bar, choose Website Settings, set Microphone to Allow, then reload the page.";
  } else if (name === "NotFoundError" || name === "OverconstrainedError") text = "No microphone was found on this device.";
  else if (name === "NotReadableError") text = "Another app is using the microphone. Close it, then try again.";
  else if (name === "NotSupportedError") text = "This page can’t reach the microphone here. Open the app at its own web address in Safari.";
  if (NATIVE && (name === "NotAllowedError" || name === "SecurityError")) text = "Microphone access is off for ScoreAtlas. Open Settings on the Home Screen, tap ScoreAtlas, and turn on Microphone.";
  earNote.textContent = text;
  earNote.hidden = false;
  openPanel("helpPanel");
  $("micCheck").open = true;
  $("micCheck").scrollIntoView({ block: "nearest" });
  clearEar();
}

micBtn.addEventListener("click", async () => {
  earNote.hidden = true;
  if (micCheck) {
    micCheck = false;
    releaseMic();
    if (!mic.running) clearEar();
    updateButtons();
    return;
  }
  micCheck = true;
  updateButtons();
  try {
    await startMic();
  } catch (err) {
    micCheck = false;
    updateButtons();
    showMicProblem(err);
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  if (mode === "follow") return pauseFollow();
  if (mode === "teach") toast("Teaching stopped because the app went into the background.", 4000);
  micCheck = false;
  stopMode();
  if (mic.running) stopMic();
  clearEar();
  updateButtons();
});

/* ---------- Pedal and keyboard ---------- */
const NEXT = new Set(["ArrowRight", "ArrowDown", "PageDown", " ", "Spacebar", "Enter"]);
const PREV = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);
const KEY_NAMES = {
  ArrowRight: "Right arrow", ArrowLeft: "Left arrow", ArrowDown: "Down arrow", ArrowUp: "Up arrow",
  PageDown: "Page Down", PageUp: "Page Up", " ": "Space", Spacebar: "Space", Enter: "Enter",
};
const seen = [];

function keyLabel(e) {
  if (KEY_NAMES[e.key]) return KEY_NAMES[e.key];
  if (e.key && e.key.length === 1) return e.key.toUpperCase();
  if (e.key && e.key !== "Unidentified") return e.key;
  return e.code || "Unknown key";
}

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (["Tab", "Shift", "Escape"].includes(e.key)) return;
  // typing in any box that takes text (a password, a number, a search...) is never a pedal press
  if (e.target instanceof Element && e.target.closest("textarea, [contenteditable=true], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=color])")) return;
  const onControl = e.target instanceof Element && e.target.closest("button, input, a");
  if (onControl && (e.key === " " || e.key === "Enter")) return; // keep buttons usable from a keyboard
  e.preventDefault();
  if (e.repeat) return;
  const label = keyLabel(e);
  if (!seen.includes(label)) {
    seen.push(label);
    keysSeen.textContent = seen.join(", ");
  }
  keepAwake();
  if (NEXT.has(e.key)) turnAside(1);
  else if (PREV.has(e.key)) turnAside(-1);
});

/* ---------- The controls step aside while playing, and the page comes forward ---------- */
let quiet = false, quietTimer = 0;
// room for the controls showing now: the page steps back so they never cover the music
function fitStage(moving = false) {
  const { k, dx, dy } = fitOf(sheet.offsetWidth, sheet.offsetHeight);
  stage.classList.toggle("moving", moving);
  stage.style.transform = k < 1 || dx || dy ? `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${k.toFixed(4)})` : "";
}
// what the controls showing now cover, at the top, bottom, left and right
function covered() {
  const gap = 8, c = { t: 0, b: 0, l: 0, r: 0 };
  if (marks.markMode) {
    const dock = markBar.dataset.dock, across = markBar.offsetWidth + 2 * gap, down = markBar.offsetHeight - $("stampRow").offsetHeight - $("digitRow").offsetHeight + 2 * gap; // (the page stays put when the stamps or fingers open)
    if (dock === "left") c.l = across; else if (dock === "right") c.r = across; else if (dock === "bottom") c.b = down; else c.t = down;
  } else if (!quiet && !locked) {
    c.t = rail.offsetTop + rail.offsetHeight + gap - stage.offsetTop;
    c.b = stand.clientHeight - player.offsetTop + gap;
  }
  return c;
}
// how a sheet w wide and h high is made smaller and moved, to be clear of whatever shows
function fitOf(w, h) {
  const W = stage.clientWidth, H = stage.clientHeight, { t, b, l, r } = zoom.z <= 1.01 && w && h ? covered() : { t: 0, b: 0, l: 0, r: 0 };
  const k = Math.min(1, (W - l - r) / w, (H - t - b) / h);
  // only as far as it takes: a page with room to spare stays in the middle
  const dx = Math.max(l - (W - w * k) / 2, Math.min(0, (W - w * k) / 2 - r)), dy = Math.max(t - (H - h * k) / 2, Math.min(0, (H - h * k) / 2 - b));
  return { k, dx, dy };
}
function setQuiet(on) {
  clearTimeout(quietTimer);
  on = on && !!state.pdf;
  if (on === quiet) return;
  const end = !wide ? 0 : zoom.y > zoomRoom().my - 2 ? Infinity : zoom.y < 2 - zoomRoom().my ? -Infinity : 0; // (at the page's top or bottom: it stays there)
  quiet = on;
  if (on) closePanels();
  // following: the player folds up into its dot in the corner, and unfolds from it
  const folds = document.body.classList.contains("live") && !calm() && getComputedStyle(player).opacity > .5;
  morph(folds && player, () => { document.body.classList.toggle("quiet", on); fitStage(true); if (wide) glideTo(end || zoom.y); });
}
const panelOpen = () => !!document.querySelector(".panel:not([hidden]), .view-menu:not([hidden]), .goto-menu:not([hidden]), .tour:not([hidden])");
// after a page turn, or a moment into following (automated tests keep the controls unless they ask)
const keepControls = () => { try { return view.keep || (navigator.webdriver && localStorage.getItem("pt-test-quiet") !== "1"); } catch { return view.keep; } };
function stepAside(wait = 0) {
  clearTimeout(quietTimer);
  if (paused || keepControls()) return;
  quietTimer = setTimeout(() => {
    if (hear || mode === "replay") return;
    if (panelOpen() || pager?.drag) { if (mode === "follow" || mode === "teach") stepAside(2500); return; }
    setQuiet(true);
  }, wait);
}
// while following they leave again by themselves
for (const el of [rail, player]) el.addEventListener("pointerup", () => { if (mode === "follow" && !quiet) stepAside(5000); });
window.addEventListener("keydown", (e) => { if (e.key === "Tab") setQuiet(false); }, true);
window.addEventListener("pointermove", (e) => { if (quiet && e.pointerType === "mouse" && !e.buttons && (e.movementX || e.movementY) && (e.clientY < 60 || e.clientY > window.innerHeight - 60)) setQuiet(false); });

/* ---------- Pinch to zoom (two fingers; one finger moves the page around while zoomed in) ---------- */
function applyZoom() {
  const on = zoom.z > 1.01;
  sheet.style.transform = on ? `translate(${zoom.x.toFixed(1)}px, ${zoom.y.toFixed(1)}px) scale(${zoom.z.toFixed(3)})` : "";
  sheet.classList.toggle("zoomed", on);
  $("zoomChip").hidden = wide || !(on || byHand);
  if (on !== sheet.classList.contains("was-zoomed")) { sheet.classList.toggle("was-zoomed", on); if (on && !wide && !keepControls() && !panelOpen() && !marks.markMode) setQuiet(true); fitStage(); }
  $("zoomText").textContent = `${Math.round(zoom.z * 100)}%`;
  pager?.update();
  if (marks.selected) placeMarkEdit();
}
// keep the zoomed music covering the screen (no empty space past its edges)
const zoomRoom = () => ({ mx: Math.max(0, (zoom.z * sheet.offsetWidth - stage.clientWidth) / 2), my: Math.max(0, (zoom.z * sheet.offsetHeight - stage.clientHeight) / 2) });
function clampZoom() {
  const { mx, my } = zoomRoom(), { t, b, l, r } = wide ? covered() : { t: 0, b: 0, l: 0, r: 0 };
  zoom.x = Math.max(-mx - r, Math.min(mx + l, zoom.x));
  zoom.y = Math.max(-my - b, Math.min(my + t, zoom.y));
}
// the middle of the music when not zoomed (zooming is around it)
const sheetCenter = () => { const r = stand.getBoundingClientRect(); return { x: r.left + sheet.offsetLeft + sheet.offsetWidth / 2, y: r.top + stage.offsetTop + sheet.offsetTop + sheet.offsetHeight / 2 }; };
// zoom to z keeping the point (fx, fy) of the screen where it was, starting from (z0, x0, y0) with that point at (f0x, f0y)
function zoomTo(z, fx, fy, from = { z: zoom.z, x: zoom.x, y: zoom.y, fx, fy }) {
  if (wide && pinch && Math.abs(z / from.z - 1) < 0.08) z = from.z; // (two fingers that only move it)
  else { if (lowScreen()) { byHand = true; wide = false; } z = Math.max(1, Math.min(ZOOM_MAX, z)); }
  sheet.classList.remove("gliding");
  const c = sheetCenter(), k = z / from.z;
  zoom.z = z;
  zoom.x = fx - c.x - k * (from.fx - c.x - from.x);
  zoom.y = fy - c.y - k * (from.fy - c.y - from.y);
  if (z <= 1.01) { zoom.z = 1; zoom.x = 0; zoom.y = 0; }
  clampZoom();
  applyZoom();
  sharpenLater();
}
// once the fingers stop: draw the pages again at a resolution fit for the zoom
let sharpenTimer = 0;
function sharpenLater() {
  clearTimeout(sharpenTimer);
  sharpenTimer = setTimeout(() => {
    if (wide) return;
    const z = zoom.z, res = z <= 1.05 ? 1 : z <= 1.6 ? 1.5 : z <= 2.2 ? 2 : z <= 3.2 ? 3 : 4;
    if (res === zoom.res) return;
    zoom.res = res;
    state.layout = layoutKey();
    show(state.page, { half: view.half });
  }, 300);
}
function resetZoom() { if (byHand) { byHand = false; show(state.page); return; } zoom.z = 1; zoom.x = 0; zoom.y = 0; applyZoom(); sharpenLater(); }
$("zoomReset").addEventListener("click", () => { resetZoom(); backToMusic(); });
const touches = new Map();
let pinch = null, panning = null;
const isControl = (e) => e.target.closest && e.target.closest("button, input, label, textarea, select, .floatbar, .unlock, .modebar, .note-input, .mark-edit, .pager");
stand.addEventListener("pointerdown", (e) => {
  if (isControl(e) || e.pointerType === "pen") return; // the Pencil writes; fingers zoom
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2 && !locked) {
    const [a, b] = [...touches.values()];
    marks.cancelActive(); // in Mark mode the first finger may have begun a stroke: it was the start of a pinch
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, from: { z: zoom.z, x: zoom.x, y: zoom.y, fx: (a.x + b.x) / 2, fy: (a.y + b.y) / 2 } };
    // in Mark mode, two fingers around (or one on) a text note, stamp, finger number or a picked stroke resize and turn it
    const item = marks.markMode && $("noteInput").hidden && (marks.sizedAt((a.x + b.x) / 2, (a.y + b.y) / 2) || marks.sizedAt(a.x, a.y));
    if (item) { pinch.resize = true; pinch.a0 = Math.atan2(b.y - a.y, b.x - a.x); marks.startResize(item); }
    if (down) letGo(down); // not a tap or a swipe
    down = null;
    settlePull();
    panning = null;
  } else if (touches.size === 1 && zoom.z > 1.01 && !locked && (!marks.markMode || marks.tool.kind === "move")) {
    // one finger moves the zoomed page around (in Mark mode, with Move, when it isn't on a marking)
    sheet.classList.remove("gliding");
    panning = { x: e.clientX, y: e.clientY, x0: zoom.x, y0: zoom.y, v: 0, at: e.timeStamp };
  }
}, true);
stand.addEventListener("pointermove", (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pinch.resize && touches.size >= 2) {
    const [a, b] = [...touches.values()];
    let turn = ((Math.atan2(b.y - a.y, b.x - a.x) - pinch.a0) * 180) / Math.PI; // two fingers twisting turn it too
    turn = ((turn + 540) % 360) - 180;
    marks.resizeTo(Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, Math.abs(turn) < 2 ? 0 : turn);
  } else if (pinch && touches.size >= 2) {
    const [a, b] = [...touches.values()];
    zoomTo(pinch.from.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), (a.x + b.x) / 2, (a.y + b.y) / 2, pinch.from);
  } else if (panning && touches.size === 1 && !(marks.active && marks.active.move)) {
    const y = panning.y0 + (e.clientY - panning.y); panning.v = (y - zoom.y) / Math.max(1, e.timeStamp - panning.at); panning.at = e.timeStamp;
    zoom.x = panning.x0 + (e.clientX - panning.x);
    zoom.y = y;
    clampZoom();
    applyZoom();
  }
}, true);
const lift = (e) => {
  touches.delete(e.pointerId);
  if (touches.size < 2 && pinch && pinch.resize) marks.endResize();
  if (touches.size < 2) pinch = null;
  if (!touches.size) {
    if (panning && wide) {
      const dx = Math.abs(e.clientX - panning.x), dy = Math.abs(e.clientY - panning.y);
      if (dx > 1.5 * dy || Math.max(dx, dy) < 14) { zoom.y = panning.y0; applyZoom(); } // (a tap, or a swipe to the side: a turn, from where the page was)
      else if (e.timeStamp - panning.at < 60 && Math.abs(panning.v) > 0.3) glideTo(zoom.y + panning.v * 220); // (a flick goes on a little)
    }
    panning = null;
  }
};
stand.addEventListener("pointerup", lift, true);
stand.addEventListener("pointercancel", lift, true);
// a trackpad pinch (or Ctrl and the scroll wheel) on a computer
stand.addEventListener("wheel", (e) => {
  if (!e.ctrlKey || locked) return;
  e.preventDefault();
  zoomTo(zoom.z * Math.exp(-e.deltaY / 150), e.clientX, e.clientY);
}, { passive: false });

/* ---------- An iPhone held sideways ---------- */
// The whole page would be as small as a stamp there. So it is as wide as the screen (`wide`), a turn (tap, swipe, pedal) goes on
// to the lines that didn't show yet and after the last ones to the next page, and the line that is played comes to the top, the
// next one below it. Zoomed by the pianist (`byHand`) it stays like that until the zoom button is tapped or the iPhone turned
function lowScreen() { return stage.clientHeight < 480 && stage.clientWidth > 1.4 * stage.clientHeight && !isTwoUp(); }
// how wide a page may be, its music from ink.x0 to ink.x1: as wide as the screen, but no notes under the camera's island
function wideFor(ink) {
  const half = stage.clientWidth / 2, css = getComputedStyle(document.documentElement), [l, r] = ["--left", "--right"].map((k) => parseFloat(css.getPropertyValue(k)) || 0);
  return Math.min(2 * half, (half - l) / Math.max(0.1, 0.5 - ink.x0), (half - r) / Math.max(0.1, ink.x1 - 0.5));
}
sheet.addEventListener("transitionend", (e) => { if (e.target === sheet && marks.selected) placeMarkEdit(); });
function glideTo(y) { sheet.classList.toggle("gliding", !calm()); zoom.y = y; clampZoom(); applyZoom(); }
// the lines of music on the page showing, [top, bottom] in parts of its height (a crooked scan's bars each have a top of their own)
function linesHere() {
  const at = shown[0], out = [];
  for (const b of (scoreSectionOf()?.layout || []).filter((b) => b && at && b.page === at.page).sort((a, z) => a.y0 - z.y0)) {
    const y0 = shownY(at.canvas, b.y0), y1 = shownY(at.canvas, b.y1), l = out[out.length - 1];
    if (l && y0 < (l[0] + l[1]) / 2) l[1] = Math.max(l[1], y1); else out.push([y0, y1]);
  }
  return out;
}
const above = ([y0, y1]) => y0 - 0.12 * (y1 - y0); // (a little air over a line)
// what of the page shows, from `top` on and `see` of it (in parts of its height), and a way to bring another spot to the top
function viewHere() {
  const H = sheet.offsetHeight * zoom.z, S = stage.clientHeight, { t, b } = covered();
  return { top: (t - S / 2 + H / 2 - zoom.y) / H, see: (S - t - b) / H, to: (y) => glideTo(t - S / 2 + H / 2 - y * H) };
}
// true: there was more of this page to show, and now it does. Nothing is passed over: a line that is taller than the screen is seen
// in parts, and what is printed below the last line that was read is shown too (a footer isn't)
function moveOn(step) {
  const { top, see, to } = viewHere(), lines = linesHere(), last = lines[lines.length - 1], { y0: starts, y1: ends } = view.crop || !inkHere ? FULL : inkHere, end = last && ends - last[1] < 0.6 * (last[1] - last[0]) ? last[1] : ends;
  if (step > 0 ? top + see > end - 0.01 : top < Math.max(0.01, starts)) return false;
  if (step > 0) { const cut = lines.find((l) => l[1] > top + see + 0.005), y = cut ? above(cut) : 0; to(y > top + 0.02 ? Math.min(y, top + 0.95 * see) : top + 0.8 * see); }
  else { const line = lines.find((l) => above(l) >= top - see && l[0] < top); to(Math.max(starts - 0.015, line ? above(line) : top - 0.8 * see)); }
  return true;
}
// the line with this bar comes to the top, once: moved by the pianist, the page stays until the next line
function keepInView(box, now = false) {
  if (!wide || marks.markMode || panning || pinch || !shown[0] || box.page !== shown[0].page) return;
  const y = shownY(shown[0].canvas, (box.y0 + box.y1) / 2), line = linesHere().find((l) => y < l[1]);
  if (!line || (!now && Math.abs(line[0] - lineAt) < 1e-6)) return;
  if (!now) lineAt = line[0]; // (shown by hand or by a loop: the follower, still on its old line, doesn't take it back)
  viewHere().to(above(line));
}

/* ---------- Taps and swipes ---------- */
// menus and panels that a tap on the music closes (History and Trouble spots stay: they are read beside the page)
const LIGHT = ["viewMenu", "practiceMenu", "gotoMenu", "card", "settingsPanel", "helpPanel"];
// a page turned from the music itself (not with the player's arrows): the controls step aside
function turnAside(step) { turn(step); stepAside(); }
let down = null;
const letGo = (d) => { clearTimeout(d.hold); d.hold = 0; if (!d.held) d.mark?.remove(); };
// A bar that is pressed fills up while it is held: at the end Follow is told "I'm here"
function markHold(x, y) {
  const sec = scoreSectionOf(), box = sec?.layout[barAt(x, y)], at = entryFor(box);
  if (!at || (mode === "idle" && hands !== "both")) return null;
  const el = document.createElement("div"); el.className = "hold-mark"; placeOnPage(el, box, at.canvas); sheet.append(el);
  return el;
}
// The page goes with the finger: forward it is pulled off the next one, which lies there already; back, the one before comes in
// over it. At the end of the piece it gives a little and goes back.
let pull = null; // { step, under: the neighbor on its way in, end: there is none, far: how far it goes, x: how far it is, v: how fast (px of the stage, a millisecond) }
function startPull(step) {
  const two = isTwoUp(), to = (two ? spreadStart(state.page) : state.page) + step * (two ? 2 : 1), pages = [to, to + 1].slice(0, two ? 2 : 1).filter((p) => p >= 1 && p <= state.count);
  if (!settings.tapTurns || calm() || zoom.z > 1.01 || marks.markMode || loopPick || (view.halfTurns && !two) || shown[0]?.page !== (two ? spreadStart(state.page) : state.page)) return; // (another page is still being drawn)
  const r = sheet.getBoundingClientRect(), k = r.width / sheet.offsetWidth, mine = pull = { step, k, end: !pages.length, far: (r.right - stand.getBoundingClientRect().left + 24) / k, x: 0, v: 0, t: 0 };
  Promise.all(pages.map(render)).then((drawn) => {
    if (pull !== mine || mine.end) return;
    const under = mine.under = document.createElement("div");
    under.className = `under${two ? " two-up" : ""}${view.darkPages ? " dark-pages" : ""}`; under.setAttribute("aria-hidden", "true");
    under.append(...pages.map((p, i) => pageUnit(p, drawn[i])));
    if (step > 0) sheet.before(under); else sheet.after(under);
    placePull();
  }, () => {});
}
function placePull() {
  const { step, end, under, far, x } = pull;
  sheet.style.translate = `${end ? band(x, far) : step > 0 ? Math.min(0, x) : 0}px`;
  if (under && step < 0) under.style.translate = `${Math.min(0, x - far)}px`;
}
// The page that was pulled is put back as if nothing had moved; what is told: how far it was, if it is to go on from there (show)
function dropPull() {
  const p = pull; pull = null;
  if (!p) return null;
  p.under?.remove(); sheet.style.translate = "";
  return p.go ? p : null;
}
// Let go before it was a turn: back it goes
function settlePull() {
  if (!pull) return;
  const { under, step, far, x } = pull, was = sheet.style.translate, how = { duration: 320, easing: "cubic-bezier(.32, .72, 0, 1)" };
  pull.under = null; dropPull();
  sheet.animate({ translate: [was, "0px"] }, how);
  if (under) under.animate({ translate: step < 0 ? [`${Math.min(0, x - far)}px`, `${-far}px`] : ["0px", "0px"] }, how).finished.finally(() => under.remove());
}
stand.addEventListener("pointerdown", (e) => {
  if (pull && !pull.go) { letGo(down); settlePull(); } // (a second finger, or the Pencil: the page that was pulled goes back)
  if (e.button > 0 || locked) return;
  if (e.target.closest && e.target.closest("button, input, label, .markbar, .mark-edit, .replaybar, .unlock, .modebar, .pager")) { down = null; return; } // controls over the music
  if (pinch || touches.size > 1) { down = null; return; } // two fingers: a pinch
  down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, page: state.page, dismiss: LIGHT.some((id) => !$(id).hidden) };
  // press and hold a bar: "I'm here" (not while marking, picking a loop, or zoomed in and moving the page)
  if ((mode === "follow" || mode === "idle") && !marks.markMode && !loopPick && scoreSectionOf()) {
    const d = down;
    d.hold = setTimeout(() => { // (a tap is over before this)
      if (down !== d || pinch || touches.size > 1) return;
      d.mark = markHold(d.x, d.y);
      d.hold = setTimeout(() => {
        if (down !== d || pinch || touches.size > 1) return d.mark?.remove();
        d.held = true;
        d.mark?.classList.add("done"); setTimeout(() => d.mark?.remove(), 400);
        holdBar(d.x, d.y);
      }, 350);
    }, 150);
  }
  stand.focus({ preventScroll: true });
  keepAwake();
});
stand.addEventListener("pointermove", (e) => {
  if (!down || e.pointerId !== down.id || down.held) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (Math.hypot(dx, dy) < 14 && !down.pulled) return;
  letGo(down);
  if (!down.pulled && Math.abs(dx) > 1.5 * Math.abs(dy)) { startPull(dx < 0 ? 1 : -1); if (pull) { down.pulled = dx; stand.setPointerCapture(e.pointerId); } }
  if (!pull || !down.pulled) return;
  const x = (dx - down.pulled) / pull.k; // (from where it began: the page doesn't jump to the finger)
  pull.v = (x - pull.x) / Math.max(1, e.timeStamp - pull.t); pull.x = x; pull.t = e.timeStamp;
  placePull();
});
stand.addEventListener("pointerup", (e) => {
  if (!down || e.pointerId !== down.id) return;
  letGo(down);
  if (down.held) { down = null; return; } // that was "I'm here", not a tap
  const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t, { dismiss, pulled, page } = down;
  down = null;
  if (pulled) { // the page is on its way: it goes on, or back (a quick flick is enough)
    if (!pull) return; // (the app turned the page meanwhile)
    if (page !== state.page) return settlePull(); // (... or is about to)
    if (e.timeStamp - pull.t > 80) pull.v = 0;
    const { step, end } = pull, go = -step * (dx + pull.v * pull.k * 120) > 40;
    if (go && !end) { pull.go = true; return turnAside(step); }
    settlePull();
    if (go) turnAside(step); // ("Last page", or the next piece of the setlist)
    return;
  }
  if (zoom.z > 1.01 && Math.hypot(dx, dy) >= 14 && !(wide && Math.abs(dx) > 1.5 * Math.abs(dy))) return; // moving the zoomed page, not a swipe
  if (marks.markMode && !loopPick) return; // while marking, a touch on the music never turns the page
  const tap = Math.hypot(dx, dy) < 14 && dt < 600;
  if (tap && loopPick) return pickLoopBar(e.clientX, e.clientY);
  if (tap && dismiss) return closePanels();
  // the sides turn the page, the middle shows or hides the controls (everywhere, when taps don't turn pages)
  const across = (e.clientX - stand.getBoundingClientRect().left) / stand.clientWidth;
  if (tap && (!settings.tapTurns || (across >= 1 / 3 && across <= 0.6))) { setQuiet(!quiet); if (mode === "follow" && !quiet) stepAside(5000); return; }
  if (!settings.tapTurns) return;
  if (tap) return turnAside(across < 1 / 3 ? -1 : 1);
  if (page === state.page && Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) turnAside(dx < 0 ? 1 : -1); // (not when the pedal or Follow turned it meanwhile)
});
stand.addEventListener("pointercancel", () => { if (down) letGo(down); down = null; settlePull(); });

/* ---------- Buttons ---------- */
function backToMusic() { stand.focus({ preventScroll: true }); }
$("prevBtn").addEventListener("click", () => { turn(-1); backToMusic(); });
$("nextBtn").addEventListener("click", () => { turn(1); backToMusic(); });
$("libraryBtn").addEventListener("click", async () => {
  closePanels("library");
  const page = shown.length && shown[0].y1 === 1 && zoom.z <= 1.01 && !calm() ? shown[0] : null, from = page && page.canvas.getBoundingClientRect(), key = state.key;
  await library.open();
  if (page && page.canvas.width && library.isOpen) goingHome(page.canvas, from, key);
});
// Only one panel at a time (and the View menu closes too)
function closePanels(except) {
  for (const id of ["settingsPanel", "helpPanel", "troublePanel"]) if (except !== id) $(id).hidden = true;
  if (except !== "pages" && pageEditor.isOpen) pageEditor.close();
  practiceMenu.hidden = true;
  $("practiceBtn").setAttribute("aria-expanded", "false");
  $("viewBtn").setAttribute("aria-expanded", "false");
  if ($("gotoMenu")) $("gotoMenu").hidden = true;
  if (except !== "card" && !card.hidden) { card.hidden = true; helpBtn.setAttribute("aria-expanded", "false"); }
  if (except !== "report" && !reportPanel.hidden) { reportPanel.hidden = true; drawOverlay(); }
  if (except !== "library" && library.isOpen) library.close();
  viewMenu.hidden = true;
}
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("readAsk").hidden) $("readNo").click();
  else if (!$("barsAsk").hidden) $("barsLater").click();
  else if (!$("noteInput").hidden) closeNoteInput();
  else if (!practiceMenu.hidden) practiceMenu.hidden = true;
  else if (!viewMenu.hidden) viewMenu.hidden = true;
  else if (pageEditor.isOpen) pageEditor.close();
  else if (!$("troublePanel").hidden) $("troublePanel").hidden = true;
  else if (!$("tour").hidden) endTour();
  else if (!$("whatsNew").hidden) endWhatsNew();
  else if (!$("settingsPanel").hidden) $("settingsPanel").hidden = true;
  else if (!$("helpPanel").hidden) $("helpPanel").hidden = true;
  else if (!$("gotoMenu").hidden) $("gotoMenu").hidden = true;
  else if (library.isOpen) library.close();
  else if (!reportPanel.hidden) setReport(false);
  else if (marks.markMode) setMarkMode(false);
  else if (!card.hidden) setCard(false);
});
fileInput.addEventListener("change", async () => {
  const files = [...(fileInput.files || [])];
  fileInput.value = "";
  backToMusic();
  if (files.length) await addFiles(files);
});
function setCard(open) {
  if (open) { closePanels("card"); updateButtons(); }
  card.hidden = !open;
  helpBtn.setAttribute("aria-expanded", String(open));
}
$("cardClose").addEventListener("click", () => { setCard(false); backToMusic(); });
helpBtn.addEventListener("click", () => setCard(card.hidden));

/* ---------- Keep the screen on while the music is up ---------- */
let wakeLock = null;
const awakeNow = () => !!settings.awake || !!(scanner && scanner.isOpen);
async function keepAwake() {
  if (NATIVE) { native({ keepAwake: awakeNow() }); return; } // the App Store app keeps the screen on itself
  if (!awakeNow()) { if (wakeLock) wakeLock.release().catch(() => {}); wakeLock = null; return; }
  if (wakeLock || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
    if (!awakeNow()) keepAwake(); // (closed meanwhile)
  } catch { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

// First launch: the sample goes into the library with its sheet music, so Follow works on it straight away
// (tests skip this unless they ask for it, so they start from an empty library)
// How the bar boxes are found on the pages. Raise it when that improves: a piece whose boxes were found by an older
// version gets them found again (with its sheet music and options) the next time it's opened.
// 2 (0.6.0.3): hole punches and stamps in the margin, tilted scans, staves grouped by the line joining them.
const LAYOUT_VERSION = 5; // 3 (0.6.2): curved scans straightened, systems by their joining line, rest bars, printed bar numbers; 4 (0.8.0.3): rests found in a reading of the pianist's own two-piano PDF and in the first bar of a line, a reading with too many lines boxed by the picture; 5 (1.2): gray paper, a stray "staff" no longer splits every line
// (bar numbers typed for another edition: the numbers printed on the pages are read before any step makes the piece again: where each line starts)
async function printedFirst(key) {
  const sec = scoreSectionOf();
  if (sec && sec.scoreFile && (sec.layoutVersion || 1) < LAYOUT_VERSION && sec.options?.pageStarts?.length && mode === "idle" && state.key === key) await pageBarNumbers(key).catch(() => null);
}
async function relayout(key) {
  const sec = scoreSectionOf();
  const recal = !!(sec && sec.scoreFile && sec.voiceTag); // made with a calibration (tried in 0.8): the standard sound again
  if (!sec || !sec.scoreFile || ((sec.layoutVersion || 1) >= LAYOUT_VERSION && !recal) || mode !== "idle" || state.key !== key) return;
  if (sec.name === "warm-ups.musicxml" && !recal) return; // the sample is fixed by fixSample (and its layout was always right)
  try {
    if ((await addScore(sec.scoreFile, sec.name, { ...sec.options, quiet: true, keepLearned: true, readByApp: sec.readByApp, from: sec })) && state.key === key && JSON.stringify(scoreSectionOf()?.layout) !== JSON.stringify(sec.layout)) toast("Improved where the bars are on the pages", 2600);
  } catch { /* stays as it was */ }
}

// Sheet music added before 1.2.1 kept the bars the reader made too long: made again with them fitted to the meter
// (when that changes any bar), keeping what was learned from the pianist's playing. Version 2 (2026-12-23): the notes of
// those bars placed by where they are printed, and key signatures put right (engine/keys.js)
const METERS = 2;
async function refitMeters(key) {
  const sec = scoreSectionOf();
  if (!sec || !sec.scoreFile || (sec.meters || 0) >= METERS || mode !== "idle" || state.key !== key) return;
  try {
    const read = readScore(sec.scoreFile);
    if (!read.keysMended && !fitMeters(keepParts(read, sec.options && sec.options.parts)).fitted) { sec.meters = METERS; return; }
    if (!(await addScore(sec.scoreFile, sec.name, { ...sec.options, quiet: true, keepLearned: true, readByApp: sec.readByApp, from: sec }))) return;
    // (a key signature put right gives the reading another tag: what the learned clefs and bars rest on goes along, or the next session would take them back)
    const kept = sec.options && (sec.options.clefs || sec.options.bars || sec.options.trills) && (await loadLesson(`${key}|clefs`));
    if (kept) await saveLesson(`${key}|clefs`, { ...kept, tag: readingTag(scoreAsFollowed(sec, false, true)) });
  } catch { /* stays as it was */ }
}

// Sheet music added before 1.2.3.1 may skip passages: a reader can take an 8va line or a tuplet bracket for a first or
// second ending, and the play order used to skip bars for it (engine/score.js now ignores endings without a repeat
// sign). When the order comes out differently now, the sheet music is made again; what was learned from the pianist's
// playing is labeled with the old order's bars, so it starts afresh (the tempo learned is kept)
// (1.2.3.1, version 1). Version 2 (1.2.4): a D.S. whose segno wasn't read is no longer taken back to bar 1, and "To
// Coda" goes to the bar after the D.S. when the coda sign wasn't read (engine/score.js playOrder). Version 3 (1.2.5.2):
// endings count only when a first ending ends at a repeat sign and the next bracket follows it with a higher number, so
// a stray bracket next to a real repeat sign no longer skips bars. Version 4 (2026-12-21): a second ending read as
// another "1." still counts, and a D.S. whose segno wasn't read goes to the only start-repeat sign.
const PLAY_ORDER = 4;
async function reorder(key) {
  const sec = scoreSectionOf();
  if (!sec || !sec.scoreFile || !sec.order || (sec.endings || 0) >= PLAY_ORDER || mode !== "idle" || state.key !== key) return;
  try {
    const now = playOrder(scoreAsFollowed(sec));
    if (now.length === sec.order.length && now.every((m, i) => m === sec.order[i])) { sec.endings = PLAY_ORDER; return; }
    await addScore(sec.scoreFile, sec.name, { ...sec.options, quiet: true, readByApp: sec.readByApp, from: sec });
  } catch { /* stays as it was */ }
}

// Sheet music made with another reference sound than the app's now (engine/lref.js: the synth's, or another learned
// sound) is made again, keeping what was learned from the pianist's playing
async function resound(key) {
  const sec = scoreSectionOf();
  if (!sec || !sec.scoreFile || (sec.refSound || "synth") === soundTag(SCORE_SETTINGS) || mode !== "idle" || state.key !== key) return;
  try { await addScore(sec.scoreFile, sec.name, { ...sec.options, quiet: true, keepLearned: true, readByApp: sec.readByApp, from: sec }); }
  catch { /* stays as it was */ }
}

// Following by notes (1.2) needs the written notes in played order with their frames (section.written): sheet music
// added before 1.2 is made again, keeping what was learned from the pianist's playing
async function writtenNotes(key) {
  const sec = scoreSectionOf();
  if (!settings.notes || !sec || !sec.scoreFile || sec.written || mode !== "idle" || state.key !== key) return;
  try { await addScore(sec.scoreFile, sec.name, { ...sec.options, quiet: true, keepLearned: true, readByApp: sec.readByApp, from: sec }); }
  catch { /* follows by sound */ }
}

// The sample added by 0.5.3–0.5.4.1 came with sheet music that left out its line breaks, so its bar boxes were
// wrong: when it's opened, add the corrected sheet music again (keeping its options)
async function fixSample() {
  const sec = scoreSectionOf();
  if (!sec || sec.name !== "warm-ups.musicxml" || !sec.scoreFile || mode !== "idle") return;
  try {
    if (readScore(sec.scoreFile).measures.some((m) => m.system > 1)) return;
    const res = await fetch(SAMPLE.score);
    if (!res.ok) return;
    await addScore(new Uint8Array(await res.arrayBuffer()), "warm-ups.musicxml", { ...sec.options, quiet: true, from: sec });
  } catch { /* stays as it was */ }
}

async function addSample(pdfBytes) {
  let seeded = false;
  try { seeded = localStorage.getItem("pt-sample-added") === "1"; } catch {}
  if (navigator.webdriver) { try { if (localStorage.getItem("pt-test-sample") !== "1") return; } catch { return; } }
  if (seeded || state.lesson) return;
  try {
    const res = await fetch(SAMPLE.score);
    if (!res.ok) return;
    const xml = new Uint8Array(await res.arrayBuffer());
    await rememberPiece(`${SAMPLE.name}.pdf`, pdfBytes);
    const meta = await loadMeta(state.key);
    if (meta) { meta.name = SAMPLE.name; await putMeta(meta); }
    await addScore(xml, "warm-ups.musicxml", { quiet: true });
    if (scoreSectionOf()) { try { localStorage.setItem("pt-sample-added", "1"); } catch {} }
  } catch { /* the sample still opens, only without its sheet music */ }
}

/* ---------- Start: reopen the last piece, or the sample ---------- */
updateCounter();
updateButtons();
clearEar();
(async () => {
  const last = await loadLastFile();
  if (openToken !== 0) return; // the pianist opened a file already: leave it alone
  if (last) {
    if (await openPdf(last.bytes.slice(), last.name)) {
      // the piece left open (from before there was a library) goes into the library too
      const meta = await loadMeta(state.key);
      if (meta) fileName.textContent = meta.name;
      else rememberPiece(last.name, last.bytes);
      fixSample();
      return;
    }
    if (openToken !== 1) return; // another file was opened while this one loaded
  }
  const before = openToken; // if the pianist opens a file meanwhile, leave it alone
  try {
    const res = await fetch(SAMPLE.url);
    if (!res.ok) throw new Error(String(res.status));
    const data = new Uint8Array(await res.arrayBuffer());
    const copy = data.slice();
    if (openToken === before && (await openPdf(data, SAMPLE.name))) { await addSample(copy); fixSample(); }
  } catch {
    if (state.pdf || openToken !== before) return;
    fileName.textContent = "No PDF open";
    setStatus("Open one of your PDFs to begin.");
  }
})();
keepAwake();

window.pageTurner.started = true; // the last line: a version that breaks before it is replaced by the next at once (index.html)

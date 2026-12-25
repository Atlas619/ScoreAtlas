// Turns raw microphone samples into musical features, 50 times a second:
//  - chroma: how strongly each of the 12 note names (C, C♯ … B) is sounding, in any octave
//  - onset: which note names were just struck (useful when the sustain pedal blurs everything)
//  - sounding: whether there is music at all, judged against the room's own background noise
// The same code runs in the browser and in Node (for offline tests), so it uses no browser APIs.

import { FFT } from "./fft.js";

export const FRAME_RATE = 50; // frames per second
export const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

const MIN_MIDI = 33; // A1, 55 Hz
const MAX_MIDI = 108; // C8, 4186 Hz
const PITCHES = MAX_MIDI - MIN_MIDI + 1;

export const SETTINGS = {
  warmFrames: 25, // the first half second after the microphone starts is used to learn the room
  noiseFollow: 0.05, // while nothing is playing, how quickly the background estimate follows the room
  noiseAhead: 4, // ... by at most this many times the present moment (the last chord is still in the average: a soft one right after a loud one wasn't heard)
  noiseFall: 0.2, // while music plays, how quickly the estimate may drop to a quieter level
  noiseRiseDbPer10s: 3, // ... and how slowly it may creep up (so held notes aren't mistaken for noise)
  noiseMargin: 2.5, // a frequency must be this many times louder than the background to count
  soundMargin: 2.5, // the whole sound must be this many times louder than the background to be music ...
  minLevel: -999, // ... and it must be at least this loud (dB): in a silent room its own small sounds stood out and turned pages
  noteMargin: 12, // ... or one note this many times louder than its own background (a fan rumbles below the notes only) ...
  noteHold: 5, // ... for this many moments on end, unless it follows playing (the room's hiss jumps that high at one note by chance) ...
  noteFade: 15, // ... and at most this many dB below its loudest just now (or a chord's last echo is taken for playing)
  // A hum that starts in a pause stays level, a note is struck and dies away: while the whole sound is under this many
  // times the background, notes that stand out are the room once nothing was struck for so many moments
  noteNear: 10,
  noteSteady: 150,
  noteCalm: 50, // ... and after so many, what is between them is learned as the room again
  strikeHold: 10, // struck: a note stands out for this many moments on end, or ...
  noteStrike: 2.5, // ... gets this many times louder than it was on average
  compression: 30, // evens out loud and soft notes within a chord (phrasing, inner voices)
  onsetThreshold: 0.12, // smallest rise that counts as a new note (log10 units, about 1.2 dB)
  onsetDecay: 0.85, // how long a struck note stays "just struck" (per frame)
  peakDecay: 0.995, // the note display compares against recent loudness, forgotten over a few seconds
  displayRangeDb: 25, // the note display shows notes down to this many dB below the loudest
  // Speech: a piano's strongest partials sit on the semitone grid (about 10 cents off on the owner's memo), a speaking
  // voice's anywhere (about 25), and a voice's spectrum changes all the time; over the last half second
  speechCents: 20, // average distance of the strongest peaks from the grid above which it may be a voice ...
  speechStable: 0.88, // ... when the spectrum also changes this much (correlation with 40 ms before under this)
  speechOn: 8, // frames (0.16 s) of that in a row before it counts as talking ...
  speechOff: 25, // ... and frames (0.5 s) without it before the talking is over (the gaps between words)
  tuneFrom: 15, // a piano more than this many cents off A440 gets its notes looked for where they are (0: never)
};

function hann(n) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

function normalize(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  if (s <= 1e-20) { v.fill(0); return 0; }
  const k = 1 / Math.sqrt(s);
  for (let i = 0; i < v.length; i++) v[i] *= k;
  return Math.sqrt(s);
}

export class FeatureExtractor {
  constructor(sampleRate, onFrame, settings = SETTINGS) {
    this.sampleRate = sampleRate;
    this.onFrame = onFrame;
    this.cfg = settings;
    this.noiseRise = 10 ** (settings.noiseRiseDbPer10s / 10 / (10 * FRAME_RATE));
    this.hop = Math.round(sampleRate / FRAME_RATE);
    this.size = 2 ** Math.round(Math.log2(sampleRate * 0.085)); // 4096 at 44.1 or 48 kHz: about 85 ms
    this.fft = new FFT(this.size);
    this.window = hann(this.size);
    this.ring = new Float32Array(this.size);
    this.pos = 0;
    this.filled = 0;
    this.sinceHop = 0;
    this.samples = 0;
    this.index = 0;
    this.buf = new Float64Array(this.size);
    this.power = new Float64Array(this.size / 2 + 1);

    this.binHz = sampleRate / this.size;
    this.tuneAt(0);
    this.noise = null;
    this.energy = new Float64Array(PITCHES);
    this.noiseEnergy = new Float64Array(PITCHES);
    this.noteRun = new Uint8Array(PITCHES); // moments on end each note stood out of the room
    this.loudest = new Float64Array(PITCHES); // of each note lately, forgotten by 4 dB a second
    this.usual = new Float64Array(PITCHES); // ... and on average in the last half second
    this.held = new Uint32Array(PITCHES); // how long each note has stood out from the room
    this.steady = 0; // moments since a note was struck, while the room is as loud as what may be played
    this.logEnergy = new Float64Array(PITCHES);
    this.prevLogEnergy = new Float64Array(PITCHES);
    this.onsetNow = new Float64Array(12);
    this.onsetEnv = new Float64Array(12);
    this.prevShown = new Float64Array(PITCHES);
    this.peak = 0;
    // speech detection (see SETTINGS.speechCents)
    this.spLo = Math.max(1, Math.floor(100 / this.binHz));
    this.spHi = Math.min(this.size / 2 - 1, Math.ceil(1500 / this.binHz));
    this.spPeakHi = Math.min(this.size / 2 - 1, Math.ceil(1200 / this.binHz));
    this.spLog = [new Float64Array(this.spHi - this.spLo), new Float64Array(this.spHi - this.spLo)];
    this.spDev = new Float64Array(25);
    this.spCorr = new Float64Array(25);
    this.spAt = 0;
    this.spRun = 0;
    this.spQuiet = 0;
    this.spTuneX = 1; // the instrument's tuning (offset from A440's grid), as a running average on the circle
    this.spTuneY = 0;
    this.speaking = false;
    this.peakX = this.peakY = 0; // where this frame's strongest peaks sit between two semitones, as a direction on a circle
    this.tuneX = this.tuneY = this.tuneN = 0; // ... on average since the start
  }

  // Which semitone each frequency bin belongs to, and how much it counts, for a piano `cents` off A440
  tuneAt(cents) {
    const bins = [], pitches = [], weights = [];
    for (let k = 1; k <= this.size / 2; k++) {
      const midi = 69 + 12 * Math.log2((k * this.binHz) / 440) - cents / 100;
      const p = Math.round(midi);
      if (p < MIN_MIDI || p > MAX_MIDI) continue;
      const w = 1 - 2 * Math.abs(midi - p);
      if (w <= 0) continue;
      bins.push(k);
      pitches.push(p - MIN_MIDI);
      weights.push(w * w);
      if (this.noise && !this.noise[k]) this.noise[k] = this.smooth[k] = this.power[k] + 1e-20; // (not listened to until now)
    }
    this.tuning = cents;
    this.bins = Int32Array.from(bins);
    this.pitchOf = Uint8Array.from(pitches);
    this.weights = Float64Array.from(weights);
  }

  // The piano's tuning, from the strongest peaks while music sounds: an old piano a quarter tone flat was heard as a blur
  // between two keys (right bar on 18 pieces, 50 cents flat: 62.5%, so 86.2%, in tune 88.6%). Pianos go flat, hardly ever sharp: 35 to 50 cents "sharp" is flat.
  learnTuning() {
    const n = ++this.tuneN, a = Math.max(0.002, 1 / n);
    this.tuneX += a * (this.peakX - this.tuneX);
    this.tuneY += a * (this.peakY - this.tuneY);
    if (n < 75 || n % 25 || Math.hypot(this.tuneX, this.tuneY) < 0.5) return;
    let c = (50 / Math.PI) * Math.atan2(this.tuneY, this.tuneX);
    if (this.tuning) c += 100 * Math.round((this.tuning - c) / 100); // (nearest to what it was: at the edge it jumped a semitone to and fro)
    c -= c > (this.tuning ? 45 : 35) ? 100 : 0;
    if (Math.abs(c - this.tuning) > (this.tuning ? 8 : this.cfg.tuneFrom)) this.tuneAt(c);
  }

  // Is someone talking? (no music then: the follower ignores it)
  // room: its background, when it is louder than what is played (its peaks aren't the playing's)
  speech(power, sounding, room) {
    const { spLo: lo, spHi: hi, spPeakHi, binHz, cfg } = this;
    const peaks = [];
    for (let b = lo; b < spPeakHi; b++) if (power[b] > power[b - 1] && power[b] >= power[b + 1] && (!room || power[b] > this.cfg.noteMargin * room[b])) peaks.push(b);
    peaks.sort((x, y) => power[y] - power[x]);
    const off = this.tuning ? this.tuning / 100 : Math.atan2(this.spTuneY, this.spTuneX) / (2 * Math.PI); // in semitones
    let dev = 0, n = 0, sx = 0, sy = 0;
    for (const p of peaks.slice(0, 6)) {
      const A = Math.log(power[p - 1] + 1e-20), B = Math.log(power[p] + 1e-20), C = Math.log(power[p + 1] + 1e-20);
      const den = A - 2 * B + C;
      const f = (p + (den ? (A - C) / (2 * den) : 0)) * binHz, m = 69 + 12 * Math.log2(f / 440);
      const frac = m - Math.round(m);
      sx += Math.cos(2 * Math.PI * frac); sy += Math.sin(2 * Math.PI * frac);
      const r = frac - off;
      dev += Math.abs(r - Math.round(r)) * 100;
      n++;
    }
    this.peakX = n ? sx / n : 0; this.peakY = n ? sy / n : 0;
    const L = this.spLog[this.index & 1], P = this.spLog[(this.index + 1) & 1];
    let ma = 0, mb = 0;
    for (let b = lo; b < hi; b++) { L[b - lo] = Math.log(power[b] + 1e-18); ma += L[b - lo]; mb += P[b - lo]; }
    ma /= L.length; mb /= L.length;
    let sa = 0, sb = 0, sab = 0;
    for (let i = 0; i < L.length; i++) { const x = L[i] - ma, y = P[i] - mb; sa += x * x; sb += y * y; sab += x * y; }
    const corr = sab / Math.sqrt(sa * sb + 1e-20);
    // averaged over the last half second of sound only (the room's noise between sounds is off the grid too); a
    // second of quiet starts it afresh
    if (!sounding) { if (++this.spQuiet > 50) this.spAt = 0; }
    else {
      this.spQuiet = 0;
      const k = this.spAt++ % 25;
      this.spDev[k] = n ? dev / n : 0;
      this.spCorr[k] = corr;
    }
    let d = 0, c = 0;
    for (let i = 0; i < 25; i++) { d += this.spDev[i]; c += this.spCorr[i]; }
    d /= 25; c /= 25;
    const voice = sounding && this.spAt >= 25 && d > cfg.speechCents && c < cfg.speechStable;
    // the piano's own tuning, learned while it isn't a voice (a piano tuned to A442 sits 8 cents off the grid)
    if (sounding && !voice && n) { this.spTuneX = 0.995 * this.spTuneX + 0.005 * sx / n; this.spTuneY = 0.995 * this.spTuneY + 0.005 * sy / n; }
    if (voice === this.speaking) this.spRun = 0;
    else if (++this.spRun >= (voice ? cfg.speechOn : cfg.speechOff)) { this.speaking = voice; this.spRun = 0; }
    return this.speaking;
  }

  // For the note display: per note name, how strongly it sounds (0–1, relative to recent loudness)
  // and how much it was just struck.
  display(E) {
    const prev = this.prevShown;
    let maxE = 0;
    for (let p = 0; p < PITCHES; p++) if (E[p] > maxE) maxE = E[p];
    this.peak = Math.max(maxE, this.peak * this.cfg.peakDecay);
    const level = new Float32Array(12), strike = new Float32Array(12);
    const range = this.cfg.displayRangeDb, ref = this.peak || 1;
    for (let p = 0; p < PITCHES; p++) {
      // Loudness on a decibel scale, like the ear: 1 = as loud as anything lately, 0 = `range` dB quieter
      const v = E[p] > 0 ? Math.max(0, 1 + (10 * Math.log10(E[p] / ref)) / range) : 0;
      const q = (p + MIN_MIDI) % 12;
      if (v > level[q]) level[q] = v;
      const rise = v - prev[p];
      if (rise > strike[q]) strike[q] = rise;
      prev[p] = v;
    }
    return { level, strike };
  }

  // A frame of nothing, for while the microphone is still waking up
  quietFrame(levelDb) {
    return {
      index: this.index++,
      time: this.samples / this.sampleRate,
      levelDb,
      sounding: false,
      chroma: new Float32Array(12),
      onset: new Float32Array(12),
      onsetStrength: 0,
      display: { level: new Float32Array(12), strike: new Float32Array(12) },
    };
  }

  // Feed any number of samples; frames come out through onFrame as they complete.
  push(samples) {
    const { ring, size, hop } = this;
    for (let i = 0; i < samples.length; i++) {
      ring[this.pos] = samples[i];
      this.pos = this.pos + 1 === size ? 0 : this.pos + 1;
      this.samples++;
      if (this.filled < size) this.filled++;
      if (++this.sinceHop >= hop && this.filled === size) {
        this.sinceHop = 0;
        this.onFrame(this.compute());
      }
    }
  }

  compute() {
    const { ring, size, buf, window, power, cfg } = this;
    let sq = 0;
    for (let i = 0, j = this.pos; i < size; i++, j = j + 1 === size ? 0 : j + 1) {
      const s = ring[j];
      sq += s * s;
      buf[i] = s * window[i];
    }
    const levelDb = 10 * Math.log10(sq / size + 1e-12);
    this.fft.power(buf, power);

    // The room's background sound, per frequency. While nothing is playing, the estimate follows the
    // room; while music plays it may only drop, or creep up very slowly, so music never becomes "noise".
    let total = 0;
    for (const k of this.bins) total += power[k];
    const deadInput = levelDb < -100; // microphones send pure digital silence while starting up
    if (!this.noise) {
      if (deadInput) return this.quietFrame(levelDb);
      this.noise = new Float64Array(power.length);
      this.smooth = new Float64Array(power.length);
      for (const k of this.bins) {
        this.noise[k] = power[k] + 1e-20;
        this.smooth[k] = power[k];
      }
      this.warm = cfg.warmFrames; // first moments: just learn the room
    }
    const noise = this.noise, smooth = this.smooth, E = this.energy, NE = this.noiseEnergy;
    let floor = 0;
    for (const k of this.bins) floor += noise[k];
    const warming = this.warm > 0;
    let sounding = !warming && !deadInput && total > cfg.soundMargin * floor;
    const under = !sounding && !warming && !deadInput; // the room is as loud as what may be played
    if (under || (sounding && total < cfg.noteNear * floor)) {
      E.fill(0);
      NE.fill(0);
      for (let i = 0; i < this.bins.length; i++) {
        const k = this.bins[i], q = this.pitchOf[i], c = power[k] - cfg.noiseMargin * noise[k];
        NE[q] += this.weights[i] * noise[k];
        if (c > 0) E[q] += this.weights[i] * c;
      }
      const run = this.noteRun, held = this.held;
      const level = ++this.steady > cfg.noteSteady;
      E.forEach((e, q) => {
        held[q] = e > cfg.noteMargin * NE[q] && e > this.loudest[q] * 10 ** (-cfg.noteFade / 10) ? held[q] + 1 : 0;
        run[q] = held[q] && !(level && held[q] > cfg.strikeHold) ? run[q] + 1 : 0;
        if (held[q] === cfg.strikeHold || (held[q] > cfg.strikeHold && e > cfg.noteStrike * this.usual[q])) this.steady = 0;
      });
      if (under && !held.some((n) => n > 0)) this.steady = 0; // (a silent room: what comes next is new)
      sounding = (sounding && (this.steady <= cfg.noteSteady || held.some((n) => n > 0 && n <= cfg.strikeHold))) || run.some((n) => n >= cfg.noteHold);
    } else this.steady = 0;
    if (sounding) this.noteRun.fill(cfg.noteHold);
    const loud = sounding, rising = !loud && this.noteRun.some((n) => n > 0); // (a note that is just coming in isn't the room)
    const speech = cfg.speechCents > 0 && this.speech(power, loud, under && noise); // (the follower ignores these moments)
    if (levelDb < cfg.minLevel) sounding = false;
    if (sounding && cfg.tuneFrom > 0) this.learnTuning(); // (also while it may be talking: a voice's peaks sit anywhere, so nothing comes of it)
    const { bins, pitchOf, weights } = this;
    E.fill(0);
    NE.fill(0);
    for (let i = 0; i < bins.length; i++) {
      const k = bins[i], p = power[k];
      const s = (smooth[k] = 0.7 * smooth[k] + 0.3 * p);
      let n = noise[k];
      if (deadInput) {
        // leave the estimate alone
      } else if (warming) n += 0.3 * (s - n);
      else if (!loud || (this.steady > cfg.noteCalm && !this.held[pitchOf[i]])) n += rising ? 0 : cfg.noiseFollow * (Math.min(s, cfg.noiseAhead * p) - n);
      else n = s < n ? n + cfg.noiseFall * (s - n) : n * this.noiseRise;
      noise[k] = n;
      NE[pitchOf[i]] += weights[i] * n;
      const c = p - cfg.noiseMargin * n;
      if (c > 0) E[pitchOf[i]] += weights[i] * c;
    }
    for (let p = 0; p < PITCHES; p++) { this.loudest[p] = Math.max(E[p], 0.98 * this.loudest[p]); this.usual[p] += 0.1 * (E[p] - this.usual[p]); }
    if (this.warm > 0) this.warm--;

    // Chroma, with loudness differences evened out so softer voices still count
    const chroma = new Float32Array(12);
    let maxE = 0;
    for (let p = 0; p < PITCHES; p++) if (E[p] > maxE) maxE = E[p];
    if (sounding && maxE > 0) {
      const c = cfg.compression;
      for (let p = 0; p < PITCHES; p++) {
        if (E[p] > 0) chroma[(p + MIN_MIDI) % 12] += Math.log(1 + (c * E[p]) / maxE);
      }
      normalize(chroma);
    }

    // Onsets: how much each note name just got louder, measured against its own background
    const L = this.logEnergy, prev = this.prevLogEnergy, now = this.onsetNow, env = this.onsetEnv;
    now.fill(0);
    let strength = 0;
    for (let p = 0; p < PITCHES; p++) {
      const ne = NE[p] + 1e-20;
      L[p] = Math.log10((E[p] + ne) / ne);
      const rise = L[p] - prev[p] - cfg.onsetThreshold;
      if (rise > 0) {
        now[(p + MIN_MIDI) % 12] += rise;
        strength += rise;
      }
    }
    this.logEnergy = prev;
    this.prevLogEnergy = L;
    const onset = new Float32Array(12);
    for (let q = 0; q < 12; q++) {
      env[q] = Math.max(now[q], env[q] * cfg.onsetDecay);
      onset[q] = env[q];
    }
    normalize(onset);

    return {
      index: this.index++,
      time: this.samples / this.sampleRate,
      levelDb,
      sounding,
      speech,
      chroma,
      onset,
      onsetStrength: strength,
      ...(cfg.keepEnergy ? { energy: Float32Array.from(E), noiseEnergy: Float32Array.from(NE) } : {}),
      display: this.display(E),
    };
  }
}

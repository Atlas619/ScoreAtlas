// Records what the microphone hears during a Follow session, for replaying it with the measure highlight.
// Kept at 16,000 samples a second as 16-bit numbers (about 2 MB a minute: half an hour is plenty), on the same clock
// as the listening engine's frames, so the replay lines up exactly with where the follower was.

export class Recorder {
  constructor({ rate = 16000, maxSeconds = 30 * 60 } = {}) {
    this.rate = rate;
    this.max = Math.round(rate * maxSeconds);
    this.blocks = []; // whole seconds of sound (one Int16Array each: a few thousand tiny arrays would cost more than the sound)
    this.cur = new Int16Array(rate);
    this.curN = 0;
    this.length = 0;
    this.startTime = null; // the engine's clock (seconds) at the first recorded sample
    this.phase = 0; // where the next output sample falls, in input samples from the start of the next block
    this.prev = [0, 0]; // the last two input samples (for smoothing across blocks)
    this.full = false;
    this.keep = Infinity; // samples kept in memory (test builds: older ones, once saved elsewhere, are let go)
    this.dropped = 0; // samples let go from the start (whole blocks)
    this.released = 0; // samples saved elsewhere (the test session's tape): only these may be let go (Infinity: any older than the window)
  }

  get duration() { return this.length / this.rate; }
  // what is still in memory: from keptStart (samples) on, starting at keptStartTime on the engine's clock
  get keptStart() { return this.dropped; }
  get keptStartTime() { return this.startTime === null ? null : this.startTime + this.dropped / this.rate; }
  get keptDuration() { return (this.length - this.dropped) / this.rate; }

  // Test builds: record up to maxSeconds, keeping only the last keepSeconds in memory once saved elsewhere
  extend(maxSeconds, keepSeconds) {
    this.max = Math.max(this.max, Math.round(this.rate * maxSeconds));
    this.keep = Math.round(this.rate * keepSeconds);
    this.full = this.length >= this.max;
  }
  // samples [0, upTo) are saved elsewhere (the tape): they may be let go when older than the window kept
  release(upTo) {
    this.released = Math.max(this.released, Math.min(upTo, this.length));
    this.trim();
  }
  trim() {
    const B = this.rate, may = Math.min(this.released, this.length - this.keep);
    while (this.blocks.length && this.dropped + B <= may) { this.blocks.shift(); this.dropped += B; }
  }

  // block: microphone samples at inputRate; time: the engine's clock at the block's first sample
  push(block, inputRate, time) {
    if (this.full || !block.length) return;
    if (this.startTime === null) this.startTime = time;
    const step = inputRate / this.rate;
    // a light smoothing (three-sample average) before taking every step-th sample keeps it from sounding harsh
    const at = (i) => (i >= 0 ? block[i] : this.prev[2 + i]);
    const smooth = (i) => (step > 1.5 ? (at(i - 1) + at(i) + (i + 1 < block.length ? at(i + 1) : at(i))) / 3 : at(i));
    const out = [];
    let x = this.phase;
    while (x < block.length - 1) {
      const i = Math.floor(x), f = x - i;
      const v = smooth(i) * (1 - f) + smooth(i + 1) * f;
      out.push(Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
      x += step;
    }
    this.phase = x - block.length;
    this.prev = [block.length > 1 ? block[block.length - 2] : this.prev[1], block[block.length - 1]];
    let n = out.length;
    if (this.length + n >= this.max) { n = this.max - this.length; this.full = true; }
    for (let i = 0; i < n; i++) {
      this.cur[this.curN++] = out[i];
      if (this.curN === this.cur.length) { this.blocks.push(this.cur); this.cur = new Int16Array(this.rate); this.curN = 0; }
    }
    this.length += n;
    this.trim();
  }

  // the sound so far as a list of Int16Arrays (the last one partly filled)
  get chunks() { return this.curN ? [...this.blocks, this.cur.subarray(0, this.curN)] : this.blocks.slice(); }

  // samples [from, to) as one Int16Array (counted from the very start; samples already let go come back as silence)
  slice(from = 0, to = this.length) {
    from = Math.max(0, from); to = Math.min(this.length, to);
    const out = new Int16Array(Math.max(0, to - from));
    const B = this.rate;
    for (let at = Math.max(from, this.dropped); at < to;) {
      const b = Math.floor((at - this.dropped) / B), o = at - this.dropped - b * B;
      const src = b < this.blocks.length ? this.blocks[b] : this.cur;
      const n = Math.min(B - o, to - at);
      out.set(src.subarray(o, o + n), at - from);
      at += n;
    }
    return out;
  }

  // All of it still in memory (from keptStartTime) as numbers between -1 and 1
  samples() {
    const out = new Float32Array(this.length - this.dropped);
    let at = 0;
    for (const c of this.chunks) { for (let i = 0; i < c.length; i++) out[at + i] = c[i] / 32768; at += c.length; }
    return out;
  }
}

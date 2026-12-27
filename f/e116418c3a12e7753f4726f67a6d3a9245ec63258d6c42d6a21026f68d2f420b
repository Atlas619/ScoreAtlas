// Microphone input: streams the iPad's microphone into the feature extractor (engine/features.js),
// which hands back 50 frames of musical features per second.
import { FeatureExtractor, SETTINGS } from "./engine/features.js";

export class Microphone {
  constructor(onFrame, hearing = {}) {
    this.onFrame = onFrame;
    this.onSamples = null; // (samples, sampleRate, time of the first one on the engine's clock): for recording
    this.onTrouble = null; // (what): the system took the microphone away ("interrupted", "muted", "ended") or gave it back (null)
    this.hearing = hearing; // (settings of engine/features.js to be different)
    this.tune = true; // false: notes are looked for at A440 even when the piano isn't there
    this.ctx = null;
    this.lastFeed = 0; // performance.now() when sound last arrived
    this.keep = null; // a feature extractor kept across pause() and relisten(), so the clock (and the room's learned noise) go on
  }

  get running() {
    return this.ctx !== null;
  }

  // Call straight from a tap: the iPad only lets audio start in response to one.
  async start() {
    if (this.ctx) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error("This page can’t reach the microphone.");
      err.name = "NotSupportedError";
      throw err;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;
    ctx.resume().catch(() => {});
    let stream = null;
    // (stopped or paused while it was starting: whatever comes in late is let go, or the microphone would stay on)
    const gone = () => { if (this.ctx === ctx) return false; if (stream) stream.getTracks().forEach((t) => t.stop()); return true; };
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        // Voice-call processing would treat sustained piano notes as noise, so turn it off
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (gone()) return;
      this.stream = stream;
      await ctx.resume().catch(() => {});
      if (gone()) return;
      const source = ctx.createMediaStreamSource(stream);
      // sound already on its way when the microphone stops is ignored
      const kept = this.keep;
      let extractor = kept;
      if (!kept || kept.sampleRate !== ctx.sampleRate) {
        // a new extractor (another sample rate): its clock and frame count go on from the old one's
        extractor = new FeatureExtractor(ctx.sampleRate, null, { ...SETTINGS, ...(this.tune ? {} : { tuneFrom: 0 }), ...this.hearing });
        extractor.timeBase = kept ? (kept.timeBase || 0) + kept.samples / kept.sampleRate : 0;
        extractor.indexBase = kept ? (kept.indexBase || 0) + (kept.frameCount || 0) : 0;
      }
      extractor.onFrame = (frame) => {
        if (this.ctx !== ctx) return;
        if (extractor.timeBase) { frame.time += extractor.timeBase; frame.index += extractor.indexBase; }
        this.onFrame(frame);
      };
      // the system can take the microphone away while the app stays on screen (a recording app in Slide Over, a call,
      // Siri): say so, and say when it comes back
      const tell = (what) => { if (this.ctx === ctx && this.onTrouble) this.onTrouble(what); };
      ctx.onstatechange = () => { if (ctx.state === "running") tell(null); else if (ctx.state !== "closed") { tell("interrupted"); ctx.resume().catch(() => {}); } };
      for (const t of stream.getAudioTracks()) {
        t.onmute = () => tell("muted");
        t.onunmute = () => tell(null);
        t.onended = () => tell("ended");
      }
      const sink = ctx.createGain();
      sink.gain.value = 0; // keeps the graph running without playing anything
      sink.connect(ctx.destination);
      let node = null;
      if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
        try {
          await ctx.audioWorklet.addModule(new URL("./audio/capture-worklet.js", import.meta.url));
          node = new AudioWorkletNode(ctx, "pt-capture", {
            numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit",
          });
          node.port.onmessage = (e) => this.feed(extractor, e.data);
        } catch (err) {
          console.warn("Audio worklet unavailable, using the older audio path:", err && err.message);
          node = null;
        }
      }
      if (!node) {
        // Older iPads: the previous way of reading audio
        node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = (e) => this.feed(extractor, e.inputBuffer.getChannelData(0));
      }
      if (gone()) return;
      this.keep = null;
      source.connect(node);
      node.connect(sink);
      Object.assign(this, { source, node, sink, extractor, lastFeed: performance.now() }); // (the wait for sound counts from now)
    } catch (err) {
      if (gone()) return;
      this.stop();
      throw err;
    }
  }

  feed(extractor, samples) {
    this.lastFeed = performance.now();
    if (this.onSamples) this.onSamples(samples, extractor.sampleRate, (extractor.timeBase || 0) + extractor.samples / extractor.sampleRate);
    extractor.push(samples);
  }

  // Off (its light goes out) until start(), which goes on from the same moment on the clock
  pause() {
    const ex = this.extractor || this.keep;
    this.stop();
    this.keep = ex;
  }

  // Start the microphone again after the system took it away, keeping the clock: the follower, the recording and
  // the note listener carry on as after a pause. (Without a tap the iPad may refuse: the caller then asks for one.)
  async relisten() {
    this.pause();
    await this.start();
  }

  // how many cents the piano is off A440, as far as heard (0: in tune)
  get tuning() { return this.extractor ? this.extractor.tuning : 0; }

  // seconds of sound heard so far, on the engine's clock
  get time() { const e = this.extractor; return e ? (e.timeBase || 0) + e.samples / e.sampleRate : 0; }

  stop() {
    try {
      if (this.source) this.source.disconnect();
      if (this.node) {
        if (this.node.port) this.node.port.onmessage = null;
        this.node.onaudioprocess = null;
        this.node.disconnect();
      }
    } catch {}
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.onmute = t.onunmute = t.onended = null;
    if (this.ctx) { this.ctx.onstatechange = null; this.ctx.close().catch(() => {}); }
    this.ctx = this.stream = this.source = this.node = this.sink = this.extractor = null;
  }
}

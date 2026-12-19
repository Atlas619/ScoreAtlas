// Making the sheet music with every part (playing with a partner, 2026-12-19) off the screen's thread: for a long
// two-piano score it takes 10-20 seconds, which would freeze the app (or hold up Follow). The app sends
// { score (every part, as followed), settings (SCORE_SETTINGS, with the piece's tempo) } and gets back
// { ok, section } (or { ok: false, error }).
import { scoreSection } from "./engine/scorelesson.js";

self.onmessage = (e) => {
  const { score, settings } = e.data;
  try {
    self.postMessage({ ok: true, section: scoreSection(score, settings) });
  } catch (err) {
    self.postMessage({ ok: false, error: String((err && err.message) || err) });
  }
};

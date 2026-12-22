// Trying other tempos (engine/tempo.js tryTempos, 1.2.5), off the screen's thread: making the sheet music at five
// tempos and following the session again at each takes a minute or more, which would freeze the app if done on its
// own thread. The app sends { score, settings (the follower's), page (where the session started), log, own (the
// session's own measure without the share guard, for the agreement rule) } and gets back
// { ok, best, tries } (or { ok: false, error }).
import { scoreSection, SCORE_SETTINGS } from "./engine/scorelesson.js";
import { Follower } from "./engine/follower.js";
import { tryTempos } from "./engine/tempo.js";

self.onmessage = (e) => {
  const { score, settings, page, log, own } = e.data;
  try {
    const out = tryTempos(
      log,
      (scale) => scoreSection(score, { ...SCORE_SETTINGS, tempoScale: scale }),
      (sec) => new Follower({ version: 2, sections: [sec] }, { page, settings }),
      undefined,
      undefined,
      own || null,
    );
    self.postMessage({ ok: true, ...out });
  } catch (err) {
    self.postMessage({ ok: false, error: String((err && err.message) || err) });
  }
};

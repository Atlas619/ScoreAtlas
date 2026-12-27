// Hearing a partner (2026-12-19, the owner: "make it so that the app switches automatically between playing alone and
// playing with a partner depending on whether it hears the accompaniment part"). While following a piece with parts the
// pianist doesn't play (a second piano, an accompaniment), a second follower listens for every part. In passages
// where the pianist's part rests and the partner's plays (a concerto's tutti), only a partner can be heard: when that
// follower tracks such music well, on or beside the page showing, for `need` seconds within `window` seconds over at
// least `bars` different bars, a partner is playing.
//
// Measured on the owner's sessions (the Henle Schumann, Klavier II played by the teacher in session 4; solo practice
// in sessions 1 and 2): heard 1 minute into session 4, never in the solo sessions. Playing along with the pianist's own
// part was no clue: at the same place the pianist's part alone fit the sound better even while the teacher played
// (the orchestra's harmonies are the solo's), so only the partner's own passages tell.
import { FRAME_RATE } from "./features.js";

export const PARTNER_SETTINGS = {
  need: 5, // seconds of the partner's own music followed well
  window: 30, // within this many seconds
  bars: 3, // over at least this many bars
  reach: 1, // on the page showing or the one beside it
  notes: true, // only while the notes heard vouch for that place (Listen for notes): by sound alone, the pianist playing
  // the orchestra's theme where the solo has it (the Schumann's bars 12-19 = the oboe's 4-11) was taken for a partner
};

// Per measure of the sheet music with every part: 1 where the pianist's parts (`mine`, part indexes) rest and another
// part plays.
export function partnerRests(score, mine) {
  const keep = new Set(mine || []);
  return Uint8Array.from(score.measures, (m) => (m.notes.length && !m.notes.some((n) => keep.has(n.part)) ? 1 : 0));
}

export class PartnerWatch {
  constructor(rests, cfg = PARTNER_SETTINGS) {
    this.rests = rests;
    this.cfg = { ...PARTNER_SETTINGS, ...cfg };
    this.ev = []; // { t, m }: frames the partner's own music was followed well
    this.count = new Map(); // measure -> frames in ev
    this.heard = false;
    this.at = null; // the frame time it was heard
  }

  // Every frame: P is the follower listening for every part, page the page showing. True once a partner was heard.
  update(frame, P, page) {
    if (this.heard) return true;
    const c = this.cfg, t = frame.time;
    if (frame.sounding && !frame.speech && P && P.status === "following" && !P.unsure && P.trackingWell() && (!c.notes || P.notesVouch())) {
      const j = P.position, m = P.lesson.measure ? P.lesson.measure[j] : -1;
      const pg = P.pageAt ? P.pageAt[j] : page;
      if (m >= 0 && this.rests[m] && Math.abs(pg - page) <= c.reach) {
        this.ev.push({ t, m });
        this.count.set(m, (this.count.get(m) || 0) + 1);
      }
    }
    while (this.ev.length && this.ev[0].t < t - c.window) {
      const { m } = this.ev.shift();
      const n = this.count.get(m) - 1;
      if (n) this.count.set(m, n); else this.count.delete(m);
    }
    if (this.ev.length >= c.need * FRAME_RATE && this.count.size >= c.bars) { this.heard = true; this.at = t; }
    return this.heard;
  }
}

// Hearing a partner (engine/partnerwatch.js, 2026-12-19): the follower listening for every part tracks the partner's own
// passages (bars where the pianist's part rests) well, on or beside the page showing, while the notes vouch for it.
//   node tests/partnerwatch-unit.js
import { PartnerWatch, partnerRests, PARTNER_SETTINGS } from "../engine/partnerwatch.js";
import { FRAME_RATE } from "../engine/features.js";

let fails = 0;
const check = (name, ok, more = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${more ? `  (${more})` : ""}`); if (!ok) fails++; };

// measures 0-9: the pianist plays 0-3 and 7-9; 4-6 are the partner's alone (on page 2); measure 9 is on page 5
const rests = Uint8Array.from([0, 0, 0, 0, 1, 1, 1, 0, 0, 0]);
const pageOf = [1, 1, 1, 2, 2, 2, 2, 2, 3, 5];
// a stand-in follower: frame j is in measure measureAt[j]
function fake(measureAt, opt = {}) {
  return {
    status: "following", unsure: false, position: 0,
    lesson: { measure: Int16Array.from(measureAt) },
    pageAt: Int16Array.from(measureAt.map((m) => pageOf[m])),
    trackingWell: () => opt.well !== false,
    notesVouch: () => opt.vouch !== false,
  };
}
// play `seconds` through measures `ms` (evenly), starting at time t0; returns the watch's answer at the end
function play(w, P, ms, seconds, t0 = 0, page = 2, frameOpt = {}) {
  const n = Math.round(seconds * FRAME_RATE);
  P.lesson.measure = Int16Array.from({ length: n }, (_, i) => ms[Math.floor((i * ms.length) / n)]);
  P.pageAt = Int16Array.from(P.lesson.measure, (m) => pageOf[m]);
  let heard = false;
  for (let i = 0; i < n; i++) {
    P.position = i;
    heard = w.update({ time: t0 + i / FRAME_RATE, sounding: frameOpt.sounding !== false, speech: !!frameOpt.speech }, P, page);
  }
  return heard;
}

check("partnerRests: measures where the pianist rests and another part plays",
  partnerRests({ measures: [{ notes: [{ part: 0 }, { part: 1 }] }, { notes: [{ part: 1 }] }, { notes: [] }, { notes: [{ part: 2 }] }] }, [0, 2]).join("") === "0100");

{ const w = new PartnerWatch(rests); const h = play(w, fake([4]), [4, 5, 6], 5.2);
  check("5 s of the partner's own music over 3 bars on the page showing: heard", h && w.heard && w.at > 4.9, `at ${w.at}`); }
{ const w = new PartnerWatch(rests); check("4 s: not yet", !play(w, fake([4]), [4, 5, 6], 4)); }
{ const w = new PartnerWatch(rests); check("two bars only: not heard", !play(w, fake([4]), [4, 5], 8)); }
{ const w = new PartnerWatch(rests); check("bars where the pianist plays: not heard", !play(w, fake([0]), [0, 1, 2, 3], 10)); }
{ const w = new PartnerWatch(rests); check("two pages away from the page showing: not heard", !play(w, fake([4]), [4, 5, 6], 8, 0, 4)); }
{ const w = new PartnerWatch(rests); check("on the page beside the one showing: heard", play(w, fake([4]), [4, 5, 6], 6, 0, 3)); }
{ const w = new PartnerWatch(rests); check("the notes don't vouch: not heard (the default)", PARTNER_SETTINGS.notes === true && !play(w, fake([4], { vouch: false }), [4, 5, 6], 8)); }
{ const w = new PartnerWatch(rests, { notes: false }); check("by sound alone when asked (notes: false): heard", play(w, fake([4], { vouch: false }), [4, 5, 6], 6)); }
{ const w = new PartnerWatch(rests); check("not tracking well: not heard", !play(w, fake([4], { well: false }), [4, 5, 6], 8)); }
{ const w = new PartnerWatch(rests); const P = fake([4]); P.unsure = true; check("unsure: not heard", !play(w, P, [4, 5, 6], 8)); }
{ const w = new PartnerWatch(rests); check("talking: not heard", !play(w, fake([4]), [4, 5, 6], 8, 0, 2, { speech: true })); }
{ const w = new PartnerWatch(rests); check("quiet: not heard", !play(w, fake([4]), [4, 5, 6], 8, 0, 2, { sounding: false })); }
{ const w = new PartnerWatch(rests);
  const a = play(w, fake([4]), [4, 5, 6], 3, 0), b = play(w, fake([4]), [4, 5, 6], 3, 40);
  check("3 s, then 3 s more 40 s later: the first has expired (30 s window), not heard", !a && !b); }
{ const w = new PartnerWatch(rests);
  const a = play(w, fake([4]), [4, 5, 6], 3, 0), b = play(w, fake([4]), [4, 5, 6], 3, 10);
  check("3 s, then 3 s more 10 s later: heard", !a && b); }
{ const w = new PartnerWatch(rests); play(w, fake([4]), [4, 5, 6], 6); const at = w.at;
  play(w, fake([0]), [0, 1], 5, 10);
  check("once heard, it stays heard (until Follow stops)", w.heard && w.at === at); }

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);

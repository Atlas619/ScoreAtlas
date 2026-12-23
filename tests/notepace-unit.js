// Following by notes (1.2): the listening pace. node tests/notepace-unit.js
import { NotePace, PACE } from "../engine/notepace.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };
const close = (a, b) => a !== null && Math.abs(a - b) < 1e-9;

{ // a fast device: 0.1 s a run (3.5 runs a second affordable)
  const p = new NotePace(0.1);
  check("fast device: once a second normally", close(p.interval("normal"), 1), p.interval("normal"));
  check("fast device: twice a second in a burst", close(p.interval("burst"), 0.5), p.interval("burst"));
}
{ // a middling device: 0.25 s a run (1.4 runs a second affordable): bursts capped
  const p = new NotePace(0.25);
  check("middling device: normal pace kept", close(p.interval("normal"), 1));
  check("middling device: bursts capped by its speed", close(p.interval("burst"), 0.25 / PACE.share), p.interval("burst"));
}
{ // a slow device: 0.5 s a run (0.7 a second affordable): slower than once a second
  const p = new NotePace(0.5);
  check("slow device: slower than once a second", close(p.interval("normal"), 0.5 / PACE.share), p.interval("normal"));
}
{ // too slow: 1 s a run (0.35 a second): sound only
  const p = new NotePace(1);
  check("too slow: no listening for notes", p.interval("normal") === null && p.stopped === "too slow");
  check("unknown speed: no listening for notes", new NotePace(null).interval() === null);
}
{ // backing off when runs slow down suddenly, and recovering
  const p = new NotePace(0.1);
  for (let i = 0; i < 3; i++) p.ran(0.1);
  p.ran(0.4);
  const slowed = p.interval("normal");
  check("runs slow down suddenly: waits get longer", slowed > 1, slowed);
  for (let i = 0; i < 30; i++) p.ran(0.45);
  check("runs steadily slower: paced by what the device affords", Math.abs(p.interval("normal") - 0.45 / PACE.share) < 0.01, p.interval("normal"));
  for (let i = 0; i < 30; i++) p.ran(0.1);
  check("runs fast again: back to the usual pace", close(p.interval("normal"), 1), p.interval("normal"));
  p.fellBehind();
  check("page drawing stuttered: backs off", p.interval("normal") > 1);
  for (let i = 0; i < 5; i++) p.ran(0.1);
  check("page drawing smooth again: back to the usual pace", close(p.interval("normal"), 1), p.interval("normal"));
  p.ran(2.5);
  check("a run over 2 s: stops listening for notes", p.interval("normal") === null && p.stopped === "fell behind");
}
{ // Transkun on the iPad's Neural Engine: 0.4 s a listen
  const p = new NotePace(0.4, { ...PACE, burstShare: 0.75 });
  check("a processor to itself: a burst rests a third of a listen", Math.abs(p.interval("burst") - 0.4 / 3) < 0.001, p.interval("burst"));
  check("... on a very fast iPad never more than twice a second", close(new NotePace(0.05, { ...PACE, burstShare: 0.75 }).interval("burst"), 0.45));
  check("... the normal pace is as before", close(p.interval("normal"), 0.4 / PACE.share), p.interval("normal"));
  p.ran(0.4);
  p.ran(0.9);
  check("... a sudden slowdown (busy or warm): bursts back to the shared pace", p.interval("burst") > 1, p.interval("burst"));
  for (let i = 0; i < 3; i++) p.ran(0.4);
  check("... and bursts again when listens are quick again", p.interval("burst") < 0.3, p.interval("burst"));
}
{ // tester session 2 (2026-12-18): the first listen heard no sound (quick), then every listen took 0.45 s
  const p = new NotePace(0.02);
  for (let i = 0; i < 40; i++) p.ran(0.45 + 0.03 * Math.sin(i));
  const i = p.interval("normal");
  check("quick first listen, steady 0.45 s listens: about every 1.3 s, not every 10 s", i !== null && i < 1.5, i);
  p.fellBehind(); p.fellBehind();
  for (let k = 0; k < 6; k++) p.ran(0.45);
  check("... and after the page stuttered, back to that pace", p.interval("normal") < 1.5, p.interval("normal"));
}
{ // very quick listens that jitter (0.005 to 0.04 s) never count as slowing down
  const p = new NotePace(0.01);
  for (let i = 0; i < 40; i++) p.ran(i % 3 ? 0.005 : 0.04);
  check("quick listens that jitter: the usual pace", close(p.interval("normal"), 1), p.interval("normal"));
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;

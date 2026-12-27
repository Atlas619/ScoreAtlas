// The parts of the front page that can be touched: the piano under the iPad (its keys go down as Edward Neeman played), a small
// piece to play on the keys with a page that follows and turns, bars of a scan that can be heard, and a page to draw on.
// The follower here is told which key was pressed; the app does the same by ear (../engine/belief.js).
(() => {
  const $ = (q, e = document) => e.querySelector(q), el = (tag, cls, more) => Object.assign(document.createElement(tag), { className: cls }, more);
  const BLACK = [1, 3, 6, 8, 10], NAMES = ["C", "C sharp", "D", "D sharp", "E", "F", "F sharp", "G", "G sharp", "A", "A sharp", "B"];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // a keyboard: white keys side by side, each black one on the edge between two of them
  const keyboard = (box, from, to, tag) => {
    const keys = {};
    for (let n = from; n <= to; n++) {
      const black = BLACK.includes(n % 12), k = el(tag, black ? "bk" : "wk");
      if (tag === "button") { k.type = "button"; k.tabIndex = -1; k.dataset.n = n; k.setAttribute("aria-label", `${NAMES[n % 12]} ${Math.floor(n / 12) - 1}`); }
      if (black) box.lastElementChild.append(k); else { const w = el("span", "w"); w.append(k); box.append(w); }
      keys[n] = k;
    }
    return keys;
  };

  /* ---------- the piano in the first screen ---------- */
  const big = $(".piano"), all = keyboard(big, 21, 108, "i"), demo = window.demo;
  let notes = [], next = 0, last = -1, running = false, seen = false; const down = new Map();
  const clear = () => { for (const n of down.keys()) all[n].classList.remove("on"); down.clear(); };
  const move = () => {
    running = seen && demo.playing();
    if (!running) { if (!demo.playing()) clear(); return; }
    const t = demo.time();
    if (t < last || t - last > 1) { clear(); next = notes.findIndex((x) => x[0] >= t); if (next < 0) next = notes.length; }
    last = t;
    for (; next < notes.length && notes[next][0] <= t; next++) { const [a, d, n] = notes[next]; down.set(n, a + d); all[n].classList.remove("on"); void all[n].offsetWidth; all[n].classList.add("on"); }
    for (const [n, end] of down) if (end <= t) { all[n].classList.remove("on"); down.delete(n); }
    requestAnimationFrame(move);
  };
  const wake = () => { if (!running && notes.length) { if (seen && demo.playing()) { running = true; requestAnimationFrame(move); } else if (!demo.playing()) clear(); } };
  demo.changed = wake;
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; wake(); }).observe(big);
  const hear = () => fetch("img/etude-notes.json").then((r) => r.json()).then((flat) => { // (each note: hundredths of a second since the one before, how long, which key)
    let t = 0; for (let i = 0; i < flat.length; i += 3) { t += flat[i]; notes.push([t / 100, flat[i + 1] / 100, flat[i + 2]]); } wake();
  }).catch(() => {});
  if (document.readyState === "complete") hear(); else addEventListener("load", hear);

  /* ---------- now you play ---------- */
  const TUNE = "E4 1 E4 1 F4 1 G4 1|G4 1 F4 1 E4 1 D4 1|C4 1 C4 1 D4 1 E4 1|E4 1.5 D4 .5 D4 2|E4 1 E4 1 F4 1 G4 1|G4 1 F4 1 E4 1 D4 1|C4 1 C4 1 D4 1 E4 1|D4 1.5 C4 .5 C4 2|D4 1 D4 1 E4 1 C4 1|D4 1 E4 .5 F4 .5 E4 1 C4 1|D4 1 E4 .5 F4 .5 E4 1 D4 1|C4 1 D4 1 G3 2|E4 1 E4 1 F4 1 G4 1|G4 1 F4 1 E4 1 D4 1|C4 1 C4 1 D4 1 E4 1|D4 1.5 C4 .5 C4 2"
    .split("|").flatMap((b, bar) => b.match(/\S+ \S+/g).map((x) => { const [n, d] = x.split(" "); return { n: { C: 0, D: 2, E: 4, F: 5, G: 7 }[n[0]] + 12 * (+n[1] + 1), d: +d, bar }; }));
  const BOXES = [[0,63,206,290,287],[0,353,206,197,287],[0,550,206,197,287],[0,747,206,192,287],[0,63,664,263,286],[0,326,664,206,286],[0,532,664,206,286],[0,738,664,201,286],[1,63,77,255,296],[1,318,77,211,296],[1,530,77,215,296],[1,744,77,195,296],[1,63,652,261,298],[1,324,652,203,298],[1,528,652,204,298],[1,731,652,208,298]], PER_PAGE = 8;
  const box = $("#try"), pages = [...box.querySelectorAll(".sheet")], word = $(".now", box), say = $(".say", box), auto = $(".listen", box), board = $(".keys", box), keys = keyboard(board, 53, 72, "button"), back = $(".leaf.back", box), on = $(".leaf.on", box);
  const here = el("div", "here"); let belief, at = -1, page = 0, playing = 0, timer = 0;
  // where the player is: a chance for every note of the piece, moved on with every key (the next note, one left out, the same again, or anywhere else)
  const start = (i = -1) => { belief = TUNE.map((x, j) => (i < 0 ? (j ? 0 : 1) : +(j === i))); at = i - 1; if (i >= 0) show(i); };
  let fresh = true;
  const follow = (n) => {
    const sum = belief.reduce((a, b) => a + b, 0), N = TUNE.length, b = belief, far = .04 * sum / N;
    const q = TUNE.map((x, i) => (x.n === n ? .9 : x.n % 12 === n % 12 ? .6 : .02) * ((fresh ? .9 * b[i] : .9 * (b[i - 1] || 0) + .03 * (b[i - 2] || 0) + .03 * b[i]) + far) + (fresh ? 0 : .015 * b[i]));
    const s = q.reduce((a, c) => a + c, 0); belief = q.map((x) => x / s); fresh = false;
    let best = 0; belief.forEach((x, i) => { if (x > belief[best]) best = i; });
    if (belief[best] < .3) return; // (not sure: stay)
    const again = at === best; at = best; show(best, again);
    if (best === N - 1) { say.textContent = "That was the whole piece, and the page turned itself. Play it again?"; start(); fresh = true; point(0); }
    else { point(best + 1); if (say.textContent !== hint) say.textContent = hint; }
  };
  const point = (i) => { for (const [n, k] of Object.entries(keys)) { const on = +n === TUNE[i].n; k.classList.toggle("next", on); k.setAttribute("aria-label", k.getAttribute("aria-label").replace(", next", "") + (on ? ", next" : "")); } };
  const turn = (p) => { page = p; pages.forEach((s, i) => { s.classList.toggle("before", i < p); s.classList.toggle("after", i > p); }); back.disabled = !p; on.disabled = p === pages.length - 1; };
  const show = (i, again) => {
    const bar = TUNE[i].bar, [p, x, y, w, h] = BOXES[bar], end = !TUNE[i + 1] || Math.floor(TUNE[i + 1].bar / PER_PAGE) > p;
    pages[p].append(here); here.style.cssText = `left:${x / 10}%;top:${y / 10}%;width:${w / 10}%;height:${h / 10}%`;
    word.textContent = `Bar ${bar + 1}`;
    if (again && page === p + 1) return; // (the last note of the page once more, after its turn: the next page stays)
    clearTimeout(timer); if (page !== p) turn(p);
    if (end && TUNE[i + 1]) { timer = setTimeout(() => turn(p + 1), 450); } // (on the page's last note, a beat before the next page is needed)
  };
  const hint = say.textContent;

  // the sound: recorded notes in one file, two and a half seconds each
  let sound = null, ready = null; const live = new Map();
  const getReady = () => { fetchSound(); if (!ready) ready = file.then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then((buf) => { ready.buf = buf; }).catch(() => { file = ready = null; }); };
  const resume = () => { if (sound && sound.state !== "running") sound.resume().catch(() => {}); };
  const wakeSound = () => {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older Safari */ }
    const Sound = window.AudioContext || window.webkitAudioContext;
    if (!sound && Sound) sound = new Sound(); // (none in Lockdown Mode: the page still follows the keys)
    resume();
    getReady(); // (failed: the next key asks again)
  };
  let file = null; const fetchSound = () => { if (!file) { file = fetch("img/keys.mp3").then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }); file.catch(() => { file = null; }); } };
  const ring = (n) => {
    if (!sound || !ready || !ready.buf) return;
    const src = sound.createBufferSource(), gain = sound.createGain(); gain.from = sound.currentTime; src.buffer = ready.buf; src.connect(gain).connect(sound.destination);
    src.start(0, (n - 53) * 2.4 + .045, 2.3); damp(n); live.set(n, gain);
  };
  const damp = (n) => { const g = live.get(n); if (g) { g.gain.setTargetAtTime(0, Math.max(sound.currentTime, g.from + .35), .09); live.delete(n); } };
  const only = (who) => { if (who !== "étude") demo.quiet(); if (who !== "keys") stop(); if (who !== "scan") hush(); if (who !== "ear") deaf(); }; // one music at a time
  demo.sounds = () => only("étude");
  const press = (n) => { if (!keys[n]) return; keys[n].classList.add("on"); only("keys"); wakeSound(); if (ready.buf) ring(n); else ready.then(() => { if (keys[n].classList.contains("on")) ring(n); }); follow(n); };
  const lift = (n) => { if (keys[n]) keys[n].classList.remove("on"); if (sound) damp(n); };

  // fingers and the mouse, several at once, sliding from key to key; and the row A to L of a computer's keyboard
  const held = new Map(), under = (e) => { const k = document.elementFromPoint(e.clientX, e.clientY); return k && board.contains(k) && k.dataset.n ? +k.dataset.n : null; };
  board.addEventListener("pointerdown", (e) => { const n = under(e); if (n === null || e.button) return; stop(); if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId); held.set(e.pointerId, n); press(n); });
  addEventListener("pointermove", (e) => { if (!held.has(e.pointerId)) return; const n = under(e), was = held.get(e.pointerId); if (n === was) return; lift(was); held.set(e.pointerId, n); if (n !== null) press(n); });
  for (const up of ["pointerup", "pointercancel"]) addEventListener(up, (e) => { if (!held.has(e.pointerId)) return; resume(); lift(held.get(e.pointerId)); held.delete(e.pointerId); });
  board.addEventListener("touchend", resume); // (a finger may only start the sound when it goes up; the note waits for it)
  board.addEventListener("click", (e) => { if (!e.detail && e.target.dataset.n) { stop(); const n = +e.target.dataset.n; press(n); setTimeout(() => lift(n), 300); } }); // (screen readers)
  const ROW = { KeyA: 55, KeyS: 57, KeyD: 59, KeyF: 60, KeyG: 62, KeyH: 64, KeyJ: 65, KeyK: 67, KeyL: 69 }; let near = false;
  addEventListener("keydown", (e) => { const n = ROW[e.code]; if (!near || !n || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; stop(); press(n); });
  addEventListener("keyup", (e) => { if (ROW[e.code]) lift(ROW[e.code]); });
  for (const [code, n] of Object.entries(ROW)) keys[n].dataset.key = code[3];
  new IntersectionObserver((e) => { near = e[0].isIntersecting; if (!near) stop(); }, { threshold: .35 }).observe(board);
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { getReady(); for (const i of box.querySelectorAll("img[data-src]")) i.src = i.dataset.src; o.disconnect(); } }, { rootMargin: "900px" }).observe(box);

  // tap a bar to begin there, or the side of the page to turn it and begin at its top; or let it play by itself
  const go = (bar) => { stop(); const i = TUNE.findIndex((t) => t.bar === bar); start(i); fresh = true; point(i); if (ear) ear.from(i, page); };
  back.addEventListener("click", () => go((page - 1) * PER_PAGE)); on.addEventListener("click", () => go((page + 1) * PER_PAGE));
  pages.forEach((s, p) => s.addEventListener("click", (e) => {
    const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 1000, y = (e.clientY - r.top) / r.height * 1000;
    const bar = BOXES.findIndex(([q, l, t, w, h]) => q === p && x >= l && x <= l + w && y >= t - 30 && y <= t + h + 30); if (bar >= 0) go(bar);
  }));
  const stop = () => { if (!playing) return; clearTimeout(playing); playing = 0; for (const n of Object.keys(keys)) lift(+n); demo.say(auto.lastElementChild, "Play it for me"); };
  auto.addEventListener("click", () => {
    if (playing) return stop();
    only("keys"); wakeSound(); demo.say(auto.lastElementChild, "Stop"); let i = at + 1 < TUNE.length && at >= 0 ? at + 1 : 0;
    const step = () => { const t = TUNE[i]; press(t.n); setTimeout(() => lift(t.n), t.d * 430 - 60); i++; playing = setTimeout(i < TUNE.length ? step : stop, t.d * 430); };
    const mine = playing = setTimeout(() => {}); ready.then(() => { if (playing === mine) playing = setTimeout(step, 150); });
  });
  start(); point(0); BOXES.length && show(0); at = -1;

  const letGo = () => { for (const n of new Set([...held.values(), ...Object.values(ROW)])) if (n !== null) lift(n); held.clear(); };
  addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); hush(); letGo(); deaf(); } });

  /* ---------- your own piano: the page listens (ear/ear.js, fetched when it is asked for) ---------- */
  const own = $(".own", box), talk = $(".btn", own); let ear = null, mic = null, asked = null, still = 0;
  own.hidden = !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const deaf = (why = hint) => {
    if (!asked) return; asked = ear = null; clearTimeout(still); if (mic) mic.stop(); mic = null; say.textContent = why;
    try { if (navigator.audioSession) navigator.audioSession.type = "auto"; } catch { /* older Safari */ } // (the page's other sounds are played as before)
    talk.classList.remove("hears"); talk.setAttribute("aria-pressed", "false"); demo.say(talk.lastElementChild, "Use my own piano");
  };
  const hears = (frame) => {
    if (!ear) return; talk.classList.toggle("hears", frame.sounding);
    const was = at, i = ear.push(frame); if (i < 0) return; if (still) { clearTimeout(still); still = 0; } if (i === was) return;
    const next = (i + 1) % TUNE.length; at = i; show(i); point(next); belief = TUNE.map((x, j) => +(j === next)); fresh = true; // (the keys go on from here)
    const k = keys[TUNE[i].n]; k.classList.add("on"); setTimeout(() => k.classList.remove("on"), 180);
    if (i === TUNE.length - 1) say.textContent = "That was the whole piece, and the page turned itself. Play it again?"; else if (say.textContent !== LISTENING) say.textContent = LISTENING;
  };
  const LISTENING = "Listening. Play Ode to Joy, both hands or only the melody. Start wherever you like, or stop and go back: it finds you.";
  talk.addEventListener("click", async () => {
    if (asked) return deaf();
    only("ear"); const mine = asked = {}; talk.setAttribute("aria-pressed", "true"); demo.say(talk.lastElementChild, "Stop listening"); say.textContent = "Allow the microphone, and this page listens.";
    try {
      const { Ear, Microphone } = await import("./ear/ear.js"); if (asked !== mine) return;
      try { if (navigator.audioSession) navigator.audioSession.type = "play-and-record"; } catch { /* older Safari */ }
      const m = new Microphone(hears, { noteMargin: Infinity, noteNear: 0, noiseAhead: 1e30 }); // (the tracker in ear.js was tuned on this hearing: with the app's, talking moves the place)
      m.onTrouble = (what) => {
        if (asked !== mine) return; if (what === "ended") deaf("The microphone was taken away. Tap the button to listen again.");
        else if (mic) say.textContent = what ? "Something else is using the microphone. This page listens again when it’s free." : LISTENING;
      };
      await m.start(); if (asked !== mine) return m.stop();
      mic = m; ear = new Ear(TUNE); if (at >= 0 && at < TUNE.length - 1) ear.from(at, page); say.textContent = LISTENING;
      still = setTimeout(() => { say.textContent = "Nothing heard yet. Play a little louder, or move closer to the piano."; }, 9000);
    } catch (e) {
      if (asked === mine) deaf(e.name === "NotAllowedError" ? "The microphone is blocked for this page. Allow it in your browser’s settings, or play the keys here." : e.name === "NotFoundError" ? "No microphone was found. You can still play the keys here." : "Listening didn’t start. Try again, or play the keys here.");
    }
  });
  new IntersectionObserver((e) => { if (!e[0].isIntersecting) deaf(); }).observe(box);

  /* ---------- the scan: every bar that was found can be heard ---------- */
  const scan = $(".found"); let voice = null, begin = 0, end = 0, lit = null;
  const BEGIN = [.68, 2.31, 4.05, 5.67, 7.54, 9.31, 10.77, 12.27, 14.06]; // when each bar begins in the recording (its written notes lined up with the played ones)
  const watch = () => { if (!lit) return; if (voice && !voice.seeking && voice.currentTime >= end) hush(); else requestAnimationFrame(watch); };
  const hush = () => { if (voice) voice.pause(); if (lit) lit.classList.remove("on"); lit = null; };
  scan.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const again = b === lit; hush(); if (again) return;
    only("scan"); const from = BEGIN[+b.dataset.bar] - .05, to = BEGIN[+b.dataset.bar + 1] - .06;
    if (!voice) { voice = new Audio("img/etude.m4a"); voice.addEventListener("loadedmetadata", () => { voice.currentTime = begin; }); voice.addEventListener("error", () => { hush(); voice = null; }); }
    end = to; lit = b; b.classList.add("on"); requestAnimationFrame(watch); const play = () => voice.play().catch((e) => { if (e.name !== "AbortError") hush(); }); // (AbortError: another bar was tapped meanwhile)
    if (voice.readyState) { voice.currentTime = from; play(); } else { begin = from; play(); }
  });
  if (!calm) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { scan.classList.add("seen"); o.disconnect(); } }, { threshold: .45 }).observe(scan); else scan.classList.add("seen");

  /* ---------- the stage: the light pages go dark once, as the lights do; then the divider is yours ---------- */
  const dim = $(".both input");
  if (!calm) {
    const to = +dim.value, set = (v) => { dim.value = v; dim.dispatchEvent(new Event("input")); }; let mine = false;
    dim.step = "any"; set(100);
    dim.addEventListener("input", (e) => { if (e.isTrusted) mine = true; }); // (a finger that only scrolls past takes nothing over)
    new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return;
      o.disconnect(); const from = performance.now() + 250;
      const step = (now) => { if (mine) { dim.step = "1"; return; } const x = Math.min(1, Math.max(0, (now - from) / 1100)); set(to + (100 - to) * (1 - x) ** 3); if (x < 1) requestAnimationFrame(step); else dim.step = "1"; };
      requestAnimationFrame(step);
    }, { threshold: .6 }).observe(dim);
  }

  /* ---------- mark it: a page to draw on ---------- */
  const paper = $(".paper"), ink = $("svg.ink", paper), tools = $(".tools", paper), mine = $(".mine", ink); let pen = null, color = "#c62626", line = null, by = null, pts = [];
  const disc = (b, k, half, still = false) => { const at = tools.style, l = b.offsetLeft + b.offsetWidth / 2 - half; tools.classList.toggle("still", still); tools.classList.toggle(`${k}back`, l < parseFloat(at.getPropertyValue(`--${k}l`))); at.setProperty(`--${k}l`, `${l}px`); at.setProperty(`--${k}r`, `${tools.clientWidth - l - 2 * half}px`); };
  new ResizeObserver(() => { if (!tools.offsetWidth) return; disc($('[data-color][aria-pressed="true"]', tools), "c", 14.5, true); tools.classList.add("ringed"); const b = $('[data-pen][aria-pressed="true"]', tools); if (b) disc(b, "", b.offsetWidth / 2, true); }).observe(tools);
  const pick = (t) => { pen = t; paper.classList.toggle("marking", !!t); tools.classList.toggle("on", !!t); for (const b of tools.querySelectorAll("[data-pen]")) { b.setAttribute("aria-pressed", String(b.dataset.pen === t)); if (b.dataset.pen === t) disc(b, "", b.offsetWidth / 2); } };
  const count = () => { $(".undo", tools).disabled = !mine.childElementCount; };
  tools.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pen) pick(pen === b.dataset.pen ? null : b.dataset.pen);
    else if (b.dataset.color) { color = b.dataset.color; for (const c of tools.querySelectorAll("[data-color]")) c.setAttribute("aria-pressed", String(c === b)); disc(b, "c", 14.5); if (!pen) pick("pen"); }
    else { if (mine.lastChild) mine.lastChild.remove(); count(); }
  });
  const spot = (e) => { const r = ink.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1400, (e.clientY - r.top) / r.height * 1150]; };
  const draw = () => { let d = `M${pts[0]}`; for (let i = 1; i < pts.length - 1; i++) d += `Q${pts[i]} ${(pts[i][0] + pts[i + 1][0]) / 2},${(pts[i][1] + pts[i + 1][1]) / 2}`; line.setAttribute("d", d + `L${pts[pts.length - 1]}`); };
  ink.addEventListener("touchstart", (e) => { if (pen || e.touches[0].touchType === "stylus") e.preventDefault(); }, { passive: false }); // (a finger scrolls until a pen is picked; the Apple Pencil always writes)
  ink.addEventListener("pointerdown", (e) => {
    if (e.button || (!pen && e.pointerType === "touch")) return;
    if (line && !(e.isPrimary && e.pointerType === by.type)) { if (by.type === "touch" && e.pointerType === "pen") line.remove(); else return; } // (the hand that rests on the page; a new first finger: the last line ended unseen)
    if (!pen) pick("pen"); by = { id: e.pointerId, type: e.pointerType };
    line = document.createElementNS("http://www.w3.org/2000/svg", "path"); line.setAttribute("class", pen); line.setAttribute("stroke", color); mine.append(line);
    ink.setPointerCapture(e.pointerId); pts = [spot(e)]; draw(); count();
  });
  ink.addEventListener("pointermove", (e) => { if (!line || e.pointerId !== by.id) return; const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of all.length ? all : [e]) pts.push(spot(c)); if (pts.length > 1) draw(); });
  for (const up of ["pointerup", "pointercancel"]) ink.addEventListener(up, (e) => { if (line && e.pointerId === by.id) line = null; });
  new IntersectionObserver((e) => { if (e[0].intersectionRatio < .5 && !line) pick(null); }, { threshold: .5 }).observe(paper); // (scrolled away: a finger scrolls again)

  // what is on it already is written before your eyes, once
  if (!calm) new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return; o.disconnect(); const was = $("img.written", paper);
    fetch(was.src).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => {
      const box = document.createElement("div"); box.className = "written wet"; box.innerHTML = t; was.replaceWith(box);
      new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); box.classList.add("write"); } }, { threshold: .6 }).observe(paper);
    }).catch(() => {}); // (it stays a picture)
  }, { rootMargin: "400px" }).observe(paper);

  /* ---------- the sign at the end: a globe one can turn ---------- */
  const sign = $(".sign"), rad = Math.PI / 180, view = 24 * rad, tilt = 23.5 * rad;
  // one line from the pole down, as wide as a slur in the middle and nothing at the edge or behind the pole (the drawing is tools/make_icons.cjs's)
  const pole = (lon) => {
    const lo = lon * rad, w = 18.9 * Math.max(0, Math.min(1, (Math.cos(lo) + .2) / .5)), run = []; if (!w) return "";
    for (let la = 90; la > -90; la -= 2) {
      const x = Math.cos(la * rad) * Math.sin(lo), y0 = Math.sin(la * rad), z0 = Math.cos(la * rad) * Math.cos(lo), y = y0 * Math.cos(view) - z0 * Math.sin(view), z = y0 * Math.sin(view) + z0 * Math.cos(view); if (z <= 0) break;
      run.push([545.8 + 249.1 * (x * Math.cos(tilt) - y * Math.sin(tilt)), 366.8 - 249.1 * (x * Math.sin(tilt) + y * Math.cos(tilt)), z]);
    }
    const side = (s) => run.map((p, i) => { const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], k = s * w * p[2] / Math.hypot(dx, dy); return `${(p[0] - dy * k).toFixed(1)} ${(p[1] + dx * k).toFixed(1)}`; });
    return `M${side(1).join("L")}L${side(-1).reverse().join("L")}Z`;
  };
  const globe = (svg) => {
    const lines = [...svg.querySelectorAll("[data-lon]")]; let turned = 22.5, speed = 0, hand = null, inView = false, then = 0;
    const paint = (now) => {
      const dt = Math.min(50, now - then); then = now; if (!inView || document.hidden) { then = 0; return; }
      if (hand === null) { speed += ((calm ? 0 : .007) - speed) * dt / 700; turned += speed * dt; } // (let go, it slows down to a turn in under a minute)
      for (const l of lines) l.setAttribute("d", pole(+l.dataset.lon + turned));
      if (!calm || hand !== null || Math.abs(speed) > .0005) requestAnimationFrame(paint); else then = 0;
    };
    const go = () => { if (!then && inView && !document.hidden) { then = performance.now(); requestAnimationFrame(paint); } };
    svg.addEventListener("pointerdown", (e) => { if (e.button) return; hand = { x: e.clientX, t: e.timeStamp }; speed = 0; svg.setPointerCapture(e.pointerId); go(); });
    svg.addEventListener("pointermove", (e) => { if (hand === null) return; const by = (e.clientX - hand.x) / svg.getBoundingClientRect().width * 140, dt = Math.max(1, e.timeStamp - hand.t); turned += by; speed = Math.max(-.5, Math.min(.5, by / dt)); hand = { x: e.clientX, t: e.timeStamp }; });
    for (const up of ["pointerup", "pointercancel"]) svg.addEventListener(up, (e) => { if (hand && e.timeStamp - hand.t > 120) speed = 0; hand = null; });
    new IntersectionObserver((e) => { inView = e[0].isIntersecting; go(); }).observe(svg); document.addEventListener("visibilitychange", go);
  };
  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return; o.disconnect();
    fetch("img/sign.svg").then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => { sign.innerHTML = t; globe(sign.firstElementChild); }).catch(() => {}); // (it stays a picture)
  }, { rootMargin: "300px" }).observe(sign);
})();

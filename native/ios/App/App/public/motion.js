// Motion that says something: where a thing comes from, where it goes. Short, nothing ever waits for it, and nothing moves
// for who asked the iPad for less motion. (What only appears and disappears is in styles.css.)

const MOVE = "cubic-bezier(.32, .72, 0, 1)"; // sets off at once, lands softly
const ours = "motion", stop = (el) => { for (const a of el.getAnimations()) if (a.id === ours) a.cancel(); };
export const calm = () => !Element.prototype.animate || matchMedia("(prefers-reduced-motion: reduce)").matches;

// The page turns from the top: the new first line is there at once, the line still being played goes last (back: the other
// way round). `old`: the units that were on the sheet and its `size` then, laid over the new ones; done(): they are gone.
export function wipe(sheet, old, size, back, done) {
  const cover = document.createElement("div"), inner = document.createElement("div");
  cover.className = "leaving"; cover.setAttribute("aria-hidden", "true"); [cover.style.width, cover.style.height] = size.map((n) => `${n}px`);
  inner.append(...old); cover.append(inner); sheet.append(cover);
  const far = back ? -101 : 101, how = { duration: 380, easing: MOVE, fill: "forwards" };
  inner.animate([{ transform: "none" }, { transform: `translateY(${-far}%)` }], how);
  const end = () => { cover.remove(); done(); };
  cover.animate([{ transform: "none" }, { transform: `translateY(${far}%)` }], how).finished.then(end, end);
  return cover;
}

// The same after a swipe: the page goes on the way the finger took it, as fast (back: the one before comes in over it).
// `at`: how far it was ({ x, far, v }, px and milliseconds; app.js, startPull)
export function slide(sheet, old, size, back, at, done) {
  const cover = document.createElement("div"), left = back ? Math.max(0, at.far - at.x) : at.far + Math.min(0, at.x);
  cover.className = "leaving"; cover.setAttribute("aria-hidden", "true"); [cover.style.width, cover.style.height] = size.map((n) => `${n}px`);
  const inner = document.createElement("div"); inner.append(...old); cover.append(inner);
  const how = { duration: Math.min(420, Math.max(200, (2.25 * left) / Math.max(.01, Math.abs(at.v)))), easing: MOVE, fill: "backwards" }; // (2.25: how steeply MOVE begins)
  let run;
  if (back) {
    // (the whole sheet comes in, with what is marked on the page; the old page in it stays where it is)
    cover.style.zIndex = "auto"; sheet.prepend(cover); run = sheet.animate({ translate: [`${-left}px`, "0px"] }, how); cover.animate({ translate: [`${left}px`, "0px"] }, how);
  } else { sheet.append(cover); run = cover.animate({ transform: [`translateX(${left - at.far}px)`, `translateX(${-at.far}px)`] }, { ...how, fill: "both" }); }
  const end = () => { cover.remove(); done(); };
  run.finished.then(end, end);
}
// What can't go further gives a little: ever less the harder it is pulled
export const band = (x, far) => Math.sign(x) * (1 - 1 / ((Math.abs(x) * .55) / far + 1)) * far * .5;

// A picture of a page flies from the place `a` to the place `b` (rectangles on the screen), all of it wide and tall at its big
// end, cut like the library's small page at the other. Resolves when it is there; it stays until it is removed.
export function fly(picture, a, b, small) {
  const el = document.createElement("div"), big = small === "a" ? b : a, little = small === "a" ? a : b;
  el.className = "flight"; el.setAttribute("aria-hidden", "true"); el.append(picture);
  Object.assign(el.style, { left: `${big.left}px`, top: `${big.top}px`, width: `${big.width}px`, height: `${big.height}px` });
  const k = Math.max(little.width / big.width, little.height / big.height); // (covers its place, from the top, as the small page does)
  const side = Math.max(0, (big.width - little.width / k) / 2), low = Math.max(0, big.height - little.height / k);
  const at = {
    big: { transform: "none", clipPath: "inset(0 0 0 0 round 0px)" },
    little: { transform: `translate(${little.left - big.left - side * k}px, ${little.top - big.top}px) scale(${k})`, clipPath: `inset(0 ${side}px ${low}px ${side}px round ${6 / k}px)` },
  };
  document.body.append(el);
  const run = el.animate(small === "a" ? [at.little, at.big] : [at.big, at.little], { duration: small === "a" ? 440 : 400, easing: MOVE, fill: "both" });
  return { el, there: run.finished.catch(() => {}) };
}

// A copy of something that has gone, where it was, for its last moment: over everything, and never in the way
function ghost(el, r, frames, ms) {
  Object.assign(el.style, { position: "fixed", zIndex: 40, left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, pointerEvents: "none" });
  el.setAttribute("aria-hidden", "true"); el.inert = true; el.classList.add("ghost");
  document.body.append(el);
  const end = () => el.remove(); el.animate(frames, { duration: ms, easing: "ease-out", fill: "forwards" }).finished.then(end, end);
}

// A list drawn anew: what is in both goes on from where it was (rows and cards carry data-glide); one or two that are
// taken out or put in are seen going and coming (more at once is another list, not a change to this one)
export function glide(box, draw, ms = 320, few = 2) {
  const find = () => (calm() || !box.offsetWidth ? [] : [...box.querySelectorAll("[data-glide]:not(.lifted)")].filter((e) => e.offsetWidth)); // (what is in the hand stays there)
  const before = find(), was = new Map(before.map((e) => [e.dataset.glide, e.getBoundingClientRect()]));
  draw();
  const now = was.size ? find() : [], left = new Set(now.map((e) => e.dataset.glide)), v = box.getBoundingClientRect();
  const gone = now.length ? before.filter((e) => !left.has(e.dataset.glide) && !e.isConnected) : [], come = now.filter((e) => !was.has(e.dataset.glide));
  now.forEach(stop); // (still on its way from before: it goes on from where it is to the new place)
  if (gone.length + come.length <= few) {
    for (const e of gone) { const r = was.get(e.dataset.glide); if (r.bottom > v.top && r.top < v.bottom) ghost(e, r, { opacity: [1, 0], scale: [1, .92] }, 180); }
    for (const e of come) e.animate({ opacity: [0, 1], scale: [.94, 1] }, { duration: 260, easing: MOVE, id: ours });
  }
  for (const e of now) {
    const a = was.get(e.dataset.glide), b = e.getBoundingClientRect(), dx = a ? a.left - b.left : 0, dy = a ? a.top - b.top : 0;
    if (Math.hypot(dx, dy) > 1) e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ms, easing: MOVE, id: ours });
  }
}

// One thing that changes its place and size goes there itself
export function morph(el, change) {
  if (!el) { change(); return; }
  const at = () => { const r = el.getBoundingClientRect(); return { left: `${r.left}px`, right: "auto", width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${r.height / 2}px`, transform: "none" }; };
  const a = at(); stop(el); el.style.transition = "none"; change(); const b = at(); el.style.transition = "";
  el.animate([a, b], { duration: 380, easing: MOVE, id: ours });
}

// A button that now does something else says so: the old word leaves upwards, the new one comes from below, and the button
// takes its new width on the way. `sign`: its picture ([<use>, "#i-stop"]).
export function say(el, text, sign) {
  if (el.textContent === text) return;
  const b = el.closest("button"), r = el.getBoundingClientRect(), wide = b.offsetWidth, draw = () => { el.textContent = text; if (sign) sign[0].setAttribute("href", sign[1]); };
  if (calm() || !r.width || !el.checkVisibility?.({ opacityProperty: true })) return draw();
  const s = getComputedStyle(el), old = document.createElement("span"); old.textContent = el.textContent;
  Object.assign(old.style, { font: s.font, letterSpacing: s.letterSpacing, color: s.color, whiteSpace: "nowrap", display: "grid", placeItems: "center", lineHeight: 1 });
  draw();
  const how = { duration: 240, easing: MOVE, id: ours }, own = el === b, now = b.offsetWidth;
  ghost(old, r, { opacity: [1, 0], translate: ["0 0", "0 -9px"] }, 130);
  if (!own) el.animate({ opacity: [0, 1], translate: ["0 9px", "0 0"] }, how);
  else el.animate({ color: ["transparent", "transparent", getComputedStyle(el).color] }, how); // (the word is the whole button: it can only fade in)
  sign?.[0].ownerSVGElement.animate({ opacity: [0, 1], scale: [.5, 1] }, how);
  if (Math.abs(now - wide) > 1) b.animate({ width: [`${wide}px`, `${now}px`] }, { ...how, duration: 300 });
}

// The mark of the chosen one of several glides to the next one, the same everywhere: the edge in front first, the other catches up
// (styles.css .pilled: pills, tools, the ring around a color, stamps)
export function pills(rows) {
  const last = new WeakMap(); // when a row's mark set off
  const place = (row, still) => {
    const b = row.querySelector('[aria-pressed="true"], [data-on="true"]'), s = row.style;
    if (!b || !b.offsetWidth) { row.classList.remove("pilled"); return; }
    const l = b.offsetLeft, old = parseFloat(s.getPropertyValue("--l"));
    if (still && performance.now() - last.get(row) < 450) still = false; // (the chosen word is bolder: the row changes its size by a hair, and the mark goes on)
    if (!still && row.classList.contains("pilled")) last.set(row, performance.now());
    row.classList.toggle("still", still || !row.classList.contains("pilled"));
    if (l !== old) row.classList.toggle("leftward", l < old);
    for (const [k, v] of [["--l", l], ["--r", row.clientWidth - l - b.offsetWidth], ["--y", b.offsetTop], ["--h", b.offsetHeight]]) s.setProperty(k, `${v}px`);
    row.classList.add("pilled");
  };
  const sizes = new ResizeObserver((list) => list.forEach((e) => place(e.target, true))); // (also when its panel opens)
  const choices = new MutationObserver((list) => new Set(list.map((m) => m.target.closest(ROWS))).forEach((row) => row && place(row, false)));
  for (const row of rows) { sizes.observe(row); choices.observe(row, { subtree: true, childList: true, attributeFilter: ["aria-pressed", "data-on", "hidden"] }); }
}
export const landed = () => new Promise((yes) => setTimeout(yes, calm() ? 0 : 440)); // for heavy work that would hold it up
export const ROWS = ".segmented, .tools, .colors, .stamps";

// What a choice shows below it comes in from the side the mark went to (1: from the right; deeper into something is to the right too)
export function arrive(el, side) {
  if (!side || calm() || !el.offsetWidth) return; stop(el);
  el.animate({ opacity: [0, 1], translate: [`${28 * Math.sign(side)}px 0`, "0 0"] }, { duration: 320, easing: MOVE, id: ours });
}
// A box that is higher or lower than it `was` gets there in a moment
export function stretch(el, was, now, how = {}) {
  stop(el); now ??= el.offsetHeight; if (calm() || !was || Math.abs(now - was) < 2) return null;
  return el.animate({ height: [`${was}px`, `${now}px`], overflow: ["hidden", "hidden"] }, { duration: 320, easing: MOVE, id: ours, ...how });
}
// A foldout (<details>) opens and closes like a drawer, wherever it is
export function unfold(e) {
  const d = e.target.closest?.("summary")?.parentElement; if (!d || e.defaultPrevented || calm()) return;
  e.preventDefault(); const shut = d.open && !("shut" in d.dataset), was = d.offsetHeight; stop(d); delete d.dataset.shut;
  if (!shut) { d.open = true; stretch(d, was); return; }
  d.open = false; const low = d.offsetHeight; d.open = true; d.dataset.shut = ""; // (open until it is closed; its arrow turns at once)
  const run = stretch(d, was, low, { fill: "forwards" }), end = () => { d.open = false; delete d.dataset.shut; run?.cancel(); };
  if (run) run.finished.then(end, () => {}); else end();
}
// A bar whose contents or side change: its ground grows or shrinks to the new shape, what stays goes to its new place, what is new comes in
export function reshape(bar, change) {
  if (calm() || !bar.offsetWidth) return change();
  const old = bar.previousElementSibling?.classList.contains("ground") ? bar.previousElementSibling : null, from = (old || bar).getBoundingClientRect(), home = bar.offsetParent.getBoundingClientRect(), ground = bar.cloneNode(false);
  bar.style.transition = "none"; glide(bar, change, 320, 9); const to = bar.getBoundingClientRect(); bar.offsetWidth; bar.style.transition = ""; old?.remove();
  const at = (r) => ({ left: `${r.left - home.left}px`, top: `${r.top - home.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  ground.removeAttribute("id"); ground.setAttribute("aria-hidden", "true"); delete ground.dataset.dock; ground.classList.remove("dragging", "dodge", "bare"); ground.classList.add("ground"); Object.assign(ground.style, at(to)); bar.before(ground); bar.classList.add("bare");
  const end = () => { if (ground.isConnected) { ground.remove(); bar.classList.remove("bare"); } }; ground.animate([at(from), at(to)], { duration: 320, easing: MOVE }).finished.then(end, end);
}

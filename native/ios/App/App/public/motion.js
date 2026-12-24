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

// A list drawn anew: what is in both goes on from where it was (rows and cards carry data-glide)
export function glide(box, draw, ms = 320) {
  const find = () => (calm() || !box.offsetWidth ? [] : [...box.querySelectorAll("[data-glide]:not(.lifted)")]); // (what is in the hand stays there)
  const was = new Map(find().map((e) => [e.dataset.glide, e.getBoundingClientRect()]));
  draw();
  const now = was.size ? find() : [];
  now.forEach(stop); // (still on its way from before: it goes on from where it is to the new place)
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

// The pill of a row of choices glides to the chosen one: the edge in front first, the other catches up (styles.css .segmented)
export function pills(rows) {
  const place = (row, still) => {
    const b = row.querySelector('[aria-pressed="true"]'), s = row.style;
    if (!b || !b.offsetWidth) { row.classList.remove("pilled"); return; }
    const l = b.offsetLeft, r = row.clientWidth - l - b.offsetWidth, old = parseFloat(s.getPropertyValue("--l"));
    row.classList.toggle("still", still || !row.classList.contains("pilled"));
    row.classList.toggle("leftward", l < old);
    s.setProperty("--l", `${l}px`); s.setProperty("--r", `${r}px`);
    row.classList.add("pilled");
  };
  const sizes = new ResizeObserver((list) => list.forEach((e) => place(e.target, true))); // (also when its panel opens)
  const choices = new MutationObserver((list) => new Set(list.map((m) => m.target.closest(".segmented"))).forEach((row) => row && place(row, false)));
  for (const row of rows) { sizes.observe(row); choices.observe(row, { subtree: true, childList: true, attributeFilter: ["aria-pressed", "hidden"] }); }
}

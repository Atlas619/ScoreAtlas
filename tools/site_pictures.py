"""The website's pictures, from what tools/make_site_pictures.cjs made: python3 tools/site_pictures.py IN etude.pdf
Writes site/img/*.webp and puts the bar boxes and the followed performance into site/index.html (its BARS and LINE), and the
practice session drawn as a path (IN/practice: timeline.json, and truth.json with [second, bar] of what was played)."""
import json, os, re, subprocess, sys, tempfile
from PIL import Image, ImageFilter, ImageMath, ImageOps

src, pdf = sys.argv[1:3]
site = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
save = lambda im, name, q=82: im.convert("RGB").save(f"{site}/img/{name}.webp", quality=q, method=6)
shot = lambda name: Image.open(f"{src}/{name}.png")
fit = lambda im, w: im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
bars = json.load(open(f"{src}/bars.json"))

with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["pdftoppm", "-r", "300", "-gray", "-png", pdf, f"{tmp}/p"], check=True)
    pages = [Image.open(f"{tmp}/{f}").convert("RGB") for f in sorted(os.listdir(tmp))]
for i, p in enumerate(pages):  # as sharp as print, eight grays: the camera goes close
    p.convert("L").quantize(8).convert("RGB").save(f"{site}/img/etude-{i + 1}.webp", lossless=True, method=6)

# the top of the first page as an old scan, with a frame around every bar that was found (they appear one after another)
p, (x0, y0, cw, ch) = pages[0].convert("L"), (60, 560, 2360, 1770)
rough = Image.effect_noise((cw // 5, ch // 5), 60).resize((cw, ch), Image.BICUBIC)
shade = Image.linear_gradient("L").rotate(90).resize((cw, ch))
scan = p.crop((x0, y0, x0 + cw, y0 + ch)).filter(ImageFilter.GaussianBlur(1.5))
scan = ImageMath.lambda_eval(lambda a: a["convert"](a["min"](a["max"](a["ink"] * 186 / 255 + 42 + (a["rough"] - 128) / 16 + a["shade"] * 22 / 255, 0), 255), "L"), ink=scan, rough=rough, shade=shade)
save(fit(ImageOps.colorize(scan, "#2a2622", "#fbf8f1", blackpoint=40, whitepoint=240), 1500), "scan", 62)
found = [((x * p.width / 1000 - x0) / cw, (y * p.height / 1000 - y0) / ch, w * p.width / 1000 / cw, h * p.height / 1000 / ch) for page, x, y, w, h in bars if page == 0]
frames = "".join(f'<i style="--n:{n};left:{x:.2%};top:{y:.2%};width:{w:.2%};height:{h:.2%}"></i>' for n, (x, y, w, h) in enumerate(b for b in found if b[1] < 1))

marks = shot("marks")
save(fit(marks.crop((0, 0, marks.width, marks.width * 3 // 4)), 1400), "marks")
save(fit(shot("history"), 1251), "history")
save(fit(shot("stage"), 1791), "stage")
save(fit(shot("day"), 1791), "day")

# the practice session: each bar played (gray), and where the app was (blue)
played, shown = json.load(open(f"{src}/practice/truth.json")), json.load(open(f"{src}/practice/timeline.json"))
end, W, H, top = shown[-1][0], 1000, 360, max(b for _, b in played) + 1
X, Y = lambda t: round(t * W / end, 1), lambda b: round(H - (b - .5) * H / top, 1)
runs, cur = [], []
for (t, b), (t2, b2) in zip(played, played[1:] + [[end, 0]]):  # one line for every passage played without stopping
    cur.append((t, b))
    if b2 != b + 1:
        runs.append(cur + [(min(t2 - .8, t + 2), b + 1)])
        cur = []
gray = "".join("M" + " L".join(f"{X(t)} {Y(b - .5)}" for t, b in run) for run in runs)
blue, last = "", None  # (joined from bar to bar, broken where it jumped)
for (t, _, k), (t2, *_) in zip(shown, shown[1:]):
    if k < 0:
        continue
    blue += f"L{X(t)} {Y(k + .5)}" if last == k - 1 else (f"H{X(jumped)}" if last is not None else "") + f"M{X(t)} {Y(k + .5)}"
    last, jumped = k, t2
blue += f"H{X(jumped)}"
starts = [next(i for i, b in enumerate(bars) if b[0] == p) + 1 for p in (1, 2)]  # the first bar of pages 2 and 3
lines = "".join(f'<path class="edge" d="M0 {Y(b - .5)}H{W}"/><text x="{W}" y="{Y(b - .5) - 10}" text-anchor="end">Page {p}</text>' for p, b in zip((2, 3), starts))
says = ["Bars 1 to 8", "Back to 5", "Again", "And on", "Skips to 25", "Back to 21"]
words = "".join(f'<text class="say" x="{X(run[0][0])}" y="{Y(run[0][1] - .5) + 30}">{say}</text>' for run, say in zip(runs, says))
path = f'{lines}<g class="run"><path class="played" d="{gray}"/><path class="followed" d="{blue}"/>{words}</g>'

page = open(f"{site}/index.html").read()
squeeze = lambda x: json.dumps(x, separators=(",", ":"))
line = [[0, 0, -1]] + [[round(t, 1), p, k] for t, p, k in json.load(open(f"{src}/timeline.json")) if t < 161.7]  # (up to the last chord's end)
for start, value, stop in (("const BARS = ", squeeze(bars), ";"), ("const LINE = ", squeeze(line), ";"), ("<!-- path -->", path, "<!-- /path -->"), ("<!-- frames -->", frames, "<!-- /frames -->")):
    i = page.index(start) + len(start)
    page = page[:i] + value + page[page.index(stop, i):]
open(f"{site}/index.html", "w").write(page)

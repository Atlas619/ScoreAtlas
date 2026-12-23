"""The website's pictures, from what tools/make_site_pictures.cjs made: python3 tools/site_pictures.py IN etude.pdf
Writes site/img/*.webp and puts the bar boxes into site/index.html (its BARS)."""
import json, os, re, subprocess, sys, tempfile
from PIL import Image, ImageDraw

src, pdf = sys.argv[1:3]
site = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
save = lambda im, name, q=82: im.convert("RGB").save(f"{site}/img/{name}.webp", quality=q, method=6)
shot = lambda name: Image.open(f"{src}/{name}.png")
fit = lambda im, w: im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
bars = json.load(open(f"{src}/bars.json"))

with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["pdftoppm", "-r", "300", "-l", "2", "-gray", "-png", pdf, f"{tmp}/p"], check=True)
    pages = [Image.open(f"{tmp}/{f}").convert("RGB") for f in sorted(os.listdir(tmp))]
for i, p in enumerate(pages):
    save(fit(p, 1240), f"etude-{i + 1}", 78)

# two lines of the first page, with the frame of every bar that was found
p = pages[0].copy()
lay = Image.new("RGBA", p.size, (0, 0, 0, 0))
d = ImageDraw.Draw(lay)
for page, x, y, w, h in bars:
    if page == 0:
        x, y, w, h = x * p.width / 1000, y * p.height / 1000, w * p.width / 1000, h * p.height / 1000
        d.rounded_rectangle((x + 6, y, x + w - 6, y + h), 16, fill=(0, 104, 219, 20), outline=(0, 104, 219, 190), width=4)
p = Image.alpha_composite(p.convert("RGBA"), lay)
x0, y0 = 60, 1000
save(fit(p.crop((x0, y0, x0 + 1680, y0 + 1260)), 1400), "read")

marks = shot("marks")
save(fit(marks.crop((0, 0, marks.width, marks.width * 3 // 4)), 1400), "marks")
save(fit(shot("history"), 1251), "history")
save(fit(shot("stage"), 1791), "stage")

page = open(f"{site}/index.html").read()
open(f"{site}/index.html", "w").write(re.sub(r"const BARS = .*?;", "const BARS = " + json.dumps(bars, separators=(",", ":")) + ";", page, count=1))

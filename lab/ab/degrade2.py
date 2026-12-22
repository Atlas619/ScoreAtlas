# Make a clean rendered PDF look like a home scan of a bound book (or a phone photo of one):
# curved lines near the spine, a small tilt, blur, gray paper, uneven light, noise, JPEG, pencil marks.
# python3 degrade.py IN.pdf OUT.pdf SEED [severity 0..2]
import sys, os, io, subprocess, tempfile, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import cv2

src, dst, seed = sys.argv[1], sys.argv[2], sys.argv[3]
sev = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
rng = random.Random(seed)
class Off:  # NOPENCIL=1: the same page without the pencil marks (the dice are still thrown)
    def __getattr__(self, k): return lambda *a, **b: None
tmp = tempfile.mkdtemp()
# drawn at 900 dpi and averaged down, as a scanner sees it: at 300 dpi pdftoppm rounds a staff line of 1.5 dots to 1 (mu6 read with 61% of its notes right for that reason alone)
pages = range(1, 1 + int(next(l for l in subprocess.run(["pdfinfo", src], capture_output=True, text=True, check=True).stdout.splitlines() if l.startswith("Pages:")).split()[1]))
Image.MAX_IMAGE_PIXELS = None
fonts = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts.txt")).read().split()  # their order belongs to the dice: the same on every computer
out = []
for k, f in enumerate(pages):
    big = np.asarray(Image.open(io.BytesIO(subprocess.run(["pdftoppm", "-r", "900", "-gray", "-f", str(f), "-l", str(f), src], capture_output=True, check=True).stdout)))
    img = cv2.resize(big, (round(big.shape[1] / 3), round(big.shape[0] / 3)), interpolation=cv2.INTER_AREA).astype(np.float32)
    H, W = img.shape
    # ink and paper levels
    paper = rng.uniform(205, 240); ink = rng.uniform(15, 70)
    a = img / 255.0
    img = ink + (paper - ink) * a
    # pencil marks (before warping: they bend with the page)
    pil = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    dr = Off() if os.environ.get('NOPENCIL') else ImageDraw.Draw(pil)
    for _ in range(int(rng.uniform(2, 10) * sev)):
        g = int(rng.uniform(110, 175))
        x, y = rng.uniform(0.08, 0.92) * W, rng.uniform(0.05, 0.95) * H
        kind = rng.random()
        if kind < 0.5 and fonts:  # fingering numbers
            ft = ImageFont.truetype(rng.choice(fonts), int(rng.uniform(28, 55)))
            dr.text((x, y), str(rng.randint(1, 5)), fill=g, font=ft)
        elif kind < 0.75:  # a circle or an arc around something
            r = rng.uniform(25, 80); dr.arc([x - r, y - r * 0.7, x + r, y + r * 0.7], rng.uniform(0, 90), rng.uniform(250, 360), fill=g, width=int(rng.uniform(2, 4)))
        else:  # a slanted line / hairpin
            dr.line([x, y, x + rng.uniform(-200, 200), y + rng.uniform(-30, 30)], fill=g, width=int(rng.uniform(2, 4)))
    img = np.asarray(pil, dtype=np.float32)
    # curvature near the spine (left on odd pages, right on even ones) plus a gentle bow
    spineLeft = (k % 2 == 1)
    A = rng.uniform(8, 35) * sev; w = rng.uniform(120, 380); B = rng.uniform(0, 10) * sev
    xs = np.arange(W, dtype=np.float32)
    d = xs if spineLeft else (W - 1 - xs)
    prof = A * np.exp(-d / w)
    bow = B * np.sin(np.pi * xs / W)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rel = (yy - H / 2) / (H / 2)
    dy = prof[None, :] * (0.4 + 0.6 * rel) + bow[None, :]
    dx = (-1 if spineLeft else 1) * 0.35 * prof[None, :] * np.ones_like(yy)
    # tilt
    ang = math.radians(rng.uniform(-0.8, 0.8) * sev)
    cx, cy = W / 2, H / 2
    mx = cx + (xx - cx) * math.cos(ang) - (yy - cy) * math.sin(ang) + dx
    my = cy + (xx - cx) * math.sin(ang) + (yy - cy) * math.cos(ang) + dy
    img = cv2.remap(img, mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=float(paper))
    # spine shadow and uneven light
    shade = 1 - rng.uniform(0.05, 0.25) * sev * np.exp(-d / rng.uniform(60, 150))
    grad = 1 + rng.uniform(-0.08, 0.08) * (xx / W - 0.5) + rng.uniform(-0.08, 0.08) * (yy / H - 0.5)
    img = img * shade[None, :] * grad
    # optics: lower resolution, blur, noise
    s = rng.uniform(0.55, 0.95) if sev > 0.5 else 1.0
    if s < 1:
        small = cv2.resize(img, (int(W * s), int(H * s)), interpolation=cv2.INTER_AREA)
        img = cv2.resize(small, (W, H), interpolation=cv2.INTER_LINEAR)
    img = cv2.GaussianBlur(img, (0, 0), rng.uniform(0.4, 1.1) * max(0.5, sev))
    img = img + np.random.default_rng(int.from_bytes((seed + str(k)).encode()[-7:], 'big') % 2**32).normal(0, rng.uniform(3, 9) * sev, img.shape)
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    jp = os.path.join(tmp, f"j{k:03d}.jpg")
    im.save(jp, quality=int(rng.uniform(55, 85)))
    out.append(Image.open(jp).convert("L"))
out[0].save(dst, save_all=True, append_images=out[1:], resolution=300.0)
subprocess.run(["rm", "-rf", tmp])
print(len(out), "pages")

# faults.py IN.pdf OUT.pdf N: the pages of a piece as if photographed with fault number N, then cropped and straightened as the scanner will do it (docs/scanner.md, test 1); the last line of the output: what was done, as JSON
# N 0: a good photo. 1-14: one fault each, twice, at a random strength. 15-20: all of them at once, weaker. The same N gives the same photo again (for measuring what can be seen in it: faults.py IN.pdf - N writes photo-PAGE.png)
import sys, subprocess, glob, tempfile, json, os, numpy as np, cv2
from PIL import Image
src, out, n = sys.argv[1], sys.argv[2], int(sys.argv[3]); rng = np.random.default_rng(1000 + n + sum(map(ord, os.path.basename(os.environ.get('TAG', src))))); d = tempfile.mkdtemp(dir='/tmp')
#        good, worst (a photo of 12 megapixels, 4032 high)
F = dict(blur=(.6, 4.5), move=(0, 24), dark=(1.5, 26), shadow=(0, .85), angle=(.006, .13), far=(.95, .28), bend=(3, 75))
u = {k: 0. for k in F}
if 1 <= n <= 14: u[list(F)[(n - 1) % 7]] = float(rng.uniform(.03, 1))
elif n > 14: u = {k: float(rng.uniform(0, .45)) for k in F}
P = {k: a + (b - a) * u[k] for k, (a, b) in F.items()}
subprocess.run(['pdftoppm', '-scale-to', '3300', '-png', src, d + '/p'], check=True); pages = []; H, W = 4032, 3024; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); turn = rng.uniform(0, 2 * np.pi)
for i, f in enumerate(sorted(glob.glob(d + '/p*.png'))):
    im = cv2.imread(f, 0).astype(np.float32); h, w = im.shape; s = min(W / w, H / h) * P['far']; x0, y0 = (W - w * s) / 2, (H - h * s) / 2
    to = (np.float32([[x0, y0], [x0 + w * s, y0], [x0 + w * s, y0 + h * s], [x0, y0 + h * s]]) + rng.uniform(-P['angle'], P['angle'], (4, 2)).astype(np.float32) * [w * s, h * s]).astype(np.float32)
    mid = np.float32([W / 2, H / 2]); to = (to - (to.max(0) + to.min(0)) / 2); to = to * min(1, .97 * W / np.ptp(to[:, 0]), .97 * H / np.ptp(to[:, 1])) + mid # (the whole page is in the picture: cut off is another fault, seen from the corners)
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32); im = cv2.remap(im, X, Y + P['bend'] * np.sin(np.pi * X / w) ** 2, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    if os.environ.get('CAMERA'): # the angle as a camera sees a flat page held at a slant (the corners moved by themselves are a view that no flat page gives: docs/scanner.md)
        f = rng.uniform(.72, .85) * H; t = P['angle'] / .13 * np.radians(40); p = rng.uniform(0, 2 * np.pi); r = np.radians(rng.uniform(-3, 3)); q = np.float32([[-w, -h], [w, -h], [w, h], [-w, h]]) * s / 2 @ np.float32([[np.cos(r), np.sin(r)], [-np.sin(r), np.cos(r)]])
        along = q @ [np.cos(p), np.sin(p)]; side = q @ [-np.sin(p), np.cos(p)]; k = f / (f + along * np.sin(t)); along = along * np.cos(t) * k; side = side * k; to = np.stack([along * np.cos(p) - side * np.sin(p), along * np.sin(p) + side * np.cos(p)], 1).astype(np.float32)
        to = to - (to.max(0) + to.min(0)) / 2; to = (to * min(1, .97 * W / np.ptp(to[:, 0]), .97 * H / np.ptp(to[:, 1])) + mid).astype(np.float32) # (shifted to the middle: a few pixels of crop, as phones do)
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), to); page = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_AREA); mask = cv2.warpPerspective(np.ones((h, w), np.float32), M, (W, H)); im = page * mask + 70 * (1 - mask)
    # light: always a little from one side; the shadow: a hand or a head over a part of the page, with a soft edge
    g = ((xx / W - .5) * np.cos(turn) + (yy / H - .5) * np.sin(turn)) / .7 + .5; light = 1 - .1 * np.clip(g, 0, 1); cx, cy, a = rng.uniform(.1, .9) * W, rng.uniform(.3, 1) * H, rng.uniform(.25, .5)
    light *= 1 - P['shadow'] / (1 + np.exp((np.hypot((xx - cx) / (W * a), (yy - cy) / (H * a)) - 1) * 9)); im = im * light
    im = cv2.GaussianBlur(im, (0, 0), P['blur'])
    if P['move'] >= 2: L = int(P['move']) | 1; K = np.zeros((L, L), np.float32); t = turn * 2; cv2.line(K, (round(L / 2 - np.cos(t) * L / 2), round(L / 2 - np.sin(t) * L / 2)), (round(L / 2 + np.cos(t) * L / 2), round(L / 2 + np.sin(t) * L / 2)), 1); im = cv2.filter2D(im, -1, K / K.sum())
    im = np.clip(im * 228 / np.percentile(im, 97) + cv2.GaussianBlur(rng.normal(0, 1, im.shape).astype(np.float32), (0, 0), .8) * 2.2 * P['dark'], 0, 255) # (a dark room: the camera makes it bright again, and grainy)
    if out == '-': cv2.imwrite(f'photo-{i}.png', im.astype(np.uint8)); print(json.dumps(to.tolist())); continue
    if out.endswith('/'): # the whole photo in color, on a wooden desk, and the corners a page finder would give: for the scanner itself (scanit.mjs)
        q = np.random.default_rng(7 + n * 31 + i); wood = cv2.resize(cv2.GaussianBlur(q.normal(0, 1, (H // 8, W // 200)).astype(np.float32), (0, 0), 1), (W, H), interpolation=cv2.INTER_CUBIC) * 40 + 90; wood = wood * light * 228 / 250; m = cv2.GaussianBlur(mask, (0, 0), max(.6, P['blur']))[..., None]
        c = im[..., None] * np.float32([.82, .94, 1.0]) * m + wood[..., None] * np.float32([.45, .7, 1.0]) * (1 - m); cv2.imwrite(f'{out}{i:03d}.jpg', c.clip(0, 255).astype(np.uint8), [1, 92]); json.dump(((to + rng.uniform(-.006, .006, (4, 2)).astype(np.float32) * [W, H]) / [W, H]).tolist(), open(f'{out}{i:03d}.json', 'w')); pages.append(0); continue
    im = cv2.imdecode(cv2.imencode('.jpg', im.astype(np.uint8), [1, 88])[1], 0); k = 3300 / max(h, w); w2, h2 = round(w * k), round(h * k); corner = to + rng.uniform(-.003, .003, (4, 2)).astype(np.float32) * [W, H] # (the page finder is a few pixels off)
    pages.append(Image.fromarray(cv2.warpPerspective(im, cv2.getPerspectiveTransform(corner.astype(np.float32), np.float32([[0, 0], [w2, 0], [w2, h2], [0, h2]])), (w2, h2), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)))
if pages and not out.endswith('/'): pages[0].save(out, save_all=True, append_images=pages[1:], resolution=3300 / 11, quality=88)
print(json.dumps(dict(n=n, pages=len(pages), **{k: round(v, 3) for k, v in P.items()})))

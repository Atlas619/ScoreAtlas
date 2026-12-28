# photo.py IN.pdf OUT.pdf LEVEL [SEED]: pages as if photographed with a phone: 0 as they are, 1 with care (almost straight, soft light), 2 in passing (at an angle, light from one side, a shadow, the page not flat)
import sys, subprocess, glob, tempfile, numpy as np, cv2
from PIL import Image
src, out, lv = sys.argv[1], sys.argv[2], int(sys.argv[3]); ONLY = __import__('os').environ.get('ONLY', 'angle bend light blur').split(); rng = np.random.default_rng(int(sys.argv[4]) if len(sys.argv) > 4 else 1); d = tempfile.mkdtemp(dir='.'); subprocess.run(['pdftoppm', '-scale-to', '3300', '-png', src, d + '/p'], check=True); pages = []
for f in sorted(glob.glob(d + '/p*.png')):
    im = cv2.imread(f).astype(np.float32); h, w = im.shape[:2]
    if lv:
        H, W = 4032, 3024; k = [0, .015, .045][lv] * ('angle' in ONLY); s = min(W / w, H / h) * (.93 if lv == 2 else .96); x0, y0 = (W - w * s) / 2, (H - h * s) / 2; box = np.float32([[x0, y0], [x0 + w * s, y0], [x0 + w * s, y0 + h * s], [x0, y0 + h * s]]); to = box + rng.uniform(-k, k, (4, 2)).astype(np.float32) * [W, H]; M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), to.astype(np.float32))
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); A = [0, 5, 22][lv] * ('bend' in ONLY); im = cv2.remap(im, xx, yy + A * np.sin(np.pi * xx / w) ** 2, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        desk = np.full((H, W, 3), (52, 66, 88), np.float32) + rng.normal(0, 6, (H, W, 1)).astype(np.float32); page = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_AREA); mask = cv2.warpPerspective(np.ones((h, w), np.float32), M, (W, H)); im = page * mask[..., None] + desk * (1 - mask[..., None])
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); a = rng.uniform(0, 2 * np.pi); g = ((xx / W - .5) * np.cos(a) + (yy / H - .5) * np.sin(a)) / .7 + .5; light = 1 - [0, .2, .45][lv] * np.clip(g, 0, 1)
        if lv == 2: cx, cy = rng.uniform(.2, .8) * W, rng.uniform(.5, 1) * H; light *= 1 - .3 / (1 + np.exp((np.hypot((xx - cx) / (W * .35), (yy - cy) / (H * .3)) - 1) * 9))
        light = light if 'light' in ONLY else 1 + 0 * light; im = im * light[..., None] * np.float32([.86, .95, 1.0]); im *= 228 / np.percentile(im, 97); im = cv2.GaussianBlur(im, (0, 0), [0, .9, 1.5][lv]) + rng.normal(0, [0, 2.5, 5][lv], im.shape).astype(np.float32) if 'blur' in ONLY else im
    im = np.clip(im, 0, 255).astype(np.uint8); H, W = im.shape[:2]; z = 3300 / max(H, W); im = cv2.resize(im, (round(W * z), round(H * z)), interpolation=cv2.INTER_AREA); pages.append(Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)))
pages[0].save(out, save_all=True, append_images=pages[1:], resolution=3300 / 11, quality=85)

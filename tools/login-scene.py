#!/usr/bin/env python3
"""Paint the log-in page's background: a seat at the bar, late in the evening.

Out-of-focus bottles on lit shelves, a polished counter, and on it the bar's own
books, with a Kir Royale, an Old Fashioned and a candle painted in finer detail
(login_art.py). The form is live, on the right.

Run from the repo root, after build-assets.py:
    python3 tools/login-scene.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import login_art

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
W, H = 2400, 1350
EDGE = 905            # the far edge of the counter
rng = np.random.default_rng(12)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
arr = lambda im: np.asarray(im.convert('RGB')).astype(np.float32)
pic = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
gb = lambda a, r: arr(pic(a).filter(ImageFilter.GaussianBlur(r)))
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
glow = lambda cx, cy, rx, ry: np.exp(-(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2))[..., None]
screen = lambda a, b: 255 - (255 - a) * (255 - np.clip(b, 0, 255)) / 255

# ------------------------------------------------------------- back wall --
wall = np.zeros((H, W, 3), np.float32) + (34, 13, 8)
wall += glow(900, 420, 1100, 520) * (34, 13, 5)
im = pic(wall); d = ImageDraw.Draw(im, 'RGBA')
glass = [(168, 70, 18), (206, 100, 26), (136, 34, 16), (112, 64, 20), (92, 66, 26), (214, 130, 48), (128, 26, 18), (178, 84, 28)]
for shelf, tall in ((398, 250), (742, 262)):
    d.rectangle([0, shelf - tall - 40, W, shelf], fill=(96, 36, 12, 70))          # light behind the bottles
    x = -30
    while x < W + 40:
        w = int(rng.uniform(46, 84)); h = int(tall * rng.uniform(.62, .98)); c = glass[rng.integers(len(glass))]
        if rng.random() < .13: x += int(rng.uniform(50, 130)); continue
        neck = w * rng.uniform(.26, .36); sh = h * rng.uniform(.28, .42); mid = x + w / 2; top = shelf - h
        d.rounded_rectangle([x, top + sh, x + w, shelf], 9, fill=c)
        d.polygon([(x, top + sh + 10), (mid - neck / 2, top + sh * .62), (mid + neck / 2, top + sh * .62), (x + w, top + sh + 10)], fill=c)
        d.rectangle([mid - neck / 2, top, mid + neck / 2, top + sh * .7], fill=tuple(int(v * .8) for v in c))
        if rng.random() < .6: d.rectangle([x + 3, shelf - h * .42, x + w - 3, shelf - h * .16], fill=(236, 160, 88, 110))
        d.rectangle([x + w * .14, top + sh + 16, x + w * .26, shelf - 14], fill=(255, 206, 140, 120))
        x += w + int(rng.uniform(8, 24))
    d.rectangle([0, shelf, W, shelf + 16], fill=(120, 52, 22)); d.rectangle([0, shelf, W, shelf + 3], fill=(255, 176, 98))
back = gb(arr(im), 14) * (.98, .86, .74)
# lamps far behind, out of focus
lamps = Image.new('RGB', (W, H)); d = ImageDraw.Draw(lamps)
for _ in range(34):
    x, y, r = rng.uniform(0, W), rng.uniform(30, 800), rng.uniform(16, 46); k = rng.uniform(.18, .62)
    layer = Image.new('RGB', (W, H)); ImageDraw.Draw(layer).ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(v * k) for v in ((255, 150, 62), (255, 118, 40), (255, 178, 92))[rng.integers(3)]))
    lamps = Image.fromarray(np.maximum(np.asarray(lamps), np.asarray(layer)))
back = screen(back, gb(arr(lamps), 5) * .66)
back *= (.60 + .40 * ss(0, 300, yy))[..., None]                                    # darker up high, behind the title
back *= (1 - .42 * ss(1250, 2100, xx))[..., None]                                  # and behind the form
back *= (1 - .55 * ss(EDGE - 150, EDGE, yy))[..., None]

# --------------------------------------------------------------- counter --
t = np.clip((yy - EDGE) / (H - EDGE), 0, 1)
grain = np.zeros((H, W), np.float32)
for sx, sy, k in ((420, 5, 1.), (180, 3, .6), (700, 14, 1.1)):
    n = Image.fromarray((rng.random((H // sy + 2, W // sx + 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    grain += (np.asarray(n).astype(np.float32) / 255 - .5) * k
wood = np.stack([98 - 46 * t, 38 - 20 * t, 13 - 7 * t], axis=-1) * (1 + .34 * grain)[..., None]
wood += glow(760, 1080, 900, 150) * (74, 30, 9)
shine = gb(np.vstack([back[EDGE - (H - EDGE):EDGE][::-1]] * 1), 22)                # the shelves mirrored in the polish
wood[EDGE:] = screen(wood[EDGE:], shine * (.60 * (1 - t[EDGE:]) ** 1.5)[..., None])
scene = np.where((yy < EDGE)[..., None], back, wood)
lip = np.exp(-((yy - EDGE - 2) / 2.2) ** 2)[..., None] * (.45 + .55 * glow(800, EDGE, 900, 400))
scene = screen(scene, lip * (232, 128, 60))

# ----------------------------------------------------------- on the counter --
def cutout(box, poly):
    im = Image.open(IMG('main-bg.webp')).convert('RGB').crop(box); m = Image.new('L', im.size)
    ImageDraw.Draw(m).polygon([(x - box[0], y - box[1]) for x, y in poly], fill=255)
    im.putalpha(m.filter(ImageFilter.GaussianBlur(.7))); return im

def place(im, cx, x, base, z, mirror=.26):
    """Stand something on the counter at (x, base), with a shadow and a soft reflection."""
    global scene
    b = im.getbbox(); im = im.crop((0, 0, im.width, b[3]))
    pm = np.asarray(im).astype(np.float32); pm[..., :3] *= pm[..., 3:] / 255
    w, h = round(im.width * z), round(im.height * z)
    pm = np.dstack([np.asarray(Image.fromarray(pm[..., i]).resize((w, h), Image.BICUBIC)) for i in range(4)]).clip(0, 255)
    def put(p, x0, y0, k=1.):
        ax, ay = max(x0, 0), max(y0, 0); bx, by = min(x0 + p.shape[1], W), min(y0 + p.shape[0], H)
        q = p[ay - y0:by - y0, ax - x0:bx - x0] * k
        scene[ay:by, ax:bx] = scene[ay:by, ax:bx] * (1 - q[..., 3:] / 255) + q[..., :3]
    x0 = round(x - cx * z); half = np.where(pm[-14:, :, 3].max(axis=0) > 100)[0]; hw = (half[-1] - half[0]) / 2; mx = x0 + (half[0] + half[-1]) / 2
    scene = scene * (1 - .62 * glow(mx, base - 4, hw * 1.25, 13))
    fl = pm[::-1][:round(h * .62)] * (np.linspace(1, 0, round(h * .62)) ** 1.7)[:, None, None]
    fl = np.dstack([np.asarray(Image.fromarray(fl[..., i].astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32) for i in range(4)])
    put(fl, x0, base - 5, mirror); put(pm, x0, base - h)

books = cutout((334, 372, 566, 496), [(334, 379), (462, 379), (471, 385), (471, 424), (548, 426), (561, 431), (561, 484), (548, 490), (410, 493), (334, 488)])
place(books, 0, 0, 1068, 1.75)
for paint, r, x, base in ((login_art.kir, 1.96, 800, 1128), (login_art.old_fashioned, 1.96, 1150, 1152), (login_art.candle, 2.35, 432, 1200)):
    im, cx, foot = paint(r)
    im = im.crop((0, 0, im.width, min(round(foot) + 3, im.height)))
    place(im, cx, x, base, 1, .30)
# light: the candle's, and the colour each drink throws on the wood in front of it
scene = screen(scene, glow(432, 1060, 62, 80) * (70, 34, 8))
scene = screen(scene, glow(432, 1080, 400, 280) * (104, 42, 9))
scene = screen(scene, glow(432, 1236, 330, 56) * (150, 62, 14))
scene = screen(scene, glow(800, 1172, 96, 20) * (120, 26, 34))
scene = screen(scene, glow(1150, 1196, 190, 24) * (120, 52, 10))
v = 1 - .42 * np.clip(((xx - 1000) / 1750) ** 2 + ((yy - 760) / 1150) ** 2, 0, 1)
scene = scene * v[..., None] + np.random.default_rng(1).normal(0, 1.1, (H, W, 1))
pic(scene).save(IMG('login-bg.webp'), quality=88, method=6)

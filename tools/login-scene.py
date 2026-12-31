#!/usr/bin/env python3
"""Paint the log-in page's background: a seat at the bar, late in the evening.

Out-of-focus bottles on lit shelves, a polished counter, and on it the bar's own
art (drinks, books, candle) taken from public/img. The form is live, on the right.

Run from the repo root, after build-assets.py and new-drinks.py:
    python3 tools/login-scene.py
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
W, H = 2400, 1350
EDGE = 905            # the far edge of the counter
Z = 1.5               # size of the bar's art here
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
PARTS = json.load(open(IMG('parts.json')))
def drink(k, foot):
    """A full glass from the bar, without the shine on the table around its foot."""
    X0, TOP = 700, 100
    c = Image.new('RGBA', (340, 430)); c.alpha_composite(Image.open(IMG(f'glass-{k}.png')), (0, 40))
    for e in sorted(PARTS.get(k, []), key=lambda e: ['cube', 'dry', 'ice', 'peach', 'mint', 'garnish'].index(e['kind'])):
        p = Image.open(IMG(e['src'][5:]))
        if e['kind'] == 'dry': continue
        if e['kind'] == 'cube':                      # as the bar draws it: dry above the drink, wet below
            n, (r0, r1) = e['w'], e['rows'][0]; top = 319; cut = 361 - top + r0
            wet, dry = p.crop((0, n + cut, n, 2 * n)), p.crop((0, 0, n, cut))
            c.alpha_composite(dry, (856 - n // 2 - X0, top - r0 - TOP)); c.alpha_composite(wet, (856 - n // 2 - X0, top - r0 + cut - TOP)); continue
        c.alpha_composite(p, (e['x'] - X0, e['y'] - TOP))
    a = np.asarray(c).copy(); y, x = np.mgrid[TOP:TOP + 430, X0:X0 + 340] + .5
    fx, fy, rx, ry = foot
    on = (y < 455) | ((((x - fx) / rx) ** 2 + ((y - fy) / ry) ** 2 <= 1) | ((np.abs(x - fx) < 12 + np.clip(y - 462, 0, 30)) & (y < fy)) if ry else (np.abs(x - fx) < rx) & (y < fy))
    a[..., 3] = a[..., 3] * on
    return Image.fromarray(a), fx - X0

def cutout(box, poly):
    im = Image.open(IMG('main-bg.webp')).convert('RGB').crop(box); m = Image.new('L', im.size)
    ImageDraw.Draw(m).polygon([(x - box[0], y - box[1]) for x, y in poly], fill=255)
    im.putalpha(m.filter(ImageFilter.GaussianBlur(.7))); return im

def place(im, cx, x, base, z=Z, mirror=.26):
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
candle = cutout((1136, 380, 1254, 496), [(1146, 393), (1195, 389), (1243, 393), (1244, 400), (1241, 484), (1230, 489), (1195, 491), (1160, 489), (1149, 484), (1145, 400)])
place(books, 0, 0, 1068, 1.75)
place(*drink('martini', (856, 498, 66, 20)), 640, 1096)
place(*drink('lemon', (855, 499, 61, 0)), 940, 1124)
place(*drink('oldfashioned', (855, 499, 74, 0)), 1216, 1090)
place(candle, 58, 440, 1160, 1.45, .5)
scene = screen(scene, glow(440, 1096, 60, 62) * (190, 104, 34))
scene = screen(scene, glow(440, 1090, 300, 220) * (92, 38, 9))
scene = screen(scene, glow(440, 1190, 270, 50) * (120, 48, 10))
v = 1 - .42 * np.clip(((xx - 1000) / 1750) ** 2 + ((yy - 760) / 1150) ** 2, 0, 1)
scene = scene * v[..., None] + np.random.default_rng(1).normal(0, 1.1, (H, W, 1))
pic(scene).save(IMG('login-bg.webp'), quality=88, method=6)

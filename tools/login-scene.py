#!/usr/bin/env python3
"""Paint the log-in page's background: a seat at the bar, late in the evening.

Pixel art on an 800 x 450 grid, each pixel enlarged three times. Out-of-focus
bottles on lit shelves, a polished counter with the bar's books, and a Kir Royale
and an Old Fashioned (login_art.py). All the light comes from a lamp somewhere
outside the picture, up on the left. The fizz in the Kir Royale is live: it is
drawn by public/login-fizz.js, using login-kir.png and login-kir.json from here.

Run from the repo root, after new-drinks.py:  python3 tools/login-scene.py
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import login_art as art

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
K, W, H = 3, 800, 450
EDGE = 302                                     # the far edge of the counter
rng = np.random.default_rng(12)
ss = art.ss
arr = lambda im: np.asarray(im.convert('RGB')).astype(np.float32)
pic = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
gb = lambda a, r: arr(pic(a).filter(ImageFilter.GaussianBlur(r)))
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
glow = lambda cx, cy, rx, ry: np.exp(-(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2))[..., None]
screen = lambda a, b: 255 - (255 - a) * (255 - np.clip(b, 0, 255)) / 255

# ------------------------------------------------------------- back wall --
# (drawn three times larger, then reduced to the grid)
im = Image.new('RGB', (W * K, H * K), (40, 16, 9)); d = ImageDraw.Draw(im, 'RGBA')
glass = [(168, 70, 18), (206, 100, 26), (136, 34, 16), (112, 64, 20), (92, 66, 26), (214, 130, 48), (128, 26, 18), (178, 84, 28)]
for shelf, tall in ((398, 250), (742, 262)):
    d.rectangle([0, shelf - tall - 40, W * K, shelf], fill=(96, 36, 12, 70))      # light behind the bottles
    x = -30
    while x < W * K + 40:
        w = int(rng.uniform(46, 84)); h = int(tall * rng.uniform(.62, .98)); c = glass[rng.integers(len(glass))]
        if rng.random() < .13: x += int(rng.uniform(50, 130)); continue
        neck = w * rng.uniform(.26, .36); sh = h * rng.uniform(.28, .42); mid = x + w / 2; top = shelf - h
        d.rounded_rectangle([x, top + sh, x + w, shelf], 9, fill=c)
        d.polygon([(x, top + sh + 10), (mid - neck / 2, top + sh * .62), (mid + neck / 2, top + sh * .62), (x + w, top + sh + 10)], fill=c)
        d.rectangle([mid - neck / 2, top, mid + neck / 2, top + sh * .7], fill=tuple(int(v * .8) for v in c))
        if rng.random() < .6: d.rectangle([x + 3, shelf - h * .42, x + w - 3, shelf - h * .16], fill=(236, 160, 88, 110))
        d.rectangle([x + w * .12, top + sh + 14, x + w * .28, shelf - 12], fill=(255, 214, 150, 190))   # lit from the left
        d.rectangle([x + w * .82, top + sh + 14, x + w, shelf], fill=(30, 8, 4, 110))
        x += w + int(rng.uniform(8, 24))
    d.rectangle([0, shelf, W * K, shelf + 16], fill=(120, 52, 22)); d.rectangle([0, shelf, W * K, shelf + 3], fill=(255, 176, 98))
back = gb(arr(im.resize((W, H), Image.BOX)), 4) * (.98, .86, .74)
lamps = np.zeros((H, W, 3), np.float32)                                         # lamps far behind, out of focus
for _ in range(30):
    x, y, r = rng.uniform(0, W), rng.uniform(10, 266), rng.uniform(5, 15); k = rng.uniform(.16, .52); q = np.hypot(xx - x, yy - y)
    lamps = np.maximum(lamps, ((q <= r) * (k + .10 * (q > r - 1.6)))[..., None] * np.array(((255, 150, 62), (255, 118, 40), (255, 178, 92))[rng.integers(3)]))
back = screen(back, gb(lamps, .7) * .62)
back *= (.50 + .50 * ss(60, 170, yy))[..., None] * (1 - .34 * ss(360, 740, xx))[..., None] * (1 - .55 * ss(EDGE - 50, EDGE, yy))[..., None]

# --------------------------------------------------------------- counter --
t = np.clip((yy - EDGE) / (H - EDGE), 0, 1); grain = np.zeros((H, W), np.float32)
for sx, sy, k in ((120, 2, 1.), (46, 1, .7), (220, 5, 1.1), (14, 1, .35)):
    n = Image.fromarray((rng.random((H // sy + 2, W // sx + 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    grain += (np.asarray(n).astype(np.float32) / 255 - .5) * k
wood = np.stack([98 - 46 * t, 38 - 20 * t, 14 - 7 * t], axis=-1) * (1 + .44 * grain)[..., None]
shine = gb(back[EDGE - (H - EDGE):EDGE][::-1], 5)                                # the shelves mirrored in the polish
wood[EDGE:] = screen(wood[EDGE:], shine * (.60 * (1 - t[EDGE:]) ** 1.5)[..., None])
scene = np.where((yy < EDGE)[..., None], back, wood)

# the lamp outside the picture: a wash from the upper left, and a long pool on the counter
beam = np.clip(1 - np.hypot((xx + 90) / 760, (yy + 120) / 640), 0, 1)[..., None] ** 1.5
scene = scene * (1 + .75 * beam) + beam * (70, 30, 9)
scene = screen(scene, np.where(yy >= EDGE, 1, 0)[..., None] * (glow(150, 352, 330, 44) * (150, 68, 20) + glow(60, 330, 190, 26) * (90, 44, 14)) * (1 + .5 * grain)[..., None])
lip = ((yy >= EDGE) & (yy < EDGE + 1))[..., None] * (.35 + .65 * ss(760, 60, xx))[..., None]
scene = screen(scene, lip * (240, 140, 70))

# ----------------------------------------------------------- on the counter --
def put(p, x0, y0, k=1.):
    """Blend a premultiplied picture into the scene."""
    ax, ay, bx, by = max(x0, 0), max(y0, 0), min(x0 + p.shape[1], W), min(y0 + p.shape[0], H)
    q = p[ay - y0:by - y0, ax - x0:bx - x0] * k; scene[ay:by, ax:bx] = scene[ay:by, ax:bx] * (1 - q[..., 3:] / 255) + q[..., :3]
def pre(im):
    a = np.asarray(im).astype(np.float32).copy(); a[..., :3] *= a[..., 3:] / 255; return a
def stand(im, x0, base, foot, hw, mirror=.30, tint=None, reach=0):
    """Stand something on the counter: a shadow away from the lamp, light through it, a reflection."""
    global scene
    p = pre(im)[:foot]; mx = x0 + p.shape[1] / 2 if reach else x0 + hw
    scene = scene * (1 - .60 * glow(mx + hw * .12, base - 1, hw * 1.12, 4))
    if reach:
        u = (xx - mx - hw * .7) / reach; lane = np.clip(1 - np.abs((yy - base + 3) - (xx - mx) * .16) / (5 + 12 * np.clip(u, 0, 1)), 0, 1) * ss(0, .12, u) * ss(1, .25, u)
        scene = scene * (1 - .50 * lane[..., None])
        core = np.clip(1 - np.abs((yy - base + 3) - (xx - mx) * .16) / (6 + 13 * np.clip(u, 0, 1)), 0, 1) ** 1.6 * ss(0, .25, u) * ss(1, .1, u) * (.26 + .35 * grain)
        scene = screen(scene, np.clip(core, 0, 1)[..., None] * tint)
    n = round(foot * .55); fl = p[::-1][:n] * (np.linspace(1, 0, n) ** 1.6)[:, None, None]
    sh = np.round(np.sin(np.arange(n) * .42) * .8).astype(int)                    # the polish breaks it into ripples
    fl = np.stack([np.roll(r, k, axis=0) for r, k in zip(fl, sh)]); put(fl, x0, base - 1, mirror); behind = scene.copy(); put(p, x0, base - foot); return behind

b = (334, 372, 566, 496); im = Image.open(IMG('main-bg.webp')).convert('RGB').crop(b); m = Image.new('L', im.size)
ImageDraw.Draw(m).polygon([(x - b[0], y - b[1]) for x, y in [(334, 379), (462, 379), (471, 385), (471, 424), (548, 426), (561, 431), (561, 484), (548, 490), (410, 493), (334, 488)]], fill=255)
im.putalpha(m); im = im.resize((round(im.width * .60), round(im.height * .60)), Image.LANCZOS); a = np.asarray(im).astype(np.float32).copy()
a[..., :3] = np.clip(a[..., :3] * (1.42, 1.34, 1.24) + 6, 0, 255); a[..., 3] = (a[..., 3] > 128) * 255
stand(Image.fromarray(a.astype(np.uint8), 'RGBA'), 0, 357, 73, 62)

kx, kbase, ox, obase = 270, 378, 386, 386
k, front = art.kir(); berry = art.raspberry(); foot = lambda c, y: round((y - c.y0) * art.R)
whole = k.image(); by = foot(k, art.KIR['full']) - 13; still = whole.copy(); still.alpha_composite(berry, (k.c - 11, by)); still.alpha_composite(front.image())
o = art.old_fashioned()
stand(o.image(), ox - o.c, obase, foot(o, 500), 48, .30, (255, 132, 34), 150)
behind = stand(still, kx - k.c, kbase, foot(k, 513), 33, .30, (255, 70, 96), 96)
kbox = (kx - k.c, kbase - foot(k, 513))

# ------------------------------------------------------------------ finish --
v = 1 - .40 * np.clip(((xx - 300) / 600) ** 2 + ((yy - 250) / 390) ** 2, 0, 1)
def finish(a):
    """A soft vignette, then a slightly limited palette with ordered dithering."""
    bay = np.tile(art.BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W, None]
    return np.clip(np.floor(a * v[..., None] / 6 + bay) * 6, 0, 255).astype(np.uint8)
def big(a): return Image.fromarray(np.kron(a, np.ones((K, K, 1), np.uint8)))
snapshot = finish(scene)
# in the background itself the flute has no berry and no front: those are live
x0, y0 = kbox; h = foot(k, 513); w = k.w
live = pre(whole)[:h]; room = behind[y0:y0 + h, x0:x0 + w]
scene[y0:y0 + h, x0:x0 + w] = room * (1 - live[..., 3:] / 255) + live[..., :3]
out = finish(scene); big(out).save(IMG('login-bg.webp'), lossless=True, method=6, quality=100)
# the live parts: front of the glass, then the berry
sheet = Image.new('RGBA', (w + berry.width, h)); sheet.paste(front.image().crop((0, 0, w, h)), (0, 0)); sheet.paste(berry, (w, 0)); sheet.save(IMG('login-kir.png'), optimize=True)
full = foot(k, art.KIR['full']); tip = foot(k, 362)
json.dump({'grid': [W, H], 'x': x0, 'y': y0, 'w': w, 'h': h, 'cx': k.c, 'full': full, 'tip': tip, 'rim': foot(k, art.KIR['rim']), 'berry': [berry.width, berry.height],
           'hw': [round(float(art.kir_inner(k.y0 + (j + .5) / art.R) * art.R), 2) for j in range(tip + 1)]}, open(IMG('login-kir.json'), 'w'))
if os.environ.get('PREVIEW'): big(snapshot).save(os.environ['PREVIEW'])

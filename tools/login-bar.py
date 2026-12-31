#!/usr/bin/env python3
"""Paint the background of the log-in page: a bar at night, far out of focus, with
specks of light. The frame, title and fields in front of it come from the mockup
(tools/build-assets.py).   Run from the repo root:  python3 tools/login-bar.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1920, 1080
rng = np.random.default_rng(21)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def blur(a, r):
    """Gaussian blur in floating point, so the soft gradients do not band."""
    x = np.arange(-int(r * 3), int(r * 3) + 1); k = np.exp(-x ** 2 / (2 * r * r)); k /= k.sum(); n = len(k) // 2
    for ax in (0, 1):
        p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(3)], mode='edge'); size = p.shape[ax] + len(k) - 1; f = np.fft.rfft(k, size); sh = [1, 1, 1]; sh[ax] = -1
        a = np.take(np.fft.irfft(np.fft.rfft(p, size, axis=ax) * f.reshape(sh), size, axis=ax), np.arange(2 * n, 2 * n + a.shape[ax]), axis=ax)
    return a.astype(np.float32)
glow = lambda cx, cy, rx, ry, c: np.exp(-(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2))[..., None] * np.array(c, np.float32)
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
screen = lambda a, b: 255 - (255 - a) * (255 - np.clip(b, 0, 255)) / 255

# ------------------------------------- the back of the bar: lit shelves of bottles --
im = Image.new('RGB', (W, H), (40, 17, 11)); d = ImageDraw.Draw(im, 'RGBA')
tints = [(150, 66, 24), (186, 96, 34), (112, 34, 20), (92, 58, 26), (74, 58, 34), (204, 128, 58), (118, 28, 30), (160, 82, 40), (60, 26, 16)]
for shelf, tall in ((330, 210), (600, 215)):
    for i in range(tall + 30): d.line([(0, shelf - i), (W, shelf - i)], fill=(210, 110, 44, int(92 * (1 - i / (tall + 30)) ** 1.6)))            # strip light under each row
    x = -20.
    while x < W + 30:
        if rng.random() < .16: x += rng.uniform(40, 120); continue
        w = rng.uniform(34, 62); h = tall * rng.uniform(.55, .98); c = tints[rng.integers(len(tints))]; m, t = x + w / 2, shelf - h; n = w * .16; sh = h * rng.uniform(.30, .44)
        d.rounded_rectangle([x, t + sh, x + w, shelf], 8, fill=c); d.polygon([(x, t + sh + 9), (m - n, t + sh * .6), (m + n, t + sh * .6), (x + w, t + sh + 9)], fill=c); d.rectangle([m - n, t, m + n, t + sh * .7], fill=c)
        d.rectangle([x + w * .15, t + sh + 14, x + w * .27, shelf - 12], fill=(255, 206, 140, 130))
        x += w + rng.uniform(6, 26)
    d.rectangle([0, shelf, W, shelf + 13], fill=(96, 42, 22)); d.rectangle([0, shelf, W, shelf + 3], fill=(255, 176, 100))
d.rectangle([0, 760, W, H], fill=(58, 24, 14)); d.rectangle([0, 756, W, 764], fill=(206, 112, 56))                                              # the counter
for x in (250, 610, 1010, 1400, 1730): d.ellipse([x - 46, 700, x + 46, 722], fill=(120, 54, 32)); d.rectangle([x - 5, 720, x + 5, 940], fill=(34, 12, 8))   # stools
a = blur(np.asarray(im).astype(np.float32), 23)

# ------------------------------------------- calm it down behind the words and form --
a *= (1 - .50 * np.exp(-(((xx - 1365) / 370) ** 4 + ((yy - 520) / 330) ** 4)) - .34 * np.exp(-(((xx - 560) / 300) ** 4 + ((yy - 490) / 270) ** 4)))[..., None]
a *= (1 - .42 * np.clip(((xx - 960) / 1250) ** 2 + ((yy - 500) / 800) ** 2, 0, 1))[..., None]
# ----------------------------------------------------------------- the lamps --
for x, y, r, k in ((262, 128, 30, .95), (742, 84, 22, .70), (1212, 98, 24, .75), (1672, 136, 32, 1.)):
    q = np.hypot(xx - x, yy - y); a += glow(x, y, 230, 210, (88, 41, 14)) * k + glow(x, y, 74, 74, (84, 45, 18)) * k
    a = screen(a, ss(r + 7, r - 7, q)[..., None] * np.array((255, 188, 104)) * (.62 + .30 * ss(r, 0, q))[..., None] * k); a += glow(x, 806, 230, 24, (70, 29, 9)) * k

# ------------------------------------------------------------- specks of light --
amber = np.array([(255, 172, 88), (255, 152, 72), (255, 190, 116), (255, 142, 92)], np.float32)
def speck(x, y, r, k, soft, halo):
    """A small light out of focus: a soft disc, a touch brighter at its edge, in its own glow."""
    m = int(r * 3 + 14); x0, x1, y0, y1 = max(int(x) - m, 0), min(int(x) + m, W), max(int(y) - m, 0), min(int(y) + m, H)
    if x1 <= x0 or y1 <= y0: return
    q = np.hypot(xx[y0:y1, x0:x1] - x, yy[y0:y1, x0:x1] - y); c = amber[rng.integers(4)]
    v = ss(r + soft, r - soft, q) * (.74 + .26 * ss(r * .5, r, q)) + halo * np.exp(-(q / (r * 1.7 + 3)) ** 2)
    a[y0:y1, x0:x1] += (v * k)[..., None] * c
def quiet(x, y):
    """Fewer lights behind the words and the form."""
    return max(0, 1 - 1.02 * np.exp(-(((x - 1365) / 345) ** 6 + ((y - 520) / 345) ** 6)) - .95 * np.exp(-(((x - 560) / 250) ** 6 + ((y - 490) / 250) ** 6)))
for _ in range(46):                                                                              # larger and faint, mostly up among the bottles
    x, y = rng.uniform(0, W), 40 + abs(rng.normal(0, 290)); speck(x, y, rng.uniform(12, 30), rng.uniform(.06, .20) * quiet(x, y), rng.uniform(3, 6), .12)
for _ in range(120):                                                                             # small and bright
    x, y = rng.uniform(0, W), 1040 * rng.beta(1.15, 1.7); speck(x, y, rng.uniform(1.8, 6), rng.uniform(.22, .85) * quiet(x, y) * (1 if y < 800 else .5), 1.7, .34)

a = a * (.96, .86, .80) + rng.normal(0, 1.3, (H, W, 1))
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(ROOT, 'public', 'img', 'login-bg.webp'), quality=90, method=6)

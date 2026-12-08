#!/usr/bin/env python3
"""Build the page art in public/img/ from the design mockups in design/.

The mockups are the source of truth for the look. This script:
  * removes everything that is live on the page (text that changes, the
    selected states, the drink glass) from the mockups by row-interpolating
    across small regions, giving clean backgrounds;
  * cuts each drink glass out of its own mockup as an RGBA sprite, matted
    against the clean background;
  * cuts the ten topping icons out of their tiles as RGBA sprites, so they can
    be drawn on top of the drink.

Run from the repo root:  python3 tools/build-assets.py   (needs Pillow, numpy)
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, 'design', *p)
OUT = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
os.makedirs(OUT(), exist_ok=True)

W, H = 1670, 942


def load(name, size=(W, H), dx=0):
    im = Image.open(D(name)).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    if dx:  # the mockups are a pixel off from each other horizontally
        a = np.roll(a, -dx, axis=1)
    out = np.zeros((size[1], size[0], 3), np.float32)
    h, w = min(size[1], a.shape[0]), min(size[0], a.shape[1])
    out[:h, :w] = a[:h, :w]
    if w < size[0]:
        out[:, w:] = out[:, w - 1:w]
    return out


def erase(a, x0, y0, x1, y1, seed=0, side='both'):
    """Fill [x0,x1)x[y0,y1) by blending the columns just outside it, row by row."""
    rng = np.random.default_rng(seed)
    pad = 3
    left = a[y0 - 2:y1 + 2, x0 - pad:x0].mean(axis=1)
    right = a[y0 - 2:y1 + 2, x1:x1 + pad].mean(axis=1)
    # smooth the edge samples vertically so the fill has no streaks
    k = np.ones(5) / 5
    for e in (left, right):
        for c in range(3):
            e[:, c] = np.convolve(e[:, c], k, mode='same')
    left, right = left[2:-2], right[2:-2]
    if side == 'right':
        left = right
    t = np.linspace(0, 1, x1 - x0)[None, :, None]
    fill = left[:, None, :] * (1 - t) + right[:, None, :] * t
    fill += rng.normal(0, 1.4, fill.shape)
    a[y0:y1, x0:x1] = fill


def paste(dst, src, x0, y0, x1, y1, feather=4):
    """Copy a region from another (aligned) mockup with a soft edge."""
    h, w = y1 - y0, x1 - x0
    yy = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None]
    xx = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :]
    m = np.clip(np.minimum(yy, xx) / feather, 0, 1)[..., None]
    dst[y0:y1, x0:x1] = dst[y0:y1, x0:x1] * (1 - m) + src[y0:y1, x0:x1] * m


def save(a, path, quality=92):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)


def blur(a, r):
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)


# ------------------------------------------------------------------ login --
lg = load('login.webp', size=(1671, 941))
erase(lg, 1000, 218, 1128, 266, 1)    # "Log In" tab
erase(lg, 1222, 218, 1366, 266, 2)    # "Sign Up" tab
erase(lg, 950, 264, 1426, 280, 3)     # tab underline (drawn live)
erase(lg, 1024, 350, 1110, 388, 4)    # "Email" placeholder
erase(lg, 1024, 440, 1140, 476, 5)    # "Password" placeholder
erase(lg, 1366, 438, 1414, 478, 6)    # eye icon
erase(lg, 1132, 548, 1248, 596, 7)    # button label
save(lg, OUT('login-bg.webp'))

# ------------------------------------------------------------------- main --
DRINKS = [  # id, mockup, horizontal offset vs. the lemon mockup
    ('lemon', 'main-lemon.webp', 0),
    ('peach', 'main-peach.webp', -1),
    ('martini', 'main-martini.webp', -1),
    ('margarita', 'main-margarita.webp', -1),
    ('pinacolada', 'main-pinacolada.webp', 0),
    ('wine', 'main-wine.webp', -1),
]
shots = {k: load(f, dx=dx) for k, f, dx in DRINKS}
bg = shots['lemon'].copy()

# drink list: take the Lemon row from a mockup where it is not selected
paste(bg, shots['martini'], 28, 176, 300, 246)
erase(bg, 366, 106, 712, 172, 10)      # drink name + sparkle
erase(bg, 374, 204, 690, 302, 18)      # description (each drink has its own)
erase(bg, 1034, 100, 1114, 134, 11)    # coins
erase(bg, 1194, 100, 1298, 134, 12)    # clock
erase(bg, 758, 150, 1004, 562, 13)     # the glass and its reflection
erase(bg, 1401, 188, 1607, 472, 14)    # timer list (labels + selected box)
erase(bg, 1452, 522, 1574, 568, 15)    # Start label
erase(bg, 1452, 612, 1580, 654, 16)    # Pause label
erase(bg, 1468, 698, 1572, 740, 17)    # End label
# BGM: copy an empty radio over the selected one
bg[671:700, 932:962] = bg[630:659, 932:962]
save(bg, OUT('main-bg.webp'))

# glass sprites: everything that differs from the clean background
clean_s = blur(bg, 1.2)
GX0, GY0, GX1, GY1 = 700, 140, 1040, 530
BASE_Y = {'lemon': 498, 'peach': 498}  # bottom of the glass; stemmed glasses: 515
for k, _, _ in DRINKS:
    a = shots[k]
    d = np.abs(blur(a, 1.2) - clean_s).max(axis=2)
    alpha = np.clip((d - 16) / 30, 0, 1)
    alpha = blur(np.repeat(alpha[..., None] * 255, 3, axis=2), 0.8)[..., 0] / 255
    # the table reflection is drawn live, so cut the sprite at the glass foot
    by = BASE_Y.get(k, 515)
    ramp = np.clip((by + 3 - np.arange(H)) / 4, 0, 1)[:, None]
    alpha *= ramp
    alpha[:150] = 0
    region = (slice(GY0, GY1), slice(GX0, GX1))
    rgba = np.dstack([a[region], alpha[region] * 255])
    Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), 'RGBA').save(OUT(f'glass-{k}.png'), optimize=True)

# topping icons: cut from the tiles (5 x 2 grid)
TILE_X = [392, 486, 580, 674, 768]
TILE_Y = [648, 744]
TS = 76
TOPPINGS = ['cherry', 'cream', 'chocolate', 'icecream', 'berries',
            'orange', 'mint', 'flower', 'cinnamon', 'sparkles']
src = shots['lemon']
for i, tid in enumerate(TOPPINGS):
    x, y = TILE_X[i % 5], TILE_Y[i // 5]
    t = src[y:y + TS, x:x + TS].copy()
    # tile background colour, sampled away from the icon and the frame
    ring = np.concatenate([t[6:12, 6:-6].reshape(-1, 3), t[-12:-6, 6:-6].reshape(-1, 3)])
    base = np.median(ring, axis=0)
    d = np.abs(t - base).max(axis=2)
    alpha = np.clip((d - 18) / 40, 0, 1)
    alpha[:7, :] = alpha[-7:, :] = alpha[:, :7] = alpha[:, -7:] = 0  # drop the tile frame
    # un-premultiply against the tile colour so edges do not carry a dark fringe
    a3 = np.maximum(alpha[..., None], 1e-3)
    col = np.clip((t - base * (1 - a3)) / a3, 0, 255)
    rgba = np.dstack([col, alpha * 255])
    Image.fromarray(rgba.astype(np.uint8), 'RGBA').save(OUT(f'top-{tid}.png'), optimize=True)

# selected-row highlight (drawn with mix-blend-mode: lighten over a row)
hl = shots['lemon'][176:246, 26:302].copy()
erase(hl, 13, 10, 262, 60, 20, side='right')
save(hl, OUT('sel-drink.webp'))
# selected timer box (live label goes on top)
tb = shots['lemon'][288:362, 1398:1610].copy()
erase(tb, 60, 14, 160, 58, 21)
save(tb, OUT('sel-time.webp'))
# selected radio button
save(shots['lemon'][671:700, 932:962].copy(), OUT('radio-on.webp'))
print('ok')

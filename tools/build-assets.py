#!/usr/bin/env python3
"""Build the page art in public/img/ from the design mockups in design/.

The mockups are the source of truth for the look. This script:
  * removes everything that is live on the page (text that changes, the
    selected states, the drink glass) from the mockups by row-interpolating
    across small regions, giving clean backgrounds;
  * cuts each drink glass out of its own mockup as an RGBA sprite, matted
    against the clean background, with its ice, fruit and garnish as parts.

Run from the repo root:  python3 tools/build-assets.py   (needs Pillow, numpy)
then python3 tools/new-drinks.py, which adds the drinks that have no mockup.
"""
import json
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
# BGM: copy an empty radio over the selected one and its glow
bg[662:710, 920:971] = bg[703:751, 920:971]
# bottom panel: the mockups have Toppings on the left and BGM on the right. There
# are no toppings to choose, so the track list takes the whole panel: its heading,
# radios and names move left, the level bars stay, and the lines run right across.
PX0, PX1, PY0, PY1 = 376, 1298, 582, 838
SHIFT = 537                 # puts "BGM" where the "Toppings" heading was
LEFT0, LEFT1 = 926, 1160    # heading, radios and names
BARS0, BARS1 = 1238, 1290   # level bars and the right end of the lines
LINE0, LINE1 = 1164, 1236   # nothing but the lines here
plain = bg.copy()
erase(plain, 905, PY0, PX1, PY1, 31)
ink = bg - plain            # the BGM column on its own, glow included
erase(bg, PX0, PY0, PX1, PY1, 30)
line = np.median(ink[PY0:PY1, LINE0:LINE1], axis=1)[:, None, :]
is_line = (line.max(axis=2, keepdims=True) > 14)
panel = bg[PY0:PY1]
panel[:, LEFT0 - SHIFT:LEFT1 - SHIFT] += ink[PY0:PY1, LEFT0:LEFT1]
lines = line * is_line * np.clip((np.arange(BARS0 - LEFT0 + SHIFT) - 2) / 70, 0, 1)[None, :, None]  # fade in on the left
n = LEFT1 - LEFT0
panel[:, LEFT0 - SHIFT:LEFT1 - SHIFT] += np.maximum(lines[:, :n] - ink[PY0:PY1, LEFT0:LEFT1].clip(0), 0)
panel[:, LEFT1 - SHIFT:BARS0] += lines[:, n:]
panel[:, BARS0:BARS1] += ink[PY0:PY1, BARS0:BARS1]
# drink list: the page puts Red Wine second, next to the other free drink. Each
# row's icon and name move from their mockup row (ROW_TOP) to their row on the
# page (PAGE_TOP); the lines between the rows stay where they are.
ROW_TOP = {'lemon': 176, 'peach': 237, 'martini': 298, 'margarita': 359, 'pinacolada': 421, 'wine': 481}
PAGE_TOP = {'lemon': 176, 'wine': 237, 'peach': 298, 'martini': 360, 'margarita': 421, 'pinacolada': 482}
page = bg.copy()
for k, y1 in PAGE_TOP.items():
    d = y1 - ROW_TOP[k]
    if d:
        src = np.roll(bg, d, axis=0)
        paste(page, src, 28, y1 + 5, 104, y1 + 67)   # icon
        paste(page, src, 90, y1 + 8, 300, y1 + 61)   # name, overlapping the icon so no seam is left
# (saved further down, once the icons made from the drinks are drawn)


# ------------------------------------------------- moving parts of drinks --
# Ice and the peach slices are painted into the glass art. To let them move,
# the liquid behind them is filled in (row by row, which suits the liquid's
# top-to-bottom shading) and each piece is saved as its own sprite.
# Coordinates are stage pixels. keep = garnish circles that must not be touched.
# garnish: pieces of the art that hang on the rim; saved on their own and drawn
# over the drink, so draining never has to work around them.
# mint: a sprig standing in the drink; it is lifted out and sinks with the drink.
WEDGE = [(874, 215), (886, 199), (896, 189), (910, 183), (930, 183), (948, 188), (962, 198), (972, 210),
         (978, 223), (976, 228), (958, 232), (944, 240), (938, 236), (936, 224), (928, 217), (920, 218),
         (917, 230), (912, 240), (904, 246), (894, 250), (886, 249), (880, 240), (875, 228)]
MINT = [(828, 194), (846, 201), (855, 212), (857, 222), (869, 217), (898, 216), (898, 222), (889, 237),
        (881, 247), (870, 250), (854, 251), (826, 248), (810, 236), (809, 229), (825, 226), (826, 210)]
# Pinna Colada: the fruit on the rim, traced from the art
PINA_CHERRY = [(836, 200), (845, 194), (858, 193), (868, 197), (874, 206), (875, 218), (873, 224), (871, 226),
               (867, 230), (860, 233), (851, 233), (845, 230), (840, 226), (837, 224), (834, 218), (832, 210)]
PINEAPPLE = [(853, 170), (858, 162), (850, 140), (862, 118), (905, 112), (930, 124), (962, 150), (966, 170), (956, 190), (952, 203), (957, 215), (956, 224),
             (945, 236), (930, 250), (915, 262), (902, 262), (900, 224), (874, 222), (866, 212), (860, 195)]
PARTS = {
    # region: the top of the drink where the ice floats; it moves as one piece.
    'lemon': {'mode': 'region', 'region': (806, 244, 906, 336), 'keep': [], 'fruit': [],
              'garnish': [('circle', (922, 231, 53))]},
    'peach': {'mode': 'region', 'region': (806, 254, 906, 336), 'keep': [],
              'garnish': [('poly', WEDGE)], 'mint': MINT,
              'fruit': [  # the two peach slices, traced from the art
                  [(830, 301), (845, 305), (852, 318), (852, 336), (845, 349), (830, 353), (815, 346), (809, 330), (812, 313)],
                  [(886, 333), (895, 342), (894, 360), (887, 378), (875, 393), (858, 401), (838, 403), (824, 396),
                   (821, 385), (828, 374), (846, 372), (862, 360), (875, 344)],
              ]},
    # white: crushed ice on top, picked out by colour
    # garnish only: the rim fruit is saved on its own and drawn over the drink
    # (224, 227): the glass's front rim line crosses the cherry there; those rows
    # are filled in from the cherry above and below, as the rest of the line drains away
    'pinacolada': {'mode': 'garnish', 'garnish': [('poly', PINA_CHERRY, (224, 227)), ('poly', PINEAPPLE)]},
    'margarita': {'mode': 'white', 'fill': (785, 229, 905, 257), 'keep': [(937, 222, 45)], 'objects': [('ice', None)]},
}
parts_manifest = {}


def poly_mask(poly, px, py):
    """Points inside a polygon (even-odd rule), vectorised."""
    inside = np.zeros(px.shape, bool)
    n = len(poly)
    for i in range(n):
        (xa, ya), (xb, yb) = poly[i], poly[(i + 1) % n]
        cond = (ya > py) != (yb > py)
        xcross = (xb - xa) * (py - ya) / np.where(yb - ya == 0, 1e-9, yb - ya) + xa
        inside ^= cond & (px < xcross)
    return inside


def feather(mask, r):
    m = np.repeat(mask[..., None].astype(np.float32) * 255, 3, axis=2)
    return blur(m, r)[..., 0] / 255


def save_part(k, kind, i, rgb, al):
    ys, xs = np.where(al > 0.03)
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    sprite = np.dstack([rgb, al[..., None] * 255])[by0:by1, bx0:bx1]
    name = f'part-{k}-{kind}{i}.png'
    Image.fromarray(np.clip(sprite, 0, 255).astype(np.uint8), 'RGBA').save(OUT(name), optimize=True)
    return {'kind': kind, 'src': '/img/' + name, 'x': int(bx0 + GX0), 'y': int(by0 + GY0),
            'w': int(bx1 - bx0), 'h': int(by1 - by0)}


def split_region(k, rgb, alpha):
    cfg = PARTS[k]
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    px, py = xx + GX0, yy + GY0
    keep = np.zeros((h, w), bool)
    for cx, cy, r in cfg['keep']:
        keep |= (px - cx) ** 2 + (py - cy) ** 2 <= (r + 1) ** 2
    clean = rgb.copy()
    manifest = []
    # 0b. the mint sprig: its leaves, picked out by colour inside the outline
    mint_al = np.zeros((h, w), np.float32)
    if cfg.get('mint'):
        m = poly_mask(cfg['mint'], px + 0.5, py + 0.5)
        r_, g_, b_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        leafy = np.clip((g_ - b_ - 22) / 22, 0, 1) * np.clip((95 - (r_ - g_)) / 30, 0, 1)
        al = blur(np.repeat((leafy * m)[..., None] * 255, 3, axis=2), 0.6)[..., 0] / 255 * m
        mint_al = al
        manifest.append(save_part(k, 'mint', len(manifest), rgb, al * alpha))
        # behind it: open air above the rim, and each row carried on from its left
        hole = blur(np.repeat((al > 0.02)[..., None] * 255.0, 3, axis=2), 1.2)[..., 0] > 8
        RIM = 216
        for y in range(h):
            xs = np.where(hole[y])[0]
            if not len(xs):
                continue
            if py[y, 0] < RIM:
                alpha[y, xs] = 0
                continue
            for run in np.split(xs, np.where(np.diff(xs) > 1)[0] + 1):
                a0, a1 = run[0], run[-1]
                # the row's usual look just left of the sprig (one stray pixel would streak)
                lo = max(a0 - 20, 0)
                clean[y, a0:a1 + 1] = np.median(rgb[y, lo:a0], axis=0)
                alpha[y, a0:a1 + 1] = np.median(alpha[y, lo:a0])
    # 0. rim garnish: saved as it is, drawn over the drink later
    for i, (shape, spec) in enumerate(cfg.get('garnish', [])):
        if shape == 'circle':
            gx, gy, r = spec
            m = (px + 0.5 - gx) ** 2 + (py + 0.5 - gy) ** 2 <= r * r
        else:
            m = poly_mask(spec, px + 0.5, py + 0.5)
        keep |= feather(m, 1.5) > 0.02  # the ice band leaves it alone
        # where a mint leaf lay over it, the garnish simply ends
        g_al = feather(m, 0.6) * alpha * np.clip(1 - mint_al * 1.6, 0, 1)
        manifest.append(save_part(k, 'garnish', i, rgb, g_al))
    # 1. peach slices: cut out, then fill the tea in behind them
    for i, poly in enumerate(cfg['fruit']):
        m = poly_mask(poly, px + 0.5, py + 0.5)
        hole = feather(m, 1.0) > 0.02
        # the tea's own colour on each row (not the ice, nor the bright wall highlight)
        inner = (px > 815) & (px < 900)
        dark = rgb.min(axis=2) < 90
        rng = np.random.default_rng(11 + i)
        for y in range(h):
            if not hole[y].any():
                continue
            pick = inner[y] & dark[y] & ~hole[y]
            col = np.median(rgb[y, pick], axis=0) if pick.sum() > 4 else clean[y - 1, hole[y]].mean(axis=0)
            clean[y, hole[y]] = col + rng.normal(0, 2.0, (hole[y].sum(), 3))
        sm = sum(np.roll(clean, d, axis=0) for d in range(-3, 4)) / 7
        clean[hole] = sm[hole]
        al = feather(m, 0.8)
        manifest.append(save_part(k, 'peach', i, rgb, al))
    # 2. the ice: the top band of the drink moves as one piece
    x0, y0, x1, y1 = cfg['region']
    band = (px >= x0) & (px < x1) & (py >= y0) & (py < y1) & ~keep
    src = clean.copy()  # the band without the peach slices
    al = feather(band, 1.0)
    fade = np.clip((y1 - py) / 14, 0, 1)  # soft bottom edge
    side = np.clip(np.minimum(px - x0, x1 - 1 - px) / 4, 0, 1)
    al = al * fade * side * ~keep
    manifest.append(save_part(k, 'ice', len(manifest), src, al))
    # behind the ice: the drink just below it, column by column
    below = clean[y1 - GY0:y1 - GY0 + 8].mean(axis=0)
    rng = np.random.default_rng(3)
    for y in range(y0 - GY0, y1 - GY0):
        row = band[y]
        clean[y, row] = below[row] + rng.normal(0, 1.5, (row.sum(), 3))
    parts_manifest[k] = manifest
    return clean


def split_parts(k, rgb, alpha):
    cfg = PARTS[k]
    if cfg['mode'] == 'region':
        return split_region(k, rgb, alpha)
    if cfg['mode'] == 'garnish':
        h, w = rgb.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        px, py = xx + GX0 + 0.5, yy + GY0 + 0.5
        parts_manifest[k] = []
        for i, (_, spec, *mend) in enumerate(cfg['garnish']):
            src = rgb
            if mend:
                (m0, m1), src = mend[0], rgb.copy()
                above, below = src[m0 - 1 - GY0], src[m1 + 1 - GY0]
                for y in range(m0, m1 + 1):
                    t = (y - m0 + 1) / (m1 - m0 + 2)
                    src[y - GY0] = above * (1 - t) + below * t
            al = feather(poly_mask(spec, px, py), 0.6) * alpha
            parts_manifest[k].append(save_part(k, 'garnish', i, src, al))
        return rgb
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    px, py = xx + GX0, yy + GY0
    keep = np.zeros((h, w), bool)
    for cx, cy, r in cfg['keep']:
        keep |= (px - cx) ** 2 + (py - cy) ** 2 <= (r + 2) ** 2
    x0, y0, x1, y1 = cfg['fill']
    area = (px >= x0) & (px < x1) & (py >= y0) & (py < y1) & ~keep

    # Ice is whiter than the drink (its weakest colour channel is higher);
    # peach slices are brighter. Compare with the drink's typical colour per row.
    mn = rgb.min(axis=2)
    lum = rgb @ np.array([0.3, 0.55, 0.15])
    base_mn = np.zeros(h); base_lum = np.zeros(h)
    for y in range(h):
        if area[y].any():
            base_mn[y] = np.percentile(mn[y][area[y]], 30)
            base_lum[y] = np.percentile(lum[y][area[y]], 30)
    k5 = np.ones(9) / 9
    base_mn = np.convolve(base_mn, k5, 'same')[:, None]
    base_lum = np.convolve(base_lum, k5, 'same')[:, None]
    ice_a = np.clip((mn - base_mn - 14) / 34, 0, 1) * area
    fruit_a = np.clip((lum - base_lum - 8) / 26, 0, 1) * area

    out, masks = [], []
    taken = np.zeros((h, w), bool)
    for i, (kind, ell) in enumerate(cfg['objects']):
        if ell:
            ex, ey, rx, ry = ell
            m = ((px - ex) / rx) ** 2 + ((py - ey) / ry) ** 2 <= 1
            al = np.maximum(fruit_a, ice_a) * m
            al = np.where(m, np.maximum(al, 0.0), 0)
        else:
            m = ~taken
            al = ice_a * m
        taken |= m
        al = blur(np.repeat(al[..., None] * 255, 3, axis=2), 0.5)[..., 0] / 255 * m
        masks.append(al)
        out.append((kind, al))

    # fill in the drink under every piece from the drink right beside it
    hole = np.zeros((h, w), bool)
    for al in masks:
        hole |= al > 0.06
    hole = blur(np.repeat(hole[..., None] * 255.0, 3, axis=2), 1.2)[..., 0] > 20
    hole &= area
    clean = rgb.copy()
    for y in range(h):
        xs = np.where(hole[y])[0]
        if not len(xs):
            continue
        for run in np.split(xs, np.where(np.diff(xs) > 1)[0] + 1):
            a0, a1 = run[0], run[-1]
            def side(lo, hi):
                lo, hi = max(lo, 0), min(hi, w)
                if hi <= lo or keep[y, lo:hi].any() or hole[y, lo:hi].any():
                    return None
                return rgb[y, lo:hi].mean(axis=0)
            L, R = side(a0 - 3, a0), side(a1 + 1, a1 + 4)
            if L is None and R is None:
                L = R = clean[y - 1, a0:a1 + 1].mean(axis=0)
            L = R if L is None else L
            R = L if R is None else R
            t = np.linspace(0, 1, a1 - a0 + 1)[:, None]
            clean[y, a0:a1 + 1] = L * (1 - t) + R * t
    sm = clean.copy()
    for dy in (-3, -2, -1, 1, 2, 3):
        sm += np.roll(clean, dy, axis=0)
    sm /= 7
    clean[hole] = sm[hole]
    clean[hole] += np.random.default_rng(7).normal(0, 2.0, clean[hole].shape)

    manifest = []
    for i, (kind, al) in enumerate(out):
        ys, xs = np.where(al > 0.04)
        if not len(ys):
            continue
        by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        a3 = np.maximum(al[..., None], 1e-3)
        col = np.clip((rgb - clean * (1 - a3)) / a3, 0, 255)
        sprite = np.dstack([col, al[..., None] * 255])[by0:by1, bx0:bx1]
        name = f'part-{k}-{kind}{i}.png'
        Image.fromarray(np.clip(sprite, 0, 255).astype(np.uint8), 'RGBA').save(OUT(name), optimize=True)
        manifest.append({'kind': kind, 'src': '/img/' + name, 'x': int(bx0 + GX0), 'y': int(by0 + GY0),
                         'w': int(bx1 - bx0), 'h': int(by1 - by0)})
    parts_manifest[k] = manifest
    return clean


# glass sprites: everything that differs from the clean background
clean_s = blur(bg, 1.2)
GX0, GY0, GX1, GY1 = 700, 140, 1040, 530
LEAF_Y = 100  # the pineapple's leaves reach above the glass sprites; their part starts here
BASE_Y = {'lemon': 498, 'peach': 498}  # bottom of the glass; stemmed glasses: 515
for k, _, _ in DRINKS:
    if k == 'martini':
        continue  # the mockup's is too plain next to the others: drawn by new-drinks.py
    a = shots[k]
    d = np.abs(blur(a, 1.2) - clean_s).max(axis=2)
    alpha = np.clip((d - 16) / 30, 0, 1)
    alpha = blur(np.repeat(alpha[..., None] * 255, 3, axis=2), 0.8)[..., 0] / 255
    # the table reflection is drawn live, so cut the sprite at the glass foot
    by = BASE_Y.get(k, 515)
    ramp = np.clip((by + 3 - np.arange(H)) / 4, 0, 1)[:, None]
    alpha *= ramp
    whole = alpha.copy()
    alpha[:150] = 0
    region = (slice(GY0, GY1), slice(GX0, GX1))
    rgb = a[region].copy()
    al = alpha[region].copy()
    if k in PARTS:  # lift the ice / peaches / mint out so they can move on their own
        rgb = split_parts(k, rgb, al)
    if k == 'pinacolada':  # the pineapple again, with the full length of its leaves
        yy, xx = np.mgrid[LEAF_Y:GY1, GX0:GX1]
        fruit = feather(poly_mask(PINEAPPLE, xx + 0.5, yy + 0.5), 0.6)
        e = save_part(k, 'garnish', 1, a[LEAF_Y:GY1, GX0:GX1], fruit * whole[LEAF_Y:GY1, GX0:GX1])
        e['y'] += LEAF_Y - GY0
        parts_manifest[k][1] = e
        al[:172 - GY0, 846 - GX0:] = 0  # only leaves here: they are all in the part now
    rgba = np.dstack([rgb, al * 255])
    Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), 'RGBA').save(OUT(f'glass-{k}.png'), optimize=True)
with open(OUT('parts.json'), 'w') as fh:
    json.dump(parts_manifest, fh, indent=1)

# selected-row highlight (drawn with mix-blend-mode: lighten over a row)
hl = shots['lemon'][176:246, 26:302].copy()
erase(hl, 13, 10, 262, 60, 20, side='right')
save(hl, OUT('sel-drink.webp'))
# the drink icons on their own, drawn over the highlight: with lighten alone
# the dark parts of a glass (the wine, the bottom of the tea) would vanish
IX0, IX1 = 30, 110
for k, _, _ in DRINKS:
    y0 = ROW_TOP[k] + 1
    t = bg[y0:y0 + 68, IX0:IX1].copy()
    ring = np.concatenate([t[:, :3].reshape(-1, 3), t[:, -3:].reshape(-1, 3), t[:2].reshape(-1, 3), t[-2:].reshape(-1, 3)])
    base = np.median(ring, axis=0)
    d = np.abs(t - base).max(axis=2)
    alpha = np.clip((d - 10) / 30, 0, 1)
    alpha[:5] = 0  # the foot of the glass in the row above
    if k == 'wine':  # the darkest wine is close to the panel's brown: keep the bowl solid
        for y in range(20, 44):
            xs = np.where(alpha[y] > .8)[0]
            if len(xs):
                alpha[y, xs[0]:xs[-1] + 1] = 1
    a3 = np.maximum(alpha[..., None], 1e-3)
    col = np.clip((t - base * (1 - a3)) / a3, 0, 255)
    Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), 'RGBA').save(OUT(f'icon-{k}.png'), optimize=True)
# Peach Iced Tea, Margharita, Pinna Colada: the mockup's list icons don't match
# the drinks (no mint or peach; a doubled rim and the wrong glass; no cherry), so theirs are the bar's own art,
# made small. Both the plain row on the page and the selected one use it.
def small_icon(k, height, stem_x, foot):
    top = LEAF_Y
    c = Image.new('RGBA', (GX1 - GX0, GY1 - top))
    c.alpha_composite(Image.open(OUT(f'glass-{k}.png')), (0, GY0 - top))
    order = ['ice', 'peach', 'mint', 'garnish']  # as the bar draws them
    for e in sorted(parts_manifest[k], key=lambda e: order.index(e['kind'])):
        c.alpha_composite(Image.open(OUT(e['src'][5:])), (e['x'] - GX0, e['y'] - top))
    t = np.asarray(c).astype(np.float32)
    yy, xx = np.mgrid[top:GY1, GX0:GX1] + 0.5
    # only the glass: without the shine on the table around its foot
    fx, fy, rx, ry = foot
    on = (yy < 455) | (((xx - fx) / rx) ** 2 + ((yy - fy) / max(ry, 1)) ** 2 <= 1) | (np.abs(xx - fx) < 12 + np.clip(yy - 462, 0, 30)) & (yy < fy)
    if k == 'peach':  # a straight glass, no foot
        on = (yy < 455) | (np.abs(xx - fx) < rx) & (yy < fy)
    # lift the outline a little: it has to survive being made this small
    lum = t[..., :3].min(axis=2)
    al = np.where(t[..., 3] > 150, t[..., 3], 0) * on
    ys, xs = np.where(al > 0)
    y0, y1 = ys.min(), ys.max() + 1
    z = height / (y1 - y0)
    w, h = round((GX1 - GX0) * z), height
    box = (0, y0, GX1 - GX0, y1)
    wt = al * (1 + 1.4 * (lum > 150))  # bright pixels count for more
    f = lambda m: np.asarray(Image.fromarray(m.astype(np.float32)).resize((w, h), Image.BOX, box=box))
    ws = np.maximum(f(wt), 1e-3)
    col = np.dstack([f(t[..., i] * wt) / ws for i in range(3)])
    a = np.clip(f(al) * 1.35, 0, 255)
    soft = blur(col, 0.8)
    col = np.clip(col + (col - soft) * 0.7, 0, 255)
    ic = Image.new('RGBA', (IX1 - IX0, 68))
    ic.paste(Image.fromarray(np.dstack([col, a]).astype(np.uint8), 'RGBA'), (round(51 - (stem_x - GX0) * z), 62 - h))
    ic.save(OUT(f'icon-{k}.png'), optimize=True)
    y = PAGE_TOP[k]
    erase(page, 28, y + 5, 108, y + 65, 40)
    i = np.asarray(ic).astype(np.float32)
    ia = i[..., 3:] / 255
    page[y + 1:y + 69, IX0:IX1] = page[y + 1:y + 69, IX0:IX1] * (1 - ia) + i[..., :3] * ia


small_icon('peach', 54, 855, (855, 499, 61, 0))
small_icon('margarita', 52, 848, (848, 498, 70, 18))
small_icon('pinacolada', 57, 847, (847, 498, 64, 18))
save(page, OUT('main-bg.webp'))

# selected timer box (live label goes on top)
tb = shots['lemon'][288:362, 1398:1610].copy()
erase(tb, 60, 14, 160, 58, 21)
save(tb, OUT('sel-time.webp'))
# selected radio button, its glow fading out in a circle
r = shots['lemon'][664:708, 925:969]
yy, xx = np.mgrid[0:44, 0:44] - 21.5
al = np.clip((21 - np.hypot(yy, xx)) / 7, 0, 1) * 255
Image.fromarray(np.dstack([r, al]).astype(np.uint8), 'RGBA').save(OUT('radio-on.webp'), quality=95, method=6)
print('ok')

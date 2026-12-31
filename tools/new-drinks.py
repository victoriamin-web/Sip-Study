#!/usr/bin/env python3
"""Draw the drinks that have no mockup: Espresso Martini, Old Fashioned, Kir Royale;
and the Sunset Martini, whose mockup is much plainer than the rest.

They follow the look of the mockup glasses: 2 px stepped cream outlines with a
warm glow, painterly liquid, and the wine glass's own stem and foot. Writes the
glass, moving parts and list icon of each into public/img/ and adds them to
parts.json. The shape of each glass's inside is in GLASSES in public/bar.js.

Run from the repo root, after build-assets.py:  python3 tools/new-drinks.py
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from icons import small_icon

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
X0, Y0, W, H = 700, 140, 340, 390
yy, xx = np.mgrid[0:H, 0:W]
PX, PY = xx + X0 + .5, yy + Y0 + .5
BX, BY = (xx // 2) * 2 + X0 + 1., (yy // 2) * 2 + Y0 + 1.   # 2 px blocks
rng = np.random.default_rng(5)


def noise(scale, seed):
    r = np.random.default_rng(seed)
    n = r.random((H // scale + 2, W // scale + 2))
    return np.kron(n, np.ones((scale, scale)))[:H, :W] - .5

def soft(scale, seed):
    im = Image.fromarray(((np.random.default_rng(seed).random((H // scale + 2, W // scale + 2))) * 255).astype(np.uint8))
    return np.asarray(im.resize((W, H), Image.BICUBIC)).astype(float) / 255 - .5

def blur(a, r):
    return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255

def ramp(v, stops, steps=14):
    """Map 0..1 to a colour ramp, in a limited number of tones like the art."""
    v = np.clip(v, 0, 1)
    v = v * .35 + np.round(v * steps) / steps * .65
    ks = [s[0] for s in stops]
    return np.dstack([np.interp(v, ks, [s[1][c] for s in stops]) for c in range(3)])

def ss(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)


class Layer:
    def __init__(s): s.rgb = np.zeros((H, W, 3)); s.a = np.zeros((H, W))
    def over(s, col, al):
        al = np.clip(np.broadcast_to(al, (H, W)), 0, 1).astype(float)
        col = np.broadcast_to(np.asarray(col, float), (H, W, 3))
        out = al + s.a * (1 - al)
        s.rgb = (col * al[..., None] + s.rgb * (s.a * (1 - al))[..., None]) / np.maximum(out, 1e-6)[..., None]
        s.a = out
    def image(s):
        return Image.fromarray(np.dstack([np.clip(s.rgb, 0, 255), s.a * 255]).astype(np.uint8), 'RGBA')

def lines(polys, width=1):
    """Polylines on the 2 px grid -> mask."""
    im = Image.new('L', (W // 2, H // 2)); d = ImageDraw.Draw(im)
    for p in polys:
        d.line([(round((x - X0) / 2 - .5), round((y - Y0) / 2 - .5)) for x, y in p], fill=255, width=width)
    return np.kron(np.asarray(im), np.ones((2, 2)))[:H, :W] / 255.

def ell(cx, cy, rx, ry, a=0, b=360, n=90):
    t = np.radians(np.linspace(a, b, n)); return [(cx + rx * np.cos(k), cy + ry * np.sin(k)) for k in t]
def in_ell(cx, cy, rx, ry, P=(BX, BY)): return ((P[0] - cx) / rx) ** 2 + ((P[1] - cy) / ry) ** 2 <= 1

CREAM, WARM, ORANGE = (255, 240, 214), (255, 208, 152), (255, 112, 38)
def outline(L, m, bright=1., glow=True):
    if glow:
        L_g = np.clip(blur(m, 2.8) * 1.15 + blur(m, 1.0) * .45, 0, .55)
        L.over(ORANGE, L_g * (1 - m))
    t = np.clip(.62 + noise(6, 3) * .9 + soft(24, 4) * .8, 0, 1) * bright
    L.over(np.array(WARM)[None, None] * (1 - t[..., None]) + np.array(CREAM)[None, None] * t[..., None], m)

def interp(profile): 
    ys, hs = zip(*profile); return lambda y: np.interp(y, ys, hs)

def body(cx, hw, y0, y1, ry1):
    """Inside of a glass between y0 and y1, its bottom edge curved like an oval."""
    h = hw(BY); u = (BX - cx) / np.maximum(h, 1e-3)
    return (np.abs(u) <= 1) & (BY >= y0) & (BY <= y1 + ry1 * np.sqrt(np.clip(1 - u ** 2, 0, 1))), u

def stem(L, cx, top, foot_scale=1., stem_scale=1., with_collar=True):
    """Stem and foot from the wine glass art: collar, stretched stem, foot."""
    src = np.asarray(Image.open(IMG('glass-wine.png')).convert('RGBA')).astype(float)
    collar, straight, foot = src[358-Y0:384-Y0], src[384-Y0:452-Y0], src[452-Y0:]
    if not with_collar: collar = collar[:0]
    n = 452 - Y0 - (top - Y0) - len(collar)
    idx = np.clip(np.linspace(0, len(straight) - 1, n).round().astype(int), 0, len(straight) - 1)
    arr = np.vstack([np.zeros((top - Y0, W, 4)), collar, straight[idx], foot])[:H]
    out = np.zeros_like(arr)
    for y in range(H):
        t = ss(470 - Y0, 486 - Y0, y); s = stem_scale * (1 - t) + foot_scale * t
        sx = np.round((np.arange(W) + X0 + .5 - cx) / s + 856 - X0 - .5).astype(int)
        ok = (sx >= 0) & (sx < W); out[y, ok] = arr[y, sx[ok]]
    out[..., 3] *= (np.abs(PX - cx) < 13 + np.clip(PY - top - 6, 0, 999) ** 2 * .2) | (PY > top + 14)
    out[..., 3] *= ((PY < 484) & (np.abs(PX - cx) < 34)) | (((PX - cx) / (62 * foot_scale)) ** 2 + ((PY - 501) / 17) ** 2 < 1)
    L.over(out[..., :3], out[..., 3] / 255)

def shade_glass(L, inside, u):
    """Empty glass: a breath of warm light and brighter towards the walls."""
    L.over((255, 214, 176), inside * (.05 + .16 * np.abs(u) ** 5))

parts = {}
def part(k, kind, L, **extra):
    im = L.image() if isinstance(L, Layer) else L
    box = im.getbbox(); c = im.crop(box)
    name = f'part-{k}-{kind}{len(parts.setdefault(k, []))}.png'; c.save(IMG(name), optimize=True)
    e = {'kind': kind, 'src': '/img/' + name, 'x': box[0] + X0, 'y': box[1] + Y0, 'w': c.width, 'h': c.height}; e.update(extra)
    parts[k].append(e)


# ------------------------------------------------------------ Old Fashioned --
def cube(size, rnd, wet, cracks=1.):
    """One clear block of ice, ray-marched: a rounded box seen from just above.
    It is mostly see-through: bright edges, the far edges showing through, a
    little haze in the core and a few glints; the drink does the rest."""
    n = int(size * 1.75) // 2 * 2 + 8
    g = (np.arange(n) - n / 2 + .5)
    X, Y = np.meshgrid(g, g); X, Y = np.floor(X / 2) * 2 + 1, np.floor(Y / 2) * 2 + 1
    ya, pi = np.radians(33), np.radians(-24)
    cyw, syw, cp, sp = np.cos(ya), np.sin(ya), np.cos(pi), np.sin(pi)
    def tolocal(x, y, z):  # view -> box space (y down)
        y1, z1 = y * cp - z * sp, y * sp + z * cp
        return x * cyw + z1 * syw, y1, -x * syw + z1 * cyw
    b = np.array([size * .5, size * .47, size * .5]); r = size * rnd
    def sdf(p):
        q = [np.abs(p[i]) - b[i] + r for i in range(3)]
        return np.sqrt(sum(np.maximum(k, 0) ** 2 for k in q)) + np.minimum(np.maximum.reduce(q), 0) - r
    def march(X, Y, way):  # way 1: the near side, -1: the far side
        z = np.full(X.shape, -size * 1.6 * way)
        for _ in range(60): z = z + sdf(tolocal(X, Y, z)) * .95 * way
        p = tolocal(X, Y, z); e = .6
        N = [sdf([p[j] + e * (i == j) for j in range(3)]) - sdf([p[j] - e * (i == j) for j in range(3)]) for i in range(3)]
        l = np.sqrt(sum(k * k for k in N)) + 1e-6
        s = np.sort(np.stack([np.clip(np.abs(p[i]) / b[i], 0, 1) for i in range(3)]), axis=0)
        return np.abs(sdf(p)) < .8, p, [k / l for k in N], s[1]   # s[1] near 1: on an edge
    hit, p, N, s1 = march(X, Y, 1)
    # the far side, bent a little towards the middle as ice does
    _, pb, _, s1b = march(X * 1.10, Y * 1.10 - size * .03, -1)
    top, left = np.clip(-N[1], 0, 1), np.clip(np.abs(N[2]), 0, 1)
    px_ = 2.4 / size
    edge, far = ss(.90 - px_, .985, s1), ss(.92 - px_, .985, s1b)
    shade = ss(.70, .88, s1) * (1 - edge)                          # dark refraction just inside each edge
    core = np.clip(1 - s1, 0, 1)
    im = Image.fromarray((np.random.default_rng(12).random((max(n // 14, 3),) * 2) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
    cl = np.asarray(im).astype(float) / 255 - .5
    r1 = np.random.default_rng(9)
    q = [k / size for k in p]
    crack = (np.abs((q[0] + q[1] * .7 + .10 + cl * .10) % .62 - .2) < .016) * core * 2   # thin planes inside
    crack = np.clip(crack + (np.abs((q[2] - q[1] * .5 + cl * .16) % .7 - .33) < .013) * core * 1.6, 0, 1)
    crack = crack * cracks
    fizz = np.kron(r1.random((n // 2, n // 2)) > .986, np.ones((2, 2)))[:n, :n] * (core > .12)   # trapped air
    side = 1 - top - left
    out, al = np.zeros((n, n, 3)), np.zeros((n, n))
    def over(col, a):
        nonlocal out, al
        a = np.clip(a, 0, 1) * hit; t = a + al * (1 - a)
        out = (np.array(col, float) * a[..., None] + out * (al * (1 - a))[..., None]) / np.maximum(t, 1e-6)[..., None]; al = t
    white, pale, dark = ((255, 214, 142), (255, 238, 196), (104, 30, 2)) if wet else ((255, 232, 208), (255, 250, 240), (58, 20, 8))
    steps = lambda v: np.round(v * 9) / 9
    over(white, steps(np.clip((.10 * left + .17 * side + .30 * top + .16 * cl) * (.85 if wet else 1), 0, 1)))
    over(white, steps(.34 * np.exp(-((q[0] + .02) ** 2 + (q[1] - .05) ** 2 + q[2] ** 2 * .3) / .035) * core * (cl > -.18)))
    over(dark, .34 * shade * (1 - .5 * top))
    over(pale, far * (.34 if wet else .40) * (1 - edge))
    over(pale, crack * .42)
    over(pale, fizz * .55)
    broken = np.clip(.80 + cl * 1.1, .35, 1)
    over(pale, edge * broken * (.66 if wet else .86))
    # glints: a window of light on the top face, a streak down the left one
    over((255, 255, 250), (top > .8) * (np.abs(q[0] + .20) < .10) * (np.abs(q[2] + .16) < .16) * (.45 if wet else .80))
    over((255, 255, 250), (left > .8) * (np.abs(q[0] + .36) < .035) * (q[1] > -.30) * (q[1] < .12) * (.40 if wet else .62))
    hi = np.kron(hit[::2, ::2], np.ones((2, 2), bool))[:n, :n]
    rim = hi & ~(np.roll(hi, 2, 0) & np.roll(hi, -2, 0) & np.roll(hi, 2, 1) & np.roll(hi, -2, 1))
    over(pale, rim * broken * (.62 if wet else .92))
    return np.dstack([out, al * hi * 255]).clip(0, 255).astype(np.uint8)

def old_fashioned():
    k, cx = 'oldfashioned', 855
    hw = interp([(320, 80), (500, 71)]); inner = lambda y: hw(y) - 5
    rim, ry, full, floor, foot = 322, 17, 352, 458, 488
    L = Layer()
    L.over((20, 5, 0), np.exp(-(((PX - cx) / 82) ** 4 + ((PY - 497) / 9) ** 2)) * .75)
    allin, u = body(cx, hw, rim, foot, 11)
    shade_glass(L, allin | in_ell(cx, rim, 80, ry), np.clip(u, -1, 1))
    # thick crystal base
    base, _ = body(cx, hw, floor, foot, 11); ub = u
    v = .30 + .25 * np.sin(ub * 9 + BY * .05) + .35 * np.exp(-((ub + .55) / .10) ** 2) + .30 * np.exp(-((ub - .48) / .08) ** 2) + soft(10, 21) * .5 + .25 * ss(478, 496, BY)
    L.over(ramp(v, [(0, (58, 18, 6)), (.35, (132, 52, 18)), (.6, (214, 112, 44)), (.8, (255, 196, 124)), (1, (255, 246, 226))], 9), base * .92)
    liq, ul = body(cx, inner, full, floor, 11)
    top = (BY - full) / (floor - full)
    v = .56 - .30 * np.abs(ul) ** 3 + .16 * np.exp(-((ul + .05) ** 2 / .22 + (top - .45) ** 2 / .16)) - .26 * top + soft(26, 7) * .22 + soft(7, 8) * .09 + noise(2, 9) * .05
    v += .20 * np.exp(-((ul - .62) / .06) ** 2) * (top > .08) + .18 * ss(.86, 1.05, top)
    amber = [(0, (92, 26, 2)), (.25, (156, 56, 6)), (.45, (206, 88, 12)), (.62, (234, 124, 26)), (.8, (252, 170, 62)), (1, (255, 222, 140))]
    L.over(ramp(v, amber), liq * .97)
    L.over((60, 14, 2), liq * ss(.93, 1, np.abs(ul)) * .5)
    L.over(ramp(.72 + soft(16, 5) * .3 - .15 * (BY - full) / 13, amber), in_ell(cx, full + 1, inner(full), 13) * .95)
    outline(L, lines([ell(cx, floor, inner(floor), 11, 0, 180)]), .8, False)
    outline(L, lines([ell(cx, rim, 80, ry, 180, 360), [(cx - 80, rim), (cx - 71, foot)], [(cx + 80, rim), (cx + 71, foot)], ell(cx, foot, 71, 11, 0, 180)]))
    L.image().save(IMG(f'glass-{k}.png'), optimize=True)
    # the floor of the empty glass, shown once the last sip is gone
    D = Layer(); lens = in_ell(cx, floor, inner(floor), 12) & (BY < floor + 13)
    v = .34 + .20 * np.abs((BX - cx) / 68) ** 2 + soft(12, 23) * .34 - .010 * (BY - floor) + .3 * np.exp(-((BX - 812) / 7) ** 2)
    D.over(ramp(v, [(0, (52, 18, 8)), (.35, (104, 44, 20)), (.6, (176, 96, 48)), (.8, (240, 178, 112)), (1, (255, 236, 200))], 9), lens * 1.)
    outline(D, lines([ell(cx, floor, inner(floor), 11, 0, 180)]), .8, False); outline(D, lines([ell(cx, floor, inner(floor), 11, 180, 360)]) * .45, .7, False)
    # ice: sixteen stages of melting, as a strip; top half dry, bottom half in the drink
    N = 16; cell = 170
    strip = Image.new('RGBA', (cell * N, cell * 2)); rows = []
    for i in range(N):
        q = i / (N - 1); size = 78 * (1 - q) + 17 * q; rnd = .07 + .33 * q ** .8
        for j, wet in enumerate((False, True)):
            c = Image.fromarray(cube(size, rnd, wet), 'RGBA')
            strip.alpha_composite(c, (i * cell + (cell - c.width) // 2, j * cell + (cell - c.height) // 2))
        bb = strip.crop((i * cell, 0, (i + 1) * cell, cell)).getbbox(); rows.append([bb[1], bb[3]])
    strip.save(IMG(f'part-{k}-cube.png'), optimize=True)
    parts[k] = [{'kind': 'cube', 'src': f'/img/part-{k}-cube.png', 'x': cx, 'y': full, 'w': cell, 'h': cell, 'rows': rows}]
    part(k, 'dry', D)
    # the cut-crystal pattern, highlights and front of the rim stay in front
    F = Layer(); cuts = []; y0c, y1c = 412, 470
    yc = np.linspace(y0c, y1c, 24)
    for s0 in np.arange(-180, 181, 22.5):
        for d in (1, -1):
            th = np.radians(s0 + d * (yc - y0c) / (y1c - y0c) * 45); ok = np.cos(th) > .12
            pts = [(cx + hw(y) * np.sin(t), y + 12 * np.cos(t)) for y, t, o in zip(yc, th, ok) if o]
            if len(pts) > 2: cuts.append(pts)
    c = lines(cuts); rgm = lines([[(x, y) for x, y in ell(cx, y0c, hw(y0c), 12, 4, 176)], ell(cx, y0c - 5, hw(y0c - 5), 12, 4, 176)])
    F.over((70, 18, 2), np.roll(c, 2, 0) * .30)
    F.over((255, 216, 158), c * (.40 + .25 * (soft(18, 31) > 0)))
    F.over((255, 226, 176), rgm * .55)
    facet = (np.sin(np.arcsin(np.clip(u, -1, 1)) * 16) > .72) & (BY > 424) & (BY < 470) & (noise(8, 6) > .18) & (np.abs(u) < .95)
    F.over((255, 232, 190), facet * .40)
    st = (u > -.86) & (u < -.70) & (BY > rim + 10) & (BY < 408)
    F.over((255, 240, 222), st * (.62 - .25 * ss(330, 408, BY)))
    F.over((255, 240, 222), ((u > .80) & (u < .86) & (BY > rim + 10) & (BY < 404)) * .30)
    outline(F, lines([ell(cx, rim, 80, ry, 0, 180)]), .9, False)
    part(k, 'garnish', F)
    # a ribbon of orange peel over the rim
    P = Layer(); n = 420; t = np.linspace(0, 1, n)      # a helix of zest hanging from the rim
    ax, ay = 925 - 14 * t, 288 + 84 * t                 # its axis, outside down into the glass
    ph = t * np.pi * 3.1 - .5; R_ = 15 * (1 - .35 * t); wdt = 10.5 * np.sin(np.pi * np.clip(t * .92 + .06, 0, 1)) ** .5
    col_ = np.zeros((H, W, 3)); dep = np.full((H, W), -9e9); on = np.zeros((H, W), bool)
    for i in range(n):
        x_, z_ = ax[i] + R_[i] * np.cos(ph[i]), R_[i] * np.sin(ph[i])
        y_ = ay[i] + z_ * .28
        w = wdt[i]; dy = BY - y_
        m = (np.abs(BX - x_) < 2.1) & (np.abs(dy) < w * .8) & (z_ > dep)
        if not m.any(): continue
        lit = .60 + .30 * np.cos(ph[i] - 1.9) - .22 * dy / max(w, 1)
        out_ = z_ > 0
        st_ = [(0, (150, 44, 0)), (.3, (222, 88, 4)), (.55, (252, 132, 16)), (.8, (255, 178, 54)), (1, (255, 226, 130))] if out_ else [(0, (196, 112, 52)), (.5, (244, 192, 122)), (1, (255, 236, 198))]
        c = ramp(np.broadcast_to(lit, (H, W)) + noise(2, 42) * .22, st_, 8)
        if out_: c = np.where((np.abs(dy) > w * .8 - 2.2)[..., None], np.array((255, 214, 140.)), c)
        col_[m] = c[m]; dep[m] = z_; on |= m
    P.over(ORANGE, blur(on * 1., 2.2) * .42 * ~on); P.over(col_, on * 1.)
    ed = on & ~(np.roll(on, 2, 0) & np.roll(on, -2, 0) & np.roll(on, 2, 1) & np.roll(on, -2, 1))
    P.over((150, 48, 4), ed * .35)
    part(k, 'garnish', P)


# --------------------------------------------------------- Espresso Martini --
def espresso():
    k, cx = 'espresso', 855
    prof = [(230, 92), (244, 92.5), (256, 91), (268, 87), (280, 79.5), (290, 70), (299, 58), (307, 44), (313, 30), (317, 18), (320, 8)]
    hw = interp(prof); inner = lambda y: np.maximum(hw(y) - 4, 1)
    rim, ry, full = 230, 17, 252
    L = Layer(); stem(L, cx, 316, .98)
    bowl, u = body(cx, hw, rim, 320, 0)
    shade_glass(L, bowl | in_ell(cx, rim, 92, ry), np.clip(u, -1, 1))
    liq, ul = body(cx, inner, full, 316, 0)
    d = (BY - full) / 64
    v = .20 + .22 * np.exp(-((ul - .55) / .22) ** 2) * (1 - d * .5) + .30 * ss(.62, .98, np.abs(ul)) + soft(22, 51) * .14 + soft(7, 52) * .07 + .16 * np.exp(-((d - .9) / .16) ** 2) + noise(2, 53) * .03
    v += .30 * np.exp(-((np.hypot(ul * .9, (d - .1) * .9) - .80) / .035) ** 2) * (ul > .1)
    L.over(ramp(v, [(0, (20, 5, 2)), (.25, (44, 14, 6)), (.45, (84, 32, 12)), (.65, (142, 62, 24)), (.85, (206, 112, 52)), (1, (248, 178, 106))]), liq * .98)
    side = [(cx - h, y) for y, h in prof], [(cx + h, y) for y, h in prof]
    outline(L, lines([ell(cx, rim, 92, ry, 180, 360), *side]))
    L.image().save(IMG(f'glass-{k}.png'), optimize=True)
    F = Layer()
    st = (u > -.80) & (u < -.66) & (BY > rim + 12) & (BY < 300)
    F.over((255, 236, 214), st * (.55 - .40 * ss(244, 298, BY)))
    F.over((255, 236, 214), ((u > .76) & (u < .81) & (BY > rim + 12) & (BY < 282)) * .26)
    outline(F, lines([ell(cx, rim, 92, ry, 0, 180)]), .9, False)
    part(k, 'garnish', F)
    # three coffee beans
    for i, ang in enumerate((-90, 28, 152)):
        B = Layer(); r = np.radians(ang); bx, by = 855, 252
        X, Y = (BX - bx), (BY - by) / .62
        a_, b_ = X * np.cos(r) + Y * np.sin(r), -X * np.sin(r) + Y * np.cos(r)
        on = (a_ / 12.5) ** 2 + (b_ / 8.6) ** 2 <= 1
        v = .45 - .035 * X - .05 * Y + noise(2, 60 + i) * .16
        B.over(ramp(v, [(0, (44, 14, 5)), (.4, (96, 42, 17)), (.7, (152, 78, 36)), (1, (226, 148, 88))], 7), on * 1.)
        B.over((24, 7, 2), (on & (np.abs(b_ + 1.4 * np.sin(a_ * .3)) < 1.3)) * .95)
        part(k, 'bean', B, ang=ang)


# --------------------------------------------------------------- Kir Royale --
def kir():
    k, cx = 'kir', 855
    prof = [(164, 32), (190, 35), (220, 37.5), (255, 38.5), (290, 37), (318, 32.5), (338, 26.5), (354, 19), (366, 12), (374, 6)]
    hw = interp(prof); inner = lambda y: np.maximum(hw(y) - 4, 1)
    rim, ry, full = 164, 7.5, 190
    L = Layer(); stem(L, cx, 368, .82, .86)
    bowl, u = body(cx, hw, rim, 374, 0)
    shade_glass(L, bowl | in_ell(cx, rim, 32, ry), np.clip(u, -1, 1))
    liq, ul = body(cx, inner, full, 369, 0); d = np.clip((BY - full) / 180, 0, 1)
    # cassis sinks: rose-gold at the top, deep berry at the bottom
    stops = [(0, (255, 176, 128)), (.16, (255, 138, 112)), (.36, (246, 88, 98)), (.58, (218, 40, 84)), (.80, (158, 14, 62)), (1, (104, 6, 44))]
    base = ramp(d + soft(20, 71) * .16 + soft(8, 72) * .07 + noise(2, 73) * .03, stops, 18)
    lit = 1.0 + .20 * np.exp(-((ul + .1) / .35) ** 2) - .30 * np.abs(ul) ** 4 + soft(14, 74) * .12
    L.over(np.clip(base * lit[..., None] + 14 * np.exp(-((ul + .1) / .35) ** 2)[..., None], 0, 255), liq * .97)
    L.over((255, 200, 170), liq * np.exp(-((ul - .72) / .07) ** 2) * .35)
    L.over(ramp(.05 + soft(10, 75) * .3 + .1, stops), in_ell(cx, full + 1, inner(full), 5.5) * .95)
    r = np.random.default_rng(76)                       # strings of fine bubbles
    for _ in range(60):
        by = r.uniform(full + 8, 362); b = int(r.choice([-.5, -.18, .1, .42]) * inner(by) + r.normal(0, 1.4)) + cx
        L.over((255, 226, 196), ((BX - b) ** 2 + (BY - by) ** 2 < 1.2) * liq * r.uniform(.35, .85))
    side = [(cx - h, y) for y, h in prof], [(cx + h, y) for y, h in prof]
    outline(L, lines(side))
    m = lines([ell(cx, rim, 32, ry, 180, 360)]); outline(L, m); L.over((255, 196, 84), m * .85)
    L.image().save(IMG(f'glass-{k}.png'), optimize=True)
    F = Layer()
    F.over((255, 240, 224), ((u > -.76) & (u < -.52) & (BY > rim + 11) & (BY < 336)) * (.60 - .42 * ss(200, 336, BY)))
    F.over((255, 240, 224), ((u > .80) & (u < .88) & (BY > rim + 11) & (BY < 300)) * .24)
    m = lines([ell(cx, rim, 32, ry, 0, 180)]); outline(F, m, .9, False); F.over((255, 200, 92), m * .85)
    band = body(cx, hw, rim + 1, rim + 5, ry)[0] & ~body(cx, hw, rim + 1, rim + 2, ry)[0]
    F.over(ramp(.5 + soft(6, 78) * .9, [(0, (176, 96, 22)), (.5, (244, 176, 66)), (1, (255, 238, 170))], 6), band * .8)
    part(k, 'garnish', F)
    # a raspberry, from the berries in the mockup
    im = Image.open(os.path.join(ROOT, 'design', 'main-lemon.webp')).convert('RGB').crop((768, 648, 844, 724))
    t = np.asarray(im).astype(float); ty, tx = np.mgrid[0:76, 0:76]
    al = np.clip((t[..., 0] - 78) / 30, 0, 1) * np.clip((t[..., 0] - t[..., 1] - 28) / 24, 0, 1)
    al *= ((tx - 29.5) / 18.5) ** 2 + ((ty - 44.5) / 19.5) ** 2 <= 1
    al = np.maximum(al, ((tx - 29.5) / 14) ** 2 + ((ty - 45) / 15.5) ** 2 <= 1)
    c = Image.fromarray(np.dstack([t, al * 255]).astype(np.uint8), 'RGBA').crop((10, 24, 50, 65))
    c = c.resize((29, 30), Image.LANCZOS)
    R = Image.new('RGBA', (W, H)); R.paste(c, (841 - X0, 175 - Y0))
    part(k, 'berry', R)


# ---------------------------------------------------------- Sunset Martini --
# Redrawn: the mockup's version is much plainer than the other drinks. Same
# drink: a V glass, sunset orange, and a cherry on the left of the rim.
def martini():
    k, cx = 'martini', 855
    # the bowl narrows into the stem in one curve; under the drink it is solid glass
    prof = [(214, 110), (222, 107), (300, 44.5), (310, 36.5), (320, 29), (328, 23.8), (336, 19.4), (344, 16), (352, 13.4), (362, 11), (374, 9), (388, 7.6), (404, 7)]
    hw = interp(prof); inner = interp([(214, 106.5), (222, 103.5), (300, 41), (316, 28), (326, 19.5), (332, 13), (336, 7), (338, 2)])
    rim, ry, full = 214, 18, 241
    L = Layer(); stem(L, cx + 1, 352, 1.02, with_collar=False)
    L.a *= ss(362, 398, BY)                                # fades in below the bowl's own curve
    bowl, u = body(cx, hw, rim, 404, 0)
    shade_glass(L, bowl | in_ell(cx, rim, 110, ry), np.clip(u, -1, 1))
    # the solid glass below the drink: it picks up the red above and the lamp's warm light
    solid = bowl * ss(306, 330, BY)
    v = .34 + .34 * np.exp(-((u + .45) / .20) ** 2) + .26 * np.exp(-((u - .62) / .13) ** 2) - .22 * np.exp(-((u - .10) / .26) ** 2) + soft(9, 90) * .22
    fade = 1 - ss(366, 402, BY)
    L.over(ramp(v, [(0, (70, 14, 8)), (.3, (136, 36, 16)), (.55, (206, 86, 40)), (.8, (250, 172, 112)), (1, (255, 236, 208))], 9), solid * fade * .85)
    liq, ul = body(cx, inner, full, 338, 0); d = np.clip((BY - full) / 98, 0, 1)
    # a sunset: gold on top, through orange, to a deep red at the tip
    stops = [(0, (255, 200, 84)), (.12, (255, 164, 42)), (.32, (255, 116, 16)), (.54, (238, 70, 14)), (.76, (196, 30, 20)), (1, (122, 8, 22))]
    base = ramp(d * .92 + .10 * np.abs(ul) ** 2 + soft(30, 91) * .20 + soft(9, 92) * .08 + noise(2, 93) * .03, stops, 18)
    lit = 1 + .14 * np.exp(-((ul + .18) / .30) ** 2) - .40 * np.abs(ul) ** 4 + soft(14, 94) * .12
    L.over(np.clip(base * lit[..., None], 0, 255), liq * .97)
    # light bent through the cone: a warm glow low in the middle and soft slanted folds
    L.over((255, 196, 96), liq * np.exp(-((ul - .10) ** 2 / .16 + (d - .46) ** 2 / .035)) * .30)
    fold = np.exp(-((ul - .52 - .10 * np.sin(d * 5)) / .05) ** 2) + .8 * np.exp(-((ul + .50 + .08 * np.sin(d * 6)) / .04) ** 2)
    L.over((255, 218, 140), liq * fold * (.34 - .20 * d) * (soft(12, 95) > -.22))
    L.over((120, 16, 6), liq * np.exp(-((ul - .74) / .09) ** 2) * .30)
    L.over((255, 158, 64), liq * ss(.91, .97, np.abs(ul)) * .60)
    # the shadow and bright lip just under the surface
    lip = np.sqrt(np.clip(1 - ul ** 2, 0, 1)) * inner(full) * .15
    L.over((255, 232, 164), liq * (np.abs(BY - full - lip - 1) < 1.2) * .55)
    L.over((196, 62, 10), liq * np.exp(-((BY - full - lip - 6) / 3.2) ** 2) * .30)
    r = np.random.default_rng(96)
    for _ in range(34):                                    # flecks of light
        by = r.uniform(full + 18, 326); b = cx + r.uniform(-.8, .8) * inner(by)
        L.over((255, 236, 176), ((np.abs(BX - b) < 1.1) & (np.abs(BY - by) < 1.1)) * liq * r.uniform(.25, .7))
    L.over((255, 206, 150), (np.abs(np.hypot((BX - cx) / 11, (BY - 331) / 8) - 1) < .16) * (BY > 332) * .75)   # light caught under the tip
    # the surface, seen from just above
    sf = in_ell(cx, full + 1, inner(full), 14.5)
    L.over(ramp(.10 + soft(18, 97) * .26 + .14 * (full + 8 - BY) / 14 + noise(2, 98) * .04, stops), sf * .96)
    L.over((255, 240, 190), sf * (np.abs(((BX - cx + 26) / 46) ** 2 + ((BY - full + 3) / 5) ** 2 - 1) < .16) * .40)
    side = [(cx - h, y) for y, h in prof], [(cx + h, y) for y, h in prof]
    outline(L, lines([ell(cx, rim, 110, ry, 180, 360), *side]))
    L.image().save(IMG(f'glass-{k}.png'), optimize=True)
    F = Layer()
    F.over((255, 240, 220), ((u > -.80) & (u < -.68) & (BY > rim + 13) & (BY < 306)) * (.50 - .42 * ss(226, 304, BY)))
    F.over((255, 240, 220), ((u > -.63) & (u < -.60) & (BY > rim + 15) & (BY < 286)) * .26)
    F.over((255, 240, 220), ((u > .78) & (u < .83) & (BY > rim + 12) & (BY < 292)) * .30)
    outline(F, lines([ell(cx, rim, 110, ry, 0, 180)]), .9, False)
    part(k, 'garnish', F)
    # the cherry on the rim: the painted one from the Pinna Colada mockup, a little larger
    box = (804, 148, 884, 240); bw, bh = box[2] - box[0], box[3] - box[1]
    t = np.asarray(Image.open(os.path.join(ROOT, 'design', 'main-pinacolada.webp')).convert('RGB').crop(box)).astype(float)
    m0, m1 = 223 - box[1], 228 - box[1]                    # the hurricane glass's rim line crosses it: mend those rows
    for y in range(m0, m1 + 1):
        q = (y - m0 + 1) / (m1 - m0 + 2); t[y] = t[m0 - 1] * (1 - q) + t[m1 + 1] * q
    ty, tx = np.mgrid[box[1]:box[3], box[0]:box[2]] + .5
    for y in range(203 - box[1]):                          # stand the stalk a little more upright
        t[y] = np.roll(t[y], round((203 - box[1] - y) * .42), axis=0)
    red = np.clip((t[..., 0] - 88) / 40, 0, 1) * np.clip((t[..., 0] - t[..., 1] * 1.5 - 30) / 30, 0, 1)
    ball = ((tx - 854) / 20) ** 2 + ((ty - 212.5) / 18.5) ** 2 <= 1
    twig = red * (ty < 203) * (tx < 858) * (np.abs(tx - np.interp(ty, [155, 162, 172, 184, 200], [813, 820, 833, 843, 850]) - (203 - ty) * .42) < 7)
    al = np.maximum(ball * 1., twig)
    im = np.dstack([t * al[..., None], al * 255]); z = 1.25  # premultiplied, so no dark fringe
    im = np.dstack([np.asarray(Image.fromarray(im[..., c].astype(np.float32)).resize((round(bw * z), round(bh * z)), Image.BICUBIC)) for c in range(4)])
    ca = np.clip(im[..., 3], 0, 255); rgb = np.clip(im[..., :3] * 255 / np.maximum(ca, 1)[..., None], 0, 255)
    cut = Image.fromarray(np.dstack([rgb, ca]).astype(np.uint8), 'RGBA')
    C = Image.new('RGBA', (W, H)); C.paste(cut, (round(761 - (854 - box[0]) * z) - X0, round(213 - (213.5 - box[1]) * z) - Y0))
    part(k, 'garnish', C)


def main():
    martini(); old_fashioned(); espresso(); kir()
    pj = json.load(open(IMG('parts.json'))); pj.update(parts)
    json.dump(pj, open(IMG('parts.json'), 'w'), indent=1)
    for k in parts:
        if k == 'martini':
            small_icon(IMG, k, parts[k], 57, 856, (856, 498, 66, 20), 1.9, how=Image.BICUBIC); continue
        c = Image.new('RGBA', (W, H)); c.alpha_composite(Image.open(IMG(f'glass-{k}.png')))
        if k == 'espresso':                      # foam cap
            F = Layer(); F.over((184, 116, 64), body(855, interp([(240, 88), (268, 83), (280, 75)]), 253, 264, 13)[0] * 1.); F.over((238, 200, 146), in_ell(855, 253, 88, 13) * 1.); c.alpha_composite(F.image())
        for p in parts[k]:
            im = Image.open(IMG(p['src'][5:]))
            if p['kind'] == 'cube':
                wet, dry = im.crop((0, 170, 170, 340)), im.crop((0, 0, 170, 118 - 41)); c.alpha_composite(wet, (855 - 84 - X0, 386 - 85 - Y0)); c.alpha_composite(dry, (855 - 84 - X0, 386 - 85 - Y0))
            elif p['kind'] != 'dry': c.alpha_composite(im, (p['x'] - X0, p['y'] - Y0))
        b = c.getbbox(); c = c.crop(b); z = {'oldfashioned': 40, 'espresso': 50, 'kir': 54}[k]; w = round(c.width * z / c.height)
        a = np.asarray(c).astype(float); a[..., :3] *= a[..., 3:] / 255
        sm = np.dstack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, z), Image.BOX)) for i in range(4)])
        al = sm[..., 3:]; rgb = np.where(al > 0, sm[..., :3] * 255 / np.maximum(al, 1), 0); al = np.clip(al * 1.25, 0, 255)
        ic = Image.new('RGBA', (80, 68)); ic.paste(Image.fromarray(np.dstack([np.clip(rgb * 1.12, 0, 255), al]).astype(np.uint8), 'RGBA'), ((104 - w) // 2, (68 - z) // 2 + 2))
        ic.save(IMG(f'icon-{k}.png'))


if __name__ == '__main__':
    main()

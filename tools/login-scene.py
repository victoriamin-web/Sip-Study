#!/usr/bin/env python3
"""Paint the log-in page's background: a study table late in the evening, from above.

A dictionary lies open at "Sip & Study" (its pages are set in login_page.py), a Kir
Royale has tipped over beside it and is soaking into the paper, there is an Old
Fashioned in the corner and a knitted throw over the edge of the table. The light is
a lamp somewhere off to the upper left.

Everything is pixel art on an 800 x 450 grid, enlarged three times; only the print
on the pages is finer. The bubbles in the spilled drink are live: public/login-fizz.js
draws them, using login-spill.json from here.

Run from the repo root:  python3 tools/login-scene.py
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import login_page as page

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = lambda *p: os.path.join(ROOT, 'public', 'img', *p)
K, W, H = 3, 800, 450
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) + .5
rng = np.random.default_rng(12)
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
BAYER = np.tile(np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32, (H // 4 + 1, W // 4 + 1))[:H, :W]
def noise(sx, sy, seed, w=W, h=H):
    n = np.random.default_rng(seed).random((int(h / sy) + 3, int(w / sx) + 3)).astype(np.float32)
    return np.asarray(Image.fromarray(n).resize((w, h), Image.BICUBIC)) - .5
grain = lambda seed: np.random.default_rng(seed).random((H, W)) - .5
def blur(m, r): return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
def ramp(v, stops, steps=12, dither=.8):
    """A short palette with ordered dithering between its tones."""
    v = np.clip(np.round(np.clip(v, 0, 1) * steps + (BAYER - .5) * dither) / steps, 0, 1); ks = [k for k, _ in stops]
    return np.dstack([np.interp(v, ks, [c[i] for _, c in stops]) for i in range(3)])
scene = np.zeros((H, W, 3))
def over(col, al):
    global scene
    al = np.clip(np.broadcast_to(al, (H, W)), 0, 1)[..., None]; scene = scene * (1 - al) + np.asarray(col, float) * al
def mult(col, al):
    global scene
    al = np.clip(np.broadcast_to(al, (H, W)), 0, 1)[..., None]; scene = scene * (1 - al + al * np.asarray(col, float) / 255)
def lines(polys, width=1):
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for p in polys: d.line([(float(x), float(y)) for x, y in p], fill=255, width=width)
    return np.asarray(im) / 255.
def move(m, dx, dy):
    o = np.zeros_like(m); o[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = m[max(-dy, 0):H - max(dy, 0), max(-dx, 0):W - max(dx, 0)]; return o
def shadow(m, dx, dy, r, k): mult((40, 14, 10), move(blur(m, r), dx, dy) * k)

# ----------------------------------------------------------------- the table --
wood = [(0, (30, 12, 8)), (.2, (52, 22, 12)), (.42, (82, 38, 20)), (.62, (112, 56, 28)), (.82, (144, 78, 40)), (1, (178, 106, 58))]
plank = np.floor((yy + 34) / 92).astype(int); inpl = (yy + 34) % 92
v = np.zeros((H, W))
for q in range(plank.max() + 1):
    knot = np.random.default_rng(60 + q); kx, ky = knot.uniform(0, W), knot.uniform(20, 72)
    ring = inpl + 34 * noise(230, 60, 20 + q) + 7 * noise(60, 14, 40 + q) + 26 * np.exp(-((xx - kx) / 60) ** 2 - ((inpl - ky) / 16) ** 2)
    f = .47 + .10 * np.sin(ring * .52) + .07 * np.sin(ring * 1.37 + 2) + .16 * noise(90, 1.3, 80 + q) + .10 * noise(26, 1, 120 + q) + knot.uniform(-.07, .07)
    v = np.where(plank == q, f, v)
v -= .34 * (inpl < 1.2) + .10 * (inpl > 90.5); v += .10 * ((inpl > 1.2) & (inpl < 2.4)); v -= .10 * (grain(5) > .47)
scene = ramp(v, wood, 15)

# --------------------------------------------------------- the knitted throw --
fold = noise(70, 70, 7); edge = 268 + xx * .98 + 13 * np.sin(xx * .055 + .6) + 8 * noise(40, 400, 8)       # its hem runs down to the right
throw = yy > edge; ta = np.radians(38); a_, b_ = xx * np.cos(ta) + yy * np.sin(ta) + 16 * fold, -xx * np.sin(ta) + yy * np.cos(ta) + 10 * noise(90, 60, 9)
cw, ch = 11., 8.5; col = a_ / cw; pf = np.abs(col % 1 - .5); f = (b_ / ch + pf * 1.25) % 1; cable = np.floor(col).astype(int) % 7
k = .52 + .34 * np.sin(f * np.pi) ** .8 - .62 * (pf < .055) - .50 * (pf > .455) - .42 * (f < .13) + .12 * (f > .3) * (f < .55) * (pf > .12) * (pf < .3)
k = np.where(cable == 3, .20 + .22 * np.sin(b_ / ch * np.pi) ** 2, k) + .42 * fold + .10 * grain(10)
wool = [(0, (54, 14, 14)), (.25, (96, 28, 22)), (.5, (150, 54, 36)), (.72, (190, 86, 54)), (.9, (222, 126, 82)), (1, (240, 164, 114))]
shadow(throw, 4, -4, 4, .75); over(ramp(k - .22 * (yy < edge + 5) * (yy > edge), wool, 9), throw)
over((240, 150, 104), (np.abs(yy - edge - 1) < 1) * ((a_ % 5) < 3) * .7)
fr = np.random.default_rng(14)                                                                         # the fringe
for x0 in np.arange(6, 200, 9.5):
    y0 = 268 + x0 * .98 + 13 * np.sin(x0 * .055 + .6) + 1; n = 7; ang = np.radians(-46 + fr.uniform(-16, 16)); L = fr.uniform(13, 19)
    for s in range(3):
        p = [(x0 + s * 1.3 + np.cos(ang + (s - 1) * .13) * L * t + 1.4 * np.sin(t * 4 + x0), y0 + np.sin(ang + (s - 1) * .13) * L * t) for t in np.linspace(0, 1, n)]
        m = lines([p]); mult((50, 18, 14), np.roll(m, (1, 1), (0, 1)) * .6); over([(150, 54, 36), (204, 100, 64), (120, 38, 28)][s], m)

# -------------------------------------------------------------- the spill --
BA, BX, BY = np.radians(10), 418, 192                                                                  # the book: angle and middle
def blob(q): return sum(w * np.exp(-(((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2)) for x, y, rx, ry, w in q)
field = blob([(364, 404, 30, 20, 1.1), (330, 408, 34, 22, 1.2), (286, 418, 34, 17, 1.1), (246, 430, 20, 10, .9), (318, 386, 34, 22, 1), (300, 438, 22, 9, .7),
              (212, 437, 6.5, 4.5, 1), (198, 428, 3.2, 2.6, 1), (262, 444, 5, 3.4, .9), (348, 438, 5, 3.6, 1), (372, 436, 3, 2.4, 1), (226, 418, 3, 2.4, 1)]) + .16 * noise(34, 26, 30) + .07 * noise(9, 9, 31)
d = field - .46; pud = d > 0; depth = ss(0, .55, d)
shadow(pud, 2, 2, 1.2, .55)
gy, gx = np.gradient(blur(np.sqrt(np.clip(d, 0, .30)) / .55, 1.3)); lit = -(gx + gy) * 6
pink = [(0, (112, 6, 56)), (.2, (172, 20, 80)), (.40, (228, 48, 100)), (.58, (252, 92, 118)), (.76, (255, 142, 136)), (.9, (255, 184, 158)), (1, (255, 222, 196))]     # the Kir Royale's own colours
flow = noise(46, 20, 33) + .5 * noise(15, 8, 34)
v = .50 + .16 * flow + .16 * bump(xx, 366, 46) - .30 * np.clip(lit, 0, 1) + .55 * np.clip(-lit, 0, 1) - .06 * depth + .04 * (v - .47) * 8 * (1 - depth)
over(ramp(v, pink, 13), pud * (.80 + .14 * depth))
e = pud & ~(blur(pud * 1., .8) > .86); over((140, 10, 62), e * (lit > .05) * .55); over((255, 176, 160), e * (lit < -.05) * .75)
inner = (d > .05) & (d < .115); over((255, 232, 222), inner * (lit > .10) * (noise(16, 16, 36) > -.12) * .92)       # the lamp, caught in its rounded edge
over((255, 214, 204), pud * ((((xx - 304) / 13) ** 2 + ((yy - 411 + (xx - 304) * .12) / 2.0) ** 2) < 1) * .55); over((255, 240, 232), pud * ((((xx - 300) / 7) ** 2 + ((yy - 410) / 1.1) ** 2) < 1) * .8)

# -------------------------------------------------------------- the book --
PW, PH = page.PW, page.PH; ca, sa = np.cos(BA), np.sin(BA)
def local(X, Y): return (X - BX) * ca - (Y - BY) * sa, (X - BX) * sa + (Y - BY) * ca
def world(lx, ly): return BX + lx * ca + ly * sa, BY - lx * sa + ly * ca
def hump(s): return 9.5 * (1 - np.exp(-s * 8)) * (1 - .82 * s ** 1.3) - 3.2                             # how the open pages arch, as a shift up the page
def on_page(X, Y):
    lx, ly = local(X, Y); s = np.abs(lx) / PW; u = PW * (s + .030 * (1 - np.exp(-s * 11))) / 1.03; return lx, s, u, ly + hump(np.clip(s, 0, 1)) + PH / 2
lx, s, u, v_ = on_page(xx, yy); al = np.abs(lx)
cover = (al < PW + 8) & (np.abs(local(xx, yy)[1]) < PH / 2 + 7.5)
shadow(cover, 9, 11, 9, .80); shadow(cover, 3, 4, 2, .55)
hide = [(0, (30, 6, 10)), (.35, (70, 14, 20)), (.7, (116, 28, 32)), (1, (168, 58, 50))]
over(ramp(.50 + .20 * noise(5, 5, 50) + .12 * grain(51) - .2 * (local(xx, yy)[1] > PH / 2 + 5) + .3 * (local(xx, yy)[1] < -PH / 2 - 6) + .25 * (lx < -PW - 6.5), hide, 8), cover)
over((206, 146, 66), cover * ((np.abs(al - PW - 5.6) < .55) | (np.abs(np.abs(local(xx, yy)[1]) - PH / 2 - 5.2) < .5)) * .55)
block = (al < PW + 3.6) & (v_ > -.5) & (v_ < PH + 4.5)                                                 # the pages underneath, edge on
over(ramp(.60 + .25 * (np.floor(np.maximum(al - PW, v_ - PH) * 1.0) % 2) - .05 * np.maximum(al - PW, v_ - PH) + .1 * grain(52), [(0, (112, 72, 44)), (.5, (186, 140, 92)), (1, (238, 206, 154))], 7), block)
leaf = (al < PW) & (v_ >= 0) & (v_ < PH); side = lx < 0
sh = np.where(side, .97 - .56 * np.exp(-s * 13) - .10 * np.exp(-s * 4) + .05 * bump(s, .42, .22), 1.0 - .58 * np.exp(-s * 26) + .07 * bump(s, .16, .10) - .05 * s) - .11 * ss(.955, 1, s)
sh += .035 * noise(7, 7, 53) + .035 * noise(60, 60, 54) + .03 * grain(55) - .03 * ss(PH - 12, PH, v_)
paper = [(0, (92, 52, 34)), (.3, (152, 104, 66)), (.55, (206, 164, 112)), (.75, (236, 204, 152)), (.9, (250, 226, 180)), (1, (255, 240, 206))]
over(ramp(sh * .97, paper, 20, 1), leaf); over((70, 34, 24), leaf * (al < .8) * .8)
# an old ring from another evening's glass
rx_, ry_ = world(-PW * .20, -PH * .31); q = np.hypot(xx - rx_, yy - ry_); rn = bump(q, 24, 1.1) + .5 * bump(q, 21.5, 1.6); mult((196, 134, 74), leaf * side * rn * (.55 + noise(14, 14, 56)) * .75); mult((226, 186, 130), leaf * side * (q < 23) * .07)
# the drink soaking into the paper from its lower edge
soak = blob([(336, 384, 40, 28, 1), (296, 394, 34, 22, 1), (366, 380, 26, 18, .7), (262, 402, 20, 12, .8)]) + .20 * noise(20, 20, 57) + .09 * noise(6, 6, 58)
sd = soak - .50; wet = leaf & (sd > 0)
edge_ = np.clip((local(xx, yy)[1] - PH / 2 + 34) / 34, 0, 1)
mult((250, 150, 150), wet * (.55 + .25 * noise(24, 24, 62))); mult((214, 56, 92), wet * (.10 + .62 * edge_ ** 1.6 + .20 * noise(12, 12, 63)))
mult((190, 48, 84), leaf * bump(sd, .010, .020) * .62); mult((214, 90, 110), leaf * bump(sd, .13, .022) * (noise(20, 20, 64) > -.05) * .26); mult((236, 170, 160), leaf * (sd > -.05) * (sd <= 0) * .4)
over((255, 232, 216), wet * (noise(11, 4, 59) > .27) * (edge_ > .45) * .40)
for x, y, r in ((236, 350, 3.4), (391, 338, 2.7), (250, 367, 1.7), (405, 350, 3.9), (221, 364, 1.6), (229, 341, 1.2), (398, 361, 1.3)):
    q = np.hypot((xx - x) / 1.08, yy - y) - r; mult((232, 96, 120), leaf * (q < 0) * .75); mult((180, 40, 76), leaf * (np.abs(q + .5) < .75) * .60); over((255, 236, 226), leaf * (np.hypot(xx - x + r * .35, yy - y + r * .35) < .75) * (r > 2.5) * .8)
# a ribbon from the spine
t = np.linspace(0, 1, 40); rib = [world(-3 + 9 * np.sin(q * 2.2), PH / 2 - 8 + 34 * q) for q in t]
m = lines([rib], 5); shadow(m, 2, 2, 1, .5); over(ramp(.52 + .5 * np.clip(noise(5, 4, 61), -.3, .4) + .2 * (xx * .3 + yy * .1 - 150) / 20, [(0, (84, 8, 26)), (.5, (150, 24, 46)), (1, (222, 92, 92))], 6), m)

# ------------------------------------------------------ the tipped-over flute --
GX, GY, GA, R = 377, 405, np.radians(5.5), 2 / 3                                                       # middle of its mouth; it lies pointing right
gc, gs = np.cos(GA), np.sin(GA)
T, N = ((xx - GX) * gc + (yy - GY) * gs) / R, (-(xx - GX) * gs + (yy - GY) * gc) / R                      # along the glass, and across it, in the bar's units
G = lambda t, n: (GX + (t * gc - n * gs) * R, GY + (t * gs + n * gc) * R)
prof = [(0, 32), (26, 35), (56, 37.5), (91, 38.5), (126, 37), (154, 32.5), (174, 26.5), (190, 19), (201, 12), (208, 7), (214, 7.5), (219, 5.4), (240, 4.2), (285, 3.8), (308, 4.6), (320, 7.5), (328, 13), (333, 22), (335, 30)]
hw = np.interp(T, *zip(*prof)); n_ = N / np.maximum(hw, 1); bowl = (T > 0) & (T < 206) & (np.abs(n_) < 1); mouth = (T / 7.5) ** 2 + (N / 32) ** 2 < 1; stem = (T >= 206) & (T < 335) & (np.abs(n_) < 1); foot = ((T - 337) / 6.5) ** 2 + (N / 47) ** 2 < 1
glass = bowl | mouth | stem | foot
shadow(glass, 5, 7, 3.5, .60)
over((255, 96, 110), move(blur(((T > 20) & (T < 170) & (np.abs(n_) < .5)) * 1., 3), 8, 24) * ~pud * .34); over((255, 190, 130), move(blur(((T > 60) & (T < 150) & (np.abs(n_) < .12)) * 1., 1.2), 8, 25) * ~pud * .55)   # light through the glass onto the table
over((255, 214, 186), (bowl | mouth) * (.10 + .22 * np.abs(n_) ** 5)); over((60, 20, 14), stem * .35)
pool = (T > -2) & (T < 188) & (np.abs(N - 2) < np.interp(T, [-4, 0, 30, 90, 140, 170, 188], [27, 27, 28, 28.5, 24, 14, 1])); pn = (N - 2) / 28                       # what is left of the drink, lying along the glass
pv = .84 - T / 188 * .62 + .13 * noise(16, 10, 70) + .06 * grain(71) - .16 * np.clip(pn, 0, 1) ** 2 + .13 * bump(pn, -.35, .25)
over(ramp(pv, pink, 15), pool * .90)
pe = pool & ~(np.roll(pool, 1, 0) & np.roll(pool, -1, 0) & np.roll(pool, 1, 1) & np.roll(pool, -1, 1)); over((255, 214, 190), pe * (N < 0) * .75); over((120, 8, 44), pe * (N > 0) * .5)
over(ramp(.35 + .75 * bump(n_, -.5, .25) + .5 * bump(n_, .55, .2) + .25 * noise(20, 6, 72), [(0, (84, 30, 22)), (.4, (170, 88, 60)), (.7, (244, 178, 128)), (1, (255, 246, 226))], 8), stem * .85)
over((226, 60, 90), (T > 200) * (T < 236) * stem * .35)
over(ramp(.40 + .5 * noise(6, 8, 73) - N / 130, [(0, (90, 34, 24)), (.5, (196, 112, 76)), (1, (255, 236, 206))], 6), foot * .70)
CREAM, WARM = np.array((255, 242, 218.)), np.array((255, 198, 138.))
def outline(m, k=1.):
    over((255, 118, 44), np.clip(blur(m, 2.2) * 1.0, 0, .34) * (1 - m) * k); t = np.clip(.62 - N / 90 + noise(12, 12, 74) * .9 + .35 * grain(75), 0, 1)[..., None]; t = np.round(t * 4) / 4; over(WARM * (1 - t) + CREAM * t, m * k)
ring = lambda t0, a, b, p0=0, p1=360: [G(t0 + a * np.cos(q), b * np.sin(q)) for q in np.radians(np.linspace(p0, p1, 60))]
outline(lines([[G(t, z * h) for t, h in prof] for z in (-1, 1)])); outline(lines([ring(337, 6.5, 47)]))
over((255, 246, 232), bowl * (n_ > -.80) * (n_ < -.60) * (T > 16) * (T < 160) * np.clip(.85 - .09 * np.floor(T / 20), .2, 1)); over((255, 255, 250), bowl * (n_ > -.76) * (n_ < -.68) * (T > 22) * (T < 92) * .6)
over((255, 240, 224), bowl * (n_ > -.50) * (n_ < -.44) * (T > 24) * (T < 120) * .30); over((255, 214, 190), bowl * (n_ > .78) * (n_ < .87) * (T > 14) * (T < 150) * .42)
gm = lines([ring(0, 7.5, 32)]); outline(gm); over((255, 200, 88), gm * .85); band = bowl & (T > 1) & (T - 7.5 * np.sqrt(np.clip(1 - (N / 32) ** 2, 0, 1)) < 4) & ~mouth
over(ramp(.6 - N / 60 + .5 * noise(6, 6, 76), [(0, (160, 84, 22)), (.5, (240, 172, 64)), (1, (255, 244, 190))], 5), band * .9)

# ------------------------------------------------------------ raspberries --
def raspberry(size, turn):
    """The bar's raspberry, from the berries in the mockup."""
    t = np.asarray(Image.open(os.path.join(ROOT, 'design', 'main-lemon.webp')).convert('RGB').crop((768, 648, 844, 724))).astype(float); y, x = np.mgrid[0:76, 0:76]
    al = np.clip((t[..., 0] - 78) / 30, 0, 1) * np.clip((t[..., 0] - t[..., 1] - 28) / 24, 0, 1) * (((x - 29.5) / 17) ** 2 + ((y - 44.5) / 18) ** 2 <= 1); al = np.maximum(al, ((x - 29.5) / 14) ** 2 + ((y - 45) / 15.5) ** 2 <= 1)
    im = Image.fromarray(np.dstack([t, al * 255]).astype(np.uint8), 'RGBA').crop((9, 24, 50, 65)).rotate(turn, Image.BICUBIC).resize((size, size), Image.LANCZOS).filter(ImageFilter.UnsharpMask(.8, 90, 0))
    a = np.asarray(im).astype(float).copy(); a[..., 3] = (a[..., 3] > 120); return a
def drop(a, x, y):
    n = a.shape[0]; m = np.zeros((H, W)); c = np.zeros((H, W, 3)); m[y:y + n, x:x + n] = a[..., 3]; c[y:y + n, x:x + n] = a[..., :3]
    shadow(m, 2, 3, 1.2, .7); over(c, m)
drop(raspberry(21, 24), 268, 404); drop(raspberry(18, -70), 173, 437 - 14)

# ------------------------------------------- the Old Fashioned, from above --
CX, CY = 57, 62; X, Y = xx - CX, yy - CY; q = np.hypot(X, Y); an = np.arctan2(Y, X); away = (X + Y) / 1.414                       # away: from the lamp
mat = q < 60; shadow(mat, 4, 5, 3, .7); over(ramp(.46 + .25 * noise(4, 4, 90) + .14 * grain(91) - away / 260, [(0, (34, 14, 12)), (.5, (84, 40, 30)), (1, (150, 84, 58))], 7), mat)
over((222, 160, 98), mat * (np.abs(q - 55.5) < .8) * ((an * 55.5) % 5 < 3) * .8); over((190, 116, 74), mat * (q > 59) * (away < 0) * .7)
shadow(q < 48, 6, 8, 3, .80); glowing = blur((np.hypot(X - 9, Y - 11) < 43) * (q > 48.5) * 1., 2.2); over((236, 126, 40), glowing * (q > 48) * mat * .55)      # whisky-coloured light on the coaster
fa = an / (2 * np.pi) * 30; fc = np.random.default_rng(93).random(30)[np.floor(fa).astype(int) % 30]; fp = fa % 1
over(ramp(.30 + .26 * fc * (fp < .5) - .10 * (fp > .5) - away / 260 + .25 * (np.abs(fp - .5) < .07) + .20 * bump(q, 43.5, 1.2), [(0, (46, 16, 8)), (.25, (98, 42, 18)), (.5, (166, 88, 42)), (.75, (232, 162, 96)), (1, (255, 236, 196))], 9), (q < 49) * 1.)
liq = q < 41.5; amber = [(0, (72, 18, 6)), (.18, (118, 36, 6)), (.36, (166, 60, 8)), (.52, (206, 88, 12)), (.67, (232, 120, 26)), (.82, (250, 166, 60)), (1, (255, 222, 146))]
over(ramp(.40 + away / 150 + .16 * noise(18, 18, 94) + .07 * grain(95) - .22 * bump(q, 41, 5) * (away < 6) + .20 * bump(q, 36, 2.4) * (away > 14), amber, 13), liq); over((60, 16, 6), (np.abs(q - 41.5) < .8) * .7)
ia = np.radians(24); ix, iy = (X + 4) * np.cos(ia) + (Y - 4) * np.sin(ia), -(X + 4) * np.sin(ia) + (Y - 4) * np.cos(ia); hs, rr = 20.5, 4
rbox = lambda h, r: np.where((np.abs(ix) < h - r) | (np.abs(iy) < h - r), np.maximum(np.abs(ix), np.abs(iy)) - h, np.hypot(np.abs(ix) - h + r, np.abs(iy) - h + r) - r)
ice, top_ = rbox(hs, rr), rbox(hs - 5, 2.5); on = ice < 0; near = (ix + iy) < 0                                                # one big clear block: bevelled edges, whisky showing through
mult((120, 46, 12), move(blur(on * 1., 1.4), 3, 4) * ~on * liq * .75)
over((255, 232, 196), on * (.27 + .30 * noise(11, 11, 96) + .16 * np.exp(-(ix ** 2 + iy ** 2) / 90))); bev = on & (top_ > 0); lo = np.abs(ix) > np.abs(iy)
over((255, 246, 224), bev * np.where(lo, np.where(ix < 0, .40, .10), np.where(iy < 0, .52, .06))); over((120, 48, 14), bev * np.where(lo, (ix > 0) * .22, (iy > 0) * .30))
over((255, 252, 238), (np.abs(top_) < .55) * np.where(near, .60, .30) * (noise(7, 7, 101) > -.22)); over((255, 250, 232), on * (ice > -1.1) * np.where(near, .95, .60)); over((255, 244, 214), on * (np.abs(np.abs(ix) - np.abs(iy)) < .6) * bev * .55)
over((255, 246, 222), (top_ < -1) * (np.abs(iy * .8 - ix * .35 + 9 * noise(16, 16, 97) - 4) < .5) * .50); over((255, 246, 222), (top_ < -1) * (np.abs(ix - 5 + 8 * noise(14, 14, 98)) < .45) * (iy > -2) * .40)
over((255, 255, 246), (np.abs(ix + 8.5) < 3.4) * (np.abs(iy + 8) < 4.2) * .92); over((214, 130, 60), (np.abs(ix + 8.5) < .5) * (np.abs(iy + 8) < 4.2) * .6)
# orange peel, twisted over the rim
tt = np.linspace(0, 1, 500); px_ = 20 + 33 * tt + 5 * np.sin(tt * 6.4); py_ = -39 + 34 * tt - 8 * np.sin(tt * 6.4 + .5); wv = 5.6 * np.sin(np.pi * np.clip(tt * .94 + .03, 0, 1)) ** .5; turn = np.cos(tt * 6.4 + .7)
pm = np.zeros((H, W), bool); pcol = np.zeros((H, W, 3)); tex = noise(2, 2, 99)
for k in range(500):
    m = np.hypot(X - px_[k], Y - py_[k]) < max(wv[k] * (.42 + .58 * abs(turn[k])), .8)
    c_ = ramp(np.full((H, W), .50 + .16 * turn[k]) + .36 * tex - ((X - px_[k]) + (Y - py_[k])) * .030, [(0, (166, 52, 2)), (.3, (216, 90, 4)), (.55, (246, 130, 16)), (.8, (255, 176, 56)), (1, (255, 226, 140))], 7)
    c_ = np.where((Y - py_[k] > wv[k] * .55 * (.42 + .58 * abs(turn[k])))[..., None], np.array((255, 226, 176.)), c_)                # the pale pith along one edge
    pcol[m] = c_[m]; pm |= m
for r0, b0 in ((49, 1.), (42, .40)):
    m = np.abs(q - r0) < .75; over((255, 118, 44), blur(m * 1., 2) * ~m * .22 * b0); over(np.where((away < 0)[..., None], CREAM, WARM), m * b0 * (.95 - .30 * (away > 20)))
over((255, 255, 248), (np.abs(q - 45.6) < 1.5) * (np.abs(an + 2.36) < .30) * .95); over((255, 255, 248), (np.abs(q - 45.6) < 1.) * (np.abs(an + 1.84) < .09) * .8); over((255, 226, 170), (np.abs(q - 45.6) < 1.) * (np.abs(an - .85) < .26) * .7)
shadow(pm, 2, 3, 1.2, .65); pe_ = pm & ~(move(pm, -1, -1) & move(pm, -1, 0) & move(pm, 0, -1)); over(pcol, pm); over((120, 40, 6), pe_ * .45)

# -------------------------------------------------------------- a pencil --
P0, P1 = np.array((52., 150.)), np.array((104., 268.)); D = (P1 - P0) / np.hypot(*(P1 - P0)); pt, pc = (xx - P0[0]) * D[0] + (yy - P0[1]) * D[1], -(xx - P0[0]) * D[1] + (yy - P0[1]) * D[0]; L = np.hypot(*(P1 - P0))
half = np.where(pt > L - 15, 4.2 * (L - pt) / 15, 4.2); pen = (pt > 0) & (pt < L) & (np.abs(pc) < half); shadow(pen, 3, 4, 1.4, .75)
face = np.where(pc > 1.6, .82, np.where(pc > -1.5, .55, .26)) + .05 * grain(100)                                    # three of its six sides
over(ramp(face, [(0, (18, 40, 34)), (.3, (34, 74, 58)), (.6, (62, 116, 86)), (.85, (120, 170, 124)), (1, (190, 220, 170))], 6), pen)
over(ramp(face, [(0, (120, 66, 30)), (.5, (214, 154, 92)), (1, (252, 220, 160))], 5), pen & (pt > L - 15 + 1.5 * np.cos(pc * 1.5))); over((48, 34, 36), pen & (pt > L - 5))
over(ramp(face, [(0, (110, 66, 26)), (.5, (206, 150, 66)), (1, (255, 230, 150))], 5), pen & (pt < 14)); over((92, 52, 20), (pen & (np.abs(pt % 4 - 2) < .6) & (pt > 6) & (pt < 14)) * .7); over(ramp(face, [(0, (150, 66, 62)), (.5, (218, 124, 110)), (1, (252, 190, 170))], 5), pen & (pt < 6))
over((230, 190, 110), pen & (np.abs(pt - 24) < .8))

# ------------------------------------------------------------------ light --
lamp = np.hypot((xx - 215) / 1.25, (yy - 130) / 1.12); L_ = .50 + .62 * np.exp(-(lamp / 340) ** 2); L_ *= 1 - .22 * ss(520, 800, xx)
tint = np.dstack([L_ ** e for e in (.80, 1.02, 1.30)])
scene = scene * tint + (np.exp(-(np.hypot(xx + 20, yy + 30) / 260) ** 2) * .16)[..., None] * (255, 150, 70)
grid = np.clip(np.floor(scene / 6 + BAYER[..., None]) * 6, 0, 255)
big = np.kron(grid, np.ones((K, K, 1)))

# ------------------------------------------------------- print on the pages --
Yf, Xf = np.mgrid[0:H * K, 0:W * K].astype(np.float32); Xf, Yf = (Xf + .5) / K, (Yf + .5) / K
lx, s, u, v_ = on_page(Xf, Yf); up = lambda m: np.asarray(Image.fromarray(m.astype(np.float32)).resize((W * K, H * K), Image.BILINEAR))
hidden = up((glass | (lines([rib], 5) > 0)) * 1.) > .5; light = np.kron(tint, np.ones((K, K, 1)))
for sd_, pg in ((-1, page.left()), (1, page.right())):
    on = (lx * sd_ > 1) & (np.abs(lx) < PW) & (v_ > 0) & (v_ < PH - 1) & ~hidden; px = np.where(sd_ < 0, PW - u, u) * page.Q - .5; py = v_ * page.Q - .5
    for tex, ink, k in zip(pg.out(), ((58, 26, 18), (38, 56, 104)), (.93, .90)):
        tex = np.asarray(Image.fromarray((tex * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7))).astype(np.float32) / 255
        i, j = np.clip(px, 0, tex.shape[1] - 2), np.clip(py, 0, tex.shape[0] - 2); i0, j0 = i.astype(int), j.astype(int); fx, fy = i - i0, j - j0
        a = (tex[j0, i0] * (1 - fx) + tex[j0, i0 + 1] * fx) * (1 - fy) + (tex[j0 + 1, i0] * (1 - fx) + tex[j0 + 1, i0 + 1] * fx) * fy
        a = (a * on * k)[..., None]; big = big * (1 - a) + np.array(ink) * (.55 + .45 * light) * a
Image.fromarray(np.clip(big, 0, 255).astype(np.uint8)).save(IMG('login-bg.webp'), quality=90, method=6)

# where the live bubbles may appear: in the puddle and in what is left in the glass
free = ~glass & ~leaf & ~cover; spots = [[int(x), int(y)] for y, x in zip(*np.nonzero(pud & free & (d > .10) & (yy < H - 2)))]; ing = [[int(x), int(y)] for y, x in zip(*np.nonzero(pool & (T > 6) & (T < 170) & (np.abs(pn) < .8)))]
pick = np.random.default_rng(1); take = lambda q, n: [q[i] for i in sorted(pick.choice(len(q), min(n, len(q)), replace=False))]
json.dump({'grid': [W, H], 'puddle': take(spots, 420), 'glass': take(ing, 300), 'along': [round(gc, 3), round(gs, 3)]}, open(IMG('login-spill.json'), 'w'), separators=(',', ':'))

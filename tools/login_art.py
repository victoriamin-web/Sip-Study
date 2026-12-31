"""The Kir Royale and Old Fashioned for the log-in page, in pixel art.

The same drinks as on the bar (tools/new-drinks.py), on a finer grid: one pixel
here is 1.5 of the bar's units, where the bar's own blocks are 2, so there is room
for more detail. Used by login-scene.py, which enlarges every pixel three times.
Light comes from the upper left, from outside the picture."""
import importlib.util, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

_dir = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('new_drinks', os.path.join(_dir, 'new-drinks.py'))
bar = importlib.util.module_from_spec(_s); _s.loader.exec_module(bar)   # for the block of ice
R = 2 / 3                                                               # pixels per unit
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
CREAM, WARM, ORANGE, WHITE = (255, 240, 214), (255, 200, 140), (255, 112, 38), (255, 252, 240)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 + 1 / 32


class Px:
    """A pixel layer; units run x0.. and y0.., with x = 0 in the middle of a pixel."""
    def __init__(s, half, y0, y1):
        s.c = int(np.ceil(half * R)); s.w = s.c * 2 + 1; s.h = round((y1 - y0) * R); s.y0 = y0
        y, x = np.mgrid[0:s.h, 0:s.w]
        s.X, s.Y = (x - s.c) / R, (y + .5) / R + y0
        s.bay = np.tile(BAYER, (s.h // 4 + 1, s.w // 4 + 1))[:s.h, :s.w]
        s.rgb, s.a = np.zeros((s.h, s.w, 3)), np.zeros((s.h, s.w))
    def new(s):
        o = object.__new__(Px); o.__dict__.update(s.__dict__); o.rgb, o.a = np.zeros_like(s.rgb), np.zeros_like(s.a); return o
    def over(s, col, al):
        al = np.clip(np.broadcast_to(al, (s.h, s.w)), 0, 1).astype(float); out = al + s.a * (1 - al)
        s.rgb = (np.broadcast_to(np.asarray(col, float), (s.h, s.w, 3)) * al[..., None] + s.rgb * (s.a * (1 - al))[..., None]) / np.maximum(out, 1e-6)[..., None]
        s.a = out
    def add(s, o): s.over(o.rgb, o.a)
    def soft(s, u, seed):
        n = np.random.default_rng(seed).random((int(s.h / R / u) + 3, int(s.w / R / u) + 3))
        return np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((s.w, s.h), Image.BICUBIC)).astype(float) / 255 - .5
    def grain(s, seed): return np.random.default_rng(seed).random((s.h, s.w)) - .5
    def ramp(s, v, stops, steps=11, dither=.8):
        """A short palette with ordered dithering between its tones."""
        v = np.clip(np.round((np.clip(v, 0, 1) * steps + (s.bay - .5) * dither)) / steps, 0, 1); ks = [k for k, _ in stops]
        return np.dstack([np.interp(v, ks, [c[i] for _, c in stops]) for i in range(3)])
    def blur(s, m, r): return np.asarray(Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
    def lines(s, polys):
        """One pixel wide, stepped, like the outlines on the bar."""
        im = Image.new('L', (s.w, s.h)); d = ImageDraw.Draw(im)
        for p in polys: d.line([(int(round(x * R)) + s.c, int(np.floor((y - s.y0) * R))) for x, y in p], fill=255)
        return np.asarray(im) / 255.
    def outline(s, m, bright=1., glow=1., left=.0):
        """Cream line with a warm glow, brighter on the side the light comes from."""
        s.over(ORANGE, np.clip(s.blur(m, 2.4) * 1.25 + s.blur(m, .9) * .4, 0, .5) * glow * (1 - m))
        t = np.clip(.60 - left * s.X / 160 + s.soft(18, 4) * .9 + s.grain(3) * .35, 0, 1)[..., None]; t = np.round(t * 4) / 4
        s.over(np.array(WARM) * (1 - t) + np.array(CREAM) * t, m * bright)
    def dots(s, pts, col, al):
        for x, y in pts:
            i, j = int(round(x * R)) + s.c, int(np.floor((y - s.y0) * R))
            if 0 <= i < s.w and 0 <= j < s.h: k = np.zeros((s.h, s.w)); k[j, i] = al; s.over(col, k)
    def glint(s, x, y, n=2):
        """A little pixel star."""
        s.dots([(x, y)], WHITE, 1)
        for q in range(1, n + 1): s.dots([(x + q / R, y), (x - q / R, y), (x, y + q / R), (x, y - q / R)], WHITE, .85 - .32 * (q - 1))
    def paste(s, a, i, j):
        k = np.zeros((s.h, s.w, 4)); a = np.asarray(a).astype(float); h, w = a.shape[:2]; k[j:j + h, i:i + w] = a; s.over(k[..., :3], k[..., 3] / 255)
    def image(s): return Image.fromarray(np.dstack([np.clip(s.rgb, 0, 255), np.clip(s.a, 0, 1) * 255]).astype(np.uint8), 'RGBA')

def ell(rx, ry, cy, a=0, b=360, n=120, cx=0):
    t = np.radians(np.linspace(a, b, n)); return [(cx + rx * np.cos(k), cy + ry * np.sin(k)) for k in t]
def interp(p):
    ys, hs = zip(*p); return lambda y: np.interp(y, ys, hs)
def inside(c, hw, y0, y1, ry):
    h = np.maximum(hw(c.Y), 1e-3); u = c.X / h
    return ((np.abs(u) <= 1) & (c.Y >= y0) & (c.Y <= y1 + ry * np.sqrt(np.clip(1 - u ** 2, 0, 1)))) * 1., np.clip(u, -1, 1)
def oval(c, rx, ry, cy, cx=0): return (((c.X - cx) / rx) ** 2 + ((c.Y - cy) / ry) ** 2 <= 1) * 1.


# ------------------------------------------------------------- Old Fashioned --
def old_fashioned():
    c = Px(112, 262, 512); X, Y = c.X, c.Y
    hw = interp([(320, 80), (500, 71)]); inner = lambda y: hw(y) - 4.6
    rim, ry, full, floor, foot = 322, 17, 350, 458, 488
    body, u = inside(c, hw, rim, foot, 11); mouth = oval(c, 80, ry, rim); au = np.abs(u)
    c.over((255, 206, 160), np.maximum(body, mouth) * (.05 + .20 * au ** 5 + .05 * (u < 0)))
    c.over((255, 190, 120), mouth * ss(rim - 2, rim - 16, Y) * .10)
    # the heavy base: light folded up inside thick glass
    base, _ = inside(c, hw, floor, foot, 11)
    v = .24 + .22 * np.sin(u * 10 + Y * .13) + .15 * np.sin(u * 21 - Y * .24) + .50 * bump(u, -.60, .10) + .34 * bump(u, .44, .10) + .22 * bump(u, .05, .06) + c.soft(8, 21) * .5 + .30 * ss(480, 498, Y) - .12 * u
    c.over(c.ramp(v, [(0, (44, 13, 6)), (.25, (98, 32, 12)), (.48, (176, 78, 28)), (.68, (240, 150, 76)), (.86, (255, 214, 148)), (1, (255, 248, 226))], 8), base * .95)
    # the whisky
    liq, ul = inside(c, inner, full, floor, 11); top = (Y - full) / (floor - full); a = np.abs(ul)
    amber = [(0, (72, 18, 6)), (.16, (112, 32, 6)), (.32, (158, 54, 6)), (.48, (204, 84, 10)), (.63, (236, 122, 24)), (.78, (252, 166, 56)), (.9, (255, 206, 104)), (1, (255, 236, 168))]
    v = .50 - .30 * a ** 3 - .10 * ul - .16 * top + c.soft(30, 7) * .22 + c.soft(9, 8) * .12 + c.grain(9) * .06
    v += .26 * np.exp(-((ul + .30 - top * .5) ** 2 / .05 + (top - .45) ** 2 / .22))                       # the light crossing it, down to the right
    v += .30 * bump(ul, .66, .06) * (top > .06) + .20 * bump(ul, -.90, .05) + .30 * ss(.84, 1.04, top) * (ul > -.2)
    swirl = np.sin(X * .075 + Y * .11 + c.soft(34, 12) * 9); v += .07 * (swirl > .72) - .06 * (swirl < -.80)
    c.over(c.ramp(v, amber, 13), liq * .98); c.over((62, 14, 4), liq * (a > .955) * .55)
    # its surface, with a bright meniscus
    sf = oval(c, inner(full), 13, full + 1)
    c.over(c.ramp(.66 - .12 * ul - .10 * (Y - full) / 13 + c.soft(15, 5) * .32 + c.grain(6) * .05, amber, 13), sf * .98)
    c.over((255, 232, 164), c.lines([ell(inner(full) - 1, 12.4, full + 1, 8, 172)]) * .62); c.over((130, 42, 4), c.lines([ell(inner(full) - 1, 12, full + 3.4, 12, 168)]) * .40)
    c.over((255, 240, 190), c.lines([ell(58, 9, full + .6, 196, 250), ell(66, 11, full + 1, 292, 330)]) * .55)
    # one clear block of ice, floating
    size = round(80 * R); dry, wet = (bar.cube(size * 2, .06, w, .8)[1::2, 1::2] for w in (False, True))
    n = dry.shape[0]; ys = np.nonzero(dry[..., 3].max(axis=1))[0]; j0 = round((316 - c.y0) * R) - ys[0]; i0 = c.c - n // 2 + 1
    wl = (360 - c.y0) * R - j0; J, I = np.mgrid[0:n, 0:n]; line = wl - .30 * np.abs(I - n / 2 + .1 * size)
    for im, on in ((wet, J >= line), (dry, J < line)):
        t = im.copy().astype(float); t[..., 3] *= on * (.80 if im is dry else .82)
        if im is dry: t[..., :3] = t[..., :3] * (1, .92, .80)
        c.paste(t, i0, j0)
    wx = lambda x: 360 - .30 * abs(x + 8)
    c.over((255, 246, 222), c.lines([[(-49, wx(-49)), (-8, wx(-8)), (50, wx(50))]]) * .72); c.over((150, 54, 8), c.lines([[(-49, wx(-49) + 2), (-8, wx(-8) + 2), (50, wx(50) + 2)]]) * .35)
    g = np.random.default_rng(31)
    c.dots([(g.uniform(-66, 66), g.uniform(372, 450)) for _ in range(26)], (255, 226, 160), .55)
    # cut crystal: every diamond has a lit and a shaded side
    y0c, y1c, st = 412, 470, 22.5; th = np.degrees(np.arcsin(u)); t = (Y - 12 * np.cos(np.radians(th)) - y0c) / (y1c - y0c); on = body * (t > 0) * (t < 1) * (au < .985)
    A, B = th / st + t * 2, th / st - t * 2; fa, fb = A % 1, B % 1; sp = np.random.default_rng(8).random((60, 60))[(np.floor(A).astype(int) + 30) % 60, (np.floor(B).astype(int) + 30) % 60]
    up = fa + (1 - fb)                                                                                     # 0 at the top of a diamond, 2 at its foot
    c.over((255, 206, 128), on * (fa < .5) * (fb < .5) * (.16 + .30 * (sp > .62))); c.over((56, 12, 2), on * (fa > .5) * (fb > .5) * .34)
    c.over((255, 236, 184), on * (up < .55) * (sp > .35) * .34); c.over((84, 22, 4), on * (up > 1.5) * .24)
    cuts = []
    for s0 in np.arange(-180, 181, st):
        for d in (1, -1):
            q = np.linspace(0, 1, 30); an = np.radians(s0 + d * q * 45); yy = y0c + q * (y1c - y0c); ok = np.cos(an) > .15
            p = [(hw(y) * np.sin(k), y + 12 * np.cos(k)) for y, k, o in zip(yy, an, ok) if o]
            if len(p) > 2: cuts.append(p)
    m = c.lines(cuts); c.over((64, 16, 2), np.roll(m, 1, 0) * (1 - m) * .42)
    c.over((255, 222, 160), m * (.52 + .34 * (c.soft(16, 31) - .12 * u > 0)))
    c.over((255, 230, 180), c.lines([ell(hw(y0c), 12, y0c, 4, 176)]) * .72); c.over((90, 26, 4), c.lines([ell(hw(y0c), 12, y0c - 2, 4, 176)]) * .35); c.over((255, 230, 180), c.lines([ell(hw(y0c - 6), 12, y0c - 6, 4, 176)]) * .55)
    c.outline(c.lines([ell(inner(floor), 11, floor, 0, 180)]), .85, 0)
    # light down the walls
    stp = lambda a0, a1, y0, y1: (u > a0) * (u < a1) * (Y > y0) * (Y < y1)
    c.over(CREAM, stp(-.88, -.72, 338, 406) * (.66 - .10 * np.floor((Y - 338) / 17))); c.over(WHITE, stp(-.86, -.81, 341, 380) * .55)
    c.over(CREAM, stp(-.67, -.635, 340, 396) * .38); c.over(CREAM, stp(.80, .86, 340, 402) * .30); c.over((255, 176, 90), stp(.885, .95, 352, 440) * .30)
    c.over((255, 196, 120), body * bump(Y, 345, 2) * (np.sin(u * 17) > .55) * .25)
    c.outline(c.lines([ell(80, ry, rim), [(-80, rim), (-71, foot)], [(80, rim), (71, foot)], ell(71, 11, foot, 0, 180)]), left=.45)
    c.over(WHITE, c.lines([ell(80, ry, rim, 186, 232), ell(80, ry, rim, 100, 140), [(-79, 336), (-76, 396)]]) * .85)
    peel(c); c.glint(-54, 335, 2); c.glint(-37, 482, 1); c.glint(33, 430, 1)
    return c

def peel(c):
    """A curl of orange over the rim: dimpled zest outside, pale pith inside."""
    X, Y = c.X, c.Y; n = 700; t = np.linspace(0, 1, n)
    ax, ay = 70 - 14 * t, 286 + 86 * t; ph = t * np.pi * 3.1 - .5; Rr = 16 * (1 - .33 * t); wd = 11.4 * np.sin(np.pi * np.clip(t * .92 + .06, 0, 1)) ** .5
    col, dep, on = np.zeros((c.h, c.w, 3)), np.full((c.h, c.w), -9e9), np.zeros((c.h, c.w), bool)
    zest = [(0, (140, 40, 4)), (.25, (206, 78, 4)), (.48, (244, 122, 14)), (.68, (255, 160, 36)), (.85, (255, 200, 84)), (1, (255, 236, 160))]; pith = [(0, (168, 88, 44)), (.45, (232, 176, 112)), (.75, (252, 220, 166)), (1, (255, 244, 214))]
    pores = c.grain(42)
    for i in range(n):
        x_, z_ = ax[i] + Rr[i] * np.cos(ph[i]), Rr[i] * np.sin(ph[i]); y_ = ay[i] + z_ * .28; w = wd[i] * .8; dy = Y - y_
        m = (np.abs(X - x_) < .95) & (np.abs(dy) < w) & (z_ > dep)
        if not m.any(): continue
        lit = .60 + .30 * np.cos(ph[i] - 2.2) - .24 * dy / max(w, 1); q = c.ramp(lit + pores * (.30 if z_ > 0 else .12), zest if z_ > 0 else pith, 7, .4)
        if z_ > 0: q = np.where((dy > w - 1.6)[..., None], np.array((255, 220, 150.)), q)
        col[m] = q[m]; dep[m] = z_; on |= m
    P = on * 1.; c.over(ORANGE, c.blur(P, 1.8) * .42 * ~on); c.over(col, P)
    c.over((128, 38, 6), on * ~(np.roll(on, -1, 0) & np.roll(on, -1, 1)) * .45)


# --------------------------------------------------------------- Kir Royale --
def raspberry():
    """The bar's raspberry, from the berries in the mockup, a little larger."""
    root = os.path.dirname(_dir); t = np.asarray(Image.open(os.path.join(root, 'design', 'main-lemon.webp')).convert('RGB').crop((768, 648, 844, 724))).astype(float); y, x = np.mgrid[0:76, 0:76]
    al = np.clip((t[..., 0] - 78) / 30, 0, 1) * np.clip((t[..., 0] - t[..., 1] - 28) / 24, 0, 1) * (((x - 29.5) / 18.5) ** 2 + ((y - 44.5) / 19.5) ** 2 <= 1)
    al = np.maximum(al, ((x - 29.5) / 14) ** 2 + ((y - 45) / 15.5) ** 2 <= 1)
    im = Image.fromarray(np.dstack([t, al * 255]).astype(np.uint8), 'RGBA').crop((10, 24, 50, 65)).resize((23, 24), Image.LANCZOS).filter(ImageFilter.UnsharpMask(.8, 90, 0))
    a = np.asarray(im).copy(); y, x = np.mgrid[0:24, 0:23]; edge = ((x - 11) / 9.2) ** 2 + ((y - 12) / 10) ** 2 > 1
    a[..., 3] = ((a[..., 3] > 120) & ~(edge & (a[..., 0] < 105))) * 255; return Image.fromarray(a, 'RGBA')

KIR = dict(rim=164, ry=7.5, full=190, tip=369)
_kp = [(164, 32), (190, 35), (220, 37.5), (255, 38.5), (290, 37), (318, 32.5), (338, 26.5), (354, 19), (366, 12), (374, 6)]
kir_hw = interp(_kp); kir_inner = lambda y: np.maximum(kir_hw(y) - 3.4, 1)

def kir():
    """Returns the glass and drink, and what stays in front of the moving fizz."""
    c = Px(64, 140, 520); X, Y = c.X, c.Y; rim, ry, full, tip = (KIR[k] for k in ('rim', 'ry', 'full', 'tip'))
    # stem and foot: the bar's own, reduced to this grid
    src = np.asarray(Image.open(bar.IMG('glass-kir.png')).convert('RGBA')).astype(np.float32); src[..., :3] *= src[..., 3:] / 255
    iy = lambda y: round((y - c.y0) * R); x0 = 855 - (c.c + .5) / R - bar.X0; box = (x0, c.y0 - bar.Y0, x0 + c.w / R, c.y0 - bar.Y0 + c.h / R)
    st = np.dstack([np.asarray(Image.fromarray(src[..., k]).resize((c.w, c.h), Image.BOX, box=box)) for k in range(4)])
    al = st[..., 3] / 255; rgb = st[..., :3] / np.maximum(al, 1e-3)[..., None]
    lum = rgb.mean(axis=-1, keepdims=True); fine = np.dstack([rgb[..., k] - c.blur(rgb[..., k] / 255, .9) * 255 for k in range(3)])
    rgb = np.clip(rgb * 1.06 + fine * .9 + (lum - 120) * .12, 0, 255); rgb = np.round((rgb + (c.bay[..., None] - .5) * 10) / 14) * 14
    c.over(rgb, al * (Y > 366))
    c.over((240, 56, 92), (al > .5) * (Y > 366) * (np.abs(X) < 9) * ss(424, 372, Y) * .42)                             # berry red running into the stem
    bowl, u = inside(c, kir_hw, rim, 374, 0); mouth = oval(c, 32, ry, rim)
    c.over((255, 206, 170), np.maximum(bowl, mouth) * (.06 + .22 * np.abs(u) ** 5 + .04 * (u < 0)))
    liq, ul = inside(c, kir_inner, full + 1, tip, 0); d = np.clip((Y - full) / (tip - full), 0, 1); a = np.abs(ul)
    stops = [(0, (255, 206, 150)), (.10, (255, 178, 132)), (.24, (255, 140, 114)), (.38, (250, 98, 100)), (.52, (236, 58, 90)), (.66, (204, 30, 80)), (.80, (152, 12, 64)), (.92, (108, 6, 50)), (1, (70, 4, 38))]
    plume = np.sin(X * .13 + c.soft(30, 70) * 10 + Y * .05)                                                # cassis curling through the champagne
    v = .05 + d * .84 + c.soft(24, 71) * .16 + c.soft(8, 72) * .09 + c.grain(73) * .035 + .035 * (plume > .6) * bump(d, .45, .28) - .035 * (plume < -.7) * bump(d, .55, .28)
    v += .14 * a ** 4 - .10 * np.exp(-((ul + .20 - d * .4) ** 2 / .06)) * (1 - .5 * d) + .05 * ul
    c.over(c.ramp(v, stops, 17), liq * .98)
    c.over((255, 226, 176), liq * np.exp(-((ul + .12) ** 2 / .06 + (d - .13) ** 2 / .012)) * .42)
    c.over((255, 128, 132), liq * np.exp(-((ul - .22) ** 2 / .05 + (d - .70) ** 2 / .012)) * .42)          # light gathered low, away from the lamp
    c.over((255, 190, 164), liq * (ul > .70) * (ul < .79) * (.44 - .26 * d)); c.over((255, 160, 150), liq * (a > .93) * (ul < 0) * .30); c.over((76, 2, 34), liq * (ul > .93) * .45)
    c.outline(c.lines([[(s * h, y) for y, h in _kp] for s in (-1, 1)]), left=.5)
    m = c.lines([ell(32, ry, rim, 180, 360)]); c.outline(m, 1, .6); c.over((255, 192, 80), m * .85)
    # in front of the fizz
    F = c.new(); stp = lambda a0, a1, y0, y1: (u > a0) * (u < a1) * (Y > y0) * (Y < y1)
    F.over(CREAM, stp(-.78, -.54, rim + 12, 338) * np.clip(.62 - .10 * np.floor((Y - 176) / 32), .10, 1)); F.over(WHITE, stp(-.745, -.66, 184, 262) * .45)
    F.over(CREAM, stp(-.47, -.42, 182, 286) * .26); F.over(CREAM, stp(.81, .88, rim + 14, 306) * .28)
    r = np.random.default_rng(80)                                                                          # a chilled glass: a few drops on the outside
    for _ in range(17):
        y = r.uniform(214, 345); x = r.choice([-1, 1], p=[.35, .65]) * r.uniform(.28, .90) * kir_hw(y)
        F.dots([(x, y)], WHITE, .85); F.dots([(x + 1.5, y), (x, y + 1.5)], (255, 190, 180), .45); F.dots([(x + 1.5, y + 1.5)], (92, 4, 40), .45)
    band = inside(c, kir_hw, rim + 1, rim + 4.5, ry)[0] * (1 - inside(c, kir_hw, rim, rim - 1, ry)[0])
    F.over(c.ramp(.46 - .22 * u + F.soft(6, 78) * .7, [(0, (150, 74, 18)), (.35, (222, 144, 44)), (.65, (252, 200, 94)), (1, (255, 246, 196))], 5), band * .92)
    m = c.lines([ell(32, ry, rim, 0, 180)]); F.outline(m, 1, .8); F.over((255, 206, 104), m * .80); F.over(WHITE, c.lines([ell(32, ry, rim, 108, 142)]) * .9)
    F.over(WHITE, c.lines([[(-kir_hw(y), y) for y in range(186, 286, 4)]]) * .7)
    return c, F

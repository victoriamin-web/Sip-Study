"""The Kir Royale, Old Fashioned and candle for the log-in page: the same designs
as on the bar, painted larger and in finer detail. Used by login-scene.py.

Shapes are in the bar's own units; each painter takes the scale (pixels per unit)
and returns an RGBA image, the x of its middle and the y of its foot, in pixels."""
import importlib.util, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

_s = importlib.util.spec_from_file_location('new_drinks', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'new-drinks.py'))
bar = importlib.util.module_from_spec(_s); _s.loader.exec_module(bar)   # for the block of ice
ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
CREAM, WARM, ORANGE, WHITE = (255, 242, 220), (255, 214, 164), (255, 116, 40), (255, 253, 246)


class Canvas:
    """A layer over x0..x1, y0..y1 (units) at r pixels per unit."""
    def __init__(s, x0, y0, x1, y1, r):
        s.x0, s.y0, s.r = x0, y0, r
        s.w, s.h = round((x1 - x0) * r), round((y1 - y0) * r)
        y, x = np.mgrid[0:s.h, 0:s.w]
        s.X, s.Y = (x + .5) / r + x0, (y + .5) / r + y0
        s.rgb, s.a = np.zeros((s.h, s.w, 3)), np.zeros((s.h, s.w))
    def over(s, col, al):
        al = np.clip(np.broadcast_to(al, (s.h, s.w)), 0, 1).astype(float); out = al + s.a * (1 - al)
        s.rgb = (np.broadcast_to(np.asarray(col, float), (s.h, s.w, 3)) * al[..., None] + s.rgb * (s.a * (1 - al))[..., None]) / np.maximum(out, 1e-6)[..., None]
        s.a = out
    def soft(s, u, seed, uy=None):
        n = np.random.default_rng(seed).random((max(int(s.h / s.r / (uy or u)), 2) + 2, max(int(s.w / s.r / u), 2) + 2))
        return np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((s.w, s.h), Image.BICUBIC)).astype(float) / 255 - .5
    def blur(s, m, u):
        return np.asarray(Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(u * s.r))).astype(float) / 255
    def lines(s, polys, width):
        k = 3; im = Image.new('L', (s.w * k, s.h * k)); d = ImageDraw.Draw(im)
        for p in polys: d.line([((x - s.x0) * s.r * k, (y - s.y0) * s.r * k) for x, y in p], fill=255, width=max(round(width * s.r * k), 1), joint='curve')
        return np.asarray(im.resize((s.w, s.h), Image.BOX)).astype(float) / 255
    def outline(s, m, bright=1., glow=1.):
        s.over(ORANGE, np.clip(s.blur(m, 3.2) * 1.0 + s.blur(m, 1.2) * .4, 0, .5) * glow * (1 - m))
        t = np.clip(.66 + s.soft(30, 4) * 1.1, 0, 1)[..., None]
        s.over(np.array(WARM) * (1 - t) + np.array(CREAM) * t, m * bright)
    def star(s, x, y, size, k=1.):
        """A small glint of light."""
        dx, dy = s.X - x, s.Y - y
        v = np.exp(-(np.abs(dx) / size) ** .9 * 3 - (dy / .55) ** 2) + np.exp(-(np.abs(dy) / size) ** .9 * 3 - (dx / .55) ** 2) + np.exp(-(dx ** 2 + dy ** 2) / 1.6)
        s.over(WHITE, np.clip(v, 0, 1) * k)
    def paste(s, im, x, y):
        a = np.zeros((s.h, s.w, 4)); im = np.asarray(im).astype(float); x, y = round((x - s.x0) * s.r), round((y - s.y0) * s.r)
        ax, ay, bx, by = max(x, 0), max(y, 0), min(x + im.shape[1], s.w), min(y + im.shape[0], s.h)
        a[ay:by, ax:bx] = im[ay - y:by - y, ax - x:bx - x]; s.over(a[..., :3], a[..., 3] / 255)
    def image(s): return Image.fromarray(np.dstack([np.clip(s.rgb, 0, 255), s.a * 255]).astype(np.uint8), 'RGBA')

def ramp(v, stops):
    v = np.clip(v, 0, 1); ks = [k for k, _ in stops]
    return np.dstack([np.interp(v, ks, [c[i] for _, c in stops]) for i in range(3)])
def ell(cx, cy, rx, ry, a=0, b=360, n=160):
    t = np.radians(np.linspace(a, b, n)); return [(cx + rx * np.cos(k), cy + ry * np.sin(k)) for k in t]
def interp(p):
    ys, hs = zip(*p); return lambda y: np.interp(y, ys, hs)
def curve(p, n=160):
    """A smooth line through profile points."""
    ys, hs = np.array(p, float).T; y = np.linspace(ys[0], ys[-1], n); h = np.interp(y, ys, hs)
    k = np.hanning(15); k /= k.sum(); q = np.convolve(np.pad(h, 7, mode='reflect', reflect_type='odd'), k, 'valid'); return y, q
def fill(c, hw, y0, y1, ry):
    """Antialiased inside of a glass from y0 to y1, its floor curved by ry; and u, -1..1 across."""
    h = np.maximum(hw(c.Y), 1e-3); u = c.X / h; f = .7 / c.r
    lo = y1 + ry * np.sqrt(np.clip(1 - u ** 2, 0, 1))
    return ss(-f, f, h - np.abs(c.X)) * ss(-f, f, c.Y - y0) * ss(-f, f, lo - c.Y), u
def oval(c, cx, cy, rx, ry):
    d = np.hypot((c.X - cx) / rx, (c.Y - cy) / ry); return ss(1 + 1.2 / c.r / ry, 1 - 1.2 / c.r / ry, d)

def crystal(c, u, y0, y1, bow, step, rows, on, light, dark, k=1.):
    """Diamond cuts running round a glass: every facet bevelled, with bright edges."""
    th = np.arcsin(np.clip(u, -1, 1)); t = (c.Y - bow * np.cos(th) - y0) / (y1 - y0)
    on = on * ss(0, .02, t) * ss(1, .98, t) * ss(1.0, .93, np.abs(u))
    A, B = th / step + t * rows, th / step - t * rows; fa, fb = A % 1, B % 1
    w = .035 + .03 * np.abs(u)
    edge = np.maximum(ss(w * 1.9, w * .5, np.minimum(fa, 1 - fa)), ss(w * 1.9, w * .5, np.minimum(fb, 1 - fb)))
    face = (fa - .5) * .9 - (fb - .5) * .5
    r = np.random.default_rng(8).random((80, 80)); sp = r[(np.floor(A).astype(int) + 40) % 80, (np.floor(B).astype(int) + 40) % 80]
    c.over(light, on * np.clip(face, 0, 1) * (.42 + .5 * (sp > .72)) * k)
    c.over(dark, on * np.clip(-face, 0, 1) * .62 * k)
    c.over(dark, on * np.roll(edge, round(1.2 * c.r), axis=0) * .30 * k)
    c.over(light, on * edge * (.44 + .34 * (sp > .5)) * k)
    # sparks where the cuts cross
    x = np.hypot(np.minimum(fa, 1 - fa), np.minimum(fb, 1 - fb)); c.over(WHITE, on * ss(.10, .02, x) * (sp > .55) * .85 * k)


# ------------------------------------------------------------- Old Fashioned --
def old_fashioned(r):
    c = Canvas(-100, 268, 112, 512, r); X, Y = c.X, c.Y
    hw = interp([(320, 80), (500, 71)]); inner = lambda y: hw(y) - 4.6
    rim, ry, full, floor, foot = 322, 17, 350, 458, 488
    body, u = fill(c, hw, rim, foot, 11); mouth = oval(c, 0, rim, 80, ry)
    c.over((255, 214, 176), np.maximum(body, mouth) * (.05 + .16 * np.clip(np.abs(u), 0, 1) ** 5))
    # the thick base: bent, bright shapes
    base, _ = fill(c, hw, floor, foot, 11)
    v = .30 + .20 * np.sin(u * 11 + Y * .10) + .16 * np.sin(u * 23 - Y * .22) + .40 * bump(u, -.55, .09) + .30 * bump(u, .48, .07) + .22 * bump(u, .06, .05) + c.soft(9, 21) * .5 + .28 * ss(478, 497, Y)
    c.over(ramp(v, [(0, (50, 15, 5)), (.3, (120, 46, 16)), (.55, (206, 104, 40)), (.78, (255, 190, 116)), (1, (255, 248, 230))]), base * .94)
    # the whisky
    liq, ul = fill(c, inner, full, floor, 11); top = (Y - full) / (floor - full); a = np.clip(np.abs(ul), 0, 1)
    v = .58 - .32 * a ** 3 + .18 * np.exp(-((ul + .05) ** 2 / .22 + (top - .48) ** 2 / .14)) - .26 * top + c.soft(26, 7) * .20 + c.soft(8, 8) * .08 + c.soft(3, 9, 9) * .05
    v += .26 * bump(ul, .66, .05) * (top > .08) + .14 * bump(ul, -.80, .03) + .20 * ss(.86, 1.05, top)
    amber = [(0, (84, 22, 2)), (.22, (146, 48, 4)), (.44, (206, 86, 10)), (.62, (238, 128, 26)), (.8, (255, 178, 66)), (1, (255, 230, 152))]
    c.over(ramp(v, amber), liq * .97); c.over((60, 14, 2), liq * ss(.93, 1, a) * .5)
    # its surface: brighter towards the lamp, with rings round the ice
    sf = oval(c, 0, full + 1, inner(full), 13)
    c.over(ramp(.70 + c.soft(18, 5) * .22 - .16 * (Y - full) / 13, amber), sf * .97)
    q = np.hypot(X / 1.0, (Y - full - 1) / .175); c.over((255, 236, 180), sf * bump(q, 63, 1.4) * .40); c.over((150, 54, 6), sf * bump(q, 66, 1.6) * .35)
    c.over((255, 232, 170), sf * bump(np.hypot(X / inner(full), (Y - full - 1) / 13), .97, .018) * .75)
    # one clear block of ice
    size = 80; px = round(size * r); dry, wet = (fine(bar.cube(px * 2, .055, w, .38), 2) for w in (False, True))
    n = dry.width; bb = dry.getbbox(); top_y = 317; water = 359; cut = round((water - top_y) * r) + bb[1]
    X_, Y_ = np.meshgrid(np.arange(n), np.arange(n)); line = cut - .30 * np.abs(X_ - n / 2 + .1 * px)
    for im, on in ((wet, Y_ >= line), (dry, Y_ < line)):
        t = np.asarray(im).copy(); t[..., 3] = t[..., 3] * on; c.paste(t, 1 - n / 2 / r, top_y - bb[1] / r)
    m = c.lines([[(-46, water - 11.6), (-7, water), (50, water - 17)]], 1.1); c.over((255, 244, 222), m * .6)
    c.over((255, 190, 90), c.blur(m, 1.5) * .35)
    # tiny bubbles caught round the ice
    g = np.random.default_rng(31)
    for _ in range(46):
        bx, by, br = g.uniform(-66, 66), g.uniform(368, 452), g.uniform(.45, 1.1)
        d = np.hypot(X - bx, Y - by); c.over((255, 232, 176), ss(br, br * .5, np.abs(d - br * .7)) * liq * g.uniform(.25, .6))
    crystal(c, u, 408, 470, 12, np.radians(20), 2, body * (Y > 404), (255, 222, 164), (74, 20, 2))
    ring = c.lines([ell(0, y, hw(y), 12, 3, 177) for y in (402, 407.5)], 1.0); c.over((255, 230, 184), ring * .62)
    c.outline(c.lines([ell(0, floor, inner(floor), 11, 0, 180)], 1.1), .8, 0)
    # light down the walls, and the legs the whisky leaves
    st = lambda a0, a1, y0, y1: ss(a0 - .012, a0 + .012, u) * ss(a1 + .012, a1 - .012, u) * ss(y0 - 2, y0 + 3, Y) * ss(y1 + 6, y1 - 14, Y)
    c.over(CREAM, st(-.87, -.71, 334, 402) * (.60 - .26 * ss(334, 404, Y))); c.over(CREAM, st(-.675, -.645, 336, 398) * .34)
    c.over(CREAM, st(.80, .86, 334, 400) * .34); c.over(WHITE, st(-.845, -.815, 338, 380) * .5)
    for a0, y1 in ((-.42, 345), (-.12, 341), (.27, 346), (.52, 343)): c.over((255, 206, 140), bump(u, a0, .012) * ss(338, 341, Y) * ss(y1 + 3, y1, Y) * .35 * body)
    walls = [[(s * 80, rim), (s * 71, foot)] for s in (-1, 1)]
    c.outline(c.lines([ell(0, rim, 80, ry), *walls, ell(0, foot, 71, 11, 0, 180)], 1.5))
    c.over(WHITE, c.lines([ell(0, rim, 80, ry, 198, 236), ell(0, rim, 80, ry, 60, 96), ell(0, foot, 71, 11, 70, 128)], 1.5) * .9)
    peel(c); c.star(-52, 335.2, 8, .95); c.star(-38, 484, 6, .8); c.star(30, 497.5, 5, .8)
    return c.image(), 100 * r, (foot + 11 - 268) * r

def fine(a, k):
    """Shrink a painted image k times (premultiplied), which smooths its edges."""
    a = a.astype(float); a = a[:a.shape[0] // k * k, :a.shape[1] // k * k]; al = a[..., 3:] / 255
    m = lambda v: v.reshape(v.shape[0] // k, k, v.shape[1] // k, k, -1).mean(axis=(1, 3))
    q = m(al); return Image.fromarray(np.clip(np.dstack([m(a[..., :3] * al) / np.maximum(q, 1e-6), q * 255]), 0, 255).astype(np.uint8), 'RGBA')

def peel(c):
    """A curl of orange over the rim, zest outside and pith inside."""
    X, Y = c.X, c.Y; n = 1100; t = np.linspace(0, 1, n)
    ax, ay = 70 - 14 * t, 288 + 84 * t; ph = t * np.pi * 3.1 - .5; R_ = 15 * (1 - .35 * t); wd = 10.8 * np.sin(np.pi * np.clip(t * .92 + .06, 0, 1)) ** .5
    col = np.zeros((c.h, c.w, 3)); dep = np.full((c.h, c.w), -9e9); al = np.zeros((c.h, c.w))
    pores = np.random.default_rng(42).random((c.h, c.w)); pores = np.asarray(Image.fromarray((pores * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.55 * c.r))).astype(float) / 255 - .5
    zest = [(0, (150, 44, 0)), (.3, (224, 90, 4)), (.55, (254, 138, 18)), (.8, (255, 184, 60)), (1, (255, 234, 150))]; pith = [(0, (190, 104, 46)), (.5, (246, 200, 134)), (1, (255, 242, 210))]
    for i in range(n):
        x_, z_ = ax[i] + R_[i] * np.cos(ph[i]), R_[i] * np.sin(ph[i]); y_ = ay[i] + z_ * .28; w = wd[i] * .8
        i0, i1 = int((x_ - 1.2 - c.x0) * c.r), int((x_ + 1.2 - c.x0) * c.r) + 1; j0, j1 = int((y_ - w - 1 - c.y0) * c.r), int((y_ + w + 1 - c.y0) * c.r) + 1
        sl = (slice(max(j0, 0), j1), slice(max(i0, 0), i1)); dy = Y[sl] - y_; m = (np.abs(dy) < w) & (z_ > dep[sl]); k = dy / max(w, 1)
        lit = .60 + .32 * np.cos(ph[i] - 1.9) - .16 * k
        q = ramp(lit + pores[sl] * .9, zest) if z_ > 0 else ramp(lit + pores[sl] * .5, pith)
        if z_ > 0: q = np.where((np.abs(k) > .84)[..., None], np.array((255, 222, 156.)), q)
        col[sl] = np.where(m[..., None], q, col[sl]); dep[sl] = np.where(m, z_, dep[sl]); al[sl] = np.maximum(al[sl], m * ss(1.02, .92, np.abs(k)))
    al = np.maximum(c.blur(al, .22), al * (c.blur(al, .3) > .85))
    c.over(ORANGE, c.blur(al, 2.4) * .4 * (1 - al)); c.over(col, al)


# --------------------------------------------------------------- Kir Royale --
def raspberry(r):
    c = Canvas(-20, -22, 20, 22, r); X, Y = c.X, c.Y; g = np.random.default_rng(4)
    c.over((90, 2, 18), oval(c, 0, -.5, 9.5, 11.5))
    seeds = []
    for y, w, n in ((-10, 5.4, 3), (-6.2, 8.2, 4), (-2, 9.6, 5), (2.2, 8.6, 4), (6, 6.2, 3), (9.4, 3.0, 2), (11.4, 0, 1)):
        for x in np.linspace(-w, w, n): seeds.append((x + g.normal(0, .3), y + g.normal(0, .3), 3.7 + g.normal(0, .15)))
    for x, y, q in sorted(seeds, key=lambda s: -(s[0] ** 2 + s[1] ** 2)):     # the nearest beads last
        dx, dy = (X - x) / q, (Y - y) / q; d = np.hypot(dx, dy); nz = np.sqrt(np.clip(1 - d ** 2, 0, 1)); m = ss(1.06, .94, d)
        shade = 1 - .45 * np.hypot(x / 14, y / 16) ** 2
        v = (.12 + .72 * np.clip(-.45 * dx - .6 * dy + .62 * nz, 0, 1) + .22 * bump(d, .82, .12) * (dx + dy > .3)) * shade
        c.over(ramp(v, [(0, (82, 0, 18)), (.3, (150, 8, 34)), (.55, (214, 26, 54)), (.8, (252, 92, 102)), (1, (255, 180, 170))]), m)
        c.over((255, 238, 230), ss(.30, .12, np.hypot(dx + .36, dy + .42)) * .9 * shade)
    return c

def kir(r):
    c = Canvas(-66, 144, 66, 520, r); X, Y = c.X, c.Y; g = np.random.default_rng(76)
    prof = [(164, 32), (190, 35), (220, 37.5), (255, 38.5), (290, 37), (318, 32.5), (338, 26.5), (354, 19), (366, 12), (374, 7.5), (384, 5), (400, 4), (440, 3.5), (462, 4.2), (474, 6.5), (483, 11), (490, 19), (495, 31)]
    ys, hs = curve(prof, 400); hw = lambda y: np.interp(y, ys, hs); inner = lambda y: np.maximum(hw(y) - 3.4, .8)
    rim, ry, full, tip = 164, 7.5, 188, 366
    # foot and stem
    f = oval(c, 0, 501, 49, 11.5); an = np.arctan2((Y - 501) / 11.5, X / 49); rr = np.hypot(X / 49, (Y - 501) / 11.5)
    v = .26 + .30 * np.clip(np.sin(an * 5 + .6), 0, 1) ** 3 + .30 * bump(rr, .80, .07) + .55 * np.exp(-((X + 2) / 5) ** 2) * (Y > 500) + .22 * np.clip(np.sin(an * 9 - 1), 0, 1) ** 6
    c.over(ramp(v, [(0, (60, 18, 10)), (.35, (140, 58, 30)), (.65, (226, 134, 78)), (.85, (255, 210, 160)), (1, (255, 246, 226))]), f * .80)
    leg, us = fill(c, hw, 362, 494, 3); us = np.clip(us, -1, 1)
    v = .22 + .75 * bump(us, -.56, .16) + .50 * bump(us, .60, .12) + .18 * bump(us, .1, .2) + c.soft(20, 60, 26) * .22
    c.over(ramp(v, [(0, (66, 18, 12)), (.35, (150, 58, 34)), (.65, (238, 146, 96)), (.85, (255, 216, 172)), (1, (255, 250, 236))]), leg * .92)
    c.over((236, 60, 84), leg * ss(408, 366, Y) * .42)                   # the drink's colour runs into the stem
    c.outline(c.lines([ell(0, 501, 49, 11.5)], 1.2), .95, .8)
    c.over(WHITE, c.lines([ell(0, 501, 49, 11.5, 62, 112), ell(0, 501, 39, 8.2, 200, 250)], 1.2) * .85)
    # the bowl
    bowl, u = fill(c, hw, rim, 372, 0)
    c.over((255, 216, 184), np.maximum(bowl, oval(c, 0, rim, 32, ry)) * (.06 + .18 * np.clip(np.abs(u), 0, 1) ** 5))
    liq, ul = fill(c, inner, full, tip, 0); d = np.clip((Y - full) / (tip - full), 0, 1); a = np.clip(np.abs(ul), 0, 1)
    stops = [(0, (255, 184, 134)), (.14, (255, 146, 116)), (.34, (250, 92, 100)), (.56, (222, 42, 86)), (.78, (162, 14, 64)), (1, (98, 4, 42))]
    wisp = np.sin(X * .16 + c.soft(26, 70) * 9 + Y * .045) * .055 * ss(.25, .6, d)       # cassis curling up
    col = ramp(d + wisp + c.soft(22, 71) * .12 + c.soft(8, 72) * .05, stops) * (1.02 + .24 * bump(ul, -.12, .34) - .34 * a ** 4)[..., None]
    c.over(np.clip(col, 0, 255), liq * .97)
    c.over((255, 214, 176), liq * np.exp(-((ul - .05) ** 2 / .20 + (d - .30) ** 2 / .05)) * .30)
    c.over((255, 206, 176), liq * bump(ul, .76, .05) * (.42 - .22 * d)); c.over((70, 0, 26), liq * ss(.90, 1, a) * .45); c.over((255, 150, 150), liq * bump(d, .95, .05) * bump(ul, 0, .6) * .5)
    # champagne: fine strings of bubbles, and a few larger ones
    for lane in np.linspace(-.72, .72, 11):
        y = tip - g.uniform(8, 30); w = g.uniform(0, 6)
        while y > full + 7:
            x = lane * inner(y) + np.sin(y * .10 + w) * .9; q = .40 + .55 * (1 - (y - full) / 180) + g.uniform(-.12, .2)
            c.over((255, 234, 214), ss(q + .35, q - .1, np.hypot(X - x, Y - y)) * g.uniform(.45, .95)); y -= g.uniform(4, 9)
    for _ in range(30):
        y = g.uniform(full + 12, 345); x = g.uniform(-.82, .82) * inner(y); q = g.uniform(1.1, 2.1); e = np.hypot(X - x, Y - y)
        c.over((255, 226, 208), ss(.5, .1, np.abs(e - q)) * .55); c.over(WHITE, ss(.7, .2, np.hypot(X - x + q * .35, Y - y + q * .4)) * .9)
    sf = oval(c, 0, full, inner(full), 5.6)
    c.over(ramp(.05 + c.soft(12, 75) * .16 + .10, stops), sf * .97)
    for i in range(150):                                                  # the mousse round the edge
        k = g.uniform(0, 2 * np.pi); q = g.normal(.93, .05); x, y = np.cos(k) * inner(full) * min(q, .99), full + np.sin(k) * 5.6 * min(q, .99); z = g.uniform(.5, 1.05)
        c.over((255, 232, 208), ss(z, z * .4, np.hypot(X - x, (Y - y) * 1.15)) * .75)
    b = raspberry(r); im = np.asarray(b.image()).copy(); im[..., 3] = im[..., 3] * (1 - .38 * ss(full + 1, full + 5, b.Y + full + 2.5)); c.paste(im, -20 - 1, full + 2.5 - 22)
    c.over((255, 226, 198), c.lines([ell(-1, full + 2.4, 12.4, 3, 8, 172)], .9) * .75)
    # light on the glass
    st = lambda a0, a1, y0, y1: ss(a0 - .02, a0 + .02, u) * ss(a1 + .02, a1 - .02, u) * ss(y0 - 2, y0 + 4, Y) * ss(y1, y1 - 60, Y)
    c.over(CREAM, st(-.78, -.54, 176, 346) * .58); c.over(WHITE, st(-.74, -.68, 182, 300) * .5); c.over(CREAM, st(-.47, -.43, 184, 300) * .26); c.over(CREAM, st(.80, .87, 178, 330) * .36)
    # a chilled glass: beads of condensation low on the bowl
    for _ in range(58):
        y = g.uniform(206, 352); x = g.choice([-1, 1]) * g.uniform(.30, .92) * hw(y); q = g.uniform(.5, 1.25); e = np.hypot(X - x, (Y - y) * .86)
        c.over((90, 6, 30), ss(q + .3, q - .2, e) * .28); c.over((255, 214, 204), ss(q, q * .2, np.hypot(X - x - q * .25, Y - y - q * .4)) * .42); c.over(WHITE, ss(.5, .1, np.hypot(X - x + q * .3, Y - y + q * .35)) * .85)
    c.outline(c.lines([[(s * h, y) for y, h in zip(ys, hs)] for s in (-1, 1)], 1.35))
    gold = c.lines([ell(0, rim, 32, ry)], 1.6); band = fill(c, hw, rim + 1, rim + 4.4, ry)[0] * (1 - fill(c, hw, rim + .5, rim + .6, ry)[0])
    c.over(ramp(.50 + c.soft(7, 78) * .9 + .3 * bump(u, -.5, .2), [(0, (170, 90, 20)), (.5, (244, 178, 70)), (1, (255, 242, 184))]), band * .85)
    c.outline(gold, 1, .9); c.over((255, 200, 92), gold * .8); c.over(WHITE, c.lines([ell(0, rim, 32, ry, 196, 240), ell(0, rim, 32, ry, 98, 128)], 1.6) * .85)
    c.star(-17, 157.8, 9, 1); c.star(24, 246, 5, .55); c.star(-6, 512, 6, .85)
    return c.image(), 66 * r, (512.5 - 144) * r


# ------------------------------------------------------------------- candle --
def candle(r):
    c = Canvas(-62, -16, 62, 116, r); X, Y = c.X, c.Y
    hw = interp([(0, 50), (100, 46)]); body, u = fill(c, hw, 0, 98, 7); a = np.clip(np.abs(u), 0, 1)
    fire = [(0, (92, 26, 6)), (.25, (168, 62, 10)), (.48, (232, 116, 24)), (.68, (255, 170, 60)), (.86, (255, 220, 126)), (1, (255, 250, 212))]
    c.over(ramp(.30 + c.soft(16, 3) * .2, fire), oval(c, 0, 0, 50, 7.5) * .62)
    q = np.hypot(X / 46, (Y - 56) / 48); v = 1.04 - .66 * q ** .9 - .12 * a ** 4 + c.soft(14, 1) * .12
    c.over(ramp(v, fire), body * (.72 + .24 * ss(0, 30, Y)))
    wax, _ = fill(c, lambda y: hw(y) - 4, 80, 92, 6); c.over(ramp(.80 - .5 * a ** 2 + c.soft(9, 2) * .16, fire), wax * .8)
    c.over((255, 240, 180), oval(c, 0, 80, 44, 5) * .5); c.over((255, 252, 224), oval(c, 0, 80, 16, 2.4) * .7)
    crystal(c, u, 16, 94, 7, np.radians(26), 1.5, body, (255, 236, 176), (120, 40, 4), .72)
    # the flame
    y0, y1 = 19, 77; t = np.clip((Y - y0) / (y1 - y0), 0, 1); wd = 22 * np.clip(t, 0, 1) ** 1.15 * np.clip(1 - t, 0, 1) ** .45; cx = 3.4 * np.sin((1 - t) * 2.4) * (1 - t)
    e = np.where((Y > y0) & (Y < y1), np.abs(X - cx) / np.maximum(wd, .05), 9)
    m = ss(1.12, .80, e); c.over((255, 176, 60), np.clip(c.blur(m, 6) * 1.2, 0, .9)); c.over((255, 214, 104), m); c.over((255, 246, 200), ss(.86, .35, e) * ss(.10, .34, t)); c.over(WHITE, ss(.55, .1, e) * ss(.34, .6, t) * ss(1, .86, t))
    c.over((236, 120, 40), ss(.9, .5, e) * ss(.88, 1, t) * .7); c.over((60, 20, 8), ss(1.1, .6, np.abs(X)) * (Y > 71) * (Y < 80) * .85)
    ring = c.lines([ell(0, y, hw(y), 7, 3, 177) for y in (12, 15.5)], .8); c.over((255, 238, 190), ring * .6)
    c.over(WHITE, ss(-.86, -.83, u) * ss(-.72, -.75, u) * ss(8, 14, Y) * ss(88, 40, Y) * .5)
    c.outline(c.lines([ell(0, 0, 50, 7.5), [(-50, 0), (-46, 98)], [(50, 0), (46, 98)], ell(0, 98, 46, 7, 0, 180)], 1.2), 1, .8)
    c.over(WHITE, c.lines([ell(0, 0, 50, 7.5, 200, 238), ell(0, 0, 50, 7.5, 70, 110), ell(0, 98, 46, 7, 66, 120)], 1.2) * .9)
    c.star(-31, 5.6, 6, .8)
    return c.image(), 62 * r, 121 * r

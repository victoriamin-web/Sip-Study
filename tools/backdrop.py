"""Changes to the room behind the main page, used by build-assets.py:
  * bottles(): the books on the shelf at the bottom left make way for three
    large wine bottles side by side, each turned a different way, behind the panels;
  * candle(): lifts the flame and the candle's light out of the art, so the page
    can make them flicker (public/candle.js).
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'fonts', 'eb-garamond-italic.woff2')

ss = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))


def soft(h, w, sy, sx, seed):
    """Smooth noise, about -1..1, with features sy by sx pixels."""
    g = np.random.default_rng(seed).random((h // sy + 3, w // sx + 3))
    im = Image.fromarray((g * 255).astype(np.uint8)).resize(((w // sx + 3) * sx, (h // sy + 3) * sy), Image.BICUBIC)
    return np.asarray(im).astype(float)[:h, :w] / 127.5 - 1


def ramp(v, stops, steps=11):
    v = np.clip(v, 0, 1); v = v * .4 + np.round(v * steps) / steps * .6          # a limited number of tones, like the art
    ks = [s[0] for s in stops]
    return np.stack([np.interp(v, ks, [s[1][c] for s in stops]) for c in range(3)], -1)


# ------------------------------------------------------------------ bottles --
Y0, Y1, X1 = 779, 942, 400         # the strip of shelf the bottles stand in; everything above Y0 is panel
Q = 4                              # painted this many times larger, then reduced
GREEN = [(0, (14, 8, 4)), (.25, (30, 21, 9)), (.5, (56, 42, 17)), (.72, (110, 78, 32)), (.88, (190, 128, 52)), (1, (255, 206, 128))]
AMBER = [(0, (20, 7, 4)), (.25, (46, 16, 8)), (.5, (84, 32, 14)), (.72, (128, 62, 22)), (.88, (204, 112, 46)), (1, (255, 200, 120))]
WINE = [(0, (22, 5, 5)), (.25, (50, 10, 10)), (.5, (88, 20, 17)), (.72, (138, 46, 28)), (.88, (212, 104, 52)), (1, (255, 200, 126))]
PAPER = [(0, (58, 25, 15)), (.3, (104, 52, 30)), (.6, (164, 94, 56)), (.82, (206, 138, 86)), (1, (244, 190, 130))]
BLACK = [(0, (14, 7, 5)), (.3, (30, 14, 10)), (.6, (52, 25, 17)), (.82, (84, 42, 27)), (1, (150, 84, 50))]      # a dark label
FOIL = [(0, (34, 5, 6)), (.35, (84, 14, 14)), (.65, (136, 30, 22)), (.85, (206, 84, 44)), (1, (255, 190, 120))]
GOLD = np.array((226, 146, 66.))


def radius(u, sloping):
    """Half-width of a wine bottle, u = 0 at the base to 1 at the lip (1 = the body's half-width).
    sloping: long falling shoulders, as on a Burgundy bottle, rather than square ones."""
    t = np.clip((u - .545) / .115, 0, 1); r = .44 + .56 * np.sqrt(1 - t ** 2.3)                    # a round shoulder
    r = np.where(u > .625, np.interp(u, [.625, .642, .66, .685, .715, .93, 1], [.779, .655, .535, .40, .315, .285, .285]), r)   # flowing into the neck
    if sloping:
        r = np.interp(u, [0, .425, .45, .48, .52, .56, .60, .64, .68, .73, .93, 1], [1, 1, .985, .945, .865, .76, .645, .535, .44, .35, .30, .30])
    r = np.where((u > .940) & (u < .980), .345, r)
    r = r * np.where(u < .03, np.sqrt(np.clip(1 - ((.03 - u) / .03) ** 2 * .16, 0, 1)), 1)
    return np.where((u < 0) | (u > 1), 0, r)


def bottle(px, py, base, angle, L, R, glass, bend, seed, name, roll, sloping=False, dark=False):
    """Colour and coverage of a bottle. base: middle of its foot; angle: of its axis, 0 = upright,
    90 = lying with the neck to the right. bend: how much the label's edges curve;
    roll: how far the bottle is turned, so the label is not square to us. dark: a black label printed in gold."""
    a = np.radians(angle); dx, dy = px - base[0], py - base[1]
    along, v = (dx * np.sin(a) - dy * np.cos(a)) / L, (dx * np.cos(a) + dy * np.sin(a)) / R
    along = along + .020 * np.sqrt(np.clip(1 - v * v, 0, 1)) * (1 - ss(.0, .085, along))                # the foot is round
    r = radius(along, sloping); n = v / np.maximum(r, 1e-3); inside = (np.abs(n) <= 1) & (r > 0); n = np.clip(n, -1, 1)
    curve = np.sqrt(1 - n * n); u = along + bend * (curve - 1) * r                      # follows the round of the bottle
    lit = n if abs(angle) < 45 else -n                                                  # light from the right; from above when lying down
    grain = soft(*px.shape, 5 * Q, 5 * Q, seed)
    # glass: dark in the middle, a soft window of light on one side, a bright rim on the other
    g = .20 + .10 * lit + .26 * np.exp(-((lit + .52) / .13) ** 2) * ss(.03, .10, u) * (.75 + .25 * grain) + .20 * ss(.35, .80, lit)
    g += .62 * np.exp(-((lit - .86) / .075) ** 2) * (.72 + .28 * soft(*px.shape, 9 * Q, 9 * Q, seed + 1)) - .16 * ss(.80, 1, np.abs(n))
    g += .13 * ss(.60, .66, u) * (1 - ss(.70, .76, u))                                  # paler where there is no wine
    g += .20 * np.exp(-((u - .018) / .012) ** 2) * ss(-.2, .8, lit)
    c = ramp(g, glass)
    # label
    glassy = u; u = u + (.038 if sloping else 0)                                        # the label sits a little lower under sloping shoulders
    w = np.arcsin(n) / 1.571 - roll                                                     # position round the bottle, so print narrows to the sides
    lab = (u > .135) & (u < .455) & (np.abs(w) < .72)
    p = .30 + .30 * ss(-.8, .7, lit) - .26 * ss(.45, 1, -lit) - .14 * ss(.82, 1, lit) + .035 * grain + .03 * soft(*px.shape, 2 * Q, 3 * Q, seed + 2)
    c = np.where(lab[..., None], ramp(p, BLACK if dark else PAPER, 40), c)
    ink, gold = np.zeros(px.shape), np.zeros(px.shape)
    gold = np.where((np.abs(u - .155) < .0048) | (np.abs(u - .436) < .0048), .8, gold) * (np.abs(w) < .66)
    d = np.abs(w) / .150 + np.abs(u - .372) / .034; gold = np.where((np.abs(d - 1) < .26) | (d < .34), .9, gold)     # a small ornament, like the ones on the books
    d = np.abs(np.abs(w) - .25) / .060 + np.abs(u - .372) / .014; gold = np.where(d < 1, .8, gold)
    tile = Image.new('L', (400, 120)); font = ImageFont.truetype(FONT, 92); font.set_variation_by_axes([600])          # the wine's name
    ImageDraw.Draw(tile).text((200, 58), name, fill=255, font=font, anchor='mm'); tile = np.asarray(tile) / 255.
    tx, ty = (w / 1.04 + .5) * 400, (.297 - u) / .092 * 120 + 60; on = (tx >= 0) & (tx < 400) & (ty >= 0) & (ty < 120)
    ink = np.maximum(ink, tile[np.clip(ty, 0, 119).astype(int), np.clip(tx, 0, 399).astype(int)] * on * .82)
    for row, half in ((.232, .26), (.204, .36), (.183, .28)):
        ink = np.where((np.abs(u - row) < .0050) & (np.abs(w) < half) & (np.sin(w * 47 + row * 90) > -.75), .42, ink)
    c = np.where(lab[..., None], c * (1 - ink[..., None]) + np.array((214, 138, 66.) if dark else (58, 18, 12.)) * ink[..., None], c)
    c = np.where(lab[..., None], c * (1 - gold[..., None]) + np.array((226, 140, 62.) if dark else (150, 62, 24.)) * (.62 + .5 * ss(-.7, .7, lit))[..., None] * gold[..., None], c)
    u = glassy
    # foil over the neck, a gold band at its foot
    f = u > .775; c = np.where(f[..., None], ramp(.36 + .20 * lit + .30 * np.exp(-((lit + .45) / .2) ** 2) + .52 * np.exp(-((lit - .74) / .15) ** 2) - .2 * ss(.8, 1, np.abs(n)), FOIL), c)
    band = (np.abs(u - .787) < .009) | (np.abs(u - .940) < .005); c = np.where(band[..., None], GOLD * (.55 + .55 * ss(-.6, .8, lit))[..., None], c)
    # the lit edge, a thin gold line as on the glasses
    line = ss(.93, .985, lit) * inside * ss(0, .05, along); c = c * (1 - .85 * line[..., None]) + np.array((255, 178, 96.)) * .85 * line[..., None]
    return c, inside.astype(float)


def bottles(page):
    """Paint the shelf over the books, then the bottles on it. Changes page in place."""
    top = page[Y0:Y1, :X1].copy()
    # the empty shelf: each row carried over from the clear stretch by the frame, shaded like the wall above the books
    clear = page[Y0:Y1, 284:306].mean(axis=1)
    k = np.ones(3) / 3; clear = np.stack([np.convolve(np.pad(clear[:, c], 1, mode='edge'), k, mode='valid') for c in range(3)], -1)
    shade = page[786:800, :].mean(axis=(0, 2)); shade = np.convolve(np.pad(shade, 20, mode='edge'), np.ones(41) / 41, mode='valid')[:X1]; shade[300:] = shade[300]
    shade = np.clip(shade / shade[284:300].mean(), .74, 1.12)
    h = Y1 - Y0; yy, xx = np.mgrid[Y0:Y1, 0:X1]
    fill = clear[:, None] * shade[None, :, None]
    fill *= (1 + .045 * soft(h, X1, 24, 40, 3) + np.where(yy > 895, .10, .02) * soft(h, X1, 3, 60, 4))[..., None]
    fill += np.random.default_rng(8).normal(0, .8, fill.shape[:2])[..., None]
    m = ss(800, 805, yy) * (1 - ss(921, 925, yy)) * (1 - ss(236, 288, xx))
    img = top * (1 - m[..., None]) + fill * m[..., None]
    # light the panel's frame throws on whatever is just below it
    spill = np.clip(top - top[10:16].mean(axis=0, keepdims=True), 0, None) * (yy < 787)[..., None]

    gy, gx = np.mgrid[0:h * Q, 0:X1 * Q]; px, py = (gx + .5) / Q, (gy + .5) / Q + Y0
    small = lambda a: a.reshape(h, Q, X1, Q, -1).mean(axis=(1, 3))
    row = [dict(base=(61, 906), angle=0, L=232, R=38, glass=GREEN, bend=.036, seed=11, name='Rosso', roll=-.36, sloping=True),
           dict(base=(255, 904), angle=0, L=226, R=38, glass=AMBER, bend=.036, seed=23, name='Merlot', roll=-.22, sloping=True, dark=True),
           dict(base=(155, 911), angle=0, L=238, R=39, glass=WINE, bend=.036, seed=37, name='Pinot', roll=.20, sloping=True)]
    # shadows on the shelf (towards the left, away from the light) and faint reflections in its polish
    for b in row:
        x, y = b['base']; dark = np.exp(-(((xx - x + 9) / 52) ** 2 + ((yy - y - 1) / 6) ** 2) ** 1.4) * .74
        img *= (1 - dark * np.where(yy > 917, .4, 1))[..., None]
        img += (np.exp(-((xx - x - 22) / 9) ** 2) * ss(911, 914, yy) * (1 - ss(917, 920, yy)) * .22)[..., None] * np.array((190, 92, 34.))
    for b in row:
        c, a = bottle(px, py, **b); a_ = small(a)
        near = np.asarray(Image.fromarray((a_[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))) / 255.
        img *= (1 - .45 * near)[..., None]                                              # it shades the wall and the bottles beside it
        c_ = small(c * a[..., None]) / np.maximum(a_, 1e-6); img = img * (1 - a_) + c_ * a_
    img = np.where((yy < 787)[..., None], np.maximum(img, img + spill * .8), img)
    # the frame itself, with the panels above and beside the shelf, stays as it was
    keep = (1 - ss(780, 783, yy)) + ss(303, 309, xx) * (1 - ss(884, 890, yy)); keep = np.clip(keep, 0, 1)[..., None]
    page[Y0:Y1, :X1] = top * keep + img * (1 - keep)


# ------------------------------------------------------------------- candle --
CX0, CY0, CX1, CY1 = 1090, 370, 1300, 562        # the part of the page the candle lights most
FLAME = (1196, 449)                               # foot of the flame


def candle(page, out):
    """Take the painted flame away and dim the candle's light a little; save the light and the
    glass's cut pattern as see-through images for public/candle.js to put back, moving."""
    box = page[CY0:CY1, CX0:CX1]; h, w = box.shape[:2]; yy, xx = np.mgrid[CY0:CY1, CX0:CX1]
    img = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    med = np.asarray(img(box).filter(ImageFilter.MedianFilter(7))).astype(float)
    # the pattern in front of the flame: lines that stand out from their surroundings
    diff = np.abs(box - med).max(axis=2)
    near = ((xx - 1196) / 27.) ** 2 + ((yy - 438) / 27.) ** 2 < 1
    painted = (np.abs(xx - 1196.5) < 6.5) & (yy > 412) & (yy < 437)
    al = ss(16, 44, diff) * near * ~painted
    Image.fromarray(np.dstack([np.clip(box, 0, 255), al * 255]).astype(np.uint8), 'RGBA').save(out('candle-glass.png'), optimize=True)
    # no flame: carry the glow behind it across
    for y in range(413, 437):
        i = y - CY0; l, r = box[i, 1186 - CX0:1189 - CX0].mean(axis=0), box[i, 1205 - CX0:1208 - CX0].mean(axis=0)
        t = np.linspace(0, 1, 16)[:, None]; box[i, 1189 - CX0:1205 - CX0] = np.minimum(l, r * 1.1) * (1 - t) + np.minimum(r, l * 1.1) * t
    # the light: whatever is warm and bright, strongest round the flame and in the table below it
    warm = ss(60, 190, box[..., 0]); fall = np.exp(-(((xx - 1195) / 62) ** 2 + ((yy - 452) / 66) ** 2) ** 1.5)
    light = box * (warm * np.clip(fall * 1.25, 0, 1))[..., None] * (.62, 1, 1.12)               # less red, so it dims towards orange
    img(light).save(out('candle-light.webp'), quality=92, method=6)
    page[CY0:CY1, CX0:CX1] = box - light * .16

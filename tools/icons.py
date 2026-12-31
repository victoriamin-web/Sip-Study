"""List icons made from the bar's own art, so they always match the drinks."""
import numpy as np
from PIL import Image, ImageFilter

X0, X1, Y0, TOP, Y1 = 700, 1040, 140, 100, 530  # the glass sprites; the art may start at TOP
WIDTH, HEIGHT = 80, 68                          # size of an icon; it sits at x = 30 in the list
STEM = 51                                       # where the middle of the glass goes in it


def small_icon(img, k, parts, height, stem_x, foot, line=1.35, wine=None, how=Image.BOX):
    """img: path of a file in public/img. parts: the drink's entries in parts.json.
    foot: (x, y, rx, ry) of the glass's round foot; ry 0 for a straight glass.
    line: how much to strengthen thin outlines. wine: (top, bottom) of a drink so dark
    that it is see-through in the sprite; it is made solid and a little brighter. how: the resize filter."""
    c = Image.new('RGBA', (X1 - X0, Y1 - TOP))
    c.alpha_composite(Image.open(img(f'glass-{k}.png')), (0, Y0 - TOP))
    order = ['ice', 'peach', 'mint', 'garnish']  # as the bar draws them
    for e in sorted(parts, key=lambda e: order.index(e['kind'])):
        c.alpha_composite(Image.open(img(e['src'][5:])), (e['x'] - X0, e['y'] - TOP))
    t = np.asarray(c).astype(np.float32)
    yy, xx = np.mgrid[TOP:Y1, X0:X1] + 0.5
    # only the glass: without the shine on the table around its foot
    fx, fy, rx, ry = foot
    if ry:
        on = (yy < 455) | (((xx - fx) / rx) ** 2 + ((yy - fy) / ry) ** 2 <= 1) | (np.abs(xx - fx) < 12 + np.clip(yy - 462, 0, 30)) & (yy < fy)
    else:
        on = (yy < 455) | (np.abs(xx - fx) < rx) & (yy < fy)
    al = np.where(t[..., 3] > 150, t[..., 3], 0) * on
    if wine:
        for y in range(wine[0] - TOP, wine[1] - TOP):
            xs = np.where(al[y] > 0)[0]
            xs = xs[np.abs(xs + X0 - stem_x) < 90]
            if len(xs) > 8:
                a0, a1 = xs[0] + 5, xs[-1] - 4  # inside the outline
                al[y, a0:a1] = 255
                t[y, a0:a1, :3] = np.clip(t[y, a0:a1, :3] * 1.3 + (34, 0, 4), 0, 255)
    ys = np.where(al > 0)[0]
    y0, y1 = ys.min(), ys.max() + 1
    z = height / (y1 - y0)
    w, box = round((X1 - X0) * z), (0, y0, X1 - X0, y1)
    # bright pixels count for more: the outline has to survive being made this small
    wt = al * (1 + 1.4 * (t[..., :3].min(axis=2) > 150))
    f = lambda m: np.asarray(Image.fromarray(m.astype(np.float32)).resize((w, height), how, box=box))
    ws = np.maximum(f(wt), 1e-3)
    col = np.dstack([f(t[..., i] * wt) / ws for i in range(3)])
    cover = np.clip(f(al), 0, 255)
    blur = lambda m: np.asarray(Image.fromarray(np.clip(m, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)
    # sharpen, weighing by cover so the edges keep their warm colour
    soft = np.dstack([blur(col[..., i] * cover / 255) for i in range(3)]) * 255 / np.maximum(blur(cover), 8)[..., None]
    col = np.clip(col + (col - soft) * 0.7, 0, 255)
    a = np.clip(cover * line, 0, 255)
    ic = Image.new('RGBA', (WIDTH, HEIGHT))
    ic.paste(Image.fromarray(np.dstack([col, a]).astype(np.uint8), 'RGBA'), (round(STEM - (stem_x - X0) * z), 62 - height))
    ic.save(img(f'icon-{k}.png'), optimize=True)
    return np.asarray(ic).astype(np.float32)

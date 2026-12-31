"""The dictionary's two printed pages for the log-in scene, as ink on nothing.

Each page is PW x PH units (a unit is one pixel of the scene) and is set at Q pixels
per unit. Returns ink coverage (0..1) for print and for the reader's pen."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

Q, PW, PH = 6, 272, 352
F = lambda n: os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts', n)
_c = {}
def font(kind, size):
    if (kind, size) not in _c:
        name, w = {'r': ('EBGaramond.ttf', 430), 'b': ('EBGaramond.ttf', 700), 'i': ('EBGaramond-Italic.ttf', 430), 'h': ('NothingYouCouldDo.ttf', 0)}[kind]
        f = ImageFont.truetype(F(name), round(size * Q))
        if w: f.set_variation_by_axes([w])
        _c[kind, size] = f
    return _c[kind, size]


class Page:
    def __init__(s): s.print, s.pen = (Image.new('L', (PW * Q, PH * Q)) for _ in range(2)); s.d, s.p = ImageDraw.Draw(s.print), ImageDraw.Draw(s.pen); s.marks = {}
    def text(s, x, y, t, kind, size, anchor='ls'): s.d.text((x * Q, y * Q), t, font=font(kind, size), fill=255, anchor=anchor)
    def rule(s, x0, y0, x1, w=.35): s.d.rectangle([x0 * Q, y0 * Q, x1 * Q, (y0 + w) * Q], fill=255)
    def flow(s, x, y, w, runs, size, lead, hang=0, first=0):
        """Set runs of (text, style) justified in a column; returns the next baseline.
        A word can carry a mark (text, style, name) to be found again in s.marks."""
        words = []; tail = True                          # tail: the text so far ends in a space
        for r in runs:
            for i, t in enumerate(r[0].split(' ')):
                if t: words.append([t, r[1], r[2] if len(r) > 2 else None, i == 0 and not tail])
            tail = r[0].endswith(' ')
        width = lambda q: font(q[1], size).getlength(q[0]) / Q
        sp = font('r', size).getlength(' ') / Q; lines, cur, used, ind = [], [], 0, first
        for q in words:
            wq = width(q); gap = 0 if (q[3] or not cur) else sp
            if cur and not q[3] and used + gap + wq > w - ind: lines.append((cur, used, ind)); cur, used, ind, gap = [], 0, hang, 0
            cur.append((q, gap, wq)); used += gap + wq
        lines.append((cur, used, ind))
        for n, (ws, used, ind) in enumerate(lines):
            gaps = sum(1 for _, g, _ in ws if g); extra = (w - ind - used) / gaps if gaps and n < len(lines) - 1 else 0; cx = x + ind
            for q, g, wq in ws:
                cx += g + (extra if g else 0); s.text(cx, y, q[0], q[1], size)
                if q[2]: s.marks.setdefault(q[2], []).append((cx, y, cx + wq))
                cx += wq
            y += lead
        return y
    def stroke(s, pts, w=.8, seed=1):
        """A pen line, a little uneven."""
        r = np.random.default_rng(seed); n = len(pts); wob = np.convolve(r.normal(0, 1, n + 8), np.ones(9) / 9, 'valid')[:n]
        for i in range(n):
            x, y = pts[i]; k = w * (1 + .35 * wob[i]) * (.55 + .45 * min(1, (n - i) / (n * .15)))
            s.p.ellipse([(x - k / 2) * Q, (y + wob[i] * .3 - k / 2) * Q, (x + k / 2) * Q, (y + wob[i] * .3 + k / 2) * Q], fill=255)
    def note(s, x, y, t, size, tilt=0):
        f = font('h', size); w = int(f.getlength(t)) + 80; h = int(size * Q * 2.4); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
        for o in ((0, 0), (1, 0), (0, 1), (1, 1)): d.text((30 + o[0], h * .62 + o[1]), t, font=f, fill=255, anchor='ls')
        im = im.rotate(tilt, Image.BICUBIC, expand=True); s.pen.paste(255, (round(x * Q) - 30, round(y * Q - h * .62)), im)
    def out(s): return tuple(np.asarray(i).astype(np.float32) / 255 for i in (s.print, s.pen))


def left():
    p = Page(); x, w = 22, 222
    p.text(x, 25, 'sip', 'b', 9.5); p.text(x + w, 25, '712', 'r', 9.5, 'rs'); p.rule(x, 30, x + w)
    y = p.flow(x, 43, w, [('sip', 'b'), (' /sɪp/ ', 'r'), ('verb', 'i'), (' to drink a little at a time, so that it lasts. ', 'r'), ('She sipped it slowly.', 'i')], 10.2, 12, hang=8)
    # the entry the book is open at
    top = y + 27; f = 43.5; cx = x - 1
    for t, k, dx in (('Sip', 'i', 0), ('&', 'r', 8.5), ('Study', 'i', 9)):
        cx += dx; size = f if k == 'i' else f * .84; p.text(cx, top, t, k, size); cx += font(k, size).getlength(t) / Q
    p.marks['head'] = (x, top, cx)
    p.text(x + 55, top + 21, '/ˌsɪp ən ˈstʌdi/', 'r', 11.8); p.text(x + 124, top + 21, 'noun & verb', 'i', 11.8)
    y = top + 41; b, lead = 12.9, 15.1
    for n, runs in (('1', [('A quiet seat at the bar, saved for you and whatever you are reading.', 'r')]),
                    ('2', [('To work through something hard ', 'r'), ('one sip at a time', 'r', 'sip'), ('.', 'r'), (' “We sipped & studied until the glass was empty.”', 'i')]),
                    ('3', [('informal', 'i'), (' The belief that a chapter ends when the drink does.', 'r')])):
        p.text(x + 1, y, n, 'b', b); y = p.flow(x + 14, y, w - 14, runs, b, lead); p.marks['three'] = y - lead; y += 3.2
    y = p.flow(x, y + 1.5, w, [('[ from ', 'r'), ('sip', 'i'), (', a small taste, + ', 'r'), ('study', 'i'), (', “just ten more minutes” ]', 'r')], 10.6, 12.6, hang=8)
    y = p.flow(x, y + 2.5, w, [('See also ', 'i'), ('cheers', 'b'), (', ', 'r'), ('focus', 'b'), (', ', 'r'), ('one more page', 'b'), ('.', 'r')], 10.6, 12.6)
    p.rule(x, y - 5, x + w); y += 7
    y = p.flow(x, y, w, [('siphon', 'b'), (' /ˈsaɪfən/ ', 'r'), ('noun', 'i'), (' a bent tube that carries a drink from one glass to another, given time and patience.', 'r')], 10.2, 12, hang=8)
    # the reader has been here before
    for i, (a, base, z) in enumerate(_join(p.marks['sip'])): p.stroke([(a + (z - a) * t, base + 2.6 + .7 * np.sin(t * 5 + i)) for t in np.linspace(0, 1, 260)], .85, 3 + i)
    p.note(x + 134, p.marks['three'], 'me, tonight', 13.5, 5)
    p.end = y; return p

def _join(m):
    rows = {}
    for a, y, z in m: r = rows.setdefault(y, [a, z]); r[0], r[1] = min(r[0], a), max(r[1], z)
    return [(a - 1, y, z + 1) for y, (a, z) in sorted(rows.items())]

def right():
    p = Page(); x0, w = 24, 108; p.text(x0, 25, '713', 'r', 9.5); p.text(PW - 22, 25, 'sit', 'b', 9.5, 'rs'); p.rule(x0, 30, PW - 22)
    E = [('sippet', 'ˈsɪpɪt', 'noun', 'a small piece of toast, for dipping in soup.'), ('sir', 'sɜː', 'noun', 'a polite word for a man whose name you have forgotten.'),
         ('siren', 'ˈsaɪrən', 'noun', '1 a loud warning. 2 a voice that calls you away from your work.'), ('sirloin', 'ˈsɜːlɔɪn', 'noun', 'a good cut of beef.'),
         ('sirocco', 'sɪˈrɒkəʊ', 'noun', 'a hot wind that crosses the sea from the desert.'), ('sister', 'ˈsɪstə', 'noun', 'a girl or woman with the same parents, and often the same jumper.'),
         ('sit', 'sɪt', 'verb', 'to rest on a chair, a step or a warm wall; to stay a while.'), ('sitar', 'sɪˈtɑː', 'noun', 'a long-necked string instrument of India.'),
         ('site', 'saɪt', 'noun', 'a place where something is, was or will be.'), ('situate', 'ˈsɪtjueɪt', 'verb', 'to put in a certain place.'),
         ('six', 'sɪks', 'number', 'one more than five; the hour when lamps are lit.'), ('size', 'saɪz', 'noun', 'how big a thing is.'),
         ('sizzle', 'ˈsɪzəl', 'verb', 'to make the sound of butter in a hot pan.'), ('skein', 'skeɪn', 'noun', '1 a loose coil of wool. 2 geese in flight.'),
         ('sketch', 'skɛtʃ', 'noun', 'a quick drawing, made before the light goes.'), ('skill', 'skɪl', 'noun', 'the ability to do a thing well, got by doing it badly first.'),
         ('sky', 'skaɪ', 'noun', 'the space above the roofs.'), ('slate', 'sleɪt', 'noun', '1 a grey stone. 2 a record of what is owed at a bar.'), ('sleep', 'sliːp', 'noun', 'see one more page.'),
         ('sleet', 'sliːt', 'noun', 'rain that has nearly made up its mind.'), ('slipper', 'ˈslɪpə', 'noun', 'a soft shoe for the house.'), ('slow', 'sləʊ', 'adjective', 'taking its time.')]
    x, y = x0, 43
    for h, pr, k, d in E:
        n = y; q = Page.flow(p, 0, -999, w, [(h, 'b'), (f' /{pr}/ ', 'r'), (k, 'i'), (' ' + d, 'r')], 10.2, 12, hang=8) + 999
        if n + q > PH - 12:
            if x > x0: break
            x, y = x0 + w + 10, 43
        y = p.flow(x, y, w, [(h, 'b'), (f' /{pr}/ ', 'r'), (k, 'i'), (' ' + d, 'r')], 10.2, 12, hang=8) + 3
    p.d.rectangle([(x0 + w + 4.8) * Q, 34 * Q, (x0 + w + 5.1) * Q, (PH - 20) * Q], fill=150); return p

if __name__ == '__main__':
    import sys
    a = Image.new('RGB', (PW * Q * 2, PH * Q), (240, 218, 178))
    for i, p in enumerate((left(), right())): a.paste((50, 24, 16), (i * PW * Q, 0), p.print); a.paste((40, 58, 104), (i * PW * Q, 0), p.pen); print(getattr(p, 'end', ''), p.marks.get('head'))
    a.resize((PW * 6, PH * 3), Image.LANCZOS).save(sys.argv[1])

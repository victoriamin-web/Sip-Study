// Draws the drink on the bar: the glass art from the mockups, drained to the
// current level with a gently moving surface, plus toppings and a reflection.
// All coordinates are stage pixels; the canvas covers ORIGIN .. ORIGIN+size.

const ORIGIN = { x: 700, y: 140 };
const CW = 340, CH = 425;

// Interior of each glass: centre x, half-width profile [y, hw] from the top
// of the inside down to the bottom of the liquid, the full surface line, and
// garnish areas that must never be erased.
const GLASSES = {
  lemon: {
    cx: 855, flat: true, full: 262, base: 498, fizz: 1,
    profile: [[232, 61], [476, 54]],
    keep: [[920, 233, 58]], surface: '#ffe58a', deep: '#f2a51f',
    cherry: { x: 790, y: 224, rot: -20 },
    slots: [[806, 214], [840, 208], [780, 226]],
  },
  peach: {
    cx: 855, flat: true, full: 266, base: 498, fizz: 0.4,
    profile: [[232, 61], [476, 54]],
    keep: [[902, 214, 50], [840, 232, 34]], surface: '#f8a860', deep: '#b95420',
    cherry: { x: 788, y: 226, rot: -20 },
    slots: [[790, 220], [770, 234], [812, 210]],
  },
  martini: {
    cx: 876, flat: false, full: 237, base: 515, fizz: 0,
    profile: [[220, 108], [358, 3]],
    keep: [[783, 196, 32], [772, 168, 16]], surface: '#ffbd7a', deep: '#e0662a',
    cherry: { x: 814, y: 184, rot: 14, behind: true }, // next to the cherry already in the art
    slots: [[962, 200], [928, 197], [990, 212]],
  },
  margarita: {
    cx: 845, flat: false, full: 240, base: 515, fizz: 0.3,
    profile: [[228, 100], [250, 98], [270, 92], [285, 82], [298, 64], [306, 50], [315, 45], [335, 40], [350, 29], [360, 12], [364, 2]],
    keep: [[937, 222, 43]], surface: '#f6f0a8', deep: '#d0c45a',
    cherry: { x: 742, y: 225, rot: -20 },
    slots: [[762, 210], [792, 204], [738, 222]],
  },
  pinacolada: {
    cx: 842, flat: false, full: 228, base: 515, fizz: 0,
    profile: [[219, 56], [245, 50], [268, 48], [300, 57], [330, 65], [350, 60], [370, 45], [388, 28], [400, 13], [406, 2]],
    keep: [[838, 204, 22], [822, 172, 20], [898, 190, 48]], surface: '#fff4dc', deep: '#eecb8a',
    cherry: { x: 814, y: 200, rot: -16, behind: true }, // next to the cherry already in the art
    slots: [[795, 208], [772, 222], [866, 200]],
  },
  wine: {
    cx: 856, flat: false, full: 277, base: 515, fizz: 0,
    profile: [[202, 52], [230, 66], [260, 74], [280, 76], [300, 72], [320, 64], [340, 52], [352, 36], [360, 18], [364, 2]],
    keep: [], surface: '#b8343f', deep: '#5c0714',
    cherry: { x: 804, y: 197, rot: -20 },
    slots: [[820, 186], [800, 198], [892, 184]],
  },
};

const TOPPING_IDS = ['cherry', 'cream', 'chocolate', 'icecream', 'berries', 'orange', 'mint', 'flower', 'cinnamon', 'sparkles'];
const FLOAT_ORDER = ['cream', 'icecream', 'chocolate', 'mint', 'flower'];
const RIM = new Set(['cherry', 'berries', 'orange', 'cinnamon']);

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('could not load ' + src));
    im.src = src;
  });
}

function mk(w = CW, h = CH) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export class Bar {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = CW; canvas.height = CH;
    this.ctx = canvas.getContext('2d');
    this.layer = mk(); this.empty = mk(); this.refl = mk();
    this.images = {};
    this.drinkId = 'lemon';
    this.toppings = [];
    this.level = 1;          // 1 = full, 0 = empty
    this.shownLevel = 1;     // eased towards level
    this.moving = false;     // true while sipping: the surface sways
    this.bubbles = [];
    this.ready = this._load();
  }

  async _load() {
    const jobs = [['bg', '/img/main-bg.webp']];
    for (const id of Object.keys(GLASSES)) jobs.push([`glass-${id}`, `/img/glass-${id}.png`]);
    for (const id of TOPPING_IDS) jobs.push([`top-${id}`, `/img/top-${id}.png`]);
    await Promise.all(jobs.map(async ([k, src]) => { this.images[k] = await loadImage(src); }));
    for (const g of Object.values(GLASSES)) g.table = volumeTable(g);
    this.trimmed = {};
    for (const id of TOPPING_IDS) this.trimmed[id] = trim(this.images[`top-${id}`]);
  }

  set({ drinkId, toppings, level, moving }) {
    if (drinkId && drinkId !== this.drinkId) { this.drinkId = drinkId; this.bubbles = []; this.shownLevel = level ?? this.level; }
    if (toppings) this.toppings = toppings;
    if (typeof level === 'number') this.level = Math.min(1, Math.max(0, level));
    if (typeof moving === 'boolean') this.moving = moving;
  }

  frame(t) {
    if (!this.images.bg) return;
    const g = GLASSES[this.drinkId];
    const d = this.level - this.shownLevel;
    this.shownLevel += Math.abs(d) < 0.002 ? d : d * 0.08;
    const f = this.shownLevel;
    const L = this.layer.getContext('2d');
    L.clearRect(0, 0, CW, CH);
    // a cherry tucked behind the one already in the art goes under the glass
    if (g.cherry.behind && this.toppings.includes('cherry')) this._cherry(L, g);
    L.drawImage(this.images[`glass-${this.drinkId}`], 0, 0);

    const surfY = surfaceAt(g, f);
    const wave = this.moving || f < 0.999;
    if (f < 0.999) this._drain(L, g, surfY, t);
    if (g.fizz) this._bubbles(L, g, surfY, t);
    this._toppings(L, g, surfY, t);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, CW, CH);
    this._reflection(ctx, g);
    ctx.drawImage(this.layer, 0, 0);
    return wave;
  }

  // Replace the inside of the glass above the surface with the room behind it.
  _drain(L, g, surfY, t) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const top = g.profile[0][0];
    const hwS = hwAt(g, surfY);
    const ry = g.flat ? 0 : Math.max(1.5, hwS * 0.13);
    const sway = this.moving ? 1 : 0.4;

    const path = new Path2D();
    const steps = [];
    for (let y = top; y <= surfY; y += 2) steps.push(y);
    path.moveTo(g.cx - hwAt(g, top) - ox, top - oy);
    for (const y of steps) path.lineTo(g.cx - hwAt(g, y) - ox, y - oy);
    // the surface edge, left to right
    const n = Math.max(2, Math.round(hwS * 2 / 3));
    const surfPts = [];
    for (let i = 0; i <= n; i++) {
      const x = g.cx - hwS + (2 * hwS * i) / n;
      let y;
      if (g.flat) {
        y = surfY + Math.round(sway * (1.2 * Math.sin(x * 0.11 + t * 1.7) + 0.6 * Math.sin(x * 0.047 - t * 1.1)));
      } else {
        const u = (x - g.cx) / hwS;
        y = surfY - ry * Math.sqrt(Math.max(0, 1 - u * u)) * (1 + 0.06 * sway * Math.sin(t * 1.3 + u * 2));
      }
      surfPts.push([x, y]);
      path.lineTo(x - ox, y - oy);
    }
    for (let i = steps.length - 1; i >= 0; i--) path.lineTo(g.cx + hwAt(g, steps[i]) - ox, steps[i] - oy);
    path.closePath();

    const E = this.empty.getContext('2d');
    E.clearRect(0, 0, CW, CH);
    E.save();
    E.clip(path);
    E.drawImage(this.images.bg, ox, oy, CW, CH, 0, 0, CW, CH);
    E.fillStyle = 'rgba(255, 226, 196, 0.06)';
    E.fillRect(0, 0, CW, CH);
    // glass highlights: a soft streak near the left wall, a thin one on the right
    const hwTop = hwAt(g, top);
    E.fillStyle = 'rgba(255, 240, 220, 0.12)';
    E.fillRect(Math.round(g.cx - hwTop * 0.72 - ox), top - oy, 6, surfY - top);
    E.fillStyle = 'rgba(255, 240, 220, 0.08)';
    E.fillRect(Math.round(g.cx + hwTop * 0.66 - ox), top - oy, 3, surfY - top);
    E.restore();
    // garnish stays
    E.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of g.keep) { E.beginPath(); E.arc(x - ox, y - oy, r, 0, Math.PI * 2); E.fill(); }
    E.globalCompositeOperation = 'source-over';
    L.drawImage(this.empty, 0, 0);

    // the surface itself
    L.save();
    if (g.flat) {
      L.fillStyle = g.surface;
      for (let i = 0; i < surfPts.length - 1; i++) {
        const [x, y] = surfPts[i];
        const w = surfPts[i + 1][0] - x + 0.5;
        L.globalAlpha = 0.85; L.fillRect(x - ox, y - oy, w, 3);
        L.globalAlpha = 0.55; L.fillStyle = '#fffbe8'; L.fillRect(x - ox, y - oy, w, 1);
        L.fillStyle = g.surface;
      }
    } else {
      L.beginPath();
      L.ellipse(g.cx - ox, surfY - oy, hwS, ry, 0, 0, Math.PI * 2);
      L.clip();
      const grd = L.createLinearGradient(0, surfY - ry - oy, 0, surfY + ry - oy);
      grd.addColorStop(0, g.surface); grd.addColorStop(1, g.deep);
      L.globalAlpha = 0.75; L.fillStyle = grd; L.fill();
      L.globalAlpha = 0.8; L.strokeStyle = '#fff2dc'; L.lineWidth = 1.5;
      L.beginPath();
      L.ellipse(g.cx - ox, surfY - oy, hwS - 1, ry - 0.5, 0, Math.PI * 1.08, Math.PI * 1.92);
      L.stroke();
    }
    L.restore();
  }

  _bubbles(L, g, surfY, t) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const bottom = g.profile[g.profile.length - 1][0] - 6;
    if (bottom - surfY < 8) { this.bubbles = []; return; }
    const want = Math.round(14 * g.fizz);
    while (this.bubbles.length < want) {
      this.bubbles.push({ u: Math.random() * 1.6 - 0.8, y: bottom - Math.random() * (bottom - surfY), v: 6 + Math.random() * 10, s: Math.random() < 0.3 ? 3 : 2 });
    }
    const dt = this._lastT ? Math.min(0.1, t - this._lastT) : 0;
    this._lastT = t;
    L.fillStyle = 'rgba(255, 250, 222, 0.7)';
    for (const b of this.bubbles) {
      b.y -= b.v * dt;
      if (b.y < surfY + 3) { b.y = bottom; b.u = Math.random() * 1.6 - 0.8; }
      const x = g.cx + b.u * hwAt(g, b.y) * 0.85 + Math.sin(t * 2 + b.v) * 0.8;
      L.fillRect(Math.round(x - ox), Math.round(b.y - oy), b.s, b.s);
    }
  }

  _toppings(L, g, surfY, t) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const sel = this.toppings;
    const img = id => this.images[`top-${id}`];
    // floaters ride the surface
    const floats = FLOAT_ORDER.filter(id => sel.includes(id));
    const hwS = Math.max(14, hwAt(g, surfY));
    let top = surfY; // where the next floater rests
    if (floats.includes('cream')) {
      // the cream covers the whole surface, wall to wall
      const c = this.trimmed.cream;
      const w = hwS * 2 + 4;
      const h = Math.min(w * c.h / c.w, 30 + w * 0.3);
      const sink = g.flat ? 4 : Math.max(2, hwS * 0.1);
      const y = surfY + sink - h;
      L.drawImage(c.img, Math.round(g.cx - w / 2 - ox), Math.round(y - oy), Math.round(w), Math.round(h));
      top = y + h * 0.18;
    }
    const others = floats.filter(id => id !== 'cream');
    others.forEach((id, i) => {
      const t = this.trimmed[id];
      const w = Math.min(54, Math.max(22, hwS * (id === 'icecream' ? 1.1 : 0.8)));
      const h = w * t.h / t.w;
      const side = id === 'icecream' ? 0 : [-0.38, 0.38, 0][i % 3];
      const x = g.cx + side * hwS;
      const y = top - h * (top === surfY ? 0.6 : 0.75);
      L.drawImage(t.img, Math.round(x - w / 2 - ox), Math.round(y - oy), Math.round(w), Math.round(h));
    });
    // rim garnish
    if (sel.includes('cherry') && !g.cherry.behind) this._cherry(L, g);
    let r = sel.includes('cherry') && !g.cherry.behind ? 1 : 0; // slot 0 is near the cherry
    for (const id of sel) {
      if (!RIM.has(id) || id === 'cherry') continue;
      const [x, y] = g.slots[r++ % g.slots.length];
      const w = 44;
      L.drawImage(img(id), x - w / 2 - ox, y - w / 2 - oy, w, w);
    }
    // sparkles twinkle around the glass
    if (sel.includes('sparkles')) {
      const spots = [[g.cx - 92, 250, 0], [g.cx + 96, 318, 2.1], [g.cx - 70, 400, 4.2], [g.cx + 74, 440, 1.3]];
      for (const [x, y, ph] of spots) {
        const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.4 + ph));
        const w = 30 + 6 * a;
        L.globalAlpha = a;
        L.drawImage(img('sparkles'), x - w / 2 - ox, y - w / 2 - oy, w, w);
      }
      L.globalAlpha = 1;
    }
  }

  // A cherry planted on the rim: (x, y) is the middle of the cherry itself.
  _cherry(L, g) {
    const c = this.trimmed.cherry;
    const h = 96, w = h * c.w / c.h;
    L.save();
    L.translate(g.cherry.x - ORIGIN.x, g.cherry.y - ORIGIN.y);
    L.rotate(g.cherry.rot * Math.PI / 180);
    L.drawImage(c.img, -w * 0.42, -h * 0.73, w, h);
    L.restore();
  }

  // Soft mirror image on the polished table.
  _reflection(ctx, g) {
    const by = g.base - ORIGIN.y;
    const R = this.refl.getContext('2d');
    R.clearRect(0, 0, CW, CH);
    R.save();
    R.translate(0, by);
    R.scale(1, -0.55);
    R.translate(0, -by);
    R.drawImage(this.layer, 0, 0);
    R.restore();
    R.globalCompositeOperation = 'destination-in';
    const grd = R.createLinearGradient(0, by, 0, by + 58);
    grd.addColorStop(0, 'rgba(0,0,0,0.5)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    R.fillStyle = grd;
    R.fillRect(0, by, CW, 60);
    R.globalCompositeOperation = 'source-over';
    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(1.2px)';
    ctx.drawImage(this.refl, 0, 2);
    ctx.restore();
  }
}

// Crop a sprite to its visible pixels.
function trim(img) {
  const c = mk(img.width, img.height), x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
    if (d[(y * c.width + i) * 4 + 3] > 40) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return { img, w: img.width, h: img.height };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = mk(w, h);
  out.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return { img: out, w, h };
}

function hwAt(g, y) {
  const p = g.profile;
  if (y <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (y <= p[i][0]) {
      const [y0, h0] = p[i - 1], [y1, h1] = p[i];
      return h0 + (h1 - h0) * (y - y0) / (y1 - y0);
    }
  }
  return p[p.length - 1][1];
}

// Cumulative volume from the bottom up, treating the glass as round.
function volumeTable(g) {
  const bottom = g.profile[g.profile.length - 1][0];
  const rows = [];
  let v = 0;
  for (let y = bottom; y >= g.full; y--) { v += hwAt(g, y) ** 2; rows.push([y, v]); }
  return { rows, total: v };
}

function surfaceAt(g, f) {
  const { rows, total } = g.table;
  const want = f * total;
  for (const [y, v] of rows) if (v >= want) return y;
  return g.full;
}

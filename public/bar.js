// Draws the drink on the bar: the glass art from the mockups, drained to the
// current level with a gently moving surface, plus toppings and a reflection.
// All coordinates are stage pixels; the canvas covers ORIGIN .. ORIGIN+size.

const ORIGIN = { x: 700, y: 80 };
const CW = 340, CH = 485;
const SPRITE = { x: 700, y: 140 }; // where the glass images were cut from

// Interior of each glass: centre x, half-width profile [y, hw] from the top
// of the inside down to the bottom of the liquid, the full surface line, and
// garnish areas that must never be erased.
export const GLASSES = {
  lemon: {
    cx: 855, flat: true, full: 266, base: 498, fizz: 1,
    profile: [[232, 61], [476, 54]],
    keep: [], // the lemon wheel is drawn over the drink (parts.json)
    surface: '#ffe58a', deep: '#f2a51f',
    cherry: { x: 790, y: 224, rot: -20 },
    right: { behind: true, cinnamon: [994, 186, 60, -18], orange: [988, 232, 64, 18], mint: [866, 200, 48, -12], flower: [958, 168, 38, 0] },
  },
  peach: {
    cx: 855, flat: true, full: 266, base: 498, fizz: 0.4,
    profile: [[232, 61], [476, 54]],
    keep: [], // the peach wedge is drawn over the drink, the mint sinks (parts.json)
    mintInDrink: true, // the mint topping goes into the tea with the sprig already there
    surface: '#f8a860', deep: '#b95420',
    cherry: { x: 788, y: 226, rot: -20 },
    right: { behind: true, cinnamon: [942, 180, 64, -8], orange: [984, 236, 64, 18], mint: [872, 198, 46, 10], flower: [964, 182, 38, 0] },
  },
  martini: {
    cx: 876, flat: false, full: 237, base: 515, fizz: 0,
    profile: [[220, 108], [358, 3]],
    keep: [], surface: '#ffbd7a', deep: '#e0662a', // the art's cherry is drawn over the drink (parts.json)
    noWall: { L: [220, 249] }, // the cherry hides the left wall here; use the reading below it
    cherry: { x: 814, y: 184, rot: 14, behind: true }, // next to the cherry already in the art
    right: { behind: false, cinnamon: [974, 194, 72, -6], orange: [1002, 214, 70, 20], mint: [956, 210, 54, -10], flower: [1016, 184, 40, 0] },
  },
  margarita: {
    cx: 845, flat: false, full: 240, base: 515, fizz: 0.3,
    profile: [[228, 98], [250, 94], [265, 86], [278, 72], [288, 58], [296, 46], [304, 41], [320, 39], [335, 34], [350, 24], [358, 11], [362, 2]],
    keep: [], surface: '#f6f0a8', deep: '#d0c45a',
    // the salted rim is an oval; its front half passes in front of the drink and the lime
    rim: { cx: 845.5, cy: 240, rx: 112.5, ry: 27 },
    lime: { x: 948, y: 224, r: 47 }, // the lime wheel sitting in the rim, behind its front edge
    cherry: { x: 742, y: 225, rot: -20 },
    right: { behind: true, cinnamon: [998, 196, 58, -18], orange: [996, 244, 60, 18], mint: [893, 198, 48, -12], flower: [982, 172, 38, 0] },
  },
  pinacolada: {
    cx: 842, flat: false, full: 228, base: 515, fizz: 0,
    profile: [[219, 56], [245, 50], [268, 48], [300, 57], [330, 65], [350, 60], [370, 45], [388, 28], [400, 13], [406, 2]],
    keep: [], surface: '#fff4dc', deep: '#eecb8a', // the cherry and pineapple are drawn over the drink (parts.json)
    noWall: { R: [219, 264] }, // the pineapple hides the right wall here; use the reading below it
    cherry: { x: 814, y: 200, rot: -16, behind: true }, // next to the cherry already in the art
    right: { behind: true, cinnamon: [946, 168, 62, -8], orange: [952, 236, 60, 18], mint: [866, 214, 44, 0, 'front'], flower: [964, 198, 38, 0] },
  },
  wine: {
    cx: 856, flat: false, full: 277, base: 515, fizz: 0,
    profile: [[202, 52], [230, 66], [260, 74], [280, 76], [300, 72], [320, 64], [340, 52], [352, 36], [360, 18], [364, 2]],
    keep: [], surface: '#b8343f', deep: '#5c0714',
    cherry: { x: 804, y: 197, rot: -20 },
    right: { behind: false, cinnamon: [894, 176, 70, -6], orange: [916, 196, 68, 20], mint: [876, 192, 52, -10], flower: [934, 168, 40, 0] },
  },
};

const TOPPING_IDS = ['cherry', 'chocolate', 'icecream', 'berries', 'orange', 'mint', 'flower', 'cinnamon', 'sparkles'];
const RIGHT_ORDER = ['cinnamon', 'orange', 'mint', 'flower']; // back to front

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
    // ice and peach slices lifted out of the glass art (see tools/build-assets.py)
    this.parts = await fetch('/img/parts.json').then(r => r.json());
    await Promise.all(Object.values(this.parts).flat().map(async p => { p.img = await loadImage(p.src); }));
    for (const [id, g] of Object.entries(GLASSES)) {
      g.bottom = g.profile[g.profile.length - 1][0];
      // toppings come to rest where the glass is still wide enough to hold them
      g.restY = g.bottom - 2;
      for (let y = g.bottom; y > g.full; y--) if (hwAt(g, y) >= 24) { g.restY = y; break; }
      g.inside = insidePath(g);
      g.walls = findWalls(g, this.images[`glass-${id}`]);
      if (g.rim) Object.assign(g, rimShapes(g));
    }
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
    // garnish tucked behind garnish already in the art goes under the glass
    if (g.cherry.behind && this.toppings.includes('cherry')) this._cherry(L, g);
    if (g.right.behind) this._rightGarnish(L, g, false);
    L.drawImage(this.images[`glass-${this.drinkId}`], SPRITE.x - ORIGIN.x, SPRITE.y - ORIGIN.y);

    const surfY = surfaceAt(g, f);
    this._drain(L, g, surfY, t, f); // the surface always sways, even when full
    this._parts(L, g, surfY, t, f);
    if (g.fizz) this._bubbles(L, g, surfY, t);
    for (const p of this.parts?.[this.drinkId] || []) { // rim garnish painted in the art
      if (p.kind === 'garnish') L.drawImage(p.img, p.x - ORIGIN.x, p.y - ORIGIN.y);
    }
    this._toppings(L, g, surfY, t, f);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, CW, CH);
    if (this.toppings.includes('sparkles')) this._sparkles(ctx, g, t, f);
    this._reflection(ctx, g);
    ctx.drawImage(this.layer, 0, 0);
  }

  // Ice rides the surface and melts away; peach slices and the mint sprig sink
  // with the drink and settle at the bottom when it is finished. All of it is
  // drawn on whole pixels without smoothing, so it stays as crisp as the art,
  // and lines up exactly with the art when the drink is full.
  _parts(L, g, surfY, t, f) {
    const list = this.parts?.[this.drinkId] || [];
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const drop = surfY - (g.full + 1);           // how far the surface has come down
    const still = Math.min(1, (1 - f) / 0.08);   // no bobbing while it matches the art
    L.save();
    L.imageSmoothingEnabled = false;
    // 1. ice, under everything else in the drink
    L.save();
    L.clip(g.inside);
    for (const p of list) {
      if (p.kind !== 'ice') continue;
      const a = Math.min(1, f / 0.12);
      if (a <= 0) continue;
      const fit = Math.min(1, hwAt(g, surfY) / hwAt(g, g.full));
      const s = (0.45 + 0.55 * f) * fit;
      const bob = Math.round(Math.sin(t * 0.8) * 1.2 * still);
      L.globalAlpha = a;
      L.drawImage(p.img, Math.round(g.cx + (p.x - g.cx) * s - ox), Math.round(surfY - 1 + bob + (p.y - g.full) * s - oy),
        Math.round(p.w * s), Math.round(p.h * s));
      L.globalAlpha = 1;
    }
    L.restore();
    // 2. peach slices
    let fruit = 0;
    L.save();
    L.clip(g.inside);
    for (const p of list) {
      if (p.kind !== 'peach') continue;
      const i = fruit++;
      const ocx = p.x + p.w / 2, ocy = p.y + p.h / 2;
      // lying on its side at the bottom: the big slice tips over, the small one rolls
      const rot = (i ? 38 : 70) * Math.PI / 180;
      const halfH = (p.w * Math.abs(Math.sin(rot)) + p.h * Math.abs(Math.cos(rot))) / 2 * 0.86;
      const restCy = g.bottom - halfH * 0.62;
      const restCx = g.cx + (i ? 12 : -26);
      const yc = Math.min(Math.max(ocy, surfY + p.h * 0.5 + 3), restCy);
      const k = restCy > ocy ? Math.min(1, Math.max(0, (yc - ocy) / (restCy - ocy))) : 1;
      const e = smoothstep(0.55, 1, k);
      const x = ocx + (restCx - ocx) * e + Math.sin(t * 0.6 + i * 2) * 1.2 * (1 - e) * still;
      if (e === 0) { // upright: plain copy at whole pixels
        L.drawImage(p.img, Math.round(x - p.w / 2 - ox), Math.round(yc - p.h / 2 - oy));
        continue;
      }
      L.save();
      L.translate(Math.round(x - ox), Math.round(yc - oy));
      L.rotate(rot * e);
      L.scale(1, 1 - 0.14 * e);
      L.drawImage(p.img, -Math.round(p.w / 2), -Math.round(p.h / 2));
      L.restore();
    }
    L.restore();
    // 3. mint: the sprig in the art, plus the mint topping when it goes in the drink
    for (const p of list) {
      if (p.kind === 'mint') this._sinkMint(L, g, p.img, p.x, p.y, p.w, p.h, drop, t, 0);
    }
    if (g.mintInDrink && this.toppings.includes('mint')) {
      const tr = this.trimmed.mint, w = 50, h = Math.round(w * tr.h / tr.w);
      this._sinkMint(L, g, tr.img, g.cx + 4, g.full - h + 10, w, h, drop, t, 1);
    }
    L.restore();
  }

  // A mint sprig floating on the drink: it goes down with the surface and
  // ends up lying on the bottom of the glass.
  _sinkMint(L, g, img, x, y, w, h, drop, t, i) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const restY = g.bottom - h * 0.78 - i * 4;       // top of the sprig when it lies at the bottom
    // it stood on the ice above the tea; once the tea goes down it settles onto the surface
    const gap = Math.max(0, g.full + 2 - (y + h));
    const yy = Math.min(y + Math.max(0, drop) + gap * Math.min(1, Math.max(0, drop) / 24), restY);
    const k = restY > y ? Math.min(1, Math.max(0, (yy - y) / (restY - y))) : 1;
    const e = smoothstep(0.7, 1, k);                  // tips over in the last stretch
    const restX = g.cx + (i ? 18 : -14) - w / 2;
    const xx = x + (restX - x) * e + (drop > 0 ? Math.sin(t * 0.7 + i) * 1.2 * (1 - e) : 0);
    if (e === 0) { L.drawImage(img, Math.round(xx - ox), Math.round(yy - oy), w, h); return; }
    L.save();
    L.translate(Math.round(xx + w / 2 - ox), Math.round(yy + h / 2 - oy));
    L.rotate((i ? 0.5 : -0.35) * e);
    L.scale(1, 1 - 0.2 * e);
    L.drawImage(img, -Math.round(w / 2), -Math.round(h / 2), w, h);
    L.restore();
  }

  // Replace the inside of the glass above the surface with the room behind it.
  _drain(L, g, level, t, f) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const top = g.profile[0][0];
    // cut a hair below the art's own surface so the sway never shows a gap
    const surfY = level + 1;
    // the drink empties right up to the glass walls found in the art
    const wl = (y) => wallX(g, y, -1), wr = (y) => wallX(g, y, 1);
    const sx = (wl(surfY) + wr(surfY)) / 2, hwS = (wr(surfY) - wl(surfY)) / 2;
    // the surface is an oval seen from just above, gently tilting
    const ry = Math.max(1.5, hwS * 0.13) * (1 + 0.05 * Math.sin(t * 1.1));
    const tilt = Math.min(2.5, hwS * 0.035) * Math.sin(t * 0.9);

    const path = new Path2D();
    const steps = [];
    for (let y = top; y <= surfY; y += 2) steps.push(y);
    path.moveTo(wl(top) - ox, top - oy);
    for (const y of steps) path.lineTo(wl(y) - ox, y - oy);
    // the surface edge, left to right
    const n = Math.max(2, Math.round(hwS * 2 / 3));
    const surfPts = [];
    for (let i = 0; i <= n; i++) {
      const x = sx - hwS + (2 * hwS * i) / n;
      const u = (x - sx) / hwS;
      const y = surfY - ry * Math.sqrt(Math.max(0, 1 - u * u)) + tilt * u;
      surfPts.push([x, y]);
      path.lineTo(x - ox, y - oy);
    }
    for (let i = steps.length - 1; i >= 0; i--) path.lineTo(wr(steps[i]) - ox, steps[i] - oy);
    path.closePath();

    const E = this.empty.getContext('2d');
    E.clearRect(0, 0, CW, CH);
    E.save();
    E.clip(path);
    E.drawImage(this.images.bg, ox, oy, CW, CH, 0, 0, CW, CH);
    // toppings tucked behind the glass show through where it is now empty
    if (g.cherry.behind && this.toppings.includes('cherry')) this._cherry(E, g);
    if (g.right.behind) this._rightGarnish(E, g, false);
    E.fillStyle = 'rgba(255, 226, 196, 0.06)';
    E.fillRect(0, 0, CW, CH);
    // glass highlights: a soft streak near the left wall, a thin one on the right
    const hwTop = hwAt(g, top);
    E.fillStyle = 'rgba(255, 240, 220, 0.12)';
    E.fillRect(Math.round(g.cx - hwTop * 0.72 - ox), top - oy, 6, surfY - top);
    E.fillStyle = 'rgba(255, 240, 220, 0.08)';
    E.fillRect(Math.round(g.cx + hwTop * 0.66 - ox), top - oy, 3, surfY - top);
    E.restore();
    // the part of a lime wheel the drink hid comes back, seen through the glass:
    // rebuilt from the opposite side of the wheel, which looks the same
    if (g.limeHidden) {
      E.save();
      E.clip(path);
      E.clip(g.limeHidden);
      E.globalAlpha = 0.85;
      E.translate(g.lime.x - ox, g.lime.y - oy);
      E.rotate(Math.PI);
      E.drawImage(this.images[`glass-${this.drinkId}`], SPRITE.x - g.lime.x, SPRITE.y - g.lime.y);
      E.restore();
    }
    // garnish stays
    E.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of g.keep) { E.beginPath(); E.arc(x - ox, y - oy, r, 0, Math.PI * 2); E.fill(); }
    if (g.keepShape) E.fill(g.keepShape);
    if (g.keepMask) E.drawImage(g.keepMask, 0, 0);
    E.globalCompositeOperation = 'source-over';
    L.drawImage(this.empty, 0, 0);

    // the surface itself, fading out with the last sip
    L.save();
    const last = smoothstep(0, 0.02, f);
    // straight glasses show only the painted surface when full; ours fades in as it drops
    const shown = Math.min(1, (1 - f) / 0.06);
    {
      // the surface ellipse, sheared by the tilt
      L.translate(sx - ox, surfY - oy);
      L.transform(1, tilt / hwS, 0, 1, 0, 0);
      L.beginPath();
      L.ellipse(0, 0, hwS, ry, 0, 0, Math.PI * 2);
      L.clip();
      const grd = L.createLinearGradient(0, -ry, 0, ry);
      grd.addColorStop(0, g.surface); grd.addColorStop(1, g.deep);
      // when full, let the painted surface show through
      L.globalAlpha = ((g.flat ? 0 : 0.3) + 0.45 * shown) * last;
      L.fillStyle = grd; L.fill();
      L.globalAlpha = 0.8 * last * (g.flat ? shown : 1); L.strokeStyle = '#fff2dc'; L.lineWidth = 1.5;
      L.beginPath();
      L.ellipse(0, 0, hwS - 1, ry - 0.5, 0, Math.PI * 1.08, Math.PI * 1.92);
      L.stroke();
    }
    L.restore();
    // the front of the rim stays in front of the drink
    if (g.rimFront) {
      L.save();
      L.clip(g.rimFront);
      L.drawImage(this.images[`glass-${this.drinkId}`], SPRITE.x - ox, SPRITE.y - oy);
      L.restore();
    }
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

  _toppings(L, g, liquidY, t, f) {
    const ox = ORIGIN.x, oy = ORIGIN.y;
    const sel = this.toppings;
    // things in the drink go down with it, then stay clustered where they land
    const surfY = Math.min(liquidY, g.restY);
    const hwS = Math.max(14, hwAt(g, surfY));
    const sink = g.flat ? 4 : Math.max(2, hwS * 0.1);
    const draw = (id, x, y, w, h) => {
      L.imageSmoothingEnabled = w < this.trimmed[id].w * 1.4; // big ones stay pixel-crisp like the glass art
      L.drawImage(this.trimmed[id].img, Math.round(x - w / 2 - ox), Math.round(y - oy), Math.round(w), Math.round(h));
      L.imageSmoothingEnabled = true;
    };

    // Ice cream covers the surface from wall to wall; chocolate and berries sit on it.
    // It melts over the last part of the drink: the scoop slumps into a creamy
    // pool that thins out and is gone by the last sip.
    let below = null; // { y, h, w, full } of the layer underneath; full = its unmelted height
    if (sel.includes('icecream')) {
      const tr = this.trimmed.icecream;
      const w = hwS * 2 + 4;
      const full = Math.min(w * tr.h / tr.w, 24 + w * 0.24);
      const base = surfY + sink;
      const solid = smoothstep(0.03, 0.3, f);  // 1 = whole scoop, 0 = fully slumped
      const left = smoothstep(0, 0.08, f);     // what's left of the melt at the very end
      const h = full * (0.12 + 0.88 * solid) * left;
      this._meltPool(L, g, tr, base, w, solid, left);
      const lift = Math.round(h * 0.4 * solid); // extra height for a rounder top; flattens as it melts
      if (h > 0.5) {
        const sw = w * (1 + 0.06 * (1 - solid));
        L.globalAlpha = left;
        L.drawImage(this._roundTop(tr, sw, h, lift), Math.round(g.cx - sw / 2 - ox), Math.round(base - h - lift - oy));
        L.globalAlpha = 1;
      }
      below = { y: base - h - lift, h: h + lift, w, full };
    }
    if (sel.includes('chocolate')) {
      const tr = this.trimmed.chocolate;
      let w, h, y;
      if (below) { // flakes scattered over the top of the dome
        w = below.w * 0.72; h = Math.min(w * tr.h / tr.w, below.full * 0.42);
        y = below.y + below.h * 0.4 - h;
        draw('chocolate', g.cx, y, w, h);
      } else {     // flakes scattered across the surface, wall to wall
        w = hwS * 2 + 4;
        const n = Math.max(1, Math.round(w / 46));
        const pw = Math.min(w, (w / n) * 1.25), ph = Math.min(pw * tr.h / tr.w * 0.75, 28);
        h = ph; y = surfY + sink * 0.6 - ph;
        for (let i = 0; i < n; i++) {
          const x = g.cx - w / 2 + (w / n) * (i + 0.5);
          draw('chocolate', x, y + (i % 2 ? 2 : -1), pw, ph);
        }
      }
      below = { y, h, w, full: h };
    }
    // Berries nestle into the top of whatever is there, or bob half-sunk in the drink.
    if (sel.includes('berries')) {
      const tr = this.trimmed.berries;
      const w = Math.min(58, Math.max(28, hwS * 0.9)), h = w * tr.h / tr.w;
      const x = g.cx - hwS * 0.06;
      if (below) {
        draw('berries', x, below.y + h * 0.45 - h, w, h);
      } else {
        const y = surfY + h * 0.32 - h;
        L.save();
        L.beginPath(); L.rect(0, 0, CW, liquidY - oy); L.clip();
        draw('berries', x, y, w, h);
        L.restore();
        L.save(); // the part under the surface, seen through the drink
        L.beginPath(); L.rect(0, liquidY - oy, CW, CH); L.clip();
        L.globalAlpha = 0.35;
        draw('berries', x, y, w, h);
        L.restore();
      }
    }
    // rim garnish in front of the glass
    if (sel.includes('cherry') && !g.cherry.behind) this._cherry(L, g);
    this._rightGarnish(L, g, true);
  }

  // The ice cream sprite at w x h, with its top reshaped into a round dome:
  // each column above the shoulder is stretched up to an elliptical outline,
  // so the scoop rises `lift` px higher in the middle. The base is untouched.
  _roundTop(tr, w, h, lift) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const key = `${w}x${h}x${lift}`;
    if (this._roundKey === key) return this._roundImg;
    const src = mk(w, h), sx = src.getContext('2d');
    sx.imageSmoothingEnabled = w < tr.w * 1.4; // same pixel-crisp rule as the other toppings
    sx.drawImage(tr.img, 0, 0, w, h);
    const out = mk(w, h + lift), ox2 = out.getContext('2d');
    if (lift < 1) { ox2.drawImage(src, 0, 0); this._roundKey = key; this._roundImg = out; return out; }
    const a = sx.getImageData(0, 0, w, h).data, o = ox2.createImageData(w, h + lift), d = o.data;
    const shoulder = Math.round(h * 0.62), cx = (w - 1) / 2, rw = w * 0.46;
    for (let x = 0; x < w; x++) {
      let top = 0; // first visible row in this column
      while (top < h && a[(top * w + x) * 4 + 3] < 40) top++;
      const u = (x - cx) / rw;
      // where the top of this column should be, measured in the output (shifted down by lift)
      let want = top + lift;
      if (Math.abs(u) < 1 && top < shoulder) want = Math.round(shoulder + lift - (shoulder + lift) * Math.sqrt(1 - u * u));
      for (let y = 0; y < h + lift; y++) {
        let sy; // which source row lands here
        if (y >= shoulder + lift) sy = y - lift;
        else if (y < want) continue;
        else sy = Math.round(top + (y - want) * (shoulder - top) / Math.max(1, shoulder + lift - want));
        const si = (Math.min(h - 1, sy) * w + x) * 4, di = (y * w + x) * 4;
        d[di] = a[si]; d[di + 1] = a[si + 1]; d[di + 2] = a[si + 2]; d[di + 3] = a[si + 3];
      }
    }
    ox2.putImageData(o, 0, 0);
    this._roundKey = key; this._roundImg = out;
    return out;
  }

  // The melted part of the ice cream: a pale pool spreading across the
  // surface, kept inside the glass.
  _meltPool(L, g, tr, y, w, solid, left) {
    const a = (1 - solid) * left;
    if (a <= 0.01) return;
    const [r, gr, b] = tr.rgb;
    const rx = Math.min(w / 2 + 2, hwAt(g, y) + 2), ry = 2 + 4 * (1 - solid);
    L.save();
    L.clip(g.inside);
    L.globalAlpha = 0.85 * a;
    const grad = L.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, `rgb(${r},${gr},${b})`);
    grad.addColorStop(0.75, `rgba(${r},${gr},${b},0.8)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    L.translate(g.cx - ORIGIN.x, y - ry * 0.4 - ORIGIN.y);
    L.scale(rx, ry);
    L.fillStyle = grad;
    L.beginPath(); L.arc(0, 0, 1, 0, Math.PI * 2); L.fill();
    L.restore();
  }

  // Orange, mint, blossom and cinnamon gather on the right of the rim.
  // front = true draws the pieces in front of the glass, false the tucked-behind ones.
  _rightGarnish(L, g, front) {
    for (const id of RIGHT_ORDER) {
      if (!this.toppings.includes(id)) continue;
      if (id === 'mint' && g.mintInDrink) continue;
      const [x, y, w, rot, place] = g.right[id];
      const isFront = place === 'front' || !g.right.behind;
      if (isFront !== front) continue;
      const tr = this.trimmed[id], h = w * tr.h / tr.w;
      L.save();
      L.translate(x - ORIGIN.x, y - ORIGIN.y);
      L.rotate(rot * Math.PI / 180);
      L.drawImage(tr.img, -w / 2, -h / 2, w, h);
      L.restore();
    }
  }

  // Sparkles shimmer in the background around the drink.
  _sparkles(ctx, g, t, f) {
    const fade = smoothstep(0.02, 0.22, f); // fades out as the drink runs low, gone when done
    if (fade <= 0) return;
    const tr = this.trimmed.sparkles;
    const spots = [[-122, 196, 0], [-136, 300, 2.2], [-108, 410, 4.1], [122, 296, 1.1], [136, 392, 3.3], [100, 462, 5.2], [-70, 150, 2.8]];
    for (const [dx, y, ph] of spots) {
      const k = 0.5 + 0.5 * Math.sin(t * 1.3 + ph);
      const w = 26 + 16 * k, h = w * tr.h / tr.w;
      const drift = Math.sin(t * 0.4 + ph) * 3;
      ctx.globalAlpha = (0.2 + 0.6 * k) * fade;
      ctx.drawImage(tr.img, Math.round(g.cx + dx - w / 2 - ORIGIN.x), Math.round(y + drift - h / 2 - ORIGIN.y), Math.round(w), Math.round(h));
    }
    ctx.globalAlpha = 1;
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

function smoothstep(a, b, x) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// The inside of a glass, top to bottom, in canvas coordinates.
function insidePath(g) {
  const p = new Path2D();
  const top = g.profile[0][0] - 30, bottom = g.profile[g.profile.length - 1][0];
  p.moveTo(g.cx - hwAt(g, top) - ORIGIN.x, top - ORIGIN.y);
  for (let y = top; y <= bottom; y += 2) p.lineTo(g.cx - hwAt(g, y) - ORIGIN.x, y - ORIGIN.y);
  for (let y = bottom; y >= top; y -= 2) p.lineTo(g.cx + hwAt(g, y) - ORIGIN.x, y - ORIGIN.y);
  p.closePath();
  return p;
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
  // average colour of the opaque pixels (used for the melted ice cream)
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
  const rgb = n ? [sr / n, sg / n, sb / n].map(Math.round) : [240, 225, 200];
  if (x1 < 0) return { img, w: img.width, h: img.height, rgb };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, out = mk(w, h);
  out.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return { img: out, w, h, rgb };
}

// The inside edge of the glass walls, read from the glass art: for each row,
// the outer edge of the glass (its opaque outline) plus the wall's own
// thickness. Searched only near the traced profile, so garnish is ignored.
const WALL = 6; // px from the outer edge of the outline to the drink
function findWalls(g, sprite) {
  const c = mk(sprite.width, sprite.height), x = c.getContext('2d');
  x.drawImage(sprite, 0, 0);
  const a = x.getImageData(0, 0, c.width, c.height).data, W = c.width;
  const top = g.profile[0][0], bottom = g.bottom, n = bottom - top + 1;
  const opaque = (sx, sy) => sx >= 0 && sx < W && sy >= 0 && sy < c.height && a[(sy * W + sx) * 4 + 3] > 128;
  // the first step from clear to glass, coming in from outside; a window that
  // starts inside garnish only counts once it has passed through clear
  const edgeIn = (from, to, sy) => {
    const dir = Math.sign(to - from);
    let clear = false;
    for (let sx = from; sx !== to + dir; sx += dir) {
      if (!opaque(sx, sy)) clear = true;
      else if (clear) return sx;
    }
    return null;
  };
  // how far the wall sits outside the traced profile on each side, per row (null = unreadable)
  const DL = [], DR = [];
  for (let i = 0; i < n; i++) {
    const y = top + i, sy = y - SPRITE.y, hw = hwAt(g, y);
    const hl = Math.round(g.cx - hw - SPRITE.x), hr = Math.round(g.cx + hw - SPRITE.x);
    const l = edgeIn(hl - 44, hl + 4, sy), r = edgeIn(hr + 44, hr - 4, sy);
    // rows where garnish hides the wall count as unreadable
    const hidden = (side) => g.noWall?.[side] && y >= g.noWall[side][0] && y <= g.noWall[side][1];
    DL.push(l === null || hidden('L') ? null : (g.cx - hw) - (l + WALL + SPRITE.x));
    DR.push(r === null || hidden('R') ? null : (r - WALL + SPRITE.x + 1) - (g.cx + hw));
  }
  const median = (v) => { const s = v.filter(x => x !== null).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : null; };
  const settle = (D) => {
    // straight-sided glasses: one offset for the whole wall; curved ones: a running median
    const out = g.flat ? D.map(() => median(D)) : D.map((_, i) => median(D.slice(Math.max(0, i - 4), i + 5)));
    for (let i = 0; i < n; i++) if (out[i] === null) { // unreadable: take the nearest reading
      for (let k = 1; k < n; k++) {
        if (i + k < n && out[i + k] !== null) { out[i] = out[i + k]; break; }
        if (i - k >= 0 && out[i - k] !== null) { out[i] = out[i - k]; break; }
      }
    }
    return out.map(v => v ?? 0);
  };
  const dL = settle(DL), dR = settle(DR);
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { const hw = hwAt(g, top + i); L[i] = g.cx - hw - dL[i]; R[i] = g.cx + hw + dR[i]; }
  return { top, L, R };
}

// Shapes for a glass with an oval rim (see GLASSES.margarita):
// rimFront: the front half of the salted rim band, kept and drawn over the drink;
// keepShape: what the drain must not erase (the rim band and the visible lime);
// limeHidden: the part of the lime wheel behind the front of the rim, below it.
function rimShapes(g) {
  const { cx, cy, rx, ry } = g.rim, ox = ORIGIN.x, oy = ORIGIN.y;
  const edge = (a, b, from, to) => { // points along the lower half of an ellipse
    const pts = [];
    for (let i = 0; i <= 48; i++) { const t = from + (to - from) * i / 48; pts.push([cx + a * Math.cos(t) - ox, cy + b * Math.sin(t) - oy]); }
    return pts;
  };
  const rimFront = new Path2D();
  const outer = edge(rx + 4, ry + 7, -0.25, Math.PI + 0.25), inner = edge(rx - 10, ry - 5, Math.PI + 0.25, -0.25);
  [...outer, ...inner].forEach(([x, y], i) => i ? rimFront.lineTo(x, y) : rimFront.moveTo(x, y));
  rimFront.closePath();
  const keepShape = new Path2D();
  keepShape.addPath(rimFront);
  let limeHidden = null;
  if (g.lime) {
    const { x, y, r } = g.lime;
    // the lime above the front rim: its circle, cut along the rim's inner edge
    const above = new Path2D();
    const pts = edge(rx - 10, ry - 5, -0.25, Math.PI + 0.25);
    above.moveTo(0, 0); above.lineTo(CW, 0); above.lineTo(CW, pts[0][1]);
    for (const [px, py] of pts) above.lineTo(px, py);
    above.lineTo(0, pts[pts.length - 1][1]); above.closePath();
    const c = mk(), k = c.getContext('2d'); // keepShape must be a single path, so rasterise it
    k.fillStyle = '#000';
    k.save(); k.clip(above); k.beginPath(); k.arc(x - ox, y - oy, r, 0, Math.PI * 2); k.fill(); k.restore();
    k.fill(rimFront);
    limeHidden = new Path2D();
    limeHidden.arc(x - ox, y - oy, r, 0, Math.PI * 2);
    return { rimFront, keepShape: null, keepMask: c, limeHidden };
  }
  return { rimFront, keepShape, limeHidden };
}

function wallX(g, y, side) {
  const w = g.walls;
  if (!w) return g.cx + side * hwAt(g, y);
  const i = Math.min(w.L.length - 1, Math.max(0, Math.round(y - w.top)));
  return side < 0 ? w.L[i] : w.R[i];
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

// Specks of light over the blurry bar on the welcome page. Each one wanders slowly
// around its own spot and twinkles in its own time.

const COLORS = ['255,172,88', '255,152,72', '255,190,116', '255,142,92'];
const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

/** One light, drawn once and reused: a soft disc in its own glow (large ones are a touch paler in the middle). */
function sprite(rgb, r, soft, halo, middle) {
  const R = r * 3 + 8, s = document.createElement('canvas'); s.width = s.height = Math.ceil(R * 2);
  const c = s.getContext('2d'), put = (radius, stops) => {
    const g = c.createRadialGradient(R, R, 0, R, R, radius);
    for (const [at, a] of stops) g.addColorStop(at, `rgba(${rgb},${a})`);
    c.fillStyle = g; c.fillRect(0, 0, R * 2, R * 2);
  };
  put(R, [[0, halo], [.25, halo * .7], [.5, halo * .28], [.75, halo * .07], [1, 0]]);
  const edge = r + soft; put(edge, [[0, middle], [r * .5 / edge, middle], [Math.max(.5, (r - soft) / edge), 1], [1, 0]]);
  return s;
}

/** Points spread evenly but not in rows: each is the loneliest of a few random tries. */
function scatter(n, y0, y1) {
  const out = [];
  while (out.length < n) {
    let best, far = -1;
    for (let i = 0; i < 8; i++) {
      const p = [Math.random(), rnd(y0, y1)], d = Math.min(9, ...out.map(q => Math.hypot((p[0] - q[0]) * 1.78, p[1] - q[1])));
      if (d > far) { far = d; best = p; }
    }
    out.push(best);
  }
  return out;
}

export function startLights(canvas, stage) {
  const c = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; // no movement for those who ask for none
  const make = ([x, y], big) => ({
    x, y, big, r: big ? rnd(12, 28) : rnd(2.4, 6), color: COLORS[Math.floor(Math.random() * COLORS.length)],
    k: big ? rnd(.16, .32) : rnd(.75, 1),
    ax: rnd(.010, .026), ay: rnd(.012, .030), px: rnd(18, 34), py: rnd(14, 28), a: rnd(0, TAU), b: rnd(0, TAU), // how far and how slowly it wanders
    tw: big ? rnd(8, 14) : rnd(3.2, 7.5), t: rnd(0, TAU), deep: big ? .35 : rnd(.45, .85),                      // how slowly and how deeply it twinkles
  });
  const lights = [...scatter(14, .03, .55).map(p => make(p, true)), ...scatter(38, .03, .93).map(p => make(p, false))];

  let w, h, scale, dpr, words = [];
  function resize() {
    w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); scale = Math.max(.55, Math.min(1.3, Math.max(w / 1920, h / 1080)));
    canvas.width = w * dpr; canvas.height = h * dpr;
    for (const l of lights) l.img = sprite(l.color, l.r * scale * dpr, (l.big ? 4.5 : 1.7) * scale * dpr, l.big ? .16 : .60, l.big ? .74 : 1);
    const s = stage.getBoundingClientRect(), at = (x, y, rx, ry) => [s.left + s.width * x, s.top + s.height * y, s.width * rx, s.height * ry];
    words = [at(.29, .455, .125, .235), at(.71, .49, .172, .30)]; // the title, and the button
  }
  /** Lights fade out as they pass behind the title or the button, so the words stay clear. */
  const clear = (x, y) => words.reduce((v, [cx, cy, rx, ry]) => v * (1 - Math.exp(-(((x - cx) / rx) ** 6) - ((y - cy) / ry) ** 6)), 1);

  function draw(t) {
    c.clearRect(0, 0, canvas.width, canvas.height); c.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const x = (l.x + l.ax * Math.sin(t / l.px * TAU + l.a)) * w, y = (l.y + l.ay * Math.sin(t / l.py * TAU + l.b)) * h;
      const glow = .5 + .5 * Math.sin(t / l.tw * TAU + l.t), a = l.k * (1 - l.deep * (1 - glow)) * clear(x, y) * (1 - .35 * Math.min(1, Math.max(0, y / h - .6) * 5));
      if (a < .01) continue;
      c.globalAlpha = a; c.drawImage(l.img, x * dpr - l.img.width / 2, y * dpr - l.img.height / 2);
    }
  }
  resize(); draw(0);
  addEventListener('resize', () => { resize(); if (still) draw(0); });
  if (!still) requestAnimationFrame(function tick(now) { draw(now / 1000); requestAnimationFrame(tick); });
}

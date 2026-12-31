// The live part of the log-in page: the Kir Royale's fizz. It behaves like the
// drink on the bar (bubbles rise, the surface sways, the raspberry bobs), drawn on
// the background's own pixel grid. tools/login-scene.py paints the rest and writes
// login-kir.json (where the glass is, and how wide it is on every row).

const Z = 3; // the background's pixels are enlarged three times

export async function startFizz(canvas) {
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [g, sheet] = await Promise.all([fetch('/img/login-kir.json').then(r => r.json()), image('/img/login-kir.png')]);
  const { w, h, cx, full, tip } = g, [bw, bh] = g.berry;
  Object.assign(canvas.style, { left: `${g.x / g.grid[0] * 100}%`, top: `${g.y / g.grid[1] * 100}%`, width: `${w / g.grid[0] * 100}%`, height: `${h / g.grid[1] * 100}%` });
  canvas.width = w * Z; canvas.height = h * Z;
  const out = canvas.getContext('2d'); out.imageSmoothingEnabled = false;
  const small = document.createElement('canvas'); small.width = w; small.height = h;
  const c = small.getContext('2d');
  const hw = y => g.hw[Math.max(0, Math.min(tip, Math.round(y)))];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const dot = (x, y, color, a, s = 1) => { c.globalAlpha = a; c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), s, s); };

  // fine strings of bubbles from fixed points in the glass, and larger loose ones
  const strings = [-.70, -.46, -.27, -.06, .13, .34, .55, .74].map(u => ({ u, y0: tip - rnd(4, 34) - Math.abs(u) * 26, gap: rnd(.24, .5), next: 0, ph: rnd(0, 6) }));
  let bubbles = [], foam = [], spray = [], twinkles = [];
  const add = (u, y, loose) => bubbles.push({ u, y, v: loose ? rnd(9, 17) : 15, big: loose && Math.random() < .55, a: rnd(.6, 1), ph: rnd(0, 6) });

  function step(dt, t) {
    for (const s of strings) if ((s.next -= dt) <= 0) { s.next = s.gap * rnd(.75, 1.3); add(s.u + rnd(-.02, .02), s.y0, false); }
    if (Math.random() < dt * 3.2) add(rnd(-.8, .8), rnd(full + 50, tip - 6), true);
    for (const b of bubbles) { b.y -= b.v * dt; b.v += 5 * dt; }          // they gather speed on the way up
    bubbles = bubbles.filter(b => {
      if (b.y > full + 1) return true;
      foam.push({ u: b.u + rnd(-.1, .1), k: rnd(-1, 1), life: rnd(.4, 1.5) });
      if (Math.random() < .5) spray.push({ x: cx + b.u * hw(full), y: full - 2, vx: rnd(-3, 3), vy: -rnd(11, 24), life: 1 });
      return false;
    });
    for (const f of foam) f.life -= dt;
    foam = foam.filter(f => f.life > 0);
    for (const p of spray) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 34 * dt; p.life -= dt * 1.15; }
    spray = spray.filter(p => p.life > 0 && !(p.vy > 0 && p.y > full - 1));
    if (twinkles.length < 3 && Math.random() < dt * 1.6) {
      const y = rnd(full + 6, tip - 18); twinkles.push({ x: cx + rnd(-.75, .75) * hw(y), y, t: 0 });
      if (Math.random() < .3) Object.assign(twinkles.at(-1), { x: cx + rnd(-.8, .8) * hw(g.rim + 4), y: g.rim + 4 });  // on the gold rim
    }
    for (const s of twinkles) s.t += dt / .9;
    twinkles = twinkles.filter(s => s.t < 1);
  }

  function draw(t) {
    c.globalAlpha = 1; c.clearRect(0, 0, w, h);
    // the surface: an oval seen from just above, gently tilting
    const r = hw(full), ry = 3.8 * (1 + .06 * Math.sin(t * 1.1)), tilt = 1.1 * Math.sin(t * .9);
    const at = x => full + tilt * (x - cx) / r;
    for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
      const e = ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / r) ** 2)), y0 = Math.round(at(x) - e), y1 = Math.round(at(x) + e);
      for (let y = y0; y <= y1; y++) dot(x, y, y === y0 ? '#fff0d6' : y === y1 ? '#ffe2bc' : (y - y0) / (y1 - y0) < .5 ? '#ffb48c' : '#ffc89e', y === y0 || y === y1 ? .9 : .95);
    }
    for (const b of bubbles) {
      const x = cx + b.u * hw(b.y) * .92 + Math.sin(t * 2.2 + b.ph + b.y * .08) * .7;
      const up = 1 - (b.y - full) / (tip - full);
      if (b.big && up > .25) { dot(x, b.y, '#ffd9c8', .55 * b.a, 2); dot(x, b.y, '#fffaf0', b.a); }
      else dot(x, b.y, '#fff2de', b.a * (.55 + .4 * up));
    }
    // froth round the edge, always shifting, and where bubbles have just come up
    for (let i = 0; i < 26; i++) {
      const an = i / 26 * Math.PI * 2, on = Math.sin(t * (1.3 + i % 5 * .4) + i * 2.4);
      if (on > -.2) dot(cx + Math.cos(an) * (r - 1.2), at(cx + Math.cos(an) * r) + Math.sin(an) * (ry - .6), '#fff6e4', .45 + .4 * on);
    }
    for (const f of foam) dot(cx + f.u * r * .92, at(cx + f.u * r) + f.k * ry * .7, '#fffaf0', Math.min(1, f.life * 2));
    // the raspberry, its lower half seen through the drink
    const bx = Math.round(cx - bw / 2 + .5 + Math.sin(t * .5) * .9), by = Math.round(full - 13 + Math.sin(t * .8) * 1.1), cut = Math.max(0, Math.min(bh, full + 3 - by));
    c.globalAlpha = 1; c.drawImage(sheet, w, 0, bw, cut, bx, by, bw, cut);
    c.globalAlpha = .7; c.drawImage(sheet, w, cut, bw, bh - cut, bx, by + cut, bw, bh - cut);
    for (let x = bx + 3; x < bx + bw - 3; x++) dot(x, full + 2 + Math.round(1.6 * Math.sqrt(1 - ((x - bx - bw / 2) / (bw / 2)) ** 2)), '#ffe8cc', .6);
    // the finest spray, jumping clear of the surface
    for (const p of spray) dot(p.x, p.y, '#ffeed4', Math.min(1, p.life * 1.4));
    c.globalAlpha = 1; c.drawImage(sheet, 0, 0, w, h, 0, 0, w, h);          // front of the glass
    for (const s of twinkles) {
      const a = Math.sin(s.t * Math.PI), x = Math.round(s.x), y = Math.round(s.y); dot(x, y, '#ffffff', a);
      if (a > .45) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + i, y + j, '#fff2dc', a * .65);
      if (a > .85) for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) dot(x + i, y + j, '#ffe2c0', a * .35);
    }
    out.clearRect(0, 0, canvas.width, canvas.height); out.drawImage(small, 0, 0, canvas.width, canvas.height);
  }

  for (let i = 0; i < 700; i++) step(.016, i * .016);                      // already fizzing when the page opens
  draw(0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;       // a still drink for those who ask for one
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    step(Math.min(.05, Math.max(0, now - last) / 1000), now / 1000); last = now; draw(now / 1000); requestAnimationFrame(tick);
  });
}

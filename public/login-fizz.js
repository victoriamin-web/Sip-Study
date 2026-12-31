// The live part of the log-in page: the spilled Kir Royale is still fizzing. Small
// bubbles swell and pop in the puddle, drift along what is left in the glass, and
// now and then something glints. Drawn on the background's own pixel grid;
// login-spill.json (from tools/login-scene.py) lists where the drink is.

const Z = 3; // the background's pixels are enlarged three times

export async function startFizz(canvas) {
  const g = await fetch('/img/login-spill.json').then(r => r.json());
  const all = [...g.puddle, ...g.glass], xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const x0 = Math.min(...xs) - 6, y0 = Math.min(...ys) - 8, w = Math.max(...xs) + 6 - x0, h = Math.min(g.grid[1], Math.max(...ys) + 6) - y0;
  Object.assign(canvas.style, { left: `${x0 / g.grid[0] * 100}%`, top: `${y0 / g.grid[1] * 100}%`, width: `${w / g.grid[0] * 100}%`, height: `${h / g.grid[1] * 100}%` });
  canvas.width = w * Z; canvas.height = h * Z;
  const c = canvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a), any = l => l[Math.floor(Math.random() * l.length)];
  const dot = (x, y, color, a) => { if (a <= 0) return; c.globalAlpha = Math.min(1, a); c.fillStyle = color; c.fillRect((Math.round(x) - x0) * Z, (Math.round(y) - y0) * Z, Z, Z); };
  const inside = new Set(g.glass.map(([x, y]) => `${x >> 2},${y >> 2}`));

  let bubbles = [], drift = [], specks = [], glints = [];
  function step(dt) {
    // in the puddle: grow, sit for a moment, pop
    if (bubbles.length < 46 && Math.random() < dt * 26) { const [x, y] = any(g.puddle); bubbles.push({ x, y, t: 0, life: rnd(.7, 2.6), big: Math.random() < .22 }); }
    for (const b of bubbles) if ((b.t += dt) >= b.life && b.big) for (let i = 0; i < 3; i++) specks.push({ x: b.x + .5, y: b.y, vx: rnd(-9, 9), vy: rnd(-16, -7), t: 0 });
    bubbles = bubbles.filter(b => b.t < b.life);
    // in the glass: strings of them sliding towards the mouth
    if (drift.length < 40 && Math.random() < dt * 14) { const [x, y] = any(g.glass); drift.push({ x, y, t: 0, v: rnd(4, 11), a: rnd(.5, 1) }); }
    for (const b of drift) { b.t += dt; b.x -= g.along[0] * b.v * dt; b.y -= g.along[1] * b.v * dt; }
    drift = drift.filter(b => b.t < 4 && inside.has(`${Math.round(b.x) >> 2},${Math.round(b.y) >> 2}`));
    for (const s of specks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 46 * dt; }
    specks = specks.filter(s => s.t < .38);
    if (glints.length < 2 && Math.random() < dt * .9) { const [x, y] = any(Math.random() < .5 ? g.puddle : g.glass); glints.push({ x, y, t: 0 }); }
    for (const s of glints) s.t += dt / 1.1;
    glints = glints.filter(s => s.t < 1);
  }
  function draw() {
    c.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bubbles) {
      const k = b.t / b.life, a = Math.min(1, b.t * 5);
      if (b.big && k > .35) { // a little ring: lit from the upper left
        dot(b.x, b.y - 1, '#fff6ea', a); dot(b.x - 1, b.y, '#fff6ea', a); dot(b.x + 1, b.y, '#ffb3b0', a * .8); dot(b.x, b.y + 1, '#ffb3b0', a * .8); dot(b.x, b.y, '#ff8f9c', a * .35);
      } else dot(b.x, b.y, k > .5 ? '#fff4e6' : '#ffd0c4', a * .85);
    }
    for (const b of drift) dot(b.x, b.y, '#fff2e2', b.a * Math.min(1, b.t * 3) * Math.min(1, (4 - b.t) * 2));
    for (const s of specks) dot(s.x, s.y, '#ffe4d6', 1 - s.t / .38);
    for (const s of glints) {
      const a = Math.sin(s.t * Math.PI); dot(s.x, s.y, '#ffffff', a);
      if (a > .45) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(s.x + i, s.y + j, '#fff2e0', a * .7);
      if (a > .85) for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) dot(s.x + i, s.y + j, '#ffe0d0', a * .4);
    }
  }

  for (let i = 0; i < 300; i++) step(.016); // already fizzing when the page opens
  draw();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // a still picture for those who ask for one
  let last = performance.now();
  requestAnimationFrame(function tick(now) { step(Math.min(.05, Math.max(0, now - last) / 1000)); last = now; draw(); requestAnimationFrame(tick); });
}

// The candle on the bar, always burning: a small flame that sways and flickers behind
// the cut glass, with the glass, the table and the wall around it brightening and
// dimming in step. Coordinates are stage pixels; the images come from tools/backdrop.py.

const BOX = { x: 1090, y: 370, w: 210, h: 192 };
const FOOT = { x: 1196, y: 449 };      // where the flame stands
const FW = 44, FH = 58;                // the patch it is drawn in
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// smooth random wandering between -1 and 1: never repeats the way a loop would
const table = Array.from({ length: 512 }, () => Math.random() * 2 - 1);
function drift(t) { const i = Math.floor(t), f = t - i; return mix(table[i & 511], table[(i + 1) & 511], f * f * (3 - 2 * f)); }

// from the flame's faint edge to its heart
const TONES = [[0, 226, 74, 14], [.3, 250, 128, 30], [.55, 255, 190, 72], [.8, 255, 232, 150], [1, 255, 250, 222]];
function tone(v) {
  let i = 1; while (i < TONES.length - 1 && v > TONES[i][0]) i++;
  const a = TONES[i - 1], b = TONES[i], t = Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(c => mix(a[c], b[c], t));
}
const RAMP = Array.from({ length: 65 }, (_, i) => tone(i / 64));

export async function startCandle(canvas, glow) {
  const [light, glass] = await Promise.all([load('/img/candle-light.webp'), load('/img/candle-glass.png')]);
  canvas.width = BOX.w; canvas.height = BOX.h;
  const c = canvas.getContext('2d');
  const patch = document.createElement('canvas'); patch.width = FW; patch.height = FH;
  const p = patch.getContext('2d'), px = p.createImageData(FW, FH), fx = FW / 2, fy = FH - 6;

  function flame(t, power) {
    const tall = 34 * (.90 + .20 * power + .05 * drift(t * 3.1 + 40)), wide = 5.6 * (1 + .07 * drift(t * 2.3 + 90));
    const lean = 3.2 * drift(t * .9 + 10) + 1.3 * drift(t * 2.6 + 20);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const u = (fy - y) / tall, i = (y * FW + x) * 4;
      let v = 0;
      if (u > -.12 && u < 1.12) {
        const bend = lean * u * Math.abs(u) + .9 * Math.sin(u * 5 - t * 5.5) * Math.max(0, u) ** 1.5; // the tip moves most, and a ripple runs up it
        const k = Math.max(0, Math.min(1, u + .06)), half = wide * 1.9 * Math.sqrt(k) * (1 - k) ** .85 + .5; // a teardrop
        const d = Math.abs(x + .5 - fx - bend) / half;
        v = (1 - step(.25, 1.15, d)) * (1 - step(.82, 1.08, u)) * step(-.10, .10, u);
        v *= 1 - .30 * (1 - step(0, .26, u)) * (1 - step(0, .7, d)); // a little darker round the wick
      }
      const col = RAMP[Math.round(v * 64)];
      px.data[i] = col[0]; px.data[i + 1] = col[1]; px.data[i + 2] = col[2]; px.data[i + 3] = 255 * step(0, .5, v);
    }
    p.putImageData(px, 0, 0);
  }

  function frame(t) {
    // how bright it burns, around 0: slow swells, a quicker tremble, and now and then a small dip
    const dip = step(.55, .95, drift(t * .45 + 200));
    const f = .55 * drift(t * 1.1) + .30 * drift(t * 2.9 + 60) + .15 * drift(t * 6.5 + 120) - .55 * dip;
    const power = Math.max(-1, Math.min(1, f));
    flame(t, power);
    c.clearRect(0, 0, BOX.w, BOX.h);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.drawImage(patch, FOOT.x - BOX.x - fx, FOOT.y - BOX.y - fy);
    c.drawImage(glass, 0, 0);
    if (glow) { glow.style.opacity = (.74 + .26 * power).toFixed(3); glow.style.transform = `scale(${(1 + .05 * power).toFixed(3)})`; }
    return power;
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lit = document.getElementById('candleLight'); lit.style.backgroundImage = `url(${light.src})`;
  const draw = t => { lit.style.opacity = (.17 + .15 * frame(t)).toFixed(3); };
  draw(0);
  if (!still) requestAnimationFrame(function tick(now) { draw(now / 1000); requestAnimationFrame(tick); });
}

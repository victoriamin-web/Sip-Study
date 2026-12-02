// Illustrated drink scene: clean straight lines, soft shading, glass that
// refracts, a liquid surface that ripples and sloshes as it drains.
// Static parts are rebuilt on configure(); tick() animates the liquid.

const OUT = '#3a2f29';          // outline colour
const W = 600, H = 520, CX = 300;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const f1 = n => Math.round(n * 10) / 10;
const hex2rgb = h => [0, 2, 4].map(i => parseInt(h.replace('#', '').slice(i, i + 2), 16));
function mix(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const lighten = (c, t) => mix(c, '#ffffff', t);
const darken = (c, t) => mix(c, '#000000', t);

// Serrated leaf pointing along +x, base at the origin.
function leafPath(len, wid, teeth = 7) {
  const top = [], bot = [];
  const n = teeth * 2;
  for (let i = 1; i < n; i++) {
    const t = i / n, x = len * t;
    const w = wid * Math.sin(Math.PI * Math.pow(t, 0.75)) * (i % 2 ? 1 : 0.88);
    top.push(`L${f1(x)},${f1(-w)}`);
    bot.unshift(`L${f1(x)},${f1(w * 0.92)}`);
  }
  return `M0,0 ${top.join(' ')} L${len},0 ${bot.join(' ')} Z`;
}

const POTHOS = 'M0,0 C-12,-2 -18,-14 -14,-24 C-10,-32 -3,-36 0,-44 C3,-36 10,-32 14,-24 C18,-14 12,-2 0,0Z';
const HEART = 'M0,14 C-26,0 -30,-14 -18,-20 C-10,-24 -3,-19 0,-13 C3,-19 10,-24 18,-20 C30,-14 26,0 0,14Z';

export class DrinkScene {
  constructor(svg) {
    this.svg = svg;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.classList.add('drink-scene');
    this.uid = Math.random().toString(36).slice(2, 8);
    this.level = 1;
    this.mode = 'idle';
    this.slosh = 0;
    this.lastT = 0;
  }

  // ------------------------------------------------------------ geometry --
  hwAt(y) {
    const c = this.cup;
    const t = Math.min(1, Math.max(0, (y - c.topY) / (c.botY - c.topY)));
    return c.topHW + (c.botHW - c.topHW) * t;
  }
  get fullY() { return this.cup.topY + 32; }
  get emptyY() { return this.cup.botY - 3; }
  surfaceY(level = this.level) { return this.emptyY - level * (this.emptyY - this.fullY); }
  $(id) { return this.svg.querySelector(`#${id}-${this.uid}`); }

  // ---------------------------------------------------------- configure --
  configure(cfg) {
    this.cfg = cfg;
    this.cup = cfg.cup;
    const { drink, cup } = cfg;
    const has = id => cfg.toppings.includes(id);
    this.has = has;
    const { topY, botY, topHW, botHW } = cup;
    const L = CX - topHW, R = CX + topHW, bl = CX - botHW, br = CX + botHW;
    const r = Math.min(24, botHW * 0.28);
    const o = 6;                       // glass wall thickness
    const base = cup.saucer ? 8 : 13;  // glass base thickness
    const ob = botY + base;            // outer bottom
    this.outerBottom = ob;
    const rimRy = Math.max(10, topHW * 0.15);
    const innerRy = rimRy * topHW / (topHW + o);

    const interior = `M${L},${topY - 60} L${L},${topY} L${bl},${botY - r} Q${bl},${botY} ${bl + r},${botY} L${br - r},${botY} Q${br},${botY} ${br},${botY - r} L${R},${topY} L${R},${topY - 60} Z`;
    const outerOpen = `M${L - o},${topY} L${bl - o},${ob - r} Q${bl - o},${ob} ${bl + r},${ob} L${br - r},${ob} Q${br + o},${ob} ${br + o},${ob - r} L${R + o},${topY}`;
    const outer = outerOpen + ' Z';
    const innerWalls = `M${L},${topY} L${bl},${botY - r} Q${bl},${botY} ${bl + r},${botY} L${br - r},${botY} Q${br},${botY} ${br},${botY - r} L${R},${topY}`;

    const liq0 = drink.liquid[0], liq1 = drink.liquid[1];
    const surf = drink.surface;

    const p = [];
    // ------------------------------------------------------------- defs
    p.push(`<defs>
      <filter id="soft" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
      <filter id="softer" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>
      <filter id="steamBlur" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>
      <clipPath id="cupClip"><path d="${interior}"/></clipPath>
      <clipPath id="outerClip"><path d="${outer}"/></clipPath>
      <clipPath id="liqClip"><path id="liqClipPath" d="M0,0Z"/></clipPath>
      <clipPath id="airClip"><path id="airClipPath" d="M0,0Z"/></clipPath>
      <linearGradient id="liqGrad" gradientUnits="userSpaceOnUse" x1="0" y1="${botY}" x2="0" y2="${this.fullY}">
        <stop offset="0" stop-color="${darken(liq0, 0.08)}"/><stop offset=".55" stop-color="${mix(liq0, liq1, 0.55)}"/><stop offset="1" stop-color="${liq1}"/>
      </linearGradient>
      <linearGradient id="shadeGrad" gradientUnits="userSpaceOnUse" x1="${L}" y1="0" x2="${R}" y2="0">
        <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".16" stop-color="#fff" stop-opacity=".1"/>
        <stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity=".06"/>
        <stop offset="1" stop-color="#000" stop-opacity=".26"/>
      </linearGradient>
      <linearGradient id="edgeGrad" gradientUnits="userSpaceOnUse" x1="${L - o}" y1="0" x2="${R + o}" y2="0">
        <stop offset="0" stop-color="#4f7378" stop-opacity=".42"/><stop offset=".035" stop-color="#ffffff" stop-opacity=".35"/>
        <stop offset=".09" stop-color="#ffffff" stop-opacity="0"/><stop offset=".9" stop-color="#4f7378" stop-opacity="0"/>
        <stop offset=".965" stop-color="#4f7378" stop-opacity=".2"/><stop offset="1" stop-color="#4f7378" stop-opacity=".45"/>
      </linearGradient>
      <linearGradient id="glassBack" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#dfecea" stop-opacity=".7"/><stop offset=".5" stop-color="#eef5f3" stop-opacity=".35"/><stop offset="1" stop-color="#d4e3e1" stop-opacity=".75"/>
      </linearGradient>
      <linearGradient id="glintGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".15" stop-color="#fff" stop-opacity=".75"/>
        <stop offset=".7" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="surfGrad" cx=".38" cy=".3" r=".75">
        <stop offset="0" stop-color="${lighten(surf, 0.35)}"/><stop offset=".55" stop-color="${surf}"/><stop offset="1" stop-color="${darken(surf, 0.14)}"/>
      </radialGradient>
      <radialGradient id="surfGlint" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="creamGrad" cx=".34" cy=".28" r=".85">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#fbf7f0"/><stop offset=".82" stop-color="#e9dfd0"/><stop offset="1" stop-color="#d2c3ae"/>
      </radialGradient>
      <radialGradient id="cherryGrad" cx=".34" cy=".32" r=".75">
        <stop offset="0" stop-color="#f4686b"/><stop offset=".5" stop-color="#c81f33"/><stop offset="1" stop-color="#6e0816"/>
      </radialGradient>
      <radialGradient id="bobaGrad" cx=".34" cy=".3" r=".75">
        <stop offset="0" stop-color="#7a5238"/><stop offset=".55" stop-color="#3a2214"/><stop offset="1" stop-color="#170c06"/>
      </radialGradient>
      <linearGradient id="iceGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity=".92"/><stop offset=".5" stop-color="#e3f1f6" stop-opacity=".55"/><stop offset="1" stop-color="#bcd9e4" stop-opacity=".7"/>
      </linearGradient>
      <radialGradient id="berryGrad" cx=".5" cy=".42" r=".6">
        <stop offset="0" stop-color="#fde4e4"/><stop offset=".38" stop-color="#f6a3ac"/><stop offset=".75" stop-color="#e2475c"/><stop offset="1" stop-color="#b3152c"/>
      </radialGradient>
      <radialGradient id="rindGrad" cx=".4" cy=".35" r=".7">
        <stop offset="0" stop-color="#fbe676"/><stop offset=".7" stop-color="#f1c935"/><stop offset="1" stop-color="#d2a11b"/>
      </radialGradient>
      <radialGradient id="pulpGrad" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox">
        <stop offset="0" stop-color="#fff8c4"/><stop offset="1" stop-color="#f3d34c"/>
      </radialGradient>
      <radialGradient id="cookieGrad" cx=".45" cy=".4" r=".65">
        <stop offset="0" stop-color="#f6d396"/><stop offset=".65" stop-color="#e0a45b"/><stop offset="1" stop-color="#b6742f"/>
      </radialGradient>
      <linearGradient id="mintGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#3f8a47"/><stop offset=".6" stop-color="#6cbb65"/><stop offset="1" stop-color="#93d283"/>
      </linearGradient>
      <linearGradient id="petalGrad" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#e57c9d"/><stop offset=".6" stop-color="#f7bfd0"/><stop offset="1" stop-color="#fde8ef"/>
      </linearGradient>
      <linearGradient id="cylGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#000" stop-opacity=".06"/><stop offset=".25" stop-color="#fff" stop-opacity=".55"/>
        <stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/>
      </linearGradient>
      <linearGradient id="woodGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d9b48a"/><stop offset="1" stop-color="#b98b5d"/>
      </linearGradient>
      <radialGradient id="tableFade" cx=".5" cy=".42" r=".55">
        <stop offset="0" stop-color="#fff"/><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#000"/>
      </radialGradient>
      <mask id="tableMask"><rect x="0" y="${botY - 70}" width="${W}" height="${H - botY + 70}" fill="url(#tableFade)"/></mask>
      <linearGradient id="potGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#a9533a"/><stop offset=".35" stop-color="#cf7a55"/><stop offset="1" stop-color="#8f412b"/>
      </linearGradient>
      <linearGradient id="leafGrad" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#3f7a4d"/><stop offset="1" stop-color="#7fb27d"/>
      </linearGradient>
      <linearGradient id="spineGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".22"/>
      </linearGradient>
      <linearGradient id="corkGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d6ae80"/><stop offset="1" stop-color="#b98c5d"/>
      </linearGradient>
      <radialGradient id="saucerGrad" cx=".4" cy=".3" r=".8">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f1ede6"/><stop offset="1" stop-color="#d8d1c6"/>
      </radialGradient>
    </defs>`);

    // ------------------------------------------------------- table & decor
    p.push(this._table());
    p.push(this._decor());

    // shadow + coloured light through the drink
    p.push(`<ellipse cx="${CX + 14}" cy="${ob + 3}" rx="${botHW + 34}" ry="11" fill="#3b2414" opacity=".38" filter="url(#soft)"/>
      <ellipse id="caustic" cx="${CX + botHW * 0.7}" cy="${ob + 6}" rx="${botHW * 0.8}" ry="8" fill="${liq0}" opacity=".35" filter="url(#softer)"/>`);

    if (cup.saucer) {
      const sr = botHW + 94;
      p.push(`<ellipse cx="${CX + 8}" cy="${ob + 10}" rx="${sr + 6}" ry="20" fill="#3b2414" opacity=".25" filter="url(#soft)"/>
        <ellipse cx="${CX}" cy="${ob + 6}" rx="${sr}" ry="19" fill="#cfc6b9" stroke="${OUT}" stroke-width="1.4" stroke-opacity=".7"/>
        <ellipse cx="${CX}" cy="${ob + 2}" rx="${sr}" ry="18" fill="url(#saucerGrad)" stroke="${OUT}" stroke-width="1.4" stroke-opacity=".7"/>
        <ellipse cx="${CX}" cy="${ob + 1}" rx="${botHW + 34}" ry="9" fill="none" stroke="#c9bfb1" stroke-width="1.4"/>
        <path d="M${CX - sr + 18},${ob - 4} A${sr - 18},14 0 0 1 ${CX + sr - 18},${ob - 4}" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>`);
    } else {
      const cr = botHW + 42;
      p.push(`<ellipse cx="${CX}" cy="${ob + 6}" rx="${cr}" ry="15" fill="#9c7046" stroke="${OUT}" stroke-width="1.3" stroke-opacity=".6"/>
        <ellipse cx="${CX}" cy="${ob + 1}" rx="${cr}" ry="15" fill="url(#corkGrad)" stroke="${OUT}" stroke-width="1.3" stroke-opacity=".6"/>
        ${this._speckles(CX, ob + 1, cr - 4, 13, 70, ['#8d6239', '#e3c39a'], 41)}`);
    }

    // ------------------------------------------------------------ handle
    if (cup.handle) {
      const hx = R + o - 2, hy1 = topY + (cup.saucer ? 20 : 36), hy2 = botY - (cup.saucer ? 50 : 62);
      const reach = cup.saucer ? 44 : 60;
      const end = CX + this.hwAt(hy2) + o - 2;
      const d = `M${hx},${hy1} C${hx + reach},${hy1 - 8} ${hx + reach + 10},${hy2 + 8} ${end},${hy2}`;
      p.push(`<path d="${d}" fill="none" stroke="${OUT}" stroke-width="20" stroke-opacity=".85" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="#dbe8e6" stroke-width="17" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="#9fbcbc" stroke-width="7" stroke-linecap="round" opacity=".45" transform="translate(2,2)"/>
        <path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85" transform="translate(-3,-3)"/>`);
    }

    // ------------------------------------------------------ glass (back)
    p.push(`<path d="${outer}" fill="url(#glassBack)"/>`);
    p.push(`<path d="M${L - o},${topY} A${topHW + o},${rimRy} 0 0 1 ${R + o},${topY}" fill="none" stroke="${OUT}" stroke-width="1.4" stroke-opacity=".7"/>
      <path d="M${L},${topY} A${topHW},${innerRy} 0 0 1 ${R},${topY}" fill="none" stroke="#8fa9a9" stroke-width="1.1"/>`);

    // ------------------------------------------------------------ liquid
    p.push(`<g clip-path="url(#cupClip)">
      <rect id="coating" x="${L - 10}" y="${this.fullY}" width="${topHW * 2 + 20}" height="0" fill="${liq1}" opacity=".07"/>
      <g clip-path="url(#liqClip)">
        <rect x="${L - 10}" y="${topY - 20}" width="${topHW * 2 + 20}" height="${botY - topY + 40}" fill="url(#liqGrad)"/>
        ${drink.stripes ? this._stripes(drink.stripes) : ''}
      </g>
      ${has('boba') ? this._boba() : ''}
      ${has('strawberry') ? this._strawberries() : ''}
      <g clip-path="url(#liqClip)">
        ${has('straw') ? `<g transform="translate(5,0)">${this._straw('a')}</g>` : ''}
        <rect x="${L - 10}" y="${topY - 20}" width="${topHW * 2 + 20}" height="${botY - topY + 40}" fill="${liq0}" opacity=".22"/>
        <rect x="${L - 10}" y="${topY - 20}" width="${topHW * 2 + 20}" height="${botY - topY + 40}" fill="url(#shadeGrad)"/>
      </g>
    </g>`);

    // surface
    p.push(`<g id="surfaceG">
      <path id="surface" d="M0,0Z" fill="url(#surfGrad)"/>
      <ellipse id="surfGlint" rx="10" ry="3" fill="url(#surfGlint)"/>
      <path id="meniscusBack" d="M0,0" fill="none" stroke="${darken(surf, 0.35)}" stroke-opacity=".45" stroke-width="1.3"/>
      <path id="meniscusFront" d="M0,0" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/>
    </g>`);

    // straw above the surface (unrefracted)
    if (has('straw')) p.push(`<g clip-path="url(#airClip)">${this._straw('b')}</g>`);

    // floaters ride the surface
    p.push(`<g id="floaters">`);
    if (drink.foam) p.push(this._foam());
    if (has('heart')) p.push(this._heart());
    if (has('ice')) p.push(this._ice(liq0));
    p.push(`<g id="tops">`);
    if (has('cream')) p.push(this._cream());
    p.push(this._tops(has('cream')));
    p.push(`</g></g>`);

    // ------------------------------------------------------ glass (front)
    const y1 = topY + 26, y2 = botY - 36;
    const hl = (y, dx) => CX - this.hwAt(y) + dx;
    const hr = (y, dx) => CX + this.hwAt(y) - dx;
    p.push(`<path d="${outer}" fill="url(#edgeGrad)"/>
      <g clip-path="url(#outerClip)">
        <rect id="baseTint" x="${bl - o}" y="${botY}" width="${botHW * 2 + 2 * o}" height="${base + 2}" fill="${liq0}" opacity=".3"/>
        <path d="M${bl + r},${botY + 1} L${br - r},${botY + 1}" stroke="#fff" stroke-width="1.6" opacity=".7"/>
        <path d="M${bl + r * 0.6},${ob - 3} L${br - r * 0.6},${ob - 3}" stroke="#fff" stroke-width="1.2" opacity=".55"/>
      </g>
      <path d="${innerWalls}" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-opacity=".7"/>
      <path d="${innerWalls}" fill="none" stroke="#6c8b8c" stroke-width=".8" stroke-opacity=".5" transform="translate(0,1.2)"/>
      <path d="M${f1(hl(y1, 9))},${y1} L${f1(hl(y1, 20))},${y1} L${f1(hl(y2, 20))},${y2} L${f1(hl(y2, 9))},${y2}Z" fill="url(#glintGrad)"/>
      <path d="M${f1(hl(y1 + 30, 25))},${y1 + 30} L${f1(hl(y1 + 30, 28))},${y1 + 30} L${f1(hl(y2 - 60, 28))},${y2 - 60} L${f1(hl(y2 - 60, 25))},${y2 - 60}Z" fill="url(#glintGrad)" opacity=".6"/>
      <path d="M${f1(hr(y1 + 10, 13))},${y1 + 10} L${f1(hr(y1 + 10, 9))},${y1 + 10} L${f1(hr(y2 - 20, 9))},${y2 - 20} L${f1(hr(y2 - 20, 13))},${y2 - 20}Z" fill="url(#glintGrad)" opacity=".55"/>
      <path d="${outerOpen}" fill="none" stroke="${OUT}" stroke-width="1.7" stroke-opacity=".9" stroke-linejoin="round"/>`);
    if (cup.jar) {
      for (const dy of [12, 24]) {
        p.push(`<path d="M${L - o},${topY + dy} A${topHW + o},${rimRy} 0 0 0 ${R + o},${topY + dy}" fill="none" stroke="${OUT}" stroke-width="1.2" stroke-opacity=".55"/>
          <path d="M${L - o + 2},${topY + dy - 2.5} A${topHW + o - 2},${rimRy} 0 0 0 ${R + o - 2},${topY + dy - 2.5}" fill="none" stroke="#fff" stroke-width="1.6" opacity=".7"/>`);
      }
      p.push(`<path d="M${L - o},${topY + 34} A${topHW + o},${rimRy} 0 0 0 ${R + o},${topY + 34}" fill="none" stroke="#6c8b8c" stroke-width=".9" stroke-opacity=".4"/>`);
    }
    if (!drink.hot) p.push(this._condensation());
    // front rim
    p.push(`<path d="M${L - o},${topY} A${topHW + o},${rimRy} 0 0 0 ${R + o},${topY}" fill="none" stroke="${OUT}" stroke-width="1.7" stroke-opacity=".9"/>
      <path d="M${L},${topY} A${topHW},${innerRy} 0 0 0 ${R},${topY}" fill="none" stroke="#fff" stroke-width="1.8" opacity=".85"/>
      <path d="M${L - o + 4},${topY + 5} A${topHW + o},${rimRy} 0 0 0 ${CX - topHW * 0.3},${topY + rimRy + 2}" fill="none" stroke="#fff" stroke-width="2.5" opacity=".7"/>`);

    // rim garnishes
    if (has('lemon')) p.push(this._lemon(L + 2, topY - 6));
    if (has('cookie')) p.push(this._cookie(R - 4, topY - 16));

    // steam
    if (drink.hot) {
      const sy = topY - (has('cream') ? 110 : 18);
      p.push(`<g class="steam" filter="url(#steamBlur)" fill="none" stroke="#c4baab" stroke-width="5" stroke-linecap="round">
        ${[-30, 4, 34].map((dx, i) => `<path class="steam-${i}" d="M${CX + dx},${sy} c-14,-16 12,-28 -2,-44 c-12,-14 10,-26 0,-40"/>`).join('')}
      </g>`);
    }

    p.push(`<g id="labels" font-family="'DM Mono', ui-monospace, monospace" font-size="10.5" font-weight="500"></g>`);

    let html = p.join('');
    const u = this.uid;
    html = html.replace(/\bid="([\w-]+)"/g, (m, n) => `id="${n}-${u}"`).replace(/url\(#([\w-]+)\)/g, (m, n) => `url(#${n}-${u})`);
    this.svg.innerHTML = html;

    this.refs = {
      liqClip: this.$('liqClipPath'),
      airClip: this.$('airClipPath'),
      surface: this.$('surface'),
      surfaceG: this.$('surfaceG'),
      glint: this.$('surfGlint'),
      mBack: this.$('meniscusBack'),
      mFront: this.$('meniscusFront'),
      floaters: this.$('floaters'),
      tops: this.$('tops'),
      coating: this.$('coating'),
      baseTint: this.$('baseTint'),
      caustic: this.$('caustic'),
      ice: [0, 1, 2].map(i => this.$('ice' + i)).filter(Boolean),
      iceTint: [0, 1, 2].map(i => this.$('iceTint' + i)).filter(Boolean),
      boba: [...this.svg.querySelectorAll('.boba')],
      labels: this.$('labels'),
    };
    this.lastBoba = -1;
    this._buildLabels();
    this.setMode(this.mode);
    this.tick(performance.now());
  }

  setLevel(level) { this.level = Math.min(1, Math.max(0, level)); }

  setMode(mode) {
    this.mode = mode;
    this.svg.classList.remove('mode-idle', 'mode-sipping', 'mode-paused', 'mode-done');
    this.svg.classList.add('mode-' + mode);
  }

  // A sip sends a gentle slosh through the drink.
  sip() { this.slosh = Math.min(7, this.slosh + 4.5); }

  // --------------------------------------------------------------- frame --
  tick(t) {
    if (!this.refs) return;
    const R = this.refs;
    const dt = this.lastT ? Math.min(100, Math.max(0, t - this.lastT)) : 16;
    this.lastT = t;
    this.slosh *= Math.exp(-dt / 2600);

    const lv = this.level;
    const empty = lv <= 0.003;
    const sy = empty ? this.emptyY + 40 : this.surfaceY(lv);
    const hw = Math.max(6, this.hwAt(sy) - 0.5);
    const ry = Math.max(4, hw * 0.13);
    const sipping = this.mode === 'sipping';
    const base = sipping ? 1.6 : this.mode === 'paused' ? 0.5 : 0.9;
    const tilt = (this.slosh + (sipping ? 1.1 : 0.35)) * Math.sin(t * TAU / 1900) * Math.min(1, hw / 100);
    const amp = base * Math.min(1, hw / 100);

    // perturbed ellipse: index 0..N/2 is the front arc
    const N = 48, pts = [];
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * TAU;
      const c = Math.cos(th), s = Math.sin(th);
      const ripple = amp * (0.6 * Math.sin(3 * th + t / 700) + 0.4 * Math.sin(5 * th - t / 520)) * (0.6 + 0.4 * Math.abs(s));
      pts.push([CX + hw * c, sy + ry * s + tilt * c + ripple]);
    }
    const P = q => `${f1(q[0])},${f1(q[1])}`;
    const front = pts.slice(0, N / 2 + 1);
    const back = pts.slice(N / 2);
    const yR = pts[0][1], yL = pts[N / 2][1];
    R.surface.setAttribute('d', 'M' + pts.map(P).join('L') + 'Z');
    R.mBack.setAttribute('d', 'M' + back.map(P).join('L'));
    R.mFront.setAttribute('d', 'M' + front.slice(4, -4).map(P).join('L'));
    R.liqClip.setAttribute('d', `M${W},${f1(yR)}L${front.map(P).join('L')}L0,${f1(yL)}L0,${H + 60}L${W},${H + 60}Z`);
    R.airClip.setAttribute('d', `M0,-300L${W},-300L${W},${f1(yR)}L${front.map(P).join('L')}L0,${f1(yL)}Z`);
    R.surfaceG.style.opacity = empty ? 0 : 1;
    R.glint.setAttribute('cx', f1(CX - hw * 0.32 + Math.sin(t / 1700) * 5));
    R.glint.setAttribute('cy', f1(sy - ry * 0.3 - tilt * 0.3));
    R.glint.setAttribute('rx', f1(hw * 0.38));
    R.glint.setAttribute('ry', f1(ry * 0.35));

    // film left on the glass above the liquid, light through the base
    R.coating.setAttribute('height', f1(Math.max(0, Math.min(sy, this.emptyY) - this.fullY)));
    R.baseTint.style.opacity = empty ? 0.06 : 0.3;
    R.caustic.style.opacity = empty ? 0 : 0.35 * Math.min(1, lv * 3);

    // floating things follow the surface
    const s = Math.min(1.15, Math.max(0.66, hw / 100));
    const fy = empty ? this.emptyY - 2 : sy;
    const ang = Math.atan2(tilt, hw) * 180 / Math.PI;
    R.floaters.setAttribute('transform', `translate(${CX},${f1(fy)}) rotate(${ang.toFixed(2)}) scale(${s.toFixed(3)})`);
    const k = this.has('cream') ? 0.55 + 0.45 * lv : 1;
    R.tops.setAttribute('transform', `scale(${k.toFixed(3)})`);
    R.tops.style.opacity = lv > 0.02 ? 1 : 0;
    const heart = this.$('heartG'), foam = this.$('foamG');
    if (heart) heart.style.opacity = lv > 0.02 ? 1 : 0;
    if (foam) foam.style.opacity = lv > 0.02 ? 1 : 0;
    this._floatScale = s * k; this._floatS = s; this._sy = fy;

    // bobbing ice, tinted below the waterline
    R.ice.forEach((g, i) => {
      const [x, y0, rot] = this.iceSpots[i];
      const y = y0 + Math.sin(t / 1000 * 1.6 + i * 2.1) * (empty ? 0 : 1.8);
      const rr = rot + Math.sin(t / 1300 + i) * (empty ? 0 : 3);
      g.setAttribute('transform', `translate(${x},${f1(y)}) rotate(${f1(rr)})`);
      const tint = R.iceTint[i];
      tint.setAttribute('transform', `rotate(${f1(-rr)})`);
      tint.firstElementChild.setAttribute('y', f1(empty ? 60 : -y));
    });

    if (R.boba.length) {
      const n = R.boba.length;
      const show = lv >= 0.15 ? n : Math.round(n * (0.3 + 0.7 * lv / 0.15));
      if (show !== this.lastBoba) {
        R.boba.forEach((b, i) => b.style.display = i < show ? '' : 'none');
        this.lastBoba = show;
      }
    }
    this._layoutLabels();
  }

  // ------------------------------------------------------------ backdrop --
  _table() {
    const top = this.cup.botY - 70;
    const R = rng(3);
    const grain = Array.from({ length: 14 }, (_, i) => {
      const y = top + 12 + i * ((H - top) / 14) + R() * 4;
      return `<path d="M-10,${f1(y)} C150,${f1(y - 3 + R() * 6)} 380,${f1(y + 4 - R() * 8)} 610,${f1(y - 2 + R() * 4)}" stroke="#7a5332" stroke-width="${f1(0.6 + R() * 0.9)}" opacity="${f1(0.08 + R() * 0.12)}" fill="none"/>`;
    }).join('');
    return `<g mask="url(#tableMask)">
      <rect x="0" y="${top}" width="${W}" height="${H - top}" fill="url(#woodGrad)"/>
      ${grain}
      <ellipse cx="160" cy="${top + 60}" rx="30" ry="6" fill="none" stroke="#7a5332" stroke-width=".8" opacity=".15"/>
      <rect x="0" y="${top}" width="${W}" height="2" fill="#fff" opacity=".25"/>
    </g>`;
  }

  _decor() {
    const by = this.cup.botY + 4;
    const book = (x, y, w, h, color, label) => `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${color}" stroke="${OUT}" stroke-width="1.2" stroke-opacity=".75"/>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="url(#spineGrad)"/>
      <path d="M${x + 8},${y + 2} V${y + h - 2} M${x + 12},${y + 2} V${y + h - 2} M${x + w - 8},${y + 2} V${y + h - 2}" stroke="#d9b45e" stroke-width="1" opacity=".8"/>
      <rect x="${x + w * 0.36}" y="${y + h * 0.28}" width="${w * 0.32}" height="${h * 0.44}" rx="1" fill="${label}" opacity=".9"/>`;
    return `<g class="decor">
      <ellipse cx="96" cy="${by + 6}" rx="80" ry="7" fill="#3b2414" opacity=".25" filter="url(#soft)"/>
      ${book(28, by - 22, 136, 24, '#4f6b58', '#e9dfc9')}
      ${book(36, by - 44, 120, 22, '#8a3f3a', '#efe5d1')}
      ${book(24, by - 64, 128, 20, '#3e4f6b', '#e6dcc6')}
      <path d="M24,${by - 64} L36,${by - 72} L162,${by - 72} L152,${by - 64}Z" fill="#56688a" stroke="${OUT}" stroke-width="1.2" stroke-opacity=".75" stroke-linejoin="round"/>
      <g transform="translate(58,${by - 80}) rotate(-6)">
        <rect x="0" y="0" width="86" height="6" rx="1.5" fill="#e3b341" stroke="${OUT}" stroke-width="1" stroke-opacity=".7"/>
        <rect x="0" y="0" width="86" height="2.2" fill="#fff" opacity=".35"/>
        <path d="M86,0 L98,3 L86,6Z" fill="#ead2a8" stroke="${OUT}" stroke-width="1" stroke-opacity=".7" stroke-linejoin="round"/>
        <path d="M95,2.2 L98,3 L95,3.8Z" fill="${OUT}"/>
        <rect x="-9" y="0" width="9" height="6" fill="#b9b2a5" stroke="${OUT}" stroke-width="1" stroke-opacity=".7"/>
        <rect x="-15" y="0" width="6" height="6" rx="2" fill="#d98c8c" stroke="${OUT}" stroke-width="1" stroke-opacity=".7"/>
      </g>
      <g transform="translate(486,${by - 98})">
        <ellipse cx="44" cy="102" rx="44" ry="6" fill="#3b2414" opacity=".25" filter="url(#soft)"/>
        <path d="M44,38 C30,20 12,18 -2,34" stroke="#4e7d55" stroke-width="2" fill="none"/>
        <path d="M44,38 C54,14 72,6 88,10" stroke="#4e7d55" stroke-width="2" fill="none"/>
        <path d="M44,38 C42,18 46,0 52,-14" stroke="#4e7d55" stroke-width="2" fill="none"/>
        <path d="M70,52 C88,64 92,86 86,108" stroke="#4e7d55" stroke-width="2" fill="none"/>
        ${[[-2, 34, -60], [20, 22, -30], [52, -14, 8], [88, 10, 50], [66, 4, 20], [86, 108, 170], [90, 84, 120], [36, 8, -12]].map(([x, y, rot]) =>
          `<g transform="translate(${x},${y}) rotate(${rot}) scale(.62)"><path d="${POTHOS}" fill="url(#leafGrad)" stroke="#2f5a39" stroke-width="1.6"/><path d="M0,-2 L0,-40" stroke="#a9cf9c" stroke-width="1.4" opacity=".8"/></g>`).join('')}
        <path d="M12,44 H76 L68,100 H20Z" fill="url(#potGrad)" stroke="${OUT}" stroke-width="1.3" stroke-opacity=".75" stroke-linejoin="round"/>
        <rect x="8" y="36" width="72" height="12" rx="2" fill="url(#potGrad)" stroke="${OUT}" stroke-width="1.3" stroke-opacity=".75"/>
        <rect x="8" y="36" width="72" height="3" fill="#fff" opacity=".2"/>
        <ellipse cx="44" cy="37" rx="32" ry="3" fill="#3d2a1e"/>
      </g>
    </g>`;
  }

  _speckles(cx, cy, rx, ry, n, colors, seed) {
    const R = rng(seed);
    let s = '';
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R());
      s += `<circle cx="${f1(cx + Math.cos(a) * d * rx)}" cy="${f1(cy + Math.sin(a) * d * ry)}" r="${f1(0.5 + R() * 1.1)}" fill="${colors[i % colors.length]}" opacity="${f1(0.4 + R() * 0.5)}"/>`;
    }
    return s;
  }

  // ------------------------------------------------------------- pieces --
  _stripes(color) {
    const { topY, botY } = this.cup;
    const out = [];
    const R = rng(7);
    for (let i = 0; i < 7; i++) {
      const fx = -0.85 + i * 0.28 + R() * 0.06;
      const y0 = this.fullY - 6;
      const len = (botY - topY) * (0.5 + R() * 0.38);
      const x0 = CX + fx * this.hwAt(y0);
      const w = 7 + R() * 7;
      const d = `M${f1(x0)},${y0} c${f1(-6 + R() * 12)},${f1(len * 0.3)} ${f1(10 - R() * 20)},${f1(len * 0.62)} ${f1(-3 + R() * 6)},${f1(len)} c-3,7 ${f1(w + 3)},7 ${f1(w)},0 c${f1(3 - R() * 6)},${f1(-len * 0.4)} ${f1(-8 + R() * 16)},${f1(-len * 0.7)} ${f1(-w + 2)},${f1(-len)} Z`;
      out.push(`<path d="${d}" fill="${color}" opacity=".7"/><path d="${d}" fill="none" stroke="${lighten(color, 0.4)}" stroke-width="1" opacity=".5" transform="translate(-1.5,0)"/>`);
    }
    return out.join('');
  }

  _strawberries() {
    const out = [];
    const spots = [[-0.55, 0.16, -20], [0.5, 0.44, 25], [-0.32, 0.7, 8]];
    for (const [fx, fy, rot] of spots) {
      const y = this.emptyY - fy * (this.emptyY - this.fullY);
      const x = CX + fx * this.hwAt(y);
      const R = rng(Math.round(x));
      const seeds = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * TAU, rr = 15 + R() * 2;
        const sx = f1(Math.cos(a) * rr * 0.85), sy = f1(Math.sin(a) * rr + 2);
        return `<ellipse cx="${sx}" cy="${sy}" rx="1" ry="1.6" fill="#f1d36a" transform="rotate(${f1(a * 57.3 + 90)} ${sx} ${sy})"/>`;
      }).join('');
      out.push(`<g transform="translate(${f1(x)},${f1(y)}) rotate(${rot})">
        <path d="M0,-20 C15,-21 22,-8 19,5 C16,16 6,23 0,25 C-6,23 -16,16 -19,5 C-22,-8 -15,-21 0,-20Z" fill="url(#berryGrad)" stroke="#8c1426" stroke-width="1" stroke-opacity=".6"/>
        <path d="M0,-12 C4,-6 4,6 0,14 C-4,6 -4,-6 0,-12Z" fill="#fff4f2" opacity=".75"/>
        ${[-50, -25, 25, 50, 155, 205].map(a => `<path d="M0,0 L${f1(Math.sin(a / 57.3) * 13)},${f1(-Math.cos(a / 57.3) * 13 + 2)}" stroke="#fff" stroke-width=".8" opacity=".5"/>`).join('')}
        ${seeds}
        <path d="M-12,-14 C-8,-18 -3,-19 2,-19" stroke="#fff" stroke-width="1.6" opacity=".55" fill="none"/>
      </g>`);
    }
    const [fx, fy] = spots[1];
    const y = this.emptyY - fy * (this.emptyY - this.fullY);
    this._berryAnchor = [CX + fx * this.hwAt(y) + 12, y];
    return out.join('');
  }

  _boba() {
    const { botY } = this.cup;
    const out = [];
    const r = 8.5;
    let row = 0, count = 0;
    while (count < 24 && row < 3) {
      const y = botY - r - 1 - row * (r * 1.55);
      const hw = this.hwAt(y) - r - 3;
      const step = r * 2.1;
      const n = Math.floor((hw * 2) / step) + 1;
      const startX = CX - ((n - 1) * step) / 2 + (row % 2 ? step / 2 : 0);
      for (let i = 0; i < n && count < 24; i++) {
        const x = startX + i * step + Math.sin(i * 7.3 + row) * 1.5;
        if (Math.abs(x - CX) > hw) continue;
        out.push(`<g class="boba"><circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="url(#bobaGrad)"/>
          <ellipse cx="${f1(x - 2.8)}" cy="${f1(y - 3.2)}" rx="2.6" ry="1.7" fill="#fff" opacity=".6"/>
          <path d="M${f1(x + 3)},${f1(y + 5.5)} a6,6 0 0 0 4,-4" stroke="#a07a5c" stroke-width="1" opacity=".55" fill="none"/></g>`);
        count++;
      }
      row++;
    }
    return out.reverse().join('');
  }

  _ice(liq) {
    this.iceSpots = [[-50, -5, -14], [8, -13, 9], [52, -3, 20]];
    return this.iceSpots.map(([x, y, rot], i) => `
      <clipPath id="iceClip${i}"><rect x="-18" y="-18" width="36" height="36" rx="7"/></clipPath>
      <g id="ice${i}" transform="translate(${x},${y}) rotate(${rot})">
        <rect x="-18" y="-18" width="36" height="36" rx="7" fill="url(#iceGrad)"/>
        <g clip-path="url(#iceClip${i})">
          <g id="iceTint${i}"><rect x="-40" y="0" width="80" height="80" fill="${liq}" opacity=".45"/></g>
          <path d="M-18,-18 L-9,-9 M18,-18 L9,-9 M-18,18 L-9,9 M18,18 L9,9" stroke="#fff" stroke-width="1.2" opacity=".75"/>
          <rect x="-9" y="-9" width="18" height="18" rx="3" fill="#fff" fill-opacity=".18" stroke="#fff" stroke-opacity=".7" stroke-width="1"/>
          <path d="M-14,-12 Q-12,-15 -6,-15" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        </g>
        <rect x="-18" y="-18" width="36" height="36" rx="7" fill="none" stroke="#5e8592" stroke-opacity=".55" stroke-width="1.1"/>
      </g>`).join('');
  }

  _foam() {
    const R = rng(19);
    let s = '<g id="foamG">';
    for (let i = 0; i < 46; i++) {
      const a = R() * TAU, d = Math.sqrt(R());
      s += `<circle cx="${f1(Math.cos(a) * d * 86)}" cy="${f1(Math.sin(a) * d * 9)}" r="${f1(0.6 + R() * 1.4)}" fill="#fff" fill-opacity=".55" stroke="#8a6a4a" stroke-opacity=".18" stroke-width=".6"/>`;
    }
    return s + '</g>';
  }

  _heart() {
    return `<g id="heartG" transform="translate(4,0) scale(1.7,.5)">
      <path d="${HEART}" fill="#fbf4e8" stroke="#d9b98f" stroke-width="1.2"/>
      <path d="${HEART}" fill="none" stroke="#c99a6a" stroke-width="1.6" opacity=".65" transform="scale(.7) translate(0,3)"/>
      <path d="${HEART}" fill="none" stroke="#c99a6a" stroke-width="1.8" opacity=".55" transform="scale(.42) translate(0,6)"/>
      <path d="M0,-22 L0,12" stroke="#c99a6a" stroke-width="1.6" opacity=".7"/>
    </g>`;
  }

  _cream() {
    // Piped swirl seen from slightly above: lower tiers first, each upper
    // tier sits on the one below with a soft contact shadow.
    const tiers = [[-4, 92, 30], [-30, 72, 27], [-54, 52, 24], [-75, 32, 20]];
    let s = `<ellipse cx="0" cy="4" rx="96" ry="10" fill="#4a3020" opacity=".22" filter="url(#soft)"/><g id="cream">`;
    tiers.forEach(([yc, rx, h], idx) => {
      const ry = rx * 0.26;
      if (idx > 0) s += `<ellipse cx="2" cy="${f1(yc + ry * 0.5)}" rx="${f1(rx * 1.02)}" ry="${f1(ry * 0.9)}" fill="#8a7055" opacity=".28" filter="url(#soft)"/>`;
      s += `<path d="M${-rx},${yc} A${rx},${f1(ry)} 0 0 0 ${rx},${yc} C${rx + 3},${f1(yc - h * 0.75)} ${f1(rx * 0.6)},${f1(yc - h * 1.05)} 0,${yc - h} C${f1(-rx * 0.6)},${f1(yc - h * 1.05)} ${-rx - 3},${f1(yc - h * 0.75)} ${-rx},${yc}Z" fill="url(#creamGrad)" stroke="${OUT}" stroke-width="1.1" stroke-opacity=".4"/>`;
      // star-tip ridges spiral up and around the tier
      for (let k = -5; k <= 5; k++) {
        const u = k / 6;
        const xb = rx * u, yb = yc + ry * Math.sqrt(1 - u * u) - 1;
        const xt = rx * (u * 0.55 + 0.12), yt = yc - h * 0.82;
        s += `<path d="M${f1(xb)},${f1(yb)} C${f1(xb * 1.08 + 2)},${f1(yc - h * 0.25)} ${f1(xt + rx * 0.08)},${f1(yc - h * 0.6)} ${f1(xt)},${f1(yt)}" stroke="#b9a68f" stroke-opacity=".55" stroke-width="1" fill="none"/>`;
        if (k < 1) s += `<path d="M${f1(xb + 3)},${f1(yb - 2)} C${f1(xb * 1.04 + 5)},${f1(yc - h * 0.25)} ${f1(xt + rx * 0.08 + 3)},${f1(yc - h * 0.6)} ${f1(xt + 2.5)},${f1(yt + 2)}" stroke="#fff" stroke-opacity=".85" stroke-width="1.2" fill="none"/>`;
      }
    });
    s += `<path d="M-10,-93 C-10,-106 2,-116 11,-127 C12,-115 15,-104 10,-93 Z" fill="url(#creamGrad)" stroke="${OUT}" stroke-width="1.1" stroke-opacity=".4"/>
      <path d="M-5,-96 C-4,-106 3,-113 9,-121" stroke="#fff" stroke-width="1.3" fill="none" opacity=".9"/>`;
    return s + '</g>';
  }

  _tops(onCream) {
    const has = this.has;
    const out = [];
    const R = rng(onCream ? 11 : 23);
    const spot = () => {
      if (onCream) {
        for (;;) {
          const x = -82 + R() * 164, y = -104 + R() * 98;
          if ((x / 94) ** 2 + ((y + 8) / 104) ** 2 < 0.8 && y > -100) return [x, y];
        }
      }
      const a = R() * TAU, d = Math.sqrt(R());
      return [Math.cos(a) * d * 72, Math.sin(a) * d * 7.5 - 1];
    };
    this._topAnchors = {};

    if (has('cinnamon')) {
      out.push(`<g>${Array.from({ length: 70 }, (_, i) => {
        const [x, y] = spot();
        return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(0.5 + R() * 1.1)}" fill="${i % 3 ? '#8a4520' : '#b0632f'}" opacity="${f1(0.45 + R() * 0.45)}"/>`;
      }).join('')}</g>`);
      this._topAnchors.cinnamon = onCream ? [-52, -38] : [-40, 0];
    }
    if (has('caramel')) {
      const d = onCream
        ? 'M-88,-12 Q-62,-36 -38,-20 T10,-30 T56,-22 T90,-12 M-64,-40 Q-42,-62 -20,-46 T24,-54 T64,-42 M-42,-66 Q-22,-84 0,-72 T44,-72'
        : 'M-64,-2 Q-46,-9 -26,-1 T14,-3 T62,1';
      const drips = onCream ? `<path d="M-84,-13 c1,6 -1,13 1,18 a2.8,2.8 0 0 0 5.5,0 c1,-6 -1,-11 0,-17Z M58,-21 c1,5 -1,10 1,14 a2.6,2.6 0 0 0 5,0 c1,-5 -1,-9 0,-14Z" fill="#c47a26"/>` : '';
      out.push(`<g fill="none" stroke-linecap="round">
        <path d="${d}" stroke="#5a2f0c" stroke-width="6" opacity=".25" transform="translate(1,2)"/>
        <path d="${d}" stroke="#c47a26" stroke-width="5"/>
        <path d="${d}" stroke="#f3c16e" stroke-width="1.4" transform="translate(-.6,-1.2)"/>
        ${drips}</g>`);
      this._topAnchors.caramel = onCream ? [62, -22] : [44, -1];
    }
    if (has('marshmallow')) {
      const pts = onCream ? [[-58, -30], [46, -30], [-20, -62], [22, -80]] : [[-46, -6], [-10, -10], [30, -5], [58, -9]];
      const cols = ['#fbf8f3', '#f6d7de', '#fbf8f3', '#f6d7de'];
      out.push(pts.map(([x, y], i) => `<g transform="translate(${x},${y}) rotate(${(i * 37) % 50 - 25})">
        <rect x="-10" y="-6" width="20" height="13" rx="3" fill="${cols[i]}" stroke="${OUT}" stroke-width="1" stroke-opacity=".45"/>
        <rect x="-10" y="-6" width="20" height="13" rx="3" fill="url(#cylGrad)"/>
        <ellipse cx="0" cy="-6" rx="10" ry="3.6" fill="${lighten(cols[i], 0.5)}" stroke="${OUT}" stroke-width="1" stroke-opacity=".35"/></g>`).join(''));
      this._topAnchors.marshmallow = pts[1];
    }
    if (has('sprinkles')) {
      const cols = ['#e3829f', '#79abd0', '#ecc75f', '#86bf93', '#a991cf', '#ec956c'];
      out.push(`<g>${Array.from({ length: onCream ? 34 : 22 }, (_, i) => {
        const [x, y] = spot();
        const a = Math.floor(R() * 180);
        return `<g transform="rotate(${a} ${f1(x)} ${f1(y)})"><rect x="${f1(x - 4.5)}" y="${f1(y - 1.3)}" width="9" height="2.6" rx="1.3" fill="${cols[i % cols.length]}"/><path d="M${f1(x - 3)},${f1(y - 0.5)} H${f1(x + 3)}" stroke="#fff" stroke-width=".7" opacity=".6"/></g>`;
      }).join('')}</g>`);
      this._topAnchors.sprinkles = onCream ? [-30, -62] : [-20, -2];
    }
    if (has('sakura')) {
      const pts = onCream ? [[-42, -56], [32, -34], [-64, -12], [14, -86], [60, -14]] : [[-52, -2], [-14, -6], [24, 2], [56, -4], [4, 5]];
      out.push(pts.map(([x, y], i) => `<g transform="translate(${x},${y}) rotate(${i * 67}) scale(${onCream ? 1 : '1,.6'})">
        <path d="M0,0 C-8,-6 -8,-15 -1,-18 L1,-14 L3,-18 C10,-15 10,-6 0,0Z" fill="url(#petalGrad)" stroke="#c9718c" stroke-width=".8" stroke-opacity=".7"/>
        <path d="M0,-1 L1,-12" stroke="#e58aa6" stroke-width=".7"/></g>`).join(''));
      this._topAnchors.sakura = pts[1];
    }
    if (has('mint')) {
      const [x, y] = onCream ? [-28, -96] : [-34, -6];
      out.push(`<g transform="translate(${x},${y})">
        <path d="M0,4 C-2,0 -1,-4 2,-8" stroke="#4e8a49" stroke-width="2" fill="none"/>
        ${[[-150, 30, 12], [-30, 34, 13], [-95, 26, 10]].map(([rot, len, wid]) => `<g transform="rotate(${rot})">
          <path d="${leafPath(len, wid)}" fill="url(#mintGrad)" stroke="#2f6634" stroke-width=".9" stroke-linejoin="round"/>
          <path d="M1,0 L${len - 3},0" stroke="#c4e8b4" stroke-width="1"/>
          ${[0.3, 0.5, 0.7].map(t => `<path d="M${f1(len * t)},0 l${f1(len * 0.14)},${f1(-wid * 0.55)} M${f1(len * t)},0 l${f1(len * 0.14)},${f1(wid * 0.5)}" stroke="#c4e8b4" stroke-width=".6" opacity=".8"/>`).join('')}
        </g>`).join('')}</g>`);
      this._topAnchors.mint = [x - 22, y - 8];
    }
    if (has('cherry')) {
      const [x, y] = onCream ? [5, -124] : [22, -12];
      out.push(`<g transform="translate(${x},${y})">
        <path d="M1,-11 C3,-26 11,-36 23,-43" stroke="#5b3a1f" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        <path d="M1,-11 C3,-26 11,-36 23,-43" stroke="#9c7848" stroke-width="1" fill="none" transform="translate(-.6,-.4)"/>
        <ellipse cx="2" cy="12" rx="12" ry="3" fill="#000" opacity=".15"/>
        <circle r="13.5" fill="url(#cherryGrad)" stroke="#5a0612" stroke-width="1" stroke-opacity=".5"/>
        <path d="M-4,-12 Q1,-9 6,-12" stroke="#5a0612" stroke-width="1.2" fill="none" opacity=".6"/>
        <ellipse cx="-5.5" cy="-5" rx="4.2" ry="2.6" fill="#fff" opacity=".85" transform="rotate(-35 -5.5 -5)"/>
        <circle cx="4" cy="6" r="1.4" fill="#fff" opacity=".4"/></g>`);
      this._topAnchors.cherry = [x + 11, y - 2];
    }
    return out.join('');
  }

  // Paper straw, drawn twice (refracted below the surface, plain above).
  _straw(tag) {
    const { topY, botY, topHW, botHW } = this.cup;
    const x1 = CX + botHW * 0.25, y1 = botY - 14;
    const x2 = CX + topHW * 0.62, y2 = topY - (this.cup.saucer ? 70 : 96);
    this._strawTop = [x2 - 3, y2 + 34];
    const w = 15;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const stripes = Array.from({ length: Math.ceil(len / 20) + 2 }, (_, i) =>
      `<path d="M${i * 20 - 10},${w / 2} L${i * 20},${-w / 2} L${i * 20 + 8},${-w / 2} L${i * 20 - 2},${w / 2}Z" fill="#b8544c"/>`).join('');
    return `<g transform="translate(${f1(x1)},${y1}) rotate(${f1(ang)})">
      <defs>
        <clipPath id="strawClip${tag}"><rect x="0" y="${-w / 2}" width="${f1(len)}" height="${w}"/></clipPath>
        <linearGradient id="strawShade${tag}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".3" stop-color="#fff" stop-opacity=".45"/>
          <stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/>
        </linearGradient>
      </defs>
      <rect x="0" y="${-w / 2}" width="${f1(len)}" height="${w}" fill="#f6f0e4"/>
      <g clip-path="url(#strawClip${tag})">${stripes}</g>
      <rect x="0" y="${-w / 2}" width="${f1(len)}" height="${w}" fill="url(#strawShade${tag})"/>
      <rect x="0" y="${-w / 2}" width="${f1(len)}" height="${w}" fill="none" stroke="${OUT}" stroke-width="1.2" stroke-opacity=".8"/>
      <ellipse cx="${f1(len)}" cy="0" rx="2.6" ry="${w / 2}" fill="#3b2a22" stroke="${OUT}" stroke-width="1"/>
    </g>`;
  }

  _condensation() {
    const { topY, botY } = this.cup;
    const R = rng(5);
    let s = '<g class="drops">';
    for (let i = 0; i < 16; i++) {
      const y = topY + 40 + R() * (botY - topY - 70);
      const hw = this.hwAt(y) - 12;
      const x = CX - hw * 0.3 + R() * hw * 1.2;
      const r = 1.6 + R() * 2.6;
      if (i % 6 === 0) s += `<path d="M${f1(x)},${f1(y - 18 - R() * 14)} L${f1(x)},${f1(y)}" stroke="#fff" stroke-width="1.4" opacity=".35"/>`;
      s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * 1.25)}" fill="#fff" fill-opacity=".14" stroke="#4f7378" stroke-opacity=".38" stroke-width=".8"/>
        <circle cx="${f1(x - r * 0.35)}" cy="${f1(y - r * 0.4)}" r="${f1(r * 0.32)}" fill="#fff" opacity=".9"/>
        <path d="M${f1(x - r * 0.7)},${f1(y + r * 0.6)} Q${f1(x)},${f1(y + r * 1.25)} ${f1(x + r * 0.7)},${f1(y + r * 0.6)}" stroke="#fff" stroke-width=".8" opacity=".7" fill="none"/>`;
    }
    return s + '</g>';
  }

  _lemon(x, y) {
    this._lemonAt = [x, y];
    const segs = 9;
    let wedges = '';
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU + 0.05, a1 = ((i + 1) / segs) * TAU - 0.05;
      const rr = 27;
      wedges += `<path d="M${f1(Math.cos(a0) * 3.5)},${f1(Math.sin(a0) * 3.5)} L${f1(Math.cos(a0) * rr)},${f1(Math.sin(a0) * rr)} A${rr},${rr} 0 0 1 ${f1(Math.cos(a1) * rr)},${f1(Math.sin(a1) * rr)} Z" fill="url(#pulpGrad)" stroke="#e9c74c" stroke-width=".6"/>`;
      const am = (a0 + a1) / 2;
      wedges += `<path d="M${f1(Math.cos(am) * 9)},${f1(Math.sin(am) * 9)} L${f1(Math.cos(am) * 20)},${f1(Math.sin(am) * 20)}" stroke="#fffbe0" stroke-width="1.2" opacity=".75" stroke-linecap="round"/>`;
    }
    return `<g transform="translate(${x},${y}) rotate(-16)">
      <ellipse cx="3" cy="4" rx="36" ry="36" fill="#3b2414" opacity=".15" filter="url(#soft)"/>
      <circle r="36" fill="url(#rindGrad)" stroke="#9d7a12" stroke-width="1.1" stroke-opacity=".7"/>
      <circle r="31.5" fill="#fbf5d9"/>
      ${wedges}
      <circle r="3.5" fill="#fbf5d9"/>
      <ellipse cx="9" cy="-6" rx="1.6" ry="3" fill="#efe1ae" transform="rotate(30 9 -6)"/>
      <path d="M-26,-22 A34,34 0 0 1 4,-34" stroke="#fff" stroke-width="2" opacity=".55" fill="none" stroke-linecap="round"/>
      <path d="M0,22 L0,36" stroke="#6b5410" stroke-width="1.4" opacity=".6"/>
    </g>`;
  }

  _cookie(x, y) {
    this._cookieAt = [x, y];
    const star = sc => Array.from({ length: 10 }, (_, i) => {
      const rr = (i % 2 ? 15 : 33) * sc, a = -Math.PI / 2 + i * Math.PI / 5;
      return `${f1(rr * Math.cos(a))},${f1(rr * Math.sin(a))}`;
    }).join(' ');
    const R = rng(77);
    return `<g transform="translate(${x},${y}) rotate(14)">
      <polygon points="${star(1)}" fill="#3b2414" opacity=".18" filter="url(#soft)" transform="translate(3,5)"/>
      <polygon points="${star(1)}" fill="#a8692c" stroke-linejoin="round" stroke="#a8692c" stroke-width="5" transform="translate(0,2.5)"/>
      <polygon points="${star(1)}" fill="url(#cookieGrad)" stroke-linejoin="round" stroke="#c6873f" stroke-width="5"/>
      <polygon points="${star(1)}" fill="none" stroke-linejoin="round" stroke="${OUT}" stroke-width="1" stroke-opacity=".5"/>
      <polygon points="${star(0.72)}" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linejoin="round" opacity=".95"/>
      ${Array.from({ length: 9 }, () => `<circle cx="${f1(-8 + R() * 16)}" cy="${f1(-8 + R() * 16)}" r="${f1(0.9 + R() * 0.8)}" fill="${R() > 0.5 ? '#fff' : '#f2c6cf'}"/>`).join('')}
      ${Array.from({ length: 12 }, () => `<circle cx="${f1(-12 + R() * 24)}" cy="${f1(-12 + R() * 24)}" r=".6" fill="#9c5f27" opacity=".5"/>`).join('')}
    </g>`;
  }

  // -------------------------------------------------------------- labels --
  _buildLabels() {
    const g = this.refs.labels;
    this.labelDefs = [];
    if (!this.cfg.labels) { g.innerHTML = ''; return; }
    const add = (text, anchorFn) => this.labelDefs.push({ text: text.toUpperCase(), anchorFn });
    const floatPt = (x, y, scaled = true) => () => {
      const s = scaled ? this._floatScale : this._floatS;
      return [CX + x * s, this._sy + y * s];
    };
    const has = this.has;
    add(this.cfg.drink.name, () => {
      const y = (this._sy + this.cup.botY) / 2;
      return [CX - this.hwAt(y) * 0.45, Math.min(y, this.cup.botY - 12)];
    });
    if (has('straw')) add('Paper straw', () => this._strawTop);
    if (has('ice')) add('Ice', floatPt(-50, -8, false));
    if (has('cream')) add('Whipped cream', floatPt(80, -24));
    if (has('heart') && !has('cream')) add('Latte art', floatPt(14, 0, false));
    if (has('strawberry')) add('Strawberry', () => this._berryAnchor);
    if (has('boba')) add('Tapioca', () => [CX - 20, this.cup.botY - 10]);
    const names = { cherry: 'Cherry', mint: 'Mint', sprinkles: 'Sprinkles', caramel: 'Caramel', marshmallow: 'Marshmallow', cinnamon: 'Cinnamon', sakura: 'Sakura' };
    for (const id of Object.keys(names)) {
      if (has(id) && this._topAnchors[id]) add(names[id], floatPt(...this._topAnchors[id]));
    }
    if (has('lemon')) add('Lemon', () => [this._lemonAt[0] - 12, this._lemonAt[1]]);
    if (has('cookie')) add('Shortbread', () => [this._cookieAt[0] + 12, this._cookieAt[1]]);

    g.innerHTML = this.labelDefs.map(() => `<g class="label"><line stroke="${OUT}" stroke-width="1"/><circle r="2.4" fill="${OUT}"/><rect rx="9" height="18" fill="#f7f2e8" stroke="${OUT}" stroke-width="1.1"/><text fill="${OUT}" dominant-baseline="central" letter-spacing=".08em"></text></g>`).join('');
    [...g.children].forEach((el, i) => {
      const def = this.labelDefs[i];
      def.el = el;
      def.w = def.text.length * 7.1 + 16;
      el.querySelector('text').textContent = def.text;
      el.querySelector('rect').setAttribute('width', f1(def.w));
    });
  }

  _layoutLabels() {
    const defs = this.labelDefs;
    if (!defs || !defs.length) return;
    for (const d of defs) d.a = d.anchorFn() || [CX, 260];
    const left = defs.filter(d => d.a[0] < CX).sort((a, b) => a.a[1] - b.a[1]);
    const right = defs.filter(d => d.a[0] >= CX).sort((a, b) => a.a[1] - b.a[1]);
    const place = (list, side) => {
      let prev = -Infinity;
      for (const d of list) { d.y = Math.max(d.a[1], prev + 26, 24); prev = d.y; }
      const over = prev - (H - 50);
      if (over > 0) for (const d of list) d.y -= over;
      for (const d of list) {
        const edge = side === 'L' ? Math.min(150, d.a[0] - 60) : Math.max(450, d.a[0] + 60);
        const rx = side === 'L' ? Math.max(4, edge - d.w) : Math.min(W - 4 - d.w, edge);
        const el = d.el;
        const rect = el.querySelector('rect');
        rect.setAttribute('x', f1(rx)); rect.setAttribute('y', f1(d.y - 9));
        const t = el.querySelector('text');
        t.setAttribute('x', f1(rx + 8)); t.setAttribute('y', f1(d.y));
        const ln = el.querySelector('line');
        ln.setAttribute('x1', f1(side === 'L' ? rx + d.w : rx)); ln.setAttribute('y1', f1(d.y));
        ln.setAttribute('x2', f1(d.a[0])); ln.setAttribute('y2', f1(d.a[1]));
        const c = el.querySelector('circle');
        c.setAttribute('cx', f1(d.a[0])); c.setAttribute('cy', f1(d.a[1]));
      }
    };
    place(left, 'L');
    place(right, 'R');
  }
}

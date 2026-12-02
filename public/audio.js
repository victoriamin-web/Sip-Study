// Procedural study music + ambience + UI sound effects, all Web Audio.
// No audio files: every note, raindrop and vinyl crackle is synthesised.

const midi = n => 440 * Math.pow(2, (n - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.track = null;
    this.trackId = 'none';
    this.volume = 0.6;
    this.sfxOn = true;
  }

  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    comp.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this._curve(this.volume);
    this.musicBus.connect(comp);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.55;
    this.sfxBus.connect(comp);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.6, 2.4);
    this.reverb.connect(this.musicBus);
    this.noise = this._noiseBuffers(6);
    this.crackle = this._crackleBuffer(7);
  }

  _curve(v) { return Math.pow(v, 1.6) * 0.9; }

  setVolume(v) {
    this.volume = v;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(this._curve(v), this.ctx.currentTime, 0.05);
  }

  play(id) {
    this.init();
    if (!this.ctx) return;
    this.stop();
    this.trackId = id;
    const T = TRACKS[id];
    if (T) this.track = new T(this);
  }

  stop() {
    if (this.track) { this.track.stop(); this.track = null; }
    this.trackId = 'none';
  }

  get playing() { return !!this.track; }

  // ---------------------------------------------------------- buffers --
  _impulse(seconds, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _noiseBuffers(seconds) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0), p = pink.getChannelData(0), b = brown.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759;
      b2 = 0.96900 * b2 + x * 0.1538520; b3 = 0.86650 * b3 + x * 0.3104856;
      b4 = 0.55000 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.0168980;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
      last = (last + 0.02 * x) / 1.02; b[i] = last * 3.5;
    }
    // Cross-fade the loop seam so it doesn't click.
    for (const d of [w, p, b]) {
      const f = 2048;
      for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[len - f + i] * (1 - t); }
    }
    return { white, pink, brown };
  }

  _crackleBuffer(seconds) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.012;
    const pops = seconds * 22;
    for (let k = 0; k < pops; k++) {
      const at = Math.floor(Math.random() * (len - 200));
      const amp = Math.random() < 0.1 ? rand(0.5, 0.9) : rand(0.08, 0.3);
      for (let j = 0; j < 40; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 6);
    }
    return buf;
  }

  // ------------------------------------------------------------- sfx --
  _blip(freq, t, dur, type = 'sine', gain = 0.2, toFreq) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  sfx(name) {
    if (!this.sfxOn) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    switch (name) {
      case 'pop': this._blip(480, t, 0.12, 'sine', 0.18, 880); break;
      case 'unpop': this._blip(700, t, 0.12, 'sine', 0.14, 380); break;
      case 'tick': this._blip(1200, t, 0.04, 'triangle', 0.05); break;
      case 'coin':
        this._blip(1318.5, t, 0.12, 'square', 0.05);
        this._blip(1760, t + 0.08, 0.45, 'square', 0.05);
        break;
      case 'unlock':
        [72, 76, 79, 84, 88].forEach((n, i) => this._blip(midi(n), t + i * 0.07, 0.5, 'triangle', 0.14));
        break;
      case 'done':
        [67, 72, 76, 79, 84].forEach((n, i) => this._blip(midi(n), t + i * 0.11, 0.9, 'triangle', 0.13));
        [0, 1, 2, 3].forEach(i => { this._blip(1318.5, t + 0.7 + i * 0.12, 0.1, 'square', 0.04); this._blip(1760, t + 0.76 + i * 0.12, 0.3, 'square', 0.04); });
        break;
      case 'sip': {
        const ctx = this.ctx;
        const src = ctx.createBufferSource(); src.buffer = this.noise.white;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4;
        bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        src.connect(bp).connect(g).connect(this.sfxBus);
        src.start(t, Math.random() * 3); src.stop(t + 0.5);
        break;
      }
      case 'error': this._blip(300, t, 0.18, 'triangle', 0.12, 200); break;
    }
  }
}

// ================================================================ tracks ==

class Track {
  constructor(engine, { send = 0.25, lowpass = 0 } = {}) {
    this.e = engine;
    const ctx = this.ctx = engine.ctx;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2);
    this.out.connect(engine.musicBus);
    this.sendGain = ctx.createGain();
    this.sendGain.gain.value = send;
    this.out.connect(this.sendGain).connect(engine.reverb);
    if (lowpass) {
      this.bus = ctx.createBiquadFilter();
      this.bus.type = 'lowpass'; this.bus.frequency.value = lowpass; this.bus.Q.value = 0.5;
      this.bus.connect(this.out);
    } else this.bus = this.out;
    this.sources = [];
    this.step = 0;
    this.next = ctx.currentTime + 0.15;
    this.setup?.();
    // Look far ahead so a backgrounded tab (timers throttled to ~1/s) keeps playing.
    this.timer = setInterval(() => this.pump(), 200);
    this.pump();
  }

  pump() {
    if (!this.schedule) return;
    const until = this.ctx.currentTime + 1.6;
    while (this.next < until) {
      this.schedule(this.step, this.next);
      this.next += this.stepDur(this.step);
      this.step++;
    }
  }

  stop() {
    clearInterval(this.timer);
    const t = this.ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(0.0001, g.value), t);
    g.exponentialRampToValueAtTime(0.0001, t + 0.5);
    setTimeout(() => {
      for (const s of this.sources) { try { s.stop(); } catch {} }
      this.out.disconnect();
    }, 1800);
  }

  loop(buffer, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer; s.loop = true;
    s.connect(dest);
    s.start(this.ctx.currentTime, Math.random() * buffer.duration);
    this.sources.push(s);
    return s;
  }

  // ------------------------------------------------------- instruments --
  env(t, attack, peak, decay, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t + dur + 0.1);
    return o;
  }

  panner(pan, dest) {
    if (!this.ctx.createStereoPanner) return dest;
    const p = this.ctx.createStereoPanner(); p.pan.value = pan; p.connect(dest); return p;
  }

  piano(t, note, vel = 0.5, dur = 2.4, dest = this.bus) {
    const ctx = this.ctx, f = midi(note);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2.2), t + dur);
    lp.connect(dest);
    const g = this.env(t, 0.005, vel * 0.16, dur, lp);
    [[1, 1], [2, 0.42], [3, 0.16], [4, 0.07]].forEach(([n, a], i) => {
      const og = ctx.createGain(); og.gain.value = a; og.connect(g);
      this.osc(i ? 'sine' : 'triangle', f * n, t, dur, og, (Math.random() - 0.5) * 4);
    });
  }

  rhodes(t, note, vel = 0.4, dur = 2.5, dest = this.bus) {
    const ctx = this.ctx, f = midi(note);
    const g = this.env(t, 0.012, vel * 0.13, dur, dest);
    this.osc('sine', f, t, dur, g, -4);
    this.osc('sine', f, t, dur, g, 5);
    const tine = this.env(t, 0.003, vel * 0.05, 0.35, dest);
    this.osc('sine', f * 4.01, t, 0.4, tine);
    const bell = ctx.createGain(); bell.gain.value = 0.18; bell.connect(g);
    this.osc('triangle', f * 2, t, dur, bell);
  }

  bass(t, note, vel = 0.5, dur = 0.6, dest = this.bus) {
    const ctx = this.ctx, f = midi(note);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.connect(dest);
    const g = this.env(t, 0.01, vel * 0.42, dur, lp);
    this.osc('triangle', f, t, dur, g);
    this.osc('sine', f, t, dur, g);
  }

  noiseHit(t, { type = 'highpass', freq = 6000, q = 0.7, dur = 0.05, gain = 0.1, attack = 0.002, buf = 'white', pan = 0, dest = this.bus }) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.e.noise[buf];
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.env(t, attack, gain, dur, pan ? this.panner(pan, dest) : dest);
    s.connect(f).connect(g);
    s.start(t, Math.random() * 4); s.stop(t + attack + dur + 0.05);
  }

  kick(t, vel = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = this.env(t, 0.003, 0.55 * vel, 0.32, this.bus);
    o.connect(g); o.start(t); o.stop(t + 0.4);
  }
  snare(t, vel = 1) {
    this.noiseHit(t, { type: 'bandpass', freq: 1700, q: 0.8, dur: 0.18, gain: 0.16 * vel });
    const g = this.env(t, 0.002, 0.07 * vel, 0.08, this.bus);
    this.osc('triangle', 190, t, 0.1, g);
  }
  hat(t, vel = 1, open = false) {
    this.noiseHit(t, { freq: 7500, dur: open ? 0.22 : 0.035, gain: 0.07 * vel, pan: 0.2 });
  }
}

// ------------------------------------------------------------- lo-fi --
const LOFI_CHORDS = [
  { bass: 41, notes: [57, 60, 64, 67] }, // Fmaj9-ish
  { bass: 40, notes: [55, 59, 62, 67] }, // Em7
  { bass: 38, notes: [53, 57, 60, 64] }, // Dm9
  { bass: 36, notes: [52, 55, 59, 62] }, // Cmaj9
  { bass: 41, notes: [57, 60, 64, 67] },
  { bass: 40, notes: [55, 59, 62, 67] },
  { bass: 45, notes: [55, 60, 64, 67] }, // Am7
  { bass: 43, notes: [53, 57, 60, 62] }, // G9sus
];
class LofiTrack extends Track {
  constructor(e) { super(e, { send: 0.22, lowpass: 3000 }); }
  setup() {
    this.base = 60 / 72 / 4;
    this.mel = 76;
    const hiss = this.ctx.createGain(); hiss.gain.value = 0.5;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    hp.connect(hiss).connect(this.out);
    this.loop(this.e.crackle, hp);
  }
  stepDur(s) { return this.base * (s % 2 === 0 ? 1.18 : 0.82); }
  schedule(s, t) {
    const bar = Math.floor(s / 16), pos = s % 16;
    const ch = LOFI_CHORDS[bar % LOFI_CHORDS.length];
    if (pos === 0) ch.notes.forEach((n, i) => this.rhodes(t + i * 0.018, n, 0.36, 3.2));
    if (pos === 10 && chance(0.45)) ch.notes.slice(1).forEach((n, i) => this.rhodes(t + i * 0.015, n, 0.18, 1.3));
    if (pos === 0) this.bass(t, ch.bass, 0.6, 0.9);
    if (pos === 7 && chance(0.6)) this.bass(t, ch.bass + pick([7, 12]), 0.4, 0.3);
    if (pos === 10) this.bass(t, ch.bass, 0.5, 0.6);
    if (pos === 0 || pos === 10 || (pos === 7 && chance(0.25))) this.kick(t, pos === 7 ? 0.6 : 0.9);
    if (pos === 4 || pos === 12) this.snare(t, 0.75);
    if (pos % 2 === 0) this.hat(t, rand(0.35, 0.8), pos === 14 && chance(0.25));
    if (pos % 2 === 0 && chance(0.16)) {
      const scale = [69, 72, 74, 76, 79, 81, 84];
      const i = scale.indexOf(this.mel);
      const j = Math.max(0, Math.min(scale.length - 1, (i < 0 ? 3 : i) + pick([-2, -1, 1, 2])));
      this.mel = scale[j];
      this.rhodes(t, this.mel, 0.22, 1.2);
    }
  }
}

// -------------------------------------------------------------- jazz --
const Q = { m7: [3, 7, 10, 14], d7: [4, 10, 14, 21], M7: [4, 7, 11, 14], m7b5: [3, 6, 10, 15], M6: [4, 7, 9, 14] };
const SCALE = { m7: [0, 2, 3, 5, 7, 9, 10], d7: [0, 2, 4, 5, 7, 9, 10], M7: [0, 2, 4, 5, 7, 9, 11], m7b5: [0, 1, 3, 5, 6, 8, 10], M6: [0, 2, 4, 7, 9] };
const JAZZ = [
  [38, 'm7'], [43, 'd7'], [36, 'M7'], [45, 'd7'], [38, 'm7'], [43, 'd7'], [36, 'M7'], [36, 'M6'],
  [41, 'M7'], [46, 'd7'], [40, 'm7'], [45, 'd7'], [38, 'm7'], [43, 'd7'], [36, 'M7'], [36, 'M6'],
];
class JazzTrack extends Track {
  constructor(e) { super(e, { send: 0.3, lowpass: 5500 }); }
  setup() { this.beat = 60 / 126; this.phrase = 0; this.rest = 2; this.mel = 72; this.comp = []; }
  stepDur(s) { return this.beat * (s % 2 === 0 ? 0.66 : 0.34); } // swung 8ths
  schedule(s, t) {
    const bar = Math.floor(s / 8), pos = s % 8, beat = pos >> 1;
    const [root, q] = JAZZ[bar % JAZZ.length];
    const [nextRoot] = JAZZ[(bar + 1) % JAZZ.length];
    if (pos === 0) {
      // choose comping hits for this bar
      this.comp = [pick([1, 3]), pick([4, 5, 6, 7])];
      if (chance(0.3)) this.comp.push(0);
      // phrase / rest state for the melody
      if (this.phrase > 0) { this.phrase--; if (!this.phrase) this.rest = 1 + Math.floor(Math.random() * 3); }
      else if (--this.rest <= 0) this.phrase = 2 + Math.floor(Math.random() * 4);
    }
    // walking bass on every beat
    if (pos % 2 === 0) {
      let n;
      if (beat === 0) n = root;
      else if (beat === 3) n = nextRoot + pick([-1, 1, 7 - 12]);
      else n = root + pick(beat === 1 ? [Q[q][0], 2, 7] : [7, Q[q][0], 9, 12 - 2]);
      while (n < 33) n += 12; while (n > 50) n -= 12;
      this.bass(t, n, 0.55, this.beat * 0.92);
    }
    // ride cymbal: ding ding-da ding ding-da
    if (pos % 2 === 0 || pos === 3 || pos === 7) this.noiseHit(t, { freq: 7000, dur: pos % 2 ? 0.12 : 0.35, gain: pos % 2 ? 0.025 : 0.04, pan: 0.35 });
    if (pos === 2 || pos === 6) this.hat(t, 0.45);
    if (pos === 0 && chance(0.25)) this.kick(t, 0.35);
    // piano comping, shell voicings
    if (this.comp.includes(pos)) {
      let notes = Q[q].map(i => root + 12 + i);
      while (Math.min(...notes) < 52) notes = notes.map(n => n + 12);
      while (Math.min(...notes) > 62) notes = notes.map(n => n - 12);
      notes.forEach(n => this.piano(t + rand(0, 0.012), n, 0.26, rand(0.35, 1.1)));
    }
    // a little improvised melody
    if (this.phrase > 0 && chance(0.55)) {
      const sc = SCALE[q].map(i => root + i);
      const cand = [];
      for (let o = 24; o <= 48; o += 12) sc.forEach(n => { const m = n + o; if (m >= 66 && m <= 86) cand.push(m); });
      cand.sort((a, b) => Math.abs(a - this.mel) - Math.abs(b - this.mel));
      this.mel = pick(cand.slice(0, 5));
      this.piano(t, this.mel, pos % 2 ? 0.3 : 0.4, rand(0.25, 0.6));
    }
  }
}

// --------------------------------------------------------- classical --
const PRELUDE = [
  [48, 52, 55, 60, 64], [45, 52, 57, 60, 64], [41, 53, 57, 60, 65], [43, 50, 55, 59, 65],
  [40, 52, 55, 60, 67], [45, 52, 55, 61, 64], [50, 53, 57, 62, 65], [43, 53, 55, 59, 62],
  [40, 52, 55, 59, 64], [45, 52, 57, 60, 64], [38, 53, 57, 60, 65], [43, 50, 53, 59, 62],
  [36, 52, 55, 60, 64], [41, 53, 57, 60, 64], [43, 53, 57, 60, 62], [48, 52, 55, 60, 64],
];
const PATTERN = [0, 1, 2, 3, 4, 2, 3, 4];
class ClassicalTrack extends Track {
  constructor(e) { super(e, { send: 0.5 }); }
  setup() { this.base = 60 / 64 / 4; }
  stepDur() { return this.base; }
  schedule(s, t) {
    const bar = Math.floor(s / 16), pos = s % 16;
    const ch = PRELUDE[bar % PRELUDE.length];
    const idx = PATTERN[pos % 8];
    const durs = [4.2, 3.4, 1.8, 1.6, 1.6];
    const vel = (pos % 8 === 0 ? 0.55 : pos % 8 === 1 ? 0.45 : 0.36) * (pos >= 8 ? 0.92 : 1);
    this.piano(t + rand(0, 0.01), ch[idx], vel, durs[idx]);
  }
}

// ------------------------------------------------------------ ambient --
class RainTrack extends Track {
  constructor(e) { super(e, { send: 0.15 }); }
  setup() {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
    const body = ctx.createGain(); body.gain.value = 0.55;
    lp.connect(body).connect(this.bus);
    this.loop(this.e.noise.pink, lp);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.4;
    const sizzle = ctx.createGain(); sizzle.gain.value = 0.06;
    bp.connect(sizzle).connect(this.bus);
    this.loop(this.e.noise.white, bp);
    this.body = body;
  }
  stepDur() { return 0.05; }
  schedule(s, t) {
    if (s % 40 === 0) this.body.gain.setTargetAtTime(rand(0.4, 0.65), t, 1.5);
    const n = chance(0.5) ? 1 : 0 + (chance(0.15) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const tt = t + rand(0, 0.05);
      const big = chance(0.12);
      const f = big ? rand(500, 900) : rand(1800, 4500);
      const o = this.ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.55, tt + 0.03);
      const g = this.env(tt, 0.002, big ? 0.05 : rand(0.008, 0.03), big ? 0.08 : 0.04, this.panner(rand(-0.8, 0.8), this.bus));
      o.connect(g); o.start(tt); o.stop(tt + 0.15);
    }
  }
}

class CafeTrack extends Track {
  constructor(e) { super(e, { send: 0.3 }); }
  setup() {
    const ctx = this.ctx;
    this.voices = [[420, 0.9], [900, 1.2], [1700, 1.5]].map(([f, q]) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0.25;
      bp.connect(g).connect(this.bus);
      this.loop(this.e.noise.pink, bp);
      return { g, bp, f };
    });
    const room = ctx.createBiquadFilter(); room.type = 'lowpass'; room.frequency.value = 300;
    const rg = ctx.createGain(); rg.gain.value = 0.35;
    room.connect(rg).connect(this.bus);
    this.loop(this.e.noise.brown, room);
  }
  stepDur() { return 0.08; }
  schedule(s, t) {
    for (const v of this.voices) {
      if (chance(0.35)) v.g.gain.setTargetAtTime(rand(0.08, 0.42), t, rand(0.05, 0.25));
      if (chance(0.1)) v.bp.frequency.setTargetAtTime(v.f * rand(0.8, 1.25), t, 0.2);
    }
    if (chance(0.012)) { // spoon on porcelain
      const f = rand(2600, 4200), pan = rand(-0.7, 0.7);
      for (let k = 0; k < (chance(0.5) ? 2 : 1); k++) {
        const tt = t + k * rand(0.09, 0.16);
        const g = this.env(tt, 0.001, rand(0.015, 0.035), 0.35, this.panner(pan, this.bus));
        this.osc('sine', f, tt, 0.4, g); this.osc('sine', f * 1.51, tt, 0.25, g);
      }
    }
    if (chance(0.006)) this.noiseHit(t, { type: 'bandpass', freq: 1800, q: 2, dur: 0.07, gain: 0.05, pan: rand(-0.6, 0.6) });
  }
}

class FireTrack extends Track {
  constructor(e) { super(e, { send: 0.1 }); }
  setup() {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    this.rumble = ctx.createGain(); this.rumble.gain.value = 0.7;
    lp.connect(this.rumble).connect(this.bus);
    this.loop(this.e.noise.brown, lp);
  }
  stepDur() { return 0.05; }
  schedule(s, t) {
    if (s % 30 === 0) this.rumble.gain.setTargetAtTime(rand(0.45, 0.85), t, 0.8);
    if (chance(0.3)) this.noiseHit(t + rand(0, 0.05), { freq: rand(1500, 5000), q: 1, dur: rand(0.004, 0.025), gain: rand(0.03, 0.18), pan: rand(-0.5, 0.5) });
    if (chance(0.02)) this.noiseHit(t, { type: 'bandpass', freq: rand(300, 700), q: 1.5, dur: 0.08, gain: 0.25 });
  }
}

class WhiteTrack extends Track {
  constructor(e) { super(e, { send: 0 }); }
  setup() {
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
    const g = this.ctx.createGain(); g.gain.value = 0.16;
    lp.connect(g).connect(this.bus);
    this.loop(this.e.noise.white, lp);
  }
}

class BrownTrack extends Track {
  constructor(e) { super(e, { send: 0 }); }
  setup() {
    const g = this.ctx.createGain(); g.gain.value = 0.55;
    g.connect(this.bus);
    this.loop(this.e.noise.brown, g);
  }
}

const TRACKS = {
  lofi: LofiTrack, jazz: JazzTrack, classical: ClassicalTrack,
  rain: RainTrack, cafe: CafeTrack, fire: FireTrack, white: WhiteTrack, brown: BrownTrack,
};

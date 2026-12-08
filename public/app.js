import { DRINKS, TOPPINGS, MUSIC, MIN_DURATION, MAX_DURATION, DURATION_STEP, coinsFor, coinsForAbandon, byId } from './catalog.js';
import { SoundEngine } from './audio.js';
import { Bar } from './bar.js';
import { fitStage } from './fit.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
fitStage(stage);

// Positions on the stage (they follow the background art).
const DRINK_ROWS = [[182, 240], [242, 302], [303, 363], [364, 425], [426, 486], [487, 546]];
const HOUR_Y = [217, 270, 324, 380, 434];
const BGM_Y = [643.5, 685, 726, 768, 810];
const TILE_X = [390, 484, 578, 672, 766], TILE_Y = [646, 742];

const S = { me: null, receivedAt: 0, completing: false };
const sound = new SoundEngine();
const bar = new Bar($('bar'));
const fmtInt = n => n.toLocaleString('en-US');
const LOCK = '<svg viewBox="0 0 11 13" aria-hidden="true"><rect x="1" y="5.5" width="9" height="6.5" rx="1"/><path d="M3 5.5V4a2.5 2.5 0 0 1 5 0v1.5"/></svg>';

// ---------------------------------------------------------------- api --
async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (method !== 'GET') { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body || {}); }
  const r = await fetch(url, opts);
  if (r.status === 401) { location.replace('/login'); throw new Error('Please log in'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = r.status; e.data = data; throw e; }
  return data;
}

function apply(state) {
  S.me = state;
  S.receivedAt = Date.now();
  render();
}

const prefs = () => S.me.prefs;
const active = () => S.me?.active;
const owns = (bucket, id) => S.me.owned[bucket].includes(id);

function elapsedMs() {
  const a = active();
  if (!a) return 0;
  return a.elapsedMs + (a.pausedAt ? 0 : (Date.now() - S.receivedAt) * S.me.timeScale);
}
function remainingMs() {
  const a = active();
  return a ? Math.max(0, a.durationMin * 60e3 - elapsedMs()) : prefs().durationMin * 60e3;
}

let saveTimer = null;
function savePrefs(patch) {
  Object.assign(S.me.prefs, patch);
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api('PUT', '/api/prefs', S.me.prefs).then(r => { S.me.prefs = r.prefs; render(); }).catch(e => toast(e.message));
  }, 250);
}

// ------------------------------------------------------------- build --
function build() {
  const list = $('drinkList');
  DRINKS.forEach((d, i) => {
    const [top, bottom] = DRINK_ROWS[i];
    const b = document.createElement('button');
    b.className = 'drink'; b.type = 'button'; b.dataset.id = d.id;
    b.style.top = top + 'px'; b.style.height = (bottom - top) + 'px';
    b.innerHTML = `<span class="sr-only">${d.name}</span>`;
    b.addEventListener('click', () => chooseDrink(d));
    list.append(b);
  });

  const tops = $('toppings');
  TOPPINGS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'tile'; b.type = 'button'; b.dataset.id = t.id;
    b.style.left = TILE_X[i % 5] + 'px'; b.style.top = TILE_Y[Math.floor(i / 5)] + 'px';
    b.title = t.name;
    b.innerHTML = `<img class="ico" src="/img/top-${t.id}.png" alt=""><span class="sr-only">${t.name}</span>`;
    b.addEventListener('click', () => toggleTopping(t));
    tops.append(b);
  });

  const bgm = $('bgm');
  MUSIC.forEach((m, i) => {
    const b = document.createElement('button');
    b.className = 'track'; b.type = 'button'; b.dataset.id = m.id;
    b.setAttribute('role', 'radio');
    b.style.top = (BGM_Y[i] - 20) + 'px';
    b.innerHTML = `<span class="sr-only">${m.name}</span>`;
    b.addEventListener('click', () => chooseTrack(m.id));
    bgm.append(b);
  });

  const timer = $('timer');
  for (let m = MIN_DURATION, i = 0; m <= MAX_DURATION; m += DURATION_STEP, i++) {
    const b = document.createElement('button');
    b.className = 'hour'; b.type = 'button'; b.dataset.min = m;
    b.setAttribute('role', 'radio');
    b.style.top = (HOUR_Y[i] - 25) + 'px';
    b.textContent = `${m / 60} h`;
    b.addEventListener('click', () => chooseDuration(m));
    timer.append(b);
  }

  $('startBtn').addEventListener('click', start);
  $('pauseBtn').addEventListener('click', pauseResume);
  $('endBtn').addEventListener('click', end);
  $('logout').addEventListener('click', async () => {
    sound.stop();
    await api('POST', '/api/logout').catch(() => {});
    location.replace('/login');
  });
}

// ------------------------------------------------------------ render --
// The selected drink's icon sits over the highlight. When the highlight slides
// to another row, the icon fades out and comes back once it has arrived.
function placeIcon(id, top) {
  const ico = $('selIcon');
  if (ico.dataset.id === id) return;
  const first = !ico.dataset.id;
  ico.dataset.id = id;
  ico.style.transition = 'none'; ico.style.opacity = first ? '1' : '0';
  ico.src = `/img/icon-${id}.png`; ico.style.top = (top + 1) + 'px';
  if (!first) setTimeout(() => { ico.style.transition = ''; ico.style.opacity = '1'; }, 230);
}

function render() {
  if (!S.me) return;
  const p = prefs(), a = active();
  const drinkId = a ? a.drinkId : p.drinkId;
  const toppings = a ? a.toppings : p.toppings;
  const duration = a ? a.durationMin : p.durationMin;

  // drinks
  DRINKS.forEach((d, i) => {
    const b = document.querySelector(`.drink[data-id="${d.id}"]`);
    const on = d.id === drinkId, locked = !owns('drinks', d.id);
    b.classList.toggle('on', on);
    b.classList.toggle('locked', locked);
    b.setAttribute('aria-current', on ? 'true' : 'false');
    let price = b.querySelector('.price');
    if (locked && !price) { b.insertAdjacentHTML('beforeend', `<span class="price">${LOCK}${fmtInt(d.price)}</span>`); }
    if (!locked && price) price.remove();
    b.title = locked ? `${d.name}: unlock for ${d.price} coins` : d.name;
    if (on) {
      const top = Math.round((DRINK_ROWS[i][0] + DRINK_ROWS[i][1]) / 2) - 35;
      $('selDrink').style.top = top + 'px';
      placeIcon(d.id, top);
    }
  });
  const drink = byId(DRINKS, drinkId);
  $('drinkName').textContent = drink.name;
  const poem = $('poem');
  if (poem.dataset.id !== drink.id) {
    poem.dataset.id = drink.id;
    poem.replaceChildren(...drink.poem.flatMap((line, i) => i ? [document.createElement('br'), line] : [line]));
  }

  // toppings
  for (const t of TOPPINGS) {
    const b = document.querySelector(`.tile[data-id="${t.id}"]`);
    const locked = !owns('toppings', t.id);
    b.classList.toggle('locked', locked);
    b.classList.toggle('on', toppings.includes(t.id));
    b.setAttribute('aria-pressed', String(toppings.includes(t.id)));
    let price = b.querySelector('.price');
    if (locked && !price) b.insertAdjacentHTML('beforeend', `<span class="price">${LOCK}${fmtInt(t.price)}</span>`);
    if (!locked && price) price.remove();
    b.title = locked ? `${t.name}: unlock for ${t.price} coins` : t.name;
  }

  // music
  const mi = MUSIC.findIndex(m => m.id === p.music);
  $('radioOn').style.top = (BGM_Y[mi] - 14.5) + 'px';
  for (const b of document.querySelectorAll('.track')) b.setAttribute('aria-checked', String(b.dataset.id === p.music));
  const playing = sound.playing && sound.trackId === p.music;
  $('eq').classList.toggle('show', playing);
  $('eq').style.top = (BGM_Y[mi] - 11) + 'px';

  // timer
  $('timer').classList.toggle('locked', !!a);
  document.querySelectorAll('.hour').forEach((b, i) => {
    const on = Number(b.dataset.min) === duration;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
    if (on) $('selTime').style.top = (HOUR_Y[i] - 36) + 'px';
  });

  // actions
  $('startBtn').disabled = !!a;
  $('pauseBtn').disabled = !a;
  $('endBtn').disabled = !a;
  const paused = !!a?.pausedAt;
  $('pauseLabel').textContent = paused ? 'Resume' : 'Pause';
  $('pauseBtn').classList.toggle('resume', paused);

  $('coins').textContent = fmtInt(S.me.coins);
  bar.set({ drinkId, toppings });
  tick();
  stage.setAttribute('aria-busy', 'false');
}

function fmtClock(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
  return [h, m, ss].map(n => String(n).padStart(2, '0')).join(':');
}

function tick() {
  if (!S.me) return;
  const a = active();
  const rem = remainingMs();
  $('clock').textContent = fmtClock(rem);
  document.title = a ? `${fmtClock(rem)} · ${a.pausedAt ? 'Paused · ' : ''}Sip & Study` : 'Sip & Study';
  if (a && rem <= 0 && !a.pausedAt) complete();
}

let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function sfx(name) { if (prefs().sfx && sound.ready) sound.sfx(name); }

// ------------------------------------------------------------ dialog --
function ask({ title, text, ok = 'OK', cancel = null }) {
  const dlg = $('dialog');
  $('dlgTitle').textContent = title;
  $('dlgText').textContent = text;
  $('dlgOk').textContent = ok;
  $('dlgCancel').hidden = !cancel;
  if (cancel) $('dlgCancel').textContent = cancel;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise(res => dlg.addEventListener('close', () => res(dlg.returnValue === 'ok'), { once: true }));
}

// ----------------------------------------------------------- actions --
async function buy(kind, item) {
  if (S.me.coins < item.price) {
    sfx('error');
    return ask({ title: item.name, text: `Unlocks for ${fmtInt(item.price)} coins. You need ${fmtInt(item.price - S.me.coins)} more: keep studying!` });
  }
  const yes = await ask({ title: `Unlock ${item.name}?`, text: `This costs ${fmtInt(item.price)} of your ${fmtInt(S.me.coins)} coins.`, ok: 'Unlock', cancel: 'Not now' });
  if (!yes) return false;
  try {
    apply(await api('POST', '/api/buy', { kind, id: item.id }));
    sfx('unlock');
    return true;
  } catch (e) { toast(e.message); return false; }
}

const busy = () => { toast('Your drink is on the go. End it to make changes.'); sfx('error'); };

async function chooseDrink(d) {
  if (active()) return active().drinkId === d.id ? null : busy();
  if (!owns('drinks', d.id) && !(await buy('drink', d))) return;
  if (prefs().drinkId !== d.id) { sfx('pop'); savePrefs({ drinkId: d.id }); }
}

async function toggleTopping(t) {
  if (active()) return busy();
  if (!owns('toppings', t.id) && !(await buy('topping', t))) return;
  const cur = prefs().toppings;
  const on = cur.includes(t.id);
  sfx(on ? 'unpop' : 'pop');
  savePrefs({ toppings: on ? cur.filter(x => x !== t.id) : [...cur, t.id] });
}

function chooseDuration(m) {
  if (active()) return busy();
  if (prefs().durationMin !== m) { sfx('tick'); savePrefs({ durationMin: m }); }
}

function chooseTrack(id) {
  const p = prefs();
  if (p.music === id && sound.playing) {
    sound.stop();
    savePrefs({ playing: false });
  } else {
    sound.play(id);
    sound.setVolume(p.volume);
    savePrefs({ music: id, playing: true });
  }
}

async function start() {
  if (active()) return;
  sound.init();
  try {
    apply(await api('POST', '/api/session/start', prefs()));
    sfx('sip');
  } catch (e) { toast(e.message); }
}

async function pauseResume() {
  const a = active();
  if (!a) return;
  try {
    apply(await api('POST', `/api/session/${a.pausedAt ? 'resume' : 'pause'}`));
    sfx('tick');
  } catch (e) { toast(e.message); }
}

async function end() {
  const a = active();
  if (!a) return;
  const mins = Math.min(a.durationMin, Math.floor(elapsedMs() / 60e3));
  const keep = coinsForAbandon(mins);
  const yes = await ask({
    title: 'End this drink?',
    text: `You’ve studied ${mins} min. Ending now keeps ${fmtInt(keep)} coin${keep === 1 ? '' : 's'}; finishing the full ${a.durationMin / 60} h earns ${fmtInt(coinsFor(a.durationMin))}.`,
    ok: 'End it', cancel: 'Keep sipping',
  });
  if (!yes || !active()) return;
  try {
    const r = await api('POST', '/api/session/abandon');
    apply(r);
    bar.set({ level: 1 });
    ask({ title: 'Drink ended', text: r.reward.coins ? `You kept ${fmtInt(r.reward.coins)} coins for ${r.reward.minutes} min of study.` : 'No coins this time. Pour another when you’re ready.' });
  } catch (e) { toast(e.message); }
}

async function complete() {
  if (S.completing) return;
  S.completing = true;
  try {
    const name = byId(DRINKS, active().drinkId).name;
    const r = await api('POST', '/api/session/complete');
    apply(r);
    sfx('done');
    setTimeout(() => sfx('coin'), 500);
    await ask({ title: 'Cheers!', text: `You finished your ${name}. +${fmtInt(r.reward.coins)} coins for ${r.reward.minutes / 60} h of study.`, ok: 'Pour another' });
    bar.set({ level: 1 });
  } catch (e) {
    if (e.status === 425) setTimeout(() => { S.completing = false; tick(); }, Math.min(5000, (e.data?.remainingMs || 1000) / S.me.timeScale + 300));
    else toast(e.message);
    if (e.status === 425) return;
  }
  S.completing = false;
}

// -------------------------------------------------------------- loop --
function loop(now) {
  if (S.me) {
    const a = active();
    const level = a ? remainingMs() / (a.durationMin * 60e3) : 1;
    bar.set({ level, moving: !!a && !a.pausedAt });
    bar.frame(now / 1000);
  }
  requestAnimationFrame(loop);
}

// Browsers only allow sound after a click: resume the saved music then.
addEventListener('pointerdown', () => {
  if (!S.me) return;
  sound.init();
  const p = prefs();
  if (p.playing && !sound.playing) { sound.play(p.music); sound.setVolume(p.volume); render(); }
}, { once: true, capture: true });

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) api('GET', '/api/me').then(apply).catch(() => {});
});

build();
bar.ready.then(() => requestAnimationFrame(loop)).catch(e => console.error(e));
api('GET', '/api/me').then(apply).catch(e => toast(e.message));
setInterval(tick, 1000);

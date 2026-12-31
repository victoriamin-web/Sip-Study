import { DRINKS, MUSIC, MIN_DURATION, MAX_DURATION, DURATION_STEP, byId } from './catalog.js';
import { load, save, onChange } from './store.js';
import { SoundEngine } from './audio.js';
import { Bar } from './bar.js';
import { fitStage } from './fit.js';
import { startCandle } from './candle.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
fitStage(stage);

// Positions on the stage (they follow the background art).
const DRINK_ROWS = [[182, 240], [242, 302], [303, 363], [364, 425], [426, 486], [487, 546], [548, 608], [609, 669], [670, 730]];
const HOUR_Y = [217, 270, 324, 380, 434];
const BGM_Y = [643.5, 685, 726, 768, 810];

const S = { ...load(), completing: false };
// For trying things out: study.html?speed=60 makes one real second count as one study minute.
const SPEED = Math.max(1, Number(new URLSearchParams(location.search).get('speed')) || 1);
const sound = new SoundEngine();
const bar = new Bar($('bar'));
startCandle($('candle'), $('candleGlow')).catch(e => console.error(e)); // burns whatever the drink is doing

// ------------------------------------------------------------- state --
const prefs = () => S.prefs;
const active = () => S.active;

function elapsedMs() {
  const a = active();
  return a ? Math.max(0, (a.pausedAt ?? Date.now()) - a.startedAt - a.pausedTotalMs) * SPEED : 0;
}
function remainingMs() {
  const a = active();
  return a ? Math.max(0, a.durationMin * 60e3 - elapsedMs()) : prefs().durationMin * 60e3;
}

function savePrefs(patch) { Object.assign(S.prefs, patch); save(S); render(); }
function setActive(a) { S.active = a; save(S); render(); }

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
    if (i > 5) { // no mockup row for these: icon, name and line are live, under the highlight
      const c = Math.round((top + bottom) / 2);
      $('selDrink').insertAdjacentHTML('beforebegin', `<img class="row-icon" src="img/icon-${d.id}.png" alt="" style="top:${c - 34}px"><span class="row-name${d.name.length > 14 ? ' long' : ''}" aria-hidden="true" style="top:${c - 20}px">${d.name}</span><i class="row-line" style="top:${bottom}px"></i>`);
    }
    if (d.id === 'martini') // redrawn for the bar: only its name is part of the page art
      $('selDrink').insertAdjacentHTML('beforebegin', `<img class="row-icon" src="img/icon-martini.png" alt="" style="top:361px">`);
    list.append(b);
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
  ico.src = `img/icon-${id}.png`; ico.style.top = (top + 1) + 'px';
  if (!first) setTimeout(() => { ico.style.transition = ''; ico.style.opacity = '1'; }, 230);
}

function render() {
  const p = prefs(), a = active();
  const drinkId = a ? a.drinkId : p.drinkId;
  const duration = a ? a.durationMin : p.durationMin;

  // drinks
  DRINKS.forEach((d, i) => {
    const b = document.querySelector(`.drink[data-id="${d.id}"]`);
    const on = d.id === drinkId;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'true' : 'false');
    b.title = d.name;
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

  // music
  const mi = MUSIC.findIndex(m => m.id === p.music);
  $('radioOn').style.top = (BGM_Y[mi] - 21.5) + 'px';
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

  bar.set({ drinkId });
  tick();
  stage.setAttribute('aria-busy', 'false');
}

function fmtClock(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
  return [h, m, ss].map(n => String(n).padStart(2, '0')).join(':');
}

function tick() {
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
const busy = () => { toast('Your drink is on the go. End it to make changes.'); sfx('error'); };

function chooseDrink(d) {
  if (active()) return active().drinkId === d.id ? null : busy();
  if (prefs().drinkId !== d.id) { sfx('pop'); savePrefs({ drinkId: d.id }); }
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

function start() {
  if (active() || S.completing) return;
  sound.init();
  setActive({ drinkId: prefs().drinkId, durationMin: prefs().durationMin, startedAt: Date.now(), pausedAt: null, pausedTotalMs: 0 });
  sfx('sip');
}

function pauseResume() {
  const a = active();
  if (!a) return;
  setActive(a.pausedAt
    ? { ...a, pausedTotalMs: a.pausedTotalMs + Date.now() - a.pausedAt, pausedAt: null }
    : { ...a, pausedAt: Date.now() });
  sfx('tick');
}

async function end() {
  const a = active();
  if (!a) return;
  const mins = Math.min(a.durationMin, Math.floor(elapsedMs() / 60e3)), studied = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}`;
  const yes = await ask({ title: 'End this drink?', text: `You’ve studied ${studied} of ${a.durationMin / 60} h.`, ok: 'End it', cancel: 'Keep sipping' });
  if (!yes || !active()) return;
  setActive(null);
  ask({ title: 'Drink ended', text: 'Pour another when you’re ready.' });
}

async function complete() {
  if (S.completing) return;
  S.completing = true;
  if ($('dialog').open) $('dialog').close(); // it finished while asking whether to end it
  setActive(null);
  sfx('done');
  await new Promise(res => setTimeout(res, 2000)); // a moment to see the empty glass
  await ask({ title: 'Cheers!', text: 'Ready for another?', ok: 'Pour another' });
  S.completing = false;
}

// -------------------------------------------------------------- loop --
function loop(now) {
  const a = active();
  const level = a ? remainingMs() / (a.durationMin * 60e3) : S.completing ? 0 : 1; // stays empty until the message is closed
  bar.set({ level, moving: !!a && !a.pausedAt });
  bar.frame(now / 1000);
  requestAnimationFrame(loop);
}

// Browsers only allow sound after a click: resume the saved music then.
addEventListener('pointerdown', () => {
  sound.init();
  const p = prefs();
  if (p.playing && !sound.playing) { sound.play(p.music); sound.setVolume(p.volume); render(); }
}, { once: true, capture: true });

document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
onChange(() => { Object.assign(S, load()); render(); }); // changed in another tab

build();
bar.ready.then(() => requestAnimationFrame(loop)).catch(e => console.error(e));
render();
setInterval(tick, 1000);

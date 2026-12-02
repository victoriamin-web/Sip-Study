import {
  DRINKS, DRINK_GROUPS, TOPPINGS, CUPS, MUSIC,
  MIN_DURATION, MAX_DURATION, DURATION_STEP, coinsFor, coinsForAbandon, byId,
} from './catalog.js';
import { DrinkScene } from './scene.js';
import { SoundEngine } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coinHTML = '<span class="coin" aria-hidden="true"></span>';
const LOCK = '<svg class="lock-ico" viewBox="0 0 12 14" aria-hidden="true"><rect x="1.5" y="6" width="9" height="7" rx="1.5" fill="currentColor"/><path d="M3.5 6V4.2a2.5 2.5 0 0 1 5 0V6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

const TOPPING_DOT = {
  straw: '#ef8fa8', ice: '#e4f5fb', cream: '#fffaf1', strawberry: '#e8485f', cinnamon: '#8b4a24',
  boba: '#3b2416', heart: '#fff1dc', marshmallow: '#fbd3e0', cherry: '#d8243c', caramel: '#d68a2c',
  sprinkles: 'conic-gradient(#f28db2 0 25%, #7cc4e8 0 50%, #ffd166 0 75%, #7fd19b 0)',
  mint: '#62b86b', lemon: '#f7dc4f', cookie: '#e2a95c', sakura: '#f8b9cb',
};
const CUP_ICON = {
  mug: '<path d="M3 3h8v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM11 5h2a2 2 0 0 1 0 5h-2"/>',
  tumbler: '<path d="M3 2h10l-1.5 12h-7z"/>',
  jar: '<path d="M4 2h8v2H4zM3.5 4h9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 13z"/>',
  teacup: '<path d="M2 6h10a5 5 0 0 1-10 0zM12 7h1.5a1.5 1.5 0 0 1 0 3H11M1 14h14"/>',
};

const S = {
  me: null,
  receivedAt: 0,
  completing: false,
  justFinished: false,
  musicPlaying: false,
  sceneKey: '',
  nextSipAt: 0,
};
const sound = new SoundEngine();
const scene = new DrinkScene($('scene'));

// ------------------------------------------------------------------ api --
async function api(method, url, body) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body || {});
  }
  const res = await fetch(url, opts);
  if (res.status === 401) { location.href = '/login'; throw new Error('Please log in'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || 'Something went wrong');
    e.status = res.status; e.data = data;
    throw e;
  }
  return data;
}

let toastT;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------------------------------------------------------------- state --
const prefs = () => S.me.prefs;
const owned = () => S.me.owned;
const active = () => S.me.active;

function view() {
  const a = active();
  const src = a || prefs();
  return {
    drink: byId(DRINKS, src.drinkId) || DRINKS[0],
    cup: byId(CUPS, src.cupId) || CUPS[0],
    toppings: src.toppings,
  };
}

function elapsedMs() {
  const a = active();
  if (!a) return 0;
  const extra = a.pausedAt ? 0 : (Date.now() - S.receivedAt) * S.me.timeScale;
  return a.elapsedMs + extra;
}

function applyState(me) {
  const prevCoins = S.me?.coins;
  S.me = me;
  S.receivedAt = Date.now();
  S.completing = false;
  renderAll();
  if (prevCoins !== undefined && me.coins !== prevCoins) {
    const el = $('coins').parentElement;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
}

let saveT;
function setPref(patch, { rerender = true } = {}) {
  Object.assign(S.me.prefs, patch);
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    api('PUT', '/api/prefs', S.me.prefs).catch(e => toast(e.message));
  }, 400);
  if (rerender) renderAll();
}

function frozen() {
  if (!active()) return false;
  toast('Your drink is already poured. Finish it (or give up) to change it.');
  sound.sfx('error');
  return true;
}

// ------------------------------------------------------------- formatting --
function fmtDur(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
function minutesToEarn(coins) {
  for (let m = MIN_DURATION; m <= MAX_DURATION; m += DURATION_STEP) if (coinsFor(m) >= coins) return m;
  return null;
}

// ---------------------------------------------------------------- render --
function renderAll() {
  $('username').textContent = S.me.username;
  $('coins').textContent = S.me.coins.toLocaleString();
  renderSidebar();
  renderInfo();
  renderSettings();
  renderCups();
  renderToppings();
  renderMusic();
  renderTimebar();
  renderLog();
  renderGoal();
  configureScene();
  updateClock();
}

function priceTag(price) {
  return `<span class="price">${coinHTML}${price}</span>`;
}

function renderSidebar() {
  const { drink } = view();
  const coins = S.me.coins;
  let html = '';
  let n = 0;
  for (const g of DRINK_GROUPS) {
    html += `<div class="group-label">${esc(g)}</div>`;
    for (const d of DRINKS.filter(x => x.group === g)) {
      n++;
      const isOwned = owned().drinks.includes(d.id);
      const cls = ['drink-item', d.id === drink.id ? 'active' : '', isOwned ? '' : 'locked', !isOwned && coins >= d.price ? 'affordable' : ''].join(' ');
      d.fig = n;
      html += `<button class="${cls}" data-drink="${d.id}" aria-pressed="${d.id === drink.id}">
        <span class="fig">Fig. ${String(n).padStart(2, '0')}</span>
        <span class="name">${esc(d.name)}</span>
        <span class="short">${esc(d.short)}</span>
        ${isOwned ? `<span class="dot" style="background:linear-gradient(${d.liquid[1]} 0 40%, ${d.liquid[0]} 40%)"></span>` : priceTag(d.price)}
      </button>`;
    }
  }
  $('drinkList').innerHTML = html;
}

function renderInfo() {
  const { drink } = view();
  const idx = DRINKS.indexOf(drink) + 1;
  $('figNo').textContent = `Fig. ${String(idx).padStart(2, '0')}`;
  $('drinkName').textContent = drink.name;
  $('drinkBlurb').textContent = drink.blurb;
  $('drinkCaff').textContent = drink.caffeine;
  $('drinkPairs').textContent = drink.pairs;
  $('drinkLong').textContent = drink.long;
}

function renderSettings() {
  const p = prefs();
  $('labelsBtn').textContent = p.labels ? 'On' : 'Off';
  $('labelsBtn').classList.toggle('on', p.labels);
  $('volume').value = p.volume;
  $('sfxBtn').classList.toggle('on', p.sfx);
  $('sfxBtn').textContent = p.sfx ? 'Effects on' : 'Effects off';
}

function lockedPill(item, kind) {
  const can = S.me.coins >= item.price;
  return `<button class="pill locked ${can ? 'affordable' : ''}" data-buy="${kind}:${item.id}" title="Unlock for ${item.price} coins">
    ${esc(item.name)} <span class="lock">${LOCK}${coinHTML}${item.price}</span></button>`;
}

function renderCups() {
  const { cup } = view();
  const isActive = !!active();
  $('cups').innerHTML = CUPS.map(c => {
    if (!owned().cups.includes(c.id)) return lockedPill(c, 'cup');
    return `<button class="pill ${c.id === cup.id ? 'on' : ''} ${isActive && c.id !== cup.id ? 'disabled-look' : ''}" data-cup="${c.id}" aria-pressed="${c.id === cup.id}">
      <svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${CUP_ICON[c.id]}</svg>${esc(c.name)}</button>`;
  }).join('');
}

function renderToppings() {
  const { toppings } = view();
  const unlocked = TOPPINGS.filter(t => owned().toppings.includes(t.id)).length;
  $('toppingHint').textContent = `${unlocked}/${TOPPINGS.length} unlocked · mix and match`;
  $('toppings').innerHTML = TOPPINGS.map(t => {
    if (!owned().toppings.includes(t.id)) return lockedPill(t, 'topping');
    const on = toppings.includes(t.id);
    return `<button class="pill ${on ? 'on' : ''}" data-topping="${t.id}" aria-pressed="${on}">
      <span class="tdot" style="background:${TOPPING_DOT[t.id]}"></span>${esc(t.name)}</button>`;
  }).join('');
}

function renderMusic() {
  const cur = prefs().music;
  $('music').innerHTML = MUSIC.map(m => {
    const on = m.id === cur;
    const playing = on && S.musicPlaying;
    return `<button class="pill ${on ? 'on' : ''} ${playing ? 'playing' : ''}" data-music="${m.id}" aria-pressed="${on}">
      ${esc(m.name)}${m.id !== 'none' ? `<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>` : ''}
      ${on && m.id !== 'none' && !playing ? '<span aria-hidden="true">▶</span>' : ''}</button>`;
  }).join('');
}

// --------------------------------------------------------------- time bar --
const TICKS = [30, 60, 90, 120, 180, 240, 300];
const fracOf = min => (min - MIN_DURATION) / (MAX_DURATION - MIN_DURATION);
const posCalc = f => `calc(13px + (100% - 26px) * ${(1 - f).toFixed(4)})`;
const fillCalc = f => `calc((100% - 26px) * ${f.toFixed(4)} + 9px)`;

function buildTicks() {
  $('tbTicks').innerHTML = TICKS.map(m =>
    `<div class="tb-tick" style="top:${posCalc(fracOf(m))}">${m < 60 ? m + 'm' : (m / 60) + 'h'}</div>`).join('');
}

function renderTimebar() {
  const a = active();
  const track = $('tbTrack');
  track.classList.toggle('locked', !!a);
  $('task').disabled = !!a;
  $('startBtn').hidden = !!a;
  $('tbActions').hidden = !a;
  const mins = a ? a.durationMin : prefs().durationMin;
  $('tbValue').textContent = fmtDur(mins);
  $('tbReward').innerHTML = `≈ ${coinsFor(mins)} ${coinHTML}`;
  track.setAttribute('aria-valuenow', mins);
  track.setAttribute('aria-valuetext', fmtDur(mins));
  if (document.activeElement !== $('task')) $('task').value = a ? (a.task || '') : prefs().task;
  if (a) {
    $('pauseBtn').textContent = a.pausedAt ? 'Resume' : 'Pause';
  } else {
    const f = fracOf(mins);
    $('tbHandle').style.top = posCalc(f);
    $('tbFill').style.height = fillCalc(f);
  }
}

function minutesFromPointer(e) {
  const r = $('tbTrack').getBoundingClientRect();
  const f = 1 - (e.clientY - r.top - 13) / (r.height - 26);
  const raw = MIN_DURATION + Math.min(1, Math.max(0, f)) * (MAX_DURATION - MIN_DURATION);
  return Math.round(raw / DURATION_STEP) * DURATION_STEP;
}

function setDuration(min) {
  min = Math.min(MAX_DURATION, Math.max(MIN_DURATION, min));
  if (min === prefs().durationMin) return;
  sound.sfx('tick');
  setPref({ durationMin: min }, { rerender: false });
  renderTimebar();
  updateClock();
}

function bindTimebar() {
  const track = $('tbTrack');
  track.addEventListener('pointerdown', e => {
    if (active()) return;
    track.setPointerCapture(e.pointerId);
    track.classList.add('dragging');
    setDuration(minutesFromPointer(e));
  });
  track.addEventListener('pointermove', e => {
    if (!track.classList.contains('dragging')) return;
    setDuration(minutesFromPointer(e));
  });
  const end = () => track.classList.remove('dragging');
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.addEventListener('keydown', e => {
    if (active()) return;
    const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 30, PageDown: -30 }[e.key];
    if (d) { e.preventDefault(); setDuration(prefs().durationMin + d); }
    if (e.key === 'Home') setDuration(MIN_DURATION);
    if (e.key === 'End') setDuration(MAX_DURATION);
  });
}

// ------------------------------------------------------------------ log --
function renderLog() {
  const st = S.me.stats;
  $('statTime').textContent = fmtDur(st.totalMinutes);
  $('statSessions').textContent = st.sessions;
  $('statStreak').textContent = st.streak;
  $('statCoins').textContent = st.coinsEarned.toLocaleString();
  const h = S.me.history;
  $('history').innerHTML = h.length ? h.map(x => {
    const d = byId(DRINKS, x.drinkId) || DRINKS[0];
    const date = new Date(x.endedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<li><span class="hdot" style="background:${d.liquid[0]}"></span>
      <span>${esc(d.name)} · ${fmtDur(x.minutes)}${x.completed ? '' : ' <i>(left early)</i>'}<br>
      <span class="htask">${esc(date)}${x.task ? ' · ' + esc(x.task) : ''}</span></span>
      <span class="hcoins">+${x.coins}</span></li>`;
  }).join('') : '<li class="empty">No drinks finished yet. Pick a time and press start.</li>';
}

function renderGoal() {
  const locked = [
    ...DRINKS.filter(d => !owned().drinks.includes(d.id)).map(d => ({ ...d, kind: 'drink' })),
    ...TOPPINGS.filter(t => !owned().toppings.includes(t.id)).map(t => ({ ...t, kind: 'topping' })),
    ...CUPS.filter(c => !owned().cups.includes(c.id)).map(c => ({ ...c, kind: 'cup' })),
  ].sort((a, b) => a.price - b.price);
  const g = $('goal');
  if (!locked.length) { g.innerHTML = '<b>Everything unlocked!</b> You are the café now. ☕'; return; }
  const next = locked[0];
  const coins = S.me.coins;
  const pct = Math.min(100, (coins / next.price) * 100);
  const need = next.price - coins;
  const mins = need > 0 ? minutesToEarn(need) : 0;
  g.innerHTML = `<div>NEXT TREAT · <b>${esc(next.name)}</b> <span style="color:var(--muted)">(${next.kind})</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div style="margin-top:6px;color:var(--muted)">${need > 0
      ? `${coins} / ${next.price} coins · one ${fmtDur(mins)} session gets you there`
      : `You can afford it now! Tap it to unlock.`}</div>`;
}

// ---------------------------------------------------------------- scene --
function configureScene() {
  const v = view();
  const p = prefs();
  const key = JSON.stringify([v.drink.id, v.cup.id, [...v.toppings].sort(), p.labels]);
  if (key === S.sceneKey) return;
  S.sceneKey = key;
  scene.configure({ ...v, labels: p.labels });
}

function updateClock() {
  const a = active();
  let remaining;
  if (a) {
    const total = a.durationMin * 60e3;
    const el = elapsedMs();
    remaining = Math.max(0, total - el);
    // During a session the whole bar is the drink: it drains from full to empty.
    $('tbFill').style.height = fillCalc(Math.max(0, remaining / total));
    $('status').textContent = a.pausedAt ? 'PAUSED' : remaining > 0 ? 'SIPPING' : 'FINISHING';
    document.title = `${a.pausedAt ? '⏸ ' : ''}${fmtClock(remaining)} · ${view().drink.name}`;
    if (remaining <= 0) maybeComplete();
  } else {
    remaining = prefs().durationMin * 60e3;
    $('status').textContent = S.justFinished ? 'ALL GONE' : 'READY';
    document.title = 'Sip & Study';
  }
  $('timeLeft').textContent = fmtClock(remaining);
}

function frame(t) {
  if (S.me) {
    const a = active();
    let level = 1, mode = 'idle';
    if (a) {
      level = 1 - elapsedMs() / (a.durationMin * 60e3);
      mode = a.pausedAt ? 'paused' : 'sipping';
      if (mode === 'sipping' && t > S.nextSipAt) {
        if (S.nextSipAt) scene.sip();
        S.nextSipAt = t + 9000 + Math.random() * 7000;
      }
    } else if (S.justFinished) { level = 0; mode = 'done'; }
    scene.setLevel(level);
    if (scene.mode !== mode) scene.setMode(mode);
    scene.tick(t);
  }
  requestAnimationFrame(frame);
}

// -------------------------------------------------------------- session --
async function start() {
  if (S.justFinished) S.justFinished = false;
  sound.init();
  try {
    const p = prefs();
    p.task = $('task').value.trim().slice(0, 80);
    const me = await api('POST', '/api/session/start', p);
    applyState(me);
    sound.sfx('sip');
    scene.sip();
    toast(`Enjoy your ${view().drink.name}. Sip slowly and study well!`);
  } catch (e) { toast(e.message); sound.sfx('error'); }
}

async function togglePause() {
  const a = active();
  if (!a) return;
  try {
    applyState(await api('POST', a.pausedAt ? '/api/session/resume' : '/api/session/pause'));
    sound.sfx(active()?.pausedAt ? 'unpop' : 'pop');
  } catch (e) { toast(e.message); }
}

async function quit() {
  const a = active();
  if (!a) return;
  const mins = Math.min(a.durationMin, Math.floor(elapsedMs() / 60e3));
  const coins = coinsForAbandon(mins);
  $('quitText').innerHTML = `You've sipped for <b>${fmtDur(mins)}</b>. Leave now and you keep <b>${coins}</b> ${coinHTML} (half rate). Finish the whole drink for <b>${coinsFor(a.durationMin)}</b>.`;
  if (await ask($('quitDialog')) !== 'ok') return;
  try {
    const res = await api('POST', '/api/session/abandon');
    applyState(res);
    showDone(res.reward);
  } catch (e) { toast(e.message); }
}

async function maybeComplete() {
  if (S.completing) return;
  S.completing = true;
  try {
    const res = await api('POST', '/api/session/complete');
    S.justFinished = true;
    applyState(res);
    showDone(res.reward);
  } catch (e) {
    const wait = e.status === 425 ? Math.min(5000, (e.data?.remainingMs || 1000) + 300) : 5000;
    if (e.status === 409) { await refresh(); return; }
    setTimeout(() => { S.completing = false; }, wait);
  }
}

function showDone(reward) {
  const d = $('doneDialog');
  const drinkName = view().drink.name;
  if (reward.abandoned) {
    $('doneKicker').textContent = 'POURED OUT';
    $('doneTitle').innerHTML = `+${reward.coins} ${coinHTML}`;
    $('doneText').textContent = reward.minutes
      ? `You studied for ${fmtDur(reward.minutes)}. Every bit counts. Pour a fresh one when you're ready.`
      : 'No worries, the next cup is waiting whenever you are.';
    sound.sfx('unpop');
  } else {
    S.justFinished = true;
    $('doneKicker').textContent = 'ALL GONE!';
    $('doneTitle').innerHTML = `+${reward.coins} ${coinHTML}`;
    $('doneText').textContent = `You finished your ${drinkName} and studied for ${fmtDur(reward.minutes)}. Lovely focus.`;
    sound.sfx('done');
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification('Sip & Study: all gone!', { body: `+${reward.coins} coins for ${fmtDur(reward.minutes)} of study.` });
    }
  }
  const burst = $('coinBurst');
  burst.innerHTML = reward.coins ? Array.from({ length: 14 }, () => {
    const a = Math.random() * Math.PI - Math.PI;
    const r = 90 + Math.random() * 80;
    return `<span class="coin" style="--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px;--rot:${Math.random() * 540}deg"></span>`;
  }).join('') : '';
  ask(d).then(() => { S.justFinished = false; S.sceneKey = ''; renderAll(); });
}

function ask(dialog) {
  return new Promise(resolve => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}

async function openBuy(kind, id) {
  const list = { drink: DRINKS, topping: TOPPINGS, cup: CUPS }[kind];
  const item = byId(list, id);
  const coins = S.me.coins;
  $('buyTitle').textContent = item.name;
  const can = coins >= item.price;
  const need = item.price - coins;
  $('buyText').innerHTML = can
    ? `Unlock this ${kind} for <b>${item.price}</b> ${coinHTML}? You have ${coins}.`
    : `This ${kind} costs <b>${item.price}</b> ${coinHTML}. You have ${coins}, so you need ${need} more. That's about one <b>${fmtDur(minutesToEarn(need) ?? MAX_DURATION)}</b> study session.`;
  $('buyOk').disabled = !can;
  $('buyOk').style.opacity = can ? 1 : 0.4;
  sound.sfx('pop');
  if (await ask($('buyDialog')) !== 'ok') return;
  try {
    const me = await api('POST', '/api/buy', { kind, id });
    applyState(me);
    sound.sfx('unlock');
    toast(`Unlocked ${item.name}!`);
    if (!active()) {
      if (kind === 'drink') setPref({ drinkId: id });
      if (kind === 'cup') setPref({ cupId: id });
      if (kind === 'topping') setPref({ toppings: [...prefs().toppings, id] });
    }
  } catch (e) { toast(e.message); sound.sfx('error'); }
}

// ---------------------------------------------------------------- music --
function startMusic(id) {
  sound.play(id);
  S.musicPlaying = id !== 'none';
}

function onMusic(id) {
  if (id === 'none') {
    sound.stop(); S.musicPlaying = false;
    setPref({ music: 'none' }, { rerender: false });
  } else if (prefs().music === id && S.musicPlaying) {
    sound.stop(); S.musicPlaying = false;
  } else {
    startMusic(id);
    setPref({ music: id }, { rerender: false });
  }
  renderMusic();
}

// --------------------------------------------------------------- events --
function bind() {
  $('drinkList').addEventListener('click', e => {
    const b = e.target.closest('[data-drink]');
    if (!b) return;
    const id = b.dataset.drink;
    if (!owned().drinks.includes(id)) return openBuy('drink', id);
    if (id === view().drink.id) return;
    if (frozen()) return;
    S.justFinished = false;
    sound.sfx('pop');
    setPref({ drinkId: id });
  });

  document.body.addEventListener('click', e => {
    const buy = e.target.closest('[data-buy]');
    if (buy) { const [k, id] = buy.dataset.buy.split(':'); return openBuy(k, id); }
    const t = e.target.closest('[data-topping]');
    if (t) {
      if (frozen()) return;
      const id = t.dataset.topping;
      const cur = prefs().toppings;
      const on = cur.includes(id);
      sound.sfx(on ? 'unpop' : 'pop');
      S.justFinished = false;
      return setPref({ toppings: on ? cur.filter(x => x !== id) : [...cur, id] });
    }
    const c = e.target.closest('[data-cup]');
    if (c) {
      if (c.dataset.cup === view().cup.id || frozen()) return;
      sound.sfx('pop');
      S.justFinished = false;
      return setPref({ cupId: c.dataset.cup });
    }
    const m = e.target.closest('[data-music]');
    if (m) return onMusic(m.dataset.music);
  });

  $('labelsBtn').addEventListener('click', () => { sound.sfx('pop'); setPref({ labels: !prefs().labels }); });
  $('volume').addEventListener('input', e => {
    const v = Number(e.target.value);
    sound.setVolume(v);
    setPref({ volume: v }, { rerender: false });
  });
  $('sfxBtn').addEventListener('click', () => {
    sound.sfxOn = !prefs().sfx;
    setPref({ sfx: sound.sfxOn });
    sound.sfx('pop');
  });
  $('task').addEventListener('input', e => setPref({ task: e.target.value.slice(0, 80) }, { rerender: false }));
  $('task').addEventListener('keydown', e => { if (e.key === 'Enter' && !active()) start(); });
  $('startBtn').addEventListener('click', () => {
    start();
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  });
  $('pauseBtn').addEventListener('click', togglePause);
  $('quitBtn').addEventListener('click', quit);
  $('logoutBtn').addEventListener('click', async () => {
    sound.stop();
    await api('POST', '/api/logout').catch(() => {});
    location.href = '/login';
  });
  bindTimebar();

  // Browsers only allow audio after a user gesture: resume the saved track
  // on the first click anywhere (except on the music buttons themselves).
  const resume = e => {
    if (e.target.closest('[data-music]')) return;
    document.removeEventListener('pointerdown', resume, true);
    sound.init();
    if (prefs().music !== 'none' && !S.musicPlaying) { startMusic(prefs().music); renderMusic(); }
  };
  document.addEventListener('pointerdown', resume, true);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !S.completing) refresh();
  });
}

async function refresh() {
  try { applyState(await api('GET', '/api/me')); } catch {}
}

// ----------------------------------------------------------------- boot --
async function boot() {
  try {
    const me = await api('GET', '/api/me');
    S.me = me;
    S.receivedAt = Date.now();
    sound.volume = me.prefs.volume;
    sound.sfxOn = me.prefs.sfx;
    buildTicks();
    bind();
    $('loading').hidden = true;
    $('app').hidden = false;
    renderAll();
    setInterval(updateClock, 1000);
    requestAnimationFrame(frame);
    if (me.active) toast(me.active.pausedAt ? 'Welcome back! Your drink is paused.' : 'Welcome back! Your drink is still going.');
  } catch (e) {
    if (e.message !== 'Please log in') $('loading').textContent = 'Could not reach the café. Try refreshing.';
  }
}
boot();

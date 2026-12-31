// Remembers the visitor's choices and any drink in progress, in their own browser.
// There are no accounts and nothing is sent anywhere. Everything the site saves goes
// through load() and save(), so this is the one file to change to keep it online instead.
import { DRINKS, MUSIC, DEFAULT_PREFS, MIN_DURATION, MAX_DURATION, DURATION_STEP, byId } from './catalog.js';

const KEY = 'sip-and-study';
const hours = m => Number.isInteger(m) && m >= MIN_DURATION && m <= MAX_DURATION && m % DURATION_STEP === 0;
const time = t => Number.isFinite(t) && t >= 0;

/** What was saved, with anything missing or out of date replaced by the defaults. */
export function load() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* nothing saved, or saving is blocked */ }
  const p = { ...DEFAULT_PREFS, ...raw.prefs }, a = raw.active;
  return {
    prefs: {
      drinkId: byId(DRINKS, p.drinkId) ? p.drinkId : DEFAULT_PREFS.drinkId,
      music: byId(MUSIC, p.music) ? p.music : DEFAULT_PREFS.music,
      playing: p.playing === true,
      volume: time(p.volume) ? Math.min(1, p.volume) : DEFAULT_PREFS.volume,
      sfx: p.sfx !== false,
      durationMin: hours(p.durationMin) ? p.durationMin : DEFAULT_PREFS.durationMin,
    },
    active: a && byId(DRINKS, a.drinkId) && hours(a.durationMin) && time(a.startedAt) && time(a.pausedTotalMs) && (a.pausedAt === null || time(a.pausedAt))
      ? { drinkId: a.drinkId, durationMin: a.durationMin, startedAt: a.startedAt, pausedAt: a.pausedAt, pausedTotalMs: a.pausedTotalMs } : null,
  };
}

export function save({ prefs, active }) {
  try { localStorage.setItem(KEY, JSON.stringify({ prefs, active })); } catch { /* private windows may refuse: the page still works until it is closed */ }
}

/** Calls back when the site is changed in another tab. */
export const onChange = fn => addEventListener('storage', e => { if (e.key === KEY || e.key === null) fn(); });

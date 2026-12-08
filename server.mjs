// Sip & Study: zero-dependency Node server.
// - Accounts with scrypt-hashed passwords, HttpOnly session cookies
// - Per-user progress (coins, unlocks, preferences, active session, history)
//   persisted to data/db.json
// - The server owns the economy: prices, timers and rewards are checked here,
//   so editing the page in devtools cannot mint coins.

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  DRINKS, TOPPINGS, MUSIC, STARTER, DEFAULT_PREFS,
  MIN_DURATION, MAX_DURATION, DURATION_STEP, coinsFor, coinsForAbandon, byId,
} from './public/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
// Dev helper: TIME_SCALE=60 makes one real second count as one study minute.
const TIME_SCALE = Math.max(1, Number(process.env.TIME_SCALE || 1));
const SECURE_COOKIE = process.env.SECURE_COOKIE === '1';
const SESSION_DAYS = 30;
const COOKIE = 'sip_session';
const HISTORY_LIMIT = 60;

// ---------------------------------------------------------------- storage --

let db = { users: {}, sessions: {} };
fs.mkdirSync(DATA_DIR, { recursive: true });
if (fs.existsSync(DB_FILE)) {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { console.error('Could not read db.json, refusing to start:', e.message); process.exit(1); }
  db.users ||= {}; db.sessions ||= {};
}

let saveTimer = null;
let saving = Promise.resolve();
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saving = saving.then(async () => {
      const tmp = DB_FILE + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify(db));
      await fsp.rename(tmp, DB_FILE);
    }).catch(e => console.error('save failed', e));
  }, 150);
}
async function flush() { clearTimeout(saveTimer); persistNow(); await saving; }
function persistNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

// ------------------------------------------------------------------- auth --

const scrypt = (pw, salt) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k)));

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function verifyPassword(pw, stored) {
  const [, saltB64, keyB64] = String(stored).split('$');
  if (!saltB64 || !keyB64) return false;
  const key = await scrypt(pw, Buffer.from(saltB64, 'base64'));
  const want = Buffer.from(keyB64, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

function createSession(email) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.sessions[sha256(token)] = { email, expires: Date.now() + SESSION_DAYS * 864e5 };
  persist();
  return token;
}
function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const s = db.sessions[sha256(token)];
  if (!s || s.expires < Date.now()) return null;
  return db.users[s.email] || null;
}
function sessionCookie(token, maxAgeSec) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${SECURE_COOKIE ? '; Secure' : ''}`;
}

// Tiny in-memory throttle for auth endpoints (per IP).
const attempts = new Map();
function throttled(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) || []).filter(t => now - t < 10 * 60e3);
  a.push(now);
  attempts.set(ip, a);
  return a.length > 30;
}

// ------------------------------------------------------------ user state --

function newUser(email, passwordHash) {
  return {
    email,
    passwordHash,
    createdAt: Date.now(),
    coins: 0,
    owned: structuredClone(STARTER),
    prefs: structuredClone(DEFAULT_PREFS),
    active: null,
    history: [],
    stats: { totalMinutes: 0, sessions: 0, coinsEarned: 0, days: [] },
  };
}

function elapsedMs(active, now = Date.now()) {
  const end = active.pausedAt ?? now;
  return Math.max(0, (end - active.startedAt - active.pausedTotalMs) * TIME_SCALE);
}

function publicState(u) {
  return {
    email: u.email,
    coins: u.coins,
    owned: u.owned,
    prefs: u.prefs,
    active: u.active ? { ...u.active, elapsedMs: elapsedMs(u.active) } : null,
    history: u.history.slice(0, 20),
    stats: { ...u.stats, streak: streak(u.stats.days), days: undefined },
    serverNow: Date.now(),
    timeScale: TIME_SCALE,
  };
}

function dayKey(ts) { return new Date(ts).toISOString().slice(0, 10); }
function streak(days) {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  if (!set.has(dayKey(d))) d.setUTCDate(d.getUTCDate() - 1); // today not done yet is fine
  while (set.has(dayKey(d))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}

function recordSession(u, entry) {
  u.history.unshift(entry);
  u.history.length = Math.min(u.history.length, HISTORY_LIMIT);
  u.stats.totalMinutes += entry.minutes;
  u.stats.coinsEarned += entry.coins;
  if (entry.completed) u.stats.sessions += 1;
  const k = dayKey(entry.endedAt);
  if (entry.minutes > 0 && !u.stats.days.includes(k)) {
    u.stats.days.push(k);
    if (u.stats.days.length > 400) u.stats.days.shift();
  }
}

const isStr = v => typeof v === 'string';
const PREF_KEYS = Object.keys(DEFAULT_PREFS);
function sanitizePrefs(u, input, base = u.prefs) {
  const p = {};
  for (const k of PREF_KEYS) p[k] = base?.[k] ?? DEFAULT_PREFS[k];
  const o = u.owned;
  if (!o.drinks.includes(p.drinkId)) p.drinkId = DEFAULT_PREFS.drinkId;
  if (!Array.isArray(p.toppings)) p.toppings = [];
  p.toppings = p.toppings.filter(t => o.toppings.includes(t));
  if (!byId(MUSIC, p.music)) p.music = DEFAULT_PREFS.music;
  if (!Number.isInteger(p.durationMin) || p.durationMin < MIN_DURATION || p.durationMin > MAX_DURATION ||
      p.durationMin % DURATION_STEP) p.durationMin = DEFAULT_PREFS.durationMin;
  if (isStr(input.drinkId) && o.drinks.includes(input.drinkId)) p.drinkId = input.drinkId;
  if (Array.isArray(input.toppings)) {
    p.toppings = [...new Set(input.toppings.filter(t => isStr(t) && o.toppings.includes(t)))];
  }
  if (isStr(input.music) && byId(MUSIC, input.music)) p.music = input.music;
  if (typeof input.volume === 'number' && isFinite(input.volume)) p.volume = Math.min(1, Math.max(0, input.volume));
  if (typeof input.sfx === 'boolean') p.sfx = input.sfx;
  if (typeof input.playing === 'boolean') p.playing = input.playing;
  if (Number.isInteger(input.durationMin) && input.durationMin >= MIN_DURATION &&
      input.durationMin <= MAX_DURATION && input.durationMin % DURATION_STEP === 0) p.durationMin = input.durationMin;
  return p;
}

// ---------------------------------------------------------------- routing --

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}
const fail = (res, status, error) => send(res, status, { error });

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 16 * 1024) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

async function serveFile(res, rel) {
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return fail(res, 404, 'not found');
  try {
    const data = await fsp.readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch { fail(res, 404, 'not found'); }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const readEmail = body => String(body.email || '').trim().toLowerCase();

const api = {
  async 'POST /api/signup'(req, res, body) {
    const email = readEmail(body);
    const password = String(body.password || '');
    if (email.length > 254 || !EMAIL_RE.test(email)) return fail(res, 400, 'Please enter a valid email address');
    if (password.length < 8 || password.length > 200) return fail(res, 400, 'Password must be at least 8 characters');
    if (db.users[email]) return fail(res, 409, 'An account with that email already exists');
    db.users[email] = newUser(email, await hashPassword(password));
    const token = createSession(email);
    send(res, 201, { ok: true }, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 86400) });
  },

  async 'POST /api/login'(req, res, body) {
    const email = readEmail(body);
    const password = String(body.password || '');
    const u = Object.hasOwn(db.users, email) ? db.users[email] : null;
    // Always run scrypt so response time does not reveal whether a user exists.
    const ok = await verifyPassword(password, u?.passwordHash ?? 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$AAAA');
    if (!u || !ok) return fail(res, 401, 'Wrong email or password');
    const token = createSession(email);
    send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 86400) });
  },

  async 'POST /api/logout'(req, res) {
    const token = parseCookies(req)[COOKIE];
    if (token) { delete db.sessions[sha256(token)]; persist(); }
    send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
  },

  async 'GET /api/me'(req, res, body, u) { send(res, 200, publicState(u)); },

  async 'PUT /api/prefs'(req, res, body, u) {
    const next = sanitizePrefs(u, body);
    if (u.active) { // the drink being sipped cannot be swapped mid-session
      next.drinkId = u.prefs.drinkId; next.toppings = u.prefs.toppings;
      next.durationMin = u.prefs.durationMin;
    }
    u.prefs = next; persist();
    send(res, 200, { prefs: u.prefs });
  },

  async 'POST /api/buy'(req, res, body, u) {
    const kinds = { drink: ['drinks', DRINKS], topping: ['toppings', TOPPINGS] };
    const k = kinds[body.kind];
    if (!k) return fail(res, 400, 'Unknown item type');
    const [bucket, list] = k;
    const item = byId(list, body.id);
    if (!item) return fail(res, 404, 'No such item');
    if (u.owned[bucket].includes(item.id)) return fail(res, 409, 'Already unlocked');
    if (u.coins < item.price) return fail(res, 402, `You need ${item.price - u.coins} more coins`);
    u.coins -= item.price;
    u.owned[bucket].push(item.id);
    persist();
    send(res, 200, publicState(u));
  },

  async 'POST /api/session/start'(req, res, body, u) {
    if (u.active) return fail(res, 409, 'You already have a drink on the go');
    const prefs = sanitizePrefs(u, body);
    u.prefs = prefs;
    u.active = {
      drinkId: prefs.drinkId, toppings: prefs.toppings, durationMin: prefs.durationMin,
      startedAt: Date.now(), pausedAt: null, pausedTotalMs: 0,
    };
    persist();
    send(res, 200, publicState(u));
  },

  async 'POST /api/session/pause'(req, res, body, u) {
    if (!u.active) return fail(res, 409, 'Nothing to pause');
    if (!u.active.pausedAt) { u.active.pausedAt = Date.now(); persist(); }
    send(res, 200, publicState(u));
  },

  async 'POST /api/session/resume'(req, res, body, u) {
    if (!u.active) return fail(res, 409, 'Nothing to resume');
    if (u.active.pausedAt) {
      u.active.pausedTotalMs += Date.now() - u.active.pausedAt;
      u.active.pausedAt = null; persist();
    }
    send(res, 200, publicState(u));
  },

  async 'POST /api/session/complete'(req, res, body, u) {
    const a = u.active;
    if (!a) return fail(res, 409, 'No drink on the go');
    const needMs = a.durationMin * 60e3;
    const remaining = needMs - elapsedMs(a);
    if (remaining > 2500) return send(res, 425, { error: 'Not finished yet', remainingMs: remaining });
    const coins = coinsFor(a.durationMin);
    u.coins += coins;
    u.active = null;
    recordSession(u, { drinkId: a.drinkId, minutes: a.durationMin, coins, completed: true, endedAt: Date.now() });
    persist();
    send(res, 200, { ...publicState(u), reward: { coins, minutes: a.durationMin } });
  },

  async 'POST /api/session/abandon'(req, res, body, u) {
    const a = u.active;
    if (!a) return fail(res, 409, 'No drink on the go');
    const minutes = Math.min(a.durationMin, Math.floor(elapsedMs(a) / 60e3));
    const coins = coinsForAbandon(minutes);
    u.coins += coins;
    u.active = null;
    recordSession(u, { drinkId: a.drinkId, minutes, coins, completed: false, endedAt: Date.now() });
    persist();
    send(res, 200, { ...publicState(u), reward: { coins, minutes, abandoned: true } });
  },
};

// Keep stored users in step with the current catalog (items can be retired).
for (const u of Object.values(db.users)) {
  u.owned = {
    drinks: [...new Set([...STARTER.drinks, ...(u.owned?.drinks || []).filter(id => byId(DRINKS, id))])],
    toppings: [...new Set([...STARTER.toppings, ...(u.owned?.toppings || []).filter(id => byId(TOPPINGS, id))])],
  };
  u.prefs = sanitizePrefs(u, u.prefs || {}, structuredClone(DEFAULT_PREFS));
  if (u.active && !byId(DRINKS, u.active.drinkId)) u.active = null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const route = `${req.method} ${url.pathname}`;

    if (url.pathname.startsWith('/api/')) {
      const handler = api[route];
      if (!handler) return fail(res, 404, 'not found');
      // Basic CSRF guard: state-changing requests must be same-origin JSON.
      if (req.method !== 'GET') {
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return fail(res, 415, 'JSON only');
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return fail(res, 403, 'Cross-origin request refused');
      }
      const isAuth = route === 'POST /api/signup' || route === 'POST /api/login';
      if (isAuth && throttled(req.socket.remoteAddress)) return fail(res, 429, 'Too many attempts, try again in a few minutes');
      let body = {};
      if (req.method !== 'GET') {
        try { body = await readJson(req); } catch (e) { return fail(res, 400, e.message); }
      }
      let user = null;
      if (!isAuth && route !== 'POST /api/logout') {
        user = currentUser(req);
        if (!user) return fail(res, 401, 'Please log in');
      }
      return await handler(req, res, body, user);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'method not allowed');
    const loggedIn = !!currentUser(req);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!loggedIn) return send(res, 302, '', { Location: '/login' });
      return serveFile(res, 'index.html');
    }
    if (url.pathname === '/login' || url.pathname === '/login.html') {
      if (loggedIn) return send(res, 302, '', { Location: '/' });
      return serveFile(res, 'login.html');
    }
    return serveFile(res, url.pathname.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, 'Something went wrong');
  }
});

// Drop expired login sessions once an hour.
setInterval(() => {
  const now = Date.now(); let changed = false;
  for (const [k, s] of Object.entries(db.sessions)) if (s.expires < now) { delete db.sessions[k]; changed = true; }
  if (changed) persist();
}, 3600e3).unref();

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { await flush(); process.exit(0); });
}

server.listen(PORT, HOST, () => {
  console.log(`☕ Sip & Study running at http://localhost:${PORT}` + (TIME_SCALE > 1 ? `  (TIME_SCALE=${TIME_SCALE})` : ''));
});

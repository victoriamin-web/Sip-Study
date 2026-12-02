import { DRINKS, CUPS, byId } from './catalog.js';
import { DrinkScene } from './scene.js';

const $ = id => document.getElementById(id);
let mode = 'login';

function setMode(m) {
  mode = m;
  const signup = m === 'signup';
  $('tabLogin').setAttribute('aria-selected', !signup);
  $('tabSignup').setAttribute('aria-selected', signup);
  $('formTitle').textContent = signup ? 'Pull up a chair' : 'Welcome back';
  $('formSub').textContent = signup
    ? 'Make an account so your coins, unlocks and drink-in-progress are saved.'
    : 'Your drinks, coins and progress are right where you left them.';
  $('confirmField').hidden = !signup;
  $('userHint').hidden = !signup;
  $('password').autocomplete = signup ? 'new-password' : 'current-password';
  $('submit').textContent = signup ? 'Create account' : 'Log in';
  $('err').textContent = '';
}
$('tabLogin').onclick = () => setMode('login');
$('tabSignup').onclick = () => setMode('signup');
if (location.hash === '#signup') setMode('signup');

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const username = $('username').value.trim().toLowerCase();
  const password = $('password').value;
  const err = $('err');
  err.textContent = '';
  if (mode === 'signup') {
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return err.textContent = 'Username: 3–20 letters, numbers or _';
    if (password.length < 8) return err.textContent = 'Password must be at least 8 characters';
    if (password !== $('confirm').value) return err.textContent = "Passwords don't match";
  } else if (!username || !password) {
    return err.textContent = 'Enter your username and password';
  }
  $('submit').disabled = true;
  try {
    const res = await fetch(`/api/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    location.href = '/';
  } catch (ex) {
    err.textContent = ex.message;
    $('submit').disabled = false;
  }
});

// A little rotating demo of drinks on the left.
const demos = [
  { drink: 'matcha', cup: 'tumbler', toppings: ['straw', 'ice', 'cream', 'cherry'] },
  { drink: 'strawberry', cup: 'jar', toppings: ['straw', 'strawberry', 'cream', 'sprinkles'] },
  { drink: 'cocoa', cup: 'mug', toppings: ['marshmallow', 'cinnamon'] },
  { drink: 'butterfly', cup: 'tumbler', toppings: ['straw', 'ice', 'lemon', 'mint'] },
  { drink: 'brownsugar', cup: 'jar', toppings: ['straw', 'boba', 'ice'] },
  { drink: 'sakura', cup: 'teacup', toppings: ['heart', 'sakura', 'cookie'] },
];
const scene = new DrinkScene($('scene'));
scene.setMode('sipping');
let i = 0;
function show() {
  const d = demos[i % demos.length];
  scene.configure({
    drink: byId(DRINKS, d.drink), cup: byId(CUPS, d.cup), toppings: d.toppings,
    labels: false,
  });
  i++;
}
show();
setInterval(show, 4500);
let t0 = performance.now();
function frame(t) {
  const phase = ((t - t0) % 4500) / 4500;
  scene.setLevel(1 - phase * 0.55);
  scene.tick(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => scene.sip(), 3000);

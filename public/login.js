import { startFizz } from './login-fizz.js';

const $ = id => document.getElementById(id);

startFizz($('fizz')).catch(() => {}); // only decoration: the page works without it

let mode = 'login';
const form = $('auth'), email = $('email'), pass = $('password'), submit = $('submit'), msg = $('msg');

function say(text, isError = false) {
  msg.textContent = text;
  msg.classList.toggle('error', isError);
}

function setMode(m) {
  mode = m;
  for (const t of document.querySelectorAll('.tab')) {
    const on = t.dataset.mode === m;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
  }
  $('tabs').classList.toggle('second', m === 'signup');
  submit.textContent = m === 'login' ? 'Log In' : 'Sign Up';
  pass.autocomplete = m === 'login' ? 'current-password' : 'new-password';
  say('');
}
for (const t of document.querySelectorAll('.tab')) t.addEventListener('click', () => setMode(t.dataset.mode));

$('eye').addEventListener('click', () => {
  const show = pass.type === 'password';
  pass.type = show ? 'text' : 'password';
  $('eye').setAttribute('aria-pressed', String(show));
  $('eye').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

$('forgot').addEventListener('click', () => {
  say('Password reset isn’t available yet. If you’re stuck, make a new account.');
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const body = { email: email.value.trim(), password: pass.value };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) return say('Please enter a valid email address.', true), email.focus();
  if (body.password.length < (mode === 'signup' ? 8 : 1)) {
    return say(mode === 'signup' ? 'Password must be at least 8 characters.' : 'Please enter your password.', true), pass.focus();
  }
  submit.disabled = true;
  say(mode === 'login' ? 'Logging in…' : 'Creating your account…');
  try {
    const r = await fetch(`/api/${mode}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Something went wrong');
    location.replace('/');
  } catch (err) {
    say(err.message, true);
    submit.disabled = false;
  }
});

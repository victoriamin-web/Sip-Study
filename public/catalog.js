// Shared catalog: used by the browser *and* by the server (which owns prices
// and validates every purchase), so there is one source of truth.

export const POEM = [
  'A golden sip of dusk—',
  'where the last light lingers,',
  'soft and slow, before the night.',
];

export const DRINKS = [
  { id: 'lemon',      name: 'Lemon Sparkle',  price: 0 },
  { id: 'peach',      name: 'Peach Iced Tea', price: 0 },
  { id: 'martini',    name: 'Sunset Martini', price: 150 },
  { id: 'margarita',  name: 'Margharita',     price: 250 },
  { id: 'pinacolada', name: 'Pinna Colada',   price: 400 },
  { id: 'wine',       name: 'Red Wine',       price: 600 },
];

// Order matches the 5 x 2 grid on the page.
// layer: 'rim' hangs on the rim, 'float' rides the surface, 'air' sparkles around the glass.
export const TOPPINGS = [
  { id: 'cherry',    name: 'Cherry',             price: 0,   layer: 'rim' },
  { id: 'cream',     name: 'Whipped cream',      price: 0,   layer: 'float' },
  { id: 'chocolate', name: 'Chocolate shavings', price: 80,  layer: 'float' },
  { id: 'icecream',  name: 'Vanilla ice cream',  price: 260, layer: 'float' },
  { id: 'berries',   name: 'Berries',            price: 120, layer: 'rim' },
  { id: 'orange',    name: 'Orange slice',       price: 40,  layer: 'rim' },
  { id: 'mint',      name: 'Mint leaves',        price: 60,  layer: 'float' },
  { id: 'flower',    name: 'Blossom',            price: 200, layer: 'float' },
  { id: 'cinnamon',  name: 'Cinnamon sticks',    price: 160, layer: 'rim' },
  { id: 'sparkles',  name: 'Sparkles',           price: 350, layer: 'air' },
];

export const MUSIC = [
  { id: 'library', name: 'Library Afternoon' },
  { id: 'rain',    name: 'Rain on the Window' },
  { id: 'piano',   name: 'Evening Piano' },
  { id: 'city',    name: 'Distant City Lights' },
  { id: 'starlit', name: 'Starlit Study' },
];

export const MIN_DURATION = 60;   // minutes
export const MAX_DURATION = 300;  // minutes
export const DURATION_STEP = 60;  // minutes: the timer offers 1 h ... 5 h

// Longer sessions earn a bonus per minute: 1h -> 64, 2h -> 144, 3h -> 240, 4h -> 352, 5h -> 480.
export function coinsFor(minutes) {
  const m = Math.max(0, minutes);
  return Math.round(m * (1 + Math.max(0, m - 30) / 450));
}

// Ending early keeps half of the plain per-minute rate for the time sipped.
export function coinsForAbandon(minutesSipped) {
  return Math.floor(Math.max(0, minutesSipped) * 0.5);
}

export const STARTER = {
  drinks: DRINKS.filter(d => d.price === 0).map(d => d.id),
  toppings: TOPPINGS.filter(t => t.price === 0).map(t => t.id),
};

export const DEFAULT_PREFS = {
  drinkId: 'lemon',
  toppings: [],
  music: 'rain',
  playing: false,
  volume: 0.6,
  sfx: true,
  durationMin: 180,
};

export const byId = (list, id) => list.find(x => x.id === id);

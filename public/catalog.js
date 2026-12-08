// Shared catalog: used by the browser *and* by the server (which owns prices
// and validates every purchase), so there is one source of truth.

// Each drink has a short three-line description, shown under its name.
export const DRINKS = [
  { id: 'lemon', name: 'Lemon Sparkle', price: 0, poem: [
    'A golden sip of dusk—',
    'where the last light lingers,',
    'soft and slow, before the night.',
  ] },
  { id: 'peach', name: 'Peach Iced Tea', price: 100, poem: [
    'Sun-warmed peach on ice—',
    'a slow, amber afternoon',
    'steeped in summer’s hush.',
  ] },
  { id: 'martini', name: 'Sunset Martini', price: 500, poem: [
    'A sky poured into glass—',
    'orange melting into rose,',
    'one cherry for the sun.',
  ] },
  { id: 'margarita', name: 'Margharita', price: 500, poem: [
    'Lime and a salted rim—',
    'a bright breath of the coast,',
    'cool against the heat.',
  ] },
  { id: 'pinacolada', name: 'Pinna Colada', price: 600, poem: [
    'Coconut and cream—',
    'pineapple sweet as the shore,',
    'an island in a glass.',
  ] },
  { id: 'wine', name: 'Red Wine', price: 0, poem: [
    'Deep as velvet dusk—',
    'a slow and quiet warmth',
    'for the long, late pages.',
  ] },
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

// 100 coins per hour of study: 1h -> 100, 2h -> 200 ... 5h -> 500.
export const COINS_PER_HOUR = 100;
export function coinsFor(minutes) {
  return Math.round(Math.max(0, minutes) * COINS_PER_HOUR / 60);
}

// Ending early keeps half the rate for the time studied (50 coins per hour).
export function coinsForAbandon(minutesSipped) {
  return Math.floor(Math.max(0, minutesSipped) * COINS_PER_HOUR / 60 / 2);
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

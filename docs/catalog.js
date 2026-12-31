// The drinks, the music and the timer's choices.

// Each drink has a short three-line description, shown under its name.
export const DRINKS = [
  { id: 'lemon', name: 'Lemon Sparkle', poem: [
    'A golden sip of dusk—',
    'where the last light lingers,',
    'soft and slow, before the night.',
  ] },
  { id: 'wine', name: 'Red Wine', poem: [
    'Deep as velvet dusk—',
    'a slow and quiet warmth',
    'for the long, late pages.',
  ] },
  { id: 'peach', name: 'Peach Iced Tea', poem: [
    'Sun-warmed peach on ice—',
    'a slow, amber afternoon',
    'steeped in summer’s hush.',
  ] },
  { id: 'martini', name: 'Sunset Martini', poem: [
    'A sky poured into glass—',
    'orange melting into rose,',
    'one cherry for the sun.',
  ] },
  { id: 'margarita', name: 'Margharita', poem: [
    'Lime and a salted rim—',
    'a bright breath of the coast,',
    'cool against the heat.',
  ] },
  { id: 'pinacolada', name: 'Pinna Colada', poem: [
    'Coconut and cream—',
    'pineapple sweet as the shore,',
    'an island in a glass.',
  ] },
  { id: 'espresso', name: 'Espresso Martini', poem: [
    'Midnight under cream—',
    'three dark beans for luck,',
    'and one more chapter.',
  ] },
  { id: 'oldfashioned', name: 'Old Fashioned', poem: [
    'Amber over ice—',
    'a curl of orange, a low lamp,',
    'time taken slowly.',
  ] },
  { id: 'kir', name: 'Kir Royale', poem: [
    'Champagne, blushing rose—',
    'a berry sinks through the stars,',
    'here’s to the finish.',
  ] },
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

export const DEFAULT_PREFS = {
  drinkId: 'lemon',
  music: 'rain',
  playing: false,
  volume: 0.6,
  sfx: true,
  durationMin: 180,
};

export const byId = (list, id) => list.find(x => x.id === id);

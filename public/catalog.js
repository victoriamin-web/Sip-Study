// Shared catalog: used by the browser *and* by the server (which owns prices
// and validates every purchase), so there is one source of truth.

export const DRINK_GROUPS = ['Start here', 'Teas', 'Coffee & cocoa', 'Fruity & fresh', 'Specials'];

export const DRINKS = [
  {
    id: 'matcha', name: 'Matcha Latte', short: 'earthy & creamy', group: 'Start here', price: 0, hot: false,
    liquid: ['#6f9e4c', '#cfe3b0'], surface: '#b9d696',
    blurb: 'Stone-ground green tea whisked into cold milk. Calm, steady focus.',
    long: 'Matcha is whole tea leaf, ground to a powder, so you drink the leaf instead of steeping it. That means caffeine arrives with L-theanine, which smooths the jolt into a long, even hum. Good for reading heavy chapters.',
    caffeine: '~70 mg', pairs: 'long reading sessions',
  },
  {
    id: 'latte', foam: true, name: 'Café Latte', short: 'warm & classic', group: 'Start here', price: 0, hot: true,
    liquid: ['#8a5a3b', '#e2c09b'], surface: '#ecd2b1',
    blurb: 'A double shot under a blanket of steamed milk. The default study companion.',
    long: 'Two shots of espresso, topped up with milk steamed to about 60 °C, where it tastes sweetest. Caffeine peaks around 45 minutes after the first sip, which is roughly when your first focus block gets going.',
    caffeine: '~130 mg', pairs: 'problem sets',
  },
  {
    id: 'brownsugar', name: 'Brown Sugar Milk Tea', short: 'tiger stripes', group: 'Teas', price: 80, hot: false,
    liquid: ['#b98858', '#efdcc2'], surface: '#f3e4cf', stripes: '#6b3a1c',
    blurb: 'Black tea and milk with dark brown-sugar syrup clawing down the glass.',
    long: 'The syrup is painted on the inside of the glass before the milk goes in, so it slides down in stripes. Strong Assam tea underneath keeps it from being just dessert. Best with tapioca pearls.',
    caffeine: '~50 mg', pairs: 'flashcards',
  },
  {
    id: 'hojicha', foam: true, name: 'Hojicha Latte', short: 'roasty, low caffeine', group: 'Teas', price: 150, hot: true,
    liquid: ['#a8693f', '#e6c7a3'], surface: '#ecd4b8',
    blurb: 'Roasted green tea. Toasty and nutty, gentle enough for late nights.',
    long: 'Roasting the tea over charcoal turns it red-brown and burns off much of the caffeine. You get a warm, caramel-ish cup that will not keep you awake after a night revision session.',
    caffeine: '~20 mg', pairs: 'late-night review',
  },
  {
    id: 'chai', foam: true, name: 'Masala Chai', short: 'spiced & cosy', group: 'Teas', price: 220, hot: true,
    liquid: ['#b9804e', '#efd6b6'], surface: '#f1dcc0',
    blurb: 'Black tea simmered with cardamom, ginger, cinnamon and clove.',
    long: 'Real chai is simmered, not steeped: tea, spices, milk and sugar bubble together in one pot. Ginger and cardamom make it feel warmer than it is. A good cup for rainy-day essays.',
    caffeine: '~45 mg', pairs: 'essay writing',
  },
  {
    id: 'cocoa', name: 'Hot Chocolate', short: 'rich & melty', group: 'Coffee & cocoa', price: 120, hot: true,
    liquid: ['#5a301c', '#a46c48'], surface: '#8e5a3b',
    blurb: 'Thick cocoa made from real melted chocolate. A hug in a mug.',
    long: 'Melted chocolate rather than powder gives a thicker, glossier cup. Cocoa has a little caffeine and theobromine, a slower, milder cousin, so it is cosy rather than buzzy.',
    caffeine: '~10 mg', pairs: 'cosy revision',
  },
  {
    id: 'macchiato', name: 'Caramel Macchiato', short: 'layered & sweet', group: 'Coffee & cocoa', price: 260, hot: false,
    liquid: ['#f4e8d4', '#9c6236'], surface: '#a8703f',
    blurb: 'Vanilla milk on ice, espresso floated on top, caramel cross-hatch.',
    long: '"Macchiato" means "marked": the espresso is poured last so it marks the milk and sinks slowly in layers. Stir it or drink it in stages, a different cup every few minutes.',
    caffeine: '~150 mg', pairs: 'coding marathons',
  },
  {
    id: 'strawberry', name: 'Strawberry Milk', short: 'sweet & pink', group: 'Fruity & fresh', price: 60, hot: false,
    liquid: ['#e8798f', '#fbd6de'], surface: '#fcdde4',
    blurb: 'Mashed strawberries at the bottom, cold milk on top. Pure joy.',
    long: 'Macerated strawberries sit at the bottom and slowly bleed pink into the milk. No caffeine at all, just a sugar lift and a very good mood. Great for colourful note-taking.',
    caffeine: 'none', pairs: 'note-taking',
  },
  {
    id: 'yuzu', name: 'Yuzu Honey Tea', short: 'bright citrus', group: 'Fruity & fresh', price: 350, hot: true,
    liquid: ['#eab334', '#f9e597'], surface: '#fbe9a4',
    blurb: 'Yuzu marmalade stirred into hot water. Sunshine for a grey day.',
    long: 'Yuzu-cha is a thick marmalade of yuzu peel and honey, spooned into hot water. Caffeine-free and very fragrant. A good reset between two hard subjects.',
    caffeine: 'none', pairs: 'language practice',
  },
  {
    id: 'butterfly', name: 'Butterfly Pea Lemonade', short: 'changes colour', group: 'Fruity & fresh', price: 500, hot: false,
    liquid: ['#3f53b8', '#c08ad8'], surface: '#d4a6e6',
    blurb: 'Deep blue tea that blushes violet when lemon touches it. Science you can sip.',
    long: 'Butterfly pea flowers hold anthocyanins, natural pH indicators. In neutral water they are ocean blue; add acid (lemon) and they turn purple, then pink. A chemistry lesson in a glass.',
    caffeine: 'none', pairs: 'chemistry, obviously',
  },
  {
    id: 'taro', name: 'Taro Latte', short: 'nutty & lilac', group: 'Specials', price: 420, hot: false,
    liquid: ['#a47fc6', '#e6d6f1'], surface: '#ece0f5',
    blurb: 'Purple taro root blended with milk. Tastes like vanilla cookies.',
    long: 'Taro is a starchy root with a nutty, vanilla-like sweetness. Mashed into milk it turns a soft lilac. Filling, so it is a good choice for a long session.',
    caffeine: 'none', pairs: 'long sessions',
  },
  {
    id: 'sakura', foam: true, name: 'Sakura Latte', short: 'spring in a cup', group: 'Specials', price: 650, hot: true,
    liquid: ['#ef9db3', '#fde3ea'], surface: '#fde8ee',
    blurb: 'Cherry-blossom milk, lightly salty-sweet. Only in season, except here.',
    long: 'Salt-pickled cherry blossoms give a floral, gently salty sweetness, a bit like strawberry and almond. Traditionally a spring treat for new beginnings, like a new semester.',
    caffeine: 'none', pairs: 'fresh starts',
  },
  {
    id: 'golden', foam: true, name: 'Golden Milk', short: 'turmeric glow', group: 'Specials', price: 800, hot: true,
    liquid: ['#d9981d', '#f6d77f'], surface: '#f8df92',
    blurb: 'Turmeric, ginger and black pepper in warm milk. The grand-master cup.',
    long: 'A pinch of black pepper helps your body absorb the curcumin in turmeric. Earthy, warming and caffeine-free. The last drink on the menu, for the most dedicated studiers.',
    caffeine: 'none', pairs: 'final exams',
  },
];

// layer: where it is drawn. 'in' = inside the liquid, 'float' = rides the
// surface, 'top' = sits on whipped cream if present (else the surface),
// 'rim' = hangs on the rim, 'tool' = straw.
export const TOPPINGS = [
  { id: 'straw',      name: 'Paper straw',       price: 0,   layer: 'tool' },
  { id: 'ice',        name: 'Ice cubes',         price: 0,   layer: 'float' },
  { id: 'cream',      name: 'Whipped cream',     price: 0,   layer: 'float' },
  { id: 'strawberry', name: 'Strawberry slices', price: 40,  layer: 'in' },
  { id: 'cinnamon',   name: 'Cinnamon dust',     price: 50,  layer: 'top' },
  { id: 'boba',       name: 'Tapioca pearls',    price: 80,  layer: 'in' },
  { id: 'heart',      name: 'Latte-art heart',   price: 100, layer: 'float' },
  { id: 'marshmallow',name: 'Mini marshmallows', price: 120, layer: 'top' },
  { id: 'cherry',     name: 'Cherry on top',     price: 150, layer: 'top' },
  { id: 'caramel',    name: 'Caramel drizzle',   price: 180, layer: 'top' },
  { id: 'sprinkles',  name: 'Rainbow sprinkles', price: 220, layer: 'top' },
  { id: 'mint',       name: 'Mint sprig',        price: 260, layer: 'top' },
  { id: 'lemon',      name: 'Lemon wheel',       price: 300, layer: 'rim' },
  { id: 'cookie',     name: 'Star cookie',       price: 380, layer: 'rim' },
  { id: 'sakura',     name: 'Sakura petals',     price: 450, layer: 'top' },
];

// Interior geometry for each cup, in scene units (viewBox 600 x 520).
export const CUPS = [
  { id: 'mug',     name: 'Glass mug',       price: 0,   topY: 178, botY: 432, topHW: 98,  botHW: 98, handle: true },
  { id: 'tumbler', name: 'Tall tumbler',    price: 0,   topY: 140, botY: 432, topHW: 106, botHW: 82 },
  { id: 'jar',     name: 'Mason jar',       price: 200, topY: 150, botY: 432, topHW: 100, botHW: 100, jar: true },
  { id: 'teacup',  name: 'Teacup & saucer', price: 350, topY: 255, botY: 420, topHW: 138, botHW: 82, handle: true, saucer: true },
];

export const MUSIC = [
  { id: 'none',      name: 'No music' },
  { id: 'lofi',      name: 'Lo-fi' },
  { id: 'jazz',      name: 'Café jazz' },
  { id: 'classical', name: 'Classical' },
  { id: 'rain',      name: 'Rain' },
  { id: 'cafe',      name: 'Café chatter' },
  { id: 'fire',      name: 'Fireplace' },
  { id: 'white',     name: 'White noise' },
  { id: 'brown',     name: 'Brown noise' },
];

export const MIN_DURATION = 30;   // minutes
export const MAX_DURATION = 300;  // minutes
export const DURATION_STEP = 5;   // minutes

// Longer sessions earn a bonus per minute: 30m -> 30, 1h -> 64, 2h -> 152, 5h -> 480.
export function coinsFor(minutes) {
  const m = Math.max(0, minutes);
  return Math.round(m * (1 + Math.max(0, m - 30) / 450));
}

// Leaving early keeps half of the plain per-minute rate for time sipped.
export function coinsForAbandon(minutesSipped) {
  return Math.floor(Math.max(0, minutesSipped) * 0.5);
}

export const STARTER = {
  drinks: DRINKS.filter(d => d.price === 0).map(d => d.id),
  toppings: TOPPINGS.filter(t => t.price === 0).map(t => t.id),
  cups: CUPS.filter(c => c.price === 0).map(c => c.id),
};

export const DEFAULT_PREFS = {
  drinkId: 'matcha',
  toppings: ['straw', 'ice'],
  cupId: 'tumbler',
  labels: true,
  music: 'none',
  volume: 0.6,
  sfx: true,
  durationMin: 60,
  task: '',
};

export const byId = (list, id) => list.find(x => x.id === id);

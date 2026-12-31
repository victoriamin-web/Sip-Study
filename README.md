# Sip & Study ☕

A cosy study bar. Pick a drink, choose how long you want to study (1–5 h), press **Start**, and the drink slowly empties while you work. It's free, every drink is open from the start, and there is no account to make.

![Main page](screenshots/main.png)

## Try it on your computer

Needs Node 18 or newer. There are no dependencies to install.

```bash
npm start
```

Then open http://localhost:3000.

To see a drink empty quickly, open http://localhost:3000/study.html?speed=60: one real second then counts as one study minute.

## Put it online

The whole site is the `docs/` folder: plain files, with no server or database. On GitHub, open **Settings → Pages**, choose **Deploy from a branch**, then branch **main** and folder **/docs**, and save. The repository has to be public for this on a free account. Every push to `main` then updates the site.

## How it works

- **Design**: the page follows the mockups in `design/`. It is drawn at a fixed size (1670 × 942) and scaled to fit the window. The frames, headings and drink icons come straight from the mockup art (the mockups also show coins and a Toppings panel, which the site leaves out: the BGM list fills that space); everything that changes (drink name, clock, selected states, buttons, the drink itself) is live on top.
- **Welcome page**: the title over a softly blurred bar with drifting lights, and a button to go in.
- **Drinks**: Lemon Sparkle, Red Wine, Peach Iced Tea, Sunset Martini, Margharita, Pinna Colada, Espresso Martini, Old Fashioned and Kir Royale. Each shows its own glass on the bar and its own short three-line description under the name (in `docs/catalog.js`), and comes with its own garnish, in that order: a lemon wheel, none, peach and mint, a cherry, a lime wheel, a cherry and pineapple, coffee beans, an orange peel twist, a raspberry.
- **Sipping**: the liquid drains by volume in real time (cone and bowl glasses drop faster near the top, like a real glass) and sways gently the whole time, full or nearly empty. The surface is a single oval that reaches the glass walls, so no drink is left at the edges. Ice shrinks and melts away as the drink goes down, gone by the last sip. Peach slices and the mint sprig in the Peach Iced Tea sink with the drink and rest at the bottom of the glass when it's done. The garnish on the rim stays put. When the time is up, the empty glass stays on the bar until you close the message. The Old Fashioned's one big ice block gets smaller and rounder and is gone by the last sip; the Espresso Martini's foam rides down and thins, leaving the beans at the bottom; the Kir Royale's raspberry floats down on the surface and comes to rest in the glass.
- **BGM**: Library Afternoon, Rain on the Window, Evening Piano, Distant City Lights and Starlit Study. All are generated live with the Web Audio API (no audio files) and keep playing in a background tab. Click a track to play it; click it again to stop.
- **Study Timer**: 1 h to 5 h. The clock in the top pill shows the chosen time, then counts down while you study. **Pause** becomes **Resume**; **End** finishes early.
- **Saving**: the choices (drink, music, timer) and **any drink in progress** are remembered in the visitor's own browser (`docs/store.js`), and nothing is sent anywhere. A running timer keeps going while the tab is closed; a paused one stays paused. Another browser or device starts fresh, as does clearing the browser's data.

## Files

```
docs/                   the website
docs/index.html         welcome page (with welcome.css and welcome.js)
docs/study.html         main page (with styles.css)
docs/app.js             main page logic
docs/store.js           remembers choices and the drink in progress in the browser
docs/catalog.js         drinks (names, descriptions), music, timer choices
docs/bar.js             draws the drink: glass art, draining liquid, garnish, reflection
docs/candle.js          the candle's flame and flickering light
docs/audio.js           procedural music and sound effects
docs/fit.js             scales the fixed-size page to the window
docs/img/               art cut from the mockups (made by tools/build-assets.py)
docs/fonts/             EB Garamond (SIL Open Font License)
design/                 the design mockups
tools/build-assets.py   rebuilds docs/img/ from design/ (needs Python, Pillow, numpy)
tools/new-drinks.py     draws the drinks that have no mockup (run after build-assets.py)
tools/icons.py          makes the list icons from the drinks' own art (used by both)
tools/backdrop.py       the wine bottles on the shelf, and the candle's light (used by build-assets.py)
server.mjs              shows the site on your own computer (npm start)
tools/welcome-bar.py    paints the blurry bar behind the welcome page
docs/lights.js          the specks of light drifting over it
```

## Changing the art

The images in `docs/img/` are made from the mockups in `design/`. To change the look, update a mockup (same size and layout) and run `python3 tools/build-assets.py`, then `python3 tools/new-drinks.py` (which draws the Espresso Martini, Old Fashioned and Kir Royale, which have no mockup, and a more detailed Sunset Martini) and `python3 tools/welcome-bar.py` (the blurry bar behind the welcome page). If a mockup's layout moves, update the coordinates in that script, in `docs/styles.css`/`docs/app.js` (positions of rows and buttons) and in `docs/bar.js` (each glass's inside shape).

# Sip & Study ☕

A cosy study bar. Pick a drink, choose how long you want to study (1–5 h), press **Start**, and the drink slowly empties while you work. Finish it to earn coins, then spend them on new drinks and toppings.

![Main page](screenshots/main.png)

## Run it

Needs Node 18 or newer. There are no dependencies to install.

```bash
npm start
```

Then open http://localhost:3000, sign up, and start studying.

To try the whole loop quickly, run it so that **1 real second = 1 study minute**:

```bash
npm run dev
```

### Settings (environment variables)

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port to listen on |
| `DATA_DIR` | `./data` | Where `db.json` (accounts and progress) is saved |
| `TIME_SCALE` | `1` | Speeds up the study clock for testing. `60` = 1 s per minute |
| `SECURE_COOKIE` | off | Set to `1` when serving over HTTPS |

## How it works

- **Design**: the page follows the mockups in `design/`. It is drawn at a fixed size (1670 × 942) and scaled to fit the window. The frames, headings, drink icons and topping icons come straight from the mockup art; everything that changes (drink name, coins, clock, selected states, buttons, the drink itself) is live on top.
- **Log in / Sign up**: email and password (8+ characters). "Forgot your password?" explains that resets aren't available yet.
- **Drinks**: Lemon Sparkle, Peach Iced Tea, Sunset Martini, Margharita, Pinna Colada and Red Wine. Each shows its own glass on the bar and its own short three-line description under the name (in `public/catalog.js`).
- **Sipping**: the liquid drains by volume in real time (cone and bowl glasses drop faster near the top, like a real glass) and sways gently the whole time, full or nearly empty. The surface is a single oval that reaches the glass walls, so no drink is left at the edges. Ice shrinks and melts away as the drink goes down, gone by the last sip. Peach slices and the mint sprig in the Peach Iced Tea sink with the drink and rest at the bottom of the glass when it's done. Ice cream slumps into a creamy pool over the last stretch and melts away completely by the last sip. Chocolate and berries ride down with the surface and stay clustered at the bottom. Sparkles shimmer softly, fade out near the end and are gone when the drink is finished. Rim garnishes (cherry, orange, mint, flower, cinnamon) stay put, except that the mint topping on the Peach Iced Tea goes into the drink and sinks with it.
- **Toppings**: click to add or remove; they appear on the drink.
  - Ice cream and chocolate flakes cover the surface wall to wall and stack in that order (ice cream at the bottom, flakes on top). They sink as the drink drains.
  - Berries bob half-sunk in the drink, or sit on top of the ice cream.
  - The cherry sits tilted on the left rim (behind the existing cherry on the Sunset Martini and Pinna Colada).
  - Orange, mint, blossom and cinnamon gather on the right of the rim. Where the glass already has a garnish there (lemon, peach, lime, pineapple), they tuck in behind it.
  - Sparkles shimmer in the background around the drink.
  - Positions for each glass are in `GLASSES` in `public/bar.js`.
- **BGM**: Library Afternoon, Rain on the Window, Evening Piano, Distant City Lights and Starlit Study. All are generated live with the Web Audio API (no audio files) and keep playing in a background tab. Click a track to play it; click it again to stop.
- **Study Timer**: 1 h to 5 h. The clock in the top pill shows the chosen time, then counts down while you study. **Pause** becomes **Resume**; **End** finishes early.
- **Coins**: 100 coins per hour of study (1h → 100 … 5h → 500). Ending early pays half rate (50 an hour) for the minutes already studied.
- **Unlocks**: Lemon Sparkle, Red Wine and the cherry are free. Peach Iced Tea costs 100, Sunset Martini 500, Margharita 500 and Pinna Colada 600. Locked items are dimmed with their price; click one to unlock it.
- **Saving**: each user's coins, unlocks, choices (drink, toppings, music, timer) and **any drink in progress** are saved on the server. Log in from anywhere and carry on where you left off. A running timer keeps going while the tab is closed; a paused one stays paused.

## Security notes

- Passwords are hashed with scrypt and a per-user salt; sessions are random tokens in HttpOnly, SameSite=Lax cookies (stored hashed).
- The server owns the economy. Prices, ownership, timers and rewards are all checked server-side, so editing the page can't mint coins or finish a drink early.
- Cross-origin and non-JSON writes are rejected, and login/sign-up attempts are rate-limited per IP.
- Storage is a single JSON file, which is fine for a personal or classroom-sized site. For many users, swap `db.json` for a real database (all reads and writes go through `db.users` in `server.mjs`).

## Files

```
server.mjs              HTTP server, auth, API, persistence
public/catalog.js       drinks (names, prices, descriptions), toppings, music, coin rate (shared by browser and server)
public/bar.js           draws the drink: glass art, draining liquid, toppings, reflection
public/audio.js         procedural music and sound effects
public/app.js           main page logic
public/login.*          log-in / sign-up page
public/styles.css       main page styles
public/fit.js           scales the fixed-size page to the window
public/img/             art cut from the mockups (made by tools/build-assets.py)
public/fonts/           EB Garamond (SIL Open Font License)
design/                 the design mockups
tools/build-assets.py   rebuilds public/img/ from design/ (needs Python, Pillow, numpy)
```

## Changing the art

The images in `public/img/` are made from the mockups in `design/`. To change the look, update a mockup (same size and layout) and run `python3 tools/build-assets.py`. If a mockup's layout moves, update the coordinates in that script, in `public/styles.css`/`public/app.js` (positions of rows, tiles and buttons) and in `public/bar.js` (each glass's inside shape).

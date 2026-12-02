# Sip & Study ☕

A cosy, illustrated study café. Pick a drink, drag the timer to how long you want to study, press **Start sipping**, and the drink slowly empties while you work. Finish it to earn coins, then spend them on new drinks, toppings and cups.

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

- **Layout**: drinks menu on the left. The centre shows the drink, a short description (top left), coins, time left and status (top right), then cup, toppings and study sounds, plus an on/off switch for part labels. The vertical time bar on the right goes from 30 min to 5 h in 5-minute steps; drag it, or focus it and use the arrow keys.
- **Sipping**: the liquid drains in real time. Its surface ripples and gently sloshes (more after each sip), ice bobs, whipped cream and other toppings ride down with the surface, a straw appears bent where it enters the liquid, and tapioca pearls get slurped near the end.
- **Coins**: finishing a drink pays `coinsFor(minutes)`, with a bonus for longer sessions: 30m → 30, 1h → 64, 2h → 152, 5h → 480. Giving up early pays half rate for the minutes already sipped.
- **Unlocks**: 13 drinks, 15 toppings and 4 cups. Two drinks, three toppings and two cups are free to start with; the rest cost 40–800 coins. A "Next treat" card shows how close you are to the next one.
- **Sounds**: lo-fi, café jazz, classical piano, rain, café chatter, fireplace, white noise and brown noise. They are all generated live with the Web Audio API (no audio files) and keep playing in a background tab. UI sound effects can be turned off separately.
- **Saving**: each user's coins, unlocks, preferences (drink, toppings, cup, labels, music, volume, timer), study history and **any drink in progress** are saved on the server. Log in from anywhere and carry on where you left off. A running timer keeps going while the tab is closed; a paused one stays paused.

## Security notes

- Passwords are hashed with scrypt and a per-user salt; sessions are random tokens in HttpOnly, SameSite=Lax cookies (stored hashed).
- The server owns the economy. Prices, ownership, timers and rewards are all checked server-side, so editing the page can't mint coins or finish a drink early.
- Cross-origin and non-JSON writes are rejected, and login/sign-up attempts are rate-limited per IP.
- Storage is a single JSON file, which is fine for a personal or classroom-sized site. For many users, swap `db.json` for a real database (all reads and writes go through `db.users` in `server.mjs`).

## Files

```
server.mjs          HTTP server, auth, API, persistence
public/catalog.js   drinks, toppings, cups, prices, coin formula (shared by browser and server)
public/scene.js     the illustrated SVG drink scene and its liquid animation
public/audio.js     procedural music, ambience and sound effects
public/app.js       main page logic
public/login.*      sign-up / log-in page
public/styles.css   styles
```

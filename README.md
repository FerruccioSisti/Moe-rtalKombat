# MOERTAL KOMBAT

A browser fighting game for you and your friends where every fighter is a variant of Moe, plus one Honourary Moe:
Zein "Money Suit" Youssef. Online 1v1 through a shareable room link (everyone else in the room spectates and
queues up, winner stays on), local 2 players on one keyboard, and practice against a CPU. Optional accounts keep
a running win/loss record against every opponent.

It's a parody: an original game in the genre, with original fighter names, moves, finishers ("Moetalities"),
announcer lines and emblem. No logos, characters, art or catchphrases from any other fighting game are used.

---

## Run it

You need **Node.js 18 or newer** (20 LTS recommended).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. `npm run dev` starts two things side by side:

| Process | Port | What |
|---|---|---|
| Vite (client) | 5173 | The game, with hot reload. Proxies `/ws` and `/api` to the server. |
| Game server | 8787 | Online rooms (WebSocket) + accounts API. Restarts when server code changes. |

**Play online on your own machine:** open the game in two browser tabs. In one: KOMBAT › CREATE ONLINE ROOM.
The URL now has `?room=XXXXX`; paste that URL into the second tab. A third tab becomes a spectator.

**Production mode locally** (exactly what the host runs):

```bash
npm run build      # builds the client into dist/
npm start          # one server on http://localhost:8787 serves the game, the API and WebSockets
```

---

## Controls

All of these can be rebound in **OPTIONS › CONTROLS** (saved in your browser). Every on-screen key prompt
updates to match your bindings.

| | Player 1 / online | Player 2 (local, same keyboard) |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W or Space | ↑ |
| Crouch | S | ↓ |
| Light attack | Left click or J | Num 1 (or Delete) |
| Heavy attack | Right click or K | Num 2 (or End) |
| Block | Shift or L | Num 3 (or Page Down) |
| Special | E | Num 0 (or Insert) |
| Taunt | Q | Num . (or Home) |
| **Moetality** | hold **S** + press **E** | hold **↓** + press **Num 0** |

The Insert/Home/Delete/End/Page Down cluster is a fallback for keyboards without a numpad.

**Menus:** arrows or mouse to move, Enter or click to confirm, Esc to go back, **R** for Random Moe.
**In a fight:** Esc pauses (offline) or leaves (online, press twice). **H** toggles the practice controls
overlay. **M** mutes from anywhere, or click the speaker button.

**Rules:** best of 3 rounds, 99 seconds each. Light attacks chain into each other and into Heavy (Combo Moe chains
up to 6). Crouching Heavy is a knockdown sweep. Blocking takes a little chip damage. Each Moe has one special
with a cooldown (the meter under their name). After winning the final round you get a few seconds of
"MOETALITY TIME!": hold Crouch and press Special.

---

## Roster

Grid order, top row 1–11, bottom row 12–22. Each fighter has its own config file in
[shared/fighters/](shared/fighters/): stats, special, Moetality, taunt, sounds, crop rectangles for the art, and
body colors.

| # | Fighter | Special | Moetality | Special sound |
|---|---|---|---|---|
| 1 | Classic Moe | Cape Comet | Cape-ital Punishment | `energy_punch` |
| 2 | Hook Moe | Moe Hook | Reel Talk | `spear_chain` |
| 3 | Frosty Moe | Brain Freeze | Moe-sicle | `ice_blast` |
| 4 | Hoodie Moe | Hood Hop | Hood Riddance | `teleport` |
| 5 | Hat Trick Moe | Brim Reaper | Hat's All, Folks | `hat_spin` |
| 6 | Bonehead Moe | Bone Bulldozer | Bone Appetit | `heavy_stomp` |
| 7 | Smug Moe | Smug Mode | Too Cool For You | `counter_ding` |
| 8 | Combo Moe | Hundred Hand Moe | Infinite Combo | `quick_slashes` |
| 9 | Cyber Moe | Eye-Moe Laser | Laser Eye Surgery | `eye_laser` |
| 10 | King Moe | Royal Decree | Royal Flattening | `hammer_slam` |
| 11 | Wing Moe | Wing Dash | Frequent Flyer | `dash` |
| 12 | Movie Star Moe | Box Office Split | Director's Cut | `split_punch` |
| 13 | Bald Moe | Bald Slam | Bald Slam Jam | `ground_pound` |
| 14 | Fireball Moe | Fire Moe-ball | Well Done | `fireball` |
| 15 | Storm Moe | Thunder Dive | Thunderstruck | `lightning_dive` |
| 16 | Inferno Moe | Moe-ltdown | Moe-lten Core | `fire_burst` |
| 17 | Rage Moe | Rage Mode | Rage Quit | `rage_mode` |
| 18 | Toxic Moe | Acid Spit | Acid Reflux | `acid_spit` |
| 19 | Flying Moe | Flying Moe Kick | One-Way Ticket | `flying_kick` |
| 20 | Volt Moe | Chain Lightning | Power Outage | `chain_lightning` |
| 21 | Copycat Moe | Identity Theft | Shrink Wrap | `steal_swirl` |
| 22 | Zein "Money Suit" Youssef (Honourary Moe) | Make It Rain | Hostile Takeover | `make_it_rain` (Moetality: `briefcase_blast`, taunt: `glasses_glint`) |

**EXTRAS › MOVE LIST** shows all of this in-game.

---

## Accounts and win/loss records

Accounts are optional; guests can play everything.

- **Sign in / Create account:** buttons in the top-left of the title screen, or **OPTIONS › GAME**.
  Username (3–16 characters) and password (6+). Passwords are hashed with scrypt on the server, never stored as
  plain text. Your browser keeps a sign-in token.
- When **both** online players are signed in, the result of every match counts:
  - your overall W/L goes up;
  - so does your **head-to-head record with that opponent**, which shows in the room while you're both in it.
- **EXTRAS › RECORDS** lists your record against everyone you've played.
- Guest matches and local/CPU matches don't count.

---

## Audio

All sounds come from `assets/audio/` and are wired up according to `assets/audio/audio-manifest.json`.

- Nothing plays until the first click or key press (browser rule); the title says "PRESS ANY KEY".
- **OPTIONS › AUDIO:** Master, Music (default 35%), Sound effects (80%) and Menu sounds (50%) sliders, an
  announcer toggle and mute. Saved in your browser.
- Music is `.ogg` (gapless loop) with `.mp3` fallback, crossfading menu ↔ fight in about 0.5 s. It ducks to 30%
  during the Moetality window.
- Hits, whooshes and blocks get ±5% random pitch, and each sound is capped at 2 overlapping copies.
- Online, sounds are triggered by the server's game events, so everyone in the room hears the same thing on the
  same frame.

### Testing sounds quickly

**EXTRAS › SOUND TEST** lists every sound in the manifest grouped by type, including which Moe owns each special.
Arrow keys + Enter, or click, to play one. You can play/stop both music loops there too.
In a fight, **Q** (taunt) and **E** (special) are the quickest way to hear a fighter's sounds.

### Voice lines (optional hook)

Drop audio files into `assets/audio/voice/<fighterId>/`, for example `assets/audio/voice/zein/money1.mp3`.
A random one plays on round start, when that fighter's special fires, and when they win. Folders that are
missing or empty are skipped silently. Formats: `.mp3`, `.ogg`, `.wav`, `.m4a`.

The folder name is the fighter's `id` from its config file:
`classic, hook, frosty, hoodie, hattrick, bonehead, smug, combo, cyber, king, wing, moviestar, bald, fireball,
storm, inferno, rage, toxic, flying, volt, copycat, zein`.

Restart `npm run dev` (or rebuild) after adding voice files.

---

## Put it online for free (Render)

[Render](https://render.com)'s free web service supports WebSockets, so one free service runs everything.

1. **Put the project on GitHub.** Create an empty repository, then from this folder:
   ```bash
   git init
   git add .
   git commit -m "Moertal Kombat"
   git branch -M main
   git remote add origin https://github.com/<you>/moertal-kombat.git
   git push -u origin main
   ```
   (`.gitignore` already leaves out `node_modules`, `dist`, `data` and screenshots.)
2. Sign in at **render.com** with GitHub.
3. **New › Blueprint**, pick the repository. Render reads [render.yaml](render.yaml) and creates the
   `moertal-kombat` web service on the free plan. Click **Apply**.
   *Doing it by hand instead:* **New › Web Service**, choose the repo, Runtime **Node**, Build command
   `npm install --include=dev && npm run build`, Start command `npm start`, Instance type **Free**,
   Health check path `/healthz`.
4. Wait for the first deploy (2–4 minutes). Your game is at `https://moertal-kombat-XXXX.onrender.com`.
5. Share it: create a room, click **COPY INVITE LINK**, paste it in Discord.

Every `git push` to `main` redeploys automatically.

**Free-plan things to know:**

- **It sleeps** after about 15 minutes with no visitors. The first visit after that takes 30–60 seconds to wake
  up, so open the link a minute before game night.
- **Keeping account records:** the free plan's disk is wiped on every redeploy and restart, so accounts and W/L
  records reset then. To keep them, either:
  - upgrade the service to a paid instance and add a **Persistent Disk** mounted at `/var/data`, then set the
    env var `DATA_DIR=/var/data`; or
  - just don't redeploy in the middle of a season.

  All data lives in a single file, `$DATA_DIR/moertal-data.json`, so it's easy to back up or move.

Other hosts work too (Fly.io, Railway, any VPS). It's a single Node process: `npm run build`, then `npm start`,
listening on `$PORT`.

---

## Turning it into a Discord Activity later (not built)

A Discord Activity is a web app that runs in an iframe inside a voice channel. Moertal Kombat is already most of
the way there: it's one web page plus one server, it scales to fit any frame, and rooms are joined by code. The
steps would be:

1. **Create an application** in the Discord Developer Portal, enable **Activities**, and set the URL mapping
   `/` → your deployed host (e.g. the Render URL).
2. **Add the Embedded App SDK** (`@discord/embedded-app-sdk`) to the client. On startup, call `ready()`, then
   `authorize` + `authenticate` to get the Discord user.
3. **Use the voice channel as the room:** derive the room code from the SDK's `instanceId` (so everyone in the
   activity lands in the same room automatically, with no link needed) and use the Discord username as the
   player name.
4. **Proxy rules:** inside Discord all requests go through `https://<app_id>.discordsays.com`. Keep the
   WebSocket at `/ws` and the API at `/api`, both relative to the page, which this project already does, and add
   those paths in the portal's URL mappings.
5. **Accounts:** swap username/password for Discord identity. The server would exchange the OAuth code for a
   token (needs the app's client secret as an env var), then key W/L records by Discord user id.
6. Activities are mobile-capable; you'd want on-screen touch buttons for phone players.

---

## Project layout

```
client/            browser game (Phaser 3 + TypeScript)
  scenes/          Boot (loading), Select (title, character select, online lobby), Fight, Options, Extras
  render/          paper-doll fighter renderer, effects/Moetalities, background + wordmark art
  ui/              keycap prompt components (HTML/CSS from the button-icons sheet), overlays, styles
  audio.ts         the one audio manager every scene uses
  input.ts, settings.ts, net.ts
shared/            used by both browser and server
  fighters/        one config file per fighter (01-classic-moe.ts … 22-zein-honourary-moe.ts)
  sim/             deterministic 60 Hz match simulation, moves, CPU
  protocol.ts      online message types
server/            Node server: static files, /api accounts, /ws rooms (authoritative 60 Hz)
scripts/           tests (see below)
assets/            emblem, logo/button reference sheets, audio (as provided)
reference/         the original character select + honourary Moe images (portraits are cropped from these)
```

### How online play works

The server runs the match. Each client sends only its inputs, 60 times a second. The server steps the same
simulation the browser uses offline, at a fixed 60 Hz, and sends every player and spectator the resulting state.
Clients keep a small buffer of 3 frames to smooth out jitter, and catch up if they fall behind. The server keeps
up to 2 frames of each player's input buffered and merges bursts, so nothing a player pressed is lost. At pings
under about 100 ms this feels tight. Above that you'll notice input delay, but both players stay in sync.

---

## Tests

```bash
npm test             # simulation (66 CPU-vs-CPU matches across all 22 Moes) + online (real server, 3 clients)
npm run test:browser # needs `npm run build` first and Edge or Chrome installed: clicks through every screen,
                     # checks panels stay centred at 4 window sizes, plays all 22 Moetalities,
                     # saves screenshots to ./screenshots
```

The online test covers accounts, room create/join, spectators, a full server-run match including a Moetality,
head-to-head recording, winner-stays-on rotation, and forfeit on disconnect. Set `BROWSER=` to a Chrome/Edge path
if the browser test can't find one.

---

## Assumptions I made

Things the brief didn't pin down, and what I chose:

1. **Fighter names, specials and Moetalities are my own inventions**, chosen to fit each portrait (e.g. the
   masked yellow ninja is "Hook Moe"). Rename anything in that fighter's config file.
2. **The label under Zein reads "HONOURARY MOE"** (British spelling, as on the provided image).
3. **Art style:** each fighter is a "paper doll", meaning the head cropped from the character-select image on a
   simple shape body whose colors match the portrait. Zein's head comes from `honorary_moe.png`.
4. **The typo is fixed everywhere:** it's MOERTAL KOMBAT on every screen, the tab title and here.
5. **Local Player 2 keys:** arrows + Num 1 light, Num 2 heavy, Num 3 block, Num 0 special, Num . taunt, with
   Delete/End/Page Down/Insert/Home as a no-numpad fallback. Player 2 can't bind mouse buttons (Player 1 owns the
   mouse).
6. **Moetality input** is "hold Down + press Special". It works during the finish window for whoever won the final
   round, if they're standing.
7. **Online:** the 2 players in the slots fight; everyone else spectates in join order. The winner stays on, the
   loser goes to the back of the line, the next in line steps in. Leaving mid-match counts as a forfeit. Room
   links to a room that no longer exists simply recreate it with the same code. Max 16 people per room.
8. **Accounts were added on request**, replacing the original "no accounts" plan, but stay optional. Records only
   count for online matches where both players are signed in. Usernames are unique, case-insensitive. Guests pick
   a display name (saved in the browser).
9. **Storage** is a JSON file on the server, which is plenty for a friend group (see "Keeping account records" for
   Render).
10. **CPU:** three difficulty levels (OPTIONS › GAME), default Normal. The CPU blocks, punishes, combos, uses its
    special and sometimes goes for a Moetality.
11. **Sounds:**
    - `kick_hit` plays on kick-type moves, alternating with the regular hit sound.
    - `hitspark_crit` plays on counter-hits and on the last hit of a chain.
    - `ko` + slow-mo plays on every round-ending KO.
    - `perfect` plays when the round winner took no damage.
    - `finish` plays when the "MOETALITY TIME!" window opens, with music ducked to 30%.
    - `moetality` plays with the MOETALITY title, once the finisher lands.
    - Every Moe except Zein uses `sfx/taunt` for Q.
12. **Effects that had no file in the manifest** (a few small Moetality extras like the "shatter" crunch) use a
    tiny built-in synth sound rather than leaving silence.
13. **Fonts:** Teko is bundled with the game (via `@fontsource/teko`), so it works offline and needs no Google
    Fonts request. The keycap CSS is copied verbatim from `assets/button-icons-reference.html`.
14. **Hosting:** Render was picked over Fly.io because it needs no credit card or CLI.
15. **Quit** on the title screen closes the tab when the browser allows it. Otherwise it shows a "thanks for
    playing" screen, since browsers don't let pages close themselves.

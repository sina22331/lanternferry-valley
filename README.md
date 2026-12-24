# lanternferry-valley

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sina22331/lanternferry-valley/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sina22331/lanternferry-valley/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**LANTERNFERRY VALLEY — 6 Districts · 18 Landmarks · 24 Quests · 12 Ferry Routes · 4 Seasons**

## Run it

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

An open-world lantern-keeping adventure in one continuous 2400×1600 valley.
You are the valley's lantern keeper: cross rice terraces, a bamboo grove,
sunflower plains, pine highlands, a lantern-lit village and the harbour
docks — on foot, by river ferry, or by hillside tram — and light all
**18 landmark lanterns** to begin the Lantern Festival.

![Cover](screenshots/1-cover.jpg)

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with any
static file server). No build step, no network requests, no downloads —
every sprite, sound and note of music is generated in code.

| Key | Action |
| --- | --- |
| WASD / arrow keys | Walk |
| Shift | Sprint (stamina bar) |
| E | Talk, gather, fish, board ferry/tram, light lanterns, shop |
| Q | At a dock: ferry to the previous dock (E goes to the next) |
| M | Full valley map — districts, 18 landmarks, ferry routes, your route |
| J | Keeper's journal — 24 quests, satchel, lantern progress |
| C | Change season (spring, summer, autumn, winter) |
| T | Let time flow to the next hour |
| F | Release a sky lantern from your satchel |
| N | Mute / unmute the procedural valley music |
| H / Esc | Help / close panels |

## What's in the valley

- **6 districts**, each with its own scenery and palette: Pine Highlands
  (snow-capped beacon, tram), Sunflower Plains (windmill, beehives),
  Rice Terraces (flooded contour bands, waterwheel), Lantern Village
  (market arch, bell tower, tea house), Bamboo Grove (shrine, panda hollow,
  hot spring), Harbour Docks (lighthouse, cargo cranes, fishing piers).
- **18 landmark lanterns** to find and light, each a hand-drawn structure —
  windmill with turning sails, waterfall, rotating lighthouse beam, heron
  roost, steaming hot spring and more. Lighting all 18 triggers the
  Lantern Festival ending.
- **24 quests** from **12 named neighbours**: deliveries across districts,
  gathering, fishing, landmark surveys and lantern-lighting, with a quest
  tracker, dotted route line, edge arrow and journal.
- **12 signed ferry routes** between 12 named docks along the winding river,
  plus a hillside tram — the world is crossable on foot (2 footbridges),
  by ferry, or by tram.
- **Living systems**: day/night cycle with lanterns and windows lighting at
  dusk, golden-hour light, 4 switchable seasons (petals, fireflies, falling
  leaves, snow), 4 weathers (clear, breeze, rain, petal drift), wandering
  neighbours, 40 collectible fireflies, gather spots, fishing with rare
  golden carp, a market shop with 6 goods, coins, stamina, sky lanterns,
  and progress saved to `localStorage`.
- **Procedural audio**: a pentatonic music-box loop, river noise and
  interaction chimes, all synthesised with WebAudio — zero audio files.
- **Deterministic world**: one seed generates all terrain and scenery, so
  the valley (and its screenshots, staged via `?shot=1..4`) is identical
  on every load.

## Screenshots

1. `screenshots/1-cover.jpg` — golden-hour title over the live valley.
2. `screenshots/2-map.jpg` — the full valley map with route and legend.
3. `screenshots/3-quest.jpg` — accepting a quest in Lantern Village.
4. `screenshots/4-night-ferry.jpg` — night ferry crossing under lit lanterns.

All four are real renders of the game's own code in headless Chrome,
staged through the game's deterministic `?shot=` states (see `shots.json`).

## Source layout

- `game/src/data.js` — districts, landmarks, docks, neighbours, 24 quests, shop.
- `game/src/world.js` — seeded terrain, roads, scenery generation, collision.
- `game/src/render.js` — canvas renderer: ground, river, structures, people,
  ferry/tram, dusk lighting, lantern glow, weather.
- `game/src/ui.js` — HUD, minimap, title, map, journal, dialogue, shop, help.
- `game/src/audio.js` — procedural WebAudio music and chimes.
- `game/src/main.js` — state, input, quest logic, rides, saving, shot staging.
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/`, writes `dossier.json`.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>

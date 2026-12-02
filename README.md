# Ember Coast Grand Prix

[![Ember Coast Grand Prix](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/elpablo61/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Entries](https://make.fun/badge/best-racing-game-20261202-2000/elpablo61/best-racing-game-20261202-2000/entries.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/elpablo61/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete, original top-down racing game for the
[best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000):
three laps around a sunset coast circuit against five rivals, in your browser,
with no network request and no install.

## The game

**Ember Coast Grand Prix** — a street circuit that runs along the sea-front,
through a fast right-hander, a tight hairpin and an S-curve section, then
sweeps home past the gantry. Six cars, three laps, one winner.

- **Three cars that play differently:** Comet GT (balanced), Vortex S
  (grips the hairpin, tops out early), Falcon R (fastest straight, loosest tail).
- **Five rivals with their own lines and skill**, rubber-banded so the field
  stays close for the whole race.
- **Real racing rules:** lap counter, live positions, lap and best-lap times,
  checkpoints so cutting the infield never steals a lap, and a checkered
  start/finish line under a gantry.
- **Feel:** speed you can see (speed lines, a big km/h dial), drift smoke and
  skid marks when the tail steps out, sparks and a camera shake when you kiss
  the wall, dust when you run wide, and a three-light countdown start.
- **Sound, synthesized live:** engine, skids, countdown beeps and a finish
  fanfare — Web Audio only, zero audio files.
- **Controls:** W A S D or arrow keys to drive, Space to handbrake/drift,
  P to pause, R to restart, M to mute. Menus work with the mouse.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no
dependencies: `game/` is plain static files.

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` with `buildDossier`.
- `game/index.html` — the page and HUD.
- `game/src/main.js` — state machine and game loop.
- `game/src/track.js` — the coast circuit (control points to racing line).
- `game/src/car.js` — car physics: throttle, braking, drift, grass, walls.
- `game/src/ai.js` — the rival drivers.
- `game/src/race.js` — laps, checkpoints, positions, timing, results.
- `game/src/render.js` — world, cars, effects, HUD, minimap.
- `game/src/particles.js` — smoke, sparks, skid marks.
- `game/src/audio.js` — synthesized engine, skids, beeps, fanfare.
- `game/src/input.js` — keyboard + mouse controls.
- `game/src/config.js` — tuning and car definitions.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — real renders of the game running in Chrome.

## License

MIT — see [LICENSE](LICENSE).

# Ember Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Lhj1-552/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Lhj1-552/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down racing game that runs entirely offline in a desktop browser.
Pick a track and a car, wait for the lights, and race three laps against five
rivals who brake late, drift wide, and will not wait for you.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network, no build step, no install.

- **Drive:** WASD or arrow keys — up accelerates, down/S brakes, left/right
  steers. Space is the handbrake.
- **Menus:** click a track card and a car card, then START RACE — or press
  Enter. P pauses, R races again, M toggles sound.
- **Win:** finish 3 laps first. The HUD shows your lap, your position, your
  race time and best lap, a live speed readout, and a minimap of the whole
  circuit with every car on it.

## What makes it a race, not a drive

- **Corners reward braking early.** The hairpin on Ember Loop and the
  late-braking corner on Harbor Sprint punish anyone who arrives too fast:
  you slide wide onto the grass, lose speed, and watch the field go by.
- **Cars play differently.** Three cars to pick from (and six on the grid):
  the balanced Comet S wedge, the punchy Badger Hatch, and the longtail
  Falcon GT that is slow to wake and unbeatable on a straight. Each has its
  own silhouette, top speed, acceleration, grip and steering.
- **The field stays close.** Rivals ease off when they pull away and push
  when they fall behind, so a race is still a race on lap 3.
- **Feel without sound.** Drifts throw smoke and leave skid marks, wall
  scrapes throw sparks and scrub speed, and the start is three red lights
  counting down to GO. (Sound is synthesised engine hum and skid hiss, and
  can be muted.)
- **Two tracks.** Ember Loop is twisty with a hairpin and esses; Harbor
  Sprint is fast with long straights and two sweepers.

## Files

- `game/index.html` — the page; `game/style.css` — the page around the canvas
- `game/src/main.js` — boot, frame loop, menus, pause
- `game/src/config.js` — cars, tracks, constants
- `game/src/track.js` — the circuit spline and its queries
- `game/src/physics.js` — one car's motion: engine, grip, drift, grass, walls
- `game/src/ai.js` — the rival drivers and the autopilot
- `game/src/race.js` — countdown, laps, positions, timing, results
- `game/src/render.js` — world, cars, HUD, menus, results
- `game/src/particles.js` — smoke, sparks, skid marks
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised engine and skid sound (WebAudio)
- `game/src/shots.js` — deterministic staged scenes for the screenshots
- `game/src/random.js` — seeded RNG
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — real renders of this game's own code in a browser

## Screenshots

The screenshots are staged with `?shot=` URLs so each one is reproducible:

- `1-start.jpg` — `?shot=start` — the grid, lights counting down
- `2-race.jpg` — `?shot=race` — mid-race on Ember Loop, lap 2, field bunched
- `3-finish.jpg` — `?shot=finish` — the results after a full race on Harbor Sprint
- `4-select.jpg` — `?shot=select` — the track and car select screen

## License

MIT — see `LICENSE`.

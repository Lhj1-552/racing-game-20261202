// shots.js — deterministic screenshot scenes for the entry's screenshots.
// `?shot=start|race|finish|select` drives the game into a fixed, seeded state
// and runs the autopilot forward a fixed number of steps, so the same URL
// always renders the same frame. One file, one job: staged screenshots.

import { TRACKS, CARS } from './config.js';
import { Track } from './track.js';
import { startRace, stepRace, PHASE } from './race.js';
import { makeDriver } from './ai.js';
import { makeRng } from './random.js';
import { FIXED_STEP } from './config.js';

// Build the six-car field: the player's pick first, then five rivals.
export function buildField(trackIndex, carIndex, seed) {
  const rng = makeRng(seed);
  const track = new Track(TRACKS[trackIndex]);
  const picked = CARS[carIndex];
  const rivals = CARS.filter((c) => c.id !== picked.id).slice(0, 5);
  const defs = [picked, ...rivals];
  const drivers = defs.map((_, i) => {
    if (i === 0) return makeDriver(makeRng(seed + 77), 0.85, 0.5);
    return makeDriver(makeRng(seed + i * 13), 0.45 + rng() * 0.5, 0.3 + rng() * 0.6);
  });
  return { track, defs, drivers };
}

// Returns a ready-to-render state for the named shot, or null for none.
export function makeShotScene(name, seed) {
  if (name === 'select') return { mode: 'select', seed };
  const trackIndex = name === 'finish' ? 1 : 0;
  const carIndex = name === 'finish' ? 2 : 0;
  const { track, defs, drivers } = buildField(trackIndex, carIndex, seed);
  const race = startRace(track, defs, makeRng(seed), 0, true);
  const lapsToRun = name === 'start' ? 0 : name === 'race' ? 62 : 999;
  if (name === 'start') {
    // Grid, lights about to go: run the countdown most of the way.
    race.countdown = 1.05;
    return { mode: 'race', race, drivers, seed };
  }
  if (name === 'race') {
    // Mid-race, lap 2, the field bunched through the esses.
    runSteps(race, drivers, 75);
    return { mode: 'race', race, drivers, seed };
  }
  if (name === 'finish') {
    // Drive the whole race on autopilot, then freeze on the results screen.
    runSteps(race, drivers, 600);
    race.phase = PHASE.FINISHED;
    return { mode: 'race', race, drivers, seed };
  }
  return null;
}

function runSteps(race, drivers, seconds) {
  const steps = Math.round(seconds / FIXED_STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(race, { throttle: 0, brake: 0, steer: 0 }, drivers, FIXED_STEP);
    if (race.phase === PHASE.FINISHED) break;
  }
}

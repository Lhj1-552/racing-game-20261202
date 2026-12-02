// race.js — the race itself: countdown lights, lap counting, positions, lap
// times and the results table. It owns the clock and the standings; it does
// not draw anything or move any car. One file, one job.

import { TOTAL_LAPS, FIXED_STEP } from './config.js';
import { makeCarState, stepCar } from './physics.js';
import { driveAi } from './ai.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHING: 'finishing', // player is done; the field gets time to finish too
  FINISHED: 'finished',
};

export function startRace(track, carDefs, rng, playerCarIndex, autopilot) {
  const racers = carDefs.map((car, i) => {
    const pose = track.startPose(i, carDefs.length);
    const state = makeCarState(car, pose);
    state.sampleIndex = track.nearestIndex(pose.x, pose.y, 0);
    // Start progress at the grid slot's true distance along the lap: cars
    // behind the line start near the end, and lap counting depends on it.
    state.progress = track.samples[state.sampleIndex].dist;
    return state;
  });
  return {
    track,
    racers,
    playerIndex: playerCarIndex,
    phase: PHASE.COUNTDOWN,
    countdown: 3.999, // 3, 2, 1, GO — one second a light
    time: 0,
    lap: 1,
    autopilot,
    results: [],
    message: '',
    messageTime: 0,
  };
}

export function racePosition(race, racerIndex) {
  // On the grid the order is the grid order, not the progress order: cars
  // behind the line read as further along the lap than the car on the line.
  if (race.phase === PHASE.COUNTDOWN) return racerIndex + 1;
  const order = [...race.racers.keys()].sort((a, b) => {
    const ra = race.racers[a];
    const rb = race.racers[b];
    if (ra.finished !== rb.finished) return ra.finished ? -1 : 1;
    if (ra.finished && rb.finished) return ra.finishTime - rb.finishTime;
    const pa = (ra.lap - 1) * race.track.length + ra.progress;
    const pb = (rb.lap - 1) * race.track.length + rb.progress;
    return pb - pa;
  });
  return order.indexOf(racerIndex) + 1;
}

function lapProgress(racer, trackLength) {
  return (racer.lap - 1) * trackLength + racer.progress;
}

// One fixed step of the race. `playerInput` is { throttle, brake, steer }.
export function stepRace(race, playerInput, drivers, dt) {
  if (race.phase === PHASE.COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE.RACING;
      race.time = 0;
      for (const r of race.racers) r.lapStart = 0;
    }
    return;
  }
  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHING) return;
  race.time += dt;

  const player = race.racers[race.playerIndex];
  const playerTotal = lapProgress(player, race.track.length);

  for (let i = 0; i < race.racers.length; i++) {
    const racer = race.racers[i];
    if (racer.finished) continue;
    let input;
    if (i === race.playerIndex && !race.autopilot) {
      input = playerInput;
    } else {
      input = driveAi(
        drivers[i], racer, race.track, race.time,
        i === race.playerIndex ? null : playerTotal,
        i === race.playerIndex,
      );
    }
    const surface = racer.offTrack ? 'grass' : 'road';
    stepCar(racer, input, surface, dt);
    racer.throttle = input.throttle;
    racer.brake = input.brake;
    racer.steer = input.steer;

    // Track position, walls and laps.
    const track = race.track;
    racer.sampleIndex = track.nearestIndex(racer.x, racer.y, racer.sampleIndex);
    const { lateral, progress } = track.lateralAndProgress(racer.x, racer.y, racer.sampleIndex);
    racer.offTrack = Math.abs(lateral) > track.halfWidth - 1;
    // Wall: past the edge plus a car half-length, shove back and scrub speed.
    const wallAt = track.halfWidth + 5;
    racer.scraping = false;
    if (Math.abs(lateral) > wallAt) {
      const s = track.samples[racer.sampleIndex];
      const push = Math.abs(lateral) - wallAt;
      const dir = lateral > 0 ? -1 : 1;
      racer.x += s.nx * dir * push;
      racer.y += s.ny * dir * push;
      const intoWall = -(racer.vx * s.nx + racer.vy * s.ny) * (lateral > 0 ? 1 : -1);
      if (intoWall > 2) {
        racer.vx *= 0.82;
        racer.vy *= 0.82;
        racer.scraping = true;
      }
    }
    // Lap line: progress wraps from near the end back to near the start, but
    // only counts once the car has driven forward past halfway round — cars
    // start just behind the line, so the first crossing is the start, not a
    // lap. Arming needs a forward crossing of halfway, not merely being past
    // it: a car sitting behind the line starts with progress near the end.
    if (!racer.passedHalf && racer.progress < track.length * 0.5 && progress > track.length * 0.5) racer.passedHalf = true;
    if (racer.passedHalf && racer.progress > track.length * 0.75 && progress < track.length * 0.25) {
      racer.passedHalf = false;
      racer.lap += 1;
      const lapTime = race.time - racer.lapStart;
      racer.lastLapTime = lapTime;
      if (racer.bestLap === null || lapTime < racer.bestLap) racer.bestLap = lapTime;
      racer.lapStart = race.time;
      if (racer.lap > TOTAL_LAPS) {
        racer.finished = true;
        racer.finishTime = race.time;
        race.results.push({ index: i, time: race.time, bestLap: racer.bestLap });
      }
    }
    racer.progress = progress;
  }

  // When the player finishes, the race keeps running until the field is
  // home or the wait runs out, so the results table is full, not DNFs.
  if (player.finished && race.phase === PHASE.RACING) {
    race.phase = PHASE.FINISHING;
    race.finishWait = 20;
    race.message = `Finished P${racePosition(race, race.playerIndex)} — waiting for the field…`;
    race.messageTime = 20;
  }
  if (race.phase === PHASE.FINISHING) {
    race.finishWait -= dt;
    const allDone = race.racers.every((r) => r.finished);
    if (allDone || race.finishWait <= 0) {
      race.phase = PHASE.FINISHED;
      race.message = 'Race over — see the results';
      race.messageTime = 4;
    }
  }
  if (race.messageTime > 0) race.messageTime -= dt;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function kmh(speedMs) {
  return Math.round(Math.abs(speedMs) * 3.6);
}

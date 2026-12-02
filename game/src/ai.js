// ai.js — the rival drivers and the autopilot that drives the player's car in
// screenshot mode. Each driver chases a point up the road, brakes early for
// corners, and eases off when it pulls too far ahead so the field stays close.
// One file, one job: deciding throttle, brake and steer for a car.

export function makeDriver(rng, skill, aggression) {
  return {
    rng,
    skill, // 0..1: higher = later braking, tighter line
    aggression, // 0..1: higher = more willing to run wide
    wobble: 0,
    targetLateral: 0,
  };
}

// Returns { throttle, brake, steer } for one step.
export function driveAi(driver, state, track, raceTime, playerProgress, isPlayerCar) {
  const car = state.car;
  const idx = state.sampleIndex;
  const speed = Math.abs(state.speed);

  // Look further ahead the faster we go; pick the racing line's lateral offset
  // from a slow sine so rivals do not all queue on the centreline.
  driver.wobble += 0.016;
  const line = Math.sin(driver.wobble * 0.7 + driver.skill * 9) * track.halfWidth * 0.42 * driver.aggression;
  const lookAhead = 14 + speed * 0.9;
  const target = track.sampleAt(track.samples[idx].dist + lookAhead);
  const tx = target.x + target.nx * line;
  const ty = target.y + target.ny * line;

  // Steer toward the target point.
  const dx = tx - state.x;
  const dy = ty - state.y;
  const desired = Math.atan2(dy, dx);
  let diff = desired - state.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the tighter the road ahead, the slower we must be. Skilled
  // drivers brake later, so their look-ahead is shorter and their target faster.
  const tightness = track.curvatureAhead(idx, 26 + speed * 0.55);
  const cornerSpeed = 76 / (1 + tightness * 300);
  let targetSpeed = Math.min(car.topSpeed, cornerSpeed + driver.skill * 9);

  // Rubber band: a rival far ahead of the player lifts a little, one behind
  // pushes a little, so the field stays close for the whole race. The gap is
  // measured in total lap progress, not the lap-local sample distance.
  if (!isPlayerCar && playerProgress !== null) {
    const myTotal = (state.lap - 1) * track.length + state.progress;
    const gap = myTotal - playerProgress;
    if (gap > 120) targetSpeed *= 0.93;
    else if (gap < -120) targetSpeed *= 1.05;
  }

  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed) throttle = 0.55 + driver.skill * 0.45;
  else if (speed > targetSpeed + 3) brake = Math.min(1, (speed - targetSpeed) / 14);
  else throttle = 0.25;

  // Grass recovery: get back on the road, gently.
  if (state.offTrack) {
    throttle = Math.min(throttle, 0.5);
  }
  return { throttle, brake, steer };
}

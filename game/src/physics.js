// physics.js — one car's motion: engine, braking, steering with speed, grip
// that lets the tail step out, grass drag, and wall scrapes. Pure numbers in,
// new state out; it knows nothing about rendering or input. One file, one job.

export function makeCarState(car, pose) {
  return {
    car,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    speed: 0, // forward speed along the car's nose, m/s
    slip: 0, // lateral slide, m/s — drives smoke and skid marks
    throttle: 0,
    brake: 0,
    steer: 0,
    offTrack: false,
    scraping: false,
    sampleIndex: 0,
    progress: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    bestLap: null,
    lapStart: 0,
    lastLapTime: null,
    driftTime: 0,
  };
}

// steer: -1..1, throttle: 0..1, brake: 0..1. `surface` is 'road' | 'grass'.
// Returns events the caller turns into particles/sound: { drift, scrape }.
export function stepCar(state, input, surface, dt) {
  const c = state.car;
  const forwardX = Math.cos(state.angle);
  const forwardY = Math.sin(state.angle);
  const rightX = -forwardY;
  const rightY = forwardX;

  // Split velocity into forward and lateral parts.
  let fwd = state.vx * forwardX + state.vy * forwardY;
  let lat = state.vx * rightX + state.vy * rightY;

  const grip = surface === 'grass' ? c.grip * 0.45 : c.grip;
  const maxSpeed = surface === 'grass' ? c.topSpeed * 0.55 : c.topSpeed;

  // Engine and brakes work along the nose.
  if (input.throttle > 0) fwd += c.accel * input.throttle * dt * (1 - Math.max(0, fwd) / (maxSpeed * 1.15));
  if (input.brake > 0) {
    const decel = 58 * input.brake;
    fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), decel * dt);
  }
  // Rolling drag + air drag; grass drags much harder.
  const drag = surface === 'grass' ? 1.9 : 0.55;
  fwd -= fwd * drag * dt * 0.28;
  fwd -= fwd * Math.abs(fwd) * 0.0035 * dt;

  // Steering: the nose turns faster at low speed, less at high speed, and
  // hardly at all standing still. Hard steering at speed breaks traction.
  const speedFactor = Math.min(1, Math.abs(fwd) / 14);
  const steerAuthority = c.turn * speedFactor * (1 - Math.min(0.45, Math.abs(fwd) / maxSpeed * 0.45));
  state.angle += input.steer * steerAuthority * dt * Math.sign(fwd || 1);
  const hardTurn = Math.abs(input.steer) > 0.85 && Math.abs(fwd) > 26;

  // Grip kills lateral slide; a hard turn or grass lets the tail hang out.
  const gripRate = hardTurn ? grip * 0.55 : grip;
  lat -= lat * Math.min(1, gripRate * dt);
  if (hardTurn) lat += input.steer * 9 * dt;
  state.slip = lat;
  state.driftTime = Math.abs(lat) > 6 && Math.abs(fwd) > 18 ? state.driftTime + dt : 0;

  // Recompose velocity from the (possibly rotated) frame.
  const nfx = Math.cos(state.angle);
  const nfy = Math.sin(state.angle);
  const nrx = -nfy;
  const nry = nfx;
  state.vx = nfx * fwd + nrx * lat;
  state.vy = nfy * fwd + nry * lat;
  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.speed = fwd;

  return { drift: state.driftTime > 0.12, hardTurn };
}

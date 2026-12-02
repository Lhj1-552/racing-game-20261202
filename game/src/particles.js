// particles.js — tire smoke, wall sparks and skid marks. The marks persist on
// an offscreen canvas so a drifted corner stays visible; smoke and sparks are
// short-lived sprites. One file, one job: things cars leave behind.

export function makeParticles() {
  return {
    smoke: [], // { x, y, vx, vy, life, maxLife, size }
    sparks: [], // { x, y, vx, vy, life }
    marksCanvas: null,
    marksCtx: null,
    lastMark: new Map(), // racer index -> { x, y } of last skid dab
  };
}

export function initMarks(particles, worldSize) {
  const c = document.createElement('canvas');
  c.width = worldSize;
  c.height = worldSize;
  particles.marksCanvas = c;
  particles.marksCtx = c.getContext('2d');
}

export function addSmoke(particles, x, y, vx, vy) {
  if (particles.smoke.length > 220) particles.smoke.shift();
  particles.smoke.push({
    x, y,
    vx: vx * 0.3 + (Math.random() - 0.5) * 4,
    vy: vy * 0.3 + (Math.random() - 0.5) * 4,
    life: 0,
    maxLife: 0.7 + Math.random() * 0.5,
    size: 5 + Math.random() * 6,
  });
}

export function addSparks(particles, x, y, nx, ny) {
  for (let i = 0; i < 6; i++) {
    if (particles.sparks.length > 160) particles.sparks.shift();
    particles.sparks.push({
      x, y,
      vx: nx * (20 + Math.random() * 40) + (Math.random() - 0.5) * 30,
      vy: ny * (20 + Math.random() * 40) + (Math.random() - 0.5) * 30,
      life: 0,
      maxLife: 0.25 + Math.random() * 0.3,
    });
  }
}

// A skid dab at each rear wheel while the car slides. `toWorld` maps world
// metres onto the marks canvas.
export function addSkid(particles, racerIndex, x, y, toWorld) {
  const ctx = particles.marksCtx;
  if (!ctx) return;
  const last = particles.lastMark.get(racerIndex);
  const [px, py] = toWorld(x, y);
  ctx.strokeStyle = 'rgba(20, 20, 24, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (last) {
    ctx.moveTo(last[0], last[1]);
    ctx.lineTo(px, py);
  } else {
    ctx.moveTo(px, py);
    ctx.lineTo(px + 0.1, py + 0.1);
  }
  ctx.stroke();
  particles.lastMark.set(racerIndex, [px, py]);
}

export function clearSkid(particles, racerIndex) {
  particles.lastMark.delete(racerIndex);
}

export function stepParticles(particles, dt) {
  for (const s of particles.smoke) {
    s.life += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.size += 14 * dt;
  }
  particles.smoke = particles.smoke.filter((s) => s.life < s.maxLife);
  for (const s of particles.sparks) {
    s.life += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 60 * dt;
  }
  particles.sparks = particles.sparks.filter((s) => s.life < s.maxLife);
}

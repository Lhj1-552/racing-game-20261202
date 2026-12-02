// render.js — everything the player sees: the grass and asphalt, the kerbs and
// the chequered start line, the cars (each silhouette drawn from its shape),
// smoke, sparks and skid marks, the HUD (lap, speed, position, minimap, lights)
// and the menus. It reads race state; it never changes it. One file, one job.

import { VIEW_WIDTH, VIEW_HEIGHT, TOTAL_LAPS, TRACKS, CARS } from './config.js';
import { formatTime, kmh, racePosition } from './race.js';
import { makeRng } from './random.js';

const ZOOM = 4.4; // screen pixels per world metre
const MARKS_SIZE = 1024;

// ---- decoration, seeded once per track ------------------------------------
let decor = null;
export function prepareDecor(track, seed) {
  const rng = makeRng(seed);
  const b = track.bounds;
  const tufts = [];
  const trees = [];
  for (let i = 0; i < 420; i++) {
    const x = b.minX + rng() * (b.maxX - b.minX);
    const y = b.minY + rng() * (b.maxY - b.minY);
    const idx = track.nearestIndex(x, y, 0);
    const { lateral } = track.lateralAndProgress(x, y, idx);
    if (Math.abs(lateral) < track.halfWidth + 8) continue;
    if (rng() < 0.16) trees.push({ x, y, r: 6 + rng() * 7 });
    else tufts.push({ x, y, r: 1.5 + rng() * 3.5 });
  }
  decor = { tufts, trees };
}

// ---- camera ---------------------------------------------------------------
function cameraFor(player) {
  return { x: player.x, y: player.y, zoom: ZOOM };
}

// ---- world ----------------------------------------------------------------
function drawTrack(ctx, track) {
  const pts = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  };
  // Outer edge (white line), then asphalt, then a slightly lighter centre.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = track.width + 2.4;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#3a3d44';
  ctx.lineWidth = track.width;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#43464e';
  ctx.lineWidth = track.width - 5;
  ctx.stroke();

  // Kerbs on the tight corners: red/white ticks along both edges.
  for (let i = 0; i < pts.length; i += 2) {
    const s = pts[i];
    const k = track.curvatureAhead(i, 20);
    if (k < 0.0035) continue;
    const on = Math.floor(s.dist / 6) % 2 === 0;
    ctx.fillStyle = on ? '#e33f2f' : '#f2efe6';
    for (const side of [-1, 1]) {
      const ex = s.x + s.nx * side * (track.halfWidth - 0.5);
      const ey = s.y + s.ny * side * (track.halfWidth - 0.5);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(-2.2, -1.6, 4.4, 3.2);
      ctx.restore();
    }
  }

  // Chequered start/finish line across the road at sample 0.
  const s0 = pts[0];
  const cols = 8;
  const rows = 2;
  const cellW = track.width / cols;
  const cellL = 2.4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f8f8f8';
      const lat = -track.halfWidth + c * cellW;
      const along = r * cellL;
      ctx.save();
      ctx.translate(s0.x + s0.nx * lat - s0.tx * along, s0.y + s0.ny * lat - s0.ty * along);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillRect(0, 0, cellL, cellW + 0.5);
      ctx.restore();
    }
  }
}

function drawCarShape(ctx, shape, color, dark, number) {
  // Drawn pointing +x, length 7 m, width 3.4 m. Each shape is a different
  // silhouette so cars are told apart without reading a number.
  ctx.fillStyle = '#101014';
  for (const [wx, wy] of [[-2.2, -1.9], [2.2, -1.9], [-2.2, 1.9], [2.2, 1.9]]) {
    ctx.fillRect(wx - 0.9, wy - 0.55, 1.8, 1.1);
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  if (shape === 'wedge') {
    ctx.moveTo(3.6, 0);
    ctx.lineTo(2.2, -1.7);
    ctx.lineTo(-2.8, -1.7);
    ctx.lineTo(-3.4, -1.1);
    ctx.lineTo(-3.4, 1.1);
    ctx.lineTo(-2.8, 1.7);
    ctx.lineTo(2.2, 1.7);
  } else if (shape === 'hatch') {
    ctx.moveTo(2.6, -1.2);
    ctx.quadraticCurveTo(3.4, 0, 2.6, 1.2);
    ctx.lineTo(1.4, 1.7);
    ctx.lineTo(-3.0, 1.7);
    ctx.quadraticCurveTo(-3.5, 0, -3.0, -1.7);
    ctx.lineTo(1.4, -1.7);
  } else if (shape === 'longtail') {
    ctx.moveTo(3.4, -0.9);
    ctx.lineTo(3.9, 0);
    ctx.lineTo(3.4, 0.9);
    ctx.lineTo(1.2, 1.5);
    ctx.lineTo(-3.6, 1.5);
    ctx.lineTo(-4.1, 0.9);
    ctx.lineTo(-4.1, -0.9);
    ctx.lineTo(-3.6, -1.5);
    ctx.lineTo(1.2, -1.5);
  } else if (shape === 'dart') {
    ctx.moveTo(3.5, -0.8);
    ctx.lineTo(3.5, 0.8);
    ctx.lineTo(-1.0, 1.1);
    ctx.lineTo(-3.3, 0.7);
    ctx.lineTo(-3.3, -0.7);
    ctx.lineTo(-1.0, -1.1);
  } else {
    // box (van)
    ctx.rect(-3.5, -1.7, 7, 3.4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Windshield + roof, then the race number on the roof.
  ctx.fillStyle = 'rgba(18, 24, 34, 0.85)';
  if (shape === 'longtail') ctx.fillRect(-0.6, -1.1, 2.0, 2.2);
  else if (shape === 'box') ctx.fillRect(1.6, -1.2, 1.6, 2.4);
  else ctx.fillRect(0.2, -1.2, 1.8, 2.4);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 1.9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), shape === 'box' ? -1.2 : -1.1, 0);
}

export function drawWorld(ctx, race, particles, toMarks) {
  const player = race.racers[race.playerIndex];
  const cam = cameraFor(player);
  const cx = VIEW_WIDTH / 2;
  const cy = VIEW_HEIGHT / 2;
  ctx.save();
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cx - cam.x * cam.zoom, cy - cam.y * cam.zoom);

  // Grass: fill the whole visible view, not just the track's bounds, so the
  // camera never shows the page background past the circuit's edge.
  const b = race.track.bounds;
  const viewW = VIEW_WIDTH / cam.zoom + 40;
  const viewH = VIEW_HEIGHT / cam.zoom + 40;
  ctx.fillStyle = '#5d8a48';
  ctx.fillRect(cam.x - viewW / 2, cam.y - viewH / 2, viewW, viewH);
  if (decor) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
    for (const t of decor.tufts) {
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, t.r, t.r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const tr of decor.trees) {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e4d1c';
      ctx.beginPath();
      ctx.arc(tr.x - tr.r * 0.3, tr.y - tr.r * 0.3, tr.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTrack(ctx, race.track);

  // Skid marks live on their own canvas, drawn in world space.
  if (particles.marksCanvas) {
    ctx.drawImage(particles.marksCanvas, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
  }

  // Cars, furthest first so overlaps read correctly.
  const order = [...race.racers.keys()].sort((a, c) => race.racers[a].y - race.racers[c].y);
  for (const i of order) {
    const r = race.racers[i];
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(0.3, 0.6, 3.9, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Drift reads without sound: the body yaws away from its velocity.
    const driftYaw = Math.max(-0.22, Math.min(0.22, -r.slip * 0.012));
    ctx.rotate(driftYaw);
    drawCarShape(ctx, r.car.shape, r.car.color, r.car.dark, i + 1);
    ctx.restore();
    if (i === race.playerIndex) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 3px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', 0, -9);
      ctx.restore();
    }
  }

  // Smoke puffs, then sparks.
  for (const s of particles.smoke) {
    const a = (1 - s.life / s.maxLife) * 0.45;
    ctx.fillStyle = `rgba(226, 226, 222, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size / ZOOM * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 0.5;
  for (const s of particles.sparks) {
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- HUD ------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

export function drawHud(ctx, race, muted) {
  const player = race.racers[race.playerIndex];
  const pos = racePosition(race, race.playerIndex);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap, position, time.
  panel(ctx, 16, 14, 208, 108);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 30px sans-serif';
  const lapText = player.finished ? `LAP ${TOTAL_LAPS}/${TOTAL_LAPS}` : `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  ctx.fillText(lapText, 32, 50);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd94d' : '#ffffff';
  ctx.fillText(`P${pos} / ${race.racers.length}`, 32, 80);
  ctx.fillStyle = '#c9d2dc';
  ctx.font = '16px sans-serif';
  ctx.fillText(formatTime(race.time), 32, 106);
  if (player.bestLap) {
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 118, 106);
  }

  // Top-right: speed you can see at a glance.
  panel(ctx, VIEW_WIDTH - 224, 14, 208, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(String(kmh(player.speed)), VIEW_WIDTH - 40, 66);
  ctx.fillStyle = '#c9d2dc';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('km/h', VIEW_WIDTH - 40, 92);
  const barW = 176;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW_WIDTH - 208, 100, barW, 8);
  ctx.fillStyle = player.offTrack ? '#e07840' : '#4dd07a';
  ctx.fillRect(VIEW_WIDTH - 208, 100, barW * Math.min(1, Math.abs(player.speed) / player.car.topSpeed), 8);
  if (player.offTrack) {
    ctx.fillStyle = '#ffb08a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('OFF TRACK', VIEW_WIDTH - 40, 134);
  }

  // Countdown lights, dead centre.
  if (race.phase === 'countdown') {
    const lit = 3 - Math.floor(race.countdown);
    panel(ctx, VIEW_WIDTH / 2 - 150, 150, 300, 92);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(VIEW_WIDTH / 2 - 80 + i * 80, 196, 26, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : '#3a2020';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('GET READY…', VIEW_WIDTH / 2, 232);
  }
  if (race.phase === 'racing' && race.time < 0.9) {
    ctx.fillStyle = '#4dd07a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('GO!', VIEW_WIDTH / 2, 240);
  }
  if (race.message && race.messageTime > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(race.message, VIEW_WIDTH / 2, 300);
  }

  // Minimap: the whole track, dots for every car, bottom-right.
  const b = race.track.bounds;
  const mw = 190;
  const mh = 130;
  const mx = VIEW_WIDTH - mw - 16;
  const my = VIEW_HEIGHT - mh - 16;
  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16);
  const scale = Math.min(mw / (b.maxX - b.minX), mh / (b.maxY - b.minY));
  const ox = mx + (mw - (b.maxX - b.minX) * scale) / 2;
  const oy = my + (mh - (b.maxY - b.minY) * scale) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox + (race.track.samples[0].x - b.minX) * scale, oy + (race.track.samples[0].y - b.minY) * scale);
  for (const s of race.track.samples) ctx.lineTo(ox + (s.x - b.minX) * scale, oy + (s.y - b.minY) * scale);
  ctx.closePath();
  ctx.strokeStyle = '#9aa3ad';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < race.racers.length; i++) {
    const r = race.racers[i];
    ctx.fillStyle = i === race.playerIndex ? '#ffffff' : r.car.color;
    ctx.beginPath();
    ctx.arc(ox + (r.x - b.minX) * scale, oy + (r.y - b.minY) * scale, i === race.playerIndex ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Bottom-left: controls and mute state.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '14px sans-serif';
  ctx.fillText('WASD / arrows — drive · Space — brake · P — pause · M — sound ' + (muted ? 'off' : 'on'), 16, VIEW_HEIGHT - 16);
  ctx.restore();
}

// ---- menus ----------------------------------------------------------------
export function drawMenu(ctx, state) {
  ctx.save();
  // Dim the track behind the menu so the circuit stays visible.
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('EMBER CIRCUIT', VIEW_WIDTH / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('A top-down sprint on two home-made circuits. Three laps. Six cars. No mercy.', VIEW_WIDTH / 2, 142);

  // Track cards.
  state.trackButtons = [];
  TRACKS.forEach((t, i) => {
    const x = VIEW_WIDTH / 2 - 430 + i * 440;
    const y = 180;
    const w = 420;
    const h = 130;
    const selected = state.trackIndex === i;
    ctx.fillStyle = selected ? 'rgba(255, 217, 77, 0.92)' : 'rgba(20, 26, 34, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.fillStyle = selected ? '#141414' : '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(t.name, x + w / 2, y + 42);
    ctx.font = '16px sans-serif';
    ctx.fillText(t.blurb, x + w / 2, y + 72);
    ctx.fillText(`Par ${t.par} · ${t.width} m wide`, x + w / 2, y + 100);
    state.trackButtons.push({ x, y, w, h, trackIndex: i });
  });

  // Car cards (the three the player may pick).
  state.carButtons = [];
  CARS.slice(0, 3).forEach((c, i) => {
    const x = VIEW_WIDTH / 2 - 430 + i * 295;
    const y = 340;
    const w = 275;
    const h = 150;
    const selected = state.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(255, 217, 77, 0.92)' : 'rgba(20, 26, 34, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    // The car itself, drawn big.
    ctx.save();
    ctx.translate(x + w / 2, y + 52);
    ctx.scale(9, 9);
    drawCarShape(ctx, c.shape, c.color, c.dark, i + 1);
    ctx.restore();
    ctx.fillStyle = selected ? '#141414' : '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(c.name, x + w / 2, y + 108);
    ctx.font = '14px sans-serif';
    ctx.fillText(c.blurb, x + w / 2, y + 132);
    state.carButtons.push({ x, y, w, h, carIndex: i });
  });

  // Start button.
  const bx = VIEW_WIDTH / 2 - 170;
  const by = 530;
  const bw = 340;
  const bh = 64;
  ctx.fillStyle = '#4dd07a';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#0c2416';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('START RACE', VIEW_WIDTH / 2, by + 42);
  state.startButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  ctx.fillText('Click a track and a car, then START RACE — or press Enter.', VIEW_WIDTH / 2, 640);
  ctx.fillText('Brake early for the hairpin. The field will not wait for you.', VIEW_WIDTH / 2, 664);
  ctx.restore();
}

export function drawResults(ctx, race) {
  const player = race.racers[race.playerIndex];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  const pos = racePosition(race, race.playerIndex);
  ctx.fillStyle = pos === 1 ? '#ffd94d' : '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, VIEW_WIDTH / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(`${race.track.def.name} · your best lap ${formatTime(player.bestLap)}`, VIEW_WIDTH / 2, 156);

  const order = [...race.racers.keys()].sort((a, b) => {
    const ra = race.racers[a];
    const rb = race.racers[b];
    if (ra.finished !== rb.finished) return ra.finished ? -1 : 1;
    if (ra.finished && rb.finished) return ra.finishTime - rb.finishTime;
    return 0;
  });
  const x0 = VIEW_WIDTH / 2 - 320;
  ctx.textAlign = 'left';
  ctx.font = '20px sans-serif';
  order.forEach((ri, rank) => {
    const r = race.racers[ri];
    const y = 210 + rank * 42;
    ctx.fillStyle = rank % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.02)';
    ctx.fillRect(x0, y - 28, 640, 38);
    ctx.fillStyle = ri === race.playerIndex ? '#ffd94d' : '#ffffff';
    ctx.fillText(`${rank + 1}.`, x0 + 16, y);
    ctx.fillStyle = r.car.color;
    ctx.fillRect(x0 + 60, y - 16, 22, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.car.name + (ri === race.playerIndex ? '  (you)' : ''), x0 + 96, y);
    ctx.textAlign = 'right';
    ctx.fillText(r.finished ? formatTime(r.finishTime) : 'DNF', x0 + 624, y);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = '#4dd07a';
  ctx.beginPath();
  ctx.roundRect(VIEW_WIDTH / 2 - 170, 500, 340, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#0c2416';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('RACE AGAIN  (R)', VIEW_WIDTH / 2, 542);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  ctx.fillText('Press R or click the button to run it back.', VIEW_WIDTH / 2, 600);
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
  ctx.font = '18px sans-serif';
  ctx.fillText('Press P or Esc to keep racing.', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
  ctx.restore();
}

// main.js — the boot and the frame loop. It owns the screen state (menu,
// racing, paused, results), wires input to the race, and turns race events
// into smoke, sparks and skid marks. Everything else lives in its own file.

import { VIEW_WIDTH, VIEW_HEIGHT, FIXED_STEP } from './config.js';
import { Track } from './track.js';
import { startRace, stepRace, PHASE } from './race.js';
import { makeInput, bindInput, driveInput, takeActions } from './input.js';
import { makeParticles, initMarks, addSmoke, addSparks, addSkid, clearSkid, stepParticles } from './particles.js';
import { makeAudio, ensureAudio, updateAudio, beep, toggleMute } from './audio.js';
import { prepareDecor, drawWorld, drawHud, drawMenu, drawResults, drawPaused } from './render.js';
import { makeShotScene, buildField } from './shots.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const input = makeInput();
bindInput(input, canvas);
const audio = makeAudio();
const particles = makeParticles();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7');

const menu = { screen: 'menu', trackIndex: 0, carIndex: 0, trackButtons: [], carButtons: [], startButton: null };
let race = null;
let drivers = null;
let paused = false;
let lastBeepLight = -1;

function toMarks(x, y) {
  const b = race.track.bounds;
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  return [(x - b.minX) / w * 1024, (y - b.minY) / h * 1024];
}

function beginRace(trackIndex, carIndex, autopilot) {
  const { track, defs, drivers: d } = buildField(trackIndex, carIndex, seed);
  drivers = d;
  race = startRace(track, defs, makeRng(seed), 0, autopilot);
  prepareDecor(track, seed * 31 + 5);
  initMarks(particles, 1024);
  paused = false;
  lastBeepLight = -1;
  // Note: beginRace does not touch menu.screen — the menu's demo race runs
  // behind the menu, and only a real start switches the screen to 'race'.
}

// Screenshot scenes jump straight into a staged race (or the menu).
if (shotName) {
  const scene = makeShotScene(shotName, seed);
  if (scene && scene.mode === 'race') {
    race = scene.race;
    drivers = scene.drivers;
    prepareDecor(race.track, seed * 31 + 5);
    initMarks(particles, 1024);
    menu.screen = 'race';
  } else {
    menu.screen = 'menu';
  }
}

function emitCarEffects(dt) {
  if (!race) return;
  for (let i = 0; i < race.racers.length; i++) {
    const r = race.racers[i];
    const rearX = r.x - Math.cos(r.angle) * 2.4;
    const rearY = r.y - Math.sin(r.angle) * 2.4;
    if (r.driftTime > 0.12 && race.phase === PHASE.RACING) {
      addSmoke(particles, rearX, rearY, r.vx, r.vy);
      addSkid(particles, i, rearX, rearY, toMarks);
    } else {
      clearSkid(particles, i);
    }
    if (r.scraping) {
      const s = race.track.samples[r.sampleIndex];
      addSparks(particles, r.x, r.y, s.nx * (r.x > s.x ? 1 : -1), s.ny);
    }
  }
  stepParticles(particles, dt);
}

function handleActions(actions) {
  for (const a of actions) {
    if (a.type === 'mute') {
      toggleMute(audio);
      continue;
    }
    if (a.type === 'pause' && menu.screen === 'race' && race && race.phase === PHASE.RACING) {
      paused = !paused;
      continue;
    }
    if (a.type === 'restart' && menu.screen === 'race') {
      beginRace(menu.trackIndex, menu.carIndex, false);
      continue;
    }
    if (a.type === 'confirm' && menu.screen === 'menu') {
      ensureAudio(audio);
      beginRace(menu.trackIndex, menu.carIndex, false);
      menu.screen = 'race';
      continue;
    }
    if (a.type === 'confirm' && menu.screen === 'race' && race && race.phase === PHASE.FINISHED) {
      beginRace(menu.trackIndex, menu.carIndex, false);
      continue;
    }
    if (a.type === 'click' && menu.screen === 'menu') {
      ensureAudio(audio);
      for (const b of menu.trackButtons) {
        if (a.x >= b.x && a.x <= b.x + b.w && a.y >= b.y && a.y <= b.y + b.h) menu.trackIndex = b.trackIndex;
      }
      for (const b of menu.carButtons) {
        if (a.x >= b.x && a.x <= b.x + b.w && a.y >= b.y && a.y <= b.y + b.h) menu.carIndex = b.carIndex;
      }
      const s = menu.startButton;
      if (s && a.x >= s.x && a.x <= s.x + s.w && a.y >= s.y && a.y <= s.y + s.h) {
        beginRace(menu.trackIndex, menu.carIndex, false);
        menu.screen = 'race';
      }
      continue;
    }
    if (a.type === 'click' && menu.screen === 'race' && race && race.phase === PHASE.FINISHED) {
      // The results screen's "race again" button.
      const bx = VIEW_WIDTH / 2 - 170;
      const by = 500;
      if (a.x >= bx && a.x <= bx + 340 && a.y >= by && a.y <= by + 64) {
        beginRace(menu.trackIndex, menu.carIndex, false);
      }
    }
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleActions(takeActions(input));

  // The race simulates whenever one exists — including the autopilot demo
  // behind the menu — and pauses only on P/Esc during a real race.
  if (race && !paused) {
    accumulator += dt;
    while (accumulator >= FIXED_STEP) {
      accumulator -= FIXED_STEP;
      stepRace(race, driveInput(input), drivers, FIXED_STEP);
      emitCarEffects(FIXED_STEP);
      if (race.phase === PHASE.COUNTDOWN) {
        const lit = 3 - Math.floor(race.countdown);
        if (lit !== lastBeepLight && lit >= 0 && lit < 3) {
          lastBeepLight = lit;
          beep(audio, false);
        }
      }
      if (race.phase === PHASE.RACING && lastBeepLight !== 3) {
        lastBeepLight = 3;
        beep(audio, true);
      }
    }
    const player = race.racers[race.playerIndex];
    updateAudio(audio, player.speed, player.car.topSpeed, player.driftTime > 0.12, race.phase === PHASE.RACING);
  }

  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  if (menu.screen === 'menu') {
    // A quiet demo race idles behind the menu so the circuit is visible;
    // when it ends, start another one.
    if (!race) beginRace(menu.trackIndex, menu.carIndex, true);
    if (race.phase === PHASE.FINISHED) beginRace(menu.trackIndex, menu.carIndex, true);
    drawWorld(ctx, race, particles);
    drawMenu(ctx, menu);
  } else if (race) {
    drawWorld(ctx, race, particles);
    if (race.phase === PHASE.FINISHED) drawResults(ctx, race);
    else drawHud(ctx, race, audio.muted);
    if (paused) drawPaused(ctx);
  }
}

requestAnimationFrame(frame);

// Debug handle for headless playtests: no UI reads it.
window.__emberCircuit = {
  get race() { return race; },
  get menu() { return menu; },
  beginRace,
};

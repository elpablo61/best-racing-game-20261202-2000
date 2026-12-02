// Ember Coast Grand Prix — the game itself.
// One job: own the state machine (menu -> countdown -> racing ->
// finished), run the loop, and wire input, physics, AI, particles,
// audio and rendering together. Nothing else decides what happens next.

import { RACE, PLAYER_CARS, RIVALS, WORLD } from './config.js';
import { TRACK, sampleAt, nearestSample } from './track.js';
import { makeCar, placeOnGrid, stepCar, kmh } from './car.js';
import { driveAI } from './ai.js';
import {
  createRace,
  positions,
  playerPosition,
  updateLap,
  buildResults,
  formatTime,
} from './race.js';
import {
  createParticles,
  emitSmoke,
  emitSparks,
  addSkidMark,
  stepParticles,
} from './particles.js';
import {
  createAudio,
  ensureAudio,
  setEngine,
  setSkid,
  countdownBeeps,
  fanfare,
  toggleMute,
  beep,
} from './audio.js';
import {
  createInput,
  attachInput,
  drivingInput,
  consumePress,
  endFrame,
} from './input.js';
import {
  createCamera,
  drawFrame,
  updateHud,
  drawMinimap,
} from './render.js';

const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('game'),
  lap: $('hud-lap'),
  pos: $('hud-pos'),
  speed: $('hud-speed'),
  time: $('hud-time'),
  best: $('hud-best'),
  carName: $('hud-car'),
  banner: $('hud-banner'),
  wrongway: $('hud-wrongway'),
  minimap: $('minimap'),
  menu: $('menu'),
  results: $('results'),
  pause: $('pause'),
  resultsBody: $('results-body'),
  resultsTitle: $('results-title'),
  carCards: $('car-cards'),
  startBtn: $('start-btn'),
  againBtn: $('again-btn'),
  changeCarBtn: $('change-car-btn'),
  resumeBtn: $('resume-btn'),
  restartBtn: $('restart-btn'),
  quitBtn: $('quit-btn'),
  muteBtn: $('mute-btn'),
  pauseBtn: $('pause-btn'),
};

const game = {
  race: null,
  cars: [],
  player: null,
  selectedCar: 0,
  fx: createParticles(),
  audio: createAudio(),
  input: createInput(),
  cam: createCamera(),
  paused: false,
  autodrive: false,
  timescale: 1,
  scripted: null,
  lastStep: 0,
  lapFlashMs: 0,
  _prevProgress: 0,
};

window.__game = game;

function buildCars() {
  const defs = [PLAYER_CARS[game.selectedCar], ...RIVALS];
  game.cars = defs.map((def, i) => makeCar({ ...def, topSpeed: def.topSpeed ?? 520 }, i === 0));
  game.player = game.cars[0];
  // The player starts last on the grid: sixth of six. Overtaking is
  // the game; the rubber-band AI keeps the fight in reach.
  const gridOrder = [game.cars[1], game.cars[2], game.cars[3], game.cars[4], game.cars[5], game.player];
  gridOrder.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const sample = (TRACK.count - 30 - row * 16 + TRACK.count) % TRACK.count;
    placeOnGrid(car, sample, col === 0 ? -26 : 26);
    car._prevSample = sample;
    car._checkpoint = 0;
    car._lapStartMs = 0;
  });
  game.race = createRace(game.cars, 0);
  game.race.phase = 'countdown';
  game.race.countdownMs = RACE.countdownMs;
  game.race.lapStartMs = 0;
  game._prevProgress = game.player.progress;
}

function startCountdown() {
  ensureAudio(game.audio);
  buildCars();
  showOnly(null);
  game.race.phase = 'countdown';
  countdownBeeps(game.audio);
}

function showOnly(which) {
  for (const [key, el] of [['menu', els.menu], ['results', els.results], ['pause', els.pause]]) {
    if (el) el.classList.toggle('hidden', key !== which);
  }
}

function showMenu() {
  if (game.race) game.race.phase = 'menu';
  game.paused = false;
  renderCarCards();
  showOnly('menu');
}

function renderCarCards() {
  els.carCards.innerHTML = '';
  PLAYER_CARS.forEach((def, i) => {
    const card = document.createElement('button');
    card.className = 'car-card' + (i === game.selectedCar ? ' selected' : '');
    card.innerHTML =
      `<span class="swatch" style="background:${def.color}"></span>` +
      `<span class="car-name">${def.name}</span>` +
      `<span class="car-tag">${def.tag}</span>` +
      `<span class="car-stats">Top ${Math.round(def.topSpeed * 0.365)} km/h · Grip ${def.grip.toFixed(1)}</span>`;
    card.addEventListener('click', () => {
      ensureAudio(game.audio);
      game.selectedCar = i;
      beep(game.audio, 660, 0.08);
      renderCarCards();
    });
    els.carCards.appendChild(card);
  });
}

function finishRace() {
  game.race.phase = 'finished';
  game.race.results = buildResults(game.race);
  fanfare(game.audio);
  const rows = game.race.results
    .map(
      (r) =>
        `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.pos}</td>` +
        `<td><span class="dot" style="background:${r.color}"></span>${r.name}${r.isPlayer ? ' (YOU)' : ''}</td>` +
        `<td>${r.time}</td><td>${r.best}</td><td>${r.gap}</td></tr>`,
    )
    .join('');
  els.resultsBody.innerHTML = rows;
  const myRow = game.race.results.find((r) => r.isPlayer);
  els.resultsTitle.textContent = `You finished ${myRow.pos}${myRow.pos === 1 ? 'st' : myRow.pos === 2 ? 'nd' : myRow.pos === 3 ? 'rd' : 'th'} — ${formatTime(game.player.finishTime)}`;
  showOnly('results');
}

function step(dt) {
  const race = game.race;
  if (!race || race.phase === 'menu') return;

  if (race.phase === 'countdown') {
    race.countdownMs -= dt * 1000;
    if (race.countdownMs <= 0) {
      race.phase = 'racing';
      race.raceMs = 0;
      race.lapStartMs = 0;
    }
    return;
  }
  if (race.phase !== 'racing' || game.paused) return;

  race.raceMs += dt * 1000;
  const nowMs = race.raceMs;

  // The player, or the autopilot when a demo asks for it.
  const playerInput = game.autodrive
    ? driveAI(game.player, game.player, dt)
    : drivingInput(game.input);
  const input = game.scripted && nowMs < game.scripted.until ? game.scripted.input : playerInput;
  stepCar(game.player, input, dt);

  // Rivals, each aware of the car ahead of them so they don't pile in.
  const order = positions(race);
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    const idx = order.indexOf(car);
    car.aheadCar = idx > 0 ? order[idx - 1] : null;
    stepCar(car, driveAI(car, game.player, dt), dt);
  }

  // Effects: smoke and skid marks while drifting, dust off the road,
  // sparks and a shake when the wall is kissed.
  for (const car of race.cars) {
    const rearX = car.x - Math.cos(car.angle) * 15;
    const rearY = car.y - Math.sin(car.angle) * 15;
    if (car.drifting) {
      emitSmoke(game.fx, rearX, rearY, car.vx, car.vy, false);
      const nx = -Math.sin(car.angle);
      const ny = Math.cos(car.angle);
      const lx = rearX + nx * 8;
      const ly = rearY + ny * 8;
      const rx = rearX - nx * 8;
      const ry = rearY - ny * 8;
      if (car._wl) addSkidMark(game.fx, car._wl.x, car._wl.y, lx, ly);
      if (car._wr) addSkidMark(game.fx, car._wr.x, car._wr.y, rx, ry);
      car._wl = { x: lx, y: ly };
      car._wr = { x: rx, y: ry };
    } else {
      car._wl = null;
      car._wr = null;
      if (car.offTrack && car.speed > 120) {
        emitSmoke(game.fx, rearX, rearY, car.vx, car.vy, true);
      }
    }
    if (car.scraping) {
      emitSparks(game.fx, car.x, car.y, -car.vx, -car.vy);
      if (car.isPlayer) game.cam.shake = 1;
    }
  }
  if (game.player.offTrack && game.player.speed > 150) game.cam.shake = Math.max(game.cam.shake, 0.3);
  stepParticles(game.fx, dt);

  // Laps, positions and the wrong-way watch.
  let playerLapCounted = false;
  for (const car of race.cars) {
    if (updateLap(car, race, nowMs)) {
      if (car.isPlayer) {
        playerLapCounted = true;
        if (car.lap <= RACE.laps) {
          race.message = car.lap === RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`;
          race.messageMs = 2200;
        }
      }
    }
  }
  void playerLapCounted;

  const prog = game.player.progress;
  if (prog < game._prevProgress - 2 && game.player.speed > 60) {
    race.wrongWayMs += dt * 1000;
  } else {
    race.wrongWayMs = Math.max(0, race.wrongWayMs - dt * 2000);
  }
  game._prevProgress = prog;

  // Sound follows the car.
  setEngine(game.audio, Math.min(1, game.player.speed / (game.player.def.topSpeed ?? 520)), game.input.up ? 1 : 0);
  setSkid(game.audio, game.player.drifting ? 1 : game.player.offTrack && game.player.speed > 120 ? 0.5 : 0);

  if (game.player.finished) finishRace();
}

function frame(t) {
  requestAnimationFrame(frame);
  const now = t / 1000;
  let dt = game.lastStep ? now - game.lastStep : 0.016;
  game.lastStep = now;
  dt = Math.min(dt, 1 / 30) * game.timescale;

  // Global keys.
  if (consumePress(game.input, 'Enter')) {
    ensureAudio(game.audio);
    if (!game.race || game.race.phase === 'menu' || game.race.phase === 'finished') startCountdown();
  }
  if (consumePress(game.input, 'KeyP') || consumePress(game.input, 'Escape')) {
    if (game.race && (game.race.phase === 'racing' || game.race.phase === 'countdown')) {
      game.paused = !game.paused;
      showOnly(game.paused ? 'pause' : null);
    }
  }
  if (consumePress(game.input, 'KeyR')) {
    if (game.race && game.race.phase !== 'menu') startCountdown();
  }
  if (consumePress(game.input, 'KeyM')) {
    const muted = toggleMute(game.audio);
    els.muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }

  if (game.race && game.race.phase !== 'menu') {
    step(dt);
    const ctx = els.canvas.getContext('2d');
    drawFrame(ctx, game.fx, game.race, game.player, game.cam, { w: 1280, h: 800 }, dt);
    updateHud(els, game.race, game.player, dt);
    const mctx = els.minimap.getContext('2d');
    drawMinimap(mctx, game.race, 220, 150);
  }
  endFrame(game.input);
}

// --- demos & test hooks --------------------------------------------------
// ?demo=start|race|drift|finish&ts=8 — deterministic starting points so
// screenshots are real frames of the game running, not mock-ups.
// ?autodrive=1 — the player car drives itself (attract mode).

function applyDemo() {
  const q = new URLSearchParams(window.location.search);
  const demo = q.get('demo');
  const ts = parseFloat(q.get('ts') || '1');
  if (Number.isFinite(ts) && ts > 0) game.timescale = Math.min(ts, 12);
  if (q.get('autodrive') === '1') game.autodrive = true;
  if (!demo) return;
  game.selectedCar = 0;
  if (demo === 'start') {
    startCountdown();
    return;
  }
  if (demo === 'race' || demo === 'drift' || demo === 'finish') {
    game.autodrive = true;
    startCountdown();
    // Skip the lights: the race is already running when the shot lands.
    game.race.phase = 'racing';
    game.race.raceMs = 1000;
    game.race.lapStartMs = 0;
    if (demo === 'race') {
      // Lap 2, bunched on the sea-front straight, flat out.
      game.player.lap = 2;
      game.player._checkpoint = 0;
      const cars = [game.player, ...game.cars.slice(1)];
      cars.forEach((car, i) => {
        const sample = 30 + i * 9;
        placeOnGrid(car, sample, i % 2 === 0 ? -22 : 22);
        car.sample = sample;
        car._prevSample = sample;
        const s = sampleAt(sample);
        car.vx = Math.cos(s.angle) * 380;
        car.vy = Math.sin(s.angle) * 380;
      });
      game._prevProgress = game.player.progress;
    }
    if (demo === 'drift') {
      // Hairpin entry, carrying too much speed: the drift shot.
      const hairpin = nearestSample(1850, 660, 300).index;
      placeOnGrid(game.player, hairpin - 26, 10);
      game.player.sample = hairpin - 26;
      game.player._prevSample = hairpin - 26;
      const s = sampleAt(hairpin - 26);
      game.player.vx = Math.cos(s.angle) * 460;
      game.player.vy = Math.sin(s.angle) * 460;
      game.player.lap = 2;
      // A short, hard handbrake turn: long enough to light the smoke
      // and lay skid marks, short enough to keep the speed for the shot.
      // The hairpin is a left-hander (this is a counter-clockwise
      // circuit), so the drift steers left.
      game.scripted = {
        until: 1500,
        input: { throttle: 1, brake: 0, steer: -1, handbrake: true },
      };
      const rivals = game.cars.slice(1);
      rivals.forEach((car, i) => {
        const sample = hairpin - 60 - i * 14;
        placeOnGrid(car, sample, i % 2 === 0 ? -20 : 20);
        car.sample = sample;
        car._prevSample = sample;
        const rs = sampleAt(sample);
        car.vx = Math.cos(rs.angle) * 330;
        car.vy = Math.sin(rs.angle) * 330;
      });
      game._prevProgress = game.player.progress;
    }
    if (demo === 'finish') {
      game.timescale = Math.max(game.timescale, 6);
    }
  }
}

// --- boot -----------------------------------------------------------------

function boot() {
  attachInput(game.input, els.canvas);
  renderCarCards();
  els.startBtn.addEventListener('click', () => startCountdown());
  els.againBtn.addEventListener('click', () => startCountdown());
  els.changeCarBtn.addEventListener('click', () => showMenu());
  els.resumeBtn.addEventListener('click', () => {
    game.paused = false;
    showOnly(null);
  });
  els.restartBtn.addEventListener('click', () => {
    game.paused = false;
    startCountdown();
  });
  els.quitBtn.addEventListener('click', () => showMenu());
  els.muteBtn.addEventListener('click', () => {
    ensureAudio(game.audio);
    const muted = toggleMute(game.audio);
    els.muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  });
  els.pauseBtn.addEventListener('click', () => {
    if (game.race && game.race.phase === 'racing') {
      game.paused = !game.paused;
      showOnly(game.paused ? 'pause' : null);
    }
  });
  showMenu();
  applyDemo();
  game.lastStep = 0;
  requestAnimationFrame(frame);
  window.__gameReady = true;
}

boot();

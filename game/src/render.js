// Ember Coast Grand Prix — everything the eye sees.
// One job: draw the world (sea, sand, grass, asphalt, kerbs, start
// gantry), the cars (each silhouette its own), the effects, and keep
// the HUD honest. No game logic lives here; it only reads race state.

import { TRACK, sampleAt } from './track.js';
import { RACE, WORLD, PX_TO_KMH } from './config.js';
import { kmh } from './car.js';
import { drawParticles } from './particles.js';
import { formatTime, playerPosition } from './race.js';

export function createCamera() {
  return { x: 1300, y: 1000, zoom: 1, shake: 0 };
}

// --- the world ----------------------------------------------------------
// The ground, asphalt, kerbs and gantry never change, so they are drawn
// once onto an offscreen canvas in world coordinates and blitted each
// frame. Redrawing 720 track points a frame is what made slow machines
// crawl; this keeps the frame budget for cars and particles.
let staticLayer = null;

function getStaticLayer() {
  if (staticLayer) return staticLayer;
  const c = document.createElement('canvas');
  c.width = WORLD.width;
  c.height = WORLD.height;
  const g = c.getContext('2d');
  drawGround(g);
  drawTrack(g);
  staticLayer = c;
  return c;
}

function drawGround(ctx) {
  // Sunset coast: the sea sits along the south and east edges, sand
  // rims it, the infield is dusk grass.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  g.addColorStop(0, '#1d2b3a');
  g.addColorStop(0.55, '#26343f');
  g.addColorStop(1, '#2c3a2f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  // Sea: bottom-right corner of the world.
  ctx.fillStyle = '#164e6b';
  ctx.beginPath();
  ctx.moveTo(0, 1620);
  ctx.bezierCurveTo(900, 1560, 1800, 1620, 2600, 1520);
  ctx.lineTo(2600, 1700);
  ctx.lineTo(0, 1700);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(600 + i * 420, 1640 + (i % 2) * 30, 180, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sand rim along the sea.
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(0, 1610);
  ctx.bezierCurveTo(900, 1550, 1800, 1610, 2600, 1510);
  ctx.stroke();
}

function drawTrack(ctx) {
  const s = TRACK.samples;
  const n = TRACK.count;
  // Asphalt: a wide stroke of the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  s.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Centre dashed line.
  ctx.beginPath();
  s.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(240, 235, 220, 0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs: red/white ticks on both edges, only where the road bends.
  for (let i = 0; i < n; i += 2) {
    const p = s[i];
    const curve = Math.abs(p.curve);
    if (curve < 0.0012) continue;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const red = Math.floor(i / 4) % 2 === 0;
    ctx.strokeStyle = red ? '#d33' : '#f5f0e6';
    ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + nx * TRACK.halfWidth * side, p.y + ny * TRACK.halfWidth * side);
      const q = s[(i + 2) % n];
      ctx.lineTo(q.x + nx * TRACK.halfWidth * side, q.y + ny * TRACK.halfWidth * side);
      ctx.stroke();
    }
  }
  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  const s = TRACK.samples[0];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  // Checkered finish line across the asphalt.
  const cells = 8;
  for (let i = 0; i < cells; i++) {
    const f = -1 + (2 * i) / cells;
    const f2 = -1 + (2 * (i + 1)) / cells;
    ctx.fillStyle = i % 2 === 0 ? '#111' : '#f5f0e6';
    ctx.beginPath();
    ctx.moveTo(s.x + nx * TRACK.halfWidth * f, s.y + ny * TRACK.halfWidth * f);
    ctx.lineTo(s.x + nx * TRACK.halfWidth * f2, s.y + ny * TRACK.halfWidth * f2);
    ctx.lineTo(
      s.x + nx * TRACK.halfWidth * f2 + Math.cos(s.angle) * 14,
      s.y + ny * TRACK.halfWidth * f2 + Math.sin(s.angle) * 14,
    );
    ctx.lineTo(
      s.x + nx * TRACK.halfWidth * f + Math.cos(s.angle) * 14,
      s.y + ny * TRACK.halfWidth * f + Math.sin(s.angle) * 14,
    );
    ctx.closePath();
    ctx.fill();
  }
  // Gantry posts + banner: the finish line means something because you
  // can see it from down the straight.
  ctx.fillStyle = '#222';
  for (const side of [-1, 1]) {
    ctx.fillRect(s.x + nx * (TRACK.halfWidth + 14) * side - 5, s.y + ny * (TRACK.halfWidth + 14) * side - 5, 10, 10);
  }
  ctx.save();
  ctx.translate(s.x, s.y - TRACK.halfWidth - 26);
  ctx.rotate(s.angle);
  ctx.fillStyle = '#f5a623';
  ctx.fillRect(-86, -13, 172, 26);
  ctx.fillStyle = '#16130c';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBER COAST', 0, 1);
  ctx.restore();
}

// --- the cars -----------------------------------------------------------

// Each shape is its own silhouette, so rivals read apart at a glance:
// coupe (long bonnet), hatch (short tail), wedge (arrow nose),
// longtail (stretched rear).
function drawCarShape(ctx, car) {
  const L = 34;
  const W = 17;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L * 0.55, W * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = car.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (car.shape === 'wedge') {
    ctx.moveTo(L * 0.62, 0);
    ctx.lineTo(L * 0.1, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.42);
    ctx.lineTo(-L * 0.55, W * 0.42);
    ctx.lineTo(L * 0.1, W * 0.5);
  } else if (car.shape === 'hatch') {
    ctx.moveTo(L * 0.5, -W * 0.32);
    ctx.lineTo(L * 0.42, W * 0.32);
    ctx.lineTo(-L * 0.42, W * 0.5);
    ctx.lineTo(-L * 0.52, 0);
    ctx.lineTo(-L * 0.42, -W * 0.5);
    ctx.lineTo(L * 0.28, -W * 0.5);
  } else if (car.shape === 'longtail') {
    ctx.moveTo(L * 0.55, 0);
    ctx.lineTo(L * 0.3, -W * 0.42);
    ctx.lineTo(-L * 0.62, -W * 0.4);
    ctx.lineTo(-L * 0.68, W * 0.4);
    ctx.lineTo(L * 0.3, W * 0.42);
  } else {
    ctx.moveTo(L * 0.58, 0);
    ctx.lineTo(L * 0.32, -W * 0.46);
    ctx.lineTo(-L * 0.38, -W * 0.5);
    ctx.lineTo(-L * 0.55, -W * 0.3);
    ctx.lineTo(-L * 0.55, W * 0.3);
    ctx.lineTo(-L * 0.38, W * 0.5);
    ctx.lineTo(L * 0.32, W * 0.46);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit + windshield.
  ctx.fillStyle = 'rgba(16, 20, 26, 0.9)';
  ctx.beginPath();
  ctx.ellipse(L * 0.02, 0, L * 0.2, W * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(L * 0.3, 0, 5, W * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rear wing for the quick ones.
  if (car.shape === 'wedge' || car.shape === 'longtail') {
    ctx.fillStyle = car.dark;
    ctx.fillRect(-L * 0.62, -W * 0.62, 5, W * 1.24);
  }
  // Player marker: a white ring + number so your car is never lost in
  // the pack.
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.68, W * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Name tag above rivals.
  if (!car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 30);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(car.name, 1, 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(car.name, 0, 0);
    ctx.restore();
  }
}

function drawSpeedLines(ctx, car, view) {
  if (car.speed < 380) return;
  const a = Math.min(0.5, (car.speed - 380) / 500);
  ctx.strokeStyle = `rgba(255,255,255,${a})`;
  ctx.lineWidth = 2;
  const dir = Math.atan2(car.vy, car.vx);
  for (let i = 0; i < 10; i++) {
    const ang = dir + Math.PI + (Math.random() - 0.5) * 1.1;
    const r = 320 + Math.random() * 260;
    const x = car.x + Math.cos(ang) * r;
    const y = car.y + Math.sin(ang) * r;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(dir) * 60, y + Math.sin(dir) * 60);
    ctx.stroke();
  }
  void view;
}

// --- HUD ----------------------------------------------------------------

export function updateHud(els, race, player, dt) {
  const pos = playerPosition(race);
  els.lap.textContent = `LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`;
  els.pos.textContent = `${pos}${ordinal(pos)}/${race.cars.length}`;
  els.speed.textContent = `${kmh(player)}`;
  els.time.textContent = formatTime(race.raceMs);
  els.best.textContent = player.bestLapMs === null ? 'BEST --:--.---' : `BEST ${formatTime(player.bestLapMs)}`;
  els.carName.textContent = player.name;
  if (race.message && race.messageMs > 0) {
    race.messageMs -= dt * 1000;
    els.banner.textContent = race.message;
    els.banner.style.opacity = '1';
  } else {
    els.banner.style.opacity = '0';
  }
  // Wrong way, only when actually losing ground for a while.
  els.wrongway.style.opacity = race.wrongWayMs > 900 ? '1' : '0';
}

function ordinal(n) {
  return n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
}

export function drawMinimap(ctx, race, w, h) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const pad = 8;
  const sx = (w - pad * 2) / WORLD.width;
  const sy = (h - pad * 2) / WORLD.height;
  const k = Math.min(sx, sy);
  const ox = pad + ((w - pad * 2) - WORLD.width * k) / 2;
  const oy = pad + ((h - pad * 2) - WORLD.height * k) / 2;
  ctx.beginPath();
  TRACK.samples.forEach((p, i) => {
    const x = ox + p.x * k;
    const y = oy + p.y * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#fff' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * k, oy + car.y * k, car.isPlayer ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Countdown lights: three reds, then green. The start feels like a
// start because the lights and the beeps land together.
export function drawCountdown(ctx, race, view) {
  if (race.phase !== 'countdown') return;
  const lit = 3 - Math.floor(race.countdownMs / 1000);
  const cx = view.w / 2;
  const cy = view.h * 0.3;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 14, 0.78)';
  ctx.beginPath();
  ctx.roundRect(cx - 110, cy - 42, 220, 84, 14);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const x = cx - 64 + i * 64;
    const on = i < lit;
    ctx.beginPath();
    ctx.arc(x, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff2d2d' : '#3a1515';
    ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255, 45, 45, 0.35)';
      ctx.beginPath();
      ctx.arc(x, cy, 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawGoFlash(ctx, race, view) {
  if (race.phase !== 'racing' || race.raceMs > 900) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - race.raceMs / 900);
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7CFC00';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillText('GO!', view.w / 2, view.h * 0.3);
  ctx.restore();
}

// --- the frame ----------------------------------------------------------

export function drawFrame(ctx, fx, race, player, cam, view, dt) {
  // Camera: follow the player with a look-ahead in the direction of
  // travel, eased so it never snaps.
  const look = 0.32;
  const tx = player.x + player.vx * look;
  const ty = player.y + player.vy * look;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5);
  cam.y += (ty - cam.y) * Math.min(1, dt * 5);
  const shake = cam.shake > 0 ? cam.shake : 0;
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  const shx = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
  const shy = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;

  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);
  // Zoom out a touch on the straights so the road ahead reads.
  const zoom = 0.92;
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x + shx, -cam.y + shy);

  // Blit only the visible slice of the static layer: scaling the whole
  // 2600x1700 layer every frame is what made software renderers crawl.
  const vw = view.w / zoom + 4;
  const vh = view.h / zoom + 4;
  const sx = cam.x - vw / 2;
  const sy = cam.y - vh / 2;
  ctx.fillStyle = '#26343f';
  ctx.fillRect(sx, sy, vw, vh);
  ctx.drawImage(getStaticLayer(), sx, sy, vw, vh, sx, sy, vw, vh);
  drawParticles(ctx, fx);
  // Cars behind the player first, so the player draws on top in a pack.
  const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of order) drawCarShape(ctx, car);
  drawSpeedLines(ctx, player, view);
  ctx.restore();

  drawCountdown(ctx, race, view);
  drawGoFlash(ctx, race, view);
}

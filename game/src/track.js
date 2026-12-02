// Ember Coast Grand Prix — the track.
// One job: turn a handful of hand-placed control points into the sampled
// racing line the physics, AI, lap logic and renderer all share, and
// answer "where am I on the track?" for any car.

import { TRACK_HALF_WIDTH } from './config.js';

// Control points of the coast loop, clockwise, y grows downwards.
// The shape is the memory hook: a long sea-front straight, a fast
// right-hander, a tight hairpin, an S-curve section, then a sweeper
// home. Start/finish sits on the straight at the bottom.
const CONTROL_POINTS = [
  [420, 1380],
  [900, 1380],
  [1500, 1380],
  [2050, 1380],
  [2320, 1300],
  [2400, 1050],
  [2320, 820],
  [2080, 700],
  [1850, 660],
  [1620, 760],
  [1480, 980],
  [1250, 1080],
  [1080, 880],
  [900, 640],
  [620, 600],
  [420, 800],
  [330, 1080],
];

const SAMPLES_PER_SEGMENT = 42;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed Catmull-Rom spline into evenly spaced points with a
// heading and a curvature at each one. Curvature is what the AI brakes
// for and what the racing line is drawn from.
function buildSamples() {
  const n = CONTROL_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Resample to even arc length so "progress" means distance, not
  // control-point density.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const count = 720;
  const step = total / count;
  const samples = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const target = k * step;
    while (j < cum.length - 2 && cum[j + 1] < target) j++;
    const a = raw[j % raw.length];
    const b = raw[(j + 1) % raw.length];
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / segLen;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: 0, curve: 0 });
  }
  for (let k = 0; k < count; k++) {
    const prev = samples[(k - 1 + count) % count];
    const next = samples[(k + 1) % count];
    const cur = samples[k];
    cur.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    // Signed curvature: how sharply the road bends here.
    let d = next.angle - prev.angle;
    // Use the raw heading change instead: recompute from neighbours.
    const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x);
    const a2 = Math.atan2(next.y - cur.y, next.x - cur.x);
    d = a2 - a1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    cur.curve = d;
  }
  return { samples, length: total };
}

const built = buildSamples();

export const TRACK = {
  samples: built.samples,
  count: built.samples.length,
  length: built.length,
  halfWidth: TRACK_HALF_WIDTH,
  // Start/finish: sample 0, on the sea-front straight, heading east.
  startSample: 0,
};

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// Nearest centreline sample to a point. Searches the whole loop but
// starts from a hint (the car's last sample) and scans outwards, so a
// car never snaps to the far side of the loop.
export function nearestSample(x, y, hint = 0) {
  const s = TRACK.samples;
  const n = TRACK.count;
  let best = hint;
  let bestD = dist2(x, y, s[hint].x, s[hint].y);
  // Scan a window around the hint first; the track never folds back on
  // itself within this window, so this is exact in practice.
  const window = 120;
  for (let k = 1; k <= window; k++) {
    for (const idx of [(hint + k) % n, (hint - k + n) % n]) {
      const d = dist2(x, y, s[idx].x, s[idx].y);
      if (d < bestD) {
        bestD = d;
        best = idx;
      }
    }
  }
  // If the hint was stale (teleport, race start), fall back to a full scan.
  if (bestD > TRACK.halfWidth * TRACK.halfWidth * 9) {
    for (let i = 0; i < n; i++) {
      const d = dist2(x, y, s[i].x, s[i].y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed sideways distance from the centreline: negative is left of the
// direction of travel, positive is right.
export function lateralOffset(x, y, sampleIndex) {
  const s = TRACK.samples[sampleIndex];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return dx * nx + dy * ny;
}

export function isOnTrack(x, y, sampleIndex) {
  return nearestSample(x, y, sampleIndex).dist <= TRACK.halfWidth;
}

// The sharpest bend in the next `ahead` samples, as a target speed.
// Cornering speed comes from the bend's radius: v = sqrt(a * R), so a
// hairpin (small R) means a proper slow-down and a sweeper means flat.
// The old linear version barely braked for the hairpin and the AI ran
// wide off the road there.
export function cornerSpeedAhead(sampleIndex, ahead, topSpeed) {
  let worst = 0;
  for (let k = -8; k < ahead; k++) {
    const idx = (((sampleIndex + k) % TRACK.count) + TRACK.count) % TRACK.count;
    const c = Math.abs(TRACK.samples[idx].curve);
    if (c > worst) worst = c;
  }
  const spacing = TRACK.length / TRACK.count;
  const radius = spacing / Math.max(worst, 1e-6);
  // 420 px/s^2 is the lateral grip the steering cap can actually use:
  // at speed v the car turns at most ~405/v rad/s, so v = sqrt(420*R)
  // is the fastest the car can hold the bend. Any faster and the car
  // understeers wide off the exit, however well it braked.
  const target = Math.sqrt(420 * radius);
  return Math.min(topSpeed, Math.max(topSpeed * 0.32, target));
}

export function sampleAt(index) {
  return TRACK.samples[((index % TRACK.count) + TRACK.count) % TRACK.count];
}

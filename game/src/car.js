// Ember Coast Grand Prix — the cars and their physics.
// One job: know what a car is, and move it one step the way a driver
// told it to. Everything about feel lives here: throttle, braking,
// steering that bites less the faster you go, drift, grass and the
// scrape when you kiss the edge.

import { PHYSICS, PX_TO_KMH } from './config.js';
import { TRACK, nearestSample, lateralOffset } from './track.js';

export function makeCar(def, isPlayer) {
  return {
    def,
    isPlayer,
    name: def.name,
    color: def.color,
    dark: def.dark,
    shape: def.shape,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    sample: 0,
    offTrack: false,
    drifting: false,
    scraping: false,
    steer: 0,
    finished: false,
    finishTime: null,
    // Race bookkeeping, filled by race.js.
    lap: 1,
    progress: 0,
    lastLapMs: null,
    bestLapMs: null,
  };
}

export function placeOnGrid(car, sampleIndex, lateral, heading) {
  const s = TRACK.samples[sampleIndex];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  car.x = s.x + nx * lateral;
  car.y = s.y + ny * lateral;
  car.angle = heading ?? s.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sample = sampleIndex;
}

// Input for one step: throttle 0..1, brake 0..1, steer -1..1,
// handbrake true/false. The AI and the keyboard both speak this.
export function stepCar(car, input, dt) {
  const def = car.def;
  const topSpeed = def.topSpeed ?? PHYSICS.maxSpeed;
  const accel = def.accel ?? PHYSICS.engineAccel;
  const gripBase = def.grip ?? PHYSICS.grip;

  // Forward speed along the car's nose.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  // Sideways slide: what the tyres have to scrub off.
  const rx = -fy;
  const ry = fx;
  let side = car.vx * rx + car.vy * ry;

  const speedAbs = Math.abs(forward);
  // Steering bites hardest at town speeds and goes light at full chat,
  // so the car never spins on a straight: the wheel's authority falls
  // as speed rises, and the yaw rate follows it.
  const steerAuthority = 1 / (1 + speedAbs / 260);
  const steerTarget = (input.steer ?? 0) * steerAuthority;
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 10);
  const speedFactor = Math.max(0.22, Math.min(1, 150 / Math.max(speedAbs, 60)));
  const turnRate =
    car.steer * PHYSICS.steerRate * speedFactor * Math.min(1, speedAbs / 60 + 0.1);
  car.angle += turnRate * dt * (forward >= 0 ? 1 : -1);

  // Recompute axes after the turn.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  forward = car.vx * nfx + car.vy * nfy;
  side = car.vx * nrx + car.vy * nry;

  if (input.throttle > 0 && forward < topSpeed) {
    forward += accel * input.throttle * dt * (1 - Math.max(0, forward) / (topSpeed * 1.12));
  }
  if (input.brake > 0) {
    if (forward > 20) {
      forward -= PHYSICS.brakeAccel * input.brake * dt;
    } else {
      // Standing still + brake = reverse.
      forward -= PHYSICS.reverseAccel * input.brake * dt;
      if (forward < -PHYSICS.maxReverse) forward = -PHYSICS.maxReverse;
    }
  }
  if (!input.throttle && !input.brake) {
    forward -= forward * 0.35 * dt;
    if (Math.abs(forward) < 4) forward = 0;
  }

  // Where am I, and am I on the black stuff?
  const near = nearestSample(car.x, car.y, car.sample);
  car.sample = near.index;
  const offTrack = near.dist > TRACK.halfWidth;
  car.offTrack = offTrack;

  const drifting =
    (input.handbrake || Math.abs(car.steer) > 0.82) &&
    speedAbs > 210 &&
    Math.abs(side) > 30;
  car.drifting = drifting;
  const grip = offTrack
    ? PHYSICS.offTrackGrip
    : drifting
      ? PHYSICS.driftGrip
      : gripBase;
  const slideDecay = Math.exp(-grip * dt);
  side *= slideDecay;
  if (offTrack) {
    forward -= forward * PHYSICS.offTrackDrag * dt;
  }

  car.vx = nfx * forward + nrx * side;
  car.vy = nfy * forward + nry * side;
  car.speed = Math.hypot(car.vx, car.vy);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The edge: past the kerb + a car length of run-off, the wall pushes
  // back, steals speed and throws sparks. No invisible wall on the
  // asphalt itself — the kerb is the warning.
  const after = nearestSample(car.x, car.y, car.sample);
  car.sample = after.index;
  const edgeLimit = TRACK.halfWidth + 26;
  car.scraping = false;
  if (after.dist > edgeLimit) {
    const s = TRACK.samples[after.index];
    const lat = lateralOffset(car.x, car.y, after.index);
    const sideSign = lat >= 0 ? 1 : -1;
    const nx = -Math.sin(s.angle) * sideSign;
    const ny = Math.cos(s.angle) * sideSign;
    car.x = s.x + nx * edgeLimit;
    car.y = s.y + ny * edgeLimit;
    // Kill the velocity component that points out of the track. The
    // part along the wall survives, so the car slides along it instead
    // of grinding to a halt against it.
    const into = car.vx * nx + car.vy * ny;
    if (into > 0) {
      car.vx -= nx * into * (1 + PHYSICS.edgeBounce);
      car.vy -= ny * into * (1 + PHYSICS.edgeBounce);
      car.scraping = true;
    }
  }
  car.speed = Math.hypot(car.vx, car.vy);
  return car;
}

export function kmh(car) {
  return Math.round(car.speed * PX_TO_KMH);
}

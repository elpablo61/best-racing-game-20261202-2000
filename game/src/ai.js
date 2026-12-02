// Ember Coast Grand Prix — the rival drivers.
// One job: drive a car around the track like a person who wants to win:
// look ahead, brake for the corner, hold a line, and stay in the fight
// instead of disappearing up the road or falling a lap behind.

import { TRACK, sampleAt, cornerSpeedAhead, lateralOffset } from './track.js';

// How far ahead (in samples) each driver looks, and how much of the
// track width they use, depends on their skill: the quick ones brake
// later and hold tighter lines.
export function driveAI(car, player, dt) {
  const skill = car.def.skill ?? 0.95;
  const topSpeed = car.def.topSpeed ?? 520;
  const lookAhead = 26 + Math.floor(skill * 14);

  // Rubber-banding: the field stays close for a whole race. A rival far
  // ahead lifts a touch; one far behind finds a little extra. Capped so
  // it never looks rigged — at most a few percent either way.
  let pace = skill;
  if (player && !car.isPlayer) {
    const gap = player.progress - car.progress;
    if (gap > 260) pace = Math.min(1.0, skill + 0.05);
    else if (gap < -260) pace = Math.max(0.88, skill - 0.04);
  }

  // Brake for the corner ahead: look further than the steering aim so
  // the car is already slowing when the bend arrives.
  const targetSpeed = cornerSpeedAhead(car.sample, 70, topSpeed) * pace;

  // Aim at a point ahead on the centreline, shifted to this driver's
  // preferred line (their `offset`), so rivals don't all queue in one
  // file down the straight.
  const aim = sampleAt(car.sample + lookAhead);
  const offset = car.def.offset ?? 0;
  const nx = -Math.sin(aim.angle);
  const ny = Math.cos(aim.angle);
  const tx = aim.x + nx * offset;
  const ty = aim.y + ny * offset;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // Steer toward the target, harder the further off line we are.
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake when the corner ahead wants less speed than we carry, or
  // when the car ahead is too close to pass safely.
  const speed = car.speed;
  let throttle = 1;
  let brake = 0;
  if (speed > targetSpeed) {
    throttle = 0;
    brake = Math.min(1, (speed - targetSpeed) / 120 + 0.35);
  }

  // Don't ram the car in front: lift when closing fast on a slower car
  // just ahead on the same piece of road.
  const ahead = car.aheadCar;
  if (ahead) {
    const gapAhead = ahead.progress - car.progress;
    if (gapAhead > 0 && gapAhead < 55) {
      const latGap = Math.abs(lateralOffset(car.x, car.y, car.sample) - lateralOffset(ahead.x, ahead.y, ahead.sample));
      if (latGap < 34) {
        throttle = Math.min(throttle, 0.45);
        if (speed > ahead.speed + 40) brake = Math.max(brake, 0.5);
      }
    }
  }

  return { throttle, brake, steer, handbrake: false };
}

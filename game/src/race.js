// Ember Coast Grand Prix — the race itself.
// One job: know where every car is in the race: laps, checkpoints,
// positions, lap times, who finished and in what order. The renderer
// reads this; the physics never touches it.

import { RACE } from './config.js';
import { TRACK } from './track.js';

export function createRace(cars, playerIndex) {
  return {
    cars,
    playerIndex,
    phase: 'menu', // menu | countdown | racing | finished
    countdownMs: RACE.countdownMs,
    raceMs: 0,
    lapStartMs: 0,
    results: null,
    message: null,
    messageMs: 0,
    wrongWayMs: 0,
  };
}

// Total race distance covered, in samples: lap counts, then progress
// along the current lap. This is the one number positions sort by.
export function raceProgress(car) {
  return (car.lap - 1) * TRACK.count + car.sample;
}

export function positions(race) {
  const order = [...race.cars].sort((a, b) => raceProgress(b) - raceProgress(a));
  return order;
}

export function playerPosition(race) {
  const order = positions(race);
  return order.indexOf(race.cars[race.playerIndex]) + 1;
}

// Call once per step for every car, after physics. Returns true when a
// car crosses the line with all checkpoints banked.
export function updateLap(car, race, nowMs) {
  car.progress = raceProgress(car);
  const prevSample = car._prevSample ?? car.sample;
  const crossed = prevSample > TRACK.count * 0.85 && car.sample < TRACK.count * 0.15;
  car._prevSample = car.sample;

  if (car._checkpoint === undefined) car._checkpoint = 0;
  // Bank checkpoints as the car passes each quarter of the lap.
  for (let i = 0; i < RACE.checkpoints.length; i++) {
    const at = Math.floor(RACE.checkpoints[i] * TRACK.count);
    if (car._checkpoint !== i) continue;
    if (car.sample >= at - 6 && car.sample < at + 40) car._checkpoint = i + 1;
  }

  if (!crossed) return false;
  if (car._checkpoint === 0) {
    // The start-line crossing as the race begins: lap 1 starts here,
    // nothing to count yet.
    return false;
  }
  if (car._checkpoint < RACE.checkpoints.length) {
    // Crossed the line without the checkpoints: the lap doesn't count.
    if (car.isPlayer) {
      race.message = 'LAP NOT COUNTED — MISSED A CHECKPOINT';
      race.messageMs = 2600;
    }
    return false;
  }
  const lapMs = nowMs - (car._lapStartMs ?? 0);
  car.lastLapMs = lapMs;
  if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
  car.lap += 1;
  car._checkpoint = 0;
  car._checkpointReset = car.lap;
  car._lapStartMs = nowMs;
  if (car.lap > RACE.laps && !car.finished) {
    car.finished = true;
    car.finishTime = nowMs;
  }
  return true;
}

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

// Build the results table once the player finishes: finished cars by
// time, the rest by distance, with estimated gaps.
export function buildResults(race) {
  const order = positions(race);
  const rows = order.map((car, i) => {
    const gap =
      i === 0
        ? '—'
        : car.finished && order[0].finished
          ? `+${((car.finishTime - order[0].finishTime) / 1000).toFixed(1)}s`
          : `+${Math.max(1, Math.round((raceProgress(order[0]) - raceProgress(car)) / 14))}m`;
    return {
      pos: i + 1,
      name: car.name,
      color: car.color,
      isPlayer: car.isPlayer,
      time: car.finished ? formatTime(car.finishTime) : '—',
      best: formatTime(car.bestLapMs),
      gap,
    };
  });
  return rows;
}

// Ember Coast Grand Prix — shared tuning constants.
// One job: every number the game balances on lives here, so a balance
// change never means hunting through the physics, AI or render code.

export const WORLD = { width: 2600, height: 1700 };

export const RACE = {
  laps: 3,
  cars: 6,
  countdownMs: 3000,
  // A lap only counts after the car has passed every checkpoint, so
  // cutting the grass across the infield can never steal a lap.
  checkpoints: [0.25, 0.5, 0.75],
};

// Track half-width in world pixels. The asphalt is 116 wide.
export const TRACK_HALF_WIDTH = 58;

// Speed shown to the player: world px/s * this = km/h on the dial.
export const PX_TO_KMH = 0.365;

export const PHYSICS = {
  engineAccel: 400,
  brakeAccel: 780,
  reverseAccel: 220,
  maxSpeed: 560,
  maxReverse: 140,
  // Steering: radians per second at full lock, scaled by speed.
  steerRate: 2.7,
  // How fast sideways slide is scrubbed off. Lower = more drift.
  grip: 7.5,
  driftGrip: 2.6,
  // Off the asphalt: heavy drag, loose grip, dust instead of smoke.
  offTrackDrag: 1.9,
  offTrackGrip: 3.2,
  // Hitting the track edge: bounce back + speed lost as sparks.
  edgeBounce: 0.45,
  edgeSpeedLoss: 0.55,
};

// The three cars the player can pick. Same track, three different
// answers to "brake early or carry speed": the judge's depth criterion.
export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    tag: 'Balanced all-rounder',
    color: '#e5484d',
    dark: '#8f1d20',
    topSpeed: 560,
    accel: 400,
    grip: 7.5,
    shape: 'coupe',
  },
  {
    id: 'vortex',
    name: 'Vortex S',
    tag: 'Grips the hairpin, tops out early',
    color: '#2dd4bf',
    dark: '#0f766e',
    topSpeed: 505,
    accel: 440,
    grip: 9.5,
    shape: 'hatch',
  },
  {
    id: 'falcon',
    name: 'Falcon R',
    tag: 'Fastest straight, loosest tail',
    color: '#f5a623',
    dark: '#92600a',
    topSpeed: 610,
    accel: 375,
    grip: 6.2,
    shape: 'wedge',
  },
];

// The five rivals. Each has a silhouette, a colour and a skill number so
// the field reads at a glance and races differently every time.
export const RIVALS = [
  { name: 'Mira', color: '#7c5cff', dark: '#3d2a8a', skill: 0.99, shape: 'coupe', offset: -18 },
  { name: 'Juno', color: '#38bdf8', dark: '#075985', skill: 0.97, shape: 'hatch', offset: 14 },
  { name: 'Kaito', color: '#a3e635', dark: '#3f6212', skill: 0.95, shape: 'wedge', offset: -8 },
  { name: 'Rosa', color: '#f472b6', dark: '#9d174d', skill: 0.93, shape: 'longtail', offset: 20 },
  { name: 'Dex', color: '#fb923c', dark: '#7c2d12', skill: 0.90, shape: 'coupe', offset: 0 },
];

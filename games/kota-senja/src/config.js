// Kota Senja: Neon Underworld — every tuning number in one place.
// The world is a tile grid rendered in world pixels; the camera shows a window of it.

export const TILE = 64;

/** City size in tiles: 6-tile blocks separated by 2-tile roads (pitch 8), bay along the south edge. */
export const CITY = { cols: 56, rows: 40, pitch: 8, block: 6, road: 2 };
export const WORLD = { width: CITY.cols * TILE, height: CITY.rows * TILE };

/** The simulation's fixed step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full day-night cycle, in seconds of play. */
export const DAY_LENGTH = 240;
/** Where the clock starts (0 = midnight, 0.3 = morning). */
export const DAY_START = 0.32;

export const PLAYER = {
  radius: 13,
  walkSpeed: 118,
  runSpeed: 178,
  sprintSpeed: 252,
  maxHealth: 100,
  meleeRange: 46,
  meleeCooldown: 0.38,
  regenDelay: 5,
  regenRate: 7,
};

export const CAR = {
  radius: 17,
  length: 46,
  width: 24,
  accel: 300,
  brake: 420,
  reverseAccel: 200,
  maxSpeed: 330,
  maxReverse: 120,
  grip: 2.4, // steering responsiveness
  roadDrag: 1.15,
  offroadDrag: 2.1,
  enterRange: 52,
};

export const TRAFFIC = { target: 9, speedMin: 130, speedMax: 195, spawnGap: 3.2 };

export const PEDS = { target: 16, speedMin: 42, speedMax: 78, fleeSpeed: 165 };

export const POLICE = {
  maxSpeed: 372,
  accel: 330,
  sightRange: 300,
  bustRange: 64,
  bustTime: 2.6,
  spawnDistance: 620,
};

export const WANTED = {
  stealCar: 1,
  hitPed: 1.2,
  downPed: 1.6,
  meleePed: 1,
  shoot: 0.45,
  shotHit: 1.2,
  ramPolice: 1,
  decayPerSecond: 0.028,
  decayDelay: 7,
  witnessRange: 250,
};

// Police difficulty levels, chosen on the title screen (keys 1/2/3 or the Lv button).
// 'susah' is the original tuning; 'normal' and 'mudah' soften the chase for casual players.
export const DIFFICULTY = {
  mudah: { label: 'MUDAH', wantedGain: 0.55, policeCap: 2, policeSpeedMul: 0.8, bustTimeMul: 2.0, decayMul: 2.4 },
  normal: { label: 'NORMAL', wantedGain: 0.8, policeCap: 3, policeSpeedMul: 0.9, bustTimeMul: 1.45, decayMul: 1.6 },
  susah: { label: 'SUSAH', wantedGain: 1, policeCap: 5, policeSpeedMul: 1, bustTimeMul: 1, decayMul: 1 },
};

export const SAVE_KEY = 'kota-senja.save.v1';

export const PALETTE = {
  grass: '#3e6b35',
  parkPath: '#8a7a5c',
  sidewalk: '#9aa0a3',
  blockGround: '#7d838a',
  road: '#33373d',
  roadEdge: '#c8cdd2',
  lane: '#d8b93a',
  water: '#14486b',
  waterDeep: '#0d3552',
  sand: '#c2b280',
  pier: '#6e5136',
  player: '#ffd23e',
  playerTrim: '#20303c',
  police: '#2b4bd8',
  policeTrim: '#eef1f5',
  marker: '#ffd23e',
  cash: '#69d66f',
  health: '#ff5d73',
  ammo: '#f2c94c',
  text: '#eef1f5',
  muted: '#9fb2c1',
  panel: 'rgba(10, 16, 24, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

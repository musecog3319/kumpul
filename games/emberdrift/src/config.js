// Emberdrift — tuning constants. Everything the game balances on lives here so the
// world, the renderer and the screenshot staging all read the same numbers.

export const FIELD = { width: 1280, height: 800 };

/** Fixed simulation step, in seconds. The main loop accumulates real time into these. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 17,
  speed: 272,
  hearts: 3,
  dashSpeed: 660,
  dashSeconds: 0.16,
  dashCooldownSeconds: 1.5,
  hurtInvulnerableSeconds: 1.4,
};

export const ORB = {
  radius: 13,
  maxOnField: 5,
  spawnSeconds: 1.05,
  score: 10,
};

export const SUNBLOOM = { radius: 24, score: 250 };

export const WISP = {
  radius: 19,
  spawnSeconds: 2.4,
  touchScorePenalty: 0,
  burnScore: 25,
};

/** Combo: collecting again inside this window grows the multiplier (cap x8). */
export const COMBO = { windowSeconds: 2.6, maxMultiplier: 8 };

/**
 * The five waves of one run. bloom is how many nectar orbs the keeper must gather
 * before the grove moves on; wisps is how many frost wisps hunt at once; wispSpeed
 * is their chase speed in field units per second. Wave five ends with the Sunbloom.
 */
export const WAVES = [
  { bloom: 6, wisps: 2, wispSpeed: 94 },
  { bloom: 8, wisps: 3, wispSpeed: 106 },
  { bloom: 10, wisps: 4, wispSpeed: 118 },
  { bloom: 12, wisps: 5, wispSpeed: 131 },
  { bloom: 14, wisps: 6, wispSpeed: 144 },
];

export const PALETTE = {
  skyTop: '#0b2036',
  skyBottom: '#123a4d',
  ground: '#0e2f33',
  groundGlow: '#175047',
  ember: '#ffb347',
  emberCore: '#fff3c4',
  emberWing: '#ff7b54',
  nectar: '#5ff2d0',
  nectarCore: '#eafffa',
  sunbloom: '#ffd94d',
  wisp: '#9d7bff',
  wispDark: '#5b3ea8',
  heart: '#ff5d73',
  text: '#f4fbff',
  textDim: '#a8c8ce',
};

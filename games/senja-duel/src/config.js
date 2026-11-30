// Senja Duel — shared numbers: the arena, the round clock and both
// fighters' move tables. Every other module reads its tuning from here
// so a balance change is a one-file edit.

export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 540;
export const FLOOR_Y = 452;
export const STAGE_LEFT = 46;
export const STAGE_RIGHT = 914;
export const GRAVITY = 0.72;
export const ROUND_SECONDS = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_ROUNDS = 3;

// A move is told in frames at 60 steps a second: how long it winds up
// (startup), how long its strike can land (active) and how long the
// fighter is stuck afterwards (recovery). Reach is measured in pixels
// from the fighter's centre line to the tip of the strike.
export const FIGHTER_DEFS = [
  {
    id: 'laras',
    name: 'LARAS',
    title: 'Penjaga Tombak Senja',
    colour: '#19b3a6',
    dark: '#0b6e66',
    skin: '#e8b08a',
    hair: '#20222e',
    health: 100,
    walkSpeed: 3.5,
    jumpVelocity: -13.8,
    bodyWidth: 42,
    bodyHeight: 122,
    weapon: 'spear',
    moves: {
      light: { name: 'Tusuk Kilat', startup: 7, active: 5, recovery: 10, reach: 132, damage: 6, hitstop: 3, knockback: 95 },
      heavy: { name: 'Sapu Senja', startup: 14, active: 6, recovery: 21, reach: 162, damage: 12, hitstop: 6, knockback: 200 },
    },
    keysLabel: 'A/D gerak · W lompat · S tahan · F ringan · G berat',
  },
  {
    id: 'bara',
    name: 'BARA',
    title: 'Palu Bara dari Timur',
    colour: '#e2492f',
    dark: '#8f2317',
    skin: '#c97e56',
    hair: '#17130f',
    health: 112,
    walkSpeed: 2.7,
    jumpVelocity: -12.6,
    bodyWidth: 58,
    bodyHeight: 110,
    weapon: 'hammer',
    moves: {
      light: { name: 'Jotos Bara', startup: 6, active: 4, recovery: 9, reach: 76, damage: 5, hitstop: 3, knockback: 85 },
      heavy: { name: 'Gebug Bumi', startup: 16, active: 5, recovery: 25, reach: 104, damage: 15, hitstop: 8, knockback: 290 },
    },
    keysLabel: '←/→ gerak · ↑ lompat · ↓ tahan · K ringan · L berat',
  },
];

// Screenshot staging behind ?shot=title|play|over|win. Every scene plays the real
// rules forward from a fresh world, steered by an autopilot, so each frame is a
// genuine moment of the game and the same seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { PHASE_LOST, PHASE_PLAY, PHASE_WON } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 240;
const WIN_LIMIT_SECONDS = 420;

/** A steering vector from `from` toward `to`, or zero when already there. */
function toward(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return { x: 0, y: 0 };
  return { x: dx / length, y: dy / length };
}

function nearestOrb(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const orb of state.orbs) {
    const gap = Math.hypot(orb.x - state.player.x, orb.y - state.player.y);
    if (gap < bestDistance) {
      bestDistance = gap;
      best = orb;
    }
  }
  return best;
}

function nearestWisp(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const wisp of state.wisps) {
    const gap = Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y);
    if (gap < bestDistance) {
      bestDistance = gap;
      best = wisp;
    }
  }
  return { wisp: best, distance: bestDistance };
}

/**
 * The good pilot: chase the nearest orb (or the Sunbloom), veer away from a wisp
 * that gets close, and dash straight through one that gets closer — a burn is
 * safer than a chase. Returns { move, dash } for one step.
 */
function goodPilot(state) {
  const player = state.player;
  const target = state.sunbloom ?? nearestOrb(state) ?? { x: FIELD.width / 2, y: FIELD.height / 2 };
  let move = toward(player, target);
  const { wisp, distance } = nearestWisp(state);
  if (wisp && distance < 120) {
    const flee = toward(wisp, player);
    move = { x: move.x * 0.45 + flee.x, y: move.y * 0.45 + flee.y };
    const length = Math.hypot(move.x, move.y) || 1;
    move = { x: move.x / length, y: move.y / length };
  }
  const dash = Boolean(wisp && distance < 62 && player.dashCooldown <= 0);
  if (dash) move = toward(player, wisp); // burn through it
  return { move, dash };
}

/** The careless pilot: drifts to orbs, never dashes, and tires — it stops steering late on. */
function carelessPilot(state, elapsed) {
  if (elapsed > 16) return { move: { x: 0, y: 0 }, dash: false };
  const target = nearestOrb(state) ?? { x: FIELD.width / 2, y: FIELD.height / 2 };
  return { move: toward(state.player, target), dash: false };
}

function run(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const { move, dash } = pilot(world.state, index * STEP);
    world.step(STEP, move, dash);
    // Drain staged events so the sound queue in main never sees them.
    world.state.events.length = 0;
    if (world.state.phase !== PHASE_PLAY) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * title — attract mode: the good pilot gathers while the title shows.
 * play  — half a minute of good play, mid-run.
 * over  — the careless pilot, caught by the frost.
 * win   — start one orb from the Sunbloom in the final wave, then play it out.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset();
    run(world, PLAY_SECONDS, (state) => goodPilot(state));
    return SCREEN_PLAY;
  }
  if (name === 'over') {
    world.reset();
    run(world, END_LIMIT_SECONDS, (state, elapsed) => carelessPilot(state, elapsed));
    world.state.texts.length = 0; // keep the end panel clean
    return world.state.phase === PHASE_LOST ? SCREEN_OVER : SCREEN_PLAY;
  }
  if (name === 'win') {
    world.startAt(4, 12); // final wave, two orbs from waking the Sunbloom
    run(world, WIN_LIMIT_SECONDS, (state) => goodPilot(state));
    world.state.texts.length = 0;
    return world.state.phase === PHASE_WON ? SCREEN_WIN : SCREEN_PLAY;
  }
  world.reset();
  run(world, TITLE_SECONDS, (state) => goodPilot(state));
  world.state.phase = PHASE_PLAY;
  world.state.texts.length = 0; // no stray score popups behind the title lettering
  return SCREEN_TITLE;
}

// Emberdrift's game loop: owns the canvas, the screens (title, play, win, lose),
// the fixed-step simulation clock and the sound effects for the world's events.
// In screenshot mode (?shot=title|play|over|win&seed=N) it stages one scene with
// the autopilot, draws a single frame and flags window.__shotReady for the camera.

import { FIELD, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput, pointerVector } from './input.js';
import { draw, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import {
  createWorld,
  EVENT_BURN, EVENT_COLLECT, EVENT_DASH, EVENT_HURT, EVENT_LOSE, EVENT_WAVE, EVENT_WIN,
  PHASE_LOST, PHASE_PLAY, PHASE_WON,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
const shot = params.get('shot');

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem('emberdrift-best') ?? '0', 10) || 0;
} catch {
  best = 0;
}

function rememberBest() {
  best = Math.max(best, world.state.score);
  try {
    window.localStorage.setItem('emberdrift-best', `${best}`);
  } catch {
    // A private window may refuse storage; the score still shows for this run.
  }
}

function playEvents() {
  for (const event of world.state.events) {
    if (event === EVENT_COLLECT) audio.collect(world.state.player.combo);
    else if (event === EVENT_BURN) audio.burn();
    else if (event === EVENT_HURT) audio.hurt();
    else if (event === EVENT_DASH) audio.dash();
    else if (event === EVENT_WAVE) audio.wave();
    else if (event === EVENT_WIN) audio.win();
    else if (event === EVENT_LOSE) audio.lose();
  }
  world.state.events.length = 0;
}

function startRun() {
  world.reset();
  world.state.events.length = 0;
  screen = SCREEN_PLAY;
}

function announce() {
  const state = world.state;
  if (screen === SCREEN_TITLE) status.textContent = 'Emberdrift. Press Enter or click to play.';
  else if (state.phase === PHASE_WON) status.textContent = `You won. Final score ${state.score}. Press Enter to play again.`;
  else if (state.phase === PHASE_LOST) status.textContent = `Game over. Final score ${state.score}. Press Enter to play again.`;
  else status.textContent = `Wave ${state.waveIndex + 1}. Score ${state.score}. Hearts ${state.player.hearts}.`;
}

if (shot) {
  // One staged frame, drawn once — the camera tool waits for the ready flag.
  screen = stageShot(shot, world);
  draw(ctx, world.state, screen, audio.isMuted());
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  let announcedPhase = '';

  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    if (input.takeMute()) audio.toggleMute();
    const confirm = input.takeConfirm();
    if (confirm) audio.unlock();

    if (screen === SCREEN_TITLE) {
      // Attract mode: the world idles behind the title, steered gently in circles.
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const t = world.state.time;
        world.step(STEP, { x: Math.cos(t * 0.6), y: Math.sin(t * 0.8) * 0.7 }, false);
        world.state.events.length = 0;
        // The attract keeper cannot die: keep its hearts topped up.
        world.state.player.hearts = 3;
        if (world.state.phase !== PHASE_PLAY) world.reset();
      }
      if (confirm) startRun();
    } else {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (world.state.phase === PHASE_PLAY) {
          const keys = input.moveVector();
          const move = keys.x !== 0 || keys.y !== 0 ? keys : (pointerVector(input, world.state.player) ?? { x: 0, y: 0 });
          world.step(STEP, move, input.takeDash());
          playEvents();
        } else {
          world.step(STEP, { x: 0, y: 0 }, false);
          world.state.events.length = 0;
          rememberBest();
          if (confirm) startRun();
        }
      }
      screen = world.state.phase === PHASE_WON ? SCREEN_WIN : world.state.phase === PHASE_LOST ? SCREEN_OVER : SCREEN_PLAY;
    }

    draw(ctx, world.state, screen, audio.isMuted());
    const phaseKey = `${screen}:${world.state.phase}:${world.state.player.hearts}:${world.state.score}`;
    if (phaseKey !== announcedPhase) {
      announcedPhase = phaseKey;
      announce();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

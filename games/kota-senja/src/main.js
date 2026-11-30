// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. Screens: title, play, paused, and the busted/wasted/win overlays the world asks
// for. Progress (cash, current job, pistol, ammo) is kept in localStorage between visits.
//
// ?seed=N fixes the city. ?shot=start|foot|drive|chase (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { SAVE_KEY, STEP } from './config.js?v=17';
import { createRandom } from './random.js?v=17';
import { createWorld, EV_SAVE } from './world.js?v=17';
import { createAudio } from './audio.js?v=17';
import {
  ACTION_CONFIRM, ACTION_HORN, ACTION_INTERACT, ACTION_MELEE, ACTION_MUTE, ACTION_PAUSE,
  createInput, IDLE_INPUT,
} from './input.js?v=17';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js?v=17';
import { stageShot } from './shots.js?v=17';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

function readSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeSave(data) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be off (private windows): progress then lasts this visit only.
  }
}
function clearSave() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}

function runShot(name) {
  const world = createWorld(createRandom(seed), audio, null);
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world, {});
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let save = readSave();
  // The city seed lives in the save: Continue rebuilds the SAME city layout,
  // while a New game rolls a fresh one (with fresh mission target picks).
  let worldSeed = save && Number.isInteger(save.seed) ? save.seed : seed;
  let world = createWorld(createRandom(worldSeed), audio, save);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastBanner = null;

  function announce(message) {
    status.textContent = message;
  }
  function persist() {
    const data = world.saveData();
    data.seed = worldSeed;
    writeSave(data);
    save = data;
  }
  function newGame() {
    clearSave();
    save = null;
    worldSeed = Math.floor(Math.random() * 4294967296);
    world = createWorld(createRandom(worldSeed), audio, null);
    screen = SCREEN_PLAY;
    accumulator = 0;
    announce('New game. Sari has work at the night market.');
  }
  function continueGame() {
    screen = SCREEN_PLAY;
    accumulator = 0;
    announce('Playing.');
  }

  window.addEventListener('keydown', (event) => {
    audio.unlock();
    const diffByKey = { Digit1: 'mudah', Digit2: 'normal', Digit3: 'susah' };
    if (diffByKey[event.code]) {
      window.__kotaDifficulty = diffByKey[event.code];
      try { window.localStorage.setItem('kota-senja.difficulty', window.__kotaDifficulty); } catch { /* storage off */ }
      announce(`Level polisi: ${window.__kotaDifficulty.toUpperCase()}.`);
    }
    if (screen === SCREEN_TITLE && event.code === 'KeyN') newGame();
    else if (screen === SCREEN_TITLE && event.code === 'KeyC' && save) continueGame();
  });
  canvas.addEventListener('pointerdown', () => audio.unlock());

  function handleActions(actions) {
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_HORN && screen === SCREEN_PLAY && world.state.player.car) audio.horn();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        if (save) continueGame();
        else {
          screen = SCREEN_PLAY;
          announce('Playing. Follow the gold marker.');
        }
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        persist();
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        world.aftermath();
        persist();
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    window.__kotaCar = !!(world.state && world.state.player && world.state.player.car);
    window.__kotaPistol = !!(world.state && world.state.player && world.state.player.hasPistol);
    window.__kotaScreen = screen;
    window.__kotaCam = renderer.camera;
    window.__kotaPlayerPos = world.state && world.state.player ? { x: world.state.player.x, y: world.state.player.y } : null;
    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      const base = input.poll();
      const cam = renderer.camera;
      let first = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const inp = {
          ...base,
          interact: first && (actions & ACTION_INTERACT) !== 0,
          melee: first && (actions & ACTION_MELEE) !== 0,
          aimX: cam.x + base.mouseX,
          aimY: cam.y + base.mouseY,
        };
        let events = 0;
        try {
          events = world.step(STEP, inp);
        } catch (err) {
          // Never let one bad step freeze the game: show the error on screen
          // (so it can be screenshotted and reported) and keep the loop alive.
          const box = document.getElementById('errbox');
          if (box) { box.style.display = 'block'; box.textContent = 'Error: ' + (err && err.message ? err.message : err); }
        }
        first = false;
        accumulator -= STEP;
        if (events & EV_SAVE) persist();
        if (world.state.over) {
          screen = SCREEN_OVER;
          announce(world.state.over === 'busted' ? 'Busted.' : world.state.over === 'wasted' ? 'Wasted.' : 'You win.');
          break;
        }
      }
      const banner = world.state.banner;
      if (banner && banner !== lastBanner) {
        lastBanner = banner;
        announce(`${banner.title}. ${banner.text}`);
      }
      // Continuous sounds follow the frame.
      const p = world.state.player;
      audio.engine(!!p.car && p.car.hp > 0, p.car ? p.car.speed / 380 : 0);
      const policeNear = world.state.wanted > 0 && world.state.cars.some((c) => c.driver === 'police');
      audio.siren(policeNear);
      audio.update(dt);
    } else {
      accumulator = 0;
      audio.engine(false, 0);
      audio.siren(false);
    }
    renderer.draw(world.state, screen, world, {
      canContinue: !!save,
      saveSummary: save,
      muted: audio.muted,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      persist();
      announce('Paused.');
    }
  });

  announce('Kota Senja: Neon Underworld. Press Enter to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

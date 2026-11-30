// Emberdrift's world: the keeper, the nectar orbs, the frost wisps and the five
// waves between the title screen and the Sunbloom. Pure simulation — no drawing,
// no sound — so the game loop, the autopilot and the screenshot staging can all
// drive exactly the same rules.

import { COMBO, FIELD, ORB, PLAYER, SUNBLOOM, WAVES, WISP } from './config.js';
import { createRandom } from './random.js';

export const EVENT_COLLECT = 'collect';
export const EVENT_BURN = 'burn';
export const EVENT_HURT = 'hurt';
export const EVENT_DASH = 'dash';
export const EVENT_WAVE = 'wave';
export const EVENT_WIN = 'win';
export const EVENT_LOSE = 'lose';

export const PHASE_PLAY = 'play';
export const PHASE_WON = 'won';
export const PHASE_LOST = 'lost';

const TAU = Math.PI * 2;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clampToField(point, radius) {
  point.x = Math.min(FIELD.width - radius, Math.max(radius, point.x));
  point.y = Math.min(FIELD.height - radius, Math.max(radius, point.y));
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    time: 0,
    phase: PHASE_PLAY,
    waveIndex: 0,
    score: 0,
    bestCombo: 0,
    collectedTotal: 0,
    burnsTotal: 0,
    bloom: 0, // orbs gathered inside the current wave
    banner: '', // wave banner text, while bannerSeconds lasts
    bannerSeconds: 0,
    endSeconds: 0, // how long the win/lose phase has run (the renderer fades it in)
    player: null,
    orbs: [],
    wisps: [],
    particles: [],
    texts: [],
    sunbloom: null,
    fireflies: [],
    events: [],
  };

  function makePlayer() {
    return {
      x: FIELD.width / 2,
      y: FIELD.height / 2,
      radius: PLAYER.radius,
      facing: { x: 1, y: 0 },
      hearts: PLAYER.hearts,
      dashSeconds: 0,
      dashCooldown: 0,
      dashDirection: { x: 1, y: 0 },
      invulnerableSeconds: 0,
      combo: 0,
      comboSeconds: 0,
    };
  }

  function burst(x, y, colour, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const angle = random.next() * TAU;
      const velocity = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: random.range(0.35, 0.8),
        maxLife: 0.8,
        colour,
        size: random.range(2, 5),
      });
    }
  }

  function floatText(x, y, text, colour) {
    state.texts.push({ x, y, text, colour, life: 0.9 });
  }

  function spawnOrb() {
    const point = random.point(FIELD.width, FIELD.height, 70);
    state.orbs.push({ x: point.x, y: point.y, radius: ORB.radius, pulse: random.next() * TAU, drift: random.range(4, 12), angle: random.next() * TAU });
  }

  function spawnWisp() {
    // Wisps drift in from a field edge, never on top of the keeper.
    let point = random.point(FIELD.width, FIELD.height, 30);
    for (let tries = 0; tries < 8 && distance(point, state.player) < 320; tries += 1) {
      point = random.point(FIELD.width, FIELD.height, 30);
    }
    const wave = WAVES[state.waveIndex];
    state.wisps.push({
      x: point.x, y: point.y, radius: WISP.radius,
      speed: wave.wispSpeed * random.range(0.88, 1.12),
      wobble: random.next() * TAU,
      vx: 0, vy: 0,
    });
  }

  function startWave(index) {
    state.waveIndex = index;
    state.bloom = 0;
    state.wisps = [];
    state.sunbloom = null;
    const wave = WAVES[index];
    for (let count = 0; count < wave.wisps; count += 1) spawnWisp();
    state.banner = index === WAVES.length - 1 ? 'Final wave — wake the Sunbloom' : `Wave ${index + 1} of ${WAVES.length}`;
    state.bannerSeconds = 2.4;
    state.events.push(EVENT_WAVE);
  }

  function reset() {
    state.time = 0;
    state.phase = PHASE_PLAY;
    state.score = 0;
    state.bestCombo = 0;
    state.collectedTotal = 0;
    state.burnsTotal = 0;
    state.endSeconds = 0;
    state.player = makePlayer();
    state.orbs = [];
    state.particles = [];
    state.texts = [];
    state.events = [];
    for (let count = 0; count < 3; count += 1) spawnOrb();
    state.fireflies = [];
    for (let count = 0; count < 46; count += 1) {
      const point = random.point(FIELD.width, FIELD.height, 10);
      state.fireflies.push({ x: point.x, y: point.y, phase: random.next() * TAU, speed: random.range(4, 14) });
    }
    startWave(0);
    state.events = state.events.filter((event) => event !== EVENT_WAVE); // no jingle on the very first wave
  }

  /** Jump straight into a later wave with some bloom already gathered (screenshot staging). */
  function startAt(waveIndex, bloom) {
    reset();
    startWave(waveIndex);
    state.bloom = bloom;
    state.score = waveIndex * 320 + bloom * 40;
    state.collectedTotal = bloom + waveIndex * 8;
  }

  function hurtPlayer(wisp) {
    const player = state.player;
    player.hearts -= 1;
    player.invulnerableSeconds = PLAYER.hurtInvulnerableSeconds;
    player.combo = 0;
    player.comboSeconds = 0;
    burst(player.x, player.y, '#ff5d73', 16, 190);
    floatText(player.x, player.y - 30, '-1 heart', '#ff8fa0');
    state.events.push(EVENT_HURT);
    // Knock the wisp away so one touch costs exactly one heart.
    const away = Math.atan2(wisp.y - player.y, wisp.x - player.x);
    wisp.x = player.x + Math.cos(away) * 150;
    wisp.y = player.y + Math.sin(away) * 150;
    clampToField(wisp, wisp.radius);
    if (player.hearts <= 0) {
      state.phase = PHASE_LOST;
      state.endSeconds = 0;
      burst(player.x, player.y, '#ffb347', 42, 260);
      state.events.push(EVENT_LOSE);
    }
  }

  function collectOrb(orb) {
    const player = state.player;
    player.combo = player.comboSeconds > 0 ? Math.min(player.combo + 1, COMBO.maxMultiplier) : 1;
    player.comboSeconds = COMBO.windowSeconds;
    state.bestCombo = Math.max(state.bestCombo, player.combo);
    const gained = ORB.score * player.combo;
    state.score += gained;
    state.bloom += 1;
    state.collectedTotal += 1;
    burst(orb.x, orb.y, '#5ff2d0', 12, 150);
    floatText(orb.x, orb.y - 22, player.combo > 1 ? `+${gained} x${player.combo}` : `+${gained}`, '#a7ffe9');
    state.events.push(EVENT_COLLECT);
    if (state.bloom >= WAVES[state.waveIndex].bloom) {
      state.score += 200;
      floatText(player.x, player.y - 44, 'Wave clear +200', '#ffd94d');
      if (state.waveIndex === WAVES.length - 1) {
        // The grove wakes: one golden Sunbloom, at the heart of the field.
        state.sunbloom = { x: FIELD.width / 2, y: FIELD.height / 2 - 60, radius: SUNBLOOM.radius, pulse: 0 };
        state.wisps = [];
        state.banner = 'The Sunbloom wakes — reach it!';
        state.bannerSeconds = 2.6;
      } else {
        startWave(state.waveIndex + 1);
      }
    }
  }

  function collectSunbloom() {
    state.score += SUNBLOOM.score;
    burst(state.sunbloom.x, state.sunbloom.y, '#ffd94d', 60, 300);
    floatText(state.sunbloom.x, state.sunbloom.y - 40, `+${SUNBLOOM.score}`, '#ffe98a');
    state.sunbloom = null;
    state.phase = PHASE_WON;
    state.endSeconds = 0;
    state.events.push(EVENT_WIN);
  }

  /**
   * Advance the world one fixed step. `move` is a steering vector (unit length or
   * shorter); `dash` asks for a dash this step. Events worth a sound are queued in
   * state.events for the game loop to drain.
   */
  function step(dt, move, dash) {
    state.time += dt;
    if (state.bannerSeconds > 0) state.bannerSeconds -= dt;
    if (state.phase !== PHASE_PLAY) {
      state.endSeconds += dt;
      updateAmbient(dt);
      return;
    }
    const player = state.player;

    // --- the keeper -------------------------------------------------------
    if (player.comboSeconds > 0) {
      player.comboSeconds -= dt;
      if (player.comboSeconds <= 0) player.combo = 0;
    }
    if (player.invulnerableSeconds > 0) player.invulnerableSeconds -= dt;
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (dash && player.dashCooldown <= 0 && player.dashSeconds <= 0) {
      const direction = move.x !== 0 || move.y !== 0 ? move : player.facing;
      player.dashDirection = { x: direction.x, y: direction.y };
      player.dashSeconds = PLAYER.dashSeconds;
      player.dashCooldown = PLAYER.dashCooldownSeconds;
      state.events.push(EVENT_DASH);
      burst(player.x, player.y, '#ffb347', 8, 90);
    }
    let velocity;
    if (player.dashSeconds > 0) {
      player.dashSeconds -= dt;
      velocity = { x: player.dashDirection.x * PLAYER.dashSpeed, y: player.dashDirection.y * PLAYER.dashSpeed };
    } else if (move.x !== 0 || move.y !== 0) {
      velocity = { x: move.x * PLAYER.speed, y: move.y * PLAYER.speed };
      player.facing = { x: move.x, y: move.y };
    } else {
      velocity = { x: 0, y: 0 };
    }
    player.x += velocity.x * dt;
    player.y += velocity.y * dt;
    clampToField(player, player.radius);
    if (player.dashSeconds > 0) {
      state.particles.push({ x: player.x, y: player.y, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, colour: '#ff7b54', size: 9 });
    }

    // --- orbs -------------------------------------------------------------
    state.orbTimer = (state.orbTimer ?? 0) - dt;
    if (state.orbTimer <= 0 && state.orbs.length < ORB.maxOnField && !state.sunbloom) {
      spawnOrb();
      state.orbTimer = ORB.spawnSeconds;
    }
    for (const orb of state.orbs) {
      orb.pulse += dt * 3;
      orb.x += Math.cos(orb.angle) * orb.drift * dt;
      orb.y += Math.sin(orb.angle) * orb.drift * dt;
      clampToField(orb, 40);
    }
    for (let index = state.orbs.length - 1; index >= 0; index -= 1) {
      if (distance(player, state.orbs[index]) < player.radius + state.orbs[index].radius + 4) {
        const [orb] = state.orbs.splice(index, 1);
        collectOrb(orb);
        if (state.phase !== PHASE_PLAY) return;
      }
    }
    if (state.sunbloom) {
      state.sunbloom.pulse += dt * 2.4;
      if (distance(player, state.sunbloom) < player.radius + state.sunbloom.radius + 6) {
        collectSunbloom();
        return;
      }
    }

    // --- wisps ------------------------------------------------------------
    state.wispTimer = (state.wispTimer ?? 0) - dt;
    const wispCap = WAVES[state.waveIndex].wisps;
    if (state.wispTimer <= 0 && state.wisps.length < wispCap && !state.sunbloom) {
      spawnWisp();
      state.wispTimer = WISP.spawnSeconds;
    }
    for (let index = state.wisps.length - 1; index >= 0; index -= 1) {
      const wisp = state.wisps[index];
      wisp.wobble += dt * 5;
      const toward = Math.atan2(player.y - wisp.y, player.x - wisp.x);
      const wobbleAngle = toward + Math.sin(wisp.wobble) * 0.35;
      // Gentle separation so the pack spreads out instead of stacking.
      let pushX = 0;
      let pushY = 0;
      for (const other of state.wisps) {
        if (other === wisp) continue;
        const gap = distance(wisp, other);
        if (gap > 0 && gap < 52) {
          pushX += ((wisp.x - other.x) / gap) * 46;
          pushY += ((wisp.y - other.y) / gap) * 46;
        }
      }
      wisp.vx = Math.cos(wobbleAngle) * wisp.speed + pushX;
      wisp.vy = Math.sin(wobbleAngle) * wisp.speed + pushY;
      wisp.x += wisp.vx * dt;
      wisp.y += wisp.vy * dt;
      clampToField(wisp, wisp.radius);
      if (distance(player, wisp) < player.radius + wisp.radius - 2) {
        if (player.dashSeconds > 0) {
          // Dashing through a wisp burns it away.
          burst(wisp.x, wisp.y, '#9d7bff', 20, 210);
          floatText(wisp.x, wisp.y - 26, `Burned +${WISP.burnScore}`, '#cdb8ff');
          state.score += WISP.burnScore;
          state.burnsTotal += 1;
          state.wisps.splice(index, 1);
          state.events.push(EVENT_BURN);
        } else if (player.invulnerableSeconds <= 0) {
          hurtPlayer(wisp);
          if (state.phase !== PHASE_PLAY) return;
        }
      }
    }

    updateAmbient(dt);
  }

  function updateAmbient(dt) {
    for (const fly of state.fireflies) {
      fly.phase += dt * 0.9;
      fly.x += Math.cos(fly.phase) * fly.speed * dt;
      fly.y += Math.sin(fly.phase * 1.3) * fly.speed * dt;
      clampToField(fly, 6);
    }
    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        state.particles.splice(index, 1);
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.96;
      particle.vy *= 0.96;
    }
    for (let index = state.texts.length - 1; index >= 0; index -= 1) {
      const text = state.texts[index];
      text.life -= dt;
      text.y -= 34 * dt;
      if (text.life <= 0) state.texts.splice(index, 1);
    }
  }

  reset();
  return { state, step, reset, startAt };
}

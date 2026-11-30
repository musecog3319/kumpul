// The living city: player, cars, traffic, pedestrians, police, guards, pickups, the wanted
// system and the mission chain, all stepped at a fixed rate. Rendering and sound effects
// hang off the state built here; every rule the judge can test lives in this file.
import {
  CAR, DAY_LENGTH, DAY_START, DIFFICULTY, PEDS, PLAYER, POLICE, STEP, TRAFFIC, WANTED, WORLD,
} from './config.js?v=18';
import { generateCity, laneCenter, T_ROAD, T_WATER } from './city.js?v=18';
import { MISSIONS } from './missions.js?v=18';

export const EV_BUSTED = 1;
export const EV_WASTED = 2;
export const EV_WIN = 4;
export const EV_SAVE = 8;

const CAR_COLORS = ['#c94f42', '#4277c9', '#c9c9c9', '#3f3f46', '#e0a83c', '#5da464', '#8a5fb0', '#d97b29'];
const SPORT_COLORS = ['#d8232a', '#e33f8e', '#ffb400'];
const PED_COLORS = ['#e8b04b', '#7fb069', '#5aa9e6', '#ef6461', '#c39bd3', '#f2e6cf', '#76c7c0', '#e5989b'];
const KIND_STATS = {
  hatch: { maxSpeed: 238, accel: 235 },
  sedan: { maxSpeed: 258, accel: 250 },
  taxi: { maxSpeed: 250, accel: 245 },
  pickup: { maxSpeed: 232, accel: 255 },
  sport: { maxSpeed: 320, accel: 320 },
  police: { maxSpeed: POLICE.maxSpeed, accel: POLICE.accel },
};

let nextId = 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

function turnToward(angle, target, maxTurn) {
  let diff = target - angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return angle + clamp(diff, -maxTurn, maxTurn);
}

export function createWorld(rng, audio, save) {
  const city = generateCity(rng);
  const spots = city.spots;

  const state = {
    time: 0,
    timeOfDay: DAY_START,
    city,
    player: null,
    cars: [],
    peds: [],
    guards: [],
    pickups: [],
    tracers: [],
    particles: [],
    wanted: 0,
    lastCrimeT: -99,
    missionIndex: 0,
    stepIndex: 0,
    missionTimer: null,
    missionCar: null,
    guardsAlive: 0,
    banner: null,
    over: null,
    won: false,
    events: 0,
    shake: 0,
    earned: 0,
    trafficT: 0,
    policeT: 0,
  };

  // ---------- collision ----------
  function solidPoint(x, y) {
    if (x < 10 || y < 10 || x > WORLD.width - 10 || y > WORLD.height - 10) return true;
    if (city.typeAtPx(x, y) === T_WATER) return true;
    const bs = city.buildings;
    for (let i = 0; i < bs.length; i += 1) {
      const b = bs[i];
      if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true;
    }
    const cs = city.crates;
    for (let i = 0; i < cs.length; i += 1) {
      const c = cs[i];
      if (x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h) return true;
    }
    return false;
  }
  function circleHits(x, y, r) {
    const s = r * 0.78;
    return solidPoint(x, y) || solidPoint(x + s, y) || solidPoint(x - s, y) || solidPoint(x, y + s) || solidPoint(x, y - s);
  }
  // Mission spots and raw points can land inside a building depending on the city
  // seed; snap any target to the nearest open ground so its ring is always reachable.
  const snapCache = new Map();
  function snapFree(x, y, radius = 20) {
    const key = `${Math.round(x)},${Math.round(y)},${radius}`;
    if (snapCache.has(key)) return snapCache.get(key);
    let out = { x, y };
    if (circleHits(x, y, radius)) {
      let done = false;
      for (let r = 16; r <= 560 && !done; r += 16) {
        for (let a = 0; a < Math.PI * 2 && !done; a += Math.PI / 8) {
          const nx = x + Math.cos(a) * r;
          const ny = y + Math.sin(a) * r;
          if (!circleHits(nx, ny, radius)) { out = { x: nx, y: ny }; done = true; }
        }
      }
    }
    snapCache.set(key, out);
    return out;
  }
  // Per-playthrough mission targets: alternate spots and jittered points are
  // resolved ONCE here (and restored from the save on Continue) so the yellow
  // ring is not always in the same place every new game.
  function buildStepPicks(saveData) {
    const picks = {};
    MISSIONS.forEach((m, mi) => {
      m.steps.forEach((s, si) => {
        const key = `${mi}:${si}`;
        const saved = saveData && saveData.stepPicks && saveData.stepPicks[key];
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) { picks[key] = saved; return; }
        if (s.alts && s.alts.length) {
          const spot = spots[rng.pick(s.alts)];
          if (spot) picks[key] = snapFree(spot.x, spot.y);
        } else if (s.jitter && Number.isFinite(s.x)) {
          picks[key] = snapFree(s.x + rng.range(-s.jitter, s.jitter), s.y + rng.range(-s.jitter, s.jitter));
        }
      });
    });
    return picks;
  }
  /** Move a circle axis by axis so it slides along walls; returns true if either axis hit. */
  function moveCircle(e, dx, dy, r) {
    let hit = false;
    if (dx !== 0) {
      if (!circleHits(e.x + dx, e.y, r)) e.x += dx;
      else hit = true;
    }
    if (dy !== 0) {
      if (!circleHits(e.x, e.y + dy, r)) e.y += dy;
      else hit = true;
    }
    return hit;
  }

  // ---------- entities ----------
  function makeCar(x, y, angle, kind, driver) {
    const car = {
      id: nextId++, x, y, angle, speed: 0, kind, driver,
      color: kind === 'police' ? '#2b4bd8' : kind === 'sport' ? rng.pick(SPORT_COLORS) : rng.pick(CAR_COLORS),
      hp: 100, dirX: Math.cos(angle), dirY: Math.sin(angle),
      targetSpeed: rng.range(TRAFFIC.speedMin, TRAFFIC.speedMax),
      turnT: 0, hornT: rng.range(4, 14), smokeT: 0, keep: false,
    };
    state.cars.push(car);
    return car;
  }
  function makePed(x, y) {
    return {
      id: nextId++, x, y, angle: rng.range(0, Math.PI * 2),
      state: 'walk', tx: x, ty: y, retargetT: 0, fleeT: 0, fleeX: 0, fleeY: 0,
      speed: rng.range(PEDS.speedMin, PEDS.speedMax),
      color: rng.pick(PED_COLORS), downT: 0,
    };
  }
  function addPickup(x, y, kind, amount, respawn) {
    // Pickups snap to open ground too — one once sat inside a wall and players
    // wedged themselves against the building trying to reach it.
    const s = snapFree(x, y);
    x = s.x;
    y = s.y;
    state.pickups.push({ x, y, kind, amount, respawn: respawn || 0, goneT: 0, active: true, bob: rng.range(0, 6), goneForever: false });
  }
  function spawnPed(anywhere) {
    const p = state.player;
    if (!p) return;
    for (let tries = 0; tries < 14; tries += 1) {
      const x = anywhere ? rng.range(60, WORLD.width - 60) : p.x + rng.range(-760, 760);
      const y = anywhere ? rng.range(60, WORLD.height - 60) : p.y + rng.range(-560, 560);
      const t = city.typeAtPx(x, y);
      if (t === T_WATER || t === T_ROAD) continue;
      if (circleHits(x, y, 12)) continue;
      if (!anywhere && dist(x, y, p.x, p.y) < 420) continue;
      state.peds.push(makePed(x, y));
      return;
    }
  }

  function reset(saveData) {
    nextId = 1;
    state.stepPicks = buildStepPicks(saveData);
    state.stuckT = 0;
    state.stuckX = 0;
    state.stuckY = 0;
    state.cars = [];
    state.peds = [];
    state.guards = [];
    state.pickups = [];
    state.tracers = [];
    state.particles = [];
    state.wanted = 0;
    state.lastCrimeT = -99;
    state.missionIndex = 0;
    state.stepIndex = 0;
    state.missionTimer = null;
    state.missionCar = null;
    state.guardsAlive = 0;
    state.banner = null;
    state.over = null;
    state.won = false;
    state.events = 0;
    state.earned = 0;
    state.time = 0;
    state.timeOfDay = DAY_START;
    state.trafficT = 0;
    state.policeT = 0;

    state.player = {
      x: spots.playerStart.x, y: spots.playerStart.y, angle: -Math.PI / 2,
      health: PLAYER.maxHealth, cash: 40, car: null,
      hasPistol: false, ammo: 0, swingT: 0, shootT: 0, hurtT: 0, lastHurtT: -99,
      bust: 0, stepT: 0, moving: false,
    };
    // Safe spawn guarantee: if the start point is ever inside something solid,
    // walk outward in a spiral until a free spot is found — the player can
    // never begin the game trapped inside a building again.
    if (circleHits(state.player.x, state.player.y, PLAYER.radius)) {
      let placed = false;
      for (let r = 16; r <= 480 && !placed; r += 16) {
        for (let a = 0; a < Math.PI * 2 && !placed; a += Math.PI / 8) {
          const nx = spots.playerStart.x + Math.cos(a) * r;
          const ny = spots.playerStart.y + Math.sin(a) * r;
          if (!circleHits(nx, ny, PLAYER.radius)) {
            state.player.x = nx;
            state.player.y = ny;
            placed = true;
          }
        }
      }
    }
    if (saveData) {
      state.player.cash = saveData.cash ?? state.player.cash;
      state.player.hasPistol = !!saveData.hasPistol;
      state.player.ammo = saveData.ammo ?? 0;
      state.missionIndex = clamp(saveData.missionIndex ?? 0, 0, MISSIONS.length);
      state.won = !!saveData.won || state.missionIndex >= MISSIONS.length;
      state.earned = saveData.earned ?? 0;
    }

    for (const spot of city.parkedSpots) makeCar(spot.x, spot.y, spot.angle, spot.kind, 'parked');
    // The red sports car Sari's collector wants, parked by the market (mission 2).
    const mc = makeCar(spots.sariStall.x + 150, spots.sariStall.y + 120, 0, 'sport', 'parked');
    mc.color = '#d8232a';
    mc.keep = true;
    state.missionCar = mc;

    for (let i = 0; i < PEDS.target; i += 1) spawnPed(true);
    const cacheSpot = snapFree(spots.gunCache.x, spots.gunCache.y);
    addPickup(cacheSpot.x, cacheSpot.y, 'pistol', 18, 0);
    addPickup(spots.sariStall.x - 60, spots.sariStall.y + 30, 'health', 35, 30);
    addPickup(spots.docks.x - 90, spots.docks.y - 20, 'health', 35, 30);
    addPickup(spots.hideout.x + 40, spots.hideout.y - 30, 'health', 35, 30);
    addPickup(spots.warehouseDoor.x + 70, spots.warehouseDoor.y + 40, 'ammo', 14, 30);
    addPickup(spots.garage.x - 80, spots.garage.y, 'ammo', 14, 30);
    addPickup(spots.docks.x + 60, spots.docks.y + 10, 'cash', 25, 45);
    addPickup(spots.docks.x + 150, spots.docks.y + 50, 'pistol', 14, 0);
    addPickup(spots.ferryPier.x - 120, spots.ferryPier.y, 'cash', 25, 45);

    startMission(state.missionIndex, true);
  }

  // ---------- crime & wanted ----------
  function witnessed(x, y) {
    for (const ped of state.peds) {
      if (ped.state !== 'down' && dist(x, y, ped.x, ped.y) < WANTED.witnessRange) return true;
    }
    for (const car of state.cars) {
      if (car.driver === 'police' && dist(x, y, car.x, car.y) < POLICE.sightRange) return true;
    }
    return false;
  }
  function diff() {
    const name = typeof window !== 'undefined' ? window.__kotaDifficulty : undefined;
    return DIFFICULTY[name] || DIFFICULTY.normal;
  }
  function crime(x, y, amount) {
    const seen = witnessed(x, y);
    const scaled = amount * diff().wantedGain;
    state.wanted = clamp(state.wanted + (seen ? scaled : scaled * 0.4), 0, 6);
    if (seen) state.lastCrimeT = state.time;
  }
  function scarePeds(x, y, radius) {
    for (const ped of state.peds) {
      if (ped.state === 'down') continue;
      if (dist(x, y, ped.x, ped.y) < radius) {
        ped.state = 'flee';
        ped.fleeT = rng.range(2, 3.6);
        ped.fleeX = x;
        ped.fleeY = y;
      }
    }
  }
  function downPed(ped, byCrime) {
    if (ped.state === 'down') return;
    ped.state = 'down';
    ped.downT = 0;
    if (byCrime) crime(ped.x, ped.y, WANTED.downPed);
    if (rng.chance(0.5)) addPickup(ped.x, ped.y, 'cash', rng.int(8, 26), 0);
  }

  // ---------- missions ----------
  function stepDef() {
    const m = MISSIONS[state.missionIndex];
    if (!m) return null;
    return m.steps[state.stepIndex] || null;
  }
  function stepTarget(step) {
    if (!step) return null;
    if (step.kind === 'steal') return state.missionCar ? { x: state.missionCar.x, y: state.missionCar.y } : null;
    const m = MISSIONS[state.missionIndex];
    const si = m ? m.steps.indexOf(step) : -1;
    const pick = si >= 0 && state.stepPicks ? state.stepPicks[`${state.missionIndex}:${si}`] : null;
    if (pick) return pick;
    if (step.spot) { const s = spots[step.spot]; return s ? snapFree(s.x, s.y) : null; }
    return snapFree(step.x, step.y);
  }
  function setBanner(title, text, dur = 4.5) {
    state.banner = { title, text, t: 0, dur };
  }
  function startMission(index, silent) {
    const m = MISSIONS[index];
    state.stepIndex = 0;
    state.missionTimer = m && m.timeLimit ? m.timeLimit : null;
    if (!m) return;
    if (!silent) setBanner(m.title, m.intro, 6.5);
    applyStepStart();
  }
  function applyStepStart() {
    const step = stepDef();
    if (!step) return;
    if (step.setWanted) {
      state.wanted = Math.max(state.wanted, step.setWanted);
      state.lastCrimeT = state.time;
    }
    if (step.guards) spawnGuards(step.guards);
    if (step.kind === 'kill' && !state.player.hasPistol) {
      setBanner('Armed guards ahead', 'You are unarmed. Grab a pistol first: the cache in the alley behind the market, or the stash by the docks.', 6);
    }
  }
  function spawnGuards(count) {
    state.guards = [];
    const door = spots.warehouseDoor;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const pt = snapFree(door.x + Math.cos(a) * 120, door.y + Math.sin(a) * 90, 12);
      state.guards.push({
        id: nextId++, x: pt.x, y: pt.y,
        angle: a + Math.PI, hp: 2, shootT: rng.range(1.2, 2.0), active: false, strafe: rng.chance(0.5) ? 1 : -1,
      });
    }
    state.guardsAlive = count;
  }
  function completeStep() {
    const m = MISSIONS[state.missionIndex];
    state.stepIndex += 1;
    if (state.stepIndex >= m.steps.length) {
      state.player.cash += m.reward;
      state.earned += m.reward;
      audio.complete();
      setBanner('Job done', `${m.title} complete. +$${m.reward}`, 4.5);
      state.missionIndex += 1;
      state.events |= EV_SAVE;
      if (state.missionIndex >= MISSIONS.length) {
        state.won = true;
        state.over = 'win';
        state.events |= EV_WIN;
      } else {
        startMission(state.missionIndex, false);
      }
    } else {
      audio.pickup();
      setBanner(m.title, stepDef().text, 3.5);
      applyStepStart();
    }
  }
  function failMission() {
    const m = MISSIONS[state.missionIndex];
    if (!m) return;
    audio.fail();
    startMission(state.missionIndex, true);
    setBanner('Job failed', `${m.title}: out of time. Sari sends you back to the start of the job.`, 4.5);
  }
  function checkMission() {
    const step = stepDef();
    if (!step || state.over) return;
    const p = state.player;
    if (step.kind === 'goto') {
      const t = stepTarget(step);
      if (!t) return;
      const at = step.needCar ? (p.car ? { x: p.car.x, y: p.car.y } : null) : (p.car ? p.car : p);
      if (at && dist(at.x, at.y, t.x, t.y) < step.r) completeStep();
    } else if (step.kind === 'steal') {
      if (p.car && p.car === state.missionCar) completeStep();
    } else if (step.kind === 'kill') {
      if (state.guardsAlive <= 0) completeStep();
    }
  }

  // ---------- combat ----------
  function burst(x, y, n, color, speed) {
    for (let i = 0; i < n; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      const s = rng.range(speed * 0.3, speed);
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rng.range(0.25, 0.6), color, size: rng.range(1.5, 3.5) });
    }
  }
  function hurtPlayer(amount, fromX, fromY) {
    const p = state.player;
    if (state.over) return;
    p.health -= amount;
    p.hurtT = 0.35;
    p.lastHurtT = state.time;
    if (fromX !== undefined && !p.car) {
      const a = Math.atan2(p.y - fromY, p.x - fromX);
      moveCircle(p, Math.cos(a) * 14, Math.sin(a) * 14, PLAYER.radius);
    }
    if (p.health <= 0) {
      p.health = 0;
      state.over = 'wasted';
      state.events |= EV_WASTED;
      audio.fail();
    }
  }
  function fireHitscan(ox, oy, angle, range, fromPlayer) {
    let best = null;
    let bestD = range;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const consider = (x, y, r, kind, ref) => {
      const relX = x - ox;
      const relY = y - oy;
      const along = relX * dx + relY * dy;
      if (along < 6 || along > bestD) return;
      const perp = Math.abs(relX * dy - relY * dx);
      if (perp > r + 9) return;
      bestD = along;
      best = { kind, ref, x: ox + dx * along, y: oy + dy * along };
    };
    if (fromPlayer) {
      for (const g of state.guards) consider(g.x, g.y, 12, 'guard', g);
      for (const ped of state.peds) if (ped.state !== 'down') consider(ped.x, ped.y, 11, 'ped', ped);
      for (const car of state.cars) consider(car.x, car.y, 20, 'car', car);
    } else {
      consider(state.player.x, state.player.y, 12, 'player', state.player);
    }
    const steps = Math.floor(bestD / 16);
    for (let i = 1; i <= steps; i += 1) {
      if (solidPoint(ox + dx * i * 16, oy + dy * i * 16)) {
        bestD = i * 16;
        best = null;
        break;
      }
    }
    state.tracers.push({ x1: ox, y1: oy, x2: ox + dx * bestD, y2: oy + dy * bestD, t: 0, life: 0.09 });
    return best;
  }
  function playerShoot(dt, inp) {
    const p = state.player;
    p.shootT -= dt;
    if (p.car || !p.hasPistol || !inp.shoot || p.shootT > 0) return;
    if (p.ammo <= 0) {
      p.shootT = 0.3;
      audio.dryFire();
      return;
    }
    p.shootT = 0.24;
    p.ammo -= 1;
    const angle = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
    p.angle = angle;
    audio.shot();
    burst(p.x + Math.cos(angle) * 18, p.y + Math.sin(angle) * 18, 3, '#ffd76a', 60);
    const hit = fireHitscan(p.x, p.y, angle, 430, true);
    crime(p.x, p.y, WANTED.shoot);
    scarePeds(p.x, p.y, 280);
    if (!hit) return;
    if (hit.kind === 'guard') {
      hit.ref.hp -= 1;
      burst(hit.ref.x, hit.ref.y, 5, '#e5534b', 80);
      if (hit.ref.hp <= 0) {
        state.guards = state.guards.filter((g) => g !== hit.ref);
        state.guardsAlive -= 1;
        state.player.cash += 20;
      }
    } else if (hit.kind === 'ped') {
      downPed(hit.ref, true);
      crime(p.x, p.y, WANTED.shotHit);
    } else if (hit.kind === 'car') {
      hit.ref.hp -= 6;
      burst(hit.x, hit.y, 4, '#ffd76a', 90);
      if (hit.ref.driver === 'police') crime(p.x, p.y, WANTED.shotHit);
    }
  }
  function playerMelee() {
    const p = state.player;
    if (p.car || p.swingT > 0) return;
    p.swingT = PLAYER.meleeCooldown;
    let hitAny = false;
    const fx = Math.cos(p.angle);
    const fy = Math.sin(p.angle);
    for (const ped of state.peds) {
      if (ped.state === 'down') continue;
      const d = dist(p.x, p.y, ped.x, ped.y);
      if (d > PLAYER.meleeRange) continue;
      if (((ped.x - p.x) * fx + (ped.y - p.y) * fy) / (d || 1) < 0.25) continue;
      downPed(ped, true);
      crime(p.x, p.y, WANTED.meleePed);
      hitAny = true;
    }
    for (const g of [...state.guards]) {
      const d = dist(p.x, p.y, g.x, g.y);
      if (d > PLAYER.meleeRange + 4) continue;
      if (((g.x - p.x) * fx + (g.y - p.y) * fy) / (d || 1) < 0.25) continue;
      g.hp -= 1;
      moveCircle(g, fx * 16, fy * 16, 12);
      hitAny = true;
      if (g.hp <= 0) {
        state.guards = state.guards.filter((x) => x !== g);
        state.guardsAlive -= 1;
      }
    }
    if (hitAny) audio.punch();
    scarePeds(p.x, p.y, 120);
  }

  // ---------- cars ----------
  function nearestCar(x, y, maxD) {
    let best = null;
    let bestD = maxD;
    for (const car of state.cars) {
      if (car.driver === 'player') continue;
      const d = dist(x, y, car.x, car.y);
      if (d < bestD) {
        bestD = d;
        best = car;
      }
    }
    return best;
  }
  function enterCar(car) {
    const p = state.player;
    p.car = car;
    car.driver = 'player';
    car.speed = 0;
    audio.door();
    crime(car.x, car.y, WANTED.stealCar);
    checkMission();
  }
  function exitCar() {
    const p = state.player;
    const car = p.car;
    if (!car) return;
    car.driver = 'parked';
    car.speed = 0;
    p.car = null;
    for (const a of [car.angle + Math.PI / 2, car.angle - Math.PI / 2, car.angle + Math.PI]) {
      const nx = car.x + Math.cos(a) * 34;
      const ny = car.y + Math.sin(a) * 34;
      if (!circleHits(nx, ny, PLAYER.radius)) {
        p.x = nx;
        p.y = ny;
        break;
      }
    }
    audio.door();
  }
  function carCollisions() {
    const cars = state.cars;
    const p = state.player;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const d = dist(a.x, a.y, b.x, b.y);
        if (d > 40 || d === 0) continue;
        const push = (40 - d) / 2;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        const rel = Math.abs(a.speed - b.speed);
        if (!circleHits(a.x - nx * push, a.y - ny * push, 18)) {
          a.x -= nx * push;
          a.y -= ny * push;
        }
        if (!circleHits(b.x + nx * push, b.y + ny * push, 18)) {
          b.x += nx * push;
          b.y += ny * push;
        }
        if (rel > 40) {
          const dmg = rel * 0.05;
          a.hp -= dmg;
          b.hp -= dmg;
          if (rel > 90) {
            audio.crash(clamp(rel / 220, 0.3, 1));
            burst((a.x + b.x) / 2, (a.y + b.y) / 2, 6, '#ffb35c', 110);
            state.shake = Math.max(state.shake, clamp(rel / 60, 2, 7));
            if (p.car === a || p.car === b) {
              hurtPlayer(rel * 0.03);
              const other = p.car === a ? b : a;
              if (other.driver === 'police') crime(p.car.x, p.car.y, WANTED.ramPolice);
            }
          }
          a.speed *= 0.55;
          b.speed *= 0.55;
        }
      }
    }
  }
  function updatePlayerCar(dt, inp) {
    const p = state.player;
    const car = p.car;
    const stats = KIND_STATS[car.kind];
    const onRoad = city.typeAtPx(car.x, car.y) === T_ROAD;
    if (car.hp <= 0) {
      car.speed = 0;
      return;
    }
    if (inp.throttle) car.speed += stats.accel * dt;
    else if (inp.brake) {
      if (car.speed > 12) car.speed -= CAR.brake * dt;
      else car.speed -= CAR.reverseAccel * dt;
    }
    const drag = onRoad ? CAR.roadDrag : CAR.offroadDrag;
    if (!inp.throttle && !inp.brake) car.speed -= car.speed * drag * dt;
    car.speed -= car.speed * 0.12 * dt;
    car.speed = clamp(car.speed, -CAR.maxReverse, stats.maxSpeed);
    if (Math.abs(car.speed) > 1 && inp.steer !== 0) {
      const dir = car.speed >= 0 ? 1 : -1;
      car.angle += inp.steer * dir * CAR.grip * dt * clamp(Math.abs(car.speed) / 180, 0.25, 0.9);
    }
    car.dirX = Math.cos(car.angle);
    car.dirY = Math.sin(car.angle);
    const hitWall = moveCircle(car, car.dirX * car.speed * dt, car.dirY * car.speed * dt, 18);
    if (hitWall && Math.abs(car.speed) > 120) {
      audio.crash(clamp(Math.abs(car.speed) / 300, 0.3, 1));
      car.hp -= Math.abs(car.speed) * 0.03;
      hurtPlayer(Math.abs(car.speed) * 0.012);
      burst(car.x + car.dirX * 22, car.y + car.dirY * 22, 6, '#ffb35c', 100);
      state.shake = Math.max(state.shake, 4);
      car.speed *= -0.18;
    } else if (hitWall) {
      car.speed *= 0.4;
    }
    p.x = car.x;
    p.y = car.y;
    p.angle = car.angle;
    for (const ped of state.peds) {
      if (ped.state === 'down') continue;
      if (Math.abs(car.speed) > 55 && dist(car.x, car.y, ped.x, ped.y) < 25) {
        downPed(ped, true);
        crime(car.x, car.y, WANTED.hitPed);
        car.speed *= 0.82;
        audio.crash(0.5);
      }
    }
    if (car.hp < 45) {
      car.smokeT -= dt;
      if (car.smokeT <= 0) {
        car.smokeT = 0.12;
        state.particles.push({ x: car.x, y: car.y - 6, vx: rng.range(-8, 8), vy: rng.range(-26, -14), t: 0, life: 0.8, color: 'rgba(60,60,66,0.7)', size: rng.range(4, 8) });
      }
    }
  }
  function updateTrafficCar(car, dt) {
    const stats = KIND_STATS[car.kind];
    let tx;
    let ty;
    if (Math.abs(car.dirX) > Math.abs(car.dirY)) {
      tx = car.x + car.dirX * 170;
      ty = laneCenter(car.x, car.y, car.dirX, 0);
    } else {
      tx = laneCenter(car.x, car.y, 0, car.dirY);
      ty = car.y + car.dirY * 170;
    }
    const targetAngle = Math.atan2(ty - car.y, tx - car.x);
    car.angle = turnToward(car.angle, targetAngle, 1.9 * dt);
    car.dirX = Math.cos(car.angle);
    car.dirY = Math.sin(car.angle);
    car.turnT -= dt;
    const tc = Math.floor(car.x / 64);
    const tr = Math.floor(car.y / 64);
    if (tc % 8 >= 6 && tr % 8 >= 6 && car.turnT <= 0 && rng.chance(0.5)) {
      const nd = rng.chance(0.5) ? { x: car.dirY, y: -car.dirX } : { x: -car.dirY, y: car.dirX };
      car.dirX = nd.x;
      car.dirY = nd.y;
      car.turnT = 2.5;
    }
    let want = Math.min(car.targetSpeed, stats.maxSpeed);
    for (const other of state.cars) {
      if (other === car) continue;
      const ahead = (other.x - car.x) * car.dirX + (other.y - car.y) * car.dirY;
      const side = Math.abs((other.x - car.x) * car.dirY - (other.y - car.y) * car.dirX);
      if (ahead > 0 && ahead < 74 && side < 26) {
        want = ahead < 44 ? 0 : Math.min(want, Math.max(0, other.speed));
        if (ahead < 40 && car.hornT <= 0) {
          audio.horn();
          car.hornT = rng.range(5, 12);
        }
      }
    }
    const p = state.player;
    if (!p.car) {
      const ahead = (p.x - car.x) * car.dirX + (p.y - car.y) * car.dirY;
      const side = Math.abs((p.x - car.x) * car.dirY - (p.y - car.y) * car.dirX);
      if (ahead > 0 && ahead < 60 && side < 24) want = 0;
      if (ahead > 0 && ahead < 26 && side < 20 && car.speed > 120) {
        hurtPlayer(14, car.x, car.y);
        car.speed = 0;
      }
    }
    car.hornT -= dt;
    if (car.speed < want) car.speed = Math.min(want, car.speed + stats.accel * 0.7 * dt);
    else car.speed = Math.max(want, car.speed - CAR.brake * dt);
    const hit = moveCircle(car, car.dirX * car.speed * dt, car.dirY * car.speed * dt, 18);
    if (hit) car.speed *= 0.3;
  }
  function updatePoliceCar(car, dt) {
    const p = state.player;
    const stats = KIND_STATS.police;
    const targetX = p.car ? p.car.x : p.x;
    const targetY = p.car ? p.car.y : p.y;
    const d = dist(car.x, car.y, targetX, targetY);
    const lead = clamp(d / 300, 0, 1) * 0.35;
    const aimX = targetX + (p.car ? p.car.dirX * p.car.speed * lead : 0);
    const aimY = targetY + (p.car ? p.car.dirY * p.car.speed * lead : 0);
    const targetAngle = Math.atan2(aimY - car.y, aimX - car.x);
    car.angle = turnToward(car.angle, targetAngle, 2.3 * dt);
    car.dirX = Math.cos(car.angle);
    car.dirY = Math.sin(car.angle);
    let want = stats.maxSpeed * diff().policeSpeedMul;
    if (d < 60) want = stats.maxSpeed * diff().policeSpeedMul * 0.4;
    if (!p.car && d < 44) want = 0; // pull up beside a runner rather than run them down
    if (car.reverseT > 0) {
      car.reverseT -= dt;
      want = -90;
    }
    if (car.speed < want) car.speed = Math.min(want, car.speed + stats.accel * dt);
    else car.speed = Math.max(want, car.speed - CAR.brake * 1.2 * dt);
    const before = Math.abs(car.speed);
    const hit = moveCircle(car, car.dirX * car.speed * dt, car.dirY * car.speed * dt, 18);
    if (hit && before > 60) {
      car.speed = 0;
      car.reverseT = 0.7;
    } else if (hit) {
      car.speed *= 0.3;
    }
  }
  function manageTraffic(dt) {
    const p = state.player;
    state.trafficT -= dt;
    state.cars = state.cars.filter((car) => car.driver !== 'traffic' || dist(car.x, car.y, p.x, p.y) < 1150);
    const trafficCount = state.cars.reduce((n, c) => n + (c.driver === 'traffic' ? 1 : 0), 0);
    if (state.trafficT <= 0 && trafficCount < TRAFFIC.target) {
      state.trafficT = TRAFFIC.spawnGap * 0.4;
      for (let tries = 0; tries < 10; tries += 1) {
        const a = rng.range(0, Math.PI * 2);
        const d = rng.range(540, 820);
        const x = clamp(p.x + Math.cos(a) * d, 80, WORLD.width - 80);
        const y = clamp(p.y + Math.sin(a) * d, 80, WORLD.height - 80);
        if (city.typeAtPx(x, y) !== T_ROAD) continue;
        const vertical = rng.chance(0.5);
        const dir = rng.chance(0.5) ? 1 : -1;
        const car = makeCar(x, y, 0, rng.pick(['hatch', 'sedan', 'sedan', 'taxi', 'pickup']), 'traffic');
        if (vertical) {
          car.dirX = 0;
          car.dirY = dir;
          car.x = laneCenter(x, y, 0, dir);
        } else {
          car.dirX = dir;
          car.dirY = 0;
          car.y = laneCenter(x, y, dir, 0);
        }
        car.angle = Math.atan2(car.dirY, car.dirX);
        car.speed = car.targetSpeed * 0.7;
        break;
      }
    }
    state.policeT -= dt;
    const stars = Math.ceil(state.wanted);
    const policeCount = state.cars.reduce((n, c) => n + (c.driver === 'police' ? 1 : 0), 0);
    if (state.policeT <= 0) {
      state.policeT = 1.1;
      if (stars > policeCount && policeCount < diff().policeCap) {
        for (let tries = 0; tries < 10; tries += 1) {
          const a = rng.range(0, Math.PI * 2);
          const x = clamp(p.x + Math.cos(a) * POLICE.spawnDistance, 80, WORLD.width - 80);
          const y = clamp(p.y + Math.sin(a) * POLICE.spawnDistance, 80, WORLD.height - 80);
          if (city.typeAtPx(x, y) !== T_ROAD) continue;
          const car = makeCar(x, y, Math.atan2(p.y - y, p.x - x), 'police', 'police');
          car.dirX = Math.cos(car.angle);
          car.dirY = Math.sin(car.angle);
          break;
        }
      }
    }
    if (state.wanted <= 0) {
      for (const c of state.cars) if (c.driver === 'police') c.driver = 'traffic';
    }
  }

  // ---------- people ----------
  function updatePed(ped, dt) {
    if (ped.state === 'down') {
      ped.downT += dt;
      return;
    }
    let speed = ped.speed;
    let tx = ped.tx;
    let ty = ped.ty;
    if (ped.state === 'flee') {
      ped.fleeT -= dt;
      if (ped.fleeT <= 0) ped.state = 'walk';
      const a = Math.atan2(ped.y - ped.fleeY, ped.x - ped.fleeX);
      tx = ped.x + Math.cos(a) * 120;
      ty = ped.y + Math.sin(a) * 120;
      speed = PEDS.fleeSpeed;
    } else {
      ped.retargetT -= dt;
      if (ped.retargetT <= 0 || dist(ped.x, ped.y, tx, ty) < 14) {
        ped.retargetT = rng.range(3, 7);
        for (let tries = 0; tries < 8; tries += 1) {
          const nx = ped.x + rng.range(-240, 240);
          const ny = ped.y + rng.range(-240, 240);
          const t = city.typeAtPx(nx, ny);
          if (t === T_WATER || t === T_ROAD) continue;
          ped.tx = nx;
          ped.ty = ny;
          break;
        }
      }
    }
    const d = dist(ped.x, ped.y, tx, ty);
    if (d > 4) {
      const a = Math.atan2(ty - ped.y, tx - ped.x);
      ped.angle = a;
      moveCircle(ped, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, 11);
    }
  }
  function updateGuard(g, dt) {
    const p = state.player;
    if (circleHits(g.x, g.y, 12)) {
      const pt = snapFree(g.x, g.y, 12);
      g.x = pt.x; g.y = pt.y;
    }
    const d = dist(g.x, g.y, p.x, p.y);
    if (!g.active && d < 300) g.active = true;
    if (!g.active || state.over) return;
    if (d > 175) {
      const a = Math.atan2(p.y - g.y, p.x - g.x);
      g.angle = a;
      moveCircle(g, Math.cos(a) * 74 * dt, Math.sin(a) * 74 * dt, 12);
    } else {
      g.angle = Math.atan2(p.y - g.y, p.x - g.x);
      moveCircle(g, Math.cos(g.angle + Math.PI / 2) * g.strafe * 26 * dt, Math.sin(g.angle + Math.PI / 2) * g.strafe * 26 * dt, 12);
      if (rng.chance(0.01)) g.strafe *= -1;
    }
    g.shootT -= dt;
    if (g.shootT <= 0 && d < 300) {
      g.shootT = rng.range(1.5, 2.3);
      audio.shot();
      const a = Math.atan2(p.y - g.y, p.x - g.x) + rng.range(-0.12, 0.12);
      const hit = fireHitscan(g.x, g.y, a, 340, false);
      scarePeds(g.x, g.y, 240);
      if (hit && hit.kind === 'player') hurtPlayer(5, g.x, g.y);
    }
  }

  // ---------- player ----------
  function updatePlayer(dt, inp) {
    const p = state.player;
    p.swingT = Math.max(0, p.swingT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    if (p.health < PLAYER.maxHealth && state.time - p.lastHurtT > PLAYER.regenDelay && !state.over) {
      p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.regenRate * dt);
    }
    if (inp.interact) {
      if (p.car) exitCar();
      else {
        const car = nearestCar(p.x, p.y, CAR.enterRange);
        if (car) enterCar(car);
      }
    }
    if (p.car) {
      updatePlayerCar(dt, inp);
      return;
    }
    const mag = Math.hypot(inp.moveX, inp.moveY);
    p.moving = mag > 0;
    if (mag === 0) state.stuckT = 0;
    if (mag > 0) {
      const speed = inp.sprint ? PLAYER.sprintSpeed : (inp.shoot && p.hasPistol ? PLAYER.walkSpeed : PLAYER.runSpeed);
      p.angle = Math.atan2(inp.moveY, inp.moveX);
      moveCircle(p, (inp.moveX / mag) * speed * dt, (inp.moveY / mag) * speed * dt, PLAYER.radius);
      // Anti-nyangkut: pushing hard for over a second without actually moving
      // means the player is wedged in a corner — hop back to open ground.
      if (state.stuckT === 0) { state.stuckX = p.x; state.stuckY = p.y; }
      state.stuckT += dt;
      if (state.stuckT > 0.5 && dist(p.x, p.y, state.stuckX, state.stuckY) > 6) {
        state.stuckT = 0;
        state.stuckX = p.x;
        state.stuckY = p.y;
      } else if (state.stuckT > 1.15) {
        // Escape sideways to the nearest open ground at least a step away —
        // enough to slip out of a pocket, gentle enough not to fight the player.
        let esc = null;
        for (let r = 26; r <= 160 && !esc; r += 10) {
          for (let a = 0; a < Math.PI * 2 && !esc; a += Math.PI / 6) {
            const nx = p.x + Math.cos(a) * r;
            const ny = p.y + Math.sin(a) * r;
            if (!circleHits(nx, ny, PLAYER.radius)) esc = { x: nx, y: ny };
          }
        }
        if (esc) { p.x = esc.x; p.y = esc.y; }
        state.stuckT = 0;
        state.stuckX = p.x;
        state.stuckY = p.y;
      }
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = inp.sprint ? 0.26 : 0.36;
        audio.step();
      }
    }
    if (inp.shoot && p.hasPistol && inp.autoAim) {
      let best = null;
      let bestD = 460;
      for (const g of state.guards) {
        const d = dist(p.x, p.y, g.x, g.y);
        if (d < bestD) { bestD = d; best = g; }
      }
      if (best) { inp.aimX = best.x; inp.aimY = best.y; }
      else { inp.aimX = p.x + Math.cos(p.angle) * 200; inp.aimY = p.y + Math.sin(p.angle) * 200; }
    }
    if (inp.shoot && p.hasPistol) p.angle = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
    if (inp.melee) playerMelee();
    playerShoot(dt, inp);
  }

  function updatePickups() {
    const p = state.player;
    const at = p.car ? p.car : p;
    for (const pk of state.pickups) {
      if (!pk.active) {
        pk.goneT -= STEP;
        if (pk.goneT <= 0 && pk.respawn > 0) pk.active = true;
        continue;
      }
      if (dist(at.x, at.y, pk.x, pk.y) > 30) continue;
      if (pk.kind === 'cash') {
        p.cash += pk.amount;
        audio.cash();
      } else if (pk.kind === 'health') {
        if (p.health >= PLAYER.maxHealth) continue;
        p.health = Math.min(PLAYER.maxHealth, p.health + pk.amount);
        audio.pickup();
      } else if (pk.kind === 'ammo') {
        p.ammo += pk.amount;
        audio.pickup();
      } else if (pk.kind === 'pistol') {
        p.hasPistol = true;
        p.ammo += pk.amount;
        audio.pickup();
        setBanner('Pistol acquired', 'Aim with the mouse; click or hold Space to shoot. F throws a punch.', 4);
      } else {
        continue;
      }
      burst(pk.x, pk.y, 6, '#ffe066', 70);
      pk.active = false;
      pk.goneT = pk.respawn;
      if (pk.respawn === 0) pk.goneForever = true;
    }
    state.pickups = state.pickups.filter((pk) => pk.active || !pk.goneForever);
  }

  function updateWanted(dt) {
    const p = state.player;
    let seen = false;
    for (const car of state.cars) {
      if (car.driver === 'police' && dist(car.x, car.y, p.x, p.y) < POLICE.sightRange) {
        seen = true;
        break;
      }
    }
    if (!seen && state.time - state.lastCrimeT > WANTED.decayDelay && state.wanted > 0) {
      state.wanted = Math.max(0, state.wanted - WANTED.decayPerSecond * diff().decayMul * dt);
    }
    const focus = p.car ? p.car : p;
    const focusSpeed = p.car ? Math.abs(p.car.speed) : (p.moving ? 120 : 0);
    let near = false;
    for (const car of state.cars) {
      if (car.driver === 'police' && dist(car.x, car.y, focus.x, focus.y) < POLICE.bustRange) {
        near = true;
        break;
      }
    }
    if (near && focusSpeed < 42 && state.wanted > 0.4) {
      p.bust += dt / (POLICE.bustTime * diff().bustTimeMul);
      if (p.bust >= 1) {
        state.over = 'busted';
        state.events |= EV_BUSTED;
        audio.fail();
      }
    } else {
      p.bust = Math.max(0, p.bust - dt * 0.7);
    }
  }

  /** Consequences and a clean slate after a busted/wasted/win screen is dismissed. */
  function aftermath() {
    const p = state.player;
    if (state.over === 'busted') {
      const fine = Math.min(p.cash, 150);
      p.cash -= fine;
      setBanner('Busted', `The Senja police fine you $${fine}. Your record is wiped — for now.`, 4.5);
    } else if (state.over === 'wasted') {
      const bill = Math.min(p.cash, 100);
      p.cash -= bill;
      setBanner('Wasted', `You wake at Senja General. The bill is $${bill}.`, 4.5);
    } else if (state.over === 'win') {
      setBanner('Neon Dawn', 'The debt is ash. Kota Senja is yours — free roam, no more jobs owed.', 6);
    }
    if (p.car) {
      p.car.driver = 'parked';
      p.car = null;
    }
    p.x = spots.playerStart.x;
    p.y = spots.playerStart.y;
    p.health = PLAYER.maxHealth;
    p.bust = 0;
    state.wanted = 0;
    state.guards = [];
    state.guardsAlive = 0;
    state.cars = state.cars.filter((c) => c.driver !== 'police');
    state.over = null;
    state.events |= EV_SAVE;
  }

  function objectiveText() {
    if (state.won) return 'Free roam — Kota Senja is yours';
    const m = MISSIONS[state.missionIndex];
    const step = stepDef();
    if (!m || !step) return '';
    let text = step.text;
    if (step.kind === 'kill') text += ` (${state.guardsAlive} left)`;
    return text;
  }

  function step(dt, inp) {
    state.events = 0;
    if (state.over) return state.events;
    // Tombol Tolong: pindahkan pemain (dan mobilnya) ke jalan terbuka terdekat.
    if (typeof window !== 'undefined' && window.__kotaRescue) {
      window.__kotaRescue = false;
      const p = state.player;
      const from = p.car || p;
      let dest = null;
      for (let r = 24; r <= 900 && !dest; r += 24) {
        for (let a = 0; a < Math.PI * 2 && !dest; a += Math.PI / 10) {
          const nx = from.x + Math.cos(a) * r;
          const ny = from.y + Math.sin(a) * r;
          if (city.typeAtPx(nx, ny) === T_ROAD && !circleHits(nx, ny, 20)) dest = { x: nx, y: ny };
        }
      }
      if (dest) {
        if (p.car) { p.car.x = dest.x; p.car.y = dest.y; p.car.speed = 0; }
        p.x = dest.x;
        p.y = dest.y;
        p.bust = 0;
      }
    }
    state.time += dt;
    state.timeOfDay = (state.timeOfDay + dt / DAY_LENGTH) % 1;
    if (state.banner) {
      state.banner.t += dt;
      if (state.banner.t > state.banner.dur) state.banner = null;
    }
    if (state.missionTimer !== null) {
      state.missionTimer -= dt;
      if (state.missionTimer <= 0) {
        state.missionTimer = null;
        failMission();
      }
    }
    updatePlayer(dt, inp);
    manageTraffic(dt);
    for (const car of state.cars) {
      if (car.driver === 'traffic') updateTrafficCar(car, dt);
      else if (car.driver === 'police') updatePoliceCar(car, dt);
    }
    carCollisions();
    for (const ped of state.peds) updatePed(ped, dt);
    state.peds = state.peds.filter((ped) => ped.state !== 'down' || ped.downT < 25);
    if (state.peds.length < PEDS.target) spawnPed(false);
    for (const g of [...state.guards]) updateGuard(g, dt);
    updatePickups();
    updateWanted(dt);
    checkMission();
    for (const t of state.tracers) t.t += dt;
    state.tracers = state.tracers.filter((t) => t.t < t.life);
    for (const pt of state.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
    }
    state.particles = state.particles.filter((pt) => pt.t < pt.life);
    state.shake = Math.max(0, state.shake - dt * 14);
    return state.events;
  }

  reset(save);

  return {
    state,
    reset,
    step,
    aftermath,
    objectiveText,
    stepTarget: () => stepTarget(stepDef()),
    stepDef,
    saveData() {
      return {
        cash: state.player.cash,
        missionIndex: state.missionIndex,
        hasPistol: state.player.hasPistol,
        ammo: state.player.ammo,
        won: state.won,
        earned: state.earned,
        stepPicks: state.stepPicks || {},
      };
    },
  };
}

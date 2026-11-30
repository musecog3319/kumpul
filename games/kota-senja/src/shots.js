// The screenshot scenes behind ?shot=start|foot|drive|chase. Each one builds a fresh world
// from the scene's seed and plays the real rules forward with scripted inputs, so the frame
// is what actual play looks like and the same seed always gives the same frame.
import { STEP } from './config.js?v=10';
import { laneCenter } from './city.js?v=10';
import { IDLE_INPUT } from './input.js?v=10';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js?v=10';

function run(world, seconds, inputFor) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, inputFor(i * STEP));
    if (world.state.over) break;
  }
}

/** Walk the player toward a point with plain proportional steering. */
function walkToward(world, tx, ty) {
  const p = world.state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const mag = Math.hypot(dx, dy) || 1;
  return { ...IDLE_INPUT, moveX: dx / mag, moveY: dy / mag, aimX: tx, aimY: ty };
}

function stageStart(world) {
  // Ambient title: the city lives behind the menu for a few seconds.
  run(world, 4, () => IDLE_INPUT);
  return { screen: SCREEN_TITLE };
}

function stageFoot(world) {
  // On foot on the pier promenade, walking the mission-1 route toward the docks parcel
  // with the HUD live: open ground, so the walk is all real movement, no wall-hugging.
  const p = world.state.player;
  const docks = world.state.city.spots.docks;
  p.x = docks.x - 640;
  p.y = docks.y;
  run(world, 3.4, () => walkToward(world, docks.x, docks.y));
  return { screen: SCREEN_PLAY };
}

/**
 * Put the player in a car already sitting in the eastbound lane of the market's south
 * road, engine off: the scenes then drive it the way the traffic does, by lane following.
 */
function carOnRoad(world) {
  const state = world.state;
  const p = state.player;
  let car = null;
  for (const c of state.cars) {
    if (c.driver === 'parked' && c !== state.missionCar) {
      car = c;
      break;
    }
  }
  if (!car) return null;
  car.x = p.x;
  car.y = laneCenter(p.x, 990, 1, 0);
  car.angle = 0;
  car.dirX = 1;
  car.dirY = 0;
  car.speed = 0;
  p.x = car.x + 24;
  p.y = car.y;
  world.step(STEP, { ...IDLE_INPUT, interact: true });
  return state.player.car;
}

/** One step of lane-following driving: steer to the lane point ahead, pull out around
 *  anything blocking the lane instead of queueing behind it forever. */
function driveInput(world) {
  const car = world.state.player.car;
  if (!car) return IDLE_INPUT;
  let blocked = false;
  for (const other of world.state.cars) {
    if (other === car) continue;
    const ahead = (other.x - car.x) * car.dirX + (other.y - car.y) * car.dirY;
    const side = Math.abs((other.x - car.x) * car.dirY - (other.y - car.y) * car.dirX);
    if (ahead > 0 && ahead < 84 && side < 26) blocked = true;
  }
  const pass = blocked ? -36 : 0; // swing wide to the left of the lane and go around
  let tx;
  let ty;
  if (Math.abs(car.dirX) > Math.abs(car.dirY)) {
    tx = car.x + car.dirX * 200;
    ty = laneCenter(car.x, car.y, car.dirX, 0) + pass * Math.sign(car.dirX);
  } else {
    tx = laneCenter(car.x, car.y, 0, car.dirY) - pass * Math.sign(car.dirY);
    ty = car.y + car.dirY * 200;
  }
  let diff = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
  return { ...IDLE_INPUT, throttle: 1, steer, aimX: tx, aimY: ty };
}

/**
 * The lane-following driver plus an unstuck reflex: cross traffic can deadlock an
 * intersection nose-to-nose, so if the car barely moves while throttling for half a
 * second it backs out briefly and goes again — the way a player would.
 */
function makeDriver(world) {
  let reverseT = 0;
  let anchor = null;
  let anchorT = 0;
  return () => {
    const car = world.state.player.car;
    if (!car) return IDLE_INPUT;
    if (reverseT > 0) {
      reverseT -= STEP;
      return { ...IDLE_INPUT, throttle: -1, aimX: car.x, aimY: car.y };
    }
    // Stuck means the car barely changed position over the last half second, whatever
    // its speedometer says: nose-to-nose cars keep their speed while going nowhere.
    if (!anchor) {
      anchor = { x: car.x, y: car.y };
      anchorT = world.state.time;
    } else if (world.state.time - anchorT >= 0.5) {
      if (Math.hypot(car.x - anchor.x, car.y - anchor.y) < 9) reverseT = 0.45;
      anchor = { x: car.x, y: car.y };
      anchorT = world.state.time;
    }
    return driveInput(world);
  };
}

function stageDrive(world) {
  const car = carOnRoad(world);
  if (car) {
    // A quiet cruise: the theft went unseen, so the slate stays clean for the whole run.
    const drive = makeDriver(world);
    run(world, 5.6, () => {
      world.state.wanted = 0;
      world.state.lastCrimeT = -99;
      return drive();
    });
  }
  return { screen: SCREEN_PLAY };
}

function stageChase(world) {
  const car = carOnRoad(world);
  const state = world.state;
  if (car) {
    const drive = makeDriver(world);
    run(world, 1, () => drive());
    // Three stars, sirens behind: a hot run down the avenue, police closing in. The
    // heat is held at exactly three stars so the frame reads as a chase, not an arrest.
    run(world, 4.4, () => {
      state.wanted = 3;
      state.lastCrimeT = state.time;
      if (car.hp < 60) car.hp = 60;
      return drive();
    });
    // Make sure at least one patrol car is in the frame for the shot.
    const p = state.player;
    const anyNear = state.cars.some((c) => c.driver === 'police' && Math.hypot(c.x - p.x, c.y - p.y) < 520);
    if (!anyNear) {
      const cop = state.cars.find((c) => c.driver === 'police');
      if (cop && p.car) {
        cop.x = p.car.x - p.car.dirX * 250 - p.car.dirY * 40;
        cop.y = p.car.y - p.car.dirY * 250 + p.car.dirX * 40;
        cop.angle = p.car.angle;
        cop.dirX = p.car.dirX;
        cop.dirY = p.car.dirY;
        cop.speed = Math.abs(p.car.speed);
      }
    }
  }
  return { screen: SCREEN_PLAY };
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  if (name === 'foot') return stageFoot(world);
  if (name === 'drive') return stageDrive(world);
  if (name === 'chase') return stageChase(world);
  return stageStart(world);
}

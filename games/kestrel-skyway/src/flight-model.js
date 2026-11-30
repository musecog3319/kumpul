// flight-model.js — the Kestrel's state and the simple physics that
// move it: throttle against drag, bank into turns, pitch into climbs,
// stalls when slow, and the rules that call a touchdown a landing or a
// crash.

import { HOME_RUNWAY, DESTINATION_RUNWAY, onRunway } from './runway.js';

export const ROTATE_SPEED = 17; // m/s where the nose can lift
export const STALL_SPEED = 14;

export function makePlane() {
  return {
    x: 0, // metres sideways from the course centreline
    altitude: 0, // metres above the ground
    distance: -620, // metres along the course (z)
    speed: 0, // m/s
    throttle: 0, // 0..1
    bank: 0, // -1..1, negative banks left
    pitch: 0, // -1..1, positive climbs
    climbRate: 0,
    heading: 0, // degrees, wanders slightly with bank for the compass
    fuel: 100,
    wind: 0,
    airborne: false,
    gearDown: true,
  };
}

// windAt returns the sideways wind in m/s at the plane's altitude and
// moment: a slow swell plus a quicker gust that bites harder up high.
export function windAt(plane, time) {
  const gust = Math.sin(time * 1.7) * Math.sin(time * 0.43 + 1.3);
  const heightFactor = 0.5 + Math.min(plane.altitude, 300) / 300;
  return (Math.sin(time * 0.35) * 3.2 + gust * 3.4) * heightFactor;
}

// stepFlight advances the plane by dt seconds under the pilot's input.
// events is a scratch object the caller reads for one-frame happenings
// (liftoff, touchdown verdicts) — verdicts themselves are decided by
// judgeTouchdown so the model stays about motion.
export function stepFlight(plane, input, dt, time = 0) {
  plane.throttle = clamp(plane.throttle + input.throttleDelta() * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  const steer = input.steerX();
  const pitchAsk = input.pitchInput();
  plane.bank += (steer * 0.95 - plane.bank) * Math.min(1, dt * 4.5);
  plane.pitch += (pitchAsk - plane.pitch) * Math.min(1, dt * 3.5);

  // Engine thrust fights drag; climbing trades speed away, diving
  // buys it back.
  const thrust = plane.throttle * 21;
  const drag = plane.speed * plane.speed * 0.006 + plane.speed * 0.12;
  let accel = thrust - drag - plane.climbRate * 0.55;
  if (!plane.airborne) accel = thrust - plane.speed * 0.25; // rolling friction
  plane.speed = Math.max(0, plane.speed + accel * dt);

  plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.8));
  plane.wind = windAt(plane, time);

  if (!plane.airborne) {
    plane.distance += plane.speed * dt;
    plane.x += steer * plane.speed * 0.22 * dt;
    plane.climbRate = 0;
    // Liftoff: enough speed and a pull on the stick.
    if (plane.speed > ROTATE_SPEED && plane.pitch > 0.25) {
      plane.airborne = true;
      plane.altitude = 0.5;
    }
    return;
  }

  // In the air: bank curves the flight path sideways, pitch sets the
  // climb, and slow flight sinks toward a stall. The wind leans on the
  // airframe the whole time, so holding a line is real work.
  const turnRate = Math.sin(plane.bank) * Math.min(plane.speed, 40) * 0.55;
  plane.x += (turnRate + plane.wind) * dt;
  plane.heading = (360 + Math.round(plane.bank * 14)) % 360;

  let climb = plane.pitch * plane.speed * 0.34;
  climb -= Math.max(0, (STALL_SPEED + 3 - plane.speed)) * 0.9; // stall sink
  climb -= 1.1; // the Kestrel always settles a little without pitch
  plane.climbRate = climb;
  plane.altitude += climb * dt;
  plane.distance += plane.speed * dt;

  if (plane.altitude <= 0) {
    plane.altitude = 0;
    plane.airborne = false;
  }
}

// judgeTouchdown is called on the frame the plane returns to the
// ground and returns 'landed' or a crash reason string.
export function judgeTouchdown(plane) {
  const onDestination = onRunway(DESTINATION_RUNWAY, plane.x, plane.distance);
  const onHome = onRunway(HOME_RUNWAY, plane.x, plane.distance);
  if (!onDestination && !onHome) return 'Down in the fields — the Kestrel needed a runway.';
  if (plane.climbRate < -7.5) return 'Too steep a descent — the gear collapsed.';
  if (plane.speed > 40) return 'Too fast on touchdown — she ran out of strip.';
  if (onHome && plane.distance < 400) return 'Back on the home strip — that was a circuit, not the course.';
  return 'landed';
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

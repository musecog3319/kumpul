// camera.js — the chase camera and the world-to-screen projection.
//
// The world is measured in metres: x runs left/right, y is altitude and
// z is distance along the course. The camera hovers just behind and a
// little above the aircraft, looking straight down the course, so the
// projection is a plain perspective divide around the horizon line.

export const VIEW = {
  width: 1280,
  height: 720,
  focal: 660, // pixels of focal length: bigger means a narrower lens
};

export function makeCamera(plane, pitchInput) {
  return {
    x: plane.x,
    y: plane.altitude + 9,
    z: plane.distance - 26,
    // Pitching the nose up or down slides the horizon a little, which is
    // what sells the climb and the dive from a chase seat.
    horizon: VIEW.height * 0.44 - pitchInput * 46,
  };
}

// projectPoint returns {x, y, scale} in screen pixels, or null when the
// point sits behind the camera.
export function projectPoint(cam, wx, wy, wz) {
  const dz = wz - cam.z;
  if (dz < 2) return null;
  const scale = VIEW.focal / dz;
  return {
    x: VIEW.width / 2 + (wx - cam.x) * scale,
    y: cam.horizon - (wy - cam.y) * scale,
    scale,
  };
}

// groundScreenY is the screen row where the ground plane (y = 0) sits at
// a given distance ahead of the camera.
export function groundScreenY(cam, dz) {
  return cam.horizon + cam.y * (VIEW.focal / Math.max(dz, 2));
}

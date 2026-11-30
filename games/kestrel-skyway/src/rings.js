// rings.js — the slalom course of glowing gates the pilot must thread.
//
// Eight rings hang along the course at varied heights and sideways
// offsets. A ring scores when the aircraft crosses its plane close to
// its centre; a dead-centre pass pays a bonus. Rings already judged are
// tinted green (threaded) or rusty red (missed) so the pilot — and the
// screenshots — can read the run at a glance.

import { projectPoint } from './camera.js';

export const RING_RADIUS = 26;

export function makeCourse() {
  const layout = [
    { x: 0, y: 90, z: 1000 },
    { x: -90, y: 140, z: 1900 },
    { x: 110, y: 80, z: 2800 },
    { x: -140, y: 190, z: 3700 },
    { x: 60, y: 120, z: 4600 },
    { x: -40, y: 210, z: 5500 },
    { x: 130, y: 100, z: 6400 },
    { x: -70, y: 150, z: 7300 },
  ];
  return layout.map((r, i) => ({ ...r, index: i, judged: false, threaded: false, centred: false }));
}

// judgeRingAtCrossing scores a ring the moment the aircraft's distance
// passes the ring's plane. Returns the points won (0 for a miss).
export function judgeRingAtCrossing(ring, plane) {
  ring.judged = true;
  const dx = plane.x - ring.x;
  const dy = plane.altitude - ring.y;
  const gap = Math.hypot(dx, dy);
  if (gap <= RING_RADIUS) {
    ring.threaded = true;
    ring.centred = gap <= RING_RADIUS * 0.45;
    return ring.centred ? 150 : 100;
  }
  return 0;
}

// drawRings paints the course far to near, skipping rings far behind.
export function drawRings(ctx, cam, rings, time) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i];
    const dz = ring.z - cam.z;
    if (dz < 6 || dz > 2900) continue;
    const p = projectPoint(cam, ring.x, ring.y, ring.z);
    if (!p) continue;
    const radiusPx = RING_RADIUS * p.scale;
    if (radiusPx < 3) continue;

    let stroke = '#ffd23e';
    if (ring.judged) stroke = ring.threaded ? '#57e389' : '#c2543a';
    const pulse = ring.judged ? 0 : 0.12 * Math.sin(time * 3 + ring.index);

    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2, radiusPx * 0.13);
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 16 + pulse * 30;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radiusPx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 210, 62, 0.10)';
    if (ring.judged && ring.threaded) ctx.fillStyle = 'rgba(87, 227, 137, 0.12)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    // A small beacon on top marks the gate against the sky.
    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.arc(p.x, p.y - radiusPx, Math.max(2, radiusPx * 0.09), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// nextRing returns the first ring not yet judged, or null when the
// course is done and the runway is the only thing left to find.
export function nextRing(rings) {
  return rings.find((r) => !r.judged) ?? null;
}

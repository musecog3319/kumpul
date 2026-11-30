// runway.js — the two strips of tarmac: home field for take-off and the
// destination strip at the far end of the course.
//
// A runway is just a long grey quad on the ground plane with a dashed
// centreline, threshold bars and edge lights, all projected through the
// same camera as the terrain so it sits naturally in the world.

import { projectPoint } from './camera.js';

export const HOME_RUNWAY = { x: 0, halfWidth: 15, zStart: -800, zEnd: 500 };
export const DESTINATION_RUNWAY = { x: 0, halfWidth: 15, zStart: 8200, zEnd: 9500 };

// onRunway says whether a ground position rests on a given strip.
export function onRunway(runway, x, z) {
  return Math.abs(x - runway.x) <= runway.halfWidth && z >= runway.zStart && z <= runway.zEnd;
}

function groundQuad(ctx, cam, x0, x1, z0, z1, colour) {
  const a = projectPoint(cam, x0, 0, z0);
  const b = projectPoint(cam, x1, 0, z0);
  const c = projectPoint(cam, x1, 0, z1);
  const d = projectPoint(cam, x0, 0, z1);
  if (!a || !b || !c || !d) return false;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
  return true;
}

// drawRunway paints one strip: slab, centreline dashes, threshold bars
// at the near end and rows of edge lights.
export function drawRunway(ctx, cam, runway) {
  if (runway.zEnd - cam.z < 4 || runway.zStart - cam.z > 2900) return;
  const x0 = runway.x - runway.halfWidth;
  const x1 = runway.x + runway.halfWidth;
  const zNear = Math.max(runway.zStart, cam.z + 4);
  groundQuad(ctx, cam, x0, x1, zNear, runway.zEnd, '#4a4f55');

  // Centreline dashes every 60 m.
  ctx.fillStyle = '#f5f2e8';
  for (let z = runway.zStart + 30; z < runway.zEnd - 20; z += 60) {
    groundQuad(ctx, cam, runway.x - 0.8, runway.x + 0.8, z, z + 26, '#f5f2e8');
  }
  // Threshold bars across the first 24 m.
  for (let bx = -12; bx <= 12; bx += 6) {
    groundQuad(ctx, cam, runway.x + bx - 1.6, runway.x + bx + 1.6, runway.zStart + 4, runway.zStart + 24, '#f5f2e8');
  }
  // Edge lights.
  ctx.fillStyle = '#ffe9a3';
  for (let z = runway.zStart + 10; z < runway.zEnd; z += 90) {
    for (const side of [-1, 1]) {
      const p = projectPoint(cam, runway.x + side * (runway.halfWidth + 2), 0, z);
      if (!p) continue;
      const r = Math.max(1, 1.6 * p.scale);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawAllRunways(ctx, cam) {
  drawRunway(ctx, cam, DESTINATION_RUNWAY);
  drawRunway(ctx, cam, HOME_RUNWAY);
}

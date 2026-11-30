// terrain.js — the land the course flies over, all drawn from code.
//
// The ground is a perspective strip field: each frame the visible ground
// is walked in distance bands, far to near, and every band is cut into
// world-sized cells whose colour comes from terrainColorAt. That one
// function is the whole map: sea to the west behind a curving coastline,
// a sand beach, patchwork fields, a winding river and one small town.
// On top of the strips sit billboard trees, houses and clouds, placed by
// a deterministic hash so the world is the same on every flight.

import { VIEW, projectPoint, groundScreenY } from './camera.js';

// Deterministic 2D hash -> 0..1, so scenery never flickers between runs.
export function hash2(a, b) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function coastlineX(z) {
  return -200 + 70 * Math.sin(z * 0.0011) + 30 * Math.sin(z * 0.00023 + 1.7);
}

export function riverX(z) {
  return 300 + 130 * Math.sin(z * 0.0006 + 2.0) + 40 * Math.sin(z * 0.0017);
}

const FIELD_SHADES = ['#7cab42', '#8fbc4a', '#c9b458', '#6f9e38', '#a7c256', '#d3c06a', '#5f9434'];
const TOWN_SHADES = ['#b8a894', '#a89880', '#c4b49c', '#9c8b74'];

// terrainColorAt names the ground colour for a world cell.
export function terrainColorAt(x, z) {
  const coast = coastlineX(z);
  if (x < coast - 26) {
    // Coarse cells for open water so the distance bands do not stripe.
    return hash2(Math.floor(x / 160), Math.floor(z / 200)) > 0.5 ? '#2e6fb7' : '#2a66ab';
  }
  if (x < coast + 26) return '#e3d29b'; // beach
  const river = riverX(z);
  if (Math.abs(x - river) < 24) return '#3f8fd2';
  if (z > 5000 && z < 6600 && x > 60 && x < 460) {
    return TOWN_SHADES[Math.floor(hash2(Math.floor(x / 60), Math.floor(z / 60)) * TOWN_SHADES.length)];
  }
  const cell = Math.floor(x / 100) + Math.floor(z / 100);
  const pick = Math.floor(hash2(Math.floor(x / 100), Math.floor(z / 100)) * FIELD_SHADES.length);
  return FIELD_SHADES[(pick + (cell % 2)) % FIELD_SHADES.length];
}

export function drawSkyAndMountains(ctx, cam, time) {
  // The gradient backs the whole canvas, so no stale pixel can survive
  // in the seam between sky and ground.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#3f74b8');
  sky.addColorStop(0.35, '#79a6d2');
  sky.addColorStop(0.55, '#cfe4f7');
  sky.addColorStop(0.56, '#87a94e');
  sky.addColorStop(1, '#87a94e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Sun, high to the east.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(VIEW.width * 0.8, cam.horizon - 190, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 243, 176, 0.35)';
  ctx.beginPath();
  ctx.arc(VIEW.width * 0.8, cam.horizon - 190, 58, 0, Math.PI * 2);
  ctx.fill();

  // Two mountain ridges on the horizon, drifting slowly against the
  // camera's sideways movement for a touch of parallax.
  drawRidge(ctx, cam, -0.012, cam.horizon + 3, 64, '#5d7ea6', 0.0);
  drawRidge(ctx, cam, -0.03, cam.horizon + 3, 40, '#47678c', 2.4);
}

function drawRidge(ctx, cam, parallax, baseY, height, colour, phase) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const shift = cam.x * parallax;
  for (let sx = 0; sx <= VIEW.width; sx += 32) {
    const wx = sx * 0.02 + shift + phase * 40;
    const peak = Math.abs(Math.sin(wx * 0.9)) * height + Math.sin(wx * 2.7) * height * 0.22;
    ctx.lineTo(sx, baseY - peak);
  }
  ctx.lineTo(VIEW.width, baseY);
  ctx.closePath();
  ctx.fill();
}

// drawGround paints the strip field from the horizon to the bottom of
// the view (the instrument band is drawn over the lowest part later).
// A base wash goes down first, then every cell is drawn as its true
// projected quad so no seam can open between bands.
export function drawGround(ctx, cam) {
  ctx.fillStyle = '#87a94e';
  ctx.fillRect(0, cam.horizon, VIEW.width, VIEW.height - cam.horizon);
  const bands = 42;
  const near = 6;
  const far = 2800;
  for (let i = bands - 1; i >= 0; i--) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    const dz0 = near * Math.pow(far / near, t0);
    const dz1 = near * Math.pow(far / near, t1);
    const yFar = groundScreenY(cam, dz0);
    if (yFar > VIEW.height + 40) continue;
    const zMid = cam.z + (dz0 + dz1) / 2;
    const cell = dz0 > 900 ? 120 : dz0 > 320 ? 80 : 50;
    const halfView = (VIEW.width / 2 / VIEW.focal) * dz1 + cell * 2;
    const xFrom = Math.floor((cam.x - halfView) / cell) * cell;
    const xTo = cam.x + halfView;
    for (let x = xFrom; x < xTo; x += cell) {
      const a = projectPoint(cam, x, 0, cam.z + dz0);
      const b = projectPoint(cam, x + cell, 0, cam.z + dz0);
      const c = projectPoint(cam, x + cell, 0, cam.z + dz1);
      const d = projectPoint(cam, x, 0, cam.z + dz1);
      if (!a || !b || !c || !d) continue;
      ctx.fillStyle = terrainColorAt(x + cell / 2, zMid);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// --- Billboard scenery -------------------------------------------------

const scenery = [];
(function plantScenery() {
  for (let z = -500; z < 10200; z += 65) {
    const r = hash2(z, 7);
    if (r < 0.45) continue;
    const x = -800 + hash2(z, 13) * 1600;
    if (x < coastlineX(z) + 40) continue; // no trees in the sea
    if (Math.abs(x) < 34 && ((z > -800 && z < 500) || (z > 8000 && z < 9600))) continue; // runways stay clear
    scenery.push({ kind: 'tree', x, z, s: 0.8 + hash2(z, 21) * 0.9 });
  }
  for (let gx = 90; gx < 440; gx += 58) {
    for (let gz = 5060; gz < 6540; gz += 58) {
      if (hash2(gx, gz) < 0.3) continue;
      scenery.push({ kind: 'house', x: gx + hash2(gz, gx) * 18, z: gz + hash2(gx, gz + 9) * 18, s: 0.9 + hash2(gx + gz, 3) * 0.5 });
    }
  }
  for (let i = 0; i < 42; i++) {
    scenery.push({
      kind: 'cloud',
      x: -1000 + hash2(i, 31) * 2000,
      y: 280 + hash2(i, 41) * 150,
      z: -400 + hash2(i, 51) * 10800,
      s: 0.7 + hash2(i, 61) * 1.1,
    });
  }
  scenery.sort((p, q) => q.z - p.z);
})();

// drawScenery paints every billboard whose distance falls in the view,
// farthest first so nearer ones overlap correctly, then the bird
// flocks that cross the sky on their own slow patrol.
export function drawScenery(ctx, cam, time = 0) {
  for (const item of scenery) {
    const dz = item.z - cam.z;
    if (dz < 4 || dz > 2900) continue;
    if (item.kind === 'cloud') drawCloud(ctx, cam, item);
    else if (item.kind === 'tree') drawTree(ctx, cam, item);
    else drawHouse(ctx, cam, item);
  }
  drawBirdFlocks(ctx, cam, time);
}

// Three flocks, each a loose V of five birds, cross the course at their
// own height; their wings beat on a shared clock with a per-bird lag.
const FLOCKS = [
  { z: 2400, y: 205, speed: 13, phase: 0 },
  { z: 5300, y: 165, speed: 17, phase: 500 },
  { z: 8600, y: 225, speed: 11, phase: 1000 },
];

function drawBirdFlocks(ctx, cam, time) {
  ctx.strokeStyle = 'rgba(30, 38, 48, 0.85)';
  ctx.lineWidth = 2;
  for (const flock of FLOCKS) {
    const dz = flock.z - cam.z;
    if (dz < 10 || dz > 2900) continue;
    const headX = -850 + ((time * flock.speed + flock.phase) % 1700);
    for (let b = 0; b < 5; b++) {
      const bx = headX + (b % 2 === 0 ? 1 : -1) * Math.ceil(b / 2) * 16;
      const by = flock.y + Math.ceil(b / 2) * 7;
      const p = projectPoint(cam, bx, by, flock.z + Math.ceil(b / 2) * 10);
      if (!p) continue;
      const w = Math.max(3, 11 * p.scale);
      const flap = Math.sin(time * 9 + b * 0.9) * w * 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + flap);
      ctx.quadraticCurveTo(p.x - w * 0.4, p.y - Math.abs(flap) * 0.6, p.x, p.y);
      ctx.quadraticCurveTo(p.x + w * 0.4, p.y - Math.abs(flap) * 0.6, p.x + w, p.y + flap);
      ctx.stroke();
    }
  }
}

function drawCloud(ctx, cam, item) {
  const p = projectPoint(cam, item.x, item.y, item.z);
  if (!p) return;
  const w = 120 * item.s * Math.min(p.scale, 1.15);
  const h = w * 0.32;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
  ctx.ellipse(p.x - w * 0.28, p.y + h * 0.1, w * 0.3, h * 0.38, 0, 0, Math.PI * 2);
  ctx.ellipse(p.x + w * 0.3, p.y + h * 0.08, w * 0.32, h * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, cam, item) {
  const p = projectPoint(cam, item.x, 0, item.z);
  if (!p) return;
  const h = 15 * item.s * p.scale;
  if (h < 2) return;
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(p.x - h * 0.05, p.y - h * 0.35, h * 0.1, h * 0.35);
  ctx.fillStyle = '#2f6b2f';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h);
  ctx.lineTo(p.x - h * 0.34, p.y - h * 0.3);
  ctx.lineTo(p.x + h * 0.34, p.y - h * 0.3);
  ctx.closePath();
  ctx.fill();
}

function drawHouse(ctx, cam, item) {
  const p = projectPoint(cam, item.x, 0, item.z);
  if (!p) return;
  const w = 26 * item.s * p.scale;
  const h = 15 * item.s * p.scale;
  if (w < 3) return;
  ctx.fillStyle = '#e8ddc8';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = '#a34a3a';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h * 1.5);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath();
  ctx.fill();
}

// The Pendopo Senja: a pavilion courtyard at sunset, drawn fresh every
// frame from plain canvas shapes — gradient sky, a low sun, temple
// silhouettes on the horizon, the pavilion roof over the duelling
// ground, swaying lanterns and a stone floor. Nothing here touches the
// fight; it only has to stay quiet behind the fighters.

import { VIEW_WIDTH, VIEW_HEIGHT, FLOOR_Y } from './config.js';

function drawSky(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, '#2d1b4e');
  sky.addColorStop(0.45, '#7a2d5e');
  sky.addColorStop(0.78, '#d95d43');
  sky.addColorStop(1, '#f2a65a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, FLOOR_Y);

  // The sun, low and huge, with two cloud bands across its face.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(480, 356, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(217,93,67,0.55)';
  ctx.fillRect(372, 322, 216, 9);
  ctx.fillRect(380, 344, 200, 6);
}

function drawHorizon(ctx) {
  ctx.fillStyle = '#3a2140';
  // Temple silhouettes: stepped towers left and right of the sun.
  for (const [baseX, scale] of [[86, 1], [196, 0.62], [742, 0.8], [838, 1.1]]) {
    const w = 54 * scale;
    const h = 118 * scale;
    ctx.fillRect(baseX - w / 2, FLOOR_Y - h, w, h);
    ctx.fillRect(baseX - w * 0.36, FLOOR_Y - h - 14 * scale, w * 0.72, 14 * scale);
    ctx.fillRect(baseX - w * 0.2, FLOOR_Y - h - 26 * scale, w * 0.4, 12 * scale);
    ctx.beginPath();
    ctx.moveTo(baseX - w * 0.14, FLOOR_Y - h - 26 * scale);
    ctx.lineTo(baseX, FLOOR_Y - h - 44 * scale);
    ctx.lineTo(baseX + w * 0.14, FLOOR_Y - h - 26 * scale);
    ctx.closePath();
    ctx.fill();
  }
  // A tree line along the whole horizon.
  ctx.fillRect(0, FLOOR_Y - 16, VIEW_WIDTH, 16);
  for (let x = 8; x < VIEW_WIDTH; x += 34) {
    ctx.beginPath();
    ctx.arc(x, FLOOR_Y - 16, 13, Math.PI, 0);
    ctx.fill();
  }
}

function drawPavilion(ctx, t) {
  // Roof: a wide dark trapezoid held by two posts at the stage edges.
  ctx.fillStyle = '#241430';
  ctx.beginPath();
  ctx.moveTo(28, 96);
  ctx.lineTo(480, 26);
  ctx.lineTo(932, 96);
  ctx.lineTo(872, 96);
  ctx.lineTo(480, 44);
  ctx.lineTo(88, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(52, 96, 14, FLOOR_Y - 96);
  ctx.fillRect(894, 96, 14, FLOOR_Y - 96);
  // Roof ridge ornament.
  ctx.fillStyle = '#f2a65a';
  ctx.beginPath();
  ctx.arc(480, 30, 5, 0, Math.PI * 2);
  ctx.fill();

  // Hanging lanterns, swaying gently out of phase with each other.
  for (const [lx, phase] of [[170, 0], [330, 1.7], [630, 3.1], [790, 0.8]]) {
    const sway = Math.sin(t / 46 + phase) * 5;
    ctx.strokeStyle = 'rgba(20,10,24,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, 88);
    ctx.lineTo(lx + sway, 118);
    ctx.stroke();
    const glow = ctx.createRadialGradient(lx + sway, 128, 2, lx + sway, 128, 26);
    glow.addColorStop(0, 'rgba(255,196,96,0.85)');
    glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx + sway - 26, 102, 52, 52);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(lx + sway, 128, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a2d1d';
    ctx.fillRect(lx + sway - 5, 118, 10, 3);
    ctx.fillRect(lx + sway - 5, 138, 10, 3);
  }
}

function drawFloor(ctx) {
  const floor = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_HEIGHT);
  floor.addColorStop(0, '#5b3a4a');
  floor.addColorStop(1, '#2c1a2e');
  ctx.fillStyle = floor;
  ctx.fillRect(0, FLOOR_Y, VIEW_WIDTH, VIEW_HEIGHT - FLOOR_Y);
  // Stone seams running to a vanishing point under the sun.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (const y of [FLOOR_Y + 22, FLOOR_Y + 48, FLOOR_Y + 78]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_WIDTH, y);
    ctx.stroke();
  }
  for (let i = -6; i <= 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(480 + i * 34, FLOOR_Y);
    ctx.lineTo(480 + i * 118, VIEW_HEIGHT);
    ctx.stroke();
  }
  // The duelling line, painted gold on the stones.
  ctx.strokeStyle = 'rgba(242,166,90,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, FLOOR_Y + 4);
  ctx.lineTo(914, FLOOR_Y + 4);
  ctx.stroke();
}

export function drawStage(ctx, t) {
  drawSky(ctx, t);
  drawHorizon(ctx);
  drawFloor(ctx);
  drawPavilion(ctx, t);
}

export function drawFighterShadow(ctx, fighter) {
  const width = fighter.def.bodyWidth * (fighter.grounded ? 1.15 : 0.7);
  ctx.fillStyle = 'rgba(10,4,14,0.4)';
  ctx.beginPath();
  ctx.ellipse(fighter.x, FLOOR_Y + 10, width, 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

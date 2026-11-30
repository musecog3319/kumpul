// instruments.js — everything the pilot reads: the top HUD strip with
// altitude, speed and heading in big numerals, and the lit cockpit band
// along the bottom holding an artificial horizon, an altimeter, an
// airspeed dial, a compass, and throttle / fuel bars.

import { VIEW } from './camera.js';

const BAND_TOP = 588;

export function drawHud(ctx, plane, game) {
  ctx.save();
  // Translucent panel across the top.
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, 64);

  ctx.textBaseline = 'middle';
  drawReadout(ctx, 28, 'ALT', `${Math.max(0, Math.round(plane.altitude))} m`);
  drawReadout(ctx, 218, 'SPD', `${Math.round(plane.speed * 3.6)} km/h`);
  drawReadout(ctx, 428, 'HDG', `${String(plane.heading).padStart(3, '0')}°`);

  // Score and course progress on the right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px Verdana, sans-serif';
  ctx.fillText(`SCORE ${game.score}`, VIEW.width - 28, 33);
  ctx.fillStyle = '#dfe7ef';
  ctx.font = '15px Verdana, sans-serif';
  const ringText = game.phase === 'flight' || game.phase === 'takeoff'
    ? `RING ${Math.min(game.ringsDone + 1, 8)} / 8`
    : 'RUNWAY AHEAD';
  ctx.fillText(ringText, VIEW.width - 240, 33);

  // Centre message (instructions, warnings, verdicts).
  if (game.message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = game.messageColour || '#ffffff';
    ctx.font = 'bold 26px Verdana, sans-serif';
    ctx.fillText(game.message, VIEW.width / 2, 96);
  }
  ctx.restore();
}

function drawReadout(ctx, x, label, value) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd0ff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText(label, x, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Verdana, sans-serif';
  ctx.fillText(value, x, 44);
}

export function drawCockpitBand(ctx, plane, time) {
  ctx.save();
  // The band itself: dark panel with a lit top edge.
  const grad = ctx.createLinearGradient(0, BAND_TOP, 0, VIEW.height);
  grad.addColorStop(0, '#232a33');
  grad.addColorStop(1, '#12161c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, BAND_TOP, VIEW.width, VIEW.height - BAND_TOP);
  ctx.fillStyle = '#3f4c5c';
  ctx.fillRect(0, BAND_TOP, VIEW.width, 3);

  const cy = BAND_TOP + 66;
  drawArtificialHorizon(ctx, 120, cy, plane);
  drawAltimeter(ctx, 262, cy, plane.altitude);
  drawAirspeed(ctx, 404, cy, plane.speed * 3.6);
  drawCompass(ctx, 546, cy, plane.heading);
  drawBars(ctx, 660, BAND_TOP + 22, plane);
  drawStatusLights(ctx, 980, BAND_TOP + 22, plane, time);
  drawWindSock(ctx, 1150, BAND_TOP + 58, plane);
  ctx.restore();
}

// drawWindSock shows the sideways wind as an arrow: direction is where
// the wind pushes, length and colour grow with its strength.
function drawWindSock(ctx, cx, cy, plane) {
  const wind = plane.wind || 0;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fd0ff';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('WIND', cx, cy - 26);
  const len = Math.max(-46, Math.min(46, wind * 9));
  ctx.strokeStyle = Math.abs(wind) > 3.5 ? '#ffb03a' : '#57e389';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - len, cy);
  ctx.lineTo(cx + len, cy);
  ctx.stroke();
  if (Math.abs(len) > 4) {
    const dir = Math.sign(len);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(cx + len + dir * 8, cy);
    ctx.lineTo(cx + len - dir * 2, cy - 5);
    ctx.lineTo(cx + len - dir * 2, cy + 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe7ef';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText(`${Math.abs(wind).toFixed(1)} m/s`, cx, cy + 22);
}

// drawMinimap is the little course chart in the top-right corner: the
// two runways as grey bars, the rings as dots that turn green once
// threaded, and the aircraft as a white triangle on its track.
export function drawMinimap(ctx, plane, rings) {
  const x0 = 1152;
  const y0 = 76;
  const w = 112;
  const h = 196;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#3f4c5c';
  ctx.strokeRect(x0, y0, w, h);
  const mapX = (wx) => x0 + w / 2 + (wx / 260) * (w / 2);
  const mapY = (wz) => y0 + h - ((wz + 800) / 10600) * h;

  ctx.fillStyle = '#8a929c';
  ctx.fillRect(mapX(-15), mapY(500), mapX(15) - mapX(-15), Math.max(3, mapY(-800) - mapY(500)));
  ctx.fillRect(mapX(-15), mapY(9500), mapX(15) - mapX(-15), Math.max(3, mapY(8200) - mapY(9500)));

  for (const ring of rings) {
    ctx.fillStyle = !ring.judged ? '#ffd23e' : ring.threaded ? '#57e389' : '#c2543a';
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const px = mapX(plane.x);
  const py = mapY(plane.distance);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(px, py - 6);
  ctx.lineTo(px - 4.5, py + 5);
  ctx.lineTo(px + 4.5, py + 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8fd0ff';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COURSE', x0 + w / 2, y0 + 12);
  ctx.restore();
}

function gaugeShell(ctx, cx, cy, r, label) {
  ctx.fillStyle = '#0b0f14';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a6b7d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8fd0ff';
  ctx.font = 'bold 10px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy - r + 13);
}

function needle(ctx, cx, cy, angle, len, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
  ctx.stroke();
}

function drawArtificialHorizon(ctx, cx, cy, plane) {
  const r = 46;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.55);
  const pitchPx = plane.climbRate * 1.6;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a6b42';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r, pitchPx - 1, r * 2, 2);
  ctx.restore();
  gaugeShell(ctx, cx, cy, r, 'HORIZON');
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx - 6, cy);
  ctx.lineTo(cx, cy + 5);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx + 22, cy);
  ctx.stroke();
}

function drawAltimeter(ctx, cx, cy, altitude) {
  gaugeShell(ctx, cx, cy, 46, 'ALT x100m');
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI * 0.75 + i * (Math.PI * 1.5 / 10);
    ctx.fillStyle = '#dfe7ef';
    ctx.font = '10px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i), cx + Math.cos(a) * 34, cy + Math.sin(a) * 34 + 3);
  }
  const a = -Math.PI * 0.75 + ((altitude / 100) % 10) * (Math.PI * 1.5 / 10);
  needle(ctx, cx, cy, a, 36, '#ffd23e');
}

function drawAirspeed(ctx, cx, cy, kmh) {
  gaugeShell(ctx, cx, cy, 46, 'SPEED km/h');
  // Green arc of the safe band, red beyond 190.
  ctx.strokeStyle = '#57e389';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, Math.PI * 0.8, Math.PI * 1.55);
  ctx.stroke();
  ctx.strokeStyle = '#e3574d';
  ctx.beginPath();
  ctx.arc(cx, cy, 40, -Math.PI * 0.18, Math.PI * 0.05);
  ctx.stroke();
  const frac = Math.min(kmh / 220, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  needle(ctx, cx, cy, a, 36, '#ffffff');
  ctx.fillStyle = '#dfe7ef';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(kmh)), cx, cy + 22);
}

function drawCompass(ctx, cx, cy, heading) {
  gaugeShell(ctx, cx, cy, 46, 'COMPASS');
  ctx.fillStyle = '#dfe7ef';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  const marks = ['N', 'E', 'S', 'W'];
  for (let i = 0; i < 4; i++) {
    const deg = i * 90 - heading;
    const a = (deg - 90) * Math.PI / 180;
    ctx.fillText(marks[i], cx + Math.cos(a) * 33, cy + Math.sin(a) * 33 + 4);
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 40);
  ctx.lineTo(cx - 5, cy - 30);
  ctx.lineTo(cx + 5, cy - 30);
  ctx.closePath();
  ctx.fill();
}

function drawBars(ctx, x, y, plane) {
  bar(ctx, x, y, 'THROTTLE', plane.throttle, '#ffb03a');
  bar(ctx, x, y + 44, 'FUEL', plane.fuel / 100, plane.fuel < 25 ? '#e3574d' : '#57e389');
}

function bar(ctx, x, y, label, frac, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd0ff';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText(label, x, y + 6);
  ctx.fillStyle = '#0b0f14';
  ctx.fillRect(x + 74, y - 6, 190, 14);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 76, y - 4, 186 * Math.max(0, Math.min(1, frac)), 10);
  ctx.strokeStyle = '#5a6b7d';
  ctx.strokeRect(x + 74, y - 6, 190, 14);
}

function drawStatusLights(ctx, x, y, plane, time) {
  const lights = [
    { label: 'GEAR', on: plane.altitude < 60, colour: '#57e389' },
    { label: 'STALL', on: plane.airborne && plane.speed < 15, colour: '#e3574d' },
    { label: 'LOW FUEL', on: plane.fuel < 25, colour: '#ffb03a' },
  ];
  ctx.textAlign = 'left';
  lights.forEach((light, i) => {
    const ly = y + i * 34;
    const blink = light.label === 'STALL' && Math.sin(time * 10) < 0;
    ctx.fillStyle = light.on && !blink ? light.colour : '#26303b';
    ctx.beginPath();
    ctx.arc(x + 8, ly + 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe7ef';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillText(light.label, x + 24, ly + 9);
  });
}

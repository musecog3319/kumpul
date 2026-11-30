// aircraft.js — the Kestrel, drawn from the chase seat with canvas paths.
//
// Rear three-quarter view: a broad main wing, a tapered fuselage, twin
// tail fins and a spinning propeller disc. The whole drawing rotates by
// the bank angle and slides a little against the turn, so steering reads
// instantly. A soft ellipse shadow is painted on the ground far below by
// the terrain pass order — here we only draw the machine itself.

export function drawAircraft(ctx, plane, time) {
  const cx = 640 + plane.bank * -36;
  const cy = 452 + plane.pitch * -26 + Math.sin(time * 2.1) * 1.6;
  const bankTilt = plane.bank * 0.55;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bankTilt);
  const s = 1.0;
  ctx.scale(s, s);

  // Main wing.
  ctx.fillStyle = '#c8372d';
  roundRectPath(ctx, -118, 6, 236, 20, 9);
  ctx.fill();
  ctx.fillStyle = '#e8e4da';
  roundRectPath(ctx, -118, 12, 236, 6, 3);
  ctx.fill();

  // Tailplane.
  ctx.fillStyle = '#c8372d';
  roundRectPath(ctx, -52, -58, 104, 13, 6);
  ctx.fill();

  // Fuselage, tail post rising to the tailplane, nose dropping away.
  const body = ctx.createLinearGradient(0, -70, 0, 44);
  body.addColorStop(0, '#f2efe8');
  body.addColorStop(0.55, '#d9d4c8');
  body.addColorStop(1, '#b9b2a2');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, -64);
  ctx.lineTo(13, -64);
  ctx.lineTo(19, 6);
  ctx.lineTo(26, 30);
  ctx.lineTo(18, 46);
  ctx.lineTo(-18, 46);
  ctx.lineTo(-26, 30);
  ctx.lineTo(-19, 6);
  ctx.closePath();
  ctx.fill();

  // Twin tail fins.
  ctx.fillStyle = '#c8372d';
  roundRectPath(ctx, -50, -84, 11, 30, 4);
  ctx.fill();
  roundRectPath(ctx, 39, -84, 11, 30, 4);
  ctx.fill();

  // Cockpit canopy.
  const glass = ctx.createLinearGradient(0, -34, 0, 4);
  glass.addColorStop(0, '#bfe3ff');
  glass.addColorStop(1, '#4d7ba6');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -14, 15, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(-5, -22, 5, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Propeller: a blurred disc plus two blade streaks that spin with the
  // throttle, sitting at the nose below the fuselage's front.
  const spin = time * (14 + plane.throttle * 46);
  ctx.save();
  ctx.translate(0, 52);
  ctx.fillStyle = 'rgba(40, 40, 40, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 30, 30, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(Math.cos(spin) * -42, Math.sin(spin) * 6);
  ctx.lineTo(Math.cos(spin) * 42, Math.sin(spin) * -6);
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Navigation lights: red port, green starboard, white tail.
  ctx.fillStyle = '#ff4040';
  ctx.beginPath(); ctx.arc(-118, 16, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#40ff70';
  ctx.beginPath(); ctx.arc(118, 16, 4, 0, Math.PI * 2); ctx.fill();

  ctx.restore();

  // Speed streaks when the Kestrel is moving fast.
  if (plane.speed > 34 && plane.altitude > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const y = 380 + i * 42 + Math.sin(time * 9 + i) * 4;
      const x = 120 + ((time * 700 + i * 260) % 1040);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 46, y);
      ctx.stroke();
    }
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

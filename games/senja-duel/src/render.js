// Drawing the fighters and the fight furniture: two silhouettes built
// from canvas shapes — Laras tall and lean with her spear, Bara broad
// with his hammer — plus the health bars, round pips, timer and
// announcer banners the judge reads the match from.

import { VIEW_WIDTH, FLOOR_Y } from './config.js';

// How far a weapon is extended, 0 (held) to 1 (fully thrown), across an
// attack's startup, active and recovery frames.
function attackExtension(fighter) {
  if (fighter.state !== 'attack' || !fighter.move) return 0;
  const { startup, active, recovery } = fighter.move;
  const t = fighter.stateT;
  if (t < startup) return -0.35 * (t / startup); // wind back first
  if (t < startup + active) return 1;
  const done = (t - startup - active) / recovery;
  return 1 - done;
}

function drawLaras(ctx, f, t) {
  const ext = attackExtension(f);
  const bob = f.state === 'idle' && f.grounded ? Math.sin(t / 18) * 2 : 0;
  const hipY = f.y - 58 + bob;
  const shoulderY = f.y - 104 + bob;
  const lean = f.state === 'hit' ? -10 : f.state === 'attack' ? 6 * ext : 0;
  ctx.lineCap = 'round';

  // Legs: a lunging stance, scissoring as she walks.
  const stride = f.grounded ? Math.sin(f.walkPhase) * 10 : 6;
  ctx.strokeStyle = '#123f3c';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + (14 + stride) * f.facing, hipY + 30);
  ctx.lineTo(f.x + (20 + stride) * f.facing, f.y);
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + (-12 - stride) * f.facing, hipY + 30);
  ctx.lineTo(f.x + (-18 - stride) * f.facing, f.y);
  ctx.stroke();

  // Torso: a teal tunic leaning into her strikes.
  ctx.strokeStyle = f.flashT > 0 ? '#eafffb' : f.def.colour;
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + lean * f.facing, shoulderY);
  ctx.stroke();
  // Sash.
  ctx.strokeStyle = '#f2a65a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(f.x - 7 * f.facing, hipY - 12);
  ctx.lineTo(f.x + 8 * f.facing, hipY - 26);
  ctx.stroke();

  // Head and ponytail.
  const headX = f.x + lean * f.facing + 2 * f.facing;
  const headY = shoulderY - 14;
  ctx.fillStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
  ctx.beginPath();
  ctx.arc(headX, headY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = f.def.hair;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(headX - 4 * f.facing, headY - 6);
  ctx.quadraticCurveTo(headX - 16 * f.facing, headY + 2, headX - 13 * f.facing, headY + 18 + Math.sin(t / 9) * 2);
  ctx.stroke();

  // Arms and spear. The spear is her reach: at full extension its tip
  // is exactly where strikeBox() says the hit lands.
  const handX = f.x + lean * f.facing + 12 * f.facing;
  const handY = shoulderY + 16;
  ctx.strokeStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(f.x + lean * f.facing, shoulderY + 4);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  const heavy = f.moveKind === 'heavy';
  const guarding = f.state === 'blockstun' || f.blockingNow;
  const spearLen = heavy ? 96 + 66 * Math.max(0, ext) : 78 + 54 * Math.max(0, ext);
  const spearY = heavy && ext > 0.4 ? handY + 26 : handY - 4 + (ext < 0 ? 6 : 0);
  const tipX = handX + spearLen * f.facing;
  const tipY = guarding ? spearY - 30 : spearY; // a guard holds the spear up, crossed
  ctx.strokeStyle = '#8a6b46';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(handX - 30 * f.facing, spearY + (heavy ? 4 : 8));
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.fillStyle = '#dfe8ee';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - 14 * f.facing, tipY - 5);
  ctx.lineTo(tipX - 14 * f.facing, tipY + 5);
  ctx.closePath();
  ctx.fill();
  if (heavy && f.state === 'attack' && ext > 0.3) {
    // The sweep leaves a pale arc at ankle height.
    ctx.strokeStyle = 'rgba(190,255,246,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 8, 128, f.facing > 0 ? -0.25 : Math.PI - 0.5, f.facing > 0 ? 0.5 : Math.PI + 0.25, f.facing < 0);
    ctx.stroke();
  }
}

function drawBara(ctx, f, t) {
  const ext = attackExtension(f);
  const bob = f.state === 'idle' && f.grounded ? Math.sin(t / 22 + 2) * 1.6 : 0;
  const hipY = f.y - 52 + bob;
  const shoulderY = f.y - 94 + bob;
  const lean = f.state === 'hit' ? -9 : f.state === 'attack' && f.moveKind === 'light' ? 7 * ext : 0;
  ctx.lineCap = 'round';

  // Legs: a planted, wide stance; short steps when he walks.
  const stride = f.grounded ? Math.sin(f.walkPhase) * 7 : 4;
  ctx.strokeStyle = '#3d1c14';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + (16 + stride) * f.facing, hipY + 26);
  ctx.lineTo(f.x + (22 + stride) * f.facing, f.y);
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + (-14 - stride) * f.facing, hipY + 26);
  ctx.lineTo(f.x + (-20 - stride) * f.facing, f.y);
  ctx.stroke();

  // Torso: broad and barrel-chested, wrapped in crimson.
  ctx.strokeStyle = f.flashT > 0 ? '#fff2ec' : f.def.colour;
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(f.x, hipY);
  ctx.lineTo(f.x + lean * f.facing, shoulderY);
  ctx.stroke();
  // Belt.
  ctx.strokeStyle = '#2b2b33';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(f.x - 9 * f.facing, hipY - 4);
  ctx.lineTo(f.x + 10 * f.facing, hipY - 6);
  ctx.stroke();

  // Head with a horned headband.
  const headX = f.x + lean * f.facing + 2 * f.facing;
  const headY = shoulderY - 13;
  ctx.fillStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
  ctx.beginPath();
  ctx.arc(headX, headY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2a65a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(headX - 10 * f.facing, headY - 4);
  ctx.lineTo(headX + 10 * f.facing, headY - 4);
  ctx.moveTo(headX - 10 * f.facing, headY - 4);
  ctx.quadraticCurveTo(headX - 16 * f.facing, headY - 12, headX - 13 * f.facing, headY - 17);
  ctx.moveTo(headX + 10 * f.facing, headY - 4);
  ctx.quadraticCurveTo(headX + 16 * f.facing, headY - 12, headX + 13 * f.facing, headY - 17);
  ctx.stroke();

  const shoulderX = f.x + lean * f.facing;
  if (f.moveKind === 'light' && f.state === 'attack') {
    // The jab: a bare fist thrown straight, hammer lowered.
    const fistX = shoulderX + (26 + 42 * Math.max(0, ext)) * f.facing;
    ctx.strokeStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + 8);
    ctx.lineTo(fistX, shoulderY + 12);
    ctx.stroke();
    ctx.fillStyle = f.def.skin;
    ctx.beginPath();
    ctx.arc(fistX + 4 * f.facing, shoulderY + 12, 7, 0, Math.PI * 2);
    ctx.fill();
    drawHammer(ctx, shoulderX - 8 * f.facing, shoulderY + 20, f.facing, 0.9, f);
  } else if (f.moveKind === 'heavy' && f.state === 'attack') {
    // Gebug Bumi: the hammer rises behind his head in the wind-up and
    // crashes down in front when the move turns active.
    const angle = ext < 0 ? -2.2 : ext >= 1 ? 1.85 : -2.2 + (ext + 0.35) * 3.0;
    drawHammer(ctx, shoulderX + 6 * f.facing, shoulderY + 2, f.facing, angle, f);
    ctx.strokeStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + 6);
    ctx.lineTo(shoulderX + 10 * f.facing, shoulderY - 2);
    ctx.stroke();
  } else {
    // At rest the hammer rides on his shoulder.
    drawHammer(ctx, shoulderX + 4 * f.facing, shoulderY + 4, f.facing, -0.5, f);
    ctx.strokeStyle = f.flashT > 0 ? '#ffffff' : f.def.skin;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY + 6);
    ctx.lineTo(shoulderX + 8 * f.facing, shoulderY + 2);
    ctx.stroke();
  }
}

function drawHammer(ctx, gripX, gripY, facing, angle, f) {
  const len = 52;
  const endX = gripX + Math.sin(angle) * len * facing;
  const endY = gripY - Math.cos(angle) * len;
  ctx.strokeStyle = '#6e4a2f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(gripX, gripY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.save();
  ctx.translate(endX, endY);
  ctx.rotate(angle * facing * 0.6);
  ctx.fillStyle = f.flashT > 0 ? '#ffffff' : '#4a4a55';
  ctx.fillRect(-16, -9, 32, 18);
  ctx.fillStyle = '#2e2e36';
  ctx.fillRect(-16, -9, 7, 18);
  ctx.fillRect(9, -9, 7, 18);
  ctx.restore();
}

function drawKoFighter(ctx, f) {
  // Down and done: body flat on the stones, weapon beside it, a slow
  // ring of stars where the last blow landed.
  ctx.save();
  ctx.translate(f.x, f.y - 10);
  ctx.fillStyle = f.def.dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = f.def.skin;
  ctx.beginPath();
  ctx.arc(-58 * f.facing, -4, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dfe8ee';
  ctx.lineWidth = 2;
  for (const [sx, sy] of [[-66, -16], [-50, -18], [-58, -8]]) {
    ctx.beginPath();
    ctx.moveTo(sx * f.facing - 3, sy - 3);
    ctx.lineTo(sx * f.facing + 3, sy + 3);
    ctx.moveTo(sx * f.facing + 3, sy - 3);
    ctx.lineTo(sx * f.facing - 3, sy + 3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWinPose(ctx, f, t) {
  if (f.def.weapon === 'spear') drawLaras(ctx, f, t);
  else drawBara(ctx, f, t);
  // Weapon raised to the sunset.
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3;
  const topY = f.y - f.def.bodyHeight - 34 + Math.sin(t / 12) * 3;
  ctx.beginPath();
  ctx.moveTo(f.x + 16 * f.facing, f.y - 90);
  ctx.lineTo(f.x + 22 * f.facing, topY);
  ctx.stroke();
}

export function drawFighter(ctx, f, t) {
  if (f.dead) {
    drawKoFighter(ctx, f);
    return;
  }
  if (f.state === 'win') {
    drawWinPose(ctx, f, t);
    return;
  }
  if (f.def.weapon === 'spear') drawLaras(ctx, f, t);
  else drawBara(ctx, f, t);
  if (f.state === 'blockstun' || (f.blockingNow && f.grounded)) {
    // A pale guard arc in front of a blocking fighter.
    ctx.strokeStyle = 'rgba(190,230,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(f.x + (f.def.bodyWidth / 2 + 12) * f.facing, f.y - f.def.bodyHeight / 2, 34, -1.1, 1.1, f.facing < 0);
    ctx.stroke();
  }
}

export function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    const life = s.life / s.maxLife;
    if (s.kind === 'block') ctx.strokeStyle = `rgba(170,220,255,${life})`;
    else if (s.kind === 'heavy') ctx.strokeStyle = `rgba(255,170,60,${life})`;
    else ctx.strokeStyle = `rgba(255,240,180,${life})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 3, s.y - s.vy * 3);
    ctx.stroke();
  }
}

function healthBar(ctx, f, x, y, w, mirror) {
  const ratio = Math.max(0, f.health / f.def.health);
  const ghost = Math.max(0, f.ghostHealth / f.def.health);
  ctx.fillStyle = 'rgba(10,6,16,0.72)';
  ctx.fillRect(x - 4, y - 4, w + 8, 30);
  ctx.fillStyle = '#3a1626';
  ctx.fillRect(x, y, w, 16);
  const gx = mirror ? x + w * (1 - ghost) : x;
  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(gx, y, w * ghost, 16);
  const hx = mirror ? x + w * (1 - ratio) : x;
  ctx.fillStyle = f.def.colour;
  ctx.fillRect(hx, y, w * ratio, 16);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = mirror ? 'right' : 'left';
  ctx.fillText(f.def.name, mirror ? x + w : x, y + 36);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,240,230,0.75)';
  ctx.fillText(f.def.title, mirror ? x + w : x, y + 50);
  // Round pips beside the name.
  for (let i = 0; i < 2; i += 1) {
    const px = mirror ? x + w - 8 - i * 18 : x + 8 + i * 18;
    ctx.beginPath();
    ctx.arc(px, y - 12, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < f.roundsWon ? '#ffd98a' : 'rgba(255,217,138,0.25)';
    ctx.fill();
  }
}

export function drawHud(ctx, fighters, secondsLeft, roundNumber) {
  healthBar(ctx, fighters[0], 28, 20, 372, false);
  healthBar(ctx, fighters[1], VIEW_WIDTH - 400, 20, 372, true);
  // The clock in its diamond at the top centre.
  ctx.save();
  ctx.translate(VIEW_WIDTH / 2, 40);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(10,6,16,0.8)';
  ctx.fillRect(-24, -24, 48, 48);
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-24, -24, 48, 48);
  ctx.restore();
  ctx.fillStyle = secondsLeft <= 10 ? '#ff7a5c' : '#f5f0e6';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(secondsLeft))), VIEW_WIDTH / 2, 49);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,240,230,0.7)';
  ctx.fillText(`RONDE ${roundNumber}`, VIEW_WIDTH / 2, 82);
}

export function drawBanner(ctx, big, small) {
  ctx.fillStyle = 'rgba(12,5,18,0.55)';
  ctx.fillRect(0, 196, VIEW_WIDTH, 118);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(big, VIEW_WIDTH / 2, 252);
  if (small) {
    ctx.fillStyle = '#f5f0e6';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(small, VIEW_WIDTH / 2, 288);
  }
}

export function drawControlsFooter(ctx, fighters) {
  ctx.fillStyle = 'rgba(10,6,16,0.55)';
  ctx.fillRect(0, 506, VIEW_WIDTH, 34);
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,240,230,0.85)';
  ctx.textAlign = 'left';
  ctx.fillText(`${fighters[0].def.name}: ${fighters[0].def.keysLabel}`, 16, 528);
  ctx.textAlign = 'right';
  ctx.fillText(`${fighters[1].def.name}: ${fighters[1].def.keysLabel}`, VIEW_WIDTH - 16, 528);
}

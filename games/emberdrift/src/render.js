// Emberdrift's renderer: everything the player sees, drawn on one canvas in
// field coordinates. The grove at night, the glowing keeper, nectar orbs, frost
// wisps, the HUD, and the title / wave / win / lose screens.

import { FIELD, ORB, PALETTE, PLAYER, WAVES } from './config.js';
import { PHASE_LOST, PHASE_PLAY, PHASE_WON } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function glowCircle(ctx, x, y, radius, colour) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

function drawBackground(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyBottom);
  sky.addColorStop(1, PALETTE.ground);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Moon and its halo, top right.
  glowCircle(ctx, 1090, 120, 190, 'rgba(190,225,255,0.20)');
  ctx.fillStyle = '#e8f4ff';
  ctx.beginPath();
  ctx.arc(1090, 120, 44, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,190,220,0.35)';
  ctx.beginPath();
  ctx.arc(1074, 108, 9, 0, TAU);
  ctx.arc(1106, 138, 6, 0, TAU);
  ctx.fill();

  // The grove floor: a soft lit clearing in the middle.
  glowCircle(ctx, FIELD.width / 2, FIELD.height / 2 + 60, 560, 'rgba(64,200,160,0.13)');

  // Fern silhouettes along the bottom edge.
  ctx.fillStyle = 'rgba(6,24,26,0.85)';
  for (let x = -20; x < FIELD.width + 20; x += 46) {
    const height = 44 + ((x * 37) % 29);
    ctx.beginPath();
    ctx.moveTo(x, FIELD.height);
    ctx.quadraticCurveTo(x + 12, FIELD.height - height, x + 24, FIELD.height - height - 14);
    ctx.quadraticCurveTo(x + 34, FIELD.height - height * 0.5, x + 44, FIELD.height);
    ctx.closePath();
    ctx.fill();
  }
  // Tree trunks at the sides.
  ctx.fillStyle = 'rgba(5,18,24,0.9)';
  ctx.fillRect(0, 0, 26, FIELD.height);
  ctx.fillRect(FIELD.width - 26, 0, 26, FIELD.height);
  // Canopy blobs on the trunks, one path each (a shared path would fill the gaps).
  for (const [cx, cy, radius] of [[13, 210, 44], [FIELD.width - 13, 330, 52], [13, 560, 38]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fill();
  }

  // Ambient fireflies.
  for (const fly of state.fireflies) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(fly.phase * 2));
    ctx.fillStyle = `rgba(190,255,170,${0.5 * twinkle})`;
    ctx.beginPath();
    ctx.arc(fly.x, fly.y, 2.2, 0, TAU);
    ctx.fill();
  }
}

function drawOrb(ctx, orb) {
  const pulse = 1 + Math.sin(orb.pulse) * 0.12;
  glowCircle(ctx, orb.x, orb.y, 40 * pulse, 'rgba(95,242,208,0.35)');
  ctx.fillStyle = PALETTE.nectar;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius * pulse, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.nectarCore;
  ctx.beginPath();
  ctx.arc(orb.x - 4, orb.y - 5, orb.radius * 0.42, 0, TAU);
  ctx.fill();
}

function drawSunbloom(ctx, bloom) {
  const pulse = 1 + Math.sin(bloom.pulse) * 0.08;
  glowCircle(ctx, bloom.x, bloom.y, 120 * pulse, 'rgba(255,217,77,0.40)');
  ctx.save();
  ctx.translate(bloom.x, bloom.y);
  ctx.rotate(Math.sin(bloom.pulse * 0.6) * 0.2);
  ctx.fillStyle = '#ff9d3c';
  for (let petal = 0; petal < 8; petal += 1) {
    ctx.rotate(TAU / 8);
    ctx.beginPath();
    ctx.ellipse(0, -bloom.radius * 1.05 * pulse, 8.5, bloom.radius * 0.72 * pulse, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.sunbloom;
  ctx.beginPath();
  ctx.arc(0, 0, bloom.radius * 0.78 * pulse, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff6bf';
  ctx.beginPath();
  ctx.arc(0, 0, bloom.radius * 0.36 * pulse, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawWisp(ctx, wisp, time) {
  glowCircle(ctx, wisp.x, wisp.y, 52, 'rgba(157,123,255,0.30)');
  const sway = Math.sin(wisp.wobble * 1.7) * 3;
  ctx.fillStyle = PALETTE.wisp;
  ctx.beginPath();
  ctx.arc(wisp.x, wisp.y - 4, wisp.radius, Math.PI, 0);
  // Wavy ghost hem.
  const hemY = wisp.y + wisp.radius - 6;
  ctx.lineTo(wisp.x + wisp.radius, hemY);
  for (let step = 0; step < 4; step += 1) {
    const x = wisp.x + wisp.radius - ((step + 0.5) * (wisp.radius * 2)) / 4;
    ctx.quadraticCurveTo(x, hemY + 10 + sway, x - wisp.radius / 4, hemY);
  }
  ctx.closePath();
  ctx.fill();
  // Eyes: pale and fixed on the keeper.
  ctx.fillStyle = '#efe9ff';
  ctx.beginPath();
  ctx.arc(wisp.x - 7, wisp.y - 6, 3.6, 0, TAU);
  ctx.arc(wisp.x + 7, wisp.y - 6, 3.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.wispDark;
  ctx.beginPath();
  ctx.arc(wisp.x - 7, wisp.y - 5, 1.8, 0, TAU);
  ctx.arc(wisp.x + 7, wisp.y - 5, 1.8, 0, TAU);
  ctx.fill();
  void time;
}

function drawKeeper(ctx, state) {
  const player = state.player;
  const blink = player.invulnerableSeconds > 0 && player.dashSeconds <= 0 && Math.floor(state.time * 14) % 2 === 0;
  glowCircle(ctx, player.x, player.y, 64, 'rgba(255,179,71,0.38)');
  const flap = Math.sin(state.time * 22) * 0.5;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(Math.atan2(player.facing.y, player.facing.x) * 0.18);
  // Wings.
  ctx.fillStyle = blink ? 'rgba(255,123,84,0.35)' : PALETTE.emberWing;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.85 + flap * 0.35));
    ctx.beginPath();
    ctx.ellipse(side * 15, -6, 17, 8, side * 0.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // Body: a plump ember moth.
  ctx.fillStyle = blink ? 'rgba(255,179,71,0.4)' : PALETTE.ember;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 16, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.emberCore;
  ctx.beginPath();
  ctx.ellipse(0, -3, 7, 9, 0, 0, TAU);
  ctx.fill();
  // Antennae with lit tips.
  ctx.strokeStyle = '#7a4416';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -13);
    ctx.quadraticCurveTo(side * 10, -22, side * 15, -20);
    ctx.stroke();
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath();
    ctx.arc(side * 15, -20, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * alpha + 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTexts(ctx, state) {
  ctx.textAlign = 'center';
  ctx.font = '700 21px "Trebuchet MS", Verdana, sans-serif';
  for (const text of state.texts) {
    ctx.globalAlpha = Math.min(1, text.life * 1.6);
    ctx.fillStyle = text.colour;
    ctx.fillText(text.text, text.x, text.y);
  }
  ctx.globalAlpha = 1;
}

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.15, 1.15);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-11, -4, -5, -13, 0, -6);
  ctx.bezierCurveTo(5, -13, 11, -4, 0, 6);
  ctx.closePath();
  ctx.fillStyle = filled ? PALETTE.heart : 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, state, muted) {
  const player = state.player;
  // Top-left panel: hearts and score.
  ctx.fillStyle = 'rgba(5,20,28,0.55)';
  roundRect(ctx, 18, 16, 300, 58, 14);
  ctx.fill();
  for (let heart = 0; heart < PLAYER.hearts; heart += 1) {
    drawHeart(ctx, 48 + heart * 34, 46, heart < player.hearts);
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 25px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${state.score}`, 158, 54);
  ctx.font = '600 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('SCORE', 158, 32);

  // Top-centre: wave and bloom progress.
  const wave = WAVES[state.waveIndex];
  ctx.fillStyle = 'rgba(5,20,28,0.55)';
  roundRect(ctx, 440, 16, 400, 58, 14);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  const waveLabel = state.sunbloom ? 'The Sunbloom is awake!' : `Wave ${state.waveIndex + 1} of ${WAVES.length} — bloom ${Math.min(state.bloom, wave.bloom)}/${wave.bloom}`;
  ctx.fillText(waveLabel, 640, 38);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, 470, 48, 340, 12, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.nectar;
  const fill = state.sunbloom ? 1 : Math.min(1, state.bloom / wave.bloom);
  if (fill > 0) {
    roundRect(ctx, 470, 48, 340 * fill, 12, 6);
    ctx.fill();
  }

  // Top-right: combo and dash readiness.
  ctx.fillStyle = 'rgba(5,20,28,0.55)';
  roundRect(ctx, 962, 16, 300, 58, 14);
  ctx.fill();
  ctx.textAlign = 'right';
  if (player.combo > 1) {
    ctx.fillStyle = '#ffb347';
    ctx.font = '800 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`Combo x${player.combo}`, 1244, 54);
  } else {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '600 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Collect fast for a combo', 1244, 51);
  }
  // Dash meter under the panel.
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, 962, 82, 300, 9, 5);
  ctx.fill();
  const dashFill = player.dashCooldown <= 0 ? 1 : 1 - player.dashCooldown / 1.5;
  ctx.fillStyle = dashFill >= 1 ? '#ffd94d' : 'rgba(255,217,77,0.45)';
  if (dashFill > 0) {
    roundRect(ctx, 962, 82, 300 * dashFill, 9, 5);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '600 12px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(dashFill >= 1 ? 'DASH READY (Space)' : 'dash charging…', 1244, 108);
  if (muted) {
    ctx.fillText('muted (M)', 1244, 128);
  }
}

function centredText(ctx, text, y, font, colour) {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = 'center';
  ctx.fillText(text, FIELD.width / 2, y);
}

function drawBanner(ctx, state) {
  if (state.bannerSeconds <= 0 || state.phase !== PHASE_PLAY) return;
  const alpha = Math.min(1, state.bannerSeconds / 0.5);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(5,20,28,0.66)';
  roundRect(ctx, 340, 116, 600, 54, 16);
  ctx.fill();
  centredText(ctx, state.banner, 151, '700 24px "Trebuchet MS", Verdana, sans-serif', '#ffe98a');
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, state) {
  drawScene(ctx, state);
  ctx.fillStyle = 'rgba(4,14,22,0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  centredText(ctx, 'EMBERDRIFT', 268, '900 96px "Trebuchet MS", Verdana, sans-serif', '#ffb347');
  centredText(ctx, 'Keeper of the Night Grove', 322, '600 30px "Trebuchet MS", Verdana, sans-serif', '#a7ffe9');
  centredText(ctx, 'Gather nectar through five frost-bitten waves and wake the Sunbloom.', 402, '400 22px "Trebuchet MS", Verdana, sans-serif', PALETTE.text);
  centredText(ctx, 'Move: WASD / arrows or hold the mouse    Dash: Space (dash through a wisp to burn it)', 448, '400 20px "Trebuchet MS", Verdana, sans-serif', PALETTE.textDim);
  centredText(ctx, 'Three hearts. Quick collects build your combo. Do not let the wisps touch you.', 482, '400 20px "Trebuchet MS", Verdana, sans-serif', PALETTE.textDim);
  // Start pill.
  const pulse = 1 + Math.sin(state.time * 3.2) * 0.03;
  ctx.save();
  ctx.translate(FIELD.width / 2, 566);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff7b54';
  roundRect(ctx, -170, -32, 340, 64, 32);
  ctx.fill();
  ctx.fillStyle = '#fff6ea';
  ctx.font = '800 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press Enter or click to play', 0, 9);
  ctx.restore();
}

function drawEndPanel(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(30,24,4,0.62)' : 'rgba(10,6,20,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  centredText(ctx, won ? 'THE SUNBLOOM BLOOMS' : 'THE GROVE GOES DARK', 240, '900 58px "Trebuchet MS", Verdana, sans-serif', won ? '#ffd94d' : '#9d7bff');
  centredText(ctx, won ? 'Dawn returns to the grove. The keeper drifts home, glowing.' : 'The frost wisps snuff the last ember… this time.', 296, '400 22px "Trebuchet MS", Verdana, sans-serif', PALETTE.text);
  ctx.fillStyle = 'rgba(5,20,28,0.72)';
  roundRect(ctx, 440, 336, 400, 148, 18);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Final score  ${state.score}`, 640, 382);
  ctx.font = '400 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`Waves cleared  ${won ? WAVES.length : state.waveIndex} of ${WAVES.length}`, 640, 418);
  ctx.fillText(`Nectar ${state.collectedTotal}  ·  Burned ${state.burnsTotal}  ·  Best combo x${Math.max(1, state.bestCombo)}`, 640, 452);
  centredText(ctx, 'Press Enter or click to play again', 548, '700 24px "Trebuchet MS", Verdana, sans-serif', '#ffb347');
}

function drawScene(ctx, state) {
  drawBackground(ctx, state);
  for (const orb of state.orbs) drawOrb(ctx, orb);
  if (state.sunbloom) drawSunbloom(ctx, state.sunbloom);
  for (const wisp of state.wisps) drawWisp(ctx, wisp, state.time);
  if (state.phase !== PHASE_LOST) drawKeeper(ctx, state);
  drawParticles(ctx, state);
  drawTexts(ctx, state);
}

/** Draw one frame. `screen` is one of the SCREEN_* values; `muted` only affects the HUD note. */
export function draw(ctx, state, screen, muted = false) {
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, state);
    return;
  }
  drawScene(ctx, state);
  drawHud(ctx, state, muted);
  drawBanner(ctx, state);
  if (screen === SCREEN_OVER || state.phase === PHASE_LOST) drawEndPanel(ctx, state, false);
  if (screen === SCREEN_WIN || state.phase === PHASE_WON) drawEndPanel(ctx, state, true);
  void PHASE_PLAY;
  void ORB;
}

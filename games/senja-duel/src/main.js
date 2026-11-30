// Senja Duel — the match itself. Owns the two fighters, the round
// state machine (menu, intro, fight, round end, match end), hitstop
// and screen shake, the spark particles, the round clock and the
// canvas loop. Rendering lives in render.js/stage.js, tuning in
// config.js, the fighters' bodies in fighters.js.

import { FIGHTER_DEFS, ROUND_SECONDS, ROUNDS_TO_WIN, MAX_ROUNDS, VIEW_WIDTH, VIEW_HEIGHT } from './config.js';
import { Fighter, boxesOverlap, separateFighters } from './fighters.js';
import { installInput, endInputStep, playerIntent, menuIntent } from './input.js';
import { CpuBrain } from './ai.js';
import { drawStage, drawFighterShadow } from './stage.js';
import { drawFighter, drawSparks, drawHud, drawBanner, drawControlsFooter } from './render.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio } from './audio.js';

// A small deterministic random source: the same seed always deals the
// same sparks and the same CPU habits, which keeps screenshots and
// smoke tests reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 20261129) || 20261129;
const rng = mulberry32(seed);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const EMPTY_INTENT = { left: false, right: false, jump: false, block: false, light: false, heavy: false };

export const match = {
  fighters: [
    new Fighter(FIGHTER_DEFS[0], 300, 1),
    new Fighter(FIGHTER_DEFS[1], 660, -1),
  ],
  phase: 'menu', // menu | intro | fight | roundEnd | matchEnd
  phaseT: 0,
  roundNumber: 1,
  timerFrames: ROUND_SECONDS * 60,
  freezeT: 0,
  shakeT: 0,
  sparks: [],
  mode: 'cpu', // cpu | human
  winner: null,
  paused: false,
  frame: 0,
};

const brain = new CpuBrain(rng);

export function spawnSparks(x, y, kind, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const speed = 1 + rng() * (kind === 'heavy' ? 5 : 3.4);
    match.sparks.push({
      x, y, kind,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 12 + rng() * 10,
      maxLife: 22,
    });
  }
  if (match.sparks.length > 240) match.sparks.splice(0, match.sparks.length - 240);
}

function startMatch(mode) {
  match.mode = mode;
  for (const f of match.fighters) f.roundsWon = 0;
  match.roundNumber = 1;
  startRound();
}

function startRound() {
  for (const f of match.fighters) f.resetForRound();
  match.timerFrames = ROUND_SECONDS * 60;
  match.winner = null;
  match.phase = 'intro';
  match.phaseT = 0;
  sfx.bell();
}

function endRound(winner) {
  match.winner = winner;
  if (winner) {
    winner.roundsWon += 1;
    if (!winner.dead) winner.state = 'win';
  }
  match.phase = winner && winner.roundsWon >= ROUNDS_TO_WIN ? 'matchEnd' : 'roundEnd';
  match.phaseT = 0;
  if (match.fighters.some((f) => f.dead)) sfx.ko();
}

function resolveHits(intents) {
  const [a, b] = match.fighters;
  for (const [attacker, defender, defIntent] of [[a, b, intents[1]], [b, a, intents[0]]]) {
    if (attacker.moveHasHit || attacker.dead) continue;
    const strike = attacker.strikeBox();
    if (!strike) continue;
    if (!boxesOverlap(strike, defender.hurtBox()) || defender.dead) continue;
    attacker.moveHasHit = true;
    const wasBlocking = defender.isBlocking(defIntent);
    const result = defender.takeHit(attacker.move, attacker.facing, wasBlocking);
    const contactX = defender.x - defender.facing * (defender.def.bodyWidth / 2);
    const contactY = defender.y - defender.def.bodyHeight + 44;
    if (result === 'block') {
      spawnSparks(contactX, contactY, 'block', 8);
      sfx.block();
      match.freezeT = Math.max(match.freezeT, 2);
    } else {
      const heavy = attacker.move.damage >= 12;
      spawnSparks(contactX, contactY, heavy ? 'heavy' : 'hit', heavy ? 16 : 10);
      if (heavy) { sfx.heavyHit(); match.shakeT = 7; } else sfx.hit();
      match.freezeT = Math.max(match.freezeT, attacker.move.hitstop);
      if (result === 'ko') endRound(attacker);
    }
  }
}

function stepMatch() {
  match.frame += 1;
  const menu = menuIntent();
  if (menu.confirm || menu.vsCpu || menu.vsHuman) unlockAudio();

  // Sparks always drift, even through hitstop — that contrast is what
  // makes a frozen frame read as impact.
  for (const s of match.sparks) {
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.12;
    s.life -= 1;
  }
  match.sparks = match.sparks.filter((s) => s.life > 0);
  if (match.shakeT > 0) match.shakeT -= 1;

  if (match.phase === 'menu') {
    for (const f of match.fighters) f.step(EMPTY_INTENT, f === match.fighters[0] ? match.fighters[1].x : match.fighters[0].x);
    if (menu.vsCpu) startMatch('cpu');
    else if (menu.vsHuman) startMatch('human');
    else if (menu.confirm) startMatch('cpu');
    endInputStep();
    return;
  }

  if (match.phase === 'intro') {
    match.phaseT += 1;
    if (match.phaseT >= 95) { match.phase = 'fight'; match.phaseT = 0; }
    endInputStep();
    return;
  }

  if (match.phase === 'roundEnd' || match.phase === 'matchEnd') {
    match.phaseT += 1;
    for (const f of match.fighters) f.step(EMPTY_INTENT, f.x);
    if (match.phase === 'roundEnd' && match.phaseT >= 170) {
      match.roundNumber = Math.min(MAX_ROUNDS, match.roundNumber + 1);
      startRound();
    } else if (match.phase === 'matchEnd' && menu.confirm && match.phaseT > 40) {
      match.phase = 'menu';
      for (const f of match.fighters) { f.roundsWon = 0; f.resetForRound(); }
    }
    endInputStep();
    return;
  }

  // phase === 'fight'
  if (menu.pause) match.paused = !match.paused;
  if (match.paused) { endInputStep(); return; }

  if (match.freezeT > 0) {
    match.freezeT -= 1;
    endInputStep();
    return;
  }

  const intents = [playerIntent(0), match.mode === 'cpu' ? brain.think(match.fighters[1], match.fighters[0], match.frame) : playerIntent(1)];
  match.fighters[0].blockingNow = match.fighters[0].isBlocking(intents[0]);
  match.fighters[1].blockingNow = match.fighters[1].isBlocking(intents[1]);
  const beforeStates = match.fighters.map((f) => f.state);
  match.fighters[0].step(intents[0], match.fighters[1].x);
  match.fighters[1].step(intents[1], match.fighters[0].x);
  match.fighters.forEach((f, i) => {
    if (beforeStates[i] !== 'attack' && f.state === 'attack') sfx.swing();
  });
  separateFighters(match.fighters[0], match.fighters[1]);
  resolveHits(intents);

  if (match.phase === 'fight') {
    match.timerFrames -= 1;
    if (match.timerFrames <= 0) {
      const [a, b] = match.fighters;
      endRound(a.health === b.health ? null : a.health > b.health ? a : b);
    }
  }
  endInputStep();
}

function drawTitle() {
  ctx.fillStyle = 'rgba(12,5,18,0.45)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('SENJA DUEL', VIEW_WIDTH / 2, 130);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Duel dua petarung di Pendopo Senja — tombak melawan palu, jangkauan melawan tenaga.', VIEW_WIDTH / 2, 164);
  const [a, b] = match.fighters;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = a.def.colour;
  ctx.fillText(`${a.def.name} — ${a.def.title}`, 250, 218);
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('VS', VIEW_WIDTH / 2, 218);
  ctx.fillStyle = b.def.colour;
  ctx.fillText(`${b.def.name} — ${b.def.title}`, 710, 218);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Tekan 1 — lawan komputer    ·    Tekan 2 — dua pemain, satu papan tombol', VIEW_WIDTH / 2, 486);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,240,230,0.85)';
  ctx.fillText('Menang dua ronde untuk merebut senja. Jurus berat menjangkau jauh tetapi pulihnya lama — baca lawanmu.', VIEW_WIDTH / 2, 512);
}

function render() {
  ctx.save();
  if (match.shakeT > 0) {
    const m = match.shakeT * 0.7;
    ctx.translate((rng() - 0.5) * m, (rng() - 0.5) * m);
  }
  drawStage(ctx, match.frame);
  for (const f of match.fighters) drawFighterShadow(ctx, f);
  // The fighter further from the viewer (higher on the floor) first.
  const order = [...match.fighters].sort((p, q) => p.y - q.y);
  for (const f of order) drawFighter(ctx, f, match.frame);
  drawSparks(ctx, match.sparks);
  ctx.restore();

  if (match.phase !== 'menu') {
    drawHud(ctx, match.fighters, match.timerFrames / 60, match.roundNumber);
    drawControlsFooter(ctx, match.fighters);
  }
  if (match.phase === 'menu') drawTitle();
  if (match.phase === 'intro') {
    drawBanner(ctx, `RONDE ${match.roundNumber}`, match.phaseT < 55 ? 'Bersiap…' : 'MULAI!');
  }
  if (match.phase === 'roundEnd') {
    drawBanner(ctx, match.fighters.some((f) => f.dead) ? 'K.O.!' : 'WAKTU HABIS', match.winner ? `${match.winner.def.name} merebut ronde ${match.roundNumber}` : 'Ronde seri — tidak ada poin');
  }
  if (match.phase === 'matchEnd') {
    drawBanner(ctx, 'K.O.!', `${match.winner.def.name} MEMENANGKAN PERTANDINGAN — tekan Enter untuk kembali`);
  }
  if (match.paused) drawBanner(ctx, 'JEDA', 'Tekan P untuk lanjut');

  if (statusEl) {
    const [a, b] = match.fighters;
    statusEl.textContent = `phase=${match.phase} round=${match.roundNumber} ${a.def.id}=${a.health} ${b.def.id}=${b.health} mode=${match.mode}`;
  }
}

// Fixed-step loop: the fight thinks at 60 steps a second whatever the
// display does, so frame rates never change the game's speed.
let lastTime = performance.now();
let accumulator = 0;
const shotMode = Boolean(params.get('shot'));
function loop(now) {
  if (shotMode) {
    // A staged scene must hold its pose: render it, never step it.
    render();
    requestAnimationFrame(loop);
    return;
  }
  accumulator += Math.min(100, now - lastTime);
  lastTime = now;
  while (accumulator >= 1000 / 60) {
    stepMatch();
    accumulator -= 1000 / 60;
  }
  render();
  requestAnimationFrame(loop);
}

installInput(window);
const shotName = params.get('shot');
if (shotName) {
  stageShot(match, shotName, spawnSparks);
  // Pose sparks need a few steps of drift to look struck, not staged.
  for (let i = 0; i < 3; i += 1) {
    for (const s of match.sparks) { s.x += s.vx; s.y += s.vy; }
    render();
  }
  window.__shotReady = true;
}
requestAnimationFrame(loop);

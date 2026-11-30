// A fighter: position and physics, the state machine that walks an
// attack through startup, active and recovery frames, and the strike
// box a move throws in front of itself while it is active. Fighters
// know nothing about rounds or rendering — the match (main.js) feeds
// them intents and reads their strike boxes.

import { FLOOR_Y, GRAVITY, STAGE_LEFT, STAGE_RIGHT } from './config.js';

export class Fighter {
  constructor(def, startX, facing) {
    this.def = def;
    this.startX = startX;
    this.homeFacing = facing;
    this.roundsWon = 0;
    this.resetForRound();
  }

  resetForRound() {
    this.x = this.startX;
    this.y = FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.homeFacing;
    this.health = this.def.health;
    this.state = 'idle'; // idle | attack | hit | blockstun | ko | win
    this.stateT = 0;
    this.move = null;
    this.moveKind = null;
    this.moveHasHit = false;
    this.walkPhase = 0;
    this.flashT = 0;
    this.ghostHealth = this.health;
  }

  get grounded() {
    return this.y >= FLOOR_Y;
  }

  get busy() {
    return this.state === 'attack' || this.state === 'hit' || this.state === 'blockstun';
  }

  get dead() {
    return this.state === 'ko';
  }

  // Is this fighter holding a block right now? Blocking only counts on
  // the ground, standing free, with the block key held.
  isBlocking(intent) {
    return Boolean(intent && intent.block) && this.grounded && !this.busy && !this.dead;
  }

  // The rectangle the current move can hit with, or null. It extends
  // from the body's front edge out to the move's reach, at chest height
  // for a thrust and lower for a sweep or smash.
  strikeBox() {
    if (this.state !== 'attack' || !this.move) return null;
    const t = this.stateT;
    if (t < this.move.startup || t >= this.move.startup + this.move.active) return null;
    const front = this.x + this.facing * (this.def.bodyWidth / 2);
    const tip = front + this.facing * this.move.reach;
    const low = this.moveKind === 'heavy' && this.def.weapon === 'spear';
    const yTop = low ? this.y - 34 : this.y - this.def.bodyHeight + 30;
    return {
      x: Math.min(front, tip),
      y: yTop,
      w: Math.abs(tip - front),
      h: low ? 26 : 44,
    };
  }

  // The rectangle an opponent's strike has to touch to land.
  hurtBox() {
    const h = this.def.bodyHeight;
    return {
      x: this.x - this.def.bodyWidth / 2,
      y: this.y - h,
      w: this.def.bodyWidth,
      h,
    };
  }

  startMove(kind) {
    this.state = 'attack';
    this.stateT = 0;
    this.moveKind = kind;
    this.move = this.def.moves[kind];
    this.moveHasHit = false;
  }

  // Take a landed strike. Returns 'hit', 'block' or 'ko' so the match
  // can add hitstop, sparks and sound of the right weight.
  takeHit(move, attackerFacing, wasBlocking) {
    if (this.dead) return 'hit';
    if (wasBlocking) {
      this.health = Math.max(0, this.health - Math.max(1, Math.round(move.damage / 5)));
      this.state = 'blockstun';
      this.stateT = 0;
      this.stateDur = 9;
      this.vx = attackerFacing * (move.knockback / 60);
      return this.health <= 0 ? 'ko' : 'block';
    }
    this.health = Math.max(0, this.health - move.damage);
    this.vx = attackerFacing * (move.knockback / 34);
    this.flashT = 6;
    if (this.health <= 0) {
      this.state = 'ko';
      this.stateT = 0;
      this.vy = -6.5;
      return 'ko';
    }
    this.state = 'hit';
    this.stateT = 0;
    this.stateDur = move.damage >= 12 ? 15 : 10;
    return 'hit';
  }

  // One logic step under one intent. opponentX keeps facing honest:
  // a free fighter always turns to face the other fighter.
  step(intent, opponentX) {
    this.stateT += 1;
    if (this.flashT > 0) this.flashT -= 1;
    // The white "ghost" of lost health drains slowly toward the truth.
    if (this.ghostHealth > this.health) this.ghostHealth = Math.max(this.health, this.ghostHealth - 0.35);

    if (this.dead) {
      this.applyPhysics();
      return;
    }

    if (this.state === 'attack') {
      const total = this.move.startup + this.move.active + this.move.recovery;
      if (this.stateT >= total) {
        this.state = 'idle';
        this.move = null;
        this.moveKind = null;
      }
      this.applyPhysics();
      return;
    }
    if (this.state === 'hit' || this.state === 'blockstun') {
      if (this.stateT >= this.stateDur) this.state = 'idle';
      this.applyPhysics();
      return;
    }
    if (this.state === 'win') {
      this.applyPhysics();
      return;
    }

    // Free and standing: turn, move, jump, guard or strike.
    this.facing = opponentX >= this.x ? 1 : -1;
    let walking = 0;
    if (!intent.block) {
      if (intent.left) walking -= 1;
      if (intent.right) walking += 1;
    }
    this.vx = walking * this.def.walkSpeed;
    if (walking !== 0 && this.grounded) this.walkPhase += 0.22;
    if (intent.jump && this.grounded) {
      this.vy = this.def.jumpVelocity;
      this.y -= 1;
    }
    if (intent.light) this.startMove('light');
    else if (intent.heavy) this.startMove('heavy');
    this.applyPhysics();
  }

  applyPhysics() {
    this.x += this.vx;
    if (!this.grounded || this.vy < 0) {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= FLOOR_Y) {
        this.y = FLOOR_Y;
        this.vy = 0;
      }
    }
    // Friction for knockback slides.
    if (this.grounded && this.state !== 'idle') this.vx *= 0.82;
    if (this.grounded && (this.state === 'hit' || this.state === 'blockstun') && Math.abs(this.vx) < 0.05) this.vx = 0;
    this.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, this.x));
  }
}

export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Neither fighter may stand inside the other: push the pair apart
// symmetrically, keeping both inside the stage.
export function separateFighters(a, b) {
  if (a.dead || b.dead) return;
  const minGap = (a.def.bodyWidth + b.def.bodyWidth) / 2 - 4;
  const dx = b.x - a.x;
  if (Math.abs(dx) < minGap && Math.abs(a.y - b.y) < 60) {
    const push = (minGap - Math.abs(dx)) / 2 * Math.sign(dx || 1);
    a.x -= push;
    b.x += push;
    a.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, a.x));
    b.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, b.x));
  }
}

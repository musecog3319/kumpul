// Keyboard and mouse input, translated into the field's 1280x800 coordinates.
// The player can steer with WASD / arrow keys, dash with Space or Shift, or hold
// the mouse (or a finger) down and have the keeper fly toward the pointer.

import { FIELD } from './config.js';

const MOVE_KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
};

export function createInput(canvas) {
  const held = { left: false, right: false, up: false, down: false };
  const input = {
    held,
    pointer: { x: FIELD.width / 2, y: FIELD.height / 2, down: false, active: false },
    dashQueued: false,
    confirmQueued: false,
    muteQueued: false,
    /** The steering vector the world should follow this step: joystick first, then keys, pointer second. */
    moveVector() {
      const joy = window.__emberJoy;
      if (joy && joy.active && (joy.x !== 0 || joy.y !== 0)) {
        return { x: joy.x, y: joy.y, fromPointer: false };
      }
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x !== 0 || y !== 0) {
        const length = Math.hypot(x, y);
        return { x: x / length, y: y / length, fromPointer: false };
      }
      return { x: 0, y: 0, fromPointer: false };
    },
    /** Called once per step by the game loop so a press is consumed exactly once. */
    takeDash() {
      const was = this.dashQueued;
      this.dashQueued = false;
      return was;
    },
    takeConfirm() {
      const was = this.confirmQueued;
      this.confirmQueued = false;
      return was;
    },
    takeMute() {
      const was = this.muteQueued;
      this.muteQueued = false;
      return was;
    },
  };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move) {
      held[move] = true;
      event.preventDefault();
    } else if (event.code === 'Space' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (!event.repeat) input.dashQueued = true;
      event.preventDefault();
    } else if (event.code === 'Enter') {
      if (!event.repeat) input.confirmQueued = true;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) input.muteQueued = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move) held[move] = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toField(event);
    input.pointer = { ...point, down: true, active: true };
    input.confirmQueued = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toField(event);
    input.pointer = { ...point, down: input.pointer.down, active: true };
  });
  window.addEventListener('pointerup', () => {
    input.pointer.down = false;
  });
  canvas.addEventListener('pointerleave', () => {
    input.pointer.down = false;
  });
  return input;
}

/**
 * Pointer steering for the world: when no key is held and the pointer is down,
 * fly toward the pointer and stop inside `deadZone` of it. Returns a unit vector
 * (or a shorter one when close, so the keeper settles instead of jittering).
 */
export function pointerVector(input, position) {
  if (!input.pointer.down) return null;
  const dx = input.pointer.x - position.x;
  const dy = input.pointer.y - position.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 14) return { x: 0, y: 0 };
  const scale = Math.min(1, distance / 90);
  return { x: (dx / distance) * scale, y: (dy / distance) * scale };
}

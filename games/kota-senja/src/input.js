// Keyboard and mouse input. Held keys are read as a continuous state each step; one-shot
// presses (start, pause, interact, melee) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_MELEE = 8;
export const ACTION_HORN = 16;
export const ACTION_MUTE = 32;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let smoothSteer = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;

  window.addEventListener('keydown', (event) => {
    keys.add(event.code);
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (event.code === 'KeyE') actions |= ACTION_INTERACT;
    else if (event.code === 'KeyF') actions |= ACTION_MELEE;
    else if (event.code === 'KeyH') actions |= ACTION_HORN;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouseDown = true;
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  const held = (...codes) => codes.some((code) => keys.has(code));

  return {
    /**
     * The continuous control state for one simulation step. On foot, moveX/moveY walk and
     * sprint boosts; in a car, throttle/brake come only from W/S or the arrows (the steering
     * axis never powers the car), steer from A/D or the arrows.
     */
    poll() {
      const up = held('KeyW', 'ArrowUp');
      const down = held('KeyS', 'ArrowDown');
      const left = held('KeyA', 'ArrowLeft');
      const right = held('KeyD', 'ArrowRight');
      const joy = window.__kotaJoy;
      if (window.__kotaCar) {
        // Driving: the left stick only steers; a separate gas stick works the pedals.
        let steer = (right ? 1 : 0) - (left ? 1 : 0);
        let throttle = up ? 1 : 0;
        let brake = down ? 1 : 0;
        if (joy && joy.active && Math.abs(joy.x) > 0.18) steer = joy.x;
        // Ease the wheel toward the target so stick snaps do not jerk the car.
        smoothSteer += (steer - smoothSteer) * 0.3;
        if (Math.abs(smoothSteer) < 0.01 && steer === 0) smoothSteer = 0;
        steer = smoothSteer;
        const gas = window.__kotaGas;
        if (gas && gas.active) {
          throttle = gas.y < -0.12 ? -gas.y : 0;
          brake = gas.y > 0.12 ? gas.y : 0;
        }
        return {
          moveX: steer,
          moveY: 0,
          sprint: false,
          throttle,
          brake,
          steer,
          shoot: mouseDown || held('Space'),
          autoAim: typeof window !== 'undefined' && !!window.__kotaTouchShoot,
          mouseX,
          mouseY,
        };
      }
      // Ketuk layar buat jalan: ketukan di peta jadi tujuan jalan kalau stik diam.
      const tap = window.__kotaTap;
      if (tap && !(joy && joy.active)) {
        const px = window.__kotaPlayerPos;
        if (px) {
          const dx = tap.x - px.x;
          const dy = tap.y - px.y;
          const d = Math.hypot(dx, dy);
          if (d < 16) {
            window.__kotaTap = null;
          } else {
            return {
              moveX: dx / d, moveY: dy / d, sprint: d > 260,
              throttle: 0, brake: 0, steer: 0,
              shoot: mouseDown || held('Space'),
          autoAim: typeof window !== 'undefined' && !!window.__kotaTouchShoot,
              mouseX, mouseY,
            };
          }
        }
      }
      if (joy && joy.active) {
        window.__kotaTap = null;
        const dx = Math.abs(joy.x) > 0.18 ? joy.x : 0;
        const dy = Math.abs(joy.y) > 0.18 ? joy.y : 0;
        if (dx !== 0 || dy !== 0) {
          return {
            moveX: dx,
            moveY: dy,
            sprint: Math.hypot(joy.x, joy.y) > 0.92,
            throttle: dy < 0 ? -dy : 0,
            brake: dy > 0 ? dy : 0,
            steer: dx,
            shoot: mouseDown || held('Space'),
          autoAim: typeof window !== 'undefined' && !!window.__kotaTouchShoot,
            mouseX,
            mouseY,
          };
        }
      }
      return {
        moveX: (right ? 1 : 0) - (left ? 1 : 0),
        moveY: (down ? 1 : 0) - (up ? 1 : 0),
        sprint: held('ShiftLeft', 'ShiftRight'),
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        shoot: mouseDown || held('Space'),
          autoAim: typeof window !== 'undefined' && !!window.__kotaTouchShoot,
        mouseX,
        mouseY,
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

/** A neutral step input, for menus, paused frames and scripted screenshot scenes. */
export const IDLE_INPUT = Object.freeze({
  moveX: 0,
  moveY: 0,
  sprint: false,
  throttle: 0,
  brake: 0,
  steer: 0,
  shoot: false,
  mouseX: 0,
  mouseY: 0,
});

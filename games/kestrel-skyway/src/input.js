// input.js — keyboard and mouse state for the pilot.
//
// Everything is polled once per frame from a single state object, so the
// flight model never touches DOM events directly. Arrow keys and WASD
// both steer; Shift opens the throttle and Ctrl closes it (R and F are
// offered as alternates for keyboards where Ctrl chords are awkward).

export function createInput() {
  const keys = new Set();
  const state = {
    keys,
    mouseX: 0, // -1 (far left) .. 1 (far right) across the canvas
    clicked: false,
    attach(canvas) {
      window.addEventListener('keydown', (ev) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key)) {
          ev.preventDefault();
        }
        keys.add(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
      });
      window.addEventListener('keyup', (ev) => {
        keys.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
      });
      canvas.addEventListener('mousemove', (ev) => {
        const box = canvas.getBoundingClientRect();
        state.mouseX = ((ev.clientX - box.left) / box.width) * 2 - 1;
      });
      canvas.addEventListener('mousedown', () => { state.clicked = true; });
    },
    // steerX: -1 hard left .. 1 hard right (keys, blended with the mouse)
    steerX() {
      let v = 0;
      if (keys.has('ArrowLeft') || keys.has('a')) v -= 1;
      if (keys.has('ArrowRight') || keys.has('d')) v += 1;
      if (v === 0 && Math.abs(state.mouseX) > 0.25) v = state.mouseX * 0.7;
      return v;
    },
    // pitchInput: -1 nose down .. 1 nose up
    pitchInput() {
      let v = 0;
      if (keys.has('ArrowUp') || keys.has('w')) v += 1;
      if (keys.has('ArrowDown') || keys.has('s')) v -= 1;
      return v;
    },
    // throttleDelta: -1 closing .. 1 opening
    throttleDelta() {
      let v = 0;
      if (keys.has('Shift') || keys.has('r')) v += 1;
      if (keys.has('Control') || keys.has('f')) v -= 1;
      return v;
    },
    pressed(code) {
      return keys.has(code);
    },
  };
  return state;
}

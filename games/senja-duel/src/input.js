// Keyboard state for two players on one keyboard, plus the menu keys.
// Held keys are read every step; pressed keys are edge-triggered so one
// tap fires exactly one attack, however long the key stays down.

const held = new Set();
const pressed = new Set();

const GAME_CODES = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyK', 'KeyL', 'Enter', 'Space', 'Digit1', 'Digit2', 'KeyP',
]);

export function installInput(window) {
  window.addEventListener('keydown', (event) => {
    if (GAME_CODES.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
}

// Call once per logic step, after every reader has had its turn.
export function endInputStep() {
  pressed.clear();
}

export function wasPressed(code) {
  return pressed.has(code);
}

// One player's intent for this step, translated from their key set.
export function playerIntent(playerIndex) {
  if (playerIndex === 0) {
    return {
      left: held.has('KeyA'),
      right: held.has('KeyD'),
      jump: pressed.has('KeyW'),
      block: held.has('KeyS'),
      light: pressed.has('KeyF'),
      heavy: pressed.has('KeyG'),
    };
  }
  return {
    left: held.has('ArrowLeft'),
    right: held.has('ArrowRight'),
    jump: pressed.has('ArrowUp'),
    block: held.has('ArrowDown'),
    light: pressed.has('KeyK'),
    heavy: pressed.has('KeyL'),
  };
}

export function menuIntent() {
  return {
    vsCpu: pressed.has('Digit1'),
    vsHuman: pressed.has('Digit2'),
    confirm: pressed.has('Enter') || pressed.has('Space'),
    pause: pressed.has('KeyP'),
  };
}

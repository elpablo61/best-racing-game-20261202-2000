// Ember Coast Grand Prix — controls.
// One job: turn keyboard and mouse into one driving input, and one set
// of menu actions. The game never reads keys anywhere else.

export function createInput() {
  return {
    keys: new Set(),
    // Driving state, read every step by main.js.
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
    // Edge-triggered actions, consumed by main.js each frame.
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false },
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
};

export function attachInput(input, element) {
  window.addEventListener('keydown', (e) => {
    if (KEYMAP[e.code]) {
      e.preventDefault();
      input.keys.add(e.code);
      input.pressed.add(e.code);
      syncDriving(input);
    } else if (['Enter', 'KeyP', 'Escape', 'KeyR', 'KeyM'].includes(e.code)) {
      input.pressed.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    syncDriving(input);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    syncDriving(input);
  });
  element.addEventListener('mousemove', (e) => {
    const r = element.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  element.addEventListener('mousedown', (e) => {
    const r = element.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
    input.mouse.clicked = true;
  });
}

function syncDriving(input) {
  input.up = input.keys.has('ArrowUp') || input.keys.has('KeyW');
  input.down = input.keys.has('ArrowDown') || input.keys.has('KeyS');
  input.left = input.keys.has('ArrowLeft') || input.keys.has('KeyA');
  input.right = input.keys.has('ArrowRight') || input.keys.has('KeyD');
  input.handbrake = input.keys.has('Space');
}

// The driving input for this step: throttle, brake, steer, handbrake.
export function drivingInput(input) {
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    handbrake: input.handbrake,
  };
}

export function consumePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}

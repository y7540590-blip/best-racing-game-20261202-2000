// Keyboard and mouse input. The game reads a plain state object each step:
// throttle (0..1), brake, steer (-1 left .. 1 right) and the edge-triggered
// actions start / pause / restart / mute. Mouse: hold the left button to
// accelerate, and steer by where the pointer sits relative to the car.

export const input = {
  up: false,
  down: false,
  left: false,
  right: false,
  mouseDown: false,
  mouseX: 0,
  mouseY: 0,
  /** True for one frame when Enter, Space or a click asks to start. */
  startPressed: false,
  pausePressed: false,
  restartPressed: false,
  mutePressed: false,
};

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

function onKeyDown(event) {
  const field = KEYMAP[event.code];
  if (field) {
    input[field] = true;
    event.preventDefault();
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    input.startPressed = true;
    event.preventDefault();
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    input.pausePressed = true;
  } else if (event.code === 'KeyR') {
    input.restartPressed = true;
  } else if (event.code === 'KeyM') {
    input.mutePressed = true;
  }
}

function onKeyUp(event) {
  const field = KEYMAP[event.code];
  if (field) input[field] = false;
}

export function attachInput(canvas) {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', (event) => {
    input.mouseDown = true;
    input.mouseX = event.clientX;
    input.mouseY = event.clientY;
    input.startPressed = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    input.mouseX = event.clientX;
    input.mouseY = event.clientY;
  });
  window.addEventListener('pointerup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** Throttle from keys or mouse: 1 while accelerating, 0 otherwise. */
export function throttle() {
  return input.up || input.mouseDown ? 1 : 0;
}

/** Brake/reverse from keys. */
export function braking() {
  return input.down;
}

/**
 * Steering: keys win when held; otherwise the mouse steers by how far the
 * pointer sits left or right of the car's screen position.
 */
export function steering(carScreenX) {
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  if (input.mouseDown) {
    const offset = (input.mouseX - carScreenX) / 220;
    return Math.max(-1, Math.min(1, offset));
  }
  return 0;
}

/** Clear the one-frame actions after the step has read them. */
export function clearEdges() {
  input.startPressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.mutePressed = false;
}

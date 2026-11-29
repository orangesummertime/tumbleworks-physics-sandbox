// Keyboard and pointer input, nothing else. Held keys are read every frame; one-shot presses
// (start, pause, tool keys, toggles) are queued as codes and taken once by the loop, so a press
// between two frames is never lost and never counted twice. Pointer positions arrive in
// playfield coordinates, converted by the renderer the caller passes in.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_CLEAR = 'clear';
export const ACTION_GRAVITY = 'gravity';
export const ACTION_TEST = 'test';
export const ACTION_MODE = 'mode';
export const ACTION_MUTE = 'mute';
export const ACTION_RESET = 'reset';

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const TOOL_KEYS = new Map([
  ['Digit1', 'ball'], ['Digit2', 'box'], ['Digit3', 'plank'], ['Digit4', 'wheel'],
  ['Digit5', 'pin'], ['Digit6', 'rope'], ['Digit7', 'erase'],
]);

export function createInput(canvas, toLogical) {
  const pressed = new Set();
  let shift = false;
  const pointer = {
    x: 0, y: 0, down: false, justDown: false, justUp: false, moved: false, button: 0,
  };

  window.addEventListener('keydown', (event) => {
    shift = event.shiftKey;
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) pressed.add(ACTION_CONFIRM);
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) pressed.add(ACTION_PAUSE);
    } else if (TOOL_KEYS.has(event.code)) {
      if (!event.repeat) pressed.add(`tool:${TOOL_KEYS.get(event.code)}`);
    } else if (event.code === 'KeyC') {
      if (!event.repeat) pressed.add(ACTION_CLEAR);
    } else if (event.code === 'KeyG') {
      if (!event.repeat) pressed.add(ACTION_GRAVITY);
    } else if (event.code === 'KeyT') {
      if (!event.repeat) pressed.add(ACTION_TEST);
    } else if (event.code === 'KeyB') {
      if (!event.repeat) pressed.add(ACTION_MODE);
    } else if (event.code === 'KeyM') {
      if (!event.repeat) pressed.add(ACTION_MUTE);
    } else if (event.code === 'KeyR') {
      if (!event.repeat) pressed.add(ACTION_RESET);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    shift = event.shiftKey;
  });
  window.addEventListener('blur', () => {
    pointer.down = false;
    shift = false;
  });

  function updatePointer(event) {
    const logical = toLogical(event.clientX, event.clientY);
    pointer.x = logical.x;
    pointer.y = logical.y;
    pointer.moved = true;
  }

  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    pointer.down = true;
    pointer.justDown = true;
    pointer.button = event.button;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    updatePointer(event);
  });
  canvas.addEventListener('pointerup', (event) => {
    updatePointer(event);
    pointer.down = false;
    pointer.justUp = true;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    pointer,
    shift() {
      return shift;
    },
    /** The one-shot presses since the last call, as a set of action codes. */
    takeActions() {
      const taken = new Set(pressed);
      pressed.clear();
      return taken;
    },
    /** Clear the edge flags after the frame has read them. */
    endFrame() {
      pointer.justDown = false;
      pointer.justUp = false;
      pointer.moved = false;
    },
  };
}

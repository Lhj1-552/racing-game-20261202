// input.js — keyboard and mouse, in one place. Keys are read as a held set so
// the game loop can poll them; clicks are delivered as named UI actions the
// menus consume. One file, one job: turning devices into game input.

export function makeInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, clicked: false },
    actions: [], // queued UI actions: { type, x, y }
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
  Space: 'brake',
  ShiftLeft: 'brake',
  ShiftRight: 'brake',
  Enter: 'confirm',
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function bindInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      e.preventDefault();
      input.keys.add(name);
      if (name === 'confirm' || name === 'pause' || name === 'restart' || name === 'mute') {
        input.actions.push({ type: name });
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) input.keys.delete(name);
  });
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouse.y = ((e.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouse.y = ((e.clientY - rect.top) / rect.height) * 720;
    input.mouse.clicked = true;
    input.actions.push({ type: 'click', x: input.mouse.x, y: input.mouse.y });
  });
}

// Poll the held keys into a driving command.
export function driveInput(input) {
  return {
    throttle: input.keys.has('up') ? 1 : 0,
    brake: input.keys.has('down') || input.keys.has('brake') ? 1 : 0,
    steer: (input.keys.has('left') ? -1 : 0) + (input.keys.has('right') ? 1 : 0),
  };
}

export function takeActions(input) {
  const out = input.actions;
  input.actions = [];
  input.mouse.clicked = false;
  return out;
}

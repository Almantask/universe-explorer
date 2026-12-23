import type { Focus, Navigator } from '@universe/engine';

/** Decades per pixel of wheel travel: about a factor of two per mouse notch. */
const WHEEL_RATE = 0.003;
/** Trackpad pinches arrive as ctrl+wheel with much smaller deltas. */
const PINCH_RATE = 0.012;
const TURN_RATE = 0.005;
const LINE_PIXELS = 33;

/** Named by position on the keyboard, so they work on any layout. */
const MOVES: Record<string, ['forward' | 'right' | 'up', number]> = {
  KeyW: ['forward', 1],
  KeyS: ['forward', -1],
  KeyD: ['right', 1],
  KeyA: ['right', -1],
  KeyE: ['up', 1],
  KeyQ: ['up', -1],
};

export interface InputOptions {
  canvas: HTMLCanvasElement;
  navigator: Navigator;
  /** What is at a place on the canvas. */
  pick: (x: number, y: number) => Focus | null;
  /** Other keys, by position on the keyboard. */
  keys: Record<string, () => void>;
}

/** Wheel, drag, pinch and keyboard control of the view. */
export function attachInput({ canvas, navigator, pick, keys }: InputOptions): void {
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? event.deltaY * LINE_PIXELS
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? event.deltaY * canvas.clientHeight
            : event.deltaY;
      navigator.zoomBy(pixels * (event.ctrlKey ? PINCH_RATE : WHEEL_RATE));
    },
    { passive: false },
  );

  canvas.addEventListener('dblclick', (event) => {
    const focus = pick(event.offsetX, event.offsetY);
    if (focus) navigator.focusOn(focus);
  });

  const pointers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = spread();
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    last.x = event.clientX;
    last.y = event.clientY;
    if (pointers.size === 1) {
      navigator.turnBy(dx * TURN_RATE, dy * TURN_RATE);
    } else if (pointers.size === 2 && before > 0 && spread() > 0) {
      navigator.zoomBy(Math.log10(before / spread()) * 2);
    }
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }

  // Movement works wherever the focus is, since these keys do nothing on the page's controls.
  const held = new Set<string>();
  const applyHeld = (fast: boolean) => {
    const { movement } = navigator;
    movement.forward = movement.right = movement.up = 0;
    for (const code of held) {
      const [axis, amount] = MOVES[code]!;
      movement[axis] += amount;
    }
    movement.fast = fast;
  };
  const release = () => {
    held.clear();
    applyHeld(false);
  };
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVES) held.add(event.code);
    else if (event.code === 'KeyH') navigator.goHome();
    else if (event.key === 'Escape') navigator.roam();
    else if (!event.repeat) keys[event.code]?.();
    applyHeld(event.shiftKey);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    applyHeld(event.shiftKey);
  });
  // Key releases are not reported while another window is in front.
  window.addEventListener('blur', release);

  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = {
      '+': () => navigator.zoomBy(-0.25),
      '=': () => navigator.zoomBy(-0.25),
      '-': () => navigator.zoomBy(0.25),
      ArrowLeft: () => navigator.turnBy(0.08, 0),
      ArrowRight: () => navigator.turnBy(-0.08, 0),
      ArrowUp: () => navigator.turnBy(0, 0.06),
      ArrowDown: () => navigator.turnBy(0, -0.06),
    }[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
}

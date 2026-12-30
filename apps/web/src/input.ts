import type { Focus, Navigator } from '@universe/engine';
import type { Subject } from './subjects';

/** Decades per pixel of wheel travel: about a factor of two per mouse notch. */
const WHEEL_RATE = 0.003;
/** Trackpad pinches arrive as ctrl+wheel with much smaller deltas. */
const PINCH_RATE = 0.012;
const TURN_RATE = 0.005;
const LINE_PIXELS = 33;
/** A press that moves further than this is a drag, not a click. */
const CLICK_PIXELS = 6;
/** How long to wait for the second half of a double-click before taking a click as a single one. */
const SECOND_CLICK_MS = 250;
/** The same for taps, which may also land this many pixels apart. Not every phone reports them as a double-click. */
const SECOND_TAP_MS = 320;
const SECOND_TAP_PIXELS = 30;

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
  /** What to say something about after a click there. */
  ask: (x: number, y: number) => Subject | null;
  /** Called after a single click, with whatever `ask` found. */
  answer: (subject: Subject | null) => void;
  /** What a double-click on something does. */
  goRound: (focus: Focus) => void;
  /** Goes back to the start. */
  home: () => void;
  /** Closes whatever is open. Returns false if nothing was, and Escape then lets go of the focus. */
  escape: () => boolean;
  /** Called whenever somebody moves the camera. */
  onMove: () => void;
  /** Whether the pointer is held for something else, such as speeding up a history, so turning stands down. */
  holding?: () => boolean;
  /** Other keys, by position on the keyboard. */
  keys: Record<string, () => void>;
}

/** Wheel, drag, pinch and keyboard control of the view. */
export function attachInput({ canvas, navigator, pick, ask, answer, goRound, home, escape, onMove, holding, keys }: InputOptions): void {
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
      onMove();
      navigator.zoomBy(pixels * (event.ctrlKey ? PINCH_RATE : WHEEL_RATE));
    },
    { passive: false },
  );

  let dragged = false;
  let waiting = 0;
  let finger = false;
  let tapped = { at: -Infinity, x: 0, y: 0 };
  canvas.addEventListener('click', (event) => {
    window.clearTimeout(waiting);
    if (dragged) return;
    if (finger) {
      const { timeStamp: at, offsetX: x, offsetY: y } = event;
      if (at - tapped.at < SECOND_TAP_MS && Math.hypot(x - tapped.x, y - tapped.y) < SECOND_TAP_PIXELS) {
        tapped.at = -Infinity;
        goRoundAt(x, y);
        return;
      }
      tapped = { at, x, y };
    } else if (event.detail > 1) return;
    // Ask now, because the view may be moving.
    const subject = ask(event.offsetX, event.offsetY);
    waiting = window.setTimeout(() => answer(subject), finger ? SECOND_TAP_MS : SECOND_CLICK_MS);
  });
  canvas.addEventListener('dblclick', (event) => {
    window.clearTimeout(waiting);
    if (!finger) goRoundAt(event.offsetX, event.offsetY);
  });
  const goRoundAt = (x: number, y: number) => {
    const focus = pick(x, y);
    if (!focus) return;
    onMove();
    goRound(focus);
  };

  const pointers = new Map<number, { x: number; y: number }>();
  let pressed = { x: 0, y: 0 };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    finger = event.pointerType === 'touch';
    if (pointers.size === 1) pressed = { x: event.clientX, y: event.clientY };
    dragged = pointers.size > 1;
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = spread();
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    last.x = event.clientX;
    last.y = event.clientY;
    if (pointers.size === 1 && holding?.()) {
      dragged = true;
      return;
    }
    if (Math.hypot(last.x - pressed.x, last.y - pressed.y) > CLICK_PIXELS) dragged = true;
    // The glass of a ship is only to look through and to tap. Its stick is what turns it.
    if (pointers.size === 1 && navigator.piloting) return;
    if (dragged) onMove();
    if (pointers.size === 1) {
      navigator.turnBy(dx * TURN_RATE, dy * TURN_RATE);
    } else if (pointers.size === 2 && before > 0 && spread() > 0) {
      navigator.zoomBy(Math.log10(before / spread()) * 2);
    }
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }

  // Movement works wherever the focus is, except where something can be typed, since these keys do nothing on the page's other controls.
  // The same goes for a window on top of the view, which also has its own use for Escape.
  const typing = ({ target }: Event) => (target instanceof HTMLInputElement && target.type !== 'range') || document.querySelector('dialog[open]') !== null;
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
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event)) return;
    if (event.code in MOVES) {
      onMove();
      held.add(event.code);
    } else if (event.code === 'KeyH') home();
    else if (event.key === 'Escape') {
      if (!event.repeat && !escape()) navigator.roam();
    } else if (!event.repeat) keys[event.code]?.();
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
    onMove();
    action();
  });
}

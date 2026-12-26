import type { Navigator } from '@universe/engine';
import { onLanguage, say } from './language';

/** Fingers rather than a mouse. This can change while the page is open, for example on a tablet with a keyboard. */
const fingers = window.matchMedia('(pointer: coarse)');
export const usesFingers = (): boolean => fingers.matches;
/** A phone, which has less memory and a weaker graphics card. */
export const isPhone = (): boolean => usesFingers() && Math.min(window.screen.width, window.screen.height) < 600;

/** How far the stick has to be pushed for full speed, in pixels. */
const THROW = 36;
/** How long one press lasts when it does not come from a finger, for example from a screen reader. */
const PULSE_MS = 500;
/** What a short tap on + or − adds to a zoom, in decades. */
const ZOOM_TAP = 0.2;
/** How fast holding one of them zooms, in decades per second: gently at first, then as if in a hurry, so that the whole universe takes some seconds. */
const ZOOM_SLOW = 1.5;
const ZOOM_FAST = 6;
/** How much faster it gets each second. */
const ZOOM_GAIN = 1.5;

export interface TouchOptions {
  navigator: Navigator;
  /** Called whenever somebody moves the camera. */
  onMove: () => void;
  /** Stops flying, and turns around something instead. */
  land: () => void;
  /** What the switches in the menu do, by the end of their id. */
  switches: Record<'home' | 'night' | 'lines' | 'link', () => void>;
}

/** The switches after which there is something to see that the menu would hide. */
const CLOSING = ['home', 'link'];

/** What the search box says when it is empty. */
export function nameSearch(): void {
  const text = document.body.classList.contains('ship') ? 'Where to?' : usesFingers() ? 'Search for anything' : 'Search for anything ( / )';
  document.querySelector<HTMLInputElement>('#search-box')!.placeholder = say(text);
}

/** Reports how far a stick is pushed to the right and down, from -1 to 1. It takes this many pixels to push it all the way. */
export function attachStick(stick: HTMLElement, distance: number, push: (right: number, down: number) => void): void {
  let from = { x: 0, y: 0 };
  const move = ({ clientX, clientY }: PointerEvent) => {
    const [x, y] = [clientX - from.x, clientY - from.y];
    const length = Math.max(distance, Math.hypot(x, y));
    push(x / length, y / length);
  };
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.setPointerCapture(event.pointerId);
    const { left, top, width, height } = stick.getBoundingClientRect();
    from = { x: left + width / 2, y: top + height / 2 };
    move(event);
  });
  stick.addEventListener('pointermove', (event) => {
    if (stick.hasPointerCapture(event.pointerId)) move(event);
  });
  // Also when the page is left or a call comes in.
  stick.addEventListener('lostpointercapture', () => push(0, 0));
}

/** Keeps something going for as long as a button is pressed. */
function whilePressed(button: HTMLElement, start: () => void, stop: () => void): void {
  button.addEventListener('pointerdown', (event) => {
    button.setPointerCapture(event.pointerId);
    start();
  });
  // Also when the page is left or a call comes in.
  button.addEventListener('lostpointercapture', stop);
  button.addEventListener('click', ({ detail }) => {
    if (detail > 0) return;
    start();
    window.setTimeout(stop, PULSE_MS);
  });
}

/**
 * Buttons to zoom with, a stick to fly with, and buttons for what the keyboard does elsewhere. They only show where
 * there are fingers, or little room. Those for flying take the place of those for zooming, and only while flying.
 * Returns what to call before every picture, with the seconds since the last one.
 */
export function attachTouch({ navigator, onMove, land, switches }: TouchOptions): (seconds: number) => void {
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const { movement } = navigator;

  const knob = get('knob');
  attachStick(get('stick'), THROW, (right, down) => {
    if (right || down) onMove();
    knob.style.translate = `${right * THROW}px ${down * THROW}px`;
    movement.right = right;
    movement.forward = -down;
  });

  for (const [id, up] of [['go-up', 1], ['go-down', -1]] as const) {
    const start = () => {
      onMove();
      movement.up = up;
    };
    whilePressed(get(id), start, () => (movement.up = 0));
  }

  /** Which way + or − is zooming now, in decades, and for how many seconds. */
  let zooming = 0;
  let held = 0;
  for (const [id, way] of [['zoom-in', -1], ['zoom-out', 1]] as const) {
    const start = () => {
      onMove();
      navigator.zoomBy(way * ZOOM_TAP);
      zooming = way;
      held = 0;
    };
    whilePressed(get(id), start, () => (zooming = 0));
  }

  get('fly').addEventListener('click', () => {
    onMove();
    if (navigator.mode === 'orbit') navigator.takeOff();
    else land();
  });

  // Hints and explanations stay out of the way until somebody asks for them.
  const help = get('help');
  help.addEventListener('click', () => help.setAttribute('aria-expanded', String(document.body.classList.toggle('help'))));

  // On small screens everything but the search box waits behind a button.
  const [menu, top] = [get('menu'), get('top')];
  const open = (on: boolean) => {
    top.classList.toggle('open', on);
    menu.setAttribute('aria-expanded', String(on));
  };
  menu.addEventListener('click', () => open(!top.classList.contains('open')));
  top.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !top.classList.contains('open')) return;
    open(false);
    menu.focus();
  });
  for (const [name, act] of Object.entries(switches)) {
    get(`switch-${name}`).addEventListener('click', () => {
      if (CLOSING.includes(name)) open(false);
      act();
    });
  }
  get('view').addEventListener('pointerdown', () => open(false));
  for (const link of top.querySelectorAll('nav a')) link.addEventListener('click', () => open(false));
  get<HTMLInputElement>('search-box').addEventListener('focus', () => open(false));

  fingers.addEventListener('change', nameSearch);
  onLanguage(nameSearch);
  nameSearch();

  return (seconds) => {
    // Flying also starts with a key or a link, and ends with a search or a double-tap.
    document.body.classList.toggle('flying', navigator.mode !== 'orbit');
    if (zooming === 0) return;
    held += seconds;
    navigator.zoomBy(zooming * seconds * Math.min(ZOOM_FAST, ZOOM_SLOW + held * ZOOM_GAIN));
  };
}

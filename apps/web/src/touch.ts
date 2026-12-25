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

export interface TouchOptions {
  navigator: Navigator;
  /** Called whenever somebody moves the camera. */
  onMove: () => void;
  /** What the switches in the menu do, by the end of their id. */
  switches: Record<'home' | 'night' | 'lines', () => void>;
}

/** A stick to move with, and buttons for what the keyboard does elsewhere. They only show where there are fingers. */
export function attachTouch({ navigator, onMove, switches }: TouchOptions): void {
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const { movement } = navigator;

  const [stick, knob] = [get('stick'), get('knob')];
  let from = { x: 0, y: 0 };
  const push = (x: number, y: number) => {
    const length = Math.max(1, Math.hypot(x, y) / THROW);
    const [right, down] = [x / length, y / length];
    knob.style.translate = `${right}px ${down}px`;
    movement.right = right / THROW;
    movement.forward = -down / THROW;
  };
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.setPointerCapture(event.pointerId);
    const { left, top, width, height } = stick.getBoundingClientRect();
    from = { x: left + width / 2, y: top + height / 2 };
    onMove();
    push(event.clientX - from.x, event.clientY - from.y);
  });
  stick.addEventListener('pointermove', (event) => {
    if (stick.hasPointerCapture(event.pointerId)) push(event.clientX - from.x, event.clientY - from.y);
  });
  // Also when the page is left or a call comes in.
  stick.addEventListener('lostpointercapture', () => push(0, 0));

  for (const [id, up] of [['go-up', 1], ['go-down', -1]] as const) {
    const button = get(id);
    const stop = () => (movement.up = 0);
    button.addEventListener('pointerdown', (event) => {
      button.setPointerCapture(event.pointerId);
      onMove();
      movement.up = up;
    });
    button.addEventListener('lostpointercapture', stop);
    button.addEventListener('click', ({ detail }) => {
      if (detail > 0) return;
      onMove();
      movement.up = up;
      window.setTimeout(stop, PULSE_MS);
    });
  }

  for (const [name, act] of Object.entries(switches)) get(`switch-${name}`).addEventListener('click', act);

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
  get('view').addEventListener('pointerdown', () => open(false));
  for (const link of top.querySelectorAll('nav a')) link.addEventListener('click', () => open(false));
  get<HTMLInputElement>('search-box').addEventListener('focus', () => open(false));

  const name = () => (get<HTMLInputElement>('search-box').placeholder = say(usesFingers() ? 'Search for anything' : 'Search for anything ( / )'));
  fingers.addEventListener('change', name);
  onLanguage(name);
  name();
}

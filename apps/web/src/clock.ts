import { onLanguage, say } from './language';
import { FIRST_MOMENT, LAST_MOMENT } from './place';

/** How fast time can run: a name, and how many seconds go by in one. */
export const SPEEDS: readonly [name: string, seconds: number][] = [
  ['Real time', 1],
  ['1 minute a second', 60],
  ['1 hour a second', 3600],
  ['1 day a second', 86_400],
  ['1 week a second', 604_800],
  ['1 month a second', 2_629_800],
  ['1 year a second', 31_557_600],
];
/** The first press on "faster" or "slower" starts with this: the sky visibly turns. */
const START = 1;
/** The picture is only drawn again once this many milliseconds of its own time have gone by. */
const STEP = 1000;

/** The moment being shown. It stands still until somebody lets it run. */
export class Clock {
  private time: number;
  /** Time that has gone by but has not been shown yet. */
  private waiting = 0;
  private moved = false;
  /** Which of the speeds is used, and which way time runs. */
  private speed = START;
  private direction: 1 | -1 = 1;
  running = false;
  /** Whether somebody has chosen this very moment. Otherwise it may run on by itself, to show how things move. */
  chosen: boolean;
  /** Somebody has changed something. */
  onChange: () => void = () => {};

  constructor(start: Date, chosen = false) {
    this.time = start.getTime();
    this.chosen = chosen;
  }

  get date(): Date {
    return new Date(this.time);
  }

  /** Go to another moment. */
  set date(date: Date) {
    this.time = Math.min(LAST_MOMENT, Math.max(FIRST_MOMENT, date.getTime()));
    this.waiting = 0;
    this.moved = true;
    this.chosen = true;
    this.onChange();
  }

  /** Shows another moment without anybody having asked for that very one. */
  show(date: Date): void {
    this.time = Math.min(LAST_MOMENT, Math.max(FIRST_MOMENT, date.getTime()));
    this.moved = true;
  }

  /** How many seconds go by in one, less than none if time runs backwards. */
  get pace(): number {
    return this.running ? SPEEDS[this.speed]![1] * this.direction : 0;
  }

  /** The last moment that can be shown. */
  readonly last = LAST_MOMENT;

  get description(): string {
    if (!this.running) return say('Paused');
    const speed = say(SPEEDS[this.speed]![0]);
    return this.direction < 0 ? say('{0}, backwards', speed) : speed;
  }

  toggle(): void {
    this.running = !this.running;
    this.chosen = true;
    this.onChange();
  }

  /** One step faster (1) or slower (-1). Slower than the slowest is backwards. */
  shift(by: 1 | -1): void {
    if (!this.running) {
      this.running = true;
      this.chosen = true;
      this.speed = START;
      this.direction = by;
    } else {
      const along = by * this.direction;
      if (along < 0 && this.speed === 0) this.direction = by;
      else this.speed = Math.min(SPEEDS.length - 1, Math.max(0, this.speed + along));
    }
    this.onChange();
  }

  /** Lets some seconds go by. Returns whether another moment is to be shown. */
  advance(seconds: number): boolean {
    if (this.running) {
      this.waiting += seconds * 1000 * SPEEDS[this.speed]![1] * this.direction;
      if (Math.abs(this.waiting) >= STEP) {
        const next = this.time + this.waiting;
        this.time = Math.min(LAST_MOMENT, Math.max(FIRST_MOMENT, next));
        this.waiting = 0;
        this.moved = true;
        // The planets are not known well enough beyond this.
        if (this.time !== next) this.toggle();
      }
    }
    const { moved } = this;
    this.moved = false;
    return moved;
  }
}

/** The buttons and the date at the top. */
export function attachTimeControls(clock: Clock): { update: () => void } {
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const [play, date, speed] = [get('time-play'), get<HTMLInputElement>('time'), get('time-speed')];
  const update = () => {
    const at = clock.date;
    // What people type stays until they are done.
    if (document.activeElement !== date || clock.running) date.value = new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  };
  clock.onChange = () => {
    update();
    play.textContent = clock.running ? '❚❚' : '▸';
    play.setAttribute('aria-label', say(clock.running ? 'Stop time' : 'Let time run'));
    play.title = say(clock.running ? 'Stop time (T)' : 'Let time run (T)');
    speed.textContent = clock.description;
  };
  get('time-back').addEventListener('click', () => clock.shift(-1));
  get('time-forward').addEventListener('click', () => clock.shift(1));
  play.addEventListener('click', () => clock.toggle());
  get('time-now').addEventListener('click', () => (clock.date = new Date()));
  date.addEventListener('focus', () => {
    if (clock.running) clock.toggle();
  });
  date.addEventListener('change', () => {
    const chosen = new Date(date.value);
    if (!Number.isNaN(chosen.getTime())) clock.date = chosen;
  });
  clock.onChange();
  onLanguage(() => clock.onChange());
  return { update };
}

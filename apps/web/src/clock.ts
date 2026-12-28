import { say } from './language';
import { FIRST_MOMENT, LAST_MOMENT } from './place';

/** How fast time can run: a name, and how many seconds go by in one. */
export const SPEEDS: readonly [name: string, seconds: number][] = [
  ['Real time', 1],
  ['1 minute a second', 60],
  ['10 minutes a second', 600],
  ['1 hour a second', 3600],
  ['1 day a second', 86_400],
  ['1 week a second', 604_800],
  ['1 month a second', 2_629_800],
  ['1 year a second', 31_557_600],
];
/** Time starts to run at this one: a day and a night go by in two and a half minutes. */
const START = 2;
/** The picture is only drawn again once this many milliseconds of its own time have gone by. */
const STEP = 1000;

/** The moment being shown. It stands still until somebody lets it run. */
export class Clock {
  private time: number;
  /** Time that has gone by but has not been shown yet. */
  private waiting = 0;
  private moved = false;
  private chosenSpeed = START;
  /** Which way time runs, or ran last. */
  private forwards = true;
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
    return SPEEDS[this.chosenSpeed]![1] * this.direction;
  }

  /** 1 if time runs forwards, -1 if backwards, and 0 if it stands still. */
  get direction(): 1 | 0 | -1 {
    return !this.running ? 0 : this.forwards ? 1 : -1;
  }

  /** Which of the speeds is used, or will be. */
  get speed(): number {
    return this.chosenSpeed;
  }

  set speed(index: number) {
    this.chosenSpeed = Math.min(SPEEDS.length - 1, Math.max(0, index));
    this.onChange();
  }

  /** The last moment that can be shown. */
  readonly last = LAST_MOMENT;

  get description(): string {
    if (!this.running) return say('Paused');
    const speed = say(SPEEDS[this.chosenSpeed]![0]);
    return this.forwards ? speed : say('{0}, backwards', speed);
  }

  /** Lets time run forwards (1) or backwards (-1), or stops it (0). */
  run(direction: 1 | 0 | -1): void {
    this.running = direction !== 0;
    if (direction !== 0) this.forwards = direction > 0;
    this.chosen = true;
    this.onChange();
  }

  /** Stops time, or lets it run the same way as before. */
  toggle(): void {
    this.run(this.running ? 0 : this.forwards ? 1 : -1);
  }

  /** Lets some seconds go by. Returns whether another moment is to be shown. */
  advance(seconds: number): boolean {
    if (this.running) {
      this.waiting += seconds * 1000 * this.pace;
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

/** How many pixels are drawn for each of the page along each side, at most. With fewer than the last, all of it is a blur. Edges are smooth without more than the first, and memory goes with the square. */
const RATIOS = [1.5, 1.25, 1, 0.85, 0.7];

/** Thirty views a second look smooth, and leave time for everything else. */
export const STILL = 1 / 30;
/** Seconds between two views from which on that is not reached, and below which there is room for more. */
const SLOW = 0.036;
const QUICK = 0.021;
/** So many views decide, and it takes more to dare more pixels than to give some up. */
const VIEWS_SLOW = 8;
const VIEWS_QUICK = 90;
/** Whoever turned out to be too slow for something tries it again after so many views, and each time after twice as many. */
const AGAIN_AFTER = 600;

/**
 * Keeps what moves at thirty views a second. Where a computer cannot keep up, it draws fewer pixels, a little at a time,
 * and more again once it can. How many pixels there are matters more to a graphics card than all else.
 */
export class Pace {
  /** How many pixels the screen has for each of the page. */
  private readonly ratio: number;
  /** Which of the `RATIOS`. */
  private step: number;
  private readonly first: number;
  /** How many views in a row took too long, more or less, and how many did not. */
  private slow = 0;
  private quick = 0;
  /** Too slow for this one, and for so many views from now. */
  private tooMuch = -1;
  private wait = 0;
  private patience = AGAIN_AFTER;
  private took = STILL / 2;
  /** Always as many pixels as there can be, however long that takes. */
  sharp = false;

  constructor(ratio: number) {
    this.ratio = ratio;
    // Not one that would change nothing.
    this.step = Math.max(0, RATIOS.findLastIndex((most) => most >= ratio));
    this.first = this.step;
  }

  /** The share of the pixels to draw with. Views of what is large do not change, because the stars in them are as large as a pixel. */
  share(small: boolean): number {
    return small ? this.shareAt(this.step) : 1;
  }

  /** Seconds that a view stays. Where even the fewest pixels take too long, there has to be time left for everything else. */
  get every(): number {
    return this.took < SLOW ? STILL : Math.min(0.25, 1.5 * this.took);
  }

  /** Call for each view that was drawn, with the seconds until the next could be, and whether it was one of something small. */
  drew(seconds: number, small: boolean): void {
    // A single one can take long for other reasons, such as something that has just arrived.
    this.took += 0.25 * (Math.min(seconds, 0.25) - this.took);
    if (!small || this.sharp) return;
    this.wait = Math.max(0, this.wait - 1);
    this.slow = seconds > SLOW ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.quick = seconds < QUICK ? this.quick + 1 : 0;
    if (this.slow >= VIEWS_SLOW && this.step < RATIOS.length - 1) {
      if (this.tooMuch === this.step) this.patience *= 2;
      [this.tooMuch, this.wait] = [this.step, this.patience];
      this.go(this.step + 1);
    } else if (this.quick >= VIEWS_QUICK && this.step > this.first && (this.step - 1 > this.tooMuch || this.wait === 0)) this.go(this.step - 1);
  }

  private shareAt(step: number): number {
    return Math.min(1, RATIOS[step]! / this.ratio);
  }

  private go(step: number): void {
    this.step = step;
    this.slow = this.quick = 0;
  }
}

import { mix, smooth } from './chance';

/** Where an animal is and which way it faces, for a share of a step. */
export type Way = (on: number) => { x: number; y: number; heading: number };

/** A foot: how far ahead of the middle and how far to the left it stands, and when it is lifted, as a share of a stride. */
export interface Foot {
  ahead: number;
  aside: number;
  when: number;
}

export interface Gait {
  feet: readonly Foot[];
  /** Metres from where a foot lands to where it lands next, for how many metres it goes in a second, and which part of that it is in the air. */
  stride: (speed: number) => number;
  swing: (speed: number) => number;
  /** How many strides it takes to turn right round. */
  turns: number;
}

export interface Footstep {
  x: number;
  y: number;
  heading: number;
  /** From 0 to 1, how far it is through the air, and through its time on the ground. One of them is always 0. */
  flown: number;
  stood: number;
}

const PIECES = 1600;

/**
 * Footsteps for any way, along which one may stop, turn and go backwards. A foot stays where it lands until it is lifted
 * again. All of it is known beforehand, so that a moment looks the same whichever way one gets to it.
 */
export class Steps {
  private readonly way: Way;
  private readonly gait: Gait;
  /** How many strides it has gone, and how fast it goes in metres a second, at even moments. */
  private readonly strides = new Float64Array(PIECES + 1);
  private readonly speeds = new Float64Array(PIECES + 1);

  /** `seconds` is how long all of it lasts. */
  constructor(way: Way, gait: Gait, seconds: number) {
    this.way = way;
    this.gait = gait;
    let before = way(0);
    for (let i = 1; i <= PIECES; i++) {
      const now = way(i / PIECES);
      const far = Math.hypot(now.x - before.x, now.y - before.y);
      const speed = (far * PIECES) / seconds;
      this.strides[i] = this.strides[i - 1]! + far / gait.stride(speed) + (Math.abs(now.heading - before.heading) / (2 * Math.PI)) * gait.turns;
      this.speeds[i] = speed;
      before = now;
    }
    this.speeds[0] = this.speeds[1]!;
  }

  private read(from: Float64Array, on: number): number {
    const at = Math.min(1, Math.max(0, on)) * PIECES;
    const i = Math.min(PIECES - 1, Math.floor(at));
    return mix(from[i]!, from[i + 1]!, at - i);
  }

  /** How many strides it has gone. */
  gone(on: number): number {
    return this.read(this.strides, on);
  }

  /** Metres a second. */
  speed(on: number): number {
    return this.read(this.speeds, on);
  }

  /** From 0 to 1, how much it is going rather than standing. */
  going(on: number): number {
    const reach = 0.004;
    return smooth(this.gone(on + reach) - this.gone(on - reach), 0.004, 0.09);
  }

  /** When it has gone so many strides. */
  private when(strides: number): number {
    if (strides <= 0) return 0;
    if (strides >= this.strides[PIECES]!) return 1;
    let [low, high] = [0, PIECES];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.strides[middle]! < strides) low = middle;
      else high = middle;
    }
    const gap = this.strides[high]! - this.strides[low]!;
    return (low + (gap > 0 ? (strides - this.strides[low]!) / gap : 0)) / PIECES;
  }

  /** Where a foot is. */
  foot({ ahead, aside, when }: Foot, on: number): Footstep {
    const gone = this.gone(on) - when;
    const count = Math.floor(gone);
    const through = gone - count;
    // As it was when this foot was lifted, or it would slide while it stands.
    const swingOf = (count: number) => this.gait.swing(this.speed(this.when(count + when)));
    const swing = swingOf(count);
    // It lands where it belongs half way through its time on the ground.
    const stand = (count: number) => {
      const { x, y, heading } = this.way(this.when(count + when + 0.5 * (1 + swingOf(count))));
      return { x: x + ahead * Math.cos(heading) - aside * Math.sin(heading), y: y + ahead * Math.sin(heading) + aside * Math.cos(heading), heading };
    };
    const to = stand(count);
    if (through >= swing) return { ...to, flown: 0, stood: (through - swing) / (1 - swing) };
    const from = stand(count - 1);
    const flown = through / swing;
    const share = smooth(flown, 0.06, 1);
    return { x: mix(from.x, to.x, share), y: mix(from.y, to.y, share), heading: mix(from.heading, to.heading, share), flown, stood: 0 };
  }

  /** Every time that a foot lands: when, where, and how fast the animal goes then. */
  landings(foot: Foot): { on: number; x: number; y: number; speed: number }[] {
    const all: { on: number; x: number; y: number; speed: number }[] = [];
    for (let count = 0; count + foot.when < this.gone(1); count++) {
      const lifted = this.when(count + foot.when);
      const speed = this.speed(lifted);
      const on = this.when(count + foot.when + this.gait.swing(speed));
      if (on >= 1) break;
      const { x, y } = this.foot(foot, on + 1e-5);
      all.push({ on, x, y, speed });
    }
    return all;
  }
}

/** Where a body is, for its feet. */
export interface Standpoint {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** A foot as the bones of an animal need it, along its own axes. `ball` is how high the ball of the foot is while it stands, `lifts` how high it goes, and `rolls` how far its heel is lifted, in radians. */
export function foothold({ x, y, heading, flown, stood }: Footstep, body: Standpoint, ground: number, { ball, lifts, rolls }: { ball: number; lifts: number; rolls: number }, out: { x: number; y: number; z: number; heel: number; toes: number; turn: number }): void {
  const [dx, dy] = [x - body.x, y - body.y];
  const [c, s] = [Math.cos(body.heading), Math.sin(body.heading)];
  const up = Math.sin(Math.PI * flown ** 0.8);
  out.x = c * dx + s * dy;
  out.y = -s * dx + c * dy;
  out.z = ground - body.z + ball + lifts * up;
  // It rolls off its toes, which hang down once it is in the air, and stretch out before it lands.
  out.heel = flown > 0 ? rolls * (1 - smooth(flown, 0.15, 0.85)) - 0.22 * rolls * Math.sin(Math.PI * smooth(flown, 0.55, 1)) : rolls * smooth(stood, 0.72, 1);
  out.toes = flown > 0 ? 0.7 * rolls * up : 0;
  out.turn = heading - body.heading;
}

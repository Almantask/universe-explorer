import { Vector3 } from 'three';

/*
 * The three quarks of a proton or neutron, held by a string of gluons that has the shape of a Y. However long it gets, it always
 * pulls as hard: about as much as the weight of 16 tonnes, or 1 gigaelectronvolt for each femtometre. The quarks are so light
 * that they always go at almost the speed of light, so the string only turns them around. In femtometres, gigaelectronvolts
 * and seconds in which light goes 0.3 femtometres, because everything is shown 10^24 times slower.
 */
const LIGHT = 0.3;
const PULL = 1;
/** Momentum that each starts with, which is about as much as quarks in a proton have. */
const START = 0.28;
/** Closer than this to where the strings meet, they pull less, in femtometres. */
const SOFT = 0.05;
const LONGEST_STEP = 1 / 60;
/** Seconds from one gluon that goes over to the next, how long it is on its way, and until the colours have changed. */
const GLUON_EVERY = 0.9;
const CROSSES_IN = 0.7;
const CHANGES_IN = 0.3;

/** A gluon on its way from one quark to another. They swap their colours when it gets there. */
export interface Gluon {
  from: number;
  to: number;
  /** From 0 when it leaves to 1. */
  share: number;
}

export class Quarks {
  /** Femtometres from the middle of the proton. */
  readonly at: Vector3[];
  /** Where the three strings meet, so that they are as short as they can be. */
  readonly joint = new Vector3();
  /** Which of the three colours each of them has. There is always one of each, which together is white. */
  readonly colors: number[] = [0, 1, 2];
  /** The colours that they had before, and how much of that is left, from 1 to 0. */
  readonly before: number[] = [0, 1, 2];
  changing = 0;
  gluon: Gluon | null = null;
  private readonly ways: Vector3[];
  private readonly random: () => number;
  private untilNext = GLUON_EVERY;

  constructor(start: readonly Vector3[], random: () => number = Math.random) {
    this.at = start.map((at) => at.clone());
    this.random = random;
    // Around, and each a little up or down, so that they do not stay in one plane. Together they stay where they are.
    const axis = new Vector3().crossVectors(start[0]!, start[1]!).normalize();
    const ways = start.map((at) => new Vector3().crossVectors(axis, at).normalize().addScaledVector(axis, random() - 0.5));
    const whole = ways.reduce((sum, way) => sum.add(way), new Vector3()).divideScalar(3);
    this.ways = ways.map((way) => way.sub(whole).multiplyScalar(START));
    for (let i = 0; i < 40; i++) this.meet();
  }

  /** How long the strings are together, in femtometres. */
  get string(): number {
    return this.at.reduce((sum, at) => sum + at.distanceTo(this.joint), 0);
  }

  /** In gigaelectronvolts: how fast they go, and how far the string is stretched. */
  get energy(): number {
    return this.ways.reduce((sum, way) => sum + way.length(), 0) + PULL * this.string;
  }

  advance(seconds: number): void {
    for (let left = seconds; left > 1e-6; left -= LONGEST_STEP) this.step(Math.min(left, LONGEST_STEP) * LIGHT);
    this.changing = Math.max(0, this.changing - seconds / CHANGES_IN);
    if (this.gluon && (this.gluon.share += seconds / CROSSES_IN) >= 1) {
      const { from, to } = this.gluon;
      const { colors, before } = this;
      before.splice(0, 3, ...colors);
      [colors[from], colors[to]] = [colors[to]!, colors[from]!];
      this.changing = 1;
      this.gluon = null;
    }
    this.untilNext -= seconds;
    if (this.untilNext > 0 || seconds <= 0) return;
    this.untilNext = CROSSES_IN + GLUON_EVERY * this.random();
    const from = Math.floor(3 * this.random());
    this.gluon = { from, to: (from + (this.random() < 0.5 ? 1 : 2)) % 3, share: 0 };
  }

  /** `far` is how far light goes in that time. */
  private step(far: number): void {
    const { at, ways, joint } = this;
    this.meet();
    const back = new Vector3();
    for (const [i, way] of ways.entries()) {
      back.subVectors(joint, at[i]!);
      way.addScaledVector(back, (PULL * far) / Math.hypot(back.length(), SOFT));
      at[i]!.addScaledVector(way, far / Math.max(way.length(), 1e-3));
    }
    // Nothing pushes the proton as a whole, so its middle stays.
    const middle = at.reduce((sum, one) => sum.add(one), new Vector3()).multiplyScalar(-0.2 * far);
    for (const one of at) one.add(middle);
  }

  /** Brings the joint a little closer to the point from which the ways to all three are shortest together. */
  private meet(): void {
    const { at, joint } = this;
    for (let round = 0; round < 3; round++) {
      let whole = 0;
      const next = new Vector3();
      for (const one of at) {
        const share = 1 / Math.hypot(one.distanceTo(joint), SOFT);
        next.addScaledVector(one, share);
        whole += share;
      }
      joint.copy(next.divideScalar(whole));
    }
  }
}

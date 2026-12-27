import { Vector3 } from 'three';
import type { Crystal, Glow } from '@universe/layers';

/** Lights up places among atoms where light has left its energy. Call it with the seconds since the last time and what is in view. */
export type Energy = (seconds: number, middle: Vector3) => readonly Glow[];

/** Molecules that bend are shown this many times slower than in truth, and crystals that tremble a little more. */
const SLOWER = { bending: 3e12, trembling: 1e13 };

/** From this many nanometres away on, energy gets lost sooner than it reaches the next chlorophyll. */
const FORSTER = 5.5;
/** Seconds that a chlorophyll could keep the energy if there was no other. */
const KEEPS = 5e-9;
/** How often energy hops between two chlorophylls that lie so many nanometres apart, in each second of truth. */
export const hopsAcross = (apart: number): number => (FORSTER / apart) ** 6 / KEEPS;

/** How many are on their way at the same time. In truth one would wait for centuries at this pace. */
const WALKERS = 2;
const STAYS_WITHIN = 5;
/** The green molecules this near to the group that splits water are those where the energy pulls an electron loose. */
const GOAL = 2.3;

interface Walker {
  at: number;
  before: number;
  /** Seconds since it got there, until it hops on, and whether it has arrived. */
  since: number;
  until: number;
  ends: boolean;
}

/** In a leaf, energy hops from one chlorophyll to the next until it comes to where it can be used. */
export function hopping(crystal: Crystal, random: () => number = Math.random): Energy {
  let greens: Vector3[] = [];
  let goals = new Set<number>();
  const walkers: Walker[] = [];
  const find = () => {
    const all = (element: string) => Array.from(crystal.kinds, (kind, i) => (crystal.looks[kind]!.element === element ? crystal.atom([0, 0, 0], i)!.position : [])).flat();
    // There is one atom of magnesium in the middle of each of them.
    greens = all('Mg');
    const splits = all('Mn');
    goals = new Set(greens.flatMap((green, i) => (splits.some((group) => group.distanceTo(green) < GOAL) ? [i] : [])));
  };
  const ratesFrom = (from: number) => greens.map((green, i) => (i === from ? 0 : hopsAcross(green.distanceTo(greens[from]!))));
  const near = (middle: Vector3) => greens.flatMap((green, i) => (green.distanceTo(middle) < STAYS_WITHIN ? [i] : []));
  /** When and where it hops next are both up to chance. */
  const wait = (walker: Walker) => {
    walker.ends = goals.has(walker.at);
    walker.until = walker.ends ? 1.6 : (-Math.log(1 - random()) / ratesFrom(walker.at).reduce((sum, rate) => sum + rate, 0)) * SLOWER.bending;
  };
  const hop = (walker: Walker, middle: Vector3) => {
    const rates = ratesFrom(walker.at);
    let left = random() * rates.reduce((sum, rate) => sum + rate, 0);
    const next = rates.findIndex((rate) => (left -= rate) < 0);
    // It goes on out of sight, and light falls on another one.
    if (walker.ends || next < 0 || greens[next]!.distanceTo(middle) > 1.4 * STAYS_WITHIN) return start(walker, middle);
    Object.assign(walker, { before: walker.at, at: next, since: 0 });
    wait(walker);
  };
  const start = (walker: Walker, middle: Vector3) => {
    const some = near(middle);
    Object.assign(walker, { before: -1, at: some[Math.floor(random() * some.length)]!, since: -2.5 * random() });
    wait(walker);
  };
  return (seconds, middle) => {
    if (greens.length === 0) find();
    if (near(middle).length === 0) return [];
    while (walkers.length < WALKERS) {
      const walker: Walker = { at: 0, before: -1, since: 0, until: 0, ends: false };
      start(walker, middle);
      walkers.push(walker);
    }
    return walkers.flatMap((walker) => {
      walker.since += seconds;
      if (walker.since > walker.until + 0.15) hop(walker, middle);
      if (greens[walker.at]!.distanceTo(middle) > 2 * STAYS_WITHIN) start(walker, middle);
      const { at, before, since, until, ends } = walker;
      if (since < 0) return [];
      // It goes over in no time, but the eye needs a moment to follow.
      const comes = Math.min(1, since / 0.12);
      const strength = ends ? comes * 2 * (1 - since / (until + 0.15)) : comes * (0.85 + 0.15 * Math.cos(9 * since));
      const glows: Glow[] = [{ at: greens[at]!, strength, ring: 0, width: ends ? 0.5 + 0.7 * since : 0.62 }];
      if (before >= 0 && since < 0.45) glows.push({ at: greens[before]!, strength: (1 - since / 0.45) ** 2, ring: 0, width: 0.62 });
      return glows;
    });
  };
}

/** Free electrons in silicon at room temperature go so many metres in a second. */
const THERMAL = 2.3e5;

/** In a solar panel, light pulls an electron out of a bond. It is gone in no time, spread out like a wave. */
export function freeing(crystal: Crystal, random: () => number = Math.random): Energy {
  const pace = (THERMAL / SLOWER.trembling) * 1e9;
  let [since, until] = [0, 1.5];
  const at = new Vector3(Infinity, 0, 0);
  return (seconds, middle) => {
    since += seconds;
    if (since > until) {
      // Somewhere in view, a little below the surface.
      const about = middle.clone().add(new Vector3(random() - 0.5, random() - 0.5, -0.2 * random()).multiplyScalar(2.4));
      crystal.forEachNear(about, 0.4, (_i, _j, _k, _n, x, y, z) => at.set(x, y, z));
      since = 0;
      until = 2.5 + 3 * random();
    }
    if (!Number.isFinite(at.x) || since > 1) return [];
    const spread = pace * since;
    return [
      { at, strength: 1.8 * Math.exp(-since / 0.16), ring: 0, width: 0.3 },
      { at, strength: 1.3 * Math.min(1, since / 0.03) * Math.exp(-since / 0.2), ring: spread, width: 0.25 + 0.3 * spread },
    ];
  };
}

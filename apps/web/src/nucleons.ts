import { Vector3 } from 'three';
import type { Nucleon } from './particles';

/*
 * In a nucleus, protons and neutrons go as fast as they must to be that close together: up to a quarter as fast as light.
 * That is 0.75 femtometres in a second when everything is shown 10^23 times slower. All in femtometres and such seconds.
 */
const USUAL_SPEED = 0.55;
/** They pull at each other from a little further than two of them are wide, and push each other away when they overlap by much. */
const [PULLS_UNTIL, PULL] = [2.7, 0.7];
const [PUSHES_UNTIL, PUSH] = [1.55, 16];
/** How hard the edge of the nucleus holds them back. */
const HOLDS = 5;
/** What a proton turns into a neutron with, and a neutron into a proton, takes this long to cross over at nearly the speed of light. */
const CROSSES_IN = 0.5;
const CROSSES_WITHIN = 2.4;
/** Seconds from one such swap to the next, and until the colours have changed. */
const SWAPS_EVERY = 1.1;
const CHANGES_IN = 0.35;
const LONGEST_STEP = 1 / 50;

/** Something on its way between two nucleons, which both change when it arrives. */
export interface Pion {
  from: number;
  to: number;
  /** From 0 when it leaves to 1. */
  share: number;
}

/** Protons and neutrons that rush about in a nucleus. The one that is looked at stays where it is. */
export class Nucleons {
  /** Where each is now. */
  readonly at: Vector3[];
  /** How much of its former kind each still looks like, from 1 to 0. */
  readonly changing: Float32Array;
  readonly pions: Pion[] = [];
  private readonly home: readonly Nucleon[];
  private readonly ways: Vector3[];
  private readonly random: () => number;
  private readonly room: number;
  private held: number;
  private untilSwap = SWAPS_EVERY;

  constructor(home: readonly Nucleon[], held: number, random: () => number = Math.random) {
    this.home = home;
    this.held = held;
    this.random = random;
    this.at = home.map(({ at }) => at.clone());
    this.changing = new Float32Array(home.length);
    this.room = Math.max(...home.map(({ at }) => at.length()));
    this.ways = home.map(() => new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).setLength(USUAL_SPEED));
  }

  /** Has another one stay in place, for which it first has to get back there. */
  hold(index: number): void {
    this.held = index;
  }

  advance(seconds: number): void {
    if (this.at.length < 2) return;
    for (let left = seconds; left > 1e-6; left -= LONGEST_STEP) this.step(Math.min(left, LONGEST_STEP));
    this.swap(seconds);
  }

  private step(seconds: number): void {
    const { at, ways, held, room } = this;
    const gap = new Vector3();
    for (let i = 0; i < at.length; i++) {
      for (let j = 0; j < i; j++) {
        gap.subVectors(at[i]!, at[j]!);
        const apart = Math.max(0.05, gap.length());
        if (apart > PULLS_UNTIL) continue;
        const force = apart < PUSHES_UNTIL ? PUSH * (PUSHES_UNTIL - apart) : -PULL * Math.sin((Math.PI * (apart - PUSHES_UNTIL)) / (PULLS_UNTIL - PUSHES_UNTIL));
        gap.multiplyScalar((force * seconds) / apart);
        ways[i]!.add(gap);
        ways[j]!.sub(gap);
      }
    }
    let energy = 0;
    for (const [i, way] of ways.entries()) {
      const place = at[i]!;
      const over = place.length() - room;
      if (over > 0) way.addScaledVector(place, (-HOLDS * over * seconds) / place.length());
      energy += way.lengthSq();
    }
    // As fast as before on average, whatever they bump into.
    const share = 1 + 2 * seconds * (USUAL_SPEED / Math.sqrt(energy / ways.length) - 1);
    for (const [i, way] of ways.entries()) {
      way.multiplyScalar(share);
      if (i !== held) at[i]!.addScaledVector(way, seconds);
      else at[i]!.lerp(this.home[i]!.at, 1 - Math.exp(-5 * seconds));
    }
  }

  /**
   * Now and then a proton and a neutron beside each other swap what they are. As all protons are alike, that is the same as
   * if they had swapped places: so each keeps its number and what it is, and goes on from where the other one was.
   */
  private swap(seconds: number): void {
    const { at, ways, home, held, pions, changing } = this;
    for (let i = 0; i < changing.length; i++) changing[i] = Math.max(0, changing[i]! - seconds / CHANGES_IN);
    for (const pion of pions) pion.share += seconds / CROSSES_IN;
    for (const { from, to } of pions.filter(({ share }) => share >= 1)) {
      if (from === held || to === held) continue;
      [at[from], at[to]] = [at[to]!, at[from]!];
      [ways[from], ways[to]] = [ways[to]!, ways[from]!];
      changing[from] = changing[to] = 1;
    }
    pions.splice(0, pions.length, ...pions.filter(({ share }) => share < 1));
    this.untilSwap -= seconds;
    if (this.untilSwap > 0 || seconds <= 0) return;
    this.untilSwap = SWAPS_EVERY * (0.5 + this.random());
    const busy = new Set([held, ...pions.flatMap(({ from, to }) => [from, to])]);
    const from = Math.floor(this.random() * at.length);
    if (busy.has(from)) return;
    const to = at.findIndex((place, i) => !busy.has(i) && home[i]!.proton !== home[from]!.proton && place.distanceTo(at[from]!) < CROSSES_WITHIN);
    if (to >= 0) pions.push({ from, to, share: 0 });
  }
}

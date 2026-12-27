import { Vector3 } from 'three';
import WAVES from './electrons.json';

/** An electron wave takes as many seconds to swing as this divided by its energy in electronvolts. */
export const PLANCK = 4.1357e-15;
/** The waves are known from so many picometres to so many from the nucleus. */
export const [WAVES_FROM, WAVES_TO] = [WAVES.from, WAVES.to];

/**
 * Where the electrons of an atom can be found. How far out was worked out with quantum mechanics by pipeline/electrons.py,
 * and in which directions follows from the well-known shapes of the waves that fit around a nucleus. Where atoms share
 * electrons, the waves are mixed so that they point at the neighbours, as chemists have done since Linus Pauling.
 */

/** One wave around the nucleus. */
export interface Orbital {
  /** Counted from the inside, from 0. */
  shell: number;
  /** So many of the electrons, on average. */
  electrons: number;
  /** What it is, for its label. */
  kind: 'sphere' | 'dumbbell' | 'clover' | 'bond' | 'lone pair' | 'double bond';
  /** How firmly it is held, in electronvolts, which is also how fast the wave swings. */
  volts: number;
  /** Which way it points, if it does. And what it looks like: 0 for a ball, 1 for something along the axis, and then the five clovers. */
  axis: Vector3 | null;
  shape: number;
  /** Picometres from the nucleus: half of the time the electron is nearer than this, and 999 times out of a thousand nearer than that. */
  half: number;
  reach: number;
  /** How high the wave is so many picometres from the nucleus: the part that is the same all around, and the one that has a shape. */
  wave(away: number): [number, number];
  /** One of the places where it could be, and whether there is a crest or a trough of the wave. */
  sample(random: () => number): { at: Vector3; sign: number };
}

type Name = '1s' | '2s' | '2p' | '3s' | '3p' | '3d' | '4s';

/** How a wave goes up and down with the distance from the nucleus. */
class Radial {
  readonly volts: number;
  private readonly heights: Float64Array;
  /** The share of the time that the electron is nearer than each of the steps. */
  private readonly nearer: Float64Array;

  constructor({ eV, wave }: { eV: number; wave: number[] }) {
    this.volts = eV;
    // In the file are the heights times the distance. The square of that says how often it is there.
    this.nearer = new Float64Array(wave.length);
    for (let i = 1; i < wave.length; i++) this.nearer[i] = this.nearer[i - 1]! + ((wave[i]! ** 2 + wave[i - 1]! ** 2) / 2) * (stepAt(i) - stepAt(i - 1));
    const whole = this.nearer.at(-1)!;
    this.nearer = this.nearer.map((share) => share / whole);
    this.heights = Float64Array.from(wave, (height, i) => height / Math.sqrt(whole) / stepAt(i));
  }

  at(away: number): number {
    const at = Math.min(this.heights.length - 1.001, Math.max(0, (Math.log(away / WAVES_FROM) / Math.log(WAVES_TO / WAVES_FROM)) * (this.heights.length - 1)));
    const i = Math.floor(at);
    return this.heights[i]! + (this.heights[i + 1]! - this.heights[i]!) * (at - i);
  }

  /** How many picometres from the nucleus it stays for this share of the time. */
  within(share: number): number {
    let [low, high] = [0, this.nearer.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.nearer[middle]! > share) high = middle;
      else low = middle;
    }
    const [near, far] = [this.nearer[low]!, this.nearer[high]!];
    return stepAt(low) + (stepAt(high) - stepAt(low)) * Math.min(1, Math.max(0, (share - near) / Math.max(1e-12, far - near)));
  }
}
const stepAt = (i: number) => WAVES_FROM * (WAVES_TO / WAVES_FROM) ** (i / (STORED - 1));
const STORED = WAVES.atoms.H['1s'].wave.length;

const radials = new Map<string, Radial>();
function radialOf(element: string, name: Name): Radial {
  const key = element + name;
  let radial = radials.get(key);
  if (!radial) radials.set(key, (radial = new Radial((WAVES.atoms as unknown as Record<string, Record<string, { eV: number; wave: number[] }>>)[element]![name]!)));
  return radial;
}

/**
 * Electrons that belong to the atom alone, and those that it shares with its neighbours if there are any. Metals are without
 * the outermost ones, which they give away or which belong to the whole piece, and chlorine has the one that it takes.
 */
const FILLED: Record<string, { own: Partial<Record<Name, number>>; shared?: [Name, Name, number] }> = {
  H: { own: {}, shared: ['1s', '1s', 1] },
  C: { own: { '1s': 2 }, shared: ['2s', '2p', 4] },
  N: { own: { '1s': 2 }, shared: ['2s', '2p', 5] },
  O: { own: { '1s': 2 }, shared: ['2s', '2p', 6] },
  Na: { own: { '1s': 2, '2s': 2, '2p': 6 } },
  Mg: { own: { '1s': 2, '2s': 2, '2p': 6 } },
  Al: { own: { '1s': 2, '2s': 2, '2p': 6 } },
  Si: { own: { '1s': 2, '2s': 2, '2p': 6 }, shared: ['3s', '3p', 4] },
  P: { own: { '1s': 2, '2s': 2, '2p': 6 }, shared: ['3s', '3p', 5] },
  S: { own: { '1s': 2, '2s': 2, '2p': 6 }, shared: ['3s', '3p', 6] },
  Cl: { own: { '1s': 2, '2s': 2, '2p': 6, '3s': 2, '3p': 6 } },
  K: { own: { '1s': 2, '2s': 2, '2p': 6, '3s': 2, '3p': 6 } },
  Ca: { own: { '1s': 2, '2s': 2, '2p': 6, '3s': 2, '3p': 6 } },
  Mn: { own: { '1s': 2, '2s': 2, '2p': 6, '3s': 2, '3p': 6, '3d': 5 } },
  Fe: { own: { '1s': 2, '2s': 2, '2p': 6, '3s': 2, '3p': 6, '3d': 6 } },
};

/** How many electrons are drawn in each shell. */
export function shellsOf(element: string): number[] {
  const { own, shared } = FILLED[element]!;
  const shells: number[] = [];
  for (const [name, count] of [...Object.entries(own), ...(shared ? [[shared[0], shared[2]] as const] : [])]) {
    const shell = Number(name[0]) - 1;
    shells[shell] = (shells[shell] ?? 0) + count;
  }
  return shells;
}

/** Bonds that are shorter than so many picometres are double: the atoms share four electrons instead of two. */
const DOUBLE: Record<string, number> = { C: 129, N: 131, O: 129, S: 160, P: 0, Si: 0 };
/** Three neighbours lie in one plane with the atom if the angles between them are at least about as large as this. */
const FLAT = (114.5 * Math.PI) / 180;

/**
 * All the waves around a nucleus, from the inside out. `bonds` are the ways to the atoms that it shares electrons with, in
 * picometres. Hydrogen is often missing among them, because it can hardly be seen with X-rays.
 */
export function orbitalsOf(element: string, bonds: readonly Vector3[] = []): Orbital[] {
  const { own, shared } = FILLED[element]!;
  const found = Object.entries(own).flatMap(([name, count]) => {
    const radial = radialOf(element, name as Name);
    const shapes = ANGLES[name[1] as 's' | 'p' | 'd'];
    return shapes.map(({ kind, axis, shape, wave, most }): Orbital => ({
      shell: Number(name[0]) - 1,
      electrons: count / shapes.length,
      kind,
      volts: radial.volts,
      axis,
      shape,
      half: radial.within(0.5),
      reach: radial.within(0.999),
      wave: (away) => (shape === 0 ? [radial.at(away), 0] : [0, radial.at(away)]),
      sample(random) {
        const away = radial.within(random());
        const at = pick(random, wave, most);
        return { sign: Math.sign(wave(at) * radial.at(away)) || 1, at: at.multiplyScalar(away) };
      },
    }));
  });
  if (!shared) return found;
  const [round, long, count] = shared;
  const [s, p] = [radialOf(element, round), radialOf(element, long)];
  const shell = Number(round[0]) - 1;
  const mixed = (axis: Vector3, share: number, electrons: number, kind: Orbital['kind']): Orbital => {
    const [a, b] = [Math.sqrt(share), Math.sqrt(1 - share)];
    return {
      shell,
      electrons,
      kind,
      volts: share * s.volts + (1 - share) * p.volts,
      axis,
      shape: 1,
      half: share * s.within(0.5) + (1 - share) * p.within(0.5),
      reach: Math.max(s.within(0.999), p.within(0.999)),
      wave: (away) => [a * s.at(away), b * p.at(away)],
      sample(random) {
        const away = (random() < share ? s : p).within(random());
        const [one, other] = [a * s.at(away), b * Math.sqrt(3) * p.at(away)];
        const wave = (way: Vector3) => one + other * way.dot(axis);
        const at = pick(random, wave, (Math.abs(one) + Math.abs(other)) ** 2);
        return { sign: Math.sign(wave(at)) || 1, at: at.multiplyScalar(away) };
      },
    };
  };
  if (element === 'H') {
    // It is only pulled a little towards its neighbour.
    const [bond] = bonds;
    return [bond ? mixed(bond.clone().normalize(), 0.93, 1, 'bond') : mixed(new Vector3(0, 0, 1), 1, 1, 'sphere')];
  }
  const near = [...bonds].sort((one, other) => one.length() - other.length()).slice(0, 4);
  const ways = near.map((bond) => bond.clone().normalize());
  const angles = ways.flatMap((one, i) => ways.slice(0, i).map((other) => one.angleTo(other)));
  // With a double bond, or where electrons go round in a ring, three of the waves lie in a plane and one stands on it.
  const flat = ['C', 'N', 'O'].includes(element) && (near.length === 3 ? Math.min(...angles) > FLAT - 0.12 && sum(angles) > 3 * FLAT + 0.02 : near.length === 2 ? element !== 'O' && angles[0]! > FLAT : near.length === 1 && near[0]!.length() < DOUBLE[element]!);
  const all = spreadOut(ways, flat ? 3 : 4);
  const upright = flat ? { electrons: element === 'N' && near.length === 3 ? 2 : 1, axis: new Vector3().crossVectors(all[0]!, all[1]!).normalize() } : null;
  // One electron goes into each bond, or a little more or less. The others stay with the atom, in pairs.
  const left = count - (upright?.electrons ?? 0);
  const free = all.length - near.length;
  const alone = ['N', 'O', 'S'].includes(element);
  const each = free > 0 && alone ? 1 : left / all.length;
  return [
    ...found,
    ...all.map((axis, i) => mixed(axis, flat ? 1 / 3 : 1 / 4, i < near.length ? each : (left - each * near.length) / free, i < near.length || !alone ? 'bond' : 'lone pair')),
    ...(upright ? [{ ...mixed(upright.axis, 0, upright.electrons, 'double bond') }] : []),
  ];
}

const sum = (list: readonly number[]) => list.reduce((whole, one) => whole + one, 0);

/** Adds directions to some that are given until there are enough, as far apart as they can be. */
export function spreadOut(given: readonly Vector3[], count: number): Vector3[] {
  const all = given.map((one) => one.clone());
  // Anything will do to start from, but not opposite to what is there, or it would stay there.
  for (let i = all.length; i < count; i++) all.push(new Vector3(Math.sin(2.1 * i + 0.4), Math.cos(3.7 * i + 1.1), Math.sin(5.3 * i + 2.2)).normalize());
  const push = new Vector3();
  for (let round = 0; round < 400; round++) {
    for (let i = given.length; i < count; i++) {
      push.set(0, 0, 0);
      for (const [j, other] of all.entries()) if (j !== i) push.addScaledVector(all[i]!.clone().sub(other), 1 / Math.max(0.05, all[i]!.distanceTo(other)) ** 3);
      all[i]!.addScaledVector(push, 0.1).normalize();
    }
  }
  return all;
}

const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const;
/** How strong each wave is in each direction, so that its square is 1 on average, and the most that the square gets to. */
const ANGLES: Record<'s' | 'p' | 'd', { kind: Orbital['kind']; axis: Vector3 | null; shape: number; wave: (way: Vector3) => number; most: number }[]> = {
  s: [{ kind: 'sphere', axis: null, shape: 0, wave: () => 1, most: 1 }],
  p: axes.map((axis) => ({ kind: 'dumbbell', axis, shape: 1, wave: (way) => Math.sqrt(3) * way.dot(axis), most: 3 })),
  d: [
    ...([[0, 1], [1, 2], [0, 2]] as const).map(([i, j], n) => ({ kind: 'clover' as const, axis: axes[i].clone().add(axes[j]).normalize(), shape: 2 + n, wave: (way: Vector3) => Math.sqrt(15) * way.getComponent(i) * way.getComponent(j), most: 3.75 })),
    { kind: 'clover', axis: axes[0], shape: 5, wave: ({ x, y }) => (Math.sqrt(15) / 2) * (x * x - y * y), most: 3.75 },
    { kind: 'clover', axis: axes[2], shape: 6, wave: ({ z }) => (Math.sqrt(5) / 2) * (3 * z * z - 1), most: 5 },
  ],
};

/** A direction, as often as the square of the wave is large there. */
function pick(random: () => number, wave: (way: Vector3) => number, most: number): Vector3 {
  for (;;) {
    const way = direction(random);
    if (random() * most <= wave(way) ** 2) return way;
  }
}

export function direction(random: () => number): Vector3 {
  const z = 2 * random() - 1;
  const turn = 2 * Math.PI * random();
  const level = Math.sqrt(1 - z * z);
  return new Vector3(level * Math.cos(turn), level * Math.sin(turn), z);
}

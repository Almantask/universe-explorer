import { hills, mix, rough, smooth, track } from './chance';
import type { Land } from './land';

/*
 * A burnt forest under a sky full of dust, some 66 million years ago: where everything is and when it moves. It is only numbers, so
 * that the view can be told where to look before any of it has been made. The middle of the stage is a place in the ash that the view
 * goes down to, until single grains are as large as boulders.
 */

/** How far through it is. It is over a little before its step is, so that the view can leave. */
export const dustAt = (share: number): number => Math.min(1, 1.12 * share);

type Point = readonly [number, number, number];

/** Where a burrow opens in a low bank, below the roots of a burnt tree, and how wide it is. */
export const BURROW = { from: [-0.5, 0, 0.034], to: [-0.8, 0.015, 0.03], end: [-1.2, 0.1, -0.12], wide: 0.036 } as const satisfies Record<string, Point | number>;
export const STUMP: Point = [-1.3, 0.12, 0.2];
/** A trunk that has fallen, and still glows inside, and where most of its light comes from. */
export const LOG = { from: [-0.32, 0.93, 0.07], to: [2.3, 0.52, 0.12], thick: 0.095 } as const;
export const EMBER: Point = [0.3, 0.66, 0.17];
export const FERN: Point = [-0.17, -0.15, 0];
export const HORNED_AT: Point = [-8.6, 2.2, 0];

/** How high the bank is. */
function bank(x: number, y: number): number {
  const off = Math.hypot(x + 1.27, 0.82 * (y - 0.04)) + 0.1 * (rough(4.1 * x + 3, 4.1 * y + 7, 2) - 0.5);
  return 0.19 * smooth(off, 0.73, 0.49) + 0.12 * smooth(off, 0.6, 0.1);
}
/** The finest bumps are half a millimetre wide, and only there where one gets that close. */
const FINEST = 0.0005;
function bumps(x: number, y: number): number {
  const off = Math.hypot(x, y);
  let sum = 0;
  for (let i = 0, wide = FINEST; i < 8; i++, wide *= 2) {
    // Wide ones begin further out, or the middle would lie in a hollow or on a slope.
    const near = smooth(off, 42 * wide, 14 * wide) * smooth(off, 0.4 * wide, 4 * wide);
    if (near > 0) sum += near * 0.2 * wide * (hills(x / wide + 7.3 * i, y / wide - 3.1 * i + 40) - 0.5);
  }
  return sum;
}
const lies = (x: number, y: number): number => {
  const off = Math.hypot(x, y);
  return 1.7 * (rough(0.03 * x + 4, 0.03 * y + 9, 4) - 0.5) * smooth(off, 2, 16) + 0.12 * (rough(0.33 * x + 2, 0.33 * y, 3) - 0.5) * smooth(off, 0.6, 3) + 0.022 * (rough(3.3 * x, 3.3 * y + 5, 3) - 0.5) * smooth(off, 0.06, 0.5);
};
/** Ash has blown against whatever lies there. */
const drift = (x: number, y: number): number => 0.5 * Math.exp(-(((x - HORNED_AT[0]) / 2.6) ** 2) - ((y - HORNED_AT[1] + 0.6) / 1.5) ** 2) + 0.045 * Math.exp(-(((y - 0.78 + 0.157 * x) / 0.13) ** 2)) * smooth(x, -0.4, -0.1) * smooth(x, 2.6, 2.1);

export const ASHLAND: Land = {
  high: (x, y) => bank(x, y) + lies(x, y) + bumps(x, y) + drift(x, y) + smooth(Math.hypot(x, y), 300, 3000) * 160 * rough(x * 0.0009 + 3, y * 0.0009, 4) ** 2,
  // How much of the ground is black rather than grey with ash.
  green: (x, y) => smooth(rough(0.35 * x + 20, 0.35 * y, 4), 0.42, 0.66) * smooth(Math.hypot(x, y), 0.03, 0.8),
};
/** The piece of the bank that is sculpted, so that there can be a hole in it, and from 0 to 1, how far inside of that a place is. */
export const BANK = { from: [-1.06, -0.42], to: [-0.44, 0.42] } as const;
export const inBank = (x: number, y: number, edge = 0.05): number => {
  const off = Math.min(x - BANK.from[0], BANK.to[0] - x, y - BANK.from[1], BANK.to[1] - y);
  return smooth(off, 0, edge);
};

/** What the animal does: how far east its middle is, how low it keeps, how far it stretches, sits, and nibbles, and its head. */
const animal = track([
  // on, x, low, stretch, sits, nibbles, nod, turn, tilt, ears
  [0, -1.0, 1, 0, 0, 0, 0, 0, 0, 0],
  [0.19, -0.95, 1, 0.5, 0, 0, 0, 0, 0, 0.6],
  [0.215, -0.735, 1, 1, 0, 0, 0.05, 0, 0, 0.5],
  [0.25, -0.72, 1, 1, 0, 0, -0.05, 0.35, 0.1, 0],
  [0.29, -0.69, 0.8, 1, 0, 0, -0.1, -0.35, -0.12, 0],
  [0.305, -0.67, 0.7, 0.9, 0, 0, -0.02, 0.2, 0.05, 0],
  [0.32, -0.665, 0.7, 0.9, 0, 0, -0.2, 0.05, 0, 0],
  // A flake of ash comes down on its nose.
  [0.336, -0.665, 0.7, 0.9, 0, 0, -0.22, 0.05, 0, 0],
  [0.34, -0.705, 1, 0.2, 0, 0, 0.22, 0, 0.3, 1],
  [0.344, -0.71, 1, 0.2, 0, 0, 0.22, 0, -0.35, 1],
  [0.348, -0.71, 1, 0.3, 0, 0, 0.18, 0, 0.3, 1],
  [0.353, -0.71, 1, 0.4, 0, 0, 0.1, 0, 0, 0.6],
  [0.37, -0.695, 0.9, 0.8, 0, 0, 0, 0.2, 0, 0.1],
  [0.386, -0.62, 0.5, 0.6, 0, 0, 0.1, -0.1, 0, 0],
  [0.402, -0.52, 0.3, 0.3, 0, 0, 0.25, 0, 0, 0],
  [0.41, -0.5, 0.4, 0.6, 0, 0, 0.75, 0, 0, 0],
  [0.417, -0.5, 0.4, 0.5, 0.1, 0, 0.6, 0, 0, 0],
  [0.43, -0.51, 0, 0, 1, 0.3, 0.1, 0, 0, 0],
  [0.443, -0.51, 0, 0, 1, 1, 0.05, 0.12, 0, 0],
  [0.6, -0.51, 0, 0, 1, 1, 0, 0, 0, 0],
  [0.63, -0.51, 0, 0, 0, 0, 0, 0, 0, 0],
  [0.66, -0.95, 1, 0.2, 0, 0, 0, 0, 0, 0.5],
  [0.8, -0.95, 1, 0.5, 0, 0, 0, 0, 0, 0.5],
  [0.835, -0.73, 1, 1, 0, 0, 0, 0, 0, 0.3],
  [0.87, -0.64, 0.6, 1, 0, 0, -0.15, -0.35, 0, 0],
  [0.92, -0.58, 0.2, 0.8, 0.25, 0, -0.35, -0.5, 0.05, 0],
  [1, -0.58, 0.2, 0.7, 0.3, 0, -0.38, -0.55, 0, 0],
]);
export interface AnimalNow {
  x: number;
  y: number;
  low: number;
  stretch: number;
  sits: number;
  nibbles: number;
  nod: number;
  turn: number;
  tilt: number;
  ears: number;
}
export function animalAt(on: number): AnimalNow {
  const [x, low, stretch, sits, nibbles, nod, turn, tilt, ears] = animal(on) as [number, number, number, number, number, number, number, number, number];
  return { x, y: 0.012 * smooth(x, -0.7, -0.5), low, stretch, sits, nibbles, nod, turn, tilt, ears };
}
/** How high the ground is that it stands on. In its burrow, that is the floor of it rather than the bank above. */
export const treads = (x: number, y: number): number => mix(ASHLAND.high(x, y), 0.004 - 0.1 * smooth(x, -0.8, -1.1), smooth(x, -0.52, -0.6));
/** When the flake lands, and the seed is picked up. */
export const [LANDS, PICKS] = [0.336, 0.417];
/** Where it picks it up. */
export const SEED: Point = [-0.405, 0.012, 0.0022];

/** The sky and the embers at a moment. The dust stays for years, and then it thins. */
const sky = track([
  // on, how strong the glow of far fires is, how strong the embers, how light the sky, how much of the Sun comes through, how high it is in degrees
  [0, 1, 0.75, 1, 0, 5],
  [0.17, 0.6, 1, 1, 0, 5],
  [0.25, 0, 1.1, 0.95, 0, 5],
  [0.745, 0, 1, 0.9, 0, 5],
  [0.785, 0, 0, 1.4, 0, 5],
  [0.85, 0, 0, 2.6, 0.55, 6.2],
  [0.92, 0, 0, 3.6, 1, 7.4],
  [1, 0, 0, 3.8, 1, 7.6],
]);
export interface Gloom {
  fires: number;
  embers: number;
  grey: number;
  sun: number;
  high: number;
}
export function gloomAt(on: number): Gloom {
  const [fires, embers, grey, sun, high] = sky(on) as [number, number, number, number, number];
  return { fires, embers, grey, sun, high };
}
/** From which side the first light comes, in degrees from north through east. */
export const DAWN = 224;

/** From 0 to 1, how far the shoots of a fern have grown. */
export const growsAt = (on: number): number => smooth(on, 0.775, 0.935);

/** How large the grains are that one goes down to, and where. */
export const QUARTZ = { at: [0.00036, -0.00012, 0.00019], size: 0.00042 } as const satisfies { at: Point; size: number };

/* What the view looks at. */
export const burntForest: Point = [-1.5, 1, 1.4];
export const atTheBurrow: Point = [-0.52, 0.02, 0.075];
const face = track([[0, -0.6, 0.004, 0.036], [0.32, -0.595, 0.004, 0.036], [0.358, -0.602, 0.004, 0.036], [0.374, -0.562, 0.01, 0.038], [0.39, -0.475, 0.012, 0.034], [0.404, -0.422, 0.012, 0.034], [0.42, -0.42, 0.012, 0.038], [0.438, -0.445, 0.012, 0.06], [1, -0.445, 0.012, 0.062]]);
export const smallFace = (share: number): Point => face(dustAt(share)) as unknown as Point;
export const inTheAsh: Point = [0.0002, 0.0002, 0.0004];
export const quartzGrain: Point = QUARTZ.at;
export const fernShoot = (share: number): Point => [FERN[0], FERN[1], mix(0.018, 0.075, growsAt(dustAt(share)))];

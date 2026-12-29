import { mix, rough, smooth, track } from './chance';
import type { Land } from './land';

/*
 * An evening 300,000 years ago: a ledge of rock above a savanna, with a fire on it and people around it. What happens when, as
 * numbers. In metres: x east, y north, z up. The fire is in the middle, and the Sun goes down in the west.
 */

/** About how many seconds all of it takes when one reads along. */
export const HEARTH_LASTS = 50;
/** How far the evening is for a share of its step. The view leaves before the step ends. */
export const hearthAt = (share: number): number => Math.min(1, 1.1 * share);

type Point = readonly [number, number, number];
/** How high the ledge lies above the river. */
export const LEDGE = 9;
/** Behind them is a wall of rock, along part of a circle: between which directions, how far off, and how high. */
export const WALL = { from: 0.24, to: 2.72, off: 3.25, high: 3.3 } as const;
/** How high the wall is in a direction from the fire. */
export const wallHigh = (turn: number): number => WALL.high * smooth(turn, WALL.from - 0.1, WALL.from + 0.5) * smooth(turn, WALL.to + 0.1, WALL.to - 0.6) * (0.86 + 0.28 * rough(turn * 2.1 + 3, 0.7, 3));

/** Where the river is, so far north. */
export const riverAt = (y: number): number => -235 + 60 * Math.sin(y / 95 + 0.6) + 110 * Math.sin(y / 410 - 0.5) - 0.00005 * y * y;

export const HOME: Land = {
  high(x, y) {
    const r = Math.hypot(x, y);
    const turn = Math.atan2(y, x);
    const plain = 2.6 + 3.4 * rough(x * 0.006 + 4, y * 0.006, 4) + 1.1 * rough(x * 0.035, y * 0.035 + 2, 3);
    // Far away, there are mountains in the west.
    const far = smooth(r, 5000, 15_000) * (120 + 1500 * rough(x * 0.00016 + 7, y * 0.00022 + 3, 6) ** 2.2);
    const bank = Math.abs(x - riverAt(y));
    const river = smooth(bank, 46, 9);
    const open = mix(mix(plain, 1.0, smooth(bank, 140, 40)), -1.4, river) + far;
    // The ledge ends in steps of rock.
    const edge = Math.hypot((x + 0.35) / 4.7, (y + 0.4) / 4.3) + 0.35 * (rough(x * 0.45 + 9, y * 0.45, 3) - 0.5);
    const falls = smooth(edge, 1.02, 1.42) * 0.38 + smooth(edge, 1.5, 2.1) * 0.3 + smooth(edge, 1.9, 5.5) * 0.32;
    const bumps = 0.16 * (rough(x * 1.1 + 2, y * 1.1, 3) - 0.5) * smooth(r, 2.8, 4.6) + 0.025 * (rough(x * 2.3, y * 2.3 + 6, 2) - 0.5) * smooth(r, 0.7, 1.5);
    const ledge = mix(LEDGE + bumps, open, falls);
    // The rock behind it goes on as a hill, which the wall is the front of.
    // Its ends are broken and uneven.
    const wall = wallHigh(turn + 0.45 * (rough(x * 0.16 + 6, y * 0.16, 2) - 0.5) * smooth(r, 4, 9));
    const behind = smooth(r, WALL.off + 0.25, WALL.off + 0.75) * smooth(wall, 0.05, 0.9);
    const hill = LEDGE + wall - 0.12 + 2.6 * smooth(r, 4, 24) + 0.9 * (rough(x * 0.2, y * 0.2 + 5, 3) - 0.5) * smooth(r, 4, 9);
    const top = mix(hill, open, smooth(r + 9 * (rough(x * 0.05 + 1, y * 0.05, 2) - 0.5), 26, 78));
    return mix(ledge, top, behind);
  },
  green(x, y) {
    const r = Math.hypot(x, y);
    const turn = Math.atan2(y, x);
    const rocky = Math.max(smooth(r, 15, 6), smooth(wallHigh(turn), 0.1, 1) * smooth(r, 44, 20));
    return (1 - rocky) * smooth(Math.abs(x - riverAt(y)), 10, 24);
  },
};

/** The light of the evening. */
export interface Light {
  /** How high the Sun is, in degrees, and which way it is, as a compass tells it. */
  high: number;
  round: number;
  sunlight: Point;
  zenith: Point;
  horizon: Point;
  below: Point;
  clouds: number;
  exposure: number;
  /** How well one sees the stars, and how much the fire burns, both from 0 to 1. */
  stars: number;
  fire: number;
}
const LIGHT = track([
  // on, high, round, sunlight, zenith, horizon, below, clouds, exposure, stars, fire
  [0, 8.6, 262, 3.6, 2.0, 0.86, 0.26, 0.38, 0.66, 1.0, 0.68, 0.39, 0.34, 0.22, 0.12, 0.46, 0.7, 0, 0.42],
  [0.2, 4.6, 264, 3.4, 1.55, 0.55, 0.215, 0.3, 0.55, 1.0, 0.55, 0.27, 0.27, 0.165, 0.09, 0.46, 0.74, 0, 0.46],
  [0.36, 1.6, 266, 3.0, 1.08, 0.3, 0.145, 0.2, 0.43, 0.8, 0.4, 0.23, 0.17, 0.095, 0.055, 0.44, 0.86, 0, 0.55],
  [0.47, -0.9, 267, 2.4, 0.72, 0.2, 0.085, 0.115, 0.27, 0.48, 0.23, 0.17, 0.085, 0.05, 0.036, 0.4, 1.02, 0.02, 0.72],
  [0.58, -4.4, 268, 1.7, 0.48, 0.16, 0.034, 0.05, 0.13, 0.17, 0.1, 0.105, 0.03, 0.022, 0.022, 0.3, 1.2, 0.22, 0.92],
  [0.7, -8.5, 269, 0.75, 0.2, 0.08, 0.011, 0.017, 0.045, 0.055, 0.045, 0.065, 0.011, 0.01, 0.013, 0.16, 1.3, 0.66, 1],
  [0.82, -12, 270, 0.06, 0.02, 0.015, 0.005, 0.0078, 0.021, 0.019, 0.02, 0.034, 0.006, 0.006, 0.009, 0.06, 1.34, 1, 1],
  [1, -15, 271, 0.03, 0.01, 0.01, 0.0045, 0.007, 0.019, 0.016, 0.018, 0.031, 0.005, 0.005, 0.008, 0.0, 1.34, 1, 1],
]);
export function lightAt(on: number): Light {
  const [high, round, r, g, b, zr, zg, zb, hr, hg, hb, br, bg, bb, clouds, exposure, stars, fire] = LIGHT(on) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
  return { high, round, sunlight: [r, g, b], zenith: [zr, zg, zb], horizon: [hr, hg, hb], below: [br, bg, bb], clouds, exposure, stars, fire };
}
/** Towards the Sun: east, north and up. */
export function sunAt({ high, round }: Pick<Light, 'high' | 'round'>): Point {
  const [h, r] = [(high * Math.PI) / 180, (round * Math.PI) / 180];
  return [Math.cos(h) * Math.sin(r), Math.cos(h) * Math.cos(r), Math.sin(h)];
}

/** Where everybody is, which way they look, and how large they are. */
export const PLACES = {
  watcher: { at: [-3.35, -0.35], heading: 3.2, size: 1.04 },
  small: { at: [-3.42, -0.87], heading: 3.05, size: 0.64 },
  maker: { at: [-1.4, 0.56], heading: -0.45, size: 0.97 },
  teller: { at: [1.0, 1.28], heading: -2.22, size: 0.98 },
  child: { at: [-0.22, 1.34], heading: -1.44, size: 0.68 },
  tender: { at: [1.36, -0.3], heading: 2.8, size: 1.02 },
} as const satisfies Record<string, { at: readonly [number, number]; heading: number; size: number }>;
export type Somebody = keyof typeof PLACES;

/** A place that is told along the axes of somebody, on the stage. */
export function besideOf(who: Somebody, [ahead, left, up]: Point): Point {
  const { at, heading, size } = PLACES[who];
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  return [at[0] + size * (ahead * c - left * s), at[1] + size * (ahead * s + left * c), LEDGE + size * up];
}

/** When the hammer meets the stone. */
export const STRIKES = Array.from({ length: 19 }, (_, i) => 0.115 + 0.0262 * i + 0.0045 * Math.sin(2.4 * i)).filter((_, i) => i % 6 !== 5);
/** How far the hammer is up, and how long ago it struck, as a share of the evening. */
export function strikeAt(on: number): { up: number; since: number; count: number } {
  let [last, next] = [-9, 9];
  let count = 0;
  for (const when of STRIKES) {
    if (when <= on) {
      last = when;
      count++;
    } else {
      next = Math.min(next, when);
    }
  }
  const [since, until] = [on - last, next - on];
  // It bounces off, goes up slowly, and comes down fast.
  const falls = smooth(until, 0, 0.0052);
  const rises = smooth(since, 0, 0.013);
  return { up: Math.min(falls, 0.16 * smooth(since, 0, 0.003) + 0.84 * rises) * (until > 1 ? 0.35 : 1), since, count };
}
/** Where her hands work on the stone, along her own axes. */
export const WORK: Point = [0.4, 0.03, 0.735];

/** When the child pokes the fire. */
export const POKES = [0.655, 0.668, 0.684, 0.845] as const;

const teller = track([
  // on, left hand: ahead, left, up, right hand: ahead, right, up, turns to its left, nods, bends
  [0, 0.36, 0.2, 0.62, 0.36, 0.2, 0.62, 0.1, 0.1, 0.2],
  [0.3, 0.38, 0.22, 0.64, 0.36, 0.2, 0.62, -0.2, 0.05, 0.2],
  [0.42, 0.42, 0.3, 0.86, 0.36, 0.2, 0.62, -0.35, 0.0, 0.18],
  [0.5, 0.4, 0.34, 1.02, 0.42, 0.3, 0.9, -0.4, -0.08, 0.12],
  // A large animal, with horns that go out to both sides.
  [0.55, 0.26, 0.46, 1.16, 0.26, 0.46, 1.16, -0.3, -0.1, 0.08],
  [0.6, 0.3, 0.54, 1.1, 0.3, 0.54, 1.1, -0.25, -0.02, 0.12],
  [0.65, 0.42, 0.24, 0.96, 0.42, 0.22, 0.92, -0.45, 0.05, 0.25],
  [0.7, 0.46, 0.14, 0.9, 0.5, 0.16, 0.78, -0.5, 0.08, 0.3],
  [0.76, 0.32, 0.38, 1.08, 0.44, 0.2, 0.86, -0.35, -0.04, 0.16],
  [0.84, 0.4, 0.26, 0.8, 0.3, 0.42, 1.12, -0.3, 0.0, 0.16],
  [1, 0.38, 0.22, 0.66, 0.38, 0.22, 0.66, -0.2, 0.1, 0.22],
]);
export const tellerAt = (on: number): number[] => teller(on);

const child = track([
  // on, turns to its left, nods, eyes to its left, eyes up, bends, how far its stick goes in
  [0, 0.45, -0.05, 0.1, 0.05, 0.34, 0.0],
  [0.3, 0.5, -0.08, 0.1, 0.08, 0.36, 0.0],
  [0.56, 0.55, -0.1, 0.12, 0.1, 0.36, 0.0],
  [0.62, 0.3, 0.05, 0.0, -0.05, 0.42, 0.4],
  [0.655, 0.12, 0.1, 0.0, -0.18, 0.48, 1],
  [0.7, 0.08, -0.02, 0.0, 0.02, 0.42, 0.7],
  [0.74, 0.05, -0.1, 0.0, 0.14, 0.4, 0.5],
  [0.8, 0.02, -0.12, -0.05, 0.12, 0.4, 0.45],
  [0.86, 0.0, -0.17, 0.0, 0.24, 0.38, 0.5],
  [1, -0.05, -0.2, 0.0, 0.24, 0.38, 0.5],
]);
export const childAt = (on: number): number[] => child(on);

/** Where the middle of the child's face is, seen from its own place. It hardly moves. */
const FACE: Point = [0.15, 0, 0.78];

/** What to look at, for a share of the step. */
export const homeFrom: Point = [-10, 0, LEDGE];
export const watcherHead: Point = [-3.3, -0.62, LEDGE + 1.02];
export const makerHands: Point = besideOf('maker', [WORK[0], WORK[1], WORK[2] + 0.03]);
export const roundTheFire: Point = [0.05, 0.45, LEDGE + 0.72];
export const childFace: Point = besideOf('child', FACE);
export const aboveTheFire: Point = [0, 0.2, LEDGE + 2.5];

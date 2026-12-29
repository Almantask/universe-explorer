import { track } from './chance';
import { Steps, type Gait, type Way } from './gait';

/*
 * Who is where at which moment of the fight, for a share of its step: a Tyrannosaurus comes out of the woods in the north,
 * and a Triceratops at the river in the south turns around to it. Only numbers, so that the view can know them early.
 */

/** About how many seconds all of it takes when one reads along. */
export const FIGHT_LASTS = 50;
/** How far the fight is for a share of its step. It is over a little earlier, as the view leaves before the step ends. */
export const fightAt = (on: number): number => Math.min(1, 1.13 * on);

const FEET_OF_TWO: Gait = {
  feet: [{ ahead: 0.14, aside: 0.6, when: 0 }, { ahead: 0.14, aside: -0.6, when: 0.5 }],
  stride: (speed) => 2.7 + 0.55 * speed,
  swing: (speed) => Math.min(0.56, 0.34 + 0.034 * speed),
  turns: 5,
};
const FEET_OF_FOUR: Gait = {
  feet: [{ ahead: 0.08, aside: 0.7, when: 0 }, { ahead: 2.6, aside: 0.8, when: 0.22 }, { ahead: 0.08, aside: -0.7, when: 0.5 }, { ahead: 2.6, aside: -0.8, when: 0.72 }],
  stride: (speed) => 1.7 + 0.45 * speed,
  swing: (speed) => Math.min(0.5, 0.28 + 0.05 * speed),
  turns: 6,
};
const degrees = Math.PI / 180;
const wayOf = (rows: readonly (readonly [on: number, x: number, y: number, heading: number])[]): Way => {
  const at = track(rows);
  return (on) => {
    const [x, y, heading] = at(on) as [number, number, number];
    return { x, y, heading: heading * degrees };
  };
};

/** It drinks, hears something, turns around, and does not give way. */
const PREY = wayOf([
  [0, -5.5, -8.5, -74], [0.16, -4.4, -11, -76], [0.27, -4, -12, -78], [0.4, -4, -12, -78], [0.445, -3.7, -11.4, -30], [0.49, -2.9, -10.2, 40], [0.535, -2.5, -9.2, 74], [0.58, -2.4, -8.9, 84], [0.65, -2.3, -8.7, 104],
  [0.688, -2.6, -8.1, 108], [0.7, -2.7, -7.7, 112], [0.716, -2.5, -7.9, 104], [0.728, -2.9, -6.7, 106], [0.745, -3.6, -4.6, 110], [0.765, -3.7, -4.2, 111], [0.82, -3.7, -4.3, 114], [0.9, -3.9, -4.1, 124], [1, -4.1, -3.8, 128],
]);
/** It breaks out of the woods, charges, goes around the other, bites, jumps back from the horns, and leaves. */
const HUNTER = wayOf([
  [0, 13, 42, -112], [0.28, 13, 42, -112], [0.37, 9.6, 27, -108], [0.43, 8.6, 22.4, -107], [0.472, 8.4, 21.6, -107], [0.5, 6.7, 15.2, -106], [0.53, 3.6, 7.6, -106], [0.552, 1.7, 4.0, -104], [0.572, 1.2, 3.3, -100],
  [0.615, -2.6, 3.7, -89], [0.652, -6.6, 2.6, -73], [0.668, -6.9, 2.1, -71], [0.686, -5.7, 0.6, -70], [0.7, -5.6, 0.9, -69], [0.716, -5.9, 1.6, -68], [0.73, -6.9, 3.9, -68], [0.75, -8.3, 7.2, -67], [0.775, -8.8, 8.2, -66],
  [0.845, -8.9, 8.4, -62], [0.875, -8.6, 9.4, -10], [0.91, -5.6, 12.6, 48], [0.95, -1.5, 19.5, 64], [1, 3.4, 30.5, 68],
]);

/** What else they do. For the hunter: how low, tipped and leaning it is, how far its neck is lifted, stretched and turned, how far it nods up, looks aside and tilts its head, how far its mouth is open, and where its tail swings. */
const hunts = track([
  // on, low, tip, lean, lift, stretch, turn, nod, look, tilt, bite, tail
  [0, 0.2, 0, 0, 0.1, 0.1, 0, 0, 0, 0, 0, 0],
  [0.34, 0.32, 0.05, 0, 0.05, 0.35, 0.15, 0, 0.1, 0, 0.03, 0],
  [0.4, 0.3, 0.05, 0, 0.1, 0.35, -0.12, 0, -0.1, 0, 0.05, 0.1],
  [0.432, 0.2, 0.0, 0, 0.3, 0.1, 0, 0.02, 0, 0, 0.12, 0],
  [0.443, 0.28, 0.06, 0, 0.32, 0.3, 0, -0.12, 0, 0, 0.85, 0],
  [0.462, 0.26, 0.05, 0, 0.3, 0.34, 0.12, -0.12, 0.06, 0.12, 0.9, -0.1],
  [0.475, 0.32, 0.1, 0, 0.1, 0.4, 0, 0, 0, 0, 0.25, 0],
  [0.51, 0.24, 0.12, 0, 0.0, 0.6, 0, 0, 0, 0, 0.35, 0],
  [0.545, 0.34, 0.04, 0, 0.12, 0.5, 0, -0.05, 0, 0, 0.75, 0.1],
  [0.56, 0.42, -0.06, 0.05, 0.25, 0.1, 0.1, 0, 0, 0, 0.5, 0.35],
  [0.6, 0.3, 0.04, 0.04, 0.16, 0.2, -0.1, -0.02, 0, 0, 0.18, 0.2],
  [0.652, 0.36, 0.05, 0.02, 0.18, 0.05, 0.1, 0, 0, 0, 0.3, -0.1],
  [0.668, 0.42, 0.02, 0.0, 0.3, -0.2, 0.16, 0.05, 0.1, 0.3, 0.95, -0.2],
  [0.684, 0.4, 0.13, -0.06, -0.12, 0.9, 0.12, -0.08, 0.1, 0.6, 0.8, 0.15],
  [0.689, 0.4, 0.13, -0.07, -0.12, 0.9, 0.12, -0.08, 0.1, 0.6, 0.34, 0.2],
  [0.702, 0.44, 0.09, 0.08, -0.08, 0.8, -0.1, -0.08, -0.08, 0.35, 0.34, -0.3],
  [0.713, 0.44, 0.08, -0.05, -0.02, 0.75, 0.14, -0.04, 0.1, 0.5, 0.36, 0.25],
  [0.722, 0.36, -0.02, 0, 0.3, 0.1, 0, 0.1, 0, 0.15, 0.8, 0],
  [0.738, 0.3, -0.12, 0.05, 0.5, -0.1, 0.15, 0.05, 0.1, 0, 0.65, 0.3],
  [0.77, 0.4, 0.02, 0, 0.25, 0.1, 0.05, -0.05, 0, 0, 0.35, 0],
  [0.79, 0.3, 0.05, 0, 0.3, 0.32, -0.05, -0.12, 0, -0.1, 0.92, 0.1],
  [0.815, 0.3, 0.05, 0, 0.3, 0.3, 0.05, -0.12, 0, 0.1, 0.85, 0],
  [0.84, 0.3, 0.0, 0, 0.14, 0.1, 0.1, 0, 0.1, 0, 0.12, 0],
  [0.87, 0.3, 0.0, 0.04, 0.1, 0.1, 0.35, 0, 0.2, 0, 0.08, -0.4],
  [0.93, 0.24, 0.02, 0, 0.1, 0.2, 0.0, 0, 0, 0, 0.05, 0],
  [1, 0.24, 0.02, 0, 0.1, 0.2, 0, 0, 0, 0, 0.05, 0],
]);
/** For the other: how low, tipped and leaning it is, where its chest swings, how far its head is lowered, turned and tilted, its mouth and its tail. */
const guards = track([
  // on, low, tip, lean, swing, nod, turn, tilt, bite, tail
  [0, 0, 0.02, 0, 0, 0.55, 0.1, 0, 0.05, 0],
  [0.1, 0, 0.02, 0, 0, 0.5, -0.1, 0, 0.02, 0.1],
  [0.2, 0.06, 0.06, 0, 0, 0.95, 0, 0, 0.05, -0.1],
  [0.24, 0.06, 0.06, 0, 0, 0.98, 0.05, 0, 0.16, 0],
  [0.3, 0.06, 0.06, 0, 0, 0.98, 0, 0, 0.06, 0.1],
  [0.345, 0, 0, 0, 0, -0.12, 0.1, 0.05, 0.02, 0],
  [0.385, 0, 0, 0, 0.05, -0.1, 0.75, -0.08, 0.02, 0.1],
  [0.415, 0, 0, 0, 0.05, -0.08, 0.7, 0, 0.12, 0.1],
  [0.46, 0.05, 0.02, -0.03, 0.2, 0.25, 0.55, 0, 0.05, -0.3],
  [0.52, 0.12, 0.06, 0.02, 0.08, 0.5, 0.15, 0, 0.25, -0.1],
  [0.56, 0.2, 0.08, 0, 0, 0.42, 0, 0, 0.3, 0],
  [0.61, 0.14, 0.05, 0, 0.05, 0.36, 0.05, 0.05, 0.08, 0.1],
  [0.65, 0.16, 0.06, 0, 0.05, 0.4, 0.1, 0, 0.1, 0.1],
  [0.684, 0.22, 0.05, 0, 0, 0.22, 0, 0.05, 0.25, 0],
  [0.7, 0.24, 0.04, 0.06, -0.1, 0.12, -0.2, -0.32, 0.4, 0.2],
  [0.713, 0.24, 0.05, -0.05, 0.1, 0.3, 0.22, 0.25, 0.35, -0.2],
  [0.724, 0.26, 0.09, 0, 0, 0.62, 0, 0, 0.15, 0],
  [0.742, 0.06, -0.09, 0, 0, -0.05, 0.05, 0.05, 0.3, 0],
  [0.765, 0.12, 0.04, 0, 0, 0.4, 0, 0, 0.1, 0],
  [0.8, 0.14, 0.05, 0, 0.03, 0.52, -0.12, 0.1, 0.05, 0.1],
  [0.83, 0.14, 0.05, 0, -0.03, 0.48, 0.12, -0.1, 0.05, -0.1],
  [0.88, 0.04, 0, 0, 0, 0.1, -0.1, 0, 0.12, 0],
  [0.93, 0, 0, 0, 0.1, 0.0, 0.5, -0.08, 0.05, 0.1],
  [1, 0, 0, 0, 0.1, 0.05, 0.6, -0.08, 0.05, 0],
]);

export const hunterSteps = new Steps(HUNTER, FEET_OF_TWO, FIGHT_LASTS);
export const preySteps = new Steps(PREY, FEET_OF_FOUR, FIGHT_LASTS);
export const [HUNTER_GAIT, PREY_GAIT] = [FEET_OF_TWO, FEET_OF_FOUR];

export interface Moment<Does extends string> {
  x: number;
  y: number;
  heading: number;
  does: Record<Does, number>;
}
const HUNTS = ['low', 'tip', 'lean', 'lift', 'stretch', 'turn', 'nod', 'look', 'tilt', 'bite', 'tail'] as const;
const GUARDS = ['low', 'tip', 'lean', 'swing', 'nod', 'turn', 'tilt', 'bite', 'tail'] as const;
const named = <Name extends string>(names: readonly Name[], values: readonly number[]) => Object.fromEntries(names.map((name, i) => [name, values[i]!])) as Record<Name, number>;

export const hunterIs = (on: number): Moment<(typeof HUNTS)[number]> => ({ ...HUNTER(on), does: named(HUNTS, hunts(on)) });
export const preyIs = (on: number): Moment<(typeof GUARDS)[number]> => ({ ...PREY(on), does: named(GUARDS, guards(on)) });

/** Where their heads are at a share of the step, for the view. */
export function hunterFace(share: number): readonly [number, number, number] {
  const on = fightAt(share);
  const { x, y, heading, does } = hunterIs(on);
  const way = heading + 0.6 * does.turn;
  return [x + 4.6 * Math.cos(way), y + 4.6 * Math.sin(way), 5.2 + 0.9 * does.lift - 0.7 * does.stretch - does.low];
}
export function preyFace(share: number): readonly [number, number, number] {
  const on = fightAt(share);
  const { x, y, heading, does } = preyIs(on);
  const way = heading + 0.45 * does.turn;
  return [x + 4.2 * Math.cos(way), y + 4.2 * Math.sin(way), 3.1 - 1.1 * Math.max(0, does.nod) - does.low];
}
/** Half way between the two. */
export function betweenThem(share: number): readonly [number, number, number] {
  const [a, b] = [hunterFace(share), preyFace(share)];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 3.2];
}

/** One of the flying reptiles: where its shoulders are, or the ground below them while it stands. */
export interface Flight {
  x: number;
  y: number;
  z: number;
  heading: number;
  folded: number;
  strong: number;
  climb: number;
  bank: number;
  /** How far its neck is turned, lowered, and how much it walks. */
  turn: number;
  nod: number;
  walks: number;
  steps: number;
}
interface FlightPlan {
  way: (on: number) => number[];
  /** folded, strong, heading while it stands, turn, nod, walks. */
  does: (on: number) => number[];
}
/** The ground is at 1.1 metres where they stand. */
const PLANS: readonly FlightPlan[] = [
  {
    // It comes down along the river, lands, and takes off again when the hunter charges.
    way: track([
      [0, 130, 28, 66], [0.05, 88, 4, 56], [0.1, 50, -16, 45], [0.15, 20, -30, 33], [0.2, -8, -40, 19], [0.23, -21, -36, 10.5], [0.258, -23.5, -25.5, 5.2], [0.275, -21.5, -21.6, 1.9], [0.29, -20.6, -20.6, 1.1], [0.36, -20.2, -20, 1.1], [0.47, -20.1, -19.8, 1.1],
      [0.485, -21.5, -20.4, 3.2], [0.5, -25.6, -22.4, 5.6], [0.53, -36, -29, 10.5], [0.6, -60, -30, 22], [0.7, -78, 4, 40], [0.8, -58, 40, 54], [0.9, -14, 46, 62], [1, 26, 20, 68],
    ]),
    does: track([
      [0, 0, 0.12, 60, 0, 0, 0], [0.1, 0, 0.1, 60, 0, 0, 0], [0.13, 0, 0.75, 60, 0, 0, 0], [0.17, 0, 0.1, 60, 0.1, 0, 0], [0.22, 0, 0.15, 60, 0, 0, 0], [0.24, 0, 1, 60, 0, 0, 0], [0.272, 0.1, 1, 60, 0, 0, 0], [0.292, 1, 0.1, 55, 0, 0.1, 0.2], [0.32, 1, 0, 45, 0.3, 0.25, 0.6], [0.36, 1, 0, 40, -0.2, 0, 0],
      [0.41, 1, 0, 42, 0.5, 0, 0], [0.462, 1, 0, 150, 0.2, -0.05, 1], [0.472, 1, 0.4, 195, 0, 0, 0], [0.486, 0.12, 1.15, 200, 0, 0, 0], [0.56, 0, 1, 200, 0, 0, 0], [0.7, 0, 0.35, 200, 0, 0, 0], [1, 0, 0.1, 200, 0, 0, 0],
    ]),
  },
  {
    // Two that fish at the bank.
    way: track([
      [0, -15.5, -16.6, 1.15], [0.12, -15, -17.4, 1.05], [0.3, -14.6, -18.2, 1.0], [0.474, -14.4, -18.3, 1.0], [0.49, -16.2, -19.6, 3.1], [0.51, -21.5, -23.5, 5.9], [0.54, -32, -33, 10], [0.62, -58, -62, 24], [0.75, -40, -104, 44], [0.9, 30, -84, 62], [1, 60, -30, 70],
    ]),
    does: track([
      [0, 1, 0, -100, 0, 0.3, 0.5], [0.06, 1, 0, -100, 0.3, 0.85, 0.2], [0.09, 1, 0, -100, 0.3, 0.9, 0], [0.13, 1, 0, -95, 0, 0.1, 0.5], [0.19, 1, 0, -90, -0.3, 0.8, 0.2], [0.24, 1, 0, -90, -0.2, 0.92, 0], [0.31, 1, 0, -90, 0, 0.1, 0], [0.37, 1, 0, -90, 0.7, 0, 0], [0.455, 1, 0, -120, 0.7, 0, 0.6],
      [0.476, 1, 0.4, -142, 0, 0, 0], [0.49, 0.12, 1.15, -145, 0, 0, 0], [0.6, 0, 1, -140, 0, 0, 0], [0.78, 0, 0.3, -140, 0, 0, 0], [1, 0, 0.1, -140, 0, 0, 0],
    ]),
  },
  {
    way: track([
      [0, 14.5, -18.6, 0.95], [0.15, 13, -18.9, 0.95], [0.3, 12.4, -18.8, 0.95], [0.482, 12.6, -18.9, 0.95], [0.498, 14.6, -20.3, 3], [0.52, 20.5, -24, 5.8], [0.55, 32, -31, 10], [0.64, 70, -44, 24], [0.78, 96, 10, 46], [0.9, 50, 62, 58], [1, -10, 60, 70],
    ]),
    does: track([
      [0, 1, 0, -150, 0, 0.1, 1], [0.1, 1, 0, -140, 0.2, 0.8, 0.2], [0.2, 1, 0, -120, 0, 0.88, 0], [0.26, 1, 0, -120, 0, 0.1, 0.3], [0.38, 1, 0, -110, -0.6, 0, 0], [0.464, 1, 0, -70, -0.4, 0, 0.7], [0.484, 1, 0.4, -34, 0, 0, 0], [0.499, 0.12, 1.15, -32, 0, 0, 0], [0.62, 0, 1, -30, 0, 0, 0], [0.8, 0, 0.3, -30, 0, 0, 0], [1, 0, 0.1, -30, 0, 0, 0],
    ]),
  },
];
export const FLYERS = PLANS.length;

export function flyerIs(which: number, on: number): Flight {
  const { way, does } = PLANS[which]!;
  const [x, y, z] = way(on) as [number, number, number];
  const reach = 0.004;
  const [before, after] = [way(Math.max(0, on - reach)), way(Math.min(1, on + reach))] as [number[], number[]];
  const [dx, dy, dz] = [0, 1, 2].map((axis) => after[axis]! - before[axis]!) as [number, number, number];
  const [later, sooner] = [way(Math.min(1, on + 3 * reach)), way(Math.max(0, on - 3 * reach))];
  const [folded, strong, stands, turn, nod, walks] = does(on) as [number, number, number, number, number, number];
  const flies = Math.atan2(dy, dx);
  const turning = Math.atan2((later[1]! - y) * (x - sooner[0]!) - (later[0]! - x) * (y - sooner[1]!), (later[0]! - x) * (x - sooner[0]!) + (later[1]! - y) * (y - sooner[1]!));
  // It lies in the air as its way does, and looks where it wants to while it stands.
  const share = Math.min(1, folded * 1.6);
  const apart = Math.atan2(Math.sin(stands * degrees - flies), Math.cos(stands * degrees - flies));
  const flat = Math.hypot(dx, dy);
  return { x, y, z, heading: flies + apart * share, folded, strong, climb: (1 - folded) * (Math.atan2(dz, flat + 0.6) * 0.75 + 0.25 * strong), bank: (1 - folded) * Math.max(-0.75, Math.min(0.75, 2.4 * turning)), turn, nod, walks, steps: on * 26 };
}
export const flyerAt = (share: number): readonly [number, number, number] => {
  const { x, y, z, folded } = flyerIs(0, fightAt(share));
  return [x, y, z + 3 * folded];
};

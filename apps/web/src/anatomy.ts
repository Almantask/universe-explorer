import { egg, joined, limb, sculpt, without, type Sculpture } from '@universe/layers/sculpt';

/** Somebody who is not from here, made up from bones outwards. A head is about 1 high, and looks along z. */

export const EYE = { x: 0.178, y: 0.04, z: 0.292, long: 0.142, high: 0.088, deep: 0.1, tilt: 0.5, turn: 0.42 };
/** Turns a place into the axes of an eye, the outer corner of which is higher, and which follows the round of the head. */
const intoEye = (x: number, y: number, z: number): readonly [number, number, number] => {
  const [u, v, w] = [Math.abs(x) - EYE.x, y - EYE.y, z - EYE.z];
  const [ct, st, cy, sy] = [Math.cos(EYE.tilt), Math.sin(EYE.tilt), Math.cos(EYE.turn), Math.sin(EYE.turn)];
  const [a, c] = [u * cy - w * sy, u * sy + w * cy];
  return [a * ct + v * st, -a * st + v * ct, c];
};

const NECK = [[0, -0.38, -0.07], [0, -0.98, -0.12]] as const;
const neck = (x: number, y: number, z: number) => {
  const column = limb(x, y, z, NECK[0], NECK[1], 0.092, 0.1);
  return joined(column, limb(Math.abs(x), y, z, [0.085, -0.4, 0.02], [0.028, -0.95, 0.0], 0.024), 0.06);
};

function head(x: number, y: number, z: number): number {
  const side = Math.abs(x);
  let d = egg(x, y - 0.23, z + 0.08, 0.385, 0.375, 0.46);
  d = joined(d, egg(x, y + 0.13, z - 0.05, 0.235, 0.385, 0.27), 0.24);
  d = joined(d, egg(side - 0.165, y + 0.09, z - 0.2, 0.085, 0.07, 0.085), 0.13);
  d = joined(d, limb(side, y, z, [0.04, 0.135, 0.335], [0.3, 0.235, 0.17], 0.035, 0.03), 0.12);
  d = joined(d, egg(x, y + 0.45, z - 0.17, 0.07, 0.055, 0.07), 0.12);
  d = without(d, egg(side - 0.43, y - 0.06, z - 0.1, 0.1, 0.13, 0.12), 0.2);
  d = joined(d, neck(x, y, z), 0.12);
  d = joined(d, limb(x, y, z, [0, 0.03, 0.302], [0, -0.115, 0.318], 0.016, 0.024), 0.07);
  const [a, b, c] = intoEye(x, y, z);
  // Lids swell around each eye, before the socket is taken out of them.
  d = joined(d, egg(a, b, c, EYE.long * 1.13, EYE.high * 1.24, EYE.deep * 0.9), 0.05);
  d = without(d, egg(a, b, c, EYE.long * 1.0, EYE.high * 1.0, EYE.deep * 1.35), 0.018);
  d = without(d, egg(side - 0.017, y + 0.137, z - 0.342, 0.008, 0.013, 0.02), 0.012);
  d = joined(d, egg(x, y + 0.262, z - 0.272, 0.07, 0.026, 0.035), 0.05);
  return without(d, egg(x, y + 0.262 - 1.2 * x * x, z - 0.31, 0.074, 0.0055, 0.045), 0.012);
}

function body(x: number, y: number, z: number): number {
  const side = Math.abs(x);
  let d = joined(neck(x, y, z), egg(x, y + 1.4, z + 0.1, 0.29, 0.5, 0.165), 0.2);
  d = joined(d, limb(side, y, z, [0.05, -1.03, -0.1], [0.36, -1.08, -0.09], 0.062, 0.075), 0.1);
  d = joined(d, limb(side, y, z, [0.02, -1.0, 0.03], [0.32, -1.02, -0.03], 0.017), 0.035);
  d = joined(d, limb(x, y, z, [0.38, -1.09, -0.08], ELBOW, 0.056, 0.046), 0.05);
  return joined(d, joined(limb(x, y, z, [-0.38, -1.09, -0.08], [-0.5, -1.5, 0.03], 0.056, 0.046), limb(x, y, z, [-0.5, -1.5, 0.03], [-0.27, -1.62, 0.36], 0.045, 0.032), 0.03), 0.05);
}

export const ELBOW = [0.6, -1.4, 0.12] as const;
const WRIST = [0.655, -0.86, 0.32] as const;
/** Three long fingers and a thumb, each from joint to joint. */
const FINGERS = [
  [[0.622, -0.68, 0.335], [0.582, -0.53, 0.345], [0.565, -0.4, 0.37], [0.562, -0.305, 0.4]],
  [[0.663, -0.665, 0.335], [0.665, -0.49, 0.345], [0.672, -0.345, 0.365], [0.676, -0.245, 0.39]],
  [[0.704, -0.685, 0.335], [0.752, -0.545, 0.345], [0.78, -0.425, 0.37], [0.79, -0.34, 0.4]],
  [[0.615, -0.785, 0.33], [0.545, -0.72, 0.36], [0.51, -0.64, 0.385], [0.505, -0.575, 0.4]],
] as const;

function arm(x: number, y: number, z: number): number {
  let d = limb(x, y, z, ELBOW, WRIST, 0.047, 0.029);
  d = joined(d, egg(x - 0.62, y + 1.24, z - 0.17, 0.052, 0.16, 0.05), 0.05);
  d = joined(d, egg(x - 0.661, y + 0.745, z - 0.332, 0.06, 0.095, 0.026), 0.05);
  for (const joints of FINGERS) {
    for (let i = 0; i < 3; i++) d = joined(d, limb(x, y, z, joints[i]!, joints[i + 1]!, 0.0165 - 0.002 * i, i === 2 ? 0.008 : 0.0145 - 0.002 * i), 0.012);
    for (const [a, b, c] of [joints[1], joints[2]]) d = joined(d, Math.hypot(x - a, y - b, z - c) - 0.0178, 0.012);
  }
  return d;
}

const mixed = (from: readonly number[], to: readonly number[], share: number) => from.map((value, i) => value + (to[i]! - value) * share) as [number, number, number];
const clamped = (value: number) => Math.min(1, Math.max(0, value));

/** Grey skin, thin enough to be darker around the eyes and the mouth, with blotches and veins. */
function skin(x: number, y: number, z: number): readonly [number, number, number] {
  const blotch = Math.sin(9 * x + 4 * Math.sin(7 * y)) * Math.sin(8 * z + 3 * y) + 0.5 * Math.sin(23 * y + 5 * Math.sin(17 * x)) * Math.sin(21 * z);
  let colour = mixed([0.17, 0.168, 0.16], [0.25, 0.238, 0.218], clamped(0.5 + 0.35 * blotch));
  const vein = Math.abs(Math.sin(11 * y + 5 * Math.sin(5 * z + 2 * Math.abs(x)) + 3 * Math.abs(x)));
  if (y > 0.12) colour = mixed(colour, [0.11, 0.115, 0.14], 0.5 * clamped(1 - vein / 0.14) * clamped((y - 0.12) / 0.15) * clamped((Math.abs(x) - 0.12) / 0.15));
  const [a, b, c] = intoEye(x, y, z);
  colour = mixed(colour, [0.045, 0.036, 0.038], 0.85 * clamped(1 - egg(a, b, c, EYE.long, EYE.high, EYE.deep) / 0.075));
  if (z > 0.1) colour = mixed(colour, [0.05, 0.035, 0.034], 0.85 * clamped(1 - Math.hypot(x / 0.11, (y + 0.262) / 0.03)));
  // Blood shows through at the fingertips.
  return x > 0.47 && y > -0.72 ? mixed(colour, [0.2, 0.12, 0.11], 0.6 * clamped((y + 0.55) / 0.25)) : colour;
}

export interface AlienShapes {
  head: Sculpture;
  body: Sculpture;
  arm: Sculpture;
}

export const sculptAlien = (): AlienShapes => ({
  head: sculpt(head, skin, [-0.48, -0.72, -0.62], [0.48, 0.66, 0.44], 0.0175),
  body: sculpt(body, skin, [-0.62, -1.95, -0.34], [0.7, -0.55, 0.46], 0.032),
  arm: sculpt(arm, skin, [0.46, -1.48, 0.03], [0.84, -0.2, 0.46], 0.0115),
});

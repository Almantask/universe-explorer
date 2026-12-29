import { egg, joined, limb, without } from '../sculpt';
import { blend, type Body, type Knot, type Limb, type Point } from './body';
import { rough, smooth } from './chance';

/** A giant flying reptile after Quetzalcoatlus, ten metres from tip to tip. Its shoulders are at 0, and it is sculpted with its wings spread. */
const SPINE: readonly Knot[] = [
  [-1.02, -0.05, 0.03, 0.03], [-0.8, -0.04, 0.12, 0.11], [-0.45, -0.05, 0.2, 0.19], [-0.05, -0.05, 0.29, 0.27], [0.25, 0.0, 0.24, 0.21],
  [0.55, 0.06, 0.135, 0.12], [0.95, 0.12, 0.105, 0.09], [1.45, 0.16, 0.095, 0.08], [1.95, 0.18, 0.095, 0.08], [2.4, 0.18, 0.105, 0.09], [2.62, 0.18, 0.12, 0.095],
];
const LAST = SPINE.length - 1;
const [OX, OZ] = [SPINE[LAST]![0], SPINE[LAST]![1]];

const wing = (name: string, side: number): Limb => ({
  name, parent: 'body', soft: 0.12,
  joints: ([[0.05, 0.2, 0.08], [-0.12, 0.76, 0.1], [0.42, 1.52, 0.1], [0.5, 2.82, 0.1], [0.28, 3.85, 0.1], [-0.04, 4.45, 0.1], [-0.26, 4.8, 0.1], [-0.4, 4.98, 0.1]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.125, 0.08, 0.062, 0.058, 0.034, 0.022, 0.014, 0.006], bulge: [0.03, 0.025, 0, 0, 0, 0, 0],
  parts: ['Upper', 'Lower', 'Hand', 'Finger1', 'Finger2', 'Finger3', 'Finger4'].map((part) => name + part),
});
const leg = (name: string, side: number): Limb => ({
  name, parent: 'body', soft: 0.1,
  joints: ([[-0.72, 0.12, -0.06], [-1.2, 0.3, -0.08], [-2.0, 0.34, -0.06], [-2.22, 0.35, -0.08], [-2.42, 0.36, -0.08]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.12, 0.06, 0.032, 0.034, 0.02], bulge: [0.02, 0.03, 0, 0],
  parts: ['Thigh', 'Shin', 'Foot', 'Toes'].map((part) => name + part),
});
export const WINGS = [wing('leftWing', 1), wing('rightWing', -1)] as const;
export const FLYER_LEGS = [leg('left', 1), leg('right', -1)] as const;
export const FLYER_EYE = { at: [0.24, 0.088, 0.075] as const, size: 0.03 };
export const FLYER_HINGE: Point = [OX + 0.12, 0, OZ - 0.055];
export const onFlyerHead = (ahead: number, left: number, up: number): Point => [OX + ahead, left, OZ + up];

/** Its beak is as long as a grown person, straight and without teeth. */
const LIP = (f: number) => -0.045 - 0.018 * smooth(f, 0.3, 1.9);
function skull(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = egg(f - 0.18, u - 0.03, s, 0.24, 0.135, 0.105);
  far = joined(far, limb(f * 0.98, s * 1.35, u, [0.3, 0, 0.03], [1.9, 0, -0.052], 0.112, 0.012), 0.07);
  // A thin crest above the eyes.
  far = joined(far, Math.max(egg(f - 0.42, u - 0.17, 0, 0.36, 0.15, 1), s - 0.016 - 0.03 * smooth(u, 0.2, 0.08)), 0.05);
  far = joined(far, egg(f - 0.26, u - 0.118, s - 0.072, 0.09, 0.022, 0.03), 0.03);
  far = without(far, egg(f - FLYER_EYE.at[0], u - FLYER_EYE.at[2], s - FLYER_EYE.at[1] - 0.03, 0.042, 0.032, 0.035), 0.015);
  far = without(far, egg(f - 0.72, u - 0.028, s - 0.082, 0.17, 0.026, 0.03), 0.02);
  return without(far, Math.max(u - LIP(f), 0.2 - f), 0.012);
}
function jaw(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = limb(f, s * 1.25, u, [0.12, 0, -0.085], [1.84, 0, -0.078], 0.062, 0.012);
  far = joined(far, egg(f - 0.5, u + 0.115, s, 0.42, 0.045, 0.03), 0.05);
  return without(far, Math.max(LIP(f) - 0.006 - u, 0.17 - f), 0.01);
}

export const pterosaur: Body = {
  spine: SPINE,
  chain: [
    { name: 'body', begins: -9, joint: 3, parent: null }, { name: 'neck0', begins: 4.6, joint: 5, parent: 'body' }, { name: 'neck1', begins: 6, joint: 6, parent: 'neck0' }, { name: 'neck2', begins: 7, joint: 7, parent: 'neck1' }, { name: 'neck3', begins: 8, joint: 8, parent: 'neck2' }, { name: 'head', begins: 9.6, joint: 10, parent: 'neck3' },
  ],
  limbs: [...WINGS, ...FLYER_LEGS],
  more: [{ name: 'jaw', parent: 'head', at: FLYER_HINGE }],
  add(far, x, y, z) {
    const s = Math.abs(y);
    if (x < 0.9) {
      // The muscles that beat the wings.
      far = joined(far, egg(x - 0.05, s - 0.14, z + 0.16, 0.42, 0.2, 0.2), 0.16);
      if (s > 2.6 && s < 3.2) {
        // Three small fingers where the long one begins.
        for (const [turn, long] of [[0.2, 0.17], [-0.25, 0.2], [-0.7, 0.18]] as const) {
          const [c, d] = [Math.cos(turn), Math.sin(turn)];
          far = joined(far, limb(x, s, z, [0.52, 2.8, 0.08], [0.52 + long * c, 2.8 + 0.4 * long * d, 0.05], 0.022, 0.014), 0.02);
          far = joined(far, limb(x, s, z, [0.52 + long * c, 2.8 + 0.4 * long * d, 0.05], [0.56 + long * c, 2.8 + 0.4 * long * d, -0.04], 0.013, 0.002), 0.008);
        }
      }
      if (x < -2) for (const turn of [-0.3, -0.1, 0.1, 0.3]) far = joined(far, limb(x, s, z, [-2.24, 0.35, -0.08], [-2.24 - 0.27 * Math.cos(turn), 0.35 + 0.27 * Math.sin(turn), -0.09], 0.018, 0.007), 0.015);
      return far;
    }
    return x < 2.3 ? far : joined(far, skull(x - OX, z - OZ, y), x - OX < 0.16 ? 0.09 : 0.01);
  },
  pieces: [
    { from: [-1.35, -0.85, -0.55], to: [OX - 0.08, 0.85, 0.5], cell: 0.022 },
    { from: [OX - 0.1, -0.2, OZ - 0.24], to: [OX + 2.0, 0.2, OZ + 0.42], cell: 0.0125 },
    { form: (x, y, z) => jaw(x - OX, z - OZ, y), bone: 'jaw', from: [OX - 0.02, -0.16, OZ - 0.28], to: [OX + 1.95, 0.16, OZ + 0.05], cell: 0.0125 },
    ...[1, -1].flatMap((side) => [
      { from: [-0.4, side > 0 ? 0.83 : -5.05, -0.1], to: [0.95, side > 0 ? 5.05 : -0.83, 0.3], cell: 0.021 },
      { from: [-2.7, side > 0 ? 0.1 : -0.6, -0.3], to: [-1.33, side > 0 ? 0.6 : -0.1, 0.12], cell: 0.0165 },
    ] as const),
  ],
  shade: 0.06,
  colour({ x, y, z, nz, along, ofLimb }, piece) {
    const [f, u] = [x - OX, z - OZ];
    const s = Math.abs(y);
    const spots = rough(x * 3 + 7, z * 3 + 2 * s, 4);
    // Pale below, slate above, and a neck that is almost white.
    let colour = blend([0.52, 0.48, 0.41], [0.105, 0.098, 0.095], smooth(nz + 0.5 * (spots - 0.5), -0.25, 0.6));
    colour = blend(colour, [0.56, 0.51, 0.43], 0.85 * smooth(along, 5, 6.2) * smooth(along, 10.6, 9.2));
    colour = blend(colour, [0.08, 0.065, 0.055], 0.9 * smooth(ofLimb, 0.4, 0.9) * (s > 0.9 || x < -1.3 ? 1 : 0.5));
    if (piece.bone || f > 0) {
      const beak = piece.bone ? 1 : smooth(f, 0.3, 0.42);
      colour = blend(colour, blend([0.4, 0.2, 0.06], [0.075, 0.05, 0.035], smooth(f + 0.12 * (spots - 0.5), 1.1, 1.75)), beak);
      colour = blend(colour, [0.33, 0.055, 0.025], (piece.bone ? 0 : 1) * smooth(u, 0.1, 0.15) * smooth(f, 0.06, 0.16) * (0.75 + 0.5 * (spots - 0.5)));
      colour = blend(colour, [0.045, 0.04, 0.04], 0.85 * (piece.bone ? 0 : 1) * smooth(Math.hypot((f - 0.26) / 1.9, u - 0.07), 0.075, 0.045));
    }
    return colour;
  },
  skin({ x, y, along, ofLimb }, piece) {
    const f = x - OX;
    // How thick its fur is: none on the beak, the hands and the feet.
    const bald = piece.bone ? 1 : Math.max(smooth(f, 0.1, 0.32), smooth(Math.abs(y), 0.6, 1.15), smooth(x, -1.1, -1.5));
    return [x + 6, 0.15 * smooth(along, 5, 6), 0.2 * ofLimb, bald];
  },
};

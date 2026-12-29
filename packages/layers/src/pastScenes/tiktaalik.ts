import { egg, joined, without } from '../sculpt';
import { blend, type Body, type Knot, type Limb, type Point } from './body';
import { rough, smooth } from './chance';

/** Tiktaalik, a fish as long as a grown-up is tall and more, after the skeletons from Ellesmere Island. It has a neck, elbows and wrists. The middle of its body is at 0. */
const SPINE: readonly Knot[] = [
  [-1.32, 0.115, 0.012, 0.007], [-1.12, 0.112, 0.036, 0.014], [-0.92, 0.112, 0.056, 0.028], [-0.72, 0.114, 0.072, 0.05], [-0.52, 0.118, 0.085, 0.078], [-0.32, 0.122, 0.095, 0.108],
  [-0.12, 0.126, 0.102, 0.135], [0.08, 0.13, 0.107, 0.153], [0.28, 0.134, 0.108, 0.162], [0.44, 0.14, 0.1, 0.158], [0.56, 0.146, 0.086, 0.136], [0.66, 0.152, 0.08, 0.13], [0.76, 0.156, 0.076, 0.13],
];

/** Its hands lie ahead of its wrists here. When it stands, it turns them outwards. */
const fin = (name: string, side: number, parent: string, joints: readonly Point[], thick: readonly number[]): Limb => ({
  name, parent, soft: 0.05,
  joints: joints.map(([x, y, z]) => [x, side * y, z] as const),
  thick, flat: [1.15, 1, 0.8, 0.7],
  parts: ['Upper', 'Lower', 'Hand'].map((part) => name + part),
});
const FRONT: readonly Point[] = [[0.47, 0.115, 0.11], [0.45, 0.222, 0.125], [0.47, 0.292, 0.048], [0.535, 0.296, 0.022]];
const HIND: readonly Point[] = [[-0.2, 0.08, 0.1], [-0.22, 0.155, 0.108], [-0.2, 0.205, 0.042], [-0.15, 0.208, 0.02]];
export const FINS = [
  fin('leftFront', 1, 'chest', FRONT, [0.066, 0.056, 0.044, 0.026]), fin('rightFront', -1, 'chest', FRONT, [0.066, 0.056, 0.044, 0.026]),
  fin('leftHind', 1, 'pelvis', HIND, [0.05, 0.04, 0.028, 0.017]), fin('rightHind', -1, 'pelvis', HIND, [0.05, 0.04, 0.028, 0.017]),
] as const;

const [HX, HZ] = [0.7, 0.155];
/** Where a place on its head is: ahead of its neck, to its left, and up. */
export const onFlatHead = (ahead: number, left: number, up: number): Point => [HX + ahead, left, HZ + up];
export const TIKTAALIK_EYE = { at: [0.215, 0.05, 0.058] as const, size: 0.021 };
export const TIKTAALIK_HINGE = onFlatHead(0.03, 0, -0.03);
/** Half as wide and as high as its head is, so far ahead of its neck: broad and flat, like that of a crocodile. */
const wideAt = (f: number) => 0.166 * Math.sqrt(Math.max(1e-4, 1 - Math.max(0, (f - 0.02) / 0.445) ** 2.1)) + 0.004;
const highAt = (f: number) => 0.072 - 0.075 * Math.max(0, f - 0.05) - 0.07 * Math.max(0, f - 0.36);
const lip = (f: number) => -0.024 + 0.012 * smooth(f, 0.1, 0.42);

/** Something flat with round edges, as wide and as high as the head is there. */
function flat(f: number, u: number, s: number): number {
  const [w, h] = [wideAt(Math.min(0.462, Math.max(-0.05, f))), highAt(f)];
  const across = ((s / w) ** 2.6 + (Math.abs(u) / h) ** 2.6) ** (1 / 2.6);
  return Math.max((across - 1) * Math.min(w, h) * 0.8, f - 0.462, -0.09 - f);
}
function skull(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = flat(f, u, s);
  // Brows of bone, between which its eyes sit on top of its head.
  far = joined(far, egg(f - 0.21, u - 0.052, s - 0.05, 0.047, 0.022, 0.03), 0.02);
  far = joined(far, egg(f - 0.31, u - 0.036, s, 0.12, 0.018, 0.03), 0.03);
  // Behind them, two holes through which it breathes.
  far = without(far, egg(f - 0.115, u - 0.078, s - 0.062, 0.028, 0.02, 0.012), 0.014);
  far = without(far, egg(f - TIKTAALIK_EYE.at[0], u - TIKTAALIK_EYE.at[2] - 0.004, s - TIKTAALIK_EYE.at[1] - 0.014, 0.026, 0.016, 0.022), 0.008);
  far = without(far, egg(f - 0.42, u - 0.005, s - 0.05, 0.009, 0.007, 0.009), 0.006);
  // Seams between the plates of its skull.
  far += 0.0022 * Math.exp(-(((u > 0 ? s - 0.03 - 0.1 * f : 1) / 0.004) ** 2)) + 0.0035 * (rough(f * 26, y * 26, 3) - 0.5) * smooth(u, 0, 0.03);
  far = without(far, u - lip(f), 0.006);
  return without(far, egg(f - 0.19, u - lip(f), s, 0.24, 0.022, 0.125), 0.01);
}
function jaw(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = Math.max(flat(f + 0.004, u + 0.004, s), -0.02 - f);
  far = joined(far, egg(f - 0.05, u + 0.04, s - 0.11, 0.075, 0.03, 0.04), 0.02);
  far = without(far, lip(f) - 0.003 - u, 0.006);
  far = without(far, egg(f - 0.19, u - lip(f), s, 0.235, 0.02, 0.12), 0.01);
  return joined(far, egg(f - 0.17, u - lip(f) + 0.017, s, 0.15, 0.012, 0.055), 0.01);
}

/** Where its teeth are: a row of small ones along the edge of its jaws. */
export function tiktaalikTeeth(): { upper: boolean; at: Point; long: number; side: number }[] {
  const all: { upper: boolean; at: Point; long: number; side: number }[] = [];
  for (const upper of [true, false]) {
    for (let i = 0; i < 21; i++) {
      const f = 0.44 - 0.31 * (i / 20) ** 1.25 - (upper ? 0 : 0.004);
      const long = (0.008 + 0.004 * (((i * 5) % 7) / 6)) * (i === 3 || i === 7 ? 1.5 : 1);
      for (const side of [1, -1]) all.push({ upper, at: onFlatHead(f, side * (wideAt(f) - 0.012), lip(f) + (upper ? 0.004 : -0.005)), long, side });
    }
  }
  return all;
}

/** Its fins are sculpted by themselves from here on outwards. */
const SIDE = 0.18;

export const tiktaalik: Body = {
  spine: SPINE,
  chain: [
    { name: 'tail5', begins: -9, joint: 1, parent: 'tail4' }, { name: 'tail4', begins: 1, joint: 2, parent: 'tail3' }, { name: 'tail3', begins: 2, joint: 3, parent: 'tail2' }, { name: 'tail2', begins: 3, joint: 4, parent: 'tail1' }, { name: 'tail1', begins: 4, joint: 5, parent: 'pelvis' },
    { name: 'pelvis', begins: 5.4, joint: 6, parent: null }, { name: 'chest', begins: 7.6, joint: 8, parent: 'pelvis' }, { name: 'neck', begins: 9.7, joint: 10, parent: 'chest' }, { name: 'head', begins: 11.1, joint: 11, parent: 'neck' },
  ],
  limbs: FINS,
  more: [{ name: 'jaw', parent: 'head', at: TIKTAALIK_HINGE }],
  add(far, x, y, z) {
    const s = Math.abs(y);
    if (x < 0.62) {
      // Shoulders and hips.
      far = joined(far, egg(x - 0.46, s - 0.105, z - 0.115, 0.1, 0.065, 0.05), 0.05);
      far = joined(far, egg(x + 0.2, s - 0.07, z - 0.11, 0.08, 0.055, 0.045), 0.04);
      if (x < -0.3) {
        // A fin above and below the tail, as thin as a leaf.
        const high = 0.062 * smooth(x, -0.42, -0.85) * (1 - 0.55 * smooth(x, -1.1, -1.4)) + 0.01;
        const blade = Math.max(s - 0.0055 - 0.016 * smooth(Math.abs(z - 0.112), high + 0.04, 0.03), Math.abs(z - 0.114) - high - 0.055 * smooth(x, -1.35, -0.6) - 0.012 * Math.sin(17 * x), Math.abs(x + 0.94) - 0.52 + 2.4 * (z - 0.114) ** 2);
        far = joined(far, blade, 0.02);
      }
    }
    far = joined(far, skull(x - HX, z - HZ, y), x < 0.74 ? 0.045 : 0.006);
    // Flat below, where it lies on the ground.
    return Math.max(far, 0.018 - z);
  },
  pieces: [
    { from: [-1.5, -SIDE - 0.012, -0.01], to: [HX + 0.03, SIDE + 0.012, 0.27], cell: 0.0095 },
    { from: [HX - 0.014, -0.2, 0.02], to: [HX + 0.5, 0.2, 0.26], cell: 0.0062 },
    { form: (x, y, z) => jaw(x - HX, z - HZ, y), bone: 'jaw', from: [HX - 0.04, -0.2, 0.04], to: [HX + 0.5, 0.2, 0.17], cell: 0.0062 },
    ...FINS.map(({ joints }) => {
      const [side, x] = [Math.sign(joints[0]![1]), joints[0]![0]];
      const [near, away] = [SIDE - 0.02, Math.abs(joints[3]![1]) + 0.1];
      return { from: [x - 0.13, side > 0 ? near : -away, 0], to: [x + 0.16, side > 0 ? away : -near, 0.24], cell: 0.0075 } as const;
    }),
  ],
  shade: 0.02,
  colour({ x, y, z, ny, nz, ofLimb, bent, along }, piece) {
    const [f, u] = [x - HX, z - HZ];
    if (piece.bone || f > 0.1) {
      const s = Math.abs(y);
      const inside = piece.bone ? Math.min(egg(f - 0.19, u - lip(f), s, 0.235, 0.02, 0.12), egg(f - 0.17, u - lip(f) + 0.017, s, 0.15, 0.012, 0.055)) : egg(f - 0.19, u - lip(f), s, 0.24, 0.022, 0.125);
      if (inside < 0.003 && s < 0.12) return blend([0.2, 0.06, 0.05], [0.36, 0.17, 0.13], smooth(f, 0.1, 0.4));
    }
    const spots = rough(x * 9 + 3, y * 9 + 5 * z, 4);
    const above = smooth(nz + 0.55 * (spots - 0.5) + 6 * (z - 0.1), -0.55, 0.45);
    let colour = blend([0.36, 0.3, 0.17], [0.105, 0.088, 0.042], above);
    // Dark blotches on its back, and a net of them on its sides.
    colour = blend(colour, [0.03, 0.027, 0.018], 0.85 * smooth(spots + 0.12 * Math.sin(11 * x), 0.52, 0.64) * smooth(above, 0.25, 0.8));
    colour = blend(colour, [0.26, 0.2, 0.075], 0.55 * smooth(rough(x * 21 + 9, y * 21 + z * 13, 3), 0.62, 0.74) * above);
    // Its brows and the edge of its mouth are paler.
    colour = blend(colour, [0.3, 0.225, 0.095], 0.6 * smooth(f, 0.02, 0.1) * smooth(Math.abs(u - lip(f)), 0.026, 0.006) * smooth(Math.abs(ny), 0.2, 0.6));
    if (along < 4) colour = blend(colour, [0.16, 0.11, 0.05], 0.6 * smooth(Math.abs(z - 0.113), 0.05, 0.1));
    if (ofLimb > 0.4) colour = blend(colour, [0.17, 0.12, 0.055], 0.5 * smooth(bent, 1, 2.6));
    return colour;
  },
  skin({ x, ofLimb, bent, along }, piece) {
    const atHead = piece.bone ? 1 : smooth(x, HX - 0.02, HX + 0.06);
    const joint = ofLimb * smooth(Math.abs(bent - 1), 0.45, 0);
    return [x, (1 - ofLimb) * (0.12 + 0.3 * smooth(along, 9.6, 10.6)) * (1 - atHead), 0.5 * joint, atHead];
  },
};

/** How far its body lies below its bones, where it rests on the ground. */
export const BELLY = 0.018;

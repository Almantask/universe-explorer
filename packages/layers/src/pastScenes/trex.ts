import { egg, joined, limb, without } from '../sculpt';
import { blend, type Body, type Knot, type Limb, type Point } from './body';
import { rough, smooth } from './chance';

/** Tyrannosaurus, 12 metres long, after the skeletons from Montana and South Dakota. Its hips are at 0. */
const SPINE: readonly Knot[] = [
  [-6.9, 3.0, 0.03, 0.03], [-5.9, 2.96, 0.085, 0.075], [-4.9, 2.96, 0.15, 0.125], [-3.9, 3.0, 0.24, 0.19], [-3.0, 3.05, 0.36, 0.28], [-2.1, 3.08, 0.54, 0.44], [-1.2, 3.07, 0.74, 0.57], [-0.3, 3.03, 0.89, 0.66],
  [0.6, 2.95, 0.97, 0.75], [1.5, 2.93, 1.0, 0.82], [2.3, 3.07, 0.9, 0.75], [2.85, 3.38, 0.75, 0.6], [3.2, 3.75, 0.64, 0.51], [3.48, 4.08, 0.57, 0.46], [3.78, 4.3, 0.53, 0.45],
];
const LAST = SPINE.length - 1;

const leg = (name: string, side: number): Limb => ({
  name, parent: 'pelvis', soft: 0.42,
  joints: ([[-0.1, 0.42, 2.86], [0.66, 0.68, 1.84], [-0.28, 0.62, 0.86], [0.14, 0.6, 0.14], [0.6, 0.6, 0.07]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.72, 0.36, 0.165, 0.15, 0.08], flat: [1.6, 1.2, 1.1, 1, 1], bulge: [0.1, 0.13, 0.0, 0],
  parts: ['Thigh', 'Shin', 'Foot', 'Toes'].map((part) => name + part),
});
const arm = (name: string, side: number): Limb => ({
  name, parent: 'chest', soft: 0.16,
  joints: ([[2.42, 0.5, 2.62], [2.3, 0.66, 2.2], [2.62, 0.62, 2.02], [2.86, 0.58, 1.9]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.17, 0.1, 0.062, 0.03], bulge: [0.02, 0.02, 0],
  parts: ['Upper', 'Lower', 'Hand'].map((part) => name + part),
});
export const TREX_LEGS = [leg('left', 1), leg('right', -1)] as const;
const ARMS = [arm('leftArm', 1), arm('rightArm', -1)] as const;

/** How large its head is beside what follows, which hangs a little. */
const SIZE = 1.14;
const NOD = -0.12;
const [CN, SN] = [Math.cos(NOD), Math.sin(NOD)];
const [OX, OZ] = [SPINE[LAST]![0], SPINE[LAST]![1]];
/** Where a place on the head is: ahead of its joint, to its left, and up. */
export const onHead = (ahead: number, left: number, up: number): Point => [OX + SIZE * (ahead * CN - up * SN), SIZE * left, OZ + SIZE * (ahead * SN + up * CN)];
const inHead = (x: number, z: number): [ahead: number, up: number] => [((x - OX) * CN + (z - OZ) * SN) / SIZE, (-(x - OX) * SN + (z - OZ) * CN) / SIZE];
export const TREX_EYE = { at: [0.5, 0.252, 0.19] as const, size: 0.05 };
export const TREX_HINGE = onHead(0.1, 0, -0.17);
/** How high the line between its lips is. The upper jaw is deepest in its middle. */
const lip = (ahead: number) => -0.165 - 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, (ahead - 0.3) / 1.0))) ** 1.4;

/** Something round that gets thinner from one place on the head to another. */
const taper = (f: number, u: number, s: number, from: number, to: number, high: readonly [number, number], wide: readonly [number, number], up: readonly [number, number]) => {
  const t = Math.min(1, Math.max(0, (f - from) / (to - from)));
  const [h, w] = [high[0] + (high[1] - high[0]) * t, wide[0] + (wide[1] - wide[0]) * t];
  return egg(f - from - (to - from) * t, u - up[0] - (up[1] - up[0]) * t, s, Math.min(h, w), h, w);
};

function skull(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = egg(f - 0.2, u - 0.02, s, 0.42, 0.38, 0.41);
  far = joined(far, taper(f, u, s, 0.35, 1.26, [0.32, 0.215], [0.285, 0.165], [0.05, -0.012]), 0.12);
  // Flat flanks, as a block rather than a sausage.
  far = joined(far, Math.max(Math.abs(f - 0.82) - 0.42, Math.abs(u - 0.02 - 0.09 * (0.82 - f)) - 0.17, s - 0.2 + 0.11 * (f - 0.5)), 0.12);
  // A rough ridge along the nose, and horns of bone in front of and behind the eyes.
  far = joined(far, egg(f - 0.88, u - 0.235, s, 0.4, 0.05, 0.075), 0.06);
  far = joined(far, egg(f - 0.61, u - 0.28, s - 0.19, 0.14, 0.06, 0.05), 0.07);
  far = joined(far, egg(f - 0.38, u - 0.255, s - 0.262, 0.15, 0.06, 0.07), 0.07);
  // The cheek, and the hollows between the bars of the skull.
  far = joined(far, egg(f - 0.32, u + 0.08, s - 0.27, 0.2, 0.13, 0.09), 0.08);
  far = without(far, egg(f - 0.18, u - 0.1, s - 0.45, 0.1, 0.13, 0.085), 0.09);
  far = without(far, egg(f - 0.84, u - 0.05, s - 0.355, 0.2, 0.11, 0.1), 0.08);
  far = without(far, egg(f - TREX_EYE.at[0], u - TREX_EYE.at[2], s - TREX_EYE.at[1] - 0.045, 0.078, 0.056, 0.06), 0.03);
  far = without(far, egg(f - 1.31, u - 0.055, s - 0.15, 0.045, 0.026, 0.035), 0.022);
  far += 0.006 * (rough(f * 9, u * 9 + 3 * y, 2) - 0.5) * smooth(u, 0.02, 0.2);
  // It ends at the lips, and is hollow above them.
  far = without(far, Math.max(u - lip(f), 0.27 - f), 0.025);
  return without(far, egg(f - 0.82, u - lip(f), s, 0.62, 0.12, 0.15), 0.03);
}

function jaw(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = taper(f, u, s, 0.14, 1.2, [0.2, 0.125], [0.3, 0.15], [-0.32, -0.29]);
  far = joined(far, egg(f - 0.1, u + 0.2, s - 0.12, 0.24, 0.23, 0.22), 0.08);
  far = without(far, Math.max(lip(f) - 0.014 - u, 0.24 - f), 0.02);
  far = without(far, egg(f - 0.78, u - lip(f), s, 0.56, 0.1, 0.13), 0.025);
  // A tongue.
  return joined(far, egg(f - 0.7, u - lip(f) + 0.075, s, 0.4, 0.04, 0.075), 0.02);
}

/** Where its teeth are, how long they are, and which way they lean. They stand along the edge of the jaws. */
export function trexTeeth(): { upper: boolean; at: Point; long: number; lean: number; side: number }[] {
  const all: { upper: boolean; at: Point; long: number; lean: number; side: number }[] = [];
  for (const upper of [true, false]) {
    const count = upper ? 14 : 12;
    const form = upper ? skull : jaw;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      // Around the snout: from its middle outwards until there is only air.
      const round = 0.5 * Math.PI * (1 - t) ** 0.62 * 1.86 + 0.09;
      const from = 0.95;
      let out = 0.9;
      const spot = (out: number) => [from + out * Math.cos(round), Math.abs(out * Math.sin(round))] as const;
      const u = (f: number) => lip(f) + (upper ? 0.022 : -0.035);
      while (out > 0.05 && form(spot(out)[0], u(spot(out)[0]), spot(out)[1]) > 0) out -= 0.004;
      const [f, wide] = spot(out - 0.03);
      const long = (upper ? 0.125 : 0.095) * (0.45 + 0.55 * Math.sin(Math.PI * (0.18 + 0.6 * t))) * (0.8 + 0.35 * (((i * 7) % 5) / 4));
      if (f > 0.46) for (const side of [1, -1]) all.push({ upper, at: onHead(f, side * wide, u(f)), long, lean: 0.22 - 0.3 * t, side });
    }
  }
  return all;
}

const TOES = [[0, 0.5], [0.42, 0.42], [-0.42, 0.42]] as const;
/** Three toes with claws, and a small one behind. */
function toes(x: number, y: number, z: number, [bx, by, bz]: Point): number {
  let far = Infinity;
  for (const [turn, long] of TOES) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [mid, end, tip]: Point[] = [[bx + 0.55 * long * c, by + 0.55 * long * s, 0.105], [bx + long * c, by + long * s, 0.075], [bx + (long + 0.17) * c, by + (long + 0.17) * s, 0.02]];
    far = joined(far, limb(x, y, z, [bx, by, bz], mid!, 0.1, 0.085), 0.05);
    far = joined(far, limb(x, y, z, mid!, end!, 0.085, 0.062), 0.03);
    far = joined(far, egg(x - bx - 0.36 * long * c, y - by - 0.36 * long * s, z - 0.05, 0.1, 0.075, 0.05), 0.03);
    far = joined(far, limb(x, y, z, end!, tip!, 0.045, 0.008), 0.012);
  }
  return far;
}

export const trex: Body = {
  spine: SPINE,
  chain: [
    { name: 'tail5', begins: -9, joint: 2, parent: 'tail4' }, { name: 'tail4', begins: 2, joint: 3, parent: 'tail3' }, { name: 'tail3', begins: 3, joint: 4, parent: 'tail2' }, { name: 'tail2', begins: 4, joint: 5, parent: 'tail1' }, { name: 'tail1', begins: 5, joint: 6, parent: 'pelvis' },
    { name: 'pelvis', begins: 6.2, joint: 7, parent: null }, { name: 'chest', begins: 8.6, joint: 9, parent: 'pelvis' }, { name: 'neck0', begins: 11, joint: 11, parent: 'chest' }, { name: 'neck1', begins: 12, joint: 12, parent: 'neck0' }, { name: 'neck2', begins: 13, joint: 13, parent: 'neck1' }, { name: 'head', begins: 14.1, joint: 14, parent: 'neck2' },
  ],
  limbs: [...TREX_LEGS, ...ARMS],
  more: [{ name: 'jaw', parent: 'head', at: TREX_HINGE }],
  add(far, x, y, z) {
    const s = Math.abs(y);
    if (x < 3.4) {
      // Hips, the muscle that pulls the leg back, and the shoulder.
      far = joined(far, egg(x + 0.15, s - 0.3, z - 3.05, 0.75, 0.62, 0.38), 0.3);
      far = joined(far, egg(x + 1.0, s - 0.24, z - 2.82, 0.85, 0.34, 0.24), 0.3);
      far = joined(far, egg(x - 2.35, s - 0.46, z - 2.85, 0.5, 0.42, 0.2), 0.2);
      if (z < 0.65) for (const { joints } of TREX_LEGS) far = joined(far, toes(x, y, z, joints[3]!), 0.04);
      if (z < 2.1 && x > 2.4) {
        // Two fingers.
        for (const spread of [-0.05, 0.05]) far = joined(far, limb(x, s, z, [2.72, 0.6 + 0.6 * spread, 1.97], [2.93, 0.58 + spread, 1.82], 0.034, 0.024), 0.02);
      }
      return Math.max(far, 0.004 - z);
    }
    const [f, u] = inHead(x, z);
    return joined(far, SIZE * skull(f, u, y / SIZE), f < 0.3 ? 0.2 : 0.02);
  },
  pieces: [
    { from: [-7.1, -1.25, 0.34], to: [OX + 0.1, 1.25, 5.0], cell: 0.05 },
    { from: [OX - 0.02, -0.6, 3.35], to: [OX + 1.85, 0.6, 4.98], cell: 0.02 },
    { form: (x, y, z) => { const [f, u] = inHead(x, z); return SIZE * jaw(f, u, y / SIZE); }, bone: 'jaw', from: [OX - 0.35, -0.52, 3.35], to: [OX + 1.75, 0.52, 4.4], cell: 0.02 },
    { from: [-0.75, 0.05, -0.02], to: [1.05, 1.15, 0.42], cell: 0.021 },
    { from: [-0.75, -1.15, -0.02], to: [1.05, -0.05, 0.42], cell: 0.021 },
  ],
  shade: 0.17,
  colour({ x, y, z, ny, nz, along, ofLimb, bent, limb: of }, piece) {
    const [f, u] = inHead(x, z);
    if (piece.bone || f > 0.3) {
      // Inside the mouth.
      const s = Math.abs(y) / SIZE;
      const inside = piece.bone ? Math.min(egg(f - 0.78, u - lip(f), s, 0.56, 0.1, 0.13), egg(f - 0.7, u - lip(f) + 0.075, s, 0.4, 0.04, 0.075)) : egg(f - 0.82, u - lip(f), s, 0.62, 0.12, 0.15);
      if (inside < 0.014 && s < 0.14) return blend([0.2, 0.05, 0.045], [0.33, 0.115, 0.1], smooth(f, 0.4, 1.1));
    }
    const spots = rough(x * 1.5 + 11, z * 1.7 + 1.5 * Math.abs(y), 4);
    const above = smooth(nz + 0.4 * (spots - 0.5) + 0.25 * smooth(z, 2.4, 3.6), -0.35, 0.75);
    let colour = blend([0.255, 0.185, 0.115], [0.082, 0.054, 0.032], above);
    // Dark bands over back, hips and tail, which break up its shape among trees.
    const bands = Math.sin(3.1 * x + 1.2 * rough(x * 0.7, y + z, 2) * 6.3) + 1.4 * (spots - 0.5);
    colour = blend(colour, [0.022, 0.017, 0.014], 0.85 * smooth(bands, 0.15, 0.75) * smooth(z, 2.35 - 0.12 * Math.max(0, -x), 3.15) * (1 - 0.6 * ofLimb) * smooth(along, 14.2, 13));
    if (ofLimb > 0.5 && of) colour = blend(colour, [0.055, 0.04, 0.028], 0.7 * smooth(bent, 1.6, 2.6));
    // A red crest along the nose and over the eyes, and a dark mask.
    const face = smooth(f, -0.05, 0.25) * smooth(along, 13.3, 13.9);
    colour = blend(colour, blend([0.23, 0.05, 0.028], [0.075, 0.03, 0.022], smooth(rough(x * 9, z * 9 + y * 7, 3), 0.42, 0.66)), face * 0.85 * smooth(u + 0.05 * (spots - 0.5), 0.17, 0.27));
    colour = blend(colour, [0.042, 0.03, 0.024], face * 0.7 * smooth(Math.hypot((f - 0.52) / 1.7, u - 0.16), 0.13, 0.05));
    colour = blend(colour, [0.33, 0.25, 0.165], face * 0.55 * smooth(u, lip(f) + 0.12, lip(f) - 0.05) * smooth(ny * Math.sign(y), 0.2, 0.7));
    // Claws, and mud on its feet.
    if (z < 0.4 && !piece.bone && x < 2) {
      const toe = Math.min(...TREX_LEGS.flatMap(({ joints }) => TOES.map(([turn, long]) => Math.hypot(x - joints[3]![0] - (long + 0.11) * Math.cos(turn), y - joints[3]![1] - (long + 0.11) * Math.sin(turn)))));
      colour = blend(colour, [0.1, 0.074, 0.048], 0.7 * smooth(z, 0.26, 0.03));
      if (toe < 0.095) colour = [0.028, 0.024, 0.022];
    }
    return colour;
  },
  skin({ along, x, y, ofLimb, bent, z }, piece) {
    const [f] = inHead(x, z);
    const atHead = piece.bone ? 1 : smooth(f, 0.0, 0.3) * smooth(along, 13.4, 13.9);
    const joint = ofLimb * Math.max(smooth(Math.abs(bent - 1), 0.4, 0), smooth(Math.abs(bent - 2), 0.35, 0), smooth(bent, 2.2, 3));
    const inNeck = smooth(along, 10.6, 11.8) * (1 - atHead);
    // Along the body, and then up along the neck, without a jump in between.
    const up = 2.3 + 0.7 * (x - 2.3) + 0.71 * (z - 3.07) - 0.1 * y * y;
    return [x + (up - x) * smooth(x + 0.5 * z, 3.4, 4.9) + 6, (1 - ofLimb) * (0.22 + 0.34 * inNeck + 0.3 * smooth(along, 6, 3)), Math.min(1, 0.25 * ofLimb + 0.8 * joint), atHead];
  },
};

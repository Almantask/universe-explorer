import { egg, joined, limb, without } from '../sculpt';
import { blend, type Body, type Knot, type Limb, type Point, type Tint } from './body';
import { rough, smooth } from './chance';

/** Triceratops, eight and a half metres long, after the skeletons from Montana and Wyoming. Its hips are at 0. */
const SPINE: readonly Knot[] = [
  [-3.5, 0.95, 0.03, 0.03], [-2.8, 1.12, 0.1, 0.09], [-2.1, 1.38, 0.2, 0.17], [-1.4, 1.68, 0.36, 0.3], [-0.7, 1.9, 0.6, 0.52],
  [0.1, 2.0, 0.83, 0.76], [0.95, 1.98, 0.98, 0.97], [1.8, 1.88, 1.0, 0.98], [2.55, 1.8, 0.86, 0.78], [3.05, 1.8, 0.64, 0.56], [3.42, 1.83, 0.54, 0.47], [3.72, 1.86, 0.47, 0.42],
];
const LAST = SPINE.length - 1;

const leg = (name: string, side: number, parent: string, joints: readonly Point[], thick: readonly number[], soft: number, flat: number): Limb => ({
  name, parent, soft, thick, joints: joints.map(([x, y, z]) => [x, side * y, z] as const),
  flat: [flat, 1.1, 1, 1], bulge: [0.04, 0.04, 0], parts: ['Upper', 'Lower', 'Foot'].map((part) => name + part),
});
const of = (side: number, name: string) => [
  leg(`${name}Hind`, side, 'pelvis', [[-0.05, 0.46, 2.0], [0.46, 0.74, 1.16], [-0.14, 0.7, 0.44], [0.08, 0.7, 0.14]], [0.7, 0.33, 0.2, 0.225], 0.4, 1.5),
  leg(`${name}Front`, side, 'chest', [[2.42, 0.56, 1.72], [2.2, 0.86, 1.02], [2.46, 0.8, 0.42], [2.6, 0.8, 0.13]], [0.56, 0.29, 0.17, 0.2], 0.32, 1.4),
];
export const TRICERATOPS_LEGS = [...of(1, 'left'), ...of(-1, 'right')] as readonly Limb[];

/** How large its head is beside what follows, which hangs. */
const SIZE = 1.17;
const NOD = -0.42;
const [CN, SN] = [Math.cos(NOD), Math.sin(NOD)];
const [OX, OZ] = [SPINE[LAST]![0], SPINE[LAST]![1]];
/** Where a place on the head is: ahead of its joint, to its left, and up. */
export const onHornedHead = (ahead: number, left: number, up: number): Point => [OX + SIZE * (ahead * CN - up * SN), SIZE * left, OZ + SIZE * (ahead * SN + up * CN)];
const inHead = (x: number, z: number): [ahead: number, up: number] => [((x - OX) * CN + (z - OZ) * SN) / SIZE, (-(x - OX) * SN + (z - OZ) * CN) / SIZE];
export const TRICERATOPS_EYE = { at: [0.56, 0.262, 0.17] as const, size: 0.046 };
export const TRICERATOPS_HINGE = onHornedHead(0.22, 0, -0.16);
/** The horn above its eye, from its foot to its tip, on the head, and how thick it is there. */
export const HORN: readonly (readonly [ahead: number, left: number, up: number, thick: number])[] = [[0.56, 0.17, 0.3, 0.125], [0.68, 0.22, 0.55, 0.1], [0.88, 0.28, 0.78, 0.076], [1.14, 0.32, 0.94, 0.049], [1.45, 0.33, 1.02, 0.01]];

/** The frill: how far a place is along it from the back of the skull, and above its middle. It stands up at an angle and bends away at its sides. */
const [CF, SF] = [Math.cos(2.28), Math.sin(2.28)];
const inFrill = (f: number, u: number, s: number): [long: number, over: number] => {
  const [df, du] = [f - 0.2, u - 0.2];
  const long = df * CF + du * SF;
  return [long, -df * SF + du * CF + 0.3 * s * s + 0.12 * (long - 0.55) ** 2 - 0.05];
};
/** How far its edge is, for a way seen from the middle of the frill. It has a row of small horns. */
const edge = (turn: number) => 1 + 0.075 * Math.max(0, 1 - 2.4 * Math.abs(((turn * 3.35 + 100) % 1) - 0.5)) * smooth(Math.abs(turn), 2.3, 2.0);

function frill(f: number, u: number, s: number): number {
  const [long, over] = inFrill(f, u, s);
  const [dl, ds] = [(long - 0.48) / 0.72, s / 0.88];
  const round = Math.hypot(dl, ds);
  const rim = (round - edge(Math.atan2(ds, dl))) * 0.74;
  const thick = 0.04 + 0.035 * smooth(round, 0.7, 0.98) + 0.05 * smooth(long, 0.4, 0);
  const flat = Math.abs(over) - thick;
  return joined(Math.max(rim, flat), Math.hypot(Math.max(0, rim + 0.05), Math.max(0, flat + 0.05)) - 0.05, 0.001);
}

const LIP = (f: number) => -0.14 - 0.1 * smooth(f, 0.75, 1.3);
function skull(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = egg(f - 0.38, u - 0.05, s, 0.46, 0.31, 0.29);
  // Its snout gets narrower towards a beak that bends down.
  for (const [a, b, r, t] of [[[0.5, 0, 0.07], [0.98, 0, 0.0], 0.235, 0.18], [[0.98, 0, 0.0], [1.23, 0, -0.1], 0.18, 0.1], [[1.23, 0, -0.1], [1.31, 0, -0.26], 0.1, 0.012]] as const) far = joined(far, limb(f, s * 1.18, u, a, b, r, t), 0.06);
  // Cheek horn, ridge above the eye, and the horn on the nose.
  far = joined(far, limb(f, s, u, [0.34, 0.26, -0.02], [0.2, 0.44, -0.18], 0.1, 0.02), 0.08);
  far = joined(far, egg(f - 0.58, u - 0.25, s - 0.215, 0.15, 0.06, 0.075), 0.06);
  far = joined(far, limb(f, s, u, [1.02, 0, 0.14], [1.12, 0, 0.4], 0.09, 0.012), 0.05);
  for (let i = 1; i < HORN.length; i++) {
    const [a, b] = [HORN[i - 1]!, HORN[i]!];
    far = joined(far, limb(f, s, u, [a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3]), i === 1 ? 0.05 : 0.012);
  }
  far = joined(far, frill(f, u, s), 0.09);
  far = without(far, egg(f - TRICERATOPS_EYE.at[0], u - TRICERATOPS_EYE.at[2], s - TRICERATOPS_EYE.at[1] - 0.05, 0.07, 0.05, 0.06), 0.03);
  far = without(far, egg(f - 1.09, u - 0.0, s - 0.155, 0.075, 0.05, 0.05), 0.03);
  return without(far, Math.max(u - LIP(f), Math.abs(f - 0.9) - 0.5, s - 0.4), 0.02);
}
function jaw(f: number, u: number, y: number): number {
  const s = Math.abs(y);
  let far = limb(f, s * 0.95, u, [0.24, 0, -0.26], [0.95, 0, -0.29], 0.16, 0.12);
  far = joined(far, limb(f, s, u, [0.95, 0, -0.29], [1.25, 0, -0.245], 0.135, 0.03), 0.05);
  far = joined(far, egg(f - 0.24, u + 0.16, s - 0.12, 0.15, 0.17, 0.12), 0.06);
  return without(far, Math.max(LIP(f) - 0.01 - u, 0.34 - f), 0.02);
}

/** Its hooves, around the ball of each foot. */
const HOOVES = [-0.95, -0.32, 0.32, 0.95] as const;
const isHorn = (f: number, u: number, s: number): number => {
  let near = Infinity;
  for (let i = 1; i < HORN.length; i++) {
    const [a, b] = [HORN[i - 1]!, HORN[i]!];
    near = Math.min(near, limb(f, s, u, [a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3]));
  }
  return smooth(near, 0.035, 0.01) * smooth(u, 0.34, 0.42);
};

export const triceratops: Body = {
  spine: SPINE,
  chain: [
    { name: 'tail3', begins: -9, joint: 2, parent: 'tail2' }, { name: 'tail2', begins: 2, joint: 3, parent: 'tail1' }, { name: 'tail1', begins: 3, joint: 4, parent: 'pelvis' },
    { name: 'pelvis', begins: 4.2, joint: 5, parent: null }, { name: 'chest', begins: 6.4, joint: 7, parent: 'pelvis' }, { name: 'neck0', begins: 8.6, joint: 8, parent: 'chest' }, { name: 'neck1', begins: 9.8, joint: 10, parent: 'neck0' }, { name: 'head', begins: 11.1, joint: 11, parent: 'neck1' },
  ],
  limbs: TRICERATOPS_LEGS,
  more: [{ name: 'jaw', parent: 'head', at: TRICERATOPS_HINGE }],
  add(far, x, y, z) {
    const s = Math.abs(y);
    if (x < 3.3 && z < 2.9) {
      far = joined(far, egg(x + 0.1, s - 0.4, z - 2.0, 0.75, 0.62, 0.42), 0.3);
      far = joined(far, egg(x - 2.35, s - 0.52, z - 1.72, 0.55, 0.6, 0.38), 0.3);
      if (z < 0.4) {
        for (const { joints, thick } of TRICERATOPS_LEGS) {
          const [bx, by] = joints[3]!;
          if (Math.hypot(x - bx, y - by) > 0.6) continue;
          for (const turn of HOOVES) far = joined(far, egg(x - bx - thick[3]! * 0.92 * Math.cos(turn), y - by - thick[3]! * 0.92 * Math.sin(turn), z - 0.075, 0.1, 0.08, 0.075), 0.035);
        }
      }
      far = Math.max(far, 0.004 - z);
    }
    if (x < 2.4) return far;
    const [f, u] = inHead(x, z);
    return joined(far, SIZE * skull(f, u, y / SIZE), f < 0.35 && s < 0.5 ? 0.12 : 0.02);
  },
  pieces: [
    { from: [-3.7, -1.35, -0.03], to: [OX - 0.02, 1.35, 3.1], cell: 0.043 },
    { from: [OX - 1.3, -1.2, 0.8], to: [OX + 2.2, 1.2, 3.8], cell: 0.0265 },
    { form: (x, y, z) => { const [f, u] = inHead(x, z); return SIZE * jaw(f, u, y / SIZE); }, bone: 'jaw', from: [OX - 0.25, -0.42, 0.5], to: [OX + 1.55, 0.42, 2.2], cell: 0.024 },
  ],
  shade: 0.14,
  colour({ x, y, z, nx, nz, along, ofLimb }, piece) {
    const [f, u] = inHead(x, z);
    const s = Math.abs(y) / SIZE;
    const spots = rough(x * 2 + 31, z * 2.1 + 1.5 * s, 4);
    const above = smooth(nz + 0.4 * (spots - 0.5) + 0.2 * smooth(z, 1.6, 2.6), -0.35, 0.8);
    let colour: Tint = blend([0.215, 0.175, 0.122], [0.075, 0.066, 0.05], above);
    colour = blend(colour, [0.03, 0.027, 0.023], 0.7 * smooth(spots, 0.52, 0.64) * above);
    const [long, over] = inFrill(f, u, s);
    const onFrill = smooth(long, 0.02, 0.2) * smooth(Math.abs(over), 0.16, 0.1) * smooth(along, 8, 9);
    if (onFrill > 0) {
      const front = smooth(nx * CN + nz * SN, -0.1, 0.25);
      // Two large eyes that look at whoever stands in front of it, a red rim, and rays between them.
      const spot = Math.hypot((long - 0.62) / 0.92, s - 0.4);
      const rays = smooth(rough(Math.atan2(long - 0.1, s) * 7, long * 1.3 + 3, 3), 0.44, 0.6);
      let shown: Tint = blend([0.25, 0.16, 0.085], [0.135, 0.065, 0.04], rays);
      shown = blend(shown, [0.36, 0.26, 0.145], smooth(spot, 0.27, 0.235));
      shown = blend(shown, [0.028, 0.022, 0.02], smooth(spot + 0.03 * (spots - 0.5), 0.205, 0.175));
      shown = blend(shown, [0.19, 0.05, 0.03], 0.8 * smooth(Math.hypot((long - 0.48) / 0.72, s / 0.88), 0.86, 0.95));
      colour = blend(colour, shown, onFrill * (0.12 + 0.88 * front) * (piece.bone ? 0 : 1));
    }
    const horn = piece.bone ? 0 : Math.max(isHorn(f, u, s), smooth(Math.hypot(f - 1.1, s) - 0.3 * (0.42 - u), 0.09, 0.05) * smooth(u, 0.2, 0.26));
    const beak = smooth(f, 1.08, 1.14) * smooth(u, 0.12, 0.06);
    const tip = smooth(f, 0.8, 1.4);
    colour = blend(colour, blend([0.2, 0.155, 0.1], [0.055, 0.045, 0.038], tip), horn);
    colour = blend(colour, [0.075, 0.06, 0.045], beak);
    colour = blend(colour, [0.1, 0.075, 0.05], 0.75 * smooth(z + 0.3 * (spots - 0.5), 0.75, 0.15) * (0.5 + 0.5 * ofLimb));
    if (z < 0.13 && ofLimb > 0.4) {
      const hoof = Math.min(...TRICERATOPS_LEGS.flatMap(({ joints, thick }) => HOOVES.map((turn) => Math.hypot(x - joints[3]![0] - thick[3]! * 1.1 * Math.cos(turn), y - joints[3]![1] - thick[3]! * 1.1 * Math.sin(turn)))));
      if (hoof < 0.085) colour = [0.05, 0.042, 0.035];
    }
    return colour;
  },
  skin({ x, y, z, along, ofLimb, bent }, piece) {
    const [f, u] = inHead(x, z);
    const horn = piece.bone ? smooth(f, 0.95, 1.05) : Math.max(isHorn(f, u, Math.abs(y) / SIZE), smooth(f, 1.08, 1.14));
    const joint = ofLimb * Math.max(smooth(Math.abs(bent - 1), 0.45, 0), smooth(Math.abs(bent - 2), 0.35, 0));
    const inNeck = smooth(along, 8, 9) * smooth(along, 11, 10.4);
    return [x + 6, (1 - ofLimb) * (0.25 + 0.4 * inNeck), Math.min(1, 0.3 * ofLimb + 0.8 * joint), horn];
  },
};

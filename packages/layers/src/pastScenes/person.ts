import { egg, joined, limb, without } from '../sculpt';
import { backOf, blend, type Body, type Corner, type Knot, type Limb, type Piece, type Point } from './body';
import { rough, smooth } from './chance';

/*
 * People as they may have looked 300,000 years ago: bodies like ours, faces like ours with stronger brows, and a head that is
 * longer and lower. They look along x, and their left is y. All of it is for somebody 1.65 metres tall.
 */

/** Which kind of person: their build, their face, their hair, and what they wear. */
export interface Build {
  /** Half of how wide the shoulders and the hips are, and how much stronger the muscles are. */
  shoulders: number;
  hips: number;
  strong: number;
  bosom: number;
  /** From 0 to 1. */
  brow: number;
  jaw: number;
  beard: number;
  wrinkles: number;
  /** How far the hair stands out, in metres, and whether it hangs down in strands. */
  hair: number;
  strands: boolean;
  wears: 'skirt' | 'dress' | 'cloak';
  /** How much coarser than others it may be made, because it is smaller. */
  coarse: number;
}

const SPINE = ({ hips, strong, bosom }: Build): readonly Knot[] => [
  [-0.005, 0.815, 0.07, 0.6 * hips + 0.02], [-0.012, 0.89, 0.108, hips], [-0.006, 0.965, 0.1, hips * 0.985], [0.004, 1.05, 0.084 + 0.006 * strong, 0.122 + 0.006 * strong], [0.002, 1.14, 0.094, 0.13 + 0.008 * strong], [-0.004, 1.235, 0.106 + 0.012 * bosom, 0.146 + 0.01 * strong],
  [-0.014, 1.315, 0.088, 0.142 + 0.012 * strong], [-0.02, 1.372, 0.062, 0.088], [-0.014, 1.418, 0.059, 0.06], [-0.008, 1.465, 0.06, 0.056], [-0.002, 1.52, 0.062, 0.054],
];

/** Which way its left hand points, its thumb and its palm, where the arm rests. */
const HAND = { along: [0.12, 0.6, -0.791], thumb: [0.9928, -0.0725, 0.0956], palm: [0, -0.7968, -0.6044] } as const satisfies Record<string, Point>;
export const WRIST: Point = [0.004, 0.497, 0.93];
const FRONT = (shoulders: number): readonly Point[] => [[-0.016, shoulders, 1.335], [-0.026, 0.347 + 0.6 * (shoulders - 0.165), 1.128], WRIST, [0.014, 0.548, 0.862]];
const LEG: readonly Point[] = [[-0.004, 0.09, 0.9], [0.014, 0.104, 0.487], [-0.018, 0.112, 0.078], [0.115, 0.13, 0.018]];

const mirrored = (points: readonly Point[], side: number): Point[] => points.map(([x, y, z]) => [x, side * y, z] as const);
export function limbsOf({ shoulders, strong }: Build) {
  const arm = (name: string, side: number): Limb => ({ name, parent: 'chest', soft: 0.035, joints: mirrored(FRONT(shoulders), side), thick: [0.05 + 0.006 * strong, 0.035 + 0.003 * strong, 0.0245, 0.024], flat: [1.05, 1, 1, 1], bulge: [0.003 + 0.007 * strong, 0.005 + 0.003 * strong, 0], parts: ['Upper', 'Lower', 'Hand'].map((part) => name + part) });
  const leg = (name: string, side: number): Limb => ({ name, parent: 'pelvis', soft: 0.04, joints: mirrored(LEG, side), thick: [0.082, 0.05, 0.034, 0.02], flat: [1, 1, 1, 0.75], bulge: [0.006, 0.004, 0], parts: ['Thigh', 'Shin', 'Foot'].map((part) => name + part) });
  return { leftArm: arm('leftArm', 1), rightArm: arm('rightArm', -1), leftLeg: leg('leftLeg', 1), rightLeg: leg('rightLeg', -1) };
}

const [HX, HZ] = [0.018, 1.536];
/** Where a place on the head is: ahead of its middle, to its left, and above its eyes. */
export const onHead = (ahead: number, left: number, up: number): Point => [HX + ahead, left, HZ + up];
export const PERSON_EYE = { at: [0.0665, 0.0322, 0] as const, size: 0.0122 };

const cranium = (f: number, u: number, s: number, more = 0) => joined(egg(f + 0.021, s, u - 0.031, 0.104 + more, 0.0735 + more, 0.075 + more), egg(f - 0.035, s, u + 0.02, 0.048 + 0.6 * more, 0.06 + more, 0.075), 0.04);

function headOf({ brow, jaw, strong, wrinkles }: Build): (f: number, u: number, y: number) => number {
  return (f, u, y) => {
    const s = Math.abs(y);
    let far = cranium(f, u, s);
    if (far > 0.09) return far;
    // Jaw, chin and cheeks.
    far = joined(far, limb(f, s, u, [-0.004, 0.05 + 0.004 * jaw, -0.05], [0.056, 0.02 + 0.006 * jaw, -0.096 - 0.004 * jaw], 0.017 + 0.002 * jaw, 0.015 + 0.003 * jaw), 0.03);
    far = joined(far, egg(f - 0.05, s, u + 0.083, 0.036, 0.034, 0.03), 0.03);
    far = joined(far, egg(f - 0.074, s, u + 0.101 + 0.003 * jaw, 0.0125, 0.017 + 0.005 * jaw, 0.0115), 0.018);
    far = joined(far, egg(f - 0.055, s - 0.047, u + 0.031, 0.02, 0.018, 0.013), 0.02);
    far = joined(far, egg(f - 0.066, s - 0.03, u + 0.055, 0.017, 0.022, 0.022), 0.025);
    // Eyes lie in hollows below the brow.
    far = without(far, egg(f - 0.091, s - 0.0335, u + 0.001, 0.0195, 0.0205, 0.0145), 0.014);
    far = joined(far, limb(f, s, u, [0.0795, 0.008, 0.0185], [0.069, 0.051, 0.0165], 0.0065 + 0.0035 * brow, 0.0055 + 0.0025 * brow), 0.013);
    // Flesh above and below the ball of the eye, that its lids go over into.
    far = joined(far, egg(f - 0.0705, s - 0.034, u - 0.0115, 0.0085, 0.0165, 0.0042), 0.006);
    far = joined(far, egg(f - 0.0695, s - 0.0335, u + 0.0128, 0.0082, 0.0155, 0.004), 0.007);
    // A broad nose.
    far = joined(far, limb(f, s, u, [0.0815, 0, 0.009], [0.1005, 0, -0.0315], 0.0062, 0.0098), 0.011);
    far = joined(far, egg(f - 0.1025, s, u + 0.0355, 0.0105, 0.0135, 0.0092), 0.007);
    far = joined(far, egg(f - 0.0925, s - 0.0168, u + 0.0395, 0.0112, 0.0085, 0.008), 0.006);
    far = without(far, egg(f - 0.0975, s - 0.0092, u + 0.0465, 0.0062, 0.0048, 0.0042), 0.0025);
    // Lips.
    far = joined(far, egg(f - 0.078, s, u + 0.0685, 0.0135, 0.03, 0.0205), 0.014);
    const bow = 0.0016 * Math.exp(-((s / 0.0045) ** 2)) - 0.055 * s;
    far = joined(far, egg(f - 0.0885 + 9 * s * s, s, u + 0.0625 - bow, 0.0098, 0.0272, 0.0068), 0.0045);
    far = joined(far, egg(f - 0.0865 + 9 * s * s, s, u + 0.0765, 0.0106, 0.0242, 0.0082), 0.0045);
    far = without(far, egg(f - 0.1, s, u + 0.0693 - 0.05 * s, 0.0165, 0.0275, 0.0019), 0.0034);
    far = without(far, egg(f - 0.0965, s, u + 0.0545, 0.006, 0.0032, 0.0075), 0.005);
    // Ears.
    far = joined(far, egg(f + 0.012 + 0.25 * u, s - 0.0745, u + 0.006, 0.0165, 0.0075, 0.03), 0.004);
    far = without(far, egg(f + 0.008 + 0.25 * u, s - 0.0825, u + 0.003, 0.0095, 0.0058, 0.0185), 0.005);
    // The skin of old people has folds, from the nose to the mouth, on the forehead and beside the eyes.
    if (wrinkles > 0 && f > 0.02) {
      const cheek = Math.abs(s - 0.021 - 0.3 * (-0.038 - u)) + 6 * Math.max(0, Math.abs(u + 0.055) - 0.02);
      const forehead = Math.max(0, 1 - Math.abs(u - 0.052) / 0.024) * Math.max(0, 1 - s / 0.05) * (0.5 + 0.5 * Math.sin(u * 720 + 3 * Math.sin(s * 60)));
      const foot = Math.max(0, 1 - Math.hypot(s - 0.058, u + 0.002) / 0.014) * (0.5 + 0.5 * Math.sin(1100 * (u - 0.2 * s)));
      far += wrinkles * (0.0028 * Math.exp(-((cheek / 0.0028) ** 2)) + 0.0016 * forehead + 0.0013 * foot);
    }
    return far + 0.0006 * strong * (rough(f * 60, y * 60 + u * 40, 2) - 0.5);
  };
}

/** Its hand, half closed, as if it held something. `d` goes along the hand, `t` to the thumb, and `n` out of the palm. */
function handOf(d: number, t: number, n: number): number {
  let far = joined(egg(d - 0.044, t - 0.002, n + 0.001, 0.05, 0.038, 0.0145), egg(d - 0.034, t - 0.024, n - 0.008, 0.032, 0.016, 0.014), 0.012);
  far = joined(far, limb(d, t, n, [-0.012, 0, 0], [0.03, 0, 0], 0.0235, 0.021), 0.014);
  for (let i = 0; i < 4; i++) {
    const [across, long, thick] = [0.0305 - 0.0197 * i, [0.074, 0.08, 0.075, 0.06][i]!, 0.0089 - 0.0005 * i];
    let [pd, pn, turn] = [0.081 - 0.0035 * Math.abs(i - 1.2), 0, 0.42 + 0.06 * i];
    for (let k = 0; k < 3; k++) {
      const piece = long * [0.46, 0.3, 0.24][k]!;
      const [qd, qn] = [pd + piece * Math.cos(turn), pn + piece * Math.sin(turn)];
      far = joined(far, limb(d, t, n, [pd, across, pn], [qd, across * 0.96, qn], thick - 0.0006 * k, thick - 0.0007 * (k + 1)), k === 0 ? 0.006 : 0.002);
      [pd, pn, turn] = [qd, qn, turn + [0.88, 0.62, 0][k]!];
    }
  }
  far = joined(far, limb(d, t, n, [0.022, 0.026, 0.006], [0.05, 0.047, 0.022], 0.0125, 0.0105), 0.01);
  return joined(far, limb(d, t, n, [0.05, 0.047, 0.022], [0.074, 0.042, 0.041], 0.0103, 0.0082), 0.003);
}
/** The same place, seen from its hand. `side` is 1 for the left one. */
function inHand(x: number, y: number, z: number, side: number): [number, number, number] {
  const [a, b, c] = [x - WRIST[0], side * y - WRIST[1], z - WRIST[2]];
  const by = ([p, q, r]: Point) => a * p + b * q + c * r;
  return [by(HAND.along), by(HAND.thumb), by(HAND.palm)];
}
/** Where something is that it holds: so far along the hand, towards the thumb, and out of the palm. */
export const heldIn = (side: number, along: number, thumb: number, palm: number): Point => {
  const { along: a, thumb: t, palm: n } = HAND;
  const at = [0, 1, 2].map((k) => WRIST[k]! + along * a[k]! + thumb * t[k]! + palm * n[k]!) as [number, number, number];
  return [at[0], side * at[1], at[2]];
};
export const HANDS = HAND;

const EDGE = 0.225;
const [NECK, CUFF, ANKLE] = [1.437, 0.486, 0.092];

export function personBody(build: Build): Body {
  const { shoulders, hips, strong, bosom, beard, hair, strands, wears, wrinkles, coarse } = build;
  const spine = SPINE(build);
  const { leftArm, rightArm, leftLeg, rightLeg } = limbsOf(build);
  const head = headOf(build);
  const back = backOf(spine);

  const add = (far: number, x: number, y: number, z: number): number => {
    const s = Math.abs(y);
    if (z > 1.38) far = joined(far, head(x - HX, z - HZ, y), 0.018);
    if (z > 0.8 && z < 1.5 && s < 0.3) {
      // Shoulders, and what goes from them to the neck, to the chest and to the back.
      far = joined(far, limb(x, s, z, [-0.024, 0.036, 1.43], [-0.022, shoulders - 0.03, 1.362], 0.036, 0.031), 0.05);
      far = joined(far, egg(x + 0.014, s - shoulders - 0.004, z - 1.334, 0.05, 0.047 + 0.006 * strong, 0.056), 0.035);
      far = joined(far, egg(x - 0.062, s - 0.068, z - 1.255, 0.036 + 0.006 * strong, 0.066, 0.05), 0.04);
      if (bosom > 0) far = joined(far, egg(x - 0.078, s - 0.07, z - 1.222, 0.05 * bosom, 0.056, 0.058), 0.035);
      far = joined(far, egg(x + 0.075, s - 0.075, z - 1.27, 0.035, 0.055, 0.09), 0.045);
      far = joined(far, egg(x + 0.07, s - 0.068, z - 0.885, 0.072, 0.076, 0.085), 0.05);
      // Collarbones, and the hollow above them.
      far = joined(far, limb(x, s, z, [0.045, 0.014, 1.375], [0.012, 0.13, 1.385], 0.0085, 0.008), 0.014);
    }
    if (z < 0.5) {
      // Calves, knees, heels and toes.
      far = joined(far, egg(x + 0.03, s - 0.108, z - 0.345, 0.036, 0.042, 0.1), 0.035);
      far = joined(far, egg(x - 0.04, s - 0.105, z - 0.487, 0.022, 0.032, 0.036), 0.025);
      far = joined(far, egg(x + 0.052, s - 0.112, z - 0.034, 0.032, 0.029, 0.034), 0.025);
      far = joined(far, egg(x - 0.05, s - 0.118, z - 0.03, 0.095, 0.034, 0.028), 0.03);
      if (z < 0.1) for (let i = 0; i < 5; i++) far = joined(far, egg(x - 0.158 + 0.0085 * i + 0.001 * i * i, s - 0.106 - 0.0165 * i, z - 0.0115, 0.022 - 0.002 * i, 0.0115 - 0.001 * i, 0.0112 - 0.0008 * i), 0.006);
      far = Math.max(far, 0.0005 - z);
    }
    if (s > 0.44) {
      const [d, t, n] = inHand(x, y, z, Math.sign(y));
      far = d > -0.02 ? joined(d > 0.02 ? 1 : far, handOf(d, t, n), 0.008) : far;
    }
    return far;
  };

  // What it wears: hides, a little thicker than it is itself, with a ragged edge.
  const body = (x: number, y: number, z: number): number => {
    let { far } = back(x, y, z);
    for (const one of [leftArm, rightArm]) far = joined(far, arm(one, x, y, z), one.soft);
    return add(far, x, y, z);
  };
  const ragged = (x: number, y: number) => 0.05 * (rough(5 * Math.atan2(y, x) + 9, 1.7, 3) - 0.5);
  const skirt = (x: number, y: number, z: number, hem: number, top: number) => {
    const down = Math.max(0, 0.98 - z);
    const fold = 0.006 * Math.sin(17 * Math.atan2(y, x) + 2 * Math.sin(9 * z)) * smooth(down, 0.05, 0.3);
    const round = egg(x + 0.004, y, 0, 0.116 + 0.13 * down + fold, hips + 0.016 + 0.12 * down + fold, 1);
    return Math.max(round, z - top - 0.02 * y / hips, hem + ragged(x, y) - z);
  };
  const worn = (x: number, y: number, z: number): number => {
    if (wears === 'skirt') return skirt(x, y, z, 0.6, 1.0);
    const crease = 0.004 * Math.sin(60 * (z + 0.6 * y) + 5 * rough(x * 9, y * 9 + z * 5, 2));
    const torso = body(x, y, z) - 0.017 - crease;
    if (wears === 'dress') {
      // Over its left shoulder, and below its right arm.
      const above = Math.max(torso, z - 1.29 - 0.95 * (y + 0.02) - 0.02 * Math.sin(30 * y), 0.93 - z, Math.abs(y) - shoulders - 0.012);
      return joined(above, skirt(x, y, z, 0.54, 1.02), 0.03);
    }
    // Around both shoulders and open in front.
    const open = x > 0 ? 0.052 - Math.abs(y) + 0.35 * Math.max(0, 1.1 - z) : -1;
    const cloak = Math.max(body(x, y, z) - 0.028 - crease, open, z - 1.41, 0.94 + ragged(x, y) - z, limbOut(x, y, z));
    return joined(cloak, skirt(x, y, z, 0.56, 1.0), 0.03);
  };
  /** A cloak ends above the elbow. */
  const limbOut = (_: number, y: number, z: number) => Math.abs(y) - 0.3 + 0.2 * (z - 1.2);

  const curls = (x: number, y: number, z: number) => 0.0085 * (rough(x * 95 + 3, y * 95 + 60 * z, 2) - 0.5) + 0.004 * Math.sin(170 * x) * Math.sin(170 * y) * Math.sin(170 * z);
  const locks: { from: Point; to: Point; via: Point }[] = [];
  if (strands) {
    for (let i = 0; i < 34; i++) {
      const turn = 0.85 + (4.6 * i) / 33;
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      const out = 1 + 0.12 * Math.sin(5.3 * i);
      locks.push({ from: onHead(-0.02 + 0.09 * c, 0.068 * n, 0.045), via: onHead(-0.022 + 0.122 * c * out, 0.094 * n * out, -0.02), to: onHead(-0.03 + 0.115 * c * out, 0.092 * n * out, -0.1 - 0.02 * Math.sin(3.1 * i)) });
    }
  }
  const hairy = (x: number, y: number, z: number): number => {
    const [f, u, s] = [x - HX, z - HZ, Math.abs(y)];
    // It ends in a line from the forehead to the ears, and at the neck.
    const line = Math.max(f - 0.081 + 0.8 * (u - 0.064) + 0.25 * s, 0.024 - u + 0.5 * Math.max(0, f + 0.02) + 3 * Math.max(0, f - 0.045));
    // Near its edge it is short.
    const far = without(cranium(f, u, s, hair * smooth(-line, -0.004, 0.024) + 0.002), -line, 0.005);
    const trimmed = Math.max(far + curls(x, y, z), -0.055 - u - 0.35 * Math.max(0, -f));
    if (!strands) return trimmed;
    let all = trimmed;
    if (trimmed > 0.12) return trimmed;
    for (const { from, via, to } of locks) {
      if (Math.abs(x - via[0]) > 0.055 || Math.abs(y - via[1]) > 0.055) continue;
      const twisted = 0.0012 * Math.sin(420 * z + 40 * y);
      all = Math.min(all, limb(x, y, z, from, via, 0.0085, 0.0078) + twisted, limb(x, y, z, via, to, 0.0078, 0.0062) + twisted);
    }
    return all;
  };

  /** A skirt hangs on both thighs, and stretches between them when they part. */
  const hung = (_: number, y: number, z: number) => {
    const hip = smooth(z, 0.84, 0.97);
    if (hip >= 1) return null;
    const left = smooth(y, -0.115, 0.115);
    return [['pelvis', hip], ['leftLegThigh', (1 - hip) * left], ['rightLegThigh', (1 - hip) * (1 - left)]] as const;
  };

  const hands = [1, -1].map((side): Piece => ({ from: [-0.095, side > 0 ? CUFF : -0.7, 0.72], to: [0.125, side > 0 ? 0.7 : -CUFF, 0.99], cell: 0.0042 * coarse }));
  const pieces: Piece[] = [
    { from: [-0.22, -EDGE - 0.012, ANKLE - 0.014], to: [0.24, EDGE + 0.012, NECK + 0.014], cell: 0.0112 * coarse },
    ...[1, -1].map((side): Piece => ({ from: [-0.12, side > 0 ? EDGE - 0.014 : -CUFF - 0.016, 0.84], to: [0.11, side > 0 ? CUFF + 0.016 : -EDGE + 0.014, 1.36], cell: 0.0086 * coarse })),
    ...hands,
    { from: [-0.16, -0.21, -0.004], to: [0.2, 0.21, ANKLE + 0.014], cell: 0.0064 * coarse },
    { from: [-0.13, -0.1, NECK - 0.004], to: [0.145, 0.1, 1.68], cell: 0.0034 * coarse ** 0.35 },
    { form: hairy, bone: 'head', from: [-0.2, -0.16, 1.42], to: [0.12, 0.16, 1.74], cell: (strands ? 0.0052 : 0.0058) * coarse },
    { form: worn, held: hung, from: [-0.26, -0.33, 0.5], to: [0.27, 0.33, 1.46], cell: 0.0108 * coarse },
  ];

  return {
    spine,
    chain: [
      { name: 'pelvis', begins: -9, joint: 2, parent: null }, { name: 'belly', begins: 3, joint: 3, parent: 'pelvis' }, { name: 'chest', begins: 4.6, joint: 5, parent: 'belly' },
      { name: 'neck', begins: 7.3, joint: 7, parent: 'chest' }, { name: 'head', begins: 9.1, joint: 9, parent: 'neck' },
    ],
    limbs: [leftArm, rightArm, leftLeg, rightLeg],
    more: [],
    add,
    pieces,
    shade: 0.012,
    colour: (corner, piece) => tint(corner, piece, { hairy: piece.form === hairy, worn: piece.form === worn, beard, wrinkles, strong }),
    // The last number says what it is: skin, hair or hide.
    skin: ({ x, ofLimb, bent }, piece) => [x, ofLimb * bent, 0, piece.form === hairy ? 1 : piece.form === worn ? 2 : 0],
  };
}

function arm({ joints, thick }: Limb, x: number, y: number, z: number): number {
  return Math.min(limb(x, y, z, joints[0]! as Point, joints[1]! as Point, thick[0]!, thick[1]!), limb(x, y, z, joints[1]! as Point, joints[2]! as Point, thick[1]!, thick[2]!));
}

/** Skin is told as how much lighter or darker, and redder, it is than that of the rest of the person. */
function tint({ x, y, z, nz }: Corner, _: Piece, { hairy, worn, beard }: { hairy: boolean; worn: boolean; beard: number; wrinkles: number; strong: number }): readonly [number, number, number] {
  if (hairy) return [1, 1, 1];
  if (worn) {
    const patch = rough(x * 5 + 4, y * 5 + z * 4, 3);
    return blend([0.86, 0.84, 0.82], [1.12, 1.1, 1.06], patch);
  }
  const [f, u, s] = [x - HX, z - HZ, Math.abs(y)];
  let colour: readonly [number, number, number] = [1, 1, 1];
  if (z > 1.4) {
    const lips = Math.max(0, 1 - Math.hypot(s / 0.0275, (u + 0.0695) / 0.0125) ** 4) * smooth(f, 0.07, 0.08);
    colour = blend(colour, [0.98, 0.62, 0.6], 0.85 * lips);
    // Eyebrows, and a beard that is as short as one can cut it with a stone.
    const brows = Math.max(0, 1 - Math.hypot((s - 0.032) / 0.0225, (u - 0.0225 + 9 * (s - 0.03) ** 2 - 0.05 * (s - 0.03)) / 0.0046) ** 2.5) * smooth(f, 0.05, 0.06);
    colour = blend(colour, [0.13, 0.12, 0.13], 0.88 * brows);
    const where = smooth(f + 0.35 * -u, 0.012, 0.045) * smooth(u, -0.036 - 0.32 * Math.max(0, s - 0.02) + 0.02, -0.052) * (1 - smooth(u, -0.108, -0.125)) * (1 - lips);
    const over = smooth(Math.abs(s - 0.004), 0.026, 0.02) * smooth(u, -0.049, -0.053) * smooth(u, -0.064, -0.06);
    colour = blend(colour, [0.12, 0.11, 0.12], beard * Math.max(0.82 * where, 0.7 * over) * (0.75 + 0.5 * rough(x * 300, y * 300 + z * 200, 2)));
    // Cheeks and nose have more blood in them.
    colour = blend(colour, [1.12, 0.88, 0.84], 0.5 * Math.max(0, 1 - Math.hypot((f - 0.1) / 0.03, s / 0.02, (u + 0.035) / 0.02)) + 0.35 * Math.max(0, 1 - Math.hypot((s - 0.045) / 0.026, (u + 0.034) / 0.022)));
    colour = blend(colour, [0.8, 0.74, 0.76], 0.5 * Math.max(0, 1 - Math.hypot((s - 0.033) / 0.024, (u + 0.004) / 0.017)));
  }
  if (Math.abs(y) > CUFF - 0.02) {
    // Palms are pale.
    const [d, , n] = inHand(x, y, z, Math.sign(y));
    colour = blend(colour, [1.75, 1.5, 1.4], 0.8 * smooth(n, 0.004, 0.012) * smooth(d, -0.005, 0.02));
  }
  if (z < 0.1) colour = blend(colour, [0.95, 0.88, 0.8], 0.6 * smooth(-nz, 0.2, 0.8) + 0.3 * smooth(z, 0.05, 0.0));
  return colour;
}

const ADULT: Build = { shoulders: 0.168, hips: 0.148, strong: 0.5, bosom: 0, brow: 0.5, jaw: 0.5, beard: 0, wrinkles: 0, hair: 0.018, strands: false, wears: 'skirt', coarse: 1 };
export const BUILDS = {
  man: { ...ADULT, shoulders: 0.18, strong: 1, brow: 1, jaw: 1, beard: 0.85, hair: 0.014 },
  woman: { ...ADULT, shoulders: 0.158, hips: 0.158, strong: 0.25, bosom: 1, brow: 0.35, jaw: 0.1, strands: true, hair: 0.013, wears: 'dress' },
  old: { ...ADULT, shoulders: 0.165, strong: 0.35, brow: 0.9, jaw: 0.6, beard: 1, wrinkles: 1, hair: 0.012, wears: 'cloak' },
  child: { ...ADULT, shoulders: 0.152, hips: 0.134, strong: 0, brow: 0, jaw: 0, hair: 0.026, coarse: 1.45 },
} as const satisfies Record<string, Build>;
export type Who = keyof typeof BUILDS;
export const PEOPLE = Object.fromEntries(Object.entries(BUILDS).map(([who, build]) => [who, personBody(build)])) as Record<Who, Body>;

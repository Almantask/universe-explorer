import { egg, joined, limb, without } from '../sculpt';
import { blend, type Body, type Corner, type Knot, type Limb, type Point, type Tint } from './body';
import { smooth } from './chance';

/*
 * A small furry animal like Mesodma, which got through the end of the dinosaurs: a multituberculate, as large as a mouse. Of those,
 * mostly teeth and jaws are known, so its fur, its ears and its whiskers are made up. It is sculpted twenty times as large as it is.
 */
export const SURVIVOR_SCALE = 0.05;

const SPINE: readonly Knot[] = [
  [-2.75, 0.12, 0.018, 0.018], [-2.3, 0.07, 0.03, 0.03], [-1.8, 0.09, 0.042, 0.042], [-1.35, 0.19, 0.056, 0.056], [-1.02, 0.33, 0.13, 0.13],
  [-0.78, 0.43, 0.27, 0.27], [-0.45, 0.51, 0.36, 0.34], [-0.05, 0.54, 0.37, 0.35], [0.32, 0.53, 0.32, 0.3], [0.62, 0.55, 0.25, 0.25], [0.84, 0.6, 0.2, 0.2], [0.98, 0.63, 0.19, 0.19],
];

const front = (name: string, side: number): Limb => ({
  name, parent: 'chest', soft: 0.07,
  joints: ([[0.52, 0.2, 0.44], [0.4, 0.29, 0.25], [0.56, 0.24, 0.09], [0.66, 0.24, 0.045]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.13, 0.08, 0.042, 0.036], flat: [1.2, 1, 1, 0.9], bulge: [0.02, 0.012, 0],
  parts: ['Upper', 'Lower', 'Hand'].map((part) => name + part),
});
const hind = (name: string, side: number): Limb => ({
  name, parent: 'pelvis', soft: 0.09,
  joints: ([[-0.5, 0.25, 0.46], [-0.22, 0.37, 0.27], [-0.62, 0.32, 0.1], [-0.3, 0.32, 0.045]] as const).map(([x, y, z]) => [x, side * y, z] as const),
  thick: [0.24, 0.14, 0.05, 0.045], flat: [1.4, 1.2, 1, 0.85], bulge: [0.04, 0.02, 0],
  parts: ['Upper', 'Lower', 'Foot'].map((part) => name + part),
});
export const SURVIVOR_ARMS = [front('leftFront', 1), front('rightFront', -1)] as const;
export const SURVIVOR_LEGS = [hind('leftHind', 1), hind('rightHind', -1)] as const;

const [HX, HZ] = [0.98, 0.64];
/** A place on its head: ahead of its neck, to its left, and up. */
export const onSmallHead = (ahead: number, left: number, up: number): Point => [HX + ahead, left, HZ + up];
export const SURVIVOR_EYE = { at: [0.33, 0.146, 0.07] as const, size: 0.068 };
export const SMALL_NOSE: Point = onSmallHead(0.705, 0, -0.055);
const HINGE = onSmallHead(0.16, 0, -0.08);

/** Half as high and as wide as its head is, so far ahead of its neck, and where the middle of that is. */
const profile = (f: number): [high: number, wide: number, middle: number] => {
  const long = smooth(f, 0.12, 0.66);
  return [0.2 - 0.118 * long, 0.205 - 0.118 * long, 0.03 - 0.085 * long];
};
function skull(f: number, u: number, s: number): number {
  const at = Math.min(0.6, Math.max(0, f));
  const [high, wide, middle] = profile(at);
  // A bow of ever smaller eggs, whose end is a blunt snout.
  const past = f < 0 ? -f : Math.max(0, f - 0.6);
  let far = (Math.hypot((u - middle) / high, s / wide, past / (f < 0 ? 0.2 : 0.085)) - 1) * Math.min(high, wide) * 0.85;
  // Its cheeks are full of strong muscles.
  far = joined(far, egg(f - 0.24, u + 0.065, s - 0.13, 0.16, 0.095, 0.085), 0.05);
  far = without(far, egg(f - SURVIVOR_EYE.at[0], u - SURVIVOR_EYE.at[2], s - SURVIVOR_EYE.at[1] - 0.03, 0.08, 0.066, 0.06), 0.016);
  far = joined(far, egg(f - SURVIVOR_EYE.at[0] + 0.01, u - SURVIVOR_EYE.at[2] - 0.078, s - SURVIVOR_EYE.at[1] + 0.03, 0.085, 0.02, 0.03), 0.02);
  // The pads that its whiskers grow from, and its nose.
  far = joined(far, egg(f - 0.6, u + 0.075, s - 0.04, 0.085, 0.045, 0.042), 0.02);
  far = joined(far, egg(f - 0.685, u + 0.045, s, 0.035, 0.032, 0.036), 0.012);
  far = without(far, egg(f - 0.71, u + 0.05, s - 0.026, 0.018, 0.012, 0.011), 0.006);
  return without(far, egg(f - 0.46, u + 0.142, s, 0.26, 0.013, 0.1), 0.012);
}
const chin = (f: number, u: number, s: number): number => joined(egg(f - 0.33, u + 0.15, s, 0.27, 0.045, 0.075), egg(f - 0.2, u + 0.11, s, 0.14, 0.06, 0.12), 0.04);

/** A thin cup on the side of its head. */
function ear(f: number, u: number, s: number): number {
  const [x, y, z] = [(f - 0.07) / 0.84, (s - 0.17) / 0.84, (u - 0.265) / 0.84];
  // It is turned a little ahead and out, and leans back.
  const [ax, ay] = [0.8 * x + 0.6 * y, -0.6 * x + 0.8 * y];
  const lean = ax + 0.28 * z;
  const outer = egg(lean, ay, z, 0.075, 0.125, 0.165);
  const inner = egg(lean - 0.036, ay, z - 0.004, 0.078, 0.116, 0.156);
  return 0.84 * Math.max(without(outer, inner, 0.008), -0.17 - z);
}

/** Toes with claws, on a paw that is flat on the ground. */
const TOES = [-0.62, -0.2, 0.2, 0.6];
function paw([x, y, z]: Point, side: number, size: number, long: number) {
  return (px: number, py: number, pz: number): number => {
    const [a, b, c] = [(px - x) / size, (side * (py - y)) / size, (pz - z) / size];
    let far = egg(a - 0.1, b, c, 0.085 + 0.5 * (long - 1) * 0.1, 0.06, 0.034);
    TOES.forEach((turn, i) => {
      const [dx, dy] = [Math.cos(0.75 * turn), Math.sin(0.75 * turn)];
      const reach = (i === 1 || i === 2 ? 0.2 : 0.17) * (0.7 + 0.3 * long);
      const from = [0.12, 0.05 * turn * 1.6, 0.004] as const;
      const middle = [from[0] + 0.55 * reach * dx, from[1] + 0.55 * reach * dy, 0.02] as const;
      const tip = [from[0] + 0.92 * reach * dx, from[1] + 0.92 * reach * dy, -0.022] as const;
      far = joined(far, Math.min(limb(a, b, c, from, middle, 0.027, 0.023), limb(a, b, c, middle, tip, 0.023, 0.021)), 0.014);
      far = joined(far, limb(a, b, c, tip, [tip[0] + 0.055 * dx, tip[1] + 0.055 * dy, tip[2] - 0.012], 0.0105, 0.002), 0.003);
    });
    return far * size;
  };
}

const [BACK, SIDE, BELLY, PINK, NOSE]: readonly [Tint, Tint, Tint, Tint, Tint] = [[0.155, 0.098, 0.056], [0.27, 0.175, 0.1], [0.48, 0.4, 0.31], [0.3, 0.19, 0.155], [0.12, 0.066, 0.06]];

/** How bald it is there: its ears, its nose, its paws and its tail. */
function bald({ x, y, z, limb: nearest, bent, ofLimb, along }: Corner): number {
  const [f, u, s] = [x - HX, z - HZ, Math.abs(y)];
  if (f > -0.15) {
    const nose = smooth(Math.hypot(f - 0.7, u + 0.045, s), 0.075, 0.045);
    const lips = smooth(f, 0.45, 0.62) * smooth(u, -0.11, -0.145) * 0.7;
    return Math.max(nose, lips, smooth(ear(f, u, s), 0.02, 0.0) * smooth(u, 0.17, 0.23));
  }
  const tail = smooth(along, 3.9, 3.1);
  return Math.max(tail, nearest && ofLimb > 0.3 ? smooth(bent, 1.75, 2.05) : 0);
}

export const survivor: Body = {
  spine: SPINE,
  chain: [
    { name: 'pelvis', begins: 0, joint: 6, parent: null },
    { name: 'tail1', begins: 0, joint: 4, parent: 'pelvis' }, { name: 'tail2', begins: 0, joint: 3, parent: 'tail1' }, { name: 'tail3', begins: 0, joint: 1, parent: 'tail2' },
    { name: 'chest', begins: 7.4, joint: 7, parent: 'pelvis' }, { name: 'neck', begins: 9.4, joint: 9, parent: 'chest' }, { name: 'head', begins: 10.9, joint: 11, parent: 'neck' },
  ],
  limbs: [...SURVIVOR_ARMS, ...SURVIVOR_LEGS],
  more: [{ name: 'jaw', parent: 'head', at: HINGE }, { name: 'leftEar', parent: 'head', at: onSmallHead(0.09, 0.17, 0.15) }, { name: 'rightEar', parent: 'head', at: onSmallHead(0.09, -0.17, 0.15) }],
  add: (far, x, y, z) => (x > HX - 0.3 ? joined(far, skull(x - HX, z - HZ, Math.abs(y)), 0.07) : far),
  pieces: [
    { from: [-2.8, -0.56, -0.02], to: [0.86, 0.56, 0.98], cell: 0.026 },
    { from: [0.8, -0.42, 0.24], to: [1.74, 0.42, 1.12], cell: 0.0125 },
    { bone: 'jaw', form: (x, y, z) => chin(x - HX, z - HZ, Math.abs(y)), from: [0.95, -0.2, 0.36], to: [1.66, 0.2, 0.66], cell: 0.0125 },
    ...([1, -1] as const).map((side) => ({
      bone: side > 0 ? 'leftEar' : 'rightEar', form: (x: number, y: number, z: number) => ear(x - HX, z - HZ, side * y),
      from: (side > 0 ? [0.86, 0, 0.72] : [0.86, -0.4, 0.72]) as Point, to: (side > 0 ? [1.3, 0.4, 1.16] : [1.3, 0, 1.16]) as Point, cell: 0.009,
    })),
    ...[...SURVIVOR_ARMS, ...SURVIVOR_LEGS].map(({ joints, parts }, i) => {
      const side = i % 2 ? -1 : 1;
      const [at, size, long] = i < 2 ? [joints[2]!, 0.72, 1] : [joints[3]!, 0.86, 1.25];
      const from: Point = i < 2 ? [at[0] - 0.02, at[1], 0.05] : [at[0] - 0.06, at[1], 0.045];
      return { bone: parts[2]!, form: paw(from, side, size, long), from: [from[0] - 0.12, from[1] - 0.24, -0.02] as Point, to: [from[0] + 0.5, from[1] + 0.24, 0.13] as Point, cell: 0.0085 };
    }),
  ],
  shade: 0.045,
  colour(at, { bone }) {
    const [f, u] = [at.x - HX, at.z - HZ];
    if (bone?.endsWith('Ear')) return [0.21, 0.135, 0.105];
    if (bone && bone !== 'jaw') return PINK;
    let tint = blend(BELLY, blend(SIDE, BACK, smooth(at.nz, 0.25, 0.9)), smooth(at.nz + (f > 0 ? 0.35 : 0), -0.55, 0.15));
    if (bone === 'jaw') tint = BELLY;
    // Pale behind the whiskers, dark around the eyes.
    if (f > 0.2) tint = blend(tint, BELLY, 0.55 * smooth(f, 0.42, 0.58) * smooth(u, 0.05, -0.05));
    const eye = Math.hypot(f - SURVIVOR_EYE.at[0], Math.abs(at.y) - SURVIVOR_EYE.at[1] - 0.02, u - SURVIVOR_EYE.at[2]);
    tint = blend(tint, [0.03, 0.02, 0.016], smooth(eye, 0.13, 0.085));
    if (f > 0.6) tint = blend(tint, NOSE, smooth(Math.hypot(f - 0.7, u + 0.045, at.y), 0.06, 0.045));
    return bone === 'jaw' ? tint : blend(tint, PINK, f > -0.15 ? 0 : bald(at));
  },
  /** How long its fur is there, two numbers that nothing asks for, and how bald it is. */
  skin(at, { bone }) {
    const f = at.x - HX;
    if (bone && bone !== 'jaw') return [0, 0, 0, 1];
    const eye = Math.hypot(f - SURVIVOR_EYE.at[0], Math.abs(at.y) - SURVIVOR_EYE.at[1] - 0.02, at.z - HZ - SURVIVOR_EYE.at[2]);
    const long = f > -0.1 ? (0.75 - 0.5 * smooth(f, 0.05, 0.6)) * smooth(eye, 0.075, 0.15) : at.ofLimb > 0.5 ? 1 - 0.65 * smooth(at.bent, 0.5, 1.8) : 1;
    return [long, 0, 0, bone === 'jaw' ? 0 : bald(at)];
  },
};

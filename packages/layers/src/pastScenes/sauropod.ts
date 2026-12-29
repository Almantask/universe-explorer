import { egg, joined, sculpt, without, type Form } from '../sculpt';
import { rough, smooth } from './chance';

/*
 * A long-necked dinosaur after the skeletons of Brachiosaurus, with front legs longer than its hind legs. In metres:
 * x ahead, y to its left, z up. It is only numbers here, so that it can be sculpted beside the page.
 */

type Point = readonly [x: number, y: number, z: number];
/** A place along its back, from the tip of the tail to the head: ahead, up, and half of how high and how wide it is there. */
type Knot = readonly [x: number, z: number, high: number, wide: number];

const GROWN: readonly Knot[] = [
  [-11.2, 2.15, 0.045, 0.045], [-9.8, 2.3, 0.08, 0.07], [-8.2, 2.7, 0.13, 0.12], [-6.6, 3.2, 0.22, 0.19], [-5.1, 3.75, 0.36, 0.3], [-3.8, 4.25, 0.56, 0.46], [-2.7, 4.6, 0.82, 0.66],
  [-1.5, 4.72, 1.12, 0.95], [-0.2, 4.72, 1.38, 1.2], [1.1, 4.95, 1.46, 1.22], [2.2, 5.35, 1.36, 1.02], [3.05, 5.95, 1.08, 0.76],
  [3.75, 6.75, 0.8, 0.56], [4.4, 7.75, 0.6, 0.44], [4.98, 8.8, 0.48, 0.37], [5.5, 9.85, 0.41, 0.325], [5.98, 10.8, 0.355, 0.285], [6.45, 11.55, 0.32, 0.25], [6.95, 11.98, 0.29, 0.225],
];
const NECK_FROM = 11;
const LAST = GROWN.length - 1;

/** Which parts of its back move by themselves, by where along the knots each begins. */
const BONES_ALONG = [['tail5', -9], ['tail4', 2], ['tail3', 3], ['tail2', 4], ['tail1', 5], ['pelvis', 6.2], ['chest', 9], ['neck0', 11], ['neck1', 12], ['neck2', 13], ['neck3', 14], ['neck4', 15], ['neck5', 16], ['neck6', 17], ['head', 18.05]] as const;

export interface Leg {
  name: string;
  /** Hip or shoulder, knee or elbow, ankle or wrist, and sole, and how thick it is there. */
  joints: readonly [Point, Point, Point, Point];
  thick: readonly [number, number, number, number];
  /** When it is lifted, as a share of a step. */
  when: number;
}
const leg = (name: string, side: number, when: number, x: readonly number[], y: readonly number[], z: readonly number[], thick: Leg['thick']): Leg => ({ name, when, thick, joints: x.map((at, i) => [at, side * y[i]!, z[i]!] as const) as unknown as Leg['joints'] });
/** They lift their feet one after another, first the hind and then the front foot of a side. */
export const LEGS: readonly Leg[] = ([['left', 1, 0], ['right', -1, 0.5]] as const).flatMap(([name, side, when]) => [
  leg(`${name}Hind`, side, when, [-1.55, -1.12, -1.62, -1.42], [0.62, 0.84, 0.84, 0.86], [4.45, 2.42, 0.82, 0.16], [0.92, 0.5, 0.31, 0.4]),
  leg(`${name}Front`, side, when + 0.27, [2.35, 1.98, 2.28, 2.34], [0.72, 0.94, 0.92, 0.94], [4.95, 2.95, 1.22, 0.14], [0.7, 0.44, 0.275, 0.325]),
]);

/** How it is built, for its age: young ones have shorter necks and larger heads. */
export interface Build {
  knots: readonly Knot[];
  /** How large the head is beside that of a grown one. */
  head: number;
  young: boolean;
}

export function buildOf(young: boolean): Build {
  if (!young) return { knots: GROWN, head: 1, young };
  const [fromX, fromZ] = GROWN[NECK_FROM]!;
  const knots = GROWN.map(([x, z, high, wide], i): Knot => {
    if (i <= NECK_FROM) return i < 7 ? [-2.7 + (x + 2.7) * 0.8, z, high, wide] : [x, z, high * 0.94, wide * 0.98];
    const thick = 1 + 0.55 * smooth(i, NECK_FROM, LAST);
    return [fromX + (x - fromX) * 0.72, fromZ + (z - fromZ) * 0.6, high * thick, wide * thick];
  });
  return { knots, head: 1.75, young };
}

/** All joints, and to which each of them belongs. */
export function bonesOf({ knots, head }: Build): { name: string; parent: string | null; at: Point }[] {
  const at = (i: number): Point => [knots[i]![0], 0, knots[i]![1]];
  const hinge = headPlace(knots, head, 0.1, 0, -0.1);
  return [
    { name: 'pelvis', parent: null, at: at(7) },
    { name: 'chest', parent: 'pelvis', at: at(9) },
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ name: `neck${i}`, parent: i === 0 ? 'chest' : `neck${i - 1}`, at: at(11 + i) })),
    { name: 'head', parent: 'neck6', at: at(LAST) },
    { name: 'jaw', parent: 'head', at: hinge },
    ...[1, 2, 3, 4, 5].map((i) => ({ name: `tail${i}`, parent: i === 1 ? 'pelvis' : `tail${i - 1}`, at: at(7 - i) })),
    ...LEGS.flatMap(({ name, joints }) => ['Upper', 'Lower', 'Foot'].map((part, i) => ({ name: `${name}${part}`, parent: i > 0 ? `${name}${['Upper', 'Lower'][i - 1]}` : name.endsWith('Front') ? 'chest' : 'pelvis', at: joints[i]! }))),
  ];
}

/** The head looks ahead and a little down. */
export const NOD = -0.32;
const [CN, SN] = [Math.cos(NOD), Math.sin(NOD)];
/** Where a place on the head is: ahead of its joint, to its left, and up, for the head of a grown one. */
export function headPlace(knots: readonly Knot[], size: number, ahead: number, left: number, up: number): Point {
  const [x, z] = knots[LAST]!;
  return [x + size * (ahead * CN - up * SN), size * left, z + size * (ahead * SN + up * CN)];
}
/** Middle of the left eye, and how large it is. */
export const EYE = { at: [0.27, 0.168, 0.1] as const, size: 0.062 };

/** Goes smoothly through all knots, in short straight pieces. */
function pieces(knots: readonly Knot[], each: number): { knot: Knot; along: number }[] {
  const all: { knot: Knot; along: number }[] = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b, c, d] = [knots[Math.max(0, i - 1)]!, knots[i]!, knots[i + 1]!, knots[Math.min(knots.length - 1, i + 2)]!];
    for (let k = 0; k < each; k++) {
      const t = k / each;
      const at = [0, 1, 2, 3].map((n) => 0.5 * (2 * b[n]! + (c[n]! - a[n]!) * t + (2 * a[n]! - 5 * b[n]! + 4 * c[n]! - d[n]!) * t * t + (3 * b[n]! - a[n]! - 3 * c[n]! + d[n]!) * t * t * t));
      all.push({ knot: at as unknown as Knot, along: i + t });
    }
  }
  all.push({ knot: knots.at(-1)!, along: knots.length - 1 });
  return all;
}

/** How far a place is from the skin of its back, neck and tail, and where along the knots. */
function backOf(knots: readonly Knot[]): (x: number, y: number, z: number) => { far: number; along: number } {
  const all = pieces(knots, 4);
  const found = { far: 0, along: 0 };
  return (x, y, z) => {
    found.far = Infinity;
    for (let i = 1; i < all.length; i++) {
      const [{ knot: a, along }, { knot: b, along: until }] = [all[i - 1]!, all[i]!];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const long = dx * dx + dz * dz;
      const [ux, uz] = [x - a[0], z - a[1]];
      const t = Math.min(1, Math.max(0, (ux * dx + uz * dz) / long));
      const [high, wide] = [a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
      const [vx, vz] = [ux - dx * t, uz - dz * t];
      const off = Math.sqrt(vx * vx + vz * vz);
      if (Math.max(off - high, Math.abs(y) - wide) > found.far) continue;
      // Rather an egg standing on its thicker end than an even one: the belly is wider than the back.
      const over = (vx * -dz + vz * dx) / (Math.sqrt(long) * high);
      const broad = wide * (1 - 0.16 * Math.max(-1, Math.min(1, over)));
      const near = Math.hypot(off / high, y / broad);
      const slope = Math.hypot(off / (high * high), y / (broad * broad));
      const far = slope < 1e-9 ? -Math.min(high, broad) : (near * (near - 1)) / slope;
      if (far < found.far) [found.far, found.along] = [far, along + (until - along) * t];
    }
    return found;
  };
}

/** The same for a leg, 0 being the hip and 3 the sole. */
function legAt({ joints, thick }: Leg, x: number, y: number, z: number): { far: number; along: number } {
  let [far, along] = [Infinity, 0];
  for (let i = 1; i < 4; i++) {
    const [a, b, r, s] = [joints[i - 1]!, joints[i]!, thick[i - 1]!, thick[i]!];
    const [ux, uy, uz, vx, vy, vz] = [x - a[0], y - a[1], z - a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.min(1, Math.max(0, (ux * vx + uy * vy + uz * vz) / (vx * vx + vy * vy + vz * vz)));
    // Thighs are flat from side to side, and bulge in the middle.
    const flat = i === 1 ? 1 + 0.45 * (1 - t) : 1;
    const thickness = r + (s - r) * t + (i === 2 ? 0.045 : 0.02) * Math.sin(Math.PI * t);
    const piece = Math.hypot(ux - vx * t, (uy - vy * t) * flat, uz - vz * t) - thickness;
    if (piece < far + 0.12) {
      const both = joined(far, piece, 0.12);
      if (piece < far) along = i - 1 + t;
      far = both;
    }
  }
  return { far, along };
}

function headForm(knots: readonly Knot[], size: number): (x: number, y: number, z: number) => { far: number; jaw: number } {
  const [ox, oz] = knots[LAST]!;
  return (x, y, z) => {
    const [dx, dz] = [(x - ox) / size, (z - oz) / size];
    const [f, u, s] = [dx * CN + dz * SN, -dx * SN + dz * CN, Math.abs(y) / size];
    const taper = (from: number, to: number, high: readonly [number, number], wide: readonly [number, number], up: readonly [number, number]) => {
      const t = Math.min(1, Math.max(0, (f - from) / (to - from)));
      const [h, w] = [high[0] + (high[1] - high[0]) * t, wide[0] + (wide[1] - wide[0]) * t];
      const beyond = f - from - (to - from) * t;
      return egg(beyond, u - up[0] - (up[1] - up[0]) * t, s, Math.min(h, w), h, w);
    };
    // Skull, the arch of bone above the nose, and the broad snout.
    let far = egg(f - 0.16, u - 0.055, s, 0.27, 0.19, 0.19);
    far = joined(far, taper(0.24, 0.76, [0.165, 0.118], [0.165, 0.155], [0.0, -0.075]), 0.1);
    far = joined(far, egg(f - 0.42, u - 0.155, s, 0.2, 0.115, 0.075), 0.1);
    // Cheeks, and the ridge above the eye.
    far = joined(far, egg(f - 0.2, u + 0.06, s - 0.11, 0.17, 0.11, 0.075), 0.07);
    far = joined(far, egg(f - 0.26, u - 0.176, s - 0.14, 0.13, 0.024, 0.045), 0.07);
    far = without(far, egg(f - EYE.at[0], u - EYE.at[2], s - EYE.at[1] - 0.03, 0.074, 0.05, 0.07), 0.03);
    far = without(far, egg(f - 0.735, u - 0.012, s - 0.085, 0.036, 0.021, 0.03), 0.022);
    far = without(far, egg(f - 0.02, u - 0.02, s - 0.2, 0.02, 0.03, 0.03), 0.03);
    // The lower jaw, with a line between the lips.
    const chin = joined(taper(0.06, 0.74, [0.085, 0.062], [0.13, 0.142], [-0.165, -0.232]), egg(f - 0.02, u + 0.16, s, 0.16, 0.11, 0.13), 0.08);
    const lips = -0.142 - 0.07 * smooth(f, 0.2, 0.78);
    const jaw = f > 0.12 ? smooth(lips - u, -0.004, 0.012) : 0;
    far = joined(far, chin, 0.035);
    far = without(far, egg(Math.max(0, 0.3 - f), u - lips, Math.max(0, s - 0.3), 0.05, 0.0085, 0.4), 0.012);
    return { far: far * size, jaw };
  };
}

export interface Sculpted {
  places: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  colours: Float32Array<ArrayBuffer>;
  faces: Uint32Array<ArrayBuffer>;
  /** Which four bones move each corner, by their number, and by how much. */
  bones: Uint8Array<ArrayBuffer>;
  weights: Float32Array<ArrayBuffer>;
  /** How far along the body it is, in metres, how much the skin is folded there across the body and across the legs, and how fine its scales are. */
  skin: Float32Array<ArrayBuffer>;
}

/** Sculpts one. `cell` is how fine, in metres, and the head is made finer than the rest if `fine` says so. */
export function sculptSauropod(young: boolean, cell: number, fine: number | null): Sculpted[] {
  const build = buildOf(young);
  const { knots, head } = build;
  const [back, skull] = [backOf(knots), headForm(knots, head)];
  const [headX, headZ] = knots[LAST]!;
  const legs = LEGS.map((leg) => ({ leg, toes: [-0.62, 0, 0.62].map((turn) => ({ x: leg.joints[3][0] + Math.cos(turn) * leg.thick[3] * 0.98, y: leg.joints[3][1] + Math.sin(turn) * leg.thick[3] * 0.98 })) }));
  const reach = 1.25 * head;

  const form: Form = (x, y, z) => {
    let far = back(x, y, z).far;
    if (z < 5.8 && x < 4 && x > -3.4) {
      // Muscles that hold up the shoulders and the hips.
      const s = Math.abs(y);
      far = joined(far, egg(x - 2.35, s - 0.72, z - 4.75, 0.72, 0.42, 0.95), 0.5);
      far = joined(far, egg(x + 1.5, s - 0.55, z - 4.5, 1.0, 0.5, 0.95), 0.5);
      for (const { leg, toes } of legs) {
        const { far: limb } = legAt(leg, x, y, z);
        far = joined(far, limb, z > 2.6 ? 0.5 : 0.2);
        if (z < 0.6) for (const toe of toes) far = joined(far, egg(x - toe.x, y - toe.y, z - 0.085, 0.13, 0.085, 0.1), 0.06);
      }
      far = Math.max(far, 0.02 - z);
    }
    if (Math.hypot(x - headX, z - headZ) < reach) far = joined(far, skull(x, y, z).far, 0.14 * head);
    return far;
  };

  const boxes: { from: Point; to: Point; cell: number }[] = [];
  const [low, wide] = [knots[0]!, 1.75];
  const highest = headZ + 0.75 * head;
  if (fine === null) boxes.push({ from: [low[0] - 0.3, -wide, -0.15], to: [headX + 1.2 * head, wide, highest], cell });
  else {
    // The body up to the head, and the head by itself, which overlap by a little.
    boxes.push({ from: [low[0] - 0.3, -wide, -0.15], to: [headX + 0.1 * head, wide, highest], cell });
    boxes.push({ from: [headX - 0.12 * head, -0.42 * head, headZ - 0.85 * head], to: [headX + 1.2 * head, 0.42 * head, highest], cell: fine });
  }

  const order = bonesOf(build).map(({ name }) => name);
  return boxes.map(({ from, to, cell }) => {
    const shaped = sculpt(form, () => [0, 0, 0], from, to, cell);
    const count = shaped.places.length / 3;
    const [bones, weights, skin] = [new Uint8Array(4 * count), new Float32Array(4 * count), new Float32Array(4 * count)];
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [shaped.places[3 * i]!, shaped.places[3 * i + 1]!, shaped.places[3 * i + 2]!];
      const [nx, ny, nz] = [shaped.normals[3 * i]!, shaped.normals[3 * i + 1]!, shaped.normals[3 * i + 2]!];
      const { far: fromBack, along } = back(x, y, z);
      const held = new Map<string, number>();
      const add = (name: string, much: number) => much > 0.002 && held.set(name, (held.get(name) ?? 0) + much);
      // Of its legs, the nearest counts, the more the farther it is from the belly.
      let best: { leg: Leg; far: number; along: number } | null = null;
      for (const { leg } of legs) {
        const found = legAt(leg, x, y, z);
        if (!best || found.far < best.far) best = { leg, ...found };
      }
      const ofLeg = x < 4 && x > -3.4 ? smooth(fromBack - best!.far, -0.5, 0.75) * smooth(z, 4.9, 3.5) : 0;
      const bent = best!.along;
      if (ofLeg > 0) {
        const [lower, foot] = [smooth(bent, 0.74, 1.26), smooth(bent, 1.82, 2.2)];
        add(`${best!.leg.name}Upper`, ofLeg * (1 - lower));
        add(`${best!.leg.name}Lower`, ofLeg * lower * (1 - foot));
        add(`${best!.leg.name}Foot`, ofLeg * lower * foot);
      }
      const { jaw } = skull(x, y, z);
      const inHead = Math.hypot(x - headX, z - headZ) < reach && along > 17.5 ? jaw * smooth(x - headX, 0.05 * head, 0.2 * head) : 0;
      let left = (1 - ofLeg) * (1 - inHead);
      add('jaw', (1 - ofLeg) * inHead);
      for (let b = BONES_ALONG.length - 1; b >= 0 && left > 0; b--) {
        const [name, begins] = BONES_ALONG[b]!;
        const here = b === 0 ? left : left * smooth(along, begins - 0.55, begins + 0.45);
        add(name, here);
        left -= here;
      }
      const most = [...held].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const all = most.reduce((sum, [, much]) => sum + much, 0);
      most.forEach(([name, much], k) => {
        bones[4 * i + k] = order.indexOf(name);
        weights[4 * i + k] = much / all;
      });

      // Light hardly gets below the belly and in between the legs.
      let open = 0;
      for (const away of [0.18, 0.5, 1.1]) open += Math.min(1, Math.max(0, form(x + nx * away, y + ny * away, z + nz * away) / away)) / 3;
      const dim = 0.34 + 0.66 * open;
      const inNeck = smooth(along, NECK_FROM - 1.5, NECK_FROM + 1);
      const atHead = smooth(along, 17.4, 18);
      const spots = rough(x * 1.15 + 40, z * 1.3 + 1.7 * Math.abs(y), 4);
      const bands = rough(along * 2.4 + 9, 0.7 * z + y, 3);
      const topOf = smooth(nz + 0.35 * (spots - 0.5), -0.55, 0.65);
      // Dark above and pale below, so that they stand out less, with blotches and a flush of red along the neck.
      let colour = blend([0.36, 0.29, 0.205], [0.142, 0.114, 0.083], topOf);
      colour = blend(colour, [0.075, 0.062, 0.052], 0.75 * smooth(spots, 0.53, 0.68) * topOf);
      colour = blend(colour, [0.27, 0.125, 0.07], inNeck * (1 - atHead) * 0.6 * smooth(bands, 0.5, 0.62) * smooth(nz, 0.8, -0.2));
      colour = blend(colour, [0.24, 0.12, 0.075], atHead * 0.55 * smooth(z - headZ, 0.02 * head, 0.3 * head));
      colour = blend(colour, [0.31, 0.24, 0.165], 0.72 * smooth(z + 0.8 * (spots - 0.5), 1.9, 0.3) * (young ? 0.6 : 1));
      colour = blend(colour, [0.1, 0.075, 0.05], 0.8 * smooth(z + 0.3 * (spots - 0.5), 0.42, 0.12));
      shaped.colours.set(colour.map((part) => part * dim), 3 * i);
      const nearJoint = ofLeg * Math.max(smooth(Math.abs(bent - 1), 0.4, 0), smooth(Math.abs(bent - 2), 0.3, 0));
      const inGroin = 4 * ofLeg * (1 - ofLeg);
      const across = (1 - ofLeg) * (0.2 + 0.75 * inNeck * (1 - atHead) + 0.35 * smooth(along, 7, 4));
      skin.set([along < NECK_FROM ? 1.2 * along : 1.2 * NECK_FROM + 1.05 * (along - NECK_FROM), Math.min(1, across + 0.5 * inGroin), Math.min(1, ofLeg * 0.25 + 0.8 * nearJoint), atHead], 4 * i);
    }
    return { ...shaped, bones, weights, skin };
  });
}

const blend = (a: readonly number[], b: readonly number[], share: number): number[] => a.map((part, i) => part + (b[i]! - part) * share);


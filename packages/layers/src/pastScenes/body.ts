import { joined, sculpt, type Form } from '../sculpt';

/*
 * Animals, described by their back, their limbs and whatever is on top of that, and sculpted with bones that move them.
 * In metres: x ahead, y to its left, z up. It is only numbers here, so that it can be done beside the page.
 */

export type Point = readonly [x: number, y: number, z: number];
export type Tint = readonly [red: number, green: number, blue: number];
/** A place along its back, from the tip of the tail to the head: ahead, up, and half of how high and how wide it is there. */
export type Knot = readonly [x: number, z: number, high: number, wide: number];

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
export function backOf(knots: readonly Knot[]): (x: number, y: number, z: number) => { far: number; along: number } {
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

/** A leg, an arm or a wing, from where it joins the body to its tip. */
export interface Limb {
  name: string;
  /** The bone that it hangs on. */
  parent: string;
  joints: readonly Point[];
  /** How thick it is at each joint, and how much flatter from side to side, and how much it bulges between them. */
  thick: readonly number[];
  flat?: readonly number[];
  bulge?: readonly number[];
  /** What its bones are called, one for each piece between two joints. */
  parts: readonly string[];
  /** How softly it goes over into the body. */
  soft: number;
}

/** How far a place is from a limb, and where along it, 0 being its first joint. */
export function limbAt({ joints, thick, flat, bulge }: Limb, x: number, y: number, z: number): { far: number; along: number } {
  let [far, along] = [Infinity, 0];
  for (let i = 1; i < joints.length; i++) {
    const [a, b, r, s] = [joints[i - 1]!, joints[i]!, thick[i - 1]!, thick[i]!];
    const [ux, uy, uz, vx, vy, vz] = [x - a[0], y - a[1], z - a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.min(1, Math.max(0, (ux * vx + uy * vy + uz * vz) / (vx * vx + vy * vy + vz * vz)));
    const thin = 1 + ((flat?.[i - 1] ?? 1) - 1) * (1 - t) + ((flat?.[i] ?? 1) - 1) * t;
    const piece = Math.hypot(ux - vx * t, (uy - vy * t) * thin, uz - vz * t) - (r + (s - r) * t + (bulge?.[i - 1] ?? 0) * Math.sin(Math.PI * Math.sqrt(t)));
    const soft = 0.45 * Math.min(r, s) + 0.01;
    if (piece < far + soft) {
      if (piece < far) along = i - 1 + t;
      far = joined(far, piece, soft);
    }
  }
  return { far, along };
}

export interface BoneAt {
  name: string;
  parent: string | null;
  at: Point;
}

/** Whatever may matter for how a corner of its skin looks. */
export interface Corner {
  x: number;
  y: number;
  z: number;
  /** Which way it faces. */
  nx: number;
  ny: number;
  nz: number;
  /** Where along the back it is, counted in knots. */
  along: number;
  /** The nearest limb, where along that it is, and from 0 to 1, how much it belongs to that. */
  limb: Limb | null;
  bent: number;
  ofLimb: number;
  /** From 0 to 1, how much light gets there. */
  open: number;
}

/** A piece that is sculpted by itself, as finely as it needs. */
export interface Piece {
  /** Without a form of its own, it is the body. */
  form?: Form;
  /** Whether the back and the limbs move it, or one bone alone. */
  bone?: string;
  /** Or something of its own, such as cloth, that hangs on several of them. */
  held?: (x: number, y: number, z: number) => readonly (readonly [bone: string, much: number])[] | null;
  from: Point;
  to: Point;
  cell: number;
}

export interface Body {
  spine: readonly Knot[];
  /** Which bones move the back: from which knot on, and at which knot each turns. */
  chain: readonly { name: string; begins: number; joint: number; parent: string | null }[];
  limbs: readonly Limb[];
  /** Bones besides those, such as a jaw. */
  more: readonly BoneAt[];
  /** Muscles, a head and whatever else is on top of back and limbs. */
  add?: (far: number, x: number, y: number, z: number) => number;
  pieces: readonly Piece[];
  /** How far apart places are that light has to get to between legs and belly. */
  shade: number;
  colour: (at: Corner, piece: Piece) => Tint;
  skin: (at: Corner, piece: Piece) => readonly [number, number, number, number];
}

export function bonesOf({ spine, chain, limbs, more }: Body): BoneAt[] {
  const all: BoneAt[] = [
    ...chain.map(({ name, joint, parent }) => ({ name, parent, at: [spine[joint]![0], 0, spine[joint]![1]] as const })),
    ...more,
    ...limbs.flatMap(({ parent, joints, parts }) => parts.map((name, i) => ({ name, parent: i === 0 ? parent : parts[i - 1]!, at: joints[i]! }))),
  ];
  // A bone comes after that which it hangs on.
  const sorted: BoneAt[] = [];
  while (sorted.length < all.length) {
    const next = all.filter((bone) => !sorted.includes(bone) && (bone.parent === null || sorted.some(({ name }) => name === bone.parent)));
    if (next.length === 0) throw new Error(`Bones hang on nothing: ${all.filter((bone) => !sorted.includes(bone)).map(({ name }) => name).join(', ')}`);
    sorted.push(...next);
  }
  return sorted;
}

const step = (value: number, from: number, to: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

/** Sculpts all pieces of one. `coarse` makes each of them that many times as coarse. */
export function sculptBody(body: Body, coarse = 1): Sculpted[] {
  const back = backOf(body.spine);
  const { limbs, chain, add } = body;
  // Limbs that are far away need not be asked.
  const reaches = limbs.map(({ joints, thick }) => {
    const most = Math.max(...thick) * 1.6 + 0.5;
    return [0, 1, 2].map((axis) => [Math.min(...joints.map((joint) => joint[axis]!)) - most, Math.max(...joints.map((joint) => joint[axis]!)) + most] as const);
  });
  const near = (i: number, x: number, y: number, z: number) => reaches[i]!.every(([low, high], axis) => [x, y, z][axis]! > low && [x, y, z][axis]! < high);
  const whole: Form = (x, y, z) => {
    let { far } = back(x, y, z);
    for (let i = 0; i < limbs.length; i++) if (near(i, x, y, z)) far = joined(far, limbAt(limbs[i]!, x, y, z).far, limbs[i]!.soft);
    return add ? add(far, x, y, z) : far;
  };
  const order = bonesOf(body).map(({ name }) => name);
  return body.pieces.map((piece) => {
    const form = piece.form ?? whole;
    const shaped = sculpt(form, () => [0, 0, 0], piece.from, piece.to, piece.cell * coarse);
    const count = shaped.places.length / 3;
    const [bones, weights, skin] = [new Uint8Array(4 * count), new Float32Array(4 * count), new Float32Array(4 * count)];
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [shaped.places[3 * i]!, shaped.places[3 * i + 1]!, shaped.places[3 * i + 2]!];
      const [nx, ny, nz] = [shaped.normals[3 * i]!, shaped.normals[3 * i + 1]!, shaped.normals[3 * i + 2]!];
      const { far: fromBack, along } = back(x, y, z);
      let best: { limb: Limb; far: number; along: number } | null = null;
      for (let k = 0; k < limbs.length; k++) {
        if (!near(k, x, y, z)) continue;
        const found = limbAt(limbs[k]!, x, y, z);
        if (!best || found.far < best.far) best = { limb: limbs[k]!, ...found };
      }
      // A limb has its own skin, the more the farther that is from the body.
      const wide = best ? 0.9 * best.limb.thick[0]! : 1;
      const ofLimb = best && !piece.bone ? step(fromBack - best.far, -0.55 * wide, 0.9 * wide) * step(best.along, -0.1, 0.42) : 0;
      const held = new Map<string, number>();
      const give = (name: string, much: number) => much > 0.002 && held.set(name, (held.get(name) ?? 0) + much);
      const hung = piece.held?.(x, y, z);
      if (hung) for (const [name, much] of hung) give(name, much);
      else if (piece.bone) give(piece.bone, 1);
      else {
        if (ofLimb > 0) {
          const { limb, along: bent } = best!;
          let left = ofLimb;
          for (let k = limb.parts.length - 1; k > 0; k--) {
            // Knees bend sharply, for how thick they are.
            const soft = Math.min(0.42, (0.9 * limb.thick[k]!) / Math.hypot(...limb.joints[k]!.map((v, axis) => v - limb.joints[k - 1]![axis]!)) + 0.06);
            const here = left * step(bent, k - soft, k + soft);
            give(limb.parts[k]!, here);
            left -= here;
          }
          give(limb.parts[0]!, left);
        }
        let left = 1 - ofLimb;
        for (let b = chain.length - 1; b >= 0 && left > 0; b--) {
          const here = b === 0 ? left : left * step(along, chain[b]!.begins - 0.55, chain[b]!.begins + 0.45);
          give(chain[b]!.name, here);
          left -= here;
        }
      }
      const most = [...held].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const all = most.reduce((sum, [, much]) => sum + much, 0);
      most.forEach(([name, much], k) => {
        bones[4 * i + k] = order.indexOf(name);
        weights[4 * i + k] = much / all;
      });
      let open = 0;
      for (const away of [1, 2.8, 6]) {
        const d = away * body.shade;
        open += Math.min(1, Math.max(0, form(x + nx * d, y + ny * d, z + nz * d) / d)) / 3;
      }
      const corner: Corner = { x, y, z, nx, ny, nz, along, limb: best?.limb ?? null, bent: best?.along ?? 0, ofLimb, open };
      shaped.colours.set(body.colour(corner, piece).map((part) => part * (0.34 + 0.66 * open)), 3 * i);
      skin.set(body.skin(corner, piece), 4 * i);
    }
    return { ...shaped, bones, weights, skin };
  });
}

export const blend = (a: Tint, b: Tint, share: number): Tint => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];

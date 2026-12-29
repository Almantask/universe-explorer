import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

export type Point = readonly [x: number, y: number, z: number];
export type Tint = readonly [red: number, green: number, blue: number];
/** Four numbers of its own for each corner, for whatever moves or paints it. */
export type Own = readonly [number, number, number, number];

export interface Sheet {
  /** Pieces along it and across it. */
  parts: readonly [along: number, across: number];
  /** Where it is, for shares of the way along and across it. */
  at(u: number, v: number): Point;
  colour?: Tint | ((u: number, v: number) => Tint);
  own?: Own | ((u: number, v: number) => Own);
  /** What it turns around when it moves. */
  root?: Point | ((u: number, v: number) => Point);
  /** Whether it closes on itself across, like a tube. */
  round?: boolean;
  /** Its outside is where one sees it go up along and to the right across. This turns its outside in. */
  inside?: boolean;
  /** How often its pattern goes along and across. */
  spots?: readonly [along: number, across: number];
}

/** Collects sheets and tubes that are given by how they run, into one shape. */
export class Model {
  private readonly places: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly spots: number[] = [];
  private readonly own: number[] = [];
  private readonly roots: number[] = [];
  private readonly faces: number[] = [];

  sheet({ parts: [along, across], at, colour = [1, 1, 1], own = [0, 0, 0, 0], root = [0, 0, 0], round = false, inside = false, spots = [1, 1] }: Sheet): this {
    const first = this.places.length / 3;
    const wide = across + 1;
    const all = new Float64Array(3 * (along + 1) * wide);
    for (let i = 0, n = 0; i <= along; i++) {
      for (let j = 0; j <= across; j++, n++) {
        const [u, v] = [i / along, j / across];
        all.set(at(u, round && j === across ? 0 : v), 3 * n);
        this.colours.push(...(typeof colour === 'function' ? colour(u, v) : colour));
        this.spots.push(u * spots[0], v * spots[1]);
        this.own.push(...(typeof own === 'function' ? own(u, v) : own));
        this.roots.push(...(typeof root === 'function' ? root(u, v) : root));
      }
    }
    for (const part of all) this.places.push(part);

    const facing = new Float64Array(all.length);
    const add = (a: number, b: number, c: number) => {
      const [ux, uy, uz, vx, vy, vz] = [0, 1, 2].map((k) => all[3 * b + k]! - all[3 * a + k]!).concat([0, 1, 2].map((k) => all[3 * c + k]! - all[3 * a + k]!)) as [number, number, number, number, number, number];
      const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const n of [a, b, c]) for (let k = 0; k < 3; k++) facing[3 * n + k]! += normal[k]!;
      this.faces.push(first + a, first + b, first + c);
    };
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        const [a, b, c, d] = [i * wide + j, i * wide + j + 1, (i + 1) * wide + j, (i + 1) * wide + j + 1];
        if (inside) {
          add(a, c, b);
          add(b, c, d);
        } else {
          add(a, b, c);
          add(b, d, c);
        }
      }
    }
    // Where it closes, and where all of a row is one place, there is one normal.
    const shared = (many: number[]) => {
      const sum = [0, 0, 0];
      for (const n of many) for (let k = 0; k < 3; k++) sum[k]! += facing[3 * n + k]!;
      for (const n of many) facing.set(sum, 3 * n);
    };
    for (let i = 0; i <= along; i++) {
      if (round) shared([i * wide, i * wide + across]);
      const row = Array.from({ length: wide }, (_, j) => i * wide + j);
      const middle = row[across >> 1]!;
      if ((i === 0 || i === along) && Math.hypot(all[3 * row[0]!]! - all[3 * middle]!, all[3 * row[0]! + 1]! - all[3 * middle + 1]!, all[3 * row[0]! + 2]! - all[3 * middle + 2]!) < 1e-9) shared(row);
    }
    for (let n = 0; n < facing.length; n += 3) {
      const long = Math.hypot(facing[n]!, facing[n + 1]!, facing[n + 2]!) || 1;
      this.normals.push(facing[n]! / long, facing[n + 1]! / long, facing[n + 2]! / long);
    }
    return this;
  }

  /** A tube through some places, as thick as they say, that ends in a point or a dome if it gets thin there. */
  tube(line: readonly { at: Point; thick: number; flat?: number }[], { parts, sides, ...rest }: { parts: number; sides: number } & Omit<Sheet, 'parts' | 'at' | 'round'>): this {
    const run = runOf(line, parts);
    return this.sheet({
      ...rest,
      parts: [parts, sides],
      round: true,
      at: (u, v) => {
        const { at, side, other, thick, flat } = run[Math.round(u * parts)]!;
        const turn = 2 * Math.PI * v;
        const [c, s] = [Math.cos(turn) * thick, Math.sin(turn) * thick * flat];
        return [at.x + side.x * c + other.x * s, at.y + side.y * c + other.y * s, at.z + side.z * c + other.z * s];
      },
    });
  }

  geometry(): BufferGeometry {
    const shape = new BufferGeometry();
    const set = (name: string, values: number[], size: number) => shape.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    set('position', this.places, 3);
    set('normal', this.normals, 3);
    set('color', this.colours, 3);
    set('uv', this.spots, 2);
    set('own', this.own, 4);
    set('root', this.roots, 3);
    shape.setIndex(this.faces);
    return shape;
  }
}

interface Run {
  at: Vector3;
  side: Vector3;
  other: Vector3;
  thick: number;
  flat: number;
}

/** Goes smoothly through places, in even steps by their numbers, with axes across it that do not twist. */
export function runOf(line: readonly { at: Point; thick: number; flat?: number }[], parts: number): Run[] {
  const smoothly = (i: number, t: number, of: (n: number) => number) => {
    const [a, b, c, d] = [of(Math.max(0, i - 1)), of(i), of(Math.min(line.length - 1, i + 1)), of(Math.min(line.length - 1, i + 2))];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
  const run: Run[] = [];
  for (let k = 0; k <= parts; k++) {
    const along = (k / parts) * (line.length - 1);
    const i = Math.min(line.length - 2, Math.floor(along));
    const t = along - i;
    const at = new Vector3(...([0, 1, 2].map((axis) => smoothly(i, t, (n) => line[n]!.at[axis]!)) as unknown as Point));
    run.push({ at, side: new Vector3(), other: new Vector3(), thick: Math.max(0, smoothly(i, t, (n) => line[n]!.thick)), flat: smoothly(i, t, (n) => line[n]!.flat ?? 1) });
  }
  const way = (k: number) => run[Math.min(parts, k + 1)]!.at.clone().sub(run[Math.max(0, k - 1)]!.at).normalize();
  const first = way(0);
  let side = Math.abs(first.z) > 0.9 ? new Vector3(0, 1, 0) : new Vector3().crossVectors(UP, first);
  run.forEach((piece, k) => {
    const ahead = way(k);
    side = side.clone().addScaledVector(ahead, -side.dot(ahead)).normalize();
    piece.side.copy(side);
    piece.other.crossVectors(ahead, side);
  });
  return run;
}
const UP = new Vector3(0, 0, 1);

/** Between two colours. */
export const tinted = (a: Tint, b: Tint, share: number): Tint => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];

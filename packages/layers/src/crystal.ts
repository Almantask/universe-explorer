import { Vector3 } from 'three';
import type { Motion } from './motion';

/** A block of atoms, as measured or simulated. Lengths are in nanometres. */
export interface CrystalData {
  /** Its number in the Crystallography Open Database, if it comes from there. */
  entry?: number;
  /** The sides of the block. The first runs along x, and the second lies flat too. */
  sides: number[][];
  /** The shortest distance between two atoms. */
  nearest: number;
  /**
   * Elements, and places as shares of the sides. The first is in the corner. Of a block
   * with thousands of atoms only the first is listed, and the rest arrives later.
   */
  atoms: (string | number)[][];
  /** Atoms in a cubic nanometre, if not all are listed. */
  density?: number;
  /** How far below the surface atoms can still be seen, if there are gaps to look through. */
  depth?: number;
  /** There is only one of it, rather than a pattern that repeats. */
  single?: boolean;
  /** Where the rest is, and which element and part each kind of atom in there is. */
  file?: string;
  kinds?: string[][];
  /** The file also says how loosely each atom is held, in eight steps. */
  loose?: boolean;
}

/** How an element is drawn in a crystal. Neither the size nor the colour is something one could see. */
export interface AtomLook {
  element: string;
  /** Which part of the whole it belongs to, if that makes a difference. */
  part?: string;
  /** Nanometres. */
  radius: number;
  color: number;
}

/** One atom out of the many. */
export interface Atom {
  element: string;
  part?: string;
  /** Which block it is in, counted from the middle of the opening, and which atom of that block. */
  block: [number, number, number];
  index: number;
  /** Nanometres from the middle of the opening. */
  position: Vector3;
}

/** These give electrons away or take them, and hold on to all around them evenly, instead of sharing some with one neighbour. */
const IONS = new Set(['Na', 'Cl', 'K', 'Ca']);
const METALS = new Set(['Fe', 'Mg', 'Mn', 'Al']);
/** Neighbours that share electrons are at most so many times as far apart as the two radii together. */
const SHARED_WITHIN = 1.22;

/** Atoms further apart than so many nanometres share no electrons. */
const BOUND_WITHIN = 0.317;

/** Whether two atoms at this distance in nanometres are held together by electrons that they share. */
export function areBonded(one: AtomLook, other: AtomLook, apart: number): boolean {
  if (apart > SHARED_WITHIN * (one.radius + other.radius) || IONS.has(one.element) || IONS.has(other.element)) return false;
  return !(METALS.has(one.element) && METALS.has(other.element)) && !(one.element === 'H' && other.element === 'H');
}

/** How loosely atoms are held: from the tightest to the loosest step, as a share of what is usual. */
const LOOSEST = [0.76, 1.6];
export const looseness = (step: number): number => LOOSEST[0]! * (LOOSEST[1]! / LOOSEST[0]!) ** (step / 7);

/** How steeply the opening rises from its middle: 25 degrees. */
export const OPENING_SLOPE = Math.tan((25 * Math.PI) / 180);
/** Files hold places in thousandths of a nanometre. */
const FILE_UNIT = 1e-3;

/**
 * Something made of atoms, with an opening cut into it, so that its inside can be seen. The
 * opening is a pit that rises evenly from its middle in all directions, so it looks the same
 * however close one gets, until the atoms show. In crystals with square blocks the pit is square too.
 */
export class Crystal {
  readonly data: CrystalData;
  readonly looks: AtomLook[];
  readonly square: boolean;
  /** Atoms further below the surface than this are hidden by those above. */
  readonly depth: number;
  /** Whether all of its atoms are here. */
  complete: boolean;
  /** What its atoms do, if they are not still. */
  motion: Motion | null = null;
  /** Which look each atom of a block has. */
  kinds: ArrayLike<number>;
  /** How much further than others of its kind each atom of a block goes, if that is known. */
  loose: Float32Array | null = null;
  /** Three numbers for each atom of a block. */
  private places: Float64Array;
  private low = new Vector3();
  private high = new Vector3();
  /** Of something that does not repeat, the atoms at the surface. */
  private shown: number[] = [];

  constructor(data: CrystalData, looks: AtomLook[], square: boolean) {
    this.data = data;
    this.looks = looks;
    this.square = square;
    this.depth = data.depth ?? Math.max(0.5, 2.2 * data.nearest);
    this.complete = !data.file;
    const [a, b, c] = data.sides as [number[], number[], number[]];
    this.kinds = data.atoms.map(([element, , , , part]) => this.lookOf(element as string, part as string | undefined));
    this.places = new Float64Array(data.atoms.flatMap(([, x, y, z]) => [0, 1, 2].map((axis) => (x as number) * a[axis]! + (y as number) * b[axis]! + (z as number) * c[axis]!)));
    this.measure();
  }

  private lookOf(element: string, part?: string): number {
    const found = this.looks.findIndex((look) => look.element === element && look.part === part);
    if (found < 0) throw new Error(`${element} has no look`);
    return found;
  }

  /** Adds the atoms that were not listed: their places, three whole numbers each, and then one byte for the kind of each. */
  fill(file: ArrayBuffer): void {
    const count = file.byteLength / 7;
    if (!Number.isInteger(count) || !this.data.kinds) throw new Error('Not a file with atoms');
    const looks = this.data.kinds.map(([element, part]) => this.lookOf(element!, part));
    this.places = Float64Array.from(new Int16Array(file, 0, count * 3), (value) => value * FILE_UNIT);
    const bytes = new Uint8Array(file, count * 6);
    // The upper three bits are for how loosely it is held.
    this.kinds = this.data.loose ? bytes.map((byte) => looks[byte & 31]!) : bytes.map((kind) => looks[kind]!);
    this.loose = this.data.loose ? Float32Array.from(bytes, (byte) => looseness(byte >> 5)) : null;
    if (this.motion) this.motion.loose = this.loose;
    this.complete = true;
    this.measure();
  }

  private measure(): void {
    const { places, low, high } = this;
    low.setScalar(Infinity);
    high.setScalar(-Infinity);
    const at = new Vector3();
    for (let n = 0; n < places.length; n += 3) {
      at.fromArray(places, n);
      low.min(at);
      high.max(at);
    }
    if (!this.data.single) return;
    this.shown = [];
    for (let n = 0; n < this.kinds.length; n++) {
      const gap = this.surface(places[n * 3]!, places[n * 3 + 1]!) - places[n * 3 + 2]!;
      if (gap >= -1e-6 && gap <= this.depth) this.shown.push(n);
    }
  }

  /** Atoms in a cubic nanometre. */
  get density(): number {
    const [a, b, c] = this.data.sides as [number[], number[], number[]];
    return this.data.density ?? this.data.atoms.length / (a[0]! * b[1]! * c[2]!);
  }

  /** Height of the surface of the opening above its middle. */
  surface(x: number, y: number): number {
    return OPENING_SLOPE * (this.square ? Math.max(Math.abs(x), Math.abs(y)) : Math.sqrt(x * x + y * y));
  }

  atom(block: [number, number, number], index: number): Atom | null {
    if (!(index >= 0 && index < this.kinds.length) || !block.every(Number.isInteger)) return null;
    if (this.data.single && block.some((step) => step !== 0)) return null;
    const position = new Vector3().fromArray(this.places, index * 3);
    this.data.sides.forEach((side, i) => position.addScaledVector(new Vector3().fromArray(side), block[i]!));
    const { element, part } = this.looks[this.kinds[index]!]!;
    return { element, ...(part && { part }), block, index, position };
  }

  /** The steps from an atom to those that it shares electrons with, in nanometres, also where they were cut away with the opening. */
  bondsOf({ block, index }: Pick<Atom, 'block' | 'index'>): Vector3[] {
    const from = this.atom(block, index);
    if (!from) return [];
    const { places, looks, kinds, low, high } = this;
    const look = looks[kinds[index]!]!;
    const start = new Vector3().fromArray(places, index * 3);
    const found: Vector3[] = [];
    const around = this.data.single ? [0] : [-2, -1, 0, 1, 2];
    const shift = new Vector3();
    const [a, b, c] = this.data.sides.map((side) => new Vector3().fromArray(side)) as [Vector3, Vector3, Vector3];
    for (const i of around) for (const j of around) for (const k of around) {
      shift.set(0, 0, 0).addScaledVector(a, i).addScaledVector(b, j).addScaledVector(c, k).sub(start);
      // Most blocks are too far away altogether, and so are most atoms in the others.
      if ((['x', 'y', 'z'] as const).some((axis) => low[axis] + shift[axis] > BOUND_WITHIN || high[axis] + shift[axis] < -BOUND_WITHIN)) continue;
      for (let n = 0; n < kinds.length; n++) {
        const x = places[n * 3]! + shift.x;
        if (x > BOUND_WITHIN || x < -BOUND_WITHIN) continue;
        const y = places[n * 3 + 1]! + shift.y;
        const z = places[n * 3 + 2]! + shift.z;
        const squared = x * x + y * y + z * z;
        if (squared < BOUND_WITHIN ** 2 && squared > 1e-6 && areBonded(look, looks[kinds[n]!]!, Math.sqrt(squared))) found.push(new Vector3(x, y, z));
      }
    }
    return found;
  }

  /** Whether an atom is still there, rather than cut away with the opening. */
  has({ x, y, z }: Vector3): boolean {
    return z <= this.surface(x, y) + 1e-6;
  }

  /** The radius that an atom is drawn with. */
  radiusOf({ index }: Pick<Atom, 'index'>): number {
    return this.looks[this.kinds[index]!]!.radius;
  }

  /** Calls back for every atom at the surface of the opening within `reach` of a place on it. */
  forEachNear(centre: Vector3, reach: number, visit: (i: number, j: number, k: number, index: number, x: number, y: number, z: number) => void): void {
    const { places, depth, low, high } = this;
    const squared = reach * reach;
    const near = (i: number, j: number, k: number, n: number, x: number, y: number, z: number) => {
      if ((x - centre.x) ** 2 + (y - centre.y) ** 2 + (z - centre.z) ** 2 <= squared) visit(i, j, k, n, x, y, z);
    };
    if (this.data.single) {
      for (const n of this.shown) near(0, 0, 0, n, places[n * 3]!, places[n * 3 + 1]!, places[n * 3 + 2]!);
      return;
    }
    const [[a], [bx, b], [cx, cy, c]] = this.data.sides as [[number], [number, number], [number, number, number]];
    // Where the blocks lean over, the ones above each other in a column are not the same steps along: they are moved back in whole blocks.
    const lean = { y: cy / b, x: (cx - (cy / b) * bx) / a };
    const spare = { x: lean.x || lean.y || bx ? a / 2 + Math.abs(bx) / 2 : 0, y: lean.y ? b / 2 : 0 };
    // The surface over one column rises or falls by less than this.
    const middle = { x: (low.x + high.x) / 2, y: (low.y + high.y) / 2 };
    const rise = OPENING_SLOPE * Math.hypot((high.x - low.x) / 2 + spare.x, (high.y - low.y) / 2 + spare.y);
    for (let column = Math.floor((centre.y - reach - high.y - spare.y) / b); column <= Math.ceil((centre.y + reach - low.y + spare.y) / b); column++) {
      const y0 = column * b;
      const start = centre.x - column * bx;
      for (let row = Math.floor((start - reach - high.x - spare.x) / a); row <= Math.ceil((start + reach - low.x + spare.x) / a); row++) {
        const top = this.surface(row * a + column * bx + middle.x, y0 + middle.y);
        const lowest = Math.ceil((top - rise - depth - high.z) / c);
        const highest = Math.floor((top + rise - low.z) / c);
        for (let k = lowest; k <= highest; k++) {
          const j = column - Math.round(k * lean.y);
          const i = row - Math.round(k * lean.x);
          const [left, front, bottom] = [i * a + j * bx + k * cx, j * b + k * cy, k * c];
          for (let n = 0; n < places.length; n += 3) {
            const [x, y, z] = [left + places[n]!, front + places[n + 1]!, bottom + places[n + 2]!];
            const gap = this.surface(x, y) - z;
            if (gap >= -1e-6 && gap <= depth) near(i, j, k, n / 3, x, y, z);
          }
        }
      }
    }
  }

  /** The first atom that a line of sight meets within `reach` of a place on the surface. */
  hit(origin: Vector3, direction: Vector3, centre: Vector3, reach: number): Atom | null {
    let best = Infinity;
    let found: [number, number, number, number] | null = null;
    const at = new Vector3();
    this.forEachNear(centre, reach, (i, j, k, n, x, y, z) => {
      // As it is drawn, and not where it belongs.
      at.set(x, y, z);
      this.motion?.shift(n, this.kinds[n]!, at);
      const [dx, dy, dz] = [at.x - origin.x, at.y - origin.y, at.z - origin.z];
      const along = dx * direction.x + dy * direction.y + dz * direction.z;
      const inside = this.looks[this.kinds[n]!]!.radius ** 2 - (dx * dx + dy * dy + dz * dz - along * along);
      if (along <= 0 || inside < 0) return;
      const distance = along - Math.sqrt(inside);
      if (distance >= best) return;
      best = distance;
      found = [i, j, k, n];
    });
    if (!found) return null;
    const [i, j, k, n] = found as [number, number, number, number];
    return this.atom([i, j, k], n);
  }
}

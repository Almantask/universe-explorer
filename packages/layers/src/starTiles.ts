import { Vector3 } from 'three';

/** Steps along each side of a tile's cube. */
export const STEPS = 2 ** 21;
const PLACE = STEPS - 1;

/** What the pipeline wrote about each tile: stars in it, stars in it and everything below, and the brightest of those. */
export interface StarIndex {
  epoch: number;
  /** The outermost cube, in parsecs from the Sun. */
  corner: [number, number, number];
  size: number;
  nodes: Record<string, [count: number, total: number, brightest: number]>;
}

export interface StarNames {
  /** Tile, place in it, position in parsecs from the Sun, absolute magnitude, and name or "". */
  stars: [string, number, number, number, number, number, string][];
  /** Constellations, as lines through the stars above. */
  figures: Record<string, number[][]>;
}

export interface StarSource {
  index(): Promise<StarIndex>;
  names(): Promise<StarNames>;
  /** The stars of one tile, 12 bytes each. The format is described in pipeline/stars.py. */
  tile(key: string, signal: AbortSignal): Promise<ArrayBuffer>;
  /** Their catalogue numbers, 8 bytes each. */
  ids(key: string): Promise<ArrayBuffer>;
}

/** Which star: its tile, and its place in it. */
export interface StarRef {
  key: string;
  index: number;
}

/** One cube of the octree. Positions are in parsecs from the Sun, along galactic axes. */
export class StarNode {
  readonly key: string;
  readonly corner: Vector3;
  readonly size: number;
  readonly count: number;
  /** Stars here and in all smaller cubes within. */
  readonly total: number;
  /** Absolute magnitude of the brightest of those. */
  readonly brightest: number;
  readonly children: StarNode[] = [];
  /** Three numbers per star, brightest first, or null until loaded. */
  words: Uint32Array | null = null;

  constructor(key: string, corner: Vector3, size: number, index: StarIndex, byKey: Map<string, StarNode>) {
    [this.count, this.total, this.brightest] = index.nodes[key]!;
    this.key = key;
    this.corner = corner;
    this.size = size;
    byKey.set(key, this);
    for (let i = 0; i < 8; i++) {
      if (!(`${key}${i}` in index.nodes)) continue;
      const half = size / 2;
      const inner = corner.clone().add(new Vector3(half * (i & 1), half * ((i >> 1) & 1), half * ((i >> 2) & 1)));
      this.children.push(new StarNode(`${key}${i}`, inner, half, index, byKey));
    }
  }

  static tree(index: StarIndex): { root: StarNode; byKey: Map<string, StarNode> } {
    const byKey = new Map<string, StarNode>();
    return { root: new StarNode('r', new Vector3(...index.corner), index.size, index, byKey), byKey };
  }

  /** Parsecs from a point to the nearest part of the cube; 0 inside it. */
  distanceTo({ x, y, z }: Vector3): number {
    const { corner, size } = this;
    const beyond = (value: number, low: number) => Math.max(low - value, 0, value - low - size);
    return Math.hypot(beyond(x, corner.x), beyond(y, corner.y), beyond(z, corner.z));
  }

  position(index: number, out = new Vector3()): Vector3 {
    const words = this.words!;
    const step = this.size / STEPS;
    return out
      .set((words[index * 3]! & PLACE) + 0.5, (words[index * 3 + 1]! & PLACE) + 0.5, (words[index * 3 + 2]! & PLACE) + 0.5)
      .multiplyScalar(step)
      .add(this.corner);
  }

  magnitude(index: number): number {
    return (this.words![index * 3]! >>> 21) / 64 - 12;
  }

  kelvin(index: number): number {
    return 1500 * (50000 / 1500) ** ((this.words![index * 3 + 1]! >>> 21) / 2047);
  }

  /** How many stars here are at least this bright. They come first. */
  brighterThan(magnitude: number): number {
    if (!this.words) return 0;
    let low = 0;
    let high = this.count;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.magnitude(middle) < magnitude) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** The closest star in this cube alone, if one is closer than `within` parsecs. */
  nearest(to: Vector3, within: number): { index: number; distance: number } | null {
    const words = this.words!;
    const step = this.size / STEPS;
    const x = (to.x - this.corner.x) / step - 0.5;
    const y = (to.y - this.corner.y) / step - 0.5;
    const z = (to.z - this.corner.z) / step - 0.5;
    let best = (within / step) ** 2;
    let index = -1;
    for (let i = 0; i < words.length; i += 3) {
      const dx = (words[i]! & PLACE) - x;
      const dy = (words[i + 1]! & PLACE) - y;
      const dz = (words[i + 2]! & PLACE) - z;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared < best) {
        best = squared;
        index = i / 3;
      }
    }
    return index < 0 ? null : { index, distance: Math.sqrt(best) * step };
  }
}

import type { Vector3 } from 'three';
import { growTree, TileNode, type PointRef, type TreeIndex } from './octree';

/** What the pipeline wrote about each tile: stars in it, stars in it and everything below, and the brightest of those. */
export interface StarIndex extends TreeIndex {
  epoch: number;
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
export type StarRef = PointRef;

/** One cube of the octree, with the brightest stars first. Positions are in parsecs from the Sun, along galactic axes. */
export class StarNode extends TileNode {
  /** Absolute magnitude of the brightest star here and in all smaller cubes within. */
  readonly brightest: number;

  constructor(key: string, corner: Vector3, size: number, index: StarIndex) {
    super(key, corner, size, index);
    this.brightest = index.nodes[key]![2];
  }

  static tree(index: StarIndex): { root: StarNode; byKey: Map<string, StarNode> } {
    return growTree(index, (key, corner, size) => new StarNode(key, corner, size, index));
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
}

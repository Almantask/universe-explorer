import type { Vector3 } from 'three';
import { growTree, TileNode, type PointRef, type TreeIndex } from './octree';
import { unpackNumbers } from './starNumbers';
import { unpackAside } from './unpacker';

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
  /** Many more, if they are to be had. */
  deep?(): Promise<DeepStars | null>;
}

/** Fainter stars, in an octree of their own with keys that start with d. */
export interface DeepStars extends Pick<StarSource, 'tile' | 'ids'> {
  index: StarIndex;
}

/** Reads the files made by pipeline/stars_all.py, a piece at a time, from any server that can send parts of files. Null if they are not there. */
export async function packedStars(folder: string): Promise<DeepStars | null> {
  const response = await fetch(`${folder}index.json`);
  // A development server answers with the page itself when a file is missing.
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) return null;
  const index = (await response.json()) as StarIndex;
  // One tile after another, in the order of the index.
  const starts = new Map<string, number>();
  let stars = 0;
  for (const [key, [count]] of Object.entries(index.nodes)) {
    starts.set(key, stars);
    stars += count;
  }
  const part = async (file: string, width: number, key: string, options: RequestInit) => {
    const [first, bytes] = [starts.get(key)! * width, index.nodes[key]![0] * width];
    const piece = await fetch(`${folder}${file}`, { ...options, headers: { Range: `bytes=${first}-${first + bytes - 1}` } });
    // Anything else would be all of it, which is gigabytes.
    if (piece.status !== 206) {
      void piece.body?.cancel();
      throw new Error(`${file}: ${piece.status} instead of a part`);
    }
    return piece.arrayBuffer();
  };
  return { index, tile: (key, signal) => part('stars.bin', 12, key, { signal }), ids: (key) => part('ids.bin', 8, key, { priority: 'high' }) };
}

/** Reads stars in their small form, as pipeline/stars_more.py and packTiles.ts write them: `file` gets one by its name. `outermost` is what the keys start with. */
export async function smallStars(file: (name: string, options?: RequestInit) => Promise<ArrayBuffer>, outermost = 'd'): Promise<DeepStars> {
  const index = JSON.parse(new TextDecoder().decode(await file('index.json'))) as StarIndex;
  const { byKey } = StarNode.tree(index, outermost);
  const tile = async (key: string, options?: RequestInit) => unpackAside({ tile: await file(`${key}.bin`, options), stars: index.nodes[key]![0] });
  return {
    index,
    tile: (key, signal) => tile(key, { signal }),
    // A number begins with the star's place on the sky, which is left out because the star's own tile tells it.
    ids: async (key) => {
      const [words, numbers] = await Promise.all([tile(key, { priority: 'high' }), file(`ids/${key}.bin`, { priority: 'high' })]);
      const node = Object.create(byKey.get(key)!) as StarNode;
      node.words = new Uint32Array(words);
      return unpackNumbers(numbers, node.count, (star, out) => node.position(star, out));
    },
  };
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

  static tree(index: StarIndex, outermost = 'r'): { root: StarNode; byKey: Map<string, StarNode> } {
    return growTree(index, (key, corner, size) => new StarNode(key, corner, size, index), outermost);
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

import type { Tile } from './mercator';

/** Enough for the header and the first directory, which always fit in this much. */
const HEAD_BYTES = 16384;
/** Directories kept at hand. One covers thousands of tiles. */
const DIRECTORY_LIMIT = 24;

interface Directory {
  ids: Float64Array;
  /** For how many tiles in a row an entry holds, or 0 if it points to a further directory. */
  runs: Uint32Array;
  lengths: Uint32Array;
  offsets: Float64Array;
}

interface Header {
  root: Directory;
  leavesAt: number;
  tilesAt: number;
}

/**
 * One very large file with map tiles for the whole world, read a piece at a
 * time. The format is PMTiles 3: https://github.com/protomaps/PMTiles
 */
export class TileArchive {
  private readonly address: () => Promise<string>;
  private header: Promise<Header> | null = null;
  private readonly directories = new Map<number, Promise<Directory>>();

  /** The address is asked for once, when the first tile is wanted. */
  constructor(address: () => Promise<string>) {
    let known: Promise<string> | null = null;
    this.address = () => (known ??= address());
  }

  /** The bytes of a tile, still zipped, or null if there is nothing there. */
  async tile(tile: Tile, signal: AbortSignal): Promise<ArrayBuffer | null> {
    this.header ??= this.open();
    // One failure must not spoil every later try.
    const { root, leavesAt, tilesAt } = await this.header.catch((error: unknown) => {
      this.header = null;
      throw error;
    });
    const wanted = tileId(tile);
    let directory = root;
    for (let depth = 0; depth < 4; depth++) {
      const i = lastAtOrBefore(directory.ids, wanted);
      if (i < 0) return null;
      const [run, offset, length] = [directory.runs[i]!, directory.offsets[i]!, directory.lengths[i]!];
      if (run > 0) return wanted < directory.ids[i]! + run ? this.read(tilesAt + offset, length, signal) : null;
      directory = await this.directory(leavesAt + offset, length);
    }
    throw new Error('Too many directories in a row');
  }

  private async open(): Promise<Header> {
    const head = await this.read(0, HEAD_BYTES);
    const view = new DataView(head);
    if (new TextDecoder().decode(head.slice(0, 7)) !== 'PMTiles' || view.getUint8(7) !== 3) throw new Error('Not a PMTiles 3 file');
    // Directories and tiles are both zipped: 2 stands for gzip.
    if (view.getUint8(97) !== 2 || view.getUint8(98) !== 2) throw new Error('Packed in a way that browsers cannot unpack');
    const at = (n: number) => Number(view.getBigUint64(8 + n * 8, true));
    const [rootAt, rootLength, leavesAt, tilesAt] = [at(0), at(1), at(4), at(6)];
    return { root: readDirectory(await unzip(head.slice(rootAt, rootAt + rootLength))), leavesAt, tilesAt };
  }

  private directory(offset: number, length: number): Promise<Directory> {
    let found = this.directories.get(offset);
    if (found) {
      this.directories.delete(offset);
    } else {
      // Several tiles may be waiting for it, so it does not stop when one of them gives up.
      found = this.read(offset, length).then(unzip).then(readDirectory);
      found.catch(() => this.directories.delete(offset));
    }
    // The most recently used come last.
    this.directories.set(offset, found);
    for (const [oldest] of this.directories) {
      if (this.directories.size <= DIRECTORY_LIMIT) break;
      this.directories.delete(oldest);
    }
    return found;
  }

  private async read(offset: number, length: number, signal: AbortSignal = AbortSignal.timeout(20_000)): Promise<ArrayBuffer> {
    const response = await fetch(await this.address(), { signal, headers: { Range: `bytes=${offset}-${offset + length - 1}` } });
    // Anything but 206 would be the whole file, which is far too large.
    if (response.status !== 206) {
      void response.body?.cancel();
      throw new Error(`No part of the tile file: ${response.status}`);
    }
    return response.arrayBuffer();
  }
}

export async function unzip(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** The number of a tile along a Hilbert curve, after all tiles of coarser levels. */
export function tileId({ z, x, y }: Tile): number {
  const cells = 2 ** z;
  let id = (4 ** z - 1) / 3;
  let [a, b] = [x, y];
  for (let half = cells / 2; half >= 1; half /= 2) {
    const right = (a & half) !== 0;
    const below = (b & half) !== 0;
    id += half * half * (right ? (below ? 2 : 3) : below ? 1 : 0);
    if (below) continue;
    if (right) [a, b] = [cells - 1 - a, cells - 1 - b];
    [a, b] = [b, a];
  }
  return id;
}

function lastAtOrBefore(ids: Float64Array, wanted: number): number {
  let [low, high] = [0, ids.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (ids[middle]! <= wanted) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function readDirectory(buffer: ArrayBuffer): Directory {
  const bytes = new Uint8Array(buffer);
  let at = 0;
  const next = () => {
    let [value, scale] = [0, 1];
    for (;;) {
      const byte = bytes[at++]!;
      value += (byte & 127) * scale;
      if (byte < 128) return value;
      scale *= 128;
    }
  };
  const count = next();
  const [ids, runs, lengths, offsets] = [new Float64Array(count), new Uint32Array(count), new Uint32Array(count), new Float64Array(count)];
  for (let i = 0, id = 0; i < count; i++) ids[i] = id += next();
  for (let i = 0; i < count; i++) runs[i] = next();
  for (let i = 0; i < count; i++) lengths[i] = next();
  for (let i = 0; i < count; i++) {
    const value = next();
    // 0 means right after the one before.
    offsets[i] = value === 0 && i > 0 ? offsets[i - 1]! + lengths[i - 1]! : value - 1;
  }
  return { ids, runs, lengths, offsets };
}

import type { Site } from '@universe/engine';
import { idOf, keyOf, tileAt, toMap, type Tile, tileMetres } from './mercator';

export const ELEVATION_SIZE = 256;
/** About 11 m between samples in Vilnius. The source holds nothing finer for most of the world. */
export const ELEVATION_MAX_LEVEL = 13;
const CACHE_LIMIT = 220;

/** Fetches one tile of heights in metres, 256 by 256, row by row from the north-west. */
export type HeightLoader = (tile: Tile, signal: AbortSignal) => Promise<Float32Array>;

interface Entry {
  heights: Float32Array;
  used: number;
}

/** Heights of the ground above sea level, from whichever tiles have been loaded. */
export class Elevation {
  private readonly tiles = new Map<number, Entry>();
  private readonly loading = new Map<number, Promise<void>>();
  private readonly load: HeightLoader;
  private clock = 0;
  /** Goes up whenever more heights have arrived. */
  version = 0;

  constructor(load: HeightLoader) {
    this.load = load;
  }

  /** The level of elevation tile that serves a map tile, which draws 32 cells across. */
  static levelFor(z: number): number {
    return Math.min(ELEVATION_MAX_LEVEL, Math.max(0, z - 3));
  }

  /** Every elevation tile needed to cover a map tile, including its very edges. */
  static covering(tile: Tile, level = Elevation.levelFor(tile.z)): Tile[] {
    const scale = 2 ** (level - tile.z);
    const cells = 2 ** level;
    const margin = 0.5 / ELEVATION_SIZE;
    const found: Tile[] = [];
    for (let y = Math.floor(tile.y * scale - margin); y <= Math.floor((tile.y + 1) * scale + margin); y++) {
      if (y < 0 || y >= cells) continue;
      for (let x = Math.floor(tile.x * scale - margin); x <= Math.floor((tile.x + 1) * scale + margin); x++) {
        const wrapped = ((x % cells) + cells) % cells;
        if (!found.some((t) => t.x === wrapped && t.y === y)) found.push({ z: level, x: wrapped, y });
      }
    }
    return found;
  }

  has({ z, x, y }: Tile): boolean {
    return this.tiles.has(idOf(z, x, y));
  }

  /** Load a tile. If it cannot be had, coarser tiles answer for it. */
  fetch(tile: Tile, signal: AbortSignal): Promise<void> {
    const id = idOf(tile.z, tile.x, tile.y);
    if (this.tiles.has(id)) return Promise.resolve();
    let job = this.loading.get(id);
    if (!job) {
      job = this.load(tile, signal)
        .then((heights) => {
          this.tiles.set(id, { heights, used: ++this.clock });
          this.version++;
          this.evict();
        })
        .catch((error: unknown) => console.warn(`No heights for ${keyOf(tile)}`, error))
        .finally(() => this.loading.delete(id));
      this.loading.set(id, job);
    }
    return job;
  }

  /** Metres above sea level, from the finest tile loaded here, or null if there is none. */
  at(site: Site, finest = ELEVATION_MAX_LEVEL): number | null {
    const { u, v } = toMap(site);
    return this.atMap(u, v, finest);
  }

  /** The same for a position on the map square. */
  atMap(u: number, v: number, finest = ELEVATION_MAX_LEVEL): number | null {
    for (let z = finest; z >= 0; z--) {
      const cells = 2 ** z;
      const column = Math.min(cells - 1, Math.max(0, Math.floor(u * cells)));
      const row = Math.min(cells - 1, Math.max(0, Math.floor(v * cells)));
      const entry = this.tiles.get(idOf(z, column, row));
      if (!entry) continue;
      entry.used = ++this.clock;
      return this.blend(entry.heights, z, column, row, u, v);
    }
    return null;
  }

  /** The finest level loaded at a place, or -1. */
  levelAt(site: Site): number {
    for (let z = ELEVATION_MAX_LEVEL; z >= 0; z--) if (this.has(tileAt(site, z))) return z;
    return -1;
  }

  /** Blend the four samples around a point. Samples sit at pixel centres, so some may be in the next tile. */
  private blend(heights: Float32Array, z: number, column: number, row: number, u: number, v: number): number {
    const size = ELEVATION_SIZE;
    const x = (u * 2 ** z - column) * size - 0.5;
    const y = (v * 2 ** z - row) * size - 0.5;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - x0, y - y0];
    let nw: number, ne: number, sw: number, se: number;
    if (x0 >= 0 && y0 >= 0 && x0 < size - 1 && y0 < size - 1) {
      const i = y0 * size + x0;
      nw = heights[i]!;
      ne = heights[i + 1]!;
      sw = heights[i + size]!;
      se = heights[i + size + 1]!;
    } else {
      const pick = (px: number, py: number) => this.sample(heights, z, column, row, px, py);
      nw = pick(x0, y0);
      ne = pick(x0 + 1, y0);
      sw = pick(x0, y0 + 1);
      se = pick(x0 + 1, y0 + 1);
    }
    return (nw * (1 - fx) + ne * fx) * (1 - fy) + (sw * (1 - fx) + se * fx) * fy;
  }

  /** One sample, looking into the neighbouring tile if it is loaded and repeating the edge if not. */
  private sample(heights: Float32Array, z: number, column: number, row: number, px: number, py: number): number {
    const size = ELEVATION_SIZE;
    const cells = 2 ** z;
    const [dx, dy] = [Math.floor(px / size), Math.floor(py / size)];
    if (dx !== 0 || dy !== 0) {
      const next = this.tiles.get(idOf(z, (column + dx + cells) % cells, row + dy));
      if (next && row + dy >= 0 && row + dy < cells) return next.heights[(py - dy * size) * size + (px - dx * size)]!;
    }
    const clamp = (value: number) => Math.min(size - 1, Math.max(0, value));
    return heights[clamp(py) * size + clamp(px)]!;
  }

  private evict(): void {
    if (this.tiles.size <= CACHE_LIMIT) return;
    const world = idOf(0, 0, 0);
    let oldest = -1;
    let used = Infinity;
    for (const [id, entry] of this.tiles) {
      if (id === world || entry.used >= used) continue;
      used = entry.used;
      oldest = id;
    }
    this.tiles.delete(oldest);
  }
}

/** Heights packed into the colours of a picture: red * 256 + green + blue / 256 - 32768. */
export function terrariumLoader(url: (tile: Tile) => { url: string; seaFloor: boolean }): HeightLoader {
  return async (tile, signal) => {
    const source = url(tile);
    const response = await fetch(source.url, { signal });
    if (!response.ok) throw new Error(`${response.status}`);
    // Colours are data here, so no colour correction may touch them.
    const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const canvas = new OffscreenCanvas(ELEVATION_SIZE, ELEVATION_SIZE);
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const heights = decodeTerrarium(context.getImageData(0, 0, ELEVATION_SIZE, ELEVATION_SIZE).data);
    // Pictures show the surface of the sea, so the ground must not dip to the sea floor.
    return source.seaFloor ? removeSpikes(heights.map((height) => Math.max(0, height)), tileMetres(tile) / ELEVATION_SIZE) : heights;
  };
}

const SPIKE_REACH = 3;
const SPIKE_MIN_METRES = 40;

/**
 * The worldwide heights contain false needles, mostly along coasts: up to
 * 4,000 m in Rio. They give themselves away by standing alone, with a drop of
 * over 45 degrees on every side, which real peaks with their ridges do not have.
 */
export function removeSpikes(heights: Float32Array, spacing: number): Float32Array {
  const size = ELEVATION_SIZE;
  const least = Math.max(SPIKE_MIN_METRES, spacing * SPIKE_REACH);
  const spikes: { x: number; y: number; top: number }[] = [];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -Infinity : heights[y * size + x]!);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const limit = heights[y * size + x]! - least;
      // Nearly every sample fails one of these first two checks.
      if (limit < 0 || at(x - SPIKE_REACH, y) >= limit || at(x + SPIKE_REACH, y) >= limit) continue;
      let top = 0;
      for (let a = -SPIKE_REACH; a <= SPIKE_REACH; a++) {
        top = Math.max(top, at(x + a, y - SPIKE_REACH), at(x + a, y + SPIKE_REACH), at(x - SPIKE_REACH, y + a), at(x + SPIKE_REACH, y + a));
      }
      if (top < limit) spikes.push({ x, y, top });
    }
  }
  // Bring each one down to the highest ground around it.
  const near = SPIKE_REACH - 1;
  for (const { x, y, top } of spikes) {
    for (let j = Math.max(0, y - near); j <= Math.min(size - 1, y + near); j++) {
      for (let i = Math.max(0, x - near); i <= Math.min(size - 1, x + near); i++) heights[j * size + i] = Math.min(heights[j * size + i]!, top);
    }
  }
  return heights;
}

export function decodeTerrarium(rgba: Uint8ClampedArray): Float32Array {
  const heights = new Float32Array(rgba.length / 4);
  for (let i = 0; i < heights.length; i++) {
    heights[i] = rgba[i * 4]! * 256 + rgba[i * 4 + 1]! + rgba[i * 4 + 2]! / 256 - 32768;
  }
  return heights;
}

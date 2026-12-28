import type { Site } from '@universe/engine';

/** A square of the world map: level 0 is the whole world, and each level halves the size. */
export interface Tile {
  z: number;
  x: number;
  y: number;
}

/** The map square stops here; beyond are the poles. */
export const MAX_LATITUDE = 85.0511287798066;
/** Width of the map square in its own metres, which are true metres only at the equator. */
export const MAP_WIDTH = 2 * Math.PI * 6378137;

const DEGREE = Math.PI / 180;

/** For addresses and labels. */
export const keyOf = ({ z, x, y }: Tile): string => `${z}/${x}/${y}`;
/** The same as one whole number, for fast lookups. Exact up to level 23. */
export const idOf = (z: number, x: number, y: number): number => (y * 2 ** z + x) * 32 + z;

/** The tile with such a number. */
export function tileOf(id: number): Tile {
  const z = id % 32;
  const cell = Math.floor(id / 32);
  return { z, x: cell % 2 ** z, y: Math.floor(cell / 2 ** z) };
}

/** Position on the map square, from 0 to 1, with v pointing south. */
export function toMap({ latitude, longitude }: Site): { u: number; v: number } {
  const lat = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, latitude)) * DEGREE;
  return { u: longitude / 360 + 0.5, v: 0.5 - Math.asinh(Math.tan(lat)) / (2 * Math.PI) };
}

export function fromMap(u: number, v: number): Site {
  return { latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) / DEGREE, longitude: (u - 0.5) * 360 };
}

export function tileAt(site: Site, z: number): Tile {
  const { u, v } = toMap(site);
  const cells = 2 ** z;
  const clamp = (value: number) => Math.min(cells - 1, Math.max(0, Math.floor(value * cells)));
  return { z, x: clamp(u), y: clamp(v) };
}

/** The tile `levels` above this one that contains it. */
export function ancestor({ z, x, y }: Tile, levels: number): Tile {
  return { z: z - levels, x: Math.floor(x / 2 ** levels), y: Math.floor(y / 2 ** levels) };
}

export function children({ z, x, y }: Tile): Tile[] {
  return [0, 1, 2, 3].map((i) => ({ z: z + 1, x: x * 2 + (i & 1), y: y * 2 + (i >> 1) }));
}

/** True metres for one unit of the map square at a latitude, the same in both directions. */
export function metresPerMap(latitude: number): number {
  return MAP_WIDTH * Math.cos(latitude * DEGREE);
}

/** True metres across a tile, at its middle. */
export function tileMetres({ z, y }: Tile): number {
  return metresPerMap(fromMap(0.5, (y + 0.5) / 2 ** z).latitude) / 2 ** z;
}

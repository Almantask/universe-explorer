/*
 * The maps of the Earth's surface through time, as pipeline/earth_past.py makes them: how
 * high the ground was at some moments, and how far everything moves from each to the next.
 */
import type { ImpactIndex } from './earthPastImpact';

export interface EarthPastIndex {
  /** Millions of years ago, the oldest first. */
  times: number[];
  /** How many of the maps come before those that are known, and which is the first with real plates. */
  known: number;
  plates: number;
  /** Rows of a map, of a fine one, and of what says how far everything moves. Each has twice as many columns. */
  rows: number;
  fineRows: number;
  moveRows: number;
  /** Maps in one file. */
  together: number;
  /** The byte that is sea level, and the metres that 0 and 255 stand for. */
  sea: number;
  deepest: number;
  highest: number;
  /** The longest step in each map of moves, for a ball of radius 1. */
  reach: number[];
  /** Which longitude to look at, so that most land is in view. */
  face: number[];
  /** Latitude and longitude of some places of today on each map, or null if nobody knows. */
  places: Record<string, ([latitude: number, longitude: number] | null)[]>;
}

export interface EarthPastSource {
  index(): Promise<EarthPastIndex>;
  /** What tells how to read the recording of the blow that made the Moon. */
  impact(): Promise<ImpactIndex>;
  /** A map of colours, with the north at the top. */
  picture(name: string): Promise<ImageBitmap>;
  /** One of the files, unzipped. */
  file(name: string): Promise<ArrayBuffer>;
}

/** One map as it comes, with what tells how it differs from its neighbours. */
export interface EarthMap {
  rows: number;
  packed: Uint8Array;
}

/** How everything moves from a map to the next: x, y and z from 1 to 255 with 128 for none, and how much sea is around, for the graphics card. */
export type Moves = Uint8Array<ArrayBuffer>;

/** Takes a file apart. Fine ones only have maps in them, and only those that are known. */
export function readMaps(index: EarthPastIndex, file: number, buffer: ArrayBuffer, fine = false): { map: number; heights: EarthMap; moves: Moves | null }[] {
  const { times, known, rows, fineRows, moveRows, together } = index;
  const size = 2 * (fine ? fineRows : rows) ** 2;
  const places = 2 * moveRows ** 2;
  const each = fine ? size : size + 4 * places;
  const first = file * together;
  const maps = Array.from({ length: Math.min(together, times.length - first) }, (_, i) => first + i).filter((map) => !fine || map >= known);
  if (buffer.byteLength !== each * maps.length) throw new Error(`${buffer.byteLength} bytes instead of ${each * maps.length}`);
  return maps.map((map, i) => {
    const heights = { rows: fine ? fineRows : rows, packed: new Uint8Array(buffer, i * each, size) };
    if (fine) return { map, heights, moves: null };
    const steps = new Int8Array(buffer, i * each + size, 3 * places);
    const wet = new Uint8Array(buffer, i * each + size + 3 * places, places);
    const moves = new Uint8Array(4 * places);
    for (let place = 0; place < places; place++) {
      for (let axis = 0; axis < 3; axis++) moves[place * 4 + axis] = steps[place * 3 + axis]! + 128;
      moves[place * 4 + 3] = wet[place]!;
    }
    return { map, heights, moves };
  });
}

/** The heights of a map as bytes: each is what those to the left and above suggest, and what differs from that. */
export function unpackMap({ rows, packed }: EarthMap): Uint8Array<ArrayBuffer> {
  const columns = 2 * rows;
  const heights = new Uint8Array(rows * columns);
  for (let row = 0, at = 0; row < rows; row++) {
    // All that differs in this row so far.
    let sum = 0;
    for (let column = 0; column < columns; column++, at++) {
      sum += packed[at]!;
      heights[at] = sum + (row > 0 ? heights[at - columns]! : 0);
    }
  }
  return heights;
}

/** Metres above the sea of today, or below it, of a byte. */
export function metresOf(byte: number, { sea, deepest, highest }: Pick<EarthPastIndex, 'sea' | 'deepest' | 'highest'>): number {
  const from = byte - sea;
  return from < 0 ? -deepest * ((from + 0.5) / (0.5 - sea)) ** 2 : highest * (Math.max(0, from - 0.5) / (254.5 - sea)) ** 2;
}

/** Between which maps a moment is, and how far on, from 0 to 1. */
export function mapsAt(times: readonly number[], ago: number): { map: number; share: number } {
  const last = times.length - 1;
  if (ago >= times[0]!) return { map: 0, share: 0 };
  if (ago <= times[last]!) return { map: last - 1, share: 1 };
  let map = 0;
  // They are not evenly spread, but there are few.
  while (times[map + 1]! >= ago) map++;
  return map === last ? { map: last - 1, share: 1 } : { map, share: (times[map]! - ago) / (times[map]! - times[map + 1]!) };
}

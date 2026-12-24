import type { Landmark } from './landmarks/landmark';
import { idOf, metresPerMap, fromMap, type Tile } from './mercator';

/** One file covers a map tile of this level. */
export const FILE_LEVEL = 14;
/** Buildings are drawn in blocks this size, about 350 m across. */
export const BLOCK_LEVEL = 16;
/** Buildings are looked up by place in cells this size, about 23 m across. */
const CELL_LEVEL = 20;
const CELLS_PER_BLOCK = 2 ** (CELL_LEVEL - BLOCK_LEVEL);

const MAGIC = 0x31444c42;
const OWNED = 1;
const ESTIMATED = 2;
/** It starts above the ground, like a bridge between two towers. Its year is then that height instead, in decimetres. */
const RAISED = 4;
/** Buildings farther than this do not matter to whoever is walking or flying. */
const MAX_REACH = 150;

/**
 * Buildings around one level 16 tile. Places are kept as fractions of that
 * tile, with y pointing south, and may reach half a tile outside it. A building
 * on a boundary is in several blocks, and is "owned" by just one.
 */
export interface Block {
  tile: Tile;
  /** Metres for one whole tile. */
  metres: number;
  /** Two numbers per corner. */
  corners: Float32Array;
  /** Metres above the ground at the building, for each corner. */
  heights: Float32Array;
  /** Three corners per roof triangle. */
  triangles: Uint16Array;
  /** Two corners per wall. Only owned buildings have walls and outlines. */
  edges: Uint16Array;
  buildings: Building[];
}

export interface Building {
  block: Block;
  owned: boolean;
  /** The height is a guess. */
  estimated: boolean;
  year: number;
  /** Metres from the ground to its underside: 0 for nearly all. */
  raised: number;
  name: string;
  /** What it is part of, if it is drawn as a model of its own. */
  landmark?: Landmark;
  /** Metres above sea level of the ground it stands on. */
  base: number;
  /** Metres above sea level of the lowest ground around it. */
  foot: number;
  /** Metres above sea level of its highest point. */
  top: number;
  corners: [number, number];
  triangles: [number, number];
  edges: [number, number];
  /** Outlines in metres from the block's north-west corner, x east and y south. */
  rings: Float32Array[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** A place on the map square and metres above sea level. */
export interface MapPoint {
  u: number;
  v: number;
  height: number;
}

/** The blocks in a building file, and where each one starts. */
export function readIndex(buffer: ArrayBuffer): { tile: Tile; start: number }[] {
  const header = new Uint32Array(buffer, 0, 2);
  if (header[0] !== MAGIC) throw new Error('Not a building file');
  const index = new Uint32Array(buffer, 8, header[1]! * 3);
  return Array.from({ length: header[1]! }, (_, i) => ({
    tile: { z: BLOCK_LEVEL, x: index[i * 3]!, y: index[i * 3 + 1]! },
    start: index[i * 3 + 2]!,
  }));
}

/** Height samples across a block: as many as the finest terrain has, so nothing is lost by reading them once. */
const GROUND_SAMPLES = 32;

/** The ground under a block, by position within it. Reads the terrain once instead of for every corner. */
function groundGrid(tile: Tile, groundAt: (u: number, v: number) => number): (x: number, y: number) => number {
  const cells = 2 ** tile.z;
  const row = GROUND_SAMPLES + 2;
  const samples = new Float64Array(row * row);
  for (let j = 0, i = 0; j < row; j++) {
    for (let k = 0; k < row; k++, i++) samples[i] = groundAt((tile.x + (k - 0.5) / GROUND_SAMPLES) / cells, (tile.y + (j - 0.5) / GROUND_SAMPLES) / cells);
  }
  return (x, y) => {
    const across = x * GROUND_SAMPLES + 0.5;
    const down = y * GROUND_SAMPLES + 0.5;
    const k = Math.floor(across);
    const j = Math.floor(down);
    // Part of a building on the edge, outside the block.
    if (k < 0 || j < 0 || k > GROUND_SAMPLES || j > GROUND_SAMPLES) return groundAt((tile.x + x) / cells, (tile.y + y) / cells);
    const [s, t] = [across - k, down - j];
    const i = j * row + k;
    return (samples[i]! * (1 - s) + samples[i + 1]! * s) * (1 - t) + (samples[i + row]! * (1 - s) + samples[i + row + 1]! * s) * t;
  };
}

/** Unpack one block. `groundAt` gives the terrain that the buildings stand on. */
export function decodeBlock(buffer: ArrayBuffer, start: number, tile: Tile, groundAt: (u: number, v: number) => number): Block {
  let at = start;
  const read = <T>(Type: { new (buffer: ArrayBuffer, offset: number, length: number): T; BYTES_PER_ELEMENT: number }, length: number): T => {
    const view = new Type(buffer, at, length);
    at += length * Type.BYTES_PER_ELEMENT;
    return view;
  };
  const [count, cornerCount, triangleCount, edgeCount, outlineCount, ringCount, textLength] = read(Uint32Array, 7) as unknown as [number, number, number, number, number, number, number];
  const ends = read(Uint32Array, count * 4);
  const ringEnds = read(Uint32Array, ringCount);
  const corners = Float32Array.from(read(Int16Array, cornerCount * 2), toFraction);
  const heights = Float32Array.from(read(Uint16Array, cornerCount), (value) => value / 100);
  const triangles = read(Uint16Array, triangleCount * 3).slice();
  const edges = read(Uint16Array, edgeCount * 2).slice();
  const outline = read(Int16Array, outlineCount * 2);
  const years = read(Uint16Array, count);
  const flags = read(Uint8Array, count);
  const names = JSON.parse(new TextDecoder().decode(read(Uint8Array, textLength))) as Record<string, string>;

  const cells = 2 ** tile.z;
  const metres = metresPerMap(fromMap(0.5, (tile.y + 0.5) / cells).latitude) / cells;
  const block: Block = { tile, metres, corners, heights, triangles, edges, buildings: [] };
  const ground = groundGrid(tile, groundAt);

  for (let i = 0; i < count; i++) {
    const from = (part: number) => (i === 0 ? 0 : ends[(i - 1) * 4 + part]!);
    const to = (part: number) => ends[i * 4 + part]!;
    const building: Building = {
      block,
      owned: (flags[i]! & OWNED) !== 0,
      estimated: (flags[i]! & ESTIMATED) !== 0,
      year: flags[i]! & RAISED ? 0 : years[i]!,
      raised: flags[i]! & RAISED ? years[i]! / 10 : 0,
      name: names[i] ?? '',
      base: 0,
      foot: Infinity,
      top: 0,
      corners: [from(0), to(0)],
      triangles: [from(1), to(1)],
      edges: [from(2), to(2)],
      rings: [],
      bounds: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    };
    const [first, last] = building.corners;
    let [sum, foot, tallest] = [0, Infinity, 0];
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let c = first; c < last; c++) {
      const x = corners[c * 2]!;
      const y = corners[c * 2 + 1]!;
      const height = ground(x, y);
      sum += height;
      foot = Math.min(foot, height);
      tallest = Math.max(tallest, heights[c]!);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    building.base = sum / (last - first);
    building.foot = foot;
    building.top = building.base + tallest;
    building.bounds = { minX: minX * metres, minY: minY * metres, maxX: maxX * metres, maxY: maxY * metres };
    for (let r = from(3); r < to(3); r++) {
      const first = r === 0 ? 0 : ringEnds[r - 1]!;
      building.rings.push(Float32Array.from(outline.subarray(first * 2, ringEnds[r]! * 2), (value) => toFraction(value) * metres));
    }
    block.buildings.push(building);
  }
  return block;
}

const toFraction = (value: number): number => value / 32768 + 0.5;
const fromFraction = (value: number): number => Math.min(32767, Math.max(-32768, Math.round((value - 0.5) * 32768)));

/** A building with a flat roof, to be written to a building file. */
export interface PackedBuilding {
  owned: boolean;
  estimated: boolean;
  name: string;
  /** Metres above the ground of its roof and of its underside. */
  height: number;
  raised: number;
  /** Outlines as fractions of the block, y pointing south. Seen from above, the first runs anticlockwise and holes run clockwise. */
  rings: number[][];
  /** Three corners per roof triangle, counted through all rings. */
  triangles: number[];
  /** Two corners per wall. */
  edges: number[];
}

/** Makes a building file, still unzipped, the same way as pipeline/pack.py. */
export function writeFile(blocks: { tile: Tile; buildings: PackedBuilding[] }[]): ArrayBuffer {
  const bodies = blocks.map(({ buildings }) => writeBlock(buildings));
  const start = 8 + blocks.length * 12;
  const out = new Uint8Array(start + bodies.reduce((sum, { length }) => sum + length, 0));
  const head = new Uint32Array(out.buffer, 0, start / 4);
  head.set([MAGIC, blocks.length]);
  let at = start;
  blocks.forEach(({ tile }, i) => {
    head.set([tile.x, tile.y, at], 2 + i * 3);
    out.set(bodies[i]!, at);
    at += bodies[i]!.length;
  });
  return out.buffer;
}

function writeBlock(all: PackedBuilding[]): Uint8Array {
  const [corners, heights, triangles, edges, outline, ringEnds]: number[][] = [[], [], [], [], [], []];
  const [ends, years, flags]: number[][] = [[], [], []];
  const names: Record<string, string> = {};
  let count = 0;
  for (const { owned, estimated, name, height, raised, rings, triangles: cut, edges: walls } of all) {
    const base = heights!.length;
    const size = rings.reduce((sum, ring) => sum + ring.length / 2, 0);
    // Corners are numbered with 16 bits.
    if (base + size > 65535) break;
    for (const ring of rings) for (const value of ring) corners!.push(fromFraction(value));
    for (let i = 0; i < size; i++) heights!.push(Math.min(65535, Math.round(height * 20) * 5));
    for (const corner of cut) triangles!.push(corner + base);
    if (owned) {
      for (const corner of walls) edges!.push(corner + base);
      for (const ring of rings) {
        for (const value of ring) outline!.push(fromFraction(value));
        ringEnds!.push(outline!.length / 2);
      }
      if (name) names[count] = name;
    }
    ends!.push(heights!.length, triangles!.length / 3, edges!.length / 2, ringEnds!.length);
    years!.push(Math.round(raised * 10));
    flags!.push((owned ? OWNED : 0) + (estimated ? ESTIMATED : 0) + (raised > 0 ? RAISED : 0));
    count++;
  }
  const text = new TextEncoder().encode(JSON.stringify(names));
  const parts = [
    new Uint32Array([count, heights!.length, triangles!.length / 3, edges!.length / 2, outline!.length / 2, ringEnds!.length, text.length]),
    new Uint32Array(ends!),
    new Uint32Array(ringEnds!),
    new Int16Array(corners!),
    new Uint16Array(heights!),
    new Uint16Array(triangles!),
    new Uint16Array(edges!),
    new Int16Array(outline!),
    new Uint16Array(years!),
    new Uint8Array(flags!),
    text,
  ];
  const length = parts.reduce((sum, { byteLength }) => sum + byteLength, 0);
  const out = new Uint8Array(Math.ceil(length / 4) * 4);
  let at = 0;
  for (const part of parts) {
    out.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), at);
    at += part.byteLength;
  }
  return out;
}

/** All loaded buildings, for questions about what is where. */
export class BuildingIndex {
  private readonly cells = new Map<number, Building[]>();

  add(block: Block): void {
    this.eachCell(block, (cell, building) => {
      const list = this.cells.get(cell);
      if (list) list.push(building);
      else this.cells.set(cell, [building]);
    });
  }

  remove(block: Block): void {
    this.eachCell(block, (cell) => {
      const left = this.cells.get(cell)?.filter((building) => building.block !== block);
      if (left?.length) this.cells.set(cell, left);
      else this.cells.delete(cell);
    });
  }

  private eachCell(block: Block, visit: (cell: number, building: Building) => void): void {
    const size = block.metres / CELLS_PER_BLOCK;
    for (const building of block.buildings) {
      if (!building.owned) continue;
      const { minX, minY, maxX, maxY } = building.bounds;
      for (let y = Math.floor(minY / size); y <= Math.floor(maxY / size); y++) {
        for (let x = Math.floor(minX / size); x <= Math.floor(maxX / size); x++) {
          visit(idOf(CELL_LEVEL, block.tile.x * CELLS_PER_BLOCK + x, block.tile.y * CELLS_PER_BLOCK + y), building);
        }
      }
    }
  }

  /** Buildings with a cell within some metres of a place. */
  private near(u: number, v: number, metres: number): Set<Building> {
    const found = new Set<Building>();
    const cells = 2 ** CELL_LEVEL;
    const reach = (metres / metresPerMap(fromMap(u, v).latitude)) * cells;
    for (let y = Math.floor(v * cells - reach); y <= Math.floor(v * cells + reach); y++) {
      for (let x = Math.floor(u * cells - reach); x <= Math.floor(u * cells + reach); x++) {
        for (const building of this.cells.get(idOf(CELL_LEVEL, x, y)) ?? []) found.add(building);
      }
    }
    return found;
  }

  /** The building whose outline contains a place. Where several overlap, the one with the highest roof there. */
  at(u: number, v: number): Building | null {
    return this.highest(u, v)?.building ?? null;
  }

  /** Metres above sea level of the roof over a place, or null if there is no building. */
  roofAt(u: number, v: number): number | null {
    return this.highest(u, v)?.roof ?? null;
  }

  /** Whether a point is inside a building, or on its roof. */
  contains({ u, v, height }: MapPoint): boolean {
    return this.over(u, v).some(({ building, roof }) => height <= roof && height >= undersideOf(building));
  }

  /** Roughly the same, taking roofs as flat, and leaving one landmark out of it. Quick enough to follow many lines of sight. */
  hides({ u, v, height }: MapPoint, except: Landmark): boolean {
    const cells = 2 ** CELL_LEVEL;
    for (const building of this.cells.get(idOf(CELL_LEVEL, Math.floor(u * cells), Math.floor(v * cells))) ?? []) {
      if (height > building.top || height < undersideOf(building) || building.landmark === except) continue;
      const { x, y } = localPoint(building.block, u, v);
      if (isInside(building, x, y)) return true;
    }
    return false;
  }

  private highest(u: number, v: number): { building: Building; roof: number } | null {
    return this.over(u, v).reduce<{ building: Building; roof: number } | null>((best, one) => (best && best.roof >= one.roof ? best : one), null);
  }

  /** Every building over a place on the map, and how high its roof is there. */
  private over(u: number, v: number): { building: Building; roof: number }[] {
    const cells = 2 ** CELL_LEVEL;
    const found: { building: Building; roof: number }[] = [];
    for (const building of this.cells.get(idOf(CELL_LEVEL, Math.floor(u * cells), Math.floor(v * cells))) ?? []) {
      const p = localPoint(building.block, u, v);
      if (isInside(building, p.x, p.y)) found.push({ building, roof: roofHeight(building, u, v) ?? building.top });
    }
    return found;
  }

  /** Metres to the nearest building, or `reach` if there is none that close. */
  distance({ u, v, height }: MapPoint, reach: number): number {
    let best = Math.min(reach, MAX_REACH);
    // Look close by first: usually something is there, and far fewer buildings need checking.
    for (let radius = 15; ; radius *= 3) {
      for (const building of this.near(u, v, Math.min(radius, best))) {
        const p = localPoint(building.block, u, v);
        const { minX, minY, maxX, maxY } = building.bounds;
        const rough = Math.hypot(Math.max(minX - p.x, 0, p.x - maxX), Math.max(minY - p.y, 0, p.y - maxY));
        if (rough >= best) continue;
        const inside = isInside(building, p.x, p.y);
        const above = Math.max(0, undersideOf(building) - height, height - (inside ? (roofHeight(building, u, v) ?? building.top) : building.top));
        const away = inside ? 0 : nearestOnOutline(building, p.x, p.y).distance;
        best = Math.min(best, Math.hypot(above, away));
      }
      if (best <= radius || radius >= reach || radius >= MAX_REACH) return best === MAX_REACH ? reach : best;
    }
  }

  /**
   * How to get out of a building, or `margin` metres clear of its walls: metres
   * east, south and up. Null if the point is clear already.
   */
  wayOut(point: MapPoint, margin: number): { east: number; south: number; up: number } | null {
    const { u, v, height } = point;
    const scale = metresPerMap(fromMap(u, v).latitude);
    /** How high to be at a point to clear every building there, or null if it is clear already. */
    const blocked = (east: number, south: number): number | null => {
      const [atU, atV] = [u + east / scale, v + south / scale];
      let needed: number | null = null;
      // Look around the point itself: a way out of one building must not lead into another.
      for (const building of this.near(atU, atV, margin)) {
        if (height >= building.top + margin || height <= undersideOf(building) - margin) continue;
        const { x, y } = localPoint(building.block, atU, atV);
        if (isInside(building, x, y)) {
          const roof = roofHeight(building, atU, atV) ?? building.top;
          if (height < roof + margin) needed = Math.max(needed ?? -Infinity, roof + margin);
        } else if (nearestOnOutline(building, x, y).distance < margin) {
          needed = Math.max(needed ?? -Infinity, building.top + margin);
        }
      }
      return needed;
    };

    const needed = blocked(0, 0);
    if (needed === null) return null;
    // A millimetre extra, so rounding does not leave the point just short.
    const up = needed - height + 0.001;

    // Try the nearest walls first. A wall shared with the house next door is no way out.
    const tries: { east: number; south: number; cost: number }[] = [];
    for (const building of this.near(u, v, margin)) {
      const p = localPoint(building.block, u, v);
      eachSegment(building, (ax, ay, bx, by) => {
        const q = nearestOnSegment(p.x, p.y, ax, ay, bx, by);
        const cost = Math.hypot(q.x - p.x, q.y - p.y);
        if (cost > up) return;
        const length = Math.hypot(bx - ax, by - ay);
        if (length < 1e-6) return;
        const normal = { x: ((by - ay) / length) * margin * 1.02, y: ((ax - bx) / length) * margin * 1.02 };
        for (const side of [1, -1]) tries.push({ east: q.x - p.x + side * normal.x, south: q.y - p.y + side * normal.y, cost });
        // Rounding a corner means heading straight away from it.
        if (cost > 1e-3 && !isInside(building, p.x, p.y)) {
          const back = 1 - (margin * 1.02) / cost;
          tries.push({ east: (q.x - p.x) * back, south: (q.y - p.y) * back, cost });
        }
      });
    }
    tries.sort((a, b) => a.cost - b.cost);
    for (const { east, south, cost } of tries) {
      if (cost > up) break;
      if (blocked(east, south) === null) return { east, south, up: 0 };
    }
    return { east: 0, south: 0, up };
  }

  /** The nearest wall within `reach` metres: a point on it, and the direction it faces. */
  wallNear({ u, v }: MapPoint, reach: number): { building: Building; east: number; south: number; facing: { east: number; south: number } } | null {
    let best = reach;
    let found: ReturnType<BuildingIndex['wallNear']> = null;
    for (const building of this.near(u, v, reach)) {
      const p = localPoint(building.block, u, v);
      const wall = nearestOnOutline(building, p.x, p.y);
      if (wall.distance >= best) continue;
      best = wall.distance;
      found = { building, east: wall.x - p.x, south: wall.y - p.y, facing: outward(building, wall) };
    }
    return found;
  }

  /** The widest wall of a building with open space in front of it. */
  frontOf(building: Building): { u: number; v: number; facing: { east: number; south: number } } | null {
    const { tile, metres } = building.block;
    const cells = 2 ** tile.z;
    const toMapPoint = (x: number, y: number) => ({ u: (tile.x + x / metres) / cells, v: (tile.y + y / metres) / cells });
    let best: { score: number; u: number; v: number; facing: { east: number; south: number } } | null = null;
    for (const wall of facades(building)) {
      const [x, y] = [(wall.ax + wall.bx) / 2, (wall.ay + wall.by) / 2];
      const width = Math.hypot(wall.bx - wall.ax, wall.by - wall.ay);
      const facing = outward(building, { x, y, ax: wall.ax, ay: wall.ay, bx: wall.bx, by: wall.by });
      let open = 0;
      for (const reach of [1, 3, 5, 8, 12]) {
        const at = toMapPoint(x + facing.east * reach, y + facing.south * reach);
        if (this.at(at.u, at.v)) break;
        open = reach;
      }
      const score = open * Math.min(width, 15);
      if (open >= 3 && score > (best?.score ?? 0)) best = { score, ...toMapPoint(x, y), facing };
    }
    return best;
  }
}

/** Straight stretches of outline, joining pieces that carry on in nearly the same direction. */
export function facades(building: Building): { ax: number; ay: number; bx: number; by: number }[] {
  const found: { ax: number; ay: number; bx: number; by: number }[] = [];
  for (const ring of building.rings) {
    const count = ring.length / 2;
    const point = (i: number) => ({ x: ring[(i % count) * 2]!, y: ring[(i % count) * 2 + 1]! });
    const heading = (i: number) => {
      const [a, b] = [point(i), point(i + 1)];
      return Math.atan2(b.y - a.y, b.x - a.x);
    };
    const bends = (i: number) => Math.abs(Math.sin(heading(i) - heading(i + count - 1))) > 0.08 || Math.cos(heading(i) - heading(i + count - 1)) < 0;
    let start = 0;
    while (start < count && !bends(start)) start++;
    if (start === count) start = 0;
    for (let i = start; i < start + count; ) {
      let j = i + 1;
      while (j < start + count && !bends(j)) j++;
      const [a, b] = [point(i), point(j)];
      found.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
      i = j;
    }
  }
  return found;
}

function localPoint({ tile, metres }: Block, u: number, v: number): { x: number; y: number } {
  const cells = 2 ** tile.z;
  return { x: (u * cells - tile.x) * metres, y: (v * cells - tile.y) * metres };
}

function eachSegment(building: Building, visit: (ax: number, ay: number, bx: number, by: number) => void): void {
  for (const ring of building.rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) visit(ring[j]!, ring[j + 1]!, ring[i]!, ring[i + 1]!);
  }
}

function isInside(building: Building, x: number, y: number): boolean {
  const { minX, minY, maxX, maxY } = building.bounds;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;
  let inside = false;
  eachSegment(building, (ax, ay, bx, by) => {
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
}

function nearestOnSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number): { x: number; y: number } {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return { x: ax + dx * t, y: ay + dy * t };
}

interface WallPoint {
  x: number;
  y: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function nearestOnOutline(building: Building, x: number, y: number): WallPoint & { distance: number } {
  let best = { x, y, ax: 0, ay: 0, bx: 0, by: 0, distance: Infinity };
  eachSegment(building, (ax, ay, bx, by) => {
    const q = nearestOnSegment(x, y, ax, ay, bx, by);
    const distance = Math.hypot(q.x - x, q.y - y);
    if (distance < best.distance) best = { ...q, ax, ay, bx, by, distance };
  });
  return best;
}

/** Metres above sea level of the lowest part of a building that can be bumped into. */
const undersideOf = ({ base, raised }: Building): number => (raised > 0 ? base + raised : -Infinity);

/** The side of a wall that is not inside its own building. */
function outward(building: Building, { x, y, ax, ay, bx, by }: WallPoint): { east: number; south: number } {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [(by - ay) / length, (ax - bx) / length];
  const side = isInside(building, x + nx * 0.1, y + ny * 0.1) ? -1 : 1;
  return { east: nx * side, south: ny * side };
}

/** Metres above sea level of a building's roof over a place, or null in a gap between roof faces. */
function roofHeight(building: Building, u: number, v: number): number | null {
  const { block } = building;
  const cells = 2 ** block.tile.z;
  const [x, y] = [u * cells - block.tile.x, v * cells - block.tile.y];
  let best: number | null = null;
  for (let t = building.triangles[0]; t < building.triangles[1]; t++) {
    const [a, b, c] = [block.triangles[t * 3]!, block.triangles[t * 3 + 1]!, block.triangles[t * 3 + 2]!];
    const [ax, ay] = [block.corners[a * 2]!, block.corners[a * 2 + 1]!];
    const [e1x, e1y] = [block.corners[b * 2]! - ax, block.corners[b * 2 + 1]! - ay];
    const [e2x, e2y] = [block.corners[c * 2]! - ax, block.corners[c * 2 + 1]! - ay];
    const area = e1x * e2y - e2x * e1y;
    if (area === 0) continue;
    const s = ((x - ax) * e2y - e2x * (y - ay)) / area;
    const w = (e1x * (y - ay) - (x - ax) * e1y) / area;
    if (s < -1e-3 || w < -1e-3 || s + w > 1.001) continue;
    const height = building.base + block.heights[a]! + s * (block.heights[b]! - block.heights[a]!) + w * (block.heights[c]! - block.heights[a]!);
    if (best === null || height > best) best = height;
  }
  return best;
}

/** Fetch and unzip a building file. */
export async function loadBuildingFile(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`No buildings at ${url}: ${response.status}`);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

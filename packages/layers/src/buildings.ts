import { fromMap, idOf, metresPerMap, type Tile } from './mercator';

/** One file covers a map tile of this level. */
export const FILE_LEVEL = 14;
/** Buildings are drawn in blocks this size, about 350 m across. */
export const BLOCK_LEVEL = 16;
/** Buildings are looked up by place in cells this size, about 23 m across. */
const CELL_LEVEL = 20;
const CELLS_PER_BLOCK = 2 ** (CELL_LEVEL - BLOCK_LEVEL);
/** Buildings farther than this do not matter to whoever is walking or flying. */
const MAX_REACH = 150;

/** What a building is used for, as far as that shows from outside. */
export const KINDS = ['other', 'house', 'flats', 'garage', 'shop', 'office', 'industry', 'school', 'church', 'farm', 'greenhouse', 'public'] as const;
export type Kind = (typeof KINDS)[number];
/** The shapes of roofs that Overture tells apart, and the first for where it says nothing. */
export const ROOFS = ['', 'flat', 'gabled', 'hipped', 'half_hipped', 'pyramidal', 'skillion', 'saltbox', 'gambrel', 'mansard', 'dome', 'round', 'onion'] as const;
export type RoofShape = (typeof ROOFS)[number];
/** What walls and roofs are made of, in as many groups as can be told apart by eye. */
export const MATERIALS = ['', 'plaster', 'brick', 'boards', 'concrete', 'metal', 'stone', 'glass', 'tiles', 'slate', 'gravel', 'grass', 'copper'] as const;
export type Material = (typeof MATERIALS)[number];

/** A side of an outline: open, against the building next door, or where a very large building was cut in pieces. */
export const SIDE = { open: 0, party: 1, cut: 2 } as const;

/** Everything that the map says about one building. Whatever it does not say is 0, '' or null. */
export interface Plan {
  /**
   * Outlines in map units from the block's north-west corner, x east and y south.
   * Seen from above, the first runs anticlockwise and holes run clockwise.
   */
  rings: Float32Array[];
  /** What each side is, from a corner to the next, through all rings. */
  sides: Uint8Array;
  /** Whether this block draws it. A building on a boundary is in several blocks, for the sake of the photos on its roof, and is owned by just one. */
  owned: boolean;
  /** A piece of a very large one, which can only have a flat roof. */
  piece: boolean;
  /** Always the same for the same building, whichever map tile it was read from. */
  seed: number;
  /** The same number for all parts of one building, which look alike. */
  family: number;
  name: string;
  kind: Kind;
  /** Metres from the ground to its highest point, a guess if `estimated`. */
  height: number;
  /** Metres from the ground to its eaves, if the height was worked out from how many floors it has or may have. Then the rest is only room for a roof. */
  eaves: number;
  /** Nobody has measured its height. */
  estimated: boolean;
  /** How many floors it has, and whether that is `counted` or a guess too. 0 if only its height is known. */
  floors: number;
  counted: boolean;
  /** Metres from the ground to its underside: 0 for nearly all. */
  raised: number;
  roof: { shape: RoofShape; height: number; /** Degrees clockwise from north that a lean-to slopes down to. */ towards: number | null; across: boolean | null; colour: number | null; material: Material };
  wall: { colour: number | null; material: Material };
}

/** The buildings around one level 16 tile, as they come from the map. */
export interface PackedBlock {
  tile: Tile;
  /** Map units from one side of the block to the other. */
  size: number;
  plans: Plan[];
}

/** What is known of a building's roof, and from where. */
export interface RoofKnown {
  shape: Exclude<RoofShape, ''>;
  from: 'map' | 'photo' | 'guess';
}

/** The buildings around one level 16 tile, on the ground. */
export interface Block {
  tile: Tile;
  /** Metres for one whole tile. */
  metres: number;
  buildings: Building[];
  /** Corners of the roofs: where each is as fractions of the block, y pointing south, and metres above `base`. `index` says which three make up each triangle. Null until they are worked out. */
  roofs: { place: Float32Array; rise: Float32Array; index: Uint16Array | Uint32Array } | null;
}

export interface Building {
  block: Block;
  owned: boolean;
  /** What the map says, if it is on a map. */
  plan?: Plan;
  /** Metres from the ground to its underside: 0 for nearly all. */
  raised: number;
  name: string;
  /** Metres above sea level of the ground it stands on. */
  base: number;
  /** Metres above sea level of the lowest ground around it. */
  foot: number;
  /** Metres above sea level of its highest point. */
  top: number;
  /** From where to where the index of the block's roofs is about it. */
  roof: [number, number];
  /** What its roof turned out to be, once that is worked out. */
  known?: RoofKnown;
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

/** A block with nothing in it. */
export function emptyBlock(tile: Tile): Block {
  const cells = 2 ** tile.z;
  return { tile, metres: metresPerMap(fromMap(0.5, (tile.y + 0.5) / cells).latitude) / cells, buildings: [], roofs: null };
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
    const [s, t] = [across - k, down - j];
    const i = j * row + k;
    return (samples[i]! * (1 - s) + samples[i + 1]! * s) * (1 - t) + (samples[i + row]! * (1 - s) + samples[i + row + 1]! * s) * t;
  };
}

/** Puts the buildings of a block on the ground. `groundAt` gives the terrain that they stand on. */
export function placeBlock({ tile, size, plans }: PackedBlock, groundAt: (u: number, v: number) => number): Block {
  const block = emptyBlock(tile);
  const cells = 2 ** tile.z;
  const inside = groundGrid(tile, groundAt);
  const outside = (x: number, y: number) => groundAt((tile.x + x) / cells, (tile.y + y) / cells);
  const unit = block.metres / size;

  for (const plan of plans) {
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0, ring = plan.rings[0]!; i < ring.length; i += 2) {
      minX = Math.min(minX, ring[i]!);
      maxX = Math.max(maxX, ring[i]!);
      minY = Math.min(minY, ring[i + 1]!);
      maxY = Math.max(maxY, ring[i + 1]!);
    }
    // One on the boundary is asked about in the same way from both sides of it.
    const ground = minX < 0 || minY < 0 || maxX > size || maxY > size ? outside : inside;
    let [sum, foot, corners] = [0, Infinity, 0];
    for (const ring of plan.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const height = ground(ring[i]! / size, ring[i + 1]! / size);
        sum += height;
        foot = Math.min(foot, height);
        corners++;
      }
    }
    const base = sum / corners;
    block.buildings.push({
      block,
      owned: plan.owned,
      plan,
      raised: plan.raised,
      name: plan.name,
      base,
      foot,
      top: base + plan.height,
      roof: [0, 0],
      rings: plan.rings.map((ring) => ring.map((value) => value * unit)),
      bounds: { minX: minX * unit, minY: minY * unit, maxX: maxX * unit, maxY: maxY * unit },
    });
  }
  return block;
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

  /** The same, but as if every roof were flat at its highest point, apart from that of one building. */
  topAt(u: number, v: number, except: Building | null): number | null {
    return this.over(u, v).reduce<number | null>((best, { building, roof }) => Math.max(best ?? -Infinity, building === except ? roof : building.top), null);
  }

  /** Whether a point is inside a building, or on its roof. */
  contains({ u, v, height }: MapPoint): boolean {
    return this.over(u, v).some(({ building, roof }) => height <= roof && height >= undersideOf(building));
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
      const { minX, minY, maxX, maxY } = building.bounds;
      if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY && isInside(building, p.x, p.y)) found.push({ building, roof: roofHeight(building, u, v) ?? building.top });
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
  if (!block.roofs) return null;
  const { place, rise, index } = block.roofs;
  for (let i = building.roof[0]; i < building.roof[1]; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [ax, ay] = [place[a * 2]!, place[a * 2 + 1]!];
    const [e1x, e1y] = [place[b * 2]! - ax, place[b * 2 + 1]! - ay];
    const [e2x, e2y] = [place[c * 2]! - ax, place[c * 2 + 1]! - ay];
    const area = e1x * e2y - e2x * e1y;
    if (area === 0) continue;
    const s = ((x - ax) * e2y - e2x * (y - ay)) / area;
    const w = (e1x * (y - ay) - (x - ax) * e1y) / area;
    if (s < -1e-3 || w < -1e-3 || s + w > 1.001) continue;
    const height = building.base + rise[a]! + s * (rise[b]! - rise[a]!) + w * (rise[c]! - rise[a]!);
    if (best === null || height > best) best = height;
  }
  return best;
}

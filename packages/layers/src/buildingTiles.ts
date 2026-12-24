import { ShapeUtils, Vector2 } from 'three';
import { BLOCK_LEVEL, FILE_LEVEL, writeFile, type PackedBuilding } from './buildings';
import { tileMetres, type Tile } from './mercator';
import { readVectorTile, type VectorShape } from './vectorTile';

/** Metres for one floor, where only their number is known. */
const FLOOR = 3.2;
/** Anything smaller than this is a shed or a shelter. In square metres. */
const SMALLEST = 12;
/** Buildings of unknown height take after similar ones in squares this size, in metres. */
const NEIGHBOURHOOD = 150;
/** Taller than anything ever built, so a mistake. */
const TALLEST = 850;
const BLOCKS = 2 ** (BLOCK_LEVEL - FILE_LEVEL);

type Ring = number[];

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Outline {
  /** The first is the outside. Corners in the units of the tile, y pointing south. */
  rings: Ring[];
  box: Box;
  /** Square metres. */
  area: number;
  /** Metres, or 0 where nobody has said. */
  height: number;
  /** The height is worked out from the number of floors. */
  counted: boolean;
  /** Metres from the ground to its underside. */
  raised: number;
  name: string;
}

/**
 * Turns a map tile of Overture's buildings into a building file, by the same
 * rules as pipeline/lithuania.py.
 *
 * A tile holds what is in its square and a narrow strip around it. A building on
 * the edge is therefore in two tiles, and may be cut off in one of them or both.
 * Each tile works out by itself who draws it, in a way that the other agrees with.
 */
export function packTile(bytes: ArrayBuffer, tile: Tile): ArrayBuffer {
  const layers = readVectorTile(bytes, ['building', 'building_part']);
  const extent = layers.get('building')?.extent ?? 4096;
  const unit = tileMetres(tile) / extent;
  /** How far shapes reach beyond the tile. */
  const strip = extent / 64;
  const outlines = readOutlines(layers.get('building')?.shapes ?? [], layers.get('building_part')?.shapes ?? [], unit, (box) => !sees(box, 0, 0));

  /** Whether the tile this many places over holds the whole building, as far as can be told from here. */
  function sees({ minX, minY, maxX, maxY }: Box, column: number, row: number): boolean {
    const within = (low: number, high: number, away: number) => (away <= 0 ? high < (away + 1) * extent + strip : true) && (away >= 0 ? low > away * extent - strip : true);
    return within(minX, maxX, column) && within(minY, maxY, row);
  }
  const crosses = ({ minX, minY, maxX, maxY }: Box) => minX < 0 || minY < 0 || maxX > extent || maxY > extent;

  const heights = guessHeights(outlines, unit, (outline) => (sees(outline.box, 0, 0) ? (crosses(outline.box) ? 'alone' : 'neighbours') : 'large'));

  const size = extent / BLOCKS;
  const blocks = new Map<number, PackedBuilding[]>();
  outlines.forEach((outline, i) => {
    const { box, raised, name } = outline;
    const height = heights[i]!;
    const add = (column: number, row: number, rings: Ring[], walls: 'all' | 'uncut' | 'none') => {
      const building = pack(rings, { height, raised: raised < height ? raised : 0, name, estimated: outline.height === 0 || outline.counted }, walls, column, row, size);
      if (!building) return;
      const list = blocks.get(row * BLOCKS + column);
      if (list) list.push(building);
      else blocks.set(row * BLOCKS + column, [building]);
    };
    /** Every block of this tile that the building reaches into. */
    const eachBlock = (visit: (column: number, row: number) => void) => {
      const last = BLOCKS - 1;
      for (let row = Math.max(0, Math.floor(box.minY / size)); row <= Math.min(last, Math.floor(box.maxY / size)); row++) {
        for (let column = Math.max(0, Math.floor(box.minX / size)); column <= Math.min(last, Math.floor(box.maxX / size)); column++) visit(column, row);
      }
    };
    /** Places in a file reach half a block beyond it. */
    const around = (column: number, row: number): Box => grown(column, row, size / 2 - 1, size);

    const here = sees(box, 0, 0);
    const [x, y] = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
    const middleHere = x >= 0 && y >= 0 && x < extent && y < extent;
    if (here && !middleHere) {
      // The tile next door draws it. This one only lays its own photo over its part of the roof.
      eachBlock((column, row) => add(column, row, clip(outline.rings, around(column, row)), 'none'));
      return;
    }
    if (!here && [-1, 0, 1].some((row) => [-1, 0, 1].some((column) => sees(box, column, row)))) {
      eachBlock((column, row) => add(column, row, clip(outline.rings, around(column, row)), 'none'));
      return;
    }
    const home = { column: Math.floor(x / size), row: Math.floor(y / size) };
    if (here && fits(box, around(home.column, home.row))) {
      eachBlock((column, row) => {
        if (column === home.column && row === home.row) add(column, row, outline.rings, 'all');
        else if (Math.abs(column - home.column) <= 1 && Math.abs(row - home.row) <= 1) add(column, row, clip(outline.rings, around(column, row)), 'none');
      });
      return;
    }
    // Too large for one block, or for any one tile: each block gets its own piece.
    eachBlock((column, row) => {
      const piece = grown(column, row, 0, size);
      if (here) {
        // The strip belongs to nobody else.
        if (column === 0) piece.minX -= strip;
        if (row === 0) piece.minY -= strip;
        if (column === BLOCKS - 1) piece.maxX += strip;
        if (row === BLOCKS - 1) piece.maxY += strip;
      }
      add(column, row, clip(outline.rings, piece), 'uncut');
    });
  });

  const first = { x: tile.x * BLOCKS, y: tile.y * BLOCKS };
  return writeFile([...blocks].map(([at, buildings]) => ({ tile: { z: BLOCK_LEVEL, x: first.x + (at % BLOCKS), y: first.y + Math.floor(at / BLOCKS) }, buildings })));

  /** One building, or a piece of one, for the block at a column and row. */
  function pack(rings: Ring[], about: Pick<PackedBuilding, 'height' | 'raised' | 'name' | 'estimated'>, walls: 'all' | 'uncut' | 'none', column: number, row: number, size: number): PackedBuilding | null {
    const kept = rings.filter((ring) => ring.length >= 6);
    if (kept.length === 0 || kept[0] !== rings[0]) return null;
    const points = kept.map((ring) => {
      const out: Vector2[] = [];
      for (let i = 0; i < ring.length; i += 2) out.push(new Vector2(ring[i], ring[i + 1]));
      return out;
    });
    const triangles: number[] = [];
    const all = points.flat();
    for (const [a, b, c] of ShapeUtils.triangulateShape(points[0]!, points.slice(1)) as [number, number, number][]) {
      const area = cross(all[a!]!, all[b!]!, all[c!]!);
      // Anticlockwise from above, which is the other way round where y points south.
      if (area !== 0) triangles.push(a!, ...(area < 0 ? [b!, c!] : [c!, b!]));
    }
    if (triangles.length === 0) return null;
    const edges: number[] = [];
    if (walls !== 'none') {
      const edge = grown(column, row, 0, size);
      const cut = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        (a.x === b.x && (a.x === edge.minX || a.x === edge.maxX)) || (a.y === b.y && (a.y === edge.minY || a.y === edge.maxY));
      let from = 0;
      for (const ring of points) {
        ring.forEach((a, i) => {
          const next = (i + 1) % ring.length;
          if (walls === 'all' || !cut(a, ring[next]!)) edges.push(from + i, from + next);
        });
        from += ring.length;
      }
    }
    const place = (value: number, at: number) => value / size - at;
    return {
      ...about,
      owned: walls !== 'none',
      rings: points.map((ring) => ring.flatMap(({ x, y }) => [place(x, column), place(y, row)])),
      triangles,
      edges,
    };
  }
}

const grown = (column: number, row: number, by: number, size: number): Box => ({
  minX: column * size - by,
  minY: row * size - by,
  maxX: (column + 1) * size + by,
  maxY: (row + 1) * size + by,
});

const fits = (inner: Box, outer: Box): boolean => inner.minX >= outer.minX && inner.minY >= outer.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY;

const cross = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);

/** Twice the area of a ring, positive if it runs clockwise as seen from above. */
function turn(ring: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!;
  return sum;
}

function readOutlines(wholes: VectorShape[], parts: VectorShape[], unit: number, isCut: (box: Box) => boolean): Outline[] {
  const names = new Map(wholes.map(({ properties }) => [properties.id, properties['@name']]));
  const withParts = new Set(parts.map(({ properties }) => properties.building_id));
  const found: Outline[] = [];
  const add = ({ properties, rings }: VectorShape, name: unknown, skip: (box: Box) => boolean) => {
    if (properties.is_underground === true) return;
    const number = (key: string) => (typeof properties[key] === 'number' ? (properties[key] as number) : 0);
    const height = number('height') || number('num_floors') * FLOOR;
    const about = {
      height: height > 0 && height < TALLEST ? height : 0,
      counted: number('height') === 0,
      raised: Math.max(0, number('min_height') || number('min_floor') * FLOOR),
      name: typeof name === 'string' ? name : '',
    };
    for (const polygon of polygons(rings)) {
      const box = boxOf(polygon[0]!);
      const area = (Math.abs(polygon.reduce((sum, ring) => sum + turn(ring), 0)) / 2) * unit ** 2;
      if (area > SMALLEST && !skip(box)) found.push({ ...about, rings: polygon, box, area });
    }
  };
  // Parts replace the whole. If it is cut off here, its parts may be out of sight.
  for (const shape of wholes) {
    const { id, has_parts: hasParts } = shape.properties;
    add(shape, shape.properties['@name'], (box) => hasParts === true && (withParts.has(id!) || isCut(box)));
  }
  for (const shape of parts) add(shape, shape.properties['@name'] ?? names.get(shape.properties.building_id!), () => false);
  return found;
}

/** Splits rings into polygons: each outside with the holes that follow it, turned so that walls face outwards. */
function polygons(rings: Int32Array[]): Ring[][] {
  const found: Ring[][] = [];
  for (const ring of rings) {
    const area = turn(ring);
    if (area === 0) continue;
    const corners: Ring = [];
    // From the last corner to the first. The same corner twice in a row would make a wall without a direction.
    for (let i = ring.length - 2; i >= 0; i -= 2) if (ring[i] !== corners.at(-2) || ring[i + 1] !== corners.at(-1)) corners.push(ring[i]!, ring[i + 1]!);
    while (corners.length > 2 && corners[0] === corners.at(-2) && corners[1] === corners.at(-1)) corners.length -= 2;
    if (corners.length < 6) continue;
    if (area > 0) found.push([corners]);
    else found.at(-1)?.push(corners);
  }
  return found;
}

function boxOf(ring: Ring): Box {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < ring.length; i += 2) {
    box.minX = Math.min(box.minX, ring[i]!);
    box.maxX = Math.max(box.maxX, ring[i]!);
    box.minY = Math.min(box.minY, ring[i + 1]!);
    box.maxY = Math.max(box.maxY, ring[i + 1]!);
  }
  return box;
}

/**
 * Heights in metres, with gaps filled from the nearest buildings of similar
 * size, or failing that from size alone. The tile next door knows other
 * neighbours, so a building on the edge goes by its size, for both to agree.
 */
function guessHeights(outlines: Outline[], unit: number, basisFor: (outline: Outline) => 'neighbours' | 'alone' | 'large'): number[] {
  const step = NEIGHBOURHOOD / unit;
  const cellOf = ({ box }: Outline) => [Math.floor((box.minX + box.maxX) / 2 / step), Math.floor((box.minY + box.maxY) / 2 / step)] as const;
  const known = new Map<string, Outline[]>();
  for (const outline of outlines) {
    if (outline.height === 0) continue;
    const key = cellOf(outline).join();
    const list = known.get(key);
    if (list) list.push(outline);
    else known.set(key, [outline]);
  }
  return outlines.map((outline) => {
    if (outline.height > 0) return outline.height;
    const { area } = outline;
    const basis = basisFor(outline);
    if (basis === 'large') return 9.6;
    if (basis === 'neighbours') {
      const [x, y] = cellOf(outline);
      const near: number[] = [];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const other of known.get([x + dx, y + dy].join()) ?? []) if (other.area > area / 2 && other.area < area * 2) near.push(other.height);
        }
      }
      if (near.length >= 3) {
        near.sort((a, b) => a - b);
        const middle = near.length >> 1;
        return near.length % 2 ? near[middle]! : (near[middle - 1]! + near[middle]!) / 2;
      }
    }
    return area < 60 ? 3.2 : area < 300 ? 6.5 : 9.6;
  });
}

/** The part of a polygon inside a box. */
function clip(rings: Ring[], box: Box): Ring[] {
  if (fits(boxOf(rings[0]!), box)) return rings;
  return rings.map((ring) => {
    let out = cutAt(ring, 0, box.minX, 1);
    out = cutAt(out, 0, box.maxX, -1);
    out = cutAt(out, 1, box.minY, 1);
    return cutAt(out, 1, box.maxY, -1);
  });
}

/** Keeps the side of a line where `axis` is greater than `at`, or less if `side` is -1. */
function cutAt(ring: Ring, axis: 0 | 1, at: number, side: 1 | -1): Ring {
  const out: Ring = [];
  const push = (x: number, y: number) => {
    if (x !== out.at(-2) || y !== out.at(-1)) out.push(x, y);
  };
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [before, here] = [(ring[j + axis]! - at) * side, (ring[i + axis]! - at) * side];
    if (before < 0 !== here < 0) {
      const share = before / (before - here);
      const other = ring[j + 1 - axis]! + (ring[i + 1 - axis]! - ring[j + 1 - axis]!) * share;
      if (axis === 0) push(at, other);
      else push(other, at);
    }
    if (here >= 0) push(ring[i]!, ring[i + 1]!);
  }
  while (out.length > 2 && out[0] === out.at(-2) && out[1] === out.at(-1)) out.length -= 2;
  return out;
}

import { BLOCK_LEVEL, FILE_LEVEL, SIDE, type Kind, type Material, type PackedBlock, type Plan, type RoofShape, ROOFS } from './buildings';
import { fromMap, tileMetres, type Tile } from './mercator';
import { pitchedChance, regionAt, type Region } from './regions';
import { readVectorTile, type VectorShape } from './vectorTile';

/** Anything smaller than this is a shelter or a transformer. In square metres. */
const SMALLEST = 12;
/** Buildings of unknown height take after similar ones in squares this size, in metres. */
const NEIGHBOURHOOD = 150;
/** Taller than anything ever built, so a mistake. */
const TALLEST = 850;
const BLOCKS = 2 ** (BLOCK_LEVEL - FILE_LEVEL);
/** A wall with another building this close in front of it, in metres, has no windows. */
const PARTY = 0.7;
/** If its parts stand on more than this share of a building, nothing else is drawn of it. Where some of them begin higher up, less will do. */
const MOST_OF_IT = 0.85;
const NEXT_TO_NOTHING = 0.1;
/** Otherwise the rest is drawn too, smaller by so many metres, so that no two walls are in the same place. */
const INSET = 0.12;

/** Metres from one floor to the next. */
export const STOREY: Record<Kind, number> = {
  other: 3.1, house: 2.9, flats: 2.95, garage: 2.7, shop: 4.6, office: 3.6, industry: 7, school: 3.6, church: 9, farm: 4, greenhouse: 3, public: 4,
};
/** From the ground to the first floor. */
export const PLINTH = 0.35;
/** The roof of a house is hardly ever higher than this, in metres. */
export const HIGHEST_ROOF = 6;

const KIND_OF = Object.fromEntries(
  Object.entries({
    house: 'house detached semidetached_house terrace bungalow cabin villa farm farmhouse static_caravan houseboat hut trullo ger stilt_house',
    flats: 'apartments dormitory hotel',
    garage: 'garage garages carport shed outbuilding boathouse allotment_house guardhouse kiosk toilets service transformer_tower bunker',
    shop: 'retail supermarket shop',
    office: 'office commercial',
    industry: 'industrial warehouse manufacture factory hangar storage_tank digester parking depot',
    school: 'school university college kindergarten library hospital education medical',
    church: 'church cathedral chapel temple mosque synagogue shrine presbytery religious',
    farm: 'barn stable cowshed sty farm_auxiliary slurry_tank silo agricultural',
    greenhouse: 'greenhouse glasshouse',
    public: 'civic government public museum train_station transportation fire_station sports_hall sports_centre stadium grandstand pavilion entertainment military post_office castle fort palace monastery',
  }).flatMap(([kind, words]) => words.split(' ').map((word) => [word, kind])),
) as Partial<Record<string, Kind>>;

const MATERIAL_OF: Partial<Record<string, Material>> = {
  brick: 'brick', cement_block: 'concrete', concrete: 'concrete', plaster: 'plaster', clay: 'plaster', stone: 'stone', wood: 'boards', timber_framing: 'plaster', metal: 'metal', glass: 'glass', plastic: 'metal',
  roof_tiles: 'tiles', slate: 'slate', eternit: 'slate', shingle: 'slate', tar_paper: 'gravel', gravel: 'gravel', grass: 'grass', thatch: 'grass', copper: 'copper', solar_panels: 'glass',
};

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
  /** Metres from side to side, taking it for a rectangle. */
  width: number;
  kind: Kind;
  /** Metres to its highest point, or 0 where nobody has said. */
  height: number;
  /** How many floors, or 0 where nobody has said. */
  floors: number;
  about: Pick<Plan, 'raised' | 'name' | 'roof' | 'wall'>;
  /** Whether it is a part of a building with others of another height around it. */
  part: boolean;
  seed: number;
  family: number;
  sides: Uint8Array;
}

/** A number from 0 to 1 for the building with a seed, another one for each `n`. */
export function luckOf(seed: number, n: number): number {
  let t = Math.imul(seed ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/**
 * Turns a map tile of Overture's buildings into blocks.
 *
 * A tile holds what is in its square and a narrow strip around it. A building on
 * the edge is therefore in two tiles, and may be cut off in one of them or both.
 * Each tile works out by itself who draws it, in a way that the other agrees with.
 */
export function packTile(bytes: ArrayBuffer, tile: Tile): PackedBlock[] {
  const layers = readVectorTile(bytes, ['building', 'building_part']);
  const extent = layers.get('building')?.extent ?? 4096;
  const unit = tileMetres(tile) / extent;
  /** How far shapes reach beyond the tile. */
  const strip = extent / 64;
  const cells = 2 ** tile.z;
  const region = regionAt(fromMap((tile.x + 0.5) / cells, (tile.y + 0.5) / cells));
  const outlines = readOutlines(layers.get('building')?.shapes ?? [], layers.get('building_part')?.shapes ?? [], unit, { x: tile.x * extent, y: tile.y * extent }, (box) => !sees(box, 0, 0));
  markParties(outlines, unit);

  /** Whether the tile this many places over holds the whole building, as far as can be told from here. */
  function sees({ minX, minY, maxX, maxY }: Box, column: number, row: number): boolean {
    const within = (low: number, high: number, away: number) => (away <= 0 ? high < (away + 1) * extent + strip : true) && (away >= 0 ? low > away * extent - strip : true);
    return within(minX, maxX, column) && within(minY, maxY, row);
  }
  const crosses = ({ minX, minY, maxX, maxY }: Box) => minX < 0 || minY < 0 || maxX > extent || maxY > extent;
  /** Whether every tile that it reaches into holds all of it, so that all of them can work out the same roof. */
  const known = (box: Box) => {
    for (let row = box.minY < 0 ? -1 : 0; row <= (box.maxY > extent ? 1 : 0); row++) for (let column = box.minX < 0 ? -1 : 0; column <= (box.maxX > extent ? 1 : 0); column++) if (!sees(box, column, row)) return false;
    return true;
  };

  const heights = guessHeights(outlines, region, unit, ({ box }) => sees(box, 0, 0) && !crosses(box));

  const size = extent / BLOCKS;
  const blocks = new Map<number, Plan[]>();
  outlines.forEach((outline, i) => {
    const { box, about, seed, family } = outline;
    const { kind, floors, eaves, height } = heights[i]!;
    const flat = !known(box);
    const add = (column: number, row: number, { rings, sides }: Pick<Outline, 'rings' | 'sides'>, owned: boolean, piece = flat) => {
      if (rings.length === 0) return;
      const plan: Plan = {
        ...about, seed, family, kind, floors, eaves, height, piece, owned, sides,
        raised: about.raised < height ? about.raised : 0,
        estimated: outline.height === 0,
        counted: outline.floors > 0,
        rings: rings.map((ring) => Float32Array.from(ring, (value, n) => value - (n % 2 ? row : column) * size)),
      };
      const list = blocks.get(row * BLOCKS + column);
      if (list) list.push(plan);
      else blocks.set(row * BLOCKS + column, [plan]);
    };
    /** Every block of this tile that the building reaches into. */
    const eachBlock = (visit: (column: number, row: number) => void) => {
      const last = BLOCKS - 1;
      for (let row = Math.max(0, Math.floor(box.minY / size)); row <= Math.min(last, Math.floor(box.maxY / size)); row++) {
        for (let column = Math.max(0, Math.floor(box.minX / size)); column <= Math.min(last, Math.floor(box.maxX / size)); column++) visit(column, row);
      }
    };
    /** A building stays whole if it reaches at most half a block beyond its own. */
    const around = (column: number, row: number): Box => grown(column, row, size / 2 - 1, size);

    const here = sees(box, 0, 0);
    const [x, y] = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
    const middleHere = x >= 0 && y >= 0 && x < extent && y < extent;
    if ((here && !middleHere) || (!here && [-1, 0, 1].some((row) => [-1, 0, 1].some((column) => sees(box, column, row))))) {
      // The tile next door draws it. This one only lays its own photo over its part of the roof.
      eachBlock((column, row) => add(column, row, outline, false));
      return;
    }
    const home = { column: Math.floor(x / size), row: Math.floor(y / size) };
    if (here && fits(box, around(home.column, home.row))) {
      eachBlock((column, row) => {
        if (Math.abs(column - home.column) <= 1 && Math.abs(row - home.row) <= 1) add(column, row, outline, column === home.column && row === home.row);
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
      add(column, row, clip(outline.rings, piece, grown(column, row, 0, size)), true, true);
    });
  });

  const first = { x: tile.x * BLOCKS, y: tile.y * BLOCKS };
  return [...blocks].map(([at, plans]) => ({ tile: { z: BLOCK_LEVEL, x: first.x + (at % BLOCKS), y: first.y + Math.floor(at / BLOCKS) }, size, plans }));
}

const grown = (column: number, row: number, by: number, size: number): Box => ({
  minX: column * size - by,
  minY: row * size - by,
  maxX: (column + 1) * size + by,
  maxY: (row + 1) * size + by,
});

const fits = (inner: Box, outer: Box): boolean => inner.minX >= outer.minX && inner.minY >= outer.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY;

/** Twice the area of a ring, positive if it runs clockwise as seen from above. */
function turn(ring: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!;
  return sum;
}

const COLOUR = /^#[0-9a-f]{6}$/i;

function readOutlines(wholes: VectorShape[], parts: VectorShape[], unit: number, origin: { x: number; y: number }, isCut: (box: Box) => boolean): Outline[] {
  const withParts = new Map<unknown, VectorShape[]>();
  for (const part of parts) {
    const list = withParts.get(part.properties.building_id);
    if (list) list.push(part);
    else withParts.set(part.properties.building_id, [part]);
  }
  const areaOf = ({ rings }: VectorShape) => Math.abs(rings.reduce((sum, ring) => sum + turn(ring), 0));

  /**
   * What is left to draw of a building that has parts, or undefined if they make up all of it. Many
   * maps only have the towers and domes as parts, which would hang in the air without the rest.
   */
  function bodyOf(whole: VectorShape, own: VectorShape[]): VectorShape | undefined {
    const number = (shape: VectorShape, key: string) => (typeof shape.properties[key] === 'number' ? (shape.properties[key] as number) : 0);
    const foot = (part: VectorShape) => number(part, 'min_height') || number(part, 'min_floor') * STOREY.other;
    const standing = own.filter((part) => foot(part) === 0).reduce((sum, part) => sum + areaOf(part), 0);
    const lowest = Math.min(...own.map(foot).filter((metres) => metres > 0));
    // Legs may carry the rest, as under the Eiffel Tower.
    if (standing > areaOf(whole) * (lowest < Infinity ? NEXT_TO_NOTHING : MOST_OF_IT)) return undefined;
    const highest = Math.max(...own.map((part) => number(part, 'height')));
    const height = number(whole, 'height');
    // The height of the whole is often that of its highest part. What the others stand on ends where they begin.
    const known = lowest < Infinity ? lowest : height < highest || highest === 0 ? height : 0;
    const properties = { ...whole.properties, height: known, ...(lowest < Infinity ? { roof_shape: 'flat' } : {}) };
    return { properties, rings: whole.rings };
  }

  const found: Outline[] = [];
  const add = ({ properties, rings }: VectorShape, name: unknown, kind: Kind, part: boolean, skip: (box: Box) => boolean, family = '', shrink = 0) => {
    if (properties.is_underground === true) return;
    const number = (key: string) => (typeof properties[key] === 'number' ? (properties[key] as number) : 0);
    const colour = (key: string) => (COLOUR.test(String(properties[key])) ? parseInt(String(properties[key]).slice(1), 16) : null);
    const material = (key: string): Material => MATERIAL_OF[String(properties[key])] ?? '';
    const height = number('height');
    const floors = Math.min(200, Math.round(number('num_floors')));
    const shape = String(properties.roof_shape ?? '').replace('spherical', 'dome') as RoofShape;
    const across = properties.roof_orientation;
    const about: Outline['about'] = {
      raised: Math.max(0, number('min_height') || number('min_floor') * STOREY.other),
      name: typeof name === 'string' ? name : '',
      roof: {
        shape: ROOFS.includes(shape) ? shape : '',
        height: Math.max(0, number('roof_height')),
        towards: typeof properties.roof_direction === 'number' ? properties.roof_direction : null,
        across: across === undefined ? null : across === 'across',
        colour: colour('roof_color'),
        material: material('roof_material'),
      },
      wall: { colour: colour('facade_color'), material: material('facade_material') },
    };
    for (const whole of polygons(rings)) {
      const polygon = shrink ? whole.map((ring) => inset(ring, shrink)) : whole;
      const box = boxOf(polygon[0]!);
      const area = (Math.abs(polygon.reduce((sum, ring) => sum + turn(ring), 0)) / 2) * unit ** 2;
      if (area <= SMALLEST || skip(box)) continue;
      const seed = Math.imul(origin.x + box.minX, 0x9e3779b1) ^ Math.imul(origin.y + box.minY, 0x85ebca6b) ^ Math.imul(Math.round(height * 10), 0xc2b2ae35);
      const width = widthOf(area, lengthOf(polygon[0]!) * unit);
      found.push({ about, kind, height: height > 0 && height < TALLEST ? height : 0, floors, rings: polygon, box, area, width, part, seed, family: family ? hashOf(family) : seed, sides: new Uint8Array(polygon.reduce((sum, ring) => sum + ring.length / 2, 0)) });
    }
  };
  // Parts replace the whole. If it is cut off here, its parts may be out of sight.
  for (const shape of wholes) {
    const { id, has_parts: hasParts } = shape.properties;
    const own = withParts.get(id!);
    const body = own && bodyOf(shape, own);
    if (own && !body) continue;
    add(body ?? shape, shape.properties['@name'], kindOf(shape.properties), false, (box) => (hasParts === true || body !== undefined) && isCut(box), body ? String(id) : '', body ? INSET / unit : 0);
  }
  const whole = new Map(wholes.map((shape) => [shape.properties.id, shape]));
  for (const { properties, rings } of parts) {
    const id = properties.building_id!;
    const of = whole.get(id)?.properties;
    const walls: VectorShape['properties'] = !properties.facade_color && of?.facade_color ? { facade_color: of.facade_color } : {};
    add({ properties: { ...properties, ...walls }, rings }, properties['@name'] ?? of?.['@name'], of ? kindOf(of) : 'other', true, () => false, String(id));
  }
  return found;
}

/** A whole number from a text, always the same one. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash;
}

const kindOf = (properties: VectorShape['properties']): Kind => KIND_OF[String(properties.class)] ?? KIND_OF[String(properties.subtype)] ?? 'other';

function lengthOf(ring: Ring): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += Math.hypot(ring[i]! - ring[j]!, ring[i + 1]! - ring[j + 1]!);
  return sum;
}

/** The shorter side of the rectangle with this area and length around it. */
function widthOf(area: number, around: number): number {
  const rest = around ** 2 / 16 - area;
  return rest <= 0 ? Math.sqrt(area) : around / 4 - Math.sqrt(rest);
}

/** Finds the walls that stand against the building next door, which have no windows and no slope of the roof above them. */
function markParties(outlines: Outline[], unit: number): void {
  const step = 24 / unit;
  const cells = new Map<number, number[]>();
  const keyOf = (x: number, y: number) => (Math.floor(y / step) + 1000) * 65536 + Math.floor(x / step) + 1000;
  outlines.forEach(({ box }, i) => {
    for (let y = Math.floor(box.minY / step); y <= Math.floor(box.maxY / step); y++) {
      for (let x = Math.floor(box.minX / step); x <= Math.floor(box.maxX / step); x++) {
        const key = (y + 1000) * 65536 + x + 1000;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
    }
  });
  const away = PARTY / unit;
  outlines.forEach((outline, own) => {
    let side = 0;
    for (const ring of outline.rings) {
      for (let i = 0; i < ring.length; i += 2, side++) {
        const [ax, ay] = [ring[i]!, ring[i + 1]!];
        const [bx, by] = [ring[(i + 2) % ring.length]!, ring[(i + 3) % ring.length]!];
        const length = Math.hypot(bx - ax, by - ay);
        // Outwards is to the right of a side that runs anticlockwise from above, with y pointing south.
        const [ox, oy] = [(-(by - ay) / length) * away, ((bx - ax) / length) * away];
        let hits = 0;
        for (const share of [0.25, 0.5, 0.75]) {
          const [x, y] = [ax + (bx - ax) * share + ox, ay + (by - ay) * share + oy];
          const near = cells.get(keyOf(x, y));
          if (near?.some((other) => other !== own && hides(outlines[other]!, outline) && isInside(outlines[other]!.rings, x, y))) hits++;
        }
        if (hits >= 2) outline.sides[side] = SIDE.party;
      }
    }
  });
}

/** Whether a building next door is high enough to cover most of a wall. */
function hides(other: Outline, own: Outline): boolean {
  const [theirs, ours] = [other, own].map(({ height, floors }) => height || floors * STOREY.other);
  if (!theirs || !ours) return !own.part && !other.part && other.area > own.area * 0.3;
  return theirs > ours * (own.part ? 0.9 : 0.6);
}

function isInside(rings: Ring[], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ay, by] = [ring[j + 1]!, ring[i + 1]!];
      if (ay > y !== by > y && x < ((ring[i]! - ring[j]!) * (y - ay)) / (by - ay) + ring[j]!) inside = !inside;
    }
  }
  return inside;
}

/** Moves every side of a ring inwards. */
function inset(ring: Ring, by: number): Ring {
  const count = ring.length;
  const inwards = (i: number): [number, number] => {
    const [dx, dy] = [ring[(i + 2) % count]! - ring[i % count]!, ring[(i + 3) % count]! - ring[(i + 1) % count]!];
    const length = Math.hypot(dx, dy) || 1;
    return [dy / length, -dx / length];
  };
  return ring.map((_, n) => {
    const i = n - (n % 2);
    const [[ax, ay], [bx, bY]] = [inwards(i + count - 2), inwards(i)];
    const share = by / Math.max(0.3, 1 + ax * bx + ay * bY);
    return n % 2 ? ring[n]! + (ay + bY) * share : ring[n]! + (ax + bx) * share;
  });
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

/** The least that a pitched roof adds to walls of a known height, or 0 if there is none here. */
const roofOver = (region: Region, { width }: Outline): number => Math.min(HIGHEST_ROOF, (region.slope[1] * width) / 2);

/**
 * How high each building is and what it is used for, with gaps filled from the nearest
 * buildings of similar size, or failing that from what is usual for its kind. The tile next
 * door knows other neighbours, so a building on the edge goes without them, for both to agree.
 */
function guessHeights(outlines: Outline[], region: Region, unit: number, knowsNeighbours: (outline: Outline) => boolean): Pick<Plan, 'kind' | 'floors' | 'eaves' | 'height'>[] {
  const step = NEIGHBOURHOOD / unit;
  const cellOf = ({ box }: Outline) => [Math.floor((box.minX + box.maxX) / 2 / step), Math.floor((box.minY + box.maxY) / 2 / step)] as const;
  const measured = new Map<string, Outline[]>();
  const tall = (outline: Outline) => outline.height || outline.floors * STOREY[outline.kind];
  for (const outline of outlines) {
    if (tall(outline) === 0) continue;
    const key = cellOf(outline).join();
    const list = measured.get(key);
    if (list) list.push(outline);
    else measured.set(key, [outline]);
  }
  /** The height in the middle of those of similar buildings around. */
  const usual = (outline: Outline): number => {
    if (!knowsNeighbours(outline)) return 0;
    const [x, y] = cellOf(outline);
    const near: number[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const other of measured.get([x + dx, y + dy].join()) ?? []) if (other.area > outline.area / 2 && other.area < outline.area * 2) near.push(tall(other));
      }
    }
    if (near.length < 3) return 0;
    near.sort((a, b) => a - b);
    return near[near.length >> 1]!;
  };

  return outlines.map((outline) => {
    const { area, seed } = outline;
    const about = outline.height || outline.floors * STOREY.other || usual(outline);
    const kind = kindFor(outline, about);
    const storey = STOREY[kind];
    if (outline.height > 0) return { kind, floors: outline.floors, eaves: 0, height: outline.height };

    let { floors } = outline;
    if (floors === 0) {
      const luck = luckOf(seed, 1);
      if (about > 0) floors = Math.max(1, Math.round((about - PLINTH) / storey) + (luck < 0.15 ? -1 : luck > 0.85 ? 1 : 0));
      else floors = floorsFor(kind, area, region, luck);
    }
    const eaves = floors * storey + PLINTH;
    // Leaves room for a roof if there can be one. If it turns out to be flat, the building ends lower.
    const roof = outline.width < 16 && pitchedChance(region, kind, floors, area) > 0 ? roofOver(region, outline) : 0.6;
    return { kind, floors, eaves, height: eaves + roof };
  });
}

/** What a building is, where the map does not say: small ones are houses, and high ones flats. */
function kindFor({ kind, area, width }: Outline, height: number): Kind {
  if (kind === 'house') return area > 320 && (height > 10 || width > 12) ? 'flats' : 'house';
  if (kind !== 'other') return kind;
  if (area < 45) return 'garage';
  if (height > 24) return width > 22 ? 'office' : 'flats';
  if (area < 260 && height < 13) return 'house';
  if (area > 1800 && height < 14) return 'industry';
  return height > 0 && height < 6 && area > 500 ? 'shop' : 'flats';
}

function floorsFor(kind: Kind, area: number, { floors: { house, flats } }: Region, luck: number): number {
  const between = ([least, most]: readonly [number, number]) => least + Math.min(most - least, Math.floor(luck * (most - least + 1)));
  switch (kind) {
    case 'house':
      return area < 70 ? house[0] : between(house);
    case 'flats':
      return between(flats);
    case 'office':
      return between([2, Math.max(3, flats[1])]);
    case 'school':
    case 'public':
      return area < 200 ? 1 : between([1, 3]);
    default:
      return 1;
  }
}

/** The part of a polygon inside a box, and which of its sides are cuts between blocks. */
function clip(rings: Ring[], box: Box, block: Box): Pick<Outline, 'rings' | 'sides'> {
  const kept: Ring[] = [];
  const sides: number[] = [];
  for (const [i, ring] of rings.entries()) {
    let out = cutAt(ring, 0, box.minX, 1);
    out = cutAt(out, 0, box.maxX, -1);
    out = cutAt(out, 1, box.minY, 1);
    out = cutAt(out, 1, box.maxY, -1);
    if (out.length < 6 && i === 0) return { rings: [], sides: new Uint8Array() };
    if (out.length < 6) continue;
    kept.push(out);
    for (let k = 0; k < out.length; k += 2) {
      const [ax, ay, bx, by] = [out[k]!, out[k + 1]!, out[(k + 2) % out.length]!, out[(k + 3) % out.length]!];
      const cut = (ax === bx && (ax === block.minX || ax === block.maxX)) || (ay === by && (ay === block.minY || ay === block.maxY));
      sides.push(cut ? SIDE.cut : SIDE.open);
    }
  }
  return { rings: kept, sides: Uint8Array.from(sides) };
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

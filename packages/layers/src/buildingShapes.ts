import { Vector3 } from 'three';
import { surfaceNormal, surfacePoint } from '@universe/engine';
import { design, flatLook, FRONT, type Design, type Front, type RoofReading } from './architect';
import { luckOf, PLINTH } from './buildingTiles';
import { MATERIALS, SIDE, type Block, type Material, type Plan, type RoofKnown } from './buildings';
import { fromMap, metresPerMap, type Tile } from './mercator';

/** Walls go this far below the lowest ground around, so slopes leave no gap. */
const FOUNDATION = 2;
/** Roofs are split into pieces this much finer than a block, so close-up photo tiles draw only what they cover. */
export const CELL_LEVELS = 2;
/** Places on a wall are stored in this many steps for each metre or window. */
export const WALL_STEPS = 50;
/** Windows are counted from here in fronts that have no door. */
export const NO_DOOR = 200;
/** Metres that a wall around a flat roof is thick. */
const THICK = 0.28;

/** What has to be known to draw a block. */
export interface BlockTask {
  tile: Tile;
  size: number;
  plans: Plan[];
  /** Metres above sea level of the ground at each building, and of the lowest ground around it. */
  bases: number[];
  feet: number[];
  /** What the aerial photo says about the roofs, by the seed of the building. */
  readings: ReadonlyMap<number, RoofReading>;
}

/** Numbers of corners. Small ones take half the room. */
export type Corners = Uint16Array | Uint32Array;

/** A block's walls and roofs as plain numbers, ready for the graphics card. Positions are around `centre`. */
export interface BlockArrays {
  /** In the planet frame. */
  centre: [number, number, number];
  /** Metres from the centre to the farthest corner. */
  reach: number;
  roofs: {
    position: Float32Array;
    normal: Int8Array;
    /** Where each corner is within the block, 0 to 1. */
    place: Float32Array;
    /** A colour, for where there is no sharp photo, and in place of the fourth number what it is made of. */
    colour: Uint8Array;
    /** Which corners make up all of the triangles. */
    index: Corners;
    /** Which corners to draw for each of the 16 cells, row by row. */
    pieces: Corners[];
  };
  walls: {
    position: Float32Array;
    normal: Int8Array;
    /** The fourth number is different for each building. */
    colour: Uint8Array;
    /** In steps of a fiftieth: windows along the front, metres up from the ground, and metres to the eaves. The fourth number is not used. */
    wall: Int16Array;
    /** What kind of front it is, metres from floor to floor and from window to window in twentieths, and what it is made of, with 128 more for a row of shops. */
    style: Uint8Array;
    index: Corners;
    /** How much of the index is needed from afar. After it come chimneys, balconies and the like. */
    main: number;
  };
  /** What can be landed on: metres above the ground of its building for each corner of the roofs, which part of their index belongs to each building, and how high it is in all. */
  solid: { rise: Float32Array; ranges: Uint32Array; tops: Float32Array };
  known: RoofKnown[];
}

/** A list of numbers that grows. */
class Growing<T extends Float32Array | Int8Array | Uint8Array | Int16Array | Uint32Array> {
  length = 0;
  private data: T;
  private readonly make: new (length: number) => T;

  constructor(make: new (length: number) => T, start: number) {
    this.make = make;
    this.data = new make(start);
  }

  push(...values: number[]): void {
    if (this.length + values.length > this.data.length) {
      const more = new this.make(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    for (const value of values) this.data[this.length++] = value;
  }

  done(): T {
    return this.data.slice(0, this.length) as T;
  }
}

type Point3 = readonly [x: number, y: number, z: number];

interface Look {
  colour: number;
  material: Material;
  front?: Front;
  storey?: number;
  bay?: number;
  shop?: boolean;
}

/** Work out a block's shape. Takes tens of milliseconds for a dense one, so it runs in a worker where possible. */
export function shapeBlock({ tile, size, plans, bases, feet, readings }: BlockTask): BlockArrays {
  const cells = 2 ** tile.z;
  const at = (x: number, y: number) => surfacePoint(fromMap((tile.x + x) / cells, (tile.y + y) / cells));
  const middle = fromMap((tile.x + 0.5) / cells, (tile.y + 0.5) / cells);
  const up = surfaceNormal(middle);
  const centre = surfacePoint(middle, bases.reduce((sum, base) => sum + base, 0) / Math.max(1, bases.length));
  const east = new Vector3(-up.y, up.x, 0).normalize();
  const north = new Vector3().crossVectors(up, east);

  // A block is so small that blending its four corners is right to within a few millimetres, and much faster.
  // Subtract the centre in 64-bit, then store the small remainder in 32-bit.
  const [nw, ne, sw, se] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)].map((corner) => corner.sub(centre)) as [Vector3, Vector3, Vector3, Vector3];
  let reach = 0;
  const point = new Vector3();
  /** From fractions of the block and metres above the sea to a place around the centre. */
  const locate = (x: number, y: number, height: number): Vector3 => {
    point.copy(nw).multiplyScalar((1 - x) * (1 - y)).addScaledVector(ne, x * (1 - y)).addScaledVector(sw, (1 - x) * y).addScaledVector(se, x * y).addScaledVector(up, height);
    reach = Math.max(reach, point.length());
    return point;
  };

  const roof = { position: new Growing(Float32Array, 4096), normal: new Growing(Int8Array, 4096), place: new Growing(Float32Array, 4096), colour: new Growing(Uint8Array, 4096), rise: new Growing(Float32Array, 2048), index: new Growing(Uint32Array, 4096) };
  const wall = { position: new Growing(Float32Array, 8192), normal: new Growing(Int8Array, 8192), colour: new Growing(Uint8Array, 8192), wall: new Growing(Int16Array, 8192), style: new Growing(Uint8Array, 8192) };
  const main = new Growing(Uint32Array, 4096);
  const extra = new Growing(Uint32Array, 4096);
  const ranges = new Uint32Array(plans.length * 2);
  const tops = new Float32Array(plans.length);
  const known: RoofKnown[] = [];

  plans.forEach((plan, n) => {
    // The measures of the block that it is drawn by, so that every block works out the same building.
    const ring = plan.rings[0]!;
    let [y0, y1] = [Infinity, -Infinity];
    for (let i = 1; i < ring.length; i += 2) [y0, y1] = [Math.min(y0, ring[i]!), Math.max(y1, ring[i]!)];
    const site = fromMap((tile.x + ring[0]! / size) / cells, (tile.y + Math.floor((y0 + y1) / 2 / size) + 0.5) / cells);
    const unit = metresPerMap(site.latitude) / cells / size;
    const made = design(plan, unit, site, readings.get(plan.seed) ?? null);
    known.push(made.known);

    const base = bases[n]!;
    const [fx, fy, scale] = [ring[0]! / size, ring[1]! / size, 1 / (unit * size)];
    const lay = ([x, y, z]: Point3) => locate(fx + x * scale, fy - y * scale, base + z);
    const turn = (x: number, y: number, z: number): [number, number, number, number] => {
      const length = 127 / (Math.hypot(x, y, z) || 1);
      return [(east.x * x + north.x * y + up.x * z) * length, (east.y * x + north.y * y + up.y * z) * length, (east.z * x + north.z * y + up.z * z) * length, 0];
    };
    const seed = Math.floor(luckOf(plan.family, 60) * 256);

    // --- The roof ------------------------------------------------------------
    ranges[n * 2] = roof.index.length;
    /** Corners that triangles of the same slope share. */
    const shared = new Map<string, number>();
    const look = made.roof ? made.roofLook : flatLook(plan);
    const tint = [look.colour >> 16, (look.colour >> 8) & 255, look.colour & 255, MATERIALS.indexOf(look.material)] as const;
    /** `at` is where on the photo a corner is, if that is not right below it. */
    const slope = (corners: readonly Point3[], solid = true, over: readonly (readonly [number, number])[] = corners as never) => {
      const [a, b, c] = corners as [Point3, Point3, Point3];
      const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const facing = turn(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const slant = facing.map(Math.round).join();
      corners.forEach((corner, i) => {
        const [x, y] = over[i]!;
        const key = solid ? `${slant} ${Math.round(corner[0] * 100)} ${Math.round(corner[1] * 100)}` : '';
        const before = shared.get(key);
        if (before !== undefined) return roof.index.push(before);
        const spot = lay(corner);
        const number = roof.rise.length;
        roof.index.push(number);
        if (solid) shared.set(key, number);
        roof.position.push(spot.x, spot.y, spot.z);
        roof.normal.push(...facing);
        roof.place.push(fx + x * scale, fy - y * scale);
        roof.colour.push(...tint);
        // Whatever sticks out over the wall is no floor to stand on.
        roof.rise.push(solid ? corner[2] : -1000);
      });
    };
    const { eaves } = made;
    let top = eaves;
    if (made.roof) {
      const { slopes, drift, peak } = made.roof;
      top = eaves + peak[2];
      for (let i = 0; i < slopes.length; i += 9) slope([0, 3, 6].map((k): Point3 => [slopes[i + k]!, slopes[i + k + 1]!, eaves + slopes[i + k + 2]!]));
      overhang(made, drift, ([a, b, c, d]) => {
        // The roof goes on a little beyond the wall, with the photo of its lowest row.
        slope([a, b, c], false, [d, c, c].map(([x, y]) => [x, y] as const));
        slope([a, c, d], false, [d, c, d].map(([x, y]) => [x, y] as const));
      });
    } else {
      for (let i = 0; i < made.flat.length; i += 3) slope([0, 1, 2].map((k): Point3 => [...made.flat[i + k]!, eaves]));
    }
    ranges[n * 2 + 1] = roof.index.length;
    tops[n] = top + (made.roof ? 0 : made.parapet);
    if (!plan.owned) return;

    // --- The walls -----------------------------------------------------------
    /** Four corners, anticlockwise from outside, or three. `on` says where each of them is on the front. */
    const face = (corners: readonly Point3[], normal: readonly [number, number, number], { colour, material, front = 'blank', storey = 3, bay = 1, shop = false }: Look, on: readonly Point3[] | null = null, list = extra) => {
      const first = wall.wall.length / 4;
      const facing = turn(...normal);
      corners.forEach((corner, i) => {
        const spot = lay(corner);
        wall.position.push(spot.x, spot.y, spot.z);
        wall.normal.push(...facing);
        wall.colour.push(colour >> 16, (colour >> 8) & 255, colour & 255, seed);
        const [along, up, eaves] = on ? on[i]! : [corner[0] * Math.abs(normal[1]) + corner[1] * Math.abs(normal[0]), corner[2], 0];
        wall.wall.push(fiftieths(along), fiftieths(up), fiftieths(eaves), 0);
        wall.style.push(FRONT[front], Math.min(255, storey * 20), Math.min(255, bay * 20), MATERIALS.indexOf(material) + (shop ? 128 : 0));
      });
      for (let i = 2; i < corners.length; i++) list.push(first, first + i - 1, first + i);
    };
    const { sides, wall: paint, trim, parapet, storey, front, shop } = made;
    const foot = plan.raised > 0 ? plan.raised : feet[n]! - base - FOUNDATION;
    const high = eaves + parapet;
    const gabled = new Set(made.roof?.gables.map(({ side }) => side));
    const longest = sides.reduce((best, side) => (side.open && side.length > best.length ? side : best), sides[0]!);
    for (const [i, side] of sides.entries()) {
      const { ax, ay, bx, by, length, kind, open, bays, from, to } = side;
      // Just below the slope, so that no edge of the wall shows through the roof.
      const top = made.roof && !gabled.has(i) ? eaves - 0.06 : high;
      if (kind === SIDE.cut || length < 1e-3) continue;
      const normal = [(by - ay) / length, (ax - bx) / length, 0] as const;
      const bay = Math.abs(length / (to - from || 1));
      const plain = !open || front === 'blank';
      const sells = shop && open && (side === longest || (plan.kind === 'shop' && length > longest.length * 0.7));
      // Doors are at number 0 and every few further on, and only in the longest front. See fronts.ts.
      const shift = side === longest ? -Math.floor(luckOf(plan.seed, 65) * bays) : NO_DOOR;
      face(
        [[ax, ay, foot], [bx, by, foot], [bx, by, top], [ax, ay, top]],
        normal,
        { ...paint, front: plain && !sells ? 'blank' : front === 'blank' ? 'flats' : front, storey: front === 'blank' ? 12 : storey, bay, shop: sells },
        [[from + shift, foot, eaves], [to + shift, foot, eaves], [to + shift, top, eaves], [from + shift, top, eaves]],
        main,
      );
    }
    if (plan.raised > 0) {
      // Whatever starts above the ground needs an underside too.
      const under = made.flat.length ? made.flat : null;
      for (let i = 0; under && i < under.length; i += 3) face([0, 2, 1].map((k): Point3 => [...under[i + k]!, foot]), [0, 0, -1], paint, null, main);
    }

    if (made.roof) {
      for (const { side: number, corners } of made.roof.gables) {
        const side = sides[number]!;
        const normal = [(side.by - side.ay) / side.length, (side.ax - side.bx) / side.length, 0] as const;
        const [dx, dy] = [-normal[1], normal[0]];
        const rise = Math.max(...corners.filter((_, i) => i % 3 === 2));
        for (let i = 0; i < corners.length; i += 9) {
          const three = [0, 3, 6].map((k): Point3 => [corners[i + k]!, corners[i + k + 1]!, eaves + corners[i + k + 2]!]);
          const attic = side.open && rise > 2.1 && front !== 'shed' && front !== 'garage';
          face(
            three,
            normal,
            { ...paint, front: attic ? 'attic' : 'blank', storey: rise, bay: 1 },
            three.map(([x, y, z]): Point3 => [(x - side.ax) * dx + (y - side.ay) * dy - side.length / 2, z, eaves]),
            main,
          );
        }
      }
    }

    // --- What is only seen from close by ---------------------------------------
    const light = { colour: trim, material: 'plaster' as const };
    if (made.roof) {
      overhang(made, made.roof.drift, ([a, b, c, d], drop) => {
        // The underside of the eaves, level from the gutter back to the wall.
        const low = eaves - drop;
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const length = Math.hypot(dx, dy) || 1;
        face([[d[0], d[1], low], [c[0], c[1], low], [b[0], b[1], low], [a[0], a[1], low]], [0, 0, -1], light);
        face([[a[0], a[1], low - 0.12], [b[0], b[1], low - 0.12], [b[0], b[1], low + 0.02], [a[0], a[1], low + 0.02]], [dy / length, -dx / length, 0], light);
      });
      for (const [x, y, from, to] of made.chimneys) box(face, x, y, 1, 0, 0.32, 0.32, from, to, { colour: paint.material === 'brick' ? paint.colour : 0x8a5746, material: 'brick' });
    } else if (parapet > 0) {
      rim(made, face, eaves, high, paint);
    }
    for (const [x, y, dx, dy, long, wide, tall] of made.boxes) box(face, x, y, dx, dy, long, wide, eaves - 0.1, eaves + tall, { ...paint, colour: luckOf(plan.seed, 61) < 0.5 ? paint.colour : 0xa9a9a5 });
    if (made.balconies) balconies(made, plan, face);
  });

  const all = main.length;
  const corners = wall.wall.length / 4;
  const index = cornersFor(corners, all + extra.length);
  index.set(main.done());
  index.set(extra.done(), all);
  const place = roof.place.done();
  const triangles = cornersFor(place.length / 2, roof.index.length);
  triangles.set(roof.index.done());
  return {
    centre: centre.toArray(),
    reach,
    roofs: { position: roof.position.done(), normal: roof.normal.done(), place, colour: roof.colour.done(), index: triangles, pieces: cutIntoCells(place, triangles) },
    walls: { position: wall.position.done(), normal: wall.normal.done(), colour: wall.colour.done(), wall: wall.wall.done(), style: wall.style.done(), index, main: all },
    solid: { rise: roof.rise.done(), ranges, tops },
    known,
  };
}

/** What fits into 16 bits: up to 655 metres, or windows. */
const fiftieths = (value: number) => Math.max(-32768, Math.min(32767, Math.round(value * WALL_STEPS)));

const cornersFor = (corners: number, length: number): Corners => (corners <= 65536 ? new Uint16Array(length) : new Uint32Array(length));

type Face = (corners: readonly Point3[], normal: readonly [number, number, number], look: Look, on?: readonly Point3[] | null) => void;

/** The strips of roof beyond the walls that it slopes down to: two corners at the gutter, then two at the wall, and how far the gutter lies below it. */
function overhang({ roof, sides, rings, eaves, overhang: out }: Design, drift: readonly [number, number][], visit: (strip: readonly [Point3, Point3, Point3, Point3], drop: number) => void): void {
  if (!roof || out === 0) return;
  // How steep the lowest part of the roof is.
  const { slopes } = roof;
  let steep = 0.6;
  for (let i = 0; i < slopes.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = slopes.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number];
    if (az > 1e-6 || bz > 1e-6) continue;
    const length = Math.hypot(bx - ax, by - ay);
    const inwards = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / (length || 1);
    if (inwards > 0.05) {
      steep = cz / inwards;
      break;
    }
  }
  const drop = Math.min(0.45, out * steep);
  let first = 0;
  for (const ring of rings) {
    const count = ring.length / 2;
    for (let i = 0; i < count; i++) {
      const [here, next] = [first + i, first + ((i + 1) % count)];
      const { ax, ay, bx, by, length, kind } = sides[here]!;
      const [[px, py], [qx, qy]] = [drift[here]!, drift[next]!];
      const [nx, ny] = [-(by - ay) / (length || 1), (bx - ax) / (length || 1)];
      // A side that does not move has a gable, and one against the house next door has a gutter without an overhang.
      if (kind !== SIDE.open || Math.abs(px * nx + py * ny) < 0.5) continue;
      const reach = (x: number, y: number) => out * Math.min(1, 2.2 / Math.hypot(x, y));
      const [p, q] = [reach(px, py), reach(qx, qy)];
      visit([[ax - px * p, ay - py * p, eaves - drop], [bx - qx * q, by - qy * q, eaves - drop], [bx, by, eaves], [ax, ay, eaves]], drop);
    }
    first += count;
  }
}

/** The inside and the top of the low wall around a flat roof. */
function rim({ rings, sides }: Design, face: Face, low: number, high: number, look: Look): void {
  let first = 0;
  for (const ring of rings) {
    const count = ring.length / 2;
    const inner = Array.from({ length: count }, (_, i): [number, number] => {
      const [p, q] = [sides[first + ((i + count - 1) % count)]!, sides[first + i]!];
      const [pdx, pdy, qdx, qdy] = [(p.bx - p.ax) / p.length, (p.by - p.ay) / p.length, (q.bx - q.ax) / q.length, (q.by - q.ay) / q.length];
      const across = pdx * qdy - pdy * qdx;
      const along = pdx * qdx + pdy * qdy;
      const [mx, my] = [-(pdy + qdy), pdx + qdx];
      const share = THICK / Math.max(0.25, 1 + along);
      return Math.abs(across) < 1e-3 && along < 0 ? [q.ax, q.ay] : [q.ax + mx * share, q.ay + my * share];
    });
    for (let i = 0; i < count; i++) {
      const { ax, ay, bx, by, length, kind } = sides[first + i]!;
      if (kind === SIDE.cut || length < 0.5) continue;
      const [[cx, cy], [dx, dy]] = [inner[(i + 1) % count]!, inner[i]!];
      const normal = [-(by - ay) / length, (bx - ax) / length, 0] as const;
      face([[ax, ay, high], [bx, by, high], [cx, cy, high], [dx, dy, high]], [0, 0, 1], { colour: 0xb4b2ac, material: 'metal' });
      face([[cx, cy, low], [dx, dy, low], [dx, dy, high], [cx, cy, high]], normal, look);
    }
    first += count;
  }
}

/** A block that stands on a roof or hangs on a wall. */
function box(face: Face, x: number, y: number, dx: number, dy: number, long: number, wide: number, low: number, high: number, look: Look): void {
  const at = (u: number, v: number, z: number): Point3 => [x + dx * u * long - dy * v * wide, y + dy * u * long + dx * v * wide, z];
  face([at(-1, -1, low), at(1, -1, low), at(1, -1, high), at(-1, -1, high)], [dy, -dx, 0], look);
  face([at(1, -1, low), at(1, 1, low), at(1, 1, high), at(1, -1, high)], [dx, dy, 0], look);
  face([at(1, 1, low), at(-1, 1, low), at(-1, 1, high), at(1, 1, high)], [-dy, dx, 0], look);
  face([at(-1, 1, low), at(-1, -1, low), at(-1, -1, high), at(-1, 1, high)], [-dx, -dy, 0], look);
  face([at(-1, -1, high), at(1, -1, high), at(1, 1, high), at(-1, 1, high)], [0, 0, 1], look);
}

/** Stacks of balconies, one above the other, from the second floor up. The railings and the dark between them are drawn on. */
function balconies({ sides, wall: paint, storey, floors, trim, eaves }: Design, plan: Plan, face: Face): void {
  const every = 2 + Math.floor(luckOf(plan.seed, 62) * 3);
  const deep = 0.9 + 0.5 * luckOf(plan.seed, 63);
  const low = PLINTH + storey;
  const high = Math.min(eaves - 0.2, PLINTH + storey * (floors - 1) + storey * 0.42);
  if (high - low < storey) return;
  const look: Look = { colour: luckOf(plan.seed, 64) < 0.5 ? trim : paint.colour, material: 'concrete', front: 'balcony', storey, bay: 3 };
  for (const { ax, ay, bx, by, length, open, bays, from, to } of sides) {
    if (!open || length < 9) continue;
    const [dx, dy] = [(bx - ax) / length, (by - ay) / length];
    const bay = length / (to - from || 1);
    for (let n = Math.ceil(from) + 1; n + 1 <= Math.floor(to) - 1 && n < bays; n += every + 1) {
      const middle = (n + 0.5 - from) * bay;
      const half = Math.min(bay * 0.47, 1.7);
      const [x, y] = [ax + dx * middle, ay + dy * middle];
      const corner = (u: number, out: number, z: number): Point3 => [x + dx * u * half + dy * out * deep, y + dy * u * half - dx * out * deep, z];
      const on = (a: number, b: number): Point3[] => [[a, low, eaves], [b, low, eaves], [b, high, eaves], [a, high, eaves]];
      face([corner(-1, 1, low), corner(1, 1, low), corner(1, 1, high), corner(-1, 1, high)], [dy, -dx, 0], look, on(0, 1));
      face([corner(1, 1, low), corner(1, 0, low), corner(1, 0, high), corner(1, 1, high)], [dx, dy, 0], look, on(0, 0.4));
      face([corner(-1, 0, low), corner(-1, 1, low), corner(-1, 1, high), corner(-1, 0, high)], [-dx, -dy, 0], look, on(0, 0.4));
      face([corner(-1, 1, high), corner(1, 1, high), corner(1, 0, high), corner(-1, 0, high)], [0, 0, 1], { ...look, front: 'blank' });
      face([corner(-1, 0, low), corner(1, 0, low), corner(1, 1, low), corner(-1, 1, low)], [0, 0, -1], { ...look, front: 'blank' });
    }
  }
}

/** Which corners of the roofs lie in each of the 16 cells of a block, row by row. */
function cutIntoCells(place: Float32Array, index: Corners): Corners[] {
  const count = index.length;
  const side = 2 ** CELL_LEVELS;
  const cell = (value: number) => Math.min(side - 1, Math.max(0, Math.floor(value * side)));
  /** The cells each triangle touches: first and last column, first and last row. */
  const touched = new Uint8Array((count / 3) * 4);
  const sizes = new Uint32Array(side * side);
  for (let t = 0; t < count; t += 3) {
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = t; i < t + 3; i++) {
      const v = index[i]!;
      const [x, y] = [place[v * 2]!, place[v * 2 + 1]!];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    // Wholly outside the block means part of a building that sticks out of it: no cell, only the full set.
    const at = (t / 3) * 4;
    const outside = maxX < 0 || maxY < 0 || minX >= 1 || minY >= 1;
    touched[at] = outside ? 1 : cell(minX);
    touched[at + 1] = outside ? 0 : cell(maxX);
    touched[at + 2] = cell(minY);
    touched[at + 3] = cell(maxY);
    for (let y = touched[at + 2]!; y <= touched[at + 3]!; y++) for (let x = touched[at]!; x <= touched[at + 1]!; x++) sizes[y * side + x]! += 3;
  }
  const pieces = Array.from(sizes, (size) => cornersFor(place.length / 2, size));
  sizes.fill(0);
  for (let t = 0, at = 0; t < count; t += 3, at += 4) {
    for (let y = touched[at + 2]!; y <= touched[at + 3]!; y++) {
      for (let x = touched[at]!; x <= touched[at + 1]!; x++) {
        const n = y * side + x;
        for (let v = 0; v < 3; v++) pieces[n]![sizes[n]!++] = index[t + v]!;
      }
    }
  }
  return pieces;
}

/** What the shape of a block says about its buildings, once it is there. */
export function settle(block: Block, { roofs, solid: { rise, ranges, tops }, known }: BlockArrays): void {
  block.roofs = { place: roofs.place, rise, index: roofs.index };
  let n = 0;
  for (const building of block.buildings) {
    if (!building.plan) continue;
    building.roof = [ranges[n * 2]!, ranges[n * 2 + 1]!];
    building.top = building.base + tops[n]!;
    building.known = known[n]!;
    n++;
  }
}


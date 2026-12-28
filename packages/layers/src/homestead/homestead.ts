import { circle, GLASS, grow, rectangle, skin, type Face, type Model, type Point, type Point3, type Skin } from './model';

/**
 * A small farm in a meadow, as there are many in Lithuania. It is made up, and gives everything that
 * can be zoomed into a place where it would really be: salt on the table outside, a barrel under the
 * gutter, compost behind the vegetables. x points east and y north, in metres from the middle of the
 * yard. Everything is best seen from the south, from where the sun shines too.
 */

/** Where the things that open up stand: east, north, and above the lawn. They are drawn by the app. */
export const HOMESTEAD_SPOTS = {
  table: [4.4, 3.75, 0.14],
  sandpit: [9.4, -5.2, 0],
  gate: [-4.38, -11.5, 0],
  path: [0.61, -3, 0],
  frame: [-8.6, 1.7, 0],
  tree: [12.4, -8.6, 0],
  bed: [2.45, 0.55, 0],
  tub: [-4.78, 4.85, 0],
  posts: [-2.9, -11.5, 0],
  bin: [-13.1, 3.4, 0],
  rack: [10.6, 5.4, 0],
  bench: [3.2, -5.9, 0],
} as const satisfies Record<string, Point3>;

/** The fence goes round this. One of its sections is 1.4 m long. */
const SECTION = 1.4;
const PLOT = { west: -14.96, south: -11.5, east: 14.6, north: 13.7 };
const HOUSE = { west: -4, south: 5.5, east: 7, north: 12, eaves: 2.9, ridge: 6 };
const SHED = { west: -14.2, south: 7.2, east: -9.9, north: 10.4, eaves: 2.15, ridge: 3.5 };
const DECK = { west: 2.2, south: 2.3, east: 7, north: 5.5 };
const LANE = { south: -16.4, north: -13.1 };
const WELL: Point = [-7.2, 7.4];
/** The distance between two slabs of the path. */
const PACE = 0.61;
const DOOR = 0.5;

interface Tree {
  at: Point;
  /** Metres to its top, to its lowest leaves, and from its trunk to its widest. */
  height: number;
  low: number;
  wide: number;
  kind: 'broad' | 'birch' | 'spruce' | 'apple';
}
const TREES: Tree[] = [
  { at: [11.7, -0.9], height: 4.6, low: 1.45, wide: 2.1, kind: 'apple' },
  { at: [-11.5, 17.6], height: 10.5, low: 2.4, wide: 3.6, kind: 'broad' },
  { at: [-3.2, 18.4], height: 11.5, low: 2.8, wide: 2.5, kind: 'birch' },
  { at: [0.6, 19.6], height: 12.5, low: 3.2, wide: 2.6, kind: 'birch' },
  { at: [7.6, 18.2], height: 11, low: 2.2, wide: 4, kind: 'broad' },
  { at: [16.6, 14.6], height: 9.5, low: 2, wide: 3.3, kind: 'broad' },
  { at: [-17.6, 9.4], height: 9, low: 0.5, wide: 2, kind: 'spruce' },
  { at: [-18.6, 13.6], height: 11.5, low: 0.6, wide: 2.4, kind: 'spruce' },
  { at: [18.4, 7.2], height: 10, low: 2.6, wide: 2.1, kind: 'birch' },
];

export const HOMESTEAD = {
  name: 'The homestead',
  /** What it is called in Lithuanian. */
  localName: 'Sodyba',
  site: { latitude: 54.62775, longitude: 24.03681 },
  /** How many metres away to stop, to see all of it. */
  distance: 27,
  /** Metres that it stands above the middle of the ground below it, to cover bumps. */
  raised: 0.12,
  /** Where to look at it: metres east and north of its middle, and above the ground it stands on. */
  yard: [-0.6, -0.6, 1.4],
  /** Tops of trees, in metres above its ground. One can go through them, but no view should start in one. */
  crowns: TREES.map(({ at: [x, y], wide, height }) => ({ x0: x - wide * 0.85, y0: y - wide * 0.85, x1: x + wide * 0.85, y1: y + wide * 0.85, top: height * 0.94 })),
  about: 'A wooden house with a yard, as there are many in the Lithuanian countryside. It is home to everything here that opens up all the way to its atoms.',
} as const;

// --- Colours --------------------------------------------------------------------

const OCHRE = skin(0xc08a3a, 'boards');
const OCHRE_LIGHT = skin(0xcb9a4c, 'slats');
const TRIM = skin(0xeee9dc);
const SHUTTER = skin(0x3f6a5c, 'boards');
const DOOR_WOOD = skin(0x5b3d28, 'boards');
const STONE = skin(0x8d8880, 'boulders');
const TILES = skin(0x9c4a33, 'tiles');
const BRICK = skin(0x9b4a37, 'brick');
const DECK_WOOD = skin(0x9b8468, 'boards');
const OLD_WOOD = skin(0x7f7163, 'slats');
const TIMBER = skin(0x85705a, 'boards');
const PINE = skin(0xab8a5c);
const ZINC = skin(0x8f979b, 'seams');
const DARK_ROOF = skin(0x50575a, 'seams');
const SLAB = skin(0xa9a69d, 'concrete');
const LAWN = skin(0x64843a, 'lawn');
const MEADOW = skin(0x7d8850, 'lawn');
const SAND = skin(0xa8987c, 'earth');
const SOIL = skin(0x4a3627, 'earth');
const BARK = skin(0x65584a, 'rough');
const BIRCH_BARK = skin(0xd8d5cc, 'plaster');
const BIRCH_MARK = skin(0x3a3632);
const FRUIT = skin(0xb23a28);
const TERRACOTTA = skin(0xb0643f, 'plaster');
const LAMP_GLASS = skin(0x1d2226, 'lamp');
const greens = (...colours: number[]) => colours.map((colour) => skin(colour, 'foliage'));
const LINDEN = greens(0x4f7a2f, 0x5c8a38, 0x6a9640, 0x457029);
const BIRCH = greens(0x6f9a45, 0x7fa94f, 0x62903d, 0x8db45a);
const SPRUCE = greens(0x2f5030, 0x385c36, 0x284629, 0x41663c);
const APPLE = greens(0x567f38, 0x648c40, 0x4b7331, 0x739a4c);
const BUSH = greens(0x44692e, 0x527a35, 0x5f883d);
const BLADES = greens(0x6b9138, 0x5c832f, 0x7da045, 0x86a550);
const TALL = greens(0x86954d, 0x97a05a, 0x748a44, 0xb0a868, 0x6c8a3d);
const CROPS = greens(0x5f9343, 0x73a551, 0x4f8038);
const CABBAGE = greens(0x86a98a, 0x779c7e, 0x96b697);
const petals = (...colours: number[]) => colours.map((colour) => skin(colour, 'foliage'));

// --- Helpers --------------------------------------------------------------------

type Random = () => number;
/** Repeatable random numbers (mulberry32). */
function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const oneOf = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
const unit = ([x, y, z]: Point3): Point3 => {
  const size = Math.hypot(x, y, z) || 1;
  return [x / size, y / size, z / size];
};
const cross = (a: Point3, b: Point3): Point3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A leaf, or a small bunch of them: folded along its middle, and lit as part of the crown that it belongs to. */
function leaf(m: Model, at: Point3, along: Point3, out: Point3, long: number, wide: number, look: Skin): void {
  const side = unit(cross(along, out));
  const on = (a: number, s: number, lift: number): Point3 => [at[0] + along[0] * a + side[0] * s + out[0] * lift, at[1] + along[1] * a + side[1] * s + out[1] * lift, at[2] + along[2] * a + side[2] * s + out[2] * lift];
  const [foot, tip, left, right] = [on(0, 0, 0), on(long, 0, 0), on(long * 0.45, wide / 2, wide * 0.18), on(long * 0.45, -wide / 2, wide * 0.18)];
  const normals: [Point3, Point3, Point3] = [out, out, out];
  m.triangle(foot, right, tip, look, { normals });
  m.triangle(foot, tip, left, look, { normals });
}

/** A blade of grass, lit like the ground it stands on. */
function blade(m: Model, x: number, y: number, z: number, high: number, wide: number, random: Random, look: Skin, lean = 0.45): void {
  const [turn, way, bend] = [random() * Math.PI, random() * 2 * Math.PI, high * lean * random()];
  const [dx, dy] = [(Math.cos(turn) * wide) / 2, (Math.sin(turn) * wide) / 2];
  const up: Point3 = [0, 0, 1];
  m.triangle([x - dx, y - dy, z], [x + dx, y + dy, z], [x + Math.cos(way) * bend, y + Math.sin(way) * bend, z + high], look, { normals: [up, up, up] });
}

const within = (x: number, y: number, { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }, margin = 0) => x > x0 - margin && x < x1 + margin && y > y0 - margin && y < y1 + margin;
const area = (x: number, y: number, halfX: number, halfY = halfX) => ({ x0: x - halfX, y0: y - halfY, x1: x + halfX, y1: y + halfY });

const COLUMNS = [-13, -11, -9, -7];
const ROWS = [-7, -2.6];
/** Half of the width and the length of a vegetable bed. */
const PATCH: Point = [0.62, 1.6];

/** The slabs of the path: from the gate to the boulder, and round it to the door. Two of them belong to the boulder, and are drawn with it. */
const SLABS: Point[] = [
  ...Array.from({ length: 13 }, (_, i): Point => [DOOR - 8 * PACE, -3 - (i + 1) * PACE]),
  ...Array.from({ length: 7 }, (_, i): Point => [DOOR - (i + 2) * PACE, -3]),
  ...Array.from({ length: 11 }, (_, i): Point => [DOOR, -3 + (i + 1) * PACE]),
];

/** Where nothing grows. */
const BARE = [
  ...SLABS.map(([x, y]) => area(x, y, 0.3)),
  area(0.2, -3, 0.65, 0.3), area(1.29, -2.95, 0.42, 0.36),
  { x0: HOUSE.west, y0: HOUSE.south, x1: HOUSE.east, y1: HOUSE.north },
  { x0: DECK.west, y0: DECK.south, x1: DECK.east, y1: DECK.north },
  { x0: SHED.west, y0: SHED.south, x1: SHED.east + 0.6, y1: SHED.north },
  area(DOOR, 4.8, 1.15, 0.8),
  area(...WELL, 0.75),
  ...COLUMNS.flatMap((x) => ROWS.map((y) => area(x, y, PATCH[0] + 0.05, PATCH[1] + 0.05))),
  area(-8.6, 1.7, 0.6, 0.4), area(9.4, -5.2, 0.86), area(2.45, 0.55, 0.66, 0.4), area(-13.1, 3.4, 0.5), area(-4.78, 4.85, 0.3),
  area(4.05, 0.55, 0.66, 0.4), area(5.65, 0.55, 0.66, 0.4), area(2.18, -5.9, 0.05, 0.31), area(4.22, -5.9, 0.05, 0.31),
];
const isBare = (x: number, y: number, margin = 0) => BARE.some((one) => within(x, y, one, margin));

// --- The whole ------------------------------------------------------------------

export function buildHomestead(m: Model): void {
  ground(m);
  house(m);
  porch(m);
  terrace(m);
  shed(m);
  well(m);
  fence(m);
  for (const [x, y] of SLABS) m.box(x - 0.295, y - 0.295, x + 0.295, y + 0.295, 0.0001, 0.05, SLAB);
  vegetables(m);
  flowers(m);
  yard(m);
  TREES.forEach((tree, i) => growTree(m, tree, 100 + i));
  bushes(m);
  grass(m);
  shadows(m);
}

/** The outline of the meadow around, which has to look as if nobody drew it. */
const EDGE: Point[] = Array.from({ length: 72 }, (_, i): Point => {
  const angle = (i / 72) * 2 * Math.PI;
  const far = 1 + 0.045 * Math.sin(3 * angle + 1) + 0.03 * Math.sin(7 * angle + 2) + 0.018 * Math.sin(13 * angle);
  return [25.5 * far * Math.cos(angle), 0.6 + 23.5 * far * Math.sin(angle)];
});

function ground(m: Model): void {
  if (m.detail === 'solid') return;
  // It comes out of the real ground a little further out.
  m.moulding(EDGE, [[2.6, -0.4], [0, -0.03]], MEADOW);
  const lawn = rectangle(PLOT.west, PLOT.south, PLOT.east, PLOT.north);
  const edge = (y: number, side: number): number => {
    let far = 0;
    EDGE.forEach(([ax, ay], i) => {
      const [bx, by] = EDGE[(i + 1) % EDGE.length]!;
      if (ay > y === by > y) return;
      const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
      if (x * side > far * side) far = x;
    });
    return far;
  };
  // In strips, so that the lane and the lawn have ground of their own.
  const south = Math.min(...EDGE.map(([, y]) => y)) + 0.01;
  const north = Math.max(...EDGE.map(([, y]) => y)) - 0.01;
  const strip = (from: number, to: number, look: Skin, z: number, between: (y: number) => [number, number], step = 1.2) => {
    const count = Math.max(1, Math.ceil((to - from) / step));
    for (let i = 0; i < count; i++) {
      const [y0, y1] = [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count];
      const [[a, b], [c, d]] = [between(y0), between(y1)];
      m.quad([a, y0, z], [b, y0, z], [d, y1, z], [c, y1, z], look);
    }
  };
  const across = (y: number): [number, number] => [edge(y, -1), edge(y, 1)];
  strip(south, north, MEADOW, -0.03, across);
  m.flat(lawn, 0, LAWN);
  m.moulding(lawn, [[0.5, -0.03], [0, 0]], LAWN);
  // Two ruts, with grass between them, that wander a little.
  const wander = (x: number) => 0.35 * Math.sin(x * 0.13 + 1) + 0.12 * Math.sin(x * 0.41);
  const middle = (LANE.south + LANE.north) / 2;
  const [first, last] = [edge(middle, -1) - 0.6, edge(middle, 1) + 0.6];
  for (const rut of [-0.82, 0.82]) {
    for (let x = first; x < last; x += 0.8) {
      const next = Math.min(last, x + 0.8);
      const [a, b] = [middle + rut + wander(x), middle + rut + wander(next)];
      const [w, v] = [0.42 + 0.07 * Math.sin(x * 1.7 + rut), 0.42 + 0.07 * Math.sin(next * 1.7 + rut)];
      m.quad([x, a - w, -0.02], [next, b - v, -0.02], [next, b + v, -0.02], [x, a + w, -0.02], SAND);
    }
  }
  // Worn ground from the lane to the gate.
  m.flat([[-5.5, -13.9], [-3.2, -13.9], [-3.75, -11.4], [-5.0, -11.4]], 0.006, SAND);
}

// --- Buildings ------------------------------------------------------------------

/** A board with the head of a horse, as on the gables of old houses. They come in pairs, back to back. */
const HORSE: Point[] = [[-0.07, 0], [0.09, 0], [0.13, 0.42], [0.1, 0.6], [0.24, 0.52], [0.33, 0.56], [0.31, 0.68], [0.12, 0.84], [0.08, 0.93], [0.03, 0.83], [-0.06, 0.62]];

function gableEnd(m: Model, face: Face, eaves: number, ridge: number, over: number, half: number): void {
  const slope = (ridge - eaves) / half;
  const mid = face.width / 2;
  const out = over + 0.03;
  m.fine(() => {
    for (const side of [-1, 1]) {
      // Along the edge of the roof.
      const [u0, z0] = [mid + side * (half + over), eaves - over * slope - 0.14];
      const board: Point[] = [[u0, z0], [mid, ridge - 0.14], [mid, ridge + 0.06], [u0, z0 + 0.2]];
      face.slab(side < 0 ? board : [...board].reverse(), out, TRIM, out - 0.03);
      const horse = HORSE.map(([x, z]): Point => [mid + side * (x * Math.cos(0.5) + z * Math.sin(0.5)) * 0.8, ridge - 0.12 + (z * Math.cos(0.5) - x * Math.sin(0.5)) * 0.8]);
      face.slab(side > 0 ? horse : horse.reverse(), out + 0.02, TRIM, out - 0.01);
    }
  });
}

function house(m: Model): void {
  const { west, south, east, north, eaves, ridge } = HOUSE;
  const ring = rectangle(west, south, east, north);
  m.walls(grow(ring, 0.07), 0, 0.42, STONE, { stands: false });
  const [front, right, back, left] = m.walls(ring, 0, eaves, OCHRE, { cap: null }) as [Face, Face, Face, Face];
  m.gable(west, south, east, north, eaves, ridge, TILES, { along: 'x', ends: OCHRE_LIGHT, over: 0.55 });
  for (const face of [front, right, back, left]) {
    face.block(-0.02, 0.42, 0.15, eaves, 0.045, TRIM);
    face.block(face.width - 0.15, 0.42, face.width + 0.02, eaves, 0.045, TRIM);
    face.block(0, 0.42, face.width, 0.56, 0.05, TRIM);
  }
  const window = (face: Face, u: number, wide: number, lit = false, shutters = true) => {
    face.window(u, 0.98, wide, 1.32, { frame: TRIM, panes: [2, 3], glass: lit ? LAMP_GLASS : GLASS, depth: 0.12 });
    m.fine(() => {
      // Carved boards above, and shutters beside.
      face.slab([[u - wide / 2 - 0.24, 2.42], [u + wide / 2 + 0.24, 2.42], [u + wide / 2 + 0.2, 2.53], [u + wide * 0.22, 2.56], [u, 2.72], [u - wide * 0.22, 2.56], [u - wide / 2 - 0.2, 2.53]], 0.09, TRIM);
      if (!shutters) return;
      for (const side of [-1, 1]) {
        const at = u + side * (wide / 2 + 0.42);
        face.block(at - 0.24, 0.96, at + 0.24, 2.32, 0.05, SHUTTER);
        for (const z of [1.12, 1.62, 2.08]) face.block(at - 0.2, z, at + 0.2, z + 0.07, 0.07, SHUTTER, 0.05);
      }
    });
  };
  // Under the eaves in front, from left to right.
  window(front, 1.75, 0.95);
  front.door(DOOR - west, 0.28, 0.98, 2.05, DOOR_WOOD, { frame: TRIM, leaves: 1, depth: 0.14 });
  window(front, 7.35, 1.0, true, false);
  window(front, 9.75, 1.0, false, false);
  for (const u of [1.6, 4.9]) window(right, u, 0.95, u > 2);
  for (const u of [1.6, 4.9]) window(left, u, 0.95);
  for (const u of [2, 5.5, 9]) window(back, u, 0.95);
  for (const face of [right, left]) {
    const attic = face.width / 2;
    face.window(attic, 3.55, 0.8, 0.95, { frame: TRIM, panes: [2, 2], depth: 0.1 });
    face.block(0, eaves - 0.06, face.width, eaves + 0.1, 0.07, TRIM);
    gableEnd(m, face, eaves, ridge, 0.55, attic);
  }
  // The chimney, with a cap.
  m.box(3.0, 8.35, 3.65, 9.0, 4.9, 7.0, BRICK);
  m.box(2.94, 8.29, 3.71, 9.06, 6.82, 6.94, BRICK);
  m.box(3.12, 8.47, 3.53, 8.88, 7.0, 7.12, skin(0x2a2624));
  m.fine(() => {
    // The gutter, and the pipe that fills the barrel.
    const lip = eaves - 0.55 * ((ridge - eaves) / 3.25) - 0.13;
    const y = south - 0.62;
    m.limb([west - 0.55, y, lip - 0.02], [east + 0.55, y, lip + 0.04], 0.06, 0.06, ZINC, 10);
    const pipe: Point3[] = [[west - 0.38, y, lip], [west - 0.38, y, lip - 0.12], [west - 0.14, south - 0.14, lip - 0.42], [west - 0.14, south - 0.14, 1.34], [-4.7, 4.93, 1.06]];
    for (let i = 1; i < pipe.length; i++) m.limb(pipe[i - 1]!, pipe[i]!, 0.042, 0.042, ZINC, 10);
    for (const z of [1.5, 2.0]) m.box(west - 0.19, south - 0.19, west - 0.02, south - 0.02, z, z + 0.04, ZINC);
    // A lamp and the number of the house beside the door.
    front.block(3.68, 1.85, 3.8, 2.06, 0.14, skin(0x2b2d2f));
    front.block(3.69, 1.74, 3.79, 1.86, 0.13, LAMP_GLASS, 0.03);
    front.block(5.2, 1.72, 5.42, 1.88, 0.03, skin(0x27527a));
  });
}

/** A step, a floor and a small roof on carved posts. */
function porch(m: Model): void {
  const [x0, x1, y0, y1] = [DOOR - 1, DOOR + 1, 4.35, HOUSE.south];
  m.walls(rectangle(x0, y0, x1, y1), 0, 0.28, DECK_WOOD, { stands: false });
  m.walls(rectangle(x0 + 0.3, y0 - 0.36, x1 - 0.3, y0), 0, 0.14, DECK_WOOD, { stands: false });
  m.gable(x0, y0, x1, y1, 2.42, 3.2, TILES, { along: 'y', ends: null, over: 0.2 });
  const face = m.faces(rectangle(x0, y0, x1, y1))[0]!;
  face.slab([[0, 2.42], [2, 2.42], [1, 3.16]], 0.02, OCHRE_LIGHT, -0.04);
  for (const x of [x0 + 0.08, x1 - 0.08]) {
    m.lathe(x, y0 + 0.08, [[0.07, 0.28], [0.07, 0.95], [0.045, 1.0], [0.065, 1.1], [0.045, 1.35], [0.06, 1.75], [0.045, 1.95], [0.07, 2.0], [0.07, 2.42]], TRIM, { sides: 10 });
    m.fine(() => {
      m.box(x - 0.03, y0 + 0.08, x + 0.03, y1, 1.08, 1.15, TRIM);
      m.box(x - 0.025, y0 + 0.08, x + 0.025, y1, 0.42, 0.47, TRIM);
      for (let y = y0 + 0.24; y < y1; y += 0.13) m.box(x - 0.012, y - 0.03, x + 0.012, y + 0.03, 0.47, 1.08, TRIM);
    });
  }
  m.box(x0, y0 - 0.02, x1, y0 + 0.1, 2.34, 2.46, TRIM);
}

/** A wooden floor in the sun, with seats round the table, and pots of flowers. */
function terrace(m: Model): void {
  const { west, south, east, north } = DECK;
  m.walls(rectangle(west, south, east, north), 0, 0.14, DECK_WOOD, { stands: false });
  const [x, y] = HOMESTEAD_SPOTS.table;
  m.fine(() => {
    for (const edge of [south, south + 0.02]) m.box(west - 0.02, edge - 0.03, east + 0.02, edge, 0.0001, 0.12, TIMBER);
    bench(m, x, y + 0.86, 0, 1.3, 0.14, true);
    for (const side of [-1, 1]) chair(m, x + side * 1.02, y + 0.02, side * 90, 0.14);
    for (const [px, py, size, seed] of [[2.55, 5.05, 1, 5], [6.6, 5.1, 1.15, 6], [6.65, 2.7, 0.85, 7], [2.5, 2.65, 0.75, 8]] as const) pot(m, px, py, 0.14, size, seed);
  });
}

/** A seat with a back at +y, turned by some degrees. */
function bench(m: Model, x: number, y: number, turn: number, wide: number, z: number, back: boolean): void {
  m.at(x, y, turn, () => {
    const half = wide / 2;
    for (const side of [-1, 1]) {
      m.box(side * (half - 0.12) - 0.03, -0.18, side * (half - 0.12) + 0.03, -0.12, z + 0.0001, z + 0.43, TIMBER);
      m.box(side * (half - 0.12) - 0.03, 0.14, side * (half - 0.12) + 0.03, 0.2, z + 0.0001, z + (back ? 0.88 : 0.43), TIMBER);
    }
    for (const row of [-0.17, -0.05, 0.07]) m.box(-half, row - 0.05, half, row + 0.05, z + 0.43, z + 0.46, TIMBER);
    if (back) for (const up of [0.6, 0.76]) m.box(-half, 0.115, half, 0.14, z + up, z + up + 0.11, TIMBER);
  });
}

const chair = (m: Model, x: number, y: number, turn: number, z: number) => bench(m, x, y, -turn, 0.46, z, true);

/** A pot of geraniums. */
function pot(m: Model, x: number, y: number, z: number, size: number, seed: number): void {
  const random = seeded(seed);
  m.lathe(x, y, ([[0.12, 0], [0.17, 0.26], [0.19, 0.26], [0.19, 0.31], [0.165, 0.31], [0.16, 0.28], [0.001, 0.28]] as const).map(([r, up]) => [r * size, z + up * size] as const), TERRACOTTA, { sides: 18 });
  tuft(m, x, y, z + 0.28 * size, 0.26 * size, 0.34 * size, 70, BUSH, random, 0.085 * size);
  const reds = petals(0xc93a3a, 0xd9524d, 0xb92e44);
  for (let i = 0; i < 9; i++) {
    const [turn, away] = [random() * 6.283, 0.2 * size * Math.sqrt(random())];
    bloom(m, x + Math.cos(turn) * away, y + Math.sin(turn) * away, z + (0.6 + 0.12 * random()) * size, 0.05 * size, 7, reds[i % 3]!, reds[(i + 1) % 3]!, random);
  }
}

function shed(m: Model): void {
  const { west, south, east, north, eaves, ridge } = SHED;
  const ring = rectangle(west, south, east, north);
  const [front, right, , left] = m.walls(ring, 0, eaves, OLD_WOOD, { cap: null }) as [Face, Face, Face, Face];
  m.gable(west, south, east, north, eaves, ridge, DARK_ROOF, { along: 'x', ends: OLD_WOOD, over: 0.3 });
  front.door(1.35, 0.05, 1.7, 1.9, TIMBER, { leaves: 2, depth: 0.06 });
  front.window(3.35, 1.0, 0.7, 0.7, { frame: TIMBER, panes: [2, 2], depth: 0.08 });
  for (const face of [right, left]) face.window(face.width / 2, 2.25, 0.4, 0.4, { frame: TIMBER, depth: 0.06 });
  // Firewood along its sunny side, out of the rain.
  const random = seeded(17);
  const [from, to, top] = [south + 0.15, north - 0.15, 1.55];
  m.solid(rectangle(east, from, east + 0.5, to), top);
  for (const y of [from - 0.05, to + 0.05]) m.box(east + 0.36, y - 0.04, east + 0.44, y + 0.04, 0, top + 0.2, TIMBER);
  m.quad([east, from - 0.2, 1.98], [east + 0.72, from - 0.2, 1.72], [east + 0.72, to + 0.2, 1.72], [east, to + 0.2, 1.98], DARK_ROOF);
  if (m.detail === 'far') m.box(east, from, east + 0.42, to, 0, top, PINE);
  m.fine(() => {
    const woods = [skin(0xc9a878), skin(0xb98f60), skin(0xd6b98c), skin(0xa88358)];
    for (let row = 0; row * 0.112 < top - 0.08; row++) {
      for (let y = from + 0.07 + (row % 2) * 0.062; y < to - 0.05; y += 0.125) {
        const [r, z, end] = [0.05 + 0.014 * random(), 0.07 + row * 0.112, east + 0.4 + 0.05 * random()];
        const turn = random() * 6.283;
        const wood = oneOf(woods, random);
        // Split logs have a corner.
        const split = random() < 0.55;
        const outline = Array.from({ length: 8 }, (_, k): Point => {
          const angle = turn + (k / 8) * 2 * Math.PI;
          const far = split && k < 3 ? r * 0.35 : r;
          return [y + Math.cos(angle) * far, z + Math.sin(angle) * far];
        });
        for (let k = 0; k < 8; k++) {
          const [[ay, az], [by, bz]] = [outline[k]!, outline[(k + 1) % 8]!];
          m.triangle([end, y, z], [end, ay, az], [end, by, bz], wood);
          m.quad([end, ay, az], [end - 0.2, ay, az], [end - 0.2, by, bz], [end, by, bz], split && k < 3 ? wood : BARK);
        }
      }
    }
    // A spade, a rake and a fork lean against the wall.
    for (const [u, tool] of [[2.62, 0], [2.78, 1], [3.94, 2]] as const) {
      const [x, y] = [west + u, south];
      m.limb([x, y - 0.36, 0.3], [x + 0.02, y - 0.03, 1.55], 0.016, 0.014, PINE, 8);
      if (tool === 0) m.box(x - 0.1, y - 0.42, x + 0.1, y - 0.4, 0.02, 0.32, ZINC);
      else {
        m.box(x - 0.2, y - 0.4, x + 0.2, y - 0.37, 0.27, 0.3, ZINC);
        for (let k = -4; k <= 4; k++) m.limb([x + k * 0.048, y - 0.385, 0.28], [x + k * 0.048, y - 0.42, tool === 1 ? 0.18 : 0.04], 0.005, 0.004, ZINC, 5);
      }
    }
    barrow(m, -12.1, 5.7, 200);
  });
}

function barrow(m: Model, x: number, y: number, turn: number): void {
  const green = skin(0x3d6a45);
  m.at(x, y, turn, () => {
    m.loft(rectangle(-0.25, -0.2, 0.25, 0.2), 0.28, rectangle(-0.46, -0.32, 0.42, 0.32), 0.62, green, { cap: SOIL, stands: false });
    for (const side of [-1, 1]) {
      m.limb([0.62, side * 0.12, 0.2], [-0.98, side * 0.3, 0.55], 0.018, 0.018, TIMBER, 8);
      m.limb([-0.3, side * 0.24, 0.42], [-0.36, side * 0.26, 0.01], 0.015, 0.015, ZINC, 6);
      m.limb([0.62, side * 0.05, 0.2], [0.62, side * 0.06, 0.2], 0.19, 0.19, skin(0x26272a), 18);
    }
    for (let k = 0; k < 18; k++) {
      const [a, b] = [(k / 18) * 6.283, ((k + 1) / 18) * 6.283];
      m.quad([0.62 + 0.19 * Math.cos(a), -0.05, 0.2 + 0.19 * Math.sin(a)], [0.62 + 0.19 * Math.cos(b), -0.05, 0.2 + 0.19 * Math.sin(b)], [0.62 + 0.19 * Math.cos(b), 0.05, 0.2 + 0.19 * Math.sin(b)], [0.62 + 0.19 * Math.cos(a), 0.05, 0.2 + 0.19 * Math.sin(a)], skin(0x26272a));
    }
  });
}

/** A round well with a small roof, a drum with a rope, and a bucket. */
function well(m: Model): void {
  const [x, y] = WELL;
  m.solid(circle(x, y, 0.62, 12), 0.82);
  m.lathe(x, y, [[0.62, -0.4], [0.62, 0.78], [0.66, 0.78], [0.66, 0.86], [0.42, 0.86], [0.42, 0.2]], STONE, { sides: 24, smooth: false });
  m.flat(circle(x, y, 0.42, 24), 0.3, skin(0x10171a, 'glass'));
  for (const side of [-1, 1]) m.box(x + side * 0.6 - 0.05, y - 0.05, x + side * 0.6 + 0.05, y + 0.05, 0.8, 1.9, TIMBER);
  m.at(x, y, 0, () => m.gable(-0.66, -0.55, 0.66, 0.55, 1.86, 2.3, TIMBER, { along: 'x', ends: null, over: 0.12 }));
  m.fine(() => {
    m.limb([x - 0.6, y, 1.35], [x + 0.6, y, 1.35], 0.07, 0.07, PINE, 12);
    m.limb([x + 0.6, y, 1.35], [x + 0.78, y, 1.35], 0.016, 0.016, ZINC, 8);
    m.limb([x + 0.78, y, 1.35], [x + 0.78, y - 0.2, 1.18], 0.016, 0.016, ZINC, 8);
    m.limb([x + 0.1, y - 0.07, 1.35], [x + 0.1, y - 0.07, 1.16], 0.008, 0.008, skin(0xb9a98a), 6);
    m.lathe(x + 0.1, y - 0.07, [[0.001, 0.9], [0.1, 0.9], [0.125, 1.14], [0.115, 1.14], [0.095, 0.93]], ZINC, { sides: 16 });
  });
}

/** Pickets all the way round, but for the gate and the section beside it, which can be zoomed into. */
function fence(m: Model): void {
  const { west, south, east, north } = PLOT;
  const run = (x: number, y: number, turn: number, sections: number) => {
    m.at(x, y, turn, () => {
      const long = sections * SECTION;
      m.solid(rectangle(0, -0.05, long, 0.05), 1);
      if (m.detail === 'far') m.box(0, -0.02, long, 0.02, 0.1, 0.94, PINE);
      m.fine(() => {
        const random = seeded(Math.round(x * 31 + y * 17 + turn));
        const [post, rail, front] = [0.045, 0.035, -0.0245];
        for (let i = 0; i <= sections; i++) m.box(i * SECTION - post, -post, i * SECTION + post, post, 0, 1.08, PINE);
        for (const z of [0.3, 0.8]) m.box(0, -0.008, long, 0.032, z - rail, z + rail, PINE);
        const woods = [PINE, skin(0xb39365), skin(0xa28255), skin(0xae8d60)];
        for (let i = 0; i < sections * 10; i++) {
          if (i % 10 === 0) continue;
          const [at, high] = [i * 0.14, 0.975 + 0.012 * (random() - 0.5)];
          const outline: Point[] = [[at - 0.045, 0.05], [at + 0.045, 0.05], [at + 0.045, high - 0.045], [at, high], [at - 0.045, high - 0.045]];
          const wood = oneOf(woods, random);
          const on = ([u, z]: Point, y: number): Point3 => [u, y, z];
          for (const [a, b, c] of [[0, 1, 2], [0, 2, 4], [4, 2, 3]] as const) {
            m.triangle(on(outline[a]!, front), on(outline[b]!, front), on(outline[c]!, front), wood);
            m.triangle(on(outline[a]!, -0.0095), on(outline[c]!, -0.0095), on(outline[b]!, -0.0095), wood);
          }
          outline.slice(1).forEach((a, k) => {
            const b = outline[(k + 2) % 5]!;
            m.quad(on(a, front), on(a, -0.0095), on(b, -0.0095), on(b, front), wood);
          });
        }
      });
    });
  };
  const [gate] = HOMESTEAD_SPOTS.gate;
  const [beside] = HOMESTEAD_SPOTS.posts;
  run(beside + SECTION / 2, south, 0, 12);
  run(west, south, 0, 7);
  run(east, south, 90, 18);
  run(east, north, 180, 21);
  run(west, north, -90, 18);
  // The gate and the section beside it are in the way too.
  m.solid(rectangle(gate - 0.7, south - 0.05, gate + 0.7, south + 0.05), 1.7);
  m.solid(rectangle(beside - 0.75, south - 0.05, beside + 0.7, south + 0.05), 1);
  // Fills up what the last section leaves.
  m.box(east - 21 * SECTION - 0.05, north - 0.04, west + 0.05, north + 0.04, 0.05, 0.95, PINE);
  m.fine(() => {
    // A box for letters.
    const x = gate - 1.25;
    m.box(x - 0.04, south - 0.28, x + 0.04, south - 0.2, 0, 1.12, TIMBER);
    m.box(x - 0.13, south - 0.42, x + 0.13, south - 0.12, 1.12, 1.36, skin(0x2f5d86));
    m.box(x - 0.09, south - 0.425, x + 0.09, south - 0.42, 1.28, 1.3, skin(0x14181c));
  });
}

// --- What grows -----------------------------------------------------------------

/** A dome of leaves. */
function tuft(m: Model, x: number, y: number, z: number, wide: number, high: number, count: number, looks: Skin[], random: Random, size: number): void {
  for (let i = 0; i < count; i++) {
    const [turn, up] = [random() * 2 * Math.PI, random()];
    const level = Math.sqrt(1 - up * up);
    const out: Point3 = [Math.cos(turn) * level, Math.sin(turn) * level, up];
    const far = 0.55 + 0.45 * random() ** 0.6;
    const at: Point3 = [x + out[0] * wide * far, y + out[1] * wide * far, z + out[2] * high * far];
    const along = unit([out[0] + (random() - 0.5) * 1.4, out[1] + (random() - 0.5) * 1.4, out[2] * 0.3 + (random() - 0.4)]);
    leaf(m, at, along, unit([out[0], out[1], out[2] + 0.35]), size * (0.75 + 0.5 * random()), size * 0.62, oneOf(looks, random));
  }
}

/** A flower seen from above or the side: petals round a middle. */
function bloom(m: Model, x: number, y: number, z: number, wide: number, count: number, look: Skin, heart: Skin, random: Random): void {
  const lean: Point3 = unit([(random() - 0.5) * 0.7, (random() - 0.5) * 0.7 - 0.25, 1]);
  const e = unit(cross(lean, [0, 1, 0.2]));
  const f = cross(lean, e);
  const on = (angle: number, far: number, lift: number): Point3 => {
    const [c, s] = [Math.cos(angle) * far, Math.sin(angle) * far];
    return [x + e[0] * c + f[0] * s + lean[0] * lift, y + e[1] * c + f[1] * s + lean[1] * lift, z + e[2] * c + f[2] * s + lean[2] * lift];
  };
  const normals: [Point3, Point3, Point3] = [lean, lean, lean];
  const step = (2 * Math.PI) / count;
  for (let i = 0; i < count; i++) m.triangle(on(i * step, wide * 0.1, 0), on((i + 0.1) * step, wide, wide * 0.16), on((i + 0.9) * step, wide, wide * 0.16), look, { normals });
  for (let i = 0; i < 3; i++) m.triangle(on(i * 2.09, wide * 0.26, wide * 0.1), on((i + 1) * 2.09, wide * 0.26, wide * 0.1), on(0, 0, wide * 0.18), heart, { normals });
}

function vegetables(m: Model): void {
  const [halfX, halfY] = PATCH;
  const random = seeded(29);
  COLUMNS.forEach((x, column) => ROWS.forEach((y, row) => {
    const [z, t] = [0.2, 0.035];
    for (const side of [-1, 1]) {
      m.box(x + side * halfX - t / 2, y - halfY, x + side * halfX + t / 2, y + halfY, 0, z + 0.04, TIMBER);
      m.box(x - halfX, y + side * halfY - t / 2, x + halfX, y + side * halfY + t / 2, 0, z + 0.04, TIMBER);
    }
    m.box(x - halfX, y - halfY, x + halfX, y + halfY, 0.0001, z, SOIL);
    m.fine(() => {
      const plants = (across: number, along: number, draw: (px: number, py: number) => void) => {
        for (let i = 0; i < across; i++) for (let k = 0; k < along; k++) draw(x - halfX + ((i + 0.5) / across) * 2 * halfX + 0.03 * (random() - 0.5), y - halfY + ((k + 0.5) / along) * 2 * halfY + 0.04 * (random() - 0.5));
      };
      const crop = (row * 4 + column) % 8;
      if (crop === 0) beans(m, x, y, z, random);
      else if (crop === 1) tomatoes(m, x, y, z, random);
      else if (crop === 2 || crop === 7) {
        // Cabbages: wide leaves round a head.
        plants(2, 5, (px, py) => {
          m.ball(px, py, z + 0.13, 0.11, 0.11, 0.1, CABBAGE[0]!, { detail: 10 });
          for (let i = 0; i < 13; i++) {
            const [turn, up] = [i * 2.4 + random(), 0.15 + 0.6 * (i / 13)];
            const out: Point3 = unit([Math.cos(turn), Math.sin(turn), up]);
            leaf(m, [px + 0.05 * out[0], py + 0.05 * out[1], z + 0.03 + 0.05 * up], out, unit([-out[0] * up, -out[1] * up, 1]), 0.24 - 0.05 * up, 0.22, CABBAGE[i % 3]!);
          }
        });
      } else if (crop === 3) {
        // Onions.
        plants(5, 13, (px, py) => {
          for (let i = 0; i < 5; i++) blade(m, px, py, z, 0.24 + 0.14 * random(), 0.016, random, CROPS[1]!, 0.5);
        });
      } else if (crop === 5) {
        // Carrots, with feathery leaves.
        plants(4, 14, (px, py) => tuft(m, px, py, z, 0.09, 0.2, 12, CROPS, random, 0.075));
      } else {
        // Lettuce, green and red.
        const red = greens(0x7d4a44, 0x8c5c4a, 0x6b7a42);
        plants(3, 8, (px, py) => {
          const looks = Math.round((py - y + halfY) / 0.4) % 2 ? red : greens(0x9cc261, 0x86b14f, 0xacce74);
          for (let i = 0; i < 16; i++) {
            const [turn, up] = [i * 2.4, 0.25 + 1.2 * (i / 16)];
            const out: Point3 = unit([Math.cos(turn), Math.sin(turn), up]);
            leaf(m, [px, py, z + 0.01], out, unit([-out[0] * up, -out[1] * up, 1]), 0.16, 0.13, looks[i % 3]!);
          }
        });
      }
    });
    if (m.detail === 'far') m.box(x - halfX + 0.1, y - halfY + 0.1, x + halfX - 0.1, y + halfY - 0.1, z, z + (row * 4 + column < 2 ? 1.2 : 0.2), CROPS[0]!);
  }));
}

/** Beans climb up poles that are tied together at the top. */
function beans(m: Model, x: number, y: number, z: number, random: Random): void {
  for (const end of [-0.85, 0.85]) {
    const top: Point3 = [x, y + end, 2.05];
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * 2 * Math.PI;
      const foot: Point3 = [x + 0.45 * Math.cos(turn), y + end + 0.45 * Math.sin(turn), z];
      const over: Point3 = [top[0] - (foot[0] - top[0]) * 0.12, top[1] - (foot[1] - top[1]) * 0.12, 2.24];
      m.limb(foot, over, 0.012, 0.009, PINE, 6);
      for (let k = 0; k < 55; k++) {
        const share = random() ** 1.15;
        const at: Point3 = [foot[0] + (top[0] - foot[0]) * share, foot[1] + (top[1] - foot[1]) * share, z + (2.05 - z) * share];
        const out = unit([Math.cos(turn) + random() - 0.5, Math.sin(turn) + random() - 0.5, 0.3 + 0.3 * random()]);
        leaf(m, at, unit([out[0], out[1], -0.35]), out, 0.1, 0.09, oneOf(CROPS, random));
      }
      for (let k = 0; k < 4; k++) {
        const share = 0.3 + 0.6 * random();
        bloom(m, foot[0] + (top[0] - foot[0]) * share + 0.05 * Math.cos(turn), foot[1] + (top[1] - foot[1]) * share + 0.05 * Math.sin(turn), z + (2.05 - z) * share, 0.022, 5, FRUIT, FRUIT, random);
      }
    }
  }
}

function tomatoes(m: Model, x: number, y: number, z: number, random: Random): void {
  for (const side of [-0.3, 0.3]) {
    for (let k = 0; k < 4; k++) {
      const [px, py] = [x + side, y - 1.2 + k * 0.8];
      m.limb([px, py, z], [px, py, 1.55], 0.012, 0.012, PINE, 6);
      for (let i = 0; i < 80; i++) {
        const [turn, up] = [random() * 6.283, random()];
        const out = unit([Math.cos(turn), Math.sin(turn), 0.25]);
        const wide = 0.24 * Math.sin(Math.PI * (0.12 + 0.8 * up));
        leaf(m, [px + out[0] * wide * random(), py + out[1] * wide * random(), z + 0.12 + 1.15 * up], unit([out[0], out[1], -0.5 + 0.5 * random()]), out, 0.15, 0.08, oneOf(BUSH, random));
      }
      const ripe = [skin(0xc8321f), skin(0xd4552a), skin(0x8fa03c)];
      for (let i = 0; i < 9; i++) {
        const [turn, up] = [random() * 6.283, 0.35 + 0.6 * random()];
        m.ball(px + 0.18 * Math.cos(turn), py + 0.18 * Math.sin(turn), z + up, 0.036, 0.036, 0.032, ripe[i % 3]!, { detail: 8 });
      }
    }
  }
}

function flowers(m: Model): void {
  m.fine(() => {
    const random = seeded(43);
    const daisy = petals(0xf4f1e6);
    const yellow = petals(0xe9b93a);
    const lavender = petals(0x8a72b8, 0x7a62a8, 0x9b86c4);
    const mixed = petals(0xd8574f, 0xe58a3c, 0xe7b8cf, 0xc65a8e, 0xf0d9e4);
    const stem = (x: number, y: number, z: number) => {
      const up: Point3 = [0, 0, 1];
      m.triangle([x - 0.004, y, 0], [x + 0.004, y, 0], [x, y, z], CROPS[2]!, { normals: [up, up, up] });
    };
    // Lavender and daisies beside the path from the gate.
    const path = DOOR - 8 * PACE;
    for (const side of [-1, 1]) {
      for (let y = -10.5; y < -3.7; y += 0.62) {
        const x = path + side * (0.62 + 0.06 * random());
        if (Math.round(y * 1.6) % 3 === 0) {
          tuft(m, x, y, 0, 0.24, 0.24, 50, BUSH, random, 0.075);
          for (let i = 0; i < 15; i++) {
            const [px, py, z] = [x + (random() - 0.5) * 0.46, y + (random() - 0.5) * 0.46, 0.26 + 0.14 * random()];
            stem(px, py, z);
            bloom(m, px, py, z, 0.034, 9, daisy[0]!, yellow[0]!, random);
          }
        } else {
          tuft(m, x, y, 0, 0.22, 0.2, 45, greens(0x7d9270, 0x8b9f7d), random, 0.085);
          for (let i = 0; i < 34; i++) {
            const [turn, lean] = [random() * 6.283, 0.3 * Math.sqrt(random())];
            const foot: Point3 = [x + Math.cos(turn) * lean * 0.5, y + Math.sin(turn) * lean * 0.5, 0.12];
            const out = unit([Math.cos(turn) * lean, Math.sin(turn) * lean, 0.55]);
            leaf(m, [foot[0] + out[0] * 0.18, foot[1] + out[1] * 0.18, foot[2] + out[2] * 0.18], out, unit([Math.cos(turn), Math.sin(turn), 0.6]), 0.15, 0.022, oneOf(lavender, random));
          }
        }
      }
    }
    // Two more beds beside the one that can be zoomed into.
    for (const x of [4.05, 5.65]) {
      const y = 0.55;
      for (const side of [-1, 1]) {
        m.box(x - 0.65, y + side * 0.38 - 0.02, x + 0.65, y + side * 0.38 + 0.02, 0, 0.11, TIMBER);
        m.box(x + side * 0.63 - 0.02, y - 0.38, x + side * 0.63 + 0.02, y + 0.38, 0, 0.11, TIMBER);
      }
      m.box(x - 0.62, y - 0.36, x + 0.62, y + 0.36, 0.0001, 0.08, SOIL);
      for (let i = 0; i < 46; i++) {
        const [px, py, z] = [x + (random() - 0.5) * 1.1, y + (random() - 0.5) * 0.6, 0.26 + 0.2 * random()];
        stem(px, py, z);
        bloom(m, px, py, z, 0.04 + 0.015 * random(), 8, oneOf(mixed, random), yellow[0]!, random);
        tuft(m, px, py, 0.08, 0.07, 0.12, 6, CROPS, random, 0.075);
      }
    }
    // Hollyhocks and hydrangeas under the windows.
    for (const [x, y] of [[-3.55, 5.1], [-3.1, 5.15], [-1.2, 5.12]] as const) {
      const high = 1.5 + 0.4 * random();
      m.limb([x, y, 0], [x + 0.05, y - 0.04, high], 0.012, 0.007, CROPS[2]!, 6);
      tuft(m, x, y, 0, 0.26, 0.5, 40, BUSH, random, 0.14);
      const look = oneOf(mixed, random);
      for (let i = 0; i < 13; i++) bloom(m, x + 0.05 * Math.cos(i * 2.4), y - 0.07 + 0.04 * Math.sin(i * 2.4), 0.55 + (high - 0.55) * (i / 12), 0.06 - 0.03 * (i / 12), 6, look, yellow[0]!, random);
    }
    for (const x of [-2.45, -1.8]) {
      tuft(m, x, 5.02, 0, 0.4, 0.62, 130, BUSH, random, 0.13);
      for (let i = 0; i < 11; i++) {
        const [turn, up] = [random() * 6.283, 0.35 + 0.6 * random()];
        const level = Math.sqrt(1 - up * up);
        tuft(m, x + 0.38 * level * Math.cos(turn), 5.02 + 0.38 * level * Math.sin(turn), 0.62 * up - 0.02, 0.085, 0.07, 26, petals(0x9fb4dc, 0xb7c6e6, 0x8aa0d2), random, 0.036);
      }
    }
  });
}

/** Beehives, a bench under the apple tree, and a can for water beside the barrel. */
function yard(m: Model): void {
  for (const [i, [x, y]] of ([[11.4, 10.9], [12.6, 10.6], [13.5, 9.9]] as const).entries()) {
    const paint = skin([0x5d86a8, 0xd9b04a, 0xc9c4b4][i]!, 'boards');
    m.solid(rectangle(x - 0.26, y - 0.26, x + 0.26, y + 0.26), 0.95);
    for (const [px, py] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]] as const) m.box(x + px - 0.025, y + py - 0.025, x + px + 0.025, y + py + 0.025, 0, 0.26, TIMBER);
    m.box(x - 0.24, y - 0.24, x + 0.24, y + 0.24, 0.25, 0.56, paint);
    m.box(x - 0.235, y - 0.235, x + 0.235, y + 0.235, 0.57, 0.82, paint);
    m.box(x - 0.28, y - 0.28, x + 0.28, y + 0.28, 0.82, 0.88, ZINC);
    m.fine(() => {
      m.box(x - 0.13, y - 0.246, x + 0.13, y - 0.24, 0.28, 0.305, skin(0x18130f));
      m.box(x - 0.2, y - 0.33, x + 0.2, y - 0.24, 0.255, 0.27, TIMBER);
    });
  }
  m.fine(() => {
    bench(m, 11.4, -2.35, 180, 1.5, 0, true);
    const can = skin(0x4f7f63);
    const [x, y] = [-5.55, 4.62];
    m.lathe(x, y, [[0.1, 0], [0.105, 0.02], [0.105, 0.24], [0.07, 0.27], [0.07, 0.255], [0.001, 0.2]], can, { sides: 18 });
    m.limb([x - 0.09, y, 0.06], [x - 0.34, y - 0.02, 0.33], 0.02, 0.012, can, 8);
    m.limb([x - 0.34, y - 0.02, 0.33], [x - 0.38, y - 0.02, 0.345], 0.012, 0.035, can, 10);
    const handle = Array.from({ length: 9 }, (_, i): Point3 => [x + 0.02 + 0.13 * Math.sin((i / 8) * Math.PI), y, 0.08 + 0.26 * (i / 8)]);
    for (let i = 1; i < handle.length; i++) m.limb(handle[i - 1]!, handle[i]!, 0.009, 0.009, can, 6);
    // Apples that have fallen.
    const random = seeded(71);
    for (let i = 0; i < 9; i++) {
      const [turn, away] = [random() * 6.283, 0.5 + 1.3 * random()];
      m.ball(11.7 + away * Math.cos(turn), -0.9 + away * Math.sin(turn), 0.03, 0.035, 0.035, 0.032, i % 3 ? FRUIT : skin(0xb9b04a), { detail: 8 });
    }
  });
}

/** Grows a tree. */
function growTree(m: Model, { at: [x, y], height, low, wide, kind }: Tree, seed: number): void {
  const random = seeded(seed);
  const near = m.detail === 'near';
  const thick = kind === 'apple' ? 0.13 : 0.02 * height + 0.02;
  m.solid(circle(x, y, thick + 0.08, 8), low);
  if (m.detail === 'solid') {
    // How tall it is counts, even so.
    m.height = Math.max(m.height, height);
    return;
  }
  const bark = kind === 'birch' ? BIRCH_BARK : BARK;
  const lean = (z: number): Point3 => [x + 0.12 * Math.sin(z * 0.5 + seed), y + 0.12 * Math.sin(z * 0.4 + seed * 2), z];
  const end = kind === 'apple' ? low + 0.5 : height * 0.96;
  const pieces = kind === 'apple' ? 3 : 7;
  for (let i = 0; i < pieces; i++) {
    const [from, to] = [i / pieces, (i + 1) / pieces];
    const girth = (share: number) => thick * (1 - (kind === 'apple' ? 0.35 : 0.93) * share);
    m.limb(i === 0 ? [x, y, -0.2] : lean(from * end), lean(to * end), girth(from) * (i === 0 ? 1.25 : 1), girth(to), bark, 10);
  }
  if (kind === 'birch' && near) {
    for (let i = 0; i < 26; i++) {
      const z = 0.3 + (low + 1.5) * random();
      const [cx, cy] = lean(z);
      const [turn, r] = [random() * 6.283, thick * (1 - 0.93 * (z / end)) + 0.004];
      const on = (angle: number, up: number): Point3 => [cx + r * Math.cos(angle), cy + r * Math.sin(angle), z + up];
      m.quad(on(turn, 0), on(turn + 0.7, 0.01), on(turn + 0.7, 0.035), on(turn, 0.03), BIRCH_MARK);
    }
  }

  if (kind === 'spruce') {
    // Branches in rings, each a fan of twigs that hang a little.
    const rings = near ? 22 : 9;
    for (let i = 0; i < rings; i++) {
      const share = i / rings;
      const z = low + (height - low) * share;
      const reach = wide * (1 - share) ** 0.85 + 0.12;
      const branches = near ? Math.round(9 + 7 * (1 - share)) : 7;
      for (let b = 0; b < branches; b++) {
        const turn = i * 1.7 + (b / branches) * 2 * Math.PI + 0.25 * random();
        const far = reach * (0.8 + 0.25 * random());
        const steps = near ? 5 : 2;
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.3) / steps;
          const at: Point3 = [x + Math.cos(turn) * far * t, y + Math.sin(turn) * far * t, z - 0.3 * far * t * t + 0.1 * t];
          const out = unit([Math.cos(turn), Math.sin(turn), 0.55]);
          for (const side of near ? [-0.75, 0.75, 0] : [0]) {
            const along = unit([Math.cos(turn + side), Math.sin(turn + side), -0.28]);
            leaf(m, at, along, out, (far / steps) * 1.15 * (near ? 1.1 : 1.6), (far / steps) * (near ? 0.5 : 1.3), oneOf(SPRUCE, random));
          }
        }
      }
    }
    return;
  }

  // Boughs, each with clouds of leaves at its end and along it.
  const looks = { broad: LINDEN, birch: BIRCH, apple: APPLE }[kind];
  const boughs = kind === 'apple' ? 9 : 17;
  const clouds: { at: Point3; size: number }[] = [];
  for (let i = 0; i < boughs; i++) {
    const share = kind === 'apple' ? 0.5 + 0.5 * random() : i / boughs;
    const z = kind === 'apple' ? low - 0.1 + 0.55 * share : low * 0.8 + (height * 0.86 - low * 0.8) * share;
    const turn = i * 2.4 + 0.5 * random();
    // Widest at about a third of its crown.
    const reach = kind === 'apple' ? wide * (0.72 + 0.2 * random()) : wide * Math.sin(Math.PI * (0.22 + 0.7 * share)) * (0.72 + 0.25 * random());
    const rise = kind === 'apple' ? (height - low) * (0.25 + 0.5 * random()) : reach * (kind === 'birch' ? 0.55 : 0.42);
    const from = lean(Math.min(z, end));
    const tip: Point3 = [from[0] + Math.cos(turn) * reach, from[1] + Math.sin(turn) * reach, from[2] + rise];
    const mid: Point3 = [from[0] + Math.cos(turn) * reach * 0.5, from[1] + Math.sin(turn) * reach * 0.5, from[2] + rise * 0.62];
    const girth = thick * (kind === 'apple' ? 0.5 : 0.34) * (1 - 0.6 * share);
    m.limb(from, mid, girth, girth * 0.6, bark, 6);
    m.limb(mid, tip, girth * 0.6, girth * 0.22, bark, 5);
    const size = kind === 'birch' ? 0.75 : kind === 'apple' ? 0.68 : 1.15;
    clouds.push({ at: tip, size: size * (0.85 + 0.35 * random()) }, { at: mid, size: size * (0.7 + 0.3 * random()) });
    if (kind === 'broad') clouds.push({ at: [(tip[0] + from[0]) / 2 + 0.5 * (random() - 0.5), (tip[1] + from[1]) / 2 + 0.5 * (random() - 0.5), tip[2] + 0.35], size: size * 0.9 });
  }
  clouds.push({ at: [...lean(Math.min(end, height * 0.9)).slice(0, 2), height - 0.6] as unknown as Point3, size: kind === 'apple' ? 0.8 : 0.9 });
  const each = near ? { broad: 88, birch: 92, apple: 100 }[kind] : 9;
  const long = { broad: 0.25, birch: 0.18, apple: 0.13 }[kind] * (near ? 1 : 3.4);
  const crown: Point3 = [x, y, low + (height - low) * 0.42];
  for (const { at, size } of clouds) {
    for (let i = 0; i < each; i++) {
      const [turn, up] = [random() * 2 * Math.PI, 2 * random() - 1];
      const level = Math.sqrt(1 - up * up);
      const way: Point3 = [Math.cos(turn) * level, Math.sin(turn) * level, up];
      const far = size * random() ** 0.42;
      const spot: Point3 = [at[0] + way[0] * far, at[1] + way[1] * far, at[2] + way[2] * far * 0.72 - (kind === 'birch' ? 0.35 * random() : 0)];
      // Lit partly as its own cloud, and partly as the whole crown.
      const whole = unit([spot[0] - crown[0], spot[1] - crown[1], spot[2] - crown[2]]);
      const out = unit([way[0] * 0.6 + whole[0] * 0.6, way[1] * 0.6 + whole[1] * 0.6, way[2] * 0.6 + whole[2] * 0.6 + 0.25]);
      const along = kind === 'birch' ? unit([way[0] * 0.5, way[1] * 0.5, -0.9]) : unit([way[0] + (random() - 0.5) * 1.6, way[1] + (random() - 0.5) * 1.6, (random() - 0.6) * 1.2]);
      leaf(m, spot, along, out, long * (0.75 + 0.5 * random()), long * 0.72, oneOf(looks, random));
    }
    if (kind === 'apple' && near) {
      for (let i = 0; i < 4; i++) {
        const [turn, up] = [random() * 2 * Math.PI, -0.75 * random()];
        const level = Math.sqrt(1 - up * up);
        m.ball(at[0] + Math.cos(turn) * level * size * 0.92, at[1] + Math.sin(turn) * level * size * 0.92, at[2] + up * size * 0.72, 0.042, 0.042, 0.038, i % 3 ? FRUIT : skin(0xb9a942), { detail: 8 });
      }
    }
  }
}

/** Currants along the fence, a lilac at the corner of the house, and a few wild ones outside. */
function bushes(m: Model): void {
  const random = seeded(83);
  const near = m.detail === 'near';
  if (m.detail === 'solid') return;
  const bush = (x: number, y: number, wide: number, high: number, looks: Skin[]) => {
    const count = near ? Math.round(330 * wide) : Math.round(26 * wide);
    tuft(m, x, y, 0.02, wide, high, count, looks, random, near ? 0.15 : 0.5);
    if (near) for (let i = 0; i < 6; i++) m.limb([x + 0.05 * Math.cos(i), y + 0.05 * Math.sin(i), 0], [x + wide * 0.6 * Math.cos(i * 1.05), y + wide * 0.6 * Math.sin(i * 1.05), high * 0.7], 0.012, 0.006, BARK, 5);
  };
  for (let y = -4.6; y < 8.5; y += 1.45) bush(13.75, y, 0.58 + 0.12 * random(), 1.05 + 0.15 * random(), BUSH);
  bush(8.15, 11.3, 1.05, 2.5, LINDEN);
  bush(-5.3, 12.6, 0.95, 1.7, BUSH);
  for (const [x, y, wide] of [[-18.4, 3.2, 1.1], [-17.2, -2.4, 0.8], [18.6, -2.2, 1.2], [17.4, 1.4, 0.8], [-20.4, 17.5, 1.4], [12.6, 20.4, 1.3], [21.2, 11.2, 1.3], [-8.2, 21, 1.2]] as const) bush(x, y, wide, wide * 1.3, random() < 0.5 ? BUSH : LINDEN);
}

/** Grass: short on the lawn, longer where the mower does not reach, and tall with flowers in it outside. */
function grass(m: Model): void {
  m.fine(() => {
    const random = seeded(97);
    const inPlot = { x0: PLOT.west + 0.1, y0: PLOT.south + 0.1, x1: PLOT.east - 0.1, y1: PLOT.north - 0.1 };
    for (let i = 0; i < 26_000; i++) {
      const [x, y] = [inPlot.x0 + random() * (inPlot.x1 - inPlot.x0), inPlot.y0 + random() * (inPlot.y1 - inPlot.y0)];
      if (!isBare(x, y)) blade(m, x, y, 0, 0.035 + 0.04 * random(), 0.011, random, oneOf(BLADES, random), 0.8);
    }
    /** Along an edge that the mower cannot get right up to. */
    const along = (x0: number, y0: number, x1: number, y1: number, density: number, high: number, spread = 0.13) => {
      const count = Math.round(Math.hypot(x1 - x0, y1 - y0) * density);
      for (let i = 0; i < count; i++) {
        const t = random();
        const [x, y] = [x0 + (x1 - x0) * t + (random() - 0.5) * 2 * spread, y0 + (y1 - y0) * t + (random() - 0.5) * 2 * spread];
        if (!isBare(x, y)) blade(m, x, y, -0.005, high * (0.45 + 0.75 * random()), 0.013, random, oneOf(BLADES, random));
      }
    };
    const round = ({ x0, y0, x1, y1 }: (typeof BARE)[number], density: number, high: number, spread?: number) => {
      along(x0, y0, x1, y0, density, high, spread);
      along(x1, y0, x1, y1, density, high, spread);
      along(x1, y1, x0, y1, density, high, spread);
      along(x0, y1, x0, y0, density, high, spread);
    };
    for (const one of BARE) round(one, 34, 0.085, 0.07);
    round(inPlot, 60, 0.2);
    for (const { at: [x, y] } of TREES) for (let i = 0; i < 90; i++) blade(m, x + (random() - 0.5) * 0.9, y + (random() - 0.5) * 0.9, 0, 0.09 + 0.1 * random(), 0.013, random, oneOf(BLADES, random));

    // The meadow. Lower in front, where one stands to look at the fence.
    const wild = [petals(0xf2efe4)[0]!, petals(0x5f7fc4)[0]!, petals(0xc9483c)[0]!, petals(0xe3c04a)[0]!, petals(0xb98ac4)[0]!];
    const middle = (LANE.south + LANE.north) / 2;
    for (let i = 0; i < 30_000; i++) {
      const [turn, far] = [random() * 2 * Math.PI, Math.sqrt(random())];
      const [x, y] = [25.6 * far * Math.cos(turn), 0.6 + 23.6 * far * Math.sin(turn)];
      if (within(x, y, inPlot, 0.25)) continue;
      const wander = 0.35 * Math.sin(x * 0.13 + 1) + 0.12 * Math.sin(x * 0.41);
      const track = Math.abs(y - middle - wander);
      if (track > 0.36 && track < 1.28) continue;
      if (x > -5.6 && x < -3.1 && y > -14 && y < -11) continue;
      const front = y < PLOT.south && y > LANE.south - 1;
      const high = front ? 0.09 + 0.1 * random() : (0.24 + 0.36 * random()) * (0.65 + 0.5 * Math.sin(x * 0.7 + 1.3 * Math.sin(y * 0.5)) ** 2);
      blade(m, x, y, -0.05, high, front ? 0.014 : 0.02, random, oneOf(front ? BLADES : TALL, random), 0.5);
      if (!front && i % 23 === 0) bloom(m, x, y, high * 0.95, 0.028, 6, oneOf(wild, random), wild[3]!, random);
    }
  });
}

/** What the things that open up keep in the shade. They are drawn elsewhere, so here they are only blocks. */
function shadows(m: Model): void {
  m.shadeOf(() => {
    const at = (name: keyof typeof HOMESTEAD_SPOTS, draw: () => void) => {
      const [x, y, z] = HOMESTEAD_SPOTS[name];
      m.at(x, y, 0, draw, z + 0.0001);
    };
    const wood = PINE;
    at('table', () => {
      m.box(-0.6, -0.4, 0.6, 0.4, 0.73, 0.76, wood);
      for (const x of [-0.52, 0.52]) for (const y of [-0.32, 0.32]) m.box(x - 0.03, y - 0.03, x + 0.03, y + 0.03, 0.01, 0.73, wood);
    });
    at('sandpit', () => {
      for (const side of [-0.825, 0.825]) {
        m.box(-0.85, side - 0.025, 0.85, side + 0.025, 0.01, 0.22, wood);
        m.box(side - 0.025, -0.85, side + 0.025, 0.85, 0.01, 0.22, wood);
      }
    });
    at('gate', () => {
      for (const x of [-0.65, 0.65]) m.box(x - 0.03, -0.03, x + 0.03, 0.03, 0.01, 1.75, wood);
      for (const z of [0.18, 1.08, 1.6]) m.box(-0.62, -0.02, 0.62, 0.02, z - 0.025, z + 0.025, wood);
      for (let i = 0; i < 9; i++) m.box(-0.532 + i * 0.13, -0.012, -0.508 + i * 0.13, 0.012, 0.1, 1.7, wood);
    });
    at('path', () => m.ball(0.68, 0.05, 0.12, 0.42, 0.36, 0.4, wood));
    at('frame', () => m.box(-0.6, -0.4, 0.6, 0.4, 0.01, 0.34, wood));
    at('tree', () => {
      m.limb([0, 0.35, 0], [0.02, 0.36, 2.3], 0.035, 0.012, wood);
      const random = seeded(61);
      for (let i = 0; i < 260; i++) {
        const [turn, up, far] = [random() * 6.283, random(), Math.sqrt(random())];
        const wide = (0.68 - 0.35 * up) * far;
        leaf(m, [wide * Math.cos(turn), 0.36 + wide * Math.sin(turn), 1.25 + 1.2 * up], unit([Math.cos(turn), Math.sin(turn), -0.4]), [0, 0, 1], 0.11, 0.1, wood);
      }
    });
    at('bed', () => m.box(-0.65, -0.4, 0.65, 0.4, 0.01, 0.13, wood));
    at('tub', () => m.lathe(0, 0, [[0.285, 0.01], [0.35, 0.47], [0.285, 0.94], [0.001, 0.93]], wood));
    at('posts', () => {
      for (const x of [-0.7, 0.7]) m.box(x - 0.045, -0.045, x + 0.045, 0.045, 0.01, 1.08, wood);
      for (const z of [0.3, 0.8]) m.box(-0.66, 0, 0.66, 0.03, z - 0.035, z + 0.035, wood);
      for (let i = 0; i < 9; i++) m.box(-0.605 + i * 0.14, -0.025, -0.515 + i * 0.14, -0.01, 0.05, 0.96, wood);
    });
    at('bin', () => m.box(-0.5, -0.5, 0.5, 0.5, 0.01, 0.8, wood));
    at('bench', () => {
      m.box(-1.25, -0.35, 1.25, 0.35, 0.766, 0.8, wood);
      for (const x of [-1.02, 1.02]) for (const y of [-0.22, 0.22]) m.box(x - 0.035, y - 0.035, x + 0.035, y + 0.035, 0.01, 0.76, wood);
    });
    // The panel, and its two neighbours.
    for (const x of [-1.24, 0, 1.24]) {
      at('rack', () => m.quad([x - 0.56, -0.66, 0.35], [x + 0.56, -0.66, 0.35], [x + 0.56, 0.74, 1.33], [x - 0.56, 0.74, 1.33], wood));
    }
  });
}

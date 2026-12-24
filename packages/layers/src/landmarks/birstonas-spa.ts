import { urn, words } from './classic';
import { arc, circle, CORNICE, GLASS, opening, PLINTH, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Point3 } from './model';
import { BRONZE, DARK, DARK_METAL, floor, METAL, robed } from './parts';

/** Buildings of the spa in Birštonas. */

/** Any fixed scatter from 0 to 1 will do. */
const pick = (i: number, n: number): number => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
const on = (r: number, degrees: number, z: number): Point3 => [r * Math.cos((degrees * Math.PI) / 180), r * Math.sin((degrees * Math.PI) / 180), z];

export function birstonasTower(m: Model): void {
  const larch = skin(0x9a7a58, 'slats');
  const steel = skin(0x54585a);
  const half = 3.3;
  m.walls(rectangle(-half, -half, half, half), 0, 45, larch, { cap: skin(0x8a7a66, 'boards') }).forEach((side, turn) => {
    // Triangular openings, each floor pointing the other way. The stairs show through them.
    for (let level = 0; level < 13; level++) {
      const z = 3.2 + level * 3.2;
      const right = (level + turn) % 2 === 0;
      const outline: Point[] = right ? [[1.2, z], [5.6, z], [5.6, z + 2.5]] : [[1, z], [5.4, z], [1, z + 2.5]];
      const inside = side.recess(outline, 0.9, DARK, larch);
      m.fine(() => {
        const [low, high] = right ? [[1.4, z + 0.1], [5.4, z + 2.1]] as const : [[5.2, z + 0.1], [1.2, z + 2.1]] as const;
        m.limb(side.point(low[0], low[1], -0.75), side.point(high[0], high[1], -0.75), 0.09, 0.09, steel, 6);
      });
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % 3]!;
        m.limb(side.point(...a, 0.02), side.point(...b, 0.02), 0.06, 0.06, steel, 4);
      });
      void inside;
    }
    if (turn === 1) side.door(half, 0, 1.5, 2.4, DARK_METAL, { frame: steel });
    side.block(0, 44.7, 2 * half, 45.05, 0.15, steel);
    // A rail of glass round the platform.
    side.block(0.1, 45.05, 2 * half - 0.1, 46.25, 0.02, GLASS, -0.03);
    side.block(0.1, 46.22, 2 * half - 0.1, 46.3, 0.06, steel, -0.06);
    m.fine(() => side.row(5, (u) => side.block(u - 0.03, 45.05, u + 0.03, 46.25, 0.05, steel, -0.05)));
  });
  for (const x of [-3.1, 3.1]) for (const y of [-3.1, 3.1]) m.box(x - 0.13, y - 0.13, x + 0.13, y + 0.13, 45, 48.1, steel);
  m.box(-0.9, -0.9, 0.9, 0.9, 45, 47.9, larch);
  const eaves = rectangle(-3.7, -3.7, 3.7, 3.7);
  m.quad([-3.7, 3.7, 47.9], [3.7, 3.7, 47.9], [3.7, -3.7, 47.9], [-3.7, -3.7, 47.9], larch);
  m.walls(eaves, 47.9, 48.15, steel, { cap: null, stands: false });
  m.spire(eaves, 48.15, 51, larch);
  m.limb([0, 0, 50.8], [0, 0, 55], 0.07, 0.03, steel);
}

const GREEN = skin(0xaaa866, 'boards');
const PILASTER = skin(0x98a052);
const BROWN = skin(0x5a3328);
const SHEET = skin(0xa3abaf, 'seams');

/** A row of small brown frames under the roof of the Kurhaus. */
function frames(m: Model, side: Face, z: number): void {
  m.fine(() => side.row(Math.round(side.width / 0.42), (u) => {
    side.slab(rectangle(u - 0.14, z - 0.14, u + 0.14, z + 0.14), 0.05, BROWN, 0, [rectangle(u - 0.07, z - 0.07, u + 0.07, z + 0.07)]);
  }, 0.15, side.width - 0.15));
}

/** Eaves that curve far outwards, with a thin brown edge. */
function wideEaves(m: Model, ring: Point[], top: number, out: number): void {
  m.moulding(ring, [[0, top - out * 0.55], [out * 0.35, top - out * 0.45], [out * 0.8, top - out * 0.2], [out, top - 0.12]], GREEN);
  m.moulding(ring, [[out, top - 0.14], [out + 0.06, top - 0.14], [out + 0.06, top], [out - 0.1, top + 0.03]], BROWN);
}

/** The hall of the spa, all of wood. Its entrance looks along +y, and its long garden wing lies along x. */
export function birstonasKurhaus(m: Model): void {
  const foot = skin(0x8d877e, 'boulders');
  const window = (side: Face, u: number, z: number, w: number, h: number) => side.window(u, z, w, h, { frame: BROWN, panes: [1, 3], bars: BROWN, depth: 0.12 });
  const clad = (side: Face, top: number) => {
    side.trim(0, side.width, profile(PLINTH, 0.08, -2, 0.45), foot, true);
    for (const u of [0.1, side.width - 0.1]) side.block(u - 0.1, 0.45, u + 0.1, top, 0.06, PILASTER);
    side.block(0, 1.02, side.width, 1.12, 0.05, BROWN);
  };

  // The long wing towards the garden: glass doors and windows between flat green posts.
  const wing = rectangle(-23.9, -1.9, 4.4, 14.4);
  m.walls(wing, 0, 4.9, GREEN, { cap: null }).forEach((side, i) => {
    if (i === 1) return;
    clad(side, 4.4);
    frames(m, side, 4.1);
    side.block(0, 3.62, side.width, 3.74, 0.07, PILASTER);
    if (i === 3) {
      // Tall narrow windows stand in groups at the short end.
      side.row(4, (u, k) => {
        for (const d of k % 3 === 0 ? [-0.5, 0.5] : [-1, 0, 1]) side.window(u + d, 1.25, 0.72, 2.2, { frame: BROWN, panes: [1, 4], bars: BROWN, depth: 0.12, sill: false });
        side.block(u - side.width / 8 - 0.14, 0.45, u - side.width / 8 + 0.14, 4.3, 0.1, PILASTER);
      });
      return;
    }
    side.row(9, (u, k) => {
      if (k % 2) {
        side.window(u, 0.46, 1.5, 3, { frame: BROWN, panes: [2, 4], bars: BROWN, depth: 0.12, sill: false });
        side.at(u, 0, 0, () => m.box(-1, -0.8, 1, 0, -1, 0.3, foot));
      } else for (const s of [-1, 1]) window(side, u + s * 0.62, 1.25, 0.95, 2);
      const v = u - side.width / 18;
      side.block(v - 0.16, 0.45, v + 0.16, 4.3, 0.1, PILASTER);
      // Lattices for climbing plants.
      m.fine(() => {
        for (let j = 0; j < 7; j++) side.block(v + 0.24, 1.3 + j * 0.3, v + 0.62, 1.34 + j * 0.3, 0.05, BROWN);
        for (const d of [0.3, 0.43, 0.56]) side.block(v + d - 0.015, 1.2, v + d + 0.015, 3.3, 0.06, BROWN);
      });
    });
  });
  wideEaves(m, wing, 5.1, 0.75);
  m.hip(-23.9, -1.9, 4.4, 14.4, 5.08, 7.5, SHEET, 0.8);

  // The low part behind.
  const back = rectangle(1.7, -17.3, 15.5, -1.7);
  m.walls(back, 0, 4.1, GREEN, { cap: null }).forEach((side, i) => {
    clad(side, 4.1);
    if (i !== 2) side.row(4, (u) => [-0.7, 0.7].forEach((d) => window(side, u + d, 1.3, 1.15, 2)));
  });
  wideEaves(m, back, 4.3, 0.5);
  m.hip(1.7, -17.3, 15.5, -1.7, 4.28, 6.3, SHEET, 0.55);

  // Two lower sides, right and left of the entrance.
  const hall = rectangle(4.4, -1.8, 18.75, 16.6);
  m.walls(hall, 0, 3.9, GREEN, { cap: null }).forEach((side, i) => {
    if (i === 3) return;
    clad(side, 3.9);
    if (i === 1) side.row(5, (u) => [-0.65, 0.65].forEach((d) => window(side, u + d, 1.25, 1.1, 1.95)));
    if (i === 2) for (const u of [1, 2.25, 11.6, 12.85, 13.75]) window(side, u, 1.25, u > 13.5 ? 0.6 : 1.1, 1.95);
  });
  wideEaves(m, hall, 4.1, 0.5);
  m.hip(4.4, -1.8, 18.75, 16.6, 4.08, 5.9, SHEET, 0.55);

  // The entrance stands higher and in front. Its deep doorway gets narrower towards the top.
  const block = rectangle(8, 11.8, 15.7, 21.2);
  const walls = m.walls(block, 0, 4.9, GREEN, { cap: null });
  walls.forEach((side, i) => {
    if (i === 0) return;
    side.trim(0, side.width, profile(PLINTH, 0.08, -2, 0.3), skin(0x9b9b96, 'concrete'), true);
    frames(m, side, 4.45);
  });
  const front = walls[2]!;
  const mid = 3.85;
  const deep = 1.1;
  const doorway: Point[] = [[mid - 2.75, 0.4], [mid + 2.75, 0.4], [mid + 2.3, 3.75], [mid - 2.3, 3.75]];
  const inner = front.recess(doorway, deep, BROWN, GREEN);
  m.solid(rectangle(8, 11.8, 15.7, 21.2 - deep), 4.9);
  for (const [u, w, door] of [[-1.92, 0.85, false], [-0.96, 0.86, true], [0, 0.86, true], [0.96, 0.86, true], [1.92, 0.85, false]] as const) {
    inner.window(mid + u, 0.55, w, 2.2, { panes: [1, door ? 6 : 3], bars: BROWN, depth: 0.1, frame: null, sill: false });
    inner.window(mid + u, 2.95, w * (door ? 1 : 0.8), 0.6, { panes: [1, 1], depth: 0.1, sill: false });
    if (door) m.fine(() => inner.block(mid + u + 0.3, 1.35, mid + u + 0.34, 1.75, 0.06, skin(0xb9b9b4)));
  }
  words(m, front, 'KURHAUZAS', mid, 2.9, 0.34, skin(0xd8b24e, 'gold'), -0.25);
  // Its roof, and a small lantern on top.
  wideEaves(m, block, 5.1, 0.85);
  m.hip(8, 11.8, 15.7, 21.2, 5.08, 6.6, SHEET, 0.9);
  const [lx, ly] = [11.85, 16.5];
  m.walls(rectangle(lx - 1, ly - 1, lx + 1, ly + 1), 6, 7.35, GREEN, { stands: false }).forEach((side) => side.window(1, 6.65, 1.5, 0.5, { frame: BROWN, panes: [5, 1], bars: BROWN, sill: false, depth: 0.08 }));
  m.moulding(rectangle(lx - 1, ly - 1, lx + 1, ly + 1), [[0, 7.15], [0.28, 7.4], [0.28, 7.5], [-0.2, 7.55]], GREEN);
  m.hip(lx - 1, ly - 1, lx + 1, ly + 1, 7.5, 7.75, SHEET, 0.3);
  m.limb([lx, ly, 7.7], [lx, ly, 8.6], 0.03, 0.015, DARK_METAL);
  // Three steps of red tile, a ramp with a rail, pipes, lamps and two vases.
  const tile = skin(0x8d4336, 'brick');
  for (let i = 0; i < 3; i++) m.box(lx - 3.9 + i * 0.35, 20.2, lx + 3.9 - i * 0.35, 23.3 - i * 0.36, -1, 0.13 * (i + 1), tile);
  const vase = skin(0xe4e2dc);
  for (const s of [-1, 1]) {
    urn(m, lx + s * 4.4, 23, 0, 1, vase);
    m.fine(() => {
      for (let i = 0; i < 26; i++) m.ball(lx + s * 4.4 + (pick(i, 1) - 0.5) * 0.55, 23 + (pick(i, 2) - 0.5) * 0.55, 0.98 + pick(i, 3) * 0.2, 0.06, 0.06, 0.05, i % 3 ? skin(0xb5342c) : skin(0x44702f), { detail: 5 });
    });
    m.fine(() => {
      const x = lx + s * 3.98;
      m.limb([x, 21.3, 0], [x, 21.3, 4.2], 0.05, 0.05, METAL, 8);
      m.limb([x, 21.3, 4.2], [x + s * 0.3, 21.6, 4.6], 0.05, 0.05, METAL, 8);
      // A lamp on an iron post.
      const [px, py] = [lx + s * 5.6, 24];
      m.lathe(px, py, [[0.13, 0], [0.11, 0.5], [0.045, 0.7], [0.035, 2.9], [0.09, 3], [0.03, 3.08]], DARK_METAL, { sides: 10 });
      m.lathe(px, py, [[0.1, 3.08], [0.17, 3.4]], skin(0xe9dfc0, 'lamp'), { sides: 6, smooth: false });
      m.lathe(px, py, [[0.22, 3.4], [0.12, 3.55], [0.03, 3.6], [0.02, 3.75]], DARK_METAL, { sides: 6, smooth: false });
    });
  }
  m.fine(() => {
    for (const y of [22.4, 23.6]) {
      m.limb([lx + 4, y, 1.25], [lx + 8.5, y, 0.95], 0.025, 0.025, METAL, 6);
      for (let k = 0; k < 5; k++) m.limb([lx + 4 + k * 1.12, y, 0], [lx + 4 + k * 1.12, y, 1.25 - k * 0.075], 0.02, 0.02, METAL, 6);
    }
  });
}

export function yellowPumpRoom(m: Model): void {
  const orange = skin(0xcf8a2e, 'plaster');
  const shingle = skin(0x6b6157, 'scales');
  const brown = skin(0x4a372a);
  const outer = circle(0, 0, 3, 8, 22.5);
  m.walls(circle(0, 0, 2.35, 8, 22.5), 0, 3.2, orange).forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.08, -2, 0.4), skin(0x9b968c, 'ashlar'), true);
    side.window(side.width / 2, i % 2 ? 0.8 : 0.1, 1, i % 2 ? 1.95 : 2.65, { frame: brown, panes: [2, 4], sill: i % 2 === 1 });
  });
  // Posts carry the wide roof.
  for (const [x, y] of outer) {
    const [px, py] = [x * 0.94, y * 0.94];
    const post = rectangle(px - 0.18, py - 0.18, px + 0.18, py + 0.18);
    m.walls(post, 0, 3.05, orange);
    m.moulding(post, profile(PLINTH, 0.05, 0, 0.35), orange);
    m.moulding(post, profile(CORNICE, 0.09, 2.8, 3.02), orange);
  }
  m.walls(outer, 3, 3.3, orange, { stands: false });
  // Eight slopes that get steeper towards the top.
  const at = ([r, z]: readonly [number, number]) => circle(0, 0, r, 8, 22.5).map((p) => [...p, z] as Point3);
  const slope = [[3.65, 3.2], [2.9, 3.55], [2.2, 4.05], [1.7, 4.6], [1.3, 5.2], [0.95, 5.85], [0.62, 6.5]] as const;
  for (let k = 0; k + 1 < slope.length; k++) {
    const [low, high] = [at(slope[k]!), at(slope[k + 1]!)];
    low.forEach((a, i) => m.quad(a, low[(i + 1) % 8]!, high[(i + 1) % 8]!, high[i]!, shingle, { roof: true }));
  }
  m.fine(() => {
    for (let i = 0; i < 8; i++) for (let k = 0; k + 1 < slope.length; k++) m.limb(at(slope[k]!)[i]!, at(slope[k + 1]!)[i]!, 0.045, 0.045, brown, 5);
  });
  m.flat([...circle(0, 0, 3.65, 8, 22.5)].reverse(), 3.19, brown);
  m.moulding(circle(0, 0, 3.65, 8, 22.5), [[0, 3.08], [0.05, 3.1], [0.05, 3.22], [-0.05, 3.26]], brown);
  m.walls(circle(0, 0, 0.5, 8, 22.5), 6.45, 7.4, orange, { stands: false }).forEach((side) => side.window(side.width / 2, 6.7, 0.22, 0.55));
  m.spire(circle(0, 0, 0.75, 8, 22.5), 7.4, 8.1, shingle);
  m.lathe(0, 0, [[0.05, 7.9], [0.09, 8.02], [0.01, 8.2]], brown, { sides: 10 });
  // The gabled entrance.
  const porch = m.walls(rectangle(-0.95, -3.45, 0.95, -2), 0, 3.5, orange, { cap: null });
  porch[0]!.door(0.95, 0.1, 1.15, 2.6, brown, { frame: brown });
  porch[0]!.trim(0, 1.9, profile(CORNICE, 0.1, 3.3, 3.5), orange, true);
  m.gable(-0.95, -3.45, 0.95, -1, 3.5, 4.5, shingle, { along: 'y', ends: orange, over: 0.2 });
  m.fine(() => m.faces([[-0.95, -3.45], [0.95, -3.45]])[0]!.slab(circle(0.95, 3.85, 0.2, 18), 0.06, skin(0xe6e2d8)));
  // The stone vase in front.
  m.lathe(1.9, -4.6, [[0.3, 0], [0.3, 0.2], [0.14, 0.35], [0.2, 0.55], [0.5, 0.75], [0.56, 1.05], [0.62, 1.1], [0.5, 1.08], [0.05, 0.95]], skin(0xd9d5cb), { sides: 24 });
}

export function birutesSpring(m: Model): void {
  const plaster = skin(0xe3e6e2, 'plaster');
  const tin = skin(0x6d8580, 'seams');
  const stone = skin(0xaaa79f, 'ashlar');
  const white = skin(0xdedcd5);
  const front = m.walls(rectangle(-2.2, -0.6, 2.2, 1.6), 0, 2.1, plaster, { cap: null })[0]!;
  m.gable(-2.2, -0.6, 2.2, 1.6, 2.1, 3.7, tin, { along: 'y', ends: plaster, over: 0.25 });
  m.box(-0.75, -0.7, 0.75, 1.6, 3.4, 3.95, plaster);
  m.moulding(rectangle(-0.75, -0.7, 0.75, 1.6), profile(CORNICE, 0.1, 3.8, 3.98), plaster);
  front.trim(0, 4.4, profile(PLINTH, 0.08, -2, 0.4), stone, true);
  // A round hollow with the basin, and a pointed one on each side.
  const hollow = front.recess(opening(2.2, 0.45, 2, 1.62, 'round'), 0.3, shaded(plaster, 0.92));
  front.slab(opening(2.2, 0.45, 2.3, 1.63, 'round').map(([u, z]): Point => [u, z]), 0.05, skin(0xc9d0cc), 0, [opening(2.2, 0.46, 2, 1.58, 'round')]);
  for (const u of [0.55, 3.85]) front.window(u, 0.6, 0.35, 0.9, { top: 'pointed', frame: skin(0xc9d0cc) });
  // Water runs from the mouth of a bronze face with loose hair.
  m.sculpt(0.028, 0.03, () => {
    const [y, z] = [-0.34, 1.05];
    m.ball(0, y, z, 0.17, 0.12, 0.23, BRONZE);
    m.ball(0, y - 0.1, z - 0.01, 0.028, 0.05, 0.05, BRONZE);
    m.limb([-0.1, y - 0.09, z + 0.06], [0.1, y - 0.09, z + 0.06], 0.024, 0.024, BRONZE);
    for (const s of [-1, 1]) {
      m.ball(s * 0.075, y - 0.075, z - 0.06, 0.05, 0.04, 0.05, BRONZE);
      m.limb([s * 0.04, y, z + 0.2], [s * 0.22, y + 0.03, z - 0.02], 0.06, 0.055, BRONZE);
      m.limb([s * 0.22, y + 0.03, z - 0.02], [s * 0.2, y + 0.03, z - 0.3], 0.05, 0.02, BRONZE);
    }
    m.limb([-0.05, y - 0.1, z - 0.12], [0.05, y - 0.1, z - 0.12], 0.02, 0.02, BRONZE);
  });
  m.limb([0, -0.46, 0.92], [0, -0.78, 0.75], 0.014, 0.012, GLASS, 6);
  m.limb([0, -0.78, 0.75], [0, -0.95, 0.24], 0.012, 0.02, GLASS, 6);
  m.lathe(0, -1, [[0.42, 0], [0.45, 0.32], [0.36, 0.34], [0.33, 0.2], [0.01, 0.2]], stone, { sides: 24 });
  void hollow;
  // Stairs and walls on both sides, with stacks of stone balls.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) m.box(side * 2.25 + Math.min(0, side * 2.6), 0.1 + i * 0.33, side * 2.25 + Math.max(0, side * 2.6), 0.43 + i * 0.33, -1, 0.17 * (i + 1), stone);
    const wall = rectangle(side * 5.2 - 0.35, -0.8, side * 5.2 + 0.35, 2.6);
    m.walls(wall, 0, 1.2, stone);
    m.moulding(wall, [[0, 1.12], [0.08, 1.16], [0.08, 1.28], [-0.35, 1.32]], white);
    m.box(side * 5.2 - 0.48, -1.38, side * 5.2 + 0.48, -0.42, 0, 0.75, white);
    for (const [z, r] of [[1.1, 0.4], [1.68, 0.29], [2.1, 0.2]] as const) m.ball(side * 5.2, -0.9, z, r, r, r, white, { detail: 16 });
  }
  m.box(-5.5, 2.4, 5.5, 2.75, 0, 1.35, stone);
}

/** A ring of brushwood, 12 m across. The way in is at +x. */
export function druskupis(m: Model): void {
  const brush = skin(0x4c3c33, 'leaves');
  const larch = skin(0xb07a44, 'slats');
  const timber = skin(0xa9793f, 'boards');
  const sheet = skin(0x3f3f41, 'seams');
  const [outer, inner, foot, top] = [5.8, 4.9, 0.22, 3.4];
  const [facets, from, to] = [24, 20, 340];
  const step = (to - from) / facets;
  m.solid([...arc(0, 0, outer, from - 6, to + 6, 40), ...arc(0, 0, inner, to + 6, from - 6, 40)], top + 0.3);
  m.lathe(0, 0, [[outer - 0.05, 0], [outer - 0.05, foot]], skin(0x9b9b96, 'concrete'), { sides: 48 });
  for (let i = 0; i < facets; i++) {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    const flat = (r: number, degrees: number): Point => on(r, degrees, 0).slice(0, 2) as unknown as Point;
    const wide = 2 * outer * Math.sin((step * Math.PI) / 360);
    const slim = 2 * inner * Math.sin((step * Math.PI) / 360);
    const outside = m.wall(flat(outer, a), flat(outer, b), [[0, foot], [wide, foot], [wide, top], [0, top]], brush);
    const inside = m.wall(flat(inner, b), flat(inner, a), [[0, foot], [slim, foot], [slim, top], [0, top]], brush);
    // Every third part has a round hole through it, which gets narrower towards the inside.
    if (i % 3 !== 1) continue;
    const [far, near] = [circle(wide / 2, 1.42, 0.56, 24), circle(slim / 2, 1.42, 0.38, 24)];
    if (!m.cut(outside, far) || !m.cut(inside, near)) {
      outside.shape(far, 0.06, timber).shape(circle(wide / 2, 1.42, 0.42, 16), 0.09, DARK);
      inside.shape(near, 0.06, DARK);
      continue;
    }
    for (let k = 0; k < 24; k++) {
      const [p, q] = [outside.point(...far[k]!, 0.04), outside.point(...far[(k + 1) % 24]!, 0.04)];
      // Seen from inside, the same corner lies on the other side.
      const [r, s] = [k + 1, k].map((n) => inside.point(slim / 2 - Math.cos((n / 24) * 2 * Math.PI) * 0.38, 1.42 + Math.sin((n / 24) * 2 * Math.PI) * 0.38, 0.04)) as [Point3, Point3];
      m.quad(q, p, s, r, k % 2 ? timber : shaded(timber, 0.86));
    }
    outside.slab(circle(wide / 2, 1.42, 0.61, 24), 0.05, timber, -0.05, [far]);
    inside.slab(circle(slim / 2, 1.42, 0.43, 24), 0.05, timber, -0.05, [near]);
  }
  // A thin dark roof covers the wall, on short beams.
  const rings = [[outer + 0.28, top + 0.27], [outer + 0.28, top + 0.33], [inner - 0.3, top + 0.42], [inner - 0.3, top + 0.36]] as const;
  for (let i = 0; i < 60; i++) {
    const [a, b] = [i * 6, (i + 1) * 6];
    for (let k = 0; k < 4; k++) {
      const [[r0, z0], [r1, z1]] = [rings[k]!, rings[(k + 1) % 4]!];
      m.quad(on(r0, a, z0), on(r0, b, z0), on(r1, b, z1), on(r1, a, z1), k === 3 ? timber : sheet, { roof: k === 1 });
    }
  }
  m.fine(() => {
    for (let i = 0; i < 24; i++) m.at(0, 0, i * 15, () => {
      m.box(inner - 0.22, -0.06, outer + 0.2, 0.06, top + 0.05, top + 0.28, timber);
      m.box(outer - 0.14, -0.06, outer - 0.02, 0.06, top - 0.1, top + 0.1, timber);
    });
  });
  // The way in: a wall of narrow planks with an opening shaped like an egg, 0.9 m deep.
  const egg = Array.from({ length: 28 }, (_, i): Point => {
    const angle = (i / 28) * 2 * Math.PI - Math.PI / 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [c * 0.92 * (s > 0 ? 1 - 0.55 * s * s : 1), s > 0 ? 1.25 + s * 1.75 : 1.25 + s * 1.13];
  });
  const half = outer * Math.sin((from * Math.PI) / 180);
  const reach = outer * Math.cos((from * Math.PI) / 180);
  const [x0, x1] = [reach - 0.95, reach + 0.12];
  const cutEgg = egg.map(([u, z]): Point => [half + u, z]);
  const front = m.wall([x1, -half], [x1, half], [[0, 0], [2 * half, 0], [2 * half, top], [0, top]], larch);
  const rear = m.wall([x0, half], [x0, -half], [[0, 0], [2 * half, 0], [2 * half, top], [0, top]], larch);
  if (m.cut(front, cutEgg) && m.cut(rear, cutEgg)) {
    egg.forEach(([y, z], i) => {
      const [v, w] = egg[(i + 1) % egg.length]!;
      m.quad([x1, v, w], [x1, y, z], [x0, y, z], [x0, v, w], larch);
    });
  } else for (const face of [front, rear]) face.shape(cutEgg, 0.05, DARK);
  for (const s of [-1, 1]) {
    const y = s * half;
    if (s > 0) m.quad([x1, y, 0], [x0, y, 0], [x0, y, top], [x1, y, top], larch);
    else m.quad([x0, y, 0], [x1, y, 0], [x1, y, top], [x0, y, top], larch);
  }
  m.quad([x0, -half, top], [x1, -half, top], [x1, half, top], [x0, half, top], timber);
  // Inside: dark pavers, a long round bench and a basin of concrete.
  floor(m, 0, 0, inner, 0.1, skin(0x6f6d6b, 'cobbles'));
  const concrete = skin(0xb3b0a8, 'concrete');
  const seat = skin(0xc08f52, 'boards');
  for (let i = 0; i < 36; i++) {
    const [a, b] = [from + 6 + i * 8.55, from + 6 + (i + 1) * 8.55];
    m.quad(on(inner - 0.52, b, 0.05), on(inner - 0.52, a, 0.05), on(inner - 0.52, a, 0.46), on(inner - 0.52, b, 0.46), concrete);
    m.quad(on(inner - 0.56, a, 0.5), on(inner - 0.02, a, 0.5), on(inner - 0.02, b, 0.5), on(inner - 0.56, b, 0.5), seat, { roof: true });
    m.quad(on(inner - 0.56, b, 0.44), on(inner - 0.56, a, 0.44), on(inner - 0.56, a, 0.5), on(inner - 0.56, b, 0.5), seat);
  }
  m.lathe(0, 0, [[1.3, 0], [1.3, 0.42], [1.16, 0.42], [1.16, 0.2], [0.01, 0.2]], concrete, { sides: 40, smooth: false });
  m.lathe(0, 0, [[1.16, 0.26], [0.01, 0.26]], GLASS, { sides: 40 });
}

/** The pump room of the Versmė sanatorium. Its front looks along -y, and its back is round. */
export function versmePavilion(m: Model): void {
  const plaster = skin(0xdddcd6, 'plaster');
  const roof = skin(0x8b8f91, 'seams');
  const dark = skin(0x33373a);
  const stone = skin(0x5b6166, 'ashlar');
  const curve: Point[] = [[7.9, -2], [7.9, 2.2], [7.1, 4.6], [5.7, 6.7], [3.7, 8.2], [1.4, 9], [-1.1, 9.2], [-3.6, 8.5], [-5.7, 7.1], [-7.3, 5.2], [-8.2, 2.9], [-8.2, -2]];
  const walls = m.walls(curve, 0, 3.75, plaster, { cap: roof });
  walls.forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.05, -2, 0.4), stone);
    side.trim(0, side.width, [[0, 3.6], [0.07, 3.62], [0.07, 3.82], [-0.2, 3.84]], METAL);
    if (i > 0 && i < 10 && i % 2 === 0) side.window(side.width / 2, 0.8, Math.min(1.5, side.width * 0.6), 2.3, { frame: dark, panes: [1, 3] });
  });
  const back = walls[11]!;
  // The door and the tall windows are at the back of two deep porches.
  back.door(2.6, 0.35, 1.05, 2.15, dark, { frame: dark, leaves: 1 }).window(1.1, 0.45, 0.8, 2.1, { frame: dark, panes: [1, 2], sill: false });
  for (const u of [12, 13.4]) back.window(u, 0.45, 1.05, 2.1, { frame: dark, panes: [1, 2], sill: false });
  const [y0, y1, low, top] = [-4.6, -1.95, 2.75, 4.05];
  // Pillars and a solid part between the porches.
  for (const [a, b] of [[-8.2, -7.55], [-2.75, 3.1], [6.2, 7.9]] as const) {
    m.walls(rectangle(a, y0, b, a === -8.2 || b === 7.9 ? y0 + 0.75 : y1), 0, low + 0.02, plaster).forEach((side) => side.trim(0, side.width, profile(PLINTH, 0.05, -2, 0.4), stone, true));
  }
  const beam = m.walls(rectangle(-8.2, y0, 7.9, y1), low, top, plaster, { cap: roof, stands: false });
  m.quad([-8.2, y1, low], [7.9, y1, low], [7.9, y0, low], [-8.2, y0, low], shaded(plaster, 0.9));
  m.moulding(rectangle(-8.2, y0, 7.9, y1), [[0, top - 0.12], [0.06, top - 0.1], [0.06, top + 0.05], [-0.25, top + 0.06]], METAL);
  // The sign, with a drop of water.
  const blue = skin(0x2b3f96);
  words(m, beam[0]!, 'BIUVETĖ', 5.05, 3.2, 0.36, blue, 0.06);
  m.fine(() => {
    const drop: Point[] = [[3.1, 3.72], [2.96, 3.45], [2.95, 3.3], [3.02, 3.18], [3.13, 3.14], [3.25, 3.2], [3.3, 3.32], [3.27, 3.46]];
    beam[0]!.slab(drop, 0.06, blue, 0, [drop.map(([u, z]): Point => [3.13 + (u - 3.13) * 0.45, 3.34 + (z - 3.34) * 0.45])]);
    for (const u of [1.75, 3.45]) back.block(u - 0.08, 1.75, u + 0.08, 2.05, 0.14, dark);
  });
  // A higher block stands behind.
  const high = rectangle(-3.6, -1, 4.4, 5.6);
  m.walls(high, 3.7, 5.5, plaster, { cap: roof, stands: false }).forEach((side, i) => i && side.window(side.width / 2, 4.2, side.width * 0.6, 0.8, { frame: dark, panes: [6, 1], sill: false }));
  m.moulding(high, [[0, 5.38], [0.06, 5.4], [0.06, 5.55], [-0.25, 5.56]], METAL);
  for (let i = 0; i < 2; i++) m.box(-8.2 - 0.4 * (1 - i), y0 - 0.4 * (1 - i), 7.9 + 0.4 * (1 - i), y1 + 0.1, -1, 0.17 * (i + 1), stone);
  m.fine(() => {
    // A steel rail beside the way up.
    for (const z of [0.95, 0.65]) m.limb([-9.6, -4.6, z], [-9.6, -1.4, z], 0.022, 0.022, METAL, 6);
    for (const y of [-4.6, -3, -1.4]) m.limb([-9.6, y, 0], [-9.6, y, 0.95], 0.022, 0.022, METAL, 6);
    // A climbing plant on the solid part.
    const twig = skin(0x6b5a48, 'rough');
    for (let i = 0; i < 22; i++) {
      const x = 0.4 + (pick(i, 1) - 0.5) * 0.5;
      const mid: Point3 = [x + (pick(i, 2) - 0.5) * 2, -4.72, 1.3 + pick(i, 3) * 1.2];
      m.limb([x, -4.7, 0], mid, 0.035, 0.022, twig, 5);
      m.limb(mid, [mid[0] + (pick(i, 4) - 0.5) * 2.6, -4.74, mid[2] + 0.6 + pick(i, 5) * 1.4], 0.022, 0.008, twig, 4);
    }
    // Rows of round concrete pots with flowers follow the path.
    const pot = skin(0xb4b4ae, 'concrete');
    const petals = [skin(0xc23a35), skin(0xe3c53a), skin(0x4a7a35), skin(0xd8a93c)];
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 13; k++) {
        const [r, angle] = [8.2 + row * 0.5, 200 + k * 5.6 + (row % 2) * 2.8];
        const [x, y] = [6 + r * Math.cos((angle * Math.PI) / 180), -2.4 + r * Math.sin((angle * Math.PI) / 180)];
        const z = 0.86 - row * 0.28;
        m.lathe(x, y, [[0.24, 0], [0.24, z], [0.19, z], [0.19, z - 0.06], [0.01, z - 0.06]], pot, { sides: 14, smooth: false });
        for (let j = 0; j < 4; j++) m.ball(x + (pick(k * 9 + j, row) - 0.5) * 0.22, y + (pick(k * 9 + j, row + 3) - 0.5) * 0.22, z + 0.02, 0.06, 0.06, 0.05, petals[(k + j) % 4]!, { detail: 5 });
      }
    }
  });
}

export function birutesVilla(m: Model): void {
  const plaster = skin(0xd9d2c1, 'plaster');
  const pilaster = skin(0xeae5d8, 'plaster');
  const green = skin(0x33463d);
  const slate = skin(0x77726a, 'seams');
  const ring = rectangle(-11.9, -7.7, 11.9, 7.7);
  m.walls(ring, 0, 4.7, plaster, { cap: slate }).forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.14, -2, 0.55), skin(0x9a958a, 'ashlar'), true);
    const bays = i % 2 ? 4 : 7;
    side.row(bays, (u, k) => {
      if (i === 0 && k === 3) side.door(u, 0.1, 1.9, 3.5, green, { frame: green });
      else side.window(u, 0.75, 1.8, 3, { frame: green, panes: [3, 4] });
    });
    for (let k = 0; k <= bays; k++) side.pilaster(Math.min(side.width - 0.3, Math.max(0.3, (side.width * k) / bays)), 0.55, 4.1, 0.6, 0.14, pilaster);
    side.trim(0, side.width, [[0.05, 4.1], [0.16, 4.14], [0.16, 4.3], [0, 4.34]], pilaster, true);
  });
  m.moulding(ring, profile(CORNICE, 0.75, 4.45, 5), pilaster);
  m.hip(-11.9, -7.7, 11.9, 7.7, 5, 6.1, slate, 0.78);
  // The curved glass roof over the pool.
  const span = 5;
  const bow = Array.from({ length: 17 }, (_, i): readonly [number, number] => [-span + (i / 16) * 2 * span, 5.5 + 1.9 * Math.sqrt(1 - ((i - 8) / 8.2) ** 2)]);
  for (let i = 0; i < 16; i++) {
    const [[a, za], [b, zb]] = [bow[i]!, bow[i + 1]!];
    m.quad([-8, a, za], [-8, b, zb], [8, b, zb], [8, a, za], GLASS, { roof: true });
    m.quad([8, a, za], [8, b, zb], [-8, b, zb], [-8, a, za], GLASS, { roof: true });
    for (const x of [-8, 8]) {
      const [p, q, r]: [Point3, Point3, Point3] = [[x, a, za], [x, b, zb], [x, (a + b) / 2, 5.2]];
      if (x > 0) m.triangle(r, q, p, GLASS);
      else m.triangle(r, p, q, GLASS);
    }
    m.fine(() => {
      for (let x = -8; x <= 8; x += 2) m.limb([x, a, za], [x, b, zb], 0.05, 0.05, skin(0xe2e2de), 5);
    });
  }
  m.fine(() => {
    for (const k of [0, 4, 8, 12, 16]) m.limb([-8, bow[k]![0], bow[k]![1] + 0.02], [8, bow[k]![0], bow[k]![1] + 0.02], 0.04, 0.04, skin(0xe2e2de), 5);
  });
}

export function versmeFountain(m: Model): void {
  const stone = skin(0x7c4a42, 'rough');
  const polished = skin(0x9a6257);
  const water = skin(0x3c4a33, 'glass');
  const drops = skin(0xe9eef0);
  m.walls(circle(0, 0, 7.45, 44), 0, 0.5, stone, { cap: null });
  m.lathe(0, 0, [[7.5, 0.44], [7.56, 0.48], [7.56, 0.58], [6.98, 0.6], [6.98, 0.2]], polished, { sides: 64 });
  m.lathe(0, 0, [[7, 0.36], [0.5, 0.36]], water, { sides: 48 });
  // A drum of rough stone that is wider at the top.
  m.lathe(0, 0, [[0.86, 0.2], [0.84, 0.85], [1.3, 0.92], [1.36, 1.05], [1.34, 1.3], [1.2, 1.38], [0.01, 1.4]], skin(0x6a4a38, 'boulders'), { sides: 36, smooth: false });
  m.solid(circle(0, 0, 1.3, 12), 1.4);
  // A slender dancer with streaming hair and one arm up.
  m.sculpt(0.05, 0.05, () => {
    const z = 1.4;
    const bar = (a: Point3, b: Point3, p: number, q: number) => m.limb([a[0], a[1], a[2] + z], [b[0], b[1], b[2] + z], p, q, BRONZE);
    bar([0.05, 0, 0], [0.08, -0.05, 0.75], 0.09, 0.1);
    bar([-0.1, 0.06, 0], [-0.12, -0.04, 0.7], 0.07, 0.09);
    bar([0.08, -0.05, 0.75], [0.02, 0, 1.4], 0.12, 0.16);
    bar([-0.12, -0.04, 0.7], [-0.06, 0, 1.4], 0.1, 0.15);
    bar([0, 0, 1.4], [0.02, 0.04, 1.85], 0.17, 0.13);
    bar([0.02, 0.04, 1.85], [0, 0, 2.2], 0.15, 0.1);
    bar([-0.18, 0, 2.15], [0.2, 0.02, 2.15], 0.075, 0.075);
    bar([0, 0, 2.2], [0.05, -0.02, 2.4], 0.06, 0.055);
    m.ball(0.08, -0.03, z + 2.54, 0.105, 0.12, 0.145, BRONZE);
    // Her hair blows to one side.
    for (const [x, y, up] of [[0.42, 0.08, 2.62], [0.46, 0.12, 2.45], [0.36, 0.14, 2.76], [0.38, 0.1, 2.28]] as const) bar([0.1, 0.05, 2.6], [x, y, up], 0.07, 0.025);
    bar([-0.2, 0, 2.15], [-0.36, -0.06, 2.5], 0.055, 0.045);
    bar([-0.36, -0.06, 2.5], [-0.4, -0.1, 2.92], 0.045, 0.035);
    m.ball(-0.4, -0.11, z + 3, 0.045, 0.03, 0.08, BRONZE);
    bar([0.22, 0.02, 2.15], [0.46, -0.05, 1.85], 0.055, 0.045);
    bar([0.46, -0.05, 1.85], [0.36, -0.2, 1.5], 0.042, 0.032);
    // A cloth winds round her.
    bar([0.36, -0.2, 1.5], [0.05, -0.18, 1.2], 0.05, 0.07);
    bar([0.05, -0.18, 1.2], [-0.22, 0.02, 0.8], 0.07, 0.05);
    bar([-0.22, 0.02, 0.8], [-0.28, 0.1, 0.35], 0.05, 0.03);
  });
  // Small bronze children play round the edge.
  for (const degrees of [30, 38, 140, 215]) {
    const [x, y] = on(7.27, degrees, 0);
    m.at(x, y, degrees + 90, () => m.sculpt(0.035, 0.03, () => {
      robed(m, 0, 0, 0.58, 0.85, BRONZE, { arms: 'raised' });
      m.limb([0.05, -0.02, 0.9], [0.14, -0.16, 0.6], 0.05, 0.04, BRONZE);
      m.limb([-0.05, -0.02, 0.9], [-0.1, -0.2, 0.62], 0.05, 0.04, BRONZE);
    }));
  }
  // Tall jets lean towards the middle and break up into drops. Thin ones come from the edge.
  m.fine(() => {
    const arch = (angle: number, r0: number, r1: number, high: number, thick: number, seed: number) => {
      const at = (t: number, spread = 0): Point3 => on(r0 + (r1 - r0) * t + spread, angle, 0.4 + 4 * high * t * (1 - t) + spread);
      for (let k = 0; k < 7; k++) m.limb(at(k * 0.07), at((k + 1) * 0.07), thick, thick * (1 + k * 0.12), drops, 4);
      for (let k = 0; k < 16; k++) {
        const [x, y, z] = at(0.45 + pick(seed + k, 1) * 0.53, (pick(seed + k, 2) - 0.5) * 0.3);
        const size = 0.014 + pick(seed + k, 3) * 0.02;
        m.ball(x, y, z, size, size, size * 1.6, drops, { detail: 4 });
      }
    };
    for (let i = 0; i < 12; i++) arch(i * 30 + 8, 3.6, 1.9, 4.6, 0.018, i * 50);
    for (let i = 0; i < 18; i++) arch(i * 20, 6.6, 3.4, 1.5, 0.007, 900 + i * 50);
  });
}

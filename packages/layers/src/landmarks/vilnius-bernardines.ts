import { cornice, topCross } from './classic';
import { battlements, buttress, deepWindow, flame, ledge, LEADED, pinnacle, rib, ribs, screen, spire } from './gothic';
import type { Landmark } from './landmark';
import { circle, grow, opening, rectangle, shaded, skin, type Face, type Model, type Point } from './model';

const BRICK = skin(0x95604c, 'gothic');
const DEEP = skin(0x7d4b3b, 'gothic');
const SLOPE = skin(0x6e5a50, 'gothic');
const TILES = skin(0xa8644a, 'tiles');
const WOOD = skin(0x3b2a22, 'boards');
const LIME = skin(0xe9e5da, 'plaster');
const DARK = skin(0x1a1614);
const IRON = skin(0x2b2a2a);

/** Saint Anne's, with its front to the west, and the later bell tower beside it. */
function saintAnne(m: Model): void {
  m.glow = 0.75;
  const [north, south] = [19.8, 4.9];
  const width = north - south;
  const middle = width / 2;

  // The heavy lower part, with three arches.
  const base = rectangle(-20.3, south, -16.9, north);
  const porch = m.walls(base, 0, 4.1, DEEP, { cap: SLOPE })[3]!;
  for (const [u, w, h, top] of [[middle, 4.3, 3.35, 'low'], [middle - 4.25, 1.75, 2.85, 'pointed'], [middle + 4.25, 1.75, 2.85, 'pointed']] as const) {
    const outer = porch.recess(opening(u, 0.1, w + 0.7, h + 0.4, top), 0.3, DEEP);
    const back = outer.recess(opening(u, 0.12, w, h, top), 1.7, shaded(DEEP, 0.62));
    if (w > 3) back.door(u, 0.12, 2.2, 2.75, WOOD, { top: 'round', depth: 0.25 });
    else back.window(u, 1.1, 0.7, 1.3, { top: 'round', glass: LEADED });
  }
  m.fine(() => {
    for (const u of [1, 13.9]) porch.recess([[u - 0.06, 1.7], [u + 0.06, 1.7], [u + 0.06, 3], [u - 0.06, 3]], 0.2, DARK);
    // A band of sunk panels over the arches.
    for (const u of [middle - 3.7, middle - 1.35, middle + 1.35, middle + 3.7]) porch.block(u - 1, 3.72, u + 1, 3.86, 0.05, BRICK);
  });
  ledge(m, base, 4.15, 0.22, DEEP, SLOPE);

  // The front above it: two towers of ribs, and between them three bays full of windows and curves.
  const upper = rectangle(-20.05, south + 0.2, -16.9, north - 0.2);
  const wide = width - 0.4;
  const half = wide / 2;
  const cornerTop = 13.2;
  const front = m.walls(upper, 4.1, cornerTop, BRICK, { cap: SLOPE, stands: false })[3]!;
  for (const s of [-1, 1]) {
    const at = (v: number) => half + s * v;
    const span = (v0: number, v1: number) => [Math.min(at(v0), at(v1)), Math.max(at(v0), at(v1))] as const;
    const [t0, t1] = span(5, 7.25);
    front.block(t0, 4.1, t1, cornerTop, 0.16, BRICK);
    front.block(t0 - 0.04, 4.1, t1 + 0.04, 7, 0.3, BRICK);
    ribs(m, front, [5.1, 5.35, 6.9, 7.15].map(at), 4.3, 6.9, 0.14, DEEP, 0.3);
    front.trim(t0 - 0.1, t1 + 0.1, [[0.3, 6.85], [0.46, 7], [0.46, 7.2], [0.16, 7.6]], SLOPE);
    ribs(m, front, [5.08, 5.3, 5.52, 5.74, 6.5, 6.72, 6.94, 7.16].map(at), 7.5, cornerTop - 0.3, 0.115, BRICK, 0.2);
    m.fine(() => {
      for (const [z, h] of [[4.9, 1.3], [8, 1.5], [10.4, 1.7]] as const) front.slab(rectangle(at(6.12) - 0.13, z, at(6.12) + 0.13, z + h), z < 7 ? 0.32 : 0.18, DARK, 0.16);
      // Small caps where the outer ribs end.
      front.trim(...span(4.86, 5.3), [[0.1, 11], [0.42, 11.15], [0.42, 11.35], [0.1, 11.6]], DEEP);
    });

    // Between a tower and the middle: a frame that steps in, with a window under a quarter of a circle.
    const [b0, b1] = span(2.85, 4.75);
    const mid = (b0 + b1) / 2;
    const frame = (more: number, top: number) => rectangle(b0 + 0.12 + more, 5.25, b1 - 0.12 - more, top);
    const first = front.recess(frame(0, 10), 0.22, BRICK);
    const second = first.recess(frame(0.2, 9.75), 0.2, DEEP);
    const third = second.recess(frame(0.4, 9.5), 0.2, BRICK);
    for (const du of [-0.2, 0.2]) {
      third.window(mid + du, 5.7, 0.3, 1.9, { glass: LEADED, depth: 0.12, sill: false });
      third.window(mid + du, 7.9, 0.3, 1.15, { top: 'pointed', glass: LEADED, depth: 0.12, sill: false });
    }
    const bow = (r: number): Point[] => Array.from({ length: 12 }, (_, i) => [at(2.95 + (1.62 + r) * Math.cos((i / 11) * 1.5)), 5.45 + (3.3 + r) * Math.sin((i / 11) * 1.5)] as const);
    for (const [r, thick, out] of [[0, 0.12, 0.05], [0.2, 0.09, 0], [-0.17, 0.08, -0.03]] as const) rib(m, front, bow(r), thick, out, r ? BRICK : DEEP);
    ribs(m, front, [2.62, 2.8, 4.8, 4.95].map(at), 5.2, 10, 0.09, BRICK, 0.08);
    front.trim(b0 - 0.05, b1 + 0.05, [[0, 10], [0.26, 10.12], [0.3, 10.24], [0.52, 10.3], [0.52, 10.55], [0.1, 10.95]], SLOPE);
    front.slab([[b0, 4.9], [b1, 4.9], [b1, 5.2], [b0, 5.2]], 0.12, SLOPE);
    // Over it hangs an eight-sided turret with narrow windows, which grows into a pinnacle.
    const [tx, ty] = front.point(at(3.75), 0, -0.02);
    m.lathe(tx, ty, [[0.12, 10.5], [0.3, 10.95], [0.62, 11.6], [0.72, 11.8], [0.72, 11.95]], DEEP, { sides: 8 });
    const turret = circle(tx, ty, 0.68, 8, 22.5);
    m.walls(turret, 11.9, 14.8, BRICK, { cap: null, stands: false }).forEach((side) => side.window(side.width / 2, 12.15, 0.34, 2.2, { top: 'round', glass: LEADED, depth: 0.1, sill: false }));
    m.lathe(tx, ty, [[0.7, 14.6], [0.9, 14.85], [0.9, 15], [0.6, 15.4]], SLOPE, { sides: 8 });
    const shaft = rectangle(tx - 0.45, ty - 0.45, tx + 0.45, ty + 0.45);
    m.walls(shaft, 15, 18.7, BRICK, { cap: null, stands: false }).forEach((side) => ribs(m, side, [0.02, 0.31, 0.59], 15.2, 18.4, 0.075, BRICK, 0.03));
    ledge(m, shaft, 18.75, 0.2, DEEP, SLOPE);
    spire(m, tx, ty, 18.75, 21.4, 0.56, BRICK, { sides: 4, from: 45, rows: 5 });
    m.fine(() => {
      for (const [dx, dy] of [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]] as const) pinnacle(m, tx + dx, ty + dy, 18.6, 19, 19.7, 0.16, BRICK);
      topCross(m, tx, ty, 21.3, 0.9, IRON, 90);
    });
  }

  // The middle: tall windows below, pointed ones above, and a curve like a flame that rises between them.
  const bay = front.recess([[half - 2.5, 5.25], [half + 2.5, 5.25], [half + 2.5, 13.15], [half - 2.5, 13.15]], 0.42, BRICK);
  front.slab([[half - 2.5, 4.9], [half + 2.5, 4.9], [half + 2.5, 5.25], [half - 2.5, 5.25]], 0.12, SLOPE);
  m.fine(() => {
    for (const [v0, v1] of [[-4.6, -2.95], [-2.45, -0.15], [0.15, 2.45], [2.95, 4.6]] as const) front.recess(rectangle(half + v0, 4.35, half + v1, 4.8), 0.14, DEEP);
  });
  for (const s of [-1, 1]) {
    const u = half + s * 1.38;
    const low = bay.recess([[u - 0.72, 5.45], [u + 0.72, 5.45], [u + 0.72, 8.75], [u + 0.35, 9.02], [u - 0.35, 9.02], [u - 0.72, 8.75]], 0.16, DEEP);
    low.window(u, 5.65, 1.14, 3.05, { glass: LEADED, panes: [2, 4], bars: DEEP, depth: 0.14, sill: false });
    const top = bay.recess(opening(half + s * 1.14, 9.6, 1.36, 3.4, 'pointed'), 0.16, DEEP);
    for (const du of [-0.27, 0.27]) top.window(half + s * 1.14 + du, 9.8, 0.44, 2.75, { top: 'pointed', glass: LEADED, panes: [1, 3], bars: DEEP, depth: 0.12, sill: false });
    ribs(m, bay, [half + s * 2.42, half + s * 2.24, half + s * 0.32, half + s * 0.5], 5.3, 13, 0.09, BRICK, 0.08);
    for (const [k, r] of [[0, 0.15], [0.26, 0.11], [-0.24, 0.1]] as const) rib(m, front, flame([half + s * 2.62, 9.5 + k], [half + s * (0.14 + Math.max(0, k)), 12.5 + k * 0.4], 2.5, 14), r, k ? -0.02 : 0.1, k ? BRICK : DEEP);
    // Low arches on top of the lower windows meet the curve.
    rib(m, front, Array.from({ length: 8 }, (_, i) => [half + s * (0.35 + (i / 7) * 2.05), 8.95 + 0.42 * Math.sin((i / 7) * Math.PI)] as const), 0.11, 0, DEEP);
  }
  front.block(half - 0.24, 5.25, half + 0.24, 12.6, 0.02, BRICK, -0.42);
  ribs(m, front, [half - 0.2, half, half + 0.2], 5.2, 12.4, 0.1, BRICK, 0.04);
  front.at(half, 0, 0.1, () => m.lathe(0, 0, [[0.1, 12.2], [0.24, 12.5], [0.3, 12.85], [0.5, 13.15], [0.52, 13.4], [0.68, 13.65], [0.68, 14.6], [0.8, 14.75], [0.8, 14.95], [0.4, 15.2]], DEEP, { sides: 8 }));
  const stage = m.walls(rectangle(-19.95, south + 0.2 + half - 2.6, -19.2, south + 0.2 + half + 2.6), cornerTop, 14.6, BRICK, { cap: SLOPE, stands: false })[3]!;
  stage.trim(-0.05, 5.25, [[0, 13.5], [0.14, 13.6], [0.14, 13.75], [0.3, 13.85], [0.3, 14.05], [0, 14.3]], DEEP);
  stage.trim(-0.05, 5.25, [[0, 14.3], [0.3, 14.42], [0.36, 14.6], [0.36, 14.75], [-0.3, 15]], SLOPE);

  // Over the middle two open arches shaped like flames lean on the central spire.
  const back = front.point(half, 0, -0.55);
  const holes = [-1, 1].map((s) => opening(half + s * 1.5, 15, 1.45, 2.1, 'pointed'));
  const crown = screen(m, [back[0], north - 0.2], [back[0], south + 0.2], [[half - 2.6, 14.5], [half + 2.6, 14.5], [half + 2.6, 16.2], [half + 1.9, 17.2], [half + 1.1, 18.1], [half + 0.5, 19.6], [half - 0.5, 19.6], [half - 1.1, 18.1], [half - 1.9, 17.2], [half - 2.6, 16.2]], holes, 0.4, BRICK);
  for (const s of [-1, 1]) {
    for (const [k, r] of [[0, 0.13], [0.25, 0.1]] as const) rib(m, crown, flame([half + s * 2.62, 15.1 + k], [half + s * 0.45, 19.8 + k * 0.6], 1.75, 12), r, 0.12, k ? BRICK : DEEP);
    for (const e of [-1, 1]) rib(m, crown, flame([half + s * 1.5 + e * 0.8, 15.2], [half + s * 1.5, 17.7], 1.8, 9), 0.1, 0.14, DEEP);
    m.fine(() => {
      for (const [v, z] of [[2, 16.6], [1.45, 17.3], [0.98, 18]] as const) crown.at(half + s * v, 0, -0.2, () => m.box(-0.2, -0.24, 0.2, 0.24, z, z + 1, BRICK));
    });
    crown.at(half + s * 2.6, 0, -0.2, () => pinnacle(m, 0, 0, 14.4, 17.2, 18.6, 0.34, BRICK));
  }
  const [sx, sy] = front.point(half, 0, -0.3);
  const lower = rectangle(sx - 0.5, sy - 0.5, sx + 0.5, sy + 0.5);
  m.walls(lower, 14.5, 20, BRICK, { cap: SLOPE, stands: false }).forEach((side) => {
    side.window(0.5, 15.3, 0.26, 3.9, { top: 'pointed', glass: DARK, depth: 0.14, sill: false });
    ribs(m, side, [0.04, 0.28, 0.72, 0.96], 15, 19.8, 0.075, BRICK, 0.03);
    // A small gable on each side.
    side.slab([[-0.12, 19.6], [1.12, 19.6], [0.5, 21.3]], 0.16, DEEP, -0.4);
  });
  const slim = rectangle(sx - 0.38, sy - 0.38, sx + 0.38, sy + 0.38);
  m.walls(slim, 20, 24.6, BRICK, { cap: null, stands: false }).forEach((side) => {
    side.window(0.38, 21.4, 0.24, 2.6, { top: 'pointed', glass: DARK, depth: 0.16, sill: false });
    ribs(m, side, [0.02, 0.74], 20.2, 24.4, 0.075, BRICK, 0.03);
    side.slab([[-0.08, 24.2], [0.84, 24.2], [0.38, 25.5]], 0.12, DEEP, -0.3);
  });
  spire(m, sx, sy, 24.5, 30.2, 0.52, BRICK, { cross: 1.4, rows: 11 });

  // The two towers: four gables like flames between pinnacles, then eight sides and a spire.
  for (const y of [north - 1.72, south + 1.72]) {
    const x = -18.55;
    const square = rectangle(x - 1.5, y - 1.5, x + 1.5, y + 1.5);
    ledge(m, grow(square, 0.12), cornerTop + 0.1, 0.26, DEEP, SLOPE);
    m.walls(square, cornerTop - 0.1, 15.6, BRICK, { cap: SLOPE, stands: false }).forEach((side) => {
      side.slab([...flame([2.9, 13.5], [1.5, 18.6], 1.7), ...flame([0.1, 13.5], [1.5, 18.6], 1.7).reverse().slice(1)], 0.16, BRICK, -0.3);
      side.slab(opening(1.5, 13.8, 1.5, 2.1, 'pointed'), 0.19, shaded(DEEP, 0.72), 0.15);
      for (const s of [-1, 1]) {
        rib(m, side, flame([1.5 + s * 1.42, 13.4], [1.5, 18.7], 1.7, 12), 0.12, 0.2, DEEP);
        rib(m, side, flame([1.5 + s * 1.2, 13.4], [1.5, 17.7], 1.7, 12), 0.08, 0.2, BRICK);
      }
    });
    for (const [dx, dy] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const) pinnacle(m, x + dx * 1.03, y + dy * 1.03, 12.8, 16.4, 18.4, 0.42, BRICK, 0);
    const drum = circle(x, y, 1.42, 8, 22.5);
    m.walls(drum, 15, 24.9, BRICK, { cap: SLOPE, stands: false }).forEach((side) => {
      side.window(side.width / 2, 19.2, 0.44, 4.7, { top: 'pointed', glass: DARK, depth: 0.34, reveal: DEEP, sill: false });
      ribs(m, side, [0, 0.22, side.width - 0.22], 18.9, 24.6, 0.085, BRICK, 0);
    });
    ledge(m, drum, 18.9, 0.2, DEEP, SLOPE);
    ledge(m, drum, 25.1, 0.22, DEEP, SLOPE);
    for (let i = 0; i < 8; i += m.detail === 'near' ? 1 : 2) m.at(x, y, 22.5 + i * 45, () => pinnacle(m, 1.24, 0, 24.9, 26, 27.6, 0.27, BRICK));
    spire(m, x, y, 25.1, 30, 0.86, BRICK, { cross: 1.5, rows: 9 });
  }

  // The nave and the choir, whose end has three sides.
  const nave: Point[] = [[-17, 5.9], [1, 5.9], [1, 18], [-17, 18]];
  const choir: Point[] = [[0.9, 7.5], [6.7, 7.5], [9.1, 9.8], [9.1, 13.4], [6.7, 15.7], [0.9, 15.7]];
  const eaves = 12.9;
  m.walls(nave, 0, eaves, BRICK, { cap: null }).forEach((side, i) => {
    if (i === 3) return;
    if (i === 1) return;
    for (const u of [2.6, 6.2, 11.8, 15.4]) deepWindow(side, i ? side.width - u : u, 4.1, 2, 7.2, BRICK, { orders: 3, step: 0.2, depth: 0.16, lights: 3 });
    for (const u of [0.35, 9, 17.6]) {
      const v = i ? side.width - u : u;
      buttress(side, v, 0, 4, 11.8, 0.85, 0.9, BRICK, SLOPE);
      side.at(v, 0, 0.3, () => pinnacle(m, 0, 0, 11.4, 14.2, 16.6, 0.6, BRICK));
    }
    side.trim(0, side.width, [[0.3, 0], [0.3, 1], [0, 1.25]], DEEP).trim(0, side.width, [[0.22, 3.4], [0.24, 3.46], [0, 3.8]], SLOPE);
  });
  m.fine(() => m.moulding(nave, [[0, 12.2], [0.12, 12.3], [0.12, 12.5], [0.3, 12.6], [0.3, 12.9], [0, 12.92]], DEEP));
  m.gable(-17, 5.9, 1.2, 18, eaves, 18.6, TILES, { along: 'x', ends: BRICK, over: 0.45 });
  m.walls(choir, 0, eaves, BRICK, { cap: null }).forEach((side, i) => {
    if (i === 5) return;
    deepWindow(side, side.width / 2 + (i === 0 ? 0.8 : i === 4 ? -0.8 : 0), 3.8, 1.5, 7.4, BRICK, { orders: 2, step: 0.18, depth: 0.18, lights: 2 });
    side.trim(0, side.width, [[0.22, 3], [0.24, 3.06], [0, 3.4]], SLOPE);
  });
  for (const [x, y, turn] of [[6.8, 7.3, -65], [9.3, 9.7, -22], [9.3, 13.5, 22], [6.8, 15.9, 65]] as const) {
    m.at(x, y, turn, () => {
      m.box(-0.4, -0.55, 0.75, 0.55, 0, 7.4, BRICK);
      m.box(-0.4, -0.5, 0.5, 0.5, 7.4, 11.6, BRICK);
      m.fine(() => m.moulding(rectangle(-0.4, -0.55, 0.75, 0.55), [[0, 7.1], [0.14, 7.25], [0.14, 7.42], [-0.12, 7.7]], SLOPE));
      pinnacle(m, 0.05, 0, 11.4, 15, 18, 0.95, BRICK, 45);
      topCross(m, 0.05, 0, 17.9, 0.8, IRON, 0);
    });
  }
  const crest: Point = [5.4, 11.6];
  const eave = grow(choir, 0.4);
  const roofs = { roof: true };
  m.quad([...eave[0]!, eaves], [...eave[1]!, eaves], [...crest, 17.4], [0.9, 11.6, 17.4], TILES, roofs);
  for (const i of [1, 2, 3]) m.triangle([...eave[i]!, eaves], [...eave[i + 1]!, eaves], [...crest, 17.4], TILES, roofs);
  m.quad([...eave[4]!, eaves], [...eave[5]!, eaves], [0.9, 11.6, 17.4], [...crest, 17.4], TILES, roofs);
  // The stepped gable behind the front.
  for (const [w, z] of [[2.8, 19], [1.7, 19.9], [0.6, 20.7]] as const) m.box(-17.2, 12 - w, -16.6, 12 + w, 15.4, z, BRICK);

  m.stretch(1.055, () => bellTowerOfAnne(m));
  wallOfAnne(m);
}

/** The bell tower of 1873. */
function bellTowerOfAnne(m: Model): void {
  const plan = rectangle(-5.3, -12.1, 1.5, -5.4);
  const [cx, cy] = [-1.9, -8.75];
  m.walls(grow(plan, 0.35), 0, 1.1, DEEP, { stands: false, cap: SLOPE });
  m.walls(plan, 0, 17.4, BRICK, { cap: SLOPE }).forEach((side, i) => {
    const u = side.width / 2;
    if (i === 3) {
      const back = side.recess(opening(u, 1.12, 2.9, 4, 'pointed'), 0.3, BRICK);
      back.door(u, 1.15, 2.2, 3.3, WOOD, { top: 'round', frame: skin(0x9c9384) });
      for (let k = 0; k < 3; k++) side.block(u - 1.9, 0, u + 1.9, 1.05 - k * 0.35, 0.4 + k * 0.4, skin(0x8b857a, 'ashlar'));
    }
    deepWindow(side, u, 8.6, 2.2, 6, BRICK, { orders: 4, step: 0.2, depth: 0.14, lights: 3 });
    side.trim(0, side.width, [[0.1, 6.4], [0.3, 6.55], [0.3, 6.75], [0, 7.2]], SLOPE).trim(0, side.width, [[0.06, 7.7], [0.2, 7.8], [0.2, 7.95], [0, 8.2]], SLOPE);
    // Ribs at the corners from the ledge to the cornice.
    for (const v of [0.45, side.width - 0.45]) {
      side.block(v - 0.5, 0, v + 0.5, 16.6, 0.28, BRICK);
      ribs(m, side, [v - 0.36, v - 0.12, v + 0.12, v + 0.36], 8.2, 16.5, 0.1, BRICK, 0.32);
    }
  });
  m.moulding(plan, [[0.28, 16.4], [0.4, 16.55], [0.42, 16.9], [0.6, 17.05], [0.62, 17.5], [0.85, 17.7], [0.85, 18], [0.98, 18.1], [0.98, 18.4], [0, 18.7]], DEEP);
  m.spire(grow(plan, 0.2), 18.6, 25.5, skin(0x7d7264, 'gothic'));
  for (const side of m.faces(grow(plan, -0.9))) {
    // A dormer with a steep gable on every side.
    const u = side.width / 2;
    side.slab([[u - 1, 18.6], [u + 1, 18.6], [u + 1, 21], [u, 22.6], [u - 1, 21]], 0.2, BRICK, -1.6, [opening(u, 19.3, 0.85, 1.9, 'round')]);
    side.shape(opening(u, 19.3, 0.85, 1.9, 'round'), 0, DARK);
    side.trim(u - 1.1, u + 1.1, [[0.2, 18.6], [0.34, 18.7], [0.34, 18.9], [0.2, 19]], SLOPE);
  }
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [x, y] = [cx + dx * 2.95, cy + dy * 2.9];
    const drum = circle(x, y, 0.72, 8, 22.5);
    m.walls(drum, 18.4, 23, BRICK, { cap: null, stands: false }).forEach((side) => side.window(side.width / 2, 20.2, 0.26, 2, { top: 'pointed', glass: DARK, depth: 0.16 }));
    ledge(m, drum, 23.1, 0.2, DEEP, SLOPE);
    m.fine(() => {
      for (let i = 0; i < 4; i++) m.at(x, y, i * 90, () => pinnacle(m, 0.72, 0, 22.2, 23.9, 25, 0.2, BRICK));
    });
    spire(m, x, y, 23.1, 26.6, 0.6, BRICK, { cross: 1.3, rows: 6 });
  }
  const top = rectangle(cx - 1.05, cy - 1.05, cx + 1.05, cy + 1.05);
  m.walls(top, 22.6, 30.4, BRICK, { cap: SLOPE, stands: false }).forEach((side) => {
    for (const u of [0.65, 1.45]) side.window(u, 25.4, 0.42, 4, { top: 'pointed', glass: DARK, depth: 0.2 });
    ribs(m, side, [0.05, 1.05, 2.05], 23, 30.2, 0.09, BRICK, 0.03);
  });
  m.fine(() => battlements(m, [cx - 1.5, cy - 1.5], [cx + 1.5, cy - 1.5], 24.4, 0.3, BRICK, SLOPE));
  m.moulding(top, [[0, 29.9], [0.3, 30.2], [0.32, 30.5], [0, 30.8]], SLOPE);
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) pinnacle(m, cx + dx * 0.95, cy + dy * 0.95, 30.4, 32, 33.6, 0.32, BRICK);
  spire(m, cx, cy, 30.6, 36.4, 0.85, skin(0x3c3b3c, 'seams'), { cross: 2.6, rows: 9 });

}

/** The wall with a gate between the church and the bell tower, and the low house behind the tower. */
function wallOfAnne(m: Model): void {
  const [w0, w1] = [-2.9, -2.05];
  m.solid(rectangle(w0, -5.4, w1, -1.5), 3.2);
  m.solid(rectangle(w0, 1.7, w1, 5.8), 3.2);
  const gate = opening(5.75, 0, 1.9, 3.1, 'pointed');
  const doors = [opening(3.75, 0.05, 0.9, 2.2, 'round'), opening(7.75, 0.05, 0.9, 2.2, 'round')];
  const slits = [1.3, 2.4, 9.1, 10.2].map((u) => rectangle(u - 0.09, 1.1, u + 0.09, 2));
  const wall = screen(m, [w0, 5.85], [w0, -5.5], [[0, -2], [11.35, -2], [11.35, 3.1], [0, 3.1]], [gate, ...doors, ...slits], w1 - w0, BRICK);
  wall.trim(0, 11.35, [[0, 2.65], [0.12, 2.75], [0.12, 2.95], [0, 3.1]], DEEP);
  battlements(m, [-2.47, 5.8], [-2.47, 1.7], 3.1, 0.6, BRICK, SLOPE);
  battlements(m, [-2.47, -1.6], [-2.47, -5.4], 3.1, 0.6, BRICK, SLOPE);
  screen(m, [w0 - 0.15, 1.75], [w0 - 0.15, -1.55], [[0, 3], [3.3, 3], [1.65, 5.6]], [], 1.1, BRICK);
  for (const s of [-1, 1]) rib(m, wall, [[5.75 + s * 1.75, 3], [5.75, 5.75]], 0.13, 0.18, SLOPE);
  for (const y of [1.85, -1.65]) pinnacle(m, -2.47, y, 0, 4.1, 5.6, 0.7, BRICK);
  m.fine(() => {
    for (const u of [3.75, 7.75]) for (let k = 0; k < 6; k++) wall.at(u - 0.38 + k * 0.15, 0, -0.4, () => m.box(-0.02, -0.02, 0.02, 0.02, 0.05, 2, DARK));
  });

  const house: Point[] = [[1.5, -13.2], [22.5, -19.4], [22.2, -15.3], [13.8, -12.7], [14.4, -9.4], [1.5, -6.3]];
  const cream = skin(0xd9c9a4, 'plaster');
  m.walls(house, 0, 4.1, cream, { cap: null }).forEach((side, i) => {
    if (side.width < 5) return;
    side.row(Math.round(side.width / 3.6), (u, k) => (i === 5 ? null : k % 3 === 1 ? side.window(u, 0.7, 1.4, 1.9, { top: 'round', frame: LIME, panes: [2, 3] }) : side.window(u, 1.3, 0.9, 1.2, { panes: [2, 2] })));
  });
  cornice(m, house, 3.7, 4.1, 0.3, cream);
  const [r0, r1]: [Point, Point] = [[1.5, -9.9], [20.4, -16.9]];
  const e = grow(house, 0.35);
  const t = { roof: true };
  m.quad([...e[0]!, 4], [...e[1]!, 4], [...r1, 6.9], [...r0, 6.9], TILES, t);
  m.triangle([...e[1]!, 4], [...e[2]!, 4], [...r1, 6.9], TILES, t);
  m.quad([...e[2]!, 4], [...e[3]!, 4], [11, -13.4, 6.9], [...r1, 6.9], TILES, t);
  m.triangle([...e[3]!, 4], [...e[4]!, 4], [11, -13.4, 6.9], TILES, t);
  m.quad([...e[4]!, 4], [...e[5]!, 4], [...r0, 6.9], [11, -13.4, 6.9], TILES, t);
}

const RED = skin(0xb4503b, 'plaster');

/** The Bernardine church: a huge brick hall with a painted gable of three tiers. */
function bernardine(m: Model): void {
  m.glow = 0.6;
  const [w, e, s, n] = [-29.4, 14.1, -5.4, 20.4];
  const top = 21.6;
  const ridge = 36.6;
  const nave = rectangle(w, s, e, n);
  const dark = skin(0x885443, 'gothic');
  m.walls(nave, 0, top, dark, { cap: null }).forEach((side, i) => {
    const u = side.width / 2;
    if (i === 3) {
      deepWindow(side, u, 9.6, 2.9, 8, LIME, { orders: 2, step: 0.5, depth: 0.3, lights: 4, white: LIME });
      deepWindow(side, u - 9.3, 8.7, 1.5, 8.2, LIME, { orders: 2, step: 0.42, depth: 0.28, lights: 3, white: LIME });
      deepWindow(side, u + 9.3, 7, 1.7, 10, LIME, { orders: 2, step: 0.42, depth: 0.28, lights: 3, white: LIME });
      for (const v of [u - 5.6, u + 5.6]) {
        buttress(side, v, 0, 12, 19.4, 1.5, 1.1, dark, SLOPE);
        // Blind tracery beside the buttresses.
        for (const x of [v + (v < u ? 1.7 : -1.7)]) for (const dx of [-0.5, 0.5]) side.recess(opening(x + dx, 15.6, 0.7, 2.6, 'pointed'), 0.14, shaded(dark, 0.8));
      }
      side.teeth(20.1, 20.7, 0.42, 0.42, 0.3, dark);
    } else if (i !== 1) {
      const count = 6;
      side.row(count, (v) => deepWindow(side, v, 8, 2.1, 9.6, LIME, { orders: 2, step: 0.46, depth: 0.3, lights: 3, white: LIME }));
      for (let k = 1; k < count; k++) buttress(side, (k * side.width) / count, 0, 11, 18.4, 1.3, 1.2, dark, SLOPE);
      side.block(0, 19.9, side.width, 21, 0.12, LIME);
    }
    side.trim(0, side.width, [[0.35, -0.2], [0.35, 1.4], [0, 1.8]], dark);
  });
  cornice(m, nave, 20.8, top, 0.5, dark, SLOPE);
  // Its steep roof, with small windows in it.
  m.gable(w + 0.5, s, e, n, top, ridge, TILES, { along: 'x', ends: dark, over: 0.5 });
  const slope = (ridge - top) / ((n - s) / 2);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const x = w + 9 + k * 8;
      const y = side < 0 ? s + 3.2 : n - 3.2;
      const z = top + 3.2 * slope;
      m.at(x, y, side < 0 ? 0 : 180, () => {
        m.loft([[-0.8, -0.8], [0.8, -0.8], [0, 1.4], [0, 1.4]], z - 0.9, [[0, -0.8], [0, -0.8], [0, 1.4], [0, 1.4]], z + 0.5, TILES, { stands: false, cap: null });
        m.triangle([-0.55, -0.84, z - 0.75], [0.55, -0.84, z - 0.75], [0, -0.84, z + 0.25], DARK);
      });
    }
  }
  gableOfBernardines(m, w - 0.1, s, n, top);

  // Eight-sided turrets on both sides of the front.
  for (const [x, y] of [[-27.6, -5.7], [-28.3, 20.4]] as const) {
    const ring = circle(x, y, 2.2, 8, 22.5);
    m.walls(ring, 0, 24.6, dark, { cap: null }).forEach((side) => {
      for (const z of [6, 11, 16]) side.recess(opening(side.width / 2, z, 0.62, 3.6, 'pointed'), 0.15, LIME);
      m.fine(() => {
        // A net of crossing brick bands.
        for (let k = 0; k < 3; k++) for (const d of [-1, 1]) rib(m, side, [[d < 0 ? 0.1 : side.width - 0.1, 21.4 + k], [d < 0 ? side.width - 0.1 : 0.1, 22.4 + k]], 0.07, 0.03, shaded(dark, 1.25));
      });
    });
    for (const z of [5.4, 10.4, 15.4, 20.6]) ledge(m, ring, z, 0.2, dark, LIME);
    cornice(m, ring, 24.4, 25, 0.35, LIME);
    const head = circle(x, y, 1.95, 8, 22.5);
    m.walls(head, 25, 28.8, RED, { cap: null, stands: false }).forEach((side) => {
      side.recess(rectangle(side.width / 2 - 0.4, 26.6, side.width / 2 + 0.4, 27.6), 0.06, LIME).disc(side.width / 2, 27.1, 0.24, 0.02, DARK, 12);
      side.block(0, 25.9, side.width, 26.1, 0.06, LIME);
    });
    cornice(m, head, 28.3, 28.9, 0.35, LIME);
    m.spire(grow(head, 0.4), 28.9, 30.6, skin(0x53605c, 'seams'));
    topCross(m, x, y, 30.4, 2, IRON, 90);
  }

  // The choir, the slim tower beside it, and what was built against the walls.
  const choir: Point[] = [[14, 0.1], [30.8, 0.2], [35.7, 3.6], [36.6, 10.8], [31.2, 14], [14, 14]];
  m.walls(choir, 0, 15.4, dark, { cap: null }).forEach((side, i) => {
    if (i === 5) return;
    side.row(i % 4 ? 1 : 4, (u) => deepWindow(side, u, 5.4, 1.5, 8, LIME, { orders: 1, step: 0.45, depth: 0.35, lights: 2, white: LIME }));
    for (let k = 0; k <= (i % 4 ? 1 : 4); k++) buttress(side, Math.min(side.width - 0.5, Math.max(0.5, (k * side.width) / (i % 4 ? 1 : 4))), 0, 7, 13, 1, 1.1, dark, SLOPE);
  });
  cornice(m, choir, 14.8, 15.4, 0.4, dark, SLOPE);
  const eave = grow(choir, 0.4);
  const crest = [[14, 7, 24.5], [29, 7.1, 24.5]] as const;
  const t = { roof: true };
  m.quad([...eave[0]!, 15.4], [...eave[1]!, 15.4], crest[1], crest[0], TILES, t);
  for (const i of [1, 2, 3]) m.triangle([...eave[i]!, 15.4], [...eave[i + 1]!, 15.4], crest[1], TILES, t);
  m.quad([...eave[4]!, 15.4], [...eave[5]!, 15.4], crest[0], crest[1], TILES, t);

  const [tx, ty] = [13.45, -5.65];
  for (const [low, high, r, open] of [[0, 14, 3.45, false], [14, 25, 3.25, false], [25, 35.6, 3, true]] as const) {
    const ring = circle(tx, ty, r, 8, 22.5);
    m.walls(ring, low, high, dark, { cap: SLOPE, stands: low === 0 }).forEach((side) => {
      for (const u of [side.width * 0.28, side.width * 0.72]) side.recess(opening(u, low + 1.6, 0.62, high - low - 3.4, 'pointed'), 0.18, open ? DARK : shaded(dark, 0.78));
      if (open) side.window(side.width / 2, low + 8.9, 0.5, 0.5, { glass: DARK });
      ribs(m, side, [0], low, high, 0.14, dark, 0);
    });
    ledge(m, ring, high, 0.3, dark, SLOPE);
  }
  m.spire(circle(tx, ty, 3.4, 8, 22.5), 35.8, 38.6, skin(0x55635f, 'seams'));
  topCross(m, tx, ty, 38.4, 1.8, IRON, 0);

  // The porch.
  const porch = m.walls(rectangle(-34.2, 2.4, w, 12.9), 0, 6.9, dark, { cap: null });
  porch[3]!.door(5.25, 0, 2.5, 3.9, WOOD, { top: 'round', frame: LIME });
  for (const u of [1.9, 8.6]) porch[3]!.window(u, 0.9, 1.3, 1.6, { top: 'round', frame: LIME });
  m.quad([-34.6, 2, 6.8], [w, 2, 9.4], [w, 13.3, 9.4], [-34.6, 13.3, 6.8], TILES, t);
  m.quad([-34.6, 2, 6.6], [-34.6, 2, 6.8], [-34.6, 13.3, 6.8], [-34.6, 13.3, 6.6], TILES);
  m.triangle([-34.2, 2.4, 6.8], [w, 2.4, 6.8], [w, 2.4, 9.3], dark);
  m.triangle([w, 12.9, 6.8], [-34.2, 12.9, 6.8], [w, 12.9, 9.3], dark);

  // Chapels on the south side: the Three Kings with its rounded end, and another further east.
  const plaster = skin(0xddcfb4, 'plaster');
  const kings: Point[] = [[-20, -5.4], [-20.1, -14.9], [-17, -19.2], [-11.9, -19.2], [-8.6, -15.3], [-8.2, -5.4]];
  m.walls(kings, 0, 7.4, plaster, { cap: null }).forEach((side, i) => i < 5 && side.row(side.width > 7 ? 2 : 1, (u) => side.window(u, 2.6, 1.3, 2.9, { top: 'round', frame: LIME, panes: [2, 4] })));
  cornice(m, kings, 6.8, 7.4, 0.4, LIME);
  const ke = grow(kings, 0.45);
  m.quad([...ke[0]!, 7.4], [...ke[1]!, 7.4], [-14.4, -13.4, 11.4], [-14.2, -5.4, 11.4], TILES, t);
  for (const i of [1, 2, 3]) m.triangle([...ke[i]!, 7.4], [...ke[i + 1]!, 7.4], [-14.4, -13.4, 11.4], TILES, t);
  m.quad([...ke[4]!, 7.4], [...ke[5]!, 7.4], [-14.2, -5.4, 11.4], [-14.4, -13.4, 11.4], TILES, t);
  m.walls(rectangle(9, -19.4, 22, -6.7), 0, 8.4, plaster, { cap: null }).forEach((side) => side.row(3, (u) => side.window(u, 3.4, 1.2, 2.4, { frame: LIME, panes: [2, 3] })));
  cornice(m, rectangle(9, -19.4, 22, -6.7), 7.8, 8.4, 0.4, LIME);
  m.hip(9, -19.4, 22, -6.7, 8.4, 13, TILES, 0.5);
  for (const [x0, y0, x1, y1] of [[-3, -9.2, -8.2, -5.4], [5.4, -15.2, 9, -5.4], [-23.8, -11.2, -20, -5.4]] as const) {
    const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
    m.walls(rectangle(a, y0, b, y1), 0, 5.4, plaster, { cap: null });
    m.quad([a - 0.3, y0 - 0.4, 5.2], [b + 0.3, y0 - 0.4, 5.2], [b + 0.3, y1, 7.4], [a - 0.3, y1, 7.4], TILES, t);
    m.triangle([a, y1, 5.3], [a, y0, 5.3], [a, y1, 7.3], plaster);
    m.triangle([b, y0, 5.3], [b, y1, 5.3], [b, y1, 7.3], plaster);
  }
}

/** The gable: white hollows between red strips, ledges, scrolls, and Christ on the cross in the middle. */
function gableOfBernardines(m: Model, x: number, s: number, n: number, low: number): void {
  const wide = n - s;
  const u = wide / 2;
  const thick = 1;
  const curve = (side: number, from: Point, to: Point, bend: number): Point[] => flame([side * from[0], from[1]], [side * to[0], to[1]], bend, 8).map(([v, z]) => [u + v, z] as const);
  // Its outline on one side, from the bottom up; the other side is the same.
  const right: Point[] = [[u + 12.4, low], [u + 12.4, 24.7], ...curve(1, [12.1, 24.8], [8.6, 28.4], 2), [u + 8.6, 29.3], [u + 6.9, 29.4], ...curve(1, [6.7, 29.5], [3.3, 33.2], 1.9), [u + 3.3, 34.6], ...curve(1, [2.9, 34.9], [1.3, 36.7], 1.6), [u + 1.2, 37.4], [u, 38]];
  // From the lower left, anticlockwise as seen from the front.
  const ring = [...right, ...right.map(([v, z]) => [2 * u - v, z] as const).reverse().slice(1)];
  const front: Face = screen(m, [x, n], [x, s], ring, [], thick, RED);
  const white = (at: number, z: number, w: number, h: number) => front.slab(opening(at, z, w, h, 'round'), 0.02, LIME, 0).slab(grow(opening(at, z, w, h, 'round'), 0.12), 0.12, RED, 0, [opening(at, z, w, h, 'round')]);
  for (let i = 0; i < 8; i++) white(u - 10.5 + i * 3, 22.1, 1.6, 1.9);
  for (const v of [-6.9, -4.2, 4.2, 6.9]) {
    white(u + v, 25.6, 1.35, 2.7);
    front.disc(u + v, 26.2, 0.32, 0.05, DARK, 14);
  }
  for (const v of [-1.35, 1.35]) white(u + v, 31.6, 1.45, 2.3);
  const line = (z: number, half: number, high = 0.3) => front.trim(u - half, u + half, [[0, z - high], [0.16, z - high * 0.8], [0.18, z - high * 0.4], [0.36, z - high * 0.25], [0.36, z], [0, z + 0.06]], LIME);
  line(21.9, 12.6, 0.25);
  line(24.8, 12.5);
  for (const side of [-1, 1]) {
    front.trim(Math.min(u + side * 2.2, u + side * 8.8), Math.max(u + side * 2.2, u + side * 8.8), [[0, 29], [0.18, 29.05], [0.36, 29.2], [0.36, 29.4], [0, 29.46]], LIME);
    front.trim(Math.min(u + side * 2.2, u + side * 8.7), Math.max(u + side * 2.2, u + side * 8.7), [[0, 28.5], [0.12, 28.55], [0.12, 28.7], [0, 28.75]], LIME);
    // Scrolls at the ends of the ledges, and white edges along the curves.
    for (const [v, z, r] of [[11.5, 25.3, 0.62], [6.1, 30, 0.5], [2.5, 35.2, 0.4]] as const) {
      front.slab(circle(u + side * v, z, r, 18), 0.22, LIME, 0).slab(circle(u + side * v, z, r * 0.72, 16), 0.24, RED, 0.22).slab(circle(u + side * v, z, r * 0.36, 12), 0.27, LIME, 0.24);
    }
    for (const [from, to, bend] of [[[12.1, 24.8], [8.6, 28.4], 2], [[6.7, 29.5], [3.3, 33.2], 1.9], [[2.9, 34.9], [1.3, 36.7], 1.6]] as const) rib(m, front, curve(side, from, to, bend), 0.13, 0, LIME);
    front.pilaster(u + side * 9.1 - side * 0.8, 24.9, 28.4, 0.5, 0.1, RED);
  }
  line(31.3, 6.4);
  line(34.7, 3.5);
  front.trim(u - 1.6, u + 1.6, [[0, 36.6], [0.25, 36.75], [0.25, 36.95], [0, 37]], LIME);
  // The hollow in the middle, with a painted wall behind the figure.
  const hollow = opening(u, 25.2, 3.5, 5.3, 'round');
  front.slab(grow(hollow, 0.3), 0.3, LIME, 0, [hollow]);
  front.slab(hollow, 0.015, skin(0x7d8590, 'plaster'), 0);
  front.slab(rectangle(u - 1.2, 25.3, u + 1.2, 28.4), 0.03, skin(0x8c2f27, 'plaster'), 0);
  front.block(u - 0.09, 25.4, u + 0.09, 29.4, 0.12, skin(0x5b4636, 'boards')).block(u - 1.15, 28.3, u + 1.15, 28.5, 0.12, skin(0x5b4636, 'boards'));
  front.at(u, 25.9, 0.2, () => m.fine(() => m.sculpt(0.055, 0.05, () => {
    const pale = skin(0xe5dccb);
    m.limb([0, 0, 0.3], [0, 0, 1.2], 0.12, 0.16, pale);
    m.ball(0, 0, 1.6, 0.27, 0.15, 0.42, pale);
    m.ball(0, -0.04, 2.25, 0.14, 0.15, 0.18, pale);
    m.ball(0, 0, 1.15, 0.26, 0.17, 0.17, LIME);
    for (const side of [-1, 1]) m.limb([side * 0.22, 0, 1.95], [side * 1, 0, 2.45], 0.09, 0.06, pale);
  })));
  topCross(m, x + thick / 2, (s + n) / 2, 37.8, 2.7, IRON, 90);
}

export const VILNIUS_BERNARDINES: readonly Landmark[] = [
  {
    id: 'vilnius-st-anne',
    name: "St Anne's Church",
    localName: 'Šv. Onos bažnyčia',
    also: ['Šventos Onos bažnyčia', 'Saint Anne', 'Church of St Anne'],
    town: 'Vilnius',
    site: { latitude: 54.6830431, longitude: 25.2932589 },
    placedBy: 'overture',
    axis: -9.9,
    front: 165,
    distance: 44,
    made: 'About 1500, the bell tower in 1873',
    about: 'The masterpiece of brick Gothic in Lithuania. Bricks of 33 shapes were used for its front.',
    height: { metres: 38.5, mast: 2.6, from: 'photos', range: [35, 42] },
    measured: 'the height of its front, 30 m, from photos',
    guessed: 'the sizes of the smallest details',
    replaces: [{ latitude: 54.6830431, longitude: 25.2932589 }],
    build: saintAnne,
  },
  {
    id: 'vilnius-bernardine',
    name: 'Bernardine Church',
    localName: 'Bernardinų bažnyčia',
    also: ['Šv. Pranciškaus Asyžiečio bažnyčia', 'Church of St Francis of Assisi', 'Šv. Pranciškaus ir šv. Bernardino bažnyčia', 'St Francis and St Bernard'],
    town: 'Vilnius',
    site: { latitude: 54.6830434, longitude: 25.2940277 },
    placedBy: 'overture',
    axis: 11,
    front: 190,
    distance: 52,
    made: 'Early 16th century, its gable from the 17th',
    about: 'A Gothic church of the Bernardine monks behind St Anne’s, built so strongly that it was part of the city’s defences.',
    height: { metres: 38, mast: 2.5, from: 'photos', range: [34, 42] },
    guessed: 'the back of the church and the chapels on its south side',
    replaces: [{ latitude: 54.6830961, longitude: 25.2938927 }],
    build: bernardine,
  },
];

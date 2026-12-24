import { topCross } from './classic';
import { buttress, crossGables, deepWindow, rake } from './gothic';
import { CORNICE, circle, opening, PLINTH, profile, rectangle, skin, type Face, type Model, type Point } from './model';
import { GRANITE } from './parts';

const BRICK = skin(0xb07d5e, 'brick');
const DARK_BRICK = skin(0x8f5c43, 'brick');
const LIGHT_BRICK = skin(0xbd8863, 'brick');
const METAL = skin(0xd3d8da, 'seams');
const EDGE = skin(0xd3d8da);
const BARS = skin(0xe4e4de);
const STONE = skin(0x7d7a76, 'boulders');
const WOOD = skin(0x6b3a22, 'boards');
const IRON = skin(0x8d9294);

/** Half of a pointed arch is as high as this many times its width. */
const RISE = Math.sin(Math.PI / 3);

/** A strip along the top of a pointed arch. `z` is where the arch starts to bend. */
function hood(face: Face, u: number, z: number, width: number, thick: number, out: number, look = EDGE): void {
  const line = (w: number) => opening(u, z, w, w * RISE, 'pointed').slice(2);
  face.slab([...line(width + 2 * thick), ...line(width).reverse()], out, look);
}

/** A slim brick turret with a hollow on each side, four gables and a white metal tip with a cross. */
function turret(m: Model, x: number, y: number, low: number, eaves: number, tip: number, width: number): void {
  const half = width / 2;
  const ring = rectangle(x - half, y - half, x + half, y + half);
  m.walls(ring, low, eaves, BRICK, { cap: null, stands: false }).forEach((side) => {
    side.recess(opening(half, low + 0.35, width * 0.4, eaves - low - 0.35, 'pointed'), 0.1, DARK_BRICK);
    m.fine(() => side.slab([[0, eaves], [width, eaves], [half, eaves + width * 0.75]], 0.02, BRICK, -0.1));
  });
  crossGables(m, x, y, half, eaves, eaves + width * 0.75, METAL, 0.07);
  m.spire(circle(x, y, half * 0.95, 4, 45), eaves + width * 0.2, tip, METAL);
  topCross(m, x, y, tip - 0.05, 0.75, IRON, 90, EDGE);
}

/** A sloping white cover on top of a ledge. */
function cover(m: Model, ring: Point[], z: number, out: number, closed = true): void {
  m.moulding(ring, [[out, z], [out + 0.03, z + 0.03], [-0.12, z + out * 0.7]], EDGE, { closed });
}

/** St Anthony of Padua's. Its front with the tower looks along -x. */
export function birstonasChurch(m: Model): void {
  const [left, right, middle] = [-7.6, 7.5, -0.05];
  const [front, end] = [-12.1, 14.1];
  const [eaves, ridge] = [9, 16];

  const nave = m.walls(rectangle(front, left, end, right), 0, eaves, BRICK, { cap: null });
  m.gable(front, left, end, right, eaves, ridge, METAL, { along: 'x', ends: null, over: 0 });
  for (const i of [0, 2]) {
    const side = nave[i]!;
    side.trim(0, side.width, profile(PLINTH, 0.16, -2, 1), STONE);
    const bay = side.width / 6;
    for (let k = 0; k < 6; k++) {
      deepWindow(side, (k + 0.5) * bay, 2.7, 1.15, 4.7, BRICK, { orders: 1, step: 0.22, lights: 2 });
      hood(side, (k + 0.5) * bay, 7.4 - 1.15 * RISE, 1.75, 0.09, 0.07);
      if (k) buttress(side, k * bay, 0, 4, 7.4, 0.75, 1, BRICK, EDGE);
    }
    side.trim(0, side.width, profile(CORNICE, 0.3, 8.4, eaves), LIGHT_BRICK);
    m.fine(() => side.teeth(8.2, 8.42, 0.16, 0.18, 0.14, LIGHT_BRICK));
  }

  // Both ends of the nave stand up over its roof in steps, with a turret on every corner.
  for (const back of [false, true]) {
    const x = back ? end : front;
    m.at(x, middle, back ? 180 : 0, () => {
      // Here -x is outside, and u runs along -y.
      const half = 7.2;
      const line: Point[] = [[0, 0], [0, 15.2], [2.05, 15.2], [2.05, 15.75], [2.95, 15.75], [2.95, 16.35], [3.85, 16.35], [3.85, 17], [4.8, 17], [4.8, 17.6], [2 * half - 4.8, 17.6]];
      const outline: Point[] = [[0, -2], [2 * half, -2], ...line.slice(1).map(([u, z]): Point => [2 * half - u, z]), ...line.slice(1).reverse()];
      const wall = m.wall([0, half], [0, -half], outline, BRICK);
      m.wall([0.5, -half], [0.5, half], outline.map(([u, z]): Point => [2 * half - u, z]).reverse(), BRICK);
      // White metal lies on every step.
      for (let k = 1; k + 1 < line.length; k += 2) {
        const [[u0, z], [u1]] = [line[k]!, line[k + 1]!];
        for (const [a, b] of k + 2 < line.length ? [[u0, u1], [2 * half - u1, 2 * half - u0]] as const : [[u0, u1]] as const) {
          m.box(-0.07, half - b - 0.03, 0.57, half - a + 0.03, z - 0.02, z + 0.12, EDGE);
          m.quad([0, half - a, z - 0.6], [0.5, half - a, z - 0.6], [0.5, half - a, z], [0, half - a, z], BRICK);
          m.quad([0.5, half - b, z - 0.6], [0, half - b, z - 0.6], [0, half - b, z], [0.5, half - b, z], BRICK);
        }
      }
      wall.trim(0, 2 * half, profile(PLINTH, 0.16, -2, 1), STONE);
      for (const s of [-1, 1]) {
        const u = half + s * 5.1;
        const deep = wall.recess(opening(u, 3.6, 1.7, 6.4, 'pointed'), 0.25, BRICK);
        deep.window(u, 4.2, 0.95, 5, { top: 'pointed', panes: [2, 6], bars: BARS, depth: 0.2 });
        hood(wall, u, 10 - 1.7 * RISE, 1.75, 0.11, 0.1);
        wall.trim(u - 1.35, u + 1.35, profile(CORNICE, 0.32, 10.6, 11.1), LIGHT_BRICK).trim(u - 1.35, u + 1.35, [[0.32, 11.1], [0.34, 11.14], [0, 11.4]], EDGE);
        m.fine(() => {
          for (let k = -3; k <= 3; k++) wall.block(u + k * 0.36 - 0.09, 10.4, u + k * 0.36 + 0.09, 10.62, 0.18, LIGHT_BRICK);
        });
        // Little hollows go up with the steps.
        for (const [d, z] of [[-0.85, 11.6], [0, 12.1], [0.85, 12.7]] as const) wall.recess(opening(half + s * (5.1 - d), z, 0.42, 1.15, 'pointed'), 0.18, DARK_BRICK);
        // The corner piers, with their turrets.
        const y = -s * half;
        const pier = rectangle(-0.65, y - 0.6, 0.65, y + 0.6);
        m.walls(pier, 0, 13.9, BRICK).forEach((side) => {
          side.trim(0, side.width, profile(PLINTH, 0.14, -2, 1), STONE, true);
          side.block(0, 1, side.width, 4.1, 0.16, BRICK).trim(-0.16, side.width + 0.16, [[0.2, 4.08], [0.22, 4.14], [0, 4.5]], EDGE);
          side.recess(opening(side.width / 2, 4.9, 0.36, 7.4, 'pointed'), 0.1, DARK_BRICK);
        });
        cover(m, pier, 13.9, 0.08);
        turret(m, 0, y, 13.9, 16.1, 18.3, 0.95);
      }
      if (back) wall.recess(circle(half, 13.6, 0.75, 20), 0.35, skin(0x232b30, 'leaded'));
    });
  }

  // The tower: a wide shaft with a tall window over the door.
  const [cx, cy] = [-12.95, -0.55];
  const shaft = rectangle(-16.3, -4.5, -9.2, 3.4);
  m.solid(shaft, 16.2);
  const walls = m.walls(shaft, 0, 16.2, BRICK, { cap: null });
  walls.forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.16, -2, 1), STONE, true);
    side.block(0, 15.4, side.width, 15.75, 0.05, LIGHT_BRICK);
    if (i === 0 || i === 2) {
      deepWindow(side, i ? 5.2 : 1.9, 9.2, 0.9, 4.4, BRICK, { orders: 1, lights: 2 });
      side.recess(opening(i ? 5.2 : 1.9, 3.4, 0.8, 4, 'pointed'), 0.15, DARK_BRICK);
    }
  });
  m.moulding(shaft, profile(CORNICE, 0.24, 15.85, 16.2), DARK_BRICK);
  cover(m, shaft, 16.2, 0.24);
  m.flat(shaft, 16.25, METAL);
  const face = walls[3]!;
  const at = 3.4 - middle + 0.5;
  const tall = face.recess(opening(at, 8.6, 3.5, 6.4, 'pointed'), 0.3, BRICK).recess(opening(at, 8.75, 2.95, 6, 'pointed'), 0.25, DARK_BRICK);
  tall.window(at, 8.95, 2.45, 5.35, { top: 'pointed', panes: [6, 9], bars: BARS, frame: BARS, depth: 0.15, sill: false });
  m.fine(() => {
    // The thick bars: one line up the middle, one where the arch starts, and two small arches under it.
    const spring = 14.3 - 2.45 * RISE;
    tall.block(at - 0.07, 9, at + 0.07, spring + 1.2, -0.02, BARS, -0.14).block(at - 1.2, spring - 0.08, at + 1.2, spring + 0.08, -0.02, BARS, -0.14);
    for (const s of [-1, 1]) hood(tall, at + s * 0.6, spring + 0.08, 1.05, 0.06, 0.02, BARS);
  });
  hood(face, at, 15 - 3.5 * RISE, 3.6, 0.16, 0.14);

  // The doorway stands out in front of it.
  const porch = rectangle(-16.95, -3.55, -16.2, 2.45);
  const gate = m.walls(porch, 0, 8.6, BRICK, { cap: EDGE })[3]!;
  const mid = 3;
  gate.trim(0, 6, profile(PLINTH, 0.16, -2, 1), STONE, true);
  gate.block(0, 1, 1.1, 5.2, 0.14, BRICK).block(4.9, 1, 6, 5.2, 0.14, BRICK);
  for (const u of [0.55, 5.45]) gate.trim(u - 0.6, u + 0.6, [[0.17, 5.18], [0.2, 5.24], [0, 5.5]], EDGE);
  let on = gate;
  for (const [w, h, look] of [[3.3, 6.05, DARK_BRICK], [2.75, 5.55, BRICK]] as const) on = on.recess(opening(mid, 0.45, w, h, 'pointed'), 0.22, look);
  on.window(mid, 3.35, 2.1, 2.05, { top: 'pointed', panes: [4, 2], bars: WOOD, frame: WOOD, depth: 0.2, sill: false });
  on.door(mid, 0.45, 2.1, 2.9, WOOD, { frame: skin(0x54301f, 'boards'), depth: 0.2 });
  hood(gate, mid, 6.5 - 3.3 * RISE, 3.45, 0.13, 0.12);
  for (let k = 0; k < 6; k++) gate.recess(opening(mid + (k - 2.5) * 0.92, 6.95, 0.36, 1.05, 'pointed'), 0.22, DARK_BRICK);
  for (let k = 0; k < 6; k++) gate.trim(mid + (k - 2.5) * 0.92 - 0.3, mid + (k - 2.5) * 0.92 + 0.3, [[0, 6.72], [0.08, 6.76], [0.08, 6.86], [0, 6.95]], EDGE);
  gate.trim(0, 6, profile(CORNICE, 0.2, 8.3, 8.6), LIGHT_BRICK, true).trim(0, 6, [[0.2, 8.6], [0.24, 8.64], [-0.4, 8.95]], EDGE, true);
  for (let k = 0; k < 4; k++) m.box(-17.2 - (3 - k) * 0.36, middle - 0.5 - 2 - (3 - k) * 0.36, -16.5, middle - 0.5 + 2 + (3 - k) * 0.36, -1, 0.115 * (k + 1), GRANITE);

  // A square stage with cut corners, with a round window and four turrets.
  const cut = (h: number, c: number): Point[] => [[cx - c, cy - h], [cx + c, cy - h], [cx + h, cy - c], [cx + h, cy + c], [cx + c, cy + h], [cx - c, cy + h], [cx - h, cy + c], [cx - h, cy - c]];
  const stage = cut(3.12, 2.3);
  m.solid(cut(3.03, 2.2), 27.6);
  m.walls(stage, 16.2, 20.5, BRICK, { cap: METAL, stands: false }).forEach((side, i) => {
    if (i % 2) return;
    const u = side.width / 2;
    const ring = side.recess(circle(u, 17.7, 0.75, 24), 0.12, LIGHT_BRICK);
    ring.recess(circle(u, 17.7, 0.5, 24), 0.3, skin(0x1f2326, 'leaded'));
    side.slab(circle(u, 17.7, 1.02, 28), 0.1, EDGE, 0, [circle(u, 17.7, 0.9, 28)]).slab(circle(u, 17.7, 0.9, 28), 0.05, LIGHT_BRICK, 0, [circle(u, 17.7, 0.75, 24)]);
    // Short piers hang from the ledge, longer towards the corners.
    for (let k = -3; k <= 3; k++) side.block(u + k * 0.66 - 0.2, 20.1 - [0.55, 0.55, 1.1, 2.1][Math.abs(k)]!, u + k * 0.66 + 0.2, 20.2, 0.09, BRICK);
  });
  m.moulding(stage, profile(CORNICE, 0.2, 20.15, 20.5), DARK_BRICK);
  cover(m, stage, 20.5, 0.2);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) turret(m, sx < 0 ? -15.82 : -9.9, sy < 0 ? -4 : 2.9, 16.25, 19.6, 22.2, 0.85);

  // The belfry, with two tall openings and a gable on each of its four main sides.
  const belfry = cut(3.03, 2.2);
  const [foot, top, peak] = [20.5, 27.6, 31.8];
  const louvres = skin(0x2b2724, 'slats');
  m.walls(belfry, foot, top, BRICK, { cap: null, stands: false }).forEach((side, i) => {
    const u = side.width / 2;
    if (i % 2) return;
    for (const s of [-1, 1]) {
      side.recess(opening(u + s * 0.93, 20.9, 1.1, 5, 'pointed'), 0.12, BRICK).window(u + s * 0.93, 20.9, 0.76, 4.7, { top: 'pointed', glass: louvres, panes: [1, 1], depth: 0.35 });
      hood(side, u + s * 0.93, 25.9 - 1.1 * RISE, 1.16, 0.1, 0.1);
    }
    m.fine(() => side.teeth(26.75, 27.1, 0.16, 0.2, 0.12, LIGHT_BRICK));
  });
  m.moulding(belfry, profile(CORNICE, 0.3, 27.05, top), DARK_BRICK);
  for (let turn = 0; turn < 4; turn++) {
    m.at(cx, cy, turn * 90, () => {
      const half = 2.55;
      const gable = m.wall([-half, -3.12], [half, -3.12], [[0, top], [2 * half, top], [half, peak]], BRICK);
      rake(gable, 0, 2 * half, top, peak, 0.42, 0.16, DARK_BRICK);
      m.fine(() => {
        for (const s of [-1, 1]) for (let k = 1; k < 9; k++) gable.block(half + s * (half - k * 0.28) - 0.07, top + (k * 0.28 * (peak - top)) / half - 0.95, half + s * (half - k * 0.28) + 0.07, top + (k * 0.28 * (peak - top)) / half - 0.68, 0.1, LIGHT_BRICK);
      });
      gable.recess(circle(half, 28.9, 0.3, 16), 0.2, skin(0x1d1a18));
      gable.slab(circle(half, 28.9, 0.46, 18), 0.07, LIGHT_BRICK, 0, [circle(half, 28.9, 0.3, 16)]);
      // The small roof behind the gable.
      const [o, h] = [0.12, half + 0.1];
      m.quad([h, -3.3, top - 0.1], [h, 0, top - 0.1], [0, 0, peak + o], [0, -3.3, peak + o], METAL, { roof: true });
      m.quad([-h, 0, top - 0.1], [-h, -3.3, top - 0.1], [0, -3.3, peak + o], [0, 0, peak + o], METAL, { roof: true });
    });
  }
  // White metal stands steep on the cut corners, and the spire comes out of it.
  m.loft(cut(3.15, 2.3), top + 0.02, cut(2.5, 1.9), 29.9, METAL, { stands: false });
  m.loft(cut(2.5, 1.9), 29.9, circle(cx, cy, 1.95, 8, 22.5), 30.9, METAL, { stands: false });
  m.moulding(circle(cx, cy, 1.85, 8, 22.5), [[0, 30.8], [0.14, 30.9], [0.14, 31.05], [0, 31.2]], EDGE);
  m.lathe(cx, cy, [[1.88, 30.9], [1.62, 32], [0.1, 40.8]], METAL, { sides: 8, smooth: false, from: 22.5 });
  m.ball(cx, cy, 41, 0.28, 0.28, 0.3, EDGE);
  topCross(m, cx, cy, 41.15, 2.2, IRON, 90, EDGE);

  // A small turret of metal sits on the ridge.
  const [fx, fy] = [4.4, middle];
  m.loft(circle(fx, fy, 1.45, 8, 22.5), 14.7, circle(fx, fy, 0.95, 8, 22.5), 16.6, METAL, { stands: false });
  m.fine(() => {
    for (const [x, y] of circle(fx, fy, 0.85, 8, 22.5)) m.limb([x, y, 16.5], [x, y, 17.8], 0.08, 0.08, EDGE, 6);
  });
  m.walls(circle(fx, fy, 0.45, 8, 22.5), 16.5, 17.8, skin(0x4b4f50), { stands: false });
  m.walls(circle(fx, fy, 0.95, 8, 22.5), 17.7, 18.2, EDGE, { stands: false }).forEach((side) => side.slab([[0, 18.2], [side.width, 18.2], [side.width / 2, 19.2]], 0.02, EDGE, -0.2));
  m.spire(circle(fx, fy, 0.98, 8, 22.5), 18.2, 21.6, METAL);
  topCross(m, fx, fy, 21.5, 2.1, IRON, 90, EDGE);

  // The end for the altar has three sides, and a low room stands beside it.
  const apse: Point[] = [[end, -3.7], [17.1, -1.9], [17.1, 1.7], [end, 3.5]];
  m.walls(apse, 0, 7.6, BRICK, { cap: null }).slice(0, 3).forEach((side) => {
    side.trim(0, side.width, profile(PLINTH, 0.16, -2, 1), STONE);
    deepWindow(side, side.width / 2, 2.7, 0.95, 3.7, BRICK, { orders: 1, lights: 2 });
    side.trim(0, side.width, profile(CORNICE, 0.28, 7.1, 7.6), LIGHT_BRICK);
  });
  const brim: Point[] = [[end, -4.1], [17.45, -2.1], [17.45, 1.9], [end, 3.9]];
  for (let i = 0; i < 3; i++) m.triangle([...brim[i]!, 7.6], [...brim[i + 1]!, 7.6], [end, -0.1, 12], METAL, { roof: true });
}

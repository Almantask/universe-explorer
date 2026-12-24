import { facing, type Landmark } from './landmark';
import { arc, circle, rectangle, skin, type Face, type Model, type Point, type Point3, type Skin } from './model';
import { BRONZE, block, bust, DARK, DARK_GRANITE, floor, GOLD, GRANITE, GRASS, legs, lines, METAL, mound, PAVING, robed, steeple, steppedGable } from './parts';

const WHITE = skin(0xe6e2d8);

/** Slopes from an open line of corners up to one point, as over the end of a church. */
function halfCone(m: Model, line: Point[], low: number, tip: Point3, look: Skin): void {
  for (let i = 0; i + 1 < line.length; i++) m.triangle([...line[i]!, low], [...line[i + 1]!, low], tip, look, { roof: true });
}

function tower(m: Model): void {
  const larch = skin(0x9a7a58, 'slats');
  const steel = skin(0x54585a);
  const glass = skin(0xa9bfc4);
  const half = 3.3;
  const sides = m.walls(rectangle(-half, -half, half, half), 0, 45, larch, { cap: skin(0x8a7a66, 'boards') });
  sides.forEach((side, turn) => {
    // Triangular openings, each floor pointing the other way.
    for (let level = 0; level < 13; level++) {
      const z = 3.2 + level * 3.2;
      const right = (level + turn) % 2 === 0;
      const [near, far] = right ? [1.2, 5.6] : [5.4, 1];
      const outline: Point[] = right ? [[near, z], [far, z], [far, z + 2.5]] : [[far, z], [near, z], [far, z + 2.5]];
      side.shape(outline, 0.05, steel);
      const inset = outline.map(([u, w]): Point => [u + ((near + far * 2) / 3 - u) * 0.12, w + (z + 0.85 - w) * 0.12]);
      side.shape(inset, 0.09, DARK);
    }
    if (turn === 1) side.window(half, 0, 1.5, 2.4, { frame: steel });
    side.block(0, 44.7, 2 * half, 45.05, 0.15, steel);
    side.block(0.1, 45.05, 2 * half - 0.1, 46.25, 0.02, glass, -0.03);
  });
  for (const x of [-3.1, 3.1]) for (const y of [-3.1, 3.1]) m.box(x - 0.13, y - 0.13, x + 0.13, y + 0.13, 45, 48.1, steel);
  m.box(-0.9, -0.9, 0.9, 0.9, 45, 47.9, larch);
  const eaves = rectangle(-3.7, -3.7, 3.7, 3.7);
  m.flat(eaves, 47.9, larch);
  m.walls(eaves, 47.9, 48.15, steel, { cap: null, stands: false });
  m.spire(eaves, 48.15, 51, larch);
  m.limb([0, 0, 50.8], [0, 0, 55], 0.07, 0.03, steel);
}

function church(m: Model): void {
  const brick = skin(0x7e4536, 'brick');
  const pale = skin(0xa8654e, 'brick');
  const frame = skin(0xb98a72);
  const [left, right, middle] = [-7.6, 7.5, -0.05];
  const tall = { top: 'pointed', frame, panes: [2, 4] } as const;

  const nave = m.walls(rectangle(-12.1, left, 14.1, right), 0, 8.6, brick, { cap: null });
  m.gable(-12.1, left, 14.1, right, 8.6, 16, METAL, { along: 'x', ends: brick, over: 0.35 });
  for (const side of [nave[0]!, nave[2]!]) {
    side.band(0, 0.9, 0.12, pale).band(8, 8.6, 0.2, pale);
    side.row(6, (u) => side.window(u, 2.3, 1.25, 5.2, tall));
    for (let i = 0; i <= 6; i++) {
      const u = (side.width * i) / 6;
      side.block(u - 0.4, 0, u + 0.4, 4.4, 1.05, brick).block(u - 0.36, 4.4, u + 0.36, 7.3, 0.6, brick).block(u - 0.42, 7.3, u + 0.42, 7.5, 0.7, pale);
    }
  }
  // Stepped gables at both ends, with a small spire on every corner.
  for (const x of [-12.1, 14.1]) {
    m.at(x, middle, 90, () => steppedGable(m, 0, -0.35, 0.35, 15.1, 8.6, 17.4, 7, brick, pale));
    for (const y of [left, right]) {
      const corner = rectangle(x - 0.6, y - 0.6, x + 0.6, y + 0.6);
      m.walls(corner, 0, 11, brick);
      m.spire(corner, 11, 13.6, METAL);
    }
  }
  for (const u of [2.1, 13]) nave[3]!.window(u, 2.6, 1.1, 4.4, tall);

  // The tower, between two low stairways.
  m.walls(rectangle(-16.3, -4.5, -12.1, 3.4), 0, 6.2, brick);
  m.hip(-16.3, -4.5, -12.1, 3.4, 6.2, 8.2, METAL, 0.2);
  const shaft = rectangle(-16.9, -3, -12.1, 1.9);
  const walls = m.walls(shaft, 0, 19, brick, { cap: null });
  walls.forEach((side, i) => {
    side.band(8.8, 9.2, 0.15, pale).band(13.4, 13.8, 0.15, pale).band(18.6, 19, 0.2, pale);
    for (const u of [0.25, side.width - 0.25]) side.block(u - 0.45, 0, u + 0.45, 12.5, 0.45, brick).block(u - 0.4, 12.5, u + 0.4, 17, 0.25, brick);
    for (const u of [1.65, side.width - 1.65]) side.window(u, 14.2, 0.95, 3.7, { top: 'pointed', frame, glass: skin(0x2c2826, 'boards') });
    if (i !== 1) side.window(side.width / 2, 9.7, 1, 3, tall);
    side.shape([[0.2, 19], [side.width - 0.2, 19], [side.width / 2, 22.6]], 0.02, brick).disc(side.width / 2, 20.2, 0.5, 0.06, frame).disc(side.width / 2, 20.2, 0.36, 0.09, DARK);
  });
  const door = walls[3]!;
  door.shape([[0.9, 0], [4, 0], [4, 3.6], [2.45, 6.3], [0.9, 3.6]], 0.3, pale).window(2.45, 0, 1.9, 4.2, { top: 'pointed', frame, glass: skin(0x4b2f22, 'boards') });
  door.window(2.45, 6.6, 1.3, 1.9, { top: 'pointed', frame });
  for (const [x, y] of shaft) m.spire(rectangle(x - 0.45, y - 0.45, x + 0.45, y + 0.45), 19, 21.6, METAL);
  steeple(m, circle(-14.5, -0.55, 2.55, 8, 22.5), 19, 33, METAL, 1.6);
  halfCone(m, [...shaft, shaft[0]!], 19, [-14.5, -0.55, 24], METAL);

  const apse: Point[] = [[14.1, -3.7], [17.1, -1.9], [17.1, 1.7], [14.1, 3.5]];
  m.walls(apse, 0, 7.4, brick, { cap: null }).slice(0, 3).forEach((side) => side.window(side.width / 2, 2.4, 1.05, 4.2, tall).band(7, 7.4, 0.15, pale));
  halfCone(m, apse, 7.4, [14.1, -0.1, 11.8], METAL);
  // A little turret on the ridge.
  m.walls(circle(8, middle, 0.75, 8), 15, 18, WHITE, { stands: false }).forEach((side) => side.window(side.width / 2, 16.2, 0.3, 1.2, { top: 'pointed' }));
  steeple(m, circle(8, middle, 0.95, 8), 18, 21, METAL, 0.8);
}

function kurhaus(m: Model): void {
  const boards = skin(0xaab07a, 'boards');
  const brown = skin(0x5b4031);
  const roof = skin(0x8b979c, 'seams');
  const plinth = skin(0x8d8a82, 'rough');
  const look = { frame: brown, panes: [2, 3] } as const;
  const dress = (side: Face, windows: number, top: number) => {
    side.band(0, 0.6, 0.08, plinth).band(top - 0.35, top, 0.1, brown).band(1.35, 1.47, 0.06, brown);
    if (windows) side.row(windows, (u) => side.window(u, 1.6, Math.min(1.9, (side.width / windows) * 0.72), 2, look));
    for (const u of [0.1, side.width - 0.1]) side.block(u - 0.12, 0, u + 0.12, top, 0.09, brown);
  };
  const wing = m.walls(rectangle(-23.9, -1.9, 4.4, 14.4), 0, 4.4, boards, { cap: null });
  [10, 0, 11, 6].forEach((count, i) => dress(wing[i]!, count, 4.4));
  m.hip(-23.9, -1.9, 4.6, 14.4, 4.4, 8.4, roof, 0.7);
  const back = m.walls(rectangle(1.7, -17.3, 15.5, -1.5), 0, 4.2, boards, { cap: null });
  [5, 5, 0, 5].forEach((count, i) => dress(back[i]!, count, 4.2));
  m.hip(1.7, -17.3, 15.5, 0, 4.2, 7.6, roof, 0.6);

  // The taller pavilion with the entrance.
  const hall = m.walls(rectangle(4.4, -1.8, 18.75, 16.6), 0, 6, boards, { cap: null });
  [0, 5, 0, 0].forEach((count, i) => dress(hall[i]!, count, 6));
  hall[1]!.row(5, (u) => hall[1]!.window(u, 4.1, 1.9, 1, { frame: brown, panes: [3, 1] }));
  for (const u of [1.6, 12.6]) hall[2]!.window(u, 1.6, 1.7, 3.4, { frame: brown, panes: [2, 4] });
  m.hip(4.4, -1.8, 18.75, 16.6, 6, 9.6, roof, 0.8);
  const lantern = m.walls(rectangle(9.3, 5, 13.9, 9.8), 8.4, 10.6, boards, { stands: false });
  lantern.forEach((side) => side.window(side.width / 2, 9.4, side.width - 0.8, 0.9, { frame: brown, panes: [4, 1] }));
  m.hip(9.3, 5, 13.9, 9.8, 10.6, 11.9, roof, 0.5);
  m.limb([11.6, 7.4, 11.8], [11.6, 7.4, 13.4], 0.06, 0.03, brown);

  // The porch: its opening narrows towards the top.
  const porch = m.walls(rectangle(8, 16.6, 15.7, 21), 0, 5.2, boards, { cap: null });
  dress(porch[1]!, 2, 5.2);
  dress(porch[3]!, 2, 5.2);
  const front = porch[2]!;
  front.band(4.85, 5.2, 0.1, brown).shape([[0.7, 0], [7, 0], [6, 4.3], [1.7, 4.3]], 0.05, brown).shape([[0.95, 0], [6.75, 0], [5.85, 4.1], [1.85, 4.1]], 0.08, DARK);
  front.window(3.85, 0.3, 2.2, 3, { frame: brown, panes: [2, 3] });
  m.gable(8, 15.4, 15.7, 21, 5.2, 7.6, roof, { along: 'y', ends: boards, over: 0.6 });
  m.box(8.6, 21, 15.1, 22, 0, 0.18, plinth);
}

function yellowPumpRoom(m: Model): void {
  const orange = skin(0xc98225, 'rough');
  const shingle = skin(0x6b6157, 'slats');
  const brown = skin(0x4a372a);
  const outer = circle(0, 0, 3, 8, 22.5);
  const room = m.walls(circle(0, 0, 2.35, 8, 22.5), 0, 3.2, orange);
  room.forEach((side, i) => side.window(side.width / 2, i % 2 ? 0.7 : 0, 1, i % 2 ? 2 : 2.6, { frame: brown, panes: [2, 4] }));
  for (const [x, y] of outer) block(m, x * 0.94, y * 0.94, 0.38, 0.38, 0, 3.1, orange);
  m.walls(outer, 3, 3.3, orange, { stands: false });
  // Eight slopes that get steeper towards the top.
  const at = ([r, z]: readonly [number, number]) => circle(0, 0, r, 8, 22.5).map((p) => [...p, z] as Point3);
  const profile = [[3.6, 3.15], [2.3, 4], [1.35, 5.1], [0.62, 6.5]] as const;
  for (let k = 0; k + 1 < profile.length; k++) {
    const [low, high] = [at(profile[k]!), at(profile[k + 1]!)];
    low.forEach((a, i) => m.quad(a, low[(i + 1) % 8]!, high[(i + 1) % 8]!, high[i]!, shingle, { roof: true }));
  }
  m.flat(circle(0, 0, 3.6, 8, 22.5), 3.15, brown);
  m.walls(circle(0, 0, 0.5, 8, 22.5), 6.45, 7.4, orange, { stands: false }).forEach((side) => side.window(side.width / 2, 6.7, 0.22, 0.55));
  m.spire(circle(0, 0, 0.75, 8, 22.5), 7.4, 8.2, brown);
  // The gabled entrance.
  const porch = m.walls(rectangle(-0.95, -3.45, 0.95, -2), 0, 3.5, orange, { cap: null });
  porch[0]!.window(0.95, 0, 1.15, 2.6, { frame: brown, panes: [2, 4] }).disc(0.95, 3.75, 0.2, 0.06, WHITE);
  m.gable(-0.95, -3.45, 0.95, -1, 3.5, 4.5, brown, { along: 'y', ends: orange, over: 0.2 });
  // The stone vase in front.
  m.lathe(1.9, -4.6, [[0.3, 0], [0.3, 0.2], [0.14, 0.35], [0.2, 0.55], [0.5, 0.75], [0.56, 1.05], [0.62, 1.1], [0.5, 1.08], [0.05, 0.95]], WHITE);
}

function birutesSpring(m: Model): void {
  const plaster = skin(0xe3e6e2);
  const tin = skin(0x6d8580, 'seams');
  const stone = skin(0xaaa79f, 'brick');
  const front = m.walls(rectangle(-2.2, -0.6, 2.2, 1.6), 0, 2.1, plaster, { cap: null })[0]!;
  m.gable(-2.2, -0.6, 2.2, 1.6, 2.1, 3.7, tin, { along: 'y', ends: plaster, over: 0.25 });
  m.box(-0.75, -0.7, 0.75, 1.6, 3.4, 3.95, plaster);
  front.window(2.2, 0.75, 1.9, 2.05, { top: 'round', frame: skin(0xc9d0cc), panes: [3, 3] });
  for (const u of [0.55, 3.85]) front.window(u, 0.6, 0.35, 0.9, { top: 'pointed', frame: skin(0xc9d0cc) });
  // Water runs from the mouth of a bronze face.
  m.ball(0, -0.68, 0.95, 0.2, 0.12, 0.25, BRONZE);
  m.lathe(0, -1, [[0.42, 0], [0.45, 0.32], [0.36, 0.34], [0.33, 0.2], [0.01, 0.2]], stone);
  // Stairs and walls on both sides, with stacks of stone balls.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) m.box(side * 2.25 + Math.min(0, side * 2.6), 0.1 + i * 0.33, side * 2.25 + Math.max(0, side * 2.6), 0.43 + i * 0.33, -1, 0.17 * (i + 1), stone);
    block(m, side * 5.2, 0.9, 0.7, 3.4, 0, 1.3, stone);
    block(m, side * 5.2, -0.9, 0.95, 0.95, 0, 0.75, WHITE);
    for (const [z, r] of [[1.1, 0.4], [1.68, 0.29], [2.1, 0.2]] as const) m.ball(side * 5.2, -0.9, z, r, r, r, WHITE);
  }
  m.box(-5.5, 2.4, 5.5, 2.75, 0, 1.35, stone);
}

function druskupis(m: Model): void {
  const brush = skin(0x6a5141, 'rough');
  const timber = skin(0xa9713f, 'slats');
  const [outer, inner] = [5.9, 4.9];
  const gap = 11;
  const steps = 56;
  const [from, to] = [gap, 360 - gap];
  m.solid([...arc(0, 0, outer, from, to, 40), ...arc(0, 0, inner, to, from, 40)], 7.4);
  const on = (r: number, degrees: number, z: number): Point3 => [r * Math.cos((degrees * Math.PI) / 180), r * Math.sin((degrees * Math.PI) / 180), z];
  // The rim rises and falls, and is highest over the entrance.
  const rim = (degrees: number) => 6.9 + 1.1 * Math.cos((degrees * Math.PI) / 180) ** 3 + 0.25 * Math.sin((degrees * Math.PI) / 60);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
    m.quad(on(outer, a, -m.depth), on(outer, b, -m.depth), on(outer, b, rim(b)), on(outer, a, rim(a)), brush);
    m.quad(on(inner, b, -m.depth), on(inner, a, -m.depth), on(inner, a, rim(a)), on(inner, b, rim(b)), brush);
    m.quad(on(outer + 0.12, a, rim(a)), on(outer + 0.12, b, rim(b)), on(inner - 0.12, b, rim(b)), on(inner - 0.12, a, rim(a)), timber, { roof: true });
  }
  // Round portholes, seen from both sides.
  for (const degrees of [48, 84, 122, 160, 200, 238, 276, 312]) {
    m.at(0, 0, degrees + 90, () => {
      for (const [radius, turn] of [[outer, 0], [inner, 180]] as const) {
        m.at(0, -radius, turn, () => {
          const [face] = m.faces(rectangle(-1, 0, 1, 1));
          face!.disc(1, 1.8, 0.42, 0.09, timber).disc(1, 1.8, 0.32, 0.13, DARK);
        });
      }
    });
  }
  // The entrance leans outwards.
  for (const side of [-1, 1]) {
    const y = side * 1.02;
    const profile: Point3[] = [[4.6, y, 0], [6.5, y, 0], [7.2, y, 3], [6.7, y, 5.2], [4.6, y, 5.2]];
    m.triangle(profile[0]!, profile[1]!, profile[2]!, timber);
    m.triangle(profile[0]!, profile[2]!, profile[3]!, timber);
    m.triangle(profile[0]!, profile[3]!, profile[4]!, timber);
  }
  m.quad([4.6, -1.1, 3], [7.2, -1.1, 3], [7.2, 1.1, 3], [4.6, 1.1, 3], timber);
  m.quad([7.2, -1.1, 3], [7.2, 1.1, 3], [6.2, 1.1, 8], [6.2, -1.1, 8], timber);
  m.quad([4.8, 1.1, 3], [4.8, -1.1, 3], [4.8, -1.1, 8], [4.8, 1.1, 8], timber);
  m.quad([6.2, -1.1, 8], [6.2, 1.1, 8], [4.8, 1.1, 8], [4.8, -1.1, 8], timber);
  for (const side of [-1, 1]) m.quad([4.8, side * 1.1, 3], [7.2, side * 1.1, 3], [6.2, side * 1.1, 8], [4.8, side * 1.1, 8], timber);
  floor(m, 0, 0, 4.9, 0.12, skin(0x8f8a84));
  m.lathe(0, 0, [[1.2, 0.1], [1.2, 0.45], [0.95, 0.45], [0.2, 0.25]], GRANITE);
}

function versmePavilion(m: Model): void {
  const plaster = skin(0xd8cfb4, 'rough');
  const roof = skin(0x8b8375, 'seams');
  const tile = skin(0x96503f, 'brick');
  const dark = skin(0x4c4a46);
  const curve: Point[] = [[7.9, -2], [7.9, 2.2], [7.2, 4.6], [5.7, 6.7], [3.8, 8.2], [1.4, 9.1], [-1.1, 9.2], [-3.5, 8.5], [-5.6, 7.1], [-7.2, 5.2], [-8.1, 2.9], [-8.1, -2]];
  const walls = m.walls(curve, 0, 4.7, plaster, { cap: roof });
  walls.forEach((side, i) => {
    side.band(4.45, 4.85, 0.15, plaster);
    if (i > 0 && i < 10 && i % 2 === 0) side.window(side.width / 2, 0.8, Math.min(1.5, side.width * 0.6), 2.9, { frame: dark, panes: [1, 3] });
  });
  const back = walls[11]!;
  back.window(3, 0.75, 1.5, 2.5, { frame: dark, panes: [2, 1] }).window(5.3, 0.75, 1.5, 2.5, { frame: dark, panes: [2, 1] });
  // A broad flat porch, open in front, with its sign.
  block(m, -7.7, -3.3, 0.8, 2.6, 0, 4.6, plaster);
  block(m, 1.2, -3.3, 0.8, 2.6, 0, 4.6, plaster);
  m.box(-8.15, -4.65, 1.65, -1.9, 3.5, 5.1, plaster);
  m.faces(rectangle(-8.15, -4.65, 1.65, -1.9))[0]!.block(3.1, 4.05, 3.7, 4.6, 0.06, skin(0x27356b)).block(4, 4.12, 7.2, 4.5, 0.06, skin(0x27356b));
  m.gable(-5, -1.8, 4.6, 6.5, 4.7, 7.4, skin(0x9fb0b5, 'seams'), { along: 'y', ends: plaster, over: 0.4 });
  for (let i = 0; i < 4; i++) m.box(-8.4, -4.7 - (4 - i) * 0.36, 1.9, -1.9, -1, 0.17 * (i + 1), tile);
  // The curved flower bed to the right of the steps.
  for (const [r, z, look] of [[3.4, 0.45, tile], [2.7, 0.8, tile], [2.55, 0.95, GRASS]] as const) m.walls([[2.2, -2.1], ...arc(5, -2.1, r, 200, 340, 12), [7.9, -2.1]], 0, z, look, { stands: false });
}

function birutesVilla(m: Model): void {
  const plaster = skin(0xd9d2c1);
  const pilaster = skin(0xeae5d8);
  const green = skin(0x33463d);
  const slate = skin(0x77726a, 'seams');
  const walls = m.walls(rectangle(-11.9, -7.7, 11.9, 7.7), 0, 4.8, plaster, { cap: slate });
  walls.forEach((side, i) => {
    side.band(0, 0.5, 0.1, skin(0x9a958a)).band(4.1, 4.4, 0.1, pilaster);
    const bays = i % 2 ? 4 : 7;
    side.row(bays, (u) => side.window(u, 0.75, 1.8, 3, { frame: green, panes: [3, 4] }));
    for (let k = 0; k <= bays; k++) {
      const u = Math.min(side.width - 0.3, Math.max(0.3, (side.width * k) / bays));
      side.block(u - 0.3, 0, u + 0.3, 4.4, 0.14, pilaster);
    }
  });
  walls[0]!.window(11.9, 0, 2, 3.4, { frame: green, panes: [2, 3] });
  m.box(-12.7, -8.5, 12.7, 8.5, 4.7, 5, slate);
  m.hip(-12.3, -8.1, 12.3, 8.1, 5, 6.2, slate, 0.3);
  // The curved glass roof over the pool.
  const span = 5;
  const bow = Array.from({ length: 11 }, (_, i): [number, number] => [-span + i, 5.7 + 1.7 * Math.cos(((i - 5) / 5) * (Math.PI / 2)) ** 0.7]);
  const glass = skin(0x9db4bd, 'seams');
  for (let i = 0; i < 10; i++) m.quad([-8, bow[i]![0], bow[i]![1]], [8, bow[i]![0], bow[i]![1]], [8, bow[i + 1]![0], bow[i + 1]![1]], [-8, bow[i + 1]![0], bow[i + 1]![1]], glass, { roof: true });
  for (const x of [-8, 8]) for (let i = 0; i < 10; i++) m.triangle([x, bow[i]![0], bow[i]![1]], [x, bow[i + 1]![0], bow[i + 1]![1]], [x, 0, 5.2], glass);
}

function fountain(m: Model): void {
  const tile = skin(0x8f5a4c, 'cobbles');
  const pool = skin(0x6fb3ad);
  m.walls(circle(0, 0, 7.55, 34), 0, 0.55, tile, { stands: true });
  m.flat(circle(0, 0, 7.05, 34), 0.57, pool);
  m.lathe(0, 0, [[7.05, 0.57], [7.1, 0.75], [7.55, 0.75], [7.55, 0.5]], tile, { sides: 34, smooth: false });
  m.lathe(0, 0, [[1.15, 0.5], [1.15, 1.15], [1, 1.2], [0.01, 1.2]], tile, { sides: 20, smooth: false });
  robed(m, 0, 0, 1.2, 1.9, BRONZE, { arms: 'raised' });
  m.limb([-0.5, 0, 2.2], [0.55, 0.1, 2.9], 0.08, 0.05, BRONZE);
  m.limb([0.45, 0, 1.9], [-0.4, 0.1, 3.4], 0.07, 0.04, BRONZE);
  // Small bronze children play round the edge.
  for (const degrees of [30, 38, 140, 215]) {
    const angle = (degrees * Math.PI) / 180;
    m.at(7.3 * Math.cos(angle), 7.3 * Math.sin(angle), degrees + 90, () => robed(m, 0, 0, 0.75, 0.95, BRONZE, { arms: 'raised' }));
  }
  // Jets of water, thin and pale.
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * 2 * Math.PI;
    const p = (r: number, z: number): Point3 => [r * Math.cos(angle), r * Math.sin(angle), z];
    m.limb(p(5.9, 0.57), p(4.6, 1.7), 0.02, 0.03, WHITE, 4);
    m.limb(p(4.6, 1.7), p(3, 0.6), 0.03, 0.05, WHITE, 4);
  }
}

/** Vytautas the Great on his horse, facing -y. */
function vytautas(m: Model): void {
  const stone = skin(0xb8a48e, 'rough');
  mound(m, 0, 0, 9, 1.7, GRASS);
  m.at(0, 0, -90, () => {
    block(m, 0, 0, 3.3, 1.7, 0, 2.05, stone);
    legs(m, -0.05, 2.05, 1.7, 1.5, 0.2, stone, 0.04);
    m.ball(-0.1, 0, 3.75, 1.35, 0.62, 0.62, stone, { detail: 14 });
    m.ball(0.85, 0, 3.85, 0.6, 0.56, 0.75, stone);
    m.limb([0.95, 0, 4], [1.35, 0, 5.25], 0.48, 0.3, stone, 12);
    m.ball(1.55, 0, 5.2, 0.5, 0.2, 0.24, stone, { lean: -48 });
    for (const y of [-0.13, 0.13]) m.limb([1.3, y, 5.4], [1.27, y, 5.7], 0.07, 0.02, stone);
    m.limb([-1.35, 0, 4], [-1.55, 0, 2.4], 0.2, 0.12, stone);
    // The rider, in a heavy cloak.
    m.lathe(-0.1, 0, [[0.85, 3.7], [0.72, 4.4], [0.55, 5.2], [0.5, 5.7], [0.2, 6]], stone, { sides: 12 });
    m.ball(-0.1, 0, 5.65, 0.36, 0.68, 0.3, stone);
    m.ball(-0.05, 0, 6.3, 0.27, 0.23, 0.32, stone);
    m.lathe(-0.05, 0, [[0.27, 6.4], [0.3, 6.65], [0.2, 6.66]], stone, { sides: 10 });
    for (const y of [-0.62, 0.62]) {
      m.limb([-0.05, y, 5.6], [0.35, y * 1.05, 4.95], 0.18, 0.14, stone);
      m.limb([0.35, y * 1.05, 4.95], [0.75, y * 0.35, 4.85], 0.14, 0.1, stone);
      m.limb([0.05, y * 0.8, 4], [0.35, y * 1.1, 2.9], 0.24, 0.15, stone);
    }
  });
}

function basanavicius(m: Model): void {
  const red = skin(0x7d6a60, 'rough');
  block(m, 0, 0, 5, 5, 0, 0.12, PAVING, false);
  block(m, 0, 0, 3.2, 3.2, 0, 0.35, DARK_GRANITE);
  block(m, 0, 0, 1.25, 1.25, 0, 0.6, red);
  const [front] = m.walls(rectangle(-0.42, -0.42, 0.42, 0.42), 0, 2.7, red);
  lines(front!, 2.1, 3, 0.16, GOLD);
  block(m, 0, 0, 1, 1, 2.7, 2.85, red);
  bust(m, 0, 0, 2.85, 1.05, GRANITE);
}

function partisans(m: Model): void {
  const grey = skin(0xa39d93, 'rough');
  const pale = skin(0xb9b3a8, 'rough');
  const red = skin(0x7b3f38);
  floor(m, 0, -0.8, 4.2, 0.1, PAVING);
  floor(m, 0, -0.8, 2.6, 0.14, skin(0xc9c0b2, 'cobbles'));
  block(m, -0.32, 0, 0.95, 0.5, 0, 4.9, grey);
  const [front] = m.walls(rectangle(0.16, -0.12, 0.98, 0.38), 0, 4.2, pale);
  front!.block(0.37, 2.5, 0.45, 3.9, 0.07, DARK_GRANITE).block(0.12, 3.3, 0.7, 3.38, 0.07, DARK_GRANITE);
  for (const [x0, x1] of [[-4.1, -0.9], [1.1, 4.3]] as const) {
    const [wall] = m.walls(rectangle(x0, 0, x1, 0.45), 0, 1.3, grey);
    wall!.block(0.25, 0.25, 2.95, 1.1, 0.05, DARK_GRANITE);
    lines(wall!, 0.95, 4, 0.17, skin(0xb8b8b4));
  }
  block(m, 0.2, -0.85, 1.4, 0.8, 0, 0.3, red);
  block(m, 0.2, -0.75, 1, 0.5, 0, 0.6, red);
}

function sruoga(m: Model): void {
  floor(m, 0, 0, 2, 0.08, PAVING);
  const [front] = m.walls(rectangle(-0.3, -0.27, 0.3, 0.27), 0, 1.95, GRANITE);
  lines(front!, 1.4, 2, 0.14, DARK_GRANITE);
  bust(m, 0, 0, 1.95, 0.8, BRONZE);
}

function mazvydas(m: Model): void {
  const dark = skin(0x35363a, 'rough');
  block(m, 0, 0, 1, 0.95, 0, 0.75, DARK_GRANITE);
  block(m, 0, 0, 0.8, 0.75, 0, 0.9, dark);
  robed(m, 0, 0, 0.9, 2.15, dark, { arms: 'folded' });
  m.lathe(0, 0, [[0.2, 3.02], [0.22, 3.09], [0.12, 3.13], [0.01, 3.13]], dark, { sides: 12 });
  m.box(-0.18, -0.46, 0.2, -0.3, 2.05, 2.5, dark);
}

function whale(m: Model): void {
  const black = skin(0x15171d);
  const belly = skin(0x85898c, 'rough');
  m.solid(circle(0.1, 0, 1.35, 14), 1.6);
  m.ball(0.35, 0, 0.78, 1.55, 0.92, 0.85, black, { detail: 18, lean: 4 });
  m.ball(0.45, 0, 0.55, 1.42, 0.95, 0.62, belly, { detail: 18 });
  m.limb([-0.8, 0, 0.75], [-1.75, 0, 0.7], 0.62, 0.3, black, 14);
  m.limb([-1.7, 0, 0.68], [-2.45, 0, 1.15], 0.31, 0.12, black, 12);
  for (const y of [-1, 1]) {
    m.ball(-2.65, y * 0.35, 1.28, 0.24, 0.48, 0.07, black, { turn: y * 28 });
    m.ball(0.5, y * 0.98, 0.35, 0.6, 0.09, 0.3, belly, { lean: -28 });
    m.ball(1.35, y * 0.66, 0.85, 0.07, 0.04, 0.07, WHITE, { detail: 6 });
  }
  m.lathe(0.5, 0, [[0.12, 1.6], [0.14, 1.76], [0.05, 1.77]], GOLD, { sides: 8 });
}

function bison(m: Model): void {
  const stone = skin(0x4a5159, 'rough');
  block(m, 0, 0, 1.15, 0.7, 0, 0.42, skin(0x57504a, 'rough'));
  block(m, 0, 0, 1.5, 0.85, 0.42, 0.85, GRANITE);
  block(m, 0, 0, 1.4, 0.62, 0.85, 1.22, DARK_GRANITE);
  m.solid(rectangle(-0.75, -0.42, 0.75, 0.42), 1.22);
  legs(m, -0.02, 1.22, 0.78, 0.46, 0.075, stone);
  m.ball(-0.12, 0, 1.86, 0.55, 0.19, 0.22, stone, { lean: 6 });
  m.ball(0.24, 0, 1.96, 0.34, 0.22, 0.32, stone);
  m.ball(0.6, 0, 1.76, 0.2, 0.13, 0.19, stone, { lean: -35 });
  m.ball(0.55, 0, 1.55, 0.09, 0.08, 0.13, stone);
  for (const y of [-1, 1]) m.limb([0.58, y * 0.1, 1.88], [0.66, y * 0.2, 2.04], 0.035, 0.012, stone);
  m.limb([-0.62, 0, 1.9], [-0.74, 0, 1.55], 0.03, 0.03, stone);
}

function girlWithFifes(m: Model): void {
  const line: Point3[] = [[1, 0, 2.6], [0.45, 0, 2.32], [-0.15, 0, 2.5], [-0.42, 0, 3], [-0.42, 0, 3.6], [-0.15, 0, 4.1]];
  const width = [0.3, 0.33, 0.26, 0.2, 0.18, 0.13];
  block(m, 0, 0, 0.55, 0.55, 0, 2.2, DARK_GRANITE);
  for (let i = 0; i + 1 < line.length; i++) {
    m.limb(line[i]!, line[i + 1]!, width[i]!, width[i + 1]!, BRONZE, 10);
    m.ball(...line[i + 1]!, width[i + 1]!, width[i + 1]!, width[i + 1]!, BRONZE);
  }
  m.ball(0.02, 0, 4.38, 0.15, 0.13, 0.18, BRONZE);
  m.limb([-0.12, -0.12, 4.02], [0.42, -0.14, 4.1], 0.07, 0.05, BRONZE);
  m.limb([0.42, -0.14, 4.1], [0.3, -0.05, 4.5], 0.05, 0.04, BRONZE);
  m.limb([-0.12, 0.12, 4.02], [0.1, 0.16, 4.7], 0.06, 0.04, BRONZE);
  for (const y of [-0.05, 0.04]) m.limb([0.14, y, 4.4], [0.62, y * 3, 4.62], 0.025, 0.025, BRONZE, 6);
}

function threeWomen(m: Model): void {
  const stone = skin(0xd3c8a2, 'rough');
  m.solid(circle(-2.8, 0, 0.55, 10), 2.9);
  m.box(-3.4, -0.45, -2.25, 0.45, 0, 0.25, GRANITE);
  m.lathe(-2.8, 0, [[0.42, 0.2], [0.46, 0.7], [0.36, 1.2], [0.47, 1.7], [0.4, 2.15], [0.2, 2.4]], stone, { sides: 12 });
  m.ball(-2.8, -0.02, 2.62, 0.25, 0.25, 0.32, stone);
  m.limb([-3.15, -0.15, 2.1], [-2.7, -0.4, 1.6], 0.14, 0.12, stone);
  // The one lying down.
  m.solid(rectangle(-1.6, -0.55, 1, 0.55), 1);
  for (const [x, z, r] of [[-1.05, 0.48, 0.55], [-0.35, 0.45, 0.45], [0.2, 0.42, 0.42], [0.55, 0.62, 0.38]] as const) m.ball(x, 0, z, r * 0.85, r * 0.85, r, stone, { lean: 12 });
  // The one sitting.
  m.solid(circle(2.9, 0.1, 0.62, 10), 1.6);
  m.ball(2.9, 0.1, 0.42, 0.7, 0.62, 0.48, stone);
  m.ball(2.9, 0.15, 1, 0.42, 0.36, 0.45, stone);
  m.ball(2.85, 0.1, 1.55, 0.24, 0.24, 0.26, stone);
  m.limb([3.25, -0.05, 1.15], [2.8, -0.4, 0.95], 0.14, 0.12, stone);
}

function stoneWithDates(m: Model): void {
  const red = skin(0x9b6a5c, 'rough');
  const shape: Point[] = [[-1.35, 0], [1.2, 0], [1.4, 0.9], [1.15, 1.7], [1.05, 2.45], [0.7, 2.62], [0, 2.4], [-0.7, 1.95], [-1.15, 1.1]];
  m.solid(rectangle(-1.3, -0.45, 1.3, 0.45), 2.3);
  const centre: Point = [0, 1.2];
  // Smaller at the front and back than in the middle, so the edges look worn.
  const layer = (y: number, scale: number) => shape.map(([x, z]): Point3 => [centre[0] + (x - centre[0]) * scale, y, z === 0 ? -m.depth : centre[1] + (z - centre[1]) * scale]);
  const layers = [layer(-0.5, 0.86), layer(-0.25, 1), layer(0.3, 1), layer(0.55, 0.8)];
  for (let k = 0; k + 1 < layers.length; k++) {
    const [front, back] = [layers[k]!, layers[k + 1]!];
    front.forEach((a, i) => m.quad(front[(i + 1) % front.length]!, a, back[i]!, back[(i + 1) % back.length]!, red));
  }
  for (const [side, y] of [[layers[0]!, 1], [layers[3]!, -1]] as const) {
    for (let i = 1; i + 1 < side.length; i++) m.triangle(side[0]!, side[y > 0 ? i : i + 1]!, side[y > 0 ? i + 1 : i]!, red);
  }
  const letters = skin(0xb59a5e);
  for (const [x0, x1, z] of [[-0.95, -0.3, 1.52], [-0.95, 0.65, 1.2], [-0.05, 0.6, 0.84], [-0.05, 0.6, 0.55]] as const) {
    const count = Math.round((x1 - x0) / 0.19);
    for (let i = 0; i < count; i++) m.box(x0 + i * 0.19, -0.56, x0 + i * 0.19 + 0.13, -0.49, z, z + 0.24, letters);
  }
}

function chapelColumn(m: Model): void {
  const wood = skin(0x7d6b56, 'slats');
  const dark = skin(0x4f4337, 'boards');
  block(m, 0, 0, 0.7, 0.7, 0, 0.12, GRANITE, false);
  m.walls(circle(0, 0, 0.3, 8, 22.5), 0, 2.5, wood);
  m.lathe(0, 0, [[0.3, 2.5], [0.42, 2.62], [0.42, 2.72], [0.22, 2.8]], wood, { sides: 8, smooth: false });
  robed(m, 0, -0.08, 2.72, 0.8, wood, { arms: 'folded' });
  for (const [x, y] of [[-0.28, -0.24], [0.28, -0.24], [-0.28, 0.24], [0.28, 0.24]] as const) m.limb([x, y, 2.7], [x, y, 3.62], 0.045, 0.045, wood);
  m.box(-0.3, 0.12, 0.3, 0.26, 2.7, 3.62, wood);
  m.gable(-0.42, -0.42, 0.42, 0.42, 3.6, 4, dark, { along: 'y', ends: wood, over: 0.18 });
  m.cross(0, 0, 3.98, 0.55, skin(0x3a3a3a), 0.02);
}

const town = 'Birštonas' as const;

export const BIRSTONAS: Landmark[] = [
  {
    id: 'birstonas-tower',
    name: 'Birštonas Observation Tower',
    localName: 'Birštono apžvalgos bokštas',
    also: ['lookout tower', 'viewing tower'],
    town,
    site: { latitude: 54.603718, longitude: 24.012838 },
    placedBy: 'overture',
    axis: 175.1,
    front: 180,
    distance: 115,
    made: '2019',
    maker: 'Donatas Malinauskas',
    about: 'The tallest observation tower in Lithuania: a steel frame clad in larch, with 300 steps up to a platform 45 m above the ground.',
    height: { metres: 51, source: 'vle', mast: 4 },
    replaces: [{ latitude: 54.603718, longitude: 24.012838 }],
    build: tower,
  },
  {
    id: 'birstonas-church',
    name: "St Anthony's Church",
    localName: 'Birštono Šv. Antano Paduviečio bažnyčia',
    also: ['Church of St Anthony of Padua'],
    town,
    site: { latitude: 54.601551, longitude: 24.033939 },
    placedBy: 'overture',
    axis: -173.3,
    front: 180,
    distance: 75,
    made: '1909',
    about: 'A neo-Gothic church of dark red brick, with stepped gables and a tall metal spire.',
    replaces: [{ latitude: 54.601551, longitude: 24.033939 }],
    build: church,
  },
  {
    id: 'birstonas-kurhaus',
    name: 'Kurhaus',
    localName: 'Birštono kurhauzas',
    town,
    site: { latitude: 54.600398, longitude: 24.033358 },
    placedBy: 'overture',
    axis: -109.4,
    front: 78,
    distance: 55,
    made: '1855, rebuilt in 1923',
    about: 'The wooden hall of the spa, where its guests met.',
    replaces: [{ latitude: 54.600398, longitude: 24.033358 }],
    build: kurhaus,
  },
  {
    id: 'birstonas-versme-pavilion',
    name: 'Mineral Water Pavilion',
    localName: 'Biuvetė „Versmė“',
    also: ['Biuvetė', 'Versmė', 'pump room'],
    town,
    site: { latitude: 54.601663, longitude: 24.029422 },
    placedBy: 'overture',
    axis: 41.4,
    front: -110,
    distance: 38,
    about: 'The pump room of the Versmė sanatorium, where visitors drink the mineral water the town is known for.',
    replaces: [{ latitude: 54.601663, longitude: 24.029422 }],
    build: versmePavilion,
  },
  {
    id: 'birstonas-yellow-pump-room',
    name: 'Yellow Pump Room',
    localName: 'Geltonoji biuvetė',
    town,
    site: { latitude: 54.59968, longitude: 24.03366 },
    placedBy: 'openStreetMap',
    axis: facing(200),
    front: -70,
    distance: 20,
    about: 'A small eight-sided pavilion in the park, for drinking mineral water.',
    build: yellowPumpRoom,
  },
  {
    id: 'birstonas-birute-spring',
    name: "Birutė's Spring",
    localName: 'Birutės šaltinis',
    also: ['Birutė source', 'Birutės versmė'],
    town,
    site: { latitude: 54.600394, longitude: 24.033972 },
    placedBy: 'visitTowns',
    axis: facing(90),
    front: -90,
    distance: 16,
    about: 'A mineral spring in a white front, where the water runs from the mouth of a bronze face.',
    build: birutesSpring,
  },
  {
    id: 'birstonas-birute-villa',
    name: "Birutė's Villa",
    localName: 'Birutės vila',
    town,
    site: { latitude: 54.599616, longitude: 24.034863 },
    placedBy: 'overture',
    axis: 161.4,
    front: -90,
    distance: 40,
    about: 'A pavilion with a warm mineral water pool under a curved glass roof, where people come to breathe the salty air.',
    replaces: [{ latitude: 54.599616, longitude: 24.034863 }],
    build: birutesVilla,
  },
  {
    id: 'birstonas-druskupis',
    name: 'Druskupis Evaporation Tower',
    localName: 'Mineralinio vandens garinimo bokštas „Druskupis“',
    also: ['Druskupis', 'graduation tower'],
    town,
    site: { latitude: 54.608672, longitude: 24.032871 },
    placedBy: 'overture',
    axis: -80.9,
    front: 25,
    distance: 28,
    made: '2015',
    about: 'Mineral water trickles down its walls of brushwood and fills the air with salt. It is open to the sky, and you can go in.',
    height: { metres: 8, source: 'openStreetMap' },
    replaces: [{ latitude: 54.608672, longitude: 24.032871 }],
    build: druskupis,
  },
  {
    id: 'birstonas-versme-fountain',
    name: 'Versmė Fountain',
    localName: 'Fontanas „Versmė“',
    town,
    site: { latitude: 54.60146, longitude: 24.029726 },
    placedBy: 'openStreetMap',
    axis: 0,
    front: -90,
    distance: 24,
    maker: 'Juozas Ruzgas',
    about: 'A round pool with a bronze group in the middle and small bronze figures on its edge.',
    build: fountain,
  },
  {
    id: 'birstonas-vytautas',
    name: 'Vytautas the Great Monument',
    localName: 'Vytauto Didžiojo paminklas',
    also: ['Vytautas statue'],
    town,
    site: { latitude: 54.5982611, longitude: 24.0350769 },
    placedBy: 'openStreetMap',
    axis: facing(330),
    front: -60,
    distance: 22,
    made: '1998',
    maker: 'Gediminas Jokūbonis',
    about: 'The Grand Duke of Lithuania on horseback, in granite, on a grassy mound. He had a hunting castle on the hill nearby.',
    build: vytautas,
  },
  {
    id: 'birstonas-chapel-column',
    name: 'Chapel Column to Vytautas',
    localName: 'Koplytstulpis Vytautui Didžiajam',
    town,
    site: { latitude: 54.598231, longitude: 24.033043 },
    placedBy: 'visitTowns',
    axis: facing(0),
    front: -90,
    distance: 10,
    about: 'A carved wooden column at the foot of the stairs up Vytautas Hill.',
    build: chapelColumn,
  },
  {
    id: 'birstonas-basanavicius',
    name: 'Jonas Basanavičius Monument',
    localName: 'Paminklas Jonui Basanavičiui',
    town,
    site: { latitude: 54.6031846, longitude: 24.0335324 },
    placedBy: 'openStreetMap',
    axis: facing(200),
    front: -90,
    distance: 11,
    made: '1939',
    maker: 'A. Aleksandravičius',
    about: 'A bust of the doctor and editor who signed the Act of Independence in 1918.',
    build: basanavicius,
  },
  {
    id: 'birstonas-partisans',
    name: "Partisans' Monument",
    localName: 'Paminklas Lietuvos partizanams',
    also: ['guerrilla warriors'],
    town,
    site: { latitude: 54.603224, longitude: 24.032488 },
    placedBy: 'visitTowns',
    axis: facing(180),
    front: -90,
    distance: 15,
    maker: 'A. Dulksnys',
    about: 'It remembers the partisans who fought the Soviet occupation after the Second World War.',
    build: partisans,
  },
  {
    id: 'birstonas-dates',
    name: 'Stone with Historical Dates',
    localName: 'Akmuo su istorinėmis datomis',
    town,
    site: { latitude: 54.603163, longitude: 24.032163 },
    placedBy: 'visitTowns',
    axis: facing(200),
    front: -90,
    distance: 8,
    about: 'A red boulder with three years on it: 1382, when the town was first written about, 1846, when it became a resort, and 1966, when it became a town.',
    build: stoneWithDates,
  },
  {
    id: 'birstonas-mazvydas',
    name: 'Martynas Mažvydas Statue',
    localName: 'Paminklas Martynui Mažvydui',
    town,
    site: { latitude: 54.602858, longitude: 24.033939 },
    placedBy: 'visitTowns',
    axis: facing(75),
    front: -90,
    distance: 8,
    maker: 'V. Žuklys',
    about: 'The author of the first printed book in Lithuanian, from 1547, with a book in his arm.',
    build: mazvydas,
  },
  {
    id: 'birstonas-sruoga',
    name: 'Balys Sruoga Monument',
    localName: 'Paminklas Baliui Sruogai',
    town,
    site: { latitude: 54.599881, longitude: 24.034504 },
    placedBy: 'visitTowns',
    axis: facing(250),
    front: -90,
    distance: 8,
    about: 'A bust of the writer Balys Sruoga, among the trees of the park.',
    build: sruoga,
  },
  {
    id: 'birstonas-whale',
    name: 'Birštonė the Whale',
    localName: 'Skulptūra „Birštonė“',
    also: ['Banginis'],
    town,
    site: { latitude: 54.600259, longitude: 24.035208 },
    placedBy: 'visitTowns',
    axis: 20,
    front: -60,
    distance: 9,
    about: 'A black stone whale on the lawn by the river.',
    build: whale,
  },
  {
    id: 'birstonas-bison',
    name: 'Little Bison',
    localName: 'Stumbras',
    also: ['Little aurochs', 'Stumbriukas'],
    town,
    site: { latitude: 54.605877, longitude: 24.029899 },
    placedBy: 'visitTowns',
    axis: 160,
    front: 70,
    distance: 6,
    maker: 'Dalia Matulaitė',
    about: 'A small bison with a heavy head, on a stone block between the trees.',
    build: bison,
  },
  {
    id: 'birstonas-fifes',
    name: 'Girl with Fifes',
    localName: 'Mergaitė su dūdelėmis',
    town,
    site: { latitude: 54.606282, longitude: 24.027541 },
    placedBy: 'visitTowns',
    axis: facing(200),
    front: -90,
    distance: 11,
    maker: 'R. Antinis Jr.',
    about: 'A curved bronze figure playing two pipes, on a tall black block.',
    build: girlWithFifes,
  },
  {
    id: 'birstonas-three-women',
    name: 'Three Women',
    localName: 'Trys moterys',
    town,
    site: { latitude: 54.607576, longitude: 24.032753 },
    placedBy: 'visitTowns',
    axis: facing(200),
    front: -90,
    distance: 12,
    about: 'Three rounded figures in pale stone on the grass: one stands, one lies down and one sits.',
    build: threeWomen,
  },
];

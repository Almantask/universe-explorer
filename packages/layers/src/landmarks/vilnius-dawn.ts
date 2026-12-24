import { cornice, dentils, passage, pediment, rays, topCross, words } from './classic';
import type { Landmark } from './landmark';
import { CORNICE, opening, profile, rectangle, shaded, skin, type Face, type Model, type Point } from './model';
import { DARK, GOLD } from './parts';

const CREAM = skin(0xe4dccb, 'plaster');
const FOOT = skin(0xd8c6b2, 'plaster');
const STONE = skin(0x8b8385);
const PALE = skin(0xccd3dc, 'plaster');
const TRIM = skin(0xeceae4);
const RED_ROOF = skin(0x6d3a36, 'seams');
const IRON = skin(0x25262a);
const YELLOW = skin(0xd9b770, 'plaster');

/** Half a griffin's worth of clay: a lion with wings and an eagle's head, that looks towards +u. */
function griffin(m: Model, face: Face, u: number, z: number, way: number): void {
  const p = (du: number, up: number, out = 0.1) => face.point(u + du * way, z + up, out);
  m.fine(() => m.sculpt(0.05, 0.05, () => {
    m.limb(p(-0.55, 0.62), p(0.3, 0.95), 0.2, 0.22, STONE);
    m.limb(p(0.3, 0.95), p(0.55, 1.4), 0.17, 0.12, STONE);
    m.ball(...p(0.62, 1.5), 0.15, 0.12, 0.14, STONE);
    m.limb(p(0.68, 1.5), p(0.85, 1.4), 0.06, 0.03, STONE);
    m.limb(p(0.35, 0.8), p(0.75, 1), 0.08, 0.06, STONE);
    m.limb(p(0.3, 0.8), p(0.55, 0.35), 0.08, 0.06, STONE);
    m.limb(p(-0.5, 0.6), p(-0.3, 0.3), 0.12, 0.08, STONE);
    m.limb(p(-0.3, 0.3), p(-0.5, 0.05), 0.07, 0.06, STONE);
    m.limb(p(-0.6, 0.55), p(-0.85, 0.05), 0.1, 0.06, STONE);
    m.limb(p(-0.7, 0.7), p(-1.05, 1), 0.05, 0.04, STONE);
    m.limb(p(-1.05, 1), p(-0.95, 1.35), 0.04, 0.05, STONE);
    // The wing, in feathers.
    for (let i = 0; i < 5; i++) m.limb(p(0.1 - i * 0.06, 1), p(-0.15 - i * 0.22, 1.95 - i * 0.17), 0.09, 0.05, STONE);
  }));
}

/** The gate in the city wall, whose outer side looks south, and the chapel on its inner side. */
function gateOfDawn(m: Model): void {
  m.glow = 0.6;
  const middle = -2.85;
  const [x0, x1, y0, y1] = [-7.9, 2.6, -10.2, 1.8];
  const top = 13.2;
  m.solid(rectangle(x0, y0, middle - 1.45, y1), 17);
  m.solid(rectangle(middle + 1.45, y0, x1, y1), 17);
  const gate = m.walls(rectangle(x0, y0, x1, y1), 0, 14, CREAM, { cap: RED_ROOF, stands: false });
  const south = gate[0]!;
  const u = middle - x0;

  // The way through, in three parts.
  const inner = (at: number) => opening(at, 0, 2.9, 4.45, 'round');
  const outer = south.recess(opening(u, 0, 3.6, 5.6, 'round'), 0.5, CREAM);
  m.cut(outer, inner(u));
  m.cut(gate[2]!, inner(x1 - middle));
  passage(m, inner(middle), y0 + 0.5, 3, shaded(CREAM, 0.92));

  // The outer side: round gun holes, a painting of Christ, old plates of stone, and a strip of another colour below.
  south.slab([[0, 0], [u - 1.8, 0], [u - 1.8, 4.3], [0, 4.3]], 0.04, FOOT, 0).slab([[u + 1.8, 0], [south.width, 0], [south.width, 4.3], [u + 1.8, 4.3]], 0.04, FOOT, 0);
  for (const [v, z] of [[2.5, 11.4], [5.1, 11.4], [8.1, 11.4], [2.6, 8.5], [7.8, 8.5]] as const) {
    const ring = (r: number) => Array.from({ length: 20 }, (_, i) => [v + r * Math.cos((i / 20) * 2 * Math.PI), z + r * Math.sin((i / 20) * 2 * Math.PI)] as const);
    south.slab(ring(0.38), 0.06, STONE, 0, [ring(0.22)]).recess(ring(0.21), 0.5, DARK);
  }
  for (const v of [2, 8]) south.recess(opening(v, 5.6, 0.5, 0.5, 'round'), 0.25, STONE);
  const picture = opening(u, 6.7, 2.05, 2.5, 'round');
  const wall = south.recess(picture, 0.12, skin(0xb98a63, 'plaster'));
  m.fine(() => {
    // The painting: Christ in red in a cloud of light.
    const paint = (outline: Point[], out: number, colour: number) => wall.shape(outline, out, skin(colour, 'plaster'));
    const oval = (v: number, z: number, a: number, b: number) => Array.from({ length: 18 }, (_, i) => [u + v + a * Math.cos((i / 18) * 2 * Math.PI), z + b * Math.sin((i / 18) * 2 * Math.PI)] as const);
    paint(oval(0, 7.95, 0.72, 0.95), 0.01, 0xd2ab78);
    paint(oval(0, 7.5, 0.55, 0.62), 0.02, 0xa3584a);
    paint(oval(0.28, 7.45, 0.26, 0.5), 0.03, 0x7f7b86);
    paint(oval(0, 8.15, 0.28, 0.42), 0.035, 0xa3584a);
    paint(oval(0, 8.62, 0.3, 0.3), 0.04, 0xe0bd77);
    paint(oval(0, 8.58, 0.14, 0.19), 0.05, 0xc99a78);
    paint(oval(0.5, 8.15, 0.1, 0.1), 0.05, 0xc99a78);
    paint(oval(0, 6.98, 0.85, 0.2), 0.03, 0xc4a98a);
  });
  south.trim(u - 1.2, u + 1.2, [[0, 6.45], [0.12, 6.5], [0.12, 6.62], [0, 6.66]], TRIM).trim(u - 0.3, u + 0.3, [[0, 9.45], [0.16, 9.5], [0.16, 9.66], [0, 9.72]], TRIM);
  for (const s of [-1, 1]) south.recess(opening(u + s * 1.62, 6.7, 0.62, 1.4, 'pointed'), 0.2, shaded(CREAM, 0.95));
  const old = skin(0xc7a993, 'rough');
  south.slab(rectangle(0.55, 6.2, 2.45, 7.5), 0.03, old, 0).slab(rectangle(0.1, 3.9, 1.15, 4.95), 0.05, old, 0).slab(rectangle(9.3, 8.8, 10.2, 9.95), 0.03, old, 0);

  // The dark cornice and the high wall over it, with griffins that hold the shield with the knight.
  const plan = rectangle(x0, y0, x1, y1);
  m.moulding(plan, [[0, top - 0.5], [0.1, top - 0.45], [0.1, top - 0.3], [0, top - 0.25]], STONE);
  cornice(m, plan, top, 14, 0.42, STONE, IRON);
  const attic = m.walls(rectangle(x0 + 0.35, y0 + 0.1, x1 - 0.35, y1 - 1.2), 14, 16.7, CREAM, { cap: RED_ROOF, stands: false });
  cornice(m, rectangle(x0 + 0.35, y0 + 0.1, x1 - 0.35, y1 - 1.2), 16.55, 17.05, 0.3, STONE, IRON);
  for (const [i, side] of attic.entries()) {
    if (i % 2) continue;
    const c = side.width / 2;
    for (const s of [-1, 1]) {
      const v = c + s * 3.15;
      side.recess(opening(v, 14.3, 0.95, 1.45, 'round'), 0.12, shaded(CREAM, 0.96));
      for (const e of [-1, 1]) side.pilaster(v + e * 0.72, 14.2, 15.95, 0.26, 0.16, STONE);
      side.slab(opening(v, 14.25, 1.15, 1.6, 'round'), 0.07, STONE, 0, [opening(v, 14.25, 0.93, 1.48, 'round')]);
      side.trim(v - 0.95, v + 0.95, profile(CORNICE, 0.24, 15.92, 16.14), STONE);
      pediment(side, v - 0.9, v + 0.9, 16.16, 16.5, 0.2, 0.1, STONE, CREAM);
      m.fine(() => {
        for (let k = 0; k < 3; k++) side.disc(v + s * 1.25, 14.4 + k * 0.38, 0.24 - k * 0.05, 0.12, STONE, 14);
      });
    }
    if (i) continue;
    const z = 14.35;
    const oval = (a: number, b: number) => Array.from({ length: 26 }, (_, k) => [c + a * Math.cos((k / 26) * 2 * Math.PI), z + 0.92 + b * Math.sin((k / 26) * 2 * Math.PI)] as const);
    side.slab(oval(0.72, 0.95), 0.18, STONE, 0).slab(oval(0.56, 0.78), 0.2, skin(0x7d2230, 'plaster'), 0.18);
    m.fine(() => {
      side.disc(c, z + 1.98, 0.16, 0.16, STONE, 12);
      for (const d of [-0.2, 0, 0.2]) side.block(c + d - 0.05, z + 1.85, c + d + 0.05, z + 2.25 - Math.abs(d), 0.12, STONE);
      // The Vytis: a white knight on a horse.
      const p = (du: number, up: number, out = 0.22) => side.point(c + du, z + 0.9 + up, out);
      const white = skin(0xeae7e0);
      m.sculpt(0.03, 0.025, () => {
        m.limb(p(-0.2, -0.05), p(0.18, 0), 0.1, 0.11, white);
        m.limb(p(-0.24, 0.02), p(-0.36, 0.28), 0.07, 0.05, white);
        m.limb(p(-0.36, 0.28), p(-0.46, 0.2), 0.05, 0.03, white);
        m.limb(p(-0.18, -0.08), p(-0.38, -0.2), 0.04, 0.03, white);
        m.limb(p(-0.14, -0.1), p(-0.24, -0.36), 0.04, 0.03, white);
        m.limb(p(0.2, -0.05), p(0.14, -0.4), 0.045, 0.03, white);
        m.limb(p(0.24, -0.02), p(0.34, -0.36), 0.045, 0.03, white);
        m.limb(p(0.26, 0.05), p(0.44, -0.1), 0.03, 0.03, white);
        m.limb(p(0.02, 0.1), p(0, 0.36), 0.08, 0.07, white);
        m.ball(...p(-0.01, 0.48), 0.06, 0.05, 0.07, white);
        m.limb(p(0.02, 0.36), p(0.2, 0.52), 0.035, 0.03, white);
        m.limb(p(0.2, 0.5), p(-0.02, 0.7), 0.02, 0.015, white);
      });
    });
    for (const s of [-1, 1]) griffin(m, side, c + s * 1.5, z - 0.1, -s);
  }

  chapel(m, middle);

  // The lower part to the east, with the stairs up to the chapel: its roof falls away from the gate.
  const white = skin(0xe9e7e1, 'plaster');
  const roof = { roof: true };
  const shed = (ring: readonly [Point, Point, Point, Point], low: number, high: number): Face[] => {
    const [a, b, c, d] = ring;
    m.solid([...ring], low);
    const long = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const faces = [
      m.wall(a, b, [[0, -m.depth], [long(a, b), -m.depth], [long(a, b), low], [0, high]], white),
      m.wall(b, c, [[0, -m.depth], [long(b, c), -m.depth], [long(b, c), low], [0, low]], white),
      m.wall(c, d, [[0, -m.depth], [long(c, d), -m.depth], [long(c, d), high], [0, low]], white),
    ];
    const over = 0.35;
    m.quad([a[0], a[1] - over, high + 0.1], [b[0] + over, b[1] - over, low], [c[0] + over, c[1] + over, low], [d[0], d[1] + over, high + 0.1], RED_ROOF, roof);
    m.quad([b[0] + over, b[1] - over, low - 0.16], [c[0] + over, c[1] + over, low - 0.16], [c[0] + over, c[1] + over, low], [b[0] + over, b[1] - over, low], TRIM);
    m.quad([a[0], a[1] - over, high - 0.08], [b[0] + over, b[1] - over, low - 0.16], [b[0] + over, b[1] - over, low], [a[0], a[1] - over, high + 0.1], TRIM);
    m.moulding([a, b, c, d], profile(CORNICE, 0.25, low - 0.55, low - 0.15), TRIM, { closed: false });
    return faces;
  };
  const tall = shed([[x1, -10.1], [7.9, -11.5], [7.6, 1.8], [x1, 1.8]], 9.9, 13);
  tall[0]!.window(2.2, 10.3, 0.5, 0.95, { top: 'round', depth: 0.2 }).recess(rectangle(1.6, 5.9, 2, 6.3), 0.4, DARK);
  tall[1]!.row(3, (v) => tall[1]!.window(v, 5.6, 1.1, 1.9, { frame: TRIM, panes: [2, 3] }));
  const small = shed([[1.9, 1.8], [7.6, 1.8], [7.3, 10.2], [1.9, 10.3]], 5.4, 7.6);
  small[1]!.row(2, (v) => small[1]!.window(v, 1.8, 1, 1.6, { frame: TRIM, panes: [2, 3] }));
}

/** The chapel over the street, with the painting of the Mother of God behind its middle window. */
function chapel(m: Model, middle: number): void {
  const [x0, x1, y0, y1] = [-8.4, 1.85, 1.8, 6];
  m.solid(rectangle(x0, y0, middle - 2.85, y1), 13);
  m.solid(rectangle(middle + 2.85, y0, x1, y1), 13);
  m.solid(rectangle(middle - 2.85, y0, middle - 1.45, 3), 13);
  m.solid(rectangle(middle + 1.45, y0, middle + 2.85, 3), 13);
  const plan = rectangle(x0, y0, x1, y1);
  const eaves = 11.3;
  const sides = m.walls(plan, 0, eaves, PALE, { cap: null, stands: false });
  const front = sides[2]!;
  const u = x1 - middle;
  const arch = opening(u, 0, 5.7, 4.3, 'round');
  const back = front.recess(arch, 3, YELLOW, shaded(TRIM, 0.96));
  m.cut(back, opening(u, 0, 2.9, 4.45, 'round'));
  m.cut(sides[0]!, opening(middle - x0, 0, 2.9, 4.45, 'round'));
  const wide = Array.from({ length: 25 }, (_, i) => [u + 3.35 * Math.cos((i / 24) * Math.PI), 1.45 + 3.35 * Math.sin((i / 24) * Math.PI)] as const);
  const tight = Array.from({ length: 25 }, (_, i) => [u + 2.87 * Math.cos((i / 24) * Math.PI), 1.45 + 2.87 * Math.sin((i / 24) * Math.PI)] as const);
  for (let i = 0; i < 24; i++) front.slab([tight[i]!, wide[i]!, wide[i + 1]!, tight[i + 1]!], 0.05, i % 2 ? TRIM : shaded(TRIM, 0.96), 0);
  // White corners below and four flat pillars above.
  for (const v of [0.75, front.width - 0.75]) front.block(v - 0.75, 0, v + 0.75, 5, 0.12, TRIM).block(v - 0.8, 0, v + 0.8, 0.7, 0.22, TRIM);
  front.trim(0, front.width, [[0, 4.95], [0.14, 5], [0.16, 5.15], [0.3, 5.22], [0.3, 5.42], [0, 5.5]], TRIM);
  for (const v of [0.55, 2.95, 6.72, 9.68]) front.pilaster(v, 5.45, 10.35, 0.86, 0.18, TRIM);
  // Three windows: behind the middle one hangs the painting, covered in gold and silver.
  for (const v of [1.76, 8.2]) front.window(v, 5.6, 1, 2.6, { top: 'round', frame: null, panes: [3, 5], bars: IRON, depth: 0.25 });
  m.glow = 1;
  const room = front.recess(opening(u, 5.6, 2.5, 4.1, 'round'), 0.9, skin(0x4a2a24), PALE);
  room.slab(opening(u, 5.7, 1.9, 3.5, 'round'), 0.12, skin(0x8f6a3c, 'gold'), 0).slab(opening(u, 6, 1.5, 2.9, 'round'), 0.15, skin(0x5b1f22), 0.12);
  m.fine(() => {
    for (const s of [-1, 1]) room.pilaster(u + s * 0.86, 5.8, 8.6, 0.16, 0.2, GOLD);
    rays(room, u, 7.9, 0.4, 0.72, GOLD, { count: 32, out: 0.2 });
    const p = (du: number, up: number, out = 0.26) => room.point(u + du, up, out);
    const silver = skin(0xcfcac0, 'gold');
    m.sculpt(0.045, 0.04, () => {
      m.limb(p(0, 6.2), p(0, 7.45), 0.5, 0.28, GOLD);
      m.ball(...p(0.03, 7.85), 0.2, 0.12, 0.25, skin(0x8a5f43));
      m.limb(p(-0.34, 7.3), p(0.1, 7.05), 0.09, 0.07, GOLD);
      m.limb(p(0.34, 7.25), p(-0.08, 7.12), 0.09, 0.07, GOLD);
      m.ball(...p(0.03, 8.18), 0.24, 0.1, 0.1, silver);
    });
    // The silver crescent below her.
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.12 + (i / 8) * 0.76);
      room.disc(u + 0.62 * Math.cos(a), 6.85 + 0.55 * Math.sin(a), 0.07, 0.3, silver, 8);
    }
    // Its iron bars above and the railing in front.
    front.at(u, 0, -0.12, () => {
      m.box(-1.25, -0.03, 1.25, 0.03, 8.35, 8.43, IRON);
      for (let i = -2; i <= 2; i++) m.box(i * 0.42 - 0.02, -0.02, i * 0.42 + 0.02, 0.02, 8.4, 9.7 - Math.abs(i) * 0.17, IRON);
    });
  });
  m.glow = 0.6;
  m.fine(() => {
    for (const [v0, v1] of [[1.25, 2.27], [u - 1.25, u + 1.25], [7.7, 8.7]] as const) {
      front.at((v0 + v1) / 2, 0, 0.12, () => {
        const half = (v1 - v0) / 2;
        for (const z of [5.7, 6.45]) m.box(-half, -0.02, half, 0.02, z, z + 0.04, IRON);
        for (let x = -half; x <= half + 0.01; x += 0.12) m.box(x - 0.012, -0.012, x + 0.012, 0.012, 5.6, 6.5, IRON);
      });
      // Boxes of flowers hang below.
      const count = Math.round((v1 - v0) * 26);
      for (let i = 0; i < count; i++) {
        const wild = Math.sin(i * 12.9898) * 43758.5453;
        const t = wild - Math.floor(wild);
        front.at(v0 + ((i + 0.5) / count) * (v1 - v0), 5.42 - t * 0.35, 0.3 + (i % 3) * 0.07, () => m.ball(0, 0, 0, 0.09, 0.08, 0.085, skin([0xb32a26, 0x4d7a33, 0xc94a33, 0x5b8a3c][i % 4]!, 'leaves'), { detail: 6 }));
      }
    }
    for (const v of [2.95, 6.72]) {
      const [x, y] = front.point(v, 0, 0.55);
      m.limb([...front.point(v, 5.7, 0.1)], [x, y, 5.75], 0.03, 0.03, IRON, 5);
      m.limb([x, y, 5.7], [x, y, 6], 0.03, 0.03, IRON, 5);
      m.lathe(x, y, [[0.09, 6], [0.17, 6.35], [0.02, 6.55]], skin(0xe9dcae, 'lamp'), { sides: 6 });
      m.lathe(x, y, [[0.2, 6.35], [0.03, 6.62]], IRON, { sides: 6 });
    }
  });
  words(m, front, 'SUB TUUM', 1.76, 9.75, 0.19, GOLD);
  words(m, front, 'PRAESIDI', 1.76, 9.35, 0.19, GOLD);
  words(m, front, 'UM', 1.76, 8.95, 0.19, GOLD);
  words(m, front, 'CONFU', 8.2, 9.75, 0.19, GOLD);
  words(m, front, 'GI', 8.2, 9.35, 0.19, GOLD);
  words(m, front, 'MUS', 8.2, 8.95, 0.19, GOLD);
  // The beam and the pediment with the rays.
  m.moulding(plan, [[0.06, 10.35], [0.06, 10.6], [0.18, 10.65], [0.18, 10.75], [0.05, 10.8]], TRIM);
  cornice(m, plan, 10.95, eaves, 0.4, TRIM);
  dentils(front, 10.82, 0.13, 0.12, 0.32, TRIM);
  const c = front.width / 2;
  const peak = 15;
  pediment(front, -0.42, front.width + 0.42, eaves, peak, 0.42, 0.42, TRIM, PALE);
  rays(front, c, 12.75, 0.24, 1.35, GOLD, { from: 8, to: 172, count: 22, out: 0.06 });
  front.slab([[c - 0.32, 12.62], [c + 0.32, 12.62], [c, 13.15]], 0.1, GOLD, 0);
  words(m, front, 'MATER MISERICORDIA', c, 11.95, 0.36, GOLD);
  const [e0, e1, mx] = [x0 - 0.5, x1 + 0.5, (x0 + x1) / 2];
  const t = { roof: true };
  m.quad([e1, y0, eaves + 0.05], [e1, y1 + 0.45, eaves + 0.05], [mx, y1 + 0.45, peak + 0.08], [mx, y0, peak + 0.08], RED_ROOF, t);
  m.quad([e0, y1 + 0.45, eaves + 0.05], [e0, y0, eaves + 0.05], [mx, y0, peak + 0.08], [mx, y1 + 0.45, peak + 0.08], RED_ROOF, t);
  // The small turret with its bell.
  const by = y1 - 0.6;
  const bell = rectangle(mx - 0.85, by - 0.55, mx + 0.85, by + 0.55);
  m.box(mx - 0.95, by - 0.65, mx + 0.95, by + 0.65, 14, 14.75, TRIM);
  for (const s of [-1, 1]) m.box(mx + s * 0.62 - 0.23, by - 0.5, mx + s * 0.62 + 0.23, by + 0.5, 14.7, 16.4, TRIM);
  for (const side of [m.faces(bell)[0]!, m.faces(bell)[2]!]) side.slab([[0, 15.7], [0.4, 15.7], ...Array.from({ length: 9 }, (_, i) => [0.85 - 0.45 * Math.cos((i / 8) * Math.PI), 15.7 + 0.45 * Math.sin((i / 8) * Math.PI)] as const), [1.3, 15.7], [1.7, 15.7], [1.7, 16.5], [0, 16.5]], 0, TRIM, -0.3);
  m.lathe(mx, by, [[0.3, 15.02], [0.26, 15.1], [0.2, 15.4], [0.15, 15.55], [0.02, 15.62]], skin(0x3b3428, 'bronze'), { sides: 14 });
  cornice(m, bell, 16.4, 16.75, 0.22, TRIM);
  m.spire(rectangle(mx - 1.05, by - 0.75, mx + 1.05, by + 0.75), 16.75, 17.05, RED_ROOF);
  topCross(m, mx, by, 16.95, 1.1, GOLD, 0);
}

export const VILNIUS_DAWN: readonly Landmark[] = [
  {
    id: 'vilnius-gate-of-dawn',
    name: 'Gate of Dawn',
    localName: 'Aušros Vartai',
    also: ['Aušros Vartų koplyčia', 'Medininkai Gate', 'Medininkų vartai', 'Ostra Brama', 'Sharp Gate'],
    town: 'Vilnius',
    site: { latitude: 54.6743484, longitude: 25.2895545 },
    placedBy: 'overture',
    axis: 6,
    front: 97,
    distance: 26,
    made: '1503 to 1522, the chapel in 1671 and 1829',
    about: 'The last gate left of the city wall. Its chapel holds a painting of the Mother of God that pilgrims come to see from many countries.',
    height: { metres: 17, mast: 1, from: 'photos', range: [15, 19] },
    measured: 'the height of its cornice, 14 m, from OpenStreetMap and photos',
    guessed: 'the side to the east, where the stairs are',
    replaces: [{ latitude: 54.6743079, longitude: 25.2895172 }],
    build: gateOfDawn,
  },
];

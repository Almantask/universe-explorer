import { topCross } from './classic';
import { arcade, corbels, crossGables, rake, rose } from './gothic';
import { arc, CORNICE, circle, opening, PLINTH, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Point3 } from './model';
import { GRANITE } from './parts';

const BRICK = skin(0xa3573d, 'brick');
const LIGHT_BRICK = skin(0xb26549, 'brick');
const DARK_BRICK = skin(0x7b4030, 'brick');
const TIN = skin(0xa9b0b3, 'seams');
const PALE = skin(0xe4e0d6, 'plaster');
const FIELDSTONE = skin(0x8d877e, 'boulders');
const OAK = skin(0x4a3426, 'boards');
const IRON = skin(0x2c2a29);

/** A tall narrow window with a round top, in a double arch of brick. */
function slit(face: Face, u: number, z: number, width: number, height: number): void {
  const on = face.recess(opening(u, z - 0.15, width * 1.5, height + 0.45, 'round'), 0.18, BRICK);
  on.window(u, z, width, height, { top: 'round', panes: [2, 6], bars: skin(0x4b4f52), depth: 0.2 });
}

/** Two arches side by side with a pale column between them. */
function twins(face: Face, u: number, z: number, width: number, height: number, column = PALE, glass = skin(0x1c1a19, 'boards')): void {
  for (const s of [-1, 1]) face.window(u + s * width * 0.62, z, width, height, { top: 'round', glass, panes: [1, 1], depth: 0.45 });
  const [half, head] = [width * 0.1, z + height - width * 0.5];
  face.block(u - half, z, u + half, head, 0.02, column).block(u - half * 2, head - 0.2, u + half * 2, head, 0.08, column);
}

/** One of the two towers, 7 m square, with its middle at a place. */
function churchTower(m: Model, x: number, y: number): void {
  const [h, top] = [3.5, 25];
  const ring = rectangle(x - h, y - h, x + h, y + h);
  m.walls(ring, 0, top, BRICK, { cap: null }).forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.14, -2, 0.9), FIELDSTONE, true);
    for (const u of [0.35, side.width - 0.35]) for (const [low, high] of [[0.9, 8.9], [9.4, 11.8], [12.4, 24]] as const) side.block(u - 0.35, low, u + 0.35, high, 0.12, BRICK);
    side.band(8.9, 9.2, 0.16, LIGHT_BRICK).band(11.8, 12.2, 0.22, LIGHT_BRICK);
    side.trim(0, side.width, [[0.24, 12.2], [0.24, 12.24], [0, 12.42]], TIN, true);
    // The lower storey has a door at the outer side, and twin windows in front.
    if (i === (y > 0 ? 2 : 0)) {
      const arch = side.recess(opening(3.5, 0.6, 3, 5.4, 'round'), 0.35, BRICK);
      const inner = arch.recess(opening(3.5, 0.6, 2.2, 4.9, 'round'), 0.35, LIGHT_BRICK);
      inner.door(3.5, 0.6, 1.5, 3, OAK, { depth: 0.2 });
      for (let k = 0; k < 3; k++) side.at(3.5, 0, 0, () => m.box(-2 - 0.3 * (2 - k), -1.5 + 0.4 * k, 2 + 0.3 * (2 - k), 0, -1, 0.2 * (k + 1), GRANITE));
    } else if (i !== 1) twins(side, 3.5, 3.6, 0.72, 3.1, PALE, skin(0x20262a, 'glass'));
    arcade(side, 2.3, 4.7, 9.55, [11.4, 11.4, 11.4], DARK_BRICK, PALE);
    m.fine(() => side.slab([[1.2, 13], [5.8, 13], [5.8, 15.4], [1.2, 15.4]], 0.02, BRICK));
    side.recess([[1.7, 13.2], [5.3, 13.2], [5.3, 15.2], [1.7, 15.2]], 0.08, BRICK);
    twins(side, 3.5, 16.4, 0.95, 4.9);
    corbels(m, side, 23.2, 24, 0.7, 0.14, BRICK, { from: 0.7, to: 6.3, tall: 0.6 });
    m.fine(() => side.teeth(24.45, 24.7, 0.16, 0.16, 0.2, LIGHT_BRICK));
  });
  m.moulding(ring, profile(CORNICE, 0.45, 24, 25.1), LIGHT_BRICK);
  m.moulding(ring, [[0.47, 25.08], [0.47, 25.13], [-0.35, 25.6]], TIN, { roof: true });
  // The belfry, a little narrower, with a gable on every side.
  const b = 3.2;
  const [foot, eaves, peak] = [25.3, 32.6, 35.7];
  const belfry = rectangle(x - b, y - b, x + b, y + b);
  m.solid(belfry, eaves);
  belfry.forEach((from, i) => {
    const to = belfry[(i + 1) % 4]!;
    const side = m.wall(from, to, [[0, foot], [2 * b, foot], [2 * b, eaves], [b, peak], [0, eaves]], BRICK);
    for (const u of [0.35, 2 * b - 0.35]) side.block(u - 0.35, foot, u + 0.35, 31.4, 0.12, BRICK);
    twins(side, b, 27, 0.95, 4.7);
    side.recess(opening(b, 32.7, 0.42, 1.5, 'round'), 0.2, DARK_BRICK);
    for (const s of [-1, 1]) for (const [d, z] of [[0.75, 33.6], [1.5, 32.85], [2.25, 32.1]] as const) side.recess(opening(b + s * d, z - 0.75, 0.5, 0.8, 'round'), 0.12, DARK_BRICK);
    rake(side, 0, 2 * b, eaves, peak, 0.35, 0.16, LIGHT_BRICK);
    side.at(b, peak, -0.3, () => m.cross(0, 0, 0, 1.5, skin(0x5f5a52), 0.09));
  });
  crossGables(m, x, y, b, eaves, peak, TIN, 0.3);
  // The spire has eight sides, and starts inside the gables.
  m.lathe(x, y, [[2.45, 33.4], [2.2, 35.2], [0.1, 48.4]], TIN, { sides: 8, smooth: false, from: 22.5 });
  m.ball(x, y, 48.75, 0.42, 0.42, 0.42, TIN);
  m.ball(x, y, 49.7, 0.26, 0.26, 0.26, TIN);
  m.limb([x, y, 48.4], [x, y, 54.5], 0.09, 0.05, TIN);
  m.limb([x, y - 1, 53], [x, y + 1, 53], 0.05, 0.05, TIN);
}

/** A half-round end with a roof like a half cone. `turn` is where it points. */
function apse(m: Model, x: number, y: number, radius: number, turn: number, top: number, peak: number, dress: (face: Face, i: number) => void, sides = 12): void {
  m.at(x, y, turn, () => {
    const ring = arc(0, 0, radius, -90, 90, sides);
    const faces = m.walls(ring, 0, top, BRICK, { cap: null }).slice(0, sides);
    faces.forEach((face, i) => {
      face.block(0, -2, face.width, 0.9, 0.14, FIELDSTONE);
      dress(face, i);
    });
    m.moulding(ring, profile(CORNICE, 0.35, top - 0.5, top), LIGHT_BRICK, { closed: false });
    const eaves = arc(0, 0, radius + 0.45, -90, 90, sides);
    for (let i = 0; i < sides; i++) m.triangle([...eaves[i]!, top], [...eaves[i + 1]!, top], [0, 0, peak], TIN, { roof: true });
  });
}

/** St John the Baptist's. Its front looks along -x, and the other side of its axis is the same. */
export function plungeChurch(m: Model): void {
  m.at(0, 2.35, 0, () => {
    // Aisles, with a tall slit between flat piers, and the high nave between them.
    const [low, eaves, ridge] = [11.9, 19, 27.6];
    const aisles = m.walls(rectangle(-26, -13.35, 0, 13.35), 0, low, BRICK, { cap: null });
    const nave = m.walls(rectangle(-31, -7, 28, 7), 0, eaves, BRICK, { cap: null });
    for (const i of [0, 2]) {
      const [aisle, high] = [aisles[i]!, nave[i]!];
      const place = (x: number, wide: number, start: number) => (i ? wide - (x - start) : x - start);
      aisle.trim(0, 26, profile(PLINTH, 0.14, -2, 0.9), FIELDSTONE);
      for (let bay = 0; bay <= 5; bay++) {
        const x = -25.6 + bay * 5.05;
        aisle.block(place(x, 26, -26) - 0.4, 0.9, place(x, 26, -26) + 0.4, 11.2, 0.16, BRICK);
        if (bay === 5) continue;
        const [u, v] = [place(x + 2.52, 26, -26), place(x + 2.52, 59, -31)];
        slit(aisle, u, 3.9, 0.95, 5.8);
        corbels(m, aisle, 10.2, 11.2, 0.62, 0.14, BRICK, { from: u - 2.1, to: u + 2.1, tall: 0.55 });
        slit(high, v, 15.5, 0.8, 2.6);
        high.block(v - 2.85, 14.6, v - 2.2, 18.2, 0.12, BRICK);
      }
      corbels(m, high, 17.5, 18.3, 0.62, 0.14, BRICK, { from: place(i ? 6 : -26, 59, -31), to: place(i ? -26 : 6, 59, -31), tall: 0.5 });
      high.trim(0, 59, profile(CORNICE, 0.35, 18.3, eaves), LIGHT_BRICK);
      aisle.trim(0, 26, profile(CORNICE, 0.35, 11.2, low), LIGHT_BRICK);
      const s = i ? 1 : -1;
      const [a, b, c, d]: [Point3, Point3, Point3, Point3] = [[-26, s * 13.85, low - 0.05], [0, s * 13.85, low - 0.05], [0, s * 7, 14.6], [-26, s * 7, 14.6]];
      if (s < 0) m.quad(a, b, c, d, TIN, { roof: true });
      else m.quad(b, a, d, c, TIN, { roof: true });
    }
    m.gable(-30, -7, 28, 7, eaves, ridge, TIN, { along: 'x', ends: null, over: 0.35 });

    // Between the arms and the aisles stand lower corners, each with a sloping roof.
    const block = m.walls(rectangle(0, -16.85, 26.5, 16.85), 0, low, BRICK, { cap: TIN });
    block.forEach((side, i) => {
      side.trim(0, side.width, profile(PLINTH, 0.14, -2, 0.9), FIELDSTONE, true);
      side.band(8.4, 8.7, 0.14, LIGHT_BRICK).trim(0, side.width, profile(CORNICE, 0.35, 11.2, low), LIGHT_BRICK, true);
      corbels(m, side, 10.2, 11.2, 0.62, 0.14, BRICK, { tall: 0.55 });
      const at = i % 2 ? [2.2, side.width - 2.2] : [3.1, 23.4];
      for (const u of at) {
        slit(side, u, 3.6, 0.9, 4);
        arcade(side, u - 0.75, u + 0.75, 9, [10, 10], DARK_BRICK, null, 0.12);
      }
    });
    for (const [x0, x1] of [[0, 6.3], [19.8, 26.5]] as const) for (const s of [-1, 1]) m.hip(x0, s > 0 ? 7 : -16.85, x1, s > 0 ? 16.85 : -7, low, 13.8, TIN, 0.4);

    // The arms end in gables with a round window, and a low chapel in front.
    const [front, peak] = [20.9, 30];
    const arms = m.walls(rectangle(6.3, -16.85, 19.8, 16.85), 0, front, BRICK, { cap: null });
    m.gable(6.3, -16.5, 19.8, 16.5, front, 28.8, TIN, { along: 'y', ends: null, over: 0 });
    for (const i of [1, 3]) {
      const side = arms[i]!;
      for (const u of [4.9, side.width - 4.9]) slit(side, u, 14.4, 0.95, 3.6);
      for (const [from, to] of [[0, 9.8], [side.width - 9.8, side.width]] as const) corbels(m, side, 19.3, 20.2, 0.62, 0.14, BRICK, { from, to, tall: 0.55 });
      side.trim(0, side.width, profile(CORNICE, 0.35, 20.2, front), LIGHT_BRICK);
    }
    for (const [a, b] of [[[6.3, -16.85], [19.8, -16.85]], [[19.8, 16.85], [6.3, 16.85]]] as [Point, Point][]) {
      const side = m.wall(a, b, [[0, front], [13.5, front], [6.75, peak]], BRICK);
      const below = arms[a[1] < 0 ? 0 : 2]!;
      const hollow = below.recess([[2.6, 12.6], [10.9, 12.6], ...arc(6.75, 16.3, 4.15, 0, 180, 18)], 0.22, BRICK);
      rose(m, hollow, 6.75, 16.3, 2.1, LIGHT_BRICK, PALE);
      for (const u of [0.45, 13.05]) below.block(u - 0.45, 12, u + 0.45, 20.6, 0.16, BRICK);
      side.band(front - 0.15, front + 0.15, 0.2, LIGHT_BRICK);
      const count = 11;
      arcade(side, 1.7, 11.8, front + 0.45, Array.from({ length: count }, (_, i) => front + 0.95 + (peak - front - 2.4) * (1 - Math.abs(i - 5) / 5.4)), DARK_BRICK, null, 0.15);
      rake(side, -0.35, 13.85, front - 0.3, peak + 0.15, 0.55, 0.3, LIGHT_BRICK);
      side.at(6.75, peak + 0.1, -0.35, () => m.cross(0, 0, 0, 2.2, skin(0x5f5a52), 0.13));
      m.at(13, a[1], a[1] < 0 ? 0 : 180, () => {
        const plan: Point[] = [[-4.6, 0.2], [-4.6, -1.8], [-2.1, -5.2], [2.1, -5.2], [4.6, -1.8], [4.6, 0.2]];
        m.walls(plan, 0, 11.2, BRICK, { cap: null }).slice(0, 5).forEach((face) => {
          const [u, w] = [face.width / 2, face.width];
          face.trim(0, w, profile(PLINTH, 0.14, -2, 0.9), FIELDSTONE);
          face.band(8.4, 8.7, 0.14, LIGHT_BRICK).trim(0, w, profile(CORNICE, 0.3, 10.6, 11.2), LIGHT_BRICK, true);
          if (w > 2.5) {
            slit(face, u, 3.6, 0.95, 4);
            arcade(face, u - 1.3, u + 1.3, 9, [10.1, 10.1, 10.1], DARK_BRICK, null, 0.12);
          }
          for (const edge of [0.2, w - 0.2]) face.block(edge - 0.2, 0.9, edge + 0.2, 10.6, 0.1, BRICK);
        });
        const wide = plan.map(([x, y]): Point => [x * 1.07, y < 0 ? y - 0.35 : y]);
        for (let i = 0; i < 5; i++) m.triangle([...wide[i]!, 11.2], [...wide[i + 1]!, 11.2], [0, 0, 13.4], TIN, { roof: true });
      });
    }

    // The choir: a gable with a slim turret on each side, and a round end.
    const end = m.wall([28, -7], [28, 7], [[0, eaves], [14, eaves], [7, 29]], BRICK);
    rake(end, -0.2, 14.2, eaves, 29.1, 0.5, 0.25, LIGHT_BRICK);
    arcade(end, 3.6, 10.4, 21.2, [22, 23.4, 24.8, 26, 24.8, 23.4, 22], DARK_BRICK, null, 0.15);
    end.at(7, 29, -0.3, () => m.cross(0, 0, 0, 2, skin(0x5f5a52), 0.12));
    for (const s of [-1, 1]) {
      const [x, y] = [27.7, s * 7];
      const ring = circle(x, y, 1.35, 8, 22.5);
      m.walls(ring, 0, 27.4, BRICK, { cap: null }).forEach((face) => {
        for (const z of [8.4, 15.6, 22.4]) face.band(z, z + 0.25, 0.1, LIGHT_BRICK);
        face.recess(opening(face.width / 2, 23.4, 0.42, 2.6, 'round'), 0.15, DARK_BRICK);
      });
      m.moulding(ring, profile(CORNICE, 0.25, 26.8, 27.4), LIGHT_BRICK);
      m.lathe(x, y, [[1.65, 27.4], [1.1, 28.6], [0.05, 33]], TIN, { sides: 8, smooth: false, from: 22.5 });
      topCross(m, x, y, 32.9, 1.5, TIN, 90, TIN);
    }
    apse(m, 28.2, 0, 6.35, 0, 17.4, 20.6, (face, i) => {
      face.block(0, 8.4, face.width, 8.7, 0.14, LIGHT_BRICK);
      corbels(m, face, 15.8, 16.9, 0.55, 0.14, BRICK, { tall: 0.5 });
      if (i % 2) slit(face, face.width / 2, 10.2, 0.85, 4);
    });
    for (const s of [-1, 1]) apse(m, 26.5, s * 10.05, 2.6, 0, 4.9, 7, (face, i) => i % 2 && face.window(face.width / 2, 1.9, 0.5, 1.8, { top: 'round', panes: [1, 3] }), 8);

    for (const s of [-1, 1]) churchTower(m, -29.45, s * 9.85);
    // The front between the towers.
    const [foot, tip, wide] = [24.8, 29.1, 12.7];
    const middle: Point = [-32.7, 6.35];
    m.solid(rectangle(-32.7, -6.35, -28, 6.35), foot);
    const face = m.wall(middle, [-32.7, -6.35], [[0, -2], [wide, -2], [wide, foot], [wide / 2, tip], [0, foot]], BRICK);
    m.gable(-32.7, -6.35, -29, 6.35, foot, tip, TIN, { along: 'x', ends: null, over: 0.15 });
    rake(face, 0, wide, foot, tip, 0.4, 0.2, LIGHT_BRICK);
    face.at(wide / 2, tip, -0.3, () => m.cross(0, 0, 0, 2.3, skin(0x77736a), 0.14));
    const c = wide / 2;
    // A portal that steps in four times.
    let on: Face = face;
    for (const [w, h] of [[5.2, 8.1], [4.4, 7.5], [3.6, 6.9]] as const) on = on.recess(opening(c, 0.5, w, h, 'round'), 0.32, BRICK);
    on = on.recess(opening(c, 0.5, 2.8, 6.2, 'round'), 0.32, LIGHT_BRICK);
    on.door(c, 0.5, 2.3, 3.5, OAK, { depth: 0.12 });
    on.band(4.2, 4.4, 0.1, PALE);
    face.trim(0, wide, profile(PLINTH, 0.14, -2, 0.9), FIELDSTONE);
    face.band(8.9, 9.2, 0.16, LIGHT_BRICK).band(11.8, 12.2, 0.22, LIGHT_BRICK).trim(0, wide, [[0.24, 12.2], [0.24, 12.25], [0, 12.42]], TIN);
    arcade(face, 1.7, 11, 9.5, Array.from({ length: 9 }, () => 11.4), DARK_BRICK, PALE);
    const hollow = face.recess([[c - 4.3, 13.2], [c + 4.3, 13.2], ...arc(c, 16.6, 4.3, 0, 180, 20)], 0.25, BRICK);
    rose(m, hollow, c, 16.3, 2.15, LIGHT_BRICK, PALE);
    face.band(21.6, 21.9, 0.16, LIGHT_BRICK);
    arcade(face, 0.9, 11.8, 22.1, Array.from({ length: 13 }, (_, i) => 22.7 + 4.6 * (1 - Math.abs(i - 6) / 6.5)), DARK_BRICK, PALE);
    for (let i = 0; i < 3; i++) m.box(-34.9 + i * 0.5, -4.6 + i * 0.4, -32.6, 4.6 - i * 0.4, -1, 0.17 * (i + 1), GRANITE);
  });
}

/** The bell tower of the church, in three storeys. Its door looks along +y. */
export function plungeBellTower(m: Model): void {
  // Measured in a photo without a scale, and then made as tall as its shadow says. Its foot was measured on the map.
  m.stretch(1.27, () => threeTiers(m));
}

function threeTiers(m: Model): void {
  const plaster = skin(0xe6e3da, 'plaster');
  const trim = skin(0xefede6, 'plaster');
  const roof = skin(0x6b6a68, 'seams');
  const shut = skin(0x3a2c26, 'boards');
  const red = skin(0x5f2a24, 'boards');
  const square = (half: number) => rectangle(-half, -half, half, half);
  const cornice = (half: number, low: number, high: number, out: number, slope: number) => {
    m.moulding(square(half), profile(CORNICE, out, low, high), trim);
    if (slope) m.moulding(square(half), [[out + 0.06, high - 0.02], [out + 0.06, high + 0.03], [slope, high + 0.55]], roof, { roof: true });
  };
  // Below: a hollow arch on both sides of the door, and a balcony on two pillars over it.
  m.walls(square(4.3), 0, 6.9, plaster, { cap: roof }).forEach((side, i) => {
    side.trim(0, 8.6, profile(PLINTH, 0.1, -2, 0.5), skin(0xb9b3a8, 'plaster'), true);
    m.fine(() => side.trim(0, 8.6, [[0, 5.55], [0.06, 5.58], [0.06, 5.68], [0, 5.7]], trim, true));
    for (const u of [1.65, 6.95]) {
      side.recess(opening(u, 1.9, 0.95, 2.5, 'round'), 0.22, plaster);
      side.slab(opening(u, 1.72, 1.35, 2.88, 'round'), 0.05, trim, 0, [opening(u, 1.9, 0.95, 2.5, 'round')]);
    }
    if (i !== 2) return;
    side.door(4.3, 0.1, 1.75, 2.9, red, { depth: 0.35 });
    side.door(4.3, 3.95, 1.1, 1.75, red, { depth: 0.25 });
    side.at(4.3, 0, 0, () => {
      for (const s of [-1, 1]) {
        m.box(s * 1.35 - 0.25, -0.75, s * 1.35 + 0.25, 0, 0, 3.65, trim);
        m.moulding(rectangle(s * 1.35 - 0.25, -0.75, s * 1.35 + 0.25, 0), profile(CORNICE, 0.09, 3.1, 3.45), trim);
      }
      m.box(-1.75, -0.95, 1.75, 0, 3.65, 3.9, trim);
      const iron = skin(0x2b2b2c);
      const line: Point[] = [[-1.7, 0], [-1.7, -0.9], [1.7, -0.9], [1.7, 0]];
      m.fine(() => {
        // A railing of crossed bars.
        for (const z of [3.98, 4.85]) for (let k = 0; k < 3; k++) m.limb([...line[k]!, z], [...line[k + 1]!, z], 0.025, 0.025, iron, 5);
        for (let k = 0; k < 9; k++) for (const s of [-1, 1]) m.limb([-1.7 + (k + (s > 0 ? 0 : 1)) * 0.378, -0.9, 3.98], [-1.7 + (k + (s > 0 ? 1 : 0)) * 0.378, -0.9, 4.85], 0.016, 0.016, iron, 4);
        for (const x of [-1.7, 1.7]) for (const y of [-0.9, -0.45]) m.limb([x, y, 3.9], [x, y, 4.85], 0.025, 0.025, iron, 5);
      });
    });
  });
  cornice(4.3, 6, 6.4, 0.5, -0.45);
  // The middle one has the bells, and a frieze with blocks under its roof.
  m.solid(square(3.85), 12.6);
  m.walls(square(3.85), 6.4, 12.6, plaster, { cap: null, stands: false }).forEach((side) => {
    side.band(6.9, 7.35, 0.12, trim);
    for (const u of [0.55, 7.15]) side.pilaster(u, 7.35, 10.8, 0.85, 0.1, trim);
    side.window(3.85, 8, 1.2, 2.4, { top: 'round', frame: trim, glass: shut, panes: [1, 1] });
    m.fine(() => {
      for (let k = 0; k < 9; k++) side.block(3.3, 8.12 + k * 0.23, 4.4, 8.2 + k * 0.23, -0.12, shaded(shut, 1.6), -0.3);
      side.trim(0, 7.7, [[0, 10.85], [0.07, 10.9], [0.07, 11], [0.02, 11.05]], trim, true);
      side.row(12, (u) => side.block(u - 0.16, 11.75, u + 0.16, 12, 0.3, trim), 0.1, 7.6);
      side.row(24, (u) => side.block(u - 0.05, 11.1, u + 0.05, 11.5, 0.03, trim), 0.2, 7.5);
    });
  });
  cornice(3.85, 11.95, 12.5, 0.6, -0.45);
  // The top one, with round holes and a square shutter.
  m.solid(square(3.4), 16.8);
  m.walls(square(3.4), 12.5, 16.8, plaster, { cap: null, stands: false }).forEach((side) => {
    for (const u of [0.4, 2.35, 4.45, 6.4]) side.pilaster(u, 13.1, 15.95, 0.4, 0.06, trim);
    side.window(3.4, 14.5, 1.1, 1.05, { glass: shut, depth: 0.1 }).window(3.4, 13.15, 0.5, 0.78, { top: 'round', panes: [2, 2], frame: trim, sill: false });
    for (const u of [1.35, 5.45]) {
      side.recess(circle(u, 15.2, 0.17, 14), 0.2, shut);
      side.slab(circle(u, 15.2, 0.32, 16), 0.05, trim, 0, [circle(u, 15.2, 0.17, 14)]);
    }
  });
  cornice(3.4, 16, 16.8, 0.42, 0);
  // A roof that curves up to a copper knob.
  const at = ([half, z]: readonly [number, number]) => square(half).map((p) => [...p, z] as Point3);
  const slope = [[3.95, 16.75], [2.5, 17.5], [1.2, 18.7], [0.45, 19.95]] as const;
  for (let k = 0; k < 3; k++) {
    const [low, high] = [at(slope[k]!), at(slope[k + 1]!)];
    low.forEach((a, i) => m.quad(a, low[(i + 1) % 4]!, high[(i + 1) % 4]!, high[i]!, roof, { roof: true }));
  }
  const copper = skin(0x57675e, 'copper');
  m.lathe(0, 0, [[0.5, 19.9], [0.46, 20.05], [0.62, 20.4], [0.62, 20.75], [0.72, 20.85], [0.34, 21], [0.16, 22.1], [0.12, 22.3]], copper, { sides: 12 });
  m.ball(0, 0, 22.42, 0.2, 0.2, 0.2, copper);
  topCross(m, 0, 0, 22.5, 1.3, skin(0x3a3a3a), 0, copper);
}

/** The chapel in the old cemetery. Its front looks along +x. */
export function plungeChapel(m: Model): void {
  // As tall as its shadow says.
  m.stretch(1.1, () => chapel(m));
}

function chapel(m: Model): void {
  const plaster = skin(0xe2ded3, 'plaster');
  const trim = skin(0xefece4, 'plaster');
  const roof = skin(0xa64c35, 'seams');
  const wood = skin(0x33291f, 'boards');
  const [left, right, middle] = [-5.8, 6.2, 0.2];
  const eaves = 8.4;
  const hall = m.walls(rectangle(-6.9, left, 10.8, right), 0, eaves, plaster, { cap: null });
  /** The frieze under the roof: a row of little arches between two ledges. */
  const frieze = (side: Face, from = 0, to = side.width) => {
    side.trim(from, to, [[0, 7.12], [0.1, 7.17], [0.1, 7.27], [0, 7.3]], trim, true);
    corbels(m, side, 7.38, 7.92, 0.42, 0.1, trim, { from, to, open: 0.66, tall: 0.42 });
    side.trim(from, to, profile(CORNICE, 0.42, 7.92, eaves), trim, true);
  };
  hall.forEach((side, i) => {
    if (i === 3) return;
    side.trim(0, side.width, profile(PLINTH, 0.12, -2, 1.2), FIELDSTONE, true);
    side.trim(0, side.width, [[0, 3.1], [0.07, 3.13], [0.07, 3.23], [0, 3.26]], trim, true);
    frieze(side);
  });
  for (const i of [0, 2]) {
    const side = hall[i]!;
    side.row(4, (u, k) => {
      const arch = side.recess(opening(u, 3.7, 1.7, 3.2, 'round'), 0.12, plaster);
      const short = k === (i ? 0 : 3);
      arch.window(u, short ? 4.9 : 4.1, 0.95, short ? 1.7 : 2.5, { top: 'round', panes: [2, 4], bars: skin(0x4c4038), depth: 0.22 });
      side.window(u, 1.55, 0.9, 0.75, { top: 'round', panes: [2, 1], frame: trim });
    });
    for (let k = 0; k <= 4; k++) side.pilaster(Math.min(side.width - 0.45, Math.max(0.45, (side.width * k) / 4)), 1.2, 7.1, 0.7, 0.12, trim);
  }
  // The front: a gate, a balcony over it, and two hollow arches.
  const front = hall[1]!;
  const mid = 6;
  for (const u of [0.55, 3.75, 8.25, 11.45]) front.pilaster(u, 1.2, 7.1, 0.75, 0.16, trim);
  front.door(mid, 0.25, 2.1, 2.95, wood, { top: 'round', depth: 0.4, frame: trim });
  const bay = front.recess(opening(mid, 3.75, 2.2, 3.25, 'round'), 0.5, plaster);
  bay.window(mid + 0.25, 3.75, 1.2, 2.85, { top: 'round', panes: [2, 5], bars: skin(0x3d342c), depth: 0.15 });
  for (const u of [2.1, 9.9]) {
    front.recess(opening(u, 4.05, 0.9, 2.75, 'round'), 0.25, plaster);
    front.slab(opening(u, 3.88, 1.3, 3.12, 'round'), 0.05, trim, 0, [opening(u, 4.05, 0.9, 2.75, 'round')]);
    front.window(u, 2, 1.15, 0.85, { top: 'round', panes: [3, 1], frame: trim });
  }
  front.at(mid, 3.45, 0, () => {
    const iron = skin(0x302e2d);
    m.box(-1.6, -0.95, 1.6, 0, 0, 0.12, trim);
    const line: Point[] = [[-1.55, 0], [-1.55, -0.9], [1.55, -0.9], [1.55, 0]];
    m.fine(() => {
      for (const z of [0.16, 0.98]) for (let k = 0; k < 3; k++) m.limb([...line[k]!, z], [...line[k + 1]!, z], 0.022, 0.022, iron, 5);
      for (let k = 0; k <= 16; k++) m.limb([-1.55 + k * 0.194, -0.9, 0.12], [-1.55 + k * 0.194, -0.9, 0.98], 0.012, 0.012, iron, 4);
      for (const s of [-1, 1]) for (let k = 1; k < 5; k++) m.limb([s * 1.55, -0.9 + k * 0.18, 0.12], [s * 1.55, -0.9 + k * 0.18, 0.98], 0.012, 0.012, iron, 4);
      for (const s of [-1, 1]) m.limb([s * 1.4, 0, -0.75], [s * 1.4, -0.85, 0], 0.025, 0.025, iron, 5);
    });
  });
  // The gable, with a fan window under a wide flat arch.
  const [peak, x] = [12.2, 10.8];
  const gable = m.wall([x, left], [x, right], [[0, eaves], [12, eaves], [6, peak]], plaster);
  m.gable(-6.9, left, x, right, eaves, peak, roof, { along: 'x', ends: null, over: 0.5 });
  m.wall([-6.9, right], [-6.9, left], [[0, eaves], [12, eaves], [6, peak - 0.05]], plaster);
  gable.trim(0, 12, [[0.45, eaves], [0.45, eaves + 0.04], [0, eaves + 0.3]], roof, true);
  rake(gable, -0.4, 12.4, eaves - 0.1, peak + 0.12, 0.3, 0.45, trim);
  gable.window(mid, 9, 1.15, 0.85, { top: 'round', panes: [4, 1], bars: skin(0x6b4a30), frame: trim, depth: 0.2 });
  m.fine(() => {
    const line = arc(mid, 8.9, 2.55, 8, 172, 22);
    for (let k = 0; k + 1 < line.length; k++) m.limb(gable.point(...line[k]!, 0.02), gable.point(...line[k + 1]!, 0.02), 0.05, 0.05, trim, 5);
  });
  for (const u of [mid - 3.05, mid + 3.05]) {
    gable.recess(circle(u, 9.15, 0.18, 14), 0.2, wood);
    gable.slab(circle(u, 9.15, 0.34, 16), 0.05, trim, 0, [circle(u, 9.15, 0.18, 14)]);
  }
  // The turret: a square storey, an eight-sided one, and a red roof that curves up to a ball and a rayed cross.
  const [tx, half] = [8.2, 1.75];
  const square = rectangle(tx - half, middle - half, tx + half, middle + half);
  m.solid(square, 15.4);
  m.walls(square, 10.4, 15.4, plaster, { cap: roof, stands: false }).forEach((side) => {
    for (const u of [0.3, 1.02, 2.48, 3.2]) side.pilaster(u, 11.7, 13.9, 0.36, 0.08, trim);
    side.window(half, 12, 0.72, 1.75, { top: 'round', panes: [2, 3], frame: trim, bars: skin(0x5a4a3b) });
    rake(side, 0.8, 2.7, 14, 14.35, 0.14, 0.14, trim);
  });
  m.moulding(square, profile(CORNICE, 0.4, 11.05, 11.5), trim);
  m.moulding(square, [[0.44, 11.48], [0.44, 11.53], [0, 11.75]], roof);
  m.moulding(square, [[0, 13.95], [0.12, 14], [0.12, 14.1], [0, 14.12]], trim);
  m.moulding(square, profile(CORNICE, 0.6, 14.5, 15.35), trim);
  m.moulding(square, [[0.64, 15.33], [0.64, 15.38], [-0.3, 15.75]], roof, { roof: true });
  const eight = circle(tx, middle, 1.35, 8, 22.5);
  m.walls(eight, 15.4, 17.8, plaster, { cap: null, stands: false }).forEach((side, i) => {
    const u = side.width / 2;
    if (i % 2) side.window(u, 15.75, 0.34, 1.35, { top: 'round', depth: 0.18 });
    else side.recess(opening(u, 15.75, 0.5, 1.4, 'round'), 0.08, plaster);
    side.block(0, 15.6, 0.1, 17.3, 0.04, trim).block(side.width - 0.1, 15.6, side.width, 17.3, 0.04, trim);
    m.fine(() => side.row(4, (at) => side.block(at - 0.06, 17.4, at + 0.06, 17.55, 0.16, trim)));
  });
  m.moulding(eight, profile(CORNICE, 0.36, 17.25, 17.8), trim);
  m.lathe(tx, middle, [[1.85, 17.75], [1.15, 18.25], [0.66, 19.05], [0.34, 19.95], [0.12, 20.8]], roof, { sides: 8, smooth: false, from: 22.5 });
  m.ball(tx, middle, 21, 0.24, 0.24, 0.24, IRON);
  topCross(m, tx, middle, 21, 2.9, IRON, 90, IRON);
  // The small one over the altar.
  const small = rectangle(-6.2, middle - 0.6, -5, middle + 0.6);
  m.walls(small, 11.4, 13, plaster, { cap: null, stands: false }).forEach((side) => side.window(0.6, 12, 0.36, 0.7, { top: 'round', panes: [1, 1], frame: trim, sill: false }));
  m.moulding(small, profile(CORNICE, 0.2, 12.75, 13), trim);
  m.lathe(-5.6, middle, [[1.15, 13], [0.55, 13.5], [0.08, 14.5]], roof, { sides: 4, smooth: false, from: 45 });
  topCross(m, -5.6, middle, 14.45, 1.2, IRON, 90, IRON);
  // The round end behind the altar.
  const end: Point[] = arc(-6.9, middle, 4.2, 90, 270, 14);
  m.walls(end, 0, 6.2, plaster, { cap: null }).slice(0, 14).forEach((side, i) => {
    side.block(0, -2, side.width, 1.2, 0.12, FIELDSTONE);
    if (i % 4 === 2) side.window(side.width / 2, 2.9, 0.6, 1.9, { top: 'round', panes: [1, 3], frame: trim });
  });
  m.moulding(end, profile(CORNICE, 0.35, 5.6, 6.2), trim, { closed: false });
  const wide = arc(-6.9, middle, 4.65, 90, 270, 14);
  for (let i = 0; i < 14; i++) m.triangle([...wide[i]!, 6.2], [...wide[i + 1]!, 6.2], [-6.9, middle, 8.3], skin(0x5c5550, 'seams'), { roof: true });
  for (let i = 0; i < 2; i++) m.box(x, middle - 1.7, x + 0.9 - i * 0.45, middle + 1.7, -1, 0.13 * (i + 1), GRANITE);
}

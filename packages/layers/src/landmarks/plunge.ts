import { facing, type Landmark } from './landmark';
import { arc, circle, rectangle, skin, type Face, type Model, type Point, type Point3 } from './model';
import { balustrade, block, BRONZE, column, DARK, DARK_GRANITE, DARK_METAL, floor, GOLD, GRANITE, GRASS, lines, METAL, mound, PAVING, robed, steeple, steps, steppedGable } from './parts';

const WHITE = skin(0xe9e6de);
const RED_ROOF = skin(0xa8453a, 'seams');

function palace(m: Model): void {
  const wall = skin(0xb9bcbc);
  const trim = skin(0xdadcda);
  const base = skin(0xa7a39a, 'rough');
  const roof = skin(0x7f878a, 'seams');
  const ground = { top: 'round', frame: trim, panes: [2, 3] } as const;
  const upper = { frame: trim, panes: [2, 3] } as const;
  const attic = { frame: trim, panes: [2, 2] } as const;
  /** Dresses one side: a high base, arched windows below, tall ones above, and perhaps a third row. */
  const dress = (side: Face, count: number, top: number, { skip = -1, third = false, small = false } = {}) => {
    side.band(0, 1.2, 0.15, base).band(6, 6.35, 0.2, trim).band(top - 0.6, top - 0.25, 0.25, trim).band(top - 0.25, top, 0.5, trim);
    side.row(count, (u, i) => {
      if (i !== skip) side.window(u, 2, 1.35, 3.1, ground);
      side.window(u, 7.2, 1.3, 2.7, upper).block(u - 0.95, 10.15, u + 0.95, 10.35, 0.28, trim).block(u - 0.9, 6.85, u + 0.9, 7.05, 0.16, trim);
      if (third) side.window(u, 11.6, 1.25, 2.3, ground);
      if (small) side.window(u, 11.6, 1, 0.9, { frame: trim });
    });
    for (const u of [0.35, side.width - 0.35]) side.block(u - 0.35, 1.2, u + 0.35, top - 0.6, 0.12, trim);
  };
  const [low, high] = [11.4, 13.6];
  const [left, right] = [-29.5, 30];

  // The long middle part, then the blocks at both ends, then the taller centre.
  const main = m.walls(rectangle(-9.5, -21, 7.15, 21), 0, low, wall, { cap: null });
  for (const i of [1, 3]) {
    // Only the parts beside the centre show.
    const side = main[i]!;
    side.band(0, 1.2, 0.15, base).band(6, 6.35, 0.2, trim).band(low - 0.6, low - 0.25, 0.25, trim).band(low - 0.25, low, 0.5, trim);
    for (const [from, to] of [[0.6, 13.6], [28.4, 41.4]] as const) {
      side.row(4, (u) => side.window(u, 2, 1.35, 3.1, ground).window(u, 7.2, 1.3, 2.7, upper).block(u - 0.95, 10.15, u + 0.95, 10.35, 0.28, trim), from, to);
    }
  }
  m.hip(-9.5, -21, 7.15, 21, low, 13.4, roof, 0);
  balustrade(m, [[7.1, -20.4], [7.1, -7]], low, 1, trim);
  balustrade(m, [[7.1, 7], [7.1, 20.8]], low, 1, trim);
  balustrade(m, [[-9.4, -20.4], [-9.4, -7.4]], low, 1, trim);
  balustrade(m, [[-9.4, 7.2], [-9.4, 20.6]], low, 1, trim);
  for (const [x0, y0, x1, y1] of [[-12.1, left, 9.9, -20.5], [-12, 20.9, 8.5, right]] as const) {
    m.walls(rectangle(x0, y0, x1, y1), 0, high, wall, { cap: roof }).forEach((side, i) => dress(side, i % 2 ? 3 : 6, high, { small: true }));
    balustrade(m, rectangle(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1), high, 0.9, trim, { closed: true });
    m.hip(x0 + 0.8, y0 + 0.8, x1 - 0.8, y1 - 0.8, high, high + 1.5, roof, 0);
  }
  const centre = m.walls(rectangle(-12.1, -7.3, 7.15, 7), 0, 15.4, wall, { cap: roof });
  centre.forEach((side, i) => {
    if (i === 1 || i === 3) dress(side, 5, 15.4, { third: true, skip: 2 });
    else side.band(14.8, 15.15, 0.25, trim).band(15.15, 15.4, 0.5, trim).row(3, (u) => side.window(u, 12.8, 1.2, 1.5, attic));
  });
  balustrade(m, rectangle(-12, -7.2, 7.05, 6.9), 15.4, 1.05, trim, { closed: true });
  m.hip(-11, -6.2, 6, 5.9, 15.4, 17, roof, 0);
  // A crest in the middle of each front, and statues along the edge of the roof.
  for (const x of [7.05, -12]) {
    m.box(x - 0.25, -1.6, x + 0.25, 1.4, 15.4, 17.1, trim);
    m.ball(x, -0.1, 17.1, 0.3, 1.1, 0.75, trim);
  }
  for (const x of [7.05, -12]) {
    for (const y of [-7.2, -3.4, 3.2, 6.9]) m.at(x, y, x > 0 ? 90 : -90, () => robed(m, 0, 0, 16.55, 1.6, trim));
  }

  // The porch towards the town, with a balcony on it.
  const stone = skin(0xbdb8ac);
  for (const y of [-5.4, -1.9, 1.7, 5.2]) for (const x of [14.5, 10.9]) column(m, x, y, 0.75, 5.6, 0.36, trim);
  for (const y of [-5.4, -1.9, 1.7, 5.2]) for (const x of [14.5, 10.9]) m.solid(circle(x, y, 0.42, 8), 5.6);
  steps(m, 11.2, -0.1, 11, 14, 5, 0.15, 0.32, stone);
  m.walls(rectangle(7.1, -6, 15.2, 5.8), 5.6, 6.5, trim, { stands: false });
  balustrade(m, [[7.2, -5.85], [15.05, -5.85], [15.05, 5.65], [7.2, 5.65]], 6.5, 1, trim);
  centre[1]!.window(centre[1]!.width / 2, 0.75, 2, 4.2, { top: 'round', frame: trim, glass: skin(0x4a3426, 'boards') });

  // The double stairs down to the garden.
  const terrace = rectangle(-15.6, -2.6, -12.1, 2.3);
  m.walls(terrace, 0, 1.9, stone);
  centre[3]!.window(centre[3]!.width / 2, 1.9, 1.9, 3.8, { top: 'round', frame: trim, glass: skin(0x4a3426, 'boards') });
  balustrade(m, [[-15.5, -2.5], [-15.5, 2.2]], 1.9, 1, trim);
  for (const side of [-1, 1]) {
    const start = side < 0 ? -2.6 : 2.3;
    for (let i = 0; i < 10; i++) m.box(-15.6, Math.min(start + side * i * 0.36, start + side * (i + 1) * 0.36), -13.2, Math.max(start + side * i * 0.36, start + side * (i + 1) * 0.36), -1, 1.9 - 0.19 * (i + 1) + 0.02, stone);
    for (const y of [start, start + side * 3.6]) block(m, -15.45, y, 0.5, 0.5, 0, y === start ? 3.1 : 1.25, trim);
  }
}

const BRICK = skin(0x9a4d36, 'brick');
const PALE_BRICK = skin(0xb3654a, 'brick');

function clockTower(m: Model): void {
  const lining = skin(0xe2dccd);
  const roof = skin(0x6f6a64, 'seams');
  /** Little white-lined arches under a parapet, and battlements on it. */
  const crown = (side: Face, z: number, out: number, tooth: number) => {
    side.band(z, z + 0.9, out, BRICK);
    const count = Math.max(3, Math.round(side.width / 0.95));
    side.row(count, (u) => {
      side.shape([[u - 0.33, z - 0.75], [u + 0.33, z - 0.75], [u + 0.33, z - 0.3], [u + 0.2, z - 0.06], [u, z], [u - 0.2, z - 0.06], [u - 0.33, z - 0.3]], 0.06, lining);
      side.shape([[u - 0.22, z - 0.75], [u + 0.22, z - 0.75], [u + 0.22, z - 0.35], [u, z - 0.12], [u - 0.22, z - 0.35]], 0.1, DARK);
    });
    side.teeth(z + 0.9, z + 0.9 + tooth, 0.75, 0.6, out, BRICK, out - 0.4);
  };
  const arched = { top: 'round', frame: lining, panes: [2, 4] } as const;
  const body = m.walls(rectangle(-7.4, -5.4, 7.4, 5.4), 0, 8.6, BRICK, { cap: roof });
  body.forEach((side, i) => {
    const count = i % 2 ? 3 : 5;
    side.band(0, 0.7, 0.12, skin(0x9a9489, 'rough')).band(4.4, 4.65, 0.12, lining);
    side.row(count, (u, k) => {
      if (i === 2 && k === 2) side.window(u, 0, 1.7, 3.5, { top: 'round', frame: lining, glass: skin(0x4a3022, 'boards') });
      else side.window(u, 1.2, 1.15, 2.6, arched);
      side.window(u, 5.1, 1, 2.1, arched);
    });
    crown(side, 8.3, 0.4, 0.8);
  });
  const middle: Point = [0, 0.6];
  const square = (half: number) => rectangle(middle[0] - half, middle[1] - half, middle[0] + half, middle[1] + half);
  const face = (side: Face, z: number, r: number) => {
    const u = side.width / 2;
    side.disc(u, z, r + 0.14, 0.07, skin(0x3a332d)).disc(u, z, r, 0.1, WHITE);
    for (let hour = 0; hour < 12; hour++) {
      const angle = (hour / 12) * 2 * Math.PI;
      side.disc(u + Math.sin(angle) * r * 0.82, z + Math.cos(angle) * r * 0.82, r * 0.06, 0.13, DARK, 6);
    }
    side.shape([[u - 0.05, z], [u + 0.05, z], [u + 0.03, z + r * 0.72], [u - 0.03, z + r * 0.72]], 0.14, DARK);
    side.shape([[u, z - 0.06], [u + r * 0.5, z + r * 0.12], [u + r * 0.48, z + r * 0.2], [u - 0.02, z + 0.06]], 0.14, DARK);
  };
  m.walls(square(2.7), 8.6, 16.2, BRICK, { cap: roof, stands: false }).forEach((side) => {
    side.row(2, (u) => side.window(u, 9.9, 0.8, 1.9, arched));
    face(side, 13.9, 1.05);
    crown(side, 16, 0.42, 0.75);
  });
  m.solid(square(2.7), 16.9);
  m.walls(square(1.65), 16.2, 19.4, BRICK, { cap: roof, stands: false }).forEach((side) => {
    side.window(side.width / 2, 17.1, 0.8, 1.7, arched);
    crown(side, 19.2, 0.32, 0.6);
  });
  m.solid(square(1.65), 20.1);
  m.limb([middle[0], middle[1], 19.4], [middle[0], middle[1], 23], 0.05, 0.03, DARK_METAL);

  // The orangery, now the library: a long glass house with a brick wing at the far end.
  const glass = skin(0x86a3a8);
  const link = m.walls(rectangle(-10, -2.6, -7.4, 4.6), 0, 4, BRICK, { cap: roof });
  link[2]!.window(1.3, 0.8, 1.2, 2.4, arched);
  const house = m.walls(rectangle(-49.5, -2.9, -10, 4.9), 0, 4.6, BRICK, { cap: null });
  for (const side of [house[0]!, house[2]!]) {
    side.band(4.35, 4.6, 0.15, lining).row(14, (u) => side.window(u, 0.7, 2.3, 3.5, { frame: lining, glass, panes: [4, 5] }));
  }
  m.gable(-49.5, -2.9, -10, 4.9, 4.6, 7.4, skin(0x9db3b8, 'seams'), { along: 'x', ends: BRICK, over: 0.2 });
  const wing = m.walls(rectangle(-58, -3.1, -49.5, 18.4), 0, 6.6, BRICK, { cap: null });
  wing.forEach((side, i) => {
    side.band(3.4, 3.6, 0.1, lining).row(i % 2 ? 6 : 2, (u) => side.window(u, 0.9, 1.15, 2, arched).window(u, 4, 1.15, 1.9, arched));
    crown(side, 6.5, 0.3, 0.6);
  });
  m.hip(-58, -3.1, -49.5, 18.4, 6.6, 8.6, roof, -0.3);
}

function stables(m: Model): void {
  const roof = skin(0x8a8f90, 'seams');
  const stone = skin(0xcfc6b5);
  const arched = { top: 'round', frame: PALE_BRICK, panes: [2, 3] } as const;
  const dress = (side: Face, count: number) => {
    side.band(0, 0.6, 0.12, skin(0x99938a, 'rough')).band(4.3, 4.55, 0.12, PALE_BRICK).band(7, 7.4, 0.22, PALE_BRICK);
    side.row(count, (u) => {
      side.window(u, 1.5, 1.35, 2.1, arched).window(u, 5, 1.1, 1.5, arched);
      if (count > 2) side.block(u + side.width / count / 2 - 0.3, 0.6, u + side.width / count / 2 + 0.3, 7, 0.18, BRICK);
    });
  };
  const bar = m.walls(rectangle(-39.7, -17.6, 38.3, 3), 0, 7.4, BRICK, { cap: null });
  [18, 5, 18, 5].forEach((count, i) => dress(bar[i]!, count));
  m.gable(-39.7, -17.6, 38.3, 3, 7.4, 13.2, roof, { along: 'x', ends: BRICK, over: 0.3 });
  const rear = m.walls(rectangle(-10.4, 2.6, 9.5, 23.1), 0, 7.4, BRICK, { cap: null });
  [0, 5, 5, 5].forEach((count, i) => count && dress(rear[i]!, count));
  m.gable(-10.4, -7, 9.5, 23.1, 7.4, 12.6, roof, { along: 'y', ends: BRICK, over: 0.3 });
  for (const [x0, x1] of [[-44.5, -39.7], [38.3, 42.1]] as const) {
    m.walls(rectangle(x0, -12, x1, -2.5), 0, 4.4, BRICK, { cap: null }).forEach((side) => side.band(4.1, 4.4, 0.15, PALE_BRICK).row(2, (u) => side.window(u, 1.3, 1.1, 2, arched)));
    m.hip(x0, -12, x1, -2.5, 4.4, 6.4, roof);
  }

  /** A part that comes forward, under a stepped gable. */
  const front = (x: number, width: number, y: number, top: number, count: number) => {
    const half = width / 2;
    const sides = m.walls(rectangle(x - half, y, x + half, -7), 0, 7.6, BRICK, { cap: null });
    m.gable(x - half, y + 0.3, x + half, -7, 7.6, top - 1.2, roof, { along: 'y', ends: null, over: 0 });
    steppedGable(m, x, y, y + 0.55, width, 7.6, top, count, BRICK, stone);
    const [face] = sides;
    face!.band(0, 0.6, 0.12, skin(0x99938a, 'rough')).band(4.3, 4.55, 0.12, PALE_BRICK).band(7.2, 7.6, 0.2, PALE_BRICK);
    for (const u of [0.4, width - 0.4]) face!.block(u - 0.4, 0, u + 0.4, 7.6, 0.3, BRICK);
    return face!;
  };
  const middle = front(-0.8, 13, -21.7, 15.6, 7);
  middle.window(6.5, 0, 3.6, 4.6, { top: 'round', frame: stone, glass: skin(0x46301f, 'boards') });
  for (const u of [2.2, 10.8]) middle.window(u, 1.4, 1.4, 2.4, arched);
  middle.row(5, (u) => middle.window(u, 5, 1.1, 1.7, arched), 1, 12);
  middle.disc(6.5, 10.2, 1.25, 0.06, stone).disc(6.5, 10.2, 0.95, 0.1, DARK);
  for (const u of [3.9, 9.1]) middle.window(u, 8.4, 0.9, 1.7, arched);
  for (const x of [-34.2, 33]) {
    const face = front(x, 10.6, -18.9, 14, 6);
    face.row(3, (u) => face.window(u, 1.4, 1.5, 2.4, arched).window(u, 5, 1.2, 1.7, arched), 0.8, 9.8);
    face.row(3, (u, i) => face.window(u, 8.3, 0.9, i === 1 ? 2.4 : 1.5, arched), 2.6, 8);
  }
}

function church(m: Model): void {
  const roof = METAL;
  const stone = skin(0xcdbfa8);
  const arched = { top: 'round', frame: PALE_BRICK, panes: [2, 4] } as const;
  const louvre = { top: 'round', frame: PALE_BRICK, glass: skin(0x2c2624, 'boards') } as const;
  /** Little round arches under the eaves. */
  const frieze = (side: Face, z: number) => side.band(z - 0.3, z, 0.25, PALE_BRICK).teeth(z - 0.75, z - 0.3, 0.3, 0.4, 0.14, PALE_BRICK);

  // Everything is even about a line through the middle of the nave.
  m.at(0, 2.35, 0, () => {
    // Low aisles on both sides of a tall nave.
    const aisles = m.walls(rectangle(-26, -13.35, 0, 13.35), 0, 8.2, BRICK, { cap: null });
    for (const side of [aisles[0]!, aisles[2]!]) {
      frieze(side, 8.2).row(6, (u) => {
        side.window(u, 2.6, 1.5, 4, arched);
        side.block(u + 1.75, 0, u + 2.55, 7.4, 0.5, BRICK);
      });
    }
    for (const s of [-1, 1]) {
      const [low, high]: [Point3, Point3] = [[-26, s * 13.7, 8.1], [-26, s * 7, 11]];
      const [low2, high2]: [Point3, Point3] = [[0, s * 13.7, 8.1], [0, s * 7, 11]];
      if (s < 0) m.quad(low, low2, high2, high, roof, { roof: true });
      else m.quad(low2, low, high, high2, roof, { roof: true });
    }
    const nave = m.walls(rectangle(-31, -7, 28, 7), 0, 15, BRICK, { cap: null });
    for (const side of [nave[0]!, nave[2]!]) {
      frieze(side, 15);
      const reversed = side === nave[2];
      for (let i = 0; i < 6; i++) {
        const x = -26 + ((i + 0.5) * 26) / 6;
        const u = reversed ? 28 - x : x + 31;
        for (const d of [-0.75, 0.75]) side.window(u + d, 11.6, 0.95, 2.3, arched);
      }
    }
    m.gable(-31, -7, 28, 7, 15, 21.5, roof, { along: 'x', ends: BRICK, over: 0.3 });

    // The arms, each with a round end, and lower corners between them and the choir.
    m.walls(rectangle(0, -16.9, 26.5, 16.9), 0, 8.2, BRICK, { cap: roof }).forEach((side, i) => {
      frieze(side, 8.2);
      if (i % 2 === 0) for (const u of [2.2, 5.8, 20.6, 24.2]) side.window(u, 2.6, 1.4, 4, arched);
      else for (const u of [3, 6.5, side.width - 6.5, side.width - 3]) side.window(u, 2.6, 1.3, 3.8, arched);
    });
    const arms = m.walls(rectangle(6.2, -16.9, 19.8, 16.9), 0, 15, BRICK, { cap: null });
    for (const side of [arms[0]!, arms[2]!]) frieze(side, 15).disc(6.8, 17.3, 1.3, 0.06, PALE_BRICK).disc(6.8, 17.3, 1, 0.1, DARK);
    for (const side of [arms[1]!, arms[3]!]) for (const u of [4.5, 29.3]) side.window(u, 9.6, 1.4, 3.4, arched);
    m.gable(6.2, -16.9, 19.8, 16.9, 15, 21.5, roof, { along: 'y', ends: BRICK, over: 0.3 });
    const apse = (x: number, y: number, radius: number, turn: number, top: number, peak: number, windows: number) => {
      m.at(x, y, turn, () => {
        const ring = arc(0, 0, radius, -90, 90, 12);
        const sides = m.walls(ring, 0, top, BRICK, { cap: null });
        sides.slice(0, 12).forEach((side, i) => {
          side.band(top - 0.35, top, 0.2, PALE_BRICK);
          if (windows && i % 2 === 1) side.window(side.width / 2, top * 0.38, Math.min(1.2, side.width * 0.75), top * 0.42, { ...arched, panes: [1, 1] });
        });
        const wide = arc(0, 0, radius + 0.3, -90, 90, 12);
        for (let i = 0; i < 12; i++) m.triangle([...wide[i]!, top], [...wide[i + 1]!, top], [0, 0, peak], roof, { roof: true });
      });
    };
    apse(13, -16.9, 4.7, -90, 9.5, 13, 5);
    apse(13, 16.9, 4.7, 90, 9.5, 13, 5);
    apse(28, 0, 6.6, 0, 13, 18, 5);
    apse(26.5, -10, 2.5, 0, 6.4, 9, 0);
    apse(26.5, 10, 2.5, 0, 6.4, 9, 0);
    // A slim turret where the roofs cross.
    m.walls(circle(13, 0, 1.2, 8, 22.5), 20, 24, roof, { stands: false }).forEach((side) => side.window(side.width / 2, 21.9, 0.45, 1.5, { top: 'round' }));
    steeple(m, circle(13, 0, 1.45, 8, 22.5), 24, 29.5, roof, 1.4);

    // Two towers, and the front between them.
    for (const s of [-1, 1]) {
      const tower = rectangle(-32.9, s * 9.85 - 3.5, -25.9, s * 9.85 + 3.5);
      const walls = m.walls(tower, 0, 26, BRICK, { cap: null });
      walls.forEach((side) => {
        side.band(0, 1, 0.2, skin(0x99938a, 'rough')).band(8.6, 9, 0.2, PALE_BRICK).band(17.2, 17.6, 0.2, PALE_BRICK);
        frieze(side, 26);
        for (const u of [0.45, 6.55]) side.block(u - 0.45, 0, u + 0.45, 25.2, 0.22, BRICK);
        side.window(3.5, 3, 1.4, 4, arched);
        side.row(2, (u) => side.window(u, 11, 1, 4, arched), 1.2, 5.8);
        side.row(3, (u) => side.window(u, 19, 1.05, 4.6, louvre), 1.1, 5.9);
      });
      // A gable on every side, and a slender spire out of the middle.
      walls.forEach((side) => side.shape([[0.9, 26], [6.1, 26], [3.5, 29.4]], 0.02, BRICK).disc(3.5, 27.3, 0.55, 0.06, stone));
      m.spire(tower, 26, 30.6, roof);
      steeple(m, circle(-29.4, s * 9.85, 2.35, 8, 22.5), 27.6, 40, roof, 1.8);
      for (const [x, y] of tower) {
        m.walls(rectangle(x - 0.55, y - 0.55, x + 0.55, y + 0.55), 25.4, 27.4, BRICK, { stands: false });
        m.spire(rectangle(x - 0.65, y - 0.65, x + 0.65, y + 0.65), 27.4, 29.6, roof);
      }
    }
    const [, , , front] = m.walls(rectangle(-32.4, -6.35, -30, 6.35), 0, 16, BRICK, { cap: null });
    front!.shape([[0, 16], [12.7, 16], [6.35, 22]], 0, BRICK);
    m.gable(-32.3, -6.35, -30, 6.35, 16, 22, roof, { along: 'x', ends: null, over: 0 });
    front!.band(8.6, 9, 0.2, PALE_BRICK).disc(6.35, 13, 2.7, 0.06, PALE_BRICK).disc(6.35, 13, 2.25, 0.1, skin(0x23303a));
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * 2 * Math.PI;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      front!.shape([[6.35 - s * 0.06, 13 + c * 0.06], [6.35 + s * 0.06, 13 - c * 0.06], [6.35 + s * 0.06 + c * 2.25, 13 - c * 0.06 + s * 2.25], [6.35 - s * 0.06 + c * 2.25, 13 + c * 0.06 + s * 2.25]], 0.13, stone);
    }
    front!.disc(6.35, 13, 0.5, 0.16, stone, 12);
    for (const [u, width, height] of [[2.2, 1.7, 3.8], [6.35, 2.5, 5], [10.5, 1.7, 3.8]] as const) {
      front!.window(u, 0.5, width + 1, height + 0.7, { top: 'round', frame: PALE_BRICK, glass: skin(0x7d4031, 'brick') });
      front!.shape([[u - width / 2, 0.5], [u + width / 2, 0.5], ...arc(u, 0.5 + height - width / 2, width / 2, 0, 180, 10)], 0.12, skin(0x452d20, 'boards'));
    }
    m.cross(-31.4, 0, 21.9, 1.8, GOLD, 0.06);
    for (let i = 0; i < 3; i++) m.box(-35.2 + i * 0.5, -7 + i * 0.4, -32, 7 - i * 0.4, -1, 0.17 * (i + 1), GRANITE);
  });
}

function bellTower(m: Model): void {
  const plaster = skin(0xe4e0d5, 'rough');
  const trim = skin(0xf1eee6);
  const roof = skin(0x3f3c3a, 'slats');
  const tiers = [[4.3, 0, 9.2], [3.8, 9.2, 15], [3.4, 15, 19.4]] as const;
  tiers.forEach(([half, low, high], tier) => {
    const ring = rectangle(-half, -half, half, half);
    if (tier) m.solid(ring, high);
    m.walls(ring, low, high, plaster, { cap: tier === 2 ? null : roof, stands: tier === 0 }).forEach((side, i) => {
      side.band(high - 0.55, high - 0.3, 0.2, trim).band(high - 0.3, high, 0.4, trim);
      for (const u of [0.45, side.width - 0.45]) side.block(u - 0.45, low, u + 0.45, high - 0.55, 0.14, trim);
      const u = side.width / 2;
      const shut = skin(0x37302b, 'boards');
      if (tier === 0) {
        side.band(0, 1, 0.2, skin(0x9a8f80, 'cobbles'));
        side.window(u, i === 0 ? 0.6 : 1.4, 1.5, 2.6, { frame: trim, glass: skin(0x4b3527, 'boards') });
        side.window(u, 5, 1.3, 2.2, { top: 'round', frame: trim, glass: shut });
      } else if (tier === 1) side.window(u, low + 1.3, 1.5, 2.8, { top: 'round', frame: trim, glass: shut });
      else side.window(u, low + 1.4, 0.95, 0.95, { frame: trim, glass: shut });
    });
  });
  const eaves = rectangle(-3.9, -3.9, 3.9, 3.9);
  m.flat(eaves, 19.4, trim);
  m.spire(eaves, 19.4, 22.8, roof);
  steeple(m, circle(0, 0, 0.35, 8), 22.3, 24.4, roof, 1);
}

function chapel(m: Model): void {
  const base = skin(0x9b948a, 'cobbles');
  const trim = skin(0xf4f2ec);
  const arched = { top: 'round', frame: trim, panes: [2, 4] } as const;
  const shut = skin(0x4a423b, 'boards');
  const [left, right, middle] = [-5.8, 6.2, 0.2];
  const eaves = 9.6;
  const hall = m.walls(rectangle(-6.8, left, 10.9, right), 0, eaves, WHITE, { cap: null });
  const end: Point[] = arc(-7, middle, 4, 90, 270, 10);
  const apse = m.walls(end, 0, 8, WHITE, { cap: null });
  hall.forEach((side) => side.band(0, 1.7, 0.18, base).band(eaves - 0.6, eaves - 0.3, 0.2, trim).band(eaves - 0.3, eaves, 0.4, trim));
  apse.slice(0, 10).forEach((side, i) => {
    side.band(0, 1.7, 0.15, base).band(7.7, 8, 0.25, trim);
    if (i % 3 === 1) side.window(side.width / 2, 3.9, 0.8, 2.6, arched);
  });
  for (let i = 0; i < 10; i++) m.triangle([...end[i]!, 8], [...end[i + 1]!, 8], [-6.8, middle, 11], RED_ROOF, { roof: true });
  for (const side of [hall[0]!, hall[2]!]) {
    side.row(4, (u) => side.window(u, 2.3, 1.1, 1.3, { frame: trim, panes: [2, 1] }).window(u, 4.5, 1.35, 3.4, arched));
    for (let i = 0; i <= 4; i++) side.block(Math.min(side.width - 0.6, (side.width * i) / 4), 1.7, Math.min(side.width, (side.width * i) / 4 + 0.6), eaves - 0.6, 0.14, trim);
  }
  m.gable(-6.8, left, 10.9, right, eaves, 13, RED_ROOF, { along: 'x', ends: WHITE, over: 0.45 });
  const front = hall[1]!;
  for (const u of [0.5, 3.6, 8.4, 11.5]) front.block(u - 0.35, 1.7, u + 0.35, eaves - 0.6, 0.25, trim);
  front.window(6, 1.2, 1.9, 3, { top: 'round', frame: trim, glass: skin(0x5a3b2a, 'boards') }).window(6, 5, 2, 3.2, { top: 'round', frame: trim, panes: [2, 3] });
  for (const u of [2, 10]) front.window(u, 2.3, 1.1, 1.5, { frame: trim, panes: [2, 2] }).window(u, 4.9, 1.1, 2.9, arched);
  front.shape([[5, 10.1], [7, 10.1], ...arc(6, 10.1, 1, 0, 180, 10)], 0.06, trim).shape([[5.2, 10.2], [6.8, 10.2], ...arc(6, 10.2, 0.8, 0, 180, 10)], 0.1, DARK);
  m.at(10.9, middle, 90, () => balustrade(m, [[-1.5, 0.05], [-1.5, -0.9], [1.5, -0.9], [1.5, 0.05]], 4.6, 0.95, trim));
  m.box(10.9, middle - 1.6, 11.95, middle + 1.6, 4.4, 4.62, trim);
  for (let i = 0; i < 6; i++) m.box(10.9, middle - 2 - 0.1 * (6 - i), 10.9 + (6 - i) * 0.36, middle + 2 + 0.1 * (6 - i), -1, 0.2 * (i + 1), GRANITE);
  // The turret over the front, in two tiers, and a small one over the altar.
  const lower = rectangle(6.6, middle - 1.5, 9.6, middle + 1.5);
  m.walls(lower, 11, 16, WHITE, { stands: false }).forEach((side) => side.window(side.width / 2, 13.5, 0.95, 1.7, { top: 'round', frame: trim, glass: shut }).band(15.7, 16, 0.3, trim));
  m.walls(circle(8.1, middle, 1.2, 8, 22.5), 16, 18.8, WHITE, { stands: false }).forEach((side) => side.window(side.width / 2, 16.5, 0.5, 1.6, { top: 'round' }).band(18.55, 18.8, 0.18, trim));
  steeple(m, circle(8.1, middle, 1.5, 8, 22.5), 18.8, 21.5, RED_ROOF, 1.5);
  m.walls(circle(-5.6, middle, 0.65, 8, 22.5), 12, 14.4, WHITE, { stands: false }).forEach((side) => side.window(side.width / 2, 13.1, 0.25, 0.8, { top: 'round' }));
  steeple(m, circle(-5.6, middle, 0.9, 8, 22.5), 14.4, 16.2, RED_ROOF, 0.8);
}

function freedom(m: Model): void {
  const white = skin(0xdedbd2, 'rough');
  steps(m, 0, 0, 7, 7, 4, 0.2, 0.55, skin(0xc4c0b6, 'rough'));
  const base = m.walls(rectangle(-1.7, -1.7, 1.7, 1.7), 0, 3.4, white);
  base[0]!.block(0.8, 1.5, 2.6, 2.6, 0.06, GRANITE);
  lines(base[0]!, 2.3, 3, 0.26, GOLD);
  m.box(-1.9, -1.9, 1.9, 1.9, 3.4, 3.65, white);
  // Each step of the shaft is narrower than the last.
  for (const [half, low, high] of [[1.35, 3.65, 6.4], [1.1, 6.4, 9.4], [0.86, 9.4, 12.2], [0.62, 12.2, 14.3]] as const) {
    m.box(-half, -half, half, half, low, high, white);
    m.box(-half * 0.55, -half - 0.12, half * 0.55, half + 0.12, low, high - 0.3, white);
  }
  m.solid(rectangle(-1.35, -1.35, 1.35, 1.35), 14.3);
  // A winged figure with a sword and a crown.
  robed(m, 0, 0, 14.3, 2.7, BRONZE, { arms: 'raised' });
  for (const side of [-1, 1]) {
    const wing: Point3[] = [[side * 0.2, 0.18, 16.6], [side * 1.5, 0.35, 17.7], [side * 1.35, 0.35, 16.4], [side * 0.75, 0.3, 15.1], [side * 0.2, 0.18, 15.6]];
    for (let i = 1; i + 1 < wing.length; i++) m.triangle(wing[0]!, wing[i]!, wing[i + 1]!, BRONZE);
  }
  m.limb([-0.54, -0.16, 17.1], [-0.56, -0.2, 18], 0.05, 0.02, BRONZE);
  m.lathe(0.54, -0.16, [[0.14, 17.2], [0.2, 17.45], [0.17, 17.4]], GOLD, { sides: 8 });
  floor(m, 0, 0, 6, 0.06, PAVING);
}

function ciurlionis(m: Model): void {
  const black = skin(0x1d1e21);
  mound(m, 0, 0, 5.2, 0.9, PAVING);
  m.lathe(0, 0, [[3.1, 0.62], [2.75, 0.68]], skin(0x3a4a50), { sides: 28 });
  for (const x of [-1.15, 1.15]) {
    block(m, x, 0, 0.75, 0.7, 0, 3.5, black);
    // The gate ends in points, like a crown.
    for (const [dx, top] of [[-0.25, 5], [0.12, 4.7]] as const) m.spire(rectangle(x + dx * Math.sign(-x) - 0.17, -0.3, x + dx * Math.sign(-x) + 0.17, 0.3), 4.1, top, black);
  }
  m.box(-1.55, -0.38, 1.55, 0.38, 3.5, 4.15, black);
  for (const x of [-0.6, 0, 0.6]) m.spire(rectangle(x - 0.22, -0.3, x + 0.22, 0.3), 4.15, x === 0 ? 5.4 : 4.9, black);
  for (const y of [-0.41, 0.41]) m.ball(0, y, 3.82, 0.2, 0.04, 0.2, skin(0x5a5d62), { detail: 12 });
}

function oak(m: Model): void {
  const bark = skin(0x5f5548, 'slats');
  const green = skin(0x55752f, 'leaves');
  const light = skin(0x67873a, 'leaves');
  m.solid(circle(0, 0, 0.85, 12), 7);
  m.lathe(0, 0, [[1.7, -0.3], [1.1, 0.25], [0.83, 1.3], [0.76, 4], [0.7, 7], [0.3, 13]], bark, { sides: 14 });
  const crown: [number, number, number, number][] = [[0, 0, 19.5, 5.5], [5, 1, 15.6, 4.6], [-4.6, 2.2, 16.2, 4.8], [1, 5.2, 15, 4.5], [-1.5, -5, 15.6, 4.7], [4, -4.2, 12.2, 3.7], [-5.6, -2.4, 11.8, 3.8], [-3, 5.4, 11.4, 3.4], [5.4, 4, 11.4, 3.4], [0, 0, 14, 5.4]];
  crown.forEach(([x, y, z, r], i) => {
    m.limb([0, 0, Math.max(5.5, z - 7)], [x * 0.8, y * 0.8, z - 0.5], 0.34, 0.12, bark);
    m.ball(x, y, z, r, r * 0.94, r * (i === 0 ? 1 : 0.8), i % 2 ? green : light, { detail: 16, turn: i * 47 });
  });
}

function lourdes(m: Model): void {
  const rock = skin(0x7a786c, 'rough');
  const moss = skin(0x66703f, 'rough');
  const blue = skin(0x6f97bd);
  // Boulders piled up round a hollow.
  m.solid([[-3.9, -0.6], [-1.5, -1.1], [-1.4, 1.1], [1.4, 1.1], [1.5, -1.1], [3.9, -0.6], [4, 2.4], [2, 3.6], [-2, 3.6], [-4, 2.4]], 3.8);
  for (let i = 0; i < 46; i++) {
    // Any fixed scatter will do.
    const pick = (n: number) => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;
    const angle = (i / 46) * Math.PI;
    const ring = i % 2;
    const r = ring ? 3 : 2.05;
    const size = 0.62 + pick(1) * 0.42;
    m.ball(-r * Math.cos(angle) * 1.15, ring * 0.5 + (pick(2) - 0.5) * 0.7, 0.25 + r * Math.sin(angle) * 1.28, size, size * 0.95, size * 0.8, pick(3) > 0.55 ? moss : rock, { detail: 7, turn: pick(4) * 180, lean: pick(5) * 40 });
  }
  for (const [x, y, z, r] of [[-2.8, 2, 0.9, 1.7], [2.8, 2, 0.9, 1.7], [0, 2.7, 1.8, 2.3], [-1.6, 2, 2.6, 1.5], [1.7, 2, 2.5, 1.5]] as const) m.ball(x, y, z, r, r * 0.8, r * 0.9, x > 0 ? rock : moss, { detail: 8 });
  m.box(-1.6, 1, 1.6, 1.2, 0, 2.7, skin(0x26241f, 'rough'));
  block(m, 0, 0.6, 1.1, 0.7, 0, 1, rock);
  robed(m, 0, 0.55, 1, 1.45, WHITE, { arms: 'folded', head: skin(0xe6d3c3), hood: true });
  m.box(-0.1, 0.36, 0.06, 0.38, 1.35, 2, blue);
  // An iron gate, and steps up to it.
  for (let x = -1.35; x <= 1.36; x += 0.27) m.limb([x, -0.95, 0.1], [x, -0.95, 1.25], 0.018, 0.018, DARK_METAL, 5);
  for (const z of [0.2, 1.1]) m.limb([-1.4, -0.95, z], [1.4, -0.95, z], 0.022, 0.022, DARK_METAL, 5);
  for (let i = 0; i < 4; i++) m.box(-1.9 - i * 0.15, -1.3 - i * 0.4, 1.9 + i * 0.15, -0.9, -1, 0.1 - i * 0.12 + 0.24, GRANITE);
}

function florian(m: Model): void {
  const [cloak, armour] = [skin(0xa83a32), skin(0x8a8f94)];
  floor(m, 0, 0, 2, 0.1, PAVING);
  block(m, 0, 0, 1.5, 1.5, 0, 0.35, WHITE);
  block(m, 0, 0, 1.15, 1.15, 0, 1.5, WHITE);
  m.box(-0.68, -0.68, 0.68, 0.68, 1.5, 1.65, WHITE);
  column(m, 0, 0, 1.65, 5, 0.32, WHITE);
  robed(m, 0, 0, 5, 1.6, armour, { head: skin(0xd9b79a) });
  m.lathe(0, 0.08, [[0.32, 5.1], [0.28, 5.7], [0.2, 6.25]], cloak, { sides: 10 });
  m.limb([0.42, -0.1, 5], [0.42, -0.1, 7.1], 0.025, 0.02, GOLD);
  m.quad([0.42, -0.1, 6.5], [1, -0.05, 6.45], [1, -0.05, 6.95], [0.42, -0.1, 7.05], cloak);
  m.lathe(0, 0, [[0.13, 6.55], [0.12, 6.68], [0.02, 6.8]], GOLD, { sides: 10 });
}

function deported(m: Model): void {
  const stone = skin(0x9d9a90, 'rough');
  block(m, 0, 0, 1.7, 1.3, 0, 0.85, GRANITE);
  m.box(-0.62, -0.7, 0.62, -0.62, 0.25, 0.7, DARK_GRANITE);
  // The figure sits in the stone that it is carved from.
  m.lathe(0, 0.15, [[0.7, 0.85], [0.66, 1.5], [0.5, 2.3], [0.3, 2.8], [0.02, 2.95]], stone, { sides: 10 });
  m.ball(0, -0.22, 1.2, 0.5, 0.42, 0.4, stone);
  m.ball(0, -0.05, 1.8, 0.4, 0.34, 0.45, stone);
  m.ball(0, -0.2, 2.38, 0.23, 0.25, 0.3, stone);
  m.ball(0, -0.36, 2.34, 0.13, 0.12, 0.18, skin(0xb5b1a6, 'rough'));
  for (const side of [-1, 1]) m.limb([side * 0.36, -0.15, 1.95], [side * 0.05, -0.5, 1.6], 0.12, 0.08, stone);
}

function kausenai(m: Model): void {
  const concrete = skin(0xa7a59f, 'rough');
  const oakWood = skin(0x6d543c, 'slats');
  m.box(-7.6, -1.1, 7.6, 1.1, -1, 0.45, concrete);
  // A brick wall with empty windows, like what is left of a house.
  const piers = [-7, -4.2, -1.4, 1.4, 4.2, 7];
  m.solid(rectangle(-7, -0.3, 7, 0.3), 3.6);
  piers.forEach((x, i) => {
    m.box(x - 0.55, -0.28, x + 0.55, 0.28, 0.4, 3, BRICK);
    if (i === piers.length - 1) return;
    m.box(x + 0.5, -0.28, x + 2.3, 0.28, 0.4, 1.25, BRICK);
    m.faces(rectangle(x + 0.5, -0.28, x + 2.3, 0.28))[0]!.block(0.3, 0.5, 1.5, 1.15, 0.05, DARK_GRANITE);
  });
  m.box(-7.55, -0.28, 7.55, 0.28, 2.75, 3.6, BRICK);
  // Carved oak figures stand beside it.
  for (const [x, y, height, hood] of [[-9.6, -1.6, 2.6, true], [-11.2, -2.6, 2.3, false], [9.6, -1.6, 2.6, true], [11.3, -2.7, 2.4, false]] as const) {
    block(m, x, y, 0.8, 0.8, 0, 0.5, oakWood);
    robed(m, x, y, 0.5, height, oakWood, { arms: 'folded', hood });
  }
  m.flat(rectangle(-6, -5, 6, -1.1), 0.05, GRASS);
}

const town = 'Plungė' as const;

export const PLUNGE: Landmark[] = [
  {
    id: 'plunge-palace',
    name: 'Oginski Palace',
    localName: 'Mykolo Oginskio rūmai',
    also: ['Samogitian Art Museum', 'Žemaičių dailės muziejus', 'manor'],
    town,
    site: { latitude: 55.918005, longitude: 21.844554 },
    placedBy: 'overture',
    axis: -82.4,
    front: 0,
    distance: 85,
    made: '1873–1879',
    maker: 'Karl Lorenz',
    about: 'The neo-Renaissance palace of Duke Mykolas Oginskis, now the Samogitian Art Museum. The composer Čiurlionis went to its orchestra school.',
    replaces: [{ latitude: 55.918005, longitude: 21.844554 }],
    build: palace,
  },
  {
    id: 'plunge-clock-tower',
    name: 'Clock Tower and Orangery',
    localName: 'Laikrodinė-oranžerija',
    also: ['conservatory', 'Laikrodžio bokštas', 'library'],
    town,
    site: { latitude: 55.916254, longitude: 21.846806 },
    placedBy: 'overture',
    axis: 169,
    front: 90,
    distance: 70,
    made: '1846',
    about: 'A brick clock tower modelled on the Palazzo Vecchio in Florence, with a glass house for exotic plants beside it. It is now the public library.',
    replaces: [{ latitude: 55.916254, longitude: 21.846806 }, { latitude: 55.916127, longitude: 21.847332 }],
    build: clockTower,
  },
  {
    id: 'plunge-stables',
    name: 'Palace Stables',
    localName: 'Dvaro žirgynas',
    town,
    site: { latitude: 55.919523, longitude: 21.844155 },
    placedBy: 'overture',
    axis: 8.7,
    front: -90,
    distance: 100,
    made: '1879',
    about: 'The brick stables of the Oginski palace, with stepped gables.',
    replaces: [{ latitude: 55.919523, longitude: 21.844155 }],
    build: stables,
  },
  {
    id: 'plunge-church',
    name: "St John the Baptist's Church",
    localName: 'Šv. Jono Krikštytojo bažnyčia',
    town,
    site: { latitude: 55.913756, longitude: 21.838583 },
    placedBy: 'overture',
    axis: 167.4,
    front: 180,
    distance: 110,
    made: '1933',
    about: 'A large neo-Romanesque church of red brick, with two towers and a rose window.',
    replaces: [{ latitude: 55.913756, longitude: 21.838583 }],
    build: church,
  },
  {
    id: 'plunge-bell-tower',
    name: 'Bell Tower',
    localName: 'Bažnyčios varpinė',
    town,
    site: { latitude: 55.913277, longitude: 21.839574 },
    placedBy: 'overture',
    axis: -104.5,
    front: 90,
    distance: 50,
    made: '1850',
    about: 'The white bell tower beside the church, in three tiers. It is older than the church itself.',
    replaces: [{ latitude: 55.913277, longitude: 21.839574 }],
    build: bellTower,
  },
  {
    id: 'plunge-chapel',
    name: "All Saints' Chapel",
    localName: 'Visų Šventųjų koplyčia',
    town,
    site: { latitude: 55.915509, longitude: 21.829357 },
    placedBy: 'overture',
    axis: -95.7,
    front: 0,
    distance: 50,
    made: '1858',
    about: 'A white chapel with a red roof, in the old cemetery.',
    replaces: [{ latitude: 55.915509, longitude: 21.829357 }],
    build: chapel,
  },
  {
    id: 'plunge-freedom',
    name: 'Freedom Monument',
    localName: 'Lietuvos nepriklausomybės paminklas',
    also: ['Laisvės paminklas', 'Independence Monument'],
    town,
    site: { latitude: 55.9148074, longitude: 21.8444621 },
    placedBy: 'openStreetMap',
    axis: facing(180),
    front: -90,
    distance: 40,
    made: '1931, rebuilt in 1992',
    maker: 'Kleinauskas, rebuilt by Vilimas Ketvirtis',
    about: 'A white column with a winged figure on top, for ten years of independence from 1918 to 1928. It was destroyed under the Soviet occupation and built again.',
    height: { metres: 18, source: 'militaryHeritage' },
    build: freedom,
  },
  {
    id: 'plunge-ciurlionis',
    name: 'Čiurlionis Monument',
    localName: 'Paminklas M. K. Čiurlioniui',
    also: ['Mikalojus Konstantinas Čiurlionis'],
    town,
    site: { latitude: 55.917855, longitude: 21.846938 },
    placedBy: 'visitTowns',
    axis: facing(250),
    front: -90,
    distance: 17,
    maker: 'Dalia Matulaitė',
    about: 'A gate of black granite with a crown, for the painter and composer Čiurlionis, who learned music here.',
    build: ciurlionis,
  },
  {
    id: 'plunge-oak',
    name: "Perkūnas' Oak",
    localName: 'Perkūno ąžuolas',
    also: ['Thunder Oak', 'Perkūnas Oak'],
    town,
    site: { latitude: 55.91759, longitude: 21.8437 },
    placedBy: 'visitTowns',
    axis: 0,
    front: -90,
    distance: 55,
    about: 'An old oak in the palace park, named after the god of thunder.',
    height: { metres: 25, source: 'wikipedia' },
    build: oak,
  },
  {
    id: 'plunge-lourdes',
    name: 'Lourdes Grotto',
    localName: 'Lurdo grota',
    also: ['Lurdas'],
    town,
    site: { latitude: 55.91434, longitude: 21.82573 },
    placedBy: 'visitTowns',
    axis: facing(180),
    front: -90,
    distance: 16,
    made: '1905–1906',
    about: 'A grotto of boulders with a statue of Mary, after the one at Lourdes in France.',
    build: lourdes,
  },
  {
    id: 'plunge-florian',
    name: 'St Florian',
    localName: 'Šv. Florijonas',
    town,
    site: { latitude: 55.9131944, longitude: 21.8436313 },
    placedBy: 'openStreetMap',
    axis: facing(180),
    front: -90,
    distance: 17,
    made: '1894',
    about: 'The patron saint of firefighters, painted, on a white column.',
    build: florian,
  },
  {
    id: 'plunge-deported',
    name: 'Monument to the Deported',
    localName: 'Paminklas tremtiniams',
    town,
    site: { latitude: 55.9134124, longitude: 21.8391394 },
    placedBy: 'openStreetMap',
    axis: facing(140),
    front: -90,
    distance: 9,
    about: 'A praying figure in stone beside the church, for the people deported to Siberia.',
    build: deported,
  },
  {
    id: 'plunge-kausenai',
    name: 'Kaušėnai Holocaust Memorial',
    localName: 'Kaušėnų memorialas',
    town,
    site: { latitude: 55.9206835, longitude: 21.7831051 },
    placedBy: 'openStreetMap',
    axis: facing(180),
    front: -90,
    distance: 32,
    maker: 'Jakovas Bunka',
    about: 'In July 1941 the Jews of Plungė were murdered here. The brick wall and the carved oak figures remember them.',
    build: kausenai,
  },
];

import { cornice, doric, leafy, pediment, saint, topCross, words } from './classic';
import type { Landmark } from './landmark';
import { circle, CORNICE, grow, opening, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Skin } from './model';
import { balustrade } from './parts';

const YELLOW = skin(0xe9deb2, 'plaster');
const PINK = skin(0xdfb799, 'plaster');
const WHITE = skin(0xedeae1, 'plaster');
const TRIM = skin(0xefece4);
const RED = skin(0xa24d40, 'seams');
const RED_TRIM = skin(0x8c3a35);
const LOUVRE = skin(0x5d4a3c, 'boards');
const DARK = skin(0x26241f);
const CLAY = skin(0xa9714a, 'rough');
const IRON = skin(0x33353a);
const MID = -0.6;

/** Round corners like rolled paper on the head of a column. */
function curls(m: Model, x: number, y: number, z: number, radius: number, look: Skin): void {
  m.fine(() => {
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.ball(x + dx * radius * 1.05, y + dy * radius * 1.05, z - radius * 0.35, radius * 0.38, radius * 0.38, radius * 0.38, look, { detail: 8 });
  });
}

/** Three mouldings of a big cornice with a pink band, round an outline. */
function beam(m: Model, ring: Point[], low: number, high: number, out: number, closed = true): void {
  const tall = high - low;
  m.moulding(ring, [[0.04, low], [0.04, low + tall * 0.12], [0.1, low + tall * 0.14], [0.1, low + tall * 0.26], [0.18, low + tall * 0.3], [0.02, low + tall * 0.32]], TRIM, { closed });
  m.moulding(ring, [[0.02, low + tall * 0.32], [0.02, low + tall * 0.58]], PINK, { closed });
  m.moulding(ring, profile(CORNICE, out, low + tall * 0.56, high), TRIM, { closed });
  m.moulding(ring, [[out + 0.05, high - 0.03], [out + 0.05, high + 0.03], [-0.2, high + 0.22]], RED, { closed });
}

/** A shell over a niche. */
function shell(face: Face, u: number, z: number, radius: number): void {
  for (let i = 0; i < 7; i++) {
    const [a, b] = [(i / 7) * Math.PI, ((i + 1) / 7) * Math.PI];
    face.slab([[u, z], [u + radius * Math.cos(a), z + radius * Math.sin(a)], [u + radius * 1.08 * Math.cos((a + b) / 2), z + radius * 1.08 * Math.sin((a + b) / 2)], [u + radius * Math.cos(b), z + radius * Math.sin(b)]], i % 2 ? 0.1 : 0.15, TRIM);
  }
}

/** The church, with its front to the west between two towers. */
function peterAndPaul(m: Model): void {
  m.glow = 0.65;
  const half = 6.9;
  const y = (v: number) => MID - v;
  const plane = -23.4;
  const front = m.walls(rectangle(plane, y(half), -16, y(-half)), 0, 18.8, YELLOW, { cap: RED })[3]!;

  // Below: a deep arch with the door, between pairs of columns on tall feet.
  const arch = opening(half, 0, 3.7, 8.15, 'round');
  const porch = front.recess(arch, 1.1, YELLOW, WHITE);
  front.slab(grow(arch, 0.3).map(([u, z]) => [u, Math.max(0.6, z)] as const), 0.12, TRIM, 0, [arch.map(([u, z]) => [u, Math.max(0.62, z)] as const)]);
  front.block(half - 0.32, 7.95, half + 0.32, 8.85, 0.4, TRIM);
  porch.window(half, 6.2, 2, 1.45, { top: 'low', glass: DARK, panes: [6, 4], bars: IRON, depth: 0.25 });
  porch.door(half, 0.5, 1.6, 3.1, skin(0x7b4a2a, 'boards'), { depth: 0.3, frame: skin(0x6f7072, 'rough') });
  porch.block(half - 1.75, 0, half + 1.75, 0.5, 1.6, skin(0x9b968c, 'rough')).block(half - 1.9, 0, half + 1.9, 0.25, 2, skin(0x9b968c, 'rough'));
  const marble = skin(0x5a6167, 'rough');
  for (const s of [-1, 1]) {
    porch.at(half + s * 1.18, 0, 0.32, () => doric(m, 0, 0, 0.5, 3.75, 0.17, marble));
    porch.block(half + s * 1.18 - 0.3, 3.75, half + s * 1.18 + 0.3, 4.2, 0.6, TRIM);
  }
  porch.trim(half - 1.6, half + 1.6, profile(CORNICE, 0.55, 3.95, 4.35), TRIM);
  // Two angels with a coat of arms over the door.
  m.fine(() => {
    porch.at(half, 4.35, 0.3, () => m.sculpt(0.075, 0.06, () => {
      const p = TRIM;
      m.ball(0, 0, 0.75, 0.45, 0.16, 0.6, p);
      m.ball(0, 0, 1.5, 0.3, 0.14, 0.2, p);
      for (const s of [-1, 1]) {
        m.limb([s * 1.35, 0, 0.12], [s * 0.85, -0.02, 0.35], 0.16, 0.17, p);
        m.limb([s * 0.85, -0.02, 0.35], [s * 0.72, 0, 0.85], 0.18, 0.14, p);
        m.ball(s * 0.72, 0, 1.12, 0.13, 0.13, 0.15, p);
        m.limb([s * 0.8, 0, 0.85], [s * 0.35, -0.05, 1], 0.07, 0.05, p);
        m.limb([s * 0.85, 0.05, 0.8], [s * 1.25, 0.08, 1.15], 0.14, 0.05, p);
        m.ball(s * 0.45, 0, 1.35, 0.2, 0.1, 0.16, p);
      }
    }));
  });
  for (const s of [-1, 1]) {
    const c = y(s * 3.32);
    m.walls(rectangle(-25.3, c - 1.25, plane, c + 1.25), 0, 2.4, YELLOW, { cap: TRIM }).forEach((side) => {
      side.trim(0, side.width, [[0.12, 0], [0.12, 0.4], [0, 0.5]], TRIM).trim(0, side.width, [[0, 2.1], [0.12, 2.18], [0.12, 2.4], [0, 2.42]], TRIM);
    });
    front.at(half + s * 3.32, 1.3, 1.93, () => m.box(-0.55, -0.02, 0.55, 0.02, -0.35, 0.4, DARK));
    for (const v of [2.62, 4.03]) {
      doric(m, -24.72, y(s * v), 2.4, 8.85, 0.42, WHITE);
      curls(m, -24.72, y(s * v), 8.75, 0.42, skin(0xc2b28c));
      front.pilaster(half + s * v, 2.4, 8.85, 0.8, 0.16, WHITE);
    }
    front.block(half + s * 6.02 - 0.6, 0, half + s * 6.02 + 0.6, 2.4, 0.95, YELLOW);
    doric(m, plane - 0.5, y(s * 6.02), 2.4, 8.85, 0.4, WHITE);
    curls(m, plane - 0.5, y(s * 6.02), 8.75, 0.4, skin(0xc2b28c));
    m.solid(circle(plane - 0.5, y(s * 6.02), 0.7, 8), 8.85);
    front.recess(rectangle(half + s * 5.03 - 0.38, 3, half + s * 5.03 + 0.38, 6), 0.08, shaded(YELLOW, 0.96)).recess(rectangle(half + s * 5.03 - 0.25, 3.3, half + s * 5.03 + 0.25, 5.7), 0.03, YELLOW);
  }
  const wing: Point[] = [[plane, y(-half)], [plane - 0.95, y(-half)], [plane - 0.95, y(half)], [plane, y(half)]];
  m.walls(rectangle(plane - 0.95, y(half), plane, y(-half)), 8.85, 10.7, YELLOW, { cap: RED, stands: false });
  beam(m, wing, 8.85, 10.75, 0.45, false);
  m.walls(rectangle(-25.2, y(4.65), plane, y(-4.65)), 8.85, 10.85, YELLOW, { cap: RED, stands: false });
  beam(m, [[plane, y(-4.65)], [-25.2, y(-4.65)], [-25.2, y(4.65)], [plane, y(4.65)]], 8.85, 10.95, 0.55, false);
  // The balcony with its red railing.
  const rail: Point[] = [[plane - 0.2, y(-4.5)], [-25.1, y(-4.5)], [-25.1, y(4.5)], [plane - 0.2, y(4.5)]];
  m.box(-25.3, y(4.7), -24.9, y(-4.7), 10.9, 11.3, RED_TRIM);
  balustrade(m, rail, 11.25, 1.05, TRIM, { spacing: 0.36 });
  for (const v of [-4.5, -1.75, 1.75, 4.5]) m.box(-25.27, y(v) - 0.17, -24.93, y(v) + 0.17, 11.2, 12.35, RED_TRIM);
  m.box(-25.3, y(4.7), -24.9, y(-4.7), 12.24, 12.42, RED_TRIM);

  // Above: columns with leaves, niches with clay figures, and the prayer for peace.
  front.trim(0, front.width, [[0, 11.9], [0.2, 12], [0.2, 12.35], [0, 12.45]], TRIM);
  const arched = opening(half, 12.55, 1.9, 2.85, 'round');
  front.window(half, 12.55, 1.9, 2.85, { top: 'round', frame: TRIM, panes: [4, 6], bars: TRIM, depth: 0.35 });
  front.slab(grow(arched, 0.42).map(([u, z]) => [u, Math.max(12.5, z)] as const), 0.06, TRIM, 0, [grow(arched, 0.18).map(([u, z]) => [u, Math.max(12.52, z)] as const)]);
  words(m, front, 'REGINA PACIS', half, 16.68, 0.36, skin(0x96604a));
  words(m, front, 'FUNDA NOS IN PACE', half, 16.12, 0.36, skin(0x96604a));
  for (const s of [-1, 1]) {
    for (const v of [2.6, 4.0, 6.05]) {
      front.pilaster(half + s * v, 12.45, 17.1, 0.72, 0.12, TRIM, 'leafy');
      front.block(half + s * v - 0.42, 12.4, half + s * v + 0.42, 12.7, 0.75, TRIM);
      leafy(m, plane - 0.4, y(s * v), 12.7, 17.1, 0.31, WHITE);
    }
    const u = half + s * 5.03;
    const hollow = front.recess(opening(u, 13, 0.92, 2.25, 'round'), 0.35, TRIM);
    m.fine(() => hollow.at(u, 13.05, 0.25, () => saint(m, 0, 0, 0, 1.8, CLAY, 0, s > 0 ? 'down' : 'folded', 30)));
    front.block(u - 0.55, 12.75, u + 0.55, 13, 0.4, TRIM);
    shell(front, u, 15.35, 0.42);
    pediment(front, u - 0.62, u + 0.62, 16.15, 16.6, 0.2, 0.09, TRIM, YELLOW);
  }
  const broad: Point[] = [[plane, y(-half)], [plane, y(half)]];
  beam(m, broad, 17.1, 18.8, 0.42, false);
  for (const s of [-1, 1]) {
    const [a, b] = [y(s * 4.5), y(s * 2.1)].sort((p, q) => p - q) as [number, number];
    m.walls(rectangle(plane - 0.75, a, plane, b), 17.1, 18.8, YELLOW, { cap: RED, stands: false });
    beam(m, [[plane, b], [plane - 0.75, b], [plane - 0.75, a], [plane, a]], 17.1, 18.85, 0.45, false);
  }
  gable(m, front, half, plane);

  for (const s of [-1, 1]) tower(m, -19.6, s < 0 ? 7.9 : -9.1, s < 0);
  body(m);
}

/** The broken pediment, with a small house front in its middle that holds a relief. */
function gable(m: Model, front: Face, half: number, plane: number): void {
  const [low, thick] = [18.8, 1.2];
  const side = [[half + 6.7, low], [half + 1.9, 22.1], [half - 1.9, 22.1], [half - 6.7, low]] as const;
  front.slab([...side], 0, YELLOW, -thick);
  
  for (const s of [-1, 1]) {
    const order = (points: Point[]) => (s > 0 ? points : points.map(([u, z]) => [2 * half - u, z] as const).reverse());
    // The straight cornice behind, and a curved one in front of it.
    front.slab(order([[half + 6.9, low], [half + 1.8, 22.35], [half + 1.8, 21.85], [half + 6.1, low]]), 0.38, TRIM, -0.2);
    front.slab(order([[half + 7, low + 0.05], [half + 1.8, 22.48], [half + 1.8, 22.33], [half + 6.8, low]]), 0.5, RED, -thick);
    const bow = (r: number): Point[] => Array.from({ length: 11 }, (_, i) => [half + 1.8 + 3.6 * (i / 10), low + r + (2.3 - r * 0.1) * Math.sqrt(1 - (i / 10) ** 2 * 0.98)] as const);
    const [outer, inner] = [bow(0.1), bow(-0.4).map(([u, z]) => [u, Math.max(low + 0.02, z)] as const)];
    for (let i = 0; i < 10; i++) front.slab(order([inner[i]!, inner[i + 1]!, outer[i + 1]!, outer[i]!]), 0.55, TRIM, 0).slab(order([outer[i]!, outer[i + 1]!, [outer[i + 1]![0], outer[i + 1]![1] + 0.09], [outer[i]![0], outer[i]![1] + 0.09]]), 0.62, RED, 0);
  }
  const house = rectangle(plane - 0.4, MID - 1.95, plane + 0.9, MID + 1.95);
  const face = m.walls(house, low, 22.5, YELLOW, { cap: RED, stands: false })[3]!;
  const u = face.width / 2;
  for (const s of [-1, 1]) for (const v of [1.68, 1.18]) face.pilaster(u + s * v, low + 0.1, 22, 0.36, 0.14, TRIM, 'leafy');
  const relief = face.recess(opening(u, 19.1, 1.75, 2.75, 'round'), 0.14, TRIM);
  face.slab(opening(u, 19.02, 1.95, 2.92, 'round'), 0.05, TRIM, 0, [opening(u, 19.1, 1.74, 2.74, 'round')]);
  m.fine(() => relief.at(u, 19.2, 0.12, () => m.sculpt(0.06, 0.05, () => {
    // The Mother of God, who breaks the arrows of the plague, over the kneeling people.
    m.limb([0, 0, 0.75], [0, 0, 1.75], 0.3, 0.17, TRIM);
    m.ball(0, 0, 2.08, 0.13, 0.12, 0.16, TRIM);
    for (const s of [-1, 1]) {
      m.limb([s * 0.12, 0, 1.75], [s * 0.45, -0.03, 1.45], 0.08, 0.05, TRIM);
      m.limb([s * 0.5, 0, 0.1], [s * 0.4, 0, 0.6], 0.2, 0.12, TRIM);
      m.ball(s * 0.36, -0.02, 0.8, 0.09, 0.09, 0.11, TRIM);
      m.limb([s * 0.25, 0.02, 1.3], [s * 0.6, 0.02, 0.95], 0.16, 0.1, TRIM);
    }
  })));
  m.moulding(house, [[0.02, 22], [0.1, 22.1], [0.1, 22.2], [0.02, 22.25]], TRIM);
  pediment(face, -0.3, face.width + 0.3, 22.55, 23.35, 0.42, 0.18, TRIM, YELLOW);
  const [cx, e] = [plane + 0.25, MID];
  const t = { roof: true };
  m.quad([plane - 0.85, e - 2.3, 22.55], [plane + 1.2, e - 2.3, 22.55], [plane + 1.2, e, 23.4], [plane - 0.85, e, 23.4], RED, t);
  m.quad([plane + 1.2, e + 2.3, 22.55], [plane - 0.85, e + 2.3, 22.55], [plane - 0.85, e, 23.4], [plane + 1.2, e, 23.4], RED, t);
  topCross(m, cx, e, 23.35, 1.8, IRON, 90);
}

/** A tower: round below, eight-sided above, with a red cap like a bell. */
function tower(m: Model, x: number, y: number, clock: boolean): void {
  const turn = 22.5;
  const drum = circle(x, y, 3.5, 32);
  m.walls(drum, 0, 12.4, YELLOW, { cap: RED });
  m.moulding(drum, [[0.12, 0], [0.12, 2], [0.2, 2.1], [0.2, 2.35], [0, 2.4]], YELLOW);
  for (let i = 0; i < 8; i++) {
    m.at(x, y, i * 45, () => {
      const [side] = m.faces([[3.5, -0.42], [3.5, 0.42]]);
      side!.pilaster(0.42, 2.4, 8.85, 0.8, 0.16, WHITE);
      m.fine(() => {
        for (const s of [-1, 1]) m.ball(3.66, s * 0.36, 8.6, 0.12, 0.14, 0.14, skin(0xc2b28c), { detail: 8 });
      });
    });
    m.fine(() => m.at(x, y, i * 45 + turn, () => {
      const [side] = m.faces([[3.42, -0.5], [3.42, 0.5]]);
      if (i % 2) side!.slab(rectangle(0.15, 3.1, 0.85, 4.1), 0.1, DARK, 0.02);
      side!.slab(rectangle(0.05, 5, 0.95, 7.6), 0.07, shaded(YELLOW, 0.95), 0.02);
    }));
  }
  beam(m, drum, 8.85, 10.9, 0.5);
  m.moulding(drum, [[0.05, 12], [0.3, 12.12], [0.32, 12.32], [0, 12.42]], TRIM);
  m.moulding(drum, [[0.36, 12.3], [0.36, 12.36], [-0.4, 12.6]], RED);

  const middle = circle(x, y, 3.25, 8, turn);
  m.walls(middle, 12.4, 18.8, YELLOW, { cap: RED, stands: false }).forEach((side) => {
    const u = side.width / 2;
    side.window(u, 13.45, 1.1, 2.85, { top: 'round', glass: LOUVRE, frame: TRIM, depth: 0.25 });
    m.fine(() => {
      for (let k = 0; k < 9; k++) side.at(u, 13.6 + k * 0.27, -0.16, () => m.box(-0.52, -0.05, 0.52, 0.05, 0, 0.05, shaded(LOUVRE, 1.25)));
    });
    for (const v of [0.32, side.width - 0.32]) side.pilaster(v, 12.6, 17.1, 0.52, 0.14, WHITE, 'leafy');
  });
  beam(m, middle, 17.1, 18.8, 0.5);

  const upper = circle(x, y, 2.6, 8, turn);
  m.walls(upper, 18.8, 23.5, YELLOW, { cap: RED, stands: false }).forEach((side, i) => {
    const u = side.width / 2;
    // Corner 3 to 4 looks west.
    if (clock && i === 3) {
      side.block(u - 0.72, 20.55, u + 0.72, 22, 0.12, DARK);
      side.disc(u, 21.28, 0.62, 0.15, skin(0x8b8a84), 28).disc(u, 21.28, 0.5, 0.16, DARK, 28);
      m.fine(() => {
        for (let k = 0; k < 12; k++) side.disc(u + 0.56 * Math.sin((k / 6) * Math.PI), 21.28 + 0.56 * Math.cos((k / 6) * Math.PI), 0.035, 0.17, skin(0x2b2a28), 6);
        side.block(u - 0.025, 21.25, u + 0.025, 21.7, 0.18, skin(0xb9b4a6)).block(u - 0.3, 21.25, u, 21.3, 0.18, skin(0xb9b4a6));
      });
      side.window(u, 19.5, 0.42, 0.45, { glass: DARK });
    } else if (i % 2) side.window(u, 19.2, 0.8, 1.75, { top: 'round', glass: LOUVRE, frame: TRIM, depth: 0.2 });
    for (const v of [0.26, side.width - 0.26]) side.pilaster(v, 19, 21.6, 0.4, 0.1, WHITE);
    if (i % 2) {
      side.recess(circle(u, 22.62, 0.14, 12), 0.2, DARK);
      pediment(side, u - 0.95, u + 0.95, 22.15, 23, 0.3, 0.12, TRIM, YELLOW);
    } else side.recess(Array.from({ length: 14 }, (_, k) => [u + 0.16 * Math.cos((k / 7) * Math.PI), 22.75 + 0.26 * Math.sin((k / 7) * Math.PI)] as const), 0.2, DARK);
  });
  m.moulding(upper, profile(CORNICE, 0.3, 21.6, 22.05), TRIM);
  cornice(m, upper, 23.35, 23.8, 0.32, TRIM, RED);
  m.lathe(x, y, [[2.62, 23.85], [2.5, 24.3], [2.2, 24.75], [1.7, 25.15], [1.05, 25.45], [0.4, 25.6], [0.22, 25.65]], RED, { sides: 24 });
  m.lathe(x, y, [[0.3, 25.6], [0.18, 25.75], [0.18, 26], [0.36, 26.2], [0.54, 26.6], [0.5, 26.85], [0.3, 27.25], [0.2, 27.75], [0.16, 28.1], [0.24, 28.15], [0.1, 28.2]], RED_TRIM, { sides: 16 });
  m.ball(x, y, 28.4, 0.21, 0.21, 0.21, RED_TRIM, { detail: 12 });
  topCross(m, x, y, 28.45, 2.15, IRON, 90);
}

/** The nave with its low aisles, the arms, the dome and the round chapels at the back. */
function body(m: Model): void {
  const [s, n] = [-6.2, 4.9];
  const t = { roof: true };
  const nave = rectangle(-16.2, s, 20.3, n);
  m.walls(nave, 0, 15.6, YELLOW, { cap: null }).forEach((side, i) => {
    if (i % 2) return;
    for (const x of [-13.4, -8.9, -4.4, 15.8]) side.window(i ? 20.3 - x : x + 16.2, 10.9, 1.5, 2.6, { top: 'low', frame: TRIM, panes: [4, 5], bars: TRIM });
    for (const x of [-15.6, -11.1, -6.6, -2.2, 13.2, 18.8]) side.pilaster(i ? 20.3 - x : x + 16.2, 9.6, 14.6, 0.8, 0.14, WHITE);
  });
  cornice(m, nave, 14.7, 15.6, 0.45, TRIM);
  m.gable(-16.3, s, 20.3, n, 15.6, 19.6, RED, { along: 'x', ends: YELLOW, over: 0.5 });
  // Aisles on both sides, with half-round windows and a lean-to roof.
  for (const way of [-1, 1] as const) {
    const [inner, outer] = way < 0 ? [s, -12.1] : [n, 11];
    const aisle = rectangle(-16.2, Math.min(inner, outer), 20.3, Math.max(inner, outer));
    m.walls(aisle, 0, 6.8, YELLOW, { cap: null }).forEach((side, i) => {
      if (i !== (way < 0 ? 0 : 2)) return;
      for (const x of [-13.4, -8.9, -4.4, 15.8]) {
        const u = i ? 20.3 - x : x + 16.2;
        side.window(u, 4.5, 1.9, 1.05, { top: 'round', frame: null, panes: [4, 2], glass: DARK, bars: IRON });
        side.recess(rectangle(u - 1.3, 1.2, u + 1.3, 3.9), 0.08, shaded(YELLOW, 0.97));
      }
      for (const x of [-15.6, -11.1, -6.6, -2.2, 13.2, 18.6]) side.pilaster(i ? 20.3 - x : x + 16.2, 0.5, 6.2, 0.75, 0.12, WHITE);
    });
    cornice(m, aisle, 6.3, 6.8, 0.35, TRIM);
    const [x0, x1, e] = [-16.2, 20.5, outer + way * 0.45];
    const [a, b] = way < 0 ? [x0, x1] : [x1, x0];
    m.quad([a, e, 6.8], [b, e, 6.8], [b, inner, 9.6], [a, inner, 9.6], RED, t);
    if (way < 0) m.triangle([20.3, outer, 6.8], [20.3, inner, 6.8], [20.3, inner, 9.55], YELLOW);
    else m.triangle([20.3, inner, 6.8], [20.3, outer, 6.8], [20.3, inner, 9.55], YELLOW);
  }
  // The arms of the cross.
  const arms = rectangle(-1.7, -13.35, 12.2, 12.4);
  m.walls(arms, 0, 17.4, YELLOW, { cap: null }).forEach((side, i) => {
    if (i % 2) return;
    const u = side.width / 2;
    side.window(u, 10.6, 2.3, 3.9, { top: 'low', frame: TRIM, panes: [5, 7], bars: TRIM, depth: 0.35 });
    side.window(u, 4.4, 1.5, 1.6, { frame: TRIM, panes: [3, 3], bars: TRIM });
    for (const v of [0.6, 2.2, side.width - 2.2, side.width - 0.6]) side.pilaster(v, 0.8, 16, 0.95, 0.18, WHITE);
    for (const v of [3.9, side.width - 3.9]) side.recess(rectangle(v - 0.7, 8, v + 0.7, 14.6), 0.1, shaded(YELLOW, 0.97));
    side.trim(0, side.width, [[0.15, 0], [0.15, 0.8], [0, 0.9]], WHITE);
    pediment(side, -0.4, side.width + 0.4, 17.45, 21.2, 0.45, 0.4, TRIM, YELLOW);
    side.recess(circle(u, 18.95, 0.5, 18), 0.25, DARK);
  });
  cornice(m, arms, 16.1, 17.4, 0.5, TRIM);
  m.gable(-1.7, -13.35, 12.2, 12.4, 17.4, 21.2, RED, { along: 'y', ends: YELLOW, over: 0.5 });

  // The dome: a low round wall with a big cornice, a red roof with small windows, and a lantern.
  const [cx, cy] = [5.5, -1.35];
  const drum = circle(cx, cy, 6.35, 40);
  m.walls(drum, 17, 27.6, YELLOW, { cap: RED, stands: false });
  m.fine(() => {
    for (let i = 0; i < 8; i++) {
      m.at(cx, cy, i * 45 + 22.5, () => {
        const [side] = m.faces([[6.32, -0.75], [6.32, 0.75]]);
        side!.slab(opening(0.75, 22.6, 1.5, 2.9, 'low'), 0.08, TRIM, 0).slab(opening(0.75, 22.8, 1.15, 2.5, 'low'), 0.1, DARK, 0.08);
        for (let k = 0; k < 5; k++) side!.block(0.18, 23.1 + k * 0.45, 1.32, 23.15 + k * 0.45, 0.12, TRIM);
        for (const v of [0.56, 0.94]) side!.block(v - 0.03, 22.8, v + 0.03, 25.3, 0.12, TRIM);
      });
      m.at(cx, cy, i * 45, () => m.faces([[6.35, -0.5], [6.35, 0.5]])[0]!.pilaster(0.5, 21, 25.9, 0.95, 0.14, WHITE));
    }
  });
  m.moulding(drum, [[0.05, 25.9], [0.05, 26.3], [0.14, 26.35], [0.14, 26.55], [0, 26.6]], TRIM);
  cornice(m, drum, 26.75, 27.7, 0.55, TRIM, RED);
  const curve = [[6.5, 27.75], [6.15, 28.35], [5.55, 29.15], [4.85, 29.95], [4.05, 30.75], [3.2, 31.5], [2.45, 32.15], [1.95, 32.65]] as const;
  m.lathe(cx, cy, curve, RED, { sides: 40, roof: true });
  for (let i = 0; i < 4; i++) {
    m.at(cx, cy, i * 90 + 45, () => {
      const [side] = m.faces([[6.05, -0.75], [6.05, 0.75]]);
      side!.slab(opening(0.75, 28.1, 1.5, 1.75, 'round'), 0, TRIM, -1.6);
      side!.slab(opening(0.75, 28.25, 0.95, 1.35, 'round'), 0.03, DARK, 0);
      m.fine(() => {
        for (const v of [0.6, 0.9]) side!.block(v - 0.025, 28.25, v + 0.025, 29.5, 0.05, TRIM);
        for (const z of [28.65, 29.05]) side!.block(0.28, z, 1.22, z + 0.05, 0.05, TRIM);
      });
    });
  }
  m.lathe(cx, cy, [[2.1, 32.55], [2.1, 32.8], [1.75, 32.95], [1.75, 33.2]], TRIM, { sides: 24 });
  const top = circle(cx, cy, 1.6, 8, 22.5);
  m.walls(top, 33.1, 35.4, YELLOW, { cap: RED, stands: false }).forEach((side) => {
    side.window(side.width / 2, 33.45, 0.55, 1.55, { top: 'round', frame: null, panes: [2, 3], bars: TRIM, glass: DARK });
    side.pilaster(0.05, 33.15, 35.2, 0.22, 0.16, TRIM);
  });
  m.fine(() => {
    // Buttresses like scrolls at the corners.
    for (let i = 0; i < 8; i++) m.at(cx, cy, 22.5 + i * 45, () => m.limb([1.95, 0, 33.05], [1.68, 0, 34.1], 0.16, 0.1, TRIM, 8));
  });
  cornice(m, top, 35.35, 35.85, 0.4, TRIM, RED);
  m.lathe(cx, cy, [[1.8, 35.9], [1.55, 36.35], [1.05, 36.75], [0.5, 36.98], [0.18, 37.05], [0.14, 37.3], [0.24, 37.45], [0.1, 37.6]], RED, { sides: 24 });
  topCross(m, cx, cy, 37.5, 2.5, IRON, 90);

  // The round end and a small round chapel at each corner beside it.
  const end = circle(20.4, -0.7, 5.6, 28);
  m.walls(end, 0, 13, YELLOW, { cap: null });
  for (let i = -2; i <= 2; i++) {
    m.at(20.4, -0.7, i * 36, () => {
      const [side] = m.faces([[5.6, -0.8], [5.6, 0.8]]);
      if (i % 2) side!.slab(opening(0.8, 7.6, 1.7, 3, 'low'), 0.06, TRIM, -0.1).slab(opening(0.8, 7.8, 1.3, 2.6, 'low'), 0.08, DARK, 0.06);
      else side!.pilaster(0.8, 0.8, 11.9, 0.95, 0.14, WHITE);
    });
  }
  cornice(m, end, 12.1, 13, 0.5, TRIM);
  m.lathe(20.4, -0.7, [[6, 13], [5.2, 14.2], [3.4, 15.7], [1.4, 16.6], [0.02, 16.9]], RED, { sides: 28, roof: true });
  for (const [x, y] of [[20.4, 10.95], [20.15, -12.05]] as const) {
    const ring = circle(x, y, 2.25, 20);
    m.walls(ring, 0, 9.4, YELLOW, { cap: null });
    m.fine(() => {
      for (let i = 0; i < 6; i++) m.at(x, y, i * 60, () => m.faces([[2.24, -0.3], [2.24, 0.3]])[0]!.slab(rectangle(0.05, 6, 0.55, 7.4), 0.04, DARK, 0));
    });
    cornice(m, ring, 8.8, 9.4, 0.35, TRIM);
    m.lathe(x, y, [[2.5, 9.4], [2.3, 10.2], [1.7, 11.1], [0.8, 11.7], [0.15, 11.95], [0.1, 12.4]], RED, { sides: 20, roof: true });
  }
}

export const VILNIUS_PETER_PAUL: readonly Landmark[] = [
  {
    id: 'vilnius-st-peter-st-paul',
    name: 'Church of St Peter and St Paul',
    localName: 'Šv. apaštalų Petro ir Povilo bažnyčia',
    also: ['Šv. Petro ir Povilo bažnyčia', 'Saints Peter and Paul', 'Church of St. Peter and St. Paul'],
    town: 'Vilnius',
    site: { latitude: 54.6941238, longitude: 25.3062059 },
    placedBy: 'overture',
    axis: 26.2,
    front: 195,
    distance: 48,
    made: '1668 to 1676, the stucco inside until 1704',
    about: 'A Baroque church known for the two thousand white stucco figures inside it.',
    height: { metres: 40, from: 'published', source: 'wikipedia', page: 'https://lt.wikipedia.org/wiki/Vilniaus_%C5%A1v._apa%C5%A1tal%C5%B3_Petro_ir_Povilo_ba%C5%BEny%C4%8Dia' },
    measured: 'the heights of its front and towers, from photos',
    guessed: 'the back and the sides',
    replaces: [{ latitude: 54.6941135, longitude: 25.3061899 }],
    build: peterAndPaul,
  },
];

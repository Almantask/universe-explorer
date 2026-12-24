import { cornice, pediment, topCross } from './classic';
import type { Landmark } from './landmark';
import { circle, CORNICE, grow, opening, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Skin } from './model';

const WHITE = skin(0xe8e5dc, 'plaster');
const STONE = skin(0x989286);
const BLACK = skin(0x3a3d41, 'seams');
const WOOD = skin(0x5a3f2e, 'boards');
const BARS = skin(0x4b4640);
const DARK = skin(0x1d1f21);
const GLASS_ROOF = skin(0x39464c, 'glass');

/** A window in a frame of grey stone, with a small cornice on top if it is a big one. */
function framed(side: Face, u: number, z: number, width: number, height: number): void {
  side.window(u, z, width, height, { frame: STONE, panes: height > 1.6 ? [2, 3] : [2, 2], bars: BARS, depth: 0.32 });
  if (height > 2.2) side.trim(u - width / 2 - 0.42, u + width / 2 + 0.42, profile(CORNICE, 0.28, z + height + 0.3, z + height + 0.62), STONE);
}

/** Three rows of windows: small ones below, the biggest on top. */
function rows(side: Face, spacing: number, from = 0, to = side.width, ground = true): void {
  const count = Math.max(1, Math.round((to - from) / spacing));
  side.row(count, (u) => {
    if (ground) framed(side, u, 1.6, 0.95, 1.3);
    framed(side, u, 6, 1.2, 1.8);
    framed(side, u, 10.9, 1.6, 2.7);
  }, from, to);
}

/** The high ornamental wall on top: small arches between flat pillars, gables with dark tops, and round hollows. */
function attic(m: Model, side: Face, low: number, high: number): void {
  const count = Math.max(1, Math.round(side.width / 3.3));
  const step = side.width / count;
  const middle = low + (high - low) * 0.55;
  side.trim(0, side.width, profile(CORNICE, 0.4, low - 0.55, low), STONE);
  side.trim(-0.1, side.width + 0.1, [[0.42, low], [0.46, low + 0.05], [0, low + 0.45]], BLACK);
  side.row(count, (u) => {
    side.recess(opening(u, low + 0.35, 0.72, middle - low - 0.15, 'round'), 0.35, shaded(WHITE, 0.8), WHITE);
    side.slab(opening(u, low + 0.3, 1.15, middle - low + 0.12, 'round'), 0.1, WHITE, 0, [opening(u, low + 0.34, 0.74, middle - low - 0.12, 'round')]);
    m.fine(() => {
      for (const v of [-1.35, -0.85, 0.85, 1.35]) if (Math.abs(v) < step / 2) side.pilaster(u + v, low + 0.3, middle - 0.1, 0.26, 0.14, WHITE);
    });
    pediment(side, u - 1.12, u + 1.12, middle + 0.35, middle + 1.12, 0.26, 0.12, WHITE, WHITE);
    for (const s of [-1, 1]) {
      const line = [[u + s * 1.2, middle + 0.36], [u, middle + 1.18], [u, middle + 1.28], [u + s * 1.3, middle + 0.4]] as const;
      side.slab(s < 0 ? [...line].reverse() : [...line], 0.34, BLACK, 0);
    }
  });
  side.trim(0, side.width, [[0, middle], [0.12, middle + 0.05], [0.12, middle + 0.18], [0, middle + 0.24]], WHITE);
  m.fine(() => {
    for (let k = 0; k <= count; k++) {
      const u = Math.min(side.width - 0.4, Math.max(0.4, k * step));
      side.slab(circle(u, middle + 0.85, 0.3, 14), 0.1, WHITE, 0, [circle(u, middle + 0.85, 0.19, 14)]);
      side.shape(circle(u, middle + 0.85, 0.2, 14), 0.01, shaded(WHITE, 0.55));
    }
  });
}

/** A row of small blind arches under the edge of a flat roof. */
function arcade(m: Model, side: Face, low: number, high: number): void {
  side.trim(0, side.width, profile(CORNICE, 0.22, low - 0.35, low), STONE);
  m.fine(() => side.row(Math.max(1, Math.round(side.width / 1.7)), (u, k) => {
    side.recess(opening(u, low + 0.25, 1.05, high - low - 0.6, 'round'), 0.14, k % 4 === 1 ? shaded(WHITE, 0.93) : WHITE);
  }));
}

/** An obelisk with a ball on top, at the corner of a roof. */
function obelisk(m: Model, x: number, y: number, z: number, height = 5): void {
  m.box(x - 0.5, y - 0.5, x + 0.5, y + 0.5, z, z + 1.1, WHITE);
  m.moulding(rectangle(x - 0.5, y - 0.5, x + 0.5, y + 0.5), [[0, z + 0.9], [0.12, z + 1], [0.12, z + 1.15], [0, z + 1.2]], WHITE);
  m.loft(rectangle(x - 0.38, y - 0.38, x + 0.38, y + 0.38), z + 1.1, rectangle(x - 0.1, y - 0.1, x + 0.1, y + 0.1), z + height - 0.3, WHITE, { stands: false });
  m.ball(x, y, z + height - 0.14, 0.17, 0.17, 0.17, WHITE, { detail: 8 });
}

/** A white chimney whose dark head has a small roof of its own. */
function chimney(m: Model, x: number, y: number, low: number, high: number, turn = 0): void {
  m.at(x, y, turn, () => {
    const ring = rectangle(-0.65, -0.95, 0.65, 0.95);
    m.box(-0.65, -0.95, 0.65, 0.95, low, high - 1.7, WHITE);
    m.moulding(ring, [[0, high - 1.95], [0.14, high - 1.85], [0.14, high - 1.7], [0, high - 1.65]], WHITE);
    m.box(-0.5, -0.8, 0.5, 0.8, high - 1.7, high - 0.6, DARK);
    m.fine(() => {
      for (const [a, b] of [[-0.55, -0.85], [0.55, -0.85], [0.55, 0.85], [-0.55, 0.85], [-0.55, 0], [0.55, 0]] as const) m.box(a - 0.1, b - 0.1, a + 0.1, b + 0.1, high - 1.7, high - 0.6, WHITE);
    });
    m.gable(-0.75, -1.05, 0.75, 1.05, high - 0.62, high, BLACK, { along: 'y', ends: WHITE, over: 0.08 });
  });
}

/** A roof with four slopes over any outline with four corners, up to a line between two points. */
function hipped(m: Model, [a, b, c, d]: readonly Point[], low: number, p: Point, q: Point, high: number, look: Skin): void {
  const t = { roof: true };
  m.quad([...a!, low], [...b!, low], [...q, high], [...p, high], look, t);
  m.triangle([...b!, low], [...c!, low], [...q, high], look, t);
  m.quad([...c!, low], [...d!, low], [...p, high], [...q, high], look, t);
  m.triangle([...d!, low], [...a!, low], [...p, high], look, t);
}

/** A small window in a roof, with a dark cover. */
function dormer(m: Model, x: number, y: number, z: number, turn: number): void {
  m.at(x, y, turn, () => {
    m.box(-0.6, -0.6, 0.6, 2, z - 0.5, z + 0.75, BLACK);
    m.fine(() => m.box(-0.45, -0.64, 0.45, -0.6, z - 0.1, z + 0.6, DARK));
    m.gable(-0.75, -0.8, 0.75, 2.2, z + 0.7, z + 1.2, BLACK, { along: 'y', ends: BLACK, over: 0.05 });
  });
}

/** The palace round its courtyard: long roofs in the south and west, ornamental walls in the east and at the cathedral. */
function palace(m: Model): void {
  m.glow = 0.7;
  const eaves = 15.6;

  // The southern wing, with two storeys of arches to the courtyard.
  const south: Point[] = [[-36.8, -40.7], [-34.9, -52.6], [-24, -50], [-4.3, -45], [2.8, -43.5], [22, -39.4], [18, -20.7], [-27.1, -30.7], [-32.4, -31.9], [-38, -33]];
  m.walls(south, 0, eaves, WHITE, { cap: null }).forEach((side, i) => {
    if (i === 6) arches(m, side);
    else if (i < 5 && side.width > 6) rows(side, 4.6);
  });
  cornice(m, south, eaves - 0.8, eaves, 0.5, STONE);
  hipped(m, [[-35.6, -53.2], [22.3, -40], [17.8, -20.1], [-38, -32.2]], eaves, [-29, -42.6], [26, -29.4], 22, BLACK);
  // Its two towers on the outer side.
  const stair: Point[] = [[-19.9, -53.6], [-15.8, -52.6], [-17.1, -47], [-21.3, -47.9]];
  m.walls(stair, 0, 14.6, WHITE, { cap: null }).forEach((side, i) => i < 2 && [3.2, 7.4, 11.4].forEach((z) => framed(side, side.width / 2, z, 0.6, 1)));
  cornice(m, stair, 14.1, 14.6, 0.3, STONE);
  m.spire(grow(stair, 0.35), 14.6, 17, BLACK);
  const tower: Point[] = [[-3.4, -48.9], [3.7, -47.3], [2.3, -41.1], [-4.8, -42.7]];
  m.walls(tower, 0, 22.4, WHITE, { cap: null }).forEach((side) => {
    for (const z of [2, 6.3, 10.9, 17.4]) framed(side, side.width / 2, z, 1.2, z > 10 ? 2.3 : 1.6);
    side.trim(0, side.width, profile(CORNICE, 0.25, 15.2, 15.6), STONE);
  });
  cornice(m, tower, 21.8, 22.4, 0.45, STONE);
  m.spire(grow(tower, 0.5), 22.4, 27, BLACK);

  // The western wing.
  const west: Point[] = [[-43.1, -42.1], [-36.8, -40.7], [-32.3, -39.8], [-32.4, -31.9], [-32.6, -8.7], [-44, -6]];
  m.walls(west, 0, eaves, WHITE, { cap: null }).forEach((side, i) => {
    if (i === 3) {
      rows(side, 3.9, 1);
      side.door(6, 0, 1.7, 2.9, WOOD, { top: 'round', frame: STONE });
    } else if (i === 5) rows(side, 4.5);
  });
  cornice(m, west, eaves - 0.8, eaves, 0.5, STONE);
  hipped(m, [[-32.1, -40.3], [-32, -8.4], [-44.5, -5.6], [-43.6, -42.7]], eaves, [-37.9, -36.4], [-38.2, -8], 22, BLACK);

  // The tall block beside the cathedral.
  const north: Point[] = [[-44, -6], [-32.6, -8.7], [-31.6, -5.4], [-29.4, 2.5], [-40.9, 6.1], [-43, -2.2]];
  m.walls(north, 0, 19.6, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (i && side.width > 6) rows(side, 4.3);
    if (i) attic(m, side, 15.8, 19.4);
  });
  cornice(m, north, 19.3, 19.8, 0.45, WHITE, BLACK);
  for (const [x, y] of [[-42.7, -5.3], [-33.2, -7.6], [-30.4, 1.9], [-40.3, 5]] as const) obelisk(m, x, y, 19.6);

  // The eastern wing with its ornamental wall, and the block at its northern end.
  const east: Point[] = [[22, -39.4], [39.5, -35.6], [37.2, -16.8], [35, 2.9], [19.4, 2.9], [14.9, 2.3], [17.4, -17.4], [18, -20.7]];
  m.walls(east, 0, 19.2, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (i < 3) {
      rows(side, 4.4);
      attic(m, side, 15.8, 19.2);
    }
    if (i === 5) loggia(m, side);
    if (i === 6) attic(m, side, 15.8, 19.2);
  });
  cornice(m, east, 19, 19.5, 0.45, WHITE, BLACK);
  hipped(m, [[23, -36.5], [36.7, -33.7], [33.4, 2.3], [18.8, 0.8]], 19.3, [29.4, -28.6], [26.6, -4], 22, BLACK);
  const block: Point[] = [[19.4, 2.9], [39.2, 3.4], [37.6, 16.5], [37.1, 20.9], [17.4, 20.2]];
  m.walls(block, 0, 19.2, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (i === 1) {
      rows(side, 6.4, 1, 13, false);
      for (let k = 0; k < 4; k++) side.recess(rectangle(1.6 + k * 2.6, 1.2, 2.7 + k * 2.6, 3.6), 0.4, shaded(WHITE, 0.72));
    } else if (i > 2) rows(side, 5.2);
    if (i) attic(m, side, 15.8, 19.2);
  });
  cornice(m, block, 19, 19.5, 0.45, WHITE, BLACK);
  for (const [x, y] of [[35.6, 19.1], [19, 18], [37.2, 4.8], [20.6, 3.9]] as const) obelisk(m, x, y, 19.3);
  hipped(m, [[21.5, 5], [35.8, 5], [34.6, 18], [20.2, 17.6]], 19.3, [27.6, 9], [27.2, 13.6], 20.6, BLACK);
  // A turret on corbels, and a buttress beside it.
  const oriel = circle(36.7, -7.5, 2, 8, 22.5);
  m.walls(oriel, 0, 12.4, WHITE, { cap: null }).forEach((side) => [3, 7.5].forEach((z) => framed(side, side.width / 2, z, 0.5, 0.8)));
  cornice(m, oriel, 12, 12.4, 0.25, STONE);
  m.spire(grow(oriel, 0.35), 12.4, 16.2, BLACK);

  domeTower(m);
  northern(m);

  // Chimneys and roof windows, where OpenStreetMap shows them.
  for (const [x, y] of [[-40.2, -17.5], [-40.1, -23.4], [-40.5, -30.2]] as const) chimney(m, x, y, 17.5, 23.5, 96);
  for (const [x, y] of [[-21.7, -40.1], [-12, -37.8], [-3.5, -35.8], [9.4, -32.9], [25, -29.5]] as const) chimney(m, x, y, 18, 24.2, 12);
  for (const [x, y] of [[24.8, -0.6], [26.3, -8.6], [27.3, -22.3]] as const) chimney(m, x, y, 19, 24, 97);
  for (const [x, y] of [[24.5, 8.5], [31.5, 8.7], [24, 15], [31, 15.4]] as const) chimney(m, x, y, 19, 23.4, 5);
  for (const y of [-16.2, -21, -26, -31.2]) dormer(m, -33.6, y, 17.6, 96);
  for (const [x, y] of [[-26.3, -33.4], [-19.8, -31.9], [-10, -29.7], [-0.4, -27.6], [6.4, -26]] as const) dormer(m, x, y, 17.6, 192);
}

/** Two storeys of round arches with stone railings, over a plain ground floor. */
function arches(m: Model, side: Face): void {
  // The dome tower stands before the first 7 metres.
  const [from, to] = [7.6, side.width - 0.6];
  const count = 10;
  const step = (to - from) / count;
  side.row(count, (u, k) => {
    for (const z of [5.4, 10.5]) {
      const back = side.recess(opening(u, z, step - 0.95, 4.35, 'round'), 2.3, shaded(WHITE, 0.92), WHITE);
      if (k % 2) framed(back, u, z + 0.9, 1.05, 1.9);
      side.slab(opening(u, z, step - 0.35, 4.65, 'round'), 0.08, STONE, 0, [opening(u, z + 0.01, step - 0.93, 4.36, 'round')]);
      m.fine(() => {
        const half = (step - 1) / 2;
        side.at(u, z, -0.2, () => {
          m.box(-half, -0.13, half, 0.13, 0, 0.16, STONE);
          m.box(-half, -0.15, half, 0.15, 0.88, 1.03, STONE);
          for (let x = -half + 0.18; x < half; x += 0.3) m.lathe(x, 0, [[0.05, 0.16], [0.1, 0.36], [0.04, 0.6], [0.07, 0.88]], STONE, { sides: 6 });
        });
      });
    }
    if (k === 7) side.door(u, 0, 1.9, 3.3, WOOD, { top: 'round', frame: STONE });
    else if (k % 3 === 1) framed(side, u, 1.4, 0.9, 1.2);
  }, from, to);
  for (let k = 0; k <= count; k++) for (const z of [5.4, 10.5]) side.pilaster(from + k * step, z, z + 4.3, 0.55, 0.16, WHITE);
  for (const z of [4.75, 9.95]) side.trim(from - 0.4, side.width, profile(CORNICE, 0.3, z, z + 0.55), STONE);
}

/** The main entrance, with a stone portal, and wooden balconies between white pillars under a wide roof of wood. */
function loggia(m: Model, side: Face): void {
  const mid = side.width - 6;
  for (const z of [5.4, 10.4]) {
    for (const u of [3, 7]) {
      side.recess(opening(u, z, 2.9, 3.9, 'round'), 2.2, shaded(WHITE, 0.92), WHITE);
      side.at(u, z, 0.35, () => {
        m.box(-1.75, -0.45, 1.75, 0.35, -0.25, 0, WOOD);
        m.fine(() => {
          m.box(-1.75, -0.45, 1.75, -0.33, 0.95, 1.08, WOOD);
          for (let x = -1.65; x < 1.7; x += 0.27) m.lathe(x, -0.39, [[0.05, 0], [0.1, 0.35], [0.05, 0.7], [0.07, 0.95]], WOOD, { sides: 6 });
        });
      });
    }
    framed(side, mid, z + 0.4, 1.5, 2.3);
    framed(side, mid + 3.4, z + 0.4, 1.2, 2);
  }
  side.at(5, 0, 0.9, () => m.box(-5, -1, 5, 1, 15, 15.4, WOOD));
  side.door(mid, 0.6, 2.1, 3.4, WOOD, { top: 'round', frame: STONE });
  for (const s of [-1, 1]) side.pilaster(mid + s * 1.75, 0.6, 4.1, 0.55, 0.35, WHITE, 'leafy');
  side.trim(mid - 2.3, mid + 2.3, profile(CORNICE, 0.55, 4.1, 4.8), WHITE);
  pediment(side, mid - 2.1, mid + 2.1, 4.85, 5.7, 0.35, 0.18, WHITE, WHITE);
  for (let k = 0; k < 4; k++) side.block(mid - 2.4 - k * 0.3, 0, mid + 2.4 + k * 0.3, 0.6 - k * 0.15, 0.9 + k * 0.32, skin(0xa8a196, 'rough'));
}

/** The square tower in the corner of the courtyard, with a dark dome, a lantern and a weather vane. */
function domeTower(m: Model): void {
  const ring: Point[] = [[12.5, -28.6], [22.5, -26.6], [20.5, -16.8], [10.6, -18.8]];
  m.walls(ring, 0, 24.4, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (i < 2) return;
    for (const [k, z] of [2.5, 6, 9.5, 13, 16.5, 20].entries()) framed(side, side.width * (k % 2 ? 0.3 : 0.7), z, 0.55, 0.8);
  });
  cornice(m, ring, 23.6, 24.4, 0.5, STONE, BLACK);
  const [x, y] = [16.6, -22.7];
  m.loft(grow(ring, 0.5), 24.45, grow(ring, -0.7), 25.4, BLACK, { stands: false });
  // A ring of glass below the dome.
  m.lathe(x, y, [[4.5, 25.3], [4.4, 26.3]], GLASS_ROOF, { sides: 32 });
  m.fine(() => {
    for (let i = 0; i < 24; i++) m.at(x, y, i * 15, () => m.box(4.36, -0.05, 4.56, 0.05, 25.3, 26.35, BLACK));
  });
  m.lathe(x, y, [[4.7, 26.3], [4.7, 26.5], [4.45, 26.6], [4.2, 27.4], [3.6, 28.3], [2.7, 28.95], [1.75, 29.3]], BLACK, { sides: 32, roof: true });
  m.lathe(x, y, [[1.75, 29.25], [1.75, 29.55], [1.45, 29.65]], BLACK, { sides: 16 });
  for (let i = 0; i < 8; i++) m.at(x, y, i * 45, () => m.box(1.1, -0.14, 1.4, 0.14, 29.6, 31, BLACK));
  m.lathe(x, y, [[0.85, 29.6], [0.85, 31]], GLASS_ROOF, { sides: 12 });
  m.lathe(x, y, [[1.6, 30.95], [1.6, 31.15], [1.35, 31.3], [1, 31.8], [0.4, 32.15], [0.12, 32.5], [0.08, 33.2]], BLACK, { sides: 16 });
  topCross(m, x, y, 33, 1.6, skin(0xc79a3a, 'gold'), 45);
}

/** The lower wings in the north, with flat roofs behind rows of blind arches, and glass between them. */
function northern(m: Model): void {
  const long: Point[] = [[-40.9, 6.1], [-29.4, 2.5], [-25.7, 17.1], [-22.7, 29.2], [-18.7, 44.5], [-31.1, 47.9]];
  m.walls(long, 0, 13, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (!i) return;
    if (side.width > 6) side.row(Math.round(side.width / 5), (u) => { framed(side, u, 1.6, 1.1, 1.6); framed(side, u, 6, 1.2, 1.9); });
    arcade(m, side, 10, 13);
  });
  cornice(m, long, 12.8, 13.2, 0.3, STONE, BLACK);
  const block: Point[] = [[-22.7, 29.2], [-6.7, 25.5], [9, 21.9], [11.7, 31.7], [8.2, 32.8], [9.5, 36.9], [-8, 41.6], [-18.7, 44.5]];
  m.walls(block, 0, 17.8, WHITE, { cap: BLACK }).forEach((side) => {
    if (side.width > 6) side.row(Math.round(side.width / 5.4), (u) => { framed(side, u, 5, 1, 1.5); framed(side, u, 9.6, 1.1, 1.7); });
    side.trim(0, side.width, [[0, 8.2], [0.16, 8.25], [0.2, 8.45], [0, 8.8]], BLACK);
    arcade(m, side, 14, 17.6);
  });
  cornice(m, block, 17.4, 17.9, 0.4, STONE, BLACK);
  for (const [x, y] of [[-12, 33], [-6, 31.5], [0, 30.2], [5, 27.5], [3.5, 34.5]] as const) chimney(m, x, y, 17.7, 20.6, 105);
  const hall: Point[] = [[11.7, 31.7], [17.4, 49.6], [7.3, 53.1], [-2.7, 56.6], [-8, 41.6], [9.5, 36.9], [8.2, 32.8]];
  m.walls(hall, 0, 7.4, WHITE, { cap: BLACK }).forEach((side, i) => {
    if (i > 3) return;
    side.row(Math.max(1, Math.round(side.width / 6)), (u, k) => (i === 0 && k < 3 ? side.door(u, 0, 1.9, 2.9, DARK, { top: 'round', frame: STONE }) : framed(side, u, 1.8, 0.9, 1.4)));
    arcade(m, side, 4.9, 7.4);
  });
  cornice(m, hall, 7.1, 7.5, 0.3, STONE, BLACK);
  m.at(4.5, 45.5, 17, () => {
    for (const x of [-6, -2, 2, 6]) m.gable(x - 1.5, -5, x + 1.5, 5, 7.45, 8.2, GLASS_ROOF, { along: 'y', ends: BLACK, over: 0 });
  });
  // Glass and stairs at the northern end of the eastern wing.
  const link: Point[] = [[17.4, 20.2], [37.1, 20.9], [36.2, 25.8], [23.3, 27.2], [19, 26.6], [17.4, 28], [15.2, 25.5], [16.7, 24.1]];
  m.walls(link, 0, 6.8, WHITE, { cap: BLACK });
  const lift = rectangle(24.4, 20.7, 28.8, 24.6);
  m.walls(lift, 0, 17.2, GLASS_ROOF, { cap: BLACK });
  m.fine(() => {
    for (const z of [6.9, 9.4, 11.9, 14.4, 16.9]) m.moulding(lift, [[0, z], [0.08, z], [0.08, z + 0.14], [0, z + 0.14]], BLACK);
    for (const [x, y] of [[24.4, 24.6], [26.6, 24.6], [28.8, 24.6], [24.4, 22.6], [28.8, 22.6]] as const) m.box(x - 0.08, y - 0.08, x + 0.08, y + 0.08, 6.8, 17.2, BLACK);
  });
  // The low glass roof over the old walls that were dug up in the courtyard.
  const pit: Point[] = [[-18.6, -28.6], [-0.7, -24.7], [-1.7, -20.1], [-19.7, -24]];
  m.solid(pit, 1.6);
  m.quad([-19.7, -24, 0.3], [-18.6, -28.6, 2.6], [-0.7, -24.7, 2.6], [-1.7, -20.1, 0.3], GLASS_ROOF, { roof: true });
  m.triangle([-19.7, -24, 0.3], [-19.6, -24, -1], [-18.6, -28.6, 2.6], BLACK);
  m.triangle([-1.7, -20.1, 0.3], [-0.7, -24.7, 2.6], [-0.7, -24.7, -1], BLACK);
  m.quad([-19.7, -24, -1], [-19.7, -24, 0.3], [-1.7, -20.1, 0.3], [-1.7, -20.1, -1], BLACK);
}

export const VILNIUS_PALACE: readonly Landmark[] = [
  {
    id: 'vilnius-palace',
    name: 'Palace of the Grand Dukes of Lithuania',
    localName: 'Lietuvos Didžiosios Kunigaikštystės valdovų rūmai',
    also: ['Valdovų rūmai', 'Royal Palace of Lithuania', 'Lower Castle'],
    town: 'Vilnius',
    site: { latitude: 54.6862033, longitude: 25.2890479 },
    placedBy: 'overture',
    axis: 6.1,
    front: 35,
    distance: 85,
    made: 'Built again from 2002 to 2018, after the palace of the 15th to 17th century',
    about: 'The home of the rulers of Lithuania, torn down around 1800 and built again on its old walls. It is now a museum.',
    height: { metres: 34, from: 'published', source: 'openStreetMap', page: 'https://www.openstreetmap.org/way/531988263' },
    measured: 'the heights of its wings, towers, chimneys and obelisks, from OpenStreetMap',
    guessed: 'the south front and where some windows are',
    replaces: [{ latitude: 54.6862033, longitude: 25.2890479 }, { latitude: 54.6860628, longitude: 25.2890479 }],
    build: palace,
  },
];

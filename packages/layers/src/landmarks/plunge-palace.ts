import { cornice, crowned, dentils, doric, pediment, saint, urn } from './classic';
import { corbels, crowSteps } from './gothic';
import { circle, CORNICE, grow, opening, PLINTH, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Skin } from './model';
import { balustrade, GRANITE } from './parts';

const WALL = skin(0xb4b8ba, 'plaster');
const TRIM = skin(0xe3e4e2, 'plaster');
const FOOT = skin(0x6b6f72, 'ashlar');
const ZINC = skin(0x8b9498, 'seams');
const FIGURE = skin(0xdfe0dd);
const BARS = skin(0x4a4038);

/** Flat strips with a hollow middle at the corners of a wall. */
function strips(side: Face, low: number, high: number, width = 0.8): void {
  for (const u of [width / 2, side.width - width / 2]) {
    side.block(u - width / 2, low, u + width / 2, high, 0.12, TRIM);
    side.slab([[u - width * 0.27, low + 0.3], [u + width * 0.27, low + 0.3], [u + width * 0.27, high - 0.3], [u - width * 0.27, high - 0.3]], 0.14, WALL, 0.12);
  }
}

/** The lowest storey of a corner looks as if built of large blocks. */
function blocks(side: Face, low: number, high: number, width = 0.9): void {
  const count = Math.round((high - low) / 0.52);
  const step = (high - low) / count;
  for (const u of [width / 2, side.width - width / 2]) {
    side.block(u - width / 2, low, u + width / 2, high, 0.08, WALL);
    for (let i = 0; i < count; i++) side.block(u - width / 2, low + i * step + 0.03, u + width / 2, low + (i + 1) * step - 0.03, 0.14, TRIM, 0.08);
  }
}

/** The dark foot of the walls, with a ledge and cellar windows, and the ledge between the storeys. */
function foot(side: Face, from = 0, to = side.width, cellar: number[] = []): void {
  side.trim(from, to, profile(PLINTH, 0.16, -2, 1), FOOT, from === 0 && to === side.width);
  side.trim(from, to, profile(CORNICE, 0.14, 6.35, 6.65), TRIM, from === 0 && to === side.width);
  for (const u of cellar) side.block(u - 0.4, 0.3, u + 0.4, 0.75, 0.17, skin(0x23282b));
}

/** Two windows in one surround, for each storey of the long parts. */
function pairs(m: Model, side: Face, u: number): void {
  for (const s of [-1, 1]) {
    side.window(u + s * 0.68, 2.05, 0.95, 2.75, { panes: [2, 3], bars: BARS, reveal: TRIM });
    side.window(u + s * 0.68, 7.65, 0.95, 1.9, { panes: [2, 2], bars: BARS, reveal: TRIM });
    // A round hole over each upper window.
    side.recess(circle(u + s * 0.8, 11.3, 0.17, 12), 0.15, skin(0x2a2d2e));
    side.slab(circle(u + s * 0.8, 11.3, 0.3, 14), 0.05, TRIM, 0, [circle(u + s * 0.8, 11.3, 0.17, 12)]);
  }
  for (const [z, h] of [[2.05, 2.75], [7.65, 1.9]] as const) {
    for (const at of [-1.32, 0, 1.32]) side.block(u + at - (at ? 0.13 : 0.2), z - 0.1, u + at + (at ? 0.13 : 0.2), z + h + 0.15, 0.09, TRIM);
    side.trim(u - 1.5, u + 1.5, [[0, z - 0.3], [0.1, z - 0.26], [0.18, z - 0.14], [0.18, z - 0.06], [0, z]], TRIM);
    side.block(u - 1.45, z + h + 0.1, u + 1.45, z + h + 0.38, 0.1, TRIM);
    m.fine(() => {
      for (const s of [-1, 1]) side.block(u + s * 0.68 - 0.45, z - 0.62, u + s * 0.68 + 0.45, z - 0.34, 0.06, TRIM);
    });
  }
  pediment(side, u - 1.6, u + 1.6, 5.35, 5.95, 0.26, 0.15, TRIM);
  side.trim(u - 1.6, u + 1.6, profile(CORNICE, 0.26, 10, 10.25), TRIM);
}

/** One window with a surround and a small roof, for each storey of the side towards the town. */
function single(side: Face, u: number): void {
  crowned(side, u, 2.05, 1.15, 2.75, TRIM, { panes: [2, 3], bars: BARS });
  crowned(side, u, 7.65, 1.05, 1.9, TRIM, { panes: [2, 2], bars: BARS });
  side.recess(circle(u, 11.3, 0.19, 12), 0.15, skin(0x2a2d2e));
  side.slab(circle(u, 11.3, 0.34, 14), 0.05, TRIM, 0, [circle(u, 11.3, 0.19, 12)]);
}

/** A group of windows for each of the three storeys of a corner tower. `count` is 2 or 3. */
function tower(m: Model, side: Face, count: number): void {
  const u = side.width / 2;
  const step = count === 2 ? 1.35 : 1.3;
  const half = (count * step) / 2 + 0.15;
  const at = (i: number) => u + (i - (count - 1) / 2) * step;
  for (let i = 0; i < count; i++) {
    const blind = count === 3 && i === 1;
    if (blind) side.recess(opening(at(i), 2.5, 0.8, 2.3, 'flat'), 0.1, WALL);
    else side.window(at(i), 2.5, 0.95, 2.3, { panes: [2, 3], bars: BARS, reveal: TRIM });
    if (blind) side.recess(opening(at(i), 7.45, 0.8, 2.05, 'round'), 0.1, WALL);
    else side.window(at(i), 7.45, 0.8, 2.05, { top: 'round', panes: [2, 3], bars: BARS, reveal: TRIM });
    side.slab(opening(at(i), 7.35, 1.2, 2.35, 'round'), 0.08, TRIM, 0, [opening(at(i), 7.45, 0.8, 2.05, 'round')]);
    side.window(at(i), 11.75, 0.85, 1.25, { panes: [2, 2], bars: BARS, reveal: TRIM });
  }
  for (let i = 0; i <= count; i++) {
    const v = u + (i - count / 2) * step;
    side.block(v - 0.16, 2.4, v + 0.16, 5, 0.1, TRIM).block(v - 0.14, 11.65, v + 0.14, 13.15, 0.09, TRIM);
  }
  side.block(u - half, 5, u + half, 5.3, 0.1, TRIM).trim(u - half - 0.1, u + half + 0.1, profile(CORNICE, 0.3, 5.3, 5.65), TRIM);
  side.trim(u - half - 0.1, u + half + 0.1, [[0, 2.15], [0.1, 2.2], [0.2, 2.35], [0.2, 2.45], [0, 2.5]], TRIM);
  side.trim(u - half, u + half, [[0, 7.1], [0.08, 7.13], [0.18, 7.25], [0.18, 7.35], [0, 7.4]], TRIM);
  side.block(u - half - 0.05, 9.95, u + half + 0.05, 10.25, 0.06, TRIM).trim(u - half - 0.15, u + half + 0.15, profile(CORNICE, 0.3, 10.4, 10.75), TRIM);
  side.block(u - half, 13.1, u + half, 13.35, 0.1, TRIM).trim(u - half, u + half, [[0, 11.45], [0.14, 11.55], [0.14, 11.68], [0, 11.72]], TRIM);
  m.fine(() => {
    for (const s of [-1, 1]) {
      side.slab(circle(u + s * (side.width / 2 - 0.4), 9.9, 0.17, 12), 0.18, TRIM, 0.12);
      for (let i = 0; i < count; i++) side.block(at(i) - 0.45, 6.75, at(i) + 0.45, 7.02, 0.05, TRIM);
    }
  });
}

/** A frieze of small blocks under a cornice that sticks out far. */
function eaves(m: Model, ring: Point[], top: number, out: number): void {
  m.fine(() => m.moulding(ring, [[0, top - 1.35], [0.1, top - 1.3], [0.1, top - 1.18], [0, top - 1.14]], TRIM));
  cornice(m, ring, top - 0.55, top, out, TRIM, ZINC);
  m.fine(() => {
    for (const face of m.faces(ring)) {
      dentils(face, top - 0.72, 0.17, out * 0.5, 0.42, TRIM);
      dentils(face, top - 0.32, 0.16, out * 0.88, 0.62, TRIM);
    }
  });
}

/** Mykolas Oginskis' palace: +x looks to the town and -x to the garden. */
export function plungePalace(m: Model): void {
  const [low, high, tall] = [12.2, 15.2, 16.4];
  // The long parts on both sides of the centre.
  const main = m.walls(rectangle(-9.6, -21, 7.15, 21), 0, low, WALL, { cap: null });
  const [town, garden] = [main[1]!, main[3]!];
  for (const [from, to] of [[0.5, 15], [27, 41.5]] as const) {
    foot(town, from, to, [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => from + (to - from) * t));
    town.row(5, (u) => single(town, u), from + 0.2, to - 0.2);
  }
  for (const [from, to] of [[0.5, 13.7], [28.3, 41.5]] as const) {
    foot(garden, from, to, [0.16, 0.36, 0.64, 0.84].map((t) => from + (to - from) * t));
    garden.row(3, (u) => pairs(m, garden, u), from, to);
  }
  eaves(m, rectangle(-9.6, -21, 7.15, 21), low, 0.55);
  m.hip(-9.6, -21, 7.15, 21, low + 0.15, 13.7, ZINC, 0);
  for (const x of [6.9, -9.35]) for (const s of [-1, 1]) {
    m.box(x - 0.2, s > 0 ? 6.2 : -20.6, x + 0.2, s > 0 ? 20.6 : -6.2, low, 12.95, TRIM);
    balustrade(m, [[x, s * 6.6], [x, s * 10.2], [x, s * 13.7], [x, s * 17.2], [x, s * 20.4]], 12.95, 1.05, TRIM, { spacing: 0.36 });
  }

  // A block at each end: two towers of three storeys, and a lower part between them with a balcony.
  for (const [end, x0, x1, y0, y1] of [[-1, -12.1, 10, -29.6, -20.5], [1, -12, 8.5, 20.9, 30.1]] as const) {
    const outer = end < 0 ? 0 : 2;
    const [a, b] = [x0 + 8, x1 - 8];
    const middle = m.walls(rectangle(a, y0, b, y1), 0, 6.65, WALL, { cap: ZINC });
    const porch = middle[outer]!;
    foot(porch);
    porch.door(porch.width / 2, 1, 1.6, 3.4, skin(0x4d3a2c, 'boards'), { top: 'round', frame: TRIM });
    porch.trim(0, porch.width, profile(CORNICE, 0.3, 6.35, 6.65), TRIM);
    porch.at(porch.width / 2, 0, 0, () => {
      for (let i = 0; i < 6; i++) m.box(-1.5, -2.6 + i * 0.32, 1.5, 0, -1, (i + 1) * 0.165, GRANITE);
      for (const s of [-1, 1]) m.box(s * 1.75 - 0.2, -2.7, s * 1.75 + 0.2, 0, 0, 1.3, TRIM);
    });
    const set = 1.6;
    const back = m.walls(end < 0 ? rectangle(a - 0.1, y0 + set, b + 0.1, y1) : rectangle(a - 0.1, y0, b + 0.1, y1 - set), 6.65, low, WALL, { cap: ZINC, stands: false });
    back[outer]!.row(2, (u) => back[outer]!.window(u, 7.2, 1, 2.6, { top: 'round', panes: [2, 3], bars: BARS, frame: TRIM }), 0.5, back[outer]!.width - 0.5);
    back[outer]!.trim(0, back[outer]!.width, profile(CORNICE, 0.5, low - 0.5, low), TRIM);
    const edge = end < 0 ? y0 + 0.15 : y1 - 0.15;
    for (const [y, z] of [[edge, 6.65], [edge - end * set, low]] as const) balustrade(m, [[a + 0.1, y], [b - 0.1, y]], z, 1.05, TRIM, { spacing: 0.36 });
    for (const s of [-1, 1]) {
      const ring = s < 0 ? rectangle(x0, y0, a, y1) : rectangle(b, y0, x1, y1);
      m.walls(ring, 0, high, WALL, { cap: null }).forEach((side, i) => {
        if (i === outer || i === 2 - s) {
          foot(side, 0, side.width, [side.width / 2 - 0.9, side.width / 2 + 0.9]);
          blocks(side, 1, 6.3);
          strips(side, 6.7, 13.7);
          tower(m, side, i === outer || x0 + x1 > 0 ? 3 : 2);
        } else {
          side.block(0, 6.7, 0.8, 13.7, 0.12, TRIM).block(side.width - 0.8, 6.7, side.width, 13.7, 0.12, TRIM);
          side.window(side.width / 2, 12.75, 0.85, 1.1, { panes: [2, 2], bars: BARS, frame: TRIM });
        }
      });
      eaves(m, ring, high, 0.7);
      m.walls(grow(ring, -0.1), high, 15.6, TRIM, { cap: ZINC, stands: false });
      balustrade(m, grow(ring, -0.35), 15.55, 0.95, TRIM, { closed: true, spacing: 0.36 });
      m.fine(() => {
        grow(ring, -0.35).forEach(([x, y], i) => {
          m.box(x - 0.24, y - 0.24, x + 0.24, y + 0.24, 16.5, 16.75, TRIM);
          saint(m, x, y, 16.75, 1.85, FIGURE, [-45, 45, 135, 225][i]!, i % 2 ? 'down' : 'folded', 18);
        });
      });
    }
  }

  // The centre, one storey higher.
  const [y0, y1] = [-7.3, 7];
  const ring = rectangle(-12.1, y0, 7.6, y1);
  const centre = m.walls(ring, 0, tall, WALL, { cap: ZINC });
  const mid = (y1 - y0) / 2;
  for (const i of [1, 3]) {
    foot(centre[i]!);
    blocks(centre[i]!, 1, 6.3, 1.1);
    strips(centre[i]!, 6.7, 14.8, 1.1);
  }
  for (const i of [0, 2]) for (const x of [2.4, 17]) centre[i]!.window(x, 13.3, 0.9, 1.3, { panes: [2, 2], bars: BARS, frame: TRIM });
  eaves(m, ring, tall, 0.75);
  m.walls(grow(ring, -0.1), tall, 16.9, TRIM, { cap: ZINC, stands: false });
  m.hip(-10.5, y0 + 1.6, 6, y1 - 1.6, 16.9, 17.8, ZINC, 0);
  // The garden side: three tall glass doors with round tops, and five round windows over them.
  const lawn = centre[3]!;
  for (const [k, u] of [mid - 3.3, mid, mid + 3.3].entries()) {
    lawn.slab(opening(u, 2.4, 2.5, 4.35, 'round'), 0.12, TRIM, 0, [opening(u, 2.4, 1.8, 3.8, 'round')]);
    lawn.window(u, 2.4, 1.8, 3.8, { top: 'round', panes: [2, 4], bars: BARS, reveal: TRIM });
    if (k) lawn.pilaster(u - 1.65, 2.4, 6.7, 0.32, 0.2, TRIM);
  }
  lawn.block(mid - 5.3, 6.75, mid + 5.3, 7.6, 0.08, TRIM).trim(mid - 5.5, mid + 5.5, profile(CORNICE, 0.42, 7.9, 8.5), TRIM);
  dentils(lawn, 7.72, 0.18, 0.2, 0.4, TRIM, mid - 5.3, mid + 5.3);
  for (let k = -2; k <= 2; k++) {
    const u = mid + k * 2;
    lawn.slab(opening(u, 9.75, 1.55, 2.85, 'round'), 0.1, TRIM, 0, [opening(u, 9.85, 1.05, 2.4, 'round')]);
    lawn.window(u, 9.85, 1.05, 2.4, { top: 'round', panes: [2, 3], bars: BARS, reveal: TRIM });
    lawn.block(u - 0.85, 8.75, u + 0.85, 9.6, 0.06, TRIM);
    m.fine(() => lawn.slab(circle(u, 9.17, 0.26, 14), 0.12, WALL, 0.06));
  }
  lawn.trim(mid - 5.4, mid + 5.4, [[0, 9.58], [0.16, 9.66], [0.16, 9.78], [0, 9.82]], TRIM);
  lawn.trim(mid - 5.4, mid + 5.4, profile(CORNICE, 0.24, 13.7, 14.05), TRIM);
  for (const s of [-1, 1]) lawn.pilaster(mid + s * 5.15, 8.6, 13.7, 0.5, 0.12, TRIM);

  // The town side: three round windows behind a balcony, and five small square ones under the roof.
  const street = centre[1]!;
  for (let k = -1; k <= 1; k++) {
    const u = mid + k * 2.15;
    street.slab(opening(u, 7.5, 1.95, 3.05, 'round'), 0.12, TRIM, 0, [opening(u, 7.5, 1.4, 2.55, 'round')]);
    street.window(u, 7.5, 1.4, 2.55, { top: 'round', panes: [2, 3], bars: BARS, reveal: TRIM });
  }
  for (const k of [-1.5, -0.5, 0.5, 1.5]) street.pilaster(mid + k * 2.15, 7, 9.35, 0.3, 0.12, TRIM);
  street.trim(mid - 3.9, mid + 3.9, profile(CORNICE, 0.32, 10.95, 11.4), TRIM);
  for (let k = -2; k <= 2; k++) street.window(mid + k * 1.55, 12, 0.85, 0.95, { panes: [1, 1], bars: BARS, frame: TRIM, sill: false });
  for (let k = -2.5; k <= 2.5; k++) street.pilaster(mid + k * 1.55, 11.6, 13.5, 0.26, 0.1, TRIM);

  // Parapets with a group of figures over each front.
  for (const [x, turn, crown] of [[-11.85, -90, 18.1], [7.35, 90, 18.3]] as const) {
    m.at(x, (y0 + y1) / 2, turn, () => {
      const half = mid - 0.3;
      m.box(-2.1, -0.15, 2.1, 0.45, 16.9, crown, TRIM);
      m.moulding(rectangle(-2.1, -0.15, 2.1, 0.45), profile(CORNICE, 0.16, crown - 0.25, crown), TRIM);
      m.fine(() => m.faces(rectangle(-2.1, -0.15, 2.1, 0.45))[0]!.slab(circle(2.1, 17.45, 0.36, 18), 0.07, WALL));
      for (const s of [-1, 1]) {
        m.box(s * half - 0.45, -0.15, s * half + 0.45, 0.6, 16.9, 18.05, TRIM);
        m.moulding(rectangle(s * half - 0.45, -0.15, s * half + 0.45, 0.6), profile(CORNICE, 0.1, 17.9, 18.05), TRIM);
        balustrade(m, [[s * 2.1, 0.15], [s * (half - 0.45), 0.15]], 16.9, 0.95, TRIM, { spacing: 0.36 });
        if (turn > 0) urn(m, s * 1.95, 0.15, crown, 1, FIGURE);
      }
      if (turn < 0) eagle(m, crown);
      else group(m, crown);
    });
  }
  for (const y of [y0 + 0.3, y1 - 0.3]) balustrade(m, [[-11.3, y], [6.8, y]], 16.9, 0.95, TRIM, { spacing: 0.36 });

  porchToTown(m);
  stairsToGarden(m);
}

/** An eagle with raised wings between two seated children, on top of the garden front. */
function eagle(m: Model, z: number): void {
  m.sculpt(0.07, 0.04, () => {
    m.ball(0, 0, z + 0.3, 0.75, 0.3, 0.35, FIGURE);
    m.ball(0, 0, z + 1, 0.2, 0.2, 0.36, FIGURE);
    m.ball(0, -0.06, z + 1.42, 0.12, 0.14, 0.13, FIGURE);
    m.limb([0, -0.15, z + 1.43], [0, -0.28, z + 1.38], 0.05, 0.02, FIGURE);
    for (const s of [-1, 1]) {
      m.limb([s * 0.12, 0.05, z + 1.15], [s * 0.6, 0.1, z + 1.5], 0.13, 0.1, FIGURE);
      m.limb([s * 0.6, 0.1, z + 1.5], [s * 1.05, 0.1, z + 1.72], 0.1, 0.03, FIGURE);
      m.limb([s * 0.45, 0.1, z + 1.35], [s * 0.85, 0.1, z + 1.15], 0.1, 0.03, FIGURE);
      m.ball(s * 0.75, -0.05, z + 0.62, 0.17, 0.16, 0.28, FIGURE);
      m.ball(s * 0.75, -0.08, z + 0.98, 0.11, 0.11, 0.13, FIGURE);
      m.limb([s * 0.7, -0.1, z + 0.45], [s * 1.05, -0.2, z + 0.25], 0.08, 0.06, FIGURE);
    }
  });
}

/** A seated goddess who holds up a torch, with two figures lying beside her, on top of the town front. */
function group(m: Model, z: number): void {
  m.sculpt(0.07, 0.04, () => {
    m.box(-1.5, -0.2, 1.5, 0.3, z, z + 0.18, FIGURE);
    m.ball(0, 0, z + 0.55, 0.36, 0.34, 0.42, FIGURE);
    m.limb([0.12, -0.1, z + 0.75], [0.15, -0.35, z + 0.15], 0.14, 0.1, FIGURE);
    m.limb([0, 0.02, z + 0.8], [0, 0, z + 1.4], 0.22, 0.16, FIGURE);
    m.ball(0, -0.02, z + 1.72, 0.12, 0.13, 0.16, FIGURE);
    m.limb([-0.15, 0, z + 1.4], [-0.45, -0.05, z + 1.75], 0.07, 0.05, FIGURE);
    m.limb([-0.45, -0.05, z + 1.75], [-0.62, -0.05, z + 2], 0.05, 0.04, FIGURE);
    m.ball(-0.66, -0.05, z + 2.1, 0.09, 0.09, 0.12, FIGURE);
    for (const s of [-1, 1]) {
      m.limb([s * 0.55, 0, z + 0.55], [s * 0.7, 0, z + 0.9], 0.2, 0.15, FIGURE);
      m.ball(s * 0.72, -0.03, z + 1.15, 0.11, 0.12, 0.14, FIGURE);
      m.limb([s * 0.6, -0.05, z + 0.4], [s * 1.45, -0.1, z + 0.28], 0.17, 0.08, FIGURE);
      m.limb([s * 0.85, 0, z + 0.85], [s * 1.1, -0.05, z + 0.5], 0.06, 0.05, FIGURE);
    }
  });
}

/** Two round columns between square pillars carry the balcony over the drive. */
function porchToTown(m: Model): void {
  const [y0, y1, front] = [-6, 5.8, 15.2];
  for (const y of [y0 + 0.65, y1 - 0.65]) {
    for (const x of [front - 0.65, 8.4]) {
      const pillar = rectangle(x - 0.55, y - 0.55, x + 0.55, y + 0.55);
      m.walls(pillar, 0, 5.75, TRIM).forEach((side) => side.trim(0, 1.1, profile(PLINTH, 0.08, -1, 0.7), TRIM, true));
      m.moulding(pillar, profile(CORNICE, 0.16, 5.4, 5.75), TRIM);
    }
  }
  for (const y of [-2.05, 1.85]) {
    doric(m, front - 0.65, y, 0.45, 5.75, 0.36, TRIM);
    m.solid(circle(front - 0.65, y, 0.42, 8), 5.75);
  }
  const roof = rectangle(7.2, y0, front, y1);
  m.walls(roof, 5.75, 6.95, TRIM, { cap: ZINC, stands: false });
  m.flat([...roof].reverse(), 5.75, WALL);
  m.quad([7.2, y1, 5.74], [front, y1, 5.74], [front, y0, 5.74], [7.2, y0, 5.74], WALL);
  m.moulding(roof, [[0, 6.05], [0.08, 6.1], [0.08, 6.18], [0, 6.2]], TRIM);
  cornice(m, roof, 6.55, 6.95, 0.4, TRIM, ZINC);
  m.fine(() => m.faces(roof).slice(0, 3).forEach((face) => dentils(face, 6.42, 0.15, 0.2, 0.36, TRIM)));
  balustrade(m, [[7.6, y0 + 0.25], [front - 0.25, y0 + 0.25], [front - 0.25, -2.05], [front - 0.25, 1.85], [front - 0.25, y1 - 0.25], [7.6, y1 - 0.25]], 6.95, 1.05, TRIM, { spacing: 0.36 });
  for (let i = 0; i < 3; i++) m.box(7.4, y0 + 1.4 + i * 0.1, front + 0.6 - i * 0.35, y1 - 1.4 - i * 0.1, -1, 0.15 * (i + 1), GRANITE);
  // The doors stand in the wall behind.
  const wall = m.faces([[7.62, y0], [7.62, y1]])[0]!;
  const u = (y1 - y0) / 2;
  wall.window(u, 0.5, 1.9, 4.2, { frame: TRIM, glass: skin(0x3a2a20, 'boards'), panes: [2, 4], bars: skin(0x5a4330), sill: false });
  for (const s of [-1, 1]) wall.window(u + s * 3.2, 1.9, 1.35, 2.9, { frame: TRIM, panes: [2, 3], bars: BARS });
}

/** Two curved flights of steps go down from the terrace to the garden. */
function stairsToGarden(m: Model): void {
  const stone = skin(0x9a9c9c, 'ashlar');
  const middle = -0.15;
  const high = 2.4;
  const plan: Point[] = [[-12.05, middle + 5.4], [-13.9, middle + 5.4], [-15.4, middle + 2.4], [-15.9, middle], [-15.4, middle - 2.4], [-13.9, middle - 5.4], [-12.05, middle - 5.4]];
  m.walls(plan, 0, high, stone, { cap: GRANITE });
  m.moulding(plan, [[0, high - 0.2], [0.1, high - 0.15], [0.1, high], [0, high + 0.02]], TRIM, { closed: false });
  balustrade(m, [[-15.25, middle + 2.4], [-15.72, middle], [-15.25, middle - 2.4]], high, 1, TRIM, { spacing: 0.3 });
  for (const s of [-1, 1]) {
    balustrade(m, [[-12.3, middle + s * 5.2], [-13.75, middle + s * 5.2]], high, 1, TRIM, { spacing: 0.3 });
    const steps = 13;
    // Each step is a slice of a quarter circle round the corner of the terrace.
    const on = (t: number, r: number): Point => {
      const angle = (0.06 + t * 0.94) * (Math.PI / 2);
      return [-13.9 - Math.sin(angle) * r + 0.3, middle + s * (5.4 - 3 + 0.1 + 2.9 * Math.cos(angle) * (r / 3))];
    };
    for (let i = 0; i < steps; i++) {
      const [a, b, c, d] = [on(i / steps, 1.9), on((i + 1) / steps, 1.9), on((i + 1) / steps, 3.9), on(i / steps, 3.9)];
      const top = high * (1 - (i + 1) / (steps + 1));
      const tread: Point[] = s > 0 ? [a, d, c, b] : [a, b, c, d];
      m.walls(tread, 0, top, GRANITE, { stands: false });
    }
    m.fine(() => {
      for (const r of [1.95, 3.85]) {
        for (let i = 0; i < steps; i++) {
          const [p, q] = [on(i / steps, r), on((i + 1) / steps, r)];
          const [z0, z1] = [high * (1 - i / (steps + 1)), high * (1 - (i + 1) / (steps + 1))];
          m.limb([...p, z0 + 0.85], [...q, z1 + 0.85], 0.09, 0.09, TRIM, 6);
          m.lathe(...on((i + 0.5) / steps, r), [[0.09, z1], [0.05, z1 + 0.1], [0.1, z1 + 0.32], [0.05, z1 + 0.68], [0.08, z1 + 0.88]], TRIM, { sides: 6 });
        }
        const [x, y] = on(1.03, r);
        m.box(x - 0.22, y - 0.22, x + 0.22, y + 0.22, 0, 1.15, TRIM);
      }
    });
  }
}

const BRICK = skin(0xb0674f, 'brick');
const LINING = skin(0xe8e3d8, 'plaster');
const LEAD = skin(0x6f7274, 'seams');

/** White-lined arches that carry a parapet with teeth. `top` is where the teeth end. */
function crown(m: Model, side: Face, top: number, out: number, { pitch = 0.52, tooth = 0.45, cap = LEAD }: { pitch?: number; tooth?: number; cap?: Skin } = {}): void {
  const [low, high] = [top - tooth - 1.05, top - tooth];
  corbels(m, side, low, high, pitch, out, BRICK, { open: 0.58, tall: 0.62, lining: LINING });
  m.fine(() => side.block(0, low - 0.14, side.width, low - 0.04, 0.05, shaded(BRICK, 0.85)));
  side.teeth(high, top, pitch * 0.62, pitch * 0.38, out, BRICK, out - 0.35);
  m.fine(() => side.teeth(top, top + 0.05, pitch * 0.68, pitch * 0.32, out + 0.03, cap, out - 0.38));
  // The back of the parapet, and its floor.
  side.block(0, high - 0.02, side.width, high, out, BRICK, -0.1);
}

/** A clock with a black face and white numerals. */
function clock(m: Model, side: Face, z: number, half: number): void {
  const u = side.width / 2;
  const [black, white] = [skin(0x161616), skin(0xe9e7e0)];
  side.slab([[u - half - 0.09, z - half - 0.09], [u + half + 0.09, z - half - 0.09], [u + half + 0.09, z + half + 0.09], [u - half - 0.09, z + half + 0.09]], 0.06, shaded(BRICK, 0.8));
  side.slab([[u - half, z - half], [u + half, z - half], [u + half, z + half], [u - half, z + half]], 0.09, black, 0.06);
  const r = half * 0.92;
  m.fine(() => {
    for (const [a, b] of [[1, 0.96], [0.6, 0.57]] as const) side.slab(circle(u, z, r * a, 32), 0.11, white, 0.09, [circle(u, z, r * b, 32)]);
    // How many strokes each numeral has.
    [2, 1, 2, 3, 3, 1, 2, 3, 4, 3, 1, 2].forEach((count, hour) => {
      const angle = (hour / 12) * 2 * Math.PI;
      for (let k = 0; k < count; k++) {
        const turn = angle + (k - (count - 1) / 2) * 0.12;
        const [s, c] = [Math.sin(turn), Math.cos(turn)];
        const p = (rr: number, w: number): Point => [u + s * r * rr + c * w, z + c * r * rr - s * w];
        side.shape([p(0.66, -0.014), p(0.66, 0.014), p(0.92, 0.014), p(0.92, -0.014)].reverse(), 0.112, white);
      }
    });
    for (const [angle, long, wide] of [[0.62, 0.8, 0.022], [3.6, 0.5, 0.03]] as const) {
      const [s, c] = [Math.sin(angle), Math.cos(angle)];
      const p = (rr: number, w: number): Point => [u + s * r * rr + c * w, z + c * r * rr - s * w];
      side.shape([p(-0.12, -wide), p(-0.12, wide), p(long, wide * 0.4), p(long, -wide * 0.4)].reverse(), 0.125, white);
    }
  });
}

/** The old orangery with its clock tower, now the library. */
export function plungeClockTower(m: Model): void {
  const white = skin(0xe6e4dc);
  const plinth = skin(0x8d877e, 'boulders');
  /** A tall window with white bars, under a flat arch of brick. */
  const window = (side: Face, u: number, z: number, w: number, h: number, crest = false) => {
    side.window(u, z, w, h, { panes: [2, 4], bars: white, depth: 0.25 });
    side.trim(u - w / 2 - 0.12, u + w / 2 + 0.12, [[0, z - 0.12], [0.1, z - 0.08], [0.1, z], [0, z + 0.02]], LINING);
    side.slab([[u - w / 2 - 0.05, z + h], [u + w / 2 + 0.05, z + h], [u + w / 2 + 0.16, z + h + 0.3], [u - w / 2 - 0.16, z + h + 0.3]], 0.03, shaded(BRICK, 1.12));
    if (crest) pediment(side, u - w / 2 - 0.35, u + w / 2 + 0.35, z + h + 0.55, z + h + 0.95, 0.2, 0.12, BRICK);
    else m.fine(() => side.trim(u - w / 2 - 0.3, u + w / 2 + 0.3, profile(CORNICE, 0.16, z + h + 0.42, z + h + 0.58), BRICK));
  };
  const body = m.walls(rectangle(-7.4, -5.4, 7.4, 5.4), 0, 7.55, BRICK, { cap: LEAD });
  body.forEach((side, i) => {
    side.trim(0, side.width, profile(PLINTH, 0.1, -2, 0.6), plinth, true);
    const count = i % 2 ? 3 : 5;
    side.row(count, (u, k) => {
      if (i === 2 && k === 2) side.door(u, 0.15, 1.5, 3.1, skin(0x5b3b27, 'boards'), { frame: LINING });
      else window(side, u, 1.2, 1.1, 2.7, k % 2 === 0);
      // A round hole over every window.
      side.recess(circle(u, 5.55, 0.33, 18), 0.3, skin(0x1f1d1c));
      side.slab(circle(u, 5.55, 0.48, 18), 0.03, shaded(BRICK, 1.12), 0, [circle(u, 5.55, 0.33, 18)]);
      if (k) side.block(u - side.width / count / 2 - 0.3, 0.6, u - side.width / count / 2 + 0.3, 6.3, 0.08, BRICK);
    });
    crown(m, side, 8, 0.28);
  });
  // The tower stands nearer to the corner by the old hothouse.
  const [x, y] = [-1.45, 0.85];
  const square = (half: number) => rectangle(x - half, y - half, x + half, y + half);
  m.solid(square(1.35), 15);
  const low = m.walls(square(1.35), 7.5, 11.3, BRICK, { cap: BRICK, stands: false });
  low.forEach((side) => {
    for (const u of [0.72, 1.98]) {
      side.slab(opening(u, 10.15, 0.86, 0.62, 'round'), 0.05, LINING);
      side.slab(opening(u, 10.15, 0.7, 0.5, 'round'), 0.08, BRICK, 0.05);
      side.slab(opening(u, 10.15, 0.46, 0.34, 'round'), 0.1, LINING, 0.08);
      side.trim(u - 0.5, u + 0.5, [[0, 10.02], [0.12, 10.06], [0.12, 10.14], [0, 10.16]], BRICK);
    }
  });
  m.walls(square(1.27), 11.3, 14.6, BRICK, { cap: null, stands: false }).forEach((side) => {
    clock(m, side, 12.6, 0.5);
    // The lower crown is a higher parapet, with small square holes.
    corbels(m, side, 13.35, 14.15, 0.62, 0.24, BRICK, { open: 0.62, tall: 0.6, lining: LINING });
    side.block(-0.24, 14.15, side.width + 0.24, 15.15, 0.24, BRICK);
    for (const u of [0.1, 0.87, 1.64, 2.41]) side.block(u - 0.09, 14.45, u + 0.09, 14.66, 0.25, skin(0x1f1d1c));
    side.outside(0.24).teeth(15.15, 15.5, 0.42, 0.3, 0, BRICK, -0.3);
  });
  m.flat(square(1.5), 15.1, LEAD);
  m.walls(square(1.12), 14.4, 17.3, BRICK, { cap: LEAD, stands: false }).forEach((side) => {
    side.window(1.12, 15.35, 0.62, 1.15, { top: 'round', glass: skin(0x191817), panes: [1, 1], depth: 0.5 });
    corbels(m, side, 16.7, 17.55, 0.33, 0.24, BRICK, { open: 0.6, tall: 0.55, lining: LINING });
    side.outside(0.24).teeth(17.55, 18, 0.24, 0.1, 0.02, LINING, -0.25);
  });
  m.limb([x, y, 17.3], [x, y, 21], 0.045, 0.03, LEAD);
  m.box(x + 2.6, y - 0.4, x + 3.4, y + 0.4, 7.5, 9.6, BRICK);
  m.moulding(rectangle(x + 2.6, y - 0.4, x + 3.4, y + 0.4), [[0, 9.45], [0.16, 9.55], [0.16, 9.65], [0, 9.68]], LINING);

  // The long hothouse has brick walls with large white windows and a glass roof, and ends in a cross wing.
  const wings = [
    { ring: rectangle(-10, -2.5, -7.4, 4.7), counts: [1, 0, 1, 0] },
    { ring: rectangle(-49.5, -2.9, -10, 4.9), counts: [13, 0, 13, 0] },
    { ring: rectangle(-58, -3.1, -49.5, 18.4), counts: [3, 7, 3, 7] },
  ];
  wings.forEach(({ ring, counts }, k) => {
    m.walls(ring, 0, 4.95, BRICK, { cap: LEAD }).forEach((side, i) => {
      side.trim(0, side.width, profile(PLINTH, 0.1, -2, 0.5), plinth, true);
      if (counts[i]) side.row(counts[i]!, (u) => window(side, u, 0.85, k === 1 ? 1.7 : 1.15, 2.35));
      crown(m, side, 5.4, 0.26);
    });
  });
  const glass = skin(0x93a7ad, 'seams');
  m.gable(-49, -2.2, -10.4, 4.2, 5, 6.7, glass, { along: 'x', ends: glass, over: 0 });
  m.hip(-57.4, -2.5, -50.1, 17.8, 5, 6.4, LEAD, 0);
}

/** The stables: a long low building with a wide gable in the middle and a smaller one at each end, on both long sides. */
export function plungeStables(m: Model): void {
  const brick = skin(0xa65c44, 'brick');
  const dark = shaded(brick, 0.8);
  const slate = skin(0x8d9092, 'seams');
  const stone = skin(0xb9ac98, 'plaster');
  const white = skin(0xe2dfd5);
  const plinth = skin(0x8d877e, 'boulders');
  /** Two narrow windows side by side under one ledge. */
  const pair = (side: Face, u: number, z: number, h: number, w = 0.72, gap = 1.25) => {
    for (const s of [-1, 1]) {
      side.window(u + (s * gap) / 2, z, w, h, { panes: [2, 4], bars: white, depth: 0.24 });
      side.trim(u + (s * gap) / 2 - w / 2 - 0.1, u + (s * gap) / 2 + w / 2 + 0.1, [[0, z - 0.14], [0.12, z - 0.09], [0.12, z], [0, z + 0.02]], stone);
    }
    const half = gap / 2 + w / 2 + 0.28;
    side.trim(u - half, u + half, profile(CORNICE, 0.16, z + h + 0.18, z + h + 0.36), dark);
    m.fine(() => {
      for (const s of [-1, 1]) side.block(u + s * half - 0.09, z + h - 0.12, u + s * half + 0.09, z + h + 0.2, 0.12, dark);
    });
  };
  /** A frieze of upright bricks and little hanging arches under the roof. */
  const frieze = (side: Face, top: number, from = 0, to = side.width) => {
    corbels(m, side, top - 1.7, top - 1.25, 0.42, 0.1, brick, { from, to, open: 0.72, tall: 0.3 });
    m.fine(() => side.row(Math.round((to - from) / 0.42), (u) => side.block(u - 0.07, top - 1.15, u + 0.07, top - 0.35, 0.08, brick), from, to));
    side.trim(from, to, profile(CORNICE, 0.22, top - 0.32, top), dark);
  };
  const [eaves, ridge] = [6.8, 11.2];
  // The low parts between the gables, seen from the front and from the yard.
  for (const [x0, x1] of [[-28.9, -11.9], [10.3, 27.9]] as const) {
    m.walls(rectangle(x0, -17.2, x1, 3), 0, eaves, brick, { cap: null }).forEach((side, i) => {
      if (i % 2) return;
      side.trim(0, side.width, profile(PLINTH, 0.12, -2, 0.55), plinth);
      frieze(side, eaves);
      const first = i ? 4.2 : 1.9;
      for (let k = 0; k < 4; k++) pair(side, first + k * 3.2, 2.1, 1.9);
      const door = i ? 1.5 : side.width - 1.5;
      side.door(door, 0.2, 1.3, 2.7, skin(0x4b3c33, 'boards'), { depth: 0.25 });
      side.trim(door - 1.1, door + 1.1, profile(CORNICE, 0.16, 3.6, 3.8), dark);
    });
    m.gable(x0, -17.2, x1, 3, eaves, ridge, slate, { along: 'x', ends: null, over: 0.35 });
  }
  for (const x of [-20, 19]) {
    m.box(x - 1, -7.6, x + 1, -6.9, ridge - 0.6, 11.9, brick);
    m.fine(() => m.moulding(rectangle(x - 1, -7.6, x + 1, -6.9), [[0, 11.7], [0.08, 11.76], [0.08, 11.9], [0, 11.95]], dark));
  }
  const rear = m.walls(rectangle(-10.4, 2.6, 9.5, 23), 0, eaves, brick, { cap: null });
  rear.forEach((side, i) => {
    if (!i) return;
    side.trim(0, side.width, profile(PLINTH, 0.12, -2, 0.55), plinth, true);
    frieze(side, eaves);
    if (i === 2) side.door(side.width / 2, 0, 3, 3.7, skin(0x4b3c33, 'boards'), { top: 'low' });
    side.row(4, (u, k) => (i !== 2 || k === 0 || k === 3) && pair(side, u, 2.1, 1.9));
  });
  m.gable(-10.4, -7, 9.5, 23, eaves, ridge, slate, { along: 'y', ends: brick, over: 0.35 });
  for (const [x0, x1] of [[-44.5, -39.7], [38.3, 42.2]] as const) {
    const room = rectangle(x0, -12, x1, -2.5);
    m.walls(room, 0, 4.4, brick, { cap: null }).forEach((side, i) => i !== (x0 < 0 ? 1 : 3) && pair(side, side.width / 2, 1.5, 1.7));
    cornice(m, room, 4.1, 4.4, 0.2, dark);
    m.hip(x0, -12, x1, -2.5, 4.4, 5.9, slate);
  }
  /** A gable wall that stands up over the roof, with small turrets at its corners and on its slopes. */
  const gabled = (x: number, half: number, y0: number, y1: number, foot: number, peak: number, turrets: number[], steps: number) => {
    const ring = rectangle(x - half, y0, x + half, y1);
    m.solid(ring, foot);
    const sides = [0, 2].map((i) => {
      const [a, b] = i ? [ring[2]!, ring[3]!] : [ring[0]!, ring[1]!];
      const side = m.wall(a, b, [[0, -2], [2 * half, -2], [2 * half, foot], [half, peak], [0, foot]], brick);
      side.trim(0, 2 * half, profile(PLINTH, 0.12, -2, 0.55), plinth);
      const y = i ? y1 - 0.45 : y0;
      crowSteps(m, x, y, y + 0.45, half, foot, peak, steps, 0.42, brick, stone);
      // Slender piers hang on the gable and end in turrets.
      for (const at of turrets) {
        const z = foot + (peak - foot) * (1 - Math.abs(at) / half);
        const corner = Math.abs(at) > half - 0.6;
        const [w, top] = [corner ? 0.5 : 0.36, corner ? foot + 1.7 : z + 1.7];
        const u = half + (i ? -at : at);
        side.block(u - w, corner ? 0.6 : z - 4.6, u + w, z, 0.26, brick);
        if (!corner) side.trim(u - w, u + w, [[0, z - 5.1], [0.12, z - 4.9], [0.26, z - 4.6], [0, z - 4.6]], stone);
        m.box(x + at - w, y - (i ? 0 : 0.26), x + at + w, y + 0.45 + (i ? 0.26 : 0), z - 0.3, top, brick);
        m.fine(() => {
          const head = rectangle(x + at - w, y - (i ? 0 : 0.26), x + at + w, y + 0.45 + (i ? 0.26 : 0));
          m.moulding(head, [[0, top - 0.75], [0.09, top - 0.65], [0.09, top - 0.5], [0, top - 0.45]], stone);
          m.moulding(head, [[0, top - 0.2], [0.12, top - 0.1], [0.12, top + 0.06], [-0.3, top + 0.12]], stone);
        });
      }
      return side;
    });
    for (const i of [1, 3]) m.wall(ring[i]!, ring[(i + 1) % 4]!, [[0, -2], [y1 - y0, -2], [y1 - y0, foot], [0, foot]], brick).trim(0, y1 - y0, profile(PLINTH, 0.12, -2, 0.55), plinth);
    m.gable(x - half, y0 + 0.4, x + half, y1 - 0.4, foot - 0.4, peak - 0.35, slate, { along: 'y', ends: null, over: 0 });
    return sides;
  };
  const middle = gabled(-0.8, 11.1, -19.8, 4, 10, 15.5, [-10.6, -4.3, 0, 4.3, 10.6], 26);
  for (const [i, side] of middle.entries()) {
    const u = 11.1;
    for (const s of [-1, 1]) {
      pair(side, u + s * 6.6, 2.7, 2.2, 0.85, 1.45);
      side.recess(circle(u + s * 6.6, 7.9, 0.55, 20), 0.25, skin(0x22282c, 'glass'));
      side.slab(circle(u + s * 6.6, 7.9, 0.8, 20), 0.07, dark, 0, [circle(u + s * 6.6, 7.9, 0.55, 20)]);
      m.fine(() => {
        for (const angle of [0, 60, 120]) {
          const [c, t] = [Math.cos((angle * Math.PI) / 180) * 0.55, Math.sin((angle * Math.PI) / 180) * 0.55];
          m.limb(side.point(u + s * 6.6 - c, 7.9 - t, -0.16), side.point(u + s * 6.6 + c, 7.9 + t, -0.16), 0.03, 0.03, white, 4);
        }
      });
    }
    for (const [at, w, z, h] of [[-1.45, 0.75, 6.9, 1.9], [0, 1.3, 6.9, 2.3], [1.45, 0.75, 6.9, 1.9]] as const) side.window(u + at, z, w, h, { panes: [2, 4], bars: white, depth: 0.24 });
    side.trim(u - 2.2, u + 2.2, profile(CORNICE, 0.18, 9.45, 9.7), dark);
    if (i) side.door(u, 0, 3, 3.7, skin(0x4b3c33, 'boards'), { top: 'low' });
  }
  // The gateway stands out in front, with a balcony on it.
  const porch = m.walls(rectangle(-4.2, -21.6, 2.5, -19.7), 0, 6.1, brick, { cap: LEAD });
  porch[0]!.door(3.35, 0, 3.1, 3.7, skin(0x4b3c33, 'boards'), { top: 'low', depth: 0.6 });
  porch[0]!.trim(0, 6.7, profile(CORNICE, 0.3, 4.6, 5.1), stone);
  for (const u of [0.45, 6.25]) porch[0]!.block(u - 0.45, 0, u + 0.45, 4.6, 0.2, brick);
  cornice(m, rectangle(-4.2, -21.6, 2.5, -19.7), 5.7, 6.1, 0.22, stone);
  balustrade(m, [[-3.95, -19.9], [-3.95, -21.4], [2.25, -21.4], [2.25, -19.9]], 6.1, 0.85, stone, { spacing: 0.32 });
  for (const [x, half] of [[-34.2, 5.3], [33.15, 5.25]] as const) {
    for (const side of gabled(x, half, -18.4 + (x > 0 ? 1.1 : 0), 4.95, 8.8, 12, [-half + 0.5, 0, half - 0.5], 12)) {
      for (const s of [-1, 1]) {
        pair(side, half + s * 2.6, 2.1, 2.1);
        side.window(half + s * 2.6, 5.7, 0.75, 1.2, { panes: [2, 3], bars: white });
        for (const t of [-1, 1]) side.recess([[half + s * 2.6 + t * 0.85 - 0.2, 5.75], [half + s * 2.6 + t * 0.85 + 0.2, 5.75], [half + s * 2.6 + t * 0.85 + 0.2, 6.75], [half + s * 2.6 + t * 0.85 - 0.2, 6.75]], 0.12, stone);
        side.trim(half + s * 2.6 - 1.35, half + s * 2.6 + 1.35, profile(CORNICE, 0.14, 7.05, 7.22), dark);
      }
    }
  }
}

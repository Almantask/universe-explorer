import { cornice, dentils, dome, doric, lantern, niche, pediment, regular, saint, topCross, triglyphs, urn } from './classic';
import type { Landmark } from './landmark';
import { CORNICE, profile, rectangle, shaded, skin, type Face, type Model, type Skin } from './model';
import { GOLD } from './parts';

const WHITE = skin(0xe8e5dc, 'plaster');
const TRIM = skin(0xefede6);
const CREAM = skin(0xdcd5c2, 'plaster');
const ROOF = skin(0x55574f, 'seams');
const DOME = skin(0x5f6259, 'seams');
const DARK_BARS = skin(0x37332f);

/** The cathedral, with its front to the west. The middle of its front is a little south of the origin. */
function cathedral(m: Model): void {
  const mid = -0.35;
  const [eaves, ridge] = [21.6, 27.4];
  m.glow = 0.75;
  // A low step all round.
  m.walls([[-37.6, -17.6], [-27.9, -17.6], [-27.9, -26.7], [19.6, -26.7], [19.6, -30.6], [37.3, -30.6], [37.3, 30.5], [19.3, 30.5], [19.3, 26.6], [-28.1, 26.6], [-28.1, 17], [-37.6, 17]], 0, 0.35, skin(0xa39c92, 'ashlar'), { stands: false });

  // The colonnades on both sides, and the closed blocks in front of them.
  for (const s of [-1, 1] as const) {
    const y = (v: number) => mid + s * v;
    const rect = (x0: number, v0: number, x1: number, v1: number) => rectangle(x0, Math.min(y(v0), y(v1)), x1, Math.max(y(v0), y(v1)));
    /** The side that looks away from the church. */
    const outer = s < 0 ? 0 : 2;
    const block = rect(-27.4, 16, -12.6, 25.6);
    m.walls(block, 0, 16.4, WHITE, { cap: ROOF }).forEach((side, i) => {
      if (i === outer) {
        for (const u of [0.7, 4.3, 7.4, 10.5, 14.1]) side.pilaster(u, 0.9, 11.4, 1.15, 0.22, TRIM);
        for (const u of [2.5, 5.85, 8.95, 12.3]) side.recess([[u - 1, 1.6], [u + 1, 1.6], [u + 1, 10.4], [u - 1, 10.4]], 0.12, CREAM);
      } else if (i === 3) {
        for (const u of [0.65, side.width - 0.65]) side.pilaster(u, 0.9, 11.4, 1.1, 0.22, TRIM);
        const u = side.width / 2;
        niche(m, side, u, 2.3, 1.9, 4.6, WHITE, skin(0xf0eee8));
        side.block(u - 1.5, 1.7, u - 1.15, 7.2, 0.2, TRIM).block(u + 1.15, 1.7, u + 1.5, 7.2, 0.2, TRIM).block(u - 1.7, 1.45, u + 1.7, 1.8, 0.35, TRIM).block(u - 1.7, 7.2, u + 1.7, 7.6, 0.3, TRIM);
        pediment(side, u - 1.95, u + 1.95, 7.75, 8.95, 0.42, 0.24, TRIM, WHITE);
      }
    });
    const wall = rect(-12.6, 16, 20, 20.4);
    m.walls(wall, 0, 16.4, CREAM, { cap: ROOF }).forEach((side, i) => {
      if (i !== outer) return;
      for (let k = 0; k < 7; k++) {
        const u = s < 0 ? 0.75 + k * 5.35 : side.width - 0.75 - k * 5.35;
        side.window(u, 6.6, 1.35, 4, { frame: TRIM, panes: [2, 5], bars: DARK_BARS });
        if (k % 6) niche(m, side, u, 1.5, 1.5, 3.4, CREAM, skin(0xf0eee8));
      }
    });
    for (let k = 0; k < 6; k++) {
      const x = -9.4 + k * 5.35;
      m.solid(rect(x - 1.2, 22.2, x + 1.2, 24.6), 11.4);
      m.box(x - 1.3, y(23.4) - 1.3, x + 1.3, y(23.4) + 1.3, 0, 1.15, TRIM);
      doric(m, x, y(23.4), 1.15, 11.4, 0.98, TRIM);
    }
    // The entablature over them: a beam, a frieze, a cornice and a parapet.
    const beam = rect(-12.6, 20.4, 20, 25.4);
    m.walls(beam, 11.4, 16.4, WHITE, { cap: ROOF, stands: false });
    m.quad([-12.6, beam[2]![1], 11.4], [20, beam[2]![1], 11.4], [20, beam[0]![1], 11.4], [-12.6, beam[0]![1], 11.4], CREAM);
    const whole = rect(-27.4, 16, 20, 25.5);
    m.moulding(whole, [[0.06, 11.4], [0.06, 12.1], [0.16, 12.15], [0.16, 12.35], [0.04, 12.4]], TRIM);
    m.moulding(whole, profile(CORNICE, 0.85, 13.5, 14.4), TRIM);
    m.moulding(whole, [[0.1, 16.1], [0.22, 16.15], [0.22, 16.4], [-0.3, 16.45]], TRIM);
    m.moulding(whole, [[0.87, 14.38], [0.87, 14.44], [0, 14.7]], ROOF);
    m.faces(whole).forEach((side, i) => {
      if (i === outer || i === 3) triglyphs(m, side.outside(0.05), 12.45, 13.5, 2.35, TRIM, false);
    });
  }

  // The nave: half-round windows above the aisles, and its big plain roof.
  const nave = rectangle(-27.5, mid - 16.1, 36.7, mid + 16.1);
  m.walls(nave, 0, 21, WHITE, { cap: null }).forEach((side, i) => {
    if (i === 3) front(m, side);
    else if (i === 1) {
      for (const u of [7.5, 16.1, 24.7]) side.window(u, 8.6, 3.4, 7.6, { top: 'round', frame: TRIM, panes: [3, 5], bars: DARK_BARS, depth: 0.5 });
      for (const u of [0.8, 3.4, 11.8, 20.4, 28.8, 31.4]) side.pilaster(u, 0.8, 18.6, 1.3, 0.25, TRIM);
    } else for (let k = 0; k < 8; k++) side.window(i === 0 ? 5 + k * 6.1 : side.width - 5 - k * 6.1, 17.2, 3.1, 1.75, { top: 'round', frame: TRIM, panes: [4, 1], bars: DARK_BARS });
    if (i !== 3) dentils(side, 19.9, 0.45, 0.75, 2.2, TRIM);
  });
  m.moulding(nave, profile(CORNICE, 1, 20.3, eaves), TRIM);
  const [w, e] = [-37.8, 37.9];
  const [south, north] = [mid - 17.4, mid + 17.4];
  const over = { roof: true };
  m.quad([w, south, eaves], [e, south, eaves], [27, mid, ridge + 0.1], [w, mid, ridge + 0.1], ROOF, over);
  m.quad([e, north, eaves], [w, north, eaves], [w, mid, ridge + 0.1], [27, mid, ridge + 0.1], ROOF, over);
  m.triangle([e, south, eaves], [e, north, eaves], [27, mid, ridge + 0.1], ROOF, over);

  // The porch: six columns across and the same height as the nave.
  for (const v of [-14.35, -9.7, -5, 5, 9.7, 14.35]) {
    m.solid(rectangle(-36.5, mid + v - 1.4, -33.7, mid + v + 1.4), 17.7);
    doric(m, -35.1, mid + v, 0.35, 17.7, 1.28, TRIM);
  }
  for (const s of [-1, 1]) {
    m.box(-29.9, mid + s * 14.35 - 1.1, -27.5, mid + s * 14.35 + 1.1, 0.35, 17.2, TRIM);
    m.box(-30.1, mid + s * 14.35 - 1.3, -27.5, mid + s * 14.35 + 1.3, 17.2, 17.7, TRIM);
  }
  const porch = rectangle(-36.6, mid - 16.1, -27.5, mid + 16.1);
  m.walls(porch, 17.7, 21, WHITE, { cap: null, stands: false }).forEach((side, i) => i !== 1 && triglyphs(m, side.outside(0.04), 19.1, 20.5, 2.45, TRIM));
  m.quad([-36.6, mid + 16.1, 17.7], [-27.5, mid + 16.1, 17.7], [-27.5, mid - 16.1, 17.7], [-36.6, mid - 16.1, 17.7], CREAM);
  m.moulding(porch, [[0.05, 17.7], [0.05, 18.3], [0.12, 18.35], [0.12, 18.85], [0.24, 18.9], [0.24, 19.1], [0, 19.12]], TRIM);
  m.moulding(porch, profile(CORNICE, 1.05, 20.5, eaves), TRIM);
  // The triangle over it, full of figures: Noah's sacrifice after the Flood.
  const west = m.faces(porch)[3]!;
  m.wall([-36.6, mid + 16.1], [-36.6, mid - 16.1], [[0, 21], [32.2, 21], [16.1, 26.8]], CREAM);
  pediment(west, -1.15, 33.35, eaves, ridge, 1.15, 0.85, TRIM, null);
  m.fine(() => {
    for (let i = 0; i < 17; i++) {
      const u = 4.2 + i * 1.49;
      const room = Math.min(3.6, ((u < 16.1 ? u : 32.2 - u) / 16.1) * 5.2 - 0.75);
      if (room < 0.5) continue;
      west.at(u, 21.7, 0.25, () => {
        const h = Math.min(room, 2.9 + 0.5 * Math.sin(i * 2.1));
        if (h > 1.3) saint(m, 0, 0, 0, h, TRIM, 40 * Math.sin(i * 1.7), i % 3 ? 'folded' : 'raised', 17);
        else m.sculpt(0.09, 0.06, () => {
          m.ball(0, 0, h * 0.4, 0.7, 0.3, h * 0.4, TRIM, { lean: u < 16 ? 14 : -14 });
          m.ball(u < 16 ? 0.6 : -0.6, -0.1, h * 0.75, 0.2, 0.2, 0.24, TRIM);
        });
      });
    }
    west.block(14.6, 21.6, 17.4, 23, 0.7, TRIM);
  });
  // Saint Helena with the cross, and Saint Casimir and Saint Stanislaus lower down.
  m.glow = 0.95;
  const figures = skin(0xf1efe9);
  m.box(-37.2, mid - 1, -35.2, mid + 1, 26.6, 28.9, TRIM);
  saint(m, -36.2, mid, 28.9, 5.4, figures, -90, 'folded', 44);
  for (const s of [-1, 1]) {
    m.box(-37.1, mid + s * 13.6 - 0.95, -35.2, mid + s * 13.6 + 0.95, 22.2, 24.4, TRIM);
    saint(m, -36.15, mid + s * 13.6, 24.4, 5.3, figures, -90 + s * 12, 'folded', 44);
  }
  m.box(-37, mid + 1.05, -36.72, mid + 1.33, 28.9, 38.5, GOLD);
  m.box(-37, mid - 0.45, -36.72, mid + 2.85, 36.5, 36.78, GOLD);

  m.glow = 0.7;
  chapel(m, 28.3, mid - 22.85, 14.2, skin(0xb9b098, 'ashlar'), skin(0xc6bda6, 'ashlar'), -1);
  chapel(m, 28.1, mid + 22.9, 14, WHITE, TRIM, 1);
}

/** What is under the porch: the door, figures in hollows, and carved pictures above them. */
function front(m: Model, side: Face): void {
  const middle = side.width / 2;
  side.door(middle, 0.35, 3, 6.2, skin(0x3a2f27, 'boards'), { frame: TRIM });
  side.block(middle - 2.3, 0.35, middle - 1.75, 7, 0.3, TRIM).block(middle + 1.75, 0.35, middle + 2.3, 7, 0.3, TRIM).block(middle - 2.5, 7, middle + 2.5, 7.6, 0.4, TRIM);
  pediment(side, middle - 2.9, middle + 2.9, 7.85, 9.4, 0.7, 0.3, TRIM, WHITE);
  for (const s of [-1, 1]) {
    for (const u of [4.9, 9.3]) niche(m, side, middle + s * u, 2, 1.9, 4.8, WHITE, skin(0xf0eee8));
    for (const [u, w] of [[4.9, 2.9], [9.4, 3.1]] as const) carved(m, side, middle + s * u, 11.2, w, 2.7);
  }
  carved(m, side, middle, 11.2, 4.8, 2.7);
}

/** A carved picture in a frame: a crowd of small figures. */
function carved(m: Model, side: Face, u: number, z: number, width: number, height: number): void {
  const back = side.recess([[u - width / 2, z], [u + width / 2, z], [u + width / 2, z + height], [u - width / 2, z + height]], 0.12, CREAM);
  m.fine(() => {
    for (let i = 0; i < Math.round(width / 0.75); i++) back.at(u - width / 2 + 0.45 + i * 0.75, z + 0.1, 0.06, () => saint(m, 0, 0, 0, height * (0.72 + 0.14 * Math.sin(i * 2.7 + u)), TRIM, 30 * Math.sin(i * 1.9), i % 2 ? 'folded' : 'down', 15));
  });
}

/** A square chapel with an eight-sided storey, a ribbed dome and a lantern. */
function chapel(m: Model, x: number, y: number, size: number, wall: Skin, trim: Skin, s: -1 | 1): void {
  const half = size / 2;
  const ring = rectangle(x - half - 0.6, y - half, x + half + 1, y + half);
  m.walls(ring, 0, 13.4, wall, { cap: ROOF }).forEach((side, i) => {
    if (i === (s < 0 ? 2 : 0)) return;
    side.block(0, 0, side.width, 1.3, 0.18, trim);
    for (const u of [0.75, 2.5, side.width - 2.5, side.width - 0.75]) side.pilaster(u, 1.3, 11.4, 1.1, 0.24, trim);
    const u = side.width / 2;
    side.window(u, 7.6, 2.9, 2.4, { top: 'low', frame: trim, panes: [4, 2], bars: skin(0xdad8d0), depth: 0.4 });
    side.block(u - 2.1, 10.2, u + 2.1, 10.5, 0.4, trim);
    // A tablet and a coat of arms below the window.
    side.slab([[u - 1.4, 3], [u + 1.4, 3], [u + 1.4, 5.2], [u - 1.4, 5.2]], 0.16, trim).slab([[u - 1.15, 3.2], [u + 1.15, 3.2], [u + 1.15, 5], [u - 1.15, 5]], 0.2, s < 0 ? skin(0xb08674) : shaded(wall, 0.95), 0.16);
    side.at(u, 6.2, 0.05, () => m.fine(() => m.sculpt(0.06, 0.06, () => {
      m.ball(0, 0, 0, 0.55, 0.24, 0.72, trim);
      m.ball(0, -0.05, 0.72, 0.42, 0.2, 0.2, trim);
      for (const e of [-1, 1]) m.limb([e * 0.4, 0, 0.7], [e * 1.2, 0, 0.45], 0.14, 0.07, trim);
    })));
    triglyphs(m, side.outside(0.03), 11.9, 12.6, 1.9, trim, false);
  });
  m.moulding(ring, [[0.06, 11.4], [0.06, 11.75], [0.18, 11.82], [0, 11.9]], trim);
  cornice(m, ring, 12.6, 13.4, 0.8, trim, ROOF);
  const upper = regular(x, y, half * 1.03, 8, 22.5);
  m.walls(upper, 13.4, 19.2, wall, { cap: null, stands: false }).forEach((side, i) => {
    side.pilaster(0.42, 13.7, 18.4, 0.6, 0.16, trim).pilaster(side.width - 0.42, 13.7, 18.4, 0.6, 0.16, trim);
    if (i % 2) side.window(side.width / 2, 14.5, 1.75, 3, { frame: trim, panes: [2, 4], bars: skin(0xdad8d0) });
  });
  cornice(m, upper, 18.4, 19.2, 0.55, trim, ROOF);
  dome(m, x, y, 19.3, half * 0.99, 7.6, DOME, { ribs: 24, top: 1.75 });
  m.glow = 0.9;
  lantern(m, x, y, 26.7, 32.6, 1.7, s < 0 ? trim : TRIM, DOME, 2.6);
  m.glow = 0.7;
}

/** The bell tower: a round tower of the old castle wall with three eight-sided storeys on it. */
function bellTower(m: Model): void {
  const trim = skin(0xf0eee7);
  m.glow = 0.85;
  m.solid(regular(0, 0, 7.2, 20, 0), 14.6);
  m.lathe(0, 0, [[7.6, -3], [7.35, 0], [7, 3], [6.75, 7], [6.6, 11], [6.55, 14.2]], WHITE, { sides: 56 });
  m.lathe(0, 0, [[6.55, 14.2], [6.95, 14.45], [6.95, 14.75], [6.1, 15.1]], trim, { sides: 56 });
  m.lathe(0, 0, [[7, 14.75], [7, 14.8], [6.2, 15.15]], ROOF, { sides: 56 });
  // Small windows in the thick wall, a patch of bare brick, and stairs up to the door.
  const radius = (z: number) => 7.35 - (z < 3 ? z * 0.117 : z < 7 ? 0.35 + (z - 3) * 0.0625 : 0.6 + (z - 7) * 0.0375);
  for (const [z, turns] of [[4.2, [143, 278, 330]], [7.6, [98, 188, 233, 278, 323]], [11, [53, 98, 143, 188, 233, 278, 323]]] as const) {
    for (const turn of turns) m.at(0, 0, turn, () => slit(m, radius(z), z));
  }
  m.at(0, 0, 255, () => m.box(6.55, -0.6, 6.72, 0.5, 10.3, 11.6, skin(0xa9664a, 'gothic')));
  m.at(0, 0, 215, () => m.box(6.9, -0.9, 7.1, 0.9, 5.2, 5.9, skin(0x9a6048, 'gothic')));
  for (let i = 0; i < 12; i++) m.box(6.2 + 0, 2.4 + i * 0.3, 8.4, 2.7 + i * 0.3, 0, 3 - i * 0.25, skin(0x9b958a, 'ashlar'));

  const storeys = [[15.1, 23.9, 6.35], [24.2, 32.4, 6.3], [32.7, 39.4, 5.35]] as const;
  for (const [k, [low, high, r]] of storeys.entries()) {
    const ring = regular(0, 0, r, 8, 31);
    m.walls(ring, low, high, WHITE, { cap: null, stands: false }).forEach((side, i) => {
      const u = side.width / 2;
      const edge = k === 0 ? 0.62 : 0.55;
      if (k === 0) {
        // Corners of cut stone.
        m.fine(() => {
          for (let z = low; z + 0.55 < high - 0.5; z += 0.6) for (const at of [edge, side.width - edge]) side.block(at - edge, z, at + edge, z + 0.52, 0.09, trim);
        });
      } else for (const at of [edge, side.width - edge]) side.pilaster(at, low, high - 0.5, k === 2 ? 0.7 : 0.85, 0.14, trim, k === 2 ? 'leafy' : 'plain');
      const hollow = skin(0x1a1816, 'slats');
      if (k === 0) {
        side.window(u, low + 1.7, 1.15, 3.6, { top: 'round', frame: trim, glass: hollow, depth: 0.7 });
        m.fine(() => {
          side.disc(u, low + 6.9, 0.36, 0.06, trim).disc(u, low + 6.9, 0.24, 0.075, hollow);
        });
      } else if (k === 1) side.window(u, low + 0.8, 1.6, 5.6, { top: 'round', frame: trim, glass: hollow, depth: 0.8, sill: true });
      else if (i % 2 === 0) side.window(u, low + 0.7, 1.45, 3.9, { frame: trim, glass: hollow, depth: 0.7 });
      else clock(m, side, u, low + 3.9);
      if (k === 2) {
        side.at(u, high - 1.05, 0.02, () => m.fine(() => {
          for (let i = 0; i < 7; i++) m.ball((i - 3) * 0.24, 0, -0.12 * Math.cos(((i - 3) / 3) * 1.4), 0.15, 0.09, 0.11, trim, { detail: 6 });
        }));
      }
    });
    cornice(m, ring, high - 0.6, high + 0.1, 0.5, trim, ROOF);
  }
  // The dome with its long spike, and an urn on every corner.
  const roof = skin(0x2f3033, 'seams');
  m.lathe(0, 0, [[5.3, 39.5], [4.7, 40.1], [4.55, 40.7], [4.3, 42], [3.7, 43.5], [2.75, 44.8], [1.7, 45.5], [1.25, 45.7]], roof, { sides: 8, smooth: false, from: 31, roof: true });
  m.lathe(0, 0, [[1.35, 45.7], [1.3, 46.4], [1.05, 46.6], [0.95, 47], [0.45, 52]], roof, { sides: 8, smooth: false, from: 31 });
  for (let i = 0; i < 8; i++) m.at(0, 0, 31 + i * 45, () => urn(m, 5.35, 0, 39.5, 1.5, skin(0x2a2b2d)));
  m.glow = 1;
  topCross(m, 0, 0, 52, 5, GOLD, 70);
}

/** A narrow window in a thick round wall. */
function slit(m: Model, r: number, z: number): void {
  const [w, h] = [0.32, 1.05];
  m.box(r - 0.2, -w - 0.12, r + 0.03, w + 0.12, z - 0.1, z + h + 0.12, WHITE);
  m.box(r - 0.15, -w, r + 0.05, w, z, z + h, skin(0x1b1917));
}

/** In the photos the clock has a single thick hand. It always shows the same time here. */
function clock(m: Model, side: Face, u: number, z: number): void {
  side.disc(u, z, 1.12, 0.05, GOLD, 32);
  side.disc(u, z, 1.05, 0.07, skin(0x17181a), 32);
  m.fine(() => {
    side.disc(u, z, 0.63, 0.09, GOLD, 28).disc(u, z, 0.59, 0.1, skin(0x17181a), 28);
    for (let i = 0; i < 12; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)];
      side.disc(u + c * 0.84, z + s * 0.84, 0.095, 0.1, GOLD, 8);
    }
    side.slab([[u - 0.06, z - 0.3], [u + 0.06, z - 0.3], [u + 0.52, z + 0.62], [u + 0.4, z + 0.66]], 0.13, GOLD, 0.1);
  });
}

export const VILNIUS_CATHEDRAL: readonly Landmark[] = [
  {
    id: 'vilnius-cathedral',
    name: 'Vilnius Cathedral',
    localName: 'Vilniaus arkikatedra bazilika',
    also: ['Vilniaus katedra', 'Šv. Stanislovo ir šv. Vladislovo arkikatedra', 'Cathedral Basilica of St Stanislaus and St Ladislaus', 'Katedra', 'Šv. Kazimiero koplyčia', 'Chapel of Saint Casimir'],
    town: 'Vilnius',
    site: { latitude: 54.6858898, longitude: 25.2877952 },
    placedBy: 'overture',
    axis: 0,
    front: 205,
    distance: 62,
    made: '1783–1801, around older walls',
    maker: 'Laurynas Gucevičius',
    about: "The main Catholic church of Lithuania, built like a Greek temple. The Chapel of Saint Casimir, under the dome at the south-east corner, dates from the 17th century.",
    height: { metres: 27.4, mast: 11.1, from: 'photos and shadow' },
    measured: 'where each column stands',
    guessed: 'the poses of the statues and the carvings',
    replaces: [{ latitude: 54.6858898, longitude: 25.2878666 }],
    build: cathedral,
  },
  {
    id: 'vilnius-cathedral-bell-tower',
    name: 'Cathedral Bell Tower',
    localName: 'Katedros varpinė',
    also: ['Vilniaus katedros varpinė', 'Vilnius Cathedral Belfry', 'Varpinės bokštas'],
    town: 'Vilnius',
    site: { latitude: 54.6856995, longitude: 25.2866975 },
    placedBy: 'overture',
    axis: 0,
    front: 200,
    distance: 52,
    made: '14th century at its foot, the upper storeys from the 16th to the 19th',
    about: "The bell tower of Vilnius Cathedral stands on its own. Its round lower part was a tower in the wall of the Lower Castle.",
    height: { metres: 57, from: 'published', source: 'wikipedia', page: 'https://en.wikipedia.org/wiki/Vilnius_Cathedral' },
    guessed: 'the time on the clock',
    replaces: [{ latitude: 54.6856995, longitude: 25.2866975 }],
    build: bellTower,
  },
];

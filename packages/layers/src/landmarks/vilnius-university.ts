import { cornice, crowned, dentils, dome, lantern, pediment, saint, topCross, urn, words } from './classic';
import type { Landmark } from './landmark';
import { circle, CORNICE, grow, opening, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Skin } from './model';

const CREAM = skin(0xecdab4, 'plaster');
const PALE = skin(0xeee4c8, 'plaster');
const TRIM = skin(0xefe9da);
const FOOT = skin(0xc8b9ab, 'plaster');
const TILES = skin(0xa8604a, 'tiles');
const RED = skin(0x8f4a3f, 'seams');
const IRON = skin(0x26272a);
const VASE = skin(0x3a3431, 'bronze');
const DARK = skin(0x1f2225);
const LEAD = skin(0x5a666c, 'leaded');
const BARS = skin(0xd8c48a);

/** An iron cross with rays, seen from along x. */
function ironCross(m: Model, x: number, y: number, z: number, height: number): void {
  m.limb([x, y, z], [x, y, z + height], 0.05, 0.04, IRON, 5);
  m.fine(() => {
    const c = z + height * 0.62;
    m.limb([x, y - height * 0.3, c], [x, y + height * 0.3, c], 0.04, 0.04, IRON, 5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * Math.PI + 0.26;
      const r = height * (i % 2 ? 0.28 : 0.2);
      m.limb([x, y, c], [x, y + Math.cos(a) * r, c + Math.sin(a) * r], 0.022, 0.012, IRON, 4);
    }
    for (const [dy, dz] of [[-0.3, 0], [0.3, 0], [0, 0.38]] as const) m.ball(x, y + dy * height, c + dz * height, 0.09, 0.09, 0.09, IRON, { detail: 6 });
  });
}

/** Cream walls with grooves between big blocks. */
function grooves(face: Face, u0: number, u1: number, z0: number, z1: number, out: number, look: Skin, step = 0.62): void {
  const count = Math.round((z1 - z0) / step);
  for (let i = 0; i < count; i++) face.block(u0, z0 + (i * (z1 - z0)) / count + 0.05, u1, z0 + ((i + 1) * (z1 - z0)) / count - 0.05, out + 0.1, look, out);
}

/** A round column against a wall, with leaves on its head. */
function halfColumn(m: Model, face: Face, u: number, z0: number, z1: number, radius: number, out: number): void {
  face.pilaster(u, z0, z1, radius * 2.7, out * 0.45, CREAM, 'leafy');
  face.at(u, 0, out, () => {
    m.box(-radius * 1.35, -radius * 1.35, radius * 1.35, radius * 1.35, z0, z0 + 0.35, TRIM);
    const top = z1 - radius * 2.2;
    m.lathe(0, 0, [[radius * 1.25, z0 + 0.35], [radius * 1.25, z0 + 0.5], [radius, z0 + 0.65], [radius * 0.98, z0 + (top - z0) * 0.4], [radius * 0.86, top], [radius * 0.98, top + 0.08], [radius * 0.9, top + 0.16], [radius * 0.98, top + radius], [radius * 1.35, z1 - 0.2]], TRIM, { sides: 14 });
    m.box(-radius * 1.3, -radius * 1.3, radius * 1.3, radius * 1.3, z1 - 0.2, z1, TRIM);
    m.fine(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI;
        m.ball(Math.cos(a) * radius * 1.12, Math.sin(a) * radius * 1.12, top + radius * (i % 2 ? 0.75 : 1.4), radius * 0.26, radius * 0.26, radius * 0.4, TRIM, { detail: 6 });
      }
    });
  });
}

/** A swelling scroll that ends the top of a wall. `way` is the side on which it rolls up. */
function scroll(m: Model, face: Face, u: number, z: number, radius: number, thick: number, look: Skin): void {
  const ring = circle(u, z, radius, 22) as Point[];
  face.slab(ring, 0.1, look, -thick);
  m.fine(() => {
    face.slab(circle(u, z, radius * 0.72, 20), 0.18, TRIM, 0.1).slab(circle(u, z, radius * 0.52, 18), 0.2, look, 0.18).slab(circle(u, z, radius * 0.28, 12), 0.25, TRIM, 0.2);
  });
}

/** The church of St John: its tall front looks west into the courtyard, its lower end stands on the street. */
function saintJohns(m: Model): void {
  m.glow = 0.65;
  const c = -2.2;
  const half = 16.5;
  const plane = -34.4;
  const y = (v: number) => c - v;
  const cap = { cap: RED };
  const front = m.walls(rectangle(plane, y(half), plane + 2.4, y(-half)), 0, 22.6, CREAM, cap)[3]!;
  const at = (v: number) => half + v;

  // Below: heavy blocks, small barred windows and a porch with a balcony.
  for (const s of [-1, 1]) {
    const span = (a: number, b: number) => [Math.min(at(s * a), at(s * b)), Math.max(at(s * a), at(s * b))] as const;
    const order: [number, number, number][] = [[3.2, 9.2, 0.9], [12.3, 16.5, 0.35], [9.2, 12.3, 0]];
    for (const [a, b, out] of order) {
      const [u0, u1] = span(a, b);
      if (out) front.block(u0, 0, u1, 10.4, out, CREAM);
      front.block(u0 - 0.05, 0, u1 + 0.05, 2.2, out + 0.14, FOOT);
      m.fine(() => {
        if (out) for (const [p, q] of [[u0 + 0.05, u0 + 1.7], [u1 - 1.7, u1 - 0.05]] as const) grooves(front, p, q, 2.3, 9.6, out, CREAM);
      });
    }
    front.window(at(s * 10.75), 4.9, 1.45, 1.75, { frame: TRIM, glass: DARK, panes: [5, 5], bars: IRON });
    front.block(at(s * 10.75) - 0.6, 3.4, at(s * 10.75) + 0.6, 4, 0.05, skin(0xb9ad99));
  }
  for (const s of [-1, 1]) front.block(Math.min(at(s * 1.35), at(s * 3.2)), 0, Math.max(at(s * 1.35), at(s * 3.2)), 2.2, 0.1, FOOT);
  const levels = (low: number, high: number, out: number, look: Skin, top: Skin) => {
    // The mouldings bend outwards with the wall, like a wave.
    const wave: [number, number][] = [[-16.5, 0.35], [-12.2, 0.35], [-12.2, 0.02], [-9.3, 0.02], [-9.3, 0.95], [-3.1, 0.95], [-3.1, 0.35], [3.1, 0.35], [3.1, 0.95], [9.3, 0.95], [9.3, 0.02], [12.2, 0.02], [12.2, 0.35], [16.5, 0.35]];
    const line: Point[] = [[plane + 2, y(-16.6)], ...wave.map(([v, o]) => [plane - o, y(v)] as const), [plane + 2, y(16.6)]];
    m.moulding(line, profile(CORNICE, out, low, high), look, { closed: false });
    m.moulding(line, [[out + 0.03, high - 0.02], [out + 0.03, high + 0.05], [-0.5, high + 0.3]], top, { closed: false });
  };
  levels(9.7, 10.5, 0.55, TRIM, RED);
  // The porch.
  const [x0, x1] = [plane - 1.9, plane];
  m.box(x0, y(3.1), x1, y(-3.1), 0, 0.3, skin(0xaaa297, 'rough'));
  front.door(at(0), 0.3, 2.3, 4.6, skin(0x4a332b, 'boards'), { top: 'round', frame: TRIM, depth: 0.5 });
  for (const v of [-2.45, 2.45]) {
    m.solid(rectangle(x0, y(v) - 0.6, x0 + 1.1, y(v) + 0.6), 6);
    m.box(x0 + 0.05, y(v) - 0.55, x0 + 1.1, y(v) + 0.55, 0, 1.6, FOOT);
    m.lathe(x0 + 0.6, y(v), [[0.42, 1.6], [0.42, 1.8], [0.34, 1.95], [0.33, 3.5], [0.29, 5.5], [0.36, 5.6], [0.31, 5.7], [0.42, 5.95]], TRIM, { sides: 18 });
    front.pilaster(at(v), 1.6, 5.95, 0.7, 0.2, TRIM);
    m.box(x0 + 0.1, y(v) - 0.5, x0 + 1.1, y(v) + 0.5, 7, 8.2, CREAM);
    urn(m, x0 + 0.6, y(v), 8.2, 0.6, FOOT);
  }
  const lintel = rectangle(x0 + 0.1, y(3), x1, y(-3));
  m.walls(lintel, 5.95, 6.6, TRIM, { stands: false, cap: RED });
  cornice(m, lintel, 6.45, 7, 0.4, TRIM, RED);
  m.faces(lintel).forEach((side, i) => i !== 1 && dentils(side, 6.28, 0.16, 0.2, 0.42, TRIM));
  m.fine(() => {
    for (let k = 0; k < 22; k++) m.limb([x0 + 0.35, y(-1.9 + k * 0.18), 7], [x0 + 0.35, y(-1.9 + ((k * 5) % 22) * 0.18), 8], 0.02, 0.02, IRON, 4);
    m.box(x0 + 0.32, y(1.95), x0 + 0.38, y(-1.95), 7.98, 8.05, IRON);
  });

  // Above: bundles of tall columns between three deep windows.
  for (const [v, z, h] of [[0, 10.9, 7], [-10.75, 11, 7.6], [10.75, 11, 7.6]] as const) {
    const deep = front.recess(opening(at(v), z, 3, h + 0.7, 'round'), 0.45, PALE, CREAM);
    deep.window(at(v), z + 0.05, 2.1, h, { top: 'round', glass: LEAD, panes: [2, 1], bars: BARS, depth: 0.25 });
    front.slab(opening(at(v), z, 3.6, h + 1.05, 'round'), 0.1, TRIM, 0, [opening(at(v), z + 0.02, 3.02, h + 0.72, 'round')]);
    // Stucco over the window.
    m.fine(() => front.at(at(v), z + h + 2, 0.08, () => m.sculpt(0.09, 0.08, () => {
      const r = v ? 0.45 : 0.75;
      m.ball(0, 0, 0, r, 0.1, r * 0.8, TRIM);
      for (let i = 0; i < 9; i++) m.ball(Math.cos(i * 0.7) * r * 1.25, 0, Math.sin(i * 0.7) * r * 1.05, 0.2, 0.12, 0.17, TRIM);
    })));
  }
  for (const s of [-1, 1]) {
    const [u0, u1] = [Math.min(at(s * 3.2), at(s * 9.1)), Math.max(at(s * 3.2), at(s * 9.1))];
    front.block(u0, 10.5, u1, 21.6, 0.42, CREAM);
    for (const [v, r, out] of [[4, 0.42, 0.75], [5.6, 0.55, 1.05], [7.3, 0.55, 1.05], [8.75, 0.42, 0.75]] as const) halfColumn(m, front, at(s * v), 10.6, 19.8, r, out);
    front.block(Math.min(at(s * 12.4), at(s * 16.5)), 10.5, Math.max(at(s * 12.4), at(s * 16.5)), 21.6, 0.1, CREAM);
    for (const [v, r, out] of [[12.75, 0.36, 0.35], [14.1, 0.48, 0.55], [15.9, 0.5, 0.55]] as const) halfColumn(m, front, at(s * v), 10.6, 19.8, r, out);
  }
  levels(19.8, 20.3, 0.12, TRIM, TRIM);
  levels(21, 22.5, 0.75, TRIM, RED);

  // The third storey is narrower, with scrolls that lead down to vases at the corners.
  const third = rectangle(plane, y(9.2), plane + 1.8, y(-9.2));
  const over = m.walls(third, 22.5, 31.6, CREAM, { cap: RED, stands: false })[3]!;
  const on = (v: number) => 9.2 + v;
  for (const s of [-1, 1]) {
    const flip = (points: Point[]) => (s > 0 ? points : points.map(([u, z]) => [2 * at(0) - u, z] as const).reverse());
    const sweep: Point[] = Array.from({ length: 11 }, (_, i) => [at(9.1) + 3.4 * (i / 10), 24.4 + 5.6 * (1 - i / 10) ** 2.6] as const);
    for (let i = 0; i < 10; i++) {
      const [a, b] = [sweep[i]!, sweep[i + 1]!];
      front.slab(flip([[a[0], 22.5], [b[0], 22.5], b, a]), 0, CREAM, -1.4).slab(flip([[a[0], a[1] - 0.05], [b[0], b[1] - 0.05], [b[0], b[1] + 0.25], [a[0], a[1] + 0.25]]), 0.25, TRIM, -1.5);
    }
    front.slab(flip([[at(12.4), 22.5], [at(16), 22.5], [at(16), 24.4], [at(15.6), 25.6], [at(14.4), 26], [at(13.3), 25.7], [at(12.4), 24.7]]), 0, CREAM, -1.4);
    scroll(m, front, at(s * 14.7), 24.6, 1.5, 1.4, CREAM);
    scroll(m, front, at(s * 12.3), 25.5, 0.6, 1.4, CREAM);
    ironCross(m, plane + 0.7, y(s * 12.3), 26, 2.6);
    m.box(plane - 0.1, y(s * 16) - 0.5, plane + 0.9, y(s * 16) + 0.5, 22.5, 23.4, TRIM);
    urn(m, plane + 0.4, y(s * 16), 23.3, 2.6, VASE);

    const [u0, u1] = [Math.min(on(s * 3), on(s * 9.1)), Math.max(on(s * 3), on(s * 9.1))];
    over.block(u0, 22.5, u1, 23.8, 0.8, CREAM).trim(u0 - 0.1, u1 + 0.1, profile(CORNICE, 0.2, 23.6, 23.9).map(([o, z]) => [o + 0.8, z] as const), TRIM);
    for (const [v, r, out] of [[3.7, 0.34, 0.45], [5, 0.44, 0.75], [6.9, 0.44, 0.75], [8.5, 0.4, 0.45]] as const) halfColumn(m, over, on(s * v), 23.9, 29.8, r, out);
    m.fine(() => {
      for (const v of [5.95, 7.75]) over.at(on(s * v), 23.9, 0.75, () => saint(m, 0, 0, 0, 2.7, TRIM, 0, v > 6 ? 'folded' : 'down', 26));
    });
    const block = [on(s * 3.2), on(s * 9)].sort((a, b) => a - b) as [number, number];
    over.block(block[0], 29.8, block[1], 31.4, 0.75, CREAM);
    // The curved shoulders.
    const hump: Point[] = Array.from({ length: 9 }, (_, i) => [on(6.2) + 2.9 * (i / 8), 32 + 1.7 * Math.sin((i / 8) * Math.PI * 0.62 + 0.1)] as const);
    const mirror = (points: Point[]) => (s > 0 ? points : points.map(([u, z]) => [18.4 - u, z] as const).reverse());
    over.slab(mirror([[on(6.2), 31.5], [on(9.1), 31.5], ...[...hump].reverse()]), 0.55, CREAM, -1.2);
    for (let i = 0; i < 8; i++) over.slab(mirror([[hump[i]![0], hump[i]![1] - 0.3], [hump[i + 1]![0], hump[i + 1]![1] - 0.3], hump[i + 1]!, hump[i]!]), 0.95, TRIM, -1.3);
    ironCross(m, plane, y(s * 6), 32, 2.4);
  }
  over.slab(opening(on(0), 24, 2.7, 5.7, 'round'), 0.12, TRIM, 0, [opening(on(0), 24.2, 2.3, 5.3, 'round')]);
  over.recess(opening(on(0), 24.3, 2.1, 5.1, 'round'), 0.15, shaded(CREAM, 0.97));
  over.recess(rectangle(on(0) - 2.4, 23.6, on(0) - 1.6, 29.4), 0.06, CREAM);
  const wave = (low: number, high: number, out: number) => {
    const line: Point[] = [[plane + 1.8, y(-9.3)], [plane - 0.45, y(-9.3)], [plane - 0.8, y(-8.4)], [plane - 0.8, y(-3.4)], [plane - 0.15, y(-2.6)], [plane - 0.15, y(2.6)], [plane - 0.8, y(3.4)], [plane - 0.8, y(8.4)], [plane - 0.45, y(9.3)], [plane + 1.8, y(9.3)]];
    m.moulding(line, profile(CORNICE, out, low, high), TRIM, { closed: false });
    m.moulding(line, [[out + 0.03, high - 0.02], [out + 0.03, high + 0.04], [-0.6, high + 0.25]], RED, { closed: false });
  };
  wave(29.8, 30.2, 0.12);
  wave(30.6, 31.7, 0.55);

  // The top, whose edge waves up in the middle.
  const crest: Point[] = [[-4.2, 31.8], [4.2, 31.8], [4.2, 36.2], [3.9, 37.1], [3.1, 37.5], [2.5, 37], [2.1, 36.6], [1.6, 37.5], [0.9, 38.2], [0, 38.45], [-0.9, 38.2], [-1.6, 37.5], [-2.1, 36.6], [-2.5, 37], [-3.1, 37.5], [-3.9, 37.1], [-4.2, 36.2]].map(([v, z]) => [on(v!), z!] as const);
  over.slab(crest, 0.05, CREAM, -1.4);
  for (let i = 2; i < crest.length; i++) {
    const [a, b] = [crest[i]!, crest[(i + 1) % crest.length]!];
    if (i === crest.length - 1) continue;
    over.slab([b, a, [a[0], a[1] - 0.32], [b[0], b[1] - 0.32]].reverse() as Point[], 0.4, TRIM, -1.5);
  }
  over.recess(opening(on(0), 32.6, 1.9, 3.6, 'round'), 0.15, shaded(CREAM, 0.97));
  over.slab(opening(on(0), 32.45, 2.3, 3.95, 'round'), 0.18, TRIM, 0.05, [opening(on(0), 32.6, 1.88, 3.58, 'round')]);
  for (const s of [-1, 1]) {
    for (const v of [1.75, 3.6]) over.outside(0.05).pilaster(on(s * v), 32.1, 36, 0.5, 0.18, TRIM, 'leafy');
    ironCross(m, plane + 0.6, y(s * 2.5), 37, 1.9);
  }
  ironCross(m, plane + 0.6, c, 38.4, 2.9);
  nave(m);
}

/** What lies behind the front: the nave, its aisles, two chapels with domes and the lower eastern front. */
function nave(m: Model): void {
  const t = { roof: true };
  const [w, e] = [-32.2, 33.4];
  const [s, n] = [-9, 5.8];
  m.walls(rectangle(w, s, e, n), 0, 19.6, PALE, { cap: null }).forEach((side, i) => {
    if (i % 2) return;
    side.row(8, (u) => side.window(u, 16.8, 1.5, 1.7, { top: 'low', frame: TRIM, panes: [3, 2], bars: TRIM }));
  });
  cornice(m, rectangle(w, s, e, n), 18.9, 19.6, 0.4, TRIM);
  m.gable(w, s, e, n, 19.6, 26.6, TILES, { along: 'x', ends: PALE, over: 0.45 });
  for (const way of [-1, 1] as const) {
    const [inner, outer] = way < 0 ? [s, -18.8] : [n, 11.6];
    const aisle = rectangle(w, Math.min(inner, outer), e - (way < 0 ? 4 : 0.4), Math.max(inner, outer));
    m.walls(aisle, 0, 12.8, PALE, { cap: null }).forEach((side, i) => {
      if (i === (way < 0 ? 0 : 2)) side.row(8, (u) => side.window(u, 5.6, 2, 5.4, { top: 'round', frame: TRIM, glass: LEAD, panes: [2, 4], bars: BARS, depth: 0.4 }));
    });
    cornice(m, aisle, 12.1, 12.8, 0.4, TRIM);
    const [x0, x1] = [aisle[0]![0] - 0.1, aisle[1]![0] + 0.3];
    const edge = outer + way * 0.5;
    const [a, b] = way < 0 ? [x0, x1] : [x1, x0];
    m.quad([a, edge, 12.8], [b, edge, 12.8], [b, inner, 16.4], [a, inner, 16.4], TILES, t);
    const end = x1 - 0.3;
    if (way < 0) m.triangle([end, outer, 12.8], [end, inner, 12.8], [end, inner, 16.4], PALE);
    else m.triangle([end, inner, 12.8], [end, outer, 12.8], [end, inner, 16.4], PALE);
  }
  // Low chapels along both sides, two of them with domes.
  const north = m.walls([[-33.6, 11.6], [21, 12.2], [23, 21.4], [16.6, 19.3], [6.3, 19.5], [-33.7, 19.6]], 0, 6.6, PALE, { cap: null });
  north[4]!.row(9, (u) => north[4]!.window(u, 2, 1.2, 2.4, { top: 'round', frame: TRIM, panes: [2, 3], bars: TRIM }));
  m.quad([16.6, 19.8, 6.5], [-34, 20.1, 6.5], [-34, 11.6, 9.4], [20.5, 11.6, 9.4], TILES, t);
  m.triangle([23.2, 21.8, 6.5], [16.6, 19.8, 6.5], [20.5, 11.6, 9.4], TILES, t);
  const south = m.walls([[-29, -18.8], [-28.3, -23.7], [2.6, -21], [2.7, -21.4], [8.5, -20.9], [8.5, -20.4], [22.3, -20.1], [24, -18.8]], 0, 7.4, PALE, { cap: null });
  for (const i of [1, 5]) south[i]!.row(i > 1 ? 3 : 7, (u) => south[i]!.window(u, 2.6, 1.3, 2.7, { top: 'round', frame: TRIM, panes: [2, 3], bars: TRIM }));
  m.quad([-28.7, -24.1, 7.3], [2.6, -21.4, 7.3], [2.6, -18.8, 9.2], [-29, -18.8, 9.2], TILES, t);
  m.quad([2.6, -21.7, 7.3], [22.6, -20.5, 7.3], [24.2, -18.8, 9.2], [2.6, -18.8, 9.2], TILES, t);
  for (const [x, yy, r] of [[-21.6, 15.4, 3.7], [5.4, -18, 3.1]] as const) {
    const ring = circle(x, yy, r, 24);
    m.walls(ring, 0, 10, PALE, { cap: null });
    m.fine(() => {
      for (let i = 0; i < 8; i++) m.at(x, yy, i * 45 + 22, () => m.faces([[r - 0.02, -0.45], [r - 0.02, 0.45]])[0]!.slab(opening(0.45, 7.4, 0.9, 1.5, 'round'), 0.04, DARK, 0));
    });
    cornice(m, ring, 9.5, 10, 0.35, TRIM);
    dome(m, x, yy, 10, r + 0.2, 2.8, skin(0x5d7468, 'seams'), { ribs: 8, top: 0.9, sides: 24 });
    lantern(m, x, yy, 12.7, 15.4, 0.75, TRIM, skin(0x5d7468, 'seams'), 1.3, 6);
  }

  // The front on the street, in three storeys that get narrower.
  const ring: Point[] = [[32.6, -10.9], [34.8, -10.9], [34.7, 7.2], [32.6, 7.2]];
  const c = -1.85;
  const low = m.walls(ring, 0, 19.4, CREAM, { cap: RED })[1]!;
  const middle = low.width / 2;
  low.trim(0, low.width, [[0.15, 0], [0.15, 1.6], [0, 1.8]], FOOT);
  low.trim(0, low.width, profile(CORNICE, 0.45, 9.4, 10.2), TRIM);
  for (const v of [-7.9, -5, 5, 7.9]) low.pilaster(middle + v, 1.8, 9.4, 1, 0.2, TRIM);
  for (const v of [-7.9, -6.1, -3, 3, 6.1, 7.9]) low.pilaster(middle + v, 10.4, 17.6, 0.75, Math.abs(v) === 3 ? 0.4 : 0.2, TRIM, 'leafy');
  low.recess(opening(middle, 10.9, 2.2, 5.9, 'round'), 0.15, shaded(CREAM, 0.97));
  low.slab(opening(middle, 10.7, 2.6, 6.3, 'round'), 0.08, TRIM, 0, [opening(middle, 10.9, 2.18, 5.88, 'round')]);
  for (const s of [-1, 1]) {
    const hollow = low.recess(opening(middle + s * 4.55, 11.3, 1.5, 3.9, 'round'), 0.45, CREAM);
    m.fine(() => hollow.at(middle + s * 4.55, 11.35, 0.35, () => saint(m, 0, 0, 0, 2.7, TRIM, 0, s > 0 ? 'down' : 'folded', 26)));
    low.window(middle + s * 6.4, 4, 1.2, 2.2, { frame: TRIM, panes: [2, 3], bars: TRIM });
  }
  cornice(m, ring, 17.6, 19.3, 0.75, TRIM, RED);
  const upper = rectangle(33.2, c - 4.4, 34.6, c + 4.4);
  const top = m.walls(upper, 19.4, 24.6, CREAM, { cap: RED, stands: false })[1]!;
  const mid = top.width / 2;
  top.recess(opening(mid, 20, 1.9, 3.7, 'round'), 0.12, shaded(CREAM, 0.97));
  for (const s of [-1, 1]) {
    for (const v of [1.7, 3.95]) top.pilaster(mid + s * v, 19.9, 24, 0.45, 0.16, TRIM, 'leafy');
    const hollow = top.recess(opening(mid + s * 2.85, 20.3, 1.05, 2.9, 'round'), 0.35, CREAM);
    m.fine(() => hollow.at(mid + s * 2.85, 20.35, 0.28, () => saint(m, 0, 0, 0, 2.05, TRIM, 0, s > 0 ? 'folded' : 'down', 24)));
    const low2 = low.width / 2;
    scroll(m, low, low2 + s * 5.4, 20.4, 0.95, 1.2, CREAM);
    low.slab([[low2 + Math.min(s * 4.3, s * 7.3), 19.4], [low2 + Math.max(s * 4.3, s * 7.3), 19.4], [low2 + Math.max(s * 4.3, s * 7.3), 20.2], [low2 + Math.min(s * 4.3, s * 7.3), 20.2]], -0.1, CREAM, -1.2);
    urn(m, 34.1, c - s * 8, 19.4, 1.8, VASE);
    // An angel of dark metal sits on either side of the bell.
    m.fine(() => m.at(34, c - s * 2.7, 0, () => m.sculpt(0.09, 0.08, () => {
      const d = -s;
      m.limb([0, 0, 25.6], [0, 0, 26.6], 0.3, 0.24, VASE);
      m.ball(0, 0, 27, 0.17, 0.17, 0.2, VASE);
      m.limb([0, 0, 25.6], [0.1, d * -0.6, 25.4], 0.17, 0.12, VASE);
      m.limb([0, d * 0.1, 26.5], [0, d * 0.95, 27.1], 0.16, 0.06, VASE);
      m.limb([0, d * 0.1, 26.3], [0, d * 0.8, 26], 0.13, 0.05, VASE);
      m.limb([0, 0, 26.5], [0.05, d * -0.7, 26.8], 0.09, 0.06, VASE);
    })));
  }
  m.moulding(upper, profile(CORNICE, 0.5, 24, 25), TRIM);
  // The small house for the bell.
  for (const s of [-1, 1]) m.box(33.5, c + s * 0.95 - 0.35, 34.5, c + s * 0.95 + 0.35, 24.6, 27.6, CREAM);
  const head = rectangle(33.4, c - 1.4, 34.6, c + 1.4);
  m.walls(head, 27.4, 28.2, CREAM, { cap: RED, stands: false });
  cornice(m, head, 27.9, 28.4, 0.35, TRIM, RED);
  m.box(33.6, c - 0.6, 34.4, c + 0.6, 28.4, 29.7, CREAM);
  m.moulding(rectangle(33.6, c - 0.6, 34.4, c + 0.6), profile(CORNICE, 0.25, 29.5, 29.9), TRIM);
  m.lathe(34, c, [[0.45, 25.7], [0.38, 25.8], [0.28, 26.3], [0.2, 26.6], [0.03, 26.7]], skin(0x3b3428, 'bronze'), { sides: 14 });
  ironCross(m, 34, c, 29.8, 2.2);
}

/** The bell tower: a square foot, three storeys with columns at the corners, and a small eight-sided one under the dome. */
function bellTower(m: Model): void {
  m.glow = 0.65;
  const wall = skin(0xeae0bf, 'plaster');
  const cap = skin(0x5d7367, 'seams');
  const base = rectangle(-6.5, -6.5, 6.5, 6.5);
  m.walls(base, 0, 15.6, wall, { cap: RED }).forEach((side) => {
    for (const u of [1.2, 11.8]) side.block(u - 1.35, 0, u + 1.35, 14.6, 0.45, wall);
    side.recess(circle(6.5, 12.4, 0.5, 16), 0.35, DARK);
    side.window(6.5, 3, 1.1, 1.7, { top: 'round', frame: null, glass: DARK, panes: [2, 3], bars: IRON });
    side.trim(0, 13, [[0.2, 0], [0.2, 2], [0, 2.2]], FOOT);
  });
  const corners = (h: number, out: number): Point[] => {
    const [a, b] = [h + out, h - 2.4];
    return [[-a, -a], [-b, -a], [-b, -h], [b, -h], [b, -a], [a, -a], [a, -b], [h, -b], [h, b], [a, b], [a, a], [b, a], [b, h], [-b, h], [-b, a], [-a, a], [-a, b], [-h, b], [-h, -b], [-a, -b]];
  };
  cornice(m, corners(6.5, 0.45), 14.6, 15.7, 0.5, TRIM, RED);
  const storeys = [
    { h: 6.15, low: 15.7, high: 29.5, round: true },
    { h: 5.85, low: 29.5, high: 40.3, round: false },
    { h: 5.55, low: 40.3, high: 50.3, round: false },
  ];
  storeys.forEach(({ h, low, high, round }, k) => {
    const ring = rectangle(-h, -h, h, h);
    const top = high - 2.1;
    m.walls(ring, low, high, wall, { cap: RED, stands: false }).forEach((side) => {
      const u = h;
      const tall = k === 1 ? 5.4 : 4.6;
      const z = low + (round ? 2 : 1.7);
      side.window(u, z, 1.75, tall, { top: 'round', frame: TRIM, glass: DARK, panes: [2, 5], bars: IRON, depth: 0.5 });
      if (k < 2) pediment(side, u - 1.45, u + 1.45, z + tall + 0.75, z + tall + 1.45, 0.25, 0.14, TRIM, wall);
      else side.slab([[u - 1.4, z + tall - 0.4], [u + 1.4, z + tall - 0.4], [u + 1.4, z + tall + 0.6], [u + 0.7, z + tall + 1.1], [u - 0.7, z + tall + 1.1], [u - 1.4, z + tall + 0.6]], 0.08, TRIM, 0, [[[u - 1.05, z + tall - 0.38], [u + 1.05, z + tall - 0.38], [u + 0.6, z + tall + 0.35], [u - 0.6, z + tall + 0.35]]]);
      if (round) {
        side.recess(circle(u, z + tall + 2.55, 0.55, 18), 0.35, DARK);
        side.slab(circle(u, z + tall + 2.55, 0.78, 20), 0.12, TRIM, 0, [circle(u, z + tall + 2.55, 0.56, 20)]);
      }
      for (const e of [0.35, 2 * h - 0.35]) side.recess(rectangle(e < h ? 2.4 : 2 * h - 3.3, low + 1.9, e < h ? 3.3 : 2 * h - 2.4, top - 1), 0.06, shaded(wall, 0.97));
      for (const v of [0.25, 1.45, 2 * h - 1.45, 2 * h - 0.25]) {
        side.block(v - 0.62, low, v + 0.62, low + 1.3, 0.42, TRIM);
        if (k === 2) halfColumn(m, side, v, low + 1.3, top, 0.36, 0.4);
        else side.pilaster(v, low + 1.3, top, 0.95, 0.35, TRIM, 'leafy');
      }
    });
    const bent = corners(h, 0.4);
    m.moulding(bent, [[0.05, top], [0.05, top + 0.35], [0.15, top + 0.4], [0.15, top + 0.6], [0, top + 0.65]], TRIM);
    m.walls(bent, top, high - 0.05, wall, { cap: RED, stands: false });
    cornice(m, bent, high - 1.05, high, 0.7, TRIM, RED);
    m.moulding(corners(h, 0.3), [[0.1, low + 0.9], [0.22, low + 1.05], [0.22, low + 1.3], [0, low + 1.35]], TRIM);
  });

  // The top storey stands back behind a low wall with vases.
  const edge = 5.4;
  for (const side of m.faces(rectangle(-edge, -edge, edge, edge))) {
    side.block(0, 50.3, 3.7, 51.4, 0, TRIM, -0.5).block(7.1, 50.3, 10.8, 51.4, 0, TRIM, -0.5);
    m.fine(() => {
      side.at(5.4, 0, -0.2, () => {
        m.box(-1.7, -0.03, 1.7, 0.03, 51.35, 51.42, IRON);
        for (let i = -8; i <= 8; i++) m.box(i * 0.2 - 0.02, -0.02, i * 0.2 + 0.02, 0.02, 50.3, 51.35, IRON);
        for (let i = -4; i < 4; i++) m.ball(i * 0.4 + 0.2, 0, 50.85, 0.16, 0.03, 0.16, IRON, { detail: 8 });
      });
    });
  }
  const eight = (a: number, b: number): Point[] => [[-b, -a], [b, -a], [a, -b], [a, b], [b, a], [-b, a], [-a, b], [-a, -b]];
  const small = eight(4, 2.35);
  m.walls(small, 50.3, 57.2, wall, { cap: RED, stands: false }).forEach((side, i) => {
    const u = side.width / 2;
    if (i % 2) {
      for (const v of [u - 0.75, u + 0.75]) side.pilaster(v, 51, 56, 0.65, 0.5, TRIM, 'leafy');
      return;
    }
    side.window(u, 50.8, 1.75, 4.2, { top: 'round', frame: TRIM, glass: DARK, panes: [3, 6], bars: IRON, depth: 0.4 });
    side.slab(opening(u, 50.6, 2.9, 5.3, 'low'), 0.12, TRIM, 0, [opening(u, 50.65, 2.1, 4.6, 'round')]);
    for (const v of [0.35, side.width - 0.35]) side.pilaster(v, 51, 56, 0.6, 0.2, TRIM, 'leafy');
  });
  m.moulding(small, [[0.25, 56], [0.25, 56.25], [0.35, 56.3], [0.35, 56.5], [0.1, 56.6]], TRIM);
  cornice(m, small, 56.5, 57.4, 0.6, TRIM, RED);
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    m.box(dx * 4.95 - 0.5, dy * 4.95 - 0.5, dx * 4.95 + 0.5, dy * 4.95 + 0.5, 50.3, 51.6, TRIM);
    urn(m, dx * 4.95, dy * 4.95, 51.6, 2.7, TRIM);
    m.box(dx * 3.35 - 0.45, dy * 3.35 - 0.45, dx * 3.35 + 0.45, dy * 3.35 + 0.45, 57.2, 58, TRIM);
    urn(m, dx * 3.35, dy * 3.35, 58, 2.6, VASE);
  }
  // The dome, with an oval window on each of its four sides.
  m.lathe(0, 0, [[3.75, 57.5], [3.75, 58.3], [3.55, 59.6], [3.05, 60.9], [2.2, 62], [1.3, 62.7], [0.75, 63]], cap, { sides: 24, roof: true });
  for (let i = 0; i < 4; i++) {
    m.at(0, 0, i * 90, () => {
      const [side] = m.faces([[3.85, -1.7], [3.85, 1.7]]);
      const hump = [[0, 57.4], [3.4, 57.4], [3.4, 58.4], [3, 59.2], [2.9, 60.1], [2.3, 60.9], [1.7, 61.1], [1.1, 60.9], [0.5, 60.1], [0.4, 59.2], [0, 58.4]] as const;
      side!.slab([...hump], 0, wall, -2.4);
      const oval = (a: number, b: number) => Array.from({ length: 20 }, (_, k) => [1.7 + a * Math.cos((k / 10) * Math.PI), 59.5 + b * Math.sin((k / 10) * Math.PI)] as const);
      side!.slab(oval(0.95, 0.75), 0.14, TRIM, 0).slab(oval(0.72, 0.54), 0.16, DARK, 0.14);
      for (let k = 2; k < 10; k++) side!.slab([hump[k]!, hump[k + 1]!, [hump[k + 1]![0], hump[k + 1]![1] - 0.2], [hump[k]![0], hump[k]![1] - 0.2]], 0.28, TRIM, -2.4);
    });
  }
  m.lathe(0, 0, [[1.05, 62.7], [0.7, 63.05], [0.45, 63.4], [0.28, 64.4], [0.34, 64.5], [0.1, 64.6]], cap, { sides: 12 });
  m.ball(0, 0, 65.2, 0.72, 0.72, 0.66, skin(0xc79a3a, 'gold'), { detail: 18 });
  topCross(m, 0, 0, 65.7, 3.3, IRON, 45);
  ironCross(m, 0, 0, 66, 2.6);
}

/** Three sides of the Great Courtyard: the Aula Parva, the southern wing, and the northern one with three rows of arches. */
function university(m: Model): void {
  m.glow = 0.5;
  // Drawn from the middle of the courtyard, while its place on the map is the Aula Parva.
  m.at(-8.7, 20, 0, () => courtyard(m));
}

function courtyard(m: Model): void {
  aula(m);
  const wall = skin(0xe3cfa0, 'plaster');
  const t = { roof: true };

  // The southern wing, open below.
  const south: Point[] = [[-28.5, -23.4], [-20.2, -45.3], [-18.2, -46.7], [6.4, -43.2], [13.2, -40.4], [3.8, -20.8]];
  const eaves = 12.4;
  m.walls(south, 0, eaves, wall, { cap: null }).forEach((side, i) => {
    if (side.width < 3) return;
    if (i === 5) {
      side.row(7, (u) => {
        side.recess(opening(u, 0, 2.9, 3.9, 'round'), 1.4, shaded(wall, 0.75));
        crowned(side, u, 5.6, 1.15, 2, TRIM, { panes: [2, 3], bars: TRIM, style: 'triangle' });
        side.window(u, 9.1, 1.15, 1.9, { frame: TRIM, panes: [2, 3], bars: TRIM });
      });
      side.trim(0, side.width, [[0, 4.6], [0.12, 4.68], [0.12, 4.85], [0, 4.95]], TRIM);
    } else side.row(Math.max(1, Math.round(side.width / 4)), (u) => { for (const z of [1.4, 5.4, 9]) side.window(u, z, 1.1, 1.9, { frame: TRIM, panes: [2, 3], bars: TRIM }); });
  });
  cornice(m, south, 11.6, eaves, 0.5, TRIM);
  m.faces(south).forEach((side) => dentils(side, 11.45, 0.18, 0.2, 0.4, TRIM));
  const s = grow(south, 0.5);
  const [r0, r1] = [[-17.5, -33.6, 19], [3.5, -31.4, 19]] as const;
  m.quad([...s[5]!, eaves], [...s[0]!, eaves], r0, r1, TILES, t);
  m.triangle([...s[0]!, eaves], [...s[1]!, eaves], r0, TILES, t);
  m.triangle([...s[1]!, eaves], [...s[2]!, eaves], r0, TILES, t);
  m.quad([...s[2]!, eaves], [...s[3]!, eaves], r1, r0, TILES, t);
  m.triangle([...s[3]!, eaves], [...s[4]!, eaves], r1, TILES, t);
  m.triangle([...s[4]!, eaves], [...s[5]!, eaves], r1, TILES, t);

  // The northern wing.
  const pale = skin(0xe9e1cd, 'plaster');
  const north: Point[] = [[-21.4, 22.1], [7.5, 20], [21.9, 18.9], [22.1, 22.1], [17.5, 23.6], [20.4, 34.6], [-20.3, 35.6]];
  const top = 14.5;
  m.walls(north, 0, top, pale, { cap: null }).forEach((side, i) => {
    if (side.width < 9) return;
    if (i > 1) {
      side.row(Math.round(side.width / 4), (u) => { for (const z of [1.5, 6, 10.6]) side.window(u, z, 1.2, 2, { frame: TRIM, panes: [2, 3], bars: TRIM }); });
      return;
    }
    const count = Math.round(side.width / 3.7);
    const step = side.width / count;
    side.row(count, (u) => {
      for (const [z, h, deep] of [[0, 4.1, 1.8], [5.5, 3.6, 1.2], [10.1, 3.1, 1.2]] as const) {
        const back = side.recess(opening(u, z, 2.5, h, 'round'), deep, shaded(pale, 0.86), pale);
        if (z) {
          back.window(u, z + 0.9, 1.1, h - 1.5, { panes: [2, 3], bars: TRIM, frame: null });
          side.block(u - 1.25, z, u + 1.25, z + 0.85, -0.25, pale, -0.4);
          side.trim(u - 1.3, u + 1.3, [[-0.2, z + 0.75], [0.04, z + 0.8], [0.04, z + 0.92], [-0.2, z + 0.94]], TRIM);
        }
        side.slab(opening(u, z + (z ? 0.95 : 0), 2.9, h + 0.22 - (z ? 0.95 : 0), 'round'), 0.08, TRIM, 0, [opening(u, z + (z ? 0.95 : 0), 2.52, h + 0.02 - (z ? 0.95 : 0), 'round')]);
      }
    });
    for (let k = 0; k <= count; k++) {
      const u = Math.min(side.width - 0.35, Math.max(0.35, k * step));
      for (const [z0, z1] of [[0.6, 4.6], [5.6, 9.2], [10.2, 13.4]] as const) side.pilaster(u, z0, z1, 0.6, 0.2, TRIM);
      side.block(u - 0.45, 0, u + 0.45, 0.6, 0.3, FOOT);
    }
    for (const z of [4.6, 9.2]) side.trim(0, side.width, profile(CORNICE, 0.4, z, z + 0.7), TRIM);
  });
  cornice(m, north, 13.4, top, 0.8, TRIM);
  const e = grow(north, 0.7);
  const [q0, q1] = [[-14.5, 28.7, 19.5], [13, 27.2, 19.5]] as const;
  m.quad([...e[0]!, top], [...e[1]!, top], q1, q0, TILES, t);
  m.triangle([...e[1]!, top], [...e[2]!, top], q1, TILES, t);
  m.triangle([...e[2]!, top], [...e[3]!, top], q1, TILES, t);
  m.triangle([...e[3]!, top], [...e[4]!, top], q1, TILES, t);
  m.triangle([...e[4]!, top], [...e[5]!, top], q1, TILES, t);
  m.quad([...e[5]!, top], [...e[6]!, top], q0, q1, TILES, t);
  m.triangle([...e[6]!, top], [...e[0]!, top], q0, TILES, t);
  m.fine(() => {
    for (const x of [-9, 1, 9]) {
      m.box(x - 0.5, 28.6, x + 0.5, 29.6, 18, 20.8, pale);
      m.moulding(rectangle(x - 0.5, 28.6, x + 0.5, 29.6), [[0, 20.4], [0.15, 20.5], [0.15, 20.75], [0, 20.8]], RED);
    }
  });
}

/** The Aula Parva: a plain front with a big half-round window. */
function aula(m: Model): void {
  const wall = skin(0xddd1ae, 'plaster');
  const plan: Point[] = [[1.3, -12.8], [3.8, -20.8], [13.3, -40.4], [21.8, -36.8], [17.5, -26.7], [16.6, -23.9], [19.2, -22.8], [14.9, -11.7]];
  const high = 12.9;
  const front = m.walls(plan, 0, high, wall, { cap: RED })[7]!;
  const u = front.width / 2;
  for (const [a, b] of [[0, u - 1.3], [u + 1.3, front.width]] as const) front.block(a, 0, b, 2.2, 0.08, skin(0xc9aa98, 'plaster'));
  cornice(m, plan, 11.9, high, 0.55, TRIM);
  front.trim(0, front.width, [[0, 10.9], [0.1, 10.95], [0.1, 11.05], [0, 11.1]], TRIM);
  // The door between two flat pillars with a pediment, and two figures in hollows.
  front.door(u, 0.15, 2.1, 4.8, skin(0x3d3028, 'boards'), { frame: TRIM, depth: 0.5 });
  for (const s of [-1, 1]) {
    front.pilaster(u + s * 1.85, 0.4, 6.6, 0.6, 0.22, TRIM);
    const v = u + s * 4.1;
    const hollow = front.recess(opening(v, 2.35, 1.5, 3.3, 'round'), 0.55, shaded(wall, 0.92));
    m.fine(() => hollow.at(v, 2.4, 0.4, () => {
      m.box(-0.45, -0.3, 0.45, 0.35, 0, 0.3, TRIM);
      saint(m, 0, 0, 0.3, 2.5, skin(0xf0eee8), 0, s > 0 ? 'raised' : 'down', 34);
    }));
    m.fine(() => front.at(u + s * 2.75, 6.1, 0.55, () => {
      m.limb([0, 0.5, 0.5], [0, 0, 0.75], 0.03, 0.03, IRON, 5);
      m.lathe(0, 0, [[0.1, 0], [0.2, 0.5], [0.02, 0.75]], skin(0xe9dcae, 'lamp'), { sides: 6 });
    }));
  }
  front.trim(u - 2.3, u + 2.3, profile(CORNICE, 0.4, 6.6, 7.2), TRIM);
  pediment(front, u - 2.6, u + 2.6, 7.25, 8.9, 0.42, 0.24, TRIM, wall);
  front.slab(rectangle(u - 5, 9.4, u + 5, 10.4), 0.05, TRIM, 0, [rectangle(u - 4.9, 9.5, u + 4.9, 10.3)]);
  words(m, front, 'ALMA MATER VILNENSIS', u, 9.68, 0.44, skin(0x6f6650));
  // The gable: a half circle with a window, and curves that run out to the corners.
  const [r, z] = [5.1, high + 0.05];
  const curve: Point[] = [[u + 7, z], ...Array.from({ length: 5 }, (_, i) => [u + 6.9 - i * 0.42, z + 0.12 + (i / 4) ** 1.6 * 1.55] as const), ...Array.from({ length: 21 }, (_, i) => [u + r * Math.cos(0.33 + (i / 20) * (Math.PI - 0.66)), z + 0.2 + 1.24 * r * Math.sin(0.33 + (i / 20) * (Math.PI - 0.66))] as const), ...Array.from({ length: 5 }, (_, i) => [u - 5.22 - i * 0.42, z + 0.12 + ((4 - i) / 4) ** 1.6 * 1.55] as const), [u - 7, z]];
  const half = (radius: number, steps = 24): Point[] => [[u + radius, z + 0.12], ...Array.from({ length: steps - 1 }, (_, i) => [u + radius * Math.cos(((i + 1) / steps) * Math.PI), z + 0.12 + radius * Math.sin(((i + 1) / steps) * Math.PI)] as const), [u - radius, z + 0.12]];
  front.slab(curve, 0, wall, -0.6, [half(4.15)]);
  front.slab(half(4.15), -0.35, skin(0x4d565b, 'glass'), -0.4);
  m.fine(() => {
    const pale = skin(0xc9c5ba);
    for (let i = 1; i < 16; i++) {
      const a = (i / 16) * Math.PI;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      m.limb(front.point(u + ca * 0.8, z + 0.12 + sa * 0.8, -0.33), front.point(u + ca * 4.1, z + 0.12 + sa * 4.1, -0.33), 0.035, 0.035, pale, 4);
    }
    for (const q of [0.8, 1.7, 2.6, 3.4]) for (let i = 0; i < 16; i++) m.limb(front.point(u + q * Math.cos((i / 16) * Math.PI), z + 0.12 + q * Math.sin((i / 16) * Math.PI), -0.33), front.point(u + q * Math.cos(((i + 1) / 16) * Math.PI), z + 0.12 + q * Math.sin(((i + 1) / 16) * Math.PI), -0.33), 0.03, 0.03, pale, 4);
  });
  for (let i = 0; i + 1 < curve.length; i++) {
    const [a, b] = [curve[i]!, curve[i + 1]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nu, nz] = [(-(b[1] - a[1]) / length) * -1, ((b[0] - a[0]) / length) * -1];
    for (const [d0, d1, out] of [[-0.35, 0, 0.18], [0, 0.32, 0.45]] as const) {
      const quad: Point[] = [[a[0] + nu * d0, a[1] + nz * d0], [a[0] + nu * d1, a[1] + nz * d1], [b[0] + nu * d1, b[1] + nz * d1], [b[0] + nu * d0, b[1] + nz * d0]];
      front.slab(quad, out, TRIM, -0.6);
    }
  }
  // A roof like half a barrel runs back from it.
  const [p, q] = [front.point(0, 0, -0.5), front.point(front.width, 0, -0.5)];
  const [dx, dy] = [(p[1] - q[1]) / front.width, (q[0] - p[0]) / front.width];
  for (let i = 0; i + 1 < curve.length; i++) {
    const place = ([v, zz]: Point, back: number) => {
      const f = v / front.width;
      return [p[0] + (q[0] - p[0]) * f + dx * -back, p[1] + (q[1] - p[1]) * f + dy * -back, zz] as const;
    };
    const [a, b] = [curve[i]!, curve[i + 1]!];
    m.quad(place(a, 0), place(a, -14), place(b, -14), place(b, 0), RED, { roof: true });
  }
}

export const VILNIUS_UNIVERSITY: readonly Landmark[] = [
  {
    id: 'vilnius-st-johns',
    name: "St Johns' Church",
    localName: 'Šv. Jonų bažnyčia',
    also: ["St John's Church", 'Church of St John the Baptist and St John the Evangelist', 'Šv. Jono Krikštytojo ir šv. Jono apaštalo ir evangelisto bažnyčia'],
    town: 'Vilnius',
    site: { latitude: 54.6826859, longitude: 25.2885541 },
    placedBy: 'overture',
    axis: 4.6,
    front: 200,
    distance: 48,
    made: 'Begun in 1387, its Baroque front 1738 to 1749',
    about: 'The church of the university. Its front is a wall of columns that seems to move in waves.',
    height: { metres: 38.5, mast: 2.8, from: 'photos', range: [35, 42] },
    guessed: 'the sides of the church and its roof',
    replaces: [{ latitude: 54.6826859, longitude: 25.2885541 }],
    build: saintJohns,
  },
  {
    id: 'vilnius-st-johns-bell-tower',
    name: "Bell tower of St Johns' Church",
    localName: 'Šv. Jonų bažnyčios varpinė',
    also: ["St John's bell tower", 'Šv. Jonų varpinė', 'University bell tower'],
    town: 'Vilnius',
    site: { latitude: 54.6823443, longitude: 25.2881192 },
    placedBy: 'overture',
    axis: 23.7,
    front: 135,
    distance: 62,
    made: '16th and 18th century',
    about: 'The tallest building in the Old Town, now a viewpoint. A pendulum that shows how the Earth turns hangs inside it.',
    height: { metres: 69, from: 'published', source: 'wikipedia', page: 'https://en.wikipedia.org/wiki/Church_of_St._Johns,_Vilnius' },
    measured: 'the heights of its storeys, from photos',
    replaces: [{ latitude: 54.6823443, longitude: 25.2881192 }],
    build: bellTower,
  },
  {
    id: 'vilnius-university',
    name: 'Vilnius University',
    localName: 'Vilniaus universitetas',
    also: ['Great Courtyard', 'Didysis kiemas', 'Aula Parva', 'Mažoji aula', 'P. Skargos kiemas'],
    town: 'Vilnius',
    site: { latitude: 54.6824072, longitude: 25.2878397 },
    placedBy: 'overture',
    axis: 4.6,
    front: 94.6,
    court: true,
    distance: 27,
    made: 'Founded in 1579, the Aula Parva is from the 19th century',
    about: 'The oldest university in Lithuania. This is its Great Courtyard, with the Aula Parva next to the bell tower. The other courtyards are drawn as plain blocks.',
    height: { metres: 19.5, from: 'photos and shadow' },
    guessed: 'the rows of arches on the north side and all sides that face away from the courtyard',
    replaces: [{ latitude: 54.6823566, longitude: 25.28789 }, { latitude: 54.6828352, longitude: 25.2876674 }, { latitude: 54.6822727, longitude: 25.2876021 }],
    build: university,
  },
];

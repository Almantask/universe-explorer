import { circle, rectangle, skin, type Model, type Point, type Point3, type Skin } from './model';

export const GRANITE = skin(0x9a958d, 'rough');
export const DARK_GRANITE = skin(0x2b2c2e);
export const BRONZE = skin(0x4c5a4c, 'bronze');
export const METAL = skin(0x7c8589, 'seams');
export const DARK_METAL = skin(0x3b3f42, 'seams');
export const GOLD = skin(0xc79a3a, 'gold');
export const PAVING = skin(0xa59c90, 'cobbles');
export const GRASS = skin(0x5f7a3c, 'leaves');
export const WATER = skin(0x5d7f8c);
export const DARK = skin(0x1b1a19);
export const WHITE = skin(0xe9e6de);

/** A square block of stone with its middle at a place. Unless it is only for show, it cannot be walked through. */
export function block(m: Model, x: number, y: number, width: number, depth: number, low: number, high: number, look: Skin, stands = true): void {
  m.walls(rectangle(x - width / 2, y - depth / 2, x + width / 2, y + depth / 2), low, high, look, { stands: stands && low <= 0 });
}

/** Steps up to something, the lowest first, each `inset` further in. Low enough to walk over. */
export function steps(m: Model, x: number, y: number, width: number, depth: number, count: number, rise: number, inset: number, look: Skin): void {
  for (let i = 0; i < count; i++) block(m, x, y, width - 2 * inset * i, depth - 2 * inset * i, i * rise, (i + 1) * rise, look, false);
}

/** A person in a long robe or cloak, facing -y, standing at a height. */
export function robed(m: Model, x: number, y: number, z: number, height: number, look: Skin, { head = look, arms = 'down', hood = false }: { head?: Skin; arms?: 'down' | 'folded' | 'raised'; hood?: boolean } = {}): void {
  const h = height;
  const at = (dx: number, dy: number, dz: number): Point3 => [x + dx * h, y + dy * h, z + dz * h];
  m.lathe(x, y, ([[0.16, 0], [0.145, 0.2], [0.125, 0.45], [0.115, 0.6], [0.13, 0.74], [0.1, 0.82], [0.04, 0.86]] as const).map(([r, up]) => [r * h, z + up * h] as const), look, { sides: 14 });
  m.ball(...at(0, 0, 0.78), 0.155 * h, 0.09 * h, 0.065 * h, look);
  m.ball(...at(0, -0.01, 0.925), 0.055 * h, 0.065 * h, 0.075 * h, head);
  if (hood) m.ball(...at(0, 0.02, 0.92), 0.08 * h, 0.08 * h, 0.1 * h, look);
  for (const side of [-1, 1]) {
    const shoulder = at(0.14 * side, 0, 0.77);
    if (arms === 'raised') {
      m.limb(shoulder, at(0.24 * side, -0.04, 0.9), 0.035 * h, 0.03 * h, look);
      m.limb(at(0.24 * side, -0.04, 0.9), at(0.2 * side, -0.06, 1.08), 0.03 * h, 0.022 * h, look);
    } else {
      const elbow = at(0.18 * side, -0.02, 0.58);
      m.limb(shoulder, elbow, 0.04 * h, 0.033 * h, look);
      m.limb(elbow, arms === 'folded' ? at(0.03 * side, -0.15, 0.62) : at(0.16 * side, -0.06, 0.42), 0.033 * h, 0.024 * h, look);
    }
  }
}

/** Head and shoulders, facing -y. */
export function bust(m: Model, x: number, y: number, z: number, height: number, look: Skin): void {
  const h = height;
  m.lathe(x, y, [[0.2 * h, z], [0.22 * h, z + 0.08 * h]], look, { sides: 12 });
  m.ball(x, y, z + 0.24 * h, 0.44 * h, 0.23 * h, 0.2 * h, look, { detail: 16 });
  m.limb([x, y, z + 0.3 * h], [x, y - 0.03 * h, z + 0.56 * h], 0.15 * h, 0.13 * h, look, 10);
  m.ball(x, y - 0.04 * h, z + 0.72 * h, 0.18 * h, 0.21 * h, 0.27 * h, look, { detail: 14 });
  // Hair, brow, nose, and a collar.
  m.ball(x, y + 0.03 * h, z + 0.82 * h, 0.2 * h, 0.21 * h, 0.17 * h, look, { detail: 12 });
  m.ball(x, y - 0.22 * h, z + 0.78 * h, 0.12 * h, 0.04 * h, 0.03 * h, look, { detail: 8 });
  m.ball(x, y - 0.25 * h, z + 0.7 * h, 0.03 * h, 0.05 * h, 0.06 * h, look, { detail: 6 });
  m.box(x - 0.13 * h, y - 0.22 * h, x + 0.13 * h, y - 0.1 * h, z + 0.36 * h, z + 0.44 * h, look);
}

/** A square tower's pointed roof: straight sides up to a tip, with a ball and a cross. */
export function steeple(m: Model, ring: Point[], low: number, high: number, look: Skin, cross: number, gilt: Skin = GOLD): void {
  m.spire(ring, low, high, look);
  const x = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
  const y = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
  m.ball(x, y, high, cross * 0.12, cross * 0.12, cross * 0.12, gilt, { detail: 8 });
  m.cross(x, y, high, cross, gilt, cross * 0.035);
}

/** A wall that ends in steps, `width` wide at the bottom, with its middle at `x`. It stands between y0 and y1. */
export function steppedGable(m: Model, x: number, y0: number, y1: number, width: number, low: number, high: number, count: number, look: Skin, cap: Skin = look): void {
  for (let i = 0; i < count; i++) {
    const half = (width / 2) * (1 - i / count);
    const [from, to] = [low + ((high - low) * i) / count, low + ((high - low) * (i + 1)) / count];
    m.box(x - half, y0, x + half, y1, from, to, look);
    m.box(x - half - 0.08, y0 - 0.08, x + half + 0.08, y1 + 0.08, to, to + 0.14, cap);
  }
}

/** A round column, on a square foot and under a square top. */
export function column(m: Model, x: number, y: number, low: number, high: number, radius: number, look: Skin): void {
  m.box(x - radius * 1.4, y - radius * 1.4, x + radius * 1.4, y + radius * 1.4, low, low + radius * 0.7, look);
  m.lathe(x, y, [[radius, low], [radius * 0.98, low + (high - low) * 0.4], [radius * 0.84, high - radius]], look, { sides: 14 });
  m.lathe(x, y, [[radius * 0.84, high - radius], [radius * 1.3, high - radius * 0.4]], look, { sides: 14 });
  m.box(x - radius * 1.4, y - radius * 1.4, x + radius * 1.4, y + radius * 1.4, high - radius * 0.4, high, look);
}

/** A railing of small posts along a level line, with a handrail. */
export function balustrade(m: Model, line: Point[], z: number, height: number, look: Skin, { closed = false, spacing = 0.45 } = {}): void {
  const count = closed ? line.length : line.length - 1;
  for (let i = 0; i < count; i++) {
    const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    m.at(a[0], a[1], angle, () => {
      m.box(0, -0.12, length, 0.12, z, z + 0.12, look);
      m.box(-0.05, -0.14, length + 0.05, 0.14, z + height - 0.14, z + height, look);
      m.box(-0.2, -0.2, 0.2, 0.2, z, z + height + 0.12, look);
      const posts = Math.max(1, Math.round(length / spacing));
      const [low, tall] = [z + 0.12, height - 0.26];
      if (m.detail === 'far') m.box(0, -0.05, length, 0.05, low, low + tall, look);
      m.fine(() => {
        for (let k = 1; k < posts; k++) m.lathe((k * length) / posts, 0, ([[0.08, 0], [0.045, 0.12], [0.105, 0.34], [0.045, 0.74], [0.085, 1]] as const).map(([r, up]) => [r, low + up * tall] as const), look, { sides: 5 });
      });
    });
  }
}

/** A rounded mound, solid enough to climb. */
export function mound(m: Model, x: number, y: number, radius: number, height: number, look: Skin): void {
  const rings = [1, 0.85, 0.65, 0.42, 0.2, 0.001];
  m.lathe(x, y, rings.map((r) => [r * radius, -0.3 + (height + 0.3) * Math.cos((r * Math.PI) / 2) ** 0.8] as const), look, { sides: 28 });
}

/** A flat round or many-sided floor, a hand above the ground. */
export function floor(m: Model, x: number, y: number, radius: number, z: number, look: Skin, sides = 28): void {
  m.walls(circle(x, y, radius, sides), 0, z, look, { stands: false });
}

/** An animal on four legs, its head towards +x: a barrel of a body, legs, and whatever the caller adds. */
export function legs(m: Model, x: number, z: number, length: number, height: number, thick: number, look: Skin, stride = 0.12): void {
  for (const [end, side] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const hip: Point3 = [x + (end * length) / 2, side * thick * 1.7, z + height];
    const knee: Point3 = [hip[0] + end * side * stride * height, hip[1], z + height * 0.45];
    const foot: Point3 = [hip[0] + end * side * stride * 0.4 * height, hip[1], z];
    m.limb(hip, knee, thick * 1.5, thick * 0.9, look);
    m.limb(knee, foot, thick * 0.9, thick * 0.7, look);
    m.box(foot[0] - thick, foot[1] - thick * 0.8, foot[0] + thick * 1.2, foot[1] + thick * 0.8, z, z + thick * 0.8, look);
  }
}

/** Words cut into a stone: too small to read, so only lines. */
export function lines(face: { width: number; block: (u0: number, z0: number, u1: number, z1: number, out: number, look: Skin) => unknown }, z: number, count: number, spacing: number, look: Skin): void {
  for (let i = 0; i < count; i++) {
    const half = face.width * (i % 2 ? 0.28 : 0.36);
    face.block(face.width / 2 - half, z - i * spacing, face.width / 2 + half, z - i * spacing + spacing * 0.4, 0.02, look);
  }
}

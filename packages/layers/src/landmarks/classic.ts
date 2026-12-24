import { circle, CORNICE, grow, opening, profile, shaded, skin, type Face, type Model, type Point, type Point3, type Skin } from './model';
import { GOLD, robed } from './parts';

/** Parts of churches and palaces: columns, pediments, domes, niches and the figures on them. */

/** A smooth round column with a swelling foot and a plain head. */
export function doric(m: Model, x: number, y: number, low: number, high: number, radius: number, look: Skin): void {
  const r = radius;
  m.box(x - r * 1.32, y - r * 1.32, x + r * 1.32, y + r * 1.32, low, low + r * 0.32, look);
  m.lathe(x, y, [[r * 1.26, low + r * 0.32], [r * 1.32, low + r * 0.42], [r * 1.26, low + r * 0.54], [r * 1.08, low + r * 0.6], [r * 1.12, low + r * 0.68], [r * 1, low + r * 0.8]], look, { sides: 24 });
  const top = high - r * 0.95;
  m.lathe(x, y, [[r, low + r * 0.8], [r * 0.985, low + (top - low) * 0.35], [r * 0.92, low + (top - low) * 0.7], [r * 0.83, top]], look, { sides: 24 });
  m.lathe(x, y, [[r * 0.83, top], [r * 0.92, top + r * 0.05], [r * 0.92, top + r * 0.12], [r * 0.84, top + r * 0.16], [r * 0.84, top + r * 0.4], [r * 0.95, top + r * 0.46], [r * 1.12, top + r * 0.62]], look, { sides: 24 });
  m.box(x - r * 1.18, y - r * 1.18, x + r * 1.18, y + r * 1.18, top + r * 0.62, high, look);
}

/** A round column whose head has leaves. */
export function leafy(m: Model, x: number, y: number, low: number, high: number, radius: number, look: Skin): void {
  const r = radius;
  const top = high - r * 2.2;
  m.box(x - r * 1.3, y - r * 1.3, x + r * 1.3, y + r * 1.3, low, low + r * 0.3, look);
  m.lathe(x, y, [[r * 1.25, low + r * 0.3], [r * 1.28, low + r * 0.42], [r * 1.08, low + r * 0.55], [r, low + r * 0.75], [r * 0.98, low + (top - low) * 0.4], [r * 0.85, top], [r * 0.95, top + r * 0.08], [r * 0.85, top + r * 0.16], [r * 0.9, top + r * 1.2], [r * 1.25, top + r * 1.85]], look, { sides: 18 });
  m.box(x - r * 1.25, y - r * 1.25, x + r * 1.25, y + r * 1.25, top + r * 1.85, high, look);
  m.fine(() => {
    for (const [row, count, reach] of [[0, 8, 1.15], [1, 8, 1.32]] as const) {
      for (let i = 0; i < count; i++) {
        m.at(x, y, (i + row / 2) * (360 / count), () => {
          const z = top + r * (0.2 + row * 0.62);
          const [w, h] = [r * 0.3, r * 0.78];
          const leaf: Point3[] = [[r * 0.9, -w, z], [r * 0.9, w, z], [r * reach, w * 0.8, z + h * 0.8], [r * (reach + 0.12), 0, z + h * 0.72], [r * reach, -w * 0.8, z + h * 0.8]];
          for (let k = 1; k + 1 < leaf.length; k++) {
            m.triangle(leaf[0]!, leaf[k]!, leaf[k + 1]!, look);
            m.triangle(leaf[0]!, leaf[k + 1]!, leaf[k]!, look);
          }
        });
      }
    }
  });
}

/** A low triangle over a front or a window, with a cornice on all three sides. `peak` is its highest point. */
export function pediment(face: Face, u0: number, u1: number, low: number, peak: number, out: number, thick: number, look: Skin, wall: Skin | null = look, back = 0): void {
  const middle = (u0 + u1) / 2;
  const rise = peak - low;
  const slope = rise / (middle - u0);
  const inner = thick * 1.1;
  if (wall) face.slab([[u0 + thick, low], [u1 - thick, low], [middle, peak - thick * slope]], back + 0.02, wall, back - 0.02);
  for (const [t, o] of [[thick, 0.62], [thick * 0.55, 1]] as const) {
    const t0 = t * Math.hypot(1, slope);
    face.slab([[u0, low], [u0 + (t0 / slope) * 0.9, low], [middle, peak - t0], [middle, peak]], back + out * o, look, back);
    face.slab([[u1 - (t0 / slope) * 0.9, low], [u1, low], [middle, peak], [middle, peak - t0]], back + out * o, look, back);
  }
  face.outside(back).trim(u0, u1, profile(CORNICE, out, low - inner, low), look);
}

/** Small blocks in a row under a cornice. */
export function dentils(face: Face, z: number, high: number, out: number, spacing: number, look: Skin, from = 0, to = face.width): void {
  const width = spacing * 0.5;
  face.row(Math.max(1, Math.round((to - from) / spacing)), (u) => face.block(u - width / 2, z, u + width / 2, z + high, out, look), from, to);
}

/** A frieze like on a Greek temple: groups of three upright bars, with something carved between them. */
export function triglyphs(m: Model, face: Face, low: number, high: number, spacing: number, look: Skin, carved = true): void {
  const count = Math.max(2, Math.round(face.width / spacing));
  const step = face.width / count;
  const [w, z0, z1] = [step * 0.36, low + 0.06, high - 0.08];
  m.fine(() => {
    for (let i = 0; i <= count; i++) {
      const u = Math.min(face.width - w / 2, Math.max(w / 2, i * step));
      for (const k of [-1, 0, 1]) face.block(u + (k * w) / 3 - w * 0.12, z0, u + (k * w) / 3 + w * 0.12, z1, 0.1, look);
      face.block(u - w / 2, z1 - 0.02, u + w / 2, z1 + 0.08, 0.13, look);
      if (!carved || i === count) continue;
      face.at((i + 0.5) * step, (z0 + z1) / 2, 0, () => {
        const r = (z1 - z0) * 0.3;
        m.ball(0, 0, 0, r, r * 0.4, r, look, { detail: 10 });
        m.ball(-r * 1.1, 0, -r * 0.3, r * 0.5, r * 0.3, r * 0.6, look, { detail: 7 });
        m.ball(r * 1.1, 0, r * 0.2, r * 0.5, r * 0.3, r * 0.6, look, { detail: 7 });
      });
    }
  });
}

/** A figure of a saint in a long robe, `height` metres tall, turned away from -y by some degrees. Its details are a `fineness`th of its height. */
export function saint(m: Model, x: number, y: number, z: number, height: number, look: Skin, turn = 0, arms: 'down' | 'folded' | 'raised' = 'folded', fineness = 24): void {
  m.at(x, y, turn, () => {
    m.sculpt(height / fineness, height / 60, () => {
      robed(m, 0, 0, z, height * 0.98, look, { arms });
      const h = height;
      // A cloak over one shoulder, a bent knee, hair and a beard.
      m.limb([0.13 * h, 0.02 * h, z + 0.76 * h], [-0.08 * h, -0.13 * h, z + 0.46 * h], 0.045 * h, 0.035 * h, look);
      m.limb([-0.08 * h, -0.13 * h, z + 0.46 * h], [-0.13 * h, -0.06 * h, z + 0.12 * h], 0.035 * h, 0.05 * h, look);
      m.limb([0.05 * h, -0.08 * h, z + 0.44 * h], [0.06 * h, -0.15 * h, z + 0.24 * h], 0.05 * h, 0.04 * h, look);
      m.limb([0.06 * h, -0.15 * h, z + 0.24 * h], [0.06 * h, -0.11 * h, z + 0.02 * h], 0.04 * h, 0.035 * h, look);
      m.ball(0, 0.025 * h, z + 0.935 * h, 0.06 * h, 0.058 * h, 0.07 * h, look);
      m.ball(0, -0.06 * h, z + 0.87 * h, 0.03 * h, 0.03 * h, 0.045 * h, look);
    });
  });
}

/** An arched hollow in a wall with a figure in it. `u` is its middle and `z` its foot. */
export function niche(m: Model, face: Face, u: number, z: number, width: number, height: number, look: Skin, figure: Skin | null = look): void {
  const depth = width * 0.42;
  const back = face.recess(opening(u, z, width, height, 'round'), depth, shaded(look, 0.94), look);
  if (!figure) return;
  m.fine(() => {
    face.block(u - width * 0.32, z, u + width * 0.32, z + height * 0.07, 0.04, look, -depth);
    back.at(u, z + height * 0.07, depth * 0.55, () => saint(m, 0, 0, 0, height * 0.78, figure, 0, z % 2 > 1 ? 'down' : 'folded'));
  });
}

/** A dome on a round foot, with ribs. `rise` is how high it is, and it ends in a flat ring of `top` metres. */
export function dome(m: Model, x: number, y: number, low: number, radius: number, rise: number, look: Skin, { ribs = 16, top = radius * 0.2, sides = 40, roof = true }: { ribs?: number; top?: number; sides?: number; roof?: boolean } = {}): void {
  const steps = 10;
  const last = Math.acos(Math.min(1, top / radius));
  const curve = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * last;
    return [radius * Math.cos(angle), low + rise * (Math.sin(angle) / Math.sin(last))] as const;
  });
  m.lathe(x, y, curve, look, { sides, roof });
  m.fine(() => {
    for (let i = 0; i < ribs; i++) {
      m.at(x, y, (i / ribs) * 360, () => {
        for (let k = 0; k < steps; k++) m.limb([curve[k]![0], 0, curve[k]![1]], [curve[k + 1]![0], 0, curve[k + 1]![1]], radius * 0.012 + 0.015, radius * 0.012 + 0.015, look, 5);
      });
    }
  });
}

/** The small open turret on top of a dome, with a cap, a gold ball and a cross. */
export function lantern(m: Model, x: number, y: number, low: number, high: number, radius: number, wall: Skin, roof: Skin, cross: number, openings = 8): void {
  const tall = high - low;
  const [sill, head] = [low + tall * 0.16, low + tall * 0.66];
  m.lathe(x, y, [[radius * 1.25, low], [radius * 1.25, low + tall * 0.07], [radius * 1.05, low + tall * 0.1], [radius * 1.05, sill]], wall, { sides: 20 });
  m.lathe(x, y, [[radius * 0.72, sill], [radius * 0.72, head]], skin(0x23282b, 'glass'), { sides: 16 });
  for (let i = 0; i < openings; i++) {
    m.at(x, y, (i / openings) * 360, () => {
      m.box(radius * 0.78, -radius * 0.13, radius * 1.02, radius * 0.13, sill, head, wall);
      m.fine(() => {
        m.box(radius * 0.74, -radius * 0.2, radius * 1.1, radius * 0.2, head - tall * 0.04, head, wall);
        m.lathe(radius * 1.12, 0, [[radius * 0.08, head + tall * 0.1], [radius * 0.12, head + tall * 0.13], [0.01, head + tall * 0.3]], wall, { sides: 6 });
      });
    });
  }
  m.lathe(x, y, [[radius * 1.02, head], [radius * 1.25, head + tall * 0.05], [radius * 1.25, head + tall * 0.1], [radius * 0.95, head + tall * 0.12]], wall, { sides: 20 });
  m.lathe(x, y, [[radius * 0.98, head + tall * 0.12], [radius * 0.85, head + tall * 0.2], [radius * 0.45, head + tall * 0.27], [radius * 0.16, high - 0.02], [radius * 0.1, high]], roof, { sides: 20 });
  topCross(m, x, y, high, cross);
}

/** A ball with a cross on it, whose arms end in small knobs. It is seen from the front along y, unless turned. */
export function topCross(m: Model, x: number, y: number, z: number, height: number, look: Skin = GOLD, turn = 0, knob = GOLD): void {
  if (height <= 0) return;
  const [ball, bar] = [height * 0.11, height * 0.022];
  m.ball(x, y, z + ball * 0.8, ball, ball, ball, knob, { detail: 12 });
  m.at(x, y, turn, () => {
    m.limb([0, 0, z + ball], [0, 0, z + height], bar, bar, look, 6);
    const arm = height * 0.2;
    m.limb([-arm, 0, z + height * 0.7], [arm, 0, z + height * 0.7], bar, bar, look, 6);
    m.fine(() => {
      for (const [dx, dz] of [[-arm, height * 0.7], [arm, height * 0.7], [0, height]] as const) m.ball(dx, 0, z + dz, bar * 2, bar * 2, bar * 2, look, { detail: 6 });
      for (let i = 0; i < 8; i++) {
        const [dx, dz] = [Math.cos((i + 0.5) * 0.785), Math.sin((i + 0.5) * 0.785)];
        m.limb([0, 0, z + height * 0.7], [dx * height * 0.11, 0, z + height * 0.7 + dz * height * 0.11], bar * 0.5, bar * 0.3, look, 4);
      }
    });
  });
}

/** A vase on a foot. */
export function urn(m: Model, x: number, y: number, z: number, height: number, look: Skin): void {
  const h = height;
  m.lathe(x, y, ([[0.16, 0], [0.16, 0.08], [0.07, 0.16], [0.09, 0.24], [0.24, 0.42], [0.27, 0.56], [0.2, 0.66], [0.13, 0.72], [0.18, 0.76], [0.1, 0.84], [0.06, 0.94], [0.005, 1]] as const).map(([r, up]) => [r * h, z + up * h] as const), look, { sides: 12 });
}

/** A mansion's or a church's window with a surround, a sill and a small roof over it. */
export function crowned(face: Face, u: number, z: number, width: number, height: number, trim: Skin, { panes = [2, 3], bars = skin(0x3a332d), style = 'flat' }: { panes?: readonly [number, number]; bars?: Skin; style?: 'flat' | 'triangle' } = {}): void {
  face.window(u, z, width, height, { frame: trim, panes, bars });
  const [half, top] = [width / 2 + 0.3, z + height + 0.28];
  if (style === 'triangle') pediment(face, u - half, u + half, top + 0.2, top + 0.2 + half * 0.5, 0.26, 0.16, trim, trim);
  else face.trim(u - half, u + half, profile(CORNICE, 0.24, top, top + 0.26), trim);
}

/** Walls that go round an eight-sided or other regular tower, with the first corner at an angle in degrees. */
export const regular = (x: number, y: number, radius: number, sides: number, from: number): Point[] => circle(x, y, radius, sides, from);

/** A cornice round an outline. */
export function cornice(m: Model, ring: Point[], low: number, high: number, out: number, look: Skin, roof?: Skin): void {
  m.moulding(ring, profile(CORNICE, out, low, high), look);
  // A thin sheet of metal keeps the rain off.
  if (roof) m.moulding(ring, [[out + 0.04, high - 0.02], [out + 0.04, high + 0.03], [-0.3, high + 0.22]], roof);
}

/** The outline of something with its corners cut off. */
export const grown = (ring: Point[], by: number): Point[] => grow(ring, by);

/** Letters as strokes on a sheet 4 wide and 6 high, for the words on gates and churches. */
const LETTERS: Record<string, readonly (readonly Point[])[]> = {
  A: [[[0, 0], [2, 6], [4, 0]], [[0.8, 2.2], [3.2, 2.2]]],
  B: [[[0, 0], [0, 6], [2.8, 6], [3.7, 5.2], [3.7, 4], [2.8, 3.2], [0, 3.2]], [[2.8, 3.2], [4, 2.3], [4, 0.9], [3, 0], [0, 0]]],
  C: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1]]],
  D: [[[0, 0], [0, 6], [2.4, 6], [4, 4.5], [4, 1.5], [2.4, 0], [0, 0]]],
  E: [[[3.6, 0], [0, 0], [0, 6], [3.6, 6]], [[0, 3], [2.8, 3]]],
  F: [[[0, 0], [0, 6], [3.6, 6]], [[0, 3], [2.8, 3]]],
  G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.4, 2.8]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [0, 2.4]], [[1.4, 3.6], [4, 0]]],
  L: [[[0, 6], [0, 0], [3.4, 0]]],
  M: [[[0, 0], [0.4, 6], [2, 1.5], [3.6, 6], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [[[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]]],
  P: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]],
  R: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[2, 3], [4, 0]]],
  S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3.2], [3, 2.8], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  Ž: [[[0, 6], [4, 6], [0, 0], [4, 0]], [[1, 8], [2, 7], [3, 8]]],
  Ė: [[[3.6, 0], [0, 0], [0, 6], [3.6, 6]], [[0, 3], [2.8, 3]], [[1.6, 7.2], [2.2, 7.2]]],
};

/** Words on a wall, with their middle at `u` and their foot at `z`. */
export function words(m: Model, face: Face, text: string, u: number, z: number, height: number, look: Skin, out = 0.02): void {
  m.fine(() => {
    const unit = height / 6;
    const step = 5.4 * unit;
    let at = u - (text.length * step - 1.4 * unit) / 2;
    for (const letter of text) {
      for (const line of LETTERS[letter] ?? []) {
        for (let i = 0; i + 1 < line.length; i++) {
          const [[u0, z0], [u1, z1]] = [line[i]!, line[i + 1]!];
          const size = Math.hypot(u1 - u0, z1 - z0) / 0.42;
          const [nu, nz] = [-(z1 - z0) / size, (u1 - u0) / size];
          face.shape(([[u0 - nu, z0 - nz], [u1 - nu, z1 - nz], [u1 + nu, z1 + nz], [u0 + nu, z0 + nz]] as const).map(([a, b]) => [at + a * unit, z + b * unit] as const), out, look);
        }
      }
      at += step;
    }
  });
}

/** The walls and the vault of a way through a building, from `y0` to `y1`. `outline` is as seen from the front, in metres along x and up. */
export function passage(m: Model, outline: readonly Point[], y0: number, y1: number, look: Skin): void {
  outline.forEach(([x, z], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length]!;
    if (Math.abs(z - z1) < 1e-6 && z < 0.5) return;
    m.quad([x, y0, z], [x1, y0, z1], [x1, y1, z1], [x, y1, z], look);
  });
}

/** Rays round a point, like those of the sun. */
export function rays(face: Face, u: number, z: number, inner: number, outer: number, look: Skin, { from = 0, to = 360, count = 24, out = 0.05 }: { from?: number; to?: number; count?: number; out?: number } = {}): void {
  for (let i = 0; i < count; i++) {
    const angle = ((from + ((to - from) * (i + 0.5)) / count) * Math.PI) / 180;
    const half = (((to - from) / count) * Math.PI) / 180 / 2.4;
    const far = i % 2 ? outer : outer * 0.78;
    const at = (a: number, r: number) => [u + Math.cos(a) * r, z + Math.sin(a) * r] as const;
    face.shape([at(angle - half, inner), at(angle, far), at(angle + half, inner)], out, look);
  }
}

import { topCross } from './classic';
import { circle, opening, profile, rectangle, shaded, skin, type Face, type Model, type Point, type Skin } from './model';

/** Parts of brick Gothic churches: ribs, deep pointed windows, pinnacles and spires with crockets. */

export const LEADED = skin(0x232b30, 'leaded');
const LEAD = skin(0x45413d);

/** A round moulding that follows a line on a wall. */
export function rib(m: Model, face: Face, line: Point[], radius: number, out: number, look: Skin): void {
  m.fine(() => {
    for (let i = 0; i + 1 < line.length; i++) m.limb(face.point(...line[i]!, out), face.point(...line[i + 1]!, out), radius, radius, look, 6);
  });
}

/** Upright ribs side by side. */
export function ribs(m: Model, face: Face, at: number[], low: number, high: number, radius: number, look: Skin, out = radius * 0.4): void {
  for (const u of at) rib(m, face, [[u, low], [u, high]], radius, out, look);
}

/** A line from one place to another that bends like the side of a flame. `bend` above 1 starts flat and ends steep. */
export const flame = ([u0, z0]: Point, [u1, z1]: Point, bend: number, steps = 9): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => [u0 + ((u1 - u0) * i) / steps, z0 + (z1 - z0) * (i / steps) ** bend] as const);

/** A window whose sides step in, one brick order after another. */
export function deepWindow(face: Face, u: number, z: number, width: number, height: number, look: Skin, { orders = 2, step = 0.2, depth = 0.22, lights = 2, glass = LEADED, white }: { orders?: number; step?: number; depth?: number; lights?: number; glass?: Skin; white?: Skin } = {}): void {
  let on = face;
  for (let i = orders; i > 0; i--) {
    const more = i * step;
    on = on.recess(opening(u, z - more * 0.45, width + 2 * more, height + more * 1.45, 'pointed'), depth, white ?? look, white);
  }
  on.window(u, z, width, height, { top: 'pointed', glass, panes: [lights, 4], bars: LEAD, depth: 0.16, reveal: white });
}

/** An eight-sided spire with small knobs up its edges, and perhaps a ball and a cross. `high` is without the cross. */
export function spire(m: Model, x: number, y: number, low: number, high: number, radius: number, look: Skin, { sides = 8, cross = 0, rows = 7, from = 22.5 }: { sides?: number; cross?: number; rows?: number; from?: number } = {}): void {
  m.spire(circle(x, y, radius, sides, from), low, high, look);
  m.fine(() => {
    const knob = shaded(look, 0.9);
    for (let i = 0; i < sides; i += sides > 4 ? 2 : 1) {
      m.at(x, y, from + (i / sides) * 360, () => {
        for (let k = 0; k < rows; k++) {
          const t = (k + 0.6) / (rows + 0.6);
          const r = radius * (1 - t);
          const size = Math.max(0.05, radius * 0.17 * (1 - t * 0.55));
          const z = low + (high - low) * t;
          m.box(r - size * 0.4, -size * 0.45, r + size * 1.1, size * 0.45, z, z + size * 0.9, knob);
        }
      });
    }
  });
  if (cross) topCross(m, x, y, high - 0.08, cross, skin(0x2b2a2a), 90);
}

/** A slim square pillar with a small roof and a spire. */
export function pinnacle(m: Model, x: number, y: number, low: number, top: number, high: number, width: number, look: Skin, turn = 0): void {
  const half = width / 2;
  m.at(x, y, turn, () => {
    m.box(-half, -half, half, half, low, top, look);
    m.fine(() => {
      m.moulding(rectangle(-half, -half, half, half), [[0, top - 0.22], [width * 0.18, top - 0.1], [width * 0.18, top], [0, top + 0.03]], shaded(look, 0.85));
      if (top - low > 1.6) for (const side of m.faces(rectangle(-half, -half, half, half))) side.shape(opening(half, Math.max(low, top - width * 3.4) + 0.2, width * 0.42, Math.min(top - low - 0.6, width * 2.8), 'pointed'), 0.012, shaded(look, 0.6));
    });
    spire(m, 0, 0, top, high, half * 1.05, look, { sides: 4, from: 45, rows: 5 });
  });
}

/** A row of battlements along a wall top, each with a small pointed cap. */
export function battlements(m: Model, a: Point, b: Point, z: number, thick: number, look: Skin, cap: Skin, tooth = 0.55): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  m.at(a[0], a[1], (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, () => {
    const count = Math.max(1, Math.round(length / (tooth * 1.75)));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * length) / count;
      m.box(x - tooth / 2, -thick / 2, x + tooth / 2, thick / 2, z, z + tooth * 0.8, look);
      m.loft(rectangle(x - tooth / 2 - 0.05, -thick / 2 - 0.05, x + tooth / 2 + 0.05, thick / 2 + 0.05), z + tooth * 0.8, rectangle(x - tooth / 2 - 0.05, -0.02, x + tooth / 2 + 0.05, 0.02), z + tooth * 1.25, cap, { stands: false });
    }
  });
}

/** An upright sheet of wall with openings that go right through it. */
export function screen(m: Model, a: Point, b: Point, outline: Point[], holes: Point[][], thick: number, look: Skin): Face {
  const [front] = m.faces([a, b]);
  const width = front!.width;
  const turned = (ring: Point[]): Point[] => ring.map(([u, z]) => [width - u, z] as const).reverse();
  front!.slab(outline, 0.001, look, -thick, holes);
  const [, back] = m.faces([a, b]);
  back!.slab(turned(outline), thick, look, thick - 0.002, holes.map(turned));
  return front!;
}

/** A buttress against a wall: a thick strip that steps back at a height, with a sloping top. */
export function buttress(face: Face, u: number, low: number, step: number, high: number, width: number, out: number, look: Skin, cap: Skin): void {
  const w = width / 2;
  face.block(u - w, low, u + w, step, out, look);
  face.trim(u - w - 0.04, u + w + 0.04, [[out + 0.06, step - 0.05], [out + 0.06, step + 0.04], [out * 0.62, step + out * 0.7], [0, step + out * 0.7]], cap);
  face.block(u - w, step, u + w, high, out * 0.62, look);
  face.trim(u - w - 0.04, u + w + 0.04, [[out * 0.62 + 0.06, high - 0.05], [out * 0.62 + 0.06, high + 0.04], [0, high + out * 0.8]], cap);
}

/** A ledge of brick round an outline, darker on top where the rain falls. */
export function ledge(m: Model, ring: Point[], z: number, out: number, look: Skin, top: Skin, closed = true): void {
  m.moulding(ring, profile([[0, 0], [0.4, 0.2], [0.45, 0.4], [1, 0.6], [1, 1]], out, z - out * 1.2, z), look, { closed });
  m.moulding(ring, [[out, z], [out + 0.03, z + 0.03], [-0.1, z + out * 0.8]], top, { closed });
}

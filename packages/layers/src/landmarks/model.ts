import { Color, ShapeUtils, Vector2 } from 'three';

/** Metres along a landmark's own axes: x, and y a quarter turn anticlockwise from it, seen from above. */
export type Point = readonly [x: number, y: number];
export type Point3 = readonly [x: number, y: number, z: number];

/** What a surface is made of, which decides the pattern drawn on it. The numbers are used in material.ts. */
export const GRAIN = { smooth: 0, brick: 1, boards: 2, slats: 3, rough: 4, seams: 5, leaves: 6, cobbles: 7 } as const;
export interface Skin {
  colour: number;
  grain: (typeof GRAIN)[keyof typeof GRAIN];
}
export const skin = (colour: number, grain: keyof typeof GRAIN = 'smooth'): Skin => ({ colour, grain: GRAIN[grain] });

/** Something to walk round and to land on: an outline, and the roof over it. */
export interface Solid {
  ring: Point[];
  /** Triangles that face the sky. */
  roof: [Point3, Point3, Point3][];
}

const GLASS = skin(0x1d2730);
type Top = 'flat' | 'round' | 'pointed';

/** Builds a landmark out of simple shapes, in metres. */
export class Model {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly colour: number[] = [];
  /** Metres along the surface, metres up it, and its grain. */
  readonly pattern: number[] = [];
  readonly solids: Solid[] = [];
  /** How far walls go below the ground, so that slopes leave no gap. */
  readonly depth: number;
  private origin = { x: 0, y: 0, z: 0, cos: 1, sin: 0 };
  private readonly tint = new Color();
  private tinted = -1;

  constructor(depth = 2) {
    this.depth = depth;
  }

  /** Draw something with its own origin, turned anticlockwise by some degrees. */
  at(x: number, y: number, degrees: number, draw: () => void, z = 0): void {
    const before = this.origin;
    const [px, py, pz] = this.place([x, y, z]);
    const angle = Math.atan2(before.sin, before.cos) + (degrees * Math.PI) / 180;
    this.origin = { x: px, y: py, z: pz, cos: Math.cos(angle), sin: Math.sin(angle) };
    draw();
    this.origin = before;
  }

  private place([x, y, z]: Point3): [number, number, number] {
    const { origin: o } = this;
    return [o.x + x * o.cos - y * o.sin, o.y + x * o.sin + y * o.cos, o.z + z];
  }

  /** A triangle, anticlockwise from outside. With `roof`, it can be stood on. `normals` make it look rounded. */
  triangle(a: Point3, b: Point3, c: Point3, { colour, grain }: Skin, { roof = false, normals }: { roof?: boolean; normals?: [Point3, Point3, Point3] } = {}): void {
    // Runs tens of thousands of times for a palace, so it avoids making small objects.
    const { x: ox, y: oy, z: oz, cos, sin } = this.origin;
    const [px, py, pz] = [ox + a[0] * cos - a[1] * sin, oy + a[0] * sin + a[1] * cos, oz + a[2]];
    const [qx, qy, qz] = [ox + b[0] * cos - b[1] * sin, oy + b[0] * sin + b[1] * cos, oz + b[2]];
    const [rx, ry, rz] = [ox + c[0] * cos - c[1] * sin, oy + c[0] * sin + c[1] * cos, oz + c[2]];
    let nx = (qy - py) * (rz - pz) - (qz - pz) * (ry - py);
    let ny = (qz - pz) * (rx - px) - (qx - px) * (rz - pz);
    let nz = (qx - px) * (ry - py) - (qy - py) * (rx - px);
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (size < 1e-9) return;
    nx /= size;
    ny /= size;
    nz /= size;
    // Level lines on the surface, so that bricks lie flat on any wall.
    const level = Math.sqrt(nx * nx + ny * ny);
    const [ax, ay] = level > 0.05 ? [-ny / level, nx / level] : [1, 0];
    const [ux, uy, uz] = [-nz * ay, nz * ax, nx * ay - ny * ax];
    if (colour !== this.tinted) this.tint.setHex((this.tinted = colour));
    const { r, g, b: blue } = this.tint;
    this.position.push(px, py, pz, qx, qy, qz, rx, ry, rz);
    this.colour.push(r, g, blue, r, g, blue, r, g, blue);
    this.pattern.push(px * ax + py * ay, px * ux + py * uy + pz * uz, grain, qx * ax + qy * ay, qx * ux + qy * uy + qz * uz, grain, rx * ax + ry * ay, rx * ux + ry * uy + rz * uz, grain);
    if (normals) for (const n of normals) this.normal.push(n[0] * cos - n[1] * sin, n[0] * sin + n[1] * cos, n[2]);
    else this.normal.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    if (roof && nz > 0.05) this.solids.at(-1)?.roof.push([[px, py, pz], [qx, qy, qz], [rx, ry, rz]]);
  }

  quad(a: Point3, b: Point3, c: Point3, d: Point3, look: Skin, options?: { roof?: boolean }): void {
    this.triangle(a, b, c, look, options);
    this.triangle(a, c, d, look, options);
  }

  /** A flat level shape. */
  flat(ring: Point[], z: number, look: Skin, options?: { roof?: boolean }): void {
    for (const [a, b, c] of cut(ring)) this.triangle([...a, z], [...b, z], [...c, z], look, options);
  }

  /** Something to bump into that is not drawn. */
  solid(ring: Point[], top: number): void {
    const place = (point: Point, z: number) => this.place([point[0], point[1], z]);
    this.solids.push({ ring: ring.map((point) => place(point, 0).slice(0, 2) as unknown as Point), roof: cut(ring).map(([a, b, c]) => [place(a, top), place(b, top), place(c, top)]) });
  }

  /**
   * Walls round an outline, anticlockwise from above, with a flat top. Walls that
   * start at the ground reach down into it, and cannot be walked through.
   */
  walls(ring: Point[], low: number, high: number, look: Skin, { cap = look, stands = low <= 0 }: { cap?: Skin | null; stands?: boolean } = {}): Face[] {
    if (stands) this.solid(ring, high);
    const from = low <= 0 ? -this.depth : low;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      this.quad([...a, from], [...b, from], [...b, high], [...a, high], look);
    });
    if (cap) this.flat(ring, high, cap, { roof: !stands });
    return this.faces(ring);
  }

  /** The sides of an outline, to put windows and trimmings on. */
  faces(ring: Point[]): Face[] {
    return ring.map((a, i) => new Face(this, a, ring[(i + 1) % ring.length]!));
  }

  box(x0: number, y0: number, x1: number, y1: number, low: number, high: number, look: Skin): void {
    this.walls(rectangle(x0, y0, x1, y1), low, high, look, { stands: false });
  }

  /** Straight up from an outline to a point over its middle. */
  spire(ring: Point[], low: number, high: number, look: Skin): void {
    const [x, y] = middle(ring);
    ring.forEach((a, i) => this.triangle([...a, low], [...ring[(i + 1) % ring.length]!, low], [x, y, high], look, { roof: true }));
  }

  /** A roof that slopes to all four sides, with its ridge along the longer one. */
  hip(x0: number, y0: number, x1: number, y1: number, low: number, high: number, look: Skin, over = 0.4): void {
    const [w, d] = [x1 - x0, y1 - y0];
    const half = Math.min(w, d) / 2;
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const [p, q]: [Point3, Point3] = w >= d ? [[x0 + half, my, high], [x1 - half, my, high]] : [[mx, y0 + half, high], [mx, y1 - half, high]];
    const [a, b, c, e] = rectangle(x0 - over, y0 - over, x1 + over, y1 + over).map((point) => [...point, low] as Point3) as [Point3, Point3, Point3, Point3];
    const options = { roof: true };
    if (w >= d) {
      this.quad(a, b, q, p, look, options);
      this.triangle(b, c, q, look, options);
      this.quad(c, e, p, q, look, options);
      this.triangle(e, a, p, look, options);
    } else {
      this.triangle(a, b, p, look, options);
      this.quad(b, c, q, p, look, options);
      this.triangle(c, e, q, look, options);
      this.quad(e, a, p, q, look, options);
    }
  }

  /** A roof with two slopes, and a triangle of wall at each end of its ridge. */
  gable(x0: number, y0: number, x1: number, y1: number, low: number, high: number, look: Skin, { along, ends, over = 0.3 }: { along: 'x' | 'y'; ends: Skin | null; over?: number }): void {
    if (along === 'y') {
      this.at(0, 0, 90, () => this.gable(y0, -x1, y1, -x0, low, high, look, { along: 'x', ends, over }));
      return;
    }
    const y = (y0 + y1) / 2;
    const slope = (high - low) / ((y1 - y0) / 2);
    const drop = low - over * slope;
    this.quad([x0 - over, y0 - over, drop], [x1 + over, y0 - over, drop], [x1 + over, y, high], [x0 - over, y, high], look, { roof: true });
    this.quad([x1 + over, y1 + over, drop], [x0 - over, y1 + over, drop], [x0 - over, y, high], [x1 + over, y, high], look, { roof: true });
    if (!ends) return;
    this.triangle([x0, y1, low], [x0, y0, low], [x0, y, high - 0.05], ends);
    this.triangle([x1, y0, low], [x1, y1, low], [x1, y, high - 0.05], ends);
  }

  /** Something round, from its outline: pairs of radius and height, from the bottom up. */
  lathe(x: number, y: number, profile: (readonly [radius: number, z: number])[], look: Skin, { sides = 16, smooth = true, roof = false }: { sides?: number; smooth?: boolean; roof?: boolean } = {}): void {
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, z0] = profile[i]!;
      const [r1, z1] = profile[i + 1]!;
      const slant = Math.hypot(z1 - z0, r0 - r1) || 1;
      const [out, up] = [(z1 - z0) / slant, (r0 - r1) / slant];
      for (let s = 0; s < sides; s++) {
        const [a0, a1] = [(s / sides) * 2 * Math.PI, ((s + 1) / sides) * 2 * Math.PI];
        const on = (r: number, angle: number, z: number): Point3 => [x + r * Math.cos(angle), y + r * Math.sin(angle), z];
        const n = (angle: number): Point3 => [out * Math.cos(angle), out * Math.sin(angle), up];
        const [a, b, c, d] = [on(r0, a0, z0), on(r0, a1, z0), on(r1, a1, z1), on(r1, a0, z1)];
        this.triangle(a, b, c, look, { roof, normals: smooth ? [n(a0), n(a1), n(a1)] : undefined });
        this.triangle(a, c, d, look, { roof, normals: smooth ? [n(a0), n(a1), n(a0)] : undefined });
      }
    }
  }

  /** An egg shape, `rx` along the direction it is turned to. `lean` lifts that end, in degrees. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, look: Skin, { turn = 0, lean = 0, detail = 10 }: { turn?: number; lean?: number; detail?: number } = {}): void {
    const [ct, st] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    const [cl, sl] = [Math.cos((lean * Math.PI) / 180), Math.sin((lean * Math.PI) / 180)];
    const spin = (px: number, py: number, pz: number): Point3 => {
      const [lx, lz] = [px * cl - pz * sl, px * sl + pz * cl];
      return [lx * ct - py * st, lx * st + py * ct, lz];
    };
    const rings = Math.max(4, Math.round(detail * 0.7));
    const corner = (i: number, j: number): { at: Point3; n: Point3 } => {
      const [polar, round] = [(i / rings) * Math.PI, (j / detail) * 2 * Math.PI];
      const d = [Math.sin(polar) * Math.cos(round), Math.sin(polar) * Math.sin(round), -Math.cos(polar)] as const;
      const at = spin(d[0] * rx, d[1] * ry, d[2] * rz);
      const n = [d[0] / rx, d[1] / ry, d[2] / rz];
      const size = Math.hypot(n[0]!, n[1]!, n[2]!);
      return { at: [x + at[0], y + at[1], z + at[2]], n: spin(n[0]! / size, n[1]! / size, n[2]! / size) };
    };
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < detail; j++) {
        const [a, b, c, d] = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
        this.triangle(a.at, b.at, c.at, look, { normals: [a.n, b.n, c.n] });
        this.triangle(a.at, c.at, d.at, look, { normals: [a.n, c.n, d.n] });
      }
    }
  }

  /** A round bar between two points, such as an arm, a branch or a mast. */
  limb(a: Point3, b: Point3, ra: number, rb: number, look: Skin, sides = 8): void {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const length = Math.hypot(...d);
    if (length < 1e-6) return;
    const [dx, dy, dz] = d.map((value) => value / length) as [number, number, number];
    const level = Math.hypot(dx, dy);
    const e = level > 0.01 ? ([-dy / level, dx / level, 0] as const) : ([1, 0, 0] as const);
    const f = [dy * e[2] - dz * e[1], dz * e[0] - dx * e[2], dx * e[1] - dy * e[0]] as const;
    const n = (s: number): Point3 => {
      const [c, t] = [Math.cos((s / sides) * 2 * Math.PI), Math.sin((s / sides) * 2 * Math.PI)];
      return [e[0] * c + f[0] * t, e[1] * c + f[1] * t, e[2] * c + f[2] * t];
    };
    const on = (p: Point3, r: number, m: Point3): Point3 => [p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r];
    for (let s = 0; s < sides; s++) {
      const [m, k] = [n(s), n(s + 1)];
      this.triangle(on(a, ra, m), on(a, ra, k), on(b, rb, k), look, { normals: [m, k, k] });
      this.triangle(on(a, ra, m), on(b, rb, k), on(b, rb, m), look, { normals: [m, k, m] });
    }
  }

  /** A Latin cross that stands at a height, seen from the front along y. */
  cross(x: number, y: number, z: number, height: number, look: Skin, thick = height * 0.07): void {
    this.box(x - thick, y - thick, x + thick, y + thick, z, z + height, look);
    this.box(x - height * 0.3, y - thick, x + height * 0.3, y + thick, z + height * 0.6, z + height * 0.6 + 2 * thick, look);
  }
}

export interface WindowLook {
  top?: Top;
  frame?: Skin | null;
  glass?: Skin;
  /** Bars across the glass: how many panes wide and high. */
  panes?: readonly [number, number];
}

/** One side of a building, seen from outside: `u` runs from left to right and `z` up, in metres. */
export class Face {
  readonly width: number;
  private readonly model: Model;
  private readonly a: Point;
  private readonly along: Point;

  constructor(model: Model, a: Point, b: Point) {
    this.model = model;
    this.a = a;
    this.width = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.along = [(b[0] - a[0]) / this.width, (b[1] - a[1]) / this.width];
  }

  /** A point `out` metres in front of the wall. */
  point(u: number, z: number, out = 0): Point3 {
    const [dx, dy] = this.along;
    return [this.a[0] + dx * u + dy * out, this.a[1] + dy * u - dx * out, z];
  }

  /** Runs something at evenly spaced places. */
  row(count: number, draw: (u: number, i: number) => void, from = 0, to = this.width): this {
    for (let i = 0; i < count; i++) draw(from + ((i + 0.5) / count) * (to - from), i);
    return this;
  }

  /** A flat shape on the wall, anticlockwise from its lower left. */
  shape(outline: Point[], out: number, look: Skin): this {
    for (const [a, b, c] of cut(outline)) this.model.triangle(this.point(...a, out), this.point(...b, out), this.point(...c, out), look);
    return this;
  }

  disc(u: number, z: number, radius: number, out: number, look: Skin, sides = 20): this {
    return this.shape(circle(u, z, radius, sides), out, look);
  }

  /** A box that sticks out of the wall, or out of something already `from` metres in front of it. */
  block(u0: number, z0: number, u1: number, z1: number, out: number, look: Skin, from = 0): this {
    const { model } = this;
    const [a, b, c, d] = [this.point(u0, z0, out), this.point(u1, z0, out), this.point(u1, z1, out), this.point(u0, z1, out)];
    const [e, f, g, h] = [this.point(u0, z0, from), this.point(u1, z0, from), this.point(u1, z1, from), this.point(u0, z1, from)];
    model.quad(a, b, c, d, look);
    model.quad(d, c, g, h, look);
    model.quad(e, f, b, a, look);
    model.quad(e, a, d, h, look);
    model.quad(b, f, g, c, look);
    return this;
  }

  /** A ledge along the whole side. It meets the ledges of the sides next to it at square corners. */
  band(z0: number, z1: number, out: number, look: Skin): this {
    return this.block(-out, z0, this.width + out, z1, out, look);
  }

  /** A row of small blocks along the whole side, such as battlements. */
  teeth(z0: number, z1: number, width: number, gap: number, out: number, look: Skin, from = 0): this {
    const count = Math.max(1, Math.round((this.width + gap) / (width + gap)));
    return this.row(count, (u) => this.block(u - width / 2, z0, u + width / 2, z1, out, look, from));
  }

  /** A window or a door: `u` is its middle and `z` its lower edge. */
  window(u: number, z: number, width: number, height: number, { top = 'flat', frame = null, glass = GLASS, panes = [1, 1] }: WindowLook = {}): this {
    const edge = Math.min(0.18, width * 0.16);
    if (frame) this.shape(opening(u, z - edge * 0.6, width + 2 * edge, height + edge * 1.6, top), 0.05, frame);
    this.shape(opening(u, z, width, height, top), 0.08, glass);
    const bar = frame ?? skin(0xd8d4c8);
    const [across, down] = panes;
    const straight = top === 'flat' ? height : height - width * (top === 'round' ? 0.5 : 0.8);
    for (let i = 1; i < across; i++) this.model.quad(...this.strip(u - width / 2 + (width * i) / across - 0.03, z, 0.06, i * 2 === across && top !== 'flat' ? height * 0.97 : straight), bar);
    for (let i = 1; i < down; i++) this.model.quad(...this.strip(u - width / 2, z + (straight * i) / down - 0.03, width, 0.06), bar);
    return this;
  }

  private strip(u: number, z: number, width: number, height: number): [Point3, Point3, Point3, Point3] {
    return [this.point(u, z, 0.1), this.point(u + width, z, 0.1), this.point(u + width, z + height, 0.1), this.point(u, z + height, 0.1)];
  }
}

/** The outline of a window or door, `u` being its middle. */
function opening(u: number, z: number, width: number, height: number, top: Top): Point[] {
  const half = width / 2;
  const outline: Point[] = [[u - half, z], [u + half, z]];
  if (top === 'flat') return [...outline, [u + half, z + height], [u - half, z + height]];
  const steps = 6;
  if (top === 'round') {
    const spring = z + height - half;
    for (let i = 0; i <= 2 * steps; i++) outline.push([u + half * Math.cos((i / (2 * steps)) * Math.PI), spring + half * Math.sin((i / (2 * steps)) * Math.PI)]);
    return outline;
  }
  // Two arcs, each centred on the foot of the other.
  const spring = z + height - width * 0.866;
  for (let i = 0; i <= steps; i++) outline.push([u - half + width * Math.cos((i / steps) * (Math.PI / 3)), spring + width * Math.sin((i / steps) * (Math.PI / 3))]);
  for (let i = steps - 1; i >= 0; i--) outline.push([u + half - width * Math.cos((i / steps) * (Math.PI / 3)), spring + width * Math.sin((i / steps) * (Math.PI / 3))]);
  return outline;
}

export const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function circle(x: number, y: number, radius: number, sides = 24, from = 0): Point[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = ((from + (i / sides) * 360) * Math.PI) / 180;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

/** Part of a circle, from one angle to another in degrees, for apses. */
export function arc(x: number, y: number, radius: number, from: number, to: number, steps = 10): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + (i / steps) * (to - from)) * Math.PI) / 180;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
  });
}

function middle(ring: Point[]): Point {
  return [ring.reduce((sum, [x]) => sum + x, 0) / ring.length, ring.reduce((sum, [, y]) => sum + y, 0) / ring.length];
}

/** Cuts a shape into triangles that run anticlockwise. */
function cut(ring: Point[]): [Point, Point, Point][] {
  return ShapeUtils.triangulateShape(ring.map(([x, y]) => new Vector2(x, y)), []).map((corners) => {
    const [a, b, c] = corners.map((i) => ring[i!]!) as [Point, Point, Point];
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0 ? [a, b, c] : [a, c, b];
  });
}

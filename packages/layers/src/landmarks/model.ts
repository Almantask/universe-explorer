import { Color, ShapeUtils, Vector2 } from 'three';
import { Clay } from './clay';

/** Metres along a landmark's own axes: x, and y a quarter turn anticlockwise from it, seen from above. */
export type Point = readonly [x: number, y: number];
export type Point3 = readonly [x: number, y: number, z: number];

/**
 * What a surface is made of, which decides the pattern drawn on it. The numbers are used in material.ts.
 * `glass` mirrors the sky and is dark at night, and `lamp` is glass with a light on behind it.
 */
export const GRAIN = {
  smooth: 0,
  brick: 1,
  boards: 2,
  slats: 3,
  rough: 4,
  seams: 5,
  leaves: 6,
  cobbles: 7,
  gothic: 8,
  boulders: 9,
  tiles: 10,
  scales: 11,
  plaster: 12,
  concrete: 13,
  bronze: 14,
  copper: 15,
  gold: 16,
  glass: 17,
  lamp: 18,
  leaded: 19,
  ashlar: 20,
  lawn: 21,
  foliage: 22,
  earth: 23,
} as const;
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

export const GLASS = skin(0x10161b, 'glass');
/** The top of an opening: straight, half a circle, a low arch, or two arcs that meet in a point. */
type Top = 'flat' | 'round' | 'low' | 'pointed';

/**
 * How much to draw. `solid` is only what can be bumped into and how high it is, `far` leaves out
 * what cannot be seen from a few hundred metres, and `near` is everything.
 */
export type Detail = 'solid' | 'far' | 'near';

interface Origin {
  x: number;
  y: number;
  z: number;
  cos: number;
  sin: number;
  /** How much taller than told things are drawn. */
  tall: number;
}

/** A stretch of wall that windows and doors can still be cut into. It is drawn once they all have been. */
interface Panel {
  face: Face;
  origin: Origin;
  outline: Point[];
  holes: Point[][];
  look: Skin;
  glow: number;
}

/** Builds a landmark out of simple shapes, in metres. */
export class Model {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly colour: number[] = [];
  /** Metres along the surface, metres up it, its grain, and how brightly it is lit at night, 0 to 1. */
  readonly pattern: number[] = [];
  readonly solids: Solid[] = [];
  /** Corners of what is not drawn here but still keeps the sun out. */
  readonly unseen: number[] = [];
  readonly detail: Detail;
  /** How brightly what is drawn next is lit by lamps at night, 0 to 1. */
  glow = 0;
  /** Everything comes out this many times as large as told. Bricks and other surfaces keep their size. */
  size = 1;
  /** Metres from the ground to the highest point so far. */
  height = 0;
  /** How far walls go below the ground, so that slopes leave no gap. */
  readonly depth: number;
  private origin: Origin = { x: 0, y: 0, z: 0, cos: 1, sin: 0, tall: 1 };
  private readonly tint = new Color();
  private tinted = -1;
  private readonly panels = new Map<string, Panel[]>();
  private clay: Clay | null = null;
  private onlyShade = false;

  constructor(depth = 2, detail: Detail = 'near') {
    this.depth = depth;
    this.detail = detail;
  }

  /** Draw something too small to be seen from afar. */
  fine(draw: () => void): void {
    if (this.detail === 'near') draw();
  }

  /** Something that is drawn elsewhere, so that here there is only its shadow. */
  shadeOf(draw: () => void): void {
    this.onlyShade = true;
    this.fine(draw);
    this.onlyShade = false;
  }

  /** Fewer sides from afar. */
  private sides(count: number): number {
    return this.detail === 'near' ? count : Math.max(4, Math.min(count, 5 + Math.round(count / 4)));
  }

  /** Draws the walls, now that everything has been cut out of them. Nothing can be added after that. */
  finish(): this {
    for (const panels of this.panels.values()) {
      for (const { face, origin, outline, holes, look, glow } of panels) {
        const [before, lit] = [this.origin, this.glow];
        this.origin = origin;
        this.glow = glow;
        for (const [a, b, c] of cut(outline, holes)) this.triangle(face.point(...a), face.point(...b), face.point(...c), look);
        this.origin = before;
        this.glow = lit;
      }
    }
    this.panels.clear();
    return this;
  }

  /** A wall between two places on the ground, of any outline in metres along it and up. */
  wall(a: Point, b: Point, outline: Point[], look: Skin, out = 0): Face {
    const face = new Face(this, a, b, out);
    if (this.detail !== 'near') {
      for (const [p, q, r] of cut(outline)) this.triangle(face.point(...p), face.point(...q), face.point(...r), look);
      return face;
    }
    const key = this.keyOf(face);
    const panel: Panel = { face, origin: this.origin, outline, holes: [], look, glow: this.glow };
    const same = this.panels.get(key);
    if (same) same.push(panel);
    else this.panels.set(key, [panel]);
    return face;
  }

  private keyOf(face: Face): string {
    return [...this.place(face.point(0, 0)), ...this.place(face.point(1, 0))].map((value) => value.toFixed(3)).join();
  }

  /** Cuts a hole in a wall. Returns what the wall is made of, or null if the hole does not fit in it. */
  cut(face: Face, hole: Point[]): Skin | null {
    const [u0, z0, u1, z1] = boundsOf(hole);
    for (const { outline, holes, look } of this.panels.get(this.keyOf(face)) ?? []) {
      if (!hole.every((point) => isInside(outline, point))) continue;
      if (holes.some((other) => {
        const [p0, q0, p1, q1] = boundsOf(other);
        return u0 < p1 + 0.005 && u1 > p0 - 0.005 && z0 < q1 + 0.005 && z1 > q0 - 0.005;
      })) continue;
      holes.push(hole);
      return look;
    }
    return null;
  }

  /**
   * Shapes a figure as if from clay: the egg shapes, bars, round and square shapes that `draw`
   * makes flow into one another. `cell` is the size of the smallest details, `blend` how far they flow.
   */
  sculpt(cell: number, blend: number, draw: () => void): void {
    if (this.detail !== 'near' || this.clay) return draw();
    const clay = (this.clay = new Clay(cell, blend));
    draw();
    this.clay = null;
    const before = this.origin;
    this.origin = { x: 0, y: 0, z: 0, cos: 1, sin: 0, tall: 1 };
    clay.shape((corners, normals, look) => this.triangle(...corners, look, { normals }));
    this.origin = before;
  }

  /** Draw something with its own origin, turned anticlockwise by some degrees. */
  at(x: number, y: number, degrees: number, draw: () => void, z = 0): void {
    const before = this.origin;
    const [px, py, pz] = this.place([x, y, z]);
    const angle = Math.atan2(before.sin, before.cos) + (degrees * Math.PI) / 180;
    this.origin = { x: px, y: py, z: pz, cos: Math.cos(angle), sin: Math.sin(angle), tall: before.tall };
    draw();
    this.origin = before;
  }

  private place([x, y, z]: Point3): [number, number, number] {
    const { origin: o } = this;
    return [o.x + x * o.cos - y * o.sin, o.y + x * o.sin + y * o.cos, o.z + z * o.tall];
  }

  /** Draw something with all its heights made larger. */
  stretch(tall: number, draw: () => void): void {
    const before = this.origin;
    this.origin = { ...before, tall: before.tall * tall };
    draw();
    this.origin = before;
  }

  /** A triangle, anticlockwise from outside. With `roof`, it can be stood on. `normals` make it look rounded. */
  triangle(a: Point3, b: Point3, c: Point3, { colour, grain }: Skin, { roof = false, normals, pattern }: { roof?: boolean; normals?: [Point3, Point3, Point3]; pattern?: [Point, Point, Point] } = {}): void {
    this.height = Math.max(this.height, (this.origin.z + Math.max(a[2], b[2], c[2]) * this.origin.tall) * this.size);
    if (this.detail === 'solid' && !roof) return;
    // Runs tens of thousands of times for a palace, so it avoids making small objects.
    const { size: large } = this;
    const { x: ox, y: oy, z: oz, cos, sin, tall } = this.origin;
    const [px, py, pz] = [(ox + a[0] * cos - a[1] * sin) * large, (oy + a[0] * sin + a[1] * cos) * large, (oz + a[2] * tall) * large];
    const [qx, qy, qz] = [(ox + b[0] * cos - b[1] * sin) * large, (oy + b[0] * sin + b[1] * cos) * large, (oz + b[2] * tall) * large];
    const [rx, ry, rz] = [(ox + c[0] * cos - c[1] * sin) * large, (oy + c[0] * sin + c[1] * cos) * large, (oz + c[2] * tall) * large];
    let nx = (qy - py) * (rz - pz) - (qz - pz) * (ry - py);
    let ny = (qz - pz) * (rx - px) - (qx - px) * (rz - pz);
    let nz = (qx - px) * (ry - py) - (qy - py) * (rx - px);
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (size < 1e-9) return;
    nx /= size;
    ny /= size;
    nz /= size;
    if (this.onlyShade) {
      this.unseen.push(px, py, pz, qx, qy, qz, rx, ry, rz);
      return;
    }
    if (roof && nz > 0.05) this.solids.at(-1)?.roof.push([[px, py, pz], [qx, qy, qz], [rx, ry, rz]]);
    if (this.detail === 'solid') return;
    // Level lines on the surface, so that bricks lie flat on any wall.
    const level = Math.sqrt(nx * nx + ny * ny);
    const [ax, ay] = level > 0.05 ? [-ny / level, nx / level] : [1, 0];
    const [ux, uy, uz] = [-nz * ay, nz * ax, nx * ay - ny * ax];
    if (colour !== this.tinted) this.tint.setHex((this.tinted = colour));
    const { r, g, b: blue } = this.tint;
    this.position.push(px, py, pz, qx, qy, qz, rx, ry, rz);
    this.colour.push(r, g, blue, r, g, blue, r, g, blue);
    const { glow } = this;
    if (pattern) for (const [along, up] of pattern) this.pattern.push(along * large, up * large, grain, glow);
    else this.pattern.push(px * ax + py * ay, px * ux + py * uy + pz * uz, grain, glow, qx * ax + qy * ay, qx * ux + qy * uy + qz * uz, grain, glow, rx * ax + ry * ay, rx * ux + ry * uy + rz * uz, grain, glow);
    if (normals) for (const n of normals) this.normal.push(n[0] * cos - n[1] * sin, n[0] * sin + n[1] * cos, n[2]);
    else this.normal.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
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
    const place = (point: Point, z: number): Point3 => {
      const [px, py, pz] = this.place([point[0], point[1], z]);
      return [px * this.size, py * this.size, pz * this.size];
    };
    this.solids.push({ ring: ring.map((point) => place(point, 0).slice(0, 2) as unknown as Point), roof: cut(ring).map(([a, b, c]) => [place(a, top), place(b, top), place(c, top)]) });
  }

  /**
   * Walls round an outline, anticlockwise from above, with a flat top. Walls that
   * start at the ground reach down into it, and cannot be walked through.
   */
  walls(ring: Point[], low: number, high: number, look: Skin, { cap = look, stands = low <= 0 }: { cap?: Skin | null; stands?: boolean } = {}): Face[] {
    if (stands) this.solid(ring, high);
    const from = low <= 0 && this.origin.z === 0 ? -this.depth : low;
    if (cap) this.flat(ring, high, cap, { roof: !stands });
    return ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return this.wall(a, b, [[0, from], [width, from], [width, high], [0, high]], look);
    });
  }

  /** Slanting walls from one outline up to another with as many corners, with a flat top. */
  loft(ring: Point[], low: number, top: Point[], high: number, look: Skin, { cap = look, stands = low <= 0, roof = false }: { cap?: Skin | null; stands?: boolean; roof?: boolean } = {}): void {
    if (stands) this.solid(ring, high);
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length;
      this.quad([...a, low], [...ring[j]!, low], [...top[j]!, high], [...top[i]!, high], look, { roof });
    });
    if (low <= 0 && this.origin.z === 0) for (const [i, a] of ring.entries()) this.quad([...a, -this.depth], [...ring[(i + 1) % ring.length]!, -this.depth], [...ring[(i + 1) % ring.length]!, low], [...a, low], look);
    if (cap) this.flat(top, high, cap, { roof: !stands });
  }

  /** The sides of an outline, to put windows and trimmings on. */
  faces(ring: Point[]): Face[] {
    return ring.map((a, i) => new Face(this, a, ring[(i + 1) % ring.length]!));
  }

  /** A plain block. Nothing can be cut out of it. */
  box(x0: number, y0: number, x1: number, y1: number, low: number, high: number, look: Skin): void {
    if (this.clay) {
      const { cos, sin } = this.origin;
      this.clay.box(this.place([(x0 + x1) / 2, (y0 + y1) / 2, (low + high) / 2]), [(x1 - x0) / 2, (y1 - y0) / 2, (high - low) / 2], cos, sin, look);
      return;
    }
    const from = low <= 0 && this.origin.z === 0 ? -this.depth : low;
    const ring = rectangle(x0, y0, x1, y1);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % 4]!;
      this.quad([...a, from], [...b, from], [...b, high], [...a, high], look);
    });
    this.flat(ring, high, look, { roof: true });
    if (low > 0.5 && this.detail === 'near') this.quad([x0, y1, low], [x1, y1, low], [x1, y0, low], [x0, y0, low], look);
  }

  /**
   * A moulding round an outline, anticlockwise from above, or along a line whose outside is on the
   * right. The profile gives how far out and how high each of its edges is, from the bottom up.
   */
  moulding(line: Point[], profile: readonly (readonly [out: number, z: number])[], look: Skin, { closed = true, roof = false }: { closed?: boolean; roof?: boolean } = {}): void {
    let steps = profile;
    if (this.detail === 'far') {
      const reach = Math.max(...profile.map(([out]) => out));
      const [low, high] = [profile[0]![1], profile.at(-1)![1]];
      if (high - low < 0.3 && !roof) return;
      if (!roof) steps = [[0, low], [reach, low + (high - low) * 0.4], [reach, high], [0, high]];
    }
    const rings = steps.map(([out]) => grow(line, out, closed));
    const count = closed ? line.length : line.length - 1;
    for (let k = 0; k + 1 < steps.length; k++) {
      const [z0, z1] = [steps[k]![1], steps[k + 1]![1]];
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % line.length;
        this.quad([...rings[k]![i]!, z0], [...rings[k]![j]!, z0], [...rings[k + 1]![j]!, z1], [...rings[k + 1]![i]!, z1], look, { roof });
      }
    }
    if (closed || this.detail !== 'near') return;
    // The two ends.
    for (const i of [0, line.length - 1]) {
      const ends = steps.map(([, z], k) => [...rings[k]![i]!, z] as Point3);
      for (let k = 1; k + 1 < ends.length; k++) this.triangle(ends[0]!, ends[k]!, ends[k + 1]!, look);
    }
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
    this.fine(() => this.moulding(rectangle(x0, y0, x1, y1), [[0, low - 0.1], [over, low - 0.14], [over, low]], look));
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
    this.fine(() => {
      // The thickness of the roof, seen from below and from the ends.
      const t = 0.16;
      for (const edge of [y0 - over, y1 + over]) {
        this.quad([x0 - over, edge, drop - t], [x1 + over, edge, drop - t], [x1 + over, edge, drop], [x0 - over, edge, drop], look);
        this.quad([x0 - over, edge, drop - t], [x0 - over, y, high - t], [x1 + over, y, high - t], [x1 + over, edge, drop - t], look);
        for (const x of [x0 - over, x1 + over]) this.quad([x, edge, drop - t], [x, y, high - t], [x, y, high], [x, edge, drop], look);
      }
    });
    if (!ends) return;
    this.wall([x0, y1], [x0, y0], [[0, low], [y1 - y0, low], [(y1 - y0) / 2, high - 0.05]], ends);
    this.wall([x1, y0], [x1, y1], [[0, low], [y1 - y0, low], [(y1 - y0) / 2, high - 0.05]], ends);
  }

  /** Something round, from its outline: pairs of radius and height, from the bottom up. */
  lathe(x: number, y: number, profile: readonly (readonly [radius: number, z: number])[], look: Skin, { sides: count = 16, smooth = true, roof = false, from = 0 }: { sides?: number; smooth?: boolean; roof?: boolean; /** Where its first corner is, in degrees. */ from?: number } = {}): void {
    if (this.clay) return this.clay.lathe(this.place([x, y, 0]), profile, look);
    const sides = smooth ? this.sides(count) : count;
    const start = (from * Math.PI) / 180;
    const wide = Math.max(...profile.map(([r]) => r));
    let run = profile[0]![1];
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, z0] = profile[i]!;
      const [r1, z1] = profile[i + 1]!;
      const slant = Math.hypot(z1 - z0, r0 - r1) || 1;
      const [out, up] = [(z1 - z0) / slant, (r0 - r1) / slant];
      for (let s = 0; s < sides; s++) {
        const [a0, a1] = [start + (s / sides) * 2 * Math.PI, start + ((s + 1) / sides) * 2 * Math.PI];
        const on = (r: number, angle: number, z: number): Point3 => [x + r * Math.cos(angle), y + r * Math.sin(angle), z];
        const n = (angle: number): Point3 => [out * Math.cos(angle), out * Math.sin(angle), up];
        const [a, b, c, d] = [on(r0, a0, z0), on(r0, a1, z0), on(r1, a1, z1), on(r1, a0, z1)];
        const [p, q, r, t]: [Point, Point, Point, Point] = [[a0 * wide, run], [a1 * wide, run], [a1 * wide, run + slant], [a0 * wide, run + slant]];
        this.triangle(a, b, c, look, { roof, normals: smooth ? [n(a0), n(a1), n(a1)] : undefined, pattern: [p, q, r] });
        this.triangle(a, c, d, look, { roof, normals: smooth ? [n(a0), n(a1), n(a0)] : undefined, pattern: [p, r, t] });
      }
      run += slant;
    }
  }

  /** An egg shape, `rx` along the direction it is turned to. `lean` lifts that end, in degrees. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, look: Skin, { turn = 0, lean = 0, detail: count = 12 }: { turn?: number; lean?: number; detail?: number } = {}): void {
    const detail = this.sides(count);
    const [ct, st] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    const [cl, sl] = [Math.cos((lean * Math.PI) / 180), Math.sin((lean * Math.PI) / 180)];
    const spin = (px: number, py: number, pz: number): Point3 => {
      const [lx, lz] = [px * cl - pz * sl, px * sl + pz * cl];
      return [lx * ct - py * st, lx * st + py * ct, lz];
    };
    if (this.clay) {
      const { cos, sin } = this.origin;
      const axis = (px: number, py: number, pz: number): Point3 => {
        const [vx, vy, vz] = spin(px, py, pz);
        return [vx * cos - vy * sin, vx * sin + vy * cos, vz];
      };
      this.clay.ball(this.place([x, y, z]), [axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1)], [rx, ry, rz], look);
      return;
    }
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
  limb(a: Point3, b: Point3, ra: number, rb: number, look: Skin, count = 10): void {
    if (this.clay) return this.clay.limb(this.place(a), this.place(b), ra, rb, look);
    const sides = this.sides(count);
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
      const [p, q] = [(s / sides) * 6.28 * ra, ((s + 1) / sides) * 6.28 * ra];
      this.triangle(on(a, ra, m), on(a, ra, k), on(b, rb, k), look, { normals: [m, k, k], pattern: [[p, 0], [q, 0], [q, length]] });
      this.triangle(on(a, ra, m), on(b, rb, k), on(b, rb, m), look, { normals: [m, k, m], pattern: [[p, 0], [q, length], [p, length]] });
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
  /** A surround that stands out from the wall. */
  frame?: Skin | null;
  glass?: Skin;
  /** Bars across the glass: how many panes wide and high. */
  panes?: readonly [number, number];
  /** What the bars are made of. */
  bars?: Skin;
  /** How far the glass lies behind the wall, in metres. */
  depth?: number;
  /** The sides of the opening, if they are not made of the same as the wall. */
  reveal?: Skin;
  sill?: boolean;
}

const BARS = skin(0xd8d4c8);

/** One side of a building, seen from outside: `u` runs from left to right and `z` up, in metres. */
export class Face {
  readonly width: number;
  /** How far in front of the line from a to b it lies. */
  readonly base: number;
  private readonly model: Model;
  private readonly a: Point;
  private readonly b: Point;
  private readonly along: Point;

  constructor(model: Model, a: Point, b: Point, base = 0) {
    this.model = model;
    this.a = a;
    this.b = b;
    this.base = base;
    this.width = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.along = [(b[0] - a[0]) / this.width, (b[1] - a[1]) / this.width];
  }

  /** A point `out` metres in front of the wall. */
  point(u: number, z: number, out = 0): Point3 {
    const [dx, dy] = this.along;
    const away = out + this.base;
    return [this.a[0] + dx * u + dy * away, this.a[1] + dy * u - dx * away, z];
  }

  /** The same side, but further out. */
  outside(out: number): Face {
    return new Face(this.model, this.a, this.b, this.base + out);
  }

  /** Draw something with its own origin on the wall: x runs along it to the right, and -y points away from it. */
  at(u: number, z: number, out: number, draw: () => void): this {
    const [x, y] = this.point(u, 0, out);
    this.model.at(x, y, (Math.atan2(this.along[1], this.along[0]) * 180) / Math.PI, draw, z);
    return this;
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

  /** A shape with a thickness, that starts `from` metres in front of the wall. */
  slab(outline: Point[], out: number, look: Skin, from = 0, holes: Point[][] = []): this {
    if (this.model.detail === 'far' && out - from < 0.12) return this;
    for (const [a, b, c] of cut(outline, holes)) this.model.triangle(this.point(...a, out), this.point(...b, out), this.point(...c, out), look);
    if (this.model.detail !== 'near') return this;
    for (const ring of [outline, ...holes]) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length]!;
        const corners = [this.point(...a, from), this.point(...b, from), this.point(...b, out), this.point(...a, out)] as const;
        if (ring === outline) this.model.quad(...corners, look);
        else this.model.quad(corners[1], corners[0], corners[3], corners[2], look);
      });
    }
    return this;
  }

  disc(u: number, z: number, radius: number, out: number, look: Skin, sides = 20): this {
    return this.shape(circle(u, z, radius, sides), out, look);
  }

  /** A box that sticks out of the wall, or out of something already `from` metres in front of it. */
  block(u0: number, z0: number, u1: number, z1: number, out: number, look: Skin, from = 0): this {
    const { model } = this;
    if (model.detail === 'far' && (out - from < 0.08 || Math.min(u1 - u0, z1 - z0) < 0.12)) return this;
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
    const { model } = this;
    const high = z1 - z0;
    if (model.detail !== 'near' || out < 0.09 || high < 0.12) return this.block(-out, z0, this.width + out, z1, out, look);
    return this.trim(0, this.width, CORNICE.map(([o, up]) => [o * out, z0 + up * high] as const), look, true);
  }

  /** A moulding along part of the side. The profile gives how far out and how high each edge is. With `mitred`, it is cut to meet another at a square corner. */
  trim(u0: number, u1: number, profile: readonly (readonly [out: number, z: number])[], look: Skin, mitred = false): this {
    const { model } = this;
    if (model.detail === 'far') {
      const reach = Math.max(...profile.map(([out]) => out));
      return this.block(u0 - (mitred ? reach : 0), profile[0]![1], u1 + (mitred ? reach : 0), profile.at(-1)![1], reach, look);
    }
    for (let k = 0; k + 1 < profile.length; k++) {
      const [[o0, z0], [o1, z1]] = [profile[k]!, profile[k + 1]!];
      const [m0, m1] = mitred ? [o0, o1] : [0, 0];
      model.quad(this.point(u0 - m0, z0, o0), this.point(u1 + m0, z0, o0), this.point(u1 + m1, z1, o1), this.point(u0 - m1, z1, o1), look);
    }
    if (mitred) return this;
    for (const u of [u0, u1]) for (let k = 1; k + 1 < profile.length; k++) model.triangle(this.point(u, profile[0]![1], profile[0]![0]), this.point(u, profile[k]![1], profile[k]![0]), this.point(u, profile[k + 1]![1], profile[k + 1]![0]), look);
    return this;
  }

  /** A flat column against the wall, with a foot and a head. */
  pilaster(u: number, z0: number, z1: number, width: number, out: number, look: Skin, head: 'plain' | 'leafy' = 'plain'): this {
    const [w, high] = [width / 2, z1 - z0];
    const [foot, top] = [Math.min(width * 0.45, high * 0.08), Math.min(head === 'leafy' ? width * 1.05 : width * 0.5, high * 0.16)];
    this.block(u - w, z0 + foot, u + w, z1 - top, out, look);
    this.trim(u - w * 1.16, u + w * 1.16, [[out * 1.35, z0], [out * 1.35, z0 + foot * 0.55], [out * 1.1, z0 + foot], [0, z0 + foot]], look);
    if (head === 'plain') return this.trim(u - w * 1.18, u + w * 1.18, [[0, z1 - top], [out * 1.12, z1 - top], [out * 1.1, z1 - top * 0.6], [out * 1.4, z1 - top * 0.35], [out * 1.4, z1], [0, z1]], look);
    // Two rows of leaves, and a scroll at each corner.
    this.block(u - w * 0.94, z1 - top, u + w * 0.94, z1 - top * 0.15, out, look);
    this.block(u - w * 1.3, z1 - top * 0.15, u + w * 1.3, z1, out * 1.6, look);
    this.model.fine(() => {
      for (const [row, count] of [[0, 4], [1, 3]] as const) {
        for (let i = 0; i < count; i++) {
          const at = u - w + (2 * w * (i + 0.5)) / count;
          const z = z1 - top * (0.98 - row * 0.32);
          this.slab([[at - w / count, z], [at + w / count, z], [at + (w / count) * 0.8, z + top * 0.26], [at, z + top * 0.36], [at - (w / count) * 0.8, z + top * 0.26]], out * (1.25 + row * 0.15), look, out);
        }
      }
      for (const side of [-1, 1]) this.slab(circle(u + side * w * 1.02, z1 - top * 0.3, top * 0.17, 10), out * 1.55, look, out * 0.6);
    });
    return this;
  }

  /** A row of small blocks along the whole side, such as battlements. */
  teeth(z0: number, z1: number, width: number, gap: number, out: number, look: Skin, from = 0): this {
    const count = Math.max(1, Math.round((this.width + gap) / (width + gap)));
    return this.row(count, (u) => this.block(u - width / 2, z0, u + width / 2, z1, out, look, from));
  }

  /**
   * Cuts an opening into the wall, `depth` metres deep, with something flat at the back. Returns the
   * back, to put more on or cut more out of. Where it cannot be cut, the back is drawn on the wall.
   */
  recess(outline: Point[], depth: number, back: Skin, reveal?: Skin): Face {
    const { model } = this;
    const wall = model.detail === 'near' ? model.cut(this, outline) : null;
    if (!wall) {
      this.shape(outline, 0.06, back);
      return this.outside(0.06);
    }
    const side = shaded(reveal ?? wall, 0.88);
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      model.quad(this.point(...b, 0), this.point(...a, 0), this.point(...a, -depth), this.point(...b, -depth), side);
    });
    return model.wall(this.a, this.b, outline, back, this.base - depth);
  }

  /** A window or a door: `u` is its middle and `z` its lower edge. */
  window(u: number, z: number, width: number, height: number, { top = 'flat', frame = null, glass = GLASS, panes = [1, 1], bars = frame ?? BARS, depth = Math.min(0.24, width * 0.28), reveal, sill = frame !== null }: WindowLook = {}): this {
    const outline = opening(u, z, width, height, top);
    const edge = Math.min(0.2, width * 0.16);
    if (this.model.detail === 'far') {
      if (frame && width > 0.7) this.shape(opening(u, z - edge * 0.6, width + 2 * edge, height + edge * 1.6, top), 0.05, frame);
      if (width > 0.35) this.shape(outline, 0.09, glass);
      return this;
    }
    const back = this.recess(outline, depth, glass, reveal);
    const [across, down] = panes;
    const straight = height - riseOf(width, top);
    const thick = Math.min(0.07, width * 0.06);
    if (glass.grain === GRAIN.glass || glass.grain === GRAIN.lamp) back.slab(outline, 0.05, bars, 0, [grow(outline, -thick)]);
    const bar = thick * 0.38;
    for (let i = 1; i < across; i++) {
      const at = u - width / 2 + (width * i) / across;
      const up = straight + (top === 'flat' ? 0 : riseOf(width, top) * Math.sqrt(Math.max(0, 1 - ((2 * i) / across - 1) ** 2)) * (top === 'pointed' ? 0.85 : 1));
      back.block(at - bar, z, at + bar, z + up - thick * 0.5, 0.045, bars);
    }
    for (let i = 1; i < down; i++) {
      const at = z + (straight * i) / down;
      back.block(u - width / 2, at - bar, u + width / 2, at + bar, 0.04, bars);
    }
    if (top !== 'flat' && down > 1) back.block(u - width / 2, z + straight - bar, u + width / 2, z + straight + bar, 0.04, bars);
    if (frame) this.slab(grow(outline, edge), 0.07, frame, 0, [outline]);
    if (sill) this.trim(u - width / 2 - edge * 1.4, u + width / 2 + edge * 1.4, [[0, z - 0.14], [0.08, z - 0.12], [0.16, z - 0.07], [0.16, z - 0.01], [0, z + 0.02]], frame ?? bars);
    return this;
  }

  /** A door of wooden panels, in one or two leaves. */
  door(u: number, z: number, width: number, height: number, wood: Skin, { top = 'flat', frame = null, leaves = 2, depth = 0.3 }: { top?: Top; frame?: Skin | null; leaves?: number; depth?: number } = {}): this {
    const outline = opening(u, z, width, height, top);
    const back = this.recess(outline, depth, wood);
    const edge = Math.min(0.28, width * 0.14);
    if (frame) this.slab([...grow(outline, edge)], 0.1, frame, 0, [outline]);
    if (this.model.detail !== 'near') return this;
    const straight = height - riseOf(width, top);
    const leaf = width / leaves;
    for (let i = 0; i < leaves; i++) {
      const left = u - width / 2 + i * leaf;
      const rows = Math.max(2, Math.round(straight / 0.9));
      for (let k = 0; k < rows; k++) {
        const [z0, z1] = [z + 0.12 + (k * (straight - 0.12)) / rows, z + ((k + 1) * (straight - 0.12)) / rows];
        back.slab([[left + 0.1, z0], [left + leaf - 0.1, z0], [left + leaf - 0.1, z1], [left + 0.1, z1]], 0.05, shaded(wood, 1.12));
        back.slab([[left + 0.17, z0 + 0.08], [left + leaf - 0.17, z0 + 0.08], [left + leaf - 0.17, z1 - 0.08], [left + 0.17, z1 - 0.08]], 0.08, wood, 0.05);
      }
      if (i > 0) back.block(left - 0.025, z, left + 0.025, z + height - 0.1, 0.09, shaded(wood, 0.8));
    }
    back.block(u + 0.06, z + 0.95, u + 0.1, z + 1.2, 0.13, skin(0x8a7440, 'gold'));
    return this;
  }
}

/** A lighter or darker version of something. */
export function shaded({ colour, grain }: Skin, by: number): Skin {
  const part = (shift: number) => Math.min(255, Math.round(((colour >> shift) & 255) * by)) << shift;
  return { colour: part(16) | part(8) | part(0), grain };
}

/** How far out and how high the edges of a cornice are, as shares of the whole. */
export const CORNICE: readonly (readonly [out: number, z: number])[] = [[0, 0], [0.2, 0.06], [0.22, 0.24], [0.48, 0.42], [0.52, 0.52], [0.86, 0.6], [0.88, 0.8], [1, 0.88], [1, 1], [0, 1]];
/** The same for the foot of a wall. */
export const PLINTH: readonly (readonly [out: number, z: number])[] = [[1, 0], [1, 0.8], [0.6, 0.9], [0, 1]];
/** Scales the edges of a moulding. */
export const profile = (shape: typeof CORNICE, out: number, low: number, high: number) => shape.map(([o, z]) => [o * out, low + z * (high - low)] as const);

/** How much of the height of an opening is arch. */
const riseOf = (width: number, top: Top): number => ({ flat: 0, round: 0.5, low: 0.18, pointed: 0.866 })[top] * width;

/** The outline of a window or door, `u` being its middle. */
export function opening(u: number, z: number, width: number, height: number, top: Top): Point[] {
  const half = width / 2;
  const outline: Point[] = [[u - half, z], [u + half, z]];
  if (top === 'flat') return [...outline, [u + half, z + height], [u - half, z + height]];
  const steps = 6;
  const spring = z + height - riseOf(width, top);
  if (top === 'round' || top === 'low') {
    // A low arch is part of a larger circle.
    const rise = riseOf(width, top);
    const radius = (half * half + rise * rise) / (2 * rise);
    const reach = Math.asin(Math.min(1, half / radius));
    for (let i = 0; i <= 2 * steps; i++) {
      const angle = reach * (1 - i / steps);
      outline.push([u + radius * Math.sin(angle), spring + rise - radius + radius * Math.cos(angle)]);
    }
    return outline;
  }
  // Two arcs, each centred on the foot of the other.
  for (let i = 0; i <= steps; i++) outline.push([u - half + width * Math.cos((i / steps) * (Math.PI / 3)), spring + width * Math.sin((i / steps) * (Math.PI / 3))]);
  for (let i = steps - 1; i >= 0; i--) outline.push([u + half - width * Math.cos((i / steps) * (Math.PI / 3)), spring + width * Math.sin((i / steps) * (Math.PI / 3))]);
  return outline;
}

/** The same outline, anticlockwise, but wider on all sides by some metres, or narrower. Corners stay sharp. */
export function grow(ring: readonly Point[], by: number, closed = true): Point[] {
  if (by === 0) return [...ring];
  const count = ring.length;
  const outward = (i: number): Point | null => {
    const [a, b] = [ring[(i + count) % count]!, ring[(i + 1 + count) % count]!];
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return size < 1e-9 ? null : [(b[1] - a[1]) / size, (a[0] - b[0]) / size];
  };
  return ring.map(([x, y], i) => {
    let [m, n] = [closed || i > 0 ? outward(i - 1) : null, closed || i < count - 1 ? outward(i) : null];
    m ??= n;
    n ??= m;
    if (!m || !n) return [x, y];
    const share = by / Math.max(0.3, 1 + m[0] * n[0] + m[1] * n[1]);
    return [x + (m[0] + n[0]) * share, y + (m[1] + n[1]) * share];
  });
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

function boundsOf(ring: Point[]): [number, number, number, number] {
  let [u0, z0, u1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [u, z] of ring) [u0, z0, u1, z1] = [Math.min(u0, u), Math.min(z0, z), Math.max(u1, u), Math.max(z1, z)];
  return [u0, z0, u1, z1];
}

function isInside(ring: Point[], [x, y]: Point): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i]!, ring[j]!];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Cuts a shape into triangles that run anticlockwise. */
function cut(ring: Point[], holes: Point[][] = []): [Point, Point, Point][] {
  const flat = (points: Point[]) => points.map(([x, y]) => new Vector2(x, y));
  const all = [ring, ...holes].flat();
  return ShapeUtils.triangulateShape(flat(ring), holes.map(flat)).map((corners) => {
    const [a, b, c] = corners.map((i) => all[i!]!) as [Point, Point, Point];
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0 ? [a, b, c] : [a, c, b];
  });
}

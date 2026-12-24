import { Quaternion, Vector3 } from 'three';

/**
 * A reference frame: its own origin, axes and unit of length.
 *
 * No single 64-bit coordinate system spans the universe and a front door, so
 * positions are always "in" a frame. three.js vectors and quaternions hold
 * ordinary JavaScript numbers, so everything here is 64-bit.
 */
export interface FrameSpec {
  id: string;
  /** What to call this place on screen. */
  name?: string;
  /** Omit for the root frame. */
  parent?: string;
  metresPerUnit: number;
  /** This frame's origin, in the parent's units. */
  originInParent?: Vector3;
  /** Rotates a direction from this frame's axes into the parent's. */
  orientationInParent?: Quaternion;
  /** Everything belonging to this frame lies within this distance of its origin. */
  contentRadiusMetres: number;
  /** The camera moves into this frame when closer than this to its origin. */
  enterMetres: number;
  /** The camera moves back to the parent when farther than this. Must exceed `enterMetres`. */
  exitMetres: number;
  /** Near clipping distance when this frame owns a depth layer. */
  nearMetres: number;
  farMetres: number;
  /** Share the parent's depth layer, so objects in both hide each other correctly. */
  sharesParentLayer?: boolean;
  /**
   * While the camera is in this frame, things in the frames around it can come as near
   * as `nearMetres` too, the way a table is right beside a grain of salt on it.
   */
  touchesParent?: boolean;
}

export class Frame {
  readonly id: string;
  readonly parent: Frame | null;
  readonly children: Frame[] = [];
  readonly depth: number;
  readonly originInParent: Vector3;
  readonly orientationInParent: Quaternion;
  readonly spec: FrameSpec;
  /** No longer in the tree. Positions in it can still be converted, but nothing new belongs here. */
  removed = false;

  constructor(spec: FrameSpec, parent: Frame | null) {
    this.id = spec.id;
    this.spec = spec;
    this.parent = parent;
    this.depth = parent ? parent.depth + 1 : 0;
    this.originInParent = spec.originInParent?.clone() ?? new Vector3();
    this.orientationInParent = spec.orientationInParent?.clone().normalize() ?? new Quaternion();
    parent?.children.push(this);
  }

  get name(): string {
    return this.spec.name ?? this.id;
  }

  get metresPerUnit(): number {
    return this.spec.metresPerUnit;
  }

  /** Whether this frame is `other` or nested somewhere inside it. */
  isWithin(other: Frame): boolean {
    let f: Frame | null = this;
    while (f && f !== other) f = f.parent;
    return f === other;
  }

  /** Move and turn this frame within its parent, as a planet does when time passes. Everything in it comes along. */
  place(origin: Vector3, orientation: Quaternion): void {
    this.originInParent.copy(origin);
    this.orientationInParent.copy(orientation).normalize();
  }

  /** This frame and its ancestors, root first. */
  chain(): Frame[] {
    const frames: Frame[] = [];
    for (let f: Frame | null = this; f; f = f.parent) frames.unshift(f);
    return frames;
  }
}

const scratchQ = new Quaternion();

export class FrameTree {
  private readonly frames = new Map<string, Frame>();
  readonly root: Frame;

  /** Specs must list each parent before its children. */
  constructor(specs: FrameSpec[]) {
    const [first, ...rest] = specs;
    if (!first) throw new Error('A frame tree needs at least one frame');
    if (first.parent !== undefined) throw new Error('The first frame must be the root');
    this.root = this.create(first, null);
    for (const spec of rest) this.add(spec);
  }

  /** Add a frame under an existing one, for example around a star being approached. */
  add(spec: FrameSpec): Frame {
    if (spec.parent === undefined) throw new Error(`Frame "${spec.id}" is a second root`);
    return this.create(spec, this.get(spec.parent));
  }

  /** Remove a frame and everything nested in it. */
  remove(frame: Frame): void {
    if (!frame.parent) throw new Error('The root frame cannot be removed');
    for (const child of [...frame.children]) this.remove(child);
    frame.parent.children.splice(frame.parent.children.indexOf(frame), 1);
    this.frames.delete(frame.id);
    frame.removed = true;
  }

  private create(spec: FrameSpec, parent: Frame | null): Frame {
    if (this.frames.has(spec.id)) throw new Error(`Duplicate frame "${spec.id}"`);
    if (spec.exitMetres <= spec.enterMetres) {
      throw new Error(`Frame "${spec.id}": exitMetres must be greater than enterMetres`);
    }
    const frame = new Frame(spec, parent);
    this.frames.set(spec.id, frame);
    return frame;
  }

  get(id: string): Frame {
    const frame = this.frames.get(id);
    if (!frame) throw new Error(`Unknown frame "${id}"`);
    return frame;
  }

  all(): Frame[] {
    return [...this.frames.values()];
  }

  /** Re-express a position in another frame. Safe when `out` is `point`. */
  transformPoint(from: Frame, to: Frame, point: Vector3, out = new Vector3()): Vector3 {
    out.copy(point);
    const meet = commonAncestor(from, to);
    for (let f = from; f !== meet; f = f.parent!) {
      out
        .multiplyScalar(f.metresPerUnit / f.parent!.metresPerUnit)
        .applyQuaternion(f.orientationInParent)
        .add(f.originInParent);
    }
    for (const f of pathBelow(meet, to)) {
      out
        .sub(f.originInParent)
        .applyQuaternion(scratchQ.copy(f.orientationInParent).conjugate())
        .multiplyScalar(f.parent!.metresPerUnit / f.metresPerUnit);
    }
    return out;
  }

  /** The rotation that takes a direction in `from` to the same direction in `to`. */
  rotation(from: Frame, to: Frame, out = new Quaternion()): Quaternion {
    out.identity();
    const meet = commonAncestor(from, to);
    for (let f = from; f !== meet; f = f.parent!) out.premultiply(f.orientationInParent);
    for (const f of pathBelow(meet, to)) {
      out.premultiply(scratchQ.copy(f.orientationInParent).conjugate());
    }
    return out.normalize();
  }
}

function commonAncestor(a: Frame, b: Frame): Frame {
  while (a !== b) {
    if (a.depth >= b.depth) a = a.parent!;
    else b = b.parent!;
  }
  return a;
}

/** Frames strictly below `ancestor` on the way down to `frame`, top first. */
function pathBelow(ancestor: Frame, frame: Frame): Frame[] {
  const path: Frame[] = [];
  for (let f = frame; f !== ancestor; f = f.parent!) path.unshift(f);
  return path;
}

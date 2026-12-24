import { BufferAttribute, BufferGeometry, Points, PointsMaterial, Vector3 } from 'three';

/** Move the drawing origin once it is this many times farther away than the nearest point. */
const REBASE_RATIO = 300;

export interface PointStyle {
  /** In physical pixels. */
  size: number;
  opacity: number;
}

/**
 * Many points that can be flown among. Positions are kept in 64-bit. The copy
 * on the graphics card is stored relative to a movable origin near the camera,
 * which keeps points steady even right beside one.
 */
export class PointField {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly positions: Float64Array;
  private readonly uploaded: Float32Array;
  private readonly cache = { at: new Vector3(Infinity, 0, 0), index: -1, distance: 0 };

  /** Coordinates as x, y, z triples in the frame's units, and matching colours from 0 to 1. */
  constructor(positions: ArrayLike<number>, colors: ArrayLike<number>, style: PointStyle) {
    this.positions = Float64Array.from(positions);
    this.uploaded = Float32Array.from(positions);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.uploaded, 3));
    geometry.setAttribute('color', new BufferAttribute(Float32Array.from(colors), 3));
    this.points = new Points(
      geometry,
      new PointsMaterial({
        size: style.size,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: style.opacity,
        depthWrite: false,
      }),
    );
    // Bounds would need recomputing with every rebase, and the camera is usually inside anyway.
    this.points.frustumCulled = false;
  }

  get count(): number {
    return this.positions.length / 3;
  }

  position(index: number, out = new Vector3()): Vector3 {
    return out.fromArray(this.positions, index * 3);
  }

  /** Moves one point. */
  move(index: number, to: Vector3): void {
    to.toArray(this.positions, index * 3);
    const { x, y, z } = this.points.position;
    this.uploaded.set([to.x - x, to.y - y, to.z - z], index * 3);
    this.cache.at.x = Infinity;
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }

  /** The closest point, to within 1% of its distance. */
  nearest(to: Vector3): { index: number; distance: number } {
    const { cache, positions } = this;
    if (cache.index >= 0 && to.distanceTo(cache.at) < 0.005 * cache.distance) {
      return { index: cache.index, distance: this.position(cache.index).distanceTo(to) };
    }
    let best = Infinity;
    let index = -1;
    for (let i = 0; i < positions.length; i += 3) {
      const dx = positions[i]! - to.x;
      const dy = positions[i + 1]! - to.y;
      const dz = positions[i + 2]! - to.z;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared < best) {
        best = squared;
        index = i / 3;
      }
    }
    cache.at.copy(to);
    cache.index = index;
    cache.distance = Math.sqrt(best);
    return { index, distance: cache.distance };
  }

  /** Call before drawing, with the camera in the same frame. */
  follow(camera: Vector3): void {
    const origin = this.points.position;
    const offset = camera.distanceTo(origin);
    if (offset === 0 || offset <= REBASE_RATIO * this.nearest(camera).distance) return;
    origin.copy(camera);
    for (let i = 0; i < this.positions.length; i += 3) {
      this.uploaded[i] = this.positions[i]! - camera.x;
      this.uploaded[i + 1] = this.positions[i + 1]! - camera.y;
      this.uploaded[i + 2] = this.positions[i + 2]! - camera.z;
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

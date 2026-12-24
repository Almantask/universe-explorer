import { Vector3 } from 'three';

/** Steps along each side of a tile's cube. */
export const STEPS = 2 ** 21;
const PLACE = STEPS - 1;

/** A cube cut in eight, again and again. Each node lists first how many points it holds, and how many with everything below it. */
export interface TreeIndex {
  /** The outermost cube, measured from the Sun. */
  corner: [number, number, number];
  size: number;
  nodes: Record<string, readonly [count: number, total: number, ...more: number[]]>;
}

/** Which point: its tile, and its place in it. */
export interface PointRef {
  key: string;
  index: number;
}

/** One cube of an octree of points, 12 bytes each: three numbers whose low 21 bits are the place in the cube. */
export class TileNode {
  readonly key: string;
  readonly corner: Vector3;
  readonly size: number;
  readonly count: number;
  /** Points here and in all smaller cubes within. */
  readonly total: number;
  readonly children: this[] = [];
  /** Three numbers per point, or null until loaded. */
  words: Uint32Array | null = null;

  constructor(key: string, corner: Vector3, size: number, index: TreeIndex) {
    [this.count, this.total] = index.nodes[key]!;
    this.key = key;
    this.corner = corner;
    this.size = size;
  }

  /** From a point to the nearest part of the cube; 0 inside it. */
  distanceTo({ x, y, z }: Vector3): number {
    const { corner, size } = this;
    const beyond = (value: number, low: number) => Math.max(low - value, 0, value - low - size);
    return Math.hypot(beyond(x, corner.x), beyond(y, corner.y), beyond(z, corner.z));
  }

  /** Whether any of the cube could be on screen. `corner` is the angle from the middle of the view to its corner. */
  inView(eye: Vector3, ahead: Vector3, corner: number): boolean {
    const centre = new Vector3().setScalar(this.size / 2).add(this.corner).sub(eye);
    const distance = centre.length();
    const radius = (this.size * Math.sqrt(3)) / 2;
    if (distance <= radius) return true;
    return ahead.angleTo(centre) < corner + Math.asin(radius / distance);
  }

  position(index: number, out = new Vector3()): Vector3 {
    const words = this.words!;
    const step = this.size / STEPS;
    return out
      .set((words[index * 3]! & PLACE) + 0.5, (words[index * 3 + 1]! & PLACE) + 0.5, (words[index * 3 + 2]! & PLACE) + 0.5)
      .multiplyScalar(step)
      .add(this.corner);
  }

  /** The closest point in this cube alone, if one is closer than `within`. */
  nearest(to: Vector3, within: number): { index: number; distance: number } | null {
    const words = this.words!;
    const step = this.size / STEPS;
    const x = (to.x - this.corner.x) / step - 0.5;
    const y = (to.y - this.corner.y) / step - 0.5;
    const z = (to.z - this.corner.z) / step - 0.5;
    let best = (within / step) ** 2;
    let index = -1;
    for (let i = 0; i < words.length; i += 3) {
      const dx = (words[i]! & PLACE) - x;
      const dy = (words[i + 1]! & PLACE) - y;
      const dz = (words[i + 2]! & PLACE) - z;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared < best) {
        best = squared;
        index = i / 3;
      }
    }
    return index < 0 ? null : { index, distance: Math.sqrt(best) * step };
  }
}

/** Builds all cubes under the outermost one, whose key is `outermost`. `make` creates one of them. */
export function growTree<Node extends TileNode>(index: TreeIndex, make: (key: string, corner: Vector3, size: number) => Node, outermost = 'r'): { root: Node; byKey: Map<string, Node> } {
  const byKey = new Map<string, Node>();
  const grow = (key: string, corner: Vector3, size: number): Node => {
    const node = make(key, corner, size);
    byKey.set(key, node);
    const half = size / 2;
    for (let i = 0; i < 8; i++) {
      if (!(`${key}${i}` in index.nodes)) continue;
      const inner = corner.clone().add(new Vector3(half * (i & 1), half * ((i >> 1) & 1), half * ((i >> 2) & 1)));
      (node.children as TileNode[]).push(grow(`${key}${i}`, inner, half));
    }
    return node;
  };
  const root = grow(outermost, new Vector3(...index.corner), index.size);
  // Points that were added later have cubes of their own, in the same places.
  if (outermost === 'r' && 'x' in index.nodes) (root.children as TileNode[]).push(grow('x', new Vector3(...index.corner), index.size));
  return { root, byKey };
}

/**
 * The nearest point, and a distance that is safe to move within: where tiles
 * are still loading, it is a guess based on how crowded the place is.
 */
export function nearestPoint(root: TileNode, eye: Vector3): { point: PointRef | null; distance: number; safe: number } {
  let point: PointRef | null = null;
  let distance = Infinity;
  let safe = Infinity;
  const visit = (node: TileNode) => {
    if (node.words) {
      const found = node.nearest(eye, distance);
      if (found) {
        point = { key: node.key, index: found.index };
        distance = found.distance;
      }
    } else if (node.count > 0) {
      safe = Math.min(safe, Math.max(node.distanceTo(eye), (0.3 * node.size) / Math.cbrt(node.total)));
    }
    const inner = node.children.map((child) => ({ child, reach: child.distanceTo(eye) })).sort((a, b) => a.reach - b.reach);
    for (const { child, reach } of inner) if (reach < distance) visit(child);
  };
  visit(root);
  return { point, distance, safe: Math.min(distance, safe) };
}

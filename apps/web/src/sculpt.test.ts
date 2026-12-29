import { describe, expect, it } from 'vitest';
import { sculptAlien } from './anatomy';
import { sculpt, type Sculpture } from '@universe/layers/sculpt';

/** How often each edge is used, one way and the other. A closed surface uses every edge once each way. */
function openEdges({ faces }: Sculpture): number {
  const edges = new Map<string, number>();
  for (let i = 0; i < faces.length; i += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [from, to] = [faces[i + a]!, faces[i + b]!];
      const key = from < to ? `${from} ${to}` : `${to} ${from}`;
      edges.set(key, (edges.get(key) ?? 0) + (from < to ? 1 : -1));
    }
  }
  return [...edges.values()].filter((sum) => sum !== 0).length;
}

/** The volume inside, which is negative if the surface is inside out. */
function volume({ places, faces }: Sculpture): number {
  let sum = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((axis) => places[3 * faces[i + k]! + axis]!)) as [number[], number[], number[]];
    sum += a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
  }
  return sum / 6;
}

describe('sculpting', () => {
  it('makes a closed ball of the right size, that faces outwards', () => {
    const ball = sculpt((x, y, z) => Math.hypot(x, y, z) - 1, () => [1, 1, 1], [-1.2, -1.2, -1.2], [1.2, 1.2, 1.2], 0.08);
    expect(openEdges(ball)).toBe(0);
    expect(volume(ball)).toBeCloseTo((4 / 3) * Math.PI, 1);
    for (let i = 0; i < ball.places.length; i += 3) {
      const [x, y, z] = ball.places.subarray(i, i + 3) as unknown as [number, number, number];
      const [right, up, near] = ball.normals.subarray(i, i + 3) as unknown as [number, number, number];
      expect(x * right + y * up + z * near).toBeGreaterThan(0.9);
    }
  });

  it('makes an alien without holes, and not too much of it for a phone', () => {
    const parts = Object.values(sculptAlien());
    expect(parts.length).toBe(3);
    for (const part of parts) {
      expect(part.places.every(Number.isFinite)).toBe(true);
      expect(part.normals.every(Number.isFinite)).toBe(true);
      expect(volume(part)).toBeGreaterThan(0);
    }
    expect(parts.reduce((sum, { faces }) => sum + faces.length / 3, 0)).toBeLessThan(80_000);
  });
});

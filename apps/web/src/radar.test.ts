import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { blipOf, offCourse } from './radar';

describe('the radar', () => {
  it('shows what is ahead in the middle, and what is behind at the edge', () => {
    expect(blipOf(new Vector3(0, 0, -5))).toEqual({ x: 0, y: 0 });
    const behind = blipOf(new Vector3(0, 0, 5));
    expect(Math.hypot(behind.x, behind.y)).toBeCloseTo(1);
    expect(blipOf(new Vector3(1e-3, 0, 1)).x).toBeGreaterThan(0.98);
  });

  it('shows on which side something is, so that the stick can be pushed towards it', () => {
    const right = blipOf(new Vector3(1, 0, -1));
    expect([right.x > 0.3, right.y]).toEqual([true, 0]);
    const above = blipOf(new Vector3(0, 2, 0));
    expect([above.x, above.y > 0.6]).toEqual([0, true]);
    const lowerLeft = blipOf(new Vector3(-1, -1, -3));
    expect(lowerLeft.x).toBeCloseTo(lowerLeft.y);
    expect(lowerLeft.x).toBeLessThan(0);
  });

  it('knows how far off course that is', () => {
    for (const angle of [0, 0.05, 0.7, 2, 3]) expect(offCourse(blipOf(new Vector3(Math.sin(angle), 0, -Math.cos(angle))))).toBeCloseTo(angle);
  });
});

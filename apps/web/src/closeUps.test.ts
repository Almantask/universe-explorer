import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EARTH_PLACES } from '@universe/layers';
import { covered } from '@universe/layers/past';
import { CLOSE_UPS, spotOf, type CloseUp } from './closeUps';
import { groundAt } from './placeholder/closeUpScenes';
import { STORIES } from './stories';
import { SHOTS } from './storyShots';

const ALL = Object.entries<CloseUp>(CLOSE_UPS);

describe('Close-ups', () => {
  it('are each in a step of their own, at a place that is on the old maps', () => {
    expect(new Set(ALL.map(([, { step }]) => step)).size).toBe(ALL.length);
    for (const [, { step, place }] of ALL) {
      expect(STORIES.earth.chapters.find(({ title }) => title === step)?.truth, step).toBe('illustration');
      expect(EARTH_PLACES, step).toContain(place);
    }
  });

  it('are what the shots of their step are of, spot by spot', () => {
    for (const [name, { step, spots }] of ALL) {
      const seen = SHOTS.earth[step]!.map(({ of }) => of);
      expect([...new Set(seen)].sort()).toEqual(Object.keys(spots).map((spot) => `${name}/${spot}`).sort());
    }
    for (const [title, shots] of Object.entries(SHOTS.earth)) {
      for (const { of } of shots) if (typeof of === 'string' && of.includes('/')) expect(CLOSE_UPS[spotOf(of)!.name].step).toBe(title);
    }
  });

  it('do not hold what is not in any of them', () => {
    for (const of of ['Moon', 'giants', 'giants/nobody', 'nobody/head'] as const) expect(spotOf(of)).toBeNull();
    expect(spotOf([10, 20])).toBeNull();
  });

  it('have east, north and up where they belong', () => {
    const middle = new Vector3(5e6, 0, 3e6);
    const [east, north, up] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(groundAt(middle))) as [Vector3, Vector3, Vector3];
    expect(east.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-9);
    expect(up.distanceTo(middle.normalize())).toBeLessThan(1e-9);
    expect(north.z).toBeGreaterThan(0.5);
  });
});

it('has clouds between the globe and the ground, so that nobody sees both at once', () => {
  expect(covered(2e6)).toBe(0);
  expect(covered(50)).toBe(0);
  for (const metres of [4e5, 1e5, 1e4, 4000]) expect(covered(metres)).toBe(1);
  // They close and open bit by bit.
  const down = Array.from({ length: 30 }, (_, i) => covered(10 ** (6.4 - 0.03 * i)));
  expect(down).toEqual([...down].sort((a, b) => a - b));
  const near = Array.from({ length: 30 }, (_, i) => covered(10 ** (3.6 - 0.03 * i)));
  expect(near).toEqual([...near].sort((a, b) => b - a));
});

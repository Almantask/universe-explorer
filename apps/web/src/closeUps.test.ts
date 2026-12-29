import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EARTH_PLACES } from '@universe/layers';
import { covered } from '@universe/layers/past';
import { CLOSE_UPS, placeOfSpot, spotOf, type CloseUp } from './closeUps';
import { groundAt } from './placeholder/closeUpScenes';
import { STORIES } from './stories';
import { SHOTS } from './storyShots';

const ALL = Object.entries<CloseUp>(CLOSE_UPS);

describe('Close-ups', () => {
  it('are each in a step of their own, at a place that is on the old maps', () => {
    const steps = ALL.flatMap(([, { steps }]) => steps);
    expect(new Set(steps).size).toBe(steps.length);
    for (const [name, { steps, place }] of ALL) {
      for (const step of steps) expect(STORIES.earth.chapters.find(({ title }) => title === step)?.truth, step).toBe('illustration');
      expect(EARTH_PLACES, name).toContain(place);
    }
  });

  it('are what the shots of their steps are of, spot by spot', () => {
    for (const [name, { steps, spots }] of ALL) {
      const seen = steps.flatMap((step) => SHOTS.earth[step]!.map(({ of }) => of));
      expect([...new Set(seen)].sort()).toEqual(Object.keys(spots).map((spot) => `${name}/${spot}`).sort());
    }
    for (const [title, shots] of Object.entries(SHOTS.earth)) {
      for (const { of } of shots) if (typeof of === 'string' && of.includes('/')) expect(CLOSE_UPS[spotOf(of)!.name].steps).toContain(title);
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

it('is seen from below its clouds only', () => {
  for (const [name, { steps, spots, opens }] of ALL) {
    for (const [i, step] of steps.entries()) {
      const shots = SHOTS.earth[step]!;
      for (const [k, { at = 0, of, from: [, high], log, closer = 0 }] of shots.entries()) {
        const until = shots[k + 1]?.at ?? 1;
        for (const on of [0, 0.25, 0.5, 0.75, 1]) {
          const spot = placeOfSpot(spots[(of as string).split('/')[1]!]!, i + Math.max(0, at) + on * (until - Math.max(0, at)));
          // However it is turned, the eye is not farther from the middle than this.
          expect(Math.hypot(...spot) + 10 ** (log - Math.min(0, closer)), `${name} ${step}`).toBeLessThanOrEqual(opens[1]);
          expect(spot[2] + 10 ** (log - closer * on) * Math.sin((high * Math.PI) / 180), `${name} ${step}`).toBeGreaterThan(0);
        }
      }
    }
  }
});

it('has clouds between the globe and the ground, so that nobody sees both at once', () => {
  const opens = [3500, 1100] as const;
  expect(covered(2e6, opens)).toBe(0);
  expect(covered(50, opens)).toBe(0);
  for (const metres of [4e5, 1e5, 1e4, 4000]) expect(covered(metres, opens)).toBe(1);
  // They close and open bit by bit.
  const down = Array.from({ length: 30 }, (_, i) => covered(10 ** (6.4 - 0.03 * i), opens));
  expect(down).toEqual([...down].sort((a, b) => a - b));
  const near = Array.from({ length: 30 }, (_, i) => covered(10 ** (3.6 - 0.03 * i), opens));
  expect(near).toEqual([...near].sort((a, b) => b - a));
});

import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { angleOn, pathOf, PER_MYR, placeOn, pullAt, ROUND, rosetteOf, turning, weightAt } from '../src/galaxyOrbits';

describe('Going round our galaxy', () => {
  it('takes the Sun some 220 million years', () => {
    expect((2 * Math.PI) / turning(8178)).toBeGreaterThan(210);
    expect((2 * Math.PI) / turning(8178)).toBeLessThan(230);
    // As fast as gravity needs it to be to stay on a circle.
    for (const r of [2000, 8178, 18_000]) expect((turning(r) ** 2 * r) / pullAt(r)).toBeCloseTo(1, 6);
  });

  it('comes from a galaxy that was light at first and is as heavy as it is today', () => {
    expect(weightAt(0)).toBeCloseTo(0.12, 6);
    expect(weightAt(13_787)).toBe(1);
    for (let time = 0; time < 13_000; time += 500) expect(weightAt(time + 500)).toBeGreaterThanOrEqual(weightAt(time));
  });

  it('starts a path without a drag where it leads back to', () => {
    const [at, speed] = [new Vector3(30_000, 0, 9000), new Vector3(20, 150, -30)];
    // The galaxy has the same weight all along here.
    const back = pathOf(at, speed, 13_700, 11_000, 0);
    expect(back.from).toBe(11_000);
    expect(placeOn(back, 13_700).distanceTo(at)).toBeLessThan(5);
    const [first, second, third] = [11_000, 11_010, 11_020].map((time) => placeOn(back, time)) as [Vector3, Vector3, Vector3];
    const going = second.clone().multiplyScalar(4).addScaledVector(first, -3).sub(third).divideScalar(20);
    const again = pathOf(first, going, 11_000, 13_700, 0);
    expect(placeOn(again, 13_700).distanceTo(at)).toBeLessThan(500);
    // A time that is not a whole number of steps away is no different.
    expect(placeOn(pathOf(at, speed, 13_707, 11_000, 0), 13_707).distanceTo(at)).toBeLessThan(5);
  });

  it('lets a heavy guest sink to the middle', () => {
    const path = pathOf(new Vector3(101_000, -78_000, 56_000), new Vector3(-70, 38, -34).multiplyScalar(PER_MYR), 900, 5000, 900);
    expect(placeOn(path, 900).length()).toBeGreaterThan(130_000);
    expect(placeOn(path, 2900).length()).toBeLessThan(3000);
  });

  it('goes in and out between the same two distances', () => {
    for (const [r, outwards, sideways] of [[8000, 0, ROUND], [50_000, -50, 30], [20_000, 150, 60]] as const) {
      const { middle, stretch, rate, start } = rosetteOf(r, outwards, sideways);
      expect(middle * (1 - stretch * Math.cos(start))).toBeCloseTo(r, -1);
      expect(rate).toBeGreaterThan(0);
      expect(stretch).toBeLessThanOrEqual(0.97);
    }
    // A full way out and in is once round, wherever it started.
    for (const stretch of [0, 0.4, 0.9]) expect(angleOn(stretch, 2 * Math.PI) - angleOn(stretch, 0)).toBeCloseTo(2 * Math.PI, 9);
  });
});

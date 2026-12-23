import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SUN_IN_GALAXY } from '@universe/engine';
import { ARMS, armRadius, imaginedGalaxy, milkyWay, seededRandom } from './clouds';

const DEGREE = Math.PI / 180;

describe('the picture of the Milky Way', () => {
  it('has its arms where young stars have been measured to be', () => {
    // Galactic longitude in degrees and parsecs from the Sun, by radio parallax of single regions.
    const regions: [string, string, number, number][] = [
      ['Perseus', 'W3(OH)', 133.95, 1950],
      ['Perseus', 'NGC 7538', 111.54, 2650],
      ['Local', 'Orion Nebula', 209, 414],
      ['Local', 'Cygnus X', 79.9, 1400],
      ['Sagittarius-Carina', 'W51', 49.49, 5100],
      ['Sagittarius-Carina', 'M17', 15.03, 1980],
      ['Scutum-Centaurus', 'W43', 30.8, 5500],
      ['Outer', 'S 269', 196.45, 4150],
    ];
    for (const [name, region, longitude, distance] of regions) {
      const x = -SUN_IN_GALAXY.length() + distance * Math.cos(longitude * DEGREE);
      const y = distance * Math.sin(longitude * DEGREE);
      const angle = Math.atan2(y, -x) / DEGREE;
      const arm = ARMS.find((one) => one.name === name)!;
      expect(Math.abs(Math.hypot(x, y) - armRadius(arm, angle)), `${region} and the ${name} arm`).toBeLessThan(900);
    }
  });

  it('draws arms that trail behind as the galaxy turns, without breaks where they bend', () => {
    for (const arm of ARMS) {
      for (let angle = arm.from - arm.outwards; angle < arm.to + arm.inwards; angle++) {
        const [here, next] = [armRadius(arm, angle), armRadius(arm, angle + 1)];
        // Norma's arm opens by a hair before its bend.
        expect(next / here, `${arm.name} at ${angle}`).toBeLessThan(1.001);
        expect(next / here, `${arm.name} at ${angle}`).toBeGreaterThan(0.99);
      }
    }
  });

  it('leaves room for the real stars around the Sun, and keeps to the disc', () => {
    const { positions, colors } = milkyWay(seededRandom(1));
    expect(positions.length).toBe(colors.length);
    const at = new Vector3();
    let widest = 0;
    for (let i = 0; i < positions.length; i += 3) {
      at.fromArray(positions, i);
      expect(at.distanceTo(SUN_IN_GALAXY)).toBeGreaterThanOrEqual(300);
      widest = Math.max(widest, at.length());
    }
    expect(widest).toBeGreaterThan(14_000);
    expect(widest).toBeLessThan(22_000);
  });

  it('points the near end of the bar to the left of the centre as seen from here', () => {
    const { positions, colors } = milkyWay(seededRandom(1));
    let [left, right] = [0, 0];
    for (let i = 0; i < positions.length; i += 3) {
      // Only the bar is this yellow, and only its near half is on our side.
      if (colors[i + 2] !== 0.52 || positions[i]! > -1500) continue;
      if (positions[i + 1]! > 0) left++;
      else right++;
    }
    expect(left).toBeGreaterThan(5 * right);
  });
});

it('keeps imagined galaxies within their real size, without a rim', () => {
  for (const shape of ['spiral', 'round', 'patchy'] as const) {
    const { positions } = imaginedGalaxy(seededRandom(2), shape);
    let [outside, rim] = [0, 0];
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!);
      if (r > 1) outside++;
      if (r > 0.99) rim++;
    }
    expect(outside, shape).toBe(0);
    expect(rim / (positions.length / 3), shape).toBeLessThan(0.01);
  }
});

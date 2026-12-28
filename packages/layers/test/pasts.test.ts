import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TODAY, YEAR } from '../src/cosmology';
import { MilkyWayPast } from '../src/milkyWayPast';
import { FALL_BEGAN, FIRST_SOLIDS, MOON_IMPACT, SolarBirth, SYSTEM_TODAY } from '../src/solarBirth';

const BILLION = 1e9 * YEAR;
const MILLION = 1e6 * YEAR;
const seeded = (seed: number) => () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);

describe('The history of our galaxy', () => {
  const sun = new Vector3(-8178, 0, 20);
  const past = new MilkyWayPast({ picture: { positions: [1000, 0, 0, 0, 9000, 10], colors: [1, 1, 1, 1, 1, 1], parts: [0, 2] }, sun, random: seeded(5), pointScale: 1, sparing: true });

  it('ends with the Sun and its neighbours where they are', () => {
    expect(past.sunAt(TODAY).distanceTo(sun)).toBeLessThan(1);
    const now = Object.fromEntries(past.places(TODAY * 0.99999).map(({ name, position }) => [name, position]));
    // Measured by Vasiliev et al. 2021, in parsecs.
    expect(now['Sagittarius Dwarf']!.distanceTo(new Vector3(17_900, 2600, -6600))).toBeLessThan(300);
    expect(now['Large Magellanic Cloud']!.distanceTo(new Vector3(-600, -41_300, -27_100))).toBeLessThan(300);
    expect(now['Gaia-Enceladus']).toBeUndefined();
  });

  it('has Gaia-Enceladus come in from outside, until 11 billion years ago', () => {
    const far = (age: number) => past.places(age).find(({ name }) => name === 'Gaia-Enceladus')?.position.length();
    expect(far(1.2 * BILLION)).toBeGreaterThan(90_000);
    expect(far(2.7 * BILLION)).toBeLessThan(20_000);
    expect(far(3 * BILLION)).toBeUndefined();
  });

  it('keeps the Sun as far from the middle, and turns it about twenty times', () => {
    let turns = 0;
    let before = past.sunAt(FALL_BEGAN).clone();
    for (let age = FALL_BEGAN; age < TODAY; age += 5 * MILLION) {
      const at = past.sunAt(age).clone();
      expect(Math.hypot(at.x, at.y)).toBeCloseTo(8178, 3);
      turns += before.angleTo(at) / (2 * Math.PI);
      before = at;
    }
    expect(turns).toBeGreaterThan(18);
    expect(turns).toBeLessThan(23);
  });
});

describe('The history of the Solar System', () => {
  const SIZES: Record<string, number> = { Mercury: 0.387, Venus: 0.723, Earth: 1, Mars: 1.524, Jupiter: 5.203, Saturn: 9.58, Uranus: 19.2, Neptune: 30.07 };
  const orbit = (name: string, points: number) => Array.from({ length: points }, (_, i) => new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 0, 1), 0.7 * SIZES[name]! + (2 * Math.PI * i) / points).multiplyScalar(SIZES[name]!));
  const birth = new SolarBirth({ paths: { orbit }, random: seeded(9), pointScale: 1, sparing: true, shareOf: (time) => Math.min(1, time / SYSTEM_TODAY) ** 0.2 });
  const at = (time: number) => Object.fromEntries(birth.places(time).map(({ name, position }) => [name, position]));

  it('ends with all planets where they are today', () => {
    const now = at(SYSTEM_TODAY);
    expect(Object.keys(now).sort()).toEqual(Object.keys(SIZES).sort());
    for (const [name, position] of Object.entries(now)) expect(position.distanceTo(orbit(name, 720)[0]!), name).toBeLessThan(1e-6);
  });

  it('began 4.567 billion years ago, and the first grains formed then', () => {
    expect((TODAY - FALL_BEGAN - FIRST_SOLIDS) / BILLION).toBeCloseTo(4.5673, 4);
  });

  it('has no planets at first, and Jupiter before the Earth', () => {
    expect(at(0.1 * MILLION)).toEqual({});
    const early = at(1.2 * MILLION);
    expect(early.Jupiter).toBeDefined();
    expect(early.Earth).toBeUndefined();
    expect(at(65 * MILLION).Earth).toBeDefined();
  });

  it('moves the large planets apart', () => {
    const [before, after] = [at(6 * MILLION), at(30 * MILLION)];
    expect(before.Neptune!.length()).toBeCloseTo(16.8, 1);
    expect(after.Neptune!.length()).toBeCloseTo(30.07, 1);
    expect(before.Jupiter!.length()).toBeGreaterThan(after.Jupiter!.length());
  });

  it('has a world hit the Earth when the Moon formed', () => {
    const { Theia, Earth } = at(MOON_IMPACT * (1 - 1e-6));
    expect(Theia!.distanceTo(Earth!)).toBeLessThan(0.02);
    const { Theia: earlier, Earth: then } = at(40 * MILLION);
    expect(earlier!.distanceTo(then!)).toBeGreaterThan(0.02);
    expect(at(MOON_IMPACT * 1.001).Theia).toBeUndefined();
  });

  it('is the same at a moment, whichever way one came', () => {
    const there = JSON.stringify(at(45 * MILLION));
    at(4000 * MILLION);
    expect(JSON.stringify(at(45 * MILLION))).toBe(there);
  });
});

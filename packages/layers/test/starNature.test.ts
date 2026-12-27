import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../../apps/web/src/placeholder/clouds';
import { faceOf, natureOf, SUN_RADIUS, type StarKnown, type StarNature } from '../src';
import { activityOf, speedLike, swingingRadius, turnAfter } from '../src/starNature';

const sight = new Vector3(0, 0, 1);
const unknown: StarKnown = { kmPerSecond: null, tilt: null, traits: {}, studied: false };
const like = (kelvin: number, suns: number, seed: number, known: Partial<StarKnown> = {}) => natureOf(kelvin, suns * SUN_RADIUS, { ...unknown, ...known }, sight, seededRandom(seed));
const many = (kelvin: number, suns: number, count = 1200) => Array.from({ length: count }, (_, seed) => like(kelvin, suns, seed));
const turnOf = ({ speed }: StarNature, suns: number) => (2 * Math.PI * suns * SUN_RADIUS) / speed / 86_400;
const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!;

describe('What sets a star apart', () => {
  it('follows what was measured on stars of its kind', () => {
    // At its age, the Sun should take about 26 days for one turn, and it has as many spots as the Sun.
    expect(turnAfter(5772, 4570)).toBeGreaterThan(24.5);
    expect(turnAfter(5772, 4570)).toBeLessThan(28);
    expect(activityOf(1, 25.4)).toBeCloseTo(1, 1);
    // Half of the stars like Sirius are seen to turn faster than about 100 km/s.
    expect(speedLike(9300, 1.9, 0.5)).toBeGreaterThan(90);
    expect(speedLike(9300, 1.9, 0.5)).toBeLessThan(110);
    // Mira is between 300 and 400 times as wide as the Sun.
    expect(swingingRadius(3210, { swells: [332, 8.1] })).toBeGreaterThan(300);
    expect(swingingRadius(3210, { swells: [332, 8.1] })).toBeLessThan(400);
    // Betelgeuse takes about 30 years for one turn.
    const betelgeuse = middle(many(3740, 720, 200).map((nature) => turnOf(nature, 720) / 365));
    expect(betelgeuse).toBeGreaterThan(20);
    expect(betelgeuse).toBeLessThan(40);
  });

  it('is always the same for one star, and never the same for two', () => {
    for (const [kelvin, suns] of [[3100, 0.2], [5772, 1], [9500, 2], [21_000, 5], [4500, 20], [3300, 200], [15_000, 0.012]] as const) {
      expect(like(kelvin, suns, 5)).toEqual(like(kelvin, suns, 5));
      const all = many(kelvin, suns, 400);
      expect(new Set(all.map(({ speed, seed, axis }) => `${speed.toFixed(3)} ${seed} ${axis.x.toFixed(6)}`)).size).toBe(400);
      for (const nature of all) {
        const { speed, activity, belt, disc, haze } = nature;
        // None of them is torn apart, or has spots where there is no room for them.
        expect(faceOf(kelvin, suns * SUN_RADIUS, speed).flat).toBeGreaterThan(0.7);
        expect(activity).toBeLessThanOrEqual(100);
        expect(belt[1]).toBeLessThan(65);
        expect(disc === 0 || disc >= 3).toBe(true);
        expect(haze).toBeGreaterThan(0);
      }
    }
  });

  it('gives as many of them something rare as astronomers count, and none that were looked at without finding it', () => {
    const share = (stars: StarNature[], has: (star: StarNature) => unknown) => stars.filter(has).length / stars.length;
    expect(share(many(12_500, 2.6), ({ disc }) => disc)).toBeCloseTo(1 / 6, 1);
    expect(share(many(9800, 2), ({ patches }) => patches)).toBeCloseTo(1 / 12, 1);
    // A quarter of the red dwarfs have not slowed down yet, and are covered in spots.
    const dwarfs = many(3100, 0.2);
    expect(share(dwarfs, ({ activity }) => activity > 50)).toBeCloseTo(0.25, 1);
    expect(share(many(5772, 1), ({ activity }) => activity > 50)).toBeLessThan(0.05);
    // The coolest giants all breathe.
    expect(share(many(3000, 250), ({ swells }) => swells)).toBe(1);
    const studied = Array.from({ length: 500 }, (_, seed) => like(12_500, 2.6, seed, { studied: true, kmPerSecond: 150 }));
    expect(share(studied, ({ patches, disc, waves, swells }) => patches || disc || waves || swells)).toBe(0);
  });

  it('gives the heaviest stars bright spots, and the others that do not boil none', () => {
    const [heavy, light] = [many(25_000, 7, 100), many(9500, 1.9, 100)];
    expect(faceOf(25_000, 7 * SUN_RADIUS).spotsCooler).toBeLessThan(0);
    expect(heavy.every(({ activity, patches, cap }) => cap === 0 && (activity > 0 || patches > 0))).toBe(true);
    expect(light.every(({ activity }) => activity === 0)).toBe(true);
    // On stars that do boil, spots are cooler than what is around them.
    for (const kelvin of [3000, 4500, 5772]) expect(faceOf(kelvin, 0.8 * SUN_RADIUS).spotsCooler).toBeGreaterThan(0.08);
  });

  it('keeps to what is known about a star', () => {
    // Alioth: one turn in 5.09 days, while its edge seems to move at 38 km/s.
    const alioth = like(9700, 4.47, 1, { kmPerSecond: 38, studied: true, traits: { turns: 5.09, patches: 1 } });
    expect(turnOf(alioth, 4.47)).toBeCloseTo(5.09, 3);
    expect((alioth.speed / 1000) * alioth.axis.clone().cross(sight).length()).toBeCloseTo(38, 0);
    expect(alioth.patches).toBeGreaterThan(0.4);
    // Pleione threw off its disc, so it has to turn nearly as fast as it can.
    const pleione = like(12_300, 3.3, 1, { kmPerSecond: 329, studied: true, traits: { disc: 1 } });
    expect(pleione.disc).toBeGreaterThan(2.9);
    expect(faceOf(12_300, 3.3 * SUN_RADIUS, pleione.speed).flat).toBeLessThan(0.78);
    // The axis of the path of a companion is that of the star, and Algol always shows its companion the same side.
    const algol = like(12_300, 2.73, 1, { studied: true, traits: { pair: [2.867, 13.3, 3.48, 4500, 0.95, 81] } });
    expect((algol.axis.angleTo(sight) * 180) / Math.PI).toBeCloseTo(81, 5);
    expect(turnOf(algol, 2.73)).toBeCloseTo(2.867, 3);
  });
});

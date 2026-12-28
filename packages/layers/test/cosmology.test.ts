import { describe, expect, it } from 'vitest';
import { ageAt, growthAt, kelvinAt, sizeAt, TODAY, YEAR } from '../src/cosmology';

/** How much longer light was stretched since, and years and degrees then: astropy 6.1 with Planck18, whose `age` is not exact for the last one, so that was added up in smaller parts. */
const KNOWN = [
  [0.1, 12441687151, 2.99805], [0.3, 10258556096, 3.54315], [0.645, 7621991992, 4.4834475], [1, 5851343299.9, 5.451], [2, 3276830384.5, 8.1765], [3, 2143753837.3, 10.902],
  [5, 1170706041, 16.353], [7.7, 670591251.8, 23.71185], [10, 471414782.8, 29.9805], [14.44, 283070667.3, 42.08172], [20, 178111628.4, 57.2355], [30, 98957558.2, 84.4905],
  [50, 46573670.9, 139.0005], [100, 16440461.3, 275.2755], [200, 5684316.2, 547.8255], [500, 1340269.3, 1365.4755], [1089.8, 372315.4, 2972.9754], [3400, 51073.77, 9269.4255], [10000, 6836.65, 27257.7255],
] as const;

describe('The age, size and heat of the universe', () => {
  it('are those that astronomers work out', () => {
    expect(TODAY / YEAR / 1e9).toBeCloseTo(13.787, 2);
    for (const [stretch, years, kelvin] of KNOWN) {
      const size = 1 / (1 + stretch);
      expect(Math.abs(ageAt(size) / YEAR / years - 1), `age at ${stretch}`).toBeLessThan(0.001);
      expect(Math.abs(sizeAt(years * YEAR) / size - 1), `size at ${stretch}`).toBeLessThan(0.001);
      expect(Math.abs(kelvinAt(years * YEAR) / kelvin - 1), `heat at ${stretch}`).toBeLessThan(0.001);
    }
  });

  it('go on without a jump from the first trillionth of a second', () => {
    let [size, kelvin] = [sizeAt(1e-12), kelvinAt(1e-12)];
    // About as hot as 484 billion electronvolts, and everything that can be seen today was as wide as Earth's way round the Sun is far.
    expect(kelvin * 8.617e-5 / 1e9).toBeCloseTo(484, -1);
    for (let log = -12; log <= Math.log10(TODAY); log += 0.02) {
      const [nextSize, nextKelvin] = [sizeAt(10 ** log), kelvinAt(10 ** log)];
      expect(nextSize).toBeGreaterThanOrEqual(size);
      expect(nextSize / size).toBeLessThan(1.09);
      expect(nextKelvin).toBeLessThanOrEqual(kelvin);
      [size, kelvin] = [nextSize, nextKelvin];
    }
    expect(size).toBeCloseTo(1, 1);
    expect(sizeAt(TODAY)).toBe(1);
  });

  it('know how far lumps had grown', () => {
    expect(growthAt(1)).toBe(1);
    expect(growthAt(0)).toBe(0);
    // They grew with the universe at first, and more slowly since it grows faster.
    expect(growthAt(0.01) / 0.01).toBeCloseTo(1.278, 2);
    expect(growthAt(0.5)).toBeCloseTo(0.6118, 2);
  });
});

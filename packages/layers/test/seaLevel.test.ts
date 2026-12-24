import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SeaLevel } from '../src';

const file = readFileSync(new URL('../../../apps/web/public/sea-level.bin', import.meta.url));
const seaLevel = new SeaLevel(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);

it('knows how far sea level is from the ellipsoid', () => {
  // The highest is by New Guinea and the lowest by Sri Lanka.
  expect(seaLevel.at({ latitude: 52.37, longitude: 4.9 })).toBeCloseTo(43, 0);
  expect(seaLevel.at({ latitude: 54.69, longitude: 25.28 })).toBeCloseTo(24.8, 0);
  expect(seaLevel.at({ latitude: 4.7, longitude: 78.8 })).toBeLessThan(-105);
  expect(seaLevel.at({ latitude: -8.4, longitude: 147.4 })).toBeGreaterThan(80);
});

it('has no jumps, not even at the poles, Greenwich or the date line', () => {
  for (const [latitude, longitude] of [[90, 12], [-90, -170], [51.5, 0], [0, 180], [10.5, 359.99]] as const) {
    const here = seaLevel.at({ latitude, longitude });
    expect(Number.isFinite(here)).toBe(true);
    expect(seaLevel.at({ latitude, longitude: longitude - 360 })).toBeCloseTo(here, 6);
    expect(Math.abs(seaLevel.at({ latitude: latitude * 0.9999, longitude: longitude - 0.01 }) - here)).toBeLessThan(0.2);
  }
});

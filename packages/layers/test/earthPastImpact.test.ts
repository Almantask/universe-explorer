import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CONTACT, hoursAt, readImpact, weightsAt, type ImpactIndex } from '../src/earthPastImpact';

const folder = new URL('../../../apps/web/public/earth-past/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('impact.json', folder), 'utf8')) as ImpactIndex;
const bytes = gunzipSync(readFileSync(new URL('impact.bin', folder)));
const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

describe('The recording of the blow that made the Moon', () => {
  const impact = readImpact(index, buffer);
  const { hours, count, step, rows, columns } = index;
  const layer = impact.paths.length / hours.length;
  const placeOf = (moment: number, particle: number) => new Vector3().fromArray(impact.paths, moment * layer + 4 * particle).multiplyScalar(step);
  /** How far the ground of the Earth is from its middle, at one moment. */
  const groundAt = (moment: number) => Array.from({ length: rows * columns }, (_, i) => 0.6 + (1.2 * impact.earth[2 * (moment * rows * columns + i)]!) / 255);

  it('begins with two worlds that are round, and ends with one', () => {
    for (const moment of [0, hours.length - 1]) {
      const ground = groundAt(moment).sort((a, b) => a - b);
      expect(ground[Math.floor(ground.length * 0.05)]).toBeGreaterThan(0.9);
      expect(ground[Math.floor(ground.length * 0.95)]).toBeLessThan(1.12);
    }
    // In between, it is hit out of shape.
    expect(Math.max(...groundAt(hours.findIndex((hour) => hour > CONTACT + 0.4)))).toBeGreaterThan(1.3);
  });

  it('has Theia come near until the two touch', () => {
    const far = index.theia.map((at) => Math.hypot(...at));
    expect(far[0]).toBeCloseTo(3.6, 0);
    const touching = hours.findIndex((hour) => hour >= CONTACT);
    // Theia is about half as wide as the Earth.
    expect(far[touching]).toBeGreaterThan(1.2);
    expect(far[touching]).toBeLessThan(1.75);
  });

  it('throws up a lot, of which a lump stays far out', () => {
    expect(count).toBeGreaterThan(1000);
    const heights = Array.from({ length: count }, (_, particle) => placeOf(hours.length - 1, particle).length());
    expect(heights.filter((height) => height > 1.5).length).toBeGreaterThan(100);
    expect(Math.hypot(...index.clump.at(-1)!)).toBeGreaterThan(2);
    expect(index.spread.at(-1)).toBeLessThan(0.5);
  });

  it('never has a piece jump', () => {
    for (let particle = 0; particle < count; particle += 7) {
      for (let moment = 1; moment < hours.length; moment++) {
        // The fastest go at some 17 kilometres a second, and one of those is 0.565 radii in an hour.
        expect(placeOf(moment, particle).distanceTo(placeOf(moment - 1, particle)) / (hours[moment]! - hours[moment - 1]!)).toBeLessThan(20 * 0.565);
      }
    }
  });

  it('knows which pieces flew out side by side', () => {
    expect(impact.beside.length).toBe(3 * count);
    expect(Math.max(...impact.beside)).toBeLessThan(count);
  });

  it('refuses a file that was cut short', () => {
    expect(() => readImpact(index, buffer.slice(1))).toThrow('bytes instead of');
  });
});

describe('Time during the blow', () => {
  it('only goes forward, without a jump, and slowest when the two touch', () => {
    expect(hoursAt(0)).toBeCloseTo(CONTACT, 9);
    let before = hoursAt(-0.02);
    for (let since = -0.0199; since < 0.14; since += 0.0001) {
      const now = hoursAt(since);
      expect(now).toBeGreaterThan(before);
      expect(now - before).toBeLessThan(0.1);
      before = now;
    }
  });

  it('is between the right moments, and passes through each of them', () => {
    const hours = [0, 1, 2, 4, 5];
    const values = [3, 5, 4, 8, 1];
    const at = (now: number) => {
      const { first, weights, frame } = weightsAt(hours, now);
      expect(weights.reduce((sum, weight) => sum + weight)).toBeCloseTo(1, 9);
      return { frame, value: weights.reduce((sum, weight, i) => sum + weight * values[Math.min(4, Math.max(0, first + i))]!, 0) };
    };
    hours.forEach((hour, i) => expect(at(hour), `${hour}`).toMatchObject({ frame: i, value: expect.closeTo(values[i]!, 9) }));
    // Something that moves evenly keeps doing so, although the moments are not evenly spread.
    const { first, weights } = weightsAt(hours, 3.3);
    expect(weights.reduce((sum, weight, i) => sum + weight * hours[first + i]!, 0)).toBeCloseTo(3.3, 9);
    expect(at(-5).value).toBeCloseTo(3, 9);
    expect(at(50).value).toBeCloseTo(1, 9);
  });
});

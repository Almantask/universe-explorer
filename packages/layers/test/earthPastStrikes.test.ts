import { Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { STORMS, STRIKES } from '../src/earthPastGround';
import { stormsAt, strikesAt, type Strike } from '../src/earthPastStrikes';

const side = new Vector3(1, 0, 0);
const copyOf = (strikes: Strike[]) => strikes.map(({ at, since, from }) => [...at.toArray(), since, ...from.toArray()]);

describe('Rocks from space', () => {
  it('are the same at a moment, whichever way one came', () => {
    const out: Strike[] = [];
    const first = copyOf(strikesAt(0.03, 1, side, out));
    strikesAt(0.5, 0.2, side, out);
    expect(copyOf(strikesAt(0.03, 1, side, out))).toEqual(first);
    expect(copyOf(strikesAt(0.03, 1, side, []))).toEqual(first);
  });

  it('are more the harder it rains, and none once that is over', () => {
    const many = (rain: number) => {
      let sum = 0;
      for (let share = 0; share < 1; share += 0.01) sum += strikesAt(share, rain, side, []).filter(({ at }) => at.w > 0).length;
      return sum;
    };
    expect(many(0)).toBe(0);
    expect(many(0.3)).toBeGreaterThan(many(0.1));
    expect(many(1)).toBe(100 * STRIKES);
  });

  it('hit where they fell towards, mostly on the side that one looks at', () => {
    let near = 0;
    let all = 0;
    for (let share = 0; share < 1; share += 0.01) {
      for (const { at, from, since } of strikesAt(share, 1, side, [])) {
        const place = new Vector3(at.x, at.y, at.z);
        expect(place.length()).toBeCloseTo(1, 9);
        // They come from above.
        expect(from.dot(place)).toBeGreaterThan(0);
        expect(Math.abs(since)).toBeLessThanOrEqual(1);
        if (place.dot(side) > 0) near++;
        all++;
      }
    }
    expect(near / all).toBeGreaterThan(0.75);
  });
});

describe('Storms', () => {
  it('turn against the clock in the north and with it in the south, and come and go without a jump', () => {
    const middles = Array.from({ length: STORMS }, () => new Vector4());
    const spins = new Float32Array(STORMS);
    let before: number[] = [];
    for (let share = 0; share < 1; share += 0.0005) {
      stormsAt(share, middles, spins);
      const now = middles.map(({ x, y, z, w }, i) => {
        expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
        expect(w).toBeLessThan(0.5);
        // It says how far back to look for what is there now, so it is the other way round.
        if (Math.abs(spins[i]!) > 0.01) expect(Math.sign(spins[i]!)).toBe(-Math.sign(z));
        return spins[i]!;
      });
      before.forEach((spin, i) => expect(Math.abs(now[i]! - spin)).toBeLessThan(0.15));
      before = now;
    }
  });
});

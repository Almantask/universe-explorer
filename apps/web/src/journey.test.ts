import { describe, expect, it } from 'vitest';
import { BEND, ease, FASTEST, journey } from './journey';

describe('A journey from one view to another', () => {
  // From and to which log distance, and how far apart the two things are, in metres.
  const all = [[7.2, 7.2, 1e7], [6.5, 1, 4e6], [1, 6.5, 4e6], [0, 0.5, 2e7], [21, 21.4, 6e20], [15.5, 11.3, 1.5e11], [6.5, 6.6, 0], [2, 7, 1e-9]] as const;

  it('begins and ends exactly there, whichever way it goes', () => {
    for (const [from, to, apart] of all) {
      const { at } = journey(from, to, apart);
      expect(at(0).left).toBeCloseTo(1, 9);
      expect(at(0).log).toBeCloseTo(from, 9);
      expect(at(1)).toEqual({ left: 0, log: to });
      const back = journey(to, from, apart);
      for (const share of [0.2, 0.5, 0.9]) expect(back.at(1 - share).log).toBeCloseTo(at(share).log, 6);
    }
  });

  it('goes out far enough to see both, and always looks equally fast', () => {
    for (const [from, to, apart] of all) {
      const { at, decades, long } = journey(from, to, apart);
      let [before, gone, top] = [at(0), 0, from as number];
      const steps = 4000;
      for (let i = 1; i <= steps; i++) {
        const now = at(i / steps);
        // How much goes by, as a share of what is in view, and how much that gets larger or smaller.
        const by = ((before.left - now.left) * apart) / 10 ** ((before.log + now.log) / 2);
        const zoom = (now.log - before.log) * Math.LN10;
        if (apart > 1) expect(Math.hypot(BEND * BEND * by, zoom) / BEND / (long / steps), `${from} to ${to}`).toBeCloseTo(1, 2);
        gone += Math.abs(now.log - before.log);
        top = Math.max(top, now.log);
        before = now;
      }
      expect(gone).toBeCloseTo(decades, 3);
      expect(top).toBeGreaterThanOrEqual(Math.max(from, to) - 1e-9);
    }
    // Between two flowers on two continents, it goes far above the ground.
    const { at } = journey(0, 0.5, 2e7);
    expect(at(0.5).log).toBeGreaterThan(6.8);
  });

  it('starts and ends gently', () => {
    expect([ease(-1), ease(0), ease(0.5), ease(1), ease(2)]).toEqual([0, 0, 0.5, 1, 1]);
    let fastest = 0;
    for (let i = 0; i < 1000; i++) fastest = Math.max(fastest, (ease((i + 1) / 1000) - ease(i / 1000)) * 1000);
    expect(fastest).toBeCloseTo(FASTEST, 4);
  });
});

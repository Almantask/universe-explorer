import { describe, expect, it } from 'vitest';
import { Pace, STILL } from './pace';

const run = (pace: Pace, views: number, seconds: number | ((share: number) => number)) => {
  for (let i = 0; i < views; i++) pace.drew(typeof seconds === 'number' ? seconds : seconds(pace.share(true)), true);
};

describe('the pace', () => {
  it('draws what is small with fewer pixels than a sharp screen has, and all else with all of them', () => {
    const pace = new Pace(2);
    expect(pace.share(true)).toBe(0.75);
    expect(pace.share(false)).toBe(1);
    expect(new Pace(1).share(true)).toBe(1);
    expect(new Pace(1.5).share(true)).toBe(1);
  });

  it('stays at thirty views a second, however fast a computer is', () => {
    const pace = new Pace(1);
    run(pace, 200, 1 / 144);
    expect(pace.every).toBe(STILL);
    expect(pace.share(true)).toBe(1);
  });

  it('gives up pixels until a slow graphics card keeps up, and no more than that', () => {
    const pace = new Pace(2);
    // It takes as long as there are pixels.
    run(pace, 400, (share) => 0.08 * share ** 2);
    const share = pace.share(true);
    expect(0.08 * share ** 2).toBeLessThan(0.036);
    expect(share).toBeGreaterThan(0.6);
    expect(pace.every).toBe(STILL);
  });

  it('never goes so far that all of it is a blur, and then leaves time for all else', () => {
    const pace = new Pace(1);
    run(pace, 1000, 0.2);
    expect(pace.share(true)).toBeCloseTo(0.7);
    expect(pace.every).toBeGreaterThan(0.2);
  });

  it('takes no notice of a single slow view', () => {
    const pace = new Pace(2);
    for (let i = 0; i < 50; i++) run(pace, 10, (share) => (share && i % 2 ? 0.015 : 0.016));
    pace.drew(0.4, true);
    run(pace, 20, 0.016);
    expect(pace.share(true)).toBe(0.75);
  });

  it('dares more pixels again once there is time, and seldom where that was too slow before', () => {
    const pace = new Pace(2);
    run(pace, 10, 0.05);
    const fewer = pace.share(true);
    expect(fewer).toBeLessThan(0.75);
    run(pace, 200, 0.016);
    expect(pace.share(true)).toBe(fewer);
    run(pace, 600, 0.016);
    expect(pace.share(true)).toBe(0.75);
  });

  it('can be told to stay sharp', () => {
    const pace = new Pace(2);
    pace.sharp = true;
    run(pace, 100, 0.2);
    expect(pace.share(true)).toBe(0.75);
  });
});

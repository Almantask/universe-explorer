import { describe, expect, it } from 'vitest';
import { BODIES } from '../src/pastScenes/beasts';
import { bonesOf, sculptBody } from '../src/pastScenes/body';
import { ASHORE, crawlAt, CRAWL_LASTS, crawlerAt, goneAt, inland, waderBody, waderFace, waderFin, waderIs, waderSteps, WADER_GAIT } from '../src/pastScenes/crawl';
import { trailSheet } from '../src/pastScenes/shallows';

const MOMENTS = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe('The first one ashore', () => {
  it('swims, comes out of the water, and stays on land', () => {
    const [first, last] = [waderIs(0), waderIs(1)];
    expect(first.swims).toBe(1);
    expect(inland(first.x, first.y)).toBeLessThan(-5);
    // Its back is just above the water while it swims.
    expect(first.z + 0.13 + 0.16).toBeGreaterThan(0);
    expect(first.z).toBeLessThan(-0.1);
    expect(last.swims).toBe(0);
    expect(inland(last.x, last.y)).toBeGreaterThan(1.5);
    expect(last.z).toBeGreaterThan(0.05);
  });

  it('never goes back, never jumps, and never sinks into the ground', () => {
    let before = waderIs(0);
    for (const on of MOMENTS) {
      const now = waderIs(on);
      const second = CRAWL_LASTS / 1000;
      expect(Math.hypot(now.x - before.x, now.y - before.y) / second, `${on}`).toBeLessThan(1.6);
      expect(Math.abs(now.z - before.z) / second, `${on}`).toBeLessThan(0.3);
      expect(Math.abs(now.heading - before.heading) / second, `${on}`).toBeLessThan(0.6);
      expect(now.z, `${on}`).toBeGreaterThan(ASHORE.high(now.x, now.y) - 0.05);
      expect(goneAt(on)).toBeGreaterThanOrEqual(goneAt(Math.max(0, on - 0.001)));
      before = now;
    }
  });

  it('sets each fin down once for each push, and leaves it there', () => {
    for (const foot of WADER_GAIT.feet) {
      const landings = waderSteps.landings(foot).filter(({ on }) => on > 0.45);
      expect(landings.length).toBeGreaterThan(5);
      let before = waderSteps.foot(foot, 0);
      for (const on of MOMENTS) {
        const now = waderSteps.foot(foot, on);
        if (now.flown === 0 && before.flown === 0 && now.stood >= before.stood) expect(Math.hypot(now.x - before.x, now.y - before.y), `${on}`).toBeLessThan(1e-6);
        before = now;
      }
    }
  });

  it('has everything that one looks at above the water once it is out, and nothing that jumps', () => {
    for (const spot of [waderBody, waderFace, waderFin, crawlerAt]) {
      let before = spot(0);
      for (const share of MOMENTS) {
        const now = spot(share);
        expect(Math.hypot(...now.map((value, k) => value - before[k]!)), `${share}`).toBeLessThan(0.1);
        before = now;
      }
      expect(spot(0.8)[2]).toBeGreaterThan(0.05);
    }
    expect(crawlAt(1)).toBe(1);
  });

  it('has a neck, elbows and wrists', () => {
    const names = bonesOf(BODIES.tiktaalik).map(({ name }) => name);
    for (const name of ['neck', 'head', 'jaw', 'tail5', 'leftFrontUpper', 'leftFrontLower', 'leftFrontHand', 'rightHindHand']) expect(names).toContain(name);
    const pieces = sculptBody(BODIES.tiktaalik, 4);
    const all = pieces.flatMap(({ places }) => Array.from({ length: places.length / 3 }, (_, i) => places[3 * i]!));
    // About two and a half metres long.
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(2.2);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(2.8);
  });
});

describe('A trail in mud', () => {
  it('is deepest where something lay, has a low wall around that, and is there from its moment on', () => {
    const sheet = trailSheet({ from: [0, 0], wide: 1, dents: [{ at: [0.5, 0.5], turn: 0.3, long: 0.1, wide: 0.1, deep: 0.02, on: 0.4 }] }, 64);
    const { data } = sheet.image as unknown as { data: Float32Array };
    const at = (x: number, y: number) => data.slice(4 * (y * 64 + x), 4 * (y * 64 + x) + 4);
    expect(at(32, 32)[0]).toBeCloseTo(-0.02, 3);
    expect(at(32, 32)[1]).toBeCloseTo(0.4, 6);
    expect(at(39, 32)[0]).toBeGreaterThan(0.004);
    // Far away, nothing ever comes.
    expect(at(5, 5)[0]).toBe(0);
    expect(at(5, 5)[1]).toBeGreaterThan(1);
  });
});

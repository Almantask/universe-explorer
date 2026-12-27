import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { insideOf } from './particles';
import { seededRandom } from './placeholder/clouds';
import { Quarks } from './quarks';

describe('the quarks of a proton', () => {
  const model = insideOf('H');
  const start = model.quarks.map(({ at }) => at);
  const quarks = new Quarks(start, seededRandom(4));
  const energy = quarks.energy;
  const seen = { most: 0, mean: 0, count: 0, slowest: Infinity, fastest: 0, energy: [Infinity, 0], middle: 0, swaps: 0 };
  let [before, colors] = [quarks.at.map((at) => at.clone()), quarks.colors.join()];
  const visited = start.map(() => new Set<string>());
  it('start where they are drawn when nothing moves', () => {
    expect(quarks.at).toEqual(start);
    // The strings meet with the same angle between any two of them.
    const ways = start.map((at) => at.clone().sub(quarks.joint));
    for (const [i, way] of ways.entries()) expect((way.angleTo(ways[(i + 1) % 3]!) * 180) / Math.PI).toBeCloseTo(120, 0);
  });

  it('go at the speed of light, and stay together', () => {
    for (let i = 0; i < 60 * 120; i++) {
      quarks.advance(1 / 60);
      quarks.at.forEach((at, q) => {
        const speed = at.distanceTo(before[q]!) * 60;
        seen.slowest = Math.min(seen.slowest, speed);
        seen.fastest = Math.max(seen.fastest, speed);
        seen.most = Math.max(seen.most, at.length());
        seen.mean += at.length();
        seen.count++;
        visited[q]!.add(at.toArray().map((x) => Math.sign(x)).join());
      });
      seen.energy = [Math.min(seen.energy[0]!, quarks.energy), Math.max(seen.energy[1]!, quarks.energy)];
      seen.middle = Math.max(seen.middle, quarks.at.reduce((sum, at) => sum.add(at), new Vector3()).length() / 3);
      before = quarks.at.map((at) => at.clone());
      if (quarks.colors.join() !== colors) seen.swaps++;
      colors = quarks.colors.join();
    }
    expect(seen.slowest).toBeGreaterThan(0.27);
    expect(seen.fastest).toBeLessThan(0.33);
    expect(seen.most).toBeLessThan(1);
    // On average they are about as far out as the width of a proton says.
    expect(seen.mean / seen.count).toBeGreaterThan(0.3);
    expect(seen.mean / seen.count).toBeLessThan(0.6);
    expect(seen.middle).toBeLessThan(0.25);
    for (const parts of visited) expect(parts.size).toBeGreaterThan(5);
  });

  it('neither gain nor lose energy', () => {
    expect(seen.energy[0]).toBeGreaterThan(0.98 * energy);
    expect(seen.energy[1]).toBeLessThan(1.02 * energy);
  });

  it('keep swapping their colours, of which there is always one each', () => {
    expect(seen.swaps).toBeGreaterThan(50);
    expect([...quarks.colors].sort()).toEqual([0, 1, 2]);
  });
});

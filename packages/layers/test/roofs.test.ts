import { describe, expect, it } from 'vitest';
import { asPoints, flatRoof, raiseRoof, type Roof, type RoofPlan } from '../src/roofs';
import { trialsFor } from '../src/architect';
import { realPlans } from './support';

const rectangle = (long: number, wide: number) => [0, 0, long, 0, long, wide, 0, wide];
const plain = (sides: number, still: number[] = []): RoofPlan => ({ profile: [[0, 0], [1000, 1000]], speeds: [Array.from({ length: sides }, (_, i) => (still.includes(i) ? 0 : 1))] });

/** Square metres of ground that a roof lies over. */
function covered({ slopes }: Roof): number {
  let [sum, turned] = [0, 0];
  for (let i = 0; i < slopes.length; i += 9) {
    const [ax, ay, , bx, by, , cx, cy] = slopes.slice(i, i + 9) as [number, number, number, number, number, number, number, number];
    const area = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    if (area < 0) turned -= area;
    sum += area;
  }
  // Every slope faces up, but for slivers where three sides meet.
  expect(turned).toBeLessThan(sum * 0.001 + 1e-6);
  return sum;
}

describe('roofs', () => {
  it('slope to all sides of a house, with a ridge in the middle', () => {
    const roof = raiseRoof([rectangle(12, 8)], plain(4))!;
    expect(covered(roof)).toBeCloseTo(96, 6);
    expect(roof.peak[2]).toBeCloseTo(4, 6);
    expect(roof.peak[1]).toBeCloseTo(4, 6);
    expect(roof.gables).toEqual([]);
    // The ridge begins and ends as far from the ends as from the sides.
    const ridge = Array.from({ length: roof.slopes.length / 3 }, (_, i) => roof.slopes.slice(i * 3, i * 3 + 3)).filter(([, , z]) => z! > 3.999);
    expect([Math.min(...ridge.map(([x]) => x!)), Math.max(...ridge.map(([x]) => x!))].map((x) => Math.round(x))).toEqual([4, 8]);
  });

  it('have a gable over each side that stays where it is', () => {
    const roof = raiseRoof([rectangle(12, 8)], plain(4, [1, 3]))!;
    expect(covered(roof)).toBeCloseTo(96, 6);
    expect(roof.peak[2]).toBeCloseTo(4, 6);
    expect(roof.gables.map(({ side }) => side).sort()).toEqual([1, 3]);
    for (const { corners } of roof.gables) expect(Math.max(...corners.filter((_, i) => i % 3 === 2))).toBeCloseTo(4, 6);
  });

  it('go round corners and around courtyards', () => {
    const corner = [0, 0, 20, 0, 20, 8, 8, 8, 8, 20, 0, 20];
    const roof = raiseRoof([corner], plain(6))!;
    expect(covered(roof)).toBeCloseTo(20 * 8 + 8 * 12, 5);
    expect(roof.peak[2]).toBeGreaterThan(3.99);
    expect(roof.peak[2]).toBeLessThan(4.8);
    const yard = raiseRoof([rectangle(30, 30), [10, 10, 10, 20, 20, 20, 20, 10]], plain(8))!;
    expect(covered(yard)).toBeCloseTo(800, 5);
    expect(yard.peak[2]).toBeCloseTo(5, 5);
  });

  it('can bend on the way up', () => {
    const roof = raiseRoof([rectangle(20, 12)], { profile: [[0, 0], [1, 3], [5, 4]], speeds: [[1, 1, 1, 1]] })!;
    expect(covered(roof)).toBeCloseTo(240, 5);
    expect(roof.peak[2]).toBeCloseTo(4, 6);
  });

  it('are laid flat without a gap where nothing slopes', () => {
    const corners = flatRoof([rectangle(30, 30), [10, 10, 10, 20, 20, 20, 20, 10]].map(asPoints));
    let sum = 0;
    for (let i = 0; i < corners.length; i += 3) {
      const [[ax, ay], [bx, by], [cx, cy]] = corners.slice(i, i + 3) as [[number, number], [number, number], [number, number]];
      sum += ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    }
    expect(sum).toBeCloseTo(800, 6);
  });

  it('fit nearly every real house, however crooked', () => {
    let [all, worked] = [0, 0];
    for (const { plan, unit } of realPlans('9342-5207').concat(realPlans('9285-5213'))) {
      if (plan.piece || !plan.owned) continue;
      const { trials, outline } = trialsFor(plan, unit);
      all++;
      if (trials.length === 0) continue;
      worked++;
      for (const { roof } of trials) expect(covered(roof) / outline.area, `building ${plan.seed}`).toBeCloseTo(1, 1);
    }
    expect(all).toBeGreaterThan(2000);
    expect(worked / all).toBeGreaterThan(0.94);
  });
});

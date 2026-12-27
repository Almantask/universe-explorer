import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Nucleons } from './nucleons';
import { insideOf } from './particles';
import { seededRandom } from './placeholder/clouds';

describe.each(['C', 'Na', 'Fe'])('the nucleus of %s', (element) => {
  const { nucleons, nucleusRadius } = insideOf(element);
  const moving = new Nucleons(nucleons, 0, seededRandom(3));
  const seen = { swaps: 0, most: 0, closest: Infinity, way: 0, turns: 0 };
  let before = moving.at.map((at) => at.clone());
  for (let i = 0; i < 60 * 40; i++) {
    moving.advance(1 / 60);
    const changed = moving.changing.filter((share) => share === 1).length;
    seen.swaps += changed / 2;
    moving.at.forEach((at, n) => {
      seen.most = Math.max(seen.most, at.length());
      for (const other of moving.at.slice(0, n)) seen.closest = Math.min(seen.closest, at.distanceTo(other));
      if (moving.changing[n] !== 1 && n > 0) {
        seen.way += at.distanceTo(before[n]!) * 60;
        seen.turns++;
      }
    });
    before = moving.at.map((at) => at.clone());
  }

  it('stays together, and nothing ends up inside something else', () => {
    expect(seen.most).toBeLessThan(nucleusRadius + 1.2);
    expect(seen.closest).toBeGreaterThan(0.7);
  });

  it('has them go up to a quarter as fast as light', () => {
    // Light goes 3 femtometres in such a second.
    expect(seen.way / seen.turns / 3).toBeGreaterThan(0.1);
    expect(seen.way / seen.turns / 3).toBeLessThan(0.25);
    // They get somewhere else, and do not only tremble.
    const moved = moving.at.filter((at, i) => i > 0 && at.distanceTo(nucleons[i]!.at) > 1.5).length;
    expect(moved / nucleons.length).toBeGreaterThan(0.4);
  });

  it('has protons and neutrons swap what they are, but never the one that is looked at', () => {
    expect(seen.swaps).toBeGreaterThan(10);
    expect(moving.at[0]!.distanceTo(nucleons[0]!.at)).toBeLessThan(1e-9);
  });

  it('brings another one back to its place to look at it', () => {
    moving.hold(5);
    for (let i = 0; i < 180; i++) moving.advance(1 / 60);
    expect(moving.at[5]!.distanceTo(nucleons[5]!.at)).toBeLessThan(0.01);
  });
});

it('leaves a single proton alone', () => {
  const one = new Nucleons(insideOf('H').nucleons, 0);
  one.advance(1);
  expect(one.at).toEqual([new Vector3()]);
});

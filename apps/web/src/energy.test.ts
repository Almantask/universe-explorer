import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { freeing, hopping, hopsAcross } from './energy';
import { seededRandom } from './placeholder/clouds';
import { THINGS } from './things';

const crystalOf = (name: string) => THINGS.find((thing) => thing.name === name)!.crystal;

describe('light in a leaf', () => {
  beforeAll(() => {
    const file = readFileSync('apps/web/public/things/leaf.bin');
    crystalOf('leaf').fill(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  });

  it('hops to a neighbour within a trillionth of a second, and hardly ever far away', () => {
    expect(1 / hopsAcross(1.1)).toBeLessThan(1e-12);
    expect(1 / hopsAcross(1.1)).toBeGreaterThan(1e-13);
    expect(hopsAcross(1.1) / hopsAcross(2.2)).toBeCloseTo(64, 6);
  });

  it('goes from one green molecule to another one nearby, and is always at one of them', () => {
    const crystal = crystalOf('leaf');
    const greens = Array.from(crystal.kinds, (kind, i) => (crystal.looks[kind]!.element === 'Mg' ? crystal.atom([0, 0, 0], i)!.position : [])).flat();
    const energy = hopping(crystal, seededRandom(4));
    const visited = new Set<string>();
    let lit = 0;
    for (let i = 0; i < 1800; i++) {
      const glows = energy(1 / 30, new Vector3());
      expect(glows.length).toBeLessThanOrEqual(4);
      for (const { at, strength } of glows) {
        expect(Math.min(...greens.map((green) => green.distanceTo(at)))).toBe(0);
        expect(at.length()).toBeLessThan(8);
        expect(strength).toBeGreaterThanOrEqual(0);
        expect(strength).toBeLessThanOrEqual(2);
        visited.add(at.toArray().join());
      }
      if (glows.length > 0) lit++;
    }
    // Often enough that something is going on, and seldom enough that one can follow it.
    expect(visited.size).toBeGreaterThan(12);
    expect(visited.size).toBeLessThan(200);
    expect(lit).toBeGreaterThan(1200);
  });

  it('does nothing where there is nothing green', () => {
    expect(hopping(crystalOf('salt'))(1, new Vector3())).toEqual([]);
  });
});

describe('light in a solar panel', () => {
  it('sets an electron free, which is gone faster than one can follow', () => {
    const energy = freeing(crystalOf('panel'), seededRandom(9));
    let [flashes, before] = [0, 0];
    for (let i = 0; i < 1800; i++) {
      const glows = energy(1 / 30, new Vector3());
      if (glows.length > 0 && before === 0) flashes++;
      before = glows.length;
      if (glows.length === 0) continue;
      expect(glows[0]!.at.length()).toBeLessThan(3);
      expect(glows[1]!.ring).toBeLessThanOrEqual(23.1);
    }
    expect(flashes).toBeGreaterThan(9);
    expect(flashes).toBeLessThan(26);
  });
});

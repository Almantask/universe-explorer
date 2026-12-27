import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { orbitalsOf, shellsOf, spreadOut, WAVES_FROM, WAVES_TO } from './orbitals';
import { AtomModel, insideOf } from './particles';
import { seededRandom } from './placeholder/clouds';
import { ELEMENTS, THINGS } from './things';

const NAMES = Object.keys(ELEMENTS);
const degrees = (one: Vector3, other: Vector3) => (one.angleTo(other) * 180) / Math.PI;
const kinds = (element: string, bonds: Vector3[] = []) => orbitalsOf(element, bonds).map(({ kind }) => kind);
/** Neighbours of a carbon atom in a ring, 139 pm away in one plane. */
const ring = [0, 1, 2].map((i) => new Vector3(Math.cos((i * 2 * Math.PI) / 3), Math.sin((i * 2 * Math.PI) / 3), 0).multiplyScalar(139));

describe('the waves of electrons around a nucleus', () => {
  it.each(NAMES)('have room for all electrons that are drawn, and at least one wave for each pair: %s', (element) => {
    const orbitals = orbitalsOf(element);
    const drawn = shellsOf(element).reduce((sum, count) => sum + count, 0);
    expect(orbitals.reduce((sum, { electrons }) => sum + electrons, 0)).toBeCloseTo(drawn, 9);
    expect(orbitals.length).toBeLessThanOrEqual(16);
    for (const { electrons } of orbitals) expect(electrons).toBeLessThanOrEqual(2);
    expect(new Set(orbitals.map(({ shell }) => shell)).size).toBe(shellsOf(element).length);
  });

  it.each(NAMES)('are each somewhere with a chance of 1: %s', (element) => {
    for (const { wave, half, reach } of orbitalsOf(element)) {
      let [whole, near] = [0, 0];
      for (let log = Math.log(WAVES_FROM); log < Math.log(WAVES_TO); log += 0.005) {
        const away = Math.exp(log);
        const [round, shaped] = wave(away);
        const share = (round ** 2 + shaped ** 2) * away ** 3 * 0.005;
        whole += share;
        if (away < half) near += share;
      }
      expect(whole).toBeCloseTo(1, 1);
      expect(near).toBeGreaterThan(0.44);
      expect(near).toBeLessThan(0.56);
      expect(reach).toBeGreaterThan(2 * half);
    }
  });

  it('are smaller and faster the stronger the nucleus pulls', () => {
    const inner = NAMES.map((element) => orbitalsOf(element)[0]!);
    const protons = NAMES.map((element) => insideOf(element).protons);
    for (const [i, one] of inner.entries()) for (const [j, other] of inner.entries()) {
      if (protons[i]! <= protons[j]!) continue;
      expect(one.half).toBeLessThan(other.half);
      expect(one.volts).toBeGreaterThan(other.volts);
    }
    // Measured: it takes 13.6 electronvolts to pull the electron off a hydrogen atom.
    expect(orbitalsOf('H')[0]!.volts).toBe(13.6);
  });

  it('look the same on the screen as in the dots', () => {
    const random = seededRandom(5);
    for (const orbital of orbitalsOf('Fe')) {
      const spots = Array.from({ length: 3000 }, () => orbital.sample(random));
      const near = spots.filter(({ at }) => at.length() < orbital.half).length / spots.length;
      expect(near).toBeGreaterThan(0.46);
      expect(near).toBeLessThan(0.54);
      // None in the plane between two crests or troughs, for those that have one.
      if (orbital.kind === 'dumbbell') expect(spots.filter(({ at }) => Math.abs(at.clone().normalize().dot(orbital.axis!)) < 0.05).length).toBeLessThan(5);
      if (orbital.kind !== 'sphere') expect(Math.abs(spots.reduce((sum, { sign }) => sum + sign, 0))).toBeLessThan(orbital.kind === 'clover' ? 1500 : 250);
    }
  });

  it('are spread out as far from each other as they can be', () => {
    for (const given of [[], [new Vector3(0, 0, 1)], [new Vector3(0, 0, 1), new Vector3(0, Math.sin(1.91), Math.cos(1.91))]]) {
      const all = spreadOut(given, 4);
      expect(all).toHaveLength(4);
      // As the corners of a tetrahedron, as in diamond.
      for (const [i, one] of all.entries()) for (const other of all.slice(0, i)) expect(Math.abs(degrees(one, other) - 109.5)).toBeLessThan(3);
    }
    const flat = spreadOut([new Vector3(1, 0, 0)], 3);
    for (const [i, one] of flat.entries()) for (const other of flat.slice(0, i)) expect(degrees(one, other)).toBeCloseTo(120, 0);
  });

  it('point at the neighbours that share electrons', () => {
    const random = seededRandom(8);
    const bonds = spreadOut([new Vector3(0, 0.6, 0.8)], 4).map((way) => way.multiplyScalar(154));
    const orbitals = orbitalsOf('C', bonds).filter(({ kind }) => kind === 'bond');
    expect(orbitals).toHaveLength(4);
    for (const [i, { axis, sample, electrons }] of orbitals.entries()) {
      expect(electrons).toBe(1);
      expect(axis!.angleTo(bonds[i]!)).toBeLessThan(1e-6);
      const towards = Array.from({ length: 2000 }, () => sample(random).at.dot(axis!)).filter((along) => along > 0).length / 2000;
      expect(towards).toBeGreaterThan(0.75);
    }
  });

  it('are flat with one upright where carbon atoms form a ring', () => {
    expect(kinds('C', ring)).toEqual(['sphere', 'bond', 'bond', 'bond', 'double bond']);
    const upright = orbitalsOf('C', ring).at(-1)!;
    expect(Math.abs(upright.axis!.z)).toBeCloseTo(1, 6);
    expect(kinds('C', spreadOut([], 4).map((way) => way.multiplyScalar(154)))).toEqual(['sphere', 'bond', 'bond', 'bond', 'bond']);
    // The short bond of a carbonyl group, and the long one of an alcohol.
    expect(kinds('O', [new Vector3(0, 0, 123)])).toContain('double bond');
    expect(kinds('O', [new Vector3(0, 0, 143)])).not.toContain('double bond');
  });

  it('are two bonds and two pairs in a molecule of water', () => {
    const { crystal } = THINGS.find(({ name }) => name === 'barrel')!;
    const file = readFileSync('apps/web/public/things/barrel.bin');
    crystal.fill(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const oxygen = Array.from(crystal.kinds).findIndex((kind) => crystal.looks[kind]!.element === 'O');
    const model = insideOf('O', crystal.bondsOf({ block: [0, 0, 0], index: oxygen }).map((way) => way.multiplyScalar(1000)));
    expect(model.orbitals.map(({ kind, electrons }) => [kind, electrons])).toEqual([['sphere', 2], ['bond', 1], ['bond', 1], ['lone pair', 2], ['lone pair', 2]]);
    for (const bond of model.bonds) expect(Math.abs(bond.length() - 98)).toBeLessThan(10);
  });

  it('always have as many dots, whatever the neighbours are, so that links to them keep working', () => {
    for (const element of ['C', 'N', 'O', 'Si', 'H']) {
      const counts = [[], ring.slice(0, 1), ring.slice(0, 2), ring].map((bonds) => new AtomModel(element, bonds).electrons.length);
      expect(new Set(counts), element).toEqual(new Set([9000]));
    }
  });
});

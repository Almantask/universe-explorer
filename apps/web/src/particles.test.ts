import { describe, expect, it } from 'vitest';
import { AtomModel, insideOf, PROTON_RADIUS } from './particles';
import { ELEMENTS, THINGS } from './things';

const NAMES = Object.keys(ELEMENTS);

describe('the inside of an atom', () => {
  it('is known for every element that can be zoomed into', () => {
    for (const { crystal } of THINGS) for (const { element } of crystal.looks) expect(insideOf(element).protons).toBeGreaterThan(0);
    expect(() => new AtomModel('Xx')).toThrow();
  });

  it('has as many protons and neutrons as the most common kind', () => {
    // Mass numbers of the isotopes that NIST lists as the most common.
    const weights = { H: 1, C: 12, N: 14, O: 16, Na: 23, Mg: 24, Al: 27, Si: 28, P: 31, S: 32, Cl: 35, K: 39, Ca: 40, Mn: 55, Fe: 56 };
    expect(Object.keys(weights).sort()).toEqual([...NAMES].sort());
    for (const [element, weight] of Object.entries(weights)) {
      const { protons, neutrons, nucleons } = insideOf(element);
      expect(protons + neutrons, element).toBe(weight);
      expect(nucleons.filter(({ proton }) => proton), element).toHaveLength(protons);
      expect(nucleons[0]!.proton, element).toBe(true);
    }
  });

  it.each(NAMES)('packs them close together without any two in one place: %s', (element) => {
    const { nucleons, nucleusRadius } = insideOf(element);
    nucleons.forEach(({ at }, i) => nucleons.slice(0, i).forEach((other) => expect(at.distanceTo(other.at)).toBeGreaterThan(2 * PROTON_RADIUS - 0.1)));
    if (nucleons.length === 1) return expect(nucleusRadius).toBe(PROTON_RADIUS);
    for (const { at } of nucleons) expect(Math.min(...nucleons.filter((other) => other.at !== at).map((other) => other.at.distanceTo(at)))).toBeLessThan(2.4);
    // Measured nuclei are about 1.2 fm times the cube root of the number wide from the middle to the edge.
    const usual = 1.2 * Math.cbrt(nucleons.length);
    expect(nucleusRadius / usual).toBeGreaterThan(0.9);
    expect(nucleusRadius / usual).toBeLessThan(1.75);
  });

  it.each(NAMES)('gives every proton and neutron the quarks that add up to its charge: %s', (element) => {
    const model = insideOf(element);
    expect(model.quarks).toHaveLength(3 * model.nucleons.length);
    model.nucleons.forEach(({ proton, at }, nucleon) => {
      const own = model.quarks.filter((quark) => quark.nucleon === nucleon);
      expect(own).toHaveLength(3);
      expect(own.reduce((sum, { up }) => sum + (up ? 2 : -1), 0)).toBe(proton ? 3 : 0);
      for (const quark of own) expect(quark.at.distanceTo(at)).toBeLessThan(PROTON_RADIUS);
      expect(model.nucleonOf({ kind: 'quark', index: model.quarks.indexOf(own[1]!) })).toBe(nucleon);
    });
  });

  it.each(NAMES)('has the inner electrons closer than the outer ones: %s', (element) => {
    const { electrons, shells } = insideOf(element);
    const middle = shells.map((_, shell) => {
      const away = electrons.filter((one) => one.shell === shell).map(({ at }) => at.length()).sort((a, b) => a - b);
      return away[away.length >> 1]!;
    });
    middle.forEach((away, i) => i > 0 && expect(away).toBeGreaterThan(1.5 * middle[i - 1]!));
    // The outermost are about a tenth of a nanometre out, in picometres.
    expect(middle.at(-1)!).toBeGreaterThan(20);
    expect(middle.at(-1)!).toBeLessThan(200);
  });

  it('puts the one electron of hydrogen where Bohr did', () => {
    const { electrons } = insideOf('H');
    // The mean distance in the lowest state is one and a half times his radius.
    const mean = electrons.reduce((sum, { at }) => sum + at.length(), 0) / electrons.length;
    expect(mean / 52.9177).toBeCloseTo(1.5, 1);
  });

  it('finds one of each kind, where there is one', () => {
    const [salt, hydrogen] = [insideOf('Na'), insideOf('H')];
    for (const kind of ['nucleus', 'proton', 'neutron', 'quark', 'electron'] as const) {
      const part = salt.find(kind)!;
      expect(salt.has(part)).toBe(true);
      expect(salt.kindOf(part)).toBe(kind);
    }
    expect(hydrogen.find('neutron')).toBeNull();
    expect(salt.has({ kind: 'nucleon', index: 23 })).toBe(false);
    expect(salt.has({ kind: 'quark', index: 69 })).toBe(false);
  });

  it('is the same every time', () => {
    expect(new AtomModel('Fe').nucleons).toEqual(new AtomModel('Fe').nucleons);
  });
});

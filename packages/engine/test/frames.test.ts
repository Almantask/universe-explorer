import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AU, createCosmos, formatLength, FrameTree, LIGHT_YEAR, MEGAPARSEC, PARSEC } from '../src';
import { daylightAt } from './places';

const site = { latitude: 51.4779, longitude: -0.0015 };
const tree = createCosmos(daylightAt(site));
const frame = (id: string) => tree.get(id);

describe('FrameTree', () => {
  it('converts units between parent and child', () => {
    const onePc = tree.transformPoint(frame('galaxy'), frame('universe'), new Vector3(1, 0, 0));
    expect(onePc.length()).toBeCloseTo(1e-6, 18);
  });

  it('returns a point to where it started after a round trip', () => {
    // Tolerance is what 64-bit numbers can hold in the outer frame.
    const cases: [string, string, number][] = [
      ['planet', 'system', 1e-3],
      ['system', 'galaxy', 1e8],
      ['galaxy', 'universe', 1e6],
    ];
    for (const [inner, outer, toleranceMetres] of cases) {
      const start = new Vector3(0.3, -0.7, 0.2);
      const there = tree.transformPoint(frame(inner), frame(outer), start);
      const back = tree.transformPoint(frame(outer), frame(inner), there);
      expect(back.distanceTo(start) * frame(inner).metresPerUnit, `${inner} via ${outer}`).toBeLessThan(toleranceMetres);
    }
  });

  it('keeps directions consistent with positions', () => {
    const direction = new Vector3(0.2, 0.5, -0.8).normalize();
    const [from, to] = [frame('planet'), frame('galaxy')];
    const viaRotation = direction.clone().applyQuaternion(tree.rotation(from, to));
    const tip = tree.transformPoint(from, to, direction.clone().multiplyScalar(1e20));
    const viaPoints = tip.sub(tree.transformPoint(from, to, new Vector3())).normalize();
    expect(viaRotation.distanceTo(viaPoints)).toBeLessThan(1e-9);
  });

  it('places the nested frames at their real separations', () => {
    const gap = (a: string, b: string) =>
      tree.transformPoint(frame(a), frame(b), new Vector3()).length() * frame(b).metresPerUnit;
    expect(gap('planet', 'system') / AU).toBeCloseTo(1, 9);
    expect(gap('system', 'galaxy') / PARSEC).toBeCloseTo(8178, 0);
    expect(gap('galaxy', 'universe') / MEGAPARSEC).toBe(0);
  });

  it('points galactic north at its known place on the sky', () => {
    const pole = new Vector3(0, 0, 1).applyQuaternion(tree.rotation(frame('galaxy'), frame('universe')));
    expect((Math.asin(pole.z) * 180) / Math.PI).toBeCloseTo(27.128, 2);
    expect(((Math.atan2(pole.y, pole.x) * 180) / Math.PI + 360) % 360).toBeCloseTo(192.859, 2);
  });

  it('rejects malformed trees', () => {
    const base = { metresPerUnit: 1, contentRadiusMetres: 1, enterMetres: 1, exitMetres: 2, nearMetres: 1, farMetres: 2 };
    expect(() => new FrameTree([])).toThrow();
    expect(() => new FrameTree([{ ...base, id: 'a', exitMetres: 1 }])).toThrow(/exitMetres/);
    expect(() => new FrameTree([{ ...base, id: 'a' }, { ...base, id: 'b' }])).toThrow(/second root/);
    expect(() => new FrameTree([{ ...base, id: 'a' }, { ...base, id: 'a', parent: 'a' }])).toThrow(/Duplicate/);
    expect(() => new FrameTree([{ ...base, id: 'a', parent: 'b' }])).toThrow(/root/);
    expect(() => new FrameTree([{ ...base, id: 'a' }, { ...base, id: 'b', parent: 'missing' }])).toThrow(/Unknown/);
  });
});

describe('frames on demand', () => {
  it('adds a frame, converts through it, and removes it with everything inside', () => {
    const own = createCosmos(daylightAt({ latitude: 0, longitude: 0 }));
    const size = own.all().length;
    const spec = { metresPerUnit: AU, contentRadiusMetres: 1e9, enterMetres: 1e15, exitMetres: 2e15, nearMetres: 1, farMetres: 1e17 };
    const star = own.add({ ...spec, id: 'star', parent: 'galaxy', originInParent: new Vector3(100, 0, 0) });
    own.add({ ...spec, id: 'world', parent: 'star', metresPerUnit: 1 });
    expect(own.transformPoint(star, own.get('galaxy'), new Vector3()).x).toBe(100);
    own.remove(star);
    expect(own.all()).toHaveLength(size);
    expect(own.get('galaxy').children.map((f) => f.id)).toEqual(['system']);
    expect(() => own.remove(own.root)).toThrow(/root/);
  });
});

describe('formatLength', () => {
  it('picks a readable unit', () => {
    expect(formatLength(2)).toBe('2 m');
    expect(formatLength(12_345)).toBe('12.3 km');
    for (const [metres, text] of [[2e-3, '2 mm'], [5e-6, '5 µm'], [0.25e-9, '0.25 nm'], [53e-12, '53 pm'], [1.7e-15, '1.7 fm'], [2e-18, '2 am']] as const) expect(formatLength(metres)).toBe(text);
    expect(formatLength(AU)).toBe('1 AU');
    expect(formatLength(4.2 * LIGHT_YEAR)).toBe('4.2 light-years');
    expect(formatLength(1e6 * LIGHT_YEAR)).toBe('1 million light-years');
    expect(formatLength(13.8e9 * LIGHT_YEAR)).toBe('13.8 billion light-years');
  });
});

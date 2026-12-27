import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { areBonded, Atoms, Crystal, looseness, type AtomLook } from '../src';

const looks: AtomLook[] = [
  { element: 'C', radius: 0.077, color: 0x909090 },
  { element: 'O', radius: 0.066, color: 0xff0000 },
  { element: 'H', radius: 0.031, color: 0xffffff },
  { element: 'Na', radius: 0.1, color: 0x9000ff },
  { element: 'Cl', radius: 0.18, color: 0x00ff00 },
  { element: 'Fe', radius: 0.124, color: 0x804000 },
];
const [C, O, H, Na, Cl, Fe] = looks as [AtomLook, AtomLook, AtomLook, AtomLook, AtomLook, AtomLook];
/** Two molecules of water, the first of which holds on to the second, in a box that is much larger. */
const pair = (apart: number) =>
  new Crystal(
    {
      sides: [[3, 0, 0], [0, 3, 0], [0, 0, 3]],
      nearest: 0.3,
      depth: 2.9,
      atoms: [[0, 0, 0], [0.096, 0, 0], [-0.024, 0.093, 0], [apart, 0, 0], [apart + 0.03, 0.091, 0], [apart + 0.03, -0.091, 0]].map(([x, y, z], i) => [i % 3 ? 'H' : 'O', (x! + 1) / 3, (y! + 1) / 3, (z! - 1.4) / 3]),
    },
    looks,
    false,
  );
const bondsOf = (crystal: Crystal) => {
  const atoms = new Atoms(crystal);
  atoms.gather(new Vector3(1, 1, -1.4));
  return atoms.mesh.children.map((mesh) => (mesh as Atoms['mesh']).geometry.instanceCount);
};

describe('bonds', () => {
  it('are there where atoms share electrons, and not in salt or metal', () => {
    expect(areBonded(C, C, 0.154)).toBe(true);
    expect(areBonded(C, H, 0.109)).toBe(true);
    expect(areBonded(C, C, 0.25)).toBe(false);
    expect(areBonded(Na, Cl, 0.282)).toBe(false);
    expect(areBonded(Fe, Fe, 0.248)).toBe(false);
    expect(areBonded(H, H, 0.07)).toBe(false);
    expect(areBonded(O, H, 0.18)).toBe(false);
  });

  it('hold water together, and one molecule to the next if that is near enough', () => {
    const [near, far] = [bondsOf(pair(0.28)), bondsOf(pair(0.5))];
    // Two in each molecule, in all blocks that can be seen.
    expect(near[0]).toBeGreaterThan(3);
    // At the surface some are cut off.
    expect(near[0]! / far[0]!).toBeCloseTo(1, 1);
    expect(near[1]).toBeGreaterThan(0);
    expect(far[1]).toBe(0);
  });

  it('are forgotten together with the atoms, and found again', () => {
    const atoms = new Atoms(pair(0.28));
    const counts = () => [atoms.mesh, ...atoms.mesh.children].map((mesh) => (mesh as Atoms['mesh']).geometry.instanceCount);
    atoms.gather(new Vector3(1, 1, -1.4));
    const before = counts();
    atoms.release();
    expect(counts()).toEqual([0, 0, 0]);
    expect(atoms.list.length).toBe(0);
    atoms.gather(new Vector3(1, 1, -1.4));
    expect(counts()).toEqual(before);
  });

  it('are known for a single atom', () => {
    const steps = pair(0.28).bondsOf({ block: [0, 0, 0], index: 0 });
    expect(steps.map((step) => step.length().toFixed(3))).toEqual(['0.096', '0.096']);
  });

  it('are held in eight steps', () => {
    const steps = Array.from({ length: 8 }, (_, i) => looseness(i));
    expect(steps[0]).toBeLessThan(1);
    expect(steps[7]).toBeGreaterThan(1.5);
    for (let i = 1; i < 8; i++) expect(steps[i]! / steps[i - 1]!).toBeLessThan(1.13);
  });
});

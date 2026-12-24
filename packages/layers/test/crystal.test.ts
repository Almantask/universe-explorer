import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crystal, OPENING_SLOPE, type AtomLook, type CrystalData } from '../src/crystal';
import { Grain } from '../src/grain';

const LOOKS: AtomLook[] = [{ element: 'K', radius: 0.1, color: 0 }, { element: 'O', radius: 0.05, color: 0 }];
const upright: CrystalData = { sides: [[0.4, 0, 0], [0, 0.5, 0], [0, 0, 0.6]], nearest: 0.2, atoms: [['K', 0, 0, 0], ['O', 0.5, 0.4, 0.3]] };
const slanted: CrystalData = { ...upright, sides: [[0.86, 0, 0], [0.12, 1.3, 0], [-0.32, 0.21, 0.65]] };

/** Every atom at the surface within reach, found the slow way. */
function slowly(crystal: Crystal, centre: Vector3, reach: number): string[] {
  const found: string[] = [];
  for (let i = -30; i <= 30; i++) for (let j = -26; j <= 26; j++) for (let k = -14; k <= 14; k++) crystal.data.atoms.forEach((_, n) => {
    const { position } = crystal.atom([i, j, k], n)!;
    const gap = crystal.surface(position.x, position.y) - position.z;
    if (gap >= -1e-6 && gap <= crystal.depth && position.distanceTo(centre) <= reach) found.push([i, j, k, n].join());
  });
  return found.sort();
}

describe('the atoms at the surface of an opening', () => {
  for (const [name, data] of Object.entries({ upright, slanted })) {
    for (const square of [true, false]) {
      it(`are all found, each once, in ${name} blocks with a ${square ? 'square' : 'round'} opening`, () => {
        const crystal = new Crystal(data, LOOKS, square);
        for (const [x, y] of [[0, 0], [3, 2], [-4, 5], [2, -6]] as const) {
          const centre = new Vector3(x, y, crystal.surface(x, y));
          const found: string[] = [];
          crystal.forEachNear(centre, 2.5, (i, j, k, n, ...place) => {
            found.push([i, j, k, n].join());
            expect(new Vector3(...place).distanceTo(crystal.atom([i, j, k], n)!.position)).toBeLessThan(1e-9);
          });
          expect(found.length).toBeGreaterThan(20);
          expect(found.sort()).toEqual(slowly(crystal, centre, 2.5));
        }
      });
    }
  }

  it('can arrive later, from a file', () => {
    const file = new ArrayBuffer(14);
    new Int16Array(file, 0, 6).set([0, 0, 0, 100, -200, -300]);
    new Uint8Array(file, 12).set([1, 0]);
    const data: CrystalData = { sides: upright.sides, nearest: 0.2, density: 50, depth: 1, single: true, atoms: [['K', 0, 0, 0]], file: 'atoms.bin', kinds: [['O'], ['K']] };
    const crystal = new Crystal(data, LOOKS, false);
    expect(crystal.complete).toBe(false);
    expect(crystal.atom([0, 0, 0], 1)).toBeNull();
    crystal.fill(file);
    expect(crystal.complete).toBe(true);
    expect(crystal.atom([0, 0, 0], 0)!.element).toBe('K');
    const second = crystal.atom([0, 0, 0], 1)!;
    expect(second.element).toBe('O');
    expect(second.position.distanceTo(new Vector3(0.1, -0.2, -0.3))).toBeLessThan(1e-12);
    // It does not repeat.
    expect(crystal.atom([1, 0, 0], 0)).toBeNull();
    let count = 0;
    crystal.forEachNear(new Vector3(), 20, () => count++);
    expect(count).toBe(2);
    expect(crystal.hit(new Vector3(0.1, -0.2, 5), new Vector3(0, 0, -1), new Vector3(), 2)?.index).toBe(1);
    expect(() => crystal.fill(new ArrayBuffer(15))).toThrow();
  });
});

describe('a grain', () => {
  const grain = new Grain({ crystal: new Crystal(upright, LOOKS, false), depth: 40, outline: (angle) => 1000 + 200 * Math.cos(3 * angle), sides: [], color: 0 });
  /** The rays of a view that is as wide as it is high, and looks down or up by an angle. */
  const view = (down: number, wide = 0.5) => [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([x, y]) => new Vector3(x! * wide, 1, y! * wide).applyAxisAngle(new Vector3(1, 0, 0), -down));
  const straight = Math.PI / 2;

  it('fills the view once all of its corners land on the top', () => {
    // The corners of the view are 0.71 as far out as the camera is high.
    expect(grain.fills(new Vector3(0, 0, 40 + 790 / Math.SQRT1_2), view(straight))).toBe(true);
    expect(grain.fills(new Vector3(0, 0, 40 + 810 / Math.SQRT1_2), view(straight))).toBe(false);
    expect(grain.fills(new Vector3(500, 0, 40 + 790 / Math.SQRT1_2), view(straight))).toBe(false);
  });

  it('does not while the horizon is in view', () => {
    expect(grain.fills(new Vector3(0, 0, 50), view(0.3))).toBe(false);
  });

  it('fills it inside the opening as long as the view stays below the edge', () => {
    const slope = Math.atan(OPENING_SLOPE);
    const half = Math.atan(0.5);
    expect(grain.fills(new Vector3(0, 0, 0.001), view(half - slope + 0.02))).toBe(true);
    expect(grain.fills(new Vector3(0, 0, 0.001), view(half - slope - 0.02))).toBe(false);
    // The far side of the edge is what counts.
    expect(grain.fills(new Vector3(0, 0, 20), view(half - slope + 0.02))).toBe(false);
  });
});

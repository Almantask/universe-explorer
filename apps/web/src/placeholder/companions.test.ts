import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCosmos } from '@universe/engine';
import { natureOf, SUN_RADIUS, type StarPair } from '@universe/layers';
import { seededRandom } from './clouds';
import { addCompanion, beside, moveCompanion } from './companions';
import type { NearBody } from './world';

const sight = new Vector3(1, 2, -2).normalize();
const MIZAR: StarPair = [20.54, 53.6, 2.4, 9000, 0.5, 60];

function near(pair: StarPair, suns: number) {
  const tree = createCosmos({ origin: new Vector3(1, 0, 0), axes: new Quaternion() });
  const { id: _, ...spec } = tree.get('system').spec;
  const frame = tree.add({ ...spec, id: 'star', parent: 'galaxy', originInParent: new Vector3(20, 0, 0) });
  const radiusMetres = suns * SUN_RADIUS;
  const nature = natureOf(9000, radiusMetres, { kmPerSecond: null, tilt: null, traits: { pair }, studied: true }, sight, seededRandom(1));
  const star = { id: 'star', name: 'Star', title: 'Star', frame, radiusMetres, color: 0, eyeHeight: null, around: null, place: null!, kelvin: 9000, nature } satisfies NearBody;
  return { tree, star, companion: addCompanion(tree, star, pair, sight, new Date(0), seededRandom(2)) };
}

describe('Companions of stars', () => {
  it('go round as far away and in as many days as was measured', () => {
    const { companion } = near(MIZAR, 2.4);
    const metres = () => companion.frame.originInParent.length() * companion.frame.parent!.metresPerUnit;
    const start = companion.frame.originInParent.clone();
    for (let day = 0; day <= 20; day++) {
      moveCompanion(companion, new Date(day * 86_400_000));
      expect(metres() / SUN_RADIUS).toBeCloseTo(53.6, 6);
      // Its path is tilted as it was measured.
      expect(companion.frame.originInParent.clone().normalize().dot(companion.pole)).toBeCloseTo(0, 9);
    }
    moveCompanion(companion, new Date((20.54 / 2) * 86_400_000));
    expect(companion.frame.originInParent.angleTo(start)).toBeCloseTo(Math.PI, 6);
    moveCompanion(companion, new Date(20.54 * 86_400_000));
    expect(companion.frame.originInParent.distanceTo(start)).toBeLessThan(1e-9);
  });

  it('stand beside the star for whoever comes from the Sun', () => {
    for (const [tilt, radii] of [[60, 21], [81, 4.9], [85, 7], [43, 13]] as const) {
      const pole = sight.clone().applyAxisAngle(new Vector3(0, 1, 1).cross(sight).normalize(), (tilt * Math.PI) / 180);
      const at = beside(pole, sight, radii).multiplyScalar(radii);
      expect(at.dot(pole)).toBeCloseTo(0, 9);
      // From eight radii away, where a journey ends: clear of the star, but still in view.
      const eye = sight.clone().multiplyScalar(8);
      const aside = at.clone().sub(eye).angleTo(sight.clone().negate());
      expect(aside).toBeGreaterThan(Math.asin(1 / 8));
      if (tilt >= 60) expect(aside).toBeLessThan(0.6);
    }
  });

  it('are never inside each other', () => {
    // Too large for how far apart they are, which can only be a mistake.
    const { star, companion } = near([1, 3, 2, 9000, 0.5, null], 2);
    expect(companion.at.length()).toBeGreaterThan(star.radiusMetres + companion.radiusMetres);
  });
});

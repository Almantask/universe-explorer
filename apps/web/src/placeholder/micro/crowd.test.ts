import { Vector3, type InstancedBufferAttribute, type Mesh, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { THINGS } from '../../things';
import { seededRandom } from '../clouds';
import { buildCrowds } from '.';
import { packed, wallAt, type CrowdView } from './crowd';
import { carriers, filaments, filterBlood, spinners, sunlight, synapse } from './flows';
import { moleculeShape, REACH, RED_CELL, redCell } from './shapes';

const crowds = buildCrowds((name) => THINGS.find((thing) => thing.name === name)!.depth);
const view = (metres: number, seconds = 0): CrowdView => ({
  shown: 1, metres, seconds, time: 0, light: new Vector3(0, 0, 1), up: new Vector3(0, 0, 1), brightness: 1, atoms: { at: new Vector3(), reach: 0, shown: 0 },
});
const placesOf = (objects: readonly unknown[]) => (objects as Mesh[]).flatMap(({ geometry }) => [...(geometry.getAttribute('place') as InstancedBufferAttribute).array]);

describe('the crowds under the microscope', () => {
  it('keep their distance from each other, and stay above the wall', () => {
    const found = packed({ most: 200, reach: 30, apart: 4, above: 5, below: 0, depth: 7, free: 6, random: seededRandom(1) });
    expect(found.length).toBeGreaterThan(50);
    found.forEach((one, i) => {
      expect(Math.hypot(one.x, one.y)).toBeGreaterThanOrEqual(6);
      expect(one.z).toBeGreaterThanOrEqual(wallAt(one.x, one.y, 7) - 1e-6);
      for (const other of found.slice(i + 1)) expect(one.distanceTo(other)).toBeGreaterThan(3.99);
    });
  });

  it('have red cells of the measured size, thinnest in the middle', () => {
    const at = redCell(26, 8).getAttribute('position');
    let [wide, thick, middle] = [0, 0, 0];
    for (let i = 0; i < at.count; i++) {
      const out = Math.hypot(at.getX(i), at.getY(i)) * RED_CELL;
      const high = Math.abs(at.getZ(i)) * RED_CELL;
      wide = Math.max(wide, out);
      thick = Math.max(thick, high);
      if (out < 0.3) middle = Math.max(middle, high);
    }
    // 7.8 micrometres wide, 2.6 thick near the edge and 0.8 in the middle.
    expect(2 * wide).toBeCloseTo(7.82, 1);
    expect(2 * thick).toBeCloseTo(2.6, 0);
    expect(2 * middle).toBeLessThan(1.1);
  });

  it('have molecules of the measured size', () => {
    for (const [name, nanometres] of [['haemoglobin', 3.8], ['nucleosome', 6.5], ['ribosome', 15.8], ['photosystem', 16.5]] as const) {
      const at = moleculeShape(name, 5).getAttribute('position');
      let far = 0;
      for (let i = 0; i < at.count; i++) far = Math.max(far, Math.hypot(at.getX(i), at.getY(i), at.getZ(i)));
      expect(REACH[name]).toBeCloseTo(nanometres, 0);
      expect(far).toBeGreaterThan(0.8);
      expect(far).toBeLessThan(1.05);
    }
  });

  it('are where the words say what is seen, and how it moves', () => {
    for (const { thing, update } of crowds) {
      const { steps } = THINGS.find(({ name }) => name === thing)!;
      let seen = 0;
      for (let log = -2.5; log > -8.5; log -= 0.05) {
        if (!update(view(10 ** log))) continue;
        seen++;
        const step = steps.findLast(({ from }) => log <= from)!;
        // While it fades in or out, the words may still be about what comes before.
        const near = steps.some((other) => other.motion && Math.abs(log - other.from) < 0.75);
        expect(step.motion ?? near, `${thing} at ${log.toFixed(2)}`).toBeTruthy();
      }
      expect(seen, thing).toBeGreaterThan(5);
    }
  });

  it('are somewhere else a moment later, and where they were at the same moment', () => {
    for (const { thing, within, objects, update } of crowds.filter((crowd) => crowd.within === 'grain')) {
      const metres = [1e-3, 1e-4, 3e-5, 1e-5, 3e-6, 1e-6, 4e-7].filter((one) => update(view(one)));
      const placesAt = (one: number, time: number) => (update({ ...view(one, 0.1), time }), placesOf(objects));
      // Some are moved by the graphics card, which gets the time.
      const bent = (objects as Mesh[]).some(({ material }) => /\btime\b(?!;)/.test((material as ShaderMaterial).vertexShader));
      const still = metres.filter((one) => String(placesAt(one, 1)) === String(placesAt(one, 1.35)));
      expect(bent ? [] : still, `${thing} ${within}`).toEqual([]);
    }
    // Those that follow from the time alone come back.
    for (const crowd of [filterBlood(12), synapse(12), spinners(12), filaments(12), sunlight(12), carriers(12)]) {
      const metres = [1e-4, 1e-5, 4e-7].find((one) => crowd.update(view(one)))!;
      const placesAt = (time: number) => (crowd.update({ ...view(metres), time }), placesOf(crowd.objects));
      const before = placesAt(2.2);
      expect(placesAt(2.5), crowd.thing).not.toEqual(before);
      expect(placesAt(2.2), crowd.thing).toEqual(before);
    }
  });

  it('stand still while time does, and stay near the middle when it goes on', () => {
    for (const { thing, within, objects, update } of crowds.filter((crowd) => crowd.within === 'grain')) {
      const metres = [3e-5, 2e-5, 8e-6, 3e-6, 5e-7].find((one) => update(view(one)));
      expect(metres, thing).toBeDefined();
      const before = placesOf(objects);
      update(view(metres!));
      expect(placesOf(objects)).toEqual(before);
      for (let i = 0; i < 200; i++) update(view(metres!, 0.1));
      const after = placesOf(objects);
      expect(after.every(Number.isFinite), `${thing} ${within}`).toBe(true);
      for (let i = 0; i < after.length; i += 4) expect(Math.hypot(after[i]!, after[i + 1]!), thing).toBeLessThan(130);
    }
  });
});

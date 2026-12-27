import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Motion } from '../src/motion';

/** How far an atom is from its place, in nanometres. */
const wayOf = (motion: Motion, index: number, kind: number, place: Vector3) => {
  const at = place.clone();
  motion.shift(index, kind, at);
  return at.sub(place);
};
const places = Array.from({ length: 40 }, (_, i) => new Vector3(Math.sin(i) * 9, Math.cos(i * 2.3) * 9, Math.sin(i * 3.7) * 9));

/** The same as on the graphics card, from the numbers that it gets. */
const drawnWay = (motion: Motion, kind: number, place: Vector3, centre: Vector3) => {
  motion.prepare(centre);
  const { waves, ways, sway, strength, moment, shaped, ride } = motion.uniforms;
  // It takes these for a film or for the waves of a crystal otherwise.
  expect([moment.value.w, shaped.value]).toEqual([0, 0]);
  const at = place.clone().sub(centre);
  const way = new Vector3();
  waves.value.forEach(({ x, y, z, w }, i) => way.addScaledVector(ways.value[i]!, Math.cos(at.x * x + at.y * y + at.z * z + w)));
  return way.multiplyScalar(sway.value[kind]! * strength.value).sub(ride.value);
};

describe.each([false, true])('atoms that tremble (soft: %s)', (soft) => {
  const sway = [0.015, 0.03];
  const motion = new Motion({ sway, soft });

  it('go the same way on the graphics card', () => {
    motion.strength = 1;
    motion.time = 12.3;
    for (const place of places) expect(drawnWay(motion, 1, place, new Vector3(3, -2, 1)).distanceTo(wayOf(motion, 0, 1, place))).toBeLessThan(1e-9);
  });

  it('go as far as was measured, in all directions, and always around their places', () => {
    motion.strength = 1;
    const [mean, square] = [new Vector3(), new Vector3()];
    let count = 0;
    for (motion.time = 0; motion.time < 600; motion.time += 3.7) {
      for (const [i, place] of places.entries()) {
        const way = wayOf(motion, i, 1, place);
        mean.add(way);
        square.add(way.clone().multiply(way));
        count++;
      }
    }
    expect(mean.divideScalar(count).length()).toBeLessThan(sway[1]! / 5);
    expect(Math.sqrt((square.x + square.y + square.z) / count / 3)).toBeCloseTo(sway[1]!, 2);
    for (const axis of square.toArray()) expect(Math.sqrt(axis / count) / sway[1]!).toBeGreaterThan(0.6);
  });

  it('move smoothly, and heavy ones less than light ones', () => {
    motion.strength = 1;
    for (const place of places) {
      motion.time = 5;
      const before = wayOf(motion, 0, 1, place);
      expect(wayOf(motion, 0, 0, place).length()).toBeCloseTo(before.length() / 2, 6);
      motion.time += 1 / 30;
      expect(wayOf(motion, 0, 1, place).distanceTo(before)).toBeLessThan(sway[1]! / 2);
    }
  });

  it('are where they were measured while nothing moves', () => {
    motion.strength = 0;
    for (const place of places) expect(wayOf(motion, 0, 1, place).length()).toBe(0);
  });
});

it('goes along with the atom that the view turns around, and changes over to another one without a jump', () => {
  const motion = new Motion({ sway: [0.02], soft: false });
  motion.strength = 1;
  const [first, second] = [new Vector3(0, 0, 0), new Vector3(0.3, 0.1, 0)];
  for (let i = 0; i < 60; i++) {
    motion.time += 1 / 30;
    motion.follow(0, 0, first, 1 / 30);
    expect(wayOf(motion, 0, 0, first).length()).toBeLessThan(1e-9);
  }
  let before = wayOf(motion, 1, 0, second);
  for (let i = 0; i < 60; i++) {
    motion.time += 1 / 30;
    motion.follow(1, 0, second, 1 / 30);
    const now = wayOf(motion, 1, 0, second);
    expect(now.distanceTo(before)).toBeLessThan(0.01);
    before = now;
  }
  expect(before.length()).toBeLessThan(1e-9);
});

describe('a film of a liquid', () => {
  const [ATOMS, PICTURES] = [3, 10];
  const steps = new Int8Array(ATOMS * PICTURES * 3);
  // The first atom goes 0.02 nm along x for every picture, the second goes back along y, and the third stays.
  for (let picture = 1; picture < PICTURES; picture++) {
    steps[picture * ATOMS * 3] = 10;
    steps[(picture * ATOMS + 1) * 3 + 1] = -10;
  }
  const motion = new Motion({ sway: [0.1], soft: false });
  motion.fill(steps.buffer, ATOMS);
  motion.strength = 1;
  const place = new Vector3(1, 2, 3);

  it('plays to its end and back again, without a jump', () => {
    let [least, most, before] = [Infinity, -Infinity, wayOf(motion, 0, 0, place).x];
    for (motion.time = 0; motion.time < 10; motion.time += 1 / 30) {
      const { x } = wayOf(motion, 0, 0, place);
      expect(Math.abs(x - before)).toBeLessThan(0.02);
      expect(wayOf(motion, 1, 0, place).y).toBeCloseTo(-x, 5);
      expect(wayOf(motion, 2, 0, place).length()).toBe(0);
      [least, most, before] = [Math.min(least, x), Math.max(most, x), x];
    }
    expect(least).toBeCloseTo(0, 2);
    expect(most).toBeCloseTo(0.18, 2);
  });

  it('refuses a film of something else', () => {
    expect(() => motion.fill(new ArrayBuffer(100), 7)).toThrow();
  });
});

describe('the waves in a crystal', () => {
  // Two atoms that swing against each other in every wave.
  const count = 2;
  const table = new Int8Array(6 * 12 * count);
  for (let i = 0; i < 12; i++) {
    for (const [atom, way] of [[0, 1], [1, -1]] as const) table[6 * (atom * 12 + i) + (i % 3)] = way * 100;
  }
  const waves = Array.from({ length: 12 }, (_, i) => [1 + i, 2 - i, 0.5 * i, 10 + 3 * i]);
  const motion = new Motion({ sway: [0.01], soft: false, swings: { waves, unit: 1e-4, ways: btoa(String.fromCharCode(...new Uint8Array(table.buffer))) } });

  it('move each atom of a block in its own way, ten trillion times slower than in truth', () => {
    motion.strength = 1;
    motion.time = 0;
    const place = new Vector3(0.2, 0.1, 0.3);
    const [one, other] = [0, 1].map((index) => wayOf(motion, index, 0, place));
    expect(one!.length()).toBeGreaterThan(0.005);
    expect(one!.clone().add(other!).length()).toBeLessThan(1e-9);
    // The slowest takes 0.63 trillionths of a second to go up and down.
    motion.time = (2 * Math.PI) / waves[0]![3]! * 10;
    const slowest = new Motion({ sway: [0.01], soft: false, swings: { waves: waves.map((wave) => [...wave.slice(0, 3), waves[0]![3]!]), unit: 1e-4 } });
    slowest.swing(table);
    slowest.strength = 1;
    const before = wayOf(slowest, 0, 0, place);
    slowest.time = motion.time;
    expect(wayOf(slowest, 0, 0, place).distanceTo(before)).toBeLessThan(1e-9);
  });

  it('are given to the graphics card too', () => {
    expect(motion.uniforms.shaped.value).toBe(1);
    expect(motion.uniforms.shapes.value!.image).toMatchObject({ width: 24, height: count });
  });
});

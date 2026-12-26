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

describe.each([false, true])('atoms that tremble (soft: %s)', (soft) => {
  const sway = [0.015, 0.03];
  const motion = new Motion({ sway, soft });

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

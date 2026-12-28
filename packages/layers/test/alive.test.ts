import type { Matrix2 } from 'three';
import { describe, expect, it } from 'vitest';
import { alive, beat, breath, lives, pores, rot, type Life } from '../src/alive';

const LIVES: Life[] = ['beats', 'breathes', 'throbs', 'rots'];
/** How long something is along a direction, as a share of what it was in the scan. */
const long = ({ elements: [a, b, c, d] }: Matrix2, angle: number) => 1 / Math.hypot(a * Math.cos(angle) + c * Math.sin(angle), b * Math.cos(angle) + d * Math.sin(angle));
const most = (of: (seconds: number) => number, until: number) => Math.max(...Array.from({ length: 1000 }, (_, i) => of((i / 1000) * until)));

describe('what was scanned, while it lived', () => {
  it.each(LIVES)('starts as it is in the scan, moves, and is back at the same moment: %s', (life) => {
    const metres = 0.1;
    const { strain, whole } = alive(life, 0, metres);
    [1, 0, 0, 1].forEach((value, i) => expect(strain.elements[i]).toBeCloseTo(value, 9));
    expect(whole).toBe(life === 'rots' ? 18 : 0);
    expect(alive(life, 0.3, metres)).not.toEqual(alive(life, 0, metres));
    expect(alive(life, 0.3, metres)).toEqual(alive(life, 0.3, metres));
  });

  it.each(LIVES)('moves only from close by, and starts and ends without a jump: %s', (life) => {
    expect(lives(life, 1)).toBe(false);
    const logs = Array.from({ length: 800 }, (_, i) => -i / 100);
    const [first, last] = [logs.find((log) => lives(life, 10 ** log))!, logs.findLast((log) => lives(life, 10 ** log))!];
    const far = alive(life, 0.3, 10 ** first);
    expect(long(far.strain, 1)).toBeCloseTo(1, 2);
    // What is inside a picture that fills the view no longer moves, or it is the same all over and the camera goes along.
    if (life === 'beats' || life === 'breathes') expect(long(alive(life, 0.3, 10 ** last).strain, 1)).toBeCloseTo(1, 2);
  });

  it('is a heart whose chambers get a fifth shorter once a second, and its fibres a tenth', () => {
    expect(most(beat, 1)).toBeCloseTo(1, 3);
    expect(beat(1.25)).toBeCloseTo(beat(0.25), 9);
    // It rests for more than a third of the time.
    expect(beat(0.6)).toBe(0);
    expect(long(alive('beats', 0.32, 0.1).strain, 1.24)).toBeCloseTo(1 - 0.197, 3);
    const { strain } = alive('beats', 0.32, 1e-4);
    expect(long(strain, -1.05)).toBeCloseTo(1 - 0.105, 3);
    // Its volume stays the same, if it gets as much thicker the other way, which cannot be seen.
    const across = long(strain, -1.05 + Math.PI / 2);
    expect(across * across * long(strain, -1.05)).toBeCloseTo(1, 3);
  });

  it('is a lung that takes in half a litre on top of two and a half, fifteen times a minute', () => {
    const full = long(alive('breathes', 1.6, 0.1).strain, 0);
    expect(2.5 * full ** 3).toBeCloseTo(3, 3);
    expect(breath(5)).toBeCloseTo(breath(1), 9);
    expect(breath(3.9)).toBe(0);
  });

  it('is an apple that rots at nine millimetres a day', () => {
    // Fifty thousand times faster.
    const [days, millimetres] = [(4 * 50_000) / 86_400, rot(5) - rot(1)];
    expect(millimetres / days).toBeGreaterThan(8.5);
    expect(millimetres / days).toBeLessThan(10);
    expect(rot(12.5)).toBeCloseTo(rot(0.5), 9);
  });

  it('is a leaf whose pores close in the dark four times as fast as they open in light', () => {
    // Four hundred times faster. By half in 5.5 and 22.4 minutes.
    const after = (minutes: number) => pores((minutes * 60) / 400);
    expect(after(0)).toBe(1);
    expect(after(5.5)).toBeCloseTo(0.5, 6);
    const shut = after(21.99);
    expect((after(22 + 22) - shut) / (1 - shut)).toBeGreaterThan(0.5);
    expect(after(87.9)).toBeCloseTo(1, 2);
    expect(most((minutes) => 1 - after(minutes), 88)).toBeLessThan(1);
  });
});

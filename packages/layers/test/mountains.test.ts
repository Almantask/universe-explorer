import { describe, expect, it } from 'vitest';
import { carve, WINDOW, type Ground } from '../src/pastScenes/carve';
import { crag, slab } from '../src/pastScenes/fossils';
import { MovingGround, packed, type PackedGround } from '../src/pastScenes/ground';
import { sunAt } from '../src/pastScenes/mountains';
import { ACROSS, FAULTS, HIGHEST, lineAt, motionAt, NORTH, PEAK, rockAt, shellAt, SOUTH, TOP_SLAB, topAt, unworn } from '../src/pastScenes/rock';

const MOMENTS = Array.from({ length: 41 }, (_, i) => i / 20);

describe('The rock of the Himalayas', () => {
  it('lies in flat layers before India arrives', () => {
    for (const x of [0, 7, 21]) {
      const line = lineAt(x);
      for (let y = SOUTH; y <= NORTH; y += 2.5) {
        const floor = unworn(line, y, motionAt(0));
        for (const deep of [0, 0.5, 3]) {
          const { along, high } = rockAt(line, y, floor - deep, motionAt(0));
          expect(along).toBeCloseTo(y, 9);
          expect(high).toBeCloseTo(-deep, 9);
        }
      }
    }
  });

  it('has the floor of the sea on top while folds are gentle, and later cuts and fills them', () => {
    for (const moment of MOMENTS) {
      const motion = motionAt(moment);
      for (const x of [0, 5.2, 13, 30]) {
        const line = lineAt(x);
        for (let y = -24; y <= 14; y += 0.5) {
          // At the faults themselves there is a step.
          if (FAULTS.some(({ at }, i) => Math.abs(y - at - line.bend) < 0.1 + motion.slid[i]! * 0.01)) continue;
          expect(Math.abs(rockAt(line, y, unworn(line, y, motion), motion).high), `${moment} ${x} ${y}`).toBeLessThan(moment < 0.7 ? 0.12 : 3);
        }
      }
    }
  });

  it('is all there again after a turn around', () => {
    const [here, there] = [lineAt(3), lineAt(3 + ACROSS)];
    for (const key of Object.keys(here) as (keyof typeof here)[]) expect(there[key]).toBeCloseTo(here[key], 9);
  });

  it('takes its highest top to where Mount Everest is today, without letting it sink on the way', () => {
    expect(topAt(2)).toBeCloseTo(HIGHEST, 9);
    expect(topAt(0)).toBeLessThan(-1);
    for (const [i, moment] of MOMENTS.entries()) if (moment > 0.55) expect(topAt(moment), `${moment}`).toBeGreaterThan(topAt(MOMENTS[i - 1]!) - 1e-9);
  });

  it('takes a shell along that lay in the mud, and turns it as the layers fold', () => {
    const line = lineAt(0);
    const first = rockAt(line, shellAt(0).y, shellAt(0).z, motionAt(0));
    expect(first.high).toBeLessThan(0);
    let before = shellAt(0);
    for (let i = 1; i <= 200; i++) {
      const now = shellAt(i / 200);
      const rock = rockAt(line, now.y, now.z, motionAt(i / 200));
      expect(rock.along, `${i}`).toBeCloseTo(first.along, 5);
      expect(rock.high, `${i}`).toBeCloseTo(first.high, 5);
      // It never jumps.
      expect(Math.hypot(now.y - before.y, now.z - before.z)).toBeLessThan(0.2);
      expect(Math.abs(now.turn - before.turn)).toBeLessThan(0.05);
      before = now;
    }
    expect(before.z).toBeGreaterThan(1);
    expect(Math.abs(shellAt(0).turn)).toBeLessThan(0.25);
    expect(Math.abs(shellAt(0.66).turn)).toBeGreaterThan(0.5);
  });
});

describe('The ground of the Himalayas', () => {
  const task = { wide: 72, deep: 100, fine: 60, moments: 9, steps: 3, sun: Array.from({ length: 9 }, (_, i) => sunAt(i / 4)) };
  const told: Ground[] = [];
  carve(task, (ground) => void told.push({ ...ground, high: ground.high.slice(), shade: ground.shade.slice(), open: ground.open.slice(), flow: ground.flow.slice(), ice: ground.ice.slice() }));
  const all: PackedGround[] = told.map(packed);
  const wide = told.filter(({ fine }) => !fine);

  it('is told moment by moment, and once more in detail around the top', () => {
    expect(wide.map(({ i }) => i)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(told.filter(({ fine }) => fine).map(({ i }) => i)).toEqual(expect.arrayContaining([4, 5, 6, 7, 8]));
    for (const { high, shade, ice } of told) for (const row of [high, shade, ice]) expect(row.every(Number.isFinite)).toBe(true);
  });

  it('is a sea first, and then rises to the highest top, with ice in its valleys', () => {
    const highest = ({ high }: Ground) => high.reduce((most, one) => Math.max(most, one), -Infinity);
    const under = ({ high }: Ground) => high.filter((one) => one < 0).length / high.length;
    expect(under(wide[0]!)).toBeGreaterThan(0.3);
    expect(under(wide[8]!)).toBeLessThan(0.02);
    expect(highest(wide[0]!)).toBeLessThan(1500);
    expect(highest(wide[8]!)).toBeGreaterThan(8000);
    expect(highest(wide[8]!)).toBeLessThanOrEqual(1000 * HIGHEST + 1);
    expect(Math.max(...wide[2]!.ice)).toBe(0);
    expect(Math.max(...wide[8]!.ice)).toBeGreaterThan(30);
  });

  it('comes out the same every time', () => {
    const again: Ground[] = [];
    carve({ ...task, moments: 3 }, (ground) => void again.push({ ...ground, high: ground.high.slice() }));
    expect(again.length).toBeGreaterThan(0);
    const twice: Ground[] = [];
    carve({ ...task, moments: 3 }, (ground) => void twice.push({ ...ground, high: ground.high.slice() }));
    expect(twice.map(({ high }) => high)).toEqual(again.map(({ high }) => high));
  });

  it('can be asked how high it is anywhere and at any moment, and changes without a jump', () => {
    const ground = new MovingGround(all, task);
    expect(Math.abs(ground.highAt(PEAK[0], PEAK[1], 2) - 1000 * topAt(2))).toBeLessThan(250);
    const last = wide[8]!;
    // Far away from the finer picture.
    const [i, j] = [50, 80];
    const [x, y] = [((i + 0.5) * ACROSS) / task.wide, SOUTH + ((j + 0.5) * (NORTH - SOUTH)) / task.deep];
    expect(x > WINDOW.east + WINDOW.long || y > WINDOW.north + WINDOW.long).toBe(true);
    expect(Math.abs(ground.highAt(x, y, 2) - last.high[j * task.wide + i]!)).toBeLessThan(1);
    for (const [x, y] of [PEAK, [2, -12], [8, 8], [20, 0]] as const) {
      for (let moment = 0.002; moment <= 2; moment += 0.002) expect(Math.abs(ground.highAt(x, y, moment) - ground.highAt(x, y, moment - 0.002)), `${x} ${y} ${moment}`).toBeLessThan(150);
    }
    ground.dispose();
  });
});

describe('The shells in the rock', () => {
  const sun: [number, number, number] = [-0.6, 0.5, 0.62];
  it.each(['sea', 'summit'] as const)('are there up close: those of the %s', (shells) => {
    const { across, up, places, normals, bits } = slab({ kind: 'slab', shells, scale: 1, wide: 32, high: 19, across: 130, up: 80, sun });
    expect(places.length).toBe(3 * across * up);
    expect(places.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < normals.length; i += 3) expect(Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!)).toBeCloseTo(1, 3);
    const share = Array.from({ length: across * up }, (_, i) => bits[4 * i]!).filter((shell) => shell > 0).length / (across * up);
    expect(share).toBeGreaterThan(0.005);
    expect(share).toBeLessThan(0.5);
  });

  it('lie in a slab that faces up and out, right below the top', () => {
    expect(Math.hypot(...TOP_SLAB.faces)).toBeCloseTo(1, 2);
    expect(Math.hypot(...TOP_SLAB.at)).toBeLessThan(15);
    expect(TOP_SLAB.faces[2]).toBeGreaterThan(0.5);
  });

  it('are on a crag whose highest point is the top', () => {
    const steps = 9;
    const reach = 150;
    const ground = Float32Array.from({ length: steps * steps }, (_, at) => -0.9 * Math.hypot((reach * ((2 * (at % steps)) / (steps - 1) - 1)), reach * ((2 * Math.floor(at / steps)) / (steps - 1) - 1)));
    const { places } = crag({ kind: 'crag', reach, across: 120, ground, steps, sun, slab: [TOP_SLAB.at[0], TOP_SLAB.at[1], 1.6] });
    expect(places.every(Number.isFinite)).toBe(true);
    let highest = -Infinity;
    for (let i = 2; i < places.length; i += 3) highest = Math.max(highest, places[i]!);
    expect(highest).toBeGreaterThan(-3);
    expect(highest).toBeLessThan(3);
  });
});

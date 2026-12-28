import { Color, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { ViewState } from '@universe/engine';
import { DINOSAURS_ENDED, dayLength, EARTH_BEGAN, EARTH_ZERO, EarthPast, looksAt, MOON_CAME } from '../src/earthPast';
import { TODAY, YEAR } from '../src/cosmology';

describe('The look of the Earth through time', () => {
  it('is molten at first, then all sea, and has everything of today at the end', () => {
    expect(looksAt(EARTH_BEGAN)).toMatchObject({ filled: 0, plants: 0, iceNorth: 90 });
    // The rock sets a crust until a whole world hits. That melts all of it.
    expect(looksAt(MOON_CAME + 0.1).molten).toBeLessThan(0.5);
    expect(looksAt(MOON_CAME - 4).molten).toBe(1);
    expect(looksAt(4000)).toMatchObject({ molten: 0, filled: 1, rust: 0, plants: 0, iceNorth: 90, iceSouth: 90 });
    expect(looksAt(0)).toMatchObject({ molten: 0, filled: 1, haze: 0, greenSea: 0, rust: 1, plants: 1, tide: 0, rain: 0, lava: 0, iceNorth: 74, iceSouth: 66 });
  });

  it('has ice when it was measured to be there', () => {
    // Snowball Earth, twice, and a warm time between and after.
    for (const ago of [715, 690, 661, 640]) expect(looksAt(ago)).toMatchObject({ iceNorth: 0, iceSouth: 0 });
    for (const ago of [1000, 655, 620, 500, 200, 100, 50]) expect(Math.min(looksAt(ago).iceNorth, looksAt(ago).iceSouth), `${ago}`).toBeGreaterThan(85);
    // Only in the south while Africa was there.
    expect(looksAt(300)).toMatchObject({ iceNorth: 90 });
    expect(looksAt(300).iceSouth).toBeLessThan(50);
    // Twenty thousand years ago it nearly reached Lithuania's south, and the sea stood low.
    expect(looksAt(0.021).iceNorth).toBeLessThan(54);
    expect(looksAt(0.021).tide).toBeLessThan(-110);
  });

  it('never jumps', () => {
    let before = looksAt(EARTH_BEGAN);
    const jumps: string[] = [];
    for (let i = 1; i <= 100_000; i++) {
      const now = looksAt(EARTH_BEGAN * (1 - i / 100_000) ** 3);
      for (const key of Object.keys(now) as (keyof typeof now)[]) {
        if (Math.abs(now[key] - before[key]) > ({ iceNorth: 9, iceSouth: 9, tide: 12 }[key as string] ?? 0.16)) jumps.push(`${key} at step ${i}`);
      }
      before = now;
    }
    expect(jumps).toEqual([]);
  });

  it('had shorter days, for as long as that is known', () => {
    expect(dayLength(4000)).toBeNull();
    expect(dayLength(1400)).toBe(18.7);
    expect(dayLength(0)).toBe(24);
    expect(dayLength(300)!).toBeLessThan(dayLength(100)!);
  });
});

describe('EarthPast', () => {
  const index = {
    times: [600, 300, 0], known: 1, plates: 0, rows: 4, fineRows: 8, moveRows: 2, together: 3, sea: 154, deepest: 9000, highest: 7500,
    reach: [0.2, 0.2], face: [0, 10, 40], places: { Africa: [[0, -30], [0, 0], [0, 12]], Vilnius: [[0, 180], [0, 180], [0, 25]] },
  };
  const create = (index_: () => Promise<unknown>) =>
    new EarthPast({ source: { index: index_ as never, file: () => Promise.reject(new Error('no file')), impact: () => Promise.reject(new Error('no blow')), picture: () => Promise.reject(new Error('no picture')) }, random: () => 0.5, sparing: true, pointScale: 1, shareOf: (ago) => 1 - ago / EARTH_BEGAN });
  /** From above the side with most land, 20,000 kilometres from the middle. */
  const view = () => {
    const position = new Vector3(2e7, 0, 0).applyAxisAngle(new Vector3(0, 0, 1), (EarthPast.SIDE.longitude * Math.PI) / 180);
    const camera = new PerspectiveCamera();
    camera.up.set(0, 0, 1);
    camera.position.copy(position);
    camera.lookAt(0, 0, 0);
    return { local: { position, orientation: camera.quaternion.clone() }, viewport: { width: 800, height: 800, fovY: 1 } } as unknown as ViewState;
  };
  const moon = new Vector3(3.8e8, 0, 0);

  it('begins with most of the Earth, and ends today', () => {
    expect(EARTH_ZERO + EARTH_BEGAN * 1e6 * YEAR).toBeCloseTo(TODAY, -3);
    expect(MOON_CAME).toBeGreaterThan(4490);
    expect(MOON_CAME).toBeLessThan(4500);
    expect(new Color('#4f94ff').b).toBeGreaterThan(0.9);
  });

  it('says so when its files do not come, and can try again', async () => {
    let tries = 0;
    let changes = 0;
    const past = create(() => Promise.reject(new Error(`try ${++tries}`)));
    past.onChange = () => void changes++;
    const loading = past.load();
    expect(past.busy).toBe(true);
    await loading;
    expect([past.failed, past.busy, tries, changes]).toEqual([true, false, 1, 1]);
    await past.load();
    expect(tries).toBe(2);
    past.dispose();
  });

  it('names only places on the side that one sees, where they were, and the Moon where it is today', async () => {
    const past = create(() => Promise.resolve(index));
    await past.load();
    past.update(view(), 0, 1, moon);
    expect(past.group.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-9);
    expect(past.places().map(({ name }) => name)).toEqual(['Vilnius', 'Africa']);
    const africa = past.places().find(({ name }) => name === 'Africa');
    expect(africa!.position.length()).toBeCloseTo(past.group.scale.x, -2);
    // Vilnius was on the other side.
    past.update(view(), 300, 1, moon);
    expect(past.places().map(({ name }) => name)).toEqual(['Africa']);
    // Before that, nobody knows.
    past.update(view(), 700, 1, moon);
    expect(past.places()).toEqual([]);
    past.update(view(), MOON_CAME + 1, 1, moon);
    expect(past.places().map(({ name }) => name)).toEqual(['Theia']);
    past.dispose();
  });

  it('is the same whether a moment is reached from before or after', async () => {
    const past = create(() => Promise.resolve(index));
    await past.load();
    const at = (ago: number) => {
      past.update(view(), ago, 1, moon);
      return JSON.stringify([past.group.quaternion.toArray(), past.places()]);
    };
    const first = [DINOSAURS_ENDED, 300, MOON_CAME - 6].map(at);
    at(0);
    expect([DINOSAURS_ENDED, 300, MOON_CAME - 6].map(at)).toEqual(first);
    past.update(view(), 0, 0, moon);
    expect(past.group.visible).toBe(false);
    past.dispose();
  });
});

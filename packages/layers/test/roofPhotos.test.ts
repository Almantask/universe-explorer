import { describe, expect, it } from 'vitest';
import { BLOCK_LEVEL, tileMetres, type Plan } from '../src';
import { trialsFor } from '../src/architect';
import { homeOf, readRoofs, type Pixels } from '../src/roofPhotos';

const SIZE = 256;
const UNITS = 1024;
const TILE = { z: BLOCK_LEVEL, x: 37371, y: 20829 };
const UNIT = tileMetres(TILE) / UNITS;

const house = (x: number, y: number, long: number, wide: number, turn: number, seed: number): Plan => {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corner = (u: number, v: number) => [x + (u * cos - v * sin) / UNIT, y - (u * sin + v * cos) / UNIT];
  return {
    raised: 0, name: '', seed, family: seed, kind: 'house', floors: 0, eaves: 0, height: 8, piece: false, owned: true, estimated: false, counted: false,
    roof: { shape: '', height: 0, towards: null, across: null, colour: null, material: '' }, wall: { colour: null, material: '' },
    rings: [Float32Array.from([corner(0, 0), corner(long, 0), corner(long, wide), corner(0, wide)].flat())], sides: new Uint8Array(4),
  };
};

/** A photo of green ground with a roof on it: with two slopes that the sun shines on differently, or all the same. */
function photograph(plan: Plan, flat: boolean, across: boolean): Pixels {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 0; i < data.length; i += 4) data.set([80 + ((i * 7) % 13), 95 + ((i * 5) % 11), 70, 255], i);
  const { outline, trials } = trialsFor(plan, UNIT);
  const { slopes } = trials[across ? 1 : 0]!.roof;
  const [x0, y0] = [plan.rings[0]![0]! * UNIT, plan.rings[0]![1]! * UNIT];
  const pixel = (UNIT * UNITS) / SIZE;
  expect(outline.area).toBeGreaterThan(100);
  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      const [x, y] = [(column + 0.5) * pixel - x0, y0 - (row + 0.5) * pixel];
      for (let i = 0; i < slopes.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = slopes.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number];
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        const [s, t] = [((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area];
        if (s < 0 || t < 0 || s + t > 1) continue;
        const [nx, ny] = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az)];
        // The sun is in the south, a little to the east.
        const light = flat ? 1 : 1 + 0.45 * ((nx * 0.35 - ny * 0.94) / Math.hypot(nx, ny));
        const grain = 1 + 0.06 * Math.sin(row * 12.9 + column * 78.2);
        data.set(flat ? [120 * grain, 122 * grain, 126 * grain] : [135 * light * grain, 80 * light * grain, 62 * light * grain], (row * SIZE + column) * 4);
        break;
      }
    }
  }
  return { data, size: SIZE };
}

const read = (plan: Plan, pixels: Pixels) => readRoofs({ tile: TILE, size: UNITS, plans: [plan] }, [{ tile: TILE, pixels }]).get(plan.seed)!;
/** How far two directions are apart, whichever way round each is given. */
const apart = (a: number, b: number) => Math.abs(Math.asin(Math.sin(a - b)));

describe('roofs on photos', () => {
  it('are seen to slope, and which way', () => {
    for (const turn of [0.1, 0.6, 1.1, 2.6]) {
      const plan = house(400, 500, 18, 13, turn, 5);
      for (const across of [false, true]) {
        const { pitched, ridge } = read(plan, photograph(plan, false, across));
        expect(pitched, `turned by ${turn}`).toBeGreaterThan(1);
        expect(apart(ridge!, turn + (across ? Math.PI / 2 : 0)), `turned by ${turn}, ${across ? 'across' : 'along'}`).toBeLessThan(0.05);
      }
    }
  });

  it('say nothing about the way they run if the sun shines along them', () => {
    const plan = house(400, 500, 18, 13, 2, 5);
    expect(read(plan, photograph(plan, false, false)).ridge).toBeNull();
  });

  it('are seen to be flat', () => {
    const plan = { ...house(400, 500, 30, 20, 0.4, 5), height: 15, kind: 'flats' as const };
    const { pitched, ridge } = read(plan, photograph(plan, true, false));
    expect(pitched).toBeLessThan(-0.5);
    expect(ridge).toBeNull();
  });

  it('are looked for in the block that the building lies in the middle of', () => {
    const plan = house(UNITS - 4, 500, 20, 14, 0, 9);
    expect(homeOf(plan, TILE, UNITS)).toEqual({ ...TILE, x: TILE.x + 1 });
    const grey: Pixels = { data: new Uint8Array(SIZE * SIZE * 4).fill(120), size: SIZE };
    expect(readRoofs({ tile: TILE, size: UNITS, plans: [plan] }, [{ tile: TILE, pixels: grey }]).size).toBe(0);
    expect(readRoofs({ tile: TILE, size: UNITS, plans: [plan] }, [{ tile: { ...TILE, x: TILE.x + 1 }, pixels: grey }]).size).toBe(1);
    // Nothing is read where the map already says it.
    const known = { ...plan, roof: { ...plan.roof, shape: 'flat' as const } };
    expect(readRoofs({ tile: TILE, size: UNITS, plans: [known] }, [{ tile: { ...TILE, x: TILE.x + 1 }, pixels: grey }]).size).toBe(0);
  });
});

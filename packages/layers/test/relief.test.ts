import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placeOf, Relief, RequestQueue, SHEET_STEPS, straightUp, unpack, type ReliefSource } from '../src';

const ROW = SHEET_STEPS + 1;
const RADIUS = 1.7374e6;

/** The opposite of `unpack`, as pipeline/relief.py does it. */
function pack(height: (x: number, y: number) => number): ArrayBuffer {
  const at = (j: number, k: number) => (j < 0 || k < 0 ? 0 : height(k / SHEET_STEPS, j / SHEET_STEPS));
  const bytes = new Uint8Array(ROW * ROW * 2);
  for (let j = 0, i = 0; j < ROW; j++) {
    for (let k = 0; k < ROW; k++, i++) {
      const rest = at(j, k) - at(j, k - 1) - at(j - 1, k) + at(j - 1, k - 1);
      bytes[i] = rest & 255;
      bytes[ROW * ROW + i] = (rest >> 8) & 255;
    }
  }
  return bytes.buffer;
}

/** A moon that is 1000 m high in the east and 1000 m low in the west, with one finer sheet that is 3000 m high. */
function testRelief(): { relief: Relief; asked: string[] } {
  const asked: string[] = [];
  const source: ReliefSource = {
    index: async () => ({ unit: 2, lowest: -1000, highest: 3000, sheets: { 0: ['0-0', '1-0'], 3: ['8-3'] } }),
    sheet: async (name) => {
      asked.push(name);
      const value = { '0-0-0': -500, '0-1-0': 500, '3-8-3': 1500 }[name];
      if (value === undefined) throw new Error(name);
      return pack(() => value);
    },
  };
  return { relief: new Relief({ name: 'Moon', source, queue: new RequestQueue() }), asked };
}

describe('heights of the Moon and Mars', () => {
  it('come out of the files as they went in, also below zero and where they jump', () => {
    const height = (x: number, y: number) => Math.round(x * 6000 - y * 4000 + (x > 0.5 ? 9000 : -9000));
    const heights = unpack(pack(height));
    for (const [j, k] of [[0, 0], [0, 512], [512, 0], [512, 512], [100, 256], [100, 257], [333, 41]] as const) {
      expect(heights[j * ROW + k]).toBe(height(k / SHEET_STEPS, j / SHEET_STEPS));
    }
    expect(() => unpack(new ArrayBuffer(10))).toThrow('10 bytes');
  });

  it('are zero until they load, and then use the finest sheet there is', async () => {
    const { relief, asked } = testRelief();
    // The finer sheet covers 0 to 22.5 degrees east and north.
    const inside = straightUp({ latitude: 11, longitude: 11 });
    const outside = straightUp({ latitude: 11, longitude: 40 });
    expect(relief.at(inside)).toBe(0);
    await relief.ready(outside);
    expect(asked).toEqual(['0-0-0', '0-1-0']);
    expect(relief.at(inside)).toBe(1000);
    await relief.ready(inside);
    expect(relief.at(inside)).toBe(3000);
    expect(relief.at(inside, 0)).toBe(1000);
    expect(relief.at(outside)).toBe(1000);
    expect(relief.at(straightUp({ latitude: -40, longitude: -100 }))).toBe(-1000);
  });

  it('tell how fine they are over a stretch, and only ask for what exists', async () => {
    const { relief, asked } = testRelief();
    const [from, to] = [{ x: 8 / 8, y: 3 / 8 }, { x: 9 / 8, y: 4 / 8 }];
    expect(relief.detail(from, to, 9, 0)).toEqual({ loaded: -1, finest: -1 });
    await relief.ready(straightUp({ latitude: 11, longitude: 40 }));
    expect(relief.detail(from, to, 0, 0)).toEqual({ loaded: 0, finest: 3 });
    // Half of this one has no finer sheet.
    expect(relief.detail({ x: 1, y: 0.25 }, { x: 1.25, y: 0.5 }, 9, 0)).toEqual({ loaded: 0, finest: 0 });
    await relief.ready(straightUp({ latitude: 11, longitude: 11 }));
    expect(relief.detail(from, to, 9, 0)).toEqual({ loaded: 3, finest: 3 });
    expect(asked).toEqual(['0-0-0', '0-1-0', '3-8-3']);
  });

  it('stop a line of sight at the ground', async () => {
    const { relief } = testRelief();
    const up = straightUp({ latitude: 11, longitude: 11 });
    await relief.ready(up);
    const from = up.clone().multiplyScalar(RADIUS + 53_000);
    expect(relief.raycast(from, up.clone().negate(), RADIUS)).toBeCloseTo(50_000, 1);
    expect(relief.raycast(from, up, RADIUS)).toBeNull();
    expect(relief.raycast(up.clone().multiplyScalar(5e7), up.clone().negate(), RADIUS)).toBeCloseTo(5e7 - RADIUS - 3000, 0);
    const sideways = new Vector3(-up.y, up.x, 0).normalize();
    expect(relief.raycast(from, sideways, RADIUS)).toBeNull();
  });

  it('turn directions into places on the map and back', () => {
    for (const [latitude, longitude] of [[0, 0], [45, -170], [-89, 12], [26.1, 179.9]] as const) {
      const { x, y } = placeOf(straightUp({ latitude, longitude }).multiplyScalar(7));
      expect(x * 180 - 180).toBeCloseTo(longitude, 9);
      expect(90 - y * 180).toBeCloseTo(latitude, 9);
    }
  });
});

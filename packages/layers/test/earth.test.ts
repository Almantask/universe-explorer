import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { locate, POLE_RADIUS, surfaceNormal, surfacePoint } from '@universe/engine';
import { clearBlank, decodeTerrarium, Elevation, ELEVATION_SIZE, fromMap, lies, removeSpikes, RequestQueue, shiftedPieces, tileAt, tileMetres, toMap, type Ring } from '../src';

const VILNIUS = { latitude: 54.6858, longitude: 25.2877 };

describe("Earth's shape", () => {
  it('matches known positions', () => {
    expect(surfacePoint({ latitude: 0, longitude: 0 }).toArray()).toEqual([6378137, 0, 0]);
    expect(surfacePoint({ latitude: 90, longitude: 0 }).z).toBeCloseTo(POLE_RADIUS, 6);
  });

  it('finds a place again from its position, to under a micrometre in height', () => {
    for (const latitude of [-89.9, -45, 0, 0.001, 54.6858, 89.9]) {
      for (const height of [-400, 0, 1.7, 8848, 4e5]) {
        const found = locate(surfacePoint({ latitude, longitude: 25.2877 }, height));
        expect(found.latitude).toBeCloseTo(latitude, 10);
        expect(found.longitude).toBeCloseTo(25.2877, 10);
        expect(Math.abs(found.height - height)).toBeLessThan(1e-6);
      }
    }
  });

  it('points straight up', () => {
    const rise = surfacePoint(VILNIUS, 100).sub(surfacePoint(VILNIUS));
    expect(rise.normalize().distanceTo(surfaceNormal(VILNIUS, new Vector3()))).toBeLessThan(1e-9);
  });
});

describe('map tiles', () => {
  it('converts places to the map and back', () => {
    const { u, v } = toMap(VILNIUS);
    const back = fromMap(u, v);
    expect(back.latitude).toBeCloseTo(VILNIUS.latitude, 10);
    expect(back.longitude).toBeCloseTo(VILNIUS.longitude, 10);
    expect(tileMetres(tileAt(VILNIUS, 18))).toBeCloseTo(88.4, 0);
  });
});

describe('elevation', () => {
  it('decodes heights and blends between samples', async () => {
    expect(decodeTerrarium(new Uint8ClampedArray([128, 112, 128, 255]))[0]).toBe(112.5);
    // A slope rising one metre per sample to the east.
    const slope = new Float32Array(ELEVATION_SIZE ** 2).map((_, i) => i % ELEVATION_SIZE);
    const elevation = new Elevation(async () => slope);
    const tile = tileAt(VILNIUS, 13);
    expect(elevation.at(VILNIUS)).toBeNull();
    await elevation.fetch(tile, new AbortController().signal);
    const middle = fromMap((tile.x + 0.5) / 2 ** 13, (tile.y + 0.5) / 2 ** 13);
    expect(elevation.at(middle)).toBeCloseTo(127.5, 6);
    expect(elevation.levelAt(VILNIUS)).toBe(13);
    expect(Elevation.covering(tileAt(VILNIUS, 18))).toEqual([tile]);
  });

  it('removes false needles but leaves real mountains alone', () => {
    const spacing = 100;
    const make = (height: (x: number, y: number) => number) =>
      new Float32Array(ELEVATION_SIZE ** 2).map((_, i) => height(i % ELEVATION_SIZE, Math.floor(i / ELEVATION_SIZE)));
    // A 2,600 m needle by the sea, two samples wide, and another on the edge of the tile.
    const needles = removeSpikes(make((x, y) => (Math.hypot(x - 100, y - 80) < 1.5 ? 2600 : x === 0 && y === 200 ? 1900 : 20)), spacing);
    expect(Math.max(...needles)).toBe(20);

    // A sharp peak with two ridges, a cliff a kilometre high, and a steep cone.
    const peak = make((x, y) => Math.max(0, 2500 - Math.min(Math.abs(x - 128) * 150 + Math.abs(y - 128) * 60, 2500)));
    const cliff = make((x) => (x > 128 ? 1000 : 0));
    const cone = make((x, y) => Math.max(0, 3000 - Math.hypot(x - 128, y - 128) * 95));
    for (const real of [peak, cliff, cone]) expect(removeSpikes(real.slice(), spacing)).toEqual(real);
  });

  it('has no step where one height tile meets the next', async () => {
    // One slope running across the whole map: 1 m per sample, 256 m per tile.
    const elevation = new Elevation(async ({ x }) => new Float32Array(ELEVATION_SIZE ** 2).map((_, i) => ((x % 100) * ELEVATION_SIZE) + (i % ELEVATION_SIZE)));
    const { x, y } = tileAt(VILNIUS, 13);
    const edge = { z: 16, x: (x + 1) * 8 - 1, y: y * 8 + 4 };
    const needed = Elevation.covering(edge);
    expect(needed).toHaveLength(2);
    await Promise.all(needed.map((tile) => elevation.fetch(tile, new AbortController().signal)));
    const at = (samples: number) => elevation.atMap((x + 1 + samples / ELEVATION_SIZE) / 2 ** 13, (y + 0.55) / 2 ** 13)!;
    for (let s = -2; s < 2; s += 0.1) expect(at(s + 0.1) - at(s)).toBeCloseTo(0.1, 5);
  });
});

describe('photos', () => {
  it('pieces tiles together from a grid that starts somewhere else', () => {
    // The cathedral square in Vilnius, checked by eye against the real tile.
    const { left, top, pieces } = shiftedPieces(tileAt({ latitude: 54.6858, longitude: 25.2877 }, 18), { x: -20037700, y: 33265069.1542248 });
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.length).toBeLessThanOrEqual(4);
    // Every pixel of the tile is covered by one of the pieces.
    for (const [x, y] of [[0, 0], [255, 0], [0, 255], [255, 255]] as const) {
      expect(pieces).toContainEqual({ column: Math.floor((left + x) / 256), row: Math.floor((top + y) / 256) });
    }
  });

  it('knows whether a tile lies inside an outline, outside, or across it', () => {
    const square: Ring = [[4, 52], [6, 52], [6, 53], [4, 53]];
    const at = (longitude: number, z: number) => lies(square, tileAt({ latitude: 52.5, longitude }, z));
    expect(at(5, 12)).toBe('inside');
    expect(at(4.001, 12)).toBe('across');
    expect(at(3.8, 12)).toBe('outside');
    // The whole square fits into this one.
    expect(at(5, 4)).toBe('across');
    // Next to a slanted edge, but not on it.
    const slanted: Ring = [[4, 52], [6, 54], [4, 54]];
    expect(lies(slanted, tileAt({ latitude: 52.2, longitude: 5.5 }, 12))).toBe('outside');
    expect(lies(slanted, tileAt({ latitude: 53.8, longitude: 4.5 }, 12))).toBe('inside');
  });

  it('takes out what a supplier left blank, but not a white roof or snow', () => {
    const size = 64;
    const paint = (colour: (x: number, y: number) => number) => {
      const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
      for (let i = 0; i < size * size; i++) pixels.fill(colour(i % size, Math.floor(i / size)), i * 4, i * 4 + 3);
      return pixels;
    };
    const cleared = (pixels: Uint8ClampedArray) => pixels.filter((value, i) => i % 4 === 3 && value === 0).length;

    // The right half is blank, and so are the two smudged columns next to it.
    const half = paint((x) => (x < 32 ? 90 : 255));
    clearBlank(half, size, 'white');
    expect(cleared(half)).toBe(34 * size);
    // Not from the edge, too small, and not quite white.
    for (const colour of [
      (x: number, y: number) => (x > 10 && x < 50 && y > 10 && y < 50 ? 255 : 90),
      (x: number, y: number) => (x < 15 && y < 15 ? 255 : 90),
      (x: number, y: number) => (x < 32 ? 90 : 249 + ((x + y) % 7)),
    ]) {
      const pixels = paint(colour);
      clearBlank(pixels, size, 'white');
      expect(cleared(pixels)).toBe(0);
    }
    const night = paint((_, y) => (y < 32 ? 0 : 60));
    clearBlank(night, size, 'white');
    expect(cleared(night)).toBe(0);
    clearBlank(night, size, 'black');
    expect(cleared(night)).toBe(34 * size);
  });
});

describe('the download queue', () => {
  it('runs the most wanted first and forgets what nobody asks for any more', async () => {
    const queue = new RequestQueue(1);
    const done: string[] = [];
    const ask = (key: string, priority: number, keep = false) => queue.request(key, priority, async () => void done.push(key), keep);
    ask('running', 0);
    queue.flush();
    ask('far', 9);
    ask('near', 1);
    ask('left behind', 0);
    ask('kept', 20, true);
    queue.flush();
    ask('far', 9);
    ask('near', 1);
    queue.flush();
    await expect.poll(() => queue.busy).toBe(false);
    expect(done).toEqual(['running', 'near', 'far', 'kept']);
  });
});

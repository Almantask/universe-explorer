import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { mapsAt, metresOf, readMaps, unpackMap, type EarthPastIndex } from '../src/earthPastFiles';

const folder = new URL('../../../apps/web/public/earth-past/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', folder), 'utf8')) as EarthPastIndex;
const file = (name: string) => {
  const bytes = gunzipSync(readFileSync(new URL(`${name}.bin`, folder)));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};
const heightAt = (heights: Uint8Array, rows: number, latitude: number, longitude: number) =>
  metresOf(heights[Math.floor(((90 - latitude) / 180) * rows) * 2 * rows + Math.floor(((longitude + 180) / 180) * rows)]!, index);

describe('maps of the ancient Earth', () => {
  const last = Math.floor((index.times.length - 1) / index.together);

  it('end with the Earth as it is', () => {
    for (const fine of [false, true]) {
      const today = readMaps(index, last, file(`${last}${fine ? '-fine' : ''}`), fine).at(-1)!;
      expect(index.times[today.map]).toBe(0);
      const heights = unpackMap(today.heights);
      const { rows } = today.heights;
      const at = (latitude: number, longitude: number) => heightAt(heights, rows, latitude, longitude);
      // Tibet, the Sahara, the middle of the Pacific, and the shallow sea between England and Denmark.
      expect(at(32, 88)).toBeGreaterThan(4000);
      expect(at(22, 5)).toBeGreaterThan(200);
      expect(at(20, -160)).toBeLessThan(-3500);
      expect(at(55, 4)).toBeLessThan(0);
      expect(at(55, 4)).toBeGreaterThan(-120);
    }
  });

  it('know where places were: Lithuania crossed the equator, and India came from the far south', () => {
    const at = (place: string, ago: number) => index.places[place]![index.times.indexOf(ago)]!;
    expect(at('Vilnius', 0)[0]).toBeCloseTo(54.7, 0);
    expect(at('Vilnius', 500)[0]).toBeLessThan(-30);
    expect(at('Vilnius', 300)[0]).toBeGreaterThan(0);
    expect(at('India', 120)[0]).toBeLessThan(-35);
    // Before the plates are known, nobody can say.
    expect(at('Vilnius', 1850)).toBeNull();
  });

  it('have moves that carry a place to where it is on the next map', () => {
    const ago = 70;
    const map = index.times.indexOf(ago);
    const { moves } = readMaps(index, Math.floor(map / index.together), file(`${Math.floor(map / index.together)}`)).find((found) => found.map === map)!;
    const [from, to] = [index.places.India![map]!, index.places.India![map + 1]!];
    const { moveRows } = index;
    const cell = Math.floor(((90 - (from[0] + to[0]) / 2) / 180) * moveRows) * 2 * moveRows + Math.floor((((from[1] + to[1]) / 2 + 180) / 180) * moveRows);
    const north = ((moves![cell * 4 + 2]! - 128) / 127) * index.reach[map]!;
    const radians = Math.PI / 180;
    // India was in a hurry: some 7 degrees in 5 million years.
    expect(north).toBeGreaterThan(0.05);
    expect(north).toBeCloseTo(Math.sin(to[0] * radians) - Math.sin(from[0] * radians), 1);
  });

  it('are found by how long ago something was', () => {
    const times = [100, 60, 20, 0];
    expect(mapsAt(times, 500)).toEqual({ map: 0, share: 0 });
    expect(mapsAt(times, 80)).toEqual({ map: 0, share: 0.5 });
    expect(mapsAt(times, 60)).toEqual({ map: 1, share: 0 });
    expect(mapsAt(times, 5)).toEqual({ map: 2, share: 0.75 });
    expect(mapsAt(times, 0)).toEqual({ map: 2, share: 1 });
  });

  it('refuses a file that was cut short', () => {
    expect(() => readMaps(index, last, file(`${last}`).slice(1))).toThrow('bytes instead of');
  });
});

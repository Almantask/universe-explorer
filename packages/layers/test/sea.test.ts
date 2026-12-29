import { Color, Data3DTexture, Vector3, type DirectionalLight, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { actAt, CATCHES, CRAWLS, crawlerAt, FLOOR, heroAt, HUNTER, hunterAt, hunterHead, LANES, offLane, SURFACE } from '../src/pastScenes/seaActs';
import { swell } from '../src/pastScenes/seaWater';
import { Stage } from '../src/pastScenes/stage';
import { trilobiteShape } from '../src/pastScenes/trilobite';

const MOMENTS = Array.from({ length: 401 }, (_, i) => i / 400);

describe('The sea of half a billion years ago', () => {
  it('has a floor well above the lowest point that the view may go to, and water over it', () => {
    for (let x = -12; x <= 12; x += 0.7) {
      for (let y = -12; y <= 12; y += 0.7) {
        expect(FLOOR.high(x, y)).toBeGreaterThan(2.2);
        expect(FLOOR.high(x, y)).toBeLessThan(SURFACE - 8);
      }
    }
    for (let seconds = 0; seconds < 60; seconds += 1.7) expect(Math.abs(swell(3, 4, seconds))).toBeLessThan(0.6);
  });

  it('has a hunter that never jumps, nor touches the floor', () => {
    let before = hunterAt(0);
    for (const on of MOMENTS) {
      const now = hunterAt(on);
      const [x, y, z] = now.at;
      expect(z - FLOOR.high(x, y), `${on}`).toBeGreaterThan(0.25 * HUNTER);
      expect(Math.hypot(...now.at.map((value, i) => value - before.at[i]!))).toBeLessThan(0.25);
      const turns = Math.abs(now.heading - before.heading);
      expect(Math.min(turns, 2 * Math.PI - turns)).toBeLessThan(0.12);
      before = now;
    }
  });

  it('has it catch something while the view is still there', () => {
    // The view begins to leave half way through the last stay of the step.
    expect(actAt(0.855)).toBeGreaterThan(CATCHES);
    const [x, y, z] = hunterHead(0.5);
    const { at } = hunterAt(actAt(0.5));
    expect(Math.hypot(x - at[0], y - at[1], z - at[2])).toBeCloseTo(0.42 * HUNTER, 9);
  });

  it('has trilobites that go along, stop when it comes, and are where the view looks', () => {
    for (const crawl of CRAWLS) {
      let gone = crawl.gone(0);
      for (const on of MOMENTS) {
        expect(crawl.gone(on)).toBeGreaterThanOrEqual(gone - 1e-9);
        expect(crawl.gone(on) - gone).toBeLessThan(0.02);
        gone = crawl.gone(on);
      }
      // All of them hide in one way or another as it goes by.
      expect(Math.max(crawl.roll(0.76), crawl.dug(0.76))).toBe(1);
      expect(Math.max(crawl.roll(0.5), crawl.dug(0.5))).toBe(0);
    }
    const [x, y, z] = heroAt(0.5);
    const at = crawlerAt(CRAWLS[0]!, actAt(0.5));
    expect([x, y]).toEqual([at.x, at.y]);
    expect(z).toBeGreaterThan(FLOOR.high(x, y));
  });

  it('has nothing grow where the trilobites and the view go', () => {
    expect(offLane(0, 0, [-1, 0, 1, 0, 0.5])).toBeLessThan(0);
    expect(offLane(0, 2, [-1, 0, 1, 0, 0.5])).toBeCloseTo(1.5, 9);
    for (const share of [0.42, 0.5, 0.56]) {
      const [x, y] = heroAt(share);
      expect(Math.min(...LANES.map((lane) => offLane(x, y, lane)))).toBeLessThan(0);
    }
  });

  it('has trilobites with their outside on the outside', () => {
    const shape = trilobiteShape(0.4);
    const [place, normal, index] = [shape.getAttribute('position'), shape.getAttribute('normal'), shape.getIndex()!];
    let [along, against] = [0, 0];
    const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(place, index.getX(i));
      b.fromBufferAttribute(place, index.getX(i + 1)).sub(a);
      c.fromBufferAttribute(place, index.getX(i + 2)).sub(a);
      n.fromBufferAttribute(normal, index.getX(i));
      const side = b.cross(c);
      if (side.length() < 1e-9) continue;
      if (side.dot(n) > 0) along++;
      else against++;
    }
    expect(along / (along + against)).toBeGreaterThan(0.97);
  });
});

it('keeps shadows where they are while the view goes along', () => {
  const colour = new Color(1, 1, 1);
  const weather = { sun: [0.4, -0.5, 0.75] as const, sunlight: colour, zenith: colour, horizon: colour, below: colour, haze: 0.001, thins: 0.001 };
  const stage = new Stage({ gl: {} as WebGLRenderer, grains: new Data3DTexture(new Uint8Array(4), 1, 1, 1), sparing: false, weather: weather as never });
  const sun = stage.group.children[0] as DirectionalLight;
  const way = new Vector3(0.4, -0.5, 0.75).normalize();
  const east = new Vector3(0, 0, 1).cross(way).normalize();
  const seen = new Set<string>();
  for (let i = 0; i < 50; i++) {
    stage.shade(new Vector3(0.0137 * i, 0.009 * i, 0.004 * i), 5 + 0.001 * i);
    const { right } = sun.shadow.camera;
    const pixel = (2 * right) / sun.shadow.mapSize.x;
    seen.add(right.toFixed(6));
    const pixels = sun.target.position.dot(east) / pixel;
    expect(Math.abs(pixels - Math.round(pixels))).toBeLessThan(1e-6);
    // Light still comes from the same side.
    expect(sun.position.clone().sub(sun.target.position).normalize().distanceTo(way)).toBeLessThan(1e-9);
    expect(right).toBeGreaterThanOrEqual(5);
  }
  expect(seen.size).toBe(1);
});

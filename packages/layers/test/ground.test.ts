import { DirectionalLight, Quaternion, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { levelAxes, pixelsPerRadian, surfaceNormal, surfacePoint, type ViewState } from '@universe/engine';
import { Imagery, NoPicture, type ImageLayer, type Tile } from '../src';
import { testEarth } from './support';

const MADRID = { latitude: 40.4155, longitude: -3.7074 };
const picture = () => ({ width: 1, height: 1, close() {} }) as ImageBitmap;

describe('the ground', () => {
  it('has no holes in a city high above the sea', async () => {
    const earth = testEarth(() => 650, 19);
    const up = surfaceNormal(MADRID);
    // Looking down at an angle from 150 m up, as when arriving at a building.
    const orientation = levelAxes(up).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - 0.42));
    const viewport = { width: 1280, height: 720, fovY: Math.PI / 3 };
    const from = (height: number) => {
      const local = { frame: null!, position: surfacePoint(MADRID, height), orientation };
      return { pose: local, local, viewport, scene: new Scene(), sun: new DirectionalLight(), pixelsPerRadian: pixelsPerRadian(viewport) } as unknown as ViewState;
    };
    // The app starts like this too: before any height is known, the city seems to lie at sea level.
    earth.update(from(150));
    const view = from(800);
    for (let quiet = 0, frame = 0; quiet < 3 && frame < 400; frame++) {
      earth.update(view);
      quiet = earth.busy ? 0 : quiet + 1;
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    expect(earth.busy).toBe(false);
    expect(earth.terrain.stats.finest).toBeGreaterThanOrEqual(16);

    earth.terrain.group.updateMatrixWorld(true);
    const missing: string[] = [];
    for (const x of [-0.95, -0.5, 0, 0.5, 0.95]) {
      for (const y of [-0.95, -0.6, -0.2]) {
        const direction = new Vector3(x * Math.tan(viewport.fovY / 2) * (16 / 9), y * Math.tan(viewport.fovY / 2), -1).normalize().applyQuaternion(orientation);
        const shown = earth.terrain.group.children.filter(({ visible }) => visible);
        // Through a hole one would see the edges of other tiles, further away than the ground.
        const [hit] = new Raycaster(view.local.position, direction).intersectObjects(shown, false);
        if (!hit || hit.distance > (1.02 * 150) / -direction.dot(up)) missing.push(`${x}, ${y}`);
      }
    }
    expect(missing).toEqual([]);
  }, 20_000);
});

describe('photos from several countries', () => {
  const tile = (z: number): Tile => ({ z, x: 2 ** (z - 1), y: 2 ** (z - 1) });
  const world: ImageLayer = { source: 'world', minLevel: 0, maxLevel: 14, regions: null, load: async () => picture() };
  const signal = new AbortController().signal;

  it('step in for each other where one has none', async () => {
    let asked = 0;
    const country: ImageLayer = {
      source: 'country',
      minLevel: 12,
      maxLevel: 18,
      regions: null,
      load: async ({ z }) => {
        asked++;
        if (z > 16) throw new NoPicture('404');
        return picture();
      },
    };
    const imagery = new Imagery([country, world]);
    expect(imagery.sourceOf(tile(11))).toBe('world');
    expect(imagery.pictureFor(tile(18))).toEqual(tile(18));
    await imagery.fetch(tile(18), signal);
    // One refusal is enough, and the world's own pictures stop at level 14, where the country has a better one.
    expect(asked).toBe(1);
    expect(imagery.pictureFor(tile(18))).toEqual(tile(14));
    expect(imagery.sourceOf(tile(14))).toBe('country');
    expect(imagery.pictureFor(tile(16))).toEqual(tile(16));
  });

  it('give a supplier a second chance after a fault, but not a third', async () => {
    let asked = 0;
    const broken: ImageLayer = { source: 'broken', minLevel: 0, maxLevel: 14, regions: null, load: async () => { asked++; throw new Error('500'); } };
    const imagery = new Imagery([broken, world]);
    for (let i = 0; i < 4; i++) {
      await imagery.fetch(tile(13), signal);
      if (i === 0) expect(imagery.sourceOf(tile(13))).toBe('broken');
    }
    expect(asked).toBe(2);
    expect(imagery.sourceOf(tile(13))).toBe('world');
    expect(imagery.texture(tile(13))).not.toBeNull();
  });
});

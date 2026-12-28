import { AmbientLight, DirectionalLight, Quaternion, Raycaster, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelAxes, pixelsPerRadian, surfaceNormal, surfacePoint, type ViewState } from '@universe/engine';
import { Imagery, NoPicture, tileAt, type ImageLayer, type Picture, type Tile } from '../src';
import { testEarth } from './support';

const MADRID = { latitude: 40.4155, longitude: -3.7074 };
const picture = (): Picture => ({ bitmap: { width: 1, height: 1, close() {} } as ImageBitmap, whole: true });

describe('the ground', () => {
  it('has no holes in a city high above the sea', async () => {
    const earth = testEarth(() => 650, 19);
    const up = surfaceNormal(MADRID);
    // Looking down at an angle from 150 m up, as when arriving at a building.
    const orientation = levelAxes(up).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - 0.42));
    const viewport = { width: 1280, height: 720, fovY: Math.PI / 3 };
    const from = (height: number) => {
      const local = { frame: null!, position: surfacePoint(MADRID, height), orientation };
      return { pose: local, local, viewport, scene: new Scene(), sun: new DirectionalLight(), around: new AmbientLight(), pixelsPerRadian: pixelsPerRadian(viewport) } as unknown as ViewState;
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
  afterEach(() => void vi.useRealTimers());

  it('step in for each other where one has none', async () => {
    const asked: number[] = [];
    const country: ImageLayer = {
      source: 'country',
      minLevel: 12,
      maxLevel: 18,
      regions: null,
      load: async ({ z }) => {
        asked.push(z);
        if (z > 16) throw new NoPicture('404');
        return picture();
      },
    };
    const imagery = new Imagery([country, world]);
    expect(imagery.sourcesOf(tile(11))).toEqual(['world']);
    // One refusal is enough for each, and what the country has at level 16 beats the world's own pictures, which stop at level 14.
    for (const z of [18, 17, 16]) {
      expect(imagery.pictureFor(tile(18))).toEqual(tile(z));
      await imagery.fetch(tile(z), signal);
    }
    expect(imagery.pictureFor(tile(18))).toEqual(tile(16));
    expect(imagery.sourcesOf(tile(16))).toEqual(['country']);
    expect(asked).toEqual([18, 17, 16]);
  });

  it('are not asked for each bit of a place that has none', async () => {
    let asked = 0;
    const country: ImageLayer = { source: 'country', minLevel: 12, maxLevel: 18, regions: null, load: async () => { asked++; throw new NoPicture('404'); } };
    const imagery = new Imagery([country, world]);
    await imagery.fetch(tile(13), signal);
    expect(imagery.sourcesOf(tile(13))).toEqual(['world']);
    expect(imagery.pictureFor(tile(18))).toEqual(tile(14));
    await imagery.fetch(tile(14), signal);
    expect(imagery.texture(tile(14))).not.toBeNull();
    expect(asked).toBe(1);
  });

  it('are asked again some time after a fault', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let works = false;
    let asked = 0;
    let retried = 0;
    const country: ImageLayer = {
      source: 'country',
      minLevel: 0,
      maxLevel: 18,
      regions: null,
      load: async () => {
        asked++;
        if (!works) throw new Error('520');
        return picture();
      },
    };
    const imagery = new Imagery([country, world]);
    imagery.onRetry = () => retried++;
    // A second chance at once, and then the world's picture steps in.
    for (let i = 0; i < 4; i++) await imagery.fetch(tile(13), signal);
    expect(asked).toBe(2);
    expect(imagery.sourcesOf(tile(13))).toEqual(['world']);
    const standIn = imagery.texture(tile(13))!;
    expect(standIn).not.toBeNull();
    expect(imagery.outdated(tile(13), tile(13), standIn)).toBe(false);

    // Still broken when it is asked again: what is there stays.
    await vi.advanceTimersByTimeAsync(21_000);
    expect(retried).toBe(1);
    expect(imagery.outdated(tile(13), tile(13), standIn)).toBe(true);
    await imagery.fetch(tile(13), signal);
    expect(asked).toBe(3);
    expect(imagery.texture(tile(13))).toBe(standIn);

    works = true;
    // The second wait is longer.
    await vi.advanceTimersByTimeAsync(21_000);
    expect(retried).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(retried).toBe(2);
    await imagery.fetch(tile(13), signal);
    expect(imagery.sourcesOf(tile(13))).toEqual(['country']);
    expect(imagery.texture(tile(13))).not.toBe(standIn);
    expect(imagery.outdated(tile(13), tile(13), standIn)).toBe(true);
    expect(imagery.outdated(tile(13), tile(13), imagery.texture(tile(13))!)).toBe(false);
    vi.restoreAllMocks();
  });

  it('are left alone altogether while their server is down', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let works = false;
    let asked = 0;
    const country: ImageLayer = { source: 'country', minLevel: 12, maxLevel: 18, regions: null, load: async () => { asked++; if (!works) throw new Error('520'); return picture(); } };
    const imagery = new Imagery([country, world]);
    const street = Array.from({ length: 40 }, (_, i): Tile => ({ z: 14, x: 9000 + i, y: 5000 }));
    for (const one of street) await imagery.fetch(imagery.pictureFor(one), signal);
    expect(asked).toBe(6);
    for (const one of street) await imagery.fetch(imagery.pictureFor(one), signal);
    expect(asked).toBe(6);
    expect(imagery.sourcesOf(street[39]!)).toEqual(['world']);
    expect(imagery.pictureFor({ z: 16, x: 36_000, y: 20_000 })).toEqual(street[0]);
    // One more fault is enough for the next, longer rest.
    await vi.advanceTimersByTimeAsync(21_000);
    for (const one of street) await imagery.fetch(imagery.pictureFor(one), signal);
    expect(asked).toBe(7);
    works = true;
    await vi.advanceTimersByTimeAsync(36_000);
    expect(imagery.pictureFor({ z: 16, x: 36_000, y: 20_000 }).z).toBe(16);
    for (const one of street) await imagery.fetch(one, signal);
    expect(asked).toBe(7 + 40);
    for (const one of street) expect(imagery.sourcesOf(one)).toEqual(['country']);
    vi.restoreAllMocks();
  });

  it('take the place of a stand-in that is already on the ground', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now');
    let works = false;
    const country: ImageLayer = { source: 'country', minLevel: 12, maxLevel: 18, regions: null, load: async () => { if (!works) throw new Error('520'); return picture(); } };
    const earth = testEarth(() => 0, 14, [country]);
    const site = { latitude: 55.9, longitude: 21.05 };
    const orientation = levelAxes(surfaceNormal(site));
    const viewport = { width: 640, height: 360, fovY: Math.PI / 3 };
    const local = { frame: null!, position: surfacePoint(site, 800), orientation };
    const view = { pose: local, local, viewport, scene: new Scene(), sun: new DirectionalLight(), around: new AmbientLight(), pixelsPerRadian: pixelsPerRadian(viewport) } as unknown as ViewState;
    let changed = false;
    earth.onChange = () => (changed = true);
    // Like the app, it only draws again if something has changed.
    const settle = async () => {
      for (let quiet = 0, frame = 0; quiet < 3 && frame < 400; frame++) {
        changed = false;
        earth.update(view);
        quiet = earth.busy || changed ? 0 : quiet + 1;
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
    };
    await settle();
    expect(earth.terrain.pictureAt(site)).toBe('eox');
    works = true;
    const later = performance.now() + 60_000;
    now.mockImplementation(() => later);
    await settle();
    for (const [north, east] of [[0, 0], [0.002, 0], [-0.002, 0.004], [0, -0.006], [0.003, 0.005]] as const) {
      expect(earth.terrain.pictureAt({ latitude: site.latitude + north, longitude: site.longitude + east })).toBe('country');
    }
    vi.restoreAllMocks();
  }, 20_000);

  it('are used up to the edge of what they cover', () => {
    const country: ImageLayer = { source: 'country', minLevel: 12, maxLevel: 18, regions: [[[4, 52], [6, 52], [6, 53], [4, 53]]], load: async () => picture() };
    const neighbour: ImageLayer = { ...country, source: 'neighbour', regions: [[[6, 52], [8, 52], [8, 53], [6, 53]]] };
    const imagery = new Imagery([country, neighbour, world]);
    const at = (longitude: number, z: number) => imagery.sourcesOf(tileAt({ latitude: 52.5, longitude }, z));
    expect(at(5, 13)).toEqual(['country']);
    // Half of it lies beyond the edge.
    expect(at(4.001, 13)).toEqual(['country']);
    expect(at(3.9, 13)).toEqual(['world']);
    // Both have a part of the coarse one, and only one of them all of the fine one.
    expect(at(6.0005, 12)).toEqual(['country']);
    expect(at(6.01, 16)).toEqual(['neighbour']);
  });
});

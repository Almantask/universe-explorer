import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { locate, surfaceNormal, surfacePoint, type Site } from '@universe/engine';
import { BLOCK_LEVEL, decodeBlock, fromMap, HOMESTEAD, LANDMARKS, readIndex, shapeOf, tileAt, toMap, type Building, type Earth, type Landmark } from '../src';
import { loadAround, realBuildings, testEarth, windsAround } from './support';

const GROUND = 100;
const TOWNS = { Vilnius: 13, Birštonas: 20, Plungė: 13 } as const;
/** Just outside the files of the town, so nothing plain is known around it here. */
const ALONE = ['plunge-kausenai'];

interface Corner {
  latitude: number;
  longitude: number;
}

/** Metres east and north from one place to another nearby. */
function between(from: Site, to: Site): { east: number; north: number } {
  const a = surfacePoint(from, GROUND);
  const up = surfaceNormal(from);
  const east = new Vector3(-up.y, up.x, 0).normalize();
  const away = surfacePoint(to, GROUND).sub(a);
  return { east: away.dot(east), north: away.dot(up.clone().cross(east)) };
}

function cornersOf(building: Building): Corner[] {
  const { tile, metres } = building.block;
  const cells = 2 ** BLOCK_LEVEL;
  return building.rings.flatMap((ring) =>
    Array.from({ length: ring.length / 2 }, (_, i) => fromMap((tile.x + ring[2 * i]! / metres) / cells, (tile.y + ring[2 * i + 1]! / metres) / cells)),
  );
}

/** Whether a place is inside a building's outline by more than `margin` metres on every side. */
function covers(building: Building, site: Site, margin: number): boolean {
  const { tile, metres } = building.block;
  const { u, v } = toMap(site);
  const [x, y] = [(u * 2 ** BLOCK_LEVEL - tile.x) * metres, (v * 2 ** BLOCK_LEVEL - tile.y) * metres];
  return [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dy]) => windsAround(building, x + dx!, y + dy!));
}

describe('landmarks', () => {
  let earth: Earth;
  /** All buildings around each, the plain ones and the landmarks' own. */
  const around = new Map<Landmark, { plain: Building[]; own: Building[] }>();

  beforeAll(async () => {
    earth = testEarth(() => GROUND);
    for (const landmark of LANDMARKS) {
      const plain = await loadAround(earth, landmark.site, 1);
      const own = [...earth.buildings.placed].find((placed) => placed.landmark === landmark)!.block.buildings;
      around.set(landmark, { plain, own });
    }
  }, 60_000);

  it('are there for all three towns, each with names of its own', () => {
    for (const [town, count] of Object.entries(TOWNS)) expect(LANDMARKS.filter((landmark) => landmark.town === town), town).toHaveLength(count);
    for (const key of ['id', 'name', 'localName'] as const) expect(new Set(LANDMARKS.map((landmark) => landmark[key])).size, key).toBe(LANDMARKS.length);
  });

  it.each(LANDMARKS.filter(({ height }) => height).map((landmark) => [landmark.name, landmark] as const))('%s is as tall as its height says, within 5%%', (_, landmark) => {
    const { metres, mast = 0 } = landmark.height!;
    expect(Math.abs(shapeOf(landmark).height / (metres + mast) - 1)).toBeLessThan(0.05);
  });

  it('give an estimate only with a range around it, and name the page of what was published', () => {
    for (const { name, height } of LANDMARKS) {
      if (height?.from === 'published') expect(height.page, name).toMatch(/^https:\/\//);
      if (height?.from !== 'photos' && height?.from !== 'shadow') continue;
      const [least, most] = height.range;
      expect(height.metres, name).toBeGreaterThanOrEqual(least);
      expect(height.metres, name).toBeLessThanOrEqual(most);
      expect(most, name).toBeLessThan(least * 1.5);
    }
  });

  it('fit into the numbers that their walls are counted with', () => {
    for (const { block, landmark } of earth.buildings.placed) expect(block.corners.length / 2, landmark.name).toBeLessThanOrEqual(65_535);
  });

  it('each take the place of a real building for every spot they name', async () => {
    for (const { name, replaces = [] } of LANDMARKS) {
      for (const site of replaces) {
        const block = tileAt(site, BLOCK_LEVEL);
        const file = await realBuildings(tileAt(site, 14), new AbortController().signal);
        const { start } = readIndex(file!).find(({ tile }) => tile.x === block.x && tile.y === block.y)!;
        const { u, v } = toMap(site);
        const there = decodeBlock(file!, start, block, () => GROUND).buildings.filter(({ bounds, block: { metres } }) => {
          const [x, y] = [(u * 2 ** BLOCK_LEVEL - block.x) * metres, (v * 2 ** BLOCK_LEVEL - block.y) * metres];
          return Math.hypot((bounds.minX + bounds.maxX) / 2 - x, (bounds.minY + bounds.maxY) / 2 - y) < 1.5;
        });
        expect(there, name).not.toHaveLength(0);
      }
    }
  });

  it('leave no plain building standing in them', () => {
    // Neighbours in an old town share their walls, and their outlines run over each other a little.
    const shared = 1;
    const clashes: string[] = [];
    for (const [{ name }, { plain, own }] of around) {
      for (const building of plain) {
        const inside = cornersOf(building).some((corner) => own.some((solid) => covers(solid, corner, shared)));
        const outside = own.some((solid) => cornersOf(solid).some((corner) => covers(building, corner, shared)));
        if (inside || outside) clashes.push(`${name} and ${building.name || 'a building'}`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('do not run into each other', () => {
    const all = [...around].map(([landmark, { own }]) => ({ landmark, own }));
    for (const a of all) {
      for (const b of all) {
        if (a === b || a.landmark.town !== b.landmark.town) continue;
        for (const solid of a.own) for (const corner of cornersOf(solid)) expect(b.own.some((other) => covers(other, corner, 0)), `${a.landmark.name} in ${b.landmark.name}`).toBe(false);
      }
    }
  });

  it('cannot be walked into', () => {
    for (const [{ name }, { own }] of around) {
      expect(own.length, name).toBeGreaterThan(0);
      for (const solid of own) {
        const corners = cornersOf(solid);
        const middle = { latitude: corners.reduce((sum, { latitude }) => sum + latitude, 0) / corners.length, longitude: corners.reduce((sum, { longitude }) => sum + longitude, 0) / corners.length };
        // Low steps are walked over, and some outlines are hollow in the middle.
        if (solid.top - solid.base < 2 || !covers(solid, middle, 0.05)) continue;
        const inside = surfacePoint(middle, solid.base + 1);
        const out = locate(earth.keepOut(inside));
        const { u, v } = toMap(out);
        expect(earth.buildings.index.contains({ u, v, height: out.height }), name).toBe(false);
      }
    }
  });

  it('are first seen from the front, with nothing in between', () => {
    for (const [landmark] of around) {
      const spot = earth.spotAt(landmark.site);
      expect(spot, landmark.name).toMatchObject({ name: landmark.name, onWall: true });
      // Otherwise its card would be that of the ground.
      expect(earth.buildingAt(spot)?.landmark, landmark.name).toBe(landmark);
      const { east, north } = between(landmark.site, locate(spot.position));
      // On the outside, or close to the middle for a thin statue.
      expect(Math.hypot(east, north), landmark.name).toBeLessThan(45);
      expect(earth.landmarkAt(landmark.site)).toBe(landmark);
      const { height } = shapeOf(landmark);
      expect(locate(spot.position).height - GROUND, landmark.name).toBeLessThan(height);
      const view = spot.position.clone().addScaledVector(surfaceNormal(landmark.site), height * 0.3).add(outward(spot, landmark.distance * 0.7));
      const at = locate(view);
      const { u, v } = toMap(at);
      expect(earth.buildings.index.contains({ u, v, height: at.height }), `the view of ${landmark.name}`).toBe(false);
    }
  });

  it('do not include the homestead, unless it is asked for', async () => {
    expect(LANDMARKS).not.toContain(HOMESTEAD);
    const ground = testEarth(() => GROUND);
    await loadAround(ground, HOMESTEAD.site, 1);
    expect([...ground.buildings.placed]).toEqual([]);
    expect(ground.landmarkAt(HOMESTEAD.site)).toBeNull();
    const [tree] = [ground.groundAt(HOMESTEAD.site)];
    ground.showMadeUp();
    ground.showMadeUp();
    await loadAround(ground, HOMESTEAD.site, 1);
    const [placed, ...more] = [...ground.buildings.placed];
    expect(more).toEqual([]);
    expect(placed!.landmark).toBe(HOMESTEAD);
    expect(placed!.base).toBeCloseTo(tree! + 0.12, 3);
    expect(placed!.block.corners.length / 2).toBeLessThanOrEqual(65_535);
    // Nobody can walk into the house, and its name is not among those of real places.
    const { u, v } = toMap(HOMESTEAD.site);
    expect(ground.buildings.index.distance({ u, v, height: GROUND + 1 }, 30)).toBeLessThan(30);
    expect(ground.landmarksNear(surfacePoint(HOMESTEAD.site, GROUND + 20))).toEqual([]);
  }, 30_000);

  it('stand on known ground', () => {
    for (const { landmark, base } of earth.buildings.placed) expect(base, landmark.name).toBeCloseTo(GROUND, 3);
  });

  it('have plain buildings around, except far from town', () => {
    for (const [{ id, name }, { plain }] of around) if (!ALONE.includes(id)) expect(plain.length, name).toBeGreaterThan(0);
  });
});

/** Straight away from a wall. */
function outward({ axes }: { axes: import('three').Quaternion }, metres: number): Vector3 {
  return new Vector3(0, -metres, 0).applyQuaternion(axes);
}

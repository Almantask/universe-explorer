import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { locate, surfaceNormal, surfacePoint } from '@universe/engine';
import { BLOCK_LEVEL, toMap, type Building, type Earth } from '../src';
import { loadAround, testEarth, windsAround } from './support';

const REMBRANDT = { latitude: 52.36936, longitude: 4.90122 };
const SIGNATORIES = { latitude: 54.68229, longitude: 25.2893 };
/** A steady slope: 40 m up for each kilometre north, 25 m for each kilometre east. */
const slope = (latitude: number, longitude: number) => (latitude - 52.36) * 111_300 * 0.04 + (longitude - 4.89) * 68_000 * 0.025;

function placeOf(building: Building, x: number, y: number) {
  const { tile, metres } = building.block;
  return { u: (tile.x + x / metres) / 2 ** BLOCK_LEVEL, v: (tile.y + y / metres) / 2 ** BLOCK_LEVEL };
}

describe('Amsterdam', () => {
  let earth: Earth;
  let buildings: Building[];
  beforeAll(async () => {
    earth = testEarth(slope);
    buildings = await loadAround(earth, REMBRANDT);
  }, 30_000);

  it('has the Rembrandt House', () => {
    expect(buildings.length).toBeGreaterThan(3000);
    const { u, v } = toMap(REMBRANDT);
    const house = earth.buildings.index.at(u, v)!;
    expect(house.top - house.base).toBeGreaterThan(18);
    expect(house.top - house.base).toBeLessThan(30);
    expect(house.plan!.estimated).toBe(false);
  });

  it('stands every building on the ground: none floating, none buried', () => {
    let steepest = 0;
    for (const building of buildings) {
      for (const ring of building.rings) {
        for (let i = 0; i < ring.length; i += 2) {
          const { u, v } = placeOf(building, ring[i]!, ring[i + 1]!);
          const ground = earth.elevation.atMap(u, v)!;
          // Walls start 2 m below `foot`, so the ground must be above that and below the roof.
          expect(ground).toBeGreaterThan(building.foot - 1);
          expect(building.base - ground).toBeLessThan(8);
          steepest = Math.max(steepest, Math.abs(building.base - ground));
        }
      }
    }
    expect(steepest).toBeGreaterThan(1);
  });

  it('finds a way out of every building, clear of its neighbours', () => {
    let checked = 0;
    for (const building of buildings.filter(({ raised }, i) => i % 7 === 0 && raised === 0)) {
      const { minX, minY, maxX, maxY } = building.bounds;
      const [x, y] = [(minX + maxX) / 2, (minY + maxY) / 2];
      if (!windsAround(building, x, y)) continue;
      const { u, v } = placeOf(building, x, y);
      const inside = surfacePoint({ latitude: locateMap(u, v).latitude, longitude: locateMap(u, v).longitude }, building.base + 1.7);
      const out = earth.keepOut(inside);
      expect(out).not.toBe(inside);
      expect(earth.clearance(out)).toBeGreaterThan(0.3);
      const { u: u2, v: v2 } = toMap(locate(out));
      const { height } = locate(out);
      for (const other of buildings) {
        const { tile, metres } = other.block;
        const [ox, oy] = [(u2 * 2 ** BLOCK_LEVEL - tile.x) * metres, (v2 * 2 ** BLOCK_LEVEL - tile.y) * metres];
        if (ox < other.bounds.minX || ox > other.bounds.maxX || oy < other.bounds.minY || oy > other.bounds.maxY) continue;
        if (windsAround(other, ox, oy)) expect(height).toBeGreaterThan(earth.buildings.index.roofAt(u2, v2)! + 0.3);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(300);
  });

  it('starts in front of the house, looking at a wall with open street before it', () => {
    const spot = earth.spotAt(REMBRANDT);
    expect(spot.onWall).toBe(true);
    const outward = new Vector3(0, -1, 0).applyQuaternion(spot.axes);
    expect(Math.abs(outward.dot(surfaceNormal(REMBRANDT)))).toBeLessThan(1e-3);
    for (const metres of [1, 3, 5]) {
      const at = spot.position.clone().addScaledVector(outward, metres);
      expect(earth.keepOut(at)).toBe(at);
      expect(earth.clearance(at)).toBeGreaterThan(0.6);
    }
    expect(earth.clearance(spot.position)).toBeLessThan(0.1);
  });

  it('keeps a clear line of sight to the house from every direction and distance', () => {
    const spot = earth.spotAt(REMBRANDT);
    let steepest = 0;
    let last = 0;
    for (let yaw = -0.8; yaw <= 0.8; yaw += 0.1) {
      for (let log = 0.3; log < 2.2; log += 0.02) {
        const pitch = Math.max(0.06, spot.lowestPitch(yaw, log));
        if (log > 0.3) expect(Math.abs(pitch - last)).toBeLessThan(0.25);
        last = pitch;
        steepest = Math.max(steepest, pitch);
        const at = new Vector3(Math.cos(pitch) * Math.sin(yaw), -Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch))
          .multiplyScalar(10 ** log)
          .applyQuaternion(spot.axes)
          .add(spot.position);
        const { u, v } = toMap(locate(at));
        expect(locate(at).height).toBeGreaterThan(earth.buildings.index.roofAt(u, v) ?? -Infinity);
      }
    }
    expect(steepest).toBeGreaterThan(0.2);
  });

  it('sees walls, roofs and streets where they are', () => {
    const spot = earth.spotAt(REMBRANDT);
    const outward = new Vector3(0, -1, 0).applyQuaternion(spot.axes);
    const eye = spot.position.clone().addScaledVector(outward, 6);
    const ahead = earth.raycast(eye, outward.clone().negate())!;
    expect(ahead).toBeCloseTo(6, 0);
    expect(earth.spotHit(eye, outward.clone().negate(), ahead)).toMatchObject({ onWall: true, kind: 'building' });

    const down = surfaceNormal(REMBRANDT).negate();
    const street = earth.raycast(eye, down)!;
    expect(street).toBeCloseTo(earth.below(eye).altitude, 0);
    expect(earth.spotHit(eye, down, street)).toMatchObject({ onWall: false, kind: 'ground' });

    // From across the street to a spot just off the wall, and to one behind the house.
    expect(earth.seesThing(eye, spot.position.clone().addScaledVector(outward, 1))).toBe(true);
    expect(earth.seesThing(eye, spot.position.clone().addScaledVector(outward, -25))).toBe(false);

    const { latitude, longitude } = REMBRANDT;
    const high = surfacePoint({ latitude, longitude }, 5e6);
    const fall = earth.raycast(high, down)!;
    const { u, v } = toMap(REMBRANDT);
    expect(5e6 - fall).toBeCloseTo(earth.buildings.index.roofAt(u, v)!, 0);
  });
});

describe('Vilnius', () => {
  it('has the House of Signatories, and says which heights are guesses', async () => {
    const earth = testEarth(() => 105);
    const buildings = await loadAround(earth, SIGNATORIES, 1);
    const { u, v } = toMap(SIGNATORIES);
    expect(earth.buildings.index.at(u, v)).not.toBeNull();
    expect(earth.spotAt(SIGNATORIES).onWall).toBe(true);
    expect(buildings.some((building) => building.plan!.estimated)).toBe(true);
    expect(buildings.some((building) => !building.plan!.estimated)).toBe(true);
    for (const { base, top } of buildings) {
      expect(base).toBeCloseTo(105, 3);
      expect(top - base).toBeGreaterThan(1);
      expect(top - base).toBeLessThan(140);
    }
  });
});

describe('Birštonas and Plungė', () => {
  it.each([
    ["St Anthony's Church", { latitude: 54.60155, longitude: 24.03394 }, 'Birštono Šv. Antano Paduviečio bažnyčia'],
    ['the Oginski Palace', { latitude: 55.91801, longitude: 21.84455 }, 'Plungės dvaro sodybos Mykolo Oginskio rūmai'],
  ])('starts at %s, among plausible buildings', async (_, site, name) => {
    const earth = testEarth(() => 100);
    const buildings = await loadAround(earth, site, 2);
    expect(earth.spotAt(site)).toMatchObject({ name, onWall: true });
    expect(buildings.length).toBeGreaterThan(50);
    for (const { base, top } of buildings) {
      expect(base).toBeCloseTo(100, 3);
      expect(top - base).toBeGreaterThan(1);
      expect(top - base).toBeLessThan(60);
    }
  });
});

function locateMap(u: number, v: number) {
  return { longitude: (u - 0.5) * 360, latitude: (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI };
}

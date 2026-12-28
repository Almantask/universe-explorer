import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ancestor, BLOCK_LEVEL, FILE_LEVEL, packTile, placeBlock, tileId, tileMetres, type Block, type Building, type PackedBlock, type Tile } from '../src';
import { settle, shapeBlock, type BlockArrays } from '../src/buildingShapes';
import { EXTENT, tileWith, type Point } from './buildingTile';

/** The tile of the Louvre in Paris. */
const HERE: Tile = { z: FILE_LEVEL, x: 8298, y: 5636 };
const UNIT = tileMetres(HERE) / EXTENT;

const box = (x: number, y: number, width: number, depth: number): Point[] => [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];
const neighbour = (dx: number, dy: number): Tile => ({ ...HERE, x: HERE.x + dx, y: HERE.y + dy });

type Shaped = { block: Block; arrays: BlockArrays };

function shape(packed: PackedBlock[]): Shaped[] {
  return packed.map((one) => {
    const block = placeBlock(one, () => 30);
    const arrays = shapeBlock({ ...one, bases: block.buildings.map(({ base }) => base), feet: block.buildings.map(({ foot }) => foot), readings: new Map() });
    settle(block, arrays);
    return { block, arrays };
  });
}

/** Where a corner of a block is, in units of `HERE`. `x` and `y` are in metres from the block's corner. */
function placeOf({ tile, metres }: Block, x: number, y: number): Point {
  const share = EXTENT / 4;
  return [(tile.x + x / metres) * share - HERE.x * EXTENT, (tile.y + y / metres) * share - HERE.y * EXTENT];
}

const square = (ring: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j]! * ring[i + 1]! - ring[i]! * ring[j + 1]!;
  return sum / 2;
};

/** Square metres of wall that are drawn, without gables, chimneys and the like. */
function wallArea(shaped: Shaped[]): number {
  let sum = 0;
  for (const { arrays: { walls } } of shaped) {
    for (let i = 0; i < walls.main; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => new Vector3().fromArray(walls.position, walls.index[i + n]! * 3)) as [Vector3, Vector3, Vector3];
      sum += b.sub(a).cross(c.sub(a)).length() / 2;
    }
  }
  return sum;
}

/** Square metres of ground under the roofs within the blocks themselves, which is all of it that is drawn there. */
function roofArea(shaped: Shaped[]): number {
  let sum = 0;
  for (const { block } of shaped) {
    const { place, rise, index } = block.roofs!;
    for (let t = 0; t < index.length; t += 3) {
      const corners = [0, 1, 2].map((n) => index[t + n]!);
      // What sticks out over the walls.
      if (corners.some((n) => rise[n]! < 0)) continue;
      let ring = corners.map((n): Point => [place[n * 2]!, place[n * 2 + 1]!]);
      for (const [axis, at, side] of [[0, 0, 1], [0, 1, -1], [1, 0, 1], [1, 1, -1]] as const) {
        ring = ring.flatMap((here, i) => {
          const before = ring.at(i - 1)!;
          const [a, b] = [(before[axis] - at) * side, (here[axis] - at) * side];
          const out: Point[] = [];
          if (a < 0 !== b < 0) out.push([0, 1].map((n) => before[n]! + ((here[n]! - before[n]!) * a) / (a - b)) as Point);
          if (b >= 0) out.push(here);
          return out;
        });
      }
      const area = square(ring.flat());
      // Facing up: anticlockwise from above, so negative where y points south.
      expect(area).toBeLessThanOrEqual(1e-9);
      sum -= area * block.metres ** 2;
    }
  }
  return sum;
}

const owned = (shaped: Shaped[]): Building[] => shaped.flatMap(({ block }) => block.buildings).filter((building) => building.owned);

describe('a tile of buildings from the whole world', () => {
  it('stands a house where it is, as high as it is, with a hole for its courtyard', () => {
    const file = packTile(tileWith([{ properties: { id: 'a', height: 12.5, '@name': 'Hôtel', roof_shape: 'flat' }, ring: box(500, 600, 60, 40), holes: [box(520, 610, 20, 20).reverse()] }]), HERE);
    const blocks = shape(file);
    const [house, ...rest] = owned(blocks);
    expect(rest).toEqual([]);
    expect(house).toMatchObject({ name: 'Hôtel', base: 30, raised: 0, plan: { estimated: false, height: 12.5 } });
    expect(house!.top).toBeGreaterThan(42.4);
    expect(house!.top).toBeLessThan(43);
    expect(house!.rings).toHaveLength(2);
    const [outside, hole] = house!.rings;
    // Outside anticlockwise from above, holes clockwise.
    expect(square(outside!)).toBeCloseTo(-60 * 40 * UNIT ** 2, 0);
    expect(square(hole!)).toBeCloseTo(20 * 20 * UNIT ** 2, 0);
    expect(placeOf(house!.block, outside![0]!, outside![1]!).map(Math.round)).toEqual([500, 640]);
    expect(roofArea(blocks)).toBeCloseTo((60 * 40 - 20 * 20) * UNIT ** 2, 0);
    // To two metres below the ground, and along the edge of the roof if it is flat.
    expect(wallArea(blocks) / ((2 * (60 + 40) + 4 * 20) * UNIT * 14.5)).toBeCloseTo(1, 1);
  });

  it('draws a building on the edge once, whichever tiles hold it', () => {
    const cases: [string, Point[], number][] = [
      ['a house on the edge', box(EXTENT - 20, 300, 35, 30), 4],
      ['a house on a corner', box(-12, -30, 40, 45), 4],
      ['one that reaches far into one tile only', box(EXTENT - 300, 900, 340, 50), 4],
      ['one too long for either tile', box(EXTENT - 400, 1500, 900, 60), 4],
      ['one larger than a block', box(700, 700, 1900, 1500), 4],
      ['a giant across a corner', box(-900, -700, 2000, 1500), 4],
    ];
    for (const [name, ring] of cases) {
      const shapes = [{ properties: { id: 'a', height: 20, roof_shape: 'flat' }, ring }];
      const all = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].flatMap((dx) => shape(packTile(tileWith(shapes, dx, dy), neighbour(dx, dy)))));
      const area = -square(ring.flat().map((value) => value * UNIT)) * -1;
      // Neighbouring tiles are a hair wider or narrower than this one, as the map is stretched towards the poles.
      expect(roofArea(all) / Math.abs(area), `${name}: roof`).toBeCloseTo(1, 2);
      const length = wallArea(all) / 22 / UNIT;
      const around = ring.reduce((sum, [x, y], i) => sum + Math.hypot(x - ring.at(i - 1)![0], y - ring.at(i - 1)![1]), 0);
      expect(length / around, `${name}: walls`).toBeCloseTo(1, 2);
    }
  });

  it('takes a missing height from floors, from similar neighbours, or from size', () => {
    const known = [9, 10, 14].map((height, i) => ({ properties: { id: `k${i}`, height }, ring: box(1000 + i * 40, 1000, 25, 25) }));
    const file = tileWith([
      ...known,
      { properties: { id: 'floors', num_floors: 5 }, ring: box(1000, 1100, 25, 25) },
      { properties: { id: 'near' }, ring: box(1060, 1100, 25, 24) },
      { properties: { id: 'alone' }, ring: box(3000, 3000, 25, 25) },
      { properties: { id: 'small' }, ring: box(3100, 3000, 12, 10) },
      { properties: { id: 'large' }, ring: box(3200, 3000, 80, 80) },
      { properties: { id: 'shed' }, ring: box(3300, 3300, 6, 6) },
      { properties: { id: 'mistake', height: 4000 }, ring: box(3600, 3600, 80, 80) },
      { properties: { id: 'cellar', height: 4, is_underground: true }, ring: box(3000, 500, 80, 80) },
    ]);
    const tall = owned(shape(packTile(file, HERE)));
    const at = (x: number, y: number) => {
      const found = tall.find(({ block, rings }) => placeOf(block, rings[0]![0]!, rings[0]![1]!).every((value, i) => Math.abs(value - [x, y][i]!) < 0.5));
      return found?.plan;
    };
    // Outlines start at the south-west corner once turned round.
    expect(at(1040, 1025)).toMatchObject({ height: 10, estimated: false });
    const floors = at(1000, 1125)!;
    expect(floors).toMatchObject({ floors: 5, estimated: true, counted: true });
    expect(floors.eaves).toBeCloseTo(15.1, 1);
    expect(floors.height).toBeGreaterThan(15.5);
    expect(floors.height).toBeLessThan(21.5);
    const guesses: [number, number, least: number, most: number, kind: string][] = [[1060, 1124, 8, 19, 'flats'], [3000, 3025, 3, 13, 'house'], [3100, 3010, 2.5, 6, 'garage'], [3200, 3080, 11, 22, 'flats'], [3600, 3680, 11, 22, 'flats']];
    for (const [x, y, least, most, kind] of guesses) {
      const plan = at(x, y)!;
      expect(plan, `${x}, ${y}`).toMatchObject({ kind, estimated: true, counted: false });
      expect(plan.height, `${x}, ${y}`).toBeGreaterThan(least);
      expect(plan.height, `${x}, ${y}`).toBeLessThan(most);
    }
    expect(at(3000, 580)).toBeUndefined();
    expect(at(3300, 3306)).toBeUndefined();
  });

  it('replaces a building by its parts, which may start above the ground', () => {
    const blocks = shape(
      packTile(
        tileWith([
          { properties: { id: 'tower', height: 300, has_parts: true, '@name': 'Tour' }, ring: box(2100, 2100, 200, 200) },
          ...[2100, 2260].flatMap((x) => [2100, 2260].map((y) => ({ layer: 'building_part' as const, properties: { building_id: 'tower', height: 57 }, ring: box(x, y, 40, 40) }))),
          { layer: 'building_part', properties: { building_id: 'tower', height: 115, min_height: 57 }, ring: box(2120, 2120, 160, 160) },
        ]),
        HERE,
      ),
    );
    const parts = owned(blocks);
    expect(parts.map(({ name, raised, top, base }) => [name, raised, Math.round(top - base)])).toEqual([...Array.from({ length: 4 }, () => ['Tour', 0, 57]), ['Tour', 57, 115]]);
  });

  it('draws the rest of a building too, if the map has only its towers as parts', () => {
    const church = (parts: { height: number; min_height?: number; ring: Point[] }[]) =>
      owned(
        shape(
          packTile(
            tileWith([
              { properties: { id: 'church', height: 60, has_parts: true, class: 'church' }, ring: box(2100, 2100, 120, 60) },
              ...parts.map(({ ring, ...properties }) => ({ layer: 'building_part' as const, properties: { building_id: 'church', ...properties }, ring })),
            ]),
            HERE,
          ),
        ),
      ).map(({ raised, plan }) => [raised, plan!.kind, plan!.height, plan!.family]);
    // A tower in one corner, and a dome in the air over it all.
    const [nave, tower] = church([{ height: 60, ring: box(2100, 2100, 20, 20) }]);
    expect(nave!.slice(0, 2)).toEqual([0, 'church']);
    expect(nave![2]).toBeLessThan(60);
    expect(tower!.slice(0, 3)).toEqual([0, 'church', 60]);
    // Both look like parts of the same building.
    expect(nave![3]).toBe(tower![3]);
    expect(church([{ height: 60, min_height: 25, ring: box(2140, 2110, 40, 40) }]).map((one) => one.slice(0, 3))).toEqual([[0, 'church', 25], [25, 'church', 60]]);
    // Nothing is added to one that is all there.
    expect(church([{ height: 20, ring: box(2100, 2100, 60, 60) }, { height: 60, ring: box(2160, 2100, 60, 60) }])).toHaveLength(2);
  });
});

describe('the file of all tiles', () => {
  it('numbers tiles as the format says', () => {
    // From the specification.
    expect([[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [2, 0, 0]].map(([z, x, y]) => tileId({ z: z!, x: x!, y: y! }))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(tileId({ z: 12, x: 3423, y: 1763 })).toBe(19078479);
  });

  it('has blocks that lie within their file', () => {
    expect(ancestor({ z: BLOCK_LEVEL, x: HERE.x * 4 + 3, y: HERE.y * 4 }, 2)).toEqual(HERE);
  });
});

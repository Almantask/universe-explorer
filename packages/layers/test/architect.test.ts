import { describe, expect, it } from 'vitest';
import { packTile, regionAt, type Plan } from '../src';
import { design, FRONT, heightOn, type Design, type RoofReading } from '../src/architect';
import { shapeBlock } from '../src/buildingShapes';
import { placeBlock } from '../src/buildings';
import { realPlans, readTile } from './support';

const VILNIUS = { latitude: 54.68, longitude: 25.28 };
const CAIRO = { latitude: 30.05, longitude: 31.25 };

const house = (changes: Partial<Plan> = {}): Plan => ({
  raised: 0, name: '', seed: 7, family: 7, kind: 'house', floors: 0, eaves: 0, height: 8, piece: false, owned: true, estimated: false, counted: false,
  roof: { shape: '', height: 0, towards: null, across: null, colour: null, material: '' }, wall: { colour: null, material: '' },
  // Twelve metres from east to west and eight from north to south, y pointing south.
  rings: [Float32Array.from([0, 0, 12, 0, 12, -8, 0, -8])], sides: new Uint8Array(4), ...changes,
});
const many = (site: typeof VILNIUS, changes: Partial<Plan> = {}, reading: RoofReading | null = null): Design[] =>
  Array.from({ length: 200 }, (_, n) => design(house({ seed: n * 7919, family: n * 7919, ...changes }), 1, site, reading));
const share = (designs: Design[], test: (design: Design) => boolean) => designs.filter(test).length / designs.length;

describe('what a building looks like', () => {
  it('is always the same for one building, and different for others', () => {
    expect(design(house(), 1, VILNIUS)).toEqual(design(house(), 1, VILNIUS));
    const street = many(VILNIUS);
    expect(new Set(street.map(({ wall }) => wall.colour)).size).toBeGreaterThan(60);
    expect(new Set(street.map(({ roofLook }) => roofLook.colour)).size).toBeGreaterThan(4);
    expect(new Set(street.map(({ known }) => known.shape)).size).toBeGreaterThan(2);
  });

  it('follows the map before anything else', () => {
    const mapped = design(house({ roof: { ...house().roof, shape: 'hipped', height: 2.5, colour: 0x123456 }, wall: { colour: 0xabcdef, material: 'brick' } }), 1, CAIRO, { pitched: -9, ridge: null });
    expect(mapped.known).toEqual({ shape: 'hipped', from: 'map' });
    expect(mapped.roof!.peak[2]).toBeCloseTo(2.5, 6);
    expect(mapped.eaves).toBeCloseTo(5.5, 6);
    expect(mapped.wall).toEqual({ colour: 0xabcdef, material: 'brick' });
    expect(mapped.roofLook.colour).toBe(0x123456);
  });

  it('follows the photo next: whether the roof slopes, and which way its ridge runs', () => {
    expect(design(house(), 1, VILNIUS, { pitched: -4, ridge: null }).known).toEqual({ shape: 'flat', from: 'photo' });
    const across = design(house({ kind: 'farm' }), 1, VILNIUS, { pitched: 2, ridge: Math.PI / 2 });
    expect(across.known).toEqual({ shape: 'gabled', from: 'photo' });
    // The ridge runs from north to south, so the gables are at those ends.
    expect(across.roof!.gables.map(({ side }) => across.sides[side]!).every(({ ay, by }) => Math.abs(ay - by) < 1e-6)).toBe(true);
    const along = design(house({ kind: 'farm' }), 1, VILNIUS, { pitched: 2, ridge: 0 });
    expect(along.roof!.gables.map(({ side }) => along.sides[side]!).every(({ ax, bx }) => Math.abs(ax - bx) < 1e-6)).toBe(true);
  });

  it('is what is usual in that part of the world for the rest', () => {
    expect([[52.4, 4.9], [54.9, 23.9], [28.65, 77.2], [35.7, 139.7], [40.7, -74], [-33.9, 151.2]].map(([latitude, longitude]) => regionAt({ latitude: latitude!, longitude: longitude! }).name)).toEqual(['lowlands', 'baltic', 'south asia', 'japan', 'north america', 'oceania']);
    expect(share(many(VILNIUS), ({ roof }) => roof !== null)).toBeGreaterThan(0.85);
    expect(share(many(CAIRO), ({ roof }) => roof !== null)).toBeLessThan(0.1);
    expect(many(VILNIUS).every(({ known }) => known.from === 'guess')).toBe(true);
  });

  it('has as many floors as fit, or as the map says, below the roof', () => {
    for (const made of [...many(VILNIUS), ...many(VILNIUS, { kind: 'flats', height: 24, floors: 0 })]) {
      expect(made.storey * made.floors).toBeLessThan(made.eaves);
      expect(made.storey).toBeGreaterThan(2.1);
      expect(made.eaves + (made.roof?.peak[2] ?? made.parapet)).toBeCloseTo(made.eaves > 12 ? 24 : 8, 1);
    }
    expect(design(house({ kind: 'flats', height: 24, floors: 7 }), 1, CAIRO).floors).toBe(7);
  });

  it('puts chimneys on the roof and not in the air', () => {
    const smoking = many(VILNIUS).filter(({ chimneys }) => chimneys.length > 0);
    expect(smoking.length).toBeGreaterThan(50);
    for (const { chimneys, roof, eaves } of smoking) {
      for (const [x, y, foot, top] of chimneys) {
        const roofed = eaves + heightOn(roof!, x, y)!;
        expect(foot).toBeLessThan(roofed);
        expect(top).toBeGreaterThan(roofed);
      }
    }
  });
});

describe('a whole block', () => {
  it('gives a building the same roof in every block that shows a part of it', () => {
    const blocks = packTile(readTile('9342-5207'), { z: 14, x: 9342, y: 5207 });
    const roofs = new Map<string, string>();
    let twice = 0;
    for (const packed of blocks) {
      const { buildings, metres } = placeBlock(packed, () => 100);
      const { known, solid } = shapeBlock({ ...packed, bases: buildings.map(({ base }) => base), feet: buildings.map(({ foot }) => foot), readings: new Map() });
      packed.plans.forEach((plan, n) => {
        if (plan.piece) return;
        // Where it is on the map, to within a few centimetres.
        const key = [packed.tile.x * packed.size + plan.rings[0]![0]!, packed.tile.y * packed.size + plan.rings[0]![1]!, plan.seed].join();
        const roof = `${known[n]!.shape} ${solid.tops[n]!.toFixed(2)}`;
        if (roofs.has(key)) twice++;
        expect(roofs.get(key) ?? roof).toBe(roof);
        roofs.set(key, roof);
        expect(metres).toBeGreaterThan(300);
      });
    }
    expect(twice).toBeGreaterThan(50);
  });

  it('draws more from close by than from afar, all of it around its middle', () => {
    const packed = packTile(readTile('9342-5207'), { z: 14, x: 9342, y: 5207 }).sort((a, b) => b.plans.length - a.plans.length)[0]!;
    const { buildings } = placeBlock(packed, () => 100);
    const { walls, roofs, reach } = shapeBlock({ ...packed, bases: buildings.map(({ base }) => base), feet: buildings.map(({ foot }) => foot), readings: new Map() });
    expect(walls.main).toBeGreaterThan(1000);
    expect(walls.index.length).toBeGreaterThan(walls.main * 1.5);
    for (const { position, index } of [walls, roofs]) {
      expect(position.every(Number.isFinite)).toBe(true);
      expect(Array.from(index).every((corner) => corner < position.length / 3)).toBe(true);
      for (let i = 0; i < position.length; i += 3) expect(Math.hypot(position[i]!, position[i + 1]!, position[i + 2]!)).toBeLessThan(reach + 0.01);
    }
    const kinds = new Set(Array.from({ length: walls.style.length / 4 }, (_, i) => walls.style[i * 4]!));
    for (const front of ['blank', 'house', 'flats'] as const) expect(kinds.has(FRONT[front]), front).toBe(true);
    // Each cell draws only corners that the whole block has, and together they draw all of its own roofs.
    const own = new Set(roofs.pieces.flatMap((piece) => [...piece]));
    expect(own.size).toBeGreaterThan(roofs.place.length / 2 / 2);
    expect(realPlans('9342-5207').length).toBeGreaterThan(1000);
  });
});

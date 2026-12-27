import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ICRS_TO_GALACTIC, SUN_IN_GALAXY } from '@universe/engine';
import { seededRandom } from '../../../apps/web/src/placeholder/clouds';
import { directionOfPixel, pixelOfDirection, StarNode, Stars, unpackNumbers, unpackStars, type DeepStars } from '../src';
import { moreStars, readIds, readStarList } from './support';

let deep: DeepStars;
let nodes: StarNode[];
beforeAll(async () => {
  deep = await moreStars();
  nodes = [...StarNode.tree(deep.index, 'd').byKey.values()].filter(({ count }) => count > 0);
});

async function load(node: StarNode): Promise<StarNode> {
  node.words ??= new Uint32Array(await deep.tile(node.key, AbortSignal.timeout(10_000)));
  return node;
}

/** Some tiles, spread evenly over all of them. */
const some = (many: number) => nodes.filter((_, i) => i % Math.ceil(nodes.length / many) === 0);
const pixelIn = (number: bigint) => Number(number >> 35n);

describe('the fifty million stars after the brightest', () => {
  it('are all there, brightest first, each inside its own cube', async () => {
    const total = nodes.reduce((sum, { count }) => sum + count, 0);
    expect(total).toBeGreaterThan(49.9e6);
    expect(total).toBe(deep.index.nodes.d![1]);
    for (const node of some(150)) {
      await load(node);
      expect(node.words!.length, node.key).toBe(node.count * 3);
      let last = -Infinity;
      for (let i = 0; i < node.count; i++) {
        const magnitude = node.magnitude(i);
        if (magnitude < last) expect.fail(`${node.key}: star ${i} is brighter than the one before`);
        last = magnitude;
      }
      expect(node.magnitude(0), node.key).toBeGreaterThanOrEqual(node.brightest - 0.02);
      for (const i of [0, node.count >> 1, node.count - 1]) {
        expect(node.distanceTo(node.position(i)), node.key).toBe(0);
        expect(node.words![i * 3 + 1]! >>> 21).toBeLessThan(2048);
        expect(node.words![i * 3 + 2]! >>> 21, 'nothing where the app keeps the dust').toBeLessThan(2);
      }
    }
  });

  it('have numbers that say where they are, and that no other star has', async () => {
    const seen = new Set<bigint>();
    let [stars, beside] = [0, 0];
    const toGalaxy = ICRS_TO_GALACTIC;
    for (const node of some(60)) {
      await load(node);
      const numbers = new BigInt64Array(await deep.ids(node.key));
      expect(numbers.length).toBe(node.count);
      for (let i = 0; i < node.count; i++) seen.add(numbers[i]!);
      stars += node.count;
      for (let i = 0; i < node.count; i += 97) {
        const gap = directionOfPixel(12, pixelIn(numbers[i]!)).applyQuaternion(toGalaxy).angleTo(node.position(i));
        // Pixels are 51 arcseconds wide. The few stars that rush past us have left theirs since.
        if (gap > (60 / 3600 / 180) * Math.PI) beside++;
      }
    }
    expect(seen.size).toBe(stars);
    expect(beside / (stars / 97)).toBeLessThan(0.002);
  });

  it('are not among the ten million that the app has already', async () => {
    const { nodes: listed } = JSON.parse(new TextDecoder().decode(readStarList('index.json'))) as { nodes: Record<string, number[]> };
    const known = new Set<bigint>();
    for (const [key, [count]] of Object.entries(listed)) if (count) for (const number of new BigInt64Array(readIds(key))) if (number % 101n === 0n) known.add(number);
    expect(known.size).toBeGreaterThan(5e4);
    for (const node of some(120)) for (const number of new BigInt64Array(await deep.ids(node.key))) if (known.has(number)) expect.fail(`${number} is there twice`);
  });

  it('are not among those that the app has from Hipparcos either, which have no Gaia number', async () => {
    const { epoch, corner, size, nodes: listed } = JSON.parse(new TextDecoder().decode(readStarList('index.json'))) as DeepStars['index'];
    const sun = new Vector3();
    const apparent = (magnitude: number, parsecs: number) => magnitude + 5 * Math.log10(parsecs / 10);
    // By the piece of sky they are in, 14 arcminutes wide.
    const old = new Map<number, { towards: Vector3; bright: number }[]>();
    let many = 0;
    for (const node of StarNode.tree({ epoch, corner, size, nodes: listed }).byKey.values()) {
      if (node.count === 0 || node.key.startsWith('x')) continue;
      node.words = new Uint32Array(readStarList(`${node.key}.bin`));
      for (let i = 0; i < node.count; i++) {
        if (node.words[i * 3 + 2]! >>> 21 !== 1) continue;
        const towards = node.position(i);
        const bright = apparent(node.magnitude(i), towards.length());
        const pixel = pixelOfDirection(8, towards.normalize());
        old.set(pixel, [...(old.get(pixel) ?? []), { towards, bright }]);
        many++;
      }
    }
    expect(many).toBeGreaterThan(9000);
    let beside = 0;
    const faintest = 11;
    for (const node of nodes) {
      const near = Math.max(node.distanceTo(sun), 1);
      if (apparent(node.brightest, near) > faintest) continue;
      await load(node);
      for (let i = 0; i < node.count && apparent(node.magnitude(i), near) < faintest; i++) {
        const towards = node.position(i);
        const bright = apparent(node.magnitude(i), towards.length());
        if (bright > faintest) continue;
        const found = old.get(pixelOfDirection(8, towards.normalize()))?.some((star) => Math.abs(star.bright - bright) < 1 && star.towards.angleTo(towards) < (15 / 3600 / 180) * Math.PI);
        if (found) beside++;
      }
    }
    console.info(`${beside} new stars beside the ${many} of Hipparcos`);
    // Some are half of a pair of like stars, and Hipparcos saw the other half or both as one.
    expect(beside / many).toBeLessThan(0.08);
  });

  it('fill the space around the Sun as evenly as stars do, without the false ones', async () => {
    const { nodes: listed } = JSON.parse(new TextDecoder().decode(readStarList('index.json'))) as { nodes: Record<string, number[]> };
    // How many stars lie within so many parsecs, and how many of them in each eighth of the sky.
    const reach = 100;
    const inEighth = new Array<number>(8).fill(0);
    let [within, beside] = [0, 0];
    const at = new Vector3();
    const sun = new Vector3();
    const count = (node: StarNode) => {
      for (let i = 0; i < node.count; i++) {
        const parsecs = node.position(i, at).length();
        if (parsecs > reach) continue;
        within++;
        if (parsecs < 25) beside++;
        inEighth[(at.x > 0 ? 1 : 0) + (at.y > 0 ? 2 : 0) + (at.z > 0 ? 4 : 0)]!++;
      }
    };
    for (const node of nodes) if (node.distanceTo(sun) < reach) count(await load(node));
    const { epoch, corner, size } = deep.index;
    for (const node of StarNode.tree({ epoch, corner, size, nodes: listed as DeepStars['index']['nodes'] }).byKey.values()) {
      if (node.count === 0 || node.key.startsWith('x') || node.distanceTo(sun) > reach) continue;
      node.words = new Uint32Array(readStarList(`${node.key}.bin`));
      count(node);
    }
    console.info(`${beside} stars within 25 parsecs and ${within} within ${reach}; in each eighth of the sky ${inEighth.join(', ')}`);
    // The Gaia Catalogue of Nearby Stars has 331,312, some of them too faint for a distance as certain as asked for here.
    expect(within).toBeGreaterThan(265_000);
    expect(within).toBeLessThan(335_000);
    // And the Fifth Catalogue of Nearby Stars has 5,931 stars and brown dwarfs.
    expect(beside).toBeGreaterThan(5000);
    expect(beside).toBeLessThan(6000);
    // False ones would crowd towards the middle of the galaxy.
    expect(Math.max(...inEighth) / Math.min(...inEighth)).toBeLessThan(1.25);
  });

  it('can be found by number without reading much', async () => {
    const random = seededRandom(11);
    let bytes = 0;
    const counted = await moreStars((some) => (bytes += some));
    const none = { epoch: 2027, corner: deep.index.corner, size: deep.index.size, nodes: { r: [0, 0, 99] as [number, number, number] } };
    const stars = new Stars(
      { index: async () => none, names: async () => ({ stars: [], figures: {} }), tile: async () => new ArrayBuffer(0), ids: async () => new ArrayBuffer(0), deep: async () => counted },
      SUN_IN_GALAXY,
    );
    await stars.load();
    await stars.deepen();
    const costs: number[] = [];
    for (let i = 0; i < 25; i++) {
      const node = nodes[Math.floor(random() * nodes.length)]!;
      const index = Math.floor(random() * node.count);
      const number = new BigInt64Array(await deep.ids(node.key))[index]!;
      bytes = 0;
      expect(await stars.withGaiaNumber(number), `Gaia ${number}`).toEqual({ key: node.key, index });
      costs.push(bytes / 1e6);
    }
    costs.sort((a, b) => a - b);
    console.info(`megabytes read: middle ${costs[costs.length >> 1]!.toFixed(1)}, most ${costs.at(-1)!.toFixed(1)}`);
    expect(costs.at(-1)).toBeLessThan(12);
  });
});

describe('the small form of a tile', () => {
  it('is refused when it was cut short, or is not one', async () => {
    const node = nodes.find(({ count }) => count > 2000)!;
    const file = readStarList(`../stars-more/${node.key}.bin`);
    expect(() => unpackStars(file, node.count)).not.toThrow();
    expect(() => unpackStars(file.slice(0, file.byteLength / 2), node.count)).toThrow();
    expect(() => unpackStars(file, node.count + 1)).toThrow('does not hold');
    const numbers = readStarList(`../stars-more/ids/${node.key}.bin`);
    await load(node);
    expect(() => unpackNumbers(numbers.slice(0, 100), node.count, (i, out) => node.position(i, out))).toThrow();
  });
});

it('finds the pixel of the sky that a direction lies in', () => {
  const random = seededRandom(3);
  for (const level of [0, 1, 5, 12]) {
    for (let i = 0; i < 4000; i++) {
      const pixel = Math.floor(random() * 12 * 4 ** level);
      const middle = directionOfPixel(level, pixel);
      if (pixelOfDirection(level, middle) !== pixel) expect.fail(`level ${level}, pixel ${pixel}`);
    }
  }
  // Where Gaia saw Proxima Centauri, whose number it made from that.
  const [ra, dec] = [217.3934657, -62.6761821].map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const seen = new Vector3(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));
  expect(pixelOfDirection(12, seen)).toBe(pixelIn(5853498713190525696n));
});

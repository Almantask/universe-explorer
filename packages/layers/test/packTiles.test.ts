import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bitsNeeded, packGalaxies, packGalaxyFolder, packNumbers, packStarFolder, packStars, type Folder } from '../src/packTiles';
import { Bits, unpackGalaxies } from '../src/unpacking';
import { GalaxyNode, smallStars, StarNode, unpackNumbers, unpackStars, type GalaxySource, type StarIndex } from '../src';
import { readGalaxies, readStarList } from './support';

const parse = <T>(bytes: ArrayBuffer): T => JSON.parse(new TextDecoder().decode(bytes)) as T;
const ARCMINUTE = Math.PI / 180 / 60;

/** Packs some tiles of a folder. Files it writes are kept apart, and read from there from then on. */
function packed(read: (name: string) => ArrayBuffer, wanted: (key: string, i: number) => boolean, pack: (folder: Folder) => void): (name: string) => ArrayBuffer {
  const files = new Map<string, ArrayBuffer>();
  const index = parse<StarIndex>(read('index.json'));
  index.nodes = Object.fromEntries(Object.entries(index.nodes).filter(([key], i) => wanted(key, i)));
  files.set('index.json', new TextEncoder().encode(JSON.stringify(index)).buffer);
  pack({ read: (name) => files.get(name) ?? read(name), write: (name, content) => files.set(name, content.slice().buffer as ArrayBuffer) });
  return (name) => files.get(name)!;
}

/** How far apart two places look from the Sun, in arcminutes. */
const apart = (a: Vector3, b: Vector3) => a.distanceTo(b) / a.length() / ARCMINUTE;

it('packs the brightest stars without changing them, apart from the last digits of their places', async () => {
  const read = packed(readStarList, (key, i) => key.length < 3 || i % 20 === 0, packStarFolder);
  const wanted = parse<StarIndex>(read('index.json')).nodes;
  // The whole index, because a cube is found through the larger ones around it.
  const source = await smallStars(async (name) => (name === 'index.json' ? readStarList(name) : read(name)), 'r');
  let [stars, hipparcos, bytes, worst] = [0, 0, 0, 0];
  for (const [key, node] of StarNode.tree(parse<StarIndex>(readStarList('index.json'))).byKey) {
    if (!(key in wanted) || node.count === 0) continue;
    node.words = new Uint32Array(readStarList(`${key}.bin`));
    const again = Object.assign(Object.create(node) as StarNode, { words: new Uint32Array(await source.tile(key, AbortSignal.timeout(1000))) });
    // Each stays in its place, because lists of names and of Hipparcos numbers point there.
    for (let i = 0; i < node.words.length; i++) if (again.words![i]! >>> 21 !== node.words[i]! >>> 21) expect.fail(`${key}: star ${Math.floor(i / 3)} looks different`);
    for (let i = 0; i < node.count; i++) worst = Math.max(worst, apart(node.position(i), again.position(i)));
    expect(Buffer.compare(Buffer.from(await source.ids(key)), Buffer.from(readStarList(`ids/${key}.bin`))), key).toBe(0);
    for (let i = 2; i < node.words.length; i += 3) hipparcos += node.words[i]! >>> 21;
    stars += node.count;
    bytes += read(`${key}.bin`).byteLength + read(`ids/${key}.bin`).byteLength;
  }
  console.info(`${stars} stars, ${(bytes / stars).toFixed(2)} bytes each instead of 20, moved by at most ${worst.toFixed(4)} arcminutes`);
  // Enough of them to notice if their mark got lost.
  expect(hipparcos).toBeGreaterThan(100);
  expect(worst).toBeLessThan(0.026);
  expect(bytes / stars).toBeLessThan(10);
});

it('packs galaxies without changing them, apart from the last digits of their places', () => {
  const read = packed(readGalaxies, (key, i) => key.length < 3 || i % 20 === 0, packGalaxyFolder);
  type Index = Awaited<ReturnType<GalaxySource['index']>>;
  const wanted = parse<Index>(read('index.json')).nodes;
  let [galaxies, bytes, worst] = [0, 0, 0];
  for (const [key, node] of GalaxyNode.tree(parse<Index>(readGalaxies('index.json'))).byKey) {
    if (!(key in wanted) || node.count === 0) continue;
    node.words = new Uint32Array(readGalaxies(`${key}.bin`));
    const again = Object.assign(Object.create(node) as GalaxyNode, { words: unpackGalaxies(read(`${key}.bin`)) });
    expect(again.words!.length, key).toBe(node.words.length);
    for (let i = 0; i < node.words.length; i++) if (again.words![i]! >>> 21 !== node.words[i]! >>> 21) expect.fail(`${key}: galaxy ${Math.floor(i / 3)} looks different`);
    for (let i = 0; i < node.count; i++) worst = Math.max(worst, apart(node.position(i), again.position(i)));
    galaxies += node.count;
    bytes += read(`${key}.bin`).byteLength;
  }
  console.info(`${galaxies} galaxies, ${(bytes / galaxies).toFixed(2)} bytes each instead of 12, moved by at most ${worst.toFixed(4)} arcminutes`);
  expect(worst).toBeLessThan(0.11);
  expect(bytes / galaxies).toBeLessThan(8.5);
});

it('writes the same as pipeline/star_packing.py', () => {
  const { nodes } = parse<StarIndex>(readStarList('../stars-more/index.json'));
  const tree = StarNode.tree(parse<StarIndex>(readStarList('../stars-more/index.json')), 'd').byKey;
  const keys = Object.keys(nodes).filter((key, i) => nodes[key]![0] > 0 && (i % 100 === 0 || key.length < 4));
  for (const key of keys) {
    const file = readStarList(`../stars-more/${key}.bin`);
    const node = tree.get(key)!;
    node.words = unpackStars(file, node.count);
    const place = (i: number, out: Vector3) => node.position(i, out);
    expect(Buffer.compare(packStars(node.words, bitsNeeded(node, 0.4), false), Buffer.from(file)), key).toBe(0);
    const numbers = readStarList(`../stars-more/ids/${key}.bin`);
    expect(Buffer.compare(packNumbers(new BigInt64Array(unpackNumbers(numbers, node.count, place)), place), Buffer.from(numbers)), key).toBe(0);
  }
  expect(keys.length).toBeGreaterThan(80);
});

it('packs a single galaxy, and reads long rows of ones', () => {
  const one = Uint32Array.of(5, 2047 * 2 ** 21 + 9, 13 * 2 ** 21 + 2 ** 21 - 1);
  expect(unpackGalaxies(packGalaxies(one, 21).buffer)).toEqual(one);
  // A code of 24 ones is followed by the number itself, here 32 more.
  expect(new Bits(new Uint8Array(7).fill(255).buffer).rice(5)).toBe(2 ** 32 - 1);
});

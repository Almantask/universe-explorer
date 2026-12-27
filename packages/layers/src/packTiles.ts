import { Vector3 } from 'three';
import { TileNode, type TreeIndex } from './octree';
import { acrossTheSky, LOST, ODD, pixelsAround, ROOM, type Place } from './starNumbers';
import { COARSE, ESCAPE, FINE, fold, LOOK_BITS, PLACE_BITS, placeK, unpackStars } from './unpacking';

/*
 * Makes the small form of tiles. The site is built with it: the repository keeps the ten
 * million brightest stars and the galaxies as the pipeline made them, and the published
 * copy holds them in less than half the room. The app only ever reads this form there.
 *
 * Stars are laid out as pipeline/star_packing.py describes. That makes the tiles of the
 * fainter stars, and a test checks that both write the same.
 *
 * A tile of galaxies keeps their order, and is a row of bits, the lowest bit of each byte first:
 *
 *   15   how many there are
 *   6    bits of each coordinate, b
 *   b    x, y and z of the first galaxy, then of the second, and so on
 *   11   how many looks there are that several galaxies share
 *   25   each of those looks: 11 bits for the size, 11 for the colour, 3 for where it comes from
 *   11   which number stands for all others
 *   4    k for what follows
 *   11   the middle size of all others, and 4 bits with the k for their sizes
 *   -    for each galaxy: its look in that list as a Rice code with k. The others have their
 *        size as a Rice code of how far it is from the middle one: 0, -1, 1, -2, 2 and so on,
 *        11 bits for the colour and 3 for where it comes from. Then all have 8 bits for the
 *        way their axis points
 */

const PLACE = 2 ** PLACE_BITS - 1;

/** Seen from the Sun, packing may move a star or a galaxy by this many arcminutes more than the pipeline did: a quarter of that, and as much. */
const STAR_SHIFT = 0.025;
const GALAXY_SHIFT = 0.1;
/** A look is worth listing if so many galaxies have it. */
const SHARED = 4;

/** Collects numbers of up to 32 bits, the lowest bit first. */
class Row {
  private bytes = new Uint8Array(2 ** 16);
  private at = 0;

  add(value: number, width: number): void {
    if (width > 24) {
      this.add(value % 2 ** 24, 24);
      this.add(Math.floor(value / 2 ** 24), width - 24);
      return;
    }
    if (this.at + 32 > this.bytes.length * 8) {
      const longer = new Uint8Array(this.bytes.length * 2);
      longer.set(this.bytes);
      this.bytes = longer;
    }
    let byte = this.at >>> 3;
    for (let rest = value << (this.at & 7); rest !== 0; rest >>>= 8) this.bytes[byte++]! |= rest;
    this.at += width;
  }

  rice(value: number, k: number): void {
    const ones = value >>> k;
    if (ones >= ESCAPE) {
      this.add(2 ** ESCAPE - 1, ESCAPE);
      this.add(value, 32);
    } else {
      this.add((1 << ones) - 1, ones + 1);
      this.add(value - (ones << k), k);
    }
  }

  golomb(value: number, k: number): void {
    const whole = value + 2 ** k;
    const ones = 31 - Math.clz32(whole) - k;
    if (ones >= ESCAPE) throw new Error(`${value} is too large for a Golomb code`);
    this.add(2 ** ones - 1, ones + 1);
    this.add(whole - 2 ** (ones + k), ones + k);
  }

  finish(): Uint8Array<ArrayBuffer> {
    return this.bytes.slice(0, Math.ceil(this.at / 8));
  }
}

const riceLength = (value: number, k: number) => {
  const ones = value >>> k;
  return ones >= ESCAPE ? ESCAPE + 32 : ones + 1 + k;
};
const golombLength = (value: number, k: number) => 2 * (31 - Math.clz32(value + (1 << k))) - k + 1;

/** The k that makes the shortest codes. */
function bestK(values: ArrayLike<number>, length: (value: number, k: number) => number): number {
  // Counted first, because most values come up often.
  const often = new Map<number, number>();
  for (let i = 0; i < values.length; i++) often.set(values[i]!, (often.get(values[i]!) ?? 0) + 1);
  let [best, least] = [0, Infinity];
  for (let k = 0; k < 16; k++) {
    let sum = 0;
    for (const [value, times] of often) sum += length(value, k) * times;
    if (sum < least) [best, least] = [k, sum];
  }
  return best;
}

/** How fine the steps of a cube have to be for nothing in it to move by more than so many arcminutes, as seen from the Sun. */
export function bitsNeeded({ corner, size }: TileNode, arcminutes: number): number {
  const closest = Math.hypot(...corner.toArray().map((from) => Math.max(from, -from - size, 0)));
  if (closest === 0) return PLACE_BITS;
  const shift = (arcminutes / 60 / 180) * Math.PI;
  return Math.min(PLACE_BITS, Math.max(8, Math.ceil(Math.log2(((Math.sqrt(3) / 2) * size) / closest / shift))));
}

/**
 * The stars of a tile from their 12 bytes each. They have to be sorted by brightness. If the
 * tile is `fine`, they keep their order, brightness and temperature. Otherwise they have to be
 * sorted by x too, as after `unpackStars`, and are rounded more.
 */
export function packStars(words: Uint32Array, bits: number, fine: boolean): Uint8Array<ArrayBuffer> {
  const [magnitudeSteps, heats] = fine ? FINE : COARSE;
  const count = words.length / 3;
  const place = (star: number, axis: number) => (words[star * 3 + axis]! & PLACE) >>> (PLACE_BITS - bits);
  const magnitudes = Uint16Array.from({ length: count }, (_, i) => Math.floor(((words[i * 3]! >>> PLACE_BITS) * magnitudeSteps) / 64));
  if (magnitudes.some((magnitude, i) => i > 0 && magnitude < magnitudes[i - 1]!)) throw new Error('Stars that are not sorted by brightness');
  const heatOf = Uint16Array.from(magnitudes, (_, star) => Math.round(((words[star * 3 + 1]! >>> PLACE_BITS) / 2047) * heats));
  const first = magnitudes[0]!;
  const counts = new Uint32Array(magnitudes[count - 1]! - first + 1);
  for (const magnitude of magnitudes) counts[magnitude - first]!++;

  const row = new Row();
  row.add(fine ? 1 : 0, 1);
  row.add(bits, 6);
  row.add(first, 11);
  row.add(counts.length, 11);
  const countK = bestK(counts, riceLength);
  row.add(countK, 4);
  for (const some of counts) row.rice(some, countK);
  const middle = heatOf.slice().sort()[count >> 1]!;
  const folded = Uint32Array.from(heatOf, (heat) => fold(heat - middle));
  const heatK = bestK(folded, riceLength);
  row.add(heatK, 4);
  row.add(middle, 11);
  let star = 0;
  for (const some of counts) {
    const k = placeK(bits, some);
    for (let i = 0, last = 0; i < some; i++) {
      const x = place(star++, 0);
      if (fine) row.add(x, bits);
      else row.rice(x - last, k);
      last = x;
    }
  }
  for (const axis of [1, 2]) for (let i = 0; i < count; i++) row.add(place(i, axis), bits);
  for (const heat of folded) row.rice(heat, heatK);
  const hipparcos = [...magnitudes.keys()].filter((i) => words[i * 3 + 2]! >>> PLACE_BITS === 1);
  row.rice(hipparcos.length, 0);
  for (const i of hipparcos) row.add(i, 15);
  return row.finish();
}

/** The numbers of a tile. `place` has to say where its stars are once they have been packed. */
export function packNumbers(numbers: BigInt64Array, place: Place): Uint8Array<ArrayBuffer> {
  const halves = new Uint32Array(numbers.buffer, numbers.byteOffset, numbers.length * 2);
  const around = pixelsAround(place);
  const [low, high] = [(i: number) => halves[i * 2]!, (i: number) => halves[i * 2 + 1]!];
  const odd = (i: number) => low(i) % 128 !== 0 || high(i) === 0;
  const pixelOf = (i: number) => Math.floor(high(i) / 8);
  const ranks = Uint8Array.from(numbers, (_, i) => {
    if (odd(i)) return ODD;
    let rank = 0;
    while (rank < LOST && around(i, rank) !== pixelOf(i)) rank++;
    return rank;
  });
  const stars = [...ranks.keys()].filter((i) => ranks[i] !== ODD);
  const few = stars.every((i) => high(i) % 8 < 2);
  let [last, before] = [0, 0];
  const steps: [number, number][] = [];
  for (const star of acrossTheSky(stars.map((i) => pixelOf(i) * ROOM + i))) {
    const run = low(star) / 128;
    const [near, far] = [fold(run - last), fold(run - before)];
    steps.push(far < near ? [1, far] : [0, near]);
    [last, before] = [run, last];
  }
  const k = bestK(steps.map(([, step]) => step), golombLength);

  const row = new Row();
  row.add(few ? 1 : 0, 1);
  row.add(k, 4);
  ranks.forEach((rank, i) => {
    row.rice(rank, 0);
    if (rank === ODD) {
      row.add(low(i), 32);
      row.add(high(i), 32);
      return;
    }
    if (rank === LOST) row.add(pixelOf(i), 28);
    row.add(high(i) % 8, few ? 1 : 3);
  });
  for (const [from, step] of steps) {
    row.add(from, 1);
    row.golomb(step, k);
  }
  return row.finish();
}

/** The galaxies of a tile from their 12 bytes each, in the same order. */
export function packGalaxies(words: Uint32Array, bits: number): Uint8Array<ArrayBuffer> {
  const row = new Row();
  row.add(words.length / 3, 15);
  row.add(bits, 6);
  for (const word of words) row.add((word & PLACE) >>> (PLACE_BITS - bits), bits);
  const extra = (i: number) => words[i]! >>> PLACE_BITS;
  const lookOf = Array.from({ length: words.length / 3 }, (_, i) => extra(i * 3) + extra(i * 3 + 1) * 2 ** 11 + (extra(i * 3 + 2) % 8) * 2 ** 22);
  const often = new Map<number, number>();
  for (const look of lookOf) often.set(look, (often.get(look) ?? 0) + 1);
  const shared = [...often].filter(([, times]) => times >= SHARED).sort(([, a], [, b]) => b - a).slice(0, 2000);
  const alone = lookOf.length - shared.reduce((sum, [, times]) => sum + times, 0);
  // The most common first, with all others together where they belong.
  const others = shared.filter(([, times]) => times > alone).length;
  const rank = new Map(shared.map(([look], i) => [look, i < others ? i : i + 1]));
  const ranks = lookOf.map((look) => rank.get(look) ?? others);
  const sizes = lookOf.filter((look) => !rank.has(look)).map((look) => look % 2 ** 11).sort((a, b) => a - b);
  const middle = sizes[sizes.length >> 1] ?? 0;
  const [k, sizeK] = [bestK(ranks, riceLength), bestK(sizes.map((size) => fold(size - middle)), riceLength)];
  row.add(shared.length, 11);
  for (const [look] of shared) row.add(look, LOOK_BITS);
  row.add(others, 11);
  row.add(k, 4);
  row.add(middle, 11);
  row.add(sizeK, 4);
  lookOf.forEach((look, i) => {
    row.rice(ranks[i]!, k);
    if (ranks[i] === others) {
      row.rice(fold((look % 2 ** 11) - middle), sizeK);
      row.add(look >>> 11, LOOK_BITS - 11);
    }
    row.add(extra(i * 3 + 2) >>> 3, 8);
  });
  return row.finish();
}

/** A folder of files, to be packed where they are. */
export interface Folder {
  read(name: string): ArrayBuffer;
  write(name: string, content: Uint8Array): void;
}

const json = (folder: Folder, name: string) => JSON.parse(new TextDecoder().decode(folder.read(name)));

/** Goes through the tiles of all octrees in a folder. */
function* tilesOf(folder: Folder): Generator<TileNode> {
  const { corner, size, nodes } = json(folder, 'index.json') as TreeIndex;
  for (const [key, [count]] of Object.entries(nodes)) {
    if (count === 0) continue;
    const at = new Vector3().fromArray(corner);
    let side = size;
    for (const digit of key.slice(1)) {
      side /= 2;
      const i = Number(digit);
      at.add(new Vector3(i & 1, (i >> 1) & 1, (i >> 2) & 1).multiplyScalar(side));
    }
    const node = new TileNode(key, at, side, { corner, size, nodes });
    node.words = new Uint32Array(folder.read(`${key}.bin`));
    yield node;
  }
}

/** Packs what pipeline/stars.py and pipeline/exoplanets.py made. Everything stays in its place, because lists of names and numbers point there. */
export function packStarFolder(folder: Folder): void {
  for (const node of tilesOf(folder)) {
    const tile = packStars(node.words!, bitsNeeded(node, STAR_SHIFT), true);
    const numbers = new BigInt64Array(folder.read(`ids/${node.key}.bin`));
    node.words = unpackStars(tile.buffer, node.count);
    folder.write(`${node.key}.bin`, tile);
    folder.write(`ids/${node.key}.bin`, packNumbers(numbers, (i, out) => node.position(i, out)));
  }
}

/** Packs what pipeline/galaxies.py made. */
export function packGalaxyFolder(folder: Folder): void {
  for (const node of tilesOf(folder)) folder.write(`${node.key}.bin`, packGalaxies(node.words!, bitsNeeded(node, GALAXY_SHIFT)));
}

/*
 * The small form of tiles, which takes about 6 bytes a star with its catalogue number
 * instead of 20, and 7 bytes a galaxy instead of 12. How stars are laid out, and why that
 * loses nothing worth having, is written in pipeline/star_packing.py, and for galaxies in
 * packTiles.ts. Both are turned back here into the 12 bytes that are drawn.
 */

/** Bits of each coordinate in the 12 bytes: STEPS of octree.ts, which is not used here so that the worker does without the rest of it. */
export const PLACE_BITS = 21;
/** Steps a magnitude and of temperature, for the brightest stars and for the others. */
export const FINE = [64, 2047] as const;
export const COARSE = [16, 255] as const;
/** A code with this many ones is followed by the whole number. */
export const ESCAPE = 24;
/** Bits for the size, the colour and the kind of a galaxy, and how many of them make one number. */
export const LOOK_BITS = 11 + 11 + 3;

/** Reads numbers of up to 32 bits from a row of them, the lowest bit of each byte first. */
export class Bits {
  /** With a few zeros after the end, so that there are always four bytes to look at. */
  private readonly bytes: Uint8Array;
  private readonly end: number;
  /** The next bit to read. */
  private at = 0;

  constructor(buffer: ArrayBuffer) {
    this.end = buffer.byteLength * 8;
    this.bytes = new Uint8Array(buffer.byteLength + 8);
    this.bytes.set(new Uint8Array(buffer));
  }

  /** The next bits, of which at least 25 are right. */
  private ahead(): number {
    const { bytes, at } = this;
    const byte = at >>> 3;
    return (bytes[byte]! | (bytes[byte + 1]! << 8) | (bytes[byte + 2]! << 16) | (bytes[byte + 3]! << 24)) >>> (at & 7);
  }

  /** Up to 25 bits. */
  read(width: number): number {
    const value = this.ahead() & ((1 << width) - 1);
    this.at += width;
    return value;
  }

  readLong(width: number): number {
    return width <= 24 ? this.read(width) : this.read(24) + this.read(width - 24) * 2 ** 24;
  }

  /** How many ones there are up to the next zero, or at least ESCAPE. */
  private ones(): number {
    // Whatever lies below the lowest zero is ones.
    const zeros = ~this.ahead();
    return zeros === 0 ? 32 : 31 - Math.clz32(zeros & -zeros);
  }

  rice(k: number): number {
    const ones = this.ones();
    if (ones >= ESCAPE) {
      this.at += ESCAPE;
      return this.readLong(32);
    }
    this.at += ones + 1;
    return k === 0 ? ones : ones * 2 ** k + this.readLong(k);
  }

  golomb(k: number): number {
    const ones = this.ones();
    this.at += ones + 1;
    return 2 ** (ones + k) - 2 ** k + this.readLong(ones + k);
  }

  /** A file that was cut short would otherwise end in made-up stars. */
  finish(): void {
    if (this.at > this.end || this.end - this.at > 7) throw new Error('A tile that is too short or too long');
  }
}

/** Puts the numbers around zero in one row: 0, -1, 1, -2, 2 and so on. */
export const fold = (value: number): number => (value >= 0 ? 2 * value : -2 * value - 1);
export const unfold = (folded: number): number => (folded % 2 === 0 ? folded / 2 : -(folded + 1) / 2);

/** The stars of a tile, in the 12 bytes each that pipeline/stars.py describes. */
export function unpackStars(tile: ArrayBuffer, count: number): Uint32Array<ArrayBuffer> {
  const bits = new Bits(tile);
  const words = new Uint32Array(count * 3);
  const fine = bits.read(1) === 1;
  const [magnitudeSteps, heats] = fine ? FINE : COARSE;
  const fineness = bits.read(6);
  const [scale, half] = [2 ** (PLACE_BITS - fineness), 2 ** (PLACE_BITS - fineness) >> 1];
  const first = bits.read(11);
  const steps = bits.read(11);
  const countK = bits.read(4);
  const counts = Array.from({ length: steps }, () => bits.rice(countK));
  if (counts.reduce((sum, some) => sum + some, 0) !== count) throw new Error(`A star tile that does not hold ${count} stars`);
  const heatK = bits.read(4);
  const middle = bits.read(11);
  // In the middle of the larger steps.
  const wide = 64 / magnitudeSteps;
  let star = 0;
  for (let step = 0; step < steps; step++) {
    const [some, magnitude] = [counts[step]!, ((first + step) * wide + (wide >> 1)) << PLACE_BITS];
    const k = placeK(fineness, some);
    for (let i = 0, x = 0; i < some; i++, star += 3) {
      x = fine ? bits.read(fineness) : x + bits.rice(k);
      words[star] = magnitude | (x * scale + half);
    }
  }
  for (let i = 1; i < words.length; i += 3) words[i] = bits.read(fineness) * scale + half;
  for (let i = 2; i < words.length; i += 3) words[i] = bits.read(fineness) * scale + half;
  for (let i = 1; i < words.length; i += 3) words[i]! |= Math.round(((middle + unfold(bits.rice(heatK))) / heats) * 2047) << PLACE_BITS;
  for (let left = bits.rice(0); left > 0; left--) words[bits.read(15) * 3 + 2]! |= 1 << PLACE_BITS;
  bits.finish();
  return words;
}

/** How long the steps along x are if so many stars share the whole length, as a number of bits. */
export const placeK = (fineness: number, stars: number): number => Math.max(0, fineness - (32 - Math.clz32(stars)));

/** The galaxies of a tile, in the 12 bytes each that pipeline/galaxies.py describes. */
export function unpackGalaxies(tile: ArrayBuffer): Uint32Array<ArrayBuffer> {
  const bits = new Bits(tile);
  const words = new Uint32Array(bits.read(15) * 3);
  const fineness = bits.read(6);
  const [scale, half] = [2 ** (PLACE_BITS - fineness), 2 ** (PLACE_BITS - fineness) >> 1];
  for (let i = 0; i < words.length; i++) words[i] = bits.read(fineness) * scale + half;
  const looks = Array.from({ length: bits.read(11) }, () => bits.readLong(LOOK_BITS));
  const others = bits.read(11);
  const k = bits.read(4);
  const middle = bits.read(11);
  const sizeK = bits.read(4);
  for (let i = 0; i < words.length; i += 3) {
    const rank = bits.rice(k);
    const look = rank === others ? middle + unfold(bits.rice(sizeK)) + (bits.read(LOOK_BITS - 11) << 11) : looks[rank < others ? rank : rank - 1]!;
    words[i]! |= (look & 2047) << PLACE_BITS;
    words[i + 1]! |= ((look >>> 11) & 2047) << PLACE_BITS;
    words[i + 2]! |= ((look >>> 22) | (bits.read(8) << 3)) << PLACE_BITS;
  }
  bits.finish();
  return words;
}

/** A tile as it is read: stars, with how many there should be, or galaxies. */
export interface Packed {
  tile: ArrayBuffer;
  stars?: number;
}

export const unpack = ({ tile, stars }: Packed): ArrayBuffer => (stars === undefined ? unpackGalaxies(tile) : unpackStars(tile, stars)).buffer;

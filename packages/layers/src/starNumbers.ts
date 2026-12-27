import { Vector3 } from 'three';
import { ICRS_TO_GALACTIC } from '@universe/engine';
import { pixelOfDirection } from './healpix';
import { Bits, unfold } from './unpacking';

/* The small form of the catalogue numbers of a star tile, as pipeline/star_packing.py describes it. */

const LEVEL = 12;
/** How far around a star its pixel of the sky is looked for, in radians, and in how many directions. */
const RINGS = [10, 25, 50, 100, 300, 1000].map((arcseconds) => (arcseconds * Math.PI) / 648000);
const DIRECTIONS = 8;
/** The pixel is none of those. */
export const LOST = 1 + DIRECTIONS * RINGS.length;
/** It is a number of another kind. */
export const ODD = LOST + 1;
/** More than there are stars in a tile. */
export const ROOM = 2 ** 15;

/** Where a star is, from the Sun and along galactic axes. */
export type Place = (index: number, out: Vector3) => Vector3;

/** The numbers of the stars of a tile, 8 bytes each. */
export function unpackNumbers(tile: ArrayBuffer, count: number, place: Place): ArrayBuffer {
  const bits = new Bits(tile);
  // The lower and the upper half of each number.
  const halves = new Uint32Array(count * 2);
  const whoBits = bits.read(1) === 1 ? 1 : 3;
  const k = bits.read(4);
  const around = pixelsAround(place);
  const pixels: number[] = [];
  for (let i = 0; i < count; i++) {
    const rank = bits.rice(0);
    if (rank === ODD) {
      halves[i * 2] = bits.readLong(32);
      halves[i * 2 + 1] = bits.readLong(32);
      continue;
    }
    const pixel = rank === LOST ? bits.readLong(28) : around(i, rank);
    halves[i * 2 + 1] = pixel * 8 + bits.read(whoBits);
    pixels.push(pixel * ROOM + i);
  }
  let [last, before] = [0, 0];
  for (const star of acrossTheSky(pixels)) {
    const from = bits.read(1) === 1 ? before : last;
    [last, before] = [from + unfold(bits.golomb(k)), last];
    halves[star * 2] = last * 128;
  }
  bits.finish();
  return halves.buffer;
}

/** The stars in the order of their pixels, given each pixel times ROOM plus the star. */
export function* acrossTheSky(pixels: number[]): Generator<number> {
  for (const both of Float64Array.from(pixels).sort()) yield both % ROOM;
}

/** Finds the pixels around each star: the one that it is in, and those on the rings around it. */
export function pixelsAround(place: Place): (star: number, rank: number) => number {
  const toSky = ICRS_TO_GALACTIC.clone().conjugate();
  const [direction, right, up, beside] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let last = -1;
  return (star, rank) => {
    if (star !== last) {
      place(star, direction).normalize().applyQuaternion(toSky);
      last = star;
    }
    if (rank === 0) return pixelOfDirection(LEVEL, direction);
    if (Math.abs(direction.z) > 0.9) right.set(1, 0, 0);
    else right.set(0, 0, 1);
    right.cross(direction).normalize();
    up.crossVectors(direction, right);
    const angle = (((rank - 1) % DIRECTIONS) * Math.PI) / 4;
    const reach = RINGS[Math.floor((rank - 1) / DIRECTIONS)]!;
    beside.copy(direction).addScaledVector(right, reach * Math.cos(angle)).addScaledVector(up, reach * Math.sin(angle)).normalize();
    return pixelOfDirection(LEVEL, beside);
  };
}

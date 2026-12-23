import { Vector3 } from 'three';

/** Row and column of the middle of each of the twelve faces, in units of a face. */
const FACE_ROW = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4];
const FACE_COLUMN = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];

/**
 * The direction to the middle of a pixel of the HEALPix grid, which divides the sky
 * into equal areas. Pixels are numbered so that near numbers are near on the sky
 * ("nested"). Gaia's star numbers begin with one of these. From Górski et al. 2005.
 */
export function directionOfPixel(level: number, pixel: number): Vector3 {
  const side = 2 ** level;
  const face = Math.floor(pixel / side ** 2);
  let [x, y] = [0, 0];
  for (let bit = 0, rest = pixel % side ** 2; bit < level; bit++) {
    x += (rest % 2) * 2 ** bit;
    y += (Math.floor(rest / 2) % 2) * 2 ** bit;
    rest = Math.floor(rest / 4);
  }
  const row = FACE_ROW[face]! * side - x - y - 1;
  // Rows get shorter towards the poles.
  const toPole = Math.min(row, 4 * side - row);
  const polar = toPole < side;
  const length = polar ? toPole : side;
  const shift = polar ? 0 : (row - side) % 2 === 0 ? 1 : 0;
  const z = polar ? Math.sign(2 * side - row) * (1 - toPole ** 2 / (3 * side ** 2)) : (2 * (2 * side - row)) / (3 * side);
  const column = (((FACE_COLUMN[face]! * length + x - y + 1 + shift) / 2 - 1 + 4 * length) % (4 * length)) + 1;
  const longitude = ((column - (shift + 1) / 2) * Math.PI) / 2 / length;
  const flat = Math.sqrt((1 - z) * (1 + z));
  return new Vector3(flat * Math.cos(longitude), flat * Math.sin(longitude), z);
}

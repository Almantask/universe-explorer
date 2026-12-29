import { Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';

/** Cells and steps along each side of the block. It repeats after that. */
const CELLS = 8;
const SIDE = 64;
/** How strongly the hills half as wide count, and how steep the steepest slope is that fits into a byte, per side of the block. */
const HALF = 0.5;
export const GRAIN_STEEPEST = 34;
const GRAIN_HIGHEST = 0.95;

/**
 * A block of smooth hills and hollows with smaller ones on them, the same for everyone. Red tells how high they are,
 * and the others which way they slope. One look at it costs a graphics card far less than working it out, and from
 * far away it fades to an even grey by itself.
 */
export function grainTexture(): Data3DTexture {
  const bytes = new Uint8Array(4 * SIDE ** 3);
  const [large, small] = [slopesOf(CELLS, 71), slopesOf(2 * CELLS, 172)];
  const sum = new Float32Array(4);
  for (let z = 0, at = 0; z < SIDE; z++) {
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++, at += 4) {
        sum.fill(0);
        addHills(large, CELLS, x, y, z, 1, sum);
        addHills(small, 2 * CELLS, x, y, z, HALF, sum);
        bytes[at] = 127.5 + 127.5 * Math.max(-1, Math.min(1, sum[0]! / GRAIN_HIGHEST));
        for (let axis = 1; axis < 4; axis++) bytes[at + axis] = 127.5 + 127.5 * Math.max(-1, Math.min(1, sum[axis]! / GRAIN_STEEPEST));
      }
    }
  }
  const texture = new Data3DTexture(bytes, SIDE, SIDE, SIDE);
  Object.assign(texture, { format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true });
  return texture;
}

/** A direction for each corner of the cells. */
function slopesOf(cells: number, seed: number): Float32Array {
  const slopes = new Float32Array(3 * cells ** 3);
  const random = () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);
  for (let i = 0; i < 100; i++) random();
  for (let i = 0; i < slopes.length; i += 3) {
    const height = 2 * random() - 1;
    const turn = 2 * Math.PI * random();
    const wide = Math.sqrt(1 - height * height);
    slopes.set([1.5 * wide * Math.cos(turn), 1.5 * wide * Math.sin(turn), 1.5 * height], i);
  }
  return slopes;
}

/** Perlin's hills at a step of the block, with how they slope: Quilez. */
function addHills(slopes: Float32Array, cells: number, x: number, y: number, z: number, much: number, sum: Float32Array): void {
  const step = cells / SIDE;
  const [px, py, pz] = [(x + 0.5) * step, (y + 0.5) * step, (z + 0.5) * step];
  const [cx, cy, cz] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
  const [fx, fy, fz] = [px - cx, py - cy, pz - cz];
  const [ux, uy, uz] = [ease(fx), ease(fy), ease(fz)];
  const [dx, dy, dz] = [easing(fx), easing(fy), easing(fz)];
  for (let corner = 0; corner < 8; corner++) {
    const [i, j, k] = [corner & 1, (corner >> 1) & 1, corner >> 2];
    const at = 3 * (((cz + k) % cells) * cells * cells + ((cy + j) % cells) * cells + ((cx + i) % cells));
    const [gx, gy, gz] = [slopes[at]!, slopes[at + 1]!, slopes[at + 2]!];
    const [wx, wy, wz] = [i ? ux : 1 - ux, j ? uy : 1 - uy, k ? uz : 1 - uz];
    const high = gx * (fx - i) + gy * (fy - j) + gz * (fz - k);
    const weight = wx * wy * wz;
    sum[0]! += much * weight * high;
    sum[1]! += much * cells * (weight * gx + (i ? dx : -dx) * wy * wz * high);
    sum[2]! += much * cells * (weight * gy + (j ? dy : -dy) * wx * wz * high);
    sum[3]! += much * cells * (weight * gz + (k ? dz : -dz) * wx * wy * high);
  }
}

const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const easing = (t: number) => 30 * t * t * (t * (t - 2) + 1);

/** For a shader that has the block as `grains`: hills between about -1 and 1 at a place, and their slope there for each step of it. */
export const GRAIN = /* glsl */ `
  uniform highp sampler3D grains;
  vec4 grainAt(vec3 at) {
    vec4 found = texture(grains, at) * 2.0 - 1.0;
    return vec4(found.x, found.yzw * ${(GRAIN_STEEPEST / GRAIN_HIGHEST).toFixed(3)});
  }
`;

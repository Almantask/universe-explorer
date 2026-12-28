import { toMap, type Tile } from './mercator';

/** A ring of longitude, latitude pairs. */
export type Ring = [number, number][];

/** What a supplier fills its pictures with where it has none. */
export type Blank = 'white' | 'black';

/** Whose picture is seen in each part of a tile: a square of so many by so many parts. */
export const PARTS = 16;
/** Pixels across a tile. */
const SIZE = 256;
/** What is blank reaches the edge of a tile, and is larger than this many pixels. A white roof is neither. */
const LARGE = 300;
/** At least this share of it is as white or black as can be, which even the snow on Mont Blanc is not: less than half of that is. */
const PURE = 0.55;
/** JPEG smudges the edges of a photo by about this many pixels. */
const SMUDGED = 2;

/** Blank to within what JPEG makes of it. */
const isBlank = (blank: Blank, r: number, g: number, b: number): boolean => (blank === 'white' ? Math.min(r, g, b) >= 248 : Math.max(r, g, b) <= 6);

/** Makes what is blank see-through, from the edges inwards. `pixels` are red, green, blue and opacity, row by row. */
export function clearBlank(pixels: Uint8ClampedArray, size: number, blank: Blank): void {
  const seen = new Uint8Array(size * size);
  const isOne = (i: number) => seen[i] === 0 && isBlank(blank, pixels[i * 4]!, pixels[i * 4 + 1]!, pixels[i * 4 + 2]!);
  for (let n = 0; n < size; n++) {
    for (const start of [n, (size - 1) * size + n, n * size, n * size + size - 1]) {
      if (!isOne(start)) continue;
      const area = [start];
      seen[start] = 1;
      for (let at = 0; at < area.length; at++) {
        const i = area[at]!;
        const x = i % size;
        for (const next of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
          if (next < 0 || next >= seen.length || !isOne(next)) continue;
          seen[next] = 1;
          area.push(next);
        }
      }
      if (area.length < LARGE) continue;
      const extreme = blank === 'white' ? 255 : 0;
      const pure = area.filter((i) => pixels[i * 4] === extreme && pixels[i * 4 + 1] === extreme && pixels[i * 4 + 2] === extreme).length;
      if (pure < PURE * area.length) continue;
      for (const i of area) {
        const [x, y] = [i % size, Math.floor(i / size)];
        for (let dy = Math.max(0, y - SMUDGED); dy <= Math.min(size - 1, y + SMUDGED); dy++) {
          for (let dx = Math.max(0, x - SMUDGED); dx <= Math.min(size - 1, x + SMUDGED); dx++) pixels[(dy * size + dx) * 4 + 3] = 0;
        }
      }
    }
  }
}

/** Whether all of a tile lies inside a ring, or outside, or its outline goes through the tile. */
export function lies(ring: Ring, { z, x, y }: Tile): 'inside' | 'outside' | 'across' {
  const cells = 2 ** z;
  const { west, east, north, south, corners } = onMap(ring);
  const [left, right, top, bottom] = [x / cells, (x + 1) / cells, y / cells, (y + 1) / cells];
  if (left > east || right < west || top > south || bottom < north) return 'outside';
  let inside = false;
  const middle = { u: (left + right) / 2, v: (top + bottom) / 2 };
  for (let i = 0, j = corners.length - 2; i < corners.length; j = i, i += 2) {
    const [au, av, bu, bv] = [corners[j]!, corners[j + 1]!, corners[i]!, corners[i + 1]!];
    if (av > middle.v !== bv > middle.v && middle.u < ((bu - au) * (middle.v - av)) / (bv - av) + au) inside = !inside;
    if ((au < left && bu < left) || (au > right && bu > right) || (av < top && bv < top) || (av > bottom && bv > bottom)) continue;
    // It goes through the tile, unless all corners of the tile are on one side of it.
    const side = (u: number, v: number) => Math.sign((bu - au) * (v - av) - (bv - av) * (u - au));
    const sides = side(left, top) + side(right, top) + side(left, bottom) + side(right, bottom);
    if (Math.abs(sides) < 4) return 'across';
  }
  return inside ? 'inside' : 'outside';
}

interface Outline {
  west: number;
  east: number;
  north: number;
  south: number;
  /** Where its corners are on the map: u, v, u, v and so on. */
  corners: Float64Array;
}
const outlines = new WeakMap<Ring, Outline>();

/** Large countries have thousands of corners, so this is worked out once. */
function onMap(ring: Ring): Outline {
  let outline = outlines.get(ring);
  if (!outline) {
    outline = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity, corners: new Float64Array(ring.length * 2) };
    for (const [i, [longitude, latitude]] of ring.entries()) {
      const { u, v } = toMap({ latitude, longitude });
      outline.corners.set([u, v], i * 2);
      [outline.west, outline.east] = [Math.min(outline.west, u), Math.max(outline.east, u)];
      [outline.north, outline.south] = [Math.min(outline.north, v), Math.max(outline.south, v)];
    }
    outlines.set(ring, outline);
  }
  return outline;
}

/** A picture put together from those of several suppliers, the best on top. */
export class Patchwork {
  /** Which picture is seen in each part, counted from the first one added, or 255 where there is none yet. */
  readonly parts = new Uint8Array(PARTS * PARTS).fill(255);
  private readonly canvas = new OffscreenCanvas(SIZE, SIZE);
  private readonly context = this.canvas.getContext('2d', { willReadFrequently: true })!;
  private added = 0;
  /** Whether there is something everywhere. */
  whole = false;

  /**
   * Put a picture under those that are there. It shows `from`, a tile above or the same as `tile`, and only counts inside `rings`,
   * if there are any. Returns whether anything of it can be seen.
   */
  add(tile: Tile, from: Tile, bitmap: ImageBitmap, rings: Ring[] | null, blank?: Blank): boolean {
    const layer = this.added === 0 ? this.context : new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!;
    const share = 2 ** (from.z - tile.z);
    layer.drawImage(bitmap, (tile.x * share - from.x) * bitmap.width, (tile.y * share - from.y) * bitmap.height, share * bitmap.width, share * bitmap.height, 0, 0, SIZE, SIZE);
    if (blank) {
      const image = layer.getImageData(0, 0, SIZE, SIZE);
      clearBlank(image.data, SIZE, blank);
      layer.putImageData(image, 0, 0);
    }
    if (rings) {
      const cells = 2 ** tile.z;
      layer.beginPath();
      for (const ring of rings) {
        const { corners } = onMap(ring);
        for (let i = 0; i < corners.length; i += 2) layer[i === 0 ? 'moveTo' : 'lineTo']((corners[i]! * cells - tile.x) * SIZE, (corners[i + 1]! * cells - tile.y) * SIZE);
        layer.closePath();
      }
      // Only what lies inside stays.
      layer.globalCompositeOperation = 'destination-in';
      layer.fill();
      layer.globalCompositeOperation = 'source-over';
    }
    if (layer !== this.context) {
      this.context.globalCompositeOperation = 'destination-over';
      this.context.drawImage(layer.canvas, 0, 0);
    }
    return this.look();
  }

  finish(): ImageBitmap {
    if (!this.whole) {
      // Better the colour of deep water than a hole.
      this.context.globalCompositeOperation = 'destination-over';
      this.context.fillStyle = '#16303a';
      this.context.fillRect(0, 0, SIZE, SIZE);
    }
    return this.canvas.transferToImageBitmap();
  }

  private look(): boolean {
    const { data } = this.context.getImageData(0, 0, SIZE, SIZE);
    const step = SIZE / PARTS;
    let more = false;
    for (let part = 0; part < this.parts.length; part++) {
      if (this.parts[part] !== 255) continue;
      const [x, y] = [((part % PARTS) + 0.5) * step, (Math.floor(part / PARTS) + 0.5) * step];
      if (data[(y * SIZE + x) * 4 + 3]! < 128) continue;
      this.parts[part] = this.added;
      more = true;
    }
    this.whole = true;
    let some = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 250) this.whole = false;
      if (data[i]! >= 128) some++;
    }
    this.added++;
    return more || (this.added === 1 && some > 0);
  }
}

let glance: OffscreenCanvasRenderingContext2D | null = null;

/** A quick look whether something blank reaches the edge of a picture. */
export function seemsBlank(bitmap: ImageBitmap, blank: Blank): boolean {
  glance ??= new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!;
  glance.drawImage(bitmap, 0, 0, SIZE, SIZE);
  for (const [x, y, width, height] of [[0, 0, SIZE, 1], [0, SIZE - 1, SIZE, 1], [0, 0, 1, SIZE], [SIZE - 1, 0, 1, SIZE]] as const) {
    const { data } = glance.getImageData(x, y, width, height);
    for (let i = 0, run = 0; i < data.length; i += 4) {
      run = isBlank(blank, data[i]!, data[i + 1]!, data[i + 2]!) ? run + 1 : 0;
      if (run >= 4) return true;
    }
  }
  return false;
}

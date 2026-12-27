import { LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three';
import { ancestor, fromMap, idOf, keyOf, MAP_WIDTH, type Tile } from './mercator';

/** A ring of longitude, latitude pairs. */
export type Ring = [number, number][];

/** Tiles to leave out: runs of column, first row, and how many rows, at one level. */
export class Gaps {
  private readonly level: number;
  private readonly tiles = new Set<number>();

  constructor(level: number, runs: [number, number, number][]) {
    this.level = level;
    for (const [x, first, count] of runs) {
      for (let y = first; y < first + count; y++) {
        // A coarser tile with a gap anywhere in it is left out too.
        for (let up = 0; up <= level; up++) this.tiles.add(idOf(level - up, x >> up, y >> up));
      }
    }
  }

  touches(tile: Tile): boolean {
    const { z, x, y } = ancestor(tile, Math.max(0, tile.z - this.level));
    return this.tiles.has(idOf(z, x, y));
  }
}

/** One supplier of pictures. */
export interface ImageLayer {
  /** Whose pictures these are, for the credits. */
  source: string;
  minLevel: number;
  maxLevel: number;
  /** Where it has pictures, or null for everywhere. */
  regions: Ring[] | null;
  /** Places within the regions where it has none after all. */
  gaps?: Gaps;
  load(tile: Tile, signal: AbortSignal): Promise<ImageBitmap>;
}

/** A place that a supplier has no picture of, although it lies within its regions. */
export class NoPicture extends Error {}

/** Sharp enough for the ground's shape where the pictures themselves stop earlier. */
const MIN_DEEPEST_LEVEL = 17;
/** So many more pictures than there are pieces of ground, which can come back soon. */
const MORE_PICTURES = 1.25;
const CHOICE_LIMIT = 20_000;

interface Entry {
  texture: Texture;
  used: number;
}

/** Pictures of the ground, from the best supplier for each place. */
export class Imagery {
  private readonly layers: ImageLayer[];
  private readonly textures = new Map<number, Entry>();
  private readonly loading = new Map<number, Promise<void>>();
  /** How often a tile has failed, for each supplier. Then the next supplier is asked, or the picture of a coarser tile is stretched over it. */
  private readonly missing = new Map<ImageLayer, Map<number, number>>();
  /** Which supplier a tile belongs to, as working that out for each tile in each frame would be slow. */
  private readonly chosen = new Map<number, ImageLayer>();
  private clock = 0;

  /** Best first; the last must cover the whole world. */
  constructor(layers: ImageLayer[]) {
    this.layers = layers;
  }

  /** How far a place is worth zooming into. */
  deepest(tile: Tile): number {
    return Math.max(MIN_DEEPEST_LEVEL, this.layerFor(tile).maxLevel);
  }

  /** The tile whose picture covers this one: itself, or the nearest one above that exists. */
  pictureFor(tile: Tile): Tile {
    let picture = tile;
    for (;;) {
      const layer = this.layerFor(picture);
      if (picture.z > layer.maxLevel) picture = ancestor(picture, picture.z - layer.maxLevel);
      else if (picture.z > 0 && this.gaveUp(layer, picture)) picture = ancestor(picture, 1);
      else return picture;
    }
  }

  /** Whose picture that is. */
  sourceOf(picture: Tile): string {
    return this.layerFor(picture).source;
  }

  texture({ z, x, y }: Tile): Texture | null {
    const entry = this.textures.get(idOf(z, x, y));
    if (!entry) return null;
    entry.used = ++this.clock;
    return entry.texture;
  }

  fetch(tile: Tile, signal: AbortSignal): Promise<void> {
    const id = idOf(tile.z, tile.x, tile.y);
    if (this.textures.has(id)) return Promise.resolve();
    let job = this.loading.get(id);
    if (!job) {
      const layer = this.layerFor(tile);
      job = layer
        .load(tile, signal)
        .then((bitmap) => {
          this.textures.set(id, { texture: toTexture(bitmap), used: ++this.clock });
        })
        .catch((error: unknown) => {
          let counts = this.missing.get(layer);
          if (!counts) this.missing.set(layer, (counts = new Map()));
          const failures = error instanceof NoPicture ? 2 : (counts.get(id) ?? 0) + 1;
          counts.set(id, failures);
          if (failures < 2) return;
          this.chosen.delete(id);
          if (!(error instanceof NoPicture)) console.warn(`No picture for ${keyOf(tile)}`, error);
        })
        .finally(() => this.loading.delete(id));
      this.loading.set(id, job);
    }
    return job;
  }

  /** Free the pictures not used for longest. `inUse` says which must stay, and `pieces` how many pieces of ground are kept. */
  evict(inUse: (texture: Texture) => boolean, pieces: number): void {
    const limit = MORE_PICTURES * pieces;
    if (this.textures.size <= limit) return;
    const spare = [...this.textures].filter(([, { texture }]) => !inUse(texture)).sort(([, a], [, b]) => a.used - b.used);
    for (const [id, { texture }] of spare.slice(0, this.textures.size - limit)) {
      this.textures.delete(id);
      texture.dispose();
      (texture.image as ImageBitmap).close();
    }
  }

  private gaveUp(layer: ImageLayer, { z, x, y }: Tile): boolean {
    return (this.missing.get(layer)?.get(idOf(z, x, y)) ?? 0) >= 2;
  }

  /** The best supplier that has not failed for a tile, or the last one. */
  private layerFor(tile: Tile): ImageLayer {
    const id = idOf(tile.z, tile.x, tile.y);
    let layer = this.chosen.get(id);
    if (!layer) {
      if (this.chosen.size > CHOICE_LIMIT) this.chosen.clear();
      layer =
        this.layers.find(
          (one) => tile.z >= one.minLevel && (!one.regions || one.regions.some((ring) => contains(ring, tile))) && !one.gaps?.touches(tile) && !this.gaveUp(one, tile),
        ) ?? this.layers.at(-1)!;
      this.chosen.set(id, layer);
    }
    return layer;
  }
}

/** Whether a tile lies wholly inside a ring. */
export function contains(ring: Ring, { z, x, y }: Tile): boolean {
  const cells = 2 ** z;
  const northWest = fromMap(x / cells, y / cells);
  const southEast = fromMap((x + 1) / cells, (y + 1) / cells);
  const [west, north, east, south] = [northWest.longitude, northWest.latitude, southEast.longitude, southEast.latitude];
  const box = boxOf(ring);
  if (west < box[0] || south < box[1] || east > box[2] || north > box[3]) return false;
  if (![[west, north], [east, north], [west, south], [east, south]].every(([lon, lat]) => isInside(ring, lon!, lat!))) return false;
  return !ring.some(([lon, lat]) => lon > west && lon < east && lat > south && lat < north);
}

const boxes = new WeakMap<Ring, [number, number, number, number]>();

/** West, south, east and north of a ring. Large countries have thousands of corners, so it is worked out once. */
function boxOf(ring: Ring): [number, number, number, number] {
  let box = boxes.get(ring);
  if (!box) {
    box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of ring) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
    boxes.set(ring, box);
  }
  return box;
}

function isInside(ring: Ring, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]!;
    const [bx, by] = ring[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export function toTexture(bitmap: ImageBitmap): Texture {
  const texture = new Texture(bitmap);
  texture.colorSpace = SRGBColorSpace;
  // Row 0 is the north edge.
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** `smallest` is the size in bytes below which a picture must be blank. */
export async function loadBitmap(url: string, signal: AbortSignal, smallest = 0): Promise<ImageBitmap> {
  const response = await fetch(url, { signal });
  if (response.status === 404 || response.status === 204) throw new NoPicture(`${response.status}`);
  if (!response.ok) throw new Error(`${response.status}`);
  const blob = await response.blob();
  if (blob.size < smallest) throw new NoPicture('blank');
  return createImageBitmap(blob);
}

/** Pictures on the usual world map grid. */
export function standardLayer({ url, smallest, ...options }: Omit<ImageLayer, 'load'> & { url: (tile: Tile) => string; smallest?: number }): ImageLayer {
  return { ...options, load: (tile, signal) => loadBitmap(url(tile), signal, smallest) };
}

/**
 * Pictures on the same map and at the same sizes, but on a grid that starts
 * somewhere else, so each of our tiles is pieced together from up to four.
 */
export function shiftedLayer(
  options: Omit<ImageLayer, 'load'> & { origin: { x: number; y: number }; url: (level: number, column: number, row: number) => string },
): ImageLayer {
  return {
    ...options,
    async load(tile, signal) {
      const { left, top, pieces } = shiftedPieces(tile, options.origin);
      const canvas = new OffscreenCanvas(256, 256);
      const context = canvas.getContext('2d')!;
      await Promise.all(
        pieces.map(async ({ column, row }) => {
          const bitmap = await loadBitmap(options.url(tile.z, column, row), signal);
          context.drawImage(bitmap, column * 256 - left, row * 256 - top);
          bitmap.close();
        }),
      );
      return canvas.transferToImageBitmap();
    },
  };
}

/** Which tiles of a shifted grid cover one of ours, and where our top left corner is in its pixels. */
export function shiftedPieces({ z, x, y }: Tile, origin: { x: number; y: number }) {
  const pixel = MAP_WIDTH / 2 ** z / 256;
  const left = Math.round((x * 256 * pixel - MAP_WIDTH / 2 - origin.x) / pixel);
  const top = Math.round((origin.y - (MAP_WIDTH / 2 - y * 256 * pixel)) / pixel);
  const pieces: { column: number; row: number }[] = [];
  for (let row = Math.floor(top / 256); row <= Math.floor((top + 255) / 256); row++) {
    for (let column = Math.floor(left / 256); column <= Math.floor((left + 255) / 256); column++) pieces.push({ column, row });
  }
  return { left, top, pieces };
}

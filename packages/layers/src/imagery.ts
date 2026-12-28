import { LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three';
import { ancestor, idOf, keyOf, MAP_WIDTH, tileOf, type Tile } from './mercator';
import { lies, PARTS, Patchwork, seemsBlank, type Blank, type Ring } from './patching';

/** A picture, and whether it covers its tile. If not, it is see-through where it has nothing. */
export interface Picture {
  bitmap: ImageBitmap;
  whole: boolean;
}

/** One supplier of pictures. */
export interface ImageLayer {
  /** Whose pictures these are, for the credits. */
  source: string;
  minLevel: number;
  maxLevel: number;
  /** Where it has pictures, or null for everywhere. */
  regions: Ring[] | null;
  /** What its pictures are filled with where it has none, unless they are see-through there. */
  blank?: Blank;
  load(tile: Tile, signal: AbortSignal): Promise<Picture>;
}

/** A place that a supplier has no picture of, although it lies within its regions. */
export class NoPicture extends Error {}

/** Sharp enough for the ground's shape where the pictures themselves stop earlier. */
const MIN_DEEPEST_LEVEL = 17;
/** So many more pictures than there are pieces of ground, which can come back soon. */
const MORE_PICTURES = 1.25;
const CHOICE_LIMIT = 20_000;
/** After this many faults in a row, another supplier steps in for a while: this many seconds at first, and twice as long each time, up to the most. */
const FAULTS = 2;
const REST = 15;
const LONGEST_REST = 300;
/** After this many faults in a row, for whichever tiles, a supplier is not asked for anything for a while. */
const DOWN_AFTER = 6;
const LOOK_AGAIN = 5;
/** Pictures kept to put under the edges of others. */
const UNDERLAYS = 24;

interface Entry {
  texture: Texture;
  used: number;
  /** Whose picture it is, the best first. */
  sources: string[];
  /** If it is put together from several: which of them is seen in each part. */
  parts: Uint8Array | null;
  /** There may be a better one by now. */
  due: boolean;
}

/** Pictures of the ground, from the best supplier for each place. */
export class Imagery {
  private readonly layers: ImageLayer[];
  private readonly textures = new Map<number, Entry>();
  /** Those that a better one took the place of, but that may still be in use. */
  private readonly retired = new Set<Texture>();
  private readonly loading = new Map<number, Promise<void>>();
  /** What a supplier could not give, how often in a row, and until when it is not asked again. Until then the next supplier is asked, or the picture of a coarser tile is stretched over it. */
  private readonly missing = new Map<ImageLayer, Map<number, { faults: number; until: number }>>();
  /** Suppliers with a fault the last time, how often in a row that was, how often they rested, and until when they do. */
  private readonly down = new Map<ImageLayer, { faults: number; rests: number; until: number }>();
  /** Tiles to ask for again, and when. */
  private readonly later = new Map<number, number>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly underlays = new Map<string, Promise<Picture>>();
  /** Which supplier a tile belongs to, as working that out for each tile in each frame would be slow. */
  private readonly chosen = new Map<number, ImageLayer>();
  private clock = 0;
  /** Goes up whenever there may be better pictures than those handed out before. */
  version = 0;
  /** It is time to ask for something again that could not be had before. */
  onRetry: () => void = () => {};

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
      // One level at a time: where the best supplier lacks something fine, it may have something coarser that still beats all others.
      if (picture.z > layer.maxLevel || (picture.z > 0 && this.gaveUp(layer, picture))) picture = ancestor(picture, 1);
      else return picture;
    }
  }

  /** Whose picture that is. More than one, if it is put together. */
  sourcesOf(picture: Tile): string[] {
    const entry = this.textures.get(idOf(picture.z, picture.x, picture.y));
    if (!entry) return [this.layerFor(picture).source];
    return entry.parts ? entry.sources.filter((_, i) => entry.parts!.includes(i)) : entry.sources;
  }

  /** Whose picture is seen at a place on the map in it. */
  sourceAt(picture: Tile, { u, v }: { u: number; v: number }): string {
    const entry = this.textures.get(idOf(picture.z, picture.x, picture.y));
    if (!entry?.parts) return entry?.sources[0] ?? this.layerFor(picture).source;
    const [column, row] = [u * 2 ** picture.z - picture.x, v * 2 ** picture.z - picture.y].map((at) => Math.min(PARTS - 1, Math.max(0, Math.floor(at * PARTS))));
    return entry.sources[entry.parts[row! * PARTS + column!]!] ?? entry.sources[0]!;
  }

  texture({ z, x, y }: Tile): Texture | null {
    const entry = this.textures.get(idOf(z, x, y));
    if (!entry) return null;
    entry.used = ++this.clock;
    return entry.texture;
  }

  /** Whether there may be a better picture for a tile than the one it has. */
  outdated(tile: Tile, picture: Tile, texture: Texture): boolean {
    const best = this.pictureFor(tile);
    if (best.z !== picture.z) return best.z > picture.z;
    const entry = this.textures.get(idOf(best.z, best.x, best.y));
    return entry !== undefined && (entry.due || entry.texture !== texture);
  }

  fetch(tile: Tile, signal: AbortSignal): Promise<void> {
    const id = idOf(tile.z, tile.x, tile.y);
    const before = this.textures.get(id);
    if (before && !before.due) return Promise.resolve();
    let job = this.loading.get(id);
    if (!job) {
      const layer = this.layerFor(tile);
      job = this.compose(tile, layer, signal)
        .then(({ bitmap, sources, parts }) => {
          const now = this.textures.get(id);
          if (now) {
            this.retired.add(now.texture);
            this.version++;
          }
          this.textures.set(id, { texture: toTexture(bitmap), used: ++this.clock, sources, parts, due: false });
          this.missing.get(layer)?.delete(id);
          this.down.delete(layer);
        })
        .catch((error: unknown) => this.fault(tile, id, layer, error))
        .finally(() => this.loading.delete(id));
      this.loading.set(id, job);
    }
    return job;
  }

  /** Call once per frame. Suppliers that had a fault are asked again after a while. */
  recheck(): void {
    if (this.later.size + this.down.size === 0) return;
    const now = performance.now();
    for (const rest of this.down.values()) {
      if (rest.until === 0 || rest.until > now) continue;
      rest.until = 0;
      this.chosen.clear();
      this.version++;
      for (const [id, entry] of this.textures) if (this.layerFor(tileOf(id)).source !== entry.sources[0]) entry.due = true;
    }
    for (const [id, when] of this.later) {
      if (when > now) continue;
      this.later.delete(id);
      this.chosen.delete(id);
      const entry = this.textures.get(id);
      if (entry) entry.due = true;
      this.version++;
    }
  }

  /** Free the pictures not used for longest. `inUse` says which must stay, and `pieces` how many pieces of ground are kept. */
  evict(inUse: (texture: Texture) => boolean, pieces: number): void {
    for (const texture of this.retired) {
      if (inUse(texture)) continue;
      this.retired.delete(texture);
      free(texture);
    }
    const limit = MORE_PICTURES * pieces;
    if (this.textures.size <= limit) return;
    const spare = [...this.textures].filter(([, { texture }]) => !inUse(texture)).sort(([, a], [, b]) => a.used - b.used);
    for (const [id, { texture }] of spare.slice(0, this.textures.size - limit)) {
      this.textures.delete(id);
      free(texture);
    }
  }

  /** The picture of a supplier, and where it ends, those of the next ones. */
  private async compose(tile: Tile, layer: ImageLayer, signal: AbortSignal): Promise<{ bitmap: ImageBitmap; sources: string[]; parts: Uint8Array | null }> {
    const { bitmap, whole } = await layer.load(tile, signal);
    const covers = !layer.regions || layer.regions.some((ring) => lies(ring, tile) === 'inside');
    if (covers && whole && !(layer.blank && seemsBlank(bitmap, layer.blank))) return { bitmap, sources: [layer.source], parts: null };

    const patchwork = new Patchwork();
    const sources = [layer.source];
    const some = patchwork.add(tile, tile, bitmap, covers ? null : layer.regions, layer.blank);
    bitmap.close();
    if (!some) throw new NoPicture('blank');
    for (const next of this.layers) {
      if (patchwork.whole) break;
      if (next === layer || !this.reaches(next, tile)) continue;
      const from = ancestor(tile, Math.max(0, tile.z - next.maxLevel));
      if (this.hasNone(next, from)) continue;
      try {
        const under = await this.underlay(next, from, signal);
        const all = !next.regions || next.regions.some((ring) => lies(ring, tile) === 'inside');
        patchwork.add(tile, from, under.bitmap, all ? null : next.regions, next.blank);
        sources.push(next.source);
      } catch (error) {
        if (error instanceof NoPicture) this.faultsOf(next).set(idOf(from.z, from.x, from.y), { faults: Infinity, until: Infinity });
        else this.askLater(idOf(tile.z, tile.x, tile.y), REST);
      }
    }
    // The satellite has everything, so its server must be down.
    if (!patchwork.whole) this.askLater(idOf(tile.z, tile.x, tile.y), REST);
    return { bitmap: patchwork.finish(), sources, parts: patchwork.parts };
  }

  /** One picture from a satellite lies under the edges of many sharper ones. */
  private underlay(layer: ImageLayer, tile: Tile, signal: AbortSignal): Promise<Picture> {
    const key = `${layer.source} ${keyOf(tile)}`;
    let picture = this.underlays.get(key);
    if (picture) {
      this.underlays.delete(key);
    } else {
      picture = layer.load(tile, signal);
      picture.catch(() => this.underlays.delete(key));
    }
    this.underlays.set(key, picture);
    for (const old of this.underlays.keys()) {
      if (this.underlays.size <= UNDERLAYS) break;
      // Somebody may be drawing it just now, so it is left to the garbage collector.
      this.underlays.delete(old);
    }
    return picture;
  }

  private fault(tile: Tile, id: number, layer: ImageLayer, error: unknown): void {
    const faults = this.faultsOf(layer);
    const none = error instanceof NoPicture;
    if (none) this.down.delete(layer);
    else this.restAfter(layer, error);
    const count = none ? Infinity : (faults.get(id)?.faults ?? 0) + 1;
    const rest = Math.min(LONGEST_REST, REST * 2 ** (count - FAULTS));
    faults.set(id, { faults: count, until: none ? Infinity : count < FAULTS ? 0 : performance.now() + 1000 * rest });
    const entry = this.textures.get(id);
    if (entry) entry.due = false;
    if (count < FAULTS) {
      // Without a picture, it is asked for again at once.
      if (entry) this.askLater(id, REST);
      return;
    }
    this.chosen.delete(id);
    if (none) return;
    console.warn(`No picture for ${keyOf(tile)}`, error);
    this.askLater(id, rest);
  }

  /** One fault can happen to anybody, but a server that is down should not be asked for every single tile. */
  private restAfter(layer: ImageLayer, error: unknown): void {
    const rest = this.down.get(layer) ?? { faults: 0, rests: 0, until: 0 };
    this.down.set(layer, rest);
    // Answers to what was asked before the rest began do not count.
    if (rest.until > 0 || ++rest.faults < DOWN_AFTER) return;
    rest.until = performance.now() + 1000 * Math.min(LONGEST_REST, REST * 2 ** rest.rests++);
    console.warn(`No pictures from ${layer.source} for a while`, error);
    this.chosen.clear();
    this.wait();
  }

  private askLater(id: number, seconds: number): void {
    this.later.set(id, performance.now() + 1000 * seconds);
    this.wait();
  }

  /** Nothing may move by then, so no frame would call `recheck`. */
  private wait(): void {
    const times = [...this.later.values(), ...[...this.down.values()].map(({ until }) => until)].filter((when) => when > 0);
    if (this.timer !== null || times.length === 0) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const now = performance.now();
      if (times.some((when) => when <= now)) {
        this.recheck();
        this.onRetry();
      }
      this.wait();
    }, 1000 * LOOK_AGAIN);
  }

  private faultsOf(layer: ImageLayer): Map<number, { faults: number; until: number }> {
    let faults = this.missing.get(layer);
    if (!faults) this.missing.set(layer, (faults = new Map()));
    return faults;
  }

  /** Whether a supplier is known to have nothing here, or nothing in a larger area around it. Saves asking for each bit of an open sea. */
  private hasNone(layer: ImageLayer, { z, x, y }: Tile): boolean {
    const faults = this.missing.get(layer);
    if (!faults) return false;
    for (let up = 0; z - up >= layer.minLevel; up++) if (faults.get(idOf(z - up, Math.floor(x / 2 ** up), Math.floor(y / 2 ** up)))?.until === Infinity) return true;
    return false;
  }

  private gaveUp(layer: ImageLayer, { z, x, y }: Tile): boolean {
    const fault = this.missing.get(layer)?.get(idOf(z, x, y));
    return fault !== undefined && fault.until > performance.now();
  }

  /** Whether a supplier may have something of a tile. */
  private reaches(layer: ImageLayer, tile: Tile): boolean {
    return tile.z >= layer.minLevel && (!layer.regions || layer.regions.some((ring) => lies(ring, tile) !== 'outside')) && !this.gaveUp(layer, tile) && !this.hasNone(layer, tile) && !this.down.get(layer)?.until;
  }

  /** The best supplier that has not failed for a tile, or the last one. One that has all of it goes before those that have a part. */
  private layerFor(tile: Tile): ImageLayer {
    const id = idOf(tile.z, tile.x, tile.y);
    let layer = this.chosen.get(id);
    if (!layer) {
      if (this.chosen.size > CHOICE_LIMIT) this.chosen.clear();
      const some = this.layers.filter((one) => this.reaches(one, tile));
      layer = some.find(({ regions }) => regions?.some((ring) => lies(ring, tile) === 'inside')) ?? some[0] ?? this.layers.at(-1)!;
      this.chosen.set(id, layer);
    }
    return layer;
  }
}

function free(texture: Texture): void {
  texture.dispose();
  (texture.image as ImageBitmap).close();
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

/** Whether a kind of file has no see-through pixels, by how it starts: a JPEG, or a PNG with nothing but red, green and blue. */
const isSolid = (start: Uint8Array): boolean => (start[0] === 0xff && start[1] === 0xd8) || (start[1] === 0x50 && start[25] === 2);

/** `smallest` is the size in bytes below which a picture must be blank. */
async function loadPicture(url: string, signal: AbortSignal, smallest = 0): Promise<Picture> {
  const response = await fetch(url, { signal });
  if (response.status === 404 || response.status === 204) throw new NoPicture(`${response.status}`);
  if (!response.ok) throw new Error(`${response.status}`);
  const blob = await response.blob();
  if (blob.size < smallest) throw new NoPicture('blank');
  // Suppliers send another kind of file where a part of it is see-through. Bavaria calls all of them JPEG, but the first bytes tell.
  const [bitmap, start] = await Promise.all([createImageBitmap(blob), blob.slice(0, 26).arrayBuffer()]);
  return { bitmap, whole: isSolid(new Uint8Array(start)) };
}

export const loadBitmap = async (url: string, signal: AbortSignal): Promise<ImageBitmap> => (await loadPicture(url, signal)).bitmap;

/** Pictures on the usual world map grid. */
export function standardLayer({ url, smallest, ...options }: Omit<ImageLayer, 'load'> & { url: (tile: Tile) => string; smallest?: number }): ImageLayer {
  return { ...options, load: (tile, signal) => loadPicture(url(tile), signal, smallest) };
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
      const found = await Promise.all(
        pieces.map(async ({ column, row }) => {
          const piece = await loadPicture(options.url(tile.z, column, row), signal).catch((error: unknown) => {
            // Beyond a border, some of the four are not there.
            if (error instanceof NoPicture) return null;
            throw error;
          });
          if (!piece) return null;
          context.drawImage(piece.bitmap, column * 256 - left, row * 256 - top);
          piece.bitmap.close();
          return piece.whole;
        }),
      );
      if (found.every((piece) => piece === null)) throw new NoPicture('404');
      return { bitmap: canvas.transferToImageBitmap(), whole: found.every((whole) => whole === true) };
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

import type { MeshLambertMaterial } from 'three';
import { BLOCK_LEVEL, BuildingIndex, decodeBlock, FILE_LEVEL, readIndex, type Block } from './buildings';
import { assembleShape, createWallMaterial, disposeShape, type BlockShape } from './buildingMeshes';
import { Elevation } from './elevation';
import { createLandmarkMaterial } from './landmarks/material';
import { clearForLandmarks, emptyBlock, hasLandmark, landmarkMesh, placeLandmarks, type PlacedLandmark } from './landmarks/place';
import { ancestor, idOf, keyOf, type Tile } from './mercator';
import type { RequestQueue } from './queue';
import { createShaper, type Shaper } from './shaper';

/** Fetches an unzipped building file, or null where there are no buildings. */
export type BuildingLoader = (tile: Tile, signal: AbortSignal) => Promise<ArrayBuffer | null>;

const SHAPE_LIMIT = 260;
const FILE_LIMIT = 36;

interface File {
  buffer: ArrayBuffer;
  starts: Map<number, number>;
  used: number;
}

interface Entry {
  block: Block;
  landmarks: PlacedLandmark[];
  shape: BlockShape | null;
  /** Its shape is being worked out. */
  pending: boolean;
  used: number;
}

/** Building files, and the blocks unpacked from them so far. */
export class BuildingStore {
  readonly index = new BuildingIndex();
  private readonly load: BuildingLoader;
  private readonly elevation: Elevation;
  private readonly queue: RequestQueue;
  /** Null once a place is known to have no buildings. */
  private readonly files = new Map<number, File | null>();
  private readonly failures = new Map<number, number>();
  private readonly blocks = new Map<number, Entry>();
  private readonly shaper: Shaper = createShaper();
  readonly walls: MeshLambertMaterial = createWallMaterial();
  readonly landmarks: MeshLambertMaterial = createLandmarkMaterial();
  /** Those that stand in the blocks unpacked so far. */
  readonly placed = new Set<PlacedLandmark>();
  private shaping = 0;
  private clock = 0;
  /** Called when a block's shape is about to be thrown away. */
  onDrop: (blockId: number, shape: BlockShape) => void = () => {};
  /** Called when a block's shape is ready to draw. */
  onShape: () => void = () => {};

  constructor(load: BuildingLoader, elevation: Elevation, queue: RequestQueue) {
    this.load = load;
    this.elevation = elevation;
    this.queue = queue;
  }

  /** Whether everything about a block's surroundings is known. */
  has(block: Tile): boolean {
    const file = ancestor(block, block.z - FILE_LEVEL);
    return this.files.has(idOf(file.z, file.x, file.y));
  }

  /** Whether there are buildings in the file for a tile, or in any of those around it. */
  anyNear({ z, x, y }: Tile): boolean {
    return [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => (this.files.get(idOf(z, x + dx, y + dy))?.starts.size ?? 0) > 0));
  }

  /** Ask for the file that holds a block. */
  request(block: Tile, priority: number, keep = false): void {
    const file = ancestor(block, block.z - FILE_LEVEL);
    const id = idOf(file.z, file.x, file.y);
    if (!this.files.has(id)) this.queue.request(`buildings ${keyOf(file)}`, priority, (signal) => this.fetch(file, id, signal), keep);
  }

  private async fetch(file: Tile, id: number, signal: AbortSignal): Promise<void> {
    try {
      const ground = Elevation.covering(file, Elevation.levelFor(BLOCK_LEVEL));
      const [buffer] = await Promise.all([this.load(file, signal), ...ground.map((tile) => this.elevation.fetch(tile, signal))]);
      this.files.set(id, buffer && { buffer, starts: new Map(readIndex(buffer).map(({ tile, start }) => [idOf(tile.z, tile.x, tile.y), start])), used: ++this.clock });
    } catch (error) {
      const failures = (this.failures.get(id) ?? 0) + 1;
      this.failures.set(id, failures);
      if (failures < 3) return;
      console.warn(`No buildings for ${keyOf(file)}`, error);
      this.files.set(id, null);
    }
  }

  /** A block's buildings, unpacked now if need be, or null if there are none (yet). */
  block(tile: Tile): Entry | null {
    const id = idOf(tile.z, tile.x, tile.y);
    let entry = this.blocks.get(id);
    if (!entry) {
      const parent = ancestor(tile, tile.z - FILE_LEVEL);
      const file = this.files.get(idOf(parent.z, parent.x, parent.y));
      const start = file?.starts.get(id);
      // Not known yet, or nothing there.
      if (file === undefined || (start === undefined && !hasLandmark(tile))) return null;
      const groundAt = (u: number, v: number) => this.elevation.atMap(u, v) ?? 0;
      let block = emptyBlock(tile);
      if (file && start !== undefined) {
        file.used = ++this.clock;
        block = decodeBlock(file.buffer, start, tile, groundAt);
        clearForLandmarks(block);
      }
      const landmarks = placeLandmarks(tile, groundAt);
      this.index.add(block);
      for (const placed of landmarks) {
        this.index.add(placed.block);
        this.placed.add(placed);
      }
      entry = { block, landmarks, shape: null, pending: false, used: 0 };
      this.blocks.set(id, entry);
    }
    entry.used = ++this.clock;
    return entry;
  }

  isUnpacked(tile: Tile): boolean {
    return this.blocks.has(idOf(tile.z, tile.x, tile.y));
  }

  /** What a block looks like, or null while that is being worked out. */
  shape(tile: Tile): BlockShape | null {
    const entry = this.block(tile);
    if (!entry) return null;
    if (!entry.shape && !entry.pending) void this.prepare(idOf(tile.z, tile.x, tile.y), entry);
    return entry.shape;
  }

  private async prepare(id: number, entry: Entry): Promise<void> {
    entry.pending = true;
    this.shaping++;
    const arrays = await this.shaper(entry.block);
    this.shaping--;
    entry.pending = false;
    // It may have been thrown away in the meantime.
    if (this.blocks.get(id) !== entry) return;
    entry.shape = assembleShape(arrays, this.walls);
    // They come and go with the walls around them.
    for (const landmark of entry.landmarks) entry.shape.walls.add(landmarkMesh(landmark, entry.shape.centre, this.landmarks));
    this.onShape();
  }

  /** Whether any shapes are still being worked out. */
  get busy(): boolean {
    return this.shaping > 0;
  }

  /** Forget what has not been used for longest, but nothing used since `clock`. */
  evict(since: number): void {
    const spare = (limit: number, size: number) => Math.max(0, size - limit);
    if (this.blocks.size > SHAPE_LIMIT) {
      const old = [...this.blocks].filter(([, entry]) => entry.used <= since).sort(([, a], [, b]) => a.used - b.used);
      for (const [id, { block, landmarks, shape }] of old.slice(0, spare(SHAPE_LIMIT, this.blocks.size))) {
        if (shape) {
          this.onDrop(id, shape);
          disposeShape(shape);
        }
        this.index.remove(block);
        for (const placed of landmarks) {
          this.index.remove(placed.block);
          this.placed.delete(placed);
        }
        this.blocks.delete(id);
      }
    }
    const loaded = [...this.files].filter((item): item is [number, File] => item[1] !== null);
    if (loaded.length <= FILE_LIMIT) return;
    loaded.sort(([, a], [, b]) => a.used - b.used);
    for (const [id] of loaded.slice(0, spare(FILE_LIMIT, loaded.length))) this.files.delete(id);
  }

  get time(): number {
    return this.clock;
  }
}

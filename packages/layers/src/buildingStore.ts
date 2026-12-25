import type { BufferGeometry, MeshLambertMaterial, Vector3 } from 'three';
import { BLOCK_LEVEL, BuildingIndex, decodeBlock, FILE_LEVEL, readIndex, type Block } from './buildings';
import { assembleShape, createWallMaterial, disposeShape, type BlockShape } from './buildingMeshes';
import { Elevation } from './elevation';
import { landmarkGeometry } from './landmarks/draw';
import { createLandmarkLook, createLandmarkMaterial } from './landmarks/material';
import { clearForLandmarks, emptyBlock, hasLandmark, landmarkMesh, placeLandmarks, shapeOf, type PlacedLandmark } from './landmarks/place';
import { loadSurfaces } from './landmarks/surfaces';
import { ancestor, idOf, keyOf, metresPerMap, toMap, type Tile } from './mercator';
import type { RequestQueue } from './queue';
import { createShaper, type Shaper } from './shaper';

/** Fetches an unzipped building file, or null where there are no buildings. */
export type BuildingLoader = (tile: Tile, signal: AbortSignal) => Promise<ArrayBuffer | null>;

const SHAPE_LIMIT = 260;
const FILE_LIMIT = 36;
/** Landmarks this close, in metres, are drawn with all their details, and lose them again a bit further off. */
const CLOSE = 220;
const NO_LONGER_CLOSE = 320;
/** At most this many are detailed at once. */
const DETAILED = 5;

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
  private readonly look = createLandmarkLook();
  readonly landmarks: MeshLambertMaterial = createLandmarkMaterial(this.look);
  /** What each landmark looks like from afar. */
  private readonly farShapes = new Map<string, Promise<BufferGeometry>>();
  /** Where the photos of brick, plaster and so on are, until they have been asked for. */
  private surfaces: string | undefined;
  /** Those that stand in the blocks unpacked so far. */
  readonly placed = new Set<PlacedLandmark>();
  /** Whether what is made up is there too. */
  private all = false;
  private shaping = 0;
  private clock = 0;
  /** Called when a block's shape is about to be thrown away. */
  onDrop: (blockId: number, shape: BlockShape) => void = () => {};
  /** Called when a block's shape is ready to draw. */
  onShape: () => void = () => {};

  constructor(load: BuildingLoader, elevation: Elevation, queue: RequestQueue, surfaces?: string) {
    this.surfaces = surfaces;
    this.load = load;
    this.elevation = elevation;
    this.queue = queue;
  }

  /** Whether there is something made up among the models. */
  get showsMadeUp(): boolean {
    return this.all;
  }

  /** Puts in what is made up. Until somebody asks for it, only what is real is there. */
  addMadeUp(): void {
    if (this.all) return;
    this.all = true;
    // Blocks that lack something are unpacked again.
    for (const [id, entry] of this.blocks) if (placeLandmarks(entry.block.tile, true, () => 0).length > entry.landmarks.length) this.drop(id, entry);
  }

  /** Metres above sea level of the top of a tree, if a landmark has one here. */
  crownAt(u: number, v: number): number | null {
    let top: number | null = null;
    for (const { landmark, base } of this.placed) {
      if (!landmark.crowns) continue;
      const middle = toMap(landmark.site);
      const scale = metresPerMap(landmark.site.latitude);
      const turn = (landmark.axis * Math.PI) / 180;
      const [east, north] = [(u - middle.u) * scale, (middle.v - v) * scale];
      const [x, y] = [east * Math.cos(turn) + north * Math.sin(turn), north * Math.cos(turn) - east * Math.sin(turn)];
      for (const crown of landmark.crowns) if (x > crown.x0 && x < crown.x1 && y > crown.y0 && y < crown.y1) top = Math.max(top ?? -Infinity, base + crown.top);
    }
    return top;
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
      if (file === undefined || (start === undefined && !hasLandmark(tile, this.all))) return null;
      const groundAt = (u: number, v: number) => this.elevation.atMap(u, v) ?? 0;
      let block = emptyBlock(tile);
      if (file && start !== undefined) {
        file.used = ++this.clock;
        block = decodeBlock(file.buffer, start, tile, groundAt);
        clearForLandmarks(block);
      }
      const landmarks = placeLandmarks(tile, this.all, groundAt);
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
    const [arrays, ...far] = await Promise.all([this.shaper.block(entry.block), ...entry.landmarks.map(({ landmark }) => this.fromAfar(landmark.id))]);
    this.shaping--;
    entry.pending = false;
    // It may have been thrown away in the meantime.
    if (this.blocks.get(id) !== entry) return;
    entry.shape = assembleShape(arrays, this.walls);
    // They come and go with the walls around them.
    entry.landmarks.forEach((landmark, i) => entry.shape!.walls.add(landmarkMesh(landmark, entry.shape!.centre, far[i]!, this.landmarks)));
    if (far.length > 0) void this.loadPhotos();
    this.onShape();
  }

  private fromAfar(id: string): Promise<BufferGeometry> {
    let shape = this.farShapes.get(id);
    if (!shape) this.farShapes.set(id, (shape = this.shaper.landmark(id, 'far').then(landmarkGeometry)));
    return shape;
  }

  /** The photos are only needed near a landmark, so they are not loaded before. */
  private async loadPhotos(): Promise<void> {
    const url = this.surfaces;
    if (!url || typeof OffscreenCanvas === 'undefined') return;
    this.surfaces = undefined;
    try {
      const { photos } = this.look;
      const before = photos.value;
      photos.value = await loadSurfaces(url);
      before.dispose();
      this.onShape();
    } catch (error) {
      console.warn('No photos of brick and plaster', error);
    }
  }

  /** By night, landmarks are lit by lamps. */
  set night(on: boolean) {
    this.look.night.value = on ? 1 : 0;
  }

  /** Gives the landmarks closest to the eye all their details, and takes those away from the others. */
  refine(eye: Vector3): void {
    if (this.placed.size === 0) return;
    const near: { placed: PlacedLandmark; metres: number }[] = [];
    for (const placed of this.placed) {
      const { mesh, spot } = placed;
      const { height } = shapeOf(placed.landmark);
      const up = Math.min(height, Math.max(0, eye.length() - spot.length()));
      const metres = eye.distanceTo(spot) < 2000 ? eye.distanceTo(spot.clone().setLength(spot.length() + up)) - (mesh?.geometry.boundingSphere?.radius ?? 0) * 0.4 : Infinity;
      if (mesh && metres < (placed.near ? NO_LONGER_CLOSE : CLOSE)) near.push({ placed, metres });
      else this.simplify(placed);
    }
    near.sort((a, b) => a.metres - b.metres);
    near.forEach(({ placed }, i) => (i < DETAILED ? void this.detail(placed) : this.simplify(placed)));
  }

  private simplify(placed: PlacedLandmark): void {
    const { near, mesh, landmark } = placed;
    if (!near || near === 'pending') return;
    placed.near = null;
    near.geometry.dispose();
    near.material.dispose();
    if (mesh) void this.fromAfar(landmark.id).then((geometry) => !placed.near && Object.assign(mesh, { geometry, material: this.landmarks }));
  }

  private async detail(placed: PlacedLandmark): Promise<void> {
    if (placed.near) return;
    placed.near = 'pending';
    this.shaping++;
    const arrays = await this.shaper.landmark(placed.landmark.id, 'near');
    this.shaping--;
    placed.near = null;
    // It may have been thrown away in the meantime.
    if (!placed.mesh || !this.placed.has(placed)) return;
    placed.near = { geometry: landmarkGeometry(arrays), material: createLandmarkMaterial(this.look, arrays.shade) };
    Object.assign(placed.mesh, placed.near);
    this.onShape();
  }

  private drop(id: number, { block, landmarks, shape }: Entry): void {
    if (shape) {
      this.onDrop(id, shape);
      disposeShape(shape);
    }
    this.index.remove(block);
    for (const placed of landmarks) {
      this.simplify(placed);
      placed.mesh = null;
      this.index.remove(placed.block);
      this.placed.delete(placed);
    }
    this.blocks.delete(id);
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
      for (const [id, entry] of old.slice(0, spare(SHAPE_LIMIT, this.blocks.size))) this.drop(id, entry);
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

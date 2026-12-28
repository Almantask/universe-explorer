import type { BufferGeometry, IUniform, MeshLambertMaterial, Vector3 } from 'three';
import { BLOCK_LEVEL, BuildingIndex, emptyBlock, FILE_LEVEL, placeBlock, type Block, type PackedBlock } from './buildings';
import { assembleShape, createWallMaterial, disposeShape, type BlockShape } from './buildingMeshes';
import { settle } from './buildingShapes';
import { Elevation } from './elevation';
import { homesteadGeometry } from './homestead/draw';
import { createHomesteadLook, createHomesteadMaterial } from './homestead/material';
import type { Point3 } from './homestead/model';
import { crownAt, homesteadMesh, placeHomestead, seenFromHomestead, standsIn, type PlacedHomestead } from './homestead/place';
import type { Imagery } from './imagery';
import { ancestor, idOf, keyOf, type Tile } from './mercator';
import type { RequestQueue } from './queue';
import { homeOf, type Snapshot } from './roofPhotos';
import { createShaper, type Shaper } from './shaper';
import type { Daylight } from './sky';
import { loadSurfaces } from './surfaces';

/** Fetches the buildings of a map tile, or null where there are none. */
export type BuildingLoader = (tile: Tile, signal: AbortSignal) => Promise<PackedBlock[] | null>;

const SHAPE_LIMIT = 260;
const FILE_LIMIT = 36;
/** The homestead is drawn with all its details within this many metres, and loses them again a bit further off. */
const CLOSE = 220;
const NO_LONGER_CLOSE = 320;
/** The shade is worked out again once the sun has moved by this many radians. */
const SHADE_LASTS = 0.03;
/** Milliseconds that buildings wait for a photo of their roofs, before they are drawn without. */
const PATIENCE = 6000;

interface File {
  /** By their ids. */
  blocks: Map<number, PackedBlock>;
  used: number;
}

interface Entry {
  block: Block;
  /** Null if there is only the homestead. */
  packed: PackedBlock | null;
  homestead: PlacedHomestead | null;
  shape: BlockShape | null;
  /** Its shape is being worked out. */
  pending: boolean;
  /** Since when it has been waiting for photos. */
  since: number;
  /** Which photos show its roofs, once that has been worked out. */
  homes: Tile[] | null;
  used: number;
}

/** What the store asks of the photos of the ground. */
type Photos = Pick<Imagery, 'pictureFor' | 'fetch' | 'texture'>;

/** Buildings of map tiles, and the blocks put on the ground so far. */
export class BuildingStore {
  readonly index = new BuildingIndex();
  private readonly load: BuildingLoader;
  private readonly elevation: Elevation;
  private readonly queue: RequestQueue;
  private readonly photos: Photos;
  /** Null once a place is known to have no buildings. */
  private readonly files = new Map<number, File | null>();
  private readonly failures = new Map<number, number>();
  private readonly blocks = new Map<number, Entry>();
  private readonly shaper: Shaper = createShaper();
  private readonly look = createHomesteadLook();
  /** The share of the lights of the evening that are on. */
  private readonly evening: IUniform<number> = { value: 0 };
  readonly walls: MeshLambertMaterial = createWallMaterial(this.evening);
  readonly homesteadMaterial: MeshLambertMaterial = createHomesteadMaterial(this.look);
  /** What the homestead looks like from afar. */
  private afar: Promise<BufferGeometry> | null = null;
  /** Where the photos of brick, plaster and so on are, until they have been asked for. */
  private surfaces: string | undefined;
  /** The homestead, if the block that it stands in is there. */
  private homestead: PlacedHomestead | null = null;
  /** Where the sun is, seen from it: east, north and up. */
  private towards: Point3 = [0.45, -0.5, 0.75];
  /** Whether the homestead, which is made up, is there too. */
  private all = false;
  private shaping = 0;
  private clock = 0;
  /** Called when a block's shape is about to be thrown away. */
  onDrop: (blockId: number, shape: BlockShape) => void = () => {};
  /** Called when a block's shape is ready to draw. */
  onShape: () => void = () => {};

  constructor(load: BuildingLoader, elevation: Elevation, queue: RequestQueue, photos: Photos, surfaces?: string) {
    this.surfaces = surfaces;
    this.load = load;
    this.elevation = elevation;
    this.queue = queue;
    this.photos = photos;
  }

  /** Whether the homestead is shown. */
  get showsMadeUp(): boolean {
    return this.all;
  }

  /** Puts in the homestead. Until somebody asks for it, there are only buildings from the map. */
  addMadeUp(): void {
    if (this.all) return;
    this.all = true;
    for (const [id, entry] of this.blocks) if (standsIn(entry.block.tile)) this.drop(id, entry);
  }

  /** Metres above sea level of the top of a tree, if the homestead has one here. */
  crownAt(u: number, v: number): number | null {
    return this.homestead && crownAt(this.homestead, u, v);
  }

  /** Whether everything about a block's surroundings is known. */
  has(block: Tile): boolean {
    const file = ancestor(block, block.z - FILE_LEVEL);
    return this.files.has(idOf(file.z, file.x, file.y));
  }

  /** Whether there are buildings in the map tile of a place, or in any of those around it. */
  anyNear({ z, x, y }: Tile): boolean {
    return [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => (this.files.get(idOf(z, x + dx, y + dy))?.blocks.size ?? 0) > 0));
  }

  /** Ask for the map tile that holds a block. */
  request(block: Tile, priority: number, keep = false): void {
    const file = ancestor(block, block.z - FILE_LEVEL);
    const id = idOf(file.z, file.x, file.y);
    if (!this.files.has(id)) this.queue.request(`buildings ${keyOf(file)}`, priority, (signal) => this.fetch(file, id, signal), keep);
  }

  private async fetch(file: Tile, id: number, signal: AbortSignal): Promise<void> {
    try {
      const ground = Elevation.covering(file, Elevation.levelFor(BLOCK_LEVEL));
      const [blocks] = await Promise.all([this.load(file, signal), ...ground.map((tile) => this.elevation.fetch(tile, signal))]);
      this.files.set(id, blocks && { blocks: new Map(blocks.map((block) => [idOf(block.tile.z, block.tile.x, block.tile.y), block])), used: ++this.clock });
    } catch (error) {
      const failures = (this.failures.get(id) ?? 0) + 1;
      this.failures.set(id, failures);
      if (failures < 3) return;
      console.warn(`No buildings for ${keyOf(file)}`, error);
      this.files.set(id, null);
    }
  }

  /** A block's buildings, put on the ground now if need be, or null if there are none (yet). */
  block(tile: Tile): Entry | null {
    const id = idOf(tile.z, tile.x, tile.y);
    let entry = this.blocks.get(id);
    if (!entry) {
      const parent = ancestor(tile, tile.z - FILE_LEVEL);
      const file = this.files.get(idOf(parent.z, parent.x, parent.y));
      const packed = file?.blocks.get(id) ?? null;
      const hasHomestead = this.all && standsIn(tile);
      // Not known yet, or nothing there.
      if (file === undefined || (!packed && !hasHomestead)) return null;
      const groundAt = (u: number, v: number) => this.elevation.atMap(u, v) ?? 0;
      if (file) file.used = ++this.clock;
      const block = packed ? placeBlock(packed, groundAt) : emptyBlock(tile);
      this.index.add(block);
      const homestead = hasHomestead ? placeHomestead(tile, groundAt) : null;
      if (homestead) {
        this.index.add(homestead.block);
        this.homestead = homestead;
      }
      entry = { block, packed, homestead, shape: null, homes: null, pending: false, since: 0, used: 0 };
      this.blocks.set(id, entry);
    }
    entry.used = ++this.clock;
    return entry;
  }

  isUnpacked(tile: Tile): boolean {
    return this.blocks.has(idOf(tile.z, tile.x, tile.y));
  }

  /** What a block looks like, or null while that is being worked out. */
  shape(tile: Tile, priority = 0): BlockShape | null {
    const entry = this.block(tile);
    if (!entry) return null;
    if (!entry.shape && !entry.pending) {
      const pictures = this.picturesFor(entry, priority);
      if (pictures) void this.prepare(idOf(tile.z, tile.x, tile.y), entry, pictures);
    }
    return entry.shape;
  }

  /** The photos that show the roofs of a block, or null while they are on their way. */
  private picturesFor(entry: Entry, priority: number): Tile[] | null {
    const { packed } = entry;
    if (!packed) return [];
    if (!entry.homes) {
      const homes = new Map<number, Tile>();
      for (const plan of packed.plans) {
        if (plan.piece || plan.roof.shape || plan.raised > 0) continue;
        const home = homeOf(plan, packed.tile, packed.size);
        homes.set(idOf(home.z, home.x, home.y), home);
      }
      entry.homes = [...homes.values()];
    }
    // Satellites see no roofs, so there is nothing to wait for.
    const all = entry.homes.filter((home) => this.photos.pictureFor(home).z === home.z);
    const missing = all.filter((home) => !this.photos.texture(home));
    if (missing.length === 0) return all;
    const now = performance.now();
    if (entry.since === 0) {
      entry.since = now;
      setTimeout(() => this.onShape(), PATIENCE + 50);
    }
    if (now - entry.since > PATIENCE) return all.filter((home) => !missing.includes(home));
    for (const home of missing) this.queue.request(`roofs ${keyOf(home)}`, priority, (signal) => this.photos.fetch(home, signal));
    return null;
  }

  private async prepare(id: number, entry: Entry, pictures: Tile[]): Promise<void> {
    entry.pending = true;
    this.shaping++;
    const { block, homestead } = entry;
    const { tile, size, plans } = entry.packed ?? { tile: block.tile, size: 1, plans: [] };
    const photos = await Promise.all(pictures.map((picture) => this.copyOf(picture)));
    const [arrays, far] = await Promise.all([
      this.shaper.block({ tile, size, plans, bases: block.buildings.map(({ base }) => base), feet: block.buildings.map(({ foot }) => foot) }, photos.filter((photo) => photo !== null)),
      homestead && this.fromAfar(),
    ]);
    this.shaping--;
    entry.pending = false;
    // It may have been thrown away in the meantime.
    if (this.blocks.get(id) !== entry) return;
    entry.shape = assembleShape(arrays, this.walls);
    settle(block, arrays);
    if (homestead && far) {
      // It comes and goes with the walls around it.
      entry.shape.walls.add(homesteadMesh(homestead, entry.shape.centre, far, this.homesteadMaterial));
      void this.loadPhotos();
    }
    this.onShape();
  }

  /** A copy of a photo to give away. */
  private async copyOf(tile: Tile): Promise<Snapshot | null> {
    const image = this.photos.texture(tile)?.image as ImageBitmap | undefined;
    if (!image || typeof createImageBitmap === 'undefined') return null;
    return createImageBitmap(image).then((bitmap) => ({ tile, bitmap }), () => null);
  }

  private fromAfar(): Promise<BufferGeometry> {
    return (this.afar ??= this.shaper.homestead('far', this.towards).then(homesteadGeometry));
  }

  /** The photos of brick, plaster and so on are only needed near the homestead, so they are not loaded before. */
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

  /** In the evening people switch on their lights, and go to bed later on. The shade moves along with the sun. */
  light({ sun, altitude, lamps, awake }: Daylight): void {
    this.look.night.value = lamps;
    this.evening.value = lamps * awake;
    if (altitude > -1 && this.homestead) this.towards = seenFromHomestead(sun);
  }

  /** Gives the homestead all its details while the eye is close, and takes them away again. */
  refine(eye: Vector3): void {
    const placed = this.homestead;
    if (!placed) return;
    const metres = eye.distanceTo(placed.spot);
    if (placed.mesh && metres < (placed.near ? NO_LONGER_CLOSE : CLOSE)) void this.detail(placed);
    else this.simplify(placed);
    void this.shade(placed);
  }

  private simplify(placed: PlacedHomestead): void {
    const { near, mesh } = placed;
    if (!near || near === 'pending') return;
    placed.near = null;
    near.geometry.dispose();
    near.material.dispose();
    if (mesh) void this.fromAfar().then((geometry) => !placed.near && Object.assign(mesh, { geometry, material: this.homesteadMaterial }));
  }

  private async detail(placed: PlacedHomestead): Promise<void> {
    if (placed.near) return;
    placed.near = 'pending';
    this.shaping++;
    const { towards } = this;
    const arrays = await this.shaper.homestead('near', towards);
    this.shaping--;
    placed.near = null;
    // It may have been thrown away in the meantime.
    if (!placed.mesh || this.homestead !== placed) return;
    placed.near = { geometry: homesteadGeometry(arrays), material: createHomesteadMaterial(this.look, arrays.shade), towards, shading: false };
    Object.assign(placed.mesh, { geometry: placed.near.geometry, material: placed.near.material });
    this.onShape();
  }

  /** Works out the shade again once the sun has moved on. */
  private async shade({ near }: PlacedHomestead): Promise<void> {
    const { towards } = this;
    if (!near || near === 'pending' || near.shading) return;
    if (towards.reduce((sum, value, i) => sum + (value - near.towards[i]!) ** 2, 0) < SHADE_LASTS ** 2) return;
    near.shading = true;
    const map = await this.shaper.shade(towards);
    near.shading = false;
    near.towards = towards;
    if (this.homestead?.near !== near) return;
    near.material.setSun(map);
    this.onShape();
  }

  private drop(id: number, { block, homestead, shape }: Entry): void {
    if (shape) {
      this.onDrop(id, shape);
      disposeShape(shape);
    }
    this.index.remove(block);
    if (homestead) {
      this.simplify(homestead);
      homestead.mesh = null;
      this.index.remove(homestead.block);
      this.homestead = null;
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

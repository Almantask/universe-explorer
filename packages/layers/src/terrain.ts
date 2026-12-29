import { BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial, Sphere, Vector3, type Texture } from 'three';
import { EQUATOR_RADIUS, locate, POLE_RADIUS, surfaceNormal, surfacePoint, type Site, type ViewState } from '@universe/engine';
import { BLOCK_LEVEL } from './buildings';
import { fix, roofMaterial } from './buildingMeshes';
import { CELL_LEVELS } from './buildingShapes';
import type { BuildingStore } from './buildingStore';
import { Elevation } from './elevation';
import type { Imagery } from './imagery';
import { ancestor, children, fromMap, idOf, keyOf, metresPerMap, tileAt, tileMetres, toMap, type Tile } from './mercator';
import type { RequestQueue } from './queue';

/** How strongly slopes catch the light. Less than 1, because the photos already contain some shading. */
const RELIEF = 0.6;
const GRID = 32;
/** The coarsest tiles ever drawn. */
const ROOT_LEVEL = 2;
/** The finest pictures anyone has. */
const FINEST_LEVEL = 21;
/** Use a sharper picture when one of its pixels would cover more than this many on screen. */
const MAX_PIXEL = 1.35;
/** From this level on, tiles are small enough on screen for buildings to matter. */
const BUILDING_LEVEL = 15;
/** Farther than this, in metres, chimneys, balconies and the like are left out. */
const DETAILS = 700;
const CACHE_LIMIT = 520;
/** While somebody looks at something small, there is no turning around to other parts of the town. */
const SPARING_LIMIT = 120;
/** At most this many new tiles, and this many new blocks of buildings unpacked, per frame. */
const TILES_PER_FRAME = 5;
const BLOCKS_PER_FRAME = 1;
/** How far mountains can rise above the horizon, as an angle at the Earth's centre. */
const MOUNTAIN_ANGLE = Math.acos(EQUATOR_RADIUS / (EQUATOR_RADIUS + 8900));

interface Node {
  tile: Tile;
  id: number;
  centre: Vector3;
  radius: number;
  /** Which heights its centre was worked out from. */
  measured: number;
  metres: number;
  /** Its picture and heights have arrived. */
  loaded: boolean;
  mesh: Mesh<BufferGeometry, MeshLambertMaterial> | null;
  picture: Tile;
  /** There may be a better picture by now, and which one that is, once it has arrived. */
  stale: boolean;
  better: Tile | null;
  /** Roofs under this tile's photo, by block. Null where there is nothing to draw. */
  roofs: Map<number, Mesh | null>;
  used: number;
}

interface Eye {
  position: Vector3;
  forward: Vector3;
  up: Vector3;
  u: number;
  v: number;
  height: number;
  horizon: number;
  halfView: number;
  pixelsPerRadian: number;
}

/** The ground: map tiles that get finer near the camera, each a small mesh with a photo on it. */
export class Terrain {
  readonly group = new Group();
  private readonly elevation: Elevation;
  private readonly imagery: Imagery;
  private readonly buildings: BuildingStore;
  private readonly queue: RequestQueue;
  private readonly nodes = new Map<number, Node>();
  private readonly shared = sharedGrid();
  private frame = 0;
  /** Whether to keep hardly more than what is in view, to leave the memory to something else. */
  sparing = false;
  private tileBudget = 0;
  private blockBudget = 0;
  private unfinished = false;
  private drawn = 0;
  private shown: Mesh[] = [];
  /** Which pictures there were when it was last looked whether any tile could have a better one. */
  private looked = 0;
  /** Whose pictures were drawn last time. */
  readonly pictures = new Set<string>();

  constructor(parts: { elevation: Elevation; imagery: Imagery; buildings: BuildingStore; queue: RequestQueue }) {
    this.elevation = parts.elevation;
    this.imagery = parts.imagery;
    this.buildings = parts.buildings;
    this.queue = parts.queue;
    this.buildings.onDrop = (id, shape) => {
      this.group.remove(shape.walls);
      for (const node of this.nodes.values()) this.dropRoof(node, id);
    };
  }

  /** Whether the ground has something to show. */
  get visible(): boolean {
    return this.drawn > 0;
  }

  /** The finest level drawn last time, and how many tiles. */
  get stats(): { finest: number; tiles: number } {
    let finest = 0;
    for (const node of this.nodes.values()) if (node.mesh?.visible) finest = Math.max(finest, node.tile.z);
    return { finest, tiles: this.drawn };
  }

  hide(): void {
    for (const mesh of this.shown) mesh.visible = false;
    this.shown = [];
    this.drawn = 0;
    this.pictures.clear();
  }

  /** Whose picture is drawn at a place, or would be from close by if it is not in view. */
  pictureAt(site: Site): string {
    for (let z = FINEST_LEVEL; z >= ROOT_LEVEL; z--) {
      const tile = tileAt(site, z);
      const node = this.nodes.get(idOf(z, tile.x, tile.y));
      if (node?.mesh?.visible) return this.imagery.sourceAt(node.picture, toMap(site));
    }
    return this.imagery.sourceAt(tileAt(site, BUILDING_LEVEL), toMap(site));
  }

  /** Choose what to draw. Returns true if more is ready than could be built in one frame. */
  update({ local, viewport, pixelsPerRadian }: ViewState): boolean {
    this.frame++;
    this.hide();
    this.tileBudget = TILES_PER_FRAME;
    this.blockBudget = BLOCKS_PER_FRAME;
    this.unfinished = false;
    const started = this.buildings.time;
    this.imagery.recheck();
    if (this.looked !== this.imagery.version) {
      this.looked = this.imagery.version;
      for (const node of this.nodes.values()) if (node.mesh) node.stale = this.imagery.outdated(node.tile, node.picture, node.mesh.material.map!);
    }

    const site = locate(local.position);
    const tanY = Math.tan(viewport.fovY / 2);
    const eye: Eye = {
      position: local.position,
      forward: new Vector3(0, 0, -1).applyQuaternion(local.orientation),
      up: local.position.clone().normalize(),
      ...toMap(site),
      height: site.height,
      horizon: Math.acos(Math.min(1, EQUATOR_RADIUS / (EQUATOR_RADIUS + Math.max(0, site.height)))) + MOUNTAIN_ANGLE,
      halfView: Math.atan(tanY * Math.hypot(1 + (2 * Math.abs(viewport.lift ?? 0)) / viewport.height, viewport.width / viewport.height)),
      pixelsPerRadian,
    };
    const cells = 2 ** ROOT_LEVEL;
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) this.visit(this.node({ z: ROOT_LEVEL, x, y }), eye, true);
    this.evict(started);
    return this.unfinished;
  }

  private node(tile: Tile): Node {
    const id = idOf(tile.z, tile.x, tile.y);
    let node = this.nodes.get(id);
    if (!node) {
      node = { tile, id, centre: new Vector3(), radius: 0, measured: -1, metres: tileMetres(tile), loaded: false, mesh: null, picture: tile, stale: false, better: null, roofs: new Map(), used: 0 };
      this.nodes.set(id, node);
    }
    // Until it is built, a place high above the sea may turn out to be somewhere else than it seemed.
    if (!node.mesh && node.measured !== this.elevation.version) this.measure(node);
    return node;
  }

  private measure(node: Node): void {
    const { tile, metres } = node;
    const cells = 2 ** tile.z;
    const place = (dx: number, dy: number) => {
      const [u, v] = [(tile.x + dx) / cells, (tile.y + dy) / cells];
      return surfacePoint(fromMap(u, v), this.elevation.atMap(u, v) ?? 0);
    };
    node.centre = place(0.5, 0.5);
    const reach = [0, 0.5, 1].flatMap((dx) => [0, 0.5, 1].map((dy) => place(dx, dy).distanceTo(node.centre)));
    node.radius = Math.max(...reach) + Math.min(8000, metres * 0.1);
    node.measured = this.elevation.version;
  }

  private visit(node: Node, eye: Eye, draw: boolean): void {
    const { tile } = node;
    if (this.beyondHorizon(node, eye)) return;
    // Coarse tiles count as used even when finer ones cover them: those cannot be shown without them.
    node.used = this.frame;
    const seen = this.inView(node, eye);
    const distance = this.distanceTo(node, eye);
    const pixel = ((node.metres / 256) * eye.pixelsPerRadian) / distance;
    // Needed even where finer tiles will cover it: its parent waits for it before giving way.
    const ready = this.ready(node);
    if ((!ready || node.stale) && (seen || tile.z <= ROOT_LEVEL + 1)) this.request(node, distance / node.metres + (seen ? 0 : 1000));

    if (seen && pixel > MAX_PIXEL && tile.z < this.imagery.deepest(tile)) {
      const below = children(tile).map((child) => this.node(child));
      // Draw the four finer tiles only once all that can be seen are here, so there are never holes.
      const complete = below.every((child) => this.ready(child) || this.beyondHorizon(child, eye) || !this.inView(child, eye));
      for (const child of below) this.visit(child, eye, draw && complete);
      if (complete) return;
    }
    if (draw && ready) this.show(node, distance);
  }

  /** Load everything about a place in advance, from coarse to fine. */
  preload(tile: Tile): void {
    for (let up = tile.z - ROOT_LEVEL; up >= 0; up--) {
      const node = this.node(ancestor(tile, up));
      if (!node.loaded) this.request(node, 500 - up, true);
    }
  }

  private request(node: Node, priority: number, keep = false): void {
    const { tile } = node;
    this.queue.request(
      `ground ${keyOf(tile)}`,
      priority,
      async (signal) => {
        const picture = this.imagery.pictureFor(tile);
        await Promise.all([this.imagery.fetch(picture, signal), ...Elevation.covering(tile).map((t) => this.elevation.fetch(t, signal))]);
        const texture = this.imagery.texture(picture);
        if (node.mesh) {
          // What is there stays until this one takes its place.
          node.stale = false;
          node.better = texture && texture !== node.mesh.material.map && picture.z >= node.picture.z ? picture : null;
          return;
        }
        node.loaded = texture !== null;
        node.picture = picture;
      },
      keep,
    );
  }

  private ready(node: Node): boolean {
    if (node.better && this.tileBudget === 0) this.unfinished = true;
    else if (node.better && node.mesh) {
      const { better } = node;
      node.better = null;
      if (this.imagery.texture(better)) {
        this.strip(node);
        [node.mesh, node.picture, node.loaded] = [null, better, true];
      }
    }
    if (node.mesh) return true;
    if (!node.loaded) return false;
    if (this.tileBudget === 0) {
      this.unfinished = true;
      return false;
    }
    const texture = this.imagery.texture(node.picture);
    if (!texture) {
      node.loaded = false;
      return false;
    }
    this.tileBudget--;
    this.build(node, texture);
    return true;
  }

  private show(node: Node, distance: number): void {
    const priority = distance / node.metres;
    // Marks the picture as recently used, too.
    this.imagery.texture(node.picture);
    this.reveal(node.mesh!);
    this.drawn++;
    for (const source of this.imagery.sourcesOf(node.picture)) this.pictures.add(source);
    if (node.tile.z < BUILDING_LEVEL) return;

    const { tile } = node;
    const blocks = tile.z < BLOCK_LEVEL ? children(tile) : [ancestor(tile, tile.z - BLOCK_LEVEL)];
    for (const block of blocks) {
      if (!this.buildings.has(block)) {
        this.buildings.request(block, priority + 1);
        continue;
      }
      if (!this.buildings.isUnpacked(block)) {
        if (this.blockBudget === 0) {
          this.unfinished = true;
          continue;
        }
        if (this.buildings.block(block)) this.blockBudget--;
      }
      const shape = this.buildings.shape(block, priority + 1.5);
      if (!shape) continue;
      if (!shape.walls.parent) this.group.add(shape.walls);
      // Several tiles may share a block: the closest decides.
      if (!shape.walls.visible || distance < DETAILS) shape.walls.geometry.setDrawRange(0, distance < DETAILS ? Infinity : shape.main);
      this.reveal(shape.walls);

      const id = idOf(block.z, block.x, block.y);
      let roof = node.roofs.get(id);
      if (roof === undefined) {
        const geometry = shape.roofs[roofPiece(tile, block)]!;
        const empty = geometry.index!.count === 0;
        roof = empty ? null : new Mesh(geometry, roofMaterial(node.mesh!.material.map!, tile, node.picture, block));
        if (roof) {
          fix(roof, shape.centre);
          roof.visible = false;
          this.group.add(roof);
        }
        node.roofs.set(id, roof);
      }
      if (roof) this.reveal(roof);
    }
  }

  private reveal(mesh: Mesh): void {
    if (mesh.visible) return;
    mesh.visible = true;
    this.shown.push(mesh);
  }

  /** Metres from the camera to the nearest part of a tile. */
  private distanceTo({ tile, centre, radius, metres }: Node, eye: Eye): number {
    if (tile.z < 6) return Math.max(eye.position.distanceTo(centre) - radius, eye.height * 0.7, metres / 1000);
    const cells = 2 ** tile.z;
    const [west, north] = [tile.x / cells, tile.y / cells];
    // The map wraps round at the date line.
    const u = eye.u + Math.round(west - eye.u);
    const near = { u: Math.min(west + 1 / cells, Math.max(west, u)), v: Math.min(north + 1 / cells, Math.max(north, eye.v)) };
    const across = Math.hypot(near.u - u, near.v - eye.v) * metresPerMap(fromMap(0.5, near.v).latitude);
    const above = Math.max(0, eye.height - (this.elevation.atMap(near.u, near.v) ?? 0));
    return Math.max(0.5, Math.hypot(across, above));
  }

  private beyondHorizon({ centre, radius }: Node, { up, horizon }: Eye): boolean {
    const angle = 2 * Math.asin(Math.min(1, up.distanceTo(scratch.copy(centre).normalize()) / 2));
    return angle > horizon + 1.6 * Math.asin(Math.min(1, radius / POLE_RADIUS));
  }

  private inView({ centre, radius }: Node, { position, forward, halfView }: Eye): boolean {
    const distance = scratch.subVectors(centre, position).length();
    if (distance <= radius) return true;
    return Math.acos(Math.min(1, Math.max(-1, scratch.dot(forward) / distance))) < halfView + Math.asin(radius / distance) + 0.05;
  }

  private build(node: Node, texture: Texture): void {
    const { tile, metres } = node;
    const cells = 2 ** tile.z;
    const finest = Elevation.levelFor(tile.z);
    const row = GRID + 1;
    const count = row * row + this.shared.rim.length;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const point = new Vector3();
    const up = new Vector3();

    // Heights at every grid point, and one step beyond each edge so slopes match those of the tiles next door.
    const wide = GRID + 3;
    const heights = new Float64Array(wide * wide);
    for (let j = 0, i = 0; j < wide; j++) {
      const v = Math.min(1, Math.max(0, (tile.y + (j - 1) / GRID) / cells));
      for (let k = 0; k < wide; k++, i++) heights[i] = this.elevation.atMap((tile.x + (k - 1) / GRID) / cells, v, finest) ?? 0;
    }
    const slope = (RELIEF * GRID) / (2 * metres);
    const east = new Vector3();
    const north = new Vector3();

    const middle = fromMap((tile.x + 0.5) / cells, (tile.y + 0.5) / cells);
    const centre = surfacePoint(middle, this.elevation.atMap((tile.x + 0.5) / cells, (tile.y + 0.5) / cells, finest) ?? 0, node.centre);
    let radius = 0;
    for (let j = 0, i = 0; j <= GRID; j++) {
      const v = (tile.y + j / GRID) / cells;
      // The map stops short of the poles, so stretch its outermost rows to meet there.
      const latitude = v <= 0 ? 90 : v >= 1 ? -90 : fromMap(0.5, v).latitude;
      for (let k = 0; k <= GRID; k++, i += 3) {
        const u = (tile.x + k / GRID) / cells;
        const site = { latitude, longitude: (u - 0.5) * 360 };
        // Subtract in 64-bit, then store the small remainder in 32-bit.
        const at = (j + 1) * wide + k + 1;
        surfacePoint(site, heights[at]!, point).sub(centre).toArray(position, i);
        surfaceNormal(site, up);
        east.set(-up.y, up.x, 0);
        // At the poles there is no east, and no slope worth showing.
        if (east.lengthSq() > 1e-9) {
          east.normalize();
          north.crossVectors(up, east);
          up.addScaledVector(east, (heights[at - 1]! - heights[at + 1]!) * slope).addScaledVector(north, (heights[at + wide]! - heights[at - wide]!) * slope).normalize();
        }
        up.toArray(normal, i);
        radius = Math.max(radius, point.length());
      }
    }
    // A skirt hangs from the edges to hide cracks between coarse and fine tiles.
    const drop = metres * 0.04 + 6;
    const down = surfaceNormal(middle).negate();
    this.shared.rim.forEach((source, n) => {
      const to = (row * row + n) * 3;
      up.fromArray(normal, source * 3).toArray(normal, to);
      point.fromArray(position, source * 3).addScaledVector(down, drop).toArray(position, to);
    });
    node.radius = radius + drop;

    const geometry = new BufferGeometry();
    geometry.setIndex(this.shared.index);
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 3));
    geometry.setAttribute('uv', this.uvFor(tile, node.picture));
    geometry.boundingSphere = new Sphere(new Vector3(), node.radius);
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ map: texture }));
    fix(mesh, centre);
    mesh.visible = false;
    this.group.add(mesh);
    node.mesh = mesh;
  }

  /** Which part of the picture a tile shows: all of it, unless the picture is a coarser tile's. */
  private uvFor(tile: Tile, picture: Tile): BufferAttribute {
    if (picture.z === tile.z) return this.shared.uv;
    const scale = 2 ** (picture.z - tile.z);
    const [x, y] = [tile.x * scale - picture.x, tile.y * scale - picture.y];
    const uv = Float32Array.from(this.shared.uv.array as Float32Array, (value, i) => (i % 2 ? y : x) + value * scale);
    return new BufferAttribute(uv, 2);
  }

  private dropRoof(node: Node, block: number): void {
    const roof = node.roofs.get(block);
    node.roofs.delete(block);
    if (!roof) return;
    this.group.remove(roof);
    (roof.material as MeshLambertMaterial).dispose();
  }

  /** Takes a tile and its roofs out of the scene. */
  private strip(node: Node): void {
    for (const block of [...node.roofs.keys()]) this.dropRoof(node, block);
    this.group.remove(node.mesh!);
    node.mesh!.geometry.dispose();
    node.mesh!.material.dispose();
  }

  private evict(started: number): void {
    this.buildings.evict(started);
    const built = [...this.nodes.values()].filter((node) => node.mesh);
    const limit = this.sparing ? SPARING_LIMIT : CACHE_LIMIT;
    if (built.length > limit) {
      const old = built.filter((node) => node.used !== this.frame && node.tile.z > ROOT_LEVEL).sort((a, b) => a.used - b.used);
      for (const node of old.slice(0, built.length - limit)) {
        this.strip(node);
        this.nodes.delete(node.id);
      }
      const inUse = new Set([...this.nodes.values()].map((node) => node.mesh?.material.map));
      this.imagery.evict((texture) => inUse.has(texture), limit);
    }
    if (this.nodes.size > CACHE_LIMIT * 6) {
      for (const [id, node] of this.nodes) if (!node.mesh && !node.loaded && node.tile.z > ROOT_LEVEL) this.nodes.delete(id);
    }
  }
}

const scratch = new Vector3();

/** Which stored piece of a block's roofs a tile needs. */
function roofPiece(tile: Tile, block: Tile): number {
  const finer = tile.z - block.z - CELL_LEVELS;
  if (finer < 0) return 0;
  const side = 2 ** CELL_LEVELS;
  const cell = ancestor(tile, finer);
  return 1 + (cell.y - block.y * side) * side + (cell.x - block.x * side);
}

/** The parts of a tile's mesh that are the same for every tile. */
function sharedGrid(): { index: BufferAttribute; uv: BufferAttribute; rim: number[] } {
  const row = GRID + 1;
  const index: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j <= GRID; j++) for (let k = 0; k <= GRID; k++) uv.push(k / GRID, j / GRID);
  for (let j = 0; j < GRID; j++) {
    for (let k = 0; k < GRID; k++) {
      const a = j * row + k;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  // Round the edge anticlockwise, starting in the south-west.
  const rim: number[] = [];
  for (let k = 0; k < GRID; k++) rim.push(GRID * row + k);
  for (let j = GRID; j > 0; j--) rim.push(j * row + GRID);
  for (let k = GRID; k > 0; k--) rim.push(k);
  for (let j = 0; j < GRID; j++) rim.push(j * row);
  rim.forEach((a, n) => {
    const next = (n + 1) % rim.length;
    const b = rim[next]!;
    const [below, belowNext] = [row * row + n, row * row + next];
    index.push(a, below, b, b, below, belowNext);
    uv.push(uv[a * 2]!, uv[a * 2 + 1]!);
  });
  return { index: new BufferAttribute(new Uint16Array(index), 1), uv: new BufferAttribute(new Float32Array(uv), 2), rim };
}

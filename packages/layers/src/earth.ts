import { Group, Mesh, MeshLambertMaterial, Quaternion, SphereGeometry, Vector3, type Object3D, type Scene } from 'three';
import {
  EQUATOR_RADIUS,
  facingAxes,
  levelAxes,
  locate,
  POLE_RADIUS,
  surfaceNormal,
  surfacePoint,
  type Site,
  type ViewState,
} from '@universe/engine';
import { BLOCK_LEVEL, FILE_LEVEL, type Building, type MapPoint } from './buildings';
import { sampleMeshes } from './buildingMeshes';
import { BuildingStore, type BuildingLoader } from './buildingStore';
import { Elevation, type HeightLoader } from './elevation';
import { Imagery, type ImageLayer } from './imagery';
import type { Landmark } from './landmarks/landmark';
import { baseOf, frontOf, modelsShown, shapeOf } from './landmarks/place';
import { fromMap, metresPerMap, tileAt, toMap, type Tile } from './mercator';
import { RequestQueue } from './queue';
import { Sky } from './sky';
import { skyline } from './skyline';
import { Terrain } from './terrain';

/** Keep this far from walls, in metres. */
const WALL_MARGIN = 0.35;
/** Eye height of the points people look at: a door, or a spot on the ground. */
const LOOK_HEIGHT = 1.6;
/** Metres from the middle of a landmark with a yard to its fence, or a little further. */
const YARD = 19;
/** Buildings matter below this height above the ground, in metres. */
const BUILDING_REACH = 400;
/** Landmarks are named from where they are at least this tall for their distance, this many metres above their tops. */
const NAMED_FROM = 1 / 60;
const NAME_GAP = 0.6;
/** Below this size on screen, one plain ball is enough. */
const BALL_PIXELS = 40;

export interface EarthOptions {
  heights: HeightLoader;
  images: ImageLayer[];
  buildings: BuildingLoader;
  /** Photos of brick, plaster and so on, made by pipeline/surfaces.py. */
  surfaces?: string;
}

/** Something on Earth to look at, in the planet frame. */
export interface Spot {
  position: Vector3;
  /** Turns level axes, with z up, into the planet frame. */
  axes: Quaternion;
  /** The name of the building, if it is one and has one. */
  name: string;
  kind: 'ground' | 'building';
  /** On a wall, so it can only be seen from the front. */
  onWall: boolean;
  lowestPitch: (yaw: number, log: number) => number;
}

/** Enough to find a spot again exactly. */
export interface PlacedSpot extends Site {
  /** Metres above sea level. */
  height: number;
  /** Degrees clockwise from north that its wall faces, or null if it is not on one. */
  facing: number | null;
}

/** Draws the ground and buildings in place of our own. */
export interface StandIn {
  readonly group: Object3D;
  /** Whether it is still loading. */
  readonly busy: boolean;
  onChange: () => void;
  /** Whether it has enough to show here. If not, our own are drawn. */
  update(view: ViewState, site: Site & { height: number }, daylight: boolean): boolean;
}

/** The real Earth: terrain, photos and buildings, and answers about where they are. */
export class Earth {
  readonly group = new Group();
  readonly elevation: Elevation;
  readonly buildings: BuildingStore;
  readonly terrain: Terrain;
  private readonly queue = new RequestQueue();
  private readonly sky = new Sky();
  private readonly ball: Mesh;
  private stand: StandIn | null = null;
  /** Whether the stand-in was drawn last time. Clicks and walls still go by our own data. */
  replaced = false;
  /** Places, in the planet frame, where our own ground is always drawn. */
  keepsOwn: (position: Vector3) => boolean = () => false;
  /** Something new has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};

  constructor({ heights, images, buildings, surfaces }: EarthOptions) {
    this.elevation = new Elevation(heights);
    this.buildings = new BuildingStore(buildings, this.elevation, this.queue, surfaces);
    const imagery = new Imagery(images);
    imagery.onRetry = () => this.onChange();
    this.terrain = new Terrain({ elevation: this.elevation, imagery, buildings: this.buildings, queue: this.queue });
    this.queue.onDone = () => this.onChange();
    this.buildings.onShape = () => this.onChange();
    this.ball = new Mesh(new SphereGeometry(1, 64, 48), new MeshLambertMaterial({ color: 0x24404f }));
    // Just inside the ground, so it never shows through.
    this.ball.scale.set(EQUATOR_RADIUS, EQUATOR_RADIUS, POLE_RADIUS).multiplyScalar(0.995);
    this.group.add(this.ball, this.terrain.group, this.sky.mesh, this.sky.glow, ...sampleMeshes(this.buildings.walls, this.buildings.landmarks));
  }

  /** Always day near the ground, or a clear night with the stars out. */
  get daylight(): boolean {
    return this.sky.daylight;
  }

  set daylight(on: boolean) {
    this.sky.daylight = on;
    this.onChange();
  }

  /** Something to draw the ground and buildings in place of our own, or null. */
  get standIn(): StandIn | null {
    return this.stand;
  }

  set standIn(next: StandIn | null) {
    if (this.stand) this.group.remove(this.stand.group);
    this.stand = next;
    if (next) {
      this.group.add(next.group);
      next.onChange = () => this.onChange();
    }
    this.onChange();
  }

  /** Whether nothing beyond the air can be seen from this many metres up. */
  hidesStars(height: number): boolean {
    return this.sky.hidesStars(height);
  }

  get busy(): boolean {
    return this.queue.busy || this.buildings.busy || (this.stand?.busy ?? false);
  }

  /** Set a scene up the way it is when seen from the ground. */
  prepare(scene: Scene): void {
    scene.fog = this.sky.fog;
  }

  /** Get a place ready before anyone arrives there. */
  preload(site: Site): void {
    this.terrain.preload(tileAt(site, 16));
    const block = tileAt(site, BLOCK_LEVEL);
    this.buildings.request(block, 900, true);
    this.queue.flush();
  }

  /** Whether any buildings are known to stand within about 2 km of a place. */
  hasBuildingsNear(site: Site): boolean {
    return this.buildings.anyNear(tileAt(site, FILE_LEVEL));
  }

  /** Whether everything is known about the ground and buildings at a place. */
  knows(site: Site): boolean {
    return this.buildings.has(tileAt(site, BLOCK_LEVEL)) && Elevation.covering(tileAt(site, BLOCK_LEVEL)).every((tile) => this.elevation.has(tile));
  }

  update(view: ViewState): void {
    const { position } = view.local;
    const small = (EQUATOR_RADIUS / position.length()) * view.pixelsPerRadian < BALL_PIXELS;
    let unfinished = false;
    if (small) {
      this.terrain.hide();
    } else {
      const waiting = this.surround(position);
      unfinished = this.terrain.update(view) || waiting;
      this.buildings.night = !this.daylight;
      this.buildings.refine(position);
    }
    this.ball.visible = small || !this.terrain.visible;
    const site = locate(position);
    const loaded = !small && this.stand?.update(view, site, this.daylight) === true;
    this.replaced = loaded && !this.keepsOwn(position);
    if (this.stand) this.stand.group.visible = this.replaced;
    this.terrain.group.visible = !this.replaced;
    this.sky.update(view, surfaceNormal(site), site.height);
    this.queue.flush();
    if (unfinished) this.onChange();
  }

  /**
   * Make sure the ground and buildings right around the camera are known,
   * wherever it looks. Returns true if some are still to be unpacked.
   */
  private surround(position: Vector3): boolean {
    const site = locate(position);
    if (site.height > 20_000) return false;
    for (const tile of Elevation.covering(tileAt(site, BLOCK_LEVEL))) {
      if (!this.elevation.has(tile)) this.queue.request(`heights ${tile.z}/${tile.x}/${tile.y}`, -1, (signal) => this.elevation.fetch(tile, signal));
    }
    if (site.height - this.groundAt(site) > BUILDING_REACH) return false;
    const here = tileAt(site, BLOCK_LEVEL);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const block = { z: BLOCK_LEVEL, x: here.x + dx, y: here.y + dy };
      if (!this.buildings.has(block)) {
        this.buildings.request(block, 0);
      } else {
        const known = this.buildings.isUnpacked(block);
        this.buildings.block(block);
        // One per frame, nearest first, to keep things smooth.
        if (!known && this.buildings.isUnpacked(block)) return true;
      }
    }
    return false;
  }

  // --- Where things are ----------------------------------------------------

  /** Metres above sea level of the bare ground. */
  groundAt(site: Site): number {
    return this.elevation.at(site) ?? 0;
  }

  /** Metres above sea level of the level that a landmark is built on. */
  baseOf(landmark: Landmark): number {
    return baseOf(landmark, (u, v) => this.elevation.atMap(u, v) ?? 0);
  }

  /** Metres above sea level of the roof or ground at a place on the map. */
  private readonly surfaceAt = (u: number, v: number): number => {
    const ground = this.elevation.atMap(u, v) ?? 0;
    return Math.max(ground, this.buildings.index.roofAt(u, v) ?? ground);
  };

  /** The same with the tops of trees, which can be flown through but hide what is behind them. */
  private readonly screenAt = (u: number, v: number): number => Math.max(this.surfaceAt(u, v), this.buildings.crownAt(u, v) ?? -Infinity);

  /** From which pitch nothing around a place is in the way, by yaw and log distance. `axes` are level ones there. */
  outlook(position: Vector3, axes: Quaternion): Spot['lowestPitch'] {
    this.loadAround(tileAt(locate(position), BLOCK_LEVEL));
    return skyline(position, axes, this.screenAt);
  }

  /** Puts in the models that are made up. Until then, everything on Earth is real. */
  showMadeUp(): void {
    if (this.buildings.showsMadeUp) return;
    this.buildings.addMadeUp();
    this.onChange();
  }

  /** What is directly below a point, and how far. */
  below(position: Vector3): { up: Vector3; altitude: number } {
    const { site, point, ground } = this.place(position);
    let altitude = point.height - ground;
    if (altitude < BUILDING_REACH) {
      const roof = this.buildings.index.roofAt(point.u, point.v);
      if (roof !== null && point.height > roof - 1) altitude = Math.min(altitude, point.height - roof);
    }
    return { up: surfaceNormal(site), altitude };
  }

  /** Metres to the nearest ground, roof or wall. */
  clearance(position: Vector3): number {
    const { point, ground } = this.place(position);
    const altitude = point.height - ground;
    return altitude > BUILDING_REACH ? altitude : this.buildings.index.distance(point, Math.max(0.5, altitude));
  }

  /** Metres from a place on the ground to the nearest building, up to `reach`, or 0 inside one. */
  roomAt(site: Site, reach: number): number {
    const { u, v } = toMap(site);
    return this.buildings.index.at(u, v) ? 0 : this.buildings.index.distance({ u, v, height: this.groundAt(site) }, reach);
  }

  /** The nearest point that is not inside a building or right up against one. */
  keepOut(position: Vector3): Vector3 {
    let at = position;
    for (let i = 0; i < 8; i++) {
      const { site, point, ground } = this.place(at);
      if (point.height - ground > BUILDING_REACH) return at;
      const way = this.buildings.index.wayOut(point, WALL_MARGIN);
      if (!way) return at;
      const up = surfaceNormal(site);
      const { east, north } = compass(up);
      at = at.clone().addScaledVector(east, way.east).addScaledVector(north, -way.south).addScaledVector(up, way.up);
    }
    return at;
  }

  /** Metres along a line of sight to the ground or a building, or null if it hits nothing. */
  raycast(origin: Vector3, direction: Vector3): number | null {
    let t = 0;
    const height = locate(origin).height;
    if (height > 20_000) {
      const far = intersectEllipsoid(origin, direction, 0);
      if (far === null) return null;
      // Skip the empty part, then feel the way through the last stretch.
      t = Math.max(0, intersectEllipsoid(origin, direction, 9000) ?? far);
    }
    const at = new Vector3();
    for (let step = 0; step < 1500; step++) {
      at.copy(origin).addScaledVector(direction, t);
      const free = this.clearance(at);
      const { altitude } = this.below(at);
      if (altitude <= 0.1 || free <= 0.1 || this.inside(at)) return t;
      const { height: here } = locate(at);
      if (here > 9500 && step > 0 && at.dot(direction) > 0) return null;
      t += Math.max(0.08, Math.min(free, altitude) * 0.6);
    }
    return null;
  }

  /** Whether a building stands in front of something in the sky. Much quicker than `raycast`, but it can miss a chimney. */
  hidesSky(origin: Vector3, direction: Vector3): boolean {
    const rise = direction.dot(surfaceNormal(locate(origin)));
    const at = new Vector3();
    for (let t = 1; t < 600 && t * rise < 120; t += Math.max(1, t / 40)) {
      if (this.inside(at.copy(origin).addScaledVector(direction, t))) return true;
    }
    return false;
  }

  private inside(position: Vector3): boolean {
    return this.buildings.index.contains(this.place(position).point);
  }

  private place(position: Vector3): { site: Site; point: MapPoint; ground: number } {
    const { latitude, longitude, height } = locate(position);
    const site = { latitude, longitude };
    const { u, v } = toMap(site);
    return { site, point: { u, v, height }, ground: this.elevation.atMap(u, v) ?? 0 };
  }

  /** The building that a spot is on, if any. */
  buildingAt({ position, onWall }: Pick<Spot, 'position' | 'onWall'>): Building | null {
    const { site, point } = this.place(position);
    this.loadAround(tileAt(site, BLOCK_LEVEL));
    const { index } = this.buildings;
    return index.at(point.u, point.v) ?? (onWall ? (index.wallNear(point, 0.6)?.building ?? null) : null);
  }

  // --- Things to look at ---------------------------------------------------

  /** A place by coordinates: the front of a building if there is one, or a spot on the ground. */
  spotAt(site: Site): Spot {
    const block = tileAt(site, BLOCK_LEVEL);
    this.loadAround(block);
    const { u, v } = toMap(site);
    const landmark = this.landmarkAt(site);
    if (landmark) return this.onLandmark(landmark);
    const building = this.buildings.index.at(u, v);
    const front = building && this.buildings.index.frontOf(building);
    if (building && front) return this.onWall(front.u, front.v, LOOK_HEIGHT, front.facing, building.name);
    return this.onSurface(site, building?.name ?? '');
  }

  /** A spot exactly where it was before: `height` metres above sea level, and on a wall if it faces somewhere, in degrees clockwise from north. */
  spotFrom({ latitude, longitude, height, facing }: PlacedSpot): Spot {
    const up = surfaceNormal({ latitude, longitude });
    const position = surfacePoint({ latitude, longitude }, height);
    if (facing === null) {
      const axes = levelAxes(up);
      return { position, axes, name: '', kind: 'ground', onWall: false, lowestPitch: skyline(position, axes, this.surfaceAt) };
    }
    const { east, north } = compass(up);
    const angle = (facing * Math.PI) / 180;
    const axes = facingAxes(up, east.multiplyScalar(Math.sin(angle)).addScaledVector(north, Math.cos(angle)));
    return { position, axes, name: '', kind: 'building', onWall: true, lowestPitch: skyline(position, axes, this.surfaceAt) };
  }

  /** What `spotFrom` needs to find a spot again. */
  placeSpot({ position, axes, onWall }: Pick<Spot, 'position' | 'axes' | 'onWall'>): PlacedSpot {
    const { latitude, longitude, height } = locate(position);
    if (!onWall) return { latitude, longitude, height, facing: null };
    const { east, north } = compass(surfaceNormal({ latitude, longitude }));
    const outward = new Vector3(0, -1, 0).applyQuaternion(axes);
    return { latitude, longitude, height, facing: ((Math.atan2(outward.dot(east), outward.dot(north)) * 180) / Math.PI + 360) % 360 };
  }

  /** What a line of sight hit, `metres` along it. */
  spotHit(origin: Vector3, direction: Vector3, metres: number): Spot {
    const position = origin.clone().addScaledVector(direction, metres);
    const { site, point, ground } = this.place(position);
    this.loadAround(tileAt(site, BLOCK_LEVEL));
    const wall = this.buildings.index.wallNear(point, 0.4);
    const roof = this.buildings.index.roofAt(point.u, point.v);
    const name = this.buildings.index.at(point.u, point.v)?.name ?? wall?.building.name ?? '';
    if (wall && point.height > ground + 0.5 && point.height < wall.building.top - 0.3 && (roof === null || point.height < roof - 0.3)) {
      const scale = 2 ** BLOCK_LEVEL * wall.building.block.metres;
      return this.onWall(point.u + wall.east / scale, point.v + wall.south / scale, Math.max(LOOK_HEIGHT, point.height - ground), wall.facing, name);
    }
    return this.onSurface(site, name);
  }

  /** The landmark at a place, as far as is known. */
  landmarkAt(site: Site): Landmark | null {
    const shown = modelsShown(this.buildings.showsMadeUp);
    const named = shown.find(({ site: { latitude, longitude } }) => latitude === site.latitude && longitude === site.longitude);
    const { u, v } = toMap(site);
    return named ?? this.buildings.index.at(u, v)?.landmark ?? shown.find((landmark) => landmark.yard && this.isOnYard(landmark, u, v)) ?? null;
  }

  /** Whether a place is on the ground that belongs to a landmark, about as wide as its outer walls or fences are apart. */
  private isOnYard({ site }: Landmark, u: number, v: number): boolean {
    const middle = toMap(site);
    return Math.hypot(u - middle.u, v - middle.v) * metresPerMap(site.latitude) < YARD;
  }

  /** The real landmarks drawn around, the most striking first, with a point just above each and how far away that is. */
  landmarksNear(position: Vector3): { landmark: Landmark; top: Vector3; metres: number }[] {
    return [...this.buildings.placed]
      .filter(({ mesh, landmark }) => mesh?.parent?.visible && landmark.placedBy !== 'nobody')
      .map(({ landmark, base }) => {
        const top = surfacePoint(landmark.site, base + shapeOf(landmark).height + NAME_GAP);
        const metres = top.distanceTo(position);
        return { landmark, top, metres, size: shapeOf(landmark).height / metres };
      })
      .filter(({ size }) => size > NAMED_FROM)
      .sort((a, b) => b.size - a.size);
  }

  /** Whether nothing stands between a point and the top of a landmark. */
  sees(position: Vector3, { landmark, top, metres }: { landmark: Landmark; top: Vector3; metres: number }): boolean {
    return this.isClear(position, top, Math.min(80, Math.ceil(metres / 2)), (at) => this.buildings.index.hides(at, landmark));
  }

  /** Whether nothing stands between a point and something small near the ground. Much quicker than `raycast`, which creeps along the ground. */
  seesThing(position: Vector3, top: Vector3): boolean {
    return this.isClear(position, top, Math.min(160, Math.ceil(position.distanceTo(top) * 2)), (at) => this.buildings.index.contains(at));
  }

  private isClear(position: Vector3, target: Vector3, steps: number, blocked: (at: MapPoint) => boolean): boolean {
    const [from, to] = [this.place(position).point, this.place(target).point];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      // Over a few kilometres, a straight line on the map is as good as a real one.
      const at = { u: from.u + (to.u - from.u) * t, v: from.v + (to.v - from.v) * t, height: from.height + (to.height - from.height) * t };
      if (blocked(at)) return false;
      // The ground has no sharp edges, so it needs fewer looks.
      if (i % 4 === 0 && at.height < (this.elevation.atMap(at.u, at.v) ?? 0)) return false;
    }
    return true;
  }

  /** In front of a landmark, halfway up, so that all of it is in view. */
  private onLandmark(landmark: Landmark): Spot {
    const { u, v } = toMap(landmark.site);
    if (landmark.yard) {
      const [x, y, z] = landmark.yard;
      const axes = levelAxes(surfaceNormal(landmark.site)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (landmark.axis * Math.PI) / 180));
      const position = surfacePoint(landmark.site, this.baseOf(landmark)).add(new Vector3(x, y, z).applyQuaternion(axes));
      return { position, axes, name: landmark.name, kind: 'ground', onWall: false, lowestPitch: skyline(position, axes, this.screenAt) };
    }
    const { east, north, facing } = frontOf(landmark);
    const scale = metresPerMap(landmark.site.latitude);
    return this.onWall(u + east / scale, v - north / scale, Math.max(LOOK_HEIGHT, shapeOf(landmark).height * 0.45), facing, landmark.name);
  }

  private loadAround(block: Tile): void {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.buildings.block({ ...block, x: block.x + dx, y: block.y + dy });
  }

  private onSurface(site: Site, name: string): Spot {
    const { u, v } = toMap(site);
    const position = surfacePoint(site, this.surfaceAt(u, v) + LOOK_HEIGHT);
    const axes = levelAxes(surfaceNormal(site));
    const kind = this.buildings.index.at(u, v) ? 'building' : 'ground';
    return { position, axes, name, kind, onWall: false, lowestPitch: skyline(position, axes, this.surfaceAt) };
  }

  private onWall(u: number, v: number, height: number, facing: { east: number; south: number }, name: string): Spot {
    const site = fromMap(u, v);
    const up = surfaceNormal(site);
    const { east, north } = compass(up);
    const outward = east.multiplyScalar(facing.east).addScaledVector(north, -facing.south);
    const position = surfacePoint(site, (this.elevation.atMap(u, v) ?? 0) + height);
    const axes = facingAxes(up, outward);
    return { position, axes, name, kind: 'building', onWall: true, lowestPitch: skyline(position, axes, this.surfaceAt) };
  }
}

function compass(up: Vector3): { east: Vector3; north: Vector3 } {
  const east = new Vector3(-up.y, up.x, 0);
  if (east.lengthSq() < 1e-12) east.set(0, 1, 0);
  east.normalize();
  return { east, north: new Vector3().crossVectors(up, east) };
}

/** Metres along a line to the Earth's surface raised by some height, or null if it misses. */
function intersectEllipsoid(origin: Vector3, direction: Vector3, height: number): number | null {
  const squash = (EQUATOR_RADIUS + height) / (POLE_RADIUS + height);
  const o = new Vector3(origin.x, origin.y, origin.z * squash);
  const d = new Vector3(direction.x, direction.y, direction.z * squash);
  const [a, b, c] = [d.lengthSq(), o.dot(d), o.lengthSq() - (EQUATOR_RADIUS + height) ** 2];
  const root = b * b - a * c;
  if (root < 0) return null;
  const t = (-b - Math.sqrt(root)) / a;
  return t > 0 ? t : null;
}

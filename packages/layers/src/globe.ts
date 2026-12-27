import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { ViewState } from '@universe/engine';
import { loadBitmap, toTexture } from './imagery';
import type { RequestQueue } from './queue';
import { SHEET_STEPS, type Relief } from './relief';

const GRID = 16;
/** Coarser pieces are never drawn, so the outline stays round. */
const MIN_LEVEL = 2;
const MAX_LEVEL = 15;
/** Split a piece when its flat facets miss the true curve by more than this on screen. */
const MAX_ERROR_PIXELS = 0.35;
/** Split a piece when one pixel of its picture covers more than this many on screen. */
const MAX_TEXEL_PIXELS = 1.4;
const PICTURE_PIXELS = 256;
/** How far real ground strays from a flat facet, as a share of its size, and by how many pixels it may. */
const BUMPINESS = 0.05;
const MAX_BUMP_PIXELS = 1.5;
/** How strongly slopes catch the light. Less than 1, because the photos already contain some shading. */
const SLOPES = 0.7;
/** The finest sheet of heights is used up at this many levels below its own. */
const SHEET_LEVELS = Math.log2(SHEET_STEPS / GRID);
/** Ground this much below the average, as a share of the radius, makes a world lumpy. */
const LUMPY = 0.02;
const PIECE_LIMIT = 1200;
const PICTURE_LIMIT = 250;
/** Below this size on screen, one plain ball is enough. */
const BALL_PIXELS = 12;
const BALL = new SphereGeometry(1, 48, 32);

/**
 * A map of a whole planet, cut into squares of longitude and latitude. Level 0
 * has two, each 180 degrees across, starting at 180 degrees west. Row 0 is north.
 */
export interface GlobeMap {
  maxLevel: number;
  load(level: number, column: number, row: number, signal: AbortSignal): Promise<ImageBitmap>;
}

export function tiledMap(maxLevel: number, url: (level: number, column: number, row: number) => string): GlobeMap {
  return { maxLevel, load: (level, column, row, signal) => loadBitmap(url(level, column, row), signal) };
}

/** One picture of the whole planet, cut up here. Twice as wide as it is high. */
export function wholeMap(url: string): GlobeMap {
  let whole: Promise<ImageBitmap> | null = null;
  return {
    maxLevel: 2,
    async load(level, column, row, signal) {
      // Kept for good, because it is small.
      whole ??= loadBitmap(url, signal);
      whole.catch(() => (whole = null));
      const image = await whole;
      const size = image.height / 2 ** level;
      return createImageBitmap(image, column * size, row * size, size, size, { resizeWidth: PICTURE_PIXELS, resizeHeight: PICTURE_PIXELS, resizeQuality: 'high' });
    },
  };
}

/** Squares of 90 degrees cut out of a map, by their address, and how many are being cut up right now. The last used come last. */
const squares = new Map<string, { image: Promise<ImageBitmap>; busy: number }>();
/** As many as show half of a world at once. They are large, so all worlds share them. */
const SQUARE_LIMIT = 6;

/** The same map as one small picture of everything, and eight large ones of 90 degrees each, all cut up here. */
export function squaredMap(maxLevel: number, whole: string, square: (column: number, row: number) => string): GlobeMap {
  const coarse = wholeMap(whole);
  return {
    maxLevel,
    async load(level, column, row, signal) {
      if (level < 2) return coarse.load(level, column, row, signal);
      const parts = 2 ** (level - 1);
      const url = square(Math.floor(column / parts), Math.floor(row / parts));
      const found = squares.get(url) ?? { image: loadBitmap(url, signal), busy: 0 };
      squares.delete(url);
      squares.set(url, found);
      found.busy++;
      try {
        const image = await found.image;
        const size = image.height / parts;
        return await createImageBitmap(image, (column % parts) * size, (row % parts) * size, size, size);
      } catch (error) {
        squares.delete(url);
        throw error;
      } finally {
        found.busy--;
        for (const [other, { image, busy }] of [...squares].slice(0, Math.max(0, squares.size - SQUARE_LIMIT))) {
          if (busy > 0) continue;
          squares.delete(other);
          void image.then((bitmap) => bitmap.close(), () => {});
        }
      }
    },
  };
}

/** Part of the surface: 180 / 2^across degrees of longitude by 180 / 2^down degrees of latitude. */
interface Patch {
  across: number;
  down: number;
  column: number;
  row: number;
}

interface Piece {
  mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  picture: string | null;
  /** The level of the heights it was built from. */
  detail: number;
  used: number;
}

interface Picture {
  material: MeshLambertMaterial;
  used: number;
}

/**
 * A planet covered in photographs, smooth or with real mountains, split into
 * pieces that get finer near the camera. Each piece keeps a 64-bit centre and stores its corners relative to it.
 */
export class Globe {
  readonly group = new Group();
  private readonly name: string;
  private readonly radius: number;
  /** The poles are this much closer to the centre than the equator is, as a share of it. */
  private readonly squash: number;
  private readonly map: GlobeMap;
  private readonly queue: RequestQueue;
  private readonly relief: Relief | null;
  private readonly pieces = new Map<string, Piece>();
  private readonly pictures = new Map<string, Picture>();
  private disposed = false;
  private readonly failed = new Set<string>();
  private readonly plain: MeshLambertMaterial;
  private readonly ball: Mesh;
  private readonly index: BufferAttribute;
  /** Corners round the edge, which a skirt hangs from to hide cracks between fine and coarse pieces. */
  private readonly rim: number[];
  private clock = 0;

  constructor(options: { name: string; radius: number; flattening: number; color: number; map: GlobeMap; queue: RequestQueue; relief?: Relief | null }) {
    this.name = options.name;
    this.radius = options.radius;
    this.squash = 1 - options.flattening;
    this.map = options.map;
    this.queue = options.queue;
    this.relief = options.relief ?? null;
    ({ index: this.index, rim: this.rim } = gridIndex(this.relief !== null));
    this.plain = new MeshLambertMaterial({ color: new Color(options.color) });
    this.ball = new Mesh(BALL, this.plain);
    this.ball.scale.setScalar(options.radius);
    // Everything inside is a perfect ball; the group flattens it.
    this.group.scale.z = this.squash;
    this.group.add(this.ball);
  }

  /** Call before drawing. The queue still has to be flushed afterwards. */
  update({ local, pixelsPerRadian }: ViewState): void {
    this.clock++;
    const camera = local.position.clone();
    camera.z /= this.squash;
    const distance = camera.length();
    this.ball.visible = (this.radius / distance) * pixelsPerRadian < BALL_PIXELS;
    if (!this.ball.visible) {
      this.relief?.wake();
      const highest = this.relief?.highest ?? 0;
      const height = Math.max(distance - this.radius - (this.relief?.at(camera) ?? 0), 0.1);
      // Mountains show above the horizon.
      const solid = this.solid;
      const horizon = Math.acos(solid / Math.max(solid, distance)) + Math.acos(solid / Math.max(solid, this.radius + highest));
      const up = camera.clone().normalize();
      for (let column = 0; column < 2; column++) this.visit({ across: 0, down: 0, column, row: 0 }, camera, up, height, horizon, pixelsPerRadian);
    }
    for (const piece of this.pieces.values()) piece.mesh.visible = piece.used === this.clock;
    this.evict();
  }

  /** The radius of a ball that hides what is behind it. Small worlds are so lumpy that one can see past where a round one would end. */
  private get solid(): number {
    const lowest = this.relief?.lowest ?? 0;
    return lowest < -LUMPY * this.radius ? this.radius + lowest : this.radius;
  }

  /** Frees everything. The globe cannot be used after that. */
  dispose(): void {
    this.disposed = true;
    for (const { mesh } of this.pieces.values()) mesh.geometry.dispose();
    for (const { material } of this.pictures.values()) {
      (material.map!.image as ImageBitmap).close();
      material.map!.dispose();
      material.dispose();
    }
    this.plain.dispose();
    this.pieces.clear();
    this.pictures.clear();
    this.group.clear();
  }

  private visit(patch: Patch, camera: Vector3, up: Vector3, height: number, horizon: number, scale: number): void {
    const { across, down, column, row } = patch;
    const [middle, reach, widest] = extent(patch);
    if (angleBetween(up, middle) > horizon + reach) return;

    const tall = Math.PI / 2 ** down;
    const facet = (Math.max(tall, widest) / GRID) * this.radius;
    const middleHeight = this.relief?.at(middle) ?? 0;
    const away = Math.max(camera.distanceTo(middle.multiplyScalar(this.radius + middleHeight)) - reach * this.radius, height);
    const bend = (facet ** 2 / (8 * this.radius) / away) * scale;
    const texel = ((facet * GRID) / PICTURE_PIXELS / away) * scale;
    let split = down < MIN_LEVEL || (down < MAX_LEVEL && (bend > MAX_ERROR_PIXELS || (Math.min(across, down) < this.map.maxLevel && texel > MAX_TEXEL_PIXELS)));
    let detail = -1;
    let thin = false;
    if (this.relief && down >= MIN_LEVEL) {
      const bumpy = ((facet * BUMPINESS) / away) * scale > MAX_BUMP_PIXELS;
      const place = { x: column / 2 ** across, y: row / 2 ** down };
      const { loaded, finest } = this.relief.detail(
        place,
        { x: place.x + 1 / 2 ** across, y: place.y + 1 / 2 ** down },
        // Heights finer than the facets would be wasted.
        down + (bumpy ? 1 : 0) - 2,
        away / this.radius,
      );
      detail = loaded;
      if (bumpy && down < finest + SHEET_LEVELS) split = true;
      // Near the poles samples lie close together from west to east. Up close, use them all.
      else if (!split) split = thin = across < finest + SHEET_LEVELS && ((((widest / GRID) * this.radius * BUMPINESS) / away) * scale) > MAX_BUMP_PIXELS;
    }
    if (!split) {
      this.show(patch, away, detail);
      return;
    }
    if (thin) {
      for (const i of [0, 1]) this.visit({ across: across + 1, down, column: column * 2 + i, row }, camera, up, height, horizon, scale);
      return;
    }
    // Near the poles, pieces are already narrow: cut those only from north to south.
    const narrow = down >= MIN_LEVEL && widest < 0.5 * tall;
    for (const j of [0, 1]) {
      if (narrow) this.visit({ across, down: down + 1, column, row: row * 2 + j }, camera, up, height, horizon, scale);
      else for (const i of [0, 1]) this.visit({ across: across + 1, down: down + 1, column: column * 2 + i, row: row * 2 + j }, camera, up, height, horizon, scale);
    }
  }

  private show(patch: Patch, away: number, detail: number): void {
    const key = `${patch.across}/${patch.down}/${patch.column}/${patch.row}`;
    let piece = this.pieces.get(key);
    if (!piece) {
      piece = { mesh: this.build(patch, detail), picture: null, detail, used: 0 };
      this.pieces.set(key, piece);
      this.group.add(piece.mesh);
    } else if (piece.detail < detail) {
      // Finer heights have arrived.
      const mesh = this.build(patch, detail);
      piece.mesh.geometry.dispose();
      piece.mesh.geometry = mesh.geometry;
      piece.mesh.matrix.copy(mesh.matrix);
      piece.mesh.position.copy(mesh.position);
      piece.detail = detail;
      piece.picture = null;
    }
    piece.used = this.clock;

    // The sharpest picture that covers this piece, or until it arrives the best one there is.
    const wanted = Math.min(patch.across, patch.down, this.map.maxLevel);
    for (let level = wanted; level >= 0; level--) {
      const column = patch.column >> (patch.across - level);
      const row = patch.row >> (patch.down - level);
      const name = `${level}/${column}/${row}`;
      const picture = this.pictures.get(name);
      if (picture) {
        picture.used = this.clock;
        if (piece.picture !== name) this.apply(piece, patch, name, picture, { level, column, row });
        return;
      }
      if (this.failed.has(name)) continue;
      // Coarse pictures first, so that nothing stays bare for long.
      if (level === wanted || level === 0) this.fetch(name, level, column, row, level === 0 ? -1 : 1 + away / this.radius);
    }
  }

  private fetch(name: string, level: number, column: number, row: number, priority: number): void {
    this.queue.request(`${this.name} ${name}`, priority, async (signal) => {
      try {
        const picture = await this.map.load(level, column, row, signal);
        if (this.disposed) return picture.close();
        const map = toTexture(picture);
        this.pictures.set(name, { material: new MeshLambertMaterial({ map }), used: this.clock });
      } catch (error) {
        this.failed.add(name);
        console.warn(`No picture of ${this.name} for ${name}`, error);
      }
    });
  }

  private apply(piece: Piece, patch: Patch, name: string, { material }: Picture, at: { level: number; column: number; row: number }): void {
    piece.picture = name;
    piece.mesh.material = material;
    // Where the piece lies within the picture.
    const [wide, high] = [2 ** (at.level - patch.across), 2 ** (at.level - patch.down)];
    const [left, top] = [patch.column * wide - at.column, patch.row * high - at.row];
    const uv = piece.mesh.geometry.getAttribute('uv') as BufferAttribute;
    for (let j = 0, i = 0; j <= GRID; j++) for (let k = 0; k <= GRID; k++, i++) uv.setXY(i, left + (k / GRID) * wide, top + (j / GRID) * high);
    this.rim.forEach((source, n) => uv.setXY((GRID + 1) ** 2 + n, uv.getX(source), uv.getY(source)));
    uv.needsUpdate = true;
  }

  private build(patch: Patch, detail: number): Mesh<BufferGeometry, MeshLambertMaterial> {
    const { relief } = this;
    const middle = direction(patch, 0.5, 0.5);
    const centre = middle.clone().multiplyScalar(this.radius + (relief?.at(middle, detail) ?? 0));
    const corners = (GRID + 1) ** 2;
    const count = corners + this.rim.length;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const at = new Vector3();
    const heights = relief && this.heightsOver(patch, relief, detail);
    const wide = GRID + 3;
    let reach = 0;
    for (let j = 0, i = 0; j <= GRID; j++) {
      for (let k = 0; k <= GRID; k++, i += 3) {
        direction(patch, k / GRID, j / GRID, at);
        const n = (j + 1) * wide + k + 1;
        if (heights) this.slope(patch, at, heights, n, normals, i);
        else at.toArray(normals, i);
        // Subtract in 64-bit, then store the small remainder in 32-bit.
        at.multiplyScalar(this.radius + (heights?.[n] ?? 0)).sub(centre).toArray(positions, i);
        reach = Math.max(reach, at.length());
      }
    }
    const drop = (Math.PI / 2 ** patch.down / GRID) * this.radius * 0.7;
    this.rim.forEach((source, n) => {
      const to = (corners + n) * 3;
      at.fromArray(normals, source * 3).toArray(normals, to);
      at.fromArray(positions, source * 3).addScaledVector(middle, -drop).toArray(positions, to);
    });
    const geometry = new BufferGeometry();
    geometry.setIndex(this.index);
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
    geometry.boundingSphere = new Sphere(new Vector3(), reach);
    const mesh = new Mesh(geometry, this.plain);
    mesh.position.copy(centre);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  /** Metres at every corner of a patch, and one step beyond each edge so that slopes match those of the pieces next door. */
  private heightsOver({ across, down, column, row }: Patch, relief: Relief, detail: number): Float64Array {
    const wide = GRID + 3;
    const heights = new Float64Array(wide * wide);
    for (let j = 0, i = 0; j < wide; j++) {
      const y = Math.min(1, Math.max(0, (row + (j - 1) / GRID) / 2 ** down));
      for (let k = 0; k < wide; k++, i++) heights[i] = relief.atPlace({ x: ((column + (k - 1) / GRID) / 2 ** across + 2) % 2, y }, detail);
    }
    return heights;
  }

  /** Writes down which way the ground faces at a corner. */
  private slope({ across, down }: Patch, up: Vector3, heights: Float64Array, n: number, out: Float32Array, i: number): void {
    const flat = Math.hypot(up.x, up.y);
    // At the poles there is no east.
    if (flat < 1e-6) return void up.toArray(out, i);
    const wide = GRID + 3;
    const [stepEast, stepSouth] = [(Math.PI / 2 ** across / GRID) * this.radius * flat, (Math.PI / 2 ** down / GRID) * this.radius];
    const east = (SLOPES * (heights[n - 1]! - heights[n + 1]!)) / (2 * stepEast);
    const north = (SLOPES * (heights[n + wide]! - heights[n - wide]!)) / (2 * stepSouth);
    const [eastX, eastY] = [-up.y / flat, up.x / flat];
    // North is at right angles to both.
    const [northX, northY, northZ] = [-up.z * eastY, up.z * eastX, flat];
    const [x, y, z] = [up.x + east * eastX + north * northX, up.y + east * eastY + north * northY, up.z + north * northZ];
    const length = Math.hypot(x, y, z);
    out[i] = x / length;
    out[i + 1] = y / length;
    out[i + 2] = z / length;
  }

  private evict(): void {
    for (const [key, piece] of oldest(this.pieces, PIECE_LIMIT, this.clock)) {
      this.group.remove(piece.mesh);
      piece.mesh.geometry.dispose();
      this.pieces.delete(key);
    }
    const spare = oldest(this.pictures, PICTURE_LIMIT, this.clock);
    if (spare.length === 0) return;
    const gone = new Set(spare.map(([name]) => name));
    for (const piece of this.pieces.values()) {
      if (piece.picture === null || !gone.has(piece.picture)) continue;
      piece.picture = null;
      piece.mesh.material = this.plain;
    }
    for (const [name, { material }] of spare) {
      (material.map!.image as ImageBitmap).close();
      material.map!.dispose();
      material.dispose();
      this.pictures.delete(name);
    }
  }
}

/** What is over the limit and not in use, longest unused first. */
function oldest<T extends { used: number }>(items: Map<string, T>, limit: number, now: number): [string, T][] {
  if (items.size <= limit) return [];
  const unused = [...items].filter(([, { used }]) => used < now).sort(([, a], [, b]) => a.used - b.used);
  return unused.slice(0, items.size - limit);
}

/** Straight up at a place within a patch, measured from its north-west corner as shares of its size. */
export function direction({ across, down, column, row }: Patch, x: number, y: number, out = new Vector3()): Vector3 {
  const longitude = ((column + x) / 2 ** across) * Math.PI - Math.PI;
  const latitude = Math.PI / 2 - ((row + y) / 2 ** down) * Math.PI;
  const flat = Math.cos(latitude);
  return out.set(flat * Math.cos(longitude), flat * Math.sin(longitude), Math.sin(latitude));
}

/** The middle of a patch, how far its corners are from there, and its greatest width, both in radians. */
function extent(patch: Patch): [Vector3, number, number] {
  const middle = direction(patch, 0.5, 0.5);
  let reach = 0;
  for (const x of [0, 1]) for (const y of [0, 0.5, 1]) reach = Math.max(reach, angleBetween(middle, direction(patch, x, y)));
  const cells = 2 ** patch.down;
  const [north, south] = [patch.row / cells, (patch.row + 1) / cells];
  const flattest = north < 0.5 && south > 0.5 ? 1 : Math.max(Math.sin(north * Math.PI), Math.sin(south * Math.PI));
  return [middle, reach, (Math.PI / 2 ** patch.across) * flattest];
}

/** Accurate for tiny angles, unlike the arccosine of a dot product. */
function angleBetween(a: Vector3, b: Vector3): number {
  return 2 * Math.asin(Math.min(1, a.distanceTo(b) / 2));
}

function gridIndex(skirt: boolean): { index: BufferAttribute; rim: number[] } {
  const indices: number[] = [];
  const rim: number[] = [];
  const row = GRID + 1;
  for (let j = 0; j < GRID; j++) {
    for (let k = 0; k < GRID; k++) {
      const a = j * row + k;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  if (skirt) {
    // Round the edge anticlockwise, starting in the south-west.
    for (let k = 0; k < GRID; k++) rim.push(GRID * row + k);
    for (let j = GRID; j > 0; j--) rim.push(j * row + GRID);
    for (let k = GRID; k > 0; k--) rim.push(k);
    for (let j = 0; j < GRID; j++) rim.push(j * row);
    rim.forEach((a, n) => {
      const next = (n + 1) % rim.length;
      indices.push(a, row * row + n, rim[next]!, rim[next]!, row * row + n, row * row + next);
    });
  }
  return { index: new BufferAttribute(new Uint16Array(indices), 1), rim };
}

/** Saturn's rings: a flat disc coloured by distance from the middle, with the planet's shadow across it. */
export class Rings {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly url: string;
  private readonly queue: RequestQueue;
  private wanted = false;

  constructor(options: { url: string; inner: number; outer: number; planetRadius: number; queue: RequestQueue }) {
    this.url = options.url;
    this.queue = options.queue;
    this.mesh = new Mesh(disc(options.inner, options.outer), ringMaterial(options));
    this.mesh.visible = false;
    // After the planet, so that it shows through the gaps.
    this.mesh.renderOrder = 1;
  }

  /** `sun` points towards the Sun, in the planet's own axes. */
  update(sun: Vector3): void {
    const { uniforms } = this.mesh.material;
    uniforms.sun!.value.copy(sun);
    if (this.wanted) return;
    this.wanted = true;
    this.queue.request('rings', -1, async (signal) => {
      try {
        uniforms.bands!.value = toTexture(await loadBitmap(this.url, signal));
        this.mesh.visible = true;
      } catch (error) {
        console.warn('No picture of the rings', error);
      }
    }, true);
  }
}

function disc(inner: number, outer: number): BufferGeometry {
  const steps = 256;
  const positions: number[] = [];
  const index: number[] = [];
  // Straight edges cut the corner, so reach a little beyond the outer edge and stop a little inside the inner one.
  const slack = 1 / Math.cos(Math.PI / steps);
  const [from, to] = [inner / slack, outer * slack];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    for (const radius of [from, to]) positions.push(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    if (i < steps) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  return geometry;
}

function ringMaterial({ inner, outer, planetRadius }: { inner: number; outer: number; planetRadius: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { bands: { value: null }, sun: { value: new Vector3(1, 0, 0) }, reach: { value: new Vector2(inner, outer) }, planet: { value: planetRadius } },
    vertexShader: /* glsl */ `
      varying vec3 vPlace;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vPlace = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D bands;
      uniform vec3 sun;
      uniform vec2 reach;
      uniform float planet;
      varying vec3 vPlace;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float across = (length(vPlace) - reach.x) / (reach.y - reach.x);
        if (across < 0.0 || across > 1.0) discard;
        vec4 band = texture2D(bands, vec2(across, 0.5));
        // Behind the planet, as the Sun sees it, there is shadow.
        float behind = dot(vPlace, sun);
        float aside = length(vPlace - sun * behind);
        float light = behind < 0.0 ? smoothstep(0.99, 1.01, aside / planet) : 1.0;
        gl_FragColor = vec4(band.rgb * (0.04 + 1.25 * light), band.a);
      }`,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });
}

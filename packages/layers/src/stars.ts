import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Points,
  Ray,
  ShaderMaterial,
  Vector3,
} from 'three';
import { ICRS_TO_GALACTIC, pixelsFromLine, pixelsPerRadian, smoothstep, type CameraPose, type ViewState, type Viewport } from '@universe/engine';
import { directionOfPixel } from './healpix';
import { nearestPoint, STEPS } from './octree';
import { RequestQueue } from './queue';
import { COLOR_STOPS, glowColors, glowHeats, starRadius } from './starLooks';
import { StarNode, type DeepStars, type StarNames, type StarRef, type StarSource } from './starTiles';

/** The faintest star drawn near the Sun, in magnitudes. The best eyes under a dark sky reach 6.5. */
const FAINTEST = 8.6;
/** Beyond this many parsecs from the Sun, fainter and fainter stars are shown, as if with ever longer exposures. */
const EXPOSE_FROM = 150;
/** Beyond this many parsecs stars overlap on the screen, so fewer are drawn and each is dimmer. */
const CROWDED_FROM = 1500;
/** Never draw more than this many stars at once. A laptop's graphics chip needs about 10 ms for this many. */
const MOST_DRAWN = 600_000;
/** Nor from more tiles than this: about 50 MB. */
const MOST_IN_VIEW = 320;
/** Tiles are sorted for this many milliseconds a frame, so that nothing stutters. */
const SORT_MS = 4;
/** The order of a tile holds while the camera moves this share of the way to its nearer stars, and is still of some use this many times further on. */
const REACH = 0.15;
const STALE = 4;
/** Stars are sorted by how bright they look, in steps this fine, from the faintest number on. */
const DARKEST = -40;
const BINS_A_MAGNITUDE = 16;
const BINS = 80 * BINS_A_MAGNITUDE;
/** By how many magnitudes a frame more stars may come into view, so that looking for them never takes long. */
const DEEPER = 0.2;
/** The limit is worked out in this many steps a magnitude. */
const LIMIT_STEPS = 64;
/** Tiles that are kept. More are put away, the longest unused first. They take about 0.2 MB here and as much on the graphics card. */
const MOST_TILES = 1100;
/** Stars that are remembered after their tile is gone, because something may still be about them. */
const MOST_KNOWN = 5000;
/** Stars blend into the drawing of the whole galaxy between these distances from the Sun, in parsecs. */
const FADE_FROM = 2e4;
const FADE_TO = 2e5;
/** Seconds for newly loaded stars to appear. */
const APPEAR_SECONDS = 0.5;
/** How far, in radians, a star may be from where its number says: it has moved since, and the number is rounded. */
const SPREAD = 0.002;
/** Lists of catalogue numbers to fetch at the same time. */
const AT_ONCE = 6;
/** Magnitudes above the faintest at which a star is a full bright dot. Brighter ones grow instead. */
const FULL_DOT = 4;

interface Drawn {
  node: StarNode;
  /** Stars closer than the nearest part of the cube cannot exist, in parsecs. */
  distance: number;
}

interface Tile {
  points: Points<BufferGeometry, ShaderMaterial>;
  /** The stars by how bright they may look from anywhere within `reach` of `at`, the brightest first. Not sorted yet if that is null. */
  order: BufferAttribute;
  at: Vector3 | null;
  reach: number;
  /** How many stars come before each step of brightness in that order. */
  before: Uint32Array;
  arrived: number;
}

/** A star's number in the catalogue it came from. */
export interface StarNumber {
  catalogue: 'Gaia' | 'Hipparcos';
  number: bigint;
}

/** What is known about a star. */
export interface StarFacts {
  /** Brightness from 10 parsecs away. */
  absoluteMagnitude: number;
  kelvin: number;
  radiusMetres: number;
}

/**
 * Millions of real stars, loaded as they come into reach. Positions given to and
 * returned by its methods are in the galaxy's frame, in parsecs.
 */
export class Stars {
  readonly group = new Group();
  /** Constellation figures: lines between the real stars, which come apart as you leave the Sun behind. */
  readonly figures = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0x5f7fa8, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  names: StarNames = { stars: [], figures: {} };
  showFigures = true;
  /** Tiles that are kept loaded. */
  mostTiles = MOST_TILES;
  /** Whether all tiles around have been put in order for about this place. */
  private sorted = true;
  /** Stars that are drawn at most. */
  private mostDrawn = MOST_DRAWN;
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};

  private readonly source: StarSource;
  private readonly sun: Vector3;
  private readonly queue = new RequestQueue(16);
  private readonly material = starMaterial();
  private readonly tiles = new Map<StarNode, Tile>();
  private root: StarNode | null = null;
  private byKey = new Map<string, StarNode>();
  /** Tiles in the order the pipeline numbered them. */
  private keys: string[] = [];
  private readonly special = new Map<string, string>();
  private drawn: Drawn[] = [];
  private limit = FAINTEST;
  /** When each loaded tile was last of use, in updates. */
  private readonly loaded = new Map<StarNode, number>();
  private clock = 0;
  private readonly known = new Map<string, Uint32Array>();
  /** The fainter stars, once somebody has come near enough to want them. */
  private deep: DeepStars | null = null;
  private deepening: Promise<void> | null = null;
  private starting = true;
  private cache: { at: Vector3; star: StarRef | null; distance: number } | null = null;

  /** `sun` is the Sun's place in the galaxy's frame. */
  constructor(source: StarSource, sun: Vector3, pointScale = 1) {
    this.source = source;
    this.sun = sun;
    this.pointScale = pointScale;
    this.figures.position.copy(sun);
    this.figures.frustumCulled = false;
    this.figures.visible = false;
    this.group.add(this.figures);
    this.queue.onDone = () => this.onChange();
  }

  /** Pixels of the picture for each of the page. */
  set pointScale(scale: number) {
    this.material.uniforms.pointScale!.value = scale;
  }

  /** Learn what there is, without loading any stars yet. */
  async load(): Promise<void> {
    try {
      const [index, names] = await Promise.all([this.source.index(), this.source.names()]);
      const { root, byKey } = StarNode.tree(index);
      this.byKey = byKey;
      this.keys = Object.keys(index.nodes);
      this.root = root;
      this.names = names;
      for (const [key, place, , , , , name] of names.stars) if (name) this.special.set(idOf({ key, index: place }), name);
      const corner = (star: number) => names.stars[star]!.slice(2, 5) as number[];
      const ends = Object.values(names.figures).flatMap((lines) => lines.flatMap((line) => line.slice(1).flatMap((star, i) => [...corner(line[i]!), ...corner(star)])));
      this.figures.geometry.setAttribute('position', new BufferAttribute(new Float32Array(ends), 3));
    } catch (error) {
      console.warn('No stars', error);
    } finally {
      this.starting = false;
      this.onChange();
    }
  }

  /** Make do with less memory and a weaker graphics card. */
  goEasy(): void {
    this.mostDrawn = MOST_DRAWN / 2.5;
    this.mostTiles = MOST_TILES / 2.5;
  }

  /** Learn about the fainter stars too, once, if there are any. */
  deepen(): Promise<void> {
    return (this.deepening ??= this.findDeep());
  }

  private async findDeep(): Promise<void> {
    try {
      const deep = (await this.source.deep?.()) ?? null;
      if (!deep || !this.root) return;
      const { root, byKey } = StarNode.tree(deep.index, 'd');
      this.deep = deep;
      this.root.children.push(root);
      for (const [key, node] of byKey) this.byKey.set(key, node);
      this.cache = null;
      this.onChange();
    } catch (error) {
      console.warn('No fainter stars', error);
    }
  }

  /** How many stars there are to be had. */
  get total(): number {
    return this.root ? [this.root, ...this.root.children].reduce((sum, { key, total }) => sum + (/^(r|x|d)$/.test(key) ? total : 0), 0) : 0;
  }

  /** Load tiles now, whatever is in view. For tests. */
  async loadTiles(wanted: (node: StarNode) => boolean): Promise<void> {
    await Promise.all([...this.byKey.values()].filter((node) => node.count > 0 && !node.words && wanted(node)).map((node) => this.fetch(node, AbortSignal.timeout(60_000))));
  }

  get busy(): boolean {
    return this.starting || this.queue.busy || !this.sorted;
  }

  /** The faintest magnitude drawn last time. */
  get faintest(): number {
    return this.limit;
  }

  /** Stars handed to the graphics card last time. */
  get drawnCount(): number {
    let sum = 0;
    for (const { points } of this.tiles.values()) if (points.visible) sum += points.geometry.drawRange.count;
    return sum;
  }

  // --- Drawing ---------------------------------------------------------------

  /** Call before drawing the galaxy's frame. When `hidden`, as by day, stars are loaded but not drawn. */
  update({ local, viewport, pixelsPerRadian: scale }: ViewState, hidden = false): void {
    const eye = local.position.clone().sub(this.sun);
    const fromSun = eye.length();
    const shown = 1 - smoothstep(Math.log(fromSun / FADE_FROM) / Math.log(FADE_TO / FADE_FROM));
    const thinned = Math.min(1, Math.sqrt(CROWDED_FROM / fromSun));
    const strength = shown * thinned;
    this.updateFigures(fromSun);
    this.group.visible = shown > 0;
    this.drawn = [];
    this.sorted = true;
    if (!this.root || shown === 0) {
      this.queue.flush();
      return;
    }

    void this.deepen();
    const wanted = FAINTEST + 4.4 * Math.log10(Math.max(1, fromSun / EXPOSE_FROM));
    // From afar there is far more to see than can be drawn, so look only a little beyond what could be drawn last time.
    const bound = Math.min(wanted, this.limit + DEEPER);
    this.collect(this.root, eye, bound);
    const now = performance.now();
    this.sorted = this.sort(eye, now);
    this.limit = this.affordable(bound, this.mostDrawn * thinned);
    this.clock++;

    const ahead = new Vector3(0, 0, -1).applyQuaternion(local.orientation);
    const corner = Math.atan(Math.hypot(viewport.width, viewport.height) / 2 / scale);
    for (const tile of this.tiles.values()) tile.points.visible = false;
    let appearing = !this.sorted || (this.limit === bound && bound < wanted);
    for (const { node, distance } of this.drawn) {
      if (node.words) this.loaded.set(node, this.clock);
      // Nothing in it is bright enough to be drawn.
      if (node.brightest > absoluteFrom(this.limit, distance)) continue;
      if (!node.words) {
        this.queue.request(`stars ${node.key}`, node.brightest + 5 * Math.log10(Math.max(distance, 0.01)), (signal) => this.fetch(node, signal));
        continue;
      }
      const tile = this.tileOf(node, now);
      const count = this.countIn(node, distance, this.limit);
      if (count === 0 || !node.inView(eye, ahead, corner)) continue;
      const age = (now - tile.arrived) / 1000 / APPEAR_SECONDS;
      if (age < 1) appearing = true;
      // Without that order they are drawn as they come, with the truly brightest first.
      tile.points.geometry.setIndex(tile.at && tile.order);
      tile.points.geometry.setDrawRange(0, count);
      tile.points.visible = true;
      tile.points.onBeforeRender = () => {
        const { uniforms } = this.material;
        const step = node.size / STEPS;
        const steps = eye.clone().sub(node.corner).divideScalar(step);
        const whole = steps.clone().floor();
        uniforms.eyeWhole!.value.copy(whole);
        uniforms.eyePart!.value.copy(steps).sub(whole);
        uniforms.stepSize!.value = step;
        uniforms.shown!.value = strength * Math.min(1, age);
        uniforms.limit!.value = this.limit;
        this.material.uniformsNeedUpdate = true;
      };
    }
    this.queue.flush();
    this.evict();
    if (hidden) this.hide();
    else if (appearing) this.onChange();
  }

  /** Draw nothing, and load nothing either. */
  hide(): void {
    this.drawn = [];
    this.sorted = true;
    this.group.visible = false;
    this.queue.flush();
  }

  /** All cubes that could hold a star bright enough to see from here. */
  private collect(node: StarNode, eye: Vector3, limit: number): void {
    const distance = node.distanceTo(eye);
    if (node.brightest > absoluteFrom(limit, distance)) return;
    if (node.count > 0) this.drawn.push({ node, distance });
    for (const child of node.children) this.collect(child, eye, limit);
  }

  /** Sorts the tiles around that have not been sorted for about this place. Returns whether that is all done. */
  private sort(eye: Vector3, now: number): boolean {
    let done = true;
    for (const { node } of this.drawn) {
      if (!node.words) continue;
      const tile = this.tileOf(node, now);
      const moved = tile.at ? eye.distanceTo(tile.at) / tile.reach : Infinity;
      if (moved <= 1) continue;
      if (performance.now() - now < SORT_MS) {
        sortBySight(node, tile, eye);
        continue;
      }
      done = false;
      if (moved > STALE) tile.at = null;
    }
    return done;
  }

  /** How many stars of a tile have to be drawn for none brighter than the limit to be missed. */
  private countIn(node: StarNode, distance: number, limit: number): number {
    const tile = this.tiles.get(node);
    return tile?.at ? inSight(tile, limit) : node.brighterThan(absoluteFrom(limit, distance));
  }

  /** The faintest limit that does not draw too many. It changes smoothly as the camera moves. */
  private affordable(wanted: number, most: number): number {
    const tooMany = (limit: number) => {
      let [stars, tiles] = [0, 0];
      for (const { node, distance } of this.drawn) {
        if (node.brightest > absoluteFrom(limit, distance)) continue;
        tiles++;
        stars += this.countIn(node, distance, limit);
      }
      return stars > most || tiles > MOST_IN_VIEW;
    };
    if (!tooMany(wanted)) return wanted;
    // In whole steps, so that the answer is the same whatever was wanted. Otherwise it would drift from frame to frame.
    let high = Math.ceil(wanted * LIMIT_STEPS);
    let low = high - 10 * LIMIT_STEPS;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (tooMany(middle / LIMIT_STEPS)) high = middle;
      else low = middle;
    }
    return low / LIMIT_STEPS;
  }

  private tileOf(node: StarNode, now: number): Tile {
    let tile = this.tiles.get(node);
    if (!tile) {
      const geometry = new BufferGeometry();
      geometry.setAttribute('star', new BufferAttribute(node.words!, 3));
      const points = new Points(geometry, this.material);
      points.frustumCulled = false;
      this.group.add(points);
      tile = { points, order: new BufferAttribute(new Uint16Array(node.count), 1), at: null, reach: 0, before: new Uint32Array(BINS + 1), arrived: now };
      this.tiles.set(node, tile);
    }
    return tile;
  }

  private sourceOf(key: string): Pick<StarSource, 'tile' | 'ids'> {
    return isDeep(key) ? this.deep! : this.source;
  }

  /** Puts away what has not been of use for the longest time. */
  private evict(): void {
    const spare = this.loaded.size - this.mostTiles;
    if (spare <= 0) return;
    const unused = [...this.loaded].filter(([, used]) => used < this.clock).sort(([, a], [, b]) => a - b);
    for (const [node] of unused.slice(0, spare)) {
      const tile = this.tiles.get(node);
      if (tile) {
        this.group.remove(tile.points);
        // With the order in place, so that it is freed too.
        tile.points.geometry.setIndex(tile.order).dispose();
        this.tiles.delete(node);
      }
      node.words = null;
      this.loaded.delete(node);
    }
    this.cache = null;
  }

  private async fetch(node: StarNode, signal: AbortSignal): Promise<void> {
    try {
      const words = new Uint32Array(await this.sourceOf(node.key).tile(node.key, signal));
      if (words.length !== node.count * 3) throw new Error(`${words.length / 3} stars instead of ${node.count}`);
      node.words = words;
      this.loaded.set(node, this.clock);
      this.cache = null;
    } catch (error) {
      console.warn(`No stars for ${node.key}`, error);
    }
  }

  private updateFigures(fromSun: number): void {
    // Gone by the time the figures have come apart.
    const opacity = 0.28 * (1 - smoothstep(Math.log10(Math.max(fromSun, 1e-9) / 0.3)));
    this.figures.material.opacity = opacity;
    this.figures.visible = this.showFigures && opacity > 0.01 && this.names.stars.length > 0;
  }

  // --- Finding stars ---------------------------------------------------------

  /**
   * The nearest star, and a distance that is safe to move within: where stars
   * are still loading, it is a guess based on how crowded the place is.
   */
  nearest(at: Vector3): { star: StarRef | null; distance: number; starDistance: number } {
    if (!this.root) return { star: null, distance: Infinity, starDistance: Infinity };
    const { cache } = this;
    if (cache?.star && at.distanceTo(cache.at) < 0.005 * cache.distance) {
      const starDistance = this.position(cache.star).distanceTo(at);
      return { star: cache.star, distance: Math.min(starDistance, cache.distance), starDistance };
    }
    const { point: star, distance: starDistance, safe: distance } = nearestPoint(this.root, at.clone().sub(this.sun));
    this.cache = { at: at.clone(), star, distance };
    return { star, distance, starDistance };
  }

  position(star: StarRef, out = new Vector3()): Vector3 {
    const { node, index } = this.recall(star);
    return node.position(index, out).add(this.sun);
  }

  /** The tile of a star and its place there. If the tile has been put away, one with just that star. */
  private recall(star: StarRef): { node: StarNode; index: number } {
    const { known } = this;
    const { key, index } = star;
    const id = idOf(star);
    const node = this.byKey.get(key)!;
    const words = known.get(id) ?? node.words?.slice(index * 3, index * 3 + 3);
    if (words) {
      // The latest go last.
      known.delete(id);
      known.set(id, words);
      if (known.size > MOST_KNOWN) known.delete(known.keys().next().value!);
    }
    if (node.words) return { node, index };
    const alone = Object.create(node) as StarNode;
    alone.words = words ?? null;
    return { node: alone, index: 0 };
  }

  facts(star: StarRef): StarFacts {
    const { node, index } = this.recall(star);
    const [absoluteMagnitude, kelvin] = [node.magnitude(index), node.kelvin(index)];
    return { absoluteMagnitude, kelvin, radiusMetres: starRadius(absoluteMagnitude, kelvin) };
  }

  /** Whether it is only here because it has planets, and would otherwise be too faint. */
  addedForPlanets({ key }: StarRef): boolean {
    return key.startsWith('x');
  }

  /** A star by its proper name, once its tile has loaded. */
  named(name: string): StarRef | null {
    const found = this.names.stars.find((star) => star[6] === name);
    return found && this.byKey.get(found[0])?.words ? { key: found[0], index: found[1] } : null;
  }

  /** Loads what is needed to use a star. False if that failed. */
  async ready({ key }: StarRef): Promise<boolean> {
    const node = this.byKey.get(key);
    if (node && !node.words) await this.fetch(node, AbortSignal.timeout(30_000));
    return Boolean(node?.words);
  }

  /** A star from the pipeline's shorthand: 1 + 32768 times the number of its tile + its place there. 0 means none. */
  fromCode(code: number): StarRef | null {
    const key = code > 0 ? this.keys[Math.floor((code - 1) / 32768)] : undefined;
    return key === undefined ? null : { key, index: (code - 1) % 32768 };
  }

  /**
   * The star with a Gaia number. The number itself says where on the sky the star is,
   * so only tiles along that line have to be searched: a few megabytes of numbers
   * rather than all 80.
   */
  async withGaiaNumber(number: bigint): Promise<StarRef | null> {
    const direction = directionOfPixel(12, Number(number >> 35n)).applyQuaternion(ICRS_TO_GALACTIC);
    const among = (deep: boolean) => this.searchIds(this.along(direction).filter(({ key }) => isDeep(key) === deep), number);
    // The faint ones last, because they are the most to search.
    return (await among(false)) ?? (await this.deepen(), this.deep && among(true));
  }

  private async searchIds(nodes: StarNode[], number: bigint): Promise<StarRef | null> {
    // Most stars are near, so start there and stop as soon as it turns up.
    for (let first = 0; first < nodes.length; first += AT_ONCE) {
      const found = await Promise.all(
        nodes.slice(first, first + AT_ONCE).map(async (node) => {
          const index = new BigInt64Array(await this.sourceOf(node.key).ids(node.key)).indexOf(number);
          return index < 0 ? null : { key: node.key, index };
        }),
      );
      const star = found.find((candidate) => candidate !== null);
      if (star) return star;
    }
    return null;
  }

  /** Tiles that hold stars in a direction from the Sun, or within a few arcminutes of it, nearest first. */
  along(direction: Vector3): StarNode[] {
    const sun = new Vector3();
    const box = new Box3();
    const ray = new Ray(sun, direction);
    return [...this.byKey.values()]
      .filter((node) => {
        box.min.copy(node.corner);
        box.max.copy(node.corner).addScalar(node.size);
        const reach = Math.max(box.min.length(), box.max.length());
        return node.count > 0 && ray.intersectsBox(box.expandByScalar(reach * SPREAD));
      })
      .sort((a, b) => a.distanceTo(sun) - b.distanceTo(sun) || b.size - a.size);
  }

  /** The way from the Sun to the middle of a constellation, in galactic axes. */
  directionOf(figure: string): Vector3 | null {
    const lines = this.names.figures[figure];
    if (!lines) return null;
    const middle = new Vector3();
    for (const star of new Set(lines.flat())) {
      const [, , x, y, z] = this.names.stars[star]!;
      middle.add(new Vector3(x, y, z).normalize());
    }
    return middle.normalize();
  }

  /** Call a star something other than its catalogue number from now on. Official names stay. */
  callIt(star: StarRef, name: string): void {
    if (!this.special.has(idOf(star))) this.special.set(idOf(star), name);
  }

  /** Its proper name, if it has one. */
  properName(star: StarRef): string | null {
    return this.special.get(idOf(star)) ?? null;
  }

  /** Whether that is an official name, rather than another one or a number. */
  isOfficial(name: string): boolean {
    return this.names.stars.some((star) => star[6] === name);
  }

  /** Its proper name or its number in the catalogue it came from. */
  async nameOf(star: StarRef): Promise<string> {
    const known = this.properName(star);
    if (known) return known;
    const { catalogue, number } = await this.numberOf(star);
    return `${catalogue === 'Gaia' ? 'Gaia DR4' : catalogue} ${number}`;
  }

  /** The catalogue it came from. */
  catalogueOf(star: StarRef): StarNumber['catalogue'] {
    const { node, index } = this.recall(star);
    return node.words![index * 3 + 2]! >>> 21 ? 'Hipparcos' : 'Gaia';
  }

  async numberOf(star: StarRef): Promise<StarNumber> {
    const number = new DataView(await this.sourceOf(star.key).ids(star.key)).getBigInt64(star.index * 8, true);
    return { catalogue: this.catalogueOf(star), number };
  }

  /** The way from the Sun to a star, in parsecs. */
  fromSun(star: StarRef): Vector3 {
    return this.position(star).sub(this.sun);
  }

  /** The constellation with a line at a place on the screen, if one is that close. */
  pickFigure(camera: CameraPose, viewport: Viewport, x: number, y: number, reach: number): string | null {
    if (!this.figures.visible) return null;
    const corner = (star: number) => new Vector3(...(this.names.stars[star]!.slice(2, 5) as [number, number, number])).add(this.sun);
    let best = reach;
    let found: string | null = null;
    for (const [name, lines] of Object.entries(this.names.figures)) {
      for (const line of lines) {
        for (let i = 1; i < line.length; i++) {
          const gap = pixelsFromLine(camera, viewport, corner(line[i - 1]!), corner(line[i]!), x, y);
          if (gap < best) [best, found] = [gap, name];
        }
      }
    }
    return found;
  }

  /** The star drawn at a place on the screen: the brightest nearby rather than the very closest. */
  pick(camera: CameraPose, viewport: Viewport, x: number, y: number, reach: number): StarRef | null {
    const scale = pixelsPerRadian(viewport);
    const toView = camera.orientation.clone().conjugate();
    const eye = camera.position.clone().sub(this.sun);
    const at = new Vector3();
    let best = Infinity;
    let star: StarRef | null = null;
    for (const { node, distance } of this.drawn) {
      const count = node.brighterThan(absoluteFrom(this.limit, distance));
      for (let i = 0; i < count; i++) {
        node.position(i, at).sub(eye);
        const parsecs = at.length();
        at.applyQuaternion(toView);
        if (at.z >= 0) continue;
        const gap = Math.hypot(viewport.width / 2 - (at.x / at.z) * scale - x, viewport.height / 2 + (at.y / at.z) * scale - y);
        if (gap > reach) continue;
        const magnitude = node.magnitude(i) + 5 * Math.log10(Math.max(parsecs, 1e-9) / 10);
        const score = magnitude + 0.4 * gap;
        if (magnitude > this.limit || score >= best) continue;
        best = score;
        star = { key: node.key, index: i };
      }
    }
    return star;
  }

  /** Named stars that shine brightest from a place, brightest first. */
  brightestNamed(at: Vector3, count: number, faintest: number): { name: string; position: Vector3; magnitude: number }[] {
    const eye = at.clone().sub(this.sun);
    return this.names.stars
      .filter((star) => star[6])
      .map(([, , x, y, z, absolute, name]) => {
        const position = new Vector3(x, y, z);
        return { name, position, magnitude: absolute + 5 * Math.log10(Math.max(position.distanceTo(eye), 1e-9) / 10) };
      })
      .filter(({ magnitude }) => magnitude < faintest)
      .sort((a, b) => a.magnitude - b.magnitude)
      .slice(0, count)
      .map((star) => ({ ...star, position: star.position.add(this.sun) }));
  }
}

const idOf = ({ key, index }: StarRef) => `${key}-${index}`;
const isDeep = (key: string) => key.startsWith('d');

/** The absolute magnitude of a star that looks like magnitude `apparent` from some parsecs away. */
function absoluteFrom(apparent: number, parsecs: number): number {
  return apparent - 5 * Math.log10(Math.max(parsecs, 1e-6) / 10);
}

/** Where the sorting puts its numbers in the meantime. The second shows the bits of the first. */
const far = new Float32Array(2 ** 16);
const farBits = new Uint32Array(far.buffer);
const bins = new Uint16Array(2 ** 16);

/**
 * Logarithms are most of the work of sorting, so they are looked up. A number is kept as a
 * power of two, in its upper bits, and what to multiply that by. The first bits of the
 * latter are enough: they are rounded down, by less than a fiftieth of a step, so that
 * a star is never taken for fainter than it is.
 */
const LOG_BITS = 11;
const LOGS = Float32Array.from({ length: 2 ** LOG_BITS }, (_, i) => Math.log2(1 + i / 2 ** LOG_BITS));
/** Steps of brightness for each doubling of the distance, and the step of a star of magnitude 0 whose distance has no bits set. */
const BINS_A_DOUBLING = 5 * Math.log10(2) * BINS_A_MAGNITUDE;
const FIRST_BIN = (-12 - 5 - DARKEST) * BINS_A_MAGNITUDE - 127 * BINS_A_DOUBLING;

/** Sorts the stars of a tile by how bright they may look from anywhere near `eye`, so that only those that show have to be drawn. */
function sortBySight(node: StarNode, tile: Tile, eye: Vector3): void {
  const { count, corner } = node;
  const words = node.words!;
  const step = node.size / STEPS;
  const [x, y, z] = [(eye.x - corner.x) / step - 0.5, (eye.y - corner.y) / step - 0.5, (eye.z - corner.z) / step - 0.5];
  for (let i = 0, at = 0; i < count; i++, at += 3) {
    const dx = (words[at]! & (STEPS - 1)) - x;
    const dy = (words[at + 1]! & (STEPS - 1)) - y;
    const dz = (words[at + 2]! & (STEPS - 1)) - z;
    far[i] = Math.sqrt(dx * dx + dy * dy + dz * dz) * step;
  }
  // The order holds until the camera has moved by a good part of the way to the nearer stars here.
  const sample = Float32Array.from({ length: Math.min(count, 64) }, (_, i) => far[Math.floor((i * count) / Math.min(count, 64))]!).sort();
  tile.reach = Math.max(1e-6, REACH * sample[sample.length >> 3]!);
  tile.at = eye.clone();
  const { before, order } = tile;
  before.fill(0);
  for (let i = 0, at = 0; i < count; i++, at += 3) {
    far[i] = Math.max(far[i]! - tile.reach, 1e-9);
    const parts = farBits[i]!;
    const doublings = (parts >>> 23) + LOGS[(parts >>> (23 - LOG_BITS)) & (2 ** LOG_BITS - 1)]!;
    const seen = ((words[at]! >>> 21) / 64) * BINS_A_MAGNITUDE + FIRST_BIN + BINS_A_DOUBLING * doublings;
    const bin = Math.min(BINS - 1, Math.max(0, Math.floor(seen)));
    bins[i] = bin;
    before[bin + 1]!++;
  }
  for (let bin = 0; bin < BINS; bin++) before[bin + 1]! += before[bin]!;
  const next = before.slice();
  for (let i = 0; i < count; i++) order.setX(next[bins[i]!]!++, i);
  order.needsUpdate = true;
}

/** How many stars of a tile, which come first in its order, may be brighter than a limit. */
const inSight = ({ before }: Tile, limit: number): number => before[Math.min(BINS, Math.max(0, Math.floor((limit - DARKEST) * BINS_A_MAGNITUDE) + 1))]!;

/**
 * Draws stars straight from the 12-byte form. The camera's place is given in the
 * tile's own whole steps plus a remainder. Whole numbers of this size subtract
 * exactly on the graphics card, so a star holds still however close you are.
 */
function starMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      eyeWhole: { value: new Vector3() },
      eyePart: { value: new Vector3() },
      stepSize: { value: 1 },
      limit: { value: FAINTEST },
      shown: { value: 1 },
      pointScale: { value: 1 },
      colors: { value: glowColors },
      heats: { value: glowHeats },
    },
    vertexShader: /* glsl */ `
      attribute uvec3 star;
      uniform vec3 eyeWhole;
      uniform vec3 eyePart;
      uniform float stepSize;
      uniform float limit;
      uniform float shown;
      uniform float pointScale;
      uniform vec3 colors[${COLOR_STOPS}];
      uniform float heats[${COLOR_STOPS}];
      varying vec3 vLight;

      vec3 colorAt(float heat) {
        vec3 color = colors[0];
        for (int i = 1; i < ${COLOR_STOPS}; i++) {
          color = mix(color, colors[i], clamp((heat - heats[i - 1]) / (heats[i] - heats[i - 1]), 0.0, 1.0));
        }
        return color;
      }

      void main() {
        vec3 away = ((vec3(star & uvec3(${STEPS - 1}u)) - eyeWhole) + (0.5 - eyePart)) * stepSize;
        float parsecs = max(length(away), 1e-9);
        float magnitude = float(star.x >> 21) / 64.0 - 12.0 + 5.0 * (log2(parsecs / 10.0) * 0.30103);
        float over = limit - magnitude;
        if (over <= 0.0) {
          // Too faint: put it outside the picture.
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          return;
        }
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * away, 1.0);
        float strength = min(1.0, (exp2(0.6644 * over) - 1.0) / (exp2(0.6644 * ${FULL_DOT.toFixed(1)}) - 1.0));
        float growth = max(0.0, over - ${FULL_DOT.toFixed(1)});
        gl_PointSize = pointScale * min(30.0, 3.2 * exp2(0.27 * growth));
        float heat = ${Math.log2(1500).toFixed(5)} + float(star.y >> 21) / 2047.0 * ${Math.log2(50000 / 1500).toFixed(5)};
        // The middle of a bright star is too bright to show its colour; its edge is not.
        vLight = colorAt(heat) * strength * shown * (1.15 + 0.5 * growth);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        vec2 place = gl_PointCoord * 2.0 - 1.0;
        float glow = max(0.0, exp(-4.5 * dot(place, place)) - 0.0111);
        gl_FragColor = vec4(vLight * glow, 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
}

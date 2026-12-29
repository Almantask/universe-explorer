import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial, Vector3, Vector4, type Data3DTexture } from 'three';
import { middleOf, pixelsPerRadian, smoothstep, type CameraPose, type ViewState, type Viewport } from '@universe/engine';
import { AXIS_TURN, DISTANCE_ORIGINS, GALAXY_TINTS, galaxyId, galaxyLooks, GalaxyNode, type DistanceOrigin, type Galaxy, type GalaxyRow, type GalaxySource } from './galaxyTiles';
import { nearestPoint, STEPS, type PointRef } from './octree';
import { RequestQueue } from './queue';

/** How far the map reaches, in megaparsecs. */
const REACH = 7000;
/** Smallest dot, in pixels across, and how many full pixels of light it amounts to. */
const DOT = 2.3;
const DOT_LIGHT = 1.3;
/** Seconds for newly loaded galaxies to appear. */
const APPEAR_SECONDS = 0.6;
/** No galaxy is wider than this many megaparsecs. */
const WIDEST = 0.3;
/** Tiles round a galaxy's place to at most this many megaparsecs from where it was. */
const ROUNDING = 0.02;
/** Points in a tile that numbers.bin allows for. */
const TILE_ROOM = 32768;

interface Drawn {
  node: GalaxyNode;
  /** From 0 to 1, how much of it to show. */
  share: number;
  /** How many galaxies each of its dots stands for: itself, and others not drawn. */
  standsFor: number;
}

/** What the lists of names say about a galaxy. */
export interface NamedGalaxy {
  name: string;
  otherNames: string[];
  constellation: string;
  origin: DistanceOrigin;
}

/** How far matter had moved from where it is today, for the galaxies to go along. */
export interface GalaxyMoves {
  /** Four moments, and the share of each. */
  from: Data3DTexture[];
  shares: [number, number, number, number];
  /** Megaparsecs along each side of the cube around the Sun that they are for, and that the longest way stands for. */
  side: number;
  longest: number;
}

/** What galaxies were like at some time in the past. */
export interface GalaxyPast {
  /** From 0 to 1, how much of this to show rather than how they are today. */
  shown: number;
  /** The share of today's stars that there were. That many galaxies have lit up. */
  stars: number;
  /** From 0 to 1, how much bluer they were than today, and how many times as bright. */
  youth: number;
  bright: number;
  /** How many times as bright as today the known quasars are drawn, and which share of all other galaxies shines as one. */
  quasars: number;
  feeding: number;
  /** Time, in turns of a galaxy from one such stretch to its next. */
  flicker: number;
  /** How large to draw the universe: 1 is as large as today. */
  size: number;
  moves: GalaxyMoves | null;
}

/** How many pixels across a galaxy is drawn that shines as a quasar. */
const QUASAR_WIDTH = 9;

/** Galaxies go along with matter up to between these distances from the Sun, in megaparsecs. How it moved farther out, nobody knows. */
const CARRIED = [185, 225] as const;

/** A named place among the galaxies, in megaparsecs. */
export interface GalaxyMark {
  name: string;
  position: Vector3;
}

/**
 * Millions of real galaxies, of which a fair sample is drawn: a coarse one from
 * far away, and nearby every single one. Positions given to and returned by its
 * methods are in the universe's frame, in megaparsecs.
 */
export class Galaxies {
  readonly group = new Group();
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};
  /** The galaxy that is drawn in detail by someone else, and how much of its dot that replaces, from 0 to 1. */
  replaced: { ref: PointRef; share: number } | null = null;
  /** How much to draw, and how brightly. */
  readonly detail = {
    /** A cube of galaxies starts to show when it is this many pixels across, and shows fully at twice that. */
    showsFrom: 55,
    /** Never draw more than this many galaxies at once. */
    mostDrawn: 600_000,
    /** Average brightness of the mapped part of the sky, from 0 to 1. */
    exposure: 0.028,
  };
  clusters: GalaxyMark[] = [];
  /** The best known galaxies, the largest on our sky first. */
  famous: { name: string; galaxy: Galaxy }[] = [];
  /** The same, as they are listed. */
  famousRows: GalaxyRow[] = [];

  private readonly source: GalaxySource;
  private readonly sun: Vector3;
  private readonly queue = new RequestQueue(8);
  private readonly material = galaxyMaterial();
  private readonly tiles = new Map<GalaxyNode, Points<BufferGeometry, ShaderMaterial>>();
  private readonly known = new Map<string, NamedGalaxy>();
  private root: GalaxyNode | null = null;
  private byKey = new Map<string, GalaxyNode>();
  /** Tiles in the order the pipeline numbered them. */
  private keys: string[] = [];
  private drawn: Drawn[] = [];
  private starting = true;
  private more: Promise<GalaxyRow[]> | null = null;
  private numbers: Promise<Map<number, number>> | null = null;
  private cache: { at: Vector3; point: PointRef | null; safe: number } | null = null;
  private lastLargest: { at: Vector3; least: number; galaxy: Galaxy | null } | null = null;

  /** `sun` is the Sun's place in the universe's frame. */
  constructor(source: GalaxySource, sun: Vector3, pointScale = 1) {
    this.source = source;
    this.sun = sun;
    this.pointScale = pointScale;
    this.queue.onDone = () => this.onChange();
  }

  /** Pixels of the picture for each of the page. */
  set pointScale(scale: number) {
    this.material.uniforms.pointScale!.value = scale;
  }

  /** Learn what there is, and load the first galaxies: a sample of them all. */
  async load(): Promise<void> {
    const names = this.source.names().then(
      ({ galaxies, clusters }) => {
        this.clusters = clusters.map(([name, x, y, z]) => ({ name, position: new Vector3(x, y, z).add(this.sun) }));
        this.famousRows = galaxies;
        this.famous = galaxies.map((row) => ({ name: row[0], galaxy: this.fromRow(row) }));
        this.learn(galaxies);
      },
      (error) => console.warn('No names of galaxies', error),
    );
    try {
      const { root, byKey } = GalaxyNode.tree(await this.source.index());
      this.byKey = byKey;
      this.keys = [...byKey.keys()];
      this.root = root;
    } catch (error) {
      console.warn('No galaxies', error);
    }
    await names;
    this.starting = false;
    this.onChange();
  }

  /** Load tiles now, whatever is in view. For tests. */
  async loadTiles(wanted: (node: GalaxyNode) => boolean): Promise<void> {
    await Promise.all([...this.byKey.values()].filter((node) => node.count > 0 && !node.words && wanted(node)).map((node) => this.fetch(node, AbortSignal.timeout(60_000))));
  }

  get busy(): boolean {
    return this.starting || this.queue.busy;
  }

  /** How many galaxies there are, drawn or not. */
  get total(): number {
    return this.root?.total ?? 0;
  }

  /** Galaxies handed to the graphics card last time. */
  get drawnCount(): number {
    let sum = 0;
    for (const [node, points] of this.tiles) if (points.visible) sum += node.count;
    return sum;
  }

  /** Those of them that have finished appearing. */
  get shownCount(): number {
    const now = performance.now();
    let sum = 0;
    for (const [node, points] of this.tiles) if (points.visible && this.age(node, now) === 1) sum += node.count;
    return sum;
  }

  // --- Drawing ---------------------------------------------------------------

  /** Call before drawing the universe's frame. `shown` dims all galaxies, from 1 to 0, at which nothing is loaded either. */
  update({ local, viewport, pixelsPerRadian: scale }: ViewState, shown = 1, past: GalaxyPast | null = null): void {
    this.group.visible = shown > 0;
    this.drawn = [];
    if (!this.root || shown === 0) {
      this.queue.flush();
      return;
    }
    const now = performance.now();
    const eye = local.position.clone().sub(this.sun).divideScalar(past?.size ?? 1);
    this.goBack(past, eye);
    const ahead = new Vector3(0, 0, -1).applyQuaternion(local.orientation);
    const corner = Math.atan(Math.hypot(viewport.width, viewport.height) / 2 / scale);
    const inView = (node: GalaxyNode) => node.inView(eye, ahead, corner);
    this.drawn = this.collect(eye, scale, this.affordable(eye, scale, inView), inView, now);

    for (const points of this.tiles.values()) points.visible = false;
    const light = this.exposure(eye, scale);
    let appearing = false;
    for (const { node, share, standsFor } of this.drawn) {
      if (!node.words) {
        this.queue.request(`galaxies ${node.key}`, -node.size / Math.max(node.distanceTo(eye), 1), (signal) => this.fetch(node, signal));
        continue;
      }
      const points = this.tileOf(node, now);
      const age = this.age(node, now);
      if (age < 1) appearing = true;
      points.visible = true;
      points.onBeforeRender = () => {
        const { uniforms } = this.material;
        const step = node.size / STEPS;
        const steps = eye.clone().sub(node.corner).divideScalar(step);
        const whole = steps.clone().floor();
        uniforms.eyeWhole!.value.copy(whole);
        uniforms.eyePart!.value.copy(steps).sub(whole);
        uniforms.stepSize!.value = step;
        uniforms.pixels!.value = scale;
        uniforms.light!.value = light * standsFor;
        uniforms.shown!.value = shown * share * age;
        const { replaced } = this;
        uniforms.replaced!.value = replaced?.ref.key === node.key ? replaced.ref.index : -1;
        uniforms.replacedShare!.value = replaced?.share ?? 0;
        this.material.uniformsNeedUpdate = true;
      };
    }
    this.queue.flush();
    if (appearing) this.onChange();
  }

  /** Tells the graphics card what galaxies were like. */
  private goBack(past: GalaxyPast | null, eye: Vector3): void {
    const { uniforms } = this.material;
    uniforms.past!.value = past?.shown ?? 0;
    if (!past) return;
    uniforms.stars!.value = past.stars;
    uniforms.youth!.value = past.youth;
    uniforms.bright!.value = past.bright;
    uniforms.quasars!.value = past.quasars;
    uniforms.feeding!.value = past.feeding;
    uniforms.flicker!.value = past.flicker;
    uniforms.eyeFromSun!.value.copy(eye);
    const { moves } = past;
    uniforms.moves!.value.set(...(moves?.shares ?? [0, 0, 0, 0]));
    if (!moves) return;
    moves.from.forEach((texture, i) => (uniforms[`moved${i}`]!.value = texture));
    uniforms.side!.value = moves.side;
    uniforms.longest!.value = moves.longest;
  }

  /**
   * Which cubes to show. Those that look large show the galaxies in the smaller
   * cubes inside them too; otherwise the dots they have stand for all the rest,
   * so that the total light stays the same whatever has loaded.
   */
  private collect(eye: Vector3, scale: number, from: number, inView: (node: GalaxyNode) => boolean, now: number): Drawn[] {
    const drawn: Drawn[] = [];
    const visit = (node: GalaxyNode, share: number) => {
      let missing = 0;
      for (const child of node.children) {
        if (!inView(child)) continue;
        const childShare = share * showing(child, eye, scale, from);
        missing += child.total * (1 - (childShare / share) * this.age(child, now));
        if (childShare > 0) visit(child, childShare);
      }
      if (node.count > 0) drawn.push({ node, share, standsFor: 1 + missing / node.count });
    };
    visit(this.root!, 1);
    return drawn;
  }

  /** The size in pixels from which to show cubes without drawing too many galaxies. */
  private affordable(eye: Vector3, scale: number, inView: (node: GalaxyNode) => boolean): number {
    const count = (from: number) => {
      let sum = 0;
      const visit = (node: GalaxyNode) => {
        sum += node.count;
        for (const child of node.children) if (sum <= this.detail.mostDrawn && showing(child, eye, scale, from) > 0 && inView(child)) visit(child);
      };
      visit(this.root!);
      return sum;
    };
    if (count(this.detail.showsFrom) <= this.detail.mostDrawn) return this.detail.showsFrom;
    let [low, high] = [Math.log(this.detail.showsFrom), Math.log(this.detail.showsFrom * 100)];
    for (let i = 0; i < 9; i++) {
      const middle = (low + high) / 2;
      if (count(Math.exp(middle)) > this.detail.mostDrawn) low = middle;
      else high = middle;
    }
    return Math.exp(high);
  }

  /**
   * How bright to make one galaxy at a distance of one megaparsec, so that the map
   * is neither black nor white, wherever it is seen from. It does not depend on
   * which way you look, or turning round would make everything flicker.
   */
  private exposure(eye: Vector3, scale: number): number {
    let crowd = 0;
    const visit = (node: GalaxyNode) => {
      const square = Math.max(eye.clone().sub(node.corner).subScalar(node.size / 2).lengthSq(), 0.1 * node.size ** 2);
      const large = node.size ** 2 > 0.1 * square && node.children.length > 0;
      crowd += (large ? node.count : node.total) / square;
      if (large) node.children.forEach(visit);
    };
    visit(this.root!);
    const away = eye.length();
    const sky = 2 * Math.PI * (away < REACH ? 1 + Math.sqrt(1 - (away / REACH) ** 2) : 1 - Math.sqrt(1 - (REACH / away) ** 2));
    return (this.detail.exposure * sky * scale ** 2) / (crowd * DOT_LIGHT);
  }

  /** From 0 when it has not loaded to 1 when it has fully appeared. */
  private age(node: GalaxyNode, now: number): number {
    // Nothing of its own to wait for.
    if (node.count === 0) return 1;
    if (!node.words || node.arrived === null) return 0;
    return smoothstep((now - node.arrived) / 1000 / APPEAR_SECONDS);
  }

  private tileOf(node: GalaxyNode, now: number): Points<BufferGeometry, ShaderMaterial> {
    let points = this.tiles.get(node);
    if (!points) {
      const geometry = new BufferGeometry().setAttribute('galaxy', new BufferAttribute(node.words!, 3));
      // Without ordinary positions, three.js has to be told how many there are.
      geometry.setDrawRange(0, node.count);
      points = new Points(geometry, this.material);
      points.frustumCulled = false;
      this.group.add(points);
      this.tiles.set(node, points);
      node.arrived = now;
    }
    return points;
  }

  private async fetch(node: GalaxyNode, signal: AbortSignal): Promise<void> {
    try {
      const words = new Uint32Array(await this.source.tile(node.key, signal));
      if (words.length !== node.count * 3) throw new Error(`${words.length / 3} galaxies instead of ${node.count}`);
      node.receive(words);
      this.cache = this.lastLargest = null;
    } catch (error) {
      console.warn(`No galaxies for ${node.key}`, error);
    }
  }

  // --- Finding galaxies ------------------------------------------------------

  /** The nearest galaxy, and a distance that is safe to move within, allowing for those still loading. */
  nearest(at: Vector3): { point: PointRef | null; safe: number } {
    if (!this.root) return { point: null, safe: Infinity };
    const { cache } = this;
    if (cache && at.distanceTo(cache.at) < 0.005 * cache.safe) return cache;
    const { point, safe } = nearestPoint(this.root, at.clone().sub(this.sun));
    this.cache = { at: at.clone(), point, safe };
    return this.cache;
  }

  /** The galaxy that looks largest from a place, if it is at least `least` times as wide as it is far away. */
  largest(at: Vector3, least: number): Galaxy | null {
    if (!this.root) return null;
    const { lastLargest } = this;
    if (lastLargest?.least === least && at.distanceTo(lastLargest.at) < 0.01 * this.nearest(at).safe) return lastLargest.galaxy;
    const eye = at.clone().sub(this.sun);
    const place = new Vector3();
    const reach = WIDEST / least;
    let best = least;
    let found: PointRef | null = null;
    const visit = (node: GalaxyNode) => {
      if (node.distanceTo(eye) > reach) return;
      for (let i = 0; node.words && i < node.count; i++) {
        const distance = node.position(i, place).distanceTo(eye);
        if (distance * best > node.widest) continue;
        const width = node.diameter(i) / distance;
        if (width <= best) continue;
        best = width;
        found = { key: node.key, index: i };
      }
      node.children.forEach(visit);
    };
    visit(this.root);
    const galaxy = found && this.galaxy(found);
    this.lastLargest = { at: at.clone(), least, galaxy };
    return galaxy;
  }

  /** A galaxy whose tile has loaded. */
  galaxy(ref: PointRef): Galaxy {
    const node = this.byKey.get(ref.key)!;
    return { id: galaxyId(ref), ref, position: node.position(ref.index).add(this.sun), ...node.looks(ref.index) };
  }

  /** A galaxy from the lists of names, which works before its tile has loaded. */
  fromRow([, , , key, index, x, y, z, size, colour, axis]: GalaxyRow): Galaxy {
    const ref = { key, index };
    return { id: galaxyId(ref), ref, position: new Vector3(x, y, z).add(this.sun), ...galaxyLooks(size, colour, axis) };
  }

  /**
   * The galaxy at a place, in megaparsecs from the Sun, or null if there is none closer to it
   * than rounding can explain. Loads the few tiles that could hold it.
   */
  async at(place: Vector3): Promise<Galaxy | null> {
    const holding = [...this.byKey.values()].filter((node) => node.count > 0 && node.distanceTo(place) === 0);
    await Promise.all(holding.map((node) => node.words ?? this.fetch(node, AbortSignal.timeout(30_000))));
    let within = ROUNDING;
    let found: PointRef | null = null;
    for (const node of holding) {
      const nearest = node.words && node.nearest(place, within);
      if (!nearest) continue;
      within = nearest.distance;
      found = { key: node.key, index: nearest.index };
    }
    return found && this.galaxy(found);
  }

  /** The galaxy drawn at a place on the screen. Nearer ones win over those just beside them but far beyond. */
  pick(camera: CameraPose, viewport: Viewport, x: number, y: number, reach: number): Galaxy | null {
    const scale = pixelsPerRadian(viewport);
    const toView = camera.orientation.clone().conjugate();
    const eye = camera.position.clone().sub(this.sun);
    const at = new Vector3();
    let best = Infinity;
    let found: PointRef | null = null;
    for (const { node } of this.drawn) {
      for (let i = 0; node.words && i < node.count; i++) {
        node.position(i, at).sub(eye).applyQuaternion(toView);
        if (at.z >= 0) continue;
        const gap = Math.hypot(middleOf(viewport).x - (at.x / at.z) * scale - x, middleOf(viewport).y + (at.y / at.z) * scale - y);
        if (gap > 60 * reach) continue;
        const distance = at.length();
        const radius = (node.diameter(i) / distance) * scale * 0.4;
        if (gap > Math.max(reach, radius)) continue;
        const score = Math.max(0, gap - radius) + 4 * Math.log2(distance);
        if (score >= best) continue;
        best = score;
        found = { key: node.key, index: i };
      }
    }
    return found && this.galaxy(found);
  }

  // --- Names -----------------------------------------------------------------

  /** Its usual name, if it has one and the list it is in has loaded. */
  properName(galaxy: Galaxy): string | null {
    return this.known.get(galaxy.id)?.name ?? null;
  }

  /** What the lists of names say about it, or null if it is not in them. */
  async namedAs(galaxy: Galaxy): Promise<NamedGalaxy | null> {
    if (galaxy.kind === 'near' && !this.known.has(galaxy.id)) await this.loadMore();
    return this.known.get(galaxy.id) ?? null;
  }

  /** Thousands of galaxies with a name, in addition to the best known. */
  loadMore(): Promise<GalaxyRow[]> {
    this.more ??= this.source.moreNames().then(
      (rows) => {
        this.learn(rows);
        return rows;
      },
      (error) => {
        // Try again next time.
        this.more = null;
        throw error;
      },
    );
    return this.more;
  }

  /** Its name, its number, or else where on the sky to find it. */
  async nameOf(galaxy: Galaxy): Promise<string> {
    const { kind, ref } = galaxy;
    if (kind === 'near') {
      const named = await this.namedAs(galaxy);
      if (named) return named.name;
      this.numbers ??= this.source.numbers().then(readNumbers);
      const number = (await this.numbers).get(this.keys.indexOf(ref.key) * TILE_ROOM + ref.index);
      if (number) return `PGC ${number}`;
    }
    return `${kind === 'quasar' ? 'a quasar' : 'a galaxy'} at ${this.onSky(galaxy)}`;
  }

  /** Where on the sky it is seen from here: right ascension and declination. */
  onSky({ position }: Pick<Galaxy, 'position'>): string {
    const { x, y, z } = this.fromSun(position).normalize();
    const [ra, dec] = [((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, (Math.asin(z) * 180) / Math.PI];
    return `${ra.toFixed(3)}°, ${dec < 0 ? '−' : '+'}${Math.abs(dec).toFixed(3)}°`;
  }

  /** The way from the Sun to a place in the universe's frame, in megaparsecs. */
  fromSun(position: Vector3): Vector3 {
    return position.clone().sub(this.sun);
  }

  private learn(rows: GalaxyRow[]): void {
    for (const [name, otherNames, constellation, key, index, , , , , , , origin] of rows) {
      this.known.set(galaxyId({ key, index }), { name, otherNames, constellation, origin: DISTANCE_ORIGINS[origin]! });
    }
  }
}

/** From 0 to 1, how much of a cube to show for its size on screen. */
function showing(node: GalaxyNode, eye: Vector3, scale: number, from: number): number {
  return smoothstep((node.size * scale) / Math.max(node.distanceTo(eye), 0.01 * node.size) / from - 1);
}

function readNumbers(buffer: ArrayBuffer): Map<number, number> {
  const pairs = new Uint32Array(buffer);
  const numbers = new Map<number, number>();
  for (let i = 0; i < pairs.length; i += 2) numbers.set(pairs[i]!, pairs[i + 1]!);
  return numbers;
}

const [BLUE, MIDDLE, RED, QUASAR] = GALAXY_TINTS.map((tint) => `vec3(${tint.map((part) => part.toFixed(3)).join(', ')})`);

/**
 * Draws galaxies straight from the 12-byte form, exactly placed in the same way as
 * the stars. Far away they are dots. Closer, each is a soft disc of the right width,
 * seen from the right side where that is known.
 */
function galaxyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      eyeWhole: { value: new Vector3() },
      eyePart: { value: new Vector3() },
      stepSize: { value: 1 },
      pixels: { value: 1 },
      light: { value: 1 },
      shown: { value: 1 },
      pointScale: { value: 1 },
      replaced: { value: -1 },
      replacedShare: { value: 0 },
      past: { value: 0 },
      stars: { value: 1 },
      youth: { value: 0 },
      bright: { value: 1 },
      quasars: { value: 1 },
      feeding: { value: 0 },
      flicker: { value: 0 },
      eyeFromSun: { value: new Vector3() },
      moves: { value: new Vector4() },
      moved0: { value: null },
      moved1: { value: null },
      moved2: { value: null },
      moved3: { value: null },
      side: { value: 1 },
      longest: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute uvec3 galaxy;
      uniform vec3 eyeWhole;
      uniform vec3 eyePart;
      uniform float stepSize;
      uniform float pixels;
      uniform float light;
      uniform float shown;
      uniform float pointScale;
      uniform int replaced;
      uniform float replacedShare;
      uniform float past;
      uniform float stars;
      uniform float youth;
      uniform float bright;
      uniform float quasars;
      uniform float feeding;
      uniform float flicker;
      uniform vec3 eyeFromSun;
      uniform vec4 moves;
      uniform sampler3D moved0;
      uniform sampler3D moved1;
      uniform sampler3D moved2;
      uniform sampler3D moved3;
      uniform float side;
      uniform float longest;
      varying vec3 vLight;
      varying vec3 vAxis;
      varying float vThick;
      varying float vDisc;

      void main() {
        vec3 away = ((vec3(galaxy & uvec3(${STEPS - 1}u)) - eyeWhole) + (0.5 - eyePart)) * stepSize;
        if (past > 0.0) {
          vec3 fromSun = away + eyeFromSun;
          float carried = past * (1.0 - smoothstep(${CARRIED[0].toFixed(1)}, ${CARRIED[1].toFixed(1)}, length(fromSun)));
          if (carried > 0.0) {
            // The files go through z first, then y, then x.
            vec3 place = fromSun.zyx / side + 0.5;
            vec3 way = texture(moved0, place).xyz * moves.x + texture(moved1, place).xyz * moves.y + texture(moved2, place).xyz * moves.z + texture(moved3, place).xyz * moves.w;
            away += way * longest * carried;
          }
        }
        float far = max(length(away), 1e-9);
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * away, 1.0);

        float across = 1e-4 * exp2(float(galaxy.x >> 21) * ${((4 * Math.log2(10)) / 2047).toFixed(8)});
        float width = across / far * pixels;
        gl_PointSize = pointScale * clamp(width, ${DOT.toFixed(1)}, 400.0);
        vDisc = smoothstep(3.0, 8.0, width);

        uint look = galaxy.y >> 21;
        uint source = galaxy.z >> 21;
        float number = float(source >> 3);
        float up = (number + 0.5) / 256.0;
        vec3 axis = vec3(sqrt(1.0 - up * up) * vec2(cos(number * ${AXIS_TURN.toFixed(8)}), sin(number * ${AXIS_TURN.toFixed(8)})), up);
        vAxis = normalize(mat3(modelViewMatrix) * axis);
        vThick = (look >> 10) == 1u ? 0.65 : 0.18;

        // Larger galaxies shine more.
        float strength = min(1.0, light * sqrt(across / 0.025) / (far * far));
        // Too close to draw this way.
        strength *= 1.0 - smoothstep(250.0, 400.0, width);
        if (gl_VertexID == replaced) strength *= 1.0 - replacedShare;

        float red = float(look & 1023u) / 1023.0;
        vec3 tint = red < 0.5
          ? mix(${BLUE}, ${MIDDLE}, red * 2.0)
          : mix(${MIDDLE}, ${RED}, red * 2.0 - 1.0);
        if ((source & 7u) == 4u) tint = ${QUASAR};
        if (past > 0.0) {
          // A number of its own for each galaxy says when it lit up.
          uint own = galaxy.x * 73856093u ^ galaxy.y * 19349663u ^ galaxy.z * 83492791u;
          own = (own ^ (own >> 13)) * 1540483477u;
          own ^= own >> 15;
          float lit = smoothstep(0.0, 0.25 * stars * (1.0 - stars) + 1e-6, stars * 1.00001 - float(own >> 8) / 16777216.0);
          strength *= mix(1.0, lit * bright, past);
          tint = mix(tint, vec3(0.46, 0.64, 1.0), youth * past);
          // Now and then, a galaxy feeds the black hole in its middle, and outshines all others.
          float turn = float(own & 4095u) / 4096.0 + flicker * (0.6 + 0.8 * float(own >> 20) / 4096.0);
          float mark = abs(fract(turn) - 0.5) / max(1e-6, 0.5 * feeding);
          float feeds = (source & 7u) == 4u ? 0.0 : lit * past * (1.0 - smoothstep(0.4, 1.0, mark));
          // From too far away it is one dot among many, so it is drawn larger too.
          float seen = feeds * (1.0 - smoothstep(500.0, 1100.0, far));
          strength = mix(strength, 1.0, seen);
          tint = mix(tint, ${QUASAR}, seen);
          gl_PointSize = mix(gl_PointSize, max(gl_PointSize, pointScale * ${QUASAR_WIDTH.toFixed(1)}), seen);
          vDisc *= 1.0 - seen;
          if ((source & 7u) == 4u) strength *= mix(1.0, quasars, past);
        }
        vLight = tint * strength * shown;
        // However bright, they keep their colour.
        if (past > 0.0) vLight /= max(1.0, mix(1.0, max(vLight.r, max(vLight.g, vLight.b)), past));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      varying vec3 vAxis;
      varying float vThick;
      varying float vDisc;
      void main() {
        vec2 place = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
        float square = dot(place, place);
        float glow = 1.2 * max(0.0, exp(-3.5 * square) - 0.03);
        // How far out in the disc this is, once its tilt is undone.
        float along = dot(place, vAxis.xy) / max(abs(vAxis.z), vThick);
        float out2 = square + along * along;
        float disc = max(0.0, 0.5 * exp(-4.0 * out2) + exp(-50.0 * out2) - 0.01);
        gl_FragColor = vec4(vLight * mix(glow, disc, vDisc), 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
}

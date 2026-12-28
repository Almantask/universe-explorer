import { BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, Group, LinearFilter, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, Points, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { surfaceNormal, type ViewState } from '@universe/engine';
import { mapsAt, readMaps, unpackMap, type EarthMap, type EarthPastIndex, type EarthPastSource, type Moves } from './earthPastFiles';
import { MOON_IMPACT, SYSTEM_TODAY } from './solarBirth';
import { TODAY, YEAR } from './cosmology';

const MILLION = 1e6 * YEAR;
/** All times here are in millions of years ago. The Earth had most of its size by the first of them. */
export const EARTH_BEGAN = 4540;
/** When the story of the Earth begins, in seconds after the Big Bang. */
export const EARTH_ZERO = TODAY - EARTH_BEGAN * MILLION;
/** When a world hit it and the Moon formed. */
export const MOON_CAME = (SYSTEM_TODAY - MOON_IMPACT) / MILLION;
/** When a rock some 10 kilometres wide hit what is now Mexico. */
export const DINOSAURS_ENDED = 66.04;
/** Lava flowed over much of Siberia: Burgess and Bowring 2015. */
const TRAPS = [252.3, 251.2] as const;

/** A row of moments, the oldest first, with a number for each. In between, it changes evenly. */
type Curve = readonly (readonly [ago: number, value: number])[];
export function along(curve: Curve, ago: number): number {
  const next = curve.findIndex(([then]) => then <= ago);
  if (next === 0) return curve[0]![1];
  if (next < 0) return curve.at(-1)![1];
  const [[from, low], [to, high]] = [curve[next - 1]!, curve[next]!];
  return low + ((high - low) * (from - ago)) / (from - to);
}

/** How far the Moon was, in radii of the Earth: 321,800 km 2.46 billion years ago (Lantink et al. 2022), 340,900 km 1.4 billion years ago (Meyers and Malinverno 2018). How it got there is made up. */
const MOON_AWAY: Curve = [[MOON_CAME, 2.6], [4496, 4], [4490, 7], [4470, 12], [4400, 20], [4000, 33], [3200, 44], [2460, 50.5], [1400, 53.5], [0, 60.3]];

/** From which latitude on there was ice, or 90 for none. Snowball Earth from Hoffman et al. 2017. The others are roughly drawn. */
const ICE_NORTH: Curve = [
  [2452, 90], [2440, 14], [2425, 14], [2412, 72], [2352, 72], [2340, 30], [2318, 30], [2305, 74], [2250, 60], [2235, 60], [2222, 90],
  [718.5, 90], [716.5, 0], [660, 0], [658.8, 88], [651, 88], [645, 60], [643, 0], [635.6, 0], [634.6, 90], [582, 90], [580.5, 55], [579.5, 55], [578, 90],
  [30, 90], [8, 84], [3.2, 78], [2.6, 66], [1, 60], [0.45, 56], [0.43, 48], [0.405, 76], [0.36, 58], [0.342, 50], [0.33, 75], [0.27, 54], [0.24, 72], [0.16, 54], [0.14, 48], [0.125, 77], [0.07, 60], [0.05, 57], [0.021, 49], [0.011, 74], [0, 74],
];
const ICE_SOUTH: Curve = [
  ...ICE_NORTH.slice(0, 27),
  [460, 90], [450, 72], [446, 52], [443.5, 56], [440, 78], [425, 90],
  [362, 90], [355, 80], [335, 66], [318, 48], [295, 44], [285, 52], [270, 68], [258, 90],
  [34.3, 90], [33.6, 72], [24, 76], [14, 70], [3, 68], [0.45, 66], [0.021, 62], [0, 66],
];
/** How high the sea stood, in metres from today, because ice on land took water out of it. Before that, it is in the maps. */
const TIDE: Curve = [[2.7, 0], [2.4, -40], [0.45, -60], [0.43, -120], [0.405, 0], [0.36, -90], [0.342, -115], [0.33, 0], [0.27, -100], [0.24, -15], [0.16, -90], [0.14, -125], [0.125, 5], [0.07, -80], [0.05, -75], [0.021, -125], [0.011, -40], [0.007, 0], [0, 0]];
/** How many degrees farther west to look than to where most land is, so that what happens is in view: the rock that hit Mexico, for one. */
const ASIDE_LOOK: Curve = [[150, 0], [72, 52], [64, 52], [30, 0], [0, 0]];
/** From 0 to 1, how much of the surface is molten, after what kept hitting it, and after the world that made the Moon. */
const MOLTEN: Curve = [[4540, 0.62], [MOON_CAME + 0.05, 0.42], [MOON_CAME - 0.4, 1], [4492, 0.95], [4480, 0.6], [4462, 0.28], [4435, 0.05], [4405, 0]];
/** How much of the sea there was, after the steam in the air had rained down. */
const FILLED: Curve = [[4462, 0], [4405, 1]];
const STEAM: Curve = [[4540, 0.2], [MOON_CAME, 0.1], [4488, 0.35], [4470, 0.9], [4440, 0.95], [4405, 0.45], [4300, 0.2], [0, 0.2]];
/** Haze as on Titan came and went between 2.65 and 2.5 billion years ago: Zerkle et al. 2012. */
const HAZE: Curve = [[3600, 0], [3300, 0.12], [2652, 0.12], [2640, 0.85], [2620, 0.85], [2610, 0.12], [2585, 0.12], [2575, 0.85], [2550, 0.85], [2540, 0.12], [2520, 0.12], [2512, 0.75], [2500, 0.75], [2485, 0.08], [2420, 0]];
/** How green iron made the sea, if that is right: Matsuo et al. 2025. */
const GREEN_SEA: Curve = [[4000, 0], [3000, 1], [2450, 1], [2000, 0.25], [1800, 0]];
/** Land turned red once there was oxygen in the air: Poulton et al. 2021. */
const RUST: Curve = [[2430, 0], [2200, 0.8], [1800, 1], [0, 1]];
/** How blue the air was. */
const BLUE_AIR: Curve = [[4405, 0], [4200, 0.6], [2430, 0.7], [2200, 1], [0, 1]];
/** Moss from about 470 million years ago, and forests from about 385. */
const PLANTS: Curve = [[472, 0], [430, 0.18], [400, 0.4], [385, 0.75], [355, 1], [0, 1]];
/** Rock from space, as long as it was hitting the Earth often. */
const RAIN: Curve = [[4540, 1], [4470, 0.5], [4300, 0.25], [3800, 0.08], [3400, 0]];

/** Whether it was a whole other world for a while, from one moment to another, with the ends softened. */
const between = (ago: number, from: number, to: number, soft: number) => Math.min(1, Math.max(0, (from - ago) / soft)) * Math.min(1, Math.max(0, (ago - to) / soft));

/** Everything about the look of the Earth that follows from the moment alone. */
export const looksAt = (ago: number) => ({
  molten: along(MOLTEN, ago),
  filled: along(FILLED, ago),
  steam: along(STEAM, ago),
  haze: along(HAZE, ago),
  greenSea: along(GREEN_SEA, ago),
  rust: along(RUST, ago),
  blueAir: along(BLUE_AIR, ago),
  plants: along(PLANTS, ago),
  iceNorth: along(ICE_NORTH, ago),
  iceSouth: along(ICE_SOUTH, ago),
  tide: along(TIDE, ago),
  rain: along(RAIN, ago),
  lava: between(ago, ...TRAPS, 0.25),
});

/** Hours in a day, where rocks and shells have told: Lantink et al. 2022, Meyers and Malinverno 2018, and de Winter et al. 2020. */
const DAYS: Curve = [[2460, 17], [1400, 18.7], [70, 23.5], [0, 24]];
/** Hours in a day, or null for times nobody has found out about. */
export const dayLength = (ago: number): number | null => (ago > DAYS[0]![0] ? null : along(DAYS, ago));

/** Names shown on the globe. */
export const EARTH_PLACES = ['Vilnius', 'Africa', 'North America', 'South America', 'Antarctica', 'India', 'Australia', 'Siberia', 'China'] as const;
/** The largest piece that has been put together from maps is kept on the graphics card for this many. */
const KEPT = 12;
/** Light comes from over the left shoulder, along the camera's axes, so that every side that one turns to can be seen. */
const LIGHT = new Vector3(-0.5, 0.42, 0.76).normalize();
/** Wider than the highest mountain and the bulge of the equator of the real one, which it covers. */
const RADIUS = 6.42e6;

export interface EarthPastOptions {
  source: EarthPastSource;
  random: () => number;
  /** Only the coarse maps. */
  sparing: boolean;
  pointScale: number;
  /** Where a moment is on the slider, from 0 to 1, for what goes on while it is dragged. */
  shareOf: (ago: number) => number;
}

/**
 * The Earth from a ball of molten rock until today. Maps of its surface are carried along with the plates, and
 * everything else follows from the moment alone, so time can be dragged either way.
 */
export class EarthPast {
  /** Add it to the Earth's frame, which is in metres. */
  readonly group = new Group();
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};
  /** Whether the files did not load. */
  failed = false;
  /** From 0 to 1, by how much of half the view's height it is drawn above the middle, out of the way of what covers the view. */
  lift = 0;
  private readonly source: EarthPastSource;
  private readonly sparing: boolean;
  private readonly shareOf: (ago: number) => number;
  private readonly ball: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly theia: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly moon: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly debris: Points<BufferGeometry, ShaderMaterial>;
  private index: EarthPastIndex | null = null;
  private loading: Promise<void> | null = null;
  private readonly maps = new Map<number, EarthMap>();
  private readonly moves = new Map<number, { moves: Moves; texture: DataTexture | null }>();
  private readonly loaded = new Set<string>();
  /** The maps that are on the graphics card, the one used last at the end. */
  private readonly textures = new Map<number, { texture: DataTexture; rows: number }>();
  /** Where the camera is, for the globe's radius of 1 and its axes. */
  private readonly eye = new Vector3(0, 0, 4);
  private ago = EARTH_BEGAN;

  constructor({ source, random, sparing, pointScale, shareOf }: EarthPastOptions) {
    this.source = source;
    this.sparing = sparing;
    this.shareOf = shareOf;
    // Its poles are along z.
    const sphere = new SphereGeometry(1, sparing ? 96 : 192, sparing ? 48 : 96).rotateX(Math.PI / 2);
    this.ball = new Mesh(sphere, groundMaterial());
    this.air = new Mesh(sphere, airMaterial());
    this.theia = new Mesh(sphere, worldMaterial(true));
    this.moon = new Mesh(sphere, worldMaterial(false));
    this.debris = new Points(debrisOf(random, sparing ? 5000 : 14_000), debrisMaterial(pointScale));
    for (const [i, part] of [this.ball, this.theia, this.moon, this.air, this.debris].entries()) {
      part.frustumCulled = false;
      part.renderOrder = 10 + i;
      this.group.add(part);
    }
    this.group.scale.setScalar(RADIUS);
    this.group.visible = false;
  }

  /** Whether files are on their way. */
  get busy(): boolean {
    return this.loading !== null;
  }

  /** Fetch what has not arrived yet. It may be called again after it has failed. */
  load(): Promise<void> {
    this.loading ??= this.fetch()
      .then(() => void (this.failed = false))
      .catch((error: unknown) => {
        console.warn('The history of the Earth did not load', error);
        this.failed = true;
      })
      .finally(() => {
        this.loading = null;
        this.onChange();
      });
    return this.loading;
  }

  private async fetch(): Promise<void> {
    const index = (this.index ??= await this.source.index());
    const files = Array.from({ length: Math.ceil(index.times.length / index.together) }, (_, file) => file);
    for (const fine of this.sparing ? [false] : [false, true]) {
      const left = files.filter((file) => !this.loaded.has(`${file}${fine}`) && (!fine || (file + 1) * index.together > index.known));
      // Several at once, and always those next that are nearest to the moment shown.
      const one = async (): Promise<void> => {
        while (left.length > 0) {
          const here = mapsAt(index.times, this.ago).map / index.together - 0.5;
          left.sort((a, b) => Math.abs(b - here) - Math.abs(a - here));
          const file = left.pop()!;
          for (const { map, heights, moves } of readMaps(index, file, await this.source.file(`${file}${fine ? '-fine' : ''}.bin`), fine)) {
            this.maps.set(map, heights);
            if (moves) this.moves.set(map, { moves, texture: null });
          }
          this.loaded.add(`${file}${fine}`);
          this.onChange();
        }
      };
      await Promise.all(Array.from({ length: 4 }, one));
    }
  }

  /** The side from which most land is in view today, as latitude and longitude. */
  static readonly SIDE = { latitude: 14, longitude: 12 };

  /** What to write names next to, in the Earth's frame: places of today, for as long as anybody knows where they were, and what is around. */
  places(): { name: string; position: Vector3 }[] {
    const { index, ago, group } = this;
    const found: { name: string; position: Vector3 }[] = [];
    const add = (name: string, at: Vector3) => found.push({ name, position: at.clone().applyQuaternion(group.quaternion).multiplyScalar(RADIUS).add(group.position) });
    if (this.theia.visible) add('Theia', this.theia.position);
    if (this.moon.visible && ago < MOON_CAME - 5 && this.moon.position.length() < 30) add('Moon', this.moon.position);
    if (!index || ago > index.times[index.plates]!) return found;
    const { map, share } = mapsAt(index.times, ago);
    for (const name of EARTH_PLACES) {
      const [from, to] = [index.places[name]?.[map], index.places[name]?.[map + 1]];
      if (!from || !to) continue;
      const at = onGlobe(from).lerp(onGlobe(to), share).normalize();
      // Not on the far side, nor right at the edge.
      if (at.dot(this.eye) > 1.5) add(name, at);
    }
    return found;
  }

  /** Where one of the places was, for a ball of radius 1, or null. */
  private placeAt(name: string, ago: number): Vector3 | null {
    const { index } = this;
    if (!index) return null;
    const { map, share } = mapsAt(index.times, ago);
    const [from, to] = [index.places[name]?.[map], index.places[name]?.[map + 1]];
    return from && to ? onGlobe(from).lerp(onGlobe(to), share).normalize() : null;
  }

  /** `moon` is where the Moon is today, in the Earth's frame. */
  update({ local, viewport }: ViewState, ago: number, shown: number, moon: Vector3): void {
    const { group, index } = this;
    group.visible = shown > 0;
    this.ago = ago;
    if (!group.visible) return;
    const distance = local.position.length();
    // Raised along the camera's own upright, so that it stays at the same place in the view however one turns it.
    const up = UP.set(0, 1, 0).applyQuaternion(local.orientation);
    group.position.copy(up).multiplyScalar(distance * Math.tan(Math.PI / 6) * this.lift * shown);
    // Nobody knows how far east or west anything was, so the globe may as well show the side with most land. Today it stands as it really does.
    const at = index ? mapsAt(index.times, ago) : null;
    const turn = at ? index!.face.at(-1)! - index!.face[at.map]! - (index!.face[at.map + 1]! - index!.face[at.map]!) * at.share : 0;
    group.quaternion.setFromAxisAngle(NORTH, ((turn + along(ASIDE_LOOK, ago)) * Math.PI) / 180);
    const back = group.quaternion.clone().invert();
    this.eye.copy(local.position).sub(group.position).applyQuaternion(back).divideScalar(RADIUS);
    const light = LIGHT.clone().applyQuaternion(local.orientation).applyQuaternion(back);

    const looks = looksAt(ago);
    const share = this.shareOf(ago);
    const ground = this.ball.material.uniforms;
    this.show(ago, ground);
    for (const [name, value] of Object.entries(looks)) if (ground[name]) ground[name]!.value = value;
    const air = this.air.material.uniforms;
    for (const uniforms of [ground, air, this.theia.material.uniforms, this.moon.material.uniforms, this.debris.material.uniforms]) {
      uniforms.eye!.value.copy(this.eye);
      uniforms.light!.value.copy(light);
      uniforms.shown!.value = shown;
      uniforms.share!.value = share;
    }

    // The rock that ended the time of the dinosaurs. The flash and the dark lasted days and years, and are drawn far longer.
    const since = share - this.shareOf(DINOSAURS_ENDED);
    ground.struck!.value = since < 0 ? -1 : since / HIT_LASTS;
    const crater = this.placeAt('Chicxulub', DINOSAURS_ENDED);
    if (crater) ground.crater!.value.copy(crater);
    const traps = this.placeAt('Siberian Traps', TRAPS[0]);
    if (traps) ground.traps!.value.copy(traps);

    const airs = AIR.copy(BLUE).lerp(STEAMY, Math.max(0, looks.steam - 0.25) / 0.75).lerp(ORANGE, looks.haze).lerp(GLOWING, Math.min(1, looks.molten * 1.4));
    air.tint!.value.copy(airs);
    air.thick!.value = Math.max(looks.blueAir * 0.8, looks.steam, looks.haze, looks.molten * 0.8);
    ground.tint!.value.copy(airs);
    ground.thick!.value = air.thick!.value;

    this.placeMoon(ago, share, moon, back);
    const dots = Math.min(1.4, Math.max(0.7, viewport.height / 800));
    this.debris.material.uniforms.dots!.value = dots;
  }

  /** The world that hit the Earth, what was thrown up, and the Moon that formed from it. */
  private placeMoon(ago: number, share: number, today: Vector3, back: typeof this.group.quaternion): void {
    const hit = this.shareOf(MOON_CAME);
    const until = (hit - share) / 0.034;
    this.theia.visible = until > 0;
    if (this.theia.visible) {
      // It falls ever faster, and does not hit head-on.
      const away = 1.2 + 26 * (until ** 0.75 * 0.6 + until * 0.4);
      this.theia.position.copy(FROM).multiplyScalar(away).addScaledVector(ASIDE, 0.75 - 0.5 * Math.min(1, until));
      this.theia.scale.setScalar(0.53);
      this.theia.visible = until < 1.6;
    }
    this.debris.visible = ago < MOON_CAME && share - hit < DEBRIS_LASTS;
    this.debris.material.uniforms.since!.value = (share - hit) / DEBRIS_LASTS;

    const grown = Math.min(1, Math.max(0, (share - hit) / 0.03));
    this.moon.visible = ago < MOON_CAME;
    this.moon.scale.setScalar(0.2727 * Math.cbrt(grown));
    // It ends where it is today. On the way there it went round far more often than this.
    const turns = -MOON_TURNS * (1 - share) * 2 * Math.PI;
    this.moon.position.copy(today).applyQuaternion(back).normalize().applyAxisAngle(NORTH, turns).multiplyScalar(along(MOON_AWAY, ago));
    this.moon.material.uniforms.molten!.value = Math.max(0, 1 - grown * 0.75) + 0.25 * along([[4480, 1], [4380, 0]], ago);
  }

  /** Puts the two maps around a moment on the graphics card, or the nearest ones that have arrived. */
  private show(ago: number, uniforms: ShaderMaterial['uniforms']): void {
    const { index, maps } = this;
    uniforms.mapped!.value = index && maps.size > 0 ? 1 : 0;
    if (!index || maps.size === 0) return;
    let { map, share } = mapsAt(index.times, ago);
    let next = map + 1;
    if (!maps.has(map) || !maps.has(next)) {
      map = next = [...maps.keys()].reduce((best, one) => (Math.abs(one - map) < Math.abs(best - map) ? one : best));
      share = 0;
    }
    uniforms.before!.value = this.textureOf(map);
    uniforms.after!.value = this.textureOf(next);
    uniforms.on!.value = share;
    uniforms.levels!.value.set(index.sea, index.deepest, index.highest);
    const moves = this.moves.get(map)!;
    moves.texture ??= textureFrom(moves.moves, index.moveRows, RGBAFormat);
    uniforms.moves!.value = moves.texture;
    uniforms.reach!.value = map === next ? 0 : index.reach[map]!;
  }

  private textureOf(map: number): DataTexture {
    const { textures } = this;
    const heights = this.maps.get(map)!;
    let found = textures.get(map);
    textures.delete(map);
    // A finer one may have come since.
    if (found && found.rows !== heights.rows) {
      found.texture.dispose();
      found = undefined;
    }
    found ??= { texture: textureFrom(unpackMap(heights), heights.rows, RedFormat), rows: heights.rows };
    textures.set(map, found);
    if (textures.size > KEPT) {
      const [oldest, { texture }] = textures.entries().next().value!;
      texture.dispose();
      textures.delete(oldest);
    }
    return found.texture;
  }

  dispose(): void {
    for (const { texture } of this.textures.values()) texture.dispose();
    for (const { texture } of this.moves.values()) texture?.dispose();
    for (const part of [this.ball, this.air, this.theia, this.moon, this.debris]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

const NORTH = new Vector3(0, 0, 1);
const UP = new Vector3();
const AIR = new Color();
const BLUE = new Color('#4f94ff');
const STEAMY = new Color('#e6e3df');
const ORANGE = new Color('#e08a35');
const GLOWING = new Color('#ff5a1f');
/** From where the other world comes, for whoever looks from the side that the story opens with, and by how much it misses the middle. */
const FROM = surfaceNormal({ latitude: 22, longitude: EarthPast.SIDE.longitude - 68 });
const ASIDE = surfaceNormal({ latitude: 50, longitude: EarthPast.SIDE.longitude + 60 });
/** How much of the slider what was thrown up takes to come together, and the light and dark of the rock from space. */
const DEBRIS_LASTS = 0.045;
const HIT_LASTS = 0.03;
/** How often the Moon goes round over the whole slider. Really, it was tens of billions of times. */
const MOON_TURNS = 26;

const onGlobe = ([latitude, longitude]: readonly [number, number]) => surfaceNormal({ latitude, longitude });

function textureFrom(data: Uint8Array<ArrayBuffer>, rows: number, format: typeof RedFormat | typeof RGBAFormat): DataTexture {
  const texture = new DataTexture(data, 2 * rows, rows, format);
  Object.assign(texture, { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
}

// --- What is thrown up ------------------------------------------------------------

function debrisOf(random: () => number, count: number): BufferGeometry {
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new BufferAttribute(seeds, 4));
  return geometry;
}

// --- Shaders ------------------------------------------------------------------------

const SHARED = () => ({ eye: { value: new Vector3() }, light: { value: new Vector3(0, 0, 1) }, shown: { value: 0 }, share: { value: 0 } });
const BLENDS = { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

const BALL_VERTEX = /* glsl */ `
  varying vec3 place;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    place = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

/** Smooth hills, from 0 to 1, that are the same everywhere for the same place. */
const NOISE = /* glsl */ `
  float grainAt(vec3 cell) {
    cell = fract(cell * vec3(0.1031, 0.1030, 0.0973));
    cell += dot(cell, cell.yxz + 33.33);
    return fract((cell.x + cell.y) * cell.z);
  }
  float hills(vec3 at) {
    vec3 cell = floor(at);
    vec3 part = at - cell;
    part = part * part * (3.0 - 2.0 * part);
    vec2 step = vec2(0.0, 1.0);
    return mix(
      mix(mix(grainAt(cell), grainAt(cell + step.yxx), part.x), mix(grainAt(cell + step.xyx), grainAt(cell + step.yyx), part.x), part.y),
      mix(mix(grainAt(cell + step.xxy), grainAt(cell + step.yxy), part.x), mix(grainAt(cell + step.xyy), grainAt(cell + step.yyy), part.x), part.y),
      part.z);
  }
  float layers(vec3 at) {
    return 0.5 * hills(at) + 0.27 * hills(at * 2.03 + 7.1) + 0.15 * hills(at * 4.1 + 3.7) + 0.08 * hills(at * 8.3 + 1.9);
  }
  /** Molten rock with a crust that has torn: its light, for how much of it is molten and how the crust has drifted. */
  vec3 lavaAt(vec3 at, float molten, float drift) {
    vec3 bent = at * 3.2 + 1.7 * vec3(layers(at * 2.1 + drift), layers(at * 2.1 + 9.2 - drift), layers(at * 2.1 + 4.6));
    float crack = 1.0 - abs(2.0 * layers(bent) - 1.0);
    float fine = 1.0 - abs(2.0 * layers(bent * 2.7 + 5.0) - 1.0);
    float torn = smoothstep(1.02 - 0.62 * molten, 1.16 - 0.42 * molten, 0.72 * crack + 0.32 * fine);
    // Where all of it is molten, brighter and darker streams are left.
    float stream = 0.34 + 0.75 * crack * crack + 0.25 * (fine - 0.6);
    float heat = clamp(mix(torn * (0.55 + 0.6 * molten), stream, smoothstep(0.7, 1.0, molten)), 0.0, 1.0);
    return mix(vec3(0.0), mix(vec3(0.7, 0.05, 0.0), mix(vec3(1.0, 0.32, 0.03), vec3(1.0, 0.82, 0.42), smoothstep(0.6, 1.0, heat)), smoothstep(0.15, 0.65, heat)), smoothstep(0.0, 0.25, heat));
  }
`;

function groundMaterial(): ShaderMaterial {
  const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat);
  Object.assign(blank, { minFilter: NearestFilter, magFilter: NearestFilter, needsUpdate: true });
  const numbers = Object.fromEntries([...Object.keys(looksAt(0)), 'mapped', 'on', 'reach', 'struck', 'thick'].map((name) => [name, { value: 0 }]));
  return new ShaderMaterial({
    ...BLENDS,
    uniforms: {
      ...SHARED(),
      ...numbers,
      before: { value: blank },
      after: { value: blank },
      moves: { value: blank },
      levels: { value: new Vector3(154, 9000, 7500) },
      crater: { value: new Vector3(0, 1, 0) },
      traps: { value: new Vector3(0, 1, 0) },
      tint: { value: new Color() },
    },
    vertexShader: BALL_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 place;
      uniform vec3 eye, light, levels, crater, traps, tint;
      uniform float shown, share, mapped, on, reach, struck, thick;
      uniform float molten, filled, steam, haze, greenSea, rust, plants, iceNorth, iceSouth, tide, rain, lava;
      uniform sampler2D before, after, moves;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}

      vec2 onMap(vec3 at) {
        return vec2(atan(at.y, at.x) / 6.2831853 + 0.5, acos(clamp(at.z, -1.0, 1.0)) / 3.14159265);
      }
      /** How high the ground is, as a byte: both maps are carried along by what moves there. */
      float byteAt(vec3 at, vec3 moved) {
        float then = textureLod(before, onMap(normalize(at - moved * on)), 0.0).r;
        float later = textureLod(after, onMap(normalize(at + moved * (1.0 - on))), 0.0).r;
        return 255.0 * mix(then, later, on);
      }
      float metres(float byte) {
        float from = byte - levels.x;
        float low = (from + 0.5) / (0.5 - levels.x);
        float high = max(0.0, from - 0.5) / (254.5 - levels.x);
        return from < 0.0 ? -levels.y * low * low : levels.z * high * high;
      }

      void main() {
        #include <logdepthbuf_fragment>
        vec3 at = normalize(place);
        vec3 look = normalize(eye - at);
        vec3 east = normalize(vec3(-at.y, at.x, 1e-5));
        vec3 north = cross(at, east);
        vec4 carried = textureLod(moves, onMap(at), 0.0);
        vec3 moved = (carried.xyz * 255.0 - 128.0) / 127.0 * reach;
        float wet = carried.a;

        float height = mapped > 0.5 ? metres(byteAt(at, moved)) : -4000.0;
        // How steep it is, over some 40 kilometres each way.
        const float APART = 0.0062;
        vec2 slope = vec2(0.0);
        if (mapped > 0.5) {
          slope = vec2(
            metres(byteAt(normalize(at + east * APART), moved)) - metres(byteAt(normalize(at - east * APART), moved)),
            metres(byteAt(normalize(at + north * APART), moved)) - metres(byteAt(normalize(at - north * APART), moved))) / (2.0 * APART * 6371000.0);
        }
        // Little details that the maps do not have.
        float grain = layers(at * 34.0);
        float shore = height - tide + (grain - 0.5) * 60.0 * smoothstep(600.0, 0.0, abs(height - tide));
        // Before all of the sea had rained down, only the lowest places were under water.
        float level = mix(-7000.0, 0.0, filled);
        float land = smoothstep(-12.0, 12.0, shore - level);
        slope *= mix(6.0, 26.0, land);
        slope = slope / (1.0 + 0.7 * length(slope));
        vec3 upright = normalize(at - east * slope.x - north * slope.y);

        float latitude = degrees(asin(clamp(at.z, -1.0, 1.0)));
        float far = abs(latitude);
        float high = max(0.0, height);

        // Bare rock: dark and grey at first, and red once there was oxygen.
        vec3 rock = mix(vec3(0.10, 0.095, 0.095), vec3(0.23, 0.21, 0.19), grain);
        rock = mix(rock, mix(vec3(0.15, 0.062, 0.032), vec3(0.32, 0.165, 0.09), grain), rust);
        rock = mix(rock, vec3(0.25, 0.22, 0.19), smoothstep(1200.0, 3600.0, high) * rust);
        // Plants, where there is rain. Air sinks and dries out some 25 degrees from the equator, and far from the sea.
        float patchy = layers(at * 4.3 + 21.0) - 0.5;
        float belt = max(0.0, far + 22.0 * patchy);
        float dry = clamp(exp(-pow((belt - 24.0) / 11.0, 2.0)) * 1.0 + 0.72 - 1.75 * wet + 0.5 * (layers(at * 12.0 + 5.0) - 0.5) + 0.25 * (grain - 0.5), 0.0, 1.0);
        dry *= smoothstep(1.0, 17.0, belt) * 0.8 + 0.2;
        vec3 green = mix(vec3(0.035, 0.105, 0.025), vec3(0.085, 0.15, 0.045), smoothstep(8.0, 40.0, far));
        green = mix(green, vec3(0.075, 0.115, 0.055), smoothstep(48.0, 62.0, far));
        green = mix(green, vec3(0.21, 0.20, 0.13), smoothstep(62.0, 74.0, far));
        green = mix(green, vec3(0.235, 0.215, 0.095), smoothstep(0.2, 0.6, dry));
        float grows = plants * (1.0 - smoothstep(0.5, 0.92, dry)) * (1.0 - smoothstep(1800.0, 3800.0, high));
        vec3 sand = mix(rock, mix(vec3(0.40, 0.25, 0.13), vec3(0.56, 0.41, 0.24), layers(at * 7.0 + 2.0) * 1.6 - 0.3), (0.25 + 0.55 * plants) * smoothstep(0.5, 0.9, dry) * rust);
        vec3 ground = mix(sand, green * (0.8 + 0.5 * grain), grows);

        float depth = max(0.0, level - shore);
        float shallow = exp(-depth / 260.0);
        vec3 water = mix(vec3(0.008, 0.03, 0.095), vec3(0.03, 0.21, 0.28), shallow);
        water += vec3(0.006, 0.018, 0.035) * smoothstep(5200.0, 2200.0, depth);
        water = mix(water, mix(vec3(0.012, 0.085, 0.06), vec3(0.09, 0.26, 0.15), shallow), 0.85 * greenSea);
        vec3 color = mix(water, ground, land);

        // Ice reaches further where it snows more, and up on mountains. The sea freezes only nearer to the poles.
        float edge = latitude > 0.0 ? iceNorth : iceSouth;
        float rough = (layers(at * 9.0 + 3.0) - 0.5) * 14.0 + (grain - 0.5) * 5.0;
        float ice = smoothstep(-1.5, 1.5, far + 3.0 * smoothstep(12.0, 0.0, edge) + rough * smoothstep(0.0, 12.0, edge) - edge - mix(mix(9.0, 0.0, smoothstep(20.0, 0.0, edge)), (0.45 - wet) * 12.0 * smoothstep(0.0, 20.0, edge) - high * 0.0045, land));
        ice *= step(edge, 89.0);
        // Snow on mountains whenever it was not too warm.
        ice = max(ice, land * smoothstep(0.0, 700.0, high - mix(5200.0, 900.0, smoothstep(10.0, 68.0, far)) - (edge > 89.0 ? 1800.0 : 0.0)) * filled);
        vec3 frozen = mix(vec3(0.62, 0.72, 0.80), vec3(0.88, 0.91, 0.94), 0.55 + 0.45 * land) * (0.86 + 0.24 * layers(at * 15.0));
        color = mix(color, frozen, ice);

        float sun = dot(upright, light);
        float day = smoothstep(-0.08, 0.35, dot(at, light));
        float bright = mix(max(0.0, sun), max(0.0, dot(at, light)), 0.35);
        vec3 seen = color * (0.035 + 1.55 * bright * day);
        // The light of the Sun on water.
        float glint = pow(max(0.0, dot(normalize(light + look), at)), 90.0) * (1.0 - land) * (1.0 - ice) * filled;
        seen += vec3(1.0, 0.95, 0.85) * glint * 0.35;

        // Clouds, which nobody can know. They stay thin so that land can be seen.
        vec3 blown = at * vec3(3.2, 3.2, 5.6) + vec3(share * 9.0, -share * 6.0, share * 4.0);
        float cloud = layers(blown + 1.6 * layers(at * 2.4 + share * 5.0));
        float cover = smoothstep(0.62 - 0.52 * steam, 0.86 - 0.4 * steam, cloud) * (steam > 0.21 ? 1.0 : 0.5) * filled;
        cover = max(cover, 0.94 * smoothstep(0.55, 0.95, steam));
        vec3 clouds = vec3(0.86, 0.87, 0.89) * (0.72 + 0.45 * cloud) * (0.03 + 1.25 * max(0.0, dot(at, light)));

        // Molten rock shines by itself.
        if (molten > 0.0) {
          vec3 crust = mix(vec3(0.028, 0.022, 0.022), vec3(0.075, 0.058, 0.052), grain) * (0.15 + 1.3 * max(0.0, dot(at, light)));
          float melt = clamp(molten * 1.6, 0.0, 1.0);
          seen = mix(seen, crust, max(melt, 1.0 - filled));
          seen += lavaAt(at, molten, share * 14.0) * 1.15 * smoothstep(0.0, 0.12, molten);
        }
        // Rocks from space keep hitting it. Each spot has its turn.
        if (rain > 0.0) {
          for (int i = 0; i < 6; i++) {
            float turn = share * 150.0 + float(i) * 0.171;
            float hit = floor(turn);
            float age = turn - hit;
            vec3 spot = normalize(vec3(grainAt(vec3(hit, float(i), 1.0)), grainAt(vec3(hit, float(i), 2.0)), grainAt(vec3(hit, float(i), 3.0))) - 0.5);
            float size = 0.025 + 0.09 * pow(grainAt(vec3(hit, float(i), 4.0)), 4.0);
            float near = length(at - spot) / size;
            float falls = step(grainAt(vec3(hit, float(i), 5.0)), rain);
            seen += falls * vec3(1.0, 0.55, 0.2) * 1.6 * exp(-near * near) * exp(-age * 5.0) * smoothstep(0.0, 0.02, age);
          }
        }
        if (lava > 0.0) {
          float near = smoothstep(0.30, 0.10, length(at - traps) + 0.12 * (grain - 0.5));
          seen = mix(seen, vec3(0.02), 0.8 * near * lava * land);
          seen += lavaAt(at * 4.0, 0.62, share * 9.0) * near * lava * land * 1.2;
          seen *= 1.0 - 0.28 * lava;
        }
        seen = mix(seen, clouds, cover * (1.0 - 0.75 * clamp(molten * 2.2, 0.0, 1.0)));

        // The rock that ended the time of the dinosaurs: a flash, glowing rock that rains down ever farther away, and then dark dust.
        if (struck >= 0.0 && struck < 1.0) {
          float away = acos(clamp(dot(at, crater), -1.0, 1.0));
          float spread = 3.3 * pow(struck / 0.42, 0.7);
          float dust = smoothstep(spread + 0.12, spread - 0.5, away + 0.25 * (layers(at * 6.0) - 0.5)) * (1.0 - smoothstep(0.5, 1.0, struck));
          seen = mix(seen, vec3(0.055, 0.042, 0.034) * (0.25 + max(0.0, dot(at, light))) * (0.7 + 0.7 * layers(at * 7.0 + struck * 3.0)), 0.93 * dust);
          float rim = exp(-pow((away - spread) / 0.10, 2.0)) * (1.0 - smoothstep(0.18, 0.42, struck));
          seen += vec3(1.0, 0.34, 0.07) * rim * (0.5 + 0.8 * layers(at * 20.0));
          float flash = exp(-struck * 16.0);
          seen += vec3(1.0, 0.86, 0.62) * 3.2 * flash * exp(-pow(away / (0.05 + 0.5 * struck), 2.0));
          seen += vec3(1.0, 0.3, 0.06) * 1.6 * exp(-struck * 7.0) * exp(-pow(away / 0.07, 2.0));
        }

        // Air in front of it, more of it towards the edge.
        float slant = 1.0 - max(0.0, dot(at, look));
        float air = thick * (0.05 + 0.75 * pow(slant, 3.2));
        float lit = 0.03 + 1.1 * smoothstep(-0.12, 0.7, dot(at, light));
        seen = mix(seen, tint * lit * (molten > 0.4 ? 0.8 : 1.0), clamp(air, 0.0, 0.92));
        seen = mix(seen, vec3(0.80, 0.42, 0.13) * lit * (0.82 + 0.3 * layers(at * vec3(2.0, 2.0, 7.0) + share * 6.0)), 0.93 * haze);

        gl_FragColor = vec4(seen, 1.0) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The glow of the air around the edge. */
function airMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    side: BackSide,
    uniforms: { ...SHARED(), tint: { value: new Color() }, thick: { value: 0 } },
    vertexShader: BALL_VERTEX.replace('vec4(position, 1.0)', 'vec4(position * 1.055, 1.0)'),
    fragmentShader: /* glsl */ `
      varying vec3 place;
      uniform vec3 eye, light, tint;
      uniform float shown, thick;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray = normalize(place * 1.055 - eye);
        // How near the line of sight comes to the ball, which is where most of the air on it is.
        vec3 nearest = eye - ray * dot(eye, ray);
        float height = (length(nearest) - 1.0) / 0.055;
        if (height > 1.0) discard;
        float glow = exp(-max(0.0, height) * 4.5) * (1.0 - smoothstep(0.7, 1.0, height)) * thick;
        glow *= 0.04 + smoothstep(-0.35, 0.5, dot(normalize(nearest), light));
        gl_FragColor = vec4(tint * glow, glow * 0.35) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Another world: the one that hits the Earth, or the Moon. */
function worldMaterial(hot: boolean): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    uniforms: { ...SHARED(), molten: { value: hot ? 0.38 : 0 } },
    vertexShader: BALL_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 place;
      uniform vec3 light;
      uniform float shown, share, molten;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 at = normalize(place);
        // Dark plains of old lava, and brighter highlands.
        float plains = smoothstep(0.47, 0.60, layers(at * 1.9 + 11.0));
        vec3 rock = mix(vec3(0.30, 0.29, 0.28), vec3(0.13, 0.13, 0.135), plains) * (0.75 + 0.5 * layers(at * 13.0));
        rock = mix(rock, vec3(0.06, 0.045, 0.04), clamp(molten * 2.0, 0.0, 1.0));
        vec3 seen = rock * (0.02 + 1.6 * max(0.0, dot(at, light)));
        seen += lavaAt(at * 0.8 + 4.0, molten, share * 8.0) * smoothstep(0.0, 0.12, molten);
        gl_FragColor = vec4(seen, 1.0) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}

/** What is thrown up when the world hits: first a cloud, then a disc around the equator, and then a Moon. */
function debrisMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms: { ...SHARED(), since: { value: 0 }, dots: { value: 1 }, from: { value: FROM.clone().multiplyScalar(1.05) }, aside: { value: ASIDE.clone() } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform vec3 eye, from, aside;
      uniform float since, dots, shown;
      varying vec3 glow;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // Where it ends up in the disc, and how fast it goes round there.
        float size = 1.25 + 3.4 * pow(seed.x, 1.4);
        float turn = 6.2831853 * (seed.y + since * 5.5 * pow(size, -1.5) * 2.0);
        vec3 disc = vec3(size * cos(turn), size * sin(turn), (seed.z - 0.5) * 0.22 * size * (1.0 - 0.7 * smoothstep(0.1, 0.6, since)));
        // At first it flies out from where the world hit.
        vec3 out_ = normalize(from + aside * (0.4 + 1.3 * seed.y) + (vec3(seed.x, seed.z, seed.w) - 0.5) * 1.9);
        vec3 thrown = from * 0.9 + out_ * (0.15 + 5.0 * seed.w) * (1.0 - exp(-since * 9.0));
        vec3 at = mix(thrown, disc, smoothstep(0.05, 0.42, since));
        vec4 there = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * there;
        #include <logdepthbuf_vertex>
        // It comes together, or falls back.
        float left = 1.0 - smoothstep(0.35 + 0.5 * seed.w, 0.5 + 0.5 * seed.w, since);
        float heat = exp(-since * 3.2);
        glow = mix(vec3(0.42, 0.20, 0.13), vec3(1.0, 0.62, 0.28), heat) * left * smoothstep(0.0, 0.015, since) * (0.35 + 0.65 * seed.z) * shown;
        gl_PointSize = left > 0.0 ? ${pointScale.toFixed(2)} * dots * (1.3 + 2.6 * seed.w * seed.w) : 0.0;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 glow;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float round_ = 1.0 - smoothstep(0.25, 1.0, length(gl_PointCoord * 2.0 - 1.0));
        gl_FragColor = vec4(glow * round_, 0.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

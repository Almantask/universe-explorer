import { Color, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, Quaternion, RedFormat, RepeatWrapping, RGBAFormat, SphereGeometry, Texture, Vector3, Vector4, type Data3DTexture, type ShaderMaterial } from 'three';
import { surfaceNormal, type ViewState } from '@universe/engine';
import { TODAY, YEAR } from './cosmology';
import { mapsAt, readMaps, unpackMap, type EarthMap, type EarthPastIndex, type EarthPastSource, type Moves } from './earthPastFiles';
import { airMaterial, groundMaterial } from './earthPastGround';
import { CONTACT, MOON_TURNS, MoonImpact, readImpact } from './earthPastImpact';
import { stormsAt, Strikes, strikesAt, type Strike } from './earthPastStrikes';
import { grainTexture } from './grainTexture';
import { MOON_IMPACT, SYSTEM_TODAY } from './solarBirth';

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
const MOON_AWAY: Curve = [[MOON_CAME, 2.6], [4494, 4], [4486, 4.7], [4478, 6], [4468, 9.5], [4400, 20], [4000, 33], [3200, 44], [2460, 50.5], [1400, 53.5], [0, 60.3]];

/** From which latitude on there was ice, or 90 for none. Snowball Earth from Hoffman et al. 2017. The others are roughly drawn. */
const ICE_NORTH: Curve = [
  [2452, 90], [2440, 14], [2425, 14], [2412, 72], [2352, 72], [2340, 30], [2318, 30], [2305, 74], [2250, 60], [2235, 60], [2222, 90],
  [718.5, 90], [716.5, 0], [660, 0], [658.8, 88], [651, 88], [645, 60], [643, 0], [635.6, 0], [634.6, 90], [582, 90], [580.5, 55], [579.5, 55], [578, 90],
  [30, 90], [8, 84], [3.2, 78], [2.6, 66], [1, 60], [0.45, 56], [0.43, 48], [0.405, 76], [0.36, 58], [0.342, 50], [0.33, 75], [0.27, 54], [0.24, 72], [0.16, 54], [0.14, 48], [0.125, 77], [0.07, 60], [0.05, 57], [0.021, 49], [0.011, 74], [0, 74],
];
const ICE_SOUTH: Curve = [
  // The same in the south, for as long as nobody can tell the two apart.
  ...ICE_NORTH.filter(([then]) => then > 500),
  [460, 90], [450, 72], [446, 52], [443.5, 56], [440, 78], [425, 90],
  [362, 90], [355, 80], [335, 66], [318, 48], [295, 44], [285, 52], [270, 68], [258, 90],
  [34.3, 90], [33.6, 72], [24, 76], [14, 70], [3, 68], [0.45, 66], [0.021, 62], [0, 66],
];
/** How high the sea stood, in metres from today, because ice on land took water out of it. Before that, it is in the maps. */
const TIDE: Curve = [[2.7, 0], [2.4, -40], [0.45, -60], [0.43, -120], [0.405, 0], [0.36, -90], [0.342, -115], [0.33, 0], [0.27, -100], [0.24, -15], [0.16, -90], [0.14, -125], [0.125, 5], [0.07, -80], [0.05, -75], [0.021, -125], [0.011, -40], [0.007, 0], [0, 0]];
/** How many degrees farther west to look than to where most land is, so that what happens is in view: the rock that hit Mexico, for one. */
const ASIDE_LOOK: Curve = [[150, 0], [72, 78], [64.5, 78], [30, 0], [0, 0]];
/** From 0 to 1, how much of the surface is molten, after what kept hitting it, and after the world that made the Moon. */
const MOLTEN: Curve = [[4540, 0.62], [4505, 0.5], [MOON_CAME, 0.42], [MOON_CAME - 0.6, 0.55], [MOON_CAME - 4, 1], [4489, 0.96], [4480, 0.6], [4462, 0.28], [4435, 0.05], [4405, 0]];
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
/** Rock from space, as long as it was hitting the Earth often. While a whole world does, the small ones are left out. */
const RAIN: Curve = [[4540, 1], [MOON_CAME + 1.5, 1], [MOON_CAME + 0.4, 0], [4482, 0], [4472, 0.55], [4300, 0.3], [3800, 0.1], [3400, 0]];
/** How much the ground glowed with volcanoes. */
const FIRES: Curve = [[4540, 1], [4405, 0.9], [3500, 0.62], [2500, 0.3], [1800, 0.14], [0, 0.06]];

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
  fires: along(FIRES, ago),
});

/** Hours in a day, where rocks and shells have told: Lantink et al. 2022, Meyers and Malinverno 2018, and de Winter et al. 2020. */
const DAYS: Curve = [[2460, 17], [1400, 18.7], [70, 23.5], [0, 24]];
/** Hours in a day, or null for times nobody has found out about. */
export const dayLength = (ago: number): number | null => (ago > DAYS[0]![0] ? null : along(DAYS, ago));

/** Names shown on the globe. */
export const EARTH_PLACES = ['Vilnius', 'Africa', 'North America', 'South America', 'Antarctica', 'India', 'Australia', 'Siberia', 'China'] as const;
/** The largest piece that has been put together from maps is kept on the graphics card for this many. */
const KEPT = 12;

export interface EarthPastOptions {
  source: EarthPastSource;
  random: () => number;
  /** Only the coarse maps, and fewer pieces of everything. */
  sparing: boolean;
  pointScale: number;
  /** Where a moment is on the slider, from 0 to 1, for what goes on while it is dragged. */
  shareOf: (ago: number) => number;
}

/**
 * The Earth from a ball of molten rock until today. Maps of its surface are carried along with the plates, a
 * simulation tells what the blow that made the Moon did, and everything else follows from the moment alone, so time
 * can be dragged either way.
 */
export class EarthPast {
  /** Light usually comes from over the left shoulder, along the camera's axes, so that every side that one turns to can be seen. */
  static readonly LIGHT = new Vector3(-0.62, 0.42, 0.66).normalize();
  /** In metres. It is wider than the highest mountain and the bulge of the equator of the real one, which it covers. */
  static readonly RADIUS = 6.42e6;
  /** Add it to the Earth's frame, which is in metres. */
  readonly group = new Group();
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};
  /** Whether the files did not load. */
  failed = false;
  /** Where light comes from, along the camera's axes: right, up and towards whoever looks. */
  readonly light = EarthPast.LIGHT.clone();
  private readonly source: EarthPastSource;
  private readonly sparing: boolean;
  private readonly pointScale: number;
  private readonly shareOf: (ago: number) => number;
  /** Uneven like nature is, for whatever else needs that. */
  readonly grains: Data3DTexture;
  private readonly ball: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly impact: MoonImpact;
  private readonly strikes: Strikes;
  private readonly falling: Strike[] = [];
  private index: EarthPastIndex | null = null;
  private loading: Promise<void> | null = null;
  private readonly maps = new Map<number, EarthMap>();
  private readonly moves = new Map<number, { moves: Moves; texture: DataTexture | null }>();
  private readonly loaded = new Set<string>();
  /** The maps that are on the graphics card, the one used last at the end. */
  private readonly textures = new Map<number, { texture: DataTexture; rows: number }>();
  /** What satellites see today. */
  private picture: Texture | null = null;
  /** Where the camera is, for the globe's radius of 1 and its axes. */
  private readonly eye = new Vector3(0, 0, 4);
  private ago = EARTH_BEGAN;

  constructor({ source, random, sparing, pointScale, shareOf }: EarthPastOptions) {
    this.source = source;
    this.sparing = sparing;
    this.pointScale = pointScale;
    this.shareOf = shareOf;
    this.grains = grainTexture();
    const { grains } = this;
    // Its poles are along z.
    const sphere = new SphereGeometry(1, sparing ? 128 : 256, sparing ? 64 : 128).rotateX(Math.PI / 2);
    this.ball = new Mesh(sphere, groundMaterial(grains, Object.keys(looksAt(0))));
    this.air = new Mesh(sphere, airMaterial(grains));
    this.impact = new MoonImpact({ random, sparing, pointScale, grains, sphere });
    this.strikes = new Strikes({ random, sparing, pointScale, grains });
    this.ball.renderOrder = 10;
    this.air.renderOrder = 19;
    this.ball.frustumCulled = this.air.frustumCulled = false;
    this.group.add(this.ball, this.air, this.impact.group, this.strikes.group);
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
    // The story opens with the blow, so that comes first.
    const extras = [this.fetchImpact(), this.fetchPicture()];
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
      await Promise.all([...Array.from({ length: 4 }, one), ...extras]);
    }
  }

  private async fetchImpact(): Promise<void> {
    if (this.impact.ready) return;
    const [index, file] = await Promise.all([this.source.impact(), this.source.file('impact.bin')]);
    this.impact.recording = readImpact(index, file);
    this.ball.material.uniforms.shapes!.value = this.impact.shapes;
    this.onChange();
  }

  private async fetchPicture(): Promise<void> {
    if (this.picture) return;
    const texture = new Texture(await this.source.picture(this.sparing ? 'today.webp' : 'today-fine.webp'));
    Object.assign(texture, { flipY: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, needsUpdate: true });
    this.picture = texture;
    this.ball.material.uniforms.picture!.value = texture;
    this.onChange();
  }

  /** The side from which most land is in view today, as latitude and longitude. */
  static readonly SIDE = { latitude: 14, longitude: 12 };

  /** What to write names next to, in the Earth's frame: places of today, for as long as anybody knows where they were, and what is around. */
  places(): { name: string; position: Vector3 }[] {
    const { index, ago, group } = this;
    const { theia, moon } = this.impact;
    const found: { name: string; position: Vector3 }[] = [];
    const add = (name: string, at: Vector3) => found.push({ name, position: at.clone().applyQuaternion(group.quaternion).multiplyScalar(RADIUS) });
    if (theia.visible && this.impact.hours < CONTACT) add('Theia', theia.position);
    if (moon.visible && ago < MOON_CAME - 5 && moon.position.length() < 30) add('Moon', moon.position);
    if (!index || ago > index.times[index.plates]!) return found;
    const { map, share } = mapsAt(index.times, ago);
    for (const name of EARTH_PLACES) {
      const [from, to] = [index.places[name]?.[map], index.places[name]?.[map + 1]];
      if (!from || !to) continue;
      const at = onGlobe(from).lerp(onGlobe(to), share).normalize();
      // Not on the far side, nor right at the edge.
      if (at.dot(this.eye) > 1 + 0.5 * Math.min(1, (this.eye.length() - 1) / 2.6)) add(name, at);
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

  /** How the globe stands at a moment. Nobody knows how far east or west anything was, so it may as well show the side with most land. Today it stands as it really does. */
  private turnAt(ago: number): Quaternion {
    const { index } = this;
    const at = index ? mapsAt(index.times, ago) : null;
    const turn = at ? index!.face.at(-1)! - index!.face[at.map]! - (index!.face[at.map + 1]! - index!.face[at.map]!) * at.share : 0;
    return new Quaternion().setFromAxisAngle(NORTH, ((turn + along(ASIDE_LOOK, ago)) * Math.PI) / 180);
  }

  /**
   * Where something of its story is at a moment, in the Earth's frame and in metres: Theia, the Moon, where the two
   * worlds touched, or one of the places on the maps. Null if it is not there, or not known yet.
   */
  whereIs(name: string, ago: number, moonToday: Vector3): Vector3 | null {
    const share = this.shareOf(ago);
    const goal = this.moonAt(ago, share, moonToday, STILL);
    const at = name === 'Theia' || name === 'Moon' || name === 'touch' ? this.impact.whereIs(name, share - this.shareOf(MOON_CAME), goal, STILL) : this.placeAt(name, ago)?.applyQuaternion(this.turnAt(ago));
    return at?.multiplyScalar(RADIUS) ?? null;
  }

  /** `moon` is where the Moon is today, in the Earth's frame. */
  update({ local, viewport }: ViewState, ago: number, shown: number, moon: Vector3): void {
    const { group, impact } = this;
    group.visible = shown > 0;
    this.ago = ago;
    if (!group.visible) return;
    group.quaternion.copy(this.turnAt(ago));
    const back = group.quaternion.clone().invert();
    this.eye.copy(local.position).applyQuaternion(back).divideScalar(RADIUS);
    const light = this.light.clone().applyQuaternion(local.orientation).applyQuaternion(back);

    const looks = looksAt(ago);
    const share = this.shareOf(ago);
    const ground = this.ball.material.uniforms;
    this.show(ago, ground);
    for (const [name, value] of Object.entries(looks)) if (ground[name]) ground[name]!.value = value;
    // What satellites see today was much the same for some million years.
    ground.pictured!.value = this.picture ? 1 - smooth(ago, 2, 4.8) : 0;
    const air = this.air.material.uniforms;
    for (const uniforms of [ground, air]) {
      uniforms.eye!.value.copy(this.eye);
      uniforms.light!.value.copy(light);
      uniforms.shown!.value = shown;
      uniforms.share!.value = share;
    }

    // The rock that ended the time of the dinosaurs. The flash and the dark lasted days and years, and are drawn far longer.
    const since = share - this.shareOf(DINOSAURS_ENDED);
    const struck = since < 0 ? -1 : this.struckAt(ago);
    ground.struck!.value = struck;
    const crater = this.placeAt('Chicxulub', DINOSAURS_ENDED);
    if (crater) ground.crater!.value.copy(crater);
    const traps = this.placeAt('Siberian Traps', TRAPS[0]);
    if (traps) ground.traps!.value.copy(traps);

    // Its dust dims the edge too.
    const dimmed = smooth(struck, 0.2, 0.55) * (1 - smooth(struck, 0.65, 1));
    const airs = AIR.copy(BLUE).lerp(STEAMY, Math.max(0, looks.steam - 0.25) / 0.75).lerp(ORANGE, looks.haze).lerp(GLOWING, Math.min(1, looks.molten * 1.4)).lerp(SOOTY, 0.94 * dimmed);
    air.tint!.value.copy(airs);
    air.thick!.value = Math.max(looks.blueAir * 0.8, looks.steam, looks.haze, looks.molten * 0.8);
    // Molten rock lights the air from below, on every side.
    air.own!.value = 0.8 * Math.min(1, looks.molten * 1.3);
    ground.tint!.value.copy(airs);
    ground.thick!.value = air.thick!.value;

    const dots = Math.min(1.4, Math.max(0.7, viewport.height / 800));
    impact.update({
      since: share - this.shareOf(MOON_CAME), share, shown, eye: this.eye, light, moon: this.moonAt(ago, share, moon, back), back, moonHeat: along(MOON_HOT, ago), dots, high: viewport.height * this.pointScale,
    });
    ground.shaped!.value = impact.ready && ago > MOON_CAME - 16 ? 1 - smooth(MOON_CAME - ago, 8, 14) : 0;
    ground.frame!.value = impact.frame;
    ground.plane!.value.copy(impact.plane);

    // The sunny side of the globe that the story opens with.
    const side = SIDE.copy(FACING).applyQuaternion(back);
    ground.strikes!.value.forEach((_: Vector4, i: number) => this.falling[i] ??= { at: new Vector4(), since: -1, from: new Vector3() });
    strikesAt(share, looks.rain, side, this.falling);
    this.falling.forEach(({ at, since }, i) => {
      ground.strikes!.value[i].copy(at);
      ground.struckSince!.value[i] = since;
    });
    stormsAt(share, ground.storms!.value, ground.stormSpin!.value);
    const flash = impact.hours < CONTACT ? 0 : Math.exp(-(impact.hours - CONTACT) * 3.2);
    this.strikes.update({
      strikes: this.falling, last: crater && since > -HIT_FALLS && struck < 1 ? this.lastRock(crater, since < 0 ? since / HIT_FALLS : struck) : null,
      blow: BLOW.set(impact.touch.x, impact.touch.y, impact.touch.z, flash > 0.01 ? flash : 0), molten: looks.molten, eye: this.eye, light, shown, dots,
    });
  }

  /** From 0 to 1, how far the blow and what came of it have gone on. While one is down below the dust, it stays dark. */
  private struckAt(ago: number): number {
    const i = Math.max(1, BLOW_GOES.findIndex(([end], i) => i > 0 && ago >= end));
    const [[early, from], [late, to]] = [BLOW_GOES[i - 1]!, BLOW_GOES[i]!];
    if (ago <= late) return to;
    const [start, end] = [this.shareOf(early), this.shareOf(late)];
    return from + ((to - from) * (this.shareOf(ago) - start)) / (end - start);
  }

  /** It came in from the north-east, rather steeply: Collins et al. 2020. */
  private lastRock(crater: Vector3, since: number): Strike {
    const { at, from } = LAST;
    at.set(crater.x, crater.y, crater.z, 0.062);
    LAST.since = since;
    const east = new Vector3(-crater.y, crater.x, 0).normalize();
    from.copy(crater).addScaledVector(east, 0.55).addScaledVector(new Vector3().crossVectors(crater, east), 0.5).normalize();
    return LAST;
  }

  /** It ends where it is today. On the way there it went round far more often than this. */
  private moonAt(ago: number, share: number, today: Vector3, back: Quaternion): Vector3 {
    const turns = -MOON_TURNS * (1 - share) * 2 * Math.PI;
    return MOON.copy(today).applyQuaternion(back).normalize().applyAxisAngle(NORTH, turns).multiplyScalar(along(MOON_AWAY, ago));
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
    this.picture?.dispose();
    this.grains.dispose();
    this.impact.dispose();
    this.strikes.dispose();
    for (const part of [this.ball, this.air]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

const { RADIUS } = EarthPast;
const NORTH = new Vector3(0, 0, 1);
const STILL = new Quaternion();
const AIR = new Color();
const BLUE = new Color('#4f94ff');
const STEAMY = new Color('#e6e3df');
const ORANGE = new Color('#e08a35');
const GLOWING = new Color('#ff5a1f');
const SOOTY = new Color('#4a3a30');
const SIDE = new Vector3();
/** Towards the light, for whoever looks from the side that the story opens with. */
const FACING = surfaceNormal({ latitude: EarthPast.SIDE.latitude + 8, longitude: EarthPast.SIDE.longitude - 18 });
const BLOW = new Vector4();
const MOON = new Vector3();
const LAST: Strike = { at: new Vector4(), since: -1, from: new Vector3() };
/** From 0 to 1, how much of the Moon was still molten. */
const MOON_HOT: Curve = [[4480, 1], [4380, 0]];
/** How much of the slider the fall of the last large rock takes. */
const HIT_FALLS = 0.012;
/** How far that has got when: the light and the glow first, then the dark for as long as one is down there, and then light again. */
const BLOW_GOES = [[DINOSAURS_ENDED, 0], [66, 0.58], [65.96, 0.66], [63.3, 1]] as const;

const smooth = (value: number, from: number, to: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const onGlobe = ([latitude, longitude]: readonly [number, number]) => surfaceNormal({ latitude, longitude });

function textureFrom(data: Uint8Array<ArrayBuffer>, rows: number, format: typeof RedFormat | typeof RGBAFormat): DataTexture {
  const texture = new DataTexture(data, 2 * rows, rows, format);
  Object.assign(texture, { minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
}

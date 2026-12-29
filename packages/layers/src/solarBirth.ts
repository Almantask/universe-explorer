import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Group, LineBasicMaterial, LineLoop, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { ViewState } from '@universe/engine';
import { TODAY, YEAR } from './cosmology';

const MILLION = 1e6 * YEAR;
/** Everything here is in astronomical units, along the plane in which the Earth goes round the Sun. Times are in seconds since a cloud began to fall together. */
export const FIRST_SOLIDS = 150_000 * YEAR;
/** The oldest grains in meteorites are 4,567.3 million years old: Connelly et al. 2012. */
export const SYSTEM_TODAY = 4567.3 * MILLION + FIRST_SOLIDS;
export const FALL_BEGAN = TODAY - SYSTEM_TODAY;

/** How large the cloud was. */
const CLOUD = 12_000;
/** The last of it has fallen by then: about as long as for others like it (Evans et al. 2009). */
const FALLEN = 420_000 * YEAR;
/** When the gas went (Wang et al. 2017 have it gone after about 4 million years). */
const GAS_GOES = [3.2 * MILLION, 4.6 * MILLION] as const;
/** When the large planets moved. It was in the first 100 million years, but this moment is made up. */
const SHIFT = [9 * MILLION, 24 * MILLION] as const;
/** When a world hit the Earth and the Moon formed. It was 50 to 150 million years after the beginning. */
export const MOON_IMPACT = 70 * MILLION;
/** When the Sun began to burn hydrogen steadily, in years, and how bright it was then: Bahcall et al. 2001. */
const SUN_STEADY = 45 * MILLION;
const SUN_THEN = 0.677;

/** Trips round the Sun of something as far away as the Earth, over the whole length of the slider. Really, there were billions. */
const TRIPS = 44;
/** How far round something goes for the whole slider, in turns. */
const tripsAt = (size: number) => TRIPS * size ** -1.5;

const PLANETS = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as const;
type PlanetName = (typeof PLANETS)[number];
interface Growth {
  /** Its distance from the Sun today, and before the large planets moved. */
  size: number;
  before: number;
  /** In Earths. */
  mass: number;
  color: string;
  /** For the large ones, how heavy it was when: what is known of Jupiter is from Kruijer et al. 2017. */
  grew?: readonly (readonly [time: number, mass: number])[];
}
const GROWTH: Record<PlanetName, Growth> = {
  Mercury: { size: 0.387, before: 0.387, mass: 0.055, color: '#b9a48f' },
  Venus: { size: 0.723, before: 0.723, mass: 0.815, color: '#f0d9a6' },
  Earth: { size: 1, before: 1, mass: 1, color: '#7fb2ff' },
  Mars: { size: 1.524, before: 1.524, mass: 0.107, color: '#ff8a5c' },
  Jupiter: { size: 5.203, before: 5.45, mass: 318, color: '#f2c89a', grew: [[0.25, 0.3], [0.7, 8], [1.1, 20], [3.4, 50], [4, 318]] },
  Saturn: { size: 9.58, before: 8.7, mass: 95, color: '#f4dfa8', grew: [[0.35, 0.2], [1.8, 9], [3.6, 25], [4.3, 95]] },
  Uranus: { size: 19.2, before: 12.4, mass: 14.5, color: '#9fe6ee', grew: [[0.5, 0.1], [2.5, 6], [4.2, 14.5]] },
  Neptune: { size: 30.07, before: 16.8, mass: 17.1, color: '#6f94ff', grew: [[0.6, 0.1], [2.8, 6], [4.4, 17.1]] },
};
/** Small worlds near the Sun appear between these times, and are this heavy, in Earths. */
const SMALL_FROM = [0.35 * MILLION, 2.2 * MILLION] as const;
/** Which of them became part of what: how many, from which distances, and by when. */
const RUBBLE: readonly { into: PlanetName | null; count: number; from: number; to: number; first: number; last: number }[] = [
  { into: 'Mercury', count: 3, from: 0.33, to: 0.5, first: 12, last: 40 },
  { into: 'Venus', count: 15, from: 0.5, to: 0.95, first: 9, last: 62 },
  { into: 'Earth', count: 17, from: 0.75, to: 1.45, first: 9, last: 62 },
  // It was half its size within two million years: Dauphas and Pourmand 2011.
  { into: 'Mars', count: 4, from: 1.35, to: 1.75, first: 1, last: 9 },
  // Some fell into the Sun, or were thrown out.
  { into: null, count: 12, from: 0.4, to: 2.9, first: 12, last: 130 },
];

/** A small world that hit a planet, or was lost. */
interface World {
  into: number;
  mass: number;
  size: number;
  from: number;
  until: number;
  /** How far from a circle its path is, and where along it that begins. */
  stretch: number;
  start: number;
  /** Where it is when it hits, or began, in turns. */
  turn: number;
  tilt: number;
  color: Color;
}

/** A place on the paths of today. */
export interface Paths {
  /** Each planet's way round the Sun, in equal times, from where it is now. */
  orbit(name: string, points: number): Vector3[];
}

export interface SolarBirthOptions {
  paths: Paths;
  random: () => number;
  pointScale: number;
  sparing: boolean;
  /** Where on the slider a time is, from 0 to 1. Everything goes round the Sun as this moves on. */
  shareOf: (time: number) => number;
}

const ORBIT_POINTS = 720;

/**
 * How the Sun and its planets came to be. It is an illustration with times that were measured. Each place follows
 * from the moment alone, so time can be dragged either way, and today every planet is where it really is.
 */
export class SolarBirth {
  /** Add it to the Solar System's frame. */
  readonly group = new Group();
  private readonly paths: Paths;
  private readonly shareOf: (time: number) => number;
  private orbits: Vector3[][] = [];
  private readonly worlds: World[];
  private readonly dust: Points<BufferGeometry, ShaderMaterial>;
  private readonly jets: Points<BufferGeometry, ShaderMaterial>;
  private readonly bodies: Points<BufferGeometry, ShaderMaterial>;
  private readonly sun: Points<BufferGeometry, ShaderMaterial>;
  private readonly lines: LineLoop<BufferGeometry, LineBasicMaterial>[];
  private readonly pointScale: number;
  private readonly theia: number;

  constructor({ paths, random, pointScale, sparing, shareOf }: SolarBirthOptions) {
    this.paths = paths;
    this.shareOf = shareOf;
    this.pointScale = pointScale;
    this.worlds = worldsOf(random);
    this.theia = this.worlds.findIndex(({ until }) => until === MOON_IMPACT);
    this.dust = new Points(dustOf(random, sparing ? 45_000 : 120_000), dustMaterial(pointScale));
    this.jets = new Points(jetsOf(random, sparing ? 1500 : 4000), jetMaterial(pointScale));
    const count = PLANETS.length + this.worlds.length;
    const bodies = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['light', 4], ['wide', 1]] as const) bodies.setAttribute(name, new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage));
    this.bodies = new Points(bodies, bodyMaterial());
    this.sun = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3)), sunMaterial());
    this.lines = PLANETS.map(() => new LineLoop(new BufferGeometry(), new LineBasicMaterial({ color: 0x8a7bd1, transparent: true, depthTest: false, depthWrite: false })));
    for (const [i, part] of [this.dust, this.jets, ...this.lines, this.sun, this.bodies].entries()) {
      part.frustumCulled = false;
      part.renderOrder = i;
      this.group.add(part);
    }
    this.group.visible = false;
    this.setTime();
  }

  /** Call it when the planets have moved: the story ends where they are. */
  setTime(): void {
    this.orbits = PLANETS.map((name) => this.paths.orbit(name, ORBIT_POINTS));
    this.lines.forEach((line, i) => {
      line.geometry.dispose();
      line.geometry = new BufferGeometry().setFromPoints(this.orbits[i]!);
    });
  }

  /** Where a planet is at a time. */
  planetAt(name: PlanetName, time: number, out = new Vector3()): Vector3 {
    const { size } = GROWTH[name];
    const orbit = this.orbits[PLANETS.indexOf(name)]!;
    const turns = (this.shareOf(time) - 1) * tripsAt(size);
    const at = (turns - Math.floor(turns)) * ORBIT_POINTS;
    const low = Math.floor(at) % ORBIT_POINTS;
    return out.copy(orbit[low]!).lerp(orbit[(low + 1) % ORBIT_POINTS]!, at % 1).multiplyScalar(sizeAt(name, time) / size);
  }

  /** Where a planet or Theia is at a time, or null if there is nothing by that name. */
  whereIs(name: string, time: number): Vector3 | null {
    if (name === 'Theia') return this.worldAt(this.worlds[this.theia]!, Math.min(time, MOON_IMPACT));
    return (PLANETS as readonly string[]).includes(name) ? this.planetAt(name as PlanetName, time) : null;
  }

  /** What to write names next to: the planets once they are there, and the world that hit the Earth. */
  places(time: number): { name: string; position: Vector3 }[] {
    const found = [...PLANETS.slice(4), 'Earth', 'Venus', 'Mars', 'Mercury'].map((name) => name as PlanetName).filter((name) => massAt(name, time, this.worlds) > 0.35 * GROWTH[name].mass || (GROWTH[name].grew && massAt(name, time, this.worlds) > 2)).map((name) => ({ name: name as string, position: this.planetAt(name, time) }));
    if (time > 35 * MILLION && time < MOON_IMPACT) found.push({ name: 'Theia', position: this.worldAt(this.worlds[this.theia]!, time) });
    return found;
  }

  update({ local, pixelsPerRadian, viewport }: ViewState, time: number, shown: number): void {
    this.group.visible = shown > 0;
    if (!this.group.visible) return;
    const share = this.shareOf(time);
    const dots = Math.min(1.3, Math.max(0.75, viewport.height / 800));
    const years = time / YEAR;
    for (const { material } of [this.dust, this.jets, this.sun]) {
      const { uniforms } = material;
      uniforms.time!.value = years;
      uniforms.share!.value = share;
      uniforms.shown!.value = shown;
      uniforms.dots!.value = dots;
    }
    const away = local.position.length();
    this.sun.material.uniforms.wide!.value = Math.min(260, Math.max(26, (sunWidth(time) * pixelsPerRadian) / away)) * this.pointScale;
    const dust = this.dust.material.uniforms;
    dust.gas!.value = 1 - smooth(time, ...GAS_GOES);
    dust.away!.value = away;
    PLANETS.slice(4).forEach((name, i) => {
      const mass = massAt(name, time, this.worlds);
      // It keeps free what is about as near to it as its own pull is stronger than the Sun's.
      dust.gaps!.value[i]!.set(sizeAt(name, time), sizeAt(name, time) * 2.6 * Math.cbrt(mass / 333_000 / 3), smooth(mass, 4, 22), 0);
    });
    this.place(time, share, shown, away);
  }

  private worldAt({ into, size, from, until, stretch, start, turn, tilt }: World, time: number, out = new Vector3()): Vector3 {
    const share = this.shareOf(time);
    const end = this.shareOf(until);
    const hits = into >= 0;
    // It drifts to where it will hit, at first slowly.
    const near = hits ? smooth(share, this.shareOf(from), end) ** 3 : 0;
    const goal = hits ? GROWTH[PLANETS[into]!].size : size;
    const at = size + (goal - size) * near;
    const wild = stretch * smooth(time, 1.5 * MILLION, 12 * MILLION) * (1 - near);
    const angle = 2 * Math.PI * (turn + (share - end) * tripsAt(Math.sqrt(size * goal)));
    const r = at * (1 - wild * Math.cos(angle + start));
    out.set(Math.cos(angle) * r, Math.sin(angle) * r, r * tilt * wild * Math.sin(angle + 2 * start));
    // The last part of the way is that of the planet.
    if (hits) out.lerp(this.planetAt(PLANETS[into]!, time, HERE), smooth(share, end - 0.004, end));
    return out;
  }

  private place(time: number, share: number, shown: number, away: number): void {
    const { attributes } = this.bodies.geometry;
    const [position, light, wide] = [attributes.position!, attributes.light!, attributes.wide!] as BufferAttribute[] as [BufferAttribute, BufferAttribute, BufferAttribute];
    const at = new Vector3();
    const tint = new Color();
    /** From close by they look larger, but not by as much as they would. */
    const zoom = Math.min(1.5, Math.max(0.55, (14 / away) ** 0.3));
    const put = (i: number, mass: number, flash: number, there: number) => {
      position.setXYZ(i, at.x, at.y, at.z);
      const bright = 0.85 + 2 * flash;
      light.setXYZW(i, (tint.r + flash) * bright, (tint.g + 0.8 * flash) * bright, (tint.b + 0.5 * flash) * bright, there * shown);
      wide.setX(i, there > 0 ? (4.6 + 4.6 * Math.cbrt(Math.min(mass, 40)) + 14 * flash) * zoom * this.pointScale * 1.6 : 0);
    };
    PLANETS.forEach((name, i) => {
      const { grew, color, mass: whole, size } = GROWTH[name];
      const mass = massAt(name, time, this.worlds);
      this.planetAt(name, time, at);
      // Every hit lights it up for a moment, and it glows with heat until it has cooled.
      const hits = this.worlds.filter(({ into }) => into === i).map((world) => (share - this.shareOf(world.until)) / 0.006);
      const flash = Math.max(0, ...hits.map((since, k) => (since < 0 ? 0 : Math.exp(-since) * (this.worlds.filter(({ into }) => into === i)[k]!.until === MOON_IMPACT ? 1.6 : 0.6))));
      const hot = grew ? 0 : 0.75 * (1 - smooth(time, 60 * MILLION, 170 * MILLION)) * smooth(time, SMALL_FROM[0], 6 * MILLION);
      tint.set(color).lerp(HOT, hot);
      const there = grew ? smooth(time, grew[0]![0] * MILLION, grew[0]![0] * MILLION * 1.6) : smooth(time, SMALL_FROM[0], SMALL_FROM[1]);
      put(i, mass, flash, there);
      const line = this.lines[i]!;
      line.material.opacity = 0.55 * shown * smooth(mass / whole, 0.3, 0.95);
      line.visible = line.material.opacity > 0.01;
      line.scale.setScalar(sizeAt(name, time) / size);
    });
    this.worlds.forEach((world, k) => {
      const there = time >= world.until ? 0 : smooth(time, world.from, world.from * 1.7) * (world.into < 0 ? 1 - smooth(share, this.shareOf(world.until) - 0.03, this.shareOf(world.until)) : 1);
      if (there > 0) this.worldAt(world, time, at);
      tint.copy(world.color);
      put(PLANETS.length + k, world.mass, 0, there);
    });
    for (const attribute of [position, light, wide]) attribute.needsUpdate = true;
  }

  dispose(): void {
    for (const part of this.group.children as Points[]) {
      part.geometry.dispose();
      (part.material as ShaderMaterial).dispose();
    }
  }
}

const HERE = new Vector3();
const HOT = new Color('#ff5a1f');
const smooth = (value: number, from: number, to: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const bell = (random: () => number) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/** How far from the Sun a planet was. */
function sizeAt(name: PlanetName, time: number): number {
  const { size, before } = GROWTH[name];
  return before + (size - before) * smooth(time, ...SHIFT);
}

/** How heavy it was, in Earths. */
function massAt(name: PlanetName, time: number, worlds: readonly World[]): number {
  const { grew, mass } = GROWTH[name];
  if (!grew) {
    const i = PLANETS.indexOf(name);
    // What it did not get from other worlds, it started with.
    const [got, all] = worlds.filter(({ into }) => into === i).reduce(([got, all], world) => [got + (time >= world.until ? world.mass : 0), all + world.mass], [0, 0]);
    return (mass - all + got) * smooth(time, SMALL_FROM[0], SMALL_FROM[1]);
  }
  const now = time / MILLION;
  const next = grew.findIndex(([when]) => when >= now);
  if (next < 0) return mass;
  if (next === 0) return grew[0]![1] * Math.max(0, now / grew[0]![0]);
  const [[from, low], [to, high]] = [grew[next - 1]!, grew[next]!];
  return low * (high / low) ** ((now - from) / (to - from));
}

/** How wide its glow is, in AU. */
const sunWidth = (time: number) => 6 + 1500 * smooth(time, 0, 90_000 * YEAR) * (1 - smooth(time, 140_000 * YEAR, FALLEN)) + 12 * (1 - smooth(time, FALLEN, SUN_STEADY));

function worldsOf(random: () => number): World[] {
  return RUBBLE.flatMap(({ into, count, from, to, first, last }) => {
    const target = into === null ? -1 : PLANETS.indexOf(into);
    const whole = into === null ? 0.5 : GROWTH[into].mass * 0.8;
    const parts = Array.from({ length: count }, () => 0.4 + random());
    const sum = parts.reduce((all, part) => all + part, 0);
    return parts.map((part, i): World => {
      const theia = into === 'Earth' && i === count - 1;
      const until = theia ? MOON_IMPACT : first * MILLION * (last / first) ** ((i + 0.8 * random()) / count);
      return {
        into: target,
        // As heavy as Mars.
        mass: theia ? 0.11 : ((whole - (into === 'Earth' ? 0.11 : 0)) * part) / sum,
        size: theia ? 1.16 : from + (to - from) * random(),
        from: SMALL_FROM[0] * (SMALL_FROM[1] / SMALL_FROM[0]) ** random() * 0.6,
        until,
        stretch: 0.05 + 0.2 * random() * (into === null ? 1.8 : 1),
        start: 2 * Math.PI * random(),
        turn: random(),
        tilt: 0.5 * random(),
        color: theia ? new Color('#ffb199') : new Color().setHSL(0.03 + 0.06 * random(), 0.55 + 0.25 * random(), 0.68),
      };
    });
  });
}

// --- Gas and dust ----------------------------------------------------------------

/** What becomes of a grain: it falls into the Sun, stays in the disc until something happens to it, or is there to this day. */
function fateOf(size: number, random: () => number): { until: number; thrown: boolean } {
  const never = 1e12;
  const luck = random();
  // Most of it went with the gas, or into the Sun.
  if (luck < (size < 2 ? 0.8 : 0.62)) return { until: 3.2e6 + 1.5e6 * random(), thrown: false };
  if (size < 2) return { until: 3e6 * 30 ** random(), thrown: false };
  // What is left of the belt of asteroids.
  if (size < 3.3) return { until: random() < 0.3 ? never : 2e6 * 40 ** random(), thrown: random() < 0.5 };
  if (size < 20) return { until: 3e6 + 7e6 * random(), thrown: random() < 0.6 };
  if (size < 37) return { until: 9e6 + 1.6e7 * random(), thrown: true };
  // And of the icy worlds beyond Neptune.
  return size < 48 && random() < 0.6 ? { until: never, thrown: false } : { until: 9e6 + 4e7 * random(), thrown: true };
}

function dustOf(random: () => number, count: number): BufferGeometry {
  const [start, path, fate] = [new Float32Array(count * 4), new Float32Array(count * 4), new Float32Array(count * 4)];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [bell(random), bell(random), bell(random)];
    const far = Math.hypot(x, y, z);
    const from = CLOUD * (0.02 + 0.98 * random() ** 0.85) * (0.8 + 0.35 * random());
    const at = [x / far, y / far, z / far].map((part) => part * from) as [number, number, number];
    // Gas in such clouds is in folds and threads.
    for (const [axis, by, wave] of FOLDS) at[axis] += (0.55 * wave * from ** 0.35 * CLOUD ** 0.65) / 6.3 * Math.sin((6.3 * at[by]) / (wave * CLOUD) + wave * 9);
    start.set([...at, Math.min(CLOUD, Math.hypot(...at))], i * 4);
    // Near the Sun there is little room, so it would be missed there if it were not drawn denser.
    const kind = random();
    const lost = kind < 0.2;
    const size = kind < 0.46 ? 0.25 * 18 ** random() : Math.min(140, 3.5 - 25 * Math.log(1 - random()));
    path.set([lost ? 0.05 : size, random(), bell(random), random()], i * 4);
    const { until, thrown } = fateOf(size, random);
    fate.set([lost ? 0 : until, thrown ? 1 : 0, random(), lost ? 1 : 0], i * 4);
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
    .setAttribute('start', new BufferAttribute(start, 4))
    .setAttribute('path', new BufferAttribute(path, 4))
    .setAttribute('fate', new BufferAttribute(fate, 4));
}

/** Which way the folds of the cloud go, across which axis, and how wide they are for the width of the cloud. */
const FOLDS = [[0, 1, 0.62], [1, 2, 0.47], [2, 0, 0.55], [0, 2, 0.31], [1, 0, 0.23], [2, 1, 0.27], [0, 1, 0.14], [1, 2, 0.12]] as const;

const BLEND = { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
const GONE = 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec4(0.0); return;';
const SHARED = () => ({ time: { value: 0 }, share: { value: 0 }, shown: { value: 0 }, dots: { value: 1 } });
const SOFT_DOT = /* glsl */ `
  varying vec4 vColor;
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    gl_FragColor = vColor * (1.0 - smoothstep(0.3, 1.0, dot(at, at)));
  }`;

function dustMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    uniforms: { ...SHARED(), away: { value: 100 }, gas: { value: 1 }, gaps: { value: Array.from({ length: 4 }, () => new Vector4()) } },
    vertexShader: /* glsl */ `
      attribute vec4 start;
      attribute vec4 path;
      attribute vec4 fate;
      uniform float time;
      uniform float share;
      uniform float shown;
      uniform float dots;
      uniform float gas;
      uniform float away;
      uniform vec4 gaps[4];
      varying vec4 vColor;

      void main() {
        float size = path.x;
        // What is nearer to the middle falls first.
        float begins = 300000.0 * start.w / ${CLOUD.toFixed(1)};
        float takes = 30000.0 + 90000.0 * start.w / ${CLOUD.toFixed(1)};
        float falling = clamp((time - begins) / takes, 0.0, 1.0);
        float left = pow(1.0 - falling, 0.667);
        float settled = smoothstep(250000.0, 1500000.0, time);

        // It goes round faster the nearer it is, and all of it far slower than in truth.
        float angle = 6.2831853 * (path.y + share * ${TRIPS.toFixed(1)} * pow(max(size, 0.12), -1.5));
        float thick = mix(0.085, 0.035, settled) * pow(max(size, 0.2) / 10.0, 0.2) * mix(1.0, 1.7, 1.0 - gas);
        float r = size;
        float there = 1.0;
        float since = time - fate.x;
        if (falling >= 1.0) {
          if (fate.w > 0.5) { ${GONE} }
          if (since > 0.0) {
            float gone = clamp(since / (0.25 * fate.x), 0.0, 1.0);
            // Thrown out by a planet, or used up.
            if (fate.y > 0.5) r *= 1.0 + 9.0 * gone * gone + gone * 0.6 * sin(angle);
            there = 1.0 - gone;
            if (there == 0.0) { ${GONE} }
          }
        }
        for (int i = 0; i < 4; i++) {
          float gap = 1.0 - smoothstep(0.75, 1.0, abs(r - gaps[i].x) / max(gaps[i].y, 0.001));
          there *= 1.0 - gaps[i].z * gap * step(0.999, falling) * step(since, 0.0);
        }
        vec3 disc = vec3(cos(angle) * r, sin(angle) * r, r * thick * path.z);
        // The cloud turns slowly. What falls in turns ever faster, as a skater does.
        float early = 0.5 * share * ${CLOUD.toFixed(1)} / (start.w + 2000.0);
        float s = sin(early), c = cos(early);
        vec3 cloud = vec3(c * start.x - s * start.y, s * start.x + c * start.y, start.z);
        vec3 at = mix(disc, cloud, left);
        float far = length(at);

        // Hot near the Sun, and icy far out. The colours of the dark cloud are made up.
        vec3 hot = vec3(1.0, 0.72, 0.42);
        vec3 warm = vec3(0.86, 0.45, 0.24);
        vec3 cold = vec3(0.46, 0.56, 0.74);
        vec3 tint = far < 2.0 ? mix(hot, warm, smoothstep(0.3, 2.0, far)) : mix(warm, cold, smoothstep(2.5, 14.0, far));
        tint = mix(tint, mix(vec3(0.62, 0.36, 0.34), vec3(0.30, 0.32, 0.66), smoothstep(1500.0, 9000.0, far)), smoothstep(200.0, 2500.0, far));
        float glow = mix(0.5, 1.0, exp(-far / 25.0)) * mix(1.0, 0.55, smoothstep(300.0, 5000.0, far));
        // What is left once the gas is gone is rock and ice, and far less than it looks here.
        glow *= mix(0.8, 1.0, gas);
        there *= smoothstep(0.0, 0.02, share + 0.015) * mix(1.0, 0.75, fate.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        // The cloud is soft. In the disc, grains are drawn, and fainter where they are crowded from as far away as this.
        float soft = smoothstep(120.0, 2500.0, far);
        gl_PointSize = mix(mix(1.4, 2.1, path.w), 9.0, soft) * dots * ${pointScale.toFixed(2)};
        there *= mix(clamp(30.0 * far / away, 0.06, 1.0), 0.2 * clamp(2.6 * far / away, 0.1, 1.0), soft) * mix(1.0, 0.3, left * (1.0 - soft));
        vColor = vec4(tint * glow, 0.35 * (1.0 - soft)) * 0.62 * there * shown;
      }`,
    fragmentShader: SOFT_DOT,
  });
}

/** Two jets along the axis of the disc. */
function jetsOf(random: () => number, count: number): BufferGeometry {
  const way = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) way.set([random(), 2 * Math.PI * random(), Math.sqrt(random()), random() < 0.5 ? -1 : 1], i * 4);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)).setAttribute('way', new BufferAttribute(way, 4));
}

function jetMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    blending: AdditiveBlending,
    uniforms: SHARED(),
    vertexShader: /* glsl */ `
      attribute vec4 way;
      uniform float time;
      uniform float share;
      uniform float shown;
      uniform float dots;
      varying vec4 vColor;
      void main() {
        float there = smoothstep(60000.0, 130000.0, time) * (1.0 - smoothstep(500000.0, 2200000.0, time)) * shown;
        if (there == 0.0) { ${GONE} }
        float along = fract(way.x + share * 34.0);
        float far = 1100.0 * along * along + 4.0;
        // Knots, because it does not come out evenly.
        float knot = 0.55 + 0.45 * sin(along * 40.0 - share * 210.0);
        float wide = way.z * (2.0 + 0.11 * far);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(way.y) * wide, sin(way.y) * wide, way.w * far, 1.0);
        gl_PointSize = 1.8 * dots * ${pointScale.toFixed(2)};
        vColor = vec4(mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.45, 0.55), along), 1.0) * knot * (1.0 - along) * there * 0.8;
      }`,
    fragmentShader: SOFT_DOT,
  });
}

function sunMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    blending: AdditiveBlending,
    uniforms: { ...SHARED(), wide: { value: 40 } },
    vertexShader: /* glsl */ `
      uniform float wide;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = wide;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float shown;
      void main() {
        vec2 at = gl_PointCoord * 2.0 - 1.0;
        float r = length(at);
        if (r > 1.0) discard;
        // It lights up as it falls together, red at first, and has been yellowish white since it burns steadily.
        float lit = smoothstep(30000.0, 160000.0, time);
        float steady = smoothstep(1.0e6, ${(SUN_STEADY / YEAR).toExponential(3)}, time);
        float bright = mix(1.25, mix(${SUN_THEN.toFixed(3)}, 1.0, clamp(time / 4.567e9, 0.0, 1.0)), steady);
        vec3 tint = mix(vec3(1.0, 0.5, 0.26), vec3(1.0, 0.88, 0.7), max(steady, 0.35 * lit));
        float glow = 0.32 * pow(1.0 - r, 4.0) + 1.6 * exp(-r * r * 160.0);
        gl_FragColor = vec4(tint * glow * bright * lit * shown, 1.0);
      }`,
  });
}

function bodyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    vertexShader: /* glsl */ `
      attribute vec4 light;
      attribute float wide;
      varying vec4 vColor;
      void main() {
        gl_Position = wide > 0.0 ? projectionMatrix * modelViewMatrix * vec4(position, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
        gl_PointSize = wide;
        vColor = light;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      void main() {
        vec2 at = gl_PointCoord * 2.0 - 1.0;
        float r = length(at);
        float ball = 1.0 - smoothstep(0.42, 0.55, r);
        float glow = 0.35 * pow(max(0.0, 1.0 - r), 2.0);
        gl_FragColor = vec4(vColor.rgb * (ball * (1.0 - 0.45 * r) + glow), ball) * vColor.a;
      }`,
  });
}

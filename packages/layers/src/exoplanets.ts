import { Vector3 } from 'three';
import type { GlobeMap } from './globe';
import type { StarNumber } from './stars';

const EARTH_RADIUS_METRES = 6.3781e6;
const DAY = 86_400_000;
/** The Julian date of the first moment of 1970. */
const JULIAN_1970 = 2440587.5;
/** Half of all orbits that are turned at random are tilted more than this, as seen from here, and half less. */
const USUAL_TILT = 60;

/** Made by pipeline/exoplanets.py: name, days in its year, distance in AU, how stretched its orbit is, tilt, where its orbit
 * comes closest, when it was there, when it passed before its star, size in Earths and whether that is a guess, weight in
 * Earths and what kind, temperature, year found, and how. */
export type PlanetRow = [
  string, number, number, number, number | null, number | null, number | null, number | null, number, 0 | 1, number | null, 0 | 1 | 2, number | null, number, number,
];
/** Catalogue (0 for Gaia, 1 for Hipparcos), number, name of the star, the same written out, whether there are two stars, and planets from the inside out. */
export type SystemRow = [0 | 1, string, string, string, 0 | 1, PlanetRow[]];

export const METHODS = [
  'its star dims when it passes in front', 'its star wobbles', 'a photo', 'its gravity bent the light of another star', 'it pulls at another planet that passes in front of the star',
  'it shifts the eclipses of its two stars', 'its star moves on the sky', 'its star changes brightness', 'it shifts the beats of its pulsar', 'it shifts the beats of its star', 'it stirs the disc around its star',
];

export type PlanetKind = 'rocky' | 'cloudy' | 'giant';

/** A planet of another star. Angles are in radians. */
export interface Exoplanet {
  /** As in the archive, which never changes: 51 Peg b. */
  name: string;
  /** The same written out: 51 Pegasi b. */
  title: string;
  /** Days that it takes to go round. */
  periodDays: number;
  /** Half the longest way across its orbit, in AU. */
  axis: number;
  eccentricity: number;
  /** 90 degrees for an orbit seen edge on. Null if nobody knows. */
  tilt: number | null;
  periastron: number | null;
  /** When it was closest to its star, and when it was between it and us, as Julian dates. */
  closestAt: number | null;
  inFrontAt: number | null;
  radiusMetres: number;
  /** In Earths. */
  radius: number;
  /** Its size was worked out from its weight. */
  radiusGuessed: boolean;
  mass: number | null;
  /** As measured, at least this much, or worked out from its size. */
  massKind: 'measured' | 'least' | 'guessed';
  kelvin: number | null;
  year: number;
  foundBy: string;
  kind: PlanetKind;
}

export interface PlanetSystem {
  star: StarNumber;
  host: string;
  /** 51 Pegasi for 51 Peg. */
  otherName: string;
  /** Its planets go round two stars, of which only one is shown. */
  twoStars: boolean;
  /** From the inside out. */
  planets: Exoplanet[];
}

/** All known planets of the stars that are here. */
export class Exoplanets {
  private readonly read: () => Promise<SystemRow[]>;
  private readonly byStar = new Map<string, PlanetSystem>();
  private readonly byName = new Map<string, { system: PlanetSystem; planet: Exoplanet }>();
  private loading: Promise<void> | null = null;

  constructor(read: () => Promise<SystemRow[]>) {
    this.read = read;
  }

  /** Learns about them, once. */
  load(): Promise<void> {
    this.loading ??= this.read().then(
      (rows) => {
        for (const row of rows) {
          const system = decode(row);
          this.byStar.set(keyOf(system.star), system);
          for (const planet of system.planets) this.byName.set(planet.name, { system, planet });
        }
      },
      (error: unknown) => {
        this.loading = null;
        throw error;
      },
    );
    return this.loading;
  }

  of(star: StarNumber): PlanetSystem | null {
    return this.byStar.get(keyOf(star)) ?? null;
  }

  /** A planet by its name in the archive. */
  named(name: string): { system: PlanetSystem; planet: Exoplanet } | null {
    return this.byName.get(name) ?? null;
  }

  get systems(): PlanetSystem[] {
    return [...this.byStar.values()];
  }
}

/** What to call its star. */
export const hostName = ({ host, otherName }: PlanetSystem): string => otherName || host;

const keyOf = ({ catalogue, number }: StarNumber) => `${catalogue} ${number}`;
const radians = (degrees: number | null) => (degrees === null ? null : (degrees * Math.PI) / 180);

function decode([catalogue, number, host, otherName, twoStars, rows]: SystemRow): PlanetSystem {
  const planets = rows.map(([name, periodDays, axis, eccentricity, tilt, periastron, closestAt, inFrontAt, radius, guessed, mass, massKind, kelvin, year, method]): Exoplanet => ({
    name,
    title: otherName && name.startsWith(`${host} `) ? otherName + name.slice(host.length) : name,
    periodDays,
    axis,
    eccentricity,
    tilt: radians(tilt),
    periastron: radians(periastron),
    closestAt,
    inFrontAt,
    radius,
    radiusMetres: radius * EARTH_RADIUS_METRES,
    radiusGuessed: guessed === 1,
    mass,
    massKind: (['measured', 'least', 'guessed'] as const)[massKind],
    kelvin,
    year,
    foundBy: METHODS[method] ?? '',
    // Planets larger than about 1.7 Earths are too light for their size to be all rock.
    kind: radius < 1.7 ? 'rocky' : radius < 5 ? 'cloudy' : 'giant',
  }));
  return { star: { catalogue: catalogue === 1 ? 'Hipparcos' : 'Gaia', number: BigInt(number) }, host, otherName, twoStars: twoStars === 1, planets };
}

/**
 * Where a planet is on its orbit. What was measured is used: how it is tilted towards us, and
 * when it was where. Which way the orbit is turned on the sky is hardly ever known, so
 * that is made up, the same for all planets of a star.
 */
export class PlanetOrbit {
  private readonly planet: Exoplanet;
  private readonly periastron: number;
  /** The mean anomaly at the time `since`, a Julian date. */
  private readonly start: number;
  private readonly since: number;
  /** Where the angle from the node is zero, and a quarter of the way further. */
  private readonly along: Vector3;
  private readonly across: Vector3;
  /** At right angles to the orbit. */
  readonly pole: Vector3;

  /** `towardsUs` points from the star to the Sun. */
  constructor(system: PlanetSystem, planet: Exoplanet, towardsUs: Vector3) {
    this.planet = planet;
    const invented = seedOf(system.host);
    const tilt = planet.tilt ?? system.planets.find((other) => other.tilt !== null)?.tilt ?? (USUAL_TILT * Math.PI) / 180;
    this.periastron = planet.periastron ?? Math.PI / 2;
    const { eccentricity: e } = planet;
    if (planet.inFrontAt !== null) {
      // It is between its star and us a quarter of the way round from the node.
      const angle = Math.PI / 2 - this.periastron;
      const eccentric = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(angle / 2), Math.sqrt(1 + e) * Math.cos(angle / 2));
      this.start = eccentric - e * Math.sin(eccentric);
      this.since = planet.inFrontAt;
    } else {
      this.start = planet.closestAt === null ? 2 * Math.PI * seedOf(planet.name) : 0;
      this.since = planet.closestAt ?? JULIAN_1970;
    }
    const side = new Vector3(0, 0, 1).cross(towardsUs);
    if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(towardsUs, invented * 2 * Math.PI);
    const up = new Vector3().crossVectors(towardsUs, side);
    this.along = side;
    this.across = up.multiplyScalar(Math.cos(tilt)).addScaledVector(towardsUs, Math.sin(tilt));
    this.pole = new Vector3().crossVectors(this.along, this.across);
  }

  /** Whether anybody measured when it is where. */
  get timed(): boolean {
    return this.planet.inFrontAt !== null || this.planet.closestAt !== null;
  }

  /** In AU from its star. */
  at(date: Date, out = new Vector3()): Vector3 {
    const { periodDays, eccentricity: e } = this.planet;
    const turns = (date.getTime() / DAY + JULIAN_1970 - this.since) / periodDays;
    const mean = this.start + 2 * Math.PI * (turns - Math.floor(turns));
    // Kepler's equation, by Newton's method.
    let eccentric = e > 0.8 ? Math.PI : mean;
    for (let i = 0; i < 30; i++) {
      const step = (eccentric - e * Math.sin(eccentric) - mean) / (1 - e * Math.cos(eccentric));
      eccentric -= step;
      if (Math.abs(step) < 1e-13) break;
    }
    return this.point(eccentric, out);
  }

  /** The whole way round, in AU. */
  path(points: number): Vector3[] {
    return Array.from({ length: points }, (_, i) => this.point((i / points) * 2 * Math.PI, new Vector3()));
  }

  private point(eccentric: number, out: Vector3): Vector3 {
    const { axis, eccentricity: e } = this.planet;
    const x = axis * (Math.cos(eccentric) - e);
    const y = axis * Math.sqrt(1 - e * e) * Math.sin(eccentric);
    const [cos, sin] = [Math.cos(this.periastron), Math.sin(this.periastron)];
    return out.copy(this.along).multiplyScalar(x * cos - y * sin).addScaledVector(this.across, x * sin + y * cos);
  }
}

/** A number from 0 to 1 that is always the same for the same name. */
function seedOf(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
}

// --- How they may look --------------------------------------------------------

type Tint = [number, number, number];
const WIDTH = 512;
const HEIGHT = 256;
/** How long to paint before letting something else happen, in milliseconds. */
const BUSY_MS = 5;

/** Colours for a planet whose face nobody has seen: dark, light, and one more. By what it is made of and how hot it is. */
function tints({ kind, kelvin }: Exoplanet): [Tint, Tint, Tint] {
  const heat = kelvin ?? 300;
  if (kind === 'rocky') {
    if (heat > 1100) return [[38, 26, 24], [92, 58, 44], [255, 118, 40]];
    if (heat > 400) return [[92, 74, 60], [164, 138, 110], [120, 92, 72]];
    if (heat > 200) return [[84, 82, 78], [156, 146, 130], [112, 104, 96]];
    return [[128, 134, 140], [206, 210, 214], [150, 150, 152]];
  }
  if (kind === 'cloudy') return heat > 700 ? [[120, 112, 128], [186, 176, 180], [150, 138, 146]] : [[86, 124, 150], [168, 200, 212], [120, 160, 180]];
  if (heat > 1500) return [[58, 30, 34], [150, 74, 52], [236, 120, 64]];
  if (heat > 800) return [[42, 54, 84], [98, 118, 152], [70, 84, 120]];
  if (heat > 200) return [[150, 158, 170], [222, 224, 226], [186, 192, 200]];
  return [[150, 116, 88], [226, 208, 178], [186, 150, 116]];
}

/** Its average colour, for when it is too small to show a picture. */
export function planetTint(planet: Exoplanet): number {
  const [dark, light] = tints(planet);
  const [r, g, b] = dark.map((part, i) => Math.round((part + light[i]!) / 2)) as Tint;
  return (r << 16) | (g << 8) | b;
}

/** A made-up picture of a planet: bands of cloud for giants, patches for others. */
export function imaginedMap(planet: Exoplanet): GlobeMap {
  let whole: Promise<ImageBitmap> | null = null;
  return {
    maxLevel: 1,
    async load(level, column, row) {
      whole ??= painted(planet);
      const image = await whole;
      const size = HEIGHT / 2 ** level;
      return createImageBitmap(image, column * size, row * size, size, size, { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'high' });
    },
  };
}

/** Paints it bit by bit, so that nothing else has to wait for long. */
async function painted(planet: Exoplanet): Promise<ImageBitmap> {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  let since = performance.now();
  for (let row = 0; row < HEIGHT; row += 4) {
    paint(planet, pixels, row, row + 4);
    if (performance.now() - since < BUSY_MS) continue;
    await new Promise((done) => setTimeout(done));
    since = performance.now();
  }
  return createImageBitmap(new ImageData(pixels, WIDTH, HEIGHT));
}

/** The pixels of some rows of that picture. */
export function paint(planet: Exoplanet, pixels: Uint8ClampedArray, from = 0, to = HEIGHT): void {
  const [dark, light, third] = tints(planet);
  const seed = seedOf(planet.name) * 1000;
  const banded = planet.kind !== 'rocky';
  const bands = planet.kind === 'giant' ? 9 : 5;
  const contrast = planet.kind === 'cloudy' ? 0.35 : 1;
  for (let j = from, i = from * WIDTH * 4; j < to; j++) {
    const latitude = Math.PI * (0.5 - (j + 0.5) / HEIGHT);
    for (let k = 0; k < WIDTH; k++, i += 4) {
      const longitude = (2 * Math.PI * (k + 0.5)) / WIDTH;
      const x = Math.cos(latitude) * Math.cos(longitude);
      const y = Math.cos(latitude) * Math.sin(longitude);
      const z = Math.sin(latitude);
      let share: number;
      let more: number;
      if (banded) {
        const swirl = cloud(x * 2.5 + seed, y * 2.5, z * 7, 4) - 0.5;
        share = 0.5 + 0.5 * contrast * Math.sin(z * bands * 2 + swirl * 3 + seed);
        more = Math.max(0, cloud(x * 2 + seed, y * 2, z * 14 + 40, 3) - 0.45) * 1.4;
      } else {
        share = Math.min(1, Math.max(0, (cloud(x * 2.2 + seed, y * 2.2, z * 2.2, 6) - 0.28) * 2.2));
        // Glowing cracks where it is hot, and patches elsewhere.
        const crack = Math.abs(cloud(x * 3 + seed, y * 3 + 70, z * 3, 5) - 0.5);
        more = planet.kelvin !== null && planet.kelvin > 1100 ? Math.max(0, 1 - crack * 26) : Math.max(0, 0.45 - crack * 4) * 0.7;
      }
      for (let c = 0; c < 3; c++) {
        const plain = dark[c]! + (light[c]! - dark[c]!) * share;
        pixels[i + c] = plain + (third[c]! - plain) * more;
      }
      pixels[i + 3] = 255;
    }
  }
}

/** Smooth noise from 0 to 1, in several sizes on top of each other. */
function cloud(x: number, y: number, z: number, layers: number): number {
  let [sum, weight, strength] = [0, 0, 1];
  for (let i = 0; i < layers; i++) {
    sum += strength * noise(x, y, z);
    weight += strength;
    strength *= 0.55;
    [x, y, z] = [x * 2.03 + 17, y * 2.03 + 5, z * 2.03 + 11];
  }
  return sum / weight;
}

function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [ease(x - i), ease(y - j), ease(z - k)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const line = (dj: number, dk: number) => mix(lattice(i, j + dj, k + dk), lattice(i + 1, j + dj, k + dk), u);
  return mix(mix(line(0, 0), line(1, 0), v), mix(line(0, 1), line(1, 1), v), w);
}

const ease = (t: number) => t * t * (3 - 2 * t);

function lattice(i: number, j: number, k: number): number {
  let hash = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

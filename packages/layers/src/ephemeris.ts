import { Body, GeoMoon, HelioVector, PlanetOrbitalPeriod, RotationAxis, Rotation_EQD_EQJ, RotateVector, SiderealTime, Vector as SkyVector, type AstroTime, MakeTime } from 'astronomy-engine';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { AU, icrsToEcliptic, type Placement } from '@universe/engine';
import orbits from './orbits.json';

/** The measured size of a planet, moon, dwarf planet or asteroid, and what is needed to draw it. */
export interface PlanetFacts {
  name: string;
  kind: 'planet' | 'dwarf planet' | 'asteroid' | 'moon';
  /** What a moon goes round. */
  around?: string;
  /** Mean radius for rocky planets; at the equator for the giants, which bulge. In metres. */
  radiusMetres: number;
  /** How much shorter the radius is at the poles, as a share. Only the giants are drawn flattened. */
  flattening: number;
  /** Has ground to stand on. */
  solid: boolean;
  /** Average colour, for when it is too small to show a picture. */
  color: number;
}

/** Sizes from the IAU's 2015 report on cartographic coordinates. */
export const PLANETS: readonly PlanetFacts[] = [
  { name: 'Mercury', kind: 'planet', radiusMetres: 2.4394e6, flattening: 0, solid: true, color: 0x8c8885 },
  { name: 'Venus', kind: 'planet', radiusMetres: 6.0518e6, flattening: 0, solid: true, color: 0xb27b3e },
  { name: 'Mars', kind: 'planet', radiusMetres: 3.3895e6, flattening: 0, solid: true, color: 0xa2674e },
  { name: 'Jupiter', kind: 'planet', radiusMetres: 7.1492e7, flattening: 0.06487, solid: false, color: 0xb39c86 },
  { name: 'Saturn', kind: 'planet', radiusMetres: 6.0268e7, flattening: 0.09796, solid: false, color: 0xd0bc94 },
  { name: 'Uranus', kind: 'planet', radiusMetres: 2.5559e7, flattening: 0.02293, solid: false, color: 0x9dcdd3 },
  { name: 'Neptune', kind: 'planet', radiusMetres: 2.4764e7, flattening: 0.01708, solid: false, color: 0x3f63bb },
];
export const MOON: PlanetFacts = { name: 'Moon', kind: 'moon', around: 'Earth', radiusMetres: 1.7374e6, flattening: 0, solid: true, color: 0x7d7b78 };
const small = (name: string, kind: PlanetFacts['kind'], radiusMetres: number, color: number, around?: string): PlanetFacts => ({ name, kind, ...(around && { around }), radiusMetres, flattening: 0, solid: true, color });
/** The worlds smaller than planets that spacecraft have mapped, each round the Sun. */
export const SMALL_WORLDS: readonly PlanetFacts[] = [
  small('Ceres', 'dwarf planet', 4.7e5, 0x67635e),
  small('Pluto', 'dwarf planet', 1.1883e6, 0xb09b82),
  small('Vesta', 'asteroid', 2.627e5, 0x928b80),
  small('Bennu', 'asteroid', 245, 0x484746),
];
/** The same for moons, each after what it goes round. Of all others there are no maps, or only of a small part. */
export const MOONS: readonly PlanetFacts[] = [
  MOON,
  small('Phobos', 'moon', 1.108e4, 0x6a5f57, 'Mars'),
  small('Io', 'moon', 1.8215e6, 0xc3b578, 'Jupiter'),
  small('Europa', 'moon', 1.5608e6, 0xbeb3a2, 'Jupiter'),
  small('Ganymede', 'moon', 2.6312e6, 0x918a80, 'Jupiter'),
  small('Callisto', 'moon', 2.4103e6, 0x6b635a, 'Jupiter'),
  small('Mimas', 'moon', 1.982e5, 0xb1b1af, 'Saturn'),
  small('Enceladus', 'moon', 2.521e5, 0xd9dcde, 'Saturn'),
  small('Tethys', 'moon', 5.311e5, 0xc5c5c1, 'Saturn'),
  small('Dione', 'moon', 5.614e5, 0xb8b7b2, 'Saturn'),
  small('Rhea', 'moon', 7.638e5, 0xb5b1aa, 'Saturn'),
  // Without its haze, which has no ground to show.
  small('Titan', 'moon', 2.57473e6, 0xb48a4a, 'Saturn'),
  small('Iapetus', 'moon', 7.345e5, 0x8e8371, 'Saturn'),
  small('Triton', 'moon', 1.3526e6, 0xb7aca2, 'Neptune'),
  small('Charon', 'moon', 6.06e5, 0x89827d, 'Pluto'),
];
/** Everything that has a map here and goes round the Sun by itself. */
export const AROUND_SUN: readonly PlanetFacts[] = [...PLANETS, ...SMALL_WORLDS];

/** How a body is turned: where its north pole is on the sky, how far round it is, and what both swing with. In degrees, by centuries, and the spin by days. */
interface Turning {
  pole: number[];
  spin: number[];
  swings: number[][];
}
/** The path of a moon that keeps one side to its planet, so that how it is turned also tells where it is. */
interface MoonPath extends Turning {
  orbit: { size: number; stretch: number; nearest: number[]; faces: number };
}
/** An ellipse round the Sun that slowly changes: its size, and then pairs of what it was in 2000 and how that changes in a century. */
interface SunPath extends Turning {
  path: number[];
  tugs: number[][];
}
const MOON_PATHS: Record<string, MoonPath> = orbits.moons;
const SUN_PATHS: Record<string, SunPath> = orbits.small;
const DEGREE = Math.PI / 180;
const CENTURY = 36_525;
/**
 * How far the Sun seems to stay behind, seen from Earth, because its light takes eight minutes: 20.5 arcseconds.
 * The Moon is put that much ahead, about 40 km, so that eclipses happen when and where they really do.
 */
const LATE = (20.5 / 3600) * DEGREE;

/**
 * Where the planets are and which way they are turned at one moment, from the
 * `astronomy-engine` library. It is accurate to about an arcminute as seen from Earth.
 * Other moons than ours, Ceres, Vesta and Bennu follow simpler formulas that
 * pipeline/orbits.py fitted to JPL's orbits: they are right to about a degree, as seen from their planet or the Sun.
 */
export class Ephemeris {
  private time: AstroTime;
  private readonly toEcliptic = icrsToEcliptic();

  constructor(date: Date) {
    this.time = MakeTime(date);
  }

  /** Go to another moment. Good for the years from 1700 to 2200. */
  set date(date: Date) {
    this.time = MakeTime(date);
  }

  get date(): Date {
    return this.time.date;
  }

  /** Days that a planet takes to go round the Sun. */
  yearOf(name: string): number {
    const known = SUN_PATHS[name];
    return known ? (360 * CENTURY) / known.path[10]! : PlanetOrbitalPeriod(name as Body);
  }

  /** Any planet, moon, dwarf planet or asteroid: in the Solar System's frame in AU, or a moon in the turning frame of what it goes round, in metres. */
  placed({ name, around }: PlanetFacts): Placement {
    if (around === undefined) return this.planet(name);
    return name === 'Moon' ? this.moon() : this.moonOf(around, name);
  }

  /** Earth in the Solar System's frame, turned as it really is at this moment. */
  earth(): Placement {
    const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (SiderealTime(this.time) * Math.PI) / 12);
    // Includes the slow wobble of Earth's axis since the year 2000.
    const toJ2000 = Rotation_EQD_EQJ(this.time);
    const column = (x: number, y: number, z: number) => vector(RotateVector(toJ2000, new SkyVector(x, y, z, this.time)));
    const wobble = fromAxes(column(1, 0, 0), column(0, 1, 0), column(0, 0, 1));
    return { origin: this.around(Body.Earth), axes: this.toEcliptic.clone().multiply(wobble).multiply(spin) };
  }

  /** A planet, dwarf planet or asteroid in the Solar System's frame, in AU. */
  planet(name: string): Placement {
    const known = SUN_PATHS[name];
    if (known) return { origin: this.onPath(known, this.time.tt), axes: this.toEcliptic.clone().multiply(this.turned(known)) };
    const body = name as Body;
    return { origin: this.around(body), axes: this.toEcliptic.clone().multiply(this.axes(body)) };
  }

  /** The Moon in Earth's own turning frame, in metres. */
  moon(): Placement {
    const fromSystem = this.earth().axes.conjugate();
    const toEarth = fromSystem.clone().multiply(this.toEcliptic);
    return {
      origin: vector(GeoMoon(this.time)).multiplyScalar(AU).applyQuaternion(this.toEcliptic).applyAxisAngle(new Vector3(0, 0, 1), LATE).applyQuaternion(fromSystem),
      axes: toEarth.clone().multiply(this.axes(Body.Moon)),
    };
  }

  /** Another moon in the turning frame of its planet, in metres. */
  private moonOf(planet: string, name: string): Placement {
    const toPlanet = this.planet(planet).axes.conjugate().multiply(this.toEcliptic);
    const { orbit, ...how } = MOON_PATHS[name]!;
    const { size, stretch: e, nearest, faces } = orbit;
    const axes = toPlanet.multiply(this.turned(how));
    const round = (nearest[0]! + nearest[1]! * this.time.tt) * DEGREE;
    // Where the planet stands in the sky of the moon. It rocks to and fro, because the moon turns evenly but goes faster where it is nearer.
    const longitude = faces * DEGREE + 2 * e * Math.sin(round) + 1.25 * e * e * Math.sin(2 * round);
    const metres = size * (1 + (e * e) / 2 - e * Math.cos(round) - ((e * e) / 2) * Math.cos(2 * round));
    return { origin: new Vector3(-Math.cos(longitude), -Math.sin(longitude), 0).multiplyScalar(metres).applyQuaternion(axes), axes };
  }

  /** The path of a planet, dwarf planet or asteroid over one trip round the Sun, in AU, starting where it is now. */
  orbit(name: string, points: number): Vector3[] {
    const days = this.yearOf(name);
    const known = SUN_PATHS[name];
    return Array.from({ length: points }, (_, i) => {
      // Half before and half after now, so the small gap where the ends fail to meet is on the far side.
      const from = ((i / points + 0.5) % 1) * days - days / 2;
      return known ? this.onPath(known, this.time.tt + from) : vector(HelioVector(name as Body, this.time.AddDays(from))).applyQuaternion(this.toEcliptic);
    });
  }

  /** Where something is on its ellipse round the Sun, in AU along the ecliptic, so many days after the start of 2000. */
  private onPath({ path, tugs }: SunPath, days: number): Vector3 {
    const t = days / CENTURY;
    const [size, e, tilt, node, low, along] = [path[0]!, ...[1, 3, 5, 7, 9].map((i) => path[i]! + path[i + 1]! * t)] as [number, number, number, number, number, number];
    const tugged = tugs.reduce((sum, [rate, cos, sin]) => sum + cos! * Math.cos(rate! * t * DEGREE) + sin! * Math.sin(rate! * t * DEGREE), along);
    const mean = ((tugged - low) % 360) * DEGREE;
    let round = mean + e * Math.sin(mean);
    for (let i = 0; i < 9; i++) round -= (round - e * Math.sin(round) - mean) / (1 - e * Math.cos(round));
    return new Vector3(size * (Math.cos(round) - e), size * Math.sqrt(1 - e * e) * Math.sin(round), 0)
      .applyAxisAngle(new Vector3(0, 0, 1), (low - node) * DEGREE)
      .applyAxisAngle(new Vector3(1, 0, 0), tilt * DEGREE)
      .applyAxisAngle(new Vector3(0, 0, 1), node * DEGREE);
  }

  /** Turns the axes of a body that `astronomy-engine` does not know into ICRS. */
  private turned({ pole, spin, swings }: Turning): Quaternion {
    const days = this.time.tt;
    const t = days / CENTURY;
    let [ra, dec, round] = [pole[0]! + pole[1]! * t, pole[2]! + pole[3]! * t, spin[0]! + spin[1]! * days + spin[2]! * days ** 2];
    for (const [start, rate, a, d, s] of swings) {
      const angle = ((start! + rate! * t) % 360) * DEGREE;
      ra += a! * Math.sin(angle);
      dec += d! * Math.cos(angle);
      round += s! * Math.sin(angle);
    }
    return turnedTo(ra * DEGREE, straightUpFrom(ra * DEGREE, dec * DEGREE), (round % 360) * DEGREE);
  }

  private around(body: Body): Vector3 {
    return vector(HelioVector(body, this.time)).applyQuaternion(this.toEcliptic);
  }

  /** Turns a body's own axes, z north and x through longitude 0, into ICRS. */
  private axes(body: Body): Quaternion {
    const { ra, spin, north } = RotationAxis(body, this.time);
    return turnedTo((ra * Math.PI) / 12, vector(north).normalize(), spin * DEGREE);
  }
}

/** The axes of a body from where its north pole points, at this right ascension, and how far round it is. All in radians. */
function turnedTo(ra: number, pole: Vector3, spin: number): Quaternion {
  // Where the body's equator climbs through Earth's: longitude 0 is `spin` further round.
  const node = new Vector3(-Math.sin(ra), Math.cos(ra), 0);
  const zero = node.applyQuaternion(new Quaternion().setFromAxisAngle(pole, spin));
  return fromAxes(zero, new Vector3().crossVectors(pole, zero), pole);
}

const straightUpFrom = (ra: number, dec: number) => new Vector3(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec));

function vector({ x, y, z }: SkyVector): Vector3 {
  return new Vector3(x, y, z);
}

function fromAxes(x: Vector3, y: Vector3, z: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).normalize();
}

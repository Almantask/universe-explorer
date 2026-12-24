import { Body, GeoMoon, HelioVector, PlanetOrbitalPeriod, RotationAxis, Rotation_EQD_EQJ, RotateVector, SiderealTime, Vector as SkyVector, type AstroTime, MakeTime } from 'astronomy-engine';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { AU, icrsToEcliptic, type Placement } from '@universe/engine';

/** A planet's measured size, and what is needed to draw it. */
export interface PlanetFacts {
  name: string;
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
  { name: 'Mercury', radiusMetres: 2.4394e6, flattening: 0, solid: true, color: 0x8c8885 },
  { name: 'Venus', radiusMetres: 6.0518e6, flattening: 0, solid: true, color: 0xc4803c },
  { name: 'Mars', radiusMetres: 3.3895e6, flattening: 0, solid: true, color: 0xa2674e },
  { name: 'Jupiter', radiusMetres: 7.1492e7, flattening: 0.06487, solid: false, color: 0xb39c86 },
  { name: 'Saturn', radiusMetres: 6.0268e7, flattening: 0.09796, solid: false, color: 0xd0bc94 },
  { name: 'Uranus', radiusMetres: 2.5559e7, flattening: 0.02293, solid: false, color: 0x9dcdd3 },
  { name: 'Neptune', radiusMetres: 2.4764e7, flattening: 0.01708, solid: false, color: 0x3f63bb },
];
export const MOON: PlanetFacts = { name: 'Moon', radiusMetres: 1.7374e6, flattening: 0, solid: true, color: 0x7d7b78 };

/**
 * Where the planets are and which way they are turned at one moment, from the
 * `astronomy-engine` library. It is accurate to about an arcminute as seen from Earth.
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
    return PlanetOrbitalPeriod(name as Body);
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

  /** A planet in the Solar System's frame, in AU. */
  planet(name: string): Placement {
    const body = name as Body;
    return { origin: this.around(body), axes: this.toEcliptic.clone().multiply(this.axes(body)) };
  }

  /** The Moon in Earth's own turning frame, in metres. */
  moon(): Placement {
    const toEarth = this.earth().axes.conjugate().multiply(this.toEcliptic);
    return {
      origin: vector(GeoMoon(this.time)).multiplyScalar(AU).applyQuaternion(toEarth),
      axes: toEarth.clone().multiply(this.axes(Body.Moon)),
    };
  }

  /** The path of a planet over one trip round the Sun, in AU, starting where it is now. */
  orbit(name: string, points: number): Vector3[] {
    const days = this.yearOf(name);
    return Array.from({ length: points }, (_, i) =>
      // Half before and half after now, so the small gap where the ends fail to meet is on the far side.
      vector(HelioVector(name as Body, this.time.AddDays(((i / points + 0.5) % 1) * days - days / 2))).applyQuaternion(this.toEcliptic),
    );
  }

  private around(body: Body): Vector3 {
    return vector(HelioVector(body, this.time)).applyQuaternion(this.toEcliptic);
  }

  /** Turns a body's own axes, z north and x through longitude 0, into ICRS. */
  private axes(body: Body): Quaternion {
    const { ra, spin, north } = RotationAxis(body, this.time);
    const pole = vector(north).normalize();
    // Where the body's equator climbs through Earth's: longitude 0 is `spin` degrees further round.
    const node = new Vector3(-Math.sin((ra * Math.PI) / 12), Math.cos((ra * Math.PI) / 12), 0);
    const zero = node.applyQuaternion(new Quaternion().setFromAxisAngle(pole, (spin * Math.PI) / 180));
    return fromAxes(zero, new Vector3().crossVectors(pole, zero), pole);
  }
}

function vector({ x, y, z }: SkyVector): Vector3 {
  return new Vector3(x, y, z);
}

function fromAxes(x: Vector3, y: Vector3, z: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).normalize();
}

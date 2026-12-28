import { Body, Observer, SearchRiseSet } from 'astronomy-engine';
import { surfaceNormal, type Site } from '@universe/engine';
import { Ephemeris } from './ephemeris';
import { bentBy } from './sky';

const DAY = 86_400_000;

/** How high the Sun stands over a place at a moment, in degrees, with the light bending in the air. */
export function sunOver(date: Date, site: Site): number {
  const { origin, axes } = new Ephemeris(date).earth();
  const altitude = (Math.asin(origin.clone().negate().normalize().applyQuaternion(axes.conjugate()).dot(surfaceNormal(site))) * 180) / Math.PI;
  return altitude + bentBy(altitude);
}

/** The Moon over a place: how high it stands, in degrees, and which share of its face is lit. */
export function moonOver(date: Date, site: Site): { altitude: number; lit: number } {
  const ephemeris = new Ephemeris(date);
  const { origin, axes } = ephemeris.earth();
  const moon = ephemeris.moon().origin;
  const sun = origin.clone().negate().applyQuaternion(axes.conjugate());
  const up = surfaceNormal(site);
  const seen = moon.clone().addScaledVector(up, -6.371e6);
  return { altitude: (Math.asin(seen.dot(up) / seen.length()) * 180) / Math.PI, lit: (1 - Math.cos(moon.angleTo(sun))) / 2 };
}

/** When the upper edge of the Sun comes over the horizon and goes under it, in the so many milliseconds from a moment on. Null if it does not. */
export function sunTimes(from: Date, { latitude, longitude }: Site, lasts = DAY): { rise: Date | null; set: Date | null } {
  const observer = new Observer(latitude, longitude, 0);
  const find = (way: 1 | -1) => SearchRiseSet(Body.Sun, observer, way, from, lasts / DAY)?.date ?? null;
  return { rise: find(1), set: find(-1) };
}

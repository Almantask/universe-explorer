import { Vector3 } from 'three';

/** Earth's shape as used by GPS: a ball flattened by about 21 km at the poles. */
export const EQUATOR_RADIUS = 6378137;
export const POLE_RADIUS = 6356752.314245179;
/** Mean radius, for anything that only needs a rough size. */
export const EARTH_RADIUS = 6.371e6;

const E2 = 1 - (POLE_RADIUS / EQUATOR_RADIUS) ** 2;
const DEGREE = Math.PI / 180;

/** A place on Earth, in degrees. */
export interface Site {
  latitude: number;
  longitude: number;
}

/** Straight up at a place, in the planet frame. */
export function surfaceNormal({ latitude, longitude }: Site, out = new Vector3()): Vector3 {
  const lat = latitude * DEGREE;
  const lon = longitude * DEGREE;
  return out.set(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
}

/** A place in the planet frame, `height` metres above sea level. */
export function surfacePoint(site: Site, height = 0, out = new Vector3()): Vector3 {
  const up = surfaceNormal(site, out);
  const n = EQUATOR_RADIUS / Math.sqrt(1 - E2 * up.z * up.z);
  return out.set((n + height) * up.x, (n + height) * up.y, (n * (1 - E2) + height) * up.z);
}

/** The place under a point in the planet frame, and the height above sea level there. */
export function locate(point: Vector3): Site & { height: number } {
  const { x, y, z } = point;
  const p = Math.hypot(x, y);
  const longitude = Math.atan2(y, x) / DEGREE;
  if (p < 1e-3) return { latitude: z < 0 ? -90 : 90, longitude, height: Math.abs(z) - POLE_RADIUS };

  // Bowring's formula is exact on the surface; each repeat makes it hold further away.
  let reduced = Math.atan2(z * EQUATOR_RADIUS, p * POLE_RADIUS);
  let latitude = 0;
  for (let i = 0; i < 4; i++) {
    const [sin, cos] = [Math.sin(reduced), Math.cos(reduced)];
    latitude = Math.atan2(z + (E2 / (1 - E2)) * POLE_RADIUS * sin ** 3, p - E2 * EQUATOR_RADIUS * cos ** 3);
    reduced = Math.atan2(POLE_RADIUS * Math.sin(latitude), EQUATOR_RADIUS * Math.cos(latitude));
  }
  const [sin, cos] = [Math.sin(latitude), Math.cos(latitude)];
  // Measured along the vertical, which stays accurate at the poles and the equator alike.
  const height = p * cos + z * sin - EQUATOR_RADIUS * Math.sqrt(1 - E2 * sin * sin);
  return { latitude: latitude / DEGREE, longitude, height };
}

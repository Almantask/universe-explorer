import { Quaternion, Vector3 } from 'three';
import { icrsToEcliptic, type Placement, type Site } from '../src';

/** Earth 1 AU from the Sun, turned so that it is 25 degrees short of noon at the site. */
export function daylightAt({ longitude }: Site): Placement {
  const spin = ((180 - 25 - longitude) * Math.PI) / 180;
  return { origin: new Vector3(1, 0, 0), axes: icrsToEcliptic().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), spin)) };
}

import { Vector3 } from 'three';
import type { FrameTree } from '@universe/engine';
import { natureOf, SUN_RADIUS, type StarNature, type StarPair } from '@universe/layers';
import type { Place } from '../subjects';
import type { Body, NearBody } from './world';

/** A star that goes round another one, so close by that from here the two look like one. */
export interface Companion extends Body {
  kelvin: number;
  nature: StarNature;
  place: Place;
  pair: StarPair;
  /** Where it was at some moment, in metres from the star, and what its path turns around. */
  at: Vector3;
  pole: Vector3;
  since: Date;
}

const DAY = 86_400_000;
/** How far to one side of the star it stands on arrival, in radians, and how many radii of the star away that is seen from. */
const BESIDE = 0.33;
const ARRIVES = 8;
/** A star thinner than this next to a companion would be inside it. */
const APART = 1.05;

/** The names of such stars are only letters after that of the brighter one, and catalogues do not agree on them. */
export const COMPANION = 'Companion star';

/**
 * Gives a star that has just been approached its companion. How far apart they are and how long a round takes was measured.
 * Where it is on its path just now is not known here, so it begins beside the star for whoever comes from the Sun.
 */
export function addCompanion(tree: FrameTree, star: NearBody, pair: StarPair, sight: Vector3, date: Date, random: () => number): Companion {
  const [days, away, suns, kelvin] = pair;
  const radiusMetres = suns * SUN_RADIUS;
  const { axis } = star.nature;
  const apart = Math.max(away * SUN_RADIUS, APART * (star.radiusMetres + radiusMetres));
  const at = beside(axis, sight, apart / star.radiusMetres).multiplyScalar(apart);
  const { metresPerUnit } = star.frame;
  const enter = Math.min(20 * radiusMetres, 0.3 * (apart - star.radiusMetres) + 0.5 * radiusMetres);
  const frame = tree.add({
    ...star.frame.spec,
    id: `${star.frame.id}-companion`,
    name: COMPANION,
    parent: star.frame.id,
    originInParent: at.clone().divideScalar(metresPerUnit),
    contentRadiusMetres: radiusMetres,
    enterMetres: enter,
    exitMetres: 1.8 * enter,
  });
  const known = { kmPerSecond: null, tilt: null, traits: { turns: days < 30 ? days : undefined }, studied: true };
  const nature = { ...natureOf(kelvin, radiusMetres, known, sight, random), axis };
  return { name: COMPANION, title: 'a companion star', frame, radiusMetres, color: star.color, eyeHeight: null, around: star.frame, place: star.place, kelvin, nature, pair, at, pole: axis, since: date };
}

/** Puts it where it is at another moment. */
export function moveCompanion({ frame, at, pole, pair: [days], since }: Companion, date: Date): void {
  const rounds = ((date.getTime() - since.getTime()) / DAY / days) % 1;
  frame.place(at.clone().applyAxisAngle(pole, 2 * Math.PI * rounds).divideScalar(frame.parent!.metresPerUnit), frame.orientationInParent);
}

/** Where on its path, which is so many radii of the star wide, it stands a little to one side and behind the star for whoever comes from the Sun. */
export function beside(pole: Vector3, sight: Vector3, radii: number): Vector3 {
  const behind = BESIDE + Math.asin(Math.min(1, (ARRIVES / radii) * Math.sin(BESIDE)));
  const farthest = sight.clone().negate().addScaledVector(pole, sight.dot(pole));
  if (farthest.lengthSq() < 1e-6) farthest.set(1, 0, 0).cross(pole);
  const least = farthest.length();
  return farthest.normalize().applyAxisAngle(pole, Math.acos(Math.min(1, Math.cos(behind) / least)));
}

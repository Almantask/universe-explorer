import { Matrix4, Quaternion, Vector3 } from 'three';
import { FrameTree } from './frames';
import { AU, KILOMETRE, LIGHT_YEAR, MEGAPARSEC, PARSEC } from './units';
import type { Anchor, Focus } from './orbit';

/** Mean Earth radius. The placeholder Earth is a sphere; real terrain comes in Phase 1. */
export const EARTH_RADIUS = 6.371e6;
/** Comoving radius of the observable universe. */
export const UNIVERSE_RADIUS = 4.4e26;
/** The Sun's place in the galaxy, in parsecs from the centre. */
export const SUN_IN_GALAXY = new Vector3(-8178, 0, 20.8);

const DEGREE = Math.PI / 180;
const OBLIQUITY = 23.4392911 * DEGREE;
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** Rotates sky coordinates (ICRS) into galactic axes. */
const ICRS_TO_GALACTIC = new Quaternion().setFromRotationMatrix(
  new Matrix4().set(
    -0.0548755604162154, -0.873437090234885, -0.4838350155487132, 0,
    0.4941094278755837, -0.4448296299600112, 0.7469822444972189, 0,
    -0.8676661490190047, -0.1980763734312015, 0.4559837761750669, 0,
    0, 0, 0, 1,
  ),
);

export interface Site {
  latitude: number;
  longitude: number;
}

/**
 * The five nested frames from the whole universe down to one spot on Earth:
 *
 *   universe (Mpc) > galaxy (pc) > system (AU) > planet (m) > ground (m)
 *
 * Frame sizes, tilts and the Sun's position are real. Earth's place on its
 * orbit is fixed so that the site is in daylight; real motion comes in Phase 2.
 */
export function createCosmos(site: Site): FrameTree {
  const eclipticToIcrs = new Quaternion().setFromAxisAngle(X, OBLIQUITY);
  const icrsToEcliptic = eclipticToIcrs.clone().conjugate();
  // Earth sits at +x, so the Sun is overhead at longitude 180 - spin. Stop 25 degrees short of noon.
  const spin = (180 - 25 - site.longitude) * DEGREE;

  return new FrameTree([
    {
      id: 'universe',
      name: 'Between galaxies',
      metresPerUnit: MEGAPARSEC,
      contentRadiusMetres: 1e27,
      enterMetres: Number.MAX_VALUE / 2,
      exitMetres: Number.MAX_VALUE,
      nearMetres: PARSEC,
      farMetres: 1e28,
    },
    {
      id: 'galaxy',
      name: 'Milky Way',
      parent: 'universe',
      metresPerUnit: PARSEC,
      orientationInParent: ICRS_TO_GALACTIC.clone().conjugate(),
      contentRadiusMetres: 1e22,
      enterMetres: 0.3 * MEGAPARSEC,
      exitMetres: 0.5 * MEGAPARSEC,
      nearMetres: 0.01 * AU,
      farMetres: 1e24,
    },
    {
      id: 'system',
      name: 'Solar System',
      parent: 'galaxy',
      metresPerUnit: AU,
      originInParent: SUN_IN_GALAXY,
      orientationInParent: ICRS_TO_GALACTIC.clone().multiply(eclipticToIcrs),
      contentRadiusMetres: 2e15,
      enterMetres: 0.3 * LIGHT_YEAR,
      exitMetres: 0.6 * LIGHT_YEAR,
      nearMetres: 100,
      farMetres: 1e17,
    },
    {
      id: 'planet',
      name: 'Earth',
      parent: 'system',
      metresPerUnit: 1,
      originInParent: new Vector3(1, 0, 0),
      orientationInParent: icrsToEcliptic.multiply(new Quaternion().setFromAxisAngle(Z, spin)),
      contentRadiusMetres: 1e9,
      enterMetres: 5e8,
      exitMetres: 1e9,
      nearMetres: 0.05,
      farMetres: 1e11,
    },
    {
      id: 'ground',
      name: 'Earth',
      parent: 'planet',
      metresPerUnit: 1,
      originInParent: surfacePoint(site),
      orientationInParent: levelAxes(surfacePoint(site, 1)),
      contentRadiusMetres: 1e6,
      enterMetres: 5 * KILOMETRE,
      exitMetres: 10 * KILOMETRE,
      nearMetres: 0.05,
      farMetres: 1e11,
      // Buildings and terrain must be able to hide each other.
      sharesParentLayer: true,
    },
  ]);
}

/** The house: stand level with the ground up close, and stay at the front near the door. */
export function houseFocus(tree: FrameTree): Focus {
  return {
    ...placeFocus(tree, 'the house', { frame: tree.get('ground'), position: new Vector3(0, 0, 1.5) }, Z, EARTH_RADIUS),
    minLog: 0,
    front: { halfWidth: 1.2, fullBelow: 1, freeAbove: 2 },
  };
}

/** Somewhere on the surface of a planet. `up` is in the anchor's frame. */
export function placeFocus(tree: FrameTree, name: string, anchor: Anchor, up: Vector3, planetRadius: number): Focus {
  const size = Math.log10(planetRadius);
  return {
    name,
    anchor,
    minLog: 0.3,
    aboveGround: true,
    horizons: [
      // Held until well clear of the planet, so the camera can never swing through it.
      { axes: tree.rotation(anchor.frame, tree.root).multiply(levelAxes(up)), from: 0, to: size + 0.8 },
      { axes: tree.rotation(tree.get('system'), tree.root), from: size + 3, to: Math.max(14, size + 4) },
      { axes: tree.rotation(tree.get('galaxy'), tree.root), from: 17, to: 28 },
    ],
  };
}

/** A whole planet, star or galaxy, seen from outside. */
export function bodyFocus(tree: FrameTree, name: string, anchor: Anchor, closestMetres: number): Focus {
  const inSystem = anchor.frame.isWithin(tree.get('system'));
  const galactic = { axes: tree.rotation(tree.get('galaxy'), tree.root), from: 17, to: 28 };
  return {
    name,
    anchor,
    minLog: Math.log10(closestMetres),
    horizons: inSystem ? [{ axes: tree.rotation(tree.get('system'), tree.root), from: 0, to: 14 }, galactic] : [galactic],
  };
}

/** Axes with z along `up`, and y as close to the frame's own north as possible. */
export function levelAxes(up: Vector3): Quaternion {
  const pole = Math.abs(up.z) > 0.9999 ? new Vector3(0, 1, 0) : Z;
  const east = new Vector3().crossVectors(pole, up).normalize();
  const north = new Vector3().crossVectors(up, east);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(east, north, up));
}

export function surfacePoint({ latitude, longitude }: Site, radius = EARTH_RADIUS): Vector3 {
  const lat = latitude * DEGREE;
  const lon = longitude * DEGREE;
  return new Vector3(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)).multiplyScalar(radius);
}

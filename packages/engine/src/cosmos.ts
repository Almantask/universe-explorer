import { Matrix4, Quaternion, Vector3 } from 'three';
import { FrameTree } from './frames';
import { AU, LIGHT_YEAR, MEGAPARSEC, PARSEC } from './units';
import type { Anchor, Focus } from './orbit';

/** Comoving radius of the observable universe. */
export const UNIVERSE_RADIUS = 4.4e26;
/** The Sun's place in the galaxy, in parsecs from the centre. */
export const SUN_IN_GALAXY = new Vector3(-8178, 0, 20.8);

const DEGREE = Math.PI / 180;
const OBLIQUITY = 23.4392911 * DEGREE;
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

/** Turns directions on the sky (ICRS) into the axes of the Solar System's frame, where z is north of Earth's orbit. */
export function icrsToEcliptic(): Quaternion {
  return new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -OBLIQUITY);
}

/** Where something is in its parent's frame, and the rotation from its own axes into the parent's. */
export interface Placement {
  origin: Vector3;
  axes: Quaternion;
}

/**
 * The four nested frames from the whole universe down to Earth:
 *
 *   universe (Mpc) > galaxy (pc) > system (AU) > planet (m)
 *
 * In 64-bit metres from the Earth's centre, a front door is placed to within a
 * millionth of a millimetre, so nothing smaller is needed yet.
 *
 * Earth stays where it was at the moment the page was opened.
 */
export function createCosmos(earth: Placement): FrameTree {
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
      orientationInParent: ICRS_TO_GALACTIC.clone().multiply(icrsToEcliptic().conjugate()),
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
      originInParent: earth.origin,
      orientationInParent: earth.axes,
      contentRadiusMetres: 1e9,
      enterMetres: 5e8,
      exitMetres: 1e9,
      nearMetres: 0.05,
      farMetres: 1e11,
    },
  ]);
}

/** Somewhere on the surface of a planet. `axes` turns level axes (z up) into the anchor's frame. */
export function placeFocus(tree: FrameTree, name: string, anchor: Anchor, axes: Quaternion, planetRadius: number): Focus {
  const size = Math.log10(planetRadius);
  return {
    name,
    anchor,
    minLog: 0.3,
    aboveGround: true,
    horizons: [
      // Held until well clear of the planet, so the camera can never swing through it.
      { axes: tree.rotation(anchor.frame, tree.root).multiply(axes), from: 0, to: size + 0.8 },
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

/** Level axes at a wall: z up, and -y straight out from it, so the view starts in front. */
export function facingAxes(up: Vector3, outward: Vector3): Quaternion {
  const back = outward.clone().addScaledVector(up, -outward.dot(up)).normalize().negate();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(back, up), back, up));
}

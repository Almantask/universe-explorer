import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineLoop, Quaternion, Vector3 } from 'three';
import { AU, EARTH_RADIUS, formatLength, LIGHT_YEAR, SUN_IN_GALAXY, type Frame, type FrameTree, type LayeredRenderer } from '@universe/engine';

const SEGMENTS = 720;

/** 10 m to 1 million km, then 0.1 to 10,000 AU, then 1 to 10 billion light-years. */
const RADII = [
  ...powersOfTen(1, 9, 1),
  ...powersOfTen(-1, 4, AU),
  ...powersOfTen(0, 10, LIGHT_YEAR),
];

export interface ScaleRing {
  frame: Frame;
  centre: Vector3;
  /** Rotates the ring's plane into the frame. */
  tilt: Quaternion;
  radiusMetres: number;
  label: string;
  material: LineBasicMaterial;
}

/**
 * A circle at every round distance, a factor of ten apart. Some are always in
 * view, so there is something to judge motion by even in empty space.
 */
export function addScaleRings(tree: FrameTree, renderer: LayeredRenderer): ScaleRing[] {
  const [universe, galaxy, system, planet, ground] = ['universe', 'galaxy', 'system', 'planet', 'ground'].map((id) => tree.get(id)) as [Frame, Frame, Frame, Frame, Frame];
  const flat = new Quaternion();
  const earth = tree.transformPoint(planet, system, new Vector3());
  const sun = tree.transformPoint(galaxy, universe, SUN_IN_GALAXY);
  const galacticPlane = tree.rotation(galaxy, universe);

  // Each ring lies outside the frame nested within its own, as layered drawing requires.
  const placement = (radius: number): [Frame, Vector3, Quaternion] => {
    if (radius <= 1e6) return [ground, new Vector3(), flat];
    if (radius <= planet.spec.exitMetres) return [planet, new Vector3(), flat];
    if (radius <= system.spec.contentRadiusMetres) return [system, earth, flat];
    if (radius <= galaxy.spec.contentRadiusMetres) return [galaxy, SUN_IN_GALAXY, flat];
    return [universe, sun, galacticPlane];
  };

  const rings: ScaleRing[] = [];
  for (const radiusMetres of RADII) {
    const [frame, centre, tilt] = placement(radiusMetres);
    const material = new LineBasicMaterial({ color: 0x7fb4d8, transparent: true, depthWrite: false });
    const line = new LineLoop(circle(radiusMetres, frame === ground), material);
    line.position.copy(centre);
    line.quaternion.copy(tilt);
    if (frame !== ground) line.scale.setScalar(radiusMetres / frame.metresPerUnit);
    renderer.rootOf(frame).add(line);
    rings.push({ frame, centre, tilt, radiusMetres, label: formatLength(radiusMetres), material });
  }
  return rings;
}

function powersOfTen(from: number, to: number, unit: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => 10 ** (from + i) * unit);
}

/** Rings much smaller or larger than the view fade out. */
export function ringOpacity(radiusMetres: number, distanceMetres: number): number {
  const ratio = Math.log10(radiusMetres / distanceMetres);
  const fadeIn = Math.min(1, Math.max(0, (ratio + 1.3) / 0.5));
  const fadeOut = Math.min(1, Math.max(0, (0.5 - ratio) / 0.4));
  return 0.6 * fadeIn * fadeOut;
}

/** A unit circle, or a circle of the given size laid on the curved ground. */
function circle(radius: number, onGround: boolean): BufferGeometry {
  const positions = new Float32Array(SEGMENTS * 3);
  const angle = radius / EARTH_RADIUS;
  const flat = onGround ? EARTH_RADIUS * Math.sin(angle) : 1;
  const lift = onGround ? EARTH_RADIUS * (Math.cos(angle) - 1) + 0.01 + radius * 2e-4 : 0;
  for (let i = 0; i < SEGMENTS; i++) {
    const a = (i / SEGMENTS) * 2 * Math.PI;
    positions.set([flat * Math.cos(a), flat * Math.sin(a), lift], i * 3);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
}

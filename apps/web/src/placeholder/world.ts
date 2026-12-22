import { Color, Quaternion, Vector3 } from 'three';
import {
  bodyFocus,
  EARTH_RADIUS,
  houseFocus,
  MEGAPARSEC,
  PARSEC,
  pixelsPerRadian,
  placeFocus,
  PointField,
  projectToScreen,
  rebase,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type Ground,
  type Viewport,
  type World,
} from '@universe/engine';
import { distantGalaxies, galaxyStars, randomRotation, seededRandom, type PointData } from './clouds';

/** A solid ball centred on its own frame's origin. */
export interface Body {
  name: string;
  /** How the name reads in a sentence. */
  title: string;
  frame: Frame;
  radiusMetres: number;
  color: number;
  /** Eye height when standing on it, or null for a star. */
  eyeHeight: number | null;
  /** What it circles, for hiding labels that would sit on top of each other. */
  around: Frame | null;
}

export interface OtherGalaxy {
  index: number;
  frame: Frame;
  stars: PointField;
}

export interface Landmark {
  name: string;
  frame: Frame;
  radiusMetres: number;
  around: Frame | null;
}

/** Name, orbit size in AU, radius in km, colour. Sizes are real; places on the orbits are not. */
const PLANETS: [string, number, number, number][] = [
  ['Mercury', 0.387, 2440, 0x8f8378],
  ['Venus', 0.723, 6052, 0xc4a468],
  ['Mars', 1.524, 3390, 0xa9563a],
  ['Jupiter', 5.203, 69_911, 0xb8926f],
  ['Saturn', 9.537, 58_232, 0xc4ad7a],
  ['Uranus', 19.19, 25_362, 0x7fb4bd],
  ['Neptune', 30.07, 24_622, 0x4462b8],
];
export const ORBITS_AU = [...PLANETS.map(([, orbit]) => orbit), 1];

const SUN_RADIUS = 6.957e8;
const EYE_HEIGHT = 1.7;
/** Stay this fraction of a star's radius away from its surface. */
const STAR_MARGIN = 0.05;
/** The house and its roof, in the ground frame, plus an arm's length. */
const HOUSE = { min: new Vector3(-5.3, -0.3, -1), max: new Vector3(5.3, 8.3, 8.3) };
const GALAXY_RADIUS = 5e20;
const PICK_PIXELS = 14;

/** Everything there is to fly to: the same rules real data will follow, with invented objects. */
export class PlaceholderWorld implements World {
  readonly tree: FrameTree;
  readonly bodies: Body[] = [];
  readonly galaxies: PointField;
  readonly stars: PointField;
  /** The star being approached, if any. */
  star: (Body & { index: number }) | null = null;
  /** The galaxy being approached, other than our own. */
  otherGalaxy: OtherGalaxy | null = null;
  onAdd: (item: { star: Body } | { galaxy: OtherGalaxy }) => void = () => {};
  onRemove: (frame: Frame) => void = () => {};

  private readonly starData: PointData;
  private readonly pointScale: number;
  private readonly universe: Frame;
  private readonly milkyWay: Frame;
  private readonly system: Frame;
  private readonly earth: Frame;
  private readonly houseFrame: Frame;

  constructor(tree: FrameTree, pointScale = 1) {
    this.tree = tree;
    this.pointScale = pointScale;
    this.universe = tree.get('universe');
    this.milkyWay = tree.get('galaxy');
    this.system = tree.get('system');
    this.earth = tree.get('planet');
    this.houseFrame = tree.get('ground');

    this.starData = galaxyStars(seededRandom(20261223));
    this.stars = this.starField(this.starData);
    const galaxies = distantGalaxies(seededRandom(7));
    this.galaxies = new PointField(galaxies.positions, galaxies.colors, { size: 1.6 * pointScale, opacity: 0.8 });

    this.bodies.push(
      { name: 'Sun', title: 'the Sun', frame: this.system, radiusMetres: SUN_RADIUS, color: 0xffd98a, eyeHeight: null, around: null },
      { name: 'Earth', title: 'Earth', frame: this.earth, radiusMetres: EARTH_RADIUS, color: 0x31626d, eyeHeight: EYE_HEIGHT, around: this.system },
    );
    PLANETS.forEach(([name, orbit, radiusKm, color], i) => {
      const angle = i * 2.1 + 0.6;
      const origin = new Vector3(orbit * Math.cos(angle), orbit * Math.sin(angle), 0);
      this.addBall(name, name, 'system', origin, radiusKm * 1000, color);
    });
    this.addBall('Moon', 'the Moon', 'planet', new Vector3(-2.6e8, 2.6e8, 1.05e8), 1.7374e6, 0x8d8d8d);
  }

  private addBall(name: string, title: string, parent: string, origin: Vector3, radius: number, color: number): void {
    const frame = this.tree.add({
      id: name.toLowerCase(),
      name,
      parent,
      metresPerUnit: 1,
      originInParent: origin,
      contentRadiusMetres: radius,
      enterMetres: radius * 40,
      exitMetres: radius * 80,
      nearMetres: 0.05,
      farMetres: 1e11,
      sharesParentLayer: this.tree.get(parent).metresPerUnit === 1,
    });
    this.bodies.push({ name, title, frame, radiusMetres: radius, color, eyeHeight: EYE_HEIGHT, around: frame.parent });
  }

  // --- World: what the camera needs to know -------------------------------

  prepare(pose: CameraPose): boolean {
    const galaxyChanged = pose.frame === this.universe && this.prepareGalaxy(pose.position);
    const field = this.fieldAround(pose.frame);
    const starChanged = field !== null && this.prepareStar(pose.frame, field, pose.position);
    return galaxyChanged || starChanged;
  }

  clearance(pose: CameraPose): number {
    let nearest = Infinity;
    const consider = (metres: number) => (nearest = Math.min(nearest, metres));

    if (pose.frame === this.universe) {
      consider(this.galaxies.nearest(pose.position).distance * MEGAPARSEC);
      consider(this.metresTo(pose, this.milkyWay));
      return nearest;
    }
    const field = this.fieldAround(pose.frame);
    if (field) {
      const { index, distance } = field.nearest(pose.position);
      if (index !== this.star?.index || this.star.frame.parent !== pose.frame) consider(distance * PARSEC);
    }
    for (const body of this.bodiesNear(pose.frame)) consider(this.metresTo(pose, body.frame) - body.radiusMetres);
    if (pose.frame.isWithin(this.earth)) {
      consider(this.houseBox(pose).distanceTo(this.housePosition(pose)));
    }
    return Math.max(nearest, 0.5);
  }

  ground(pose: CameraPose): Ground | null {
    let best: Ground | null = null;
    for (const body of this.bodiesNear(pose.frame)) {
      const local = this.tree.transformPoint(pose.frame, body.frame, pose.position);
      const altitude = local.length() * body.frame.metresPerUnit - body.radiusMetres;
      if (altitude > 4 * body.radiusMetres) continue;
      if (best && altitude / body.radiusMetres > best.altitude / best.radius) continue;
      const up = local.lengthSq() > 0 ? local.normalize() : new Vector3(0, 0, 1);
      up.applyQuaternion(this.tree.rotation(body.frame, pose.frame));
      best = { up, altitude, radius: body.radiusMetres, eyeHeight: body.eyeHeight };
    }
    return best;
  }

  keepOut(pose: CameraPose): CameraPose {
    let result = pose;
    const push = (direction: Vector3, metres: number) => {
      result = { ...result, position: result.position.clone().addScaledVector(direction, metres / result.frame.metresPerUnit) };
    };
    if (pose.frame.isWithin(this.earth)) {
      const way = houseExit(this.housePosition(pose));
      if (way) push(way.applyQuaternion(this.tree.rotation(this.houseFrame, pose.frame)), 1);
    }
    const ground = this.ground(result);
    if (ground) {
      const lowest = ground.eyeHeight ?? STAR_MARGIN * ground.radius;
      if (ground.altitude < lowest) push(ground.up, lowest - ground.altitude);
    }
    return result;
  }

  // --- Choosing and naming things -----------------------------------------

  /** What is under a point on the screen, as something to turn and zoom around. */
  pick(pose: CameraPose, viewport: Viewport, x: number, y: number): Focus | null {
    const scale = pixelsPerRadian(viewport);
    const ray = new Vector3((x - viewport.width / 2) / scale, (viewport.height / 2 - y) / scale, -1).normalize();
    const near = (frame: Frame, point: Vector3) => {
      const at = projectToScreen(this.tree, pose, viewport, frame, point);
      return at && Math.hypot(at.x - x, at.y - y) < PICK_PIXELS ? at : null;
    };

    // Solid things first, nearest first.
    let hit: { metres: number; focus: Focus } | null = null;
    for (const body of this.bodiesNear(pose.frame)) {
      const camera = rebase(this.tree, pose, body.frame);
      const unit = body.frame.metresPerUnit;
      const radius = body.radiusMetres / unit;
      const direction = ray.clone().applyQuaternion(camera.orientation);
      const distance = camera.position.length();
      const along = -camera.position.dot(direction);
      const inside = radius ** 2 - (distance ** 2 - along ** 2);
      let metres: number;
      let focus = bodyFocus(this.tree, body.title, { frame: body.frame, position: new Vector3() }, body.radiusMetres * 1.3);
      if (along > 0 && inside > 0) {
        const reach = along - Math.sqrt(inside);
        metres = reach * unit;
        const large = (radius / distance) * scale > viewport.height * 0.3;
        if (large && body.eyeHeight !== null) {
          const up = camera.position.clone().addScaledVector(direction, reach).normalize();
          const position = up.clone().multiplyScalar(radius + 1.5);
          focus = placeFocus(this.tree, `a spot on ${body.title}`, { frame: body.frame, position }, up, body.radiusMetres);
        }
      } else if (near(body.frame, new Vector3()) && !this.hidden(pose, body.frame)) {
        metres = distance * unit;
      } else {
        continue;
      }
      if (!hit || metres < hit.metres) hit = { metres, focus };
    }

    if (pose.frame.isWithin(this.earth)) {
      const camera = rebase(this.tree, pose, this.houseFrame);
      const reach = rayToBox(camera.position, ray.clone().applyQuaternion(camera.orientation));
      if (reach !== null && (!hit || reach < hit.metres + 1)) return houseFocus(this.tree);
    }
    if (hit) return hit.focus;

    const galaxy = this.galaxyAround(pose.frame);
    if (galaxy) {
      const field = galaxy === this.milkyWay ? this.stars : this.otherGalaxy!.stars;
      const index = nearestOnScreen(field, rebase(this.tree, pose, galaxy), viewport, x, y);
      if (index !== null) {
        return bodyFocus(this.tree, `test star ${index}`, { frame: galaxy, position: field.position(index) }, starRadius(index) * 1.3);
      }
    }
    if (galaxy !== this.milkyWay && near(this.milkyWay, new Vector3())) return this.galaxyFocus('the Milky Way', this.milkyWay, new Vector3());
    const index = nearestOnScreen(this.galaxies, rebase(this.tree, pose, this.universe), viewport, x, y);
    return index === null ? null : this.galaxyFocus(`test galaxy ${index}`, this.universe, this.galaxies.position(index));
  }

  private galaxyFocus(name: string, frame: Frame, position: Vector3): Focus {
    return bodyFocus(this.tree, name, { frame, position }, 1e18);
  }

  /** Things worth labelling from here. */
  landmarks(): Landmark[] {
    const marks: Landmark[] = this.bodies.map(({ name, frame, radiusMetres, around }) => ({ name, frame, radiusMetres, around }));
    marks.push({ name: 'Milky Way', frame: this.milkyWay, radiusMetres: GALAXY_RADIUS, around: null });
    if (this.star) marks.push({ name: this.star.name, frame: this.star.frame, radiusMetres: this.star.radiusMetres, around: null });
    if (this.otherGalaxy) marks.push({ name: this.otherGalaxy.frame.name, frame: this.otherGalaxy.frame, radiusMetres: GALAXY_RADIUS, around: null });
    return marks;
  }

  /** Whether a planet or star blocks the view of a frame's origin. */
  hidden(pose: CameraPose, target: Frame): boolean {
    return this.bodiesNear(pose.frame).some((body) => {
      if (body.frame === target) return false;
      const camera = this.tree.transformPoint(pose.frame, body.frame, pose.position);
      const path = this.tree.transformPoint(target, body.frame, new Vector3()).sub(camera);
      const t = Math.min(1, Math.max(0, -camera.dot(path) / path.lengthSq()));
      return camera.addScaledVector(path, t).length() * body.frame.metresPerUnit < body.radiusMetres;
    });
  }

  metresTo(pose: CameraPose, frame: Frame): number {
    return this.tree.transformPoint(pose.frame, frame, pose.position).length() * frame.metresPerUnit;
  }

  /** The galaxy the camera is in, or null between galaxies. */
  galaxyAround(frame: Frame): Frame | null {
    if (frame.isWithin(this.milkyWay)) return this.milkyWay;
    if (this.otherGalaxy && frame.isWithin(this.otherGalaxy.frame)) return this.otherGalaxy.frame;
    return null;
  }

  bodiesNear(frame: Frame): Body[] {
    const bodies = frame.isWithin(this.milkyWay) ? [...this.bodies] : [];
    if (this.star && frame.isWithin(this.star.frame.parent!)) bodies.push(this.star);
    return bodies;
  }

  // --- Frames on demand ---------------------------------------------------

  private fieldAround(frame: Frame): PointField | null {
    if (frame === this.milkyWay) return this.stars;
    return this.otherGalaxy?.frame === frame ? this.otherGalaxy.stars : null;
  }

  private prepareGalaxy(at: Vector3): boolean {
    const { index, distance } = this.galaxies.nearest(at);
    const current = this.otherGalaxy;
    if (current && (current.index === index ? distance > 8 : distance < 3)) this.dropGalaxy();
    if (this.otherGalaxy || distance > 4) return current !== this.otherGalaxy;

    const frame = this.tree.add({
      ...this.milkyWay.spec,
      id: `galaxy-${index}`,
      name: `Test galaxy ${index}`,
      parent: 'universe',
      originInParent: this.galaxies.position(index),
      orientationInParent: randomRotation(seededRandom(index)),
    });
    this.otherGalaxy = { index, frame, stars: this.starField(this.starData) };
    this.onAdd({ galaxy: this.otherGalaxy });
    return true;
  }

  private dropGalaxy(): void {
    const { frame, stars } = this.otherGalaxy!;
    if (this.star?.frame.isWithin(frame)) this.dropStar();
    this.onRemove(frame);
    this.tree.remove(frame);
    stars.dispose();
    this.otherGalaxy = null;
  }

  private prepareStar(galaxy: Frame, field: PointField, at: Vector3): boolean {
    const { index, distance } = field.nearest(at);
    const current = this.star;
    const same = current?.index === index && current.frame.parent === galaxy;
    if (current && (same ? distance > 1.2 : distance < 0.6)) this.dropStar();
    if (this.star || distance > 0.6) return current !== this.star;

    const radius = starRadius(index);
    const frame = this.tree.add({
      ...this.system.spec,
      id: `${galaxy.id}-star-${index}`,
      name: `Test star ${index}`,
      parent: galaxy.id,
      originInParent: field.position(index),
      orientationInParent: new Quaternion(),
      contentRadiusMetres: radius,
    });
    const color = new Color().fromArray(this.starData.colors, index * 3).getHex();
    this.star = { index, name: frame.name, title: `test star ${index}`, frame, radiusMetres: radius, color, eyeHeight: null, around: null };
    this.onAdd({ star: this.star });
    return true;
  }

  private dropStar(): void {
    const { frame } = this.star!;
    this.onRemove(frame);
    this.tree.remove(frame);
    this.star = null;
  }

  private starField(data: PointData): PointField {
    return new PointField(data.positions, data.colors, { size: 1.5 * this.pointScale, opacity: 0.75 });
  }

  // --- The house ----------------------------------------------------------

  private housePosition(pose: CameraPose): Vector3 {
    return this.tree.transformPoint(pose.frame, this.houseFrame, pose.position);
  }

  /** The closest point of the house to the camera. */
  private houseBox(pose: CameraPose): Vector3 {
    return this.housePosition(pose).clamp(HOUSE.min, HOUSE.max);
  }
}

/** The shortest way out for a point inside the house, or null if it is outside. */
function houseExit(p: Vector3): Vector3 | null {
  const { min, max } = HOUSE;
  if (p.x <= min.x || p.x >= max.x || p.y <= min.y || p.y >= max.y || p.z <= min.z || p.z >= max.z) return null;
  const ways = [
    new Vector3(min.x - p.x, 0, 0),
    new Vector3(max.x - p.x, 0, 0),
    new Vector3(0, min.y - p.y, 0),
    new Vector3(0, max.y - p.y, 0),
    new Vector3(0, 0, max.z - p.z),
  ];
  return ways.reduce((a, b) => (b.lengthSq() < a.lengthSq() ? b : a));
}

/** Metres along a ray to the house, or null if it misses. */
function rayToBox(origin: Vector3, direction: Vector3): number | null {
  let enter = 0;
  let leave = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const a = (HOUSE.min[axis] - origin[axis]) / direction[axis];
    const b = (HOUSE.max[axis] - origin[axis]) / direction[axis];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : null;
}

/** The point drawn closest to a place on the screen, if one is close enough to click. */
function nearestOnScreen(field: PointField, camera: CameraPose, viewport: Viewport, x: number, y: number): number | null {
  const scale = pixelsPerRadian(viewport);
  const toView = camera.orientation.clone().conjugate();
  const at = new Vector3();
  let best = PICK_PIXELS;
  let index: number | null = null;
  for (let i = 0; i < field.count; i++) {
    field.position(i, at).sub(camera.position).applyQuaternion(toView);
    if (at.z >= 0) continue;
    const gap = Math.hypot(viewport.width / 2 - (at.x / at.z) * scale - x, viewport.height / 2 + (at.y / at.z) * scale - y);
    if (gap < best) {
      best = gap;
      index = i;
    }
  }
  return index;
}

/** Between about half and twice the Sun's size, always the same for the same star. */
function starRadius(index: number): number {
  return SUN_RADIUS * (0.5 + 1.5 * seededRandom(index + 1)());
}

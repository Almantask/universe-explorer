import { Color, Quaternion, Vector3 } from 'three';
import {
  bodyFocus,
  EARTH_RADIUS,
  levelAxes,
  MEGAPARSEC,
  PARSEC,
  pixelsPerRadian,
  placeFocus,
  POLE_RADIUS,
  PointField,
  projectToScreen,
  rebase,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type Ground,
  type Placement,
  type Viewport,
  type World,
} from '@universe/engine';
import { MOON, PLANETS, starColor, SUN_RADIUS, type Earth, type Ephemeris, type PlanetFacts, type Spot, type StarRef, type Stars } from '@universe/layers';
import { distantGalaxies, galaxyStars, randomRotation, seededRandom, type PointData } from './clouds';

/** A solid ball centred on its own frame's origin. */
export interface Body {
  name: string;
  /** How the name reads in a sentence. */
  title: string;
  frame: Frame;
  radiusMetres: number;
  color: number;
  /** Eye height when standing on it, or null if it has no ground, like a star or Jupiter. */
  eyeHeight: number | null;
  /** Measurements, if it is a planet or the Moon. */
  planet?: PlanetFacts;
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

/** A star close to the camera. */
interface NearStar {
  /** Always the same for the same star. */
  id: string;
  /** In parsecs. */
  distance: number;
}

const EYE_HEIGHT = 1.7;
/** Stay this fraction of its radius away from anything without solid ground. */
const HOVER_MARGIN = 0.05;
/** A star gets a frame of its own within this many parsecs, and keeps it for a while longer. */
const STAR_NEAR = 0.6;
const STAR_FAR = 1.2;
const GALAXY_RADIUS = 5e20;
const PICK_PIXELS = 14;
/** Buildings can stand in front of the stars from below this many metres. */
const AMONG_BUILDINGS = 500;

/** Everything there is to fly to. The Solar System and the stars around it are real; other galaxies and their stars are invented. */
export class PlaceholderWorld implements World {
  readonly tree: FrameTree;
  readonly bodies: Body[] = [];
  readonly galaxies: PointField;
  /** The real stars around the Sun. */
  readonly stars: Stars;
  /** An invented picture of the whole Milky Way, seen from outside. Its dots are not places to go. */
  readonly spiral: PointField;
  /** The star being approached, if any. */
  star: (Body & { id: string }) | null = null;
  /** The galaxy being approached, other than our own. */
  otherGalaxy: OtherGalaxy | null = null;
  onAdd: (item: { star: Body } | { galaxy: OtherGalaxy }) => void = () => {};
  onRemove: (frame: Frame) => void = () => {};

  private readonly starData: PointData;
  private readonly pointScale: number;
  private readonly universe: Frame;
  private readonly milkyWay: Frame;
  private readonly system: Frame;
  private readonly earthFrame: Frame;
  readonly earth: Earth;

  constructor(options: { tree: FrameTree; earth: Earth; stars: Stars; ephemeris: Ephemeris; pointScale?: number }) {
    const { tree, earth, stars, ephemeris, pointScale = 1 } = options;
    this.tree = tree;
    this.earth = earth;
    this.stars = stars;
    this.pointScale = pointScale;
    this.universe = tree.get('universe');
    this.milkyWay = tree.get('galaxy');
    this.system = tree.get('system');
    this.earthFrame = tree.get('planet');

    this.starData = galaxyStars(seededRandom(20261223));
    this.spiral = this.starField(this.starData);
    const galaxies = distantGalaxies(seededRandom(7));
    this.galaxies = new PointField(galaxies.positions, galaxies.colors, { size: 1.6 * pointScale, opacity: 0.8 });

    this.bodies.push(
      { name: 'Sun', title: 'the Sun', frame: this.system, radiusMetres: SUN_RADIUS, color: 0xffd98a, eyeHeight: null, around: null },
      { name: 'Earth', title: 'Earth', frame: this.earthFrame, radiusMetres: EARTH_RADIUS, color: 0x31626d, eyeHeight: EYE_HEIGHT, around: this.system },
    );
    for (const planet of PLANETS) this.addPlanet(planet, planet.name, 'system', ephemeris.planet(planet.name));
    this.addPlanet(MOON, 'the Moon', 'planet', ephemeris.moon());
  }

  private addPlanet(planet: PlanetFacts, title: string, parent: string, { origin, axes }: Placement): void {
    const { name, radiusMetres: radius, color } = planet;
    const frame = this.tree.add({
      id: name.toLowerCase(),
      name,
      parent,
      metresPerUnit: 1,
      originInParent: origin,
      orientationInParent: axes,
      // Room for Saturn's rings.
      contentRadiusMetres: name === 'Saturn' ? radius * 2.4 : radius,
      enterMetres: radius * 40,
      exitMetres: radius * 80,
      nearMetres: 0.05,
      farMetres: 1e11,
      sharesParentLayer: this.tree.get(parent).metresPerUnit === 1,
    });
    this.bodies.push({ name, title, frame, radiusMetres: radius, color, eyeHeight: planet.solid ? EYE_HEIGHT : null, around: frame.parent, planet });
  }

  // --- World: what the camera needs to know -------------------------------

  prepare(pose: CameraPose): boolean {
    const galaxyChanged = pose.frame === this.universe && this.prepareGalaxy(pose.position);
    const galaxy = this.amongStars(pose.frame);
    const starChanged = galaxy !== null && this.prepareStar(galaxy, this.tree.transformPoint(pose.frame, galaxy, pose.position));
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
    const galaxy = this.amongStars(pose.frame);
    if (galaxy) {
      const { star, safe } = this.starsNear(galaxy, this.tree.transformPoint(pose.frame, galaxy, pose.position));
      // The star being approached is measured to its surface instead, below.
      if (star === null || star.id !== this.star?.id || safe < star.distance) consider(safe * PARSEC);
    }
    for (const body of this.bodiesNear(pose.frame)) {
      consider(this.isNearEarth(pose, body) ? this.earth.clearance(this.onEarth(pose)) : this.metresTo(pose, body.frame) - body.radiusMetres);
    }
    return Math.max(nearest, 0.5);
  }

  ground(pose: CameraPose): Ground | null {
    let best: Ground | null = null;
    for (const body of this.bodiesNear(pose.frame)) {
      const local = this.tree.transformPoint(pose.frame, body.frame, pose.position);
      let altitude = local.length() * body.frame.metresPerUnit - body.radiusMetres;
      if (altitude > 4 * body.radiusMetres) continue;
      if (best && altitude / body.radiusMetres > best.altitude / best.radius) continue;
      let up = local.lengthSq() > 0 ? local.clone().normalize() : new Vector3(0, 0, 1);
      if (body.frame === this.earthFrame) ({ up, altitude } = this.earth.below(local));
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
    if (pose.frame.isWithin(this.earthFrame)) {
      const at = this.onEarth(pose);
      const clear = this.earth.keepOut(at);
      if (clear !== at) push(clear.clone().sub(at).applyQuaternion(this.tree.rotation(this.earthFrame, pose.frame)), 1);
    }
    const ground = this.ground(result);
    if (ground) {
      const lowest = ground.eyeHeight ?? HOVER_MARGIN * ground.radius;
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
    const day = this.earth.hidesStars(this.heightOverEarth(pose));
    for (const body of this.bodiesNear(pose.frame)) {
      if (day && body.frame !== this.earthFrame) continue;
      const camera = rebase(this.tree, pose, body.frame);
      const unit = body.frame.metresPerUnit;
      const radius = body.radiusMetres / unit;
      const direction = ray.clone().applyQuaternion(camera.orientation);
      const distance = camera.position.length();
      const along = -camera.position.dot(direction);
      const inside = radius ** 2 - (distance ** 2 - along ** 2);
      let metres: number;
      let focus = bodyFocus(this.tree, body.title, { frame: body.frame, position: new Vector3() }, body.radiusMetres * 1.3);
      const large = (radius / distance) * scale > viewport.height * 0.3;
      if (large && body.frame === this.earthFrame) {
        const reach = this.earth.raycast(camera.position, direction);
        if (reach === null) continue;
        metres = reach;
        focus = this.focusOn(this.earth.spotHit(camera.position, direction, reach));
      } else if (along > 0 && inside > 0) {
        const reach = along - Math.sqrt(inside);
        metres = reach * unit;
        if (large && body.eyeHeight !== null) {
          const up = camera.position.clone().addScaledVector(direction, reach).normalize();
          const position = up.clone().multiplyScalar(radius + 1.5);
          focus = placeFocus(this.tree, `a spot on ${body.title}`, { frame: body.frame, position }, levelAxes(up), body.radiusMetres);
        }
      } else if (near(body.frame, new Vector3()) && !this.hidden(pose, body.frame)) {
        metres = distance * unit;
      } else {
        continue;
      }
      if (!hit || metres < hit.metres) hit = { metres, focus };
    }

    if (hit) return hit.focus;
    if (day) return null;

    const galaxy = this.galaxyAround(pose.frame);
    if (galaxy === this.milkyWay) {
      const star = this.stars.pick(rebase(this.tree, pose, galaxy), viewport, x, y, PICK_PIXELS);
      if (star) return this.focusOnStar(star);
    } else if (galaxy) {
      const field = this.otherGalaxy!.stars;
      const index = nearestOnScreen(field, rebase(this.tree, pose, galaxy), viewport, x, y);
      if (index !== null) {
        return bodyFocus(this.tree, `test star ${index}`, { frame: galaxy, position: field.position(index) }, inventedRadius(index) * 1.3);
      }
    }
    if (galaxy !== this.milkyWay && near(this.milkyWay, new Vector3())) return this.galaxyFocus('the Milky Way', this.milkyWay, new Vector3());
    const index = nearestOnScreen(this.galaxies, rebase(this.tree, pose, this.universe), viewport, x, y);
    return index === null ? null : this.galaxyFocus(`test galaxy ${index}`, this.universe, this.galaxies.position(index));
  }

  /** A real star as something to turn and zoom around. Its catalogue number follows once it is loaded. */
  focusOnStar(star: StarRef): Focus {
    const { radiusMetres } = this.stars.facts(star);
    const anchor = { frame: this.milkyWay, position: this.stars.position(star) };
    const focus = bodyFocus(this.tree, this.stars.properName(star) ?? 'a star', anchor, radiusMetres * 1.3);
    void this.nameLater(star, (name) => (focus.name = name));
    return focus;
  }

  private async nameLater(star: StarRef, apply: (name: string) => void): Promise<void> {
    try {
      apply(await this.stars.nameOf(star));
    } catch (error) {
      console.warn('The name of a star did not load', error);
    }
  }

  /** A place on Earth as something to turn and zoom around. */
  focusOn({ position, axes, name, kind, onWall, lowestPitch }: Spot, title?: string): Focus {
    const described = title ?? (name || (kind === 'building' ? 'a building' : 'a spot on Earth'));
    return {
      ...placeFocus(this.tree, described, { frame: this.earthFrame, position }, axes, EARTH_RADIUS),
      lowestPitch,
      // Up close, stay on the outside of the wall.
      ...(onWall && { minLog: 0, front: { halfWidth: 0.8, fullBelow: 1, freeAbove: 2 } }),
    };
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
    return this.blocker(pose, target)(target, new Vector3());
  }

  /** Tells whether a planet or star, other than `except`, or a building, blocks the view of points in space from here. */
  blocker(pose: CameraPose, except?: Frame): (frame: Frame, point: Vector3) => boolean {
    const bodies = this.bodiesNear(pose.frame)
      .filter(({ frame }) => frame !== except)
      .map(({ frame, radiusMetres }) => ({
        frame,
        camera: this.tree.transformPoint(pose.frame, frame, pose.position),
        // Slightly small, so that standing on low ground does not count as being inside the planet.
        radius: (frame === this.earthFrame ? POLE_RADIUS - 500 : radiusMetres) / frame.metresPerUnit,
      }))
      // Whatever is too small to see blocks nothing.
      .filter(({ camera, radius }) => radius > 1e-4 * camera.length());
    const street = pose.frame.isWithin(this.earthFrame) && this.heightOverEarth(pose) < AMONG_BUILDINGS ? this.onEarth(pose) : null;
    return (from, point) =>
      bodies.some(({ frame, camera, radius }) => {
        const path = this.tree.transformPoint(from, frame, point).sub(camera);
        const t = Math.min(1, Math.max(0, -camera.dot(path) / path.lengthSq()));
        return path.multiplyScalar(t).add(camera).length() < radius;
      }) ||
      (street !== null && this.earth.hidesSky(street, this.tree.transformPoint(from, this.earthFrame, point).sub(street).normalize()));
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

  /** The galaxy whose stars are the nearest things around: not within the Solar System, where the Sun and planets are. */
  private amongStars(frame: Frame): Frame | null {
    const place = this.star && frame.isWithin(this.star.frame) ? this.star.frame.parent! : frame;
    return place === this.milkyWay || place === this.otherGalaxy?.frame ? place : null;
  }

  /** The nearest star to a point in a galaxy, and how far it is safe to move, in parsecs. */
  private starsNear(galaxy: Frame, at: Vector3): { star: NearStar | null; safe: number; real: StarRef | null; index: number } {
    if (galaxy === this.milkyWay) {
      const { star, distance, starDistance } = this.stars.nearest(at);
      return { star: star && { id: `star-${star.key}-${star.index}`, distance: starDistance }, safe: distance, real: star, index: -1 };
    }
    const { index, distance } = this.otherGalaxy!.stars.nearest(at);
    return { star: { id: `${galaxy.id}-star-${index}`, distance }, safe: distance, real: null, index };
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

  private prepareStar(galaxy: Frame, at: Vector3): boolean {
    const { star: found, real, index } = this.starsNear(galaxy, at);
    const current = this.star;
    if (current) {
      const away = current.frame.originInParent.distanceTo(at);
      // Of two stars close together, the camera has to be clearly nearer to the other before it takes over.
      const replaced = found !== null && found.id !== current.id && found.distance < Math.min(STAR_NEAR, away / 2);
      if (away > STAR_FAR || replaced) this.dropStar();
    }
    if (this.star || !found || found.distance > STAR_NEAR) return current !== this.star;

    const facts = real && this.stars.facts(real);
    const radius = facts ? facts.radiusMetres : inventedRadius(index);
    const color = facts ? starColor(facts.kelvin) : new Color().fromArray(this.starData.colors, index * 3);
    const name = real ? (this.stars.properName(real) ?? 'A star') : `Test star ${index}`;
    const spec = {
      ...this.system.spec,
      id: found.id,
      name,
      parent: galaxy.id,
      originInParent: real ? this.stars.position(real) : this.otherGalaxy!.stars.position(index),
      orientationInParent: new Quaternion(),
      contentRadiusMetres: radius,
    };
    const frame = this.tree.add(spec);
    const star = { id: found.id, name, title: name, frame, radiusMetres: radius, color: color.getHex(), eyeHeight: null, around: null };
    if (real) void this.nameLater(real, (full) => (star.name = star.title = spec.name = full));
    this.star = star;
    this.onAdd({ star });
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

  // --- Earth --------------------------------------------------------------

  private onEarth(pose: CameraPose): Vector3 {
    return pose.frame === this.earthFrame ? pose.position : this.tree.transformPoint(pose.frame, this.earthFrame, pose.position);
  }

  private isNearEarth(pose: CameraPose, body: Body): boolean {
    return body.frame === this.earthFrame && pose.frame.isWithin(this.earthFrame);
  }

  /** Metres above the ground or roof below, on Earth. */
  heightOverEarth(pose: CameraPose): number {
    return this.earth.below(this.onEarth(pose)).altitude;
  }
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
function inventedRadius(index: number): number {
  return SUN_RADIUS * (0.5 + 1.5 * seededRandom(index + 1)());
}

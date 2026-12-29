import { Color, Quaternion, Vector3 } from 'three';
import {
  AU,
  bodyFocus,
  EARTH_RADIUS,
  levelAxes,
  MEGAPARSEC,
  PARSEC,
  pixelsPerRadian,
  placeFocus,
  POLE_RADIUS,
  PointField,
  middleOf,
  projectToScreen,
  rebase,
  smoothstep,
  SUN_IN_GALAXY,
  type Angle,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type Ground,
  type Placement,
  type Viewport,
  type World,
  locate,
  surfaceNormal,
  type Site,
} from '@universe/engine';
import {
  AROUND_SUN,
  galaxyTint,
  hostName,
  lookout,
  MOONS,
  natureOf,
  PlanetOrbit,
  starColor,
  SUN_RADIUS,
  type Atom,
  type Daylight,
  type Earth,
  type Ephemeris,
  type Exoplanet,
  type Exoplanets,
  type Galaxies,
  type Galaxy,
  type GalaxyMark,
  type PlacedSpot,
  type PlanetFacts,
  type PlanetSystem,
  type Relief,
  type Spot,
  type StarNature,
  type StarRef,
  type Stars,
  type GalaxyPicture,
} from '@universe/layers';
import { SEEN_FROM, type Garden, type Thing } from '../garden';
import { SATURN_RINGS } from '../sources';
import type { Part } from '../particles';
import type { Place, Subject } from '../subjects';
import { addCompanion, moveCompanion, type Companion } from './companions';
import { addFarPlanets, moveFarPlanets, type FarPlanet } from './farPlanets';
import { imaginedGalaxy, milkyWay, randomTurnAbout, seededRandom, type GalaxyShape, type PointData } from './clouds';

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
  /** Measurements, if it is not the Sun or Earth. */
  planet?: PlanetFacts;
  /** The measured shape of its ground, if it is not drawn smooth. */
  relief?: Relief;
  /** What it circles, for hiding labels that would sit on top of each other. */
  around: Frame | null;
  /** What it is, for those that are only there while they are near. */
  place?: Place;
}

/** A star close to the camera, drawn as a ball. */
export type NearBody = Body & { id: string; place: Place; kelvin: number; nature: StarNature };

/** A galaxy close to the camera. Its place, size and colour are real; its stars are imagined. */
export interface OtherGalaxy {
  galaxy: Galaxy;
  frame: Frame;
  stars: PointField;
  /** How many turns the Milky Way had made when it got its place. */
  addedAt: number;
}

export interface Landmark {
  name: string;
  frame: Frame;
  radiusMetres: number;
  around: Frame | null;
  /** Whether it is a galaxy, whose name is welcome even beside a large picture of it. */
  galaxy?: boolean;
  /** Whether to leave out its name rather than write it over another one. */
  crowded?: boolean;
}

/** A star close to the camera. */
interface NearStar {
  /** Always the same for the same star. */
  id: string;
  /** In parsecs. */
  distance: number;
}

const EYE_HEIGHT = 1.7;
/** The frame of a moon reaches this share of the way to its planet. */
const MOON_SHARE = 0.4;
/** Spots on the ground of planets are looked at this many metres above it. */
const SPOT_HEIGHT = 1.5;
/** Within this fraction of its radius of the ground, only the land around fills the view. */
const NEAR_GROUND = 0.15;
/** Stay this fraction of its radius away from anything without solid ground. */
const HOVER_MARGIN = 0.05;
/** A star gets a frame of its own within this many parsecs, and keeps it for a while longer. */
const STAR_NEAR = 0.6;
const STAR_FAR = 1.2;
/** Of the Milky Way: 15,000 parsecs, in metres. */
export const GALAXY_RADIUS = 4.6e20;
/** A galaxy gets a frame and stars of its own once it is this many times as wide as it is far away, and keeps them for a while longer. */
const GALAXY_NEAR = 1 / 30;
const GALAXY_FAR = 1 / 45;
/** Farther away than this many of its radii, a planet or star is only a dot in passing. */
const DOT = 30;
/** Something this far off the way, as a share of how far away it is, still counts as where the way leads. */
const AIMED = 0.3;
/** By this many times as wide as it is far away, its own stars have taken over from the dot. */
const GALAXY_CLEAR = 1 / 10;
/** How much of the other galaxies still shows from inside one. */
const THROUGH_STARS = 0.12;
/** Of two galaxies, the other has to look this many times larger before it takes over. */
const CLEARLY_LARGER = 1.3;
/** Galaxies with fewer parsecs across than this seldom have arms. */
export const DWARF = 12_000;
/** This many parsecs from the middle of the Milky Way, its real stars are all around and other galaxies are left out. */
const AMONG_STARS = 13_000;
const PICK_PIXELS = 14;
/** How far a click looks for something in particular if there is nothing under it, in pixels, one after the other. */
const WIDER = [30, 60, 120, 240];
/** How thick the picture of the Milky Way is for its width. */
const DISC_THICKNESS = 0.12;
/** Lines are thin, so one has to be nearer than this to be meant. */
export const LINE_PIXELS = 6;
/** Metres from the Sun beyond which the picture of the Milky Way shows. */
export const SPIRAL_FROM = 2e19;
/** Years that it takes the Milky Way to turn once, as its arms do, and how many parsecs it is wide. */
const MILKY_WAY_YEARS = 2.2e8;
const MILKY_WAY_WIDTH = 30_000;
/** How clearly the galaxies have to show for the glow behind them to be seen too. */
const OLDEST_LIGHT_FROM = 0.5;
/** Planets are looked at from this far round from the sunny side, in radians. */
const LIT_ANGLE = 0.6;
/** Constellations stand this far above Earth, in radians, so that it does not cover the middle of them. */
const ABOVE_ANGLE = 0.14;
/** Buildings can stand in front of the stars from below this many metres. */
const AMONG_BUILDINGS = 500;
/** From further away than this many metres, a view is of more than a place on Earth. */
const WHOLE_EARTH = 2e7;

/** Everything there is to fly to. All of it is real except the stars inside other galaxies, which are imagined. */
export class PlaceholderWorld implements World {
  readonly tree: FrameTree;
  readonly bodies: Body[] = [];
  /** The real galaxies, each a dot until it is near. */
  readonly galaxies: Galaxies;
  /** The real stars around the Sun. */
  readonly stars: Stars;
  /** A picture of the whole Milky Way as it may look from outside. Its dots are not places to go. */
  readonly spiral: PointField;
  /** The same as numbers, with what each dot belongs to. */
  readonly galaxyPicture: GalaxyPicture;
  /** The star being approached, if any. */
  star: NearBody | null = null;
  /** The star that goes round it, if it has a companion close by. */
  companion: Companion | null = null;
  /** Its planets, if any are known. */
  farPlanets: FarPlanet[] = [];
  /** The galaxy being approached, other than our own. */
  otherGalaxy: OtherGalaxy | null = null;
  onAdd: (item: { star: NearBody; companion: Companion | null } | { galaxy: OtherGalaxy } | { star: NearBody; planets: FarPlanet[] }) => void = () => {};
  onRemove: (frame: Frame) => void = () => {};

  /** What galaxies look like up close. */
  private readonly shapes: Record<GalaxyShape, PointData>;
  /** What each focus is on. */
  private readonly places = new WeakMap<Focus, Place>();
  private readonly pointScale: number;
  private readonly universe: Frame;
  private readonly milkyWay: Frame;
  private readonly system: Frame;
  private readonly earthFrame: Frame;
  private readonly reliefs: Record<string, Relief>;
  /** What is known about planets of other stars. */
  readonly exoplanets: Exoplanets | null;
  /** The moment that is being shown. */
  private date: Date;
  readonly earth: Earth;
  /** Things to zoom into, once somebody asks for them. */
  garden: Garden | null = null;
  /** What the camera turns around, if anything. */
  private focus: Focus | null = null;
  private orbited: Place | null = null;
  /** What the last view into a thing was of. */
  private lookedAt: (Place & { kind: 'thing' }) | null = null;

  constructor(options: { tree: FrameTree; earth: Earth; stars: Stars; galaxies: Galaxies; ephemeris: Ephemeris; reliefs?: Record<string, Relief>; exoplanets?: Exoplanets; pointScale?: number }) {
    const { tree, earth, stars, galaxies, ephemeris, reliefs = {}, exoplanets = null, pointScale = 1 } = options;
    this.tree = tree;
    this.earth = earth;
    this.stars = stars;
    this.galaxies = galaxies;
    this.reliefs = reliefs;
    this.exoplanets = exoplanets;
    this.date = ephemeris.date;
    this.pointScale = pointScale;
    this.universe = tree.get('universe');
    this.milkyWay = tree.get('galaxy');
    this.system = tree.get('system');
    this.earthFrame = tree.get('planet');

    const picture = milkyWay(seededRandom(20261223));
    this.galaxyPicture = picture;
    this.spiral = this.starField(picture);
    const shape = (kind: GalaxyShape) => imaginedGalaxy(seededRandom(7), kind);
    this.shapes = { spiral: shape('spiral'), round: shape('round'), patchy: shape('patchy') };

    this.bodies.push(
      { name: 'Sun', title: 'the Sun', frame: this.system, radiusMetres: SUN_RADIUS, color: 0xffd98a, eyeHeight: null, around: null },
      { name: 'Earth', title: 'Earth', frame: this.earthFrame, radiusMetres: EARTH_RADIUS, color: 0x31626d, eyeHeight: EYE_HEIGHT, around: this.system },
    );
    for (const planet of [...AROUND_SUN, ...MOONS]) this.addPlanet(planet, ephemeris.placed(planet));
    this.lightEarth();
  }

  /** Puts Earth, the planets, the moons and the small worlds where they are at the moment the ephemeris is set to. */
  setTime(ephemeris: Ephemeris): void {
    this.date = ephemeris.date;
    moveFarPlanets(this.farPlanets, this.date);
    if (this.companion) moveCompanion(this.companion, this.date);
    for (const { name, planet, frame } of this.bodies) {
      if (name === 'Sun') continue;
      const { origin, axes } = planet ? ephemeris.placed(planet) : ephemeris.earth();
      frame.place(origin, axes);
    }
    this.lightEarth();
  }

  private lightEarth(): void {
    const from = (frame: Frame) => this.tree.transformPoint(frame, this.earthFrame, new Vector3());
    this.earth.setSky(from(this.system), from(this.tree.get('moon')));
  }

  /** All frames that move by themselves: planets and moons, and galaxies as a whole. */
  moving(): Frame[] {
    const frames = [...this.bodies.filter(({ name }) => name !== 'Sun'), ...this.farPlanets, ...(this.companion ? [this.companion] : [])].map(({ frame }) => frame);
    return [this.milkyWay, ...(this.otherGalaxy ? [this.otherGalaxy.frame] : []), ...frames];
  }

  /** The star that the camera is nearest to, if it is near one, and how far away the middle of that is. */
  nearestStar(pose: CameraPose): { body: Body; metres: number } | null {
    const sun = this.bodies[0]!;
    const stars = [...(pose.frame.isWithin(this.milkyWay) ? [sun] : []), ...(this.star ? [this.star] : [])].map((body) => ({ body, metres: this.metresTo(pose, body.frame) }));
    return stars.sort((a, b) => a.metres - b.metres)[0] ?? null;
  }

  /** How many turns the Milky Way has made since now, and how many years it takes for one. */
  milkyWayTurned = 0;
  readonly milkyWayYears = MILKY_WAY_YEARS;

  /** Turns the Milky Way with everything in it. Returns whether that changed anything. */
  turnMilkyWay(turns: number): boolean {
    if (turns === this.milkyWayTurned) return false;
    this.milkyWayTurned = turns;
    const { originInParent, orientationInParent } = this.milkyWay.spec;
    // It turns towards +y where the Sun is, on the -x side.
    this.milkyWay.place(originInParent ?? new Vector3(), aboutZ(-turns).premultiply(orientationInParent ?? new Quaternion()));
    // Its small neighbours are kept in its frame, but do not turn with it.
    const other = this.otherGalaxy;
    if (other?.frame.parent === this.milkyWay) {
      const { originInParent: origin, orientationInParent: axes } = other.frame.spec;
      const back = aboutZ(turns - other.addedAt);
      other.frame.place(origin!.clone().applyQuaternion(back), back.clone().multiply(axes!));
    }
    return true;
  }

  /** Turns the galaxy that is being visited by so many years. Its arms trail behind. */
  turnOtherGalaxy(years: number): boolean {
    const other = this.otherGalaxy;
    if (!other) return false;
    const { frame, galaxy } = other;
    // Stars go round faster in larger galaxies, but not by as much as their way is longer.
    const one = MILKY_WAY_YEARS * Math.sqrt(galaxy.diameter / MILKY_WAY_WIDTH);
    frame.place(frame.originInParent.clone(), frame.orientationInParent.clone().multiply(aboutZ(years / one)));
    return true;
  }

  private addPlanet(planet: PlanetFacts, { origin, axes }: Placement): void {
    const { name, radiusMetres: radius, color, around } = planet;
    const title = name === 'Moon' ? 'the Moon' : name;
    const parent = around === undefined ? 'system' : around === 'Earth' ? 'planet' : around.toLowerCase();
    // Some moons go round close to their planet, whose frame has to be left before theirs begins. That of Saturn has room for Iapetus too.
    const enter = Math.min(radius * (name === 'Saturn' ? 75 : 40), around === undefined ? Infinity : MOON_SHARE * origin.length());
    const frame = this.tree.add({
      id: name.toLowerCase(),
      name,
      parent,
      metresPerUnit: 1,
      originInParent: origin,
      orientationInParent: axes,
      // Room for Saturn's rings.
      contentRadiusMetres: name === 'Saturn' ? radius * 2.4 : radius,
      enterMetres: enter,
      exitMetres: 2 * enter,
      nearMetres: 0.05,
      farMetres: 1e11,
      sharesParentLayer: this.tree.get(parent).metresPerUnit === 1,
    });
    this.bodies.push({ name, title, frame, radiusMetres: radius, color, eyeHeight: planet.solid ? EYE_HEIGHT : null, around: frame.parent, planet, relief: this.reliefs[name] });
  }

  // --- World: what the camera needs to know -------------------------------

  prepare(pose: CameraPose, focus: Focus | null = null): boolean {
    this.focus = focus;
    this.orbited = (focus && this.places.get(focus)) ?? null;
    // The ground there may have turned out higher or lower than it seemed from afar.
    if (focus && this.orbited?.kind === 'ground') focus.anchor.position.copy(groundPoint(this.orbited.body, this.orbited.up));
    if (focus && this.orbited?.kind === 'exoplanet') focus.anchor = this.whereIs(this.orbited);
    const atomChanged = focus && this.orbited?.kind === 'thing' ? this.garden!.enter(focus, aimOf(this.orbited), pose) : (this.garden?.leave() ?? false);
    const galaxyChanged = this.prepareGalaxy(pose, focus);
    const galaxy = this.amongStars(pose.frame);
    const starChanged = galaxy !== null && this.prepareStar(galaxy, this.tree.transformPoint(pose.frame, galaxy, pose.position));
    return atomChanged || galaxyChanged || starChanged;
  }

  clearance(pose: CameraPose): number {
    let nearest = Infinity;
    const consider = (metres: number) => (nearest = Math.min(nearest, metres));

    // Inside another galaxy its own stars are nearer than anything else.
    const inside = this.galaxyAround(pose.frame);
    if (inside === null || (inside === this.milkyWay && !this.amongRealStars(pose))) {
      consider(this.galaxies.nearest(this.tree.transformPoint(pose.frame, this.universe, pose.position)).safe * MEGAPARSEC);
      if (pose.frame === this.universe) consider(this.metresTo(pose, this.milkyWay));
    }
    const galaxy = this.amongStars(pose.frame);
    if (galaxy) {
      const { star, safe } = this.starsNear(galaxy, this.tree.transformPoint(pose.frame, galaxy, pose.position));
      // The star being approached is measured to its surface instead, below.
      if (star === null || star.id !== this.star?.id || safe < star.distance) consider(safe * PARSEC);
    }
    for (const body of this.bodiesNear(pose.frame)) {
      consider(this.isNearEarth(pose, body) ? this.earth.clearance(this.onEarth(pose)) : heightOver(body, this.tree.transformPoint(pose.frame, body.frame, pose.position)));
    }
    if (this.inGarden(pose)) consider(this.garden!.clearance(pose));
    return Math.max(nearest, 0.5);
  }

  room(pose: CameraPose, direction: Vector3): number {
    let nearest = Infinity;
    const { frame, position } = pose;
    /** Metres to the middle of something, if the way leads towards it. */
    const ahead = (to: Frame, within: (metres: number) => number): number => {
      const way = this.tree.transformPoint(to, frame, new Vector3()).sub(position).multiplyScalar(frame.metresPerUnit);
      const metres = way.length();
      return way.dot(direction) > 0 && way.cross(direction).length() < within(metres) ? metres : Infinity;
    };
    for (const body of this.bodiesNear(frame)) {
      const metres = this.isNearEarth(pose, body) ? this.earth.clearance(this.onEarth(pose)) : heightOver(body, this.tree.transformPoint(frame, body.frame, position));
      // From this far off it is only a dot, and only matters to whoever goes there.
      if (metres < DOT * body.radiusMetres || ahead(body.frame, (far) => AIMED * far) < Infinity) nearest = Math.min(nearest, metres);
    }
    if (this.inGarden(pose)) nearest = Math.min(nearest, this.garden!.clearance(pose));
    const galaxies: [Frame, number][] = [[this.milkyWay, GALAXY_RADIUS]];
    if (this.otherGalaxy) galaxies.push([this.otherGalaxy.frame, (this.otherGalaxy.galaxy.diameter / 2) * PARSEC]);
    for (const [galaxy, radius] of galaxies) {
      // Inside one there is nothing to slow down for but its stars.
      if (this.metresTo(pose, galaxy) > radius) nearest = Math.min(nearest, ahead(galaxy, () => 1.5 * radius));
    }
    return nearest;
  }

  ground(pose: CameraPose): Ground | null {
    let best: Ground | null = null;
    for (const body of this.bodiesNear(pose.frame)) {
      const local = this.tree.transformPoint(pose.frame, body.frame, pose.position);
      let altitude = heightOver(body, local);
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
    const { garden } = this;
    // Around something on a table, the camera goes where nobody could stand. The focus itself keeps it out of the way.
    if (this.orbitsThing && garden && garden.locate(pose).length() < 60) return pose;
    let result = pose;
    const push = (direction: Vector3, metres: number) => {
      result = { ...result, position: result.position.clone().addScaledVector(direction, metres / result.frame.metresPerUnit) };
    };
    if (pose.frame.isWithin(this.earthFrame)) {
      const at = this.onEarth(pose);
      const clear = this.earth.keepOut(at);
      if (clear !== at) push(clear.clone().sub(at).applyQuaternion(this.tree.rotation(this.earthFrame, pose.frame)), 1);
    }
    const around = this.inGarden(result) && !this.orbited ? garden!.wayOut(result) : null;
    if (around) push(around.applyQuaternion(this.tree.rotation(garden!.frame, result.frame)), 1);
    const ground = this.ground(result);
    if (ground) {
      const lowest = ground.eyeHeight ?? HOVER_MARGIN * ground.radius;
      if (ground.altitude < lowest) push(ground.up, lowest - ground.altitude);
    }
    return result;
  }

  // --- Choosing and naming things -----------------------------------------

  /** What is under a point on the screen, as something to turn and zoom around. */
  pick(pose: CameraPose, viewport: Viewport, x: number, y: number, reach = PICK_PIXELS): Focus | null {
    const scale = pixelsPerRadian(viewport);
    const ray = new Vector3((x - middleOf(viewport).x) / scale, (middleOf(viewport).y - y) / scale, -1).normalize();
    const near = (frame: Frame, point: Vector3) => {
      const at = projectToScreen(this.tree, pose, viewport, frame, point);
      return at && Math.hypot(at.x - x, at.y - y) < reach ? at : null;
    };

    // Solid things first, nearest first.
    let hit: { metres: number; focus: Focus } | null = null;
    if (this.inGarden(pose)) {
      const garden = this.garden!;
      const direction = ray.clone().applyQuaternion(pose.orientation);
      const inside = garden.around(pose.frame, pose, direction);
      if (garden.inside && pose.frame.isWithin(garden.inside.around)) return this.focusOnThing(garden.inside.thing, garden.inside.atom, garden.partHit(pose, direction, reach / scale));
      if (inside) return this.focusOnThing(inside, garden.atomHit(inside, pose, direction));
      for (const thing of garden.things) {
        const metres = garden.reach(thing, pose, direction) - SAME_PLACE;
        if (metres < (hit?.metres ?? Infinity)) hit = { metres, focus: this.focusOnThing(garden.aimedAt(thing, pose, direction)) };
      }
    }
    const day = this.isDay(pose);
    for (const body of this.bodiesNear(pose.frame)) {
      if (day && body.frame !== this.earthFrame && !this.showsByDay(body.name)) continue;
      const camera = rebase(this.tree, pose, body.frame);
      const unit = body.frame.metresPerUnit;
      const radius = body.radiusMetres / unit;
      const direction = ray.clone().applyQuaternion(camera.orientation);
      const distance = camera.position.length();
      const along = -camera.position.dot(direction);
      const inside = radius ** 2 - (distance ** 2 - along ** 2);
      let metres: number;
      let focus = body.place ? this.focusOnPlace(body.place) : this.focusOnBody(body);
      const large = (radius / distance) * scale > viewport.height * 0.3;
      if (large && body.frame === this.earthFrame) {
        const far = this.earth.raycast(camera.position, direction);
        if (far === null) continue;
        metres = far;
        focus = this.focusOn(this.earth.spotHit(camera.position, direction, far));
      } else if (large && body.relief) {
        const far = body.relief.raycast(camera.position, direction, radius);
        if (far === null) continue;
        metres = far;
        focus = this.focusOnGround(body, camera.position.clone().addScaledVector(direction, far).normalize());
      } else if (along > 0 && inside > 0) {
        const far = along - Math.sqrt(inside);
        metres = far * unit;
        if (large && body.eyeHeight !== null) {
          focus = this.focusOnGround(body, camera.position.clone().addScaledVector(direction, far).normalize());
        }
      } else if (body.planet?.around && near(body.around!, new Vector3())) {
        // From this far off a moon is in the same place as its planet, and nobody means the moon.
        metres = Infinity;
      } else if (near(body.frame, new Vector3()) && !this.hidden(pose, body.frame)) {
        metres = distance * unit;
      } else {
        metres = Infinity;
      }
      if (body.name === 'Saturn') metres = Math.min(metres, reachOfRings(camera.position, direction));
      if (metres < (hit?.metres ?? Infinity)) hit = { metres, focus };
    }

    if (hit) return hit.focus;
    if (day) return null;

    const galaxy = this.galaxyAround(pose.frame);
    if (galaxy === this.milkyWay) {
      const star = this.stars.pick(rebase(this.tree, pose, galaxy), viewport, x, y, reach);
      if (star) return this.focusOnStar(star);
    } else if (galaxy && this.metresTo(pose, galaxy) < galaxy.spec.contentRadiusMetres) {
      const index = nearestOnScreen(this.otherGalaxy!.stars, rebase(this.tree, pose, galaxy), viewport, x, y);
      if (index !== null) return this.focusOnImaginedStar(this.otherGalaxy!.galaxy, index);
    }
    if (galaxy !== this.milkyWay && near(this.milkyWay, new Vector3())) return this.focusOnMilkyWay();
    const found = this.galaxies.pick(rebase(this.tree, pose, this.universe), viewport, x, y, reach);
    return found && this.focusOnGalaxy(found);
  }

  /**
   * What a click is about: always one thing in particular, and never the sky, bare ground or the homestead as a whole.
   * If there is nothing like that under it, this is the nearest one on the screen. Null if there is none near either.
   */
  closest(pose: CameraPose, viewport: Viewport, x: number, y: number): Subject | null {
    const focus = this.pick(pose, viewport, x, y);
    const place = focus && this.placeOf(focus);
    const exact = place && this.inParticular(place);
    if (exact) return exact;
    if (this.inGarden(pose)) {
      const thing = this.nearestThing(pose, viewport, x, y);
      if (thing) return this.placeOf(this.focusOnThing(thing));
    }
    if (!focus) {
      const behind = this.backdrop(pose, viewport, x, y);
      if (behind?.kind === 'constellation' || behind?.kind === 'milky way') return behind;
      for (const reach of WIDER) {
        const found = this.pick(pose, viewport, x, y, reach);
        const subject = found && this.inParticular(this.placeOf(found));
        if (subject) return subject;
      }
    }
    if (this.heightOverEarth(pose) < AMONG_BUILDINGS) {
      for (const away of WIDER) {
        for (let i = 0; i < 8; i++) {
          const [across, down] = [x + away * Math.cos((i * Math.PI) / 4), y + away * Math.sin((i * Math.PI) / 4)];
          if (across < 0 || down < 0 || across > viewport.width || down > viewport.height) continue;
          const found = this.pick(pose, viewport, across, down);
          const subject = found && this.inParticular(this.placeOf(found));
          if (subject) return subject;
        }
      }
    }
    // Bare ground with no building around.
    return place ? { kind: 'body', body: this.bodies.find(({ frame }) => frame === this.earthFrame)! } : null;
  }

  /** A place as one thing with a name of its own, or null for bare ground on Earth and for the homestead. */
  private inParticular(place: Place): Place | null {
    switch (place.kind) {
      case 'spot':
        return !this.earth.isHomestead(locate(place.spot.position)) && this.earth.buildingAt(place.spot) ? place : null;
      case 'ground':
        return { kind: 'body', body: place.body };
      case 'imagined star':
        return { kind: 'galaxy', galaxy: place.galaxy };
      default:
        return place;
    }
  }

  /** The thing at the homestead that is nearest to a place on the screen. */
  private nearestThing(pose: CameraPose, viewport: Viewport, x: number, y: number): Thing | null {
    let best = Infinity;
    let nearest: Thing | null = null;
    for (const thing of this.garden!.things) {
      const at = projectToScreen(this.tree, pose, viewport, this.garden!.frame, thing.at);
      const gap = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
      if (gap < best) [best, nearest] = [gap, thing];
    }
    return nearest;
  }

  /** What lies behind everything that `pick` finds, or null in empty space. */
  backdrop(pose: CameraPose, viewport: Viewport, x: number, y: number): Subject | null {
    if (this.isDay(pose)) return { kind: 'daytime sky' };
    const camera = rebase(this.tree, pose, this.milkyWay);
    const inside = this.galaxyAround(pose.frame) === this.milkyWay;
    const figure = inside ? this.stars.pickFigure(camera, viewport, x, y, LINE_PIXELS) : null;
    if (figure) return { kind: 'constellation', name: figure };
    if (this.metresTo(pose, this.system) > SPIRAL_FROM && this.onDisc(camera, viewport, x, y)) return { kind: 'milky way' };
    return this.galaxiesShown(pose) > OLDEST_LIGHT_FROM ? { kind: 'oldest light' } : null;
  }

  /** Whether a place on the screen is on the picture of the Milky Way, which is about as thick as a flattened ball. */
  private onDisc({ position, orientation }: CameraPose, viewport: Viewport, x: number, y: number): boolean {
    const scale = pixelsPerRadian(viewport);
    const stretch = new Vector3(1, 1, 1 / DISC_THICKNESS);
    const ray = new Vector3((x - middleOf(viewport).x) / scale, (middleOf(viewport).y - y) / scale, -1).applyQuaternion(orientation).multiply(stretch).normalize();
    const from = position.clone().multiply(stretch);
    // The nearest that the line of sight comes to the middle, ahead of the camera.
    return from.addScaledVector(ray, Math.max(0, -from.dot(ray))).length() * PARSEC < GALAXY_RADIUS;
  }

  /** What a focus is on. */
  placeOf(focus: Focus): Place {
    return this.places.get(focus)!;
  }

  /** The thing whose frame the camera is in, as something to measure its position from. */
  beside(frame: Frame): Focus {
    const body = this.bodies.find((candidate) => candidate.frame === (this.garden && frame.isWithin(this.garden.frame) ? this.earthFrame : frame));
    if (body) return this.focusOnBody(body);
    const far = [this.star, this.companion, ...this.farPlanets].find((candidate) => candidate?.frame === frame);
    if (far) return this.focusOnPlace(far.place);
    if (this.otherGalaxy?.frame === frame) return this.focusOnGalaxy(this.otherGalaxy.galaxy);
    return this.focusOnMilkyWay();
  }

  focusOnPlace(place: Place): Focus {
    switch (place.kind) {
      case 'body':
        return this.focusOnBody(place.body);
      case 'ground':
        return this.focusOnGround(place.body, place.up, place.title);
      case 'spot':
        return this.focusOnSpot(place.spot, place.title);
      case 'star':
        return this.focusOnStar(place.star);
      case 'exoplanet':
        return this.focusOnExoplanet(place.star, place.system, place.planet);
      case 'milky way':
        return this.focusOnMilkyWay();
      case 'galaxy':
        return this.focusOnGalaxy(place.galaxy);
      case 'cluster':
        return this.focusOnCluster(place.cluster);
      case 'imagined star':
        return this.focusOnImaginedStar(place.galaxy, place.index);
      case 'thing':
        return this.focusOnThing(place.thing, place.atom, place.part);
    }
  }

  private remember(focus: Focus, place: Place): Focus {
    this.places.set(focus, place);
    return focus;
  }

  /** The Sun, a planet or the Moon as something to turn and zoom around. */
  focusOnBody(body: Body): Focus {
    return this.remember(bodyFocus(this.tree, body.title, { frame: body.frame, position: new Vector3() }, body.radiusMetres * 1.3), { kind: 'body', body });
  }

  /** Somewhere on the ground of a planet or the Moon, other than Earth. */
  focusOnGround(body: Body, up: Vector3, title = `a spot on ${body.title}`): Focus {
    const axes = levelAxes(up);
    const focus = placeFocus(this.tree, title, { frame: body.frame, position: groundPoint(body, up) }, axes, body.radiusMetres);
    const { relief } = body;
    if (relief) {
      let known = -1;
      let lowest: (yaw: number, log: number) => number;
      focus.lowestPitch = (yaw, log) => {
        // Worked out again when finer heights have arrived.
        if (known !== relief.version) lowest = slopesAround(relief, up, axes, body.radiusMetres);
        known = relief.version;
        return lowest(yaw, log);
      };
    }
    return this.remember(focus, { kind: 'ground', body, up, title });
  }

  /** One of the things at the homestead, an atom in it, or something inside that. */
  focusOnThing(thing: Thing, atom: Atom | null = null, part: Part | null = null): Focus {
    return this.remember(this.garden!.focusOn(thing, atom, part), { kind: 'thing', thing, atom, part });
  }

  /** What a focus is on, as seen from a log distance: on the way into a thing that becomes an atom, and then what is inside it. */
  seenFrom(focus: Focus, log: number): Place {
    const place = this.placeOf(focus);
    if (place.kind !== 'thing') return place;
    const seen = this.garden!.seen(aimOf(place), 10 ** log);
    const alike = (other: Place & { kind: 'thing' }) => other.thing === seen.thing && other.atom === seen.atom && JSON.stringify(other.part) === JSON.stringify(seen.part);
    if (alike(place)) return place;
    if (!this.lookedAt || !alike(this.lookedAt)) this.lookedAt = { kind: 'thing', ...seen };
    return this.lookedAt;
  }

  /** Somewhere in a history, for whoever leads the view there: where it is and what counts as level are theirs to change. `place` is what it is a part of. */
  focusOnScene(place: Place, frame: Frame): Focus {
    const axes = new Quaternion();
    const horizons = [{ frame, axes, from: -Infinity, to: -30 }, { frame, axes, from: -29, to: Infinity }];
    // Down to a grain of dust. How near anybody really gets is up to the story.
    return this.remember({ ...this.focusOnPlace(place), anchor: { frame, position: new Vector3() }, horizons, minLog: -5, aboveGround: true }, place);
  }

  focusOnMilkyWay(): Focus {
    return this.remember(this.galaxyFocus('the Milky Way', this.milkyWay, new Vector3()), { kind: 'milky way' });
  }

  /** One of the made-up stars in another galaxy, which gets its own frame if it does not have one yet. */
  focusOnImaginedStar(galaxy: Galaxy, index: number): Focus {
    if (this.otherGalaxy?.galaxy.id !== galaxy.id) {
      if (this.otherGalaxy) this.dropGalaxy();
      this.addGalaxy(galaxy);
    }
    const { frame, stars } = this.otherGalaxy!;
    const focus = bodyFocus(this.tree, 'an imagined star', { frame, position: stars.position(index) }, inventedRadius(index) * 1.3);
    return this.remember(focus, { kind: 'imagined star', galaxy, index });
  }

  /** A real galaxy as something to turn and zoom around. If it has no name, its number or place on the sky follows once it is loaded. */
  focusOnGalaxy(galaxy: Galaxy): Focus {
    const focus = this.galaxyFocus(this.galaxies.properName(galaxy) ?? 'a galaxy', this.universe, galaxy.position);
    this.remember(focus, { kind: 'galaxy', galaxy });
    void nameLater(this.galaxies.nameOf(galaxy), (name) => (focus.name = name));
    return focus;
  }

  /** A cluster or a small group of galaxies, to look at from outside. */
  focusOnCluster(cluster: GalaxyMark): Focus {
    const { name, position } = cluster;
    return this.remember(this.galaxyFocus(isCluster(name) ? `the ${name}` : name, this.universe, position), { kind: 'cluster', cluster });
  }

  /** The way to look at a place among the galaxies from so that it looks as it does from here. Along the root frame's axes. */
  sideFacingUs(position: Vector3): Vector3 {
    return this.sunInUniverse().sub(position).normalize();
  }

  /** In megaparsecs. */
  sunInUniverse(): Vector3 {
    return this.tree.transformPoint(this.milkyWay, this.universe, SUN_IN_GALAXY);
  }

  /** What shines on the things in a frame: the Sun, or the star that is near. */
  lightOf(frame: Frame): Frame {
    return this.star && frame.isWithin(this.star.frame) ? this.star.frame : this.system;
  }

  /** The same as `litSide` for a planet of another star, which may not be there yet. */
  litSideOf(place: Place & { kind: 'exoplanet' }): Vector3 {
    const orbit = this.orbitOf(place);
    return this.fromGalaxy(orbit.at(this.date).normalize().negate().applyAxisAngle(orbit.pole, LIT_ANGLE));
  }

  /** A way to look at all planets of a star from that shows their paths. Along the root frame's axes. */
  abovePlanets(star: StarRef, system: PlanetSystem): Vector3 {
    const { pole } = this.orbitOf({ star, system, planet: system.planets[0]! });
    const side = new Vector3(0, 0, 1).cross(pole);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    return this.fromGalaxy(side.normalize().multiplyScalar(0.8).addScaledVector(pole, 0.6));
  }

  /** A way to look at a body from, a little to one side of the Sun so that shadows show its shape. Along the root frame's axes. */
  litSide(body: Body): Vector3 {
    const { root } = this.tree;
    const north = new Vector3(0, 0, 1).applyQuaternion(this.tree.rotation(this.system, root));
    return this.tree
      .transformPoint(this.system, body.frame, new Vector3())
      .applyQuaternion(this.tree.rotation(body.frame, root))
      .normalize()
      .applyAxisAngle(north, LIT_ANGLE);
  }

  /** A way to look at the Milky Way from that shows its spiral shape. Along the root frame's axes. */
  aboveMilkyWay(): Vector3 {
    return this.fromGalaxy(new Vector3(-0.6, -0.5, 0.7));
  }

  /** A way to look at the Solar System from that shows how flat it is. Along the root frame's axes. */
  aboveSolarSystem(): Vector3 {
    return new Vector3(0.35, -0.82, 0.46).applyQuaternion(this.tree.rotation(this.system, this.tree.root));
  }

  /** A way to look at the Earth from straight above a place. Along the root frame's axes. */
  aboveEarth(site: Site): Vector3 {
    return surfaceNormal(site).applyQuaternion(this.tree.rotation(this.earthFrame, this.tree.root));
  }

  /** A way to look past a body at something far beyond, in a direction in galactic axes, which then stands a little above it. */
  lookingPast(direction: Vector3): Vector3 {
    const towards = this.fromGalaxy(direction);
    const north = new Vector3(0, 0, 1).applyQuaternion(this.tree.rotation(this.system, this.tree.root));
    return towards.applyAxisAngle(new Vector3().crossVectors(towards, north).normalize(), -ABOVE_ANGLE).negate();
  }

  /** Turns a direction in galactic axes into the root frame's. */
  fromGalaxy(direction: Vector3): Vector3 {
    return direction.clone().applyQuaternion(this.tree.rotation(this.milkyWay, this.tree.root));
  }

  /** A real star as something to turn and zoom around. Its catalogue number follows once it is loaded. */
  focusOnStar(star: StarRef): Focus {
    const { radiusMetres } = this.stars.facts(star);
    const anchor = { frame: this.milkyWay, position: this.stars.position(star) };
    const focus = bodyFocus(this.tree, this.stars.properName(star) ?? 'a star', anchor, radiusMetres * 1.3);
    // It may have got a proper name from its planets in the meantime.
    void nameLater(this.stars.nameOf(star), (name) => (focus.name = this.stars.properName(star) ?? name));
    return this.remember(focus, { kind: 'star', star });
  }

  /** A planet of another star. */
  focusOnExoplanet(star: StarRef, system: PlanetSystem, planet: Exoplanet): Focus {
    this.stars.callIt(star, hostName(system));
    const place = { kind: 'exoplanet' as const, star, system, planet };
    const focus = bodyFocus(this.tree, planet.title, this.whereIs(place), planet.radiusMetres * 1.3);
    // Its path lies flat until well outside the system.
    const axes = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), this.orbitOf(place).pole);
    focus.horizons.unshift({ frame: this.milkyWay, axes, from: -Infinity, to: 15 });
    return this.remember(focus, place);
  }

  /** In its own frame if its star is near, and else worked out from where the star is. */
  private whereIs(place: { star: StarRef; system: PlanetSystem; planet: Exoplanet }): Focus['anchor'] {
    const near = this.farPlanets.find(({ exoplanet }) => exoplanet === place.planet);
    if (near) return { frame: near.frame, position: new Vector3() };
    const position = this.orbitOf(place).at(this.date).multiplyScalar(AU / PARSEC);
    return { frame: this.milkyWay, position: position.add(this.stars.position(place.star)) };
  }

  private orbitOf({ star, system, planet }: { star: StarRef; system: PlanetSystem; planet: Exoplanet }): PlanetOrbit {
    return new PlanetOrbit(system, planet, this.stars.fromSun(star).normalize().negate());
  }

  /** A place on Earth as something to turn and zoom around. */
  focusOn(spot: Spot, title?: string): Focus {
    return this.focusOnSpot(spot, title ?? (spot.name || (spot.kind === 'building' ? 'a building' : 'a spot on Earth')));
  }

  focusOnSpot(spot: Pick<Spot, 'position' | 'axes' | 'onWall' | 'lowestPitch'>, title: string): Focus {
    const { position, axes, onWall, lowestPitch } = spot;
    const focus = {
      ...placeFocus(this.tree, title, { frame: this.earthFrame, position }, axes, EARTH_RADIUS),
      lowestPitch,
      // Up close, stay on the outside of the wall.
      ...(onWall && { minLog: 0, front: { halfWidth: 0.8, fullBelow: 1, freeAbove: 2 } }),
    };
    return this.remember(focus, { kind: 'spot', spot, title });
  }

  /**
   * A spot on Earth exactly where it was before, for a view from `angle`. The ground and
   * buildings around it may not have loaded yet, so what is in the way is worked out later,
   * and never pushes the camera away from that angle: only from others.
   */
  focusOnPlaced(placed: PlacedSpot, title: string, angle: Angle | null): Focus {
    let limit: Spot['lowestPitch'] | null = null;
    const lowestPitch = (yaw: number, log: number) => {
      if (!limit && this.earth.knows(placed)) limit = this.earth.spotFrom(placed).lowestPitch;
      const lowest = limit?.(yaw, log) ?? 0;
      return angle ? Math.min(lowest, angle.pitch + 2 * (Math.abs(yaw - angle.yaw) + Math.abs(log - angle.logDistance))) : lowest;
    };
    return this.focusOnSpot({ ...this.earth.spotFrom(placed), lowestPitch }, title);
  }

  private galaxyFocus(name: string, frame: Frame, position: Vector3): Focus {
    return bodyFocus(this.tree, name, { frame, position }, 1e18);
  }

  /** Things worth labelling from here. */
  landmarks(): Landmark[] {
    const marks: Landmark[] = this.bodies.map(({ name, frame, radiusMetres, around }) => ({ name, frame, radiusMetres, around }));
    marks.push({ name: 'Milky Way', frame: this.milkyWay, radiusMetres: GALAXY_RADIUS, around: null, galaxy: true });
    for (const near of [this.star, this.companion, ...this.farPlanets]) if (near) marks.push({ name: near.name, frame: near.frame, radiusMetres: near.radiusMetres, around: near.around, crowded: near !== this.star });
    if (this.otherGalaxy) {
      const { galaxy, frame } = this.otherGalaxy;
      marks.push({ name: frame.name, frame, radiusMetres: (galaxy.diameter / 2) * PARSEC, around: null, galaxy: true });
    }
    return marks;
  }

  /** Whether the sky over Earth outshines the stars where the camera is. */
  isDay(pose: CameraPose): boolean {
    return this.earth.hidesStars(this.onEarth(pose));
  }

  /** Whether something in space can be seen in the sky by day. If it is always day, the Sun is not in its real place. */
  showsByDay(name: string): boolean {
    return this.earth.light === 'sun' && (name === 'Sun' || name === 'Moon');
  }

  /** The place on Earth that a view is of: what it turns around, if it does, or else what is below the camera. Null in space. */
  siteOf(focus: Focus, pose: CameraPose, orbiting: boolean): Site | null {
    if (this.ringsFrom(pose) > WHOLE_EARTH) return null;
    const place = this.placeOf(focus);
    return locate(orbiting && place.kind === 'spot' ? place.spot.position : this.onEarth(pose));
  }

  /** What light there is near the ground where the camera is. */
  lightAt(pose: CameraPose): Daylight {
    return this.earth.lightAt(this.onEarth(pose));
  }

  /** Whether the camera is low over the night side of a planet or the Moon, but not Earth. */
  nightBelow(pose: CameraPose): boolean {
    return this.bodiesNear(pose.frame).some((body) => {
      if (!body.planet?.solid) return false;
      const at = this.tree.transformPoint(pose.frame, body.frame, pose.position);
      if (heightOver(body, at) > NEAR_GROUND * body.radiusMetres) return false;
      return at.dot(this.tree.transformPoint(this.system, body.frame, new Vector3())) < 0;
    });
  }

  /** How far away the rings around Earth are seen from. Beside another star they would only be in the way. */
  ringsFrom(pose: CameraPose): number {
    return this.star && pose.frame.isWithin(this.star.frame) ? Infinity : this.heightOverEarth(pose);
  }

  /** Whether a planet or star blocks the view of a frame's origin. */
  hidden(pose: CameraPose, target: Frame): boolean {
    return this.blocker(pose, target)(target, new Vector3());
  }

  /** Tells whether a planet or star, other than `except`, or a building, blocks the view of points in space from here. */
  blocker(pose: CameraPose, except?: Frame): (frame: Frame, point: Vector3) => boolean {
    const bodies = this.bodiesNear(pose.frame)
      .filter(({ frame }) => frame !== except)
      .map(({ frame, radiusMetres, relief }) => {
        const camera = this.tree.transformPoint(pose.frame, frame, pose.position);
        // Slightly small, so that standing on low ground does not count as being inside the planet.
        const ground = frame === this.earthFrame ? POLE_RADIUS - 500 : relief ? radiusMetres + Math.min(0, relief.at(camera)) - Math.min(500, 0.02 * radiusMetres) : radiusMetres;
        return { frame, camera, radius: ground / frame.metresPerUnit };
      })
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
    // The satellites of the Milky Way are within its frame, so they come first.
    if (this.otherGalaxy && frame.isWithin(this.otherGalaxy.frame)) return this.otherGalaxy.frame;
    return frame.isWithin(this.milkyWay) ? this.milkyWay : null;
  }

  /** Whether the camera is so deep in the Milky Way that only its stars are shown, and no other galaxies. */
  amongRealStars(pose: CameraPose): boolean {
    return pose.frame.isWithin(this.milkyWay) && this.metresTo(pose, this.milkyWay) < AMONG_STARS * PARSEC;
  }

  /**
   * From 0 to 1, how clearly to show the other galaxies: not at all among the real
   * stars, where they would pass for stars themselves.
   */
  galaxiesShown(pose: CameraPose): number {
    let shown = 1;
    if (pose.frame.isWithin(this.milkyWay)) shown = this.amongRealStars(pose) ? 0 : smoothstep((Math.log10(this.metresTo(pose, this.milkyWay)) - 20.6) / 1.05);
    const other = this.otherGalaxy;
    if (!other || this.galaxyAround(pose.frame) !== other.frame) return shown;
    const radii = this.metresTo(pose, other.frame) / ((other.galaxy.diameter / 2) * PARSEC);
    return shown * (THROUGH_STARS + (1 - THROUGH_STARS) * smoothstep((radii - 0.8) / 3));
  }

  /** From 0 to 1, how far the stars of the galaxy being approached have taken over from its dot. */
  otherGalaxyShown(pose: CameraPose): number {
    if (!this.otherGalaxy) return 0;
    const { galaxy, frame } = this.otherGalaxy;
    const width = (galaxy.diameter * PARSEC) / this.metresTo(pose, frame);
    return smoothstep((width - GALAXY_NEAR) / (GALAXY_CLEAR - GALAXY_NEAR));
  }

  bodiesNear(frame: Frame): Body[] {
    const bodies = this.galaxyAround(frame) === this.milkyWay ? [...this.bodies] : [];
    if (this.star && frame.isWithin(this.star.frame.parent!)) bodies.push(this.star, ...(this.companion ? [this.companion] : []), ...this.farPlanets);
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
      return { star: star && { id: idOf(star), distance: starDistance }, safe: distance, real: star, index: -1 };
    }
    const { index, distance } = this.otherGalaxy!.stars.nearest(at);
    return { star: { id: `${galaxy.id}-star-${index}`, distance }, safe: distance, real: null, index };
  }

  /** Gives the galaxy that is being visited, or else the one that looks largest, a frame and stars of its own. */
  private prepareGalaxy(pose: CameraPose, focus: Focus | null): boolean {
    const current = this.otherGalaxy;
    if (this.amongRealStars(pose)) {
      if (current) this.dropGalaxy();
      return current !== null;
    }
    const at = this.tree.transformPoint(pose.frame, this.universe, pose.position);
    const width = ({ diameter, position }: Galaxy) => (diameter * PARSEC) / MEGAPARSEC / position.distanceTo(at);
    const place = focus && this.places.get(focus);
    const visited = place?.kind === 'galaxy' || place?.kind === 'imagined star' ? place.galaxy : null;
    let next = visited && width(visited) > GALAXY_NEAR ? visited : null;
    // Once inside one, only going to another on purpose leads out of it before leaving.
    if (!next && !(current && pose.frame.isWithin(current.frame))) next = this.galaxies.largest(at, GALAXY_NEAR);
    if (current) {
      const other = next !== null && next.id !== current.galaxy.id;
      const replaced = other && (next === visited || width(next!) > CLEARLY_LARGER * width(current.galaxy));
      if (width(current.galaxy) > GALAXY_FAR && !replaced) return false;
      this.dropGalaxy();
    }
    if (next) this.addGalaxy(next);
    return next !== null || current !== null;
  }

  private addGalaxy(galaxy: Galaxy): void {
    const random = seededRandom(galaxy.ref.index);
    const radius = (galaxy.diameter / 2) * PARSEC;
    const fromMilkyWay = galaxy.position.length() * MEGAPARSEC;
    const parent = fromMilkyWay < this.milkyWay.spec.exitMetres ? this.milkyWay : this.universe;
    // The satellites of the Milky Way lie within its frame, and theirs have to stay clear of its stars.
    const enter = parent === this.milkyWay ? Math.min(10 * radius, fromMilkyWay / 2) : Math.min(10 * radius, Math.max(5 * radius, 0.2 * MEGAPARSEC));
    const spec = {
      ...this.milkyWay.spec,
      id: galaxy.id,
      name: this.galaxies.properName(galaxy) ?? 'A galaxy',
      parent: parent.id,
      originInParent: this.tree.transformPoint(this.universe, parent, galaxy.position),
      orientationInParent: this.tree.rotation(this.universe, parent).multiply(randomTurnAbout(galaxy.axis, random)),
      contentRadiusMetres: 1.05 * radius,
      enterMetres: enter,
      exitMetres: 1.6 * enter,
    };
    const frame = this.tree.add(spec);
    void nameLater(this.galaxies.nameOf(galaxy), (name) => (spec.name = name));
    const { positions, colors } = this.shapes[galaxy.plain ? 'round' : galaxy.diameter < DWARF ? 'patchy' : 'spiral'];
    const stars = this.starField({ positions: positions.map((part) => (part * galaxy.diameter) / 2), colors });
    stars.points.material.color.copy(galaxyTint(galaxy));
    this.otherGalaxy = { galaxy, frame, stars, addedAt: this.milkyWayTurned };
    this.onAdd({ galaxy: this.otherGalaxy });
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
    const visited = galaxy === this.milkyWay && this.orbited?.kind === 'exoplanet' ? this.orbited : null;
    const { star: found, real, index } = (visited && this.starOf(visited.star, at)) ?? this.starsNear(galaxy, at);
    const current = this.star;
    if (current) {
      const away = current.frame.originInParent.distanceTo(at);
      // Of two stars close together, the camera has to be clearly nearer to the other before it takes over.
      const replaced = found !== null && found.id !== current.id && (visited !== null || found.distance < Math.min(STAR_NEAR, away / 2));
      if (away > STAR_FAR || replaced) this.dropStar();
    }
    if (this.star || !found || found.distance > STAR_NEAR) return current !== this.star;

    const facts = real && this.stars.facts(real);
    const radius = facts ? facts.radiusMetres : inventedRadius(index);
    const color = facts ? starColor(facts.kelvin) : new Color(0xffe0b8);
    const name = real ? (this.stars.properName(real) ?? 'A star') : 'An imagined star';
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
    const place: Place = real ? { kind: 'star', star: real } : { kind: 'imagined star', galaxy: this.otherGalaxy!.galaxy, index };
    const kelvin = facts?.kelvin ?? 5000;
    const random = seededRandom([...found.id].reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) | 0, 7));
    const sight = this.tree.transformPoint(this.system, frame, new Vector3()).normalize();
    const { kmPerSecond = null, tilt = null, traits = {}, spectrum = null } = facts ?? {};
    const nature = natureOf(kelvin, radius, { kmPerSecond, tilt, traits, studied: spectrum !== null }, sight, random);
    const star = { id: found.id, name, title: name, frame, radiusMetres: radius, color: color.getHex(), kelvin, nature, eyeHeight: null, around: null, place };
    if (real) void nameLater(this.stars.nameOf(real), (full) => (star.name = star.title = spec.name = this.stars.properName(real) ?? full));
    this.star = star;
    this.companion = traits.pair ? addCompanion(this.tree, star, traits.pair, sight, this.date, random) : null;
    this.onAdd({ star, companion: this.companion });
    if (visited) this.addPlanets(star, visited.star, visited.system);
    else if (real) void this.lookForPlanets(star, real);
    return true;
  }

  /** A star that is being visited, if it is near enough. */
  private starOf(star: StarRef, at: Vector3): ReturnType<PlaceholderWorld['starsNear']> | null {
    const distance = this.stars.position(star).distanceTo(at);
    return distance < STAR_NEAR ? { star: { id: idOf(star), distance }, safe: distance, real: star, index: -1 } : null;
  }

  private async lookForPlanets(star: NearBody, ref: StarRef): Promise<void> {
    const { exoplanets } = this;
    if (!exoplanets) return;
    try {
      const [number] = await Promise.all([this.stars.numberOf(ref), exoplanets.load()]);
      const system = exoplanets.of(number);
      // The camera may have moved on.
      if (system && this.star === star && this.farPlanets.length === 0) this.addPlanets(star, ref, system);
    } catch (error) {
      console.warn('No planets', error);
    }
  }

  private addPlanets(star: NearBody, ref: StarRef, system: PlanetSystem): void {
    this.stars.callIt(ref, hostName(system));
    star.name = star.title = star.frame.spec.name = this.stars.properName(ref)!;
    if (this.focus && this.orbited?.kind === 'star' && star.id === idOf(this.orbited.star)) this.focus.name = star.name;
    this.farPlanets = addFarPlanets(this.tree, star, ref, system, this.stars.fromSun(ref).normalize().negate(), this.date);
    this.onAdd({ star, planets: this.farPlanets });
  }

  private dropStar(): void {
    const { frame } = this.star!;
    for (const near of [...this.farPlanets, ...(this.companion ? [this.companion] : [])]) this.onRemove(near.frame);
    this.farPlanets = [];
    this.companion = null;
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

  /** Whether the homestead and its things are there, and near enough to matter. */
  inGarden(pose: CameraPose): boolean {
    const { garden } = this;
    return garden !== null && garden.wanted && garden.placed && pose.frame.isWithin(this.earthFrame) && garden.locate(pose).length() < SEEN_FROM;
  }

  /** Whether no building stands between the camera and a point near it, in a frame on Earth. */
  canSee(pose: CameraPose, frame: Frame, point: Vector3): boolean {
    return this.earth.seesThing(this.onEarth(pose), this.tree.transformPoint(frame, this.earthFrame, point));
  }

  private get orbitsThing(): boolean {
    return this.orbited?.kind === 'thing';
  }

  private isNearEarth(pose: CameraPose, body: Body): boolean {
    return body.frame === this.earthFrame && pose.frame.isWithin(this.earthFrame);
  }

  /** Metres above the ground or roof below, on Earth. */
  heightOverEarth(pose: CameraPose): number {
    return this.earth.below(this.onEarth(pose)).altitude;
  }
}

/** What people bump into at the homestead has the same outlines as the things there, to about so many metres. The things come first. */
const SAME_PLACE = 0.15;

const aimOf = ({ thing, atom, part = null }: Place & { kind: 'thing' }) => ({ thing, atom, part });

/** Metres above the ground of a body other than Earth, straight down from a point in its frame. */
function heightOver({ frame, radiusMetres, relief }: Body, at: Vector3): number {
  return at.length() * frame.metresPerUnit - radiusMetres - (relief?.at(at) ?? 0);
}

/** Just above the ground of a planet or the Moon, in its own frame. */
function groundPoint({ frame, radiusMetres, relief }: Body, up: Vector3): Vector3 {
  return up.clone().multiplyScalar((radiusMetres + (relief?.at(up) ?? 0) + SPOT_HEIGHT) / frame.metresPerUnit);
}

/** How far down to look at a place on the ground for no slope to be in the way. */
function slopesAround(relief: Relief, up: Vector3, axes: Quaternion, radius: number): (yaw: number, log: number) => number {
  const height = relief.at(up);
  const at = new Vector3();
  return lookout(axes, (direction, reach) => relief.at(at.copy(up).multiplyScalar(radius).addScaledVector(direction, reach)) - height - reach ** 2 / (2 * radius));
}

const idOf = ({ key, index }: StarRef) => `star-${key}-${index}`;

/** Whether it is one of the great clusters, with hundreds of galaxies, rather than a group of a few. */
export const isCluster = (name: string): boolean => name.endsWith('Cluster');

/** Names come from files that are only loaded when they are needed. */
async function nameLater(name: Promise<string>, apply: (name: string) => void): Promise<void> {
  try {
    apply(await name);
  } catch (error) {
    console.warn('A name did not load', error);
  }
}

/** Metres along a line of sight to the rings of Saturn, in its own frame, or Infinity if it misses them. */
function reachOfRings(from: Vector3, direction: Vector3): number {
  const reach = -from.z / direction.z;
  const radius = from.clone().addScaledVector(direction, reach).length();
  return reach > 0 && radius > SATURN_RINGS.inner && radius < SATURN_RINGS.outer ? reach : Infinity;
}

/** The point drawn closest to a place on the screen, if one is close enough to click. */
/** A turn round the z axis, counted in whole turns. */
function aboutZ(turns: number): Quaternion {
  return new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (turns % 1) * 2 * Math.PI);
}

function nearestOnScreen(field: PointField, camera: CameraPose, viewport: Viewport, x: number, y: number): number | null {
  const scale = pixelsPerRadian(viewport);
  const toView = camera.orientation.clone().conjugate();
  const at = new Vector3();
  let best = PICK_PIXELS;
  let index: number | null = null;
  for (let i = 0; i < field.count; i++) {
    field.position(i, at).sub(camera.position).applyQuaternion(toView);
    if (at.z >= 0) continue;
    const gap = Math.hypot(middleOf(viewport).x - (at.x / at.z) * scale - x, middleOf(viewport).y + (at.y / at.z) * scale - y);
    if (gap < best) {
      best = gap;
      index = i;
    }
  }
  return index;
}

/** Between about half and twice the Sun's size, always the same for the same star. */
export function inventedRadius(index: number): number {
  return SUN_RADIUS * (0.5 + 1.5 * seededRandom(index + 1)());
}

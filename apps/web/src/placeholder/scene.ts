import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineLoop, Vector3 } from 'three';
import { PARSEC, pixelsPerRadian, PointField, rebase, smoothstep, type CameraPose, type Frame, type LayeredRenderer } from '@universe/engine';
import { AROUND_SUN, Aurora, Background, CosmicWeb, EarthPast, FALL_BEGAN, FIRST_SOLIDS, Globe, MilkyWayPast, PLANETS, Rings, SolarBirth, StarBall, sunNature, YEAR, type Ephemeris, type RequestQueue, type StarNature } from '@universe/layers';
import type { History } from '../history';
import { BACKGROUND_URL, EARTH_PAST_SOURCE, PLANET_MAPS, SATURN_RINGS, WEB_SOURCE } from '../sources';
import { STORIES } from '../stories';
import type { Subject } from '../subjects';
import { CloseUpScenes } from './closeUpScenes';
import { seededRandom } from './clouds';
import { FarPlanetScene, nearestLine } from './farPlanets';
import { addScaleRings, ringOpacity, type ScaleRing } from './rings';
import { GALAXY_RADIUS, type Body, type PlaceholderWorld } from './world';

const ORBIT_POINTS = 1024;
/** The path of a planet is worked out again after this many years, or a quarter of its own year if that is longer. */
const ORBIT_LASTS_YEARS = 2;
/** By day, stars start loading at this many metres, well before the sky is thin enough to see them. */
const STARS_FROM = 2000;
/** Below this many pixels across, the Milky Way is marked with a dot so that it can still be found. */
const MARK_BELOW = 14;
/** Of its surface. */
const SUN_KELVIN = 5772;
/** Seconds that the faces of the stars have been changing for at the start. */
const STARS_AGE = 4e8;
/** How much of the light of one star that falls on another warms it, for the middle of its face. */
const WARMS = 0.5;
/** How many layers of dots, on average, to draw a small galaxy with. More would make it a white blob. */
const DOT_LAYERS = 0.8;
/** How much of the oldest light still shows from among the galaxies. */
const BACKDROP = 0.3;
/** What our place is called before there is a Sun. */
export const OUR_PLACE = 'Where the Sun will be';
/** When the Sun formed, in seconds after the Big Bang, and when its cloud began to glow, in seconds after it began to fall together. */
const SUN_BORN = FALL_BEGAN + FIRST_SOLIDS;
const SUN_LIT = 100_000 * YEAR;
/** The dots of a galaxy, in pixels across. */
const DOT_SIZE = 1.5;

export interface PlaceholderScene {
  rings: ScaleRing[];
  /** Where matter was at any time since the Big Bang. */
  readonly web: CosmicWeb;
  /** Pieces of ground on the ancient Earth, seen from close by. */
  readonly closeUps: CloseUpScenes;
  /** Fetches what the history of the Earth is made of. Returns whether that failed. */
  loadEarthPast(): Promise<boolean>;
  /** Where something of the history that is open is at its moment, in the frame of that history. Null if it is not there. */
  whereInPast(name: string): Vector3 | null;
  /** Where light on the ancient Earth is to come from, along the camera's axes. */
  lightPast(light: Vector3): void;
  /** What has a name at the moment that the history of our galaxy, the Solar System or the Earth shows. */
  pastNames(): { name: string; frame: Frame; position: Vector3 }[];
  /** Whether pictures of the planets or the sky are still on their way. */
  readonly busy: boolean;
  /** Adjust anything that depends on the moment being shown. Call after moving the planets. */
  setTime(): void;
  /** Adjust anything that depends on which way the Milky Way is turned. */
  setTurn(): void;
  /** Whether the Earth is going round the Sun just now. Circles around it would swing along. */
  circling: boolean;
  /** Lets seconds go by on the faces of the stars. */
  advance(seconds: number): void;
  /** Adjust anything that depends on where the camera is. */
  update(pose: CameraPose): void;
  /** The path of a planet that runs through a place on the screen, if one does. */
  pathAt(pose: CameraPose, x: number, y: number): Subject | null;
  /** Call after drawing, to start loading what was found missing. */
  flush(): void;
  /** Get ready in the background for what comes into view later. */
  prepare(): Promise<void>;
}

export interface SceneOptions {
  world: PlaceholderWorld;
  renderer: LayeredRenderer;
  ephemeris: Ephemeris;
  /** Fetches everything about the planets. */
  queue: RequestQueue;
  pointScale: number;
  history: History;
  /** Whether to do with less, as on a phone. */
  sparing: boolean;
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void;
}

/** Draws everything. All of it is measured, except the far side of the Milky Way and the insides of other galaxies. */
export function buildPlaceholderScene({ world, renderer, ephemeris, queue, pointScale, history, sparing, onChange }: SceneOptions): PlaceholderScene {
  const { tree } = world;
  const root = (id: string) => renderer.rootOf(tree.get(id));
  queue.onDone = onChange;

  const background = new Background(BACKGROUND_URL, onChange);
  const home = new PointField([0, 0, 0], [1, 0.93, 0.8], { size: 4 * pointScale, opacity: 1 });
  const web = new CosmicWeb(WEB_SOURCE, tree.transformPoint(tree.get('system'), tree.get('universe'), new Vector3()), sparing);
  web.onChange = onChange;
  root('universe').add(background.mesh, web.mesh, world.galaxies.group, home.points);
  /** How clearly the other galaxies show, from 0 to 1. */
  let distant = 1;
  /** And how solid the dots of the picture of our own are. */
  let solidity = 0;
  renderer.onBeforeRender(tree.get('universe'), (view) => {
    home.follow(view.local.position);
    const moment = history.shows('universe') > 0 ? history.moment : null;
    web.update(view, renderer.gl, moment, history.shown);
    // None can be seen through fog, and none were there.
    const past = moment ? { ...history.galaxies, moves: web.movesAt(moment.grown) } : history.shows('galaxy') > 0 ? { ...history.galaxies, moves: null } : null;
    // Those around ours would take the eye off how it forms.
    world.galaxies.update(view, moment ? distant * (1 - history.shown * moment.fog) : distant * (1 - 0.8 * history.shows('galaxy')), past);
  });

  /** Both take a moment to make, so they wait until somebody asks for them. */
  let milkyWayPast: MilkyWayPast | null = null;
  let birth: SolarBirth | null = null;
  let earthPast: EarthPast | null = null;
  const { system: solar, earth: ours } = STORIES;
  root('galaxy').add(world.spiral.points, world.stars.group);
  renderer.onBeforeRender(tree.get('galaxy'), (view) => {
    const past = history.shows('galaxy');
    if (past > 0) milkyWay();
    milkyWayPast?.update(view, history.cosmicAge, past, solidity);
    world.spiral.follow(view.local.position);
    // The real stars only stand where they are today.
    if (past > 0.5) return world.stars.hide();
    world.stars.figures.material.visible = history.shows('system') < 0.5 && history.shows('earth') < 0.5;
    const height = world.heightOverEarth(view.pose);
    const hidden = world.isDay(view.pose);
    // From the street by day there is no hurry to load them.
    if (hidden && height < STARS_FROM) world.stars.hide();
    else world.stars.update(view, hidden);
  });

  const orbits = new LineBasicMaterial({ color: 0x8a7bd1, transparent: true, depthWrite: false });
  const markers = planetMarkers(world, pointScale);
  const paths = ['Earth', ...AROUND_SUN.map(({ name }) => name)].map((name) => ({
    name,
    line: new LineLoop(orbitLine(ephemeris, name), orbits),
    drawnAt: ephemeris.date.getTime(),
    lasts: Math.max(ORBIT_LASTS_YEARS * 365, ephemeris.yearOf(name) / 4) * 86_400_000,
  }));
  root('system').add(...paths.map(({ line }) => line), markers.points);
  renderer.onBeforeRender(tree.get('system'), (view) => {
    const past = history.shows('system');
    if (past > 0) solarBirth();
    birth?.update(view, history.age, past);
    markers.points.visible = past < 0.5;
    stars.get(tree.get('system'))!.group.visible = past < 0.5;
  });

  const milkyWay = () => {
    if (milkyWayPast) return milkyWayPast;
    milkyWayPast = new MilkyWayPast({ picture: world.galaxyPicture, sun: tree.transformPoint(tree.get('system'), tree.get('galaxy'), new Vector3()), random: seededRandom(1228), pointScale, sparing });
    root('galaxy').add(milkyWayPast.group);
    return milkyWayPast;
  };
  const solarBirth = () => {
    if (birth) return birth;
    birth = new SolarBirth({ paths: ephemeris, random: seededRandom(4567), pointScale, sparing, shareOf: solar.shareOf });
    root('system').add(birth.group);
    return birth;
  };
  const ancientEarth = () => {
    if (earthPast) return earthPast;
    earthPast = new EarthPast({ source: EARTH_PAST_SOURCE, random: seededRandom(66), pointScale, sparing, shareOf: (ago) => ours.shareOf(ours.last - ago * 1e6 * YEAR) });
    earthPast.onChange = onChange;
    root('planet').add(earthPast.group);
    return earthPast;
  };

  const placeInEarthPast = (name: string) => ancientEarth().whereIs(name, history.million, tree.transformPoint(tree.get('moon'), tree.get('planet'), new Vector3()));
  const closeUps = new CloseUpScenes({ tree, renderer, history, grains: () => ancientEarth().grains, sparing, placeOf: placeInEarthPast, onChange });

  /** The Sun, and the other star that is near. */
  const stars = new Map<Frame, StarBall>();
  // Long enough for spots to have come up.
  let age = STARS_AGE;
  const addStar = ({ frame, radiusMetres }: Body, kelvin: number, nature: StarNature, other?: Body & { kelvin: number }) => {
    const star = new StarBall({ radiusMetres, metresPerUnit: frame.metresPerUnit, kelvin, nature });
    stars.set(frame, star);
    renderer.rootOf(frame).add(star.group);
    renderer.onBeforeRender(frame, (view) => {
      if (other) {
        const towards = tree.transformPoint(other.frame, frame, new Vector3());
        const metres = towards.length() * frame.metresPerUnit;
        star.shine = { towards: towards.normalize(), strength: WARMS * (other.kelvin / kelvin) ** 4 * (other.radiusMetres / metres) ** 2 };
      }
      star.update(view, age, ephemeris.date.getTime() / 86_400_000, pointScale);
    });
  };

  for (const body of world.bodies) {
    const { frame, planet, relief } = body;
    if (body.name === 'Earth') {
      const aurora = new Aurora();
      renderer.rootOf(frame).add(world.earth.group, aurora.mesh);
      renderer.onBeforeRender(frame, (view) => {
        const past = history.shows('earth');
        earthPast?.update(view, history.million, past, tree.transformPoint(tree.get('moon'), frame, new Vector3()));
        world.earth.update(view);
        aurora.update(tree.transformPoint(tree.get('system'), frame, new Vector3()).normalize(), view.local.position.length() - body.radiusMetres, age);
        // What is there today goes once all of it is covered.
        world.earth.group.visible = past < 1;
        if (past === 1) aurora.mesh.visible = false;
      });
    } else if (planet) {
      const globe = new Globe({ name: planet.name, radius: planet.radiusMetres, flattening: planet.flattening, color: planet.color, map: PLANET_MAPS[planet.name]!, queue, relief });
      renderer.rootOf(frame).add(globe.group);
      renderer.onBeforeRender(frame, (view) => {
        globe.update(view);
        // The history of the Earth has a Moon of its own, which ends up at the same place.
        if (planet.name === 'Moon') globe.group.visible = history.shows('earth') < 0.5;
      });
    } else {
      addStar(body, SUN_KELVIN, sunNature(new Vector3(0, 0, 1).applyQuaternion(ephemeris.planet('Sun').axes)));
    }
  }

  const saturn = tree.get('saturn');
  const rings = new Rings({ ...SATURN_RINGS, planetRadius: PLANETS.find(({ name }) => name === 'Saturn')!.radiusMetres, queue });
  renderer.rootOf(saturn).add(rings.mesh);
  renderer.onBeforeRender(saturn, () => rings.update(tree.transformPoint(tree.get('system'), saturn, new Vector3()).normalize()));

  /** The planets of the star that is near. */
  let far: FarPlanetScene | null = null;
  world.onAdd = (item) => {
    if ('planets' in item) {
      far = new FarPlanetScene({ ...item, tree, renderer, queue, pointScale });
      onChange();
      return;
    }
    if ('star' in item) {
      const { star, companion } = item;
      addStar(star, star.kelvin, star.nature, companion ?? undefined);
      if (companion) addStar(companion, companion.kelvin, companion.nature, star);
      return;
    }
    const { frame, stars } = item.galaxy;
    renderer.rootOf(frame).add(stars.points);
    renderer.onBeforeRender(frame, ({ local }) => stars.follow(local.position));
  };
  world.onRemove = (frame) => {
    if (frame === far?.star) {
      far.dispose();
      far = null;
    }
    stars.get(frame)?.dispose();
    stars.delete(frame);
    renderer.release(frame);
  };

  const { rings: scale, followEarth } = addScaleRings(tree, renderer);
  /** The oldest light comes from all around us. */
  const backToUs = () => background.mesh.position.copy(tree.transformPoint(tree.get('system'), tree.get('universe'), new Vector3()));
  /** How solid to draw a galaxy of dots, for its size on the screen. */
  const solid = (field: PointField, radiusMetres: number, metres: number) => {
    const across = (2 * radiusMetres * pixelsPerRadian(renderer.view)) / metres;
    return Math.min(0.75, (DOT_LAYERS * 0.5 * across ** 2) / (field.count * DOT_SIZE ** 2));
  };

  backToUs();

  return {
    rings: scale,
    web,
    closeUps,
    async loadEarthPast() {
      const past = ancientEarth();
      await past.load();
      return past.failed;
    },
    whereInPast(name) {
      const { story } = history;
      if (story.name === 'galaxy') return milkyWay().whereIs(name, history.cosmicAge);
      if (story.name === 'system') return solarBirth().whereIs(name, history.age);
      if (story.name === 'earth') return placeInEarthPast(name);
      const cluster = world.galaxies.clusters.find((cluster) => cluster.name === name);
      return cluster?.position.clone() ?? null;
    },
    lightPast(light) {
      earthPast?.light.copy(light);
    },
    pastNames() {
      if (history.shows('galaxy') > 0.5 && milkyWayPast) {
        const frame = tree.get('galaxy');
        const sun = { name: history.cosmicAge < SUN_BORN ? OUR_PLACE : 'Sun', position: milkyWayPast.sunAt(history.cosmicAge) };
        return [...milkyWayPast.places(history.cosmicAge), sun].map((place) => ({ ...place, frame }));
      }
      if (history.shows('system') > 0.5 && birth) {
        const frame = tree.get('system');
        const sun = history.age > SUN_LIT ? [{ name: 'Sun', position: new Vector3() }] : [];
        return [...birth.places(history.age), ...sun].map((place) => ({ ...place, frame }));
      }
      // On the ground, nobody can see them.
      if (closeUps.fills) return [];
      if (history.shows('earth') > 0.5 && earthPast) return earthPast.places().map((place) => ({ ...place, frame: tree.get('planet') }));
      return [];
    },
    get busy() {
      return queue.busy || background.busy || web.busy || earthPast?.busy === true || closeUps.busy;
    },
    setTime() {
      world.bodies.filter(isMarked).forEach(({ frame }, i) => markers.move(i, tree.transformPoint(frame, tree.get('system'), new Vector3())));
      followEarth();
      far?.setTime();
      birth?.setTime();
      backToUs();
      // The planets pull on each other, so their paths change slowly. One at a time, because it takes a few milliseconds.
      const now = ephemeris.date.getTime();
      const old = paths.find(({ drawnAt, lasts }) => Math.abs(now - drawnAt) > lasts);
      if (!old) return;
      old.line.geometry.dispose();
      old.line.geometry = orbitLine(ephemeris, old.name);
      old.drawnAt = now;
    },
    setTurn() {
      followEarth();
      backToUs();
    },
    circling: false,
    advance: (seconds) => void (age += seconds),
    update(pose) {
      const height = world.ringsFrom(pose);
      for (const ring of scale) {
        ring.material.opacity = this.circling && ring.frame.id === 'system' ? 0 : ringOpacity(ring.radiusMetres, height) * (1 - history.shown);
        ring.material.visible = ring.material.opacity > 0.01;
      }

      // Nothing in our galaxy was there for most of the time, and all of it is far too small to be seen.
      root('galaxy').visible = history.shows('universe') < 0.5;
      distant = world.galaxiesShown(pose);
      // It is the backdrop to everything, but too busy to look at anything small in front of.
      // It is as it looks from here and now, so in the history of the universe it only comes up at the end.
      const now = (1 - history.shows('universe') * (1 - smoothstep((history.share - 0.96) / 0.04))) * (1 - history.shows('galaxy'));
      background.shown = now * distant * (BACKDROP + (1 - BACKDROP) * smoothstep((Math.log10(world.metresTo(pose, tree.get('system'))) - 25.7) / 0.9));
      const milkyWay = tree.get('galaxy');
      const metres = world.metresTo(pose, milkyWay);
      const across = (2 * GALAXY_RADIUS * pixelsPerRadian(renderer.view)) / metres;
      home.points.material.opacity = 0.9 * distant * (1 - history.shows('universe') * history.moment.fog) * (1 - history.shows('galaxy')) * smoothstep((MARK_BELOW - across) / MARK_BELOW);
      home.points.material.visible = home.points.material.opacity > 0.01;

      // The picture of the Milky Way stays hidden until most of the real stars are behind you.
      const sun = world.metresTo(pose, tree.get('system'));
      const spiral = world.spiral.points.material;
      solidity = solid(world.spiral, GALAXY_RADIUS, metres) * smoothstep((Math.log10(sun / PARSEC) - 2.7) / 1.2);
      spiral.opacity = solidity * (1 - history.shows('galaxy'));
      spiral.visible = spiral.opacity > 1e-5;

      // Those around ours are not where they are today in its history, which brings its own.
      const other = world.otherGalaxy;
      const share = world.otherGalaxyShown(pose);
      world.galaxies.replaced = other && { ref: other.galaxy.ref, share };
      if (other) {
        const { material } = other.stars.points;
        material.opacity = (1 - history.shows('galaxy')) * share * solid(other.stars, (other.galaxy.diameter / 2) * PARSEC, world.metresTo(pose, other.frame));
        material.visible = material.opacity > 1e-5;
      }

      // Orbit lines are straight segments, so hide them before the corners show.
      const bodies = world.galaxyAround(pose.frame) === milkyWay ? world.bodies : [];
      const nearest = Math.min(Infinity, ...bodies.map((body) => world.metresTo(pose, body.frame) - body.radiusMetres));
      orbits.opacity = 0.7 * smoothstep((Math.log10(Math.max(nearest, 1)) - 9.3) / 0.8) * smoothstep(15 - Math.log10(sun)) * (1 - history.shows('system'));
      orbits.visible = orbits.opacity > 0.01;
      far?.update(pose);
    },
    pathAt(pose, x, y) {
      const near = far?.pathAt(pose, x, y);
      if (near) return { kind: 'path', name: near.planet.name, system: near.planet.place.system };
      if (!orbits.visible) return null;
      const found = nearestLine(rebase(tree, pose, tree.get('system')), renderer, paths.map(({ line }) => line), x, y);
      return found && { kind: 'path', name: paths[found.line]!.name };
    },
    flush: () => queue.flush(),
    prepare: () => renderer.precompile(tree.get('planet'), (scene) => world.earth.prepare(scene)),
  };
}

/** Moons are not: from where they are too small to see, their dots would lie on that of their planet. */
const isMarked = (body: Body) => body.planet?.kind !== 'moon';

/** Dots that keep the Sun and what goes round it visible when their discs are too small to see. */
function planetMarkers(world: PlaceholderWorld, pointScale: number): PointField {
  const system = world.tree.get('system');
  const positions: number[] = [];
  const colors: number[] = [];
  for (const { frame, color } of world.bodies.filter(isMarked)) {
    const at = world.tree.transformPoint(frame, system, new Vector3());
    const tint = new Color(color).offsetHSL(0, 0, 0.15);
    positions.push(at.x, at.y, at.z);
    colors.push(tint.r, tint.g, tint.b);
  }
  return new PointField(positions, colors, { size: 3 * pointScale, opacity: 1 });
}

/** One trip around the Sun, starting where the planet is now, so that the line runs through it exactly. */
function orbitLine(ephemeris: Ephemeris, name: string): BufferGeometry {
  const positions = new Float32Array(ephemeris.orbit(name, ORBIT_POINTS).flatMap((point) => point.toArray()));
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
}

import { AU, LIGHT_YEAR, locate, MEGAPARSEC, PARSEC, type CameraPose, type Navigator, type Site } from '@universe/engine';
import { LANDMARKS, type Landmark, type PlanetSystem, type StarRef } from '@universe/layers';
import { topicOf } from './explained';
import { nameOf as nameOfThing } from './garden';
import { groundName, say, skyName, spotName } from './language';
import { DWARF, GALAXY_RADIUS, isCluster, type Body, type PlaceholderWorld } from './placeholder/world';
import { CITIES } from './sources';
import type { Place } from './subjects';
import { INSIDE_STEPS } from './things';

/** Where somebody is, for telling them about it. */
export interface Whereabouts {
  /** The same for as long as it is the same place. */
  id: string;
  name: string;
  /** What there may be facts about, the most particular first. */
  topics: string[];
  /** What is there, if it is one thing. More can be worked out from what is known about it. */
  place: Place | null;
  /** How far away the view is, if it is of something that is zoomed into. */
  metres: number;
}

/** Within so many times its radius, something fills the view, or at least is what one came for. */
const REACH = 150;
/** The same for the Sun, whose planets begin further out than that. */
const SUN_REACH = 60;
/** And for galaxies, whose arms can be made out from this many times their width. */
const GALAXY_REACH = 40;
/** So near a star is what one is at, and not the space between them. */
const STAR_REACH = 0.3 * LIGHT_YEAR;
/** Things in the sky that were chosen are what one is at from further away too. */
const CHOSEN_STAR_REACH = 12 * LIGHT_YEAR;
const CLUSTER_REACH = 25 * MEGAPARSEC;
/** A building or monument is what one is at from this many metres, and a city from this many. */
const LANDMARK_REACH = 220;
const CHOSEN_SPOT_REACH = 1500;
const CITY_REACH = 25_000;
/** Lower than this many metres one is somewhere in particular, and not just over the Earth. */
const OVER_CITY = 40_000;
/** Lower than this share of its radius the ground of a planet is all around. */
const NEAR_GROUND = 0.15;
const ASTEROIDS = [2.1 * AU, 3.4 * AU] as const;
const LAST_PLANET = 31 * AU;
/** The Sun is still the nearest star within this many metres. */
const SUN_ALONE = 1 * LIGHT_YEAR;
/** Within this distance of the Sun one is among the stars that can be seen from Earth. */
const NEIGHBOURHOOD = 3000 * LIGHT_YEAR;
const LOCAL_GROUP = 1.6 * MEGAPARSEC;
/** From here the glow behind all galaxies comes into view. */
const OLDEST = 4000 * MEGAPARSEC;

/** Named stars that belong together. */
const FAMILIES: Record<string, readonly string[]> = {
  Pleiades: ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta', 'Pleione', 'Celaeno', 'Asterope'],
  'Big Dipper': ['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Mizar', 'Alkaid', 'Alcor'],
  Belt: ['Alnitak', 'Alnilam', 'Mintaka'],
};
/** Facts about sizes, by the log10 of metres. */
const SIZES = [-3, -4, -5, -6, -7, -8, -9, -10, -12, -15];

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What to tell about somewhere, the most particular first. Everything has some of these. */
export function topicsOf(world: PlaceholderWorld, place: Place): string[] {
  const kind = topicOf(world, place);
  switch (place.kind) {
    case 'body':
      return [place.body.name, ...(place.body.name === 'Sun' ? ['star like the Sun'] : place.body.name === 'Earth' ? ['ground'] : [`ground of ${place.body.eyeHeight === null ? 'gas' : place.body.name}`]), 'solar system'];
    case 'ground':
      return [kind, place.body.name, 'solar system'];
    case 'spot': {
      const city = cityAt(locate(place.spot.position));
      const near = city ? [`city ${city}`] : [];
      const landmark = landmarkOf(world, place);
      if (landmark) return [landmark.id, ...near, 'building'];
      if (place.title === 'the homestead') return ['homestead', 'ground'];
      if (place.title === CITIES[city ?? '']?.home.title) return [`place ${place.title}`, ...near, 'building'];
      return kind === 'building' ? ['building', ...near, 'ground'] : [...near, 'ground', 'Earth'];
    }
    case 'star': {
      const name = world.stars.properName(place.star);
      const family = Object.keys(FAMILIES).find((key) => FAMILIES[key]!.includes(name ?? ''));
      const system = planetsOf(world, place.star);
      return [...(name ? [`star ${name}`] : []), ...(family ? [`stars ${family}`] : []), ...(system ? [`host ${system.host}`] : []), kind, 'nearby stars'];
    }
    case 'exoplanet':
      return [`far ${place.planet.name}`, `host ${place.system.host}`, kind, ...(kind === 'hot Jupiter' ? ['giant planet'] : []), topicOf(world, { kind: 'star', star: place.star })];
    case 'milky way':
      return ['milky way'];
    case 'galaxy': {
      const name = world.galaxies.properName(place.galaxy);
      const small = place.galaxy.kind === 'near' && place.galaxy.diameter < DWARF ? ['small galaxy'] : [];
      return [...(name ? [`galaxy ${name}`] : []), ...new Set([...small, kind, 'galaxy']), 'web'];
    }
    case 'cluster':
      return [`cluster ${place.cluster.name}`, isCluster(place.cluster.name) ? 'cluster' : 'group', 'galaxy', 'web'];
    case 'imagined star':
      return [...topicsOf(world, { kind: 'galaxy', galaxy: place.galaxy }).slice(0, 1), 'imagined star', 'galaxy', 'web'];
    case 'thing':
      return place.part ? [kind, 'atom'] : place.atom ? [kind, `thing ${place.thing.name}`, 'atom'] : [kind];
  }
}

/** Where the camera is: at what it turns around if that is near, and else at whatever is. */
export function whereabouts(world: PlaceholderWorld, navigator: Navigator, pose: CameraPose): Whereabouts {
  if (navigator.mode === 'orbit' && !navigator.piloting) {
    const metres = 10 ** navigator.logDistance;
    const place = world.seenFrom(navigator.focus, navigator.logDistance);
    if (place.kind === 'thing') return atThing(world, place, metres);
    if (metres < reachOf(place)) return at(world, place, navigator.focus.name);
  }
  return around(world, pose);
}

/** How near one has to be to something that was chosen. */
function reachOf(place: Place): number {
  switch (place.kind) {
    case 'body':
      return reachOfBody(place.body);
    case 'ground':
      return place.body.radiusMetres;
    case 'spot':
      return CHOSEN_SPOT_REACH;
    case 'star':
    case 'imagined star':
      return CHOSEN_STAR_REACH;
    case 'exoplanet':
      return Math.max(REACH * place.planet.radiusMetres, place.planet.axis * AU);
    case 'milky way':
      return GALAXY_REACH * GALAXY_RADIUS;
    case 'galaxy':
      return Math.max(GALAXY_REACH * place.galaxy.diameter * PARSEC, 1.2 * MEGAPARSEC);
    case 'cluster':
      return CLUSTER_REACH;
    case 'thing':
      return Infinity;
  }
}

const reachOfBody = ({ name, radiusMetres, place }: Body) => (name === 'Sun' && !place ? SUN_REACH : REACH) * radiusMetres;

/** At something. `called` is what it goes by where it has no name of its own. */
function at(world: PlaceholderWorld, place: Place, called = ''): Whereabouts {
  const topics = topicsOf(world, place);
  const [id, name] = nameOf(world, place, called);
  return { id, name: capital(name), topics, place, metres: Infinity };
}

function nameOf(world: PlaceholderWorld, place: Place, called: string): [id: string, name: string] {
  switch (place.kind) {
    case 'body':
      return [place.body.name, skyName(place.body.name)];
    case 'ground':
      return [`ground of ${place.body.name}`, spotName(place.title)];
    case 'spot': {
      const landmark = landmarkOf(world, place);
      if (landmark) return [landmark.id, groundName(landmark.name)];
      const city = cityAt(locate(place.spot.position));
      const named = place.title && !/\d/.test(place.title) ? groundName(place.title) : city ? groundName(CITIES[city]!.name) : skyName('Earth');
      return [`spot ${place.title}`, named];
    }
    case 'star':
      return [`star ${place.star.key} ${place.star.index}`, skyName(world.stars.properName(place.star) ?? (called || 'A star'))];
    case 'exoplanet':
      return [`far ${place.planet.name}`, place.planet.title];
    case 'milky way':
      return ['milky way', skyName('Milky Way')];
    case 'galaxy':
      return [`galaxy ${place.galaxy.id}`, skyName(world.galaxies.properName(place.galaxy) ?? (called || 'A galaxy'))];
    case 'cluster':
      return [`cluster ${place.cluster.name}`, skyName(place.cluster.name)];
    case 'imagined star':
      return [`galaxy ${place.galaxy.id}`, skyName(world.galaxies.properName(place.galaxy) ?? 'A galaxy')];
    case 'thing':
      return [place.thing.name, say(place.thing.title)];
  }
}

/** On the way into something at the homestead, down to a quark. Each step has facts of its own. */
function atThing(world: PlaceholderWorld, place: Place & { kind: 'thing' }, metres: number): Whereabouts {
  const { thing, atom, part = null } = place;
  const garden = world.garden!;
  const seen = garden.stepAt({ thing, atom, part }, metres);
  const log = Math.log10(metres);
  // The two sizes that come nearest.
  const sizes = metres < 0.05 ? [...SIZES].sort((a, b) => Math.abs(a - log) - Math.abs(b - log)).slice(0, 2).map((size) => `size ${size}`) : [];
  const step = thing.steps.indexOf(seen);
  if (step < 0) {
    // Inside an atom.
    const inside = seen === INSIDE_STEPS.atom ? { ...place, atom, part: null } : place;
    const topics = topicsOf(world, inside);
    return { id: topics[0]!, name: capital(skyName(nameOfThing(thing, atom, inside.part ?? null))), topics: [topics[0]!, ...sizes, ...topics.slice(1)], place: inside, metres };
  }
  // Up to the first opening it is still the whole thing.
  const topics = step === 0 ? [`thing ${thing.name}`, 'homestead'] : [`step ${thing.name} ${step}`, ...(atom ? [`atom ${atom.element}`] : []), ...sizes, `thing ${thing.name}`];
  return { id: `${thing.name} ${step}`, name: capital(say(seen.place ?? thing.title)), topics, place, metres };
}

/** Wherever the camera happens to be. */
function around(world: PlaceholderWorld, pose: CameraPose): Whereabouts {
  const region = (id: string, name: string, topics = [id]): Whereabouts => ({ id, name, topics, place: null, metres: Infinity });
  const body = bodyAround(world, pose);
  if (body?.name === 'Earth' && !body.place) return overEarth(world, pose, body);
  if (body) {
    if (body.place) return at(world, body.place, body.name);
    const height = world.metresTo(pose, body.frame) - body.radiusMetres;
    if (body.name === 'Sun' || height > NEAR_GROUND * body.radiusMetres) return at(world, { kind: 'body', body });
    return { ...at(world, { kind: 'body', body }), id: `ground of ${body.name}`, topics: [`ground of ${body.eyeHeight === null ? 'gas' : body.name}`, body.name, 'solar system'] };
  }

  const galaxy = world.galaxyAround(pose.frame);
  const { star, otherGalaxy } = world;
  if (star && world.metresTo(pose, star.frame) < STAR_REACH) return at(world, star.place, star.name);
  if (otherGalaxy && (galaxy === otherGalaxy.frame || world.metresTo(pose, otherGalaxy.frame) < 3 * otherGalaxy.galaxy.diameter * PARSEC)) {
    return at(world, { kind: 'galaxy', galaxy: otherGalaxy.galaxy }, otherGalaxy.frame.name);
  }

  const fromSun = world.metresTo(pose, world.tree.get('system'));
  if (fromSun > ASTEROIDS[0] && fromSun < ASTEROIDS[1]) return region('asteroid belt', say('Asteroid belt'), ['asteroid belt', 'solar system']);
  if (fromSun < LAST_PLANET) return region('solar system', skyName('Solar System'));
  if (fromSun < SUN_ALONE) return region('beyond Neptune', say('Beyond Neptune'), ['beyond Neptune', 'solar system']);
  if (fromSun < NEIGHBOURHOOD) return region('nearby stars', say('Among the stars'), ['nearby stars', 'milky way']);

  const fromMiddle = world.metresTo(pose, world.tree.get('galaxy'));
  if (fromMiddle < 6 * GALAXY_RADIUS) return region('milky way', skyName('Milky Way'), ['milky way', 'nearby stars']);
  if (fromMiddle < LOCAL_GROUP) return region('galaxies', say('Our group of galaxies'), ['galaxies', 'milky way', 'galaxy']);
  if (fromMiddle < OLDEST) return region('web', say('Among the galaxies'), ['web', 'galaxies', 'galaxy']);
  return region('oldest light', say('The whole universe'), ['oldest light', 'web']);
}

/** The planet, moon or star that looks largest from here, if it is near enough to be what one is at. */
function bodyAround(world: PlaceholderWorld, pose: CameraPose): Body | null {
  let best: { body: Body; share: number } | null = null;
  for (const body of world.bodiesNear(pose.frame)) {
    const metres = world.metresTo(pose, body.frame);
    const share = metres / body.radiusMetres;
    if (metres < reachOfBody(body) && share < (best?.share ?? Infinity)) best = { body, share };
  }
  return best?.body ?? null;
}

/** Beside a monument, in a city, somewhere else on the ground, or above all that. */
function overEarth(world: PlaceholderWorld, pose: CameraPose, body: Body): Whereabouts {
  const height = world.heightOverEarth(pose);
  if (height > OVER_CITY) return at(world, { kind: 'body', body });
  if (world.inGarden(pose)) return { id: 'homestead', name: capital(groundName('the homestead')), topics: ['homestead', 'ground'], place: null, metres: Infinity };
  const eye = world.tree.transformPoint(pose.frame, body.frame, pose.position);
  const near = world.earth.landmarksNear(eye).sort((a, b) => a.metres - b.metres)[0];
  const site = locate(eye);
  const city = cityAt(site);
  if (near && near.metres < LANDMARK_REACH) {
    const { id, name } = near.landmark;
    return { id, name: groundName(name), topics: [id, ...(city ? [`city ${city}`] : []), 'building'], place: null, metres: Infinity };
  }
  if (city) return { id: `city ${city}`, name: groundName(CITIES[city]!.name), topics: [`city ${city}`, 'building', 'ground'], place: null, metres: Infinity };
  return { id: 'ground', name: skyName('Earth'), topics: ['ground', 'Earth'], place: null, metres: Infinity };
}

/** The monument at a spot. Its name says so before the buildings around are there. */
const landmarkOf = ({ earth }: PlaceholderWorld, { spot, title }: Place & { kind: 'spot' }): Landmark | null =>
  LANDMARKS.find(({ name }) => name === title) ?? earth.landmarkAt(locate(spot.position));

/** Which of the cities with facts of their own a place is in or beside. */
export function cityAt({ latitude, longitude }: Site): string | null {
  const metres = ({ home }: (typeof CITIES)[string]) =>
    Math.hypot(home.latitude - latitude, (home.longitude - longitude) * Math.cos((latitude * Math.PI) / 180)) * 111_200;
  const [nearest] = Object.keys(CITIES).sort((a, b) => metres(CITIES[a]!) - metres(CITIES[b]!));
  return nearest && metres(CITIES[nearest]!) < CITY_REACH ? nearest : null;
}

/** The planets of a star, once they are there. */
export function planetsOf({ star: near, farPlanets }: PlaceholderWorld, star: StarRef): PlanetSystem | null {
  const place = near?.place.kind === 'star' ? near.place.star : null;
  return place && place.key === star.key && place.index === star.index ? (farPlanets[0]?.place.system ?? null) : null;
}

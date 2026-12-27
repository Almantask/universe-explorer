import type { Vector3 } from 'three';
import { AU, MEGAPARSEC, PARSEC, type Focus, type Navigator } from '@universe/engine';
import { straightUp, type StarNumber, type StarRef, type Stars } from '@universe/layers';
import type { Designations, PlanetPlace, Result, Town } from './search';
import { say } from './language';
import type { Place as Address } from './place';
import { insideOf, type PartKind } from './particles';
import { inventedRadius, isCluster, type PlaceholderWorld } from './placeholder/world';
import { readSearchFile } from './sources';
import type { Place } from './subjects';

export const loadTowns = async (): Promise<Town[]> => (await readSearchFile('towns.json')).json();
export const loadDesignations = async (): Promise<Designations> => (await readSearchFile('designations.json')).json();
export const loadPlanetPlaces = async (): Promise<PlanetPlace[]> => (await readSearchFile('planets.json')).json();
let codes: Promise<Uint32Array> | null = null;
/** Where each Hipparcos star is, by its number. */
export const loadHipparcos = (): Promise<Uint32Array> => (codes ??= readSearchFile('hipparcos.bin').then(async (file) => new Uint32Array(await file.arrayBuffer())));

/** How many of its own radii to stop from a planet, and from a star, which is too bright to enjoy from nearer. */
const PLANET_VIEW = 4;
const STAR_VIEW = 8;
/** How many times the size of the widest orbit to stop from a star with planets. */
const SYSTEM_VIEW = 3;
/** Constellations are looked at past Earth, from this many metres behind it: the Moon and Earth are then only dots. */
const FIGURE_VIEW = 1e10;
/** Near enough for the whole Milky Way to fill the view, in metres. */
const GALAXY_VIEW = 1.5e21;
/** How many of its own diameters to stop from another galaxy. */
const OTHER_GALAXY_VIEW = 2;
/** Near enough to a cluster to be right among its outer galaxies, in metres. */
const CLUSTER_VIEW = 8 * MEGAPARSEC;
/** The same for a group of a few galaxies. */
const GROUP_VIEW = 0.4 * MEGAPARSEC;
/** Near enough to see a building and its street, in metres. */
export const STREET_VIEW = 120;
/** Near enough to a thing to see what it is, and to an atom to see it among its neighbours, in metres. */
const THING_VIEW = 2.6;
const ATOM_VIEW = 2e-9;
/** The same for what is inside an atom. */
const PART_VIEW: Record<PartKind, number> = { nucleus: 3e-14, proton: 3e-15, neutron: 3e-15, quark: 4e-18, electron: 4e-18 };
/** The side from which things are seen first: from the south, where the light comes from, and well above the ground. */
const THING_ANGLE = { yaw: 0.35, pitch: 0.42 };
/** The maps and heights of other planets look best from here, in metres, and those of small worlds from this share of their radius. */
const GROUND_VIEW = 100_000;
const SMALL_GROUND_VIEW = 0.5;

/** The star with a catalogue number, or null if it is not among the ones here. Fails if the files do not load. */
export async function starByNumber(stars: Stars, { catalogue, number }: StarNumber): Promise<StarRef | null> {
  const star = catalogue === 'Gaia' ? await stars.withGaiaNumber(number) : stars.fromCode((await loadHipparcos())[Number(number)] ?? 0);
  if (star && !(await stars.ready(star))) throw new Error('The star did not load');
  return star;
}

/** A planet of another star by its name in the archive, or null if it is not here. Fails if the files do not load. */
export async function exoplanetByName({ stars, exoplanets }: PlaceholderWorld, name: string): Promise<(Place & { kind: 'exoplanet' }) | null> {
  await exoplanets?.load();
  const found = exoplanets?.named(name);
  const star = found && (await starByNumber(stars, found.system.star));
  return star ? { kind: 'exoplanet', star, ...found } : null;
}

/** Travel to something, and stop where it looks best. */
export function goTo(navigator: Navigator, world: PlaceholderWorld, place: Place): void {
  const go = (focus: Focus, metres: number, side?: Vector3) => navigator.travelTo(focus, Math.log10(metres), side);
  const focus = world.focusOnPlace(place);
  switch (place.kind) {
    case 'body': {
      const { body } = place;
      // Saturn needs room for its rings.
      const reach = body.planet ? body.frame.spec.contentRadiusMetres : body.radiusMetres;
      const lit = body.name === 'Sun' ? undefined : world.litSide(body);
      return go(focus, (lit ? PLANET_VIEW : STAR_VIEW) * reach, lit);
    }
    case 'ground':
      return navigator.approach(focus, Math.log10(Math.min(GROUND_VIEW, SMALL_GROUND_VIEW * place.body.radiusMetres)));
    case 'spot':
      return navigator.approach(focus, Math.log10(STREET_VIEW));
    case 'thing': {
      const { thing, atom, part } = place;
      const inside = world.garden!.inside;
      // What is around stays in view if it is close by.
      const near = inside?.thing === thing || navigator.logDistance < Math.log10(ATOM_VIEW) + 3;
      const metres = part ? PART_VIEW[insideOf(atom!.element).kindOf(part)] : atom ? ATOM_VIEW : THING_VIEW;
      if (near && atom) return void navigator.travelTo(focus, Math.log10(metres));
      return void navigator.arriveAt(focus, { ...THING_ANGLE, logDistance: Math.log10(metres) });
    }
    case 'star':
      return go(focus, STAR_VIEW * world.stars.facts(place.star).radiusMetres);
    case 'exoplanet':
      return go(focus, PLANET_VIEW * place.planet.radiusMetres, world.litSideOf(place));
    case 'imagined star':
      return go(focus, STAR_VIEW * inventedRadius(place.index));
    case 'milky way':
      return go(focus, GALAXY_VIEW, world.aboveMilkyWay());
    case 'galaxy':
      // From our side, so that it looks as it does in photographs.
      return go(focus, OTHER_GALAXY_VIEW * place.galaxy.diameter * PARSEC, world.sideFacingUs(place.galaxy.position));
    case 'cluster':
      return go(focus, isCluster(place.cluster.name) ? CLUSTER_VIEW : GROUP_VIEW, world.sideFacingUs(place.cluster.position));
  }
}

export interface TravelOptions {
  navigator: Navigator;
  world: PlaceholderWorld;
  /** Go to a place on Earth. */
  visit: (place: Address | string) => void;
}

/** Turns search results into journeys. Returns what went wrong, if anything. */
export function travel({ navigator, world, visit }: TravelOptions): (result: Result) => Promise<string | null> {
  const { stars, galaxies } = world;
  let latest = 0;
  return async ({ name, target }) => {
    const mine = ++latest;
    switch (target.kind) {
      case 'body':
        goTo(navigator, world, { kind: 'body', body: world.bodies.find((candidate) => candidate.name === target.name)! });
        return null;
      case 'thing': {
        const thing = world.garden?.get(target.name);
        if (!thing) return say('{0} is not here.', name);
        if (!target.part) {
          goTo(navigator, world, { kind: 'thing', thing, atom: null });
          return null;
        }
        const atom = world.garden!.middleOf(thing);
        goTo(navigator, world, { kind: 'thing', thing, atom, part: insideOf(atom.element).find(target.part) });
        return null;
      }
      case 'galaxy':
        goTo(navigator, world, { kind: 'milky way' });
        return null;
      case 'other galaxy':
        goTo(navigator, world, { kind: 'galaxy', galaxy: galaxies.fromRow(target.row) });
        return null;
      case 'cluster':
        goTo(navigator, world, { kind: 'cluster', cluster: galaxies.clusters.find((candidate) => candidate.name === target.name)! });
        return null;
      case 'constellation': {
        const towards = stars.directionOf(target.name);
        if (!towards) return say('{0} has not loaded.', name);
        stars.showFigures = true;
        const earth = world.bodies.find((body) => body.name === 'Earth')!;
        navigator.travelTo(world.focusOnBody(earth), Math.log10(FIGURE_VIEW), world.lookingPast(towards));
        return null;
      }
      case 'city':
        visit(target.key);
        return null;
      case 'ground': {
        const body = world.bodies.find((candidate) => candidate.name === target.body)!;
        const up = straightUp(target);
        const side = up.clone().applyQuaternion(world.tree.rotation(body.frame, world.tree.root));
        navigator.travelTo(world.focusOnGround(body, up, target.title), Math.log10(Math.min(target.metres, 3 * body.radiusMetres)), side);
        return null;
      }
      case 'spot':
        visit({ title: target.title, site: { latitude: target.latitude, longitude: target.longitude }, metres: target.metres });
        return null;
      case 'exoplanet':
      case 'planet system':
        try {
          const place = await exoplanetByName(world, target.planet);
          if (!place) return say('{0} is not here.', name);
          if (mine !== latest) return null;
          if (target.kind === 'exoplanet') {
            goTo(navigator, world, place);
            return null;
          }
          const { star, system } = place;
          const widest = Math.max(...system.planets.map(({ axis }) => axis)) * AU;
          navigator.travelTo(world.focusOnStar(star), Math.log10(Math.max(SYSTEM_VIEW * widest, STAR_VIEW * stars.facts(star).radiusMetres)), world.abovePlanets(star, system));
          return null;
        } catch (error) {
          console.warn(`Could not look up ${name}`, error);
          return say('{0} could not be looked up. Check the connection and try again.', name);
        }
      case 'star':
      case 'numbered star':
        try {
          const star = target.kind === 'star' ? target.star : await starByNumber(stars, target);
          if (!star) return say('{0} is not among the stars here.', name);
          if (!(await stars.ready(star))) return say('{0} did not load. Check the connection and try again.', name);
          if (mine !== latest) return null;
          if (target.kind === 'star' || target.catalogue === 'Hipparcos') stars.callIt(star, target.kind === 'star' ? target.name : name);
          goTo(navigator, world, { kind: 'star', star });
          return null;
        } catch (error) {
          console.warn(`Could not look up ${name}`, error);
          return say('{0} could not be looked up. Check the connection and try again.', name);
        }
    }
  };
}

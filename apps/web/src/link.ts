import { Quaternion, Vector3 } from 'three';
import { MAX_LOG, type Angle, type Focus, type Navigator, type SavedView } from '@universe/engine';
import { AROUND_SUN, MOONS, straightUp, type LightChoice, type PlacedSpot, type StarNumber } from '@universe/layers';
import { decoded } from './place';
import type { PlaceholderWorld } from './placeholder/world';
import { NEAREST_LOG, THINGS, type ThingName } from './garden';
import { insideOf, type Part } from './particles';
import type { Place } from './subjects';
import { exoplanetByName, starByNumber } from './travel';

/** What a link says about where something is. It uses names and numbers from the catalogues, which outlive the files of this app. */
export type Reference =
  | { kind: 'body'; name: string }
  | { kind: 'ground'; name: string; latitude: number; longitude: number; title: string | null }
  | { kind: 'spot'; placed: PlacedSpot; title: string }
  | ({ kind: 'star' } & StarNumber)
  /** By its name in the NASA Exoplanet Archive. */
  | { kind: 'exoplanet'; name: string }
  | { kind: 'milky way' }
  /** In megaparsecs from the Sun. Most galaxies have no other name than their place. */
  | { kind: 'galaxy'; from: [number, number, number] }
  | { kind: 'cluster'; name: string }
  | { kind: 'imagined star'; from: [number, number, number]; index: number }
  /** Something to zoom into, which atom of it: its block and its number in the block, and what inside that. */
  | { kind: 'thing'; name: ThingName; atom: [number, number, number, number] | null; part: Part | null };

/** A view as a link describes it. */
export interface Link {
  /** What the view turns around, or did last. */
  focus: Reference;
  view: SavedView;
  /** What the camera is measured from while it roams. */
  near: Reference | null;
  /** Whether near the ground there is the light of the moment shown, or always that of day or night. */
  light: LightChoice;
  /** Lines between the stars. */
  figures: boolean;
  /** With the homestead, which is made up and only there if somebody asks for it. */
  homestead: boolean;
}

const BODIES = ['sun', 'earth', ...[...AROUND_SUN, ...MOONS].map(({ name }) => name.toLowerCase())];
const CATALOGUES: Record<string, StarNumber['catalogue']> = { gaia: 'Gaia', hip: 'Hipparcos' };
const LIGHTS: readonly LightChoice[] = ['day', 'night'];
/** The longest name taken from a link. */
const LONGEST_TITLE = 60;

// --- Writing ------------------------------------------------------------------

/** The part of the address after the #. */
export function writeLink({ focus, view, near, light, figures, homestead }: Link): string {
  const parts = [`at=${write(focus)}`];
  if (view.mode === 'orbit') {
    parts.push(`look=${numbers([view.yaw, view.pitch], 6)},${brief(10 ** view.logDistance, 9)}`);
  } else {
    parts.push(`near=${write(near!)}`, `from=${numbers(view.offset.toArray(), 12)}`, `face=${numbers(view.orientation.toArray(), 7)}`);
    if (view.mode === 'walk') parts.push('walk=1');
  }
  if (light !== 'sun') parts.push(`${light}=1`);
  if (!figures) parts.push('lines=0');
  if (homestead) parts.push('homestead=1');
  return parts.join('&');
}

function write(reference: Reference): string {
  switch (reference.kind) {
    case 'body':
      return reference.name;
    case 'ground':
      return `${reference.name}:${reference.latitude.toFixed(9)},${reference.longitude.toFixed(9)}${reference.title ? `,${quoted(reference.title)}` : ''}`;
    case 'spot': {
      const { latitude, longitude, height, facing } = reference.placed;
      return `earth:${latitude.toFixed(9)},${longitude.toFixed(9)},${height.toFixed(4)},${facing === null ? '' : facing.toFixed(5)},${quoted(reference.title)}`;
    }
    case 'star':
      return `${reference.catalogue === 'Gaia' ? 'gaia' : 'hip'}:${reference.number}`;
    case 'exoplanet':
      return `exoplanet:${quoted(reference.name)}`;
    case 'milky way':
      return 'milkyway';
    case 'galaxy':
      return `galaxy:${numbers(reference.from, 9)}`;
    case 'cluster':
      return `cluster:${quoted(reference.name)}`;
    case 'imagined star':
      return `imagined:${numbers(reference.from, 9)},${reference.index}`;
    case 'thing': {
      const { name, atom, part } = reference;
      return atom ? `${name}:atom,${atom.join(',')}${part ? `,${part.kind}${part.kind === 'nucleus' ? '' : `,${part.index}`}` : ''}` : name;
    }
  }
}

/** A number with so many significant digits. Without the + of 1e+25, which some programs turn into a space. */
const brief = (value: number, digits: number) => String(Number(value.toPrecision(digits))).replace('+', '');
const numbers = (values: number[], digits: number) => values.map((value) => brief(value, digits)).join(',');
/** Also the marks at which chat programs cut links short. */
const quoted = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);

// --- Reading ------------------------------------------------------------------

/** Whether an address claims to hold a view, rather than the name or coordinates of a place. */
export const holdsView = (hash: string): boolean => /^#?at=/.test(hash);

/** The view in an address, or null if there is none or it makes no sense. */
export function readLink(hash: string): Link | null {
  if (!holdsView(hash)) return null;
  const parts = new Map(hash.replace(/^#/, '').split('&').map((part) => [part.slice(0, part.indexOf('=')), decoded(part.slice(part.indexOf('=') + 1))]));
  const focus = readReference(parts.get('at'));
  const common = { light: LIGHTS.find((light) => parts.get(light) === '1') ?? 'sun', figures: parts.get('lines') !== '0', homestead: parts.get('homestead') === '1' };
  if (!focus) return null;
  const look = readNumbers(parts.get('look'), 3);
  if (look) {
    const [yaw, pitch, metres] = look as [number, number, number];
    const logDistance = Math.log10(metres);
    if (!(logDistance >= (focus.kind === 'thing' ? NEAREST_LOG - 1e-6 : 0) && logDistance <= MAX_LOG + 1e-6) || Math.abs(pitch) > Math.PI / 2) return null;
    return { ...common, focus, view: { mode: 'orbit', yaw, pitch, logDistance }, near: null };
  }
  const near = readReference(parts.get('near'));
  const from = readNumbers(parts.get('from'), 3);
  const face = readNumbers(parts.get('face'), 4);
  if (!near || !from || !face || Math.hypot(...from) > 2 * 10 ** MAX_LOG || Math.abs(Math.hypot(...face) - 1) > 0.01) return null;
  const view: SavedView = { mode: parts.get('walk') === '1' ? 'walk' : 'fly', offset: new Vector3(...from), orientation: new Quaternion(...face).normalize() };
  return { ...common, focus, view, near };
}

function readReference(text: string | undefined): Reference | null {
  if (!text) return null;
  const colon = text.indexOf(':');
  const [kind, rest] = colon < 0 ? [text, ''] : [text.slice(0, colon), text.slice(colon + 1)];
  if (kind === 'milkyway') return { kind: 'milky way' };
  if (kind === 'exoplanet') return rest ? { kind, name: rest } : null;
  if (kind === 'cluster') return rest ? { kind: 'cluster', name: rest } : null;
  if (Object.hasOwn(CATALOGUES, kind)) return /^\d{1,19}$/.test(rest) ? { kind: 'star', catalogue: CATALOGUES[kind]!, number: BigInt(rest) } : null;
  if (kind === 'galaxy') {
    const from = readNumbers(rest, 3);
    return from && { kind, from: from as [number, number, number] };
  }
  if (kind === 'imagined') {
    const [x, y, z, index] = readNumbers(rest, 4) ?? [];
    return index !== undefined && Number.isInteger(index) && index >= 0 ? { kind: 'imagined star', from: [x!, y!, z!], index } : null;
  }
  const thing = THINGS.find(({ name }) => name === kind);
  if (thing) return colon < 0 ? { kind: 'thing', name: thing.name, atom: null, part: null } : readThing(thing.name, rest);
  if (!BODIES.includes(kind)) return null;
  if (colon < 0) return { kind: 'body', name: kind };
  const [latitude, longitude, ...others] = rest.split(',');
  const place = readNumbers(`${latitude},${longitude}`, 2);
  if (!place || Math.abs(place[0]!) > 90 || Math.abs(place[1]!) > 180) return null;
  const site = { latitude: place[0]!, longitude: place[1]! };
  // Anyone can write anything in a link, so keep names to one short line.
  const oneLine = (parts: string[]) => parts.join(',').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, LONGEST_TITLE);
  if (kind !== 'earth') return { kind: 'ground', name: kind, ...site, title: oneLine(others) || null };
  const [height, facing, ...title] = others;
  const [up] = readNumbers(height, 1) ?? [];
  const wall = facing ? readNumbers(facing, 1) : [null];
  if (up === undefined || Math.abs(up) > 20_000 || !wall) return null;
  return { kind: 'spot', placed: { ...site, height: up, facing: wall[0]! }, title: oneLine(title) || 'a spot on Earth' };
}

function readThing(name: ThingName, text: string): Reference | null {
  const [first, ...rest] = text.split(',');
  if (first === 'atom') {
    const [atom, [kind, index]] = [readAtom(rest.slice(0, 4)), rest.slice(4)];
    if (!atom || rest.length > 6) return null;
    if (kind === undefined) return { kind: 'thing', name, atom, part: null };
    if (kind === 'nucleus') return index === undefined ? { kind: 'thing', name, atom, part: { kind } } : null;
    if ((kind !== 'nucleon' && kind !== 'quark' && kind !== 'electron') || !/^\d{1,5}$/.test(index ?? '')) return null;
    return { kind: 'thing', name, atom, part: { kind, index: Number(index) } };
  }
  // Links from when things stood in the cities also say where. That does not matter any more.
  const values = readNumbers(text, 4) ?? readNumbers(text, 8);
  if (!values) return null;
  if (values.length === 4) return { kind: 'thing', name, atom: null, part: null };
  const atom = readAtom(text.split(',').slice(4));
  return atom && { kind: 'thing', name, atom, part: null };
}

function readAtom(parts: string[]): [number, number, number, number] | null {
  const values = readNumbers(parts.join(), 4);
  return values?.every((value) => Number.isInteger(value) && Math.abs(value) < 1e5) ? (values as [number, number, number, number]) : null;
}

/** Exactly so many numbers, or null. */
function readNumbers(text: string | undefined, count: number): number[] | null {
  const values = text?.split(',').map((part) => (part.trim() === '' ? NaN : Number(part))) ?? [];
  return values.length === count && values.every(Number.isFinite) ? values : null;
}



// --- From the view to a link and back ----------------------------------------

/** What the current view looks like as a link. Stars take a moment, because their numbers are kept apart. */
export async function linkTo({ world, navigator }: { world: PlaceholderWorld; navigator: Navigator }): Promise<Link> {
  // All of this at once, because the camera may move on while the numbers load.
  const near = navigator.mode === 'orbit' ? null : world.beside(navigator.pose.frame);
  const view = navigator.save((near ?? navigator.focus).anchor);
  const place = world.placeOf(navigator.focus);
  const beside = near && world.placeOf(near);
  const settings = { light: world.earth.light, figures: world.stars.showFigures, homestead: place.kind !== 'thing' && world.garden?.wanted === true && world.inGarden(navigator.pose) };
  return { focus: await refer(world, place), view, near: beside && (await refer(world, beside)), ...settings };
}

async function refer({ stars, galaxies, earth }: PlaceholderWorld, place: Place): Promise<Reference> {
  const from = (position: Vector3) => galaxies.fromSun(position).toArray() as [number, number, number];
  switch (place.kind) {
    case 'body':
      return { kind: 'body', name: place.body.name.toLowerCase() };
    case 'ground': {
      const { x, y, z } = place.up;
      const title = place.title === `a spot on ${place.body.title}` ? null : place.title;
      return { kind: 'ground', name: place.body.name.toLowerCase(), latitude: (Math.asin(z) * 180) / Math.PI, longitude: (Math.atan2(y, x) * 180) / Math.PI, title };
    }
    case 'spot':
      return { kind: 'spot', placed: earth.placeSpot(place.spot), title: place.title };
    case 'star':
      return { kind: 'star', ...(await stars.numberOf(place.star)) };
    case 'exoplanet':
      return { kind: 'exoplanet', name: place.planet.name };
    case 'milky way':
      return { kind: 'milky way' };
    case 'galaxy':
      return { kind: 'galaxy', from: from(place.galaxy.position) };
    case 'cluster':
      return { kind: 'cluster', name: place.cluster.name };
    case 'imagined star':
      return { kind: 'imagined star', from: from(place.galaxy.position), index: place.index };
    case 'thing':
      return { kind: 'thing', name: place.thing.name, atom: place.atom && [...place.atom.block, place.atom.index], part: place.part ?? null };
  }
}

/** What a link is about does not exist here. */
export class NotHere extends Error {}

export interface LinkTools {
  world: PlaceholderWorld;
  navigator: Navigator;
  /** Done once the lists of stars and galaxies have loaded. */
  ready: { stars: Promise<void>; galaxies: Promise<void> };
}

/**
 * Finds what a link is about, and returns the last step, which goes there: at once, or
 * by flying if the view turns around something. That step is separate so that nothing
 * moves if somebody has taken the controls in the meantime. Fails if
 * something in the link does not exist here.
 */
export async function openLink({ world, navigator, ready }: LinkTools, { focus, view, near, light, figures, homestead }: Link): Promise<(fly: boolean) => void> {
  const [getFocus, getNear] = await Promise.all([find(world, ready, focus, view.mode === 'orbit' ? view : null), near && find(world, ready, near, null)]);
  return (fly) => {
    world.earth.light = light;
    world.stars.showFigures = figures;
    if (homestead) world.garden?.open();
    // The nearer thing first: it can bring a frame into being that the other one needs.
    const beside = getNear?.();
    if (fly && view.mode === 'orbit') navigator.arriveAt(getFocus(), view);
    else navigator.restore(view, getFocus(), beside);
  };
}

async function find(world: PlaceholderWorld, ready: LinkTools['ready'], reference: Reference, angle: Angle | null): Promise<() => Focus> {
  const { stars, galaxies, earth } = world;
  const missing = (what: string) => new NotHere(`${what} in this link is not among the ones here.`);
  const body = (name: string) => world.bodies.find((candidate) => candidate.name.toLowerCase() === name)!;
  const galaxyAt = async (from: [number, number, number]) => {
    await ready.galaxies;
    const galaxy = await galaxies.at(new Vector3(...from));
    if (!galaxy) throw missing('The galaxy');
    return galaxy;
  };
  switch (reference.kind) {
    case 'body':
      return () => world.focusOnBody(body(reference.name));
    case 'ground': {
      const up = straightUp(reference);
      const there = body(reference.name);
      await there.relief?.ready(up);
      return () => world.focusOnGround(there, up, reference.title ?? undefined);
    }
    case 'spot':
      earth.preload(reference.placed);
      return () => world.focusOnPlaced(reference.placed, reference.title, angle);
    case 'star': {
      await ready.stars;
      const star = await starByNumber(stars, reference);
      if (!star) throw missing('The star');
      return () => world.focusOnStar(star);
    }
    case 'exoplanet': {
      await ready.stars;
      const found = await exoplanetByName(world, reference.name);
      if (!found) throw missing('The planet');
      return () => world.focusOnPlace(found);
    }
    case 'milky way':
      return () => world.focusOnMilkyWay();
    case 'galaxy': {
      const galaxy = await galaxyAt(reference.from);
      return () => world.focusOnGalaxy(galaxy);
    }
    case 'cluster': {
      await ready.galaxies;
      const cluster = galaxies.clusters.find(({ name }) => name === reference.name);
      if (!cluster) throw missing('The cluster');
      return () => world.focusOnCluster(cluster);
    }
    case 'imagined star': {
      const galaxy = await galaxyAt(reference.from);
      return () => world.focusOnImaginedStar(galaxy, reference.index);
    }
    case 'thing': {
      const garden = world.garden!;
      if (reference.atom) await garden.complete(garden.get(reference.name)!);
      const { crystal } = garden.get(reference.name)!;
      const [i, j, k, index] = reference.atom ?? [];
      const atom = index === undefined ? null : crystal.atom([i!, j!, k!], index);
      if (index !== undefined && !(atom && crystal.has(atom.position))) throw missing('The atom');
      const { part } = reference;
      if (atom && part && !insideOf(atom.element).has(part)) throw missing('The particle');
      return () => world.focusOnThing(garden.get(reference.name)!, atom, part);
    }
  }
}

import { Vector3 } from 'three';
import { AU, formatLength, locate, MEGAPARSEC, PARSEC, SUN_IN_GALAXY } from '@universe/engine';
import { hostName, OLDEST_LIGHT, shapeOf, SUN_RADIUS, type Atom, type Building, type Galaxy, type GalaxyKind, type Landmark, type NamedGalaxy, type PlanetKind, type PlanetSystem } from '@universe/layers';
import { SOURCES, type Source, type SourceKey } from './credits';
import { GALAXY_RADIUS, isCluster, type Body, type PlaceholderWorld } from './placeholder/world';
import { buildingSource, heightSource, planetSource, reliefSource } from './sources';
import type { Thing } from './garden';
import { photosOf } from './landmarkPhotos';
import type { Subject } from './subjects';
import { ELECTRON_LIMIT, insideOf, PROTON_RADIUS, QUARK_LIMIT, type Part } from './particles';
import { ELEMENTS } from './things';

/** How much of something is measured, and how much is drawn in. */
export type Truth = 'real' | 'partly' | 'model' | 'stand-in' | 'simulated' | 'illustration';
/** A model is of something real, and made by hand. A stand-in is measured, but in another one of its kind. What is simulated follows from the laws of nature, but nobody saw it. */
export const TRUTHS: Record<Truth, string> = { real: 'Real', partly: 'Partly drawn in', model: 'Model', 'stand-in': 'Stand-in', simulated: 'Simulated', illustration: 'Illustration' };

/** Where somebody describes their data. */
export type Page = Pick<Source, 'name' | 'url'>;

/** What to say about something on the screen. */
export interface Details {
  title: string;
  truth: Truth;
  /** What it is, and what about it is real. */
  about: string;
  facts: [name: string, value: string][];
  /** What came from where. Empty only for what this page made up. */
  sources: [what: string, from: Page, ...more: Page[]][];
}

/** What takes a moment to look up. */
export interface Findings {
  name?: string;
  galaxy?: NamedGalaxy | null;
  /** The planets of a star. */
  system?: PlanetSystem | null;
}

const cited = (parts: [string, SourceKey][]): Details['sources'] => parts.map(([what, key]) => [what, SOURCES[key]]);
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const degrees = (value: number, positive: string, negative: string) => `${Math.abs(value).toFixed(5)}° ${value < 0 ? negative : positive}`;
const metres = (value: number) => `${Number(value.toFixed(value < 10 ? 1 : 0)).toLocaleString('en-US')} m`;

/** Looks up what `describe` cannot know at once: catalogue numbers, and what the lists of names say. */
export async function findOut({ stars, galaxies, exoplanets }: PlaceholderWorld, subject: Subject): Promise<Findings> {
  if (subject.kind === 'star') {
    const [name, number] = await Promise.all([stars.nameOf(subject.star), stars.numberOf(subject.star), exoplanets?.load()]);
    return { name, system: exoplanets?.of(number) };
  }
  if (subject.kind === 'galaxy') return { name: await galaxies.nameOf(subject.galaxy), galaxy: await galaxies.namedAs(subject.galaxy) };
  return {};
}

/** What something is, how much of it is real, and who measured it. */
export function describe(world: PlaceholderWorld, subject: Subject, found: Findings = {}): Details {
  switch (subject.kind) {
    case 'body':
      return aboutBody(world, subject.body);
    case 'ground':
      return aboutGround(subject);
    case 'spot':
      return aboutSpot(world, subject);
    case 'star':
      return aboutStar(world, subject, found);
    case 'exoplanet':
      return aboutExoplanet(world, subject);
    case 'galaxy':
      return aboutGalaxy(world, subject.galaxy, found);
    case 'cluster': {
      const { name, position } = subject.cluster;
      return {
        title: name,
        truth: 'real',
        about: `${isCluster(name) ? 'Hundreds of galaxies or more' : 'A few galaxies'} held together by gravity. The name is shown at one of the galaxies in the middle.`,
        facts: [['Distance', formatLength(world.galaxies.fromSun(position).length() * MEGAPARSEC)]],
        sources: cited([['Distances of its galaxies', 'cosmicflows'], ['Their names', 'openngc'], ['Fainter galaxies in it', 'desi']]),
      };
    }
    case 'milky way':
      return {
        title: 'Milky Way',
        truth: 'partly',
        about:
          'Our own galaxy. The stars around the Sun are real, each where it was measured to be. The rest is an illustration, because nobody has seen it from outside: its arms run where radio telescopes found them, and the far side is a guess.',
        facts: [['Size', `about ${formatLength(2 * GALAXY_RADIUS)} across`], ['From its middle to the Sun', formatLength(SUN_IN_GALAXY.length() * PARSEC)]],
        sources: cited([['Stars', 'gaia'], ['Bright stars', 'hipparcos'], ['Shapes of the arms', 'arms']]),
      };
    case 'imagined star':
      return {
        title: 'An imagined star',
        truth: 'illustration',
        about: `This star is made up. ${capital(world.galaxies.properName(subject.galaxy) ?? 'this galaxy')} is real, but its stars are too far away to have been mapped one by one.`,
        facts: [],
        sources: [],
      };
    case 'thing':
      if (subject.atom && subject.part) return aboutPart(subject.atom, subject.part);
      return subject.atom ? aboutAtom(subject.thing, subject.atom) : aboutThing(subject.thing);
    case 'constellation':
      return {
        title: subject.name,
        truth: 'partly',
        about: 'A constellation. Its stars are real, and lie at very different distances. The lines between them are only a tradition.',
        facts: [],
        sources: cited([['Lines', 'constellations'], ['Stars', 'gaia'], ['Bright stars', 'hipparcos']]),
      };
    case 'path':
      if (subject.system) {
        const { system } = subject;
        const planet = system.planets.find(({ name }) => name === subject.name)!;
        return {
          title: `Path of ${planet.title}`,
          truth: 'partly',
          about: `The way it goes round its star. The size of the path was measured. ${planet.tilt === null ? 'How it is tilted is a guess.' : 'So was its tilt towards us, but which way it is turned on the sky is made up.'}`,
          facts: [['Year', daysOf(planet.periodDays)]],
          sources: cited([['Path', 'exoplanets']]),
        };
      }
      return {
        title: `Path of ${subject.name}`,
        truth: 'real',
        about: `The way ${subject.name} goes round the Sun. The line itself is drawn in, where the planet really passes.`,
        facts: [],
        sources: cited([['Path', 'astronomy']]),
      };
    case 'daytime sky':
      return {
        title: 'Daytime sky',
        truth: 'illustration',
        about: 'The blue sky and the light are drawn in, so that it is always day near the ground. Press N for the real sky of this moment, with its stars and planets.',
        facts: [],
        sources: [],
      };
    case 'oldest light':
      return {
        title: 'The oldest light',
        truth: 'partly',
        about:
          'Light from when the universe became clear, 380,000 years after its beginning, seen as microwaves. The pattern was measured. The colours are made up: brown is slightly warmer than average, and blue slightly cooler.',
        facts: [['Distance', `${formatLength(OLDEST_LIGHT * MEGAPARSEC)}, to where it set out from`]],
        sources: cited([['Map', 'planck']]),
      };
  }
}

function aboutBody(world: PlaceholderWorld, body: Body): Details {
  const { tree } = world;
  const { name, planet, frame, radiusMetres } = body;
  const awayFrom = (id: string) => formatLength(tree.transformPoint(tree.get(id), frame, new Vector3()).length() * frame.metresPerUnit);
  const size: [string, string] = ['Diameter', formatLength(2 * radiusMetres)];
  if (name === 'Sun') {
    return {
      title: name,
      truth: 'partly',
      about: 'Our star. Its place and size are real. Its face is drawn as a plain glowing ball.',
      facts: [size, ['Distance from Earth', awayFrom('planet')]],
      sources: cited([['Place', 'astronomy']]),
    };
  }
  if (!planet) {
    return {
      title: name,
      truth: 'real',
      about: 'Our planet, turned the way it is at this moment, with real photos and the real shape of its land.',
      facts: [size, ['Distance from the Sun', awayFrom('system')]],
      sources: cited([['Place and rotation', 'astronomy'], ['Photos', 'eox'], ['Heights', 'terrainTiles']]),
    };
  }
  const heights = reliefSource(name);
  return {
    title: name,
    ...surfaceOf(name),
    facts: [size, [name === 'Moon' ? 'Distance from Earth' : 'Distance from the Sun', awayFrom(name === 'Moon' ? 'planet' : 'system')], ...(name === 'Moon' ? [] : ([['Distance from Earth', awayFrom('planet')]] as [string, string][]))],
    sources: cited([['Place and rotation', 'astronomy'], ['Size', 'sizes'], [name === 'Saturn' ? 'Map and rings' : 'Map', planetSource(name)], ...(heights ? ([['Heights', heights]] as [string, SourceKey][]) : [])]),
  };
}

/** What is real about the look of a planet or the Moon. */
function surfaceOf(name: string): Pick<Details, 'truth' | 'about'> {
  const kind = name === 'Moon' ? 'The only moon of Earth' : 'A planet';
  if (planetSource(name) === 'trek') return { truth: 'real', about: `${kind}, where it is at this moment, with photos taken from orbit${reliefSource(name) ? ' and the measured shape of its ground.' : '. The ground is drawn smooth.'}` };
  if (name === 'Venus') return { truth: 'partly', about: `${kind}, where it is at this moment. Clouds hide its ground, so this is a radar map, with gaps filled in and colours made up.` };
  return { truth: 'partly', about: `${kind}, where it is at this moment. Its map is made from photos, with the colours strengthened.` };
}

function aboutGround({ body, up, title }: Subject & { kind: 'ground' }): Details {
  const heights = reliefSource(body.name);
  const [latitude, longitude] = [(Math.asin(up.z) * 180) / Math.PI, (Math.atan2(up.y, up.x) * 180) / Math.PI];
  return {
    title: capital(title),
    truth: 'partly',
    about: heights
      ? `The shape of the ground was measured from orbit, about every ${heights === 'lola' ? '200 metres in a few places and every 1.3 km elsewhere' : '300 metres in a few places and every 2.6 km elsewhere'}. Smaller rocks and craters are missing, and from this close the map is blurred.`
      : `${surfaceOf(body.name).about.split('. ').slice(1).join('. ')} From this close, the map is blurred.`,
    facts: [
      ['Place', `${degrees(latitude, 'north', 'south')}, ${degrees(longitude, 'east', 'west')}`],
      ...(body.relief ? ([['Height', aboveAverage(body.relief.at(up))]] as [string, string][]) : []),
    ],
    sources: cited([['Map', planetSource(body.name)], ...(heights ? ([['Heights', heights]] as [string, SourceKey][]) : []), ['Size', 'sizes'], ...(title.startsWith('a spot') ? [] : ([['Name', 'planetNames']] as [string, SourceKey][]))]),
  };
}

const aboveAverage = (height: number) => `${metres(Math.abs(Math.round(height)))} ${height < 0 ? 'below' : 'above'} the average`;

function aboutSpot({ earth }: PlaceholderWorld, { spot, title }: Subject & { kind: 'spot' }): Details {
  const site = locate(spot.position);
  const building = earth.buildingAt(spot);
  const landmark = building ? building.landmark : earth.landmarkAt(site);
  if (landmark) return aboutLandmark(earth, landmark);
  const place: [string, string] = ['Place', `${degrees(site.latitude, 'north', 'south')}, ${degrees(site.longitude, 'east', 'west')}`];
  const ground: [string, string] = ['Ground', `${metres(earth.groundAt(site))} above sea level`];
  const photo = earth.terrain.pictureAt(site) as SourceKey;
  const below: [string, SourceKey][] = [[building ? 'Photo of the roof' : 'Photo', photo], ['Height of the ground', heightSource(site)]];
  if (!building) {
    return {
      title: capital(title),
      truth: 'real',
      about: 'A real photo laid over the measured shape of the ground. Trees and cars are flat, because they are part of the photo.',
      facts: [place, ground],
      sources: cited(below),
    };
  }
  const outline = buildingSource(site, earth) ?? 'overture';
  return {
    title: capital(title),
    truth: 'partly',
    about: `The outline is real${outline === 'bag3d' ? ', and so are the walls and the shape of the roof' : ', with a flat roof'}. ${building.estimated ? 'Its height is a guess. ' : ''}Windows and wall colours are drawn in.`,
    facts: [['Height', heightOf(building)], ...(building.year ? ([['Built', String(building.year)]] as [string, string][]) : []), place, ground],
    sources: cited([[building.estimated ? 'Outline' : 'Outline and height', outline], ...below]),
  };
}

/** Who says where a landmark is. */
function placeSource({ placedBy, town }: Landmark & { placedBy: Exclude<Landmark['placedBy'], 'nobody'> }): SourceKey {
  if (placedBy === 'visitTowns') return town === 'Plungė' ? 'visitPlunge' : 'visitBirstonas';
  return placedBy;
}

/** How tall a landmark is, and how sure that is. */
function heightText(landmark: Landmark): string {
  const { height } = landmark;
  if (!height) return `about ${metres(shapeOf(landmark).height)}, a guess`;
  const { metres: tall, mast } = height;
  if (height.from === 'photos' || height.from === 'shadow') {
    const [least, most] = height.range;
    return `about ${metres(tall)}, an estimate from ${height.from === 'photos' ? 'photos' : 'its shadow'}: ${least} to ${most} m`;
  }
  const top = mast ? `, or ${Number((tall + mast).toFixed(1))} m to the very top` : '';
  return `${tall} m${top}${height.from === 'published' ? '' : ', measured in photos and by its shadow'}`;
}

const isReal = (landmark: Landmark): landmark is Landmark & { placedBy: Exclude<Landmark['placedBy'], 'nobody'> } => landmark.placedBy !== 'nobody';

function aboutLandmark(earth: PlaceholderWorld['earth'], landmark: Landmark): Details {
  if (!isReal(landmark)) {
    const { name, localName, about, site } = landmark;
    return {
      title: name,
      truth: 'illustration',
      about: `${about} It is made up, with its house, its trees and its fence. The meadow that it stands in is real, and has no house.`,
      facts: [['In Lithuanian', localName], ['Place', `${degrees(site.latitude, 'north', 'south')}, ${degrees(site.longitude, 'east', 'west')}`], ['Ground', `${metres(earth.groundAt(site))} above sea level`]],
      sources: cited([['Surfaces up close', 'ambientcg'], ['Photo of the meadow', earth.terrain.pictureAt(site) as SourceKey], ['Height of the ground', heightSource(site)]]),
    };
  }
  const { id, name, localName, about, made, maker, height, site, replaces, turned, measured, guessed } = landmark;
  const photos = photosOf(id);
  const facts: Details['facts'] = [['In Lithuanian', localName]];
  if (made) facts.push(['Dates from', made]);
  if (maker) facts.push(['By', maker]);
  const guesses = [...(!replaces && !turned ? ['which way it faces'] : []), ...(guessed ? [guessed] : [])];
  facts.push(['Height', heightText(landmark)]);
  if (measured) facts.push(['Also measured', measured]);
  if (guesses.length) facts.push(['Guessed', guesses.join(', and ')]);
  facts.push(['Place', `${degrees(site.latitude, 'north', 'south')}, ${degrees(site.longitude, 'east', 'west')}`], ['Ground', `${metres(earth.groundAt(site))} above sea level`]);
  const real = replaces ? 'Its outline on the ground is real.' : turned === 'seen' ? 'Its place and the way it faces are real.' : `Its place is real${turned ? '' : ', but which way it faces is a guess'}.`;
  const inShadow = height?.from === 'shadow' || height?.from === 'photos and shadow';
  return {
    title: name,
    truth: 'model',
    about: `${about} This is a model made by eye${photos.length ? ' from photos' : ''}. ${real}`,
    facts,
    sources: [
      ...cited([[replaces ? 'Outline' : 'Place', placeSource(landmark)]]),
      ...(height?.from === 'published' ? [['Height', { ...SOURCES[height.source], url: height.page }] as Details['sources'][number]] : []),
      ...cited(inShadow || turned === 'seen' ? [[!inShadow ? 'Which way it faces' : turned === 'seen' ? 'Its shadow, and which way it faces' : 'Its shadow', 'geoportal']] : []),
      ...(photos.length ? [['Photos it was made from', ...photos] as Details['sources'][number]] : []),
      ...cited([['Surfaces up close', 'ambientcg'], ['Height of the ground', heightSource(site)]]),
    ],
  };
}

function heightOf({ top, base, estimated }: Building): string {
  return estimated ? `about ${metres(Math.round(top - base))}, a guess` : metres(top - base);
}

const PLANET_WORDS: Record<PlanetKind, string> = {
  rocky: 'a planet of rock',
  cloudy: 'a planet wrapped in thick gas',
  giant: 'a giant ball of gas',
};

function aboutExoplanet({ stars }: PlaceholderWorld, { star, system, planet }: Subject & { kind: 'exoplanet' }): Details {
  const { title, kind, radius, radiusGuessed, mass, massKind, axis, periodDays, kelvin, year, foundBy } = planet;
  const times = (value: number) => Number(value.toPrecision(2)).toLocaleString('en-US');
  const timed = planet.inFrontAt !== null || planet.closestAt !== null;
  const facts: Details['facts'] = [['Size', `${times(radius)} times as wide as Earth${radiusGuessed ? ', a guess' : ''}`]];
  if (mass !== null) facts.push(['Weight', `${massKind === 'least' ? 'at least ' : ''}${times(mass)} times as heavy as Earth${massKind === 'guessed' ? ', a guess' : ''}`]);
  facts.push(['Year', daysOf(periodDays)], ['Distance from its star', formatLength(axis * AU)]);
  if (kelvin !== null) facts.push(['Warmth', `about ${(Math.round((kelvin - 273) / 10) * 10).toLocaleString('en-US').replace('-', '−')} °C, if it had no air`]);
  facts.push(['Distance from the Sun', formatLength(stars.fromSun(star).length() * PARSEC)], ['Found', `in ${year}: ${foundBy}`]);
  return {
    title,
    truth: 'partly',
    about:
      `A real planet of another star${system.twoStars ? ', or rather of two stars, of which one is shown' : ''}. Nobody has seen its face, so its colours are made up, to suit ${PLANET_WORDS[kind]} this warm. ` +
      `Its orbit was measured. ${timed ? 'Where it is now is worked out from old sightings, and may be off.' : 'Where on it the planet is now is a guess.'}`,
    facts,
    sources: cited([['Planet and orbit', 'exoplanets'], ['Star', stars.catalogueOf(star) === 'Gaia' ? 'gaia' : 'hipparcos']]),
  };
}

function daysOf(days: number): string {
  const [value, unit] = days < 2 ? [days * 24, 'hours'] : days < 1000 ? [days, 'days'] : [days / 365.25, 'years'];
  return `${Number(value.toPrecision(3)).toLocaleString('en-US')} ${unit}`;
}

function aboutStar({ stars }: PlaceholderWorld, { star }: Subject & { kind: 'star' }, { name, system }: Findings): Details {
  const { absoluteMagnitude, kelvin, radiusMetres } = stars.facts(star);
  const known = stars.properName(star);
  const parsecs = stars.fromSun(star).length();
  const magnitude = absoluteMagnitude + 5 * Math.log10(parsecs / 10);
  const suns = radiusMetres / SUN_RADIUS;
  const red = kelvin < 4300 && absoluteMagnitude > 8.16;
  const source: SourceKey = stars.catalogueOf(star) === 'Gaia' ? 'gaia' : 'hipparcos';
  const sources: [string, SourceKey][] = [['Place, brightness and temperature', source]];
  if (red) sources.push(['Size', 'redDwarfs']);
  if (known) sources.push(['Name', stars.isOfficial(known) ? 'starNames' : system && known === hostName(system) ? 'exoplanets' : 'constellations']);
  if (system) sources.push([stars.addedForPlanets(star) ? 'Planets, and distance if Gaia has no good one' : 'Planets', 'exoplanets']);
  return {
    title: known ?? (system ? hostName(system) : name) ?? 'A star',
    truth: 'real',
    about: 'A real star, where it was measured to be. Its size is worked out from its light, and its face is drawn as a plain glowing ball.',
    facts: [
      ['Distance from the Sun', formatLength(parsecs * PARSEC)],
      ['Seen from Earth', `magnitude ${magnitude.toFixed(1).replace('-', '−')}, ${magnitude <= 6 ? 'visible to the naked eye' : 'too faint for the naked eye'}`],
      ['Temperature', `about ${(Math.round((kelvin - 273) / 100) * 100).toLocaleString('en-US')} °C`],
      ['Size', `about ${Number(suns.toPrecision(2)).toLocaleString('en-US', { maximumSignificantDigits: 2 })} times as wide as the Sun`],
      ...(system ? ([['Known planets', String(system.planets.length)]] as [string, string][]) : []),
    ],
    sources: cited(sources),
  };
}

const GALAXY_WORDS: Record<GalaxyKind, string> = {
  near: 'A galaxy',
  bright: 'A galaxy',
  red: 'An old, red galaxy that hardly makes new stars',
  busy: 'A galaxy that is busy making stars',
  quasar: 'A quasar: the glow around a giant black hole, so bright that it outshines the galaxy around it',
};
const ORIGIN_SOURCES: Record<NamedGalaxy['origin'], [string, SourceKey]> = {
  measured: ['Distance, as measured', 'cosmicflows'],
  speed: ['Distance, from its speed', 'cosmicflows'],
  'other paper': ['Distance, as measured', 'dwarfs'],
  redshift: ['Distance, from its redshift', 'openngc'],
  neighbours: ['Distance, from the galaxies around it', 'cosmicflows'],
};

function aboutGalaxy({ galaxies }: PlaceholderWorld, galaxy: Galaxy, { name, galaxy: named }: Findings): Details {
  const { kind, diameter, position } = galaxy;
  const known = galaxies.properName(galaxy);
  const width = formatLength(diameter * PARSEC);
  const typical = kind === 'red' || kind === 'busy' || kind === 'quasar';
  const size = known ? width : typical ? `about ${width}, which is usual for its kind` : `about ${width}, an estimate`;
  const origin: [string, SourceKey] = named ? ORIGIN_SOURCES[named.origin] : kind === 'near' ? ['Place and distance', 'cosmicflows'] : ['Place and distance', 'desi'];
  const facts: Details['facts'] = [['Distance', `${formatLength(galaxies.fromSun(position).length() * MEGAPARSEC)}, as it is now`], ['Size', size], ['On the sky', galaxies.onSky(galaxy)]];
  if (named?.constellation) facts.push(['Constellation', named.constellation]);
  if (named?.otherNames.length) facts.push(['Also called', named.otherNames.join(', ')]);
  return {
    title: known ?? capital(name ?? GALAXY_WORDS[kind].split(/[,:]/)[0]!),
    truth: 'partly',
    about: `${GALAXY_WORDS[kind]}. Its place is real${typical ? ', but its size and colour are only typical, because the survey does not give its brightness' : ''}. Up close, its stars are an illustration.`,
    facts,
    sources: cited([origin, ...(known ? ([['Name, shape and size', 'openngc']] as [string, SourceKey][]) : [])]),
  };
}

const madeBy = ({ measured: { source, name, page } }: Thing): Source => ({
  ...SOURCES[source],
  ...(name && { name }),
  ...(page && { url: `${SOURCES[source].url}${page}` }),
});

const pairOf = ({ pair: [what, apart], crystal }: Thing): [string, string] => [what, `${(apart ?? crystal.data.nearest).toFixed(3)} nm apart`];

function aboutThing(thing: Thing): Details {
  const { title, about, facts, steps, truth } = thing;
  const scans = [...new Set(steps.flatMap(({ sources }) => sources))].filter((key) => key !== thing.measured.source);
  return {
    title: capital(title),
    truth: 'partly',
    about: `${about} Zoom in for the atoms${truth === 'stand-in' ? ', which lie the way they were measured in something else of the same kind' : ''}.`,
    facts: [...facts, pairOf(thing)],
    sources: [...cited(scans.map((key) => [SOURCES[key].use, key])), ['Places of the atoms', madeBy(thing)]],
  };
}

/** What is inside an atom. Nobody has seen any of it, so it is all an illustration of what was measured. */
function aboutPart({ element }: Atom, part: Part): Details {
  const model = insideOf(element);
  const name = ELEMENTS[element]!;
  const { protons, neutrons, shells } = model;
  const drawn = shells.reduce((sum, count) => sum + count, 0);
  const kind = model.kindOf(part);
  const illustration = (details: Omit<Details, 'truth'>): Details => ({ truth: 'illustration', ...details });
  switch (kind) {
    case 'nucleus':
      return illustration({
        title: `Nucleus of ${name}`,
        about: 'The heavy middle of the atom. Protons and neutrons stick together in it so strongly that hardly anything can part them. How many there are was measured. How they lie is made up: in truth they never keep still.',
        facts: [
          ['Protons', `${protons}, which is what makes it ${name}`],
          ['Neutrons', neutrons ? `${neutrons}, in the most common kind` : 'none, in the most common kind'],
          ['Drawn', `about ${formatLength(2e-15 * model.nucleusRadius)} wide`],
        ],
        sources: cited([['Number of neutrons', 'isotopes'], ['Size of a proton', 'protonSize']]),
      });
    case 'proton':
    case 'neutron':
      return illustration({
        title: capital(kind),
        about: `${kind === 'proton' ? 'Two up quarks and a down quark' : 'Two down quarks and an up quark'}, held together by gluons. In between, pairs of quarks keep forming and vanishing. The springs, the colours and the shining dots are only a way to draw what nobody can see.`,
        facts: [
          ['Charge', kind === 'proton' ? 'positive, as much as an electron is negative' : 'none'],
          ['Made of', kind === 'proton' ? 'up, up and down quark' : 'up, down and down quark'],
          ...(kind === 'proton' ? ([['Width', `about ${formatLength(2e-15 * PROTON_RADIUS)}, without a sharp edge`]] as [string, string][]) : []),
        ],
        sources: cited([['What it is made of', 'protonInside'], ...(kind === 'proton' ? ([['Width', 'protonSize']] as [string, SourceKey][]) : [])]),
      });
    case 'quark': {
      const { up } = model.quarks[(part as { index: number }).index]!;
      return illustration({
        title: up ? 'Up quark' : 'Down quark',
        about: 'One of the smallest things known. As far as anybody can tell it has no size and is not made of anything else. It can never be alone: pulling two apart takes so much energy that new ones form.',
        facts: [['Charge', up ? 'two thirds of that of a proton' : 'one third of that of an electron'], ['Size', `less than ${formatLength(2 * QUARK_LIMIT)} wide, if it has any`]],
        sources: cited([['Largest size it can have', 'quarkLimit'], ['Where it is found', 'protonInside']]),
      });
    }
    case 'electron': {
      const { shell } = model.electrons[(part as { index: number }).index]!;
      return illustration({
        title: 'Electron',
        about: `An electron has no path and no fixed place, only places where it is more or less likely to be. This is one of them. All the dots together show the ${drawn === 1 ? 'electron' : `${drawn} electrons`} of this atom.`,
        facts: [
          ['Shell', `${['the first', 'the second', 'the third'][shell]} from the inside, out of ${shells.length}`],
          ['In this atom', drawn === protons ? `${drawn}, as many as protons` : drawn < protons ? `${drawn} drawn. ${capital(name)} has ${protons} when it is alone, and shares the outermost or gives them away` : `${drawn}: one more than protons, taken from a neighbour`],
          ['Size', `less than ${formatLength(2 * ELECTRON_LIMIT)} wide, if it has any`],
        ],
        sources: cited([['How far out electrons are', 'slater'], ['Largest size it can have', 'electronLimit']]),
      });
    }
  }
}

function aboutAtom(thing: Thing, atom: Atom): Details {
  const { element, part } = atom;
  const name = ELEMENTS[element]!;
  const { roles, known, truth, crystal } = thing;
  return {
    title: `${capital(name)} atom`,
    truth,
    about: `${roles[`${element} ${part}`] ?? roles[part ?? ''] ?? roles[element]} ${known} The ball is only a convention: an atom has no surface, and it is far smaller than waves of light, so it has no colour either. Zoom on for its electrons and its nucleus.`,
    facts: [
      ['Element', `${name} (${element})`],
      ...(part ? ([['Part of', part]] as [string, string][]) : []),
      pairOf(thing),
      ['Drawn as a ball', `${(2 * crystal.radiusOf(atom)).toFixed(3)} nm wide`],
    ],
    sources: [['Place of the atom', madeBy(thing)]],
  };
}

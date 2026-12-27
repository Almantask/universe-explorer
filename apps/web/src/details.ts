import { Vector3 } from 'three';
import { AU, locate, MEGAPARSEC, PARSEC, SUN_IN_GALAXY } from '@universe/engine';
import { hostName, OLDEST_LIGHT, shapeOf, SUN_RADIUS, type Atom, type Building, type Galaxy, type GalaxyKind, type Landmark, type NamedGalaxy, type PlanetFacts, type PlanetKind, type PlanetSystem, type StarPair, type StarTraits } from '@universe/layers';
import { SOURCES, type Source, type SourceKey } from './credits';
import type { Explained } from './explained';
import { GALAXY_RADIUS, isCluster, type Body, type PlaceholderWorld } from './placeholder/world';
import { buildingSource, heightSource, planetSource, reliefSource } from './sources';
import type { Thing } from './garden';
import { photosOf } from './landmarkPhotos';
import { figureName, fixed, groundName, language, length, number, say, sayIfKnown, skyName, spotName } from './language';
import type { Subject } from './subjects';
import { PLANCK, type Orbital } from './orbitals';
import { ELECTRON_LIMIT, insideOf, PROTON_RADIUS, QUARK_LIMIT, type Part } from './particles';
import { ELEMENTS } from './things';
import { HEIGHTS_EVERY, mappedWorld } from './worlds';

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
  /** How it works or came to be, and where to read more. It takes a moment to load. */
  explained?: Explained | null;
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
  explained?: Explained | null;
}

const cited = (parts: [string, SourceKey][]): Details['sources'] => parts.map(([what, key]) => [what, SOURCES[key]]);
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const degrees = (value: number, positive: string, negative: string) => `${Math.abs(value).toFixed(5)}° ${say(value < 0 ? negative : positive)}`;
const placed = (latitude: number, longitude: number) => `${degrees(latitude, 'north', 'south')}, ${degrees(longitude, 'east', 'west')}`;
const metres = (value: number) => `${number(Number(value.toFixed(value < 10 ? 1 : 0)))} m`;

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
  const { facts, sources, ...details } = tell(world, subject, found);
  return {
    ...details,
    explained: found.explained,
    facts: facts.map(([name, value]) => [say(name), value]),
    sources: sources.map(([what, ...from]) => [say(what), ...from]),
  };
}

/** The same, with the names of the facts and what came from where still in English. */
function tell(world: PlaceholderWorld, subject: Subject, found: Findings): Details {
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
        title: skyName(name),
        truth: 'real',
        about: say(`${isCluster(name) ? 'Hundreds of galaxies or more' : 'A few galaxies'} held together by gravity. The name is shown at one of the galaxies in the middle.`),
        facts: [['Distance', length(world.galaxies.fromSun(position).length() * MEGAPARSEC)]],
        sources: cited([['Distances of its galaxies', 'cosmicflows'], ['Their names', 'openngc'], ['Fainter galaxies in it', 'desi']]),
      };
    }
    case 'milky way':
      return {
        title: skyName('Milky Way'),
        truth: 'partly',
        about: say(
          'Our own galaxy. The stars around the Sun are real, each where it was measured to be. The rest is an illustration, because nobody has seen it from outside: its arms run where radio telescopes found them, and the far side is a guess.',
        ),
        facts: [['Size', say('about {0} across', length(2 * GALAXY_RADIUS))], ['From its middle to the Sun', length(SUN_IN_GALAXY.length() * PARSEC)]],
        sources: cited([['Stars', 'gaia'], ['Bright stars', 'hipparcos'], ['Shapes of the arms', 'arms']]),
      };
    case 'imagined star':
      return {
        title: say('An imagined star'),
        truth: 'illustration',
        about: say('This star is made up. {0} is real, but its stars are too far away to have been mapped one by one.', capital(skyName(world.galaxies.properName(subject.galaxy) ?? 'this galaxy'))),
        facts: [],
        sources: [],
      };
    case 'thing':
      if (subject.atom && subject.part) return aboutPart(subject.atom, subject.part);
      return subject.atom ? aboutAtom(subject.thing, subject.atom) : aboutThing(subject.thing);
    case 'constellation':
      return {
        title: figureName(subject.name),
        truth: 'partly',
        about: say('A constellation. Its stars are real, and lie at very different distances. The lines between them are only a tradition.'),
        facts: [],
        sources: cited([['Lines', 'constellations'], ['Stars', 'gaia'], ['Bright stars', 'hipparcos']]),
      };
    case 'path':
      if (subject.system) {
        const { system } = subject;
        const planet = system.planets.find(({ name }) => name === subject.name)!;
        return {
          title: say('Path of {0}', planet.title),
          truth: 'partly',
          about: `${say('The way it goes round its star. The size of the path was measured.')} ${say(planet.tilt === null ? 'How it is tilted is a guess.' : 'So was its tilt towards us, but which way it is turned on the sky is made up.')}`,
          facts: [['Year', daysOf(planet.periodDays)]],
          sources: cited([['Path', 'exoplanets']]),
        };
      }
      return {
        title: say(`Path of ${subject.name}`),
        truth: 'real',
        about: say('The way {0} goes round the Sun. The line itself is drawn in, where the planet really passes.', skyName(subject.name)),
        facts: [],
        sources: cited([['Path', 'astronomy']]),
      };
    case 'daytime sky':
      return {
        title: say('Daytime sky'),
        truth: 'illustration',
        about: say('The blue sky and the light are drawn in, so that it is always day near the ground. Press N for the real sky of this moment, with its stars and planets.'),
        facts: [],
        sources: [],
      };
    case 'oldest light':
      return {
        title: say('The oldest light'),
        truth: 'partly',
        about: say(
          'Light from when the universe became clear, 380,000 years after its beginning, seen as microwaves. The pattern was measured. The colours are made up: brown is slightly warmer than average, and blue slightly cooler.',
        ),
        facts: [['Distance', say('{0}, to where it set out from', length(OLDEST_LIGHT * MEGAPARSEC))]],
        sources: cited([['Map', 'planck']]),
      };
  }
}

function aboutBody(world: PlaceholderWorld, body: Body): Details {
  const { tree } = world;
  const { name, planet, frame, radiusMetres } = body;
  const awayFrom = (id: string) => length(tree.transformPoint(tree.get(id), frame, new Vector3()).length() * frame.metresPerUnit);
  const size: [string, string] = ['Diameter', length(2 * radiusMetres)];
  if (name === 'Sun') {
    return {
      title: skyName(name),
      truth: 'partly',
      about: say('Our star. Its place and size are real. Its face boils as the real one does, but its cells and spots are made up.'),
      facts: [size, ['Distance from Earth', awayFrom('planet')]],
      sources: cited([['Place', 'astronomy']]),
    };
  }
  if (!planet) {
    return {
      title: skyName(name),
      truth: 'real',
      about: say('Our planet, turned the way it is at this moment, with real photos and the real shape of its land.'),
      facts: [size, ['Distance from the Sun', awayFrom('system')]],
      sources: cited([['Place and rotation', 'astronomy'], ['Photos', 'eox'], ['Heights', 'terrainTiles']]),
    };
  }
  const heights = reliefSource(name);
  return {
    title: skyName(name),
    ...surfaceOf(planet),
    facts: [size, planet.around ? (name === 'Moon' ? null : ['Distance from its planet', awayFrom(body.around!.id)]) : ['Distance from the Sun', awayFrom('system')], ['Distance from Earth', awayFrom('planet')]].filter((fact) => fact !== null) as Details['facts'],
    sources: cited([['Place and rotation', mappedWorld(name) && name !== 'Pluto' ? 'jpl' : 'astronomy'], ['Size', 'sizes'], [name === 'Saturn' ? 'Map and rings' : 'Map', planetSource(name)], ...(heights ? ([['Heights', heights]] as [string, SourceKey][]) : [])]),
  };
}

const KINDS: Record<PlanetFacts['kind'], string> = { planet: 'A planet', 'dwarf planet': 'A dwarf planet', asteroid: 'An asteroid', moon: 'A moon' };

/** What is real about the look of a planet, moon or small world. */
function surfaceOf({ name, kind: type, around }: PlanetFacts): Pick<Details, 'truth' | 'about'> {
  const mapped = mappedWorld(name);
  if (mapped) {
    const { map, coloured } = mapped;
    const said = [
      say(`${around ? `A moon of ${around}` : KINDS[type]}, where it is at this moment.`),
      map === 'hazy' ? say('Thick haze hides its ground and is left out here. The map was made in infrared light, which gets through, so its colours are made up.')
      : coloured ? say('Its map is put together from colour photos by spacecraft, with the colours toned down.')
      : say('Its map is put together from grey photos by spacecraft, so the colour is only what it has on average.'),
      reliefSource(name) ? say('The shape of its ground was measured too.') : say('The ground is drawn smooth.'),
      map === 'unseen' && say('Where no spacecraft has seen it by daylight, it is plain.'),
      name === 'Bennu' && say('It passes close to the Earth now and then, so where it is in centuries from now is only a guess.'),
    ];
    return { truth: map ? 'partly' : 'real', about: said.filter(Boolean).join(' ') };
  }
  const kind = name === 'Moon' ? 'The only moon of Earth' : 'A planet';
  if (planetSource(name) === 'trek') return { truth: 'real', about: say(`${kind}, where it is at this moment, with photos taken from orbit${reliefSource(name) ? ' and the measured shape of its ground.' : '. The ground is drawn smooth.'}`) };
  if (name === 'Venus') return { truth: 'partly', about: say(`${kind}, where it is at this moment. Clouds hide its ground, so the map and the heights were made with radar. The colours are made up.`) };
  return { truth: 'partly', about: say(`${kind}, where it is at this moment. Its map is made from photos, with the colours strengthened.`) };
}

function aboutGround({ body, up, title }: Subject & { kind: 'ground' }): Details {
  const heights = reliefSource(body.name);
  const [fine, coarse] = HEIGHTS_EVERY[body.name] ?? [null, 0];
  const [latitude, longitude] = [(Math.asin(up.z) * 180) / Math.PI, (Math.atan2(up.y, up.x) * 180) / Math.PI];
  return {
    title: capital(spotName(title)),
    truth: 'partly',
    about: heights
      ? `${fine ? say('The shape of the ground was measured by spacecraft, about every {0} in a few places and every {1} elsewhere.', length(fine), length(coarse)) : say('The shape of the ground was measured by spacecraft, about every {0}.', length(coarse))} ${say('Whatever is smaller is missing, and from this close the map is blurred.')}`
      : `${surfaceOf(body.planet!).about.split('. ').slice(1).join('. ')} ${say('From this close, the map is blurred.')}`,
    facts: [
      ['Place', placed(latitude, longitude)],
      ...(body.relief ? ([['Height', aboveAverage(body.relief.at(up))]] as [string, string][]) : []),
    ],
    sources: cited([['Map', planetSource(body.name)], ...(heights ? ([['Heights', heights]] as [string, SourceKey][]) : []), ['Size', 'sizes'], ...(title.startsWith('a spot') ? [] : ([['Name', 'planetNames']] as [string, SourceKey][]))]),
  };
}

const aboveAverage = (height: number) => say(`{0} ${height < 0 ? 'below' : 'above'} the average`, metres(Math.abs(Math.round(height))));

function aboutSpot({ earth }: PlaceholderWorld, { spot, title }: Subject & { kind: 'spot' }): Details {
  const site = locate(spot.position);
  const building = earth.buildingAt(spot);
  const landmark = building ? building.landmark : earth.landmarkAt(site);
  if (landmark) return aboutLandmark(earth, landmark);
  const place: [string, string] = ['Place', placed(site.latitude, site.longitude)];
  const ground: [string, string] = ['Ground', say('{0} above sea level', metres(earth.groundAt(site)))];
  const photo = earth.terrain.pictureAt(site) as SourceKey;
  const below: [string, SourceKey][] = [[building ? 'Photo of the roof' : 'Photo', photo], ['Height of the ground', heightSource(site)]];
  if (!building) {
    return {
      title: capital(groundName(title)),
      truth: 'real',
      about: say('A real photo laid over the measured shape of the ground. Trees and cars are flat, because they are part of the photo.'),
      facts: [place, ground],
      sources: cited(below),
    };
  }
  const outline = buildingSource(site, earth) ?? 'overture';
  return {
    title: capital(groundName(title)),
    truth: 'partly',
    about: [
      say(`The outline is real${outline === 'bag3d' ? ', and so are the walls and the shape of the roof' : ', with a flat roof'}.`),
      ...(building.estimated ? [say('Its height is a guess.')] : []),
      say('Windows and wall colours are drawn in.'),
    ].join(' '),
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
  if (!height) return say('about {0}, a guess', metres(shapeOf(landmark).height));
  const { metres: tall, mast } = height;
  if (height.from === 'photos' || height.from === 'shadow') {
    const [least, most] = height.range;
    return say(`about {0}, an estimate from ${height.from === 'photos' ? 'photos' : 'its shadow'}: {1} to {2} m`, metres(tall), number(least), number(most));
  }
  const top = mast ? say(', or {0} m to the very top', number(Number((tall + mast).toFixed(1)))) : '';
  return `${number(tall)} m${top}${height.from === 'published' ? '' : say(', measured in photos and by its shadow')}`;
}

const isReal = (landmark: Landmark): landmark is Landmark & { placedBy: Exclude<Landmark['placedBy'], 'nobody'> } => landmark.placedBy !== 'nobody';

/** What it is called in the other language. */
const otherName = ({ name, localName }: Landmark): [string, string] => (language() === 'lt' ? ['In English', name] : ['In Lithuanian', localName]);

function aboutLandmark(earth: PlaceholderWorld['earth'], landmark: Landmark): Details {
  if (!isReal(landmark)) {
    const { name, about, site } = landmark;
    return {
      title: capital(groundName(name)),
      truth: 'illustration',
      about: `${say(about)} ${say('It is made up, with its house, its trees and its fence. The meadow that it stands in is real, and has no house.')}`,
      facts: [otherName(landmark), ['Place', placed(site.latitude, site.longitude)], ['Ground', say('{0} above sea level', metres(earth.groundAt(site)))]],
      sources: cited([['Surfaces up close', 'ambientcg'], ['Photo of the meadow', earth.terrain.pictureAt(site) as SourceKey], ['Height of the ground', heightSource(site)]]),
    };
  }
  const { id, name, about, made, maker, height, site, replaces, turned, measured, guessed } = landmark;
  const photos = photosOf(id);
  const facts: Details['facts'] = [otherName(landmark)];
  if (made) facts.push(['Dates from', say(made)]);
  if (maker) facts.push(['By', sayIfKnown(maker)]);
  const guesses = [...(!replaces && !turned ? ['which way it faces'] : []), ...(guessed ? [guessed] : [])];
  facts.push(['Height', heightText(landmark)]);
  if (measured) facts.push(['Also measured', say(measured)]);
  if (guesses.length) facts.push(['Guessed', guesses.map((guess) => say(guess)).join(say(', and '))]);
  facts.push(['Place', placed(site.latitude, site.longitude)], ['Ground', say('{0} above sea level', metres(earth.groundAt(site)))]);
  const real = replaces ? 'Its outline on the ground is real.' : turned === 'seen' ? 'Its place and the way it faces are real.' : `Its place is real${turned ? '' : ', but which way it faces is a guess'}.`;
  const inShadow = height?.from === 'shadow' || height?.from === 'photos and shadow';
  return {
    title: groundName(name),
    truth: 'model',
    about: `${say(about)} ${say(`This is a model made by eye${photos.length ? ' from photos' : ''}.`)} ${say(real)}`,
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
  return estimated ? say('about {0}, a guess', metres(Math.round(top - base))) : metres(top - base);
}

const PLANET_WORDS: Record<PlanetKind, string> = {
  rocky: 'a planet of rock',
  cloudy: 'a planet wrapped in thick gas',
  giant: 'a giant ball of gas',
};

function aboutExoplanet({ stars }: PlaceholderWorld, { star, system, planet }: Subject & { kind: 'exoplanet' }): Details {
  const { title, kind, radius, radiusGuessed, mass, massKind, axis, periodDays, kelvin, year, foundBy } = planet;
  const times = (value: number) => number(Number(value.toPrecision(2)));
  const timed = planet.inFrontAt !== null || planet.closestAt !== null;
  const facts: Details['facts'] = [['Size', say(`{0} times as wide as Earth${radiusGuessed ? ', a guess' : ''}`, times(radius))]];
  if (mass !== null) facts.push(['Weight', say(`${massKind === 'least' ? 'at least ' : ''}{0} times as heavy as Earth${massKind === 'guessed' ? ', a guess' : ''}`, times(mass))]);
  facts.push(['Year', daysOf(periodDays)], ['Distance from its star', length(axis * AU)]);
  if (kelvin !== null) facts.push(['Warmth', say('about {0} °C, if it had no air', number(Math.round((kelvin - 273) / 10) * 10).replace('-', '−'))]);
  facts.push(['Distance from the Sun', length(stars.fromSun(star).length() * PARSEC)], ['Found', say('in {0}: {1}', year, say(foundBy))]);
  return {
    title,
    truth: 'partly',
    about: [
      say(`A real planet of another star${system.twoStars ? ', or rather of two stars, of which one is shown' : ''}.`),
      say('Nobody has seen its face, so its colours are made up, to suit {0} this warm.', say(PLANET_WORDS[kind])),
      say('Its orbit was measured.'),
      say(timed ? 'Where it is now is worked out from old sightings, and may be off.' : 'Where on it the planet is now is a guess.'),
    ].join(' '),
    facts,
    sources: cited([['Planet and orbit', 'exoplanets'], ['Star', stars.catalogueOf(star) === 'Gaia' ? 'gaia' : 'hipparcos']]),
  };
}

function daysOf(days: number): string {
  const [value, unit] = days < 2 ? [days * 24, 'hours'] : days < 1000 ? [days, 'days'] : [days / 365.25, 'years'];
  return say(`{0} ${unit}`, number(Number(value.toPrecision(3))));
}

/** From how many percent of its light on the dust in front of a star is worth telling. */
const DUSTY = 10;

/** What astronomers noticed about a star that others like it do not have. */
function whatSetsApart({ pair, swells, disc, patches, spots, ripples }: StarTraits): string[] {
  const noticed: [unknown, string][] = [
    [pair, 'A companion star goes round it, too close to be seen apart from Earth. How long a round takes was measured, and how large the companion is follows from how it pulls at this star or from its light.'],
    [swells, 'It swells and shrinks.'],
    [disc, 'Around it is a disc of gas that it threw off, because it turns so fast.'],
    [patches, 'On its face, a magnetic field holds metals together in patches.'],
    [spots, 'Its dark spots are far larger than those of the Sun.'],
    [ripples, 'Waves run over its face, which make its light flicker a little.'],
  ];
  return noticed.filter(([seen]) => seen).map(([, text]) => text);
}

function companionFacts([days, away, suns]: StarPair): [string, string][] {
  return [
    ['Companion star', say('goes round it once in {0}, {1} away', daysOf(days), length(away * SUN_RADIUS))],
    ['Size of the companion', say('about {0} times as wide as the Sun', number(suns, 2))],
  ];
}

function aboutStar({ stars }: PlaceholderWorld, { star }: Subject & { kind: 'star' }, { name, system }: Findings): Details {
  const { absoluteMagnitude, seenFromSun: magnitude, dust, kelvin, radiusMetres, spectrum, kmPerSecond, sizeMeasured, tilt, traits } = stars.facts(star);
  const known = stars.properName(star);
  const parsecs = stars.fromSun(star).length();
  const stopped = Math.round(100 * (1 - 10 ** (-0.4 * dust)));
  const suns = radiusMetres / SUN_RADIUS;
  const red = kelvin < 4300 && absoluteMagnitude > 8.16;
  const source: SourceKey = stars.catalogueOf(star) === 'Gaia' ? 'gaia' : 'hipparcos';
  const sources: [string, SourceKey][] = [[spectrum ? 'Place and brightness' : 'Place, brightness and temperature', source]];
  if (spectrum) sources.push(['Spectrum, and temperature from that', 'brightStars']);
  else if (stopped >= DUSTY) sources.push(['Dust', 'dust']);
  const apart = whatSetsApart(traits);
  if (apart.length > 0) sources.push(['What sets it apart', 'brightStars']);
  if (sizeMeasured) sources.push(['Size', 'starSizes']);
  else if (red) sources.push(['Size', 'redDwarfs']);
  if (known) sources.push(['Name', stars.isOfficial(known) ? 'starNames' : system && known === hostName(system) ? 'exoplanets' : 'constellations']);
  if (system) sources.push([stars.addedForPlanets(star) ? 'Planets, and distance if Gaia has no good one' : 'Planets', 'exoplanets']);
  return {
    title: skyName(known ?? (system ? hostName(system) : name) ?? 'A star'),
    truth: 'real',
    about: [say(`A real star, where it was measured to be. Its size is ${sizeMeasured ? 'what close studies of it found' : 'worked out from its light'}.`), ...apart.map((text) => say(text)), say('Its face is made up as it may be on a star of its size, temperature and speed, and no other star has the same.')].join(' '),
    facts: [
      ['Distance from the Sun', length(parsecs * PARSEC)],
      ['Seen from Earth', say(`magnitude {0}, ${magnitude <= 6 ? 'visible to the naked eye' : 'too faint for the naked eye'}`, fixed(magnitude, 1).replace('-', '−'))],
      ['Temperature', say('about {0} °C', number(Math.round((kelvin - 273) / 100) * 100))],
      ['Size', say('about {0} times as wide as the Sun', number(suns, 2))],
      ...(spectrum ? ([['Spectral type', spectrum]] as [string, string][]) : []),
      ...(kmPerSecond ? ([['Turning', tilt ? say('{0} km a second at its equator', number(kmPerSecond / Math.sin(tilt), 2)) : say('at least {0} km a second at its equator', number(kmPerSecond))]] as [string, string][]) : []),
      ...(traits.turns ? ([['One turn', say('takes {0}', daysOf(traits.turns))]] as [string, string][]) : []),
      ...(traits.swells?.[0] ? ([['Swells and shrinks', say('once in {0}', daysOf(traits.swells[0]))]] as [string, string][]) : []),
      ...(traits.pair ? companionFacts(traits.pair) : []),
      ...(stopped >= DUSTY ? ([['Dust on the way', say('keeps about {0}% of its light from us', number(stopped))]] as [string, string][]) : []),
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
  const width = length(diameter * PARSEC);
  const typical = kind === 'red' || kind === 'busy' || kind === 'quasar';
  const size = known ? width : typical ? say('about {0}, which is usual for its kind', width) : say('about {0}, an estimate', width);
  const origin: [string, SourceKey] = named ? ORIGIN_SOURCES[named.origin] : kind === 'near' ? ['Place and distance', 'cosmicflows'] : ['Place and distance', 'desi'];
  const facts: Details['facts'] = [['Distance', say('{0}, as it is now', length(galaxies.fromSun(position).length() * MEGAPARSEC))], ['Size', size], ['On the sky', galaxies.onSky(galaxy)]];
  if (named?.constellation) facts.push(['Constellation', figureName(named.constellation)]);
  if (named?.otherNames.length) facts.push(['Also called', named.otherNames.join(', ')]);
  return {
    title: capital(known || name ? skyName((known ?? name)!) : say(GALAXY_WORDS[kind]).split(/[,:]/)[0]!),
    truth: 'partly',
    about: `${say(GALAXY_WORDS[kind])}. ${say(`Its place is real${typical ? ', but its size and colour are only typical, because the survey does not give its brightness' : ''}.`)} ${say('Up close, its stars are an illustration.')}`,
    facts,
    sources: cited([origin, ...(known ? ([['Name, shape and size', 'openngc']] as [string, SourceKey][]) : [])]),
  };
}

const madeBy = ({ measured: { source, name, page } }: Thing): Source => ({
  ...SOURCES[source],
  ...(name && { name: skyName(name) }),
  ...(page && { url: `${SOURCES[source].url}${page}` }),
});

const pairOf = ({ pair: [what, apart], crystal }: Thing): [string, string] => [what, say('{0} nm apart', fixed(apart ?? crystal.data.nearest, 3))];

/** How an atom moves. */
const swayOf = ({ film, crystal }: Thing, { part, index }: Atom): [string, string] =>
  film
    ? ['Moves', say(part === 'pigment' ? 'held in place here, to keep it in view' : 'tumbles through the liquid with its molecule')]
    : ['Trembles', say('about {0} nm around its place, trillions of times a second', fixed(Math.sqrt(3) * crystal.motion!.sway[crystal.kinds[index]!]!, 3))];

function aboutThing(thing: Thing): Details {
  const { title, about, facts, steps, truth } = thing;
  const scans = [...new Set(steps.flatMap(({ sources }) => sources))].filter((key) => key !== thing.measured.source);
  return {
    title: capital(say(title)),
    truth: 'partly',
    about: `${say(about)} ${say(`Zoom in for the atoms${truth === 'stand-in' ? ', which lie the way they were measured in something else of the same kind' : ''}.`)}`,
    facts: [...facts.map(([name, value]): [string, string] => [name, say(value)]), pairOf(thing)],
    sources: [...cited(scans.map((key) => [SOURCES[key].use, key])), ['Places of the atoms', madeBy(thing)]],
  };
}

/** What is inside an atom. Nobody has seen any of it, so it is all an illustration of what was measured. */
/** What one of the waves around a nucleus is, in a few words. Scientists call them 1s, 2p and so on. */
export function waveName({ kind, shell }: Pick<Orbital, 'kind' | 'shell'>): string {
  switch (kind) {
    case 'sphere': return say('Wave like a ball, {0}', `${shell + 1}s`);
    case 'dumbbell': return say('Wave like a dumbbell, {0}', `${shell + 1}p`);
    case 'clover': return say('Wave like a clover leaf, {0}', `${shell + 1}d`);
    case 'bond': return say('Shared with a neighbour');
    case 'lone pair': return say('Pair that it keeps');
    case 'double bond': return say('Second bond, above and below');
  }
}

/** A round number too large for words. */
const power = (value: number): string => {
  const zeros = Math.floor(Math.log10(value / 0.95));
  return `${fixed(value / 10 ** zeros, 0)} × 10${[...String(zeros)].map((digit) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(digit)]).join('')}`;
};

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
        title: say(`Nucleus of ${name}`),
        about: say('The heavy middle of the atom. Protons and neutrons stick together in it so strongly that hardly anything can part them. How many there are was measured. How they lie and move is made up.'),
        facts: [
          ['Protons', say('{0}, which is what makes it {1}', protons, say(name))],
          ['Neutrons', neutrons ? say('{0}, in the most common kind', neutrons) : say('none, in the most common kind')],
          ['Drawn', say('about {0} wide', length(2e-15 * model.nucleusRadius))],
        ],
        sources: cited([['Number of neutrons', 'isotopes'], ['Size of a proton', 'protonSize']]),
      });
    case 'proton':
    case 'neutron':
      return illustration({
        title: say(capital(kind)),
        about: `${say(`${kind === 'proton' ? 'Two up quarks and a down quark' : 'Two down quarks and an up quark'}, held together by gluons.`)} ${say('In between, pairs of quarks keep forming and vanishing. The glowing string, the colours and the dots are only a way to draw what nobody can see.')}`,
        facts: [
          ['Charge', say(kind === 'proton' ? 'positive, as much as an electron is negative' : 'none')],
          ['Made of', say(kind === 'proton' ? 'up, up and down quark' : 'up, down and down quark')],
          ...(kind === 'proton' ? ([['Width', say('about {0}, without a sharp edge', length(2e-15 * PROTON_RADIUS))]] as [string, string][]) : []),
        ],
        sources: cited([['What it is made of', 'protonInside'], ...(kind === 'proton' ? ([['Width', 'protonSize']] as [string, SourceKey][]) : [])]),
      });
    case 'quark': {
      const { up } = model.quarks[(part as { index: number }).index]!;
      return illustration({
        title: say(up ? 'Up quark' : 'Down quark'),
        about: say('One of the smallest things known. As far as anybody can tell it has no size and is not made of anything else. It can never be alone: pulling two apart takes so much energy that new ones form.'),
        facts: [['Charge', say(up ? 'two thirds of that of a proton' : 'one third of that of an electron')], ['Size', say('less than {0} wide, if it has any', length(2 * QUARK_LIMIT))]],
        sources: cited([['Largest size it can have', 'quarkLimit'], ['Where it is found', 'protonInside']]),
      });
    }
    case 'electron': {
      const { shell, orbital } = model.electrons[(part as { index: number }).index]!;
      const { volts } = model.orbitals[orbital]!;
      return illustration({
        title: say('Electron'),
        about: `${say('An electron has no path and no fixed place, only places where it is more or less likely to be. This is one of them.')} ${drawn === 1 ? say('All the dots together show the electron of this atom.') : say('All the dots together show the {0} electrons of this atom.', drawn)}`,
        facts: [
          ['Shell', say(`${['the first', 'the second', 'the third'][shell]} from the inside, out of {0}`, shells.length)],
          ['Its wave', waveName(model.orbitals[orbital]!)],
          ['It swings', say('about {0} times a second', power(volts / PLANCK))],
          ['In this atom', drawn === protons ? say('{0}, as many as protons', drawn) : drawn < protons ? say('{0} drawn. {1} has {2} when it is alone, and shares the outermost or gives them away', drawn, capital(say(name)), protons) : say('{0}: one more than protons, taken from a neighbour', drawn)],
          ['Size', say('less than {0} wide, if it has any', length(2 * ELECTRON_LIMIT))],
        ],
        sources: cited([['How far out electrons are', 'electronWaves'], ['Largest size it can have', 'electronLimit']]),
      });
    }
  }
}

function aboutAtom(thing: Thing, atom: Atom): Details {
  const { element, part } = atom;
  const name = ELEMENTS[element]!;
  const { roles, known, truth, crystal } = thing;
  return {
    title: say(`${capital(name)} atom`),
    truth,
    about: `${say((roles[`${element} ${part}`] ?? roles[part ?? ''] ?? roles[element])!)} ${say(known)} ${say('The ball is only a convention: an atom has no surface, and it is far smaller than waves of light, so it has no colour either. Zoom on for its electrons and its nucleus.')}`,
    facts: [
      ['Element', `${say(name)} (${element})`],
      ...(part ? ([['Part of', say(part)]] as [string, string][]) : []),
      pairOf(thing),
      swayOf(thing, atom),
      ['Drawn as a ball', say('{0} nm wide', fixed(2 * crystal.radiusOf(atom), 3))],
    ],
    sources: [['Place of the atom', madeBy(thing)]],
  };
}

import { MEGAPARSEC } from '@universe/engine';
import { LANDMARKS, type GalaxyRow, type PlanetFacts, type PlanetSystem, type StarNames, type StarRef } from '@universe/layers';
import { figureName, groundName, inFigure, length, say, skyName } from './language';
import type { PartKind } from './particles';
import { MICROSCOPE } from './place';
import { THINGS, type ThingName } from './things';
import type { City } from './sources';

/** Name, country code, state if American, latitude, longitude, inhabitants. The largest first. */
export type Town = [string, string, string, number, number, number];

/** Made by pipeline/search.py from the d3-celestial star names. */
export interface Designations {
  /** Name and genitive, by abbreviation: CMa is Canis Major, and its stars are "Canis Majoris". */
  constellations: Record<string, [string, string]>;
  /** Hipparcos number, Bayer letter, Flamsteed number, constellation, and HD number or 0. */
  stars: [number, string, string, string, number][];
}

/** An official name on the Moon, a planet or another world: name, which of them, kind, latitude, longitude, and kilometres across. The largest first. */
export type PlanetPlace = [string, number, string, number, number, number];
/** In the order of pipeline/planet_names.py. */
const BODIES_WITH_PLACES = [
  'Moon', 'Mars', 'Venus', 'Mercury', 'Phobos', 'Io', 'Europa', 'Ganymede', 'Callisto', 'Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Iapetus', 'Triton', 'Pluto', 'Charon', 'Ceres', 'Vesta', 'Bennu',
];
/** The first so many of them. A place on those is looked at from 20 km or more, where their maps are sharp. */
const LARGE_BODIES = 4;

/** Where a search result leads. */
export type Target =
  | { kind: 'body'; name: string }
  /** Something at the homestead, or what the atom in its middle is made of. */
  | { kind: 'thing'; name: ThingName; part?: PartKind }
  | { kind: 'galaxy' }
  | { kind: 'other galaxy'; row: GalaxyRow }
  | { kind: 'cluster'; name: string }
  | { kind: 'constellation'; name: string }
  | { kind: 'star'; star: StarRef; name: string }
  | { kind: 'numbered star'; catalogue: 'Gaia' | 'Hipparcos'; number: bigint }
  /** By its name in the archive. */
  | { kind: 'exoplanet'; planet: string }
  /** A star with planets, by the name of one of them. */
  | { kind: 'planet system'; planet: string }
  | { kind: 'city'; key: string }
  /** On another body than Earth. */
  | { kind: 'ground'; body: string; title: string; latitude: number; longitude: number; metres: number }
  | { kind: 'spot'; title: string | null; latitude: number; longitude: number; metres: number };

export interface Result {
  /** In the current language. The target has the name that never changes. */
  name: string;
  /** What it is, to tell it apart from others of the same name. */
  detail: string;
  target: Target;
}

interface Entry extends Result {
  /** All it may be called, simplified, the usual name first. */
  keys: string[];
  /** The same in one string, to rule it out quickly. Every word follows a space. */
  text: string;
  /** How many planets a star has, to add to what else is said about it. */
  planets?: number;
  /** The better known, the higher: about 10 for planets, 7 for a city of ten million. */
  fame: number;
}

const GREEK: Record<string, string> = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu',
  ν: 'nu', ξ: 'xi', ο: 'omicron', π: 'pi', ρ: 'rho', σ: 'sigma', ς: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega',
};
/** What atoms are made of. Each is in a grain of salt too. */
const PARTS: [name: string, part: PartKind, also: string[]][] = [
  ['Electron', 'electron', ['particle', 'orbital', 'electron cloud']],
  ['Nucleus of an atom', 'nucleus', ['nucleus', 'atomic nucleus']],
  ['Proton', 'proton', ['particle', 'nucleon', 'gluon']],
  ['Neutron', 'neutron', ['particle', 'nucleon']],
  ['Quark', 'quark', ['particle', 'up quark', 'down quark', 'gluon', 'smallest thing']],
];
/** Letters that do not come apart into a plain letter and an accent. */
const LETTERS: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', ħ: 'h', ə: 'e' };
const NICKNAMES: Record<string, string[]> = {
  Polaris: ['north star', 'pole star'],
  Sirius: ['dog star'],
  Venus: ['morning star', 'evening star'],
  Mars: ['red planet'],
  'Ursa Major': ['big dipper', 'plough', 'great bear'],
  'Ursa Minor': ['little dipper', 'little bear'],
  Crux: ['southern cross'],
  // Far better known than the constellation it is in, which comes second.
  'Andromeda Galaxy': ['andromeda'],
};
/** What some places on planets are called outside the official list. */
const ON_PLANETS: Record<string, string[]> = {
  'Statio Tranquillitatis': ['apollo 11', 'tranquility base', 'moon landing'],
  'Mare Tranquillitatis': ['sea of tranquility', 'sea of tranquillity'],
  'Mare Imbrium': ['sea of rains'],
  'Oceanus Procellarum': ['ocean of storms'],
  'Rima Hadley': ['hadley rille', 'apollo 15'],
  'Vallis Alpes': ['alpine valley'],
  'Olympus Mons': ['mount olympus'],
  'Valles Marineris': ['mariner valleys', 'grand canyon of mars'],
  Jezero: ['perseverance'],
  Gale: ['curiosity'],
};
const WELL_KNOWN = new Set([...Object.keys(ON_PLANETS), 'Tycho', 'Copernicus', 'Aristarchus', 'Noctis Labyrinthus', 'Hellas Planitia', 'Maxwell Montes', 'Caloris Planitia']);
/** The same for places on smaller worlds, with the world, because some names are found on several. */
const ON_SMALL_WORLDS: Record<string, readonly [body: string, ...also: string[]]> = {
  Stickney: ['Phobos'],
  'Loki Patera': ['Io', 'lava lake'],
  Prometheus: ['Io'],
  Pwyll: ['Europa'],
  Valhalla: ['Callisto'],
  Herschel: ['Mimas', 'death star'],
  'Baghdad Sulcus': ['Enceladus', 'tiger stripes'],
  'Ithaca Chasma': ['Tethys'],
  Odysseus: ['Tethys'],
  'Kraken Mare': ['Titan', 'kraken sea'],
  'Ligeia Mare': ['Titan'],
  Xanadu: ['Titan'],
  'Tombaugh Regio': ['Pluto', 'heart of pluto'],
  'Sputnik Planitia': ['Pluto'],
  'Wright Mons': ['Pluto'],
  Occator: ['Ceres', 'bright spots of ceres'],
  'Ahuna Mons': ['Ceres', 'ice volcano'],
  Rheasilvia: ['Vesta'],
};
/** Stars whose planets are talked about most. */
const NEAR_EARTHS = new Set(['TRAPPIST-1', 'Proxima Cen', '51 Peg', 'Kepler-186', 'Kepler-452', 'Kepler-16', 'HD 209458', 'HR 8799', 'tau Cet', 'LHS 1140', 'K2-18', '55 Cnc']);
/** Places closer than this, in degrees, with the same name are the same place. */
const SAME_PLACE = 0.1;

/** Lower case, without accents or punctuation, and with Greek letters spelled out. */
export function simplify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[α-ω]/g, (letter) => `${GREEK[letter] ?? letter} `)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[łøđðþßæœıħə]/g, (letter) => LETTERS[letter]!)
    .replace(/['’ʼ‘`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Everything that can be searched for. Parts of it arrive later than others. */
export class Catalogue {
  private readonly fixed: Entry[] = [];
  private stars: Entry[] = [];
  /** Stars with official names, by tile and place in it. */
  private readonly named = new Map<string, Entry>();
  private galaxies: Entry[] = [];
  private moreGalaxies: Entry[] = [];
  private towns: Entry[] = [];
  private onPlanets: Entry[] = [];
  private exoplanets: Entry[] = [];
  /** Names of stars by Hipparcos number, for those listed under one. */
  private readonly byHipparcos = new Map<number, Entry>();
  private readonly cities: Record<string, City>;

  constructor(bodies: { name: string; planet?: PlanetFacts }[], cities: Record<string, City>) {
    this.cities = cities;
    for (const { name, planet } of bodies) {
      const detail = name === 'Sun' ? 'Our star' : planet?.kind === 'moon' ? `Moon of ${planet.around}` : planet?.kind === 'dwarf planet' ? 'Dwarf planet' : planet?.kind === 'asteroid' ? 'Asteroid' : 'Planet';
      this.fixed.push(entry(name, say(detail), { kind: 'body', name }, name === 'Moon' || detail === 'Planet' || detail === 'Our star' ? 10 : 9.5));
    }
    this.fixed.push(entry('Milky Way', say('Our galaxy'), { kind: 'galaxy' }, 9));
    for (const { name, label, title, also } of THINGS) this.fixed.push(entry(label, say('Zoom in to its atoms'), { kind: 'thing', name }, 7.5, [title, say(title), `${label} atom`, 'atom', ...also, ...also.map((word) => say(word))]));
    for (const [name, part, also] of PARTS) this.fixed.push(entry(name, say('Zoom in to one'), { kind: 'thing', name: 'salt', part }, 7.4, [...also, ...also.map((word) => say(word))]));
    this.fixed.push(entry('Microscope', say('{0} things to zoom into', THINGS.length), { kind: 'city', key: MICROSCOPE }, 8.1, ['homestead', 'atoms', 'particles', 'sodyba']));
    for (const [key, { name }] of Object.entries(cities)) this.fixed.push(entry(name, say('City with real buildings'), { kind: 'city', key }, 8, [key], groundName(name)));
    for (const { name, localName, also = [], town, site, distance } of LANDMARKS) {
      this.fixed.push(entry(name, say(`Landmark in ${town}`), { kind: 'spot', title: name, ...site, metres: distance }, 5, [localName, ...also], groundName(name)));
    }
  }

  /** Constellations and stars with official names. */
  addNames({ stars, figures }: StarNames): void {
    this.stars = Object.keys(figures).map((name) => entry(name, say('Constellation'), { kind: 'constellation', name }, 6.5, [], figureName(name)));
    for (const [key, index, x, y, z, absolute, name] of stars) {
      if (!name) continue;
      const magnitude = absolute + 5 * Math.log10(Math.hypot(x, y, z) / 10);
      const star = entry(name, say('Star'), { kind: 'star', star: { key, index }, name }, 7 - 0.6 * magnitude);
      this.named.set(`${key}-${index}`, star);
      this.stars.push(star);
    }
  }

  /** Other names of stars, after the official ones. `codes` says where each Hipparcos star is, and `find` turns that into a star. */
  addDesignations({ constellations, stars }: Designations, codes: Uint32Array, find: (code: number) => StarRef | null): void {
    for (const [hip, letter, number, short, hd] of stars) {
      const ref = find(codes[hip] ?? 0);
      if (!ref) continue;
      const [constellation, genitive] = constellations[short] ?? ['', ''];
      const written = [letter && `${spelled(letter)} ${genitive}`, number && `${number} ${genitive}`, hd && `HD ${hd}`].filter(Boolean) as string[];
      const keys = written.map(simplify);
      // "Alpha Centauri" is what people call the first of a pair numbered 1 and 2.
      if (/\d$/.test(letter)) keys.push(simplify(`${spelled(letter).replace(/\d+$/, '')} ${genitive}`));
      for (const part of [letter && spelled(letter), number]) if (part && short) keys.push(simplify(`${part} ${short}`));

      let star = this.named.get(`${ref.key}-${ref.index}`);
      if (star) {
        star.keys.push(...keys);
        star.text = joined(star.keys);
      } else {
        star = entry(written[0]!, say('Star'), { kind: 'star', star: ref, name: written[0]! }, letter ? 3.6 : number ? 3.3 : 2.5, keys);
        this.stars.push(star);
      }
      if (constellation) star.detail = say('Star in {0}', inFigure(constellation));
      this.byHipparcos.set(hip, star);
    }
  }

  /** The best known galaxies, the largest on our sky first, and clusters of galaxies. */
  addGalaxies(rows: GalaxyRow[], clusters: string[]): void {
    this.galaxies = [
      ...rows.map((row, i) => galaxyEntry(row, 6.6 - 0.03 * i)),
      ...clusters.map((name) => entry(name, say(name.endsWith('Cluster') ? 'Cluster of galaxies' : 'Group of galaxies'), { kind: 'cluster', name }, 6)),
    ];
  }

  /** Thousands of others. */
  addMoreGalaxies(rows: GalaxyRow[]): void {
    this.moreGalaxies = rows.map((row) => galaxyEntry(row, 2.6));
  }

  addTowns(towns: Town[], countryName: (code: string) => string): void {
    const built = Object.values(this.cities);
    // Only the largest town of a name, which comes first, goes by that alone. The others are not called the same in other languages.
    const taken = new Set<string>();
    this.towns = towns
      .filter(([name, , , latitude, longitude]) => !built.some((city) => simplify(city.name) === simplify(name) && Math.hypot(city.home.latitude - latitude, city.home.longitude - longitude) < SAME_PLACE))
      .map(([name, country, state, latitude, longitude, people]) => {
        const where = [state, countryName(country)].filter(Boolean).join(', ');
        const largest = !taken.has(name);
        taken.add(name);
        const target: Target = { kind: 'spot', title: largest ? name : `${name} (${state || country})`, latitude, longitude, metres: viewOf(people) };
        return entry(name, where, target, Math.log10(Math.max(people, 1000)), [`${name} ${where}`], largest ? groundName(name) : name);
      });
  }

  addPlanetPlaces(places: PlanetPlace[]): void {
    this.onPlanets = places.map(([name, number, kind, latitude, longitude, across]) => {
      const body = BODIES_WITH_PLACES[number]!;
      const large = number < LARGE_BODIES;
      const where = [say(kind), say(`on ${body === 'Moon' ? 'the Moon' : body}`)];
      const detail = across > 0 ? say('{0} {1}, {2} across', ...where, length(across * 1000)) : where.join(' ');
      const target: Target = { kind: 'ground', body, title: name, latitude, longitude, metres: Math.min(4e6, Math.max(large ? 20_000 : 100, across * 1500)) };
      const [famousOn, ...also] = ON_SMALL_WORLDS[name] ?? [''];
      const known = large ? WELL_KNOWN.has(name) : famousOn === body;
      const fame = known ? 6.2 : (large ? 2.4 : 2.2) + Math.log10(Math.max(1, across)) / 2;
      return entry(name, detail, target, fame, [`${name} ${body}`, ...(large ? (ON_PLANETS[name] ?? []) : known ? also : [])], name);
    });
  }

  /** Planets of other stars, and the stars themselves. */
  addExoplanets(systems: PlanetSystem[]): void {
    this.exoplanets = systems.flatMap(({ host, otherName, planets }) => {
      const star = otherName || host;
      // Those with many planets are the best known.
      const fame = 2.7 + Math.min(planets.length, 8) / 8 + (NEAR_EARTHS.has(host) ? 2 : 0);
      return [
        { ...entry(star, planets.length === 1 ? say('Star with a known planet') : say('Star with {0} known planets', planets.length), { kind: 'planet system', planet: planets[0]!.name }, fame + 0.1, [host]), planets: planets.length },
        ...planets.map(({ name, title, year }) => entry(title, say('Planet of another star, found in {0}', year), { kind: 'exoplanet', planet: name }, fame, [name, `${title} exoplanet`])),
      ];
    });
  }

  search(text: string, most = 8): Result[] {
    const special = coordinates(text) ?? this.numbered(text);
    if (special) return [special];
    const wanted = simplify(text);
    if (!wanted) return [];
    const words = wanted.split(' ');
    const start = ` ${words[0]}`;
    const found: { entry: Entry; rank: number }[] = [];
    for (const list of [this.fixed, this.stars, this.galaxies, this.moreGalaxies, this.towns, this.onPlanets, this.exoplanets]) {
      for (const candidate of list) {
        // Nearly all candidates stop here.
        if (!candidate.text.includes(start)) continue;
        const rank = Math.min(...candidate.keys.map((key, i) => rankOf(key, i === 0, wanted, words)));
        if (rank < Infinity) found.push({ entry: candidate, rank });
      }
    }
    found.sort((a, b) => a.rank - b.rank || b.entry.fame - a.entry.fame);
    // A star with a name of its own is already in the list, but its planets are news.
    const systems = found.filter(({ entry }) => entry.target.kind === 'planet system');
    for (const { entry: system } of systems) {
      const same = found.find(({ entry }) => entry.target.kind === 'star' && system.keys.some((key) => entry.keys.includes(key)));
      if (!same) continue;
      found.splice(found.findIndex(({ entry }) => entry === system), 1);
      const { detail } = same.entry;
      same.entry = { ...same.entry, detail: system.planets === 1 ? say('{0}, with a known planet', detail) : say('{0}, with {1} known planets', detail, system.planets!), target: system.target };
    }
    return found.slice(0, most).map(({ entry: { name, detail, target } }) => ({ name, detail, target }));
  }

  /** A star by its number in a catalogue, which is only looked up once it is chosen. */
  private numbered(text: string): Result | null {
    const [, , hip] = /^\s*(hip|hipparcos)\s*(\d{1,6})\s*$/i.exec(text) ?? [];
    if (hip) {
      const known = this.byHipparcos.get(Number(hip));
      if (known) return { name: known.name, detail: `${known.detail}, Hipparcos ${hip}`, target: known.target };
      return { name: `Hipparcos ${hip}`, detail: say('Star by number'), target: { kind: 'numbered star', catalogue: 'Hipparcos', number: BigInt(hip) } };
    }
    const [, gaia] = /^\s*(?:gaia\s*(?:dr\s*4)?\s*)?(\d{9,19})\s*$/i.exec(text) ?? [];
    return gaia ? { name: `Gaia DR4 ${gaia}`, detail: say('Star by number'), target: { kind: 'numbered star', catalogue: 'Gaia', number: BigInt(gaia) } } : null;
  }
}

/** Things go by their English names in every language too. */
function entry(name: string, detail: string, target: Target, fame: number, others: string[] = [], shown = skyName(name)): Entry {
  const keys = [...new Set([shown, name, ...others, ...(NICKNAMES[name] ?? [])].map(simplify))].filter(Boolean);
  return { name: shown, detail, target, fame, keys, text: joined(keys) };
}

/** Galaxies go by their numbers too, written as "M31", "M 31" or "Messier 31". */
function galaxyEntry(row: GalaxyRow, fame: number): Entry {
  const [name, others, constellation, , , x, y, z] = row;
  const short = [name, ...others].flatMap((known) => {
    const [, list, number] = /^(Messier|NGC|IC|UGC|PGC) (\d+.*)$/.exec(known) ?? [];
    if (!list) return [];
    return list === 'Messier' ? [`M${number}`, `M ${number}`] : [`${list}${number}`];
  });
  const away = length(Math.hypot(x, y, z) * MEGAPARSEC);
  return entry(name, say('Galaxy in {0}, {1} away', inFigure(constellation), away), { kind: 'other galaxy', row }, fame, [...others, ...short]);
}

const joined = (keys: string[]) => ` ${keys.join(' ')}`;

/**
 * How well a name fits, best first: 0 for the very name, 1 if it starts that way, 2 if its
 * words do, in the same order. Other names than the usual one come after those, so that
 * "bet" means Betelgeuse before Rigel, which is also Beta Orionis. Infinity if it does not fit.
 */
function rankOf(key: string, usual: boolean, wanted: string, words: string[]): number {
  if (key === wanted) return 0;
  if (key.startsWith(wanted)) return usual ? 1 : 3;
  let next = 0;
  for (const part of key.split(' ')) if (next < words.length && part.startsWith(words[next]!)) next++;
  return next < words.length ? Infinity : usual ? 2 : 4;
}

/** "α1" becomes "Alpha1". Later stars in a constellation have plain letters, which stay as they are. */
function spelled(letter: string): string {
  const name = GREEK[letter[0]!];
  return name ? name[0]!.toUpperCase() + name.slice(1) + letter.slice(1) : letter;
}

/** Metres to look at a town from: far enough to see all of it, and near enough for the satellite picture to be sharp. */
function viewOf(people: number): number {
  return Math.round(Math.min(30_000, 6000 * (Math.max(people, 1000) / 100_000) ** 0.35) / 100) * 100;
}

function coordinates(text: string): Result | null {
  const [, latitude, longitude] = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*°?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*$/.exec(text)?.map(Number) ?? [];
  if (latitude === undefined || longitude === undefined || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { name: `${latitude}, ${longitude}`, detail: say('Place on Earth'), target: { kind: 'spot', title: null, latitude, longitude, metres: 1000 } };
}

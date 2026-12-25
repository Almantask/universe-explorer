import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Exoplanets, LANDMARKS, type GalaxyNames, type GalaxyRow, type StarNames, type StarRef } from '@universe/layers';
import { readGalaxies, readSearch, readStarList } from '../../../packages/layers/test/support';
import { language, speak, untranslated } from './language';
import { Catalogue, simplify, type Designations, type PlanetPlace, type Town } from './search';
import { CITIES } from './sources';
import { THINGS } from './things';

const json = <T>(bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)) as T;
const BODIES = ['Sun', 'Earth', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Moon'].map((name) => ({ name, planet: name === 'Sun' ? undefined : {} }));

let names: StarNames;
let keys: string[];
let catalogue: Catalogue;
const first = (text: string) => catalogue.search(text)[0];
const list = (text: string) => catalogue.search(text).map(({ name, detail }) => `${name} (${detail})`);

/** Everything there is to find, in the language of the moment. */
async function fill(): Promise<Catalogue> {
  const catalogue = new Catalogue(BODIES, CITIES);
  names = json(readStarList('names.json'));
  keys = Object.keys(json<{ nodes: object }>(readStarList('index.json')).nodes);
  const find = (code: number): StarRef | null => (code ? { key: keys[Math.floor((code - 1) / 32768)]!, index: (code - 1) % 32768 } : null);
  catalogue.addNames(names);
  catalogue.addDesignations(json<Designations>(readSearch('designations.json')), new Uint32Array(readSearch('hipparcos.bin')), find);
  const { galaxies, clusters } = json<GalaxyNames>(readGalaxies('names.json'));
  catalogue.addGalaxies(galaxies, clusters.map(([name]) => name));
  catalogue.addMoreGalaxies(json<GalaxyRow[]>(readSearch('galaxies.json')));
  const countries = new Intl.DisplayNames(language(), { type: 'region' });
  catalogue.addTowns(json<Town[]>(readSearch('towns.json')), (code) => countries.of(code) ?? code);
  catalogue.addPlanetPlaces(json<PlanetPlace[]>(readSearch('planets.json')));
  const exoplanets = new Exoplanets(async () => json(readStarList('planets.json')));
  await exoplanets.load();
  catalogue.addExoplanets(exoplanets.systems);
  return catalogue;
}

beforeAll(async () => {
  catalogue = await fill();
});

describe('search', () => {
  it('finds the things to zoom into, what atoms are made of, and where they are', () => {
    for (const { name, label } of THINGS) expect(first(label.toLowerCase()), label).toMatchObject({ target: { kind: 'thing', name } });
    for (const [text, part] of [['electron', 'electron'], ['atomic nucleus', 'nucleus'], ['proton', 'proton'], ['neutron', 'neutron'], ['quark', 'quark'], ['up quark', 'quark']] as const) expect(first(text), text).toMatchObject({ target: { kind: 'thing', part } });
    // Cells have one too, and both are on the list.
    expect(list('nucleus')).toEqual(expect.arrayContaining(['Nucleus of an atom (Zoom in to one)', expect.stringContaining('White blood cell')]));
    for (const text of ['microscope', 'homestead', 'atoms']) expect(first(text), text).toMatchObject({ name: 'Microscope' });
  });

  it('finds everything in the Solar System, and the galaxy', () => {
    for (const { name } of BODIES) expect(first(name.toLowerCase())).toMatchObject({ name, target: { kind: 'body', name } });
    expect(first('milky')?.target).toEqual({ kind: 'galaxy' });
  });

  it('finds every named star and constellation by its own name', () => {
    const wrong: string[] = [];
    for (const [key, index, , , , , name] of names.stars) {
      if (!name) continue;
      const found = catalogue.search(name).some(({ target }) => (target.kind === 'star' && target.star.key === key && target.star.index === index) || target.kind === 'planet system');
      if (!found) wrong.push(name);
    }
    for (const name of Object.keys(names.figures)) if (!catalogue.search(name).some(({ target }) => target.kind === 'constellation' && target.name === name)) wrong.push(name);
    expect(wrong).toEqual([]);
  });

  it('knows the other names of stars', () => {
    for (const text of ['Alpha Canis Majoris', 'α CMa', 'alpha cma', '9 Canis Majoris', 'HD 48915', 'hip 32349', 'dog star', 'SIRIUS']) expect(first(text)?.name, text).toBe('Sirius');
    for (const text of ['alpha centauri', 'α Cen', 'HIP71683']) expect(first(text)?.name, text).toBe('Rigil Kentaurus');
    for (const text of ['tau ceti', 'τ Cet', '52 ceti', 'HD 10700', 'Hipparcos 8102']) expect(first(text), text).toMatchObject({ name: 'Tau Ceti' });
    expect(first('61 cygni')).toMatchObject({ name: '61 Cygni', detail: 'Star in Cygnus' });
    expect(first('north star')?.name).toBe('Polaris');
    expect(first('big dipper')?.name).toBe('Ursa Major');
  });

  it('finds galaxies by name and by every way of writing their numbers', () => {
    for (const text of ['Andromeda Galaxy', 'andromeda gal', 'M31', 'm 31', 'Messier 31', 'NGC 224', 'ngc224']) expect(first(text)?.name, text).toBe('Andromeda Galaxy');
    expect(first('m31')?.detail).toBe('Galaxy in Andromeda, 2.44 million light-years away');
    // The galaxy first, then the constellation. For the lesser known galaxies it is the other way around.
    expect(list('andromeda').slice(0, 2)).toEqual(['Andromeda Galaxy (Galaxy in Andromeda, 2.44 million light-years away)', 'Andromeda (Constellation)']);
    expect(list('triangulum')[0]).toBe('Triangulum (Constellation)');
    expect(first('m87')).toMatchObject({ name: 'Messier 87', target: { kind: 'other galaxy' } });
    expect(first('sombrero')?.name).toBe('Sombrero Galaxy');
    expect(first('IC 1101')?.name ?? 'missing').toMatch(/^(IC 1101|missing)$/);
    expect(first('NGC 262')?.target).toMatchObject({ kind: 'other galaxy' });
    expect(first('virgo cl')).toMatchObject({ name: 'Virgo Cluster', target: { kind: 'cluster', name: 'Virgo Cluster' } });
    expect(list("stephan's")[0]).toBe("Stephan's Quintet (Group of galaxies)");
  });

  it('takes catalogue numbers', () => {
    expect(first('Gaia DR4 5853498713190525696')?.target).toEqual({ kind: 'numbered star', catalogue: 'Gaia', number: 5853498713190525696n });
    expect(first(' 5853498713190525696 ')?.target).toMatchObject({ number: 5853498713190525696n });
    expect(first('hip 1')?.target).toEqual({ kind: 'numbered star', catalogue: 'Hipparcos', number: 1n });
    // Numbers in earlier releases may belong to other stars.
    expect(list('Gaia DR3 5853498713190525696')).toEqual([]);
  });

  it('finds towns, with or without accents, the largest first', () => {
    expect(first('Birštonas')?.target).toEqual({ kind: 'city', key: 'birstonas' });
    expect(first('birstonas')?.target).toEqual({ kind: 'city', key: 'birstonas' });
    for (const text of ['Plungė', 'plunge', 'PLUNGĖ']) expect(list(text)).toEqual(['Plungė (City with real buildings)']);
    expect(first('são paulo')).toMatchObject({ name: 'São Paulo', detail: 'Brazil' });
    expect(first('sao pau')).toMatchObject({ name: 'São Paulo' });
    expect(list('paris').slice(0, 2)).toEqual(['Paris (France)', 'Paris (TX, United States)']);
    expect(first('paris tx')).toMatchObject({ detail: 'TX, United States' });
    expect(first('Kaunas')).toMatchObject({ detail: 'Lithuania', target: { kind: 'spot', title: 'Kaunas' } });
    // The city comes before what is named after it.
    expect(list('Vilnius')[0]).toBe('Vilnius (City with real buildings)');
  });

  it('finds landmarks in English and in Lithuanian, with or without accents', () => {
    for (const { name, localName, site, distance } of LANDMARKS) {
      const plain = localName.normalize('NFD').replace(/\p{M}/gu, '');
      for (const text of [name, name.toLowerCase(), localName, plain]) expect(first(text), text).toMatchObject({ name, target: { kind: 'spot', title: name, ...site, metres: distance } });
    }
    expect(first('apžvalgos bokštas')).toMatchObject({ name: 'Birštonas Observation Tower', detail: 'Landmark in Birštonas' });
    expect(first('gedimino pilies bokstas')).toMatchObject({ detail: 'Landmark in Vilnius' });
    expect(first('ausros vartai')).toMatchObject({ name: 'Gate of Dawn', detail: 'Landmark in Vilnius' });
    expect(first('televizijos bokstas')).toMatchObject({ detail: 'Landmark in Vilnius' });
    expect(first('oginskio rumai')).toMatchObject({ name: 'Oginski Palace', detail: 'Landmark in Plungė' });
  });

  it('finds places on the Moon and planets, also by what they are famous for', () => {
    expect(first('tycho')).toMatchObject({ name: 'Tycho', detail: 'Crater on the Moon, 85.3 km across', target: { kind: 'ground', body: 'Moon', title: 'Tycho' } });
    expect(first('olympus mons')).toMatchObject({ name: 'Olympus Mons', target: { kind: 'ground', body: 'Mars' } });
    expect(first('sea of tranquility')).toMatchObject({ name: 'Mare Tranquillitatis' });
    expect(first('apollo 11')).toMatchObject({ name: 'Statio Tranquillitatis' });
    expect(first('hadley rille')).toMatchObject({ target: { body: 'Moon', latitude: expect.closeTo(25.7, 0), longitude: expect.closeTo(3.2, 0) } });
  });

  it('finds planets of other stars and their stars, by every way of writing them', () => {
    expect(first('trappist-1 e')).toMatchObject({ name: 'TRAPPIST-1 e', target: { kind: 'exoplanet', planet: 'TRAPPIST-1 e' } });
    expect(first('trappist')).toMatchObject({ name: 'TRAPPIST-1', detail: 'Star with 7 known planets', target: { kind: 'planet system' } });
    for (const text of ['51 peg b', '51 Pegasi b']) expect(first(text), text).toMatchObject({ name: '51 Pegasi b', target: { planet: '51 Peg b' } });
    // One entry for a star that is in the list already.
    expect(list('proxima centauri').filter((name) => name.startsWith('Proxima Centauri ('))).toEqual(['Proxima Centauri (Star, with 2 known planets)']);
    expect(first('epsilon eridani')).toMatchObject({ name: 'Ran', target: { kind: 'planet system' } });
  });

  it('takes coordinates', () => {
    expect(first('27.9881, 86.925')?.target).toMatchObject({ kind: 'spot', latitude: 27.9881, longitude: 86.925 });
    expect(first('-33.86 151.21')?.target).toMatchObject({ latitude: -33.86, longitude: 151.21 });
    expect(list('91, 4')).toEqual([]);
  });

  it('puts the best known first while a name is still being typed', () => {
    expect(first('m')?.name).toMatch(/^(Mars|Mercury|Moon)$/);
    expect(first('sat')?.name).toBe('Saturn');
    expect(first('bet')?.name).toBe('Betelgeuse');
    expect(first('lond')?.name).toBe('London');
    expect(catalogue.search('a')).toHaveLength(8);
    expect(catalogue.search('')).toEqual([]);
    expect(catalogue.search(' ?! ')).toEqual([]);
    expect(catalogue.search('zzzzzz')).toEqual([]);
  });

  it('answers fast enough to follow typing', () => {
    const times = ['s', 'st', 'san', 'alpha c', 'new york', 'x'].map((text) => {
      // The best of a few, since other programs can hold up any one of them.
      const tries = [1, 2, 3, 4, 5].map(() => {
        const start = performance.now();
        catalogue.search(text);
        return performance.now() - start;
      });
      return Math.min(...tries);
    });
    console.info(`search takes up to ${Math.max(...times).toFixed(1)} ms`);
    expect(Math.max(...times)).toBeLessThan(60);
  });
});

describe('search in Lithuanian', () => {
  let english: Catalogue;
  beforeAll(async () => {
    english = catalogue;
    await speak('lt');
    untranslated.clear();
    catalogue = await fill();
  });
  afterAll(async () => {
    catalogue = english;
    await speak('en');
  });

  it('has every kind of thing in Lithuanian', () => expect([...untranslated]).toEqual([]));

  it('finds things by their Lithuanian and by their English names', () => {
    for (const [text, name] of [
      ['žemė', 'Žemė'], ['earth', 'Žemė'], ['saule', 'Saulė'], ['menulis', 'Mėnulis'], ['paukščių takas', 'Paukščių Takas'], ['milky way', 'Paukščių Takas'],
      ['grizulo ratai', 'Didieji Grįžulo Ratai'], ['big dipper', 'Didieji Grįžulo Ratai'], ['orionas', 'Orionas'], ['šiaurinė žvaigždė', 'Šiaurinė žvaigždė'], ['polaris', 'Šiaurinė žvaigždė'], ['sirijus', 'Sirijus'],
      ['andromedos galaktika', 'Andromedos galaktika'], ['m31', 'Andromedos galaktika'], ['mergelės spiečius', 'Mergelės spiečius'],
      ['londonas', 'Londonas'], ['london', 'Londonas'], ['paryžius', 'Paryžius'], ['mazeikiai', 'Mažeikiai'], ['katedros varpine', 'Katedros varpinė'], ['gate of dawn', 'Aušros Vartai'],
      ['druska', 'Druska'], ['salt', 'Druska'], ['elektronas', 'Elektronas'], ['quark', 'Kvarkas'], ['mikroskopas', 'Mikroskopas'], ['sodyba', 'Mikroskopas'],
    ]) expect(first(text!), text).toMatchObject({ name });
  });

  it('says what it found, and leads to the same places', () => {
    expect(list('m31')[0]).toBe('Andromedos galaktika (Galaktika Andromedos žvaigždyne, atstumas 2,44 mln. šviesmečių)');
    expect(first('tycho')).toMatchObject({ name: 'Tycho', detail: 'Krateris Mėnulyje, skersmuo 85,3 km', target: { kind: 'ground', body: 'Moon', title: 'Tycho' } });
    expect(first('trappist')).toMatchObject({ detail: 'Žvaigždė, žinomų planetų: 7', target: { kind: 'planet system' } });
    expect(first('sirijus')).toMatchObject({ detail: 'Žvaigždė Didžiojo Šuns žvaigždyne', target: { kind: 'star', name: 'Sirius' } });
    expect(first('londonas')).toMatchObject({ detail: 'Jungtinė Karalystė', target: { kind: 'spot', title: 'London' } });
    // Those named after it are called what they are called there.
    expect(list('paris').slice(0, 2)).toEqual(['Paryžius (Prancūzija)', 'Paris (TX, Jungtinės Valstijos)']);
    expect(first('paris tx')?.target).toMatchObject({ title: 'Paris (TX)' });
  });
});

it('ignores case, accents and punctuation', () => {
  expect(simplify("  Barnard's Star ")).toBe('barnards star');
  expect(simplify('Łódź')).toBe('lodz');
  expect(simplify('α1 Cen')).toBe('alpha 1 cen');
});

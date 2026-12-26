import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCosmos, MEGAPARSEC, Navigator, type Focus } from '@universe/engine';
import { Ephemeris, Exoplanets, LANDMARKS, type Galaxies, type Stars } from '@universe/layers';
import { loadAround, testEarth, testGalaxies, testStars } from '../../../packages/layers/test/support';
import { Teller, tellOf, type Fact } from './facts';
import { FACTS as ENGLISH } from './facts/english';
import { FACTS as LITHUANIAN } from './facts/lithuanian';
import { Garden } from './garden';
import { speak } from './language';
import { PlaceholderWorld } from './placeholder/world';
import { readExoplanets } from './sources';
import { ELEMENTS, INSIDE_STEPS, THINGS } from './things';
import { exoplanetByName } from './travel';
import { whereabouts, type Whereabouts } from './whereabouts';
import { large, lookBack, workedOut } from './workedOut';

const SITE = { latitude: 52.36936, longitude: 4.90122 };
const TIME = new Date('2027-06-01T10:00:12Z');
/** So many there are at least, wherever one is. */
const ENOUGH = 4;

let world: PlaceholderWorld;
let navigator: Navigator;
let stars: Stars;
let galaxies: Galaxies;
let home: Focus;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (path: string) => new Response(readFileSync(new URL(`../public${path}`, import.meta.url))));
  const earth = testEarth(() => 1.5);
  [stars, galaxies] = await Promise.all([testStars(), testGalaxies((key) => 'r07070707070707'.startsWith(key.slice(0, 5))), loadAround(earth, SITE, 1)]);
  const ephemeris = new Ephemeris(TIME);
  const tree = createCosmos(ephemeris.earth());
  world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris, exoplanets: new Exoplanets(readExoplanets) });
  world.garden = new Garden(tree, earth);
  world.garden.settle();
  home = world.focusOn(earth.spotAt(SITE), 'the Rembrandt House');
  navigator = new Navigator({ tree, world, home: { focus: home, logDistance: 2, yaw: 0.45, pitch: 0.42 } });
}, 60_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await speak('en');
});

const body = (name: string) => world.bodies.find((one) => one.name === name)!;
const thing = (name: string) => world.focusOnPlace({ kind: 'thing', thing: world.garden!.get(name)!, atom: null });

/** Where one is after going somewhere, and all there is to tell there. */
function visit(focus: Focus, log: number): { where: Whereabouts; told: Fact[] } {
  navigator.focusOn(focus);
  navigator.jumpTo(log);
  const pose = navigator.update(0);
  const where = whereabouts(world, navigator, pose);
  return { where, told: tellOf(ENGLISH, where.topics, workedOut(world, where, pose, TIME)) };
}

describe('the facts', () => {
  it('are the same in both languages, and short', () => {
    expect(Object.keys(LITHUANIAN)).toEqual(Object.keys(ENGLISH));
    for (const [topic, facts] of Object.entries(ENGLISH)) expect(LITHUANIAN[topic], topic).toHaveLength(facts.length);
    for (const all of [ENGLISH, LITHUANIAN]) {
      const texts = Object.values(all).flat();
      expect(new Set(texts).size).toBe(texts.length);
      expect(texts.length).toBeGreaterThan(600);
      for (const text of texts) {
        expect(text).toMatch(/^[„“\p{Lu}\d].{25,}[.!?][“”]?$/u);
        expect(text.length, text).toBeLessThanOrEqual(175);
      }
    }
    // The numbers in them too, apart from decades, which Lithuanian counts in words.
    const numbers = (text: string) => (text.replace(/\d{3}0(s|-ų)/g, '').match(/\d+(?:[.,\s\u00a0]\d+)*/g) ?? []).map((written) => written.replace(/\D/g, '')).filter((digits) => digits.length > 2).sort().join();
    const differ = Object.keys(ENGLISH).flatMap((topic) => ENGLISH[topic]!.flatMap((text, i) => (numbers(text) === numbers(LITHUANIAN[topic]![i]!) ? [] : [`${text} | ${LITHUANIAN[topic]![i]}`])));
    expect(differ).toEqual([]);
  });

  it('cover every body, monument, thing with all of its steps, element and particle', () => {
    const topics = [
      ...world.bodies.map(({ name }) => name),
      ...LANDMARKS.map(({ id }) => id),
      ...THINGS.flatMap(({ name, steps }) => [`thing ${name}`, ...steps.slice(1).map((_, i) => `step ${name} ${i + 1}`)]),
      ...Object.keys(ELEMENTS).map((element) => `atom ${element}`),
      ...Object.keys(INSIDE_STEPS).filter((kind) => kind !== 'quark'),
    ];
    expect(topics.length).toBeGreaterThan(150);
    expect(topics.filter((topic) => !ENGLISH[topic])).toEqual([]);
  });

  it('never repeat while there is something new, also after a visit elsewhere', () => {
    const facts = (topic: string, count: number) => Array.from({ length: count }, (_, i): Fact => ({ id: `${topic} ${i}`, text: `${topic} ${i}` }));
    const [mars, general] = [facts('Mars', 3), facts('planets', 2)];
    const teller = new Teller();
    const next = (all: Fact[]) => teller.next(all)!.id;
    expect([next([...mars, ...general]), next([...mars, ...general])]).toEqual(['Mars 0', 'Mars 1']);
    expect([next(general), next(general)]).toEqual(['planets 0', 'planets 1']);
    expect(next([...mars, ...general])).toBe('Mars 2');
    // Then it starts over, but never with the same one twice in a row.
    expect([next([...mars, ...general]), next([...mars, ...general])]).toEqual(['Mars 0', 'Mars 1']);
    expect([next(facts('only', 1)), next(facts('only', 1))]).toEqual(['only 0', 'only 0']);
    expect(teller.next([])).toBeNull();
  });
});

describe('where one is', () => {
  it('goes from a house to the oldest light', () => {
    const names = [0.9, 3, 4.3, 7.5, 10, 11.5, 12.5, 14, 17, 20.5, 22, 24, 26.5].map((log) => visit(home, log).where.name);
    expect(names).toEqual([
      'The Rembrandt House', 'The Rembrandt House', 'Amsterdam', 'Earth', 'Solar System', 'Asteroid belt', 'Solar System', 'Beyond Neptune', 'Among the stars', 'Milky Way', 'Our group of galaxies', 'Among the galaxies', 'The whole universe',
    ]);
  });

  it('has a name and enough to tell at everything that can be gone to', async () => {
    const planet = (await exoplanetByName(world, 'TRAPPIST-1 e'))!;
    const giant = (await exoplanetByName(world, 'WASP-12 b'))!;
    const places: [Focus, number][] = [
      ...world.bodies.map((one): [Focus, number] => [world.focusOnBody(one), Math.log10(one.radiusMetres * 4)]),
      [world.focusOnGround(body('Moon'), new Vector3(0.7, -0.14, -0.69).normalize(), 'Tycho'), 5],
      [world.focusOnPlace(planet), 7.6],
      [world.focusOnPlace(giant), 8.6],
      ...['Sirius', 'Proxima Centauri', 'Betelgeuse', 'Alcyone', 'Dubhe', 'Mintaka', 'Vega'].map((name): [Focus, number] => [world.focusOnStar(stars.named(name)!), 11]),
      ...galaxies.famous.map(({ galaxy }): [Focus, number] => [world.focusOnGalaxy(galaxy), 21.3]),
      ...galaxies.clusters.map((cluster): [Focus, number] => [world.focusOnCluster(cluster), 23]),
      [world.focusOnMilkyWay(), 21.3],
      [world.focusOnGalaxy(galaxies.largest(new Vector3(40, 25, 10), 0)!), 21.5],
      [world.focusOnImaginedStar(galaxies.famous[0]!.galaxy, 1234), 10],
      ...LANDMARKS.map(({ site, name }): [Focus, number] => [world.focusOn(world.earth.spotAt(site), name), 1.6]),
      ...THINGS.flatMap(({ name }) => [0, -2, -3, -4, -5, -6, -7, -8, -9, -10, -12, -14, -15].map((log): [Focus, number] => [thing(name), log])),
    ];
    for (const [focus, log] of places) {
      const { where, told } = visit(focus, log);
      expect(where.name, focus.name).toMatch(/^\S.+/);
      expect(told.length, `${focus.name} at ${log}: ${where.topics}`).toBeGreaterThanOrEqual(ENOUGH);
      expect(new Set(told.map(({ id }) => id)).size, focus.name).toBe(told.length);
      // The first is about just this, and not about anything like it.
      expect(told[0]!.id.startsWith(where.topics.find((topic) => ENGLISH[topic])!), focus.name).toBe(true);
    }
  }, 60_000);

  it('knows the steps into things, down to the quarks', () => {
    const at = (name: string, log: number) => visit(thing(name), log).where.topics[0];
    expect([0.3, -3, -6.6, -8, -10.3, -12.5, -14.8].map((log) => at('salt', log))).toEqual(['thing salt', 'step salt 1', 'step salt 2', 'step salt 3', 'atom Na', 'nucleus', 'proton']);
    expect([-1.7, -4, -5, -6.7, -8].map((log) => at('blood', log))).toEqual(['step blood 1', 'step blood 2', 'step blood 3', 'step blood 4', 'step blood 5']);
    // How large it all is comes along.
    expect(visit(thing('blood'), -5).where.topics).toContain('size -5');
  });

  it('tells about monuments by their name, and about cities beside them', () => {
    const cathedral = LANDMARKS.find(({ id }) => id === 'vilnius-cathedral')!;
    expect(visit(world.focusOn(world.earth.spotAt(cathedral.site), cathedral.name), 1.8).where).toMatchObject({ id: 'vilnius-cathedral', name: 'Vilnius Cathedral', topics: ['vilnius-cathedral', 'city vilnius', 'building'] });
    expect(visit(world.focusOn(world.earth.spotAt({ latitude: 48.8584, longitude: 2.2945 }), 'Paris'), 2).where.topics).toEqual(['ground', 'Earth']);
  });

  it('goes by where one is while flying', () => {
    visit(world.focusOnBody(body('Mars')), 7);
    navigator.takeOff();
    const pose = navigator.update(0);
    expect(whereabouts(world, navigator, pose).name).toBe('Mars');
    navigator.focusOn(home);
    navigator.jumpTo(2);
    navigator.takeOff();
    expect(whereabouts(world, navigator, navigator.update(0)).name).toBe('Amsterdam');
    navigator.focusOn(home);
  });
});

describe('what is worked out', () => {
  const told = (focus: Focus, log: number) => visit(focus, log).told.map(({ text }) => text).join('\n');

  it('knows how long light has been on its way', () => {
    // Redshift 1 is 3400 Mpc away, and its light 7.9 billion years old. Redshift 0.1 is 432 Mpc and 1.35 billion.
    expect(lookBack(3400) / 1e9).toBeCloseTo(7.9, 0);
    expect(lookBack(432) / 1e9).toBeCloseTo(1.35, 1);
    expect(lookBack(0.77) / 1e6).toBeCloseTo((0.77 * MEGAPARSEC) / 9.4607e15 / 1e6, 1);
    expect(lookBack(13_000) / 1e9).toBeGreaterThan(13);
    expect(lookBack(1e6) / 1e9).toBeLessThan(13.9);
  });

  it('says what is true for just this place', async () => {
    expect(told(world.focusOnBody(body('Mars')), 7.2)).toMatch(/Somebody who turns 40 on Earth would only turn 21 here/);
    expect(told(world.focusOnBody(body('Sun')), 9.5)).toMatch(/Light needs 8 minutes from here to the Earth/);
    expect(told(world.focusOnStar(stars.named('Betelgeuse')!), 12)).toMatch(/would reach beyond the orbit of Mars/);
    expect(told(world.focusOnStar(stars.named('Proxima Centauri')!), 10)).toMatch(/The light from here that now reaches the Earth set out in about 2023\./);
    expect(told(world.focusOnGalaxy(galaxies.famous.find(({ name }) => name === 'Andromeda Galaxy')!.galaxy), 21)).toMatch(/set out about 2\.\d million years ago\. There were no people like us yet/);
    expect(told((await exoplanetByName(world, 'Kepler-16 b').then((place) => world.focusOnPlace(place!)))!, 8.5)).toMatch(/This planet has two suns/);
    // The Earth turns more slowly under Amsterdam than at the equator, and in June the days are long there.
    expect(told(home, 2)).toMatch(/turning you round at 1,020 km\/h[^]*up for about 16 hours here\. At noon it stands 60° above/);
  });

  it('uses the endings that go with a number', async () => {
    await speak('lt');
    expect(told(world.focusOnBody(body('Mars')), 7.2)).toMatch(/čia sueitų tik 21 metai/);
    expect(told(world.focusOnBody(body('Jupiter')), 8.5)).toMatch(/čia sueitų tik 3 metai/);
    expect(told(world.focusOnStar(stars.named('Betelgeuse')!), 12)).toMatch(/skristų maždaug \d,\d\smln\. metų/);
    expect([large(1500), large(2.34e6), large(5e9), large(7e13)]).toEqual(['1\u00a0500', '2,3\u00a0mln.', '5\u00a0mlrd.', '70\u00a0trln.']);
    await speak('en');
    expect([large(1500), large(2.34e6), large(5e9), large(7e13)]).toEqual(['1,500', '2.3 million', '5 billion', '70 trillion']);
  });
});

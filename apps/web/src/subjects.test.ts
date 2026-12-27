import { appendFileSync, readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCosmos, locate, Navigator, pixelsPerRadian, projectToScreen, rebase, SUN_IN_GALAXY, type Focus, type ViewState } from '@universe/engine';
import { Ephemeris, Exoplanets, LANDMARKS, type Earth, type Galaxies, type Galaxy, type Stars } from '@universe/layers';
import { VIEWPORT } from '../../../packages/engine/test/gpu';
import { loadAround, testEarth, testGalaxies, testStars } from '../../../packages/layers/test/support';
import { describe as describeSubject, findOut, type Details } from './details';
import { linkTo, NotHere, openLink, readLink, writeLink } from './link';
import { explain, topicOf } from './explained';
import { speak, untranslated } from './language';
import { insideOf } from './particles';
import { exoplanetByName, travel } from './travel';
import { PHOTOS } from './landmarkPhotos';
import { readExoplanets } from './sources';
import { Garden } from './garden';
import { PlaceholderWorld } from './placeholder/world';
import type { Place, Subject } from './subjects';

/** The Rembrandt House in Amsterdam. */
const SITE = { latitude: 52.36936, longitude: 4.90122 };
const TIME = new Date('2027-06-01T10:00:12.345Z');

let earth: Earth;
let stars: Stars;
let galaxies: Galaxies;
const exoplanets = new Exoplanets(readExoplanets);
let farPlanet: Place;

interface App {
  world: PlaceholderWorld;
  navigator: Navigator;
  ready: { stars: Promise<void>; galaxies: Promise<void> };
}

/** The app as it is just after the page has loaded, without the drawing. */
function openApp(ground: Earth): App {
  const ephemeris = new Ephemeris(TIME);
  const tree = createCosmos(ephemeris.earth());
  const world = new PlaceholderWorld({ tree, earth: ground, stars, galaxies, ephemeris, exoplanets });
  world.garden = new Garden(tree, ground);
  world.garden.settle();
  const navigator = new Navigator({ tree, world, home: { focus: world.focusOn(ground.spotAt(SITE), 'the Rembrandt House'), logDistance: 25.1, yaw: 0.45, pitch: 0.42 } });
  return { world, navigator, ready: { stars: Promise.resolve(), galaxies: Promise.resolve() } };
}

let app: App;

beforeAll(async () => {
  earth = testEarth(() => 1.5);
  [stars, galaxies] = await Promise.all([testStars(), testGalaxies((key) => 'r07070707070707'.startsWith(key.slice(0, 5))), loadAround(earth, SITE, 2)]);
}, 60_000);

beforeEach(async () => {
  // The app asks for its own files by their address.
  vi.stubGlobal('fetch', async (path: string) => new Response(readFileSync(new URL(`../public${path}`, import.meta.url))));
  app = openApp(earth);
  earth.daylight = true;
  stars.showFigures = true;
  farPlanet = (await exoplanetByName(app.world, 'TRAPPIST-1 e'))!;
});
afterEach(() => vi.unstubAllGlobals());

const body = (name: string) => app.world.bodies.find((one) => one.name === name)!;
const famous = (name: string): Galaxy => galaxies.famous.find((one) => one.name === name)!.galaxy;

/** How far things nearby move on the screen between two views, in pixels. The two need not share any objects. */
function shift(a: App, b: App): number {
  // The things near the house may stand elsewhere, and their frame with them, so measure from the Earth.
  const seen = ({ world, navigator: { pose } }: App) => (pose.frame.isWithin(world.garden!.frame) ? rebase(world.tree, pose, world.tree.get('planet')) : pose);
  const [before, after] = [seen(a), seen(b)];
  expect(after.frame.id).toBe(before.frame.id);
  const scale = pixelsPerRadian(VIEWPORT);
  const moved = (after.position.distanceTo(before.position) * before.frame.metresPerUnit) / a.world.clearance(before);
  return (moved + after.orientation.angleTo(before.orientation)) * scale;
}

/** Sends the current view to somebody whose page has only just opened, and returns that page. */
async function send(ground = testEarth(() => 1.5)): Promise<{ other: App; link: string }> {
  const link = writeLink(await linkTo(app));
  // As the address bar would hold it.
  const { hash } = new URL(`https://example.org/?time=${TIME.toISOString()}#${link}`);
  const other = openApp(ground);
  (await openLink(other, readLink(hash)!))(false);
  return { other, link };
}

/** Everything that can be gone to, once each, with a distance to see it from as log10 of metres. */
function places(): Record<string, [Focus, number]> {
  const { world } = app;
  const hip = Array.from({ length: 40 }, (_, i) => stars.named(['Sirius', 'Vega', 'Rigil Kentaurus', 'Canopus', 'Capella'][i % 5]!)!).find((star) => stars.catalogueOf(star) === 'Hipparcos')!;
  const proxima = stars.named('Proxima Centauri')!;
  const wall = earth.spotAt(SITE);
  const outside = wall.position.clone().addScaledVector(new Vector3(0, -1, 0).applyQuaternion(wall.axes), 4);
  const street = earth.spotAt(locate(outside));
  return {
    'the Sun': [world.focusOnBody(body('Sun')), 9.8],
    Earth: [world.focusOnBody(body('Earth')), 7.5],
    'the Moon': [world.focusOnBody(body('Moon')), 7.1],
    Saturn: [world.focusOnBody(body('Saturn')), 9],
    'a spot on Mars': [world.focusOnGround(body('Mars'), new Vector3(0.3, -0.5, 0.6).normalize()), 4.4],
    'a crater': [world.focusOnGround(body('Moon'), new Vector3(0.7, -0.14, -0.69).normalize(), 'Tycho'), 5],
    'a planet of another star': [world.focusOnPlace(farPlanet), 7.6],
    'a planet of another star, from far away': [world.focusOnPlace(farPlanet), 10.5],
    'a building': [world.focusOn(wall), 1.3],
    'a named building': [world.focusOn(wall, 'Žvėrynas, 5 & co (100%) #1'), 2.2],
    'a street': [world.focusOn(street), 0.9],
    'a Gaia star': [world.focusOnStar(proxima), 9],
    'a Hipparcos star': [world.focusOnStar(hip), 10.5],
    'the Milky Way': [world.focusOnMilkyWay(), 21.3],
    'a famous galaxy': [world.focusOnGalaxy(famous('Triangulum Galaxy')), 21],
    'an unnamed galaxy': [world.focusOnGalaxy(galaxies.largest(new Vector3(40, 25, 10), 0)!), 22],
    'a cluster': [world.focusOnCluster(galaxies.clusters.find(({ name }) => name === 'Virgo Cluster')!), 23.2],
    'an imagined star': [world.focusOnImaginedStar(famous('Andromeda Galaxy'), 1234), 10],
  };
}

describe('links', () => {
  it('reopen every kind of place at the same angle, without anything moving on the screen', async () => {
    let longest = 0;
    for (const name of Object.keys(places())) {
      app = openApp(earth);
      const [focus, log] = places()[name]!;
      app.navigator.focusOn(focus);
      app.navigator.jumpTo(log);
      app.navigator.turnBy(0.7, 0.3);
      app.navigator.update(0);
      await stars.ready(stars.named('Proxima Centauri')!);
      const { other, link } = await send();
      longest = Math.max(longest, link.length);
      expect(other.navigator.mode, name).toBe('orbit');
      expect(other.navigator.logDistance, name).toBeCloseTo(log, 7);
      expect(shift(app, other), `${name}: ${link}`).toBeLessThan(0.5);
      expect(await nameOf(other.navigator.focus), name).toBe(await nameOf(app.navigator.focus));
      expect(other.world.placeOf(other.navigator.focus).kind, name).toBe(app.world.placeOf(focus).kind);
    }
    expect(longest).toBeLessThan(250);
  }, 60_000);

  it('reopen the house from every distance', async () => {
    for (const log of [0.05, 1, 2.5, 5, 7.3, 11, 14, 18, 20.9, 23, 25.1, 27]) {
      app.navigator.jumpTo(log);
      const { other } = await send();
      expect(shift(app, other), `10^${log} m`).toBeLessThan(0.5);
    }
  }, 60_000);

  it('reopen a thing, an atom of it and every particle in that', async () => {
    const garden = app.world.garden!;
    const salt = garden.get('salt')!;
    const chlorine = salt.crystal.atom([2, -1, 0], 4)!;
    const parts: [string, Focus, number][] = [
      ['salt', app.world.focusOnThing(salt), -3],
      ['an atom', app.world.focusOnThing(salt, chlorine), -9.4],
      ['a nucleus', app.world.focusOnThing(salt, chlorine, { kind: 'nucleus' }), -13.5],
      ['a proton', app.world.focusOnThing(salt, chlorine, { kind: 'nucleon', index: 7 }), -14.6],
      ['a quark', app.world.focusOnThing(salt, chlorine, { kind: 'quark', index: 22 }), -17],
      ['an electron', app.world.focusOnThing(salt, chlorine, { kind: 'electron', index: 900 }), -17],
    ];
    for (const [name, focus, log] of parts) {
      app.navigator.focusOn(focus);
      app.navigator.jumpTo(log);
      app.navigator.turnBy(0.4, 0.2);
      app.navigator.update(0);
      const { other, link } = await send();
      other.navigator.update(0);
      expect(other.world.garden!.wanted, name).toBe(true);
      expect(other.navigator.logDistance, `${name}: ${link}`).toBeCloseTo(log, 6);
      expect(other.navigator.pose.frame.id, name).toBe(app.navigator.pose.frame.id);
      expect(other.navigator.pose.position.distanceTo(app.navigator.pose.position) / app.navigator.pose.position.length(), name).toBeLessThan(1e-3);
      expect(await nameOf(other.navigator.focus), name).toBe(await nameOf(app.navigator.focus));
      const [mine, theirs] = [app, other].map(({ world, navigator }) => world.placeOf(navigator.focus) as Place & { kind: 'thing' });
      expect(theirs!.part ?? null, name).toEqual(mine!.part ?? null);
    }
  }, 60_000);

  it('still open the things of older links, and refuse particles that are not there', async () => {
    expect(readLink('#at=salt&look=0,0.6,0.001')).toMatchObject({ focus: { kind: 'thing', name: 'salt', atom: null, part: null } });
    expect(readLink('#at=salt:atom,1,2,0,3,quark,5&look=0,0.6,1e-17')).toMatchObject({ focus: { atom: [1, 2, 0, 3], part: { kind: 'quark', index: 5 } } });
    for (const bad of ['salt:atom,1,2,0,3,quark', 'salt:atom,1,2,0,3,quark,-1', 'salt:atom,1,2,0,3,quark,1.5', 'salt:atom,1,2,0,3,toString,1', 'salt:atom,1,2,0,3,nucleus,1']) expect(readLink(`#at=${bad}&look=0,0.6,1e-17`), bad).toBeNull();
    await expect(openLink(app, readLink('#at=salt:atom,0,0,0,0,quark,9999&look=0,0.6,1e-17')!)).rejects.toThrow('The particle in this link');
  });

  it('do not move again once the buildings around have loaded', async () => {
    app.navigator.jumpTo(1.4);
    app.navigator.turnBy(0.9, 0.2);
    app.navigator.update(0);
    const slow = testEarth(() => 1.5);
    const { other } = await send(slow);
    expect(slow.knows(SITE)).toBe(false);
    expect(shift(app, other)).toBeLessThan(0.5);
    await loadAround(slow, SITE, 2);
    other.navigator.update(0.1);
    expect(shift(app, other)).toBeLessThan(0.5);
    // From then on the view is as free as it is for whoever sent it, and no freer.
    for (let i = 0; i < 40; i++) for (const { navigator } of [app, other]) navigator.turnBy(0.1, -0.05);
    for (const { navigator } of [app, other]) navigator.update(0);
    expect(shift(app, other)).toBeLessThan(0.5);
  });

  it('bring back a roaming camera, wherever it is', async () => {
    const roam = (focus: Focus, log: number, keys: Partial<Navigator['movement']>, seconds: number) => {
      const { navigator } = app;
      navigator.focusOn(focus);
      navigator.jumpTo(log);
      Object.assign(navigator.movement, { forward: 0, right: 0, up: 0, fast: false }, keys);
      for (let t = 0; t < seconds; t += 1 / 30) navigator.update(1 / 30);
      Object.assign(navigator.movement, { forward: 0, right: 0, up: 0, fast: false });
      navigator.turnBy(0.4, 0.1);
      for (let t = 0; t < 4; t += 1 / 30) navigator.update(1 / 30);
    };
    const { world } = app;
    const trips: [string, string, () => void][] = [
      ['walking down the street', 'walk', () => roam(app.navigator.focus, 0.8, { up: -1 }, 5)],
      ['over the roofs', 'fly', () => roam(app.navigator.focus, 1.5, { up: 1 }, 3)],
      ['beside Mars', 'fly', () => roam(world.focusOnBody(body('Mars')), 7.2, { right: 1 }, 1)],
      ['beside a star', 'fly', () => roam(world.focusOnStar(stars.named('Proxima Centauri')!), 9.3, { right: 1 }, 1)],
      ['between the stars', 'fly', () => roam(world.focusOnStar(stars.named('Vega')!), 16.3, { right: 1 }, 1)],
      ['inside another galaxy', 'fly', () => roam(world.focusOnGalaxy(famous('Andromeda Galaxy')), 20, { right: 1 }, 1)],
      ['among the galaxies', 'fly', () => roam(world.focusOnGalaxy(famous('Messier 87')), 23.5, { right: 1 }, 1)],
    ];
    for (const [name, mode, go] of trips) {
      go();
      expect(app.navigator.mode, name).toBe(mode);
      const { other, link } = await send(earth);
      expect(other.navigator.mode, name).toBe(mode);
      expect(shift(app, other), `${name}: ${link}`).toBeLessThan(0.5);
      other.navigator.update(1 / 30);
      expect(shift(app, other), `${name}, a moment later`).toBeLessThan(0.5);
      expect(await nameOf(other.navigator.focus), name).toBe(await nameOf(app.navigator.focus));
    }
  }, 60_000);

  it('fly to the view when the page is already open', async () => {
    app.navigator.focusOn(app.world.focusOnBody(body('Saturn')));
    app.navigator.jumpTo(9);
    const link = writeLink(await linkTo(app));
    const other = openApp(earth);
    (await openLink(other, readLink(link)!))(true);
    expect(other.navigator.logDistance).toBeGreaterThan(20);
    for (let t = 0; t < 5; t += 1 / 30) other.navigator.update(1 / 30);
    expect(shift(app, other)).toBeLessThan(0.5);
  });

  it('remember whether it is night and whether constellations show', async () => {
    earth.daylight = false;
    stars.showFigures = false;
    const link = await linkTo(app);
    expect(writeLink(link)).toMatch(/&night=1&lines=0$/);
    earth.daylight = stars.showFigures = true;
    (await openLink(app, readLink(writeLink(link))!))(false);
    expect([earth.daylight, stars.showFigures]).toEqual([false, false]);
    (await openLink(app, readLink('#at=mars&look=0,0,1e8')!))(false);
    expect([earth.daylight, stars.showFigures]).toEqual([true, true]);
  });

  it('that are damaged are refused instead of showing something odd', () => {
    const good = '#at=mars&look=0.1,0.2,1e8';
    expect(readLink(good)).toMatchObject({ focus: { kind: 'body', name: 'mars' }, view: { mode: 'orbit', yaw: 0.1, pitch: 0.2, logDistance: 8 }, night: false, figures: true });
    for (const bad of [
      '#at=', '#at=mars', '#at=mars&look=1,2', '#at=mars&look=0,0,', '#at=mars&look=0,0,NaN', '#at=mars&look=0,0,1e99', '#at=mars&look=0,9,1e8', '#at=mars&look=0,0,-5',
      '#at=vulcan&look=0,0,1e8', '#at=constructor&look=0,0,1e8', '#at=toString:1&look=0,0,1e8', '#at=gaia:12x&look=0,0,1e12', '#at=gaia:&look=0,0,1e12', '#at=gaia:99999999999999999999&look=0,0,1e12',
      '#at=galaxy:1,2&look=0,0,1e22', '#at=imagined:1,2,3,-4&look=0,0,1e12', '#at=imagined:1,2,3,0.5&look=0,0,1e12', '#at=earth:95,0,0,,x&look=0,0,50', '#at=earth:5,0,1e9,,x&look=0,0,50', '#at=earth:5,0,%E0%A4%A&look=0,0,50',
      '#at=cluster:&look=0,0,1e24', '#at=mars&near=mars&from=1,2,3&face=0,0,0,0', '#at=mars&near=mars&from=1,2,1e40&face=0,0,0,1', '#at=mars&from=1,2,3&face=0,0,0,1',
    ]) expect(readLink(bad), bad).toBeNull();
    // Addresses of places are something else.
    for (const place of ['', '#vilnius', '#52.3,4.9,100']) expect(readLink(place)).toBeNull();
  });

  it('cannot smuggle in long or strange names', () => {
    const { focus } = readLink(`#at=earth:52,4,10,,${encodeURIComponent(`<b>one</b>\n\u202Etwo ${'x'.repeat(500)}`)}&look=0,1,50`)!;
    expect(focus).toMatchObject({ kind: 'spot' });
    const { title } = focus as { title: string };
    expect(title).toHaveLength(60);
    expect(title.startsWith('<b>one</b> two x')).toBe(true);
    expect(readLink('#at=earth:52,4,10,&look=0,1,50')!.focus).toMatchObject({ title: 'a spot on Earth' });
  });

  it('say so when something in them does not exist here', async () => {
    for (const [hash, what] of [
      ['#at=gaia:123456789012&look=0,0,1e12', 'star'],
      ['#at=hip:9999999&look=0,0,1e12', 'star'],
      ['#at=galaxy:1.5,2.5,3.5&look=0,0,1e22', 'galaxy'],
      ['#at=cluster:Nowhere%20Cluster&look=0,0,1e24', 'cluster'],
      ['#at=exoplanet:TRAPPIST-1%20z&look=0,0,1e9', 'planet'],
    ] as const) {
      const failed = openLink(app, readLink(hash)!);
      await expect(failed, hash).rejects.toThrow(NotHere);
      await expect(failed, hash).rejects.toThrow(`The ${what} in this link`);
    }
  });
});

const nameOf = async (focus: Focus): Promise<string> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  return focus.name;
};

describe('planets of other stars', () => {
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) app.navigator.update(1 / 30);
  };
  const go = async (target: Parameters<ReturnType<typeof travel>>[0]['target']) => {
    expect(await travel({ navigator: app.navigator, world: app.world, visit: () => {} })({ name: '', detail: '', target })).toBeNull();
    wait(20);
  };

  it('are there once their star is near, and gone when it is far', async () => {
    const { world, navigator } = app;
    await go({ kind: 'exoplanet', planet: 'TRAPPIST-1 e' });
    expect(navigator.focus.name).toBe('TRAPPIST-1 e');
    expect(world.star!.name).toBe('TRAPPIST-1');
    expect(world.farPlanets.map(({ name }) => name.slice(-1)).join('')).toBe('bcdefgh');
    const { frame, radiusMetres } = world.farPlanets.find(({ name }) => name === 'TRAPPIST-1 e')!;
    expect(navigator.pose.frame).toBe(frame);
    expect(world.metresTo(navigator.pose, frame) / radiusMetres).toBeCloseTo(4, 1);
    // Lit from one side, by its own star.
    expect(world.lightOf(frame)).toBe(world.star!.frame);
    const towardsStar = world.tree.transformPoint(world.star!.frame, frame, new Vector3()).normalize();
    expect(navigator.pose.position.clone().normalize().dot(towardsStar)).toBeGreaterThan(0.5);
    // What is under the middle of the screen is the planet itself.
    const middle = world.pick(navigator.pose, VIEWPORT, VIEWPORT.width / 2, VIEWPORT.height / 2)!;
    expect(world.placeOf(middle)).toMatchObject({ kind: 'exoplanet', planet: { name: 'TRAPPIST-1 e' } });

    navigator.zoomTo(17.5);
    wait(5);
    expect(world.farPlanets).toEqual([]);
    expect(world.star).toBeNull();
    navigator.zoomTo(8);
    wait(5);
    expect(world.farPlanets).toHaveLength(7);
    expect(navigator.pose.frame.name).toBe('TRAPPIST-1 e');
  });

  it('stay in the middle of the view while time passes', async () => {
    const { world, navigator } = app;
    await go({ kind: 'exoplanet', planet: '51 Peg b' });
    const { frame } = world.farPlanets[0]!;
    const before = frame.originInParent.clone();
    for (let hour = 1; hour <= 48; hour++) {
      world.setTime(new Ephemeris(new Date(TIME.getTime() + hour * 3_600_000)));
      navigator.update(1 / 60);
      const at = projectToScreen(world.tree, navigator.pose, VIEWPORT, frame, new Vector3())!;
      expect(Math.hypot(at.x - VIEWPORT.width / 2, at.y - VIEWPORT.height / 2)).toBeLessThan(0.01);
    }
    // Two days are nearly half its year.
    expect(frame.originInParent.angleTo(before)).toBeGreaterThan(2.5);
  });

  it('keep the name of their star when its number is only read after they came', async () => {
    const { world, navigator } = app;
    let arrive!: (name: string) => void;
    const reading = vi.spyOn(stars, 'nameOf').mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    try {
      await go({ kind: 'planet system', planet: 'TRAPPIST-1 b' });
      await vi.waitFor(() => {
        navigator.update(1 / 30);
        expect(world.farPlanets).toHaveLength(7);
      });
      arrive('Gaia DR4 1');
      await new Promise((resolve) => setTimeout(resolve));
      expect(world.star!.name).toBe('TRAPPIST-1');
      expect(world.star!.frame.name).toBe('TRAPPIST-1');
      expect(navigator.focus.name).toBe('TRAPPIST-1');
    } finally {
      reading.mockRestore();
    }
  });

  it('show around their star, which is found by its name too', async () => {
    const { world, navigator } = app;
    await go({ kind: 'planet system', planet: 'TRAPPIST-1 b' });
    await vi.waitFor(() => {
      navigator.update(1 / 30);
      expect(world.farPlanets).toHaveLength(7);
    });
    expect(world.placeOf(navigator.focus).kind).toBe('star');
    expect(navigator.focus.name).toBe('TRAPPIST-1');
    const seen = world.farPlanets.map(({ frame }) => projectToScreen(world.tree, navigator.pose, VIEWPORT, frame, new Vector3())!);
    for (const { x, y } of seen) expect(x > 0 && x < VIEWPORT.width && y > 0 && y < VIEWPORT.height).toBe(true);
  });
});

describe('details', () => {
  const ask = async (subject: Subject): Promise<Details> => describeSubject(app.world, subject, await findOut(app.world, subject));
  const factsOf = ({ facts }: Details) => Object.fromEntries(facts);
  const sourcesOf = ({ sources }: Details) => sources.map(([, { name }]) => name);

  /** One of everything that there is a card for, apart from the landmarks. */
  const everything = (): Subject[] => {
    const { world } = app;
    const systems = ['TRAPPIST-1', '51 Peg', 'Kepler-16', 'HR 8799', 'Proxima Cen'].flatMap((host) => exoplanets.systems.filter((one) => one.host === host));
    return [
      ...Object.values(places()).map(([focus]) => world.placeOf(focus)),
      ...world.bodies.map((one): Subject => ({ kind: 'body', body: one })),
      ...world.bodies.filter(({ planet }) => planet).map((one): Subject => world.placeOf(world.focusOnGround(one, new Vector3(0.3, -0.5, 0.6).normalize()))),
      ...['Sirius', 'Betelgeuse', 'Rigel', 'Arcturus', 'Alpha Centauri', 'Vega', 'Rigil Kentaurus', 'Toliman', 'Ran', 'Proxima Centauri'].flatMap((name): Subject[] => (stars.named(name) ? [{ kind: 'star', star: stars.named(name)! }] : [])),
      ...galaxies.famous.map(({ galaxy }): Subject => ({ kind: 'galaxy', galaxy })),
      ...galaxies.clusters.map((cluster): Subject => ({ kind: 'cluster', cluster })),
      ...systems.flatMap((system) => system.planets.map((planet): Subject => ({ kind: 'path', name: planet.name, system }))),
      ...world.garden!.things.flatMap((thing): Subject[] => {
        const { data } = thing.crystal;
        const kinds = data.kinds ?? data.atoms.map(([element, , , , part]) => [element, part] as [string, string?]);
        const atoms = [...new Map(kinds.map(([element, part]) => [`${element} ${part}`, { element: element!, ...(part && { part }), block: [0, 0, 0] as [number, number, number], index: 0, position: new Vector3() }])).values()];
        const [atom] = atoms;
        const parts = atom ? ([{ kind: 'nucleus' }, { kind: 'nucleon', index: 0 }, { kind: 'nucleon', index: insideOf(atom.element).nucleons.length - 1 }, { kind: 'quark', index: 0 }, { kind: 'quark', index: 2 }, { kind: 'electron', index: 0 }] as const).filter((part) => insideOf(atom.element).has(part)) : [];
        return [{ kind: 'thing', thing, atom: null }, ...atoms.map((one): Subject => ({ kind: 'thing', thing, atom: one })), ...parts.map((part): Subject => ({ kind: 'thing', thing, atom: atom!, part }))];
      }),
      { kind: 'constellation', name: 'Orion' },
      { kind: 'path', name: 'Mars' },
      { kind: 'daytime sky' },
      { kind: 'oldest light' },
    ];
  };

  it('are all there in Lithuanian, with an explanation in both languages', async () => {
    const subjects = everything();
    const topics = new Set(subjects.map((subject) => topicOf(app.world, subject)));
    try {
      const english = new Map<string, string>();
      for (const topic of topics) english.set(topic, (await explain(topic))?.text ?? `nothing about ${topic}`);
      expect([...english.values()].filter((text) => text.startsWith('nothing'))).toEqual([]);
      await speak('lt');
      untranslated.clear();
      for (const topic of topics) expect((await explain(topic))?.text ?? english.get(topic), topic).not.toBe(english.get(topic));
      for (const subject of subjects) {
        const details = await ask(subject);
        const text = JSON.stringify(details);
        if (process.env.CARDS) appendFileSync(process.env.CARDS, `${text}\n`);
        expect(text, text).not.toMatch(/undefined|NaN|null,|Infinity|\{\d\}/);
        expect(details.about, text).toMatch(/^[„\p{Lu}\d].*\.$/u);
        // Nothing that was put together out of parts is still in English.
        expect(`${details.title} ${details.about} ${JSON.stringify(details.facts)}`, text).not.toMatch(/(?<!\p{L})(the|and|of|with|is|are|star|planet|light-years)(?!\p{L})/iu);
      }
      expect([...untranslated]).toEqual([]);
    } finally {
      await speak('en');
    }
  }, 60_000);

  it('name a source for everything that is not made up', async () => {
    // What is inside an atom is all an illustration, but of what was measured.
    for (const subject of everything().filter((one) => one.kind !== 'thing' || !one.part)) {
      const details = await ask(subject);
      const text = JSON.stringify(details);
      expect(text, text).not.toMatch(/undefined|NaN|null,|Infinity/);
      expect(details.title, text).toMatch(/^\S/);
      expect(details.about, text).toMatch(/^[A-Z].*\.$/);
      expect(details.sources.length > 0, text).toBe(details.truth !== 'illustration');
      for (const [what, source] of details.sources) expect(source.url, `${what} in ${text}`).toMatch(/^https:\/\//);
    }
  });

  it('agree with what is known about famous things', async () => {
    const sirius = await ask({ kind: 'star', star: stars.named('Sirius')! });
    expect(sirius.title).toBe('Sirius');
    expect(factsOf(sirius)).toMatchObject({ 'Distance from the Sun': '8.6 light-years', 'Seen from Earth': expect.stringMatching(/^magnitude −1\.[45], visible/) });
    expect(sourcesOf(sirius)).toContain('IAU Catalog of Star Names');

    const proxima = await ask({ kind: 'star', star: stars.named('Proxima Centauri')! });
    expect(factsOf(proxima)).toMatchObject({ 'Distance from the Sun': '4.25 light-years', 'Seen from Earth': expect.stringContaining('too faint'), Size: 'about 0.15 times as wide as the Sun' });
    expect(sourcesOf(proxima)).toEqual(expect.arrayContaining(['Gaia DR4', 'Table of dwarf star properties']));

    expect(factsOf(await ask({ kind: 'body', body: body('Moon') }))).toMatchObject({ Diameter: '3,470 km', 'Distance from Earth': expect.stringMatching(/^(3[5-9]\d|40\d),000 km$/) });
    expect(factsOf(await ask({ kind: 'body', body: body('Sun') }))).toMatchObject({ 'Distance from Earth': '1.01 AU' });

    const andromeda = await ask({ kind: 'galaxy', galaxy: famous('Andromeda Galaxy') });
    expect(andromeda.title).toBe('Andromeda Galaxy');
    expect(factsOf(andromeda)).toMatchObject({ Distance: expect.stringMatching(/^2\.[45]\d* million light-years/), Constellation: 'Andromeda', 'Also called': expect.stringContaining('Messier 31') });
    expect(sourcesOf(andromeda)).toEqual(['Cosmicflows-4', 'OpenNGC']);
  });

  it('tell what is known about a planet of another star, and what is not', async () => {
    const planet = await ask(farPlanet);
    expect(planet).toMatchObject({ title: 'TRAPPIST-1 e', truth: 'partly', about: expect.stringContaining('its colours are made up') });
    expect(factsOf(planet)).toMatchObject({ Size: '0.92 times as wide as Earth', Weight: '0.69 times as heavy as Earth', Year: '6.1 days', 'Distance from the Sun': '40.7 light-years', Found: expect.stringContaining('2017') });
    expect(sourcesOf(planet)).toEqual(['NASA Exoplanet Archive', 'Gaia DR4']);
    const star = await ask({ kind: 'star', star: (farPlanet as Place & { kind: 'exoplanet' }).star });
    expect(star.title).toBe('TRAPPIST-1');
    expect(factsOf(star)).toMatchObject({ 'Known planets': '7' });
    expect(sourcesOf(star)).toContain('NASA Exoplanet Archive');
    const path = await ask({ kind: 'path', name: 'TRAPPIST-1 e', system: (farPlanet as Place & { kind: 'exoplanet' }).system });
    expect(path).toMatchObject({ title: 'Path of TRAPPIST-1 e', truth: 'partly' });
  });

  it('know a building from the street in front of it', async () => {
    const { 'a building': house, 'a street': street } = places();
    const building = await ask(app.world.placeOf(house![0]));
    expect(factsOf(building).Height).toMatch(/^\d+(\.\d)? m$/);
    expect(sourcesOf(building)).toEqual(['3DBAG', 'EOxCloudless 2016', 'AHN height model']);
    const ground = await ask(app.world.placeOf(street![0]));
    expect(ground.truth).toBe('real');
    expect(factsOf(ground)).toMatchObject({ Ground: '1.5 m above sea level', Place: expect.stringMatching(/^52\.369\d\d° north, 4\.901\d\d° east$/) });
    expect(sourcesOf(ground)).toEqual(['EOxCloudless 2016', 'AHN height model']);
  });

  describe('of landmarks', () => {
    const about = async (id: string) => {
      const { site, name } = LANDMARKS.find((one) => one.id === id)!;
      await loadAround(earth, site, 1);
      return ask(app.world.placeOf(app.world.focusOn(earth.spotAt(site), name)));
    };

    it('say that they are models, and how each height is known', async () => {
      const tower = await about('birstonas-tower');
      expect(tower).toMatchObject({ title: 'Birštonas Observation Tower', truth: 'model', about: expect.stringContaining('outline on the ground is real') });
      expect(factsOf(tower)).toMatchObject({ 'In Lithuanian': 'Birštono apžvalgos bokštas', Height: '51 m, or 55 m to the very top' });
      expect(sourcesOf(tower)).toEqual(['Overture Maps', 'Visuotinė lietuvių enciklopedija', 'ambientCG', 'Terrain Tiles']);
      const cathedral = await about('vilnius-cathedral');
      expect(factsOf(cathedral)).toMatchObject({ Height: '27.4 m, or 38.5 m to the very top, measured in photos and by its shadow', Guessed: expect.stringContaining('statues') });
      const church = await about('vilnius-st-anne');
      expect(factsOf(church).Height).toBe('about 39 m, an estimate from photos: 35 to 42 m');
      expect(church.sources.find(([what]) => what.startsWith('Photos'))).toContainEqual({ name: 'John Samuel (CC BY-SA 4.0)', url: 'https://commons.wikimedia.org/wiki/File:Brick_facade_of_Church_In_Vilnius.jpg' });
      const monument = await about('plunge-florian');
      expect(monument.about).toContain('Its place and the way it faces are real.');
      expect(factsOf(monument).Height).toBe('about 9 m, an estimate from its shadow: 8.5 to 9.5 m');
      const column = await about('birstonas-chapel-column');
      expect(column.about).toContain('which way it faces is a guess');
      expect(factsOf(column)).toMatchObject({ Height: expect.stringMatching(/^about \d+(\.\d)? m, a guess$/), Guessed: 'which way it faces' });
    });

    it('can be shown for every one of them, with a page for each source', async () => {
      for (const { id, name, height } of LANDMARKS) {
        const card = await about(id);
        expect(card, name).toMatchObject({ title: name, truth: 'model' });
        expect(JSON.stringify(card), name).not.toMatch(/undefined|NaN|null,|Infinity/);
        expect(card.about, name).toMatch(/^[A-Z].*\.$/);
        for (const [what, ...from] of card.sources) {
          expect(from.length, `${what} of ${name}`).toBeGreaterThan(0);
          for (const page of from) expect(page, `${what} of ${name}`).toMatchObject({ name: expect.stringMatching(/\S/), url: expect.stringMatching(/^https:\/\/\S+$/) });
        }
        if (height?.from.startsWith('photos')) expect(PHOTOS[id]?.length, name).toBeGreaterThan(0);
      }
    }, 30_000);

    it('are explained, and all there in Lithuanian', async () => {
      try {
        for (const { id, name, localName, site } of LANDMARKS) {
          await speak('en');
          await about(id);
          const subject = app.world.placeOf(app.world.focusOn(earth.spotAt(site), name));
          expect(topicOf(app.world, subject), name).toBe(id);
          const english = await explain(id);
          expect(english?.text, name).toMatch(/\S/);
          await speak('lt');
          untranslated.clear();
          const card = await ask(subject);
          if (process.env.CARDS) appendFileSync(process.env.CARDS, `${JSON.stringify(card)}\n`);
          expect([...untranslated], name).toEqual([]);
          expect(card, name).toMatchObject({ title: localName, truth: 'model' });
          expect(card.about, name).toMatch(/^[„\p{Lu}\d].*\.$/u);
          expect(`${card.about} ${JSON.stringify(card.facts.filter(([what]) => what !== 'Angliškai'))}`, name).not.toMatch(/(?<!\p{L})(the|and|of|with|is|are)(?!\p{L})/iu);
          expect((await explain(id))?.text, name).not.toBe(english!.text);
        }
      } finally {
        await speak('en');
      }
    }, 30_000);

    it('credit every photo with its author and licence', () => {
      for (const [id, photos] of Object.entries(PHOTOS)) {
        expect(LANDMARKS.some((landmark) => landmark.id === id), id).toBe(true);
        for (const [file, author, licence] of photos) {
          expect(file).toMatch(/\.(jpe?g|png)$/i);
          expect(author, file).toMatch(/\S/);
          expect(licence, file).toMatch(/^(CC0|Public domain|GFDL|CC BY(-SA)? \d\.\d( [A-Z]{2})?)$/);
        }
      }
    });
  });

  it('say what lies behind everything else', () => {
    const { world, navigator } = app;
    const behind = (x = 960, y = 540) => world.backdrop(navigator.pose, VIEWPORT, x, y);
    navigator.jumpTo(1.5);
    expect(behind(960, 5)).toEqual({ kind: 'daytime sky' });
    // From above our own galaxy, its picture is in the middle and the oldest light is around it.
    navigator.travelTo(world.focusOnMilkyWay(), 21.8, world.aboveMilkyWay());
    navigator.jumpTo(21.8);
    navigator.update(5);
    expect(behind()).toEqual({ kind: 'milky way' });
    expect(behind(20, 20)).toEqual({ kind: 'oldest light' });

    // Along a line of Orion, as seen from Earth's side.
    navigator.travelTo(world.focusOnBody(body('Earth')), 10, world.lookingPast(stars.directionOf('Orion')!));
    navigator.jumpTo(10);
    navigator.update(5);
    const { pose } = navigator;
    const galaxy = world.tree.get('galaxy');
    stars.update({ pose, local: rebase(world.tree, pose, galaxy), viewport: VIEWPORT, pixelsPerRadian: pixelsPerRadian(VIEWPORT) } as ViewState, false);
    const [alnitak, alnilam] = ['Alnitak', 'Alnilam'].map((name) => projectToScreen(world.tree, pose, VIEWPORT, galaxy, SUN_IN_GALAXY.clone().add(stars.fromSun(stars.named(name)!)))!);
    expect(behind((alnitak!.x + alnilam!.x) / 2, (alnitak!.y + alnilam!.y) / 2)).toEqual({ kind: 'constellation', name: 'Orion' });
  });
});

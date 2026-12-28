import { Quaternion, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AU, createCosmos, Navigator, projectToScreen, rebase, type Focus } from '@universe/engine';
import { Ephemeris, faceOf, lastsFor, spinOf, StarBall, SUN_RADIUS, sunNature, type Earth, type Galaxies, type Stars } from '@universe/layers';
import { VIEWPORT } from '../../../packages/engine/test/gpu';
import { loadAround, testEarth, testGalaxies, testStars } from '../../../packages/layers/test/support';
import { Clock } from './clock';
import { randomDirection, seededRandom } from './placeholder/clouds';
import { PlaceholderWorld } from './placeholder/world';
import { SpaceMotion } from './spaceMotion';
import { MILKY_WAY_TURNS, MOON_CIRCLES, MOON_TURNS, MOONS_CIRCLE, PLANETS_CIRCLE, STARS_BOIL, TURNS } from './spaceMovements';
import { goTo } from './travel';
import { turnHours } from './worlds';

const VILNIUS = { latitude: 54.68, longitude: 25.28 };
const START = new Date('2027-06-01T10:00:00Z');
const STEP = 1 / 30;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let earth: Earth;
let stars: Stars;
let galaxies: Galaxies;
beforeAll(async () => {
  earth = testEarth(() => 100);
  [stars, galaxies] = await Promise.all([testStars(), testGalaxies(() => false), loadAround(earth, VILNIUS, 2)]);
}, 60_000);

type App = ReturnType<typeof openApp>;
/** The app without the drawing, looking at a place from so many metres away. */
function openApp(metres: number, look: (world: PlaceholderWorld) => Focus = (world) => world.focusOn(earth.spotAt(VILNIUS), 'Vilnius')) {
  vi.stubGlobal('window', new EventTarget());
  const ephemeris = new Ephemeris(START);
  const tree = createCosmos(ephemeris.earth());
  const world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris });
  const navigator = new Navigator({ tree, world, home: { focus: look(world), logDistance: Math.log10(metres), yaw: 0.45, pitch: 0.42 } });
  const clock = new Clock(START);
  const flow = { playing: true };
  const canvas = new EventTarget();
  const space = new SpaceMotion({ navigator, world, clock, flow, canvas: canvas as HTMLElement });
  navigator.update(0);
  let aged = 0;
  const run = (seconds: number, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      aged += space.advance(STEP).aged;
      if (clock.advance(STEP)) {
        ephemeris.date = clock.date;
        world.setTime(ephemeris);
      }
      navigator.update(STEP);
      each();
    }
  };
  return { world, tree, navigator, clock, flow, canvas, space, run, aged: () => aged };
}

const body = (world: PlaceholderWorld, name: string) => world.focusOnBody(world.bodies.find((one) => one.name === name)!);
/** Which way the camera looks, along axes that never turn. */
const facing = ({ tree, navigator: { pose } }: App) => tree.rotation(pose.frame, tree.root).multiply(pose.orientation);
/** Where the focus is on the screen, in pixels from its middle. */
const offMiddle = ({ tree, navigator }: App) => {
  const { anchor } = navigator.focus;
  const at = projectToScreen(tree, navigator.pose, VIEWPORT, anchor.frame, anchor.position);
  return at ? Math.hypot(at.x - VIEWPORT.width / 2, at.y - VIEWPORT.height / 2) : Infinity;
};
const passed = ({ clock }: App) => clock.date.getTime() - START.getTime();
const tap = (canvas: EventTarget, type: string) => (type === 'pointerdown' ? canvas : window).dispatchEvent(Object.assign(new Event(type), { pointerId: 1 }));

describe('the Earth from afar', () => {
  let app: App;
  beforeEach(() => (app = openApp(4e7)));

  it('turns while the view holds still', () => {
    const before = facing(app);
    const turned = app.tree.get('planet').orientationInParent.clone();
    app.run(12);
    expect(app.space.movement).toEqual({ pace: '15 minutes a second', text: TURNS.Earth });
    // Twelve seconds at a quarter of an hour each, without what it takes to get up to speed.
    expect(passed(app) / HOUR).toBeGreaterThan(2.6);
    expect(passed(app) / HOUR).toBeLessThan(3.01);
    expect((turned.angleTo(app.tree.get('planet').orientationInParent) * 24) / (2 * Math.PI)).toBeCloseTo(passed(app) / HOUR, 1);
    expect(facing(app).angleTo(before)).toBeLessThan(1e-5);
    // Vilnius has gone on to the east.
    expect(offMiddle(app)).toBeGreaterThan(20);
    expect(app.navigator.logDistance).toBeCloseTo(Math.log10(4e7), 6);
  });

  it('is back at the same place and the same moment near the ground, whatever went by', () => {
    app.run(130);
    expect(passed(app) / DAY).toBeGreaterThan(1.2);
    let farthest = 0;
    let before = facing(app);
    app.navigator.zoomTo(4);
    app.run(6, () => {
      const now = facing(app);
      farthest = Math.max(farthest, now.angleTo(before));
      before = now;
    });
    expect(app.clock.date).toEqual(START);
    expect(offMiddle(app)).toBeLessThan(0.5);
    expect(app.space.movement).toBeNull();
    // The view swings round to the place, but never at once.
    expect(farthest).toBeLessThan(0.6);
    const direct = openApp(4e7);
    direct.navigator.zoomTo(4);
    direct.run(6);
    const [a, b] = [app, direct].map(({ tree, navigator }) => rebase(tree, navigator.pose, tree.get('planet'))) as [ReturnType<typeof rebase>, ReturnType<typeof rebase>];
    expect(a.position.distanceTo(b.position)).toBeLessThan(0.1);
    expect(a.orientation.angleTo(b.orientation)).toBeLessThan(1e-5);
  });

  it('can be left for another place on it without a jump', () => {
    app.run(20);
    const spot = earth.spotAt({ latitude: 40, longitude: 100 });
    const before = facing(app);
    const at = rebase(app.tree, app.navigator.pose, app.tree.get('system')).position;
    app.navigator.travelTo(app.world.focusOn(spot, 'Elsewhere'), 5);
    app.navigator.update(0);
    expect(facing(app).angleTo(before)).toBeLessThan(1e-4);
    expect((rebase(app.tree, app.navigator.pose, app.tree.get('system')).position.distanceTo(at) * AU) / 4e7).toBeLessThan(1e-4);
    app.run(8);
    expect(offMiddle(app)).toBeLessThan(0.5);
    expect(app.clock.date).toEqual(START);
  });

  it('stands still under a finger, while zooming, and once somebody has chosen a moment', () => {
    app.run(3);
    tap(app.canvas, 'pointerdown');
    app.run(1);
    const held = passed(app);
    app.run(5);
    expect(passed(app)).toBe(held);
    tap(app.canvas, 'pointerup');
    app.run(2);
    expect(passed(app)).toBeGreaterThan(held);

    const before = facing(app);
    app.clock.date = new Date('2030-01-01T00:00Z');
    app.run(5);
    expect(app.clock.date.toISOString()).toBe('2030-01-01T00:00:00.000Z');
    expect(app.space.playing).toBe(false);
    expect(facing(app).angleTo(before)).toBeGreaterThan(0.01);
    // The button lets it run on from there.
    app.space.playing = true;
    app.run(3);
    expect(app.clock.date.getTime()).toBeGreaterThan(Date.UTC(2030, 0, 1));
    app.space.playing = false;
    app.run(1);
    const stopped = app.clock.date.getTime();
    app.run(3);
    expect(app.clock.date.getTime()).toBe(stopped);
  });

  it('does not run on by itself for whoever flies about', () => {
    app.navigator.roam();
    app.run(5);
    expect(passed(app)).toBe(0);
    expect(app.space.movement).toBeNull();
  });

  it('leaves the clock to whoever starts it', () => {
    app.run(5);
    app.clock.toggle();
    const before = app.clock.date.getTime();
    app.run(5);
    expect(app.space.movement).toBeNull();
    // Ten minutes a second.
    expect(Math.abs((app.clock.date.getTime() - before) / 1000 - 3000)).toBeLessThan(50);
  });
});

describe('what goes round something else', () => {
  it('shows a month and years from farther away, and the view goes along until the whole path is in it', () => {
    const month = openApp(1.2e9);
    month.run(30);
    expect(month.space.movement).toEqual({ pace: '6 hours a second', text: MOON_CIRCLES });
    expect(passed(month) / DAY).toBeCloseTo(7.4, 0);
    // The Earth is still in the middle, although it has gone millions of kilometres on.
    const { tree, navigator } = month;
    const from = tree.transformPoint(tree.get('planet'), navigator.pose.frame, new Vector3()).sub(navigator.pose.position);
    expect(Math.abs(from.length() * navigator.pose.frame.metresPerUnit - 1.2e9)).toBeLessThan(7e6);

    const years = openApp(9 * AU);
    const before = rebase(years.tree, years.navigator.pose, years.tree.get('system')).position;
    years.run(20);
    expect(years.space.movement).toEqual({ pace: '1 month a second', text: PLANETS_CIRCLE });
    expect(years.space.circling).toBe(true);
    expect(passed(years) / DAY / 365).toBeGreaterThan(1.4);
    expect(rebase(years.tree, years.navigator.pose, years.tree.get('system')).position.distanceTo(before)).toBeLessThan(1e-3);
  });

  it('is told about for every planet', () => {
    for (const name of Object.keys(TURNS)) {
      const app = openApp(1e8, (world) => body(world, name));
      goTo(app.navigator, app.world, app.world.placeOf(app.navigator.focus));
      app.run(12);
      expect(app.space.movement?.text, name).toBe(TURNS[name]);
      // Enough of a turn to see it.
      expect(passed(app), name).toBeGreaterThan((turnHours(name) * HOUR) / 40);
    }
  });

  it('is told about for a moon from nearby, with its planet in view, and from where only the planets show', () => {
    const at = (metres: number) => {
      const app = openApp(metres, (world) => body(world, 'Europa'));
      app.run(2);
      return app.space.movement?.text;
    };
    expect([1e7, 3e9, 3 * AU].map(at)).toEqual([MOON_TURNS, MOONS_CIRCLE, PLANETS_CIRCLE]);
  });

  it('goes back to where the planets are now for a history, but not from a moment that somebody chose', () => {
    const app = openApp(6 * AU, (world) => body(world, 'Sun'));
    const then = app.clock.date.getTime();
    app.run(8);
    expect(app.clock.date.getTime() - then).toBeGreaterThan(20 * DAY);
    app.world.turnMilkyWay(0.25);
    expect(app.space.rewind()).toBe(true);
    expect(app.space.rewind()).toBe(false);
    expect(app.clock.date.getTime()).toBe(then);
    app.run(8);
    expect(app.clock.date.getTime() - then).toBeGreaterThan(20 * DAY);
    const chosen = new Date('2030-01-01T00:00:00Z');
    app.clock.date = chosen;
    app.space.rewind();
    expect(app.clock.date).toEqual(chosen);
  });

  it('begins again where nobody knows the planets any more', () => {
    const app = openApp(40 * AU);
    app.run(420, () => expect(app.clock.date.getTime()).toBeLessThanOrEqual(app.clock.last));
    expect(app.clock.date.getUTCFullYear()).toBeLessThan(2100);
  });
});

describe('the Milky Way', () => {
  it('turns with the Sun in it, and is as we see it from among the stars', () => {
    const app = openApp(1.2e21, (world) => body(world, 'Earth'));
    const sun = () => app.tree.transformPoint(app.tree.get('system'), app.tree.root, new Vector3());
    const [before, axes, view] = [sun(), app.tree.get('galaxy').orientationInParent.clone(), facing(app)];
    app.run(22);
    expect(app.space.movement).toEqual({ pace: '5 million years a second', text: MILKY_WAY_TURNS });
    // Half way round, 16,000 parsecs away.
    expect(sun().distanceTo(before) * 1e6).toBeGreaterThan(15_500);
    expect(facing(app).angleTo(view)).toBeLessThan(1e-5);
    expect(app.clock.date).toEqual(START);
    let farthest = 0;
    let last = facing(app);
    app.navigator.zoomTo(18);
    app.run(6, () => {
      const now = facing(app);
      farthest = Math.max(farthest, now.angleTo(last));
      last = now;
    });
    expect(farthest).toBeLessThan(0.6);
    expect(app.tree.get('galaxy').orientationInParent.angleTo(axes)).toBeLessThan(1e-7);
    expect(offMiddle(app)).toBeLessThan(0.5);
  });

  it('turns towards +y where the Sun is', () => {
    const { world, tree } = openApp(1.2e21);
    const galaxy = tree.get('galaxy');
    const before = tree.transformPoint(tree.get('system'), galaxy, new Vector3());
    const root = tree.transformPoint(tree.get('system'), tree.root, new Vector3());
    world.turnMilkyWay(0.01);
    const moved = tree.transformPoint(tree.get('system'), tree.root, new Vector3()).sub(root);
    // Along the axes that the galaxy had before.
    world.turnMilkyWay(0);
    const along = moved.applyQuaternion(tree.rotation(tree.root, galaxy));
    expect(before.x).toBeLessThan(0);
    expect(along.y / along.length()).toBeGreaterThan(0.99);
  });
});

describe('the face of a star', () => {
  it('boils on the Sun, in space and from a ship', () => {
    const app = openApp(1.6e9, (world) => body(world, 'Sun'));
    app.run(4);
    expect(app.space.movement).toEqual({ pace: '1 hour a second', text: STARS_BOIL.Sun });
    expect(app.aged()).toBeGreaterThan(3 * 3600);
    expect(passed(app)).toBe(0);
    app.navigator.roam();
    app.run(2);
    expect(app.space.movement?.text).toBe(STARS_BOIL.Sun);
  });

  it('follows from the size and temperature of the star', () => {
    const sun = faceOf(5772, SUN_RADIUS);
    expect([sun.kind, sun.cell, sun.lasts]).toEqual(['sunlike', 1e6, 600]);
    // Cells of 30,000 km stay for a day or two.
    expect(lastsFor(sun, 3e7) / 86_400).toBeGreaterThan(1);
    expect(lastsFor(sun, 3e7) / 86_400).toBeLessThan(2);
    // R Doradus: cells about a hundred million kilometres across that change within a month.
    const giant = faceOf(2700, 350 * SUN_RADIUS);
    expect(giant.kind).toBe('giant');
    expect(giant.cell).toBeGreaterThan(3e10);
    expect(giant.cell).toBeLessThan(2e11);
    expect(giant.lasts / 86_400).toBeGreaterThan(10);
    expect(giant.lasts / 86_400).toBeLessThan(60);
    expect(faceOf(3000, 0.15 * SUN_RADIUS).kind).toBe('dwarf');
    expect(faceOf(9900, 1.7 * SUN_RADIUS)).toMatchObject({ kind: 'hot', contrast: 0 });
    expect(faceOf(25_000, 0.008 * SUN_RADIUS).kind).toBe('remnant');
  });

  it('bulges and cools at the equator if the star turns fast', () => {
    const sight = new Vector3(0, 0, 1);
    const random = seededRandom(3);
    const anyWay = () => randomDirection(random);
    // Regulus is seen from the side, and Vega from above a pole.
    const regulus = spinOf(12_600, 4.21 * SUN_RADIUS, 336e3, sight, anyWay, (86 * Math.PI) / 180);
    expect(regulus.axis.angleTo(sight)).toBeCloseTo((86 * Math.PI) / 180, 6);
    expect(regulus.speed / 1000).toBeCloseTo(337, 0);
    const face = faceOf(12_600, 4.21 * SUN_RADIUS, regulus.speed);
    // Its poles were measured at 0.76 of the width of its equator, and its equator at 0.76 of the heat of its poles.
    expect(Math.abs(face.flat - 0.765)).toBeLessThan(0.05);
    expect(Math.abs(face.equator - 0.758)).toBeLessThan(0.06);
    // The Sun hardly bulges at all.
    expect(faceOf(5772, SUN_RADIUS).flat).toBeGreaterThan(0.9999);
    for (let i = 0; i < 50; i++) {
      // Where nobody knows the tilt, it is never one that would tear the star apart.
      const { axis, speed } = spinOf(9000, 2 * SUN_RADIUS, 200e3, sight, anyWay);
      expect(speed * axis.clone().cross(sight).length()).toBeCloseTo(200e3, 0);
      expect(faceOf(9000, 2 * SUN_RADIUS, speed).flat).toBeGreaterThan(0.7);
    }
  });

  it('has spots that go round with it and never stand at the poles', () => {
    const star = new StarBall({ radiusMetres: SUN_RADIUS, metresPerUnit: AU, kelvin: 5772, nature: sunNature(new Vector3(0, 0, 1)) });
    const ball = star.group.children[0]! as unknown as { quaternion: Quaternion; material: { uniforms: { spots: { value: { x: number; y: number; z: number; w: number }[] } } } };
    const view = { local: { position: new Vector3(0, -0.02, 0), orientation: new Quaternion() }, pixelsPerRadian: 700 } as unknown as Parameters<StarBall['update']>[0];
    let seen = 0;
    for (let days = 1000; days < 1200; days += 5) {
      star.update(view, days * 86_400, days, 1);
      for (const { x, y, z, w } of ball.material.uniforms.spots.value.filter((spot) => spot.w > 0)) {
        expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
        expect(Math.abs(z)).toBeLessThan(Math.sin((36 * Math.PI) / 180));
        if (w > 0.005) seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
    star.update(view, 0, 0, 1);
    const start = ball.quaternion.clone();
    star.update(view, (25.4 / 4) * 86_400, 0, 1);
    expect(ball.quaternion.angleTo(start)).toBeCloseTo(Math.PI / 2, 5);
  });
});

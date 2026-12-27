import { Matrix4, Quaternion, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createCosmos,
  EARTH_RADIUS,
  levelAxes,
  locate,
  MAX_LOG,
  MEGAPARSEC,
  Navigator,
  PARSEC,
  pixelsPerRadian,
  projectToScreen,
  rebase,
  SUN_IN_GALAXY,
  surfaceNormal,
  surfacePoint,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type ViewState,
} from '@universe/engine';
import { BLOCK_LEVEL, Ephemeris, SUN_RADIUS, toMap, type Building, type Earth, type Galaxies, type Stars } from '@universe/layers';
import { loadAround, testEarth, testGalaxies, testStars, windsAround } from '../../../../packages/layers/test/support';
import { exactProject, gpuProject, onScreen, pixelGap, VIEWPORT } from '../../../../packages/engine/test/gpu';
import { randomDirection, seededRandom } from './clouds';
import { PlaceholderWorld } from './world';

/** The Rembrandt House in Amsterdam. */
const SITE = { latitude: 52.36936, longitude: 4.90122 };
const STEP = 1 / 30;
const EPHEMERIS = new Ephemeris(new Date('2027-06-01T10:00Z'));

let earth: Earth;
let stars: Stars;
let galaxies: Galaxies;
let buildings: Building[];
const byBlock = new Map<string, Building[]>();
/** Buildings in a block and the eight around it. */
const around = new Map<string, Building[]>();
let tree: FrameTree;
let world: PlaceholderWorld;
let navigator: Navigator;
/** Every frame change made while travelling, and the largest on-screen jump any of them caused. */
let changes: string[] = [];
let worstJump = 0;

beforeAll(async () => {
  earth = testEarth(() => 1.5);
  // The galaxies within a few hundred megaparsecs.
  [buildings, stars, galaxies] = await Promise.all([loadAround(earth, SITE, 4), testStars(), testGalaxies((key) => 'r07070707070707'.startsWith(key.slice(0, 5)))]);
  for (const building of buildings) {
    const { x, y } = building.block.tile;
    byBlock.set(`${x}/${y}`, [...(byBlock.get(`${x}/${y}`) ?? []), building]);
  }
}, 30_000);

const house = (): Focus => world.focusOn(earth.spotAt(SITE), 'the Rembrandt House');

beforeEach(() => {
  changes = [];
  worstJump = 0;
  tree = createCosmos(EPHEMERIS.earth());
  world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris: EPHEMERIS });
  navigator = new Navigator({ tree, world, home: { focus: house(), logDistance: MAX_LOG, yaw: 0.45, pitch: 0.42 } });
});

const altitudeOver = (name: string) => {
  if (name === 'Earth') return world.heightOverEarth(navigator.pose);
  const body = world.bodies.find((b) => b.name === name)!;
  return world.metresTo(navigator.pose, body.frame) - body.radiusMetres;
};

function focusOnBody(id: string) {
  navigator.update(0);
  const body = world.bodies.find((b) => b.frame.id === id)!;
  const { focus } = navigator;
  return { name: body.title, anchor: { frame: body.frame, position: new Vector3() }, horizons: focus.horizons.slice(1), minLog: 5 };
}

const famous = (name: string) => galaxies.famous.find((one) => one.name === name)!.galaxy;

/** The building the camera is inside, if any, worked out separately from the collision code. */
function buildingAround(pose: CameraPose): Building | null {
  const at = tree.transformPoint(pose.frame, tree.get('planet'), pose.position);
  const { height, ...site } = locate(at);
  if (height > 200) return null;
  const { u, v } = toMap(site);
  const [column, row] = [Math.floor(u * 2 ** BLOCK_LEVEL), Math.floor(v * 2 ** BLOCK_LEVEL)];
  const key = `${column}/${row}`;
  let near = around.get(key);
  if (!near) around.set(key, (near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => byBlock.get(`${column + dx}/${row + dy}`) ?? []))));
  return (
    near.find((building) => {
      const { tile, metres } = building.block;
      const [x, y] = [(u * 2 ** BLOCK_LEVEL - tile.x) * metres, (v * 2 ** BLOCK_LEVEL - tile.y) * metres];
      const { minX, minY, maxX, maxY } = building.bounds;
      if (x < minX || x > maxX || y < minY || y > maxY || !windsAround(building, x, y)) return false;
      return height < (earth.buildings.index.roofAt(u, v) ?? building.top);
    }) ?? null
  );
}

/** Point the camera straight at something. */
function aim(frame: Frame, point: Vector3): void {
  const { pose } = navigator;
  const target = tree.transformPoint(frame, pose.frame, point);
  const up = new Vector3(0, 1, 0).applyQuaternion(pose.orientation);
  pose.orientation.setFromRotationMatrix(new Matrix4().lookAt(pose.position, target, up));
}

/** Largest on-screen move of anything nearby when the same view is handed from one frame to another. */
function jumpBetween(before: CameraPose, after: CameraPose): { worst: number; compared: number } {
  let worst = 0;
  let compared = 0;
  const origin = new Vector3();
  const points = world.landmarks().map(({ frame }) => ({ frame, at: origin }));
  // Often nothing real is in view, so also check points as close as the nearest real thing, spread over the screen.
  const reach = world.clearance(after);
  for (const pose of [before, after]) {
    for (const [x, y] of [[0, 0], [-0.8, -0.4], [0.8, -0.4], [-0.8, 0.4], [0.8, 0.4]] as const) {
      const ahead = new Vector3(x, y, -1).multiplyScalar(reach / pose.frame.metresPerUnit);
      points.push({ frame: pose.frame, at: ahead.applyQuaternion(pose.orientation).add(pose.position) });
    }
  }
  for (const { frame, at } of points) {
    const [a, b] = [gpuProject(tree, before, frame, frame, at, origin), gpuProject(tree, after, frame, frame, at, origin)];
    if (!onScreen(a) || !onScreen(b)) continue;
    worst = Math.max(worst, pixelGap(a, b));
    compared++;
  }
  return { worst, compared };
}

/** Hold keys for up to `seconds`, checking every step for jumps and for passing through anything. */
function travel(seconds: number, options: { until?: () => boolean; each?: () => void } = {}): string[] {
  const seen = [navigator.pose.frame.id];
  // Hold on to the frame itself: flying from star to star removes the old one in the same step.
  let previous = navigator.pose.frame;
  for (let t = 0; t < seconds; t += STEP) {
    if (options.until?.()) return seen;
    options.each?.();
    navigator.update(STEP);
    const { frame } = navigator.pose;
    if (frame.id !== seen.at(-1)) {
      const change = `${seen.at(-1)} to ${frame.id}`;
      const jump = jumpBetween(navigator.poseIn(previous), navigator.pose);
      expect(jump.worst, change).toBeLessThan(0.5);
      expect(jump.compared, change).toBeGreaterThanOrEqual(10);
      changes.push(change);
      worstJump = Math.max(worstJump, jump.worst);
      seen.push(frame.id);
      previous = frame;
    }
    for (const body of world.bodies) expect(altitudeOver(body.name), body.name).toBeGreaterThan(body.eyeHeight ? body.eyeHeight - 0.01 : 0);
  }
  if (options.until) throw new Error(`Did not arrive in ${seconds} s; still in ${navigator.pose.frame.id}`);
  return seen;
}

describe('free roaming', () => {
  it('takes off from the house, lands on the far side of Earth and walks', () => {
    navigator.jumpTo(1.2);
    navigator.movement.up = 1;
    navigator.movement.fast = true;
    travel(60, { until: () => altitudeOver('Earth') > 4e6 });
    expect(navigator.mode).toBe('fly');

    // Round the planet, keeping the opposite side of Earth as the goal.
    const farSide = surfacePoint({ latitude: -SITE.latitude, longitude: SITE.longitude + 180 }).normalize();
    const earth = tree.get('planet');
    const direction = () => tree.transformPoint(navigator.pose.frame, earth, navigator.pose.position).normalize();
    Object.assign(navigator.movement, { up: 0, forward: 1 });
    travel(90, {
      until: () => direction().dot(farSide) > 0.98,
      each: () => {
        // Aim along the surface towards the goal.
        const here = direction();
        const side = Math.abs(here.dot(farSide)) > 0.999 ? new Vector3(0, 0, 1) : farSide.clone();
        const along = side.addScaledVector(here, -side.dot(here)).normalize();
        const at = tree.transformPoint(navigator.pose.frame, earth, navigator.pose.position);
        aim(earth, at.addScaledVector(along, 1e6));
      },
    });

    travel(60, { until: () => navigator.mode === 'walk', each: () => aim(earth, new Vector3()) });
    expect(altitudeOver('Earth')).toBeCloseTo(1.7, 3);

    const start = tree.transformPoint(navigator.pose.frame, earth, navigator.pose.position);
    navigator.movement.fast = false;
    travel(10);
    const end = tree.transformPoint(navigator.pose.frame, earth, navigator.pose.position);
    expect(navigator.mode).toBe('walk');
    expect(altitudeOver('Earth')).toBeCloseTo(1.7, 3);
    // Ten seconds at 8 metres a second, unless something is in the way.
    expect(end.distanceTo(start)).toBeGreaterThan(5);
    expect(end.distanceTo(start)).toBeLessThan(85);

    // Still holding forward and looking down: up must win.
    aim(earth, new Vector3());
    navigator.movement.up = 1;
    travel(1);
    expect(navigator.mode).toBe('fly');
    expect(altitudeOver('Earth')).toBeGreaterThan(2);
  });

  it('flies to Mars, then a star, then another galaxy, and goes home', () => {
    navigator.jumpTo(8);
    Object.assign(navigator.movement, { forward: 1, fast: true });

    const mars = tree.get('mars');
    const toMars = travel(60, { until: () => altitudeOver('Mars') < 1e4, each: () => aim(mars, new Vector3()) });
    expect(toMars.at(-1)).toBe('mars');
    expect(toMars).not.toContain('ground');

    // Back away from Mars, then head for a star near the Sun.
    const galaxy = tree.get('galaxy');
    const proxima = stars.named('Proxima Centauri')!;
    const starId = `star-${proxima.key}-${proxima.index}`;
    const star = stars.position(proxima);
    const away = () => tree.transformPoint(navigator.pose.frame, mars, navigator.pose.position).multiplyScalar(2);
    travel(30, { until: () => altitudeOver('Mars') > 1e10, each: () => aim(mars, away()) });
    travel(90, { until: () => navigator.pose.frame.id === starId, each: () => aim(galaxy, star) });
    travel(30, { until: () => world.clearance(navigator.pose) < 1e8, each: () => aim(galaxy, star) });
    expect(world.star).toMatchObject({ id: starId, name: 'Proxima Centauri' });
    // It is a seventh of the Sun's size.
    expect(world.star!.radiusMetres / 1e8).toBeCloseTo(1.07, 0);

    const universe = tree.root;
    const andromeda = famous('Andromeda Galaxy');
    // Most of this is spent among the stars of our own galaxy, where the speed follows the nearest one.
    travel(180, { until: () => navigator.pose.frame.id === andromeda.id, each: () => aim(universe, andromeda.position) });
    expect(world.star).toBeNull();
    // Both ways through frames that only exist while you are near them.
    expect(changes).toContain(`galaxy to ${starId}`);
    expect(changes).toContain(`${starId} to galaxy`);
    expect(changes).toContain(`universe to ${andromeda.id}`);
    expect(navigator.pose.frame.name).toBe('Andromeda Galaxy');
    console.log(`worst jump ${worstJump.toExponential(2)} px over ${changes.length} frame changes`);

    navigator.movement.forward = 0;
    navigator.goHome();
    travel(4);
    expect(navigator.mode).toBe('orbit');
    expect(navigator.focus.name).toBe('the Rembrandt House');
    expect(navigator.logDistance).toBeCloseTo(MAX_LOG, 3);
    expect(tree.all().length).toBeLessThan(10 + world.bodies.length);
  }, 30_000);

  it('goes from one star of a close pair to the other', () => {
    const [first, second] = ['Rigil Kentaurus', 'Toliman'].map((name) => stars.named(name)!);
    const idOf = ({ key, index }: typeof first & {}) => `star-${key}-${index}`;
    navigator.focusOn(world.focusOnStar(first!));
    navigator.jumpTo(11);
    expect(navigator.pose.frame.id).toBe(idOf(first!));
    expect(world.star!.name).toBe('Rigil Kentaurus');

    Object.assign(navigator.movement, { forward: 1, fast: true });
    const galaxy = tree.get('galaxy');
    const target = stars.position(second!);
    const seen = travel(60, { until: () => world.star?.id === idOf(second!) && world.clearance(navigator.pose) < 1e9, each: () => aim(galaxy, target) });
    expect(seen.at(-1)).toBe(idOf(second!));
    expect(tree.all().filter(({ id }) => id.startsWith('star-'))).toHaveLength(1);
  });

  it('finds the companion of a star beside it, and stops short of that too', () => {
    navigator.jumpTo(12);
    const algol = stars.named('Algol')!;
    navigator.focusOn(world.focusOnStar(algol));
    navigator.jumpTo(11);
    navigator.jumpTo(Math.log10(8 * world.star!.radiusMetres));
    const companion = world.companion!;
    expect(companion.radiusMetres / SUN_RADIUS).toBeCloseTo(3.48, 2);
    // Whoever comes from the Sun has it in view, and a click on it leads to the star it belongs to.
    const at = projectToScreen(tree, navigator.pose, VIEWPORT, companion.frame, new Vector3())!;
    expect(at.x > 0 && at.x < VIEWPORT.width && at.y > 0 && at.y < VIEWPORT.height).toBe(true);
    expect(world.placeOf(world.pick(navigator.pose, VIEWPORT, at.x, at.y)!)).toMatchObject({ kind: 'star', star: algol });
    expect(world.landmarks().map(({ name }) => name)).toContain('Companion star');

    Object.assign(navigator.movement, { forward: 1, fast: true });
    const over = () => world.metresTo(navigator.pose, companion.frame) - companion.radiusMetres;
    travel(60, { until: () => over() < 0.1 * companion.radiusMetres, each: () => aim(companion.frame, new Vector3()) });
    travel(3, { each: () => aim(companion.frame, new Vector3()) });
    expect(navigator.pose.frame).toBe(companion.frame);
    expect(over()).toBeGreaterThan(0);

    // Another star, without one, takes its place.
    navigator.movement.forward = 0;
    navigator.goHome();
    travel(4);
    navigator.jumpTo(12);
    navigator.focusOn(world.focusOnStar(stars.named('Vega')!));
    navigator.jumpTo(11);
    expect(world.star!.name).toBe('Vega');
    expect(world.companion).toBeNull();
    expect(tree.all().filter(({ id }) => id.includes('companion'))).toHaveLength(0);
  });

  it('flies to every planet and stops short of it', () => {
    for (const { name, frame, eyeHeight } of world.bodies.filter((body) => body.planet)) {
      navigator.goHome();
      navigator.jumpTo(8);
      Object.assign(navigator.movement, { forward: 1, fast: true });
      const seen = travel(90, { until: () => altitudeOver(name) < 0.06 * world.bodies.find((b) => b.name === name)!.radiusMetres, each: () => aim(frame, new Vector3()) });
      expect(seen.at(-1), name).toBe(frame.id);
      travel(3, { each: () => aim(frame, new Vector3()) });
      // The giants have no ground to land on.
      if (eyeHeight === null) expect(navigator.mode, name).toBe('fly');
      navigator.movement.forward = 0;
    }
  });

  it('never passes through the ground or into any building, whatever keys are pressed', () => {
    const random = seededRandom(99);
    let nearWalls = 0;
    // Many short routes, because it soon gets too high up to meet any walls.
    for (let route = 0; route < 40; route++) {
      navigator.jumpTo(0.5 + random() * (route % 10 < 7 ? 2 : 8));
      for (let burst = 0; burst < 25; burst++) {
        const pick = () => Math.floor(random() * 3) - 1;
        Object.assign(navigator.movement, { forward: pick(), right: pick(), up: pick(), fast: random() < 0.5 });
        navigator.turnBy((random() - 0.5) * 3, (random() - 0.5) * 2);
        if (random() < 0.3) navigator.zoomBy((random() - 0.6) * 3);
        travel(0.2);
        const { pose } = navigator;
        expect(pose.position.toArray().every(Number.isFinite)).toBe(true);
        expect(pose.orientation.length()).toBeCloseTo(1, 9);
        expect(buildingAround(pose)).toBeNull();
        if (world.clearance(pose) < 1) nearWalls++;
      }
    }
    expect(nearWalls).toBeGreaterThan(10);
  });

  it('gets from one kind of thing to another within seconds, and slows down for where it goes', () => {
    /** Seconds from beside one thing to within a distance of another, in metres, flying straight at it. */
    const fly = (from: Focus, log: number, to: Focus, near: number): number => {
      navigator.movement.forward = 0;
      navigator.focusOn(from);
      navigator.jumpTo(log);
      navigator.roam();
      navigator.board();
      navigator.focusOn(to);
      navigator.helm.speed = 1;
      let seconds = 0;
      const { frame, position } = to.anchor;
      travel(30, { until: () => navigator.logDistance < Math.log10(near), each: () => (aim(frame, position), (seconds += STEP)) });
      expect(navigator.logDistance).toBeLessThan(Math.log10(near));
      // It arrives, rather than racing past.
      travel(0.3, { each: () => aim(frame, position) });
      expect(navigator.logDistance).toBeLessThan(Math.log10(near));
      navigator.disembark();
      return seconds;
    };
    // Neither so fast that nobody sees it coming, nor so slow that it gets boring.
    const expectAbout = (seconds: number, least: number, most: number) => {
      expect(seconds).toBeGreaterThan(least);
      expect(seconds).toBeLessThan(most);
    };
    expectAbout(fly(focusOnBody('planet'), 7.5, focusOnBody('mars'), 2e7), 5, 10);
    expectAbout(fly(focusOnBody('mars'), 7.5, focusOnBody('saturn'), 1e9), 8, 14);
    // Past many stars and small galaxies, none of which hold it up.
    const seconds = fly(world.focusOnMilkyWay(), 21.2, world.focusOnGalaxy(famous('Andromeda Galaxy')), 3e21);
    expectAbout(seconds, 3, 8);
  });

  it('does not race out of the solar system', () => {
    navigator.focusOn(focusOnBody('planet'));
    navigator.jumpTo(10);
    navigator.roam();
    navigator.board();
    navigator.turnBy(Math.PI, 0);
    navigator.helm.speed = 1;
    travel(6);
    // A tenth of a light-year.
    expect(world.metresTo(navigator.pose, tree.get('system'))).toBeLessThan(1e15);
    expect(world.metresTo(navigator.pose, tree.get('system'))).toBeGreaterThan(1e12);
  });

  it('lets a ship go fast right over the ground, but not through walls', () => {
    const random = seededRandom(7);
    navigator.jumpTo(1.2);
    navigator.roam();
    navigator.board();
    travel(STEP);
    // Every step it takes is checked for walls. Note the longest one of those that lead further than half the way to the nearest.
    const { keepOut } = world;
    let longest = 0;
    world.keepOut = (pose) => {
      const from = navigator['flight'].pose;
      const step = tree.transformPoint(pose.frame, from.frame, pose.position).distanceTo(from.position) * from.frame.metresPerUnit;
      if (step > 0.501 * world.clearance(from)) longest = Math.max(longest, step);
      return keepOut.call(world, pose);
    };
    navigator.helm.speed = 1;
    let fastest = 0;
    for (let burst = 0; burst < 60; burst++) {
      navigator.turnBy((random() - 0.5) * 3, 0);
      // Down to the streets again, whenever it has got out of them.
      navigator.turnBy(0, world.heightOverEarth(navigator.pose) > 12 ? -0.5 : 0.1);
      for (const step of [1 / 60, STEP, 0.1]) {
        for (let i = 0; i < 8; i++) {
          navigator.update(step);
          expect(buildingAround(navigator.pose)).toBeNull();
          if (world.heightOverEarth(navigator.pose) < 4) fastest = Math.max(fastest, navigator.speed);
        }
      }
    }
    expect(fastest).toBeGreaterThan(80);
    // Half a metre is less than any wall, whatever the pictures take.
    expect(longest).toBeLessThan(0.55);
    // Pulled back a little, it can still be steered along a street.
    navigator.helm.speed = 0.25;
    travel(1);
    expect(navigator.speed).toBeLessThan(120);
  });

  it('gathers speed among the stars only while going at full speed', () => {
    const among = () => {
      navigator.focusOn(focusOnBody('planet'));
      navigator.jumpTo(17.3);
      navigator.roam();
      navigator.board();
      // Away from there, with nothing in particular ahead.
      navigator.turnBy(Math.PI, 0);
    };
    among();
    navigator.helm.speed = 1;
    travel(1);
    const early = navigator.speed;
    travel(3);
    expect(navigator.speed).toBeGreaterThan(8 * early);
    navigator.helm.speed = 0.5;
    travel(2);
    expect(navigator.speed).toBeLessThan(5 * early);
    navigator.helm.speed = 0;
    travel(1.5);
    expect(navigator.speed).toBe(0);
    navigator.disembark();
  });

  it('gets closer to the ground and away from it by zooming, wherever it looks', () => {
    const tilt = (pitch: number) => {
      const { pose } = navigator;
      const { up } = world.ground(pose)!;
      navigator.turnBy(0, pitch - Math.asin(new Vector3(0, 0, -1).applyQuaternion(pose.orientation).dot(up)));
    };
    navigator.jumpTo(0.7);
    navigator.movement.up = -1;
    travel(5, { until: () => navigator.mode === 'walk' });
    navigator.movement.up = 0;
    travel(2.5);
    for (const pitch of [-0.8, 0, 0.8]) {
      tilt(pitch);
      const before = altitudeOver('Earth');
      for (let i = 0; i < 30; i++) {
        navigator.zoomBy(0.04);
        travel(STEP);
      }
      expect(navigator.mode, `looking up by ${pitch}`).toBe('fly');
      expect(altitudeOver('Earth'), `looking up by ${pitch}`).toBeGreaterThan(before + 3);
      tilt(-1.2);
      for (let i = 0; i < 200 && navigator.mode === 'fly'; i++) {
        navigator.zoomBy(-0.1);
        travel(STEP);
      }
      expect(navigator.mode).toBe('walk');
    }
  });

  it('walks the streets around the house without going through a wall', () => {
    const random = seededRandom(12);
    let far = 0;
    let bumps = 0;
    let highestStep = 0;
    for (let route = 0; route < 12; route++) {
      navigator.jumpTo(0.7);
      Object.assign(navigator.movement, { forward: 0, right: 0, up: -1, fast: false });
      travel(5, { until: () => navigator.mode === 'walk' });
      Object.assign(navigator.movement, { forward: 1, up: 0, fast: true });
      const start = navigator.pose.position.clone();
      let last = start.clone();
      navigator.turnBy(random() * 2 * Math.PI, 0);
      for (let step = 0; step < 900; step++) {
        navigator.update(STEP);
        const { pose } = navigator;
        expect(navigator.mode).toBe('walk');
        expect(altitudeOver('Earth')).toBeCloseTo(1.7, 2);
        expect(buildingAround(pose)).toBeNull();
        const climbed = locate(pose.position).height - locate(last).height;
        const moved = Math.sqrt(Math.max(0, pose.position.distanceToSquared(last) - climbed ** 2));
        // Walking fast covers about half a metre per step; sliding round a corner can add a little.
        expect(moved).toBeLessThan(0.85);
        // Low things, such as a houseboat's deck, can be stepped onto and off again.
        highestStep = Math.max(highestStep, climbed);
        expect(climbed).toBeLessThan(1.4);
        expect(climbed).toBeGreaterThan(-2.5);
        // Up against a wall: turn and try another way.
        if (step > 20 && moved < 0.25) {
          navigator.turnBy((random() - 0.5) * 3, 0);
          bumps++;
        }
        last = pose.position.clone();
      }
      far = Math.max(far, navigator.pose.position.distanceTo(start));
      navigator.movement.forward = 0;
    }
    console.info(`walked up to ${far.toFixed(0)} m from the start, ${bumps} walls met, highest step ${highestStep.toFixed(2)} m`);
    expect(bumps).toBeGreaterThan(20);
    expect(far).toBeGreaterThan(80);
  }, 30_000);

  it('looks up from the ground after landing, but not once the user has turned the view', () => {
    const tilt = () => {
      const { pose } = navigator;
      return Math.asin(new Vector3(0, 0, -1).applyQuaternion(pose.orientation).dot(world.ground(pose)!.up));
    };
    const land = () => {
      navigator.jumpTo(1.2);
      navigator.turnBy(0, 1.2);
      navigator.update(0);
      Object.assign(navigator.movement, { up: -1 });
      travel(12, { until: () => navigator.mode === 'walk' });
      navigator.movement.up = 0;
    };
    land();
    expect(tilt()).toBeLessThan(-0.8);
    travel(2.5);
    expect(tilt()).toBeGreaterThan(-0.1);
    land();
    navigator.turnBy(0, 0.01);
    const before = tilt();
    travel(2.5);
    expect(tilt()).toBeCloseTo(before, 3);
  });
});

describe('choosing a focus', () => {
  it('never moves or turns the camera at the moment of choosing', () => {
    const random = seededRandom(5);
    for (const log of [1.5, 5, 8.5, 12, 18, 23]) {
      navigator.jumpTo(log);
      const before = { ...navigator.pose, position: navigator.pose.position.clone(), orientation: navigator.pose.orientation.clone() };
      const free = world.clearance(before) / before.frame.metresPerUnit;
      const target = random() < 0.5 ? 'mars' : 'jupiter';
      navigator.focusOn(focusOnBody(target));
      navigator.update(0);
      const after = navigator.poseIn(before.frame);
      expect(after.position.distanceTo(before.position) / free, `moved at 10^${log} m`).toBeLessThan(1e-3);
      expect(after.orientation.angleTo(before.orientation), `turned at 10^${log} m`).toBeLessThan(1e-6);

      for (let i = 0; i < 60; i++) navigator.update(STEP);
      const seen = projectToScreen(tree, navigator.pose, VIEWPORT, tree.get(target), new Vector3())!;
      expect(Math.hypot(seen.x - VIEWPORT.width / 2, seen.y - VIEWPORT.height / 2)).toBeLessThan(0.5);
      navigator.focusOn(house());
    }
  });

  it('arrives at a new place looking down at it, even from the far side of Earth', () => {
    navigator.jumpTo(3);
    travel(1);
    const site = { latitude: -33.8568, longitude: 151.2153 };
    navigator.moveHome(world.focusOn(earth.spotAt(site), 'Sydney'), 3.5);
    travel(8);
    expect(navigator.focus.name).toBe('Sydney');
    expect(navigator.logDistance).toBeCloseTo(3.5, 2);
    expect(world.heightOverEarth(navigator.pose) / 10 ** 3.5).toBeCloseTo(Math.sin(0.42), 1);
  });

  it('gets nearer all the way when coming home from a star', () => {
    navigator.travelTo(world.focusOnStar(stars.named('Vega')!), 11);
    for (let i = 0; i < 90; i++) navigator.update(STEP);
    navigator.goHome(2);
    const { anchor } = navigator.focus;
    for (let i = 0; i < 60; i++) {
      const { frame, position } = navigator.update(STEP);
      const metres = tree.transformPoint(anchor.frame, frame, anchor.position).distanceTo(position) * frame.metresPerUnit;
      // The camera is where the readout says, and does not hang back among the stars until the last moment.
      expect(Math.log10(metres) - navigator.logDistance, `step ${i}`).toBeLessThan(0.5);
    }
    expect(navigator.logDistance).toBeCloseTo(2, 2);
  });

  it('arrives on the sunny side of every planet', () => {
    for (const body of world.bodies.filter(({ name }) => name !== 'Sun')) {
      navigator.travelTo(world.focusOnBody(body), Math.log10(4 * body.radiusMetres), world.litSide(body));
      for (let i = 0; i < 90; i++) navigator.update(STEP);
      const { pose } = navigator;
      const camera = tree.transformPoint(pose.frame, body.frame, pose.position);
      const sun = tree.transformPoint(tree.get('system'), body.frame, new Vector3());
      expect(camera.angleTo(sun), body.name).toBeLessThan(0.65);
      expect(camera.length() / body.radiusMetres, body.name).toBeCloseTo(4, 2);
    }
  });

  it('shows a constellation just above Earth', () => {
    for (const name of ['Orion', 'Ursa Major', 'Crux', 'Sagittarius', 'Octans']) {
      const middle = stars.directionOf(name)!;
      const towards = world.fromGalaxy(middle);
      navigator.travelTo(world.focusOnBody(world.bodies.find((body) => body.name === 'Earth')!), 10, world.lookingPast(middle));
      for (let i = 0; i < 90; i++) navigator.update(STEP);
      const { frame, orientation } = navigator.pose;
      const seen = towards.applyQuaternion(tree.rotation(tree.root, frame)).applyQuaternion(orientation.clone().conjugate());
      expect(Math.atan2(seen.y, -seen.z), name).toBeCloseTo(0.14, 1);
      expect(Math.abs(seen.x), name).toBeLessThan(0.02);
    }
  });

  it('picks what is under the pointer', () => {
    const click = (frame: Frame, point = new Vector3()) => {
      const at = projectToScreen(tree, navigator.pose, VIEWPORT, frame, point)!;
      return world.pick(navigator.pose, VIEWPORT, at.x, at.y)?.name;
    };
    navigator.jumpTo(1);
    expect(click(tree.get('planet'), navigator.focus.anchor.position)).toBe('a building');
    const street = navigator.focus.anchor.position.clone().addScaledVector(surfaceNormal(SITE), -1.6);
    street.addScaledVector(new Vector3(0, -1, 0).applyQuaternion(earth.spotAt(SITE).axes), 3);
    expect(click(tree.get('planet'), street)).toBe('a spot on Earth');

    navigator.jumpTo(12.6);
    for (const [id, name] of [['mars', 'Mars'], ['jupiter', 'Jupiter'], ['system', 'the Sun']] as const) {
      expect(click(tree.get(id))).toBe(name);
    }
    // A moon beside its planet can be picked once the two are apart on the screen.
    navigator.travelTo(world.focusOnBody(world.bodies.find(({ name }) => name === 'Jupiter')!), 10);
    navigator.jumpTo(10);
    navigator.update(1);
    expect(click(tree.get('europa'))).toBe('Europa');
    // The rings of Saturn belong to it, but the gap inside them does not.
    const saturn = tree.get('saturn');
    navigator.travelTo(world.focusOnBody(world.bodies.find(({ name }) => name === 'Saturn')!), 9, new Vector3(0, 0, 1).applyQuaternion(tree.rotation(saturn, tree.root)));
    navigator.jumpTo(9);
    navigator.update(1);
    expect([0, 1e8, 1.35e8].map((x) => click(saturn, new Vector3(x, 0, 0)))).toEqual(['Saturn', 'Saturn', 'Saturn']);
    for (const x of [6.5e7, 1.6e8]) expect(click(saturn, new Vector3(0, x, 0))).not.toBe('Saturn');
    navigator.goHome();
    navigator.jumpTo(22.5);
    const { pose } = navigator;
    galaxies.update({ pose, local: rebase(tree, pose, tree.root), viewport: VIEWPORT, pixelsPerRadian: pixelsPerRadian(VIEWPORT) } as ViewState);
    expect(click(tree.root, famous('Triangulum Galaxy').position)).toBe('Triangulum Galaxy');
    // Up close, the galaxy being visited stands in for its dot.
    expect(click(tree.root, famous('Andromeda Galaxy').position)).toBe('Andromeda Galaxy');
    navigator.jumpTo(24.5);
    expect(click(tree.get('galaxy'))).toBe('the Milky Way');
  });

  it('goes to every famous galaxy, sees it from our side, and can look back at the Milky Way', () => {
    for (const { name, galaxy } of galaxies.famous) {
      const away = 2 * galaxy.diameter * PARSEC;
      navigator.travelTo(world.focusOnGalaxy(galaxy), Math.log10(away), world.sideFacingUs(galaxy.position));
      for (let i = 0; i < 75; i++) navigator.update(STEP);
      expect(navigator.focus.name).toBe(name);
      expect(world.otherGalaxy?.galaxy.id, name).toBe(galaxy.id);
      expect(navigator.pose.frame, name).toBe(world.otherGalaxy!.frame);
      const eye = tree.transformPoint(navigator.pose.frame, tree.root, navigator.pose.position);
      expect((eye.distanceTo(galaxy.position) * MEGAPARSEC) / away, name).toBeCloseTo(1, 2);
      // The camera is between us and the galaxy, so the Milky Way is behind it.
      const sun = () => projectToScreen(tree, navigator.pose, VIEWPORT, tree.get('galaxy'), SUN_IN_GALAXY);
      expect(sun(), name).toBeNull();
      navigator.travelTo(world.focusOnGalaxy(galaxy), Math.log10(away), world.sideFacingUs(galaxy.position).negate());
      for (let i = 0; i < 75; i++) navigator.update(STEP);
      const home = sun()!;
      expect(Math.hypot(home.x - VIEWPORT.width / 2, home.y - VIEWPORT.height / 2), name).toBeLessThan(5);
      expect(tree.all().filter(({ id }) => id.startsWith('galaxy-')), name).toHaveLength(1);
    }
  });

  it('keeps to the galaxy that was asked for beside a larger neighbour', () => {
    // Messier 32 is right beside Andromeda, which looks far larger from there.
    const small = famous('Messier 32');
    navigator.travelTo(world.focusOnGalaxy(small), Math.log10(2 * small.diameter * PARSEC));
    for (let i = 0; i < 90; i++) navigator.update(STEP);
    expect(world.otherGalaxy!.galaxy.id).toBe(small.id);
    // Without a wish, the one that looks largest is shown.
    navigator.goHome();
    navigator.jumpTo(22);
    expect(world.otherGalaxy!.galaxy.id).toBe(famous('Andromeda Galaxy').id);
  });

  it('shows no other galaxies among the real stars, and brings them back gradually', () => {
    let last = 1;
    for (let log = 23; log > 19; log -= 0.05) {
      navigator.jumpTo(log);
      const shown = world.galaxiesShown(navigator.pose);
      expect(last - shown, `at 10^${log.toFixed(2)} m`).toBeLessThan(0.12);
      expect(shown, `at 10^${log.toFixed(2)} m`).toBeLessThanOrEqual(last);
      last = shown;
    }
    expect(last).toBe(0);
    expect(world.otherGalaxy).toBeNull();
  });

  it('picks a star in the night sky and flies to it', () => {
    navigator.jumpTo(13);
    const galaxy = tree.get('galaxy');
    const local = rebase(tree, navigator.pose, galaxy);
    stars.update({ pose: navigator.pose, local, viewport: VIEWPORT, pixelsPerRadian: pixelsPerRadian(VIEWPORT) } as ViewState);
    const onView = ({ position }: { position: Vector3 }) => projectToScreen(tree, navigator.pose, VIEWPORT, galaxy, position);
    const middle = (at: ReturnType<typeof onView>) => at !== null && at.x > 400 && at.x < 1500 && at.y > 100 && at.y < 400;
    const star = stars.brightestNamed(local.position, 60, 4).find((named) => middle(onView(named)))!;
    const at = onView(star)!;
    const focus = world.pick(navigator.pose, VIEWPORT, at.x + 2, at.y)!;
    expect(focus.name).toBe(star.name);

    navigator.focusOn(focus);
    navigator.jumpTo(11);
    expect(world.star!.name).toBe(star.name);
    expect(navigator.pose.frame).toBe(world.star!.frame);
  });

});

describe('steadiness', () => {
  it('has no visible jitter 2 m above the ground at 100 random places on Earth', () => {
    const random = seededRandom(3);
    const earth = tree.get('planet');
    let worst = 0;
    for (let place = 0; place < 100; place++) {
      const up = randomDirection(random);
      const centre = up.clone().multiplyScalar(EARTH_RADIUS);
      const level = levelAxes(up);
      const position = up.clone().multiplyScalar(EARTH_RADIUS + 2);
      const vertices = Array.from({ length: 12 }, () => {
        const angle = random() * 2 * Math.PI;
        const reach = 2 + random() ** 2 * 200;
        return new Vector3(reach * Math.cos(angle), reach * Math.sin(angle), 0).applyQuaternion(level);
      });
      const last = vertices.map(() => null as { x: number; y: number } | null);
      for (let step = 0; step < 20; step++) {
        const look = new Matrix4().lookAt(new Vector3(), new Vector3(Math.cos(step * 0.001), Math.sin(step * 0.001), -0.15), new Vector3(0, 0, 1));
        const pose: CameraPose = { frame: earth, position, orientation: level.clone().multiply(new Quaternion().setFromRotationMatrix(look)) };
        vertices.forEach((vertex, i) => {
          const drawn = gpuProject(tree, pose, earth, earth, centre, vertex);
          const exact = exactProject(tree, pose, earth, centre, vertex);
          const error = onScreen(drawn) && onScreen(exact) ? { x: drawn.x - exact.x, y: drawn.y - exact.y } : null;
          if (error && last[i]) worst = Math.max(worst, pixelGap(error, last[i]!));
          last[i] = error;
        });
      }
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(0.1);
  });
});

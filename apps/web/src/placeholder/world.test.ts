import { Matrix4, Quaternion, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createCosmos,
  EARTH_RADIUS,
  levelAxes,
  locate,
  MAX_LOG,
  Navigator,
  pixelsPerRadian,
  projectToScreen,
  rebase,
  surfaceNormal,
  surfacePoint,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type ViewState,
} from '@universe/engine';
import { BLOCK_LEVEL, Ephemeris, toMap, type Building, type Earth, type Stars } from '@universe/layers';
import { loadAround, testEarth, testStars, windsAround } from '../../../../packages/layers/test/support';
import { exactProject, gpuProject, onScreen, pixelGap, VIEWPORT } from '../../../../packages/engine/test/gpu';
import { randomDirection, seededRandom } from './clouds';
import { PlaceholderWorld } from './world';

/** The Rembrandt House in Amsterdam. */
const SITE = { latitude: 52.36936, longitude: 4.90122 };
const STEP = 1 / 30;
const EPHEMERIS = new Ephemeris(new Date('2027-06-01T10:00Z'));

let earth: Earth;
let stars: Stars;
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
  [buildings, stars] = await Promise.all([loadAround(earth, SITE, 4), testStars()]);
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
  world = new PlaceholderWorld({ tree, earth, stars, ephemeris: EPHEMERIS });
  navigator = new Navigator({ tree, world, home: { focus: house(), logDistance: MAX_LOG, yaw: 0.45, pitch: 0.42 } });
});

const altitudeOver = (name: string) => {
  if (name === 'Earth') return world.heightOverEarth(navigator.pose);
  const body = world.bodies.find((b) => b.name === name)!;
  return world.metresTo(navigator.pose, body.frame) - body.radiusMetres;
};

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
    expect(end.distanceTo(start)).toBeGreaterThan(5);
    expect(end.distanceTo(start)).toBeLessThan(45);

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
    const { index } = world.galaxies.nearest(new Vector3());
    const target = world.galaxies.position(index);
    travel(120, { until: () => navigator.pose.frame.id === `galaxy-${index}`, each: () => aim(universe, target) });
    expect(world.star).toBeNull();
    // Both ways through frames that only exist while you are near them.
    expect(changes).toContain(`galaxy to ${starId}`);
    expect(changes).toContain(`${starId} to galaxy`);
    expect(changes).toContain(`universe to galaxy-${index}`);
    console.log(`worst jump ${worstJump.toExponential(2)} px over ${changes.length} frame changes`);

    navigator.movement.forward = 0;
    navigator.goHome();
    travel(4);
    expect(navigator.mode).toBe('orbit');
    expect(navigator.focus.name).toBe('the Rembrandt House');
    expect(navigator.logDistance).toBeCloseTo(MAX_LOG, 3);
    expect(tree.all().length).toBeLessThan(20);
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
    for (let route = 0; route < 10; route++) {
      navigator.jumpTo(0.5 + random() * (route < 7 ? 2 : 8));
      for (let burst = 0; burst < 25; burst++) {
        const pick = () => Math.floor(random() * 3) - 1;
        Object.assign(navigator.movement, { forward: pick(), right: pick(), up: pick(), fast: random() < 0.5 });
        navigator.turnBy((random() - 0.5) * 3, (random() - 0.5) * 2);
        if (random() < 0.3) navigator.zoomBy((random() - 0.6) * 3);
        travel(0.7);
        const { pose } = navigator;
        expect(pose.position.toArray().every(Number.isFinite)).toBe(true);
        expect(pose.orientation.length()).toBeCloseTo(1, 9);
        expect(buildingAround(pose)).toBeNull();
        if (world.clearance(pose) < 1) nearWalls++;
      }
    }
    expect(nearWalls).toBeGreaterThan(10);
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
    navigator.jumpTo(22.5);
    expect(world.pick(navigator.pose, VIEWPORT, 5, 5)?.name ?? 'nothing').toMatch(/test|nothing/);
    navigator.jumpTo(24.5);
    expect(click(tree.get('galaxy'))).toBe('the Milky Way');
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

  function focusOnBody(id: string) {
    navigator.update(0);
    const body = world.bodies.find((b) => b.frame.id === id)!;
    const { focus } = navigator;
    return { name: body.title, anchor: { frame: body.frame, position: new Vector3() }, horizons: focus.horizons.slice(1), minLog: 5 };
  }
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

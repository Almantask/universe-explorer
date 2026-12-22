import { Matrix4, Quaternion, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createCosmos,
  EARTH_RADIUS,
  houseFocus,
  levelAxes,
  MAX_LOG,
  Navigator,
  projectToScreen,
  surfacePoint,
  type CameraPose,
  type Frame,
  type FrameTree,
} from '@universe/engine';
import { exactProject, gpuProject, onScreen, pixelGap, VIEWPORT } from '../../../../packages/engine/test/gpu';
import { randomDirection, seededRandom } from './clouds';
import { PlaceholderWorld } from './world';

const SITE = { latitude: 51.4779, longitude: -0.0015 };
const STEP = 1 / 30;

let tree: FrameTree;
let world: PlaceholderWorld;
let navigator: Navigator;
/** Every frame change made while travelling, and the largest on-screen jump any of them caused. */
let changes: string[] = [];
let worstJump = 0;

beforeEach(() => {
  changes = [];
  worstJump = 0;
  tree = createCosmos(SITE);
  world = new PlaceholderWorld(tree);
  navigator = new Navigator({ tree, world, home: { focus: houseFocus(tree), logDistance: MAX_LOG, yaw: 0.45, pitch: 0.42 } });
});

const altitudeOver = (name: string) => {
  const body = world.bodies.find((b) => b.name === name)!;
  return world.metresTo(navigator.pose, body.frame) - body.radiusMetres;
};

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
  for (let t = 0; t < seconds; t += STEP) {
    if (options.until?.()) return seen;
    options.each?.();
    navigator.update(STEP);
    const { frame } = navigator.pose;
    if (frame.id !== seen.at(-1)) {
      const previous = tree.all().find((f) => f.id === seen.at(-1));
      const change = `${seen.at(-1)} to ${frame.id}`;
      if (!previous) throw new Error(`${change}: the old frame went away before the change could be checked`);
      const jump = jumpBetween(navigator.poseIn(previous), navigator.pose);
      expect(jump.worst, change).toBeLessThan(0.5);
      expect(jump.compared, change).toBeGreaterThanOrEqual(10);
      changes.push(change);
      worstJump = Math.max(worstJump, jump.worst);
      seen.push(frame.id);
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
    const farSide = surfacePoint({ latitude: -SITE.latitude, longitude: SITE.longitude + 180 }, 1);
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
    const starIndex = world.stars.nearest(tree.transformPoint(tree.get('system'), galaxy, new Vector3())).index;
    const star = world.stars.position(starIndex);
    const away = () => tree.transformPoint(navigator.pose.frame, mars, navigator.pose.position).multiplyScalar(2);
    travel(30, { until: () => altitudeOver('Mars') > 1e10, each: () => aim(mars, away()) });
    travel(90, { until: () => navigator.pose.frame.id === `galaxy-star-${starIndex}`, each: () => aim(galaxy, star) });
    travel(30, { until: () => world.clearance(navigator.pose) < 1e9, each: () => aim(galaxy, star) });

    const universe = tree.root;
    const { index } = world.galaxies.nearest(new Vector3());
    const target = world.galaxies.position(index);
    travel(120, { until: () => navigator.pose.frame.id === `galaxy-${index}`, each: () => aim(universe, target) });
    expect(world.star).toBeNull();
    // Both ways through frames that only exist while you are near them.
    expect(changes).toContain(`galaxy to galaxy-star-${starIndex}`);
    expect(changes).toContain(`galaxy-star-${starIndex} to galaxy`);
    expect(changes).toContain(`universe to galaxy-${index}`);
    console.log(`worst jump ${worstJump.toExponential(2)} px over ${changes.length} frame changes`);

    navigator.movement.forward = 0;
    navigator.goHome();
    travel(4);
    expect(navigator.mode).toBe('orbit');
    expect(navigator.focus.name).toBe('the house');
    expect(navigator.logDistance).toBeCloseTo(MAX_LOG, 3);
    expect(tree.all().length).toBeLessThan(20);
  });

  it('never passes through the ground or into the house, whatever keys are pressed', () => {
    const random = seededRandom(99);
    const house = tree.get('ground');
    for (let route = 0; route < 10; route++) {
      navigator.jumpTo(0.5 + random() * 8);
      for (let burst = 0; burst < 25; burst++) {
        const pick = () => Math.floor(random() * 3) - 1;
        Object.assign(navigator.movement, { forward: pick(), right: pick(), up: pick(), fast: random() < 0.5 });
        navigator.turnBy((random() - 0.5) * 3, (random() - 0.5) * 2);
        if (random() < 0.3) navigator.zoomBy((random() - 0.6) * 3);
        travel(0.7);
        const { pose } = navigator;
        expect(pose.position.toArray().every(Number.isFinite)).toBe(true);
        expect(pose.orientation.length()).toBeCloseTo(1, 9);
        const at = tree.transformPoint(pose.frame, house, pose.position);
        expect(Math.abs(at.x) < 5 && at.y > 0 && at.y < 8 && at.z > -1 && at.z < 8).toBe(false);
      }
    }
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
      navigator.focusOn(houseFocus(tree));
    }
  });

  it('picks what is under the pointer', () => {
    const click = (frame: Frame, point = new Vector3()) => {
      const at = projectToScreen(tree, navigator.pose, VIEWPORT, frame, point)!;
      return world.pick(navigator.pose, VIEWPORT, at.x, at.y)?.name;
    };
    navigator.jumpTo(1.5);
    expect(click(tree.get('ground'), new Vector3(0, 0, 1.5))).toBe('the house');
    expect(world.pick(navigator.pose, VIEWPORT, 200, 1000)?.name).toBe('a spot on Earth');

    navigator.jumpTo(12.6);
    for (const [id, name] of [['mars', 'Mars'], ['jupiter', 'Jupiter'], ['system', 'the Sun']] as const) {
      expect(click(tree.get(id))).toBe(name);
    }
    navigator.jumpTo(22.5);
    expect(world.pick(navigator.pose, VIEWPORT, 5, 5)?.name ?? 'nothing').toMatch(/test|nothing/);
    navigator.jumpTo(24.5);
    expect(click(tree.get('galaxy'))).toBe('the Milky Way');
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

  it('keeps a star steady while flying right up to it', () => {
    const galaxy = tree.get('galaxy');
    const index = 1234;
    const star = world.stars.position(index);
    const { array } = world.stars.points.geometry.getAttribute('position');
    for (const parsecs of [100, 1, 1e-2, 1e-4]) {
      const position = star.clone().add(new Vector3(parsecs, 0, 0));
      const orientation = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(1, 0.1, 0), new Vector3(), new Vector3(0, 0, 1)));
      const pose: CameraPose = { frame: galaxy, position, orientation };
      world.stars.follow(position);
      const vertex = new Vector3().fromArray(array, index * 3);
      const drawn = gpuProject(tree, pose, galaxy, galaxy, world.stars.points.position, vertex)!;
      const exact = projectToScreen(tree, pose, VIEWPORT, galaxy, star)!;
      expect(pixelGap(drawn, exact), `${parsecs} pc away`).toBeLessThan(0.1);
    }
  });
});

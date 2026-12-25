import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  chooseFrame, createCosmos, EARTH_RADIUS, levelAxes, locate, Orbit, placeFocus, rebase, surfaceNormal, surfacePoint, type CameraPose, type Focus, type Frame,
} from '../src';
import { daylightAt } from './places';
import { exactProject, gpuProject, naiveProject, onScreen, pixelGap } from './gpu';

const site = { latitude: 51.4779, longitude: -0.0015 };
const tree = createCosmos(daylightAt(site));
const level = levelAxes(surfaceNormal(site));
const house: Focus = {
  ...placeFocus(tree, 'the house', { frame: tree.get('planet'), position: surfacePoint(site, 1.5) }, level, EARTH_RADIUS),
  minLog: 0,
};

function orbitAt(log: number, yaw = 0.4, pitch = 0.5): Orbit {
  const orbit = new Orbit(tree, house);
  orbit.yaw = yaw;
  orbit.pitch = pitch;
  orbit.jumpTo(log);
  return orbit;
}

describe('something very small on the ground', () => {
  const small: Focus = { ...house, minLog: -5, lowestPitch: () => 0.5, highestPitch: () => 1.2, front: { halfWidth: 0.75, fullBelow: -0.6, freeAbove: 0.5 }, freeBelow: -2 };
  const reached = (log: number, yaw: number, pitch: number) => {
    const orbit = new Orbit(tree, small);
    [orbit.yaw, orbit.pitch] = [yaw, pitch];
    orbit.jumpTo(log);
    const { position, frame } = orbit.pose();
    return Math.asin(position.clone().sub(tree.transformPoint(small.anchor.frame, frame, small.anchor.position)).normalize().dot(new Vector3(0, 0, 1).applyQuaternion(tree.rotation(tree.get('planet'), frame).multiply(level))));
  };

  it('is seen from above, until there is no ground left to be under', () => {
    for (const log of [0, -1, -2]) expect(reached(log, 0, -1), `10^${log} m`).toBeCloseTo(0.5, 3);
    for (const log of [-2.5, -3, -5]) expect(reached(log, 0, -1), `10^${log} m`).toBeCloseTo(-1, 3);
    // It opens up little by little.
    let last = reached(-2, 0, -1);
    for (let log = -2; log > -2.6; log -= 0.01) {
      const pitch = reached(log, 0, -1);
      expect(Math.abs(pitch - last)).toBeLessThan(0.08);
      last = pitch;
    }
  });
});

/** Test points spread through every frame, from a door handle to the edge of the universe. */
const landmarks = tree.all().flatMap((frame) => {
  const outer = frame.spec.contentRadiusMetres / frame.metresPerUnit;
  const points = [new Vector3()];
  for (let i = 0; i < 60; i++) {
    const radius = outer * 10 ** (-(i % 6));
    const z = 1 - (2 * (i + 0.5)) / 60;
    const angle = i * 2.399963;
    const flat = Math.sqrt(1 - z * z);
    points.push(new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z).multiplyScalar(radius));
  }
  return points.map((point) => ({ frame, point }));
});

/** The frame whose depth layer a frame is drawn in, as the renderer decides it. */
function layerOwner(frame: Frame, pose: CameraPose): Frame {
  const inside = pose.frame.chain();
  let owner = frame;
  while (owner.parent && (!inside.includes(owner) || owner.spec.sharesParentLayer)) owner = owner.parent;
  return owner;
}

/** Largest on-screen move of any landmark between two poses, as the GPU would draw them. */
function largestJump(before: CameraPose, after: CameraPose): { pixels: number; compared: number } {
  let pixels = 0;
  let compared = 0;
  const origin = new Vector3();
  for (const { frame, point } of landmarks) {
    const a = gpuProject(tree, before, frame, layerOwner(frame, before), origin, point);
    const b = gpuProject(tree, after, frame, layerOwner(frame, after), origin, point);
    if (!onScreen(a) || !onScreen(b)) continue;
    compared++;
    pixels = Math.max(pixels, pixelGap(a, b));
  }
  return { pixels, compared };
}

describe('zooming from the universe to a front door', () => {
  it('passes through every frame in order, both ways', () => {
    const visit = (from: number, to: number) => {
      const orbit = orbitAt(from);
      const seen = [orbit.pose().frame.id];
      for (let step = 0; step <= 2000; step++) {
        orbit.jumpTo(from + ((to - from) * step) / 2000);
        const { id } = orbit.pose().frame;
        if (id !== seen.at(-1)) seen.push(id);
      }
      return seen;
    };
    const inward = ['universe', 'galaxy', 'system', 'planet'];
    expect(visit(27, 0)).toEqual(inward);
    expect(visit(0, 27)).toEqual([...inward].reverse());
  });

  it('never moves anything by more than half a pixel when the frame changes', () => {
    let worst = 0;
    let switches = 0;
    for (const direction of [1, -1]) {
      for (const [yaw, pitch] of [[0.4, 0.5], [2.1, 0.1], [-1.7, 1.3], [3.6, 0.8]] as const) {
        const orbit = orbitAt(direction > 0 ? 0 : 27, yaw, pitch);
        let previous = orbit.pose();
        for (let i = 0; i <= 5400; i++) {
          const log = direction > 0 ? i / 200 : 27 - i / 200;
          orbit.jumpTo(log);
          const pose = orbit.pose();
          if (pose.frame !== previous.frame) {
            const { pixels, compared } = largestJump(orbit.poseIn(previous.frame), pose);
            expect(compared).toBeGreaterThan(10);
            worst = Math.max(worst, pixels);
            switches++;
          }
          previous = pose;
        }
      }
    }
    expect(switches).toBe(3 * 2 * 4);
    console.info(`largest jump at a frame change: ${worst.toExponential(2)} px over ${switches} changes`);
    expect(worst).toBeLessThan(0.5);
  });

  it('does not flicker between frames when resting on a boundary', () => {
    for (const child of tree.all().filter((f) => f.parent)) {
      for (const metres of [child.spec.enterMetres, child.spec.exitMetres]) {
        const at = (scale: number, frame: Frame): CameraPose =>
          rebase(tree, {
            frame: child,
            position: new Vector3(0.6, 0, 0.8).multiplyScalar((metres * scale) / child.metresPerUnit),
            orientation: tree.rotation(child, child),
          }, frame);
        let frame = chooseFrame(tree, at(1.001, child));
        let changes = 0;
        for (let i = 0; i < 40; i++) {
          const next = chooseFrame(tree, at(i % 2 ? 1.001 : 0.999, frame));
          if (next !== frame) changes++;
          frame = next;
        }
        expect(changes, child.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps the target centred and the camera at the requested distance', () => {
    for (let log = 0; log <= 27; log += 0.25) {
      const { frame, position } = orbitAt(log).pose();
      const target = tree.transformPoint(house.anchor.frame, frame, house.anchor.position);
      const metres = position.distanceTo(target) * frame.metresPerUnit;
      expect(metres / 10 ** log, `at 10^${log} m`).toBeCloseTo(1, 4);
    }
  });

  it('never puts the camera underground', () => {
    for (let log = 0; log <= 12; log += 0.05) {
      for (let yaw = 0; yaw < 6.3; yaw += 0.7) {
        for (const pitch of [0.06, 0.7, 1.5]) {
          const pose = orbitAt(log, yaw, pitch).poseIn(tree.get('planet'));
          expect(locate(pose.position).height).toBeGreaterThan(0);
        }
      }
    }
  });

  it('stays above whatever is in the way, without any sudden moves', () => {
    // A wall 40 degrees high, 20 m away, that only matters once the camera is that far out.
    const lowestPitch = (_yaw: number, log: number) => 0.7 * Math.min(1, Math.max(0, (log - 1) / 0.3));
    const orbit = new Orbit(tree, { ...house, lowestPitch });
    orbit.pitch = 0.1;
    let last = 0.1;
    for (let log = 0; log < 3; log += 0.01) {
      orbit.jumpTo(log);
      const { position } = orbit.poseIn(tree.get('planet'));
      const offset = position.clone().sub(house.anchor.position);
      const pitch = Math.asin(offset.dot(surfaceNormal(site)) / offset.length());
      expect(pitch).toBeGreaterThan(Math.max(0.1, lowestPitch(0, log)) - 1e-6);
      expect(Math.abs(pitch - last)).toBeLessThan(0.05);
      last = pitch;
    }
  });

  it('zooms by the same percentage at every scale', () => {
    for (const start of [26, 12, 3]) {
      const orbit = orbitAt(start);
      orbit.zoomBy(-1);
      for (let i = 0; i < 300; i++) orbit.update(1 / 60);
      expect(orbit.logDistance).toBeCloseTo(start - 1, 4);
    }
  });
});

describe('standing 2 m above the ground', () => {
  const planet = tree.get('planet');
  const tileCentre = surfacePoint(site);
  // Ground points from 1 m to 300 m away, stored relative to a nearby tile centre.
  const vertices = Array.from({ length: 200 }, (_, i) => {
    const angle = i * 2.399963;
    const radius = 1 + (i / 200) ** 2 * 300;
    return new Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0).applyQuaternion(level);
  });

  /** Largest error in how far each point moves between consecutive views, which is what jitter looks like. */
  function worstJitter(project: (pose: CameraPose, vertex: Vector3) => ReturnType<typeof gpuProject>): number {
    let worst = 0;
    const orbit = orbitAt(0.3, 0.4, 0.25);
    const last: ({ x: number; y: number } | null)[] = vertices.map(() => null);
    for (let step = 0; step < 200; step++) {
      orbit.turnBy(0.0005, 0.0002);
      const pose = orbit.pose();
      vertices.forEach((vertex, i) => {
        const drawn = project(pose, vertex);
        const exact = exactProject(tree, pose, planet, tileCentre, vertex);
        const before = last[i];
        last[i] = onScreen(drawn) && onScreen(exact) ? { x: drawn.x - exact.x, y: drawn.y - exact.y } : null;
        if (before && last[i]) worst = Math.max(worst, pixelGap(before, last[i]!));
      });
    }
    return worst;
  }

  it('draws the ground without visible jitter', () => {
    const worst = worstJitter((pose, vertex) => gpuProject(tree, pose, planet, planet, tileCentre, vertex));
    console.info(`largest jitter 2 m up: ${worst.toExponential(2)} px`);
    expect(worst).toBeLessThan(0.1);
  });

  it('would jitter badly with ordinary planet-centred coordinates, proving the test can fail', () => {
    const worst = worstJitter((pose, vertex) => naiveProject(tree, pose, planet, vertex.clone().add(tileCentre)));
    console.info(`same view, ordinary coordinates: ${worst.toFixed(0)} px`);
    expect(worst).toBeGreaterThan(10);
  });
});

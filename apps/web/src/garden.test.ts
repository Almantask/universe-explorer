import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chooseFrame, createCosmos, locate, MAX_LOG, Navigator, Orbit, rebase, type CameraPose, type Frame, type FrameTree } from '@universe/engine';
import { Atoms, Ephemeris, type Atom, type Earth, type Galaxies, type Stars } from '@universe/layers';
import { exactProject, gpuProject, onScreen, pixelGap } from '../../../packages/engine/test/gpu';
import { loadAround, testEarth, testGalaxies, testStars } from '../../../packages/layers/test/support';
import { Garden, NEAREST_LOG, surfaceAhead, THINGS, type Thing, type ThingName } from './garden';
import { PlaceholderWorld } from './placeholder/world';
import { CITIES } from './sources';

/** The Rembrandt House in Amsterdam. */
const SITE = { latitude: 52.36936, longitude: 4.90122 };
const STEP = 1 / 30;
const EPHEMERIS = new Ephemeris(new Date('2027-06-01T10:00Z'));

let earth: Earth;
let stars: Stars;
let galaxies: Galaxies;
let tree: FrameTree;
let world: PlaceholderWorld;
let garden: Garden;
let navigator: Navigator;

beforeAll(async () => {
  earth = testEarth(() => 1.5);
  // What the page fetches once somebody comes near.
  for (const { crystal } of THINGS) {
    if (crystal.complete) continue;
    const file = readFileSync(new URL(`../public/things/${crystal.data.file}`, import.meta.url));
    crystal.fill(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  }
  [, stars, galaxies] = await Promise.all([loadAround(earth, SITE, 2), testStars(), testGalaxies((key) => key.length < 3)]);
}, 60_000);

beforeEach(() => {
  tree = createCosmos(EPHEMERIS.earth());
  world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris: EPHEMERIS });
  const home = earth.spotAt(SITE);
  garden = world.garden = new Garden(tree, earth, home);
  garden.settle();
  navigator = new Navigator({ tree, world, home: { focus: world.focusOn(home, 'the Rembrandt House'), logDistance: 1, yaw: 0.4, pitch: 0.5 } });
});

const wait = (seconds: number, each = () => {}) => {
  for (let t = 0; t < seconds; t += STEP) {
    navigator.update(STEP);
    each();
  }
};

/** The frame whose depth layer a frame is drawn in, as the renderer decides it. */
function layerOwner(frame: Frame, pose: CameraPose): Frame {
  const inside = pose.frame.chain();
  let owner = frame;
  while (owner.parent && (!inside.includes(owner) || owner.spec.sharesParentLayer)) owner = owner.parent;
  return owner;
}

/** Points in every frame at every size, down to a tenth of a nanometre. */
function landmarks(thing: string): { frame: Frame; point: Vector3 }[] {
  return tree.all().filter((frame) => (frame.depth > 2 && !garden.around(frame)) || frame.id.startsWith(thing)).flatMap((frame) => {
    const outer = frame.spec.contentRadiusMetres / frame.metresPerUnit;
    return Array.from({ length: 90 }, (_, i) => {
      const [z, angle] = [1 - (2 * (i + 0.5)) / 90, i * 2.399963];
      const flat = Math.sqrt(1 - z * z);
      return { frame, point: new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z).multiplyScalar(outer * 10 ** -(i % 9)) };
    });
  });
}

/** Two things may have their surroundings in common. */
const inwards = (thing: string) => ['universe', 'galaxy', 'system', 'planet', 'garden', garden.get(thing)!.object.id, `${thing}-grain`, `${thing}-atoms`];

describe('zooming from the universe to an atom', () => {
  it.each(THINGS.map(({ name }) => name))('passes through every frame of the %s in order, both ways, without a jump', (name) => {
    const focus = garden.focusOn(garden.get(name)!);
    const points = landmarks(name);
    const origin = new Vector3();
    let [worst, switches] = [0, 0];
    for (const [yaw, pitch] of [[0.4, 0.5], [-0.5, 1.2]] as const) {
      const orbit = new Orbit(tree, focus);
      [orbit.yaw, orbit.pitch] = [yaw, pitch];
      for (const way of [1, -1]) {
        const seen: string[] = [];
        let previous: CameraPose | null = null;
        for (let i = 0; i <= 7400; i++) {
          orbit.jumpTo(way > 0 ? MAX_LOG - i / 200 : NEAREST_LOG + i / 200);
          const pose = orbit.pose();
          if (pose.frame !== previous?.frame) {
            seen.push(pose.frame.id);
            if (previous) {
              switches++;
              const before = orbit.poseIn(previous.frame);
              let compared = 0;
              for (const { frame, point } of points) {
                const a = gpuProject(tree, before, frame, layerOwner(frame, before), origin, point);
                const b = gpuProject(tree, pose, frame, layerOwner(frame, pose), origin, point);
                if (!onScreen(a) || !onScreen(b)) continue;
                worst = Math.max(worst, pixelGap(a, b));
                compared++;
              }
              expect(compared, pose.frame.id).toBeGreaterThan(10);
            }
          }
          previous = pose;
        }
        expect(seen).toEqual(way > 0 ? inwards(name) : inwards(name).reverse());
      }
    }
    expect(switches).toBe(7 * 4);
    console.info(`${name}: largest jump at a frame change ${worst.toExponential(2)} px`);
    expect(worst).toBeLessThan(0.5);
  });

  it('goes all the way in one gesture on the slider, and back', () => {
    navigator.focusOn(world.focusOnThing(garden.get('salt')!));
    navigator.zoomTo(MAX_LOG);
    wait(12);
    expect(navigator.logDistance).toBeCloseTo(MAX_LOG, 2);
    navigator.zoomTo(NEAREST_LOG);
    wait(12);
    expect(navigator.logDistance).toBeCloseTo(NEAREST_LOG, 2);
    expect(navigator.pose.frame.id).toBe('salt-atoms');
    navigator.zoomTo(MAX_LOG);
    wait(12);
    expect(navigator.logDistance).toBeCloseTo(MAX_LOG, 2);
    // A house still ends a metre from its door.
    navigator.goHome(NEAREST_LOG);
    wait(12);
    expect(navigator.logDistance).toBeCloseTo(0, 3);
  });

  it('does not jitter when one atom fills the screen', () => {
    const thing = garden.get('iron')!;
    const orbit = new Orbit(tree, garden.focusOn(thing));
    orbit.jumpTo(NEAREST_LOG);
    const centre = new Vector3();
    const points = Array.from({ length: 200 }, (_, i) => {
      const [z, angle] = [1 - (2 * (i + 0.5)) / 200, i * 2.399963];
      const flat = Math.sqrt(1 - z * z);
      return new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z).multiplyScalar(0.124);
    });
    const last: ({ x: number; y: number } | null)[] = points.map(() => null);
    let [worst, compared] = [0, 0];
    for (let step = 0; step < 200; step++) {
      orbit.turnBy(0.0005, 0.0002);
      const pose = orbit.pose();
      points.forEach((point, i) => {
        const drawn = gpuProject(tree, pose, thing.lattice, thing.lattice, centre, point);
        const exact = exactProject(tree, pose, thing.lattice, centre, point);
        const before = last[i];
        last[i] = onScreen(drawn) && onScreen(exact) ? { x: drawn.x - exact.x, y: drawn.y - exact.y } : null;
        if (!before || !last[i]) return;
        worst = Math.max(worst, pixelGap(before, last[i]!));
        compared++;
      });
    }
    expect(compared).toBeGreaterThan(1000);
    console.info(`largest jitter 0.1 nm from an atom: ${worst.toExponential(2)} px`);
    expect(worst).toBeLessThan(0.1);
  });

  it('never puts the camera inside the material or an atom, or below the table', () => {
    for (const thing of garden.things) {
      const orbit = new Orbit(tree, garden.focusOn(thing));
      const atoms: { centre: Vector3; radius: number }[] = [];
      thing.crystal.forEachNear(new Vector3(), 1.5, (_i, _j, _k, index, x, y, z) => atoms.push({ centre: new Vector3(x, y, z), radius: thing.crystal.radiusOf({ index }) }));
      for (let log = NEAREST_LOG; log < 1; log += 0.1) {
        for (let yaw = -3.1; yaw < 3.1; yaw += 0.31) {
          for (const pitch of [-1.5, 0.3, 0.7, 1.5]) {
            [orbit.yaw, orbit.pitch] = [yaw, pitch];
            orbit.jumpTo(log);
            const at = orbit.poseIn(thing.lattice).position;
            const top = Math.min(thing.depth * 1000, thing.crystal.surface(at.x, at.y));
            // Further out, one can walk round a gate.
            if (thing.outward !== 'front' || log < -0.5) expect(at.z, `${thing.name} 10^${log.toFixed(1)}`).toBeGreaterThan(top);
            if (log < -8) {
              const gap = Math.min(...atoms.map(({ centre, radius }) => at.distanceTo(centre) / radius));
              expect(gap, `${thing.name} 10^${log.toFixed(1)}`).toBeGreaterThan(1.02);
            }
          }
        }
      }
    }
  });

  it('fills the view with the crystal once the rest is no longer drawn', () => {
    for (const thing of garden.things) {
      const orbit = new Orbit(tree, garden.focusOn(thing));
      const rim = (thing.depth * 1000) / Math.tan((25 * Math.PI) / 180);
      for (let yaw = -3.1; yaw < 3.1; yaw += 0.31) {
        for (const pitch of [0, 0.7, 1.5]) {
          [orbit.yaw, orbit.pitch] = [yaw, pitch];
          for (let log = -5; log > NEAREST_LOG; log -= 0.5) {
            orbit.jumpTo(log);
            const pose = orbit.poseIn(thing.lattice);
            if (pose.position.z >= 0.06 * thing.depth * 1000) continue;
            // The corners of a very wide screen.
            for (const [x, y] of [[-1.05, 0.577], [1.05, 0.577], [0, 0.577], [-1.05, -0.577], [1.05, -0.577]] as const) {
              const hit = surfaceAhead(thing.crystal, pose.position, new Vector3(x, y, -1).normalize().applyQuaternion(pose.orientation));
              expect(hit, `${thing.name} 10^${log}, ${yaw}, ${pitch}`).not.toBeNull();
              expect(Math.max(Math.abs(hit!.x), Math.abs(hit!.y))).toBeLessThan(rim);
            }
          }
        }
      }
    }
  });
});

describe('the crystals', () => {
  /** Every atom that is drawn around a place, from what goes to the graphics card. */
  function drawn(thing: Thing, centre = new Vector3()): { element: string; at: Vector3 }[] {
    const atoms = new Atoms(thing.crystal);
    atoms.gather(centre);
    const values = atoms.mesh.geometry.getAttribute('atom').array;
    return Array.from({ length: atoms.count }, (_, i) => ({
      element: thing.crystal.looks[values[i * 4 + 3]!]!.element,
      at: new Vector3(values[i * 4], values[i * 4 + 1], values[i * 4 + 2]).add(atoms.mesh.position),
    }));
  }

  it('has sodium and chlorine side by side, 0.282 nm apart as measured', () => {
    // Those farther out are nobody's nearest neighbours.
    const all = drawn(garden.get('salt')!).filter(({ at }) => at.length() < 5);
    const inside = all.filter(({ at }) => at.length() < 4);
    expect(inside.length).toBeGreaterThan(300);
    for (const one of inside) {
      const near = all.filter((other) => other !== one).map((other) => ({ ...other, gap: other.at.distanceTo(one.at) })).sort((a, b) => a.gap - b.gap);
      expect(near[0]!.gap).toBeCloseTo(0.282, 3);
      // Never two of a kind next to each other.
      for (const { element, gap } of near) if (gap < 0.3) expect(element).not.toBe(one.element);
    }
  });

  it('keeps those distances far from the middle too', () => {
    const all = drawn(garden.get('salt')!, new Vector3(800, 0, 800 * Math.tan((25 * Math.PI) / 180)));
    const one = all.reduce((best, other) => (other.at.distanceTo(new Vector3(800, 0, 373)) < best.at.distanceTo(new Vector3(800, 0, 373)) ? other : best));
    expect(Math.min(...all.filter((other) => other !== one).map(({ at }) => at.distanceTo(one.at)))).toBeCloseTo(0.282, 3);
  });

  it('gives silicon four oxygen neighbours, and iron eight others', () => {
    const count = (name: string, element: string, reach: number) => {
      const { crystal } = garden.get(name)!;
      const all: { element: string; at: Vector3 }[] = [];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) crystal.data.atoms.forEach((_, n) => {
        const atom = crystal.atom([i, j, k], n)!;
        all.push({ element: atom.element, at: atom.position });
      });
      const middle = crystal.atom([0, 0, 0], 0)!.position;
      return all.filter((other) => other.element === element && other.at.distanceTo(middle) > 0 && other.at.distanceTo(middle) < reach).length;
    };
    expect(count('sand', 'O', 0.18)).toBe(4);
    expect(count('iron', 'Fe', 0.26)).toBe(8);
    expect(count('salt', 'Cl', 0.3)).toBe(6);
  });

  it.each([
    // Neighbours of the atom that each way in ends at, with the distances that others have measured, in nanometres.
    ['rock', 'K', 'O', 0.27, 0.32, 6, 10],
    ['concrete', 'Ca', 'O', 0.23, 0.24, 6, 6],
    ['glass', 'Si', 'O', 0.15, 0.175, 4, 4],
    ['leaf', 'Mg', 'N', 0.195, 0.215, 4, 4],
    ['grass', 'C', 'C', 0.15, 0.156, 1, 2],
    ['petal', 'O', 'C', 0.125, 0.14, 2, 2],
    ['hair', 'S', 'S', 0.2, 0.208, 1, 1],
    // Four of the ring around it, and one of the protein below.
    ['blood', 'Fe', 'N', 0.195, 0.215, 5, 5],
    ['white', 'C', 'O', 0.138, 0.146, 1, 1],
    ['barrel', 'O', 'H', 0.095, 0.112, 2, 2],
    ['fence', 'C', 'C', 0.148, 0.156, 1, 2],
    ['heap', 'N', 'C', 0.13, 0.155, 2, 2],
    ['panel', 'Si', 'Si', 0.234, 0.236, 4, 4],
  ] as const)('ends in %s at %s, next to %s at the right distance', (name, element, other, from, to, least, most) => {
    const { crystal } = garden.get(name)!;
    const middle = crystal.atom([0, 0, 0], 0)!;
    expect(middle.element).toBe(element);
    const steps = crystal.data.single ? [0] : [-1, 0, 1];
    const gaps: number[] = [];
    for (const i of steps) for (const j of steps) for (const k of steps) for (let n = 0; n < crystal.kinds.length; n++) {
      const atom = crystal.atom([i, j, k], n)!;
      if (atom.element === other) gaps.push(atom.position.distanceTo(middle.position));
    }
    const near = gaps.filter((gap) => gap > 0.01 && gap < to);
    expect(near.length).toBeGreaterThanOrEqual(least);
    expect(near.length).toBeLessThanOrEqual(most);
    expect(Math.min(...near)).toBeGreaterThan(from);
  });

  it('only makes the atoms near the camera, out of about 10^18', () => {
    const salt = garden.get('salt')!;
    expect(salt.crystal.density * 300_000 ** 3).toBeGreaterThan(1e18);
    expect(salt.crystal.density * 300_000 ** 3).toBeLessThan(1.5e18);
    for (const thing of garden.things) {
      const started = performance.now();
      const { length } = drawn(thing);
      // Of a single molecule there are fewer.
      expect(length, thing.name).toBeGreaterThan(thing.crystal.data.single ? 5000 : 20_000);
      expect(length, thing.name).toBeLessThanOrEqual(48_000);
      expect(performance.now() - started, thing.name).toBeLessThan(400);
    }
  });

  it('finds the atom under the pointer, and goes there', () => {
    const salt = garden.get('salt')!;
    navigator.focusOn(world.focusOnThing(salt));
    navigator.jumpTo(-8.3);
    wait(1);
    const view = { width: 1200, height: 800, fovY: Math.PI / 3 };
    const elements = new Set<string>();
    let far: Atom | null = null;
    for (let x = 100; x < 1200; x += 100) {
      const focus = world.pick(navigator.pose, view, x, 420)!;
      const place = world.placeOf(focus);
      if (place.kind !== 'thing' || !place.atom) throw new Error('No atom there');
      elements.add(place.atom.element);
      expect(salt.crystal.has(place.atom.position)).toBe(true);
      expect(focus.name).toMatch(/^a (sodium|chlorine) atom$/);
      far = place.atom;
    }
    expect(elements.size).toBe(2);
    navigator.focusOn(world.focusOnThing(salt, far));
    navigator.zoomTo(NEAREST_LOG);
    wait(3);
    const at = rebase(tree, navigator.pose, salt.lattice).position;
    expect(at.distanceTo(far!.position)).toBeLessThan(0.3);
  });
});

describe('the things near the house', () => {
  it('stand on open ground, apart from each other', () => {
    expect(garden.placed).toBe(true);
    for (const thing of garden.things) {
      const site = locate(tree.transformPoint(garden.frame, tree.get('planet'), thing.at.clone()));
      expect(earth.roomAt(site, 5), thing.name).toBeGreaterThan(1);
      expect(site.height - earth.groundAt(site)).toBeCloseTo(0, 2);
      expect(thing.at.length()).toBeLessThan(46);
      for (const other of garden.things) if (other.stand !== thing.stand) expect(other.at.distanceTo(thing.at)).toBeGreaterThan(3.5);
    }
  });

  it.each(Object.values(CITIES).map(({ name, home }) => [name, home] as const))('find room at the start in %s too', async (_, home) => {
    await loadAround(earth, home, 2);
    const there = new Garden(createCosmos(EPHEMERIS.earth()), earth, earth.spotAt(home));
    there.settle();
    expect(there.placed).toBe(true);
    for (const { name, at } of there.stands) {
      expect(at.length(), name).toBeLessThan(46);
      for (const other of there.stands) if (other.name !== name) expect(other.at.distanceTo(at), `${name} and ${other.name}`).toBeGreaterThan(2.7);
    }
  }, 30_000);

  it('are found by clicking them from a few metres away', () => {
    for (const thing of garden.things) {
      navigator.focusOn(world.focusOnThing(thing));
      navigator.jumpTo(0.7);
      wait(1);
      const place = world.placeOf(world.pick(navigator.pose, { width: 1200, height: 800, fovY: Math.PI / 3 }, 600, 400)!);
      expect(place.kind === 'thing' && place.thing.name).toBe(thing.name);
    }
  });

  it('can lie side by side in one drop, and the zoom ends in the one it was meant for', () => {
    const [red, white] = [garden.get('blood')!, garden.get('white')!];
    expect(white.object).toBe(red.object);
    for (const thing of [red, white, red]) {
      navigator.focusOn(world.focusOnThing(thing));
      for (const log of [-1.5, -2.5, -4, -9]) {
        navigator.jumpTo(log);
        wait(1);
        expect(garden.around(navigator.pose.frame, navigator.pose)?.name, `10^${log}`).toBe(thing.name);
      }
      expect(navigator.pose.frame.id).toBe(`${thing.name}-atoms`);
    }
  });

  it('can be left on foot: zoom in, come back out and walk to the next', () => {
    const [first, second] = [garden.get('salt')!, garden.get('sand')!];
    navigator.focusOn(world.focusOnThing(first));
    navigator.zoomTo(-9);
    wait(6);
    expect(navigator.pose.frame.id).toBe('salt-atoms');
    // Holding a key backs out first.
    let last = garden.locate(navigator.pose);
    let largest = 0;
    navigator.movement.forward = -1;
    let seconds = 0;
    while (navigator.mode === 'orbit' && seconds < 6) {
      wait(STEP);
      seconds += STEP;
    }
    expect(seconds).toBeLessThan(4);
    navigator.movement.forward = 0;
    navigator.movement.up = -1;
    wait(3, () => {
      const now = garden.locate(navigator.pose);
      largest = Math.max(largest, now.distanceTo(last));
      last = now;
    });
    navigator.movement.up = 0;
    expect(navigator.mode).toBe('walk');
    // Turn to the sandpit and walk there, without passing through the table.
    for (let i = 0; i < 400; i++) {
      const here = garden.locate(navigator.pose);
      const towards = second.at.clone().sub(here).setZ(0);
      if (towards.length() < 1.6) break;
      const ahead = new Vector3(0, 0, -1).applyQuaternion(tree.rotation(navigator.pose.frame, garden.frame).multiply(navigator.pose.orientation as Quaternion));
      navigator.turnBy(Math.atan2(ahead.x * towards.y - ahead.y * towards.x, ahead.x * towards.x + ahead.y * towards.y), 0);
      navigator.movement.forward = 1;
      if (i % 90 > 60) navigator.movement.right = 1;
      else navigator.movement.right = 0;
      wait(STEP);
      const from = garden.locate(navigator.pose).sub(first.at);
      expect(Math.abs(from.x) < 0.6 && Math.abs(from.y) < 0.4).toBe(false);
    }
    navigator.movement.forward = navigator.movement.right = 0;
    expect(garden.locate(navigator.pose).sub(second.at).setZ(0).length()).toBeLessThan(2.5);
  });

  it('do not take a camera along when they move', () => {
    const home = { ...(garden as unknown as { home: Parameters<Garden['moveTo']>[0] }).home };
    garden.shift = (move) => navigator.stayIn(tree.get('planet'), move);
    navigator.goHome(1);
    wait(6);
    navigator.roam();
    wait(1);
    expect(navigator.pose.frame.id).toBe('garden');
    const where = () => rebase(tree, navigator.pose, tree.get('planet'));
    const before = where();
    garden.moveTo({ position: home.position.clone().add(new Vector3(20, 5, 0)), axes: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 1).multiply(home.axes) });
    wait(0);
    expect(where().position.distanceTo(before.position)).toBeLessThan(1e-6);
    expect(where().orientation.angleTo(before.orientation)).toBeLessThan(1e-6);
    garden.moveTo(home);
    garden.settle();
  });

  it('stand in the way of somebody on foot', () => {
    for (const name of ['salt', 'iron']) {
      const thing = garden.get(name as ThingName)!;
      navigator.focusOn(world.focusOnThing(thing));
      navigator.jumpTo(0.7);
      navigator.movement.up = -1;
      for (let i = 0; i < 300 && (navigator.mode as string) !== 'walk'; i++) wait(STEP);
      navigator.movement.up = 0;
      expect(navigator.mode).toBe('walk');
      let nearest = Infinity;
      for (let i = 0; i < 200; i++) {
        const towards = thing.at.clone().sub(garden.locate(navigator.pose)).setZ(0);
        const ahead = new Vector3(0, 0, -1).applyQuaternion(tree.rotation(navigator.pose.frame, garden.frame).multiply(navigator.pose.orientation as Quaternion));
        navigator.turnBy(Math.atan2(ahead.x * towards.y - ahead.y * towards.x, ahead.x * towards.x + ahead.y * towards.y), 0);
        navigator.movement.forward = 1;
        // Now and then a slow frame.
        wait(i % 20 === 19 ? 0.1 : STEP);
        const from = garden.locate(navigator.pose).sub(thing.at);
        nearest = Math.min(nearest, Math.max(Math.abs(from.x) - thing.box!.half.x, Math.abs(from.y) - thing.box!.half.y));
      }
      navigator.movement.forward = 0;
      expect(nearest, name).toBeGreaterThan(0.3);
      expect(nearest, name).toBeLessThan(0.6);
    }
  });

  it('settle into frames of their own only when near', () => {
    const at = (metres: number) => {
      const position = new Vector3(0, 0, metres);
      return chooseFrame(tree, { frame: garden.frame, position, orientation: new Quaternion() }).id;
    };
    expect(at(50)).toBe('garden');
    expect(at(500)).toBe('planet');
  });
});

import { Matrix4, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createCosmos, pixelsPerRadian, SUN_IN_GALAXY, type CameraPose, type Frame, type ViewState } from '@universe/engine';
import { VIEWPORT } from '../../engine/test/gpu';
import { randomDirection, seededRandom } from '../../../apps/web/src/placeholder/clouds';
import { Ephemeris, Galaxies, galaxyLooks, type Galaxy, type GalaxyNode } from '../src';
import { readGalaxies, SUN_IN_UNIVERSE, testGalaxies } from './support';

const DEGREE = Math.PI / 180;

let galaxies: Galaxies;
beforeAll(async () => {
  galaxies = await testGalaxies();
}, 60_000);

const nodes = () => (galaxies as unknown as { byKey: Map<string, GalaxyNode> }).byKey;
const famous = (name: string): Galaxy => galaxies.famous.find((one) => one.name === name)!.galaxy;
const fromSun = (galaxy: Galaxy) => galaxy.position.clone().sub(SUN_IN_UNIVERSE);
/** A direction on the sky from its usual coordinates, in degrees. */
const onSky = (ra: number, dec: number) => new Vector3(Math.cos(dec * DEGREE) * Math.cos(ra * DEGREE), Math.cos(dec * DEGREE) * Math.sin(ra * DEGREE), Math.sin(dec * DEGREE));

function viewFrom(position: Vector3, orientation = new Quaternion()): ViewState {
  const local: CameraPose = { frame: null as unknown as Frame, position, orientation };
  return { pose: local, local, viewport: VIEWPORT, pixelsPerRadian: pixelsPerRadian(VIEWPORT) } as ViewState;
}

function lookingAlong(direction: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), direction, new Vector3(0, 0, 1)));
}

describe('the galaxy catalogue', () => {
  it('has eleven million galaxies, each inside its own cube', () => {
    let count = 0;
    for (const node of nodes().values()) {
      count += node.count;
      expect(node.words?.length ?? 0, node.key).toBe(node.count * 3);
      for (const i of node.count ? [0, node.count >> 1, node.count - 1] : []) expect(node.distanceTo(node.position(i)), node.key).toBe(0);
    }
    expect(count).toBe(galaxies.total);
    expect(count).toBeGreaterThan(1.1e7);
  });

  it('puts well-known galaxies where they are on the sky and at their measured distances', () => {
    // Right ascension and declination in degrees, then megaparsecs, each from other sources than the catalogue.
    const known: Record<string, [number, number, number]> = {
      'Andromeda Galaxy': [10.685, 41.269, 0.78],
      'Triangulum Galaxy': [23.462, 30.66, 0.86],
      'Large Magellanic Cloud': [80.894, -69.756, 0.05],
      'Small Magellanic Cloud': [13.187, -72.829, 0.062],
      'Messier 87': [187.706, 12.391, 16.4],
      'Centaurus A': [201.365, -43.019, 3.8],
      "Bode's Galaxy": [148.888, 69.065, 3.6],
    };
    for (const [name, [ra, dec, megaparsecs]] of Object.entries(known)) {
      const place = fromSun(famous(name));
      expect(place.angleTo(onSky(ra, dec)) / DEGREE, `direction of ${name}`).toBeLessThan(0.1);
      expect(Math.abs(place.length() / megaparsecs - 1), `${name} at ${place.length().toFixed(3)} Mpc`).toBeLessThan(0.08);
    }
  });

  it('tilts Andromeda the way it is seen: 77 degrees from face on', () => {
    const { axis, position } = famous('Andromeda Galaxy');
    const angle = axis.angleTo(position.clone().sub(SUN_IN_UNIVERSE)) / DEGREE;
    // The 256 directions to choose from are about 9 degrees apart, and its glow makes it look a little rounder than its disc.
    expect(Math.abs(Math.min(angle, 180 - angle) - 77)).toBeLessThan(9);
  });

  it('lists the same things as the tiles for every galaxy with a name', async () => {
    const rows = [...galaxies.famousRows, ...(await galaxies.loadMore())];
    expect(rows.length).toBeGreaterThan(10_000);
    let worst = 0;
    for (const row of rows) {
      const listed = galaxies.fromRow(row);
      const real = galaxies.galaxy(listed.ref);
      worst = Math.max(worst, listed.position.distanceTo(real.position) / fromSun(real).length());
      expect([listed.diameter, listed.colour, listed.plain, listed.kind], row[0]).toEqual([real.diameter, real.colour, real.plain, real.kind]);
      if (listed.axis.distanceTo(real.axis) > 1e-9) throw new Error(`The axis of ${row[0]} differs`);
    }
    // A few decimals fewer in the list.
    expect(worst).toBeLessThan(1e-3);
  });

  it('leaves empty what nobody has mapped: the plane of the Milky Way', () => {
    // Beyond 100 megaparsecs everything is from DESI, which looks away from the dust of our own galaxy.
    const pole = onSky(192.859, 27.128);
    const at = new Vector3();
    let [near, far] = [0, 0];
    for (const node of nodes().values()) {
      for (let i = 0; i < node.count; i += 7) {
        node.position(i, at);
        if (at.length() < 700) continue;
        far++;
        if (Math.abs(at.dot(pole)) < at.length() * Math.sin(10 * DEGREE)) near++;
      }
    }
    expect(far).toBeGreaterThan(1e6);
    // A sixth of the sky.
    expect(near / far).toBeLessThan(0.001);
  });

  it('gives every galaxy a name, a number or a place on the sky', async () => {
    expect(await galaxies.nameOf(famous('Andromeda Galaxy'))).toBe('Andromeda Galaxy');
    const seen = { name: 0, number: 0, place: 0 };
    const random = seededRandom(4);
    const all = [...nodes().values()].filter((node) => node.count > 0);
    const near = all.filter((node) => node.key.startsWith('r070707'));
    for (let i = 0; i < 400; i++) {
      const from = i % 2 ? near : all;
      const node = from[Math.floor(random() * from.length)]!;
      const galaxy = galaxies.galaxy({ key: node.key, index: Math.floor(random() * node.count) });
      const name = await galaxies.nameOf(galaxy);
      const place = /^a (galaxy|quasar) at ([\d.]+)°, ([+−][\d.]+)°$/.exec(name);
      if (place) {
        expect(place[1] === 'quasar').toBe(galaxy.kind === 'quasar');
        expect(fromSun(galaxy).angleTo(onSky(Number(place[2]), Number(place[3]!.replace('−', '-')))) / DEGREE).toBeLessThan(0.002);
        seen.place++;
      } else if (/^PGC \d+$/.test(name)) seen.number++;
      else seen.name++;
      if (galaxy.kind !== 'near') expect(place, name).not.toBeNull();
    }
    console.info(`names of 400 galaxies: ${JSON.stringify(seen)}`);
    expect(Math.min(seen.name, seen.number, seen.place)).toBeGreaterThan(5);
  });

  it('says what is known about a named galaxy, and where its distance is from', async () => {
    expect(await galaxies.namedAs(famous('Andromeda Galaxy'))).toMatchObject({ name: 'Andromeda Galaxy', origin: 'measured', constellation: 'Andromeda' });
    // Every name has an origin for its distance.
    const rows = [...galaxies.famousRows, ...(await galaxies.loadMore())];
    const origins = new Set<string>();
    for (const row of rows) origins.add((await galaxies.namedAs(galaxies.fromRow(row)))!.origin);
    expect([...origins].sort()).toEqual(['measured', 'neighbours', 'other paper', 'redshift', 'speed']);
  });

  it('finds a galaxy again by its place, even if that is a little off', async () => {
    const random = seededRandom(11);
    const all = [...nodes().values()].filter((node) => node.count > 0);
    for (let i = 0; i < 200; i++) {
      const node = all[Math.floor(random() * all.length)]!;
      const galaxy = galaxies.galaxy({ key: node.key, index: Math.floor(random() * node.count) });
      // As a link has it: measured from the Sun, with nine digits.
      const place = SUN_IN_UNIVERSE.clone().add(new Vector3(...galaxies.fromSun(galaxy.position).toArray().map((part) => Number(part.toPrecision(9)))));
      expect((await galaxies.at(place))?.position.distanceTo(galaxy.position), galaxy.id).toBeLessThan(1e-5);
    }
    const { position, id } = famous('Andromeda Galaxy');
    expect((await galaxies.at(position.clone().add(new Vector3(0.003, 0, 0))))?.id).toBe(id);
    // The empty space between here and there.
    expect(await galaxies.at(position.clone().multiplyScalar(0.5))).toBeNull();
  });

  it('spreads the 256 axes evenly', () => {
    const axes = Array.from({ length: 256 }, (_, i) => galaxyLooks(0, 0, i << 3).axis);
    const gaps = axes.map((axis) => Math.min(...axes.filter((other) => other !== axis).map((other) => Math.min(axis.angleTo(other), Math.PI - axis.angleTo(other)))));
    // Closest at the rim, where the two halves of the sphere meet.
    expect(Math.min(...gaps) / DEGREE).toBeGreaterThan(4);
    expect(Math.max(...gaps) / DEGREE).toBeLessThan(14);
  });
});

describe('finding galaxies', () => {
  it('agrees with a plain search on the nearest and the largest', () => {
    const at = new Vector3();
    const random = seededRandom(8);
    for (const reach of [0.3, 2, 15, 60, 400, 2000]) {
      const eye = randomDirection(random).multiplyScalar(reach);
      const from = eye.clone().sub(SUN_IN_UNIVERSE);
      let nearest = Infinity;
      let widest = 1 / 200;
      for (const node of nodes().values()) {
        for (let i = 0; i < node.count; i++) {
          const distance = node.position(i, at).distanceTo(from);
          nearest = Math.min(nearest, distance);
          // Nothing is wider than 0.3 megaparsecs, and working out widths is slow.
          if (distance < 0.3 / widest) widest = Math.max(widest, node.diameter(i) / distance);
        }
      }
      const found = galaxies.nearest(eye);
      expect(galaxies.galaxy(found.point!).position.distanceTo(eye) / nearest, `${reach} Mpc away`).toBeCloseTo(1, 6);
      const largest = galaxies.largest(eye, 1 / 200);
      if (widest === 1 / 200) expect(largest).toBeNull();
      else expect((largest!.diameter * 1e-6) / largest!.position.distanceTo(eye) / widest).toBeCloseTo(1, 6);
    }
  });

  it('picks the galaxy under the pointer', () => {
    for (const name of ['Andromeda Galaxy', 'Messier 87', 'Sombrero Galaxy']) {
      const { position, id } = famous(name);
      const eye = position.clone().addScaledVector(position.clone().normalize(), -0.4);
      const view = viewFrom(eye, lookingAlong(position.clone().sub(eye)));
      galaxies.update(view);
      expect(galaxies.pick(view.local, VIEWPORT, VIEWPORT.width / 2 + 2, VIEWPORT.height / 2 - 2, 14)?.id, name).toBe(id);
    }
  });

  it('is quick enough to look around while flying', () => {
    const random = seededRandom(3);
    let worst = 0;
    for (let i = 0; i < 40; i++) {
      const eye = randomDirection(random).multiplyScalar(10 ** (random() * 4 - 0.5));
      // The best of a few, since other programs can hold up any one of them.
      const times = [0, 1, 2].map((shift) => {
        const place = eye.clone().multiplyScalar(1 + shift * 0.05);
        const start = performance.now();
        galaxies.nearest(place);
        galaxies.largest(place, 1 / 30);
        galaxies.update(viewFrom(place, lookingAlong(place.clone().negate())));
        return performance.now() - start;
      });
      worst = Math.max(worst, Math.min(...times));
    }
    console.info(`looking around takes up to ${worst.toFixed(1)} ms`);
    expect(worst).toBeLessThan(20);
  });
});

describe('drawing galaxies', () => {
  it('never draws more than the graphics card can take, and always draws some', () => {
    const random = seededRandom(6);
    for (const megaparsecs of [0.1, 1, 10, 100, 400, 1000, 3000, 10_000, 32_000]) {
      for (let i = 0; i < 4; i++) {
        const eye = randomDirection(random).multiplyScalar(megaparsecs);
        galaxies.update(viewFrom(eye, lookingAlong(eye.clone().negate())));
        expect(galaxies.drawnCount, `${megaparsecs} Mpc away`).toBeGreaterThan(10_000);
        expect(galaxies.drawnCount, `${megaparsecs} Mpc away`).toBeLessThanOrEqual(galaxies.detail.mostDrawn);
      }
    }
  });

  it('has the dots stand for every galaxy in view, however few are drawn', () => {
    const { detail } = galaxies;
    const most = detail.mostDrawn;
    const eye = new Vector3(0, 0, 32_000);
    const view = viewFrom(eye, lookingAlong(new Vector3(0, 0.001, -1)));
    for (const limit of [20_000, 200_000, most]) {
      detail.mostDrawn = limit;
      const clock = vi.spyOn(performance, 'now').mockReturnValue(1e9);
      galaxies.update(view);
      // Once everything has faded in.
      clock.mockReturnValue(2e9);
      galaxies.update(view);
      clock.mockRestore();
      const { drawn } = galaxies as unknown as { drawn: { node: GalaxyNode; share: number; standsFor: number }[] };
      const light = drawn.reduce((sum, { node, share, standsFor }) => sum + node.count * share * standsFor, 0);
      expect(light / galaxies.total, `${limit} drawn`).toBeCloseTo(1, 2);
    }
    detail.mostDrawn = most;
  });

  it('draws and loads nothing when they are hidden', () => {
    galaxies.update(viewFrom(new Vector3(0, 0, 10)), 0);
    expect(galaxies.group.visible).toBe(false);
    expect(galaxies.busy).toBe(false);
  });

  it('carries on without galaxies when their files are missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = async () => Promise.reject(new Error('404'));
    const none = new Galaxies({ index: missing, names: missing, moreNames: missing, tile: missing, numbers: missing }, SUN_IN_UNIVERSE);
    await none.load();
    expect(none.busy).toBe(false);
    none.update(viewFrom(new Vector3()));
    expect(none.nearest(new Vector3())).toEqual({ point: null, safe: Infinity });
    expect(none.largest(new Vector3(), 1 / 30)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

it('shows the first galaxies after little more than a hundred kilobytes', () => {
  const size = (name: string) => readGalaxies(name).byteLength;
  expect(size('index.json') + size('r.bin')).toBeLessThan(250_000);
});

it('knows where the Sun is among the galaxies', () => {
  const tree = createCosmos(new Ephemeris(new Date('2027-06-01T10:00Z')).earth());
  const sun = tree.transformPoint(tree.get('galaxy'), tree.root, SUN_IN_GALAXY);
  expect(sun.distanceTo(SUN_IN_UNIVERSE)).toBeLessThan(1e-12);
  // The middle of the Milky Way is in Sagittarius.
  expect(sun.clone().negate().angleTo(onSky(266.4, -28.94)) / DEGREE).toBeLessThan(0.3);
});

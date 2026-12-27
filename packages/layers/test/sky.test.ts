import { MakeTime } from 'astronomy-engine';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createCosmos, icrsToEcliptic, levelAxes, surfaceNormal, surfacePoint, type Frame, type FrameTree } from '@universe/engine';
import { Ephemeris, MOONS, PLANETS, SMALL_WORLDS, type Stars } from '../src';
import orbits from './orbits.json';
import skies from './sky.json';
import { testStars } from './support';

const DEGREE = Math.PI / 180;
let stars: Stars;
beforeAll(async () => {
  stars = await testStars();
}, 30_000);

/** What the app shows, against altitudes and azimuths that astropy worked out in pipeline/reference.py. */
describe.each(skies)('the sky over $place', ({ latitude, longitude, time, stars: starsThere, bodies }) => {
  const ephemeris = new Ephemeris(new Date(time));
  const tree = createCosmos(ephemeris.earth());
  const planet = tree.get('planet');
  const eye = surfacePoint({ latitude, longitude });
  const level = levelAxes(surfaceNormal({ latitude, longitude })).conjugate();

  /** Arcminutes between where something is drawn and where astropy puts it. */
  const error = (frame: Frame, position: Vector3, [altitude, azimuth]: number[]) => {
    // x is east, y north and z up.
    const drawn = tree.transformPoint(frame, planet, position).sub(eye).applyQuaternion(level);
    const [high, round] = [altitude! * DEGREE, azimuth! * DEGREE];
    const real = new Vector3(Math.cos(high) * Math.sin(round), Math.cos(high) * Math.cos(round), Math.sin(high));
    return (new Vector3().crossVectors(drawn.normalize(), real).length() / DEGREE) * 60 + (drawn.dot(real) < 0 ? 1e4 : 0);
  };

  it('has every bright named star within an arcminute of its real place', () => {
    const errors = Object.entries(starsThere).map(([name, at]) => {
      const star = stars.named(name);
      return { name, arcminutes: star ? error(tree.get('galaxy'), stars.position(star), at) : Infinity };
    });
    errors.sort((a, b) => b.arcminutes - a.arcminutes);
    console.info(`${errors.length} stars, worst ${errors.slice(0, 3).map(({ name, arcminutes }) => `${name} ${arcminutes.toFixed(2)}'`).join(', ')}`);
    expect(errors.length).toBeGreaterThan(150);
    expect(errors.filter(({ arcminutes }) => arcminutes > 1)).toEqual([]);
  });

  it('has the Sun, Moon and planets within an arcminute of their real places', () => {
    const errors = Object.entries(bodies).map(([name, at]) => {
      const { origin } = name === 'sun' ? { origin: new Vector3() } : name === 'moon' ? ephemeris.moon() : ephemeris.planet(PLANETS.find((p) => p.name.toLowerCase() === name)!.name);
      return { name, arcminutes: error(tree.get(name === 'moon' ? 'planet' : 'system'), origin, at) };
    });
    console.info(errors.map(({ name, arcminutes }) => `${name} ${arcminutes.toFixed(2)}'`).join(', '));
    expect(errors.filter(({ arcminutes }) => arcminutes > 1)).toEqual([]);
  });
});

it('draws constellation lines through the stars themselves', () => {
  expect(Object.keys(stars.names.figures)).toHaveLength(88);
  const corners = new Set(Object.values(stars.names.figures).flat(2));
  let worst = 0;
  for (const corner of corners) {
    const [key, index, x, y, z] = stars.names.stars[corner]!;
    const drawn = stars.position({ key, index }).sub(stars.figures.position);
    worst = Math.max(worst, (drawn.angleTo(new Vector3(x, y, z)) / DEGREE) * 60);
  }
  expect(corners.size).toBeGreaterThan(600);
  expect(worst).toBeLessThan(0.1);
});

describe('planets', () => {
  const toEarth = (tree: FrameTree, axes: Quaternion, from: Vector3) => {
    const earth = tree.transformPoint(tree.get('planet'), tree.get('system'), new Vector3());
    return earth.sub(from).normalize().applyQuaternion(axes.clone().conjugate());
  };

  it('keeps the near side of the Moon towards Earth', () => {
    for (let day = 0; day < 30; day += 3) {
      const { origin, axes } = new Ephemeris(new Date(Date.UTC(2027, 0, 1 + day))).moon();
      const earth = origin.clone().negate().normalize().applyQuaternion(axes.clone().conjugate());
      // The Moon nods by up to about 8 degrees, seen from the middle of Earth.
      expect(Math.abs(Math.atan2(earth.y, earth.x) / DEGREE), `longitude on day ${day}`).toBeLessThan(8.2);
      expect(Math.abs(Math.asin(earth.z) / DEGREE), `latitude on day ${day}`).toBeLessThan(7);
    }
  });

  it("shows Saturn's rings edge-on in 2025 and open in 2032", () => {
    const tilt = (date: string) => {
      const ephemeris = new Ephemeris(new Date(date));
      const { origin, axes } = ephemeris.planet('Saturn');
      return Math.asin(toEarth(createCosmos(ephemeris.earth()), axes, origin).z) / DEGREE;
    };
    // Earth crossed the plane of the rings on 23 March 2025; they open to about 27 degrees by May 2032.
    expect(Math.abs(tilt('2025-03-23T12:00Z'))).toBeLessThan(0.2);
    expect(Math.abs(tilt('2032-05-15T00:00Z'))).toBeGreaterThan(26);
  });

  it('draws orbits that pass through the planets', () => {
    const ephemeris = new Ephemeris(new Date('2027-01-01T00:00Z'));
    for (const { name } of PLANETS) {
      const path = ephemeris.orbit(name, 512);
      const { origin } = ephemeris.planet(name);
      const gap = Math.min(...path.map((point) => point.distanceTo(origin)));
      expect(gap / origin.length(), name).toBeLessThan(1e-6);
    }
  });
});

/** The formulas from pipeline/orbits.py, against places and directions that came straight from JPL's files. */
describe('moons and small worlds', () => {
  const J2000 = Date.UTC(2000, 0, 1, 12);
  const toIcrs = icrsToEcliptic().conjugate();
  /** At a moment counted in days of dynamical time, which is about a minute ahead of the clocks. */
  const at = (days: number) => {
    const ephemeris = new Ephemeris(new Date(J2000 + days * 86_400_000));
    const late = MakeTime(ephemeris.date).tt - days;
    ephemeris.date = new Date(J2000 + (days - late) * 86_400_000);
    return ephemeris;
  };

  it('stand where JPL has them', () => {
    const errors = [...MOONS, ...SMALL_WORLDS].flatMap((world) => {
      const samples = (orbits as Record<string, { days: number; at: number[]; zero?: number[]; north?: number[] }[]>)[world.name];
      return (samples ?? []).map(({ days, at: real, zero, north }) => {
        const ephemeris = at(days);
        const { origin, axes } = ephemeris.placed(world);
        const place = new Vector3(...(real as [number, number, number]));
        if (!world.around) return { name: world.name, off: origin.distanceTo(place) / place.length() / DEGREE, turned: 0 };
        // Out of the turning frame of the planet.
        const planet = toIcrs.clone().multiply(ephemeris.planet(world.around).axes);
        const turn = (axis: Vector3, seen: number[]) => axis.applyQuaternion(axes).applyQuaternion(planet).angleTo(new Vector3(...(seen as [number, number, number]))) / DEGREE;
        return {
          name: world.name,
          off: origin.applyQuaternion(planet).distanceTo(place) / place.length() / DEGREE,
          turned: Math.max(turn(new Vector3(1, 0, 0), zero!), turn(new Vector3(0, 0, 1), north!)),
        };
      });
    });
    console.info(errors.map(({ name, off }) => `${name} ${off.toFixed(2)}°`).join(', '));
    expect(errors).toHaveLength(3 * 17);
    expect(errors.filter(({ off }) => off > 1.6)).toEqual([]);
    expect(errors.filter(({ turned }) => turned > 0.01)).toEqual([]);
  });

  it('keep one side to their planets', () => {
    for (const moon of MOONS) {
      for (let day = 0; day < 40; day += 1.7) {
        const { origin, axes } = new Ephemeris(new Date(Date.UTC(2027, 0, 1) + day * 86_400_000)).placed(moon);
        const planet = origin.clone().negate().normalize().applyQuaternion(axes.clone().conjugate());
        expect(planet.angleTo(new Vector3(1, 0, 0)) / DEGREE, `${moon.name} on day ${day}`).toBeLessThan(11);
      }
    }
  });

  it('draws orbits that pass through the small worlds', () => {
    const ephemeris = new Ephemeris(new Date('2027-01-01T00:00Z'));
    for (const { name } of SMALL_WORLDS) {
      const path = ephemeris.orbit(name, 512);
      const { origin } = ephemeris.planet(name);
      expect(Math.min(...path.map((point) => point.distanceTo(origin))) / origin.length(), name).toBeLessThan(1e-6);
    }
    // In days, as in JPL's tables, which say 1325.4 to 1325.9 for Vesta and 436.6 for Bennu.
    for (const [name, days] of [['Ceres', 1682], ['Pluto', 90_560], ['Vesta', 1325.7], ['Bennu', 436.6]] as const) expect(Math.abs(ephemeris.yearOf(name) - days), name).toBeLessThan(1);
  });
});

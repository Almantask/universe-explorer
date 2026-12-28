import { AmbientLight, Color, DirectionalLight, Quaternion, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { AU, surfaceNormal, surfacePoint, type Site, type ViewState } from '@universe/engine';
import { bentBy, Ephemeris, moonOver, Sky, sunOver, sunTimes } from '../src';
import { dipAt, skyLight, sunlightAt, type Light } from '../src/atmosphere';
import { coveredBy } from '../src/sky';

const DEGREE = Math.PI / 180;
const VILNIUS: Site = { latitude: 54.6826, longitude: 25.2875 };
const bright = ([red, green, blue]: Light) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

/** The sky over a place at a moment, and the light there. */
function over(site: Site, time: string, sky = new Sky()) {
  const date = new Date(time);
  const ephemeris = new Ephemeris(date);
  const { origin, axes } = ephemeris.earth();
  sky.sun.copy(origin).multiplyScalar(-AU).applyQuaternion(axes.conjugate());
  sky.moon.copy(ephemeris.moon().origin);
  const position = surfacePoint(site, 0);
  const up = surfaceNormal(site);
  const light = sky.at(position, up);
  const view = { local: { position, orientation: new Quaternion() }, scene: new Scene(), sun: new DirectionalLight(), around: new AmbientLight() } as unknown as ViewState;
  sky.update(view, light, up, 2);
  return { light, sky, view };
}
/** What white and level ground looks like, for how bright and which colour. */
const ground = (sky: Sky) => bright(sky.light.onGround.toArray() as Light);

describe('air', () => {
  it('makes the sky blue by day, and red where the Sun sets', () => {
    const [red, , blue] = skyLight(0, 45 * DEGREE, 70 * DEGREE, Math.PI);
    expect(blue / red).toBeGreaterThan(2);
    const low = skyLight(0, 0.5 * DEGREE, 1 * DEGREE, 0);
    expect(low[0] / low[2]).toBeGreaterThan(3);
    // The other half of the sky stays bluer.
    const opposite = skyLight(0, 0.5 * DEGREE, 40 * DEGREE, Math.PI);
    expect(opposite[0] / opposite[2]).toBeLessThan(1.2);
  });

  it('keeps the zenith blue in twilight, because of ozone', () => {
    const [red, , blue] = skyLight(0, -5 * DEGREE, 90 * DEGREE, 0);
    expect(blue / red).toBeGreaterThan(1.5);
  });

  it('gets darker after sunset about as fast as in reality', () => {
    const at = (altitude: number) => bright(skyLight(0, altitude * DEGREE, 90 * DEGREE, 0));
    // Light on the ground falls from about 400 lux at sunset to 3 with the Sun 6 degrees down, and to 0.01 at 12.
    expect(at(0) / at(-6)).toBeGreaterThan(50);
    expect(at(0) / at(-6)).toBeLessThan(2000);
    expect(at(-6) / at(-12)).toBeGreaterThan(50);
  });

  it('lets less of the Sun through the lower it is, and least of the blue', () => {
    const [high, low] = [sunlightAt(0, 60 * DEGREE), sunlightAt(0, 2 * DEGREE)];
    expect(bright(high)).toBeGreaterThan(0.7);
    expect(bright(low)).toBeLessThan(0.4);
    expect(low[0] / low[2]).toBeGreaterThan(5);
    expect(high[0] / high[2]).toBeLessThan(1.5);
    // Above the air there is nothing in the way.
    for (const value of sunlightAt(100, 10 * DEGREE)) expect(value).toBeGreaterThan(0.98);
  });

  it('bends light by half a degree at the horizon, and the horizon falls away with height', () => {
    expect(bentBy(-0.55)).toBeCloseTo(0.55, 1);
    expect(bentBy(45)).toBeLessThan(0.02);
    expect(bentBy(-5)).toBe(0);
    expect(dipAt(0)).toBe(0);
    // From an airliner, about 3 degrees.
    expect(dipAt(10) / DEGREE).toBeCloseTo(3.2, 1);
  });
});

describe('light near the ground', () => {
  it('is as bright as in the photos around noon in summer, and the sky hides the stars', () => {
    const { light, sky } = over(VILNIUS, '2027-06-01T10:20:00Z');
    expect(light.altitude).toBeCloseTo(57.4, 0);
    expect(light).toMatchObject({ veil: 1, brightness: 1, lamps: 0, covered: 0 });
    expect(ground(sky)).toBeCloseTo(1, 1);
    expect(sky.hidesStars(light, 2)).toBe(true);
    const { towards, direct } = sky.light;
    expect(towards.dot(surfaceNormal(VILNIUS))).toBeGreaterThan(0.8);
    expect(bright(direct.toArray() as Light)).toBeGreaterThan(1);
  });

  it('turns warm and dim at sunset, and lamps and then stars come out', () => {
    const [low, dusk, night] = ['2027-06-01T18:20Z', '2027-06-01T19:30Z', '2027-10-28T22:00Z'].map((time) => over(VILNIUS, time));
    const direct = low!.sky.light.direct.toArray() as Light;
    expect(direct[0] / direct[2]).toBeGreaterThan(1.5);
    const levels = [low!, dusk!, night!].map(({ light }) => light.brightness);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    expect(levels[2]).toBeGreaterThan(0.1);
    expect(low!.light.lamps).toBeLessThan(0.2);
    expect(dusk!.light.lamps).toBeGreaterThan(0.8);
    expect(night!.light).toMatchObject({ lamps: 1, veil: 0 });
    // It is past midnight there, and most people are asleep.
    expect(night!.light.awake).toBeLessThan(0.5);
    expect(dusk!.sky.hidesStars(dusk!.light, 2)).toBe(false);
  });

  it('is a little brighter under a full moon', () => {
    const [full, none] = [over(VILNIUS, '2027-01-22T21:00Z'), over(VILNIUS, '2027-02-06T21:00Z')];
    expect(moonOver(new Date('2027-01-22T21:00Z'), VILNIUS)).toMatchObject({ lit: expect.closeTo(1, 1) });
    expect(full.light.brightness).toBeGreaterThan(none.light.brightness);
    const direct = full.sky.light.direct.toArray() as Light;
    // The light of the Moon looks bluish.
    expect(direct[2]).toBeGreaterThan(direct[0]);
    expect(bright(none.sky.light.direct.toArray() as Light)).toBeLessThan(0.01);
  });

  it('goes dark for a moment in a total eclipse of the Sun', () => {
    // Totality at Málaga, by the clocks of Greenwich: 2 August 2027, 08:48:03 to 08:49:53.
    const malaga = { latitude: 36.7213, longitude: -4.4214 };
    const [before, partly, nearly, total, still, after] = ['2027-08-02T07:00Z', '2027-08-02T08:20Z', '2027-08-02T08:47:30Z', '2027-08-02T08:48:10Z', '2027-08-02T08:49:45Z', '2027-08-02T08:50:30Z'].map((time) => over(malaga, time).light);
    expect(before!.covered).toBe(0);
    expect(partly!.covered).toBeGreaterThan(0.3);
    expect(partly!.brightness).toBeGreaterThan(0.75);
    for (const { covered } of [nearly!, after!]) {
      expect(covered).toBeGreaterThan(0.98);
      expect(covered).toBeLessThan(1);
    }
    for (const light of [total!, still!]) expect(light).toMatchObject({ covered: 1, brightness: expect.closeTo(0.2, 5), veil: 0.75 });
  });

  it('can always be that of day or of night', () => {
    const sky = new Sky();
    sky.choice = 'day';
    expect(over(VILNIUS, '2027-10-28T22:00Z', sky).light).toMatchObject({ veil: 1, brightness: 1, lamps: 0 });
    expect(ground(sky)).toBeCloseTo(1, 1);
    sky.choice = 'night';
    expect(over(VILNIUS, '2027-06-01T10:20Z', sky).light).toMatchObject({ veil: 0, lamps: 1 });
    expect(ground(sky)).toBeLessThan(0.3);
  });

  it('is that of space from far above', () => {
    const { sky, light, view } = over(VILNIUS, '2027-06-01T18:20Z');
    sky.update(view, light, surfaceNormal(VILNIUS), 3e6);
    expect(sky.mesh.visible).toBe(false);
    expect(view.sun.color).toEqual(new Color(1, 1, 1));
    expect(sky.fog.density).toBe(0);
    expect(sky.hidesStars({ ...light, veil: 1 }, 3e6)).toBe(false);
  });

  it('knows how much of one disc another covers', () => {
    expect(coveredBy(1, 1, 2)).toBe(0);
    expect(coveredBy(1, 1.02, 0)).toBe(1);
    expect(coveredBy(1, 0.5, 0.2)).toBeCloseTo(0.25);
    // Two equal discs, each through the middle of the other.
    expect(coveredBy(1, 1, 1)).toBeCloseTo(0.391, 3);
  });
});

describe('the Sun over a place', () => {
  it('rises and sets when the almanac says so', () => {
    // Vilnius on 1 June 2027: 04:49 and 21:44 in summer time, which is three hours ahead.
    const { rise, set } = sunTimes(new Date('2027-05-31T21:00Z'), VILNIUS);
    expect(rise!.toISOString().slice(0, 16)).toBe('2027-06-01T01:49');
    expect(set!.toISOString().slice(0, 16)).toBe('2027-06-01T18:44');
    // Its upper edge touches the horizon then.
    for (const at of [rise!, set!]) expect(sunOver(at, VILNIUS)).toBeCloseTo(-0.27, 0);
  });

  it('does not set in summer far in the north, nor rise in winter', () => {
    const tromso = { latitude: 69.65, longitude: 18.96 };
    expect(sunTimes(new Date('2027-06-20T22:00Z'), tromso)).toEqual({ rise: null, set: null });
    expect(sunTimes(new Date('2027-12-20T23:00Z'), tromso)).toEqual({ rise: null, set: null });
    expect(sunOver(new Date('2027-06-21T23:00Z'), tromso)).toBeGreaterThan(2);
    expect(sunOver(new Date('2027-12-21T11:00Z'), tromso)).toBeLessThan(-2);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { createCosmos, EARTH_RADIUS, levelAxes, Navigator, placeFocus, surfaceNormal, surfacePoint, type Focus, type World } from '../src';
import { daylightAt } from './places';

const site = { latitude: 51.4779, longitude: -0.0015 };
const tree = createCosmos(daylightAt(site));
const place: Focus = { ...placeFocus(tree, 'a grain', { frame: tree.get('planet'), position: surfacePoint(site, 1.5) }, levelAxes(surfaceNormal(site)), EARTH_RADIUS), minLog: -9 };
/** Something too small to fly off from: that takes 2.5 metres. */
const grain: Focus = { ...place, roamFrom: 0.4 };
/** Open space, with nothing to bump into. */
const world: World = { prepare: () => false, clearance: () => 100, ground: () => null, keepOut: (pose) => pose };

describe('flying off', () => {
  let navigator: Navigator;
  const from = (focus: Focus, logDistance: number) => (navigator = new Navigator({ tree, world, home: { focus, logDistance, yaw: 0.4, pitch: 0.5 } }));
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) navigator.update(1 / 60);
  };
  beforeEach(() => void from(grain, -8));

  it('starts at once where there is room, without moving', () => {
    from(place, 2);
    navigator.takeOff();
    expect(navigator.mode).toBe('fly');
    expect(navigator.logDistance).toBeCloseTo(2, 3);
  });

  it('first backs out of something very small', () => {
    navigator.takeOff();
    expect(navigator.mode).toBe('orbit');
    wait(3);
    expect(navigator.mode).toBe('fly');
    expect(navigator.logDistance).toBeCloseTo(0.4, 1);
  });

  it('is called off by zooming or going somewhere on the way', () => {
    const others = [() => navigator.zoomBy(-1), () => navigator.zoomTo(-7), () => navigator.focusOn(grain), () => navigator.goHome()];
    for (const act of others) {
      from(grain, -8);
      navigator.takeOff();
      wait(0.1);
      act();
      wait(3);
      expect(navigator.mode).toBe('orbit');
    }
  });

  it('stays with something very small when only letting go of it', () => {
    navigator.roam();
    wait(3);
    expect(navigator.mode).toBe('orbit');
    expect(navigator.logDistance).toBeCloseTo(0.4, 1);
  });
});

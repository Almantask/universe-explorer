import { Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCosmos, EARTH_RADIUS, levelAxes, Navigator, placeFocus, surfaceNormal, surfacePoint, type Focus, type World } from '../src';
import { daylightAt } from './places';

const site = { latitude: 51.4779, longitude: -0.0015 };
const tree = createCosmos(daylightAt(site));
const place: Focus = { ...placeFocus(tree, 'a grain', { frame: tree.get('planet'), position: surfacePoint(site, 1.5) }, levelAxes(surfaceNormal(site)), EARTH_RADIUS), minLog: -9 };
/** Something too small to fly off from: that takes 2.5 metres. */
const grain: Focus = { ...place, roamFrom: 0.4 };
/** Open space, with nothing to bump into. */
const world: World = { prepare: () => false, clearance: () => 100, room: () => Infinity, ground: () => null, keepOut: (pose) => pose };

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

describe('a ship', () => {
  const planet: Focus = { ...place, name: 'a planet', anchor: { frame: tree.get('system'), position: new Vector3(3, 1, 0.2) }, minLog: 7 };
  let navigator: Navigator;
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) navigator.update(1 / 60);
  };
  const ahead = () => new Vector3(0, 0, -1).applyQuaternion(navigator.pose.orientation);
  /** The angle between straight ahead and the focus. */
  const offCourse = () => {
    const { frame, position } = navigator.pose;
    const { anchor } = navigator.focus;
    return ahead().angleTo(tree.transformPoint(anchor.frame, frame, anchor.position).sub(position));
  };
  beforeEach(() => {
    navigator = new Navigator({ tree, world, home: { focus: place, logDistance: 3, yaw: 0.4, pitch: 0.5 } });
    navigator.board();
  });

  it('starts where the camera is, on course for what it turned around', () => {
    expect([navigator.piloting, navigator.mode, navigator.focus]).toEqual([true, 'fly', place]);
    expect(navigator.logDistance).toBeCloseTo(3, 3);
    expect(offCourse()).toBeLessThan(0.001);
  });

  it('only sets a course where one would otherwise travel', () => {
    const before = navigator.pose.position.clone();
    for (const act of [() => navigator.travelTo(planet, 8), () => navigator.approach(planet, 8), () => navigator.focusOn(planet), () => navigator.arriveAt(planet, { yaw: 0, pitch: 0, logDistance: 8 })]) {
      navigator.focusOn(place);
      act();
      wait(1);
      expect([navigator.focus, navigator.mode]).toEqual([planet, 'fly']);
      expect(navigator.pose.position.distanceTo(before)).toBeLessThan(1e-6);
    }
  });

  it('turns the way the stick is pushed, and goes as fast as the lever says until it is pulled back', () => {
    const { orientation } = navigator.pose;
    const [right, up] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)].map((axis) => axis.applyQuaternion(orientation)) as [Vector3, Vector3];
    Object.assign(navigator.helm, { right: 1, up: 0.5 });
    wait(0.4);
    expect(ahead().dot(right)).toBeGreaterThan(0.1);
    expect(ahead().dot(up)).toBeGreaterThan(0.05);
    Object.assign(navigator.helm, { right: 0, up: 0, speed: 0.5 });
    wait(1.5);
    const from = navigator.pose.position.clone();
    const heading = ahead();
    wait(1);
    expect(navigator.pose.position.clone().sub(from).angleTo(heading)).toBeLessThan(0.01);
    navigator.helm.speed = 0;
    wait(2);
    const still = navigator.pose.position.clone();
    wait(1);
    expect(navigator.pose.position.distanceTo(still)).toBe(0);
  });

  it('leaps to where the course leads, facing it all the way, and can be steered again there', () => {
    navigator.travelTo(planet, 8.2, new Vector3(0, 0, 1));
    navigator.helm.speed = 1;
    navigator.leap();
    let last = navigator.leapNow!;
    let [fastest, frames] = [0, 0];
    expect(last).toMatchObject({ share: 0, rush: 0 });
    while (navigator.leapNow && frames++ < 1000) {
      wait(1 / 60);
      const now = navigator.leapNow;
      if (!now) break;
      expect(now.share).toBeGreaterThanOrEqual(last.share);
      fastest = Math.max(fastest, now.rush);
      if (now.rush === 1) expect(offCourse()).toBeLessThan(0.01);
      last = now;
    }
    expect(frames / 60).toBeGreaterThan(3);
    expect(frames / 60).toBeLessThan(11);
    expect(fastest).toBe(1);
    // It slows down before it is there, and does not run on.
    expect(last.rush).toBeLessThan(0.1);
    expect([navigator.mode, navigator.piloting, navigator.helm.speed]).toEqual(['fly', true, 0]);
    expect(navigator.logDistance).toBeCloseTo(8.2, 2);
    expect(offCourse()).toBeLessThan(0.01);
  });

  it('can stop on the way, and go on from there', () => {
    navigator.travelTo(planet, 8);
    navigator.leap();
    wait(3.2);
    navigator.roam();
    const [stopped, focus] = [navigator.logDistance, navigator.focus];
    expect([navigator.leapNow, navigator.mode, focus]).toEqual([null, 'fly', planet]);
    expect(stopped).toBeGreaterThan(8.1);
    wait(1);
    expect(navigator.logDistance).toBeCloseTo(stopped, 5);
    navigator.leap();
    wait(12);
    expect(navigator.logDistance).toBeCloseTo(8, 2);
  });

  it('stops beside something very small, rather than in it', () => {
    navigator.travelTo(grain, -8);
    navigator.leap();
    wait(12);
    expect([navigator.leapNow, navigator.mode]).toEqual([null, 'fly']);
    expect(navigator.logDistance).toBeCloseTo(0.4, 1);
  });

  it('backs out of something very small to get in', () => {
    navigator = new Navigator({ tree, world, home: { focus: grain, logDistance: -8, yaw: 0.4, pitch: 0.5 } });
    navigator.board();
    wait(3);
    expect([navigator.mode, navigator.piloting]).toEqual(['fly', true]);
  });

  it('hovers over the ground, where somebody without one would start to walk', () => {
    const solid: World = { ...world, ground: () => ({ up: new Vector3(0, 0, 1), altitude: 1.7, radius: 6e6, eyeHeight: 1.7 }) };
    navigator = new Navigator({ tree, world: solid, home: { focus: place, logDistance: 3, yaw: 0.4, pitch: 0.5 } });
    navigator.board();
    navigator.helm.speed = 0.2;
    wait(0.5);
    expect(navigator.mode).toBe('fly');
    navigator.disembark();
    expect([navigator.piloting, navigator.mode]).toEqual([false, 'fly']);
    navigator.movement.forward = 1;
    wait(0.5);
    expect(navigator.mode).toBe('walk');
  });
});

describe('a nearest distance', () => {
  let navigator: Navigator;
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) navigator.update(1 / 60);
  };
  beforeEach(() => void (navigator = new Navigator({ tree, world, home: { focus: place, logDistance: 20, yaw: 0.4, pitch: 0.5 } })));

  it('takes the camera back to it, and keeps it from getting nearer in any way', () => {
    navigator.nearest = 22;
    wait(4);
    expect(navigator.logDistance).toBeCloseTo(22, 2);
    for (const act of [() => navigator.zoomBy(-3), () => navigator.zoomTo(5), () => navigator.focusOn(place)]) {
      act();
      wait(4);
      expect(navigator.logDistance).toBeCloseTo(22, 2);
    }
    navigator.zoomTo(23);
    wait(4);
    expect(navigator.logDistance).toBeCloseTo(23, 2);
  });

  it('keeps it from moving freely, until it is lifted', () => {
    navigator.nearest = 22;
    for (const act of [() => navigator.takeOff(), () => navigator.roam(), () => navigator.board(), () => void (navigator.movement.forward = 1)]) {
      act();
      wait(1);
      expect(navigator.mode).toBe('orbit');
      expect(navigator.piloting).toBe(false);
    }
    navigator.movement.forward = 0;
    navigator.nearest = null;
    navigator.zoomTo(20);
    wait(4);
    expect(navigator.logDistance).toBeCloseTo(20, 2);
    navigator.takeOff();
    wait(1);
    expect(navigator.mode).toBe('fly');
  });

  it('brings back somebody who moves freely', () => {
    navigator.takeOff();
    wait(1);
    expect(navigator.mode).toBe('fly');
    navigator.nearest = 22;
    wait(5);
    expect(navigator.mode).toBe('orbit');
    expect(navigator.logDistance).toBeCloseTo(22, 1);
  });
});

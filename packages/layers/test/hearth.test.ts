import { Data3DTexture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { airUniforms } from '../src/pastScenes/air';
import { BODIES } from '../src/pastScenes/beasts';
import { bonesOf } from '../src/pastScenes/body';
import { aboveTheFire, childFace, HEARTH_LASTS, hearthAt, HOME, LEDGE, lightAt, makerHands, PLACES, STRIKES, strikeAt, sunAt, wallHigh, watcherHead, type Somebody } from '../src/pastScenes/hearth';
import { heldIn, PEOPLE } from '../src/pastScenes/person';
import { Person } from '../src/pastScenes/people';
import { knapped } from '../src/pastScenes/rocks';
import { placeOf, poseOf } from '../src/pastScenes/postures';

const MOMENTS = Array.from({ length: 251 }, (_, i) => i / 250);
const EVERYBODY = Object.keys(PLACES) as Somebody[];
const BUILT = { watcher: 'man', small: 'child', maker: 'woman', teller: 'old', child: 'child', tender: 'man' } as const;

const dark = [0, 0, 0] as [number, number, number];
const color = () => new Vector3(...dark) as never;
const air = airUniforms(new Data3DTexture(), { sun: [0, 0, 1], sunlight: color(), zenith: color(), horizon: color(), below: color(), haze: 0, hazeHigh: 1, clouds: 0, exposure: 1 } as never);
const people = new Map(EVERYBODY.map((who) => [who, new Person([], { who: BUILT[who], skin: [0.2, 0.1, 0.05], hair: [0, 0, 0], hide: [0.3, 0.2, 0.1], size: PLACES[who].size, head: 1 }, air)] as const));

/** Has somebody do what they do at a moment, and says where their bones are on the stage, and where these were meant to be. */
function at(who: Somebody, on: number) {
  const person = people.get(who)!;
  const { heading, at: [x, y] } = PLACES[who];
  const pose = poseOf(who, on, 1.7);
  person.pose(placeOf(who, HOME.high(x, y)), heading, pose, 1.7);
  person.rig.group.updateMatrixWorld(true);
  const where = (bone: string) => new Vector3().setFromMatrixPosition(person.rig.bones.get(bone)!.matrixWorld);
  const meant = (place: readonly [number, number, number]) => new Vector3(...place).applyMatrix4(person.rig.group.matrixWorld);
  const ends = [['leftArmHand', pose.arms[0]], ['rightArmHand', pose.arms[1]], ['leftLegFoot', pose.legs[0]], ['rightLegFoot', pose.legs[1]]] as const;
  return { where, ends: ends.map(([bone, hold]) => ({ bone, is: where(bone), meant: meant(hold.at) })) };
}

describe('The people around the fire', () => {
  it('have bones for all of it', () => {
    for (const body of Object.values(PEOPLE)) {
      const names = bonesOf(body).map(({ name }) => name);
      for (const name of ['pelvis', 'belly', 'chest', 'neck', 'head', 'leftArmHand', 'rightArmHand', 'leftLegFoot', 'rightLegFoot']) expect(names).toContain(name);
    }
    expect(Object.keys(BODIES)).toEqual(expect.arrayContaining(Object.keys(PEOPLE)));
  });

  it('reach whatever they are meant to reach', () => {
    for (const who of EVERYBODY) for (const on of MOMENTS) for (const { bone, is, meant } of at(who, on).ends) expect(is.distanceTo(meant), `${who} ${bone} ${on}`).toBeLessThan(0.05);
  });

  it('never jump', () => {
    for (const who of EVERYBODY) {
      let before = at(who, 0);
      for (const on of MOMENTS) {
        const now = at(who, on);
        now.ends.forEach(({ bone, is }, i) => {
          // Only the hammer is fast.
          const most = who === 'maker' ? 4 : 1.6;
          expect(is.distanceTo(before.ends[i]!.is) / (HEARTH_LASTS / 250), `${who} ${bone} ${on}`).toBeLessThan(most);
        });
        before = now;
      }
    }
  });

  it('keep out of the fire, and stand on the ground', () => {
    for (const who of EVERYBODY) {
      for (const on of MOMENTS) {
        const { where, ends } = at(who, on);
        for (const place of [where('head'), where('pelvis'), ...ends.map(({ is }) => is)]) expect(Math.hypot(place.x, place.y), `${who} ${on}`).toBeGreaterThan(0.62);
        for (const { bone, is } of ends.slice(2)) {
          const high = (is.z - HOME.high(is.x, is.y)) / PLACES[who].size;
          expect(high, `${who} ${bone}`).toBeGreaterThan(0.02);
          expect(high, `${who} ${bone}`).toBeLessThan(0.17);
        }
      }
    }
  });

  it('have those who sit look at the fire, and those who stand look at the Sun', () => {
    const [sunEast, sunNorth] = sunAt(lightAt(0.3));
    for (const who of EVERYBODY) {
      const { at: [x, y], heading } = PLACES[who];
      const [ahead, left] = [Math.cos(heading), Math.sin(heading)];
      const stands = who === 'watcher' || who === 'small';
      expect(stands ? ahead * sunEast + left * sunNorth : (-x * ahead - y * left) / Math.hypot(x, y), who).toBeGreaterThan(0.85);
    }
  });

  it('have a face and hands where the view looks for them', () => {
    const face = new Vector3(...childFace);
    for (const on of [0.65, 0.75, 0.85]) expect(at('child', on).where('head').distanceTo(face), `${on}`).toBeLessThan(0.16);
    const stone = new Vector3(...heldIn(1, 0.08, 0, 0.03));
    expect(stone.length()).toBeGreaterThan(0);
    for (const on of [0.35, 0.45]) expect(at('maker', on).where('leftArmHand').distanceTo(new Vector3(...makerHands)), `${on}`).toBeLessThan(0.2);
    expect(at('watcher', 0.25).where('head').distanceTo(new Vector3(...watcherHead))).toBeLessThan(0.75);
  });
});

describe('The hammer', () => {
  it('is down at each blow, and up in between', () => {
    expect(STRIKES.length).toBeGreaterThan(12);
    STRIKES.forEach((when, i) => {
      expect(strikeAt(when).up).toBeLessThan(0.02);
      expect(strikeAt(when).count).toBe(i + 1);
      const next = STRIKES[i + 1];
      if (next) {
        expect(next).toBeGreaterThan(when + 0.015);
        expect(strikeAt((when + next) / 2).up).toBeGreaterThan(0.5);
      }
    });
  });
});

describe('The evening', () => {
  it('only gets darker, and the stars come out', () => {
    let before = lightAt(0);
    for (const on of MOMENTS) {
      const now = lightAt(on);
      expect(now.high).toBeLessThanOrEqual(before.high);
      expect(now.stars).toBeGreaterThanOrEqual(before.stars);
      expect(now.fire).toBeGreaterThanOrEqual(before.fire - 1e-9);
      expect(now.zenith[2]).toBeLessThanOrEqual(before.zenith[2]);
      before = now;
    }
    expect(lightAt(0).stars).toBe(0);
    expect(before.stars).toBe(1);
    expect(sunAt(before)[2]).toBeLessThan(0);
    expect(hearthAt(0)).toBe(0);
    expect(hearthAt(0.95)).toBe(1);
  });

  it('is on a level ledge with a wall behind it', () => {
    for (const { at: [x, y] } of Object.values(PLACES)) expect(Math.abs(HOME.high(x, y) - LEDGE)).toBeLessThan(0.12);
    // Behind whoever tells the story, so that the shadow is seen.
    const { at: [x, y] } = PLACES.teller;
    expect(wallHigh(Math.atan2(y, x))).toBeGreaterThan(2.2);
    expect(HOME.high(3.6 * x, 3.6 * y)).toBeGreaterThan(LEDGE + 2);
    // And nothing in front of whoever watches the Sun go down.
    expect(HOME.high(-14, -1)).toBeLessThan(LEDGE - 3);
    expect(aboveTheFire[2]).toBeGreaterThan(LEDGE + 2);
  });
});

it('has worked stones that are closed, with hollows all around', () => {
  const stone = knapped(11, [0.05, 0.041, 0.021], 0.003);
  const [places, faces] = [stone.getAttribute('position'), stone.index!];
  const edges = new Map<string, number>();
  for (let i = 0; i < faces.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [faces.getX(i + k), faces.getX(i + ((k + 1) % 3))];
      const edge = a < b ? `${a} ${b}` : `${b} ${a}`;
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  expect([...edges.values()].every((count) => count % 2 === 0)).toBe(true);
  stone.computeBoundingBox();
  expect(stone.boundingBox!.max.z - stone.boundingBox!.min.z).toBeGreaterThan(0.08);
  expect(places.count).toBeGreaterThan(300);
});

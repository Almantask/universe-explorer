import { AU, createCosmos, type CameraPose } from '@universe/engine';
import { Ephemeris } from '@universe/layers';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hazardAt, Hazards, paceAmong, placeOfVisit, VISIT_SECONDS, type Hit, type Surroundings } from './hazards';
import { seededRandom } from './placeholder/clouds';
import type { PlaceholderWorld } from './placeholder/world';

const STRAIGHT = new Quaternion();
const AHEAD = new Vector3(0, 0, -1);
const PARKED = new Vector3();
const FRAME = 1 / 60;

/** Flies for so many seconds, and returns every hit and how often aliens came. */
function fly(hazards: Hazards, seconds: number, there: Surroundings, pace = AHEAD, turn = STRAIGHT, frame = FRAME) {
  const hits: (Hit & { at: number })[] = [];
  let visits = 0;
  for (let at = 0; at < seconds; at += frame) {
    const { hit, visited } = hazards.update(frame, there, pace, turn);
    if (hit) hits.push({ ...hit, at });
    if (visited) visits++;
  }
  return { hits, visits };
}

describe('what is in the way of a ship', () => {
  it.each(['meteor', 'asteroid', 'ice', 'satellite', 'comet'] as const)('hits now and then when flying straight on: %s', (kind) => {
    const { hits } = fly(new Hazards(seededRandom(3)), 180, kind);
    expect(hits.length).toBeGreaterThan(8);
    expect(hits.length).toBeLessThan(60);
    // It came from in front, so it shows in the window.
    for (const { from } of hits) expect(from.z).toBeLessThan(0);
    // Never so often that it flickers.
    for (let i = 1; i < hits.length; i++) expect(hits[i]!.at - hits[i - 1]!.at).toBeGreaterThan(1);
  });

  it('is gone at once where nothing may be, without hitting', () => {
    for (const pace of [AHEAD, PARKED]) {
      const hazards = new Hazards(seededRandom(3));
      fly(hazards, 10, 'meteor');
      expect(hazards.things.length).toBeGreaterThan(20);
      expect(fly(hazards, 0.6, 'clear', pace).hits).toEqual([]);
      expect(hazards.things).toEqual([]);
      fly(hazards, 5, 'clear', pace);
      expect(hazards.things).toEqual([]);
    }
  });

  it('has no aliens come before they can be shown', () => {
    const hazards = new Hazards(seededRandom(3));
    hazards.welcome = false;
    expect(fly(hazards, 1800, null).visits).toBe(0);
    hazards.welcome = true;
    expect(fly(hazards, 1800, null).visits).toBeGreaterThan(1);
  });

  it('leaves a ship alone that stands still, and comes to rest', () => {
    const hazards = new Hazards(seededRandom(5));
    fly(hazards, 10, 'asteroid');
    expect(hazards.things.length).toBeGreaterThan(5);
    expect(fly(hazards, 60, 'asteroid', PARKED).hits).toEqual([]);
    expect(hazards.moving).toBe(false);
    expect(hazards.things.length).toBeGreaterThan(0);
    // A shower can be watched for a while. Meteors do not hang in the sky: they pass, and then no more of them come.
    const shower = new Hazards(seededRandom(5));
    expect(fly(shower, 20, 'meteor', PARKED).hits).toEqual([]);
    expect(shower.things.length).toBeGreaterThan(5);
    expect(fly(shower, 40, 'meteor', PARKED).hits).toEqual([]);
    expect([shower.things.length, shower.moving]).toEqual([0, false]);
  });

  it('can be dodged by turning away in time', () => {
    const run = (turn: number) => {
      const hazards = new Hazards(() => 0.5);
      hazards.send('asteroid', AHEAD, true);
      const steer = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn);
      return [...fly(hazards, 1, null, AHEAD, steer).hits, ...fly(hazards, 12, null).hits].length;
    };
    expect(run(0)).toBe(1);
    expect(run(0.12 * FRAME)).toBe(0);
  });

  it('is on the radar only if it will come near', () => {
    const hazards = new Hazards(seededRandom(4));
    hazards.send('asteroid', AHEAD, false);
    expect(hazards.inTheWay(AHEAD).length + Number(hazards.things[0]!.position.setZ(0).length() > 0.5)).toBe(1);
    hazards.send('asteroid', AHEAD, true);
    expect(hazards.inTheWay(AHEAD)).toContain(hazards.things[1]);
    expect(hazards.inTheWay(PARKED)).toEqual([]);
    fly(hazards, 14, null);
    expect(hazards.inTheWay(AHEAD)).toEqual([]);
  });

  it('hits just the same when pictures come slowly', () => {
    const hazards = new Hazards(() => 0.5);
    hazards.send('meteor', AHEAD, true);
    expect(fly(hazards, 12, null, AHEAD, STRAIGHT, 0.1).hits).toHaveLength(1);
  });

  it('comes along for a while after the ship has left its place, and then stays behind', () => {
    const hazards = new Hazards(seededRandom(8));
    fly(hazards, 2, 'asteroid');
    fly(hazards, 5, null);
    expect(hazards.things.length).toBeGreaterThan(5);
    fly(hazards, 20, null);
    expect(hazards.things).toEqual([]);
  });

  it('is all gone after a leap', () => {
    const hazards = new Hazards(seededRandom(8));
    fly(hazards, 5, 'ice');
    hazards.invite();
    hazards.clear();
    expect([hazards.things, hazards.visit]).toEqual([[], null]);
  });
});

describe('a ship that flies fast', () => {
  /** Seconds until the ship gets to a thing when it keeps turning towards it, as fast as a ship turns, or null if it never does. */
  const chase = (hazards: Hazards, id: number, lever: number): number | null => {
    const pace = paceAmong(new Vector3(0, 0, -lever));
    let turn = new Quaternion();
    for (let t = 0; t < 20; t += FRAME) {
      hazards.update(FRAME, null, pace, turn);
      const thing = hazards.things.find((one) => one.id === id);
      if (!thing) return null;
      if (thing.position.length() < 0.25) return t;
      const to = thing.position.clone().normalize();
      const angle = to.angleTo(AHEAD);
      const share = Math.min(1, FRAME / Math.max(angle, 1e-6));
      turn = new Quaternion().slerp(new Quaternion().setFromUnitVectors(to, AHEAD), share);
    }
    return null;
  };
  const send = (kind: 'meteor' | 'comet', seed: number) => {
    const hazards = new Hazards(seededRandom(seed));
    fly(hazards, 1.5, null);
    hazards.send(kind, AHEAD, false, 0.7);
    return { hazards, thing: hazards.things[0]! };
  };

  it('catches up with any distant meteor or comet, even one that flies straight away from it', () => {
    for (const kind of ['meteor', 'comet'] as const) {
      for (let seed = 1; seed <= 25; seed++) {
        for (const away of [false, true]) {
          const { hazards, thing } = send(kind, seed);
          if (away) thing.drift.copy(thing.position).setLength(kind === 'meteor' ? 0.63 : 0.49);
          const seconds = chase(hazards, thing.id, 1);
          expect(seconds, `${kind} ${seed}`).not.toBeNull();
          expect(seconds).toBeLessThan(9);
        }
      }
    }
  });

  it('does not when it is slow', () => {
    const { hazards, thing } = send('meteor', 3);
    thing.drift.copy(thing.position).setLength(0.45);
    expect(chase(hazards, thing.id, 0.3)).toBeNull();
  });

  it('is only faster among them with the lever far up', () => {
    const pace = (lever: number) => paceAmong(new Vector3(0, 0, -lever)).length();
    expect([0, 0.25, 0.5, 1].map(pace)).toEqual([0, 0.25, 0.5, 1.6]);
    for (let lever = 0; lever < 1; lever += 0.05) expect(pace(lever + 0.05)).toBeGreaterThan(pace(lever));
  });
});

describe('aliens', () => {
  it('are rare: once in a few minutes of flying, and never right after boarding', () => {
    let visits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const hazards = new Hazards(seededRandom(seed));
      expect(fly(hazards, 39, null).visits).toBe(0);
      visits += fly(hazards, 600, null, AHEAD, STRAIGHT, 0.05).visits;
    }
    // In 200 minutes altogether.
    expect(visits).toBeGreaterThan(30);
    expect(visits).toBeLessThan(75);
  });

  it('do not come to a ship that stands still, but finish a visit there', () => {
    const hazards = new Hazards(seededRandom(2));
    expect(fly(hazards, 1200, null, PARKED, STRAIGHT, 0.05).visits).toBe(0);
    hazards.invite();
    fly(hazards, VISIT_SECONDS - 1, null, PARKED);
    expect(hazards.visit).not.toBeNull();
    fly(hazards, 2, null, PARKED);
    expect(hazards.visit).toBeNull();
  });
});

describe('aliens near the ground', () => {
  it('do not come at all', () => {
    for (let seed = 1; seed <= 5; seed++) expect(fly(new Hazards(seededRandom(seed)), 1800, 'clear', AHEAD, STRAIGHT, 0.05).visits).toBe(0);
  });

  it('are off within two seconds if they were already there, without jumping about', () => {
    for (const elapsed of [0, 1, 4, 8]) {
      const hazards = new Hazards(seededRandom(2));
      hazards.invite();
      hazards.visit!.elapsed = elapsed;
      let last = placeOfVisit(hazards.visit!);
      for (let t = 0; t < 1.5 && hazards.visit; t += FRAME) {
        hazards.update(FRAME, 'clear', AHEAD, STRAIGHT);
        if (!hazards.visit) break;
        const now = placeOfVisit(hazards.visit);
        expect(Math.hypot(now.x - last.x, now.y - last.y)).toBeLessThan(0.6);
        last = now;
      }
      expect(hazards.visit).toBeNull();
    }
  });
});

describe('where each kind is', () => {
  const tree = createCosmos(new Ephemeris(new Date('2027-06-01T10:00Z')).earth());
  const [system, planet, galaxy] = [tree.get('system'), tree.get('planet'), tree.get('galaxy')];
  const at = (body: { name: string; radiusMetres: number; place?: object } | null, distance: number, { height = Infinity, garden = false, fromSun = 1 } = {}) =>
    hazardAt(
      {
        tree,
        inGarden: () => garden,
        bodiesNear: () => (body ? [{ ...body, frame: planet }] : []),
        metresTo: (_: CameraPose, frame: object) => (frame === planet ? distance * (body?.radiusMetres ?? 0) : fromSun * AU),
        heightOverEarth: () => height,
        galaxyAround: () => galaxy,
      } as unknown as PlaceholderWorld,
      { frame: system, position: new Vector3(), orientation: new Quaternion() },
    );

  it('has something of its own around each planet', () => {
    const near = (name: string) => at({ name, radiusMetres: 1e7 }, 8);
    expect(['Sun', 'Mars', 'Moon', 'Jupiter', 'Saturn', 'Neptune'].map(near)).toEqual(['comet', 'meteor', 'meteor', 'asteroid', 'ice', 'ice']);
    expect(at({ name: 'TRAPPIST-1 e', radiusMetres: 1e7, place: {} }, 8)).toBe('asteroid');
  });

  it('has nothing over the ground of a planet or moon', () => {
    for (const name of ['Mercury', 'Venus', 'Moon', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']) for (const distance of [1, 1.001, 1.1, 1.45]) expect(at({ name, radiusMetres: 1e7 }, distance)).toBe('clear');
    expect(at({ name: 'TRAPPIST-1 e', radiusMetres: 1e7, place: {} }, 1.2)).toBe('clear');
    expect(at({ name: 'Mars', radiusMetres: 1e7 }, 1.6)).toBe('meteor');
  });

  it('has nothing over the ground of Earth, and satellites far above it', () => {
    const over = (height: number, garden = false) => at({ name: 'Earth', radiusMetres: 6.4e6 }, 1 + height / 6.4e6, { height, garden });
    for (const height of [2, 120, 14e3, 100e3, 499e3]) expect(over(height)).toBe('clear');
    expect(over(2e6)).toBe('satellite');
    expect(over(120, true)).toBe('clear');
  });

  it('has the two belts between the planets, and nothing elsewhere', () => {
    expect([1.4, 2.7, 10, 40, 1000].map((fromSun) => at(null, 0, { fromSun }))).toEqual([null, 'asteroid', null, 'comet', null]);
  });
});

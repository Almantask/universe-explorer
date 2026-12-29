import { describe, expect, it } from 'vitest';
import { BODIES } from '../src/pastScenes/beasts';
import { bonesOf, sculptBody } from '../src/pastScenes/body';
import { betweenThem, fightAt, FIGHT_LASTS, FLYERS, flyerAt, flyerIs, hunterFace, HUNTER_GAIT, hunterIs, hunterSteps, preyFace, PREY_GAIT, preyIs, preySteps } from '../src/pastScenes/fight';
import { Steps } from '../src/pastScenes/gait';
import { PEOPLE } from '../src/pastScenes/person';

const MOMENTS = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe('Footsteps', () => {
  it('stay where they are for as long as a foot is on the ground', () => {
    for (const [steps, gait] of [[hunterSteps, HUNTER_GAIT], [preySteps, PREY_GAIT]] as const) {
      for (const foot of gait.feet) {
        let before = steps.foot(foot, 0);
        for (const on of MOMENTS) {
          const now = steps.foot(foot, on);
          expect([now.x, now.y, now.heading].every(Number.isFinite)).toBe(true);
          // On the ground now and just before, and not lifted in between.
          if (now.flown === 0 && before.flown === 0 && now.stood >= before.stood) expect(Math.hypot(now.x - before.x, now.y - before.y), `${on}`).toBeLessThan(1e-6);
          before = now;
        }
      }
    }
  });

  it('are never far from the body that they carry', () => {
    for (const [steps, gait, is] of [[hunterSteps, HUNTER_GAIT, hunterIs], [preySteps, PREY_GAIT, preyIs]] as const) {
      for (const on of MOMENTS) {
        const { x, y, heading } = is(on);
        for (const foot of gait.feet) {
          const { x: a, y: b } = steps.foot(foot, on);
          const home = [x + foot.ahead * Math.cos(heading) - foot.aside * Math.sin(heading), y + foot.ahead * Math.sin(heading) + foot.aside * Math.cos(heading)] as const;
          expect(Math.hypot(a - home[0], b - home[1]), `${on}`).toBeLessThan(2.7);
        }
      }
    }
  });

  it('are none for who stands still', () => {
    const still = new Steps(() => ({ x: 3, y: 4, heading: 1 }), HUNTER_GAIT, 10);
    expect(still.gone(1)).toBe(0);
    for (const foot of HUNTER_GAIT.feet) expect(still.landings(foot)).toEqual([]);
  });
});

describe('The fight', () => {
  it('has nobody jump about, and nobody walk through anybody', () => {
    let before = [hunterIs(0), preyIs(0)] as const;
    for (const on of MOMENTS) {
      const now = [hunterIs(on), preyIs(on)] as const;
      now.forEach(({ x, y, heading }, i) => {
        // Not even a Tyrannosaurus does more than ten metres in a second.
        expect(Math.hypot(x - before[i]!.x, y - before[i]!.y) / (FIGHT_LASTS / 1000), `${on}`).toBeLessThan(10);
        expect(Math.abs(heading - before[i]!.heading)).toBeLessThan(0.2);
      });
      expect(Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y), `${on}`).toBeGreaterThan(4);
      before = now;
    }
  });

  it('has the bite land on the frill, and is over before the view leaves', () => {
    const nearest = Math.min(...MOMENTS.map((on) => Math.hypot(...hunterFace(on).map((value, i) => value - preyFace(on)[i]!))));
    expect(nearest).toBeLessThan(3);
    expect(fightAt(0.9)).toBe(1);
    expect(fightAt(0)).toBe(0);
  });

  it('is seen from places that go over into each other', () => {
    for (const spot of [hunterFace, preyFace, betweenThem, flyerAt]) {
      let before = spot(0);
      for (const on of MOMENTS) {
        const now = spot(on);
        expect(now[2]).toBeGreaterThan(0);
        expect(Math.hypot(...now.map((value, i) => value - before[i]!)), `${spot.name} ${on}`).toBeLessThan(1.6);
        before = now;
      }
    }
  });

  it('has flying reptiles that stay above the ground unless they stand on it', () => {
    for (let i = 0; i < FLYERS; i++) {
      for (const on of MOMENTS) {
        const { z, folded } = flyerIs(i, on);
        if (folded < 0.5) expect(z, `${i} ${on}`).toBeGreaterThan(1);
      }
    }
  });
});

describe('Bodies made of numbers', () => {
  it('are closed, coloured and held by bones that they have', () => {
    for (const [name, body] of Object.entries(BODIES)) {
      const bones = bonesOf(body);
      const pieces = sculptBody(body, 5);
      expect(pieces.length, name).toBeGreaterThan(0);
      for (const { places, normals, colours, bones: held, weights } of pieces) {
        expect(places.length, name).toBeGreaterThan(90);
        expect(places.every(Number.isFinite) && normals.every(Number.isFinite), name).toBe(true);
        // For people, they are by how much the tone of their skin is lighter or darker: palms are lighter.
        const most = name in PEOPLE ? 2 : 1;
        expect(colours.every((value) => value >= 0 && value <= most), name).toBe(true);
        expect(Math.max(...held), name).toBeLessThan(bones.length);
        for (let i = 0; i < weights.length; i += 4) expect(weights[i]! + weights[i + 1]! + weights[i + 2]! + weights[i + 3]!).toBeCloseTo(1, 4);
      }
    }
  });
});

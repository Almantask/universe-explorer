import { TODAY, YEAR } from '@universe/layers';
import { describe, expect, it } from 'vitest';
import { ageOf, busyAt, CLEAR, FIRST, glowOf, History, quasarsAt, shareOf, starsAt } from './history';
import { edgeSideAt } from './historyPanel';

const BILLION = 1e9 * YEAR;

describe('The slider', () => {
  it('goes from the first moments to today, in three parts', () => {
    for (const [share, age] of [[0, FIRST], [0.25, CLEAR], [0.5, BILLION], [1, TODAY]] as const) {
      expect(ageOf(share) / age).toBeCloseTo(1, 9);
      expect(shareOf(age)).toBeCloseTo(share, 9);
    }
    // The second half is even.
    expect(ageOf(0.75) / BILLION).toBeCloseTo((1 + TODAY / BILLION) / 2, 6);
    for (let share = 0; share <= 1; share += 0.013) expect(shareOf(ageOf(share))).toBeCloseTo(share, 9);
  });
});

describe('The light', () => {
  it('goes from white to orange to red, and then nobody could see it', () => {
    const [hot, clear, later, dark] = [20_000, 2970, 2000, 1000].map((kelvin) => glowOf(kelvin)) as [ReturnType<typeof glowOf>, ReturnType<typeof glowOf>, ReturnType<typeof glowOf>, ReturnType<typeof glowOf>];
    expect(hot.b).toBeGreaterThan(hot.r);
    expect(clear.r).toBeGreaterThan(1.5 * clear.b);
    expect(later.r).toBeGreaterThan(5 * later.b);
    expect(later.r).toBeLessThan(0.5 * clear.r);
    expect(dark.r).toBeLessThan(0.002);
  });
});

describe('Quasars', () => {
  it('were brightest two to three billion years after the Big Bang', () => {
    expect(quasarsAt(TODAY)).toBeCloseTo(1, 9);
    let best = 0.1;
    for (let age = 0.1; age < 13.7; age += 0.1) if (quasarsAt(age * BILLION) > quasarsAt(best * BILLION)) best = age;
    expect(best).toBeGreaterThan(1.2);
    expect(best).toBeLessThan(3);
    expect(quasarsAt(best * BILLION)).toBeGreaterThan(15);
    // So today no galaxy flares up that does not in truth.
    const history = new History();
    history.begin('universe', false, TODAY);
    expect(history.galaxies.feeding).toBe(0);
    expect(history.galaxies.quasars).toBe(1);
  });
});

describe('Three histories', () => {
  it('have clocks of their own, of the same universe', () => {
    const history = new History();
    history.begin('system', false, 0);
    history.advance(5, true);
    expect(history.shows('system')).toBe(1);
    expect(history.shows('galaxy')).toBe(0);
    expect((TODAY - history.cosmicAge) / BILLION).toBeCloseTo(4.567, 2);
    history.begin('galaxy', false, 3 * BILLION);
    // The view has to go there first.
    expect(history.shown).toBe(0);
    expect(history.cosmicAge / BILLION).toBeCloseTo(3, 6);
    history.growing = true;
    expect(history.galaxies.size).toBe(1);
    history.begin('universe', false, 3 * BILLION);
    expect(history.galaxies.size).toBeLessThan(0.4);
  });
});

describe('Stars', () => {
  it('formed fastest 3.5 billion years after the Big Bang', () => {
    let best = 0;
    for (let age = 0.1; age < 13.7; age += 0.1) if (busyAt(age * BILLION) > busyAt(best * BILLION)) best = age;
    expect(best).toBeGreaterThan(3);
    expect(best).toBeLessThan(4);
    expect(starsAt(0)).toBe(0);
    expect(starsAt(TODAY)).toBe(1);
    // A quarter of today's stars were there before that busiest time was over, and half of them before the universe was 7 billion years old.
    expect(starsAt(3.5 * BILLION)).toBeGreaterThan(0.2);
    expect(starsAt(3.5 * BILLION)).toBeLessThan(0.35);
    expect(starsAt(0.28 * BILLION)).toBeLessThan(0.002);
  });
});

describe('The history of the universe', () => {
  it('starts once the view has arrived, unless nobody wants that', () => {
    const history = new History();
    history.begin('universe', true);
    expect(history.advance(1, false)).toBe(false);
    expect(history.direction).toBe(0);
    for (let i = 0; i < 20; i++) history.advance(0.1, true);
    expect(history.shown).toBe(1);
    expect(history.direction).toBe(1);
    history.begin('universe', false);
    for (let i = 0; i < 20; i++) history.advance(0.1, true);
    expect(history.direction).toBe(0);
    expect(history.age).toBe(FIRST);
  });

  it('runs both ways, stops at both ends, and begins again from there', () => {
    const history = new History();
    history.begin('universe', false);
    history.length = 90;
    history.run(1);
    for (let i = 0; i < 901; i++) history.advance(0.1, true);
    expect(history.age).toBe(TODAY);
    expect(history.direction).toBe(0);
    history.run(-1);
    history.length = 30;
    for (let i = 0; i < 150; i++) history.advance(0.1, true);
    expect(history.share).toBeCloseTo(0.5, 6);
    for (let i = 0; i < 151; i++) history.advance(0.1, true);
    expect(history.age).toBe(FIRST);
    expect(history.direction).toBe(0);
    history.run(-1);
    expect(history.share).toBe(1);
  });

  it('can run faster for a while, at any pace and in both directions, and resets when closed', () => {
    const [usual, fast] = [new History(), new History()];
    for (const history of [usual, fast]) {
      history.begin('universe', false);
      history.shown = 1;
      history.run(1);
    }
    fast.boost = 2;
    for (let i = 0; i < 40; i++) {
      usual.advance(0.5, true);
      fast.advance(0.25, true);
    }
    expect(fast.share).toBeCloseTo(usual.share, 6);

    fast.length = 90;
    fast.share = 0.5;
    fast.run(-1);
    fast.advance(9, true);
    expect(fast.share).toBeCloseTo(0.3, 6);

    fast.end();
    expect(fast.boost).toBe(1);
  });

  it('knows which edge of the view is held, on a phone and on a wide screen', () => {
    expect(edgeSideAt(40, { left: 0, right: 320, width: 320 })).toBe('left');
    expect(edgeSideAt(160, { left: 0, right: 320, width: 320 })).toBeNull();
    expect(edgeSideAt(280, { left: 0, right: 320, width: 320 })).toBe('right');
    expect(edgeSideAt(100, { left: 0, right: 1280, width: 1280 })).toBe('left');
    expect(edgeSideAt(640, { left: 0, right: 1280, width: 1280 })).toBeNull();
    expect(edgeSideAt(1200, { left: 0, right: 1280, width: 1280 })).toBe('right');
  });

  it('looks the same whichever way one gets to a moment', () => {
    const [before, after] = [new History(), new History()];
    before.begin('universe', false);
    after.begin('universe', false, TODAY);
    before.age = after.age = 5 * BILLION;
    expect(before.moment).toEqual(after.moment);
  });

  it('only shows how space grows if somebody wants that', () => {
    const history = new History();
    history.begin('universe', false, 5 * BILLION);
    expect(history.moment.size).toBe(1);
    history.growing = true;
    expect(history.moment.size).toBeCloseTo(0.44, 1);
  });
});

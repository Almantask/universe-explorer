import { describe, expect, it } from 'vitest';
import { Clock, SPEEDS } from './clock';
import { FIRST_MOMENT, LAST_MOMENT } from './place';

const start = new Date('2027-01-01T00:00Z');

describe('the clock', () => {
  it('stands still until somebody lets it run', () => {
    const clock = new Clock(start);
    expect(clock.advance(10)).toBe(false);
    expect(clock.date).toEqual(start);
    expect(clock.direction).toBe(0);
    clock.toggle();
    expect(clock.description).toBe('10 minutes a second');
    expect(clock.advance(0.5)).toBe(true);
    expect(clock.date.getTime() - start.getTime()).toBe(300_000);
  });

  it('runs either way at each of the speeds, and keeps both when it stops', () => {
    const clock = new Clock(start);
    clock.run(-1);
    clock.speed = 1;
    expect(clock.description).toBe('1 minute a second, backwards');
    clock.advance(1);
    expect(clock.date.getTime() - start.getTime()).toBe(-60_000);
    clock.toggle();
    expect(clock.description).toBe('Paused');
    expect(clock.advance(1)).toBe(false);
    clock.toggle();
    expect([clock.direction, clock.speed]).toEqual([-1, 1]);
    clock.run(1);
    clock.speed = 100;
    expect(clock.description).toBe(SPEEDS.at(-1)![0]);
    expect(clock.pace).toBe(SPEEDS.at(-1)![1]);
  });

  it('is only shown again once a second has gone by, without losing any time', () => {
    const clock = new Clock(start);
    clock.speed = 0;
    clock.run(1);
    expect(clock.description).toBe('Real time');
    let shown = 0;
    for (let i = 0; i < 600; i++) if (clock.advance(1 / 60)) shown++;
    expect(shown).toBeGreaterThanOrEqual(9);
    expect(shown).toBeLessThanOrEqual(10);
    expect(clock.date.getTime() - start.getTime()).toBeGreaterThan(8900);
  });

  it('stops at the ends of what is known about the planets', () => {
    const clock = new Clock(new Date(LAST_MOMENT - 1000));
    clock.run(1);
    clock.advance(1);
    expect(clock.date.getTime()).toBe(LAST_MOMENT);
    expect(clock.running).toBe(false);
    clock.date = new Date('1500-01-01');
    expect(clock.date.getTime()).toBe(FIRST_MOMENT);
  });
});

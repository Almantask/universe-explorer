import { describe, expect, it } from 'vitest';
import { clockText, dateText, dayAround, daysOn, forInput, fromInput, loadZones, momentOf, wallTime, zoneAt, zoneText } from './localTime';
import { speak } from './language';

const VILNIUS = 'Europe/Vilnius';

describe('local time', () => {
  it('knows the time zones of places once they are loaded', async () => {
    expect(zoneAt({ latitude: 54.68, longitude: 25.29 })).toBeNull();
    await loadZones();
    expect(zoneAt({ latitude: 54.68, longitude: 25.29 })).toBe(VILNIUS);
    expect(zoneAt({ latitude: 40.75, longitude: -73.99 })).toBe('America/New_York');
    expect(zoneAt({ latitude: 27.7, longitude: 85.32 })).toMatch(/Kath?mandu/);
    // Somewhere on the ocean.
    expect(zoneAt({ latitude: 0, longitude: -30 })).toBe('Etc/GMT+2');
  });

  it('turns moments into what the clocks show, and back', () => {
    const date = new Date('2027-06-01T10:00Z');
    expect(wallTime(VILNIUS, date)).toEqual({ year: 2027, month: 6, day: 1, hour: 13, minute: 0 });
    expect(clockText(wallTime('Asia/Kolkata', date))).toBe('15:30');
    // Midnight is not 24 o'clock.
    expect(clockText(wallTime(VILNIUS, new Date('2027-05-31T21:00Z')))).toBe('00:00');
    for (const zone of [VILNIUS, 'America/New_York', 'Asia/Kolkata', 'Pacific/Auckland', 'UTC']) {
      for (const time of ['2027-06-01T10:00Z', '2027-12-31T23:59Z', '2027-03-28T00:59Z', '2027-03-28T01:00Z', '1900-01-01T12:00Z']) {
        // Long ago, clocks differed by seconds too.
        expect(Math.abs(momentOf(zone, wallTime(zone, new Date(time))).getTime() - new Date(time).getTime()), `${zone} ${time}`).toBeLessThan(60_000);
      }
    }
  });

  it('gives an hour that the clocks skip in spring a moment too', () => {
    // On 28 March 2027 it goes from 02:59 to 04:00.
    expect(clockText(wallTime(VILNIUS, momentOf(VILNIUS, { year: 2027, month: 3, day: 28, hour: 3, minute: 30 })))).toMatch(/^0[24]:30$/);
  });

  it('knows how long a day is', () => {
    const hours = (time: string) => {
      const { start, end } = dayAround(VILNIUS, new Date(time));
      return (end.getTime() - start.getTime()) / 3_600_000;
    };
    expect(hours('2027-06-01T10:00Z')).toBe(24);
    expect(hours('2027-03-28T10:00Z')).toBe(23);
    expect(hours('2027-10-31T10:00Z')).toBe(25);
    expect(dayAround(VILNIUS, new Date('2027-05-31T21:30Z')).start.toISOString()).toBe('2027-05-31T21:00:00.000Z');
  });

  it('goes to the same time on another day, also when the clocks change in between', () => {
    expect(daysOn(VILNIUS, new Date('2027-03-27T10:00:07Z'), 1).toISOString()).toBe('2027-03-28T09:00:07.000Z');
    expect(daysOn(VILNIUS, new Date('2027-01-01T10:00Z'), -1).toISOString()).toBe('2026-12-31T10:00:00.000Z');
  });

  it('reads and writes what a box for dates holds', () => {
    expect(forInput({ year: 1850, month: 3, day: 4, hour: 5, minute: 6 })).toBe('1850-03-04T05:06');
    expect(fromInput('2030-01-05T18:30')).toEqual({ year: 2030, month: 1, day: 5, hour: 18, minute: 30 });
    expect(fromInput('2030-01-05T18:30:15')).toMatchObject({ minute: 30 });
    expect(fromInput('')).toBeNull();
  });

  it('writes dates in both languages', async () => {
    const date = new Date('2027-06-01T10:00Z');
    expect(dateText(VILNIUS, date)).toBe('1 June 2027');
    expect(zoneText(VILNIUS, date)).toBe('Eastern European Summer Time');
    await speak('lt');
    expect(dateText(VILNIUS, date)).toBe('2027 m. birželio 1 d.');
    expect(zoneText(VILNIUS, date)).toBe('Rytų Europos vasaros laikas');
    await speak('en');
  });
});

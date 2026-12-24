import { AU, KILOMETRE, LIGHT_YEAR } from '@universe/engine';
import { expect, it } from 'vitest';
import { scaleBar } from './scaleBar';

it('shows a round length that fits, at every scale', () => {
  for (let log = -10; log < 27; log += 0.013) {
    const perMetre = 100 / 10 ** log;
    const { pixels, text } = scaleBar(perMetre, 110);
    expect(text, `10^${log}`).toMatch(/^(0\.0?)?[125]0{0,2}(,000)?( (m|b)illion)? (nm|µm|mm|m|km|AU|light-years)$/);
    expect(pixels).toBeLessThanOrEqual(110 * (1 + 1e-9));
    // The steps are 1, 2, 5 and 10, and a new unit can start at 1 when the old one would still fit 5 or 6.
    expect(pixels, `${text} at 10^${log}`).toBeGreaterThan(110 / 2.6 / 2.6);
    // The length of the bar is what the words say.
    const { number, size, unit } = /^(?<number>[\d.,]+)( (?<size>million|billion))? (?<unit>.+)$/.exec(text)!.groups!;
    const times = size === 'million' ? 1e6 : size === 'billion' ? 1e9 : 1;
    const metres = Number(number!.replace(',', '')) * times * { nm: 1e-9, 'µm': 1e-6, mm: 1e-3, m: 1, km: KILOMETRE, AU, 'light-years': LIGHT_YEAR }[unit!]!;
    expect(pixels / perMetre / metres).toBeCloseTo(1, 9);
  }
});

import { TODAY, YEAR } from '@universe/layers';

/** Seconds after the Big Bang at which the slider begins. Of what was before, nobody knows. */
export const FIRST = 1e-12;
/** When the fog cleared, and when the first billion years were over. The slider changes its scale at both. */
export const CLEAR = 370_000 * YEAR;
const EARLY = 1e9 * YEAR;
/** Shares of the slider at which it does. */
const CLEAR_AT = 0.25;
const EARLY_AT = 0.5;

/** The age of the universe in seconds for a share of the slider: in equal factors up to a billion years, and evenly from there. */
export function ageOf(share: number): number {
  if (share >= 1) return TODAY;
  if (share >= EARLY_AT) return EARLY + ((TODAY - EARLY) * (share - EARLY_AT)) / (1 - EARLY_AT);
  if (share >= CLEAR_AT) return CLEAR * (EARLY / CLEAR) ** ((share - CLEAR_AT) / (EARLY_AT - CLEAR_AT));
  return FIRST * (CLEAR / FIRST) ** (Math.max(0, share) / CLEAR_AT);
}

export function shareOf(age: number): number {
  if (age >= TODAY) return 1;
  if (age >= EARLY) return EARLY_AT + ((1 - EARLY_AT) * (age - EARLY)) / (TODAY - EARLY);
  if (age >= CLEAR) return CLEAR_AT + ((EARLY_AT - CLEAR_AT) * Math.log(age / CLEAR)) / Math.log(EARLY / CLEAR);
  return Math.max(0, (CLEAR_AT * Math.log(age / FIRST)) / Math.log(CLEAR / FIRST));
}

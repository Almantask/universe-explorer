/*
 * How old, how large and how hot the universe was at each moment, in the one that Planck
 * measured (2018). The first hours come from a table, because kinds of particles vanished
 * one after the other then, each time leaving a little more heat for the rest.
 */

export const YEAR = 31_557_600;
/** Degrees above absolute zero, today. */
const WARMTH = 2.7255;
/** Seconds it would take to double at today's speed. */
const HUBBLE_TIME = (977.792221 / 67.66) * 1e9 * YEAR;
/** What there is today, as shares of all energy: matter without neutrinos, light, and what makes the universe grow faster. */
const MATTER = 0.30966;
const LIGHT = 5.402015e-5;
const DARK_ENERGY = 0.6888463;
/** One kind of neutrino as a share of light while it had no weight to speak of. One of the three kinds has some today. */
const NEUTRINO = (0.22710731766 * 3.046) / 3;
const NEUTRINO_WEIGHT = 357.9;
/** Megaparsecs to the edge of what can be seen today, with space as large as today. */
export const EDGE = 14_187;

/** Degrees, seconds and how many kinds of particles share the heat: Husdal 2016, https://doi.org/10.3390/galaxies4040078, table A1. */
const FIRST_HOURS = [
  [1.16e16, 2.32e-13, 106.7], [5.8e15, 9.3e-13, 106.56], [2.32e15, 5.83e-12, 105.61], [1.16e15, 2.36e-11, 102.85], [5.8e14, 9.73e-11, 96.53], [2.32e14, 6.4e-10, 88.14],
  [1.16e14, 2.58e-9, 86.13], [5.8e13, 1.04e-8, 85.37], [2.32e13, 6.61e-8, 81.8], [1.16e13, 2.75e-7, 75.5], [5.8e12, 1.15e-6, 68.55], [2.32e12, 7.61e-6, 61.99], [1.74e12, 1.36e-5, 61.25],
  [1.74e12, 2.08e-5, 24.77], [1.62e12, 2.51e-5, 22.59], [1.51e12, 3.04e-5, 20.86], [1.16e12, 5.66e-5, 17.55], [5.8e11, 2.51e-4, 14.32], [2.32e11, 1.78e-3, 11.25], [1.16e11, 7.32e-3, 10.76],
  [5.8e10, 2.93e-2, 10.74], [2.32e10, 0.18, 10.7], [1.16e10, 0.74, 10.56], [5.8e9, 3.11, 10.03], [2.32e9, 23.9, 7.55], [1.16e9, 122, 4.78], [5.8e8, 524, 3.93], [2.32e8, 3270, 3.91], [1.16e8, 1.31e4, 3.91],
] as const;
const KINDS_LEFT = 3.91;

/** Logarithms of age in seconds, size (1 today) and degrees. */
const ages: number[] = [];
const sizes: number[] = [];
const heats: number[] = [];
const add = (age: number, size: number, kelvin: number) => {
  ages.push(Math.log(age));
  sizes.push(Math.log(size));
  heats.push(Math.log(kelvin));
};
for (const [kelvin, age, kinds] of FIRST_HOURS) add(age, (WARMTH / kelvin) * Math.cbrt(KINDS_LEFT / kinds), kelvin);

/** How fast it grows for its size, in units of today's speed. */
export function expansion(size: number): number {
  const heavy = (1 + (0.3173 * NEUTRINO_WEIGHT * size) ** 1.83) ** (1 / 1.83);
  return Math.sqrt(MATTER / size ** 3 + (LIGHT * (1 + NEUTRINO * (2 + heavy))) / size ** 4 + DARK_ENERGY);
}

const PARTS = 4000;
{
  let age = FIRST_HOURS.at(-1)![1] as number;
  const from = sizes.at(-1)!;
  const part = -from / PARTS;
  const slow = (log: number) => HUBBLE_TIME / expansion(Math.exp(log));
  for (let i = 1; i <= PARTS; i++) {
    const end = from + part * i;
    age += (part / 6) * (slow(end - part) + 4 * slow(end - part / 2) + slow(end));
    add(age, Math.exp(end), WARMTH / Math.exp(end));
  }
}

/** Seconds from the Big Bang until today. */
export const TODAY = Math.exp(ages.at(-1)!);

function between(value: number, from: readonly number[], to: readonly number[]): number {
  let low = 0;
  let high = from.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (from[middle]! <= value) low = middle;
    else high = middle;
  }
  return to[low]! + ((to[high]! - to[low]!) * (value - from[low]!)) / (from[high]! - from[low]!);
}

/** How large the universe was at an age in seconds: 1 today, and half of that when everything was half as far apart. */
export const sizeAt = (age: number): number => (age >= TODAY ? 1 : Math.exp(between(Math.log(age), ages, sizes)));
export const ageAt = (size: number): number => (size >= 1 ? TODAY : Math.exp(between(Math.log(size), sizes, ages)));
export const kelvinAt = (age: number): number => (age >= TODAY ? WARMTH : Math.exp(between(Math.log(age), ages, heats)));

/** The matter that lumps together, neutrinos included. The recording was made with this, see pipeline/cosmic_web.py. */
const LUMPING = 0.3111;
const speed = (size: number) => Math.sqrt(LUMPING / size ** 3 + 1 - LUMPING);
const GROWTH_PARTS = 1000;
/** For sizes from 0 to 1. */
const growths: number[] = [0];
{
  let sum = 0;
  const pull = (size: number) => (size === 0 ? 0 : (size * speed(size)) ** -3);
  for (let i = 1; i <= GROWTH_PARTS; i++) {
    const [start, middle, end] = [i - 1, i - 0.5, i].map((step) => step / GROWTH_PARTS) as [number, number, number];
    sum += (pull(start) + 4 * pull(middle) + pull(end)) / 6 / GROWTH_PARTS;
    growths.push(sum * speed(end));
  }
  for (let i = 0; i <= GROWTH_PARTS; i++) growths[i]! /= growths[GROWTH_PARTS]! || 1;
}

/** How far lumps of matter had grown when the universe had a size: 0 at first, and 1 today. */
export function growthAt(size: number): number {
  const at = Math.min(1, Math.max(0, size)) * GROWTH_PARTS;
  const low = Math.min(GROWTH_PARTS - 1, Math.floor(at));
  return growths[low]! + (growths[low + 1]! - growths[low]!) * (at - low);
}

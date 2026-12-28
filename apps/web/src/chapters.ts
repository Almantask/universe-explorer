import { YEAR } from '@universe/layers';
import type { Truth } from './details';
import { CLEAR, FIRST } from './history';

/** What happened in a stretch of time. It lasts until the next one. */
export interface Chapter {
  /** Seconds since the Big Bang. */
  from: number;
  title: string;
  text: string;
  /** What of it is real, and what is not. */
  truth: Truth;
  note: string;
}

const MILLION = 1e6 * YEAR;
const BILLION = 1e9 * YEAR;

const FOG = {
  truth: 'partly',
  note: 'The age, the heat, the width and the colour are worked out from the universe that Planck measured. The ripples are made up, about as wide as they were but drawn far stronger.',
} as const;
const DARK = {
  truth: 'partly',
  note: 'Within 740 million light-years of us, gravity was made to form the clusters that are really there. Farther out, the matter is made up. Nobody can see it, so its colours are made up too.',
} as const;
const LIGHTS = {
  truth: 'partly',
  note: 'Each dot of light is a real galaxy. How matter moved is worked out near us and made up farther out. When each galaxy lit up is made up, but the number of them follows what was measured.',
} as const;

export const CHAPTERS: readonly Chapter[] = [
  { from: FIRST, title: 'Too hot for anything', text: 'Quarks, electrons and light fly about, far too hot to hold together. There is no middle and no edge: it was like this everywhere. What came before, nobody knows.', ...FOG },
  { from: 2e-5, title: 'Protons and neutrons', text: 'It has cooled enough for quarks to hold together, three by three. That makes protons and neutrons, of which all atoms are built.', ...FOG },
  { from: 10, title: 'The first nuclei', text: 'Protons and neutrons join, mostly to form helium. After twenty minutes it is too cool for that. A quarter of all ordinary matter has been helium ever since.', ...FOG },
  { from: 1200, title: 'Glowing fog', text: 'Light cannot go far, because it keeps hitting electrons. Sound runs through the fog and leaves ripples, from which everything later grows.', ...FOG },
  { from: CLEAR, title: 'It becomes clear', text: 'Electrons and nuclei have joined to form atoms, and nothing stops the light any more. It still arrives here today, as the oldest light there is.', ...FOG },
  { from: 3 * MILLION, title: 'The dark ages', text: 'The glow is now too red for eyes, and there are no stars yet. Slowly, matter gathers wherever there was a little more of it.', ...DARK },
  { from: 200 * MILLION, title: 'The first lights', text: 'Gas falls together and lights up as stars. The earliest galaxy found so far shone 280 million years after the Big Bang.', ...LIGHTS },
  { from: BILLION, title: 'A web takes shape', text: 'Matter flows out of the empty places into threads, and along those into knots. Galaxies light up where it is thickest.', ...LIGHTS },
  { from: 2.5 * BILLION, title: 'The busiest time', text: 'Never before or since did so many stars form: about nine times as many each year as today. So galaxies are bright and blue.', ...LIGHTS },
  { from: 5 * BILLION, title: 'Clusters gather', text: 'Galaxies stream along the threads and fall into clusters. Around us, those of Virgo, Coma and Perseus come together.', ...LIGHTS },
  { from: 7.6 * BILLION, title: 'Space grows faster again', text: 'Until now, gravity slowed the growth of space. From here on it speeds up, and nobody knows why. The web still grows, but more and more slowly.', ...LIGHTS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one galaxy among all these, a cloud of gas falls together and becomes the Sun. What is left over becomes the Earth and the other planets.', ...LIGHTS },
  { from: 13.5 * BILLION, title: 'Today', text: 'Every galaxy is where it has been measured. Close this to go on from here, down to the street you live in.', ...LIGHTS },
];

/** Which chapter an age is in. */
export const chapterAt = (age: number): number => Math.max(0, CHAPTERS.findLastIndex(({ from }) => from <= age * (1 + 1e-9)));

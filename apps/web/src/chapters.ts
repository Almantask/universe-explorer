import { FIRST_SOLIDS, YEAR } from '@universe/layers';
import type { Truth } from './details';
import { CLEAR, FIRST } from './timeline';

/** What happened in a stretch of time. It lasts until the next one. */
export interface Chapter {
  /** Seconds since its story began. */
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
  note: 'Within 740 million light-years of us, gravity was made to form the clusters that are really there. All matter farther out is made up, and so are lumps smaller than 25 million light-years. Nobody can see it, so its colours are made up too.',
} as const;
const LIGHTS = {
  truth: 'partly',
  note: 'Each dot of light is a real galaxy. How matter moved is worked out near us, but made up farther out and for small lumps. When each galaxy lit up is made up, but the number of them follows what was measured.',
} as const;

const BUBBLES = {
  truth: 'partly',
  note: 'Where the gas cleared first is worked out from how matter was spread, and when from what Planck measured. Nobody has seen it yet. Its colours are made up.',
} as const;
const FLARES = {
  truth: 'partly',
  note: 'Each dot of light is a real galaxy. How many shone, and how brightly quasars did, follows what was measured. Which ones, when, and for how long is made up.',
} as const;

export const CHAPTERS: readonly Chapter[] = [
  { from: FIRST, title: 'Too hot for anything', text: 'Quarks, electrons and light fly about, far too hot to hold together. There is no middle and no edge: it was like this everywhere. What came before, nobody knows.', ...FOG },
  { from: 2e-5, title: 'Protons and neutrons', text: 'It has cooled enough for quarks to hold together, three by three. That makes protons and neutrons, of which all atoms are built.', ...FOG },
  { from: 10, title: 'The first nuclei', text: 'Protons and neutrons join, mostly to form helium. After twenty minutes it is too cool for that. A quarter of all ordinary matter has been helium ever since.', ...FOG },
  { from: 1200, title: 'Glowing fog', text: 'Light cannot go far, because it keeps hitting electrons. Sound runs through the fog and leaves ripples, from which everything later grows.', ...FOG },
  { from: CLEAR, title: 'It becomes clear', text: 'Electrons and nuclei have joined to form atoms, and nothing stops the light any more. It still arrives here today, as the oldest light there is.', ...FOG },
  { from: 3 * MILLION, title: 'The dark ages', text: 'The glow is now too red for eyes, and there are no stars yet. Slowly, matter gathers wherever there was a little more of it.', ...DARK },
  { from: 200 * MILLION, title: 'The first lights', text: 'Gas falls together and lights up as stars. The earliest galaxy found so far shone 280 million years after the Big Bang.', ...LIGHTS },
  { from: 480 * MILLION, title: 'The gas clears', text: 'Light from the first galaxies tears the atoms between them apart again. Clear bubbles grow around them, until all have joined after about 900 million years.', ...BUBBLES },
  { from: BILLION, title: 'A web takes shape', text: 'Matter flows out of the empty places into threads, and along those into knots. Galaxies light up where it is thickest.', ...LIGHTS },
  { from: 2.5 * BILLION, title: 'The busiest time', text: 'Never before or since did so many stars form: about nine times as many each year as today. Black holes in the middle of galaxies feed as well, and flare up as quasars.', ...FLARES },
  { from: 5 * BILLION, title: 'Clusters gather', text: 'Galaxies stream along the threads and fall into clusters. Around us, those of Virgo, Coma and Perseus come together.', ...LIGHTS },
  { from: 7.6 * BILLION, title: 'Space grows faster again', text: 'Until now, gravity slowed the growth of space. From here on it speeds up, and nobody knows why. The web still grows, but more and more slowly.', ...LIGHTS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one galaxy among all these, a cloud of gas falls together and becomes the Sun. What is left over becomes the Earth and the other planets.', ...LIGHTS },
  { from: 13.5 * BILLION, title: 'Today', text: 'Every galaxy is where it has been measured. Close this to go on from here, down to the street you live in.', ...LIGHTS },
];

const GATHERS = {
  truth: 'illustration',
  note: 'How our galaxy came together is an illustration. When it happened was measured from the ages of its stars. The paths and shapes of what joined it are made up.',
} as const;
const TURNS = {
  truth: 'illustration',
  note: 'The dots end up where the page shows them today, and go round as fast as measured. When each lit up is made up, and so is how the arms looked back then.',
} as const;

/** How the Milky Way came to be. */
export const GALAXY_CHAPTERS: readonly Chapter[] = [
  { from: 200 * MILLION, title: 'Gas gathers', text: 'Matter that nobody can see has drawn together, and gas falls into it from all sides. In the middle, the first stars of what will be our galaxy light up.', ...GATHERS },
  { from: 500 * MILLION, title: 'Small galaxies join', text: 'It does not grow alone. Small galaxies nearby fall in one after another, and their stars are scattered all around.', ...GATHERS },
  { from: 800 * MILLION, title: 'A thick disc', text: 'Gas that falls in keeps turning and settles into a disc. It is thick, small and unruly, with new stars in clumps. The oldest stars of our disc are 13 billion years old.', ...GATHERS },
  { from: 2.1 * BILLION, title: 'The great merger', text: 'A galaxy a quarter as heavy as ours falls in: Gaia-Enceladus. It is torn apart 11 billion years ago. Its gas makes many new stars, and its own stars still fly around us.', ...GATHERS },
  { from: 3.6 * BILLION, title: 'It calms down', text: 'No other large galaxy has joined since. Gas keeps falling in, farther and farther out, and the disc grows from the inside outwards.', ...GATHERS },
  { from: 5 * BILLION, title: 'A bar in the middle', text: 'The stars in the middle line up into a long bar, about 8 billion years ago. Around it a thin, calm disc forms, the one that we live in.', ...TURNS },
  { from: 7.5 * BILLION, title: 'Sagittarius comes by', text: 'A dwarf galaxy dives through the disc, 5.7 billion years ago. More stars form than usual, perhaps because of it. It has come back several times, and loses a trail of stars on its way.', ...TURNS },
  { from: 9.2 * BILLION, title: 'The Sun is born', text: 'In one of countless clouds, 4.57 billion years ago. Since then, the Sun has gone round the middle of the galaxy about twenty times.', ...TURNS },
  { from: 11 * BILLION, title: 'Arms come and go', text: 'Arms are where gas is crowded and new, blue stars light up. Stars pass through them. More of them than usual formed 1.9 and 1 billion years ago.', ...TURNS },
  { from: 12.7 * BILLION, title: 'A new neighbour', text: 'The Large Magellanic Cloud arrives, probably for the first time. It is about a tenth as heavy as our galaxy, and will join it one day.', ...TURNS },
  { from: 13.6 * BILLION, title: 'Today', text: 'A disc of some hundred billion stars with a bar and arms. Close this to go on from here, down to the street you live in.', ...TURNS },
];

const CLOUD = {
  truth: 'illustration',
  note: 'This is an illustration. How clouds like this fall together is known from others that do so now. The stars behind are those of today.',
} as const;
const DISC = {
  truth: 'illustration',
  note: 'This is an illustration. The times are measured from meteorites. The planets are drawn far too large, and go round far slower than they would at this pace. The stars behind are those of today.',
} as const;
const WORLDS = {
  truth: 'illustration',
  note: 'This is an illustration. Nobody knows which small worlds there were, or their paths. The planets end up where they are today. They are drawn far too large, and go round far slower than they would at this pace.',
} as const;

/** How the Sun and its planets came to be. */
export const SYSTEM_CHAPTERS: readonly Chapter[] = [
  { from: 0, title: 'A cloud falls together', text: 'A cold, dark cloud of gas and dust in the Milky Way, hundreds of times as wide as the path of Neptune will be. It has become too heavy to hold itself up, and falls in on itself.', ...CLOUD },
  { from: 70_000 * YEAR, title: 'A star in the dust', text: 'In the middle, it gets hot: the Sun begins to glow. What falls in keeps turning, ever faster, and spreads into a disc. Two jets of gas shoot out along its axis.', ...CLOUD },
  { from: FIRST_SOLIDS, title: 'The first grains', text: 'Near the young Sun, it is so hot that rock is gas. Where that cools, the first solid grains form. Some have come down to us in meteorites: they are 4,567 million years old.', ...DISC },
  { from: 500_000 * YEAR, title: 'Dust becomes rock', text: 'Grains stick together to form pebbles, and swarms of those fall together into rocks many kilometres across. Farther out, where it is cold, there is ice as well.', ...DISC },
  { from: 1.1 * MILLION, title: 'Jupiter gets ahead', text: 'Within a million years, its core is as heavy as 20 Earths. It clears a gap in the disc, which keeps what is inside apart from what is outside. Meteorites still show that.', ...DISC },
  { from: 3.6 * MILLION, title: 'The gas is gone', text: 'Jupiter and Saturn have wrapped themselves in thick layers of gas, just in time: after about 4 million years, light and wind from the Sun have blown the rest away.', ...DISC },
  { from: 8 * MILLION, title: 'The giants move', text: 'The large planets pull at each other until their paths shift. Neptune moves far out and scatters the icy worlds there. It was within the first 100 million years, but nobody knows when.', ...WORLDS },
  { from: 25 * MILLION, title: 'Worlds collide', text: 'Near the Sun, dozens of small worlds have formed, as large as the Moon or Mars. They cross paths and crash together. Mars got its size early and was left out. The Earth is still growing.', ...WORLDS },
  { from: 65 * MILLION, title: 'The Moon', text: 'A world about as large as Mars hits the Earth. From what is thrown up, the Moon forms. That was between 50 and 150 million years after the beginning.', ...WORLDS },
  { from: 163 * MILLION, title: 'Oceans', text: 'The Earth has cooled down, and it rains. A tiny crystal from Australia, 4.4 billion years old, seems to have formed where there was water.', ...WORLDS },
  { from: 300 * MILLION, title: 'A long calm', text: 'What was left over has hit something, or is far away. The planets keep to their paths, and the Sun slowly gets brighter: by almost half until today.', ...WORLDS },
  { from: 4.45 * BILLION, title: 'Today', text: 'Eight planets, and belts of what was never used. Each planet is where it is right now. Close this to go on from here, down to the street you live in.', ...WORLDS },
];

/** Which chapter an age is in. */
export const chapterAt = (age: number, chapters: readonly Chapter[] = CHAPTERS): number => Math.max(0, chapters.findLastIndex(({ from }) => from <= age * (1 + 1e-9)));

import { DINOSAURS_ENDED, EARTH_BEGAN, EARTH_ZERO, FALL_BEGAN, MOON_CAME, SYSTEM_TODAY, TODAY, YEAR } from '@universe/layers';
import { CHAPTERS, EARTH_CHAPTERS, GALAXY_CHAPTERS, SYSTEM_CHAPTERS, type Chapter } from './chapters';
import { SHOTS } from './storyShots';
import { planOf, type Shot, type Stay } from './shots';
import { ageOf, shareOf } from './timeline';

/** What can be told from its beginning until today: of everything, of our galaxy, of the Sun and its planets, or of the Earth. */
export const STORY_NAMES = ['universe', 'galaxy', 'system', 'earth'] as const;
export type StoryName = (typeof STORY_NAMES)[number];
/** The frame in which each happens. */
export const STORY_FRAMES: Readonly<Record<StoryName, string>> = { universe: 'universe', galaxy: 'galaxy', system: 'system', earth: 'planet' };

const MILLION = 1e6 * YEAR;
const BILLION = 1e9 * YEAR;

export interface Story {
  name: StoryName;
  /** Seconds after the Big Bang at which its own clock starts. */
  zero: number;
  /** The first moment and the last one, in seconds on its own clock. */
  first: number;
  last: number;
  ageOf(share: number): number;
  shareOf(age: number): number;
  chapters: readonly Chapter[];
  /** What stands below the slider, and at which age. */
  marks: readonly (readonly [age: number, text: string])[];
  /** The colours of the slider, and the age at which each belongs. Without them, the stylesheet has some. */
  colours?: readonly (readonly [age: number, colour: string])[];
  /** Whether its moments are told by how long ago they were, rather than by its age. */
  ago?: boolean;
  /** What its age counts from. */
  since: string;
  sinceToday: string;
  /** What to read out for the slider. */
  told: string;
  /** How near one can get, as a log distance in metres. What is shown is no finer. */
  nearest: number;
  /** From which side all of it is best seen, and from how far away, for shares of the slider. That is for when time goes by too fast for anything else. */
  whole: Omit<Shot, 'log'>;
  away: readonly (readonly [share: number, logDistance: number])[];
  /** Where the view goes to when, to what matters most. */
  plan: readonly Stay[];
}

/** A slider in stretches, each even or in equal factors. */
function inStretches(stretches: readonly (readonly [share: number, age: number, even?: 'even'])[]): Pick<Story, 'ageOf' | 'shareOf' | 'first' | 'last'> {
  const first = stretches[0]![1];
  const last = stretches.at(-1)![1];
  const find = (is: (stretch: (typeof stretches)[number]) => boolean) => {
    const i = Math.max(1, stretches.findIndex((stretch, i) => i > 0 && is(stretch)));
    return [stretches[i - 1]!, stretches[i]!] as const;
  };
  return {
    first,
    last,
    ageOf(share) {
      if (share <= 0) return first;
      if (share >= 1) return last;
      const [[from, low], [to, high, even]] = find(([end]) => share <= end);
      const part = (share - from) / (to - from);
      return even ? low + (high - low) * part : low * (high / low) ** part;
    },
    shareOf(age) {
      if (age <= first) return 0;
      if (age >= last) return 1;
      const [[from, low], [to, high, even]] = find(([, end]) => age <= end);
      return from + (to - from) * (even ? (age - low) / (high - low) : Math.log(age / low) / Math.log(high / low));
    },
  };
}

const galaxy = inStretches([[0, 0.2 * BILLION], [0.12, BILLION, 'even'], [1, TODAY, 'even']]);
const system = inStretches([[0, 0], [0.2, 0.4 * MILLION, 'even'], [0.86, 300 * MILLION], [1, SYSTEM_TODAY, 'even']]);
/** Where on the slider the Earth was so many million years ago. It lingers where much happened. */
const EARTH_STRETCHES = [
  [0, EARTH_BEGAN], [0.0469, MOON_CAME + 1.5], [0.061, MOON_CAME], [0.1876, 4478], [0.2176, 4300], [0.2439, 3480], [0.2701, 3200], [0.2964, 2655], [0.3227, 2460], [0.3489, 2210], [0.3752, 1800], [0.4015, 1300], [0.4277, 720],
  [0.454, 634.5], [0.4803, 539], [0.5103, 470], [0.5365, 375.5], [0.5666, 374.4], [0.5703, 335], [0.5966, 252.3], [0.6228, 195], [0.6491, 150.5], [0.6857, 149], [0.6894, 120], [0.7157, 68.2], [0.7532, 66.9],
  [0.7588, DINOSAURS_ENDED + 0.05], [0.8057, DINOSAURS_ENDED - 0.6], [0.8123, 63], [0.8404, 34.3], [0.8686, 24], [0.8977, 2.7], [0.9085, 0.6], [0.925, 0.3005], [0.958, 0.2995], [0.962, 0.115], [0.986, 0.0117], [1, 0],
] as const;
const earth = inStretches(EARTH_STRETCHES.map(([share, ago]) => [share, (EARTH_BEGAN - ago) * MILLION, 'even']));
const earthAgo = (million: number) => (EARTH_BEGAN - million) * MILLION;
/** Molten rock, a green sea, ice, land and sea as we know them, fire, darkness, an evening in Africa, and ice again. */
const EARTH_COLOURS: readonly (readonly [million: number, colour: string])[] = [
  [EARTH_BEGAN, '#ff7a2a'], [MOON_CAME + 0.5, '#a8300c'], [MOON_CAME - 1.5, '#ffc36a'], [4486.6, '#d9541c'], [4479.4, '#8c2a10'], [4433, '#d9d4ce'], [4300, '#1f4f86'], [3440, '#1f4f86'], [3044, '#1c5a52'], [2733, '#1c5a52'],
  [2599, '#c98236'], [2516, '#c98236'], [2389, '#dfeaf0'], [2034, '#2a5f8f'], [803, '#2a5f8f'], [708, '#e8f2f8'], [647, '#e8f2f8'], [594, '#2a6aa0'], [380, '#4f9a52'], [75, '#6aa84f'],
  [DINOSAURS_ENDED, '#ff9a4a'], [DINOSAURS_ENDED - 0.15, '#3a2a22'], [DINOSAURS_ENDED - 0.4, '#3a2a22'], [63, '#5aa05a'], [10, '#b9d6e6'], [0.6, '#b9d6e6'], [0.3004, '#d99a55'], [0.2996, '#b0673a'], [0.115, '#dfeaf0'], [0.02, '#dfeaf0'], [0, '#4b9ad8'],
];

/** The view of the whole universe is always from as far away. */
const FAR = 25.1;

const TOLD: Readonly<Record<StoryName, Omit<Story, 'plan'>>> = {
  universe: {
    name: 'universe',
    zero: 0,
    first: ageOf(0),
    last: TODAY,
    ageOf,
    shareOf,
    chapters: CHAPTERS,
    marks: [[0, 'Big Bang'], [370_000 * YEAR, '370,000 years'], [BILLION, '1 billion'], [5 * BILLION, '5'], [10 * BILLION, '10'], [TODAY, 'today']],
    since: 'after the Big Bang',
    sinceToday: 'after the Big Bang: today',
    told: '{0} after the Big Bang',
    nearest: 23.5,
    whole: { of: 'middle', from: [-64.2, 24.1] },
    away: [[0, FAR]],
  },
  galaxy: {
    name: 'galaxy',
    zero: 0,
    ...galaxy,
    chapters: GALAXY_CHAPTERS,
    marks: [[galaxy.first, '200 million years'], [3 * BILLION, '3 billion'], [6 * BILLION, '6'], [9 * BILLION, '9'], [12 * BILLION, '12'], [TODAY, 'today']],
    since: 'after the Big Bang',
    sinceToday: 'after the Big Bang: today',
    told: '{0} after the Big Bang',
    nearest: 20.6,
    whole: { of: 'middle', from: [-140.2, 41.9] },
    away: [[0, 22.05], [0.12, 21.9], [0.24, 21.55], [0.42, 21.35], [0.53, 21.6], [0.6, 21.6], [0.7, 21.25], [0.86, 21.25], [0.94, 21.5], [1, 21.3]],
  },
  system: {
    name: 'system',
    zero: FALL_BEGAN,
    ...system,
    chapters: SYSTEM_CHAPTERS,
    marks: [[0, 'cloud'], [MILLION, '1 million years'], [10 * MILLION, '10'], [100 * MILLION, '100'], [SYSTEM_TODAY, 'today']],
    since: 'after the cloud began to fall together',
    sinceToday: 'after the cloud began to fall together: today',
    told: '{0} after the cloud began to fall together',
    nearest: 11.3,
    whole: { of: 'middle', from: [-66.9, 27.3] },
    away: [[0, 15.5], [0.08, 15.35], [0.17, 13.95], [0.3, 13.5], [0.44, 13.2], [0.5, 13.25], [0.575, 13.3], [0.63, 12.05], [0.78, 12.0], [0.86, 12.15], [1, 13.15]],
  },
  earth: {
    name: 'earth',
    zero: EARTH_ZERO,
    ...earth,
    chapters: EARTH_CHAPTERS,
    marks: [[0, '4.54 billion'], [earthAgo(2500), '2.5 billion'], [earthAgo(541), '541 million'], [earthAgo(252), '252'], [earthAgo(66), '66'], [earthAgo(0), 'today']],
    colours: EARTH_COLOURS.map(([million, colour]) => [earthAgo(million), colour]),
    ago: true,
    since: '',
    sinceToday: '',
    told: '{0} ago',
    nearest: 7.0,
    whole: { of: 'middle', from: [12, 14] },
    away: [[0, 7.42], [0.0328, 7.6], [0.0488, 7.72], [0.0657, 7.6], [0.0938, 7.72], [0.1407, 7.8], [0.1876, 7.5], [0.2176, 7.36], [1, 7.36]],
  },
};

export const STORIES: Readonly<Record<StoryName, Story>> = Object.fromEntries(
  STORY_NAMES.map((name) => {
    const story = TOLD[name];
    return [name, { ...story, plan: planOf(story.chapters.map(({ from }) => story.shareOf(from)), story.chapters.map(({ title }) => SHOTS[name][title]!)) }];
  }),
) as unknown as Record<StoryName, Story>;

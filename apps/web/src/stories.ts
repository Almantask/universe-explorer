import { DINOSAURS_ENDED, EARTH_BEGAN, EARTH_ZERO, FALL_BEGAN, MOON_CAME, SYSTEM_TODAY, TODAY, YEAR } from '@universe/layers';
import { CHAPTERS, EARTH_CHAPTERS, GALAXY_CHAPTERS, SYSTEM_CHAPTERS, type Chapter } from './chapters';
import { ageOf, shareOf } from './timeline';

/** What can be told from its beginning until today: of everything, of our galaxy, of the Sun and its planets, or of the Earth. */
export const STORY_NAMES = ['universe', 'galaxy', 'system', 'earth'] as const;
export type StoryName = (typeof STORY_NAMES)[number];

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
  /** Whether its moments are told by how long ago they were, rather than by its age. */
  ago?: boolean;
  /** What its age counts from. */
  since: string;
  sinceToday: string;
  /** What to read out for the slider. */
  told: string;
  /** How near one can get, as a log distance in metres. What is shown is no finer. */
  nearest: number;
  /** From how far away it is best seen, for shares of the slider. */
  views: readonly (readonly [share: number, logDistance: number])[];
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
  [0, EARTH_BEGAN], [0.05, MOON_CAME + 1.5], [0.065, MOON_CAME], [0.2, 4478], [0.24, 4300], [0.275, 3480], [0.31, 3200], [0.345, 2655], [0.38, 2460], [0.415, 2210], [0.45, 1800], [0.485, 1300], [0.52, 720], [0.555, 634.5], [0.59, 539],
  [0.625, 470], [0.67, 335], [0.71, 252.3], [0.745, 195], [0.78, 120], [0.815, DINOSAURS_ENDED + 0.05], [0.868, DINOSAURS_ENDED - 0.6], [0.875, 63], [0.91, 34.3], [0.945, 2.7], [0.957, 0.45], [1, 0],
] as const;
const earth = inStretches(EARTH_STRETCHES.map(([share, ago]) => [share, (EARTH_BEGAN - ago) * MILLION, 'even']));
const earthAgo = (million: number) => (EARTH_BEGAN - million) * MILLION;

/** The view of the universe is always from as far away. */
const FAR = 25.1;

export const STORIES: Readonly<Record<StoryName, Story>> = {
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
    views: [[0, FAR]],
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
    views: [[0, 22.05], [0.12, 21.9], [0.24, 21.55], [0.42, 21.35], [0.53, 21.6], [0.6, 21.6], [0.7, 21.25], [0.86, 21.25], [0.94, 21.5], [1, 21.3]],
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
    views: [[0, 15.5], [0.08, 15.35], [0.17, 13.95], [0.3, 13.5], [0.44, 13.2], [0.5, 13.25], [0.575, 13.3], [0.63, 12.05], [0.78, 12.0], [0.86, 12.15], [1, 13.15]],
  },
  earth: {
    name: 'earth',
    zero: EARTH_ZERO,
    ...earth,
    chapters: EARTH_CHAPTERS,
    marks: [[0, '4.54 billion'], [earthAgo(2500), '2.5 billion'], [earthAgo(541), '541 million'], [earthAgo(252), '252'], [earthAgo(66), '66'], [earthAgo(0), 'today']],
    ago: true,
    since: '',
    sinceToday: '',
    told: '{0} ago',
    nearest: 7.0,
    views: [[0, 7.42], [0.035, 7.6], [0.052, 7.72], [0.07, 7.6], [0.1, 7.72], [0.15, 7.8], [0.2, 7.5], [0.24, 7.36], [0.78, 7.36], [0.812, 7.24], [0.865, 7.24], [0.9, 7.36], [1, 7.36]],
  },
};

/** From how far away a moment of a story is best seen, as a log distance in metres. */
export function viewAt({ views }: Story, share: number): number {
  const next = views.findIndex(([at]) => at >= share);
  if (next < 0) return views.at(-1)![1];
  if (next === 0) return views[0]![1];
  const [[from, low], [to, high]] = [views[next - 1]!, views[next]!];
  const part = (share - from) / (to - from);
  return low + (high - low) * part * part * (3 - 2 * part);
}

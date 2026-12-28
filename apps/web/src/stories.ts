import { FALL_BEGAN, SYSTEM_TODAY, TODAY, YEAR } from '@universe/layers';
import { CHAPTERS, GALAXY_CHAPTERS, SYSTEM_CHAPTERS, type Chapter } from './chapters';
import { ageOf, shareOf } from './timeline';

/** What can be told from its beginning until today: of everything, of our galaxy, or of the Sun and its planets. */
export const STORY_NAMES = ['universe', 'galaxy', 'system'] as const;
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

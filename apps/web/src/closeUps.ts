import { aboveTheFire, atTheBurrow, betweenThem, burntForest, childFace, crawlerAt, fernShoot, flyerAt, homeFrom, hunterFace, hunterHead, inTheAsh, makerHands, PEAK, preyFace, quartzGrain, roundTheFire, shellAt, smallFace, TOP_SLAB, topAt, trilobiteAt, waderBody, waderFace, waderFin, WALL_OUT, watcherHead } from '@universe/layers';
import type { Of } from './shots';

/*
 * Close-ups of the ancient Earth: pieces of ground with what lived there, which the view falls down to through clouds.
 * What they look like is only fetched and made once this history is open.
 */

/** Metres to the east, to the north, and up. */
export type Spot = readonly [east: number, north: number, up: number];

export interface CloseUp {
  /** The steps of the history that it belongs to, by their titles. */
  steps: readonly string[];
  /** Where on the ancient Earth it is: one of the places that are known on its maps. */
  place: string;
  /** Metres from its middle between which the clouds open, and how far one sees. */
  opens: readonly [from: number, to: number];
  far: number;
  /** How many metres above the water whoever looks has their eyes at least, if not as high as those of a child. */
  eyes?: number;
  /** Metres from the camera to the nearest thing that is still drawn, if it gets very close to something. */
  near?: number;
  /** What to look at. Some of it moves: from 0 to 1 in the first step, on to 2 in the next, and so on. */
  spots: Readonly<Record<string, Spot | ((on: number) => Spot)>>;
}

export const CLOSE_UPS = {
  sea: {
    steps: ['The sea fills with animals'],
    place: 'North America',
    // The surface of this sea is at 30 metres, and its floor at about 4.
    opens: [1400, 350],
    far: 4e4,
    spots: { light: [0, 2, 9], garden: [0, 0, 4], trilobite: trilobiteAt, meeting: [-0.5, -0.7, 4.4], hunter: hunterHead },
  },
  ashore: {
    steps: ['Out of the water'],
    place: 'North America',
    opens: [2200, 700],
    far: 1e5,
    // The one that it is about is no higher than a hand is long.
    eyes: 0.05,
    spots: { lagoon: [-1.5, -3.5, 0.6], body: waderBody, face: waderFace, fin: waderFin, crawler: crawlerAt, wide: [-1, 1.5, 1] },
  },
  giants: {
    steps: ['Giants'],
    place: 'North America',
    opens: [3500, 1100],
    far: 1e5,
    spots: { herd: [-3, 1, 5], young: [1.8, -1.2, 2.1], head: [8.8, 0.3, 11.9] },
  },
  fight: {
    steps: ['The last great hunter'],
    place: 'North America',
    opens: [3500, 1100],
    far: 1e5,
    spots: { flyer: flyerAt, prey: preyFace, hunter: hunterFace, both: betweenThem },
  },
  dust: {
    steps: ['Under the dust'],
    place: 'North America',
    opens: [3500, 1100],
    far: 1e5,
    // Down there, a grain of sand is as large as a house.
    eyes: 0.0003,
    near: 5e-5,
    spots: { forest: burntForest, burrow: atTheBurrow, face: smallFace, ash: inTheAsh, quartz: quartzGrain, fern: fernShoot },
  },
  hearth: {
    steps: ['People like us'],
    place: 'Africa',
    opens: [3500, 1100],
    far: 1e5,
    spots: { home: homeFrom, watcher: watcherHead, hands: makerHands, fire: roundTheFire, face: childFace, stars: aboveTheFire },
  },
  mountains: {
    steps: ['India meets Asia', 'The Himalayas rise'],
    place: 'India',
    opens: [70_000, 40_000],
    far: 4e5,
    spots: {
      sea: [3000, 3500, 0],
      folds: (on) => [0, 1000 * shellAt(on).y - 600, 420 * shellAt(on).z],
      shell: (on) => [-WALL_OUT, 1000 * shellAt(on).y, 1000 * shellAt(on).z],
      ridges: [2500, 500, 500],
      sheets: [2500, -3500, 900],
      range: (on) => [2500, -1000, 420 * topAt(on)],
      valley: (on) => [3300, 1300, 760 * topAt(on)],
      slab: (on) => [1000 * PEAK[0] + TOP_SLAB.at[0], 1000 * PEAK[1] + TOP_SLAB.at[1], 1000 * topAt(on) + TOP_SLAB.at[2]],
      top: (on) => [1000 * PEAK[0], 1000 * PEAK[1] - 900, 1000 * topAt(on) - 900],
    },
  },
} as const satisfies Record<string, CloseUp>;
export type CloseUpName = keyof typeof CLOSE_UPS;

/** Which close-up something to look at is in, and where, or null if it is in none. They are written as in `giants/herd`. */
export function spotOf(of: Of): { name: CloseUpName; spot: Spot | ((on: number) => Spot) } | null {
  if (typeof of !== 'string') return null;
  const [name, spot] = of.split('/') as [CloseUpName, string | undefined];
  const at = spot ? (CLOSE_UPS[name] as CloseUp | undefined)?.spots[spot] : undefined;
  return at ? { name, spot: at } : null;
}

/** How low one may go in it, in metres above the water. */
export const eyesIn = (name: CloseUpName): number => (CLOSE_UPS[name] as CloseUp).eyes ?? 1.2;

/** How near the camera things in it may be, in metres. */
export const nearIn = (name: CloseUpName): number => (CLOSE_UPS[name] as CloseUp).near ?? 0.05;

/** Where such a spot is, `on` being how far its close-up has got. */
export const placeOfSpot = (spot: Spot | ((on: number) => Spot), on: number): Spot => (typeof spot === 'function' ? spot(on) : spot);

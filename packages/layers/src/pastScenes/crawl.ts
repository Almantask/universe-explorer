import { mix, rough, smooth, track } from './chance';
import { Steps, type Gait, type Way } from './gait';
import type { Land } from './land';

/** About how many seconds all of it takes when one reads along. */
export const CRAWL_LASTS = 46;
/** How far it is for a share of its step. The view leaves before the step ends. */
export const crawlAt = (share: number): number => Math.min(1, 1.12 * share);

/** The way that it goes: how it is turned so many metres along, and where that is. It leaves the water at about 0, 0. */
const [LONG, FINE, SHORE] = [16, 0.02, 10.4];
const turned = (s: number) => 0.62 + 0.86 * smooth(s, 1.5, 9.5) + 0.2 * Math.sin(0.75 * s + 0.6) * smooth(s, 15, 11) - 0.35 * smooth(s, 11.6, 14.5);
const PATH = (() => {
  const count = Math.round(LONG / FINE);
  const [x, y] = [new Float64Array(count + 1), new Float64Array(count + 1)];
  for (let i = 1; i <= count; i++) {
    const heading = turned((i - 0.5) * FINE);
    x[i] = x[i - 1]! + FINE * Math.cos(heading);
    y[i] = y[i - 1]! + FINE * Math.sin(heading);
  }
  const at = Math.round(SHORE / FINE);
  const [ox, oy] = [x[at]!, y[at]!];
  return { x: x.map((value) => value - ox), y: y.map((value) => value - oy) };
})();
/** The place so many metres along its way. */
export function along(s: number): { x: number; y: number; heading: number } {
  const at = Math.min(LONG - 1e-6, Math.max(0, s)) / FINE;
  const i = Math.floor(at);
  return { x: mix(PATH.x[i]!, PATH.x[i + 1]!, at - i), y: mix(PATH.y[i]!, PATH.y[i + 1]!, at - i), heading: turned(s) };
}

/** How many metres it has gone. It swims, stops where it touches the ground, and then goes push by push. */
const gone = track([[0, 0.4], [0.12, 2.4], [0.26, 5.4], [0.37, 7.45], [0.425, 8.0], [0.5, 8.1], [0.545, 8.5], [0.58, 8.62], [0.63, 9.35], [0.655, 9.45], [0.71, 10.35], [0.735, 10.45], [0.8, 11.5], [0.835, 11.65], [0.9, 12.4], [0.95, 12.6], [1, 12.7]]);
export const goneAt = (on: number): number => gone(on)[0]!;
const WAY: Way = (on) => along(goneAt(on));

const FINS_OF_FOUR: Gait = {
  feet: [{ ahead: 0.52, aside: 0.36, when: 0 }, { ahead: 0.52, aside: -0.36, when: 0.5 }, { ahead: -0.17, aside: 0.25, when: 0.56 }, { ahead: -0.17, aside: -0.25, when: 0.06 }],
  stride: () => 0.44,
  swing: () => 0.4,
  turns: 3,
};
export const waderSteps = new Steps(WAY, FINS_OF_FOUR, CRAWL_LASTS);
export const WADER_GAIT = FINS_OF_FOUR;

const does = track([
  // on, swims, tip, nod, turn, tilt, bite, puffs
  [0, 1, 0, 0, 0.1, 0, 0, 0],
  [0.2, 1, 0, 0, -0.1, 0, 0, 0],
  [0.36, 1, 0.02, 0.05, 0, 0, 0, 0],
  [0.405, 0.5, 0.05, 0.05, 0, 0, 0.02, 0],
  [0.44, 0, 0.13, 0.12, 0.05, 0.03, 0.05, 0.2],
  // It gulps air.
  [0.468, 0, 0.17, 0.26, 0.08, 0.04, 0.3, 0.4],
  [0.492, 0, 0.16, 0.18, 0.05, 0.02, 0.02, 1],
  [0.525, 0, 0.12, 0.08, -0.05, 0, 0.0, 0.8],
  [0.56, 0, 0.2, 0.16, -0.05, 0, 0.03, 0.6],
  [0.6, 0, 0.14, 0.12, 0.1, 0, 0.0, 0.5],
  [0.645, 0, 0.24, 0.2, -0.1, 0, 0.05, 0.6],
  [0.7, 0, 0.16, 0.12, 0.1, 0, 0.02, 0.5],
  [0.74, 0, 0.23, 0.2, -0.05, 0, 0.1, 0.8],
  // It looks about, and sees something small go by.
  [0.8, 0, 0.17, 0.18, 0.25, 0.06, 0.02, 0.6],
  [0.85, 0, 0.22, 0.22, 0.55, 0.16, 0.0, 0.7],
  [0.9, 0, 0.16, 0.14, 0.62, 0.1, 0.06, 0.5],
  [1, 0, 0.2, 0.2, 0.5, 0.12, 0.0, 0.6],
]);

/** Where the water begins, how far north of the middle. It stands at 0. */
const shore = (x: number) => 0.55 * Math.sin(0.5 * x + 0.3) * smooth(Math.abs(x), 0.6, 4) + 9 * (rough(x * 0.045 + 5, 2.7, 3) - 0.5) * smooth(Math.abs(x), 3, 22) + 60 * (rough(x * 0.006 + 9, 7.1, 3) - 0.5) * smooth(Math.abs(x), 30, 200);
export const ASHORE: Land = {
  high(x, y) {
    const d = y - shore(x);
    const lumps = rough(x * 0.35 + 3, y * 0.35, 3) - 0.5;
    if (d < 0) {
      const deep = 0.062 * Math.min(2.4, -d) + 0.13 * Math.min(4, Math.max(0, -d - 2.4)) + 0.05 * Math.max(0, -d - 6.4);
      // Land again across the water, far away.
      const across = smooth(-d, 90, 210) * (2 + 2 * rough(x * 0.01, y * 0.01 + 4, 3));
      return 0.02 * (rough(x * 1.3 + 7, y * 1.3, 2) - 0.5) - Math.min(2.2, deep) * (1 - smooth(-d, 90, 150)) + 0.06 * lumps * smooth(-d, 0.4, 3) + across;
    }
    const wavy = 0.02 * (rough(x * 1.3 + 7, y * 1.3, 2) - 0.5);
    const rise = wavy + 0.052 * Math.min(4, d) + 0.075 * Math.min(8, Math.max(0, d - 4)) + 0.02 * Math.max(0, Math.min(60, d - 12));
    return rise + 0.09 * lumps * smooth(d, 0.8, 5) + 0.5 * (rough(x * 0.06, y * 0.06 + 3, 3) - 0.5) * smooth(d, 6, 24) + 60 * rough(x * 0.0006 + 3, y * 0.0006, 4) ** 2 * smooth(Math.hypot(x, y), 600, 4000);
  },
  green: (x, y) => smooth(rough(x * 0.11 + 11, y * 0.11, 3) + 0.03 * (y - shore(x)), 0.62, 0.86) * smooth(y - shore(x), 4, 9),
};
/** How far a place is from the water: more than 0 on land. */
export const inland = (x: number, y: number): number => y - shore(x);

export interface WaderIs {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** How steep the ground below it is. */
  slope: number;
  swims: number;
  tip: number;
  nod: number;
  turn: number;
  tilt: number;
  bite: number;
  puffs: number;
  wet: number;
}

/** How high its middle is while it swims. Its eyes are just above the water then. */
const FLOATS = -0.2;
export function waderIs(on: number): WaderIs {
  const { x, y, heading } = WAY(on);
  const [swims, tip, nod, turn, tilt, bite, puffs] = does(on) as [number, number, number, number, number, number, number];
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const [front, back] = [ASHORE.high(x + 0.5 * c, y + 0.5 * s), ASHORE.high(x - 0.5 * c, y - 0.5 * s)];
  const ground = (front + back) / 2 + 0.03;
  // It floats until the ground is higher than that.
  const over = ground - FLOATS;
  const z = FLOATS + (over + Math.hypot(over, 0.05)) / 2 + 0.02 * tip;
  return { x, y, z, heading, slope: Math.atan(front - back) * smooth(over, -0.1, 0.05), swims, tip, nod, turn, tilt, bite, puffs, wet: 1 - 0.45 * smooth(on, 0.6, 1) };
}

/** Where something is that lies so far ahead of its middle, to its left and up. */
const beside = ({ x, y, z, heading }: WaderIs, ahead: number, left: number, up: number): readonly [number, number, number] => [x + ahead * Math.cos(heading) - left * Math.sin(heading), y + ahead * Math.sin(heading) + left * Math.cos(heading), z + up];

export function waderBody(share: number): readonly [number, number, number] {
  return beside(waderIs(crawlAt(share)), 0.1, 0, 0.12);
}
export function waderFace(share: number): readonly [number, number, number] {
  const is = waderIs(crawlAt(share));
  return beside(is, 0.92, 0.1 * is.turn, 0.16 + 0.5 * is.tip + 0.2 * is.nod);
}
export function waderFin(share: number): readonly [number, number, number] {
  return beside(waderIs(crawlAt(share)), 0.6, -0.2, 0.09);
}
/** What it looks at in the end: a millipede on a log. Its way is told in metres along the log. */
export const LOG = { from: [-3.4, 3.35], to: [0.15, 4.35], thick: 0.15 } as const;
export const crawlerOn = (on: number): number => 1.75 + 0.95 * on;
/** How thick the log is there. */
export const logThick = (s: number): number => LOG.thick * (1.08 - 0.0735 * (s + 0.5));
/** The middle of the log, so many metres along it. */
export function logAt(s: number): readonly [number, number, number] {
  const { from, to } = LOG;
  const t = s / Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [mix(from[0], to[0], t), mix(from[1], to[1], t), ASHORE.high(mix(from[0], to[0], 0.4), mix(from[1], to[1], 0.4)) + 0.07 + 0.03 * t + 0.02 * Math.sin(3 * t)];
}
export function crawlerAt(share: number): readonly [number, number, number] {
  const [x, y, z] = logAt(crawlerOn(crawlAt(share)) - 0.06);
  return [x, y - 0.03, z + LOG.thick + 0.01];
}

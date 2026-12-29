import { mix, rough, smooth } from './chance';
import type { Land } from './land';

/*
 * What happens in the sea of half a billion years ago, and where, for a share `on` of the way through the step. It is
 * only numbers here, so that the view can follow it before anything of the scene has been made.
 */

/** Metres from what the scene counts from up to the surface of the sea. */
export const SURFACE = 30;

/** The floor of a warm shallow sea: a slope of mud that rises to a reef in the north, and falls off into the deep in the south. */
export const FLOOR: Land = {
  high(x, y) {
    const edge = y + 13 + 5 * (rough(x * 0.05, 0.3, 2) - 0.5) + 0.06 * x;
    const slope = 3.7 + 0.085 * Math.max(-13, Math.min(60, y)) + 0.012 * x;
    const falls = 30 * smooth(-edge, -1.5, 26) ** 1.4;
    const swells = 1.1 * (rough(x * 0.07, y * 0.07, 3) - 0.5) + 0.24 * (rough(x * 0.45, y * 0.45, 3) - 0.5);
    return slope - falls + swells + 0.007 * ripple(x, y);
  },
  green: (x, y) => smooth(rough(x * 0.21 + 5, y * 0.21, 3), 0.42, 0.66),
};
/** Small waves that the water has left in the mud. */
const ripple = (x: number, y: number) => {
  const bent = 0.35 * Math.sin(x * 2.1 + 0.7 * y) + 0.5 * Math.sin(0.9 * y - 0.6 * x);
  return Math.sin(23 * (0.94 * x + 0.34 * y) + 2.2 * bent) * smooth(rough(x * 0.31 + 11, y * 0.31, 2), 0.36, 0.6);
};

/** A way that something has crawled: from where, facing where, how much it bends for each metre, and how wide it is. */
export interface Trail {
  from: readonly [x: number, y: number];
  heading: number;
  bends: number;
  wide: number;
}
export const TRAILS = 6;

/** Where something is after so many metres on its trail, and which way it faces. */
export function onTrail({ from: [x, y], heading, bends }: Trail, gone: number): { x: number; y: number; heading: number } {
  const turned = bends * gone;
  // Where it hardly bends, a straight line is the same.
  const [ahead, aside] = Math.abs(turned) < 1e-5 ? [gone, 0] : [Math.sin(turned) / bends, (1 - Math.cos(turned)) / bends];
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  return { x: x + ahead * c - aside * s, y: y + ahead * s + aside * c, heading: heading + turned };
}

/** Where nothing grows, so that the view and whoever crawls get through: from, to, and how wide. */
export type Lane = readonly [x: number, y: number, toX: number, toY: number, wide: number];
export const offLane = (x: number, y: number, [ax, ay, bx, by, wide]: Lane): number => {
  const [dx, dy] = [bx - ax, by - ay];
  const share = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - share * dx, y - ay - share * dy) - wide;
};


type Place = readonly [x: number, y: number, z: number];
/** Goes smoothly through places at their times, and stays at the first and the last. */
function wayOf(keys: readonly (readonly [on: number, x: number, y: number, z: number])[]): (on: number) => Place {
  const lean = (i: number, axis: number) => {
    const [a, b] = [keys[Math.max(0, i - 1)]!, keys[Math.min(keys.length - 1, i + 1)]!];
    return (b[axis]! - a[axis]!) / (b[0] - a[0]);
  };
  return (on) => {
    const i = Math.min(keys.length - 2, Math.max(0, keys.findLastIndex(([at]) => at <= on)));
    const [a, b] = [keys[i]!, keys[i + 1]!];
    const long = b[0] - a[0];
    const t = Math.min(1, Math.max(0, (on - a[0]) / long));
    const [h, k] = [t * t * (3 - 2 * t), t * (1 - t)];
    return [1, 2, 3].map((axis) => mix(a[axis]!, b[axis]!, h) + long * k * ((1 - t) * lean(i, axis) - t * lean(i + 1, axis))) as unknown as Place;
  };
}

/** The way of the hunter: out of the blue, low over the mud between the sponges, and up to a shoal. */
const hunterWay = wayOf([[0.3, -13, -17, 12], [0.52, -8.4, -10.2, 8.4], [0.62, -4.2, -5.0, 5.9], [0.68, -1.75, -1.95, 4.85], [0.73, -0.45, -0.55, 4.42], [0.78, 0.8, -0.65, 4.5], [0.84, 2.05, -1.25, 5.0], [0.9, 2.7, -2.5, 5.75], [0.94, 2.45, -3.35, 6.2], [1, 1.4, -4.4, 6.6]]);
/** Metres from its brow to the end of its trunk. */
export const HUNTER = 0.55;
/** When it has the smallest of the shoal between its arms. */
export const CATCHES = 0.93;

export interface Hunting {
  at: Place;
  heading: number;
  climbs: number;
  leans: number;
}
export function hunterAt(on: number): Hunting {
  const step = 0.004;
  const [at, before, after] = [hunterWay(on), hunterWay(on - step), hunterWay(on + step)];
  const facing = (a: Place, b: Place) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const [dx, dy, dz] = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
  if (Math.hypot(dx, dy) < 1e-9) return { at, heading: 0.9, climbs: 0, leans: 0 };
  const [from, to] = [facing(hunterWay(on - 0.03), hunterWay(on - 0.012)), facing(hunterWay(on + 0.012), hunterWay(on + 0.03))];
  const turns = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return { at, heading: Math.atan2(dy, dx), climbs: Math.max(-0.6, Math.min(0.6, Math.atan2(dz, Math.hypot(dx, dy)))), leans: Math.max(-0.7, Math.min(0.7, 1.1 * turns)) };
}
/** Between its eyes, which is what one looks at. */
/** The view leaves before the step is over, so all of it goes by a little faster than the step does. */
export const actAt = (on: number): number => 1.12 * on;

/** Where its head is, for a share of the step. */
export function hunterHead(share: number): Place {
  const on = actAt(share);
  const { at: [x, y, z], heading, climbs } = hunterAt(on);
  const ahead = 0.42 * HUNTER;
  return [x + ahead * Math.cos(heading) * Math.cos(climbs), y + ahead * Math.sin(heading) * Math.cos(climbs), z + ahead * Math.sin(climbs)];
}

/** A trilobite: its trail, how long it is, how many metres it has gone, and how far it has rolled up or dug in. */
export interface Crawl {
  trail: Trail;
  size: number;
  gone(on: number): number;
  roll(on: number): number;
  dug(on: number): number;
}
const never = () => 0;
/** Goes so many metres, until it takes fright, and goes on when all is quiet again. */
const crawl = (far: number, stops: number, starts = 0.95) => (on: number) => (far * (on - 0.012 * smooth(on, stops - 0.03, stops)) * (on < stops ? 1 : 0)) + (on < stops ? 0 : far * (stops - 0.012) + far * Math.max(0, on - starts) * smooth(on, starts, starts + 0.04));
const fright = (from: number, until = 0.94) => (on: number) => smooth(on, from, from + 0.022) * (1 - smooth(on, until, until + 0.035));
export const CRAWLS: readonly Crawl[] = [
  { trail: { from: [-0.86, -0.42], heading: 0.18, bends: 0.42, wide: 0.045 }, size: 0.14, gone: crawl(1.35, 0.7), roll: fright(0.7), dug: never },
  { trail: { from: [0.95, 0.35], heading: 3.5, bends: -0.35, wide: 0.027 }, size: 0.082, gone: crawl(1.1, 0.705, 0.9), roll: fright(0.71, 0.9), dug: never },
  { trail: { from: [-1.35, 0.75], heading: -0.5, bends: 0.3, wide: 0.031 }, size: 0.094, gone: crawl(1.2, 0.69, 0.99), roll: never, dug: fright(0.69, 0.99) },
  { trail: { from: [0.55, -1.25], heading: 1.9, bends: 0.5, wide: 0.023 }, size: 0.07, gone: crawl(1.0, 0.712, 0.92), roll: fright(0.714, 0.92), dug: never },
  { trail: { from: [1.7, -0.5], heading: 2.4, bends: 0.22, wide: 0.034 }, size: 0.103, gone: crawl(1.25, 0.72, 0.97), roll: never, dug: fright(0.72, 0.97) },
  { trail: { from: [-0.5, 1.35], heading: -1.2, bends: -0.6, wide: 0.02 }, size: 0.06, gone: crawl(0.9, 0.7, 0.93), roll: fright(0.704, 0.93), dug: never },
];
/** Where one of them is. */
export function crawlerAt({ trail, gone }: Crawl, on: number): { x: number; y: number; heading: number } {
  return onTrail(trail, gone(on));
}
/** The one that the view goes down to. */
export function heroAt(share: number): Place {
  const { x, y } = crawlerAt(CRAWLS[0]!, actAt(share));
  return [x, y, FLOOR.high(x, y) + 0.03];
}

/** Where the view and the trilobites go. */
export const LANES: readonly Lane[] = [
  [-0.4, -2.1, 0, -0.4, 0.3], [0.9, 0.7, -0.6, -0.8, 0.3], [-0.6, -0.8, -3.5, -4.2, 0.3],
  ...CRAWLS.flatMap(({ trail, gone }): Lane[] => [0, 1, 2].map((i) => { const [a, b] = [onTrail(trail, (gone(1) * i) / 3 - 0.1), onTrail(trail, (gone(1) * (i + 1)) / 3 + 0.05)]; return [a.x, a.y, b.x, b.y, 0.11]; })),
];

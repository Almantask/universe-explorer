import { hills, mix, smooth } from './chance';

/*
 * How rock has moved, in kilometres: x east, y north and z up, with the sea at 0. Asia is to the north and stays where
 * it is, and India comes from the south. Everything is told backwards: where a piece of rock that is here now once was.
 * So the ground can be cut open anywhere, and the same layers show up on every slope.
 *
 * A moment goes from 0 to 1 while the sea closes and its floor crumples, and on to 2 while sheets of rock ride up over
 * each other. Distances are squeezed: there really were hundreds of kilometres between the two shores.
 */

/** So many kilometres to the east, everything is the same again. */
export const ACROSS = 36;
/** The southern and the northern edge of what wears down. */
export const [SOUTH, NORTH] = [-25, 25] as const;
/** Where Mount Everest will stand. */
export const PEAK = [5.2, 2.4] as const;
/** How high its top is today, which is where the slider takes it. */
export const HIGHEST = 8.849;

/** Where Asia is fixed. Whatever is south of it comes nearer. */
export const FIXED = 23;
/** Where the three great faults come to the surface, the oldest first, and between which moments rock slides along them, and how far. */
export const FAULTS = [
  { at: -4.2, from: 0.72, to: 1.36, far: 7 },
  { at: -10.4, from: 1.16, to: 1.7, far: 5.5 },
  { at: -16.2, from: 1.5, to: 2, far: 4.5 },
] as const;
/** How far below the surface the faults flatten out, and how steep they are at the surface. */
export const [FLAT, STEEP] = [9.5, 0.72];

/** How far everything has got at a moment. */
export interface Motion {
  /** What is left of each kilometre between north and south. */
  short: number;
  /** How high the two sizes of folds are, and how far they lean over to the south for each kilometre up. */
  folds: readonly [number, number];
  lean: number;
  /** How far rock has slid along each fault. */
  slid: readonly [number, number, number];
  /** How much of its height the land has. */
  risen: number;
}

/** A smooth way through some places: moments and values. */
const way = (stops: readonly (readonly [number, number])[], at: number): number => {
  const next = stops.findIndex(([moment]) => moment >= at);
  if (next <= 0) return next === 0 ? stops[0]![1] : stops.at(-1)![1];
  const [[from, low], [to, high]] = [stops[next - 1]!, stops[next]!];
  const slope = (i: number) => {
    if (i <= 0 || i >= stops.length - 1) return 0;
    const [[a, p], [b, q], [c, r]] = [stops[i - 1]!, stops[i]!, stops[i + 1]!];
    const [before, after] = [(q - p) / (b - a), (r - q) / (c - b)];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  const [long, t] = [to - from, (at - from) / (to - from)];
  const [m, n] = [slope(next - 1) * long, slope(next) * long];
  return low * (1 + 2 * t) * (1 - t) ** 2 + m * t * (1 - t) ** 2 + high * t * t * (3 - 2 * t) + n * t * t * (t - 1);
};

export const motionAt = (moment: number): Motion => ({
  short: way([[0, 1], [0.3, 0.8], [0.62, 0.6], [1, 0.5]], moment),
  folds: [way([[0, 0], [0.22, 0.03], [0.6, 0.62], [1.05, 1.35]], moment), way([[0.1, 0], [0.5, 0.1], [1, 0.16]], moment)],
  lean: way([[0.3, 0], [1.05, 0.5]], moment),
  slid: FAULTS.map(({ from, to, far }) => far * smooth(moment, from, to)) as unknown as [number, number, number],
  risen: way([[0.35, 0], [0.62, 0.07], [1, 0.27], [1.3, 0.5], [1.62, 0.82], [1.9, 0.985], [2, 1]], moment),
});

const TURN = (2 * Math.PI) / ACROSS;
/** Folds and faults do not run straight from west to east. */
const bent = (x: number): number => 0.85 * Math.sin(TURN * x + 0.6) + 0.42 * Math.sin(3 * TURN * x + 2.2) + 0.16 * Math.sin(7 * TURN * x + 4);

/** What is the same all along a line from south to north. */
export interface Line {
  /** Kilometres to the west of the top of Mount Everest, the shorter way round. */
  aside: number;
  /** How far south folds and faults run here, and small folds. */
  bend: number;
  ripple: number;
  twist: number;
  /** Folds are higher here and lower there, and so are shores and mountains. */
  plunge: number;
  shore: number;
  swell: number;
}
export const lineAt = (x: number): Line => ({
  aside: ((((x - PEAK[0]) % ACROSS) + 1.5 * ACROSS) % ACROSS) - 0.5 * ACROSS,
  bend: bent(x),
  ripple: 3 * bent(x + 9),
  twist: 0.8 * Math.sin(3 * TURN * x),
  plunge: 1 + 0.24 * Math.sin(2 * TURN * x + 1.1) + 0.14 * Math.sin(5 * TURN * x + 3.4),
  shore: 1.6 * Math.sin(TURN * x + 2) + 0.7 * Math.sin(4 * TURN * x + 1) + 0.35 * Math.sin(9 * TURN * x),
  swell: 0.55 * Math.sin(2 * TURN * x + 5.6),
});

/** How far below where it comes to the surface a fault is, so many kilometres to the north of there. */
export const faultAt = (north: number): number => {
  const ahead = 0.35 * Math.log(1 + Math.exp(Math.min(40, north / 0.35)));
  return -FLAT * (1 - Math.exp((-STEEP * ahead) / FLAT));
};

/** What the land is made of, in kilometres: rows of hills, two steps up at the foot, the range, how much lower it is behind that, and the dome under the highest top: how high, how far south of it, and how wide. */
export const HEIGHTS = { rows: 0.2, foot: [0.7, 1.75], range: 4.7, behind: 4.1, top: 2.7, south: 2.6, wide: 11 } as const;
/** How much of its height the land gets at the very end. */
function height({ aside, bend, swell }: Line, y: number): number {
  const front = y - 0.5 * bend;
  // Hills in rows run along the foot of the mountains.
  const rows = HEIGHTS.rows * Math.sin((2 * Math.PI * (front + swell)) / 3.3) * smooth(front, -16.8, -14.5) * (1 - smooth(front, -8, -5));
  const foot = rows + HEIGHTS.foot[0] * smooth(front, -17.4, -13.5) + HEIGHTS.foot[1] * smooth(front, -11.5, -5.5);
  const range = HEIGHTS.range * smooth(front, -5.2, 0.9);
  const behind = HEIGHTS.behind * smooth(front, 5.2, 15);
  return foot + range - behind + HEIGHTS.top * Math.exp(-(aside ** 2 + (y - PEAK[1] + HEIGHTS.south) ** 2) / HEIGHTS.wide) + swell * smooth(front, -5, 1) * (1 - 0.7 * smooth(front, 5, 14));
}

/** The floor of the sea before anything has moved, and the two shores. */
function floorAt({ shore }: Line, along: number): number {
  const wavy = along + shore;
  const sea = smooth(wavy, -13.5, -4) * (1 - smooth(wavy, 11.5, 18.5));
  return mix(0.16 + 0.13 * smooth(wavy, -14, -24) + 0.5 * smooth(wavy, 17.5, 24), -1.5, sea);
}

export const FOLDS = { long: 13.5, short: 3.7 };
/** The two sizes of folds at a place in the rock before it was squeezed. They are sharper at the top than at the bottom. */
function foldsAt({ bend, ripple, twist, plunge }: Line, along: number, [large, small]: readonly [number, number]): number {
  const strong = smooth(along, -52, -34) * (1 - smooth(along, 13, 22));
  const wave = Math.sin((2 * Math.PI * (along + 2.1 * bend)) / FOLDS.long + 0.9);
  return strong * plunge * (large * (wave + 0.22 * wave * wave) + small * Math.sin((2 * Math.PI * (along + ripple)) / FOLDS.short + twist));
}

/** Where rock that is somewhere now lay before: how far north, and how high above the floor of the sea, which is less than 0. */
export function rockAt(line: Line, y: number, z: number, motion: Motion): { along: number; high: number } {
  let above = true;
  for (let i = FAULTS.length - 1; i >= 0; i--) {
    const north = y - FAULTS[i]!.at - line.bend;
    // What is below a fault has been pushed in under what is above it.
    if (motion.slid[i]! > 0 && z < faultAt(north)) {
      z += faultAt(north - motion.slid[i]!) - faultAt(north);
      y -= motion.slid[i]!;
      if (i === FAULTS.length - 1) above = false;
    }
  }
  if (above) z -= motion.risen * height(line, y);
  y += motion.lean * (z + 3);
  const along = FIXED + (y - FIXED) / motion.short;
  z -= foldsAt(line, along, motion.folds) + floorAt(line, along);
  return { along, high: z };
}

/** How high the ground would be if nothing had ever worn it down. Once folds lean over, it goes through them: up to 3 kilometres of a crest are missing, as if already worn away, and hollows are as full, as if of gravel. */
export function unworn(line: Line, y: number, motion: Motion): number {
  const risen = motion.risen * height(line, y);
  for (let i = FAULTS.length - 1; i >= 0; i--) if (y < FAULTS[i]!.at + line.bend) y -= motion.slid[i]!;
  let high = 0;
  for (let i = 0; i < 4; i++) {
    const along = FIXED + (y + motion.lean * (high + 3) - FIXED) / motion.short;
    high = foldsAt(line, along, motion.folds) + floorAt(line, along);
  }
  return high + risen;
}

/** How far north the ground moves between two moments, in kilometres. */
export function shifted({ bend }: Line, y: number, before: Motion, after: Motion): number {
  let far = ((y - FIXED) * (after.short - before.short)) / after.short;
  FAULTS.forEach(({ at }, i) => {
    if (y < at + bend) far += after.slid[i]! - before.slid[i]!;
  });
  return far;
}

const peakLine = lineAt(PEAK[0]);
/** How much higher the top is in the end than the rock there would be. */
const OVER = HIGHEST - unworn(peakLine, PEAK[1], motionAt(2));
/** How high the top of Mount Everest is at a moment, in kilometres. */
export function topAt(moment: number): number {
  const motion = motionAt(moment);
  return unworn(peakLine, PEAK[1], motion) + OVER * motion.risen;
}

/** A slab with shells just below the top, in metres east, north and up from there, and which way it faces. */
export const TOP_SLAB = { at: [-6.57, -3.25, -7.92], faces: [-0.595, -0.403, 0.696] } as const;

/** One shell in the rock where the ground is cut open, which one can follow on its way up: where it lay in the mud, how far north, and how deep in it. */
const SHELL = { along: -12.2, high: -0.7 } as const;
/** How far the wall stands out there, in metres. */
export const WALL_OUT = 230;
/** Where that shell is at a moment, and which way the layers around it slope, in radians from north up. */
export interface ShellPlace {
  y: number;
  z: number;
  turn: number;
}
let known: { line: Line; stops: { y: number; z: number }[] } | undefined;
export function shellAt(moment: number): ShellPlace {
  const nearer = ({ line }: { line: Line }, from: { y: number; z: number }, motion: Motion, times: number): ShellPlace => {
    let { y, z } = from;
    for (let i = 0; ; i++) {
      const [here, north, up] = [rockAt(line, y, z, motion), rockAt(line, y + 1e-3, z, motion), rockAt(line, y, z + 1e-3, motion)];
      const [ay, az, hy, hz] = [north.along - here.along, up.along - here.along, north.high - here.high, up.high - here.high].map((gap) => 1000 * gap) as [number, number, number, number];
      if (i === times) return { y, z, turn: Math.atan2(-hy, hz) };
      const [off, over, all] = [here.along - SHELL.along, here.high - SHELL.high, ay * hz - az * hy];
      y -= (hz * off - az * over) / all;
      z -= (ay * over - hy * off) / all;
    }
  };
  if (!known) {
    const line = lineAt(0);
    known = { line, stops: [{ y: SHELL.along, z: SHELL.high + floorAt(line, SHELL.along) }] };
    for (let i = 1; i <= 100; i++) known.stops.push(nearer(known, known.stops[i - 1]!, motionAt(i / 100), 12));
  }
  const at = Math.min(99.999, Math.max(0, 100 * moment));
  const [before, after] = [known.stops[Math.floor(at)]!, known.stops[Math.floor(at) + 1]!];
  const part = at - Math.floor(at);
  return nearer(known, { y: mix(before.y, after.y, part), z: mix(before.z, after.z, part) }, motionAt(Math.min(1, Math.max(0, moment))), 5);
}

/** Layers from the top to the bottom: how thick they are, in kilometres, how hard, from 0 to 1, and what they look like. */
export interface Layer {
  thick: number;
  hard: number;
  colour: string;
  /** How much thinner layers in it differ from each other, and how thick those are, in kilometres. */
  bands: number;
  each: number;
}
export const LAYERS: readonly Layer[] = [
  { thick: 0.34, hard: 0.85, colour: '#a69d8c', bands: 0.35, each: 0.045 },
  { thick: 0.16, hard: 0.35, colour: '#b1925f', bands: 0.3, each: 0.03 },
  { thick: 0.3, hard: 0.15, colour: '#4d4b4a', bands: 0.35, each: 0.02 },
  { thick: 0.38, hard: 0.95, colour: '#b3aa99', bands: 0.25, each: 0.07 },
  { thick: 0.2, hard: 0.1, colour: '#7b5747', bands: 0.3, each: 0.024 },
  { thick: 0.34, hard: 0.65, colour: '#9b8468', bands: 0.35, each: 0.05 },
  { thick: 0.26, hard: 0.2, colour: '#62645b', bands: 0.35, each: 0.022 },
  { thick: 0.44, hard: 0.9, colour: '#99938a', bands: 0.3, each: 0.08 },
  { thick: 0.22, hard: 0.15, colour: '#6d574a', bands: 0.3, each: 0.028 },
  { thick: 0.42, hard: 0.7, colour: '#ac9d84', bands: 0.35, each: 0.055 },
  { thick: 0.5, hard: 0.3, colour: '#545154', bands: 0.35, each: 0.03 },
  { thick: 0.6, hard: 0.8, colour: '#847e79', bands: 0.4, each: 0.06 },
  { thick: 0.7, hard: 0.6, colour: '#6b625d', bands: 0.45, each: 0.05 },
  { thick: 9, hard: 0.75, colour: '#7a736f', bands: 0.5, each: 0.07 },
];

/** How hard rock is so far below the floor of the sea, from 0 to 1. Whatever is above it is loose. */
export function hardAt(high: number): number {
  if (high > 0) return 0;
  let top = 0;
  for (const { thick, hard, bands, each } of LAYERS) {
    if (high > top - thick) return Math.min(1, Math.max(0, hard + 1.2 * bands * (hills(high / each, 7.3) - 0.5)));
    top -= thick;
  }
  return 0.75;
}

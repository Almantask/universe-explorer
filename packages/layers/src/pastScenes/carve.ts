import { chance, hills, rough, smooth } from './chance';
import { massifAt } from './massif';
import { blurred, Rivers, type Field } from './rivers';
import { ACROSS, hardAt, HIGHEST, lineAt, motionAt, NORTH, PEAK, rockAt, shifted, SOUTH, unworn } from './rock';

/** The ground at a moment, for each place from west to east, and row by row to the north. */
export interface Ground {
  /** Whether this is the finer picture of the highest mountains. */
  fine: boolean;
  /** Which of the moments it is. */
  i: number;
  /** In metres. Where there is ice, it is on top of that. */
  high: Float32Array;
  /** How far the ground stands above the shadows of others, in metres, up to 200 either way. */
  shade: Float32Array;
  /** From 0 to 255, how much of the sky it sees. */
  open: Uint8Array;
  /** How much water comes by: twice as much is 12 more. */
  flow: Uint8Array;
  /** How thick the ice is, in metres. */
  ice: Float32Array;
}

export interface CarveTask {
  /** Places from west to east, and from south to north, and the same for the finer picture. */
  wide: number;
  deep: number;
  fine: number;
  /** How many moments are wanted, evenly from 0 to 2, and how many steps lead from one to the next. */
  moments: number;
  steps: number;
  /** Where the Sun is at each: how far west, south and up. It has to be more to the west than to the south. */
  sun: readonly (readonly [number, number, number])[];
}

/** What the finer picture shows, in kilometres: from where to the east and to the north, how far both ways, and from which moment on. */
export const WINDOW = { east: 0, north: -4.4, long: 12, from: 0.75 } as const;

/** Pushes the ground up and wears it down, from the first moment to the last. `on` gets each moment as it is done. */
export function carve({ wide, deep, fine, moments, steps, sun }: CarveTask, on: (ground: Ground) => void): void {
  const count = wide * deep;
  const cell = (1000 * ACROSS) / wide;
  const row = (1000 * (NORTH - SOUTH)) / deep;
  const xAt = (i: number) => ((i + 0.5) * ACROSS) / wide;
  const yAt = (j: number) => SOUTH + ((j + 0.5) * (NORTH - SOUTH)) / deep;
  const lines = Array.from({ length: wide }, (_, i) => lineAt(xAt(i)));
  const random = chance(29);

  // The ground that nothing has worn, in larger steps, as it is smooth.
  const [coarseWide, coarseDeep] = [72, 200];
  const coarse = Array.from({ length: coarseWide }, (_, i) => lineAt((i * ACROSS) / coarseWide));
  const unwornAll = (moment: number) => {
    const motion = motionAt(moment);
    const all = new Float32Array(coarseWide * (coarseDeep + 1));
    for (let j = 0, at = 0; j <= coarseDeep; j++) for (let i = 0; i < coarseWide; i++, at++) all[at] = 1000 * unworn(coarse[i]!, SOUTH + (j * (NORTH - SOUTH)) / coarseDeep, motion);
    return all;
  };
  const look = (all: Float32Array, x: number, y: number) => {
    const [u, v] = [(x / ACROSS) * coarseWide, Math.min(coarseDeep - 1e-3, Math.max(0, ((y - SOUTH) / (NORTH - SOUTH)) * coarseDeep))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const [p, q] = [(i + coarseWide) % coarseWide, (i + 1 + coarseWide) % coarseWide];
    return (all[j * coarseWide + p]! * (1 - a) + all[j * coarseWide + q]! * a) * (1 - b) + (all[(j + 1) * coarseWide + p]! * (1 - a) + all[(j + 1) * coarseWide + q]! * a) * b;
  };

  // Rain falls unevenly, which is what bends rivers.
  const all: Field = { wide, deep, cell, row, round: true, rain: new Float32Array(count), eases: Float32Array.from({ length: count }, () => 0.002 + 0.005 * random()) };
  const uneven = new Float32Array(count);
  for (let j = 0, at = 0; j < deep; j++) {
    for (let i = 0; i < wide; i++, at++) {
      const [x, y] = [xAt(i), yAt(j)];
      // The noise has to fit together where the east meets the west.
      const share = i / wide;
      const both = (f: (x: number) => number) => f(x) * (1 - share) + f(x - ACROSS) * share;
      uneven[at] = both((x) => rough(0.36 * x + 40, 0.36 * y + 40, 6)) - 0.5;
      all.rain[at] = cell * row * (0.25 + 1.5 * both((x) => hills(0.8 * x + 90, 0.8 * y + 70))) * (0.35 + 0.65 * (1 - smooth(y, 3, 11))) * (0.8 + 0.4 * random());
    }
  }
  let before = unwornAll(0);
  let high: Float32Array = new Float32Array(count);
  let next: Float32Array = new Float32Array(count);
  const hard = new Float32Array(count);
  for (let j = 0, at = 0; j < deep; j++) for (let i = 0; i < wide; i++, at++) high[at] = look(before, xAt(i), yAt(j)) + 170 * uneven[at]! + 6 * random();
  const rivers = new Rivers(all);

  // The highest mountains again, in smaller steps.
  const small = (1000 * WINDOW.long) / fine;
  const window: Field = { wide: fine, deep: fine, cell: small, row: small, round: false, rain: Float32Array.from({ length: fine * fine }, () => small * small * (0.6 + 0.8 * random())), eases: Float32Array.from({ length: fine * fine }, () => 0.002 + 0.005 * random()) };
  const fineLines = Array.from({ length: fine }, (_, i) => lineAt(WINDOW.east + ((i + 0.5) * WINDOW.long) / fine));
  const northOf = (j: number) => WINDOW.north + ((j + 0.5) * WINDOW.long) / fine;
  const [streams, fineHard] = [new Rivers(window), new Float32Array(fine * fine)];
  let was: Float32Array = new Float32Array(0);
  let near: Float32Array = new Float32Array(0);
  /** The whole as the finer picture shows it. */
  const nearer = (from: Float32Array): Float32Array => {
    const out = new Float32Array(fine * fine);
    for (let j = 0, at = 0; j < fine; j++) {
      const v = ((northOf(j) - SOUTH) / (NORTH - SOUTH)) * deep - 0.5;
      const [b, t] = [Math.floor(v), v - Math.floor(v)];
      for (let i = 0; i < fine; i++, at++) {
        const u = ((WINDOW.east + ((i + 0.5) * WINDOW.long) / fine) / ACROSS) * wide - 0.5;
        const [a, s] = [Math.floor(u), u - Math.floor(u)];
        const [p, q] = [(a + wide) % wide, (a + 1) % wide];
        out[at] = (from[b * wide + p]! * (1 - s) + from[b * wide + q]! * s) * (1 - t) + (from[(b + 1) * wide + p]! * (1 - s) + from[(b + 1) * wide + q]! * s) * t;
      }
    }
    return out;
  };

  /** What is known about the shape of the highest mountains: how much lower than the top each place is. */
  const knownIn = ({ wide, deep, cell, row, round }: Field, east: number, north: number) => {
    const known: { at: number; lower: number; much: number; tip: number }[] = [];
    for (let j = 0; j < deep; j++) {
      for (let i = 0; i < wide; i++) {
        let x = east + ((i + 0.5) * cell) / 1000 - PEAK[0];
        if (round && x > ACROSS / 2) x -= ACROSS;
        const y = north + ((j + 0.5) * row) / 1000 - PEAK[1];
        const much = 1 - smooth(Math.hypot(x, y), 4.4, 7.4);
        if (much === 0) continue;
        // Nature draws no straight lines.
        const [aside, along, up] = [71, 5, 33].map((from, k) => rough(0.8 * x + from, 0.8 * y + from, k < 2 ? 3 : 5) - 0.5) as [number, number, number];
        const off = smooth(Math.hypot(x, y), 0, 1.6);
        known.push({ at: j * wide + i, lower: 1000 * (HIGHEST - massifAt(x + 1.1 * off * aside, y + 1.1 * off * along) - 0.95 * off * up), much, tip: much * Math.exp(-Math.hypot(x, y) / 1.1) });
      }
    }
    return known;
  };
  const peakLine = lineAt(PEAK[0]);
  const over = HIGHEST - unworn(peakLine, PEAK[1], motionAt(2));
  /** Brings the highest mountains into the shape that is known, `far` of the way. The top is as high as it is known to have got. */
  const shape = (ground: Float32Array, known: ReturnType<typeof knownIn>, moment: number, far: number, ends = false) => {
    const motion = motionAt(moment);
    const top = 1000 * (unworn(peakLine, PEAK[1], motion) + over * motion.risen);
    const grown = 0.25 + 0.75 * smooth(moment, 0.7, 1.95);
    for (const { at, lower, much } of known) ground[at]! += (Math.max(ground[at]! - 600, top - grown * lower) - ground[at]!) * far * much;
    if (!ends) return;
    const { at: peak } = known.reduce((best, one) => (one.tip > best.tip ? one : best));
    const gap = top - ground[peak]!;
    for (const { at, tip } of known) ground[at]! += gap * tip;
  };
  const [known, fineKnown] = [knownIn(all, 0, SOUTH), knownIn(window, WINDOW.east, WINDOW.north)];

  const told = (i: number, moment: number) => {
    const line = 6500 - 1500 * smooth(moment, 1.2, 1.95);
    const say = (isFine: boolean, field: Field, water: Rivers, ground: Float32Array, dry: (at: number) => number, light: (surface: Float32Array) => Float32Array) => {
      const surface = moment < 1 ? ground.slice() : water.freeze(ground, line, dry);
      const flow = Uint8Array.from(water.drains, (drains) => Math.min(255, Math.max(0, 12 * Math.log2(Math.max(1, drains / 1e4)))));
      on({ fine: isFine, i, high: surface, shade: light(surface), open: opened(surface, field), flow, ice: surface.map((metres, at) => metres - ground[at]!) });
    };
    let edges: Float32Array = new Float32Array(0);
    say(false, all, rivers, high, (at) => smooth(yAt((at / wide) | 0), 5, 10), (surface) => {
      const { shade, edge } = shaded(surface, all, sun[i]!);
      edges = edge;
      return shade;
    });
    if (near.length > 0) say(true, window, streams, near, () => 0, (surface) => shaded(surface, window, sun[i]!, nearer(edges)).shade);
  };

  const total = (moments - 1) * steps;
  const time = 2 / total;
  rivers.route(high);
  told(0, 0);
  for (let step = 1; step <= total; step++) {
    const moment = step * time;
    const [last, is] = [motionAt(moment - time), motionAt(moment)];
    const after = unwornAll(moment);
    const fills = 0.1 * smooth(moment, 0.42, 0.8);
    // The ground comes along with the rock that it is made of.
    for (let j = 0, at = 0; j < deep; j++) {
      for (let i = 0; i < wide; i++, at++) {
        const [x, y] = [xAt(i), yAt(j)];
        const came = shifted(lines[i]!, y, last, is);
        const from = Math.max(0, Math.min(deep - 1.001, j - (came * 1000) / row));
        const [a, part] = [from | 0, from - (from | 0)];
        const old = came === 0 ? high[at]! : high[a * wide + i]! * (1 - part) + high[Math.min(deep - 1, a + 1) * wide + i]! * part;
        const lifted = look(after, x, y) - look(before, x, y - came);
        next[at] = old + lifted * (1 + 2.2 * uneven[at]!);
        // What rivers bring fills the sea in the end.
        if (fills > 0 && next[at]! < 40) next[at]! += fills * (40 + 60 * uneven[at]! - next[at]!);
      }
    }
    [high, next] = [next, high];
    before = after;
    const [far, end] = [0.3 * smooth(moment, 0.85, 1.35), step % steps === 0];
    shape(high, known, moment, far);
    if (step % 3 === 1) for (let j = 0, at = 0; j < deep; j++) for (let i = 0; i < wide; i++, at++) hard[at] = hardAt(rockAt(lines[i]!, yAt(j), high[at]! / 1000, is).high);
    if (step % 3 === 1) for (const { at, much } of known) hard[at] = Math.max(hard[at]!, 0.7 * far * much / 0.3);
    rivers.route(high);
    rivers.wear(high, hard, time);
    if (end) shape(high, known, moment, far, true);

    if (moment > WINDOW.from - 0.1 && step % 2 === 0) {
      const now = nearer(high);
      if (near.length === 0) near = now.map((metres, at) => metres + 220 * (rough(0.021 * (at % fine), 0.021 * (at / fine), 6) - 0.5));
      else {
        for (let at = 0; at < near.length; at++) near[at]! += now[at]! - was[at]! + 0.08 * (now[at]! - near[at]!);
        shape(near, fineKnown, moment, far);
      }
      was = now;
      if (step % 4 === 0 || fineHard[0] === 0) for (let j = 0, at = 0; j < fine; j++) for (let i = 0; i < fine; i++, at++) fineHard[at] = hardAt(rockAt(fineLines[i]!, northOf(j), near[at]! / 1000, is).high);
      if (step % 4 === 0) for (const { at, much } of fineKnown) fineHard[at] = Math.max(fineHard[at]!, 0.7 * far * much / 0.3);
      streams.route(near);
      streams.wear(near, fineHard, 2 * time);
      if (end) shape(near, fineKnown, moment, 0.5 * far, true);
    }
    if (end) told(step / steps, moment);
  }
}

/** How far each place stands above the shadow of what is between it and the Sun, and how high that shadow reaches. `edges` are shadows that come in from outside. */
function shaded(surface: Float32Array, { wide, deep, cell, row }: Field, [west, south, up]: readonly [number, number, number], edges?: Float32Array): { shade: Float32Array; edge: Float32Array } {
  // Column by column away from the Sun, each looking one back. Nothing is left of what was to the west of the cut.
  const edge = new Float32Array(surface.length).fill(-1e4);
  const [drift, falls] = [((south / west) * cell) / row, (up / west) * cell];
  for (let i = 0; i < wide; i++) {
    for (let j = 0; j < deep; j++) {
      const at = j * wide + i;
      const from = j - drift;
      if (i === 0 || from < 0) {
        edge[at] = edges ? edges[at]! : -1e4;
        continue;
      }
      const [a, part] = [Math.floor(from), from - Math.floor(from)];
      const [p, q] = [a * wide + i - 1, Math.min(deep - 1, a + 1) * wide + i - 1];
      edge[at] = Math.max(edge[p]!, surface[p]!) * (1 - part) + Math.max(edge[q]!, surface[q]!) * part - falls;
    }
  }
  return { shade: surface.map((metres, at) => Math.min(200, Math.max(-200, metres - edge[at]!))), edge };
}

/** Places in hollows see less of the sky than those on ridges. */
function opened(surface: Float32Array, field: Field): Uint8Array {
  const open = new Float32Array(surface.length).fill(0.78);
  for (const [metres, much] of [[250, 0.16], [750, 0.2], [2000, 0.22]] as const) {
    const size = Math.max(1, Math.round(metres / field.cell));
    const soft = blurred(surface, field, size);
    for (let at = 0; at < open.length; at++) open[at]! += (much * (surface[at]! - soft[at]!)) / (0.28 * size * field.cell);
  }
  return Uint8Array.from(open, (value) => 255 * Math.min(1, Math.max(0.12, value)));
}

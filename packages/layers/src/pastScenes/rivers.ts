import { smooth } from './chance';

/** Ground in even squares, row by row to the north. */
export interface Field {
  wide: number;
  deep: number;
  /** Metres from one place to the next, to the east and to the north. */
  cell: number;
  row: number;
  /** Whether the east meets the west. If not, water runs out over all four edges. */
  round: boolean;
  /** How much rain falls on each place, in square metres of usual rain. */
  rain: Float32Array;
  /** How steep it is where water has to cross a plain. */
  eases: Float32Array;
}

/** How fast water cuts down, and how steep soft and hard slopes can get before they slide. */
const CUTS = 6;
const [SOFT, HARD] = [0.62, 2.1];
const LEVELS = 11_000;
const levelOf = (metres: number) => Math.min(LEVELS - 1, Math.max(0, Math.ceil(metres) + 1700));
const NEAR = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
const [WAITS, UNSEEN] = [-2, -1];

/** Water on some ground, which finds its way down and takes some of it along. */
export class Rivers {
  /** How much water comes by each place, in square metres of usual rain. */
  readonly drains: Float32Array;
  /** Where the water of each place goes, or less than 0 if it has arrived, and all places from the lowest to the highest. */
  readonly to: Int32Array;
  readonly order: Int32Array;
  private readonly level: Float32Array;
  private readonly waits: Int32Array;
  private readonly first = new Int32Array(LEVELS);
  private readonly far: number[];
  private readonly field: Field;

  constructor(field: Field) {
    const count = field.wide * field.deep;
    this.field = field;
    this.drains = new Float32Array(count);
    this.level = new Float32Array(count);
    [this.to, this.order, this.waits] = [new Int32Array(count), new Int32Array(count), new Int32Array(count)];
    this.far = NEAR.map(([dx, dy]) => Math.hypot(dx * field.cell, dy * field.row));
  }

  /** Finds the way of all water. Hollows fill up until it runs over (Barnes et al. 2014). */
  route(high: Float32Array): void {
    const { level, to, order, waits, first, far, drains } = this;
    const { wide, deep, round, rain, eases } = this.field;
    first.fill(-1);
    to.fill(UNSEEN);
    level.fill(UNSEEN);
    const put = (at: number, metres: number) => {
      level[at] = metres;
      to[at] = WAITS;
      const step = levelOf(metres);
      waits[at] = first[step]!;
      first[step] = at;
    };
    const edge = (at: number) => {
      if (to[at] === UNSEEN) put(at, high[at]!);
    };
    for (let i = 0; i < wide; i++) {
      edge(i);
      edge(wide * deep - 1 - i);
    }
    if (!round) {
      for (let j = 0; j < deep; j++) {
        edge(j * wide);
        edge(j * wide + wide - 1);
      }
    }
    let done = 0;
    for (let step = 0; step < LEVELS; step++) {
      while (first[step]! >= 0) {
        const at = first[step]!;
        first[step] = waits[at]!;
        order[done++] = at;
        const [i, j] = [at % wide, (at / wide) | 0];
        const mine = level[at]!;
        let [best, steepest] = [-1, 0];
        for (let n = 0; n < 8; n++) {
          const up = j + NEAR[n]![1];
          if (up < 0 || up >= deep) continue;
          let over = i + NEAR[n]![0];
          if (over < 0 || over >= wide) {
            if (!round) continue;
            over += over < 0 ? wide : -wide;
          }
          const other = up * wide + over;
          // It cannot be lower than the way out.
          if (to[other] === UNSEEN) put(other, Math.max(high[other]!, mine + eases[other]! * far[n]!));
          else if (to[other] !== WAITS) {
            const steep = (mine - level[other]!) / far[n]!;
            if (steep > steepest) [best, steepest] = [other, steep];
          }
        }
        to[at] = j === 0 || j === deep - 1 || (!round && (i === 0 || i === wide - 1)) || mine <= 0 ? -3 : best < 0 ? -3 : best;
      }
    }
    drains.set(rain);
    for (let n = order.length - 1; n >= 0; n--) {
      const at = order[n]!;
      if (to[at]! >= 0) drains[to[at]!]! += drains[at]!;
    }
  }

  /** Cuts valleys, the faster the more water there is (Braun and Willett 2013), and has slopes slide that are too steep. */
  wear(high: Float32Array, hard: Float32Array, time: number): void {
    const { to, order, drains } = this;
    const { wide, cell, row, eases } = this.field;
    const across = Math.hypot(cell, row);
    for (let n = 0; n < order.length; n++) {
      const at = order[n]!;
      const down = to[at]!;
      if (down < 0) continue;
      const long = at % wide === down % wide ? row : ((at / wide) | 0) === ((down / wide) | 0) ? cell : across;
      const base = high[down]!;
      if (high[at]! < base) {
        // Mud and gravel fill hollows.
        high[at] = Math.min(base + eases[at]! * long, high[at]! + 90);
        continue;
      }
      // Up high it is too cold for rivers.
      const cold = 1 - 0.86 * smooth(high[at]!, 3300, 6000);
      const cuts = (CUTS * cold * (1.5 - hard[at]!) * Math.sqrt(drains[at]!) * time) / long;
      high[at] = Math.min((high[at]! + cuts * base) / (1 + cuts), base + (SOFT + (HARD - SOFT) * hard[at]!) * long);
    }
  }

  /** Snow that stays above a line turns into ice, and creeps down the valleys until it has melted. Returns the ground with it. */
  freeze(high: Float32Array, line: number, dry: (at: number) => number): Float32Array {
    const { to, order, far } = this;
    const { wide, deep, cell, row } = this.field;
    const count = high.length;
    const surface = high.slice();
    const creeps = new Float32Array(count);
    for (let n = count - 1; n >= 0; n--) {
      const at = order[n]!;
      const over = (high[at]! - line) / 1000;
      creeps[at] = Math.max(0, creeps[at]! + cell * row * (over > 0 ? 0.6 * Math.min(1, over) * (1 - 0.8 * dry(at)) : 3.2 * over));
      const down = to[at]!;
      if (down < 0 || creeps[at] === 0) continue;
      creeps[down]! += creeps[at]!;
      surface[at]! += Math.min(190, 4.2 * creeps[at]! ** 0.25) * (1 - smooth((high[at]! - high[down]!) / cell, 0.22, 0.5));
    }
    // It fills its valley from side to side, a little higher in the middle.
    let [from, into] = [surface, new Float32Array(count)];
    for (let pass = 0; pass < 900 / cell; pass++) {
      for (let j = 0, at = 0; j < deep; j++) {
        const [below, above] = [j > 0 ? -wide : 0, j < deep - 1 ? wide : 0];
        for (let i = 0; i < wide; i++, at++) {
          const [west, east] = [i > 0 ? -1 : 0, i < wide - 1 ? 1 : 0];
          let most = from[at]!;
          for (let n = 0; n < 8; n++) {
            const other = at + (NEAR[n]![0] < 0 ? west : NEAR[n]![0] > 0 ? east : 0) + (NEAR[n]![1] < 0 ? below : NEAR[n]![1] > 0 ? above : 0);
            // Only ice does, and only against slopes that rise to the side of it.
            if (from[other]! > high[other]! + 4 && high[at]! > high[other]! - 0.25 * far[n]!) most = Math.max(most, Math.min(from[other]! - 0.1 * far[n]!, high[at]! + 190));
          }
          into[at] = most;
        }
      }
      [from, into] = [into, from];
    }
    // It wears thin towards its edge, steeply at first: the thickness goes with the root of how far that is.
    const inside = new Float32Array(count);
    for (let at = 0; at < count; at++) inside[at] = from[at]! > high[at]! + 1 ? 1e5 : 0;
    const nearer = (at: number, other: number, much: number) => {
      if (inside[other]! + much < inside[at]!) inside[at] = inside[other]! + much;
    };
    const across = Math.hypot(cell, row);
    for (const back of [false, true]) {
      const side = back ? -1 : 1;
      for (let n = 0; n < count; n++) {
        const at = back ? count - 1 - n : n;
        const [i, j] = [at % wide, (at / wide) | 0];
        const [before, after] = back ? [i < wide - 1, i > 0] : [i > 0, i < wide - 1];
        const under = back ? j < deep - 1 : j > 0;
        if (before) nearer(at, at - side, cell);
        if (!under) continue;
        nearer(at, at - side * wide, row);
        if (before) nearer(at, at - side * (wide + 1), across);
        if (after) nearer(at, at - side * (wide - 1), across);
      }
    }
    for (let at = 0; at < count; at++) into[at] = Math.min(from[at]! - high[at]!, 5.5 * Math.sqrt(Math.max(0, inside[at]! - 0.6 * cell)));
    // And it is smooth.
    const soft = blurred(into, this.field, Math.max(1, Math.round(45 / cell)));
    for (let at = 0; at < count; at++) from[at] = high[at]! + (into[at]! > 0 ? Math.min(soft[at]!, 1.6 * into[at]!) : 0);
    return from;
  }
}

/** The mean of the squares up to so many places away, twice over, which makes it soft. */
export function blurred(from: Float32Array, { wide, deep, round }: Field, size: number): Float32Array {
  const [half, out] = [new Float32Array(from.length), new Float32Array(from.length)];
  const inside = (i: number) => (round ? (i + 4 * wide) % wide : Math.min(wide - 1, Math.max(0, i)));
  const clamp = (j: number) => Math.min(deep - 1, Math.max(0, j)) * wide;
  let now = from;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < deep; j++) {
      let sum = 0;
      for (let i = -size; i <= size; i++) sum += now[j * wide + inside(i)]!;
      for (let i = 0; i < wide; i++) {
        half[j * wide + i] = sum / (2 * size + 1);
        sum += now[j * wide + inside(i + size + 1)]! - now[j * wide + inside(i - size)]!;
      }
    }
    for (let i = 0; i < wide; i++) {
      let sum = 0;
      for (let j = -size; j <= size; j++) sum += half[clamp(j) + i]!;
      for (let j = 0; j < deep; j++) {
        out[j * wide + i] = sum / (2 * size + 1);
        sum += half[clamp(j + size + 1) + i]! - half[clamp(j - size) + i]!;
      }
    }
    now = out;
  }
  return out;
}

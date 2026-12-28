/*
 * The recording of how matter gathered, as pipeline/cosmic_web.py makes it: where some
 * millions of particles are at a few moments, evenly spread over how much lumps have
 * grown. Between those moments the app draws a curve through four of them.
 */

export interface WebIndex {
  /** Megaparsecs along each side of the cube, which repeats in all directions, and in one step of a place. */
  side: number;
  step: number;
  /** Steps for each doubling of how dense it is. */
  doubling: number;
  moments: number;
  /** Along each side of the cube, and how many particles each block has in the small files, and in all. */
  blocks: number;
  few: number;
  all: number;
  /** How far matter has moved is known for so many places along each side, in steps of so many megaparsecs. */
  places: number;
  move: number;
  /** How large the universe was when the gas cleared where a byte says 0, and where it says 255. */
  cleared: [number, number];
  /** The finer recording near us, which is one block. */
  near: {
    step: number;
    few: number;
    all: number;
    /** Cubic megaparsecs for each particle. */
    each: number;
    /** It takes over from the other one between these distances from the Sun, in megaparsecs. */
    from: number;
    to: number;
  };
}

export interface WebSource {
  index(): Promise<WebIndex>;
  /** One of the files, unzipped. */
  file(name: string): Promise<ArrayBuffer>;
}

/** What there is to know about a recording to put its files together. */
export type Blocks = Pick<WebIndex, 'blocks' | 'few' | 'all'>;

/** x, y, z and how dense it is there. */
const NUMBERS = 4;

/**
 * Puts the files together. They have to come in order of time, because each only has what is different from before.
 *
 * One particle in 64 comes first, for what is far away: a fair sample of the whole cube. After
 * them come the others, block after block, and in each of those first the ones that make it one in eight.
 */
export class Recording {
  /** For each moment, the places of all particles. */
  readonly moments: Int16Array[] = [];
  readonly index: Blocks;
  /** Particles of each block among the first, and those that come later. */
  readonly sample: number;
  readonly room: number;
  /** How many moments have arrived, with the few and with all particles. */
  few = 0;
  all = 0;

  constructor(index: Blocks, room = index.all) {
    this.index = index;
    this.sample = index.few / 8;
    this.room = room - this.sample;
  }

  get blocks(): number {
    return this.index.blocks ** 3;
  }

  get count(): number {
    return this.blocks * (this.sample + this.room);
  }

  /** Where the particles of a block start that are not among the first. */
  start(block: number): number {
    return this.blocks * this.sample + block * this.room;
  }

  add(part: 'few' | 'all', file: ArrayBuffer): void {
    const { index, sample, blocks, moments } = this;
    const moment = this[part];
    const each = part === 'few' ? index.few : index.all - index.few;
    const count = each * blocks;
    if (file.byteLength !== count * 7) throw new Error(`${file.byteLength} bytes instead of ${count * 7}`);
    const bytes = new Uint8Array(file);
    const now = (moments[moment] ??= new Int16Array(this.count * NUMBERS));
    const before = moments[moment - 1];
    const older = moments[moment - 2];
    const high = 3 * count;
    const dense = 6 * count;
    for (let block = 0, from = 0; block < blocks; block++) {
      for (let i = 0; i < each; i++, from++) {
        const place = part === 'all' ? this.start(block) + index.few - sample + i : i < sample ? block * sample + i : this.start(block) + i - sample;
        const to = place * NUMBERS;
        for (let axis = 0; axis < 3; axis++) {
          const at = axis * count + from;
          const far = ((bytes[at]! | (bytes[high + at]! << 8)) << 16) >> 16;
          now[to + axis] = far + (older ? 2 * before![to + axis]! - older[to + axis]! : (before?.[to + axis] ?? 0));
        }
        now[to + 3] = ((bytes[dense + from]! << 24) >> 24) + (before?.[to + 3] ?? 0);
      }
    }
    this[part]++;
  }
}

/** Takes the file apart that says how far what is at a place today was from there at each moment but the last. x, y, z and nothing for each place, for the graphics card. */
export function readMoves({ places, moments }: WebIndex, file: ArrayBuffer): Int8Array<ArrayBuffer>[] {
  const count = places ** 3;
  if (file.byteLength !== count * 3 * (moments - 1)) throw new Error(`${file.byteLength} bytes instead of ${count * 3 * (moments - 1)}`);
  const changed = new Int8Array(file);
  const found: Int8Array<ArrayBuffer>[] = [];
  for (let moment = 0; moment < moments - 1; moment++) {
    const now = new Int8Array(count * 4);
    const before = found[moment - 1];
    for (let axis = 0; axis < 3; axis++) {
      const from = (moment * 3 + axis) * count;
      for (let i = 0; i < count; i++) now[i * 4 + axis] = changed[from + i]! + (before?.[i * 4 + axis] ?? 0);
    }
    found.push(now);
  }
  return found;
}

/** Which four moments a curve goes through, and the share of each in where something is. Some may be out of range, with no share. */
export function curveAt(grown: number, moments: number): { first: number; shares: [number, number, number, number] } {
  const last = moments - 1;
  const at = Math.min(1, Math.max(0, grown)) * last;
  const before = Math.min(Math.floor(at), last - 1);
  const s = at - before;
  let [one, two, three, four] = [(-s + 2 * s ** 2 - s ** 3) / 2, (2 - 5 * s ** 2 + 3 * s ** 3) / 2, (s + 4 * s ** 2 - 3 * s ** 3) / 2, (s ** 3 - s ** 2) / 2];
  // At both ends there is no further moment, so it goes on as it did.
  if (before === 0) [one, two, three] = [0, two + 2 * one, three - one];
  if (before === last - 1) [two, three, four] = [two - four, three + 2 * four, 0];
  return { first: before - 1, shares: [one, two, three, four] };
}

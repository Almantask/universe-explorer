import { Vector3 } from 'three';
import type { RequestQueue } from './queue';

/** Steps along each side of a sheet, which has one more sample than that. */
export const SHEET_STEPS = 512;
/** Each kind of sheet is this many levels finer than the one before, so 8 times. */
const LEVEL_STEP = 3;
const SHEET_LIMIT = 48;

/** What pipeline/relief.py wrote down about a body. */
export interface ReliefIndex {
  /** Metres for one step of the stored numbers. */
  unit: number;
  /** Metres above the body's mean radius. */
  lowest: number;
  highest: number;
  /** The sheets there are, by level, as "column-row" on the grid that globes use: level 0 is two squares of 180 degrees. */
  sheets: Record<string, string[]>;
}

export interface ReliefSource {
  index(): Promise<ReliefIndex>;
  /** An unzipped sheet. */
  sheet(name: string, signal: AbortSignal): Promise<ArrayBuffer>;
}

interface Sheet {
  heights: Int16Array;
  used: number;
}

/** Longitude and latitude as shares of the map: 0 to 2 eastwards from 180 degrees west, and 0 to 1 southwards. */
interface MapPlace {
  x: number;
  y: number;
}

/**
 * The measured heights of the Moon or Mars. A coarse sheet covers everything,
 * finer ones are loaded where they are needed, and a few places have even finer ones.
 */
export class Relief {
  private readonly name: string;
  private readonly source: ReliefSource;
  private readonly queue: RequestQueue;
  private index: ReliefIndex | null = null;
  private available = new Set<string>();
  private levels: number[] = [];
  private readonly sheets = new Map<string, Sheet>();
  private readonly failed = new Set<string>();
  private clock = 0;
  private waking: Promise<void> | null = null;
  /** Goes up whenever finer heights have arrived somewhere. */
  version = 0;

  constructor(options: { name: string; source: ReliefSource; queue: RequestQueue }) {
    this.name = options.name;
    this.source = options.source;
    this.queue = options.queue;
  }

  get highest(): number {
    return this.index?.highest ?? 0;
  }

  get lowest(): number {
    return this.index?.lowest ?? 0;
  }

  /** Start loading, if that has not happened yet. */
  wake(): Promise<void> {
    this.waking ??= new Promise((resolve) => {
      const load = async () => {
        try {
          await this.load();
        } catch (error) {
          console.warn(`${this.name} is smooth without its heights`, error);
        }
        resolve();
      };
      this.queue.request(`heights of ${this.name}`, -2, load, true);
    });
    return this.waking;
  }

  private async load(): Promise<void> {
    const index = await this.source.index();
    this.levels = Object.keys(index.sheets).map(Number).sort((a, b) => a - b);
    this.available = new Set(this.levels.flatMap((level) => index.sheets[level]!.map((place) => `${level}-${place}`)));
    // Not before the coarsest heights are here: nothing should ask for ground that is not known at all.
    await Promise.all([...this.available].filter((name) => name.startsWith('0-')).map((name) => this.fetch(name, AbortSignal.timeout(20_000))));
    this.index = index;
    this.version++;
  }

  private async fetch(name: string, signal: AbortSignal): Promise<void> {
    if (this.sheets.has(name)) return;
    this.sheets.set(name, { heights: unpack(await this.source.sheet(name, signal)), used: ++this.clock });
    this.version++;
    if (this.sheets.size <= SHEET_LIMIT) return;
    // The whole globe is always kept.
    const spare = [...this.sheets].filter(([other]) => !other.startsWith('0-')).sort(([, a], [, b]) => a.used - b.used);
    for (const [other] of spare.slice(0, this.sheets.size - SHEET_LIMIT)) this.sheets.delete(other);
  }

  /** Metres above the mean radius, straight up in a direction from the middle, from the finest sheet that is here. */
  at(up: Vector3, finest = Infinity): number {
    return this.atPlace(placeOf(up), finest);
  }

  /** The same for a place on the map. */
  atPlace({ x, y }: MapPlace, finest = Infinity): number {
    const { index } = this;
    if (!index) return 0;
    for (let i = this.levels.length - 1; i >= 0; i--) {
      const level = this.levels[i]!;
      if (level > finest) continue;
      const cells = 2 ** level;
      const [column, row] = [Math.min(2 * cells - 1, Math.floor(x * cells)), Math.min(cells - 1, Math.floor(y * cells))];
      const sheet = this.sheets.get(`${level}-${column}-${row}`);
      if (!sheet) continue;
      sheet.used = ++this.clock;
      return blend(sheet.heights, (x * cells - column) * SHEET_STEPS, (y * cells - row) * SHEET_STEPS) * index.unit;
    }
    return 0;
  }

  /** Metres along a line of sight to the ground, or null if it misses. All in metres from the middle of a body with this mean radius. */
  raycast(origin: Vector3, direction: Vector3, radius: number): number | null {
    const along = -origin.dot(direction);
    const passes = origin.lengthSq() - along ** 2;
    const within = (height: number) => (radius + height) ** 2 - passes;
    if (within(this.highest) <= 0) return null;
    const half = Math.sqrt(within(this.highest));
    if (along + half < 0) return null;
    const at = new Vector3();
    const altitude = (t: number) => at.copy(origin).addScaledVector(direction, t).length() - radius - this.at(at);
    // Skip the empty space above the highest mountain, then feel the way.
    let t = Math.max(0, along - half);
    let before = t;
    for (let step = 0; step < 4000 && t <= along + half; step++) {
      const free = altitude(t);
      if (free <= 0) {
        for (let i = 0; i < 24; i++) {
          const middle = (before + t) / 2;
          if (altitude(middle) > 0) before = middle;
          else t = middle;
        }
        return t;
      }
      before = t;
      // Hardly any slope there is steeper than this allows for.
      t += Math.max(0.2, free * 0.5);
    }
    return null;
  }

  /**
   * The finest level that is loaded over a whole stretch of the map, and the finest there is.
   * Asks for what is missing.
   */
  detail(from: MapPlace, to: MapPlace, wanted: number, priority: number): { loaded: number; finest: number } {
    let [loaded, finest] = [-1, -1];
    if (!this.index) return { loaded, finest };
    for (const level of this.levels) {
      const names = sheetsOver(level, from, to);
      if (!names.every((name) => this.available.has(name))) break;
      finest = level;
      const missing = names.filter((name) => !this.sheets.has(name));
      if (missing.length === 0 && loaded === level - LEVEL_STEP) loaded = level;
      if (level === 0) loaded = 0;
      if (level > wanted) continue;
      for (const name of missing) this.request(name, priority);
    }
    return { loaded, finest };
  }

  private request(name: string, priority: number, keep = false): void {
    if (this.failed.has(name)) return;
    this.queue.request(
      `heights of ${this.name} ${name}`,
      priority,
      async (signal) => {
        try {
          await this.fetch(name, signal);
        } catch (error) {
          this.failed.add(name);
          console.warn(`No heights of ${this.name} for ${name}`, error);
        }
      },
      keep,
    );
  }

  /** Waits for the finest heights of one place. */
  async ready(up: Vector3): Promise<void> {
    const awake = this.wake();
    this.queue.flush();
    await awake;
    const place = placeOf(up);
    const names = this.levels.flatMap((level) => sheetsOver(level, place, place)).filter((name) => this.available.has(name));
    await Promise.allSettled(names.map((name) => this.fetch(name, AbortSignal.timeout(20_000))));
  }
}

/** From the middle of a round body to a place on it, in degrees. */
export function straightUp(place: { latitude: number; longitude: number }): Vector3 {
  const [latitude, longitude] = [(place.latitude * Math.PI) / 180, (place.longitude * Math.PI) / 180];
  return new Vector3(Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude));
}

export function placeOf(up: Vector3): MapPlace {
  const length = up.length() || 1;
  return { x: Math.atan2(up.y, up.x) / Math.PI + 1, y: 0.5 - Math.asin(Math.min(1, Math.max(-1, up.z / length))) / Math.PI };
}

function sheetsOver(level: number, from: MapPlace, to: MapPlace): string[] {
  const cells = 2 ** level;
  const names: string[] = [];
  // A stretch that ends on an edge does not need the sheet beyond it.
  const last = (value: number, first: number, most: number) => Math.min(most - 1, Math.max(first, Math.ceil(value * cells - 1e-9) - 1));
  const [west, north] = [Math.min(2 * cells - 1, Math.floor(from.x * cells + 1e-9)), Math.min(cells - 1, Math.floor(from.y * cells + 1e-9))];
  for (let row = north; row <= last(to.y, north, cells); row++) for (let column = west; column <= last(to.x, west, 2 * cells); column++) names.push(`${level}-${column}-${row}`);
  return names;
}

function blend(heights: Int16Array, x: number, y: number): number {
  const row = SHEET_STEPS + 1;
  const [column, line] = [Math.min(SHEET_STEPS - 1, Math.floor(x)), Math.min(SHEET_STEPS - 1, Math.floor(y))];
  const [s, t] = [x - column, y - line];
  const i = line * row + column;
  const [northEast, southWest] = [heights[i + 1]!, heights[i + row]!];
  // Cut into the same two triangles as the ground is drawn with, so that feet neither sink nor float.
  if (s + t <= 1) return heights[i]! + s * (northEast - heights[i]!) + t * (southWest - heights[i]!);
  const far = heights[i + row + 1]!;
  return far + (1 - s) * (southWest - far) + (1 - t) * (northEast - far);
}

/**
 * Sheets are stored as differences from what the three neighbours before each
 * sample suggest, low bytes first and then high bytes, as those zip best.
 */
export function unpack(buffer: ArrayBuffer): Int16Array {
  const row = SHEET_STEPS + 1;
  const count = row * row;
  const bytes = new Uint8Array(buffer);
  if (bytes.length !== count * 2) throw new Error(`A sheet of ${bytes.length} bytes`);
  const heights = new Int16Array(count);
  for (let j = 0, i = 0; j < row; j++) {
    for (let k = 0; k < row; k++, i++) {
      const left = k > 0 ? heights[i - 1]! : 0;
      const above = j > 0 ? heights[i - row]! : 0;
      const corner = k > 0 && j > 0 ? heights[i - row - 1]! : 0;
      // Wraps round at 16 bits, the same as when it was written.
      heights[i] = left + above - corner + (bytes[i]! | (bytes[count + i]! << 8));
    }
  }
  return heights;
}

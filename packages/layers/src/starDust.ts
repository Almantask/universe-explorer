/**
 * The dust between the stars, which dims and reddens what lies behind it: how much of it there
 * is between the Sun and any place, from the map made by pipeline/dust.py.
 */
const AROUND = 512;
const BANDS = 256;
const DISTANCES = 24;
/** Parsecs. There is next to none nearer than the first, and beyond the last nobody has mapped it as well. */
const FIRST = 68.62;
const LAST = 1248.1;
const STEP = 0.02;
/**
 * Beyond the map: how much more dust lies in front of the red giants in the catalogue there, whose
 * colours are all alike. It is little, because behind more they would be too faint to be in it.
 */
const MORE = 0.3;
const MORE_WITHIN = 600;
const MORE_THICKNESS = 500;

/** How much redder dust makes a star in Gaia's filters, and how much more or less of red, green and blue light it takes, for each magnitude it dims it. */
export const REDDENING = 0.43;
export const DUST_COLORS = [0.86, 1, 1.24] as const;

export class StarDust {
  /** Dust up to each distance, in steps. */
  private readonly upTo = new Uint16Array(DISTANCES * BANDS * AROUND);

  constructor(added: Uint8Array) {
    if (added.length !== this.upTo.length) throw new Error(`${added.length} bytes instead of ${this.upTo.length}`);
    const { upTo } = this;
    const layer = BANDS * AROUND;
    for (let i = 0; i < upTo.length; i++) upTo[i] = added[i]! + (i < layer ? 0 : upTo[i - layer]!);
  }

  /** From the zipped file. */
  static async read(zipped: ArrayBuffer): Promise<StarDust> {
    return new StarDust(new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  }

  /** By how many magnitudes the dust on the way from the Sun dims a star. Parsecs from the Sun along galactic axes. */
  before(x: number, y: number, z: number): number {
    const distance = Math.sqrt(x * x + y * y + z * z);
    if (distance < FIRST) return 0;
    const band = Math.min(BANDS - 1, Math.floor((z / distance / 2 + 0.5) * BANDS));
    const turn = Math.atan2(y, x) / (2 * Math.PI);
    const cell = band * AROUND + Math.min(AROUND - 1, Math.floor((turn < 0 ? turn + 1 : turn) * AROUND));
    const { upTo } = this;
    const layer = BANDS * AROUND;
    if (distance >= LAST) return STEP * upTo[(DISTANCES - 1) * layer + cell]! + MORE * (1 - Math.exp((LAST - distance) / MORE_WITHIN)) * Math.exp(-Math.abs(z) / MORE_THICKNESS);
    const place = (Math.log(distance / FIRST) / Math.log(LAST / FIRST)) * (DISTANCES - 1);
    const below = Math.min(DISTANCES - 2, Math.floor(place));
    const near = upTo[below * layer + cell]!;
    return STEP * (near + (place - below) * (upTo[(below + 1) * layer + cell]! - near));
  }
}

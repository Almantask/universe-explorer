import { Color } from 'three';
import scale from './starScale.json';

/** The Sun's radius in metres, and its brightness from 10 parsecs away. */
export const SUN_RADIUS = 6.957e8;
export const SUN_MAGNITUDE = 4.83;
export const SUN_KELVIN = 5772;
const SUN_BOLOMETRIC = 4.74;

/** Colours, as BP-RP in Gaia's filters, are kept in this many steps from the bluest to the reddest. */
export const COLORS_KEPT = 2048;
export const BLUEST = -0.6;
export const COLOR_STEP = 6.6 / (COLORS_KEPT - 1);

// --- Colour --------------------------------------------------------------------

/** What stars of each temperature look like, from measured spectra: see pipeline/star_looks.py. Colours are amounts of light. */
const STOPS = scale.colors.map(([kelvin, hex]) => ({ heat: Math.log(kelvin as number), color: new Color(hex as string) }));

export function starColor(kelvin: number, out = new Color()): Color {
  const heat = Math.log(kelvin);
  const next = STOPS.findIndex((stop) => stop.heat > heat);
  if (next <= 0) return out.copy(STOPS[next === 0 ? 0 : STOPS.length - 1]!.color);
  const [low, high] = [STOPS[next - 1]!, STOPS[next]!];
  return out.copy(low.color).lerp(high.color, (heat - low.heat) / (high.heat - low.heat));
}

// --- Temperature ---------------------------------------------------------------

/** Stars that burn hydrogen, as the Sun does, the hottest first. */
export interface Dwarf {
  kelvin: number;
  /** How much redder than Vega it looks to two pairs of filters, in magnitudes: those of old, and those of Gaia. */
  bV: number;
  bpRp: number;
  absoluteMagnitude: number;
  /** In Suns. */
  radius: number;
  mass: number;
}
export const DWARFS: readonly Dwarf[] = scale.dwarfs.map(([kelvin, bV, bpRp, absoluteMagnitude, , radius, mass]) => ({ kelvin, bV, bpRp, absoluteMagnitude, radius, mass }) as Dwarf);

/** Reads one column of that table at a value of another, which has to grow or shrink all the way. */
export function dwarfAt(by: keyof Dwarf, value: number, wanted: keyof Dwarf): number {
  const grows = DWARFS.at(-1)![by] > DWARFS[0]![by];
  const next = DWARFS.findIndex((dwarf) => (grows ? dwarf[by] > value : dwarf[by] < value));
  if (next === 0) return DWARFS[0]![wanted];
  if (next < 0) return DWARFS.at(-1)![wanted];
  const [low, high] = [DWARFS[next - 1]!, DWARFS[next]!];
  return low[wanted] + ((value - low[by]) / (high[by] - low[by])) * (high[wanted] - low[wanted]);
}

/** The tiles have temperatures in this many steps, from the lowest to the highest, each the same share hotter than the last. */
const HEATS = 2048;
const COOLEST = 1500;
const HOTTEST = 50000;

/**
 * The colour in Gaia's filters that a temperature in the tiles was worked out from. The
 * pipeline used one formula for all stars, which is meant for ones like the Sun: it makes
 * the hottest come out at half of what they are. So its result is turned back into the
 * colour, and the temperature worked out anew, without the dust.
 */
function colorBehind(kelvin: number, hipparcos: boolean): number {
  if (hipparcos) {
    // Ballesteros 2012, for B-V.
    const k = kelvin / 4600;
    const [b, c] = [2.32 * k - 2, 1.054 * k - 2.32];
    return dwarfAt('bV', (-b + Math.sqrt(b * b - 4 * k * c)) / (2 * k) / 0.92, 'bpRp');
  }
  // Mucciarelli, Bellazzini and Massari 2021.
  return (0.5092 - Math.sqrt(Math.max(0, 0.5092 ** 2 - 4 * 0.0353 * (5040 / kelvin - 0.4929)))) / (2 * 0.0353);
}

/** The step of the colour behind each step of temperature, for Gaia and for Hipparcos. */
export const COLOR_BEHIND = [false, true].map((hipparcos) =>
  Uint16Array.from({ length: HEATS }, (_, heat) => {
    const color = colorBehind(COOLEST * (HOTTEST / COOLEST) ** (heat / (HEATS - 1)), hipparcos);
    return Math.min(COLORS_KEPT - 1, Math.max(0, Math.round((color - BLUEST) / COLOR_STEP)));
  }),
) as [Uint16Array, Uint16Array];

/** A star this many magnitudes brighter than those of its colour that burn hydrogen has swollen up. */
const GIANT_BRIGHTER = 1.5;
const GIANT_REDDER = 0.6;
/** Up to where the formula for giants was measured. Redder ones cool more slowly. */
const GIANT_REDDEST = 1.8;

/** The temperature of a star from its colour in Gaia's filters without dust, and its brightness from 10 parsecs away. */
export function kelvinOf(bpRp: number, absoluteMagnitude: number): number {
  if (bpRp < GIANT_REDDER || absoluteMagnitude > dwarfAt('bpRp', bpRp, 'absoluteMagnitude') - GIANT_BRIGHTER) return dwarfAt('bpRp', bpRp, 'kelvin');
  return giantKelvin(bpRp);
}

function giantKelvin(bpRp: number): number {
  const c = Math.min(bpRp, GIANT_REDDEST);
  // Mucciarelli, Bellazzini and Massari 2021, for giants with the Sun's composition.
  return 5040 / (0.5323 + 0.4775 * c - 0.0344 * c * c) - Math.min(900, 420 * (bpRp - c));
}

// --- Size ----------------------------------------------------------------------

/** From here on, the brightness of a dwarf says more about its size than its colour. */
const RED_DWARF = { kelvin: 4300, absoluteMagnitude: 8.16 };

/**
 * A star's radius in metres, from its brightness and temperature: a hot surface
 * shines more per square metre, so for the same light it must be smaller.
 */
export function starRadius(absoluteMagnitude: number, kelvin: number): number {
  // Little of a red dwarf's light is visible, so a small error in temperature would matter a lot. Its brightness alone says more.
  if (kelvin < RED_DWARF.kelvin && absoluteMagnitude > RED_DWARF.absoluteMagnitude) return SUN_RADIUS * dwarfAt('absoluteMagnitude', absoluteMagnitude, 'radius');
  const bolometric = absoluteMagnitude + invisibleLight(kelvin);
  return SUN_RADIUS * 10 ** (-0.2 * (bolometric - SUN_BOLOMETRIC)) * (SUN_KELVIN / kelvin) ** 2;
}

/** Correction for light the eye does not see, in magnitudes. Flower 1996, with the coefficients corrected by Torres 2010. */
function invisibleLight(kelvin: number): number {
  const t = Math.min(4.7, Math.max(3.5, Math.log10(kelvin)));
  const terms =
    t < 3.7
      ? [-0.190537291496456e5, 0.155144866764412e5, -0.421278819301717e4, 0.381476328422343e3]
      : t < 3.9
        ? [-0.370510203809015e5, 0.385672629965804e5, -0.150651486316025e5, 0.261724637119416e4, -0.170623810323864e3]
        : [-0.118115450538963e6, 0.137145973583929e6, -0.636233812100225e5, 0.147412923562646e5, -0.170587278406872e4, 0.78873172180499e2];
  return terms.reduceRight((sum, term) => sum * t + term, 0);
}

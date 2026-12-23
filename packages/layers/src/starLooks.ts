import { Color } from 'three';

/** The Sun's radius in metres, and its brightness from 10 parsecs away. */
export const SUN_RADIUS = 6.957e8;
export const SUN_MAGNITUDE = 4.83;
const SUN_TEMPERATURE = 5772;
const SUN_BOLOMETRIC = 4.74;

/** The colour of something glowing at each temperature in kelvin, as a screen shows it. */
const GLOW: readonly [number, number][] = [
  [1500, 0xff6c00],
  [2500, 0xff9f46],
  [3500, 0xffc38a],
  [4500, 0xffdaba],
  [5500, 0xffece0],
  [6500, 0xfff9fb],
  [8000, 0xe3e9ff],
  [10000, 0xcfdaff],
  [15000, 0xb7c9ff],
  [50000, 0x9fb9ff],
];
export const COLOR_STOPS = GLOW.length;

/** The same table for the graphics card: colours as amounts of light, and logarithms of the temperatures. */
export const glowColors = GLOW.map(([, hex]) => new Color(hex));
export const glowHeats = GLOW.map(([kelvin]) => Math.log2(kelvin));

export function starColor(kelvin: number, out = new Color()): Color {
  const heat = Math.log2(kelvin);
  const next = glowHeats.findIndex((stop) => stop > heat);
  if (next <= 0) return out.copy(glowColors[next === 0 ? 0 : COLOR_STOPS - 1]!);
  const [low, high] = [glowHeats[next - 1]!, glowHeats[next]!];
  return out.copy(glowColors[next - 1]!).lerp(glowColors[next]!, (heat - low) / (high - low));
}

/** Absolute magnitudes of red dwarfs, and their radii in Suns. From the table kept by E. Mamajek, after Pecaut & Mamajek 2013. */
const RED_DWARFS: readonly [number, number][] = [
  [8.16, 0.63],
  [8.8, 0.588],
  [9.64, 0.501],
  [10.21, 0.446],
  [11.15, 0.361],
  [12.1, 0.3],
  [12.61, 0.274],
  [13.58, 0.217],
  [14.15, 0.196],
  [15.3, 0.156],
  [16.32, 0.137],
  [17.7, 0.12],
  [19.4, 0.102],
];

/**
 * A star's radius in metres, from its brightness and temperature: a hot surface
 * shines more per square metre, so for the same light it must be smaller. Dust
 * between us and the star is not allowed for.
 */
export function starRadius(absoluteMagnitude: number, kelvin: number): number {
  // Little of a red dwarf's light is visible, so a small error in temperature would matter a lot. Its brightness alone says more.
  if (kelvin < 4300 && absoluteMagnitude > RED_DWARFS[0]![0]) {
    const next = RED_DWARFS.findIndex(([magnitude]) => magnitude > absoluteMagnitude);
    if (next < 0) return SUN_RADIUS * RED_DWARFS.at(-1)![1];
    const [[bright, large], [faint, small]] = [RED_DWARFS[next - 1]!, RED_DWARFS[next]!];
    return SUN_RADIUS * (large + ((absoluteMagnitude - bright) / (faint - bright)) * (small - large));
  }
  const bolometric = absoluteMagnitude + invisibleLight(kelvin);
  return SUN_RADIUS * 10 ** (-0.2 * (bolometric - SUN_BOLOMETRIC)) * (SUN_TEMPERATURE / kelvin) ** 2;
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

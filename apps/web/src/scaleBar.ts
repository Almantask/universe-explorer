import { AU, KILOMETRE, LIGHT_YEAR, METRE, MICROMETRE, MILLIMETRE, NANOMETRE } from '@universe/engine';
import { length } from './language';

export interface ScaleBar {
  /** How long the bar is on the screen. */
  pixels: number;
  /** What that stands for. */
  text: string;
}

/** The longest round length that fits, in the unit that `formatLength` uses for it. */
export function scaleBar(pixelsPerMetre: number, mostPixels: number): ScaleBar {
  const longest = mostPixels / pixelsPerMetre;
  const unit = longest < METRE ? smallUnit(longest) : longest < KILOMETRE ? METRE : longest < 0.1 * AU ? KILOMETRE : longest < 0.1 * LIGHT_YEAR ? AU : LIGHT_YEAR;
  // Just under a round number counts as that number: 0.001 m is not quite a thousandth in the computer.
  const power = 10 ** Math.floor(Math.log10(longest / unit) + 1e-9);
  const step = [5, 2].find((candidate) => candidate * power * unit <= longest) ?? 1;
  const metres = step * power * unit;
  return { pixels: metres * pixelsPerMetre, text: length(metres) };
}

const smallUnit = (metres: number) => (metres >= MILLIMETRE ? MILLIMETRE : metres >= MICROMETRE ? MICROMETRE : NANOMETRE);

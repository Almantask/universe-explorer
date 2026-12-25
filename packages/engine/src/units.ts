/** Metres in each unit. */
export const ATTOMETRE = 1e-18;
export const FEMTOMETRE = 1e-15;
export const PICOMETRE = 1e-12;
export const NANOMETRE = 1e-9;
export const MICROMETRE = 1e-6;
export const MILLIMETRE = 1e-3;
export const METRE = 1;
export const KILOMETRE = 1e3;
export const AU = 1.495978707e11;
export const LIGHT_YEAR = 9.4607304725808e15;
export const PARSEC = 3.0856775814913673e16;
export const MEGAPARSEC = PARSEC * 1e6;

/** Human-readable length, switching units so the number stays short. */
export function formatLength(metres: number): string {
  if (metres < 0.9995 * FEMTOMETRE) return `${short(metres / ATTOMETRE)} am`;
  if (metres < 0.9995 * PICOMETRE) return `${short(metres / FEMTOMETRE)} fm`;
  // Atoms are a few tenths of a nanometre wide, and usually given in those.
  if (metres < 0.09995 * NANOMETRE) return `${short(metres / PICOMETRE)} pm`;
  if (metres < MICROMETRE) return `${short(metres / NANOMETRE)} nm`;
  if (metres < MILLIMETRE) return `${short(metres / MICROMETRE)} µm`;
  if (metres < METRE) return `${short(metres / MILLIMETRE)} mm`;
  if (metres < KILOMETRE) return `${short(metres)} m`;
  if (metres < 0.1 * AU) return `${short(metres / KILOMETRE)} km`;
  if (metres < 0.1 * LIGHT_YEAR) return `${short(metres / AU)} AU`;
  return `${short(metres / LIGHT_YEAR)} light-years`;
}

function short(value: number): string {
  const rounded = Number(value.toPrecision(3));
  if (rounded >= 1e9) return `${significant(rounded / 1e9)} billion`;
  if (rounded >= 1e6) return `${significant(rounded / 1e6)} million`;
  return significant(rounded);
}

function significant(value: number): string {
  return value.toLocaleString('en-US', { maximumSignificantDigits: 3 });
}

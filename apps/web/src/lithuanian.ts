import { FIGURES, GROUND, SKY } from './lithuanian/names';
import { TEXTS } from './lithuanian/texts';
import { THINGS } from './lithuanian/things';
import { LANDMARKS } from './lithuanian/landmarks';
import { MOVEMENTS } from './lithuanian/movements';
import { CREDITS } from './lithuanian/credits';
import type { Words } from './language';

/** Everything in Lithuanian, apart from the explanations. Only loaded for people who read it. */

const UNITS: Record<string, string> = { AU: 'AV', ly: 'šm' };
const LARGE: Record<string, string> = { million: 'mln.', billion: 'mlrd.' };
/** Which form of a word follows a number: 1 šviesmetis, 2 šviesmečiai, 10 šviesmečių, 1,5 šviesmečio. */
const PLURALS = new Intl.PluralRules('lt');
const LIGHT_YEARS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'šviesmetis', few: 'šviesmečiai', many: 'šviesmečio' };
const MANY_LIGHT_YEARS = 'šviesmečių';

function length(english: string): string {
  const [, digits, large, unit] = /^([\d.,]+)(?: (million|billion))? (.+)$/.exec(english) ?? [];
  if (!digits || !unit) return english;
  const value = digits.replaceAll(',', '\u00a0').replace('.', ',');
  const shown = unit.startsWith('light-year') ? (large ? MANY_LIGHT_YEARS : (LIGHT_YEARS[PLURALS.select(Number(digits.replaceAll(',', '')))] ?? MANY_LIGHT_YEARS)) : (UNITS[unit] ?? unit);
  return [value, ...(large ? [LARGE[large]!] : []), shown].join(' ');
}

export const LITHUANIAN: Words = {
  texts: { ...CREDITS, ...LANDMARKS, ...THINGS, ...MOVEMENTS, ...TEXTS },
  sky: SKY,
  ground: GROUND,
  figures: FIGURES,
  patterns: [
    [/^Path of (.+)$/, 'Planetos $1 orbita'],
    [/^(.+), entry (\S+)$/, '$1, įrašas $2'],
  ],
  length,
};

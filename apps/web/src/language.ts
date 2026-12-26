import { formatLength } from '@universe/engine';

export type Language = 'en' | 'lt';

/**
 * Everything in one other language. English is written where it is used, and is what the rest is looked up by.
 * So names in links and in the search stay the same in every language.
 */
export interface Words {
  /** Sentences and labels. What changes in them is written as {0} and {1}, and an ending that depends on it as {0:metus|metus|metų|metų}. */
  texts: Record<string, string>;
  /** Names of what is in the sky. */
  sky: Record<string, string>;
  /** Names of places on the ground, which can be called the same as something in the sky. */
  ground: Record<string, string>;
  /** Constellations, and how to say that something is in or of one. */
  figures: Record<string, readonly [name: string, of: string]>;
  /** Names that are made up of others, which are too many to list. */
  patterns: readonly (readonly [RegExp, string])[];
  length: (english: string) => string;
}

const STORED = 'language';
const LOCALES: Record<Language, string> = { en: 'en-US', lt: 'lt-LT' };

let current: Language = 'en';
let words: Words | null = null;
/** Counts the switches, so that one that took long to load does not undo a later one. */
let turn = 0;
const listeners: (() => void)[] = [];
/** What was asked for but has no translation yet. A test keeps this empty. */
export const untranslated = new Set<string>();

export const language = (): Language => current;
/** Called after each switch, in the order they were added. */
export const onLanguage = (act: () => void): void => void listeners.push(act);

/** What somebody chose earlier, or else whichever of the two their browser asks for first. */
export function preferredLanguage(): Language {
  const chosen = localStorage.getItem(STORED);
  if (chosen === 'en' || chosen === 'lt') return chosen;
  return navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => tag === 'en' || tag === 'lt') === 'lt' ? 'lt' : 'en';
}

export const rememberLanguage = (chosen: Language): void => localStorage.setItem(STORED, chosen);

/** Changes the language of the whole page. Only people who read Lithuanian have to download it. */
export async function speak(next: Language): Promise<void> {
  const mine = ++turn;
  const loaded = next === 'lt' ? (await import('./lithuanian')).LITHUANIAN : null;
  if (mine !== turn || next === current) return;
  [current, words] = [next, loaded];
  for (const act of listeners) act();
}

/** The endings that words have after a number, in the order in which texts give them. The last one is for numbers with a comma. */
const ENDINGS: Record<Language, readonly Intl.LDMLPluralRule[]> = { en: ['one', 'other'], lt: ['one', 'few', 'other', 'many'] };
const plurals: Record<Language, Intl.PluralRules> = { en: new Intl.PluralRules('en'), lt: new Intl.PluralRules('lt') };

/** Which of the endings goes with a number as it is written: `1 metai` but `10 metų`. After a word such as "million" it is always the usual one. */
function ending(written: string, endings: string[]): string {
  const value = /\p{L}/u.test(written) ? NaN : Number(current === 'lt' ? written.replace(/\s/g, '').replace(',', '.') : written.replaceAll(',', ''));
  return endings[ENDINGS[current].indexOf(Number.isNaN(value) ? 'other' : plurals[current].select(value))] ?? endings.at(-1)!;
}

/** Puts values into a text, {0} being the first, and {0:year|years} the ending that goes with it. */
const fill = (text: string, values: readonly (string | number)[]) =>
  text.replace(/\{(\d)(?::([^}]*))?\}/g, (_, i: string, endings?: string) => (endings === undefined ? String(values[Number(i)]) : ending(String(values[Number(i)]), endings.split('|'))));

/** A sentence or a label in the current language. */
export function say(text: string, ...values: (string | number)[]): string {
  if (!words) return fill(text, values);
  const found = words.texts[text];
  if (found === undefined && /\p{L}/u.test(text)) untranslated.add(text);
  return fill(found ?? text, values);
}

/** The same for what may well be the same in every language, such as the name of an artist. */
export const sayIfKnown = (text: string): string => words?.texts[text] ?? text;

/** What something in the sky is called, or a part of the way there. */
export function skyName(name: string): string {
  if (!words) return name;
  const known = words.sky[name] ?? words.texts[name];
  if (known !== undefined) return known;
  for (const [pattern, text] of words.patterns) if (pattern.test(name)) return name.replace(pattern, text);
  return name;
}

/** What a place on the ground is called. */
export const groundName = (name: string): string => words?.ground[name] ?? name;
/** The same on another body than Earth, where every place goes by its official name. Only a spot without one is put into words. */
export const spotName = (name: string): string => (name.startsWith('a spot on ') ? groundName(name) : name);
/** What a constellation is called, and the same to say what is in it. */
export const figureName = (name: string): string => words?.figures[name]?.[0] ?? name;
export const inFigure = (name: string): string => words?.figures[name]?.[1] ?? name;

export const length = (metres: number): string => {
  const text = formatLength(metres);
  return words ? words.length(text) : text;
};

/** A speed, given in metres per second. It is only rough, because anything finer changes too fast to be read. */
export function pace(metres: number): string {
  if (metres < 1) return `${number(metres < 0.05 ? 0 : metres, 1)} m/s`;
  const text = formatLength(Number(metres.toPrecision(2))).replace(/light-years?/, 'ly');
  return `${words ? words.length(text) : text}/s`;
}

/** A number with exactly so many digits after the point. */
export const fixed = (value: number, digits: number): string => (current === 'lt' ? value.toFixed(digits).replace('.', ',') : value.toFixed(digits));

const formats = new Map<string, Intl.NumberFormat>();
/** A number as it is written in the current language, with at most so many digits that say something. */
export function number(value: number, digits = 21): string {
  const key = `${current}${digits}`;
  let format = formats.get(key);
  // Making one takes far longer than using it.
  if (!format) formats.set(key, (format = new Intl.NumberFormat(LOCALES[current], { maximumSignificantDigits: digits })));
  return format.format(value);
}

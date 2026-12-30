import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { formatLength } from '@universe/engine';
import { EARTH_PLACES, HOMESTEAD, METHODS, YEAR } from '@universe/layers';
import { SPEEDS } from './clock';
import { SOURCES } from './credits';
import { ROOF_WORDS, TRUTHS } from './details';
import { EXPLANATIONS as ENGLISH } from './explained/english';
import { EXPLANATIONS as LITHUANIAN_EXPLANATIONS } from './explained/lithuanian';
import { ageText, HEATS, heatText, LENGTH_NAMES, SHORT_LENGTH_NAMES, SLIDER_NAMES, TIMES } from './historyPanel';
import { STORIES } from './stories';
import { HINTS, NOTES, TOUCH_HINTS } from './hud';
import { fixed, groundName, inFigure, length, number, say, skyName, speak } from './language';
import { LITHUANIAN } from './lithuanian';
import * as SPACE from './spaceMovements';
import { ELEMENTS, INSIDE_STEPS, THINGS } from './things';

// Some of the texts are beside code that asks the browser about its screen.
vi.hoisted(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => {} }) }));

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const hasWords = (text: string) => /\p{L}/u.test(text);
const { texts } = LITHUANIAN;

/** Those that are not in Lithuanian yet. */
const missing = (all: Iterable<string | null | undefined>) => [...new Set(all)].filter((text) => text && hasWords(text) && texts[text] === undefined);
/** What is filled in, such as {0}. */
const holes = (text: string) => [...new Set(text.match(/\{\d\}/g))].sort().join();

describe('Lithuanian', () => {
  beforeAll(() => speak('lt'));
  afterAll(() => speak('en'));

  it('has everything that the code writes out', () => {
    const found: string[] = [];
    for (const file of readdirSync(new URL('.', import.meta.url)).filter((name) => /(?<!\.test)\.ts$/.test(name) && name !== 'language.ts')) {
      for (const [, , text] of read(file).matchAll(/\bsay\(\s*(['"`])((?:\\.|(?!\1).)*)\1/gs)) if (!text!.includes('${')) found.push(text!.replace(/\\(.)/g, '$1'));
    }
    expect(found.length).toBeGreaterThan(100);
    expect(missing(found)).toEqual([]);
  });

  it('has everything on the page itself', () => {
    const page = read('../index.html').replace(/^.*<body>|<script.*$/gs, '').replace(/<button[^>]*id="language".*?<\/button>/s, '').replaceAll('&nbsp;', ' ');
    const written = [...page.matchAll(/>([^<]+)</g)].map(([, text]) => text!.trim().replace(/\s+/g, ' '));
    const hidden = [...page.matchAll(/ (?:aria-label|title|placeholder)="([^"]+)"/g)].map(([, text]) => text!);
    expect(written.length + hidden.length).toBeGreaterThan(60);
    expect(missing([...written, ...hidden])).toEqual([]);
  });

  it('has everything about the things to zoom into and what is inside an atom', () => {
    const said = THINGS.flatMap(({ label, title, places, steps, about, facts, pair, known, roles, also }) => [
      label, title, ...places, ...steps.flatMap(({ place, note, motion, still }) => [place, note, still, motion?.pace, motion?.text]), about, ...facts.flat(), pair[0], known, ...Object.values(roles), ...also,
    ]);
    const inside = Object.values(INSIDE_STEPS).flatMap(({ note, motion }) => [note, motion?.pace, motion?.text]);
    const parts = THINGS.flatMap(({ crystal }) => [...crystal.data.atoms.map((row) => row[4] as string | undefined), ...(crystal.data.kinds ?? []).map(([, part]) => part)]);
    expect(missing([...said, ...inside, ...parts, ...Object.values(ELEMENTS)])).toEqual([]);
    const atoms = Object.values(ELEMENTS).flatMap((name) => [`${name[0]!.toUpperCase()}${name.slice(1)} atom`, `Nucleus of ${name}`]);
    expect(missing(atoms)).toEqual([]);
  });

  it('has everything about what moves in space', () => {
    const { PACES, GALAXY_PACE, ...rest } = SPACE;
    const said = Object.values(rest).flatMap((texts) => (typeof texts === 'string' ? [texts] : Object.values(texts)));
    expect(said.length).toBeGreaterThan(20);
    expect(missing([...said, ...PACES.map(([name]) => name), GALAXY_PACE[0]])).toEqual([]);
    // The phone tests show that the longest one, about the Sun, still fits on a small screen.
    for (const text of said) for (const shown of [text, texts[text]!]) expect(shown.length, shown).toBeLessThanOrEqual(345);
  });

  it('has everything about the history of the universe', () => {
    expect(missing([...Object.values(STORIES).flatMap(({ chapters, marks, since, sinceToday, told }) => [...chapters.flatMap(({ title, text, why, note }) => [title, text, why, note]), ...marks.map(([, text]) => text), since, sinceToday, told]), ...[...TIMES, ...HEATS].map(([, text]) => text), ...Object.values(LENGTH_NAMES), ...Object.values(SHORT_LENGTH_NAMES)])).toEqual([]);
    expect(missing(['after the Big Bang', 'after the Big Bang: today', 'all that can be seen is {0} across', 'all that can be seen today was {0} across', 'Where the Sun will be', 'Today', '{0} ago', 'a day had {0} {0:hour|hours}', ...Object.values(SLIDER_NAMES)])).toEqual([]);
    expect(EARTH_PLACES.map((name) => [name, skyName(name)]).filter(([name, shown]) => name === shown)).toEqual([['Vilnius', 'Vilnius']]);
    expect([1e-12, 5e-6, 1, 1200, 370_000 * YEAR, 3.5e9 * YEAR].map((age) => ageText(age))).toEqual(['1 trilijoninė sekundės dalis', '5 milijoninės sekundės dalys', '1 sekundė', '20 minučių', '370\u00a0000 metų', '3,5 mlrd. metų']);
    expect([5.6e15, 2970, 2.7255].map(heatText)).toEqual(['5,6 kvadrilijono laipsnių', '2\u00a0700 °C', '−270 °C']);
  });

  it('has everything about the homestead, the sources and the view', () => {
    expect(missing([HOMESTEAD.about, ...Object.values(ROOF_WORDS)])).toEqual([]);
    expect(missing([...Object.values(SOURCES).map(({ use }) => use), ...Object.values(TRUTHS), ...METHODS, ...SPEEDS.map(([name]) => name)])).toEqual([]);
    expect(missing([...Object.values(HINTS), ...Object.values(TOUCH_HINTS), ...Object.values(NOTES).map(([, note]) => note)])).toEqual([]);
    expect(groundName(HOMESTEAD.name)).toBe(HOMESTEAD.localName);
  });

  it('fills in the same things as English, and leaves nothing half translated', () => {
    for (const [english, shown] of Object.entries(texts)) {
      expect(holes(shown), english).toBe(holes(english));
      expect(shown.trim(), english).not.toBe('');
      // A sentence stays a sentence, so that two of them can follow each other.
      if (/[a-z]\.$/.test(english)) expect(shown, english).toMatch(/\.$/);
      expect(shown, english).not.toMatch(/(?<!\p{L})(the|and|of|with|is|are)(?!\p{L})/u);
    }
  });

  it('explains the same things in both languages', () => {
    expect(Object.keys(LITHUANIAN_EXPLANATIONS).sort()).toEqual(Object.keys(ENGLISH).sort());
    for (const all of [ENGLISH, LITHUANIAN_EXPLANATIONS]) for (const [topic, [text]] of Object.entries(all)) expect(text, topic).toMatch(/^[„“]?[\p{Lu}\d].{80,}[.!?]$/su);
  });

  it('writes numbers and lengths as they are written in Lithuania', () => {
    expect([0.00000000028, 0.5, 1.5, 3_470_000, 4.25 * 9.4607e15, 21 * 9.4607e15, 2.44e6 * 9.4607e15, 13.8e9 * 9.4607e15].map((metres) => [formatLength(metres), length(metres)])).toEqual([
      ['0.28 nm', '0,28 nm'],
      ['500 mm', '500 mm'],
      ['1.5 m', '1,5 m'],
      ['3,470 km', '3\u00a0470 km'],
      ['4.25 light-years', '4,25 šviesmečio'],
      ['21 light-years', '21 šviesmetis'],
      ['2.44 million light-years', '2,44 mln. šviesmečių'],
      ['13.8 billion light-years', '13,8 mlrd. šviesmečių'],
    ]);
    expect([fixed(0.281, 3), number(12345.6), number(1234.5, 2)]).toEqual(['0,281', '12\u00a0345,6', '1\u00a0200']);
  });

  it('knows names that are made up of others', () => {
    expect(['Path of Mars', 'Path of TRAPPIST-1 e', 'Virgo Cluster', 'Inside an oxygen atom', 'the nucleus of a sodium atom', 'Sirius', 'Ukdah'].map(skyName)).toEqual([
      'Marso orbita', 'Planetos TRAPPIST-1 e orbita', 'Mergelės spiečius', 'Deguonies atomo viduje', 'natrio atomo branduolys', 'Sirijus', 'Ukdah',
    ]);
    expect(say('Star in {0}', inFigure('Orion'))).toBe('Žvaigždė Oriono žvaigždyne');
  });
});

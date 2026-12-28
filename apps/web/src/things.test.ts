import { existsSync, readdirSync, statSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lives } from '@universe/layers';
import { SOURCES } from './credits';
import { ATOMS_FROM } from './garden';
import { ELEMENTS, STANDS, stepAt, THINGS, type ThingFacts } from './things';

const FILES = new URL('../public/things/', import.meta.url);
const file = (name: string) => new URL(name, FILES);
const NAMES = THINGS.map((thing) => [thing.name, thing] as const);

describe('the things to zoom into', () => {
  it('are twenty-one, each with a name of its own', () => {
    expect(THINGS.map(({ name }) => name).sort()).toEqual(['apple', 'barrel', 'blood', 'brain', 'concrete', 'fence', 'glass', 'grass', 'hair', 'heap', 'heart', 'iron', 'kidney', 'leaf', 'lung', 'panel', 'petal', 'rock', 'salt', 'sand', 'white']);
    expect(new Set(THINGS.map(({ label }) => label)).size).toBe(THINGS.length);
    for (const { stand } of THINGS) expect(STANDS).toContain(stand);
  });

  it.each(NAMES)('say at every step whether it is real: %s', (_, { steps }) => {
    expect(steps[0]!.from).toBe(Infinity);
    expect(steps.at(-1)!.from).toBeLessThan(Math.log10(ATOMS_FROM) + 0.1);
    steps.forEach((step, i) => {
      if (i > 0) expect(step.from).toBeLessThan(steps[i - 1]!.from);
      expect(step.note.length).toBeGreaterThan(20);
      for (const key of step.sources) expect(SOURCES[key]).toBeDefined();
      // Whatever was measured has somebody to credit, and what is made up has not.
      if (step.truth === 'illustration') expect(step.sources).toEqual([]);
      else expect(step.sources.length).toBeGreaterThan(0);
    });
    expect(['stand-in', 'simulated']).toContain(steps.at(-1)!.truth);
    for (let log = 1; log > -10; log -= 0.1) expect(stepAt({ steps }, log)).toBeDefined();
  });

  it.each(NAMES)('either move, with an explanation, or say why nothing does: %s', (_, { steps, pictures, acts, life }) => {
    for (const { from, motion, still } of steps) {
      expect(Boolean(motion), `${from}`).not.toBe(Boolean(still));
      expect((motion?.text ?? still)!.length).toBeGreaterThan(20);
      for (const key of motion?.sources ?? []) expect(SOURCES[key]).toBeDefined();
    }
    // Whatever moves in a picture is explained while that fills the view, and so is what moves all of the thing.
    if (acts) expect(acts).toHaveLength(pictures.length);
    acts?.forEach((act, i) => {
      if (act) expect(stepAt({ steps }, Math.log10(0.5 * pictures[i]!.width * 1e-6)).motion, act).toBeDefined();
    });
    if (life) for (let log = 0; log > -8; log -= 0.05) if (lives(life, 10 ** log)) expect(stepAt({ steps }, log).motion, `${life} at ${log.toFixed(2)}`).toBeDefined();
  });

  it.each(NAMES)('have pictures that lie in each other, and come up when the words say so: %s', (_, { pictures, steps, depth }) => {
    pictures.forEach(({ width, file: name }, i) => {
      expect(existsSync(file(name))).toBe(true);
      if (i > 0) expect(width).toBeLessThan(pictures[i - 1]!.width / 3);
    });
    // The widest covers the whole opening.
    if (pictures[0]) expect(pictures[0].width).toBeGreaterThan((2 * depth) / Math.tan((25 * Math.PI) / 180));
    for (const { width } of pictures) {
      const nearest = Math.min(...steps.slice(1).map(({ from }) => Math.abs(from - Math.log10(1.6 * width * 1e-6))));
      expect(nearest).toBeLessThan(0.5);
    }
  });

  it.each(NAMES)('have something to say about each kind of atom: %s', (_, { crystal, roles }) => {
    for (const { element, part } of crystal.looks) {
      expect(ELEMENTS[element]).toBeDefined();
      expect(roles[`${element} ${part}`] ?? roles[part ?? ''] ?? roles[element], `${element} ${part}`).toBeDefined();
    }
  });

  it('come after the one that they are beside', () => {
    for (const [i, { beside, depth }] of THINGS.entries()) if (beside) expect(THINGS.slice(0, i).find(({ name }) => name === beside)?.depth).toBe(depth);
  });

  it('take far less than 50 MB for any one of them', () => {
    const used = new Set<string>();
    const size = ({ pictures, crystal, film, swings, scan }: ThingFacts) =>
      [...pictures.map((picture) => picture.file), ...(crystal.data.file ? [crystal.data.file] : []), ...(film ? [film] : []), ...(swings ? [swings] : []), ...(scan ? [scan.shape, scan.cut.file] : [])].reduce((sum, name) => (used.add(name), sum + statSync(file(name)).size), 0);
    for (const thing of THINGS) expect(size(thing), thing.name).toBeLessThan(2e6);
    // Nothing is left over from earlier versions.
    expect(readdirSync(FILES).sort()).toEqual([...used].sort());
  });

  it('keep clear of each other on the same stand', () => {
    for (const one of THINGS) {
      for (const other of THINGS) {
        if (one === other || one.stand !== other.stand) continue;
        const apart = one.spot.distanceTo(other.spot);
        // Both kinds of blood cells are in one drop, and there the openings are kept apart in another way.
        if (one.beside === other.name || other.beside === one.name) expect(apart).toBeGreaterThan(1.5 * 5e-3 * 0.34);
        else expect(apart, `${one.name} and ${other.name}`).toBeGreaterThan(0.3);
      }
      const area = one.grab ?? one.box;
      if (!area) continue;
      const from = one.spot.clone().sub(area.middle);
      // Its opening is within the part that can be clicked.
      expect(new Vector3(Math.abs(from.x), Math.abs(from.y), Math.abs(from.z)).sub(area.half).toArray().every((gap) => gap < 0.03), one.name).toBe(true);
    }
  });
});

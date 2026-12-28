import { describe, expect, it } from 'vitest';
import { curveAt, readMoves, Recording, type WebIndex } from '../src/cosmicWebFiles';

const INDEX: WebIndex = { side: 640, step: 0.1, doubling: 4, moments: 5, blocks: 2, few: 8, all: 16, places: 2, move: 0.5, cleared: [0.08, 0.17], near: { step: 0.05, few: 8, all: 16, each: 2, from: 60, to: 74 } };
const COUNT = 16 * 8;

/** Where a particle is at a moment: x, y, z and how dense it is there. */
const place = (particle: number, moment: number) => [particle * 40 + moment * moment * 7, 3000 - particle * moment, moment === 0 ? -200 : 6300 + particle, moment * 3 - (particle % 5)];

/** The files as the pipeline makes them. Particle 16 b + i is number i of block b. */
function file(part: 'few' | 'rest', moment: number): ArrayBuffer {
  const own = Array.from({ length: COUNT }, (_, i) => i).filter((i) => (part === 'few' ? i % 16 < 8 : i % 16 >= 8));
  const guess = (particle: number, axis: number) => (moment === 0 ? 0 : moment === 1 ? place(particle, 0)[axis]! : 2 * place(particle, moment - 1)[axis]! - place(particle, moment - 2)[axis]!);
  const far = new Uint8Array(new Int16Array([0, 1, 2].flatMap((axis) => own.map((particle) => place(particle, moment)[axis]! - guess(particle, axis)))).buffer);
  const dense = own.map((particle) => place(particle, moment)[3]! - (moment === 0 ? 0 : place(particle, moment - 1)[3]!));
  return new Uint8Array([...far.filter((_, i) => i % 2 === 0), ...far.filter((_, i) => i % 2 === 1), ...new Uint8Array(new Int8Array(dense).buffer)]).buffer;
}

describe('The recording of how matter gathered', () => {
  it('has every particle where the pipeline put it', () => {
    const recording = new Recording(INDEX);
    for (const [part, name] of [['few', 'few'], ['all', 'rest']] as const) for (let moment = 0; moment < 5; moment++) recording.add(part, file(name, moment));
    expect(recording.count).toBe(COUNT);
    for (let moment = 0; moment < 5; moment++) {
      const places = recording.moments[moment]!;
      const at = (number: number) => [...places.slice(number * 4, number * 4 + 4)];
      for (let block = 0; block < 8; block++) {
        // One in eight of the few stands with the first of all blocks.
        expect(at(block)).toEqual(place(16 * block, moment));
        for (let i = 1; i < 16; i++) expect(at(recording.start(block) + i - 1), `${block} ${i} ${moment}`).toEqual(place(16 * block + i, moment));
      }
    }
  });

  it('takes less room on phones, which only get the few', () => {
    const recording = new Recording(INDEX, INDEX.few);
    recording.add('few', file('few', 0));
    expect(recording.moments[0]!.length).toBe((COUNT / 2) * 4);
    expect([...recording.moments[0]!.slice(recording.start(7) * 4, recording.start(7) * 4 + 4)]).toEqual(place(113, 0));
  });

  it('does not take a file that is too short', () => {
    expect(() => new Recording(INDEX).add('few', new ArrayBuffer(5))).toThrow();
  });
});

describe('How far matter has moved', () => {
  it('is put together from what changed', () => {
    const way = (moment: number, axis: number, place: number) => (place - 4) * (axis + 1) * (5 - moment);
    const bytes = [0, 1, 2, 3].flatMap((moment) => [0, 1, 2].flatMap((axis) => Array.from({ length: 8 }, (_, place) => way(moment, axis, place) - (moment > 0 ? way(moment - 1, axis, place) : 0))));
    const found = readMoves(INDEX, new Int8Array(bytes).buffer);
    expect(found).toHaveLength(4);
    found.forEach((moves, moment) => expect([...moves]).toEqual(Array.from({ length: 8 }, (_, place) => [0, 1, 2].map((axis) => way(moment, axis, place)).concat(0)).flat()));
  });
});

describe('The curve between the moments', () => {
  const along = (grown: number, moments: number[]) => {
    const { first, shares } = curveAt(grown, moments.length);
    return shares.reduce((sum, share, i) => sum + (share === 0 ? 0 : share * moments[first + i]!), 0);
  };

  it('goes through all of them, and straight on where things move evenly', () => {
    const places = [3, 5, 4, 9, 20];
    places.forEach((at, i) => expect(along(i / 4, places)).toBeCloseTo(at, 12));
    for (let grown = 0; grown <= 1; grown += 0.01) expect(along(grown, [0, 2, 4, 6, 8])).toBeCloseTo(8 * grown, 10);
  });

  it('has no corners', () => {
    const places = [3, 5, 4, 9, 20];
    const speed = (grown: number) => (along(grown + 1e-6, places) - along(grown - 1e-6, places)) / 2e-6;
    for (const grown of [0.25, 0.5, 0.75]) expect(speed(grown + 2e-6)).toBeCloseTo(speed(grown - 2e-6), 1);
  });
});

import { FALL_BEGAN, FIRST_SOLIDS, TODAY, YEAR } from '@universe/layers';
import { describe, expect, it } from 'vitest';
import { chapterAt } from './chapters';
import { awayAt } from './shots';
import { STORIES } from './stories';

describe.each(Object.values(STORIES))('The history of the $name', (story) => {
  const { zero, first, last, ageOf, shareOf, chapters, marks, away, nearest } = story;

  it('has a slider that goes both ways and ends today', () => {
    expect((zero + last) / TODAY).toBeCloseTo(1, 9);
    expect(ageOf(0)).toBe(first);
    expect(ageOf(1)).toBe(last);
    for (let share = 0.01, before = first; share <= 1; share += 0.0101) {
      const age = ageOf(share);
      expect(age).toBeGreaterThan(before);
      expect(shareOf(age)).toBeCloseTo(share, 9);
      before = age;
    }
  });

  it('has chapters one after another, long enough to read', () => {
    expect(chapters[0]!.from).toBeCloseTo(first, 6);
    chapters.forEach(({ from, title, text, why }, i) => {
      const until = chapters[i + 1]?.from ?? last;
      expect(until).toBeGreaterThan(from);
      expect(chapterAt((from + until) / 2, chapters), title).toBe(i);
      // Some seconds of the ninety that it usually takes, but for the last one, where it stops. The first minutes of the universe are the shortest, and the Earth has the most to tell.
      if (i < chapters.length - 1) expect((shareOf(until) - shareOf(from)) * 90, title).toBeGreaterThan(story.name === 'universe' ? 1.8 : story.name === 'earth' ? 2 : 2.6);
      // It has room for three lines beside the age.
      expect(text.length, title).toBeLessThan(215);
      expect(why.length, title).toBeLessThanOrEqual(215);
      expect(why.length, title).toBeGreaterThan(80);
    });
  });

  it('is seen as a whole from places that go over into each other, none too near', () => {
    let before = awayAt(away, 0);
    for (let share = 0; share <= 1; share += 0.001) {
      const now = awayAt(away, share);
      expect(Math.abs(now - before)).toBeLessThan(0.05);
      expect(now).toBeGreaterThan(nearest);
      before = now;
    }
    expect(away.at(-1)![1]).toBe(awayAt(away, 1));
  });

  it('has colours on its slider, if it brings its own, from the beginning until today and in order', () => {
    if (!story.colours) return;
    const shares = story.colours.map(([age]) => shareOf(age));
    expect([shares[0], shares.at(-1)]).toEqual([0, 1]);
    shares.slice(1).forEach((share, i) => expect(share, story.colours![i + 1]![1]).toBeGreaterThan(shares[i]!));
  });

  it('has marks that do not cover each other', () => {
    marks.slice(1).forEach(([age], i) => expect(shareOf(age) - shareOf(marks[i]![0])).toBeGreaterThan(0.085));
  });
});

describe('The clock of the Solar System', () => {
  it('starts with its cloud', () => {
    expect(STORIES.system.zero).toBe(FALL_BEGAN);
    expect((TODAY - STORIES.system.zero - FIRST_SOLIDS) / YEAR / 1e6).toBeCloseTo(4567.3, 1);
  });
});

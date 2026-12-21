import { describe, expect, it } from 'vitest';
import { chordLengths, chordPlaceIn, holdsIn, placeIn } from './tuneBars';
import type { Written } from '../types/song';

// Where a measure falls in a laid section when its chords are of different lengths (AUDIO_OVERHAUL_GROUNDWORK §1.6;
// the plan's Task 18). A chord is `lengths[c]` holds long, one where no length is written.

const HOLDS = [1, 2, 4] as const;
const START = 7;

/** A section of `count` chords, with `lengths` written on its progression where given. */
const sectionOf = (count: number, lengths?: readonly number[]) => {
  const written: Written = { key: 'A', roles: Array.from({ length: count }, () => 'I') };
  return {
    chords: Array.from({ length: count }, (_, c) => `chord ${c}`),
    written: lengths ? { ...written, lengths } : written,
  };
};

/** The oracle: every bar of one pass, laid out chord by chord, each chord's bars counted from its own first. */
const passOf = (lengths: readonly number[], hold: number) =>
  lengths.flatMap((length, chord) => Array.from({ length: length * hold }, (_, bar) => ({ chord, bar })));

describe('chordLengths and holdsIn (§1.6)', () => {
  it('reads the written lengths, and sums them to the holds in a pass', () => {
    expect(chordLengths(sectionOf(3, [2, 1, 1]))).toEqual([2, 1, 1]);
    expect(holdsIn(sectionOf(3, [2, 1, 1]))).toBe(4);
    expect(chordLengths(sectionOf(2, [4, 1]))).toEqual([4, 1]);
    expect(holdsIn(sectionOf(2, [4, 1]))).toBe(5);
  });

  it('counts a chord one hold where no length is written: on the progression, or no progression at all', () => {
    expect(chordLengths(sectionOf(3))).toEqual([1, 1, 1]);
    expect(holdsIn(sectionOf(3))).toBe(3);
    expect(holdsIn({ chords: ['a', 'b', 'c', 'd'] })).toBe(4);
  });
});

describe('placeIn (§1.6): the chord a measure plays and the bar inside it', () => {
  for (const lengths of [[2, 1, 1], [4, 1]]) {
    for (const hold of HOLDS) {
      it(`with lengths [${lengths}] at a hold of ${hold}, on every measure of two passes`, () => {
        const section = sectionOf(lengths.length, lengths);
        const pass = passOf(lengths, hold);
        for (let m = 0; m < 2 * pass.length; m += 1) {
          expect(placeIn(section, { start: START, hold }, START + m), `bar ${m}`).toEqual(pass[m % pass.length]);
        }
      });
    }
  }

  it('with [2, 1, 1] at a hold of 2: chord 0 for four bars, then chords 1 and 2 for two each, then round again', () => {
    const section = sectionOf(3, [2, 1, 1]);
    const at = (m: number) => placeIn(section, { start: START, hold: 2 }, START + m);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(at)).toEqual([
      { chord: 0, bar: 0 },
      { chord: 0, bar: 1 },
      { chord: 0, bar: 2 },
      { chord: 0, bar: 3 },
      { chord: 1, bar: 0 },
      { chord: 1, bar: 1 },
      { chord: 2, bar: 0 },
      { chord: 2, bar: 1 },
      { chord: 0, bar: 0 },
    ]);
  });

  it('with no lengths gives what [1, 1, …] gives, on every measure of two passes at every hold', () => {
    const ones = sectionOf(4, [1, 1, 1, 1]);
    for (const hold of HOLDS) {
      for (let m = 0; m < 2 * 4 * hold; m += 1) {
        const want = placeIn(ones, { start: START, hold }, START + m);
        expect(placeIn(sectionOf(4), { start: START, hold }, START + m), `hold ${hold}, bar ${m}`).toEqual(want);
        expect(placeIn({ chords: ['a', 'b', 'c', 'd'] }, { start: START, hold }, START + m)).toEqual(want);
      }
    }
  });

  it('before the section s first bar, its first chord, bar 0', () => {
    const section = sectionOf(3, [2, 1, 1]);
    for (const hold of HOLDS) {
      expect(placeIn(section, { start: START, hold }, START - 1)).toEqual({ chord: 0, bar: 0 });
      expect(placeIn(section, { start: START, hold }, 0)).toEqual({ chord: 0, bar: 0 });
    }
  });

  it('chordPlaceIn is its chord', () => {
    const section = sectionOf(2, [4, 1]);
    for (const hold of HOLDS) {
      for (let m = -1; m < 2 * 5 * hold; m += 1) {
        expect(chordPlaceIn(section, { start: START, hold }, START + m)).toBe(
          placeIn(section, { start: START, hold }, START + m).chord
        );
      }
    }
  });
});

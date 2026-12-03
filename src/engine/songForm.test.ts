import { describe, expect, it } from 'vitest';

import { holdFor, passChoices, sectionBars } from './songForm';
import { PROGRESSIONS } from '../data/songTables';
import type { SectionType } from '../types/song';

// The song form (docs/specs/SONG_FORM.md). Pure: a world's key and the measure, the tempo and the companies handed in.

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Seconds a bar lasts: four beats. */
const barSeconds = (bpm: number) => 240 / bpm;

describe('holdFor (spec §1.4, the hold table)', () => {
  // [tempo, hold, seconds one chord lasts], as §1.4's table has them.
  const TABLE: [number, 1 | 2 | 4, number][] = [
    [20, 1, 12],
    [25, 1, 9.6],
    [30, 1, 8],
    [59, 1, 4.1],
    [60, 2, 8],
    [119, 2, 4.0],
    [120, 4, 8],
    [160, 4, 6],
    [200, 4, 4.8],
  ];

  it.each(TABLE)('at %i BPM a chord holds %i bar(s) and lasts %f s', (bpm, hold, seconds) => {
    expect(holdFor(bpm)).toBe(hold);
    expect(holdFor(bpm) * barSeconds(bpm)).toBeCloseTo(seconds, 1);
  });

  it('changes on the thresholds, not either side of them: 59.99 is 1, 60 is 2, 119.99 is 2, 120 is 4', () => {
    expect(holdFor(59.99)).toBe(1);
    expect(holdFor(60)).toBe(2);
    expect(holdFor(119.99)).toBe(2);
    expect(holdFor(120)).toBe(4);
  });

  it('from 30 BPM up a chord lasts 4 to 8 seconds, at every whole tempo to 200', () => {
    for (let bpm = 30; bpm <= 200; bpm += 1) {
      const seconds = holdFor(bpm) * barSeconds(bpm);
      expect(seconds, `${bpm} BPM`).toBeGreaterThanOrEqual(4);
      expect(seconds, `${bpm} BPM`).toBeLessThanOrEqual(8);
    }
  });
});

describe('passChoices (spec §1.4, the passes table)', () => {
  it.each(['verse', 'chorus'] as const)('a %s may draw 2 or 3 passes on a progression of more than four chords', (type) => {
    expect(passChoices(type, 5)).toEqual([2, 3]);
    expect(passChoices(type, 6)).toEqual([2, 3]);
  });

  it.each(['verse', 'chorus'] as const)('a %s may draw 3 or 4 passes on a progression of four chords or fewer', (type) => {
    expect(passChoices(type, 4)).toEqual([3, 4]);
    expect(passChoices(type, 2)).toEqual([3, 4]);
    expect(passChoices(type, 1)).toEqual([3, 4]);
  });

  it.each([
    ['bridge', 2],
    ['intro', 2],
    ['outro', 1],
    ['verseIntro', 1],
    ['verseOutro', 1],
    ['chorusIntro', 1],
    ['chorusOutro', 1],
  ] as const)('a %s has %i pass(es), whatever its length', (type, passes) => {
    for (const chords of [2, 4, 5]) expect(passChoices(type, chords)).toEqual([passes]);
  });

  it('hands back a list the caller cannot use to change the next answer', () => {
    const first = passChoices('verse', 5) as number[];
    try {
      first.push(9);
      first[0] = 9;
    } catch {
      // A frozen list is fine too.
    }
    expect(passChoices('verse', 5)).toEqual([2, 3]);
  });
});

describe('sectionBars (spec §1.4)', () => {
  it('is its chords times its hold times its passes', () => {
    expect(sectionBars(4, 1, 3)).toBe(12);
    expect(sectionBars(5, 2, 2)).toBe(20);
    expect(sectionBars(2, 4, 1)).toBe(8);
    expect(sectionBars(3, 2, 2)).toBe(12);
  });

  // §1.4's second table: with the drafted progressions, each section type's chords (chords x passes) at 4 and at 8
  // seconds a chord.
  it.each([
    ['intro', [6], 24, 48],
    ['verse', [10, 12, 15, 16], 40, 128],
    ['chorus', [12, 16], 48, 128],
    ['bridge', [8], 32, 64],
    ['outro', [4], 16, 32],
    ['verseIntro', [2], 8, 16],
    ['verseOutro', [2], 8, 16],
    ['chorusIntro', [2], 8, 16],
    ['chorusOutro', [2], 8, 16],
  ] as const)('a %s plays %j chords, %i to %i s', (type: SectionType, chordCounts, shortest, longest) => {
    const counts = new Set<number>();
    for (const p of PROGRESSIONS.filter((q) => q.sections.includes(type))) {
      for (const passes of passChoices(type, p.chords.length)) counts.add(sectionBars(p.chords.length, 1, passes));
    }
    expect([...counts].sort((a, b) => a - b)).toEqual(chordCounts);
    expect(Math.min(...counts) * 4).toBe(shortest);
    expect(Math.max(...counts) * 8).toBe(longest);
  });
});

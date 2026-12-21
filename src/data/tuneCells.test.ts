import { describe, expect, it } from 'vitest';

import { cellNotes, meterGroups, strongBeats } from './tuneCells';
import type { TuneCellName } from './tuneTables';

// A cell's notes (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.4, §5.1): each its first slot and its length, in order.
// The starts and lengths are written out by hand from the spec's table, so a reader that drops, merges or misplaces a
// note is caught whatever shape the table is written in.

const EXPECTED: Record<TuneCellName, { starts: number[]; lengths: number[] }> = {
  walk: { starts: [0, 4, 8, 12], lengths: [4, 4, 4, 4] },
  'long-short-short': { starts: [0, 8, 12], lengths: [8, 4, 4] },
  'short-short-long': { starts: [0, 4, 8], lengths: [4, 4, 8] },
  dotted: { starts: [0, 6, 8, 12], lengths: [6, 2, 4, 4] },
  'dotted-long': { starts: [0, 6, 8], lengths: [6, 2, 8] },
  'run-up': { starts: [0, 2, 4, 8], lengths: [2, 2, 4, 8] },
  turn: { starts: [0, 4, 6, 8], lengths: [4, 2, 2, 8] },
  skip: { starts: [0, 2, 4, 8, 10, 12], lengths: [2, 2, 4, 2, 2, 4] },
  push: { starts: [0, 4, 6, 8, 12], lengths: [4, 2, 2, 4, 4] },
  lilt: { starts: [0, 6, 8, 14], lengths: [6, 2, 6, 2] },
};

describe('cellNotes', () => {
  it.each(Object.keys(EXPECTED) as TuneCellName[])('%s: each note its first slot and its length', (name) => {
    const notes = cellNotes(name);
    expect(notes.map((note) => note.slot)).toEqual(EXPECTED[name].starts);
    expect(notes.map((note) => note.slots)).toEqual(EXPECTED[name].lengths);
  });

  it('dotted: slots 0, 6, 8 and 12, lengths 6, 2, 4 and 4', () => {
    expect(cellNotes('dotted')).toEqual([
      { slot: 0, slots: 6 },
      { slot: 6, slots: 2 },
      { slot: 8, slots: 4 },
      { slot: 12, slots: 4 },
    ]);
  });
});

// A measure's groups (§1.4): four beats are two groups of two. Any other count is the meter work's to decide, so it
// throws rather than hand that work a guess (spec §7.1, ruling 6).
describe('meterGroups', () => {
  it('four beats: two groups of two', () => {
    expect(meterGroups(4)).toEqual([2, 2]);
  });

  it.each([3, 5, 6])('%i beats: throws, the meter work decides', (beats) => {
    expect(() => meterGroups(beats)).toThrow();
  });
});

// The strong beats (§1.4): the first beat of each of the measure's groups, counted from 0. Four beats are beats 1 and 3.
describe('strongBeats', () => {
  it('four beats: beats 0 and 2', () => {
    expect(strongBeats(4)).toEqual([0, 2]);
  });
});

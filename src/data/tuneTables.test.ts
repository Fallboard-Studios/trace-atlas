import { describe, expect, it } from 'vitest';

import { TUNE_CELLS, TUNE_FORMS } from './tuneTables';
import type { TuneCellName, TuneFamily } from './tuneTables';
import { TUNE_SLOTS_PER_BEAT, meterGroups } from './tuneCells';
import { BEATS_PER_MEASURE, TUNE_SLOTS_PER_CHORD } from '../constants';

// The tune's written rows (docs/specs/THE_SINGER.md §1.4, §1.5, §4, §5.1; a cell's groups,
// docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.4). The rows are a first cut (spec §7.3); these cases hold what every
// table must, run on the live table, so a struck or added row is checked as it lands. This file and tuneCells.ts are
// the only readers of a cell's groups; every other reader goes through cellNotes.

const CELL_NAMES = Object.keys(TUNE_CELLS) as TuneCellName[];
const FAMILIES = Object.keys(TUNE_FORMS) as TuneFamily[];
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** Every note length of `name`, its groups run together. */
const lengthsOf = (name: TuneCellName): number[] => TUNE_CELLS[name].flat();

/** The slot each note of `name` starts on. */
const startsOf = (name: TuneCellName) => {
  const lengths = lengthsOf(name);
  return lengths.map((_, i) => sum(lengths.slice(0, i)));
};

describe('TUNE_CELLS', () => {
  it('holds ten cells, no two the same rhythm', () => {
    expect(CELL_NAMES).toHaveLength(10);
    const rhythms = new Set(CELL_NAMES.map((name) => lengthsOf(name).join(' ')));
    expect(rhythms.size).toBe(10);
  });

  it.each(CELL_NAMES)('%s: notes of 2, 4, 6 or 8 slots filling a chord', (name) => {
    const lengths = lengthsOf(name);
    expect(lengths.length).toBeGreaterThan(0);
    for (const length of lengths) expect([2, 4, 6, 8]).toContain(length);
    expect(sum(lengths)).toBe(TUNE_SLOTS_PER_CHORD);
  });

  it.each(CELL_NAMES)('%s: one to three different lengths', (name) => {
    const lengths = new Set(lengthsOf(name));
    expect(lengths.size).toBeGreaterThanOrEqual(1);
    expect(lengths.size).toBeLessThanOrEqual(3);
  });

  it.each(CELL_NAMES)('%s: every group adds up to whole beats', (name) => {
    for (const group of TUNE_CELLS[name]) {
      expect(group.length).toBeGreaterThan(0);
      expect(sum(group) % TUNE_SLOTS_PER_BEAT).toBe(0);
    }
  });

  it.each(CELL_NAMES)("%s: its groups, in beats, are the measure's groups", (name) => {
    const beats = TUNE_CELLS[name].map((group) => sum(group) / TUNE_SLOTS_PER_BEAT);
    expect(beats).toEqual(meterGroups(BEATS_PER_MEASURE));
  });

  it('every note starts on an even slot', () => {
    for (const name of CELL_NAMES) {
      for (const start of startsOf(name)) expect(start % 2).toBe(0);
    }
  });
});

describe('TUNE_FORMS', () => {
  it('holds the four families', () => {
    expect(FAMILIES.sort()).toEqual(['answer', 'halves', 'middle', 'sentence']);
  });

  it.each(FAMILIES)(
    '%s: a form for two, three and four passes, a letter a pass, ending home',
    (family) => {
      const forms = TUNE_FORMS[family];
      expect(Object.keys(forms).map(Number).sort()).toEqual([2, 3, 4]);
      for (const passes of [2, 3, 4] as const) {
        const form = forms[passes];
        expect(form).toHaveLength(passes);
        expect(form).toMatch(/^[aAbB]+$/);
        expect(form.at(-1)).toMatch(/[AB]/);
      }
    }
  );

  it.each(FAMILIES)('%s: its three forms end on the same letter', (family) => {
    const forms = TUNE_FORMS[family];
    expect(new Set([forms[2].at(-1), forms[3].at(-1), forms[4].at(-1)]).size).toBe(1);
  });
});

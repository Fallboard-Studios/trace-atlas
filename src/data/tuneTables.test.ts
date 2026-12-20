import { describe, expect, it } from 'vitest';

import { TUNE_CELLS, TUNE_FORMS } from './tuneTables';
import type { TuneCellName, TuneFamily } from './tuneTables';
import {
  TUNE_AGAIN_SAME_ODDS,
  TUNE_KIND_ODDS,
  TUNE_LANDING_SLOTS,
  TUNE_LEAP_ODDS,
  TUNE_LEAP_STEPS,
  TUNE_MOVE_ODDS,
  TUNE_SLOTS_PER_CHORD,
  TUNE_START_ODDS,
  TUNE_WINDOW,
} from '../constants';

// The tune's written rows (docs/specs/THE_SINGER.md §1.4, §1.5, §4, §5.1). The rows are a first cut (spec §7.3);
// these cases hold what every table must, run on the live table, so a struck or added row is checked as it lands.

const CELL_NAMES = Object.keys(TUNE_CELLS) as TuneCellName[];
const FAMILIES = Object.keys(TUNE_FORMS) as TuneFamily[];
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** The slot each note of `cell` starts on. */
const startsOf = (cell: readonly number[]) => cell.map((_, i) => sum(cell.slice(0, i)));

describe('TUNE_CELLS', () => {
  it('holds ten cells, no two the same rhythm', () => {
    expect(CELL_NAMES).toHaveLength(10);
    const rhythms = new Set(CELL_NAMES.map((name) => TUNE_CELLS[name].join(' ')));
    expect(rhythms.size).toBe(10);
  });

  it.each(CELL_NAMES)('%s: notes of 2, 4, 6 or 8 slots filling a chord', (name) => {
    const cell = TUNE_CELLS[name];
    expect(cell.length).toBeGreaterThan(0);
    for (const length of cell) expect([2, 4, 6, 8]).toContain(length);
    expect(sum(cell)).toBe(TUNE_SLOTS_PER_CHORD);
  });

  it.each(CELL_NAMES)('%s: one to three different lengths', (name) => {
    const lengths = new Set(TUNE_CELLS[name]);
    expect(lengths.size).toBeGreaterThanOrEqual(1);
    expect(lengths.size).toBeLessThanOrEqual(3);
  });

  it.each(CELL_NAMES)('%s: a note starts on the chord middle, so none crosses it', (name) => {
    expect(startsOf(TUNE_CELLS[name])).toContain(TUNE_SLOTS_PER_CHORD / 2);
  });

  it('every note starts on an even slot', () => {
    for (const name of CELL_NAMES) {
      for (const start of startsOf(TUNE_CELLS[name])) expect(start % 2).toBe(0);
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

describe('the tune numbers', () => {
  it('the first note odds add up to 1', () => {
    expect(TUNE_START_ODDS).toHaveLength(3);
    expect(sum(TUNE_START_ODDS)).toBeCloseTo(1, 10);
  });

  it('the move odds are one row of five moves adding up to 1', () => {
    expect(TUNE_MOVE_ODDS).toHaveLength(5);
    expect(sum(TUNE_MOVE_ODDS)).toBeCloseTo(1, 10);
  });

  it('the figure walks: a step down or up each 0.35, the same note 0.1, a skip either way 0.1 (spec §1.4, rule 5)', () => {
    expect(TUNE_MOVE_ODDS).toEqual([0.35, 0.1, 0.35, 0.1, 0.1]);
  });

  it('the kind odds add up to 1: moved up 0.35, moved down 0.15, again 0.25, inverted 0.25 (spec §1.4, rule 3)', () => {
    expect(TUNE_KIND_ODDS).toEqual([0.35, 0.15, 0.25, 0.25]);
    expect(sum(TUNE_KIND_ODDS)).toBeCloseTo(1, 10);
  });

  it('the shift is three steps (a fourth) under 0.8, else four (a fifth); an again idea starts on the same note under 0.5 (spec §1.4, rule 7)', () => {
    expect(TUNE_LEAP_STEPS).toEqual({ fourth: 3, fifth: 4 });
    expect(TUNE_LEAP_ODDS).toEqual({ fourth: 0.8 });
    expect(TUNE_AGAIN_SAME_ODDS).toBe(0.5);
  });

  it('the window reaches both ways and the landing leaves half a chord to breathe', () => {
    expect(TUNE_WINDOW.behind).toBeGreaterThan(0);
    expect(TUNE_WINDOW.ahead).toBeGreaterThan(0);
    expect(TUNE_LANDING_SLOTS * 2).toBe(TUNE_SLOTS_PER_CHORD);
  });
});

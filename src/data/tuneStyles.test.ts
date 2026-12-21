import { describe, expect, it } from 'vitest';

import { cellNotes } from './tuneCells';
import { TUNE_CELLS, TUNE_FORMS } from './tuneTables';
import { styleOf, TUNE_STYLES } from './tuneStyles';
import type { TuneStyle } from './tuneStyles';
import { TUNE_SLOTS_PER_CHORD } from '../constants';

// The style record (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2, §5.1; plan docs/tasks/AUDIO_OVERHAUL_GROUNDWORK.md
// Task 5): each record is drawable, and Hymn holds the whole table in its key order.

describe('Task 5: TUNE_STYLES', () => {
  it.each(Object.values(TUNE_STYLES))('$id names only real cells and families', (style) => {
    expect(style.cells.length).toBeGreaterThan(0);
    expect(style.families.length).toBeGreaterThan(0);
    for (const cell of style.cells) expect(Object.keys(TUNE_CELLS)).toContain(cell);
    for (const family of style.families) expect(Object.keys(TUNE_FORMS)).toContain(family);
  });

  it.each(Object.values(TUNE_STYLES))('$id: its cells hold two note counts or more', (style) => {
    const counts = new Set(style.cells.map((cell) => cellNotes(cell).length));
    expect(counts.size).toBeGreaterThanOrEqual(2);
  });

  // Task 6 (§5.1 row 4): a draw laid end to end covers every place, and a two-way draw's one odds leaves the other.
  it.each(Object.values(TUNE_STYLES))('$id: its odds add to 1', (style) => {
    const sum = (odds: readonly number[]) => odds.reduce((a, b) => a + b, 0);
    expect(sum(style.startOdds)).toBeCloseTo(1, 10);
    expect(sum(style.moveOdds)).toBeCloseTo(1, 10);
    expect(sum(style.kindOdds)).toBeCloseTo(1, 10);
    for (const odds of [style.leapOdds.fourth, style.againSameOdds, style.varyOdds.last]) {
      expect(odds).toBeGreaterThanOrEqual(0);
      expect(odds).toBeLessThanOrEqual(1);
    }
  });

  it('each record is filed under its own id', () => {
    for (const [key, style] of Object.entries(TUNE_STYLES)) expect(style.id).toBe(key);
  });

  // The review of Tasks 5 to 10: the record is as fixed as the constants it replaced. Each write below is to a copy, so
  // the real table is never touched; the type check fails on a write it allows.
  it('a record and the table cannot be written to', () => {
    const hymn: TuneStyle = { ...TUNE_STYLES.hymn };
    // @ts-expect-error - a style's id is read-only
    hymn.id = 'hymn';
    // @ts-expect-error - a style's numbers are read-only
    hymn.halfCloseSlots = 8;
    const table: typeof TUNE_STYLES = { ...TUNE_STYLES };
    // @ts-expect-error - the table's records are read-only (the record written is of the table's own type)
    table.hymn = TUNE_STYLES.hymn;
    expect(TUNE_STYLES.hymn.halfCloseSlots).toBe(4);
  });
});

describe('Task 5: styleOf', () => {
  it("styleOf('hymn') is Hymn's record", () => {
    expect(styleOf('hymn')).toBe(TUNE_STYLES.hymn);
  });

  it("Hymn's lists are the whole of the tables, in their key order", () => {
    expect(TUNE_STYLES.hymn.cells).toEqual(Object.keys(TUNE_CELLS));
    expect(TUNE_STYLES.hymn.families).toEqual(Object.keys(TUNE_FORMS));
  });
});

// Hymn's numbers in one home (the review of Tasks 5 to 10): moved here from tuneTables.test.ts and tuneMaker.test.ts.
// Their odds adding to 1 is the case above, for every record.
describe("Hymn's numbers", () => {
  const HYMN = TUNE_STYLES.hymn;

  it('the figure walks: a step down or up each 0.35, the same note 0.1, a skip either way 0.1 (THE_PITCH_WALK §1.4, rule 5)', () => {
    expect(HYMN.moveOdds).toEqual([0.35, 0.1, 0.35, 0.1, 0.1]);
  });

  it('the kinds: moved up 0.35, moved down 0.15, again 0.25, inverted 0.25 (THE_PITCH_WALK §1.4, rule 3)', () => {
    expect(HYMN.kindOdds).toEqual([0.35, 0.15, 0.25, 0.25]);
  });

  it('the shift is three steps (a fourth) under 0.8, else four (a fifth); an again idea starts on the same note under 0.5 (THE_PITCH_WALK §1.4, rule 7)', () => {
    expect(HYMN.leapSteps).toEqual({ fourth: 3, fifth: 4 });
    expect(HYMN.leapOdds).toEqual({ fourth: 0.8 });
    expect(HYMN.againSameOdds).toBe(0.5);
  });

  it('the window is nineteen semitones, four behind and fifteen ahead, and A keeps two under the top', () => {
    expect(HYMN.window).toEqual({ behind: 4, ahead: 15 });
    expect(HYMN.aHeadroom).toBe(2);
  });

  // The sweep's breath check reads the chord's middle, not landingSlots (spec §7.3): this holds the two together.
  it('the landing leaves half a chord to breathe', () => {
    expect(HYMN.landingSlots * 2).toBe(TUNE_SLOTS_PER_CHORD);
  });
});

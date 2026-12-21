import { describe, expect, it } from 'vitest';

import { TUNE_CELLS, TUNE_FORMS } from './tuneTables';
import { styleOf, TUNE_STYLES } from './tuneStyles';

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
    const counts = new Set(style.cells.map((cell) => TUNE_CELLS[cell].length));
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

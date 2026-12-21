// ========================================
// A CELL'S NOTES (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.4)
// ========================================
// Pure: what a cell of tuneTables.ts plays, worked out from its written row. Every reader of a cell's notes, a test's
// too, reads them here, so the row's shape is known only here, in tuneTables.ts and in tuneTables.test.ts.
import { TUNE_CELLS } from './tuneTables';
import type { TuneCellName } from './tuneTables';

/** One note of a cell: its first slot, counted from the chord's first, and its length in slots. */
export interface CellNote {
  slot: number;
  slots: number;
}

/** The notes of the cell `name` in order, each its first slot and its length. */
export function cellNotes(name: TuneCellName): readonly CellNote[] {
  const notes: CellNote[] = [];
  let slot = 0;
  for (const slots of TUNE_CELLS[name]) {
    notes.push({ slot, slots });
    slot += slots;
  }
  return notes;
}

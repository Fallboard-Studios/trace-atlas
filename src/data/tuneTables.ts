// ========================================
// THE TUNE'S TABLES (docs/specs/THE_SINGER.md §1.4, §1.5, §4)
// ========================================
// Written rows only: no pitch, no display text and nothing that computes. A cell is a chord's rhythm in slots (a slot
// is a sixteenth of a chord, whatever the tempo, spec §1.3); a form is a family's letters by pass count. Every row is
// a first cut, Claude's (spec §7.3); Gate T strikes or adds rows. tuneMaker.ts reads the table.

/** A group (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.4): note lengths in slots, in order, adding up to whole beats.
 *  A note may run across a beat's start inside its group and may not run out of it. */
export type TuneGroup = readonly number[];

/** A rhythm cell (spec §1.4): one chord's groups in order. Their beats are the measure's groups (meterGroups in
 *  tuneCells.ts), so a group's first note starts on a strong beat. Each note is 2, 4, 6 or 8 slots. Read a cell's
 *  notes through cellNotes in tuneCells.ts. */
export type TuneCell = readonly TuneGroup[];

/** The ten cells (spec §1.4). At a hold of 1 a slot is a sixteenth: `walk` reads as four quarters. */
export const TUNE_CELLS = {
  walk: [
    [4, 4],
    [4, 4],
  ],
  'long-short-short': [[8], [4, 4]],
  'short-short-long': [[4, 4], [8]],
  dotted: [
    [6, 2],
    [4, 4],
  ],
  'dotted-long': [[6, 2], [8]],
  'run-up': [[2, 2, 4], [8]],
  turn: [[4, 2, 2], [8]],
  skip: [
    [2, 2, 4],
    [2, 2, 4],
  ],
  push: [
    [4, 2, 2],
    [4, 4],
  ],
  lilt: [
    [6, 2],
    [6, 2],
  ],
} as const satisfies Record<string, TuneCell>;

/** A cell's name. */
export type TuneCellName = keyof typeof TUNE_CELLS;

/** A family's forms by pass count (spec §1.5): a letter a pass, `a` and `b` ending in the air, `A` and `B` home. A
 *  family's three forms end on the same letter. */
export const TUNE_FORMS = {
  sentence: { 2: 'aB', 3: 'aaB', 4: 'aabB' },
  answer: { 2: 'aA', 3: 'aaA', 4: 'aAaA' },
  middle: { 2: 'aA', 3: 'abA', 4: 'aAbA' },
  halves: { 2: 'aB', 3: 'aAB', 4: 'aAbB' },
} as const satisfies Record<string, Record<2 | 3 | 4, string>>;

/** A family's name. */
export type TuneFamily = keyof typeof TUNE_FORMS;

// ========================================
// A CELL'S NOTES (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.4)
// ========================================
// Pure: what a cell of tuneTables.ts plays, worked out from its written groups, and the measure's groups the cells
// are held to. Every reader of a cell's notes, a test's too, reads them here, so the groups' shape is known only here,
// in tuneTables.ts and in tuneTables.test.ts.
import { TUNE_CELLS } from './tuneTables';
import type { TuneCellName } from './tuneTables';
import { BEATS_PER_MEASURE, TUNE_SLOTS_PER_CHORD } from '../constants';

/** A beat's slots at a hold of 1, where a chord is a measure: its slots shared over the measure's beats. At a hold of
 *  2 or 4 a chord is that many measures, so this many slots are 2 or 4 beats of the clock: a beat of the chord, not
 *  of real time. */
export const TUNE_SLOTS_PER_BEAT = TUNE_SLOTS_PER_CHORD / BEATS_PER_MEASURE;

/** The beats of each group of a measure of `beats` beats, in order: four is two groups of two. Any other count throws:
 *  what it answers is the meter work's to decide, not a guess left for it to inherit (spec §7.1, ruling 6). */
export function meterGroups(beats: number): readonly number[] {
  if (beats !== BEATS_PER_MEASURE) {
    throw new Error(`meterGroups: ${beats} beats has no groups yet; the meter work decides (Q6)`);
  }
  return [beats / 2, beats / 2];
}

/** The strong beats of a measure of `beats` beats: the first beat of each of its groups (meterGroups), counted from 0.
 *  Four is beats 0 and 2. */
export function strongBeats(beats: number): readonly number[] {
  let beat = 0;
  return meterGroups(beats).map((group) => {
    const first = beat;
    beat += group;
    return first;
  });
}

/** One note of a cell: its first slot, counted from the chord's first, and its length in slots. */
export interface CellNote {
  slot: number;
  slots: number;
}

/** The notes of the cell `name` in order, each its first slot and its length. The slot runs on across the groups. */
export function cellNotes(name: TuneCellName): readonly CellNote[] {
  const notes: CellNote[] = [];
  let slot = 0;
  for (const group of TUNE_CELLS[name]) {
    for (const slots of group) {
      notes.push({ slot, slots });
      slot += slots;
    }
  }
  return notes;
}

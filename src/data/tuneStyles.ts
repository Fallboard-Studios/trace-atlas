// ========================================
// THE TUNE STYLES (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2)
// ========================================
// Written rows only, as tuneTables.ts: what a kind of tune is written by, keyed by the song character that picks it. A
// field lands with the function that reads it (the plan's Architecture Decisions); Hymn's values are today's, each
// copied as it stands. tuneMaker.ts reads the record.
import type { TuneCellName, TuneFamily } from './tuneTables';
import type { SongCharacter } from '../types/song';

/** A kind of tune (spec §1.2): the cells and form families it may draw. `tuneCells` picks by place in each list, so
 *  the order is part of the record. Its cells hold two note counts or more, as an idea's two cells must differ. */
export interface TuneStyle {
  id: SongCharacter;
  cells: readonly TuneCellName[];
  families: readonly TuneFamily[];
}

/** The styles by character. Hymn's lists are the whole of tuneTables.ts's two tables, in their key order. */
export const TUNE_STYLES: Record<SongCharacter, TuneStyle> = {
  hymn: {
    id: 'hymn',
    cells: [
      'walk',
      'long-short-short',
      'short-short-long',
      'dotted',
      'dotted-long',
      'run-up',
      'turn',
      'skip',
      'push',
      'lilt',
    ],
    families: ['sentence', 'answer', 'middle', 'halves'],
  },
};

/** The tune style of a song character. */
export function styleOf(character: SongCharacter): TuneStyle {
  return TUNE_STYLES[character];
}

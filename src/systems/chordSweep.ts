// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2)
// ========================================
// What a world's songs play, on paper: every section's chords, each chord's eight notes with the reason on each slot,
// and the checks that hold on them. Read from songOf and the chord table, nothing else: no store, no clock, no
// BeatClock, no Tone. The sweep slice reads today's tables (progression ids and chord-table rows, the reasons "as
// written"); the walk, recipe and dial slices widen what it reads. scripts/sketch/chordGrammar.harness.ts prints it.
import { PROGRESSIONS } from '../data/songTables';
import { CHORD_ROW_COUNT, chordRow, pitchClass } from '../engine/harmonySystem';
import { setlistSize, songOf } from '../engine/songForm';
import type { SectionType, SongEnding } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** Why a slot of a chord's eight holds its note. As written (the sweep slice): slots 0 to 2 the skeleton, 3 and 4 the
 *  colours, 5 to 7 the back. */
export type SlotReason = 'skeleton' | 'colour' | 'back';

/** One chord of a section: its place in the section, its chord-table row, its eight notes and a reason a slot. */
export interface SweepChord {
  place: number;
  row: number;
  notes: string[];
  reasons: SlotReason[];
}

/** One section of a song as the sweep reads it: its type, its label (today the progression id), its passes, the song
 *  ending or doubled chorus it is, and its chords in playing order (one pass's). */
export interface SweepSection {
  type: SectionType;
  label: string;
  passes: number;
  ending?: 'thin' | 'fade';
  doubled?: true;
  chords: SweepChord[];
}

/** One song of a world as the sweep reads it. */
export interface SweepSong {
  worldKey: string;
  songIndex: number;
  shapeId: string;
  ending: SongEnding;
  sections: SweepSection[];
}

/** A world's opener and one whole setlist. */
export interface SweepWorld {
  worldKey: string;
  songs: SweepSong[];
}

/** The reason on each slot, as written: the skeleton, the colours, the back. */
const AS_WRITTEN: readonly SlotReason[] = [
  'skeleton',
  'skeleton',
  'skeleton',
  'colour',
  'colour',
  'back',
  'back',
  'back',
];

/** The rows of the progression `id`; none for an id the table lacks. */
const rowsOf = (id: string): readonly number[] =>
  PROGRESSIONS.find((p) => p.id === id)?.chords ?? [];

/** Song `songIndex` of `worldKey` as the sweep reads it: each section's progression id, passes and rows. A copy. */
export function sweepSong(worldKey: string, songIndex: number): SweepSong {
  const song = songOf(worldKey, songIndex);
  return {
    worldKey,
    songIndex,
    shapeId: song.shapeId,
    ending: song.ending,
    sections: song.sections.map((section) => ({
      type: section.type,
      label: section.progressionId,
      passes: section.passes,
      ...(section.ending ? { ending: section.ending } : {}),
      ...(section.doubled ? { doubled: section.doubled } : {}),
      chords: rowsOf(section.progressionId).map((row, place) => ({
        place,
        row,
        notes: chordRow(row),
        reasons: [...AS_WRITTEN],
      })),
    })),
  };
}

/** The opener and every song of the setlist of `worldKey`, in order. */
export function sweepWorld(worldKey: string): SweepWorld {
  return {
    worldKey,
    songs: Array.from({ length: 1 + setlistSize(worldKey) }, (_, i) => sweepSong(worldKey, i)),
  };
}

// ========================================
// THE CHECKS
// ========================================

/** The checks of the sweep slice: eight names a row, each name spelt with one kind of accidental, four to six
 *  distinct notes, and the row one of the chord table's. */
export type SweepCheck = 'eight' | 'spelling' | 'distinct' | 'row';

/** One failed check, by world, song, section (its place in the song) and chord (its place in the section). */
export interface SweepFault {
  worldKey: string;
  songIndex: number;
  section: number;
  type: SectionType;
  chord: number;
  check: SweepCheck;
  detail: string;
}

/** A row's notes: eight. */
const ROW_NOTES = 8;
/** Distinct pitch classes a row may hold: four to six (today's twelve rows hold four, five or six). */
const DISTINCT_MIN = 4;
const DISTINCT_MAX = 6;

/** A note name: a letter A to G, then only sharps or only flats. */
const NOTE_NAME = /^[A-G](#*|b*)$/;

/** What is wrong with `chord`'s row, check by check, in the order the checks are listed. */
function chordFaults(chord: SweepChord): { check: SweepCheck; detail: string }[] {
  const faults: { check: SweepCheck; detail: string }[] = [];
  const notes = chord.notes.join(' ');
  if (chord.notes.length !== ROW_NOTES)
    faults.push({
      check: 'eight',
      detail: `${chord.notes.length} notes, not ${ROW_NOTES}: ${notes}`,
    });
  const misspelt = chord.notes.filter((name) => !NOTE_NAME.test(name));
  if (misspelt.length > 0)
    faults.push({
      check: 'spelling',
      detail: `not a letter with one kind of accidental: ${misspelt.join(' ')}`,
    });
  const distinct = new Set(chord.notes.map(pitchClass)).size;
  if (distinct < DISTINCT_MIN || distinct > DISTINCT_MAX) {
    faults.push({
      check: 'distinct',
      detail: `${distinct} distinct notes, not ${DISTINCT_MIN} to ${DISTINCT_MAX}: ${notes}`,
    });
  }
  if (!Number.isInteger(chord.row) || chord.row < 0 || chord.row >= CHORD_ROW_COUNT) {
    faults.push({
      check: 'row',
      detail: `row ${chord.row} is not a row of the chord table (0 to ${CHORD_ROW_COUNT - 1})`,
    });
  }
  return faults;
}

/** Every check that fails on `song`, by section and chord in playing order. Empty when all hold. */
export function sweepChecks(song: SweepSong): SweepFault[] {
  return song.sections.flatMap((section, s) =>
    section.chords.flatMap((chord, c) =>
      chordFaults(chord).map((fault) => ({
        worldKey: song.worldKey,
        songIndex: song.songIndex,
        section: s,
        type: section.type,
        chord: c,
        ...fault,
      }))
    )
  );
}

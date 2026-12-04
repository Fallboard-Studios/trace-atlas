// The song form's types (docs/specs/SONG_FORM.md §4). Tables hold ids and chord-table row numbers only; a section
// laid out on its first bar is plain JSON, live state on the locale like `docking`, never saved, linked or shown.

/** The nine section types (spec §1.5). */
export type SectionType =
  | 'intro'
  | 'verseIntro'
  | 'verse'
  | 'verseOutro'
  | 'chorusIntro'
  | 'chorus'
  | 'chorusOutro'
  | 'bridge'
  | 'outro';

/** The four groups a song casts from (spec §1.7). */
export type CastRole = 'verse' | 'chorus' | 'bridge' | 'elsewhere';

/** The way a song map runs from its first point to its last (docs/specs/HOW_BUSY.md §1.3): low to high, one rating
 *  held, or high to low. A theme weights the pick ('song.direction', bandKeys.ts). */
export type SongDirection = 'climb' | 'level' | 'fall';

/** Rows of the chord table in playing order, and the section types it can go in (spec §1.3). */
export interface Progression {
  id: string;
  chords: readonly number[];
  sections: readonly SectionType[];
}

/** A written song order (spec §1.5). */
export interface SongShape {
  id: string;
  sections: readonly SectionType[];
}

/** Who a section type has out (spec §1.7): groups of its own, or the players of the section beside it. */
export type CastRow = { out: readonly CastRole[] } | { borrows: 'next' | 'before' };

/** One section of a song as its slot drew it (spec §1.6): its type, its progression and its passes. */
export interface SongSection {
  type: SectionType;
  progressionId: string;
  passes: number;
}

/** A song as the world's key draws it (spec §1.6): its shape, each section's draws, and its gap in whole seconds. */
export interface Song {
  shapeId: string;
  sections: readonly SongSection[];
  gapSeconds: number;
}

/** A section as it was laid out on its first bar (spec §1.8). Plain JSON. */
export interface LaidSection {
  /** Its place in the song's shape; one past the last is the gap. */
  index: number;
  /** The measure of its first bar. */
  start: number;
  bars: number;
  /** Bars a chord holds in it: the tempo's, read on its first bar. */
  hold: 1 | 2 | 4;
  /** The robots it has out, from the companies as they stood on its first bar. */
  cast: string[];
}

/** Where a world is in its setlist (spec §1.11). Live state like `docking`: never saved, linked or shown. */
export interface SongState {
  /** Songs begun since the world started; 0 is the opener. */
  songIndex: number;
  section: LaidSection;
}

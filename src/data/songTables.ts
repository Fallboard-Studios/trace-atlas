// ========================================
// THE SONG FORM'S TABLES (docs/specs/SONG_FORM.md §1.3, §1.5, §1.7)
// ========================================
// Ids and chord-table row numbers only: no letter and no display text. A chord is a row of harmonySystem.ts's table
// (chordRow), so a progression never stores a pitch (CLAUDE.md, Melody Logic). Every row here is a first cut that
// Crawford left unstruck on 2026-12-02; Gate A may move one. Stage 4 adds rows; it does not change the shapes.
import type { CastRow, Progression, SectionType, SongShape } from '../types/song';

/**
 * The twelve progressions (spec §1.3), each cut from the chord table: its rows in playing order and the section types
 * it can go in. The chord names in the comments are a reading of each row's eight notes.
 */
export const PROGRESSIONS: readonly Progression[] = [
  /** C · C sus · Dm7 · G: stays near home and ends on G, which leads back to C. */
  { id: 'home-walk', chords: [0, 1, 2, 4], sections: ['verse'] },
  /** C · Dm7 · G7/F · G · Am11: the table's own opening run less one row; the long one. */
  { id: 'long-climb', chords: [0, 2, 3, 4, 5], sections: ['verse'] },
  /** C · G · Am11 · C sus: home, five, six, four. */
  { id: 'lift', chords: [0, 4, 5, 1], sections: ['chorus'] },
  /** C · B♭ · A♭ · G: steps down through the flat chords and lands on G. */
  { id: 'flat-side', chords: [0, 6, 8, 4], sections: ['chorus'] },
  /** B♭ · B♭ sus · A♭ · D♭: rows 6 to 9 as the table has them, away from home. */
  { id: 'far-side', chords: [6, 7, 8, 9], sections: ['bridge'] },
  /** A♭ · D♭ · B9 · E7: rows 8 to 11 as the table has them, the way back to C. */
  { id: 'turn-home', chords: [8, 9, 10, 11], sections: ['bridge'] },
  /** C · C sus · G: sets up home and leaves on G. */
  { id: 'open', chords: [0, 1, 4], sections: ['intro'] },
  /** Dm7 · G · C sus · C: ends on home, the sus resolving on the last chord. */
  { id: 'close', chords: [2, 4, 1, 0], sections: ['outro'] },
  /** G7/F · G: two chords that pull to C. */
  { id: 'pre-verse', chords: [3, 4], sections: ['verseIntro'] },
  /** Dm7 · G7/F: a lift into the chorus. */
  { id: 'pre-chorus', chords: [2, 3], sections: ['verseOutro', 'chorusIntro'] },
  /** B9 · E7: the table's last two rows, which lead to C. */
  { id: 'turnaround', chords: [10, 11], sections: ['chorusIntro'] },
  /** C sus · C: comes to rest after a chorus. */
  { id: 'settle', chords: [1, 0], sections: ['chorusOutro'] },
];

/** The opener (spec §1.5): song 0 of every world, played once, never a setlist slot. Starts on its intro (Q2). */
export const OPENER: SongShape = {
  id: 'opener',
  sections: ['intro', 'chorus', 'verse', 'chorus', 'outro'],
};

/**
 * The three shapes a setlist deals round (spec §1.5, §1.6). No shape plays a small section type: those are the
 * connectors the chord grammar writes at a join only as needed (docs/specs/CHORD_GRAMMAR.md §1.7). `back-to-verse`
 * opens cold on its verse (CHORD_GRAMMAR Q8).
 */
export const SHAPES: readonly SongShape[] = [
  { id: 'two-verses', sections: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'outro'] },
  { id: 'bridge', sections: ['intro', 'verse', 'chorus', 'bridge', 'chorus', 'outro'] },
  { id: 'back-to-verse', sections: ['verse', 'chorus', 'verse', 'outro'] },
];

/**
 * Who each section type has out (spec §1.7's first table): a group of its own, or the players of the section beside
 * it. A borrower borrows the groups, read fresh on its own first bar (§7.1 A19). The short sections and the outro
 * borrow, so nobody comes out for a section shorter than the trip home.
 */
export const CAST_ROWS: Readonly<Record<SectionType, CastRow>> = {
  intro: { out: ['elsewhere'] },
  verseIntro: { borrows: 'next' },
  verse: { out: ['verse'] },
  verseOutro: { borrows: 'before' },
  chorusIntro: { borrows: 'next' },
  chorus: { out: ['chorus'] },
  chorusOutro: { borrows: 'before' },
  bridge: { out: ['bridge'] },
  outro: { borrows: 'before' },
};

/** A section type's row of the section-map table (docs/specs/HOW_BUSY.md §1.4), in ratings. */
export interface MapRow {
  /** How far its centre sits from the song map there: over it or under it. */
  lean: number;
  /** The band its tilt is drawn in, least then most: how far its last point sits above its first. */
  tilt: readonly [number, number];
}

/**
 * How each section type sits on its song's map (docs/specs/HOW_BUSY.md §1.4's table): an intro starts under the song
 * and builds in, a verse is a little under and usually rising, a chorus is over the song and holding, a bridge goes
 * either way, an outro winds down. A type with no row is a small section: it draws nothing and its map joins the
 * sections either side of it. First cuts, each Claude's; that spec's Gate A measures them.
 */
export const MAP_ROWS: Readonly<Partial<Record<SectionType, MapRow>>> = {
  intro: { lean: -10, tilt: [0, 20] },
  verse: { lean: -5, tilt: [-5, 20] },
  chorus: { lean: 10, tilt: [-5, 10] },
  bridge: { lean: -5, tilt: [-20, 20] },
  outro: { lean: -10, tilt: [-25, 0] },
};

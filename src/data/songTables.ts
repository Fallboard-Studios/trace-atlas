// ========================================
// THE SONG FORM'S TABLES (docs/specs/SONG_FORM.md §1.5, §1.7)
// ========================================
// Ids only: no letter and no display text. A song's chords are walked from the chord grammar's roles table
// (chordRoles.ts, docs/specs/CHORD_GRAMMAR.md), never written here. The progressions this file held went with the
// deal (CHORD_GRAMMAR, the plan's Task 13).
import type { CastRow, SectionType, SongShape } from '../types/song';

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

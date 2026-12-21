// ========================================
// THE TUNE STYLES (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2)
// ========================================
// Written rows only, as tuneTables.ts: what a kind of tune is written by, keyed by the song character that picks it. A
// field lands with the function that reads it (the plan's Architecture Decisions); Hymn's values are today's, each
// copied as it stands. tuneMaker.ts reads the record. Hymn's numbers are first cuts (roadmap 103), each Claude's unless
// marked Crawford's; Gate W kept them.
import type { TuneCellName, TuneFamily } from './tuneTables';
import type { SongCharacter } from '../types/song';

/** A kind of tune (spec §1.2): the cells and form families it may draw, and the numbers an idea's body is written by
 *  (docs/specs/THE_PITCH_WALK.md §1.4's rules; docs/reference/TUNE_SHEET.md#how-an-idea-is-written). `tuneCells` picks
 *  by place in each list, so the order is part of the record. Its cells hold two note counts or more, as an idea's two
 *  cells must differ. A draw laid end to end (`oddsIndex`) adds to 1. Read-only throughout, as the constants it
 *  replaced were. */
export interface TuneStyle {
  readonly id: SongCharacter;
  readonly cells: readonly TuneCellName[];
  readonly families: readonly TuneFamily[];
  /** An idea's first note (rule 2), one draw laid end to end: the first chord's third (or fourth), its fifth, its root. */
  readonly startOdds: readonly [number, number, number];
  /** A move in the figure (rule 5), one draw laid end to end, in the order one step down, the same note, one step up,
   *  a skip down, a skip up, on the chord's step scale. Hymn's steps are 0.35 each. */
  readonly moveOdds: readonly [number, number, number, number, number];
  /** An idea's kind (rule 3; Hymn's Crawford's, Q6c), one draw laid end to end, in the order moved up, moved down,
   *  again, inverted. The kind sets the second half's start and, for moved down alone, the direction. */
  readonly kindOdds: readonly [number, number, number, number];
  /** The shift of a moved idea (rule 7), in steps on the chord's step scale: a fourth or a fifth (Hymn's three steps and
   *  four). One draw: a fourth under `leapOdds.fourth`, else a fifth. The fifth's is also the room a moved figure keeps
   *  from its window's end. */
  readonly leapSteps: { readonly fourth: number; readonly fifth: number };
  /** The draw over `leapSteps` (rule 7): a moved idea shifts a fourth this often, else a fifth. */
  readonly leapOdds: { readonly fourth: number };
  /** An idea that plays again starts its second half on the same note this often, else on the chord's core tone
   *  nearest the figure's first note (rule 7). */
  readonly againSameOdds: number;
  /** The variation (rule 8): the body's last statement has one note changed by one step, this often its last note,
   *  else one between its first and its last. An `again` idea takes no draw: its highest note moves up. */
  readonly varyOdds: { readonly last: number };
  /** The half close (rule 6): the first phrase's last chord is quiet for its last this many slots. */
  readonly halfCloseSlots: number;
  /** A flat idea (rule 10): one whose body and home landing span under this many semitones is drawn again, up to
   *  TUNE_REDRAWS_MAX times, then kept and marked `flat`. */
  readonly spanMin: number;
  /** The tune's one window round A's first note (rule 4; Hymn's Crawford's, Q8, nineteen semitones), in semitones:
   *  `behind` against A's direction, `ahead` its way. A, B and both landings keep inside it. */
  readonly window: { readonly behind: number; readonly ahead: number };
  /** The room an own-figure A keeps under the window's top (rule 4), in semitones, so B has room to be the high point. */
  readonly aHeadroom: number;
  /** A landing's length in slots (rule 9): one note on the last chord's first slot, this long; the rest of the chord
   *  is the breath. */
  readonly landingSlots: number;
  /** B is the swap (docs/specs/THE_PITCH_WALK.md §1.5; Hymn's Crawford's, Q9) under this draw, the first on B's
   *  stream: A with its halves' rhythms traded, the plain cell first and the busy cell second. Over it B is its own
   *  figure, and A keeps `aHeadroom`. */
  readonly bSwapOdds: number;
}

/** The styles by character. Hymn's lists are the whole of tuneTables.ts's two tables, in their key order; its numbers
 *  are those the TUNE_ constants of the same names held until roadmap 105 moved them here, copied as they stood. */
export const TUNE_STYLES = {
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
    startOdds: [0.5, 0.35, 0.15],
    moveOdds: [0.35, 0.1, 0.35, 0.1, 0.1],
    kindOdds: [0.35, 0.15, 0.25, 0.25],
    leapSteps: { fourth: 3, fifth: 4 },
    leapOdds: { fourth: 0.8 },
    againSameOdds: 0.5,
    varyOdds: { last: 0.5 },
    halfCloseSlots: 4,
    spanMin: 5,
    window: { behind: 4, ahead: 15 },
    aHeadroom: 2,
    landingSlots: 8,
    bSwapOdds: 0.4,
  },
} as const satisfies Record<SongCharacter, TuneStyle>;

/** The tune style of a song character. */
export function styleOf(character: SongCharacter): TuneStyle {
  return TUNE_STYLES[character];
}

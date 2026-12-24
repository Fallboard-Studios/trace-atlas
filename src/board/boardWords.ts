// ========================================
// THE BOARD'S WORDS (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7, §7.1 Q4; plan Task 18)
// ========================================
// Every string the listening board shows, and nowhere else under src/board/. The board is a developer's page outside
// the content layer by ruling 4: its words live here, not in src/content/, so they never ship in the app's bundle.
// Pure; no React, no store.
import type { TuneStyle } from '../data/tuneStyles';
import type { TuneType } from '../engine/songSingers';
import type { DialName } from './boardRound';
import type { Mark } from './boardMarks';

/** A position of the rhythm strip (§1.5): a note's start, a position a note is held through, or a rest. */
export type StripKind = 'note' | 'held' | 'rest';

/** One chord of a strip as its text alternative reads it: the chord's name and its eight positions' kinds. */
export interface StripChordWords {
  readonly name: string;
  readonly kinds: readonly StripKind[];
}

/** `odds` as a whole percent. */
const percent = (odds: number): string => `${Math.round(odds * 100)}%`;

/** A set of odds as its named shares, in the style's own order: `step down 35%, same note 10%, …`. */
const shares =
  (names: readonly string[]) =>
  (odds: readonly number[]): string =>
    odds.map((weight, i) => `${names[i]} ${percent(weight)}`).join(', ');

/** Each dial a round may move (§1.4): its plain name and how a value of it is said. */
type DialWords = {
  readonly [D in DialName]: {
    readonly name: string;
    readonly say: (value: TuneStyle[D]) => string;
  };
};

export const BOARD_WORDS = {
  title: 'Listening board',

  /** The picks (Task 20). */
  picks: {
    song: 'Song',
    type: 'Section type',
    round: (style: string, round: number) => `${style} round ${round}`,
    types: { verse: 'verse', chorus: 'chorus', bridge: 'bridge' } satisfies Record<
      TuneType,
      string
    >,
  },

  /** The buttons. */
  buttons: {
    play: 'Play',
    /** The tune as written, on every bar (Task 21k, ruling 15). */
    undeveloped: 'Undeveloped',
    /** The tune as busy as development makes it, on every bar (Task 21k, ruling 15). */
    developed: 'Developed',
    replay: 'Replay',
    previous: 'Previous',
    next: 'Next',
    export: 'Export',
  },

  /** The marks (§1.7): one a row, pressing the same again clears it. */
  marks: { keep: 'Keep', bin: 'Bin', love: 'Love' } satisfies Record<Mark, string>,

  /** One row (Task 19). */
  row: {
    candidate: (number: number) => `Candidate ${number}`,
    centre: '(the centre)',
    centreValue: (value: string) => `centre: ${value}`,
    family: 'family',
    cells: (busy: string, plain: string) => `${busy} / ${plain}`,
    idea: { A: 'A', B: 'B' },
    swap: 'swap',
    flat: 'flat',
    low: 'low',
    redraws: (tries: number) => `redrawn ${tries}\u00D7`,
    faults: 'faults',
    note: (number: number) => `Note on candidate ${number}`,
    playing: 'playing',
    /** The status of a listen played another way than the song's (Task 21k). */
    playingWays: { plain: 'playing undeveloped', busiest: 'playing developed' },
  },

  /** Each dial's plain name and how its value is said (§1.7). */
  dials: {
    startOdds: { name: 'first note', say: shares(['third', 'fifth', 'root']) },
    moveOdds: {
      name: 'moves',
      say: shares(['step down', 'same note', 'step up', 'skip down', 'skip up']),
    },
    kindOdds: { name: 'kind', say: shares(['moved up', 'moved down', 'again', 'inverted']) },
    leapSteps: { name: 'shift in steps', say: (v) => `a fourth ${v.fourth}, a fifth ${v.fifth}` },
    leapOdds: { name: 'shift a fourth', say: (v) => percent(v.fourth) },
    againSameOdds: { name: 'again on the same note', say: percent },
    varyOdds: { name: 'vary the last note', say: (v) => percent(v.last) },
    halfCloseSlots: { name: 'half close', say: (n) => `${n} slots` },
    spanMin: { name: 'flat under', say: (n) => `${n} semitones` },
    window: { name: 'window', say: (v) => `${v.behind} down, ${v.ahead} up` },
    aHeadroom: { name: 'A\u2019s headroom', say: (n) => `${n} semitones` },
    landingSlots: { name: 'landing', say: (n) => `${n} slots` },
    bSwapOdds: { name: 'B the swap', say: percent },
  } satisfies DialWords as DialWords,

  /** The rhythm strip (§1.5): a glyph for each kind of position, so a start, a held position and a rest differ by
   *  shape and not by colour alone, and the strip's one text alternative. */
  strip: {
    glyphs: { note: '\u25CF', held: '\u2501', rest: '\u00B7' } satisfies Record<StripKind, string>,
    kinds: { note: 'start', held: 'held', rest: 'rest' } satisfies Record<StripKind, string>,
    label: (idea: 'A' | 'B', chords: readonly StripChordWords[]): string =>
      `${idea}\u2019s rhythm: ${chords
        .map(
          (chord) =>
            `${chord.name}, ${chord.kinds.map((kind) => BOARD_WORDS.strip.kinds[kind]).join(' ')}`
        )
        .join('; ')}`,
  },

  /** The faults' words (§1.4, candidateFaults): each names its dial. Moved here from boardRound.ts (plan Task 18). */
  faults: {
    oddsSum: (dial: DialName, sum: number) => `${dial}: the odds add to ${+sum.toFixed(4)}, not 1`,
    oddsNegative: (dial: DialName) => `${dial}: a weight is under 0`,
    oddsOutside: (dial: DialName, odds: number) => `${dial}: ${odds} is not between 0 and 1`,
    window: (room: number, need: number) =>
      `window: ahead less aHeadroom leaves ${room} semitones; a fifth's leap and a step need ${need}`,
    windowBehind: (behind: number, headroom: number) =>
      `window: behind ${behind} is under aHeadroom ${headroom}, so a moved-down idea's window sits below its first note`,
    cells: 'cells: fewer than two note counts, so an idea\u2019s two cells cannot differ',
    families: 'families: none to draw',
  },

  /** The empty states. */
  empty: {
    noSection: (song: number, type: string) => `Song ${song} plays no ${type}.`,
    noReading: 'No tune was written for this candidate.',
  },
};

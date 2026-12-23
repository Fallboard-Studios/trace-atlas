// ========================================
// A ROUND AND ITS CANDIDATES (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4)
// ========================================
// Pure: a round's shape, the candidates it gives and what is wrong with one. No React, no store, no engine state.
import { cellNotes } from '../data/tuneCells';
import type { TuneStyle } from '../data/tuneStyles';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { SongCharacter } from '../types/song';

/** A dial a round may move (§1.4): a numeric field of `TuneStyle`, a number or a record of numbers. */
export type DialName = Exclude<keyof TuneStyle, 'id' | 'cells' | 'families'>;

/** A dial's value, as the style holds it. */
export type DialValue = TuneStyle[DialName];

/** A range a dial is moved inside (§1.4): a number's low and high, or how far each weight of a set of odds may move. */
export type DialRange = { readonly min: number; readonly max: number } | { readonly spread: number };

/** One round (§1.4): the style it starts from, its number, each dial it moves (its centre and range), and the cells
 *  and families it gives whole in place of the style's, where it gives them. */
export interface BoardRound {
  readonly style: SongCharacter;
  readonly round: number;
  readonly dials: Partial<Record<DialName, { readonly centre: DialValue; readonly range: DialRange }>>;
  readonly cells?: readonly TuneCellName[];
  readonly families?: readonly TuneFamily[];
}

/** One of a round's eight candidates (§1.4): its number (1 to 8), whether it is the centre, the dials it moved and the
 *  values they took, the whole style it writes from, the stream its tune is written on, the key that names its
 *  values, and its faults (candidateFaults). Plain JSON. */
export interface BoardCandidate {
  readonly number: number;
  readonly centre: boolean;
  readonly dials: Partial<Record<DialName, DialValue>>;
  readonly style: TuneStyle;
  readonly stream: string;
  readonly key: string;
  readonly faults: readonly string[];
}

/** How far a set of odds may miss 1 and still add to it: float sums, not a round file's slip. */
const ODDS_TOLERANCE = 1e-9;

/** The semitones a step on a chord's step scale is counted at, for the window's room: a whole tone, a rough count. A
 *  step runs one to four semitones (docs/reference/TUNE_SHEET.md); where one runs wider, the figure narrows against
 *  its window's end, as writeBody's figureWindow allows. */
const STEP_SEMITONES = 2;

/** The faults' words (the board's own, §7.1 Q4): constants here until boardWords.ts lands (plan Task 18). Each names
 *  its dial. */
const FAULT_WORDS = {
  oddsSum: (dial: DialName, sum: number) => `${dial}: the odds add to ${+sum.toFixed(4)}, not 1`,
  oddsNegative: (dial: DialName) => `${dial}: a weight is under 0`,
  oddsOutside: (dial: DialName, odds: number) => `${dial}: ${odds} is not between 0 and 1`,
  window: (room: number, need: number) =>
    `window: ahead less aHeadroom leaves ${room} semitones; a fifth's leap and a step need ${need}`,
  windowBehind: (behind: number, headroom: number) =>
    `window: behind ${behind} is under aHeadroom ${headroom}, so a moved-down idea's window sits below its first note`,
  cells: 'cells: fewer than two note counts, so an idea\u2019s two cells cannot differ',
  families: 'families: none to draw',
} as const;

/**
 * What is wrong with `style` as a record the maker would write from (§1.4): each fault a plain string naming its dial,
 * none for a sound record. Hymn has none.
 *
 * - A set of odds laid end to end (`startOdds`, `moveOdds`, `kindOdds`) that does not add to 1 within a float's slip,
 *   or holds a weight under 0. A single odds (`leapOdds.fourth`, `againSameOdds`, `varyOdds.last`, `bSwapOdds`) is a
 *   draw against its rest, so it must lie between 0 and 1.
 * - A window with too little room. `tuneWindow` (tuneMaker.ts) puts `window.ahead` on the idea's way of A's first note,
 *   and `headroomWindow` takes `aHeadroom` off the top, so an idea moved up (the tightest kind) has `ahead - aHeadroom`
 *   semitones over its first note. Its second half starts `leapSteps.fifth` steps up and its second chord a step
 *   further (writeBody's rule 7), and the figure keeps that `leapSteps.fifth + 1` steps under the window's end
 *   (`figureWindow`). Counted at a whole tone a step, the room must be at least `2 * (leapSteps.fifth + 1)`: Hymn's
 *   15 - 2 = 13 against 10.
 * - A window with no room behind its headroom (plan Task 12a). For an idea moved down `tuneWindow` turns the window
 *   round, so `behind` is on its high side, and `headroomWindow` takes `aHeadroom` off that side: its top is
 *   `first + behind - aHeadroom`. So `behind` must be at least `aHeadroom`, or the window sits below the idea's own
 *   first note. No step over the first note is asked for: a first move against the direction with no room turns, as
 *   writeBody allows. Hymn's 4 against 2.
 * - A cells list whose cells hold fewer than two note counts (`cellNotes`), as an idea's two cells must differ.
 * - An empty families list.
 *
 * Each check asks that the value is sound, so one that is not a number (a set of odds scaled to 1 from all zeros, 0/0)
 * is a fault, never passed.
 */
export function candidateFaults(style: TuneStyle): string[] {
  const faults: string[] = [];

  const sets: readonly [DialName, readonly number[]][] = [
    ['startOdds', style.startOdds],
    ['moveOdds', style.moveOdds],
    ['kindOdds', style.kindOdds],
  ];
  for (const [dial, weights] of sets) {
    if (weights.some((weight) => weight < 0)) faults.push(FAULT_WORDS.oddsNegative(dial));
    const sum = weights.reduce((total, weight) => total + weight, 0);
    if (!(Math.abs(sum - 1) <= ODDS_TOLERANCE)) faults.push(FAULT_WORDS.oddsSum(dial, sum));
  }

  const singles: readonly [DialName, number][] = [
    ['leapOdds', style.leapOdds.fourth],
    ['againSameOdds', style.againSameOdds],
    ['varyOdds', style.varyOdds.last],
    ['bSwapOdds', style.bSwapOdds],
  ];
  for (const [dial, odds] of singles) {
    if (!(odds >= 0 && odds <= 1)) faults.push(FAULT_WORDS.oddsOutside(dial, odds));
  }

  const room = style.window.ahead - style.aHeadroom;
  const need = STEP_SEMITONES * (style.leapSteps.fifth + 1);
  if (!(room >= need)) faults.push(FAULT_WORDS.window(room, need));
  if (!(style.window.behind >= style.aHeadroom)) {
    faults.push(FAULT_WORDS.windowBehind(style.window.behind, style.aHeadroom));
  }

  const counts = new Set(style.cells.map((cell) => cellNotes(cell).length));
  if (counts.size < 2) faults.push(FAULT_WORDS.cells);

  if (style.families.length === 0) faults.push(FAULT_WORDS.families);

  return faults;
}

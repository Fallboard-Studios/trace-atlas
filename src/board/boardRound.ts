// ========================================
// A ROUND AND ITS CANDIDATES (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4)
// ========================================
// Pure: a round's shape, the candidates it gives and what is wrong with one. No React, no store, no engine state.
import alea from 'alea';
import { cellNotes } from '../data/tuneCells';
import { styleOf, type TuneStyle } from '../data/tuneStyles';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import { placeName } from '../engine/songMap';
import type { TuneType } from '../engine/songSingers';
import type { SongWhere } from '../engine/songWalks';
import type { SongCharacter } from '../types/song';

/** A dial a round may move (§1.4): a numeric field of `TuneStyle`, a number or a record of numbers. */
export type DialName = Exclude<keyof TuneStyle, 'id' | 'cells' | 'families'>;

/** A dial's value, as the style holds it. */
export type DialValue = TuneStyle[DialName];

/** A number's range (§1.4): drawn evenly between its low and high, both included. */
export type NumberRange = { readonly min: number; readonly max: number };

/** A set of odds' range (§1.4): how far each weight may move either way from its centre. */
export type SpreadRange = { readonly spread: number };

/** The range of a dial holding `V` (§1.4): a number's low and high; a set of odds' spread; and a record's (`window`,
 *  `leapOdds`, `varyOdds`, `leapSteps`) field by field, each a number's, so `window`'s `behind` and `ahead` have
 *  ranges of their own (plan Task 13). */
export type RangeOf<V> = V extends number
  ? NumberRange
  : V extends readonly number[]
    ? SpreadRange
    : { readonly [K in keyof V]: NumberRange };

/** A range a dial is moved inside (§1.4), of any dial's shape. */
export type DialRange = RangeOf<DialValue>;

/** The dials a round moves: for each, its centre (a value of the dial's own shape) and its range. */
export type RoundDials = {
  readonly [D in DialName]?: { readonly centre: TuneStyle[D]; readonly range: RangeOf<TuneStyle[D]> };
};

/** One round (§1.4): the style it starts from, its number, each dial it moves (its centre and range), and the cells
 *  and families it gives whole in place of the style's, where it gives them. */
export interface BoardRound {
  readonly style: SongCharacter;
  readonly round: number;
  readonly dials: RoundDials;
  readonly cells?: readonly TuneCellName[];
  readonly families?: readonly TuneFamily[];
}

/** Where a round's candidates are heard (§1.4): the world's key, the song's place in its setlist (songPlace), and the
 *  tune type the candidates are the tune of. */
export interface BoardWhere extends SongWhere {
  readonly type: TuneType;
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

// ========================================
// THE CANDIDATES (§1.4)
// ========================================

/** How many candidates a round gives (§1.4): the centre and seven drawn. */
const CANDIDATE_COUNT = 8;

/** Every dial in the order a candidate's draws are taken, each marked whole where it counts semitones, slots or steps
 *  (§1.4). A fixed order, so a round file's own key order moves no draw. */
const DIALS = {
  startOdds: { whole: false },
  moveOdds: { whole: false },
  kindOdds: { whole: false },
  leapSteps: { whole: true },
  leapOdds: { whole: false },
  againSameOdds: { whole: false },
  varyOdds: { whole: false },
  halfCloseSlots: { whole: true },
  spanMin: { whole: true },
  window: { whole: true },
  aHeadroom: { whole: true },
  landingSlots: { whole: true },
  bSwapOdds: { whole: false },
} as const satisfies Record<DialName, { readonly whole: boolean }>;

const DIAL_ORDER = Object.keys(DIALS) as DialName[];

/** A set of odds moved weight by weight by up to `spread` either way, floored at 0, then scaled to add to 1. A set
 *  floored to all zeros scales to NaN (0/0), which candidateFaults names. */
function movedOdds(centre: readonly number[], { spread }: SpreadRange, draw: () => number): number[] {
  const moved = centre.map((weight) => Math.max(0, weight + (draw() * 2 - 1) * spread));
  const sum = moved.reduce((total, weight) => total + weight, 0);
  return moved.map((weight) => weight / sum);
}

/** A number drawn evenly inside its range. A whole one picks each whole number from `min` to `max` alike, the ends
 *  included, so no end has half the chance a rounding would give it. */
function drawnNumber({ min, max }: NumberRange, whole: boolean, draw: () => number): number {
  if (!whole) return min + draw() * (max - min);
  const low = Math.ceil(min);
  const high = Math.floor(max);
  return Math.min(high, low + Math.floor(draw() * (high - low + 1)));
}

/** `dial` moved inside its range from its centre, by the shape the style holds it in: a number drawn, a set of odds
 *  moved, a record drawn field by field in the style's own field order. */
function movedDial(dial: DialName, centre: DialValue, range: DialRange, base: TuneStyle, draw: () => number): DialValue {
  const { whole } = DIALS[dial];
  if (typeof centre === 'number') return drawnNumber(range as NumberRange, whole, draw);
  if (Array.isArray(centre)) return movedOdds(centre, range as SpreadRange, draw) as unknown as DialValue;
  const fields = range as Readonly<Record<string, NumberRange>>;
  const moved = Object.keys(base[dial]).map((field) => [field, drawnNumber(fields[field], whole, draw)] as const);
  return Object.fromEntries(moved) as unknown as DialValue;
}

/** `value` as JSON with every record's keys in sorted order, so two records of the same values read the same. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const fields = Object.keys(record).sort();
    return `{${fields.map((field) => `${JSON.stringify(field)}:${stableJson(record[field])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** A short hash of `text`: 32-bit FNV-1a, eight hex digits. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * A round's eight candidates at `where` (§1.4), pure: a function of the round, the world's key, the place, the type
 * and each candidate's number, and nothing else.
 *
 * - Every candidate writes from `styleOf(round.style)` with the round's `cells` and `families`, where it gives them, in
 *   place of the style's. A dial the round does not name keeps the style's value.
 * - Candidate 1 is the centre: each named dial at its centre, on the type's own stream
 *   `<world>:song:<placeName(place)>:tune:<type>`, the one tunesFor writes it on (ruling 5a). A round whose centres
 *   are the style's own is the tune the world plays today.
 * - Candidates 2 to 8 have each named dial moved, in DIALS' order, on `alea('board:<world>:<style>:<round>:<n>')`; a
 *   set of odds weight by weight inside its spread, then scaled to add to 1; a number evenly inside its range, a whole
 *   one (`window`, `aHeadroom`, `spanMin`, the slots and steps) a whole number. Their tunes are written on the type's
 *   stream with `:board:<style>:<round>:<n>` added.
 * - Each candidate's `dials` are the named dials' values (the centres for candidate 1); its `key` a short hash of its
 *   whole style and its stream, so another value or another stream is another key and an edited round file never
 *   reads another's memo entry; its `faults` candidateFaults of its style.
 */
export function candidatesOf(round: BoardRound, where: BoardWhere): BoardCandidate[] {
  const base: TuneStyle = {
    ...styleOf(round.style),
    ...(round.cells && { cells: round.cells }),
    ...(round.families && { families: round.families }),
  };
  const named = DIAL_ORDER.filter((dial) => round.dials[dial] !== undefined);
  const dialOf = (dial: DialName) => round.dials[dial] as { centre: DialValue; range: DialRange };
  const ownStream = `${where.worldKey}:song:${placeName(where.place)}:tune:${where.type}`;
  const tail = `${round.style}:${round.round}`;

  const candidateOf = (number: number, dials: Partial<Record<DialName, DialValue>>, stream: string) => {
    const style = { ...base, ...dials } as TuneStyle;
    return {
      number,
      centre: number === 1,
      dials,
      style,
      stream,
      key: shortHash(stableJson({ style, stream })),
      faults: candidateFaults(style),
    };
  };

  const centres = Object.fromEntries(named.map((dial) => [dial, dialOf(dial).centre]));
  const candidates: BoardCandidate[] = [candidateOf(1, centres, ownStream)];
  for (let number = 2; number <= CANDIDATE_COUNT; number++) {
    const draw = alea(`board:${where.worldKey}:${tail}:${number}`);
    const moved = Object.fromEntries(
      named.map((dial) => [dial, movedDial(dial, dialOf(dial).centre, dialOf(dial).range, base, draw)])
    );
    candidates.push(candidateOf(number, moved, `${ownStream}:board:${tail}:${number}`));
  }
  return candidates;
}

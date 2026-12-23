// ========================================
// THE TUNE MAKER (docs/specs/THE_SINGER.md §1.4, §1.5, §4)
// ========================================
// Pure: a tune written from a written progression (a key and roles) and its own stream; tuneBars.ts reads it into
// bars. It knows no song, no robot, no store and no clock, and never reads a section's built chords to write: every
// section of a type gets the same tune. A note on paper is a degree of its chord's step scale and an octave, never a
// pitch string (CLAUDE.md, Melody Logic). A height is semitones over C of the tune's octave 0: the octave is the note
// name's own (C to B), so a degree and an octave are a pitch.
import alea from 'alea';

import { concrete, pick } from './chordWalk';
import { chordTones, frontPcs, mod12, passingScale, pitchClass, TAKEN_OUT } from './harmonySystem';
import { TUNE_COUNTER_UNDER_MIN, TUNE_REDRAWS_MAX, TUNE_SLOTS_PER_CHORD } from '../constants';
import { roleOf } from '../data/chordRoles';
import type { KeyName } from '../data/chordRoles';
import { cellNotes } from '../data/tuneCells';
import type { CellNote } from '../data/tuneCells';
import { TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { TuneStyle } from '../data/tuneStyles';
import type { SongCharacter, Written } from '../types/song';

// ========================================
// TYPES
// ========================================

/** One note of an idea on paper (spec §1.4, §4). */
export interface TuneNote {
  /** Its chord's place in the progression, 0 the first. */
  chord: number;
  /** Its first slot, 0 to 14, even; and its length, 2, 4, 6 or 8 slots. */
  slot: number;
  slots: number;
  /** Its degree in the chord's step scale (0 the root, up to 6) and its octave, the note name's own (C to B). */
  tone: { degree: number; octave: number };
}

// ========================================
// THE CORE TONES, THE STEP SCALE AND THE STEPS
// ========================================

/**
 * The four pitch classes every voicing of a chord holds (spec §1.4), in the recipe's order: its root, its fifth, its
 * third (or fourth), its first colour. The first four of `chordTones`. A role the table lacks is a caller's error.
 */
export function coreTones(role: string, key: KeyName): number[] {
  const quality = roleOf(role)?.quality;
  if (!quality) throw new Error(`coreTones: no role ${role}`);
  return chordTones(quality, concrete(role, key).root)
    .slice(0, 4)
    .map((tone) => tone.pc);
}

/**
 * The step scale (docs/specs/THE_PITCH_WALK.md §1.3): the notes a chord's line moves on, as pitch classes in order up
 * from the root. The chord's `passingScale` (the key's where the chord is diatonic, its own where borrowed) less
 * `TAKEN_OUT` for its quality: seven notes on every chord but a sus, six on a sus (no major third over `Isus`). It holds
 * the chord's five recipe tones and so its four core tones. A role the table lacks is a caller's error.
 */
export function stepScale(role: string, key: KeyName): number[] {
  const quality = roleOf(role)?.quality;
  if (!quality) throw new Error(`stepScale: no role ${role}`);
  const root = concrete(role, key).root;
  const out = (TAKEN_OUT[quality] ?? []).map((step) => (root + step) % 12);
  return passingScale(quality, root, key).filter((pc) => !out.includes(pc));
}

/**
 * What a chord needs (docs/specs/THE_PITCH_WALK.md §1.6): for each chord of `written`, the pitch classes the ideas named
 * by `letters` sound on it (their notes and both landings) that are not among the chord's front tones at `colours`, in
 * order up from the root, each once.
 */
export function tuneNeeds(
  tune: Tune,
  written: Written,
  colours: 1 | 2,
  letters: readonly ('A' | 'B')[]
): number[][] {
  const frames = framesOf(written);
  const needed = written.roles.map(() => new Set<number>());
  for (const letter of letters) {
    const idea = tune[letter];
    for (const note of sounded(idea)) {
      needed[note.chord].add(mod12(heightOf(note, frames[note.chord])));
    }
  }
  return needed.map((set, chord) => {
    const root = frames[chord][0];
    const front = frontPcs(written.roles[chord], written.key, colours);
    return [...set]
      .filter((pc) => !front.includes(pc))
      .sort((a, b) => mod12(a - root) - mod12(b - root));
  });
}

/** The notes of `scale` (pitch classes, in any order) in the octave of `height` and the one either side, low to high. */
function ladderAround(scale: readonly number[], height: number): number[] {
  const base = 12 * Math.floor(height / 12);
  return [-12, 0, 12].flatMap((o) => scale.map((pc) => base + o + pc)).sort((a, b) => a - b);
}

/**
 * The note `n` steps up (or, negative, down) from `height` on `scale` laid octave on octave by pitch (spec §1.3): each
 * step is the next scale note that way, so from a note off the scale one step up is the first scale note over it. At 0,
 * `height` itself. Generic over any pitch-class list: on `stepScale`'s it is the walk's step, on `coreTones`' the rung.
 */
export function stepDegrees(scale: readonly number[], height: number, n: number): number {
  let at = height;
  for (let k = 0; k < Math.abs(n); k++) {
    const ladder = ladderAround(scale, at);
    const from = at;
    at = n > 0 ? ladder.find((h) => h > from)! : ladder.filter((h) => h < from).at(-1)!;
  }
  return at;
}

/** The note of `scale` nearest `height`, a tie to the lower (spec §1.3; §1.4, rule 3). */
export function nearestStep(scale: readonly number[], height: number): number {
  let best = Number.NaN;
  for (const h of ladderAround(scale, height)) {
    if (Number.isNaN(best) || Math.abs(h - height) < Math.abs(best - height)) best = h;
  }
  return best;
}

/** A scale note's place on the scale laid octave on octave, counted in steps from the lowest note of octave 0. */
function stepIndex(scale: readonly number[], height: number): number {
  const sorted = [...scale].sort((a, b) => a - b);
  const octave = Math.floor(height / 12);
  return sorted.length * octave + sorted.indexOf(height - 12 * octave);
}

/**
 * The steps from `from` to `to` on `scale`, signed: up is positive. A note the scale does not hold counts from its
 * nearest (spec §1.3; the sweep's `step` check counts the same way).
 */
export function stepsBetween(scale: readonly number[], from: number, to: number): number {
  return stepIndex(scale, nearestStep(scale, to)) - stepIndex(scale, nearestStep(scale, from));
}

// ========================================
// THE TUNE'S FIVE DRAWS
// ========================================

/** An idea's two cells (spec §1.4, rule 1): the one with more notes is busy and plays the first phrase, the other
 *  plain and plays the second. The two never have the same count of notes. */
export interface IdeaCells {
  busy: TuneCellName;
  plain: TuneCellName;
}

const noteCount = (cell: TuneCellName) => cellNotes(cell).length;

/** The cells of `from` whose count of notes is not `first`'s: the pool a pair's second cell is drawn from. Where `from`
 *  holds none (a `taken` that left only cells of one count), every cell of `all` (the style's) of another count. A
 *  real chain never gets there in Hymn (a song takes two cells at most, leaving eight); it is kept so a pinned or
 *  hand-made `taken` cannot throw. */
function ofAnotherCount(
  from: readonly TuneCellName[],
  first: TuneCellName,
  all: readonly TuneCellName[]
): TuneCellName[] {
  const other = (pool: readonly TuneCellName[]) =>
    pool.filter((cell) => noteCount(cell) !== noteCount(first));
  const here = other(from);
  return here.length > 0 ? here : other(all);
}

/** Two cells of different counts as a pair: the busier busy. */
function pairOf(a: TuneCellName, b: TuneCellName): IdeaCells {
  return noteCount(a) > noteCount(b) ? { busy: a, plain: b } : { busy: b, plain: a };
}

/**
 * A tune's five draws on its stream (spec §1.4 rule 1, §1.5; the plan's Architecture Decisions, "The cells' draws"),
 * each from `style`'s lists, by place in the list (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2): its family, even over
 * the style's families; A's first cell, even over the style's cells not in `taken`; A's second, even over those of
 * another count; B's first, even over the style's cells other than A's busy cell; B's second, even over those of
 * another count than B's first. The busier of each pair is its busy cell, so A's busy cell is none of `taken` (a
 * song's verse, chorus and bridge sing three busy cells) and B's busy cell is never A's. Five draws whatever is used.
 * `rand` is the stream's own unless a test hands one in.
 */
export function tuneCells(
  stream: string,
  style: TuneStyle,
  taken: readonly TuneCellName[] = [],
  rand: () => number = alea(stream)
): { family: TuneFamily; A: IdeaCells; B: IdeaCells } {
  const { cells } = style;
  const family = pick(style.families, rand());
  const free = cells.filter((cell) => !taken.includes(cell));
  const pool = free.length > 0 ? free : cells;
  const aFirst = pick(pool, rand());
  const aSecond = pick(ofAnotherCount(pool, aFirst, cells), rand());
  const A = pairOf(aFirst, aSecond);
  const others = cells.filter((cell) => cell !== A.busy);
  const bFirst = pick(others, rand());
  const bSecond = pick(ofAnotherCount(others, bFirst, cells), rand());
  return { family, A, B: pairOf(bFirst, bSecond) };
}

// ========================================
// AN IDEA'S BODY (spec §1.4, rules 1 to 6)
// ========================================

/** A note's height on its chord's step scale: its degree's pitch class and its octave. */
export function heightOf(note: TuneNote, scale: readonly number[]): number {
  return scale[note.tone.degree] + 12 * note.tone.octave;
}

/** A note of `scale` as a note's tone: its degree and its octave. A height the scale does not hold is a caller's error. */
export function toneAt(scale: readonly number[], height: number): NonNullable<TuneNote['tone']> {
  const octave = Math.floor(height / 12);
  const degree = scale.indexOf(height - 12 * octave);
  if (degree < 0) throw new Error(`toneAt: ${height} is not on the step scale`);
  return { degree, octave };
}

/** The places a style's `startOdds` reads, in its order: the third (or fourth), the fifth, the root. */
const START_PLACES = [2, 1, 0] as const;

/** The moves a style's `moveOdds` reads, in its order, in steps: one down, the same note, one up, a skip down, a skip
 *  up. */
const MOVES = [-1, 0, 1, -2, 2] as const;

/** An idea's kind (spec §1.4, rule 3), in the order a style's `kindOdds` reads: moved up, moved down, again, inverted. */
export type TuneKind = 'up' | 'down' | 'again' | 'inverted';
const KINDS: readonly TuneKind[] = ['up', 'down', 'again', 'inverted'];

/** An idea's first note when none is handed in: the first chord's third (or fourth), fifth or root on `style`'s
 *  `startOdds` (one draw), a core tone as a pitch class in the tune's octave 0. */
function startOf(written: Written, style: TuneStyle, rand: () => number): number {
  const core = coreTones(written.roles[0], written.key);
  return core[START_PLACES[oddsIndex(style.startOdds, rand())]];
}

/** The place a draw falls in `odds` laid end to end. */
function oddsIndex(odds: readonly number[], draw: number): number {
  let edge = 0;
  for (let i = 0; i < odds.length; i++) {
    edge += odds[i];
    if (draw < edge) return i;
  }
  return odds.length - 1;
}

/** A note being written: its place and height, and the move in rungs that reached it (none on a start). */
interface Placed {
  chord: number;
  slot: number;
  slots: number;
  height: number;
  move?: number;
}

/** A window of heights, both ends in. */
export interface TuneWindow {
  low: number;
  high: number;
}

/** The way an idea goes, which sets the side of the window it has room on: down for a moved-down idea (rule 3), up for
 *  every other kind. */
export type TuneDirection = 'up' | 'down';

/** The direction a kind goes (spec §1.4, rule 3). */
export const directionOf = (kind: TuneKind): TuneDirection => (kind === 'down' ? 'down' : 'up');

/**
 * The tune's one window round A's first note `aFirst` (spec §1.4, rule 4): `style`'s `window`, its `behind` against
 * `direction` and its `ahead` its way (Hymn's nineteen semitones). A, B and both landings keep inside it. Not
 * `tuneWindowOf`, which reads it off a finished tune.
 */
export function tuneWindow(aFirst: number, style: TuneStyle, direction: TuneDirection = 'up'): TuneWindow {
  const { behind, ahead } = style.window;
  return direction === 'up'
    ? { low: aFirst - behind, high: aFirst + ahead }
    : { low: aFirst - ahead, high: aFirst + behind };
}

/** The window an own-figure A is written in, round its own first note: the tune's, less `style`'s `aHeadroom` at the
 *  top (spec §1.4, rule 4), so B has room over it. */
function headroomWindow(first: number, style: TuneStyle, direction: TuneDirection = 'up'): TuneWindow {
  const { low, high } = tuneWindow(first, style, direction);
  return { low, high: high - style.aHeadroom };
}

/** The window an idea is written in: one handed in, `'tune'` for the tune's whole window round the idea's own first
 *  note (a swapped tune's A, which keeps no headroom), or none for A's own, the tune's less the style's `aHeadroom`. */
export type WindowSpec = TuneWindow | 'tune';

/** The window `spec` gives an idea in `style` whose first note is `first` and whose kind is `kind`. */
function windowFor(spec: WindowSpec | undefined, style: TuneStyle, first: number, kind: TuneKind): TuneWindow {
  if (spec === undefined) return headroomWindow(first, style, directionOf(kind));
  return spec === 'tune' ? tuneWindow(first, style, directionOf(kind)) : spec;
}

/**
 * What an idea's body drew and a swap plays again (spec §1.5): its first note and kind, the figure's moves in steps
 * (the busy cell's, so as many as that cell has notes less one), the shift of a moved kind in steps, and whether an
 * `again` kind took the same note. A swapped B reads it instead of drawing.
 */
export interface BodyPlan {
  first: number;
  kind: TuneKind;
  figure: readonly number[];
  shift: number;
  sameNote: boolean;
}

/** The list a note's height is read on, a chord at a time: `frames[note.chord]`, the chord's step scale. */
export function framesOf(written: Written): number[][] {
  return written.roles.map((role) => stepScale(role, written.key));
}

/**
 * The tune's one window on `frames` (spec §1.4, rule 4): round A's first note, the window of `style`, the style the
 * tune was written in (tuneWindow; Hymn's nineteen semitones). The window a singer's range must hold, tuneBars's
 * octaveShift. Its direction is A's (rule 4). The style is handed in, never looked up by the tune's id: a candidate's
 * tune names Hymn (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3).
 */
export function tuneWindowOf(
  tune: Tune,
  style: TuneStyle,
  frames: readonly (readonly number[])[]
): TuneWindow {
  const note = tune.A.notes[0] ?? tune.A.landing.home;
  return tuneWindow(heightOf(note, frames[note.chord]), style, directionOf(tune.A.kind));
}

/**
 * An idea's notes before its landing (spec §1.4, rules 1 to 7) and its kind, on `written`'s chords: the busy cell plays
 * the first phrase and the plain cell the second, a statement in a cell of n notes playing the figure's first n - 1
 * moves. The last chord is the landing's; the chords before it are the body, the first half (rounded up) the first
 * phrase and the rest the second.
 *
 * Every move is counted in steps on the chord's step scale (`framesOf`), never on its core tones (spec §1.3). The draws
 * fall on `rand` in the order the rules are written: the first note, the kind, the figure's moves, the shift or the
 * again start, the variation. Every number the rules name is `style`'s (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2).
 *
 * 1. The first note is `from`, else the first chord's third (or fourth), fifth or root on `startOdds` (one draw).
 * 2. The kind, one draw on `kindOdds`: moved up, moved down, again or inverted. Moved down goes down, the others
 *    up: the direction sets the window's sides, the figure's first move and the chain.
 * 3. The window is `window`, the tune's one window (B's, handed in), or where none is handed in (A's) the window round
 *    the first note less `aHeadroom` at its top (headroomWindow), by the direction.
 * 4. The figure: the first chord plays the busy cell. Its first move is a step against the direction, with no draw;
 *    each move after is a move from the note before on `moveOdds`. It is drawn inside the window less the chain's
 *    reach for its kind (`figureWindow`), so no statement turns.
 * 5. Every other chord of the first phrase starts on the note of its own step scale nearest the figure's first note (a
 *    tie to the lower) and makes the figure's moves again (no draw): on a chord the key owns the same notes, on a
 *    borrowed one the same steps. In a falling idea each starts a step lower than the chord before.
 * 6. The first phrase's last chord is quiet for its last `halfCloseSlots`: a note that would start there is
 *    dropped and one that would run in is cut short. Its draws are taken all the same.
 * 7. The second phrase's chords play the plain cell with the figure's moves, from the start the kind gives. Moved: the
 *    figure's first note shifted `leapSteps` steps the direction's way (one draw on `leapOdds`), a second chord
 *    a step further. Again: the same note (its nearest on the chord's scale) under `againSameOdds`, else the
 *    chord's core tone nearest the figure's first note, a tie to the lower (one draw); a second chord repeats it.
 *    Inverted: from the figure's first note, every move the other way. No draw is taken without a second phrase.
 *
 * 8. The variation: the last statement has one note changed by one step (see the code below). Under `again` its
 *    highest note goes up, no draw; under every other kind two draws follow the ones above: the last note or an inner
 *    one, then which inner one. A step that would leave the window goes the other way, and so does one that would sound
 *    a note a third time running (Claude's reading: the spec's rule 5 holds the whole body, and the variation must not
 *    break it).
 *
 * After a skip (a move of two steps) the next move is a step back, with no draw taken; a move that would sound a note
 * a third time running is a step the direction's way (Claude's reading, the plan's Task 3), and so is a start. A move
 * that would leave the window goes the other way. Across a chord change a move is counted from the new chord's scale
 * note nearest the note before. `rand` is handed in so a stream (or a test) owns the draws.
 *
 * `swapOf`, A's plan (spec §1.5), writes the swap: the same idea with its halves' rhythms traded, the plain cell playing
 * the first phrase and the busy cell the second. Nothing is drawn but the variation: the first note, the kind, the
 * figure, the shift and the again start are the plan's, and `rand` is read only for rule 8. `window` is then the tune's.
 * `window` may be `'tune'` (WindowSpec).
 */
export function writeBody(
  written: Written,
  style: TuneStyle,
  cells: IdeaCells,
  rand: () => number,
  from?: number,
  window?: WindowSpec,
  swapOf?: BodyPlan
): { notes: TuneNote[]; kind: TuneKind; first: number; plan: BodyPlan } {
  const frames = framesOf(written);
  const bodyChords = written.roles.length - 1;
  const busy = cellNotes(cells.busy);
  const plain = cellNotes(cells.plain);
  const firstRow = swapOf ? plain : busy;
  const secondRow = swapOf ? busy : plain;

  const first = swapOf?.first ?? from ?? startOf(written, style, rand);
  const kind = swapOf?.kind ?? KINDS[oddsIndex(style.kindOdds, rand())];
  if (bodyChords < 1) {
    return { notes: [], kind, first, plan: { first, kind, figure: [], shift: 0, sameNote: false } };
  }
  const firstPhrase = Math.ceil(bodyChords / 2);
  const dir = kind === 'down' ? -1 : 1;
  const whole = windowFor(window, style, first, kind);

  /** The window the figure is drawn in: the whole one less the room the kind's second half needs, measured on the
   *  first chord's step scale (the shift and a step for moved, a step for again, nothing for inverted, whose mirror
   *  image of the figure stays as far under the first note as the figure is over it). */
  const figureWindow = (): TuneWindow => {
    const scale = frames[0];
    // The window's ends as notes of the scale (a window end off the scale counts from the note inside it), so `n`
    // steps in from an end is a note whose `n` steps back out are still inside the window.
    const top = stepDegrees(scale, whole.high + 1, -1);
    const bottom = stepDegrees(scale, whole.low - 1, 1);
    const moved = style.leapSteps.fifth + 1;
    let narrowed: TuneWindow;
    if (kind === 'up') narrowed = { low: whole.low, high: stepDegrees(scale, top, -moved) };
    else if (kind === 'down') narrowed = { low: stepDegrees(scale, bottom, moved), high: whole.high };
    else if (kind === 'again') {
      narrowed = { low: stepDegrees(scale, bottom, 1), high: stepDegrees(scale, top, -1) };
    } else {
      // Inverted: the mirror of each excursion, counted in steps from the first note, must fit the other side.
      const below = -stepsBetween(scale, first, bottom);
      const above = stepsBetween(scale, first, top);
      narrowed = {
        low: Math.max(whole.low, stepDegrees(scale, first, -above)),
        high: Math.min(whole.high, stepDegrees(scale, first, below)),
      };
    }
    return narrowed.low <= narrowed.high ? narrowed : whole;
  };

  const placed: Placed[] = [];

  /** Whether `height` would sound a third time running. */
  const thrice = (height: number) =>
    placed.length >= 2 && placed.at(-1)!.height === height && placed.at(-2)!.height === height;

  /** `move` steps from the note before on `scale`: turned where it would leave `win`, a step the direction's way where
   *  it would sound a third time; walked back inside where neither way stays in (a move of none from outside). */
  const moveFrom = (scale: readonly number[], move: number, win: TuneWindow = whole): Placed['height'] => {
    const before = placed.at(-1)!.height;
    const base = nearestStep(scale, before);
    let m = move === 0 && thrice(base) ? dir : move;
    let h = stepDegrees(scale, base, m);
    const inside = (x: number) => x >= win.low && x <= win.high;
    if (!inside(h)) {
      m = -m;
      h = stepDegrees(scale, base, m);
    }
    while (!inside(h)) h = stepDegrees(scale, h, h < win.low ? 1 : -1);
    return h;
  };

  const place = (
    chord: number,
    i: number,
    height: number,
    start: boolean,
    row: readonly CellNote[] = busy
  ) => {
    const before = placed.at(-1);
    const move = start || !before ? undefined : stepsBetween(frames[chord], before.height, height);
    placed.push({ chord, slot: row[i].slot, slots: row[i].slots, height, move });
  };

  /** The next move's size: a step back after a skip, with no draw; else `chosen()`, a draw or the figure's copy. */
  const nextMove = (chosen: () => number) => {
    const last = placed.at(-1)?.move;
    if (last !== undefined && Math.abs(last) === 2) return -Math.sign(last);
    return chosen();
  };
  const drawn = (odds: readonly number[]) => () => MOVES[oddsIndex(odds, rand())];

  /** A start: held inside the window (the nearest scale note in it), a step the direction's way where it would sound
   *  a third time. The figure's reach keeps A's starts in; a handed-in first note near the window's end may not. */
  const started = (scale: readonly number[], height: number) => {
    let h = height;
    if (h > whole.high) h = stepDegrees(scale, whole.high + 1, -1);
    else if (h < whole.low) h = stepDegrees(scale, whole.low - 1, 1);
    if (!thrice(h)) return h;
    const stepped = stepDegrees(scale, h, dir);
    return stepped >= whole.low && stepped <= whole.high ? stepped : stepDegrees(scale, h, -dir);
  };

  /** A statement of `row`'s notes on `chord`: from `start`, then `moves` (the figure's, the first n - 1) from the note
   *  before. */
  const statement = (
    chord: number,
    start: number,
    moves: readonly number[],
    row: readonly CellNote[]
  ) => {
    const scale = frames[chord];
    place(chord, 0, started(scale, start), true, row);
    for (let i = 1; i < row.length; i++) {
      place(chord, i, moveFrom(scale, nextMove(() => moves[i - 1] ?? 0)), false, row);
    }
  };

  // Rule 4, the figure: its first move a step against the direction with no draw, the rest drawn.
  // A swap plays A's figure again in its plain cell, cut to its notes (spec §1.5), with no draw.
  let figure: number[];
  if (swapOf) {
    figure = [...swapOf.figure];
    statement(0, first, figure, firstRow);
  } else {
    const inFigure = figureWindow();
    place(0, 0, first, true);
    for (let i = 1; i < busy.length; i++) {
      const chosen = i === 1 ? () => -dir : drawn(style.moveOdds);
      place(0, i, moveFrom(frames[0], nextMove(chosen), inFigure), false);
    }
    figure = placed.slice(1).map((p) => p.move!);
  }

  // Rule 5, the figure again: its copy is the figure's own moves; only a move the window turned makes the one after
  // it differ (a step back after a skip). A falling idea starts each chord a step lower than the one before.
  let chainFrom = first;
  for (let chord = 1; chord < firstPhrase; chord++) {
    const scale = frames[chord];
    const start =
      kind === 'down'
        ? stepDegrees(scale, nearestStep(scale, chainFrom), -1)
        : nearestStep(scale, first);
    chainFrom = started(scale, start);
    statement(chord, start, figure, firstRow);
  }

  // Rule 6, the half close.
  const quiet = TUNE_SLOTS_PER_CHORD - style.halfCloseSlots;
  for (let k = placed.length - 1; k >= 0 && placed[k].chord === firstPhrase - 1; k--) {
    const p = placed[k];
    if (p.slot >= quiet) placed.splice(k, 1);
    else if (p.slot + p.slots > quiet) p.slots = quiet - p.slot;
  }

  // Rule 7, the second half by its kind: one draw (the shift, or the again start) where there is a second phrase.
  let shift = swapOf?.shift ?? 0;
  let sameNote = swapOf?.sameNote ?? false;
  if (bodyChords > firstPhrase) {
    if (!swapOf) {
      shift =
        kind === 'up' || kind === 'down'
          ? rand() < style.leapOdds.fourth
            ? style.leapSteps.fourth
            : style.leapSteps.fifth
          : 0;
      sameNote = kind === 'again' ? rand() < style.againSameOdds : false;
    }
    const moves = kind === 'inverted' ? figure.map((m) => (m === 0 ? 0 : -m)) : figure;
    for (let chord = firstPhrase; chord < bodyChords; chord++) {
      const scale = frames[chord];
      const near = nearestStep(scale, first);
      let start = near;
      if (kind === 'up' || kind === 'down') {
        start = stepDegrees(scale, near, dir * (shift + (chord - firstPhrase)));
      } else if (kind === 'again' && !sameNote) {
        start = nearestStep(coreTones(written.roles[chord], written.key), first);
      }
      statement(chord, start, moves, secondRow);
    }
  }

  // Rule 8, the variation: one note of the last statement moves one step. Under `again` its highest (the first of two
  // that tie) goes up, with no draw. Otherwise two draws: under `varyOdds.last` the last note, the way the figure's
  // own last move went (the direction's way where it was none); else one note between the first and the last, picked
  // evenly, the direction's way (the last, where there is none between). A step that would leave the window, or sound a
  // note a third time running, goes the other way.
  if (placed.length > 0) {
    const chord = placed.at(-1)!.chord;
    const at = placed.flatMap((p, i) => (p.chord === chord ? [i] : []));
    let target = at.at(-1)!;
    let way = dir;
    if (kind === 'again') {
      target = at.reduce((top, i) => (placed[i].height > placed[top].height ? i : top), at[0]);
      way = 1;
    } else {
      const onLast = rand() < style.varyOdds.last;
      const pick = rand();
      const inner = at.slice(1, -1);
      if (onLast) way = Math.sign(figure.at(-1) ?? 0) || dir;
      else if (inner.length > 0) target = inner[Math.floor(pick * inner.length)];
    }
    const scale = frames[placed[target].chord];
    const steps = [way, -way].map((w) => stepDegrees(scale, placed[target].height, w));
    const heights = placed.map((p) => p.height);
    const running = (h: number) => {
      heights[target] = h;
      return heights.some((x, i) => i >= 2 && x === heights[i - 1] && x === heights[i - 2]);
    };
    const inside = steps.filter((h) => h >= whole.low && h <= whole.high);
    placed[target].height = inside.find((h) => !running(h)) ?? inside[0] ?? steps[0];
  }

  return {
    notes: placed.map((p) => ({
      chord: p.chord,
      slot: p.slot,
      slots: p.slots,
      tone: toneAt(frames[p.chord], p.height),
    })),
    kind,
    first,
    plan: { first, kind, figure, shift, sameNote },
  };
}

/** An idea's notes before its landing (writeBody's), without its kind. */
export function ideaBody(
  written: Written,
  style: TuneStyle,
  cells: IdeaCells,
  rand: () => number,
  from?: number,
  window?: WindowSpec
): TuneNote[] {
  return writeBody(written, style, cells, rand, from, window).notes;
}

// ========================================
// THE TWO LANDINGS (spec §1.4, rule 8)
// ========================================

/** The height of pitch class `pc` nearest `before` inside [low, high], the lower on a tie; where the nearest is
 *  outside, the next nearest. A window is twelve semitones wide or more (Hymn's: the tune's nineteen, A's
 *  seventeen), so some octave always fits. */
function octaveNear(pc: number, before: number, low: number, high: number): number {
  const under = pc + 12 * Math.floor((before - pc) / 12);
  const heights = [-2, -1, 0, 1, 2].map((k) => under + 12 * k);
  heights.sort((a, b) => Math.abs(a - before) - Math.abs(b - before) || a - b);
  return heights.find((h) => h >= low && h <= high) ?? heights[0];
}

/**
 * An idea's two landings on the last chord of `written` (spec §1.4, rule 8), `before` the note before (the body's
 * last; with no body, the first note) and the window counted from `first`, the idea's first note. Each is one note on
 * slot 0, `style`'s `landingSlots` long, so the rest of the chord is the breath.
 *
 * - Home: of the chord's root, third (or fourth) and fifth, the key's tonic, else the key's third, else its fifth;
 *   where the triad holds none of them, the chord's root.
 * - In the air: the chord's first colour or its fifth, whichever is nearer `before` (the lower on a tie); never the
 *   note home takes, so where home is the fifth, the first colour.
 *
 * Each in the octave nearest `before`, at or under it on a tie, inside the window (`window`, as ideaBody's; where none
 * is handed in, A's own in `style`, round `first`).
 */
export function landingsOf(
  written: Written,
  style: TuneStyle,
  before: number,
  first: number = before,
  window?: TuneWindow
): { home: TuneNote; air: TuneNote } {
  const chord = written.roles.length - 1;
  const core = coreTones(written.roles[chord], written.key);
  const scale = stepScale(written.roles[chord], written.key);
  const tonic = pitchClass(written.key);
  const { low, high } = window ?? headroomWindow(first, style);
  const triad = [0, 2, 1] as const;
  const homePlace =
    [tonic, tonic + 4, tonic + 7]
      .map((pc) => triad.find((place) => core[place] === pc % 12))
      .find((place) => place !== undefined) ?? 0;
  const homeHeight = octaveNear(core[homePlace], before, low, high);
  const airs = (homePlace === 1 ? [3] : [3, 1]).map((place) =>
    octaveNear(core[place], before, low, high)
  );
  airs.sort((a, b) => Math.abs(a - before) - Math.abs(b - before) || a - b);
  const note = (height: number): TuneNote => ({
    chord,
    slot: 0,
    slots: style.landingSlots,
    tone: toneAt(scale, height),
  });
  return { home: note(homeHeight), air: note(airs[0]) };
}

// ========================================
// AN IDEA WHOLE (spec §1.4, rules 7 and 9)
// ========================================

/** An idea (spec §1.4, §4): its two cells, its kind, its notes before the landing and its two landings. */
export interface Idea {
  cells: IdeaCells;
  kind: TuneKind;
  notes: readonly TuneNote[];
  landing: { home: TuneNote; air: TuneNote };
  /** Kept after TUNE_REDRAWS_MAX flat redraws: the sweep marks it. */
  flat?: true;
  /** B kept after TUNE_REDRAWS_MAX redraws for the tune's high point with its peak not over A's: the sweep's `peak`
   *  check lists it (spec §1.5). */
  low?: true;
  /** The tries the flat or the high-point redraw took; absent where none was taken (the sweep's tally). */
  redraws?: number;
  /** B is the swap: A with its halves' rhythms traded, its `cells` and `kind` A's (spec §1.5). Never `low`, never
   *  redrawn. */
  swap?: true;
}

/** One try at an idea: its body, then its landings. With no body (a progression of one chord) the first note is drawn
 *  here, and the idea is its landings. `swapOf` is writeBody's: the try plays A's plan again. */
function tryIdea(
  written: Written,
  style: TuneStyle,
  cells: IdeaCells,
  rand: () => number,
  from: number | undefined,
  window: WindowSpec | undefined,
  swapOf?: BodyPlan
): { idea: Idea; plan: BodyPlan } {
  const frames = framesOf(written);
  const { notes, kind, first, plan } = writeBody(written, style, cells, rand, from, window, swapOf);
  const before = notes.length > 0 ? heightOf(notes.at(-1)!, frames[notes.at(-1)!.chord]) : first;
  const landing = landingsOf(written, style, before, first, windowFor(window, style, first, kind));
  return { idea: { cells, kind, notes, landing }, plan };
}

/** The span of an idea's body and its home landing in semitones (spec §1.4, rule 9). */
function spanOf(idea: Idea, written: Written): number {
  const frames = framesOf(written);
  const heights = [...idea.notes, idea.landing.home].map((note) =>
    heightOf(note, frames[note.chord])
  );
  return Math.max(...heights) - Math.min(...heights);
}

/**
 * An idea whole (spec §1.4): its body (ideaBody), then its landings (rule 8). Rule 9: an idea whose body and home
 * landing span under `style`'s `spanMin` semitones is drawn again, on down the same `rand`, up to TUNE_REDRAWS_MAX
 * times; the last is then kept with `flat`. `from`, where handed in (B's), is every try's first note;
 * `window` is writeBody's.
 *
 * `over`, where handed in (B's own figure, the peak of A), is the high point B must hold (spec §1.5): an idea whose peak
 * (its highest note, landings counted) is not over it is drawn again by the same loop and the same budget, and the last
 * is kept with `low`. `redraws` counts the tries either redraw took, and is absent where none was taken.
 */
export function writeIdea(
  written: Written,
  style: TuneStyle,
  cells: IdeaCells,
  rand: () => number,
  from?: number,
  window?: WindowSpec,
  over?: number
): Idea {
  return plannedIdea(written, style, cells, rand, from, window, over).idea;
}

/** writeIdea with the plan of its kept try, which a swapped B plays again. */
function plannedIdea(
  written: Written,
  style: TuneStyle,
  cells: IdeaCells,
  rand: () => number,
  from?: number,
  window?: WindowSpec,
  over?: number
): { idea: Idea; plan: BodyPlan } {
  const frames = framesOf(written);
  for (let tries = 0; ; tries++) {
    const { idea, plan } = tryIdea(written, style, cells, rand, from, window);
    const flat = spanOf(idea, written) < style.spanMin;
    const low = over !== undefined && peakOf(idea, frames) <= over;
    if (!flat && !low) return { idea: tries > 0 ? { ...idea, redraws: tries } : idea, plan };
    if (tries === TUNE_REDRAWS_MAX) {
      const kept = { ...idea, ...(flat && { flat: true as const }), ...(low && { low: true as const }), redraws: tries };
      return { idea: kept, plan };
    }
  }
}

// ========================================
// A TUNE (spec §1.4, §1.5)
// ========================================

/** A section type's tune in a song (spec §1.4, §1.5, §4): its family and its two ideas, and the style it was written
 *  in, by its id. The engine's readers of a tune (tuneWindowOf, relanded) are handed the style itself, from the song,
 *  and never look it up by that id: a candidate's tune names Hymn (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3). */
export interface Tune {
  /** The id of the style that wrote it (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2). Only the sweep, which reads
   *  shipped songs alone, looks it up with styleOf. */
  style: SongCharacter;
  family: TuneFamily;
  A: Idea;
  B: Idea;
}

/** Every note of an idea: its body and both landings. */
export const sounded = (idea: Idea) => [...idea.notes, idea.landing.home, idea.landing.air];

/** An idea's peak (spec §1.4, rule 5): its highest note, its landings counted. */
function peakOf(idea: Idea, frames: readonly (readonly number[])[]): number {
  return Math.max(...sounded(idea).map((note) => heightOf(note, frames[note.chord])));
}

/**
 * The tune of `written` in `style` on `stream` (spec §1.4, §1.5): tuneCells's family and two cells an idea; idea A on
 * `${stream}:A` in A's cells; idea B on `${stream}:B` in B's, by the same rules with a kind of its own. B's first note
 * is a step over A's first on the first chord's step scale where A rises, and a step over the first note of A's last
 * first-phrase statement where A falls (the low end A came down to); its heights are counted from A's first note (one
 * frame of heights for both).
 * The tune has one window (tuneWindow round A's first note, on A's direction): A keeps the style's `aHeadroom` under
 * its top, B may use all of it, so the tune spans the style's window at most (Hymn's nineteen semitones). B holds the
 * tune's high point by redraw, not by a moved note (writeIdea's `over`): where its peak is not over A's it is drawn
 * again on down its own stream, up to TUNE_REDRAWS_MAX times, the last kept with `low`. A's busy cell and A's plain
 * are none of `taken`.
 *
 * B is drawn first, one draw on its stream: under the style's `bSwapOdds` it is the swap (spec §1.5), A with its
 * halves' rhythms traded: A's plan played again in A's plain cell for the first phrase and A's busy cell for the
 * second, its only draws its own variation, with no lift and no high-point redraw, never `low`. A then keeps no
 * headroom (it may use the top); over the draw B is its own figure as above and A keeps the headroom. B's own cells
 * are drawn whatever is used (tuneCells's five). The tune names `style` by its id.
 */
export function writeTune(
  written: Written,
  style: TuneStyle,
  stream: string,
  taken: readonly TuneCellName[] = []
): Tune {
  const frames = framesOf(written);
  const cells = tuneCells(stream, style, taken);
  const randB = alea(`${stream}:B`);
  const swap = randB() < style.bSwapOdds;
  const { idea: A, plan } = plannedIdea(
    written,
    style,
    cells.A,
    alea(`${stream}:A`),
    undefined,
    swap ? 'tune' : undefined
  );
  const aFirst = A.notes[0] ?? A.landing.home;
  const aFirstHeight = heightOf(aFirst, frames[aFirst.chord]);
  const window = tuneWindow(aFirstHeight, style, directionOf(A.kind));
  if (swap) {
    const { idea } = tryIdea(written, style, A.cells, randB, undefined, window, plan);
    return { style: style.id, family: cells.family, A, B: { ...idea, swap: true } };
  }
  // Where A falls, B starts over the low end A came down to: the first note of A's last first-phrase statement.
  const lowEnd =
    directionOf(A.kind) === 'down'
      ? A.notes.find((note) => note.chord === Math.ceil((written.roles.length - 1) / 2) - 1)
      : undefined;
  const base = lowEnd ? heightOf(lowEnd, frames[lowEnd.chord]) : aFirstHeight;
  const bFirst = stepDegrees(frames[0], base, 1);
  const B = writeIdea(written, style, cells.B, randB, bFirst, window, peakOf(A, frames));
  return { style: style.id, family: cells.family, A, B };
}

/**
 * `tune` with both ideas' landings worked out again on the last chord of `written` (spec §1.8): an outro that plays the
 * chords of the section before, its last role swapped for one that ends, still lands home. Each idea lands from its own
 * last note, inside the tune's one window as writeTune writes it (B's all of it; A's too where B is the swap, else less
 * the headroom); its notes, its cells and the family do not move. `written` holds the tune's chords but its last.
 *
 * `from` is the progression the tune was written on. A body note is a degree of its chord's step scale, so on a chord
 * `written` swapped (the outro's last, which may be a sus of six notes where the tune's was seven) the degree is read
 * again: each such note keeps its height where the new scale holds it and takes the nearest note of it where not. Left
 * out, the notes are read as they stand (the tune's own chords). The window and the landing are `style`'s, the style
 * the tune was written in, handed in and never looked up by the tune's id (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md
 * §1.3).
 */
export function relanded(tune: Tune, style: TuneStyle, written: Written, from?: Written): Tune {
  const frames = framesOf(written);
  if (from) {
    const was = framesOf(from);
    const seat = (note: TuneNote): TuneNote => {
      const old = was[note.chord];
      const now = frames[note.chord];
      if (!old || old.join() === now.join()) return note;
      return { ...note, tone: toneAt(now, nearestStep(now, heightOf(note, old))) };
    };
    const seated = (idea: Idea): Idea => ({ ...idea, notes: idea.notes.map(seat) });
    tune = { ...tune, A: seated(tune.A), B: seated(tune.B) };
  }
  const firstOf = (idea: Idea) => {
    const first = idea.notes[0] ?? idea.landing.home;
    return heightOf(first, frames[first.chord]);
  };
  const again = (idea: Idea, window?: TuneWindow): Idea => {
    const firstHeight = firstOf(idea);
    const last = idea.notes.at(-1);
    const before = last ? heightOf(last, frames[last.chord]) : firstHeight;
    return { ...idea, landing: landingsOf(written, style, before, firstHeight, window) };
  };
  const direction = directionOf(tune.A.kind);
  return {
    ...tune,
    A: again(
      tune.A,
      tune.B.swap
        ? tuneWindow(firstOf(tune.A), style, direction)
        : headroomWindow(firstOf(tune.A), style, direction)
    ),
    B: again(tune.B, tuneWindow(firstOf(tune.A), style, direction)),
  };
}

// ========================================
// THE COUNTER-MELODY (spec §1.18)
// ========================================

/** The nearest core tone of `core` at or under `limit`: the top of the ladder that far down. */
function nearestUnder(core: readonly number[], limit: number): number {
  return Math.max(...ladderAround(core, limit).filter((h) => h <= limit));
}

/**
 * The counter-melody of one pass of `idea` (the landing `landing` it ends on): paper notes of chord, slot, length and
 * tone, worked out from the tune a half chord at a time and taking no draw (spec §1.18).
 *
 * The rhythm:
 * - Rule 1: in a half chord where the tune starts one note or none (a long note, the landing, the breath) it plays
 *   two notes of half the half's slots.
 * - Rule 2: in a half chord where the tune starts two notes or more it plays one note of the half's slots.
 *
 * Every half of every chord of `written` is filled.
 *
 * `frames` is `framesOf(written)`, for a caller that has it already: the lists a note's height is read on and a note
 * is spelt on. The ladder the rules step on is each chord's core tones (coreTones), worked out here for the chords the
 * bar sounds on, each once.
 *
 * The tones, each a core tone of its chord, in the tune's own frame of octaves (the singer's octave is the reader's):
 * - Rule 3: the first is the nearest core tone TUNE_COUNTER_UNDER_MIN semitones or more under the lowest note the tune
 *   sounds while it plays: the note sounding as it starts (the last it started, in a rest), every note the tune starts
 *   before it ends.
 * - Rule 4: each later note moves against the tune from the one before, on its own chord's ladder: a rung down where
 *   the tune went up since that note, a rung up where it went down, the same rung where it stayed (the one nearest the
 *   note before, on a chord the note before is not a core tone of). Then the bound: where that note is within
 *   TUNE_COUNTER_UNDER_MIN of the lowest note the tune sounds while it plays, or over it, the note is the nearest core
 *   tone that far under instead. The move comes first and the bound second (the plan's Open Question 31).
 * - Rule 5: in the breath (after the landing's last slot) the move is a rung down, every note, against whatever the
 *   tune does: the two notes walk down.
 *
 * `floor` is the lowest height a note may sound at, in the tune's own frame (the caller's: counterBar's range floor
 * less the octaves it shifts the tune): a note that falls under it jumps up by octaves, the same core tone, to the
 * first height at or over it, the nearest it can be, and so out of the bass. It jumps only where it still sits
 * TUNE_COUNTER_UNDER_MIN or more under the lowest note the tune sounds in its span (the bound above); where it cannot it
 * is left out, a rest. The line itself is the rules' line either way (each move is from the note as the rules wrote
 * it, not as it sounds). With no `floor` every note sounds as the rules write it.
 */
export function counterOf(
  idea: Idea,
  landing: 'home' | 'air',
  written: Written,
  frames: readonly (readonly number[])[] = framesOf(written),
  floor?: number
): TuneNote[] {
  const half = TUNE_SLOTS_PER_CHORD / 2;
  const cores = new Map<number, number[]>();
  const coreOf = (chord: number) => {
    if (!cores.has(chord)) cores.set(chord, coreTones(written.roles[chord], written.key));
    return cores.get(chord)!;
  };
  const end = idea.landing[landing];
  const tune = [...idea.notes, end];
  const heard = [...tune].sort((a, b) => a.chord - b.chord || a.slot - b.slot);
  /** The height of the tune's note sounding as the note at `chord`, `slot` starts. */
  const tuneAt = (chord: number, slot: number): number => {
    const started = heard.filter(
      (note) => note.chord < chord || (note.chord === chord && note.slot <= slot)
    );
    const note = started.at(-1) ?? heard[0];
    return heightOf(note, frames[note.chord]);
  };
  /** The lowest height the tune sounds while the note at `chord`, `slot`, `slots` long plays: the note sounding as it
   *  starts and every note the tune starts before it ends. */
  const lowestIn = (chord: number, slot: number, slots: number): number => {
    const until = slot + slots;
    let low = tuneAt(chord, slot);
    for (const note of tune) {
      if (note.chord === chord && note.slot > slot && note.slot < until)
        low = Math.min(low, heightOf(note, frames[chord]));
    }
    return low;
  };
  const breathFrom = end.slot + end.slots;

  const rhythm = written.roles.flatMap((_, chord) =>
    [0, 1].flatMap((h) => {
      const base = h * half;
      const starts = tune.filter(
        (note) => note.chord === chord && Math.floor(note.slot / half) === h
      ).length;
      return starts <= 1
        ? [
            { chord, slot: base, slots: half / 2 },
            { chord, slot: base + half / 2, slots: half / 2 },
          ]
        : [{ chord, slot: base, slots: half }];
    })
  );

  let last: { height: number; tune: number } | undefined;
  return rhythm.flatMap((note) => {
    const core = coreOf(note.chord);
    const frame = frames[note.chord];
    const tuneHeight = tuneAt(note.chord, note.slot);
    const ceiling = lowestIn(note.chord, note.slot, note.slots) - TUNE_COUNTER_UNDER_MIN;
    let height: number;
    if (!last) {
      height = nearestUnder(core, ceiling);
    } else {
      const inBreath = note.chord === written.roles.length - 1 && note.slot >= breathFrom;
      const move = inBreath ? -1 : Math.sign(last.tune - tuneHeight);
      height = stepDegrees(core, nearestStep(core, last.height), move);
      if (height > ceiling) height = nearestUnder(core, ceiling);
    }
    // Under the floor: the same core tone the octaves up that reach it, if it still sits under the tune.
    const placed = floor !== undefined && height < floor ? height + 12 * Math.ceil((floor - height) / 12) : height;
    const sounds = placed <= ceiling;
    last = { height, tune: tuneHeight };
    return sounds ? [{ ...note, tone: toneAt(frame, placed) }] : [];
  });
}

// ========================================
// THE FORM (spec §1.5)
// ========================================

/**
 * The letters a section of `passes` passes sings (spec §1.5): a letter a pass, `a` and `b` ending in the air, `A` and
 * `B` home. Two, three and four passes sing the table's form; one pass the family's last letter; five or more the form
 * for four started again for the passes there are, its last letter a capital so the section still ends home (Claude's
 * reading of "start it again" beside "the last letter always comes home", the plan's Open Question 27). None sings
 * nothing.
 */
export function formFor(family: TuneFamily, passes: number): string {
  const forms = TUNE_FORMS[family];
  if (passes < 1) return '';
  if (passes === 1) return forms[2].slice(-1);
  if (passes <= 4) return forms[passes as 2 | 3 | 4];
  const letters = Array.from({ length: passes }, (_, i) => forms[4][i % 4]);
  letters[passes - 1] = letters[passes - 1].toUpperCase();
  return letters.join('');
}

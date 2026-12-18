// ========================================
// THE TUNE MAKER (docs/specs/THE_SINGER.md §1.4, §1.5, §4)
// ========================================
// Pure: a tune written from a written progression (a key and roles) and its own stream; tuneBars.ts reads it into
// bars. It knows no song, no robot, no store and no clock, and never reads a section's built chords to write: every
// section of a type gets the same tune. A note on paper is a place in its chord's four core tones and an octave, never a
// pitch string (CLAUDE.md, Melody Logic). A height is semitones over C of the tune's octave 0: the octave is the note
// name's own (C to B), so a place and an octave are a pitch.
import alea from 'alea';

import { concrete, pick } from './chordWalk';
import { chordTones, frontPcs, mod12, passingScale, pitchClass, TAKEN_OUT } from './harmonySystem';
import {
  TUNE_B_LIFT_RUNGS,
  TUNE_BETWEEN_FROM_SLOTS,
  TUNE_BETWEEN_GAP_MIN,
  TUNE_BETWEEN_ODDS,
  TUNE_COUNTER_UNDER_MIN,
  TUNE_HALF_CLOSE_SLOTS,
  TUNE_LANDING_SLOTS,
  TUNE_MOVE_ODDS,
  TUNE_REDRAWS_MAX,
  TUNE_SLOTS_PER_CHORD,
  TUNE_SPAN_MAX,
  TUNE_SPAN_MIN,
  TUNE_START_ODDS,
  TUNE_WINDOW,
} from '../constants';
import { roleOf } from '../data/chordRoles';
import type { KeyName } from '../data/chordRoles';
import { TUNE_CELLS, TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { Written } from '../types/song';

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
  /** A core tone: its place in the chord's four (0 root, 1 fifth, 2 third or fourth, 3 first colour) and its
   *  octave, counted from the tune's first note's (C to B). Absent on a between note. */
  tone?: { place: 0 | 1 | 2 | 3; octave: number };
  between?: true;
}

// ========================================
// THE CORE TONES AND THE RUNGS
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
 * by `letters` sound on it (their core notes, both landings, and each between note's step-scale note) that are not among
 * the chord's front tones at `colours`, in order up from the root, each once. A between note's note is the step-scale
 * note strictly between its two neighbours nearest their middle, a tie to the one nearer the note after; no note there,
 * no need.
 */
export function tuneNeeds(
  tune: Tune,
  written: Written,
  colours: 1 | 2,
  letters: readonly ('A' | 'B')[]
): number[][] {
  const cores = coresOf(written);
  const needed = written.roles.map(() => new Set<number>());
  for (const letter of letters) {
    const idea = tune[letter];
    for (const note of sounded(idea)) {
      needed[note.chord].add(mod12(heightOf(note, cores[note.chord])));
    }
    idea.notes.forEach((note, i) => {
      if (note.tone) return;
      const pc = betweenPc(
        written,
        cores,
        note,
        idea.notes[i - 1],
        idea.notes[i + 1] ?? idea.landing.home
      );
      if (pc !== undefined) needed[note.chord].add(pc);
    });
  }
  return needed.map((set, chord) => {
    const root = cores[chord][0];
    const front = frontPcs(written.roles[chord], written.key, colours);
    return [...set]
      .filter((pc) => !front.includes(pc))
      .sort((a, b) => mod12(a - root) - mod12(b - root));
  });
}

/**
 * The pitch class a between note needs (tuneNeeds): the step-scale note of its chord strictly between its two
 * neighbours' heights nearest their middle, a tie to the one nearer `after`. Undefined where there is none, or a
 * neighbour is itself a between note.
 */
function betweenPc(
  written: Written,
  cores: readonly (readonly number[])[],
  note: TuneNote,
  before: TuneNote | undefined,
  after: TuneNote
): number | undefined {
  if (!before?.tone || !after.tone) return undefined;
  const from = heightOf(before, cores[before.chord]);
  const to = heightOf(after, cores[after.chord]);
  const scale = stepScale(written.roles[note.chord], written.key);
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const between: number[] = [];
  for (let h = lo + 1; h < hi; h++) if (scale.includes(mod12(h))) between.push(h);
  if (between.length === 0) return undefined;
  const middle = from + to;
  between.sort(
    (a, b) =>
      Math.abs(2 * a - middle) - Math.abs(2 * b - middle) || Math.abs(a - to) - Math.abs(b - to)
  );
  return mod12(between[0]);
}

/** Each chord's core tones in `written` (coreTones), in order: a note on paper reads its height on
 *  `cores[note.chord]`. */
export function coresOf(written: Written): number[][] {
  return written.roles.map((role) => coreTones(role, written.key));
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

// The rungs: the three readers on a chord's four core tones. The step scale's readers above are the same functions on
// any list, so these agree with them by construction; they stay until Task 16 of docs/tasks/THE_PITCH_WALK.md moves
// their callers, and are struck with it.

/**
 * The note `n` rungs up (or, negative, down) from `height` on `core`'s ladder: its four core tones laid octave on
 * octave by pitch (spec §1.4 of THE_SINGER). Each rung is the next ladder note that way, so from a note off the ladder
 * one rung up is the first ladder note over it. At 0, `height` itself.
 */
export function stepRungs(core: readonly number[], height: number, n: number): number {
  return stepDegrees(core, height, n);
}

/** The core tone of `core` nearest `height`, a tie to the lower (spec §1.4, rule 3). */
export function nearestCore(core: readonly number[], height: number): number {
  return nearestStep(core, height);
}

/** The rungs from `from` to `to` on `core`'s ladder, signed: up is positive. A note the chord does not hold counts
 *  from its nearest core tone (spec §1.4's moves; the sweep's `step` check counts the same way). */
export function rungsBetween(core: readonly number[], from: number, to: number): number {
  return stepsBetween(core, from, to);
}

// ========================================
// THE TUNE'S THREE DRAWS
// ========================================

const FAMILIES = Object.keys(TUNE_FORMS) as TuneFamily[];
const CELLS = Object.keys(TUNE_CELLS) as TuneCellName[];

/**
 * A tune's three draws on its stream (spec §4): its family, even over the four; A's cell, even over the cells not in
 * `taken` (so a song's verse, chorus and bridge sing three cells); B's cell, even over the cells other than A's. Three
 * draws whatever is used.
 */
export function tuneCells(
  stream: string,
  taken: readonly TuneCellName[] = []
): { family: TuneFamily; A: TuneCellName; B: TuneCellName } {
  const rand = alea(stream);
  const family = pick(FAMILIES, rand());
  const free = CELLS.filter((cell) => !taken.includes(cell));
  const A = pick(free.length > 0 ? free : CELLS, rand());
  const B = pick(
    CELLS.filter((cell) => cell !== A),
    rand()
  );
  return { family, A, B };
}

// ========================================
// AN IDEA'S BODY (spec §1.4, rules 1 to 6)
// ========================================

/** A note's height on its chord's core tones: its place's pitch class and its octave. A between note has none. */
export function heightOf(note: TuneNote, core: readonly number[]): number {
  if (!note.tone) throw new Error('heightOf: a between note has no height');
  return core[note.tone.place] + 12 * note.tone.octave;
}

/** A core tone as a note's tone: its place in `core` and its octave. */
function toneAt(core: readonly number[], height: number): NonNullable<TuneNote['tone']> {
  const octave = Math.floor(height / 12);
  return { place: core.indexOf(height - 12 * octave) as 0 | 1 | 2 | 3, octave };
}

/** The places TUNE_START_ODDS reads, in its order: the third (or fourth), the fifth, the root. */
const START_PLACES = [2, 1, 0] as const;

/** The moves TUNE_MOVE_ODDS reads, in its order, in rungs. */
const MOVES = [-1, 0, 1, -2, 2] as const;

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

/** The tune's window round A's first note `aFirst` (spec §1.4): from TUNE_WINDOW.under under it, TUNE_SPAN_MAX wide. */
function tuneWindow(aFirst: number): TuneWindow {
  const low = aFirst - TUNE_WINDOW.under;
  return { low, high: low + TUNE_SPAN_MAX };
}

/** The window round a first note at height `first` (rule 6): from TUNE_WINDOW.under under it to TUNE_WINDOW.over over it. */
export function windowAround(first: number): TuneWindow {
  return { low: first - TUNE_WINDOW.under, high: first + TUNE_WINDOW.over };
}

/** Rule 6's window round an idea's first note, cut to the tune's window `cap` where one is handed in (B's). */
function ideaWindow(first: number, cap?: TuneWindow): TuneWindow {
  const { low, high } = windowAround(first);
  return cap ? { low: Math.max(low, cap.low), high: Math.min(high, cap.high) } : { low, high };
}

/** The list a note's height is read on, a chord at a time: `frames[note.chord]` (today a chord's core tones). */
export function framesOf(written: Written): number[][] {
  return coresOf(written);
}

/**
 * The tune's whole window on `frames`: from TUNE_WINDOW.under under the lower of its two ideas' first notes to
 * TUNE_WINDOW.over over the higher (the window a singer's range must hold, tuneBars's octaveShift).
 */
export function tuneWindowOf(tune: Tune, frames: readonly (readonly number[])[]): TuneWindow {
  const firsts = [tune.A, tune.B].map((idea) => {
    const note = idea.notes[0] ?? idea.landing.home;
    return heightOf(note, frames[note.chord]);
  });
  return {
    low: Math.min(...firsts) - TUNE_WINDOW.under,
    high: Math.max(...firsts) + TUNE_WINDOW.over,
  };
}

/** Idea `letter`'s window on `frames`: round its first sounded note (windowAround). */
export function ideaWindowOf(
  tune: Tune,
  letter: 'A' | 'B',
  frames: readonly (readonly number[])[]
): TuneWindow {
  const note = sounded(tune[letter])[0];
  return windowAround(heightOf(note, frames[note.chord]));
}

/**
 * An idea's notes before its landing (spec §1.4, rules 1 to 6), on `written`'s chords in `cell`'s rhythm. The last
 * chord is the landing's; the chords before it are the body, the first half (rounded up) the first phrase and the
 * rest the second.
 *
 * 1. The first note is `from`, else the first chord's third (or fourth), fifth or root on TUNE_START_ODDS (one draw).
 * 2. The figure: the first chord plays the cell, each note a move from the one before on TUNE_MOVE_ODDS.figure.
 * 3. Every other chord of the first phrase starts on its own core tone nearest the first note and makes the figure's
 *    moves again (no draw).
 * 4. The first phrase's last chord is quiet for its last TUNE_HALF_CLOSE_SLOTS: a note that would start there is
 *    dropped and one that would run in is cut short. Its draws are taken all the same.
 * 5. The second phrase's chords play the cell on TUNE_MOVE_ODDS.climb, every note a move.
 * 6. No note leaves TUNE_WINDOW round the first note, cut to `cap` (B's: the tune's window, so the tune spans no more
 *    than TUNE_SPAN_MAX): a move that would goes the other way.
 *
 * After a move of two rungs the next move is one back, with no draw taken; a move that would sound a rung a third
 * time running is one rung up (Claude's reading, the plan's Task 3), and so is a later figure's start. Across a chord
 * change a move is counted from the new chord's core tone nearest the note before. `rand` is handed in so a stream (or
 * a test) owns the draws. With `climbs` (B's, spec §1.4) every chord after the figure climbs: no figure again, the
 * half close kept (Claude's reading).
 */
export function ideaBody(
  written: Written,
  cell: TuneCellName,
  rand: () => number,
  from?: number,
  climbs = false,
  cap?: TuneWindow
): TuneNote[] {
  const cores = coresOf(written);
  const bodyChords = written.roles.length - 1;
  if (bodyChords < 1) return [];
  const firstPhrase = Math.ceil(bodyChords / 2);
  const lengths: readonly number[] = TUNE_CELLS[cell];
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));

  const first = from ?? cores[0][START_PLACES[oddsIndex(TUNE_START_ODDS, rand())]];
  const { low, high } = ideaWindow(first, cap);
  const inside = (h: number) => h >= low && h <= high;
  const placed: Placed[] = [];

  /** Whether `height` would sound a third time running. */
  const thrice = (height: number) =>
    placed.length >= 2 && placed.at(-1)!.height === height && placed.at(-2)!.height === height;

  /** `move` rungs from the note before on `core`: turned where it would leave the window, one rung up where it would
   *  sound a third time; walked back inside where neither way stays in (a move of none from outside). */
  const moveFrom = (core: readonly number[], move: number): Placed['height'] => {
    const before = placed.at(-1)!.height;
    const base = nearestCore(core, before);
    let m = move === 0 && thrice(base) ? 1 : move;
    let h = stepRungs(core, base, m);
    if (!inside(h)) {
      m = -m;
      h = stepRungs(core, base, m);
    }
    while (!inside(h)) h = stepRungs(core, h, h < low ? 1 : -1);
    return h;
  };

  const place = (chord: number, i: number, height: number, start: boolean) => {
    const before = placed.at(-1);
    const move = start || !before ? undefined : rungsBetween(cores[chord], before.height, height);
    placed.push({ chord, slot: starts[i], slots: lengths[i], height, move });
  };

  /** The next move's size: one back after two, with no draw; else `chosen()`, a draw or the figure's copy. */
  const nextMove = (chosen: () => number) => {
    const last = placed.at(-1)?.move;
    if (last !== undefined && Math.abs(last) === 2) return -Math.sign(last);
    return chosen();
  };
  const drawn = (odds: readonly number[]) => () => MOVES[oddsIndex(odds, rand())];

  // Rule 2, the figure.
  place(0, 0, first, true);
  for (let i = 1; i < lengths.length; i++) {
    place(0, i, moveFrom(cores[0], nextMove(drawn(TUNE_MOVE_ODDS.figure))), false);
  }
  const figure = placed.slice(1).map((p) => p.move!);

  /** Rule 5's chord: the cell on TUNE_MOVE_ODDS.climb, every note a move. */
  const climb = (chord: number) => {
    for (let i = 0; i < lengths.length; i++) {
      place(chord, i, moveFrom(cores[chord], nextMove(drawn(TUNE_MOVE_ODDS.climb))), false);
    }
  };

  // Rule 3, the figure again (B climbs instead). Its copy is the figure's own moves; only a move the window turned
  // makes the one after it differ (one back after two).
  for (let chord = 1; chord < firstPhrase; chord++) {
    if (climbs) {
      climb(chord);
      continue;
    }
    const core = cores[chord];
    const nearest = nearestCore(core, first);
    place(chord, 0, thrice(nearest) ? stepRungs(core, nearest, 1) : nearest, true);
    for (let i = 1; i < lengths.length; i++) {
      place(
        chord,
        i,
        moveFrom(
          core,
          nextMove(() => figure[i - 1])
        ),
        false
      );
    }
  }

  // Rule 4, the half close.
  const quiet = TUNE_SLOTS_PER_CHORD - TUNE_HALF_CLOSE_SLOTS;
  for (let k = placed.length - 1; k >= 0 && placed[k].chord === firstPhrase - 1; k--) {
    const p = placed[k];
    if (p.slot >= quiet) placed.splice(k, 1);
    else if (p.slot + p.slots > quiet) p.slots = quiet - p.slot;
  }

  // Rule 5, the climb.
  for (let chord = firstPhrase; chord < bodyChords; chord++) climb(chord);

  return placed.map((p) => ({
    chord: p.chord,
    slot: p.slot,
    slots: p.slots,
    tone: toneAt(cores[p.chord], p.height),
  }));
}

// ========================================
// THE TWO LANDINGS (spec §1.4, rule 8)
// ========================================

/** The height of pitch class `pc` nearest `before` inside [low, high], the lower on a tie; where the nearest is
 *  outside, the next nearest. A window is twelve semitones wide or more (A's nineteen; B's cut to the tune's window
 *  keeps at least that, B starting no more than two rungs over A), so some octave always fits. */
function octaveNear(pc: number, before: number, low: number, high: number): number {
  const under = pc + 12 * Math.floor((before - pc) / 12);
  const heights = [-2, -1, 0, 1, 2].map((k) => under + 12 * k);
  heights.sort((a, b) => Math.abs(a - before) - Math.abs(b - before) || a - b);
  return heights.find((h) => h >= low && h <= high) ?? heights[0];
}

/**
 * An idea's two landings on the last chord of `written` (spec §1.4, rule 8), `before` the note before (the body's
 * last; with no body, the first note) and the window counted from `first`, the idea's first note. Each is one note on
 * slot 0, TUNE_LANDING_SLOTS long, so the chord's second half is the breath.
 *
 * - Home: of the chord's root, third (or fourth) and fifth, the key's tonic, else the key's third, else its fifth;
 *   where the triad holds none of them, the chord's root.
 * - In the air: the chord's first colour or its fifth, whichever is nearer `before` (the lower on a tie); never the
 *   note home takes, so where home is the fifth, the first colour.
 *
 * Each in the octave nearest `before`, at or under it on a tie, inside the window (cut to `cap`, as ideaBody's).
 */
export function landingsOf(
  written: Written,
  before: number,
  first: number = before,
  cap?: TuneWindow
): { home: TuneNote; air: TuneNote } {
  const chord = written.roles.length - 1;
  const core = coreTones(written.roles[chord], written.key);
  const tonic = pitchClass(written.key);
  const { low, high } = ideaWindow(first, cap);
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
    slots: TUNE_LANDING_SLOTS,
    tone: toneAt(core, height),
  });
  return { home: note(homeHeight), air: note(airs[0]) };
}

// ========================================
// AN IDEA WHOLE (spec §1.4, rules 7 and 9)
// ========================================

/** An idea (spec §1.4, §4): its cell, its notes before the landing (between notes among them) and its two
 *  landings. */
export interface Idea {
  cell: TuneCellName;
  notes: readonly TuneNote[];
  landing: { home: TuneNote; air: TuneNote };
  /** Kept after TUNE_REDRAWS_MAX flat redraws: the sweep marks it. */
  flat?: true;
}

/**
 * Rule 7: wherever two notes next to each other in one chord are TUNE_BETWEEN_GAP_MIN semitones or more apart and the
 * first is TUNE_BETWEEN_FROM_SLOTS or longer, one draw; under TUNE_BETWEEN_ODDS the first note gives its last two slots
 * to a between note, which has no tone on paper. One draw at each place, whether it marks or not.
 */
function markBetween(
  written: Written,
  body: readonly TuneNote[],
  cores: readonly (readonly number[])[],
  rand: () => number
): TuneNote[] {
  return body.flatMap((note, i) => {
    const next = body[i + 1];
    const place =
      next?.chord === note.chord &&
      note.slots >= TUNE_BETWEEN_FROM_SLOTS &&
      Math.abs(heightOf(next, cores[next.chord]) - heightOf(note, cores[note.chord])) >=
        TUNE_BETWEEN_GAP_MIN;
    // A place with no step-scale note between its two notes has no pitch for a between note to sing: none is marked
    // (THE_PITCH_WALK §1.6, the switch). The draw is taken at every place, marked or not, so the stream does not move.
    if (
      !place ||
      rand() >= TUNE_BETWEEN_ODDS ||
      betweenPc(written, cores, note, note, next) === undefined
    )
      return [note];
    const slots = note.slots - 2;
    return [
      { ...note, slots },
      { chord: note.chord, slot: note.slot + slots, slots: 2, between: true as const },
    ];
  });
}

/** One try at an idea: its body, its between marks, its landings. With no body (a progression of one chord) the
 *  first note is drawn here, and the idea is its landings. */
function tryIdea(
  written: Written,
  cell: TuneCellName,
  rand: () => number,
  from: number | undefined,
  climbs: boolean,
  cap: TuneWindow | undefined
): Idea {
  const cores = coresOf(written);
  const body = ideaBody(written, cell, rand, from, climbs, cap);
  const first =
    body.length > 0
      ? heightOf(body[0], cores[0])
      : (from ?? cores[0][START_PLACES[oddsIndex(TUNE_START_ODDS, rand())]]);
  const notes = markBetween(written, body, cores, rand);
  const before = body.length > 0 ? heightOf(body.at(-1)!, cores[body.at(-1)!.chord]) : first;
  return { cell, notes, landing: landingsOf(written, before, first, cap) };
}

/** The span of an idea's body and its home landing in semitones (spec §1.4, rule 9): between notes have no height. */
function spanOf(idea: Idea, written: Written): number {
  const heights = [...idea.notes, idea.landing.home]
    .filter((note) => note.tone)
    .map((note) => heightOf(note, coreTones(written.roles[note.chord], written.key)));
  return Math.max(...heights) - Math.min(...heights);
}

/**
 * An idea whole (spec §1.4): its body (ideaBody), its between notes (rule 7), then its landings (rule 8). Rule 9: an
 * idea whose body and home landing span under TUNE_SPAN_MIN semitones is drawn again, on down the same `rand`, up to
 * TUNE_REDRAWS_MAX times; the last is then kept with `flat`. `from`, where handed in (B's), is every try's first note;
 * `climbs` and `cap` are ideaBody's.
 */
export function writeIdea(
  written: Written,
  cell: TuneCellName,
  rand: () => number,
  from?: number,
  climbs = false,
  cap?: TuneWindow
): Idea {
  for (let tries = 0; ; tries++) {
    const idea = tryIdea(written, cell, rand, from, climbs, cap);
    if (spanOf(idea, written) >= TUNE_SPAN_MIN) return idea;
    if (tries === TUNE_REDRAWS_MAX) return { ...idea, flat: true };
  }
}

// ========================================
// A TUNE (spec §1.4, §1.5)
// ========================================

/** A section type's tune in a song (spec §1.4, §1.5, §4): its family and its two ideas. */
export interface Tune {
  family: TuneFamily;
  A: Idea;
  B: Idea;
}

/** An idea's notes that have a height: its body's core notes and both landings. */
export const sounded = (idea: Idea) =>
  [...idea.notes, idea.landing.home, idea.landing.air].filter((note) => note.tone);

/** An idea's peak (spec §1.4, rule 5): its highest note, its landings counted. */
function peakOf(idea: Idea, cores: readonly (readonly number[])[]): number {
  return Math.max(...sounded(idea).map((note) => heightOf(note, cores[note.chord])));
}

/**
 * The tune of `written` on `stream` (spec §1.4): tuneCells's family and two cells; idea A on `${stream}:A` in A's cell;
 * idea B on `${stream}:B` in B's. B's first note is TUNE_B_LIFT_RUNGS rungs over A's on the first chord; every chord
 * of its body after the figure climbs; its octaves are counted from A's first note (one frame of heights for both),
 * and its window is cut to the tune's (tuneWindow round A's first note), so the tune spans no more than
 * TUNE_SPAN_MAX. B holds the tune's high point: where its peak is not over A's, its highest body note (the first, on a
 * tie) moves up to the first rung over A's peak on its own chord. A's cell is none of `taken`.
 */
export function writeTune(
  written: Written,
  stream: string,
  taken: readonly TuneCellName[] = []
): Tune {
  const cores = coresOf(written);
  const cells = tuneCells(stream, taken);
  const A = writeIdea(written, cells.A, alea(`${stream}:A`));
  const aFirst = A.notes[0] ?? A.landing.home;
  const aFirstHeight = heightOf(aFirst, cores[aFirst.chord]);
  const lift = stepRungs(cores[0], aFirstHeight, TUNE_B_LIFT_RUNGS);
  const B = writeIdea(written, cells.B, alea(`${stream}:B`), lift, true, tuneWindow(aFirstHeight));
  const aPeak = peakOf(A, cores);
  if (peakOf(B, cores) > aPeak) return { family: cells.family, A, B };

  const heights = B.notes.map((note) =>
    note.tone ? heightOf(note, cores[note.chord]) : -Infinity
  );
  const top = heights.indexOf(Math.max(...heights));
  if (top < 0 || heights[top] === -Infinity) return { family: cells.family, A, B };
  const notes = B.notes.map((note, k) => {
    if (k !== top) return note;
    const core = cores[note.chord];
    return { ...note, tone: toneAt(core, stepRungs(core, aPeak, 1)) };
  });
  return { family: cells.family, A, B: { ...B, notes } };
}

/**
 * `tune` with both ideas' landings worked out again on the last chord of `written` (spec §1.8): an outro that plays the
 * chords of the section before, its last role swapped for one that ends, still lands home. Each idea lands from its own
 * last note, its window round its first (landingsOf), B's cut to the tune's as writeTune cuts it; its notes, its cell
 * and the family do not move. `written` holds the tune's chords but its last.
 */
export function relanded(tune: Tune, written: Written): Tune {
  const cores = coresOf(written);
  const firstOf = (idea: Idea) => {
    const first = idea.notes[0] ?? idea.landing.home;
    return heightOf(first, cores[first.chord]);
  };
  const again = (idea: Idea, cap?: TuneWindow): Idea => {
    const firstHeight = firstOf(idea);
    const last = idea.notes.at(-1);
    const before = last ? heightOf(last, cores[last.chord]) : firstHeight;
    return { ...idea, landing: landingsOf(written, before, firstHeight, cap) };
  };
  return { ...tune, A: again(tune.A), B: again(tune.B, tuneWindow(firstOf(tune.A))) };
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
 * Every half of every chord of `written` is filled. A between note is a note the tune starts (it sounds as one; Claude's
 * reading of "starts two notes or more", beside rule 7's between notes).
 *
 * `cores` is `coresOf(written)`, for a caller that has it already.
 *
 * The tones, each a core tone of its chord, in the tune's own frame of octaves (the singer's octave is the reader's):
 * - Rule 3: the first is the nearest core tone TUNE_COUNTER_UNDER_MIN semitones or more under the lowest note the tune
 *   sounds while it plays: the note sounding as it starts (the last it started, in a rest), every note the tune starts
 *   before it ends, and a between note sounding in that span (taken as a semitone over the lower of its neighbours, the
 *   least it can be).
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
  cores: readonly (readonly number[])[] = coresOf(written),
  floor?: number
): TuneNote[] {
  const half = TUNE_SLOTS_PER_CHORD / 2;
  const end = idea.landing[landing];
  const tune = [...idea.notes, end];
  const heard = tune
    .filter((note) => note.tone)
    .sort((a, b) => a.chord - b.chord || a.slot - b.slot);
  /** The height of the tune's note sounding as the note at `chord`, `slot` starts. */
  const tuneAt = (chord: number, slot: number): number => {
    const started = heard.filter(
      (note) => note.chord < chord || (note.chord === chord && note.slot <= slot)
    );
    const note = started.at(-1) ?? heard[0];
    return heightOf(note, cores[note.chord]);
  };
  /** The lowest height the tune sounds while the note at `chord`, `slot`, `slots` long plays: the note sounding as it
   *  starts, every note the tune starts before it ends, and a between note sounding in the span, which lies strictly
   *  between its neighbours, so over the lower of them by a semitone at the least. */
  const lowestIn = (chord: number, slot: number, slots: number): number => {
    const until = slot + slots;
    let low = tuneAt(chord, slot);
    tune.forEach((note, i) => {
      if (note.chord !== chord) return;
      if (note.tone) {
        if (note.slot > slot && note.slot < until) low = Math.min(low, heightOf(note, cores[chord]));
      } else if (note.slot < until && note.slot + note.slots > slot) {
        const next = [tune[i - 1], tune[i + 1]].filter((n) => n?.tone);
        low = Math.min(low, ...next.map((n) => heightOf(n, cores[n.chord]) + 1));
      }
    });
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
    const core = cores[note.chord];
    const tuneHeight = tuneAt(note.chord, note.slot);
    const ceiling = lowestIn(note.chord, note.slot, note.slots) - TUNE_COUNTER_UNDER_MIN;
    let height: number;
    if (!last) {
      height = nearestUnder(core, ceiling);
    } else {
      const inBreath = note.chord === written.roles.length - 1 && note.slot >= breathFrom;
      const move = inBreath ? -1 : Math.sign(last.tune - tuneHeight);
      height = stepRungs(core, nearestCore(core, last.height), move);
      if (height > ceiling) height = nearestUnder(core, ceiling);
    }
    // Under the floor: the same core tone the octaves up that reach it, if it still sits under the tune.
    const placed = floor !== undefined && height < floor ? height + 12 * Math.ceil((floor - height) / 12) : height;
    const sounds = placed <= ceiling;
    last = { height, tune: tuneHeight };
    return sounds ? [{ ...note, tone: toneAt(core, placed) }] : [];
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

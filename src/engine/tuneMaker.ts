// ========================================
// THE TUNE MAKER (docs/specs/THE_SINGER.md §1.3 to §1.7, §4)
// ========================================
// Pure: a tune written from a written progression (a key and roles) and its own stream, and read into bars. It knows
// no song, no robot, no store and no clock, and never reads a section's built chords to write: every section of a type
// gets the same tune. A note on paper is a place in its chord's four core tones and an octave, never a pitch string
// (CLAUDE.md, Melody Logic). A height is semitones over C of the tune's octave 0: the octave is the note name's own
// (C to B), so a place and an octave are a pitch.
import alea from 'alea';

import { concrete, pick } from './chordWalk';
import { chordTones, pitchClass } from './harmonySystem';
import {
  DEFAULT_NOTE_OCTAVE,
  TUNE_B_LIFT_RUNGS,
  TUNE_BETWEEN_FROM_SLOTS,
  TUNE_BETWEEN_GAP_MIN,
  TUNE_BETWEEN_ODDS,
  TUNE_HALF_CLOSE_SLOTS,
  TUNE_LANDING_SLOTS,
  TUNE_MOVE_ODDS,
  TUNE_REDRAWS_MAX,
  TUNE_SLOTS_PER_CHORD,
  TUNE_SPAN_MIN,
  TUNE_START_ODDS,
  TUNE_WINDOW,
} from '../constants';
import { roleOf } from '../data/chordRoles';
import type { KeyName } from '../data/chordRoles';
import { TUNE_CELLS, TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import type { MelodyEvent, NoteDuration } from '../types/Robot';
import type { SongSection, Written } from '../types/song';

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

/** The ladder notes of `core` in the octave of `height` and the one either side, low to high. */
function ladderAround(core: readonly number[], height: number): number[] {
  const base = 12 * Math.floor(height / 12);
  return [-12, 0, 12].flatMap((o) => core.map((pc) => base + o + pc)).sort((a, b) => a - b);
}

/**
 * The note `n` rungs up (or, negative, down) from `height` on `core`'s ladder: its four core tones laid octave on
 * octave by pitch (spec §1.4). Each rung is the next ladder note that way, so from a note off the ladder one rung up
 * is the first ladder note over it. At 0, `height` itself.
 */
export function stepRungs(core: readonly number[], height: number, n: number): number {
  let at = height;
  for (let k = 0; k < Math.abs(n); k++) {
    const ladder = ladderAround(core, at);
    const from = at;
    at = n > 0 ? ladder.find((h) => h > from)! : ladder.filter((h) => h < from).at(-1)!;
  }
  return at;
}

/** The core tone of `core` nearest `height`, a tie to the lower (spec §1.4, rule 3). */
export function nearestCore(core: readonly number[], height: number): number {
  let best = Number.NaN;
  for (const h of ladderAround(core, height)) {
    if (Number.isNaN(best) || Math.abs(h - height) < Math.abs(best - height)) best = h;
  }
  return best;
}

/** A ladder note's place on the ladder, counted in rungs from the lowest tone of octave 0. */
function rungIndex(core: readonly number[], height: number): number {
  const sorted = [...core].sort((a, b) => a - b);
  const octave = Math.floor(height / 12);
  return 4 * octave + sorted.indexOf(height - 12 * octave);
}

/** The rungs from `from` to `to` on `core`'s ladder, signed: up is positive. A note the chord does not hold counts
 *  from its nearest core tone (spec §1.4's moves; the sweep's `step` check counts the same way). */
export function rungsBetween(core: readonly number[], from: number, to: number): number {
  return rungIndex(core, nearestCore(core, to)) - rungIndex(core, nearestCore(core, from));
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
 * 6. No note leaves TUNE_WINDOW round the first note: a move that would goes the other way.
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
  climbs = false
): TuneNote[] {
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const bodyChords = written.roles.length - 1;
  if (bodyChords < 1) return [];
  const firstPhrase = Math.ceil(bodyChords / 2);
  const lengths: readonly number[] = TUNE_CELLS[cell];
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));

  const first = from ?? cores[0][START_PLACES[oddsIndex(TUNE_START_ODDS, rand())]];
  const low = first - TUNE_WINDOW.under;
  const high = first + TUNE_WINDOW.over;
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
 *  outside, the next nearest. The window is nineteen semitones wide, so some octave always fits. */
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
 * Each in the octave nearest `before`, at or under it on a tie, inside the window.
 */
export function landingsOf(
  written: Written,
  before: number,
  first: number = before
): { home: TuneNote; air: TuneNote } {
  const chord = written.roles.length - 1;
  const core = coreTones(written.roles[chord], written.key);
  const tonic = pitchClass(written.key);
  const low = first - TUNE_WINDOW.under;
  const high = first + TUNE_WINDOW.over;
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
    if (!place || rand() >= TUNE_BETWEEN_ODDS) return [note];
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
  climbs: boolean
): Idea {
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const body = ideaBody(written, cell, rand, from, climbs);
  const first =
    body.length > 0
      ? heightOf(body[0], cores[0])
      : (from ?? cores[0][START_PLACES[oddsIndex(TUNE_START_ODDS, rand())]]);
  const notes = markBetween(body, cores, rand);
  const before = body.length > 0 ? heightOf(body.at(-1)!, cores[body.at(-1)!.chord]) : first;
  return { cell, notes, landing: landingsOf(written, before, first) };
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
 * `climbs` is ideaBody's.
 */
export function writeIdea(
  written: Written,
  cell: TuneCellName,
  rand: () => number,
  from?: number,
  climbs = false
): Idea {
  for (let tries = 0; ; tries++) {
    const idea = tryIdea(written, cell, rand, from, climbs);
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
const sounded = (idea: Idea) =>
  [...idea.notes, idea.landing.home, idea.landing.air].filter((note) => note.tone);

/** An idea's peak (spec §1.4, rule 5): its highest note, its landings counted. */
function peakOf(idea: Idea, cores: readonly (readonly number[])[]): number {
  return Math.max(...sounded(idea).map((note) => heightOf(note, cores[note.chord])));
}

/**
 * The tune of `written` on `stream` (spec §1.4): tuneCells's family and two cells; idea A on `${stream}:A` in A's cell;
 * idea B on `${stream}:B` in B's. B's first note is TUNE_B_LIFT_RUNGS rungs over A's on the first chord; every chord
 * of its body after the figure climbs; its octaves are counted from A's first note (one frame of heights for both). B
 * holds the tune's high point: where its peak is not over A's, its highest body note (the first, on a tie) moves up to
 * the first rung over A's peak on its own chord. A's cell is none of `taken`.
 */
export function writeTune(
  written: Written,
  stream: string,
  taken: readonly TuneCellName[] = []
): Tune {
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const cells = tuneCells(stream, taken);
  const A = writeIdea(written, cells.A, alea(`${stream}:A`));
  const aFirst = A.notes[0] ?? A.landing.home;
  const lift = stepRungs(cores[0], heightOf(aFirst, cores[aFirst.chord]), TUNE_B_LIFT_RUNGS);
  const B = writeIdea(written, cells.B, alea(`${stream}:B`), lift, true);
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
 * last note, its window round its first (landingsOf); its notes, its cell and the family do not move. `written` holds
 * the tune's chords but its last.
 */
export function relanded(tune: Tune, written: Written): Tune {
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const again = (idea: Idea): Idea => {
    const first = idea.notes[0] ?? idea.landing.home;
    const firstHeight = heightOf(first, cores[first.chord]);
    const last = idea.notes.at(-1);
    const before = last ? heightOf(last, cores[last.chord]) : firstHeight;
    return { ...idea, landing: landingsOf(written, before, firstHeight) };
  };
  return { ...tune, A: again(tune.A), B: again(tune.B) };
}

// ========================================
// READ ON A SECTION'S CHORDS (spec §1.6)
// ========================================

/** A section as the reader needs it: its written progression and its built chords, one a role. */
export type TuneSection = Pick<SongSection, 'written' | 'chords'>;

/** A note of an idea read on a section's chords (spec §1.6): its chord and slots on paper, the slot of its chord that
 *  sounds it (0 to 7) and its octave (C to B), counted from the tune's. */
export interface ReadNote {
  chord: number;
  slot: number;
  slots: number;
  noteIndex: number;
  octave: number;
  between?: true;
}

/** The idea a letter sings (`a`, `A` idea A; `b`, `B` idea B) and its notes on paper, its landing last: a capital the
 *  home landing, a small letter the one in the air. */
function paperOf(tune: Tune, letter: string): TuneNote[] {
  const idea = letter.toLowerCase() === 'b' ? tune.B : tune.A;
  const capital = letter === letter.toUpperCase();
  return [...idea.notes, capital ? idea.landing.home : idea.landing.air];
}

const pcOfHeight = (height: number) => ((height % 12) + 12) % 12;

/**
 * Paper notes read on `section`'s chords (spec §1.6). A core note is the first slot of its chord that holds its pitch
 * class, in the octave its height gives; a core tone no slot holds is not sung. A between note is a slot of its chord
 * whose note lies strictly between the notes either side of it, the nearest the middle (a tie to the one nearer the
 * note after; then the first slot); with none, it is not sung and the note before it sounds on through its slots.
 */
function readOn(paper: readonly TuneNote[], section: TuneSection): ReadNote[] {
  const { written, chords } = section;
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const height = (note: TuneNote) => heightOf(note, cores[note.chord]);
  const read: ReadNote[] = [];
  paper.forEach((note, i) => {
    const pcs = chords[note.chord].notes.map(pitchClass);
    const at = { chord: note.chord, slot: note.slot, slots: note.slots };
    if (note.tone) {
      const h = height(note);
      const noteIndex = pcs.indexOf(pcOfHeight(h));
      if (noteIndex >= 0) read.push({ ...at, noteIndex, octave: Math.floor(h / 12) });
      return;
    }
    const before = height(paper[i - 1]);
    const after = height(paper[i + 1]);
    const low = Math.min(before, after);
    const high = Math.max(before, after);
    const middle = (before + after) / 2;
    let best: { noteIndex: number; h: number } | undefined;
    for (let h = low + 1; h < high; h++) {
      const noteIndex = pcs.indexOf(pcOfHeight(h));
      if (noteIndex < 0) continue;
      const nearer =
        !best ||
        Math.abs(h - middle) < Math.abs(best.h - middle) ||
        (Math.abs(h - middle) === Math.abs(best.h - middle) &&
          Math.abs(h - after) < Math.abs(best.h - after));
      if (nearer) best = { noteIndex, h };
    }
    if (best) {
      read.push({
        ...at,
        noteIndex: best.noteIndex,
        octave: Math.floor(best.h / 12),
        between: true,
      });
      return;
    }
    const last = read.at(-1);
    if (last && last.chord === note.chord && last.slot + last.slots === note.slot)
      last.slots += note.slots;
  });
  return read;
}

/**
 * One pass of a tune's idea read on a section's chords (spec §1.6): `letter` `a` or `A` idea A, `b` or `B` idea B; a
 * capital its home landing, a small letter its landing in the air. `section` is the written progression and the built
 * chords of the section that sings it (the plan's Open Question 32: a place needs its chord's role and key to become a
 * pitch class). A core note is the first slot of its chord that holds it; a between note a slot strictly between its
 * neighbours, the nearest the middle, else not sung and the note before sounds on; a core tone no slot holds is not
 * sung (the sweep's `slot` check lists it). Octaves are the tune's own, counted from its first note's (tuneBar places
 * them in a singer's range).
 */
export function ideaOnChords(tune: Tune, letter: string, section: TuneSection): ReadNote[] {
  return readOn(paperOf(tune, letter), section);
}

// ========================================
// IN BARS (spec §1.3, §1.6)
// ========================================

/** Where a bar sits in its section: chord `chord`'s bar `bar` (0 to hold − 1), at the section's hold. */
export interface TuneAt {
  chord: number;
  bar: number;
  hold: 1 | 2 | 4;
}

/** The sixteenths in a bar. */
const BAR_STEPS = 16;

/** The longest note name not over `sixteenths`: a placeholder `length`, the event's `sixteenths` its real length. */
function lengthName(sixteenths: number): NoteDuration {
  if (sixteenths >= 16) return '1n';
  if (sixteenths >= 8) return '2n';
  if (sixteenths >= 4) return '4n';
  if (sixteenths >= 2) return '8n';
  return '16n';
}

/** Read notes cut into the events of bar `at`: slot `s` at sixteenth `s × hold` of its chord, a note of `n` slots
 *  `n × hold` sixteenths, cut at the bar line and struck again on the next bar's first step. */
function cutInBars(
  read: readonly ReadNote[],
  at: TuneAt,
  idOf: (k: number) => string
): MelodyEvent[] {
  const from = BAR_STEPS * at.bar;
  const to = from + BAR_STEPS;
  return read
    .filter((note) => note.chord === at.chord)
    .flatMap((note, k) => {
      const start = Math.max(note.slot * at.hold, from);
      const end = Math.min((note.slot + note.slots) * at.hold, to);
      if (end <= start) return [];
      const sixteenths = end - start;
      return [
        {
          id: idOf(k),
          startStep: start - from + 1,
          length: lengthName(sixteenths),
          noteIndex: note.noteIndex,
          octave: note.octave,
          sixteenths,
        },
      ];
    });
}

/**
 * The events of bar `at.bar` of chord `at.chord` of a tune's pass (spec §1.3, §1.6), `letter` and `section` as
 * ideaOnChords reads them. Slot `s` of a chord falls in bar `floor(s × hold ÷ 16)` on step `(s × hold) mod 16 + 1`, and
 * a note of `n` slots is `n × hold` sixteenths. At a hold of 4 a note that would cross a bar line is cut there and
 * struck again on the next bar's first step: two events, nothing held over. Each event has an id of its own, its
 * `noteIndex`, its `octave` and its length in `sixteenths` (its `length` a placeholder name); no rest, no mark. With a
 * `singer`, the tune sits in its range (octaveShift; a note still outside folds an octave in); with none, in the tune's
 * own octaves, counted from its first note's (the sweep reads it so).
 */
export function tuneBar(
  tune: Tune,
  letter: string,
  section: TuneSection,
  at: TuneAt,
  singer?: TuneSinger
): MelodyEvent[] {
  const paper = paperOf(tune, letter);
  const cores = section.written.roles.map((role) => coreTones(role, section.written.key));
  const developedPaper = developed(
    paper,
    cores,
    singer?.position ?? 0,
    (singer?.floor ?? 1) / at.hold
  );
  const read = readOn(developedPaper, section);
  const placed = singer
    ? inRange(read, octaveShift(tune, section.written, singer.range), singer.range)
    : read;
  return cutInBars(placed, at, (k) => `tune:${letter}:${at.chord}:${at.bar}:${k}`);
}

// ========================================
// IN A SINGER'S OCTAVE (spec §1.6)
// ========================================

/** What a singer brings to its tune's bar (spec §1.6, §1.7): its Octave Min and Max. */
export interface TuneSinger {
  range: readonly [number, number];
  /** How far the tune is developed (spec §1.7): 0 as written, under 0 calmer, over 0 busier; a caller works it out
   *  with positionAtFullness from tuneChanges' counts. 0 when absent. */
  position?: number;
  /** The shortest note a busy change may leave, in sixteenths (developmentFloor). 1 when absent. */
  floor?: number;
}

// ========================================
// DEVELOPED (spec §1.7)
// ========================================

/** A quarter of a chord, in slots: the second and fourth quarters start on it, and a note this long or longer is
 *  struck again on a busy change. */
const QUARTER = TUNE_SLOTS_PER_CHORD / 4;

/**
 * An idea's calm changes on paper (spec §1.7), in the order they are made: each ties a note into the note before it in
 * its chord. The between notes; then the notes that start off a quarter of their chord; then the notes on its second
 * and fourth quarters; the last note first in each. The floor, the notes on each chord's first slot and its middle, is
 * never tied.
 */
function calmChanges(paper: readonly TuneNote[]): TuneNote[] {
  const tied = paper.filter((note, i) => i > 0 && paper[i - 1].chord === note.chord);
  const lastFirst = (keep: (note: TuneNote) => boolean) => tied.filter(keep).reverse();
  return [
    ...lastFirst((note) => note.between === true),
    ...lastFirst((note) => !note.between && note.slot % QUARTER !== 0),
    ...lastFirst(
      (note) => !note.between && note.slot % QUARTER === 0 && note.slot % (2 * QUARTER) !== 0
    ),
  ];
}

/** A busy change on paper (spec §1.7): a between note added at a place rule 7 left unmarked, or a note struck again
 *  halfway. */
interface BusyChange {
  kind: 'between' | 'strike';
  note: TuneNote;
}

/**
 * An idea's busy changes on paper (spec §1.7), in the order they are made. First a between note at each place rule 7
 * left unmarked (a note of TUNE_BETWEEN_FROM_SLOTS or more whose next note in its chord is TUNE_BETWEEN_GAP_MIN
 * semitones or more away), the first first. Then each note a quarter of its chord or longer, as long as it is once
 * those between notes are in (Claude's reading: a note that gave its last two slots away is struck as what is left),
 * the longest first, the first on a tie: the landing among them.
 */
function busyChanges(
  paper: readonly TuneNote[],
  cores: readonly (readonly number[])[]
): BusyChange[] {
  const height = (note: TuneNote) => heightOf(note, cores[note.chord]);
  const places = paper.filter((note, i) => {
    const next = paper[i + 1];
    return (
      note.tone !== undefined &&
      next?.tone !== undefined &&
      next.chord === note.chord &&
      note.slots >= TUNE_BETWEEN_FROM_SLOTS &&
      Math.abs(height(next) - height(note)) >= TUNE_BETWEEN_GAP_MIN
    );
  });
  const left = (note: TuneNote) => note.slots - (places.includes(note) ? 2 : 0);
  const struck = paper
    .filter((note) => note.tone && left(note) >= QUARTER)
    .sort((a, b) => left(b) - left(a));
  return [
    ...places.map((note) => ({ kind: 'between' as const, note })),
    ...struck.map((note) => ({ kind: 'strike' as const, note })),
  ];
}

/**
 * `paper` developed `position` changes (spec §1.7): under 0 that many calm changes, over 0 that many busy changes, a
 * position past either end the end. A busy change that would leave a note under `floorSlots` is skipped and does not
 * count. Nothing moves a written note's start or its pitch, and nothing sounds where the idea as written rests.
 */
function developed(
  paper: readonly TuneNote[],
  cores: readonly (readonly number[])[],
  position: number,
  floorSlots: number
): TuneNote[] {
  const work = paper.map((note) => ({ ...note }));
  if (position < 0) {
    for (const note of calmChanges(work).slice(0, -position)) {
      const i = work.indexOf(note);
      const before = work[i - 1];
      before.slots = note.slot + note.slots - before.slot;
      work.splice(i, 1);
    }
    return work;
  }
  let landed = 0;
  for (const { kind, note } of busyChanges(work, cores)) {
    if (landed >= position) break;
    const i = work.indexOf(note);
    if (kind === 'between') {
      if (Math.min(note.slots - 2, 2) < floorSlots) continue;
      note.slots -= 2;
      work.splice(i + 1, 0, {
        chord: note.chord,
        slot: note.slot + note.slots,
        slots: 2,
        between: true,
      });
    } else {
      const half = note.slots / 2;
      if (half < floorSlots) continue;
      note.slots = half;
      work.splice(i + 1, 0, { ...note, slot: note.slot + half });
    }
    landed++;
  }
  return work;
}

/** How many calm and busy changes a pass of `letter` has on paper (spec §1.7), for positionAtFullness: its calm limit
 *  and its busiest position. `written` is the tune's written progression: a busy place is a leap, which needs its
 *  chords' core tones (the plan's Task 11 names two arguments; the third is Claude's). */
export function tuneChanges(
  tune: Tune,
  letter: string,
  written: Written
): { calm: number; busy: number } {
  const paper = paperOf(tune, letter);
  const cores = written.roles.map((role) => coreTones(role, written.key));
  return { calm: calmChanges(paper).length, busy: busyChanges(paper, cores).length };
}

/** The octave of a height: its note name's own (C to B). */
const octaveOf = (height: number) => Math.floor(height / 12);

/**
 * The octaves to add to every note of `tune` for a singer of `range` (spec §1.6): the shift that puts its whole window
 * (A's and B's together: TUNE_WINDOW round each idea's first note) inside the range, with A's first note in the octave
 * nearest DEFAULT_NOTE_OCTAVE that allows it. Where no shift does (the window spans four octave numbers in about one
 * tune in five, past a seeded range's three), "the nearest octave": the shift that leaves the fewest of the tune's notes
 * on paper outside the range (both ideas, both landings each), then A's first note nearest DEFAULT_NOTE_OCTAVE
 * (Claude's reading; the plan's Task 10). One shift for the tune, so both ideas and both landings move together.
 */
function octaveShift(tune: Tune, written: Written, range: readonly [number, number]): number {
  const cores = written.roles.map((role) => coreTones(role, written.key));
  const heightIn = (note: TuneNote) => heightOf(note, cores[note.chord]);
  const firstOf = (idea: Idea) => heightIn(idea.notes[0] ?? idea.landing.home);
  const aFirst = octaveOf(firstOf(tune.A));
  const firsts = [firstOf(tune.A), firstOf(tune.B)];
  const low = octaveOf(Math.min(...firsts) - TUNE_WINDOW.under);
  const high = octaveOf(Math.max(...firsts) + TUNE_WINDOW.over);
  const notes = [...sounded(tune.A), ...sounded(tune.B)].map((note) => octaveOf(heightIn(note)));
  const [min, max] = range;
  const windowIn = (shift: number) => low + shift >= min && high + shift <= max;
  const notesOut = (shift: number) =>
    notes.filter((o) => o + shift < min || o + shift > max).length;
  const fromHome = (shift: number) => Math.abs(aFirst + shift - DEFAULT_NOTE_OCTAVE);
  const shifts = Array.from({ length: max - min + high - low + 1 }, (_, k) => min - high + k);
  const held = shifts.filter(windowIn);
  const pool = held.length > 0 ? held : shifts;
  return pool.reduce((best, shift) =>
    notesOut(shift) < notesOut(best) ||
    (notesOut(shift) === notesOut(best) && fromHome(shift) < fromHome(best))
      ? shift
      : best
  );
}

/** `read` moved `shift` octaves, each note outside `range` folded an octave in until it sounds inside. No slot and
 *  no step moves. */
function inRange(
  read: readonly ReadNote[],
  shift: number,
  range: readonly [number, number]
): ReadNote[] {
  return read.map((note) => ({
    ...note,
    octave: Math.min(range[1], Math.max(range[0], note.octave + shift)),
  }));
}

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

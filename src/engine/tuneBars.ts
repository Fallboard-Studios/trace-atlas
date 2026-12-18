// ========================================
// A TUNE READ AND IN BARS (docs/specs/THE_SINGER.md §1.3, §1.6, §1.7)
// ========================================
// Pure: a tune that tuneMaker.ts wrote, read on a section's built chords (each note a slot of its chord, 0 to 7, never a
// pitch string: CLAUDE.md, Melody Logic), developed calmer or busier, put in a singer's octaves and cut into a bar's
// events. It knows no song, no robot, no store and no clock.
import { coresOf, counterOf, heightOf, sounded } from './tuneMaker';
import type { Idea, Tune, TuneNote } from './tuneMaker';
import { pitchClass } from './harmonySystem';
import {
  DEFAULT_NOTE_OCTAVE,
  TUNE_BETWEEN_FROM_SLOTS,
  TUNE_BETWEEN_GAP_MIN,
  TUNE_SLOTS_PER_CHORD,
  TUNE_WINDOW,
} from '../constants';
import type { MelodyEvent, NoteDuration } from '../types/Robot';
import type { LaidSection, SongSection, Written } from '../types/song';

// ========================================
// READ ON A SECTION'S CHORDS (spec §1.6)
// ========================================

/** A section as the reader needs it: its written progression, its built chords, one a role, and the colours they are
 *  voiced at (the tune sweep's reserved read tells the second colour at one colour by it). */
export type TuneSection = Pick<SongSection, 'written' | 'chords' | 'colours'>;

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
export function paperOf(tune: Tune, letter: string): TuneNote[] {
  const idea = letter.toLowerCase() === 'b' ? tune.B : tune.A;
  const capital = letter === letter.toUpperCase();
  return [...idea.notes, capital ? idea.landing.home : idea.landing.air];
}

/** A height's pitch class, 0 (C) to 11 (B), a height under C0 counted too. */
export const pcOfHeight = (height: number) => ((height % 12) + 12) % 12;

/**
 * Paper notes read on `section`'s chords (spec §1.6). A core note is the first slot of its chord that holds its pitch
 * class, in the octave its height gives; a core tone no slot holds is not sung. A between note is a slot of its chord
 * whose note lies strictly between the notes either side of it, the nearest the middle (a tie to the one nearer the
 * note after; then the first slot); with none, it is not sung and the note before it sounds on through its slots.
 */
function readOn(
  paper: readonly TuneNote[],
  section: TuneSection,
  cores: readonly (readonly number[])[] = coresOf(section.written)
): ReadNote[] {
  const { chords } = section;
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
  const cores = coresOf(written);
  return { calm: calmChanges(paper).length, busy: busyChanges(paper, cores).length };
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
function octaveShift(
  tune: Tune,
  written: Written,
  range: readonly [number, number],
  cores: readonly (readonly number[])[] = coresOf(written)
): number {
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

// ========================================
// IN BARS (spec §1.3, §1.6)
// ========================================

/**
 * The place in `section`'s chords of the chord `measure` plays (0 its first): chord floor((measure − the section's first
 * bar) ÷ its hold) of its chords, round and round, so every section starts on its first chord and a pass starts it
 * again; before its first bar, its first chord. The hold is the one the section was laid at. The one count chordAt, the
 * HUD's chord line, the tune's bar and the harmony's bar all take their chord from (songForm.ts's chordInSection reads
 * it; it lives here so songSingers.ts, which songForm.ts imports, can too).
 */
export function chordPlaceIn(
  section: Pick<SongSection, 'chords'>,
  laid: Pick<LaidSection, 'start' | 'hold'>,
  measure: number
): number {
  // Before the section's first bar, its first chord.
  return Math.floor(Math.max(0, measure - laid.start) / laid.hold) % section.chords.length;
}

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
  const cores = coresOf(section.written);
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
// THE COUNTER-MELODY IN BARS (spec §1.18)
// ========================================

/**
 * The events of bar `at.bar` of chord `at.chord` of a pass of the counter-melody (spec §1.18): `counterOf` on the idea
 * `letter` sings (`a` or `A` idea A, `b` or `B` idea B; a capital the home landing, a small letter the one in the air),
 * read on `section`'s chords and cut into bars as tuneBar cuts the tune's: the same grid, a note across a bar line at a
 * hold of 4 cut and struck again. It is not developed and takes no draw.
 *
 * Its octave is the tune's as its singer sings it (the plan's Open Question 28): the shift the tune takes in
 * `tuneRange` (octaveShift), so "under the tune" is true in sound. Where that would put a note over `ceiling`, the
 * highest octave the counter-melody's singer sings, the whole pass sits the fewest octaves under that bring it in (the
 * nearest octave under). Only the ceiling folds the whole pass; the floor takes notes one at a time. Out of the bass: a
 * note that would sit under the range's floor (`tuneRange[0]`) jumps up an octave, or the octaves that reach it, where
 * it still sits a third under the tune (counterOf's `floor`), and is left out, a rest, where it cannot: that is the
 * nearest a note can come to the floor and keep to the rule that it never sounds level with or over the tune.
 * `ceiling` is the top of the tune's range when left out.
 */
export function counterBar(
  tune: Tune,
  letter: string,
  section: TuneSection,
  at: TuneAt,
  tuneRange: readonly [number, number],
  ceiling: number = tuneRange[1]
): MelodyEvent[] {
  const idea = letter.toLowerCase() === 'b' ? tune.B : tune.A;
  const landing = letter === letter.toUpperCase() ? 'home' : 'air';
  const cores = coresOf(section.written);
  const shift = octaveShift(tune, section.written, tuneRange, cores);
  // The range's floor in the tune's own frame: counterOf jumps a note under it up an octave, where it can.
  const read = readOn(
    counterOf(idea, landing, section.written, cores, 12 * (tuneRange[0] - shift)),
    section,
    cores
  );
  const top = Math.max(...read.map((note) => note.octave)) + shift;
  const down = Math.max(0, top - ceiling);
  return cutInBars(
    read
      .map((note) => ({ ...note, octave: note.octave + shift - down }))
      // Out of the bass: counterOf has jumped what it could; a note that is still under the floor (the ceiling's fold
      // took the pass down) is left out, a rest.
      .filter((note) => note.octave >= tuneRange[0]),
    at,
    (k) => `counter:${letter}:${at.chord}:${at.bar}:${k}`
  );
}

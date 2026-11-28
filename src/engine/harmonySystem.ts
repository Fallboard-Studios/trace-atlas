// ========================================
// TYPES
// ========================================
// Exactly 8 note-name strings (no octave digit) per palette entry.
// Octave is determined per-robot at spawn time; melody events store note index + octave separately.
export type EighthNotes = [string, string, string, string, string, string, string, string];

// ========================================
// CONSTANTS
// ========================================
// 12 structurally-unique palettes, cycled sequentially — no hour-of-day meaning. Copied verbatim
// from the old TIME_PITCHES[0..11] (hours 12-23 were byte-for-byte duplicates of 0-11 and are
// dropped, not re-derived, by this restructuring). See docs/specs/archive/HARMONY_PALETTE_SEQUENCING.md.
const HARMONY_PALETTES: EighthNotes[] = [
  ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'],
  ['C', 'G', 'F', 'D', 'A', 'C', 'F', 'F'],
  ['D', 'A', 'F', 'D', 'A', 'C', 'F', 'D'],
  ['F', 'G', 'B', 'D', 'G', 'D', 'G', 'G'],
  ['G', 'D', 'B', 'A', 'B', 'D', 'A', 'G'],
  ['A', 'D', 'C', 'G', 'E', 'C', 'A', 'E'],
  ['Bb', 'D', 'C', 'G', 'F', 'C', 'Bb', 'F'],
  ['Bb', 'Eb', 'C', 'G', 'F', 'D', 'Bb', 'Eb'],
  ['Ab', 'Eb', 'C', 'G', 'Ab', 'D', 'Ab', 'Eb'],
  ['Db', 'F', 'C', 'Ab', 'Bb', 'Db', 'Ab', 'F'],
  ['B', 'F#', 'D#', 'C#', 'A', 'B', 'D#', 'F#'],
  ['E', 'C', 'G#', 'D', 'Bb', 'E', 'G#', 'B'],
];

// Measures each palette entry holds before advancing to the next. Not yet user-configurable
// (docs/intent/archive/harmony-palette-sequencing.md's "Out of scope").
const MEASURES_PER_PALETTE_ENTRY = 2;

// ========================================
// EXPORTS
// ========================================

/**
 * The palette a measure plays: entry floor(measure / MEASURES_PER_PALETTE_ENTRY) % HARMONY_PALETTES.length, as a copy.
 * Worked out from the measure and the table, nothing remembered, so a note reads the chord of the measure it sounds
 * in (docs/specs/ONE_MUSIC_CLOCK.md §4.3).
 */
export function paletteForMeasure(measure: number): string[] {
  return [...HARMONY_PALETTES[Math.floor(measure / MEASURES_PER_PALETTE_ENTRY) % HARMONY_PALETTES.length]];
}

/**
 * The first measure at or after `measure` on which a chord begins (docs/specs/WORLD_MELODY.md §1.9): a chord's first
 * measure gives itself, a measure inside a chord the next chord's first. `measure` is a whole measure from 0. This is
 * the one read of how long a chord holds that leaves this file: a caller that needs a chord boundary asks here and
 * never counts a chord's measures itself. Pure.
 */
export function nextChordStart(measure: number): number {
  return Math.ceil(measure / MEASURES_PER_PALETTE_ENTRY) * MEASURES_PER_PALETTE_ENTRY;
}

/** Semitones above C per letter; an accidental moves it (pitchClass). */
const LETTER_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A note name's pitch class, 0 (C) to 11 (B): its letter, raised a semitone per `#` and lowered one per `b`. */
function pitchClass(name: string): number {
  let semis = LETTER_SEMITONES[name[0].toUpperCase()] ?? 0;
  for (const ch of name.slice(1)) semis += ch === '#' ? 1 : ch === 'b' ? -1 : 0;
  return ((semis % 12) + 12) % 12;
}

/** A note name and the octave it sounds in. */
export interface SteppedNote {
  note: string;
  octave: number;
}

/**
 * A neighbour in the palette (docs/specs/MELODY_JOURNEY.md §1.4, §1.7): from `palette[noteIndex]` at `octave`, move
 * `pitchStep` places through the palette's distinct pitch classes in rising order (C to B), the octave carried across
 * the top and the bottom. Each class keeps the first spelling the palette gives it. With `octaveRange`, a result
 * outside it takes the opposite step instead; if that leaves too, the event's own note. Pure.
 */
export function stepInPalette(
  palette: readonly string[],
  noteIndex: number,
  octave: number,
  pitchStep: number,
  octaveRange?: readonly [number, number],
): SteppedNote {
  const own = { note: palette[noteIndex], octave };
  if (pitchStep === 0) return own;
  const classes: { pc: number; name: string }[] = [];
  for (const name of palette) {
    const pc = pitchClass(name);
    if (!classes.some((c) => c.pc === pc)) classes.push({ pc, name });
  }
  classes.sort((a, b) => a.pc - b.pc);
  const from = classes.findIndex((c) => c.pc === pitchClass(own.note));
  const step = (places: number): SteppedNote => {
    const to = from + places;
    const wrapped = ((to % classes.length) + classes.length) % classes.length;
    return { note: classes[wrapped].name, octave: octave + Math.floor(to / classes.length) };
  };
  const inside = (n: SteppedNote) => !octaveRange || (n.octave >= octaveRange[0] && n.octave <= octaveRange[1]);
  const forward = step(pitchStep);
  if (inside(forward)) return forward;
  const back = step(-pitchStep);
  return inside(back) ? back : own;
}

/** How many notes commonNotes gives: as many as a palette has slots, so a place in the list is a note index (0..7). */
const COMMON_NOTE_COUNT = 8;

/** The notes of `palettes`, commonest first and no more than COMMON_NOTE_COUNT of them (commonNotes' rule). */
function rankNotes(palettes: readonly (readonly string[])[]): string[] {
  const notes = new Map<number, { pc: number; name: string; chords: number; slots: number }>();
  for (const palette of palettes) {
    const held = new Set<number>();
    for (const name of palette) {
      const pc = pitchClass(name);
      let note = notes.get(pc);
      if (!note) {
        note = { pc, name, chords: 0, slots: 0 };
        notes.set(pc, note);
      }
      note.slots++;
      if (!held.has(pc)) note.chords++;
      held.add(pc);
    }
  }
  return [...notes.values()]
    .sort((a, b) => b.chords - a.chords || b.slots - a.slots || a.pc - b.pc)
    .slice(0, COMMON_NOTE_COUNT)
    .map((note) => note.name);
}

/** rankNotes of HARMONY_PALETTES, worked out on the first call that asks for it. */
let tableCommonNotes: readonly string[] | undefined;

/**
 * The chord table's eight commonest notes, commonest first (docs/specs/WORLD_MELODY.md §1.6): ranked by how many
 * chords hold each, then by how many slots, then from C upward. A note is a pitch class under the first spelling the
 * table gives it, so a sharp and its flat count as one. A world's tune keeps each of its notes as a place in this
 * list, never a letter. The table's own list is worked out once and handed out as a copy; `palettes` is for a table
 * a test writes. Pure.
 */
export function commonNotes(palettes: readonly (readonly string[])[] = HARMONY_PALETTES): string[] {
  if (palettes !== HARMONY_PALETTES) return rankNotes(palettes);
  tableCommonNotes ??= rankNotes(HARMONY_PALETTES);
  return [...tableCommonNotes];
}

/**
 * The places of commonNotes from the lowest note to the highest, C upward (a world's tune moves by steps on it:
 * docs/specs/WORLD_MELODY.md §1.6, Crawford 2026-11-28). A rung holds a place in commonNotes, never a letter, so a
 * tune that reads it is still index data. Every place once. The list is the caller's own; `palettes` is for a table a
 * test writes. Pure.
 */
export function commonLadder(palettes: readonly (readonly string[])[] = HARMONY_PALETTES): number[] {
  const classes = commonNotes(palettes).map(pitchClass);
  return classes.map((_, place) => place).sort((a, b) => classes[a] - classes[b]);
}

/** Where a chord plays a note from (noteOnChord): the slot, and the octaves a bend across C or B moves it by. */
export interface ChordSlot {
  noteIndex: number;
  octaveShift: -1 | 0 | 1;
}

/**
 * A tune note on a chord (docs/specs/WORLD_MELODY.md §1.7): the first slot of `palette` that holds `name`, under
 * either spelling, as written. Where the chord lacks it, the first slot of the chord note fewest semitones away, up
 * or down. Of two equally close, the one that is not in `inUse` (the tune notes this chord holds, read by pitch
 * class); when both or neither are, the lower. A bend that goes down past C is an octave lower and one that goes up
 * past B an octave higher, so a bend is the small step it looks like. Pure.
 */
export function noteOnChord(palette: readonly string[], name: string, inUse?: ReadonlySet<string>): ChordSlot {
  const classes = palette.map(pitchClass);
  const target = pitchClass(name);
  const held = classes.indexOf(target);
  if (held >= 0) return { noteIndex: held, octaveShift: 0 };
  const used = new Set([...(inUse ?? [])].map(pitchClass));
  /** The first slot whose note is `semitones` from the target, or -1. */
  const slotAt = (semitones: number) => classes.indexOf((((target + semitones) % 12) + 12) % 12);
  for (let away = 1; away <= 6; away++) {
    const down = slotAt(-away);
    const up = slotAt(away);
    if (down < 0 && up < 0) continue;
    // Up where nothing is as close below, or where the tune uses the note below and not the one above.
    const goUp = down < 0 || (up >= 0 && used.has(classes[down]) && !used.has(classes[up]));
    const pitch = target + (goUp ? away : -away);
    return { noteIndex: goUp ? up : down, octaveShift: pitch < 0 ? -1 : pitch > 11 ? 1 : 0 };
  }
  // A chord with no note has nothing to bend to.
  return { noteIndex: 0, octaveShift: 0 };
}

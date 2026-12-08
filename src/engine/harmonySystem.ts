import { roleOf } from '../data/chordRoles';
import type { KeyName, Quality } from '../data/chordRoles';
import type { BuiltChord } from '../types/song';

// ========================================
// TYPES
// ========================================
// Exactly 8 note-name strings (no octave digit) per palette entry.
// Octave is determined per-robot at spawn time; melody events store note index + octave separately.
export type EighthNotes = [string, string, string, string, string, string, string, string];

// ========================================
// CONSTANTS
// ========================================
// 12 structurally-unique palettes, the chord table a progression names by row (docs/specs/SONG_FORM.md §1.3). Copied
// verbatim from the old TIME_PITCHES[0..11] (hours 12-23 were byte-for-byte duplicates of 0-11 and are dropped, not
// re-derived, by this restructuring). See docs/specs/archive/HARMONY_PALETTE_SEQUENCING.md. Until roadmap 97 the rows
// were played in a lap, two measures each.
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

// ========================================
// EXPORTS
// ========================================

/** Rows in the chord table: a progression names rows 0 to CHORD_ROW_COUNT - 1 (docs/specs/SONG_FORM.md §1.3). */
export const CHORD_ROW_COUNT = HARMONY_PALETTES.length;

/**
 * One row of the chord table, as a copy of its eight note names (docs/specs/SONG_FORM.md §1.3, §1.10). A row outside
 * 0 to CHORD_ROW_COUNT - 1 wraps round the table either way, so no read is undefined.
 */
export function chordRow(row: number): string[] {
  return [...HARMONY_PALETTES[((row % CHORD_ROW_COUNT) + CHORD_ROW_COUNT) % CHORD_ROW_COUNT]];
}

/** Semitones above C per letter; an accidental moves it (pitchClass). */
const LETTER_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A note name's pitch class, 0 (C) to 11 (B): its letter, raised a semitone per `#` and lowered one per `b`. */
export function pitchClass(name: string): number {
  let semis = LETTER_SEMITONES[name[0].toUpperCase()] ?? 0;
  for (const ch of name.slice(1)) semis += ch === '#' ? 1 : ch === 'b' ? -1 : 0;
  return ((semis % 12) + 12) % 12;
}

/** The seven letters in order; a chord tone takes the letter its step from the root's (spellChord). */
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

/** Letter steps above the root for an interval of 0 to 11 semitones: the second (ninth) 1, the third 2, the fourth
 *  (eleventh) 3, the fifth 4 (the tritone read as a flat fifth), the sixth 5 (8 read as a flat sixth), the seventh 6. */
const INTERVAL_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] as const;

/** The names a clean spelling never holds (spec §1.10). */
const AWKWARD = ['Cb', 'Fb', 'E#', 'B#'];

/** The keys whose side is sharps in a tie (spec §1.10): the rest, and C, are flats. */
const SHARP_KEYS: readonly KeyName[] = ['G', 'D', 'A', 'E', 'B'];

/** Each pitch class's plain name on either side, for a note no clean spelling holds. */
const PLAIN_SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const PLAIN_FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** `intervals` above `rootPc` spelt from the root letter `letter` (an index into LETTERS), each tone by its letter
 *  step with the accidental following. */
function spellFrom(letter: number, rootPc: number, intervals: readonly number[]): string[] {
  return intervals.map((interval) => {
    const name = LETTERS[(letter + INTERVAL_STEPS[mod12(interval)]) % 7];
    const off = mod12(rootPc + interval - LETTER_SEMITONES[name] + 6) - 6;
    return name + (off > 0 ? '#'.repeat(off) : 'b'.repeat(-off));
  });
}

const isClean = (names: readonly string[]) => names.every((n) => n.length <= 2 && !AWKWARD.includes(n));

/**
 * A chord's tones spelt from its root (docs/specs/CHORD_GRAMMAR.md §1.10): `intervals` are semitones above `rootPc`
 * (past the octave reads as within it: 14 the ninth), and each name is the root's letter stepped by the interval's
 * letter step, the accidental following (a third above B is D#). A black-key root is tried flat then sharp; the
 * spelling with no double accidental and none of Cb Fb E# B# wins, and `key`'s side decides when both are clean
 * (G, D, A, E, B sharps; the rest and C flats). When neither is clean (a dominant 7 on D flat or C sharp), the key's
 * side is taken with each awkward name given its plain one (Cb as B, E# as F): a fill-in of the plan's, Task 24.
 * One name per interval, in their order. Pure.
 */
export function spellChord(rootPc: number, intervals: readonly number[], key: KeyName): string[] {
  const root = mod12(rootPc);
  const natural = LETTERS.findIndex((l) => LETTER_SEMITONES[l] === root);
  if (natural >= 0) return spellFrom(natural, root, intervals);
  const flat = spellFrom(LETTERS.findIndex((l) => LETTER_SEMITONES[l] === root + 1), root, intervals);
  const sharp = spellFrom(LETTERS.findIndex((l) => LETTER_SEMITONES[l] === root - 1), root, intervals);
  const sharpSide = SHARP_KEYS.includes(key);
  if (isClean(flat) !== isClean(sharp)) return isClean(flat) ? flat : sharp;
  if (isClean(flat)) return sharpSide ? sharp : flat;
  const plain = sharpSide ? PLAIN_SHARPS : PLAIN_FLATS;
  return (sharpSide ? sharp : flat).map((n) => (isClean([n]) ? n : plain[pitchClass(n)]));
}

/** Each quality's scale as semitones above the root (spec §1.9): major, dorian, mixolydian. */
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
const SCALES: Record<Quality, readonly number[]> = {
  major: MAJOR_SCALE,
  major7: MAJOR_SCALE,
  sus: MAJOR_SCALE,
  minor7: [0, 2, 3, 5, 7, 9, 10],
  dominant7: [0, 2, 4, 5, 7, 9, 10],
};

/**
 * The seven pitch classes of a chord's scale, the wrong-note guard (docs/specs/CHORD_GRAMMAR.md §1.9): the major
 * scale on the root for major, major 7 and sus; dorian for minor 7; mixolydian for dominant 7. In scale order from
 * the root. Pure.
 */
export function chordScale(quality: Quality, rootPc: number): number[] {
  return SCALES[quality].map((step) => mod12(rootPc + step));
}

/** Each quality's recipe (spec §1.9) as semitones above the root: the skeleton (root, fifth, third or fourth), then
 *  the first and the second colour. 14 is the ninth and 17 the eleventh, so spellChord reads their letter steps. */
const RECIPES: Record<Quality, readonly [number, number, number, number, number]> = {
  major: [0, 7, 4, 14, 9],
  major7: [0, 7, 4, 11, 14],
  minor7: [0, 7, 3, 10, 17],
  dominant7: [0, 7, 4, 10, 14],
  sus: [0, 7, 5, 14, 9],
};

/** A chord name's ending by its quality: 'Bm7', 'E7', 'Abmaj7', 'Csus', 'D'. */
const SUFFIX: Record<Quality, string> = { major: '', major7: 'maj7', minor7: 'm7', dominant7: '7', sus: 'sus' };

/**
 * Eight notes for `role` in `key` by its quality's recipe (docs/specs/CHORD_GRAMMAR.md §1.9): slots 0 to 2 the root,
 * the fifth and the third (the fourth for sus); slot 3 the first colour; slot 4 the second colour at two `colours`,
 * the third (or fourth) again at one; slots 5 to 7 root, third (or fourth), fifth. All five tones are spelt together
 * by spellChord, so a chord's spelling and name hold at either number of colours. Every slot is a chord tone. `from`
 * is the caller's (the walk names the move). Throws on a role the table lacks. Pure.
 *
 * `_before`, the chord before, is accepted and not yet read: the back slots lead from it at the plan's Task 34.
 */
export function voiceChord(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  _before?: Pick<BuiltChord, 'notes'>,
): Omit<BuiltChord, 'from'> {
  const r = roleOf(role);
  if (!r) throw new Error(`voiceChord: no role ${role}`);
  const root = mod12(pitchClass(key) + r.degree);
  const [bass, fifth, third, first, second] = spellChord(root, RECIPES[r.quality], key);
  return {
    role,
    name: `${bass}${SUFFIX[r.quality]}`,
    notes: [bass, fifth, third, first, colours === 2 ? second : third, bass, third, fifth],
    tones: [true, true, true, true, true, true, true, true],
  };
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

/**
 * A chord's ladder (docs/specs/COMPANY_MELODY.md §1.5; the parts bin's, roadmap 95 C1): the slots of its distinct
 * pitch classes, lowest to highest from C, each the first slot that holds it, so stepInPalette's classes as slots.
 * Four to six rungs on today's table. One octave and no wrap of its own: a chair walks it octave on octave
 * (companySeats' chairSlot). Pure.
 */
export function chordLadder(palette: readonly string[]): number[] {
  const firsts: { pc: number; slot: number }[] = [];
  palette.forEach((name, slot) => {
    const pc = pitchClass(name);
    if (!firsts.some((rung) => rung.pc === pc)) firsts.push({ pc, slot });
  });
  return firsts.sort((a, b) => a.pc - b.pc).map((rung) => rung.slot);
}

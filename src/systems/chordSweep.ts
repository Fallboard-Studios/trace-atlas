// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2, 19, 28, 37)
// ========================================
// What a world's songs play, on paper: every section's written progression and chords, each chord's eight notes with
// the reason on each slot and the move it came from, every connector and why it was written, every key move, and the
// checks that hold on them. Read from songOf, nothing else: no store, no clock, no BeatClock, no Tone. The recipe
// slice's sweep (Task 28): each slot's reason is read off the note it plays against its chord's recipe tones. The dial
// slice's (Task 37): each section's dial, band and colours, and what its band admits. This file reads the rows; the
// checks are chordSweepChecks.ts's, the tallies chordSweepTallies.ts's and the report chordSweepReport.ts's.
// scripts/sketch/chordGrammar.harness.ts prints it.
import { concrete, labelOf } from '../engine/chordWalk';
import { chordTones, passingScale, pitchClass, type ChordTone, type ToneName } from '../engine/harmonySystem';
import { setlistSize, songOf } from '../engine/songForm';
import { roleOf, type DialBand, type KeyName } from '../data/chordRoles';
import type { SongBands } from '../data/bands/bandKeys';
import type { SectionType, SongEnding, SongSection, Written } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** The tempo the sweep is read at (§1.15): 100 BPM, a hold of 2. */
export const SWEEP_BPM = 100;

/** Why a slot of a chord's eight holds its note (§1.15, Task 28): the recipe tone it plays (harmonySystem's
 *  chordTones), the root in slot 0 the bass, slot 4 the third (or fourth) again where it repeats slot 2's tone; a
 *  slot marked false playing a note of its chord's scale off its recipe a passing tone (Task 38b), and a slot playing
 *  none of its chord's tones off the chord. A slot a song's tune reserves (THE_PITCH_WALK §1.6) is `reserved`, whatever
 *  its note. */
export type SlotReason = 'bass' | ToneName | 'third again' | 'fourth again' | 'off the chord' | 'passing tone' | 'reserved';

/** One chord of a section: its place in the section, its role, its name, its eight notes with each slot's chord-tone
 *  mark and reason, the order its front slots are laid in (CHORD_GRAMMAR §1.16), the move it came from ('first
 *  pick' or 'vi7 → IV'), and the back slots a song's tune reserved (THE_PITCH_WALK §1.6), when it has any. */
export interface SweepChord {
  place: number;
  role: string;
  name: string;
  notes: string[];
  tones: boolean[];
  order: number[];
  reasons: SlotReason[];
  from: string;
  reserved?: number[];
}

/** One section of a song as the sweep reads it: its type, its label (`verse in A · I ii7 V I`; a connector that
 *  switches keys `verseOutro A→D · ii7 V7`, even at `switched.at` 0, every role read in D), its written progression, its passes, the song ending or doubled chorus it
 *  is, its marks, and its chords in playing order (one pass's). `keyFrom` is the key a chorus moved from (the verse's)
 *  and a bridge (the chorus's). */
export interface SweepSection {
  type: SectionType;
  label: string;
  written: Written;
  passes: number;
  ending?: 'thin' | 'fade';
  doubled?: true;
  keyFrom?: KeyName;
  connector?: SongSection['connector'];
  switched?: { from: KeyName; at: number };
  variant?: 'chorus' | 'before';
  unended?: true;
  fallback?: true;
  /** Its dial, its band on it and the colours its chords are voiced at (CHORD_GRAMMAR §1.6), as songOf gives them. */
  dial?: number;
  band?: DialBand;
  colours?: 1 | 2;
  chords: SweepChord[];
}

/** One song of a world as the sweep reads it. */
export interface SweepSong {
  worldKey: string;
  songIndex: number;
  shapeId: string;
  ending: SongEnding;
  sections: SweepSection[];
}

/** A world's opener and one whole setlist. */
export interface SweepWorld {
  worldKey: string;
  songs: SweepSong[];
}

/** The key chord `i` of `section` is read in: a connector that switches reads its first `at` in the leaving key. */
export const keyAt = (section: Pick<SweepSection, 'switched' | 'written'>, i: number): KeyName =>
  section.switched && i < section.switched.at ? section.switched.from : section.written.key;

/** The recipe tones of `role` read in `key`; none for a role the table lacks. */
export function recipeOf(role: string, key: KeyName): ChordTone[] {
  const r = roleOf(role);
  return r ? chordTones(r.quality, concrete(role, key).root) : [];
}

/**
 * The reason on each slot of `chord`, its role read in `key` (§1.15, Task 28): the name of the recipe tone the slot
 * plays, by pitch class (harmonySystem's chordTones); the root in slot 0 is the bass; slot 4 playing the third (or
 * fourth) that slot 2 plays is that tone again, the one-colour voicing. A slot marked false is a passing tone where it
 * plays a note of the scale its chord passes on (passingScale: the key's on a diatonic chord, its own on a borrowed
 * one; Task 38c) that is none of its recipe tones (Task 38b), else read as any other slot; a slot playing none of the
 * tones, or any slot of a role the table lacks, is off the chord. A reserved slot (THE_PITCH_WALK §1.6) is `reserved`
 * whatever its note, read first. Read off the notes, not from the voicing, so it names what is played. Pure.
 */
export function slotReasons(
  chord: Pick<SweepChord, 'role' | 'notes'> & { tones?: readonly boolean[]; reserved?: readonly number[] },
  key: KeyName
): SlotReason[] {
  const recipe = recipeOf(chord.role, key);
  const toneAt = (slot: number) => recipe.find((tone) => tone.pc === pitchClass(chord.notes[slot]))?.name;
  const role = roleOf(chord.role);
  const scale = role ? passingScale(role.quality, concrete(chord.role, key).root, key) : [];
  const passing = (slot: number) => scale.includes(pitchClass(chord.notes[slot])) && !toneAt(slot);
  return chord.notes.map((_, slot): SlotReason => {
    if (chord.reserved?.includes(slot)) return 'reserved';
    if (chord.tones && !chord.tones[slot] && passing(slot)) return 'passing tone';
    const tone = toneAt(slot);
    if (!tone) return 'off the chord';
    if (slot === 0 && tone === 'root') return 'bass';
    if (slot === 4 && (tone === 'third' || tone === 'fourth') && tone === toneAt(2)) return `${tone} again`;
    return tone;
  });
}

/** The key `section` moved from in `sections` (§1.7): the verse's for a chorus, the chorus's for a bridge. A connector's
 *  type is neither, so it has none. */
function keyFromIn(sections: readonly SongSection[], section: SongSection): KeyName | undefined {
  const before = section.type === 'chorus' ? 'verse' : section.type === 'bridge' ? 'chorus' : undefined;
  return before ? sections.find((s) => s.type === before && s.connector === undefined)?.written.key : undefined;
}

/** Song `songIndex` of `worldKey` in `bands` (Classic's when absent) as the sweep reads it: each section's label,
 *  written progression, passes, marks, dial, band, colours and chords. A copy. */
export function sweepSong(worldKey: string, songIndex: number, bands?: SongBands): SweepSong {
  const song = songOf(worldKey, songIndex, undefined, bands);
  return {
    worldKey,
    songIndex,
    shapeId: song.shapeId,
    ending: song.ending,
    sections: song.sections.map((section) => {
      const keyFrom = keyFromIn(song.sections, section);
      return {
        type: section.type,
        label: labelOf(section.type, section.written, section.switched),
        written: { key: section.written.key, roles: [...section.written.roles] },
        passes: section.passes,
        ...(section.ending ? { ending: section.ending } : {}),
        ...(section.doubled ? { doubled: section.doubled } : {}),
        ...(keyFrom ? { keyFrom } : {}),
        ...(section.connector ? { connector: section.connector } : {}),
        ...(section.switched ? { switched: { ...section.switched } } : {}),
        ...(section.variant ? { variant: section.variant } : {}),
        ...(section.unended ? { unended: section.unended } : {}),
        ...(section.fallback ? { fallback: section.fallback } : {}),
        dial: section.dial,
        band: section.band,
        colours: section.colours,
        chords: section.chords.map((chord, place) => ({
          place,
          role: chord.role,
          name: chord.name,
          notes: [...chord.notes],
          tones: [...chord.tones],
          order: [...chord.order],
          reasons: slotReasons(chord, keyAt(section, place)),
          from: chord.from,
          ...(chord.reserved ? { reserved: [...chord.reserved] } : {}),
        })),
      };
    }),
  };
}

/** The opener and every song of the setlist of `worldKey` in `bands` (Classic's when absent), in order. */
export function sweepWorld(worldKey: string, bands?: SongBands): SweepWorld {
  return {
    worldKey,
    songs: Array.from({ length: 1 + setlistSize(worldKey) }, (_, i) => sweepSong(worldKey, i, bands)),
  };
}

/** Each of `worldKeys` swept in `bands` (Classic's when absent), in the order given. */
export function sweepWorlds(worldKeys: readonly string[], bands?: SongBands): SweepWorld[] {
  return worldKeys.map((worldKey) => sweepWorld(worldKey, bands));
}

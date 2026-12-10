// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2, 19, 28, 37)
// ========================================
// What a world's songs play, on paper: every section's written progression and chords, each chord's eight notes with
// the reason on each slot and the move it came from, every connector and why it was written, every key move, and the
// checks that hold on them. Read from songOf, nothing else: no store, no clock, no BeatClock, no Tone. The recipe
// slice's sweep (Task 28): each slot's reason is read off the note it plays against its chord's recipe tones. The dial
// slice's (Task 37): each section's dial, band and colours, what its band admits, and each chord's leaving bar as
// chordAt plays it at the sweep's tempo: since Task 38d, the raises its last two beats play.
// scripts/sketch/chordGrammar.harness.ts prints it.
import { chordsOf, concrete, connectorTypeOf, fifthsBetween, labelOf, movesDirect, roleIn, sharesChord } from '../engine/chordWalk';
import {
  bridgeNote,
  chordScale,
  chordTones,
  passingScale,
  pitchClass,
  QUALITY_SUFFIX,
  TAKEN_OUT,
  voiceChord,
  type ChordTone,
  type ToneName,
} from '../engine/harmonySystem';
import { chordInSection, holdFor, setlistSize, songOf } from '../engine/songForm';
import { BEATS_PER_MEASURE, BRIDGE_BEATS, COLOURS_BY_BAND, DISTANCE_BY_BAND, KEY_STEPS_BY_BAND } from '../constants';
import { BRIDGE_NOTES, ROLES, roleOf, type DialBand, type KeyName, type Quality, type Role } from '../data/chordRoles';
import type { SongBands } from '../data/bands/bandKeys';
import { OPENER, SHAPES } from '../data/songTables';
import type { SectionType, SongEnding, SongSection, Written } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** The tempo the sweep is read at (§1.15): 100 BPM, a hold of 2. */
export const SWEEP_BPM = 100;

/** Why a slot of a chord's eight holds its note (§1.15, Task 28): the recipe tone it plays (harmonySystem's
 *  chordTones), the root in slot 0 the bass, slot 4 the third (or fourth) again where it repeats slot 2's tone; a
 *  slot marked false playing a note of its chord's scale off its recipe a passing tone (Task 38b), any other slot marked
 *  false a bridge tone (a fixture's: since Task 38d a bridge note takes no slot), and a slot playing none of its
 *  chord's tones off the chord. */
export type SlotReason =
  | 'bass'
  | ToneName
  | 'third again'
  | 'fourth again'
  | 'off the chord'
  | 'bridge tone'
  | 'passing tone';

/** A leaving bar as the sweep reads it (CHORD_GRAMMAR §1.11; plan Task 38d): the raises a chord's last bar plays on its
 *  last two beats, each the plain note and the bridge note it sounds as, in the column's order. */
export type SweepLeaving = { plain: string; bridge: string }[];

/** One chord of a section: its place in the section, its role, its name, its eight notes with each slot's chord-tone
 *  mark and reason, the order its front slots are laid in (CHORD_GRAMMAR §1.16), the move it came from ('first pick' or
 *  'vi7 → IV'), and the raises its last bar plays round its section (Tasks 37, 38d): to the next chord, or from the
 *  last chord round to the first where another pass follows. */
export interface SweepChord {
  place: number;
  role: string;
  name: string;
  notes: string[];
  tones: boolean[];
  order: number[];
  reasons: SlotReason[];
  from: string;
  leaving?: SweepLeaving;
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
  /** Its last chord's raises on its last pass (Tasks 37, 38d): the move out to the first chord of the section after. */
  leavingOut?: SweepLeaving;
}

/** One song of a world as the sweep reads it, and the hold its leaving bars were read at (Task 37; a fixture's may
 *  leave it out). */
export interface SweepSong {
  worldKey: string;
  songIndex: number;
  shapeId: string;
  ending: SongEnding;
  hold?: 1 | 2 | 4;
  sections: SweepSection[];
}

/** A world's opener and one whole setlist. */
export interface SweepWorld {
  worldKey: string;
  songs: SweepSong[];
}

/** The recipe tones of `role` read in `key`; none for a role the table lacks. */
function recipeOf(role: string, key: KeyName): ChordTone[] {
  const r = roleOf(role);
  return r ? chordTones(r.quality, concrete(role, key).root) : [];
}

/**
 * The reason on each slot of `chord`, its role read in `key` (§1.15, Task 28): the name of the recipe tone the slot
 * plays, by pitch class (harmonySystem's chordTones); the root in slot 0 is the bass; slot 4 playing the third (or
 * fourth) that slot 2 plays is that tone again, the one-colour voicing. A slot marked false is a passing tone where it
 * plays a note of the scale its chord passes on (passingScale: the key's on a diatonic chord, its own on a borrowed
 * one; Task 38c) that is none of its recipe tones (Task 38b), else a bridge tone; a slot playing
 * none of the tones, or any slot of a role the table lacks, is off the chord. Read off the notes, not from the voicing,
 * so it names what is played: a section's colours are not on the song until the dial (Task 28's As built). Pure.
 */
export function slotReasons(
  chord: Pick<SweepChord, 'role' | 'notes'> & { tones?: readonly boolean[] },
  key: KeyName
): SlotReason[] {
  const recipe = recipeOf(chord.role, key);
  const toneAt = (slot: number) => recipe.find((tone) => tone.pc === pitchClass(chord.notes[slot]))?.name;
  const role = roleOf(chord.role);
  const scale = role ? passingScale(role.quality, concrete(chord.role, key).root, key) : [];
  const passing = (slot: number) => scale.includes(pitchClass(chord.notes[slot])) && !toneAt(slot);
  return chord.notes.map((_, slot): SlotReason => {
    if (chord.tones && !chord.tones[slot]) return passing(slot) ? 'passing tone' : 'bridge tone';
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

/** The raises `section` plays at `hold` (CHORD_GRAMMAR §1.11; Task 38d), read as chordAt reads them (songForm's
 *  chordInSection, the section laid from bar 0): each chord's on the last bar of its hold on the first pass, round the
 *  section (the last chord's only where another pass follows), and the last chord's on the last pass, out of it. At
 *  every hold, 1 included. */
function raisesAt(section: SongSection, hold: 1 | 2 | 4): { round: (SweepLeaving | undefined)[]; out?: SweepLeaving } {
  const count = section.chords.length;
  const raisesOn = (index: number): SweepLeaving | undefined => {
    const played = chordInSection(section, { start: 0, hold }, index * hold + hold - 1);
    return played.leaving?.map((raise) => ({ ...raise }));
  };
  return {
    round: section.chords.map((_, c) => (c < count - 1 || section.passes > 1 ? raisesOn(c) : undefined)),
    out: raisesOn(count * section.passes - 1),
  };
}

/** Song `songIndex` of `worldKey` in `bands` (Classic's when absent) as the sweep reads it at `bpm`: each section's
 *  label, written progression, passes, marks, dial, band, colours and chords, and the raises played at the tempo's
 *  hold. A copy. */
export function sweepSong(worldKey: string, songIndex: number, bands?: SongBands, bpm: number = SWEEP_BPM): SweepSong {
  const song = songOf(worldKey, songIndex, undefined, bands);
  const hold = holdFor(bpm);
  return {
    worldKey,
    songIndex,
    shapeId: song.shapeId,
    ending: song.ending,
    hold,
    sections: song.sections.map((section) => {
      const keyFrom = keyFromIn(song.sections, section);
      const raises = raisesAt(section, hold);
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
        ...(section.dial !== undefined ? { dial: section.dial } : {}),
        ...(section.band ? { band: section.band } : {}),
        ...(section.colours ? { colours: section.colours } : {}),
        chords: section.chords.map((chord, place) => ({
          place,
          role: chord.role,
          name: chord.name,
          notes: [...chord.notes],
          tones: [...chord.tones],
          order: [...chord.order],
          reasons: slotReasons(chord, keyAt(section, place)),
          from: chord.from,
          ...(raises.round[place] ? { leaving: raises.round[place] } : {}),
        })),
        ...(raises.out ? { leavingOut: raises.out } : {}),
      };
    }),
  };
}

/** The opener and every song of the setlist of `worldKey` in `bands` (Classic's when absent) at `bpm`, in order. */
export function sweepWorld(worldKey: string, bands?: SongBands, bpm: number = SWEEP_BPM): SweepWorld {
  return {
    worldKey,
    songs: Array.from({ length: 1 + setlistSize(worldKey) }, (_, i) => sweepSong(worldKey, i, bands, bpm)),
  };
}

/** Each of `worldKeys` swept in `bands` (Classic's when absent) at `bpm`, in the order given. */
export function sweepWorlds(worldKeys: readonly string[], bands?: SongBands, bpm: number = SWEEP_BPM): SweepWorld[] {
  return worldKeys.map((worldKey) => sweepWorld(worldKey, bands, bpm));
}

// ========================================
// THE CHECKS
// ========================================

/** The checks. Of the notes (the sweep slice, the recipe's since Task 28): eight names a chord, each name a letter with
 *  one kind of accidental and the row one kind throughout, four or five distinct chord tones; every chord-tone slot in
 *  its chord's scale (`scale`) and one of its recipe tones (`tone`, a note of the scale that is none); the chord's name
 *  its slot 0's class and its role's quality (`name`). Of the walk (Task 19): every move in the table, every section
 *  of more than one pass a cycle, every join direct or connected, every key move within the band and sharing a chord,
 *  no chord repeating the one before it. Of the dial (Task 37): every role within the distance its band admits
 *  (`distance`); a section's colours its band's and each chord's chord tones as many (`colours`); every leaving bar's
 *  raises its move's in the column whose plain notes the chord plays, never in the low band (`bridge`; Task 38d, where
 *  a hold of 1 stopped failing it and the `ladder` check on a leaving row went with the row). Of the back slots (Task
 *  38a): no note twice in slots 5 to 7, and a slot that does not play the note the chord before played there (so was
 *  picked, not kept) playing anything but a colour (a passing tone, the root, fifth or third) only where every colour
 *  of the chord is in them (`back`). Of the passing tones (Task 38b), the slots a chord marks false: each a note of its
 *  chord's scale, none of its recipe's tones nor the note its quality takes out, at most one a half step from another
 *  note the chord plays; and once every colour is in, a picked slot playing the root, fifth or third only where no
 *  passing tone could have been picked (`passing`). */
export type SweepCheck =
  | 'eight'
  | 'spelling'
  | 'distinct'
  | 'scale'
  | 'tone'
  | 'name'
  | 'move'
  | 'cycle'
  | 'join'
  | 'key'
  | 'repeat'
  | 'distance'
  | 'colours'
  | 'bridge'
  | 'back'
  | 'passing';

/** The checks in the order they are listed and counted. */
const CHECKS: readonly SweepCheck[] = [
  'eight',
  'spelling',
  'distinct',
  'scale',
  'tone',
  'name',
  'move',
  'cycle',
  'join',
  'key',
  'repeat',
  'distance',
  'colours',
  'bridge',
  'back',
  'passing',
];

/** One failed check, by world, song, section (its place in the song) and chord (its place in the section). */
export interface SweepFault {
  worldKey: string;
  songIndex: number;
  section: number;
  type: SectionType;
  chord: number;
  check: SweepCheck;
  detail: string;
}

/** A row's notes: eight. */
const ROW_NOTES = 8;
/** Distinct pitch classes a row's chord tones hold (spec §1.9, §1.15): four at one colour, five at two. */
const DISTINCT_MIN = 4;
const DISTINCT_MAX = 5;

/** A note name: a letter A to G, then only sharps or only flats. */
const NOTE_NAME = /^[A-G](#*|b*)$/;
/** A chord name's root: a letter and at most one accidental. */
const ROOT_NAME = /^[A-G][#b]?$/;

/** A fault of a section's chord, before the song, section and type are put on it. */
type ChordFault = { chord: number; check: SweepCheck; detail: string };

/** The distinct pitch classes of `chord`'s chord-tone slots (a slot marked a bridge tone left out). */
const distinctOf = (chord: Pick<SweepChord, 'notes' | 'tones'>): number =>
  new Set(chord.notes.filter((_, slot) => chord.tones[slot] !== false).map(pitchClass)).size;

/** What is wrong with `chord`'s spelling: a name that is not a letter with one kind of accidental, else a row of
 *  sharps and flats both. A flat on a class of `flatsKept` is one a row of sharps may hold: a dominant 7 flat 9's flat
 *  ninth (A7b9 is A C# E G Bb; Gate R3, plan Task 31) and its flat thirteenth, a passing tone of its phrygian dominant
 *  (D7b9's Bb; Task 38b). Undefined when it is spelt cleanly. */
function spellingFault(notes: readonly string[], flatsKept: readonly number[] = []): string | undefined {
  const misspelt = notes.filter((name) => !NOTE_NAME.test(name));
  if (misspelt.length > 0) return `not a letter with one kind of accidental: ${misspelt.join(' ')}`;
  const sharps = notes.filter((name) => name.includes('#'));
  const flats = notes.filter((name) => name.includes('b') && !flatsKept.includes(pitchClass(name)));
  if (sharps.length > 0 && flats.length > 0) return `sharps and flats in one row: ${[...sharps, ...flats].join(' ')}`;
  return undefined;
}

/** Whether `chord`'s name is a root of `rootPc`, its role's root in the key it is read in, and its role's quality's
 *  ending ('Bm7' on B for a minor 7). The root is read off the role, not slot 0: a chord may lay its fifth first
 *  (CHORD_GRAMMAR §1.16, plan Task 36a). */
function namesItself(chord: SweepChord, quality: Quality, rootPc: number): boolean {
  const suffix = QUALITY_SUFFIX[quality];
  if (!chord.name.endsWith(suffix)) return false;
  const root = chord.name.slice(0, chord.name.length - suffix.length);
  return ROOT_NAME.test(root) && pitchClass(root) === rootPc;
}

/** What is wrong with `chord`'s row, `placed` its role and the key it is read in, check by check, in the order the
 *  checks are listed. A slot marked a bridge tone is left out of the distinct, scale and tone checks; a role the table
 *  lacks has no scale, tone or name to check (the move check names it). */
function noteFaults(chord: SweepChord, placed: Placed): { check: SweepCheck; detail: string }[] {
  const faults: { check: SweepCheck; detail: string }[] = [];
  const notes = chord.notes.join(' ');
  if (chord.notes.length !== ROW_NOTES)
    faults.push({
      check: 'eight',
      detail: `${chord.notes.length} notes, not ${ROW_NOTES}: ${notes}`,
    });
  // The flat ninth, and the flat thirteenth a semitone above the fifth (Task 38b).
  const flatNinth = recipeOf(placed.role, placed.key).find((tone) => tone.name === 'flat ninth')?.pc;
  const flatsKept = flatNinth === undefined ? [] : [flatNinth, (flatNinth + 7) % 12];
  const misspelt = spellingFault(chord.notes, flatsKept);
  if (misspelt) faults.push({ check: 'spelling', detail: misspelt });
  const chordTonesPlayed = chord.notes.filter((_, slot) => chord.tones[slot] !== false);
  const distinct = distinctOf(chord);
  if (distinct < DISTINCT_MIN || distinct > DISTINCT_MAX) {
    faults.push({
      check: 'distinct',
      detail: `${distinct} distinct notes, not ${DISTINCT_MIN} to ${DISTINCT_MAX}: ${notes}`,
    });
  }
  const role = roleOf(placed.role);
  if (!role) return faults;
  const root = concrete(placed.role, placed.key).root;
  const scale = chordScale(role.quality, root);
  const recipe = recipeOf(placed.role, placed.key).map((tone) => tone.pc);
  const offScale = chordTonesPlayed.filter((name) => !scale.includes(pitchClass(name)));
  if (offScale.length > 0)
    faults.push({ check: 'scale', detail: `off ${chord.name}'s scale in ${placed.key}: ${offScale.join(' ')}` });
  const offChord = chordTonesPlayed.filter((name) => scale.includes(pitchClass(name)) && !recipe.includes(pitchClass(name)));
  if (offChord.length > 0)
    faults.push({ check: 'tone', detail: `in ${chord.name}'s scale but none of its tones: ${offChord.join(' ')}` });
  if (!namesItself(chord, role.quality, root)) {
    const spelt = chord.notes.find((name) => pitchClass(name) === root) ?? `pitch class ${root}`;
    faults.push({ check: 'name', detail: `${chord.name} is not ${placed.role}'s ${role.quality} chord on ${spelt}` });
  }
  return faults;
}

/** A chord of a walk: its role, the key it is read in, and its name. */
interface Placed {
  role: string;
  key: KeyName;
  name: string;
}

/** The key chord `i` of `section` is read in: a connector that switches reads its first `at` in the leaving key. */
const keyAt = (section: Pick<SweepSection, 'switched' | 'written'>, i: number): KeyName =>
  section.switched && i < section.switched.at ? section.switched.from : section.written.key;

/** Chord `i` of `section`, placed. */
const placedAt = (section: SweepSection, i: number): Placed => ({
  role: section.written.roles[i],
  key: keyAt(section, i),
  name: section.chords[i]?.name ?? section.written.roles[i],
});

/** `chord` as a role of `key` (chordWalk's roleIn), if any. Undefined for a role the table lacks. */
const placedIn = (chord: Placed, key: KeyName): Role | undefined =>
  roleOf(chord.role) ? roleIn(concrete(chord.role, chord.key), key) : undefined;

/** Whether `a` and `b` are the same chord: the same root and quality, in whatever keys they are read. */
function sameChord(a: Placed, b: Placed): boolean {
  if (!roleOf(a.role) || !roleOf(b.role)) return false;
  const x = concrete(a.role, a.key);
  const y = concrete(b.role, b.key);
  return x.root === y.root && x.quality === y.quality;
}

/** Why the move from `before` to `to` is not one of the table's, read in `to`'s key; undefined when it is. */
function offMove(before: Placed, to: Placed): string | undefined {
  if (!roleOf(to.role)) return `${to.role} is not a role of the table`;
  if (!roleOf(before.role)) return `${before.role} is not a role of the table`;
  const reread = placedIn(before, to.key);
  if (!reread) return `${before.name} is no role of ${to.key}, so it does not move to ${to.role}`;
  return reread.next.includes(to.role) ? undefined : `${reread.name} → ${to.role} in ${to.key} is not a move of the table`;
}

/** The walk's faults inside `section`, `before` the section played before it: a repeat, else a move off the table, chord
 *  by chord (a needed or lifted connector's first chord from `before`'s last, since its path starts there); then the
 *  cycle of a section of more than one pass. */
function walkFaults(section: SweepSection, before: SweepSection | undefined): ChordFault[] {
  const faults: ChordFault[] = [];
  const count = section.written.roles.length;
  const searched = section.connector === 'needed' || section.connector === 'lifted';
  for (let i = 0; i < count; i++) {
    const to = placedAt(section, i);
    const from = i > 0 ? placedAt(section, i - 1) : searched && before ? placedAt(before, before.written.roles.length - 1) : undefined;
    if (!from) {
      if (!roleOf(to.role)) faults.push({ chord: i, check: 'move', detail: `${to.role} is not a role of the table` });
      continue;
    }
    if (sameChord(from, to)) {
      faults.push({ chord: i, check: 'repeat', detail: `${from.name} ${to.name}` });
      continue;
    }
    const off = offMove(from, to);
    if (off) faults.push({ chord: i, check: 'move', detail: off });
  }
  if (section.passes > 1 && count > 0) {
    const last = section.written.roles[count - 1];
    const first = section.written.roles[0];
    if (roleOf(last) && roleOf(first) && !roleOf(last)!.next.includes(first))
      faults.push({ chord: count - 1, check: 'cycle', detail: `${last} → ${first} does not close the walk for ${section.passes} passes` });
  }
  return faults;
}

/** The bands from the plainest up. */
const BAND_ORDER: readonly DialBand[] = ['low', 'mid', 'high'];

/** The band `type`'s walk and its key move read in `sections` (CHORD_GRAMMAR §1.6, §1.7; Task 33): the lowest of the
 *  type's own drawn sections' bands, the ending chorus (a copy of the chorus at the outro's place) aside. A section with
 *  no band (a fixture's) reads high, the whole table; so does a type no drawn section plays. */
function walkBand(sections: readonly SweepSection[], type: SectionType): DialBand {
  const own = sections.filter((s) => s.type === type && s.connector === undefined && !s.ending);
  return BAND_ORDER[Math.min(...own.map((s) => BAND_ORDER.indexOf(s.band ?? 'high')), BAND_ORDER.length - 1)];
}

/** The type whose walk `sections[s]`, a drawn section, plays (CHORD_GRAMMAR §1.8; Task 33): the chorus's for an intro
 *  that plays it and for the ending chorus, the drawn section before's for an outro that ends it, else its own. */
function sourceOf(sections: readonly SweepSection[], s: number): SectionType {
  const section = sections[s];
  if (section.variant === 'chorus' || section.ending) return 'chorus';
  if (section.variant === 'before') {
    for (let i = s - 1; i >= 0; i--) if (sections[i].connector === undefined) return sections[i].type;
  }
  return section.type;
}

/** What `sections[s]`'s band admits (CHORD_GRAMMAR §1.6; Task 33's rules): the farthest distance from home its roles
 *  may reach, and the colours it may be voiced at, with the reason. */
interface Admitted {
  distance: number;
  colours: readonly number[];
  coloursBy: string;
}

/** The distance `sections[s]`'s roles are admitted to: a drawn section's walk's (walkBand of the type it plays, so a
 *  copy its source's); a connector's search band, its own (the arriving section's), but a lifted one the whole table
 *  and a borrowed one, which plays the arriving section's tail, as that section is admitted. */
function distanceAdmitted(sections: readonly SweepSection[], s: number): number {
  const section = sections[s];
  if (section.connector === 'lifted') return DISTANCE_BY_BAND.high;
  if (section.connector === 'borrowed' && sections[s + 1]) return distanceAdmitted(sections, s + 1);
  if (section.connector !== undefined) return DISTANCE_BY_BAND[section.band ?? 'high'];
  return DISTANCE_BY_BAND[walkBand(sections, sourceOf(sections, s))];
}

/** What `sections[s]` admits: its distance (distanceAdmitted), and its colours: an intro that plays the chorus's one
 *  (the plainest); a connector the colours of the section it leads into; else its band's (COLOURS_BY_BAND), every
 *  count where it has no band (a fixture's). */
function admittedIn(sections: readonly SweepSection[], s: number): Admitted {
  const section = sections[s];
  const next = sections[s + 1];
  const distance = distanceAdmitted(sections, s);
  if (section.variant === 'chorus') return { distance, colours: COLOURS_BY_BAND.low, coloursBy: "an intro playing the chorus's" };
  if (section.connector !== undefined && next?.colours !== undefined) return { distance, colours: [next.colours], coloursBy: 'the section it leads into' };
  if (!section.band) return { distance, colours: [1, 2], coloursBy: 'no band' };
  return { distance, colours: COLOURS_BY_BAND[section.band], coloursBy: `the ${section.band} band` };
}

/** Each role of `section` further from home than `admitted` lets it reach, on its chord. A role the table lacks is the
 *  move check's. */
function distanceFaults(section: SweepSection, admitted: Admitted): ChordFault[] {
  return section.written.roles.flatMap((role, chord): ChordFault[] => {
    const distance = roleOf(role)?.distance;
    if (distance === undefined || distance <= admitted.distance) return [];
    return [{ chord, check: 'distance', detail: `${role} at distance ${distance}, past the ${admitted.distance} admitted` }];
  });
}

/** `count` colours in words. */
const colourWords = (count: number) => `${count} ${count === 1 ? 'colour' : 'colours'}`;

/** `section`'s colours not among those `admitted`, on its first chord; then each chord whose chord tones are not its
 *  colours' (four at one, five at two). A count past four to five is the distinct check's; a section with no colours
 *  (a fixture's) has none to check. */
function colourFaults(section: SweepSection, admitted: Admitted): ChordFault[] {
  const { colours } = section;
  if (colours === undefined) return [];
  const faults: ChordFault[] = [];
  if (!admitted.colours.includes(colours)) {
    faults.push({ chord: 0, check: 'colours', detail: `${colourWords(colours)}, where ${admitted.coloursBy} admits ${admitted.colours.join(' or ')}` });
  }
  const tones = DISTINCT_MIN + colours - 1;
  section.chords.forEach((chord, c) => {
    const distinct = distinctOf(chord);
    if (distinct < DISTINCT_MIN || distinct > DISTINCT_MAX || distinct === tones) return;
    faults.push({ chord: c, check: 'colours', detail: `${distinct} distinct chord tones at ${colourWords(colours)}, not ${tones}: ${chord.notes.join(' ')}` });
  });
  return faults;
}

/** The role chord `c` of `sections[s]` moves to (CHORD_GRAMMAR §1.11), named as a role of the key it is read in, as
 *  songWalks' withLeaving names it: the next chord of its section, round from its last to its first; with `out`, the
 *  first chord of the section after. Undefined past the song's last section, or where the chord moved to is no role
 *  of the key (chordWalk's roleIn). */
function moveOf(sections: readonly SweepSection[], s: number, c: number, out: boolean): string | undefined {
  const section = sections[s];
  const to = out ? sections[s + 1] : section;
  if (!to) return undefined;
  const at = out ? 0 : (c + 1) % section.written.roles.length;
  const role = to.written.roles[at];
  const key = keyAt(section, c);
  const toKey = keyAt(to, at);
  if (toKey === key) return role;
  return roleOf(role) ? roleIn(concrete(role, toKey), key)?.name : undefined;
}

/** The column's bridge notes for the move `move` (`IV>V`), read by value; undefined for a move it does not hold. */
const bridgesOf = (move: string): readonly string[] | undefined =>
  Object.hasOwn(BRIDGE_NOTES, move) ? BRIDGE_NOTES[move as keyof typeof BRIDGE_NOTES] : undefined;

/** Raises as the sweep names them: `F→F#`, two by a space; `nothing` for none. */
const raiseWords = (raises: SweepLeaving): string => raises.map(({ plain, bridge }) => `${plain}→${bridge}`).join(' ') || 'nothing';

/** `raises`' faults, the leaving bar of chord `c` of `sections[s]` of `song` (round its section, or with `out` out of
 *  it): one `bridge` fault naming each thing wrong, raises in the low band, on a move the column does not hold, or
 *  other than the move's degrees in the chord's key, each its plain degree to the degree (bridgeNote), where the chord
 *  plays the plain note (Task 38d). */
function raiseFaults(song: SweepSong, s: number, c: number, raises: SweepLeaving, out: boolean): ChordFault[] {
  const section = song.sections[s];
  const chord = section.chords[c];
  const role = section.written.roles[c];
  const next = moveOf(song.sections, s, c, out);
  const wrong: string[] = [];
  if (section.band === 'low') wrong.push('a raise in the low band');
  const degrees = next === undefined ? undefined : bridgesOf(`${role}>${next}`);
  if (!degrees?.length) {
    wrong.push(`${role} → ${next ?? 'nothing'} is no move of the column`);
  } else {
    const key = keyAt(section, c);
    const plays = new Set(chord.notes.map(pitchClass));
    const written = degrees
      .map((degree) => ({ plain: bridgeNote(degree.replace(/^[#b]/, ''), key), bridge: bridgeNote(degree, key) }))
      .filter(({ plain }) => plays.has(pitchClass(plain)));
    if (raiseWords(raises) !== raiseWords(written)) {
      wrong.push(`${role} → ${next} in ${key} writes ${degrees.join(' ')}: raises ${raiseWords(raises)}, not ${raiseWords(written)}`);
    }
  }
  return wrong.length > 0 ? [{ chord: c, check: 'bridge', detail: wrong.join('; ') }] : [];
}

/** The dial's faults on `song.sections[s]` (Task 37): its roles' distances and its colours against what it admits, and
 *  each of its leaving bars' raises. */
function dialFaults(song: SweepSong, s: number): ChordFault[] {
  const section = song.sections[s];
  const admitted = admittedIn(song.sections, s);
  const last = section.chords.length - 1;
  return [
    ...distanceFaults(section, admitted),
    ...colourFaults(section, admitted),
    ...section.chords.flatMap((chord, c) => (chord.leaving ? raiseFaults(song, s, c, chord.leaving, false) : [])),
    ...(section.leavingOut ? raiseFaults(song, s, last, section.leavingOut, true) : []),
  ];
}

/** The chord chord `c` of `sections[s]` was led from (CHORD_GRAMMAR §1.9): the one before it in its section; a drawn
 *  section's first from its own last (the cycle); a connector's first from the last chord of the section before. */
function chordBeforeIn(sections: readonly SweepSection[], s: number, c: number): SweepChord {
  const { chords, connector } = sections[s];
  if (c > 0) return chords[c - 1];
  const left = connector !== undefined ? sections[s - 1] : undefined;
  return left ? left.chords[left.chords.length - 1] : chords[chords.length - 1];
}

/** Whether back slot `slot` of `chord` plays the note `behind` played there, by pitch class (a row short of it, no). */
const heldOver = (chord: SweepChord, behind: SweepChord, slot: number): boolean =>
  chord.notes[slot] !== undefined && behind.notes[slot] !== undefined && pitchClass(chord.notes[slot]) === pitchClass(behind.notes[slot]);

/** The colours of `recipe` that `chord`'s front plays (slots 0 to 4), and those of them its back slots leave out. */
function coloursOf(chord: SweepChord, recipe: readonly ChordTone[]): { played: number[]; left: number[] } {
  const front = chord.notes.slice(0, 5).map(pitchClass);
  const back = chord.notes.slice(5, 8).map(pitchClass);
  const played = recipe.slice(3).map((tone) => tone.pc).filter((pc) => front.includes(pc));
  return { played, left: played.filter((pc) => !back.includes(pc)) };
}

/** The back slots' fault on chord `c` of `sections[s]` (Task 38a), if any: a note twice in slots 5 to 7; else a slot
 *  that does not play the note the chord before played there (so was picked, not kept) playing anything but a colour
 *  (a passing tone, Task 38b, or the root, fifth or third, or fourth) with a colour of the chord left out of them, the
 *  chord's colours the recipe's its front plays. A role the table lacks has none to read, and a row of more or fewer
 *  than eight notes is the eight check's. */
function backFault(sections: readonly SweepSection[], s: number, c: number): ChordFault | undefined {
  const chord = sections[s].chords[c];
  if (chord.notes.length !== ROW_NOTES) return undefined;
  const back = chord.notes.slice(5, 8);
  if (new Set(back.map(pitchClass)).size < back.length) {
    return { chord: c, check: 'back', detail: `a note twice in the back slots: ${back.join(' ')}` };
  }
  const placed = placedAt(sections[s], c);
  const { played, left } = coloursOf(chord, recipeOf(placed.role, placed.key));
  if (left.length === 0) return undefined;
  const behind = chordBeforeIn(sections, s, c);
  const picked = [5, 6, 7].filter((slot) => !played.includes(pitchClass(chord.notes[slot])) && !heldOver(chord, behind, slot));
  if (picked.length === 0) return undefined;
  const named = (pc: number) => chord.notes.find((note) => pitchClass(note) === pc);
  const slots = picked.map((slot) => `slot ${slot} ${chord.notes[slot]}`).join(', ');
  return { chord: c, check: 'back', detail: `${slots} picked, the colour ${left.map(named).join(' ')} left out` };
}

/** Whether `pc` is a half step from a class of `others` other than its own. */
const rubsOn = (pc: number, others: readonly number[]): boolean =>
  others.some((other) => (other - pc + 12) % 12 === 1 || (pc - other + 12) % 12 === 1);

/** Each pitch class's plain name, sharps and flats: a passing tone a row does not hold is named on the row's side. */
const PLAIN_NAMES = {
  sharps: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  flats: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
} as const;

/** `pc`'s plain name on the side of `chord`'s row: flats where it holds one, else sharps. */
const plainIn = (chord: SweepChord, pc: number): string =>
  PLAIN_NAMES[chord.notes.some((note) => note.includes('b')) ? 'flats' : 'sharps'][pc];

/** The passing tones' fault on chord `c` of `sections[s]` (Task 38b), if any, every thing wrong named in one: a slot
 *  marked false (a passing tone in a chord's own row) off the scale its chord passes on (passingScale: the key's on a
 *  diatonic chord, its own on a borrowed one; Task 38c), one of its recipe's tones, or the note its
 *  quality takes out (TAKEN_OUT); more than one passing tone a half step from another note the chord plays; and, once
 *  every colour its front plays is in its back slots, a picked slot (not held over from the chord before) marked a
 *  chord tone and playing the root, fifth or third (or fourth) where a passing tone could have been picked: one of its
 *  chord's, in none of its back slots, and not rubbing beside a passing tone that rubs. A role the table lacks has none
 *  to read, and a row of more or fewer than eight notes is the eight check's. */
function passingFault(sections: readonly SweepSection[], s: number, c: number): ChordFault | undefined {
  const chord = sections[s].chords[c];
  const placed = placedAt(sections[s], c);
  const role = roleOf(placed.role);
  if (!role || chord.notes.length !== ROW_NOTES) return undefined;
  const root = concrete(placed.role, placed.key).root;
  const recipe = recipeOf(placed.role, placed.key);
  const scale = passingScale(role.quality, root, placed.key);
  const out = (TAKEN_OUT[role.quality] ?? []).map((step) => (root + step) % 12);
  const own = recipe.map((tone) => tone.pc);
  const pcs = chord.notes.map(pitchClass);
  const marked = chord.notes.flatMap((_, slot) => (chord.tones[slot] === false ? [slot] : []));
  const wrong: string[] = [];
  const named = (slots: readonly number[]) => slots.map((slot) => chord.notes[slot]).join(' ');
  const offScale = marked.filter((slot) => !scale.includes(pcs[slot]));
  if (offScale.length > 0) wrong.push(`off the scale ${chord.name} passes on in ${placed.key}: ${named(offScale)}`);
  const chordTone = marked.filter((slot) => own.includes(pcs[slot]));
  if (chordTone.length > 0) wrong.push(`${chord.name}'s own tones marked passing: ${named(chordTone)}`);
  const takenOut = marked.filter((slot) => out.includes(pcs[slot]));
  if (takenOut.length > 0) wrong.push(`the note ${chord.name} takes out: ${named(takenOut)}`);
  const rubbing = marked.filter((slot) => rubsOn(pcs[slot], pcs));
  if (rubbing.length > 1) wrong.push(`passing tones that rub, more than one: ${named(rubbing)}`);
  const { left } = coloursOf(chord, recipe);
  if (left.length === 0) {
    const behind = chordBeforeIn(sections, s, c);
    const skeleton = own.slice(0, 3);
    const picked = [5, 6, 7].filter((slot) => chord.tones[slot] !== false && skeleton.includes(pcs[slot]) && !heldOver(chord, behind, slot));
    const back = pcs.slice(5, 8);
    const could = scale
      .filter((pc) => !own.includes(pc) && !out.includes(pc) && !back.includes(pc))
      .filter((pc) => !(rubbing.length > 0 && rubsOn(pc, pcs)));
    if (picked.length > 0 && could.length > 0) {
      const passing = could.map((pc) => plainIn(chord, pc)).join(' ');
      wrong.push(`${picked.map((slot) => `slot ${slot} ${chord.notes[slot]}`).join(', ')} picked, the passing tone ${passing} left out`);
    }
  }
  return wrong.length > 0 ? { chord: c, check: 'passing', detail: wrong.join('; ') } : undefined;
}

/** The key move's fault on `section` of `sections`, if any: further round the circle of fifths than its type's band
 *  allows (walkBand), or sharing no chord with the key before. */
function keyFault(section: SweepSection, sections: readonly SweepSection[]): ChordFault | undefined {
  const { keyFrom } = section;
  const to = section.written.key;
  if (!keyFrom || keyFrom === to) return undefined;
  const steps = fifthsBetween(keyFrom, to);
  const band = walkBand(sections, section.type);
  const max = KEY_STEPS_BY_BAND[band];
  if (steps > max) {
    return { chord: 0, check: 'key', detail: `${keyFrom}→${to}: ${steps} steps round the circle of fifths, over ${max} in the ${band} band` };
  }
  if (!sharesChord(keyFrom, to)) return { chord: 0, check: 'key', detail: `${keyFrom}→${to} shares no chord` };
  return undefined;
}

/** The join into `sections[at]`, a drawn section, from the drawn section before it, a connector between or not: a
 *  connector's last chord must lead to the arriving first in the arriving key; with none, the join must be direct.
 *  Two sections whose types take no connector (two choruses in a row) are one section's loop. A chord the table lacks is
 *  move's fault, not the join's. */
function joinFault(sections: readonly SweepSection[], at: number): (ChordFault & { section: number }) | undefined {
  const arriving = sections[at];
  const between = sections[at - 1];
  const first = placedAt(arriving, 0);
  if (!between || !roleOf(first.role) || !roleOf(between.written.roles[between.written.roles.length - 1])) return undefined;
  if (between.connector !== undefined) {
    const last = between.written.roles.length - 1;
    const end = placedAt(between, last);
    const reread = placedIn(end, arriving.written.key);
    if (reread?.next.includes(first.role)) return undefined;
    return { section: at - 1, chord: last, check: 'join', detail: `the connector's ${end.name} does not move to ${first.name} in ${arriving.written.key}` };
  }
  if (connectorTypeOf(between.type, arriving.type) === undefined) return undefined;
  const leaving = placedAt(between, between.written.roles.length - 1);
  if (movesDirect(concrete(leaving.role, leaving.key), leaving.key, concrete(first.role, first.key), first.key)) return undefined;
  return {
    section: at,
    chord: 0,
    check: 'join',
    detail: `${leaving.name} → ${first.name}: no move in ${arriving.written.key} or ${between.written.key}, and no connector`,
  };
}

/** Every check that fails on `song`, by section and chord in playing order. Empty when all hold. */
export function sweepChecks(song: SweepSong): SweepFault[] {
  const { sections } = song;
  const bySection: (ChordFault & { section: number })[] = sections.flatMap((section, s) => {
    const notes = section.chords.flatMap((chord, c) =>
      noteFaults(chord, placedAt(section, c)).map((fault) => ({ section: s, chord: c, ...fault }))
    );
    const walk = walkFaults(section, sections[s - 1]).map((fault) => ({ section: s, ...fault }));
    const key = keyFault(section, sections);
    const join = section.connector === undefined ? joinFault(sections, s) : undefined;
    const dial = dialFaults(song, s).map((fault) => ({ section: s, ...fault }));
    const back = section.chords.flatMap((_, c) =>
      [backFault(sections, s, c), passingFault(sections, s, c)].flatMap((fault) => (fault ? [{ section: s, ...fault }] : []))
    );
    return [...notes, ...walk, ...(key ? [{ section: s, ...key }] : []), ...(join ? [join] : []), ...dial, ...back];
  });
  return bySection
    .sort((a, b) => a.section - b.section || a.chord - b.chord || CHECKS.indexOf(a.check) - CHECKS.indexOf(b.check))
    .map(({ section, chord, check, detail }) => ({
      worldKey: song.worldKey,
      songIndex: song.songIndex,
      section,
      type: sections[section].type,
      chord,
      check,
      detail,
    }));
}

// ========================================
// THE TALLIES (§1.15, §5.5)
// ========================================

/** The section types in the song form's order, the order the tallies list them in. */
const TYPE_ORDER: readonly SectionType[] = [
  'intro',
  'verseIntro',
  'verse',
  'verseOutro',
  'chorusIntro',
  'chorus',
  'chorusOutro',
  'bridge',
  'outro',
];

/** The shapes in the tables' order; a shape not in the tables follows, in the order seen. */
const SHAPE_ORDER: readonly string[] = [OPENER.id, ...SHAPES.map((s) => s.id)];

/** Why a connector was written, in the order the tallies count them. */
const CONNECTOR_KINDS = ['needed', 'breath', 'lifted', 'borrowed', 'pinned'] as const;

/** One label of a type: the songs that play it, and their share of the songs that play the type. */
export interface LabelTally {
  label: string;
  songs: number;
  share: number;
}

/** One section type's labels over the worlds: the songs that play the type, and each label most shared first. */
export interface TypeTally {
  type: SectionType;
  songs: number;
  labels: LabelTally[];
}

/** One section type's roles: the picks (a song's every distinct label of the type, each of its roles), and each role's
 *  picks and share of them, most picked first. */
export interface RoleTally {
  type: SectionType;
  picks: number;
  roles: { role: string; picks: number; share: number }[];
}

/** The connectors laid, every one heard, by why. */
export type ConnectorTally = { total: number } & Record<(typeof CONNECTOR_KINDS)[number], number>;

/** One shape's songs, in bars at the sweep's tempo: the least, the median (nearest rank) and the most. */
export interface LengthTally {
  shapeId: string;
  songs: number;
  bars: { least: number; median: number; most: number };
}

/** The failed checks, in all and by check. */
export type FaultTally = { total: number } & Record<SweepCheck, number>;

/** The leaving bars (Tasks 37, 38d): the chords with one or two (round their section, out of it), the leaving bars, and
 *  the bars by move (`IV>V`, as the column keys it), most first. */
export interface LeavingTally {
  chords: number;
  bars: number;
  moves: { move: string; bars: number }[];
}

/** The chords by the order their front is laid in (CHORD_GRAMMAR §1.16, plan Task 36a): the recipe's own, root and
 *  fifth swapped, the upper slots (2 to 4) reordered, both. */
export interface OrderTally {
  recipe: number;
  swapped: number;
  reordered: number;
  both: number;
}

/** The back slots (Task 38a): every one counted, those whose note in the chord before the chord has among its own (so
 *  could keep it), and of those the ones that play it. */
export interface BackTally {
  slots: number;
  could: number;
  held: number;
}

/** The passing tones (Task 38b): the chords counted, those with a passing tone in their own row (a slot marked false),
 *  the passing tones, and the passing tones by their chord's quality (a quality with none left out). */
export interface PassingTally {
  chords: number;
  withPassing: number;
  tones: number;
  byQuality: Partial<Record<Quality, number>>;
}

/** The qualities in the table's order, the order the passing tally lists them in. */
const QUALITY_ORDER: readonly Quality[] = ['major', 'major7', 'minor7', 'dominant7', 'dominant7b9', 'sus'];

/** What the sweep counts over its worlds (§1.15). */
export interface SweepTallies {
  worlds: number;
  songs: number;
  /** The tempo the lengths are read at. */
  bpm: number;
  /** By type, in the song form's order; a type no song plays is left out. */
  labels: TypeTally[];
  /** By type, in the song form's order. */
  roles: RoleTally[];
  connectors: ConnectorTally;
  /** The chorus's and the bridge's keys moved from the verse's and the chorus's, a song once for each type. */
  keyChanges: number;
  worldsWithNoKeyChange: number;
  /** The fallback walks and the unended outros, a song once for each type. */
  fallbacks: number;
  unended: number;
  /** By shape, in the tables' order. */
  lengths: LengthTally[];
  faults: FaultTally;
  /** Every section played, by its band (a section with none, a fixture's, uncounted). */
  bands: Record<DialBand, number>;
  leaving: LeavingTally;
  /** Every chord of every section, by its slot order. */
  orders: OrderTally;
  /** Every chord's back slots, against the chord before it. */
  backs: BackTally;
  /** Every chord's passing tones. */
  passing: PassingTally;
}

/** The passing tones of `songs`, counted (PassingTally): each chord's own row's slots marked false, by its role's
 *  quality (a role the table lacks counted among the chords only). */
function passingTally(songs: readonly SweepSong[]): PassingTally {
  const passing: PassingTally = { chords: 0, withPassing: 0, tones: 0, byQuality: {} };
  for (const chord of songs.flatMap((song) => song.sections.flatMap((section) => section.chords))) {
    passing.chords += 1;
    const quality = roleOf(chord.role)?.quality;
    const tones = quality === undefined ? 0 : chord.tones.filter((tone) => tone === false).length;
    if (tones === 0 || quality === undefined) continue;
    passing.withPassing += 1;
    passing.tones += tones;
    passing.byQuality[quality] = (passing.byQuality[quality] ?? 0) + tones;
  }
  return passing;
}

/** The back slots of `songs`, counted (BackTally): each chord's against the chord it was led from (chordBeforeIn). */
function backTally(songs: readonly SweepSong[]): BackTally {
  const backs: BackTally = { slots: 0, could: 0, held: 0 };
  for (const { sections } of songs) {
    sections.forEach((section, s) => {
      section.chords.forEach((chord, c) => {
        const behind = chordBeforeIn(sections, s, c);
        const own = chord.notes.slice(0, 5).map(pitchClass);
        for (const slot of [5, 6, 7]) {
          if (chord.notes[slot] === undefined) continue;
          backs.slots += 1;
          if (behind.notes[slot] === undefined || !own.includes(pitchClass(behind.notes[slot]))) continue;
          backs.could += 1;
          if (heldOver(chord, behind, slot)) backs.held += 1;
        }
      });
    });
  }
  return backs;
}

/** Which of OrderTally's kinds `order` is: slot 0 not the root is the swap; slots 2 to 4 not 2, 3, 4 the reorder. */
function orderKind(order: readonly number[]): keyof OrderTally {
  const swapped = order[0] !== 0;
  const reordered = order.slice(2).join() !== '2,3,4';
  if (swapped) return reordered ? 'both' : 'swapped';
  return reordered ? 'reordered' : 'recipe';
}

/** The leaving bars of `songs`, counted (LeavingTally): each section's chords' round it, and its bar out. */
function leavingTally(songs: readonly SweepSong[]): LeavingTally {
  const byMove = new Map<string, number>();
  let chords = 0;
  let bars = 0;
  const count = (song: SweepSong, s: number, c: number, out: boolean) => {
    const move = `${song.sections[s].written.roles[c]}>${moveOf(song.sections, s, c, out) ?? '?'}`;
    byMove.set(move, (byMove.get(move) ?? 0) + 1);
    bars += 1;
  };
  for (const song of songs) {
    song.sections.forEach((section, s) => {
      const last = section.chords.length - 1;
      section.chords.forEach((chord, c) => {
        if (chord.leaving) count(song, s, c, false);
        if (chord.leaving || (c === last && section.leavingOut)) chords += 1;
      });
      if (section.leavingOut) count(song, s, last, true);
    });
  }
  const moves = [...byMove].map(([move, n]) => ({ move, bars: n }));
  moves.sort((a, b) => b.bars - a.bars || (a.move < b.move ? -1 : a.move > b.move ? 1 : 0));
  return { chords, bars, moves };
}

/** No label of a type in more than this share of the type's songs (spec §5.5). */
const LABEL_SHARE_MAX = 0.05;
/** No role more than this share of its type's picks (spec §5.5). */
const ROLE_SHARE_MAX = 0.4;

/** The sections of `song` a tally counts once: the first of each type and label (a returning chorus is one). */
function distinctSections(song: SweepSong): SweepSection[] {
  const seen = new Set<string>();
  return song.sections.filter((s) => {
    const key = `${s.type}\u0000${s.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** How many of `song`'s types moved their key (a chorus from the verse's, a bridge from the chorus's). */
const keyChangesIn = (song: SweepSong): number =>
  new Set(song.sections.filter((s) => s.keyFrom !== undefined && s.keyFrom !== s.written.key).map((s) => s.type)).size;

/** Where `id` sits in `order`; past the end when it is not there. */
const rank = (order: readonly string[], id: string): number => {
  const i = order.indexOf(id);
  return i === -1 ? order.length : i;
};

/** The least, the median (nearest rank) and the most of `values`, at least one. */
function spreadOf(values: readonly number[]): { least: number; median: number; most: number } {
  const sorted = [...values].sort((a, b) => a - b);
  return { least: sorted[0], median: sorted[Math.ceil(sorted.length / 2) - 1], most: sorted[sorted.length - 1] };
}

/** The tallies over `worlds`, the lengths at `bpm`. A song counts once for a type and once for a label, however many
 *  sections play them. */
export function sweepTallies(worlds: readonly SweepWorld[], bpm: number = SWEEP_BPM): SweepTallies {
  const songs = worlds.flatMap((world) => world.songs);
  const typeSongs = new Map<SectionType, number>();
  const labelSongs = new Map<SectionType, Map<string, number>>();
  const rolePicks = new Map<SectionType, Map<string, number>>();
  for (const song of songs) {
    for (const type of new Set(song.sections.map((s) => s.type)))
      typeSongs.set(type, (typeSongs.get(type) ?? 0) + 1);
    for (const section of distinctSections(song)) {
      const byLabel = labelSongs.get(section.type) ?? new Map<string, number>();
      byLabel.set(section.label, (byLabel.get(section.label) ?? 0) + 1);
      labelSongs.set(section.type, byLabel);
      const byRole = rolePicks.get(section.type) ?? new Map<string, number>();
      for (const role of section.written.roles) byRole.set(role, (byRole.get(role) ?? 0) + 1);
      rolePicks.set(section.type, byRole);
    }
  }
  const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const played = TYPE_ORDER.filter((type) => typeSongs.has(type));
  const labels = played.map((type) => {
    const of = typeSongs.get(type)!;
    const byLabel = [...labelSongs.get(type)!].map(([label, count]) => ({ label, songs: count, share: count / of }));
    byLabel.sort((a, b) => b.songs - a.songs || byName(a.label, b.label));
    return { type, songs: of, labels: byLabel };
  });
  const roles = played.map((type) => {
    const byRole = [...rolePicks.get(type)!];
    const picks = byRole.reduce((n, [, count]) => n + count, 0);
    const list = byRole.map(([role, count]) => ({ role, picks: count, share: count / picks }));
    list.sort((a, b) => b.picks - a.picks || byName(a.role, b.role));
    return { type, picks, roles: list };
  });

  const connectors: ConnectorTally = { total: 0, needed: 0, breath: 0, lifted: 0, borrowed: 0, pinned: 0 };
  for (const section of songs.flatMap((song) => song.sections)) {
    if (section.connector === undefined) continue;
    connectors.total += 1;
    connectors[section.connector] += 1;
  }
  const once = songs.flatMap(distinctSections);
  const hold = holdFor(bpm);
  const byShape = new Map<string, number[]>();
  for (const song of songs) {
    const bars = song.sections.reduce((n, s) => n + s.written.roles.length * s.passes * hold, 0);
    byShape.set(song.shapeId, [...(byShape.get(song.shapeId) ?? []), bars]);
  }

  const faults = Object.fromEntries([['total', 0], ...CHECKS.map((check) => [check, 0])]) as FaultTally;
  for (const fault of songs.flatMap(sweepChecks)) {
    faults.total += 1;
    faults[fault.check] += 1;
  }
  const bands: Record<DialBand, number> = { low: 0, mid: 0, high: 0 };
  const orders: OrderTally = { recipe: 0, swapped: 0, reordered: 0, both: 0 };
  for (const section of songs.flatMap((song) => song.sections)) {
    if (section.band) bands[section.band] += 1;
    for (const chord of section.chords) orders[orderKind(chord.order)] += 1;
  }
  return {
    worlds: worlds.length,
    songs: songs.length,
    bpm,
    labels,
    roles,
    connectors,
    keyChanges: songs.reduce((n, song) => n + keyChangesIn(song), 0),
    worldsWithNoKeyChange: worlds.filter((world) => world.songs.every((song) => keyChangesIn(song) === 0)).length,
    fallbacks: once.filter((s) => s.fallback).length,
    unended: once.filter((s) => s.unended).length,
    lengths: [...byShape.keys()]
      .sort((a, b) => rank(SHAPE_ORDER, a) - rank(SHAPE_ORDER, b))
      .map((shapeId) => ({ shapeId, songs: byShape.get(shapeId)!.length, bars: spreadOf(byShape.get(shapeId)!) })),
    faults,
    bands,
    leaving: leavingTally(songs),
    orders,
    backs: backTally(songs),
    passing: passingTally(songs),
  };
}

// ========================================
// THE REPORT (§1.15)
// ========================================

/** The width a row's eight notes are padded to, so the reasons line up: eight two-letter names and seven spaces. */
const NOTES_WIDTH = 23;
/** The widths a chord's role and name are padded to: the longest role (`bVII`) and name (`Dbmaj7`), and one. */
const ROLE_WIDTH = 5;
const NAME_WIDTH = 7;

const percent = (share: number) => `${(share * 100).toFixed(1)} %`;

/** Steps round the circle of fifths, in words. */
const STEP_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** The first chord of `from`, by the table's order, that `to` owns too (§1.7: the same root and third), named in
 *  `from` (as the recipe spells it; a name holds at either number of colours). */
function sharedName(from: KeyName, to: KeyName): string {
  const ofTo = new Set(chordsOf(to).map((c) => c.root * 12 + c.third));
  const at = chordsOf(from).findIndex((c) => ofTo.has(c.root * 12 + c.third));
  return at < 0 ? 'nothing' : voiceChord(ROLES[at].name, from, 2).name;
}

/** A key move's words: kept, or moved, how far and on what chord. */
function keyWords(from: KeyName, to: KeyName): string {
  if (from === to) return 'key kept';
  const steps = fifthsBetween(from, to);
  return `key moved ${from}→${to} (${STEP_WORDS[steps]} ${steps === 1 ? 'step' : 'steps'}; shares ${sharedName(from, to)})`;
}

/** A drawn section's line: its label, its passes, the song ending or doubled chorus it is, the section it plays, its
 *  dial and band (Task 37), its key move, and its marks. */
function sectionLine(section: SweepSection): string {
  const parts = [section.label, `${section.passes} ${section.passes === 1 ? 'pass' : 'passes'}`];
  if (section.doubled) parts.push('doubled');
  if (section.ending) parts.push(`ending ${section.ending}`);
  if (section.variant === 'chorus') parts.push('(the chorus, plainer)');
  if (section.variant === 'before') parts.push('(the section before, ended)');
  if (section.dial !== undefined && section.band) parts.push(`dial ${section.dial} ${section.band}`);
  if (section.keyFrom) parts.push(keyWords(section.keyFrom, section.written.key));
  if (section.fallback) parts.push('fallback');
  if (section.unended) parts.push('unended');
  return `  ${parts.join(' · ')}`;
}

/** A connector's line: its label and why it was written, naming the leaving chord and the arriving one. */
function connectorLine(section: SweepSection, before: SweepSection | undefined, after: SweepSection | undefined): string {
  const leaving = before?.chords[before.chords.length - 1]?.name ?? '-';
  const arriving = after?.chords[0]?.name ?? '-';
  const why: Record<NonNullable<SweepSection['connector']>, string> = {
    needed: `needed (no move ${leaving} → ${arriving})`,
    lifted: `lifted (no move ${leaving} → ${arriving} inside the band)`,
    borrowed: `borrowed (no path of 2 to 4 chords from ${leaving} to ${arriving})`,
    breath: `breath (${leaving} → ${arriving} is direct)`,
    pinned: 'pinned',
  };
  return `  ↳ ${section.label} · ${why[section.connector!]}`;
}

/** A chord's line: its place, its role, its name, its eight notes, the reason on each slot in slot order, the move it
 *  came from, and (Task 37) where its section has a band its section's colours and its role's distance, each with what
 *  the band admits (admittedIn). */
function chordLine(chord: SweepChord, section: SweepSection, admitted: Admitted): string {
  const line = `    ${chord.place}  ${chord.role.padEnd(ROLE_WIDTH)}  ${chord.name.padEnd(NAME_WIDTH)}  ${chord.notes.join(' ').padEnd(NOTES_WIDTH)}  ${chord.reasons.join(' · ')}  ${chord.from}`;
  if (!section.band) return line;
  const colours = section.colours === undefined ? [] : [`${colourWords(section.colours)} (admits ${admitted.colours.join(' or ')})`];
  const distance = `distance ${roleOf(chord.role)?.distance ?? '?'} (admits up to ${admitted.distance})`;
  return `${line}  ${[...colours, distance].join(' · ')}`;
}

/** The beats a leaving bar raises on (Task 38d), in words: `beats 3 and 4` while BRIDGE_BEATS is 2. */
const BRIDGE_BEAT_WORDS = (() => {
  const beats = Array.from({ length: BRIDGE_BEATS }, (_, i) => String(BEATS_PER_MEASURE - BRIDGE_BEATS + 1 + i));
  return beats.length === 1 ? `beat ${beats[0]}` : `beats ${beats.slice(0, -1).join(', ')} and ${beats[beats.length - 1]}`;
})();

/** A leaving bar's line (spec §1.15, Task 38d), under its chord's: its raises, the beats they sound on, the chord's eight
 *  notes as they sound there (each its raise's plain note raised), and the bridge notes of its move, round its section,
 *  or `out` of it. */
function leavingLine(song: SweepSong, s: number, c: number, raises: SweepLeaving, out: boolean): string {
  const role = song.sections[s].written.roles[c];
  const next = moveOf(song.sections, s, c, out);
  const degrees = next === undefined ? undefined : bridgesOf(`${role}>${next}`);
  const bridge = degrees?.length ? degrees.join(' ') : 'none written';
  const raised = song.sections[s].chords[c].notes.map(
    (note) => raises.find(({ plain }) => pitchClass(plain) === pitchClass(note))?.bridge ?? note
  );
  const words = raises.map(({ plain, bridge: to }) => `${plain} → ${to}`).join(', ');
  return `      ${out ? 'leaving out' : 'leaving'}: ${words} on ${BRIDGE_BEAT_WORDS}: ${raised.join(' ')} (bridge ${bridge} from ${role} → ${next ?? 'nothing'})`;
}

/** A world's lines: its heading, then a song's line, each section's line and its chords' lines, each chord's leaving
 *  bar after it and the last chord's bar out after that, song by song. */
function worldLines(world: SweepWorld): string[] {
  const lines = [`## ${world.worldKey}`, ''];
  for (const song of world.songs) {
    lines.push(`song ${song.songIndex} · ${song.shapeId} · ending ${song.ending}`);
    song.sections.forEach((section, s) => {
      const line = section.connector !== undefined ? connectorLine(section, song.sections[s - 1], song.sections[s + 1]) : sectionLine(section);
      const admitted = admittedIn(song.sections, s);
      lines.push(line);
      section.chords.forEach((chord, c) => {
        lines.push(chordLine(chord, section, admitted));
        if (chord.leaving) lines.push(leavingLine(song, s, c, chord.leaving, false));
      });
      if (section.leavingOut) lines.push(leavingLine(song, s, section.chords.length - 1, section.leavingOut, true));
    });
    lines.push('');
  }
  return lines;
}

/** The failed checks, one line a fault, by world, song, section and chord. */
function checkLines(worlds: readonly SweepWorld[]): string[] {
  const faults = worlds.flatMap((world) => world.songs.flatMap(sweepChecks));
  if (faults.length === 0) return ['## Checks', '', 'None failed.', ''];
  return [
    '## Checks',
    '',
    ...faults.map(
      (f) =>
        `- ${f.worldKey} · song ${f.songIndex} · section ${f.section} (${f.type}) · chord ${f.chord} · ${f.check}: ${f.detail}`
    ),
    '',
  ];
}

/** The marks: every fallback walk and every unended outro, by world, song and section. */
function markLines(worlds: readonly SweepWorld[]): string[] {
  const marks = worlds.flatMap((world) =>
    world.songs.flatMap((song) =>
      song.sections.flatMap((section, s) =>
        (['fallback', 'unended'] as const)
          .filter((mark) => section[mark])
          .map((mark) => `- ${song.worldKey} · song ${song.songIndex} · section ${s} (${section.type}) · ${mark}`)
      )
    )
  );
  return ['## Marks', '', ...(marks.length > 0 ? marks : ['None.']), ''];
}

/** The tallies: the counts; a row a type with its labels and its most shared label against spec §5.5's 5 %; a row a
 *  type with its roles against the 40 % line; a row a shape with its songs' bars. */
function tallyLines(tallies: SweepTallies): string[] {
  const { worlds, songs, labels, roles, connectors, faults, leaving, orders, backs, passing } = tallies;
  const byQuality = QUALITY_ORDER.filter((quality) => passing.byQuality[quality] !== undefined)
    .map((quality) => `${quality} ${passing.byQuality[quality]}`)
    .join(', ');
  const byCheck = CHECKS.map((check) => `${faults[check]} ${check}`).join(', ');
  const byMove = leaving.moves.map(({ move, bars }) => `${move.replace('>', ' → ')} ${bars}`).join(', ');
  const aSong = (n: number) => (songs > 0 ? n / songs : 0).toFixed(2);
  return [
    '## Tallies',
    '',
    `${worlds} worlds, ${songs} songs; ${faults.total} checks failed${faults.total > 0 ? ` (${byCheck})` : ''}.`,
    `Connectors: ${connectors.total}, ${aSong(connectors.total)} a song: ${CONNECTOR_KINDS.map((kind) => `${kind} ${connectors[kind]}`).join(', ')}.`,
    `Key changes: ${tallies.keyChanges}, ${aSong(tallies.keyChanges)} a song; worlds with no key change: ${tallies.worldsWithNoKeyChange} of ${worlds}.`,
    `Fallbacks: ${tallies.fallbacks}; unended outros: ${tallies.unended}.`,
    `Sections by band: ${BAND_ORDER.map((band) => `${band} ${tallies.bands[band]}`).join(', ')}.`,
    `Leaving bars: ${leaving.bars} on ${leaving.chords} chords${byMove ? `; by move: ${byMove}` : ''}.`,
    `Chords by slot order: the recipe's ${orders.recipe}, root and fifth swapped ${orders.swapped}, the upper slots reordered ${orders.reordered}, both ${orders.both}.`,
    `Back slots: ${backs.slots}; of the ${backs.could} whose note before the chord has, ${backs.held} play it again (${percent(backs.could > 0 ? backs.held / backs.could : 0)}).`,
    `Passing tones: ${passing.tones} in ${passing.withPassing} of ${passing.chords} chords (${percent(passing.chords > 0 ? passing.withPassing / passing.chords : 0)})${byQuality ? `; by quality: ${byQuality}` : ''}.`,
    '',
    '| Type | Songs | Labels | Most shared | Its share | Over 5 % |',
    '|---|---|---|---|---|---|',
    ...labels.map(({ type, songs: of, labels: byLabel }) => {
      const top = byLabel[0];
      return `| ${type} | ${of} | ${byLabel.length} | ${top.label} | ${percent(top.share)} | ${top.share > LABEL_SHARE_MAX ? 'yes' : 'no'} |`;
    }),
    '',
    '| Type | Picks | Roles, most picked first | Most picked | Its share | Over 40 % |',
    '|---|---|---|---|---|---|',
    ...roles.map(({ type, picks, roles: byRole }) => {
      const top = byRole[0];
      const histogram = byRole.map((r) => `${r.role} ${percent(r.share)}`).join(', ');
      return `| ${type} | ${picks} | ${histogram} | ${top.role} | ${percent(top.share)} | ${top.share > ROLE_SHARE_MAX ? 'yes' : 'no'} |`;
    }),
    '',
    `| Shape | Songs | Bars at ${tallies.bpm} BPM (least, median, most) |`,
    '|---|---|---|',
    ...tallies.lengths.map(({ shapeId, songs: of, bars }) => `| ${shapeId} | ${of} | ${bars.least}, ${bars.median}, ${bars.most} |`),
    '',
  ];
}

/** The sweep as text (§1.15): each world in the order given, then the failed checks, the marks, then the tallies, the
 *  lengths at `bpm`. Deterministic on `worlds`; reads nothing else and writes nothing to them. */
export function formatSweep(worlds: readonly SweepWorld[], bpm: number = SWEEP_BPM): string {
  return [
    ...worlds.flatMap(worldLines),
    ...checkLines(worlds),
    ...markLines(worlds),
    ...tallyLines(sweepTallies(worlds, bpm)),
  ].join('\n');
}

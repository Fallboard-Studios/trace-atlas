// ========================================
// THE CHORD SWEEP (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 2, 19, 28)
// ========================================
// What a world's songs play, on paper: every section's written progression and chords, each chord's eight notes with
// the reason on each slot and the move it came from, every connector and why it was written, every key move, and the
// checks that hold on them. Read from songOf, nothing else: no store, no clock, no BeatClock, no Tone. The recipe
// slice's sweep (Task 28): each slot's reason is read off the note it plays against its chord's recipe tones.
// scripts/sketch/chordGrammar.harness.ts prints it.
import { chordsOf, concrete, connectorTypeOf, fifthsBetween, labelOf, movesDirect, roleIn, sharesChord } from '../engine/chordWalk';
import { chordScale, chordTones, pitchClass, QUALITY_SUFFIX, voiceChord, type ChordTone, type ToneName } from '../engine/harmonySystem';
import { holdFor, setlistSize, songOf } from '../engine/songForm';
import { KEY_STEPS_BY_BAND } from '../constants';
import { ROLES, roleOf, type DialBand, type KeyName, type Quality, type Role } from '../data/chordRoles';
import type { SongBands } from '../data/bands/bandKeys';
import { OPENER, SHAPES } from '../data/songTables';
import type { SectionType, SongEnding, SongSection, Written } from '../types/song';

// ========================================
// THE ROWS
// ========================================

/** The tempo the sweep is read at (§1.15): 100 BPM, a hold of 2, so the leaving row shows once it exists. */
export const SWEEP_BPM = 100;

/** Why a slot of a chord's eight holds its note (§1.15, Task 28): the recipe tone it plays (harmonySystem's
 *  chordTones), the root in slot 0 the bass, slot 4 the third (or fourth) again where it repeats slot 2's tone; a
 *  slot marked a bridge tone, or playing none of its chord's tones, says so. */
export type SlotReason =
  | 'bass'
  | ToneName
  | 'third again'
  | 'fourth again'
  | 'off the chord'
  | 'bridge tone';

/** One chord of a section: its place in the section, its role, its name, its eight notes with each slot's chord-tone
 *  mark and reason, and the move it came from ('first pick' or 'vi7 → IV'). */
export interface SweepChord {
  place: number;
  role: string;
  name: string;
  notes: string[];
  tones: boolean[];
  reasons: SlotReason[];
  from: string;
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
  /** Its band on the dial (CHORD_GRAMMAR §1.6), as songOf gives it. */
  band?: DialBand;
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

/** The recipe tones of `role` read in `key`; none for a role the table lacks. */
function recipeOf(role: string, key: KeyName): ChordTone[] {
  const r = roleOf(role);
  return r ? chordTones(r.quality, concrete(role, key).root) : [];
}

/**
 * The reason on each slot of `chord`, its role read in `key` (§1.15, Task 28): the name of the recipe tone the slot
 * plays, by pitch class (harmonySystem's chordTones); the root in slot 0 is the bass; slot 4 playing the third (or
 * fourth) that slot 2 plays is that tone again, the one-colour voicing. A slot marked a bridge tone is one; a slot
 * playing none of the tones, or any slot of a role the table lacks, is off the chord. Read off the notes, not from
 * the voicing, so it names what is played: a section's colours are not on the song until the dial (Task 28's As
 * built). Pure.
 */
export function slotReasons(
  chord: Pick<SweepChord, 'role' | 'notes'> & { tones?: readonly boolean[] },
  key: KeyName
): SlotReason[] {
  const recipe = recipeOf(chord.role, key);
  const toneAt = (slot: number) => recipe.find((tone) => tone.pc === pitchClass(chord.notes[slot]))?.name;
  return chord.notes.map((_, slot): SlotReason => {
    if (chord.tones && !chord.tones[slot]) return 'bridge tone';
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
 *  written progression, passes, marks, band and chords. A copy. */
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
        ...(section.band ? { band: section.band } : {}),
        chords: section.chords.map((chord, place) => ({
          place,
          role: chord.role,
          name: chord.name,
          notes: [...chord.notes],
          tones: [...chord.tones],
          reasons: slotReasons(chord, keyAt(section, place)),
          from: chord.from,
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

// ========================================
// THE CHECKS
// ========================================

/** The checks. Of the notes (the sweep slice, the recipe's since Task 28): eight names a chord, each name a letter with
 *  one kind of accidental and the row one kind throughout, four or five distinct chord tones; every chord-tone slot in
 *  its chord's scale (`scale`) and one of its recipe tones (`tone`, a note of the scale that is none); the chord's name
 *  its slot 0's class and its role's quality (`name`). Of the walk (Task 19): every move in the table, every section
 *  of more than one pass a cycle, every join direct or connected, every key move within the band and sharing a chord,
 *  no chord repeating the one before it. */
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
  | 'repeat';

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

/** What is wrong with `chord`'s spelling: a name that is not a letter with one kind of accidental, else a row of
 *  sharps and flats both. A flat on `flatNinth`'s class is the one flat a row of sharps may hold (A7b9 is A C# E G
 *  Bb; Gate R3, plan Task 31). Undefined when it is spelt cleanly. */
function spellingFault(notes: readonly string[], flatNinth?: number): string | undefined {
  const misspelt = notes.filter((name) => !NOTE_NAME.test(name));
  if (misspelt.length > 0) return `not a letter with one kind of accidental: ${misspelt.join(' ')}`;
  const sharps = notes.filter((name) => name.includes('#'));
  const flats = notes.filter((name) => name.includes('b') && pitchClass(name) !== flatNinth);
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
  const flatNinth = recipeOf(placed.role, placed.key).find((tone) => tone.name === 'flat ninth')?.pc;
  const misspelt = spellingFault(chord.notes, flatNinth);
  if (misspelt) faults.push({ check: 'spelling', detail: misspelt });
  const chordTonesPlayed = chord.notes.filter((_, slot) => chord.tones[slot] !== false);
  const distinct = new Set(chordTonesPlayed.map(pitchClass)).size;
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

/** The band the key move into `type` reads in `sections` (CHORD_GRAMMAR §1.6, §1.7): the lowest of the type's own
 *  drawn sections' bands, the ending chorus (a copy of the chorus at the outro's place) aside. A section with no band
 *  (a fixture's) reads high, the whole table. */
function moveBand(sections: readonly SweepSection[], type: SectionType): DialBand {
  const own = sections.filter((s) => s.type === type && s.connector === undefined && !s.ending);
  return BAND_ORDER[Math.min(...own.map((s) => BAND_ORDER.indexOf(s.band ?? 'high')), BAND_ORDER.length - 1)];
}

/** The key move's fault on `section` of `sections`, if any: further round the circle of fifths than its type's band
 *  allows (moveBand), or sharing no chord with the key before. */
function keyFault(section: SweepSection, sections: readonly SweepSection[]): ChordFault | undefined {
  const { keyFrom } = section;
  const to = section.written.key;
  if (!keyFrom || keyFrom === to) return undefined;
  const steps = fifthsBetween(keyFrom, to);
  const band = moveBand(sections, section.type);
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
    return [...notes, ...walk, ...(key ? [{ section: s, ...key }] : []), ...(join ? [join] : [])];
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
 *  key move, and its marks. */
function sectionLine(section: SweepSection): string {
  const parts = [section.label, `${section.passes} ${section.passes === 1 ? 'pass' : 'passes'}`];
  if (section.doubled) parts.push('doubled');
  if (section.ending) parts.push(`ending ${section.ending}`);
  if (section.variant === 'chorus') parts.push('(the chorus, plainer)');
  if (section.variant === 'before') parts.push('(the section before, ended)');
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

/** A chord's line: its place, its role, its name, its eight notes, the reason on each slot in slot order, and the move
 *  it came from. */
const chordLine = (chord: SweepChord) =>
  `    ${chord.place}  ${chord.role.padEnd(ROLE_WIDTH)}  ${chord.name.padEnd(NAME_WIDTH)}  ${chord.notes.join(' ').padEnd(NOTES_WIDTH)}  ${chord.reasons.join(' · ')}  ${chord.from}`;

/** A world's lines: its heading, then a song's line, each section's line and its chords' lines, song by song. */
function worldLines(world: SweepWorld): string[] {
  const lines = [`## ${world.worldKey}`, ''];
  for (const song of world.songs) {
    lines.push(`song ${song.songIndex} · ${song.shapeId} · ending ${song.ending}`);
    song.sections.forEach((section, i) => {
      const line = section.connector !== undefined ? connectorLine(section, song.sections[i - 1], song.sections[i + 1]) : sectionLine(section);
      lines.push(line, ...section.chords.map(chordLine));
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
  const { worlds, songs, labels, roles, connectors, faults } = tallies;
  const byCheck = CHECKS.map((check) => `${faults[check]} ${check}`).join(', ');
  const aSong = (n: number) => (songs > 0 ? n / songs : 0).toFixed(2);
  return [
    '## Tallies',
    '',
    `${worlds} worlds, ${songs} songs; ${faults.total} checks failed${faults.total > 0 ? ` (${byCheck})` : ''}.`,
    `Connectors: ${connectors.total}, ${aSong(connectors.total)} a song: ${CONNECTOR_KINDS.map((kind) => `${kind} ${connectors[kind]}`).join(', ')}.`,
    `Key changes: ${tallies.keyChanges}, ${aSong(tallies.keyChanges)} a song; worlds with no key change: ${tallies.worldsWithNoKeyChange} of ${worlds}.`,
    `Fallbacks: ${tallies.fallbacks}; unended outros: ${tallies.unended}.`,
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

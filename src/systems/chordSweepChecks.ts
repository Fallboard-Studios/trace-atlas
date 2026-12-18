// ========================================
// THE CHORD SWEEP'S CHECKS (docs/specs/CHORD_GRAMMAR.md §1.15; docs/tasks/CHORD_GRAMMAR.md Tasks 1, 19, 28, 37, 38a, 38b)
// ========================================
// The checks that hold on a swept song (chordSweep.ts's rows): of the notes, the walk, the dial, the back slots and
// the passing tones. Pure.
import { keyAt, recipeOf, type SweepChord, type SweepSection, type SweepSong } from './chordSweep';
import { concrete, connectorTypeOf, fifthsBetween, movesDirect, roleIn, sharesChord } from '../engine/chordWalk';
import {
  chordScale,
  passingScale,
  pitchClass,
  PLAIN_FLATS,
  PLAIN_SHARPS,
  QUALITY_SUFFIX,
  TAKEN_OUT,
  type ChordTone,
} from '../engine/harmonySystem';
import { COLOURS_BY_BAND, DISTANCE_BY_BAND, KEY_STEPS_BY_BAND } from '../constants';
import { BAND_ORDER, roleOf, type DialBand, type KeyName, type Quality, type Role } from '../data/chordRoles';
import type { SectionType } from '../types/song';

/** The checks. Of the notes (the sweep slice, the recipe's since Task 28): eight names a chord, each name a letter with
 *  one kind of accidental and the row one kind throughout, four or five distinct chord tones; every chord-tone slot in
 *  its chord's scale (`scale`) and one of its recipe tones (`tone`, a note of the scale that is none); the chord's name
 *  its slot 0's class and its role's quality (`name`). Of the walk (Task 19): every move in the table, every section
 *  of more than one pass a cycle, every join direct or connected, every key move within the band and sharing a chord,
 *  no chord repeating the one before it. Of the dial (Task 37): every role within the distance its band admits
 *  (`distance`); a section's colours its band's and each chord's chord tones as many (`colours`). (Its `ladder` and
 *  `bridge` checks went with the bridge column: Tasks 38d and 38e.) Of the back slots (Task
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
  | 'back'
  | 'passing';

/** The checks in the order they are listed and counted. */
export const CHECKS: readonly SweepCheck[] = [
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

/** The distinct pitch classes of `chord`'s chord-tone slots (a slot marked false left out). */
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
 *  checks are listed. A slot marked false is left out of the distinct, scale and tone checks; a role the table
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
export interface Admitted {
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
export function admittedIn(sections: readonly SweepSection[], s: number): Admitted {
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
export const colourWords = (count: number) => `${count} ${count === 1 ? 'colour' : 'colours'}`;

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

/** The dial's faults on `song.sections[s]` (Task 37): its roles' distances and its colours against what it admits. */
function dialFaults(song: SweepSong, s: number): ChordFault[] {
  const section = song.sections[s];
  const admitted = admittedIn(song.sections, s);
  return [...distanceFaults(section, admitted), ...colourFaults(section, admitted)];
}

/** The chord chord `c` of `sections[s]` was led from (CHORD_GRAMMAR §1.9): the one before it in its section; a drawn
 *  section's first from its own last (the cycle); a connector's first from the last chord of the section before. */
export function chordBeforeIn(sections: readonly SweepSection[], s: number, c: number): SweepChord {
  const { chords, connector } = sections[s];
  if (c > 0) return chords[c - 1];
  const left = connector !== undefined ? sections[s - 1] : undefined;
  return left ? left.chords[left.chords.length - 1] : chords[chords.length - 1];
}

/** Whether back slot `slot` of `chord` plays the note `behind` played there, by pitch class (a row short of it, no). */
export const heldOver = (chord: SweepChord, behind: SweepChord, slot: number): boolean =>
  chord.notes[slot] !== undefined && behind.notes[slot] !== undefined && pitchClass(chord.notes[slot]) === pitchClass(behind.notes[slot]);

/** The colours of `recipe` that `chord`'s front plays (slots 0 to 4), and those of them its back slots leave out. */
function frontColoursOf(chord: SweepChord, recipe: readonly ChordTone[]): { played: number[]; left: number[] } {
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
  const { played, left } = frontColoursOf(chord, recipeOf(placed.role, placed.key));
  if (left.length === 0) return undefined;
  const behind = chordBeforeIn(sections, s, c);
  const reserved = chord.reserved ?? [];
  const picked = [5, 6, 7].filter(
    (slot) => !reserved.includes(slot) && !played.includes(pitchClass(chord.notes[slot])) && !heldOver(chord, behind, slot)
  );
  if (picked.length === 0) return undefined;
  const named = (pc: number) => chord.notes.find((note) => pitchClass(note) === pc);
  const slots = picked.map((slot) => `slot ${slot} ${chord.notes[slot]}`).join(', ');
  return { chord: c, check: 'back', detail: `${slots} picked, the colour ${left.map(named).join(' ')} left out` };
}

/** Whether `pc` is a half step from a class of `others` other than its own. */
const rubsOn = (pc: number, others: readonly number[]): boolean =>
  others.some((other) => (other - pc + 12) % 12 === 1 || (pc - other + 12) % 12 === 1);

/** `pc`'s plain name (harmonySystem's) on the side of `chord`'s row: flats where it holds one, else sharps. A passing
 *  tone a row does not hold is named so. */
const plainIn = (chord: SweepChord, pc: number): string =>
  (chord.notes.some((note) => note.includes('b')) ? PLAIN_FLATS : PLAIN_SHARPS)[pc];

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
  const reserved = chord.reserved ?? [];
  const chordTone = marked.filter((slot) => own.includes(pcs[slot]) && !reserved.includes(slot));
  if (chordTone.length > 0) wrong.push(`${chord.name}'s own tones marked passing: ${named(chordTone)}`);
  const takenOut = marked.filter((slot) => out.includes(pcs[slot]));
  if (takenOut.length > 0) wrong.push(`the note ${chord.name} takes out: ${named(takenOut)}`);
  // A reserved passing tone that rubs lets no other marked one rub; where none does, one other may.
  const rubbing = marked.filter((slot) => rubsOn(pcs[slot], pcs));
  const reservedRubs = rubbing.filter((slot) => reserved.includes(slot));
  const freeRubs = rubbing.length - reservedRubs.length;
  if (reservedRubs.length > 0 ? freeRubs > 0 : freeRubs > 1) wrong.push(`passing tones that rub, more than one: ${named(rubbing)}`);
  const { left } = frontColoursOf(chord, recipe);
  if (left.length === 0) {
    const behind = chordBeforeIn(sections, s, c);
    const skeleton = own.slice(0, 3);
    const picked = [5, 6, 7].filter(
      (slot) => chord.tones[slot] !== false && skeleton.includes(pcs[slot]) && !heldOver(chord, behind, slot)
    );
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

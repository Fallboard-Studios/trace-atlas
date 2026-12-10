import { BACK_KEPT_ODDS } from '../constants';
import { BRIDGE_NOTES, roleOf } from '../data/chordRoles';
import type { DialBand, KeyName, Quality } from '../data/chordRoles';
import type { BridgeRaise, BuiltChord } from '../types/song';

// ========================================
// TYPES
// ========================================
// Exactly 8 note-name strings (no octave digit) per chord: voiceChord's eight slots.
// Octave is determined per-robot at spawn time; melody events store note index + octave separately.
export type EighthNotes = [string, string, string, string, string, string, string, string];

// ========================================
// EXPORTS
// ========================================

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
const mod7 = (n: number) => ((n % 7) + 7) % 7;

/** Pitch class `pc` named by the letter `steps` above `letter` (an index into LETTERS), the accidental following. */
function nameAt(letter: number, steps: number, pc: number): string {
  const name = LETTERS[(letter + steps) % 7];
  const off = mod12(pc - LETTER_SEMITONES[name] + 6) - 6;
  return name + (off > 0 ? '#'.repeat(off) : 'b'.repeat(-off));
}

/** `intervals` above `rootPc` spelt from the root letter `letter` (an index into LETTERS), each tone by its letter
 *  step with the accidental following. */
function spellFrom(letter: number, rootPc: number, intervals: readonly number[]): string[] {
  return intervals.map((interval) => nameAt(letter, INTERVAL_STEPS[mod12(interval)], rootPc + interval));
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

/** Each quality's scale as semitones above the root (spec §1.9): major, dorian, mixolydian, phrygian dominant. */
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
const SCALES: Record<Quality, readonly number[]> = {
  major: MAJOR_SCALE,
  major7: MAJOR_SCALE,
  sus: MAJOR_SCALE,
  minor7: [0, 2, 3, 5, 7, 9, 10],
  dominant7: [0, 2, 4, 5, 7, 9, 10],
  dominant7b9: [0, 1, 4, 5, 7, 8, 10],
};

/**
 * The seven pitch classes of a chord's scale, the wrong-note guard (docs/specs/CHORD_GRAMMAR.md §1.9): the major
 * scale on the root for major, major 7 and sus; dorian for minor 7; mixolydian for dominant 7; phrygian dominant
 * (the fifth mode of the harmonic minor its root leads to: E F G# A B C D) for dominant 7 flat 9. In scale order
 * from the root. Pure.
 */
export function chordScale(quality: Quality, rootPc: number): number[] {
  return SCALES[quality].map((step) => mod12(rootPc + step));
}

/** A chord tone's name in the recipe (spec §1.9): a minor seventh chord's third is its minor third, a major seventh
 *  chord's seventh its major seventh. */
export type ToneName =
  | 'root'
  | 'fifth'
  | 'third'
  | 'fourth'
  | 'seventh'
  | 'ninth'
  | 'flat ninth'
  | 'sixth'
  | 'eleventh';

/** Each quality's recipe (spec §1.9), each tone as semitones above the root and its name: the skeleton (root, fifth,
 *  third or fourth), then the first and the second colour. 14 is the ninth, 13 the flat ninth and 17 the eleventh,
 *  so spellChord reads their letter steps. */
const RECIPES: Record<Quality, readonly (readonly [number, ToneName])[]> = {
  major: [[0, 'root'], [7, 'fifth'], [4, 'third'], [14, 'ninth'], [9, 'sixth']],
  major7: [[0, 'root'], [7, 'fifth'], [4, 'third'], [11, 'seventh'], [14, 'ninth']],
  minor7: [[0, 'root'], [7, 'fifth'], [3, 'third'], [10, 'seventh'], [17, 'eleventh']],
  dominant7: [[0, 'root'], [7, 'fifth'], [4, 'third'], [10, 'seventh'], [14, 'ninth']],
  dominant7b9: [[0, 'root'], [7, 'fifth'], [4, 'third'], [10, 'seventh'], [13, 'flat ninth']],
  sus: [[0, 'root'], [7, 'fifth'], [5, 'fourth'], [14, 'ninth'], [9, 'sixth']],
};

/** One tone of a chord's recipe: its pitch class and its name. */
export interface ChordTone {
  pc: number;
  name: ToneName;
}

/**
 * The five tones of a chord's recipe on `rootPc` (docs/specs/CHORD_GRAMMAR.md §1.9), each a pitch class with its name,
 * in the recipe's order: root, fifth, third (or fourth), the first colour, the second. Every note voiceChord plays at
 * either number of colours is one of them. The sweep reads a slot's reason and its chord-tone check from them. Pure.
 */
export function chordTones(quality: Quality, rootPc: number): ChordTone[] {
  return RECIPES[quality].map(([interval, name]) => ({ pc: mod12(rootPc + interval), name }));
}

/** A chord name's ending by its quality: 'Bm7', 'E7', 'E7b9', 'Abmaj7', 'Csus', 'D'. The sweep's name check reads
 *  it. */
export const QUALITY_SUFFIX: Readonly<Record<Quality, string>> = {
  major: '',
  major7: 'maj7',
  minor7: 'm7',
  dominant7: '7',
  dominant7b9: '7b9',
  sus: 'sus',
};

/** The notes a quality takes out of its scale (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 38b, Crawford 2026-12-09:
 *  "avoid notes that are specifically removed, like the third in a sus"), as semitones above the root: never a passing
 *  tone. The sweep's `passing` check reads it. */
export const TAKEN_OUT: Readonly<Partial<Record<Quality, readonly number[]>>> = { sus: [4] };

/** A note a back slot may play: its name, its pitch class, whether it is a passing tone (marked false), and whether it
 *  rubs, a passing tone a half step from a note the chord plays. */
interface BackNote {
  name: string;
  pc: number;
  passing: boolean;
  rubs: boolean;
}

/** A chord's front slots, 0 to 4: their names and their pitch classes; and the groups its back slots pick from. */
interface Front {
  name: string;
  front: readonly [string, string, string, string, string];
  classes: readonly number[];
  /** The colours it plays, its passing tones in order up from the root, then its root, fifth and third (or fourth). */
  groups: readonly (readonly BackNote[])[];
}

/** Each chord's front by role, key and colours, spelt once (a song's cycles lead the same chords round several times;
 *  Task 34). At most the roles times the twelve keys times two entries. */
const FRONTS = new Map<string, Front>();

/** Pitch class `pc`'s degree, 0 to 6, in the major scale on `keyPc`; -1 where it is off that scale. */
const degreeIn = (pc: number, keyPc: number) => (MAJOR_SCALE as readonly number[]).indexOf(mod12(pc - keyPc));

/** Whether a `quality` chord on `rootPc` is diatonic to the major key on `keyPc`: every one of its recipe's five tones
 *  in the key's scale (plan Task 38c). */
const diatonicIn = (quality: Quality, rootPc: number, keyPc: number) =>
  RECIPES[quality].every(([interval]) => degreeIn(rootPc + interval, keyPc) >= 0);

/**
 * The scale a `quality` chord on `rootPc` passes on in `key` (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 38c, Crawford
 * 2026-12-09: "keep passing tones in the key for diatonic chords"): the key's major scale where the chord is diatonic
 * to it (every recipe tone in the key: I, Isus, ii7, iii7, IV, V, V7 and vi7), so IV in C passes on B, not Bb; its own
 * scale (chordScale) where it is borrowed. Seven pitch classes in order up from the root. The sweep's `passing` check
 * and its reasons read it. Pure.
 */
export function passingScale(quality: Quality, rootPc: number, key: KeyName): number[] {
  const keyPc = pitchClass(key);
  if (!diatonicIn(quality, rootPc, keyPc)) return chordScale(quality, rootPc);
  return MAJOR_SCALE.map((step) => mod12(keyPc + step)).sort((a, b) => mod12(a - rootPc) - mod12(b - rootPc));
}

/**
 * The passing tones of a `quality` chord on `rootPc` in `key` whose own notes, at its colours, are `played` (docs/specs/
 * CHORD_GRAMMAR.md §1.9; plan Tasks 38b and 38c, Crawford 2026-12-09): the notes of the scale it passes on
 * (passingScale: the key's where it is diatonic, its own where borrowed, so none breaks its colour) that are none of
 * its recipe's five tones (so a chord at one colour never plays its second colour as one) and none its quality takes
 * out (TAKEN_OUT), in order up from the root. Each is spelt from the root's letter `rootLetter` (an index into LETTERS):
 * on a diatonic chord by its degree in the key counted from the root's (IV's raised fourth in C is B, not Cb), on a
 * borrowed one by its letter step as the chord's own notes are; the key's side's plain name where that is not clean
 * (as bridgeNote). Each rubs where it is a half step from a note of `played`; no chord's two passing tones sit a half
 * step apart, so none rubs another.
 */
function passingOf(quality: Quality, rootPc: number, rootLetter: number, played: readonly number[], key: KeyName): BackNote[] {
  const keyPc = pitchClass(key);
  const diatonic = diatonicIn(quality, rootPc, keyPc);
  const recipe = RECIPES[quality].map(([interval]) => mod12(rootPc + interval));
  const out = (TAKEN_OUT[quality] ?? []).map((step) => mod12(rootPc + step));
  return passingScale(quality, rootPc, key)
    .filter((pc) => !recipe.includes(pc) && !out.includes(pc))
    .map((pc) => {
      const steps = diatonic ? mod7(degreeIn(pc, keyPc) - degreeIn(rootPc, keyPc)) : INTERVAL_STEPS[mod12(pc - rootPc)];
      const spelt = nameAt(rootLetter, steps, pc);
      const name = isClean([spelt]) ? spelt : (SHARP_KEYS.includes(key) ? PLAIN_SHARPS : PLAIN_FLATS)[pc];
      const rubs = played.some((other) => mod12(other - pc) === 1 || mod12(pc - other) === 1);
      return { name, pc, passing: true, rubs };
    });
}

/** `role` in `key` at `colours` by its recipe (voiceChord): its name and its five front slots, the root, the fifth,
 *  the third (or fourth), the first colour, and the second colour or the third (or fourth) again, with their pitch
 *  classes; and its back slots' groups, the colours it plays, its passing tones (passingOf), then root, fifth and third
 *  (or fourth), each in the recipe's or the scale's order. Throws on a role the table lacks. */
function frontOf(role: string, key: KeyName, colours: 1 | 2): Front {
  const id = `${role} ${key} ${colours}`;
  const known = FRONTS.get(id);
  if (known) return known;
  const r = roleOf(role);
  if (!r) throw new Error(`voiceChord: no role ${role}`);
  const root = mod12(pitchClass(key) + r.degree);
  const intervals = RECIPES[r.quality].map(([interval]) => interval);
  const [bass, fifth, third, first, second] = spellChord(root, intervals, key);
  const front = [bass, fifth, third, first, colours === 2 ? second : third] as const;
  const classes = front.map(pitchClass);
  const own = (slots: readonly number[]): BackNote[] => slots.map((slot) => ({ name: front[slot], pc: classes[slot], passing: false, rubs: false }));
  const passing = passingOf(r.quality, root, LETTERS.indexOf(bass[0] as (typeof LETTERS)[number]), classes, key);
  const groups = [own(colours === 2 ? [3, 4] : [3]), passing, own([0, 1, 2])];
  const voiced = { name: `${bass}${QUALITY_SUFFIX[r.quality]}`, front, classes, groups };
  FRONTS.set(id, voiced);
  return voiced;
}

/** The draws a chord's back slots are laid on (voiceChord's `back`; docs/specs/CHORD_GRAMMAR.md §1.9, plan Task 38a):
 *  one pair a back slot, 5 to 7 in turn, its keep draw and then its pick draw, each 0 to 1. */
export type BackDraws = readonly (readonly [number, number])[];

/** No draws: nothing kept, and each pick the first note left in its group. */
const NO_DRAWS: BackDraws = [
  [1, 0],
  [1, 0],
  [1, 0],
];

/**
 * Slots 5 to 7 of `voiced` on `back` (docs/specs/CHORD_GRAMMAR.md §1.9; plan Tasks 38a and 38b, Crawford 2026-12-09).
 * Kept first, slot by slot: a slot whose keep draw is under BACK_KEPT_ODDS keeps the note `before` held there where the
 * chord has it among its own (by pitch class; so never a passing tone) and no slot has kept it already, spelt as the
 * chord spells it. Then each slot not kept, in turn, takes from the first of the chord's groups (the colours it plays,
 * its passing tones, its root, fifth and third) with a note no back slot holds and, once a passing tone that rubs is
 * in, none that rubs ("up to one half step rub is fine per chord"): of the group's notes left, the one its pick draw
 * lands on, an even pick. No note twice; a chord's own four or five notes never run out for three slots.
 */
function backSlots(voiced: Front, before: Pick<BuiltChord, 'notes'> | undefined, back: BackDraws): BackNote[] {
  const { front, classes, groups } = voiced;
  const laid: (BackNote | undefined)[] = [undefined, undefined, undefined];
  const held = new Set<number>();
  let rubbed = false;
  const drawsAt = (i: number) => back[i] ?? NO_DRAWS[i];
  if (before) {
    laid.forEach((_, i) => {
      const pc = pitchClass(before.notes[5 + i]);
      const at = classes.indexOf(pc);
      if (!(drawsAt(i)[0] < BACK_KEPT_ODDS) || at < 0 || held.has(pc)) return;
      laid[i] = { name: front[at], pc, passing: false, rubs: false };
      held.add(pc);
    });
  }
  return laid.map((kept, i) => {
    if (kept !== undefined) return kept;
    const left = groups.map((group) => group.filter((note) => !held.has(note.pc) && !(note.rubs && rubbed))).find((group) => group.length > 0)!;
    const note = left[Math.min(left.length - 1, Math.floor(drawsAt(i)[1] * left.length))];
    held.add(note.pc);
    rubbed ||= note.rubs;
    return note;
  });
}

/** The recipe's own order of the front slots: root, fifth, third (or fourth), the first colour, the second. */
const RECIPE_ORDER: readonly number[] = [0, 1, 2, 3, 4];

/**
 * Eight notes for `role` in `key` by its quality's recipe (docs/specs/CHORD_GRAMMAR.md §1.9): slots 0 to 2 the root,
 * the fifth and the third (the fourth for sus); slot 3 the first colour; slot 4 the second colour at two `colours`,
 * the third (or fourth) again at one. With `order` (a permutation of 0 to 4; slotOrder, plan Task 36a) the front's
 * five are laid in that order instead: slot i plays the recipe's slot `order[i]`, so `[1, 0, 2, 3, 4]` puts the fifth
 * first. Slots 5 to 7, the back slots, are for colour and passing tones (plan Tasks 38a and 38b, Crawford 2026-12-09),
 * on `back`, a keep and a pick draw a slot: each keeps the note it held in `before` on its keep draw where the chord has
 * it, and the rest are picked, the colours first, then the passing tones (scale notes off the chord, the key's on a
 * diatonic chord, Task 38c; at most one rubbing), then root, fifth and third (backSlots), no note twice. With no `back`, nothing is kept and each pick is its
 * group's first: `voiceChord('I', 'C', 2)` is C G E D A D A F, and at one colour C G E D E D F C. No order moves them:
 * they are read off the front's tones, not its slots. All five tones are spelt together by spellChord, so a chord's
 * spelling and name hold at either number of colours, and a back slot takes its tone's name. A passing tone is marked
 * false in `tones`, as a bridge tone is, so the chairs' ladder and the pitch step pass it by; every other slot is a
 * chord tone. `from` is the caller's (the walk names the move). Throws on a role the table lacks. Pure.
 */
export function voiceChord(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  before?: Pick<BuiltChord, 'notes'>,
  order: readonly number[] = RECIPE_ORDER,
  back: BackDraws = NO_DRAWS,
): Omit<BuiltChord, 'from'> {
  const voiced = frontOf(role, key, colours);
  const [five, six, seven] = backSlots(voiced, before, back);
  const [a, b, c, d, e] = order.map((slot) => voiced.front[slot]);
  return {
    role,
    name: voiced.name,
    notes: [a, b, c, d, e, five.name, six.name, seven.name],
    tones: [true, true, true, true, true, !five.passing, !six.passing, !seven.passing],
    order: [...order],
  };
}

/** The odds a chord's front is laid in another order than the recipe's (slotOrder; SLOT_ORDER_ODDS). */
export interface SlotOrderOdds {
  /** Root and fifth swapped. */
  rootFifth: number;
  /** Slots 2 to 4 in another order. */
  upper: number;
}

/** The five orders of slots 2 to 4 other than the recipe's own, in the order an even pick reads them. */
const UPPER_ORDERS: readonly (readonly number[])[] = [
  [2, 4, 3],
  [3, 2, 4],
  [3, 4, 2],
  [4, 2, 3],
  [4, 3, 2],
];

/**
 * The order `role` in `key` at `colours` lays its front slots in (voiceChord's `order`; plan Task 36a, Crawford
 * 2026-12-09), on `draws`, the pair its song draws for it. Root and fifth swap where the first is under
 * `odds.rootFifth`. Slots 2 to 4 take another order where the second is under `odds.upper`: of their five other
 * orders, the one that keeps the most of `before`'s notes in the slots that held them (slot for slot, by pitch class),
 * so a robot playing that slot plays the same note twice; the orders that keep as many are picked evenly on the same
 * draw, and with no `before` all five are. The recipe's own order is never the pick once the second draw falls under
 * the odds. Throws on a role the table lacks. Pure.
 */
export function slotOrder(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  draws: readonly [number, number],
  odds: SlotOrderOdds,
  before?: Pick<BuiltChord, 'notes'>,
): number[] {
  const [swap, upper] = draws;
  const head = swap < odds.rootFifth ? [1, 0] : [0, 1];
  if (!(upper < odds.upper)) return [...head, 2, 3, 4];
  const { classes } = frontOf(role, key, colours);
  const held = before ? before.notes.slice(2, 5).map(pitchClass) : [];
  const kept = (order: readonly number[]) => order.filter((slot, i) => classes[slot] === held[i]).length;
  const most = Math.max(...UPPER_ORDERS.map(kept));
  const best = UPPER_ORDERS.filter((order) => kept(order) === most);
  return [...head, ...best[Math.min(best.length - 1, Math.floor((upper / odds.upper) * best.length))]];
}

/** A degree as the bridge column writes it (spec §1.11): an optional `#` or `b`, then 1 to 7. */
const DEGREE = /^([#b]?)([1-7])$/;

/**
 * The note a bridge column's `degree` names in `key` (docs/specs/CHORD_GRAMMAR.md §1.11): `#4` is the key's fourth
 * raised. Its letter is the degree's, counted from the tonic's letter, and its accidental what the pitch needs, so `#4`
 * in C is F# and `#4` in D flat G. Where that spelling is not clean (a double accidental, or one of Cb Fb E# B#, as
 * spellChord holds), the key's side's plain name: `#5` in A is F, not E#. Throws on a degree it cannot read. Pure.
 */
export function bridgeNote(degree: string, key: KeyName): string {
  const read = DEGREE.exec(degree);
  if (!read) throw new Error(`bridgeNote: no degree ${degree}`);
  const step = Number(read[2]) - 1;
  const pc = mod12(pitchClass(key) + MAJOR_SCALE[step] + (read[1] === '#' ? 1 : read[1] === 'b' ? -1 : 0));
  const letter = LETTERS[(LETTERS.indexOf(key[0] as (typeof LETTERS)[number]) + step) % 7];
  const off = mod12(pc - LETTER_SEMITONES[letter] + 6) - 6;
  const name = letter + (off > 0 ? '#'.repeat(off) : 'b'.repeat(-off));
  if (isClean([name])) return name;
  return (SHARP_KEYS.includes(key) ? PLAIN_SHARPS : PLAIN_FLATS)[pc];
}

/**
 * The raises `chord` plays on the last two beats of its last bar when it moves to `next` (docs/specs/CHORD_GRAMMAR.md
 * §1.11; plan Task 38d, Crawford 2026-12-10), or none: the move `${chord.role}>${next}`, both roles of `key`, read in
 * `bridges` (the bridge column, BRIDGE_NOTES; a fixture table in a test), and only at the `mid` and `high` bands. Each
 * of the move's degrees, in the column's order, raises the note its plain degree names (the degree without its sign,
 * both spelt by bridgeNote in `key`: `#4` in C raises F to F#), where the chord plays that note, by pitch class: a
 * raise of a note the chord lacks would raise nothing, as every note a step sounds is one of the chord's. None left,
 * none. The chord's own notes and marks are not touched: no slot holds a bridge note. Pure.
 */
export function leavingOf(
  chord: Pick<BuiltChord, 'role' | 'notes'>,
  key: KeyName,
  next: string,
  band: DialBand,
  bridges: Readonly<Record<string, readonly string[]>> = BRIDGE_NOTES,
): BuiltChord['leaving'] {
  if (band === 'low') return undefined;
  // Read by value, so a move named like an object's own key (`constructor`) is none.
  const move = `${chord.role}>${next}`;
  const degrees = Object.hasOwn(bridges, move) ? bridges[move] : undefined;
  if (!degrees?.length) return undefined;
  const plays = new Set(chord.notes.map(pitchClass));
  const raises = degrees
    .map((degree) => ({ plain: bridgeNote(degree.replace(/^[#b]/, ''), key), bridge: bridgeNote(degree, key) }))
    .filter(({ plain }) => plays.has(pitchClass(plain)));
  return raises.length > 0 ? raises : undefined;
}

/** A note name and the octave it sounds in. */
export interface SteppedNote {
  note: string;
  octave: number;
}

/**
 * `note` at `octave` as it sounds under `raises` (docs/specs/CHORD_GRAMMAR.md §1.11; plan Task 38d): where its pitch
 * class is a raise's plain note's, that raise's bridge note, the octave carried where the raise crosses C (B4 raised to
 * C is C5; C4 lowered to B, B3); else the note as it is. The first raise of its pitch class wins. Pure.
 */
export function raisedNote(note: string, octave: number, raises: readonly BridgeRaise[]): SteppedNote {
  const pc = pitchClass(note);
  const raise = raises.find(({ plain }) => pitchClass(plain) === pc);
  if (!raise) return { note, octave };
  // The half step (or more) the raise moves, the short way round: +1 for a sharp, -1 for a flat.
  const shift = mod12(pitchClass(raise.bridge) - pc + 6) - 6;
  return { note: raise.bridge, octave: octave + Math.floor((pc + shift) / 12) };
}

/**
 * A neighbour in the palette (docs/specs/MELODY_JOURNEY.md §1.4, §1.7): from `palette[noteIndex]` at `octave`, move
 * `pitchStep` places through the palette's distinct pitch classes in rising order (C to B), the octave carried across
 * the top and the bottom. Each class keeps the first spelling the palette gives it. With `octaveRange`, a result
 * outside it takes the opposite step instead; if that leaves too, the event's own note.
 *
 * With `tones` (BuiltChord.tones; docs/specs/CHORD_GRAMMAR.md §1.9, plan Task 35) the classes are the chord tones'
 * only, as chordLadder's rungs are: a step never lands on a bridge tone. An event on a bridge tone (its class off them)
 * steps from the chord tone next to it in the step's direction, so one up is the chord tone above it; no step plays it.
 * With no mask, every slot counts. Pure.
 */
export function stepInPalette(
  palette: readonly string[],
  noteIndex: number,
  octave: number,
  pitchStep: number,
  octaveRange?: readonly [number, number],
  tones?: readonly boolean[],
): SteppedNote {
  const own = { note: palette[noteIndex], octave };
  if (pitchStep === 0) return own;
  const classes: { pc: number; name: string }[] = [];
  palette.forEach((name, slot) => {
    if (tones && !tones[slot]) return;
    const pc = pitchClass(name);
    if (!classes.some((c) => c.pc === pc)) classes.push({ pc, name });
  });
  classes.sort((a, b) => a.pc - b.pc);
  const ownClass = pitchClass(own.note);
  const at = classes.findIndex((c) => c.pc === ownClass);
  // Off the classes (a bridge tone): between the classes below it and the one above, so a step up of one is the
  // class above (the count below) and a step down of one the class below.
  const below = classes.filter((c) => c.pc < ownClass).length;
  const step = (places: number): SteppedNote => {
    const to = at >= 0 ? at + places : places > 0 ? below + places - 1 : below + places;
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
 * Four or five rungs on the recipe's chords. One octave and no wrap of its own: a chair walks it octave on octave
 * (companySeats' chairSlot). With `tones` (BuiltChord.tones; docs/specs/CHORD_GRAMMAR.md §1.9) the ladder is built from
 * chord tones only: a slot marked false, a bridge tone, is never a rung, and a class only a bridge tone holds is not
 * on it. With no mask, every slot counts. Pure.
 */
export function chordLadder(palette: readonly string[], tones?: readonly boolean[]): number[] {
  const firsts: { pc: number; slot: number }[] = [];
  palette.forEach((name, slot) => {
    if (tones && !tones[slot]) return;
    const pc = pitchClass(name);
    if (!firsts.some((rung) => rung.pc === pc)) firsts.push({ pc, slot });
  });
  return firsts.sort((a, b) => a.pc - b.pc).map((rung) => rung.slot);
}

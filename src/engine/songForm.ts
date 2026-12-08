// ========================================
// THE SONG FORM (docs/specs/SONG_FORM.md)
// ========================================
// A world plays songs built from sections. Pure: what a world plays is worked out from its key, the measure, and the
// tempo and companies handed in. No store, no clock, no Tone, no GSAP; the memos only save redrawing.
import alea from 'alea';
import {
  BAND_UNTIL_DIAL,
  BEATS_PER_MEASURE,
  DOUBLE_CHORUS_ODDS,
  ENDING_FADE_CHORDS,
  ENDING_ODDS,
  ENDING_THIN_CHORDS,
  ENDING_THIN_TO,
  GAP_BARS_MIN,
  GAP_SECONDS,
  HOLD_FAST_FROM_BPM,
  HOLD_SLOW_BELOW_BPM,
  INTRO_VARIANT_ODDS,
  LONG_PROGRESSION_OVER,
  OUTRO_VARIANT_ODDS,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
  SETLIST_MAX,
  SETLIST_MIN,
  WALK_CHORDS,
  WALK_REDRAWS_MAX,
} from '../constants';
import { CAST_ROWS, OPENER, SHAPES } from '../data/songTables';
import { KEYS, roleOf } from '../data/chordRoles';
import type { DrawnType, KeyName } from '../data/chordRoles';
import { CLASSIC } from '../data/bands/classic';
import { songBandsOf } from '../data/bands/resolveBands';
import type { SongBands } from '../data/bands/bandKeys';
import { placeName, sectionMapsOf } from './songMap';
import { borrowGroups, endingGroups, layGroups } from './sectionGroups';
import { breathOf, concrete, connectorOf, connectorTypeOf, keyMove, labelOf, parseWritten, stoneChord, walkOf } from './chordWalk';
import type { Robot } from '../types/Robot';
import type {
  BuiltChord,
  CastRole,
  LaidSection,
  SectionType,
  Song,
  SongEnding,
  SongPin,
  SongSection,
  SongShape,
  SongState,
  Written,
} from '../types/song';

/** What the form reads of the world each measure (§4): the tempo, the key its setlist is drawn from, and the theme's
 *  song bands its maps are drawn in (docs/specs/HOW_BUSY.md §1.3). */
export interface SongEnv {
  bpm: number;
  /** worldKeyOf(coordinates): the key the setlist is drawn from. */
  worldKey: string;
  /** The loaded theme's three song bands (loadingContext.ts's currentSongBands), handed in by a caller that lays a
   *  section for the world. Absent reads as Classic's, which is what the loading context holds until a world installs
   *  its theme. */
  bands?: SongBands;
  /** The developer's `?pin=` (docs/specs/THE_CATALOGUE.md §1.6), handed in by a caller that lays a section, as the
   *  bands are. Absent or null, the world's own songs. */
  pin?: SongPin | null;
}

/** Classic's song bands: what an env with none lays its maps in. */
const CLASSIC_SONG_BANDS = songBandsOf(CLASSIC);

/** What the cast reads of a robot, in roster order (§1.7): its id and its company, nothing else. */
export type CastRobot = Pick<Robot, 'id' | 'companyId'>;

/** The four groups a song casts from, each a list of robot ids in roster order (§1.7). */
export type CastGroups = Record<CastRole, string[]>;

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Bars one chord lasts at `bpm` (§1.4): 1 under HOLD_SLOW_BELOW_BPM, 4 from HOLD_FAST_FROM_BPM, 2 between. */
export function holdFor(bpm: number): 1 | 2 | 4 {
  if (bpm < HOLD_SLOW_BELOW_BPM) return 1;
  return bpm < HOLD_FAST_FROM_BPM ? 2 : 4;
}

/**
 * The pass counts a section of `type` may draw on a progression of `chordCount` chords (§1.4's passes table). A verse
 * and a chorus draw from PASSES_LONG on a progression of more than LONG_PROGRESSION_OVER chords and PASSES_SHORT on a
 * shorter one; a bridge and an intro have one count each; an outro and the four small sections play once. A new list
 * each call.
 */
export function passChoices(type: SectionType, chordCount: number): number[] {
  switch (type) {
    case 'verse':
    case 'chorus':
      return chordCount > LONG_PROGRESSION_OVER ? [...PASSES_LONG] : [...PASSES_SHORT];
    case 'bridge':
      return [PASSES_BRIDGE];
    case 'intro':
      return [PASSES_INTRO];
    case 'outro':
    case 'verseIntro':
    case 'verseOutro':
    case 'chorusIntro':
    case 'chorusOutro':
      return [1];
  }
}

/** The ending chorus's passes on a progression of `chordCount` chords (docs/specs/THE_CATALOGUE.md §1.10): its target
 *  in chords (ENDING_THIN_CHORDS thinning, ENDING_FADE_CHORDS fading) over the chords, rounded, at least two. So the
 *  ending runs about as long whatever its progression's length. */
export function endingPasses(kind: 'thin' | 'fade', chordCount: number): number {
  const target = kind === 'thin' ? ENDING_THIN_CHORDS : ENDING_FADE_CHORDS;
  return Math.max(2, Math.round(target / chordCount));
}

/** A section's bars (§1.4): its progression's chords times its hold times its passes. */
export function sectionBars(chordCount: number, hold: number, passes: number): number {
  return chordCount * hold * passes;
}

/** The break's bars at `bpm` (docs/specs/THE_CATALOGUE.md §1.7): GAP_SECONDS in whole bars, rounded, at least
 *  GAP_BARS_MIN. The same after every song. */
export function gapBars(bpm: number): number {
  return Math.max(GAP_BARS_MIN, Math.round((GAP_SECONDS * bpm) / (60 * BEATS_PER_MEASURE)));
}

// ========================================
// DRAWS
// ========================================

/** The nine section types, in the order the tables list them. */
const SECTION_TYPES: readonly SectionType[] = [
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

/** The four types connectorTypeOf names (CHORD_GRAMMAR §1.7): no shape plays one; the joins lay them, and a pin forces
 *  them (§1.13). */
const CONNECTOR_TYPES: readonly SectionType[] = ['verseIntro', 'verseOutro', 'chorusIntro', 'chorusOutro'];

/** No connector forced: a song with no connector type pinned. */
const NONE_FORCED: ReadonlyMap<SectionType, Written> = new Map();

/** An even pick from `list` on a draw from 0 to 1. */
const pick = <T>(list: readonly T[], draw: number): T => list[Math.min(list.length - 1, Math.floor(draw * list.length))];

/** A whole number from `min` to `max`, evenly, on a draw from 0 to 1. */
const wholeBetween = (min: number, max: number, draw: number): number =>
  Math.min(max, min + Math.floor(draw * (max - min + 1)));

/** `list` shuffled on `rand`, one draw a place from the last to the second: the shuffle the setlist deals with. */
function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const order = [...list];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = wholeBetween(0, i, rand());
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// ========================================
// THE WALKS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7, §1.8)
// ========================================

/** What a song's walks give a section type (CHORD_GRAMMAR §1.5, §1.8): its written progression, and for the intro
 *  and the outro whether it is the variant of another section's, and an outro that could not be ended. */
interface WalkedType {
  written: Written;
  variant?: 'chorus' | 'before';
  unended?: true;
  /** walkOf found no walk and gave `I IV V I` (CHORD_GRAMMAR §1.5, step 4): the sweep marks it (§1.15). */
  fallback?: true;
}

/** The roles an outro's last role is swapped for, in order (CHORD_GRAMMAR §1.8). */
const OUTRO_ENDS: readonly string[] = ['I', 'vi7', 'IV', 'Isus'];

/** A whole number of chords for a walk of `type` on one draw (CHORD_GRAMMAR §1.5, WALK_CHORDS). */
const chordCount = (type: DrawnType, draw: number): number =>
  wholeBetween(WALK_CHORDS[type][0], WALK_CHORDS[type][1], draw);

/** `written` without walkOf's fallback mark: a key and roles, nothing else, so it is compared and copied as one. */
const plain = (written: Written): Written => ({ key: written.key, roles: [...written.roles] });

/** The roles of `written` as one string: what "verse, chorus and bridge differ" compares, key ignored (§1.5, Q9). */
const rolesOf = (written: Written): string => written.roles.join(' ');

/**
 * A drawn type's walk in `key` on `rand` (CHORD_GRAMMAR §1.5): its chord count, then its walk, a cycle when every
 * pass count the type may draw on that many chords is more than one; drawn again on the same stream, count and walk,
 * while its roles string is one of `others`, up to WALK_REDRAWS_MAX times (then kept). Marked `fallback` where the walk
 * kept is walkOf's fallback.
 */
function walkFor(type: DrawnType, key: KeyName, rand: () => number, others: readonly string[]): WalkedType {
  let walked: (Written & { fallback?: true }) | undefined;
  for (let tries = 0; tries <= WALK_REDRAWS_MAX && (!walked || others.includes(rolesOf(walked))); tries += 1) {
    const count = chordCount(type, rand());
    const cycle = passChoices(type, count).some((passes) => passes > 1);
    walked = walkOf(type, key, BAND_UNTIL_DIAL, count, cycle, rand);
  }
  return { written: plain(walked!), ...(walked!.fallback ? { fallback: true as const } : {}) };
}

/**
 * `written` with its last role ended (CHORD_GRAMMAR §1.8): kept when it already ends; else swapped for the first of
 * `I`, `vi7`, `IV` and `Isus` the role before it can move to; else left, marked unended.
 */
function endedOf(written: Written): { written: Written; unended?: true } {
  const roles = [...written.roles];
  const last = roles[roles.length - 1];
  if (roleOf(last)?.ends) return { written: { key: written.key, roles } };
  const before = roleOf(roles[roles.length - 2] ?? '');
  const swap = OUTRO_ENDS.find((name) => before?.next.includes(name));
  if (!swap) return { written: { key: written.key, roles }, unended: true };
  roles[roles.length - 1] = swap;
  return { written: { key: written.key, roles } };
}

/** The section type next to the first `type` in `shape`, `step` places on: the intro's next, the outro's before. */
const besideIn = (shape: SongShape, type: SectionType, step: 1 | -1): SectionType | undefined => {
  const at = shape.sections.indexOf(type);
  return at < 0 ? undefined : shape.sections[at + step];
};

/**
 * The written progression of every type a song plays at `place`, in the walk's order whatever the shape's
 * (CHORD_GRAMMAR §1.7), each type on its own stream `${worldKey}:song:${placeName(place)}:walk:${type}`, so a redraw of
 * one moves nothing else and a song keeps them each time it comes round:
 * - the verse: its key an even pick of the twelve, then its walk;
 * - the chorus: its key moved from the verse's (keyMove), then its walk, differing from the verse's by roles;
 * - the bridge: its key moved from the chorus's, then its walk, differing from both;
 * - the intro: on a draw under INTRO_VARIANT_ODDS the chorus's, else a walk of its own in the key of the section
 *   after it in the shape (the chorus's in a shape where none follows);
 * - the outro: on a draw under OUTRO_VARIANT_ODDS the written progression of the section before it in the shape (the
 *   chorus's where none comes before), ended (endedOf); else a walk of its own in that section's key, drawn again
 *   until its last role ends, up to WALK_REDRAWS_MAX, then ended.
 * The band is BAND_UNTIL_DIAL everywhere. The verse, chorus and bridge are walked whatever the shape holds.
 */
function walksFor(worldKey: string, place: number, shape: SongShape): Map<SectionType, WalkedType> {
  const streamOf = (type: SectionType) => alea(`${worldKey}:song:${placeName(place)}:walk:${type}`);
  const walked = new Map<SectionType, WalkedType>();

  const verseRand = streamOf('verse');
  const verse = walkFor('verse', pick(KEYS, verseRand()), verseRand, []);
  const chorusRand = streamOf('chorus');
  const chorus = walkFor('chorus', keyMove(verse.written.key, BAND_UNTIL_DIAL, chorusRand), chorusRand, [rolesOf(verse.written)]);
  const bridgeRand = streamOf('bridge');
  const bridge = walkFor('bridge', keyMove(chorus.written.key, BAND_UNTIL_DIAL, bridgeRand), bridgeRand, [
    rolesOf(verse.written),
    rolesOf(chorus.written),
  ]);
  walked.set('verse', verse).set('chorus', chorus).set('bridge', bridge);

  const introRand = streamOf('intro');
  if (introRand() < INTRO_VARIANT_ODDS) {
    walked.set('intro', { written: plain(chorus.written), variant: 'chorus' });
  } else {
    const after = walked.get(besideIn(shape, 'intro', 1) ?? 'chorus')?.written ?? chorus.written;
    walked.set('intro', walkFor('intro', after.key, introRand, []));
  }

  const outroRand = streamOf('outro');
  const before = walked.get(besideIn(shape, 'outro', -1) ?? 'chorus')?.written ?? chorus.written;
  if (outroRand() < OUTRO_VARIANT_ODDS) {
    walked.set('outro', { ...endedOf(before), variant: 'before' });
  } else {
    let own = walkFor('outro', before.key, outroRand, []);
    for (let redraws = 0; redraws < WALK_REDRAWS_MAX && !roleOf(own.written.roles[own.written.roles.length - 1])?.ends; redraws += 1) {
      own = walkFor('outro', before.key, outroRand, []);
    }
    walked.set('outro', { ...endedOf(own.written), ...(own.fallback ? { fallback: true as const } : {}) });
  }
  return walked;
}

/** The chords of `written` (CHORD_GRAMMAR §1.9): each role built in its key on the walk slice's stepping stone, led
 *  from the role before it, the first from the last. */
function chordsOf(written: Written): BuiltChord[] {
  const { key, roles } = written;
  return roles.map((role, i) => stoneChord(role, key, { role: roles[(i + roles.length - 1) % roles.length] }));
}

/** Where a song is drawn: its world's key and its place in the setlist (0 the opener), which its joins' streams are
 *  keyed on (CHORD_GRAMMAR §1.7). */
interface SongWhere {
  worldKey: string;
  place: number;
}

/**
 * The connector at the join from `a` to `b` in the song at `where` (CHORD_GRAMMAR §1.7), or none. None where
 * connectorTypeOf names no type (two choruses in a row are one section's loop). Where the pin forces that type
 * (§1.13), its typed written progression, every role read in the typed key, `connector: 'pinned'`, whatever the rule
 * would have written or left direct. Else connectorOf from `a`'s last chord in its key to `b`'s first in its, on the
 * join's stream `${worldKey}:song:${placeName}:join:${fromType}-${toType}` (so a join that recurs in a song lays the
 * same connector), and at a direct join breathOf on the same stream; the band is BAND_UNTIL_DIAL. A connector plays
 * once, its chords built on the stepping stone, the first led from `a`'s last, each role in the key its reading is in.
 */
function joinBetween(where: SongWhere, a: SongSection, b: SongSection, forced: ReadonlyMap<SectionType, Written>): SongSection | undefined {
  const type = connectorTypeOf(a.type, b.type);
  if (!type) return undefined;
  const typed = forced.get(type);
  if (typed) {
    const chords: BuiltChord[] = [];
    typed.roles.forEach((role, i) => chords.push(stoneChord(role, typed.key, chords[i - 1] ?? a.chords[a.chords.length - 1])));
    return { type, written: { key: typed.key, roles: [...typed.roles] }, chords, connector: 'pinned', passes: 1 };
  }
  const rand = alea(`${where.worldKey}:song:${placeName(where.place)}:join:${a.type}-${b.type}`);
  const from = a.written.key;
  const to = b.written.key;
  const leaving = concrete(a.written.roles[a.written.roles.length - 1], from);
  const arriving = concrete(b.written.roles[0], to);
  const found =
    connectorOf(leaving, from, arriving, to, BAND_UNTIL_DIAL, rand, b.written.roles.slice(-2)) ??
    breathOf(arriving, to, BAND_UNTIL_DIAL, rand);
  if (!found) return undefined;
  const { written, why, switchAt } = found;
  const chords: BuiltChord[] = [];
  written.roles.forEach((role, i) => {
    const key = switchAt !== undefined && i < switchAt ? from : to;
    chords.push(stoneChord(role, key, chords[i - 1] ?? a.chords[a.chords.length - 1]));
  });
  return {
    type,
    written: { key: written.key, roles: [...written.roles] },
    chords,
    connector: why,
    passes: 1,
    ...(switchAt !== undefined ? { switched: { from, at: switchAt } } : {}),
  };
}

/** `sections` with each join's connector laid between its two sections (joinBetween), `forced` the pin's. */
const joined = (where: SongWhere, sections: readonly SongSection[], forced: ReadonlyMap<SectionType, Written>): SongSection[] =>
  sections.flatMap((section, i) => {
    const next = sections[i + 1];
    const connector = next ? joinBetween(where, section, next, forced) : undefined;
    return connector ? [section, connector] : [section];
  });

/** A section of `type` playing `walked` for `passes` (CHORD_GRAMMAR §1.3, §1.9): its written progression, its chords,
 *  its passes and the intro's or outro's marks. */
function sectionOf(type: SectionType, walked: WalkedType, passes: number): SongSection {
  return {
    type,
    written: walked.written,
    chords: chordsOf(walked.written),
    passes,
    ...(walked.variant ? { variant: walked.variant } : {}),
    ...(walked.unended ? { unended: true as const } : {}),
    ...(walked.fallback ? { fallback: true as const } : {}),
  };
}

// ========================================
// THE SETLIST (§1.6)
// ========================================

/**
 * One song of `shape` from `rand` (§1.6), on the written progressions its place's walks give it (CHORD_GRAMMAR §1.5).
 * A fixed number of draws for a shape, whatever they are used for: one for the chorus's passes, one a section of the
 * shape for its passes (a verse reads its own, so each verse draws; the rest have one choice), one for its ending and
 * one for its doubled chorus (THE_CATALOGUE §1.8). Song 0, the `opener`, takes both and ends plainly, never doubling.
 */
function drawSong(
  rand: () => number,
  shape: SongShape,
  walked: ReadonlyMap<SectionType, WalkedType>,
  opener: boolean,
  where: SongWhere,
): Drawn {
  const chorus = rand();
  const sections = shape.sections.map(() => rand());
  const draws: SongDraws = { chorus, sections, ending: rand(), doubled: rand(), opener };
  return { shape, walked, draws, where, song: songFrom(shape, walked, draws, where) };
}

/** A song's own draws as its stream settled, after any redraw: what its passes, its ending and its doubled chorus are
 *  picked by, and whether it is song 0, which always ends plainly and never doubles (THE_CATALOGUE §1.8). */
interface SongDraws {
  chorus: number;
  sections: readonly number[];
  ending: number;
  doubled: number;
  opener: boolean;
}

/** A song as its place drew it (THE_CATALOGUE §1.6): its shape, its walks, its draws, and the song they make. A pinned
 *  song is the same shape and draws with its pinned types' written progressions in place of their walks. */
interface Drawn {
  shape: SongShape;
  walked: ReadonlyMap<SectionType, WalkedType>;
  draws: SongDraws;
  where: SongWhere;
  song: Song;
}

/** What a pin lays over a song's roll (THE_CATALOGUE §1.6): an ending the form knows, and a double. */
interface PinnedRoll {
  ending?: SongEnding;
  doubled?: true;
}

/** The three endings the form knows (THE_CATALOGUE §1.8). */
const ENDINGS: readonly SongEnding[] = ['outro', 'thin', 'fade'];

/** The ending `name` is, or none: one of the three, read by value. */
const endingOf = (name: string | undefined): SongEnding | undefined => ENDINGS.find((ending) => ending === name);

/** What `pin` lays over every song's roll (THE_CATALOGUE §1.6): its ending when the form knows it, and its double. */
function pinnedRoll(pin: SongPin | null | undefined): PinnedRoll {
  const ending = endingOf(pin?.ending);
  return { ...(ending ? { ending } : {}), ...(pin?.doubled ? { doubled: true as const } : {}) };
}

/** A song's ending on a draw from 0 to 1 (THE_CATALOGUE §1.8): the plain outro, the thinning fade or the master fade, on
 *  ENDING_ODDS laid end to end. */
function endingOn(draw: number): SongEnding {
  const [outro, thin] = ENDING_ODDS;
  if (draw < outro) return 'outro';
  return draw < outro + thin ? 'thin' : 'fade';
}

/**
 * The song `shape` makes on `walked` and `draws`: each section its type's written progression and chords, its passes
 * picked from the choices on that many chords by its draw (every chorus by the one chorus draw), and its ending by
 * the ending's draw, plain for the opener. Under a thinning or a master fade the shape's last section, its outro, is
 * the ending chorus (THE_CATALOGUE §1.10): a chorus on the song's chorus, marked with its kind, its passes from
 * endingPasses. A shape with no chorus has none to end on, and ends plainly (no shipped shape lacks one).
 *
 * The song's last chorus plays twice its passes, marked doubled (THE_CATALOGUE §1.9), when the doubled chorus's draw
 * is under DOUBLE_CHORUS_ODDS, the song is not the opener, it ends plainly and its shape has two choruses or more.
 *
 * A pin's `over` goes over the roll, rules and all (THE_CATALOGUE §1.6): its ending is every song's, the opener's
 * included, and its double doubles the last of a song's own choruses (not the ending chorus) wherever it has two,
 * whatever its ending.
 *
 * Last, each join's connector is laid in between its two sections (CHORD_GRAMMAR §1.7, joinBetween), the ending
 * chorus's and the doubled chorus's joins read as any other, a connector type the pin forces in `forced` (§1.13).
 */
function songFrom(
  shape: SongShape,
  walked: ReadonlyMap<SectionType, WalkedType>,
  draws: SongDraws,
  where: SongWhere,
  over: PinnedRoll = {},
  forced: ReadonlyMap<SectionType, Written> = NONE_FORCED,
): Song {
  const chorus = shape.sections.includes('chorus') ? walked.get('chorus') : undefined;
  const rolled = draws.opener ? 'outro' : endingOn(draws.ending);
  const ending = chorus ? (over.ending ?? rolled) : 'outro';
  const sections: SongSection[] = shape.sections.map((type, i) => {
    const own = walked.get(type)!;
    const choices = passChoices(type, own.written.roles.length);
    return sectionOf(type, own, pick(choices, type === 'chorus' ? draws.chorus : draws.sections[i]));
  });
  if (ending !== 'outro' && chorus) {
    const passes = endingPasses(ending, chorus.written.roles.length);
    sections[sections.length - 1] = { ...sectionOf('chorus', chorus, passes), ending };
  }
  const choruses = sections.flatMap((s, i) => (s.type === 'chorus' && !s.ending ? [i] : []));
  const rolledDouble = !draws.opener && ending === 'outro' && draws.doubled < DOUBLE_CHORUS_ODDS;
  if (choruses.length >= 2 && (over.doubled ?? rolledDouble)) {
    const last = choruses[choruses.length - 1];
    sections[last] = { ...sections[last], passes: 2 * sections[last].passes, doubled: true };
  }
  return { shapeId: shape.id, sections: joined(where, sections, forced), ending };
}

/** Whether two songs are alike (CHORD_GRAMMAR §1.12): their shape, ending, and every section's label and passes. */
function sameSong(a: Song, b: Song): boolean {
  return (
    a.shapeId === b.shapeId &&
    a.ending === b.ending &&
    a.sections.length === b.sections.length &&
    a.sections.every((s, i) => {
      const t = b.sections[i];
      return labelOf(s.type, s.written) === labelOf(t.type, t.written) && s.passes === t.passes;
    })
  );
}

/** A world's opener and setlist, drawn whole on the first read of its key. */
interface Setlist {
  opener: Drawn;
  slots: Drawn[];
  /** Song 0 in another shape, for a pinned world (THE_CATALOGUE §1.6), by the shape's id: drawn on first asking. */
  openerAs: Map<string, Drawn>;
}

const setlistsByKey = new Map<string, Setlist>();

/** Redraws a slot may make before the setlist gives up (§1.6). With keyed walks a slot almost never matches an earlier
 *  song (CHORD_GRAMMAR §1.12), so reaching this means the tables allow too few songs of a shape to fill a setlist. */
const SLOT_REDRAWS_MAX = 100;

/**
 * The opener and the setlist of `worldKey` (§1.6). The setlist's stream draws its size, then the shapes' order, dealt
 * round so every shape is in before one repeats, and stops; one stream a slot, and the opener's. The opener is place 0
 * and slot i place i + 1, each with its place's walks (walksFor). A slot that comes out alike to an earlier one draws
 * again from its own stream, keeping its walks, up to SLOT_REDRAWS_MAX times; past that the tables are at fault, and it
 * throws. Memoised per key.
 */
function setlistOf(worldKey: string): Setlist {
  const memo = setlistsByKey.get(worldKey);
  if (memo) return memo;

  const rand = alea(`${worldKey}:song:setlist`);
  const size = wholeBetween(SETLIST_MIN, SETLIST_MAX, rand());
  const order = shuffled(SHAPES, rand);

  const slots: Drawn[] = [];
  for (let i = 0; i < size; i += 1) {
    const slotRand = alea(`${worldKey}:song:slot:${i}`);
    const shape = order[i % order.length];
    const walked = walksFor(worldKey, i + 1, shape);
    const where = { worldKey, place: i + 1 };
    let song = drawSong(slotRand, shape, walked, false, where);
    for (let redraws = 0; slots.some((earlier) => sameSong(earlier.song, song.song)); redraws += 1) {
      if (redraws === SLOT_REDRAWS_MAX) {
        throw new Error(`songForm: slot ${i} of ${worldKey} matched an earlier song ${SLOT_REDRAWS_MAX} times; the tables allow too few ${shape.id} songs`);
      }
      song = drawSong(slotRand, shape, walked, false, where);
    }
    slots.push(song);
  }
  const opener = drawSong(alea(`${worldKey}:song:opener`), OPENER, walksFor(worldKey, 0, OPENER), true, { worldKey, place: 0 });
  const setlist = { opener, slots, openerAs: new Map<string, Drawn>() };
  setlistsByKey.set(worldKey, setlist);
  return setlist;
}

/**
 * Song `songIndex` of the world `worldKey` (§1.6): its shape, each section's written progression and chords
 * (CHORD_GRAMMAR §1.3), each section's passes. Song 0 is the opener; songs 1 and on take the setlist's 3 or 4 slots
 * in turn, round and round. The same key gives the same songs whichever is asked first.
 *
 * With `pin` (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13), every section of a pinned type plays the pinned written
 * progression, its chords built from it, its passes picked by the song's own draw from the choices on that many
 * chords; the walks are still drawn, so nothing else of the song moves. A pinned connector type is forced at every
 * join of its kind (joinBetween); the other joins are written round the pinned sections by the rule. A typed move the
 * table lacks is played. A part the form cannot read is ignored (pinFaults names it, and every such move). Song 0
 * takes the shape firstShapeFor gives, drawn from the opener's own stream for that shape on place 0's walks, so a
 * pinned type the opener lacks is heard first. The world's memo stays unpinned: a pinned song is worked out from it
 * once a place and pin, and kept in pinnedMemo. A copy either way, so the memos stay as drawn.
 */
export function songOf(worldKey: string, songIndex: number, pin?: SongPin | null): Song {
  const setlist = setlistOf(worldKey);
  const slot = songIndex < 1 ? -1 : (songIndex - 1) % setlist.slots.length;
  const memoKey = pin ? `${worldKey}|${slot}|${JSON.stringify(pin)}` : undefined;
  let song = memoKey === undefined ? undefined : pinnedMemo.get(memoKey);
  if (!song) {
    song = songAt(worldKey, setlist, slot, pin);
    if (memoKey !== undefined) {
      if (pinnedMemo.size >= PINNED_MEMO_MAX) pinnedMemo.clear();
      pinnedMemo.set(memoKey, song);
    }
  }
  return { ...song, sections: song.sections.map((s) => ({ ...s })) };
}

/** Pinned songs as worked out (CHORD_GRAMMAR §1.13), by world, place and the pin's JSON: chordAt reads songOf a step
 *  and the HUD's song and chord lines a frame, and working a pinned song out costs about 100 unpinned reads. Emptied
 *  when it reaches PINNED_MEMO_MAX, so it stays small. Dev only: without a `?pin=` nothing goes in. */
const pinnedMemo = new Map<string, Song>();
const PINNED_MEMO_MAX = 256;

/** The song at `slot` of `setlist` (-1 the opener) with `pin` laid over it, as songOf says; the memo's own when the
 *  pin lays nothing. */
function songAt(worldKey: string, setlist: Setlist, slot: number, pin: SongPin | null | undefined): Song {
  const pinned = pinnedWritten(pin);
  const over = pinnedRoll(pin);
  const drawn = slot < 0 ? openerIn(worldKey, setlist, firstShapeFor(openingOrder(pin))) : setlist.slots[slot];
  if (pinned.size === 0 && !over.ending && !over.doubled) return drawn.song;
  const walked = new Map(drawn.walked);
  const forced = new Map<SectionType, Written>();
  for (const [type, written] of pinned) {
    if (CONNECTOR_TYPES.includes(type)) forced.set(type, written);
    else walked.set(type, { written });
  }
  return songFrom(drawn.shape, walked, drawn.draws, drawn.where, over, forced);
}

/** The section type `name` is, or none: one of the nine, read by value, so an object key such as `constructor` is
 *  not one. */
const sectionTypeOf = (name: string): SectionType | undefined => SECTION_TYPES.find((type) => type === name);

/**
 * The shape a pinned world's song 0 takes (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13): of the opener and the three
 * shapes, in the tables' order, the first that holds every one of `types`; failing that, the first that holds the
 * first of them, the type the world opens on. With none, the opener. A shape holds a drawn type in its sections, and a
 * connector type at a join of its kind (connectorTypeOf of two sections in a row).
 */
function firstShapeFor(types: readonly SectionType[]): SongShape {
  const shapes = [OPENER, ...SHAPES];
  const holds = (shape: SongShape, type: SectionType) =>
    CONNECTOR_TYPES.includes(type)
      ? shape.sections.some((from, i) => i + 1 < shape.sections.length && connectorTypeOf(from, shape.sections[i + 1]) === type)
      : shape.sections.includes(type);
  return (
    shapes.find((shape) => types.every((type) => holds(shape, type))) ??
    shapes.find((shape) => holds(shape, types[0])) ??
    OPENER
  );
}

/** Song 0 of `worldKey` in `shape`: the opener as drawn, or for another shape the opener's own stream drawn for it on
 *  place 0's walks in that shape (THE_CATALOGUE §1.6), kept on the setlist once drawn. */
function openerIn(worldKey: string, setlist: Setlist, shape: SongShape): Drawn {
  if (shape === OPENER) return setlist.opener;
  let drawn = setlist.openerAs.get(shape.id);
  if (!drawn) {
    drawn = drawSong(alea(`${worldKey}:song:opener`), shape, walksFor(worldKey, 0, shape), true, { worldKey, place: 0 });
    setlist.openerAs.set(shape.id, drawn);
  }
  return drawn;
}

/** The pinned types of openingParts, in its order: the types song 0's shape is chosen for. */
function openingOrder(pin: SongPin | null | undefined): SectionType[] {
  return openingParts(pin).filter((part): part is SectionType => part !== 'end' && part !== 'double');
}

/** A part of a pin a world can open on (THE_CATALOGUE §1.6): a pinned type, its ending, or its double. */
type OpeningPart = SectionType | 'end' | 'double';

/** The parts a world tries to open on, in turn (THE_CATALOGUE §1.6): the pin's first part, then its pinned types, then
 *  its ending, then its double, each only when the form reads it. None without a pin. */
function openingParts(pin: SongPin | null | undefined): OpeningPart[] {
  const over = pinnedRoll(pin);
  const parts: OpeningPart[] = [...pinnedWritten(pin).keys(), ...(over.ending ? ['end' as const] : []), ...(over.doubled ? ['double' as const] : [])];
  const first = parts.find((part) => part === pin?.opensOn);
  return first ? [first, ...parts.filter((part) => part !== first)] : parts;
}

/** Where in `sections` the part opens (THE_CATALOGUE §1.6): a type on its first section (a pinned connector type on
 *  the first connector it forces, CHORD_GRAMMAR §1.13), `end` on the section before the last, `double` on the doubled
 *  chorus; -1 where the song has none. */
function openingAt(part: OpeningPart, sections: readonly SongSection[]): number {
  if (part === 'end') return sections.length - 2;
  if (part === 'double') return sections.findIndex((section) => section.doubled);
  return sections.findIndex((section) => section.type === part);
}

/** The written progressions a pin names that the form can read, by type, in the order the pin names them
 *  (CHORD_GRAMMAR §1.13): a section type, then a key and roles (`verse:A:I-ii7-V-I`). */
function pinnedWritten(pin: SongPin | null | undefined): Map<SectionType, Written> {
  const pinned = new Map<SectionType, Written>();
  for (const [name, rest] of Object.entries(pin?.progressions ?? {})) {
    const type = sectionTypeOf(name);
    const written = parseWritten(rest);
    if (type && written) pinned.set(type, written);
  }
  return pinned;
}

/**
 * What the form ignores of `pin` (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13), as plain sentences, one a part: a section
 * type that is not one of the nine, a rest that is not a key and roles the table knows, and an ending that is none of
 * outro, thin and fade. And what it plays that the table lacks, one a move: each typed move from a role to the next
 * that the first's `next` does not list (`pin: verse plays I → bIII, a move the table lacks`), and, for a type that
 * plays its progression more than once (passChoices), the move from its last role back to its first
 * (`pin: verse comes round I → I, a move the table lacks`; Gate R2). Pure; the start hands each to devWarn, once a
 * world.
 */
export function pinFaults(pin: SongPin | null | undefined): string[] {
  const faults: string[] = [];
  for (const [name, rest] of Object.entries(pin?.progressions ?? {})) {
    const written = parseWritten(rest);
    if (!sectionTypeOf(name)) faults.push(`pin: "${name}" is not a section type; "${name}:${rest}" is ignored`);
    else if (!written) faults.push(`pin: "${rest}" is not a key and roles; "${name}:${rest}" is ignored`);
    else {
      written.roles.slice(1).forEach((to, i) => {
        const from = written.roles[i];
        if (!roleOf(from)!.next.includes(to)) faults.push(`pin: ${name} plays ${from} → ${to}, a move the table lacks`);
      });
      const [first, last] = [written.roles[0], written.roles[written.roles.length - 1]];
      const comesRound = passChoices(sectionTypeOf(name)!, written.roles.length).some((passes) => passes > 1);
      if (comesRound && !roleOf(last)!.next.includes(first)) faults.push(`pin: ${name} comes round ${last} → ${first}, a move the table lacks`);
    }
  }
  if (pin?.ending !== undefined && !endingOf(pin.ending)) {
    faults.push(`pin: "${pin.ending}" is not an ending (outro, thin or fade); "end:${pin.ending}" is ignored`);
  }
  return faults;
}

/** How many songs the setlist of `worldKey` holds (§1.6): 3 or 4, the opener not among them. */
export function setlistSize(worldKey: string): number {
  return setlistOf(worldKey).slots.length;
}

/**
 * Song `songIndex`'s place in the setlist of `worldKey` (docs/specs/HOW_BUSY.md §1.3, A2): 0 for the opener, and 1 and
 * on for the slot it plays, `1 + (songIndex − 1) % slots`. A song keeps its place when it comes round again, so the
 * streams keyed on it (its map, its type rolls, its groups' paths) give it the same answers each time.
 */
export function songPlace(worldKey: string, songIndex: number): number {
  return songIndex < 1 ? 0 : 1 + ((songIndex - 1) % setlistSize(worldKey));
}

// ========================================
// THE CAST (§1.7)
// ========================================

/** Every `step`th robot of `robots` from place `from`. */
const everyNth = (robots: readonly string[], step: number, from: number) => robots.filter((_, i) => i % step === from);

/**
 * The four groups of song `songIndex` from the roster (§1.7's second table), each in roster order. The companies are
 * listed by their first robot and turned `songIndex` places, so each takes the chorus in its turn:
 * - four or more: the first, the second and the third take the chorus, the verse and the bridge; the fourth is
 *   elsewhere with the freelancers; a fifth joins the verse, a sixth the bridge, and so on, turn about;
 * - three: the same, and the freelancers are elsewhere;
 * - two: the first the chorus, the other the verse, the freelancers the bridge and elsewhere;
 * - one, with freelancers: the company the chorus, every second freelancer from the first the verse, the others the
 *   bridge and elsewhere;
 * - none, or one that holds every robot: every third robot from the second, the first and the third; the bridge group
 *   is elsewhere too.
 * A group with nobody in it takes the verse group's robots, so no section is left empty. Reads a robot's id and
 * company only.
 */
export function castGroups(roster: readonly CastRobot[], songIndex: number): CastGroups {
  const robotIds: string[] = [];
  const freelancers: string[] = [];
  const members = new Map<string, string[]>();
  for (const robot of roster) {
    const id = robot.id;
    const companyId = robot.companyId;
    robotIds.push(id);
    if (!companyId) freelancers.push(id);
    else members.set(companyId, [...(members.get(companyId) ?? []), id]);
  }
  const companies = [...members.values()];

  let groups: CastGroups;
  if (companies.length === 0 || (companies.length === 1 && freelancers.length === 0)) {
    const bridge = everyNth(robotIds, 3, 2);
    groups = { chorus: everyNth(robotIds, 3, 1), verse: everyNth(robotIds, 3, 0), bridge, elsewhere: bridge };
  } else if (companies.length === 1) {
    const bridge = everyNth(freelancers, 2, 1);
    groups = { chorus: companies[0], verse: everyNth(freelancers, 2, 0), bridge, elsewhere: bridge };
  } else {
    const turn = songIndex % companies.length;
    const order = [...companies.slice(turn), ...companies.slice(0, turn)];
    if (order.length === 2) {
      groups = { chorus: order[0], verse: order[1], bridge: freelancers, elsewhere: freelancers };
    } else {
      const inRoster = (ids: Set<string>) => robotIds.filter((id) => ids.has(id));
      const verse = new Set(order[1]);
      const bridge = new Set(order[2]);
      const elsewhere = new Set([...(order[3] ?? []), ...freelancers]);
      order.slice(4).forEach((company, i) => company.forEach((id) => (i % 2 === 0 ? verse : bridge).add(id)));
      groups = { chorus: order[0], verse: inRoster(verse), bridge: inRoster(bridge), elsewhere: inRoster(elsewhere) };
    }
  }

  const fill = (group: string[]) => [...(group.length > 0 ? group : groups.verse)];
  return {
    chorus: fill(groups.chorus),
    verse: [...groups.verse],
    bridge: fill(groups.bridge),
    elsewhere: fill(groups.elsewhere),
  };
}

/**
 * The players of section `index` of `song` (§1.7's first table): the groups its row names, or, for a borrower, the
 * players of the section beside it (the verse intro and the chorus intro the next one's, the verse outro, the chorus
 * outro and the outro the one before). Nobody past the song's sections: the gap. In roster order, since every row
 * names one group (a row of two, which spec §3 asks Crawford about first, would list its groups one after the other).
 */
export function castOf(song: Song, index: number, groups: CastGroups): string[] {
  const section = song.sections[index];
  if (!section) return [];
  const row = CAST_ROWS[section.type];
  if ('borrows' in row) return castOf(song, row.borrows === 'next' ? index + 1 : index - 1, groups);
  const ids = new Set(row.out.flatMap((role) => groups[role]));
  return [...ids];
}

/** Whether two lists hold the same robots in the same order. */
const sameIds = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, i) => id === b[i]);

/** The order songGroups lists a song's groups in: the order of the first role that hands each out. */
const GROUP_ROLES: readonly CastRole[] = ['chorus', 'verse', 'bridge', 'elsewhere'];

/**
 * The groups of song `songIndex` (docs/specs/HOW_BUSY.md §1.5, A5): the distinct lists castGroups hands out, each once,
 * in the order chorus, verse, bridge, elsewhere; two roles with the same robots are one group, and a list with nobody
 * in it is none. Every robot of the roster is in one group, in roster order inside it.
 *
 * With a section, the section's own group comes first and the rest keep their order: the list castOf gives it (a
 * borrower's being its neighbour's). Past the song's last section, the gap, nothing moves.
 */
export function songGroups(
  roster: readonly CastRobot[],
  songIndex: number,
  section?: { song: Song; index: number },
): string[][] {
  const cast = castGroups(roster, songIndex);
  const groups: string[][] = [];
  for (const role of GROUP_ROLES) {
    const list = cast[role];
    if (list.length > 0 && !groups.some((group) => sameIds(group, list))) groups.push(list);
  }
  const front = section ? castOf(section.song, section.index, cast) : [];
  const at = groups.findIndex((group) => sameIds(group, front));
  return at < 0 ? groups : [groups[at], ...groups.filter((_, i) => i !== at)];
}

// ========================================
// THE STEP (§1.8, §1.11)
// ========================================

/** A section's bars at `hold` (§1.4): its chords times the hold times its passes. */
const barsOf = (section: SongSection, hold: number): number => sectionBars(section.chords.length, hold, section.passes);

/** What laying a section reads of the world: the env, its bands (Classic's when it has none) and the roster, and the
 *  key a laid section is remembered by: the world's key, the tempo, the bands, each robot's id and company, and the pin
 *  (THE_CATALOGUE §1.6), so a pinned read is never handed to an unpinned one. */
interface Laying {
  env: SongEnv;
  bands: SongBands;
  roster: readonly CastRobot[];
  key: string;
}

function layingOf(env: SongEnv, roster: readonly CastRobot[]): Laying {
  const bands = env.bands ?? CLASSIC_SONG_BANDS;
  const robots = roster.map((robot) => [robot.id, robot.companyId ?? null]);
  return { env, bands, roster, key: JSON.stringify([env.worldKey, env.bpm, bands, robots, env.pin ?? null]) };
}

/** Laid sections by their Laying key and their place: the step and the forecast lay the same sections every measure
 *  (HOW_BUSY's maps and groups cost ~10 µs a section). Emptied when it reaches LAID_MEMO_MAX, so it stays small. */
const laidMemo = new Map<string, LaidSection>();
const LAID_MEMO_MAX = 1024;

/** A copy of a laid section: nothing of it is shared with the memo or with another caller. */
const copyOfLaid = (laid: LaidSection): LaidSection => ({
  ...laid,
  map: [...laid.map],
  groups: laid.groups.map((group) => ({ ...group, ids: [...group.ids] })),
});

/**
 * Section `index` of song `songIndex` laid out on `start` (§1.8): its hold from the tempo now and its bars from its
 * chords, hold and passes. One past the song's last section is its gap, the break (§1.11; THE_CATALOGUE §1.7): nobody
 * out, and gapBars at the tempo now.
 *
 * With how busy it is (docs/specs/HOW_BUSY.md §1.4, §1.5, A8): its section map, from sectionMapsOf at the song's place
 * (songPlace) in the bands. A section with a group of its own has the groups and the take layGroups lays from that map
 * at the tempo now, the song's groups from the roster now with its own first (songGroups). A borrower lays nothing of
 * its own: its neighbour is laid beside it at the tempo and the roster now (the section before it ending on the bar
 * before its first, the section after it starting on the bar after its last), and it has the groups the neighbour has
 * out on that edge bar for its whole length (borrowGroups), with the neighbour's take. The gap has no map, no take and
 * no groups.
 *
 * The ending chorus (THE_CATALOGUE §1.10 to §1.12) is laid as a borrower of the section before it: that section laid
 * beside it, its groups through endingGroups, its take, and a map of its own from that section's last point, down to
 * ENDING_THIN_TO under a thinning fade (flat where the point is already lower) and flat under a master fade. It is
 * outside the song map (A12): the maps of the sections before it are the song's without it. The gap of a song with a
 * master fade is laid `faded`.
 *
 * Memoised on everything it reads (laidMemo); a copy each call.
 */
function layOut(songIndex: number, index: number, start: number, laying: Laying): LaidSection {
  const memoKey = `${laying.key}|${songIndex}|${index}|${start}`;
  let laid = laidMemo.get(memoKey);
  if (!laid) {
    laid = layFresh(songIndex, index, start, laying);
    if (laidMemo.size >= LAID_MEMO_MAX) laidMemo.clear();
    laidMemo.set(memoKey, laid);
  }
  return copyOfLaid(laid);
}

/** layOut's work, unremembered. */
function layFresh(songIndex: number, index: number, start: number, laying: Laying): LaidSection {
  const { env, roster } = laying;
  const song = songOf(env.worldKey, songIndex, env.pin);
  const hold = holdFor(env.bpm);
  const section = song.sections[index];
  if (!section) {
    const gap: LaidSection = { index: song.sections.length, start, bars: gapBars(env.bpm), hold, map: [], take: 0, groups: [] };
    return song.ending === 'fade' ? { ...gap, faded: true } : gap;
  }
  const bars = barsOf(section, hold);

  if (section.ending) {
    const beforeStart = start - barsOf(song.sections[index - 1], hold);
    const before = layOut(songIndex, index - 1, beforeStart, laying);
    const from = before.map[before.map.length - 1];
    const to = section.ending === 'thin' ? Math.min(from, ENDING_THIN_TO) : from;
    const groups = endingGroups(before, section.ending, start, bars, hold);
    return { index, start, bars, hold, map: [from, to], take: before.take, groups, ending: section.ending };
  }

  const place = songPlace(env.worldKey, songIndex);
  const mapped = song.sections.filter((s) => !s.ending);
  const mapSections = mapped.map((s) => ({ type: s.type, chords: s.chords.length * s.passes }));
  const map = sectionMapsOf(env.worldKey, place, mapSections, laying.bands)[index];

  const row = CAST_ROWS[section.type];
  if ('borrows' in row) {
    const at = row.borrows === 'next' ? index + 1 : index - 1;
    const besideStart = row.borrows === 'next' ? start + bars : start - barsOf(song.sections[at], hold);
    const neighbour = layOut(songIndex, at, besideStart, laying);
    return { index, start, bars, hold, map, take: neighbour.take, groups: borrowGroups(neighbour, row.borrows, start, bars) };
  }
  const groups = songGroups(roster, songIndex, { song, index });
  const laid = layGroups({ worldKey: env.worldKey, place, index, type: section.type, start, bars, map, bpm: env.bpm, groups });
  return { index, start, bars, hold, map, take: laid.take, groups: laid.groups };
}

/** Where the section after `song`'s playing one sits: the next of the song, the gap after the last, the next song's
 *  first after the gap. */
function nextPlace(song: SongState, env: SongEnv): { songIndex: number; index: number } {
  const sections = songOf(env.worldKey, song.songIndex, env.pin).sections.length;
  return song.section.index >= sections
    ? { songIndex: song.songIndex + 1, index: 0 }
    : { songIndex: song.songIndex, index: song.section.index + 1 };
}

/**
 * The opener's first section laid out on `start` (§1.11): song 0, its intro, its groups from the roster now.
 *
 * Under a pin (THE_CATALOGUE §1.6), where the first of openingParts that song 0 has opens: the pin's first part, else
 * the next part it names (a type on its first section, `end` on the section before the last, `double` on the doubled
 * chorus); with none, its first section, as without a pin. A borrower
 * opened on is laid as any is, beside its neighbour, which for one that borrows the section before sits on the bars
 * before `start`.
 */
export function openSong(start: number, env: SongEnv, roster: readonly CastRobot[]): SongState {
  const sections = songOf(env.worldKey, 0, env.pin).sections;
  const index = openingParts(env.pin)
    .map((part) => openingAt(part, sections))
    .find((at) => at >= 0);
  return { songIndex: 0, section: layOut(0, index ?? 0, start, layingOf(env, roster)) };
}

/**
 * The song at `measure` (§1.8). Inside the section playing, the same object: its bars, hold, map, take and groups
 * stay as they were laid out, whatever the tempo, the companies and the theme do (HOW_BUSY §1.12). On the bar line after
 * its last, the section that follows is laid out there with the tempo, the roster and the bands now: the next of the
 * song, the gap after the last, the next song's first after the gap. A jump of many measures lays each section out in
 * turn.
 */
export function stepSong(song: SongState, measure: number, env: SongEnv, roster: readonly CastRobot[]): SongState {
  let now = song;
  let laying: Laying | undefined;
  while (measure >= now.section.start + now.section.bars) {
    laying ??= layingOf(env, roster);
    const { songIndex, index } = nextPlace(now, env);
    now = { songIndex, section: layOut(songIndex, index, now.section.start + now.section.bars, laying) };
  }
  return now;
}

// ========================================
// A ROBOT'S SPELL, ITS RUN AND ITS ENTRANCE (HOW_BUSY §1.11)
// ========================================
// What the step writes as a robot's two moves, read off the section playing and the forecast. Here, not in
// robotSystems.ts, so the start (spawnSystem.ts) reads the same rule without the import cycle robotSystems.ts brings.

/** The bars a group is out for in a laid section, its first and its last (HOW_BUSY §1.5). */
export interface Spell {
  from: number;
  to: number;
}

/** The spell of the group `id` is in, in a laid section (HOW_BUSY §1.11), or none: for a robot in no group of it, and
 *  for everyone in a gap. */
export function spellOf(section: Pick<LaidSection, 'groups'>, id: string): Spell | undefined {
  const group = section.groups.find((g) => g.ids.includes(id));
  return group && { from: group.from, to: group.to };
}

/**
 * The last bar of `id`'s run (HOW_BUSY §1.11): its spell's last bar in the first of `sections`, and on through the next
 * section's spell for as long as one ends on its section's last bar and the next starts on its section's first. So a
 * run stops at a spell that ends partway, at one that starts partway, and at a section with no spell for it (the gap
 * has none). None for a robot with no spell in the first (the step and the start ask only for a robot out in it).
 */
export function runEnd(sections: readonly LaidSection[], id: string): number | undefined {
  const first = spellOf(sections[0], id);
  if (first === undefined) return undefined;
  let end = first.to;
  for (let i = 1; i < sections.length; i++) {
    const before = sections[i - 1];
    const next = spellOf(sections[i], id);
    if (end !== before.start + before.bars - 1 || next?.from !== sections[i].start) break;
    end = next.to;
  }
  return end;
}

/**
 * The first bar of `id`'s first spell not yet over on `measure` (HOW_BUSY §1.11), or none: a spell later in the first
 * of `sections`, the section playing, before any in the sections to come. A spell is over after its last bar.
 */
export function entranceOf(sections: readonly LaidSection[], id: string, measure: number): number | undefined {
  for (const section of sections) {
    const spell = spellOf(section, id);
    if (spell && spell.to >= measure) return spell.from;
  }
  return undefined;
}

// ========================================
// THE FORECAST AND THE CHORDS (§1.8, §1.10)
// ========================================

/**
 * The sections after the one playing, through the next song's first (§1.8), laid out as stepSong would lay them if the
 * tempo and the companies stayed as handed in: the rest of the song, its gap, the next song's first section. From
 * inside a gap, the next song's first section alone. What the docking step reads to move robots before a bar line.
 */
export function forecast(song: SongState, env: SongEnv, roster: readonly CastRobot[]): LaidSection[] {
  const ahead: LaidSection[] = [];
  const laying = layingOf(env, roster);
  let now = song;
  do {
    const { songIndex, index } = nextPlace(now, env);
    now = { songIndex, section: layOut(songIndex, index, now.section.start + now.section.bars, laying) };
    ahead.push(now.section);
  } while (now.section.index !== 0);
  return ahead;
}

/** A chord as a bar plays it (CHORD_GRAMMAR §1.11): a built chord whose `leaving` says whether its leaving row is the
 *  one sounding (its notes and tones then that row's), not the row itself. */
export type PlayedChord = Omit<BuiltChord, 'leaving'> & { leaving: boolean };

/** `chord` as chordAt hands it out: its own copy of the notes, and not leaving (the bridge column is the plan's
 *  Task 35). */
const playing = ({ leaving: _row, ...chord }: BuiltChord): PlayedChord => ({ ...chord, notes: [...chord.notes], leaving: false });

/**
 * The chord `measure` plays (§1.10, CHORD_GRAMMAR §1.9). In the section it falls in, chord floor((measure − its first
 * bar) ÷ its hold) of its chords, round and round, so every section starts on its first chord and a pass starts it
 * again. A measure past the section playing is read from the sections to come, laid out at `env` as the forecast lays
 * them (a section's bars never depend on who is out, so no roster is read). In a gap, the last chord the song played;
 * before the section's first bar, its first chord; with no song, `I` in C.
 */
export function chordAt(song: SongState | undefined, measure: number, env: SongEnv): PlayedChord {
  if (!song) return playing(stoneChord('I', 'C'));
  const at = stepSong(song, measure, env, []);
  const sections = songOf(env.worldKey, at.songIndex, env.pin).sections;
  const section = sections[at.section.index];
  if (!section) {
    const last = sections[sections.length - 1].chords;
    return playing(last[last.length - 1]);
  }
  const chord = Math.max(0, Math.floor((measure - at.section.start) / at.section.hold));
  return playing(section.chords[chord % section.chords.length]);
}

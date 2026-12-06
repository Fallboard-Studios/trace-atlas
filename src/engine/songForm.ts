// ========================================
// THE SONG FORM (docs/specs/SONG_FORM.md)
// ========================================
// A world plays songs built from sections. Pure: what a world plays is worked out from its key, the measure, and the
// tempo and companies handed in. No store, no clock, no Tone, no GSAP; the memos only save redrawing.
import alea from 'alea';
import {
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
  LONG_PROGRESSION_OVER,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
  SETLIST_MAX,
  SETLIST_MIN,
} from '../constants';
import { CAST_ROWS, OPENER, PROGRESSIONS, SHAPES } from '../data/songTables';
import { CLASSIC } from '../data/bands/classic';
import { songBandsOf } from '../data/bands/resolveBands';
import type { SongBands } from '../data/bands/bandKeys';
import { sectionMapsOf } from './songMap';
import { borrowGroups, endingGroups, layGroups } from './sectionGroups';
import type { Robot } from '../types/Robot';
import type {
  CastRole,
  LaidSection,
  Progression,
  SectionType,
  Song,
  SongEnding,
  SongPin,
  SongSection,
  SongShape,
  SongState,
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
// THE SETLIST (§1.6)
// ========================================

/** The order the setlist deals its progressions in (docs/specs/THE_CATALOGUE.md §1.5): one shuffle a section type,
 *  and the order a song takes its turn of each, so the verse takes its own before the chorus and the bridge. */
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

/** Each section type's tagged progressions in the order a setlist deals them (THE_CATALOGUE §1.5). */
type Deal = ReadonlyMap<SectionType, readonly Progression[]>;

/** The section types that take different progressions within a song (THE_CATALOGUE §1.5, A6). */
const DIFFER_IN_A_SONG: ReadonlySet<SectionType> = new Set(['verse', 'chorus', 'bridge']);

/**
 * The progression each section type of `shape` takes at setlist place `place` (THE_CATALOGUE §1.5): its turn of the
 * deal, `order[place mod count]`. The verse, the chorus and the bridge are taken in that order, and one whose turn
 * gives a progression an earlier of the three already has in this song takes the next in its own order that is free;
 * with none free it keeps its turn's. A type the shape does not play takes nothing.
 */
function dealtFor(shape: SongShape, place: number, deal: Deal): Map<SectionType, Progression> {
  const taken = new Map<SectionType, Progression>();
  const kept = new Set<string>();
  for (const type of SECTION_TYPES) {
    if (!shape.sections.includes(type)) continue;
    const order = deal.get(type) ?? [];
    if (order.length === 0) throw new Error(`songForm: no progression is tagged for a ${type} (${shape.id})`);
    const turn = place % order.length;
    let progression = order[turn];
    if (DIFFER_IN_A_SONG.has(type)) {
      const fromTurn = [...order.slice(turn), ...order.slice(0, turn)];
      progression = fromTurn.find((p) => !kept.has(p.id)) ?? progression;
      kept.add(progression.id);
    }
    taken.set(type, progression);
  }
  return taken;
}

/**
 * One song of `shape` from `rand` (§1.6), on the progressions the deal hands its place (THE_CATALOGUE §1.5). A fixed
 * number of draws for a shape, whatever they are used for: one for the chorus's passes, one a section of the shape for
 * its passes (a verse reads its own, so each verse draws; the rest have one choice), one for its ending and one for
 * its doubled chorus (THE_CATALOGUE §1.8). Song 0, the `opener`, takes both and ends plainly, never doubling.
 */
function drawSong(
  rand: () => number,
  shape: SongShape,
  progressionOf: ReadonlyMap<SectionType, Progression>,
  opener: boolean,
): Drawn {
  const chorus = rand();
  const sections = shape.sections.map(() => rand());
  const draws: SongDraws = { chorus, sections, ending: rand(), doubled: rand(), opener };
  return { shape, progressions: progressionOf, draws, song: songFrom(shape, progressionOf, draws) };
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

/** A song as its place drew it (THE_CATALOGUE §1.6): its shape, its dealt progressions, its draws, and the song they
 *  make. A pinned song is the same shape and draws on other progressions. */
interface Drawn {
  shape: SongShape;
  progressions: ReadonlyMap<SectionType, Progression>;
  draws: SongDraws;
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
 * The song `shape` makes on `progressionOf` and `draws`: each section's progression its type's, its passes picked from
 * that progression's choices by its draw (every chorus by the one chorus draw), and its ending by the ending's draw,
 * plain for the opener. Under a thinning or a master fade the shape's last section, its outro, is the ending chorus
 * (THE_CATALOGUE §1.10): a chorus on the song's chorus progression, marked with its kind, its passes from endingPasses.
 * A shape with no chorus has none to end on, and ends plainly (no shipped shape lacks one).
 *
 * The song's last chorus plays twice its passes, marked doubled (THE_CATALOGUE §1.9), when the doubled chorus's draw
 * is under DOUBLE_CHORUS_ODDS, the song is not the opener, it ends plainly and its shape has two choruses or more.
 *
 * A pin's `over` goes over the roll, rules and all (THE_CATALOGUE §1.6): its ending is every song's, the opener's
 * included, and its double doubles the last of a song's own choruses (not the ending chorus) wherever it has two,
 * whatever its ending.
 */
function songFrom(
  shape: SongShape,
  progressionOf: ReadonlyMap<SectionType, Progression>,
  draws: SongDraws,
  over: PinnedRoll = {},
): Song {
  const chorus = progressionOf.get('chorus');
  const rolled = draws.opener ? 'outro' : endingOn(draws.ending);
  const ending = chorus ? (over.ending ?? rolled) : 'outro';
  const sections: SongSection[] = shape.sections.map((type, i) => {
    const progression = progressionOf.get(type)!;
    const choices = passChoices(type, progression.chords.length);
    const passes = pick(choices, type === 'chorus' ? draws.chorus : draws.sections[i]);
    return { type, progressionId: progression.id, passes };
  });
  if (ending !== 'outro' && chorus) {
    sections[sections.length - 1] = {
      type: 'chorus',
      progressionId: chorus.id,
      passes: endingPasses(ending, chorus.chords.length),
      ending,
    };
  }
  const choruses = sections.flatMap((s, i) => (s.type === 'chorus' && !s.ending ? [i] : []));
  const rolledDouble = !draws.opener && ending === 'outro' && draws.doubled < DOUBLE_CHORUS_ODDS;
  if (choruses.length >= 2 && (over.doubled ?? rolledDouble)) {
    const last = choruses[choruses.length - 1];
    sections[last] = { ...sections[last], passes: 2 * sections[last].passes, doubled: true };
  }
  return { shapeId: shape.id, sections, ending };
}

/** Whether two songs are alike in every draw. */
function sameSong(a: Song, b: Song): boolean {
  return (
    a.shapeId === b.shapeId &&
    a.ending === b.ending &&
    a.sections.length === b.sections.length &&
    a.sections.every((s, i) => s.progressionId === b.sections[i].progressionId && s.passes === b.sections[i].passes)
  );
}

/** A world's opener, setlist and deal, drawn whole on the first read of its key. */
interface Setlist {
  opener: Drawn;
  slots: Drawn[];
  deal: Deal;
  /** Song 0 in another shape, for a pinned world (THE_CATALOGUE §1.6), by the shape's id: drawn on first asking. */
  openerAs: Map<string, Drawn>;
}

const setlistsByKey = new Map<string, Setlist>();

/** Redraws a slot may make before the setlist gives up (§1.6). With the shipped tables a slot matches an earlier song
 *  about 1 time in 350, so reaching this means the tables allow too few songs of a shape to fill a setlist. */
const SLOT_REDRAWS_MAX = 100;

/**
 * The opener, the setlist and the deal of `worldKey` (§1.6). Three streams on the key: the setlist's (its size, then
 * the shapes' order, dealt round so every shape is in before one repeats, then each section type's tagged
 * progressions shuffled in SECTION_TYPES' order: THE_CATALOGUE §1.5), one a slot, and the opener's. The opener is
 * place 0 of the deal and slot i place i + 1. A slot that comes out alike in every draw to an earlier one draws again
 * from its own stream, keeping its dealt progressions, up to SLOT_REDRAWS_MAX times; past that the tables are at
 * fault, and it throws. Memoised per key.
 */
function setlistOf(worldKey: string): Setlist {
  const memo = setlistsByKey.get(worldKey);
  if (memo) return memo;

  const rand = alea(`${worldKey}:song:setlist`);
  const size = wholeBetween(SETLIST_MIN, SETLIST_MAX, rand());
  const order = shuffled(SHAPES, rand);
  const deal: Deal = new Map(
    SECTION_TYPES.map((type) => [type, shuffled(PROGRESSIONS.filter((p) => p.sections.includes(type)), rand)]),
  );

  const slots: Drawn[] = [];
  for (let i = 0; i < size; i += 1) {
    const slotRand = alea(`${worldKey}:song:slot:${i}`);
    const shape = order[i % order.length];
    const progressions = dealtFor(shape, i + 1, deal);
    let song = drawSong(slotRand, shape, progressions, false);
    for (let redraws = 0; slots.some((earlier) => sameSong(earlier.song, song.song)); redraws += 1) {
      if (redraws === SLOT_REDRAWS_MAX) {
        throw new Error(`songForm: slot ${i} of ${worldKey} matched an earlier song ${SLOT_REDRAWS_MAX} times; the tables allow too few ${shape.id} songs`);
      }
      song = drawSong(slotRand, shape, progressions, false);
    }
    slots.push(song);
  }
  const opener = drawSong(alea(`${worldKey}:song:opener`), OPENER, dealtFor(OPENER, 0, deal), true);
  const setlist = { opener, slots, deal, openerAs: new Map<string, Drawn>() };
  setlistsByKey.set(worldKey, setlist);
  return setlist;
}

/**
 * The deal of `worldKey` (THE_CATALOGUE §1.5): for each of the nine section types, the ids of the progressions tagged
 * for it in the order its setlist deals them. A song at place p takes `order[p mod count]` of each type (songPlace),
 * a chorus or a bridge stepping on past one an earlier of verse, chorus and bridge already has. A copy.
 */
export function dealOf(worldKey: string): Record<SectionType, string[]> {
  const { deal } = setlistOf(worldKey);
  return Object.fromEntries(SECTION_TYPES.map((type) => [type, (deal.get(type) ?? []).map((p) => p.id)])) as Record<
    SectionType,
    string[]
  >;
}

/**
 * Song `songIndex` of the world `worldKey` (§1.6): its shape, a progression for each section type, each section's
 * passes. Song 0 is the opener; songs 1 and on take the setlist's 3 or 4 slots in turn,
 * round and round. The same key gives the same songs whichever is asked first.
 *
 * With `pin` (THE_CATALOGUE §1.6), every section of a pinned type plays the pinned progression, tagged for that type or
 * not, its passes picked by the song's own draw from that progression's choices; nothing else of the song moves. A
 * part the tables do not know is ignored (pinFaults names it). Song 0 takes the shape firstShapeFor gives, drawn from
 * the opener's own stream for that shape with place 0's deal, so a pinned type the opener lacks is heard first. The
 * memo stays the unpinned world's: a pinned song is worked out from it on each read. A copy either way, so the memo
 * stays as drawn.
 */
export function songOf(worldKey: string, songIndex: number, pin?: SongPin | null): Song {
  const setlist = setlistOf(worldKey);
  const pinned = pinnedProgressions(pin);
  const over = pinnedRoll(pin);
  const drawn = songIndex < 1 ? openerIn(worldKey, setlist, firstShapeFor(openingOrder(pin))) : setlist.slots[(songIndex - 1) % setlist.slots.length];
  let song = drawn.song;
  if (pinned.size > 0 || over.ending || over.doubled) {
    song = songFrom(drawn.shape, new Map([...drawn.progressions, ...pinned]), drawn.draws, over);
  }
  return { ...song, sections: song.sections.map((s) => ({ ...s })) };
}

/** The section type `name` is, or none: one of the nine, read by value, so an object key such as `constructor` is
 *  not one. */
const sectionTypeOf = (name: string): SectionType | undefined => SECTION_TYPES.find((type) => type === name);

/**
 * The shape a pinned world's song 0 takes (THE_CATALOGUE §1.6): of the opener and the three shapes, in the tables'
 * order, the first that holds every one of `types`; failing that, the first that holds the first of them, the type the
 * world opens on. With none, the opener.
 */
function firstShapeFor(types: readonly SectionType[]): SongShape {
  const shapes = [OPENER, ...SHAPES];
  return (
    shapes.find((shape) => types.every((type) => shape.sections.includes(type))) ??
    shapes.find((shape) => shape.sections.includes(types[0])) ??
    OPENER
  );
}

/** Song 0 of `worldKey` in `shape`: the opener as drawn, or for another shape the opener's own stream drawn for it with
 *  place 0's deal (THE_CATALOGUE §1.6), kept on the setlist once drawn. */
function openerIn(worldKey: string, setlist: Setlist, shape: SongShape): Drawn {
  if (shape === OPENER) return setlist.opener;
  let drawn = setlist.openerAs.get(shape.id);
  if (!drawn) {
    drawn = drawSong(alea(`${worldKey}:song:opener`), shape, dealtFor(shape, 0, setlist.deal), true);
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
  const parts: OpeningPart[] = [...pinnedProgressions(pin).keys(), ...(over.ending ? ['end' as const] : []), ...(over.doubled ? ['double' as const] : [])];
  const first = parts.find((part) => part === pin?.opensOn);
  return first ? [first, ...parts.filter((part) => part !== first)] : parts;
}

/** Where in `sections` the part opens (THE_CATALOGUE §1.6): a type on its first section, `end` on the section before
 *  the last, `double` on the doubled chorus; -1 where the song has none. */
function openingAt(part: OpeningPart, sections: readonly SongSection[]): number {
  if (part === 'end') return sections.length - 2;
  if (part === 'double') return sections.findIndex((section) => section.doubled);
  return sections.findIndex((section) => section.type === part);
}

/** The progressions a pin names that the tables know, by type, in the order the pin names them (THE_CATALOGUE §1.6). */
function pinnedProgressions(pin: SongPin | null | undefined): Map<SectionType, Progression> {
  const pinned = new Map<SectionType, Progression>();
  for (const [name, id] of Object.entries(pin?.progressions ?? {})) {
    const type = sectionTypeOf(name);
    const progression = PROGRESSIONS.find((p) => p.id === id);
    if (type && progression) pinned.set(type, progression);
  }
  return pinned;
}

/**
 * What the form ignores of `pin` (THE_CATALOGUE §1.6), as plain sentences, one a part: a section type that is not one
 * of the nine, an id no progression has, and an ending that is none of outro, thin and fade. Pure; the start hands
 * each to devWarn, once a world.
 */
export function pinFaults(pin: SongPin | null | undefined): string[] {
  const faults: string[] = [];
  for (const [name, id] of Object.entries(pin?.progressions ?? {})) {
    if (!sectionTypeOf(name)) faults.push(`pin: "${name}" is not a section type; "${name}:${id}" is ignored`);
    else if (!PROGRESSIONS.some((p) => p.id === id)) faults.push(`pin: no progression is called "${id}"; "${name}:${id}" is ignored`);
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

/** A progression's chord-table rows, by id. */
function rowsOf(progressionId: string): readonly number[] {
  const progression = PROGRESSIONS.find((p) => p.id === progressionId);
  if (!progression) throw new Error(`songForm: no progression ${progressionId}`);
  return progression.chords;
}

/** A section's bars at `hold` (§1.4): its chords times the hold times its passes. */
const barsOf = (section: SongSection, hold: number): number => sectionBars(rowsOf(section.progressionId).length, hold, section.passes);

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
  const mapSections = mapped.map((s) => ({ type: s.type, chords: rowsOf(s.progressionId).length * s.passes }));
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

/**
 * The chord-table row `measure` plays (§1.10). In the section it falls in, chord floor((measure − its first bar) ÷ its
 * hold) of its progression, round and round, so every section starts on its first chord and a pass starts it again. A
 * measure past the section playing is read from the sections to come, laid out at `env` as the forecast lays them (a
 * section's bars never depend on who is out, so no roster is read). In a gap, the last row the song played; before the
 * section's first bar, its first row; with no song, row 0.
 */
export function chordRowAt(song: SongState | undefined, measure: number, env: SongEnv): number {
  if (!song) return 0;
  const at = stepSong(song, measure, env, []);
  const sections = songOf(env.worldKey, at.songIndex, env.pin).sections;
  const section = sections[at.section.index];
  if (!section) {
    const lastRows = rowsOf(sections[sections.length - 1].progressionId);
    return lastRows[lastRows.length - 1];
  }
  const rows = rowsOf(section.progressionId);
  const chord = Math.max(0, Math.floor((measure - at.section.start) / at.section.hold));
  return rows[chord % rows.length];
}

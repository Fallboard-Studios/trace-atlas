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
  MAX_ROBOTS,
  SETLIST_MAX,
  SETLIST_MIN,
} from '../constants';
import { CAST_ROWS, OPENER, SHAPES } from '../data/songTables';
import { roleOf } from '../data/chordRoles';
import type { DialBand } from '../data/chordRoles';
import { CLASSIC } from '../data/bands/classic';
import { songBandsOf } from '../data/bands/resolveBands';
import type { SongBands } from '../data/bands/bandKeys';
import { sectionMapsOf } from './songMap';
import { borrowGroups, endingGroups, groupsOutOn, layGroups } from './sectionGroups';
import { labelOf, parseWritten, pick } from './chordWalk';
import { bandOf, dialOf } from './songDial';
import {
  CONNECTOR_TYPES,
  endingOf,
  firstShapeFor,
  openingAt,
  openingOrder,
  openingParts,
  pinnedBand,
  pinnedCandidate,
  pinnedCast,
  pinnedJoin,
  pinnedOnce,
  pinnedRoll,
  pinnedSection,
  pinnedSinger,
  pinnedSong,
  pinnedWritten,
  sectionTypeOf,
  type PinnedRoll,
} from './songPin';
import {
  backDraws,
  chordOf,
  coloursOf,
  joined,
  orderDraws,
  passChoices,
  sectionOf,
  walksFor,
  wholeBetween,
} from './songWalks';
import type { DialReading, SongWhere, WalkedType } from './songWalks';
import {
  TUNE_TYPES,
  castingOf,
  dealtRoster,
  laySingers,
  sectionNeeds,
  songStyles,
  songWrittenByType,
  tunesOf,
} from './songSingers';
import type { TuneType } from './songSingers';
import { chordPlaceIn, holdsIn } from './tuneBars';
import type { Robot } from '../types/Robot';
import type {
  BuiltChord,
  CastRole,
  LaidSection,
  LaidSinger,
  SectionType,
  Song,
  SongCharacter,
  SongEnding,
  SongPin,
  SongSection,
  SongShape,
  SongState,
  TuneCandidate,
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

/** The pass counts a section may draw (§1.4's passes table): songWalks.ts's, where a walk's cycle reads them. */
export { passChoices };

/** Bars one chord lasts at `bpm` (§1.4): 1 under HOLD_SLOW_BELOW_BPM, 4 from HOLD_FAST_FROM_BPM, 2 between. */
export function holdFor(bpm: number): 1 | 2 | 4 {
  if (bpm < HOLD_SLOW_BELOW_BPM) return 1;
  return bpm < HOLD_FAST_FROM_BPM ? 2 : 4;
}

/** The ending chorus's passes on a progression of `chordCount` chords (docs/specs/THE_CATALOGUE.md §1.10): its target
 *  in chords (ENDING_THIN_CHORDS thinning, ENDING_FADE_CHORDS fading) over the chords, rounded, at least two. So the
 *  ending runs about as long whatever its progression's length. */
export function endingPasses(kind: 'thin' | 'fade', chordCount: number): number {
  const target = kind === 'thin' ? ENDING_THIN_CHORDS : ENDING_FADE_CHORDS;
  return Math.max(2, Math.round(target / chordCount));
}

/** A section's bars (§1.4): the holds in a pass (holdsIn; its chord count where no length is written, groundwork
 *  §1.6) times its hold times its passes. */
export function sectionBars(holds: number, hold: number, passes: number): number {
  return holds * hold * passes;
}

/** The break's bars at `bpm` (docs/specs/THE_CATALOGUE.md §1.7): GAP_SECONDS in whole bars, rounded, at least
 *  GAP_BARS_MIN. The same after every song. */
export function gapBars(bpm: number): number {
  return Math.max(GAP_BARS_MIN, Math.round((GAP_SECONDS * bpm) / (60 * BEATS_PER_MEASURE)));
}

// ========================================
// DRAWS
// ========================================

/** Nothing pinned: a song as its walks lay it. */
const NONE_PINNED: ReadonlyMap<SectionType, Written> = new Map();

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
// THE SETLIST (§1.6)
// ========================================

/**
 * One song of `shape` from `rand` (§1.6), the song its draws make under Classic's bands kept for the alike check.
 * A fixed number of draws for a shape, whatever they are used for: one for the chorus's passes, one a section of the
 * shape for its passes (a verse reads its own, so each verse draws; the rest have one choice), one for its ending and
 * one for its doubled chorus (THE_CATALOGUE §1.8). Song 0, the `opener`, takes both and ends plainly, never doubling.
 */
function drawSong(rand: () => number, shape: SongShape, opener: boolean, where: SongWhere): Drawn {
  const chorus = rand();
  const sections = shape.sections.map(() => rand());
  const draws: SongDraws = { chorus, sections, ending: rand(), doubled: rand(), opener };
  return { shape, draws, where, song: songFrom(shape, draws, where, CLASSIC_SONG_BANDS) };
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

/** A song as its place drew it (THE_CATALOGUE §1.6): its shape, its draws, and the song they make under Classic's
 *  bands, which the setlist's alike check compares (CHORD_GRAMMAR §1.12). The walks are the song's in the bands it is
 *  asked in (songFrom), so they are not kept here: the draws read no bands. */
interface Drawn {
  shape: SongShape;
  draws: SongDraws;
  where: SongWhere;
  song: Song;
}

/** A song's ending on a draw from 0 to 1 (THE_CATALOGUE §1.8): the plain outro, the thinning fade or the master fade, on
 *  ENDING_ODDS laid end to end. */
function endingOn(draw: number): SongEnding {
  const [outro, thin] = ENDING_ODDS;
  if (draw < outro) return 'outro';
  return draw < outro + thin ? 'thin' : 'fade';
}

/**
 * The song `shape` makes on `draws` in `bands` (CHORD_GRAMMAR §1.6): each section's dial and band first (dialOf, by its
 * place in the shape), then its place's walks in those bands (walksFor), a type the pin names (`pinned`) playing the
 * pinned written progression in place of its walk, its slot orders drawn on its type's order stream (CHORD_GRAMMAR
 * §1.16, orderDraws) and its back slots on its type's back stream (§1.9, backDraws). Each section its type's written
 * progression and its chords at its
 * colours, its passes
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
 * chorus's and the doubled chorus's joins read as any other, a connector type the pin forces (§1.13). The ending
 * chorus stands at the outro's place on the dial (dialOf); a connector at the dial of the section it leads into.
 *
 * With a pinned `band` (docs/tasks/CHORD_GRAMMAR.md Task 40a) every section is laid in it, whatever its dial; the dial
 * is still read, and carried.
 */
function songFrom(
  shape: SongShape,
  draws: SongDraws,
  where: SongWhere,
  bands: SongBands,
  over: PinnedRoll = {},
  pinned: ReadonlyMap<SectionType, Written> = NONE_PINNED,
  band?: DialBand,
  candidate?: TuneCandidate,
): Song {
  const dials: DialReading[] = shape.sections.map((_, i) => {
    const dial = dialOf(where.worldKey, where.place, shape, i, bands);
    return { dial, band: band ?? bandOf(dial) };
  });
  const walked = walksFor(where.worldKey, where.place, shape, dials.map((at) => at.band));
  const forced = new Map<SectionType, Written>();
  for (const [type, written] of pinned) {
    if (CONNECTOR_TYPES.includes(type)) forced.set(type, written);
    else {
      const count = written.roles.length;
      const orders = orderDraws(where.worldKey, where.place, type, count);
      const backs = backDraws(where.worldKey, where.place, type, count);
      walked.set(type, { written, colourDraw: walked.get(type)?.colourDraw, orderDraws: orders, backDraws: backs });
    }
  }
  const chorus = shape.sections.includes('chorus') ? walked.get('chorus') : undefined;
  const rolled = draws.opener ? 'outro' : endingOn(draws.ending);
  const ending = chorus ? (over.ending ?? rolled) : 'outro';
  // Each section's plan first: its walk, its passes and its dial, with the song's ending and doubled chorus laid over
  // it. Nothing here reads a chord, so each section's reserve (THE_PITCH_WALK §1.6) is worked out before its chords
  // are built, and each section is built once.
  const plans: SectionPlan[] = shape.sections.map((type, i) => {
    const own = walked.get(type)!;
    const choices = passChoices(type, own.written.roles.length);
    const passes = pick(choices, type === 'chorus' ? draws.chorus : draws.sections[i]);
    return { type, own, passes, at: dials[i] };
  });
  if (ending !== 'outro' && chorus) {
    const last = plans.length - 1;
    const passes = endingPasses(ending, chorus.written.roles.length);
    plans[last] = { type: 'chorus', own: chorus, passes, at: dials[last], ending };
  }
  const choruses = plans.flatMap((plan, i) => (plan.type === 'chorus' && !plan.ending ? [i] : []));
  const rolledDouble = !draws.opener && ending === 'outro' && draws.doubled < DOUBLE_CHORUS_ODDS;
  if (choruses.length >= 2 && (over.doubled ?? rolledDouble)) {
    const last = choruses[choruses.length - 1];
    plans[last] = { ...plans[last], passes: 2 * plans[last].passes, doubled: true };
  }
  // The song's tunes come first, written from each tune type's walked progression (pinned ones included). Each section's
  // back slots hold the notes its tune needs of its chords (THE_PITCH_WALK §1.6); connectors take no reserve.
  const tuneWritten: Partial<Record<TuneType, Written>> = {};
  for (const type of TUNE_TYPES) {
    const written = shape.sections.includes(type) ? walked.get(type)?.written : undefined;
    if (written) tuneWritten[type] = written;
  }
  // Every song is Hymn's: nothing draws a character in this phase (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3).
  // The tunes go in the same memo songTunes reads (songSingers' tunesOf), so a song's tunes are written once, not again
  // when it sings: in the styles songTunes hands, songStyles read off the plans (no connector is laid in yet, and none
  // carries a character of its own), so each type's first section is the one songTunes reads off the song. The pin's
  // candidate goes to songStyles and tunesOf here and on the song returned, so the two read one style, one stream and
  // one memo entry for its type (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3). sectionNeeds is handed the same
  // styles, so an outro relands its borrowed tune in the style it was written in.
  const character: SongCharacter = 'hymn';
  const styles = songStyles({ character, candidate, sections: plans });
  const tunes = tunesOf(where, tuneWritten, styles, candidate);
  const sections: SongSection[] = plans.map((plan, i) => {
    // The section before an outro is read only where it sings (a tune type); sectionNeeds gives nothing for any other.
    const before = shape.sections[i - 1];
    const beforeType = TUNE_TYPES.find((type) => type === before);
    const shell = {
      type: plan.type,
      variant: plan.own.variant,
      colours: coloursOf(plan.own, plan.at.band),
      written: plan.own.written,
      chords: plan.own.written.roles,
    };
    const reserves = sectionNeeds(shell, tunes, tuneWritten, styles, beforeType);
    const built = sectionOf(plan.type, plan.own, plan.passes, plan.at, reserves);
    return {
      ...built,
      ...(plan.ending ? { ending: plan.ending } : {}),
      ...(plan.doubled ? { doubled: true as const } : {}),
    };
  });
  return {
    shapeId: shape.id,
    character,
    sections: joined(where, sections, forced),
    ending,
    ...(candidate ? { candidate } : {}),
  };
}

/** A section of a song before its chords are built (songFrom): its type, its walk, its passes, its dial, and its song's
 *  ending or doubled chorus where it has one. */
interface SectionPlan {
  type: SectionType;
  own: WalkedType;
  passes: number;
  at: DialReading;
  ending?: SongSection['ending'];
  doubled?: true;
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
 * and slot i place i + 1. A slot whose song under Classic's bands comes out alike to an earlier one's draws again from
 * its own stream, its walks' streams untouched, up to SLOT_REDRAWS_MAX times; past that the tables are at fault, and it
 * throws. Memoised per key: the draws read no bands (songAt builds each song in the bands asked).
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
    const where = { worldKey, place: i + 1 };
    let song = drawSong(slotRand, shape, false, where);
    for (let redraws = 0; slots.some((earlier) => sameSong(earlier.song, song.song)); redraws += 1) {
      if (redraws === SLOT_REDRAWS_MAX) {
        throw new Error(`songForm: slot ${i} of ${worldKey} matched an earlier song ${SLOT_REDRAWS_MAX} times; the tables allow too few ${shape.id} songs`);
      }
      song = drawSong(slotRand, shape, false, where);
    }
    slots.push(song);
  }
  const opener = drawSong(alea(`${worldKey}:song:opener`), OPENER, true, { worldKey, place: 0 });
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
 * pinned type the opener lacks is heard first. A pinned band (docs/tasks/CHORD_GRAMMAR.md Task 40a) lays every section
 * of every song in it, each still carrying the dial the song map gave it; the shapes and the draws do not move.
 *
 * The song is built in `bands`, the theme's song bands, Classic's when absent (CHORD_GRAMMAR §1.6): each section's dial
 * and band, and from them its walk, its key move, its colours and its joins (songFrom). The setlist's draws read no
 * bands and stay remembered on the key alone (a slot drawn again for matching an earlier song is matched under
 * Classic's bands); the song built on them is remembered on the key, its place, the bands' values and the pin
 * (songMemo). A copy either way, so the memos stay as drawn.
 */
export function songOf(worldKey: string, songIndex: number, pin?: SongPin | null, bands?: SongBands): Song {
  const setlist = setlistOf(worldKey);
  const slot = songIndex < 1 ? -1 : (songIndex - 1) % setlist.slots.length;
  const laidIn = bands ?? CLASSIC_SONG_BANDS;
  const memoKey = `${worldKey}|${slot}|${bandsKeyOf(laidIn)}|${pin ? JSON.stringify(pin) : ''}`;
  let song = songMemo.get(memoKey);
  if (!song) {
    song = songAt(worldKey, setlist, slot, pin, laidIn);
    if (songMemo.size >= SONG_MEMO_MAX) songMemo.clear();
    songMemo.set(memoKey, song);
  }
  return { ...song, sections: song.sections.map((s) => ({ ...s })) };
}

/** Songs as built (CHORD_GRAMMAR §1.6, §1.13), by world, place, the bands' values and the pin's JSON: chordAt reads
 *  songOf a step and the HUD's song and chord lines a frame, and working a pinned song out costs about 100 unpinned
 *  reads. Emptied when it reaches SONG_MEMO_MAX, so it stays small. */
const songMemo = new Map<string, Song>();
const SONG_MEMO_MAX = 256;

/** The values of `bands` as one string, as songMapOf keys its maps: two tables with the same values are one. */
const bandsKeyOf = ({ direction, low, high }: SongBands): string =>
  [direction.weights.climb, direction.weights.level, direction.weights.fall, low.min, low.max, high.min, high.max].join(',');

/** Classic's song bands as bandsKeyOf writes them. */
const CLASSIC_BANDS_KEY = bandsKeyOf(CLASSIC_SONG_BANDS);

/** The song at `slot` of `setlist` (-1 the opener) with `pin` laid over it, as songOf says, built in `bands`, with every
 *  section in its place. In bands of Classic's values with nothing of the pin laid over it (no ending, double, written
 *  progression, band or tune candidate the form reads), the song its draw built for the alike check (drawSong), not
 *  built again. */
function songAt(worldKey: string, setlist: Setlist, slot: number, pin: SongPin | null | undefined, bands: SongBands): Song {
  const drawn = slot < 0 ? openerIn(worldKey, setlist, firstShapeFor(openingOrder(pin))) : setlist.slots[slot];
  const over = pinnedRoll(pin);
  const pinned = pinnedWritten(pin);
  const band = pinnedBand(pin);
  const candidate = pinnedCandidate(pin);
  const laidOver =
    over.ending !== undefined ||
    over.doubled !== undefined ||
    pinned.size > 0 ||
    band !== undefined ||
    candidate !== undefined;
  if (!laidOver && bandsKeyOf(bands) === CLASSIC_BANDS_KEY) return drawn.song;
  return songFrom(drawn.shape, drawn.draws, drawn.where, bands, over, pinned, band, candidate);
}

/** Song 0 of `worldKey` in `shape`: the opener as drawn, or for another shape the opener's own stream drawn for it on
 *  place 0's walks in that shape (THE_CATALOGUE §1.6), kept on the setlist once drawn. */
function openerIn(worldKey: string, setlist: Setlist, shape: SongShape): Drawn {
  if (shape === OPENER) return setlist.opener;
  let drawn = setlist.openerAs.get(shape.id);
  if (!drawn) {
    drawn = drawSong(alea(`${worldKey}:song:opener`), shape, true, { worldKey, place: 0 });
    setlist.openerAs.set(shape.id, drawn);
  }
  return drawn;
}

/**
 * What the form ignores of `pin` (THE_CATALOGUE §1.6, CHORD_GRAMMAR §1.13), as plain sentences, one a part: a section
 * type that is not one of the nine, a rest that is not a key and roles the table knows, and an ending that is none of
 * outro, thin and fade. And what it plays that the table lacks, one a move: each typed move from a role to the next
 * that the first's `next` does not list (`pin: verse plays I → bIII, a move the table lacks`), and, for a type that
 * plays its progression more than once (passChoices), the move from its last role back to its first
 * (`pin: verse comes round I → I, a move the table lacks`; Gate R2). And (docs/tasks/CHORD_GRAMMAR.md Task 40a) a band
 * that is none of the three, a song that is not a whole number and a section that is not a whole number from 1; handed
 * the world (its key and the theme's bands), a section past the last of the song the world opens on, as the pin lays
 * it (`pin: song 2 has 7 sections; "section:9" is ignored`). And (docs/tasks/THE_SINGER.md Task 19) a singer that is
 * not a whole number from 1 to MAX_ROBOTS, a cast (Task 33) that is none of one, two and three, and a good cast beside a
 * good sing, which plays one voice and ignores it; and a join (Task 60) that is none of none, harmony and counter, and a
 * good join beside a good sing, likewise. And (docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 10), handed the
 * world, a candidate whose type the pinned song (song 0 with none) has no section of, so its tune is never heard
 * (`pin: song 0 has no bridge; the bridge candidate is not heard`). Pure; the start hands each to devWarn, once a world.
 */
export function pinFaults(pin: SongPin | null | undefined, world?: Pick<SongEnv, 'worldKey' | 'bands'>): string[] {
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
  if (pin?.band !== undefined && !pinnedBand(pin)) {
    faults.push(`pin: "${pin.band}" is not a band (low, mid or high); "band:${pin.band}" is ignored`);
  }
  if (pin?.song !== undefined && pinnedSong(pin) === undefined) {
    faults.push(`pin: "${pin.song}" is not a song number (0 is the opener); "song:${pin.song}" is ignored`);
  }
  const section = pinnedSection(pin);
  if (pin?.section !== undefined && section === undefined) {
    faults.push(`pin: "${pin.section}" is not a section number (1 is the first); "section:${pin.section}" is ignored`);
  }
  if (world && section !== undefined) {
    const songIndex = pinnedSong(pin) ?? 0;
    const count = songOf(world.worldKey, songIndex, pin, world.bands).sections.length;
    if (section > count) faults.push(`pin: song ${songIndex} has ${count} sections; "section:${pin?.section}" is ignored`);
  }
  if (pin?.sing !== undefined && pinnedSinger(pin) === undefined) {
    faults.push(`pin: "${pin.sing}" is not a robot's number (1 to ${MAX_ROBOTS}); "sing:${pin.sing}" is ignored`);
  }
  if (pin?.cast !== undefined && pinnedCast(pin) === undefined) {
    faults.push(`pin: "${pin.cast}" is not a casting (one, two or three); "cast:${pin.cast}" is ignored`);
  } else if (pin?.cast !== undefined && pinnedSinger(pin) !== undefined) {
    faults.push(`pin: "cast:${pin.cast}" is ignored beside "sing:${pin.sing}", which casts one singer`);
  }
  if (pin?.join !== undefined && pinnedJoin(pin) === undefined) {
    faults.push(`pin: "${pin.join}" is not a join (none, harmony or counter); "join:${pin.join}" is ignored`);
  } else if (pin?.join !== undefined && pinnedSinger(pin) !== undefined) {
    faults.push(`pin: "join:${pin.join}" is ignored beside "sing:${pin.sing}", which casts one singer`);
  }
  const candidate = pinnedCandidate(pin);
  if (world && candidate) {
    const songIndex = pinnedSong(pin) ?? 0;
    const song = songOf(world.worldKey, songIndex, pin, world.bands);
    if (!songWrittenByType(song)[candidate.type]) {
      faults.push(`pin: song ${songIndex} has no ${candidate.type}; the ${candidate.type} candidate is not heard`);
    }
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

/** A section's bars at `hold` (§1.4): the holds in a pass (its chord count where no length is written; groundwork
 *  §1.6) times the hold times its passes. */
const barsOf = (section: SongSection, hold: number): number => sectionBars(holdsIn(section), hold, section.passes);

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
  singers: laid.singers.map((singer) => ({ ...singer })),
});

/**
 * Section `index` of song `songIndex` laid out on `start` (§1.8): its hold from the tempo now and its bars from its
 * chords, hold and passes. One past the song's last section is its gap, the break (§1.11; THE_CATALOGUE §1.7): nobody
 * out, and gapBars at the tempo now.
 *
 * With how busy it is (docs/specs/HOW_BUSY.md §1.4, §1.5, A8): its section map, from sectionMapsOf at the song's place
 * (songPlace) in the bands. A section with a group of its own has the groups and the take layGroups lays from that map
 * at the tempo now, the song's groups from the roster now with its own first (songGroups), and the groups out on the
 * last bar of the section it follows (heldBefore, docs/tasks/CHORD_GRAMMAR.md Task 40b). A borrower lays nothing of
 * its own: its neighbour is laid beside it at the tempo and the roster now (the section before it ending on the bar
 * before its first, the section after it starting on the bar after its last), and it has the groups the neighbour has
 * out on that edge bar for its whole length (borrowGroups), with the neighbour's take. The gap has no map, no take and
 * no groups.
 *
 * The ending chorus (THE_CATALOGUE §1.10 to §1.12) is laid as a borrower of the section before it: that section laid
 * beside it, its groups through endingGroups, its take, and a map of its own from that section's last point, down to
 * ENDING_THIN_TO under a thinning fade (flat where the point is already lower) and flat under a master fade. It is
 * outside the song map (A12): the maps of the sections before it are the song's without it. The gap of a song with a
 * master fade is laid `faded`, unless it follows a section other than the song's last: under a pin's `once`
 * (AUDIO_OVERHAUL_LISTENING_BOARD §1.3) the gap is laid with `after`, that section's index, and is never faded, so the
 * last notes of a listen ring out.
 *
 * Memoised on everything it reads (laidMemo); a copy each call.
 */
function layOut(songIndex: number, index: number, start: number, laying: Laying, after?: number): LaidSection {
  const memoKey = `${laying.key}|${songIndex}|${index}|${start}|${after ?? ''}`;
  let laid = laidMemo.get(memoKey);
  if (!laid) {
    laid = layFresh(songIndex, index, start, laying, after);
    if (laidMemo.size >= LAID_MEMO_MAX) laidMemo.clear();
    laidMemo.set(memoKey, laid);
  }
  return copyOfLaid(laid);
}

/** layOut's work, unremembered. */
function layFresh(songIndex: number, index: number, start: number, laying: Laying, after?: number): LaidSection {
  const { env, roster } = laying;
  const song = songOf(env.worldKey, songIndex, env.pin, laying.bands);
  const hold = holdFor(env.bpm);
  // THE_SINGER Task 37: the song's singers are out of the groups, which are dealt from the roster without them, and laid
  // beside them on every section (laySingers). A freelancer the casting does not use stays in the roster.
  const casting = castingOf(env.worldKey, songPlace(env.worldKey, songIndex), roster, env.pin);
  const dealt = dealtRoster(roster, casting);
  const section = song.sections[index];
  if (!section) {
    const gap: LaidSection = { index: song.sections.length, start, bars: gapBars(env.bpm), hold, map: [], take: 0, groups: [], singers: [] };
    if (after !== undefined) return { ...gap, after };
    return song.ending === 'fade' ? { ...gap, faded: true } : gap;
  }
  const bars = barsOf(section, hold);

  if (section.ending) {
    const beforeStart = start - barsOf(song.sections[index - 1], hold);
    const before = layOut(songIndex, index - 1, beforeStart, laying);
    const from = before.map[before.map.length - 1];
    const to = section.ending === 'thin' ? Math.min(from, ENDING_THIN_TO) : from;
    const groups = endingGroups(before, section.ending, start, bars, hold);
    const ended = { index, start, bars, hold, map: [from, to], take: before.take, groups, ending: section.ending };
    return { ...ended, singers: laySingers(casting, song, index, ended) };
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
    const borrowed = { index, start, bars, hold, map, take: neighbour.take, groups: borrowGroups(neighbour, row.borrows, start, bars) };
    return { ...borrowed, singers: laySingers(casting, song, index, borrowed) };
  }
  const groups = songGroups(dealt, songIndex, { song, index });
  const held = heldBefore(song, songIndex, index, start, laying);
  const laid = layGroups({ worldKey: env.worldKey, place, index, type: section.type, start, bars, map, bpm: env.bpm, groups, held });
  const own = { index, start, bars, hold, map, take: laid.take, groups: laid.groups };
  return { ...own, singers: laySingers(casting, song, index, own) };
}

/**
 * The groups out on the last bar of the section that section `index` of `song` follows (docs/tasks/CHORD_GRAMMAR.md
 * Task 40b), handed to layGroups so the group before plays on where nobody would: the section before it, passing over
 * a borrower of the next (a verse or chorus intro, which has out this section's own first bar), laid beside it at the
 * tempo and the roster now, as a borrower lays its neighbour. None for a song's first section.
 */
function heldBefore(song: Song, songIndex: number, index: number, start: number, laying: Laying): string[][] {
  const hold = holdFor(laying.env.bpm);
  let at = index - 1;
  let from = start;
  for (; at >= 0; at -= 1) {
    from -= barsOf(song.sections[at], hold);
    const row = CAST_ROWS[song.sections[at].type];
    if (!('borrows' in row) || row.borrows !== 'next') break;
  }
  if (at < 0) return [];
  const before = layOut(songIndex, at, from, laying);
  return groupsOutOn(before, before.start + before.bars - 1).map((group) => group.ids);
}

/** Where the section after `song`'s playing one sits: the next of the song, the gap after the last, the next song's
 *  first after the gap. Under a pin's `once` (AUDIO_OVERHAUL_LISTENING_BOARD §1.3), the gap after any section of the
 *  song, so a listen plays its one section and stops; with `after`, the playing section's index, when that is not the
 *  song's last (Task 3a). */
function nextPlace(song: SongState, env: SongEnv): { songIndex: number; index: number; after?: number } {
  const sections = songOf(env.worldKey, song.songIndex, env.pin, env.bands).sections.length;
  const at = song.section.index;
  if (at >= sections) return { songIndex: song.songIndex + 1, index: 0 };
  if (!pinnedOnce(env.pin)) return { songIndex: song.songIndex, index: at + 1 };
  return at < sections - 1 ? { songIndex: song.songIndex, index: sections, after: at } : { songIndex: song.songIndex, index: sections };
}

/**
 * Where a world opens (§1.11): song 0's first section.
 *
 * Under a pin (THE_CATALOGUE §1.6), where the first of openingParts that the song has opens: the pin's first part,
 * else the next part it names (a type on its first section, `end` on the section before the last, `double` on the
 * doubled chorus); with none, its first section, as without a pin. A pin's song (docs/tasks/CHORD_GRAMMAR.md Task 40a)
 * is the song it opens: song `n` from the start, past the setlist round as the step goes. A pin's section is the
 * section it opens on, counted from 1 as the `?debug` song line counts them, over the parts; past the song's last, the
 * world opens as it would without it.
 */
export function openingPlace(env: SongEnv): { songIndex: number; index: number } {
  const songIndex = pinnedSong(env.pin) ?? 0;
  const sections = songOf(env.worldKey, songIndex, env.pin, env.bands).sections;
  const asked = pinnedSection(env.pin);
  if (asked !== undefined && asked <= sections.length) return { songIndex, index: asked - 1 };
  const index = openingParts(env.pin)
    .map((part) => openingAt(part, sections))
    .find((at) => at >= 0);
  return { songIndex, index: index ?? 0 };
}

/**
 * The section a world opens on laid out on `start` (§1.11): song 0's intro, its groups from the roster now; under a
 * pin, the section openingPlace names. A borrower opened on is laid as any is, beside its neighbour, which for one that
 * borrows the section before sits on the bars before `start`.
 */
export function openSong(start: number, env: SongEnv, roster: readonly CastRobot[]): SongState {
  return laySongAt(openingPlace(env), start, env, roster);
}

/**
 * Section `place.index` of song `place.songIndex` laid out on `start` (AUDIO_OVERHAUL_GROUNDWORK §1.5): the song a step
 * reaching that place on `start` hands back, its groups from the roster now. Any section, not only a song's first; one
 * past a song's last is its break, nobody out. The place comes from the argument and the song from the env, so a pin
 * still changes what the song is. It works things out only.
 */
export function laySongAt(
  place: { songIndex: number; index: number },
  start: number,
  env: SongEnv,
  roster: readonly CastRobot[],
): SongState {
  return { songIndex: place.songIndex, section: layOut(place.songIndex, place.index, start, layingOf(env, roster)) };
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
    const { songIndex, index, after } = nextPlace(now, env);
    now = { songIndex, section: layOut(songIndex, index, now.section.start + now.section.bars, laying, after) };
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

/** The spell of the group `id` is in, or the spell of the singer `id` is, in a laid section (HOW_BUSY §1.11, THE_SINGER
 *  Task 35), or none: for a robot in neither, and for everyone in a gap. A group's spell first, as it always was. */
export function spellOf(
  section: Pick<LaidSection, 'groups'> & { singers?: readonly LaidSinger[] },
  id: string,
): Spell | undefined {
  const group = section.groups.find((g) => g.ids.includes(id));
  if (group) return { from: group.from, to: group.to };
  const singer = section.singers?.find((s) => s.id === id);
  return singer && { from: singer.from, to: singer.to };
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
    const { songIndex, index, after } = nextPlace(now, env);
    now = { songIndex, section: layOut(songIndex, index, now.section.start + now.section.bars, laying, after) };
    ahead.push(now.section);
  } while (now.section.index !== 0);
  return ahead;
}

/** The colours of the chord a world with no song plays (`I` in C): two, as before the dial; no band reads it. */
const NO_SONG_COLOURS = 2;

/** `chord` as chordAt hands it out: its own copy of the notes. */
const playing = (chord: BuiltChord): BuiltChord => ({ ...chord, notes: [...chord.notes] });

/**
 * The chord `measure` plays in `section`, laid at `laid`'s first bar and hold (§1.10, CHORD_GRAMMAR §1.9): the chord
 * chordPlaceIn places it in, each chord its length × the hold bars (one hold where no length is written; groundwork
 * §1.6), round and round, so every section starts on its first chord and a pass starts it again; before its first
 * bar, its first chord. The hold is the one the section was laid at. What chordAt reads in the section a measure
 * falls in, and the HUD's chord line in the locale's laid section.
 */
export function chordInSection(section: SongSection, laid: Pick<LaidSection, 'start' | 'hold'>, measure: number): BuiltChord {
  return playing(section.chords[chordPlaceIn(section, laid, measure)]);
}

/**
 * The section a break holds the last chord of: the one its `after` names (a break under the pin's `once` follows the
 * section it records; AUDIO_OVERHAUL_LISTENING_BOARD §1.3), else the song's last. The song's last too when `after`
 * names no section of the song: a break laid under one pin and read under another whose song has fewer sections
 * (the board sets the pin at runtime; docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 3c). chordAt and the HUD's
 * chord line both read it, so the chord a note in a break takes its letter from and the one the HUD names cannot drift.
 */
export function heldSection(sections: readonly SongSection[], gap: Pick<LaidSection, 'after'>): SongSection {
  return (gap.after !== undefined && sections[gap.after]) || sections[sections.length - 1];
}

/**
 * The chord `measure` plays (§1.10, CHORD_GRAMMAR §1.9): in the section it falls in, as chordInSection reads it. A
 * measure past the section playing is read from the sections to come, laid out at `env` as the forecast lays them (a
 * section's bars never depend on who is out, so no roster is read). In a gap, the last chord of the section it holds
 * (heldSection: the one it follows under `once`, else the song's last); with no song, `I` in C.
 */
export function chordAt(song: SongState | undefined, measure: number, env: SongEnv): BuiltChord {
  if (!song) return playing(chordOf('I', 'C', NO_SONG_COLOURS));
  const at = stepSong(song, measure, env, []);
  const sections = songOf(env.worldKey, at.songIndex, env.pin, env.bands).sections;
  const section = sections[at.section.index];
  if (!section) {
    const held = heldSection(sections, at.section).chords;
    return playing(held[held.length - 1]);
  }
  return chordInSection(section, at.section, measure);
}

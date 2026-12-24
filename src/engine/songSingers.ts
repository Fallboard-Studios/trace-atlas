// ========================================
// THE SONG'S SINGERS (docs/specs/THE_SINGER.md §1.8, §1.10 to §1.12)
// ========================================
// Pure: what a song's singers sing, worked out from the song alone. Which tune a section sings and, later, the
// casting, the singers' spells and what each plays on a bar. No store, no clock, no Tone, no GSAP; the memo only saves
// writing a tune again. Nothing from songForm.ts at run time (songForm.ts will call this to lay the singers), so every
// reader hands the song in.
import alea from 'alea';
import { positionAtFullness } from './melodyDevelopment';
import type { Seat } from './companySeats';
import { chairEvents, seatChair } from './companySeats';
import { groupsOutOn, partsAt, type Part } from './sectionGroups';
import { placeName, ratingAt } from './songMap';
import { pinnedCast, pinnedJoin, pinnedSinger } from './songPin';
import type { CastRobot } from './songForm';
import type { SongWhere } from './songWalks';
import { chordPlaceIn, counterBar, holdsIn, placeIn, tuneBar, tuneChanges } from './tuneBars';
import type { PlaceSection, TuneSection, TuneSinger } from './tuneBars';
import { formFor, relanded, tuneNeeds, writeTune } from './tuneMaker';
import type { Tune } from './tuneMaker';
import {
  FULLER_FROM_RATING,
  SINGERS_MAX,
  SINGER_CASTING_ODDS,
  SINGER_JOIN_ODDS,
  TUNE_OCTAVES,
} from '../constants';
import type { TuneCellName } from '../data/tuneTables';
import { styleOf, type TuneStyle } from '../data/tuneStyles';
import type { MelodyEvent } from '../types/Robot';
import { CAST_ROWS } from '../data/songTables';
import type {
  CastRole,
  LaidSection,
  LaidSinger,
  SingerCast,
  Song,
  SongCharacter,
  SongPin,
  SongSection,
  TuneCandidate,
  Written,
} from '../types/song';

// ========================================
// A SONG'S TUNES (spec §1.4, §4)
// ========================================

/** The section types that have a tune of their own (spec §1.8). */
export type TuneType = 'verse' | 'chorus' | 'bridge';

/** The tune types in the order their cells are chained: a verse's A cell is not the chorus's, nor either the
 *  bridge's. */
export const TUNE_TYPES: readonly TuneType[] = ['verse', 'chorus', 'bridge'];

/** The section of `type` a tune is written from: the song's first that is no connector. */
const firstOf = <S extends Pick<SongSection, 'type' | 'connector'>>(
  song: { sections: readonly S[] },
  type: TuneType
): S | undefined => song.sections.find((section) => section.type === type && !section.connector);

/** Whether a written progression plays the chords of `from` (THE_PITCH_WALK §1.6): the same key and the same roles. */
const sharesWalk = (written: Written, from: Written): boolean =>
  written.key === from.key && written.roles.join() === from.roles.join();

/** A written progression as a memo key: its key and roles. */
const keyOf = (written: Written | undefined) =>
  written ? `${written.key}:${written.roles.join('-')}` : '-';

/** The style each tune type is written in (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3): one for every type, so a
 *  caller cannot leave a type to a default (groundwork Q2). */
export type TuneStyles = Record<TuneType, TuneStyle>;

/** A section's character (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3): its own, else its song's. */
export function sectionCharacter(
  song: Pick<Song, 'character'>,
  section: Pick<SongSection, 'character'>
): SongCharacter {
  return section.character ?? song.character;
}

/**
 * The style each tune type of `song` is written in (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3): the style of the
 * character of the type's first section that is no connector (as its tune is written from that section), and the
 * song's for a type it does not play. With a candidate on the song (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3)
 * its type takes the candidate's style, whatever its sections' characters. Takes a song's sections before their
 * connectors are laid in, too: songFrom hands its plans and the pin's candidate, so a song and songTunes' reading of it
 * key the tunes memo alike.
 */
export function songStyles(
  song: Pick<Song, 'character' | 'candidate'> & {
    sections: readonly Pick<SongSection, 'type' | 'connector' | 'character'>[];
  }
): TuneStyles {
  const styleFor = (type: TuneType) => {
    if (song.candidate?.type === type) return song.candidate.style;
    const first = firstOf(song, type);
    return styleOf(first ? sectionCharacter(song, first) : song.character);
  };
  return { verse: styleFor('verse'), chorus: styleFor('chorus'), bridge: styleFor('bridge') };
}

/** Tunes as written, by world, place, and each type's written progression and style: a song keeps its tunes each time
 *  it comes round, and a pinned progression or another style has tunes of its own. Emptied when it reaches
 *  TUNES_MEMO_MAX, as songForm's song memo is. */
const tunesMemo = new Map<string, Partial<Record<TuneType, Tune>>>();
const TUNES_MEMO_MAX = 256;

/**
 * The tunes of the song at `where` (spec §1.4, §1.6): writeTune for the verse, the chorus and the bridge in
 * TUNE_TYPES' order, each on its written progression, in its own style from `styles`, and on the stream
 * `<world>:song:<placeName(place)>:tune:<type>`, the A cells chained in that order. A `candidate`'s type is written on
 * the candidate's stream instead (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3, §1.4); its style is the one
 * `styles` holds for it (songStyles'). A type with no written progression, or one with no roles, is left out of the
 * answer and out of the chain, and its style is not read. Pure and unmemoised: songTunes keeps the memo, so a song and
 * the builder that hands each section its needs (§1.6) write the same tunes.
 */
export function tunesFor(
  where: SongWhere,
  written: Partial<Record<TuneType, Written>>,
  styles: TuneStyles,
  candidate?: Pick<TuneCandidate, 'type' | 'stream'>
): Partial<Record<TuneType, Tune>> {
  const tunes: Partial<Record<TuneType, Tune>> = {};
  const taken: TuneCellName[] = [];
  for (const type of TUNE_TYPES) {
    const from = written[type];
    // A progression of no roles has nothing to write a tune from (a hand-laid song's, never a laid one's).
    if (!from || from.roles.length === 0) continue;
    const stream =
      candidate?.type === type ? candidate.stream : `${where.worldKey}:song:${placeName(where.place)}:tune:${type}`;
    const tune = writeTune(from, styles[type], stream, [...taken]);
    taken.push(tune.A.cells.busy);
    tunes[type] = tune;
  }
  return tunes;
}

/**
 * The written progression each tune type sings in `song`: its first section that is no connector, the one rule every
 * reader of a song's tunes shares (songTunes, songOf's own writing, and the tests).
 */
export function songWrittenByType(song: Song): Partial<Record<TuneType, Written>> {
  const writtenByType: Partial<Record<TuneType, Written>> = {};
  for (const type of TUNE_TYPES) {
    const from = firstOf(song, type)?.written;
    if (from) writtenByType[type] = from;
  }
  return writtenByType;
}

/**
 * The tunes at `where` for each type's written progression and style, tunesFor memoised on all it reads: the world, the
 * place, and each type's written progression with its style's id (groundwork ruling 4), so songOf (which writes the
 * tunes before the sections, §1.6) and the singers that read them share one writing; a copy each call. A type with no
 * written progression keys no style, as tunesFor reads none for it. A `candidate`'s type keys on the candidate's key
 * and its stream instead of its style's id, marked as a candidate's (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md
 * §1.1, §1.3): its record may keep a shipped style's id with other values, so the id alone would hand it another's
 * tunes, or the unpinned song's. The stream is read here and not left to the key (plan Task 11a), as tunesFor writes
 * on it: one key on two streams is two writings. The key still names the style's values (the board's, Task 13).
 */
export function tunesOf(
  where: SongWhere,
  writtenByType: Partial<Record<TuneType, Written>>,
  styles: TuneStyles,
  candidate?: Pick<TuneCandidate, 'type' | 'stream' | 'key'>
): Partial<Record<TuneType, Tune>> {
  const writtenKeys = TUNE_TYPES.map((type) => {
    const written = writtenByType[type];
    if (!written) return keyOf(written);
    const style = candidate?.type === type ? `candidate:${candidate.key}@${candidate.stream}` : styles[type].id;
    return `${keyOf(written)}@${style}`;
  }).join('|');
  const memoKey = `${where.worldKey}|${where.place}|${writtenKeys}`;
  let tunes = tunesMemo.get(memoKey);
  if (!tunes) {
    tunes = tunesFor(where, writtenByType, styles, candidate);
    if (tunesMemo.size >= TUNES_MEMO_MAX) tunesMemo.clear();
    tunesMemo.set(memoKey, tunes);
  }
  return { ...tunes };
}

/**
 * The tunes of `song`'s verse, chorus and bridge at `place` in the world `worldKey` (spec §1.4, §4): tunesOf on the
 * written progression each type sings (songWrittenByType), each in the style its character picks (songStyles). None
 * for a type the song does not play, or whose written progression has no roles.
 */
export function songTunes(
  worldKey: string,
  place: number,
  song: Song
): Partial<Record<TuneType, Tune>> {
  return tunesOf({ worldKey, place }, songWrittenByType(song), songStyles(song), song.candidate);
}

// ========================================
// WHAT A SECTION SINGS (spec §1.8)
// ========================================

/** What a section sings (spec §1.8): the tune, the type it is the tune of, its form, one letter a pass, and the style
 *  the tune was written in (songStyles' for the type), which its readers are handed: never looked up by the tune's id,
 *  as a candidate's tune names Hymn (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3). */
export interface SectionTune {
  type: TuneType;
  tune: Tune;
  form: string;
  style: TuneStyle;
}

const isTuneType = (type: string): type is TuneType =>
  (TUNE_TYPES as readonly string[]).includes(type);

/**
 * What section `index` of `song` sings (spec §1.8):
 * - a verse, a chorus or a bridge: its type's tune in the family's form for its passes; a doubled chorus the form for
 *   half its passes, twice; the ending chorus the form for its own passes;
 * - an intro that plays the chorus's chords (`variant: 'chorus'`): the chorus's idea A, the `answer` family's form for
 *   its passes (`aA` at two);
 * - an outro that plays the section before (`variant: 'before'`): the last letter of the form the last section before
 *   it that is no connector sings, once, on that tune relanded on the outro's own written progression in its style.
 * Nothing for an intro or an outro on a walk of its own, a connector, a variant whose chords are not as many as its
 * tune's (only a pin makes one; Claude's guard), and past the song's last section. The style is songStyles' for the
 * type it sings.
 */
export function sectionTune(
  worldKey: string,
  place: number,
  song: Song,
  index: number
): SectionTune | undefined {
  const section = song.sections[index];
  if (!section || section.connector) return undefined;
  const tunes = songTunes(worldKey, place, song);
  const styles = songStyles(song);
  if (isTuneType(section.type)) {
    const tune = tunes[section.type];
    if (!tune) return undefined;
    const form = section.doubled
      ? formFor(tune.family, section.passes / 2).repeat(2)
      : formFor(tune.family, section.passes);
    return { type: section.type, tune, form, style: styles[section.type] };
  }
  if (section.type === 'intro' && section.variant === 'chorus') {
    const tune = tunes.chorus;
    const from = firstOf(song, 'chorus')?.written;
    // Only on the chorus's own walk (THE_PITCH_WALK §1.6, the intro ruling): on another walk it sings nothing.
    if (!tune || !from || !sharesWalk(section.written, from)) return undefined;
    return { type: 'chorus', tune, form: formFor('answer', section.passes), style: styles.chorus };
  }
  if (section.type === 'outro' && section.variant === 'before') {
    let before = index - 1;
    while (before >= 0 && song.sections[before].connector) before--;
    const borrowed = before < 0 ? undefined : sectionTune(worldKey, place, song, before);
    const from = borrowed ? firstOf(song, borrowed.type)?.written : undefined;
    if (!borrowed || !from || from.roles.length !== section.written.roles.length) return undefined;
    return {
      type: borrowed.type,
      tune: relanded(borrowed.tune, borrowed.style, section.written, from),
      form: borrowed.form.slice(-1),
      style: borrowed.style,
    };
  }
  return undefined;
}

/**
 * What section `section` will sing, read before any chord is built (spec §1.6, "the one count sectionTune makes"): the
 * needs tuneNeeds gives for the tune it sings (sectionTune's cases; unlike sectionTune, a tune-type section whose chord
 * count is not its tune's gets none, as the spec asks). A verse, a chorus or a bridge (the ending and the doubled chorus
 * among them) needs its own tune's ideas A and B at its colours; an intro that plays the chorus needs the chorus's idea
 * A at its colours; an outro that plays `beforeType`'s section needs that tune's ideas A and B relanded on its own
 * chords in that type's style from `styles` (the styles songFrom wrote the tunes in), its last chord nothing (its
 * landing is a core tone, always held).
 * Undefined where the section sings nothing: a connector, an intro or an outro on a walk of its own, a type with no tune,
 * or a section whose chord count is not its tune's written progression's. Otherwise one list a chord, as many as the
 * section's chords. Pure: songFrom calls it on each section's shape (its type, variant, colours, written progression, and
 * its chords read for their count only) before the section's chords are built.
 */
export function sectionNeeds(
  section: Pick<SongSection, 'type' | 'variant' | 'connector' | 'colours' | 'written'> & {
    readonly chords: readonly unknown[];
  },
  tunes: Partial<Record<TuneType, Tune>>,
  writtenByType: Partial<Record<TuneType, Written>>,
  styles: TuneStyles,
  beforeType?: TuneType
): number[][] | undefined {
  if (section.connector) return undefined;
  if (isTuneType(section.type)) {
    const tune = tunes[section.type];
    const from = writtenByType[section.type];
    if (!tune || !from || from.roles.length !== section.chords.length) return undefined;
    return tuneNeeds(tune, from, section.colours, ['A', 'B']);
  }
  if (section.type === 'intro' && section.variant === 'chorus') {
    const tune = tunes.chorus;
    const from = writtenByType.chorus;
    if (!tune || !from || from.roles.length !== section.chords.length) return undefined;
    // An intro that keeps a walk of its own (a pin's chorus, its song's own chorus stays) plays other chords than the tune's.
    if (!sharesWalk(section.written, from)) return undefined;
    return tuneNeeds(tune, from, section.colours, ['A']);
  }
  if (section.type === 'outro' && section.variant === 'before' && beforeType) {
    const tune = tunes[beforeType];
    const from = writtenByType[beforeType];
    if (!tune || !from || from.roles.length !== section.chords.length) return undefined;
    if (section.written.roles.length !== from.roles.length) return undefined;
    // Its last chord comes out [] by construction: the body sounds before the landing chord, and the landings are core
    // tones, always front (so no clear is needed here).
    const again = relanded(tune, styles[beforeType], section.written, from);
    return tuneNeeds(again, section.written, section.colours, ['A', 'B']);
  }
  return undefined;
}

// ========================================
// THE TUNE'S BAR ON A MEASURE (spec §1.6)
// ========================================

/**
 * The bar a laid section's tune plays on `measure` (spec §1.6): `sung` is what the section sings (sectionTune),
 * `section` its written progression and built chords, `laid` its first bar and its hold. The pass is
 * `floor((measure − start) ÷ (holds × hold))` (passIndexOn) and its letter the form's; the chord and the bar inside it,
 * from the chord's first bar, are placeIn's (groundwork §1.6); then tuneBar, in `singer`'s range and development. The
 * tune reads no length: a chord is its 16 slots whatever its length, so on a chord of two holds the tune falls in its
 * first hold and the second is silent. Empty before the section's first bar and past its form (an outro's later
 * passes), and where the tune rests.
 */
export function tuneBarOn(
  sung: SectionTune,
  section: TuneSection,
  laid: Pick<LaidSection, 'start' | 'hold'>,
  measure: number,
  singer?: TuneSinger
): MelodyEvent[] {
  const letter = passLetterOn(sung, section, laid, measure);
  if (!letter) return [];
  const at = { ...placeIn(section, laid, measure), hold: laid.hold };
  return tuneBar(sung.tune, sung.style, letter, section, at, singer);
}

/**
 * The bar the counter-melody plays on `measure` (spec §1.18): the idea the pass's letter sings, as counterBar reads it on
 * `section`'s chords, in the octaves `tuneRange` gives the tune (its singer's), no higher than `ceiling`, the highest
 * octave the one who sings it sings, and no lower than the range's floor (a note under it jumps up an octave where it stays under the tune, else is left out). Counted as tuneBarOn counts a bar (placeIn, the hold), so a long chord's second hold
 * is silent. Empty before the section's first bar and past its form.
 */
export function counterBarOn(
  sung: SectionTune,
  section: TuneSection,
  laid: Pick<LaidSection, 'start' | 'hold'>,
  measure: number,
  tuneRange: readonly [number, number],
  ceiling: number = tuneRange[1]
): MelodyEvent[] {
  const letter = passLetterOn(sung, section, laid, measure);
  if (!letter) return [];
  const at = { ...placeIn(section, laid, measure), hold: laid.hold };
  return counterBar(sung.tune, sung.style, letter, section, at, tuneRange, ceiling);
}

/** The pass `measure` is in, counted from 0 (spec §1.6): `floor((measure − start) ÷ (holds × hold))`, the holds in a
 *  pass its chords' lengths added up (holdsIn, groundwork §1.6; its chord count where none is written). Negative
 *  before the section's first bar. */
export function passIndexOn(section: PlaceSection, laid: Pick<LaidSection, 'start' | 'hold'>, measure: number): number {
  return Math.floor((measure - laid.start) / (holdsIn(section) * laid.hold));
}

/** The letter of the pass `measure` is in (spec §1.6): the form's letter at `passIndexOn`. None before the section's
 *  first bar (the pass is negative) and past its form (an outro's later passes). */
export function passLetterOn(
  sung: SectionTune,
  section: PlaceSection,
  laid: Pick<LaidSection, 'start' | 'hold'>,
  measure: number
): string | undefined {
  return sung.form[passIndexOn(section, laid, measure)];
}

// ========================================
// A FULLER PASS (spec §1.17)
// ========================================

/**
 * Whether `measure` is in a fuller pass (spec §1.17): a pass of a chorus (the ending chorus too) whose first bar rates
 * FULLER_FROM_RATING or over (ratingAt). The pass is counted as tuneBarOn counts it (passIndexOn, the holds in a pass
 * times the hold), and it is fuller on every one of its bars or on none, whatever its later bars rate, so a part added
 * to it comes in on a bar line and goes on the next one. False in any other section (a verse, a bridge, an intro, an
 * outro, a connector), in the gap (no section of the song is at its index) and outside the section's bars.
 */
export function isFullerPass(
  song: Song,
  laid: Pick<LaidSection, 'index' | 'start' | 'bars' | 'hold' | 'map'>,
  measure: number
): boolean {
  const section = song.sections[laid.index];
  if (section?.type !== 'chorus' || measure < laid.start || measure >= laid.start + laid.bars) return false;
  const passBars = holdsIn(section) * laid.hold;
  const first = laid.start + passIndexOn(section, laid, measure) * passBars;
  return (ratingAt(laid, first) ?? 0) >= FULLER_FROM_RATING;
}

// ========================================
// WHAT A SINGER PLAYS ON A BAR (spec §1.12, §1.13)
// ========================================

/** The song a measure's sung bars are read in: the world's key, the song's place in it, and the song. */
export interface SungWorld {
  worldKey: string;
  place: number;
  song: Song;
  /** The tune's position fixed for a listen (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §7.1, ruling 15): `plain` as
   *  written, `busiest` the pass's whole busy count; none, the group in front's fullness leads. The board's pin only. */
  develop?: SongPin['develop'];
}

/** A robot of the roster as the sung bars read it: its id and its development floor. */
export interface SungRobot {
  id: string;
  floor: number;
}

/** What a singer plays on a bar (spec §1.12): the tune's bar, a harmony's or a counter-melody's, or its own melody. */
export type SingerPart = 'tune' | 'harmony' | 'counter' | 'own';

/**
 * What the laid `singer` plays on `measure` of `laid`, in `world` (spec §1.12's table): `tune` where it `sings`;
 * `harmony` or `counter` for a singer laid to add one (`adds`, laid by laySingers from the casting: what the song drew
 * or what the pin's `join` forces) on a fuller pass (isFullerPass) of a chorus another singer sings (spec §1.17, §1.18);
 * else `own`. A song cast `one` has no other singer on its chorus, so lays no `adds`, and neither does a song that drew
 * `none`. `laid` is read whole: the pass is counted from its first bar and its map.
 */
export function singerPartOn(
  world: SungWorld,
  laid: Pick<LaidSection, 'index' | 'start' | 'bars' | 'hold' | 'map' | 'singers'>,
  measure: number,
  singer: LaidSinger
): SingerPart {
  if (singer.sings === true) return 'tune';
  const tuned = laid.singers.some(
    (other) => other.sings === true && other.id !== singer.id && measure >= other.from && measure <= other.to
  );
  return singer.adds && tuned && isFullerPass(world.song, laid, measure) ? singer.adds : 'own';
}

/** The sixteenth a sung bar's note must still be sounding on (spec §1.15): the ninth, the bar's second half. */
const SUNG_FROM_STEP = 9;

/**
 * Whether `measure` of `laid` is a sung bar (spec §1.15): the section's tune, as written, is still sounding at or after
 * the bar's ninth sixteenth. Read at position 0 through tuneBarOn, in the tune's own octaves, so the answer is the
 * song's: the same whoever sings, however they are developed, muted or not. A landing ends at its chord's middle, so
 * the breath's bars are the band's (the landing's own bar at a hold of 1, the bar or two after it from 2). False for a
 * section that sings nothing, the gap, and a measure outside the section's form.
 */
export function isSungBar(
  world: SungWorld,
  laid: Pick<LaidSection, 'index' | 'start' | 'hold'>,
  measure: number
): boolean {
  const sung = sectionTune(world.worldKey, world.place, world.song, laid.index);
  if (!sung) return false;
  const section = world.song.sections[laid.index];
  return tuneBarOn(sung, section, laid, measure).some(
    (event) => event.startStep + (event.sixteenths ?? 1) - 1 >= SUNG_FROM_STEP
  );
}

/**
 * A robot's part on `measure` of `laid` with the room rule applied (spec §1.15, Open Question 21): `partsAt` held on a
 * sung bar (isSungBar) and as it is on any other. The one reader the engine, the `?debug` busy line and the busy run
 * call, so all three read one rule.
 *
 * A singer on an added part (a harmony or a counter-melody: singerPartOn) is read as in front on the bars it plays it,
 * not behind: it is there to be heard with the tune, and the group level that turns a robot behind down by a quarter of
 * its Volume is not for it (Crawford, 2026-12-17: the harmonizing robot was too quiet; "yes"). On its own melody it is
 * behind as partsAt has it. Its fullness, its own melody and its fade are partsAt's.
 */
export function partsOn(
  world: SungWorld,
  laid: Parameters<typeof partsAt>[0] & Pick<LaidSection, 'index' | 'start' | 'bars' | 'hold' | 'map' | 'singers'>,
  measure: number
): ReadonlyMap<string, Part> {
  const parts = new Map(partsAt(laid, measure, isSungBar(world, laid, measure)));
  for (const singer of laid.singers) {
    const part = parts.get(singer.id);
    if (!part?.behind || measure < singer.from || measure > singer.to) continue;
    if (singerPartOn(world, laid, measure, singer) === 'own') continue;
    parts.set(singer.id, { ...part, behind: false });
  }
  return parts;
}

/** No seats: nobody leads, so a section with no singer laid has no voice (sungBarsOn's default). */
const NO_SEATS: ReadonlyMap<string, Seat> = new Map();

/**
 * Each singer's sung bar on `measure`, by robot id (spec §1.12, §1.13): the bar of every singer `laid` has out on it
 * whose part (singerPartOn) is the tune. The bar is the tune's, in TUNE_OCTAVES whatever the singer's own Octave Min
 * and Max (Crawford's at Gate T) and at the singer's own `floor` from `roster`, developed by the group in front's
 * fullness as `parts` has it (positionAtFullness, on the pass's own counts of calm and busy changes from tuneChanges,
 * not the singer's Max Intensity): as written at FULLNESS_AS_WRITTEN, calmer under it and busier over it. An empty bar
 * where the tune rests. A singer on its own melody has none; nor has a robot not laid as a singer, a singer outside its
 * spell, a section that sings nothing or the gap. Reads the laid section's singers: the pin only decides, once a song
 * is laid, who they are and the part they add (castingOf, laySingers).
 *
 * The main singer on a harmony (singerPartOn; spec §1.17) has the harmony's bar: the tune's bar as the singer that sings
 * it sings it on the measure (the same bar as above, developed by the tune singer's part and floor, not the main
 * singer's, which is only checked to be out and in the roster), moved by chairEvents at the
 * role `second` with the main singer's own seeded chair (seatChair), both in TUNE_OCTAVES and along the chord's chord
 * tones, so every note starts and ends with the tune's and where the tune rests the harmony rests. Nothing new is
 * written. With no bar for the tune (its singer has no part or no place in the roster) there is none, and the main
 * singer plays its own melody.
 *
 * The main singer on a counter-melody (singerPartOn; spec §1.18) has the counter-melody's bar (counterBarOn) for the
 * pass's letter, in the harmony's place and under the same conditions: worked out from the tune as written, so the group
 * in front's fullness does not develop it, in the tune's octaves as its singer sings them and no lower than octave 3 (a
 * note that would sit under it jumps up an octave where it still sits under the tune, else is left out: out of the bass),
 * no higher than octave 6.
 *
 * With no singer laid (a world with no freelancer; spec §1.19) the first robot of the group in front that leads its
 * company in `seats` (the measure's, seatsAt) sings the tune instead, as a singer does, and its chairs follow its bar
 * through the registry. Never read where a singer is laid.
 */
export function sungBarsOn(
  world: SungWorld,
  laid: Pick<LaidSection, 'index' | 'start' | 'bars' | 'hold' | 'map' | 'singers' | 'groups'>,
  measure: number,
  parts: ReadonlyMap<string, Part>,
  roster: readonly SungRobot[],
  seats: ReadonlyMap<string, Seat> = NO_SEATS
): Map<string, MelodyEvent[]> {
  const bars = new Map<string, MelodyEvent[]>();
  // Who sings the tune on this bar, and who is on its harmony, before any tune is read: most bars of a section that
  // sings nothing end here.
  const out = laid.singers
    .filter((singer) => measure >= singer.from && measure <= singer.to)
    .map((singer) => ({ singer, part: singerPartOn(world, laid, measure, singer) }));
  const voices = out.filter(({ part }) => part === 'tune').map(({ singer }) => singer.id);
  const harmonies = out.filter(({ part }) => part === 'harmony').map(({ singer }) => singer.id);
  const counters = out.filter(({ part }) => part === 'counter').map(({ singer }) => singer.id);
  if (laid.singers.length === 0) {
    const lead = groupsOutOn(laid, measure)[0]?.ids.find((id) => {
      const seat = seats.get(id);
      return seat?.role === 'lead' && seat.leadId === id;
    });
    if (lead !== undefined) voices.push(lead);
  }
  if (voices.length === 0) return bars;
  const sung = sectionTune(world.worldKey, world.place, world.song, laid.index);
  if (!sung) return bars;
  const section = world.song.sections[laid.index];
  const letter = passLetterOn(sung, section, laid, measure);
  const changes = letter ? tuneChanges(sung.tune, letter) : { calm: 0, busy: 0 };
  /** The tune's position at a voice's fullness, unless the world fixes it (ruling 15). */
  const positionOf = (fullness: number): number =>
    world.develop === 'plain' ? 0 : world.develop === 'busiest' ? changes.busy : positionAtFullness(fullness, changes.busy, changes.calm);
  for (const id of voices) {
    // A voice with no part (never one laid in its spell) or no place in the roster (a robot deleted while its section
    // is laid) has nothing to sing: no default stands in for either.
    const part = parts.get(id);
    const robot = roster.find((r) => r.id === id);
    if (!part || !robot) continue;
    bars.set(
      id,
      tuneBarOn(sung, section, laid, measure, {
        range: TUNE_OCTAVES,
        position: positionOf(part.fullness),
        floor: robot.floor,
      })
    );
  }
  // The added parts, on a bar the tune's singer has one: a singer with no part on the bar or no place in the roster
  // plays its own melody.
  const tuneSinger = laid.singers.find((singer) => singer.sings === true && measure >= singer.from && measure <= singer.to);
  const tune = tuneSinger && bars.get(tuneSinger.id);
  const add = (ids: readonly string[], barOf: (id: string) => MelodyEvent[]) => {
    for (const id of ids) {
      if (parts.has(id) && roster.some((r) => r.id === id)) bars.set(id, barOf(id));
    }
  };
  if (tune) {
    // The harmony: the bar the tune's singer has, moved along the chord's chord tones (spec §1.17).
    add(harmonies, (id) => {
      const chord = section.chords[chordPlaceIn(section, laid, measure)];
      return chairEvents(chord.notes, tune, 'second', seatChair(world.worldKey, id), TUNE_OCTAVES, TUNE_OCTAVES, chord.tones);
    });
    // The counter-melody (spec §1.18): written from the tune, not from the tune singer's bar, so it is as written
    // whatever the group in front's fullness; that bar is only checked to be there.
    add(counters, () => counterBarOn(sung, section, laid, measure, TUNE_OCTAVES, TUNE_OCTAVES[1]));
  }
  return bars;
}

// ========================================
// THE CASTING (spec §1.10)
// ========================================

/** A song's casting (spec §1.10): who sings, and the part its fuller choruses add. */
export interface Casting {
  /** The first draw as drawn, whatever the roster allows of it. */
  drawn: 'one' | 'two' | 'three';
  /** What the roster's freelancers allow of `drawn`: `three` reads as `two` with two of them, every kind as `one` with
   *  one. */
  kind: 'one' | 'two' | 'three';
  /** The second draw, as drawn. */
  join: 'none' | 'harmony' | 'counter';
  /** The robots the casting uses, by cast: the first SINGERS_MAX robots with no company, the first `main`, the second
   *  `chorus` (under `two` and `three`), the third `bridge` (under `three`). Empty with no freelancer. */
  singers: Partial<Record<SingerCast, string>>;
}

/** The castings and the added parts, in the order SINGER_CASTING_ODDS and SINGER_JOIN_ODDS lay them. */
export const CASTING_KINDS = ['one', 'two', 'three'] as const;
export const CASTING_JOINS = ['none', 'harmony', 'counter'] as const;

/** The item of `list` a draw from 0 to 1 lands on, `odds` laid end to end. */
function laidOn<T>(list: readonly T[], odds: readonly number[], draw: number): T {
  let end = 0;
  for (let i = 0; i < list.length - 1; i++) {
    end += odds[i];
    if (draw < end) return list[i];
  }
  return list[list.length - 1];
}

/**
 * Song `place`'s casting in the world `worldKey` (spec §1.10): two draws on the stream
 * `<world>:song:<placeName(place)>:singers`, taken whatever `roster` holds, so a song keeps its casting each time it
 * comes round and a roster change moves nobody's draw: who sings on SINGER_CASTING_ODDS, then the part its fuller
 * choruses add on SINGER_JOIN_ODDS. The singers are the first SINGERS_MAX robots with no company in `roster`, as it
 * stands.
 *
 * The pin (spec §1.13; both draws are still taken, so a pin moves no other song's draw): `cast:<kind>` stands in for the
 * first draw, `drawn` the pin's and `kind` what the freelancers allow of it; `join:<part>` (Task 60) stands in for the
 * second, the casting as drawn; under `sing:<n>` the casting is `one` and its main singer the roster's robot `n`, in a
 * company or not, the song's one voice, and the join as drawn (one voice adds nothing). A `sing` that names no robot of
 * `roster` is read as no pin, and a `cast` or a `join` the form does not know likewise.
 */
export function castingOf(
  worldKey: string,
  place: number,
  roster: readonly CastRobot[],
  pin?: SongPin | null
): Casting {
  const rand = alea(`${worldKey}:song:${placeName(place)}:singers`);
  const draw = laidOn(CASTING_KINDS, SINGER_CASTING_ODDS, rand());
  const joinDrawn = laidOn(CASTING_JOINS, SINGER_JOIN_ODDS, rand());
  const n = pinnedSinger(pin);
  const voice = n === undefined ? undefined : roster[n - 1];
  // One voice adds nothing, so a `join` beside a `sing` is ignored (pinFaults names it) and the join stays as drawn.
  if (voice) return { drawn: 'one', kind: 'one', join: joinDrawn, singers: { main: voice.id } };
  const join = pinnedJoin(pin) ?? joinDrawn;
  const drawn = pinnedCast(pin) ?? draw;
  const free = roster.filter((robot) => robot.companyId === undefined).slice(0, SINGERS_MAX);
  const allowed = CASTING_KINDS[Math.min(CASTING_KINDS.indexOf(drawn), Math.max(free.length, 1) - 1)];
  const singers: Casting['singers'] = {};
  if (free.length > 0) {
    singers.main = free[0].id;
    if (allowed !== 'one') singers.chorus = free[1].id;
    if (allowed === 'three') singers.bridge = free[2].id;
  }
  return { drawn, kind: allowed, join, singers };
}

/**
 * The roster the groups of a song are dealt from: `roster` without the casting's singers, who are laid beside the groups
 * (laySingers) and so are out of them (THE_SINGER Task 37). A freelancer the casting does not use stays in it.
 */
export function dealtRoster<T extends { id: string }>(roster: readonly T[], casting: Casting): T[] {
  const sung = new Set(Object.values(casting.singers));
  return roster.filter((robot) => !sung.has(robot.id));
}

// ========================================
// THE SINGERS LAID (spec §1.10, §1.11)
// ========================================

/** The groups section `index` has out, as CAST_ROWS names them: a borrower's are its neighbour's, as castOf reads them.
 *  Read here, not imported from songForm.ts, which will call this module to lay the singers. */
const rolesOf = (song: Song, index: number): readonly CastRole[] => {
  const section = song.sections[index];
  if (!section) return [];
  const row = CAST_ROWS[section.type];
  if ('borrows' in row) return rolesOf(song, row.borrows === 'next' ? index + 1 : index - 1);
  return row.out;
};

/** The tune type section `index` sings, read from the song alone: sectionTune's type, its conditions the same, without
 *  the tune or its form. Undefined where sectionTune says nothing (laySingers has no world to hand it). */
const tuneTypeOf = (song: Song, index: number): TuneType | undefined => {
  const section = song.sections[index];
  if (!section || section.connector) return undefined;
  if (isTuneType(section.type)) return section.type;
  const lengthOf = (type: TuneType) => firstOf(song, type)?.written.roles.length;
  if (section.type === 'intro' && section.variant === 'chorus') {
    return lengthOf('chorus') === section.written.roles.length ? 'chorus' : undefined;
  }
  if (section.type === 'outro' && section.variant === 'before') {
    let before = index - 1;
    while (before >= 0 && song.sections[before].connector) before--;
    const type = before < 0 ? undefined : tuneTypeOf(song, before);
    return type !== undefined && lengthOf(type) === section.written.roles.length ? type : undefined;
  }
  return undefined;
};

/**
 * The cast that sings section `index`'s tune (spec §1.10's table): a verse's the main singer; a chorus's the main singer
 * under `one`, else the chorus singer; a bridge's the bridge singer under `three`, else the main singer; an intro's the
 * main singer; an outro's whoever sang the section before it (the last section that is no connector). None for the
 * other types, and past the song's last section.
 */
export function tuneSingerOf(casting: Casting, song: Song, index: number): SingerCast | undefined {
  const section = song.sections[index];
  if (!section) return undefined;
  switch (section.type) {
    case 'verse':
      return 'main';
    case 'chorus':
      return casting.kind === 'one' ? 'main' : 'chorus';
    case 'bridge':
      return casting.kind === 'three' ? 'bridge' : 'main';
    case 'intro':
      return 'main';
    case 'outro': {
      let before = index - 1;
      while (before >= 0 && song.sections[before].connector) before--;
      return before < 0 ? undefined : tuneSingerOf(casting, song, before);
    }
    default:
      return undefined;
  }
}

/** The bar a singer that is not the tune's leaves by under a thinning fade (spec §1.11): the first group to go, or
 *  halfway through the section, in whole chords, where the group in front is out alone. */
const leaveBy = (laid: Pick<LaidSection, 'start' | 'bars' | 'hold' | 'groups'>): number => {
  if (laid.groups.length > 1) return Math.min(...laid.groups.map((group) => group.to));
  const chords = laid.bars / laid.hold;
  return laid.start + Math.max(1, Math.round(chords / 2)) * laid.hold - 1;
};

const SINGER_CASTS: readonly SingerCast[] = ['main', 'chorus', 'bridge'];

/**
 * The singers section `index` of `song` has out, each with its spell, the main singer first (spec §1.10, §1.11):
 * - the main singer, for the whole of every section;
 * - the chorus singer (castings two and three), for each section whose players are the chorus's, a borrower's as
 *   CAST_ROWS resolves it: each chorus, the ending chorus and the connectors and outros that borrow its players;
 * - the bridge singer (casting three), for the bridge and the sections that borrow its players.
 * Nobody past the song's last section, which is the break. A spell runs the section's whole length, except under a
 * thinning fade (`laid.ending` 'thin'): the tune's singer stays to the last bar, and any other leaves with the first
 * group to go (leaveBy). Under a master fade every spell is whole. `sings` is set on the singer tuneSingerOf names,
 * where the section sings a tune.
 */
export function laySingers(
  casting: Casting,
  song: Song,
  index: number,
  laid: Pick<LaidSection, 'start' | 'bars' | 'hold' | 'groups' | 'ending'>
): LaidSinger[] {
  if (!song.sections[index] || !casting.singers.main) return [];
  const lays: Record<SingerCast, boolean> = {
    main: true,
    chorus: rolesOf(song, index).includes('chorus'),
    bridge: rolesOf(song, index).includes('bridge'),
  };
  const tuneSinger = tuneSingerOf(casting, song, index);
  const singsTune = tuneTypeOf(song, index) !== undefined;
  const thin = laid.ending === 'thin';
  const out: LaidSinger[] = [];
  for (const cast of SINGER_CASTS) {
    const id = casting.singers[cast];
    if (id === undefined || !lays[cast]) continue;
    const tunes = cast === tuneSinger;
    const to = thin && !tunes ? leaveBy(laid) : laid.start + laid.bars - 1;
    const sings = singsTune && tunes;
    // A song cast one has no other voice to add to; a song that drew none adds nothing.
    const adds = cast === 'main' && casting.kind !== 'one' && casting.join !== 'none' ? casting.join : undefined;
    out.push({
      id,
      cast,
      from: laid.start,
      to,
      ...(sings ? { sings: true as const } : {}),
      ...(adds ? { adds } : {}),
    });
  }
  return out;
}

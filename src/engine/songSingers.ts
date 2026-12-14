// ========================================
// THE SONG'S SINGERS (docs/specs/THE_SINGER.md §1.8, §1.10 to §1.12)
// ========================================
// Pure: what a song's singers sing, worked out from the song alone. Which tune a section sings and, later, the
// casting, the singers' spells and what each plays on a bar. No store, no clock, no Tone, no GSAP; the memo only saves
// writing a tune again. Nothing from songForm.ts at run time (songForm.ts will call this to lay the singers), so every
// reader hands the song in.
import alea from 'alea';
import { outOn } from './sectionGroups';
import { placeName } from './songMap';
import { pinnedCast, pinnedSinger } from './songPin';
import type { CastRobot } from './songForm';
import { tuneBar } from './tuneBars';
import type { TuneSection, TuneSinger } from './tuneBars';
import { formFor, relanded, writeTune } from './tuneMaker';
import type { Tune } from './tuneMaker';
import { SINGERS_MAX, SINGER_CASTING_ODDS, SINGER_JOIN_ODDS, TUNE_OCTAVES } from '../constants';
import type { TuneCellName } from '../data/tuneTables';
import type { MelodyEvent } from '../types/Robot';
import type { LaidSection, SingerCast, Song, SongPin, SongSection, Written } from '../types/song';

// ========================================
// A SONG'S TUNES (spec §1.4, §4)
// ========================================

/** The section types that have a tune of their own (spec §1.8). */
export type TuneType = 'verse' | 'chorus' | 'bridge';

/** The tune types in the order their cells are chained: a verse's A cell is not the chorus's, nor either the
 *  bridge's. */
export const TUNE_TYPES: readonly TuneType[] = ['verse', 'chorus', 'bridge'];

/** The section of `type` a tune is written from: the song's first that is no connector. */
const firstOf = (song: Song, type: TuneType): SongSection | undefined =>
  song.sections.find((section) => section.type === type && !section.connector);

/** A written progression as a memo key: its key and roles. */
const keyOf = (written: Written | undefined) =>
  written ? `${written.key}:${written.roles.join('-')}` : '-';

/** Tunes as written, by world, place and each type's written progression: a song keeps its tunes each time it comes
 *  round, and a pinned progression has tunes of its own. Emptied when it reaches TUNES_MEMO_MAX, as songForm's song
 *  memo is. */
const tunesMemo = new Map<string, Partial<Record<TuneType, Tune>>>();
const TUNES_MEMO_MAX = 256;

/**
 * The tunes of `song`'s verse, chorus and bridge at `place` in the world `worldKey` (spec §1.4, §4): each writeTune on
 * its type's written progression (its first section that is no connector) and the stream
 * `<world>:song:<placeName(place)>:tune:<type>`, the A cells chained verse, chorus, bridge (each the others' `taken`,
 * of the types the song plays). None for a type the song does not play. Memoised on the world, the place and each
 * written progression; a copy each call.
 */
export function songTunes(
  worldKey: string,
  place: number,
  song: Song
): Partial<Record<TuneType, Tune>> {
  const written = TUNE_TYPES.map((type) => firstOf(song, type)?.written);
  const memoKey = `${worldKey}|${place}|${written.map(keyOf).join('|')}`;
  let tunes = tunesMemo.get(memoKey);
  if (!tunes) {
    tunes = {};
    const taken: TuneCellName[] = [];
    TUNE_TYPES.forEach((type, i) => {
      const from = written[i];
      if (!from) return;
      const tune = writeTune(from, `${worldKey}:song:${placeName(place)}:tune:${type}`, [...taken]);
      taken.push(tune.A.cell);
      tunes![type] = tune;
    });
    if (tunesMemo.size >= TUNES_MEMO_MAX) tunesMemo.clear();
    tunesMemo.set(memoKey, tunes);
  }
  return { ...tunes };
}

// ========================================
// WHAT A SECTION SINGS (spec §1.8)
// ========================================

/** What a section sings (spec §1.8): the tune, the type it is the tune of, and its form, one letter a pass. */
export interface SectionTune {
  type: TuneType;
  tune: Tune;
  form: string;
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
 *   it that is no connector sings, once, on that tune relanded on the outro's own written progression.
 * Nothing for an intro or an outro on a walk of its own, a connector, a variant whose chords are not as many as its
 * tune's (only a pin makes one; Claude's guard), and past the song's last section.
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
  const asWritten = (type: TuneType) => firstOf(song, type)?.written.roles.length;
  if (isTuneType(section.type)) {
    const tune = tunes[section.type];
    if (!tune) return undefined;
    const form = section.doubled
      ? formFor(tune.family, section.passes / 2).repeat(2)
      : formFor(tune.family, section.passes);
    return { type: section.type, tune, form };
  }
  if (section.type === 'intro' && section.variant === 'chorus') {
    const tune = tunes.chorus;
    if (!tune || asWritten('chorus') !== section.written.roles.length) return undefined;
    return { type: 'chorus', tune, form: formFor('answer', section.passes) };
  }
  if (section.type === 'outro' && section.variant === 'before') {
    let before = index - 1;
    while (before >= 0 && song.sections[before].connector) before--;
    const borrowed = before < 0 ? undefined : sectionTune(worldKey, place, song, before);
    if (!borrowed || asWritten(borrowed.type) !== section.written.roles.length) return undefined;
    return {
      type: borrowed.type,
      tune: relanded(borrowed.tune, section.written),
      form: borrowed.form.slice(-1),
    };
  }
  return undefined;
}

// ========================================
// THE TUNE'S BAR ON A MEASURE (spec §1.6)
// ========================================

/**
 * The bar a laid section's tune plays on `measure` (spec §1.6): `sung` is what the section sings (sectionTune),
 * `section` its written progression and built chords, `laid` its first bar and its hold. The pass is
 * `floor((measure − start) ÷ (chords × hold))` and its letter the form's; the chord and the bar inside it are counted
 * as chordPlaceIn counts them; then tuneBar, in `singer`'s range and development. Empty before the section's first bar
 * and past its form (an outro's later passes), and where the tune rests.
 */
export function tuneBarOn(
  sung: SectionTune,
  section: TuneSection,
  laid: Pick<LaidSection, 'start' | 'hold'>,
  measure: number,
  singer?: TuneSinger
): MelodyEvent[] {
  const bar = measure - laid.start;
  const chords = section.chords.length;
  // Before the first bar the pass is negative, and a form has no letter there.
  const letter = sung.form[Math.floor(bar / (chords * laid.hold))];
  if (!letter) return [];
  const at = { chord: Math.floor(bar / laid.hold) % chords, bar: bar % laid.hold, hold: laid.hold };
  return tuneBar(sung.tune, letter, section, at, singer);
}

// ========================================
// THE SWITCH'S SUNG BARS (spec §1.13)
// ========================================

/** The song a measure's sung bars are read in: the world's key, the song's place in it, and the song. */
export interface SungWorld {
  worldKey: string;
  place: number;
  song: Song;
}

/** A robot of the roster as the sung bars read it: its id and its development floor. */
export interface SungRobot {
  id: string;
  floor: number;
}

/**
 * Each robot's sung bar on `measure`, by robot id (spec §1.13, the `tune` slice). The pin alone casts: under
 * `sing:<n>` the roster's robot `n` has the tune's bar (tuneBarOn at position 0, in TUNE_OCTAVES whatever its own
 * Octave Min and Max, Crawford's at Gate T; at its own floor) on every bar outOn has it out in a section that sings a
 * tune, and an empty bar where the tune rests. Nobody else; nobody with no pin, or a `sing` that names no robot of
 * `roster` (in order, 1 the first). No casting, guardrail, room or lift.
 */
export function sungBarsOn(
  world: SungWorld,
  laid: Pick<LaidSection, 'index' | 'start' | 'hold' | 'groups'>,
  measure: number,
  roster: readonly SungRobot[],
  pin: SongPin | null | undefined
): Map<string, MelodyEvent[]> {
  const bars = new Map<string, MelodyEvent[]>();
  const n = pinnedSinger(pin);
  const robot = n === undefined ? undefined : roster[n - 1];
  if (!robot || !outOn(laid, measure).includes(robot.id)) return bars;
  const sung = sectionTune(world.worldKey, world.place, world.song, laid.index);
  if (!sung) return bars;
  const singer = { range: TUNE_OCTAVES, position: 0, floor: robot.floor };
  bars.set(robot.id, tuneBarOn(sung, world.song.sections[laid.index], laid, measure, singer));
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

const KINDS = ['one', 'two', 'three'] as const;
const JOINS = ['none', 'harmony', 'counter'] as const;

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
 * first draw, `drawn` the pin's and `kind` what the freelancers allow of it, the join as drawn; under `sing:<n>` the
 * casting is `one` and its main singer the roster's robot `n`, in a company or not, the song's one voice. A `sing` that
 * names no robot of `roster` is read as no pin, and a `cast` that is none of the three likewise.
 */
export function castingOf(
  worldKey: string,
  place: number,
  roster: readonly CastRobot[],
  pin?: SongPin | null
): Casting {
  const rand = alea(`${worldKey}:song:${placeName(place)}:singers`);
  const draw = laidOn(KINDS, SINGER_CASTING_ODDS, rand());
  const join = laidOn(JOINS, SINGER_JOIN_ODDS, rand());
  const n = pinnedSinger(pin);
  const voice = n === undefined ? undefined : roster[n - 1];
  if (voice) return { drawn: 'one', kind: 'one', join, singers: { main: voice.id } };
  const drawn = pinnedCast(pin) ?? draw;
  const free = roster.filter((robot) => robot.companyId === undefined).slice(0, SINGERS_MAX);
  const allowed = KINDS[Math.min(KINDS.indexOf(drawn), Math.max(free.length, 1) - 1)];
  const singers: Casting['singers'] = {};
  if (free.length > 0) {
    singers.main = free[0].id;
    if (allowed !== 'one') singers.chorus = free[1].id;
    if (allowed === 'three') singers.bridge = free[2].id;
  }
  return { drawn, kind: allowed, join, singers };
}

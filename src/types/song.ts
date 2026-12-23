// The song form's types (docs/specs/SONG_FORM.md §4). Tables hold ids and chord-table row numbers only; a section
// laid out on its first bar is plain JSON, live state on the locale like `docking`, never saved, linked or shown.
import type { DialBand, KeyName } from '../data/chordRoles';
import type { TuneStyle } from '../data/tuneStyles';
import type { EighthNotes } from '../engine/harmonySystem';
import type { TuneType } from '../engine/songSingers';

/** The nine section types (spec §1.5). */
export type SectionType =
  | 'intro'
  | 'verseIntro'
  | 'verse'
  | 'verseOutro'
  | 'chorusIntro'
  | 'chorus'
  | 'chorusOutro'
  | 'bridge'
  | 'outro';

/** The four groups a song casts from (spec §1.7). */
export type CastRole = 'verse' | 'chorus' | 'bridge' | 'elsewhere';

/** The way a song map runs from its first point to its last (docs/specs/HOW_BUSY.md §1.3): low to high, one rating
 *  held, or high to low. A theme weights the pick ('song.direction', bandKeys.ts). */
export type SongDirection = 'climb' | 'level' | 'fall';

/** The kind of song a song is (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3): one member in this phase, and the id of
 *  its tune style (tuneStyles.ts's `TUNE_STYLES`, keyed by it). Nothing draws one. */
export type SongCharacter = 'hymn';

/** A written progression (docs/specs/CHORD_GRAMMAR.md §1.3): a key and the roles of chordRoles.ts's table in playing
 *  order, never a letter. Its label is `verse in A · I ii7 V I` (chordWalk.ts's labelOf). */
export interface Written {
  key: KeyName;
  roles: readonly string[];
  /** How long each role's chord is, in holds, one a role (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.6): absent, each
   *  is one. Nothing writes one yet, and it is in no memo key, pin form or label. */
  lengths?: readonly number[];
}

/** One chord of a section, worked out from its role, its key and the chord before (docs/specs/CHORD_GRAMMAR.md §1.9).
 *  Plain JSON; never stored, saved or linked. */
export interface BuiltChord {
  role: string;
  /** As spelt: 'Bm7'. */
  name: string;
  notes: EighthNotes;
  /** Each slot a chord tone (true) or not (false: a passing tone, Task 38b). */
  tones: readonly boolean[];
  /** The order its front slots are laid in (docs/specs/CHORD_GRAMMAR.md §1.16; plan Task 36a): slot i plays the
   *  recipe's slot `order[i]`, `[0, 1, 2, 3, 4]` the recipe's own (root, fifth, third, the colours). */
  order: readonly number[];
  /** The back slots (5 to 7) laid from the tune's reserve (docs/specs/THE_PITCH_WALK.md §1.6; plan Task 1), in order;
   *  absent where none was. */
  reserved?: readonly number[];
  /** The move it came from, for the sweep and the line: 'first pick' or 'vi7 → IV'. */
  from: string;
}

/** A written song order (spec §1.5). */
export interface SongShape {
  id: string;
  sections: readonly SectionType[];
}

/** Who a section type has out (spec §1.7): groups of its own, or the players of the section beside it. */
export type CastRow = { out: readonly CastRole[] } | { borrows: 'next' | 'before' };

/** How a song ends (docs/specs/THE_CATALOGUE.md §1.8): its shape's outro, or the ending chorus thinning or fading. */
export type SongEnding = 'outro' | 'thin' | 'fade';

/** One section of a song as its place drew it (spec §1.6): its type, its written progression and chords, and its
 *  passes. */
export interface SongSection {
  type: SectionType;
  /** Its written progression (docs/specs/CHORD_GRAMMAR.md §1.3): a key and roles. */
  written: Written;
  /** Its chords, built from `written` (CHORD_GRAMMAR §1.9), one a role. */
  chords: readonly BuiltChord[];
  /** A connector (CHORD_GRAMMAR §1.7): why it was written, or `pinned` where the developer's pin forced it (§1.13).
   *  Absent on a drawn section. */
  connector?: 'needed' | 'breath' | 'lifted' | 'borrowed' | 'pinned';
  /** A connector searched between two keys (CHORD_GRAMMAR §1.7): its first `at` roles are read in `from`, the leaving
   *  section's key, and the rest in `written.key`, the arriving section's. `at` may be 0: a path that switches on the
   *  leaving chord itself reads every role in `written.key`, yet keeps the mark, so the HUD and the sweep name both keys
   *  (`verseOutro A→D`) for a connector heard in one. */
  switched?: { from: KeyName; at: number };
  /** An intro that plays its song's chorus, or an outro that plays the section before it ended (CHORD_GRAMMAR §1.8). */
  variant?: 'chorus' | 'before';
  /** An outro whose last role could not be swapped for one that ends (CHORD_GRAMMAR §1.8): the sweep marks it. */
  unended?: true;
  /** A walk that found no cycle and plays `I IV V I` in its key (CHORD_GRAMMAR §1.5, step 4): the sweep marks it. */
  fallback?: true;
  /** Its dial (CHORD_GRAMMAR §1.6, dialOf): the song map in the bands read at its centre by count plus its type's
   *  lean, 0 to 100; a connector's is the dial of the section it leads into. */
  dial: number;
  /** The dial's band (§1.6, bandOf); a pinned band where the developer's pin names one (Task 40a). */
  band: DialBand;
  /** The colours its chords are voiced at (§1.6, §1.9): its band's, one or two by a draw in the mid band, one on an
   *  intro that plays the chorus's; a connector's the section's it leads into. */
  colours: 1 | 2;
  passes: number;
  /** The ending chorus (THE_CATALOGUE §1.10): the song's last section, in place of its outro, thinning or fading. */
  ending?: 'thin' | 'fade';
  /** The last chorus of a song that rolled a doubled chorus (THE_CATALOGUE §1.9): `passes` is already twice the
   *  song's. */
  doubled?: true;
  /** Its own character (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3); absent, its song's (songSingers'
   *  sectionCharacter). Nothing sets one in this phase. */
  character?: SongCharacter;
}

/** A song as the world's key draws it (spec §1.6): its shape, its character, each section's draws, and its ending
 *  (THE_CATALOGUE §1.8). It has no break of its own: the break is the same for every song (THE_CATALOGUE §1.7,
 *  gapBars). */
export interface Song {
  shapeId: string;
  /** The kind of song it is (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.3): it picks its tunes' styles. */
  character: SongCharacter;
  sections: readonly SongSection[];
  ending: SongEnding;
  /** The pin's candidate (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3): its type's tune is written from it, and
   *  every reader of the song's tunes reads it here (songSingers' songStyles). Absent with none. */
  candidate?: TuneCandidate;
}

/** A tune written for a listen on the board (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3): the type it is the
 *  tune of, the whole record it is written from, the stream it is written on, and a key that names its values. Plain
 *  JSON, as the pin it rides on. */
export interface TuneCandidate {
  readonly type: TuneType;
  readonly style: TuneStyle;
  readonly stream: string;
  /** Names the style's values: the tunes memo (songSingers' tunesOf) keys the candidate's type on it and the stream,
   *  so two records of one key on one stream are one writing (docs/tasks/AUDIO_OVERHAUL_LISTENING_BOARD.md Task 11a). */
  readonly key: string;
}

/** One group a section has out (docs/specs/HOW_BUSY.md §1.5): its robots, its spell and how it plays. Plain JSON.
 *  The first of a section's groups is the group in front, out for the whole section. */
export interface LaidGroup {
  /** Its robots, in roster order, from the companies as they stood on the section's first bar. */
  ids: string[];
  /** The measures of the first and last bar of its spell. */
  from: number;
  to: number;
  /** Its share of the total, 1 to GROUP_WEIGHT_MAX (§1.6). */
  weight: number;
  /** A group behind whose companies play their members' own melodies, not by seat (§1.8). */
  own?: true;
  /** A group behind that fades in over this many bars from `from` (§1.10). */
  fadeBars?: number;
}

/** A section as it was laid out on its first bar (spec §1.8). Plain JSON. */
export interface LaidSection {
  /** Its place in the song's shape; one past the last is the gap. */
  index: number;
  /** The measure of its first bar. */
  start: number;
  bars: number;
  /** Bars a chord holds in it: the tempo's, read on its first bar. */
  hold: 1 | 2 | 4;
  /** Its section map (docs/specs/HOW_BUSY.md §1.4): two ratings, or three for a long section, unrounded. Empty in a
   *  gap. */
  map: number[];
  /** How much of a bracket's allowance its groups use (HOW_BUSY §1.6): TAKE_MIN to 1, a borrower's its neighbour's.
   *  0 in a gap, which has no groups. */
  take: number;
  /** The groups it has out, the group in front first (HOW_BUSY §1.5). Empty in a gap. */
  groups: LaidGroup[];
  /** The singers it has out, the main singer first (THE_SINGER Task 34). Empty in a gap, and in a world with no freelancer. */
  singers: LaidSinger[];
  /** The ending chorus's kind (docs/specs/THE_CATALOGUE.md §1.10). */
  ending?: 'thin' | 'fade';
  /** A break that follows a master fade: the song's share stays at 0 through it (THE_CATALOGUE §1.12). */
  faded?: true;
  /** On a break, the index of the section it follows when that is not the song's last, which only a pin's `once`
   *  makes so (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3); absent on every other break and on every section. */
  after?: number;
}

/** The three casts a song's singers take (docs/specs/THE_SINGER.md §1.10): the main singer, the chorus singer and the
 *  bridge singer. */
export type SingerCast = 'main' | 'chorus' | 'bridge';

/** A singer's spell in a laid section (docs/tasks/THE_SINGER.md Task 34). Plain JSON. */
export interface LaidSinger {
  /** The robot that sings. */
  id: string;
  cast: SingerCast;
  /** The measures of the first and last bar of its spell. */
  from: number;
  to: number;
  /** True on the one cast whose voice carries the section's tune (Open Question 19). */
  sings?: true;
  /** The part its song adds on its fuller chorus passes (docs/specs/THE_SINGER.md §1.17), laid with the singer so no
   *  reader draws it again: on the main singer of a song cast two or three that drew one (or whose `?pin=` forces
   *  it); absent where the song adds nothing. */
  adds?: 'harmony' | 'counter';
}

/** What `?pin=` asks for (docs/specs/THE_CATALOGUE.md §1.6), as parsed. Developer-only: never stored, saved, linked
 *  or shown. Nothing in it is checked against the tables: the form ignores what it does not know. */
export interface SongPin {
  /** Section type to its written progression's pin form, `key:roles` (`A:I-ii7-V-I`), both as typed
   *  (docs/specs/CHORD_GRAMMAR.md §1.13). */
  progressions: Readonly<Record<string, string>>;
  /** The ending asked for, as written (`outro`, `thin` or `fade` are the ones the form knows). */
  ending?: string;
  /** Every song with two choruses doubles its last. */
  doubled?: true;
  /** The first part kept that the world can open on: a section type, `'end'` or `'double'`; none when the pin names
   *  only a band, a song or a section. */
  opensOn?: string;
  /** The band every section is laid in, as written (`low`, `mid` or `high` are the ones the form knows;
   *  docs/tasks/CHORD_GRAMMAR.md Task 40a). */
  band?: string;
  /** The song the world opens on, as written (a whole number, 0 the opener; Task 40a). */
  song?: string;
  /** The section of that song the world opens on, as written (a whole number from 1, as the `?debug` song line counts;
   *  Task 40a). */
  section?: string;
  /** The robot that sings, as written: its number in the roster, 1 the first (docs/tasks/THE_SINGER.md Task 19). */
  sing?: string;
  /** The casting every song plays at, as written: `one`, `two` or `three` (docs/tasks/THE_SINGER.md Task 33). */
  cast?: string;
  /** The part every song's fuller choruses add, as written: `none`, `harmony` or `counter` (docs/tasks/THE_SINGER.md
   *  Task 60). Ignored beside a `sing`, a song of one voice. */
  join?: string;
  /** The section playing is followed by its song's break, whichever it is (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md
   *  §1.3): a listen plays one section, once. Never read from `?pin=`; the listening board sets it (setSongPin). */
  once?: true;
  /** A tune written for a listen (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3): its type is written from it in
   *  every song, the other two types in the song's own style. Never read from `?pin=`; the listening board sets it
   *  (setSongPin). */
  candidate?: TuneCandidate;
  /** The singer's tune at a fixed position for a listen (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §7.1, ruling 15):
   *  `plain` as written, `busiest` its pass's whole busy count, on every bar; none, the group in front's fullness
   *  develops it. Never read from `?pin=`; the listening board sets it (setSongPin). */
  develop?: 'plain' | 'busiest';
}

/** Where a world is in its setlist (spec §1.11). Live state like `docking`: never saved, linked or shown. */
export interface SongState {
  /** Songs begun since the world started; 0 is the opener. */
  songIndex: number;
  section: LaidSection;
}

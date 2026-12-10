// The song form's types (docs/specs/SONG_FORM.md §4). Tables hold ids and chord-table row numbers only; a section
// laid out on its first bar is plain JSON, live state on the locale like `docking`, never saved, linked or shown.
import type { DialBand, KeyName } from '../data/chordRoles';
import type { EighthNotes } from '../engine/harmonySystem';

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


/** A written progression (docs/specs/CHORD_GRAMMAR.md §1.3): a key and the roles of chordRoles.ts's table in playing
 *  order, never a letter. Its label is `verse in A · I ii7 V I` (chordWalk.ts's labelOf). */
export interface Written {
  key: KeyName;
  roles: readonly string[];
}

/** A bridge note as it sounds (docs/specs/CHORD_GRAMMAR.md §1.11; plan Task 38d, Crawford 2026-12-10): on the last two
 *  beats of its chord's last bar every note of `plain`'s pitch class sounds as `bridge`. `plain` is the degree without
 *  its sign (`#4`'s fourth), `bridge` the degree itself, each as the key spells it (harmonySystem's bridgeNote). */
export interface BridgeRaise {
  plain: string;
  bridge: string;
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
  /** The raises its last bar plays on its last two beats, where its move out has bridge notes (§1.11; Task 38d). */
  leaving?: readonly BridgeRaise[];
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
   *  lean, 0 to 100; a connector's is the dial of the section it leads into. songOf sets it on every section. */
  dial?: number;
  /** The dial's band (§1.6, bandOf), set with `dial`. */
  band?: DialBand;
  /** The colours its chords are voiced at (§1.6, §1.9): its band's, one or two by a draw in the mid band, one on an
   *  intro that plays the chorus's; a connector's the section's it leads into. Set with `dial`. */
  colours?: 1 | 2;
  /** Its last chord's raises on its last pass (CHORD_GRAMMAR §1.11): the move out to the first chord of the section
   *  after it, where that move has bridge notes. The last chord's own `leaving` is the move round to the first chord
   *  again, played on the passes before. None on a song's last section: the break follows it. */
  leavingOut?: BuiltChord['leaving'];
  passes: number;
  /** The ending chorus (THE_CATALOGUE §1.10): the song's last section, in place of its outro, thinning or fading. */
  ending?: 'thin' | 'fade';
  /** The last chorus of a song that rolled a doubled chorus (THE_CATALOGUE §1.9): `passes` is already twice the
   *  song's. */
  doubled?: true;
}

/** A song as the world's key draws it (spec §1.6): its shape, each section's draws, and its ending (THE_CATALOGUE
 *  §1.8). It has no break of its own: the break is the same for every song (THE_CATALOGUE §1.7, gapBars). */
export interface Song {
  shapeId: string;
  sections: readonly SongSection[];
  ending: SongEnding;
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
  /** The ending chorus's kind (docs/specs/THE_CATALOGUE.md §1.10). */
  ending?: 'thin' | 'fade';
  /** A break that follows a master fade: the song's share stays at 0 through it (THE_CATALOGUE §1.12). */
  faded?: true;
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
  /** The first part kept, which the world opens on: a section type, `'end'` or `'double'`. */
  opensOn: string;
}

/** Where a world is in its setlist (spec §1.11). Live state like `docking`: never saved, linked or shown. */
export interface SongState {
  /** Songs begun since the world started; 0 is the opener. */
  songIndex: number;
  section: LaidSection;
}

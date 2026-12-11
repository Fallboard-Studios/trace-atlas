// ========================================
// THE WALKS AND THE JOINS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7, §1.8)
// ========================================
// What each section type of a song plays, and what is laid between two sections: out of songForm.ts, which lays the
// songs these make. Pure: worked out from the world's key and the song's place, each on a stream of its own. No store,
// no clock, no Tone, no GSAP.
import alea from 'alea';
import {
  BAND_UNTIL_DIAL,
  COLOURS_BY_BAND,
  INTRO_VARIANT_ODDS,
  LONG_PROGRESSION_OVER,
  OUTRO_VARIANT_ODDS,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
  WALK_CHORDS,
  WALK_REDRAWS_MAX,
} from '../constants';
import { KEYS, roleOf } from '../data/chordRoles';
import type { DrawnType, KeyName } from '../data/chordRoles';
import { placeName } from './songMap';
import { breathOf, concrete, connectorOf, connectorTypeOf, keyMove, pick, walkOf } from './chordWalk';
import { voiceChord } from './harmonySystem';
import type { BuiltChord, SectionType, SongSection, SongShape, Written } from '../types/song';

// ========================================
// THE PASSES AND THE DRAWS (docs/specs/SONG_FORM.md §1.4)
// ========================================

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

/** A whole number from `min` to `max`, evenly, on a draw from 0 to 1. */
export const wholeBetween = (min: number, max: number, draw: number): number =>
  Math.min(max, min + Math.floor(draw * (max - min + 1)));

// ========================================
// THE WALKS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7, §1.8)
// ========================================

/** What a song's walks give a section type (CHORD_GRAMMAR §1.5, §1.8): its written progression, and for the intro
 *  and the outro whether it is the variant of another section's, and an outro that could not be ended. */
export interface WalkedType {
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
export function walksFor(worldKey: string, place: number, shape: SongShape): Map<SectionType, WalkedType> {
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

/** The colours every chord is voiced with until the dial (CHORD_GRAMMAR §1.9): BAND_UNTIL_DIAL's one. Read per
 *  section from its band at the plan's Task 33. */
export const COLOURS_UNTIL_DIAL = COLOURS_BY_BAND[BAND_UNTIL_DIAL][0];
/** The colours of an intro that plays the chorus's progression (§1.8): the low band's, whatever the dial says. */
const COLOURS_PLAINER = COLOURS_BY_BAND.low[0];

/**
 * `role` in `key` by the voicing recipe at `colours` (CHORD_GRAMMAR §1.9, voiceChord), its `from` the move from
 * `before`'s role (`vi7 → IV`), or 'first pick' with none. `before`'s notes, where it has them, are handed on for the
 * back slots' lead (the plan's Task 34).
 */
export function chordOf(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  before?: Pick<BuiltChord, 'role'> & Partial<Pick<BuiltChord, 'notes'>>,
): BuiltChord {
  const voiced = voiceChord(role, key, colours, before?.notes ? { notes: before.notes } : undefined);
  return { ...voiced, from: before ? `${before.role} → ${role}` : 'first pick' };
}

/** The chords of `written` at `colours` (CHORD_GRAMMAR §1.9): each role voiced in its key, led from the chord before
 *  it, the first from the last (the cycle; only its role, until the back slots lead at Task 34). */
function chordsOf(written: Written, colours: 1 | 2): BuiltChord[] {
  const { key, roles } = written;
  const chords: BuiltChord[] = [];
  roles.forEach((role, i) => chords.push(chordOf(role, key, colours, chords[i - 1] ?? { role: roles[roles.length - 1] })));
  return chords;
}

/** Where a song is drawn: its world's key and its place in the setlist (0 the opener), which its joins' streams are
 *  keyed on (CHORD_GRAMMAR §1.7). */
export interface SongWhere {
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
 * once, its chords voiced at COLOURS_UNTIL_DIAL, the first led from `a`'s last, each role in the key its reading is in.
 */
function joinBetween(where: SongWhere, a: SongSection, b: SongSection, forced: ReadonlyMap<SectionType, Written>): SongSection | undefined {
  const type = connectorTypeOf(a.type, b.type);
  if (!type) return undefined;
  const typed = forced.get(type);
  if (typed) {
    const chords: BuiltChord[] = [];
    typed.roles.forEach((role, i) =>
      chords.push(chordOf(role, typed.key, COLOURS_UNTIL_DIAL, chords[i - 1] ?? a.chords[a.chords.length - 1])),
    );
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
    chords.push(chordOf(role, key, COLOURS_UNTIL_DIAL, chords[i - 1] ?? a.chords[a.chords.length - 1]));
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
export const joined = (where: SongWhere, sections: readonly SongSection[], forced: ReadonlyMap<SectionType, Written>): SongSection[] =>
  sections.flatMap((section, i) => {
    const next = sections[i + 1];
    const connector = next ? joinBetween(where, section, next, forced) : undefined;
    return connector ? [section, connector] : [section];
  });

/** A section of `type` playing `walked` for `passes` (CHORD_GRAMMAR §1.3, §1.8, §1.9): its written progression, its
 *  chords (plainer on an intro that plays the chorus's), its passes and the intro's or outro's marks. */
export function sectionOf(type: SectionType, walked: WalkedType, passes: number): SongSection {
  // Only an intro is walked as the chorus's variant (walksFor).
  const colours = walked.variant === 'chorus' ? COLOURS_PLAINER : COLOURS_UNTIL_DIAL;
  return {
    type,
    written: walked.written,
    chords: chordsOf(walked.written, colours),
    passes,
    ...(walked.variant ? { variant: walked.variant } : {}),
    ...(walked.unended ? { unended: true as const } : {}),
    ...(walked.fallback ? { fallback: true as const } : {}),
  };
}

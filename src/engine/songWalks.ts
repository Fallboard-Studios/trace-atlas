// ========================================
// THE WALKS AND THE JOINS (docs/specs/CHORD_GRAMMAR.md §1.5, §1.7, §1.8)
// ========================================
// What each section type of a song plays, and what is laid between two sections: out of songForm.ts, which lays the
// songs these make. Pure: worked out from the world's key and the song's place, each on a stream of its own. No store,
// no clock, no Tone, no GSAP.
import alea from 'alea';
import {
  COLOURS_BY_BAND,
  INTRO_VARIANT_ODDS,
  LONG_PROGRESSION_OVER,
  OUTRO_VARIANT_ODDS,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
  SLOT_ORDER_ODDS,
  WALK_CHORDS,
  WALK_REDRAWS_MAX,
} from '../constants';
import { BRIDGE_NOTES, KEYS, roleOf } from '../data/chordRoles';
import type { DialBand, DrawnType, KeyName } from '../data/chordRoles';
import { placeName } from './songMap';
import { breathOf, concrete, connectorOf, connectorTypeOf, keyMove, pick, roleIn, walkOf } from './chordWalk';
import { leavingOf, slotOrder, voiceChord, type BackDraws } from './harmonySystem';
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
  /** The draw, 0 to 1, a section playing it picks its colours on from its band's (COLOURS_BY_BAND; §1.6: the mid
   *  band's one or two), taken on the type's walk stream after its walk. None on an intro that plays the chorus's,
   *  which is plainer whatever its band. */
  colourDraw?: number;
  /** The draw pairs its chords' slot orders are picked on (§1.16, orderDraws; plan Task 36a), one a role. None lays
   *  every chord in the recipe's order. */
  orderDraws?: readonly (readonly [number, number])[];
  /** The draws its chords' back slots are kept and picked on (§1.9, backDraws; plan Task 38a), one set a role. None
   *  keeps nothing and picks each group's first. */
  backDraws?: readonly BackDraws[];
}

/**
 * `count` draw pairs on the order stream `${worldKey}:song:${placeName(place)}:order:${source}` (CHORD_GRAMMAR §1.16;
 * plan Task 36a), one a chord in playing order, each read by slotOrder. `source` is a section type, or a join's
 * `<from>-<to>`: a stream of its own, so no walk, colour, key, pass or join draw moves, and the same source gives the
 * same pairs, the first n of any longer list.
 */
export function orderDraws(worldKey: string, place: number, source: string, count: number): [number, number][] {
  const rand = alea(`${worldKey}:song:${placeName(place)}:order:${source}`);
  return Array.from({ length: count }, () => [rand(), rand()]);
}

/**
 * `count` sets of back-slot draws on the back stream `${worldKey}:song:${placeName(place)}:back:${source}`
 * (CHORD_GRAMMAR §1.9; plan Task 38a), one a chord in playing order, each three pairs (a keep and a pick for slots 5,
 * 6 and 7) read by voiceChord. `source` as orderDraws': a stream of its own, so no other draw moves, the first n of any
 * longer list the same.
 */
export function backDraws(worldKey: string, place: number, source: string, count: number): BackDraws[] {
  const rand = alea(`${worldKey}:song:${placeName(place)}:back:${source}`);
  return Array.from({ length: count }, () => [
    [rand(), rand()],
    [rand(), rand()],
    [rand(), rand()],
  ]);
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
 * A drawn type's walk in `key` in `band` on `rand` (CHORD_GRAMMAR §1.5, §1.6): its chord count, then its walk, a cycle
 * when every pass count the type may draw on that many chords is more than one; drawn again on the same stream, count
 * and walk, while its roles string is one of `others`, up to WALK_REDRAWS_MAX times (then kept). Marked `fallback`
 * where the walk kept is walkOf's fallback. Its colour draw is the stream's next (`colourDraw`).
 */
function walkFor(type: DrawnType, key: KeyName, band: DialBand, rand: () => number, others: readonly string[]): WalkedType {
  let walked: (Written & { fallback?: true }) | undefined;
  for (let tries = 0; tries <= WALK_REDRAWS_MAX && (!walked || others.includes(rolesOf(walked))); tries += 1) {
    const count = chordCount(type, rand());
    const cycle = passChoices(type, count).some((passes) => passes > 1);
    walked = walkOf(type, key, band, count, cycle, rand);
  }
  return { written: plain(walked!), ...(walked!.fallback ? { fallback: true as const } : {}), colourDraw: rand() };
}

/** The bands from the plainest up: the lowest of a type's sections is the one its walk reads (walkBand). */
const BAND_ORDER: readonly DialBand[] = ['low', 'mid', 'high'];

/**
 * The band `type`'s walk and key move read in `shape`, whose sections fall in `bands` one for one (CHORD_GRAMMAR §1.6;
 * the plan's Task 33): the lowest of the bands of the shape's sections of that type, so a walk that two sections of a
 * song share (a type is walked once a song, §1.5) keeps inside each one's band. A section that plays a copy of another
 * type's progression (an intro the chorus's, an outro the section before's, the ending chorus in the outro's place)
 * does not pull the other type's walk down: the copy keeps its source's roles, at its own colours. A type the shape
 * lacks (a bridge walked for the key chain alone, which nothing hears) reads the high band, the whole table.
 */
function walkBand(shape: SongShape, bands: readonly DialBand[], type: SectionType): DialBand {
  const of = shape.sections.flatMap((t, i) => (t === type ? [BAND_ORDER.indexOf(bands[i])] : []));
  return of.length > 0 ? BAND_ORDER[Math.min(...of)] : 'high';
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
 * Each walk and each key move reads its type's band (walkBand of `bands`, the band of each of the shape's sections,
 * §1.6): the chorus's key moves from the verse's by the chorus's band, the bridge's from the chorus's by the bridge's.
 * Each type but an intro that plays the chorus's takes a colour draw on its stream last (`colourDraw`). The verse,
 * chorus and bridge are walked whatever the shape holds. Each type's slot-order draws are on its own order stream
 * (orderDraws), a copy's on its source's: an intro that plays the chorus's on the chorus's, an outro that plays the
 * section before on that section's type's, so a copy swaps and reorders where its source does. Its back-slot draws
 * (backDraws) are on the back stream of the same source.
 */
export function walksFor(
  worldKey: string,
  place: number,
  shape: SongShape,
  bands: readonly DialBand[],
): Map<SectionType, WalkedType> {
  const streamOf = (type: SectionType) => alea(`${worldKey}:song:${placeName(place)}:walk:${type}`);
  const bandOf = (type: SectionType) => walkBand(shape, bands, type);
  const walked = new Map<SectionType, WalkedType>();

  const verseRand = streamOf('verse');
  const verse = walkFor('verse', pick(KEYS, verseRand()), bandOf('verse'), verseRand, []);
  const chorusRand = streamOf('chorus');
  const chorusKey = keyMove(verse.written.key, bandOf('chorus'), chorusRand);
  const chorus = walkFor('chorus', chorusKey, bandOf('chorus'), chorusRand, [rolesOf(verse.written)]);
  const bridgeRand = streamOf('bridge');
  const bridgeKey = keyMove(chorus.written.key, bandOf('bridge'), bridgeRand);
  const bridge = walkFor('bridge', bridgeKey, bandOf('bridge'), bridgeRand, [rolesOf(verse.written), rolesOf(chorus.written)]);
  walked.set('verse', verse).set('chorus', chorus).set('bridge', bridge);

  const introRand = streamOf('intro');
  if (introRand() < INTRO_VARIANT_ODDS) {
    walked.set('intro', { written: plain(chorus.written), variant: 'chorus' });
  } else {
    const after = walked.get(besideIn(shape, 'intro', 1) ?? 'chorus')?.written ?? chorus.written;
    walked.set('intro', walkFor('intro', after.key, bandOf('intro'), introRand, []));
  }

  const outroRand = streamOf('outro');
  const outroAfter = besideIn(shape, 'outro', -1);
  const beforeType = outroAfter && walked.has(outroAfter) ? outroAfter : 'chorus';
  const before = walked.get(beforeType)!.written;
  if (outroRand() < OUTRO_VARIANT_ODDS) {
    walked.set('outro', { ...endedOf(before), variant: 'before', colourDraw: outroRand() });
  } else {
    let own = walkFor('outro', before.key, bandOf('outro'), outroRand, []);
    for (let redraws = 0; redraws < WALK_REDRAWS_MAX && !roleOf(own.written.roles[own.written.roles.length - 1])?.ends; redraws += 1) {
      own = walkFor('outro', before.key, bandOf('outro'), outroRand, []);
    }
    const { colourDraw } = own;
    walked.set('outro', { ...endedOf(own.written), ...(own.fallback ? { fallback: true as const } : {}), colourDraw });
  }
  for (const [type, w] of walked) {
    const source = w.variant === 'chorus' ? 'chorus' : w.variant === 'before' ? beforeType : type;
    const count = w.written.roles.length;
    walked.set(type, { ...w, orderDraws: orderDraws(worldKey, place, source, count), backDraws: backDraws(worldKey, place, source, count) });
  }
  return walked;
}

/** The colours of an intro that plays the chorus's progression (§1.8): the low band's, whatever the dial says. */
const COLOURS_PLAINER = COLOURS_BY_BAND.low[0];

/** The colours a section playing `walked` in `band` is voiced at (CHORD_GRAMMAR §1.6, §1.9): the band's
 *  (COLOURS_BY_BAND), picked on the walk's colour draw where the band admits two (the mid band's one or two); an intro
 *  that plays the chorus's at the low band's, whatever its band. */
export function coloursOf(walked: WalkedType, band: DialBand): 1 | 2 {
  if (walked.variant === 'chorus') return COLOURS_PLAINER;
  return pick(COLOURS_BY_BAND[band], walked.colourDraw ?? 0);
}

/** Where a section stands on the dial (CHORD_GRAMMAR §1.6): its dial and the band it falls in. */
export interface DialReading {
  dial: number;
  band: DialBand;
}

/**
 * `role` in `key` by the voicing recipe at `colours` (CHORD_GRAMMAR §1.9, voiceChord), its `from` the move from
 * `before`'s role (`vi7 → IV`), or 'first pick' with none. On `draws`, its pair from its section's order stream
 * (§1.16, orderDraws), its front is laid in the order slotOrder picks from them and from `before`'s notes; with none,
 * the recipe's. On `back`, its set from the section's back stream (§1.9, backDraws), its back slots keep `before`'s
 * notes where they can and pick the rest; with none, or with `before`'s role alone, nothing is kept.
 */
export function chordOf(
  role: string,
  key: KeyName,
  colours: 1 | 2,
  before?: Pick<BuiltChord, 'role'> & Partial<Pick<BuiltChord, 'notes'>>,
  draws?: readonly [number, number],
  back?: BackDraws,
): BuiltChord {
  const led = before?.notes ? { notes: before.notes } : undefined;
  const order = draws ? slotOrder(role, key, colours, draws, SLOT_ORDER_ODDS, led) : undefined;
  const voiced = voiceChord(role, key, colours, led, order, back);
  return { ...voiced, from: before ? `${before.role} → ${role}` : 'first pick' };
}

/**
 * The chords of `written` at `colours` (CHORD_GRAMMAR §1.9), each on its pair of `draws` (§1.16; none, the recipe's
 * order) and its set of `backs` (§1.9; none, nothing kept): each role voiced in its key, its back slots kept from the
 * chord before it and its front's order picked from it, the first's from the last (the cycle, so a pass flows into
 * the next). The first keeps from a last that was itself led from it, so the cycle is gone round again, from the first
 * as the last leads it, until the first comes back as it went in, front and back; the first is then the one led from
 * the last (at one colour two orders can lay the same notes, the third twice, so its order is the last's pick). A cycle
 * whose keeps or orders keep turning comes back instead to a first it has already been, and never settles: its first
 * chord is voiced as with no chord before (nothing kept; its order and its picks on its draws alone), the rest led from
 * it.
 */
function chordsOf(written: Written, colours: 1 | 2, draws?: WalkedType['orderDraws'], backs?: WalkedType['backDraws']): BuiltChord[] {
  const { key, roles } = written;
  const ledFrom = (first: BuiltChord) => {
    const chords = [first];
    roles.slice(1).forEach((role, i) => chords.push(chordOf(role, key, colours, chords[i], draws?.[i + 1], backs?.[i + 1])));
    return chords;
  };
  const plain = ledFrom(chordOf(roles[0], key, colours, { role: roles[roles.length - 1] }, draws?.[0], backs?.[0]));
  const been = new Set<string>();
  for (let chords = plain; ; ) {
    const went = chords[0].notes.join(' ');
    been.add(went);
    const first = chordOf(roles[0], key, colours, chords[chords.length - 1], draws?.[0], backs?.[0]);
    const back = first.notes.join(' ');
    if (back === went) return [first, ...chords.slice(1)];
    if (been.has(back)) return plain;
    chords = ledFrom(first);
  }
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
 * same connector), and at a direct join breathOf on the same stream, each in `b`'s band (§1.6: the search's distance
 * and the breath's odds are the arriving section's). A connector plays once, at `b`'s dial, band and colours, the
 * first chord led from `a`'s last, each role in the key its reading is in. Its slot orders are drawn on the join's own
 * order stream, `<fromType>-<toType>` (§1.16, orderDraws), a pinned one's on its type's; its back slots on the back
 * stream of the same name (§1.9, backDraws).
 */
function joinBetween(where: SongWhere, a: SongSection, b: SongSection, forced: ReadonlyMap<SectionType, Written>): SongSection | undefined {
  const type = connectorTypeOf(a.type, b.type);
  if (!type) return undefined;
  const band = b.band!;
  const colours = b.colours!;
  const reading = { dial: b.dial!, band, colours };
  const typed = forced.get(type);
  if (typed) {
    const chords: BuiltChord[] = [];
    const draws = orderDraws(where.worldKey, where.place, type, typed.roles.length);
    const backs = backDraws(where.worldKey, where.place, type, typed.roles.length);
    typed.roles.forEach((role, i) =>
      chords.push(chordOf(role, typed.key, colours, chords[i - 1] ?? a.chords[a.chords.length - 1], draws[i], backs[i])),
    );
    return { type, written: { key: typed.key, roles: [...typed.roles] }, chords, connector: 'pinned', passes: 1, ...reading };
  }
  const rand = alea(`${where.worldKey}:song:${placeName(where.place)}:join:${a.type}-${b.type}`);
  const from = a.written.key;
  const to = b.written.key;
  const leaving = concrete(a.written.roles[a.written.roles.length - 1], from);
  const arriving = concrete(b.written.roles[0], to);
  const found =
    connectorOf(leaving, from, arriving, to, band, rand, b.written.roles.slice(-2)) ?? breathOf(arriving, to, band, rand);
  if (!found) return undefined;
  const { written, why, switchAt } = found;
  const chords: BuiltChord[] = [];
  const draws = orderDraws(where.worldKey, where.place, `${a.type}-${b.type}`, written.roles.length);
  const backs = backDraws(where.worldKey, where.place, `${a.type}-${b.type}`, written.roles.length);
  written.roles.forEach((role, i) => {
    const key = switchAt !== undefined && i < switchAt ? from : to;
    chords.push(chordOf(role, key, colours, chords[i - 1] ?? a.chords[a.chords.length - 1], draws[i], backs[i]));
  });
  return {
    type,
    written: { key: written.key, roles: [...written.roles] },
    chords,
    connector: why,
    passes: 1,
    ...(switchAt !== undefined ? { switched: { from, at: switchAt } } : {}),
    ...reading,
  };
}

/** `sections` with each join's connector laid between its two sections (joinBetween), `forced` the pin's. */
export const joined = (where: SongWhere, sections: readonly SongSection[], forced: ReadonlyMap<SectionType, Written>): SongSection[] =>
  sections.flatMap((section, i) => {
    const next = sections[i + 1];
    const connector = next ? joinBetween(where, section, next, forced) : undefined;
    return connector ? [section, connector] : [section];
  });

/** The key chord `c` of `section` is read in: a connector that switched reads its first `at` roles in the leaving key
 *  (SongSection.switched), every other chord in the section's. */
const keyOfChord = (section: SongSection, c: number): KeyName =>
  section.switched && c < section.switched.at ? section.switched.from : section.written.key;

/**
 * Each chord of `sections`, a song's in playing order (connectors laid), with its raises (CHORD_GRAMMAR §1.11, plan
 * Task 38d, leavingOf): the notes its last bar raises on its last two beats where its move out has bridge notes, in
 * its section's band. The move out is
 * to the next chord of its section; from the last chord, round to the first (its `leaving`, set where another pass
 * follows) and, on the last pass, to the first chord of the section after (the section's `leavingOut`; none past the
 * song's last section, where the break follows). The chord moved to is named as a role of the key the chord leaving is
 * read in (roleIn; none where it is no role of it), so a move into another key is read in the key being left. A new
 * list; a section given a row, and each chord given one, is a copy, and the rest are handed back as they are.
 */
export function withLeaving(sections: readonly SongSection[]): SongSection[] {
  return sections.map((section, i) => {
    const { chords, band } = section;
    const last = chords.length - 1;
    const toward = (c: number, to: SongSection | undefined, at: number): BuiltChord['leaving'] => {
      // Most chords leave from no move of the column: they are passed over before any key is read (songOf's cost).
      if (!band || !to || !LEAVING_ROLES.has(chords[c].role)) return undefined;
      const key = keyOfChord(section, c);
      const toKey = keyOfChord(to, at);
      // In one key the role is its own name (no two roles share a degree and a quality, chordRoles.test.ts).
      const next = toKey === key ? to.chords[at].role : roleIn(concrete(to.chords[at].role, toKey), key)?.name;
      return next === undefined ? undefined : leavingOf(chords[c], key, next, band);
    };
    let rows = false;
    const led = chords.map((chord, c) => {
      const leaving = c < last ? toward(c, section, c + 1) : section.passes > 1 ? toward(c, section, 0) : undefined;
      if (!leaving) return chord;
      rows = true;
      return { ...chord, leaving };
    });
    const leavingOut = toward(last, sections[i + 1], 0);
    if (!rows && !leavingOut) return section;
    return { ...section, chords: led, ...(leavingOut ? { leavingOut } : {}) };
  });
}

/** The roles a move of the bridge column leaves from (BRIDGE_NOTES, `from>to`): only their chords can have raises. */
const LEAVING_ROLES: ReadonlySet<string> = new Set(Object.keys(BRIDGE_NOTES).map((move) => move.split('>')[0]));

/** A section of `type` playing `walked` for `passes` at `at` on the dial (CHORD_GRAMMAR §1.3, §1.6, §1.8, §1.9): its
 *  written progression, its chords at its colours (coloursOf: its band's, plainer on an intro that plays the
 *  chorus's) in the slot orders its draws pick (§1.16), its passes, its dial, band and colours, and the intro's or
 *  outro's marks. */
export function sectionOf(type: SectionType, walked: WalkedType, passes: number, at: DialReading): SongSection {
  const colours = coloursOf(walked, at.band);
  return {
    type,
    written: walked.written,
    chords: chordsOf(walked.written, colours, walked.orderDraws, walked.backDraws),
    passes,
    dial: at.dial,
    band: at.band,
    colours,
    ...(walked.variant ? { variant: walked.variant } : {}),
    ...(walked.unended ? { unended: true as const } : {}),
    ...(walked.fallback ? { fallback: true as const } : {}),
  };
}

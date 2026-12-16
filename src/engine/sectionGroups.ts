// ========================================
// A SECTION'S GROUPS (docs/specs/HOW_BUSY.md §1.5 to §1.10)
// ========================================
// Who a section has out, when, and how each group plays on a bar. Pure: the song's groups come in as lists of robot
// ids, and everything read on a bar is a function of the laid section and the measure. No store, no clock, no Tone, no
// GSAP, and no songForm.ts (which reads this module).
import alea from 'alea';
import { placeName, ratingAt, sectionDraws } from './songMap';
import {
  ALLOWANCE_AT_66,
  ALLOWANCE_AT_75,
  BEATS_PER_MEASURE,
  ENDING_FADE_CURVE,
  FULLNESS_AS_WRITTEN,
  GROUP_WEIGHT_MAX,
  JOIN_FADE_ODDS,
  JOIN_FADE_SECONDS,
  OWN_ODDS_MAX,
  OWN_ODDS_MIN,
  RATING_BRACKETS,
  SPELL_EDGE_SECONDS,
  SPELL_MIN_SECONDS,
  TAKE_MIN,
} from '../constants';
import type { LaidGroup, LaidSection, LaidSinger, SectionType } from '../types/song';

// ========================================
// FULLNESS: THE TABLE AS ARITHMETIC (§1.6)
// ========================================

const [, ALLOWANCE_FROM, ALLOWANCE_HALF_AT, CLIMB_FROM] = RATING_BRACKETS;

/** How much more than the rating the groups out add up to at a take of 1, for a rating up to 75 (§1.6, A9): none to
 *  50, then a straight line to ALLOWANCE_AT_66 at 66 and on to ALLOWANCE_AT_75 at 75. */
function allowanceAt(rating: number): number {
  if (rating <= ALLOWANCE_FROM) return 0;
  if (rating <= ALLOWANCE_HALF_AT) return (ALLOWANCE_AT_66 * (rating - ALLOWANCE_FROM)) / (ALLOWANCE_HALF_AT - ALLOWANCE_FROM);
  const along = (rating - ALLOWANCE_HALF_AT) / (CLIMB_FROM - ALLOWANCE_HALF_AT);
  return ALLOWANCE_AT_66 + (ALLOWANCE_AT_75 - ALLOWANCE_AT_66) * along;
}

/**
 * The fullness of each group out at `rating`, in the order of `weights` (§1.6): Crawford's table as arithmetic.
 *
 * One group plays the rating. Two or more share a total by weight: up to 50 the total is the rating; from 50 to 75 it
 * is the rating times one plus the allowance times `take`, the allowance growing in a straight line from none at 50 to
 * ALLOWANCE_AT_66 at 66 and ALLOWANCE_AT_75 at 75 (A9, A10). Over 75 each group climbs in a straight line from where it
 * stands at 75 to 100. No group is over 100.
 *
 * A weight of 0 (a group not yet faded in, A12) takes nothing and leaves the others what they share without it; a
 * group's weight counts only while it is over 0. Unrounded: 0 to 100.
 */
export function groupFullness(rating: number, weights: readonly number[], take: number): number[] {
  const shares = weights.filter((weight) => weight > 0);
  if (shares.length === 1) return weights.map((weight) => (weight > 0 ? rating : 0));

  const whole = shares.reduce((total, weight) => total + weight, 0);
  const sharedAt = (at: number) => {
    const total = at * (1 + allowanceAt(at) * take);
    return weights.map((weight) => (weight > 0 ? Math.min(100, (total * weight) / whole) : 0));
  };
  if (rating <= CLIMB_FROM) return sharedAt(rating);
  const along = (rating - CLIMB_FROM) / (100 - CLIMB_FROM);
  return sharedAt(CLIMB_FROM).map((at, i) => (weights[i] > 0 ? Math.min(100, at + (100 - at) * along) : 0));
}

// ========================================
// A SECTION'S GROUPS AND THEIR SPELLS (§1.5)
// ========================================

/** `seconds` in whole bars at `bpm` (§1.5), rounded up as the recall lead is (robotSystems.ts's recallLeadBars, which
 *  this module cannot import), so a spell's edge in bars is never shorter than its seconds. */
export function barsFor(seconds: number, bpm: number): number {
  return Math.ceil((seconds * bpm) / (BEATS_PER_MEASURE * 60));
}

/** A section type's roll for a whole song (§1.5, §1.6, A6, A7, A10, A11): every section of that type in the song
 *  brings its groups out the same way. */
export interface TypeRoll {
  /** The groups behind in the order they come out, each by its place among the song's groups behind (0 to 2). */
  order: readonly number[];
  /** The join ratings of the first, second and third to come out: inside 34 to 50, 51 to 66 and 67 to 75. */
  joins: readonly number[];
  /** The group in front's weight: the largest of the four drawn (A11). */
  front: number;
  /** The weights of the first, second and third to come out: the other three, in the order drawn. */
  behind: readonly number[];
  /** How much of a bracket's allowance the groups use, TAKE_MIN to 1 (A10). */
  take: number;
}

/** A whole number from `min` to `max`, evenly, on a draw from 0 to 1. */
const wholeBetween = (min: number, max: number, draw: number): number => Math.min(max, min + Math.floor(draw * (max - min + 1)));

const typeRolls = new Map<string, TypeRoll>();

/**
 * The roll of section type `type` in the song at `place` (§4's table): the eleven draws of its own stream, taken
 * whatever the song's groups. Three for the order of the groups behind (each takes one, the lowest comes out first),
 * three for their join ratings (one inside each bracket from 34 to 75, RATING_BRACKETS), four weights from 1 to
 * GROUP_WEIGHT_MAX (the group in front takes the largest, the groups behind the other three as drawn), and the take.
 * Memoised; frozen.
 */
export function typeRollOf(worldKey: string, place: number, type: SectionType): TypeRoll {
  const stream = `${worldKey}:busy:${placeName(place)}:type:${type}`;
  const memo = typeRolls.get(stream);
  if (memo) return memo;

  const rand = alea(stream);
  const draws = Array.from({ length: 11 }, () => rand());
  const order = [0, 1, 2].sort((a, b) => draws[a] - draws[b]);
  const joins = [0, 1, 2].map((k) => wholeBetween(RATING_BRACKETS[k] + 1, RATING_BRACKETS[k + 1], draws[3 + k]));
  const weights = draws.slice(6, 10).map((draw) => 1 + draw * (GROUP_WEIGHT_MAX - 1));
  const largest = weights.indexOf(Math.max(...weights));
  const roll: TypeRoll = Object.freeze({
    order: Object.freeze(order),
    joins: Object.freeze(joins),
    front: weights[largest],
    behind: Object.freeze(weights.filter((_, i) => i !== largest)),
    take: TAKE_MIN + draws[10] * (1 - TAKE_MIN),
  });
  typeRolls.set(stream, roll);
  return roll;
}

/** What layGroups reads of a section with a group of its own (§1.5). */
export interface GroupsInput {
  worldKey: string;
  /** The song's place in the setlist (songForm.ts's songPlace). */
  place: number;
  /** The section's place in the song: its own stream (songMap.ts's sectionDraws), which its groups' rolls read. */
  index: number;
  type: SectionType;
  /** Its first bar's measure, its bars and its map (songMap.ts). */
  start: number;
  bars: number;
  map: readonly number[];
  /** The tempo on its first bar. */
  bpm: number;
  /** The song's groups, the section's own first (songForm.ts's songGroups with the section). */
  groups: readonly (readonly string[])[];
  /** The groups out on the last bar of the section it follows (docs/tasks/CHORD_GRAMMAR.md Task 40b), in their laid
   *  order: none, or empty, for a song's first section. */
  held?: readonly (readonly string[])[];
}

/** The tops of the brackets a rating can be in (§1.8): 0 to 33, 34 to 50, 51 to 66, 67 to 75 and 76 to 100. */
export const BRACKET_TOPS: readonly number[] = [...RATING_BRACKETS, 100];

/** The bracket a whole-number rating is in, by its index in BRACKET_TOPS. */
export const bracketOf = (rating: number): number => BRACKET_TOPS.findIndex((top) => rating <= top);

/** The first rating of bracket `bracket`. */
export const bracketFloor = (bracket: number): number => (bracket > 0 ? BRACKET_TOPS[bracket - 1] + 1 : 0);

/** Where `rating` sits in its bracket, 0 at its floor and 1 at its top, a straight line between (§1.8). */
export function placeInBracket(rating: number): number {
  const bracket = bracketOf(rating);
  return (rating - bracketFloor(bracket)) / (BRACKET_TOPS[bracket] - bracketFloor(bracket));
}

/** The odds a group behind plays its members' own melodies at `rating` (§1.8): OWN_ODDS_MIN at the floor of the
 *  bracket the rating is in, OWN_ODDS_MAX at its top, a straight line between. */
function ownOddsAt(rating: number): number {
  return OWN_ODDS_MIN + (OWN_ODDS_MAX - OWN_ODDS_MIN) * placeInBracket(rating);
}

/** A fade in's bars at `bpm` for a spell of `spellBars` (§1.10): JOIN_FADE_SECONDS to the nearest bar, at least one,
 *  at most half the spell. With the first cuts the half never binds (a partway spell is 36 seconds or more). */
export function fadeBarsFor(bpm: number, spellBars: number): number {
  const bars = Math.round((JOIN_FADE_SECONDS * bpm) / (BEATS_PER_MEASURE * 60));
  return Math.max(1, Math.min(bars, Math.floor(spellBars / 2)));
}

/**
 * A section's groups and the take (§1.5): the group in front first, out for the whole section with the largest weight
 * (A11); then each group behind in its type's order, with that order's join rating and weight. A group behind is
 * wanted on every bar whose rating (ratingAt on the section's map) is at or over its join rating, and has one spell
 * from the first bar it is wanted on to the last, played through any dip between. A spell that would start within
 * SPELL_EDGE_SECONDS of the section's first bar starts on it, and one that would end within it of the last bar ends on
 * it, both in bars at `bpm`. A spell with an edge partway and shorter than SPELL_MIN_SECONDS is dropped; one that
 * covers the section is kept, however short. A group never wanted is not laid, so a song of three groups lays at most
 * three. Each group's robots are a copy.
 *
 * Each group behind takes two rolls from the section's own stream (sectionDraws, draws 3 to 8), by its place in the
 * order of coming out, so the same draws whichever groups the song has, and used or not (§1.8, §1.10, A15). It is
 * `own` when its own roll is under the odds at the rating on its spell's first bar (ownOddsAt). It fades in when it
 * joins partway and its fade roll is under JOIN_FADE_ODDS, over fadeBarsFor's bars. A group out from the first bar,
 * and the group in front, never fade; the group in front is never `own`. Either is left out, not false or 0, where it
 * does not apply.
 *
 * **The group before plays on** (docs/tasks/CHORD_GRAMMAR.md Task 40b): where no robot of the groups `held` (out on
 * the last bar of the section it follows) is out on this section's first bar, the first held group that shares a robot
 * with a group behind keeps that group behind out. It is wanted on the section's first SPELL_MIN_SECONDS in bars
 * besides the bars its join rating wants it on, so its one spell starts on the first bar, runs at least that long and
 * is squared to the last bar as any spell: never dropped, never fading in. So no join inside a song empties.
 */
export function layGroups(input: GroupsInput): { groups: LaidGroup[]; take: number } {
  const roll = typeRollOf(input.worldKey, input.place, input.type);
  const draws = sectionDraws(input.worldKey, input.place, input.index);
  const [front, ...behind] = input.groups;
  if (!front) return { groups: [], take: roll.take };

  const first = input.start;
  const last = input.start + input.bars - 1;
  const lead = barsFor(SPELL_EDGE_SECONDS, input.bpm);
  const least = barsFor(SPELL_MIN_SECONDS, input.bpm);
  const ratings = Array.from({ length: input.bars }, (_, bar) => ratingAt(input, first + bar));

  /** The group behind that comes out k-th, and its spell: from the first bar it is wanted on to the last, squared to
   *  the section's ends, or none where it is never wanted or the spell is dropped. One that plays on is wanted on the
   *  first `least` bars too. */
  const inOrder = roll.order.filter((at) => at < behind.length).map((at) => behind[at]);
  const spellFor = (k: number, playsOn: boolean): { from: number; to: number } | undefined => {
    const wanted = (bar: number) => (playsOn && bar < least) || (ratings[bar] !== undefined && ratings[bar] >= roll.joins[k]);
    const firstWanted = ratings.findIndex((_, bar) => wanted(bar));
    if (firstWanted < 0) return undefined;
    let lastWanted = ratings.length - 1;
    while (lastWanted > firstWanted && !wanted(lastWanted)) lastWanted -= 1;
    const from = firstWanted < lead ? first : first + firstWanted;
    const to = input.bars - 1 - lastWanted < lead ? last : first + lastWanted;
    const partway = from > first || to < last;
    return partway && to - from + 1 < least ? undefined : { from, to };
  };
  const spells = inOrder.map((_, k) => spellFor(k, false));
  const playsOn = playingOn(input.held ?? [], [front, ...inOrder.filter((_, k) => spells[k]?.from === first)], inOrder);
  if (playsOn >= 0) spells[playsOn] = spellFor(playsOn, true);

  const groups: LaidGroup[] = [{ ids: [...front], from: first, to: last, weight: roll.front }];
  inOrder.forEach((ids, k) => {
    const spell = spells[k];
    if (!spell) return;
    const { from, to } = spell;
    const own = draws[6 + k] < ownOddsAt(ratings[from - first] ?? 0);
    const fades = from > first && draws[3 + k] < JOIN_FADE_ODDS;
    groups.push({
      ids: [...ids],
      from,
      to,
      weight: roll.behind[k],
      ...(own ? { own: true as const } : {}),
      ...(fades ? { fadeBars: fadeBarsFor(input.bpm, to - from + 1) } : {}),
    });
  });
  return { groups, take: roll.take };
}

/**
 * Which group behind plays on from the section before (Task 40b), by its place in the order of coming out, or -1:
 * none where `held` is empty or a robot of it is in a group out on the first bar (`outFirst`), else the first held
 * group that shares a robot with one of the groups behind (`inOrder`), that group.
 */
function playingOn(held: readonly (readonly string[])[], outFirst: readonly (readonly string[])[], inOrder: readonly (readonly string[])[]): number {
  const heldIds = new Set(held.flat());
  if (outFirst.some((ids) => ids.some((id) => heldIds.has(id)))) return -1;
  for (const group of held) {
    const k = inOrder.findIndex((ids) => ids.some((id) => group.includes(id)));
    if (k >= 0) return k;
  }
  return -1;
}

// ========================================
// WHO IS OUT ON A BAR, AND A BORROWER'S GROUPS (§1.5, A8)
// ========================================

/** What these read of a laid section: its groups, and for a neighbour its first bar and its bars. songForm.ts's
 *  LaidSection fits it. */
interface Grouped {
  start: number;
  bars: number;
  groups: readonly LaidGroup[];
}

/** The laid groups out on `measure` (§1.5): those whose spell holds it, in their laid order, so the group in front
 *  first. None outside the section, and none in a gap. Reads the section's groups alone. */
export function groupsOutOn(section: Pick<Grouped, 'groups'>, measure: number): LaidGroup[] {
  return section.groups.filter((group) => group.from <= measure && measure <= group.to);
}

/** The laid singers out on `measure` (THE_SINGER Task 35): those whose spell holds it, in their laid order, the main
 *  singer first. A robot laid for two casts shows once for each. `singers` is optional, so a section of groups alone
 *  reads. */
export function singersOutOn(section: { singers?: readonly LaidSinger[] }, measure: number): LaidSinger[] {
  return (section.singers ?? []).filter((s) => s.from <= measure && measure <= s.to);
}

/** The robots out on `measure` (§1.5): groupsOutOn's, each once, the group in front's first; then the singers out on it
 *  (singersOutOn), the main singer first as laid. */
export function outOn(section: Pick<Grouped, 'groups'> & { singers?: readonly LaidSinger[] }, measure: number): string[] {
  const singing = singersOutOn(section, measure).map((s) => s.id);
  return [...new Set([...groupsOutOn(section, measure).flatMap((group) => group.ids), ...singing])];
}

/**
 * A borrower's groups (§1.5, A8): the groups `neighbour` has out on its last bar for a `'before'` borrower, on its
 * first for a `'next'`, each out for the borrower's whole length (`bars` from `start`) with its order, its weight and
 * its `own` kept, and no fade: so nobody goes home for a small section, and a song that ends full ends with everyone. A
 * group that left the neighbour partway is not out on its last bar and stays home. A copy of each group's robots.
 * Reads the neighbour's groups, first bar and bars, nothing else.
 */
export function borrowGroups(neighbour: Grouped, borrows: 'before' | 'next', start: number, bars: number): LaidGroup[] {
  const edge = borrows === 'before' ? neighbour.start + neighbour.bars - 1 : neighbour.start;
  return groupsOutOn(neighbour, edge).map((group) => ({
    ids: [...group.ids],
    from: start,
    to: start + bars - 1,
    weight: group.weight,
    ...(group.own ? { own: true as const } : {}),
  }));
}

/**
 * The ending chorus's groups (docs/specs/THE_CATALOGUE.md §1.10 to §1.12): the groups `before` has out on its last bar,
 * each with its order, its weight and its `own`, and no fade in. Nobody comes out for an ending.
 *
 * Under `'fade'` each is out for the whole section, `bars` from `start`. Under `'thin'` the group in front is, and of
 * the G groups out, group k (0 in front) plays through chord round(chords × (G − k) ÷ G) of the section, at least the
 * first, where chords is `bars` ÷ `hold`: so the last laid leaves first, each on a chord change, evenly spaced. A copy
 * of each group's robots. Reads `before`'s groups, first bar and bars, nothing else.
 */
export function endingGroups(before: Grouped, kind: 'thin' | 'fade', start: number, bars: number, hold: number): LaidGroup[] {
  const out = groupsOutOn(before, before.start + before.bars - 1);
  const chords = bars / hold;
  return out.map((group, k) => {
    const through = kind === 'fade' ? chords : Math.max(1, Math.round((chords * (out.length - k)) / out.length));
    return {
      ids: [...group.ids],
      from: start,
      to: start + through * hold - 1,
      weight: group.weight,
      ...(group.own ? { own: true as const } : {}),
    };
  });
}

// ========================================
// THE SONG'S SHARE ON A BAR (docs/specs/THE_CATALOGUE.md §1.12)
// ========================================

/**
 * The song's share of every bus on `measure` (THE_CATALOGUE §1.12), at the bar's start and at its end. On bar b of N of
 * a master fade's ending chorus, counting from 0: (1 − b ÷ N) and (1 − (b + 1) ÷ N), each to the power
 * ENDING_FADE_CURVE, so 1 on its first bar's start and 0 at its last bar's end. Before its first bar [1, 1] and past its
 * last [0, 0]: the nearer end. [0, 0] through a `faded` break, and [1, 1] anywhere else. Pure: the laid section and the
 * measure, nothing else.
 */
export function songShareOn(section: Pick<LaidSection, 'start' | 'bars' | 'ending' | 'faded'>, measure: number): readonly [number, number] {
  if (section.faded) return [0, 0];
  if (section.ending !== 'fade' || measure < section.start) return [1, 1];
  const bar = measure - section.start;
  if (bar >= section.bars) return [0, 0];
  const at = (b: number) => (1 - b / section.bars) ** ENDING_FADE_CURVE;
  return [at(bar), at(bar + 1)];
}

// ========================================
// A ROBOT'S PART ON A BAR (§1.6 to §1.10, A12, A14)
// ========================================

/** What a robot does on a bar (§1.6 to §1.10). */
export interface Part {
  /** Its group's fullness, 0 to 100 (§1.6). */
  fullness: number;
  /** Its group is behind: every group but the one in front (§1.9). */
  behind: boolean;
  /** Its group plays its members' own melodies: no seat (§1.8). */
  own: boolean;
  /** The fade's share at the bar's start and at its end (§1.10); [1, 1] off the fade's bars. */
  fade: readonly [number, number];
}

/** What partsAt reads of a laid section: its first bar, its bars, its map, its take and its groups. */
interface Playing extends Grouped {
  map: readonly number[];
  take: number;
  /** The singers it has out (THE_SINGER Task 39); optional, so a section of groups alone reads. */
  singers?: readonly LaidSinger[];
}

/** A group's fade shares on `measure`, a bar of its spell (§1.10): on bar k of a fade of N bars, k ÷ N at the bar's
 *  start and (k + 1) ÷ N at its end; [1, 1] past the fade's bars and with no fade. */
function fadeOn(group: LaidGroup, measure: number): [number, number] {
  const bar = measure - group.from;
  if (!group.fadeBars || bar >= group.fadeBars) return [1, 1];
  return [bar / group.fadeBars, (bar + 1) / group.fadeBars];
}

/** The fullness of each group out on `measure`, by group (§1.6, A12): the rating there shared by groupFullness, a
 *  fading group's weight counted by its share at the bar's end. */
function fullnessOn(section: Playing, measure: number): Map<LaidGroup, number> {
  const out = groupsOutOn(section, measure);
  const weights = out.map((group) => group.weight * fadeOn(group, measure)[1]);
  const each = groupFullness(ratingAt(section, measure) ?? 0, weights, section.take);
  return new Map(out.map((group, i) => [group, each[i]]));
}

/**
 * Every robot the section has a spell for, and its part on `measure` (§1.6 to §1.10, A12, A14). The groups out share
 * the rating by their weights (a fading group's counted by its share at the bar's end, so the others thin as it
 * arrives); every robot of a group has its group's part; the group in front is not behind and every other group is;
 * `own` as laid; the fade's two shares on the fade's bars. A robot outside its spell reads its group's fullness on the
 * nearer end of the spell, with a fade of [1, 1]. A robot the section has no spell for is not in the map, and a gap's
 * map is empty. Each bar's shares are worked out once a call: the measure's for every group out on it, and a spell's
 * nearer end for a group outside it. The singers out on the bar have a part beside them (singerPartsOn, THE_SINGER
 * Task 39). On a `sung` bar (THE_SINGER §1.15: the caller reads isSungBar) every robot of the group in front plays at
 * FULLNESS_AS_WRITTEN at the most: the smaller of its own fullness and that, never raised. The groups behind are not
 * held, a singer's part keeps the group in front's fullness from before the hold (the tune follows it, §1.7), and no
 * gain is written: `behind`, `own` and `fade` are the same with and without it. Pure: the laid section, the measure and
 * `sung`, nothing else.
 */
export function partsAt(section: Playing, measure: number, sung = false): ReadonlyMap<string, Part> {
  const parts = new Map<string, Part>();
  const sharesBy = new Map<number, Map<LaidGroup, number>>();
  const sharesOn = (bar: number): Map<LaidGroup, number> => {
    const known = sharesBy.get(bar);
    if (known) return known;
    const shares = fullnessOn(section, bar);
    sharesBy.set(bar, shares);
    return shares;
  };
  section.groups.forEach((group, i) => {
    const at = Math.min(group.to, Math.max(group.from, measure));
    const fullness = sharesOn(at).get(group) ?? 0;
    const part: Part = {
      fullness: sung && i === 0 ? Math.min(fullness, FULLNESS_AS_WRITTEN) : fullness,
      behind: i > 0,
      own: group.own === true,
      fade: at === measure ? fadeOn(group, measure) : [1, 1],
    };
    for (const id of group.ids) parts.set(id, part);
  });
  singerPartsOn(section, measure, sharesOn(measure)).forEach((part, id) => parts.set(id, part));
  return parts;
}

/**
 * The part of each singer out on `measure` (THE_SINGER Task 39, spec §1.12): the group in front's fullness on the bar,
 * its own melody (no seat), behind unless it `sings` (the tune's singer is read at full level), and a fade of [1, 1].
 * A singer outside its spell has none: unlike a group's robot it reads no nearer end. A robot laid for two casts takes
 * the one that sings. `shares` is the bar's fullness by group; a section with no group in front gives them 0.
 */
function singerPartsOn(section: Playing, measure: number, shares: ReadonlyMap<LaidGroup, number>): Map<string, Part> {
  const parts = new Map<string, Part>();
  const front = section.groups[0];
  const fullness = front ? (shares.get(front) ?? 0) : 0;
  for (const singer of section.singers ?? []) {
    if (measure < singer.from || measure > singer.to) continue;
    if (parts.get(singer.id)?.behind === false) continue;
    parts.set(singer.id, { fullness, behind: singer.sings !== true, own: true, fade: [1, 1] });
  }
  return parts;
}

/** The robots of the section's groups laid on their own melodies (§1.8): companySeats.ts gives them no seat. A gap has
 *  none. */
export function ownIds(section: Pick<Grouped, 'groups'>): ReadonlySet<string> {
  return new Set(section.groups.filter((group) => group.own).flatMap((group) => group.ids));
}

/** The robots of the section's group in front, its first group, in their laid order (§1.5, §1.12, A22): the rank the
 *  Audio Load Budget admits before the rest (audioBudget.ts's AdmissionRanks). A gap has none. */
export function frontIds(section: Pick<Grouped, 'groups'>): readonly string[] {
  return section.groups[0]?.ids ?? [];
}

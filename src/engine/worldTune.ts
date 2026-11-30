// ========================================
// THE WORLD TUNE (docs/specs/WORLD_MELODY.md)
// ========================================
// A world's tune is made in steps, each a pure function of its numbers and a `rand` handed in, so a test can hand a
// step any draw without hunting for a world that makes it. Every decision takes a fixed number of draws, used or not.
// worldTune makes the streams from a world's key and runs the steps on them.
import alea from 'alea';
import {
  BEATS_PER_MEASURE,
  TUNE_BARS,
  TUNE_LEAD_ODDS_LONG,
  TUNE_LEAD_ODDS_SHORT,
  TUNE_LEAD_SHARE_MAX,
  TUNE_LEAD_SHARE_MIN,
  TUNE_LEAP_ODDS,
  TUNE_LEAP_RUNGS,
  TUNE_LINE_TRIES,
  TUNE_LONG_MIN_SIXTEENTHS,
  TUNE_MIN_PITCHES,
  TUNE_NOTE_MAX_SIXTEENTHS,
  TUNE_PITCH_REPEAT_MAX,
  TUNE_PITCH_REPEAT_MIN,
  TUNE_REST_LEAD_SHARE_MAX,
  TUNE_REST_LEAD_SHARE_MIN,
  TUNE_SECOND_SHARE_MAX,
  TUNE_SECOND_SHARE_MIN,
  TUNE_STEP_RUNGS,
} from '../constants';
import { commonLadder, commonNotes, noteOnChord, type ChordSlot } from './harmonySystem';
import { DEFAULT_SUBDIVISIONS, NOTE_INDEX_WEIGHTS } from './melodyGenerator';
import type { MelodyEvent } from '../types/Robot';

/** The tune's grid in sixteenths: its bars, DEFAULT_SUBDIVISIONS each. Each rhythm step takes a grid's length as an
 *  argument, this one by default, so a rule written for a tune of another length can be read on one. */
const TUNE_SIXTEENTHS = DEFAULT_SUBDIVISIONS * TUNE_BARS;

/** The item of `list` an even draw picks; `draw` is under 1, as a rand's is. */
const pick = <T>(list: readonly T[], draw: number): T => list[Math.floor(draw * list.length)];

// ========================================
// THE SHARES (§1.3)
// ========================================

/** What a tune's rhythm is shared between (§1.3): long notes (longer than a quarter), short notes (a quarter and
 *  shorter) and rests. As a leader, the one of the three whose share is drawn first. */
export type TuneLeader = 'long' | 'short' | 'rest';

/** A tune's shares as drawn (§1.3). */
export interface TuneShares {
  /** Which share was drawn first. */
  leader: TuneLeader;
  /** The three shares in sixteenths, as aimed for: whole numbers that sum to the grid's length. */
  shares: { long: number; short: number; rest: number };
  /** The share of notes that start between a bar's four beats, 0 to 1. */
  syncopation: number;
}

/** The order the three shares are written in, and the order a tie between two remainders is settled in. */
const SHARE_ORDER: readonly TuneLeader[] = ['long', 'short', 'rest'];

/** An even draw across `min` to `max`. */
const evenDraw = (draw: number, min: number, max: number) => min + draw * (max - min);

/**
 * A tune's three shares and its syncopation (§1.3), from four draws in order: which share leads (long notes on a roll
 * under TUNE_LEAD_ODDS_LONG, short notes on the next TUNE_LEAD_ODDS_SHORT, rests otherwise); the leader's share of the
 * tune; the second share, a share of what the leader leaves (A1), which is the rests' when notes lead and the short
 * notes' when rests lead, the third share being the remainder; and the syncopation, as drawn. The shares are turned
 * into sixteenths of a grid `total` long (a whole number, the tune's two bars by default) by largest remainder, so
 * they sum to it (A2): each is rounded down and the sixteenths still to hand out go to the largest remainders, an
 * exact tie to the earlier of long, short, rest. Pure.
 */
export function tuneShares(rand: () => number, total = TUNE_SIXTEENTHS): TuneShares {
  const leadRoll = rand();
  const leadDraw = rand();
  const secondDraw = rand();
  const syncopation = rand();

  const leader: TuneLeader =
    leadRoll < TUNE_LEAD_ODDS_LONG ? 'long' : leadRoll < TUNE_LEAD_ODDS_LONG + TUNE_LEAD_ODDS_SHORT ? 'short' : 'rest';
  const second: TuneLeader = leader === 'rest' ? 'short' : 'rest';
  const third: TuneLeader = leader === 'long' ? 'short' : 'long';
  const lead =
    leader === 'rest'
      ? evenDraw(leadDraw, TUNE_REST_LEAD_SHARE_MIN, TUNE_REST_LEAD_SHARE_MAX)
      : evenDraw(leadDraw, TUNE_LEAD_SHARE_MIN, TUNE_LEAD_SHARE_MAX);
  // The three in sixteenths, not yet whole.
  const exact = { long: 0, short: 0, rest: 0 };
  exact[leader] = lead * total;
  exact[second] = evenDraw(secondDraw, TUNE_SECOND_SHARE_MIN, TUNE_SECOND_SHARE_MAX) * (1 - lead) * total;
  exact[third] = total - exact[leader] - exact[second];

  // Each rounded down, then a sixteenth more to the largest remainders until none is left to hand out. The sort is
  // stable, so equal remainders keep the order long, short, rest.
  const shares = { long: Math.floor(exact.long), short: Math.floor(exact.short), rest: Math.floor(exact.rest) };
  const remainder = (kind: TuneLeader) => exact[kind] - Math.floor(exact[kind]);
  const leftOver = total - shares.long - shares.short - shares.rest;
  for (const kind of [...SHARE_ORDER].sort((a, b) => remainder(b) - remainder(a)).slice(0, leftOver)) shares[kind]++;
  return { leader, shares, syncopation };
}

// ========================================
// THE RHYTHM'S BUILDING BLOCKS (§1.4, §1.5)
// ========================================

/** A note of a tune's rhythm, before it has a pitch (§1.4, §1.5). */
export interface TuneRhythmNote {
  /** The sixteenth it starts on, counted from the tune's first as 0. */
  start: number;
  /** Its length in sixteenths. */
  sixteenths: number;
}

/** Sixteenths from one of a bar's beats to the next. */
const BEAT_SIXTEENTHS = DEFAULT_SUBDIVISIONS / BEATS_PER_MEASURE;

/** Whether a note that starts on sixteenth `start` starts between a bar's beats (§1.3): it is on a beat when its
 *  sixteenth, counted from the bar's first as 0, divides by a beat's length. */
const startsOffBeat = (start: number) => start % BEAT_SIXTEENTHS !== 0;

/** How many different whole lengths from `min` to `max` a share holds (§1.4): the most for which the shortest of them,
 *  min + (min + 1) + ..., reach no further than `share`. */
function mostLengths(share: number, min: number, max: number): number {
  let count = 0;
  let sum = 0;
  for (let length = min; length <= max && sum + length <= share; length++) {
    sum += length;
    count++;
  }
  return count;
}

/** Every way to split `share` into `count` different whole lengths from `min` to `max`, each written shortest first. */
function splitsOf(share: number, count: number, min: number, max: number): number[][] {
  if (count === 0) return share === 0 ? [[]] : [];
  const splits: number[][] = [];
  for (let first = min; first <= Math.min(max, share); first++) {
    for (const rest of splitsOf(share - first, count - 1, first + 1, max)) splits.push([first, ...rest]);
  }
  return splits;
}

/** Every order of `items`. */
function ordersOf<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) => ordersOf(items.filter((_, j) => j !== i)).map((rest) => [item, ...rest]));
}

/** Every way to set `lengths` down in that order from sixteenth `from` on, inside a grid of `total` sixteenths and
 *  without overlap: each way is the notes' starts. */
function startsFor(lengths: readonly number[], total: number, from = 0): number[][] {
  if (lengths.length === 0) return [[]];
  const [first, ...rest] = lengths;
  const ways: number[][] = [];
  for (let start = from; start + first <= total; start++) {
    for (const later of startsFor(rest, total, start + first)) ways.push([start, ...later]);
  }
  return ways;
}

// ========================================
// THE LONG NOTES (§1.4)
// ========================================

/**
 * A tune's long notes (§1.4), from three draws: the split, the order and the places. The share is split into as many
 * different lengths as it holds (A4), each TUNE_LONG_MIN_SIXTEENTHS to TUNE_NOTE_MAX_SIXTEENTHS, set down in an order,
 * inside the grid and without overlap, with `round(syncopation × how many)` of them starting off the beat (A5). Each
 * draw is an even pick among what can keep that count: the splits some order of which can be set down at it, the
 * drawn split's orders that can, the drawn order's ways that do. "Respecting syncopation is more important than
 * variety": where no split into that many lengths can keep its count, one length fewer is tried, down to one. Only
 * where no number of lengths can is the count given up, for the most lengths at the count nearest it that any way
 * has. A note may cross a bar line; none runs past the grid's end (A3). A share under the shortest long note, or one
 * the grid cannot hold, places nothing. The notes come back in start order. Three draws are taken whatever is used.
 * Pure.
 */
export function placeLongNotes(share: number, syncopation: number, rand: () => number, total = TUNE_SIXTEENTHS): TuneRhythmNote[] {
  const splitDraw = rand();
  const orderDraw = rand();
  const placeDraw = rand();
  const most = mostLengths(share, TUNE_LONG_MIN_SIXTEENTHS, TUNE_NOTE_MAX_SIXTEENTHS);

  /** The share as `count` lengths, drawn among the ways whose off-beat starts are `away` from the count wanted, or
   *  null when there is no such way. */
  const drawn = (count: number, away: number): TuneRhythmNote[] | null => {
    const wanted = Math.round(syncopation * count);
    // Each split that can, as its orders that can, each order with its ways.
    const splits = splitsOf(share, count, TUNE_LONG_MIN_SIXTEENTHS, TUNE_NOTE_MAX_SIXTEENTHS)
      .map((lengths) =>
        ordersOf(lengths)
          .map((order) => ({
            order,
            ways: startsFor(order, total).filter((starts) => Math.abs(starts.filter(startsOffBeat).length - wanted) === away),
          }))
          .filter(({ ways }) => ways.length > 0),
      )
      .filter((orders) => orders.length > 0);
    if (splits.length === 0) return null;
    const { order, ways } = pick(pick(splits, splitDraw), orderDraw);
    return pick(ways, placeDraw).map((start, i) => ({ start, sixteenths: order[i] }));
  };

  // The count kept, in as many lengths as can keep it.
  for (let count = most; count >= 1; count--) {
    const notes = drawn(count, 0);
    if (notes) return notes;
  }
  // The count given up: the most lengths, as near the count as any way comes.
  for (let away = 1; away <= most; away++) {
    const notes = drawn(most, away);
    if (notes) return notes;
  }
  return [];
}

// ========================================
// THE SHORT NOTES (§1.5)
// ========================================

/** The longest short note: a sixteenth under the shortest long one. */
const SHORT_MAX_SIXTEENTHS = TUNE_LONG_MIN_SIXTEENTHS - 1;

/** Every short length, shortest first, and the sixteenths that one note of each covers. */
const EVERY_SHORT_LENGTH = Array.from({ length: SHORT_MAX_SIXTEENTHS }, (_, i) => i + 1);
const EVERY_SHORT_SIXTEENTHS = EVERY_SHORT_LENGTH.reduce((sum, length) => sum + length, 0);

/** The lengths a short share is made of, longest first (§1.5, A6): one note of every short length for each whole
 *  EVERY_SHORT_SIXTEENTHS of it, and what is left as the most different short lengths that sum to it, an even pick
 *  where there is more than one way. None for a share under one. */
function shortLengths(share: number, draw: number): number[] {
  if (!(share >= 1)) return [];
  const helpings = Math.floor(share / EVERY_SHORT_SIXTEENTHS);
  const leftOver = share - helpings * EVERY_SHORT_SIXTEENTHS;
  const last = pick(splitsOf(leftOver, mostLengths(leftOver, 1, SHORT_MAX_SIXTEENTHS), 1, SHORT_MAX_SIXTEENTHS), draw);
  return [...Array.from({ length: helpings }, () => EVERY_SHORT_LENGTH).flat(), ...last].sort((a, b) => b - a);
}

/** Which `count` of `of` things an even draw picks, as their places in the list: the draw is read as one pick after
 *  another, each among what is left, so every choice of `count` is as likely as any other. */
function pickSome(of: number, count: number, draw: number): Set<number> {
  const left = Array.from({ length: of }, (_, i) => i);
  const picked = new Set<number>();
  let rest = draw;
  for (let n = 0; n < count; n++) {
    rest *= left.length;
    const at = Math.floor(rest);
    rest -= at;
    picked.add(left.splice(at, 1)[0]);
  }
  return picked;
}

/**
 * A tune's short notes (§1.5, A6), set down on the sixteenths that `taken` (the long notes) leaves free. One draw for
 * the lengths, one for which notes aim off the beat, then a place draw a note, longest note first, each taken whether
 * its note is placed or not. The lengths are the share in as many different short lengths as it holds (shortLengths),
 * and `round(syncopation × how many)` of them aim off the beat (A5), which of them an even pick. The notes are placed
 * longest first, each on an even pick among the free starts of its kind, on the beat or off it; with none of its
 * kind, among the others; with nowhere it fits whole, it is made a sixteenth shorter and tried again, and a note that
 * reaches nothing is left out. So the notes cover no more than the share, and the sixteenths no note covers are the
 * rests. They come back in start order. Pure.
 */
export function placeShortNotes(
  share: number,
  syncopation: number,
  taken: readonly TuneRhythmNote[],
  rand: () => number,
  total = TUNE_SIXTEENTHS,
): TuneRhythmNote[] {
  const splitDraw = rand();
  const whichDraw = rand();
  const lengths = shortLengths(share, splitDraw);
  const aimsOffBeat = pickSome(lengths.length, Math.round(syncopation * lengths.length), whichDraw);

  const free = Array.from({ length: total }, () => true);
  for (const note of taken) free.fill(false, note.start, note.start + note.sixteenths);
  /** Every start a note `sixteenths` long fits on whole. */
  const freeStarts = (sixteenths: number) => {
    const starts: number[] = [];
    for (let start = 0; start + sixteenths <= total; start++) {
      if (free.slice(start, start + sixteenths).every(Boolean)) starts.push(start);
    }
    return starts;
  };

  const placed: TuneRhythmNote[] = [];
  for (const [i, length] of lengths.entries()) {
    const draw = rand();
    // Its whole length where that fits anywhere, else a sixteenth shorter, down to one.
    let sixteenths = length;
    let starts = freeStarts(sixteenths);
    while (starts.length === 0 && sixteenths > 1) starts = freeStarts(--sixteenths);
    if (starts.length === 0) continue;
    const ofItsKind = starts.filter((start) => startsOffBeat(start) === aimsOffBeat.has(i));
    const start = pick(ofItsKind.length > 0 ? ofItsKind : starts, draw);
    free.fill(false, start, start + sixteenths);
    placed.push({ start, sixteenths });
  }
  return placed.sort((a, b) => a.start - b.start);
}

// ========================================
// THE NOTES (§1.6)
// ========================================

/** The place a weighted draw picks among `places`, the commoner the likelier (A7): each place has its weight's stretch
 *  of the draw (NOTE_INDEX_WEIGHTS), the stretches laid end to end in the order given. */
function weightedPlace(draw: number, places: readonly number[]): number {
  let left = draw * places.reduce((sum, place) => sum + NOTE_INDEX_WEIGHTS[place], 0);
  for (const place of places.slice(0, -1)) {
    left -= NOTE_INDEX_WEIGHTS[place];
    if (left < 0) return place;
  }
  return places[places.length - 1];
}

/**
 * The place a note moves to from `from` on `ladder` (§1.6; Crawford, 2026-11-28): the places from the lowest note to
 * the highest. On a `roll` under TUNE_LEAP_ODDS it leaps, more than TUNE_STEP_RUNGS rungs and no more than
 * TUNE_LEAP_RUNGS; otherwise it steps, 1 to TUNE_STEP_RUNGS rungs. Up or down, never onto the rung it is on, and where
 * the ladder has no rung a leap away it steps. `pick` is a weighted draw among the rungs in reach, lowest first, the
 * commoner note the likelier (A7).
 */
function lineStep(from: number, roll: number, pick: number, ladder: readonly number[]): number {
  const rung = ladder.indexOf(from);
  const reach = (least: number, most: number) =>
    ladder.filter((_, at) => Math.abs(at - rung) >= least && Math.abs(at - rung) <= most);
  const leaps = reach(TUNE_STEP_RUNGS + 1, TUNE_LEAP_RUNGS);
  return weightedPlace(pick, roll < TUNE_LEAP_ODDS && leaps.length > 0 ? leaps : reach(1, TUNE_STEP_RUNGS));
}

/** How many of bar 2's notes open it as bar 1 opened (§1.6): `round(pitchRepeat × (its notes − 1))`, and no more than
 *  bar 1 has. `inBar1` is how many of `count` notes start in bar 1. */
const copiesIn = (count: number, inBar1: number, pitchRepeat: number) =>
  Math.min(inBar1, Math.round(pitchRepeat * (count - inBar1 - 1)));

/**
 * One line for `notes` in start order (§1.6): each note's place in the chord table's commonest notes (harmonySystem's
 * commonNotes), 0 to 7. A place is index data, never a letter (the Melody Logic guardrail). A note belongs to the bar
 * it starts in. tunePlaces draws several and keeps one.
 *
 * The tune is a line (Crawford, 2026-11-28: independent draws gave a tune three pitches and no shape). Its first note
 * is a weighted draw, the commoner the likelier (A7). Every other note of its own moves from the note before it on
 * `ladder` (lineStep), the chord table's by default (commonLadder): mostly a step, now and then a leap, never the same
 * note twice running.
 *
 * Bar 2 answers bar 1: it opens as bar 1 did and ends its own way. Its first `round(pitchRepeat × (its notes − 1))`
 * notes take the places of bar 1's first notes, in order, and no more of them than bar 1 has; every later note is its
 * own and moves from the note before it, a copy or not. So bar 2's last note is always its own, bar 1 is never gone
 * round twice, and a bar 1 with no note gives nothing to copy.
 *
 * Two draws a note, the roll then the pick, taken whether used or not (the first note reads no roll, a copy neither),
 * so a note reads the same two draws whatever came before it. Pure.
 */
export function tuneLine(
  notes: readonly TuneRhythmNote[],
  pitchRepeat: number,
  rand: () => number,
  ladder: readonly number[] = commonLadder(),
): number[] {
  const everyPlace = NOTE_INDEX_WEIGHTS.map((_, place) => place);
  const inBar1 = notes.filter((note) => note.start < DEFAULT_SUBDIVISIONS).length;
  const copies = copiesIn(notes.length, inBar1, pitchRepeat);
  const places: number[] = [];
  for (let i = 0; i < notes.length; i++) {
    const roll = rand();
    const pick = rand();
    if (i === 0) places.push(weightedPlace(pick, everyPlace));
    else if (i >= inBar1 && i - inBar1 < copies) places.push(places[i - inBar1]);
    else places.push(lineStep(places[i - 1], roll, pick, ladder));
  }
  return places;
}

/** The commonest note's place: where a tune ends. */
const COMMONEST_PLACE = 0;

/**
 * Each note's place for a world's tune (§1.6; Crawford, 2026-11-28): a line with a shape. TUNE_LINE_TRIES lines are
 * drawn (tuneLine), each ended on the commonest note (its last note moved to place 0, when it has two notes or more),
 * and the first that has the shape is kept:
 *  - TUNE_MIN_PITCHES different pitches or more, or as many as the tune has notes of its own when that is fewer (a
 *    note of bar 2 that copies bar 1 is not its own);
 *  - one highest note: of the tune's own notes, one alone on the line's top rung;
 *  - an ending that is a step or a leap: the note before the last is 1 to TUNE_LEAP_RUNGS rungs from it.
 * With no such line, the one with the most different pitches is kept, the earliest of equals. A tune of one note is
 * its draw. Every try's draws are taken, two a note, whichever line is kept, so the count never depends on the
 * draws. Pure.
 */
export function tunePlaces(
  notes: readonly TuneRhythmNote[],
  pitchRepeat: number,
  rand: () => number,
  ladder: readonly number[] = commonLadder(),
): number[] {
  const inBar1 = notes.filter((note) => note.start < DEFAULT_SUBDIVISIONS).length;
  const copies = copiesIn(notes.length, inBar1, pitchRepeat);
  const isOwn = (i: number) => i < inBar1 || i - inBar1 >= copies;
  const last = notes.length - 1;

  const hasShape = (places: readonly number[]) => {
    if (places.length < 2) return true;
    const rungs = places.map((place) => ladder.indexOf(place));
    const top = Math.max(...rungs);
    const ending = Math.abs(rungs[last - 1] - rungs[last]);
    return (
      new Set(places).size >= Math.min(TUNE_MIN_PITCHES, places.filter((_, i) => isOwn(i)).length) &&
      rungs.filter((rung, i) => rung === top && isOwn(i)).length === 1 &&
      ending >= 1 &&
      ending <= TUNE_LEAP_RUNGS
    );
  };

  let kept: number[] | undefined;
  let most: number[] = [];
  for (let attempt = 0; attempt < TUNE_LINE_TRIES; attempt++) {
    const places = tuneLine(notes, pitchRepeat, rand, ladder);
    if (kept) continue;
    if (last >= 1) places[last] = COMMONEST_PLACE;
    if (hasShape(places)) kept = places;
    else if (attempt === 0 || new Set(places).size > new Set(most).size) most = places;
  }
  return kept ?? most;
}

// ========================================
// A WORLD'S TUNE (§1.2, §4)
// ========================================

/** One note of a world's tune (§1.3–§1.6). Index data: `common` is a place in the chord table's commonest notes,
 *  never a letter (the Melody Logic guardrail). */
export interface TuneNote extends TuneRhythmNote {
  /** Its place in commonNotes(), 0 (the commonest) to 7. */
  common: number;
}

/** A world's tune and the draws it came from (§1.3): its leader, its shares as aimed for and its syncopation, with: */
export interface WorldTune extends TuneShares {
  /** Its notes, in start order. */
  notes: readonly TuneNote[];
  /** The share of bar 2's notes, its last aside, that open it as bar 1 opened (§1.6), TUNE_PITCH_REPEAT_MIN to MAX. */
  pitchRepeat: number;
}

/** Each key's tune, made on the first call that asks for it. */
const tunesByKey = new Map<string, WorldTune>();

/**
 * A world's tune (§1.2, §1.3–§1.6): a pure function of the world's key (its coordinates, melodyJourney's worldKeyOf)
 * and the chord table. Each part draws from a stream of its own, so a change to one rule does not reshuffle the
 * others (§4): the shares and the syncopation from `:tune:shares`; the long notes, then the short notes, from
 * `:tune:rhythm`; the Pitch Repeat, then each note's place, from `:tune:notes`. One tune is made a key and kept, as a
 * journey's shares are. It is frozen: every caller reads the same one, and none can change it.
 */
export function worldTune(worldKey: string): WorldTune {
  let tune = tunesByKey.get(worldKey);
  if (!tune) {
    const dealt = tuneShares(alea(`${worldKey}:tune:shares`));
    const rhythm = alea(`${worldKey}:tune:rhythm`);
    const long = placeLongNotes(dealt.shares.long, dealt.syncopation, rhythm);
    const short = placeShortNotes(dealt.shares.short, dealt.syncopation, long, rhythm);
    const inOrder = [...long, ...short].sort((a, b) => a.start - b.start);
    const noteDraws = alea(`${worldKey}:tune:notes`);
    const pitchRepeat = evenDraw(noteDraws(), TUNE_PITCH_REPEAT_MIN, TUNE_PITCH_REPEAT_MAX);
    const places = tunePlaces(inOrder, pitchRepeat, noteDraws);
    tune = Object.freeze({
      leader: dealt.leader,
      shares: Object.freeze(dealt.shares),
      syncopation: dealt.syncopation,
      notes: Object.freeze(inOrder.map((note, i) => Object.freeze({ ...note, common: places[i] }))),
      pitchRepeat,
    });
    tunesByKey.set(worldKey, tune);
  }
  return tune;
}

// ========================================
// THE TUNE ON A CHORD, IN A SINGER'S REGISTER (§1.7, §1.8)
// ========================================

/** What a singer brings to the tune (§1.8): its floor, the shortest note its attack can climb, in sixteenths
 *  (developmentFloor), and its octave range. */
export interface TuneSinger {
  floor: number;
  octaveRange: readonly [number, number];
}

/** Each tune's notes on each chord it has met (tuneOnChord): kept with the tune, by the chord's notes. */
const slotsByTune = new WeakMap<WorldTune, Map<string, readonly ChordSlot[]>>();

/**
 * A tune's notes on a chord (§1.7), one slot a note in the tune's order: the first slot that holds the note, or the
 * closest chord note where the chord lacks it, a tie going to the one the tune is not using on this chord, else the
 * lower (A11, noteOnChord). The notes in use are handed in as every note of the tune: noteOnChord asks only about the
 * chord's own notes, so the ones the chord holds are the ones that count. Worked out once for each chord a tune
 * meets, from the chord's notes alone, so nothing here reads how long a chord holds.
 */
function tuneOnChord(tune: WorldTune, palette: readonly string[]): readonly ChordSlot[] {
  let byChord = slotsByTune.get(tune);
  if (!byChord) {
    byChord = new Map();
    slotsByTune.set(tune, byChord);
  }
  const chord = palette.join(' ');
  let slots = byChord.get(chord);
  if (!slots) {
    const names = commonNotes();
    const inUse = new Set(tune.notes.map((note) => names[note.common]));
    slots = tune.notes.map((note) => noteOnChord(palette, names[note.common], inUse));
    byChord.set(chord, slots);
  }
  return slots;
}

/** One note a singer sings: its place in the tune's notes, and the sixteenths it sounds for. */
interface SungNote {
  index: number;
  sixteenths: number;
}

/**
 * The notes of `tune` that a singer whose attack climbs a note of `floor` sixteenths sings (§1.8, A13), over the
 * tune's notes in order:
 *  1. a note at least `floor` long is kept;
 *  2. any other is tied into the kept note before it: it is left out, and that note sounds on to its end;
 *  3. one with no kept note before it is left out;
 *  4. if no note is `floor` long, the tune's longest, the earliest of equals, is kept as if it were.
 * So a floor of 1 keeps every note as written, every tune has a note at every floor, and a kept note sounds to the
 * end of the last note tied into it, which can be past its bar's end and longer than a bar. Rule 4 is read as "the
 * longest note is always kept": where any note is `floor` long the longest is, so rule 1 keeps it already.
 */
function sungNotes(tune: WorldTune, floor: number): SungNote[] {
  const longest = tune.notes.reduce((best, note, i) => (note.sixteenths > tune.notes[best].sixteenths ? i : best), 0);
  const sung: SungNote[] = [];
  tune.notes.forEach((note, index) => {
    const before = sung[sung.length - 1];
    if (note.sixteenths >= floor || index === longest) sung.push({ index, sixteenths: note.sixteenths });
    else if (before) before.sixteenths = note.start + note.sixteenths - tune.notes[before.index].start;
  });
  return sung;
}

/**
 * Whether a singer whose attack climbs a note of `floor` sixteenths ties a note of `tune` away (spec B §1.5, B5): its
 * floor is longer than the tune's shortest note, over both bars, so sungNotes leaves that note out. Such a singer is
 * slow in this world. A tune of one note has nothing to tie away (its one note is its longest, always kept), nor has
 * a tune of none. Pure.
 */
export function tiesAway(tune: WorldTune, floor: number): boolean {
  if (tune.notes.length < 2) return false;
  return floor > Math.min(...tune.notes.map((note) => note.sixteenths));
}

/** The share of `tune`'s notes a singer whose attack climbs a note of `floor` sixteenths ties away (sungNotes): 0 when
 *  it sings them all, at most all but the longest. 0 for a tune of no note. Pure. Gate B's cut for opening a span
 *  (Task 19) reads it. */
export function tiedAwayShare(tune: WorldTune, floor: number): number {
  if (tune.notes.length === 0) return 0;
  return (tune.notes.length - sungNotes(tune, floor).length) / tune.notes.length;
}

/**
 * The tune as `singer` plays it on `palette`, one list of ordinary MelodyEvents a bar (§1.7, §1.8). Each note the
 * singer's attack reaches (sungNotes) is an event in the bar it starts in: `startStep` 1 to 16; `sixteenths` the
 * whole length it sounds for, so a note that sounds on past its bar's end keeps it; `noteIndex` the chord's slot for
 * it (tuneOnChord); `octave` the middle of the singer's range, `floor((min + max) / 2)`, moved by a bend's octave
 * where that stays inside the range (A12). A note that sounds on through others keeps the pitch it was struck on.
 * `length` is a placeholder the engine never reads while `sixteenths` is there. An event carries no rest, mark, pitch
 * step or pitch lock, so it plays as written; its id is its note's, the same on every chord and for every singer.
 * The lists and the events are the caller's own. Pure.
 */
export function singersTune(tune: WorldTune, palette: readonly string[], singer: TuneSinger): MelodyEvent[][] {
  const [lowest, highest] = singer.octaveRange;
  const middle = Math.floor((lowest + highest) / 2);
  const slots = tuneOnChord(tune, palette);
  const bars: MelodyEvent[][] = Array.from({ length: TUNE_BARS }, () => []);
  for (const { index, sixteenths } of sungNotes(tune, singer.floor)) {
    const note = tune.notes[index];
    const moved = middle + slots[index].octaveShift;
    bars[Math.floor(note.start / DEFAULT_SUBDIVISIONS)].push({
      id: `tune:${note.start}`,
      startStep: (note.start % DEFAULT_SUBDIVISIONS) + 1,
      length: '16n',
      noteIndex: slots[index].noteIndex,
      octave: moved >= lowest && moved <= highest ? moved : middle,
      sixteenths,
    });
  }
  return bars;
}

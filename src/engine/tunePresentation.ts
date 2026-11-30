// ========================================
// THE WORLD TUNE'S PRESENTATION (docs/specs/WORLD_MELODY.md §1.9–§1.12)
// ========================================
// Where a world's tune is heard, and who may be asked to sing it. Pure: every read is a function of the world's key,
// the dial, the measure and the roster handed in, and the memos below only save reading the fleet's journey and
// drawing a span's roll or a robot's place again. A chord's length is never counted here: nextChordStart is asked.
import alea from 'alea';
import { TUNE_BARS, TUNE_PRESENTATION_WEIGHTS, TUNE_SHORT_TRIP_MEASURES, TUNE_WANDER_PRIMARY_ODDS } from '../constants';
import { nextChordStart } from './harmonySystem';
import { journeyKey, journeyTripAt } from './melodyJourney';
import type { Robot } from '../types/Robot';

// ========================================
// SPANS (§1.9)
// ========================================

/** A span of the fleet's journey (§1.9): its count from 0 and the measures it runs over, [start, end). */
export interface TuneSpan {
  index: number;
  start: number;
  end: number;
}

/** A world's span starts as far as they have been read, and the measure its fleet journey's trips are read to. */
const spansByWorld = new Map<string, { starts: number[]; readTo: number }>();

/** `worldKey`'s span starts, read on until one is after `measure`: the memo's own list, so never handed out. */
function startsPast(worldKey: string, measure: number): readonly number[] {
  let spans = spansByWorld.get(worldKey);
  if (!spans) {
    spans = { starts: [0], readTo: 0 };
    spansByWorld.set(worldKey, spans);
  }
  const key = journeyKey(worldKey, { kind: 'fleet' });
  while (spans.starts[spans.starts.length - 1] <= measure) {
    const trip = journeyTripAt(key, spans.readTo);
    spans.readTo = trip.end;
    if (trip.end - trip.start <= TUNE_SHORT_TRIP_MEASURES) continue;
    const start = nextChordStart(trip.start);
    // The first trip's chord begins on measure 0, where span 0 already starts.
    if (start > spans.starts[spans.starts.length - 1]) spans.starts.push(start);
  }
  return spans.starts;
}

/**
 * The span `measure` falls in (§1.9, A14): where one presentation of the world's tune holds. A span is a trip of the
 * fleet's journey (journeyTripAt, on the world's Fleet key) longer than TUNE_SHORT_TRIP_MEASURES, with every short
 * trip after it. Span 0 starts at measure 0 whatever its first trip's length. Every later span starts on the first
 * measure at or after its trip's start on which a chord begins (nextChordStart), so a trip that opens inside a chord
 * hands over on the chord change, and a span ends where the next starts. A trip whose chord begins no later than the
 * last span did starts none. Read as far as asked and kept per world, so the same world gives the same spans
 * whichever measure is asked first. Span 0 at a negative or non-finite measure. Pure.
 */
export function tuneSpanAt(worldKey: string, measure: number): TuneSpan {
  const at = Number.isFinite(measure) && measure > 0 ? measure : 0;
  const starts = startsPast(worldKey, at);
  // Back from the last start, which is after the measure, to the last at or before it: span 0's at least.
  let index = starts.length - 1;
  while (starts[index] > at) index--;
  return { index, start: starts[index], end: starts[index + 1] };
}

// ========================================
// THE PRESENTATION A SPAN DRAWS (docs/specs/WORLD_MELODY_B.md §1.3)
// ========================================

/** The four ways a carrying span presents the tune, in the draw's front-weighted order (spec B §1.3). */
export type TunePresentation = 'alternating' | 'duet' | 'wandering' | 'sparse';
export const TUNE_PRESENTATIONS: readonly TunePresentation[] = ['alternating', 'duet', 'wandering', 'sparse'];

/** The weights' sum: a draw is read on a stretch this long. */
const PRESENTATION_TOTAL = TUNE_PRESENTATION_WEIGHTS.reduce<number>((sum, weight) => sum + weight, 0);

/** The presentation a draw under 1 picks (spec B §1.3, B3): each presentation has its weight's stretch, laid end to
 *  end in TUNE_PRESENTATIONS' order, and a draw on a boundary goes to the later one. Pure. */
export function presentationOfDraw(draw: number): TunePresentation {
  let left = draw * PRESENTATION_TOTAL;
  for (const [i, weight] of TUNE_PRESENTATION_WEIGHTS.entries()) {
    left -= weight;
    if (left < 0) return TUNE_PRESENTATIONS[i];
  }
  return TUNE_PRESENTATIONS[TUNE_PRESENTATIONS.length - 1];
}

/** Each world's drawn presentations as far as they have been asked for: `[index]` is span `index`'s. */
const presentationsByWorld = new Map<string, TunePresentation[]>();

/**
 * Span `index`'s presentation as drawn, before the engine's fallback (spec B §1.3): alternating for span 0, so a world
 * opens on its plainest statement; for a later span the first draw of `${worldKey}:tune:presentation:${index}`
 * (presentationOfDraw). Neither the dial nor whether the span carries is read. Drawn once and kept. Pure.
 */
export function spanPresentation(worldKey: string, index: number): TunePresentation {
  if (index <= 0) return 'alternating';
  let drawn = presentationsByWorld.get(worldKey);
  if (!drawn) {
    drawn = [];
    presentationsByWorld.set(worldKey, drawn);
  }
  drawn[index] ??= presentationOfDraw(alea(`${worldKey}:tune:presentation:${index}`)());
  return drawn[index];
}

// ========================================
// WHICH SPANS CARRY THE TUNE (§1.10)
// ========================================

/** Where a measure sits in the tune's presentation (§1.10, §1.11). */
export interface TunePlace {
  /** The measure's span. */
  span: TuneSpan;
  /** How many carrying spans came before this one: what turns the order of singers (§1.12). */
  carried: number;
  /** The first measure of this measure's cycle: alternating's. */
  cycleStart: number;
  /** The bar of the tune this measure plays, from 0, or null on the bars that are the lead's own: alternating's. */
  bar: number | null;
  /** A statement in the clear (§1.14): true on a clear statement's tune bars only: alternating's. */
  clear: boolean;
  /** The span's drawn presentation, before the engine's fallback: alternating for span 0 (spec B §1.3). */
  presentation: TunePresentation;
  /** The measure's bar counted from the span's first, as 0 (spec B §1.4). */
  barOfSpan: number;
  /** The span follows one without the tune (span 0 does) and the listening switch is off: what puts its first bars
   *  in the clear (spec B §1.7, B11). */
  afterSilence: boolean;
}

/** A cycle in measures (§1.11, A16): the tune's bars, then as many of the lead's own. */
const CYCLE_MEASURES = 2 * TUNE_BARS;

/** A world's span rolls as far as they have been asked for: `rolls[index]` is span `index`'s. */
const rollsByWorld = new Map<string, number[]>();

/** Whether span `index` of `worldKey` carries the tune at `amount` (§1.10, A15): span 0 whenever the dial is on, so a
 *  world opens on its tune (Crawford, 2026-11-28: the wait for a later span was too long), and a later span when its
 *  roll, the first draw of a stream of its own, is under the dial's share. No span is before span 0. The roll is drawn
 *  once and kept. */
function carries(worldKey: string, amount: number, index: number): boolean {
  if (index < 0) return false;
  if (index === 0) return amount > 0;
  let rolls = rollsByWorld.get(worldKey);
  if (!rolls) {
    rolls = [];
    rollsByWorld.set(worldKey, rolls);
  }
  rolls[index] ??= alea(`${worldKey}:tune:span:${index}`)();
  return rolls[index] < amount / 100;
}

/**
 * The measure's place in the tune's presentation, or null when its span has no tune (§1.10). `amount` is the dial:
 * the share of later spans that carry the tune, 0 to 100. Span 0 carries it at every amount above 0, so a world opens
 * on its tune. A later span carries it when its roll is under `amount ÷ 100`, so raising the dial only adds spans, 0
 * is off and 100 is every span (A15). `carried` counts the carrying spans before this one at this amount. No history:
 * every span is read as if `amount` had always held. A negative or non-finite `measure` reads as measure 0.
 *
 * A carrying span is cut into cycles of 2 × TUNE_BARS measures from its first measure (§1.11, A16): the tune's bars,
 * then as many of the lead's own. `bar` is counted on that cycle, never from a chord's first measure. A statement
 * needs all its bars inside the span: one that would not finish is not started, and its measures read `bar` null in
 * a place that is still not null, because the span still has a lead. `clear` is true on the tune's bars in the first
 * cycle of a carrying span that follows no carrying span (§1.14, A21): span 0, and one whose span before did not
 * carry. Nowhere else. `measure` is a whole measure. Pure.
 *
 * `always` is the listening switch (§1.16; spec B §1.8, B14): every span carries the tune, span 0 included, and
 * `amount` is not read. So every span before this one counts as carrying, and nothing is in the clear: no span
 * follows one without the tune. `always` also takes a presentation's name in place of `true`: every span, span 0
 * included, draws that presentation instead of its own roll. Plain `true` leaves each span's draw as it is.
 */
export function tunePlaceAt(worldKey: string, amount: number, at: number, always: boolean | TunePresentation = false): TunePlace | null {
  const measure = Number.isFinite(at) && at > 0 ? at : 0;
  const span = tuneSpanAt(worldKey, measure);
  const alwaysOn = always !== false;
  /** Whether span `index` carries the tune, as this read sees it. */
  const carrying = (index: number) => alwaysOn || carries(worldKey, amount, index);
  if (!carrying(span.index)) return null;
  let carried = 0;
  for (let index = 0; index < span.index; index++) if (carrying(index)) carried++;
  const into = (measure - span.start) % CYCLE_MEASURES;
  const cycleStart = measure - into;
  const bar = into < TUNE_BARS && cycleStart + TUNE_BARS <= span.end ? into : null;
  const afterSilence = !carrying(span.index - 1);
  const clear = bar !== null && cycleStart === span.start && afterSilence;
  return {
    span,
    carried,
    cycleStart,
    bar,
    clear,
    presentation: typeof always === 'string' ? always : spanPresentation(worldKey, span.index),
    barOfSpan: measure - span.start,
    afterSilence,
  };
}

// ========================================
// WHAT EACH PART SINGS (docs/specs/WORLD_MELODY_B.md §1.4)
// ========================================

/** What a part sings on a bar (spec B §1.4): the primary (bar 0 of the tune), the secondary (bar 1), its own melody,
 *  or nothing. */
export type TuneSings = 0 | 1 | 'own' | 'rest';

/** One part on a measure: what it sings, and the first measure of its cycle, where the engine chooses its robot. */
export interface TunePartOn {
  sings: TuneSings;
  cycleStart: number;
}

/** A measure's parts under a presentation (spec B §1.4): null where there is no part on this bar. */
export interface TuneParts {
  first: TunePartOn | null;
  second: TunePartOn | null;
}

/** Duet's cycle in bars (spec B §1.4): the primary over a rest, then the primary under the secondary. */
const DUET_CYCLE_BARS = 2;

/**
 * What each part sings on `place`'s measure under `presentation`, and its cycle's first measure (spec B §1.4). Counted
 * in bars from the span's first measure (`barOfSpan`), never in chords. Pure.
 *  - alternating: the first part sings the tune's bar where `place.bar` has one, its own melody where it is null, on
 *    feature A's four-bar cycle; no second part.
 *  - duet: two-bar cycles from the span's start; the first part sings the primary on every bar, the second rests on a
 *    cycle's first bar and sings the secondary on its second, so a cycle cut short by the span's end has a rest.
 *  - wandering: one part, a one-bar cycle. The span's first bar sings the primary; a later bar sings the primary when
 *    the first draw of `${worldKey}:tune:wander:${index}:${barOfSpan}` is under TUNE_WANDER_PRIMARY_ODDS, else the
 *    secondary.
 *  - sparse: one part, a one-bar cycle, on the span's two edges only: the primary on its first bar, the secondary on
 *    its last, and no part between. A span of one bar sings the primary alone.
 */
export function tunePartsAt(worldKey: string, place: TunePlace, presentation: TunePresentation): TuneParts {
  const measure = place.span.start + place.barOfSpan;
  switch (presentation) {
    case 'alternating':
      return { first: { sings: place.bar === null ? 'own' : (place.bar as 0 | 1), cycleStart: place.cycleStart }, second: null };
    case 'duet': {
      const into = place.barOfSpan % DUET_CYCLE_BARS;
      const cycleStart = measure - into;
      return { first: { sings: 0, cycleStart }, second: { sings: into === 0 ? 'rest' : 1, cycleStart } };
    }
    case 'wandering': {
      const primary =
        place.barOfSpan === 0 || alea(`${worldKey}:tune:wander:${place.span.index}:${place.barOfSpan}`)() < TUNE_WANDER_PRIMARY_ODDS;
      return { first: { sings: primary ? 0 : 1, cycleStart: measure }, second: null };
    }
    case 'sparse': {
      if (place.barOfSpan === 0) return { first: { sings: 0, cycleStart: measure }, second: null };
      if (measure === place.span.end - 1) return { first: { sings: 1, cycleStart: measure }, second: null };
      return { first: null, second: null };
    }
  }
}

// ========================================
// THE ORDER OF SINGERS (§1.12)
// ========================================

/** Each robot's place in each world's order, as far as they have been asked for, by its stream's name. */
const orderPlaces = new Map<string, number>();

/** A robot's place in `worldKey`'s order (§1.12, A17): the first draw of a stream of its own, drawn once and kept. */
function orderPlace(worldKey: string, robotId: string): number {
  const stream = `${worldKey}:tune:order:${robotId}`;
  let place = orderPlaces.get(stream);
  if (place === undefined) {
    place = alea(stream)();
    orderPlaces.set(stream, place);
  }
  return place;
}

/** `list` turned by `by`: started on its item `by` on, round and round. An empty list turns to itself. */
function turned<T>(list: readonly T[], by: number): T[] {
  const from = by % list.length;
  return [...list.slice(from), ...list.slice(0, from)];
}

/**
 * The ids of the robots that may be asked to sing, first to last (§1.12, A17). Each robot has a place, a draw of its
 * own (orderPlace). The freelancers (no `companyId`) come first in the order of their places, then the company
 * robots in theirs, and each of the two lists is turned by `carried` (tunePlaceAt's count of the carrying spans
 * before), so the next carrying span starts each list on its next robot. A robot's place is its own draw, so one
 * robot moving into or out of a company leaves every other robot where it was among its own list. Reads only `id`
 * and `companyId`. Pure.
 *
 * `first` is the listening switch (§1.16): the robot of that id leads the order, ahead of the freelancers, and the
 * rest follow as they were. An id the roster does not hold changes nothing.
 */
export function tuneOrder(
  worldKey: string,
  roster: readonly Pick<Robot, 'id' | 'companyId'>[],
  carried: number,
  first?: string,
): string[] {
  const inOrder = roster
    .map((robot) => ({ robot, place: orderPlace(worldKey, robot.id) }))
    .sort((a, b) => a.place - b.place)
    .map(({ robot }) => robot);
  const freelancers = inOrder.filter((robot) => !robot.companyId).map((robot) => robot.id);
  const companyRobots = inOrder.filter((robot) => robot.companyId).map((robot) => robot.id);
  const order = [...turned(freelancers, carried), ...turned(companyRobots, carried)];
  if (first === undefined || !order.includes(first)) return order;
  return [first, ...order.filter((id) => id !== first)];
}

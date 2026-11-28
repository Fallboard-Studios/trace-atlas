// ========================================
// THE WORLD TUNE'S PRESENTATION (docs/specs/WORLD_MELODY.md §1.9–§1.12)
// ========================================
// Where a world's tune is heard. Pure: every read is a function of the world's key and the measure, and the memo
// below only saves reading the fleet's journey again. A chord's length is never counted here: nextChordStart is asked.
import { TUNE_SHORT_TRIP_MEASURES } from '../constants';
import { nextChordStart } from './harmonySystem';
import { journeyKey, journeyTripAt } from './melodyJourney';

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

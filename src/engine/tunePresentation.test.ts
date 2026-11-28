// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi } from 'vitest';
import { tuneSpanAt } from './tunePresentation';
import type { TuneSpan } from './tunePresentation';
import * as harmonySystem from './harmonySystem';
import { nextChordStart, paletteForMeasure } from './harmonySystem';
import { journeyKey, journeyTripAt } from './melodyJourney';
import type { JourneyTrip } from './melodyJourney';
import { TUNE_SHORT_TRIP_MEASURES } from '../constants';

// ========================================
// HELPERS
// ========================================
/** Worlds whose fleet journeys the cases read, RUN measures each: about 140 trips a world. */
const WORLDS = ['21:-188', '0:0', '3:7', '-40:12', '100:100', '7:-3', '55:-9', '-12:-77'];
const RUN = 2000;
/** How far past a run the oracle reads, so the last span it needs has an end. */
const PAST = 200;

/** The fleet journey's trips in `world`, in order, as far as the first that ends after `measures` (journeyTripAt,
 *  which melodyJourney.test.ts holds to the journey's shares). */
function tripsOf(world: string, measures: number): JourneyTrip[] {
  const key = journeyKey(world, { kind: 'fleet' });
  const trips: JourneyTrip[] = [];
  // A trip is a measure long at least, so the walk never needs more reads than there are measures.
  for (let at = 0, reads = 0; at <= measures && reads <= measures + 1; reads++) {
    const trip = journeyTripAt(key, at);
    trips.push(trip);
    at = trip.end;
  }
  return trips;
}

/** A trip's length in measures. */
const lengthOf = (trip: JourneyTrip) => trip.end - trip.start;

/** Whether a chord begins on `measure`, read from the chord table: the measure before it plays another chord. */
const chordBeginsOn = (measure: number) =>
  measure === 0 || paletteForMeasure(measure).join() !== paletteForMeasure(measure - 1).join();

/**
 * The spans spec §1.9's rule gives `world` from its trips, enough to cover `measures`: one from measure 0, then one
 * from the chord start of every later trip longer than TUNE_SHORT_TRIP_MEASURES, where that is after the last span's
 * start. `chordStart` is where a chord begins at or after a measure: nextChordStart, or a case's own chords.
 */
function spansOf(world: string, measures = RUN, chordStart: (measure: number) => number = nextChordStart): TuneSpan[] {
  const starts = [0];
  for (const trip of tripsOf(world, measures + PAST).slice(1)) {
    const start = chordStart(trip.start);
    if (lengthOf(trip) > TUNE_SHORT_TRIP_MEASURES && start > starts[starts.length - 1]) starts.push(start);
  }
  // The last start read is only the end of the span before it.
  const spans = starts.slice(0, -1).map((start, index) => ({ index, start, end: starts[index + 1] }));
  expect(spans[spans.length - 1]?.end, `${world}: the oracle reaches past the run`).toBeGreaterThan(measures);
  return spans;
}

/** Every measure of `world` up to `measures` whose span is not the one `want` gives it, as lines for a failure. */
function spanMisses(world: string, want: readonly TuneSpan[], measures = RUN): string[] {
  const misses: string[] = [];
  for (const span of want) {
    for (let m = span.start; m < span.end && m <= measures; m++) {
      const got = tuneSpanAt(world, m);
      if (got.index !== span.index || got.start !== span.start || got.end !== span.end) {
        misses.push(`${world} m${m}: ${JSON.stringify(got)}, not ${JSON.stringify(span)}`);
      }
    }
  }
  return misses;
}

// ========================================
// TESTS
// ========================================
// Spans (roadmap 95, docs/specs/WORLD_MELODY.md §1.9): where one presentation of the world's tune holds. The oracle is
// the fleet journey's trips, read through journeyTripAt, and the chord table.
describe('tuneSpanAt (roadmap 95, spec §1.9)', () => {
  it('gives every measure the span it falls in: its count from 0 and the measures it runs over', () => {
    const misses: string[] = [];
    let spans = 0;
    for (const world of WORLDS) {
      const want = spansOf(world);
      misses.push(...spanMisses(world, want));
      spans += want.filter((span) => span.start <= RUN).length;
    }
    expect(misses.slice(0, 5)).toEqual([]);
    // Precondition: the worlds have spans to read, about 120 each.
    expect(spans).toBeGreaterThan(WORLDS.length * 80);
  });

  it('starts span 0 at measure 0 whatever its first trip is: a short first trip starts it as a long one does', () => {
    const firstTrip = (world: string) => journeyTripAt(journeyKey(world, { kind: 'fleet' }), 0);
    // Found by key: a world whose first trip is short, and one whose first trip is not.
    const candidates = Array.from({ length: 400 }, (_, x) => `${x}:0`);
    const shortFirst = candidates.find((world) => lengthOf(firstTrip(world)) <= TUNE_SHORT_TRIP_MEASURES);
    const longFirst = candidates.find((world) => lengthOf(firstTrip(world)) > TUNE_SHORT_TRIP_MEASURES);
    expect(shortFirst, 'no world found whose first trip is short').toBeDefined();
    expect(longFirst, 'no world found whose first trip is long').toBeDefined();
    for (const world of [shortFirst!, longFirst!]) {
      const span = tuneSpanAt(world, 0);
      expect(span.index, world).toBe(0);
      expect(span.start, world).toBe(0);
      // The whole first trip is span 0, to its last measure.
      expect(tuneSpanAt(world, firstTrip(world).end - 1), world).toEqual(span);
      expect(span, world).toEqual(spansOf(world, 60)[0]);
    }
  });

  it('starts no span on a trip of TUNE_SHORT_TRIP_MEASURES or fewer, which joins the span before, and one on a trip a measure longer', () => {
    let atTheLimit = 0;
    let aMeasureOver = 0;
    for (const world of WORLDS) {
      for (const trip of tripsOf(world, RUN).slice(1)) {
        const label = `${world} trip ${trip.index} (${trip.start} to ${trip.end})`;
        if (lengthOf(trip) <= TUNE_SHORT_TRIP_MEASURES) {
          if (lengthOf(trip) === TUNE_SHORT_TRIP_MEASURES) atTheLimit++;
          // Every measure of it is in the span the measure before it is in.
          const before = tuneSpanAt(world, trip.start - 1);
          for (let m = trip.start; m < trip.end; m++) expect(tuneSpanAt(world, m), `${label} m${m}`).toEqual(before);
        } else {
          if (lengthOf(trip) === TUNE_SHORT_TRIP_MEASURES + 1) aMeasureOver++;
          // A span starts where the trip's first chord begins, the next after the one before it.
          const start = nextChordStart(trip.start);
          const span = tuneSpanAt(world, start);
          expect(span.start, label).toBe(start);
          expect(span.index, label).toBe(tuneSpanAt(world, start - 1).index + 1);
        }
      }
    }
    // Preconditions: the worlds hold trips of exactly the limit and of exactly a measure over it.
    expect(atTheLimit).toBeGreaterThan(20);
    expect(aMeasureOver).toBeGreaterThan(10);
  });

  it('starts every span on a chord first measure, each after the one before, and covers the measures from 0 with no gap', () => {
    let starts = 0;
    for (const world of WORLDS) {
      expect(tuneSpanAt(world, 0), world).toMatchObject({ index: 0, start: 0 });
      for (let m = 1; m <= RUN; m++) {
        const span = tuneSpanAt(world, m);
        const before = tuneSpanAt(world, m - 1);
        expect(span.start, `${world} m${m}`).toBeLessThanOrEqual(m);
        expect(span.end, `${world} m${m}`).toBeGreaterThan(m);
        if (span.start === m) {
          starts++;
          // The span before ends here, and a chord begins here.
          expect(before.end, `${world} m${m}`).toBe(m);
          expect(before.index, `${world} m${m}`).toBe(span.index - 1);
          expect(chordBeginsOn(m), `${world} m${m}: a chord begins`).toBe(true);
        } else {
          expect(span, `${world} m${m}`).toEqual(before);
        }
      }
    }
    expect(starts).toBeGreaterThan(WORLDS.length * 80);
  });

  it('hands a trip that opens off a chord first measure its span a bar later, on the chord change', () => {
    let later = 0;
    for (const world of WORLDS) {
      for (const trip of tripsOf(world, RUN).slice(1)) {
        if (lengthOf(trip) <= TUNE_SHORT_TRIP_MEASURES || chordBeginsOn(trip.start)) continue;
        later++;
        const label = `${world} trip ${trip.index} (${trip.start} to ${trip.end})`;
        const start = nextChordStart(trip.start);
        expect(start, label).toBeGreaterThan(trip.start);
        // Up to the chord change the trip's measures are the span before's.
        const before = tuneSpanAt(world, trip.start - 1);
        for (let m = trip.start; m < start; m++) expect(tuneSpanAt(world, m), `${label} m${m}`).toEqual(before);
        expect(tuneSpanAt(world, start), label).toMatchObject({ index: before.index + 1, start });
      }
    }
    // Precondition: long trips do open inside a chord (they open with a drop, on an odd measure).
    expect(later).toBeGreaterThan(50);
  });

  it('gives the same spans for a world whichever measure is asked first', async () => {
    const world = 'spans-order:1';
    const want = Array.from({ length: 601 }, (_, m) => tuneSpanAt(world, m));
    vi.resetModules();
    const jumping = await import('./tunePresentation');
    for (const m of [600, 3, 451, 0, 99, 600, 17]) expect(jumping.tuneSpanAt(world, m), `m${m}`).toEqual(want[m]);
    vi.resetModules();
    const backwards = await import('./tunePresentation');
    for (let m = 600; m >= 0; m--) expect(backwards.tuneSpanAt(world, m), `m${m}`).toEqual(want[m]);
  });

  it('reads a negative or a non-finite measure as span 0, on a world not read before', () => {
    for (const [i, measure] of [Number.NaN, -1, -40, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY].entries()) {
      const world = `spans-odd-measure:${i}`;
      const got = tuneSpanAt(world, measure);
      expect(got, `${measure}`).toEqual(spansOf(world, 60)[0]);
      expect(got, `${measure}`).toEqual(tuneSpanAt(world, 0));
    }
  });

  it('reads measure 10,000 straight off, as the trips up to it give', () => {
    const world = 'spans-far:1';
    const want = spansOf(world, 10_000).find((span) => span.start <= 10_000 && span.end > 10_000);
    expect(want).toBeDefined();
    expect(tuneSpanAt(world, 10_000)).toEqual(want);
    // And a measure long before it afterwards.
    expect(tuneSpanAt(world, 7)).toEqual(spansOf(world, 60).find((span) => span.end > 7));
  });

  it('hands out a span of its own: a write to one changes no later read', () => {
    const world = 'spans-own:1';
    const first = tuneSpanAt(world, 90);
    const kept = { ...first };
    first.index = 99;
    first.start = -1;
    first.end = -1;
    expect(tuneSpanAt(world, 90)).toEqual(kept);
  });

  it('asks nextChordStart where a chord begins: under chords of eight measures a span starts on one, after the span before', () => {
    const eight = (measure: number) => Math.ceil(measure / 8) * 8;
    const chords = vi.spyOn(harmonySystem, 'nextChordStart').mockImplementation(eight);
    try {
      const misses: string[] = [];
      let joined = 0;
      // Worlds no other case reads, so their spans are read under these chords.
      for (const world of ['spans-eight:1', 'spans-eight:2', 'spans-eight:3']) {
        const want = spansOf(world, RUN, eight);
        for (const span of want) expect(span.start % 8, `${world} span ${span.index}`).toBe(0);
        misses.push(...spanMisses(world, want));
        // A long trip whose first chord begins no later than the last span did starts none.
        let last = 0;
        for (const trip of tripsOf(world, RUN).slice(1)) {
          if (lengthOf(trip) <= TUNE_SHORT_TRIP_MEASURES) continue;
          if (eight(trip.start) <= last) joined++;
          else last = eight(trip.start);
        }
      }
      expect(misses.slice(0, 5)).toEqual([]);
      // Precondition: under these chords two long trips do reach one chord change.
      expect(joined).toBeGreaterThan(5);
    } finally {
      chords.mockRestore();
    }
  });
});

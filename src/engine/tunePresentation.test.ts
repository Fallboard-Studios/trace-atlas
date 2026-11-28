// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi } from 'vitest';
import alea from 'alea';
import { tunePlaceAt, tuneSpanAt } from './tunePresentation';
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

// Which spans carry the tune (roadmap 95, docs/specs/WORLD_MELODY.md §1.10). The oracle is each span's own stream,
// read here by the name the spec gives it, over the spans of the block above.
describe('tunePlaceAt: which spans carry the tune (roadmap 95, spec §1.10)', () => {
  /** Span `index`'s roll in `world`: the first draw of the stream spec §1.10 names. */
  const rollOf = (world: string, index: number) => alea(`${world}:tune:span:${index}`)();
  /** Whether span `index` carries the tune at `amount`, by §1.10's rule. */
  const carriesAt = (world: string, amount: number, index: number) => index > 0 && rollOf(world, index) < amount / 100;
  /** The spans of `world` that start within the run. */
  const runSpans = (world: string) => spansOf(world).filter((span) => span.start <= RUN);

  it('never carries the tune in span 0, whatever the amount', () => {
    for (const world of WORLDS) {
      const { end } = tuneSpanAt(world, 0);
      for (const amount of [0, 1, 50, 99, 100]) {
        for (let m = 0; m < end; m++) expect(tunePlaceAt(world, amount, m), `${world} at ${amount} m${m}`).toBeNull();
        // A measure that reads as span 0 (tuneSpanAt) has no place either.
        for (const m of [-3, Number.NaN, Number.POSITIVE_INFINITY]) {
          expect(tunePlaceAt(world, amount, m), `${world} at ${amount} m${m}`).toBeNull();
        }
      }
    }
  });

  it('carries it in no span at 0 and in every later span at 100, the place holding the measure span', () => {
    let later = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world)) {
        for (let m = span.start; m < span.end; m++) {
          expect(tunePlaceAt(world, 0, m), `${world} at 0 m${m}`).toBeNull();
          if (span.index > 0) expect(tunePlaceAt(world, 100, m)?.span, `${world} at 100 m${m}`).toEqual(span);
        }
        if (span.index > 0) later++;
      }
    }
    expect(later).toBeGreaterThan(WORLDS.length * 80);
  });

  it('carries it in a later span whose roll is under the amount, as a share of 100, on every measure of the span', () => {
    for (const amount of [10, 30, 50, 70, 90]) {
      const misses: string[] = [];
      let carrying = 0;
      let spans = 0;
      for (const world of WORLDS) {
        for (const span of runSpans(world).slice(1)) {
          const want = carriesAt(world, amount, span.index);
          spans++;
          if (want) carrying++;
          for (let m = span.start; m < span.end; m++) {
            const place = tunePlaceAt(world, amount, m);
            const right = want
              ? place?.span.index === span.index && place.span.start === span.start && place.span.end === span.end
              : place === null;
            if (!right) misses.push(`${world} at ${amount} m${m} (span ${span.index}): ${JSON.stringify(place)}`);
          }
        }
      }
      expect(misses.slice(0, 5), `at ${amount}`).toEqual([]);
      // The dial is a share of spans: about that share of the worlds' later spans carry the tune.
      expect(Math.abs(carrying / spans - amount / 100), `at ${amount}: ${carrying} of ${spans}`).toBeLessThan(0.05);
    }
  });

  it('only adds spans as the amount rises: a span that carries at 30 still carries at 60', () => {
    const AMOUNTS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    let added = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world)) {
        const carrying = AMOUNTS.map((amount) => tunePlaceAt(world, amount, span.start) !== null);
        // From the first amount it carries at, it carries at every amount above.
        const first = carrying.indexOf(true);
        if (first >= 0) expect(carrying.slice(first), `${world} span ${span.index}`).toEqual(carrying.slice(first).fill(true));
        if (carrying[AMOUNTS.indexOf(60)] && !carrying[AMOUNTS.indexOf(30)]) added++;
      }
    }
    // Precondition: the rise from 30 to 60 does add spans.
    expect(added).toBeGreaterThan(100);
  });

  it('counts in carried the carrying spans before this one, at this amount', () => {
    let offTheIndex = 0;
    for (const amount of [30, 60, 100]) {
      for (const world of WORLDS) {
        // The carrying spans before the one being read, counted on the oracle.
        let before = 0;
        for (const span of runSpans(world)) {
          if (!carriesAt(world, amount, span.index)) continue;
          const label = `${world} at ${amount} span ${span.index}`;
          // The same on the span's first measure and its last.
          expect(tunePlaceAt(world, amount, span.start)?.carried, label).toBe(before);
          expect(tunePlaceAt(world, amount, span.end - 1)?.carried, label).toBe(before);
          // At 100 every later span carries, so span k has k − 1 before it.
          if (amount === 100) expect(before, label).toBe(span.index - 1);
          else if (before !== span.index - 1) offTheIndex++;
          before++;
        }
      }
    }
    // Precondition: under 100 the count is not the span count less one.
    expect(offTheIndex).toBeGreaterThan(200);
  });

  it('keeps no history: a read at one amount is the same after reads at another, and on a module that made none', async () => {
    const world = WORLDS[0];
    const measures = Array.from({ length: 401 }, (_, m) => m);
    const at30 = measures.map((m) => tunePlaceAt(world, 30, m));
    const at60 = measures.map((m) => tunePlaceAt(world, 60, m));
    expect(measures.map((m) => tunePlaceAt(world, 30, m))).toEqual(at30);
    // Precondition: the two amounts read differently here, and both carry the tune somewhere.
    expect(at60).not.toEqual(at30);
    expect(at30.some((place) => place !== null)).toBe(true);
    vi.resetModules();
    const fresh = await import('./tunePresentation');
    // Read backwards, at 60 alone, by a module that has read nothing.
    for (let m = 400; m >= 0; m--) expect(fresh.tunePlaceAt(world, 60, m), `m${m}`).toEqual(at60[m]);
  });

  it('reads an amount past the ends of the dial as that end, and a NaN as 0', () => {
    let carrying = 0;
    for (const world of WORLDS.slice(0, 2)) {
      for (let m = 0; m <= 400; m++) {
        const whole = tunePlaceAt(world, 100, m);
        if (whole) carrying++;
        expect(tunePlaceAt(world, 150, m), `${world} m${m}`).toEqual(whole);
        expect(tunePlaceAt(world, -5, m), `${world} m${m}`).toBeNull();
        expect(tunePlaceAt(world, Number.NaN, m), `${world} m${m}`).toBeNull();
      }
    }
    expect(carrying).toBeGreaterThan(400);
  });

  it('hands out a place of its own: a write to one changes no later read', () => {
    const world = WORLDS[0];
    // Span 1 first measure: at 100 it carries the tune.
    const measure = tuneSpanAt(world, 0).end;
    const first = tunePlaceAt(world, 100, measure);
    expect(first).not.toBeNull();
    const kept = structuredClone(first);
    first!.carried = 99;
    first!.span.index = 99;
    first!.span.start = -1;
    expect(tunePlaceAt(world, 100, measure)).toEqual(kept);
  });
});

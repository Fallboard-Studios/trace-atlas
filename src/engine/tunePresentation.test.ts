// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi } from 'vitest';
import alea from 'alea';
import {
  presentationOfDraw,
  spanPresentation,
  TUNE_PRESENTATIONS,
  tuneOrder,
  tunePartsAt,
  tunePlaceAt,
  tuneSpanAt,
} from './tunePresentation';
import type { TunePlace, TunePresentation, TuneSpan } from './tunePresentation';
import * as harmonySystem from './harmonySystem';
import { nextChordStart, paletteForMeasure } from './harmonySystem';
import { journeyKey, journeyTripAt } from './melodyJourney';
import type { JourneyTrip } from './melodyJourney';
import { TUNE_BARS, TUNE_PRESENTATION_WEIGHTS, TUNE_SHORT_TRIP_MEASURES, TUNE_WANDER_PRIMARY_ODDS } from '../constants';
import type { Robot } from '../types/Robot';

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

/** The spans of `world` that start within the run, under `chordStart`'s chords. */
const runSpans = (world: string, chordStart?: (measure: number) => number) =>
  spansOf(world, RUN, chordStart).filter((span) => span.start <= RUN);

/** Span `index`'s roll in `world`: the first draw of the stream spec §1.10 names. */
const rollOf = (world: string, index: number) => alea(`${world}:tune:span:${index}`)();

/** Whether span `index` carries the tune at `amount`, by §1.10's rule: span 0 whenever the dial is on, and a later
 *  span when its roll is under the dial's share. */
const carriesAt = (world: string, amount: number, index: number) =>
  index === 0 ? amount > 0 : index > 0 && rollOf(world, index) < amount / 100;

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
  it('carries the tune in span 0 at every amount above 0, with no span carried before it, and at 0 does not', () => {
    for (const world of WORLDS) {
      const span = tuneSpanAt(world, 0);
      for (let m = 0; m < span.end; m++) expect(tunePlaceAt(world, 0, m), `${world} at 0 m${m}`).toBeNull();
      for (const amount of [1, 50, 99, 100]) {
        for (let m = 0; m < span.end; m++) {
          const place = tunePlaceAt(world, amount, m);
          expect(place?.span, `${world} at ${amount} m${m}`).toEqual(span);
          expect(place?.carried, `${world} at ${amount} m${m}`).toBe(0);
        }
      }
    }
  });

  it('reads a negative or a non-finite measure as measure 0: its place with the dial on, none with it off', () => {
    for (const world of WORLDS) {
      for (const m of [-3, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(tunePlaceAt(world, 0, m), `${world} at 0 m${m}`).toBeNull();
        expect(tunePlaceAt(world, 50, m), `${world} at 50 m${m}`).toEqual(tunePlaceAt(world, 50, 0));
        expect(tunePlaceAt(world, 0, m, true), `${world} always m${m}`).toEqual(tunePlaceAt(world, 0, 0, true));
      }
      // Precondition: measure 0 has a place, on the tune's first bar.
      expect(tunePlaceAt(world, 50, 0)).toMatchObject({ cycleStart: 0, bar: 0 });
    }
  });

  it('carries it in no span at 0 and in every span at 100, the place holding the measure span', () => {
    let later = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world)) {
        for (let m = span.start; m < span.end; m++) {
          expect(tunePlaceAt(world, 0, m), `${world} at 0 m${m}`).toBeNull();
          expect(tunePlaceAt(world, 100, m)?.span, `${world} at 100 m${m}`).toEqual(span);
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
          // At 100 every span carries, so span k has k before it.
          if (amount === 100) expect(before, label).toBe(span.index);
          else if (before !== span.index) offTheIndex++;
          before++;
        }
      }
    }
    // Precondition: under 100 the count is not the span's own.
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

// The statement cycle, and the statement in the clear (roadmap 95, docs/specs/WORLD_MELODY.md §1.11, §1.14): a
// carrying span is cut into cycles from its first measure, the tune's bars and then as many of the lead's own.
describe('tunePlaceAt: the cycle, and the statement in the clear (roadmap 95, spec §1.11, §1.14)', () => {
  /** A cycle in measures (A16). */
  const CYCLE = 2 * TUNE_BARS;

  /** What §1.11 gives measure `m` of a carrying `span`: its cycle's first measure, and the bar of the tune it plays,
   *  which it has only when the statement's bars are all inside the span. */
  const cycleOf = (span: TuneSpan, m: number) => {
    const into = (m - span.start) % CYCLE;
    const cycleStart = m - into;
    return { cycleStart, bar: into < TUNE_BARS && cycleStart + TUNE_BARS <= span.end ? into : null };
  };

  /** Every measure of the carrying spans in `spans` whose cycle is not cycleOf's, as lines for a failure. */
  const cycleMisses = (world: string, amount: number, spans: readonly TuneSpan[]) => {
    const misses: string[] = [];
    for (const span of spans) {
      if (!carriesAt(world, amount, span.index)) continue;
      for (let m = span.start; m < span.end; m++) {
        const place = tunePlaceAt(world, amount, m);
        const want = cycleOf(span, m);
        if (place?.cycleStart !== want.cycleStart || place.bar !== want.bar) {
          misses.push(`${world} at ${amount} m${m} (span ${span.start} to ${span.end}): ${JSON.stringify(place)}`);
        }
      }
    }
    return misses;
  };

  it('reads bar 0, 1, null, null, round and round from the span first measure, cycleStart each cycle first measure', () => {
    // Written out for a tune of two bars.
    expect(TUNE_BARS).toBe(2);
    let read = 0;
    let offTheGrid = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world).slice(1)) {
        if (span.end - span.start < 8) continue;
        read++;
        // Counted from the span, not on a grid of the measures: many spans start partway through one.
        if (span.start % 4 !== 0) offTheGrid++;
        const places = Array.from({ length: 8 }, (_, k) => tunePlaceAt(world, 100, span.start + k));
        const label = `${world} span ${span.index} (${span.start} to ${span.end})`;
        expect(places.map((place) => place?.bar), label).toEqual([0, 1, null, null, 0, 1, null, null]);
        expect(places.map((place) => (place ? place.cycleStart - span.start : null)), label).toEqual([0, 0, 0, 0, 4, 4, 4, 4]);
      }
    }
    expect(read).toBeGreaterThan(WORLDS.length * 50);
    expect(offTheGrid).toBeGreaterThan(100);
  });

  it('cuts every carrying span into cycles from its first measure, at any amount', () => {
    for (const amount of [30, 60, 100]) {
      const misses: string[] = [];
      for (const world of WORLDS) misses.push(...cycleMisses(world, amount, runSpans(world)));
      expect(misses.slice(0, 5), `at ${amount}`).toEqual([]);
    }
  });

  it('starts no statement that would not finish in the span: one measure left reads null in a place still not null, two left start it', () => {
    // Written out for a tune of two bars.
    expect(TUNE_BARS).toBe(2);
    // Spans of an odd length need chords of another length: under chords a measure long, a span starts on its trip's
    // own first measure, and a trip that opens with a drop starts on an odd one.
    const oneMeasure = (measure: number) => measure;
    const chords = vi.spyOn(harmonySystem, 'nextChordStart').mockImplementation(oneMeasure);
    try {
      /** How many spans leave their last cycle 0, 1, 2 and 3 measures. */
      const leaving = [0, 0, 0, 0];
      const misses: string[] = [];
      // Worlds no other case reads, so their spans are read under these chords.
      for (const world of ['cycle-one:1', 'cycle-one:2', 'cycle-one:3', 'cycle-one:4']) {
        const spans = runSpans(world, oneMeasure).slice(1);
        misses.push(...cycleMisses(world, 100, spans));
        for (const span of spans) {
          const left = (span.end - span.start) % 4;
          leaving[left]++;
          const last = Array.from({ length: left }, (_, k) => tunePlaceAt(world, 100, span.end - left + k));
          const label = `${world} span ${span.index} (${span.start} to ${span.end})`;
          // The span still has a lead on those measures: each has a place, in the cycle they start.
          expect(last.map((place) => place?.cycleStart), label).toEqual(last.map(() => span.end - left));
          expect(last.map((place) => place?.bar), label).toEqual([[], [null], [0, 1], [0, 1, null]][left]);
        }
      }
      expect(misses.slice(0, 5)).toEqual([]);
      // Preconditions: spans leave one measure, two and three.
      expect(leaving[1]).toBeGreaterThan(10);
      expect(leaving[2]).toBeGreaterThan(10);
      expect(leaving[3]).toBeGreaterThan(10);
    } finally {
      chords.mockRestore();
    }
  });

  it('is in the clear on exactly the tune bars of the first cycle of a carrying span that follows no carrying span: span 0, and one after a span without the tune', () => {
    let afterNone = 0;
    let afterCarrying = 0;
    for (const amount of [30, 60]) {
      for (const world of WORLDS) {
        for (const span of runSpans(world)) {
          if (!carriesAt(world, amount, span.index)) continue;
          const follows = span.index > 0 && carriesAt(world, amount, span.index - 1);
          if (follows) afterCarrying++;
          else afterNone++;
          for (let m = span.start; m < span.end; m++) {
            // The first cycle's tune bars, and no other measure of the span.
            const want = !follows && m - span.start < TUNE_BARS;
            expect(tunePlaceAt(world, amount, m)?.clear, `${world} at ${amount} span ${span.index} m${m}`).toBe(want);
          }
        }
      }
    }
    // Preconditions: carrying spans follow spans without the tune, and follow carrying ones.
    expect(afterNone).toBeGreaterThan(200);
    expect(afterCarrying).toBeGreaterThan(200);
  });

  it('at 100 states the tune in the clear once a world: as it opens, in span 0', () => {
    for (const world of WORLDS) {
      const clear: number[] = [];
      for (let m = 0; m <= RUN; m++) if (tunePlaceAt(world, 100, m)?.clear) clear.push(m);
      // Precondition: span 0 holds a statement.
      expect(tuneSpanAt(world, 0).end, world).toBeGreaterThanOrEqual(TUNE_BARS);
      expect(clear, world).toEqual(Array.from({ length: TUNE_BARS }, (_, k) => k));
    }
  });
});

// The order of singers (roadmap 95, docs/specs/WORLD_MELODY.md §1.12). The oracle is each robot's own stream, read
// here by the name the spec gives it.
describe('tuneOrder (roadmap 95, spec §1.12)', () => {
  type Singer = Pick<Robot, 'id' | 'companyId'>;

  /** A roster of twelve, its ids written for these cases: four robots of one company, three of another, five
   *  freelancers. The two lists are of different lengths, so a turn of one is not a turn of the other. */
  const ROSTER: Singer[] = Array.from({ length: 12 }, (_, i) => ({
    id: `roster-${i}`,
    ...(i < 4 ? { companyId: 'co-a' } : i < 7 ? { companyId: 'co-b' } : {}),
  }));
  const idsOf = (roster: readonly Singer[]) => roster.map((robot) => robot.id);

  /** A robot's place in `world`'s order: the first draw of the stream spec §1.12 names. */
  const drawOf = (world: string, id: string) => alea(`${world}:tune:order:${id}`)();
  /** One of `roster`'s two lists, the company robots or the freelancers, in the order of its robots' draws. */
  const listOf = (world: string, roster: readonly Singer[], inCompany: boolean) =>
    idsOf(roster.filter((robot) => (robot.companyId !== undefined) === inCompany)).sort(
      (a, b) => drawOf(world, a) - drawOf(world, b),
    );
  /** `list` started on its item `by` on, round and round. */
  const turn = (list: readonly string[], by: number) => list.map((_, i) => list[(i + by) % list.length]);
  /** The order §1.12 gives: the freelancers, then the company robots, each list turned by `carried`. */
  const orderOf = (world: string, roster: readonly Singer[], carried: number) => [
    ...turn(listOf(world, roster, false), carried),
    ...turn(listOf(world, roster, true), carried),
  ];

  it('puts the freelancers first in the order of their draws, then the company robots in theirs', () => {
    const orders = new Set<string>();
    for (const world of WORLDS) {
      const order = tuneOrder(world, ROSTER, 0);
      expect(order, world).toEqual([...listOf(world, ROSTER, false), ...listOf(world, ROSTER, true)]);
      orders.add(order.join());
    }
    // Preconditions: each world has an order of its own, and none is the order the roster lists its robots in.
    expect(orders.size).toBe(WORLDS.length);
    const asListed = [...ROSTER.filter((robot) => !robot.companyId), ...ROSTER.filter((robot) => robot.companyId)];
    expect(orders.has(idsOf(asListed).join())).toBe(false);
  });

  it('gives the same order for the same world and roster, whatever order the roster lists its robots in', () => {
    for (const world of WORLDS) {
      const order = tuneOrder(world, ROSTER, 3);
      const again = tuneOrder(world, ROSTER, 3);
      expect(again, world).toEqual(order);
      expect(tuneOrder(world, [...ROSTER].reverse(), 3), world).toEqual(order);
      // A list of its own: a write to one changes no later read.
      order.reverse();
      order.pop();
      expect(tuneOrder(world, ROSTER, 3), world).toEqual(again);
    }
  });

  it('keeps every freelancer before every company robot, whatever the turn, and names every robot once', () => {
    const freelancers = new Set(idsOf(ROSTER.filter((robot) => !robot.companyId)));
    for (const world of WORLDS) {
      for (let carried = 0; carried <= 40; carried++) {
        const order = tuneOrder(world, ROSTER, carried);
        expect([...order].sort(), `${world} carried ${carried}`).toEqual(idsOf(ROSTER).sort());
        expect(new Set(order.slice(0, freelancers.size)), `${world} carried ${carried}`).toEqual(freelancers);
      }
    }
  });

  it('turns each list by carried: carried + 1 starts each list on its next robot, and a turn past the end of a list wraps', () => {
    for (const world of WORLDS) {
      const free = listOf(world, ROSTER, false);
      const company = listOf(world, ROSTER, true);
      for (let carried = 0; carried <= 40; carried++) {
        expect(tuneOrder(world, ROSTER, carried), `${world} carried ${carried}`).toEqual(orderOf(world, ROSTER, carried));
      }
      // Written out: the next carrying span starts each list on its next robot, the first gone to its own list's end.
      const first = tuneOrder(world, ROSTER, 0);
      const next = tuneOrder(world, ROSTER, 1);
      expect(next[0], world).toBe(first[1]);
      expect(next[free.length - 1], world).toBe(first[0]);
      expect(next[free.length], world).toBe(first[free.length + 1]);
      expect(next[next.length - 1], world).toBe(first[free.length]);
      // A turn as long as one list brings that list round to its start, and not the other.
      const round = tuneOrder(world, ROSTER, free.length);
      expect(round.slice(0, free.length), world).toEqual(free);
      expect(round.slice(free.length), world).not.toEqual(company);
      expect(tuneOrder(world, ROSTER, 1_000_003), world).toEqual(orderOf(world, ROSTER, 1_000_003));
    }
  });

  it('leaves every other robot its place among its own list when one robot moves into a company, or out of one', () => {
    for (const world of WORLDS) {
      const before = tuneOrder(world, ROSTER, 0);
      for (const moved of ROSTER) {
        const roster = ROSTER.map((robot): Singer => {
          if (robot.id !== moved.id) return robot;
          return robot.companyId ? { id: robot.id } : { id: robot.id, companyId: 'co-a' };
        });
        const label = `${world}, ${moved.id} moved`;
        const after = tuneOrder(world, roster, 0);
        // The other eleven read in the order they did: nobody else changed lists, or places in a list.
        expect(after.filter((id) => id !== moved.id), label).toEqual(before.filter((id) => id !== moved.id));
        // The robot that moved is in its new list, where its own draw puts it, at any turn.
        for (let carried = 0; carried <= 10; carried++) {
          expect(tuneOrder(world, roster, carried), `${label}, carried ${carried}`).toEqual(orderOf(world, roster, carried));
        }
      }
    }
  });

  it('reads an empty roster, a roster of one list alone, and a roster of one robot', () => {
    const world = WORLDS[0];
    expect(tuneOrder(world, [], 3)).toEqual([]);
    const freelancers = ROSTER.filter((robot) => !robot.companyId);
    const company = ROSTER.filter((robot) => robot.companyId);
    for (let carried = 0; carried <= 12; carried++) {
      expect(tuneOrder(world, freelancers, carried), `carried ${carried}`).toEqual(turn(listOf(world, ROSTER, false), carried));
      expect(tuneOrder(world, company, carried), `carried ${carried}`).toEqual(turn(listOf(world, ROSTER, true), carried));
      expect(tuneOrder(world, [{ id: 'roster-4', companyId: 'co-b' }], carried), `carried ${carried}`).toEqual(['roster-4']);
      expect(tuneOrder(world, [{ id: 'roster-9' }], carried), `carried ${carried}`).toEqual(['roster-9']);
    }
  });

  it('gives the same order whichever world and roster is asked first', async () => {
    const want = WORLDS.map((world) => tuneOrder(world, ROSTER, 2));
    vi.resetModules();
    const fresh = await import('./tunePresentation');
    // A module that has read nothing, asked the last world first and a part of the roster before the whole.
    for (let i = WORLDS.length - 1; i >= 0; i--) {
      fresh.tuneOrder(WORLDS[i], ROSTER.slice(5), 9);
      expect(fresh.tuneOrder(WORLDS[i], ROSTER, 2), WORLDS[i]).toEqual(want[i]);
    }
  });
});

// ========================================
// THE LISTENING SWITCH (roadmap 95 Task 33, spec §1.16): two plain arguments, so the pure functions read no URL.
// ========================================
describe('tunePlaceAt with always: every span carries the tune (roadmap 95, spec §1.16)', () => {
  it('gives measure 0 a place at any amount, 0 included, and every measure after it', () => {
    for (const world of WORLDS) {
      for (const amount of [0, 30, 100]) {
        expect(tunePlaceAt(world, amount, 0, true), `${world} at ${amount}`).not.toBeNull();
        for (let measure = 0; measure < PAST; measure++) {
          expect(tunePlaceAt(world, amount, measure, true), `${world} at ${amount}, measure ${measure}`).not.toBeNull();
        }
      }
      // Without it the dial is read: at 0 measure 0 has no place.
      expect(tunePlaceAt(world, 0, 0), world).toBeNull();
      expect(tunePlaceAt(world, 0, 0, false), world).toBeNull();
    }
  });

  it('is the same place whatever the amount: the dial is not read', () => {
    for (const world of WORLDS) {
      for (let measure = 0; measure < PAST; measure++) {
        const at100 = tunePlaceAt(world, 100, measure, true);
        expect(tunePlaceAt(world, 0, measure, true), `${world} measure ${measure}`).toEqual(at100);
        expect(tunePlaceAt(world, 37, measure, true), `${world} measure ${measure}`).toEqual(at100);
      }
    }
  });

  it('counts every span before as a carrying one, span 0 among them, and cuts span 0 into cycles from measure 0', () => {
    for (const world of WORLDS) {
      const spans = runSpans(world);
      for (const span of spans.slice(0, 12)) {
        const place = tunePlaceAt(world, 0, span.start, true)!;
        expect(place.span, `${world} span ${span.index}`).toEqual(span);
        expect(place.carried, `${world} span ${span.index}`).toBe(span.index);
        expect(place.cycleStart, `${world} span ${span.index}`).toBe(span.start);
      }
      const span0 = spans[0];
      // Span 0 from measure 0: the tune's bars where a whole statement fits, the lead's own after them.
      for (let measure = 0; measure < Math.min(span0.end, 8); measure++) {
        const into = measure % (2 * TUNE_BARS);
        const cycleStart = measure - into;
        const want = into < TUNE_BARS && cycleStart + TUNE_BARS <= span0.end ? into : null;
        expect(tunePlaceAt(world, 0, measure, true)!.bar, `${world} measure ${measure}`).toBe(want);
      }
    }
  });

  it('never states the tune in the clear: no span follows one without it', () => {
    let tuneBars = 0;
    for (const world of WORLDS) {
      for (let measure = 0; measure < RUN; measure++) {
        const place = tunePlaceAt(world, 50, measure, true)!;
        expect(place.clear, `${world} measure ${measure}`).toBe(false);
        if (place.bar !== null) tuneBars++;
      }
      // Without it, the same world at the same amount does state it in the clear somewhere.
      const clears = Array.from({ length: RUN }, (_, measure) => tunePlaceAt(world, 50, measure)).filter((place) => place?.clear);
      expect(clears.length, world).toBeGreaterThan(0);
    }
    expect(tuneBars).toBeGreaterThan(1000);
  });

  it('leaves a read without it as it was: the argument defaults to off, and a read with it changes no later read without', () => {
    for (const world of WORLDS) {
      const before = Array.from({ length: PAST }, (_, measure) => tunePlaceAt(world, 50, measure));
      Array.from({ length: PAST }, (_, measure) => tunePlaceAt(world, 50, measure, true));
      expect(Array.from({ length: PAST }, (_, measure) => tunePlaceAt(world, 50, measure)), world).toEqual(before);
      expect(Array.from({ length: PAST }, (_, measure) => tunePlaceAt(world, 50, measure, false)), world).toEqual(before);
    }
  });
});

describe('tuneOrder with first: one robot ahead of the order (roadmap 95, spec §1.16)', () => {
  type Singer = Pick<Robot, 'id' | 'companyId'>;
  /** Twelve robots, the ids written for these cases: four of one company, three of another, five freelancers. */
  const ROSTER: Singer[] = Array.from({ length: 12 }, (_, i) => ({
    id: `first-${i}`,
    ...(i < 4 ? { companyId: 'co-a' } : i < 7 ? { companyId: 'co-b' } : {}),
  }));

  it('puts the named robot first and leaves the rest in the order they had', () => {
    for (const world of WORLDS) {
      for (const carried of [0, 1, 7]) {
        const order = tuneOrder(world, ROSTER, carried);
        for (const robot of ROSTER) {
          const led = tuneOrder(world, ROSTER, carried, robot.id);
          expect(led[0], `${world} ${robot.id}`).toBe(robot.id);
          expect(led.slice(1), `${world} ${robot.id}`).toEqual(order.filter((id) => id !== robot.id));
          expect(led).toHaveLength(ROSTER.length);
        }
      }
    }
  });

  it('puts a company robot ahead of every freelancer when it is the one named', () => {
    const world = WORLDS[0];
    const led = tuneOrder(world, ROSTER, 0, 'first-2');
    expect(led[0]).toBe('first-2');
    expect(ROSTER.find((robot) => robot.id === led[1])?.companyId).toBeUndefined();
  });

  it('changes nothing for an id the roster does not hold, for none, and for an empty one', () => {
    for (const world of WORLDS) {
      const order = tuneOrder(world, ROSTER, 2);
      expect(tuneOrder(world, ROSTER, 2, 'nobody'), world).toEqual(order);
      expect(tuneOrder(world, ROSTER, 2, undefined), world).toEqual(order);
      expect(tuneOrder(world, ROSTER, 2, ''), world).toEqual(order);
    }
    expect(tuneOrder(WORLDS[0], [], 0, 'first-1')).toEqual([]);
  });
});

// The presentation draw (roadmap 95 feature B, docs/specs/WORLD_MELODY_B.md §1.3, B3): a carrying span presents the
// tune one of four ways, drawn front-weighted; span 0 is alternating.
describe('the presentation draw (roadmap 95 feature B, spec B §1.3)', () => {
  /** The test's own reading of the weights: each presentation's stretch of a draw, laid end to end in order. */
  const TOTAL = TUNE_PRESENTATION_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  const oracleOf = (draw: number): TunePresentation => {
    let below = 0;
    for (const [i, weight] of TUNE_PRESENTATION_WEIGHTS.entries()) {
      below += weight / TOTAL;
      if (draw < below) return TUNE_PRESENTATIONS[i];
    }
    return TUNE_PRESENTATIONS[TUNE_PRESENTATIONS.length - 1];
  };
  /** Span `index`'s draw in `world`: the first draw of the stream §1.3 names. */
  const drawOf = (world: string, index: number) => oracleOf(alea(`${world}:tune:presentation:${index}`)());

  it('lists the four presentations in the draw order, weighted 4, 3, 2, 1', () => {
    expect(TUNE_PRESENTATIONS).toEqual(['alternating', 'duet', 'wandering', 'sparse']);
    expect(TUNE_PRESENTATION_WEIGHTS).toEqual([4, 3, 2, 1]);
  });

  it('reads a draw against the running sums of the weights: each boundary goes to the later presentation', () => {
    const cases: [number, TunePresentation][] = [
      [0, 'alternating'],
      [0.3999, 'alternating'],
      [0.4, 'duet'],
      [0.6999, 'duet'],
      [0.7, 'wandering'],
      [0.8999, 'wandering'],
      [0.9, 'sparse'],
      [0.99999, 'sparse'],
    ];
    for (const [draw, want] of cases) expect(presentationOfDraw(draw), `draw ${draw}`).toBe(want);
  });

  it('gives span 0 alternating at every key, on every measure of it, at every dial above 0 and under always', () => {
    const keys = [...WORLDS, ...Array.from({ length: 40 }, (_, i) => `${i * 7}:${-i * 3}`)];
    let notAlternating = 0;
    for (const world of keys) {
      expect(spanPresentation(world, 0), world).toBe('alternating');
      if (drawOf(world, 0) !== 'alternating') notAlternating++;
      for (const amount of [1, 50, 100]) expect(tunePlaceAt(world, amount, 0)?.presentation, `${world} at ${amount}`).toBe('alternating');
      expect(tunePlaceAt(world, 0, 0, true)?.presentation, `${world} always`).toBe('alternating');
    }
    for (const world of WORLDS) {
      const span = tuneSpanAt(world, 0);
      for (let m = 0; m < span.end; m++) expect(tunePlaceAt(world, 100, m)?.presentation, `${world} m${m}`).toBe('alternating');
    }
    // Precondition: span 0's own draw is often something else, so the rule is what makes it alternating.
    expect(notAlternating).toBeGreaterThan(20);
  });

  it('gives a later span its draw on every measure of it, the same at every dial that carries it', () => {
    let spans = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world).slice(1, 40)) {
        const want = drawOf(world, span.index);
        expect(spanPresentation(world, span.index), `${world} span ${span.index}`).toBe(want);
        for (const amount of [30, 70, 100]) {
          for (const m of [span.start, span.end - 1]) {
            const place = tunePlaceAt(world, amount, m);
            if (place) expect(place.presentation, `${world} at ${amount} m${m}`).toBe(want);
          }
        }
        spans++;
      }
    }
    expect(spans).toBeGreaterThan(WORLDS.length * 30);
  });

  it('gives the same presentation whichever measure is asked first, on a module that has read nothing', async () => {
    const world = WORLDS[2];
    const measures = Array.from({ length: 401 }, (_, m) => m);
    const forwards = measures.map((m) => tunePlaceAt(world, 100, m)?.presentation);
    vi.resetModules();
    const fresh = await import('./tunePresentation');
    for (let m = 400; m >= 0; m--) expect(fresh.tunePlaceAt(world, 100, m)?.presentation, `m${m}`).toBe(forwards[m]);
    // Precondition: the run meets more than one presentation.
    expect(new Set(forwards).size).toBeGreaterThan(1);
  });

  it('counts barOfSpan from the span first measure as 0 up to its last, on every carrying span', () => {
    let spans = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world).slice(0, 40)) {
        for (let m = span.start; m < span.end; m++) {
          expect(tunePlaceAt(world, 100, m)?.barOfSpan, `${world} m${m}`).toBe(m - span.start);
        }
        spans++;
      }
    }
    expect(spans).toBeGreaterThan(WORLDS.length * 30);
  });

  it('is afterSilence on span 0 and on a carrying span after one that did not carry, on every measure of it', () => {
    let afterQuiet = 0;
    let afterTune = 0;
    for (const world of WORLDS) {
      for (const span of runSpans(world).slice(0, 60)) {
        if (!carriesAt(world, 50, span.index)) continue;
        const want = span.index === 0 || !carriesAt(world, 50, span.index - 1);
        for (const m of [span.start, span.start + 1, span.end - 1]) {
          if (m >= span.end) continue;
          expect(tunePlaceAt(world, 50, m)?.afterSilence, `${world} span ${span.index} m${m}`).toBe(want);
        }
        if (want && span.index > 0) afterQuiet++;
        if (!want) afterTune++;
      }
    }
    // Precondition: both kinds of later span are met.
    expect(afterQuiet).toBeGreaterThan(20);
    expect(afterTune).toBeGreaterThan(20);
  });

  it('is never afterSilence at 100 past span 0, nor anywhere under always', () => {
    for (const world of WORLDS) {
      for (const span of runSpans(world).slice(0, 40)) {
        expect(tunePlaceAt(world, 100, span.start)?.afterSilence, `${world} span ${span.index}`).toBe(span.index === 0);
        expect(tunePlaceAt(world, 0, span.start, true)?.afterSilence, `${world} always span ${span.index}`).toBe(false);
        expect(tunePlaceAt(world, 0, span.end - 1, true)?.afterSilence, `${world} always span ${span.index}`).toBe(false);
      }
    }
  });

  it('draws the four at about 40, 30, 20 and 10 % over 4,000 keys', () => {
    const counts = new Map<TunePresentation, number>(TUNE_PRESENTATIONS.map((p) => [p, 0]));
    const KEYS = 4000;
    for (let i = 0; i < KEYS; i++) {
      const presentation = spanPresentation(`share-${i}`, 1 + (i % 5));
      counts.set(presentation, counts.get(presentation)! + 1);
    }
    for (const [i, presentation] of TUNE_PRESENTATIONS.entries()) {
      const share = counts.get(presentation)! / KEYS;
      expect(Math.abs(share - TUNE_PRESENTATION_WEIGHTS[i] / TOTAL), `${presentation}: ${share}`).toBeLessThan(0.02);
    }
  });

  // roadmap 95 feature B Task 17 (spec B §1.8, B14): `always` takes a presentation's name too.
  it('gives every span, span 0 included, the named presentation under always=<presentation>, and nothing is in the clear', () => {
    for (const world of WORLDS) {
      for (const presentation of TUNE_PRESENTATIONS) {
        for (const m of [0, 1, 7, 40]) {
          const place = tunePlaceAt(world, 0, m, presentation);
          expect(place?.presentation, `${world} m${m} ${presentation}`).toBe(presentation);
          expect(place?.clear, `${world} m${m} ${presentation}`).toBe(false);
        }
      }
    }
  });

  it('leaves each span drawing as it is under always=true alone, span 0 included', () => {
    for (const world of WORLDS) {
      for (const m of [0, 1, 7, 40]) {
        expect(tunePlaceAt(world, 0, m, true)?.presentation, `${world} m${m}`).toBe(tunePlaceAt(world, 100, m)?.presentation);
      }
    }
  });
});

// What each part sings, bar by bar (roadmap 95 feature B, docs/specs/WORLD_MELODY_B.md §1.4).
describe('tunePartsAt (roadmap 95 feature B, spec B §1.4)', () => {
  /** Every carrying measure of `world`'s first 400 at `amount`, with its place. */
  const placesOf = (world: string, amount: number) =>
    Array.from({ length: 400 }, (_, m) => ({ m, place: tunePlaceAt(world, amount, m) })).filter(
      (read): read is { m: number; place: TunePlace } => read.place !== null,
    );

  describe('alternating', () => {
    it('gives the first part the bar of the tune where place.bar has one and own where it is null, on the alternating cycle, with no second part', () => {
      let tuneBars = 0;
      let own = 0;
      for (const world of WORLDS) {
        for (const amount of [50, 100]) {
          for (const { m, place } of placesOf(world, amount)) {
            const parts = tunePartsAt(world, place, 'alternating');
            const label = `${world} at ${amount} m${m}`;
            expect(parts.first, label).toEqual({ sings: place.bar ?? 'own', cycleStart: place.cycleStart });
            expect(parts.second, label).toBeNull();
            if (place.bar === null) own++;
            else tuneBars++;
          }
        }
      }
      // Precondition: both kinds of bar are read, many times.
      expect(tuneBars).toBeGreaterThan(1000);
      expect(own).toBeGreaterThan(1000);
    });
  });

  describe('duet', () => {
    it('sings the primary in the first part on every bar, and rests then sings the secondary in the second, on two-bar cycles from the span first measure', () => {
      let read = 0;
      for (const world of WORLDS) {
        for (const { m, place } of placesOf(world, 100)) {
          const parts = tunePartsAt(world, place, 'duet');
          const into = (m - place.span.start) % 2;
          const label = `${world} m${m}`;
          expect(parts.first, label).toEqual({ sings: 0, cycleStart: m - into });
          expect(parts.second, label).toEqual({ sings: into === 0 ? 'rest' : 1, cycleStart: m - into });
          read++;
        }
      }
      expect(read).toBeGreaterThan(3000);
    });

    it('ends a span of odd length on a cycle cut to its first bar: the second part rests there', () => {
      // Under today's two-measure chords every span is even, so the span is written for the case: 10 to 15.
      const span = { index: 3, start: 10, end: 15 };
      const placeOn = (m: number): TunePlace => ({
        span,
        carried: 2,
        cycleStart: m - ((m - 10) % 4),
        bar: null,
        clear: false,
        presentation: 'duet',
        barOfSpan: m - 10,
        afterSilence: false,
      });
      const sung = [10, 11, 12, 13, 14].map((m) => tunePartsAt('odd', placeOn(m), 'duet'));
      expect(sung.map((parts) => [parts.first?.sings, parts.second?.sings])).toEqual([[0, 'rest'], [0, 1], [0, 'rest'], [0, 1], [0, 'rest']]);
      expect(sung.map((parts) => parts.first?.cycleStart)).toEqual([10, 10, 12, 12, 14]);
      expect(sung.map((parts) => parts.second?.cycleStart)).toEqual([10, 10, 12, 12, 14]);
      // On the live worlds, an even span's last bar sings the secondary.
      for (const world of WORLDS) {
        for (const live of runSpans(world).slice(0, 20)) {
          if ((live.end - live.start) % 2 === 1) continue;
          expect(tunePartsAt(world, tunePlaceAt(world, 100, live.end - 1)!, 'duet').second?.sings, `${world} span ${live.index}`).toBe(1);
        }
      }
    });

    it('is a pure read: the same parts for the same place on a second read, whatever was read between', () => {
      const world = WORLDS[1];
      const reads = placesOf(world, 100);
      const first = reads.map(({ place }) => tunePartsAt(world, place, 'duet'));
      for (const { place } of reads.slice(0, 50)) tunePartsAt(world, place, 'alternating');
      expect(reads.map(({ place }) => tunePartsAt(world, place, 'duet'))).toEqual(first);
    });
  });

  /** A place written for a case, on a span from 10 to `end`, at measure `m`. */
  const writtenPlace = (m: number, end: number, index = 3): TunePlace => ({
    span: { index, start: 10, end },
    carried: 2,
    cycleStart: m - ((m - 10) % 4),
    bar: null,
    clear: false,
    presentation: 'wandering',
    barOfSpan: m - 10,
    afterSilence: false,
  });

  describe('wandering', () => {
    /** The roll §1.4 names for bar `bar` of span `index` in `world`. */
    const rollOf = (world: string, index: number, bar: number) => alea(`${world}:tune:wander:${index}:${bar}`)();

    it('sings the primary on the span first bar at every key, on a one-bar cycle, with no second part', () => {
      for (const world of [...WORLDS, ...Array.from({ length: 30 }, (_, i) => `w${i}`)]) {
        for (const index of [1, 2, 7]) {
          const parts = tunePartsAt(world, writtenPlace(10, 30, index), 'wandering');
          expect(parts, `${world} span ${index}`).toEqual({ first: { sings: 0, cycleStart: 10 }, second: null });
        }
      }
    });

    it('sings a later bar the primary on a roll under TUNE_WANDER_PRIMARY_ODDS and the secondary otherwise, its cycle the bar itself', () => {
      for (const world of WORLDS) {
        for (let m = 11; m < 30; m++) {
          const parts = tunePartsAt(world, writtenPlace(m, 30), 'wandering');
          const want = rollOf(world, 3, m - 10) < TUNE_WANDER_PRIMARY_ODDS ? 0 : 1;
          expect(parts, `${world} m${m}`).toEqual({ first: { sings: want, cycleStart: m }, second: null });
        }
      }
    });

    it('sings the primary on about two bars in three over 4,000 later bars', () => {
      let primary = 0;
      const BARS = 4000;
      for (let i = 0; i < BARS; i++) {
        const bar = 1 + (i % 20);
        if (tunePartsAt(`wander-${Math.floor(i / 20)}`, writtenPlace(10 + bar, 40), 'wandering').first?.sings === 0) primary++;
      }
      expect(TUNE_WANDER_PRIMARY_ODDS).toBeCloseTo(2 / 3, 10);
      expect(Math.abs(primary / BARS - 2 / 3), `${primary} of ${BARS}`).toBeLessThan(0.02);
    });

    it('gives the same bar the same melody on a second read, and reads its own span stream', () => {
      const world = WORLDS[0];
      const once = Array.from({ length: 20 }, (_, i) => tunePartsAt(world, writtenPlace(10 + i, 30), 'wandering'));
      const again = Array.from({ length: 20 }, (_, i) => tunePartsAt(world, writtenPlace(10 + i, 30), 'wandering'));
      expect(again).toEqual(once);
      // Another span index reads other rolls: somewhere in the twenty bars the melody differs.
      const other = Array.from({ length: 20 }, (_, i) => tunePartsAt(world, writtenPlace(10 + i, 30, 4), 'wandering'));
      expect(other).not.toEqual(once);
    });
  });

  describe('sparse', () => {
    const sparseOf = (end: number) =>
      Array.from({ length: end - 10 }, (_, i) => tunePartsAt('sparse', { ...writtenPlace(10 + i, end), presentation: 'sparse' }, 'sparse'));

    it('sings the primary on the span first bar, the secondary on its last, and has no part between', () => {
      expect(sparseOf(15)).toEqual([
        { first: { sings: 0, cycleStart: 10 }, second: null },
        { first: null, second: null },
        { first: null, second: null },
        { first: null, second: null },
        { first: { sings: 1, cycleStart: 14 }, second: null },
      ]);
    });

    it('sings the primary then the secondary on a span of two bars, and the primary alone on a span of one', () => {
      expect(sparseOf(12)).toEqual([
        { first: { sings: 0, cycleStart: 10 }, second: null },
        { first: { sings: 1, cycleStart: 11 }, second: null },
      ]);
      expect(sparseOf(11)).toEqual([{ first: { sings: 0, cycleStart: 10 }, second: null }]);
    });

    it('sings the secondary on the last bar of every live span', () => {
      for (const world of WORLDS) {
        for (const span of runSpans(world).slice(0, 20)) {
          const parts = tunePartsAt(world, tunePlaceAt(world, 100, span.end - 1)!, 'sparse');
          expect(parts.first, `${world} span ${span.index}`).toEqual({ sings: 1, cycleStart: span.end - 1 });
        }
      }
    });
  });
});

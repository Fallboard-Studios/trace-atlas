// ========================================
// IMPORTS
// ========================================
import { beforeAll, describe, it, expect, vi } from 'vitest';
import alea from 'alea';
import { placeLongNotes, placeShortNotes, singersTune, tiedAwayShare, tiesAway, tuneLine, tunePlaces, tuneShares, worldTune } from './worldTune';
import type { TuneLeader, TuneNote, TuneRhythmNote, TuneSinger, WorldTune } from './worldTune';
import * as harmonySystem from './harmonySystem';
import { commonLadder, commonNotes, paletteForMeasure } from './harmonySystem';
import { NOTE_INDEX_WEIGHTS } from './melodyGenerator';
import {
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

// ========================================
// HELPERS
// ========================================
/** The tune's grid: its bars, sixteen sixteenths each. */
const GRID = 16 * TUNE_BARS;

/** The three shares, in the order a tie is settled in. */
const KINDS: readonly TuneLeader[] = ['long', 'short', 'rest'];

/** Absorbs float error where a test compares a share with a bound worked out from the constants. */
const NEAR = 1e-9;

/** A rand that hands out `draws` in order and counts them. Asked for one more, it throws, so a draw too many fails. */
function scripted(...draws: number[]): { rand: () => number; taken: () => number } {
  let i = 0;
  return {
    rand: () => {
      if (i >= draws.length) throw new Error(`draw ${i + 1} asked for, and ${draws.length} scripted`);
      return draws[i++];
    },
    taken: () => i,
  };
}

// ----------------------------------------
// The shares (spec §1.3)
// ----------------------------------------

/** Which share leads on a roll (spec §1.3's first row), read from the odds. */
const leaderOf = (roll: number): TuneLeader =>
  roll < TUNE_LEAD_ODDS_LONG ? 'long' : roll < TUNE_LEAD_ODDS_LONG + TUNE_LEAD_ODDS_SHORT ? 'short' : 'rest';

/** A roll in the middle of each leader's stretch of the odds. */
const ROLL: Record<TuneLeader, number> = {
  long: TUNE_LEAD_ODDS_LONG / 2,
  short: TUNE_LEAD_ODDS_LONG + TUNE_LEAD_ODDS_SHORT / 2,
  rest: (TUNE_LEAD_ODDS_LONG + TUNE_LEAD_ODDS_SHORT + 1) / 2,
};

/** Spec §1.3's table, read from the constants: for each leader, the range its own share is drawn from, the share
 *  that takes 15 to 25 % of what is left, and the share that takes the remainder. */
const TABLE: Record<TuneLeader, { lead: readonly [number, number]; second: TuneLeader; third: TuneLeader }> = {
  long: { lead: [TUNE_LEAD_SHARE_MIN, TUNE_LEAD_SHARE_MAX], second: 'rest', third: 'short' },
  short: { lead: [TUNE_LEAD_SHARE_MIN, TUNE_LEAD_SHARE_MAX], second: 'rest', third: 'long' },
  rest: { lead: [TUNE_REST_LEAD_SHARE_MIN, TUNE_REST_LEAD_SHARE_MAX], second: 'short', third: 'long' },
};

/** The leader's share of the whole at one draw: an even draw across its range. */
const leadShare = (leader: TuneLeader, draw: number) => {
  const [min, max] = TABLE[leader].lead;
  return min + draw * (max - min);
};

/** The three shares of a grid of `total` sixteenths before they are rounded, for one leader and its two share draws
 *  (the table above, taken literally). */
function unrounded(leader: TuneLeader, leadDraw: number, secondDraw: number, total = GRID): Record<TuneLeader, number> {
  const { second, third } = TABLE[leader];
  const lead = leadShare(leader, leadDraw);
  const ofWhatIsLeft = TUNE_SECOND_SHARE_MIN + secondDraw * (TUNE_SECOND_SHARE_MAX - TUNE_SECOND_SHARE_MIN);
  const exact = { long: 0, short: 0, rest: 0 };
  exact[leader] = lead * total;
  exact[second] = ofWhatIsLeft * (1 - lead) * total;
  exact[third] = total - exact[leader] - exact[second];
  return exact;
}

/** How far a share is past the whole sixteenth below it. */
const past = (x: number) => x - Math.floor(x);

// ----------------------------------------
// The long notes (spec §1.4)
// ----------------------------------------

/** One bar in sixteenths. */
const BAR = 16;

/** The largest share of notes the two bars can be dealt, long or short: the leader's most, rounded up. Today 23. */
const LARGEST_SHARE = Math.ceil(TUNE_LEAD_SHARE_MAX * GRID);

/** A bar's four beats fall on every fourth sixteenth: whether a note that starts on `start` starts between them. */
const offBeat = (start: number) => start % 4 !== 0;

/** How many of `notes` start off the beat. */
const offBeatIn = (notes: readonly TuneRhythmNote[]) => notes.filter((n) => offBeat(n.start)).length;

/** Notes written out as start+length, to name a way in a message or tell two apart. */
const written = (notes: readonly TuneRhythmNote[]) => notes.map((n) => `${n.start}+${n.sixteenths}`).join(' ');

/** `count` draws spread evenly over 0 to 1: an even pick among n ways gives each way count / n of them. */
const spread = (count: number) => Array.from({ length: count }, (_, i) => (i + 0.5) / count);

/** A few fixed sets of three draws, the corners among them. */
const TRIPLES: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.1, 0.5, 0.9],
  [0.5, 0.5, 0.5],
  [0.9, 0.1, 0.3],
  [1 - NEAR, 1 - NEAR, 1 - NEAR],
];

/** Every set of different lengths a long note can have, shortest first, with its sum. */
const LONG_SETS: { lengths: number[]; sum: number }[] = (() => {
  const each = Array.from({ length: TUNE_NOTE_MAX_SIXTEENTHS - TUNE_LONG_MIN_SIXTEENTHS + 1 }, (_, i) => TUNE_LONG_MIN_SIXTEENTHS + i);
  return Array.from({ length: 2 ** each.length }, (_, mask) => {
    const lengths = each.filter((_, i) => Math.floor(mask / 2 ** i) % 2 === 1);
    return { lengths, sum: lengths.reduce((a, b) => a + b, 0) };
  });
})();

/** Every way to split `share` into `count` different long lengths, found by trying every set of them. */
const longSplits = (share: number, count: number) =>
  LONG_SETS.filter((set) => set.sum === share && set.lengths.length === count).map((set) => set.lengths);

/** The most different lengths `share` splits into (spec §1.4), 0 when it splits into none. */
const mostLengths = (share: number) => Math.max(0, ...LONG_SETS.filter((set) => set.sum === share).map((set) => set.lengths.length));

/** Every order of `items`. */
function everyOrder<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) => everyOrder([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

/** Every way to set `lengths` down in that order on a grid of `total` sixteenths without overlap, as notes: the free
 *  sixteenths handed out as a gap before each note in every way there is, what is left falling after the last. */
function waysToSet(lengths: readonly number[], total: number): TuneRhythmNote[][] {
  const free = total - lengths.reduce((a, b) => a + b, 0);
  const ways: TuneRhythmNote[][] = [];
  for (let code = 0; free >= 0 && code < (free + 1) ** lengths.length; code++) {
    const gaps = lengths.map((_, i) => Math.floor(code / (free + 1) ** i) % (free + 1));
    if (gaps.reduce((a, b) => a + b, 0) > free) continue;
    let at = 0;
    ways.push(
      lengths.map((sixteenths, i) => {
        const start = at + gaps[i];
        at = start + sixteenths;
        return { start, sixteenths };
      }),
    );
  }
  return ways;
}

/** What spec §1.4 allows for a share, a syncopation and a grid, by trying every split, order and place: the most
 *  lengths that can keep round(syncopation x lengths) starts off the beat, down to one; and where no number of
 *  lengths can keep its count, the most lengths at the count nearest it. */
function allowedLong(share: number, syncopation: number, total: number): { ways: Set<string>; lengths: number; kept: boolean } {
  const everyWay = (count: number) =>
    longSplits(share, count).flatMap((split) => everyOrder(split).flatMap((order) => waysToSet(order, total)));
  const most = mostLengths(share);
  for (let count = most; count >= 1; count--) {
    const keeping = everyWay(count).filter((notes) => offBeatIn(notes) === Math.round(syncopation * count));
    if (keeping.length > 0) return { ways: new Set(keeping.map(written)), lengths: count, kept: true };
  }
  const ways = everyWay(most);
  const away = (notes: TuneRhythmNote[]) => Math.abs(offBeatIn(notes) - Math.round(syncopation * most));
  const nearest = Math.min(...ways.map(away));
  return { ways: new Set(ways.filter((notes) => away(notes) === nearest).map(written)), lengths: most, kept: false };
}

// ----------------------------------------
// The short notes (spec §1.5)
// ----------------------------------------

/** The longest short note: a sixteenth under the shortest long one. Today 4. */
const SHORT_MAX = TUNE_LONG_MIN_SIXTEENTHS - 1;

/** Every short length, and what one helping of them all covers. Today 1, 2, 3 and 4: 10 sixteenths. */
const EVERY_SHORT = Array.from({ length: SHORT_MAX }, (_, i) => i + 1);
const SHORT_HELPING = EVERY_SHORT.reduce((a, b) => a + b, 0);

/** Every set of different short lengths, each shortest first. */
const SHORT_SETS: number[][] = Array.from({ length: 2 ** SHORT_MAX }, (_, mask) => EVERY_SHORT.filter((_, i) => Math.floor(mask / 2 ** i) % 2 === 1));

/** Every way to make `leftOver` sixteenths from the most different short lengths (spec §1.5), found by trying every
 *  set of them. */
function leftOverSplits(leftOver: number): number[][] {
  const summing = SHORT_SETS.filter((set) => set.reduce((a, b) => a + b, 0) === leftOver);
  return summing.filter((set) => set.length === Math.max(...summing.map((s) => s.length)));
}

/** How many short notes a share is split into: every short length for each whole helping, and what is left as its
 *  most different lengths. */
const shortCount = (share: number) =>
  Math.floor(share / SHORT_HELPING) * SHORT_MAX + leftOverSplits(share % SHORT_HELPING)[0].length;

/** Which sixteenths of a grid of `total` no note of `layers` holds. */
function freeOf(total: number, ...layers: (readonly TuneRhythmNote[])[]): boolean[] {
  const free = Array.from({ length: total }, () => true);
  for (const notes of layers) {
    for (const n of notes) for (let s = n.start; s < n.start + n.sixteenths; s++) free[s] = false;
  }
  return free;
}

/** Whether a note `sixteenths` long could start on `start`: every sixteenth it needs is free and inside the grid. */
const fits = (free: readonly boolean[], start: number, sixteenths: number) =>
  start + sixteenths <= free.length && free.slice(start, start + sixteenths).every(Boolean);

/** Every start a note `sixteenths` long fits on. */
const startsThatFit = (free: readonly boolean[], sixteenths: number) => free.map((_, start) => start).filter((start) => fits(free, start, sixteenths));

/** A layout written for a test: notes that hold every sixteenth of a grid of `total` but `free`. */
const allBut = (total: number, free: readonly number[]): TuneRhythmNote[] =>
  Array.from({ length: total }, (_, start) => start).filter((start) => !free.includes(start)).map((start) => ({ start, sixteenths: 1 }));

/** Lengths written longest first, to tell two splits apart. */
const lengthsOf = (notes: readonly TuneRhythmNote[]) => notes.map((n) => n.sixteenths).sort((a, b) => b - a).join(' ');

// ----------------------------------------
// The notes (spec §1.6)
// ----------------------------------------

/** Every place in the commonest notes: as many as there are weights. Today 0 to 7. */
const PLACES = NOTE_INDEX_WEIGHTS.map((_, place) => place);

/** A draw in the middle of `place`'s stretch of a weighted draw among `among`: the weights laid end to end, each
 *  place's stretch as long as its weight. */
function drawFor(place: number, among: readonly number[] = PLACES): number {
  const total = among.reduce((sum, p) => sum + NOTE_INDEX_WEIGHTS[p], 0);
  let before = 0;
  for (const p of among) {
    if (p === place) return (before + NOTE_INDEX_WEIGHTS[p] / 2) / total;
    before += NOTE_INDEX_WEIGHTS[p];
  }
  throw new Error(`place ${place} is not among ${among.join(', ')}`);
}

/** Notes that start on `starts`, each a sixteenth long: where a note starts is all its place reads. */
const startingOn = (...starts: number[]): TuneRhythmNote[] => starts.map((start) => ({ start, sixteenths: 1 }));

/** The draws tunePlaces takes, written a note at a time: a [roll, pick] for each note, in order. */
const placeDraws = (...pairs: readonly (readonly [number, number])[]) => scripted(...pairs.flat());

/** One result of a sweep: what was asked for, and the notes that came back. */
interface Swept {
  share: number;
  syncopation: number;
  notes: TuneRhythmNote[];
}

/** The syncopations a sweep reads: both ends, and six between them that round to every count one, two and three
 *  notes can have. */
const SWEEP_SYNCOPATIONS = [0, 0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 1];

/** What `check` finds wrong in a sweep's results, the first few, each naming its share and syncopation. `check` says
 *  what is wrong with one result, or null. A sweep that read nothing would pass every check, so it is a miss. */
function missesIn(sweep: readonly Swept[], check: (result: Swept) => string | null): string[] {
  const misses: string[] = [];
  for (const result of sweep) {
    const miss = check(result);
    if (miss) misses.push(`a share of ${result.share} at ${result.syncopation}: ${written(result.notes)}: ${miss}`);
  }
  return sweep.length > 0 ? misses.slice(0, 5) : ['the sweep read nothing'];
}

// ========================================
// TESTS
// ========================================
describe('tuneShares (roadmap 95, spec §1.3)', () => {
  it('gives three whole shares that sum to the two bars: 16 x TUNE_BARS sixteenths', () => {
    const rand = alea('tune-shares-sum');
    const misses: string[] = [];
    for (let n = 0; n < 2000; n++) {
      const { shares } = tuneShares(rand);
      const whole = KINDS.every((k) => Number.isInteger(shares[k]) && shares[k] >= 0);
      if (!whole || shares.long + shares.short + shares.rest !== GRID) misses.push(`draw ${n}: ${JSON.stringify(shares)}`);
    }
    expect(misses.slice(0, 5)).toEqual([]);
    expect(GRID).toBe(32);
  });

  it('sums to the grid it is handed: one bar, or a hundred times the two', () => {
    const rand = alea('tune-shares-grids');
    for (const total of [16, 20, 50, GRID * 100]) {
      for (let n = 0; n < 200; n++) {
        const { shares } = tuneShares(rand, total);
        expect(shares.long + shares.short + shares.rest, `a grid of ${total}: ${JSON.stringify(shares)}`).toBe(total);
      }
    }
  });

  it('each leader comes up at its odds, within three points, over 5,000 draws', () => {
    const rand = alea('tune-shares-odds');
    const seen = { long: 0, short: 0, rest: 0 };
    for (let n = 0; n < 5000; n++) seen[tuneShares(rand).leader]++;
    const odds = { long: TUNE_LEAD_ODDS_LONG, short: TUNE_LEAD_ODDS_SHORT, rest: 1 - TUNE_LEAD_ODDS_LONG - TUNE_LEAD_ODDS_SHORT };
    for (const k of KINDS) expect(Math.abs(seen[k] / 5000 - odds[k]), `${k}: ${seen[k]} of 5,000`).toBeLessThan(0.03);
  });

  it('long notes lead on a roll under their odds, short notes on one under both odds together, rests on any other', () => {
    const leaderAt = (roll: number) => tuneShares(scripted(roll, 0.5, 0.5, 0.5).rand).leader;
    const both = TUNE_LEAD_ODDS_LONG + TUNE_LEAD_ODDS_SHORT;
    expect(leaderAt(0)).toBe('long');
    expect(leaderAt(TUNE_LEAD_ODDS_LONG - NEAR)).toBe('long');
    expect(leaderAt(TUNE_LEAD_ODDS_LONG)).toBe('short');
    expect(leaderAt(both - NEAR)).toBe('short');
    expect(leaderAt(both)).toBe('rest');
    expect(leaderAt(1 - NEAR)).toBe('rest');
  });

  it('keeps each share inside the range the constants bound for its leader', () => {
    // A share is least and most at a corner of the two share draws; rounding takes it no further than the whole
    // sixteenth below the least and above the most. Today: 16-23, 7-14 and 1-4 of long, short and rest when long
    // notes lead, the same with long and short swapped when short notes lead, 9-17, 1-5 and 12-20 when rests lead.
    const bounds = (leader: TuneLeader, kind: TuneLeader) => {
      const corners = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => unrounded(leader, a, b)[kind]);
      return [Math.floor(Math.min(...corners) + NEAR), Math.ceil(Math.max(...corners) - NEAR)];
    };
    const rand = alea('tune-shares-ranges');
    const misses: string[] = [];
    const seen = { long: 0, short: 0, rest: 0 };
    for (let n = 0; n < 5000; n++) {
      const { leader, shares } = tuneShares(rand);
      seen[leader]++;
      for (const k of KINDS) {
        const [min, max] = bounds(leader, k);
        if (shares[k] < min || shares[k] > max) misses.push(`${leader} leads: ${k} is ${shares[k]}, outside ${min}-${max}`);
      }
    }
    expect(misses.slice(0, 5)).toEqual([]);
    // Precondition: every leader was read many times.
    for (const k of KINDS) expect(seen[k], k).toBeGreaterThan(500);
  });

  it('takes the second share as a share of what is left: the larger the leader share, the less the same draw gives', () => {
    // On a grid a hundred times finer, so the rounding to sixteenths does not blur the two.
    const FINE = GRID * 100;
    for (const leader of KINDS) {
      const { second } = TABLE[leader];
      const secondAt = (leadDraw: number) => tuneShares(scripted(ROLL[leader], leadDraw, 0.75, 0).rand, FINE).shares[second];
      const afterLeast = secondAt(0);
      const afterMost = secondAt(0.999);
      expect(afterMost, leader).toBeLessThan(afterLeast);
      // The same share of two different remainders: they stand as what the two leader shares leave.
      const left = (leadDraw: number) => 1 - leadShare(leader, leadDraw);
      expect(afterMost / afterLeast, leader).toBeCloseTo(left(0.999) / left(0), 2);
    }
  });

  it('gives each share its exact share rounded down or up, the sixteenths left over going to the largest remainders', () => {
    const rand = alea('tune-shares-rounding');
    const misses: string[] = [];
    let handedOut = 0;
    for (let n = 0; n < 3000; n++) {
      const draws = [rand(), rand(), rand(), rand()];
      const got = tuneShares(scripted(...draws).rand);
      const leader = leaderOf(draws[0]);
      const exact = unrounded(leader, draws[1], draws[2]);
      const where = `draws ${draws.slice(0, 3).map((d) => d.toFixed(4)).join(', ')}: ${JSON.stringify(got.shares)}`;
      if (got.leader !== leader) misses.push(`${where}: the leader is ${got.leader}, not ${leader}`);
      const up = KINDS.filter((k) => got.shares[k] === Math.floor(exact[k] + NEAR) + 1);
      const down = KINDS.filter((k) => got.shares[k] === Math.floor(exact[k] + NEAR));
      if (up.length + down.length !== KINDS.length) misses.push(`${where}: a share is not ${JSON.stringify(exact)} rounded down or up`);
      for (const u of up) {
        for (const d of down) {
          if (past(exact[u]) < past(exact[d]) - NEAR) misses.push(`${where}: ${u} was rounded up before ${d}, of ${JSON.stringify(exact)}`);
        }
      }
      handedOut += up.length;
    }
    expect(misses.slice(0, 5)).toEqual([]);
    // Precondition: most draws leave a sixteenth or two to hand out.
    expect(handedOut).toBeGreaterThan(2000);
  });

  it('an exact tie in remainders goes to the earlier of long, short, rest', () => {
    /** A grid on which, with both share draws at their least, `a` and `b` are each exactly half a sixteenth past a
     *  whole one and the third share is whole: one sixteenth to hand out, and a tie for it. */
    const tiedGrid = (leader: TuneLeader, a: TuneLeader, b: TuneLeader): number => {
      const whole = KINDS.find((k) => k !== a && k !== b)!;
      for (let total = 2; total <= 400; total++) {
        const exact = unrounded(leader, 0, 0, total);
        if (past(exact[a]) === 0.5 && past(exact[b]) === 0.5 && past(exact[whole]) === 0) return total;
      }
      throw new Error(`no grid up to 400 ties ${a} and ${b} when ${leader} leads: the constants moved, find another case`);
    };
    // Each leader's least draws tie a different two. Today: long notes leading on a grid of 20 give 10, 8.5 and 1.5
    // of long, short and rest; short notes leading, 8.5, 10 and 1.5; rests leading on a grid of 50, 25.5, 4.5 and 20.
    const cases: [leader: TuneLeader, earlier: TuneLeader, later: TuneLeader][] = [
      ['long', 'short', 'rest'],
      ['short', 'long', 'rest'],
      ['rest', 'long', 'short'],
    ];
    for (const [leader, earlier, later] of cases) {
      const total = tiedGrid(leader, earlier, later);
      const exact = unrounded(leader, 0, 0, total);
      const { shares } = tuneShares(scripted(ROLL[leader], 0, 0, 0).rand, total);
      const where = `${leader} leads on a grid of ${total}: ${JSON.stringify(exact)}`;
      expect(shares[earlier], where).toBe(exact[earlier] + 0.5);
      expect(shares[later], where).toBe(exact[later] - 0.5);
    }
  });

  it('takes four draws, in order: which leads, the leader share, the second share, the syncopation', () => {
    const four = scripted(0.1, 0.2, 0.3, 0.4);
    tuneShares(four.rand);
    expect(four.taken()).toBe(4);
    // The first three are read in that order by the rounding case above, which works each share out from its draw.
    // The fourth is the syncopation, as drawn: the share of notes that start off the beat, 0 to 1.
    for (const drawn of [0, 0.25, 0.625, 1 - NEAR]) {
      expect(tuneShares(scripted(ROLL.long, 0.5, 0.5, drawn).rand).syncopation).toBe(drawn);
    }
    // A leader whose share is drawn from another range still takes four.
    for (const leader of KINDS) {
      const draws = scripted(ROLL[leader], 0.9, 0.1, 0.5);
      tuneShares(draws.rand);
      expect(draws.taken(), leader).toBe(4);
    }
  });
});

describe('placeLongNotes (roadmap 95, spec §1.4)', () => {
  // Every share the two bars can be dealt, at each of the sweep's syncopations, a dozen draws each: run once, and
  // read by the cases that hold every result to a rule.
  let sweep: Swept[] = [];
  beforeAll(() => {
    const rand = alea('tune-long-sweep');
    sweep = [];
    for (let share = TUNE_LONG_MIN_SIXTEENTHS; share <= LARGEST_SHARE; share++) {
      for (const syncopation of SWEEP_SYNCOPATIONS) {
        for (let n = 0; n < 12; n++) sweep.push({ share, syncopation, notes: placeLongNotes(share, syncopation, rand) });
      }
    }
  });

  it('splits each share into the most different lengths it allows, and they sum to it', () => {
    // Today: one length for a share of 5 to 10, two for 11 to 17, three for 18 to 23.
    expect(missesIn(sweep, ({ notes, share }) => {
      const lengths = notes.map((n) => n.sixteenths);
      if (new Set(lengths).size !== lengths.length) return 'two notes of one length';
      if (lengths.some((l) => l < TUNE_LONG_MIN_SIXTEENTHS || l > TUNE_NOTE_MAX_SIXTEENTHS)) return 'a length no long note has';
      if (lengths.reduce((a, b) => a + b, 0) !== share) return 'the lengths do not sum to the share';
      return lengths.length === mostLengths(share) ? null : `${lengths.length} lengths, and the share allows ${mostLengths(share)}`;
    })).toEqual([]);
    // Precondition: the shares the two bars can be dealt allow one, two and three lengths.
    expect([...new Set(sweep.map(({ notes }) => notes.length))].sort()).toEqual([1, 2, 3]);
  });

  it('sets them down in start order on whole sixteenths, inside the two bars and without overlap', () => {
    expect(missesIn(sweep, ({ notes }) => {
      for (let i = 0; i < notes.length; i++) {
        const end = notes[i].start + notes[i].sixteenths;
        if (!Number.isInteger(notes[i].start) || notes[i].start < 0) return 'a start off the grid';
        if (end > (i + 1 < notes.length ? notes[i + 1].start : GRID)) return i + 1 < notes.length ? 'two notes overlap' : 'a note runs past bar 2';
      }
      return null;
    })).toEqual([]);
  });

  it('lets a note cross the middle bar line', () => {
    const crossing = sweep.flatMap(({ notes }) => notes).filter((n) => n.start < BAR && n.start + n.sixteenths > BAR);
    expect(crossing.length).toBeGreaterThan(50);
  });

  it('places nothing for a share under the shortest long note, or one the grid cannot hold', () => {
    for (const share of [-3, 0, 1, TUNE_LONG_MIN_SIXTEENTHS - 1]) {
      for (const draws of TRIPLES) expect(placeLongNotes(share, 0.5, scripted(...draws).rand), `a share of ${share}`).toEqual([]);
    }
    for (const draws of TRIPLES) {
      expect(placeLongNotes(GRID + 1, 0.5, scripted(...draws).rand)).toEqual([]);
      expect(placeLongNotes(BAR + 1, 0.5, scripted(...draws).rand, BAR)).toEqual([]);
    }
  });

  it('at syncopation 0 every start is on a beat, and at 1 none is', () => {
    const at = (syncopation: number) => sweep.filter((result) => result.syncopation === syncopation);
    expect(missesIn(at(0), ({ notes }) => (offBeatIn(notes) === 0 ? null : 'a start off the beat'))).toEqual([]);
    expect(missesIn(at(1), ({ notes }) => (offBeatIn(notes) === notes.length ? null : 'a start on the beat'))).toEqual([]);
  });

  it('in between, round(syncopation x k) of its k starts are off the beat', () => {
    expect(missesIn(sweep, ({ notes, syncopation }) => {
      const want = Math.round(syncopation * notes.length);
      return offBeatIn(notes) === want ? null : `${offBeatIn(notes)} starts off the beat, not ${want}`;
    })).toEqual([]);
    // Precondition: the sweep's syncopations ask for every count from none to all three.
    expect([...new Set(sweep.map(({ notes }) => offBeatIn(notes)))].sort()).toEqual([0, 1, 2, 3]);
  });

  it('draws the split evenly among the ways to split the share into that many lengths', () => {
    let severalWays = 0;
    for (let share = TUNE_LONG_MIN_SIXTEENTHS; share <= LARGEST_SHARE; share++) {
      const ways = longSplits(share, mostLengths(share)).map((lengths) => lengths.join('+'));
      if (ways.length > 1) severalWays++;
      const seen = new Map<string, number>();
      for (const first of spread(ways.length * 10)) {
        const split = placeLongNotes(share, 0.3, scripted(first, 0.4, 0.6).rand).map((n) => n.sixteenths).sort((a, b) => a - b).join('+');
        seen.set(split, (seen.get(split) ?? 0) + 1);
      }
      expect([...seen.keys()].sort(), `a share of ${share}`).toEqual([...ways].sort());
      expect([...seen.values()], `a share of ${share}`).toEqual(ways.map(() => 10));
    }
    // Precondition: several shares split more than one way.
    expect(severalWays).toBeGreaterThan(4);
  });

  it('draws the order evenly among the orders of the lengths', () => {
    let threeLengths = 0;
    for (let share = TUNE_LONG_MIN_SIXTEENTHS; share <= LARGEST_SHARE; share++) {
      const seen = new Map<string, number>();
      let lengths: number[] = [];
      const orders = everyOrder(Array.from({ length: mostLengths(share) })).length;
      for (const second of spread(orders * 10)) {
        lengths = placeLongNotes(share, 0.7, scripted(0.5, second, 0.5).rand).map((n) => n.sixteenths);
        seen.set(lengths.join(' '), (seen.get(lengths.join(' ')) ?? 0) + 1);
      }
      // Every order of the one split, each as often as any other.
      expect([...seen.keys()].sort(), `a share of ${share}`).toEqual(everyOrder(lengths).map((order) => order.join(' ')).sort());
      expect([...seen.values()], `a share of ${share}`).toEqual(Array.from({ length: orders }, () => 10));
      if (lengths.length === 3) threeLengths++;
    }
    expect(threeLengths).toBeGreaterThan(0);
  });

  it('draws the places evenly among every way to set the lengths down in that order at the count', () => {
    // The first share of one length, of two and of three (today 5, 11 and 18).
    const shares = [1, 2, 3].map((count) => Array.from({ length: GRID }, (_, i) => i + 1).find((share) => mostLengths(share) === count));
    expect(shares.every((share) => share !== undefined)).toBe(true);
    for (const share of shares as number[]) {
      const syncopation = 0.55;
      const order = placeLongNotes(share, syncopation, scripted(0.5, 0.5, 0).rand).map((n) => n.sixteenths);
      const ways = waysToSet(order, GRID).filter((notes) => offBeatIn(notes) === Math.round(syncopation * order.length)).map(written);
      // As many draws as there are ways, spread evenly: each way comes up once.
      const seen = spread(ways.length).map((third) => written(placeLongNotes(share, syncopation, scripted(0.5, 0.5, third).rand)));
      expect([...seen].sort(), `a share of ${share}`).toEqual([...ways].sort());
      // Precondition: there are many ways, so an even pick is not a pick of one.
      expect(ways.length, `a share of ${share}`).toBeGreaterThan(5);
    }
  });

  it('takes three draws whatever is used', () => {
    const cases: [share: number, syncopation: number, total: number][] = [
      [LARGEST_SHARE, 0.5, GRID],
      [TUNE_LONG_MIN_SIXTEENTHS, 0, GRID],
      [TUNE_LONG_MIN_SIXTEENTHS - 1, 0.5, GRID],
      [GRID + 1, 0.5, GRID],
      [BAR, 0, BAR],
      [BAR, 1, BAR],
    ];
    for (const [share, syncopation, total] of cases) {
      const draws = scripted(0.3, 0.6, 0.9);
      placeLongNotes(share, syncopation, draws.rand, total);
      expect(draws.taken(), `a share of ${share} at ${syncopation} on ${total}`).toBe(3);
    }
  });

  it('on one bar, a share of the whole bar at syncopation 0 is one note on the beat', () => {
    // Two different lengths that fill a bar leave the second off the beat whatever they are, so the split falls back
    // to one length fewer: respecting the syncopation comes before variety.
    for (const draws of TRIPLES) {
      expect(placeLongNotes(BAR, 0, scripted(...draws).rand, BAR)).toEqual([{ start: 0, sixteenths: BAR }]);
    }
  });

  it('on one bar, a share of the whole bar at syncopation 1 gives the count up: two lengths, the first on the beat', () => {
    // Nothing that fills the bar can start off the beat, in two lengths or in one, so the most lengths stay.
    for (const draws of TRIPLES) {
      const notes = placeLongNotes(BAR, 1, scripted(...draws).rand, BAR);
      expect(notes.map((n) => n.start)).toEqual([0, notes[0].sixteenths]);
      expect(notes[0].sixteenths + notes[1].sixteenths).toBe(BAR);
      expect(notes[0].sixteenths).not.toBe(notes[1].sixteenths);
    }
  });

  it('keeps the count before the variety on every grid, and gives it up only for the nearest count any way has', () => {
    // Every share on six grids, each result checked against everything spec §1.4 allows there, found by trying every
    // split, order and place. On a grid of 28 a share of 28 at syncopation 0 is where the longest note binds: its
    // two lengths are 12 and 16, the only two no longer than a bar that both start on a beat.
    const misses: string[] = [];
    let fewerLengths = 0;
    let givenUp = 0;
    let countsApart = 0;
    for (const total of [12, BAR, 20, 24, 28, GRID]) {
      for (let share = TUNE_LONG_MIN_SIXTEENTHS; share <= total; share++) {
        for (const syncopation of [0, 0.3, 0.7, 1]) {
          const allowed = allowedLong(share, syncopation, total);
          if (allowed.kept && allowed.lengths < mostLengths(share)) fewerLengths++;
          if (!allowed.kept) {
            givenUp++;
            // A case where the ways of the most lengths differ in how near the count they come.
            const all = longSplits(share, allowed.lengths).flatMap((split) => everyOrder(split).flatMap((order) => waysToSet(order, total)));
            if (new Set(all.map(offBeatIn)).size > 1) countsApart++;
          }
          for (const draws of TRIPLES) {
            const notes = placeLongNotes(share, syncopation, scripted(...draws).rand, total);
            if (!allowed.ways.has(written(notes))) {
              misses.push(`a share of ${share} at ${syncopation} on ${total}, draws ${draws.join(', ')}: ${written(notes)}`);
            }
          }
        }
      }
    }
    expect(misses.slice(0, 5)).toEqual([]);
    // Preconditions: some cases fall back to fewer lengths, some give the count up, and in some of those the nearest
    // count is not the only count there is.
    expect(fewerLengths).toBeGreaterThan(0);
    expect(givenUp).toBeGreaterThan(0);
    expect(countsApart).toBeGreaterThan(0);
  });
});

describe('placeShortNotes (roadmap 95, spec §1.5)', () => {
  /** placeShortNotes on scripted draws: the split's, the one for which notes aim off the beat, then a place draw a
   *  note, longest note first. Any draw not handed in is 0.5. */
  const short = (share: number, syncopation: number, taken: readonly TuneRhythmNote[], draws: readonly number[], total = GRID) => {
    const unnamed = Math.max(0, 2 + shortCount(Math.max(0, share)) - draws.length);
    return placeShortNotes(share, syncopation, taken, scripted(...draws, ...Array.from({ length: unnamed }, () => 0.5)).rand, total);
  };

  it('is written for short notes of 1 to 4 sixteenths: the cases below that lay a grid out by hand name those lengths', () => {
    expect(EVERY_SHORT).toEqual([1, 2, 3, 4]);
    expect(SHORT_HELPING).toBe(10);
  });

  it('splits a share into every short length for each whole helping of them, and the most different lengths for what is left', () => {
    // Today a helping is 1 + 2 + 3 + 4, so a share of 10 is those four. On the empty two bars every note finds room
    // at its whole length, so the notes placed are the lengths the share was split into.
    for (let share = 0; share <= LARGEST_SHARE; share++) {
      const helpings = Array.from({ length: Math.floor(share / SHORT_HELPING) }, () => EVERY_SHORT).flat();
      const allowed = leftOverSplits(share % SHORT_HELPING).map((last) => [...helpings, ...last].sort((a, b) => b - a).join(' '));
      for (const first of spread(4)) {
        for (const syncopation of [0, 0.5, 1]) {
          expect(allowed, `a share of ${share}`).toContain(lengthsOf(short(share, syncopation, [], [first])));
        }
      }
    }
    expect(lengthsOf(short(SHORT_HELPING, 0.5, [], []))).toBe([...EVERY_SHORT].reverse().join(' '));
  });

  it('draws the split of what is left evenly where there are two ways: of a left-over of 5, 1 + 4 or 2 + 3', () => {
    // The left-overs that split more than one way; today 5 alone.
    const twoWays = Array.from({ length: SHORT_HELPING }, (_, leftOver) => leftOver).filter((leftOver) => leftOverSplits(leftOver).length > 1);
    expect(twoWays.length).toBeGreaterThan(0);
    for (const leftOver of twoWays) {
      const ways = leftOverSplits(leftOver);
      for (const share of [leftOver, SHORT_HELPING + leftOver]) {
        const helping = share > leftOver ? EVERY_SHORT : [];
        const seen = new Map<string, number>();
        for (const first of spread(ways.length * 10)) {
          const split = lengthsOf(short(share, 0.3, [], [first]));
          seen.set(split, (seen.get(split) ?? 0) + 1);
        }
        expect([...seen.keys()].sort(), `a share of ${share}`).toEqual(ways.map((last) => [...helping, ...last].sort((a, b) => b - a).join(' ')).sort());
        expect([...seen.values()], `a share of ${share}`).toEqual(ways.map(() => 10));
      }
    }
  });

  it('aims round(syncopation x count) of its notes off the beat', () => {
    // One helping on the empty two bars, where every note finds a start of its kind.
    for (const syncopation of SWEEP_SYNCOPATIONS) {
      for (const draws of TRIPLES) {
        expect(offBeatIn(short(SHORT_HELPING, syncopation, [], draws)), `at ${syncopation}`).toBe(Math.round(syncopation * SHORT_MAX));
      }
    }
  });

  it('draws which notes aim off the beat evenly', () => {
    // One helping at a syncopation that aims half of it off the beat: today two of the four, six ways to choose them.
    const aimed = Math.round(0.5 * SHORT_MAX);
    const choices = SHORT_SETS.filter((set) => set.length === aimed).map((set) => set.join('+'));
    // A draw is read as one pick after another, so each choice is drawn in as many orders as its notes have.
    const orders = everyOrder(Array.from({ length: aimed })).length;
    const seen = new Map<string, number>();
    for (const second of spread(choices.length * orders * 5)) {
      const offTheBeat = short(SHORT_HELPING, 0.5, [], [0.5, second]).filter((n) => offBeat(n.start)).map((n) => n.sixteenths);
      const choice = offTheBeat.sort((a, b) => a - b).join('+');
      seen.set(choice, (seen.get(choice) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual([...choices].sort());
    expect([...seen.values()]).toEqual(choices.map(() => orders * 5));
    expect(choices.length).toBeGreaterThan(1);
  });

  it('places a note on an even pick among the free starts of its kind', () => {
    // Two long notes hold sixteenths 0 to 5 and 10 to 16. A share of one short note, aimed on the beat and off it.
    const taken = [{ start: 0, sixteenths: 6 }, { start: 10, sixteenths: 7 }];
    const free = freeOf(GRID, taken);
    for (const share of [1, 2]) {
      for (const [syncopation, kind] of [[0, false], [1, true]] as const) {
        const starts = startsThatFit(free, share).filter((start) => offBeat(start) === kind);
        const seen = spread(starts.length * 3).map((third) => short(share, syncopation, taken, [0.5, 0.5, third])[0].start);
        expect(seen.sort((a, b) => a - b), `a note of ${share} at ${syncopation}`).toEqual(starts.flatMap((start) => [start, start, start]));
        // Precondition: there are several starts of the kind.
        expect(starts.length).toBeGreaterThan(2);
      }
    }
  });

  it('with no free start of its kind, a note takes one of the others', () => {
    // Free: 1, 2, 3, 5 and 6, none of them a beat. At syncopation 0 both notes of a share of 3 aim on the beat.
    for (const draws of TRIPLES) {
      const notes = short(3, 0, allBut(GRID, [1, 2, 3, 5, 6]), draws);
      expect(lengthsOf(notes)).toBe('2 1');
      expect(offBeatIn(notes)).toBe(2);
    }
    // Free: 0, 4 and 5. At syncopation 1 both aim off the beat, and the 2 fits on 4 alone; the 1 is left 0.
    for (const draws of TRIPLES) {
      expect(short(3, 1, allBut(GRID, [0, 4, 5]), draws)).toEqual([{ start: 0, sixteenths: 1 }, { start: 4, sixteenths: 2 }]);
    }
  });

  it('keeps a note whole on a start of the other kind before it shortens it', () => {
    // Free: 1 and 2, and the beat on 8 alone. At syncopation 0 a share of 2, one note, aims on the beat: it stays a
    // 2 on sixteenth 1 and is not made a 1 for the beat.
    for (const third of spread(4)) {
      expect(short(2, 0, allBut(GRID, [1, 2, 8]), [0.5, 0.5, third])).toEqual([{ start: 1, sixteenths: 2 }]);
    }
  });

  it('makes a note that fits nowhere whole a sixteenth shorter until it fits, and leaves out one that reaches nothing', () => {
    // Free: 5 and 6. A share of 4 is a 3 and a 1: the 3 fits as a 2, and the 1 then has nowhere.
    expect(short(4, 0.5, allBut(GRID, [5, 6]), [])).toEqual([{ start: 5, sixteenths: 2 }]);
    // Free: 1, 5 and 9, no two together. A share of 3 is a 2 and a 1: each takes a sixteenth.
    for (const draws of TRIPLES) expect(lengthsOf(short(3, 0.5, allBut(GRID, [1, 5, 9]), draws))).toBe('1 1');
    // One free sixteenth: the first note placed takes it, a sixteenth long, and no other is placed.
    expect(short(SHORT_HELPING, 0.5, allBut(GRID, [7]), [])).toEqual([{ start: 7, sixteenths: 1 }]);
  });

  it('places nothing with no room at all, or for a share under one', () => {
    for (const draws of TRIPLES) {
      expect(short(SHORT_HELPING, 0.5, allBut(GRID, []), draws)).toEqual([]);
      expect(short(LARGEST_SHARE, 0.5, [{ start: 0, sixteenths: GRID }], draws)).toEqual([]);
      expect(short(0, 0.5, [], draws)).toEqual([]);
      expect(short(-4, 0.5, [], draws)).toEqual([]);
    }
  });

  it('places the longest note first, before a shorter one can break the one run it fits on', () => {
    // Free: a run of four from sixteenth 8, and six sixteenths on their own. Of a helping the 4 takes the run; the 3
    // and the 2 then fit nowhere whole, and each ends a sixteenth long, as the 1 is.
    const taken = allBut(GRID, [1, 3, 5, 8, 9, 10, 11, 13, 15, 17]);
    for (const second of spread(3)) {
      for (const third of spread(3)) {
        for (const last of spread(4)) {
          const notes = short(SHORT_HELPING, 0.5, taken, [0.5, second, third, 0.5, 0.5, last]);
          expect(notes).toContainEqual({ start: 8, sixteenths: 4 });
          expect(lengthsOf(notes)).toBe('4 1 1 1');
        }
      }
    }
  });

  it('reads the place draws longest note first: the first moves the longest note, the last only the shortest', () => {
    // One helping on the empty two bars at syncopation 0, every note on a beat.
    const others = Array.from({ length: SHORT_MAX - 1 }, () => 0.5);
    const startOf = (notes: readonly TuneRhythmNote[], sixteenths: number) => notes.find((n) => n.sixteenths === sixteenths)!.start;
    const beats = startsThatFit(freeOf(GRID), SHORT_MAX).filter((start) => !offBeat(start));
    const longest = spread(beats.length).map((third) => startOf(short(SHORT_HELPING, 0, [], [0.5, 0.5, third, ...others]), SHORT_MAX));
    expect(longest.sort((a, b) => a - b)).toEqual(beats);

    const shortest = new Set<number>();
    const unmoved = short(SHORT_HELPING, 0, [], [0.5, 0.5, ...others, 0.5]).filter((n) => n.sixteenths > 1);
    for (const last of spread(7)) {
      const notes = short(SHORT_HELPING, 0, [], [0.5, 0.5, ...others, last]);
      expect(notes.filter((n) => n.sixteenths > 1)).toEqual(unmoved);
      shortest.add(startOf(notes, 1));
    }
    expect(shortest.size).toBeGreaterThan(1);
  });

  it('takes one draw for the split, one for which notes aim off the beat and one a note, placed or not', () => {
    const cases: [share: number, taken: readonly TuneRhythmNote[]][] = [
      [SHORT_HELPING, []],
      [LARGEST_SHARE, []],
      [3, []],
      [0, []],
      [SHORT_HELPING, allBut(GRID, [])],
      [SHORT_HELPING, allBut(GRID, [7])],
    ];
    for (const [share, taken] of cases) {
      const draws = scripted(...Array.from({ length: 2 + shortCount(share) }, () => 0.4));
      placeShortNotes(share, 0.5, taken, draws.rand);
      expect(draws.taken(), `a share of ${share} with ${taken.length} sixteenths held`).toBe(2 + shortCount(share));
    }
  });

  it('holds to the grid it is handed: on one bar no note runs past it', () => {
    for (const draws of TRIPLES) {
      for (const syncopation of [0, 1]) {
        const notes = short(SHORT_HELPING, syncopation, [], draws, BAR);
        expect(lengthsOf(notes)).toBe([...EVERY_SHORT].reverse().join(' '));
        expect(notes.every((n) => n.start >= 0 && n.start + n.sixteenths <= BAR)).toBe(true);
      }
    }
  });

  describe('over the rhythms the two steps before it make', () => {
    interface Rhythm {
      share: number;
      syncopation: number;
      long: TuneRhythmNote[];
      short: TuneRhythmNote[];
    }
    // Shares as tuneShares deals them and long notes as placeLongNotes sets them down, 120 rhythms at each of
    // syncopation 0, syncopation 1 and the syncopation drawn.
    let rhythms: Rhythm[] = [];
    beforeAll(() => {
      const rand = alea('tune-short-sweep');
      rhythms = [];
      for (const forced of [0, 1, null]) {
        for (let n = 0; n < 120; n++) {
          const { shares, syncopation: drawn } = tuneShares(rand);
          const syncopation = forced ?? drawn;
          const long = placeLongNotes(shares.long, syncopation, rand);
          rhythms.push({ share: shares.short, syncopation, long, short: placeShortNotes(shares.short, syncopation, long, rand) });
        }
      }
    });
    const missesOf = (check: (rhythm: Rhythm) => string | null) => {
      const misses = rhythms.map((rhythm) => ({ rhythm, miss: check(rhythm) })).filter(({ miss }) => miss !== null);
      const named = misses.map(({ rhythm, miss }) => `long ${written(rhythm.long)}, short ${written(rhythm.short)} of ${rhythm.share} at ${rhythm.syncopation}: ${miss}`);
      return rhythms.length > 0 ? named.slice(0, 5) : ['no rhythm was made'];
    };

    it('covers no more sixteenths than its share, in notes of 1 to 4 that come back in start order', () => {
      expect(missesOf(({ share, short: notes }) => {
        if (notes.some((n) => !Number.isInteger(n.sixteenths) || n.sixteenths < 1 || n.sixteenths > SHORT_MAX)) return 'a length no short note has';
        if (notes.reduce((sum, n) => sum + n.sixteenths, 0) > share) return 'more sixteenths than the share';
        return notes.every((n, i) => i === 0 || notes[i - 1].start < n.start) ? null : 'not in start order';
      })).toEqual([]);
      // Precondition: most rhythms have short notes.
      expect(rhythms.filter(({ short: notes }) => notes.length > 0).length).toBeGreaterThan(300);
    });

    it('sits inside the two bars on sixteenths that neither a long note nor another short note holds', () => {
      expect(missesOf(({ long, short: notes }) => {
        const held = Array.from({ length: GRID }, () => 0);
        for (const n of [...long, ...notes]) {
          if (!Number.isInteger(n.start) || n.start < 0 || n.start + n.sixteenths > GRID) return 'a note off the grid';
          for (let s = n.start; s < n.start + n.sixteenths; s++) held[s]++;
        }
        return held.every((count) => count <= 1) ? null : 'a sixteenth held twice';
      })).toEqual([]);
    });

    it('at syncopation 0 starts a note off the beat only where no beat has room for it, and at 1 on the beat only where nothing off it has', () => {
      // A note that starts on the other kind found no start of its own kind when it was placed, and the notes placed
      // after it only took more room: so none is free at the end either.
      let onTheOtherKind = 0;
      expect(missesOf(({ syncopation, long, short: notes }) => {
        if (syncopation !== 0 && syncopation !== 1) return null;
        const aimsOff = syncopation === 1;
        const free = freeOf(GRID, long, notes);
        for (const n of notes) {
          if (offBeat(n.start) === aimsOff) continue;
          onTheOtherKind++;
          if (startsThatFit(free, n.sixteenths).some((start) => offBeat(start) === aimsOff)) return `the ${n.sixteenths} on ${n.start} had a start of its kind`;
        }
        return null;
      })).toEqual([]);
      // Precondition: in some rhythms a note did have to take the other kind.
      expect(onTheOtherKind).toBeGreaterThan(0);
    });
  });
});

describe('tuneLine (roadmap 95, spec §1.6; a line, 2026-11-28)', () => {
  /** Rhythms as the three steps before it make them, each with a Pitch Repeat drawn across 0 to 1. */
  const rhythms = (count: number, key: string) => {
    const rand = alea(key);
    return Array.from({ length: count }, () => {
      const { shares, syncopation } = tuneShares(rand);
      const long = placeLongNotes(shares.long, syncopation, rand);
      const notes = [...long, ...placeShortNotes(shares.short, syncopation, long, rand)].sort((a, b) => a.start - b.start);
      return { notes, pitchRepeat: rand(), rand };
    });
  };

  /** A ladder on which a place is its own rung, so a scripted case reads rungs straight off the places. */
  const RUNGS = PLACES;
  /** The places a step from `place` can land on, on RUNGS: one to TUNE_STEP_RUNGS rungs away, lowest first. */
  const stepsFrom = (place: number) => PLACES.filter((p) => p !== place && Math.abs(p - place) <= TUNE_STEP_RUNGS);
  /** The places a leap from `place` can land on, on RUNGS: further than a step, up to TUNE_LEAP_RUNGS, lowest first. */
  const leapsFrom = (place: number) => PLACES.filter((p) => Math.abs(p - place) > TUNE_STEP_RUNGS && Math.abs(p - place) <= TUNE_LEAP_RUNGS);
  /** The two draws of a tune's first note, on `place`: its roll is not read. */
  const first = (place: number): [number, number] => [0.5, drawFor(place)];
  /** The two draws that step from `from` to `to`, and that leap from `from` to `to`. */
  const step = (from: number, to: number): [number, number] => [TUNE_LEAP_ODDS, drawFor(to, stepsFrom(from))];
  const leap = (from: number, to: number): [number, number] => [TUNE_LEAP_ODDS - NEAR, drawFor(to, leapsFrom(from))];
  /** A line on RUNGS from scripted draws. */
  const line = (notes: TuneRhythmNote[], pitchRepeat: number, ...pairs: (readonly [number, number])[]) =>
    tuneLine(notes, pitchRepeat, placeDraws(...pairs).rand, RUNGS);

  it('is written for steps of one or two rungs and leaps of three or four, on a ladder of eight', () => {
    expect([TUNE_STEP_RUNGS, TUNE_LEAP_RUNGS, PLACES.length]).toEqual([2, 4, 8]);
    expect(stepsFrom(3)).toEqual([1, 2, 4, 5]);
    expect(leapsFrom(3)).toEqual([0, 6, 7]);
  });

  it('gives every note a place in the commonest notes, 0 to 7, one a note', () => {
    let notesRead = 0;
    for (const { notes, pitchRepeat, rand } of rhythms(300, 'tune-places-range')) {
      const places = tuneLine(notes, pitchRepeat, rand);
      expect(places).toHaveLength(notes.length);
      expect(places.every((place) => PLACES.includes(place))).toBe(true);
      notesRead += notes.length;
    }
    expect(notesRead).toBeGreaterThan(1000);
    expect(PLACES).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('draws the tune first note by the weights: each place has its weight of the draw, the commoner the likelier', () => {
    // A thousand pick draws spread evenly: a place with a weight of 0.35 is drawn 350 times.
    const seen = PLACES.map(() => 0);
    for (const pickDraw of spread(1000)) seen[tuneLine(startingOn(0), 0.5, placeDraws([0.5, pickDraw]).rand)[0]]++;
    expect(seen).toEqual(NOTE_INDEX_WEIGHTS.map((weight) => Math.round(weight * 1000)));
    expect(seen.every((times, place) => place === 0 || times <= seen[place - 1])).toBe(true);
  });

  it('over 5,000 seeded draws the first note comes up on each place within three points of its weight, place 0 the most', () => {
    const rand = alea('tune-places-weights');
    const seen = PLACES.map(() => 0);
    for (let n = 0; n < 5000; n++) seen[tuneLine(startingOn(0), 0.5, rand)[0]]++;
    for (const place of PLACES) expect(Math.abs(seen[place] / 5000 - NOTE_INDEX_WEIGHTS[place]), `place ${place}`).toBeLessThan(0.03);
    expect(Math.max(...seen)).toBe(seen[0]);
  });

  it('moves every later note of bar 1 from the note before it: a step lands one or two rungs away, up or down', () => {
    expect(line(startingOn(0, 4, 8, 12), 0.5, first(3), step(3, 5), step(5, 4), step(4, 2))).toEqual([3, 5, 4, 2]);
    expect(line(startingOn(0, 4, 8, 12), 0.5, first(3), step(3, 1), step(1, 2), step(2, 4))).toEqual([3, 1, 2, 4]);
  });

  it('draws a step among the rungs it can reach by their weights, and never the rung it is on', () => {
    // From place 3 a step reaches 1, 2, 4 and 5. As many pick draws, spread evenly, as give each a thousand times its
    // weight.
    const reach = stepsFrom(3);
    const total = reach.reduce((sum, place) => sum + NOTE_INDEX_WEIGHTS[place], 0);
    const seen = PLACES.map(() => 0);
    for (const pick of spread(Math.round(total * 1000))) seen[line(startingOn(0, 4), 0.5, first(3), [TUNE_LEAP_ODDS, pick])[1]]++;
    expect(seen).toEqual(PLACES.map((place) => (reach.includes(place) ? Math.round(NOTE_INDEX_WEIGHTS[place] * 1000) : 0)));
  });

  it('leaps on a roll under TUNE_LEAP_ODDS, three or four rungs, and steps on a roll at it or over', () => {
    expect(line(startingOn(0, 4), 0.5, first(3), leap(3, 0))).toEqual([3, 0]);
    expect(line(startingOn(0, 4), 0.5, first(3), leap(3, 7))).toEqual([3, 7]);
    expect(line(startingOn(0, 4), 0.5, first(3), [0, drawFor(6, leapsFrom(3))])).toEqual([3, 6]);
    // The same pick on a roll at the odds is a step: the top of the draw is the highest rung a step reaches.
    expect(line(startingOn(0, 4), 0.5, first(3), [TUNE_LEAP_ODDS - NEAR, 1 - NEAR])).toEqual([3, 7]);
    expect(line(startingOn(0, 4), 0.5, first(3), [TUNE_LEAP_ODDS, 1 - NEAR])).toEqual([3, 5]);
    // Every leap from 3 a spread of draws finds is three or four rungs away.
    const landed = new Set(spread(200).map((pick) => line(startingOn(0, 4), 0.5, first(3), [0, pick])[1]));
    expect([...landed].sort()).toEqual(leapsFrom(3));
  });

  it('at an end of the ladder moves the only way there is', () => {
    expect(stepsFrom(0)).toEqual([1, 2]);
    expect(leapsFrom(7)).toEqual([3, 4]);
    for (const pick of spread(50)) {
      expect([1, 2]).toContain(line(startingOn(0, 4), 0.5, first(0), [TUNE_LEAP_ODDS, pick])[1]);
      expect([3, 4]).toContain(line(startingOn(0, 4), 0.5, first(0), [0, pick])[1]);
      expect([5, 6]).toContain(line(startingOn(0, 4), 0.5, first(7), [TUNE_LEAP_ODDS, pick])[1]);
      expect([3, 4]).toContain(line(startingOn(0, 4), 0.5, first(7), [0, pick])[1]);
    }
  });

  it('steps where the ladder has no rung a leap away', () => {
    // A ladder of three rungs: nothing is three away, so a roll that would leap steps.
    const short = [0, 1, 2];
    const landed = new Set(spread(100).map((pick) => tuneLine(startingOn(0, 4), 0.5, placeDraws(first(1), [0, pick]).rand, short)[1]));
    expect([...landed].sort()).toEqual([0, 2]);
  });

  it('reads rungs on the ladder it is handed, not places: a step is to a note next in pitch', () => {
    // Places from the lowest note to the highest: place 0 is on rung 1, between places 1 and 3.
    const ladder = [1, 0, 3, 2, 7, 4, 6, 5];
    const landed = new Set(spread(200).map((pick) => tuneLine(startingOn(0, 4), 0.5, placeDraws(first(0), [TUNE_LEAP_ODDS, pick]).rand, ladder)[1]));
    // One or two rungs from rung 1: rungs 0, 2 and 3.
    expect([...landed].sort()).toEqual([1, 2, 3]);
    const leapt = new Set(spread(200).map((pick) => tuneLine(startingOn(0, 4), 0.5, placeDraws(first(0), [0, pick]).rand, ladder)[1]));
    // Three or four rungs from rung 1: rungs 4 and 5.
    expect([...leapt].sort()).toEqual([4, 7]);
  });

  it('with no ladder handed in, reads the chord table own: its commonest notes from C upward', () => {
    const notes = startingOn(0, 3, 6, 9, 12, BAR, BAR + 4, BAR + 8);
    for (let n = 0; n < 50; n++) {
      expect(tuneLine(notes, 0.5, alea(`tune-places-ladder-${n}`)), `${n}`).toEqual(tuneLine(notes, 0.5, alea(`tune-places-ladder-${n}`), commonLadder()));
    }
    // Precondition: the table's ladder is not the places in order, so the case above tells the two apart.
    expect(commonLadder()).not.toEqual(PLACES);
    expect(new Set(Array.from({ length: 50 }, (_, n) => tuneLine(notes, 0.5, alea(`tune-places-ladder-${n}`), RUNGS).join())).size).toBeGreaterThan(40);
  });

  it('never gives a note of its own the place of the note before it', () => {
    let read = 0;
    for (const { notes, pitchRepeat, rand } of rhythms(600, 'tune-places-moves')) {
      const places = tuneLine(notes, pitchRepeat, rand);
      const inBar1 = notes.filter((note) => note.start < BAR).length;
      const copies = Math.min(inBar1, Math.round(pitchRepeat * (notes.length - inBar1 - 1)));
      for (let i = 1; i < notes.length; i++) {
        // A copy is bar 1's note, wherever the note before it is.
        if (i >= inBar1 && i - inBar1 < copies) continue;
        read++;
        expect(places[i], `note ${i} of ${written(notes)}: ${places.join(' ')}`).not.toBe(places[i - 1]);
      }
    }
    expect(read).toBeGreaterThan(2000);
  });

  it('opens bar 2 as bar 1 opened: its first round(Pitch Repeat x (its notes - 1)) notes take the places of bar 1 first notes, in order', () => {
    // Four notes in bar 1 on places 0, 1, 2 and 3; five in bar 2, each of whose own draws is the top of a step.
    const notes = startingOn(0, 4, 8, 12, BAR, BAR + 3, BAR + 6, BAR + 9, BAR + 12);
    const top: [number, number] = [TUNE_LEAP_ODDS, 1 - NEAR];
    const at = (pitchRepeat: number) => line(notes, pitchRepeat, first(0), step(0, 1), step(1, 2), step(2, 3), top, top, top, top, top).slice(4);
    // The top of a step is two rungs up, and one down from the top rung: from 3, places 5, 7, 6, 7, 6.
    expect(at(0)).toEqual([5, 7, 6, 7, 6]);
    // round(0.2 x 4) is 1, round(0.5 x 4) is 2, round(0.8 x 4) is 3. A note of its own steps from the copy before it.
    expect(at(0.2)).toEqual([0, 2, 4, 6, 7]);
    expect(at(0.5)).toEqual([0, 1, 3, 5, 7]);
    expect(at(0.8)).toEqual([0, 1, 2, 4, 6]);
    expect(at(1)).toEqual([0, 1, 2, 3, 5]);
    // Half a note rounds up: round(0.375 x 4) is 2, and a hair under is 1.
    expect(at(0.375)).toEqual([0, 1, 3, 5, 7]);
    expect(at(0.375 - NEAR)).toEqual([0, 2, 4, 6, 7]);
  });

  it('never copies bar 2 last note, and never more notes than bar 1 has: it does not go round bar 1 again', () => {
    // Two notes in bar 1 and five in bar 2: at a Pitch Repeat of 1 two are copied, and the third is its own.
    const more = startingOn(0, 8, BAR, BAR + 3, BAR + 6, BAR + 9, BAR + 12);
    expect(line(more, 1, first(2), step(2, 4), [0, 0], [0, 0], step(4, 6), step(6, 7), step(7, 5))).toEqual([2, 4, 2, 4, 6, 7, 5]);
    // A bar 2 of one note is its own, whatever the Pitch Repeat: a step from bar 1's last.
    for (const pitchRepeat of [0, 0.5, 1]) {
      expect(line(startingOn(0, 8, BAR + 4), pitchRepeat, first(2), step(2, 4), step(4, 6)), `at ${pitchRepeat}`).toEqual([2, 4, 6]);
    }
  });

  it('reads no draw for a copy: which notes are copied is the Pitch Repeat and the count alone', () => {
    const notes = startingOn(0, 8, BAR, BAR + 4, BAR + 8, BAR + 12);
    for (const roll of [0, TUNE_LEAP_ODDS, 1 - NEAR]) {
      for (const pick of [0, 0.5, 1 - NEAR]) {
        // round(0.6 x 3) is 2: the first two are bar 1's, whatever their draws.
        const places = line(notes, 0.6, first(0), step(0, 1), [roll, pick], [roll, pick], step(1, 3), step(3, 4));
        expect(places, `a roll of ${roll} and a pick of ${pick}`).toEqual([0, 1, 0, 1, 3, 4]);
      }
    }
  });

  it('matches by order and not by step: a bar-2 note copies the note of bar 1 in the same place in line, wherever either starts', () => {
    // Bar 1 on its steps 0 and 6, bar 2 on its steps 6, 10 and 13. By step, the first of bar 2 would match the second
    // of bar 1, and the second would match nothing.
    expect(line(startingOn(0, 6, BAR + 6, BAR + 10, BAR + 13), 1, first(2), step(2, 4), [0, 0], [0, 0], step(4, 6))).toEqual([2, 4, 2, 4, 6]);
  });

  it('draws the tune first note by the weights when it is bar 2 own, and steps on from it', () => {
    for (const pitchRepeat of [0, 0.5, 1]) {
      expect(line(startingOn(BAR, BAR + 4, BAR + 9), pitchRepeat, first(3), step(3, 4), leap(4, 0)), `at ${pitchRepeat}`).toEqual([3, 4, 0]);
    }
  });

  it('counts a note in the bar it starts in: one that starts in bar 1 and sounds on into bar 2 is of bar 1', () => {
    // The long note starts on 12 and ends on 20; the note on 20 is bar 2's first and copies it.
    const crossing = [{ start: 12, sixteenths: 8 }, { start: 20, sixteenths: 4 }, { start: 26, sixteenths: 2 }];
    expect(line(crossing, 1, first(3), [0, 0], step(3, 5))).toEqual([3, 3, 5]);
    // A note on bar 2's first sixteenth is bar 2's; one on the sixteenth before is bar 1's, and is not a copy.
    expect(line(startingOn(BAR - 1, BAR, BAR + 4), 1, first(3), [0, 0], step(3, 5))).toEqual([3, 3, 5]);
    expect(line(startingOn(BAR - 2, BAR - 1, BAR + 4), 1, first(3), step(3, 4), step(4, 6))).toEqual([3, 4, 6]);
  });

  it('takes two draws a note, used or not', () => {
    const cases: [notes: TuneRhythmNote[], pitchRepeat: number][] = [
      [[], 0.5],
      [startingOn(0), 0.5],
      [startingOn(0, 4, 8), 0.5],
      [startingOn(BAR, BAR + 4), 1],
      [startingOn(0, 8, BAR, BAR + 4, BAR + 8), 0],
      [startingOn(0, 8, BAR, BAR + 4, BAR + 8), 1],
    ];
    for (const [notes, pitchRepeat] of cases) {
      const draws = scripted(...Array.from({ length: 2 * notes.length }, () => 0.5));
      tuneLine(notes, pitchRepeat, draws.rand);
      expect(draws.taken(), `${notes.length} notes at ${pitchRepeat}`).toBe(2 * notes.length);
    }
  });

  it('reads each note its own two draws: a copy still takes its two, so the note after it reads its own', () => {
    const notes = startingOn(0, 8, BAR, BAR + 4, BAR + 8);
    // At 0 nothing is copied, at 0.5 one note is: the two notes after it step by the same draws either way.
    expect(line(notes, 0, first(2), step(2, 3), step(3, 5), step(5, 6), step(6, 7))).toEqual([2, 3, 5, 6, 7]);
    expect(line(notes, 0.5, first(2), step(2, 3), step(3, 5), step(2, 4), step(4, 6))).toEqual([2, 3, 2, 4, 6]);
  });
});

describe('tunePlaces: the line that has a shape (roadmap 95, spec §1.6; 2026-11-28)', () => {
  /** A ladder on which a place is its own rung, as tuneLine's cases use. */
  const RUNGS = PLACES;
  const reach = (from: number, least: number, most: number) => PLACES.filter((p) => Math.abs(p - from) >= least && Math.abs(p - from) <= most);

  /** The draws that make tuneLine draw `places` for `notes` on RUNGS: a weighted pick for the first note, a step or
   *  a leap for each other note of its own, and two draws nobody reads for a copy. */
  function drawsOf(notes: TuneRhythmNote[], pitchRepeat: number, places: readonly number[]): number[] {
    const inBar1 = notes.filter((note) => note.start < BAR).length;
    const copies = Math.min(inBar1, Math.round(pitchRepeat * (notes.length - inBar1 - 1)));
    const draws = places.flatMap((place, i) => {
      if (i === 0) return [0.5, drawFor(place)];
      if (i >= inBar1 && i - inBar1 < copies) return [0.5, 0.5];
      const away = Math.abs(place - places[i - 1]);
      return away <= TUNE_STEP_RUNGS
        ? [TUNE_LEAP_ODDS, drawFor(place, reach(places[i - 1], 1, TUNE_STEP_RUNGS))]
        : [0, drawFor(place, reach(places[i - 1], TUNE_STEP_RUNGS + 1, TUNE_LEAP_RUNGS))];
    });
    // The helper's own check: these draws do draw that line.
    expect(tuneLine(notes, pitchRepeat, scripted(...draws).rand, RUNGS)).toEqual([...places]);
    return draws;
  }

  /** tunePlaces on RUNGS when its tries draw `lines` in order, the last of them again for every try left. */
  function kept(notes: TuneRhythmNote[], pitchRepeat: number, ...lines: (readonly number[])[]) {
    const tries = Array.from({ length: TUNE_LINE_TRIES }, (_, t) => lines[Math.min(t, lines.length - 1)]);
    const draws = scripted(...tries.flatMap((places) => drawsOf(notes, pitchRepeat, places)));
    return { places: tunePlaces(notes, pitchRepeat, draws.rand, RUNGS), taken: draws.taken() };
  }

  /** Five notes, all of bar 1, so every one is the tune's own. */
  const FIVE = startingOn(0, 3, 6, 9, 12);
  /** A line of FIVE that has the shape once it ends on place 0, and three that do not. */
  const GOOD = [2, 4, 5, 3, 2];
  const FEW_PITCHES = [1, 2, 1, 2, 1];
  const TWO_PEAKS = [5, 3, 5, 4, 2];
  const FAR_END = [1, 3, 5, 7, 6];

  it('is written for four pitches and eight tries', () => {
    expect([TUNE_MIN_PITCHES, TUNE_LINE_TRIES]).toEqual([4, 8]);
  });

  it('ends the tune on the commonest note: the last note of a line is moved to place 0', () => {
    expect(kept(FIVE, 0.5, GOOD).places).toEqual([2, 4, 5, 3, 0]);
    // Whatever the last note drew.
    expect(kept(FIVE, 0.5, [2, 4, 5, 3, 5]).places).toEqual([2, 4, 5, 3, 0]);
  });

  it('keeps the first line drawn that has the shape, whatever is drawn after it', () => {
    expect(kept(FIVE, 0.5, GOOD, [1, 2, 3, 4, 2]).places).toEqual([2, 4, 5, 3, 0]);
    expect(kept(FIVE, 0.5, FEW_PITCHES, GOOD, [1, 2, 3, 4, 2]).places).toEqual([2, 4, 5, 3, 0]);
    expect(kept(FIVE, 0.5, FEW_PITCHES, TWO_PEAKS, FAR_END, [1, 2, 3, 4, 2], GOOD).places).toEqual([1, 2, 3, 4, 0]);
  });

  it('passes over a line with fewer than TUNE_MIN_PITCHES different pitches, its ending counted', () => {
    // 1 2 1 2 0 is three pitches; 1 2 3 2 0 is four.
    expect(kept(FIVE, 0.5, FEW_PITCHES, GOOD).places).toEqual([2, 4, 5, 3, 0]);
    expect(kept(FIVE, 0.5, [1, 2, 3, 2, 1], GOOD).places).toEqual([1, 2, 3, 2, 0]);
  });

  it('passes over a line whose highest note sounds twice', () => {
    // 5 3 5 4 0 has four pitches and ends in reach; its top is there twice.
    expect(kept(FIVE, 0.5, TWO_PEAKS, GOOD).places).toEqual([2, 4, 5, 3, 0]);
    // A lower note twice is no matter: 3 5 3 2 0.
    expect(kept(FIVE, 0.5, [3, 5, 3, 2, 1], GOOD).places).toEqual([3, 5, 3, 2, 0]);
  });

  it('passes over a line whose ending is no step and no leap: from the commonest note itself, or from further than a leap', () => {
    // 1 3 5 7 then place 0: seven rungs down.
    expect(kept(FIVE, 0.5, FAR_END, GOOD).places).toEqual([2, 4, 5, 3, 0]);
    // 3 5 2 0 then place 0: the same note again.
    expect(kept(FIVE, 0.5, [3, 5, 2, 0, 1], GOOD).places).toEqual([2, 4, 5, 3, 0]);
    // TUNE_LEAP_RUNGS away is a leap, and one rung further is not.
    expect(kept(FIVE, 0.5, [1, 2, 6, 4, 5], GOOD).places).toEqual([1, 2, 6, 4, 0]);
    expect(kept(FIVE, 0.5, [1, 2, 6, 5, 4], GOOD).places).toEqual([2, 4, 5, 3, 0]);
  });

  it('does not count bar 2 copy of the highest note as a second one, and does count a note of its own', () => {
    // Three notes in bar 1 and four in bar 2. At a Pitch Repeat of 1 bar 2 opens with all three: 1 4 2, 1 4 2, 0.
    const notes = startingOn(0, 5, 10, BAR, BAR + 4, BAR + 8, BAR + 12);
    // (The line before it ends seven rungs off and has as many pitches: it is what would be kept if neither had the shape.)
    expect(kept(notes, 1, [3, 5, 7, 3, 5, 7, 6], [1, 4, 2, 1, 4, 2, 3]).places).toEqual([1, 4, 2, 1, 4, 2, 0]);
    // At 0.34 it opens with one, and its own notes climb to the top again: 1 4 2, 1 3 4, 0 is passed over.
    expect(kept(notes, 0.34, [1, 4, 2, 1, 3, 4, 2], [2, 3, 5, 2, 4, 3, 1]).places).toEqual([2, 3, 5, 2, 4, 3, 0]);
  });

  it('asks a tune with fewer notes of its own than TUNE_MIN_PITCHES for as many pitches as it has of them', () => {
    // One note in bar 1 and two in bar 2, the first a copy: two notes of its own, and 3 3 0 is two pitches.
    const three = startingOn(4, BAR, BAR + 8);
    // (In each case the line before ends seven rungs off with as many pitches: it would be kept if neither had the shape.)
    expect(kept(three, 1, [7, 7, 6], [3, 3, 5]).places).toEqual([3, 3, 0]);
    // Three notes of its own want three pitches: 1 2 0 has them.
    expect(kept(startingOn(0, 6, 12), 0.5, [5, 7, 6], [1, 2, 3]).places).toEqual([1, 2, 0]);
    // And two is too few of them: 2 0 0 is passed over.
    expect(kept(startingOn(0, 6, 12), 0.5, [2, 0, 1], [1, 2, 3]).places).toEqual([1, 2, 0]);
  });

  it('with no line that has the shape, keeps the one with the most different pitches, the earliest of equals', () => {
    // Three pitches, then four with two peaks, then four with two peaks again.
    expect(kept(FIVE, 0.5, FEW_PITCHES, TWO_PEAKS, [2, 6, 4, 6, 3], FEW_PITCHES).places).toEqual([5, 3, 5, 4, 0]);
    expect(kept(FIVE, 0.5, FEW_PITCHES).places).toEqual([1, 2, 1, 2, 0]);
  });

  it('takes TUNE_LINE_TRIES lines of draws, two a note each, whichever line it keeps', () => {
    expect(kept(FIVE, 0.5, GOOD).taken).toBe(TUNE_LINE_TRIES * 2 * 5);
    expect(kept(FIVE, 0.5, FEW_PITCHES, GOOD).taken).toBe(TUNE_LINE_TRIES * 2 * 5);
    expect(kept(FIVE, 0.5, FEW_PITCHES).taken).toBe(TUNE_LINE_TRIES * 2 * 5);
    const none = scripted();
    expect(tunePlaces([], 0.5, none.rand, RUNGS)).toEqual([]);
    expect(none.taken()).toBe(0);
  });

  it('leaves a tune of one note on the place it drew', () => {
    for (const place of [0, 3, 7]) expect(kept(startingOn(5), 0.5, [place]).places).toEqual([place]);
  });

  it('with no ladder handed in, reads the chord table own', () => {
    const notes = startingOn(0, 3, 6, 9, 12, BAR, BAR + 4, BAR + 8);
    const seen = new Set<string>();
    for (let n = 0; n < 50; n++) {
      const places = tunePlaces(notes, 0.5, alea(`tune-shape-ladder-${n}`));
      expect(places, `${n}`).toEqual(tunePlaces(notes, 0.5, alea(`tune-shape-ladder-${n}`), commonLadder()));
      seen.add(places.join());
    }
    expect(new Set(Array.from({ length: 50 }, (_, n) => tunePlaces(notes, 0.5, alea(`tune-shape-ladder-${n}`), RUNGS).join()))).not.toEqual(seen);
  });

  it('over the rhythms the steps before it make, ends every tune of two notes or more on place 0 and gives nearly all of them the shape', () => {
    const rand = alea('tune-shape-sweep');
    const ladder = commonLadder();
    let read = 0;
    let shaped = 0;
    for (let n = 0; n < 600; n++) {
      const { shares, syncopation } = tuneShares(rand);
      const long = placeLongNotes(shares.long, syncopation, rand);
      const notes = [...long, ...placeShortNotes(shares.short, syncopation, long, rand)].sort((a, b) => a.start - b.start);
      const pitchRepeat = rand();
      const places = tunePlaces(notes, pitchRepeat, rand);
      expect(places).toHaveLength(notes.length);
      if (notes.length < 2) continue;
      read++;
      expect(places[places.length - 1], `${written(notes)}: ${places.join(' ')}`).toBe(0);
      const inBar1 = notes.filter((note) => note.start < BAR).length;
      const copies = Math.min(inBar1, Math.round(pitchRepeat * (notes.length - inBar1 - 1)));
      const own = places.filter((_, i) => !(i >= inBar1 && i - inBar1 < copies));
      const rungs = places.map((place) => ladder.indexOf(place));
      const top = Math.max(...rungs);
      const tops = rungs.filter((rung, i) => rung === top && !(i >= inBar1 && i - inBar1 < copies)).length;
      const ending = Math.abs(rungs[rungs.length - 2] - rungs[rungs.length - 1]);
      if (new Set(places).size >= Math.min(TUNE_MIN_PITCHES, own.length) && tops === 1 && ending >= 1 && ending <= TUNE_LEAP_RUNGS) shaped++;
    }
    expect(read).toBeGreaterThan(550);
    expect(shaped / read).toBeGreaterThan(0.9);
  });
});

describe('worldTune (roadmap 95, spec §1.2, §4)', () => {
  /** World keys as the engine writes them: a locale's coordinates. */
  const KEYS = Array.from({ length: 40 }, (_, i) => `${i * 7 - 90}:${200 - i * 13}`);

  /** A key's tune from the four steps run on the three streams spec §4 names, as far as this file can say it. */
  const fromTheSteps = (key: string) => {
    const dealt = tuneShares(alea(`${key}:tune:shares`));
    const rhythm = alea(`${key}:tune:rhythm`);
    const long = placeLongNotes(dealt.shares.long, dealt.syncopation, rhythm);
    const short = placeShortNotes(dealt.shares.short, dealt.syncopation, long, rhythm);
    const inOrder = [...long, ...short].sort((a, b) => a.start - b.start);
    const noteDraws = alea(`${key}:tune:notes`);
    const pitchRepeat = TUNE_PITCH_REPEAT_MIN + noteDraws() * (TUNE_PITCH_REPEAT_MAX - TUNE_PITCH_REPEAT_MIN);
    const places = tunePlaces(inOrder, pitchRepeat, noteDraws);
    return { ...dealt, notes: inOrder.map((note, i) => ({ ...note, common: places[i] })), pitchRepeat };
  };

  it('gives the same tune for the same key on every call', () => {
    for (const key of KEYS) {
      const first = worldTune(key);
      expect(worldTune(key)).toEqual(first);
      // One tune a key, kept: the second call hands back the first's.
      expect(worldTune(key)).toBe(first);
    }
  });

  it('gives the same tune whichever keys were asked for before it', async () => {
    const want = KEYS.map((key) => worldTune(key));
    vi.resetModules();
    const fresh = await import('./worldTune');
    for (const i of [39, 3, 17, 0, 28]) expect(fresh.worldTune(KEYS[i]), KEYS[i]).toEqual(want[i]);
    vi.resetModules();
    const backwards = await import('./worldTune');
    for (let i = KEYS.length - 1; i >= 0; i--) expect(backwards.worldTune(KEYS[i]), KEYS[i]).toEqual(want[i]);
  });

  it('gives two keys two tunes', () => {
    const tunes = KEYS.map((key) => JSON.stringify(worldTune(key).notes));
    expect(new Set(tunes).size).toBe(KEYS.length);
    // A world a plot away is another tune too.
    expect(worldTune('21:-188').notes).not.toEqual(worldTune('21:-187').notes);
  });

  it('is the four steps run on its three streams: the shares, the rhythm and the notes each draw from their own', () => {
    for (const key of KEYS) expect(worldTune(key), key).toEqual(fromTheSteps(key));
  });

  it('draws the Pitch Repeat first from the notes stream, whatever the rhythm drew, inside its range', () => {
    const drawn = KEYS.map((key) => {
      const { pitchRepeat } = worldTune(key);
      expect(pitchRepeat, key).toBe(TUNE_PITCH_REPEAT_MIN + alea(`${key}:tune:notes`)() * (TUNE_PITCH_REPEAT_MAX - TUNE_PITCH_REPEAT_MIN));
      return pitchRepeat;
    });
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(TUNE_PITCH_REPEAT_MIN);
    expect(Math.max(...drawn)).toBeLessThan(TUNE_PITCH_REPEAT_MAX);
    // Precondition: the forty keys draw across the range, not one corner of it.
    const range = TUNE_PITCH_REPEAT_MAX - TUNE_PITCH_REPEAT_MIN;
    expect(Math.min(...drawn)).toBeLessThan(TUNE_PITCH_REPEAT_MIN + range / 4);
    expect(Math.max(...drawn)).toBeGreaterThan(TUNE_PITCH_REPEAT_MAX - range / 4);
  });

  it('carries its notes in start order, each a start, a length and a place, with the leader, the shares and the syncopation it was dealt', () => {
    for (const key of KEYS) {
      const tune = worldTune(key);
      expect(tune.notes.length, key).toBeGreaterThan(0);
      for (const [i, note] of tune.notes.entries()) {
        expect(Object.keys(note).sort(), key).toEqual(['common', 'sixteenths', 'start']);
        if (i > 0) expect(note.start, key).toBeGreaterThan(tune.notes[i - 1].start);
      }
      expect({ leader: tune.leader, shares: tune.shares, syncopation: tune.syncopation }, key).toEqual(tuneShares(alea(`${key}:tune:shares`)));
    }
  });

  it('hands out a tune nobody can change: a write to it is refused, and the next read is what it was', () => {
    const key = KEYS[5];
    const tune = worldTune(key);
    const kept = JSON.parse(JSON.stringify(tune));
    expect(() => (tune.notes as TuneNote[]).push({ start: 0, sixteenths: 1, common: 0 })).toThrow();
    expect(() => {
      (tune.notes[0] as TuneNote).common = 99;
    }).toThrow();
    expect(() => {
      (tune.shares as { long: number }).long = 99;
    }).toThrow();
    expect(() => {
      (tune as { pitchRepeat: number }).pitchRepeat = 99;
    }).toThrow();
    expect(worldTune(key)).toEqual(kept);
  });
});

describe('singersTune (roadmap 95, spec §1.7, §1.8)', () => {
  /** The commonest notes, so a case names a tune's note by its letter and the tune still keeps its place. Today D, C,
   *  G, F, A, B, Bb, Ab. */
  const NAMES = commonNotes();
  const placeOf = (name: string) => {
    const place = NAMES.indexOf(name);
    if (place < 0) throw new Error(`${name} is not one of the commonest notes`);
    return place;
  };

  /** A tune written for a case: notes as [start, sixteenths, letter]. Only its notes are read. */
  const tuneOf = (...notes: [start: number, sixteenths: number, name: string][]): WorldTune => ({
    leader: 'long',
    shares: { long: 0, short: 0, rest: 0 },
    syncopation: 0,
    pitchRepeat: 1,
    notes: notes.map(([start, sixteenths, name]) => ({ start, sixteenths, common: placeOf(name) })),
  });
  /** A tune of these letters, a quarter each from the tune's first sixteenth. */
  const letters = (...names: string[]) => tuneOf(...names.map((name, i): [number, number, string] => [i * 4, 4, name]));

  /** A singer whose attack reaches every note, with three octaves: the tune sits in the middle one, 4. */
  const SINGER: TuneSinger = { floor: 1, octaveRange: [3, 5] };

  // Chords of the table, written out. Slots: C G E D B has 0 C, 1 G, 2 E, 3 D, 4 B. G D B A has 0 G, 1 D, 2 B, 3 A.
  // C G F D A has 0 C, 1 G, 2 F, 3 D, 4 A. B F# D# C# A has 0 B, 1 F#, 2 D#, 3 C#, 4 A.
  const CGE = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
  const GDB = ['G', 'D', 'B', 'A', 'B', 'D', 'A', 'G'];
  const CGF = ['C', 'G', 'F', 'D', 'A', 'C', 'F', 'F'];
  const SHARPS = ['B', 'F#', 'D#', 'C#', 'A', 'B', 'D#', 'F#'];

  /** The events of both bars in one list, each as [slot, octave]. */
  const slotsOf = (tune: WorldTune, palette: readonly string[], singer = SINGER) =>
    singersTune(tune, palette, singer).flat().map((event) => [event.noteIndex, event.octave]);

  it('gives one list of events a bar, each note in the bar it starts in, on its step counted from 1', () => {
    // The note on 14 is five long and sounds on into bar 2: it is bar 1's, and keeps its whole length.
    const bars = singersTune(tuneOf([0, 6, 'D'], [6, 3, 'C'], [14, 5, 'G'], [20, 4, 'D'], [31, 1, 'A']), CGE, SINGER);
    expect(bars).toHaveLength(TUNE_BARS);
    expect(bars[0].map((event) => [event.startStep, event.sixteenths])).toEqual([[1, 6], [7, 3], [15, 5]]);
    expect(bars[1].map((event) => [event.startStep, event.sixteenths])).toEqual([[5, 4], [16, 1]]);
  });

  it('gives a bar no note starts in an empty list', () => {
    expect(singersTune(tuneOf([BAR + 2, 4, 'D']), CGE, SINGER)).toEqual([[], [expect.objectContaining({ startStep: 3, sixteenths: 4 })]]);
    expect(singersTune(tuneOf(), CGE, SINGER)).toEqual([[], []]);
  });

  it('plays a note the chord holds from the first slot that holds it, in the singer middle octave', () => {
    expect(slotsOf(letters('C', 'G', 'D', 'B'), CGE)).toEqual([[0, 4], [1, 4], [3, 4], [4, 4]]);
    expect(slotsOf(letters('G', 'D', 'B', 'A'), GDB)).toEqual([[0, 4], [1, 4], [2, 4], [3, 4]]);
  });

  it('plays a note the chord lacks as the chord note fewest semitones away', () => {
    // On C G E D B: F is a semitone over E, Bb a semitone under B, Ab a semitone over G.
    expect(slotsOf(letters('F', 'Bb', 'Ab'), CGE)).toEqual([[2, 4], [4, 4], [1, 4]]);
    // On G D B A: F is two under G, and nothing is nearer.
    expect(slotsOf(letters('F'), GDB)).toEqual([[0, 4]]);
  });

  it('of two chord notes as close, plays the one the tune is not using on that chord, else the lower', () => {
    // On C G E D B an A sits two over G and two under B.
    const slotOfA = (...withIt: string[]) => slotsOf(letters('A', ...withIt), CGE)[0];
    // Neither in use: the lower, G.
    expect(slotOfA()).toEqual([1, 4]);
    // The tune uses G here: the A is B. It uses B: the A is G.
    expect(slotOfA('G')).toEqual([4, 4]);
    expect(slotOfA('B')).toEqual([1, 4]);
    // Both in use: the lower.
    expect(slotOfA('G', 'B')).toEqual([1, 4]);
    // A note of the tune that the chord does not hold is not in use on it: F plays as E here, and leaves the A alone.
    expect(slotOfA('F')).toEqual([1, 4]);
    // On B F# D# C# A a C sits between B and C#: with the tune on B too, it is the C#, in its own octave.
    expect(slotsOf(letters('C', 'B'), SHARPS)).toEqual([[3, 4], [0, 4]]);
  });

  it('reads the notes in use from the whole tune, wherever in it they are', () => {
    // The G that settles the A is the tune last note, in bar 2.
    expect(slotsOf(tuneOf([0, 4, 'A'], [BAR + 12, 4, 'G']), CGE)).toEqual([[4, 4], [1, 4]]);
  });

  it('sits in the middle octave of the singer range: floor((min + max) / 2)', () => {
    const ranges: [range: [number, number], middle: number][] = [[[3, 5], 4], [[1, 3], 2], [[5, 7], 6], [[2, 5], 3], [[3, 4], 3], [[4, 4], 4], [[1, 7], 4]];
    for (const [octaveRange, middle] of ranges) {
      expect(slotsOf(letters('C', 'G'), CGE, { floor: 1, octaveRange }), `${octaveRange}`).toEqual([[0, middle], [1, middle]]);
    }
  });

  it('takes the octave a bend moves a note by where that stays inside the range, and drops it where it does not', () => {
    // G D B A has no C: it plays as the B under it, an octave down. C G F D A has no B: it plays as the C over it, an
    // octave up.
    const down = (octaveRange: [number, number]) => slotsOf(letters('C'), GDB, { floor: 1, octaveRange })[0];
    const up = (octaveRange: [number, number]) => slotsOf(letters('B'), CGF, { floor: 1, octaveRange })[0];
    expect(down([3, 5])).toEqual([2, 3]);
    expect(up([3, 5])).toEqual([0, 5]);
    // The middle of 3 to 4 is 3: a step up fits, a step down does not.
    expect(up([3, 4])).toEqual([0, 4]);
    expect(down([3, 4])).toEqual([2, 3]);
    // The middle of 4 to 5 is 4: a step up fits, a step down does not.
    expect(up([4, 5])).toEqual([0, 5]);
    expect(down([4, 5])).toEqual([2, 4]);
    // One octave drops every shift.
    expect(down([4, 4])).toEqual([2, 4]);
    expect(up([4, 4])).toEqual([0, 4]);
    // The ends of the keyboard.
    expect(down([1, 1])).toEqual([2, 1]);
    expect(up([7, 7])).toEqual([0, 7]);
  });

  it('with a floor of 1 keeps every note of a world tune at its written start and length, on every chord', () => {
    let read = 0;
    for (const key of ['21:-188', '0:0', '-40:7', '333:-12']) {
      const tune = worldTune(key);
      for (let measure = 0; measure < 24; measure++) {
        const bars = singersTune(tune, paletteForMeasure(measure), SINGER);
        const asWritten = bars.flatMap((events, bar) => events.map((event) => ({ start: bar * BAR + event.startStep - 1, sixteenths: event.sixteenths })));
        expect(asWritten, `${key} on measure ${measure}`).toEqual(tune.notes.map(({ start, sixteenths }) => ({ start, sixteenths })));
        read += asWritten.length;
      }
    }
    expect(read).toBeGreaterThan(200);
  });

  it('makes ordinary events and nothing more: an id, a step, a length, a slot and an octave, with no rest, mark, pitch step or pitch lock', () => {
    const events = singersTune(worldTune('21:-188'), SHARPS, SINGER).flat();
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(Object.keys(event).sort()).toEqual(['id', 'length', 'noteIndex', 'octave', 'sixteenths', 'startStep']);
      expect(typeof event.id).toBe('string');
      // `length` is a note name the engine never reads while `sixteenths` is there.
      expect(['16n', '8n', '4n', '2n', '1n']).toContain(event.length);
      expect(event.noteIndex).toBeGreaterThanOrEqual(0);
      expect(event.noteIndex).toBeLessThan(SHARPS.length);
    }
  });

  it('gives the same events for the same tune, chord and singer, ids included, and every note an id of its own', () => {
    for (const key of ['21:-188', '0:0']) {
      const tune = worldTune(key);
      const first = singersTune(tune, CGE, SINGER);
      expect(singersTune(tune, [...CGE], { ...SINGER })).toEqual(first);
      const ids = first.flat().map((event) => event.id);
      expect(new Set(ids).size).toBe(ids.length);
      // The id is the note's, whatever the chord and the singer.
      expect(singersTune(tune, SHARPS, { floor: 1, octaveRange: [1, 2] }).flat().map((event) => event.id)).toEqual(ids);
    }
  });

  it('hands out events of its own: changing them leaves the next read as it was', () => {
    const tune = worldTune('21:-188');
    const kept = JSON.parse(JSON.stringify(singersTune(tune, CGE, SINGER)));
    const bars = singersTune(tune, CGE, SINGER);
    bars[0].length = 0;
    for (const event of bars[1]) event.noteIndex = 99;
    bars.push([]);
    expect(singersTune(tune, CGE, SINGER)).toEqual(kept);
  });

  it('works a tune out on a chord once: a second singer on that chord, or the same again, asks the chord table nothing', () => {
    const tune = tuneOf([0, 4, 'A'], [4, 4, 'G'], [BAR, 8, 'F']);
    const asked = vi.spyOn(harmonySystem, 'noteOnChord');
    try {
      singersTune(tune, CGE, SINGER);
      expect(asked).toHaveBeenCalledTimes(tune.notes.length);
      singersTune(tune, [...CGE], SINGER);
      singersTune(tune, CGE, { floor: 1, octaveRange: [1, 2] });
      expect(asked).toHaveBeenCalledTimes(tune.notes.length);
      // Another chord is worked out, once; and another tune on the first chord is its own.
      singersTune(tune, GDB, SINGER);
      singersTune(tune, GDB, SINGER);
      expect(asked).toHaveBeenCalledTimes(2 * tune.notes.length);
      singersTune(letters('C', 'D'), CGE, SINGER);
      expect(asked).toHaveBeenCalledTimes(2 * tune.notes.length + 2);
    } finally {
      asked.mockRestore();
    }
  });

  it('keeps two tunes apart on one chord, and one tune apart on two chords', () => {
    const one = letters('A', 'G');
    const other = letters('A', 'B');
    expect(slotsOf(one, CGE)).toEqual([[4, 4], [1, 4]]);
    expect(slotsOf(other, CGE)).toEqual([[1, 4], [4, 4]]);
    expect(slotsOf(one, GDB)).toEqual([[3, 4], [0, 4]]);
    expect(slotsOf(one, CGE)).toEqual([[4, 4], [1, 4]]);
  });

  it('keeps one tune apart on two chords that start on the same notes: C G E D B and C G F D A', () => {
    // On the first, F is the E under it and A the G under it (the tune is on B there); on the second both are held,
    // and B is the C over it, an octave up.
    const tune = letters('F', 'A', 'B');
    expect(slotsOf(tune, CGE)).toEqual([[2, 4], [1, 4], [4, 4]]);
    expect(slotsOf(tune, CGF)).toEqual([[2, 4], [4, 4], [0, 5]]);
    expect(slotsOf(tune, CGE)).toEqual([[2, 4], [1, 4], [4, 4]]);
    // Read the other way round by a tune that has met neither.
    const again = letters('F', 'A', 'B');
    expect(slotsOf(again, CGF)).toEqual([[2, 4], [4, 4], [0, 5]]);
    expect(slotsOf(again, CGE)).toEqual([[2, 4], [1, 4], [4, 4]]);
  });

  // The slow singer (spec §1.8, A13): a robot whose attack cannot climb a short note sings the notes it can reach,
  // each sounding on through the ones it cannot.
  describe('for a singer with a floor', () => {
    /** A singer whose shortest note is `floor` sixteenths, with the same three octaves. */
    const slow = (floor: number): TuneSinger => ({ floor, octaveRange: [3, 5] });
    /** What a singer sings of a tune on C G E D B: each event as [the sixteenth it starts on from the tune's first,
     *  its length, its slot]. Slots there: D 3, C 0, G 1, B 4. An event with no length in sixteenths reads as 0. */
    const sung = (tune: WorldTune, floor: number, palette: readonly string[] = CGE): [start: number, sixteenths: number, slot: number][] =>
      singersTune(tune, palette, slow(floor)).flatMap((events, bar) =>
        events.map((event): [number, number, number] => [bar * BAR + event.startStep - 1, event.sixteenths ?? 0, event.noteIndex]),
      );

    it('rule 1: keeps a note at least as long as the floor, as written', () => {
      const tune = tuneOf([0, 4, 'D'], [4, 6, 'C'], [12, 4, 'G'], [BAR, 8, 'B']);
      expect(sung(tune, 4)).toEqual([[0, 4, 3], [4, 6, 0], [12, 4, 1], [BAR, 8, 4]]);
      // A note exactly the floor long is long enough.
      expect(sung(tune, 3)).toEqual(sung(tune, 4));
      expect(sung(tune, 1)).toEqual(sung(tune, 4));
    });

    it('rule 2: ties a shorter note into the kept note before it, which sounds on to the tied note end', () => {
      // The C is two long: the D sounds through it, from 0 to 6.
      expect(sung(tuneOf([0, 4, 'D'], [4, 2, 'C'], [8, 4, 'G']), 4)).toEqual([[0, 6, 3], [8, 4, 1]]);
      // A rest between them is sounded through too: the D ends where the C did, on 8.
      expect(sung(tuneOf([0, 4, 'D'], [6, 2, 'C'], [8, 4, 'G']), 4)).toEqual([[0, 8, 3], [8, 4, 1]]);
      // At a floor of 2 the C is reached, and all three are sung as written.
      expect(sung(tuneOf([0, 4, 'D'], [4, 2, 'C'], [8, 4, 'G']), 2)).toEqual([[0, 4, 3], [4, 2, 0], [8, 4, 1]]);
    });

    it('rule 2: ties every short note in a row into the one kept note, which ends where the last of them ended', () => {
      // After the D come a 1, a 2 and a 3 with rests between: the D sounds from 0 to 13, and the G after is its own.
      const tune = tuneOf([0, 5, 'D'], [5, 1, 'C'], [7, 2, 'B'], [10, 3, 'C'], [14, 6, 'G']);
      expect(sung(tune, 4)).toEqual([[0, 13, 3], [14, 6, 1]]);
      // Each tie goes to the kept note before it, not to the first kept note: the last short note here is the G's.
      const two = tuneOf([0, 5, 'D'], [5, 1, 'C'], [8, 6, 'G'], [14, 2, 'B'], [BAR + 4, 5, 'C']);
      expect(sung(two, 4)).toEqual([[0, 6, 3], [8, 8, 1], [BAR + 4, 5, 0]]);
    });

    it('a tied note keeps the pitch it was struck on, may cross the bar line and may be longer than a bar', () => {
      // The D starts on 2 and every note after it is too short: it sounds to the last one end, on 29.
      const tune = tuneOf([2, 6, 'D'], [9, 2, 'C'], [14, 3, 'G'], [BAR + 4, 1, 'B'], [BAR + 10, 3, 'C']);
      const bars = singersTune(tune, CGE, slow(5));
      expect(bars[1]).toEqual([]);
      expect(bars[0]).toHaveLength(1);
      expect(bars[0][0]).toMatchObject({ startStep: 3, sixteenths: 27, noteIndex: 3, octave: 4 });
      expect(bars[0][0].sixteenths).toBeGreaterThan(BAR);
      // Its id is the note it is, as with a floor of 1.
      expect(bars[0][0].id).toBe(singersTune(tune, CGE, SINGER)[0][0].id);
    });

    it('a tied note keeps its own octave: a bend across C stays an octave down however long it sounds', () => {
      // On G D B A the C is the B under it, an octave down; the D after it is too short and is tied into it.
      const bars = singersTune(tuneOf([0, 6, 'C'], [6, 2, 'D']), GDB, slow(4));
      expect(bars[0]).toHaveLength(1);
      expect(bars[0][0]).toMatchObject({ startStep: 1, sixteenths: 8, noteIndex: 2, octave: 3 });
    });

    it('rule 3: leaves out a note with no kept note before it', () => {
      // The D and the C come before any note long enough: the tune starts on the G, which sounds through the B.
      expect(sung(tuneOf([0, 2, 'D'], [2, 1, 'C'], [4, 6, 'G'], [10, 2, 'B']), 4)).toEqual([[4, 8, 1]]);
      // Bar 1 can be left with nothing.
      const late = singersTune(tuneOf([0, 2, 'D'], [8, 3, 'C'], [BAR + 2, 6, 'G']), CGE, slow(4));
      expect(late[0]).toEqual([]);
      expect(late[1]).toHaveLength(1);
    });

    it('rule 4: with no note as long as the floor, keeps the longest as if it were, the earliest of equals', () => {
      // Nothing is 7 long. The longest is 5, the C on 4 and the G on 10: the C is kept. The D before it is left out,
      // and the G and the B are tied into it, to 18.
      const tune = tuneOf([0, 3, 'D'], [4, 5, 'C'], [10, 5, 'G'], [BAR, 2, 'B']);
      expect(sung(tune, 7)).toEqual([[4, 14, 0]]);
      expect(sung(tune, 16)).toEqual([[4, 14, 0]]);
      // One sixteenth lower and the two 5s are long enough: rule 4 is not needed, and both are kept.
      expect(sung(tune, 5)).toEqual([[4, 5, 0], [10, 8, 1]]);
      // The longest alone, when it is the last note: nothing is tied into it.
      expect(sung(tuneOf([0, 1, 'D'], [2, 2, 'C'], [5, 3, 'G']), 9)).toEqual([[5, 3, 1]]);
    });

    it('rule 4 is for a tune with no note long enough: one long note is enough for the rules above', () => {
      // The 6 is the only note 6 long: the 5s are tied or left out as short notes, and none is kept as the longest.
      expect(sung(tuneOf([0, 5, 'D'], [6, 5, 'C'], [12, 6, 'G'], [20, 5, 'B']), 6)).toEqual([[12, 13, 1]]);
    });

    it('sings a tune of no notes as none, whatever the floor', () => {
      for (const floor of [1, 4, 16]) expect(singersTune(tuneOf(), CGE, slow(floor))).toEqual([[], []]);
    });

    it('sings world tunes at every floor from 1 to 16: fewer notes or the same as the floor rises, each starting on a note of the tune', () => {
      let thinned = 0;
      for (const key of ['21:-188', '0:0', '-40:7', '333:-12', '5:5']) {
        const tune = worldTune(key);
        const starts = tune.notes.map((note) => note.start);
        const ends = tune.notes.map((note) => note.start + note.sixteenths);
        let before = tune.notes.length;
        for (let floor = 1; floor <= 16; floor++) {
          const notes = sung(tune, floor);
          const where = `${key} at a floor of ${floor}: ${JSON.stringify(notes)}`;
          expect(notes.length, where).toBeGreaterThan(0);
          expect(notes.length, where).toBeLessThanOrEqual(before);
          for (const [i, [start, sixteenths]] of notes.entries()) {
            expect(starts, where).toContain(start);
            expect(ends, where).toContain(start + sixteenths);
            if (i + 1 < notes.length) expect(start + sixteenths, where).toBeLessThanOrEqual(notes[i + 1][0]);
          }
          if (notes.length < before) thinned++;
          before = notes.length;
        }
      }
      // Precondition: the floors did thin the tunes.
      expect(thinned).toBeGreaterThan(10);
    });
  });
});

describe('tiesAway: a slow singer (roadmap 95 feature B, spec B §1.5, B5)', () => {
  /** A tune written for a case: notes as [start, sixteenths], every one on the commonest note. Only its notes are
   *  read. */
  const tuneOf = (...notes: [start: number, sixteenths: number][]): WorldTune => ({
    leader: 'long',
    shares: { long: 0, short: 0, rest: 0 },
    syncopation: 0,
    pitchRepeat: 1,
    notes: notes.map(([start, sixteenths]) => ({ start, sixteenths, common: 0 })),
  });

  // The shortest note is the 2 on 20, in bar 2.
  const SECONDARY_SHORTEST = tuneOf([0, 6], [8, 4], [16, 3], [20, 2], [24, 8]);
  // The shortest note is the 1 on 5, in bar 1.
  const PRIMARY_SHORTEST = tuneOf([0, 5], [5, 1], [8, 4], [16, 6], [24, 4]);

  it('is false at a floor of 1, which reaches every note', () => {
    expect(tiesAway(SECONDARY_SHORTEST, 1)).toBe(false);
    expect(tiesAway(PRIMARY_SHORTEST, 1)).toBe(false);
  });

  it('is false at a floor as long as the shortest note, and true one past it', () => {
    expect(tiesAway(SECONDARY_SHORTEST, 2)).toBe(false);
    expect(tiesAway(SECONDARY_SHORTEST, 3)).toBe(true);
    expect(tiesAway(PRIMARY_SHORTEST, 1)).toBe(false);
    expect(tiesAway(PRIMARY_SHORTEST, 2)).toBe(true);
  });

  it('reads both bars: a note of the secondary tied away makes a singer slow', () => {
    // The primary has nothing under 4: a floor of 3 reaches all of bar 1 and still ties the secondary 2 away.
    expect(SECONDARY_SHORTEST.notes.filter((note) => note.start < 16).every((note) => note.sixteenths >= 3)).toBe(true);
    expect(tiesAway(SECONDARY_SHORTEST, 3)).toBe(true);
  });

  it('is true at every floor past the shortest note, up to a whole bar and beyond', () => {
    for (const floor of [3, 4, 8, 16, 17]) expect(tiesAway(SECONDARY_SHORTEST, floor), `floor ${floor}`).toBe(true);
  });

  it('is false for a tune that has nothing to tie away: no note, or one note (its longest, always kept)', () => {
    for (const floor of [1, 4, 16]) {
      expect(tiesAway(tuneOf(), floor), `no note, floor ${floor}`).toBe(false);
      expect(tiesAway(tuneOf([4, 2]), floor), `one note, floor ${floor}`).toBe(false);
    }
  });

  it('is true for a tune of equal notes once the floor passes them: all but the first are tied into it', () => {
    const even = tuneOf([0, 4], [4, 4], [8, 4]);
    expect(tiesAway(even, 4)).toBe(false);
    expect(tiesAway(even, 5)).toBe(true);
    // As singersTune hears it: one note at a floor of 5, three at 1.
    expect(singersTune(even, ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'], { floor: 5, octaveRange: [3, 5] }).flat()).toHaveLength(1);
  });

  describe('tiedAwayShare: how much of the tune a floor ties away (Task 19, Gate B: the cut for opening a span)', () => {
    const PALETTE = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];

    it('is 0 at a floor that reaches every note', () => {
      expect(tiedAwayShare(SECONDARY_SHORTEST, 1)).toBe(0);
      expect(tiedAwayShare(SECONDARY_SHORTEST, 2)).toBe(0);
    });

    it('is the notes tied away over the notes, as singersTune sings it', () => {
      // Floor 4 ties away the 3 and the 2 of five notes.
      expect(tiedAwayShare(SECONDARY_SHORTEST, 4)).toBeCloseTo(2 / 5, 12);
      for (const floor of [1, 3, 4, 6, 9]) {
        const sung = singersTune(SECONDARY_SHORTEST, PALETTE, { floor, octaveRange: [3, 5] }).flat().length;
        expect(tiedAwayShare(SECONDARY_SHORTEST, floor), `floor ${floor}`).toBeCloseTo(1 - sung / SECONDARY_SHORTEST.notes.length, 12);
      }
    });

    it('never ties away the longest note: at most all but one', () => {
      expect(tiedAwayShare(SECONDARY_SHORTEST, 100)).toBeCloseTo(4 / 5, 12);
    });

    it('is 0 for a tune of no note', () => {
      expect(tiedAwayShare(tuneOf(), 8)).toBe(0);
    });
  });
});

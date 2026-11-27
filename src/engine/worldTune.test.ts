// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';
import alea from 'alea';
import { tuneShares } from './worldTune';
import type { TuneLeader } from './worldTune';
import {
  TUNE_BARS,
  TUNE_LEAD_ODDS_LONG,
  TUNE_LEAD_ODDS_SHORT,
  TUNE_LEAD_SHARE_MAX,
  TUNE_LEAD_SHARE_MIN,
  TUNE_REST_LEAD_SHARE_MAX,
  TUNE_REST_LEAD_SHARE_MIN,
  TUNE_SECOND_SHARE_MAX,
  TUNE_SECOND_SHARE_MIN,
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

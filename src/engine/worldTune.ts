// ========================================
// THE WORLD TUNE (docs/specs/WORLD_MELODY.md)
// ========================================
// A world's tune is made in steps, each a pure function of its numbers and a `rand` handed in, so a test can hand a
// step any draw without hunting for a world that makes it. Every decision takes a fixed number of draws, used or not.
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
import { DEFAULT_SUBDIVISIONS } from './melodyGenerator';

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
export function tuneShares(rand: () => number, total = DEFAULT_SUBDIVISIONS * TUNE_BARS): TuneShares {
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

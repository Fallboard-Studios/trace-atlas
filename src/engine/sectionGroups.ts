// ========================================
// A SECTION'S GROUPS (docs/specs/HOW_BUSY.md §1.5 to §1.10)
// ========================================
// Who a section has out, when, and how each group plays on a bar. Pure: the song's groups come in as lists of robot
// ids, and everything read on a bar is a function of the laid section and the measure. No store, no clock, no Tone, no
// GSAP, and no songForm.ts (which reads this module).
import { ALLOWANCE_AT_66, ALLOWANCE_AT_75, RATING_BRACKETS } from '../constants';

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

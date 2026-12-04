import { describe, expect, it } from 'vitest';

import { groupFullness } from './sectionGroups';
import { ALLOWANCE_AT_66, ALLOWANCE_AT_75, GROUP_WEIGHT_MAX, RATING_BRACKETS } from '../constants';

// How Busy (docs/specs/HOW_BUSY.md §1.5 to §1.10): a section's groups, their spells, and each group's part on a bar.
// Pure: the laid section and the measure, and what a caller hands in.

// ========================================
// FULLNESS: THE TABLE AS ARITHMETIC (§1.6)
// ========================================

/** Every whole rating from 0 to 100. */
const RATINGS = Array.from({ length: 101 }, (_, r) => r);

/** Sets of weights from 1 to 2, one to four groups, the most uneven among them. */
const WEIGHT_SETS: readonly (readonly number[])[] = [
  [1],
  [2],
  [1.5],
  [1, 1],
  [2, 1],
  [1, 2],
  [1.9, 1.2],
  [2, 2, 1],
  [1, 1, 2],
  [1.9, 1.2, 1.6],
  [1, 1, 1, 1],
  [2, 2, 2, 1],
  [2, 1, 1, 1],
  [1.3, 1.8, 1.1, 1.6],
];

const TAKES = [0.5, 0.75, 1];

const sum = (list: readonly number[]) => list.reduce((total, n) => total + n, 0);

describe('the four numbers that are Crawford s (§1.6, §7.3)', () => {
  it('are the brackets 33, 50, 66, 75, the allowances half and three quarters, and weights up to 2', () => {
    expect(RATING_BRACKETS).toEqual([33, 50, 66, 75]);
    expect(ALLOWANCE_AT_66).toBe(0.5);
    expect(ALLOWANCE_AT_75).toBe(0.75);
    expect(GROUP_WEIGHT_MAX).toBe(2);
  });
});

describe('groupFullness (§1.6)', () => {
  it('gives one group the rating, at every rating and any weight or take', () => {
    for (const rating of RATINGS) {
      for (const take of TAKES) {
        for (const weight of [1, 1.4, 2]) expect(groupFullness(rating, [weight], take), `${rating} ${take}`).toEqual([rating]);
      }
    }
  });

  it('shares the rating between the groups out up to 50: they add up to it', () => {
    for (let rating = 0; rating <= 50; rating += 1) {
      for (const weights of WEIGHT_SETS.filter((w) => w.length > 1)) {
        for (const take of TAKES) {
          expect(sum(groupFullness(rating, weights, take)), `${rating} [${weights}] ${take}`).toBeCloseTo(rating, 9);
        }
      }
    }
  });

  it('shares the total by weight: each group s fullness over its weight is one number', () => {
    for (const rating of [20, 44, 58, 70, 75]) {
      for (const weights of WEIGHT_SETS) {
        const each = groupFullness(rating, weights, 0.8).map((f, i) => f / weights[i]);
        for (const ratio of each) expect(ratio, `${rating} [${weights}]`).toBeCloseTo(each[0], 9);
      }
    }
  });

  it('adds up to the rating times 1.5 at 66 and 1.75 at 75 at a take of 1, and halfway there at a take of 0.5', () => {
    for (const weights of WEIGHT_SETS.filter((w) => w.length > 1)) {
      expect(sum(groupFullness(66, weights, 1)), `[${weights}]`).toBeCloseTo(66 * 1.5, 9);
      expect(sum(groupFullness(75, weights, 1)), `[${weights}]`).toBeCloseTo(75 * 1.75, 9);
      expect(sum(groupFullness(66, weights, 0.5)), `[${weights}]`).toBeCloseTo(66 * 1.25, 9);
      expect(sum(groupFullness(75, weights, 0.5)), `[${weights}]`).toBeCloseTo(75 * 1.375, 9);
    }
  });

  it('grows the allowance in a straight line across each bracket: a quarter at 58, and 0.5 + 0.25 x 4/9 at 70', () => {
    // Read from the spec's words (§1.6, A9): none at 50, half at 66, three quarters at 75, straight between.
    expect(sum(groupFullness(58, [1, 1], 1))).toBeCloseTo(58 * 1.25, 9);
    expect(sum(groupFullness(70, [1, 1], 1))).toBeCloseTo(70 * (1 + 0.5 + (0.25 * 4) / 9), 9);
    expect(sum(groupFullness(70, [1, 1], 0.6))).toBeCloseTo(70 * (1 + 0.6 * (0.5 + (0.25 * 4) / 9)), 9);
  });

  it('works the spec s chorus rows out: 27 and 17 at 44; 41 and 26 at 57; 28, 18, 24 at 58; 42, 27, 35 at 70', () => {
    const round = (list: number[]) => list.map((f) => Math.round(f));
    expect(round(groupFullness(44, [1.9, 1.2], 0.8))).toEqual([27, 17]);
    expect(round(groupFullness(57, [1.9, 1.2], 0.8))).toEqual([41, 26]);
    expect(round(groupFullness(58, [1.9, 1.2, 1.6], 0.8))).toEqual([28, 18, 24]);
    expect(round(groupFullness(70, [1.9, 1.2, 1.6], 0.8))).toEqual([42, 27, 35]);
    expect(Math.round(sum(groupFullness(57, [1.9, 1.2], 0.8)))).toBe(67);
    expect(Math.round(sum(groupFullness(70, [1.9, 1.2, 1.6], 0.8)))).toBe(104);
  });

  it('is unrounded: 44 shared 1.9 to 1.2 is 26.97 and 17.03', () => {
    const [front, behind] = groupFullness(44, [1.9, 1.2], 0.8);
    expect(front).toBeCloseTo((44 * 1.9) / 3.1, 9);
    expect(behind).toBeCloseTo((44 * 1.2) / 3.1, 9);
    expect(Number.isInteger(front)).toBe(false);
  });

  it('climbs every group over 75 in a straight line from where it stands at 75 to 100', () => {
    for (const weights of WEIGHT_SETS) {
      for (const take of TAKES) {
        const at75 = groupFullness(75, weights, take);
        for (const rating of [76, 80, 87.5, 90, 99]) {
          const along = (rating - 75) / 25;
          const expected = at75.map((f) => f + (100 - f) * along);
          groupFullness(rating, weights, take).forEach((f, i) =>
            expect(f, `${rating} [${weights}] ${take} group ${i}`).toBeCloseTo(expected[i], 9),
          );
        }
      }
    }
  });

  it('puts every group at 100 at a rating of 100', () => {
    for (const weights of WEIGHT_SETS) {
      for (const take of TAKES) {
        for (const f of groupFullness(100, weights, take)) expect(f, `[${weights}] ${take}`).toBeCloseTo(100, 9);
      }
    }
  });

  it('never moves a group by more than 4 points for a rating one higher: no step at 50, 66 or 75', () => {
    const steps: string[] = [];
    for (const weights of WEIGHT_SETS) {
      for (const take of TAKES) {
        for (let rating = 0; rating < 100; rating += 1) {
          const here = groupFullness(rating, weights, take);
          const next = groupFullness(rating + 1, weights, take);
          here.forEach((f, i) => {
            if (Math.abs(next[i] - f) > 4) steps.push(`[${weights}] take ${take}: ${rating} to ${rating + 1}, group ${i}, ${f} to ${next[i]}`);
          });
        }
      }
    }
    expect(steps).toEqual([]);
  });

  it('never has a group over double another, for weights from 1 to 2, at any rating', () => {
    const over: string[] = [];
    for (const weights of WEIGHT_SETS) {
      for (const take of TAKES) {
        for (const rating of RATINGS.filter((r) => r > 0)) {
          const each = groupFullness(rating, weights, take);
          if (Math.max(...each) > 2 * Math.min(...each) + 1e-9) over.push(`[${weights}] ${take} at ${rating}: ${each}`);
        }
      }
    }
    expect(over).toEqual([]);
  });

  it('never has a group over 100 or under 0, even with a group barely faded in', () => {
    const outside: string[] = [];
    for (const weights of [...WEIGHT_SETS, [2, 0.1], [2, 2, 0.05], [1.9, 0.2, 0.2]]) {
      for (const take of TAKES) {
        for (const rating of RATINGS) {
          for (const f of groupFullness(rating, weights, take)) if (f > 100 || f < 0) outside.push(`[${weights}] ${take} at ${rating}: ${f}`);
        }
      }
    }
    expect(outside).toEqual([]);
    // Sharing 131.25 at 75 nearly whole, the group in front would be at 125: it is held at 100.
    expect(groupFullness(75, [2, 0.1], 1)[0]).toBe(100);
  });

  it('gives a weight of 0 nothing and leaves the others what they share without it', () => {
    for (const rating of [10, 44, 58, 70, 75, 90, 100]) {
      for (const weights of WEIGHT_SETS) {
        expect(groupFullness(rating, [...weights, 0], 0.8), `${rating} [${weights}]`).toEqual([
          ...groupFullness(rating, weights, 0.8),
          0,
        ]);
        expect(groupFullness(rating, [0, ...weights], 0.8), `${rating} [${weights}]`).toEqual([
          0,
          ...groupFullness(rating, weights, 0.8),
        ]);
      }
      expect(groupFullness(rating, [0, 0], 0.8)).toEqual([0, 0]);
    }
  });

  it('gives no group out nothing', () => {
    expect(groupFullness(60, [], 1)).toEqual([]);
  });
});

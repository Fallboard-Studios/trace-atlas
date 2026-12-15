import alea from 'alea';
import { describe, expect, it } from 'vitest';

import {
  barsFor,
  borrowGroups,
  endingGroups,
  fadeBarsFor,
  frontIds,
  groupFullness,
  groupsOutOn,
  layGroups,
  outOn,
  ownIds,
  partsAt,
  songShareOn,
  typeRollOf,
  type GroupsInput,
  type Part,
  type TypeRoll,
} from './sectionGroups';
import { ratingAt, sectionDraws } from './songMap';
import {
  ALLOWANCE_AT_66,
  ALLOWANCE_AT_75,
  ENDING_FADE_CURVE,
  GROUP_WEIGHT_MAX,
  JOIN_FADE_ODDS,
  JOIN_FADE_SECONDS,
  OWN_ODDS_MAX,
  OWN_ODDS_MIN,
  RATING_BRACKETS,
  SPELL_EDGE_SECONDS,
  SPELL_MIN_SECONDS,
  TAKE_MIN,
} from '../constants';
import { recallLeadBars } from '../systems/robotSystems';
import type { LaidGroup, LaidSection, LaidSinger, SectionType } from '../types/song';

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

// ========================================
// A SECTION'S GROUPS AND THEIR SPELLS (§1.5)
// ========================================

/** The stream name of a place, as spec §4 writes it: the opener, or the slot. Spelled out here, not read from the
 *  module, so a stream keyed on anything else fails. */
const streamPlace = (place: number): string => (place < 1 ? 'opener' : 'slot:' + (place - 1));

/** A whole number from `min` to `max`, evenly, on a draw from 0 to 1. */
const wholeOn = (min: number, max: number, draw: number) => Math.min(max, min + Math.floor(draw * (max - min + 1)));

/**
 * A section type's roll worked out from the spec's words and the eleven draws of its stream (§4's table), read with
 * alea itself: the order of the groups behind (each takes a draw, the lowest comes out first), three join ratings
 * inside 34 to 50, 51 to 66 and 67 to 75, four weights from 1 to 2 (the group in front takes the largest, the groups
 * behind the other three in draw order), and the take from 0.5 to 1.
 */
function expectedRoll(key: string, place: number, type: SectionType): TypeRoll {
  const rand = alea(key + ':busy:' + streamPlace(place) + ':type:' + type);
  const d = Array.from({ length: 11 }, () => rand());
  const order = [0, 1, 2].sort((a, b) => d[a] - d[b]);
  const [b0, b1, b2, b3] = RATING_BRACKETS;
  const joins = [wholeOn(b0 + 1, b1, d[3]), wholeOn(b1 + 1, b2, d[4]), wholeOn(b2 + 1, b3, d[5])];
  const weights = d.slice(6, 10).map((x) => 1 + x * (GROUP_WEIGHT_MAX - 1));
  const largest = weights.indexOf(Math.max(...weights));
  return {
    order,
    joins,
    front: weights[largest],
    behind: weights.filter((_, i) => i !== largest),
    take: TAKE_MIN + d[10] * (1 - TAKE_MIN),
  };
}

/** Four groups: the section's own first, then three behind in the song's order. */
const [F, A, B, C] = [['f1', 'f2'], ['a1'], ['b1', 'b2'], ['c1', 'c2', 'c3']];

/** A key whose chorus at place 1 draws the spec's join ratings, 41, 58 and 70 (found by a search over the stream). */
const SPEC_KEY = 'busy-chorus:9500';

/** The spec's chorus (§1.5): 32 bars at 100 BPM, its map 44 · 60 · 70, in a world of four groups. */
const chorus = (over: Partial<GroupsInput> = {}): GroupsInput => ({
  worldKey: SPEC_KEY,
  place: 1,
  index: 3,
  type: 'chorus',
  start: 100,
  bars: 32,
  map: [44, 60, 70],
  bpm: 100,
  groups: [F, A, B, C],
  ...over,
});

/** A laid group's spell and weight alone, without what Task 9 adds. */
const spellOf = ({ ids, from, to, weight }: LaidGroup) => ({ ids, from, to, weight });

/** A group behind by its place in the order it comes out, under `roll`, from the groups A, B and C. */
const behindOf = (roll: TypeRoll, k: number) => [A, B, C][roll.order[k]];

const TYPES: readonly SectionType[] = ['intro', 'verse', 'chorus', 'bridge'];

describe('barsFor (§1.5): seconds in bars at a tempo, rounded up', () => {
  it('turns the spell edge into the recall lead at every whole tempo from 20 to 200', () => {
    for (let bpm = 20; bpm <= 200; bpm += 1) expect(barsFor(SPELL_EDGE_SECONDS, bpm), `${bpm}`).toBe(recallLeadBars(bpm));
  });

  it('gives the spec s chorus a lead of 10 bars and a least spell of 15 at 100 BPM, and rounds a part bar up', () => {
    expect(barsFor(SPELL_EDGE_SECONDS, 100)).toBe(10);
    expect(barsFor(SPELL_MIN_SECONDS, 100)).toBe(15);
    expect(barsFor(24, 25)).toBe(3);
    expect(barsFor(36, 20)).toBe(3);
  });

  it('holds the first cuts: a take from a half, an edge of 24 s, a least spell of 36 s', () => {
    expect([TAKE_MIN, SPELL_EDGE_SECONDS, SPELL_MIN_SECONDS]).toEqual([0.5, 24, 36]);
  });
});

describe('typeRollOf (§1.5, §1.6, A6: one roll for a section type in a song)', () => {
  it('reads the eleven draws of the type s own stream, in the spec s order', () => {
    for (const key of Array.from({ length: 60 }, (_, i) => `roll-probe:${i}`)) {
      for (const place of [0, 1, 2, 4]) {
        for (const type of TYPES) expect(typeRollOf(key, place, type), `${key} ${place} ${type}`).toEqual(expectedRoll(key, place, type));
      }
    }
  });

  it('draws each join rating as a whole number inside its bracket, every value of it somewhere', () => {
    const seen = [new Set<number>(), new Set<number>(), new Set<number>()];
    for (let i = 0; i < 2000; i += 1) {
      const { joins } = typeRollOf(`join-probe:${i}`, 1, 'chorus');
      joins.forEach((join, k) => seen[k].add(join));
    }
    const ranges = [
      [34, 50],
      [51, 66],
      [67, 75],
    ];
    ranges.forEach(([min, max], k) =>
      expect([...seen[k]].sort((a, b) => a - b), `join ${k}`).toEqual(Array.from({ length: max - min + 1 }, (_, i) => min + i)),
    );
  });

  it('gives the group in front the largest weight, every weight from 1 to 2, and a take from a half to 1', () => {
    for (let i = 0; i < 500; i += 1) {
      const roll = typeRollOf(`weight-probe:${i}`, 2, 'verse');
      for (const weight of [roll.front, ...roll.behind]) {
        expect(weight).toBeGreaterThanOrEqual(1);
        expect(weight).toBeLessThanOrEqual(GROUP_WEIGHT_MAX);
        expect(weight).toBeLessThanOrEqual(roll.front);
      }
      expect(roll.behind).toHaveLength(3);
      expect(roll.take).toBeGreaterThanOrEqual(TAKE_MIN);
      expect(roll.take).toBeLessThanOrEqual(1);
      expect([...roll.order].sort()).toEqual([0, 1, 2]);
    }
  });

  it('differs between places and between types of one song', () => {
    const keys = Array.from({ length: 50 }, (_, i) => `place-probe:${i}`);
    const same = (a: TypeRoll, b: TypeRoll) => JSON.stringify(a) === JSON.stringify(b);
    expect(keys.filter((k) => same(typeRollOf(k, 1, 'chorus'), typeRollOf(k, 2, 'chorus')))).toEqual([]);
    expect(keys.filter((k) => same(typeRollOf(k, 0, 'chorus'), typeRollOf(k, 1, 'chorus')))).toEqual([]);
    expect(keys.filter((k) => same(typeRollOf(k, 1, 'chorus'), typeRollOf(k, 1, 'verse')))).toEqual([]);
  });

  it('is memoised and frozen: the same roll whichever is asked first, and no caller can write into it', () => {
    const roll = typeRollOf('memo-probe', 3, 'bridge');
    expect(typeRollOf('memo-probe', 3, 'bridge')).toBe(roll);
    expect(Object.isFrozen(roll)).toBe(true);
  });
});

describe('layGroups (§1.5): a section s groups and their spells', () => {
  it('lays the spec s chorus: the group in front and the first behind for all 32 bars, the second from bar 15, no third', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    expect(roll.joins).toEqual([41, 58, 70]);
    const laid = layGroups(chorus());
    expect(laid.take).toBe(roll.take);
    expect(laid.groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 131, weight: roll.front },
      { ids: behindOf(roll, 0), from: 100, to: 131, weight: roll.behind[0] },
      { ids: behindOf(roll, 1), from: 114, to: 131, weight: roll.behind[1] },
    ]);
  });

  it('plays one spell through a dip: a group out on both sides of it is out under it too', () => {
    // 60 bars, 70 down to 20 and back to 70: every group behind is wanted on the first and last bars.
    const laid = layGroups(chorus({ bars: 60, map: [70, 20, 70] }));
    expect(laid.groups).toHaveLength(4);
    for (const group of laid.groups) expect([group.from, group.to]).toEqual([100, 159]);
    expect(ratingAt({ start: 100, bars: 60, map: [70, 20, 70] }, 130)).toBeLessThan(41);
  });

  it('starts a spell on the section s first bar when it would start inside the lead (9 bars in), not 10 bars in', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    // 41 bars rising one rating a bar: [32, 72] reaches 41 on bar offset 9, [31, 71] on offset 10.
    const inside = layGroups(chorus({ bars: 41, map: [32, 72] })).groups.map(spellOf);
    const outside = layGroups(chorus({ bars: 41, map: [31, 71] })).groups.map(spellOf);
    expect(inside[1]).toEqual({ ids: behindOf(roll, 0), from: 100, to: 140, weight: roll.behind[0] });
    expect(outside[1]).toEqual({ ids: behindOf(roll, 0), from: 110, to: 140, weight: roll.behind[0] });
  });

  it('ends a spell on the section s last bar when it would end inside the lead (9 bars short), not 10 bars short', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    // 41 bars falling one rating a bar: [72, 32] is last at 41 on offset 31, [71, 31] on offset 30.
    const inside = layGroups(chorus({ bars: 41, map: [72, 32] })).groups.map(spellOf);
    const outside = layGroups(chorus({ bars: 41, map: [71, 31] })).groups.map(spellOf);
    expect(inside[1]).toEqual({ ids: behindOf(roll, 0), from: 100, to: 140, weight: roll.behind[0] });
    expect(outside[1]).toEqual({ ids: behindOf(roll, 0), from: 100, to: 130, weight: roll.behind[0] });
  });

  it('keeps a spell with an edge partway at the least, 15 bars, and drops one at 14', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    // The second behind joins at 58: on offset 26 of [32, 72] (15 bars to the end), on 27 of [31, 71] (14).
    expect(layGroups(chorus({ bars: 41, map: [32, 72] })).groups.map(spellOf)[2]).toEqual({
      ids: behindOf(roll, 1),
      from: 126,
      to: 140,
      weight: roll.behind[1],
    });
    expect(layGroups(chorus({ bars: 41, map: [31, 71] })).groups).toHaveLength(2);
    // And leaving: [72, 32] holds 58 to offset 14 (15 bars), [71, 31] to offset 13 (14).
    expect(layGroups(chorus({ bars: 41, map: [72, 32] })).groups.map(spellOf)[2]).toMatchObject({ from: 100, to: 114 });
    expect(layGroups(chorus({ bars: 41, map: [71, 31] })).groups).toHaveLength(2);
  });

  it('keeps a spell that covers the section, however short the section', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    const short = layGroups(chorus({ bars: 4, map: [90, 90] }));
    expect(short.groups.map((g) => [g.from, g.to])).toEqual([
      [100, 103],
      [100, 103],
      [100, 103],
      [100, 103],
    ]);
    // 8 bars from 38 up one a bar: the first behind is wanted from offset 3, inside the lead, so it covers all 8.
    expect(layGroups(chorus({ bars: 8, map: [38, 45] })).groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 107, weight: roll.front },
      { ids: behindOf(roll, 0), from: 100, to: 107, weight: roll.behind[0] },
    ]);
  });

  it('lays nothing for a group behind that is never wanted', () => {
    expect(layGroups(chorus({ map: [20, 30] })).groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 131, weight: typeRollOf(SPEC_KEY, 1, 'chorus').front },
    ]);
  });

  it('never lays a fourth group in a song of three, and keeps each group behind on its draws by the order', () => {
    const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
    // Two groups behind, A and B: the order's first to come out of the two joins at 41 and takes the first weight.
    const twoBehind = roll.order.filter((i) => i < 2).map((i) => [A, B][i]);
    const laid = layGroups(chorus({ map: [100, 100], groups: [F, A, B] }));
    expect(laid.groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 131, weight: roll.front },
      { ids: twoBehind[0], from: 100, to: 131, weight: roll.behind[0] },
      { ids: twoBehind[1], from: 100, to: 131, weight: roll.behind[1] },
    ]);
    expect(layGroups(chorus({ map: [100, 100], groups: [F] })).groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 131, weight: roll.front },
    ]);
  });

  it('lays nobody with no groups, and still hands back the take', () => {
    expect(layGroups(chorus({ groups: [] }))).toEqual({ groups: [], take: typeRollOf(SPEC_KEY, 1, 'chorus').take });
  });

  it('gives two sections of one type in a song the same order, joins, weights and take, wherever they sit', () => {
    const first = layGroups(chorus());
    const later = layGroups(chorus({ start: 300 }));
    expect(later.take).toBe(first.take);
    expect(later.groups.map(spellOf)).toEqual(first.groups.map((g) => ({ ...spellOf(g), from: g.from + 200, to: g.to + 200 })));
    // Another map, the same weight for each group, and the same order of coming out.
    const fuller = layGroups(chorus({ start: 300, bars: 40, map: [80, 90] }));
    const weightOf = (laid: { groups: LaidGroup[] }) => new Map(laid.groups.map((g) => [g.ids.join(), g.weight]));
    for (const [ids, weight] of weightOf(first)) expect(weightOf(fuller).get(ids)).toBe(weight);
    expect(fuller.groups.slice(0, first.groups.length).map((g) => g.ids)).toEqual(first.groups.map((g) => g.ids));
  });

  it('copies each group s robots: changing the input s lists leaves the laid groups as laid', () => {
    const groups = [[...F], [...A], [...B], [...C]];
    const laid = layGroups(chorus({ groups, map: [100, 100] }));
    groups.forEach((g) => g.push('late'));
    for (const group of laid.groups) expect(group.ids).not.toContain('late');
  });

  it('holds its rules over many keys, types, tempos and maps: the group in front, the edges, the least, the nesting', () => {
    const rand = alea('lay-sweep');
    const broken: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      for (const type of TYPES) {
        for (const bpm of [25, 60, 100, 160]) {
          const bars = 1 + Math.floor(rand() * 80);
          const map = Array.from({ length: rand() < 0.5 ? 2 : 3 }, () => Math.round(rand() * 100));
          const input = chorus({ worldKey: `lay-probe:${i}`, place: i % 4, type, bpm, bars, map, start: 7 });
          const { groups } = layGroups(input);
          const roll = typeRollOf(input.worldKey, input.place, type);
          const last = 7 + bars - 1;
          const lead = barsFor(SPELL_EDGE_SECONDS, bpm);
          const least = barsFor(SPELL_MIN_SECONDS, bpm);
          const where = `${input.worldKey} ${type} ${bpm} BPM ${bars} bars [${map}]`;
          const [front, ...behind] = groups;
          if (front.ids.join() !== F.join()) broken.push(`${where}: front is not the section s own`);
          if (front.from !== 7 || front.to !== last) broken.push(`${where}: front does not span`);
          if (front.weight !== roll.front) broken.push(`${where}: front weight`);
          behind.forEach((group, k) => {
            const rating = (m: number) => ratingAt(input, m)!;
            if (group.ids.join() !== behindOf(roll, k).join()) broken.push(`${where}: group ${k} out of order`);
            if (group.weight !== roll.behind[k]) broken.push(`${where}: group ${k} weight`);
            if (group.weight > 2 * Math.min(...groups.map((g) => g.weight))) broken.push(`${where}: over double`);
            if (group.from < 7 || group.to > last || group.from > group.to) broken.push(`${where}: group ${k} outside`);
            const partway = group.from > 7 || group.to < last;
            if (partway && group.to - group.from + 1 < least) broken.push(`${where}: group ${k} under the least`);
            if (group.from > 7 && group.from - 7 < lead) broken.push(`${where}: group ${k} starts inside the lead`);
            if (group.to < last && last - group.to < lead) broken.push(`${where}: group ${k} ends inside the lead`);
            if (group.from > 7 && rating(group.from) < roll.joins[k]) broken.push(`${where}: group ${k} starts unwanted`);
            if (group.to < last && rating(group.to) < roll.joins[k]) broken.push(`${where}: group ${k} ends unwanted`);
            if (group.from > 7 && rating(group.from - 1) >= roll.joins[k]) broken.push(`${where}: group ${k} starts late`);
            if (group.to < last && rating(group.to + 1) >= roll.joins[k]) broken.push(`${where}: group ${k} ends early`);
            const earlier = groups[k];
            if (k > 0 && (group.from < earlier.from || group.to > earlier.to)) broken.push(`${where}: group ${k} not nested`);
          });
        }
      }
    }
    expect(broken).toEqual([]);
  });
});

describe('layGroups with held (CHORD_GRAMMAR Task 40b): the group before plays on where nobody would', () => {
  const roll = typeRollOf(SPEC_KEY, 1, 'chorus');
  /** The least spell at the spec chorus s 100 BPM: 15 bars. The lead is 10. */
  const least = barsFor(SPELL_MIN_SECONDS, 100);
  const spans = (laid: { groups: LaidGroup[] }) => laid.groups.map((g) => [g.ids, g.from, g.to]);

  it('keeps the first held group out from the first bar for the least spell, where no held group is out on it', () => {
    // [20, 30]: no group behind is wanted, so the chorus would have its own group out alone.
    expect(spans(layGroups(chorus({ map: [20, 30] })))).toEqual([[F, 100, 131]]);
    const laid = layGroups(chorus({ map: [20, 30], held: [C] }));
    expect(laid.groups.map(spellOf)).toEqual([
      { ids: F, from: 100, to: 131, weight: roll.front },
      { ids: C, from: 100, to: 100 + least - 1, weight: roll.behind[roll.order.indexOf(2)] },
    ]);
    expect(least).toBe(15);
    expect(laid.groups[1].fadeBars).toBeUndefined();
    expect(laid.take).toBe(roll.take);
  });

  it('passes over a held group that is not one of its groups behind, and keeps the next out', () => {
    expect(spans(layGroups(chorus({ map: [20, 30], held: [['gone'], B] })))).toEqual([
      [F, 100, 131],
      [B, 100, 114],
    ]);
    // The first held: the section before's group in front, not a group behind it.
    expect(spans(layGroups(chorus({ map: [20, 30], held: [C, B] })))).toEqual([
      [F, 100, 131],
      [C, 100, 114],
    ]);
  });

  it('lays what it laid before where a held group is out on its first bar anyway, and where held is empty', () => {
    const plain = layGroups(chorus());
    // The spec chorus has the first group behind out from its first bar, and the last behind (70) dropped.
    expect(spans(plain)).toEqual([
      [F, 100, 131],
      [behindOf(roll, 0), 100, 131],
      [behindOf(roll, 1), 114, 131],
    ]);
    expect(layGroups(chorus({ held: [behindOf(roll, 2), behindOf(roll, 0)] }))).toEqual(plain);
    expect(layGroups(chorus({ held: [] }))).toEqual(plain);
    // Held alone, the second behind (out from bar 114) is out on no first bar: it plays on, from the first bar.
    expect(spans(layGroups(chorus({ held: [behindOf(roll, 1)] })))).toEqual([
      [F, 100, 131],
      [behindOf(roll, 0), 100, 131],
      [behindOf(roll, 1), 100, 131],
    ]);
    // Its own group held: the same robots go on playing in front.
    const quiet = layGroups(chorus({ map: [20, 30] }));
    expect(layGroups(chorus({ map: [20, 30], held: [F, C] }))).toEqual(quiet);
    expect(layGroups(chorus({ map: [20, 30], held: [] }))).toEqual(quiet);
  });

  it('keeps a held group its rating wants later out from the first bar to its wanted end, through the dip', () => {
    // 60 bars, 20 up to 90 and back to 20: the last group behind (70) is wanted around the peak alone, partway.
    const input = chorus({ bars: 60, map: [20, 90, 20] });
    const third = behindOf(roll, 2);
    const plain = layGroups(input).groups.find((g) => g.ids.join() === third.join())!;
    expect(plain.from).toBeGreaterThan(100);
    expect(plain.to).toBeLessThan(159);
    const held = layGroups({ ...input, held: [third] }).groups.find((g) => g.ids.join() === third.join())!;
    expect([held.from, held.to]).toEqual([100, plain.to]);
    expect(held.fadeBars).toBeUndefined();
  });

  it('covers a section shorter than the least spell, and one it would leave inside the lead of its last bar', () => {
    // 8 bars, under the least. 20 bars: the least would end on bar 114, 5 short of the last, inside the lead.
    expect(spans(layGroups(chorus({ bars: 8, map: [20, 20], held: [C] })))).toEqual([
      [F, 100, 107],
      [C, 100, 107],
    ]);
    expect(spans(layGroups(chorus({ bars: 20, map: [20, 20], held: [C] })))).toEqual([
      [F, 100, 119],
      [C, 100, 119],
    ]);
    // 25 bars: it would end 10 short of the last, outside the lead, so it leaves partway after the least.
    expect(spans(layGroups(chorus({ bars: 25, map: [20, 20], held: [C] })))).toEqual([
      [F, 100, 124],
      [C, 100, 114],
    ]);
  });

  it('never fades in the group that plays on, whatever its fade roll', () => {
    let rolledToFade = 0;
    for (let i = 0; i < 200; i += 1) {
      const input = chorus({ worldKey: `held-fade:${i}`, bars: 60, map: [20, 20], held: [C] });
      const kept = layGroups(input).groups.find((g) => g.ids.join() === C.join());
      expect(kept?.from, input.worldKey).toBe(100);
      expect(kept?.fadeBars, input.worldKey).toBeUndefined();
      const k = typeRollOf(input.worldKey, 1, 'chorus').order.indexOf(2);
      if (sectionDraws(input.worldKey, 1, 3)[3 + k] < JOIN_FADE_ODDS) rolledToFade += 1;
    }
    // Not vacuous: about half of them rolled to fade in.
    expect(rolledToFade).toBeGreaterThan(50);
  });
});

// ========================================
// A SPELL'S TWO ROLLS: OWN MELODIES AND THE FADE IN (§1.8, §1.10)
// ========================================

/** The odds a group behind plays its members' own melodies at a rating, from the spec's words (§1.8): 0.1 at the floor
 *  of the bracket the rating is in, 0.9 at its top, straight between. The brackets: 0-33, 34-50, 51-66, 67-75, 76-100. */
function ownOddsAt(rating: number): number {
  const brackets = [
    [0, 33],
    [34, 50],
    [51, 66],
    [67, 75],
    [76, 100],
  ];
  const [floor, top] = brackets.find(([lo, hi]) => rating >= lo && rating <= hi)!;
  return 0.1 + (0.8 * (rating - floor)) / (top - floor);
}

/** A fade's bars from the spec's words (§1.10): 8 seconds at the tempo to the nearest bar, at least one, at most half
 *  the spell. */
const expectedFade = (bpm: number, spellBars: number) => Math.max(1, Math.min(Math.round((8 * bpm) / 240), Math.floor(spellBars / 2)));

describe('a spell s two rolls (§1.8, §1.10)', () => {
  it('holds the first cuts: own odds 0.1 to 0.9 across a bracket, a fade 1 in 2 over 8 seconds', () => {
    expect([OWN_ODDS_MIN, OWN_ODDS_MAX, JOIN_FADE_ODDS, JOIN_FADE_SECONDS]).toEqual([0.1, 0.9, 0.5, 8]);
  });

  it('rolls each group behind from its section s own stream, read at the rating on its spell s first bar', () => {
    const rand = alea('roll-sweep');
    const wrong: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      for (const bpm of [25, 60, 100, 160]) {
        for (const groups of [[F, A, B, C], [F, A, B], [F, C]]) {
          const bars = 1 + Math.floor(rand() * 80);
          const map = Array.from({ length: rand() < 0.5 ? 2 : 3 }, () => Math.round(rand() * 100));
          const input = chorus({ worldKey: `roll-probe:${i}`, place: i % 3, index: i % 5, type: TYPES[i % 4], bpm, bars, map, groups });
          const draws = sectionDraws(input.worldKey, input.place, input.index);
          const laid = layGroups(input).groups;
          const where = `${input.worldKey} ${input.index} ${bpm} BPM ${bars} bars [${map}] ${groups.length} groups`;
          if ('own' in laid[0] || 'fadeBars' in laid[0]) wrong.push(`${where}: the group in front rolled`);
          laid.slice(1).forEach((group, k) => {
            const own = draws[6 + k] < ownOddsAt(ratingAt(input, group.from)!);
            if (('own' in group) !== own || (own && group.own !== true)) wrong.push(`${where}: group ${k} own ${group.own}`);
            const fades = group.from > input.start && draws[3 + k] < 0.5;
            const fade = fades ? expectedFade(bpm, group.to - group.from + 1) : undefined;
            if (group.fadeBars !== fade || ('fadeBars' in group) !== fades) wrong.push(`${where}: group ${k} fade ${group.fadeBars}`);
          });
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    // [flat rating, the place in its bracket, the odds there]
    [50, 'the top of 34 to 50', 0.9],
    [51, 'the floor of 51 to 66', 0.1],
    [66, 'the top of 51 to 66', 0.9],
    [76, 'the floor of 76 to 100', 0.1],
    [100, 'the top of 76 to 100', 0.9],
  ])('puts a group out at %s, %s, on its own melodies about %s of the time', (rating, _where, odds) => {
    let spells = 0;
    let own = 0;
    for (let i = 0; i < 1500; i += 1) {
      for (const group of layGroups(chorus({ worldKey: `own-probe:${i}`, bars: 40, map: [rating, rating] })).groups.slice(1)) {
        spells += 1;
        if (group.own) own += 1;
      }
    }
    expect(spells).toBeGreaterThan(1400);
    expect(Math.abs(own / spells - odds)).toBeLessThan(0.03);
  });

  it('fades about half of the joins partway in, and never one out from the first bar', () => {
    let partway = 0;
    let faded = 0;
    for (let i = 0; i < 1500; i += 1) {
      // 60 bars at 100 BPM rising 20 to 90: every group behind joins partway.
      for (const group of layGroups(chorus({ worldKey: `fade-probe:${i}`, bars: 60, map: [20, 90] })).groups.slice(1)) {
        expect(group.from).toBeGreaterThan(100);
        partway += 1;
        if (group.fadeBars) faded += 1;
      }
      for (const group of layGroups(chorus({ worldKey: `fade-probe:${i}`, bars: 60, map: [90, 90] })).groups) {
        expect(group).not.toHaveProperty('fadeBars');
      }
    }
    expect(partway).toBeGreaterThan(2000);
    expect(Math.abs(faded / partway - 0.5)).toBeLessThan(0.04);
  });

  it('fades over 3 bars at 100 BPM and 1 bar at 20 BPM', () => {
    const fadesAt = (bpm: number, bars: number) =>
      Array.from({ length: 200 }, (_, i) => layGroups(chorus({ worldKey: `fade-bars:${i}`, bpm, bars, map: [20, 90] })))
        .flatMap((laid) => laid.groups)
        .flatMap((group) => (group.fadeBars ? [group.fadeBars] : []));
    expect(new Set(fadesAt(100, 60))).toEqual(new Set([3]));
    expect(new Set(fadesAt(20, 20))).toEqual(new Set([1]));
  });

  it('counts a fade in bars: 8 seconds to the nearest bar, at least one, never over half the spell', () => {
    expect(fadeBarsFor(100, 18)).toBe(3);
    expect(fadeBarsFor(20, 18)).toBe(1);
    expect(fadeBarsFor(5, 18)).toBe(1);
    expect(fadeBarsFor(200, 40)).toBe(7);
    expect(fadeBarsFor(200, 10)).toBe(5);
    expect(fadeBarsFor(200, 9)).toBe(4);
    expect(fadeBarsFor(100, 2)).toBe(1);
    for (let bpm = 20; bpm <= 200; bpm += 1) {
      for (let spell = 2; spell <= 40; spell += 1) expect(fadeBarsFor(bpm, spell), `${bpm} ${spell}`).toBe(expectedFade(bpm, spell));
    }
  });

  it('leaves own and fadeBars out, not false or 0, where they do not apply', () => {
    for (let i = 0; i < 200; i += 1) {
      for (const group of layGroups(chorus({ worldKey: `absent-probe:${i}`, bars: 60, map: [20, 90] })).groups) {
        if ('own' in group) expect(group.own).toBe(true);
        if ('fadeBars' in group) expect(group.fadeBars).toBeGreaterThan(0);
      }
    }
  });

  it('takes a group s two rolls from the same draws whichever groups the song has', () => {
    for (let i = 0; i < 200; i += 1) {
      const four = layGroups(chorus({ worldKey: `count-probe:${i}`, bars: 40, map: [70, 70] })).groups;
      const three = layGroups(chorus({ worldKey: `count-probe:${i}`, bars: 40, map: [70, 70], groups: [F, B, C] })).groups;
      // At 70 the first two to come out are wanted for the whole section, in a song of three groups or four.
      expect(three).toHaveLength(3);
      expect(three.slice(1).map((g) => g.own)).toEqual(four.slice(1, 3).map((g) => g.own));
    }
  });

  it('gives each section its own rolls: two choruses of a song differ somewhere', () => {
    const differ = Array.from({ length: 100 }, (_, i) => `section-probe:${i}`).filter((key) => {
      const at = (index: number) => layGroups(chorus({ worldKey: key, index, bars: 60, map: [20, 90] })).groups;
      return JSON.stringify(at(1)) !== JSON.stringify(at(3));
    });
    expect(differ.length).toBeGreaterThan(50);
  });
});

// ========================================
// WHO IS OUT ON A BAR, AND A BORROWER'S GROUPS (§1.5, A8)
// ========================================

/** The spec's chorus as laid (§1.5, §1.6): 32 bars from measure 100, the group in front and the first behind for all
 *  of it, the second behind joining on bar 15 (measure 114), weights 1.9, 1.2 and 1.6, a take of 0.8. */
const SPEC_CHORUS = {
  start: 100,
  bars: 32,
  map: [44, 60, 70],
  take: 0.8,
  groups: [
    { ids: ['f1', 'f2'], from: 100, to: 131, weight: 1.9 },
    { ids: ['a1'], from: 100, to: 131, weight: 1.2 },
    { ids: ['b1', 'b2'], from: 114, to: 131, weight: 1.6 },
  ] as LaidGroup[],
};

/** A section with every kind of group: in front; behind on its own melodies; one that left on bar 18 (measure 117);
 *  and one fading in over 3 bars from bar 21 (measure 120). */
const MIXED = {
  start: 100,
  bars: 32,
  groups: [
    { ids: ['f1', 'f2'], from: 100, to: 131, weight: 1.9 },
    { ids: ['a1'], from: 100, to: 131, weight: 1.2, own: true },
    { ids: ['c1', 'c2'], from: 100, to: 117, weight: 1.4 },
    { ids: ['b1', 'b2'], from: 120, to: 131, weight: 1.6, fadeBars: 3 },
  ] as LaidGroup[],
};

/** A section that throws on reading anything but its groups, its start and its bars. */
function watched<T extends object>(section: T): T {
  return new Proxy(section, {
    get(target, prop) {
      if (prop !== 'groups' && prop !== 'singers' && prop !== 'start' && prop !== 'bars') throw new Error(`read ${String(prop)}`);
      return target[prop as keyof T];
    },
  });
}

describe('groupsOutOn and outOn (§1.5): who is out on a bar', () => {
  it('has two groups out on the spec s chorus on bar 14 and three on bar 15', () => {
    expect(groupsOutOn(SPEC_CHORUS, 113)).toEqual(SPEC_CHORUS.groups.slice(0, 2));
    expect(groupsOutOn(SPEC_CHORUS, 114)).toEqual(SPEC_CHORUS.groups);
    expect(outOn(SPEC_CHORUS, 113)).toEqual(['f1', 'f2', 'a1']);
    expect(outOn(SPEC_CHORUS, 114)).toEqual(['f1', 'f2', 'a1', 'b1', 'b2']);
  });

  it('counts a spell s first and last bars in it, and the bars either side out of it', () => {
    expect(outOn(MIXED, 117)).toContain('c1');
    expect(outOn(MIXED, 118)).not.toContain('c1');
    expect(outOn(MIXED, 119)).not.toContain('b1');
    expect(outOn(MIXED, 120)).toContain('b1');
  });

  it('puts the group in front out on every bar of its section, first in every answer', () => {
    for (let measure = 100; measure <= 131; measure += 1) {
      expect(groupsOutOn(MIXED, measure)[0], `${measure}`).toBe(MIXED.groups[0]);
      expect(outOn(MIXED, measure).slice(0, 2), `${measure}`).toEqual(['f1', 'f2']);
    }
  });

  it('has nobody out outside the section, nor in a gap', () => {
    expect(outOn(MIXED, 99)).toEqual([]);
    expect(outOn(MIXED, 132)).toEqual([]);
    expect(groupsOutOn({ groups: [] }, 100)).toEqual([]);
    expect(outOn({ groups: [] }, 100)).toEqual([]);
  });

  it('lists a robot once, even in two groups', () => {
    const doubled = { groups: [{ ids: ['x', 'y'], from: 0, to: 9, weight: 2 }, { ids: ['y', 'z'], from: 0, to: 9, weight: 1 }] };
    expect(outOn(doubled, 4)).toEqual(['x', 'y', 'z']);
  });

  it('reads nothing of a section but its groups and singers (THE_SINGER Task 35)', () => {
    expect(groupsOutOn(watched(MIXED), 121)).toEqual(groupsOutOn(MIXED, 121));
    expect(outOn(watched(MIXED), 121)).toEqual(outOn(MIXED, 121));
  });
});

describe('outOn with the singers (THE_SINGER Task 35): the singers out on a bar after the groups', () => {
  const sung = {
    groups: [{ ids: ['f1', 'f2'], from: 0, to: 9, weight: 1 }],
    singers: [
      { id: 'm', cast: 'main' as const, from: 0, to: 9 },
      { id: 'c', cast: 'chorus' as const, from: 2, to: 5 },
    ],
  };

  it('counts the singers out on the bar after the groups, the main singer first', () => {
    expect(outOn(sung, 3)).toEqual(['f1', 'f2', 'm', 'c']);
  });

  it('leaves out a singer whose spell has not begun or has ended', () => {
    expect(outOn(sung, 1)).toEqual(['f1', 'f2', 'm']);
    expect(outOn(sung, 6)).toEqual(['f1', 'f2', 'm']);
  });

  it('lists a robot once when it is a singer and in a group', () => {
    const both = { groups: [{ ids: ['f1'], from: 0, to: 9, weight: 1 }], singers: [{ id: 'f1', cast: 'main' as const, from: 0, to: 9 }] };
    expect(outOn(both, 4)).toEqual(['f1']);
  });

  it('keeps frontIds to the group in front, whatever the singers', () => {
    expect(frontIds(sung)).toEqual(['f1', 'f2']);
  });
});

describe('borrowGroups (§1.5, A8): a small section or an outro keeps out whoever is out beside it', () => {
  it('gives a before borrower of the spec s chorus the three groups of its bar 32, for the borrower s whole length', () => {
    expect(borrowGroups(SPEC_CHORUS, 'before', 132, 4)).toEqual([
      { ids: ['f1', 'f2'], from: 132, to: 135, weight: 1.9 },
      { ids: ['a1'], from: 132, to: 135, weight: 1.2 },
      { ids: ['b1', 'b2'], from: 132, to: 135, weight: 1.6 },
    ]);
  });

  it('gives a next borrower of the spec s chorus the two groups of its bar 1', () => {
    expect(borrowGroups(SPEC_CHORUS, 'next', 96, 4)).toEqual([
      { ids: ['f1', 'f2'], from: 96, to: 99, weight: 1.9 },
      { ids: ['a1'], from: 96, to: 99, weight: 1.2 },
    ]);
  });

  it('borrows no group that left partway, keeps own, and takes a fading group in at full', () => {
    expect(borrowGroups(MIXED, 'before', 132, 2)).toEqual([
      { ids: ['f1', 'f2'], from: 132, to: 133, weight: 1.9 },
      { ids: ['a1'], from: 132, to: 133, weight: 1.2, own: true },
      { ids: ['b1', 'b2'], from: 132, to: 133, weight: 1.6 },
    ]);
    expect(borrowGroups(MIXED, 'next', 90, 10)).toEqual([
      { ids: ['f1', 'f2'], from: 90, to: 99, weight: 1.9 },
      { ids: ['a1'], from: 90, to: 99, weight: 1.2, own: true },
      { ids: ['c1', 'c2'], from: 90, to: 99, weight: 1.4 },
    ]);
  });

  it('spans the borrower with every group, its neighbour s group in front first', () => {
    for (const [borrows, start, bars] of [
      ['before', 132, 1],
      ['before', 132, 9],
      ['next', 95, 5],
    ] as const) {
      const groups = borrowGroups(MIXED, borrows, start, bars);
      expect(groups[0].ids).toEqual(MIXED.groups[0].ids);
      for (const group of groups) expect([group.from, group.to]).toEqual([start, start + bars - 1]);
    }
  });

  it('borrows nobody from a gap', () => {
    expect(borrowGroups({ start: 200, bars: 6, groups: [] }, 'before', 206, 2)).toEqual([]);
  });

  it('copies each group s robots, and reads nothing of the neighbour but its groups, start and bars', () => {
    const borrowed = borrowGroups(watched(MIXED), 'before', 132, 2);
    expect(borrowed).toEqual(borrowGroups(MIXED, 'before', 132, 2));
    borrowed[0].ids.push('late');
    expect(MIXED.groups[0].ids).toEqual(['f1', 'f2']);
  });
});

// ========================================
// THE ENDING CHORUS'S GROUPS (docs/specs/THE_CATALOGUE.md §1.10 to §1.12)
// ========================================

/** A section before an ending, 24 bars from 100, with `count` groups out on its last bar (the first in front), each
 *  with its own weight and the second on its own melodies. */
function beforeWith(count: number) {
  const groups: LaidGroup[] = Array.from({ length: count }, (_, k) => ({
    ids: [`g${k}a`, `g${k}b`],
    from: 100,
    to: 123,
    weight: 1 + k / 10,
    ...(k === 1 ? { own: true as const } : {}),
  }));
  return { start: 100, bars: 24, groups };
}

/** The chord each group plays through in an ending laid on 124 at `hold`: its last bar's chord, counted from 1. */
const throughChord = (groups: readonly LaidGroup[], hold: number) => groups.map((g) => (g.to - 124 + 1) / hold);

describe('endingGroups (THE_CATALOGUE §1.10 to §1.12): who an ending chorus has out', () => {
  // §1.11's table: the chord each group plays through on a 16-chord ending, in the order laid (the group in front first).
  it.each([
    [4, [16, 12, 8, 4]],
    [3, [16, 11, 5]],
    [2, [16, 8]],
    [1, [16]],
  ])('thinning a 16-chord ending with %i group(s) out, at holds 1, 2 and 4: through chords %j', (count, chords) => {
    for (const hold of [1, 2, 4]) {
      const groups = endingGroups(beforeWith(count), 'thin', 124, 16 * hold, hold);
      expect(throughChord(groups, hold), `hold ${hold}`).toEqual(chords);
    }
  });

  it('thinning: the group in front has the whole section, each behind ends on a chord s last bar, the last laid first', () => {
    for (const count of [1, 2, 3, 4]) {
      for (const hold of [1, 2, 4]) {
        for (const chords of [2, 3, 8, 10, 16]) {
          const bars = chords * hold;
          const groups = endingGroups(beforeWith(count), 'thin', 124, bars, hold);
          const where = `${count} groups, hold ${hold}, ${chords} chords`;
          expect(groups.map((g) => g.ids[0]), where).toEqual(beforeWith(count).groups.map((g) => g.ids[0]));
          expect([groups[0].from, groups[0].to], where).toEqual([124, 124 + bars - 1]);
          for (const group of groups) {
            expect(group.from, where).toBe(124);
            expect((group.to - 124 + 1) % hold, where).toBe(0);
            expect(group.to, where).toBeGreaterThanOrEqual(124 + hold - 1);
          }
          const tos = groups.map((g) => g.to);
          expect(tos, where).toEqual([...tos].sort((a, b) => b - a));
        }
      }
    }
  });

  it('fading: every group has the whole section', () => {
    for (const count of [1, 2, 3, 4]) {
      const groups = endingGroups(beforeWith(count), 'fade', 124, 24, 2);
      expect(groups.map((g) => [g.from, g.to])).toEqual(Array.from({ length: count }, () => [124, 147]));
    }
  });

  it('keeps each group s order, weight and own, and fades none in', () => {
    for (const kind of ['thin', 'fade'] as const) {
      const groups = endingGroups(MIXED, kind, 132, 16, 1);
      expect(groups.map((g) => [g.ids, g.weight, g.own ?? false]), kind).toEqual([
        [['f1', 'f2'], 1.9, false],
        [['a1'], 1.2, true],
        [['b1', 'b2'], 1.6, false],
      ]);
      for (const group of groups) expect(group.fadeBars, kind).toBeUndefined();
    }
  });

  it('leaves out a group that left the section before partway, and has nobody after a gap', () => {
    // MIXED's c1, c2 left on measure 117; its b1, b2 faded in and are out on its last bar.
    expect(endingGroups(MIXED, 'thin', 132, 16, 1).flatMap((g) => g.ids)).not.toContain('c1');
    expect(endingGroups({ start: 200, bars: 6, groups: [] }, 'fade', 206, 12, 1)).toEqual([]);
  });

  it('partsAt on a thinning ending: no group s fullness rises while the same groups are out, and the front ends on the map s end', () => {
    // A 16-chord ending at a hold of 2 from 124, its map from 60 down to 10 (THE_CATALOGUE §1.11), four groups out.
    const ending = { start: 124, bars: 32, map: [60, 10], take: 0.8, groups: endingGroups(beforeWith(4), 'thin', 124, 32, 2) };
    const ids = ending.groups.map((g) => g.ids[0]);
    const outIds = (m: number) => outOn(ending, m).join();
    for (let m = ending.start + 1; m < ending.start + ending.bars; m += 1) {
      if (outIds(m) !== outIds(m - 1)) continue;
      const [was, now] = [partsAt(ending, m - 1), partsAt(ending, m)];
      for (const id of outOn(ending, m)) expect(now.get(id)!.fullness, `${id} m${m}`).toBeLessThanOrEqual(was.get(id)!.fullness);
    }
    // Alone on the last bar, the group in front plays the rating there: the map's end.
    const last = ending.start + ending.bars - 1;
    expect(outOn(ending, last)).toEqual(ending.groups[0].ids);
    expect(partsAt(ending, last).get(ids[0])!.fullness).toBeCloseTo(ratingAt(ending, last)!, 6);
    expect(ratingAt(ending, last)!).toBeCloseTo(10, 0);
  });

  it('partsAt on a thinning ending: a group that has left reads the fullness of its spell s last bar, behind, with no fade', () => {
    const ending = { start: 124, bars: 32, map: [60, 10], take: 0.8, groups: endingGroups(beforeWith(4), 'thin', 124, 32, 2) };
    // Group 3, laid last, plays through chord 4: bars 124 to 131.
    const left = ending.groups[3];
    expect([left.from, left.to]).toEqual([124, 131]);
    const onItsLast = partsAt(ending, 131).get(left.ids[0])!;
    for (const m of [132, 140, 155]) expect(partsAt(ending, m).get(left.ids[0]), `m${m}`).toEqual({ ...onItsLast, fade: [1, 1] });
    expect(onItsLast.behind).toBe(true);
  });

  it('copies each group s robots, and reads nothing of the section before but its groups, start and bars', () => {
    const groups = endingGroups(watched(MIXED), 'thin', 132, 16, 1);
    expect(groups).toEqual(endingGroups(MIXED, 'thin', 132, 16, 1));
    groups[0].ids.push('late');
    expect(MIXED.groups[0].ids).toEqual(['f1', 'f2']);
  });
});

// ========================================
// THE SONG'S SHARE ON A BAR (docs/specs/THE_CATALOGUE.md §1.12)
// ========================================

/** A laid section from `start` for `bars`, with one group out for all of it unless it is a break. */
function laidAt(start: number, bars: number, extra: Partial<LaidSection> = {}): LaidSection {
  const groups: LaidGroup[] = extra.map?.length === 0 ? [] : [{ ids: ['a1'], from: start, to: start + bars - 1, weight: 1 }];
  return { index: 0, start, bars, hold: 2, map: [50, 50], take: 1, groups, singers: [], ...extra };
}

describe('songShareOn (THE_CATALOGUE §1.12): the song s share of every bus on a bar', () => {
  /** A master fade of 24 bars from 200 (12 chords at a hold of 2). */
  const FADE = laidAt(200, 24, { ending: 'fade' });

  it('is 1 at a master fade s first bar s start and 0 at its last bar s end', () => {
    expect(songShareOn(FADE, 200)[0]).toBe(1);
    expect(songShareOn(FADE, 223)[1]).toBe(0);
  });

  it('runs (1 − b ÷ N) to the power 2 on bar b of N: each bar s end the next bar s start, falling on every bar', () => {
    for (let b = 0; b < 24; b += 1) {
      const [start, end] = songShareOn(FADE, 200 + b);
      expect(start, `bar ${b}`).toBeCloseTo((1 - b / 24) ** 2, 12);
      expect(end, `bar ${b}`).toBeCloseTo((1 - (b + 1) / 24) ** 2, 12);
      expect(end, `bar ${b}`).toBeLessThan(start);
      if (b > 0) expect(start, `bar ${b}`).toBe(songShareOn(FADE, 200 + b - 1)[1]);
    }
  });

  it('is a quarter halfway through: 12 dB down', () => {
    expect(songShareOn(FADE, 212)[0]).toBeCloseTo(0.25, 12);
    expect(20 * Math.log10(songShareOn(FADE, 212)[0])).toBeCloseTo(-12, 0);
  });

  it('is 1 and 1 in a verse, a plain outro, a thinning ending, and the break after each', () => {
    expect(songShareOn(laidAt(100, 32), 110)).toEqual([1, 1]);
    expect(songShareOn(laidAt(132, 8, { index: 7 }), 135)).toEqual([1, 1]);
    const thin = laidAt(140, 32, { ending: 'thin' });
    for (const m of [140, 155, 171]) expect(songShareOn(thin, m), `m${m}`).toEqual([1, 1]);
    const plainBreak = laidAt(172, 2, { index: 8, map: [], take: 0 });
    for (const m of [172, 173]) expect(songShareOn(plainBreak, m)).toEqual([1, 1]);
  });

  it('is 0 and 0 through the break after a master fade, and 1 and 1 on the next song s first bar', () => {
    const faded = laidAt(224, 3, { index: 6, map: [], take: 0, faded: true });
    for (const m of [224, 225, 226]) expect(songShareOn(faded, m), `m${m}`).toEqual([0, 0]);
    expect(songShareOn(laidAt(227, 12), 227)).toEqual([1, 1]);
  });

  it('reads 1 and 1 before a master fade s first bar, and 0 and 0 past its last', () => {
    expect(songShareOn(FADE, 199)).toEqual([1, 1]);
    expect(songShareOn(FADE, 0)).toEqual([1, 1]);
    expect(songShareOn(FADE, 224)).toEqual([0, 0]);
    expect(songShareOn(FADE, 400)).toEqual([0, 0]);
  });

  it('reads the curve s power from ENDING_FADE_CURVE', () => {
    expect(ENDING_FADE_CURVE).toBe(2);
    expect(songShareOn(FADE, 218)[0]).toBeCloseTo(0.25 ** ENDING_FADE_CURVE, 12);
  });
});

// ========================================
// A ROBOT'S PART ON A BAR (§1.6 to §1.10, A12, A14)
// ========================================

/** The spec's chorus with its join fading in over three bars from bar 15 (measure 114). */
const FADING_CHORUS = {
  ...SPEC_CHORUS,
  groups: [SPEC_CHORUS.groups[0], SPEC_CHORUS.groups[1], { ...SPEC_CHORUS.groups[2], fadeBars: 3 }] as LaidGroup[],
};

/** MIXED as it plays: the spec's chorus map and take. */
const MIXED_PLAYING = { ...MIXED, map: [44, 60, 70], take: 0.8 };

/** A part's fullness rounded, by robot. */
const roundedOf = (parts: ReadonlyMap<string, Part>, ids: string[]) => ids.map((id) => Math.round(parts.get(id)!.fullness));

/** The rating the spec's chorus plays on a measure. */
const specRating = (measure: number) => ratingAt(SPEC_CHORUS, measure)!;

/** A laid section frozen all the way down. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('partsAt (§1.6 to §1.10): a robot s part on a bar', () => {
  it('works the spec s chorus rows out by group: 27 17 on bar 1, 41 26 on bar 14, 28 18 24 on bar 15, 42 27 35 on bar 32', () => {
    const ids = ['f1', 'a1', 'b1'];
    expect(roundedOf(partsAt(SPEC_CHORUS, 100), ids.slice(0, 2))).toEqual([27, 17]);
    expect(roundedOf(partsAt(SPEC_CHORUS, 113), ids.slice(0, 2))).toEqual([41, 26]);
    expect(roundedOf(partsAt(SPEC_CHORUS, 114), ids)).toEqual([28, 18, 24]);
    expect(roundedOf(partsAt(SPEC_CHORUS, 131), ids)).toEqual([42, 27, 35]);
  });

  it('gives every robot of a group its group s part, the group in front not behind and every other behind', () => {
    const parts = partsAt(MIXED_PLAYING, 121);
    expect(parts.get('f2')).toEqual(parts.get('f1'));
    expect(parts.get('c2')).toEqual(parts.get('c1'));
    expect(parts.get('b2')).toEqual(parts.get('b1'));
    expect(parts.get('f1')!.behind).toBe(false);
    for (const id of ['a1', 'c1', 'b1']) expect(parts.get(id)!.behind, id).toBe(true);
  });

  it('reads own as laid', () => {
    const parts = partsAt(MIXED_PLAYING, 121);
    expect(parts.get('a1')!.own).toBe(true);
    for (const id of ['f1', 'c1', 'b1']) expect(parts.get(id)!.own, id).toBe(false);
  });

  it('raises a three-bar fade s two shares 0 to 1/3, 1/3 to 2/3, 2/3 to 1, and holds it at 1 after', () => {
    const fadeOn = (measure: number) => partsAt(FADING_CHORUS, measure).get('b1')!.fade;
    expect(fadeOn(114)).toEqual([0, 1 / 3]);
    expect(fadeOn(115)).toEqual([1 / 3, 2 / 3]);
    expect(fadeOn(116)).toEqual([2 / 3, 1]);
    expect(fadeOn(117)).toEqual([1, 1]);
    expect(fadeOn(131)).toEqual([1, 1]);
    for (const measure of [100, 114, 115, 131]) expect(partsAt(FADING_CHORUS, measure).get('f1')!.fade).toEqual([1, 1]);
  });

  it('thins the groups already out bar by bar as a fading group arrives, by its share at the bar s end, not a bar ahead', () => {
    const shares = [1 / 3, 2 / 3, 1];
    // Bar 14, before the join: two groups share the rating, untouched by the group to come.
    expect(partsAt(FADING_CHORUS, 113).get('f1')!.fullness).toBeCloseTo(groupFullness(specRating(113), [1.9, 1.2], 0.8)[0], 9);
    shares.forEach((share, k) => {
      const measure = 114 + k;
      const expected = groupFullness(specRating(measure), [1.9, 1.2, 1.6 * share], 0.8);
      const parts = partsAt(FADING_CHORUS, measure);
      ['f1', 'a1', 'b1'].forEach((id, i) => expect(parts.get(id)!.fullness, `${id} on ${measure}`).toBeCloseTo(expected[i], 9));
    });
    // In at full from the fade's last bar on: the same as the join with no fade.
    expect(partsAt(FADING_CHORUS, 117)).toEqual(partsAt(SPEC_CHORUS, 117));
  });

  it('reads a robot before its spell at its spell s first bar, and after it at its last, with no fade', () => {
    const before = partsAt(FADING_CHORUS, 104).get('b1')!;
    const first = partsAt(FADING_CHORUS, 114).get('b1')!;
    expect(before.fullness).toBe(first.fullness);
    expect(before.fade).toEqual([1, 1]);
    expect(before.behind).toBe(true);
    const after = partsAt(MIXED_PLAYING, 126).get('c1')!;
    expect(after.fullness).toBe(partsAt(MIXED_PLAYING, 117).get('c1')!.fullness);
    expect(after.fade).toEqual([1, 1]);
  });

  it('leaves out a robot the section has no spell for, and gives a gap an empty map', () => {
    const parts = partsAt(MIXED_PLAYING, 121);
    expect([...parts.keys()].sort()).toEqual(['a1', 'b1', 'b2', 'c1', 'c2', 'f1', 'f2']);
    expect(parts.has('zz')).toBe(false);
    expect(partsAt({ start: 300, bars: 8, map: [], take: 0.7, groups: [] }, 302).size).toBe(0);
  });

  it('is a function of the laid section and the measure alone: frozen inputs, the same answer twice', () => {
    const frozen = deepFreeze(structuredClone(FADING_CHORUS));
    for (let measure = 98; measure <= 134; measure += 1) {
      expect(partsAt(frozen, measure), `${measure}`).toEqual(partsAt(frozen, measure));
      expect(partsAt(frozen, measure), `${measure}`).toEqual(partsAt(FADING_CHORUS, measure));
    }
  });

  it('holds over laid sections of many keys and maps: fullness 0 to 100, none over double another on a bar with no fade', () => {
    const rand = alea('parts-sweep');
    const broken: string[] = [];
    for (let i = 0; i < 80; i += 1) {
      const bars = 1 + Math.floor(rand() * 80);
      const map = Array.from({ length: rand() < 0.5 ? 2 : 3 }, () => Math.round(rand() * 100));
      const input = chorus({ worldKey: `parts-probe:${i}`, index: i % 6, bpm: [25, 60, 100, 160][i % 4], bars, map, start: 50 });
      const section = { start: 50, bars, map, ...layGroups(input) };
      for (let measure = 45; measure < 50 + bars + 5; measure += 1) {
        const parts = partsAt(section, measure);
        const where = `parts-probe:${i} [${map}] ${bars} bars on ${measure}`;
        const out = outOn(section, measure);
        for (const [id, part] of parts) if (part.fullness < 0 || part.fullness > 100) broken.push(`${where}: ${id} ${part.fullness}`);
        const fading = out.some((id) => parts.get(id)!.fade[1] < 1);
        const each = out.map((id) => parts.get(id)!.fullness);
        if (!fading && each.length > 0 && Math.max(...each) > 2 * Math.min(...each) + 1e-9) broken.push(`${where}: over double ${each}`);
        for (const group of section.groups) {
          const first = parts.get(group.ids[0]);
          for (const id of group.ids) if (JSON.stringify(parts.get(id)) !== JSON.stringify(first)) broken.push(`${where}: ${id} apart`);
        }
      }
    }
    expect(broken).toEqual([]);
  });
});

describe('partsAt with the singers (THE_SINGER Task 39, spec §1.12): a laid singer s part on a bar', () => {
  /** The spec's chorus with a main singer out for all of it, a chorus singer out for its first half and a bridge singer
   *  for its last quarter. */
  const withSingers = (singers: LaidSinger[]) => ({ ...SPEC_CHORUS, singers });
  const SINGING: LaidSinger[] = [
    { id: 's1', cast: 'main', from: 100, to: 131 },
    { id: 's2', cast: 'chorus', from: 100, to: 115, sings: true },
    { id: 's3', cast: 'bridge', from: 124, to: 131 },
  ];

  it('gives a singer out on a bar the group in front s fullness, on its own melody, behind, with no fade', () => {
    const parts = partsAt(withSingers(SINGING), 110);
    const front = parts.get('f1')!;
    const main = parts.get('s1')!;
    expect(main.fullness).toBe(front.fullness);
    expect(main).toEqual({ fullness: front.fullness, behind: true, own: true, fade: [1, 1] });
  });

  it('follows the group in front bar by bar, not the groups behind or the singers', () => {
    const section = withSingers(SINGING);
    for (const measure of [100, 113, 114, 115, 131]) {
      const parts = partsAt(section, measure);
      expect(parts.get('s1')!.fullness, `m${measure}`).toBe(parts.get('f1')!.fullness);
    }
    // The group in front thins as the group behind fades in, and the singer thins with it.
    const fading = { ...FADING_CHORUS, singers: SINGING };
    expect(partsAt(fading, 114).get('s1')!.fullness).toBe(partsAt(fading, 114).get('f1')!.fullness);
    expect(partsAt(fading, 114).get('s1')!.fullness).toBeLessThan(partsAt(fading, 113).get('s1')!.fullness);
  });

  it('is not behind on the singer that sings: it is read at full level, and its part is otherwise the same', () => {
    const parts = partsAt(withSingers(SINGING), 110);
    expect(parts.get('s2')!.behind).toBe(false);
    expect(parts.get('s2')!.own).toBe(true);
    expect(parts.get('s2')!.fullness).toBe(parts.get('f1')!.fullness);
    expect(parts.get('s1')!.behind).toBe(true);
  });

  it('gives a singer none before its spell and none after it, where a group reads its nearer end', () => {
    const section = withSingers(SINGING);
    expect(partsAt(section, 110).has('s3')).toBe(false);
    expect(partsAt(section, 123).has('s3')).toBe(false);
    expect(partsAt(section, 124).has('s3')).toBe(true);
    expect(partsAt(section, 131).has('s3')).toBe(true);
    expect(partsAt(section, 115).has('s2')).toBe(true);
    expect(partsAt(section, 116).has('s2')).toBe(false);
    expect(partsAt(section, 99).has('s1')).toBe(false);
    expect(partsAt(section, 132).has('s1')).toBe(false);
  });

  it('leaves the groups robots as they were: with singers laid or not', () => {
    for (const measure of [99, 100, 113, 114, 131, 132]) {
      const bare = partsAt(SPEC_CHORUS, measure);
      const sung = partsAt(withSingers(SINGING), measure);
      for (const id of ['f1', 'f2', 'a1', 'b1', 'b2']) expect(sung.get(id), `${id} on ${measure}`).toEqual(bare.get(id));
    }
    expect(partsAt({ ...SPEC_CHORUS, singers: [] }, 120)).toEqual(partsAt(SPEC_CHORUS, 120));
  });

  it('puts a singer in the map alone in a gap: no groups, no singers, no parts', () => {
    expect(partsAt({ start: 300, bars: 8, map: [], take: 0.7, groups: [], singers: [] }, 302).size).toBe(0);
  });

  it('reads a singer that is also a group robot as the singer: the singer s own melody, not its group s part', () => {
    const doubled = { ...SPEC_CHORUS, singers: [{ id: 'a1', cast: 'main' as const, from: 100, to: 131 }] };
    const part = partsAt(doubled, 110).get('a1')!;
    expect(part).toEqual({ fullness: partsAt(doubled, 110).get('f1')!.fullness, behind: true, own: true, fade: [1, 1] });
  });

  it('keeps the singer that sings when one robot is laid for two casts of a bar', () => {
    const twice = withSingers([
      { id: 's1', cast: 'main', from: 100, to: 131 },
      { id: 's1', cast: 'chorus', from: 100, to: 131, sings: true },
    ]);
    expect(partsAt(twice, 110).get('s1')!.behind).toBe(false);
    expect(partsAt(withSingers([...twice.singers].reverse()), 110).get('s1')!.behind).toBe(false);
  });

  it('is a function of the laid section and the measure alone: frozen inputs, the same answer twice', () => {
    const frozen = deepFreeze(structuredClone(withSingers(SINGING)));
    for (let measure = 98; measure <= 134; measure += 1) {
      expect(partsAt(frozen, measure), `${measure}`).toEqual(partsAt(withSingers(SINGING), measure));
    }
  });
});

describe('partsAt on a sung bar (THE_SINGER Task 50, spec §1.15): the group in front holds back, nobody else', () => {
  const FRONT = ['f1', 'f2'];
  const BEHIND = ['a1', 'b1', 'b2'];
  /** A bar where the group in front is over 25 and every group is out: the spec's chorus on measure 131. */
  const BUSY = 131;
  /** The spec's chorus on a map so low the group in front is under 25 on every bar. */
  const QUIET = { ...SPEC_CHORUS, map: [4, 8, 12] };
  const withSingers = (singers: LaidSinger[]) => ({ ...SPEC_CHORUS, singers });

  it('holds every robot of the group in front to 25 on a sung bar, and everyone else to its own', () => {
    const open = partsAt(SPEC_CHORUS, BUSY);
    const sung = partsAt(SPEC_CHORUS, BUSY, true);
    for (const id of FRONT) {
      expect(open.get(id)!.fullness, id).toBeGreaterThan(25);
      expect(sung.get(id)!.fullness, id).toBe(25);
    }
    for (const id of BEHIND) expect(sung.get(id), id).toEqual(open.get(id));
  });

  it('plays everyone at its own with no `sung`, and with sung false', () => {
    expect(partsAt(SPEC_CHORUS, BUSY, false)).toEqual(partsAt(SPEC_CHORUS, BUSY));
    expect(roundedOf(partsAt(SPEC_CHORUS, BUSY), FRONT)).toEqual([42, 42]);
  });

  it('never raises a fullness already under 25 to it', () => {
    for (const measure of [100, 113, 114, 131]) {
      const open = partsAt(QUIET, measure);
      for (const id of FRONT) expect(open.get(id)!.fullness, `${id} on ${measure}`).toBeLessThan(25);
      expect(partsAt(QUIET, measure, true), `m${measure}`).toEqual(open);
    }
  });

  it('is the smaller of its own fullness and 25 on every bar', () => {
    for (const measure of [100, 113, 114, 131]) {
      const sung = partsAt(SPEC_CHORUS, measure, true);
      for (const id of FRONT) expect(sung.get(id)!.fullness, `${id} on ${measure}`).toBe(Math.min(25, partsAt(SPEC_CHORUS, measure).get(id)!.fullness));
    }
  });

  it('writes no gain: behind, own and fade are the same with and without sung, for every robot', () => {
    for (const section of [SPEC_CHORUS, FADING_CHORUS, MIXED_PLAYING]) {
      for (const measure of [100, 113, 114, 115, 116, 120, 131]) {
        const open = partsAt(section, measure);
        const sung = partsAt(section, measure, true);
        expect([...sung.keys()], `keys on ${measure}`).toEqual([...open.keys()]);
        for (const [id, part] of open) {
          expect(sung.get(id)!.behind, `${id} behind on ${measure}`).toBe(part.behind);
          expect(sung.get(id)!.own, `${id} own on ${measure}`).toBe(part.own);
          expect(sung.get(id)!.fade, `${id} fade on ${measure}`).toEqual(part.fade);
        }
      }
    }
  });

  it('holds the group in front by what the fade leaves it, not by the unfaded rating', () => {
    const open = partsAt(FADING_CHORUS, 114).get('f1')!.fullness;
    expect(partsAt(FADING_CHORUS, 114, true).get('f1')!.fullness).toBe(Math.min(25, open));
  });

  it("keeps a singer's part at the group in front's fullness from before the hold, on a sung bar too", () => {
    const section = withSingers([
      { id: 's1', cast: 'main', from: 100, to: 131 },
      { id: 's2', cast: 'chorus', from: 100, to: 131, sings: true },
    ]);
    const open = partsAt(section, BUSY);
    const sung = partsAt(section, BUSY, true);
    expect(open.get('f1')!.fullness).toBeGreaterThan(25);
    expect(sung.get('f1')!.fullness).toBe(25);
    for (const id of ['s1', 's2']) expect(sung.get(id), id).toEqual(open.get(id));
    expect(sung.get('s1')!.fullness).toBe(open.get('f1')!.fullness);
  });

  it('holds a group-in-front robot that is also laid as a singer as the singer: unheld', () => {
    const doubled = withSingers([{ id: 'f1', cast: 'main', from: 100, to: 131 }]);
    const sung = partsAt(doubled, BUSY, true);
    expect(sung.get('f1')).toEqual(partsAt(doubled, BUSY).get('f1'));
    expect(sung.get('f2')!.fullness).toBe(25);
  });

  it('is a function of the laid section and the measure alone on a sung bar too', () => {
    const frozen = deepFreeze(structuredClone(FADING_CHORUS));
    for (let measure = 98; measure <= 134; measure += 1) {
      expect(partsAt(frozen, measure, true), `${measure}`).toEqual(partsAt(FADING_CHORUS, measure, true));
    }
  });
});

describe('ownIds (§1.8): the robots of the groups laid on their own melodies', () => {
  it('is the robots of every group laid own, and nobody else', () => {
    expect([...ownIds(MIXED)]).toEqual(['a1']);
    const both = { groups: [...MIXED.groups.slice(0, 2), { ...MIXED.groups[2], own: true }] as LaidGroup[] };
    expect([...ownIds(both)].sort()).toEqual(['a1', 'c1', 'c2']);
  });

  it('is empty for a section with no group on its own melodies, and for a gap', () => {
    expect(ownIds(SPEC_CHORUS).size).toBe(0);
    expect(ownIds({ groups: [] }).size).toBe(0);
  });
});

describe('frontIds (§1.12, A22, HOW_BUSY Task 30b): the robots of the group in front, for the budget', () => {
  it('is the first group\'s robots, in their laid order, and no robot behind', () => {
    expect(frontIds(MIXED)).toEqual(['f1', 'f2']);
    expect(frontIds(SPEC_CHORUS)).toEqual(['f1', 'f2']);
    expect(frontIds({ groups: [MIXED.groups[3], MIXED.groups[0]] })).toEqual(['b1', 'b2']);
  });

  it('is empty for a gap', () => {
    expect(frontIds({ groups: [] })).toEqual([]);
  });
});

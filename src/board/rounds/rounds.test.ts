// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ROUNDS, newestOf, newestRound } from './index';
import { HYMN_01 } from './hymn-01';
import { candidateFaults, candidatesOf } from '../boardRound';
import type {
  BoardRound,
  BoardWhere,
  DialName,
  DialValue,
  NumberRange,
  SpreadRange,
} from '../boardRound';
import { styleOf } from '../../data/tuneStyles';
import type { TuneStyle } from '../../data/tuneStyles';
import type { SongCharacter } from '../../types/song';

// The round files (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4, §5.1; plan Task 14). A round whose centre, or
// any end its ranges allow, the maker would not write well from is a failing test.

const where: BoardWhere = { worldKey: 'kr1nd4ra', place: 1, type: 'chorus' };

/** A set of odds with every weight moved `by` (floored at 0), then scaled to add to 1, as candidatesOf moves one.
 *  candidatesOf moves each weight on its own, but once scaled the only fault a set can have is all zeros (0/0), and
 *  every weight at its low is the nearest a draw comes to that, so the two shared moves are the ends that matter. */
const shiftedOdds = (centre: readonly number[], by: number) => {
  const moved = centre.map((weight) => Math.max(0, weight + by));
  const sum = moved.reduce((total, weight) => total + weight, 0);
  return moved.map((weight) => weight / sum);
};

/** Each end a named dial's range allows, as a list of choices: a number's low and high, a set of odds with every
 *  weight at its low or its high, and a record's fields each at its low or its high (one choice a field). */
function endsOf(
  round: BoardRound
): { dial: DialName; field?: string; values: readonly unknown[] }[] {
  const ends: { dial: DialName; field?: string; values: readonly unknown[] }[] = [];
  for (const [dial, entry] of Object.entries(round.dials) as [
    DialName,
    { centre: DialValue; range: unknown },
  ][]) {
    const { centre, range } = entry;
    if (typeof centre === 'number') {
      const { min, max } = range as NumberRange;
      ends.push({ dial, values: [min, max] });
    } else if (Array.isArray(centre)) {
      const { spread } = range as SpreadRange;
      ends.push({ dial, values: [shiftedOdds(centre, -spread), shiftedOdds(centre, spread)] });
    } else {
      for (const [field, { min, max }] of Object.entries(range as Record<string, NumberRange>)) {
        ends.push({ dial, field, values: [min, max] });
      }
    }
  }
  return ends;
}

/** Every style a round's ends allow together: each choice of endsOf at its low or its high, over the style the round
 *  writes from (with its cells and families, where it gives them). */
function cornersOf(round: BoardRound): TuneStyle[] {
  const base: TuneStyle = {
    ...styleOf(round.style),
    ...(round.cells && { cells: round.cells }),
    ...(round.families && { families: round.families }),
  };
  const ends = endsOf(round);
  const corners: TuneStyle[] = [];
  for (let mask = 0; mask < 2 ** ends.length; mask++) {
    const style: Record<string, unknown> = { ...base };
    ends.forEach(({ dial, field, values }, i) => {
      const value = values[(mask >> i) & 1];
      if (field === undefined) style[dial] = value;
      else style[dial] = { ...(style[dial] as object), [field]: value };
    });
    corners.push(style as unknown as TuneStyle);
  }
  return corners;
}

describe('the rounds', () => {
  it('holds at least one round', () => {
    expect(ROUNDS.length).toBeGreaterThan(0);
  });

  it.each(ROUNDS.map((round) => [`${round.style} ${round.round}`, round] as const))(
    '%s: its centre has no fault',
    (_, round) => {
      expect(candidatesOf(round, where)[0].faults).toEqual([]);
    }
  );

  it.each(ROUNDS.map((round) => [`${round.style} ${round.round}`, round] as const))(
    '%s: every number at its min, and every number at its max, has no fault',
    (_, round) => {
      const corners = cornersOf(round);
      // The first corner takes every low end, the last every high end.
      expect(candidateFaults(corners[0])).toEqual([]);
      expect(candidateFaults(corners[corners.length - 1])).toEqual([]);
    }
  );

  it.each(ROUNDS.map((round) => [`${round.style} ${round.round}`, round] as const))(
    '%s: no mix of its ends has a fault',
    (_, round) => {
      // A candidate's dials are drawn apart, so a low end of one can meet a high end of another (a short window's
      // ahead with the most headroom): every mix is checked, not only the two above.
      const faulty = cornersOf(round)
        .map((style) => candidateFaults(style))
        .filter((faults) => faults.length > 0);
      expect(faulty).toEqual([]);
    }
  );
});

describe('round 1 for Hymn', () => {
  it('is in the rounds, first', () => {
    expect(ROUNDS[0]).toBe(HYMN_01);
    expect(HYMN_01.style).toBe('hymn');
    expect(HYMN_01.round).toBe(1);
  });

  it('centres on Hymn, value for value', () => {
    expect(candidatesOf(HYMN_01, where)[0].style).toEqual(styleOf('hymn'));
  });

  it('moves the seven sets of odds, the window, the headroom and the shortest span, and nothing else', () => {
    expect(Object.keys(HYMN_01.dials).sort()).toEqual(
      [
        'startOdds',
        'moveOdds',
        'kindOdds',
        'leapOdds',
        'againSameOdds',
        'varyOdds',
        'bSwapOdds',
        'window',
        'aHeadroom',
        'spanMin',
      ].sort()
    );
  });

  it('gives no cells or families of its own', () => {
    const round: BoardRound = HYMN_01;
    expect(round.cells).toBeUndefined();
    expect(round.families).toBeUndefined();
  });
});

describe('newestRound', () => {
  it("gives the style's round with the highest number", () => {
    const highest = Math.max(
      ...ROUNDS.filter((round) => round.style === 'hymn').map((round) => round.round)
    );
    expect(newestRound('hymn').round).toBe(highest);
    expect(newestRound('hymn').style).toBe('hymn');
  });

  it('names a style with no round', () => {
    expect(() => newestRound('none' as SongCharacter)).toThrow('none');
  });
});

describe('newestOf', () => {
  const second: BoardRound = { ...HYMN_01, round: 2 };
  const third: BoardRound = { ...HYMN_01, round: 3 };

  it('picks by number, not by place in the list', () => {
    // The lower number last, then first, then in the middle: the highest wins wherever it sits.
    expect(newestOf([third, HYMN_01], 'hymn')).toBe(third);
    expect(newestOf([HYMN_01, third], 'hymn')).toBe(third);
    expect(newestOf([second, third, HYMN_01], 'hymn')).toBe(third);
  });

  it("looks at the style's own rounds alone", () => {
    const other = { ...HYMN_01, style: 'other', round: 9 } as unknown as BoardRound;
    expect(newestOf([other, second, HYMN_01], 'hymn')).toBe(second);
  });

  it('names a style with no round in the list', () => {
    expect(() => newestOf([], 'hymn')).toThrow('hymn');
  });
});

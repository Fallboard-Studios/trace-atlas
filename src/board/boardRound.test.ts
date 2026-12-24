// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { candidateFaults, candidatesOf } from './boardRound';
import type { BoardRound, BoardWhere } from './boardRound';
import { placeName } from '../engine/songMap';
import { TUNE_STYLES } from '../data/tuneStyles';
import type { TuneStyle } from '../data/tuneStyles';

// What is wrong with a record the maker would not write well from (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4;
// plan Task 12). Each fault names its dial.
describe('candidateFaults', () => {
  const hymn: TuneStyle = TUNE_STYLES.hymn;
  const faultsOf = (change: Partial<TuneStyle>) => candidateFaults({ ...hymn, ...change });

  it('finds nothing wrong with Hymn', () => {
    expect(candidateFaults(hymn)).toEqual([]);
  });

  it('names a set of odds that adds to 0.9', () => {
    const faults = faultsOf({ moveOdds: [0.35, 0.1, 0.25, 0.1, 0.1] });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('moveOdds');
  });

  it('takes odds within a hair of 1', () => {
    expect(faultsOf({ startOdds: [0.1 + 0.2, 0.3, 0.4] })).toEqual([]);
  });

  it('names a negative weight, even where the set adds to 1', () => {
    const faults = faultsOf({ kindOdds: [0.5, -0.1, 0.35, 0.25] });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('kindOdds');
  });

  it('names a single odds outside 0 to 1', () => {
    const faults = faultsOf({ bSwapOdds: 1.2 });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('bSwapOdds');
  });

  it('names a window too small on both sides, once for each', () => {
    // Ahead: 3 less Hymn's headroom of 2 is under the 10 a fifth and a step take. Behind: 0 is under the headroom.
    const faults = faultsOf({ window: { behind: 0, ahead: 3 } });
    expect(faults).toHaveLength(2);
    expect(faults[0]).toContain('window');
    expect(faults[1]).toContain('window');
    expect(faults[0]).not.toContain('behind');
    expect(faults[1]).toContain('behind');
  });

  it('names a window Hymn would fill, once the headroom grows', () => {
    // Hymn's ahead is 15: with a headroom of 6 there are 9 semitones left, under the 10 a fifth and a step may take.
    // Its behind is 6, so the headroom of 5 and 6 test the ahead side alone (plan Task 12a).
    const window = { behind: 6, ahead: 15 };
    expect(faultsOf({ window, aHeadroom: 5 })).toEqual([]);
    expect(faultsOf({ window, aHeadroom: 6 })[0]).toContain('window');
  });

  // Plan Task 12a: a moved-down idea's own window has its top at first + behind - aHeadroom, so behind must hold the
  // headroom or the window sits below A's own first note.
  it('names a window whose behind is under its headroom', () => {
    const faults = faultsOf({ window: { behind: 1, ahead: 15 } });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('window');
    expect(faults[0]).toContain('behind');
  });

  it('takes a behind equal to its headroom', () => {
    expect(faultsOf({ window: { behind: 2, ahead: 15 } })).toEqual([]);
  });

  it('names a behind that is not a number', () => {
    const faults = faultsOf({ window: { behind: NaN, ahead: 15 } });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('behind');
  });

  it('names a cells list of two cells with one note count', () => {
    const faults = faultsOf({ cells: ['long-short-short', 'short-short-long'] });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('cells');
  });

  it('names an empty families list', () => {
    const faults = faultsOf({ families: [] });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('families');
  });

  it('names a value that is not a number (a set scaled from all zeros)', () => {
    expect(faultsOf({ startOdds: [NaN, NaN, NaN] })[0]).toContain('startOdds');
    expect(faultsOf({ bSwapOdds: NaN })[0]).toContain('bSwapOdds');
    expect(faultsOf({ aHeadroom: NaN })[0]).toContain('window');
  });

  it('names each fault of a record with several', () => {
    expect(faultsOf({ moveOdds: [0.2, 0.2, 0.2, 0.2, 0.1], families: [] })).toHaveLength(2);
  });
});

// A round's eight candidates (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.4; plan Task 13): the first the centre on
// the world's own stream, the other seven each named dial moved on a stream of their own.
describe('candidatesOf', () => {
  const hymn: TuneStyle = TUNE_STYLES.hymn;
  const where: BoardWhere = { worldKey: 'kr1nd4ra', place: 1, type: 'chorus' };
  const ownStream = (world: string) => `${world}:song:${placeName(1)}:tune:chorus`;

  // Centres off Hymn's where it matters (moveOdds, window), so the centre is told apart from the style it lies over.
  const round: BoardRound = {
    style: 'hymn',
    round: 1,
    dials: {
      startOdds: { centre: [0.5, 0.35, 0.15], range: { spread: 0.1 } },
      moveOdds: { centre: [0.3, 0.1, 0.4, 0.1, 0.1], range: { spread: 0.15 } },
      kindOdds: { centre: [0.35, 0.15, 0.25, 0.25], range: { spread: 0.2 } },
      leapOdds: { centre: { fourth: 0.8 }, range: { fourth: { min: 0.5, max: 1 } } },
      againSameOdds: { centre: 0.5, range: { min: 0.2, max: 0.8 } },
      varyOdds: { centre: { last: 0.5 }, range: { last: { min: 0.3, max: 0.7 } } },
      bSwapOdds: { centre: 0.4, range: { min: 0.1, max: 0.7 } },
      window: { centre: { behind: 5, ahead: 16 }, range: { behind: { min: 2, max: 6 }, ahead: { min: 12, max: 19 } } },
      aHeadroom: { centre: 2, range: { min: 1, max: 3 } },
      spanMin: { centre: 5, range: { min: 3, max: 7 } },
    },
  };
  const centreStyle: TuneStyle = {
    ...hymn,
    moveOdds: [0.3, 0.1, 0.4, 0.1, 0.1],
    window: { behind: 5, ahead: 16 },
  };
  const unnamed = ['leapSteps', 'halfCloseSlots', 'landingSlots', 'cells', 'families'] as const;

  it('gives eight candidates, numbered 1 to 8, the first alone the centre', () => {
    const candidates = candidatesOf(round, where);
    expect(candidates.map((candidate) => candidate.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(candidates.map((candidate) => candidate.centre)).toEqual([true, false, false, false, false, false, false, false]);
  });

  it('puts the centre over the style, on the type\u2019s own stream', () => {
    const [first] = candidatesOf(round, where);
    expect(first.style).toEqual(centreStyle);
    expect(first.stream).toBe(ownStream('kr1nd4ra'));
    expect(first.dials.window).toEqual({ behind: 5, ahead: 16 });
  });

  it('is the shipped style itself where the centres are Hymn\u2019s', () => {
    const shipped: BoardRound = {
      style: 'hymn',
      round: 1,
      dials: { moveOdds: { centre: hymn.moveOdds, range: { spread: 0.1 } } },
    };
    expect(candidatesOf(shipped, where)[0].style).toEqual(hymn);
  });

  it('writes the seven others on the type\u2019s stream with the board\u2019s part added', () => {
    const candidates = candidatesOf(round, where);
    for (const candidate of candidates.slice(1)) {
      expect(candidate.stream).toBe(`${ownStream('kr1nd4ra')}:board:hymn:1:${candidate.number}`);
    }
  });

  it('keeps every moved value inside its range, every set of odds adding to 1, over fifty worlds', () => {
    for (let w = 0; w < 50; w++) {
      for (const candidate of candidatesOf(round, { ...where, worldKey: `world-${w}` }).slice(1)) {
        const { style } = candidate;
        for (const dial of ['startOdds', 'moveOdds', 'kindOdds'] as const) {
          const weights: readonly number[] = style[dial];
          expect(weights.every((weight) => weight >= 0)).toBe(true);
          expect(weights.reduce((total, weight) => total + weight, 0)).toBeCloseTo(1, 9);
        }
        const inside = (value: number, min: number, max: number) => {
          expect(value).toBeGreaterThanOrEqual(min);
          expect(value).toBeLessThanOrEqual(max);
        };
        inside(style.leapOdds.fourth, 0.5, 1);
        inside(style.againSameOdds, 0.2, 0.8);
        inside(style.varyOdds.last, 0.3, 0.7);
        inside(style.bSwapOdds, 0.1, 0.7);
        inside(style.window.behind, 2, 6);
        inside(style.window.ahead, 12, 19);
        inside(style.aHeadroom, 1, 3);
        inside(style.spanMin, 3, 7);
        for (const whole of [style.window.behind, style.window.ahead, style.aHeadroom, style.spanMin]) {
          expect(Number.isInteger(whole)).toBe(true);
        }
        for (const field of unnamed) expect(style[field]).toEqual(hymn[field]);
        expect(candidate.dials.window).toEqual(style.window);
        expect(candidate.faults).toEqual(candidateFaults(style));
      }
    }
  });

  it('moves a set of odds weight by weight, not as one', () => {
    const [, second] = candidatesOf(round, where);
    const ratios = second.style.moveOdds.map((weight, i) => weight / centreStyle.moveOdds[i]);
    expect(new Set(ratios.map((ratio) => ratio.toFixed(6))).size).toBeGreaterThan(1);
  });

  it('gives the cells and families the round names to every candidate', () => {
    const listed: BoardRound = { ...round, cells: ['walk', 'skip'], families: ['halves'] };
    for (const candidate of candidatesOf(listed, where)) {
      expect(candidate.style.cells).toEqual(['walk', 'skip']);
      expect(candidate.style.families).toEqual(['halves']);
    }
  });

  it('draws seven candidates that differ from one another', () => {
    const others = candidatesOf(round, where).slice(1);
    expect(new Set(others.map((candidate) => JSON.stringify(candidate.style))).size).toBe(7);
  });

  it('gives the same candidates twice', () => {
    expect(candidatesOf(round, where)).toEqual(candidatesOf(round, where));
  });

  it('draws other candidates in another world or round, the centre staying put', () => {
    const here = candidatesOf(round, where);
    for (const there of [
      candidatesOf(round, { ...where, worldKey: 'elsewhere' }),
      candidatesOf({ ...round, round: 2 }, where),
    ]) {
      expect(there[0].style).toEqual(here[0].style);
      for (let n = 1; n < 8; n++) expect(there[n].style).not.toEqual(here[n].style);
    }
  });

  it('keys each candidate on its values and its stream', () => {
    const here = candidatesOf(round, where);
    expect(new Set(here.map((candidate) => candidate.key)).size).toBe(8);
    // The same centre on another world's stream is another key.
    expect(candidatesOf(round, { ...where, worldKey: 'elsewhere' })[0].key).not.toBe(here[0].key);
    // One range moved (a number's that is not whole, so the draw cannot land on the same value): candidate 2's
    // values, and so its key, change.
    const wider: BoardRound = {
      ...round,
      dials: { ...round.dials, bSwapOdds: { centre: 0.4, range: { min: 0.1, max: 0.9 } } },
    };
    expect(candidatesOf(wider, where)[1].key).not.toBe(here[1].key);
    // A list given whole, no dial moved: the style, and so the key, change.
    expect(candidatesOf({ ...round, cells: ['walk', 'skip'] }, where)[0].key).not.toBe(here[0].key);
  });

  it('names a moved candidate\u2019s faults', () => {
    const faulty: BoardRound = { style: 'hymn', round: 1, dials: { bSwapOdds: { centre: 0.4, range: { min: 1.1, max: 1.2 } } } };
    const [first, ...others] = candidatesOf(faulty, where);
    expect(first.faults).toEqual([]);
    for (const candidate of others) {
      expect(candidate.faults).toHaveLength(1);
      expect(candidate.faults[0]).toContain('bSwapOdds');
    }
  });
});

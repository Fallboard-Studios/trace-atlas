// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { candidateFaults } from './boardRound';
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

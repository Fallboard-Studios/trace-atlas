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

  it('names a window too small for the leap and the headroom', () => {
    const faults = faultsOf({ window: { behind: 0, ahead: 3 } });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('window');
  });

  it('names a window Hymn would fill, once the headroom grows', () => {
    // Hymn's ahead is 15: with a headroom of 6 there are 9 semitones left, under the 10 a fifth and a step may take.
    expect(faultsOf({ aHeadroom: 5 })).toEqual([]);
    expect(faultsOf({ aHeadroom: 6 })[0]).toContain('window');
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

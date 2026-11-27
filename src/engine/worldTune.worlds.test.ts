// ========================================
// IMPORTS
// ========================================
// The sweep of docs/specs/WORLD_MELODY.md §5.1 over the tunes of the 121 sim worlds, in its own file so it runs in
// parallel with the unit file (as melodyDevelopment.worlds.test.ts does).
import { describe, it, expect } from 'vitest';
import { worldTune } from './worldTune';
import type { WorldTune } from './worldTune';
import { worldKeyOf } from './melodyJourney';
import { NOTE_INDEX_WEIGHTS } from './melodyGenerator';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { TUNE_BARS, TUNE_LONG_MIN_SIXTEENTHS } from '../constants';

// ========================================
// THE WORLDS
// ========================================
interface SweepWorld {
  key: string;
  tune: WorldTune;
}

/** Every sim world's tune, keyed as the engine keys a world: its coordinates. */
const WORLDS: SweepWorld[] = SIM_SEED_COORDS.map((coordinates) => {
  const key = worldKeyOf(coordinates);
  return { key, tune: worldTune(key) };
});

// ========================================
// HELPERS
// ========================================
/** The two bars in sixteenths. */
const GRID = 16 * TUNE_BARS;

/** Collects every world's failure of `check`, so a miss names the world and the run makes one assertion. */
function sweep(check: (world: SweepWorld) => string | null): string[] {
  const misses: string[] = [];
  for (const world of WORLDS) {
    const miss = check(world);
    if (miss) misses.push(`${world.key}: ${miss}`);
  }
  return misses.slice(0, 20);
}

/** The sixteenths a tune's notes of one kind cover. */
const covered = (tune: WorldTune, long: boolean) =>
  tune.notes.filter((note) => note.sixteenths >= TUNE_LONG_MIN_SIXTEENTHS === long).reduce((sum, note) => sum + note.sixteenths, 0);

// ========================================
// TESTS
// ========================================
describe('worldTune over the 121 sim worlds (spec §5.1)', () => {
  it('sweeps every world, each with a tune of its own key', () => {
    expect(WORLDS).toHaveLength(121);
    expect(new Set(WORLDS.map((world) => world.key)).size).toBe(121);
  });

  it('gives every world at least one note', () => {
    expect(sweep(({ tune }) => (tune.notes.length > 0 ? null : 'no note'))).toEqual([]);
  });

  it('never overlaps two notes or leaves the two bars', () => {
    expect(sweep(({ tune }) => {
      for (const [i, note] of tune.notes.entries()) {
        if (!Number.isInteger(note.start) || !Number.isInteger(note.sixteenths) || note.sixteenths < 1) return `a note off the grid at ${note.start}`;
        const end = note.start + note.sixteenths;
        if (note.start < 0 || end > GRID) return `a note outside the two bars at ${note.start}`;
        if (i + 1 < tune.notes.length && end > tune.notes[i + 1].start) return `notes overlap at ${note.start}`;
      }
      return null;
    })).toEqual([]);
  });

  it('meets the long share exactly, and covers no more short sixteenths than the short share', () => {
    expect(sweep(({ tune }) => {
      if (covered(tune, true) !== tune.shares.long) return `${covered(tune, true)} long sixteenths of ${tune.shares.long}`;
      return covered(tune, false) <= tune.shares.short ? null : `${covered(tune, false)} short sixteenths of ${tune.shares.short}`;
    })).toEqual([]);
    // The shares aimed for are the two bars, whatever was met.
    expect(sweep(({ tune }) => (tune.shares.long + tune.shares.short + tune.shares.rest === GRID ? null : 'the shares do not sum to the two bars'))).toEqual([]);
  });

  it('keeps every note as a place in the commonest notes, 0 to 7', () => {
    expect(sweep(({ tune }) => {
      const off = tune.notes.find((note) => !Number.isInteger(note.common) || note.common < 0 || note.common >= NOTE_INDEX_WEIGHTS.length);
      return off ? `a place of ${off.common}` : null;
    })).toEqual([]);
    expect(NOTE_INDEX_WEIGHTS).toHaveLength(8);
  });

  it('is led by each of long notes, short notes and rests somewhere on the grid', () => {
    // Precondition for the checks above: the 121 worlds are not all one kind of tune.
    expect([...new Set(WORLDS.map(({ tune }) => tune.leader))].sort()).toEqual(['long', 'rest', 'short']);
  });
});

// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';
import { CLASSIC } from './classic';
import { resolveBands } from './resolveBands';
import type { MelodyDrawBands } from '../../systems/robotFieldDerivation';
import { FOUNDER_BANDS, founderBands } from './founder';

// ========================================
// FIXTURES
// ========================================

/** A Melody draw's bands picked out of a whole table. */
function melodyBands(table: typeof CLASSIC): MelodyDrawBands {
  return {
    'robot.rhythmicDensity': table['robot.rhythmicDensity'],
    'robot.noteVariance': table['robot.noteVariance'],
    'robot.rhythmicMotifLength': table['robot.rhythmicMotifLength'],
    'robot.pitchRepeat': table['robot.pitchRepeat'],
    'robot.journeyMaxIntensity': table['robot.journeyMaxIntensity'],
    bpm: table.bpm,
  };
}

const CLASSIC_MELODY = melodyBands(CLASSIC);

// ========================================
// TESTS
// ========================================

describe('FOUNDER_BANDS (docs/specs/COMPANY_MELODY.md §1.7, first cuts for Gate A)', () => {
  it('holds a Density floor of 40, a Note Variance floor of 3 and a lit share of 1, and nothing else', () => {
    expect(FOUNDER_BANDS).toStrictEqual({
      'robot.rhythmicDensity': { min: 40 },
      'robot.noteVariance': { min: 3 },
      'robot.journeyMaxIntensity': { lit: 1 },
    });
  });
});

describe('founderBands — Classic narrowed (spec §1.7, A17)', () => {
  const narrowed = founderBands(CLASSIC_MELODY);

  it('Density 0 to 100 becomes 40 to 100', () => {
    expect(narrowed['robot.rhythmicDensity']).toStrictEqual({ min: 40, max: 100 });
  });

  it('Note Variance keeps its off share and narrows its on span to 3 to 8', () => {
    expect(narrowed['robot.noteVariance']).toStrictEqual({ offShare: 0.15, min: 3, max: 8 });
  });

  it('Max Intensity is lit for every founder over the same 1 to 16', () => {
    expect(narrowed['robot.journeyMaxIntensity']).toStrictEqual({ min: 1, max: 16, lit: 1 });
  });

  it('the three keys the founder band does not name are the same objects in', () => {
    expect(narrowed['robot.rhythmicMotifLength']).toBe(CLASSIC_MELODY['robot.rhythmicMotifLength']);
    expect(narrowed['robot.pitchRepeat']).toBe(CLASSIC_MELODY['robot.pitchRepeat']);
    expect(narrowed.bpm).toBe(CLASSIC_MELODY.bpm);
  });

  it('does not write into the bands it is handed', () => {
    const before = structuredClone(CLASSIC_MELODY);
    founderBands(CLASSIC_MELODY);
    expect(CLASSIC_MELODY).toStrictEqual(before);
  });
});

describe('founderBands — a tighter theme or aspect band stands (Crawford: "tighter rules take precedence")', () => {
  it('a Density band wholly under the floor stands as it is (Telegraph, 5 to 20: the spec\'s "Sparse")', () => {
    const telegraph = melodyBands(resolveBands('classic', { melody: 'telegraph' }));
    expect(telegraph['robot.rhythmicDensity']).toStrictEqual({ min: 5, max: 20 });
    expect(founderBands(telegraph)['robot.rhythmicDensity']).toStrictEqual({ min: 5, max: 20 });
  });

  it('a Note Variance band wholly under the floor stands, its off share too (Hypnotic, 1 to 2, never off)', () => {
    const hypnotic = melodyBands(resolveBands('classic', { melody: 'hypnotic' }));
    expect(hypnotic['robot.noteVariance']).toStrictEqual({ offShare: 0, min: 1, max: 2 });
    expect(founderBands(hypnotic)['robot.noteVariance']).toStrictEqual({ offShare: 0, min: 1, max: 2 });
  });

  it('a band straddling the floor is cut at it (Mechanical Note Variance 1 to 3 becomes 3 to 3)', () => {
    const mechanical = melodyBands(resolveBands('classic', { melody: 'mechanical' }));
    expect(founderBands(mechanical)['robot.noteVariance']).toStrictEqual({ offShare: 0, min: 3, max: 3 });
  });

  it('a band wholly over the floor is untouched (Tumbling Density 85 to 100, Note Variance 6 to 8)', () => {
    const tumbling = melodyBands(resolveBands('classic', { melody: 'tumbling' }));
    const narrowed = founderBands(tumbling);
    expect(narrowed['robot.rhythmicDensity']).toStrictEqual({ min: 85, max: 100 });
    expect(narrowed['robot.noteVariance']).toStrictEqual({ offShare: 0, min: 6, max: 8 });
  });

  it('a band touching the floor at its top is narrowed to the one value', () => {
    const touching: MelodyDrawBands = { ...CLASSIC_MELODY, 'robot.rhythmicDensity': { min: 0, max: 40 } };
    expect(founderBands(touching)['robot.rhythmicDensity']).toStrictEqual({ min: 40, max: 40 });
  });

  it('a theme\'s off share stands, whatever it is (an always-off toggle stays always off)', () => {
    const alwaysOff: MelodyDrawBands = { ...CLASSIC_MELODY, 'robot.noteVariance': { offShare: 1, min: 1, max: 8 } };
    expect(founderBands(alwaysOff)['robot.noteVariance']).toStrictEqual({ offShare: 1, min: 3, max: 8 });
  });

  it('a lit share takes the larger: a theme lit at 0.4 becomes 1, the range the theme\'s', () => {
    const dim: MelodyDrawBands = { ...CLASSIC_MELODY, 'robot.journeyMaxIntensity': { min: 4, max: 9, lit: 0.4 } };
    expect(founderBands(dim)['robot.journeyMaxIntensity']).toStrictEqual({ min: 4, max: 9, lit: 1 });
  });
});

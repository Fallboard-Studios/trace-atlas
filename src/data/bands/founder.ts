// ========================================
// IMPORTS
// ========================================
import type { MelodyDrawBands } from '../../systems/robotFieldDerivation';
import type { RangeBand, SendBand, ToggleBand } from './bandKeys';

// ========================================
// THE FOUNDER BAND
// ========================================

/**
 * The founder band (docs/specs/COMPANY_MELODY.md §1.7, A16): what a seeded company founder's Melody draw is narrowed to,
 * so every company has a tune worth harmonising. A partial table of four keys, nested inside the theme's or aspect's
 * band by founderBands. The floors are the first cuts Gate A kept (Crawford's Q3, 2026-12-03: "defaults are fine for
 * all five"; at Gate A, "keep"); the Pitch Repeat ceiling is Gate A's (his "sure"): every lead that read as a chord
 * pulse in the leads run had a Pitch Repeat of 58 to 99.
 */
export const FOUNDER_BANDS = {
  'robot.rhythmicDensity': { min: 40 }, // a floor on notes: about 6 a bar before rests (first cut)
  'robot.noteVariance': { min: 3 }, // a floor on pitches when the toggle is on; off stays off
  'robot.journeyMaxIntensity': { lit: 1 }, // never a max intensity of 0 (Crawford)
  'robot.pitchRepeat': { max: 40 }, // a ceiling on the motif's same notes returning (Gate A, 2026-12-03)
} as const;

/** `[max(min), min(max)]` of a band and a floor; the band as it stands when that is empty (a tighter band wins). */
function floored<B extends RangeBand>(band: B, floor: number): B {
  const min = Math.max(band.min, floor);
  return min > band.max ? band : { ...band, min };
}

/** `[max(min), min(max)]` of a band and a ceiling; the band as it stands when that is empty (a tighter band wins). */
function ceilinged<B extends RangeBand>(band: B, ceiling: number): B {
  const max = Math.min(band.max, ceiling);
  return max < band.min ? band : { ...band, max };
}

/**
 * `bands` narrowed to the founder band where the founder's is tighter (spec §1.7, A17): a range's intersection, a
 * toggle's min and max (its off share the theme's), a lit band's lit the larger (its range the theme's). A band the
 * founder's would empty stands as it is: Crawford's "any theme etc that has tighter rules takes precedence of course".
 * The keys the founder band does not name pass through as the same objects, so a whole band table comes back whole
 * (the deal's) and a Melody table as a Melody table (spawn's). The attack rail is not applied here; deriveMelodyFields
 * applies it after, so it still wins (A18). Pure.
 */
export function founderBands<T extends MelodyDrawBands>(bands: T): T {
  const density: RangeBand = floored(bands['robot.rhythmicDensity'], FOUNDER_BANDS['robot.rhythmicDensity'].min);
  const noteVariance: ToggleBand = floored(bands['robot.noteVariance'], FOUNDER_BANDS['robot.noteVariance'].min);
  const intensity = bands['robot.journeyMaxIntensity'];
  const lit = Math.max(intensity.lit, FOUNDER_BANDS['robot.journeyMaxIntensity'].lit);
  const maxIntensity: SendBand = lit === intensity.lit ? intensity : { ...intensity, lit };
  const pitchRepeat: RangeBand = ceilinged(bands['robot.pitchRepeat'], FOUNDER_BANDS['robot.pitchRepeat'].max);
  return {
    ...bands,
    'robot.rhythmicDensity': density,
    'robot.noteVariance': noteVariance,
    'robot.journeyMaxIntensity': maxIntensity,
    'robot.pitchRepeat': pitchRepeat,
  };
}

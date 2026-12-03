// ========================================
// THE SONG FORM (docs/specs/SONG_FORM.md)
// ========================================
// A world plays songs built from sections. Pure: what a world plays is worked out from its key, the measure, and the
// tempo and companies handed in. No store, no clock, no Tone, no GSAP; the memos only save redrawing.
import {
  HOLD_FAST_FROM_BPM,
  HOLD_SLOW_BELOW_BPM,
  LONG_PROGRESSION_OVER,
  PASSES_BRIDGE,
  PASSES_INTRO,
  PASSES_LONG,
  PASSES_SHORT,
} from '../constants';
import type { SectionType } from '../types/song';

// ========================================
// THE HOLD, THE PASSES AND A SECTION'S BARS (§1.4)
// ========================================

/** Bars one chord lasts at `bpm` (§1.4): 1 under HOLD_SLOW_BELOW_BPM, 4 from HOLD_FAST_FROM_BPM, 2 between. */
export function holdFor(bpm: number): 1 | 2 | 4 {
  if (bpm < HOLD_SLOW_BELOW_BPM) return 1;
  return bpm < HOLD_FAST_FROM_BPM ? 2 : 4;
}

/**
 * The pass counts a section of `type` may draw on a progression of `chordCount` chords (§1.4's passes table). A verse
 * and a chorus draw from PASSES_LONG on a progression of more than LONG_PROGRESSION_OVER chords and PASSES_SHORT on a
 * shorter one; a bridge and an intro have one count each; an outro and the four small sections play once. A new list
 * each call.
 */
export function passChoices(type: SectionType, chordCount: number): number[] {
  switch (type) {
    case 'verse':
    case 'chorus':
      return chordCount > LONG_PROGRESSION_OVER ? [...PASSES_LONG] : [...PASSES_SHORT];
    case 'bridge':
      return [PASSES_BRIDGE];
    case 'intro':
      return [PASSES_INTRO];
    case 'outro':
    case 'verseIntro':
    case 'verseOutro':
    case 'chorusIntro':
    case 'chorusOutro':
      return [1];
  }
}

/** A section's bars (§1.4): its progression's chords times its hold times its passes. */
export function sectionBars(chordCount: number, hold: number, passes: number): number {
  return chordCount * hold * passes;
}

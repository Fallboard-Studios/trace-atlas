import { TUNE_LIFT_MAX_GAIN, TUNE_LIFT_REFERENCE } from './audioEngine/headroom';

/**
 * The bus lift for a singer of the world's tune (Crawford, 2026-11-30): how far below the reference its tune notes come
 * out, from its layer-gain sum and how far its attack climbs on each note it sings (a linear climb, averaged over the
 * notes), as a gain from 1 (at or above the reference) to TUNE_LIFT_MAX_GAIN. No attack, or no notes, reaches full
 * level. Register, waveform and filter are not counted. Pure.
 */
export function tuneLift(layerGainSum: number, attackSeconds: number, noteSeconds: readonly number[]): number {
  const reach =
    attackSeconds > 0 && noteSeconds.length > 0
      ? noteSeconds.reduce((sum, seconds) => sum + Math.min(1, seconds / attackSeconds), 0) / noteSeconds.length
      : 1;
  const level = layerGainSum * reach;
  if (!(level > 0)) return TUNE_LIFT_MAX_GAIN;
  return Math.min(TUNE_LIFT_MAX_GAIN, Math.max(1, TUNE_LIFT_REFERENCE / level));
}

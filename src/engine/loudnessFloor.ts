/**
 * The two lifts a voice level gives a robot's bus (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.5, backlog 96), in dB.
 * The level is `voiceLevel.ts`'s; this module knows only levels: the floor, the cap and the margin. Pure: no store, no
 * clock, no Tone. A lift is never under 0 dB and never over `LOUDNESS_LIFT_MAX_DB`.
 */
import { LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB } from './audioEngine/headroom';

/** `value` held to [0, the cap]; NaN reads as 0. */
function clampLift(value: number): number {
  return Number.isNaN(value) ? 0 : Math.min(LOUDNESS_LIFT_MAX_DB, Math.max(0, value));
}

/** The floor's lift for a voice level (Volume at 100 %): the distance up to the floor, 0 at it or over it, never over
 *  the cap. A NaN level lifts nothing. */
export function floorLiftDb(level: number): number {
  return clampLift(LOUDNESS_FLOOR_LKFS - level);
}

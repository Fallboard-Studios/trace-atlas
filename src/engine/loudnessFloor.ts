/**
 * The lift a voice level gives a robot's bus (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, backlog 96), in dB. The level
 * is `voiceLevel.ts`'s; this module knows only levels: the floor and the cap. Pure: no store, no clock, no Tone. A lift
 * is never under 0 dB and never over `LOUDNESS_LIFT_MAX_DB`.
 */
import { LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB, SEAT_LEAD_MARGIN_DB, SINGER_MARGIN_DB } from './audioEngine/headroom';

/** `value` held to [0, the cap]; NaN reads as 0. */
function clampLift(value: number): number {
  return Number.isNaN(value) ? 0 : Math.min(LOUDNESS_LIFT_MAX_DB, Math.max(0, value));
}

/** The floor's lift for a voice level (Volume at 100 %): the distance up to the floor, 0 at it or over it, never over
 *  the cap. A NaN level lifts nothing. */
export function floorLiftDb(level: number): number {
  return clampLift(LOUDNESS_FLOOR_LKFS - level);
}

/**
 * The lead's lift over its own chairs (docs/specs/COMPANY_MELODY.md §1.6, A14; the parts bin's singerLiftDb shape), in
 * dB: SEAT_LEAD_MARGIN_DB over the loudest of `chairLevels`, from `leadLevel`, never under the lead's own `floorLift`
 * and never over the cap. A NaN chair level is passed over; with no chair level left (the loudest of none is −Infinity)
 * or a NaN lead level (clampLift reads NaN as 0) it is the floor lift. Levels are in dB, by voice: the lead's voice
 * level, each chair's voice level with its floor lift in (the engine reads them). Volume is not in them: it is the
 * user's, on top of the lift.
 */
export function leadLiftDb(leadLevel: number, chairLevels: readonly number[], floorLift: number): number {
  const loudest = Math.max(...chairLevels.filter((level) => !Number.isNaN(level)));
  return Math.max(clampLift(floorLift), clampLift(loudest + SEAT_LEAD_MARGIN_DB - leadLevel));
}

/**
 * The tune's singer's lift over the other robots out (docs/specs/THE_SINGER.md §1.16), in `leadLiftDb`'s shape, in dB:
 * SINGER_MARGIN_DB over the loudest of `otherLevels`, from `singerLevel`, never under the singer's own `floorLift` and
 * never over the cap. A NaN other level is passed over; with none left (the loudest of none is −Infinity) or a NaN
 * singer level it is the floor lift. Levels are in dB, by voice: the singer's voice level, each other robot's voice
 * level with the lift it has in (the engine reads them). Volume is not in them: it is the user's, on top of the lift.
 */
export function singerLiftDb(singerLevel: number, otherLevels: readonly number[], floorLift: number): number {
  const loudest = Math.max(...otherLevels.filter((level) => !Number.isNaN(level)));
  return Math.max(clampLift(floorLift), clampLift(loudest + SINGER_MARGIN_DB - singerLevel));
}

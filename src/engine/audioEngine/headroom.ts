/**
 * Roadmap 54 Output Headroom (docs/specs/OUTPUT_HEADROOM.md): two fixed pieces that keep the master output under
 * full scale out of the box. A trim on every robot's bus gain brings the fleet's sum down before the chain, and a
 * soft ceiling at the chain's end bounds what leaves it. Neither is stored, seeded, saved, shared or shown; the
 * seeded Compressor and Limiter stay the user's and stop being the last line.
 */
import { volumePositionToGain } from './volumeTaper';

/** Fixed trim on every robot bus, so twelve robots at the seeded Volumes sum below 0 dBFS with room for the EQ. It is
 *  folded into the bus gain rather than placed at the chain entry because the five room sends tap off the bus: a trim
 *  there scales each robot's dry and wet alike, so every balance the seed and the user set stays put and only the
 *  level moves. Tuned once by `npm run perf:level` (docs/specs/OUTPUT_HEADROOM.md §5.2); not seeded, not a setting. */
export const HEADROOM_TRIM_DB = -12;
export const HEADROOM_TRIM_GAIN = 10 ** (HEADROOM_TRIM_DB / 20);

/** Monitor Mode's Highlight (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2, assumption A1): while a highlighted robot
 *  is sounding, every other robot's bus gain is multiplied by this, one dip whatever the count. Crawford's ear gate
 *  names the number. */
export const HIGHLIGHT_DIP_DB = -10;
export const HIGHLIGHT_DIP_GAIN = 10 ** (HIGHLIGHT_DIP_DB / 20);

/** The singer's room under the dev server's `?pin=sing:<n>` (docs/tasks/THE_SINGER.md, before Gate T): every robot but
 *  the pinned singer, companies and freelancers alike, has its bus gain multiplied by this for the whole session.
 *  Crawford, 2026-12-12: "the tune singing robots don't stand out enough, particularly on faster themes like shatter";
 *  his number, 3 dB. A stand-in until the `room` slice's singer lift. */
export const SINGER_ROOM_DIP_DB = -3;
export const SINGER_ROOM_DIP_GAIN = 10 ** (SINGER_ROOM_DIP_DB / 20);

/** How much further each robot of the band out beyond the first takes the dip down, in dB (Crawford, 2026-12-17: "very
 *  piercing and busy bands will overshadow the lead"; his example, an interval of 1 dB). One robot out beside the
 *  singer sits SINGER_ROOM_DIP_DB down, two sit one step further, three two. */
export const SINGER_ROOM_DIP_STEP_DB = 1;

/** The dip, in dB (under 0), every robot of the band takes while the tune sounds, for `bandOut` robots of it out beside
 *  the singer and the added part: SINGER_ROOM_DIP_DB for one, a SINGER_ROOM_DIP_STEP_DB more for each further. None
 *  (or a count that is not a whole number over 0) reads as one. */
export function singerRoomDipDb(bandOut: number): number {
  const further = Number.isFinite(bandOut) ? Math.max(0, Math.floor(bandOut) - 1) : 0;
  return SINGER_ROOM_DIP_DB - further * SINGER_ROOM_DIP_STEP_DB;
}

/** The voice level's note length (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3, F3): the everyday reading over a note's
 *  first second. Chosen on the 2026-11-30 run: 1 s followed the own melody best (4.3 LU sd). */
export const FLOOR_NOTE_SECONDS = 1;

/** What puts the voice level in the probe's units (`npm run perf:loudness`, K-weighted gated loudness with Volume at
 *  100 %), so the floor reads as an LKFS figure (spec F2). Set 2026-12-01 by the built probe's full run (121 worlds at
 *  70 BPM, the fleet after the seed rule), the own melody's at 1 s: the first cut (−14.4, the 2026-11-30 throwaway
 *  run) read +0.04 off it. */
export const OWN_LEVEL_OFFSET_DB = -14.36;

/** The loudness floor (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, F6): a robot whose voice level is under it has its
 *  bus raised by the difference. A fixed level in the probe's units with Volume at 100 %, not a place in the robot's
 *  world, so one robot's lift never moves with another's settings: 3.5 LU under the median seeded robot (−22.5) on the
 *  2026-11-30 run, about its 25th percentile. Kept at Gate A (Crawford, 2026-12-01: "keep them all"). */
export const LOUDNESS_FLOOR_LKFS = -26;

/** The most any lift raises a bus (spec §1.4, F7): feature B's cap. On the 2026-11-30 run a higher one bought under half
 *  a point of the tail. Kept at Gate A (Crawford, 2026-12-01). */
export const LOUDNESS_LIFT_MAX_DB = 12;

/** How far a company's lead sits over the loudest of its own chairs (docs/specs/COMPANY_MELODY.md §1.6; roadmap 99):
 *  Crawford's "about 3 dB", the C branch's singer margin carried over. leadLiftDb reads it. */
export const SEAT_LEAD_MARGIN_DB = 3;

/** How far the tune's singer sits over the loudest other robot out on its bar (docs/specs/THE_SINGER.md §1.16; roadmap
 *  103): the lead's margin, kept as its own number so the two can move apart. `singerLiftDb` reads it. */
export const SINGER_MARGIN_DB = 3;

/** How much of its Volume a robot of a group behind is read at (docs/specs/HOW_BUSY.md §1.9; Crawford's answer to Q3):
 *  its slider position times this, before the taper. On the taper that is 10 dB down at full Volume, 6.5 to 8.5 dB on
 *  a seeded robot (65 to 85 %). The slider does not move and nothing is saved. */
export const BEHIND_VOLUME = 0.75;

/** A robot's live bus gain for a Volume slider position: the shared taper, then the trim. The master slider uses
 *  the taper alone and keeps unity at 1. */
export function robotBusGain(position: number): number {
  return volumePositionToGain(position) * HEADROOM_TRIM_GAIN;
}

/** Where the output ceiling stops being the identity (about −3 dBFS). Below it the ceiling passes the signal
 *  bit-exact; above it a tanh approaches, and never reaches, full scale: an input of 1.0 leaves at 0.93
 *  (−0.65 dBFS), and the WaveShaper node clamps any larger input to that end of the curve. Checkpoint A's ear may
 *  move it (spec §5.5). */
export const CEILING_KNEE = 0.7;

/** Entries in the ceiling's WaveShaper curve, spread evenly over the input range [−1, 1]. Odd, so index (n−1)/2 is
 *  exactly x = 0 and silence stays silence; the linear region is exact under the node's interpolation at any length. */
export const CEILING_CURVE_LENGTH = 4097;

/** Below the knee the ceiling is the identity; above it a tanh that approaches, and never reaches, full scale. Odd and
 *  smooth at the knee (the tanh leaves it at slope 1), so it adds no DC and no kink. */
export function softCeiling(x: number, knee: number = CEILING_KNEE): number {
  const a = Math.abs(x);
  if (a <= knee) return x;
  const room = 1 - knee;
  return Math.sign(x) * (knee + room * Math.tanh((a - knee) / room));
}

/** `softCeiling` sampled for a WaveShaper: entry i is the output for input `2i / (length − 1) − 1`. */
export function softCeilingCurve(
  length: number = CEILING_CURVE_LENGTH,
  knee: number = CEILING_KNEE
): Float32Array {
  const curve = new Float32Array(length);
  for (let i = 0; i < length; i++) curve[i] = softCeiling((2 * i) / (length - 1) - 1, knee);
  return curve;
}

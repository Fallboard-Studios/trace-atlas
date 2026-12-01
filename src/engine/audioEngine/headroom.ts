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

/** The world tune (docs/specs/WORLD_MELODY.md §1.14, A20, A21): while a measure has a lead, every other robot's bus
 *  gain is multiplied by the dip; for the tune's bars of a statement in the clear, by the clear level. A robot under
 *  one of these and a Highlight takes the deeper of the two, never their product. First cuts: Crawford's ear names the
 *  numbers (Gate B). */
export const TUNE_DIP_DB = -4;
export const TUNE_DIP_GAIN = 10 ** (TUNE_DIP_DB / 20);
export const TUNE_CLEAR_DB = -12;
export const TUNE_CLEAR_GAIN = 10 ** (TUNE_CLEAR_DB / 20);

/** The singer's lift (Crawford, 2026-11-30: quiet robots were silent even on the tune): a singer's bus is raised until
 *  its layer-gain sum, times how far its attack climbs on its sung notes, reaches the reference — about the 75th
 *  percentile of seeded layer-gain sums at full level — never by more than the cap. First cuts, untuned by ear. */
export const TUNE_LIFT_REFERENCE = 1.8;
export const TUNE_LIFT_MAX_DB = 12;
export const TUNE_LIFT_MAX_GAIN = 10 ** (TUNE_LIFT_MAX_DB / 20);

/** The voice level's note lengths (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3, F3): the everyday reading over a note's
 *  first second, and a singer's over two, since `singersTune` ties the tune's short notes away. Chosen on the
 *  2026-11-30 run: 1 s followed the own melody best (4.3 LU sd), 2 s the tune (2.3). */
export const FLOOR_NOTE_SECONDS = 1;
export const TUNE_NOTE_SECONDS = 2;

/** What puts each voice level in the probe's units (`npm run perf:loudness`, K-weighted gated loudness with Volume at
 *  100 %), so the floor reads as an LKFS figure (spec F2). First cuts from the 2026-11-30 throwaway run, the own
 *  melody's at 1 s and the tune's at 2 s; Task 7's run of the built probe sets them. */
export const OWN_LEVEL_OFFSET_DB = -14.4;
export const SUNG_LEVEL_OFFSET_DB = -16.1;

/** The loudness floor (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, F6): a robot whose voice level is under it has its
 *  bus raised by the difference. A fixed level in the probe's units with Volume at 100 %, not a place in the robot's
 *  world, so one robot's lift never moves with another's settings: 3.5 LU under the median seeded robot (−22.5) on the
 *  2026-11-30 run, about its 25th percentile. First cut; Gate A reads it. */
export const LOUDNESS_FLOOR_LKFS = -26;

/** The most any lift raises a bus (spec §1.4, F7): feature B's cap. On the 2026-11-30 run a higher one bought under half
 *  a point of the tail. */
export const LOUDNESS_LIFT_MAX_DB = 12;

/** How far over the loudest other robot, as it sounds this measure, a singer of the world's tune is lifted (spec §1.5,
 *  F9; Crawford, 2026-11-30: "i still want the melody to be louder than the rest"). First cut; Gate A reads it. */
export const TUNE_SINGER_MARGIN_DB = 3;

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

// ========================================
// THE STAGE CUES (backlog 84; renamed from the station fade system, roadmap 107)
// ========================================
// The music's time reaches the robots' pictures here (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13, §1.5 step 3). A '16n'
// tick that, for each robot:
// - **The Solo's cancel** (§1.7: Solo beats the dock). A soloed robot with an exit fade recorded has it cancelled,
//   whatever its docking: mid-fade while Recalled, or once Docked or Undocking after an exit that faded, whose record
//   would hold its bus at 0. Taking the Solo off starts nothing: the exit was rolled, and the dock silences it.
// - **The exit's roll** (§1.13 step 1). On the first tick that sees a Recalled robot's last bar (measure hold − 1) with
//   EXIT_FADE_MIN_STEPS sixteenths or more left to the bar line (inclusive), its exit is rolled, once per bar line from
//   the seed: under EXIT_FADE_ODDS it fades to the bar line (AudioEngine.scheduleExitFade, not for a soloed robot);
//   otherwise it plays to the end, its last note ringing out on its own release. Every robot leaving on one bar line
//   shares the roll. The fade is the sound's alone: nothing moves with it.
// - **Going home** (§1.13 step 3). A Docked robot still in view, not already going home, is sent home
//   (workLoop.goHome) with the seconds until its hold's bar line is heard, its own seeded pause, and its own draw of
//   whether it swims off the other way (§1.14 step 4). A Docked robot keeps its hold, the bar line it was due to dock on
//   (robotSystems.ts, roadmap 107 Task 24j1).
// - **The slide out** (§1.5 step 3, §1.6, §1.14). An Undocking robot still 'offstage' is cued to slide out by the time
//   its entrance is heard (workLoop.emergeOnBar), with its own seeded spread: how long it waits hidden and how far it
//   comes. One still in view and going home is called back by the same cue (§1.13 step 6, roadmap 107 Task 24k): it
//   stops where it is, lit by the time its entrance is heard.
//
// A transport callback, so it may call both the engine and the loop; the loop never calls the engine (Strict
// Separation). Started and stopped beside the work loop (worldTransition.ts). Its own records are the repeat's id and
// the hold each robot's exit was rolled for, runtime only and cleared with the tick: whether a fade has started is the
// engine's fade record, and whether a robot is going home the loop's.

// ========================================
// IMPORTS
// ========================================
import Alea from 'alea';

import { emergeOnBar, goHome, goingHome, type SlideSpread } from './workLoop';
import type { LeaveTo } from './siteAndSpot';
import { AudioEngine } from '../engine/AudioEngine';
import { cancelSchedule, getTickSeconds, positionAt, scheduleRepeat } from '../engine/beatClock';
import { useLocaleStore } from '../stores/localeStore';
import {
  BEATS_PER_MEASURE, EXIT_FADE_MIN_STEPS, EXIT_FADE_ODDS, GO_HOME_PAUSE_MAX_SECONDS, LEAVE_OTHER_WAY_ODDS,
} from '../constants';
import { DockingState } from '../types/Robot';

// ========================================
// STATE
// ========================================

let scheduleId: string | null = null;

/** Robot id → the hold its exit was rolled for (spec §1.13 step 1: rolled on the first tick of the last bar), so a Solo
 *  that comes off later in the bar, or after cancelling the fade, starts none. A later hold is rolled afresh. */
const rolled = new Map<string, number>();

const SIXTEENTHS_PER_MEASURE = BEATS_PER_MEASURE * 4;

// ========================================
// THE DRAWS
// ========================================

/** Whether the exit on bar line `hold` fades (spec §1.13 step 1): one draw per bar line, so robots leaving together fade
 *  or play out together, and a thinning fade's groups, on different bar lines, roll apart. */
function exitFades(localeId: string, hold: number): boolean {
  return Alea(`${localeId}:exit-fade:${hold}`)() < EXIT_FADE_ODDS;
}

/** A robot going home's own pause after its bar line, in seconds (spec §1.13 step 3): a group docked together leaves
 *  one by one. Exported so the loop sim draws the same. */
export function goHomePause(localeId: string, robotId: string, hold: number): number {
  return Alea(`${localeId}:go-home:${robotId}:${hold}`)() * GO_HOME_PAUSE_MAX_SECONDS;
}

/** Whether a robot going home swims off the other way (spec §1.14 step 4): its own draw, beside its pause, from a key of
 *  its own, so no other draw moves. Exported so the loop sim draws the same. */
export function leavesOtherWay(localeId: string, robotId: string, hold: number): boolean {
  return Alea(`${localeId}:leave-way:${robotId}:${hold}`)() < LEAVE_OTHER_WAY_ODDS;
}

/** A robot going home's band spot draw (spec §1.17 step 1): `along`, then `depth`, each in [0, 1), from a key of its own,
 *  so the pause and the other way draw as before. Exported so the loop sim draws the same. */
export function leaveTo(localeId: string, robotId: string, hold: number): LeaveTo {
  const draw = Alea(`${localeId}:leave-to:${robotId}:${hold}`);
  const along = draw();
  return { along, depth: draw() };
}

/** A robot coming back's slide out spread (spec §1.14 step 1): `wait`, then `reach`, each in [0, 1), from its own key,
 *  so a group entering on one bar line starts and stops apart; and its stop-off's `to` (spec §1.16 step 1), `x` then
 *  `y`, from a key of its own, so `wait` and `reach` draw as before. Exported so the loop sim draws the same. */
export function slideOutSpread(localeId: string, robotId: string, hold: number): SlideSpread {
  const draw = Alea(`${localeId}:slide-out:${robotId}:${hold}`);
  const wait = draw();
  const reach = draw();
  const drawTo = Alea(`${localeId}:slide-to:${robotId}:${hold}`);
  const x = drawTo();
  return { wait, reach, to: { x, y: drawTo() } };
}

// ========================================
// THE TICK
// ========================================

function onTick(localeId: string, time: number): void {
  const at = positionAt(time);
  const tick = getTickSeconds(time);
  if (!at || tick === undefined) return;
  const left = SIXTEENTHS_PER_MEASURE - (at.step - 1);
  const robots = useLocaleStore.getState().getLocaleById(localeId)?.robots ?? [];
  const lead = AudioEngine.secondsUntilHeard(time);

  for (const robot of robots) {
    const hold = robot.dockingHoldUntilMeasure;
    const soloed = robot.audioMode === 'solo';
    // The Solo's cancel (spec §1.7): a soloed robot is heard whatever its docking, so a recorded fade goes, mid-fade or
    // long over, timed at the tick (no untimed ramp inside a Transport callback).
    if (soloed && AudioEngine.hasExitFade(robot.id)) AudioEngine.cancelExitFade(robot.id, time);
    if (robot.docking === DockingState.Recalled && hold !== undefined) {
      // The exit's roll (spec §1.13 step 1). On the first tick of the last bar with half a measure or more left, the
      // exit is rolled: a robot not soloed fades now if the bar line's roll says so, ending on the bar line. First seen
      // with less left, it plays to the end.
      const fading = AudioEngine.hasExitFade(robot.id);
      if (!fading && at.measure === hold - 1 && left >= EXIT_FADE_MIN_STEPS && rolled.get(robot.id) !== hold) {
        rolled.set(robot.id, hold);
        if (!soloed && exitFades(localeId, hold)) AudioEngine.scheduleExitFade(robot.id, time, left * tick);
      }
    }
    // Going home (spec §1.13 step 3). A Docked robot keeps its hold, the bar line it was due to dock on (Task 24j1): the
    // seconds until it is heard, 0 for a robot first seen later, and the pause, the other way and the band spot (§1.14
    // step 4, §1.17 step 1) its bar line draws. As heard: the tick runs a lead
    // ahead of its audio, so the robot waits for its last note to leave the speakers. One with no hold (built by hand,
    // or placed Docked and shown) is timed from the bar line this tick's measure began on, so it is never left in view.
    if (robot.docking === DockingState.Docked && robot.activity !== 'offstage' && !goingHome(robot.id)) {
      const barLine = hold ?? at.measure;
      const seconds = Math.max(0, (barLine * SIXTEENTHS_PER_MEASURE - at.sixteenth) * tick + lead);
      goHome(
        robot.id, seconds, goHomePause(localeId, robot.id, barLine), leavesOtherWay(localeId, robot.id, barLine),
        leaveTo(localeId, robot.id, barLine),
      );
    }
    // The slide out (spec §1.5 step 3, §1.6): an Undocking robot still 'offstage', or still in view going home (called
    // back, §1.13 step 6), is told the seconds until its entrance, the hold's bar line, is heard. Seen on the Undocking
    // bar's own tick or the one after (§1.1), the seconds count from the tick that sees it, so the slide, or the power-up
    // where a called-back robot stops, ends on the entrance as heard either way. The loop writes 'emerging' as the slide
    // starts, or stops the robot going home, so the cue is sent once; nothing here sounds for the robot. A slide out takes
    // its spread (§1.14 step 1); a call back has no slide and takes none.
    if (robot.docking === DockingState.Undocking && hold !== undefined) {
      const seconds = (hold * SIXTEENTHS_PER_MEASURE - at.sixteenth) * tick + lead;
      if (robot.activity === 'offstage') emergeOnBar(robot.id, seconds, slideOutSpread(localeId, robot.id, hold));
      else if (goingHome(robot.id)) emergeOnBar(robot.id, seconds);
    }
  }
}

// ========================================
// LIFECYCLE
// ========================================

/** Start the '16n' tick for `localeId`. Idempotent: a no-op while it runs. */
export function startStageCues(localeId: string): void {
  if (scheduleId !== null) return;
  rolled.clear();
  scheduleId = scheduleRepeat('16n', (time) => onTick(localeId, time));
}

/** Stop the tick. Idempotent. A fade in flight keeps going: the engine's records go with its own teardown (killAll), the
 *  robot's next Active landing, or a Solo once the tick runs again (cancelExitFade). A robot going home goes on with the
 *  loop until stopWorkLoop. */
export function stopStageCues(): void {
  if (scheduleId === null) return;
  cancelSchedule(scheduleId);
  scheduleId = null;
  rolled.clear();
}

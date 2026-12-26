// ========================================
// THE STAGE CUES (backlog 84; renamed from the station fade system, roadmap 107)
// ========================================
// A homebound robot fades out to the bar line (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.2 step 3, §1.4). The work
// loop's `leave` leaves an arriving robot just short of cover, 'hiding'; this '16n' tick decides when it goes in. With
// half a measure or more left to the bar (EXIT_FADE_MIN_STEPS sixteenths, inclusive) its fade starts on the tick that
// sees it; with less it holds, still playing, and the bar-line tick starts it over the whole measure. Either way the
// engine's ramp (AudioEngine.scheduleExitFade) and the loop's slide behind cover (workLoop.hideOnBar) run over the same
// seconds and end on the bar line, where the slide's end writes 'offstage'. Each tick it also tells the loop when the
// tick before every Recalled robot's last bar runs, its deadline to be 'hiding' (workLoop.lastBarIn;
// docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, §1.5), and cues every Undocking robot still 'offstage' to slide out by the
// time its entrance is heard (workLoop.emergeOnBar; §1.5 step 3, §1.6).
//
// A transport callback, so it may call both the engine and the loop; the loop never calls the engine (Strict
// Separation). Started and stopped beside the work loop (worldTransition.ts). No record of its own beyond the repeat's
// id: whether a hide has started is read where it is kept, the engine's fade record and the loop's running slide.

// ========================================
// IMPORTS
// ========================================
import { emergeOnBar, hideOnBar, lastBarIn, slideRunning } from './workLoop';
import { AudioEngine } from '../engine/AudioEngine';
import { cancelSchedule, getTickSeconds, positionAt, scheduleRepeat } from '../engine/beatClock';
import { useLocaleStore } from '../stores/localeStore';
import { BEATS_PER_MEASURE, EXIT_FADE_MIN_STEPS } from '../constants';
import { DockingState } from '../types/Robot';

// ========================================
// STATE
// ========================================

let scheduleId: string | null = null;

const SIXTEENTHS_PER_MEASURE = BEATS_PER_MEASURE * 4;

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
    // The last bar's time (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, §1.5 step 1): the seconds until the tick before the
    // hold's last bar (measure hold − 1) runs, told every tick whatever the robot is doing, so a tempo change reaches the
    // loop on the next sixteenth. Below zero once that tick has run. As the tick runs, not as heard (no lead): a robot
    // just short of cover by then is 'hiding' when the last bar's own tick runs, which starts its fade over the whole bar;
    // the tick of margin covers a frame's jitter between the loop's clock and the transport's.
    if (robot.docking === DockingState.Recalled && robot.dockingHoldUntilMeasure !== undefined) {
      lastBarIn(robot.id, ((robot.dockingHoldUntilMeasure - 1) * SIXTEENTHS_PER_MEASURE - 1 - at.sixteenth) * tick);
    }
    // The slide out (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.5 step 3, §1.6): an Undocking robot still 'offstage' is told
    // the seconds until its entrance, the hold's bar line, is heard. Seen on the Undocking bar's own tick or the one
    // after (§1.1), the seconds count from the tick that sees it, so the slide ends on the entrance as heard either way.
    // The loop writes 'emerging' as the slide starts, so the cue is sent once; nothing here sounds for the robot.
    if (robot.docking === DockingState.Undocking && robot.activity === 'offstage' && robot.dockingHoldUntilMeasure !== undefined) {
      emergeOnBar(robot.id, (robot.dockingHoldUntilMeasure * SIXTEENTHS_PER_MEASURE - at.sixteenth) * tick + lead);
    }
    if (robot.activity !== 'hiding') continue;
    const soloed = robot.audioMode === 'solo';
    // A hide has started while the engine holds the robot's fade (gone at every Active landing) or the loop runs its
    // slide (finished at 'offstage', or killed at the end of a reverse). Not remembered here: a record of this system's
    // own went stale when a robot left and re-entered 'hiding' between two ticks (the reverse of a turn-back ending at
    // its spot while recalled again), and it then held there for ever (review R1).
    const fading = AudioEngine.hasExitFade(robot.id);
    if (fading && soloed) AudioEngine.cancelExitFade(robot.id, time); // a Solo mid-fade: heard at its regular volume (spec §1.5)
    if (fading || slideRunning(robot.id) || left < EXIT_FADE_MIN_STEPS) continue; // started, or the hold
    // The door (roadmap 94, docs/specs/COMPANIES_TOGETHER_ON_JOURNEY_TURNS.md §1.11, kept by the song form): a Recalled
    // robot's fade ends on its hold's bar line, the one after its exit, so before the hold's last bar (measure hold − 1)
    // it waits at its port, still playing. Inside that bar, and from the hold on, the rule above stands.
    if (robot.docking === DockingState.Recalled && robot.dockingHoldUntilMeasure !== undefined && at.measure < robot.dockingHoldUntilMeasure - 1) {
      continue;
    }
    const seconds = left * tick;
    if (!soloed) AudioEngine.scheduleExitFade(robot.id, time, seconds);
    // The tick runs a lookahead ahead of its audio: the slide, which starts now, runs on until the fade is heard to end.
    hideOnBar(robot.id, seconds + lead);
  }
}

// ========================================
// LIFECYCLE
// ========================================

/** Start the '16n' tick for `localeId`. Idempotent: a no-op while it runs. */
export function startStageCues(localeId: string): void {
  if (scheduleId !== null) return;
  scheduleId = scheduleRepeat('16n', (time) => onTick(localeId, time));
}

/** Stop the tick. Idempotent. A hide in flight keeps its fade and its slide: the engine's records go with its own
 *  teardown (killAll) or the robot's next Active landing (cancelExitFade); the loop's slides go with stopWorkLoop. */
export function stopStageCues(): void {
  if (scheduleId === null) return;
  cancelSchedule(scheduleId);
  scheduleId = null;
}

// ========================================
// IMPORTS
// ========================================
import { DockingState } from '../types/Robot';
import type { Robot } from '../types/Robot';
import useLocaleStore from '../stores/localeStore';
import { useAudioStore } from '../stores/audioStore';
import { subscribeToMeasure, getCurrentMeasure } from '../engine/beatClock';
import { AudioEngine } from '../engine/AudioEngine';
import { onLifecycleChange } from './workLoop';
import { worldKeyOf } from '../utils/worldKey';
import { getSongPin } from '../utils/debugParams';
import { entranceOf, forecast, openSong, runEnd, spellOf, stepSong, type SongEnv } from '../engine/songForm';
import { currentSongBands } from '../data/bands/loadingContext';
import type { LaidSection, SongState } from '../types/song';
import {
  BATTERY_CRITICAL_THRESHOLD,
  BATTERY_FULL_THRESHOLD,
  BATTERY_EASE_SHARE,
  BEATS_PER_MEASURE,
  RECALL_LEAD_SECONDS,
} from '../constants';

// ========================================
// MODULE STATE
// ========================================
let lifecycleUnsubscribe: (() => void) | null = null;

// ========================================
// BATTERY / DOCKING TICK
// ========================================

/**
 * Begin the Recalled hold, until `holdUntil` (the step's: the bar line after the robot's exit). The visual
 * consequence (the work loop sends it home) is the onLifecycleChange seam's — this writes docking state only
 * (Phase 43, spec §1.1).
 */
function beginRecall(localeId: string, robotId: string, holdUntil: number | undefined): void {
  useLocaleStore.getState().updateRobot(localeId, robotId, {
    docking: DockingState.Recalled,
    dockingHoldUntilMeasure: holdUntil,
  });

  onLifecycleChange(localeId, robotId, 'recalled');
}

/** Begin the Undocking hold, until `holdUntil` (the step's: the robot's entrance). */
function beginUndocking(localeId: string, robotId: string, holdUntil: number | undefined): void {
  useLocaleStore.getState().updateRobot(localeId, robotId, {
    docking: DockingState.Undocking,
    dockingHoldUntilMeasure: holdUntil,
  });
}

// ========================================
// PURE LIFECYCLE STEP (World Clock, docs/specs/WORLD_CLOCK_DETERMINISTIC_LIFECYCLE_REPLAY.md)
// ========================================

/** The subset of Robot fields a lifecycle replay reads or writes -- deliberately narrower than
 *  Robot itself. No job and no job-scoring fields (Phase 43): the job is live visual state the
 *  work loop owns, and nothing the replay computes reads it. No melody either: a docking never
 *  changes one (roadmap 92, docs/specs/MELODY_JOURNEY.md). */
export interface RobotLifecycleSnapshot {
  id: string;
  docking: DockingState;
  batteryLevel: number;
  dockingHoldUntilMeasure?: number;
}

/**
 * Replays fromMeasure+1 .. toMeasure inclusive via stepSongLifecycle (roadmap 97 Task 32), in a tight loop, carrying
 * the song from step to step, at one environment for the whole span (one tempo, as if it had always held) -- zero side
 * effects, zero store access. toMeasure < fromMeasure + 1 hands back the roster and the song it was given. Callers
 * choose fromMeasure (the locale's own createdAtMeasure, per the "always replay from creation" decision) and the song
 * that stood on it; this function doesn't enforce either. The one caller-facing entry point for headless lifecycle
 * replay (kept with no live caller, Q5).
 */
export function replayLifecycle(
  roster: readonly SongLifecycleSnapshot[],
  song: SongState,
  fromMeasure: number,
  toMeasure: number,
  env: SongEnv,
): { roster: readonly SongLifecycleSnapshot[]; song: SongState } {
  let working: { roster: readonly SongLifecycleSnapshot[]; song: SongState } = { roster, song };
  for (let measure = fromMeasure + 1; measure <= toMeasure; measure++) {
    working = stepSongLifecycle(working.roster, working.song, measure, env);
  }
  return working;
}

// ========================================
// THE RECALL LEAD AND THE GAUGE
// ========================================

/** How many measures before its exit a robot is recalled (docs/specs/SONG_FORM.md §1.8): RECALL_LEAD_SECONDS in bars at
 *  `bpm`, rounded up, so the lead is never shorter than the seconds. */
export function recallLeadBars(bpm: number): number {
  return Math.ceil((RECALL_LEAD_SECONDS * bpm) / (BEATS_PER_MEASURE * 60));
}

/** Out: Active or Recalled, so heard in the world (spec §1.8). */
const isOut = (r: Pick<SongLifecycleSnapshot, 'docking'>): boolean =>
  r.docking === DockingState.Active || r.docking === DockingState.Recalled;

/** One measure of a straight line from `level` to `target`, arriving on measure `at` (the gauge, SONG_FORM.md §1.11). */
function stepToward(level: number, target: number, at: number, measure: number): number {
  const remaining = at - measure + 1;
  return remaining <= 1 ? target : level + (target - level) / remaining;
}

/**
 * The gauge's next level (docs/specs/SONG_FORM.md §1.11). Out (the robot's docking at the top of the tick, so Recalled
 * counts until it has landed): a straight line to BATTERY_CRITICAL_THRESHOLD on the bar line after its exit; with no
 * exit, with the bar line after it passed, or once at or under that level (a late member), it loses BATTERY_EASE_SHARE
 * of its level. Home (Undocking included): a straight line to BATTERY_FULL_THRESHOLD on its entrance; with none (no
 * section to come casts it), it gains BATTERY_EASE_SHARE of what is missing. So the level falls every measure out and rises every measure home, and never reaches 0.
 */
function gaugeLevel(level: number, out: boolean, exit: number | undefined, enter: number | undefined, measure: number): number {
  if (out) {
    return exit !== undefined && level > BATTERY_CRITICAL_THRESHOLD && exit + 1 >= measure
      ? stepToward(level, BATTERY_CRITICAL_THRESHOLD, exit + 1, measure)
      : level * (1 - BATTERY_EASE_SHARE);
  }
  return enter !== undefined && enter >= measure
    ? stepToward(level, BATTERY_FULL_THRESHOLD, enter, measure)
    : level + (BATTERY_FULL_THRESHOLD - level) * BATTERY_EASE_SHARE;
}

// ========================================
// THE SONG STEP (roadmap 97, docs/specs/SONG_FORM.md §1.8, §1.9)
// ========================================

/** What the song step reads and writes of a robot (spec §1.9): its docking, battery and hold, its company (the cast
 *  reads it) and its two moves, written again from the form every measure. */
export interface SongLifecycleSnapshot {
  id: string;
  docking: DockingState;
  batteryLevel: number;
  dockingHoldUntilMeasure?: number;
  companyId?: string;
  entersAtMeasure?: number;
  exitsAtMeasure?: number;
}

/**
 * A robot's two moves from the form (docs/specs/HOW_BUSY.md §1.11's table), `sections` the one playing then the
 * forecast. Active, inside its group's spell on the measure: its exit is the last bar of its run. Active, outside any
 * spell: it leaves at once, on an exit it has that is sooner, or the lead from now (a later one is a forecast the bar
 * line proved wrong). Docked, inside its spell: the next measure; else the first bar of its first spell not yet over,
 * later in the section playing before any to come, else none; its exit is spent. Undocking and Recalled keep their
 * hold and their moves.
 */
function writeSongMoves(robot: SongLifecycleSnapshot, sections: readonly LaidSection[], measure: number, lead: number): void {
  const spell = spellOf(sections[0], robot.id);
  const inside = spell !== undefined && spell.from <= measure && measure <= spell.to;
  if (robot.docking === DockingState.Active) {
    robot.exitsAtMeasure = inside ? runEnd(sections, robot.id) : Math.min(robot.exitsAtMeasure ?? Infinity, measure + lead);
  } else if (robot.docking === DockingState.Docked) {
    robot.exitsAtMeasure = undefined;
    robot.entersAtMeasure = inside ? measure + 1 : entranceOf(sections, robot.id, measure);
  }
}

/**
 * One state at most (spec §1.9, today's transitions): Docked begins Undocking the measure before its entrance, held to
 * it; Undocking lands Active on its hold, the entrance spent; Active is Recalled the lead before its exit, held to the
 * bar line after it; Recalled lands Docked on its hold, the exit spent and the hold kept, the bar line it was due to
 * dock on, which the stage cues time its going home from (roadmap 107 Task 24j1, docs/specs/ROBOTS_OUT_OF_SIGHT.md
 * §1.13 step 3). A Docked robot's hold is no deadline: the Undocking turn writes its entrance over it. A hold is never
 * nearer than the next measure.
 */
function stepSongDocking(robot: SongLifecycleSnapshot, measure: number, lead: number): void {
  const held = robot.dockingHoldUntilMeasure !== undefined && measure < robot.dockingHoldUntilMeasure;
  switch (robot.docking) {
    case DockingState.Docked:
      if (robot.entersAtMeasure !== undefined && measure >= robot.entersAtMeasure - 1) {
        robot.docking = DockingState.Undocking;
        robot.dockingHoldUntilMeasure = Math.max(robot.entersAtMeasure, measure + 1);
      }
      break;
    case DockingState.Undocking:
      if (held) break;
      robot.docking = DockingState.Active;
      robot.dockingHoldUntilMeasure = undefined;
      robot.entersAtMeasure = undefined;
      break;
    case DockingState.Active:
      if (robot.exitsAtMeasure !== undefined && measure >= robot.exitsAtMeasure - lead) {
        robot.docking = DockingState.Recalled;
        robot.dockingHoldUntilMeasure = Math.max(robot.exitsAtMeasure + 1, measure + 1);
      }
      break;
    case DockingState.Recalled:
      if (held) break;
      robot.docking = DockingState.Docked;
      robot.exitsAtMeasure = undefined; // the hold is kept: going home is timed from it (roadmap 107 Task 24j1)
      break;
  }
}

/**
 * One measure of the docking machine for a whole roster when the song form decides who is out (spec §1.8, §1.9). Pure:
 * a working copy in roster order, no store and no clock. The song moves on first (stepSong: the same object inside a
 * section, the next laid out on its bar line); then the forecast is read once, each robot's two moves are written from
 * the section playing and the sections to come, each robot moves at most one state, and each battery steps today's
 * gauge on those moves (gaugeLevel: 10 on the bar line after the exit, 100 on the entrance). Returns the roster and the
 * song at `measure`; neither input is changed.
 */
export function stepSongLifecycle(
  roster: readonly SongLifecycleSnapshot[],
  song: SongState,
  measure: number,
  env: SongEnv,
): { roster: SongLifecycleSnapshot[]; song: SongState } {
  const working = roster.map((r) => ({ ...r }));
  const now = stepSong(song, measure, env, working);
  const sections = [now.section, ...forecast(now, env, working)];
  const lead = recallLeadBars(env.bpm);
  for (const robot of working) writeSongMoves(robot, sections, measure, lead);
  // The gauge reads each robot as it stood at the top of the tick, with the moves the form has just written: a robot
  // landing this tick is still finishing the phase it was in, so it lands on its target exactly (spec §1.11).
  const top = working.map((r) => ({ out: isOut(r), exit: r.exitsAtMeasure, enter: r.entersAtMeasure }));
  for (const robot of working) stepSongDocking(robot, measure, lead);
  working.forEach((robot, i) => {
    robot.batteryLevel = gaugeLevel(robot.batteryLevel, top[i].out, top[i].exit, top[i].enter, measure);
  });
  return { roster: working, song: now };
}

/** Builds this robot's SongLifecycleSnapshot from live store state: every field the song step reads or writes. */
export function toLifecycleSnapshot(robot: Robot): SongLifecycleSnapshot {
  return {
    id: robot.id,
    docking: robot.docking,
    batteryLevel: robot.batteryLevel,
    dockingHoldUntilMeasure: robot.dockingHoldUntilMeasure,
    companyId: robot.companyId,
    entersAtMeasure: robot.entersAtMeasure,
    exitsAtMeasure: robot.exitsAtMeasure,
  };
}

/**
 * One measure's worth of Battery/Docking evaluation for every robot in a locale. Pure with
 * respect to its inputs (measure is passed in, not read from BeatClock directly) so tests can
 * drive it without a real transport — see startRobotLifecycle for the BeatClock-wired entry
 * point.
 *
 * Delegates the docking arithmetic to stepSongLifecycle (roadmap 97: the song form decides who is out), handed the
 * locale's song, the live tempo (useAudioStore, as the work loop reads it), the world's key (worldKeyOf on the
 * locale's coordinates), the installed theme's song bands (currentSongBands, docs/specs/HOW_BUSY.md §1.3), so a
 * section is laid in the theme loaded on its first bar, and the dev server's `?pin=` (getSongPin,
 * docs/specs/THE_CATALOGUE.md §1.6), so a pinned world steps through the pinned song. A locale with no song (one built by hand) has its opener opened
 * on its createdAtMeasure, and the step catches it up. This function's own job is writing `Locale.song` on the measure
 * a section begins (stepSong hands back the same object inside one), each robot's battery and its two moves, then
 * comparing pre/post snapshots and firing the landing effects (beginRecall/beginUndocking/landOnActive/landOnDocked) exactly where a transition
 * happened. Those write docking + audio only; anything visual goes through the onLifecycleChange seam (Phase 43). The
 * job never enters the comparison: it is live visual state the seam writes, and the replay never reads it.
 */
export function tickRobotLifecycle(localeId: string, measure: number): void {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  if (!locale) return;
  const robots = locale.robots;
  const env: SongEnv = {
    bpm: useAudioStore.getState().bpm,
    worldKey: worldKeyOf(locale.coordinates),
    bands: currentSongBands(),
    pin: getSongPin(),
  };

  const before = robots.map(toLifecycleSnapshot);
  const song = locale.song ?? openSong(locale.createdAtMeasure, env, before);
  const { roster: after, song: now } = stepSongLifecycle(before, song, measure, env);
  // The song moves on before the robots, so a landing effect reads the section that begins on this bar line.
  if (now !== locale.song) useLocaleStore.getState().setLocaleData(localeId, { song: now });

  robots.forEach((robot, i) => {
    const preState = before[i];
    const postState = after[i];

    // The gauge moves every measure (spec §1.11), and the form writes the robot's two moves every measure (§1.9).
    useLocaleStore.getState().updateRobot(localeId, robot.id, {
      batteryLevel: postState.batteryLevel,
      entersAtMeasure: postState.entersAtMeasure,
      exitsAtMeasure: postState.exitsAtMeasure,
    });

    if (preState.docking === postState.docking) return;

    if (preState.docking === DockingState.Active && postState.docking === DockingState.Recalled) {
      beginRecall(localeId, robot.id, postState.dockingHoldUntilMeasure);
    } else if (preState.docking === DockingState.Docked && postState.docking === DockingState.Undocking) {
      beginUndocking(localeId, robot.id, postState.dockingHoldUntilMeasure);
    } else if (preState.docking === DockingState.Undocking && postState.docking === DockingState.Active) {
      landOnActive(localeId, robot.id);
    } else if (preState.docking === DockingState.Recalled && postState.docking === DockingState.Docked) {
      landOnDocked(localeId, robot.id);
    }
  });
}

/** Start the per-measure lifecycle tick for a locale. Idempotent — safe to call
 *  multiple times; only one subscription is active at a time. Mirrors
 *  spawnSystem.ts's former startSpawnScheduler singleton pattern.
 *
 *  Stays on "now" by decision: subscribeToMeasure hands the measure and no
 *  Transport time, because the lifecycle's audio consequences come out of store
 *  subscriptions (audioBudgetSystem.ts) reacting to a semantic state change,
 *  not out of a scheduling call this tick makes. Threading an audio time
 *  through a store `set` would blur that line (docs/specs/BEATCLOCK_TRANSPORT_TIME.md
 *  §1, and the intent docs/intent/beatclock-transport-time.md). */
export function startRobotLifecycle(localeId: string): void {
  if (lifecycleUnsubscribe !== null) {
    return;
  }
  // dockingHoldUntilMeasure arithmetic needs the monotonic measure count — a
  // wrapped one would leave a hold set near the wrap permanently unreachable.
  // BeatClock passes listeners that same real count; read it from getCurrentMeasure()
  // so the tick keeps one source for it.
  lifecycleUnsubscribe = subscribeToMeasure(() => tickRobotLifecycle(localeId, getCurrentMeasure()));
}

/** Stop the per-measure lifecycle tick. Idempotent — safe to call when not running. */
export function stopRobotLifecycle(): void {
  if (lifecycleUnsubscribe === null) {
    return;
  }
  lifecycleUnsubscribe();
  lifecycleUnsubscribe = null;
}

// ========================================
// LANDING EFFECTS
// ========================================

/**
 * Land on Active, which unmutes the robot by itself: the dock's mute is the docking state
 * (robotAudibility.ts's isDockMuted), never `audioMode`, which is the user's Solo/Mute/Highlight
 * and survives the landing (Crawford, 2026-11-11). Then hand the visual side (the work loop: out
 * of the station, or a turn-back) to the onLifecycleChange seam.
 *
 * Voice reservation and melody registration are NOT done here — every robot
 * gets both once, at spawn (spawnSystem.ts's spawnRobot), regardless of
 * docking state. The melody stays put across dock cycles; the voice does not:
 * the Audio Load budget stands a muted robot by, releasing its voice once its
 * last note rings out, and rebuilds it when the robot leaves the station (here)
 * or the user unmutes it, and admits it (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G1).
 */
export function landOnActive(localeId: string, robotId: string): void {
  const robot = useLocaleStore.getState().getRobotById(localeId, robotId);
  if (!robot) return;

  useLocaleStore.getState().updateRobot(localeId, robotId, {
    docking: DockingState.Active,
    dockingHoldUntilMeasure: undefined,
  });

  // An Active robot sounds at its regular volume: its station fade, if one is live, ramps back
  // (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.2 step 5, §1.5). A no-op with no fade.
  AudioEngine.cancelExitFade(robotId);

  onLifecycleChange(localeId, robotId, 'active');
}

/**
 * Land on Docked, which mutes the robot by itself (see landOnActive's comment —
 * the docking state is the dock's mute; `audioMode` stays the user's). A robot
 * soloed in the station is still heard (Solo beats the dock). The melody is
 * untouched: a docking never changes it (roadmap 92, docs/specs/MELODY_JOURNEY.md),
 * so nothing is re-registered with AudioEngine. The hold is kept: the bar line it
 * docked on, which the stage cues time its going home from (roadmap 107 Task 24j1).
 * No position write — the visual side is the onLifecycleChange seam's, called last.
 */
export function landOnDocked(localeId: string, robotId: string): void {
  const robot = useLocaleStore.getState().getRobotById(localeId, robotId);
  if (!robot) return;

  useLocaleStore.getState().updateRobot(localeId, robotId, { docking: DockingState.Docked });

  onLifecycleChange(localeId, robotId, 'docked');
}


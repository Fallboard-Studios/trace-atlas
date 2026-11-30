// ========================================
// THE MELODY REGISTRY (docs/specs/MELODY_JOURNEY.md §1.7; roadmap 92 Tasks 13, 14 and 28)
// ========================================
// What each robot plays: the melody it registered, its entries by step, and its developed entries for the positions
// it read most recently. AudioEngine owns the store reads (which robot, the world key, the bpm band) and hands them in,
// so nothing here reads a store or schedules a note.
import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { journeyAt, robotJourney, type RobotJourney } from '../melodyJourney';
import { calmLimit, developMelody } from '../melodyDevelopment';
import { singersTune, worldTune } from '../worldTune';
import type { TunePresentation, TuneSings } from '../tunePresentation';
import { DEFAULT_NOTE_OCTAVE, TUNE_BARS } from '../../constants';

/** One event a robot plays on a step, as stepNotes reads it. */
export interface MelodyEventEntry {
  robotId: string;
  event: MelodyEvent;
  /** True when this event is the earliest `startStep` within its motif-tiling
   * repeat window (computed once at registration — see registerMelody). */
  isGroupAccent?: boolean;
  /** True when this entry belongs to the substituted click-track melody (registerMelody): a tempo reference
   * is never humanized. */
  clickTrack?: boolean;
  /** The robot's journey level at the step's measure (journeyAt), −1 to 1, for the performance to follow (stepNotes).
   *  Absent at a level of 0: a robot at home, off its journey, or on the click track. */
  level?: number;
  /** The robot's floor in sixteenths (developmentFloor), which a busy level's shorter note is never cut under. Set
   *  with `level`. */
  floor?: number;
  /** True when this entry is the world's tune, sung in place of the robot's own melody (tuneOnStep): a flat lift
   *  over the robot's ordinary velocity, so the tune stands out from a mix of unevenly loud robots. */
  singsTune?: boolean;
}

/** The robot singing the world's tune in a measure (docs/specs/WORLD_MELODY.md §1.12, §1.13). */
export interface TuneLead {
  robotId: string;
  /** The bar of the tune this measure plays, from 0, or null on the bars that are the lead's own. */
  bar: number | null;
  /** A statement in the clear (§1.14): the others sit lower still for it. */
  clear: boolean;
}

/** One robot's part in a measure (docs/specs/WORLD_MELODY_B.md §1.6): what it sings there. */
export interface TunePart {
  robotId: string;
  sings: TuneSings;
}

/** A measure's cast (spec B §1.5, §1.7): the presentation its span is cast as, the robots with a part on the measure
 *  and what each sings, and whether every other robot sits at the clear level. */
export interface MeasureCast {
  presentation: TunePresentation;
  parts: readonly TunePart[];
  clear: boolean;
}

/** What entriesForStep is handed for a measure with a cast (spec B §1.6): the robots with a part and what each sings,
 *  and the measure's palette, which the caller has already read, so nothing here reads the chord table. */
export interface MeasureTune {
  parts: readonly TunePart[];
  palette: readonly string[];
}

/** Entries by step. */
type EntriesByStep = Map<number, MelodyEventEntry[]>;

/** One robot's registration (melody journey Tasks 13, 14): the melody it registered (the click track's while that is
 *  on), the ids of the events carrying the motif accent, the click-track flag, its entries by step, built once here,
 *  its developed entries by step for the positions it read most recently (entriesOnStep), and its entries by step for
 *  the bars of the world's tune it sang most recently (tuneOnStep). */
interface RegisteredRobot {
  melody: MelodyEvent[];
  accented: ReadonlySet<string>;
  clickTrack: boolean;
  byStep: EntriesByStep;
  developed: Map<string, EntriesByStep>;
  tune: Map<string, EntriesByStep>;
}

/** How many developed positions a robot keeps (melody journey §1.7): the trigger and the early announcement read
 *  measures either side of a bar line, and a position moves at most twice a measure. A lead keeps as many bars of the
 *  tune (world melody §1.13): the same two reads, either side of a bar line or a chord change. */
const DEVELOPED_KEPT = 4;

/**
 * The entries by step kept under `key` in `kept`, built by `build` on the first read. A read moves its key to the
 * newest end, and a build past DEVELOPED_KEPT sends the least recently read out first, so the one being played is
 * never the one that goes.
 */
function keptByStep(kept: Map<string, EntriesByStep>, key: string, build: () => MelodyEventEntry[]): EntriesByStep {
  let byStep = kept.get(key);
  if (byStep) {
    kept.delete(key);
  } else {
    byStep = new Map();
    for (const entry of build()) {
      const entries = byStep.get(entry.event.startStep) ?? [];
      entries.push(entry);
      byStep.set(entry.event.startStep, entries);
    }
    if (kept.size >= DEVELOPED_KEPT) kept.delete(kept.keys().next().value!);
  }
  kept.set(key, byStep);
  return byStep;
}

// Per robot, in registration order: a step's notes are gathered robot by robot in this order, and a re-registered
// robot moves to the end, so the order notes reach the polyphony cap in is the order robots registered.
const melodyRegistry = new Map<string, RegisteredRobot>();

/**
 * Registers `melody` for `robotId`, replacing any earlier registration and moving the robot to the end of the order.
 * `robot` is the stored robot, if any: while its `clickTrackActive` is on the click-track pattern is registered in
 * place of `melody`, and its Motif Length places the motif-group accent.
 */
export function registerMelody(robotId: string, melody: MelodyEvent[], robot: Robot | undefined): void {
  // Purge any existing registration for this robot before adding the new one, so this is idempotent
  // regardless of call site (no duplicate triggers) and the robot moves to the end of the order.
  melodyRegistry.delete(robotId);

  const effectiveMelody = robot?.clickTrackActive
    ? buildClickTrackMelody(robot.octaveRange[0])
    : melody;

  // Motif-group accent: computed once here (not per-tick) so it stays off the
  // scheduling hot path. Only meaningful when the robot's Motif Length toggle
  // is active — scatter mode has no repeat windows to accent. Skipped entirely for the
  // click track — it's a flat, unaccented test pulse, not the robot's own motif structure.
  const motif = robot?.rhythmicMotifLength;
  const accentedStartSteps = new Set<number>();
  if (motif?.active && !robot?.clickTrackActive) {
    const windowLength = Math.max(1, motif.value);
    const earliestInWindow = new Map<number, number>(); // window index -> earliest startStep
    effectiveMelody.forEach((event) => {
      const windowIndex = Math.floor((event.startStep - 1) / windowLength);
      const current = earliestInWindow.get(windowIndex);
      if (current === undefined || event.startStep < current) {
        earliestInWindow.set(windowIndex, event.startStep);
      }
    });
    earliestInWindow.forEach((step) => accentedStartSteps.add(step));
  }

  const clickTrack = robot?.clickTrackActive === true;
  const accented = new Set<string>();
  const byStep = new Map<number, MelodyEventEntry[]>();
  effectiveMelody.forEach((event) => {
    const isGroupAccent = accentedStartSteps.has(event.startStep);
    if (isGroupAccent) accented.add(event.id);
    const entries = byStep.get(event.startStep) || [];
    entries.push({ robotId, event, isGroupAccent, ...(clickTrack ? { clickTrack: true } : {}) });
    byStep.set(event.startStep, entries);
  });
  melodyRegistry.set(robotId, { melody: effectiveMelody, accented, clickTrack, byStep, developed: new Map(), tune: new Map() });
}

/** Removes every trace of `robotId`'s registration. */
export function unregisterMelody(robotId: string): void {
  melodyRegistry.delete(robotId);
}

/** Whether any robot has a melody registered. */
export function hasRegisteredMelodies(): boolean {
  return melodyRegistry.size > 0;
}

/** The events registered for `robotId`, grouped by step in the order the steps first appear in its melody. */
export function registeredEvents(robotId: string): MelodyEvent[] {
  const out: MelodyEvent[] = [];
  melodyRegistry.get(robotId)?.byStep.forEach((entries) => {
    entries.forEach((e) => out.push(e.event));
  });
  return out;
}

/**
 * One robot's entries on `at.step`, from its melody for `at.measure` (melody journey §1.7): the stored robot's journey
 * (robotJourney: its key and two bounds) and the registered melody's calm limit give the position and the trip
 * (journeyAt), and developMelody the events there, on that trip's path. The developed events by step are kept per
 * robot for the DEVELOPED_KEPT positions it read most recently and rebuilt only when the position, the trip or an
 * input (the floor, the seed, the octave range, the journey) changes. A robot the store does not
 * hold, a Click Track robot, and a robot at position 0 play what is registered. The accent stays on the home event
 * that had it (by id); a note a change adds is never accented. Away from a level of 0 each entry handed back is a copy
 * carrying the level and the robot's floor, for the performance to follow (stepNotes).
 *
 * A robot with a part in the measure's cast (spec B §1.6): on the primary or the secondary it gets that bar of the
 * world's tune in place of its own entries (world melody §1.13, tuneOnStep), at its own floor and register; on `rest`
 * it gets nothing; on `own` it gets what it gets with no part. A robot the store does not hold, or one on the Click
 * Track, still plays what is registered whatever its part, and so does one named on a bar the tune does not have.
 */
function entriesOnStep(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  tune: MeasureTune | undefined,
): MelodyEventEntry[] | undefined {
  if (registered.clickTrack || !robot) return registered.byStep.get(at.step);
  const sings = tune?.parts.find((part) => part.robotId === robotId)?.sings;
  if (sings === 'rest') return undefined;
  const journey = robotJourney(robot, worldKey, bpmTop);
  if (tune && sings !== undefined && sings !== 'own') {
    const sung = tuneOnStep(robotId, registered, journey, worldKey, sings, tune.palette);
    if (sung) return sung.get(at.step);
  }
  const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(registered.melody) };
  const { position, trip, level } = journeyAt(journey.key, bounds, at.measure);
  const onStep = position === 0 ? registered.byStep.get(at.step) : developedOnStep(robotId, registered, journey, position, trip, at.step);
  // The level moves every measure, so it rides on a copy of each entry; the kept entries stay as they were built.
  if (!onStep || level === 0) return onStep;
  return onStep.map((entry) => ({ ...entry, level, floor: journey.floor }));
}

/** One robot's entries on `step` at a position other than home, on `trip`'s path: built by developMelody and kept
 *  (entriesOnStep). */
function developedOnStep(
  robotId: string,
  registered: RegisteredRobot,
  journey: RobotJourney,
  position: number,
  trip: number,
  step: number,
): MelodyEventEntry[] | undefined {
  // The changes take a different path each trip, so the trip (and the journey it is counted on) is part of what a
  // developed melody is.
  const kept = `${position}:${journey.floor}:${journey.seed}:${journey.octaveRange?.join('-') ?? ''}:${trip}:${journey.key}`;
  return keptByStep(registered.developed, kept, () =>
    developMelody(registered.melody, position, { ...journey, variation: { key: journey.key, trip } }).map((event) => ({
      robotId,
      event,
      isGroupAccent: registered.accented.has(event.id),
    })),
  ).get(step);
}

/**
 * The lead's entries by step for bar `bar` of the world's tune on the chord `palette` (world melody §1.13), or
 * undefined for a bar the tune does not have. The events are singersTune's: the tune of `worldKey` on that chord, in
 * the middle of the robot's octave range (the default octave for a robot with none), at the lead's own floor: the
 * journey's read of its attack as stored now (robotJourney), so a slow lead ties away the short notes its attack
 * cannot reach (A13; Crawford, 2026-11-29: "Order, ties away", turning back the 2026-11-28 rule that a lead sang
 * every note). Each entry is the event alone: no accent, no level, no floor, so stepNotes plays it as written. Kept
 * per bar, chord, octave range, floor and world key, as the developed melodies are (keptByStep), so a step reads a
 * kept map and the tune is worked out again only when one of those changes.
 */
function tuneOnStep(
  robotId: string,
  registered: RegisteredRobot,
  journey: RobotJourney,
  worldKey: string,
  bar: number,
  palette: readonly string[],
): EntriesByStep | undefined {
  if (!Number.isInteger(bar) || bar < 0 || bar >= TUNE_BARS) return undefined;
  const octaveRange = journey.octaveRange ?? ([DEFAULT_NOTE_OCTAVE, DEFAULT_NOTE_OCTAVE] as const);
  const { floor } = journey;
  const kept = `${bar}:${palette.join(' ')}:${octaveRange.join('-')}:${floor}:${worldKey}`;
  return keptByStep(registered.tune, kept, () =>
    singersTune(worldTune(worldKey), palette, { floor, octaveRange })[bar].map((event) => ({ robotId, event, singsTune: true })),
  );
}

/**
 * Every registered robot's entries on `at.step`, in registration order, each from its melody for `at.measure`
 * (entriesOnStep). `robotOf` finds the stored robot (undefined when the store does not hold it); `worldKey` and `bpmTop`
 * are the active world's key and the top of the theme's bpm band, read once per step by the caller. `tune` is the
 * measure's cast and palette when the measure has one (spec B §1.6): a robot on the primary or the secondary gets
 * that bar of the world's tune in place of its own entries, a robot on `rest` none. Every other robot, and a robot on
 * `own`, gets what it gets without it.
 */
export function entriesForStep(
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  tune?: MeasureTune,
): MelodyEventEntry[] {
  const events: MelodyEventEntry[] = [];
  melodyRegistry.forEach((registered, robotId) => {
    const onStep = entriesOnStep(robotId, registered, robotOf(robotId), worldKey, bpmTop, at, tune);
    if (onStep) events.push(...onStep);
  });
  return events;
}

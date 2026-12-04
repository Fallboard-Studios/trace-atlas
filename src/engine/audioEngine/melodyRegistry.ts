// ========================================
// THE MELODY REGISTRY (docs/specs/MELODY_JOURNEY.md §1.7; roadmap 92 Tasks 13, 14 and 28)
// ========================================
// What each robot plays: the melody it registered, its entries by step, and its developed entries for the positions
// it read most recently. AudioEngine owns the store reads (which robot, the world key, the bpm band) and hands them in,
// so nothing here reads a store or schedules a note.
import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { chairEvents, seatChair, type Seat, type SeatChair } from '../companySeats';
import { journeyAt, robotJourney, type RobotJourney } from '../melodyJourney';
import { calmLimit, developMelody } from '../melodyDevelopment';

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
}

/** Entries by step. */
type EntriesByStep = Map<number, MelodyEventEntry[]>;

/** One robot's registration (melody journey Tasks 13, 14): the melody it registered (the click track's while that is
 *  on), the ids of the events carrying the motif accent, the click-track flag, its entries by step, built once here,
 *  its developed entries by step for the positions it read most recently (entriesOnStep), its registration's
 *  generation, so a chair's bar kept from an earlier registration of its lead is never read again (seatedOnStep), and
 *  its seeded chair version with the world it was drawn in, once it has sat in a chair (keptChair). */
interface RegisteredRobot {
  melody: MelodyEvent[];
  accented: ReadonlySet<string>;
  clickTrack: boolean;
  byStep: EntriesByStep;
  developed: Map<string, EntriesByStep>;
  generation: number;
  chair?: { worldKey: string; version: SeatChair };
}

/** Counts registrations, so each has its own generation. */
let generations = 0;

/** How many developed positions a robot keeps (melody journey §1.7): the trigger and the early announcement read
 *  measures either side of a bar line, and a position moves at most twice a measure. */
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
  melodyRegistry.set(robotId, { melody: effectiveMelody, accented, clickTrack, byStep, developed: new Map(), generation: ++generations });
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

/** The key of a robot's home bar (barOnMeasure): what it registered. */
const HOME_KEY = 'home';

/** A robot's whole bar for one measure (barOnMeasure): its entries by step, its journey level there (0 at home, off
 *  its journey and on the click track), its floor (set with a journey read) and the key the bar is kept under. */
interface MeasureBar {
  byStep: EntriesByStep;
  level: number;
  floor?: number;
  key: string;
}

/**
 * One robot's bar for `measure` (melody journey §1.7; roadmap 99 Task 11): the stored robot's journey (robotJourney: its
 * key and two bounds) and the registered melody's calm limit give the position and the trip (journeyAt), and
 * developMelody the events there, on that trip's path. The developed bar is kept per robot for the DEVELOPED_KEPT
 * positions it read most recently and rebuilt only when the position, the trip or an input (the floor, the seed, the
 * octave range, the journey) changes. A robot the store does not hold, a Click Track robot, and a robot at position 0
 * play what is registered, under HOME_KEY. The accent stays on the home event that had it (by id); a note a change adds
 * is never accented. The whole bar is reachable so a chair can be moved from its lead's (Task 12).
 */
function barOnMeasure(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  worldKey: string,
  bpmTop: number,
  measure: number,
): MeasureBar {
  if (registered.clickTrack || !robot) return { byStep: registered.byStep, level: 0, key: HOME_KEY };
  const journey = robotJourney(robot, worldKey, bpmTop);
  const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(registered.melody) };
  const { position, trip, level } = journeyAt(journey.key, bounds, measure);
  if (position === 0) return { byStep: registered.byStep, level, floor: journey.floor, key: HOME_KEY };
  const key = developedKey(journey, position, trip);
  return { byStep: developedBar(robotId, registered, journey, position, trip, key), level, floor: journey.floor, key };
}

/** The key a developed bar is kept under: the changes take a different path each trip, so the trip (and the journey
 *  it is counted on) is part of what a developed melody is. */
function developedKey(journey: RobotJourney, position: number, trip: number): string {
  return `${position}:${journey.floor}:${journey.seed}:${journey.octaveRange?.join('-') ?? ''}:${trip}:${journey.key}`;
}

/** One robot's bar at a position other than home, on `trip`'s path: built by developMelody and kept under `key`. */
function developedBar(
  robotId: string,
  registered: RegisteredRobot,
  journey: RobotJourney,
  position: number,
  trip: number,
  key: string,
): EntriesByStep {
  return keptByStep(registered.developed, key, () =>
    developMelody(registered.melody, position, { ...journey, variation: { key: journey.key, trip } }).map((event) => ({
      robotId,
      event,
      isGroupAccent: registered.accented.has(event.id),
    })),
  );
}

/**
 * One robot's entries on `at.step`, from its bar for `at.measure` (barOnMeasure). Away from a level of 0 each entry
 * handed back is a copy carrying the level and the robot's floor, for the performance to follow (stepNotes).
 */
function entriesOnStep(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
): MelodyEventEntry[] | undefined {
  const { byStep, level, floor } = barOnMeasure(robotId, registered, robot, worldKey, bpmTop, at.measure);
  const onStep = byStep.get(at.step);
  // The level moves every measure, so it rides on a copy of each entry; the kept entries stay as they were built.
  if (!onStep || level === 0) return onStep;
  return onStep.map((entry) => ({ ...entry, level, floor }));
}

/** The entries of a seated robot's bar handed back on a step: a copy of each, named the robot's, carrying the lead's
 *  level and the robot's own floor away from a level of 0 (A9). */
function seatedCopies(entries: MelodyEventEntry[] | undefined, robotId: string, level: number, floor: number): MelodyEventEntry[] | undefined {
  if (!entries) return undefined;
  return entries.map((entry) => ({ ...entry, robotId, ...(level === 0 ? {} : { level, floor }) }));
}

/**
 * A chair robot's seeded version in `worldKey` (seatChair; roadmap 99 Task 21): drawn on its first read in a world and
 * kept on its registration, so a chair reads it as a field every step rather than seeding a stream and taking 17
 * draws. A new world draws again; a new registration starts with none.
 */
function keptChair(registered: RegisteredRobot, worldKey: string, robotId: string): SeatChair {
  if (registered.chair?.worldKey !== worldKey) registered.chair = { worldKey, version: seatChair(worldKey, robotId) };
  return registered.chair.version;
}

/**
 * A seated robot's entries on `at.step` when its seat sings its lead's melody (docs/specs/COMPANY_MELODY.md §1.5, A9 to
 * A13; roadmap 99 Task 12), or null when it plays its own: no seat, the first lead's own seat, a Click Track robot
 * (A13), a robot the store does not hold, and a lead with nothing registered or not in the store (A12).
 *
 * - A later lead (seated `lead`, naming the first lead; Gate A) sings the first lead's entries as they are.
 * - A chair (`second`, `third`) sings the first lead's whole bar for the measure (barOnMeasure) moved by chairEvents on
 *   `palette`, with the chair's seeded direction and rolls (keptChair) and its own octave range. The moved bar is kept
 *   in the chair's own `developed` map under a key of the role, the direction, the world (whose draw the rolls are),
 *   the chair's range, the chord, the lead's registration and the lead's bar key, so a bar is moved once and read as a
 *   map while nothing changes.
 *
 * Either way the robot's entries keep the lead's accent and rhythm, take the lead's journey level and the robot's own
 * floor (A9), and are named the robot's.
 */
function seatedOnStep(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  seat: Seat | undefined,
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  palette: readonly string[],
): MelodyEventEntry[] | undefined | null {
  if (!seat || seat.leadId === robotId || registered.clickTrack || !robot) return null;
  const leadRegistered = melodyRegistry.get(seat.leadId);
  const lead = robotOf(seat.leadId);
  if (!leadRegistered || !lead) return null;
  const leadBar = barOnMeasure(seat.leadId, leadRegistered, lead, worldKey, bpmTop, at.measure);
  const floor = robotJourney(robot, worldKey, bpmTop).floor;
  if (seat.role === 'lead') return seatedCopies(leadBar.byStep.get(at.step), robotId, leadBar.level, floor);
  const chair = keptChair(registered, worldKey, robotId);
  const range = robot.octaveRange;
  const key = `seat:${seat.role}:${chair.up ? 'u' : 'd'}:${worldKey}:${range.join('-')}:${palette.join(',')}:${leadRegistered.generation}:${leadBar.key}`;
  const byStep = keptByStep(registered.developed, key, () => {
    const leadEntries = [...leadBar.byStep.values()].flat();
    const moved = chairEvents(palette, leadEntries.map((entry) => entry.event), seat.role, chair, lead.octaveRange, range);
    return leadEntries.map((entry, i) => ({ ...entry, event: moved[i] }));
  });
  return seatedCopies(byStep.get(at.step), robotId, leadBar.level, floor);
}

/**
 * Every registered robot's entries on `at.step`, in registration order, each from its melody for `at.measure`
 * (entriesOnStep), or, for a robot `seats` seats under another robot, from that lead's (seatedOnStep). `robotOf` finds
 * the stored robot (undefined when the store does not hold it); `worldKey` and `bpmTop` are the active world's key and
 * the top of the theme's bpm band; `palette` is the measure's chord (its notes) and `seats` the measure's seats
 * (seatsAt), all read once per step by the caller.
 */
export function entriesForStep(
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  palette: readonly string[],
  seats: ReadonlyMap<string, Seat>,
): MelodyEventEntry[] {
  const events: MelodyEventEntry[] = [];
  melodyRegistry.forEach((registered, robotId) => {
    const robot = robotOf(robotId);
    const seated = seatedOnStep(robotId, registered, robot, seats.get(robotId), robotOf, worldKey, bpmTop, at, palette);
    const onStep = seated === null ? entriesOnStep(robotId, registered, robot, worldKey, bpmTop, at) : seated;
    if (onStep) events.push(...onStep);
  });
  return events;
}

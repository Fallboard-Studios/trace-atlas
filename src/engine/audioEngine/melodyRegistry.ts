// ========================================
// THE MELODY REGISTRY (docs/specs/MELODY_JOURNEY.md §1.7; roadmap 92 Tasks 13, 14 and 28; docs/specs/HOW_BUSY.md §1.7)
// ========================================
// What each robot plays: the melody it registered, its entries by step, and its developed entries for the positions
// it read most recently. AudioEngine owns the store reads (which robot, the world key, the bpm band) and the measure's
// read (the seats, the parts, the song's place) and hands them in, so nothing here reads a store, a clock or schedules a
// note.
import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { chairEvents, seatChair, type Seat, type SeatChair } from '../companySeats';
import {
  calmLimit,
  developMelody,
  developmentOptionsOf,
  groupPath,
  levelAtFullness,
  positionAtFullness,
  type DevelopmentVariation,
  type RobotDevelopment,
} from '../melodyDevelopment';
import type { Part } from '../sectionGroups';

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
  /** The level of the robot's group's fullness on the step's measure (levelAtFullness), −1 to 1, for the performance to
   *  follow (stepNotes; HOW_BUSY §1.7). Absent at a level of 0: a robot as written, with no part, or on the click
   *  track. */
  level?: number;
  /** The robot's floor in sixteenths (developmentFloor), which a busy level's shorter note is never cut under. Set
   *  with `level`. */
  floor?: number;
}

/** Entries by step. */
type EntriesByStep = Map<number, MelodyEventEntry[]>;

/** One robot's registration (melody journey Tasks 13, 14): the melody it registered (the click track's while that is
 *  on), the ids of the events carrying the motif accent, the click-track flag, its entries by step, built once here,
 *  its developed entries by step for the positions it read most recently (barOnMeasure) and its seated bars (seatedBar),
 *  its registration's generation, so a seated bar kept from an earlier registration of its lead is never read again, and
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

/** A robot's whole bar for one measure (barOnMeasure): its entries by step, its fullness's level there (0 as written,
 *  with no part and on the click track), its floor (set with a part) and the key the bar is kept under. */
interface MeasureBar {
  byStep: EntriesByStep;
  level: number;
  floor?: number;
  key: string;
}

/**
 * One robot's bar for a measure (HOW_BUSY §1.7; roadmap 99 Task 11): its `part` on the measure gives the position
 * (positionAtFullness: the part's fullness, the stored robot's Max Intensity, the registered melody's calm limit) and
 * the level (levelAtFullness), and developMelody the events there, on its company's path for the song at `place`
 * (groupPath). The developed bar is kept per robot for the DEVELOPED_KEPT positions it read most recently and rebuilt
 * only when the position, an option (the floor, the seed, the octave range) or the path changes. A robot with no part,
 * a robot the store does not hold and a Click Track robot play what is registered at level 0 (A14), under HOME_KEY, as
 * does a robot at position 0, with its level. The accent stays on the home event that had it (by id); a note a change
 * adds is never accented. The whole bar is reachable so a chair can be moved from its lead's (roadmap 99 Task 12).
 */
function barOnMeasure(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  worldKey: string,
  bpmTop: number,
  part: Part | undefined,
  place: number,
): MeasureBar {
  if (registered.clickTrack || !robot || !part) return { byStep: registered.byStep, level: 0, key: HOME_KEY };
  const options = developmentOptionsOf(robot, bpmTop);
  const position = positionAtFullness(part.fullness, options.maxIntensity, calmLimit(registered.melody));
  const level = levelAtFullness(part.fullness);
  if (position === 0) return { byStep: registered.byStep, level, floor: options.floor, key: HOME_KEY };
  const path = groupPath(worldKey, robot.companyId, place);
  const key = developedKey(options, position, path);
  return { byStep: developedBar(robotId, registered, options, position, path, key), level, floor: options.floor, key };
}

/** The key a developed bar is kept under: the position, the options the changes read and the path, so an edit to any
 *  of them (Max Intensity moves the position) is heard on the robot's next bar. */
function developedKey(options: RobotDevelopment, position: number, path: DevelopmentVariation): string {
  return `${position}:${options.floor}:${options.seed}:${options.octaveRange?.join('-') ?? ''}:${path.trip}:${path.key}`;
}

/** One robot's bar at a position other than as written, on `path`: built by developMelody and kept under `key`. */
function developedBar(
  robotId: string,
  registered: RegisteredRobot,
  options: RobotDevelopment,
  position: number,
  path: DevelopmentVariation,
  key: string,
): EntriesByStep {
  const { floor, seed, octaveRange } = options;
  return keptByStep(registered.developed, key, () =>
    developMelody(registered.melody, position, { floor, seed, ...(octaveRange ? { octaveRange } : {}), variation: path }).map((event) => ({
      robotId,
      event,
      isGroupAccent: registered.accented.has(event.id),
    })),
  );
}

/**
 * A bar's entries on `step` (barOnMeasure, seatedBar), as stepNotes reads them. Away from a level of 0 each entry handed
 * back is a copy carrying the level and the floor, for the performance to follow; the level moves every measure, so it
 * rides on a copy and the kept entries stay as they were built.
 */
function entriesOn({ byStep, level, floor }: MeasureBar, step: number): MelodyEventEntry[] | undefined {
  const onStep = byStep.get(step);
  if (!onStep || level === 0) return onStep;
  return onStep.map((entry) => ({ ...entry, level, floor }));
}

/** A robot's sung bar for one measure (docs/specs/THE_SINGER.md §1.12; roadmap 103 Task 21): its entries by step, the
 *  events they came from, and the key it is known by, which names its events (two sung bars of one key hold the same
 *  events), so a chair's bar moved from it is kept and rebuilt only when it changes. */
export interface SungBar {
  byStep: EntriesByStep;
  events: readonly MelodyEvent[];
  key: string;
}

/**
 * `robotId`'s sung bar of `events`, known by `key`: built once a measure by the caller, so a step is a map read. Every
 * entry is at level 0 and unaccented: a tune's development is the tune's own (roadmap 103 Task 11), not the robot's
 * part, and its accent is not the robot's motif's.
 */
export function sungBarOf(robotId: string, events: readonly MelodyEvent[], key: string): SungBar {
  const byStep: EntriesByStep = new Map();
  for (const event of events) {
    const entries = byStep.get(event.startStep) ?? [];
    entries.push({ robotId, event, isGroupAccent: false });
    byStep.set(event.startStep, entries);
  }
  return { byStep, events, key };
}

/**
 * A registered robot's `sung` bar as the bar it plays (THE_SINGER §1.12), or null when it has none or its Click Track is
 * on (it plays the click, as today). Played whole: an empty sung bar plays nothing, and a rest in the tune is never
 * filled from the robot's own melody.
 */
function sungOn(registered: RegisteredRobot, sung: SungBar | undefined): MeasureBar | null {
  if (!sung || registered.clickTrack) return null;
  return { byStep: sung.byStep, level: 0, key: `sung:${sung.key}` };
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
 * A seated robot's bar for `measure` when its seat sings its lead's melody (docs/specs/COMPANY_MELODY.md §1.5, A9 to
 * A13; roadmap 99 Task 12), or null when it plays its own (barOnMeasure): no seat, the first lead's own seat, a Click
 * Track robot (A13), a robot the store does not hold, and a lead with nothing registered or not in the store (A12).
 *
 * - A later lead (seated `lead`, naming the first lead; Gate A) sings the first lead's bar as it is.
 * - A chair (`second`, `third`) sings the first lead's whole bar for the measure (its sung bar in `sung` when it has
 *   one (sungOn; THE_SINGER §1.12), else barOnMeasure at the lead's part in `parts`; HOW_BUSY §1.7) moved by chairEvents on `palette`, with the chair's seeded direction and rolls (keptChair)
 *   and its own octave range, along the ladder of the chord's chord tones (`tones`, the chord's mark; docs/specs/
 *   CHORD_GRAMMAR.md §1.9), so a chair never lands on a passing tone.
 *
 * Either way the bar is the lead's entries named the robot's, kept in the robot's own `developed` map, so it is built
 * once and read as a map while nothing changes: a later lead's under the lead's registration and bar key, a chair's
 * under those and its role, its direction, the world (whose draw the rolls are), its range, the chord and its mark. The entries
 * keep the lead's accent and rhythm; the bar carries the lead's level and the robot's own floor (A9).
 */
function seatedBar(
  robotId: string,
  registered: RegisteredRobot,
  robot: Robot | undefined,
  seat: Seat | undefined,
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  palette: readonly string[],
  tones: readonly boolean[] | undefined,
  parts: ReadonlyMap<string, Part>,
  place: number,
  sung: ReadonlyMap<string, SungBar> | undefined,
): MeasureBar | null {
  if (!seat || seat.leadId === robotId || registered.clickTrack || !robot) return null;
  const leadRegistered = melodyRegistry.get(seat.leadId);
  const lead = robotOf(seat.leadId);
  if (!leadRegistered || !lead) return null;
  const leadBar =
    sungOn(leadRegistered, sung?.get(seat.leadId)) ??
    barOnMeasure(seat.leadId, leadRegistered, lead, worldKey, bpmTop, parts.get(seat.leadId), place);
  const leadEntries = () => [...leadBar.byStep.values()].flat();
  const leadKey = `${leadRegistered.generation}:${leadBar.key}`;
  let key: string;
  let byStep: EntriesByStep;
  if (seat.role === 'lead') {
    key = `seat:lead:${leadKey}`;
    byStep = keptByStep(registered.developed, key, () => leadEntries().map((entry) => ({ ...entry, robotId })));
  } else {
    const chair = keptChair(registered, worldKey, robotId);
    const range = robot.octaveRange;
    const mark = tones ? tones.map((tone) => (tone ? 1 : 0)).join('') : '';
    key = `seat:${seat.role}:${chair.up ? 'u' : 'd'}:${worldKey}:${range.join('-')}:${palette.join(',')}:${mark}:${leadKey}`;
    byStep = keptByStep(registered.developed, key, () => {
      const entries = leadEntries();
      const moved = chairEvents(palette, entries.map((entry) => entry.event), seat.role, chair, lead.octaveRange, range, tones);
      return entries.map((entry, i) => ({ ...entry, robotId, event: moved[i] }));
    });
  }
  return { byStep, level: leadBar.level, floor: developmentOptionsOf(robot, bpmTop).floor, key };
}

/**
 * Every registered robot's entries on `at.step`, in registration order, each from its bar for `at.measure`: its sung
 * bar when `sung` (the measure's sung bars by robot id, each built once a measure by sungBarOf; THE_SINGER §1.12) has
 * one (sungOn), else its lead's when `seats` seats it under another robot (seatedBar), else its own (barOnMeasure). `robotOf` finds the stored robot
 * (undefined when the store does not hold it); `worldKey` and `bpmTop` are the active world's key and the top of the
 * theme's bpm band; `palette` is the measure's chord (its notes), `seats` the measure's seats (seatsAt), `parts` the
 * measure's parts by robot id (partsAt; HOW_BUSY §1.6 to §1.10) and `place` the playing song's place in the setlist
 * (songPlace), all read once a measure by the caller, and `tones` the chord's chord-tone mark (chordAt's; a chair
 * walks only the chord tones; every slot when absent). Nothing here reads the measure itself: the parts carry it.
 */
export function entriesForStep(
  robotOf: (robotId: string) => Robot | undefined,
  worldKey: string,
  bpmTop: number,
  at: MusicPosition,
  palette: readonly string[],
  seats: ReadonlyMap<string, Seat>,
  parts: ReadonlyMap<string, Part>,
  place: number,
  tones?: readonly boolean[],
  sung?: ReadonlyMap<string, SungBar>,
): MelodyEventEntry[] {
  const events: MelodyEventEntry[] = [];
  melodyRegistry.forEach((registered, robotId) => {
    const robot = robotOf(robotId);
    const bar =
      sungOn(registered, sung?.get(robotId)) ??
      seatedBar(robotId, registered, robot, seats.get(robotId), robotOf, worldKey, bpmTop, palette, tones, parts, place, sung) ??
      barOnMeasure(robotId, registered, robot, worldKey, bpmTop, parts.get(robotId), place);
    const onStep = entriesOn(bar, at.step);
    if (onStep) events.push(...onStep);
  });
  return events;
}

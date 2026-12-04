// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { chairEvents, seatChair, type Seat } from '../companySeats';
import { chordRow, stepInPalette } from '../harmonySystem';
import { calmLimit, developMelody } from '../melodyDevelopment';
import { journeyAt, robotJourney } from '../melodyJourney';
import { entriesForStep, registerMelody, unregisterMelody, type MelodyEventEntry } from './melodyRegistry';

// The chair's move and its seeded version, wrapped so a case can count how often a chair's bar is built (roadmap 99
// Task 12) and how often its version is drawn (Task 21).
vi.mock('../companySeats', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../companySeats')>();
  return { ...actual, chairEvents: vi.fn(actual.chairEvents), seatChair: vi.fn(actual.seatChair) };
});

// ========================================
// FIXTURES
// ========================================

const WORLD = '12:68';
const BPM_TOP = 100;
const ROW_0 = chordRow(0);
const ROW_5 = chordRow(5);
const NO_SEATS: ReadonlyMap<string, Seat> = new Map();
/** A slow attack, so a robot's floor differs from the fixture's (only the attack is read). */
const SLOW_ATTACK = { adsr: { attack: 1.2 } } as unknown as Robot['audioAttributes'];

/** A home bar: four notes on steps 1, 5, 9 and 13, slots climbing, in octave 4. */
function homeBar(prefix: string, slots: readonly number[] = [0, 2, 4, 6]): MelodyEvent[] {
  return [1, 5, 9, 13].map((startStep, i) => ({ id: `${prefix}-${i}`, startStep, length: '8n' as const, noteIndex: slots[i], octave: 4 }));
}

/** A stored robot as the registry reads it (robotJourney's inputs, the click track, the motif length). */
function robot(id: string, patch: Partial<Robot> = {}): Robot {
  return {
    id,
    compositionSeed: 0.37,
    journey: 'own',
    journeyMaxIntensity: 0,
    octaveRange: [3, 5],
    audioAttributes: { adsr: { attack: 0.01 } },
    ...patch,
  } as unknown as Robot;
}

const at = (measure: number, step: number): MusicPosition => ({ measure, step, sixteenth: measure * 16 + step - 1 });

/** The registered robots, so each case starts from an empty registry. */
const registered: string[] = [];
function register(id: string, melody: MelodyEvent[], stored: Robot | undefined): void {
  registerMelody(id, melody, stored);
  registered.push(id);
}

afterEach(() => {
  registered.splice(0).forEach(unregisterMelody);
});

/** A lookup over stored robots. */
const storeOf = (...robots: Robot[]) => {
  const byId = new Map(robots.map((r) => [r.id, r]));
  return (id: string) => byId.get(id);
};

/** One robot's entries in a step's list. */
const of = (entries: MelodyEventEntry[], id: string) => entries.filter((e) => e.robotId === id);

/** Seats from [robot id, role, lead id] rows. */
const seats = (...rows: [string, Seat['role'], string][]): ReadonlyMap<string, Seat> =>
  new Map(rows.map(([id, role, leadId]) => [id, { role, leadId }]));

/** The first measure (1 to 400) away from home where `stored` playing `melody` has a developed bar with a stepped
 *  note (and one `also` accepts), its journey read and the bar: an oracle list, never a loop on the function under
 *  test. */
function developedMeasure(stored: Robot, melody: MelodyEvent[], also: (bar: MelodyEvent[]) => boolean = () => true) {
  const journey = robotJourney(stored, WORLD, BPM_TOP);
  const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(melody) };
  const found = Array.from({ length: 400 }, (_, m) => m + 1)
    .map((measure) => ({ measure, read: journeyAt(journey.key, bounds, measure) }))
    .filter(({ read }) => read.position !== 0 && read.level !== 0)
    .map(({ measure, read }) => ({
      measure,
      read,
      journey,
      bar: developMelody(melody, read.position, { ...journey, variation: { key: journey.key, trip: read.trip } }),
    }))
    .find(({ bar }) => bar.length > 0 && bar.some((e) => e.pitchStep) && also(bar));
  expect(found, 'a developed measure with a stepped note within 400').toBeDefined();
  return found!;
}

// ========================================
// TESTS
// ========================================

// Roadmap 99 Task 11 (docs/tasks/COMPANY_MELODY.md): the pin for the barOnMeasure refactor, written against
// entriesForStep as it stood before the split. Task 12 hands every case the chord's notes and no seats.
describe('entriesForStep — each robot plays its own (the pin for barOnMeasure)', () => {
  it('a lead and a freelancer each get their own entries on a step, in registration order', () => {
    const lead = robot('lead', { companyId: 'co' });
    const free = robot('free');
    register('lead', homeBar('L'), lead);
    register('free', homeBar('F'), free);
    const onStep = entriesForStep(storeOf(lead, free), WORLD, BPM_TOP, at(3, 5), ROW_0, NO_SEATS);
    expect(onStep.map((e) => [e.robotId, e.event.id])).toEqual([['lead', 'L-1'], ['free', 'F-1']]);
    expect(onStep.every((e) => e.level === undefined && e.floor === undefined)).toBe(true);
  });

  it('a step with no note gives nothing for that robot', () => {
    register('lead', homeBar('L'), robot('lead'));
    expect(entriesForStep(() => robot('lead'), WORLD, BPM_TOP, at(3, 2), ROW_0, NO_SEATS)).toEqual([]);
  });

  it('a developed robot gets its developed entries, with its level and floor', () => {
    const stored = robot('dev', { journeyMaxIntensity: 16 });
    const melody = homeBar('D');
    register('dev', melody, stored);
    const { measure, read, journey, bar } = developedMeasure(stored, melody);
    const step = bar[0].startStep;
    const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(measure, step), ROW_0, NO_SEATS);
    expect(onStep.map((e) => e.event)).toEqual(bar.filter((e) => e.startStep === step));
    expect(onStep.every((e) => e.level === read.level && e.floor === journey.floor)).toBe(true);
  });

  it('a Click Track robot plays the click track on every step, whatever it registered', () => {
    const stored = robot('click', { clickTrackActive: true, journeyMaxIntensity: 16 });
    register('click', homeBar('C'), stored);
    const click = buildClickTrackMelody(3);
    for (const step of [1, 2, 7, 16]) {
      const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(40, step), ROW_0, NO_SEATS);
      expect(onStep.map((e) => e.event), `step ${step}`).toEqual(click.filter((e) => e.startStep === step));
      expect(onStep.every((e) => e.clickTrack === true && e.level === undefined)).toBe(true);
    }
  });

  it('a robot the store does not hold plays what it registered', () => {
    register('ghost', homeBar('G'), robot('ghost', { journeyMaxIntensity: 16 }));
    expect(entriesForStep(() => undefined, WORLD, BPM_TOP, at(40, 9), ROW_0, NO_SEATS).map((e) => e.event.id)).toEqual(['G-2']);
  });
});

// Roadmap 99 Task 12 (docs/specs/COMPANY_MELODY.md §1.5, A9 to A13; Gate A): a chair sings its lead's bar moved along
// the chord's ladder; a later lead sings the first lead's entries as they are.
describe('entriesForStep — a chair sings its lead\'s bar, moved (roadmap 99 Task 12)', () => {
  const build = vi.mocked(chairEvents);
  // The lead's motif accent falls on steps 1 and 9 (a Motif Length of 8), not 5 and 13.
  const LEAD = robot('lead', { companyId: 'co', rhythmicMotifLength: { active: true, value: 8 } });
  // The chair's attack differs from the lead's, so its floor does; its range sits a little higher.
  const CHAIR_2 = robot('c2', { companyId: 'co', compositionSeed: 0.81, octaveRange: [4, 5], audioAttributes: SLOW_ATTACK });
  const CHAIR_3 = robot('c3', { companyId: 'co', compositionSeed: 0.12, octaveRange: [3, 5] });
  const FREE = robot('free');
  const SEATED = seats(['lead', 'lead', 'lead'], ['c2', 'second', 'lead'], ['c3', 'third', 'lead']);

  beforeEach(() => {
    build.mockClear();
  });

  /** What a chair sings for the lead's bar, read straight from chairEvents and seatChair. */
  const moved = (leadBar: MelodyEvent[], role: 'second' | 'third', chair: Robot, palette = ROW_0, lead = LEAD) =>
    chairEvents(palette, leadBar, role, seatChair(WORLD, chair.id), lead.octaveRange, chair.octaveRange);

  it('a second chair on a step gets its lead\'s note moved, the lead\'s rhythm and accent, nothing of its own', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own', [7, 7, 7, 7]), CHAIR_2);
    const expected = moved(homeBar('L'), 'second', CHAIR_2);
    build.mockClear();
    for (const step of [1, 5, 9, 13]) {
      const chair = of(entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED), 'c2');
      expect(chair.map((e) => e.event), `step ${step}`).toEqual(expected.filter((e) => e.startStep === step));
      expect(chair.map((e) => e.isGroupAccent), `step ${step}`).toEqual([step === 1 || step === 9]);
      expect(chair[0].event.pitchStep).toBeUndefined();
      expect(chair[0].event.noteIndex).toBeGreaterThanOrEqual(0);
      expect(chair[0].event.noteIndex).toBeLessThanOrEqual(7);
    }
  });

  it('the moved note is not the lead\'s on at least one step (the chair harmonises, it does not double)', () => {
    const leadBar = homeBar('L');
    const expected = moved(leadBar, 'second', CHAIR_2);
    expect(expected.some((e, i) => e.noteIndex !== leadBar[i].noteIndex || e.octave !== leadBar[i].octave)).toBe(true);
  });

  it('a third chair gets different slots from a second chair on the same bar', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own2'), CHAIR_2);
    register('c3', homeBar('own3'), CHAIR_3);
    const read = (step: number) => entriesForStep(storeOf(LEAD, CHAIR_2, CHAIR_3), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED);
    const second = [1, 5, 9, 13].flatMap((step) => of(read(step), 'c2').map((e) => [e.event.noteIndex, e.event.octave]));
    const third = [1, 5, 9, 13].flatMap((step) => of(read(step), 'c3').map((e) => [e.event.noteIndex, e.event.octave]));
    expect(third).toEqual(moved(homeBar('L'), 'third', CHAIR_3).map((e) => [e.noteIndex, e.octave]));
    expect(third).not.toEqual(second);
  });

  it('the lead and a freelancer beside the company each get their own', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    register('free', homeBar('F'), FREE);
    const onStep = entriesForStep(storeOf(LEAD, CHAIR_2, FREE), WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED);
    expect(of(onStep, 'lead').map((e) => e.event)).toEqual(homeBar('L').filter((e) => e.startStep === 5));
    expect(of(onStep, 'free').map((e) => e.event)).toEqual(homeBar('F').filter((e) => e.startStep === 5));
    expect(of(onStep, 'c2')).toHaveLength(1);
  });

  it('a chair follows a developed lead as it sounds: the level is the lead\'s, the floor its own', () => {
    // A lead of one octave, on a measure where its range turns a stepped note back: the chair moves from the note as
    // it sounds inside the lead's range, not as it would sound unbounded.
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16, octaveRange: [4, 4] });
    const melody = homeBar('L', [1, 3, 5, 7]);
    register('lead', melody, lead);
    register('c2', homeBar('own'), CHAIR_2);
    const turnedBack = (e: MelodyEvent) =>
      e.pitchStep !== undefined &&
      stepInPalette(ROW_0, e.noteIndex, e.octave, e.pitchStep, [4, 4]).octave !== stepInPalette(ROW_0, e.noteIndex, e.octave, e.pitchStep).octave;
    const { measure, read, bar } = developedMeasure(lead, melody, (b) => b.some(turnedBack));
    const chairFloor = robotJourney(CHAIR_2, WORLD, BPM_TOP).floor;
    expect(chairFloor).not.toBe(robotJourney(lead, WORLD, BPM_TOP).floor); // precondition
    const expected = moved(bar, 'second', CHAIR_2, ROW_0, lead);
    for (const step of new Set(bar.map((e) => e.startStep))) {
      const chair = of(entriesForStep(storeOf(lead, CHAIR_2), WORLD, BPM_TOP, at(measure, step), ROW_0, SEATED), 'c2');
      expect(chair.map((e) => e.event), `step ${step}`).toEqual(expected.filter((e) => e.startStep === step));
      expect(chair.every((e) => e.level === read.level && e.floor === chairFloor), `step ${step}`).toBe(true);
    }
  });

  it('a chair whose lead has nothing registered plays its own melody', () => {
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a chair whose lead the store does not hold plays its own melody', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(CHAIR_2), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a chair the store does not hold plays what it registered', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a Click Track chair plays the click track', () => {
    const clicking = robot('c2', { ...CHAIR_2, clickTrackActive: true });
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), clicking);
    const onStep = entriesForStep(storeOf(LEAD, clicking), WORLD, BPM_TOP, at(3, 2), ROW_0, SEATED);
    expect(of(onStep, 'c2').map((e) => e.event)).toEqual(buildClickTrackMelody(4).filter((e) => e.startStep === 2));
  });

  it('a Click Track lead is followed as registered: the chair moves the click track', () => {
    const clicking = robot('lead', { ...LEAD, clickTrackActive: true });
    register('lead', homeBar('L'), clicking);
    register('c2', homeBar('own'), CHAIR_2);
    const expected = moved(buildClickTrackMelody(3), 'second', CHAIR_2, ROW_0, clicking);
    const onStep = entriesForStep(storeOf(clicking, CHAIR_2), WORLD, BPM_TOP, at(3, 6), ROW_0, SEATED);
    expect(of(onStep, 'c2').map((e) => e.event)).toEqual(expected.filter((e) => e.startStep === 6));
  });

  it('the kept bar is built once and read as a map while nothing changes, across steps and measures', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    build.mockClear();
    for (const measure of [3, 4, 5]) for (let step = 1; step <= 16; step++) entriesForStep(lookup, WORLD, BPM_TOP, at(measure, step), ROW_0, SEATED);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('the kept bar is rebuilt when the role, the chord row or the lead\'s position changes', () => {
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16 });
    const melody = homeBar('L');
    register('lead', melody, lead);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(lead, CHAIR_2);
    const { measure: away } = developedMeasure(lead, melody);
    build.mockClear();
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_0, SEATED); // home
    expect(build).toHaveBeenCalledTimes(1);
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_0, seats(['lead', 'lead', 'lead'], ['c2', 'third', 'lead'])); // the role
    expect(build).toHaveBeenCalledTimes(2);
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_5, SEATED); // the chord row
    expect(build).toHaveBeenCalledTimes(3);
    entriesForStep(lookup, WORLD, BPM_TOP, at(away, 1), ROW_0, SEATED); // the lead's position
    expect(build).toHaveBeenCalledTimes(4);
  });

  it('a lead that registers a new melody is followed at once, its old bar not reused', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    entriesForStep(lookup, WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED);
    const edited = homeBar('E', [1, 3, 5, 7]);
    register('lead', edited, LEAD);
    const chair = of(entriesForStep(lookup, WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED), 'c2');
    expect(chair.map((e) => e.event)).toEqual(moved(edited, 'second', CHAIR_2).filter((e) => e.startStep === 5));
  });

  it('a robot seated lead of its own company plays its own, as a robot with no seat does', () => {
    register('lead', homeBar('L'), LEAD);
    const alone = entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 5), ROW_0, seats(['lead', 'lead', 'lead']));
    expect(alone).toEqual(entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 5), ROW_0, NO_SEATS));
  });

  // Gate A (Crawford, 2026-12-03): "a fourth member should play the first lead's melody"; "a later lead plays at its
  // own floor".
  it('four out: the fourth, a later lead, sings the first lead\'s notes as they are, at its own floor', () => {
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16, rhythmicMotifLength: { active: true, value: 8 } });
    const fourth = robot('l2', { companyId: 'co', compositionSeed: 0.55, audioAttributes: SLOW_ATTACK });
    const melody = homeBar('L');
    register('lead', melody, lead);
    register('c2', homeBar('own2'), CHAIR_2);
    register('c3', homeBar('own3'), CHAIR_3);
    register('l2', homeBar('own4'), fourth);
    const four = seats(['lead', 'lead', 'lead'], ['c2', 'second', 'lead'], ['c3', 'third', 'lead'], ['l2', 'lead', 'lead']);
    const lookup = storeOf(lead, CHAIR_2, CHAIR_3, fourth);
    const { measure, read } = developedMeasure(lead, melody);
    const ownFloor = robotJourney(fourth, WORLD, BPM_TOP).floor;
    for (let step = 1; step <= 16; step++) {
      const onStep = entriesForStep(lookup, WORLD, BPM_TOP, at(measure, step), ROW_0, four);
      const first = of(onStep, 'lead');
      const later = of(onStep, 'l2');
      expect(later.map((e) => e.event), `step ${step}`).toEqual(first.map((e) => e.event));
      expect(later.map((e) => e.isGroupAccent), `step ${step}`).toEqual(first.map((e) => e.isGroupAccent));
      expect(later.every((e) => e.level === read.level && e.floor === ownFloor), `step ${step}`).toBe(true);
    }
    // At home (no level), the later lead's entries carry neither level nor floor, as the first lead's do not.
    const home = of(entriesForStep(lookup, WORLD, BPM_TOP, at(0, 5), ROW_0, four), 'l2');
    expect(home.map((e) => [e.event.id, e.level, e.floor])).toEqual([['L-1', undefined, undefined]]);
  });

  it('a later lead follows the first lead\'s bar as it changes: a new position, then a new melody', () => {
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16 });
    const fourth = robot('l2', { companyId: 'co', compositionSeed: 0.55 });
    const melody = homeBar('L');
    register('lead', melody, lead);
    register('l2', homeBar('own4'), fourth);
    const seated = seats(['lead', 'lead', 'lead'], ['l2', 'lead', 'lead']);
    const lookup = storeOf(lead, fourth);
    const { measure: away, bar } = developedMeasure(lead, melody);
    const later = (measure: number, step: number) =>
      of(entriesForStep(lookup, WORLD, BPM_TOP, at(measure, step), ROW_0, seated), 'l2').map((e) => e.event);
    const steps = (events: MelodyEvent[]) => [...new Set(events.map((e) => e.startStep))];
    for (const step of steps(melody)) expect(later(0, step), `home, step ${step}`).toEqual(melody.filter((e) => e.startStep === step));
    for (const step of steps(bar)) expect(later(away, step), `away, step ${step}`).toEqual(bar.filter((e) => e.startStep === step));
    const edited = homeBar('E', [1, 3, 5, 7]);
    register('lead', edited, lead);
    for (const step of steps(edited)) expect(later(0, step), `edited, step ${step}`).toEqual(edited.filter((e) => e.startStep === step));
  });
});

// Roadmap 99 Task 21 (Gate B, Crawford 2026-12-03: "Add the memo first"): a chair's seeded version (seatChair) never
// changes inside a world, so it is drawn once and kept, not drawn again every step (Task 20's cost run).
describe('entriesForStep — a chair\'s seeded version is kept (roadmap 99 Task 21)', () => {
  const draw = vi.mocked(seatChair);
  const LEAD = robot('lead', { companyId: 'co' });
  const CHAIR_2 = robot('c2', { companyId: 'co', compositionSeed: 0.81, octaveRange: [4, 5] });
  const CHAIR_3 = robot('c3', { companyId: 'co', compositionSeed: 0.12 });
  const LATER = robot('l2', { companyId: 'co', compositionSeed: 0.55 });
  const FOUR = seats(['lead', 'lead', 'lead'], ['c2', 'second', 'lead'], ['c3', 'third', 'lead'], ['l2', 'lead', 'lead']);
  const OTHER_WORLD = '0:0';

  /** The draws for one robot id since the last clear, by world key. */
  const drawsOf = (id: string) => draw.mock.calls.filter(([, robotId]) => robotId === id).map(([worldKey]) => worldKey);

  /** Every step of measures 3 to 5 read once. */
  const readThreeMeasures = (lookup: (id: string) => Robot | undefined, worldKey = WORLD) => {
    for (const measure of [3, 4, 5]) for (let step = 1; step <= 16; step++) entriesForStep(lookup, worldKey, BPM_TOP, at(measure, step), ROW_0, FOUR);
  };

  /** A chair's notes over the home bar's four steps, in one world. */
  const chairNotes = (lookup: (id: string) => Robot | undefined, worldKey: string) =>
    [1, 5, 9, 13].flatMap((step) => of(entriesForStep(lookup, worldKey, BPM_TOP, at(3, step), ROW_0, FOUR), 'c2').map((e) => e.event));

  beforeEach(() => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own2'), CHAIR_2);
    register('c3', homeBar('own3'), CHAIR_3);
    register('l2', homeBar('own4'), LATER);
    draw.mockClear();
  });

  it('each chair draws its version once over three measures of steps', () => {
    readThreeMeasures(storeOf(LEAD, CHAIR_2, CHAIR_3, LATER));
    expect(drawsOf('c2')).toEqual([WORLD]);
    expect(drawsOf('c3')).toEqual([WORLD]);
  });

  it('the first lead and a later lead draw none', () => {
    readThreeMeasures(storeOf(LEAD, CHAIR_2, CHAIR_3, LATER));
    expect(drawsOf('lead')).toEqual([]);
    expect(drawsOf('l2')).toEqual([]);
  });

  it('the kept version sings what a fresh draw gives, on every read', () => {
    const lookup = storeOf(LEAD, CHAIR_2, CHAIR_3, LATER);
    const fresh = chairEvents(ROW_0, homeBar('L'), 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange);
    expect(chairNotes(lookup, WORLD)).toEqual(fresh);
    expect(chairNotes(lookup, WORLD)).toEqual(fresh);
  });

  it('a new world draws again, and the chair sings the new world\'s version at once', () => {
    const lookup = storeOf(LEAD, CHAIR_2, CHAIR_3, LATER);
    const inOther = chairEvents(ROW_0, homeBar('L'), 'second', seatChair(OTHER_WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange);
    const inWorld = chairEvents(ROW_0, homeBar('L'), 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange);
    expect(inOther, 'the two worlds move the home bar differently').not.toEqual(inWorld); // precondition
    expect(chairNotes(lookup, WORLD)).toEqual(inWorld);
    draw.mockClear();
    expect(chairNotes(lookup, OTHER_WORLD)).toEqual(inOther);
    expect(drawsOf('c2')).toEqual([OTHER_WORLD]);
    expect(chairNotes(lookup, WORLD)).toEqual(inWorld);
  });

  it('a new world whose draw keeps the chair\'s direction still sings the new world\'s rolls, not the kept bar', () => {
    // An oracle list of ids: the first whose direction is the same in both worlds while its moved home bar is not.
    const movedIn = (worldKey: string, id: string) =>
      chairEvents(ROW_0, homeBar('L'), 'second', seatChair(worldKey, id), LEAD.octaveRange, CHAIR_2.octaveRange);
    const id = Array.from({ length: 50 }, (_, i) => `same-way-${i}`).find(
      (candidate) =>
        seatChair(WORLD, candidate).up === seatChair(OTHER_WORLD, candidate).up &&
        JSON.stringify(movedIn(WORLD, candidate)) !== JSON.stringify(movedIn(OTHER_WORLD, candidate)),
    );
    expect(id, 'an id keeping its direction across the two worlds within 50').toBeDefined();
    const chair = robot(id!, { companyId: 'co', octaveRange: [4, 5] });
    register(id!, homeBar('own'), chair);
    const lookup = storeOf(LEAD, chair);
    const two = seats(['lead', 'lead', 'lead'], [id!, 'second', 'lead']);
    const notesIn = (worldKey: string) =>
      [1, 5, 9, 13].flatMap((step) => of(entriesForStep(lookup, worldKey, BPM_TOP, at(3, step), ROW_0, two), id!).map((e) => e.event));
    expect(notesIn(WORLD)).toEqual(movedIn(WORLD, id!));
    expect(notesIn(OTHER_WORLD)).toEqual(movedIn(OTHER_WORLD, id!));
  });

  it('a chair registered again draws again', () => {
    const lookup = storeOf(LEAD, CHAIR_2, CHAIR_3, LATER);
    readThreeMeasures(lookup);
    register('c2', homeBar('again'), CHAIR_2);
    readThreeMeasures(lookup);
    expect(drawsOf('c2')).toEqual([WORLD, WORLD]);
  });
});

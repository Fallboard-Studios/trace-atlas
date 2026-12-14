// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { chairEvents, seatChair, type Seat } from '../companySeats';
import { stepInPalette } from '../harmonySystem';
import {
  calmLimit,
  developMelody,
  developmentOptionsOf,
  groupPath,
  levelAtFullness,
  positionAtFullness,
} from '../melodyDevelopment';
import type { Part } from '../sectionGroups';
import { FULLNESS_AS_WRITTEN } from '../../constants';
import { entriesForStep, registerMelody, sungBarOf, unregisterMelody, type MelodyEventEntry, type SungBar } from './melodyRegistry';

// The chair's move and its seeded version, wrapped so a case can count how often a chair's bar is built (roadmap 99
// Task 12) and how often its version is drawn (Task 21).
vi.mock('../companySeats', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../companySeats')>();
  return { ...actual, chairEvents: vi.fn(actual.chairEvents), seatChair: vi.fn(actual.seatChair) };
});

// The changes, wrapped so a case can count how often a robot's developed bar is built (HOW_BUSY Task 24).
vi.mock('../melodyDevelopment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../melodyDevelopment')>();
  return { ...actual, developMelody: vi.fn(actual.developMelody) };
});

// ========================================
// FIXTURES
// ========================================

const WORLD = '12:68';
const BPM_TOP = 100;
/** The old chord table's rows 0 and 5, fixture palettes since CHORD_GRAMMAR Task 26 (C maj7 with a ninth; Am11). */
const ROW_0 = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
const ROW_5 = ['A', 'D', 'C', 'G', 'E', 'C', 'A', 'E'];
const NO_SEATS: ReadonlyMap<string, Seat> = new Map();
const NO_PARTS: ReadonlyMap<string, Part> = new Map();
/** The song's place in the setlist (songPlace): the path's trip. */
const PLACE = 2;
/** A slow attack, so a robot's floor differs from the fixture's (only the attack is read). */
const SLOW_ATTACK = { adsr: { attack: 1.2 } } as unknown as Robot['audioAttributes'];

/** A home bar: four notes on steps 1, 5, 9 and 13, slots climbing, in octave 4. */
function homeBar(prefix: string, slots: readonly number[] = [0, 2, 4, 6]): MelodyEvent[] {
  return [1, 5, 9, 13].map((startStep, i) => ({ id: `${prefix}-${i}`, startStep, length: '8n' as const, noteIndex: slots[i], octave: 4 }));
}

/** A stored robot as the registry reads it (developmentOptionsOf's inputs, the company, the click track, the motif
 *  length). */
function robot(id: string, patch: Partial<Robot> = {}): Robot {
  return {
    id,
    compositionSeed: 0.37,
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

/** A part at `fullness`: in front, by seat, no fade (sectionGroups' Part). */
const partAt = (fullness: number, extra: Partial<Part> = {}): Part => ({ fullness, behind: false, own: false, fade: [1, 1], ...extra });

/** Parts from [robot id, fullness] rows. */
const partsOf = (...rows: [string, number][]): ReadonlyMap<string, Part> => new Map(rows.map(([id, fullness]) => [id, partAt(fullness)]));

/** What `stored` playing `melody` plays at `fullness` on PLACE, by the real changes: the position, the level, the
 *  options the changes read and the bar (HOW_BUSY §1.7). The oracle, never the registry. */
function expectedAt(stored: Robot, melody: MelodyEvent[], fullness: number) {
  const options = developmentOptionsOf(stored, BPM_TOP);
  const position = positionAtFullness(fullness, options.maxIntensity, calmLimit(melody));
  const variation = groupPath(WORLD, stored.companyId, PLACE);
  const { maxIntensity: _maxIntensity, ...developing } = options;
  return { position, level: levelAtFullness(fullness), floor: options.floor, bar: developMelody(melody, position, { ...developing, variation }) };
}

/** The first fullness (26 to 100) where `stored` playing `melody` has a developed bar with a stepped note (and one
 *  `also` accepts), and what it plays there: an oracle list, never a loop on the function under test. */
function developedFullness(stored: Robot, melody: MelodyEvent[], also: (bar: MelodyEvent[]) => boolean = () => true) {
  const found = Array.from({ length: 75 }, (_, i) => FULLNESS_AS_WRITTEN + 1 + i)
    .map((fullness) => ({ fullness, ...expectedAt(stored, melody, fullness) }))
    .find(({ position, bar }) => position > 0 && bar.some((e) => e.pitchStep) && also(bar));
  expect(found, 'a developed fullness with a stepped note').toBeDefined();
  return found!;
}

/** Every entry `robotId` reads over a bar's sixteen steps. */
const wholeBar = (read: (step: number) => MelodyEventEntry[], robotId: string) =>
  Array.from({ length: 16 }, (_, i) => i + 1).flatMap((step) => of(read(step), robotId));

// ========================================
// TESTS
// ========================================

// Roadmap 99 Task 11 (docs/tasks/COMPANY_MELODY.md): the pin for the barOnMeasure refactor, written against
// entriesForStep as it stood before the split. Task 12 hands every case the chord's notes and no seats; HOW_BUSY Task
// 24 hands each its parts and the song's place, and the developed robot is developed by its part, not a journey.
describe('entriesForStep — each robot plays its own (the pin for barOnMeasure)', () => {
  it('a lead and a freelancer each get their own entries on a step, in registration order', () => {
    const lead = robot('lead', { companyId: 'co' });
    const free = robot('free');
    register('lead', homeBar('L'), lead);
    register('free', homeBar('F'), free);
    const onStep = entriesForStep(storeOf(lead, free), WORLD, BPM_TOP, at(3, 5), ROW_0, NO_SEATS, NO_PARTS, PLACE);
    expect(onStep.map((e) => [e.robotId, e.event.id])).toEqual([['lead', 'L-1'], ['free', 'F-1']]);
    expect(onStep.every((e) => e.level === undefined && e.floor === undefined)).toBe(true);
  });

  it('a step with no note gives nothing for that robot', () => {
    register('lead', homeBar('L'), robot('lead'));
    expect(entriesForStep(() => robot('lead'), WORLD, BPM_TOP, at(3, 2), ROW_0, NO_SEATS, partsOf(['lead', 80]), PLACE)).toEqual([]);
  });

  it('a developed robot gets its developed entries, with its level and floor', () => {
    const stored = robot('dev', { journeyMaxIntensity: 16 });
    const melody = homeBar('D');
    register('dev', melody, stored);
    const { fullness, level, floor, bar } = developedFullness(stored, melody);
    const step = bar[0].startStep;
    const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(3, step), ROW_0, NO_SEATS, partsOf(['dev', fullness]), PLACE);
    expect(onStep.map((e) => e.event)).toEqual(bar.filter((e) => e.startStep === step));
    expect(onStep.every((e) => e.level === level && e.floor === floor)).toBe(true);
  });

  it('a Click Track robot plays the click track on every step, whatever it registered', () => {
    const stored = robot('click', { clickTrackActive: true, journeyMaxIntensity: 16 });
    register('click', homeBar('C'), stored);
    const click = buildClickTrackMelody(3);
    for (const step of [1, 2, 7, 16]) {
      const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(40, step), ROW_0, NO_SEATS, partsOf(['click', 90]), PLACE);
      expect(onStep.map((e) => e.event), `step ${step}`).toEqual(click.filter((e) => e.startStep === step));
      expect(onStep.every((e) => e.clickTrack === true && e.level === undefined)).toBe(true);
    }
  });

  it('a robot the store does not hold plays what it registered', () => {
    register('ghost', homeBar('G'), robot('ghost', { journeyMaxIntensity: 16 }));
    const onStep = entriesForStep(() => undefined, WORLD, BPM_TOP, at(40, 9), ROW_0, NO_SEATS, partsOf(['ghost', 90]), PLACE);
    expect(onStep.map((e) => [e.event.id, e.level])).toEqual([['G-2', undefined]]);
  });
});

// HOW_BUSY Task 24 (docs/specs/HOW_BUSY.md §1.7, A13, A14): a robot's bar is its home melody at its group's fullness,
// thinned under FULLNESS_AS_WRITTEN and developed over it to its Max Intensity, on its company's path for the song.
describe('entriesForStep — a robot plays its part (HOW_BUSY Task 24)', () => {
  const build = vi.mocked(developMelody);
  /** A bar the changes can work on from both sides: an eighth, three quarters and an eighth. */
  const MELODY: MelodyEvent[] = [
    { id: 'M-0', startStep: 1, length: '8n', noteIndex: 0, octave: 4 },
    { id: 'M-1', startStep: 3, length: '4n', noteIndex: 2, octave: 4 },
    { id: 'M-2', startStep: 7, length: '4n', noteIndex: 4, octave: 4 },
    { id: 'M-3', startStep: 11, length: '4n', noteIndex: 6, octave: 4 },
    { id: 'M-4', startStep: 15, length: '8n', noteIndex: 1, octave: 4 },
  ];
  const FULLNESS_SWEEP = Array.from({ length: 21 }, (_, i) => i * 5);
  /** One robot's whole bar at `fullness`, read through the registry. */
  const barAt = (stored: Robot, fullness: number | undefined, lookup: (id: string) => Robot | undefined = () => stored) =>
    wholeBar(
      (step) =>
        entriesForStep(lookup, WORLD, BPM_TOP, at(7, step), ROW_0, NO_SEATS, fullness === undefined ? NO_PARTS : partsOf([stored.id, fullness]), PLACE),
      stored.id,
    );
  /** The start and length of each event: a bar's rhythm. */
  const rhythm = (events: MelodyEvent[]) => events.map((e) => [e.startStep, e.sixteenths ?? e.length]);

  beforeEach(() => {
    build.mockClear();
  });

  it('plays the home melody at a fullness of 25 (FULLNESS_AS_WRITTEN): the registered events themselves', () => {
    const stored = robot('r', { journeyMaxIntensity: 8 });
    register('r', MELODY, stored);
    const events = barAt(stored, FULLNESS_AS_WRITTEN).map((e) => e.event);
    expect(events).toEqual(MELODY);
    events.forEach((event, i) => expect(event).toBe(MELODY[i]));
  });

  it('at every fullness plays the oracle bar: thinned under 25, developed over it, to its Max Intensity at 100', () => {
    const stored = robot('r', { journeyMaxIntensity: 8, compositionSeed: 0.81 });
    register('r', MELODY, stored);
    for (const fullness of FULLNESS_SWEEP) {
      const { bar } = expectedAt(stored, MELODY, fullness);
      expect(barAt(stored, fullness).map((e) => e.event), `fullness ${fullness}`).toEqual(bar);
    }
    // Thinned to the bar's first note alone at 0; Max Intensity's eight changes at 100.
    expect(rhythm(barAt(stored, 0).map((e) => e.event))).toEqual([[1, 16]]);
    expect(barAt(stored, 100).map((e) => e.event)).toEqual(developMelody(MELODY, 8, { ...developmentOptionsOf(stored, BPM_TOP), variation: groupPath(WORLD, undefined, PLACE) }));
    expect(barAt(stored, 100).length).toBeGreaterThan(MELODY.length);
  });

  it('a robot at Max Intensity 0 thins under 25 and plays as written from 25 up', () => {
    const stored = robot('r', { journeyMaxIntensity: 0 });
    register('r', MELODY, stored);
    expect(barAt(stored, 0).map((e) => e.event)).toHaveLength(1);
    expect(barAt(stored, 10).map((e) => e.event).length).toBeLessThan(MELODY.length);
    for (const fullness of FULLNESS_SWEEP.filter((f) => f >= FULLNESS_AS_WRITTEN)) {
      expect(barAt(stored, fullness).map((e) => e.event), `fullness ${fullness}`).toEqual(MELODY);
    }
  });

  it('two members of a seeded company at one fullness make the same rhythm changes', () => {
    const a = robot('a', { companyId: 'co', compositionSeed: 0.1, journeyMaxIntensity: 12 });
    const b = robot('b', { companyId: 'co', compositionSeed: 0.9, journeyMaxIntensity: 12 });
    register('a', MELODY, a);
    register('b', MELODY.map((e) => ({ ...e, id: `b-${e.id}`, noteIndex: 7 - e.noteIndex })), b);
    const lookup = storeOf(a, b);
    let moved = 0;
    for (const fullness of FULLNESS_SWEEP) {
      const ofA = rhythm(barAt(a, fullness, lookup).map((e) => e.event));
      expect(rhythm(barAt(b, fullness, lookup).map((e) => e.event)), `fullness ${fullness}`).toEqual(ofA);
      if (JSON.stringify(ofA) !== JSON.stringify(rhythm(MELODY))) moved++;
    }
    expect(moved).toBeGreaterThan(10);
  });

  it('the entries carry the fullness level and the robot floor, whatever its Max Intensity (A13)', () => {
    const stored = robot('r', { journeyMaxIntensity: 0, audioAttributes: SLOW_ATTACK });
    register('r', MELODY, stored);
    const floor = developmentOptionsOf(stored, BPM_TOP).floor;
    expect(floor).toBeGreaterThan(1); // precondition: the slow attack's floor, not the default
    for (const fullness of [0, 10, 40, 100]) {
      const entries = barAt(stored, fullness);
      expect(entries.length, `fullness ${fullness}`).toBeGreaterThan(0);
      for (const entry of entries) expect([entry.level, entry.floor], `fullness ${fullness}`).toEqual([levelAtFullness(fullness), floor]);
    }
    // At as written the level is 0 and the entries are the registered ones, with neither.
    expect(barAt(stored, FULLNESS_AS_WRITTEN).every((e) => e.level === undefined && e.floor === undefined)).toBe(true);
  });

  it('a robot with no part plays its home bar at level 0 (A14)', () => {
    const stored = robot('r', { journeyMaxIntensity: 16 });
    register('r', MELODY, stored);
    const entries = barAt(stored, undefined);
    expect(entries.map((e) => e.event)).toEqual(MELODY);
    expect(entries.every((e) => e.level === undefined && e.floor === undefined)).toBe(true);
    // Another robot's part is not its own.
    const other = wholeBar((step) => entriesForStep(() => stored, WORLD, BPM_TOP, at(7, step), ROW_0, NO_SEATS, partsOf(['someone', 90]), PLACE), 'r');
    expect(other.map((e) => e.event)).toEqual(MELODY);
  });

  it('takes its path from its company and the place: another company or another place, another order', () => {
    const inCo = (companyId: string) => robot('r', { companyId, journeyMaxIntensity: 12 });
    register('r', MELODY, inCo('co-1'));
    const at3 = (stored: Robot, place: number) =>
      [26, 35, 45, 55].map((fullness) =>
        wholeBar((step) => entriesForStep(() => stored, WORLD, BPM_TOP, at(7, step), ROW_0, NO_SEATS, partsOf(['r', fullness]), place), 'r')
          .map((e) => `${e.event.startStep}:${e.event.sixteenths ?? e.event.length}`)
          .join(' '),
      );
    const places = [0, 1, 2, 3, 4, 5].map((place) => at3(inCo('co-1'), place).join(' / '));
    expect(new Set(places).size).toBeGreaterThan(1);
    const companies = ['co-1', 'co-2', 'co-3', 'co-4'].map((companyId) => [0, 1, 2].map((place) => at3(inCo(companyId), place).join(' / ')).join(' | '));
    expect(new Set(companies).size).toBeGreaterThan(1);
  });

  it('builds a developed bar once while the position holds, and again when the fullness moves it', () => {
    const stored = robot('r', { journeyMaxIntensity: 4 });
    register('r', MELODY, stored);
    // Max Intensity 4: positions 2 at 60 and 62 (1.87 and 1.97 rounded), 3 at 75.
    expect([60, 62, 75].map((f) => positionAtFullness(f, 4, calmLimit(MELODY)))).toEqual([2, 2, 3]); // precondition
    build.mockClear();
    const first = barAt(stored, 60);
    expect(build).toHaveBeenCalledTimes(1); // sixteen steps, one build
    const same = barAt(stored, 62);
    expect(build).toHaveBeenCalledTimes(1);
    same.forEach((entry, i) => expect(entry.event).toBe(first[i].event)); // the kept bar, not a new one
    barAt(stored, 75);
    expect(build).toHaveBeenCalledTimes(2);
    barAt(stored, 60);
    expect(build).toHaveBeenCalledTimes(2); // still kept
  });

  it('keeps the positions read most recently: a position read again outlives a fifth, and the least recent goes', () => {
    const stored = robot('r', { journeyMaxIntensity: 16 });
    register('r', MELODY, stored);
    // Five fullnesses at five positions over home: 1, 3, 5, 7 and 9 changes.
    const [live, first, second, third, fifth] = [30, 39, 49, 58, 67];
    expect([live, first, second, third, fifth].map((f) => positionAtFullness(f, 16, calmLimit(MELODY)))).toEqual([1, 3, 5, 7, 9]); // precondition
    for (const fullness of [live, first, second, third, live]) barAt(stored, fullness); // four kept, `live` read last
    build.mockClear();
    barAt(stored, fifth); // one of the four goes
    expect(build).toHaveBeenCalledTimes(1);
    barAt(stored, live);
    expect(build).toHaveBeenCalledTimes(1); // still kept
    barAt(stored, first);
    expect(build).toHaveBeenCalledTimes(2); // the least recent was the one that went
  });

  describe('a store edit is heard on the next read, with no new registration', () => {
    /** Reads `before` at the first sweep fullness where the edit moves the oracle bar, then edits it and reads again. */
    function across(before: Partial<Robot>, edit: (r: Robot) => void) {
      const stored = robot('r', { journeyMaxIntensity: 6, ...before });
      register('r', MELODY, stored);
      const after = robot('r', { journeyMaxIntensity: 6, ...before });
      edit(after);
      const fullness = FULLNESS_SWEEP.find((f) => JSON.stringify(expectedAt(stored, MELODY, f).bar) !== JSON.stringify(expectedAt(after, MELODY, f).bar));
      expect(fullness, 'a fullness where the edit moves the bar').toBeDefined();
      const was = barAt(stored, fullness!).map((e) => e.event);
      expect(was).toEqual(expectedAt(stored, MELODY, fullness!).bar);
      edit(stored);
      expect(barAt(stored, fullness!).map((e) => e.event)).toEqual(expectedAt(after, MELODY, fullness!).bar);
    }

    it('Max Intensity', () => {
      across({}, (r) => { r.journeyMaxIntensity = 16; });
    });

    it('the company (the path)', () => {
      across({ companyId: 'co-1' }, (r) => { r.companyId = 'co-2'; });
    });

    it('the attack (the floor)', () => {
      across({}, (r) => { r.audioAttributes = SLOW_ATTACK; });
    });

    it('the octave range (the octave jumps stay inside it)', () => {
      across({ journeyMaxIntensity: 16, octaveRange: [3, 6] }, (r) => { r.octaveRange = [4, 4]; });
    });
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
      const chair = of(entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, NO_PARTS, PLACE), 'c2');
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
    const read = (step: number) => entriesForStep(storeOf(LEAD, CHAIR_2, CHAIR_3), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, NO_PARTS, PLACE);
    const second = [1, 5, 9, 13].flatMap((step) => of(read(step), 'c2').map((e) => [e.event.noteIndex, e.event.octave]));
    const third = [1, 5, 9, 13].flatMap((step) => of(read(step), 'c3').map((e) => [e.event.noteIndex, e.event.octave]));
    expect(third).toEqual(moved(homeBar('L'), 'third', CHAIR_3).map((e) => [e.noteIndex, e.octave]));
    expect(third).not.toEqual(second);
  });

  it('the lead and a freelancer beside the company each get their own', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    register('free', homeBar('F'), FREE);
    const onStep = entriesForStep(storeOf(LEAD, CHAIR_2, FREE), WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'lead').map((e) => e.event)).toEqual(homeBar('L').filter((e) => e.startStep === 5));
    expect(of(onStep, 'free').map((e) => e.event)).toEqual(homeBar('F').filter((e) => e.startStep === 5));
    expect(of(onStep, 'c2')).toHaveLength(1);
  });

  it('a chair follows a developed lead as it sounds: the level is the lead\'s, the floor its own', () => {
    // A lead of one octave, at a fullness where its range turns a stepped note back: the chair moves from the note as
    // it sounds inside the lead's range, not as it would sound unbounded.
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16, octaveRange: [4, 4] });
    const melody = homeBar('L', [1, 3, 5, 7]);
    register('lead', melody, lead);
    register('c2', homeBar('own'), CHAIR_2);
    const turnedBack = (e: MelodyEvent) =>
      e.pitchStep !== undefined &&
      stepInPalette(ROW_0, e.noteIndex, e.octave, e.pitchStep, [4, 4]).octave !== stepInPalette(ROW_0, e.noteIndex, e.octave, e.pitchStep).octave;
    const { fullness, level, bar } = developedFullness(lead, melody, (b) => b.some(turnedBack));
    const chairFloor = developmentOptionsOf(CHAIR_2, BPM_TOP).floor;
    expect(chairFloor).not.toBe(developmentOptionsOf(lead, BPM_TOP).floor); // precondition
    const expected = moved(bar, 'second', CHAIR_2, ROW_0, lead);
    const company = partsOf(['lead', fullness], ['c2', fullness]);
    for (const step of new Set(bar.map((e) => e.startStep))) {
      const chair = of(entriesForStep(storeOf(lead, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, company, PLACE), 'c2');
      expect(chair.map((e) => e.event), `step ${step}`).toEqual(expected.filter((e) => e.startStep === step));
      expect(chair.every((e) => e.level === level && e.floor === chairFloor), `step ${step}`).toBe(true);
    }
  });

  it('a chair follows its lead\'s bar at the lead\'s part, not its own (HOW_BUSY Task 24, A19)', () => {
    // A chair whose own part reads as written (a robot moved in mid-section keeps its laid group's fullness), under a
    // lead at a developed fullness: it sings the lead's developed bar, at the lead's level.
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16 });
    const melody = homeBar('L', [1, 3, 5, 7]);
    register('lead', melody, lead);
    register('c2', homeBar('own'), CHAIR_2);
    const { fullness, level, bar } = developedFullness(lead, melody);
    const expected = moved(bar, 'second', CHAIR_2, ROW_0, lead);
    const split = partsOf(['lead', fullness], ['c2', FULLNESS_AS_WRITTEN]);
    const chair = wholeBar((step) => entriesForStep(storeOf(lead, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, split, PLACE), 'c2');
    expect(chair.map((e) => e.event)).toEqual(expected);
    expect(chair.every((e) => e.level === level)).toBe(true);
    // With no part for the lead, the chair sings the lead's home bar, whatever its own part reads.
    const leadless = partsOf(['c2', 100]);
    const home = wholeBar((step) => entriesForStep(storeOf(lead, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, leadless, PLACE), 'c2');
    expect(home.map((e) => e.event)).toEqual(moved(melody, 'second', CHAIR_2, ROW_0, lead));
    expect(home.every((e) => e.level === undefined)).toBe(true);
  });

  it('a chair whose lead has nothing registered plays its own melody', () => {
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a chair whose lead the store does not hold plays its own melody', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(CHAIR_2), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a chair the store does not hold plays what it registered', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const onStep = entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 9), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'c2').map((e) => e.event.id)).toEqual(['own-2']);
  });

  it('a Click Track chair plays the click track', () => {
    const clicking = robot('c2', { ...CHAIR_2, clickTrackActive: true });
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), clicking);
    const onStep = entriesForStep(storeOf(LEAD, clicking), WORLD, BPM_TOP, at(3, 2), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'c2').map((e) => e.event)).toEqual(buildClickTrackMelody(4).filter((e) => e.startStep === 2));
  });

  it('a Click Track lead is followed as registered: the chair moves the click track', () => {
    const clicking = robot('lead', { ...LEAD, clickTrackActive: true });
    register('lead', homeBar('L'), clicking);
    register('c2', homeBar('own'), CHAIR_2);
    const expected = moved(buildClickTrackMelody(3), 'second', CHAIR_2, ROW_0, clicking);
    const onStep = entriesForStep(storeOf(clicking, CHAIR_2), WORLD, BPM_TOP, at(3, 6), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(of(onStep, 'c2').map((e) => e.event)).toEqual(expected.filter((e) => e.startStep === 6));
  });

  it('the kept bar is built once and read as a map while nothing changes, across steps and measures', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    build.mockClear();
    for (const measure of [3, 4, 5]) for (let step = 1; step <= 16; step++) entriesForStep(lookup, WORLD, BPM_TOP, at(measure, step), ROW_0, SEATED, NO_PARTS, PLACE);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('the kept bar is rebuilt when the role, the chord row or the lead\'s position changes', () => {
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16 });
    const melody = homeBar('L');
    register('lead', melody, lead);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(lead, CHAIR_2);
    const { fullness: away } = developedFullness(lead, melody);
    build.mockClear();
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_0, SEATED, NO_PARTS, PLACE); // home
    expect(build).toHaveBeenCalledTimes(1);
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_0, seats(['lead', 'lead', 'lead'], ['c2', 'third', 'lead']), NO_PARTS, PLACE); // the role
    expect(build).toHaveBeenCalledTimes(2);
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_5, SEATED, NO_PARTS, PLACE); // the chord row
    expect(build).toHaveBeenCalledTimes(3);
    entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), ROW_0, SEATED, partsOf(['lead', away], ['c2', away]), PLACE); // the lead's position
    expect(build).toHaveBeenCalledTimes(4);
  });

  // The ladder from chord tones (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 27): the chord's mark reaches the chair.
  // A fixture row: C G E D A C E G# with G# (slot 7) masked.
  const MASKED_ROW = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
  const ALL_TONES = [true, true, true, true, true, true, true, true];
  const SLOT_7_MASKED = [true, true, true, true, true, true, true, false];
  const SLOT_6_MASKED = [true, true, true, true, true, true, false, true];

  it('the kept bar is rebuilt when only the chord-tone mask changes, and kept while it holds (CHORD_GRAMMAR Task 27)', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    const read = (tones: readonly boolean[]) =>
      entriesForStep(lookup, WORLD, BPM_TOP, at(0, 1), MASKED_ROW, SEATED, NO_PARTS, PLACE, tones);
    build.mockClear();
    read(ALL_TONES);
    expect(build).toHaveBeenCalledTimes(1);
    read(SLOT_7_MASKED);
    expect(build).toHaveBeenCalledTimes(2);
    read(SLOT_7_MASKED);
    expect(build).toHaveBeenCalledTimes(2); // kept
    read(SLOT_6_MASKED);
    expect(build).toHaveBeenCalledTimes(3);
  });

  it('a chair on a row with a masked note sings chairEvents with the mask: it steps over it (CHORD_GRAMMAR Task 27)', () => {
    const bar = homeBar('L', [2, 1, 2, 0]); // E4 G4 E4 C4: up two, one, two, two, so G#4 three times unmasked
    register('lead', bar, LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const chair = seatChair(WORLD, CHAIR_2.id);
    const plain = chairEvents(MASKED_ROW, bar, 'second', chair, LEAD.octaveRange, CHAIR_2.octaveRange);
    const masked = chairEvents(MASKED_ROW, bar, 'second', chair, LEAD.octaveRange, CHAIR_2.octaveRange, SLOT_7_MASKED);
    expect(plain.some((e) => e.noteIndex === 7)).toBe(true); // precondition: unmasked, the chair lands on G#
    const sung = wholeBar(
      (step) => entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, step), MASKED_ROW, SEATED, NO_PARTS, PLACE, SLOT_7_MASKED),
      'c2',
    );
    expect(sung.map((e) => e.event)).toEqual(masked);
    expect(sung.some((e) => e.event.noteIndex === 7)).toBe(false);
  });

  it('a lead that registers a new melody is followed at once, its old bar not reused', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    entriesForStep(lookup, WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED, NO_PARTS, PLACE);
    const edited = homeBar('E', [1, 3, 5, 7]);
    register('lead', edited, LEAD);
    const chair = of(entriesForStep(lookup, WORLD, BPM_TOP, at(3, 5), ROW_0, SEATED, NO_PARTS, PLACE), 'c2');
    expect(chair.map((e) => e.event)).toEqual(moved(edited, 'second', CHAIR_2).filter((e) => e.startStep === 5));
  });

  it('a robot seated lead of its own company plays its own, as a robot with no seat does', () => {
    register('lead', homeBar('L'), LEAD);
    const alone = entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 5), ROW_0, seats(['lead', 'lead', 'lead']), NO_PARTS, PLACE);
    expect(alone).toEqual(entriesForStep(storeOf(LEAD), WORLD, BPM_TOP, at(3, 5), ROW_0, NO_SEATS, NO_PARTS, PLACE));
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
    const { fullness, level } = developedFullness(lead, melody);
    const company = partsOf(['lead', fullness], ['c2', fullness], ['c3', fullness], ['l2', fullness]);
    const ownFloor = developmentOptionsOf(fourth, BPM_TOP).floor;
    for (let step = 1; step <= 16; step++) {
      const onStep = entriesForStep(lookup, WORLD, BPM_TOP, at(3, step), ROW_0, four, company, PLACE);
      const first = of(onStep, 'lead');
      const later = of(onStep, 'l2');
      expect(later.map((e) => e.event), `step ${step}`).toEqual(first.map((e) => e.event));
      expect(later.map((e) => e.isGroupAccent), `step ${step}`).toEqual(first.map((e) => e.isGroupAccent));
      expect(later.every((e) => e.level === level && e.floor === ownFloor), `step ${step}`).toBe(true);
    }
    // At home (no level), the later lead's entries carry neither level nor floor, as the first lead's do not.
    const home = of(entriesForStep(lookup, WORLD, BPM_TOP, at(0, 5), ROW_0, four, NO_PARTS, PLACE), 'l2');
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
    const { fullness: away, bar } = developedFullness(lead, melody);
    const later = (fullness: number, step: number) =>
      of(entriesForStep(lookup, WORLD, BPM_TOP, at(3, step), ROW_0, seated, partsOf(['lead', fullness], ['l2', fullness]), PLACE), 'l2').map((e) => e.event);
    const steps = (events: MelodyEvent[]) => [...new Set(events.map((e) => e.startStep))];
    const home = FULLNESS_AS_WRITTEN;
    for (const step of steps(melody)) expect(later(home, step), `home, step ${step}`).toEqual(melody.filter((e) => e.startStep === step));
    for (const step of steps(bar)) expect(later(away, step), `away, step ${step}`).toEqual(bar.filter((e) => e.startStep === step));
    const edited = homeBar('E', [1, 3, 5, 7]);
    register('lead', edited, lead);
    for (const step of steps(edited)) expect(later(home, step), `edited, step ${step}`).toEqual(edited.filter((e) => e.startStep === step));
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
    for (const measure of [3, 4, 5]) for (let step = 1; step <= 16; step++) entriesForStep(lookup, worldKey, BPM_TOP, at(measure, step), ROW_0, FOUR, NO_PARTS, PLACE);
  };

  /** A chair's notes over the home bar's four steps, in one world. */
  const chairNotes = (lookup: (id: string) => Robot | undefined, worldKey: string) =>
    [1, 5, 9, 13].flatMap((step) => of(entriesForStep(lookup, worldKey, BPM_TOP, at(3, step), ROW_0, FOUR, NO_PARTS, PLACE), 'c2').map((e) => e.event));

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
      [1, 5, 9, 13].flatMap((step) => of(entriesForStep(lookup, worldKey, BPM_TOP, at(3, step), ROW_0, two, NO_PARTS, PLACE), id!).map((e) => e.event));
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

// docs/tasks/THE_SINGER.md Task 21 (spec §1.12): a robot's sung bar is played first, then its seat's, then its own.
describe('entriesForStep — a sung bar first (roadmap 103 Task 21)', () => {
  const LEAD = robot('lead', { companyId: 'co', rhythmicMotifLength: { active: true, value: 8 } });
  const CHAIR_2 = robot('c2', { companyId: 'co', compositionSeed: 0.81, octaveRange: [4, 5], audioAttributes: SLOW_ATTACK });
  const FREE = robot('free');
  const SEATED = seats(['lead', 'lead', 'lead'], ['c2', 'second', 'lead']);

  /** A tune's bar: notes on steps 3, 7 and 11 (none on its own melody's 1, 5, 9, 13), a rest from 12. */
  const TUNE: MelodyEvent[] = [
    { id: 'tune-0', startStep: 3, length: '4n', noteIndex: 1, octave: 5 },
    { id: 'tune-1', startStep: 7, length: '8n', noteIndex: 3, octave: 5 },
    { id: 'tune-2', startStep: 11, length: '8n', noteIndex: 5, octave: 4 },
  ];
  /** Another bar of the tune: a different line on the same steps. */
  const TUNE_NEXT: MelodyEvent[] = TUNE.map((e, i) => ({ ...e, id: `next-${i}`, noteIndex: [6, 4, 0][i] }));

  const sungOf = (...rows: [string, SungBar][]): ReadonlyMap<string, SungBar> => new Map(rows);

  /** Every event `robotId` plays over a bar, read with `sung`. */
  const barRead = (
    lookup: (id: string) => Robot | undefined,
    robotId: string,
    sung: ReadonlyMap<string, SungBar> | undefined,
    parts: ReadonlyMap<string, Part> = NO_PARTS,
    seated: ReadonlyMap<string, Seat> = NO_SEATS,
  ) => wholeBar((step) => entriesForStep(lookup, WORLD, BPM_TOP, at(3, step), ROW_0, seated, parts, PLACE, undefined, sung), robotId);

  describe('sungBarOf', () => {
    it('holds the events it came from and its entries by step, every one the robot\'s, at level 0, unaccented', () => {
      const twoOnOne: MelodyEvent[] = [...TUNE, { id: 'tune-3', startStep: 7, length: '8n', noteIndex: 0, octave: 4 }];
      const bar = sungBarOf('free', twoOnOne, 'k');
      expect(bar.events).toEqual(twoOnOne);
      expect(bar.key).toBe('k');
      expect([...bar.byStep.keys()]).toEqual([3, 7, 11]);
      expect(bar.byStep.get(7)!.map((e) => e.event.id)).toEqual(['tune-1', 'tune-3']);
      const entries = [...bar.byStep.values()].flat();
      expect(entries.every((e) => e.robotId === 'free' && !e.isGroupAccent && e.level === undefined && !e.clickTrack)).toBe(true);
    });

    it('an empty bar has no steps', () => {
      expect(sungBarOf('free', [], 'k').byStep.size).toBe(0);
    });
  });

  it('a robot with a sung bar plays its note on the step and not its own melody\'s', () => {
    register('free', homeBar('own'), FREE);
    const sung = sungOf(['free', sungBarOf('free', TUNE, 'bar-1')]);
    expect(of(entriesForStep(storeOf(FREE), WORLD, BPM_TOP, at(3, 3), ROW_0, NO_SEATS, NO_PARTS, PLACE, undefined, sung), 'free').map((e) => e.event)).toEqual([TUNE[0]]);
    expect(entriesForStep(storeOf(FREE), WORLD, BPM_TOP, at(3, 5), ROW_0, NO_SEATS, NO_PARTS, PLACE, undefined, sung)).toEqual([]);
    expect(barRead(storeOf(FREE), 'free', sung).map((e) => e.event)).toEqual(TUNE);
  });

  it('on a rest in the sung bar it plays nothing, never its own melody', () => {
    register('free', homeBar('own'), FREE);
    const oneNote = sungOf(['free', sungBarOf('free', [{ id: 't', startStep: 1, length: '2n', noteIndex: 2, octave: 5 }], 'bar-1')]);
    for (const step of [5, 9, 13]) {
      expect(entriesForStep(storeOf(FREE), WORLD, BPM_TOP, at(3, step), ROW_0, NO_SEATS, NO_PARTS, PLACE, undefined, oneNote), `step ${step}`).toEqual([]);
    }
    expect(barRead(storeOf(FREE), 'free', oneNote).map((e) => e.event.id)).toEqual(['t']);
  });

  it('an empty sung bar plays nothing on every step of the bar', () => {
    register('free', homeBar('own'), FREE);
    expect(barRead(storeOf(FREE), 'free', sungOf(['free', sungBarOf('free', [], 'rest')]))).toEqual([]);
  });

  it('a sung bar is played as written, at level 0 and unaccented, whatever the robot\'s part and motif accent', () => {
    // A lead whose own motif accent falls on step 1, at a developed fullness: the tune's bar carries neither.
    const lead = robot('lead', { companyId: 'co', journeyMaxIntensity: 16, rhythmicMotifLength: { active: true, value: 8 } });
    const melody = homeBar('L', [1, 3, 5, 7]);
    register('lead', melody, lead);
    const { fullness } = developedFullness(lead, melody);
    const onOne: MelodyEvent[] = [{ id: 'one', startStep: 1, length: '4n', noteIndex: 4, octave: 5 }, ...TUNE];
    const read = barRead(storeOf(lead), 'lead', sungOf(['lead', sungBarOf('lead', onOne, 'bar-1')]), partsOf(['lead', fullness]));
    expect(read.map((e) => e.event)).toEqual(onOne);
    expect(read.every((e) => !e.isGroupAccent && e.level === undefined && e.floor === undefined)).toBe(true);
  });

  it('a robot with no sung bar plays as today, beside one that has one', () => {
    register('lead', homeBar('L'), LEAD);
    register('free', homeBar('own'), FREE);
    const lookup = storeOf(LEAD, FREE);
    const sung = sungOf(['free', sungBarOf('free', TUNE, 'bar-1')]);
    expect(barRead(lookup, 'lead', sung)).toEqual(barRead(lookup, 'lead', undefined));
    expect(barRead(lookup, 'lead', sung).map((e) => e.event)).toEqual(homeBar('L'));
    // An empty map of sung bars is the same as none.
    expect(barRead(lookup, 'free', new Map())).toEqual(barRead(lookup, 'free', undefined));
    expect(barRead(lookup, 'free', new Map()).map((e) => e.event)).toEqual(homeBar('own'));
  });

  it('a seated robot with a sung bar of its own plays that, not its seat\'s bar', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const sung = sungOf(['c2', sungBarOf('c2', TUNE, 'bar-1')]);
    expect(barRead(storeOf(LEAD, CHAIR_2), 'c2', sung, NO_PARTS, SEATED).map((e) => e.event)).toEqual(TUNE);
    // The lead, with none, plays its own.
    expect(barRead(storeOf(LEAD, CHAIR_2), 'lead', sung, NO_PARTS, SEATED).map((e) => e.event)).toEqual(homeBar('L'));
  });

  it('a chair whose lead has a sung bar follows that bar along the ladder, note for note in time', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const sung = sungOf(['lead', sungBarOf('lead', TUNE, 'bar-1')]);
    const tones = [true, true, true, true, false, true, true, true];
    const expected = chairEvents(ROW_0, TUNE, 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange, tones);
    const chair = wholeBar(
      (step) => entriesForStep(storeOf(LEAD, CHAIR_2), WORLD, BPM_TOP, at(3, step), ROW_0, SEATED, NO_PARTS, PLACE, tones, sung),
      'c2',
    );
    expect(chair.map((e) => e.event)).toEqual(expected);
    expect(chair.map((e) => e.event.startStep)).toEqual(TUNE.map((e) => e.startStep));
    expect(chair.every((e) => !e.isGroupAccent && e.level === undefined)).toBe(true);
    // Not the lead's home melody moved.
    const fromHome = chairEvents(ROW_0, homeBar('L'), 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange, tones);
    expect(chair.map((e) => e.event)).not.toEqual(fromHome);
  });

  it('a chair follows its lead\'s next sung bar, never the one kept from before', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    const lookup = storeOf(LEAD, CHAIR_2);
    const first = barRead(lookup, 'c2', sungOf(['lead', sungBarOf('lead', TUNE, 'bar-1')]), NO_PARTS, SEATED);
    const next = barRead(lookup, 'c2', sungOf(['lead', sungBarOf('lead', TUNE_NEXT, 'bar-2')]), NO_PARTS, SEATED);
    expect(first.map((e) => e.event)).toEqual(chairEvents(ROW_0, TUNE, 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange));
    expect(next.map((e) => e.event)).toEqual(chairEvents(ROW_0, TUNE_NEXT, 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange));
    // And back to the lead's home bar once the lead sings nothing.
    const home = barRead(lookup, 'c2', undefined, NO_PARTS, SEATED);
    expect(home.map((e) => e.event)).toEqual(chairEvents(ROW_0, homeBar('L'), 'second', seatChair(WORLD, 'c2'), LEAD.octaveRange, CHAIR_2.octaveRange));
  });

  it('a chair whose lead has an empty sung bar plays nothing', () => {
    register('lead', homeBar('L'), LEAD);
    register('c2', homeBar('own'), CHAIR_2);
    expect(barRead(storeOf(LEAD, CHAIR_2), 'c2', sungOf(['lead', sungBarOf('lead', [], 'rest')]), NO_PARTS, SEATED)).toEqual([]);
  });

  it('a robot with Click Track on and a sung bar plays the click', () => {
    const clicking = robot('free', { clickTrackActive: true });
    register('free', homeBar('own'), clicking);
    const read = barRead(storeOf(clicking), 'free', sungOf(['free', sungBarOf('free', TUNE, 'bar-1')]));
    expect(read.map((e) => e.event)).toEqual(buildClickTrackMelody(3));
    expect(read.every((e) => e.clickTrack)).toBe(true);
  });

  it('a Click Track lead with a sung bar is followed as it plays: the chair moves the click', () => {
    const clicking = robot('lead', { ...LEAD, clickTrackActive: true });
    register('lead', homeBar('L'), clicking);
    register('c2', homeBar('own'), CHAIR_2);
    const chair = barRead(storeOf(clicking, CHAIR_2), 'c2', sungOf(['lead', sungBarOf('lead', TUNE, 'bar-1')]), NO_PARTS, SEATED);
    expect(chair.map((e) => e.event)).toEqual(
      chairEvents(ROW_0, buildClickTrackMelody(3), 'second', seatChair(WORLD, 'c2'), clicking.octaveRange, CHAIR_2.octaveRange),
    );
  });
});

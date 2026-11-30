// ========================================
// IMPORTS
// ========================================
// The registry's switch (docs/specs/WORLD_MELODY.md §1.13): the lead's tune entries, tested here before the engine
// reads them. The registry is pure (no store, no Tone), so nothing is mocked: the tune, the chords and the journey are
// the real ones.
import { describe, it, expect, afterEach } from 'vitest';
import { entriesForStep, registerMelody, unregisterMelody } from './melodyRegistry';
import type { MelodyEventEntry, TunePart } from './melodyRegistry';
import type { TuneSings } from '../tunePresentation';
import { singersTune, worldTune } from '../worldTune';
import { journeyAt, robotJourney } from '../melodyJourney';
import { calmLimit } from '../melodyDevelopment';
import { paletteForMeasure } from '../harmonySystem';
import { DEFAULT_NOTE_OCTAVE, TUNE_BARS } from '../../constants';
import type { MelodyEvent, Robot } from '../../types/Robot';

// ========================================
// FIXTURES
// ========================================
/** A world whose tune has notes in both bars (the first case checks it does). */
const WORLD_KEY = '0:80';
/** Another world, with another tune. */
const OTHER_WORLD_KEY = '0:-40';
/** The top of the bpm band the caller hands in; any tempo will do for a pure read. */
const BPM_TOP = 100;
/** Two chords of the table with different notes, read the way the engine reads them. */
const PALETTE = paletteForMeasure(0);
const OTHER_PALETTE = paletteForMeasure(4);

const event = (id: string, startStep: number, noteIndex: number): MelodyEvent => ({ id, startStep, length: '8n', noteIndex, octave: 4 });
/** A home melody of three notes, the first of each half bar. */
const HOME: MelodyEvent[] = [event('h1', 1, 0), event('h5', 5, 2), event('h9', 9, 4)];

/** A stored robot as the registry reads it. No journey unless asked for, so its own melody is its home melody. */
const robot = (id: string, extra: Record<string, unknown> = {}): Robot =>
  ({
    id,
    compositionSeed: 0.25,
    journeyMaxIntensity: 0,
    octaveRange: [3, 5],
    audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 } },
    ...extra,
  }) as unknown as Robot;

/** An attack slow enough for a floor of several sixteenths at BPM_TOP (the cases that use it check the floor). */
const SLOW_ATTACK = 1.2;

const registered: string[] = [];
/** Registers `melody` for each robot, in order, and hands back the store read the engine would make. */
function register(robots: Robot[], melody: MelodyEvent[] = HOME): (robotId: string) => Robot | undefined {
  for (const r of robots) {
    registerMelody(r.id, melody, r);
    registered.push(r.id);
  }
  return (robotId) => robots.find((r) => r.id === robotId);
}

afterEach(() => {
  for (const id of registered.splice(0)) unregisterMelody(id);
});

const at = (step: number, measure = 0) => ({ sixteenth: measure * 16 + step - 1, measure, step });
/** Feature A's lead as the measure's one part (spec B §1.6): on a tune bar it sings that bar, on its own bars `own`.
 *  `_clear` is the lead's statement in the clear, which the registry does not read. A bar the tune does not have is
 *  handed on as it is, for the cases that check it is played as registered. */
const lead = (robotId: string, bar: number | null, _clear = false): TunePart[] => [{ robotId, sings: (bar ?? 'own') as TuneSings }];

/** Every entry of a measure's sixteen steps, in the order the registry hands them back, each with its step. */
function measureEntries(
  robotOf: (robotId: string) => Robot | undefined,
  measure: number,
  tune?: Parameters<typeof entriesForStep>[4],
  worldKey = WORLD_KEY,
): Array<MelodyEventEntry & { step: number }> {
  const out: Array<MelodyEventEntry & { step: number }> = [];
  for (let step = 1; step <= 16; step++) {
    const entries = tune === undefined ? entriesForStep(robotOf, worldKey, BPM_TOP, at(step, measure)) : entriesForStep(robotOf, worldKey, BPM_TOP, at(step, measure), tune);
    for (const entry of entries) out.push({ ...entry, step });
  }
  return out;
}

/** The tune's events for `bar` as `singer` sings them on `palette`: the oracle, from the pure functions. A lead sings
 *  at its own floor, the journey's read of its attack (Crawford, 2026-11-29: "Order, ties away"). */
const tuneBar = (singer: Robot, bar: number, palette: readonly string[] = PALETTE, worldKey = WORLD_KEY) =>
  singersTune(worldTune(worldKey), palette, { floor: robotJourney(singer, worldKey, BPM_TOP).floor, octaveRange: singer.octaveRange })[bar];

/** The first measure from 1 at which `r`'s journey is away from a level of 0, so its own entries carry a level. */
function measureWithLevel(r: Robot, melody: MelodyEvent[] = HOME): number {
  const journey = robotJourney(r, WORLD_KEY, BPM_TOP);
  const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(melody) };
  const found = Array.from({ length: 400 }, (_, i) => i + 1).find((m) => journeyAt(journey.key, bounds, m).level !== 0);
  if (found === undefined) throw new Error('no measure with a level within 400');
  return found;
}

// ========================================
// TESTS
// ========================================
describe('entriesForStep with no lead on the tune (spec §1.13)', () => {
  it('reads a world whose tune has notes in both bars, on two chords that differ', () => {
    // Preconditions for every case below.
    const tune = worldTune(WORLD_KEY);
    expect(TUNE_BARS).toBe(2);
    expect(tune.notes.some((note) => note.start < 16)).toBe(true);
    expect(tune.notes.some((note) => note.start >= 16)).toBe(true);
    expect(PALETTE.join(' ')).not.toBe(OTHER_PALETTE.join(' '));
  });

  it('gives every robot the entries it gets without the argument when the lead is on its own bars', () => {
    const travelling = robot('travelling', { journeyMaxIntensity: 4, compositionSeed: 0.4375 });
    const robotOf = register([robot('a'), travelling, robot('b')]);
    const busy = measureWithLevel(travelling);
    for (const measure of [0, 1, busy, busy + 1]) {
      const today = measureEntries(robotOf, measure);
      expect(today.length).toBeGreaterThan(0);
      for (const who of ['a', 'travelling', 'b']) {
        expect(measureEntries(robotOf, measure, { parts: lead(who, null), palette: PALETTE })).toEqual(today);
        expect(measureEntries(robotOf, measure, { parts: lead(who, null, true), palette: OTHER_PALETTE })).toEqual(today);
      }
    }
    // The travelling robot is away from home at the busy measure: its entries carry a level there.
    expect(measureEntries(robotOf, busy).some((entry) => entry.robotId === 'travelling' && entry.level !== undefined)).toBe(true);
  });

  it('gives a robot that never registered nothing, even when it is named as the lead on a tune bar', () => {
    const ghost = robot('ghost');
    const robotOf = register([robot('a')]);
    const withGhost = (robotId: string) => (robotId === 'ghost' ? ghost : robotOf(robotId));
    const entries = measureEntries(withGhost, 0, { parts: lead('ghost', 0), palette: PALETTE });
    expect(entries.map((entry) => entry.robotId)).toEqual(['a', 'a', 'a']);
  });
});

describe('entriesForStep for the lead on a tune bar (spec §1.13)', () => {
  it('gives the lead the tune events of that bar, on the chord handed in, in place of its own', () => {
    const singer = robot('singer');
    const robotOf = register([singer]);
    for (let bar = 0; bar < TUNE_BARS; bar++) {
      const want = tuneBar(singer, bar);
      expect(want.length).toBeGreaterThan(0);
      const got = measureEntries(robotOf, 6 + bar, { parts: lead('singer', bar), palette: PALETTE });
      expect(got.map((entry) => entry.event)).toEqual([...want].sort((a, b) => a.startStep - b.startStep));
      // Each on the step it starts on.
      for (const entry of got) expect(entry.step).toBe(entry.event.startStep);
      expect(got.every((entry) => entry.robotId === 'singer')).toBe(true);
    }
    // And not its own melody: the home events are gone from those bars.
    const ownIds = new Set(HOME.map((e) => e.id));
    expect(measureEntries(robotOf, 6, { parts: lead('singer', 0), palette: PALETTE }).some((entry) => ownIds.has(entry.event.id))).toBe(false);
  });

  it('reads the bar from the lead, not from the measure', () => {
    const singer = robot('singer');
    const robotOf = register([singer]);
    const bar0 = tuneBar(singer, 0);
    const bar1 = tuneBar(singer, 1);
    expect(JSON.stringify(bar0)).not.toBe(JSON.stringify(bar1));
    for (const measure of [0, 1, 2, 3, 7]) {
      expect(measureEntries(robotOf, measure, { parts: lead('singer', 0), palette: PALETTE }).map((entry) => entry.event)).toEqual(bar0);
      expect(measureEntries(robotOf, measure, { parts: lead('singer', 1), palette: PALETTE }).map((entry) => entry.event)).toEqual(bar1);
    }
  });

  it('reads the chord from the palette handed in, not from the measure', () => {
    const singer = robot('singer');
    const robotOf = register([singer]);
    const onFirst = tuneBar(singer, 0, PALETTE);
    const onOther = tuneBar(singer, 0, OTHER_PALETTE);
    // The two chords place the tune on different slots.
    expect(onFirst.map((e) => e.noteIndex)).not.toEqual(onOther.map((e) => e.noteIndex));
    expect(measureEntries(robotOf, 0, { parts: lead('singer', 0), palette: OTHER_PALETTE }).map((entry) => entry.event)).toEqual(onOther);
    expect(measureEntries(robotOf, 0, { parts: lead('singer', 0), palette: PALETTE }).map((entry) => entry.event)).toEqual(onFirst);
  });

  it('gives each tune entry no accent, level, floor or click-track flag, where the lead own entries have them', () => {
    // A lead with a motif accent, away from home on its journey: its own entries carry an accent, a level and a floor.
    const singer = robot('singer', { journeyMaxIntensity: 4, compositionSeed: 0.4375, rhythmicMotifLength: { active: true, value: 4 } });
    const robotOf = register([singer]);
    const busy = measureWithLevel(singer);
    const own = measureEntries(robotOf, busy);
    expect(own.some((entry) => entry.isGroupAccent)).toBe(true);
    expect(own.every((entry) => entry.level !== undefined && entry.floor !== undefined)).toBe(true);
    expect(own.every((entry) => !entry.singsTune)).toBe(true);

    const sung = measureEntries(robotOf, busy, { parts: lead('singer', 0), palette: PALETTE });
    expect(sung.length).toBeGreaterThan(0);
    for (const entry of sung) {
      expect(entry.isGroupAccent ?? false).toBe(false);
      expect(entry.level).toBeUndefined();
      expect(entry.floor).toBeUndefined();
      expect(entry.clickTrack).toBeUndefined();
      expect(entry.event.rest).toBeUndefined();
      expect(entry.event.pitchStep).toBeUndefined();
      // The flat sing lift lands only on the tune, never on the robot's own entries above (world melody B).
      expect(entry.singsTune).toBe(true);
    }
  });

  it('sings in the lead own register, and at its own floor: a slow lead ties away what its attack cannot reach', () => {
    const low = robot('low', { octaveRange: [1, 3] });
    // An attack slow enough for a floor of several sixteenths.
    const slow = robot('slow', { octaveRange: [4, 6], audioAttributes: { adsr: { attack: SLOW_ATTACK } } });
    const robotOf = register([low, slow]);
    const slowFloor = robotJourney(slow, WORLD_KEY, BPM_TOP).floor;
    expect(slowFloor).toBeGreaterThan(1);
    // The quick singer's floor is 1: it sings the whole tune.
    expect(robotJourney(low, WORLD_KEY, BPM_TOP).floor).toBe(1);

    const lowSings = measureEntries(robotOf, 0, { parts: lead('low', 0), palette: PALETTE }).filter((entry) => entry.robotId === 'low');
    expect(lowSings.map((entry) => entry.event)).toEqual(singersTune(worldTune(WORLD_KEY), PALETTE, { floor: 1, octaveRange: [1, 3] })[0]);
    expect(lowSings.every((entry) => entry.event.octave >= 1 && entry.event.octave <= 3)).toBe(true);

    const tune = worldTune(WORLD_KEY);
    const slowBars = [0, 1].map((bar) =>
      measureEntries(robotOf, bar, { parts: lead('slow', bar), palette: PALETTE }).filter((entry) => entry.robotId === 'slow'),
    );
    for (let bar = 0; bar < TUNE_BARS; bar++) {
      expect(slowBars[bar].map((entry) => entry.event)).toEqual(
        singersTune(tune, PALETTE, { floor: slowFloor, octaveRange: [4, 6] })[bar],
      );
      expect(slowBars[bar].every((entry) => entry.event.octave >= 4 && entry.event.octave <= 6)).toBe(true);
    }
    // Fewer notes than the tune has: the short ones its floor cannot reach are tied away.
    expect(slowBars.flat().length).toBeLessThan(tune.notes.length);
    expect(slowBars.flat().length).toBeGreaterThan(0);
    // Precondition: the tune has a note shorter than the slow singer's floor.
    expect(tune.notes.some((note) => note.sixteenths < slowFloor)).toBe(true);
  });

  it('works the tune out again when the lead attack changes, so its floor is read as stored now', () => {
    const singer = robot('singer');
    const robotOf = register([singer]);
    const quick = measureEntries(robotOf, 0, { parts: lead('singer', 0), palette: PALETTE }).map((entry) => entry.event);
    const slowed = robot('singer', { audioAttributes: { adsr: { attack: SLOW_ATTACK } } });
    const slowedOf = (robotId: string) => (robotId === 'singer' ? slowed : undefined);
    const slow = measureEntries(slowedOf, 0, { parts: lead('singer', 0), palette: PALETTE }).map((entry) => entry.event);
    expect(slow).toEqual(tuneBar(slowed, 0));
    expect(slow).not.toEqual(quick);
    // And back: the quick attack's tune again, not the slow one kept.
    expect(measureEntries(robotOf, 0, { parts: lead('singer', 0), palette: PALETTE }).map((entry) => entry.event)).toEqual(quick);
  });

  it('sings in the default octave alone when the stored robot has no octave range', () => {
    // A chord on which a note of the tune bends across the octave, where a range has room: a robot with a range
    // leaves the default octave there, and one with none cannot. The first such bar and chord of a few worlds.
    const wide = { floor: 1, octaveRange: [DEFAULT_NOTE_OCTAVE - 1, DEFAULT_NOTE_OCTAVE + 1] as const };
    const found = [WORLD_KEY, OTHER_WORLD_KEY, '0:0', '40:0', '-40:40', '80:-80']
      .flatMap((key) => Array.from({ length: 96 }, (_, measure) => [0, 1].map((bar) => ({ key, chord: paletteForMeasure(measure), bar }))).flat())
      .find(({ key, chord, bar }) => singersTune(worldTune(key), chord, wide)[bar].some((e) => e.octave !== DEFAULT_NOTE_OCTAVE));
    if (!found) throw new Error('no tune of these worlds bends across the octave on any chord');
    const { key, chord: acrossC, bar } = found;

    const rangeless = robot('rangeless', { octaveRange: undefined });
    const robotOf = register([rangeless]);
    const sung = measureEntries(robotOf, 0, { parts: lead('rangeless', bar), palette: acrossC }, key);
    expect(sung.length).toBeGreaterThan(0);
    expect(sung.every((entry) => entry.event.octave === DEFAULT_NOTE_OCTAVE)).toBe(true);
    expect(sung.map((entry) => entry.event)).toEqual(
      singersTune(worldTune(key), acrossC, { floor: 1, octaveRange: [DEFAULT_NOTE_OCTAVE, DEFAULT_NOTE_OCTAVE] })[bar],
    );
  });

  it('plays its own melody on a bar the tune does not have', () => {
    const singer = robot('singer');
    const robotOf = register([singer]);
    const today = measureEntries(robotOf, 0);
    expect(measureEntries(robotOf, 0, { parts: lead('singer', TUNE_BARS), palette: PALETTE })).toEqual(today);
    expect(measureEntries(robotOf, 0, { parts: lead('singer', -1), palette: PALETTE })).toEqual(today);
  });

  it('leaves every other robot untouched, in registration order', () => {
    const travelling = robot('travelling', { journeyMaxIntensity: 4, compositionSeed: 0.4375 });
    const robotOf = register([robot('a'), robot('singer'), travelling, robot('b')]);
    const busy = measureWithLevel(travelling);
    for (const measure of [0, busy]) {
      for (let bar = 0; bar < TUNE_BARS; bar++) {
        const today = measureEntries(robotOf, measure);
        const withLead = measureEntries(robotOf, measure, { parts: lead('singer', bar), palette: PALETTE });
        const others = (entries: typeof today) => entries.filter((entry) => entry.robotId !== 'singer');
        expect(others(withLead)).toEqual(others(today));
        expect(others(today).length).toBeGreaterThan(0);
        // Step by step the robots come in the order they registered, the lead in its own place.
        const order = ['a', 'singer', 'travelling', 'b'];
        for (let step = 1; step <= 16; step++) {
          const ids = withLead.filter((entry) => entry.step === step).map((entry) => order.indexOf(entry.robotId));
          expect(ids).toEqual([...ids].sort((x, y) => x - y));
        }
        // Only the lead is on the tune.
        const tuneIds = new Set(tuneBar(robotOf('singer')!, bar).map((e) => e.id));
        expect(others(withLead).some((entry) => tuneIds.has(entry.event.id))).toBe(false);
      }
    }
  });
});

describe('entriesForStep: a lead that plays what is registered (spec §1.13)', () => {
  it('gives a robot the store does not hold its registered melody, even when named as the lead on a tune bar', () => {
    const robotOf = register([robot('a'), robot('gone')]);
    const without = (robotId: string) => (robotId === 'gone' ? undefined : robotOf(robotId));
    const today = measureEntries(without, 0);
    expect(today.filter((entry) => entry.robotId === 'gone').map((entry) => entry.event)).toEqual(HOME);
    expect(measureEntries(without, 0, { parts: lead('gone', 0), palette: PALETTE })).toEqual(today);
  });

  it('gives a Click Track robot its click track, even when named as the lead on a tune bar', () => {
    const clicker = robot('clicker', { clickTrackActive: true });
    const robotOf = register([clicker, robot('a')]);
    const today = measureEntries(robotOf, 0);
    const clicks = today.filter((entry) => entry.robotId === 'clicker');
    expect(clicks.length).toBeGreaterThan(0);
    expect(clicks.every((entry) => entry.clickTrack === true)).toBe(true);
    for (let bar = 0; bar < TUNE_BARS; bar++) {
      expect(measureEntries(robotOf, 0, { parts: lead('clicker', bar), palette: PALETTE })).toEqual(today);
    }
  });
});

// The measure's parts (roadmap 95 feature B, docs/specs/WORLD_MELODY_B.md §1.6): two robots can sing at once, each its
// own version; a part on rest gets nothing; a part on own gets what no part gets.
describe('entriesForStep with the measure parts (spec B §1.6)', () => {
  /** One robot's entries over a measure, as [step, event]. */
  const ofRobot = (entries: Array<MelodyEventEntry & { step: number }>, robotId: string) =>
    entries.filter((entry) => entry.robotId === robotId).map((entry) => [entry.step, entry.event]);
  /** The tune's events of `bar` as [step, event]. */
  const asSteps = (events: MelodyEvent[]) => events.map((e) => [e.startStep, e]);

  it('gives a part on the primary and a part on the secondary each its bar on the same step, at its own floor and register', () => {
    const low = robot('low', { octaveRange: [1, 3] });
    const slow = robot('slow', { audioAttributes: { adsr: { attack: SLOW_ATTACK } } });
    const robotOf = register([low, slow, robot('other')]);
    // Preconditions: the two sing differently from a quick singer in the middle register.
    expect(robotJourney(slow, WORLD_KEY, BPM_TOP).floor).toBeGreaterThan(1);
    const parts: TunePart[] = [
      { robotId: 'low', sings: 0 },
      { robotId: 'slow', sings: 1 },
    ];
    const entries = measureEntries(robotOf, 0, { parts, palette: PALETTE });
    expect(ofRobot(entries, 'low')).toEqual(asSteps(tuneBar(low, 0)));
    expect(ofRobot(entries, 'slow')).toEqual(asSteps(tuneBar(slow, 1)));
    expect(tuneBar(low, 0).every((e) => e.octave! <= 3)).toBe(true);
    expect(tuneBar(slow, 1)).not.toEqual(tuneBar(robot('quick'), 1));
    // The robot with no part plays what it plays without any.
    expect(ofRobot(entries, 'other')).toEqual(ofRobot(measureEntries(robotOf, 0), 'other'));
  });

  it('gives two parts on the same bar each its own version', () => {
    const low = robot('low', { octaveRange: [1, 3] });
    const robotOf = register([low, robot('mid')]);
    const entries = measureEntries(robotOf, 0, { parts: [{ robotId: 'low', sings: 1 }, { robotId: 'mid', sings: 1 }], palette: PALETTE });
    expect(ofRobot(entries, 'low')).toEqual(asSteps(tuneBar(low, 1)));
    expect(ofRobot(entries, 'mid')).toEqual(asSteps(tuneBar(robot('mid'), 1)));
  });

  it('gives a part on rest nothing on any step, at home and away from it', () => {
    const travelling = robot('travelling', { journeyMaxIntensity: 4, compositionSeed: 0.4375 });
    const robotOf = register([robot('a'), travelling]);
    const busy = measureWithLevel(travelling);
    for (const measure of [0, busy]) {
      // Precondition: it has entries of its own here.
      expect(ofRobot(measureEntries(robotOf, measure), 'travelling').length).toBeGreaterThan(0);
      const entries = measureEntries(robotOf, measure, { parts: [{ robotId: 'travelling', sings: 'rest' }], palette: PALETTE });
      expect(ofRobot(entries, 'travelling'), `measure ${measure}`).toEqual([]);
      expect(ofRobot(entries, 'a')).toEqual(ofRobot(measureEntries(robotOf, measure), 'a'));
    }
  });

  it('gives a part on own exactly what no part gets, level and all', () => {
    const travelling = robot('travelling', { journeyMaxIntensity: 4, compositionSeed: 0.4375 });
    const robotOf = register([robot('a'), travelling]);
    const busy = measureWithLevel(travelling);
    for (const measure of [0, 1, busy]) {
      expect(measureEntries(robotOf, measure, { parts: [{ robotId: 'travelling', sings: 'own' }], palette: PALETTE })).toEqual(measureEntries(robotOf, measure));
    }
  });

  it('gives every robot what it gets with no tune when the parts are empty', () => {
    const robotOf = register([robot('a'), robot('b')]);
    expect(measureEntries(robotOf, 3, { parts: [], palette: PALETTE })).toEqual(measureEntries(robotOf, 3));
  });

  it('lets a Click Track robot, and one the store does not hold, play what is registered even on rest', () => {
    const clicker = robot('clicker', { clickTrackActive: true });
    const robotOf = register([clicker, robot('gone')]);
    const without = (robotId: string) => (robotId === 'gone' ? undefined : robotOf(robotId));
    const today = measureEntries(without, 0);
    const parts: TunePart[] = [
      { robotId: 'clicker', sings: 'rest' },
      { robotId: 'gone', sings: 'rest' },
    ];
    expect(measureEntries(without, 0, { parts, palette: PALETTE })).toEqual(today);
  });
});

describe('entriesForStep keeps the lead tune entries (spec §1.13: kept, not rebuilt)', () => {
  /** The lead's entry objects themselves over a measure's steps, so a kept read can be told from a rebuilt one. */
  function sungObjects(
    robotOf: (robotId: string) => Robot | undefined,
    bar: number,
    palette: readonly string[] = PALETTE,
    worldKey = WORLD_KEY,
    robotId = 'singer',
  ): MelodyEventEntry[] {
    const out: MelodyEventEntry[] = [];
    for (let step = 1; step <= 16; step++) {
      out.push(...entriesForStep(robotOf, worldKey, BPM_TOP, at(step), { parts: lead(robotId, bar), palette }).filter((entry) => entry.robotId === robotId));
    }
    return out;
  }
  /** Whether two reads handed back the very same entries. */
  const same = (a: MelodyEventEntry[], b: MelodyEventEntry[]) => a.length === b.length && a.every((entry, i) => entry === b[i]);

  it('hands back the kept entries on a repeat read', () => {
    const robotOf = register([robot('singer')]);
    const first = sungObjects(robotOf, 0);
    expect(first.length).toBeGreaterThan(0);
    expect(same(sungObjects(robotOf, 0), first)).toBe(true);
    // A new array of the caller's own around the same palette is the same chord.
    expect(same(sungObjects(robotOf, 0, [...PALETTE]), first)).toBe(true);
  });

  it('builds once for a new chord, bar or world key, and keeps the one before', () => {
    const robotOf = register([robot('singer')]);
    const first = sungObjects(robotOf, 0);
    const reads: Array<() => MelodyEventEntry[]> = [
      () => sungObjects(robotOf, 0, OTHER_PALETTE),
      () => sungObjects(robotOf, 1),
      () => sungObjects(robotOf, 0, PALETTE, OTHER_WORLD_KEY),
    ];
    for (const read of reads) {
      const built = read();
      expect(built.length).toBeGreaterThan(0);
      expect(built.some((entry) => first.includes(entry))).toBe(false);
      expect(same(read(), built)).toBe(true);
    }
    // Four are kept, and that was four: the first is still the one built first.
    expect(same(sungObjects(robotOf, 0), first)).toBe(true);
  });

  it('builds once for a new octave range or a new floor, read from the stored robot, and not again for an attack that keeps the floor', () => {
    const singer = robot('singer') as Robot & Record<string, unknown>;
    const robotOf = register([singer]);
    const first = sungObjects(robotOf, 0);

    singer.octaveRange = [1, 3];
    const lower = sungObjects(robotOf, 0);
    expect(lower.map((entry) => entry.event)).toEqual(tuneBar(singer, 0));
    expect(lower.some((entry) => first.includes(entry))).toBe(false);
    expect(same(sungObjects(robotOf, 0), lower)).toBe(true);

    // A slightly slower attack on the same floor sings the same tune: what was kept is handed back.
    singer.audioAttributes = { adsr: { attack: 0.02 } } as never;
    expect(robotJourney(singer, WORLD_KEY, BPM_TOP).floor).toBe(1);
    expect(same(sungObjects(robotOf, 0), lower)).toBe(true);

    // A slow attack is a new floor: built again, and kept for it.
    singer.audioAttributes = { adsr: { attack: SLOW_ATTACK } } as never;
    const slow = sungObjects(robotOf, 0);
    expect(slow.map((entry) => entry.event)).toEqual(tuneBar(singer, 0));
    expect(slow.some((entry) => lower.includes(entry))).toBe(false);
    expect(same(sungObjects(robotOf, 0), slow)).toBe(true);

    // Back to the first range and attack: what was kept for them is handed back.
    singer.octaveRange = [3, 5];
    singer.audioAttributes = { adsr: { attack: 0.01 } } as never;
    expect(same(sungObjects(robotOf, 0), first)).toBe(true);
  });

  it('keeps four a robot, and lets the least recently read go first', () => {
    const robotOf = register([robot('singer')]);
    const chords = [0, 2, 4, 6, 8].map((measure) => paletteForMeasure(measure));
    expect(new Set(chords.map((chord) => chord.join(' '))).size).toBe(5);
    const built = chords.slice(0, 4).map((chord) => sungObjects(robotOf, 0, chord));
    // All four are kept.
    chords.slice(0, 4).forEach((chord, i) => expect(same(sungObjects(robotOf, 0, chord), built[i])).toBe(true));
    // The first is read again, so the second is now the least recently read; a fifth chord sends it out.
    expect(same(sungObjects(robotOf, 0, chords[0]), built[0])).toBe(true);
    sungObjects(robotOf, 0, chords[4]);
    expect(same(sungObjects(robotOf, 0, chords[0]), built[0])).toBe(true);
    expect(same(sungObjects(robotOf, 0, chords[2]), built[2])).toBe(true);
    expect(same(sungObjects(robotOf, 0, chords[3]), built[3])).toBe(true);
    const again = sungObjects(robotOf, 0, chords[1]);
    expect(again.map((entry) => entry.event)).toEqual(built[1].map((entry) => entry.event));
    expect(again.some((entry) => built[1].includes(entry))).toBe(false);
  });

  it('keeps each robot entries apart, and drops them when the robot registers again', () => {
    const robotOf = register([robot('singer'), robot('second')]);
    const first = sungObjects(robotOf, 0);
    const second = sungObjects(robotOf, 0, PALETTE, WORLD_KEY, 'second');
    expect(second.every((entry) => entry.robotId === 'second')).toBe(true);
    expect(second.map((entry) => entry.event)).toEqual(first.map((entry) => entry.event));
    expect(same(sungObjects(robotOf, 0), first)).toBe(true);
    registerMelody('singer', HOME, robotOf('singer'));
    const afresh = sungObjects(robotOf, 0);
    expect(afresh.map((entry) => entry.event)).toEqual(first.map((entry) => entry.event));
    expect(afresh.some((entry) => first.includes(entry))).toBe(false);
  });
});

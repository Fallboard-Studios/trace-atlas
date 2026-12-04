// ========================================
// IMPORTS
// ========================================
import { afterEach, describe, expect, it } from 'vitest';

import type { MelodyEvent, Robot } from '../../types/Robot';
import type { MusicPosition } from '../beatClock';
import { buildClickTrackMelody } from '../clickTrack';
import { calmLimit, developMelody } from '../melodyDevelopment';
import { journeyAt, robotJourney } from '../melodyJourney';
import { entriesForStep, registerMelody, unregisterMelody } from './melodyRegistry';

// ========================================
// FIXTURES
// ========================================

const WORLD = '12:68';
const BPM_TOP = 100;

/** A home bar: four notes on steps 1, 5, 9 and 13, slots climbing, in octave 4. */
function homeBar(prefix: string): MelodyEvent[] {
  return [1, 5, 9, 13].map((startStep, i) => ({ id: `${prefix}-${i}`, startStep, length: '8n' as const, noteIndex: i * 2, octave: 4 }));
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

// ========================================
// TESTS
// ========================================

// Roadmap 99 Task 11 (docs/tasks/COMPANY_MELODY.md): the pin for the barOnMeasure refactor. Written against
// entriesForStep as it stood before the split; they pass before and after.
describe('entriesForStep — each robot plays its own (the pin for barOnMeasure)', () => {
  it('a lead and a freelancer each get their own entries on a step, in registration order', () => {
    const lead = robot('lead', { companyId: 'co' });
    const free = robot('free');
    register('lead', homeBar('L'), lead);
    register('free', homeBar('F'), free);
    const robots = new Map([['lead', lead], ['free', free]]);
    const onStep = entriesForStep((id) => robots.get(id), WORLD, BPM_TOP, at(3, 5));
    expect(onStep.map((e) => [e.robotId, e.event.id])).toEqual([['lead', 'L-1'], ['free', 'F-1']]);
    expect(onStep.every((e) => e.level === undefined && e.floor === undefined)).toBe(true);
  });

  it('a step with no note gives nothing for that robot', () => {
    register('lead', homeBar('L'), robot('lead'));
    expect(entriesForStep(() => robot('lead'), WORLD, BPM_TOP, at(3, 2))).toEqual([]);
  });

  it('a developed robot gets its developed entries, with its level and floor', () => {
    const stored = robot('dev', { journeyMaxIntensity: 16 });
    const melody = homeBar('D');
    register('dev', melody, stored);
    const journey = robotJourney(stored, WORLD, BPM_TOP);
    const bounds = { maxIntensity: journey.maxIntensity, maxTime: journey.maxTime, calmLimit: calmLimit(melody) };
    // The first measure away from home whose developed bar has a note on a step (an oracle list, never a loop on the
    // function under test).
    const found = Array.from({ length: 400 }, (_, m) => m + 1)
      .map((measure) => ({ measure, read: journeyAt(journey.key, bounds, measure) }))
      .filter(({ read }) => read.position !== 0 && read.level !== 0)
      .map(({ measure, read }) => ({
        measure,
        read,
        bar: developMelody(melody, read.position, { ...journey, variation: { key: journey.key, trip: read.trip } }),
      }))
      .find(({ bar }) => bar.length > 0);
    expect(found, 'a developed measure within 400').toBeDefined();
    const { measure, read, bar } = found!;
    const step = bar[0].startStep;
    const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(measure, step));
    expect(onStep.map((e) => e.event)).toEqual(bar.filter((e) => e.startStep === step));
    expect(onStep.every((e) => e.level === read.level && e.floor === journey.floor)).toBe(true);
  });

  it('a Click Track robot plays the click track on every step, whatever it registered', () => {
    const stored = robot('click', { clickTrackActive: true, journeyMaxIntensity: 16 });
    register('click', homeBar('C'), stored);
    const click = buildClickTrackMelody(3);
    for (const step of [1, 2, 7, 16]) {
      const onStep = entriesForStep(() => stored, WORLD, BPM_TOP, at(40, step));
      expect(onStep.map((e) => e.event), `step ${step}`).toEqual(click.filter((e) => e.startStep === step));
      expect(onStep.every((e) => e.clickTrack === true && e.level === undefined)).toBe(true);
    }
  });

  it('a robot the store does not hold plays what it registered', () => {
    register('ghost', homeBar('G'), robot('ghost', { journeyMaxIntensity: 16 }));
    expect(entriesForStep(() => undefined, WORLD, BPM_TOP, at(40, 9)).map((e) => e.event.id)).toEqual(['G-2']);
  });
});

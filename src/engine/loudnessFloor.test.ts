import { describe, it, expect } from 'vitest';
import { LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB } from './audioEngine/headroom';
import { floorLiftDb } from './loudnessFloor';

describe('floorLiftDb: the lift that brings a quiet voice up to the floor (roadmap backlog 96, Task 3)', () => {
  it('lifts nothing at the floor or over it', () => {
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS)).toBe(0);
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS + 0.5)).toBe(0);
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS + 20)).toBe(0);
    expect(floorLiftDb(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('lifts a voice under the floor by the difference', () => {
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS - 0.25)).toBeCloseTo(0.25, 10);
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS - 4.5)).toBeCloseTo(4.5, 10);
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS - LOUDNESS_LIFT_MAX_DB)).toBeCloseTo(LOUDNESS_LIFT_MAX_DB, 10);
  });

  it('never lifts past the cap, however quiet the voice', () => {
    expect(floorLiftDb(LOUDNESS_FLOOR_LKFS - LOUDNESS_LIFT_MAX_DB - 0.1)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(floorLiftDb(-120)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(floorLiftDb(Number.NEGATIVE_INFINITY)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('lifts nothing for a NaN level', () => {
    expect(floorLiftDb(Number.NaN)).toBe(0);
  });
});

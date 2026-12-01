import { describe, it, expect } from 'vitest';
import { LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB, TUNE_SINGER_MARGIN_DB } from './audioEngine/headroom';
import { floorLiftDb, singerLiftDb } from './loudnessFloor';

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

describe('singerLiftDb: the singer lifted over the loudest other robot by the margin (roadmap backlog 96, Task 4)', () => {
  const margin = TUNE_SINGER_MARGIN_DB;

  it('gives the floor lift alone to a singer over the loudest other by the margin', () => {
    expect(singerLiftDb(-25 + margin, [-30, -25], 2)).toBe(2);
    expect(singerLiftDb(-10, [-30, -25], 2)).toBe(2);
    expect(singerLiftDb(-10, [-30, -25], 0)).toBe(0);
  });

  it('lifts a singer under the mark by its shortfall: the loudest other, plus the margin, less the singer', () => {
    expect(singerLiftDb(-25, [-30, -20, -28], 1)).toBeCloseTo(-20 + margin + 25, 10);
  });

  it('never lifts past the cap', () => {
    expect(singerLiftDb(-40, [-10], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(singerLiftDb(-40, [-10], LOUDNESS_LIFT_MAX_DB + 5)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('gives the floor lift to a singer with nobody else out', () => {
    expect(singerLiftDb(-30, [], 4)).toBe(4);
  });

  it('follows the mark down: a loudest other 4 dB lower lowers the lift by 4 dB', () => {
    expect(singerLiftDb(-25, [-20], 0) - singerLiftDb(-25, [-24], 0)).toBeCloseTo(4, 10);
  });

  it('never gives less than the floor lift', () => {
    expect(singerLiftDb(-21, [-22], 6)).toBe(6);
    expect(singerLiftDb(-21, [-22], 1)).toBeCloseTo(-22 + margin + 21, 10);
  });

  it('reads a silenced robot (a Volume of 0, -Infinity dB): lifts a silent singer to the cap, and a silent rest sets no mark', () => {
    expect(singerLiftDb(Number.NEGATIVE_INFINITY, [-30], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(singerLiftDb(-30, [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY], 3)).toBe(3);
  });

  it('stays within 0 and the cap for NaN: a NaN singer gets its floor lift, a NaN rest is skipped, a NaN floor lift is 0', () => {
    expect(singerLiftDb(Number.NaN, [-20], 5)).toBe(5);
    expect(singerLiftDb(-25, [Number.NaN, -20], 0)).toBeCloseTo(-20 + margin + 25, 10);
    expect(singerLiftDb(-25, [Number.NaN], 2)).toBe(2);
    expect(singerLiftDb(-10, [-30], Number.NaN)).toBe(0);
    expect(singerLiftDb(-10, [-30], -4)).toBe(0);
  });
});

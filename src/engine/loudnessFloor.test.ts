import { describe, it, expect } from 'vitest';
import { LOUDNESS_FLOOR_LKFS, LOUDNESS_LIFT_MAX_DB, SEAT_LEAD_MARGIN_DB, SINGER_MARGIN_DB } from './audioEngine/headroom';
import { floorLiftDb, leadLiftDb, singerLiftDb } from './loudnessFloor';

// Roadmap 103 Task 52 (docs/specs/THE_SINGER.md §1.16): the tune's singer sits SINGER_MARGIN_DB over the loudest other
// robot out, each read by voice with the lift it has; never under its floor lift, never over the cap.
describe('singerLiftDb: the tune\'s singer over the loudest other robot out (roadmap 103 Task 52)', () => {
  it('the margin is 3 dB, the lead\'s', () => {
    expect(SINGER_MARGIN_DB).toBe(3);
  });

  it('a singer 2 dB under the loudest other robot out is lifted 5 dB', () => {
    expect(singerLiftDb(-32, [-30], 0)).toBeCloseTo(5, 10);
  });

  it('puts the singer the margin over the loudest of the others, whichever order they come in', () => {
    expect(singerLiftDb(-30, [-30, -28, -35], 0)).toBeCloseTo(5, 10);
    expect(singerLiftDb(-30, [-35, -28, -30], 0)).toBeCloseTo(5, 10);
    expect(singerLiftDb(-30, [-35, -33], 0)).toBe(0); // the loudest is exactly the margin under: no lift
  });

  it('a singer already the margin over the others keeps its floor lift', () => {
    expect(singerLiftDb(-30, [-33], 2)).toBe(2);
    expect(singerLiftDb(-20, [-40], 1.5)).toBe(1.5);
    expect(singerLiftDb(-30, [-33], 0)).toBe(0);
  });

  it('with nobody else out it is the floor lift', () => {
    expect(singerLiftDb(-30, [], 0)).toBe(0);
    expect(singerLiftDb(-30, [], 3.5)).toBe(3.5);
  });

  it('never under the floor lift: the larger of the floor lift and the margin lift wins', () => {
    expect(singerLiftDb(-30, [-29], 2)).toBeCloseTo(4, 10);
    expect(singerLiftDb(-30, [-29], 6)).toBe(6);
  });

  it('never over the cap, a floor lift over the cap included', () => {
    expect(singerLiftDb(-60, [-10], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(singerLiftDb(-30, [-30], LOUDNESS_LIFT_MAX_DB + 5)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('a NaN singer level gives the floor lift; a silent singer is lifted to the cap', () => {
    expect(singerLiftDb(Number.NaN, [-30], 2.5)).toBe(2.5);
    expect(singerLiftDb(Number.NEGATIVE_INFINITY, [-30], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('a NaN other level is passed over, a silent one marks nothing', () => {
    expect(singerLiftDb(-30, [Number.NaN, -29], 0)).toBeCloseTo(4, 10);
    expect(singerLiftDb(-30, [Number.NaN], 1)).toBe(1);
    expect(singerLiftDb(-30, [Number.NEGATIVE_INFINITY], 0)).toBe(0);
  });

  it('a NaN floor lift reads as 0', () => {
    expect(singerLiftDb(-30, [], Number.NaN)).toBe(0);
    expect(singerLiftDb(-30, [-29], Number.NaN)).toBeCloseTo(4, 10);
  });
});

// Roadmap 99 Task 14 (docs/specs/COMPANY_MELODY.md §1.6, A14): the lead sits SEAT_LEAD_MARGIN_DB over the loudest of its
// own chairs as they sound, never under its floor lift, never over the cap.
describe('leadLiftDb: the lead over its loudest chair (roadmap 99 Task 14)', () => {
  it('the margin is about 3 dB (Crawford)', () => {
    expect(SEAT_LEAD_MARGIN_DB).toBe(3);
  });

  it('the plan\'s three: 5 over two chairs, the floor lift where the lead is louder, the cap where it is far under', () => {
    expect(leadLiftDb(-30, [-30, -28], 0)).toBeCloseTo(5, 10);
    expect(leadLiftDb(-20, [-40], 2)).toBe(2);
    expect(leadLiftDb(-40, [-20], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('a lead level with its chairs: the margin over the loudest, whichever order they come in', () => {
    expect(leadLiftDb(-30, [-30], 0)).toBeCloseTo(SEAT_LEAD_MARGIN_DB, 10);
    expect(leadLiftDb(-30, [-28, -35, -30], 0)).toBeCloseTo(5, 10);
    expect(leadLiftDb(-30, [-35, -28], 0)).toBeCloseTo(5, 10);
  });

  it('never under the floor lift: a lead already loud enough keeps its floor lift', () => {
    expect(leadLiftDb(-30, [-30], 4)).toBe(4);
    expect(leadLiftDb(-30, [-40], 1.5)).toBe(1.5);
    expect(leadLiftDb(-30, [-33], 0)).toBe(0); // exactly the margin over: no lift
  });

  it('the larger of the floor lift and the seat lift wins', () => {
    expect(leadLiftDb(-30, [-29], 2)).toBeCloseTo(4, 10);
    expect(leadLiftDb(-30, [-29], 6)).toBe(6);
  });

  it('never over the cap, a floor lift over the cap included', () => {
    expect(leadLiftDb(-60, [-10], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
    expect(leadLiftDb(-30, [-30], LOUDNESS_LIFT_MAX_DB + 5)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('no chairs gives the floor lift', () => {
    expect(leadLiftDb(-30, [], 0)).toBe(0);
    expect(leadLiftDb(-30, [], 3.5)).toBe(3.5);
  });

  it('a NaN lead level gives the floor lift', () => {
    expect(leadLiftDb(Number.NaN, [-30], 0)).toBe(0);
    expect(leadLiftDb(Number.NaN, [-30], 2.5)).toBe(2.5);
  });

  it('a NaN chair level is passed over: the other chairs mark it, and with none left it is the floor lift', () => {
    expect(leadLiftDb(-30, [Number.NaN, -29], 0)).toBeCloseTo(4, 10);
    expect(leadLiftDb(-30, [Number.NaN], 1)).toBe(1);
  });

  it('a silent chair (-Infinity) marks nothing; a silent lead is lifted to the cap', () => {
    expect(leadLiftDb(-30, [Number.NEGATIVE_INFINITY], 0)).toBe(0);
    expect(leadLiftDb(Number.NEGATIVE_INFINITY, [-30], 0)).toBe(LOUDNESS_LIFT_MAX_DB);
  });

  it('a NaN floor lift reads as 0', () => {
    expect(leadLiftDb(-30, [], Number.NaN)).toBe(0);
    expect(leadLiftDb(-30, [-29], Number.NaN)).toBeCloseTo(4, 10);
  });
});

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

import { describe, it, expect } from 'vitest';
import { tuneLift } from './tuneLift';
import { TUNE_LIFT_MAX_GAIN, TUNE_LIFT_REFERENCE } from './audioEngine/headroom';

describe('tuneLift: the singer bus lift, relative to how loud its tune notes come out (Crawford, 2026-11-30)', () => {
  it('lifts nothing for a robot at or above the reference with a quick attack', () => {
    expect(tuneLift(TUNE_LIFT_REFERENCE, 0.01, [0.3, 0.6])).toBe(1);
    expect(tuneLift(TUNE_LIFT_REFERENCE * 2, 0.01, [0.3])).toBe(1);
  });

  it('lifts quiet layers up to the reference: reference over the layer-gain sum', () => {
    expect(tuneLift(TUNE_LIFT_REFERENCE / 2, 0.01, [0.3, 0.6])).toBeCloseTo(2, 10);
  });

  it('counts how far a slow attack climbs on each sung note, on average (a linear climb)', () => {
    // A 1 s attack on a 0.25 s note and a 1 s note: a quarter of the way, then all of it, so five eighths on average.
    expect(tuneLift(TUNE_LIFT_REFERENCE, 1, [0.25, 1])).toBeCloseTo(8 / 5, 10);
    // A note longer than the attack reaches it all and no more.
    expect(tuneLift(TUNE_LIFT_REFERENCE, 1, [2, 3])).toBe(1);
  });

  it('never lifts past the cap, however quiet: silent layers included', () => {
    expect(tuneLift(TUNE_LIFT_REFERENCE / 100, 0.01, [0.3])).toBe(TUNE_LIFT_MAX_GAIN);
    expect(tuneLift(0, 0.01, [0.3])).toBe(TUNE_LIFT_MAX_GAIN);
    expect(tuneLift(TUNE_LIFT_REFERENCE, 50, [0.1])).toBe(TUNE_LIFT_MAX_GAIN);
  });

  it('reads no attack, or no sung notes, as reaching full level', () => {
    expect(tuneLift(TUNE_LIFT_REFERENCE / 2, 0, [0.1])).toBeCloseTo(2, 10);
    expect(tuneLift(TUNE_LIFT_REFERENCE / 2, 1, [])).toBeCloseTo(2, 10);
  });

  it('caps at +12 dB', () => {
    expect(20 * Math.log10(TUNE_LIFT_MAX_GAIN)).toBeCloseTo(12, 10);
  });
});

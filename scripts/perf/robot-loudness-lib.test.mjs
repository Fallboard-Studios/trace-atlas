// Tests for the pure helpers behind `npm run perf:loudness` (scripts/perf/robot-loudness.mjs).
// The Chrome/CDP plumbing and the page-side render are not unit-tested; they are verified by a real run, which starts
// with its own known-answer checks (see docs/PERFORMANCE.md).
import { describe, expect, it } from 'vitest';

import { createLoudnessReader, leastSquares, quantile, summarizeLoudness } from './robot-loudness-lib.mjs';

// ========================================
// HELPERS
// ========================================

const FS = 48000;
const reader = createLoudnessReader(FS);

/** `first` then `second`, end to end. */
function joined(first, second) {
  const out = new Float64Array(first.length + second.length);
  out.set(first, 0);
  out.set(second, first.length);
  return out;
}

/** How many dB `filter` moves a sine at `hz`, read after the filter has settled. */
function gainAt(filter, hz) {
  const tone = reader.sine(hz, 3);
  return reader.rmsDb(filter(tone), FS) - reader.rmsDb(tone, FS);
}

/** One probe row: a robot's settings and its three readings, every field the summary reads. */
function row(world, index, own, over = {}) {
  return {
    world,
    index,
    octaveRange: [3, 5],
    middle: 4,
    masterVolume: 0.8,
    busGainDb: -20,
    layers: [{ type: 'square', gain: 1 }],
    adsr: { attack: 0.1, decay: 0.5, sustain: 0.5, release: 0.3 },
    filter: { type: 'lowpass', freq: 2000, q: 1 },
    ownNotesPerBar: 8,
    ownMeanSeconds: 0.2,
    ownReach: 1,
    tuneReach: 1,
    tuneLiftDb: 0,
    held: { lk: own, la: own, lk200: own, lk400: own },
    own: { lk: own, la: own - 2, lk200: own, lk400: own },
    tune: { lk: own, la: own, lk200: own, lk400: own },
    ...over,
  };
}

// ========================================
// THE READER
// ========================================

describe('createLoudnessReader', () => {
  it('reads a full-scale 997 Hz sine as -3.01 LKFS, and half scale 6.02 lower', () => {
    expect(reader.measure(reader.sine(997, 3)).lk).toBeCloseTo(-3.01, 2);
    expect(reader.measure(reader.sine(997, 3, 0.5)).lk).toBeCloseTo(-9.03, 2);
  });

  it('reads the peak of what it is given, in dB, whichever side of zero it is on', () => {
    expect(reader.measure(reader.sine(997, 1, 0.5)).peakDb).toBeCloseTo(-6.02, 1);
    expect(reader.measure(new Float64Array(FS).fill(-0.5)).peakDb).toBeCloseTo(-6.02, 1);
  });

  it('leaves silence out of the gated level and counts it in the whole one', () => {
    const half = joined(reader.sine(997, 3), new Float64Array(3 * FS));
    const reading = reader.measure(half);
    // The three blocks that straddle the join are part tone, part silence, so the gated level sits a little under.
    expect(reading.lk).toBeGreaterThan(-3.4);
    expect(reading.lk).toBeLessThan(-3);
    expect(reading.lkWhole).toBeLessThan(-5.5);
    expect(reading.lkWhole).toBeGreaterThan(-6.5);
  });

  it('leaves out a passage 10 LU or more under the rest, and keeps one a little under', () => {
    const farUnder = reader.measure(joined(reader.sine(997, 3), reader.sine(997, 3, 0.05)));
    expect(farUnder.lk).toBeGreaterThan(-3.4);
    expect(farUnder.lk).toBeLessThan(-3);
    const alittleUnder = reader.measure(joined(reader.sine(997, 3), reader.sine(997, 3, 0.7)));
    expect(alittleUnder.lk).toBeLessThan(-4);
  });

  it('reads nothing from silence, and nothing from a signal under the -70 gate', () => {
    expect(reader.measure(new Float64Array(FS)).lk).toBeNull();
    expect(reader.measure(new Float64Array(FS)).peakDb).toBeNull();
    expect(reader.measure(reader.sine(997, 2, 0.0001)).lk).toBeNull();
  });

  it('reads a buffer shorter than one 400 ms block as a whole', () => {
    expect(reader.measure(reader.sine(997, 0.2)).lk).toBeCloseTo(-3.01, 0);
  });

  it('gives the loudest 400 ms of a signal that rises', () => {
    const reading = reader.measure(joined(reader.sine(997, 2, 0.25), reader.sine(997, 2)));
    expect(reading.lkMax).toBeCloseTo(-3.01, 1);
  });

  it('follows the A curve: 0 dB at 1 kHz, about -19 at 100 Hz and -26 at 63 Hz', () => {
    expect(gainAt(reader.aWeight, 1000)).toBeCloseTo(0, 1);
    expect(gainAt(reader.aWeight, 100)).toBeCloseTo(-19.1, 0);
    expect(gainAt(reader.aWeight, 63)).toBeCloseTo(-26.2, 0);
    expect(gainAt(reader.aWeight, 250)).toBeCloseTo(-8.6, 0);
  });

  it('high-passes as a 4th-order Butterworth: 3 dB down at the cutoff, 24 an octave under, flat an octave over', () => {
    expect(gainAt((x) => reader.highPass4(x, 200), 200)).toBeCloseTo(-3.01, 1);
    expect(gainAt((x) => reader.highPass4(x, 200), 100)).toBeCloseTo(-24.1, 1);
    expect(gainAt((x) => reader.highPass4(x, 200), 400)).toBeCloseTo(0, 1);
    expect(gainAt((x) => reader.highPass4(x, 400), 400)).toBeCloseTo(-3.01, 1);
  });

  it('reads a 100 Hz tone lower on each small-speaker model, and a 2 kHz tone the same on both', () => {
    const low = reader.measure(reader.sine(100, 3, 0.5));
    expect(low.lk - low.lk200).toBeCloseTo(24.1, 0);
    expect(low.lk - low.lk400).toBeGreaterThan(40);
    const high = reader.measure(reader.sine(2000, 3, 0.5));
    expect(high.lk - high.lk200).toBeCloseTo(0, 1);
    expect(high.lk - high.lk400).toBeCloseTo(0, 1);
  });

  it('reads a low tone further down A-weighted than K-weighted', () => {
    const low = reader.measure(reader.sine(100, 3, 0.5));
    expect(low.lk - low.la).toBeGreaterThan(15);
  });

  it('refuses a sample rate its K-weighting was not written for', () => {
    expect(() => createLoudnessReader(44100)).toThrow(/48000/);
  });

  it('keeps nothing outside itself, so its source can be run in a page', () => {
    const rebuilt = new Function(`return (${createLoudnessReader.toString()})(48000)`)();
    expect(rebuilt.measure(rebuilt.sine(997, 3)).lk).toBeCloseTo(-3.01, 2);
  });
});

// ========================================
// THE STATISTICS
// ========================================

describe('quantile', () => {
  it('reads the ends, the middle and a point between two values', () => {
    expect(quantile([4, 1, 3, 2, 5], 0)).toBe(1);
    expect(quantile([4, 1, 3, 2, 5], 1)).toBe(5);
    expect(quantile([4, 1, 3, 2, 5], 0.5)).toBe(3);
    expect(quantile([10, 20], 0.25)).toBe(12.5);
  });

  it('reads one value as itself and none as null, and leaves its input in order', () => {
    const values = [3, 1, 2];
    expect(quantile([7], 0.9)).toBe(7);
    expect(quantile([], 0.5)).toBeNull();
    quantile(values, 0.5);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe('leastSquares', () => {
  it('finds the line a set of points lies on', () => {
    const xs = [[0, 1], [1, 0], [2, 3], [3, 1], [4, 5], [5, 2]];
    const y = xs.map(([a, b]) => 2 + 3 * a - b);
    const fit = leastSquares(xs, y);
    expect(fit.beta[0]).toBeCloseTo(2, 6);
    expect(fit.beta[1]).toBeCloseTo(3, 6);
    expect(fit.beta[2]).toBeCloseTo(-1, 6);
    expect(fit.r2).toBeCloseTo(1, 6);
    expect(Math.max(...fit.residuals.map(Math.abs))).toBeLessThan(1e-6);
  });

  it('explains nothing of a value its factor does not move', () => {
    const fit = leastSquares([[1], [2], [3], [4]], [5, -5, -5, 5]);
    expect(fit.r2).toBeCloseTo(0, 6);
    expect(fit.beta[1]).toBeCloseTo(0, 6);
  });
});

// ========================================
// THE SUMMARY
// ========================================

describe('summarizeLoudness', () => {
  it('counts the robots, the worlds, and the robots a programme read nothing from', () => {
    const summary = summarizeLoudness([
      row('0:0', 0, -30),
      row('0:0', 1, -30, { held: { lk: null } }),
      row('40:0', 0, -30, { own: { lk: null }, tune: { lk: null } }),
    ]);
    expect(summary.robots).toBe(3);
    expect(summary.worlds).toBe(2);
    expect(summary.read).toBe(1);
    expect(summary.unread).toEqual({ held: 1, own: 1, tune: 1 });
  });

  it('gives each programme its spread from p10 to p90, and the tune with each lift added', () => {
    const rows = [-40, -35, -30, -25, -20].map((own, i) => row('0:0', i, own, { tuneLiftDb: own === -40 ? 6 : 0, held: { lk: own - 3 } }));
    const { levels } = summarizeLoudness(rows);
    expect(levels.held.median).toBe(-33);
    expect(levels.own.median).toBe(-30);
    expect(levels.own.min).toBe(-40);
    expect(levels.own.max).toBe(-20);
    expect(levels.own.spread).toBeCloseTo(16, 6);
    expect(levels.ownA.median).toBe(-32);
    expect(levels.tune.min).toBe(-40);
    expect(levels.tuneLifted.min).toBe(-35);
  });

  it('sets each robot against its own world, not the fleet', () => {
    const { withinWorld } = summarizeLoudness([
      row('0:0', 0, -20), row('0:0', 1, -22), row('0:0', 2, -40),
      row('40:0', 0, -50), row('40:0', 1, -50), row('40:0', 2, -50), row('40:0', 3, -38), row('40:0', 4, -36),
    ]);
    // World 0:0's median is -22: one robot 18 under. World 40:0's is -50: two robots 12 and 14 over, nobody under.
    expect(withinWorld.under[6]).toBeCloseTo(1 / 8, 6);
    expect(withinWorld.under[15]).toBeCloseTo(1 / 8, 6);
    expect(withinWorld.under[20]).toBe(0);
    expect(withinWorld.over[6]).toBeCloseTo(2 / 8, 6);
    expect(withinWorld.over[10]).toBeCloseTo(2 / 8, 6);
    expect(withinWorld.range.max).toBe(20);
    expect(withinWorld.range.min).toBe(14);
  });

  it('tells the band-pass robots from the low-pass ones', () => {
    const { filters } = summarizeLoudness([
      row('0:0', 0, -30), row('0:0', 1, -30), row('0:0', 2, -30),
      row('0:0', 3, -46, { filter: { type: 'bandpass', freq: 1500, q: 5 } }),
    ]);
    expect(filters.lowpass.n).toBe(3);
    expect(filters.bandpass.n).toBe(1);
    expect(filters.bandpass.own.median).toBe(-46);
    expect(filters.bandpass.offset.median).toBe(-16);
  });

  it('reads the lift against the 75th percentile of the tune as sung', () => {
    const rows = [
      row('0:0', 0, -40, { tuneLiftDb: 12 }),
      row('0:0', 1, -38, { tuneLiftDb: 2 }),
      row('0:0', 2, -30),
      row('0:0', 3, -28),
      row('0:0', 4, -26),
    ];
    const { lift } = summarizeLoudness(rows);
    expect(lift.reference).toBe(-28);
    expect(lift.none).toBeCloseTo(3 / 5, 6);
    expect(lift.capped).toBeCloseTo(1 / 5, 6);
    expect(lift.under6).toEqual({ asSung: 2 / 5, lifted: 1 / 5 });
    expect(lift.under12).toEqual({ asSung: 1 / 5, lifted: 0 });
    expect(lift.over3).toBe(0);
    expect(lift.lifted.spread).toBeLessThan(lift.asSung.spread);
  });

  it('counts a singer exactly 6 LU under the mark as under it, and one exactly 3 over as over', () => {
    const rows = [
      row('0:0', 0, -36, { tuneLiftDb: 9 }),
      row('0:0', 1, -30), row('0:0', 2, -30), row('0:0', 3, -30), row('0:0', 4, -30),
    ];
    const { lift } = summarizeLoudness(rows);
    expect(lift.reference).toBe(-30);
    expect(lift.under6.asSung).toBeCloseTo(1 / 5, 6);
    expect(lift.over3).toBeCloseTo(1 / 5, 6);
  });

  it('counts a lifted singer that ends 3 LU or more over the mark, and never one that was not lifted', () => {
    const rows = [
      row('0:0', 0, -30, { tuneLiftDb: 12 }),
      row('0:0', 1, -20), row('0:0', 2, -30), row('0:0', 3, -30), row('0:0', 4, -30), row('0:0', 5, -30),
    ];
    // The mark is -30: the robot at -20 is 10 over it with no lift, and is not counted.
    expect(summarizeLoudness(rows).lift.over3).toBeCloseTo(1 / 6, 6);
  });

  it('says how well the lift follows the shortfall: all of it when they match, none to say when no robot is lifted', () => {
    const matched = [-40, -36, -32, -28, -28, -28, -28, -28].map((own, i) => row('0:0', i, own, { tuneLiftDb: -28 - own }));
    expect(summarizeLoudness(matched).lift.r2).toBeCloseTo(1, 6);
    // A singer over the mark has no shortfall: its level does not count against the lift.
    const withOneOver = [...matched, row('0:0', 8, -10)];
    expect(summarizeLoudness(withOneOver).lift.r2).toBeCloseTo(1, 6);
    expect(summarizeLoudness([row('0:0', 0, -30), row('0:0', 1, -40)]).lift.r2).toBeNull();
  });

  it('groups by register, and reads what each small-speaker model takes', () => {
    const bass = (index, own, lk200, lk400, layers) =>
      row('0:0', index, own, {
        octaveRange: [1, 3],
        middle: 2,
        layers,
        own: { lk: own, la: own - 9, lk200, lk400 },
        tune: { lk: own, la: own, lk200: own - 3, lk400: own - 6 },
      });
    const { registers, lowRegisters } = summarizeLoudness([
      bass(0, -30, -38, -54, [{ type: 'sine', gain: 0.5 }, { type: 'triangle', gain: 0.5 }]),
      bass(1, -30, -34, -37, [{ type: 'square', gain: 1 }]),
      bass(2, -30, -35, -40, [{ type: 'sine', gain: 0.5 }, { type: 'sawtooth', gain: 0.5 }, { type: 'triangle', gain: 0 }]),
      row('0:0', 3, -32),
    ]);
    expect(registers.map((r) => r.register)).toEqual(['bass', 'mid']);
    expect(registers[0]).toMatchObject({ n: 3, own: -30, ownA: -39 });
    expect(registers[0].lost200).toMatchObject({ median: 5, over6: 1 / 3, over12: 0 });
    expect(registers[0].lost400).toMatchObject({ median: 10, over6: 1, over12: 1 / 3 });
    expect(registers[0].lost400.p90).toBeCloseTo(21.2, 6);
    expect(registers[0]).toMatchObject({ tuneLost200: 3, tuneLost400: 6 });
    expect(registers[1].lost400.median).toBe(0);
    expect(lowRegisters.map((g) => [g.group, g.n, g.lost400.median])).toEqual([
      ['bass, pure', 1, 24],
      ['bass, mixed', 1, 10],
      ['bass, no pure layer', 1, 7],
    ]);
  });

  it('reads a robot the small speaker leaves under the gate as lost down to the gate', () => {
    const { registers } = summarizeLoudness([
      row('0:0', 0, -40, { octaveRange: [1, 3], middle: 2, own: { lk: -40, la: -50, lk200: -55, lk400: null } }),
    ]);
    expect(registers[0].lost200.median).toBe(15);
    expect(registers[0].lost400.median).toBe(30);
  });

  it('finds the setting that moves the level, and how far its p10 to p90 swings it', () => {
    // 40 robots whose level is their bus gain, less 16 for a band-pass filter; nothing else moves it.
    const rows = Array.from({ length: 40 }, (_, i) => {
      const busGainDb = -26 + (i % 11);
      const bandpass = i % 4 === 0;
      return row(`${i % 4}:0`, i, busGainDb - 10 - (bandpass ? 16 : 0), {
        busGainDb,
        filter: { type: bandpass ? 'bandpass' : 'lowpass', freq: 1000 + 37 * i, q: 1 },
        layers: [{ type: 'square', gain: 0.5 + (i % 7) / 10 }],
        // One robot's sustain is 0: it reads as a floor, never as minus infinity.
        adsr: { attack: 0.1 + (i % 5) / 10, decay: 0.3 + (i % 9) / 10, sustain: i === 0 ? 0 : 0.2 + (i % 6) / 10, release: 0.3 },
        middle: 2 + (i % 5),
        octaveRange: [1 + (i % 5), 3 + (i % 5)],
        ownNotesPerBar: 2 + (i % 13),
        ownMeanSeconds: 0.1 + (i % 8) / 10,
        ownReach: 0.3 + (i % 8) / 10,
      });
    });
    const { factors, models } = summarizeLoudness(rows);
    expect(factors.r2).toBeCloseTo(1, 6);
    const byLabel = Object.fromEntries(factors.rows.map((f) => [f.key, f]));
    expect(byLabel.volume.perUnit).toBeCloseTo(1, 4);
    expect(byLabel.bandpass.perUnit).toBeCloseTo(-16, 4);
    expect(byLabel.layerGain.perUnit).toBeCloseTo(0, 4);
    expect(byLabel.volume.swing).toBeCloseTo(byLabel.volume.p90 - byLabel.volume.p10, 4);
    expect(byLabel.bandpass.lostWithout).toBeGreaterThan(0.3);
    expect(byLabel.sustain.lostWithout).toBeCloseTo(0, 4);
    // The models narrow as they learn: nothing, then Volume, and all of it once the filter is counted.
    expect(models[0].label).toBe('nothing (as seeded)');
    expect(models[0].within3).toBeGreaterThan(0);
    expect(models[0].within3).toBeLessThan(1);
    expect(models[1].spread).toBeLessThan(models[0].spread);
    expect(models.at(-1).spread).toBeCloseTo(0, 4);
    expect(models.at(-1).within3).toBe(1);
  });

  it('leaves a setting no robot varies in out of the fit, and names it', () => {
    const rows = Array.from({ length: 30 }, (_, i) => row('0:0', i, -30 + (i % 7), {
      busGainDb: -24 + (i % 7),
      layers: [{ type: 'square', gain: 0.5 + (i % 5) / 10 }],
      adsr: { attack: 0.1 + (i % 4) / 10, decay: 0.3 + (i % 9) / 10, sustain: 0.2 + (i % 6) / 10, release: 0.3 },
      ownNotesPerBar: 2 + (i % 11),
      ownMeanSeconds: 0.1 + (i % 8) / 10,
      ownReach: 0.3 + (i % 3) / 10,
    }));
    const { factors } = summarizeLoudness(rows);
    expect(factors.r2).toBeGreaterThan(0.99);
    expect(factors.constant).toEqual(expect.arrayContaining(['bandpass', 'register', 'cutoff', 'pureShare']));
    expect(factors.rows.some((f) => f.key === 'bandpass')).toBe(false);
  });

  it('gives no fit for too few robots, and nothing at all for none', () => {
    const few = summarizeLoudness([row('0:0', 0, -30), row('0:0', 1, -32)]);
    expect(few.factors).toBeNull();
    expect(few.models).toBeNull();
    expect(few.levels.own.median).toBe(-31);
    // Three robots and two settings that vary: a line through them would fit anything, so none is drawn.
    const three = summarizeLoudness([
      row('0:0', 0, -30, { busGainDb: -20, ownNotesPerBar: 4 }),
      row('0:0', 1, -32, { busGainDb: -22, ownNotesPerBar: 9 }),
      row('0:0', 2, -37, { busGainDb: -25, ownNotesPerBar: 5 }),
    ]);
    expect(three.factors).toBeNull();
    expect(three.models).toBeNull();
    const none = summarizeLoudness([]);
    expect(none.robots).toBe(0);
    expect(none.read).toBe(0);
    expect(none.levels).toBeNull();
    expect(none.withinWorld).toBeNull();
    expect(none.lift).toBeNull();
    expect(none.registers).toEqual([]);
  });
});

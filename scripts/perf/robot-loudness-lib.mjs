/**
 * Pure helpers for `npm run perf:loudness` (scripts/perf/robot-loudness.mjs) — everything that can be decided without a
 * browser: reading a rendered buffer's loudness, and summarising every robot's readings. No I/O. Unit-tested in
 * robot-loudness-lib.test.mjs; the Chrome/CDP plumbing and the page-side render live in robot-loudness.mjs.
 * Built for backlog 96 (docs/todo/backlog.md), whose measured numbers this reproduces; docs/PERFORMANCE.md has the method.
 */

// ========================================
// THE READER
// ========================================

/**
 * A reader of mono sample buffers at `sampleRate`: loudness as BS.1770 defines it (K-weighted, gated, in LKFS), the same
 * A-weighted, and K-weighted after a 4th-order high-pass at 200 Hz and at 400 Hz, two stand-ins for a small speaker.
 *
 * It keeps nothing outside itself (no import, no outer constant), because the probe runs it in the page: the driver
 * sends this function's source over and calls it there, so the page and the tests read with one piece of code.
 */
export function createLoudnessReader(sampleRate) {
  // The K-weighting below is the standard's two filters as it prints them, which is for 48 kHz.
  if (sampleRate !== 48000) throw new Error(`the loudness reader is written for 48000 Hz, not ${sampleRate}`);
  const FS = sampleRate;
  const GATE = -70;
  const RELATIVE_GATE = 10;
  const LKFS_OFFSET = -0.691;

  function biquad(x, b0, b1, b2, a1, a2) {
    const y = new Float64Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const xn = x[i];
      const yn = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = xn; y2 = y1; y1 = yn;
      y[i] = yn;
    }
    return y;
  }

  /** BS.1770's K-weighting: the shelf, then the high-pass. */
  function kWeight(x) {
    const shelved = biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
    return biquad(shelved, 1, -2, 1, -1.99004745483398, 0.99007225036621);
  }

  /** A 4th-order Butterworth high-pass at `cutoff` Hz: two second-order sections. */
  function highPass4(x, cutoff) {
    let y = x;
    for (const q of [0.5411961, 1.3065630]) {
      const w0 = (2 * Math.PI * cutoff) / FS;
      const cos = Math.cos(w0);
      const alpha = Math.sin(w0) / (2 * q);
      const a0 = 1 + alpha;
      y = biquad(y, (1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0);
    }
    return y;
  }

  const highPass1 = (x, hz) => { const k = Math.tan((Math.PI * hz) / FS); return biquad(x, 1 / (1 + k), -1 / (1 + k), 0, (k - 1) / (k + 1), 0); };
  const lowPass1 = (x, hz) => { const k = Math.tan((Math.PI * hz) / FS); return biquad(x, k / (1 + k), k / (1 + k), 0, (k - 1) / (k + 1), 0); };
  /** The A curve's poles as first-order sections (two at 20.6 Hz, 107.7 Hz, 737.9 Hz, two at 12,194 Hz), before its gain. */
  const aShape = (x) => lowPass1(lowPass1(highPass1(highPass1(highPass1(highPass1(x, 20.598997), 20.598997), 107.65265), 737.86223), 12194.217), 12194.217);

  /** `seconds` of a sine at `hz`, peak `amplitude`. */
  function sine(hz, seconds, amplitude = 1) {
    const x = new Float64Array(Math.round(seconds * FS));
    for (let i = 0; i < x.length; i++) x[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / FS);
    return x;
  }

  /** The mean square of `x` from sample `from` up to `to`, in dB. */
  function rmsDb(x, from = 0, to = x.length) {
    let sum = 0;
    for (let i = from; i < to; i++) sum += x[i] * x[i];
    return 10 * Math.log10(sum / Math.max(1, to - from));
  }

  // The A curve is 0 dB at 1 kHz: its gain is read off a sine, once the sections have settled.
  const A_GAIN = 10 ** (-(rmsDb(aShape(sine(1000, 2)), FS) - rmsDb(sine(1000, 2), FS)) / 20);
  function aWeight(x) {
    const y = aShape(x);
    for (let i = 0; i < y.length; i++) y[i] *= A_GAIN;
    return y;
  }

  /**
   * BS.1770's gating over 400 ms blocks 100 ms apart (a shorter buffer is one block): the blocks at or under -70 are
   * left out, then those 10 or more under the mean of the rest. `offset` is added to every level (-0.691 for LKFS).
   * `gated` is the level of what is kept, `whole` the level with nothing left out, `max` the loudest block; null where
   * there is nothing to read.
   */
  function gatedLevel(x, offset) {
    const block = Math.round(0.4 * FS);
    const hop = Math.round(0.1 * FS);
    const prefix = new Float64Array(x.length + 1);
    for (let i = 0; i < x.length; i++) prefix[i + 1] = prefix[i] + x[i] * x[i];
    const powers = [];
    for (let start = 0; start + block <= x.length; start += hop) powers.push((prefix[start + block] - prefix[start]) / block);
    if (powers.length === 0) powers.push(prefix[x.length] / Math.max(1, x.length));
    const level = (power) => offset + 10 * Math.log10(power);
    const mean = (list) => list.reduce((sum, p) => sum + p, 0) / list.length;
    const whole = level(mean(powers));
    const loud = powers.filter((p) => level(p) > GATE);
    if (loud.length === 0) return { gated: null, whole: Number.isFinite(whole) ? whole : null, max: null };
    const relative = level(mean(loud)) - RELATIVE_GATE;
    return { gated: level(mean(loud.filter((p) => level(p) > relative))), whole, max: level(Math.max(...powers)) };
  }

  const rounded = (value) => (value === null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100);

  /**
   * One buffer's readings, to a hundredth: `peakDb`; `lk` (LKFS, gated), `lkWhole` (silences counted) and `lkMax` (the
   * loudest 400 ms); `la` (A-weighted, gated); `lk200` and `lk400` (LKFS after each high-pass). Null where the signal
   * never passes the gate.
   */
  function measure(samples) {
    const x = Float64Array.from(samples);
    let peak = 0;
    for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    const k = gatedLevel(kWeight(x), LKFS_OFFSET);
    return {
      peakDb: rounded(20 * Math.log10(peak)),
      lk: rounded(k.gated),
      lkWhole: rounded(k.whole),
      lkMax: rounded(k.max),
      la: rounded(gatedLevel(aWeight(x), 0).gated),
      lk200: rounded(gatedLevel(kWeight(highPass4(x, 200)), LKFS_OFFSET).gated),
      lk400: rounded(gatedLevel(kWeight(highPass4(x, 400)), LKFS_OFFSET).gated),
    };
  }

  return { measure, kWeight, aWeight, highPass4, gatedLevel, sine, rmsDb };
}

// ========================================
// THE STATISTICS
// ========================================

/** The value `p` of the way (0 to 1) through `values` in order, between two of them where it falls there; null for none. */
export function quantile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.min(sorted.length - 1, low + 1)] - sorted[low]) * (at - low);
}

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const deviation = (values) => { const m = mean(values); return Math.sqrt(mean(values.map((v) => (v - m) ** 2))); };
const share = (list, test) => (list.length ? list.filter(test).length / list.length : 0);

/** A list's shape: its ends, quartiles, p10 and p90, the spread between those two, and its standard deviation. */
function distribution(values) {
  if (values.length === 0) return null;
  const p10 = quantile(values, 0.1);
  const p90 = quantile(values, 0.9);
  return {
    n: values.length,
    min: Math.min(...values),
    p10,
    p25: quantile(values, 0.25),
    median: quantile(values, 0.5),
    p75: quantile(values, 0.75),
    p90,
    max: Math.max(...values),
    spread: p90 - p10,
    sd: deviation(values),
  };
}

/**
 * Ordinary least squares with an intercept: `beta` (the intercept first, then one coefficient a column of `xs`), `r2`
 * (the share of `y`'s variance the line explains) and the `residuals`. The columns must not be constant or repeat each
 * other; the caller leaves such columns out.
 */
export function leastSquares(xs, y) {
  const n = y.length;
  const k = xs[0].length + 1;
  const rows = xs.map((row) => [1, ...row]);
  const a = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  for (let i = 0; i < n; i++) {
    for (let p = 0; p < k; p++) {
      a[p][k] += rows[i][p] * y[i];
      for (let q = 0; q < k; q++) a[p][q] += rows[i][p] * rows[i][q];
    }
  }
  for (let column = 0; column < k; column++) {
    let pivot = column;
    for (let r = column + 1; r < k; r++) if (Math.abs(a[r][column]) > Math.abs(a[pivot][column])) pivot = r;
    [a[column], a[pivot]] = [a[pivot], a[column]];
    for (let r = 0; r < k; r++) {
      if (r === column) continue;
      const factor = a[r][column] / a[column][column];
      for (let c = column; c <= k; c++) a[r][c] -= factor * a[column][c];
    }
  }
  const beta = a.map((row, i) => row[k] / row[i]);
  const residuals = y.map((value, i) => value - rows[i].reduce((sum, v, j) => sum + v * beta[j], 0));
  const m = mean(y);
  const total = y.reduce((sum, value) => sum + (value - m) ** 2, 0);
  const r2 = total === 0 ? 0 : 1 - residuals.reduce((sum, e) => sum + e * e, 0) / total;
  return { beta, r2, residuals };
}

// ========================================
// THE SUMMARY
// ========================================

/** The level every reading is gated at: a small-speaker reading with nothing above it counts as lost down to here. */
const GATE_LKFS = -70;
/** The register a seeded robot's lowest octave names (src/data/octaveRegisters.ts). */
const REGISTERS = { 1: 'bass', 2: 'low', 3: 'mid', 4: 'high', 5: 'treble' };
/** The waves with little or nothing above their fundamental. */
const PURE_WAVES = new Set(['sine', 'triangle']);
/** The singer's lift is capped at +12 dB (TUNE_LIFT_MAX_DB): a reading this close is at the cap. */
const LIFT_CAP_DB = 11.99;

/** A setting the fit reads off a robot, as a number that moves the level about evenly. */
const FACTORS = [
  { key: 'volume', label: 'Volume (bus gain, dB)', get: (r) => r.busGainDb },
  { key: 'layerGain', label: 'layer-gain sum (dB)', get: (r) => r.gainSumDb },
  { key: 'sustain', label: 'sustain (dB)', get: (r) => 20 * Math.log10(Math.max(0.01, r.adsr.sustain)) },
  { key: 'reach', label: 'attack reach on its notes (dB)', get: (r) => 20 * Math.log10(Math.max(0.01, r.ownReach)) },
  { key: 'register', label: 'register (middle octave)', get: (r) => r.middle },
  { key: 'pureShare', label: 'pure-wave share (sine, triangle)', get: (r) => r.pureShare },
  { key: 'bandpass', label: 'band-pass filter (0 or 1)', get: (r) => (r.filter.type === 'bandpass' ? 1 : 0) },
  { key: 'cutoff', label: 'cutoff (octaves from 1 kHz)', get: (r) => Math.log2(r.filter.freq / 1000) },
  { key: 'notes', label: 'notes a bar', get: (r) => r.ownNotesPerBar },
  { key: 'noteLength', label: 'mean note length (s)', get: (r) => r.ownMeanSeconds },
  { key: 'decay', label: 'decay (s)', get: (r) => r.adsr.decay },
];

/** What a trim worked out from the settings would have to count, a step at a time: each model adds to the one before. */
const MODELS = [
  ['nothing (as seeded)', []],
  ['Volume', ['volume']],
  ['Volume + layer gain', ['volume', 'layerGain']],
  ['+ attack reach', ['volume', 'layerGain', 'reach']],
  ['+ sustain', ['volume', 'layerGain', 'reach', 'sustain']],
  ['+ register', ['volume', 'layerGain', 'reach', 'sustain', 'register']],
  ['+ filter (type, cutoff)', ['volume', 'layerGain', 'reach', 'sustain', 'register', 'bandpass', 'cutoff']],
  ['+ pure-wave share', ['volume', 'layerGain', 'reach', 'sustain', 'register', 'bandpass', 'cutoff', 'pureShare']],
  ['every setting', FACTORS.map((f) => f.key)],
];

/** A probe row with what the summary works out from its settings: its register, its layers' summed gain (a muted
 *  layer's is 0, so it adds nothing), how much of that gain is in pure waves. */
function withSettings(row) {
  const gain = row.layers.reduce((sum, layer) => sum + layer.gain, 0);
  const pure = row.layers.filter((layer) => PURE_WAVES.has(layer.type)).reduce((sum, layer) => sum + layer.gain, 0);
  return {
    ...row,
    register: REGISTERS[row.octaveRange[0]],
    gainSumDb: 20 * Math.log10(gain),
    pureShare: gain > 0 ? pure / gain : 0,
  };
}

/** How far a programme's reading falls under a small-speaker model; a reading the model leaves under the gate counts
 *  as lost down to the gate. */
function lostTo(reading, key) {
  return reading[key] === null || reading[key] === undefined ? reading.lk - GATE_LKFS : reading.lk - reading[key];
}

const lostShape = (losses) => ({
  median: quantile(losses, 0.5),
  p90: quantile(losses, 0.9),
  over6: share(losses, (v) => v > 6),
  over12: share(losses, (v) => v > 12),
});

/** The fit of the own-melody level on the settings that vary, and the models built up from them; null for too few robots. */
function fitSettings(read, own) {
  const varies = (factor) => { const values = read.map(factor.get); return values.some((v) => v !== values[0]); };
  const usable = FACTORS.filter(varies);
  const constant = FACTORS.filter((factor) => !varies(factor)).map((factor) => factor.key);
  if (usable.length === 0 || read.length < usable.length + 2) return { factors: null, models: null };

  const columns = (factors) => read.map((r) => factors.map((factor) => factor.get(r)));
  const full = leastSquares(columns(usable), own);
  const residualShape = (residuals) => ({
    spread: quantile(residuals, 0.9) - quantile(residuals, 0.1),
    sd: deviation(residuals),
    within3: share(residuals, (e) => Math.abs(e) <= 3),
  });
  const factors = {
    r2: full.r2,
    residual: residualShape(full.residuals),
    constant,
    rows: usable.map((factor, i) => {
      const values = read.map(factor.get);
      const p10 = quantile(values, 0.1);
      const p90 = quantile(values, 0.9);
      const others = usable.filter((other) => other !== factor);
      return {
        key: factor.key,
        label: factor.label,
        p10,
        p90,
        perUnit: full.beta[i + 1],
        swing: full.beta[i + 1] * (p90 - p10),
        aloneR2: leastSquares(columns([factor]), own).r2,
        lostWithout: others.length ? full.r2 - leastSquares(columns(others), own).r2 : full.r2,
      };
    }),
  };
  const centre = mean(own);
  const models = MODELS.map(([label, keys]) => {
    const picked = usable.filter((factor) => keys.includes(factor.key));
    const residuals = picked.length ? leastSquares(columns(picked), own).residuals : own.map((v) => v - centre);
    return { label, ...residualShape(residuals) };
  });
  return { factors, models };
}

// ========================================
// THE LOUDNESS FLOOR (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3-§1.5, §5.3)
// ========================================

/** Which voice level each programme is read against: the tune and the held note are long notes (2 s), the own
 *  melody the everyday reading (1 s). */
const LEVEL_OF_PROGRAMME = { held: 'sung', own: 'own', tune: 'sung' };

/** True when a row carries the four fields the probe writes for the floor (Task 6). */
const hasFloorFields = (row) =>
  typeof row.level?.own === 'number' && typeof row.level?.sung === 'number' && typeof row.floorLiftDb === 'number' && typeof row.singerLiftDb === 'number';

/** A row's Volume taper alone, in dB: its bus gain less the bus trim, so 0 at Volume 100 %. */
const taperOf = (row, trimDb) => row.busGainDb - trimDb;

/** The summed level of `levels` (LKFS) played together, in power. */
const summedDb = (levels) => 10 * Math.log10(levels.reduce((sum, level) => sum + 10 ** (level / 10), 0));

/** For each programme, the reading less the Volume taper against the robot's level: the mean error (`offset`), and
 *  the error's sd and its 5th and 95th percentiles about that mean. */
function estimateTable(read, trimDb) {
  return Object.fromEntries(Object.entries(LEVEL_OF_PROGRAMME).map(([programme, level]) => {
    const errors = read.map((r) => r[programme].lk - taperOf(r, trimDb) - r.level[level]);
    const offset = mean(errors);
    const centred = errors.map((e) => e - offset);
    return [programme, { level, offset, sd: deviation(errors), p05: quantile(centred, 0.05), p95: quantile(centred, 0.95) }];
  }));
}

/** The shares of robots 6, 10, 15 and 20 LU or more under their own world's median, each robot at `levelOf`. */
function underWorld(byWorld, levelOf) {
  const offsets = [];
  for (const robots of byWorld.values()) {
    const median = quantile(robots.map(levelOf), 0.5);
    for (const r of robots) offsets.push(levelOf(r) - median);
  }
  return Object.fromEntries([6, 10, 15, 20].map((lu) => [lu, share(offsets, (v) => v <= -lu)]));
}

/** What the floor's lifts do, added to the own melody's readings by arithmetic (the render stops at the bus). */
function floorTable(read, byWorld, capDb) {
  const lifts = read.map((r) => r.floorLiftDb);
  const lifted = lifts.filter((v) => v > 0);
  const after = (r) => r.own.lk + r.floorLiftDb;
  const worlds = [...byWorld.values()];
  const before = worlds.map((robots) => summedDb(robots.map((r) => r.own.lk)));
  const afterSums = worlds.map((robots) => summedDb(robots.map(after)));
  const sums = (values) => ({ median: quantile(values, 0.5), p90: quantile(values, 0.9), max: Math.max(...values) });
  return {
    lifted: share(lifts, (v) => v > 0),
    medianLift: quantile(lifted, 0.5),
    capped: share(lifts, (v) => v >= capDb - 0.01),
    under: { before: underWorld(byWorld, (r) => r.own.lk), after: underWorld(byWorld, after) },
    worldSum: { before: sums(before), after: sums(afterSums), rise: Math.max(...afterSums.map((sum, i) => sum - before[i])) },
  };
}

/**
 * Each robot as its world's one singer: its tune reading plus a lift, undipped, against every other robot of its
 * world on its own melody plus its floor lift plus the dip. For no lift, `tuneLiftDb` and `singerLiftDb`: the share
 * as loud as every other, as three in four of them and as their median, the median lift and the share at the cap. A
 * singer with nobody else read in its world is left out.
 */
function singerTable(byWorld, capDb, dipDb) {
  const columns = { none: () => 0, tuneLift: (r) => r.tuneLiftDb, singerLift: (r) => r.singerLiftDb };
  const cases = [];
  for (const robots of byWorld.values()) {
    for (const singer of robots) {
      const rest = robots.filter((r) => r !== singer).map((r) => r.own.lk + r.floorLiftDb + dipDb);
      if (rest.length > 0) cases.push({ singer, loudest: Math.max(...rest), threeInFour: quantile(rest, 0.75), median: quantile(rest, 0.5) });
    }
  }
  const table = { n: cases.length };
  for (const [name, liftOf] of Object.entries(columns)) {
    const sung = (c) => c.singer.tune.lk + liftOf(c.singer);
    const lifts = cases.map((c) => liftOf(c.singer));
    table[name] = {
      every: share(cases, (c) => sung(c) >= c.loudest),
      threeInFour: share(cases, (c) => sung(c) >= c.threeInFour),
      median: share(cases, (c) => sung(c) >= c.median),
      medianLift: quantile(lifts, 0.5),
      capped: share(lifts, (v) => v >= capDb - 0.01),
    };
  }
  return table;
}

/** The three floor tables, or null for each when any read robot lacks the floor's fields (a run from before them). */
function floorTables(read, byWorld, options) {
  if (read.length === 0 || !read.every(hasFloorFields)) return { estimate: null, floor: null, singer: null };
  for (const name of ['capDb', 'dipDb', 'trimDb']) {
    if (typeof options?.[name] !== 'number') throw new Error(`summarizeLoudness: rows carry the floor's fields, so ${name} is needed`);
  }
  return {
    estimate: estimateTable(read, options.trimDb),
    floor: floorTable(read, byWorld, options.capDb),
    singer: singerTable(byWorld, options.capDb, options.dipDb),
  };
}

/**
 * Every robot's readings (the probe's rows: a robot's settings and its `held`, `own` and `tune` readings), summarised.
 * A robot counts once every programme read above the gate (`read`); `unread` says how many each programme lost.
 *
 * - `levels`: the shape of the own-melody level (LKFS), the tune's, the tune's with each singer's lift added, the held
 *   note's, and the own melody A-weighted.
 * - `withinWorld`: each robot against its own world's median (`offset`), each world's loudest less its quietest
 *   (`range`), and the share of robots 6, 10, 15 and 20 LU or more under their world, and 6 and 10 or more over.
 * - `filters`: the same by bus filter type.
 * - `factors`: the straight-line fit of the own-melody level on the settings that vary (`constant` names the rest):
 *   each setting's p10 and p90, its LU per unit, the swing between the two, the variance it explains alone and the
 *   share lost without it. `models`: the spread left by a trim that counts a few settings, then more. Both null when
 *   there are too few robots to fit.
 * - `lift`: the singer's lift against the tune as sung, measured from the 75th percentile of the tune (`reference`).
 * - `registers`: by register, the levels and what each small-speaker model takes; `lowRegisters` splits bass and low
 *   by whether their sounding layers are pure waves.
 * - The loudness floor's three tables, read off each row's `level.own`, `level.sung`, `floorLiftDb` and
 *   `singerLiftDb`; null when a read robot lacks them. `options` gives the lift's cap (`capDb`), the tune's dip
 *   (`dipDb`) and the bus trim (`trimDb`, so a row's Volume taper is its `busGainDb` less it); they are needed only
 *   when the rows carry the fields.
 *   - `estimate`: by programme, the reading less the taper against the level (§1.3's table).
 *   - `floor`: the share lifted, the median of the lifts given, the share at the cap, the shares 6, 10, 15 and 20 LU
 *     under their world before and with the lift, and each world's summed level before and after (§1.4's table).
 *   - `singer`: each robot as its world's one singer against the rest under the floor and the dip (§1.5's table).
 */
export function summarizeLoudness(rows, options) {
  const programmes = ['held', 'own', 'tune'];
  const isRead = (reading) => typeof reading?.lk === 'number';
  const unread = Object.fromEntries(programmes.map((p) => [p, rows.filter((r) => !isRead(r[p])).length]));
  const read = rows.filter((r) => programmes.every((p) => isRead(r[p]))).map(withSettings);
  const summary = { robots: rows.length, worlds: new Set(rows.map((r) => r.world)).size, read: read.length, unread };
  if (read.length === 0) {
    return {
      ...summary, levels: null, withinWorld: null, filters: {}, factors: null, models: null, lift: null, registers: [], lowRegisters: [],
      estimate: null, floor: null, singer: null,
    };
  }

  const own = read.map((r) => r.own.lk);
  const tune = read.map((r) => r.tune.lk);
  const lifted = read.map((r) => r.tune.lk + r.tuneLiftDb);
  const levels = {
    own: distribution(own),
    tune: distribution(tune),
    tuneLifted: distribution(lifted),
    held: distribution(read.map((r) => r.held.lk)),
    ownA: distribution(read.map((r) => r.own.la).filter((v) => typeof v === 'number')),
  };

  const byWorld = new Map();
  for (const r of read) byWorld.set(r.world, [...(byWorld.get(r.world) ?? []), r]);
  const offsetOf = new Map();
  const ranges = [];
  for (const robots of byWorld.values()) {
    const worldLevels = robots.map((r) => r.own.lk);
    const median = quantile(worldLevels, 0.5);
    for (const r of robots) offsetOf.set(r, r.own.lk - median);
    ranges.push(Math.max(...worldLevels) - Math.min(...worldLevels));
  }
  const offsets = read.map((r) => offsetOf.get(r));
  const withinWorld = {
    offset: distribution(offsets),
    range: distribution(ranges),
    under: Object.fromEntries([6, 10, 15, 20].map((lu) => [lu, share(offsets, (v) => v <= -lu)])),
    over: Object.fromEntries([6, 10].map((lu) => [lu, share(offsets, (v) => v >= lu)])),
  };

  const filters = {};
  for (const type of new Set(read.map((r) => r.filter.type))) {
    const robots = read.filter((r) => r.filter.type === type);
    filters[type] = {
      n: robots.length,
      own: distribution(robots.map((r) => r.own.lk)),
      offset: distribution(robots.map((r) => offsetOf.get(r))),
      tune: distribution(robots.map((r) => r.tune.lk)),
    };
  }

  const reference = quantile(tune, 0.75);
  const lifts = read.map((r) => r.tuneLiftDb);
  const liftVaries = lifts.some((v) => v !== lifts[0]);
  const lift = {
    reference,
    asSung: { spread: levels.tune.spread, sd: levels.tune.sd },
    lifted: { spread: levels.tuneLifted.spread, sd: levels.tuneLifted.sd },
    none: share(lifts, (v) => v === 0),
    median: quantile(lifts, 0.5),
    p90: quantile(lifts, 0.9),
    capped: share(lifts, (v) => v >= LIFT_CAP_DB),
    under6: { asSung: share(tune, (v) => reference - v >= 6), lifted: share(lifted, (v) => reference - v >= 6) },
    under12: { asSung: share(tune, (v) => reference - v >= 12), lifted: share(lifted, (v) => reference - v >= 12) },
    over3: share(read, (r) => r.tuneLiftDb > 0 && r.tune.lk + r.tuneLiftDb - reference >= 3),
    // How well the lift follows the real shortfall under the mark.
    r2: liftVaries ? leastSquares(lifts.map((v) => [v]), tune.map((v) => Math.max(0, reference - v))).r2 : null,
  };

  const registers = Object.values(REGISTERS).map((register) => read.filter((r) => r.register === register)).filter((robots) => robots.length > 0).map((robots) => ({
    register: robots[0].register,
    n: robots.length,
    own: quantile(robots.map((r) => r.own.lk), 0.5),
    ownA: quantile(robots.map((r) => r.own.la).filter((v) => typeof v === 'number'), 0.5),
    lost200: lostShape(robots.map((r) => lostTo(r.own, 'lk200'))),
    lost400: lostShape(robots.map((r) => lostTo(r.own, 'lk400'))),
    tuneLost200: quantile(robots.map((r) => lostTo(r.tune, 'lk200')), 0.5),
    tuneLost400: quantile(robots.map((r) => lostTo(r.tune, 'lk400')), 0.5),
  }));

  const PURITY = [['pure', (r) => r.pureShare === 1], ['mixed', (r) => r.pureShare > 0 && r.pureShare < 1], ['no pure layer', (r) => r.pureShare === 0]];
  const lowRegisters = ['bass', 'low'].flatMap((register) => PURITY.map(([purity, test]) => {
    const robots = read.filter((r) => r.register === register && test(r));
    return robots.length === 0 ? null : {
      group: `${register}, ${purity}`,
      n: robots.length,
      own: quantile(robots.map((r) => r.own.lk), 0.5),
      lost200: lostShape(robots.map((r) => lostTo(r.own, 'lk200'))),
      lost400: lostShape(robots.map((r) => lostTo(r.own, 'lk400'))),
    };
  })).filter(Boolean);

  return { ...summary, levels, withinWorld, filters, ...fitSettings(read, own), lift, registers, lowRegisters, ...floorTables(read, byWorld, options) };
}

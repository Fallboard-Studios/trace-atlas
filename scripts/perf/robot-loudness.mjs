#!/usr/bin/env node
/**
 * Robot loudness (backlog 96, docs/todo/backlog.md; docs/PERFORMANCE.md "Robot loudness").
 *
 * How loud is each seeded robot, alone on its bus? Drives an installed Chrome/Edge over the DevTools Protocol using
 * Node's built-in WebSocket (Node 22+/24), no new dependency. It loads the DEV SERVER's page (not powered on), and there
 * renders every seeded robot of the sim worlds offline (Tone.Offline, mono, 48 kHz) through the engine's own voice and
 * bus code: a held note, the robot's home melody, and the world's tune as it would sing it. Each render is read as
 * BS.1770 loudness (LKFS), A-weighted, and after a 200 Hz and a 400 Hz high-pass (two small-speaker models).
 *
 *   npm run dev                                                                # terminal 1: the dev server
 *   npm run perf:loudness -- --worlds 2                                        # terminal 2: a two-world trial
 *   npm run perf:loudness -- --json loudness.json                              # all 121 worlds, about half an hour
 *   npm run perf:loudness -- --summarize loudness.json                         # the tables again, no browser
 *
 * It needs the dev server, not a served build: the page-side code imports the app's source modules by path.
 * The pure parts (the loudness reader, the summary) live in robot-loudness-lib.mjs and are unit-tested; the Chrome
 * plumbing lives in cdp-lib.mjs and, with the page-side render below, is verified by real runs. Every run starts with
 * known-answer checks of its own and stops if one fails. Run with --help for flags.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { sleep, withChrome } from './cdp-lib.mjs';
import { createLoudnessReader, summarizeLoudness } from './robot-loudness-lib.mjs';

const HELP = `Usage: npm run perf:loudness -- [flags]

  --url <url>        the DEV server's app URL (default http://localhost:5173/trace-atlas/). A served build will not do:
                     the page-side code imports the app's source modules.
  --bpm <n>          the tempo every programme is played at (default 70, the middle of Classic's band)
  --worlds <n>       how many of the 121 sim worlds to render, from the first (default 121; 12 robots a world)
  --json <path>      also write every robot's settings and readings, and the summary, to this file
  --summarize <path> print the summary of a file --json wrote, without a browser; every other flag is ignored
  --chrome <path>    Chrome/Edge executable (else $CHROME_PATH, else a platform default)
  --port <n>         remote-debugging port (default 9337)
  --help

Each robot is rendered three times (a held note, 8 measures of its home melody, 4 of the world's tune), so the full run
takes about half an hour. Offline rendering is not a timing measurement: other work on the machine slows it down and
changes no number. Exits non-zero when a known-answer check fails or a world cannot be rendered.
`;

const { values: opts } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5173/trace-atlas/' },
    bpm: { type: 'string', default: '70' },
    worlds: { type: 'string', default: '121' },
    json: { type: 'string' },
    summarize: { type: 'string' },
    chrome: { type: 'string' },
    port: { type: 'string', default: '9337' },
    help: { type: 'boolean', default: false },
  },
});

if (opts.help) {
  console.log(HELP);
  process.exit(0);
}

function positiveNumber(name, raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`--${name} must be a positive number (got "${raw}")`);
  return value;
}

// ========================================
// THE PAGE SIDE
// ========================================

/**
 * Runs in the page (its source is sent over; it closes over nothing here). Installs `globalThis.__robotLoudness`:
 * `context()`, `selfTest()`, `coords()` and `renderWorld(x, y, bpm)`, which renders the world's twelve seeded robots and
 * returns a row each. `makeReader` is createLoudnessReader, sent over the same way.
 *
 * The voice is built as AudioEngine.reserveVoice builds it: the sounding layers through createCompositeVoice with their
 * robot indices, the shared phase, detune and pulse width through `set`, then `robotBusGain(masterVolume)` and the bus
 * filter from the raw context. Left out: the panner (centre), the sends, the master chain, LFO links, the Dynamics
 * velocity roll, the journey's level, and the tune's dip and lift (the lift is reported beside the reading).
 *
 * Each row also carries the loudness floor's reads (docs/specs/ROBOT_LOUDNESS_FLOOR.md), worked out by the app's own
 * `engine/voiceLevel.ts` and `engine/loudnessFloor.ts`: `level.own` and `level.sung`, `floorLiftDb`, and, once the
 * world's twelve are read, `singerLiftDb` with the robot as the world's one singer. None of them moves a render.
 */
async function installProbe(makeReader) {
  const base = new URL('src/', globalThis.location.href).pathname;
  const load = (path) => import(base + path);
  const toneUrl = globalThis.performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => /\/deps\/tone\.js/.test(name));
  if (!toneUrl) throw new Error('the tone module was not found among the page resources: is this the dev server?');
  const Tone = await import(toneUrl);
  const [voiceLevel, loudnessFloor, cv, headroom, busFilter, registry, regen, dev, harmony, wt, lift, art, spawn, sim, seeded, bands, constants] = await Promise.all([
    load('engine/voiceLevel.ts'),
    load('engine/loudnessFloor.ts'),
    load('engine/audioEngine/compositeVoice.ts'),
    load('engine/audioEngine/headroom.ts'),
    load('engine/audioEngine/busFilter.ts'),
    load('engine/audioEngine/melodyRegistry.ts'),
    load('engine/regenerateMelody.ts'),
    load('engine/melodyDevelopment.ts'),
    load('engine/harmonySystem.ts'),
    load('engine/worldTune.ts'),
    load('engine/tuneLift.ts'),
    load('engine/articulation.ts'),
    load('systems/spawnSystem.ts'),
    load('systems/lifecycleSim.ts'),
    load('utils/getSeededVal.ts'),
    load('data/bands/loadingContext.ts'),
    load('constants/index.ts'),
  ]);

  // The app's oscillator-leak patch (src/engine/tonePatches.ts) disconnects a one-shot node's frequency in its
  // `onended`. Tone's offline context runs every timeout, `onended` included, BEFORE the audio renders, so under the
  // patch every note that has a release renders at 0 Hz. In an offline context the handler is dropped, in this page
  // only: the render is then what the live app plays, where `onended` comes after the note. selfTest proves it.
  const patchedStart = Tone.Oscillator.prototype._start;
  Tone.Oscillator.prototype._start = function (...args) {
    const result = patchedStart.apply(this, args);
    if (this.context.isOffline && this._oscillator) this._oscillator.onended = () => {};
    return result;
  };

  const FS = 48000;
  const START = 0.05;
  // AudioEngine.ts's own, not exported: NOTE_VELOCITY_BASELINE, GROUP_ACCENT_MULTIPLIER, VELOCITY_MIN.
  const VELOCITY_BASELINE = 0.6;
  const GROUP_ACCENT = 1.25;
  const VELOCITY_MIN = 0.05;
  const OWN_MEASURES = 8;
  const TUNE_MEASURES = 4;
  const HELD_SECONDS = 4;
  const TAIL_SECONDS = 2.5;
  const reader = makeReader(FS);
  const round = (value) => (Number.isFinite(value) ? Math.round(value * 100) / 100 : null);

  async function render(robot, notes, seconds) {
    const buffer = await Tone.Offline(() => {
      const { layers, adsr, phase, detune, filterFreq, filterQ, filterType, portamento } = robot.audioAttributes;
      const indices = [];
      layers.forEach((layer, i) => { if (layer.gain !== 0) indices.push(i); });
      const sounding = indices.map((i) => layers[i]);
      const composite = cv.createCompositeVoice(sounding, adsr, portamento, indices);
      const busGain = new Tone.Gain(headroom.robotBusGain(robot.masterVolume));
      const filter = Tone.getContext().rawContext.createBiquadFilter();
      filter.type = busFilter.resolveBusFilterType(filterType);
      filter.frequency.value = busFilter.resolveBusFilterCutoff(filterFreq);
      filter.Q.value = busFilter.resolveBusFilterQ(filterQ);
      composite.output.connect(busGain);
      Tone.connect(busGain, filter);
      Tone.connect(filter, Tone.getDestination());
      const pulseWidth = layers[0]?.pulseWidth;
      if (typeof detune === 'number' || typeof phase === 'number' || typeof pulseWidth === 'number') {
        const patches = [];
        sounding.forEach((layer, k) => {
          patches[indices[k]] = {
            type: layer.type,
            detune: typeof detune === 'number' ? (layer.detune ?? 0) + detune : undefined,
            phase: typeof phase === 'number' ? phase : undefined,
            pulseWidth: typeof pulseWidth === 'number' ? pulseWidth : layer.pulseWidth,
          };
        });
        composite.set({ layers: patches });
      }
      for (const note of notes) composite.triggerAttackRelease(note.note, String(note.duration), note.time, note.velocity, note.release);
    }, seconds, 1, FS);
    return buffer.getChannelData(0);
  }

  /** An event as stepNotes reads it at home (a journey level of 0): its pitch on `palette`, its sounding length and
   *  release, and its velocity without the Dynamics roll. */
  function noteOf(robot, event, isGroupAccent, palette, sixteenth, time) {
    const name = palette[event.noteIndex];
    if (!name) return null;
    let octave = event.octave ?? constants.DEFAULT_NOTE_OCTAVE;
    let pitch = name;
    if (event.pitchStep) {
      const stepped = harmony.stepInPalette(palette, event.noteIndex, octave, event.pitchStep, robot.octaveRange);
      pitch = stepped.note;
      octave = stepped.octave;
    }
    const articulation = art.resolveArticulation(event);
    const written = dev.eventSixteenths(event) * sixteenth;
    let duration = written;
    let release;
    if (articulation.length < 1) {
      duration = Math.min(written, Math.max(constants.MIN_SOUNDING_SECONDS, written * articulation.length));
      release = Math.min(constants.CUT_RELEASE_SECONDS, robot.audioAttributes.adsr.release);
    }
    const velocity = Math.min(1, Math.max(VELOCITY_MIN, VELOCITY_BASELINE * (isGroupAccent ? GROUP_ACCENT : 1) * articulation.velocity));
    return { note: `${pitch}${octave}`, duration, time, velocity, release };
  }

  /** The home entries by step with the engine's own motif accent (registerMelody), read as for a robot the store does
   *  not hold: position 0, level 0. */
  function homeEntries(id, home, robot, worldKey, bpmTop) {
    registry.registerMelody(id, home, { rhythmicMotifLength: robot.rhythmicMotifLength, clickTrackActive: false, octaveRange: robot.octaveRange });
    const byStep = [];
    for (let step = 1; step <= 16; step++) {
      byStep[step] = registry.entriesForStep(() => undefined, worldKey, bpmTop, { step, measure: 0, sixteenth: 0 }).filter((entry) => entry.robotId === id);
    }
    registry.unregisterMelody(id);
    return byStep;
  }

  async function renderRobot(baseline, index, x, y, bpm) {
    const worldKey = `${x}:${y}`;
    const noiseMap = sim.simNoiseMap(x, y);
    const bpmTop = bands.getBand('bpm').max;
    const sixteenth = 15 / bpm;
    // spawnSystem's generateCompositionSeed draw, which it does not export (melodyDevelopment.worlds.test.ts mirrors it too).
    const compositionSeed = seeded.getUniformSeededVal(noiseMap, 'robot.compositionSeed', index, 0, 1);
    const robot = { ...baseline, compositionSeed };
    const { adsr, layers } = robot.audioAttributes;
    const floor = dev.developmentFloor(adsr.attack, bpmTop);
    const [lowest, highest] = robot.octaveRange;
    const middle = Math.floor((lowest + highest) / 2);

    const held = [{ note: `${harmony.paletteForMeasure(0)[0]}${middle}`, duration: HELD_SECONDS, time: START, velocity: VELOCITY_BASELINE }];

    const home = regen.composeRobotMelody(robot, worldKey);
    const byStep = homeEntries(`loudness-${worldKey}-${index}`, home, robot, worldKey, bpmTop);
    const own = [];
    for (let measure = 0; measure < OWN_MEASURES; measure++) {
      const palette = harmony.paletteForMeasure(measure);
      for (let step = 1; step <= 16; step++) {
        for (const { event, isGroupAccent } of byStep[step]) {
          const note = noteOf(robot, event, isGroupAccent, palette, sixteenth, START + (measure * 16 + step - 1) * sixteenth);
          if (note) own.push(note);
        }
      }
    }

    const tune = [];
    const singer = { floor, octaveRange: robot.octaveRange };
    for (let measure = 0; measure < TUNE_MEASURES; measure++) {
      const palette = harmony.paletteForMeasure(measure);
      const bars = wt.singersTune(wt.worldTune(worldKey), palette, singer);
      for (const event of bars[measure % constants.TUNE_BARS]) {
        const note = noteOf(robot, event, false, palette, sixteenth, START + (measure * 16 + event.startStep - 1) * sixteenth);
        if (note) tune.push(note);
      }
    }
    // The singer's lift as AudioEngine.singerLifts works it out: every layer's gain, the attack, the sung lengths.
    const sungSeconds = wt.singersTune(wt.worldTune(worldKey), harmony.paletteForMeasure(0), singer).flat().map((event) => dev.eventSixteenths(event) * sixteenth);
    const gainSum = layers.reduce((sum, layer) => sum + (layer.gain ?? 1), 0);
    const tuneLift = lift.tuneLift(gainSum, adsr.attack ?? 0, sungSeconds);

    const measureSeconds = 16 * sixteenth;
    const heldReading = reader.measure(await render(robot, held, START + HELD_SECONDS + TAIL_SECONDS));
    const ownReading = own.length ? reader.measure(await render(robot, own, START + OWN_MEASURES * measureSeconds + TAIL_SECONDS)) : null;
    const tuneReading = tune.length ? reader.measure(await render(robot, tune, START + TUNE_MEASURES * measureSeconds + TAIL_SECONDS)) : null;

    const reach = (notes) => (notes.length && adsr.attack > 0 ? notes.reduce((sum, note) => sum + Math.min(1, note.duration / adsr.attack), 0) / notes.length : 1);
    // The loudness floor's reads (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3, §1.4), from the app's own functions.
    const voice = {
      layers,
      adsr,
      filterFreq: robot.audioAttributes.filterFreq,
      filterQ: robot.audioAttributes.filterQ,
      filterType: robot.audioAttributes.filterType,
      octaveRange: robot.octaveRange,
    };
    const ownLevel = voiceLevel.ownVoiceLevel(voice);
    const sungLevel = voiceLevel.sungVoiceLevel(voice);
    return {
      world: worldKey,
      index,
      name: robot.name,
      journey: robot.journey,
      octaveRange: robot.octaveRange,
      middle,
      masterVolume: robot.masterVolume,
      busGainDb: round(20 * Math.log10(headroom.robotBusGain(robot.masterVolume))),
      layers: layers.map((layer) => ({ type: layer.type, gain: layer.gain ?? 1, detune: layer.detune ?? 0, pulseWidth: layer.pulseWidth })),
      adsr: { attack: adsr.attack, decay: adsr.decay, sustain: adsr.sustain, release: adsr.release, attackCurve: adsr.attackCurve, releaseCurve: adsr.releaseCurve },
      filter: {
        type: busFilter.resolveBusFilterType(robot.audioAttributes.filterType),
        freq: busFilter.resolveBusFilterCutoff(robot.audioAttributes.filterFreq),
        q: busFilter.resolveBusFilterQ(robot.audioAttributes.filterQ),
      },
      portamento: robot.audioAttributes.portamento ?? 0,
      rhythmicDensity: robot.rhythmicDensity,
      floor,
      ownNotesPerBar: own.length / OWN_MEASURES,
      ownMeanSeconds: round(own.reduce((sum, note) => sum + note.duration, 0) / Math.max(1, own.length)),
      ownReach: round(reach(own)),
      tuneNotes: tune.length,
      tuneReach: round(reach(tune)),
      tuneLiftDb: round(20 * Math.log10(tuneLift)),
      level: { own: round(ownLevel), sung: round(sungLevel) },
      floorLiftDb: round(loudnessFloor.floorLiftDb(ownLevel)),
      // Worked out by renderWorld once the world's twelve are read: this robot as the world's one singer.
      singerLiftDb: null,
      held: heldReading,
      own: ownReading,
      tune: tuneReading,
      // Unrounded, for renderWorld's singer lifts; dropped before the row leaves the page.
      exact: { ownLevel, sungLevel, taperDb: 20 * Math.log10(headroom.robotBusGain(robot.masterVolume)) - headroom.HEADROOM_TRIM_DB },
    };
  }

  /**
   * Each robot's lift as its world's one singer (spec §1.5), as the engine will take it: its sung level plus its Volume
   * taper, against every other robot at its own level plus its floor lift plus its taper plus the tune's dip.
   */
  function withSingerLifts(rows) {
    const asRest = rows.map(({ exact }) => exact.ownLevel + loudnessFloor.floorLiftDb(exact.ownLevel) + exact.taperDb + headroom.TUNE_DIP_DB);
    return rows.map(({ exact, ...row }, i) => ({
      ...row,
      singerLiftDb: round(loudnessFloor.singerLiftDb(exact.sungLevel + exact.taperDb, asRest.filter((_, j) => j !== i), loudnessFloor.floorLiftDb(exact.ownLevel))),
    }));
  }

  globalThis.__robotLoudness = {
    coords: () => sim.SIM_SEED_COORDS.map(({ x, y }) => ({ x, y })),
    context: () => ({
      bpmBand: bands.getBand('bpm'),
      robotsAWorld: constants.MAX_ROBOTS,
      tone: Tone.version,
      // What the summary's floor tables take (robot-loudness-lib.mjs): the lift's cap, the tune's dip, the bus trim.
      floor: { capDb: headroom.LOUDNESS_LIFT_MAX_DB, dipDb: headroom.TUNE_DIP_DB, trimDb: headroom.HEADROOM_TRIM_DB, floorLkfs: headroom.LOUDNESS_FLOOR_LKFS, marginDb: headroom.TUNE_SINGER_MARGIN_DB },
    }),
    async renderWorld(x, y, bpm) {
      const baselines = spawn.generateRobotRosterBaseline(sim.simNoiseMap(x, y), constants.MAX_ROBOTS);
      const rows = [];
      for (let i = 0; i < baselines.length; i++) rows.push(await renderRobot(baselines[i], i, x, y, bpm));
      return withSingerLifts(rows);
    },
    /** The render path against known answers: a full-scale 997 Hz sine through Tone.Offline is -3.01 LKFS, and a
     *  released note keeps its pitch (220 Hz, counted from the zero crossings of half a second). The note's release
     *  ends well inside the render, as a robot's does: an oscillator that stops after the render's end never meets the
     *  patch's `onended`, and would read 220 Hz with the fix above missing. */
    async selfTest() {
      const tone = await Tone.Offline(() => { new Tone.Oscillator(997, 'sine').toDestination().start(0); }, 3, 1, FS);
      const note = (await Tone.Offline(() => {
        new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { release: 0.1 } }).toDestination().triggerAttackRelease('A3', '1', 0.05, 0.6);
      }, 2, 1, FS)).getChannelData(0);
      let crossings = 0;
      for (let i = FS / 2; i < FS; i++) if (note[i - 1] <= 0 && note[i] > 0) crossings++;
      return { sineLkfs: reader.measure(tone.getChannelData(0)).lk, releasedNoteHz: crossings * 2 };
    },
  };
  return 'ready';
}

// ========================================
// THE RUN
// ========================================

async function measure({ url, bpm, worlds }) {
  for (let i = 0; ; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* not listening yet */ }
    if (i === 15) throw new Error(`No dev server at ${url}: start one with "npm run dev" and pass its app URL as --url.`);
    await sleep(1000);
  }
  return withChrome({ chromePath: opts.chrome, port: opts.port, flags: ['--mute-audio'] }, async ({ send, evaluate }) => {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url });
    for (let i = 0; ; i++) {
      if (await evaluate(`!!document.querySelector('button[aria-label="Power on"]')`)) break;
      if (i === 150) throw new Error(`The power button never appeared at ${url}: is this the app's URL, base path included?`);
      await sleep(200);
    }
    await sleep(1500);
    await evaluate(`(${installProbe.toString()})(${createLoudnessReader.toString()})`);

    const context = await evaluate('globalThis.__robotLoudness.context()');
    const selfTest = await evaluate('globalThis.__robotLoudness.selfTest()');
    console.log(`Tone ${context.tone}, bpm band ${context.bpmBand.min}-${context.bpmBand.max}; checks: a full-scale 997 Hz sine reads ${selfTest.sineLkfs} LKFS (-3.01), a released note ${selfTest.releasedNoteHz} Hz (220)`);
    if (Math.abs(selfTest.sineLkfs + 3.01) > 0.05) throw new Error(`The render path misreads a known tone (${selfTest.sineLkfs} LKFS, not -3.01): the readings would be wrong.`);
    if (Math.abs(selfTest.releasedNoteHz - 220) > 2) {
      throw new Error(`A released note rendered at ${selfTest.releasedNoteHz} Hz, not 220: the offline oscillator fix did not take (see installProbe), and every reading would be of a note with no pitch.`);
    }

    const coords = (await evaluate('globalThis.__robotLoudness.coords()')).slice(0, worlds);
    const rows = [];
    const started = Date.now();
    for (const [i, { x, y }] of coords.entries()) {
      rows.push(...(await evaluate(`globalThis.__robotLoudness.renderWorld(${x}, ${y}, ${bpm})`)));
      if (i === 0 || (i + 1) % 10 === 0 || i + 1 === coords.length) console.log(`${i + 1} of ${coords.length} worlds, ${((Date.now() - started) / 1000).toFixed(0)} s`);
    }
    return { url, bpm, context, selfTest, rows };
  });
}

// ========================================
// THE REPORT
// ========================================

const f = (value, digits = 1) => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '-');
const pct = (fraction) => `${f(100 * fraction)} %`;
const shape = (d) => (d === null ? {} : { n: d.n, min: f(d.min), p10: f(d.p10), median: f(d.median), p90: f(d.p90), max: f(d.max), 'p10-p90': f(d.spread), sd: f(d.sd) });

function report(summary, bpm) {
  console.log(`\n=== ${summary.robots} robots of ${summary.worlds} worlds at ${bpm} BPM; ${summary.read} read above the gate in every programme`);
  for (const [programme, count] of Object.entries(summary.unread)) if (count) console.log(`${programme}: ${count} robots read nothing above -70 LKFS`);
  if (summary.levels === null) return;

  console.log('\nHow loud each robot is, alone on its bus (LKFS; a difference is in LU):');
  console.table({
    'own melody': shape(summary.levels.own),
    'the tune': shape(summary.levels.tune),
    'the tune, lifted': shape(summary.levels.tuneLifted),
    'a held note': shape(summary.levels.held),
    'own melody, A-weighted': shape(summary.levels.ownA),
  });

  const { withinWorld } = summary;
  console.log("Inside one world (own melody): each robot against its world's median, and each world's loudest less its quietest:");
  console.table({ 'robot minus world median': shape(withinWorld.offset), 'loudest minus quietest': shape(withinWorld.range) });
  console.log(`under their world's median by 6 LU or more: ${pct(withinWorld.under[6])}; 10: ${pct(withinWorld.under[10])}; 15: ${pct(withinWorld.under[15])}; 20: ${pct(withinWorld.under[20])}.  Over it by 6: ${pct(withinWorld.over[6])}; 10: ${pct(withinWorld.over[10])}.`);

  console.log('\nBy bus filter (own melody):');
  console.table(Object.fromEntries(Object.entries(summary.filters).map(([type, group]) => [type, {
    n: group.n, median: f(group.own.median), p10: f(group.own.p10), p90: f(group.own.p90), 'vs world median': f(group.offset.median), 'vs world p10': f(group.offset.p10),
  }])));

  if (summary.factors) {
    const { factors } = summary;
    console.log(`Which setting moves the level: a straight-line fit explains ${pct(factors.r2)} of the variance and leaves ${f(factors.residual.spread)} LU from p10 to p90.`);
    console.table(Object.fromEntries(factors.rows.map((row) => [row.label, {
      p10: f(row.p10, 2), p90: f(row.p90, 2), 'LU per unit': f(row.perUnit, 2), 'swing p10-p90': f(row.swing), 'alone R2': pct(row.aloneR2), 'lost without': pct(row.lostWithout),
    }])));
    if (factors.constant.length) console.log(`left out, the same on every robot: ${factors.constant.join(', ')}`);
    console.log('What a trim worked out from the settings could leave (the spread of what its fit misses):');
    console.table(Object.fromEntries(summary.models.map((model) => [model.label, { 'p10-p90': f(model.spread), sd: f(model.sd), 'within 3 LU': pct(model.within3) }])));
  } else {
    console.log('Too few robots for the fit of settings.');
  }

  const { lift } = summary;
  console.log(`The singer's lift: the tune's spread is ${f(lift.asSung.spread)} LU as sung and ${f(lift.lifted.spread)} lifted. No lift for ${pct(lift.none)}, median ${f(lift.median)} dB, p90 ${f(lift.p90)} dB, at the cap ${pct(lift.capped)}.`);
  console.log(`Against the tune's 75th percentile (${f(lift.reference)} LKFS): 6 LU or more under, ${pct(lift.under6.asSung)} as sung and ${pct(lift.under6.lifted)} lifted; 12 or more, ${pct(lift.under12.asSung)} and ${pct(lift.under12.lifted)}; lifted 3 or more over it, ${pct(lift.over3)}. The lift follows the shortfall with R2 ${lift.r2 === null ? '-' : pct(lift.r2)}.`);

  reportFloor(summary);

  const lost = (group) => ({ 'lost at 200 Hz': f(group.lost200.median), '200 p90': f(group.lost200.p90), 'lost at 400 Hz': f(group.lost400.median), '400 p90': f(group.lost400.p90), '400: over 12 LU': pct(group.lost400.over12) });
  console.log('\nThe register and the small-speaker models (own melody; LU lost under each high-pass):');
  console.table(Object.fromEntries(summary.registers.map((group) => [group.register, { n: group.n, LKFS: f(group.own), 'A-weighted': f(group.ownA), ...lost(group) }])));
  if (summary.lowRegisters.length) {
    console.log('The low registers by their layers (pure = every sounding layer a sine or a triangle):');
    console.table(Object.fromEntries(summary.lowRegisters.map((group) => [group.group, { n: group.n, LKFS: f(group.own), ...lost(group) }])));
  }
}

/** The loudness floor's three tables (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3-§1.5), when the rows carry its fields. */
function reportFloor(summary) {
  if (summary.estimate === null) {
    console.log("\nThe loudness floor: this run's rows carry no voice levels (a run from before them).");
    return;
  }
  console.log('\nThe voice level against the render: each reading less its Volume taper, less the level (LU; the offset should read 0):');
  console.table(Object.fromEntries(Object.entries(summary.estimate).map(([programme, e]) => [programme, {
    'against the level': e.level, offset: f(e.offset, 2), 'error sd': f(e.sd, 2), p05: f(e.p05), p95: f(e.p95),
  }])));

  const { floor } = summary;
  const tail = (shares) => `${pct(shares[6])} / ${pct(shares[10])} / ${pct(shares[15])} / ${pct(shares[20])}`;
  console.log(`The floor (own melody, the lift added by arithmetic): ${pct(floor.lifted)} lifted, a median ${f(floor.medianLift)} dB, ${pct(floor.capped)} at the cap.`);
  console.log(`Under their world's median by 6 / 10 / 15 / 20 LU or more: as seeded ${tail(floor.under.before)}; with the floor ${tail(floor.under.after)}.`);
  const sums = (s) => `${f(s.median)}, ${f(s.p90)}, ${f(s.max)}`;
  console.log(`A world's summed level (median, p90, loudest): as seeded ${sums(floor.worldSum.before)}; with the floor ${sums(floor.worldSum.after)}; the most any world rose ${f(floor.worldSum.rise, 2)} dB.`);

  const { singer } = summary;
  console.log(`\nThe singer: each of ${singer.n} robots as its world's one singer, against the rest on their own melodies under the floor and the dip.`);
  console.table(Object.fromEntries([['no lift', singer.none], ['tuneLift', singer.tuneLift], ['singerLift', singer.singerLift]].map(([label, column]) => [label, {
    'as loud as every other': pct(column.every), 'as three in four': pct(column.threeInFour), 'as the median': pct(column.median), 'median lift': f(column.medianLift), 'at the cap': pct(column.capped),
  }])));
}

async function main() {
  if (opts.summarize) {
    const saved = JSON.parse(readFileSync(opts.summarize, 'utf8'));
    report(summarizeLoudness(saved.rows, saved.context?.floor), saved.bpm);
    return;
  }
  const run = await measure({ url: opts.url, bpm: positiveNumber('bpm', opts.bpm), worlds: Math.floor(positiveNumber('worlds', opts.worlds)) });
  const summary = summarizeLoudness(run.rows, run.context.floor);
  report(summary, run.bpm);
  if (opts.json) {
    writeFileSync(opts.json, `${JSON.stringify({ ...run, summary })}\n`);
    console.log(`\n${run.rows.length} robots written to ${opts.json}`);
  }
}

await main().catch((error) => {
  console.error(`perf:loudness: ${error.message}`);
  process.exitCode = 1;
});

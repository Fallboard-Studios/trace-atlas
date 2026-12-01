/**
 * @vitest-environment jsdom
 */
// ========================================
// THE LOUDNESS FLOOR IN THE ENGINE (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7; backlog 96)
// ========================================
// The floor's engine cases, in a file of their own (plan: AudioEngine.test.ts is left for Crawford's re-org). The
// harness follows AudioEngine.tune.test.ts's: Tone's few constructors a voice is built from, and the active locale's
// id. The store robots carry layers, an envelope, a filter and an octave range, so the voice level reads what the
// app would; the expected lift is worked out by the app's own voiceLevel and loudnessFloor.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HIGHLIGHT_DIP_GAIN, LOUDNESS_LIFT_MAX_DB, robotBusGain } from './audioEngine/headroom';
import { ownVoiceLevel, type VoiceSettings } from './voiceLevel';
import { floorLiftDb } from './loudnessFloor';

vi.mock('../utils/localeHelpers', () => ({ getActiveLocaleId: vi.fn(() => 'testLocale') }));

// The engine's dev warnings are quiet here (a bus filter on a context with no biquad says so once a voice).
vi.mock('../utils/helpers', async () => {
  const actual = await vi.importActual<typeof import('../utils/helpers')>('../utils/helpers');
  return { ...actual, devWarn: vi.fn() };
});

// Tone, as far as reserveVoice builds a voice: a node that connects, and a Gain that keeps the value it was built at
// and records every ramp and every timed point written to it.
vi.mock('tone', () => {
  const node = () => ({ connect: vi.fn().mockReturnThis(), disconnect: vi.fn(), dispose: vi.fn(), toDestination: vi.fn() });
  return {
    now: vi.fn(() => 0),
    Time: vi.fn((duration: string | number) => ({ toSeconds: () => (typeof duration === 'number' ? duration : 0.25) })),
    getTransport: vi.fn(() => ({ state: 'stopped', scheduleRepeat: vi.fn(() => 1), clear: vi.fn(), cancel: vi.fn(), stop: vi.fn() })),
    getContext: vi.fn(() => ({ now: vi.fn(() => 0), setTimeout: vi.fn(() => 1), clearTimeout: vi.fn(), rawContext: {} })),
    getDestination: vi.fn(() => ({})),
    connect: vi.fn(),
    Synth: vi.fn(() => ({ ...node(), triggerAttackRelease: vi.fn(), set: vi.fn(), oscillator: { detune: { value: 0 } }, volume: { value: 0 } })),
    Gain: vi.fn((value?: number) => ({ ...node(), gain: { value: value ?? 1, rampTo: vi.fn(), setValueAtTime: vi.fn() } })),
    Panner: vi.fn(() => ({ ...node(), pan: { value: 0 } })),
    Filter: vi.fn(() => ({ ...node(), frequency: { value: 1000 }, Q: { value: 1 } })),
  };
});

// ========================================
// THE HARNESS
// ========================================
const ADSR = { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 };
/** reserveVoice builds its Gains in a fixed order (the layers', the bus, then two send gains and three room sends):
 *  the bus is sixth from the end, as AudioEngine.test.ts reads it. */
const BUS_GAIN_FROM_END = 6;
/** The melody tick's time in the cases. */
const TIME = 10;
const VOLUME = 0.8;

type Layer = { type: string; gain: number; detune: number; phase: number };
const sine = (gain: number): Layer => ({ type: 'sine', gain, detune: 0, phase: 0 });
const saw = (gain: number): Layer => ({ type: 'sawtooth', gain, detune: 0, phase: 0 });

/** A stored robot with a voice the level can read. `audio` replaces fields of its audioAttributes. */
const robot = (id: string, audio: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  id, audioMode: 'none', docking: 'active', activity: 'transit', compositionSeed: 0.3,
  audioAttributes: { adsr: ADSR, waveform: 'sine', filterFreq: 0, filterType: 'lowpass', layers: [saw(0.8)], ...audio },
  masterVolume: VOLUME, melody: [], octaveRange: [3, 5] as [number, number], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
  ...extra,
});
type FloorRobot = ReturnType<typeof robot>;

/** Under the floor but short of the cap: one quiet sine through an open filter. */
const QUIET = { layers: [sine(0.12)] };
/** Far under the floor: a sine an octave and more under a band-pass's centre. */
const BURIED = { layers: [sine(0.3)], filterType: 'bandpass', filterFreq: 2500, filterQ: 8 };
/** Over the floor: two loud sawtooths through an open filter. */
const LOUD = { layers: [saw(0.9), saw(0.9)] };

/** The voice the level reads off a stored robot, as the engine hands it over. */
const voiceOf = (r: FloorRobot): VoiceSettings => ({
  layers: r.audioAttributes.layers as VoiceSettings['layers'],
  adsr: r.audioAttributes.adsr,
  filterFreq: r.audioAttributes.filterFreq as number,
  filterQ: (r.audioAttributes as { filterQ?: number }).filterQ,
  filterType: r.audioAttributes.filterType as VoiceSettings['filterType'],
  octaveRange: r.octaveRange,
});
/** The floor's lift for a stored robot, as a gain, from the app's own functions. */
const liftOf = (r: FloorRobot) => 10 ** (floorLiftDb(ownVoiceLevel(voiceOf(r))) / 20);

type Bus = { value: number; rampTo: ReturnType<typeof vi.fn>; setValueAtTime: ReturnType<typeof vi.fn> };

/** The engine with `robots` in the active locale, a voice reserved for each at VOLUME. */
async function setUp(robots: FloorRobot[]) {
  const engine = await import('./AudioEngine');
  const Tone = await import('tone');
  const { useLocaleStore: store } = await import('../stores/localeStore');
  const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
  const helpers = await import('../utils/localeHelpers');
  vi.mocked(helpers.getActiveLocaleId).mockReturnValue(DEFAULT_LOCALE_ID);
  store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: robots as never, coordinates: { x: 0, y: 80 } });
  const gain = Tone.Gain as unknown as { mock: { calls: unknown[][]; results: { value: { gain: Bus } }[] } };
  /** Reserves a voice for `robotId` at `volume` and hands back its bus gain param. */
  const reserve = (robotId: string, volume = VOLUME): Bus => {
    engine.AudioEngine.reserveVoice(robotId, [sine(0.5)] as never, ADSR, undefined, undefined, undefined, volume);
    return gain.mock.results[gain.mock.results.length - BUS_GAIN_FROM_END].value.gain;
  };
  /** Reserves a voice for `robotId` at `volume` and hands back the gain its bus was built at. */
  const builtAt = (robotId: string, volume = VOLUME) => reserve(robotId, volume).value;
  const buses = new Map(robots.map((r) => [r.id, reserve(r.id)]));
  // A melody each, its one note late in the bar, so a step takes the lifts (a world with no melody plays nothing) and
  // the cases' steps 1 and 2 schedule no note.
  for (const r of robots) engine.AudioEngine.registerRobotMelody(r.id, [{ id: 'h', startStep: 9, length: '8n', noteIndex: 0, octave: 4 }] as never);
  /** One melody step at `TIME` (measure 0, step `step`). */
  const step = (step = 1, time = TIME) => engine.AudioEngine.processMelodyStep({ sixteenth: step - 1, measure: 0, step }, time);
  /** Writes the roster back with `change(robot)` applied to the robot named. */
  const put = (robotId: string, change: (r: FloorRobot) => FloorRobot) => {
    const now = store.getState().locales[DEFAULT_LOCALE_ID].robots as unknown as FloorRobot[];
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: now.map((r) => (r.id === robotId ? change(r) : r)) as never });
  };
  const writes = (bus: Bus) => bus.rampTo.mock.calls.length + bus.setValueAtTime.mock.calls.length;
  return { ...engine, store, reserve, builtAt, buses, step, put, writes };
}

beforeEach(() => {
  vi.resetModules();
});

// ========================================
// TASK 9: THE FLOOR LIFT, TAKEN ON THE STEP
// ========================================
describe('the loudness floor: a quiet robot is lifted on the step (backlog 96 Task 9, spec §1.4, §1.7)', () => {
  it('fixtures: QUIET is under the floor short of the cap, BURIED at the cap, LOUD over the floor', () => {
    const cap = 10 ** (LOUDNESS_LIFT_MAX_DB / 20);
    expect(liftOf(robot('q', QUIET))).toBeGreaterThan(1.05);
    expect(liftOf(robot('q', QUIET))).toBeLessThan(cap - 0.05);
    expect(liftOf(robot('b', BURIED))).toBeCloseTo(cap, 12);
    expect(liftOf(robot('l', LOUD))).toBe(1);
  });

  it('puts a quiet robot at its Volume times its lift, as a point at the tick, and builds a rebuilt voice there', async () => {
    const quiet = robot('q', QUIET);
    const { buses, step, builtAt } = await setUp([quiet]);
    const want = robotBusGain(VOLUME) * liftOf(quiet);
    step();
    expect(buses.get('q')!.setValueAtTime).toHaveBeenCalledTimes(1);
    expect(buses.get('q')!.setValueAtTime.mock.calls[0][0]).toBeCloseTo(want, 12);
    expect(buses.get('q')!.setValueAtTime.mock.calls[0][1]).toBe(TIME);
    expect(buses.get('q')!.rampTo).not.toHaveBeenCalled();
    expect(builtAt('q')).toBeCloseTo(want, 12);
  });

  it('lifts a buried robot by the cap and no more', async () => {
    const { step, builtAt } = await setUp([robot('b', BURIED)]);
    step();
    expect(builtAt('b')).toBeCloseTo(robotBusGain(VOLUME) * 10 ** (LOUDNESS_LIFT_MAX_DB / 20), 12);
  });

  it('writes nothing to a robot over the floor, and keeps it at its Volume', async () => {
    const { buses, step, builtAt, writes } = await setUp([robot('l', LOUD)]);
    step();
    expect(writes(buses.get('l')!)).toBe(0);
    expect(builtAt('l')).toBe(robotBusGain(VOLUME));
  });

  it('lifts each robot by its own level only: a loud and a quiet robot side by side', async () => {
    const quiet = robot('q', QUIET);
    const { buses, step, builtAt, writes } = await setUp([robot('l', LOUD), quiet]);
    step();
    expect(writes(buses.get('l')!)).toBe(0);
    expect(builtAt('l')).toBe(robotBusGain(VOLUME));
    expect(builtAt('q')).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
  });

  it('gives no lift to a robot whose layers the store does not hold, or to one with an empty list', async () => {
    const bare = robot('n', BURIED);
    delete (bare.audioAttributes as { layers?: unknown }).layers;
    const { buses, step, builtAt, writes } = await setUp([bare, robot('e', { ...BURIED, layers: [] })]);
    step();
    expect(writes(buses.get('n')!)).toBe(0);
    expect(writes(buses.get('e')!)).toBe(0);
    expect(builtAt('n')).toBe(robotBusGain(VOLUME));
    expect(builtAt('e')).toBe(robotBusGain(VOLUME));
  });

  it('reads a layer with no gain as sounding at 1, as reserveVoice builds it: such a sine is not lifted', async () => {
    // Precondition: one sine at gain 1 sits over the floor (a muted one would be lifted to the cap).
    expect(liftOf(robot('one', { layers: [sine(1)] }))).toBe(1);
    const { buses, step, writes } = await setUp([robot('g', { layers: [{ type: 'sine', detune: 0, phase: 0 }] })]);
    step();
    expect(writes(buses.get('g')!)).toBe(0);
  });

  it('gives no lift to a voice whose robot the roster does not hold', async () => {
    const { reserve, step, builtAt, writes } = await setUp([robot('l', LOUD)]);
    const stray = reserve('stray');
    step();
    expect(writes(stray)).toBe(0);
    expect(builtAt('stray')).toBe(robotBusGain(VOLUME));
  });

  it('takes no lift on a step with no melody registered, and the first step that has one lifts as a point', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, buses, step, writes } = await setUp([quiet]);
    AudioEngine.unregisterRobotMelody('q');
    step(1);
    expect(writes(buses.get('q')!)).toBe(0);
    AudioEngine.registerRobotMelody('q', [{ id: 'h', startStep: 9, length: '8n', noteIndex: 0, octave: 4 }] as never);
    step(2, TIME + 0.25);
    expect(buses.get('q')!.setValueAtTime.mock.calls[0][0]).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
  });

  it('writes nothing on a second step with nothing changed', async () => {
    const { buses, step, writes } = await setUp([robot('q', QUIET)]);
    step(1);
    step(2, TIME + 0.25);
    expect(writes(buses.get('q')!)).toBe(1);
  });

  it('keeps a Volume of 0 at 0 whatever the lift', async () => {
    const { step, builtAt } = await setUp([robot('b', BURIED)]);
    step();
    expect(builtAt('b', 0)).toBe(0);
  });

  it('keeps the lift through a Volume edit', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, buses, step } = await setUp([quiet]);
    step();
    AudioEngine.updateRobotMasterVolume('q', 0.5);
    const bus = buses.get('q')!;
    expect(bus.rampTo.mock.calls.at(-1)![0]).toBeCloseTo(robotBusGain(0.5) * liftOf(quiet), 12);
  });

  it('drops every lift on killAll: a voice rebuilt after it is at its Volume', async () => {
    const { AudioEngine, step, builtAt } = await setUp([robot('b', BURIED)]);
    step();
    AudioEngine.killAll();
    expect(builtAt('b')).toBe(robotBusGain(VOLUME));
  });

  it('lifts a robot whose voice is built after the step from the next step, as a point', async () => {
    const quiet = robot('q', QUIET);
    const { store, reserve, step } = await setUp([robot('l', LOUD)]);
    step(1);
    const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
    const now = store.getState().locales[DEFAULT_LOCALE_ID].robots as unknown as FloorRobot[];
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: [...now, quiet] as never });
    const bus = reserve('q');
    expect(bus.value).toBe(robotBusGain(VOLUME));
    step(2, TIME + 0.25);
    expect(bus.setValueAtTime.mock.calls[0][0]).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
    expect(bus.setValueAtTime.mock.calls[0][1]).toBe(TIME + 0.25);
  });
});

// ========================================
// TASK 10: THE LIFT FOLLOWS AN EDIT, AND A QUIET STEP COSTS NOTHING
// ========================================
describe('the loudness floor follows an edit, and a quiet step costs nothing (backlog 96 Task 10, spec §1.7, F14, F15)', () => {
  /** The second step's time. */
  const T2 = TIME + 0.25;
  type Edit = (r: FloorRobot) => FloorRobot;
  const audio = (r: FloorRobot, change: Record<string, unknown>): FloorRobot => ({ ...r, audioAttributes: { ...r.audioAttributes, ...change } });

  /** A quiet sine through a band-pass, for the edits an open filter would not hear. */
  const BANDED = { ...QUIET, layers: [sine(0.5)], filterType: 'bandpass', filterFreq: 700, filterQ: 1 };
  it.each<[string, Edit, Record<string, unknown>]>([
    ['the cutoff', (r) => audio(r, { filterFreq: 300 }), QUIET],
    ['a layer gain', (r) => audio(r, { layers: [sine(0.06)] }), QUIET],
    ['the attack', (r) => audio(r, { adsr: { ...ADSR, attack: 2 } }), QUIET],
    ['the Q', (r) => audio(r, { filterQ: 8 }), BANDED],
    ['the filter type', (r) => audio(r, { filterType: 'highpass' }), BANDED],
    ['the bottom of the octave range', (r) => ({ ...r, octaveRange: [1, 5] as [number, number] }), QUIET],
    ['the top of the octave range', (r) => ({ ...r, octaveRange: [3, 7] as [number, number] }), QUIET],
  ])('moves the bus on the next step when %s is edited in the store, by a ramp from the tick time', async (_, edit, start) => {
    const quiet = robot('q', start);
    const edited = edit(quiet);
    // Precondition: the edit moves the lift, so there is a move to see.
    expect(Math.abs(liftOf(edited) - liftOf(quiet))).toBeGreaterThan(0.01);
    const { buses, step, put } = await setUp([quiet]);
    step(1);
    put('q', edit);
    step(2, T2);
    const bus = buses.get('q')!;
    expect(bus.setValueAtTime).toHaveBeenCalledTimes(1);
    expect(bus.rampTo).toHaveBeenCalledTimes(1);
    const [target, , from] = bus.rampTo.mock.calls[0];
    expect(target).toBeCloseTo(robotBusGain(VOLUME) * liftOf(edited), 12);
    expect(from).toBe(T2);
  });

  it('lifts a robot over the floor once an edit puts it under, by a ramp, not a point', async () => {
    const loud = robot('l', LOUD);
    const buried: Edit = (r) => audio(r, BURIED);
    const { buses, step, put } = await setUp([loud]);
    step(1);
    put('l', buried);
    step(2, T2);
    const bus = buses.get('l')!;
    expect(bus.setValueAtTime).not.toHaveBeenCalled();
    expect(bus.rampTo.mock.calls[0][0]).toBeCloseTo(robotBusGain(VOLUME) * liftOf(buried(loud)), 12);
    expect(bus.rampTo.mock.calls[0][2]).toBe(T2);
  });

  it('ramps a lifted robot back to its Volume when the store stops holding its layers', async () => {
    const { buses, step, put } = await setUp([robot('b', BURIED)]);
    step(1);
    put('b', (r) => audio(r, { layers: undefined }));
    step(2, T2);
    const [target, , from] = buses.get('b')!.rampTo.mock.calls[0];
    expect(target).toBe(robotBusGain(VOLUME));
    expect(from).toBe(T2);
  });

  it('calls the estimate for no robot on a step with nothing changed, and writes no bus', async () => {
    const { buses, step, writes } = await setUp([robot('q', QUIET), robot('l', LOUD), robot('b', BURIED)]);
    step(1);
    const voiceLevel = await import('./voiceLevel');
    const estimate = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    const before = [...buses.values()].map(writes);
    step(2, T2);
    expect(estimate).not.toHaveBeenCalled();
    expect([...buses.values()].map(writes)).toEqual(before);
  });

  it('calls the estimate for no robot on a quiet step when a stored filter value is NaN (a NaN matches itself)', async () => {
    const { step } = await setUp([robot('n', { ...BURIED, filterQ: Number.NaN, filterFreq: Number.NaN })]);
    step(1);
    const voiceLevel = await import('./voiceLevel');
    const estimate = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    step(2, T2);
    expect(estimate).not.toHaveBeenCalled();
  });

  it('calls the estimate for no robot when only settings the level does not read are edited', async () => {
    const { step, put } = await setUp([robot('q', QUIET)]);
    step(1);
    const voiceLevel = await import('./voiceLevel');
    const estimate = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    // A send, the density, the pan, the Volume, and a new audioAttributes object around the same layers and envelope.
    put('q', (r) => ({ ...audio(r, { portamento: 0.2 }), reverbSend: 0.5, delaySend: 0.4, rhythmicDensity: 0.7, pan: 0.3, masterVolume: 0.4 }));
    step(2, T2);
    expect(estimate).not.toHaveBeenCalled();
  });

  it('works the level out again on an edit that leaves the lift where it was, and writes nothing', async () => {
    const { buses, step, put, writes } = await setUp([robot('l', LOUD)]);
    step(1);
    const voiceLevel = await import('./voiceLevel');
    const estimate = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    put('l', (r) => audio(r, { filterFreq: 15000 }));
    step(2, T2);
    expect(estimate).toHaveBeenCalledTimes(1);
    expect(writes(buses.get('l')!)).toBe(0);
  });
});

// ========================================
// TASK 11: THE LIFT WITH THE DIPS AND THE STATION FADE
// ========================================
describe('the loudness floor with the dips and the station fade (backlog 96 Task 11, spec §1.7, F16)', () => {
  it('sits a lifted robot under a live Highlight of another at its Volume times the dip times its lift', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, buses, step, builtAt } = await setUp([quiet, robot('l', LOUD)]);
    step();
    AudioEngine.setHighlightedRobots(['l']);
    const want = robotBusGain(VOLUME) * HIGHLIGHT_DIP_GAIN * liftOf(quiet);
    expect(buses.get('q')!.rampTo.mock.calls.at(-1)![0]).toBeCloseTo(want, 12);
    expect(builtAt('q')).toBeCloseTo(want, 12);
  });

  it('keeps the lift of the highlighted robot itself', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, step, builtAt } = await setUp([quiet, robot('l', LOUD)]);
    step();
    AudioEngine.setHighlightedRobots(['q']);
    expect(builtAt('q')).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
  });

  it('sits a lifted robot with no part in the cast at its Volume times the tune level times its lift, by one ramp, the dip one, on the measure first step', async () => {
    const quiet = ['q1', 'q2', 'q3'].map((id) => robot(id, QUIET));
    const loud = ['l1', 'l2'].map((id) => robot(id, LOUD));
    const { AudioEngine, tuneCastAt, tuneDipOf, buses, step, builtAt } = await setUp([...quiet, ...loud]);
    AudioEngine.setTuneAmount(100);
    const dip = tuneDipOf(tuneCastAt(0));
    // Preconditions: a cast, and a quiet and a loud robot outside it.
    expect(dip.exempt.size).toBeGreaterThan(0);
    const dippedQuiet = quiet.find((r) => !dip.exempt.has(r.id))!;
    const dippedLoud = loud.find((r) => !dip.exempt.has(r.id))!;
    step(1);
    const bus = buses.get(dippedQuiet.id)!;
    const want = robotBusGain(VOLUME) * dip.gain * liftOf(dippedQuiet);
    expect(bus.setValueAtTime).not.toHaveBeenCalled();
    expect(bus.rampTo).toHaveBeenCalledTimes(1);
    const [target, seconds, from] = bus.rampTo.mock.calls[0];
    expect(target).toBeCloseTo(want, 12);
    expect(from).toBe(TIME);
    // The dip's own ramp: the length the unlifted robot under the same dip is ramped over.
    expect(seconds).toBe(buses.get(dippedLoud.id)!.rampTo.mock.calls[0][1]);
    expect(builtAt(dippedQuiet.id)).toBeCloseTo(want, 12);
  });

  it('lifts a quiet robot in the cast by its point alone, the dip leaving its target where it was', async () => {
    // Loud layers through a band-pass that puts the voice under the floor. The three alike, so the rest, at the clear
    // level on the span's first bar, sit far under the singer and its singer lift is its floor lift.
    const LOUD_LAYERS_BANDED = { layers: [sine(2)], filterType: 'bandpass', filterFreq: 2500, filterQ: 8 };
    const quiet = ['q1', 'q2', 'q3'].map((id) => robot(id, LOUD_LAYERS_BANDED));
    expect(liftOf(quiet[0])).toBeGreaterThan(1.05);
    const { AudioEngine, tuneCastAt, tuneDipOf, buses, step } = await setUp(quiet);
    AudioEngine.setTuneAmount(100);
    const dip = tuneDipOf(tuneCastAt(0));
    const singer = quiet.find((r) => dip.exempt.has(r.id))!;
    step(1);
    const bus = buses.get(singer.id)!;
    expect(bus.rampTo).not.toHaveBeenCalled();
    expect(bus.setValueAtTime).toHaveBeenCalledTimes(1);
    expect(bus.setValueAtTime.mock.calls[0][0]).toBeCloseTo(robotBusGain(VOLUME) * liftOf(singer), 12);
  });

  it('writes nothing to a lifted robot under a station fade, and a cancelled fade ramps it to its Volume times its lift', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, buses, step, put, writes } = await setUp([quiet]);
    step(1);
    AudioEngine.scheduleStationFade('q', TIME + 0.1, 2);
    const bus = buses.get('q')!;
    const before = writes(bus);
    put('q', (r) => ({ ...r, audioAttributes: { ...r.audioAttributes, layers: [sine(0.06)] } }));
    step(2, TIME + 0.25);
    expect(writes(bus)).toBe(before);
    AudioEngine.cancelStationFade('q', TIME + 0.5);
    const [target, , from] = bus.rampTo.mock.calls.at(-1)!;
    expect(target).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
    expect(from).toBe(TIME + 0.5);
  });

  it('takes no first lift for a robot under a station fade', async () => {
    const { AudioEngine, buses, step, writes } = await setUp([robot('b', BURIED)]);
    AudioEngine.scheduleStationFade('b', TIME - 1, 2);
    const bus = buses.get('b')!;
    const before = writes(bus);
    step(1);
    expect(writes(bus)).toBe(before);
    AudioEngine.cancelStationFade('b', TIME + 0.5);
    expect(bus.rampTo.mock.calls.at(-1)![0]).toBe(robotBusGain(VOLUME));
  });
});

// ========================================
// TASK 17: ?floor=off, THE WORLD AS IT WAS BEFORE TASK 9
// ========================================
describe('?floor=off: no floor lift and no singer lift, the dips kept (backlog 96 Task 17, spec Q5)', () => {
  /** Turns the switch the engine reads, on the fresh debugParams the engine is about to import. */
  async function floorOff(off: boolean) {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isFloorOff').mockReturnValue(off);
  }

  /** Five quiet robots, the dial at 100, and the first step of measure 0: its cast, the singer and a dipped robot. */
  async function quietFleetWithTune() {
    const quiet = ['q1', 'q2', 'q3', 'q4', 'q5'].map((id) => robot(id, QUIET));
    const set = await setUp(quiet);
    set.AudioEngine.setTuneAmount(100);
    const cast = set.tuneCastAt(0);
    const dip = set.tuneDipOf(cast);
    const singing = set.singingIdsOf(cast);
    // Preconditions: a cast with a robot singing, and a robot outside it.
    expect(singing.size).toBeGreaterThan(0);
    const singerId = [...singing][0];
    const dipped = quiet.find((r) => !dip.exempt.has(r.id))!;
    expect(dipped).toBeDefined();
    return { ...set, quiet, dip, singerId, dippedId: dipped.id };
  }

  it('keeps a quiet robot and a quiet singer at their Volume times the measure dip, and calls no estimate', async () => {
    await floorOff(true);
    const { buses, step, builtAt, dip, singerId, dippedId, quiet } = await quietFleetWithTune();
    // Precondition: with the floor on, both would be lifted.
    expect(liftOf(quiet[0])).toBeGreaterThan(1.05);
    const voiceLevel = await import('./voiceLevel');
    const own = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    const sung = vi.spyOn(voiceLevel, 'sungVoiceLevel');
    step(1);
    expect(own).not.toHaveBeenCalled();
    expect(sung).not.toHaveBeenCalled();
    expect(buses.get(singerId)!.setValueAtTime).not.toHaveBeenCalled();
    expect(buses.get(singerId)!.rampTo).not.toHaveBeenCalled();
    expect(builtAt(singerId)).toBe(robotBusGain(VOLUME));
    expect(buses.get(dippedId)!.rampTo.mock.calls[0][0]).toBe(robotBusGain(VOLUME) * dip.gain);
    expect(builtAt(dippedId)).toBe(robotBusGain(VOLUME) * dip.gain);
  });

  it('lifts the same fleet with the switch on: the singer over its Volume, the dipped robot by its floor lift', async () => {
    await floorOff(false);
    const { step, builtAt, dip, singerId, dippedId, quiet } = await quietFleetWithTune();
    step(1);
    expect(builtAt(singerId)).toBeGreaterThan(robotBusGain(VOLUME) * 1.05);
    expect(builtAt(dippedId)).toBeCloseTo(robotBusGain(VOLUME) * dip.gain * liftOf(quiet[0]), 12);
  });

  it('keeps a buried robot at its Volume through an edit, and one under a Highlight of another at the Highlight dip', async () => {
    await floorOff(true);
    const { AudioEngine, buses, step, put, builtAt, writes } = await setUp([robot('b', BURIED), robot('q', QUIET)]);
    const bus = buses.get('b')!;
    step(1);
    expect(writes(bus)).toBe(0);
    const voiceLevel = await import('./voiceLevel');
    const own = vi.spyOn(voiceLevel, 'ownVoiceLevel');
    put('b', (r) => ({ ...r, audioAttributes: { ...r.audioAttributes, filterFreq: 300 } }));
    step(2, TIME + 0.25);
    expect(own).not.toHaveBeenCalled();
    expect(writes(bus)).toBe(0);
    AudioEngine.setHighlightedRobots(['q']);
    expect(bus.rampTo).toHaveBeenCalledTimes(1);
    expect(bus.rampTo.mock.calls[0][0]).toBe(robotBusGain(VOLUME) * HIGHLIGHT_DIP_GAIN);
    // A voice rebuilt after it is built there, and the highlighted robot at its Volume.
    expect(builtAt('b')).toBe(robotBusGain(VOLUME) * HIGHLIGHT_DIP_GAIN);
    expect(builtAt('q')).toBe(robotBusGain(VOLUME));
  });
});

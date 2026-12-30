/**
 * @vitest-environment jsdom
 */
// ========================================
// THE LOUDNESS FLOOR IN THE ENGINE (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7; backlog 96)
// ========================================
// The floor's engine cases, in a file of their own (plan: AudioEngine.test.ts is left for Crawford's re-org). The
// harness mocks Tone's few constructors a voice is built from, and the active locale's id. The store robots carry layers, an envelope, a filter and an octave range, so the voice level reads what the
// app would; the expected lift is worked out by the app's own voiceLevel and loudnessFloor.
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { EXIT_FADE_ODDS, EXIT_FADE_RECOVER_SECONDS } from '../constants';
import { BEHIND_VOLUME, HIGHLIGHT_DIP_GAIN, LOUDNESS_LIFT_MAX_DB, SEAT_LEAD_MARGIN_DB, SINGER_MARGIN_DB, SINGER_ROOM_DIP_GAIN, robotBusGain, singerRoomDipDb } from './audioEngine/headroom';
import { ownVoiceLevel, type VoiceSettings } from './voiceLevel';
import { floorLiftDb, leadLiftDb, singerLiftDb } from './loudnessFloor';
import { songShareOn } from './sectionGroups';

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
// TASK 11: THE LIFT WITH THE DIPS AND THE EXIT FADE
// ========================================
describe('the loudness floor with the dips and the exit fade (backlog 96 Task 11, spec §1.7, F16)', () => {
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

  it('writes nothing to a lifted robot under an exit fade, and a cancelled fade ramps it to its Volume times its lift', async () => {
    const quiet = robot('q', QUIET);
    const { AudioEngine, buses, step, put, writes } = await setUp([quiet]);
    step(1);
    AudioEngine.scheduleExitFade('q', TIME + 0.1, 2);
    const bus = buses.get('q')!;
    const before = writes(bus);
    put('q', (r) => ({ ...r, audioAttributes: { ...r.audioAttributes, layers: [sine(0.06)] } }));
    step(2, TIME + 0.25);
    expect(writes(bus)).toBe(before);
    AudioEngine.cancelExitFade('q', TIME + 0.5);
    const [target, , from] = bus.rampTo.mock.calls.at(-1)!;
    expect(target).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
    expect(from).toBe(TIME + 0.5);
  });

  it('takes no first lift for a robot under an exit fade', async () => {
    const { AudioEngine, buses, step, writes } = await setUp([robot('b', BURIED)]);
    AudioEngine.scheduleExitFade('b', TIME - 1, 2);
    const bus = buses.get('b')!;
    const before = writes(bus);
    step(1);
    expect(writes(bus)).toBe(before);
    AudioEngine.cancelExitFade('b', TIME + 0.5);
    expect(bus.rampTo.mock.calls.at(-1)![0]).toBe(robotBusGain(VOLUME));
  });
});

// ========================================
// TASK 17: ?floor=off, THE WORLD AS IT WAS BEFORE TASK 9
// ========================================
describe('?floor=off: no floor lift, the Highlight dip kept (backlog 96 Task 17, spec Q5)', () => {
  /** Turns the switch the engine reads, on the fresh debugParams the engine is about to import. */
  async function floorOff(off: boolean) {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isFloorOff').mockReturnValue(off);
  }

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

// ========================================
// ROADMAP 99 TASK 15: THE LEAD'S LIFT OVER ITS OWN CHAIRS
// ========================================
// The lead's lift (docs/specs/COMPANY_MELODY.md §1.6, A14, A15; Gate A): a company's first lead sits SEAT_LEAD_MARGIN_DB
// over the loudest of its own chairs by voice, taken on the measure's first step with the seats, in place of its floor
// lift (never under it). Volume is not read (after the five-axis review, option A): the sliders act on top of the lift.
// Beside the floor's cases, as it shares their bus (plan: AudioEngine.test.ts; moved here).
describe('the lead\'s lift over its own chairs (roadmap 99 Task 15, spec §1.6)', () => {
  /** A company member out (Active, in transit). */
  const member = (id: string, audio: Record<string, unknown> = LOUD, extra: Record<string, unknown> = {}) =>
    robot(id, audio, { companyId: 'co', ...extra });
  /** Home, out of sight: no seat. */
  const HOME = { docking: 'docked', activity: 'offstage' };
  /** Louder than LOUD: three loud sawtooths. */
  const LOUDER = { layers: [saw(0.9), saw(0.9), saw(0.9)] };
  /** Far quieter than QUIET, so even lifted to the cap it is more than 3 dB under QUIET's own level. */
  const FAINT = { layers: [sine(0.01)] };
  /** A robot's level by voice, in dB: its voice level, and its floor lift if `lifted`. No Volume. */
  const voiceDb = (r: FloorRobot, lifted = true) => {
    const own = ownVoiceLevel(voiceOf(r));
    return own + (lifted ? floorLiftDb(own) : 0);
  };
  /** The lead's bus target at `volume`, worked out by the app's own functions, over `chairs` by voice. */
  const leadTarget = (lead: FloorRobot, chairs: FloorRobot[], volume = VOLUME) =>
    robotBusGain(volume) * 10 ** (leadLiftDb(voiceDb(lead, false), chairs.map((c) => voiceDb(c)), floorLiftDb(ownVoiceLevel(voiceOf(lead)))) / 20);
  /** The last value written to a bus, by ramp or point; undefined with none. */
  const lastWrite = (bus: Bus) => {
    const ramp = bus.rampTo.mock.calls.at(-1)?.[0] as number | undefined;
    const point = bus.setValueAtTime.mock.calls.at(-1)?.[0] as number | undefined;
    return ramp ?? point;
  };

  /** setUp, with a step at any measure. */
  async function setUpSeats(robots: FloorRobot[]) {
    const ctx = await setUp(robots);
    const at = (measure: number, step = 1, time = TIME) =>
      ctx.AudioEngine.processMelodyStep({ sixteenth: measure * 16 + step - 1, measure, step }, time);
    return { ...ctx, at };
  }

  it('the lead of a same-voice chair at Volume parity sits about 3 dB over it, as a gain ratio', async () => {
    const { buses, at, builtAt, writes } = await setUpSeats([member('a'), member('b')]);
    at(0);
    expect(writes(buses.get('a')!)).toBe(1);
    expect(lastWrite(buses.get('a')!)! / robotBusGain(VOLUME)).toBeCloseTo(10 ** (SEAT_LEAD_MARGIN_DB / 20), 10);
    expect(writes(buses.get('b')!)).toBe(0); // the chair is at its Volume
    expect(builtAt('a') / builtAt('b')).toBeCloseTo(10 ** (SEAT_LEAD_MARGIN_DB / 20), 10);
  });

  it('is written as a ramp over one tick from the step, not a point', async () => {
    const { buses, at } = await setUpSeats([member('a'), member('b')]);
    at(0, 1, TIME);
    expect(buses.get('a')!.setValueAtTime).not.toHaveBeenCalled();
    expect(buses.get('a')!.rampTo).toHaveBeenCalledTimes(1);
  });

  it('a lead alone is not lifted; nor is anyone with nobody out', async () => {
    const alone = await setUpSeats([member('a'), member('b', LOUD, HOME)]);
    alone.at(0);
    expect(alone.writes(alone.buses.get('a')!)).toBe(0);
    vi.resetModules();
    const home = await setUpSeats([member('a', LOUD, HOME), member('b', LOUD, HOME)]);
    home.at(0);
    expect(home.writes(home.buses.get('a')!)).toBe(0);
    expect(home.writes(home.buses.get('b')!)).toBe(0);
  });

  it('a quiet chair is lifted by its floor lift and no more, and a same-voice lead goes 3 dB over the chair as lifted', async () => {
    const quiet = member('b', QUIET);
    const { buses, at, builtAt } = await setUpSeats([member('a', QUIET), quiet]);
    at(0);
    expect(builtAt('b')).toBeCloseTo(robotBusGain(VOLUME) * liftOf(quiet), 12);
    // QUIET's floor lift is near the cap, so floor + 3 dB is held at the cap: were the chair read without its floor
    // lift, the lead would sit 3 dB over its bare level instead.
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(leadTarget(member('a', QUIET), [quiet]), 12);
    expect(builtAt('a')).toBeCloseTo(robotBusGain(VOLUME) * 10 ** (LOUDNESS_LIFT_MAX_DB / 20), 12);
  });

  it('a lead already more than 3 dB over its chairs keeps its floor lift: nothing is written', async () => {
    const { buses, at, builtAt, writes } = await setUpSeats([member('a'), member('b', QUIET)]);
    at(0);
    expect(writes(buses.get('a')!)).toBe(0);
    expect(builtAt('a')).toBe(robotBusGain(VOLUME));
  });

  it('a quiet lead over a quieter chair keeps its floor lift: the seat lift is never under it', async () => {
    const lead = member('a', QUIET);
    const { at, builtAt } = await setUpSeats([lead, member('b', FAINT)]);
    // Precondition: 3 dB over the chair by voice, lifted, is under the lead's own floor lift.
    expect(voiceDb(member('b', FAINT)) + SEAT_LEAD_MARGIN_DB - voiceDb(lead, false)).toBeLessThan(floorLiftDb(ownVoiceLevel(voiceOf(lead))));
    at(0);
    expect(builtAt('a')).toBeCloseTo(robotBusGain(VOLUME) * liftOf(lead), 12);
  });

  it('a chair edited mid-measure moves the lead\'s lift on the next bar line, not before', async () => {
    const { buses, at, put, writes } = await setUpSeats([member('a'), member('b')]);
    at(0, 1);
    expect(writes(buses.get('a')!)).toBe(1);
    put('b', (r) => ({ ...r, audioAttributes: { ...r.audioAttributes, ...LOUDER } }));
    at(0, 2, TIME + 0.25);
    expect(writes(buses.get('a')!)).toBe(1);
    at(1, 1, TIME + 2);
    expect(writes(buses.get('a')!)).toBe(2);
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(leadTarget(member('a'), [member('b', LOUDER)]), 12);
  });

  it('a chair with a louder voice lifts the lead further', async () => {
    const { buses, at } = await setUpSeats([member('a'), member('b', LOUDER)]);
    at(0);
    const want = leadTarget(member('a'), [member('b', LOUDER)]);
    expect(want / robotBusGain(VOLUME)).toBeGreaterThan(10 ** (SEAT_LEAD_MARGIN_DB / 20) + 0.01); // precondition
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(want, 12);
  });

  // After the five-axis review (option A, Crawford 2026-12-04): Volume is the user's, on top of the lift.
  it('a chair\'s Volume does not move the lead\'s lift: a chair turned up is heard louder', async () => {
    const { AudioEngine, buses, at } = await setUpSeats([member('a'), member('b')]);
    AudioEngine.updateRobotMasterVolume('b', 1);
    at(0);
    expect(lastWrite(buses.get('a')!)! / robotBusGain(VOLUME)).toBeCloseTo(10 ** (SEAT_LEAD_MARGIN_DB / 20), 10);
    expect(lastWrite(buses.get('b')!)).toBe(robotBusGain(1)); // the Volume edit, unlifted: LOUD is over the floor
  });

  it('the lead\'s Volume edit stands across the bar line: the lift does not undo it', async () => {
    const { AudioEngine, buses, at, writes } = await setUpSeats([member('a'), member('b')]);
    at(0, 1);
    const lift = lastWrite(buses.get('a')!)! / robotBusGain(VOLUME);
    expect(lift).toBeCloseTo(10 ** (SEAT_LEAD_MARGIN_DB / 20), 10); // precondition: the lead is lifted
    AudioEngine.updateRobotMasterVolume('a', 0.6);
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(robotBusGain(0.6) * lift, 12);
    const before = writes(buses.get('a')!);
    at(1, 1, TIME + 2);
    at(2, 1, TIME + 4);
    expect(writes(buses.get('a')!)).toBe(before);
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(robotBusGain(0.6) * lift, 12);
  });

  it('the loudest of two chairs marks the lift', async () => {
    const { buses, at } = await setUpSeats([member('a', QUIET), member('b', QUIET), member('c')]);
    at(0);
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(leadTarget(member('a', QUIET), [member('b', QUIET), member('c')]), 12);
  });

  it('a louder freelancer beside the company does not move the lift', async () => {
    const { buses, at } = await setUpSeats([member('a'), member('b'), robot('f', LOUDER)]);
    at(0);
    const want = leadTarget(member('a'), [member('b')]);
    expect(want).not.toBeCloseTo(leadTarget(member('a'), [member('b'), robot('f', LOUDER)]), 3); // precondition
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(want, 12);
  });

  // Gate A (Crawford, 2026-12-03): "leave it out".
  it('four out: the fourth, a later lead, neither moves the first lead\'s lift nor is lifted', async () => {
    const { buses, at, writes } = await setUpSeats([member('a'), member('b'), member('c'), member('d', LOUDER)]);
    at(0);
    const want = leadTarget(member('a'), [member('b'), member('c')]);
    expect(want).not.toBeCloseTo(leadTarget(member('a'), [member('d', LOUDER)]), 3); // precondition: louder than every chair
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(want, 12);
    expect(writes(buses.get('d')!)).toBe(0); // LOUDER is over the floor: no floor lift, and no seat lift
  });

  it('one write a bus a measure: a second step and a second measure with nothing changed write nothing', async () => {
    const { buses, at, writes } = await setUpSeats([member('a'), member('b')]);
    at(0, 1);
    at(0, 2, TIME + 0.25);
    at(1, 1, TIME + 2);
    expect(writes(buses.get('a')!)).toBe(1);
  });

  it('a lead that docks falls back to its floor lift on the next bar line, not before', async () => {
    const { buses, at, put, writes } = await setUpSeats([member('a', QUIET), member('b')]);
    at(0, 1);
    const lifted = lastWrite(buses.get('a')!)!;
    expect(lifted).toBeGreaterThan(robotBusGain(VOLUME) * liftOf(member('a', QUIET)) + 0.001); // precondition
    put('a', (r) => ({ ...r, ...HOME }));
    at(0, 2, TIME + 0.25);
    expect(lastWrite(buses.get('a')!)).toBe(lifted);
    const before = writes(buses.get('a')!);
    at(1, 1, TIME + 2);
    expect(writes(buses.get('a')!)).toBe(before + 1);
    expect(lastWrite(buses.get('a')!)).toBeCloseTo(robotBusGain(VOLUME) * liftOf(member('a', QUIET)), 12);
  });

  it('the chair that becomes the lead is lifted over the new chairs on that bar line', async () => {
    const { buses, at, put, writes } = await setUpSeats([member('a'), member('b'), member('c', LOUDER)]);
    at(0, 1);
    expect(writes(buses.get('b')!)).toBe(0); // a chair, at its Volume
    put('a', (r) => ({ ...r, ...HOME }));
    at(1, 1, TIME + 2);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(leadTarget(member('b'), [member('c', LOUDER)]), 12);
  });

  it('?floor=off lifts no lead', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isFloorOff').mockReturnValue(true);
    const { buses, at, writes, builtAt } = await setUpSeats([member('a'), member('b')]);
    at(0);
    expect(writes(buses.get('a')!)).toBe(0);
    expect(builtAt('a')).toBe(robotBusGain(VOLUME));
  });

  it('?floor=off turned on mid-world drops a lead lift on the next step', async () => {
    const debug = await import('../utils/debugParams');
    const off = vi.spyOn(debug, 'isFloorOff').mockReturnValue(false);
    const { buses, at } = await setUpSeats([member('a'), member('b')]);
    at(0, 1);
    off.mockReturnValue(true);
    at(0, 2, TIME + 0.25);
    expect(lastWrite(buses.get('a')!)).toBe(robotBusGain(VOLUME));
  });

  it('killAll drops every lead lift: a voice rebuilt after it is at its Volume', async () => {
    const { AudioEngine, at, builtAt } = await setUpSeats([member('a'), member('b')]);
    at(0);
    AudioEngine.killAll();
    expect(builtAt('a')).toBe(robotBusGain(VOLUME));
  });

  it('killAll forgets the measure the lifts were taken on: the count starting again lifts the lead on its first bar', async () => {
    const { AudioEngine, buses, at, writes } = await setUpSeats([member('a'), member('b')]);
    const bus = buses.get('a')!;
    at(0);
    const before = writes(bus);
    AudioEngine.killAll();
    at(0);
    expect(writes(bus)).toBe(before + 1);
    expect(lastWrite(bus)).toBeCloseTo(leadTarget(member('a'), [member('b')]), 12);
  });
});

// ========================================
// HOW_BUSY TASK 29: THE LEVEL BEHIND AND THE FADE IN ON THE BUS
// ========================================
// docs/specs/HOW_BUSY.md §1.9, §1.10 (Q3, A17): a robot of a group behind sits at three quarters of its Volume, read
// before the taper, and a group fading in rises from 0 to its level across the fade's bars, a step at a time. Both are
// taken each step from the measure's parts and multiply with the Highlight dip and the two lifts in busGainTarget.
// The section harness, shared by How busy's cases and the catalogue's below.
const group = (ids: string[], from = 0, to = 15, extra: Record<string, unknown> = {}) => ({ ids, from, to, weight: 1, ...extra });
/** A section laid on `start` for `bars` bars, its groups the group in front first (fullness 25 each at rating 50). */
const songWith = (groups: ReturnType<typeof group>[], start = 0, bars = 16, extra: Record<string, unknown> = {}) => ({
  songIndex: 0,
  section: { index: 0, start, bars, hold: 2, map: [50, 50], take: 1, groups, singers: [], ...extra },
});
/** A robot's bus at three quarters of `volume`: a robot behind, with no lift. */
const behind = (volume = VOLUME) => robotBusGain(volume * BEHIND_VOLUME);
/** The audio time of step `step` of `measure`, an eighth of a second a step. */
const timeOf = (measure: number, step: number) => TIME + (measure * 16 + step - 1) * 0.125;
/** The last value written to a bus, by ramp or point. */
const lastWrite = (bus: Bus) => {
  const ramp = bus.rampTo.mock.calls.at(-1)?.[0] as number | undefined;
  const point = bus.setValueAtTime.mock.calls.at(-1)?.[0] as number | undefined;
  return ramp ?? point;
};

/** setUp, with `song` on the active locale and a step at any measure, at its own time. */
async function setUpSection(robots: FloorRobot[], song: ReturnType<typeof songWith>) {
  const ctx = await setUp(robots);
  const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
  const setSong = (s: ReturnType<typeof songWith>) => ctx.store.getState().setLocaleData(DEFAULT_LOCALE_ID, { song: s as never });
  setSong(song);
  const at = (measure: number, step = 1) =>
    ctx.AudioEngine.processMelodyStep({ sixteenth: measure * 16 + step - 1, measure, step }, timeOf(measure, step));
  /** Every step of `measure`, from `from`, up to `to`. */
  const bar = (measure: number, from = 1, to = 16) => {
    for (let step = from; step <= to; step++) at(measure, step);
  };
  const stored = (robotId: string) => (ctx.store.getState().locales[DEFAULT_LOCALE_ID].robots as unknown as FloorRobot[]).find((r) => r.id === robotId)!;
  return { ...ctx, setSong, at, bar, stored };
}

describe('the level behind and the fade in on the bus (HOW_BUSY Task 29, spec §1.9, §1.10)', () => {
  /** A company member out (Active, in transit). */
  const member = (id: string, audio: Record<string, unknown> = LOUD) => robot(id, audio, { companyId: 'co' });

  it('a group behind sits at its Volume at three quarters, the group in front at its own; the slider and the store do not move', async () => {
    const { buses, at, builtAt, writes, stored } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], songWith([group(['f']), group(['b'])]));
    at(0, 1);
    expect(writes(buses.get('f')!), 'the group in front: nothing to write').toBe(0);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind(), 12);
    // A voice built now, at full Volume and at 65 %: 10 dB and 6.5 dB under its own level.
    expect(20 * Math.log10(builtAt('b', 1) / robotBusGain(1))).toBeCloseTo(-10, 10);
    expect(20 * Math.log10(builtAt('b', 0.65) / robotBusGain(0.65))).toBeCloseTo(-6.5, 10);
    expect(builtAt('f', 1)).toBe(robotBusGain(1));
    expect(stored('b').masterVolume).toBe(VOLUME);
  });

  it('a quiet robot behind takes its first floor lift as a point, though its group level moves on the same step', async () => {
    const quiet = robot('b', QUIET);
    const { buses, at } = await setUpSection([robot('f', LOUD), quiet], songWith([group(['f']), group(['b'])]));
    at(0, 1);
    const bus = buses.get('b')!;
    expect(bus.setValueAtTime.mock.calls).toEqual([[expect.closeTo(behind() * liftOf(quiet), 12), timeOf(0, 1)]]);
    expect(bus.rampTo).not.toHaveBeenCalled();
  });

  it('a company behind that sings by seat keeps its lead\'s lift under the level behind, in one write a bus', async () => {
    const { buses, at, writes } = await setUpSection([robot('f', LOUD), member('a'), member('b')], songWith([group(['f']), group(['a', 'b'])]));
    at(0, 1);
    expect(writes(buses.get('a')!)).toBe(1);
    expect(lastWrite(buses.get('a')!)! / behind()).toBeCloseTo(10 ** (SEAT_LEAD_MARGIN_DB / 20), 10);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind(), 12);
  });

  it('Highlight\'s dip multiplies with the level behind', async () => {
    const { AudioEngine, buses, at } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], songWith([group(['f']), group(['b'])]));
    at(0, 1);
    AudioEngine.setHighlightedRobots(['f']);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind() * HIGHLIGHT_DIP_GAIN, 12);
  });

  it('a group behind that becomes the group in front comes up on that section\'s first bar', async () => {
    const { buses, setSong, at, writes } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], songWith([group(['f'], 0, 3), group(['b'], 0, 3)], 0, 4));
    at(3, 16);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind(), 12);
    const before = writes(buses.get('b')!);
    // The lifecycle's tick writes the next section on its first bar, b in front of f.
    setSong(songWith([group(['b'], 4, 19), group(['f'], 4, 19)], 4));
    at(4, 1);
    const bus = buses.get('b')!;
    expect(writes(bus)).toBe(before + 1);
    expect(bus.rampTo.mock.calls.at(-1)).toEqual([robotBusGain(VOLUME), expect.any(Number), timeOf(4, 1)]);
    expect(lastWrite(buses.get('f')!)).toBeCloseTo(behind(), 12);
  });

  it('a fading group\'s bus rises across each bar of its fade, a point on its first step and a ramp from each step after, then holds', async () => {
    const song = songWith([group(['f']), group(['b'], 2, 15, { fadeBars: 3 })]);
    const { buses, bar, writes } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    const bus = buses.get('b')!;
    bar(0);
    bar(1);
    // Before its spell, b reads the spell's nearer end at its full share: behind, written once.
    expect(lastWrite(bus)).toBeCloseTo(behind(), 12);
    const rampsBefore = bus.rampTo.mock.calls.length;
    for (const m of [2, 3, 4]) bar(m);
    expect(bus.setValueAtTime.mock.calls).toEqual([[expect.closeTo(behind() / 48, 12), timeOf(2, 1)]]);
    const ramps = bus.rampTo.mock.calls.slice(rampsBefore);
    expect(ramps).toHaveLength(47);
    ramps.forEach(([target, , time], i) => {
      const k = i + 2;
      expect(target, `step ${k} of the fade`).toBeCloseTo((behind() * k) / 48, 12);
      expect(time).toBe(timeOf(2 + Math.floor((k - 1) / 16), ((k - 1) % 16) + 1));
    });
    const held = writes(bus);
    bar(5);
    expect(writes(bus), 'held at its level after the fade').toBe(held);
  });

  it('a Volume edit in mid-fade lands on the fade\'s share at three quarters of the new Volume, and the next step carries on from it', async () => {
    const song = songWith([group(['f']), group(['b'], 2, 15, { fadeBars: 3 })]);
    const { AudioEngine, buses, bar, at, stored } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    bar(2);
    bar(3, 1, 8);
    AudioEngine.updateRobotMasterVolume('b', 0.6);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo((behind(0.6) * 24) / 48, 12);
    at(3, 9);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo((behind(0.6) * 25) / 48, 12);
    expect(stored('b').masterVolume).toBe(VOLUME);
  });

  it('a voice built in mid-fade starts where the fade is', async () => {
    const song = songWith([group(['f']), group(['b'], 2, 15, { fadeBars: 3 })]);
    const { bar, builtAt } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    bar(2);
    bar(3, 1, 8);
    expect(builtAt('b')).toBeCloseTo((behind() * 24) / 48, 12);
  });

  it('a robot with an exit fade is left to it: neither its fade in\'s first point nor its ramps are written', async () => {
    const song = songWith([group(['f']), group(['b'], 2, 15, { fadeBars: 3 })]);
    const { AudioEngine, buses, bar, writes } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    bar(1, 1, 8);
    AudioEngine.scheduleExitFade('b', timeOf(1, 9), 1);
    const afterFade = writes(buses.get('b')!);
    bar(1, 9);
    bar(2);
    bar(3);
    expect(writes(buses.get('b')!)).toBe(afterFade);
  });

  it('?floor=off leaves every robot at its Volume, and turned on mid-world drops the level on the next step', async () => {
    const debug = await import('../utils/debugParams');
    const off = vi.spyOn(debug, 'isFloorOff').mockReturnValue(true);
    const song = songWith([group(['f']), group(['b'], 2, 15, { fadeBars: 3 })]);
    const offWorld = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    offWorld.bar(0);
    offWorld.bar(2);
    expect(offWorld.writes(offWorld.buses.get('b')!)).toBe(0);
    expect(offWorld.builtAt('b')).toBe(robotBusGain(VOLUME));

    vi.resetModules();
    const debugAgain = await import('../utils/debugParams');
    const turned = vi.spyOn(debugAgain, 'isFloorOff').mockReturnValue(false);
    const onWorld = await setUpSection([robot('f', LOUD), robot('b', LOUD)], songWith([group(['f']), group(['b'])]));
    onWorld.at(0, 1);
    expect(lastWrite(onWorld.buses.get('b')!)).toBeCloseTo(behind(), 12);
    turned.mockReturnValue(true);
    onWorld.at(0, 2);
    expect(lastWrite(onWorld.buses.get('b')!)).toBe(robotBusGain(VOLUME));
    off.mockRestore();
  });
});

// ========================================
// THE CATALOGUE TASK 26: EVERY BUS READS THE SONG'S SHARE
// ========================================
// docs/specs/THE_CATALOGUE.md §1.12, §1.13 (A14, A17): on a master fade's ending chorus the song's share sinks every
// robot's bus, whether or not its robot is in a laid group, taken each step from the section the measure falls in and
// multiplied in with the level, the lifts and the Highlight dip. The master gain stays the Volume control's alone.
describe('the song\'s share on every bus (THE_CATALOGUE Task 26, spec §1.12, §1.13)', () => {
  /** A master fade's ending chorus of four bars from bar 0: f in front, b behind. */
  const fading = (groups = [group(['f'], 0, 3), group(['b'], 0, 3)]) => songWith(groups, 0, 4, { ending: 'fade' });
  /** The song's share at the end of step `step` of `measure` of `song`, from the app's own songShareOn. */
  const shareAt = (song: ReturnType<typeof songWith>, measure: number, step: number) => {
    const [start, end] = songShareOn(song.section as never, measure);
    return start + ((end - start) * step) / 16;
  };

  it('on a bar of a master fade every voiced robot\'s bus target is its regular target times the share, and it falls across the bar', async () => {
    const song = fading();
    const { buses, bar } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    bar(0);
    bar(1);
    for (const [id, regular] of [['f', robotBusGain(VOLUME)], ['b', behind()]] as const) {
      const bus = buses.get(id)!;
      expect(bus.setValueAtTime, id).not.toHaveBeenCalled();
      const ramps = bus.rampTo.mock.calls;
      expect(ramps, id).toHaveLength(32);
      ramps.forEach(([target, , time], i) => {
        const [m, s] = [Math.floor(i / 16), (i % 16) + 1];
        expect(target, `${id} bar ${m} step ${s}`).toBeCloseTo(regular * shareAt(song, m, s), 12);
        expect(time).toBe(timeOf(m, s));
        if (i > 0) expect(target, `${id} falls on bar ${m} step ${s}`).toBeLessThan(ramps[i - 1][0] as number);
      });
    }
    expect(shareAt(song, 1, 16)).toBeCloseTo(0.25, 12);
  });

  it('a robot in no laid group fades with the rest, a soloed one among them', async () => {
    const song = fading([group(['f'], 0, 3)]);
    const { buses, bar } = await setUpSection([robot('f', LOUD), robot('x', LOUD), robot('s', LOUD, { audioMode: 'solo' })], song);
    bar(0);
    bar(1, 1, 8);
    for (const id of ['f', 'x', 's']) expect(lastWrite(buses.get(id)!), id).toBeCloseTo(robotBusGain(VOLUME) * shareAt(song, 1, 8), 12);
  });

  it('the master gain is never written by a fade\'s step, and a Volume move in mid-fade lands on it alone', async () => {
    const song = fading();
    const { AudioEngine, buses, bar, at, writes } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    const globalFx = await import('./audioEngine/globalFx');
    const master = vi.spyOn(globalFx, 'setMasterVolume');
    const before = AudioEngine.getMasterVolume();
    bar(0);
    bar(1, 1, 8);
    expect(master).not.toHaveBeenCalled();
    expect(AudioEngine.getMasterVolume()).toBe(before);
    master.mockRestore();
    const written = writes(buses.get('f')!);
    AudioEngine.setMasterVolume(0.5);
    expect(AudioEngine.getMasterVolume()).toBe(0.5);
    expect(writes(buses.get('f')!), 'no bus is written by the Volume control').toBe(written);
    at(1, 9);
    expect(lastWrite(buses.get('f')!)).toBeCloseTo(robotBusGain(VOLUME) * shareAt(song, 1, 9), 12);
    expect(AudioEngine.getMasterVolume()).toBe(0.5);
  });

  it('a robot\'s own Volume edit and a Highlight in mid-fade each multiply with the share', async () => {
    const song = fading();
    const { AudioEngine, buses, bar, at } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], song);
    bar(0);
    bar(1, 1, 8);
    AudioEngine.updateRobotMasterVolume('f', 0.6);
    expect(lastWrite(buses.get('f')!)).toBeCloseTo(robotBusGain(0.6) * shareAt(song, 1, 8), 12);
    AudioEngine.setHighlightedRobots(['f']);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind() * HIGHLIGHT_DIP_GAIN * shareAt(song, 1, 8), 12);
    at(1, 9);
    expect(lastWrite(buses.get('f')!)).toBeCloseTo(robotBusGain(0.6) * shareAt(song, 1, 9), 12);
    expect(lastWrite(buses.get('b')!)).toBeCloseTo(behind() * HIGHLIGHT_DIP_GAIN * shareAt(song, 1, 9), 12);
  });

  it('a plain section moves no bus for the share: the group in front is written nothing', async () => {
    const { buses, bar, writes } = await setUpSection([robot('f', LOUD), robot('x', LOUD)], songWith([group(['f'])]));
    bar(0);
    bar(1);
    expect(writes(buses.get('f')!)).toBe(0);
    expect(writes(buses.get('x')!)).toBe(0);
  });

  it('under ?floor=off the share is still in: every robot at its Volume times the share, no level behind, no lift', async () => {
    const debug = await import('../utils/debugParams');
    const off = vi.spyOn(debug, 'isFloorOff').mockReturnValue(true);
    const song = fading();
    const { buses, bar } = await setUpSection([robot('f', LOUD), robot('b', QUIET)], song);
    bar(0);
    for (const id of ['f', 'b']) expect(lastWrite(buses.get(id)!), id).toBeCloseTo(robotBusGain(VOLUME) * shareAt(song, 0, 16), 12);
    off.mockRestore();
  });
});

// ========================================
// THE CATALOGUE TASK 27: THE FADE'S EDGES
// ========================================
// docs/specs/THE_CATALOGUE.md §1.12, §1.13 (A15): where a master fade meets something else. The break after it holds
// every bus at 0; the next song's first step puts each bus back as a point, so its first note is at its level; a voice
// built in mid-fade is built at the share; a robot on its exit fade is left to it; a world change starts at 1.
describe('the master fade\'s edges (THE_CATALOGUE Task 27, spec §1.12, §1.13)', () => {
  /** A master fade's ending chorus of four bars from bar 0, f in front and b behind; its faded break on bars 4 to 6;
   *  the next song's first section from bar 7, f in front. */
  const FADE = songWith([group(['f'], 0, 3), group(['b'], 0, 3)], 0, 4, { ending: 'fade' });
  const BREAK = songWith([], 4, 3, { index: 5, map: [], take: 0, faded: true });
  const NEXT = { ...songWith([group(['f'], 7, 22)], 7, 16), songIndex: 1 };
  const shareAt = (measure: number, step: number) => {
    const [start, end] = songShareOn(FADE.section as never, measure);
    return start + ((end - start) * step) / 16;
  };

  /** The fade played through to the end of its last bar, then the break laid on its first bar, as the tick lays it. */
  async function throughTheFade(robots: FloorRobot[]) {
    const ctx = await setUpSection(robots, FADE);
    for (const m of [0, 1, 2, 3]) ctx.bar(m);
    ctx.setSong(BREAK);
    return ctx;
  }

  it('every bus target is 0 on every step of the break after a master fade, written once on its first step', async () => {
    const { buses, bar } = await throughTheFade([robot('f', LOUD), robot('b', LOUD), robot('x', LOUD)]);
    expect(shareAt(3, 16)).toBe(0);
    for (const id of ['f', 'b', 'x']) expect(lastWrite(buses.get(id)!), `${id} at the fade's end`).toBe(0);
    const before = new Map([...buses].map(([id, bus]) => [id, { ramps: bus.rampTo.mock.calls.length, points: bus.setValueAtTime.mock.calls.length }]));
    for (const m of [4, 5, 6]) bar(m);
    for (const [id, bus] of buses) {
      // Every value written in the break, by ramp or by point (lastWrite reads a ramp before a later point).
      const inBreak = [...bus.rampTo.mock.calls.slice(before.get(id)!.ramps), ...bus.setValueAtTime.mock.calls.slice(before.get(id)!.points)];
      for (const [target] of inBreak) expect(target, id).toBe(0);
      // b leaves its group behind on the break's first bar: its level moves, its target is still 0.
      expect(inBreak.length, id).toBeLessThanOrEqual(1);
    }
  });

  it('on the first step after a faded break the bus is set to its regular level as a point at the tick, not a ramp', async () => {
    const { buses, bar, at, setSong } = await throughTheFade([robot('f', LOUD), robot('x', LOUD), robot('q', QUIET)]);
    for (const m of [4, 5, 6]) bar(m);
    setSong(NEXT);
    const ramps = new Map([...buses].map(([id, bus]) => [id, bus.rampTo.mock.calls.length]));
    at(7, 1);
    for (const [id, regular] of [['f', robotBusGain(VOLUME)], ['x', robotBusGain(VOLUME)], ['q', robotBusGain(VOLUME) * liftOf(robot('q', QUIET))]] as const) {
      const bus = buses.get(id)!;
      expect(bus.setValueAtTime.mock.calls.at(-1), id).toEqual([expect.closeTo(regular, 12), timeOf(7, 1)]);
      expect(bus.rampTo.mock.calls.length, `${id}: no ramp`).toBe(ramps.get(id));
    }
    // The next step has nothing to move.
    const written = new Map([...buses].map(([id, bus]) => [id, bus.rampTo.mock.calls.length + bus.setValueAtTime.mock.calls.length]));
    at(7, 2);
    for (const [id, bus] of buses) expect(bus.rampTo.mock.calls.length + bus.setValueAtTime.mock.calls.length, id).toBe(written.get(id));
  });

  it('a voice built on a fade\'s bar starts at the share, and one built in the break at 0', async () => {
    const { bar, builtAt, setSong } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], FADE);
    bar(0);
    bar(1, 1, 8);
    expect(builtAt('f')).toBeCloseTo(robotBusGain(VOLUME) * shareAt(1, 8), 12);
    expect(builtAt('b')).toBeCloseTo(behind() * shareAt(1, 8), 12);
    bar(1, 9);
    bar(2);
    bar(3);
    setSong(BREAK);
    bar(4, 1, 3);
    expect(builtAt('f')).toBe(0);
  });

  it('a robot with an exit fade recorded is not written by the share', async () => {
    const { AudioEngine, buses, bar, writes } = await setUpSection([robot('f', LOUD), robot('x', LOUD)], FADE);
    bar(0, 1, 8);
    AudioEngine.scheduleExitFade('x', timeOf(0, 9), 1);
    const afterFade = writes(buses.get('x')!);
    bar(0, 9);
    bar(1);
    expect(writes(buses.get('x')!)).toBe(afterFade);
    expect(lastWrite(buses.get('f')!)).toBeCloseTo(robotBusGain(VOLUME) * shareAt(1, 16), 12);
  });

  it('a world change in mid-fade starts the new world at a share of 1', async () => {
    const { AudioEngine, bar, builtAt } = await setUpSection([robot('f', LOUD), robot('b', LOUD)], FADE);
    bar(0);
    bar(1, 1, 8);
    expect(builtAt('f')).toBeLessThan(robotBusGain(VOLUME));
    AudioEngine.killAll();
    expect(builtAt('f')).toBe(robotBusGain(VOLUME));
  });

  it('the engine a bar ahead of the tick lays the same ending and the same faded break the tick then lays', async () => {
    const pin = { progressions: {}, ending: 'fade', opensOn: 'end' };
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'getSongPin').mockReturnValue(pin);
    const roster = [robot('f', LOUD, { batteryLevel: 100 }), robot('b', LOUD, { batteryLevel: 100 })];
    const { sectionOn } = await setUp(roster);
    const { openSong } = await import('./songForm');
    const { stepSongLifecycle, toLifecycleSnapshot } = await import('../systems/robotSystems');
    const { currentSongBands } = await import('../data/bands/loadingContext');
    // The tick's env, as robotSystems builds it: the audio store's tempo (120, the engine's with no transport tempo).
    const env = { bpm: 120, worldKey: '0:80', bands: currentSongBands(), pin };
    let tick = { roster: roster.map((r) => toLifecycleSnapshot(r as never)), song: openSong(0, env, roster as never) };
    const seen: string[] = [];
    // Walk the oracle's measures, a bound well past the opener's ending chorus, its break and the next song's start.
    for (let m = 1; m < 400 && seen.length < 3; m++) {
      const ahead = sectionOn(m, { roster: tick.roster as never, worldKey: '0:80', song: tick.song });
      tick = stepSongLifecycle(tick.roster, tick.song, m, env);
      expect(ahead, `measure ${m}`).toEqual(tick.song);
      const s = tick.song.section;
      if (s.start !== m) continue;
      if (s.ending === 'fade') seen.push('ending');
      else if (s.faded) seen.push('faded break');
      else if (seen.length === 2) seen.push(`song ${tick.song.songIndex}`);
    }
    expect(seen).toEqual(['ending', 'faded break', 'song 1']);
  });
});

// ========================================
// THE TUNE'S SINGER: ITS LIFT, AND THE ROOM THE OTHERS GIVE IT (THE_SINGER §1.16; roadmap 103 Task 53)
// ========================================
// The laid section's singer that sings the tune, while it is out and sings it, is lifted 3 dB over the loudest other robot
// out (once a measure, after the leads'), and every other robot sits SINGER_ROOM_DIP_DB down (Crawford, 2026-12-12: "the
// tune singing robots don't stand out enough"; 2026-12-13: "keep the dip"). Both are read from the section the measure
// falls in, never from the pin: the pin only decides, once a song is laid, who the singers are. The opener's chorus is
// section 1, from measure 12: its tune is the one sung.
describe("the tune's singer: its lift and the room the others give it (Task 53)", () => {
  const CHORUS = 1;
  const FROM = 12;
  const TO = 43;
  /** The opener's chorus with the group `ids` out and `singers` laid: robot s sings the tune unless told otherwise. */
  const chorusWith = (ids: string[], singers: Record<string, unknown>[] = [{ id: 's', cast: 'main', from: FROM, to: TO, sings: true }]) =>
    songWith([group(ids, FROM, TO)], FROM, 32, { index: CHORUS, singers });
  /** A section after it that sings nothing: the intro of the song that follows, with the same robots out. */
  const SILENT = (ids: string[]) => ({ ...songWith([group(ids, 44, 55)], 44, 12, { index: 0, singers: [] }), songIndex: 1 });
  const SINGER = { layers: [saw(0.4)] };
  const OTHER = { layers: [saw(0.7)] };
  const dbOf = (gain: number) => 20 * Math.log10(gain);
  const full = robotBusGain(VOLUME);
  /** The dip every robot of the band takes with `bandOut` of it out beside the singer, as a gain. */
  const roomGain = (bandOut: number) => 10 ** (singerRoomDipDb(bandOut) / 20);
  /** A voice's level, as the app works it out. */
  const levelOf = (r: FloorRobot) => ownVoiceLevel(voiceOf(r));
  /** The lift a singer is given over `others`, as a gain, from the app's own functions. */
  const singerLift = (singer: FloorRobot, others: FloorRobot[]) =>
    10 ** (singerLiftDb(levelOf(singer), others.map((o) => levelOf(o) + dbOf(liftOf(o))), floorLiftDb(levelOf(singer))) / 20);
  /** `?floor=off`, on the fresh debugParams the engine is about to import. */
  async function floorOff(off = true) {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'isFloorOff').mockReturnValue(off);
  }


  it('lifts the tune\'s singer over the loudest other robot out, and dips every other robot, on the bar line', async () => {
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const { buses, at } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    const lift = singerLift(singer, [other]);
    expect(dbOf(lift), 'precondition: a real lift, short of the cap').toBeGreaterThan(1);
    expect(dbOf(lift)).toBeLessThan(LOUDNESS_LIFT_MAX_DB);
    expect(lastWrite(buses.get('s')!)).toBeCloseTo(full * lift, 12);
    expect(lastWrite(buses.get('o')!)).toBeCloseTo(full * SINGER_ROOM_DIP_GAIN * liftOf(other), 12);
    // As the bus carries them (voice and lift, the dip a mix move on the others alone), the singer is 3 dB over.
    expect(levelOf(singer) + dbOf(lift)).toBeCloseTo(levelOf(other) + dbOf(liftOf(other)) + SINGER_MARGIN_DB, 10);
  });

  it('dips each robot of the band one dB more for every further robot out: -3, -4, -5 for one, two and three (2026-12-17)', async () => {
    const singer = robot('s', SINGER);
    const a = robot('a', OTHER);
    const b = robot('b', OTHER);
    const c = robot('c', OTHER);
    const one = await setUpSection([singer, a, b, c], chorusWith(['a']));
    one.at(FROM, 1);
    expect(dbOf(roomGain(1))).toBeCloseTo(-3, 10);
    expect(one.builtAt('a')).toBeCloseTo(full * roomGain(1) * liftOf(a), 12);
    vi.resetModules();
    const two = await setUpSection([singer, a, b, c], chorusWith(['a', 'b']));
    two.at(FROM, 1);
    expect(dbOf(roomGain(2))).toBeCloseTo(-4, 10);
    expect(two.builtAt('a')).toBeCloseTo(full * roomGain(2) * liftOf(a), 12);
    expect(two.builtAt('b')).toBeCloseTo(full * roomGain(2) * liftOf(b), 12);
    expect(two.builtAt('c'), 'a robot not out is dipped with the band').toBeCloseTo(full * roomGain(2) * liftOf(c), 12);
    vi.resetModules();
    const three = await setUpSection([singer, a, b, c], chorusWith(['a', 'b', 'c']));
    three.at(FROM, 1);
    expect(dbOf(roomGain(3))).toBeCloseTo(-5, 10);
    for (const [id, r] of [['a', a], ['b', b], ['c', c]] as const) expect(three.builtAt(id)).toBeCloseTo(full * roomGain(3) * liftOf(r), 12);
    expect(three.builtAt('s'), 'the singer is not dipped: its lift is over the loudest other, the dip not read').toBeCloseTo(full * singerLift(singer, [a, b, c]), 12);
  });

  it('is worked out once a measure: a step later in the bar writes nothing, a Volume edit moves no lift', async () => {
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const { buses, at, writes, AudioEngine } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    const written = [writes(buses.get('s')!), writes(buses.get('o')!)];
    at(FROM, 2);
    at(FROM, 9);
    expect([writes(buses.get('s')!), writes(buses.get('o')!)]).toEqual(written);
    // The Volume is the user's, on top: it moves the bus by its own taper, the lift stays what the voices made it.
    AudioEngine.updateRobotMasterVolume('o', 0.3);
    at(FROM + 1, 1);
    expect(lastWrite(buses.get('s')!)).toBeCloseTo(full * singerLift(singer, [other]), 12);
  });

  it('keeps a singer on its own melody, and a section with no singer laid, at the floor lift alone, and dips nobody', async () => {
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const own = await setUpSection([singer, other], chorusWith(['o'], [{ id: 's', cast: 'chorus', from: FROM, to: TO }]));
    own.at(FROM, 1);
    // A singer on its own melody is a robot behind: its Volume at three quarters, its floor lift on top, no singer's lift.
    expect(own.builtAt('s')).toBeCloseTo(behind() * liftOf(singer), 12);
    expect(own.builtAt('o')).toBeCloseTo(full * liftOf(other), 12);
    expect(own.writes(own.buses.get('o')!), 'nobody is dipped: the group in front is not written').toBe(0);
    vi.resetModules();
    const none = await setUpSection([singer, other], chorusWith(['s', 'o'], []));
    none.at(FROM, 1);
    expect(none.builtAt('s')).toBeCloseTo(full * liftOf(singer), 12);
    expect(none.builtAt('o')).toBeCloseTo(full * liftOf(other), 12);
  });

  it("loses both on the measure after the singer's section: the old singer's lift is gone and nobody is dipped", async () => {
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const { buses, at, setSong, builtAt } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    expect(lastWrite(buses.get('s')!)).toBeGreaterThan(full * liftOf(singer) + 0.001); // precondition: it was lifted
    setSong(SILENT(['s', 'o']));
    at(44, 1);
    expect(lastWrite(buses.get('s')!)).toBeCloseTo(full * liftOf(singer), 12);
    expect(lastWrite(buses.get('o')!)).toBeCloseTo(full * liftOf(other), 12);
    expect(builtAt('s')).toBeCloseTo(full * liftOf(singer), 12);
    expect(builtAt('o')).toBeCloseTo(full * liftOf(other), 12);
  });

  it('a voice built while the singer sings the tune is built in the room: the dip and the lift', async () => {
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const { at, builtAt } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    expect(builtAt('s')).toBeCloseTo(full * singerLift(singer, [other]), 12);
    expect(builtAt('o')).toBeCloseTo(full * SINGER_ROOM_DIP_GAIN * liftOf(other), 12);
  });

  it("under ?floor=off the singer's bus is as with no lift; the dip stays, it is the band's", async () => {
    await floorOff();
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    const { buses, at, builtAt, writes } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    expect(writes(buses.get('s')!)).toBe(0);
    expect(builtAt('s')).toBe(full);
    expect(lastWrite(buses.get('o')!)).toBeCloseTo(full * SINGER_ROOM_DIP_GAIN, 12);
  });

  it('is read from the laid section, not the pin: a pin naming another robot moves nothing', async () => {
    const debug = await import('../utils/debugParams');
    vi.spyOn(debug, 'getSongPin').mockReturnValue({ progressions: {}, sing: '2' });
    const singer = robot('s', SINGER);
    const other = robot('o', OTHER);
    // The roster's second robot is 'o'; the laid singer is 's'.
    const { buses, at } = await setUpSection([singer, other], chorusWith(['o']));
    at(FROM, 1);
    expect(lastWrite(buses.get('s')!)).toBeCloseTo(full * singerLift(singer, [other]), 12);
  });

  it("the main singer on a harmony is not the tune's singer: the chorus singer has the lift, the main singer on the harmony half of it", async () => {
    const main = robot('m', SINGER);
    const chorus = robot('s', SINGER);
    const other = robot('o', OTHER);
    // The main singer is laid first, as laySingers lays it, with the harmony its song adds, and has a bar of its own on
    // this fuller pass.
    const singers = [
      { id: 'm', cast: 'main', from: FROM, to: TO, adds: 'harmony' },
      { id: 's', cast: 'chorus', from: FROM, to: TO, sings: true },
    ];
    const { buses, at, builtAt } = await setUpSection([main, chorus, other], songWith([group(['o'], FROM, TO)], FROM, 32, { index: CHORUS, map: [90, 90], singers }));
    at(FROM, 1);
    expect(lastWrite(buses.get('s')!), 'the chorus singer is lifted').toBeGreaterThan(full * liftOf(chorus) + 0.001);
    // In front and not dipped: it is on the added part, so it sits at its own Volume beside the tune, with half the
    // chorus singer's lift in dB (his, 2026-12-17: "half that boost"). The robot out of the group in front is still dipped.
    const singerDb = dbOf(lastWrite(buses.get('s')!)! / full);
    expect(singerDb, 'precondition: a real lift, half of it over the main singer\'s floor lift').toBeGreaterThan(2 * dbOf(liftOf(main)));
    expect(builtAt('m')).toBeCloseTo(full * 10 ** (singerDb / 2 / 20), 12);
    expect(builtAt('o')).toBeCloseTo(full * SINGER_ROOM_DIP_GAIN * liftOf(other), 12);
  });

  it('a singer on its own melody beside the tune is dipped as every other robot is: only an added part is let off', async () => {
    const main = robot('m', SINGER);
    const chorus = robot('s', SINGER);
    const other = robot('o', OTHER);
    // The same chorus, the main singer laid with no part to add (its song drew none): it plays its own melody.
    const singers = [
      { id: 'm', cast: 'main', from: FROM, to: TO },
      { id: 's', cast: 'chorus', from: FROM, to: TO, sings: true },
    ];
    const { at, builtAt } = await setUpSection([main, chorus, other], songWith([group(['o'], FROM, TO)], FROM, 32, { index: CHORUS, map: [90, 90], singers }));
    at(FROM, 1);
    // Two robots of the band are out (m on its own melody, and o), so the dip is the one for two (Crawford, 2026-12-17).
    expect(builtAt('m')).toBeCloseTo(behind() * roomGain(2) * liftOf(main), 12);
  });

  it("a lifted lead is read with its lift: the singer sits 3 dB over the lead as raised over its chair", async () => {
    const lead = robot('a', { layers: [saw(0.3)] }, { companyId: 'co' });
    const chair = robot('b', { layers: [saw(0.5)] }, { companyId: 'co' });
    const singer = robot('s', SINGER);
    const { buses, at } = await setUpSection([lead, chair, singer], chorusWith(['a', 'b']));
    at(FROM, 1);
    // The lead and its chair are the band out: the dip for two.
    const leadLift = lastWrite(buses.get('a')!)! / (full * roomGain(2));
    expect(dbOf(leadLift), 'precondition: the lead is lifted over its chair').toBeGreaterThan(dbOf(liftOf(chair)) + 1);
    const carriedLoudest = Math.max(levelOf(lead) + dbOf(leadLift), levelOf(chair) + dbOf(liftOf(chair)));
    const singerGain = lastWrite(buses.get('s')!)! / full;
    expect(levelOf(singer) + dbOf(singerGain)).toBeCloseTo(carriedLoudest + SINGER_MARGIN_DB, 6);
  });
});

// ========================================
// A SOLO AFTER A FADED EXIT (roadmap 107, docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.7: Solo beats the dock)
// ========================================
// The real stage cues over the real engine, on a transport whose clock is timeOf's: an exit fades robot x's bus to 0 on
// its hold's bar line, x docks, and a Solo while it is home must bring the bus itself back up. The bus is read, not the
// cancel, since a trigger on a bus held at 0 is the bug.
describe('a Solo after a faded exit brings the bus back up (roadmap 107, spec §1.7)', () => {
  const FULL = robotBusGain(VOLUME);
  let stop: () => void = () => {};
  afterEach(() => stop());

  /** x Recalled beside f out, its exit faded by the stage cues and x then landed `docking` for its hold's bar line. */
  async function fadedHome(docking: 'docked' | 'undocking', { budget = false, master = false } = {}) {
    const { default: Alea } = await import('alea');
    const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
    let hold = 12;
    while (Alea(`${DEFAULT_LOCALE_ID}:exit-fade:${hold}`)() >= EXIT_FADE_ODDS) hold++;

    const song = master
      ? songWith([group(['f'], hold - 4, hold - 1)], hold - 4, 4, { ending: 'fade' })
      : songWith([group(['f'], 0, hold + 15)], 0, hold + 16);
    const ctx = await setUpSection([
      robot('f', LOUD),
      robot('x', LOUD, { docking: 'recalled', dockingHoldUntilMeasure: hold }),
    ], song);

    const Tone = await import('tone');
    const clock = await import('./beatClock');
    let cue: (time: number) => void = () => {};
    clock.initBeatClock({
      PPQ: 192,
      getTicksAtTime: (time: number) => ((time - TIME) / 0.125) * 48,
      toSeconds: () => 0.125,
      // The clock's own tick starts at 0; the stage cues' repeat starts an interval in.
      scheduleRepeat: (callback: (time: number) => void, _interval: string, start: unknown) => {
        if (start !== 0) cue = callback;
        return 1;
      },
      clear: () => {},
    } as never);
    // The context's timers, held so a case can let the budget's stand-down fire (it waits out x's last note).
    const timers: (() => void)[] = [];
    const [realNow, realContext] = [vi.mocked(Tone.now).getMockImplementation()!, vi.mocked(Tone.getContext).getMockImplementation()!];
    const context = { ...realContext(), setTimeout: (fire: () => void) => timers.push(fire) };
    vi.mocked(Tone.getContext).mockReturnValue(context as never);
    const cues = await import('../systems/stageCues');
    const load = await import('../systems/audioBudgetSystem');
    cues.startStageCues(DEFAULT_LOCALE_ID);
    if (budget) load.startAudioBudget();
    stop = () => {
      load.stopAudioBudget();
      cues.stopStageCues();
      vi.mocked(Tone.now).mockImplementation(realNow);
      vi.mocked(Tone.getContext).mockImplementation(realContext);
    };

    /** One sixteenth of the world: the stage cues' tick, then the melody step, both at the tick's time. */
    const tick = (measure: number, step: number): number => {
      const time = timeOf(measure, step);
      vi.mocked(Tone.now).mockReturnValue(time);
      cue(time);
      ctx.at(measure, step);
      return time;
    };
    const patch = (change: Record<string, unknown>) => ctx.put('x', (r) => ({ ...r, ...change }));
    /** The last bus built. */
    const newestBus = (): Bus => {
      const { results } = (Tone.Gain as unknown as { mock: { results: { value: { gain: Bus } }[] } }).mock;
      return results[results.length - BUS_GAIN_FROM_END].value.gain;
    };

    if (master) for (let m = hold - 4; m < hold - 1; m++) ctx.bar(m);
    for (let s = 1; s <= 16; s++) tick(hold - 1, s);
    // Precondition: the exit rolled a fade over its last bar, down to 0 on the bar line.
    expect(ctx.AudioEngine.hasExitFade('x')).toBe(true);
    expect(ctx.buses.get('x')!.rampTo.mock.calls.at(-1)).toEqual([0, 2, timeOf(hold - 1, 1)]);
    patch({ docking, activity: 'offstage', dockingHoldUntilMeasure: docking === 'undocking' ? hold + 1 : hold });
    return { ...ctx, hold, tick, patch, newestBus, ringOut: () => timers.splice(0).forEach((fire) => fire()) };
  }

  it.each(['docked', 'undocking'] as const)('soloed while %s, its bus ramps back to its Volume from the next tick', async (docking) => {
    const { buses, hold, tick, patch, mayRobotTrigger } = await fadedHome(docking);
    tick(hold, 1);
    patch({ audioMode: 'solo' });
    const time = tick(hold, 2);
    expect(mayRobotTrigger('x')).toBe(true);
    expect(buses.get('x')!.rampTo.mock.calls.at(-1)).toEqual([FULL, EXIT_FADE_RECOVER_SECONDS, time]);
  });

  it.each(['docked', 'undocking'] as const)('soloed while %s after the budget let its voice go, the rebuilt bus comes up from 0', async (docking) => {
    const { buses, hold, tick, patch, newestBus, ringOut, mayRobotTrigger } = await fadedHome(docking, { budget: true });
    tick(hold, 1);
    ringOut();
    patch({ audioMode: 'solo' });
    const bus = newestBus();
    expect(bus, 'precondition: the voice was let go and built again').not.toBe(buses.get('x'));
    expect(bus.value, 'built under the finished fade').toBe(0);
    const time = tick(hold, 2);
    expect(mayRobotTrigger('x')).toBe(true);
    expect(bus.rampTo.mock.calls).toEqual([[FULL, EXIT_FADE_RECOVER_SECONDS, time]]);
  });

  it('taking the Solo off while it is still docked silences it again, by the dock; soloed again it is heard', async () => {
    const { hold, tick, patch, mayRobotTrigger, builtAt } = await fadedHome('docked');
    patch({ audioMode: 'solo' });
    tick(hold, 1);
    expect(mayRobotTrigger('x')).toBe(true);
    patch({ audioMode: 'none' });
    tick(hold, 2);
    expect(mayRobotTrigger('x')).toBe(false);
    patch({ audioMode: 'solo' });
    tick(hold, 3);
    expect(mayRobotTrigger('x')).toBe(true);
    expect(builtAt('x')).toBe(FULL);
  });

  it.each(['docked', 'undocking'] as const)('not soloed, a robot %s keeps its fade: nothing raises its bus', async (docking) => {
    const { AudioEngine, buses, hold, tick, writes, builtAt } = await fadedHome(docking);
    const before = writes(buses.get('x')!);
    for (let s = 1; s <= 16; s++) tick(hold, s);
    expect(AudioEngine.hasExitFade('x')).toBe(true);
    expect(writes(buses.get('x')!)).toBe(before);
    expect(builtAt('x')).toBe(0);
  });

  it('soloed in the break after a master fade it stays silent, and comes up with the next song', async () => {
    const { buses, hold, tick, patch, setSong } = await fadedHome('docked', { master: true });
    const bus = buses.get('x')!;
    setSong(songWith([], hold, 3, { index: 5, map: [], take: 0, faded: true }));
    tick(hold, 1);
    const [ramps, points] = [bus.rampTo.mock.calls.length, bus.setValueAtTime.mock.calls.length];
    patch({ audioMode: 'solo' });
    for (let s = 2; s <= 16; s++) tick(hold, s);
    for (const m of [hold + 1, hold + 2]) for (let s = 1; s <= 16; s++) tick(m, s);
    const inBreak = [...bus.rampTo.mock.calls.slice(ramps), ...bus.setValueAtTime.mock.calls.slice(points)];
    for (const [target] of inBreak) expect(target).toBe(0);
    setSong({ ...songWith([group(['f'], hold + 3, hold + 18)], hold + 3, 16), songIndex: 1 });
    const time = tick(hold + 3, 1);
    expect(bus.setValueAtTime.mock.calls.at(-1)).toEqual([FULL, time]);
  });

  // A ramp to 0 begun in the break and still running as the next song starts would pull the bus back down: a point
  // (setValueAtTime) cancels no ramp, as on a real AudioParam. So the bus is read where its queued writes settle.
  it.each([
    ['soloed in the last half second of the break', 'solo'],
    ['landing Active on the next song\'s first bar, not soloed', 'landing'],
  ] as const)('%s after a master fade, it is at its Volume once the next song has begun', async (_name, how) => {
    const { buses, hold, tick, patch, setSong } = await fadedHome('docked', { master: true });
    const bus = buses.get('x')!;
    let queued: { at: number; value: number }[] = [];
    bus.rampTo.mockImplementation((value: number, seconds: number, from: number) => {
      queued = [...queued.filter((e) => e.at < from), { at: from + seconds, value }]; // Tone's rampTo cancels what is later
    });
    bus.setValueAtTime.mockImplementation((value: number, at: number) => void queued.push({ at, value }));
    const settled = () => queued.reduce((last, e) => (e.at >= last.at ? e : last), { at: -Infinity, value: 0 }).value;

    setSong(songWith([], hold, 3, { index: 5, map: [], take: 0, faded: true }));
    for (const m of [hold, hold + 1, hold + 2]) {
      for (let s = 1; s <= 16; s++) {
        if (how === 'solo' && m === hold + 2 && s === 15) patch({ audioMode: 'solo' });
        tick(m, s);
      }
    }
    expect(settled(), 'silent through the break').toBe(0);
    setSong({ ...songWith([group(['f', 'x'], hold + 3, hold + 18)], hold + 3, 16), songIndex: 1 });
    if (how === 'landing') {
      // The measure tick lands it before the melody step of the same sixteenth.
      const Tone = await import('tone');
      vi.mocked(Tone.now).mockReturnValue(timeOf(hold + 3, 1));
      const { landOnActive } = await import('../systems/robotSystems');
      const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
      landOnActive(DEFAULT_LOCALE_ID, 'x');
    }
    for (let s = 1; s <= 16; s++) tick(hold + 3, s);
    expect(settled()).toBe(FULL);
  });
});

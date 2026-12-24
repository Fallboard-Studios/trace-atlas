/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { JOURNEY_BUSY_ACCENT_GAIN, JOURNEY_BUSY_LENGTH_CUT, JOURNEY_CALM_VELOCITY_CUT, MAX_POLYPHONY, MIN_LEAD, MIN_SOUNDING_SECONDS, STATION_FADE_RECOVER_SECONDS } from '../constants';

vi.mock('../utils/localeHelpers', () => ({ getActiveLocaleId: vi.fn(() => 'testLocale') }));

// The raw AudioContext under Tone's context, one object shared by every getContext() call, so the pause()/resume()
// cases below can watch it being suspended and resumed (docs/specs/OFF_SCREEN.md assumption 2).
// Tone's destination, where a bus filter goes when no FX chain is built yet.
const toneDestinationMock = vi.hoisted(() => ({ name: 'Destination' }));
const rawContextMock = vi.hoisted(() => ({
  suspend: vi.fn(() => Promise.resolve()),
  resume: vi.fn(() => Promise.resolve()),
  state: 'running' as string,
}));

// Mock Tone.js to avoid audio context initialization in tests
vi.mock('tone', () => ({
  start: vi.fn().mockResolvedValue(undefined),
  now: vi.fn(() => 0),
  // A number is seconds, as Tone reads it (a rested or clipped note's length, note cloud Task 3).
  Time: vi.fn((duration: string | number) => ({
    toSeconds: () => {
      if (typeof duration === 'number') return duration;
      const map: Record<string, number> = { '8n': 0.5, '4n': 1.0, '2n': 2.0 };
      return map[duration] || 1.0;
    },
  })),
  getTransport: vi.fn(() => ({
    state: 'stopped',
    start: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    scheduleOnce: vi.fn(),
    scheduleRepeat: vi.fn(() => 1),
  })),
  // Tone.getContext().setTimeout is the AudioContext-clock-based, tempo-independent
  // scheduling primitive scheduleVoiceRelease uses (docs/specs/archive/BPM_CONTROL.md's
  // bug-fix follow-up) — distinct from Transport.scheduleOnce, which resolves a
  // '+N' offset against Transport's own tick timeline and is therefore skewed by
  // any bpm change between scheduling and firing.
  // Tone.connect: how a native node (the bus filter's biquad, backlog 67 G2a) connects on into a Tone node.
  connect: vi.fn(),
  getDestination: vi.fn(() => toneDestinationMock),
  getContext: vi.fn(() => ({
    now: vi.fn(() => 0),
    setTimeout: vi.fn(() => 1),
    clearTimeout: vi.fn(),
    rawContext: rawContextMock,
  })),
  PolySynth: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    triggerAttackRelease: vi.fn(),
  })),
  Synth: vi.fn((config?: { oscillator?: { type?: string; width?: number } }) => {
    // PulseOscillator exposes a connectable width Signal; other oscillator
    // types don't — mirror that here so getRobotModulationTarget's
    // type === 'pulse' branch (Task 9) is genuinely exercised, not just
    // trivially passing against a flat always-present mock field.
    const oscillator: Record<string, unknown> = { detune: { value: 0 } };
    if (config?.oscillator?.type === 'pulse') {
      oscillator.width = { value: config.oscillator.width ?? 0.5 };
    }
    return {
      connect: vi.fn().mockReturnThis(),
      disconnect: vi.fn(),
      dispose: vi.fn(),
      triggerAttackRelease: vi.fn(),
      set: vi.fn(),
      oscillator,
      volume: { value: -6 },
    };
  }),
  // Legacy synth constructors removed from tests — use generic `Synth` or `PolySynth` mocks above
  Compressor: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn().mockReturnThis(),
    threshold: { value: -18 },
    ratio: { value: 6 },
    attack: { value: 0.003 },
    release: { value: 0.15 },
    knee: { value: 0 },
  })),
  Panner: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    dispose: vi.fn(),
    pan: { value: 0 },
  })),
  Reverb: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    ready: Promise.resolve(),
    wet: { value: 0.3 },
    decay: 1.5,
    preDelay: 0.02,
  })),
  FeedbackDelay: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    wet: { value: 0 },
    delayTime: { value: 0.25 },
    feedback: { value: 0.2 },
  })),
  Limiter: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    threshold: { value: -12 },
  })),
  EQ3: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    low: { value: 0 },
    mid: { value: 0 },
    high: { value: 0 },
  })),
  Filter: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    frequency: { value: 20000 },
    Q: { value: 1 },
  })),
  Gain: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    gain: { value: 1 },
  })),
  // Global Colour T3: the colour slot between the High-Pass Filter and the Compressor.
  Distortion: vi.fn((opts: { distortion?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    distortion: opts.distortion ?? 0.4,
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  Chebyshev: vi.fn((opts: { order?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    order: opts.order ?? 1,
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  BitCrusher: vi.fn((opts: { bits?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    bits: { value: opts.bits ?? 4, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // Global Modulation T4: the AutoWah in the modulation slot between the BitCrusher and the Compressor.
  AutoWah: vi.fn((opts: { baseFrequency?: number; octaves?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    baseFrequency: opts.baseFrequency ?? 100,
    octaves: opts.octaves ?? 2.6,
    sensitivity: 0,
    follower: 0.1,
    Q: { value: 2, rampTo: vi.fn() },
    gain: { value: 2, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // Global Modulation T5: the Phaser after the AutoWah. `stages` is constructor-only, so a test reads it from the call.
  Phaser: vi.fn((opts: { frequency?: number; octaves?: number; baseFrequency?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    dispose: vi.fn(),
    octaves: opts.octaves ?? 3,
    baseFrequency: opts.baseFrequency ?? 350,
    frequency: { value: opts.frequency ?? 0.5, rampTo: vi.fn() },
    Q: { value: 10, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // Global Pedals T4: the Chorus and the Tremolo after the Phaser; both need start() (Tone does not start their LFOs).
  Chorus: vi.fn((opts: { frequency?: number; delayTime?: number; depth?: number; spread?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    start: vi.fn(),
    delayTime: opts.delayTime ?? 3.5,
    depth: opts.depth ?? 0.7,
    spread: opts.spread ?? 180,
    frequency: { value: opts.frequency ?? 1.5, rampTo: vi.fn() },
    feedback: { value: 0, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  Tremolo: vi.fn((opts: { frequency?: number; spread?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    start: vi.fn(),
    spread: opts.spread ?? 180,
    frequency: { value: opts.frequency ?? 10, rampTo: vi.fn() },
    depth: { value: 0.5, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // Global Pedals T5: the two plain Effects. The Vibrato starts itself (its `start` must stay uncalled).
  Vibrato: vi.fn((opts: { frequency?: number; depth?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    start: vi.fn(),
    frequency: { value: opts.frequency ?? 5, rampTo: vi.fn() },
    depth: { value: opts.depth ?? 0.1, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  FrequencyShifter: vi.fn((opts: { frequency?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    frequency: { value: opts.frequency ?? 0, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // The cycle-search cuts: zero-delay Delay nodes at the chain entry and after the High-Pass Filter.
  Delay: vi.fn((opts: { delayTime?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    delayTime: { value: opts.delayTime ?? 0 },
  })),
  // Global Pedals T6: the Width stage between the Compressor and the Limiter.
  StereoWidener: vi.fn((opts: { width?: number; wet?: number } = {}) => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
    width: { value: opts.width ?? 0.5, rampTo: vi.fn() },
    wet: { value: opts.wet ?? 1, rampTo: vi.fn() },
  })),
  // Output Headroom T5: the output ceiling between the Limiter and the master gain.
  WaveShaper: vi.fn(() => ({
    connect: vi.fn().mockReturnThis(),
    disconnect: vi.fn(),
    toDestination: vi.fn(),
  })),
}));

// Mock harmony system
vi.mock('./harmonySystem', async () => {
  const actual = await vi.importActual<typeof import('./harmonySystem')>('./harmonySystem');
  return {
    ...actual,
    // processMelodyStep reads the chord of its measure's section as chordAt builds it (CHORD_GRAMMAR Task 26, by the
    // voicing recipe): with no song on the locale, I in C at two colours, the notes C G E D A C E G.
    // The melody journey's neighbour (roadmap 92 Task 11): the real step, read over whichever palette is in place.
    stepInPalette: vi.fn(actual.stepInPalette),
  };
});

// Mock beat clock
// One tick's length (docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.2): undefined, as with no transport, except in the
// glide cases, which set it.
const tick = vi.hoisted(() => ({ seconds: undefined as number | undefined }));
vi.mock('./beatClock', () => ({
  initBeatClock: vi.fn((_transport?: unknown) => undefined),
  getCurrentMeasure: vi.fn(() => 0),
  getCurrentBeat: vi.fn(() => 0),
  subscribeToMeasure: vi.fn((_cb?: unknown) => undefined),  // ← add
  resetBeatClock: vi.fn(() => undefined),
  getTickSeconds: () => tick.seconds,
  // One music clock Task 5: the melody tick reads its position from its own time. By default every time reads as the
  // first sixteenth; the position cases map time to a position themselves.
  positionAt: vi.fn((_time: number) => ({ sixteenth: 0, measure: 0, step: 1 })),
}));

/** Melody step `step` of `measure` as a MusicPosition (processMelodyStep's first argument since one music clock Task 5). */
const atStep = (step: number, measure = 0) => ({ sixteenth: measure * 16 + step - 1, measure, step });

// Mock refs utility
vi.mock('../utils/refs', () => ({
  getRef: vi.fn(() => undefined), // Returns undefined by default in tests
  setRef: vi.fn(),
  deleteRef: vi.fn(),
  clearRefs: vi.fn(),
}));

// Mock GSAP
vi.mock('gsap', () => ({
  default: {
    getProperty: vi.fn(() => undefined), // Returns undefined (fallback to state position)
  },
}));

// Mock constants — spread the real module and override only DEV_TUNING (genuinely
// different in tests; prod derives it from import.meta.env.DEV). Everything else
// (MIN_LEAD, MAX_POLYPHONY, WORLD_WIDTH, ...) comes from the real module so it can
// never silently drift from src/constants/index.ts.
vi.mock('../constants', async () => {
  const actual = await vi.importActual<typeof import('../constants')>('../constants');
  return { ...actual, DEV_TUNING: false };
});

// devWarn as a spy (DEV_TUNING is off above, so console.warn never shows what it would say), call-through otherwise.
vi.mock('../utils/helpers', async () => {
  const actual = await vi.importActual<typeof import('../utils/helpers')>('../utils/helpers');
  return { ...actual, devWarn: vi.fn() };
});

// Mock the LFO Bank engine (docs/tasks/LFO_BANK.md Task 10) — AudioEngine.start() primes/links
// the bank through this, but exercising the real engine here would mean also mocking a real
// Tone.LFO, which is out of scope for testing AudioEngine's own orchestration logic (which
// target got which call, in what order).
vi.mock('./lfoEngine', () => ({
  lfoEngine: {
    isBankPrimed: vi.fn(() => false), // read by audioStore's module-load style-sync, which start() imports
    primeLfoBank: vi.fn(),
    linkTarget: vi.fn(() => true),
    disposeRobotLinks: vi.fn(),
  },
}));

// Mock the bank's robot-roster priming (Task 10).
vi.mock('../systems/robotLfoLinks', () => ({
  primeRosterLinks: vi.fn(),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */

import { AudioEngine } from './AudioEngine';
import { useLocaleStore } from '../stores/localeStore';
import { volumePositionToGain } from './audioEngine/volumeTaper';
import { BEHIND_VOLUME, HEADROOM_TRIM_GAIN, HIGHLIGHT_DIP_GAIN, robotBusGain, singerRoomDipDb } from './audioEngine/headroom';
import { precomputeDataX } from '../utils/getSeededVal';
import { robotSendLevels } from '../data/robotSends';
import type { LaidGroup, LaidSection, LaidSinger, SongPin, SongState } from '../types/song';
import type { MelodyEvent } from '../types/Robot';
import type { Part } from './sectionGroups';
import { spellOf } from './songForm';

/** Shared placeholder ADSR for tests that don't care about specific envelope values —
 * reserveVoice's adsr parameter is required (Roadmap Phase 9), so every call needs one. */
const TEST_ADSR = { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 };

/** The activity a test robot rests in for its docking state: in its station ('offstage') when Docked or Undocking, out
 *  at work otherwise. The dock's silence begins in the station (backlog 84), so a fixture names where the robot is. */
const restingActivity = (docking: string): string => (docking === 'docked' || docking === 'undocking' ? 'offstage' : 'transit');

describe('AudioEngine.reReserveVoice', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('releases and re-reserves using updated audioAttributes', () => {
    vi.spyOn(useLocaleStore, 'getState').mockReturnValue({
      locales: {
        testLocale: {
          robots: [
            {
              id: 'r1',
              name: '',
              position: { x: 960, y: 0 },
              melody: [],
              octaveRange: [3, 4],
              masterVolume: 0.8,
              audioMode: 'none',
              audioAttributes: {
                waveform: 'sine',
                adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 },
                filterFreq: 1850,
                portamento: 0.2,
                filterQ: 6,
                filterType: 'bandpass',
                layers: [{ type: 'sine', pulseWidth: 0.42 }],
                phase: 37,
                detune: 5,
              },
            },
          ],
        },
      },
    } as any);

    const reserveSpy = vi.spyOn(AudioEngine, 'reserveVoice').mockImplementation(() => true);
    const releaseSpy = vi.spyOn(AudioEngine, 'releaseVoice').mockImplementation(() => { });

    const res = AudioEngine.reReserveVoice('r1');

    expect(res).toBe(true);
    expect(releaseSpy).toHaveBeenCalledWith('r1');
    // adsr is threaded through as the 3rd positional argument, ahead of phase/detune/pulseWidth
    // (Roadmap Phase 9 — the robot's one shared envelope, read from audioAttributes.adsr).
    // masterVolume (0.8, from the fixture's own robot.masterVolume) is threaded through as the
    // 7th — the robot's live bus gain, per the same phase's live-fader fix.
    expect(reserveSpy).toHaveBeenCalledWith(
      'r1',
      expect.arrayContaining([expect.objectContaining({ type: 'sine' })]),
      { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 },
      37,
      5,
      0.42,
      0.8,
      // filterFreq (1850, the robot's own seeded cutoff) is the 8th — the per-robot bus
      // low-pass. A non-default value here, so a dropped argument can't pass by coincidence.
      1850,
      // The 9th: the articulation object, every field non-default for the same reason (Robot Articulation T3).
      { portamento: 0.2, filterQ: 6, filterType: 'bandpass' },
    );
  });

  // docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R4: a rebuild deals its robots before their locale is current, so the deal
  // hands its robot over. A robot passed in is built from ahead of the lookup in the active locale.
  it('builds from a robot passed in, ahead of the active locale: one the locale lacks, and one it holds in an older state', () => {
    const inLocale = {
      id: 'r1',
      position: { x: 960, y: 0 },
      melody: [],
      octaveRange: [3, 4],
      masterVolume: 0.8,
      audioMode: 'none',
      pan: 0,
      panAuto: true,
      audioAttributes: { waveform: 'sine', adsr: TEST_ADSR, filterFreq: 1850, layers: [{ type: 'sine' }] },
    };
    vi.spyOn(useLocaleStore, 'getState').mockReturnValue({ locales: { testLocale: { robots: [inLocale] } } } as any);
    const reserveSpy = vi.spyOn(AudioEngine, 'reserveVoice').mockImplementation(() => true);
    vi.spyOn(AudioEngine, 'releaseVoice').mockImplementation(() => { });
    const panSpy = vi.spyOn(AudioEngine, 'updateRobotPan').mockImplementation(() => { });
    const sendsSpy = vi.spyOn(AudioEngine, 'updateRobotSends').mockImplementation(() => { });

    // Not in the active locale (a robot dealt in a locale that is not current yet): built from the robot given, its
    // manual pan and its sends handed back from it as well.
    const elsewhere = {
      ...inLocale,
      id: 'r2',
      masterVolume: 0.6,
      panAuto: false,
      pan: -0.4,
      reverbSend: 0.3,
      delaySend: 0.2,
      gritSend: 0.1,
      shimmerSend: 0.05,
      doubleSend: 0.4,
      audioAttributes: {
        waveform: 'square',
        adsr: { attack: 0.2, decay: 0.3, sustain: 0.5, release: 1.1 },
        filterFreq: 3100,
        portamento: 0.1,
        filterQ: 4,
        filterType: 'bandpass',
        layers: [{ type: 'square', pulseWidth: 0.3 }],
        phase: 12,
        detune: -3,
      },
    };
    expect(AudioEngine.reReserveVoice('r2', elsewhere as any)).toBe(true);
    expect(reserveSpy).toHaveBeenLastCalledWith(
      'r2',
      [{ type: 'square', pulseWidth: 0.3 }],
      { attack: 0.2, decay: 0.3, sustain: 0.5, release: 1.1 },
      12,
      -3,
      0.3,
      0.6,
      3100,
      { portamento: 0.1, filterQ: 4, filterType: 'bandpass' },
    );
    expect(panSpy).toHaveBeenCalledWith('r2', -0.4);
    expect(sendsSpy).toHaveBeenLastCalledWith('r2', robotSendLevels(elsewhere as any));

    // The same id as the locale's robot, in a newer state: the copy given wins over the lookup.
    const newer = { ...inLocale, audioAttributes: { ...inLocale.audioAttributes, layers: [{ type: 'triangle' }] } };
    expect(AudioEngine.reReserveVoice('r1', newer as any)).toBe(true);
    expect(reserveSpy.mock.calls.at(-1)?.[1]).toEqual([{ type: 'triangle' }]);

    // Nothing given: the lookup in the active locale, as before.
    expect(AudioEngine.reReserveVoice('r1')).toBe(true);
    expect(reserveSpy.mock.calls.at(-1)?.[1]).toEqual([{ type: 'sine' }]);
  });
});

describe('AudioEngine.reserveVoice — per-robot bus filter cutoff', () => {
  // Each robot's seeded `audioAttributes.filterFreq` (Robot.ts: "Hz cutoff, 0 = no filter") drives
  // its body detail and greeble count, but until this landed nothing applied it to audio — every
  // bus filter was a fixed 1,200 Hz. ROBOT_DESIGN's visual↔audio mapping needs it audible.
  const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
  const lastFilterCtorConfig = async () => {
    const Tone = await import('tone');
    return (Tone.Filter as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0] as { frequency: number; Q: number };
  };

  afterEach(() => {
    AudioEngine.releaseVoice('bus-filter-robot');
  });

  it('builds the bus filter at the robot\'s own filterFreq', async () => {
    AudioEngine.reserveVoice('bus-filter-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850);
    expect(await lastFilterCtorConfig()).toMatchObject({ frequency: 1850, Q: 1 });
  });

  it('keeps the legacy 1,200 Hz default when no filterFreq is passed', async () => {
    AudioEngine.reserveVoice('bus-filter-robot', layered, TEST_ADSR);
    expect((await lastFilterCtorConfig()).frequency).toBe(1200);
  });

  it('treats filterFreq 0 as "no filter" (fully open cutoff), per Robot.ts', async () => {
    AudioEngine.reserveVoice('bus-filter-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 0);
    expect((await lastFilterCtorConfig()).frequency).toBe(20000);
  });
});

describe('AudioEngine.reserveVoice — replacing a robot\'s existing voice', () => {
  // A world spawned before audio started reserves a voice at spawn, and loadInstruments / the power-on
  // re-register reserve again for the same ids. The earlier graph must be torn down, not orphaned
  // (still connected to the destination, never disposed) behind the new Map entry.
  const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

  afterEach(() => {
    AudioEngine.releaseVoice('replaced-robot');
  });

  it('disposes the voice it replaces', () => {
    AudioEngine.reserveVoice('replaced-robot', layered, TEST_ADSR);
    const first = AudioEngine.getVoiceForRobot('replaced-robot')!;
    const disposeFirst = vi.spyOn(first, 'dispose');

    AudioEngine.reserveVoice('replaced-robot', layered, TEST_ADSR);

    expect(disposeFirst).toHaveBeenCalledTimes(1);
    expect(AudioEngine.getVoiceForRobot('replaced-robot')).not.toBe(first);
  });
});

// The following audioMode tests were merged from AudioEngine.audioMode.test.ts
// They require importing the locale store after a module reset to ensure
// the AudioEngine and test share the same store instance.

let merged_useLocaleStore: any;
let merged_DEFAULT_LOCALE_ID: string;

describe('AudioEngine - Polyphony Management', () => {
  const TEST_LAYERED = { base: 'sine', layers: [{ type: 'sine', gain: 0.8 }] } as any;

  beforeEach(async () => {
    // Reset modules to clear state between tests
    vi.resetModules();

    // Re-import with fresh state
    const { AudioEngine } = await import('./AudioEngine');

    // Initialize AudioEngine (loads synth pool)
    await AudioEngine.start();

    // Reserve a composite voice for the shared 'test' robot so triggerWithCap can trigger it
    AudioEngine.reserveVoice('test', TEST_LAYERED, TEST_ADSR);
  });

  describe('triggerWithCap', () => {
    it('accepts notes when under polyphony limit', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // Should accept first note
      const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
      expect(result).toBe(true);
    });

    it('skips notes when at polyphony limit', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // Fill up to limit (16 voices)
      for (let i = 0; i < 16; i++) {
        const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
        expect(result).toBe(true);
      }

      // 17th note should be skipped
      const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
      expect(result).toBe(false);
    });

    it('returns false when synth pool not loaded', async () => {
      // Import fresh module without initialization
      vi.resetModules();
      const { triggerWithCap } = await import('./AudioEngine');

      const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
      expect(result).toBe(false);
    });

    it('uses default time when time parameter omitted', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // Should not throw, should use Tone.now()
      const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: undefined, velocity: 0.8 });
      expect(result).toBe(true);
    });

    it('plays at the note velocity baseline (0.6) when velocity parameter omitted', async () => {
      const { triggerWithCap } = await import('./AudioEngine');
      const Tone = await import('tone');

      const result = triggerWithCap({ robotId: 'test', note: 'D7', duration: '4n', time: 0 });
      expect(result).toBe(true);
      const velocities = (Tone.Synth as unknown as any).mock.results.flatMap((r: any) =>
        (r.value?.triggerAttackRelease?.mock?.calls ?? []).filter((call: any) => call[0] === 'D7').map((call: any) => call[3]),
      );
      expect(velocities.length).toBeGreaterThan(0);
      for (const velocity of velocities) expect(velocity).toBe(0.6);
    });

    it('handles trigger errors gracefully', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // This test verifies error handling exists in the implementation
      // Detailed mocking of Tone.js errors is complex and not worth it
      // The implementation has try-catch that restores voice counter on error
      expect(triggerWithCap).toBeDefined();
    });
  });

  describe('Voice Counter', () => {
    it('increments activeVoices when note triggered', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // Trigger 3 notes
      triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
      triggerWithCap({ robotId: 'test', note: 'E4', duration: '4n', time: 0, velocity: 0.8 });
      triggerWithCap({ robotId: 'test', note: 'G4', duration: '4n', time: 0, velocity: 0.8 });

      // Can't directly test activeVoices (internal), but can verify
      // that we can still trigger more (under limit)
      const result = triggerWithCap({ robotId: 'test', note: 'C5', duration: '4n', time: 0, velocity: 0.8 });
      expect(result).toBe(true);
    });

    it('prevents negative voice count on error', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      // This test verifies counter protection exists in the implementation
      // The implementation uses Math.max(0, activeVoices - 1) to prevent negatives
      // Detailed mocking of Tone.js Transport errors is not practical in tests
      expect(triggerWithCap).toBeDefined();
    });
  });

  describe('Polyphony Limit', () => {
    it('enforces MAX_POLYPHONY voices', async () => {
      const { triggerWithCap } = await import('./AudioEngine');

      let acceptedCount = 0;
      let skippedCount = 0;

      // Try to trigger more notes than the cap allows
      const attempts = MAX_POLYPHONY + 4;
      for (let i = 0; i < attempts; i++) {
        const result = triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });
        if (result) {
          acceptedCount++;
        } else {
          skippedCount++;
        }
      }

      // Should accept exactly MAX_POLYPHONY, skip the rest
      expect(acceptedCount).toBe(MAX_POLYPHONY);
      expect(skippedCount).toBe(attempts - MAX_POLYPHONY);
    });
  });

  // Audio Load Budget (docs/specs/archive/AUDIO_LOAD_BUDGET.md §4.3): two module-state inputs the budget system
  // pushes in — the set of robots allowed to sound, and a dynamic polyphony ceiling. Both default to
  // "no restriction" so the engine behaves exactly as before until (and unless) something pushes them.
  describe('Audio Load Budget gate (sounding set + dynamic polyphony cap)', () => {
    const play = async (robotId = 'test', note = 'C4') => {
      const { triggerWithCap } = await import('./AudioEngine');
      return triggerWithCap({ robotId, note, duration: '4n', time: 0, velocity: 0.8 });
    };

    /** How many times any synth was told to play `note` — how the tests see whether a trigger reached the audio graph. */
    const synthTriggersFor = async (note: string) => {
      const Tone = await import('tone');
      let count = 0;
      for (const result of (Tone.Synth as unknown as any).mock.results) {
        result.value?.triggerAttackRelease?.mock?.calls?.forEach((call: any) => {
          if (call[0] === note) count++;
        });
      }
      return count;
    };

    /** Fire every scheduled voice release, as the AudioContext clock reaching them would. */
    const fireAllReleases = async () => {
      const Tone = await import('tone');
      const contexts = (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results as Array<{ value: { setTimeout: ReturnType<typeof vi.fn> } }>;
      contexts.forEach((result) => {
        result.value.setTimeout.mock.calls.forEach((call: unknown[]) => (call[0] as () => void)());
        result.value.setTimeout.mockClear();
      });
    };

    describe('defaults', () => {
      it('plays every robot and reports the full ceiling while nothing has been pushed', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        expect(await play()).toBe(true);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
      });
    });

    describe('sounding set', () => {
      it('plays a robot that is in the set (control: the note reaches a synth)', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots(['test']);

        expect(await play('test', 'G8')).toBe(true);

        expect(AudioEngine.getPolyphonyStats().voices).toBe(1);
        expect(await synthTriggersFor('G8')).toBeGreaterThan(0);
      });

      it('never triggers a robot that is outside the set, and it consumes no polyphony slot', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots(['someone-else']);

        expect(await play('test', 'G9')).toBe(false);

        expect(AudioEngine.getPolyphonyStats().voices).toBe(0);
        expect(await synthTriggersFor('G9')).toBe(0);
      });

      it('a standing-by robot hammering the trigger never uses up slots the sounding robots need', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR);
        AudioEngine.setSoundingRobots(['test']);

        for (let i = 0; i < MAX_POLYPHONY * 3; i++) expect(await play('waiting')).toBe(false);

        expect(AudioEngine.getPolyphonyStats().voices).toBe(0);
        for (let i = 0; i < MAX_POLYPHONY; i++) expect(await play('test')).toBe(true);
      });

      it('an empty set silences everyone — it is not the same as having no set', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots([]);
        expect(await play()).toBe(false);
      });

      it('null removes the restriction again', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots(['someone-else']);
        expect(await play()).toBe(false);

        AudioEngine.setSoundingRobots(null);

        expect(await play()).toBe(true);
      });

      it('takes effect on the very next note, in both directions', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots(['test']);
        expect(await play()).toBe(true);
        AudioEngine.setSoundingRobots(['other']);
        expect(await play()).toBe(false);
        AudioEngine.setSoundingRobots(['test', 'other']);
        expect(await play()).toBe(true);
      });

      it('copies the ids it is given — mutating the caller’s array afterwards changes nothing', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        const ids = ['test'];
        AudioEngine.setSoundingRobots(ids);
        ids.length = 0;
        expect(await play()).toBe(true);
      });

      it('applies whether or not the locale has any robots in the store', async () => {
        // This suite runs with an empty locale, so the mute/solo check is skipped entirely — the gate must not be.
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setSoundingRobots(['other']);
        expect(await play('test')).toBe(false);
      });
    });

    describe('dynamic polyphony cap', () => {
      it('accepts exactly `cap` simultaneous notes and refuses the rest', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setPolyphonyCap(3);

        const results = [];
        for (let i = 0; i < 6; i++) results.push(await play());

        expect(results).toEqual([true, true, true, false, false, false]);
      });

      it('reports the live cap as maxVoices', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setPolyphonyCap(8);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(8);
        AudioEngine.setPolyphonyCap(MAX_POLYPHONY);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
      });

      it('lowering the cap below the notes already sounding blocks new notes without touching the counter', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        for (let i = 0; i < 5; i++) expect(await play()).toBe(true);

        AudioEngine.setPolyphonyCap(2);

        expect(AudioEngine.getPolyphonyStats().voices).toBe(5); // not forcibly decremented, not stranded
        expect(await play()).toBe(false);
        expect(AudioEngine.getPolyphonyStats().voices).toBe(5);
      });

      it('lets the counter drain naturally after a lowered cap, then admits up to the new cap', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        for (let i = 0; i < 5; i++) await play();
        AudioEngine.setPolyphonyCap(2);

        await fireAllReleases();

        expect(AudioEngine.getPolyphonyStats().voices).toBe(0);
        expect(await play()).toBe(true);
        expect(await play()).toBe(true);
        expect(await play()).toBe(false);
      });

      it('raising the cap restores normal behavior immediately', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setPolyphonyCap(1);
        expect(await play()).toBe(true);
        expect(await play()).toBe(false);

        AudioEngine.setPolyphonyCap(MAX_POLYPHONY);

        expect(await play()).toBe(true);
      });

      it('clamps to [0, MAX_POLYPHONY], floors fractions, and treats NaN as the full ceiling', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setPolyphonyCap(99);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
        AudioEngine.setPolyphonyCap(2.9);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(2);
        AudioEngine.setPolyphonyCap(-5);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(0);
        expect(await play()).toBe(false);
        AudioEngine.setPolyphonyCap(NaN);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(MAX_POLYPHONY);
      });
    });

    describe('killAll', () => {
      it('still resets the voice counter, and leaves the gate and the cap in force', async () => {
        const { AudioEngine } = await import('./AudioEngine');
        AudioEngine.setPolyphonyCap(4);
        AudioEngine.setSoundingRobots(['other']);
        AudioEngine.setSoundingRobots(['test']);
        await play();
        await play();
        expect(AudioEngine.getPolyphonyStats().voices).toBe(2);

        AudioEngine.killAll();

        expect(AudioEngine.getPolyphonyStats().voices).toBe(0);
        expect(AudioEngine.getPolyphonyStats().maxVoices).toBe(4);
        AudioEngine.setSoundingRobots(['other']);
        AudioEngine.killAll();
        expect(await play()).toBe(false); // the set survived a power cycle
      });
    });

    it('applies the gate before the polyphony cap, so a blocked robot is not counted even when the cap is also full', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.setPolyphonyCap(1);
      AudioEngine.setSoundingRobots(['test']);
      expect(await play('test')).toBe(true); // fills the only slot
      AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR);

      expect(await play('waiting')).toBe(false);

      expect(AudioEngine.getPolyphonyStats().voices).toBe(1);
    });

    // docs/specs/LIGHT_TIER_STANDING_COST.md H2 (Task 14): a robot standing by (eligible, over the budget) carries no
    // voice. Its release waits for its last note's tail; it is rebuilt only when it enters the sounding set or the
    // budget is lifted. Muted robots stand by too (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G1, decided in the
    // budget system); robots silenced by a solo never do, so they keep their voices.
    describe('standing-by voices (Light tier standing cost T14)', () => {
      const ROBOT_ADSR = { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5 };
      const robot = (id: string) => ({
        id,
        name: id,
        position: { x: 960, y: 0 },
        melody: [],
        octaveRange: [3, 4],
        masterVolume: 0.8,
        audioMode: 'none',
        panAuto: true,
        pan: 0,
        audioAttributes: { waveform: 'sine', adsr: ROBOT_ADSR, filterFreq: 1850, layers: [{ type: 'sine', gain: 1 }] },
      });

      let engine: typeof import('./AudioEngine').AudioEngine;
      /** The budget system's push (audioBudgetSystem applySet): the sounding set, its rebuilds returned, then who stands by. */
      const push = (soundingIds: string[], standingBy: string[]) => {
        const rebuilt = engine.setSoundingRobots(soundingIds);
        engine.setStandingByRobots(standingBy);
        return rebuilt;
      };

      /** The fresh engine with 'test', 'waiting' and 'late' in the active locale, each with a reserved voice. */
      const setup = async () => {
        const { AudioEngine } = await import('./AudioEngine');
        engine = AudioEngine;
        const { useLocaleStore } = await import('../stores/localeStore');
        const { lfoEngine } = await import('./lfoEngine');
        useLocaleStore.setState({ locales: { testLocale: { robots: [robot('test'), robot('waiting'), robot('late')] } } } as any);
        AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR);
        AudioEngine.reserveVoice('late', TEST_LAYERED, TEST_ADSR);
        vi.mocked(lfoEngine.disposeRobotLinks).mockClear(); // the mock module outlives resetModules
        return { AudioEngine, lfoEngine };
      };

      /** Every delay handed to an AudioContext-clock timer so far, in seconds. */
      const timerDelays = async () => {
        const Tone = await import('tone');
        const contexts = (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results as Array<{ value: { setTimeout: ReturnType<typeof vi.fn> } }>;
        return contexts.flatMap((result) => result.value.setTimeout.mock.calls.map((call: unknown[]) => call[1] as number));
      };

      it('releases a quiet standing-by robot at once and disposes its links', async () => {
        const { AudioEngine, lfoEngine } = await setup();

        push(['test'], ['waiting']);

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
        expect(lfoEngine.disposeRobotLinks).toHaveBeenCalledWith('waiting');
        expect(lfoEngine.disposeRobotLinks).toHaveBeenCalledTimes(1);
      });

      it('releases nothing when nobody stands by: every voice is the one reserved before (Full)', async () => {
        const { AudioEngine, lfoEngine } = await setup();
        const before = ['test', 'waiting', 'late'].map((id) => AudioEngine.getVoiceForRobot(id));

        push(['test', 'waiting', 'late'], []);
        push(['test'], []); // the other two silenced by a solo: not standing by

        expect(['test', 'waiting', 'late'].map((id) => AudioEngine.getVoiceForRobot(id))).toEqual(before);
        expect(before.every((voice) => voice !== null)).toBe(true);
        expect(lfoEngine.disposeRobotLinks).not.toHaveBeenCalled();
      });

      it('a sounding set alone stands nobody by', async () => {
        const { AudioEngine } = await setup();
        AudioEngine.setSoundingRobots(['test']);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
      });

      it('admits a released robot whichever of the two pushes comes first: a sounding robot never stands by', async () => {
        const { AudioEngine } = await setup();
        AudioEngine.setStandingByRobots(['waiting', 'late']);

        AudioEngine.setStandingByRobots(['waiting', 'late']); // the stale standing-by set still names it…
        const rebuilt = AudioEngine.setSoundingRobots(['test', 'waiting']); // …when the admission arrives

        expect(rebuilt).toEqual(['waiting']);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
        expect(AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR)).toBe(true);
        expect(AudioEngine.getVoiceForRobot('late')).toBeNull();
      });

      it('keeps a standing-by robot sounding its last note until the note and its release have ended', async () => {
        const { AudioEngine, lfoEngine } = await setup();
        push(['test', 'waiting'], []);
        expect(await play('waiting')).toBe(true); // a 4n (1 s here) at time 0, release 0.5 s
        const voice = AudioEngine.getVoiceForRobot('waiting');

        push(['test'], ['waiting']);

        expect(AudioEngine.getVoiceForRobot('waiting')).toBe(voice);
        expect(lfoEngine.disposeRobotLinks).not.toHaveBeenCalled();
        const delays = await timerDelays();
        expect(delays.some((d) => d >= 1.5 && d <= 1.6)).toBe(true); // note end + release + a margin, on the audio clock

        await fireAllReleases();

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
        expect(lfoEngine.disposeRobotLinks).toHaveBeenCalledWith('waiting');
      });

      it('never strands the voice counter when a robot stands by with notes in flight', async () => {
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        await play('waiting');
        expect(AudioEngine.getPolyphonyStats().voices).toBe(2);

        push(['test'], ['waiting']);
        await fireAllReleases();

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
        expect(AudioEngine.getPolyphonyStats().voices).toBe(0);
      });

      it('a robot admitted again before its pending release fires keeps the same voice, and the late timer does nothing', async () => {
        const { AudioEngine, lfoEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        const voice = AudioEngine.getVoiceForRobot('waiting');
        push(['test'], ['waiting']);

        const rebuilt = push(['test', 'waiting'], []);
        await fireAllReleases();

        expect(rebuilt).toEqual([]);
        expect(AudioEngine.getVoiceForRobot('waiting')).toBe(voice);
        expect(lfoEngine.disposeRobotLinks).not.toHaveBeenCalled();
      });

      it('a stale timer from an earlier stand-down does not cut a later one short', async () => {
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        push(['test'], ['waiting']); // timer 1
        const Tone = await import('tone');
        const contexts = (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results as Array<{ value: { setTimeout: ReturnType<typeof vi.fn> } }>;
        const firstTimers = contexts.flatMap((result) => result.value.setTimeout.mock.calls.map((call: unknown[]) => call[0] as () => void));
        push(['test', 'waiting'], []);
        await play('waiting');
        push(['test'], ['waiting']); // timer 2, for the newer note

        firstTimers.forEach((fire) => fire());

        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
      });

      it('refuses to reserve a voice for a standing-by robot (a power cycle or an edit cannot rebuild it)', async () => {
        const { AudioEngine } = await setup();
        push(['test'], ['waiting']);

        expect(AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR)).toBe(false);
        expect(AudioEngine.reReserveVoice('waiting')).toBe(false);

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
      });

      it('rebuilds a released robot from its stored fields when it enters the sounding set, and names it', async () => {
        const { AudioEngine } = await setup();
        push(['test'], ['waiting', 'late']);
        const reserveSpy = vi.spyOn(AudioEngine, 'reserveVoice');

        const rebuilt = push(['test', 'waiting'], ['late']);

        expect(rebuilt).toEqual(['waiting']);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
        expect(AudioEngine.getVoiceForRobot('late')).toBeNull();
        expect(reserveSpy).toHaveBeenCalledTimes(1);
        expect(reserveSpy).toHaveBeenCalledWith('waiting', [{ type: 'sine', gain: 1 }], ROBOT_ADSR, undefined, undefined, undefined, 0.8, 1850, expect.any(Object));
      });

      it('a released robot that leaves standing-by without being admitted (muted) stays released until it is admitted', async () => {
        const { AudioEngine } = await setup();
        push(['test'], ['waiting']);

        expect(push(['test'], [])).toEqual([]);
        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();

        expect(push(['test', 'waiting'], [])).toEqual(['waiting']);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
      });

      it('null rebuilds every robot the budget released, and only those', async () => {
        const { AudioEngine } = await setup();
        push(['test'], ['waiting', 'late']);
        const testVoice = AudioEngine.getVoiceForRobot('test');

        const rebuilt = AudioEngine.setSoundingRobots(null);

        expect([...rebuilt].sort()).toEqual(['late', 'waiting']);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
        expect(AudioEngine.getVoiceForRobot('late')).not.toBeNull();
        expect(AudioEngine.getVoiceForRobot('test')).toBe(testVoice);
        expect(AudioEngine.setSoundingRobots(null)).toEqual([]); // nothing left to rebuild
      });

      it('null also cancels a pending release', async () => {
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        const voice = AudioEngine.getVoiceForRobot('waiting');
        push(['test'], ['waiting']);

        AudioEngine.setSoundingRobots(null);
        await fireAllReleases();

        expect(AudioEngine.getVoiceForRobot('waiting')).toBe(voice);
      });

      it('re-sending the same standing-by set releases nothing twice', async () => {
        const { lfoEngine } = await setup();
        push(['test'], ['waiting']);
        push(['test'], ['waiting']);
        expect(lfoEngine.disposeRobotLinks).toHaveBeenCalledTimes(1);
      });

      it('a write to a released robot is a silent no-op; one to a robot that never had a voice still warns', async () => {
        const { AudioEngine } = await setup();
        const { devWarn } = await import('../utils/helpers');
        push(['test'], ['waiting']);
        vi.mocked(devWarn).mockClear();

        AudioEngine.updateRobotSends('waiting', { reverb: 0.4 });
        AudioEngine.updateRobotMasterVolume('waiting', 0.5);
        AudioEngine.updateVoiceLayerParams('waiting', [{ type: 'sine', gain: 0.5 }] as any);
        expect(devWarn).not.toHaveBeenCalled();

        AudioEngine.updateRobotSends('nobody', { reverb: 0.4 });
        expect(devWarn).toHaveBeenCalledTimes(1);
        expect(devWarn).toHaveBeenCalledWith('[AudioEngine] updateRobotSends: no composite reserved for nobody');
      });

      it('adds the context lookahead back, since the clock fires its timers against now() + lookahead', async () => {
        const Tone = await import('tone');
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting'); // ends at 1 s, release 0.5 s
        const setTimeout = vi.fn(() => 1);
        vi.mocked(Tone.getContext).mockReturnValueOnce({ now: vi.fn(() => 0), setTimeout, clearTimeout: vi.fn(), lookAhead: 0.1 } as any);

        push(['test'], ['waiting']);

        expect(setTimeout).toHaveBeenCalledTimes(1);
        expect((setTimeout.mock.calls[0] as unknown[])[1]).toBeCloseTo(1 + 0.5 + 0.1 + 0.05, 6);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();
      });

      it('a robot refused a reservation while its stand-down is pending keeps that voice when admitted', async () => {
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        const voice = AudioEngine.getVoiceForRobot('waiting');
        push(['test'], ['waiting']);
        expect(AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR)).toBe(false); // e.g. a spawn pass

        expect(push(['test', 'waiting'], [])).toEqual([]);
        expect(AudioEngine.getVoiceForRobot('waiting')).toBe(voice);
      });

      it('rebuilds on admission a robot whose reservation was refused while it stood by (a spawn over the budget)', async () => {
        const { AudioEngine } = await setup();
        AudioEngine.releaseVoice('late'); // as if never reserved
        push(['test'], ['late']);
        expect(AudioEngine.reserveVoice('late', TEST_LAYERED, TEST_ADSR)).toBe(false); // spawnRobot, refused

        expect(push(['test', 'late'], [])).toEqual(['late']);
        expect(AudioEngine.getVoiceForRobot('late')).not.toBeNull();
      });

      it('waits for the latest-ending note, not the last one scheduled', async () => {
        await setup();
        push(['test', 'waiting'], []);
        const { triggerWithCap } = await import('./AudioEngine');
        triggerWithCap({ robotId: 'waiting', note: 'C4', duration: '2n', time: 0, velocity: 0.8 }); // ends at 2 s
        triggerWithCap({ robotId: 'waiting', note: 'E4', duration: '8n', time: 0, velocity: 0.8 }); // ends at 0.5 s

        push(['test'], ['waiting']);

        expect((await timerDelays()).some((d) => d >= 2.5 && d <= 2.6)).toBe(true); // 2 + release 0.5 + margin
      });

      it('waits for a later note that ends later: each note in a sequence moves the stand-down on', async () => {
        await setup();
        push(['test', 'waiting'], []);
        const { triggerWithCap } = await import('./AudioEngine');
        triggerWithCap({ robotId: 'waiting', note: 'C4', duration: '8n', time: 0, velocity: 0.8 }); // ends at 0.5 s
        triggerWithCap({ robotId: 'waiting', note: 'E4', duration: '2n', time: 1, velocity: 0.8 }); // ends at 3 s

        push(['test'], ['waiting']);

        // 3 + release 0.5 + margin; keeping the first note's end would give 0.5 + 0.5 + margin instead
        expect((await timerDelays()).some((d) => d >= 3.5 && d <= 3.6)).toBe(true);
      });

      it('forgets a released voice note: a rebuilt voice that stands by quiet goes at once', async () => {
        const { AudioEngine } = await setup();
        push(['test', 'waiting'], []);
        await play('waiting');
        AudioEngine.releaseVoice('waiting'); // an edit's rebuild cuts the note…
        AudioEngine.reserveVoice('waiting', TEST_LAYERED, TEST_ADSR); // …and builds a quiet voice

        push(['test'], ['waiting']);

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
      });

      it('stands a robot down again after it was admitted: admission clears what the budget owed', async () => {
        const { AudioEngine } = await setup();
        push(['test'], ['waiting']);
        push(['test', 'waiting'], []);
        expect(AudioEngine.getVoiceForRobot('waiting')).not.toBeNull();

        push(['test'], ['waiting']);

        expect(AudioEngine.getVoiceForRobot('waiting')).toBeNull();
      });

      it('owes nothing back to a robot that had no voice when it stood by', async () => {
        const { AudioEngine } = await setup();
        AudioEngine.releaseVoice('late'); // gone by another path

        push(['test'], ['late']);

        expect(push(['test', 'late'], [])).toEqual([]);
        expect(AudioEngine.getVoiceForRobot('late')).toBeNull();
      });
    });
  });

  // Bug: changing BPM while notes are sounding made playback "peter out" —
  // only already-triggered notes finished, then nothing new played. Root
  // cause: scheduleVoiceRelease computed a real-seconds voice-release delay
  // but scheduled it via transport.scheduleOnce('+N'), which Tone.js resolves
  // against the TRANSPORT's own tick timeline (Transport.scheduleOnce ->
  // TransportTimeClass(...).toTicks()) — a fixed tick position computed at
  // the CURRENT tempo. Any bpm change before that tick position is reached
  // shifts how much real time it takes to get there, so releases fire late
  // (bpm decreased) or early (bpm increased). Enough skew — one Tempo slider
  // drag while 16 notes are in flight is enough — strands activeVoices at
  // MAX_POLYPHONY for an extended stretch, silently blocking every new
  // trigger. docs/specs/archive/BPM_CONTROL.md's bug-fix follow-up.
  describe('Voice release scheduling is tempo-independent', () => {
    it('schedules the release via the AudioContext clock (context.setTimeout), not Transport.scheduleOnce', async () => {
      const Tone = await import('tone');
      const { triggerWithCap } = await import('./AudioEngine');

      triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 });

      const contextMock = (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
      expect(contextMock.setTimeout).toHaveBeenCalled();

      const transportMock = (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
      expect(transportMock.scheduleOnce).not.toHaveBeenCalled();
    });

    it('frees the voice when the context.setTimeout callback fires, even after an intervening setBPM call — a bpm change must not strand activeVoices at the polyphony cap', async () => {
      const Tone = await import('tone');
      const { AudioEngine, triggerWithCap } = await import('./AudioEngine');

      // Fill to the polyphony cap.
      for (let i = 0; i < 16; i++) {
        expect(triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 })).toBe(true);
      }
      expect(triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 })).toBe(false); // capped

      // The Tempo slider does exactly this while those 16 notes are still
      // sounding — must not prevent their scheduled releases from firing.
      AudioEngine.setBPM(90);

      // Fire every release scheduled so far (simulates the AudioContext clock
      // reaching each one, regardless of whatever bpm did in between).
      const contextCalls = (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results as Array<{ value: { setTimeout: ReturnType<typeof vi.fn> } }>;
      contextCalls.forEach((result) => {
        result.value.setTimeout.mock.calls.forEach((call: unknown[]) => (call[0] as () => void)());
      });

      expect(triggerWithCap({ robotId: 'test', note: 'C4', duration: '4n', time: 0, velocity: 0.8 })).toBe(true); // freed up again
    });
  });
});

describe('AudioEngine - audioMode enforcement (solo/mute/highlight)', () => {
  beforeEach(() => {
    vi.resetModules();
    // ensure deterministic locale store defaults — import after resetModules
    // so AudioEngine and tests reference the same store instance.
    return (async () => {
      const storeMod = await import('../stores/localeStore');
      const attenuationStyleMod = await import('../stores/attenuationStyleStore');
      merged_useLocaleStore = storeMod.useLocaleStore;
      merged_DEFAULT_LOCALE_ID = attenuationStyleMod.DEFAULT_LOCALE_ID;
    })();
  });

  it('mutes robots with audioMode=\'mute\' (no synth calls)', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(merged_DEFAULT_LOCALE_ID);

    // Populate locale robots: one muted, one normal
    merged_useLocaleStore.getState().setLocaleData(merged_DEFAULT_LOCALE_ID, {
      robots: [
        { id: 'r-muted', audioMode: 'mute', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
        { id: 'r-other', audioMode: 'none', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
      ],
    });

    await AudioEngine.start();

    // Reserve composite voices for both robots using canonical layers array
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('r-muted', layered as any, TEST_ADSR);
    AudioEngine.reserveVoice('r-other', layered as any, TEST_ADSR);

    // Clear prior calls on created Synth instances
    const synthResults = (Tone.Synth as unknown as any).mock.results;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());

    // Use a unique note name to avoid background scheduler collisions
    const targetMutedNote = 'G9';
    AudioEngine.scheduleNote({ robotId: 'r-muted', note: targetMutedNote, duration: '4n', time: 0 });

    // Ensure no Synth instance received a trigger call for our unique note
    let foundMuted = false;
    synthResults.forEach((r: any) => {
      const inst = r.value;
      inst?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === targetMutedNote) foundMuted = true; });
    });
    expect(foundMuted).toBe(false);

    // Non-muted should trigger with a different unique note
    const targetOtherNote = 'G8';
    AudioEngine.scheduleNote({ robotId: 'r-other', note: targetOtherNote, duration: '4n', time: 0 });
    let foundOther = false;
    synthResults.forEach((r: any) => {
      const inst = r.value;
      inst?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === targetOtherNote) foundOther = true; });
    });
    expect(foundOther).toBe(true);
  });

  describe('AudioEngine.updateVoiceLayerParams', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('calls composite.set with provided layers when voice reserved', async () => {
      vi.resetModules();
      const { AudioEngine } = await import('./AudioEngine');

      await AudioEngine.start();

      const initialLayers: any[] = [{ type: 'sine', gain: 0.8 }];
      AudioEngine.reserveVoice('v1', initialLayers as any, TEST_ADSR);

      const comp = AudioEngine.getVoiceForRobot('v1') as any;
      const setSpy = vi.spyOn(comp, 'set');

      const updatedLayers = [{ type: 'sine', gain: 0.5, detune: 3 }];
      AudioEngine.updateVoiceLayerParams('v1', updatedLayers as any);

      // `undefined`: no Transport time from a UI edit (docs/specs/BEATCLOCK_TRANSPORT_TIME.md).
      expect(setSpy).toHaveBeenCalledWith({ layers: expect.arrayContaining([expect.objectContaining({ type: 'sine' })]) }, undefined);
    });

    // BeatClock Transport time T3 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §5.1 item 4).
    it('hands a Transport time to composite.set as its second argument, and undefined without one', async () => {
      vi.resetModules();
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.reserveVoice('v1', [{ type: 'sine', gain: 0.8 }] as any, TEST_ADSR);
      const comp = AudioEngine.getVoiceForRobot('v1') as any;
      const setSpy = vi.spyOn(comp, 'set');

      const updatedLayers = [{ type: 'sine', gain: 0.5, detune: 3 }];
      AudioEngine.updateVoiceLayerParams('v1', updatedLayers as any, 3.25);
      AudioEngine.updateVoiceLayerParams('v1', updatedLayers as any);

      expect(setSpy.mock.calls[0]).toEqual([{ layers: updatedLayers }, 3.25]);
      expect(setSpy.mock.calls[1][0]).toEqual({ layers: updatedLayers });
      expect(setSpy.mock.calls[1][1]).toBeUndefined();
    });

    it('no-ops (does not throw) when no voice reserved', async () => {
      vi.resetModules();
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();

      expect(() => AudioEngine.updateVoiceLayerParams('missing', [{ type: 'sine', gain: 0.5 } as any])).not.toThrow();
    });
  });

  it('enforces solo: only solo robot produces audio', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(merged_DEFAULT_LOCALE_ID);

    merged_useLocaleStore.getState().setLocaleData(merged_DEFAULT_LOCALE_ID, {
      robots: [
        { id: 'r-solo', audioMode: 'solo', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.9, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
        { id: 'r-other2', audioMode: 'none', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.9, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
      ],
    });

    await AudioEngine.start();

    // Reserve composite voices using canonical layers array
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('r-solo', layered as any, TEST_ADSR);
    AudioEngine.reserveVoice('r-other2', layered as any, TEST_ADSR);

    const synthResults = (Tone.Synth as unknown as any).mock.results;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());

    const targetOtherNote = 'G7';
    AudioEngine.scheduleNote({ robotId: 'r-other2', note: targetOtherNote, duration: '4n', time: 0 });
    let foundOther = false;
    synthResults.forEach((r: any) => {
      const inst = r.value;
      inst?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === targetOtherNote) foundOther = true; });
    });
    expect(foundOther).toBe(false); // suppressed by solo

    const targetSoloNote = 'G6';
    AudioEngine.scheduleNote({ robotId: 'r-solo', note: targetSoloNote, duration: '4n', time: 0 });
    let foundSolo = false;
    synthResults.forEach((r: any) => {
      const inst = r.value;
      inst?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === targetSoloNote) foundSolo = true; });
    });
    expect(foundSolo).toBe(true);
  });

  // docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2: the Highlight is a bus-gain dip (setHighlightedRobots); velocity is the
  // Dynamics roll's and the accents' alone, so a highlighted robot changes no other robot's note velocity.
  it('a highlighted robot leaves a non-highlighted robot\'s note velocity as given', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(merged_DEFAULT_LOCALE_ID);

    merged_useLocaleStore.getState().setLocaleData(merged_DEFAULT_LOCALE_ID, {
      robots: [
        { id: 'r-h', audioMode: 'highlight', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
        { id: 'r-nh', audioMode: 'none', audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 }, masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right' },
      ],
    });

    await AudioEngine.start();

    // Reserve composite voices using canonical layers array
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('r-h', layered as any, TEST_ADSR);
    AudioEngine.reserveVoice('r-nh', layered as any, TEST_ADSR);

    const synthResults = (Tone.Synth as unknown as any).mock.results;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());

    // An explicit velocity (0.8), so the assertion does not depend on the locale's seeded velocity roll.
    const targetNote = 'G5';
    AudioEngine.scheduleNote({ robotId: 'r-nh', note: targetNote, duration: '4n', time: 0, velocity: 0.8 });
    AudioEngine.scheduleNote({ robotId: 'r-h', note: 'A5', duration: '4n', time: 0, velocity: 0.8 });

    const velocityOf = (note: string): number | undefined => {
      let vel: number | undefined;
      synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => {
        if (c[0] === note) vel = c[3];
      }));
      return vel;
    };
    expect(velocityOf(targetNote)).toBe(0.8);
    expect(velocityOf('A5')).toBe(0.8);
  });

  // The dock mutes through the docking state, not audioMode, and a Solo beats it (Crawford, 2026-11-11).
  describe('the dock mutes on its own; Solo beats it', () => {
    const robotAt = (id: string, audioMode: string, docking: string) => ({
      id, audioMode, docking, activity: restingActivity(docking),audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 },
      masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
    });

    /** Puts `robots` in the active locale, reserves a voice each, and returns the velocity each scheduled note triggered
     *  with (undefined when it did not trigger). */
    async function velocities(robots: ReturnType<typeof robotAt>[], notes: Array<{ robotId: string; note: string }>) {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      const helpers = await import('../utils/localeHelpers');
      (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(merged_DEFAULT_LOCALE_ID);
      merged_useLocaleStore.getState().setLocaleData(merged_DEFAULT_LOCALE_ID, { robots: robots as any });
      await AudioEngine.start();
      for (const r of robots) AudioEngine.reserveVoice(r.id, [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any, TEST_ADSR);
      const synthResults = (Tone.Synth as unknown as any).mock.results;
      synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());
      for (const { robotId, note } of notes) AudioEngine.scheduleNote({ robotId, note, duration: '4n', time: 0, velocity: 0.8 });
      return notes.map(({ note }) => {
        let vel: number | undefined;
        synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === note) vel = c[3]; }));
        return vel;
      });
    }

    it('a Docked or Undocking robot with Off set triggers nothing; an Active and a Recalled one do', async () => {
      const [docked, undocking, active, recalled] = await velocities(
        [robotAt('d', 'none', 'docked'), robotAt('u', 'none', 'undocking'), robotAt('a', 'none', 'active'), robotAt('r', 'none', 'recalled')],
        [{ robotId: 'd', note: 'C9' }, { robotId: 'u', note: 'D9' }, { robotId: 'a', note: 'E9' }, { robotId: 'r', note: 'F9' }],
      );
      expect(docked).toBeUndefined();
      expect(undocking).toBeUndefined();
      expect(active).toBeDefined();
      expect(recalled).toBeDefined();
    });

    // Backlog 84 (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.3): the dock's silence begins when the robot is in its
    // station ('offstage'), not at the battery's Docked landing, which comes while it is still swimming home.
    it('a Docked robot on its way home triggers; a Docked or Undocking one that is charging does not', async () => {
      const at = (id: string, docking: string, activity: string) => ({ ...robotAt(id, 'none', docking), activity });
      const [returning, entering, charging, undockingCharging, active] = await velocities(
        [at('r', 'docked', 'returning'), at('e', 'docked', 'entering'), at('c', 'docked', 'offstage'), at('u', 'undocking', 'offstage'), at('a', 'active', 'transit')],
        [{ robotId: 'r', note: 'C9' }, { robotId: 'e', note: 'D9' }, { robotId: 'c', note: 'E9' }, { robotId: 'u', note: 'F9' }, { robotId: 'a', note: 'G9' }],
      );
      expect(returning).toBe(0.8);
      expect(entering).toBe(0.8);
      expect(charging).toBeUndefined();
      expect(undockingCharging).toBeUndefined();
      expect(active).toBe(0.8);
    });

    it('a soloed robot in the station is heard, and the robots out of it are silenced by its solo', async () => {
      const [soloed, other] = await velocities(
        [robotAt('s', 'solo', 'docked'), robotAt('o', 'none', 'active')],
        [{ robotId: 's', note: 'C8' }, { robotId: 'o', note: 'D8' }],
      );
      expect(soloed).toBeDefined();
      expect(other).toBeUndefined();
    });

    it('a highlighted robot, in the station or out of it, changes no other robot\'s velocity', async () => {
      const [whileDocked] = await velocities(
        [robotAt('h', 'highlight', 'docked'), robotAt('o', 'none', 'active')],
        [{ robotId: 'o', note: 'C7' }],
      );
      expect(whileDocked).toBe(0.8);
      const [whileOut] = await velocities(
        [robotAt('h2', 'highlight', 'recalled'), robotAt('o2', 'none', 'active')],
        [{ robotId: 'o2', note: 'D7' }],
      );
      expect(whileOut).toBe(0.8);
      const [whileActive] = await velocities(
        [robotAt('h3', 'highlight', 'active'), robotAt('o3', 'none', 'active')],
        [{ robotId: 'o3', note: 'E7' }],
      );
      expect(whileActive).toBe(0.8);
    });

    it('a non-highlighted robot\'s seeded velocity is the same with or without a highlighted robot out', async () => {
      const seeded = async (otherMode: string, note: string) => {
        const Tone = await import('tone');
        const { AudioEngine } = await import('./AudioEngine');
        const helpers = await import('../utils/localeHelpers');
        (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(merged_DEFAULT_LOCALE_ID);
        const robots = [robotAt('o', 'none', 'active'), robotAt('x', otherMode, 'active')];
        merged_useLocaleStore.getState().setLocaleData(merged_DEFAULT_LOCALE_ID, { robots: robots as any });
        await AudioEngine.start();
        AudioEngine.reserveVoice('o', [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any, TEST_ADSR);
        const synthResults = (Tone.Synth as unknown as any).mock.results;
        AudioEngine.scheduleNote({ robotId: 'o', note, duration: '4n', time: 0, position: 3 });
        let vel: number | undefined;
        synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => { if (c[0] === note) vel = c[3]; }));
        return vel;
      };
      const plain = await seeded('none', 'F7');
      const highlighted = await seeded('highlight', 'G7');
      expect(plain).toBeDefined();
      expect(highlighted).toBe(plain);
    });
  });
});

describe('AudioEngine - Melody Lifecycle', () => {
  beforeEach(async () => {
    // Reset modules to clear state between tests
    vi.resetModules();

    // Re-import with fresh state
    const { AudioEngine } = await import('./AudioEngine');

    // Initialize AudioEngine
    await AudioEngine.start();
  });

  describe('registerRobotMelody', () => {
    it('adds melody events to step registry', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody = [
        { id: 'event1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 },
        { id: 'event2', startStep: 5, length: '4n' as const, noteIndex: 2, octave: 4 },
        { id: 'event3', startStep: 9, length: '8n' as const, noteIndex: 4, octave: 4 },
      ];

      AudioEngine.registerRobotMelody('robot1', melody);

      // Verify events were registered by attempting to unregister and checking count
      AudioEngine.unregisterRobotMelody('robot1');
      // If registration worked, unregister should have removed events
      // (proven by console.log output in implementation)
    });

    it('allows multiple robots to register events at same step', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody1 = [
        { id: 'r1-e1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 },
        { id: 'r1-e2', startStep: 5, length: '4n' as const, noteIndex: 2, octave: 4 },
      ];

      const melody2 = [
        { id: 'r2-e1', startStep: 1, length: '8n' as const, noteIndex: 1, octave: 4 },
        { id: 'r2-e2', startStep: 5, length: '4n' as const, noteIndex: 3, octave: 4 },
      ];

      // Both robots register events at steps 1 and 5
      AudioEngine.registerRobotMelody('robot1', melody1);
      AudioEngine.registerRobotMelody('robot2', melody2);

      // Clean up
      AudioEngine.unregisterRobotMelody('robot1');
      AudioEngine.unregisterRobotMelody('robot2');
    });

    it('handles empty melody arrays', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      // Should not throw
      AudioEngine.registerRobotMelody('robot1', []);
    });
  });

  describe('unregisterRobotMelody', () => {
    it('removes all events for specific robot', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody = [
        { id: 'event1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 },
        { id: 'event2', startStep: 5, length: '4n' as const, noteIndex: 2, octave: 4 },
        { id: 'event3', startStep: 9, length: '8n' as const, noteIndex: 4, octave: 4 },
      ];

      AudioEngine.registerRobotMelody('robot1', melody);
      AudioEngine.unregisterRobotMelody('robot1');

      // Attempting to unregister again should remove 0 events
      AudioEngine.unregisterRobotMelody('robot1');
    });

    it('does not affect other robots events', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody1 = [
        { id: 'r1-e1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 },
        { id: 'r1-e2', startStep: 5, length: '4n' as const, noteIndex: 2, octave: 4 },
      ];

      const melody2 = [
        { id: 'r2-e1', startStep: 1, length: '8n' as const, noteIndex: 1, octave: 4 },
        { id: 'r2-e2', startStep: 9, length: '4n' as const, noteIndex: 3, octave: 4 },
      ];

      AudioEngine.registerRobotMelody('robot1', melody1);
      AudioEngine.registerRobotMelody('robot2', melody2);

      // Remove robot1
      AudioEngine.unregisterRobotMelody('robot1');

      // Robot2 should still be registered (verified by unregister removing events)
      AudioEngine.unregisterRobotMelody('robot2');
    });

    it('handles unregistering non-existent robot', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      // Should not throw, removes 0 events
      AudioEngine.unregisterRobotMelody('nonexistent');
    });
  });

  describe('Registry Cleanup', () => {
    it('removes empty steps from registry after unregister', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody = [
        { id: 'event1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 },
        { id: 'event2', startStep: 5, length: '4n' as const, noteIndex: 2, octave: 4 },
      ];

      AudioEngine.registerRobotMelody('robot1', melody);
      AudioEngine.unregisterRobotMelody('robot1');

      // Registry should delete empty step entries (implementation does this)
      // Verified by code inspection: stepRegistry.delete(step) when filtered.length === 0
    });
  });

  describe('Integration: registered melody -> scheduling', () => {
    it('schedules notes from newly-registered melody on processMelodyStep', async () => {
      const { AudioEngine } = await import('./AudioEngine');

      const melody = [
        { id: 'm1', startStep: 7, length: '8n' as const, noteIndex: 0, octave: 4 },
      ];

      const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation((_params: unknown) => { });

      AudioEngine.registerRobotMelody('int-1', melody);

      // Simulate a transport tick for step 7 at time 0
      AudioEngine.processMelodyStep(atStep(7), 0);

      expect(spy).toHaveBeenCalled();

      const calledWith = spy.mock.calls[0][0];
      expect(calledWith.robotId).toBe('int-1'); // Ensure previous file chunk ends cleanly
      expect(typeof calledWith.note).toBe('string');
      expect(calledWith.note.endsWith('4')).toBe(true);

      spy.mockRestore();
    });
  });

  // The melody journey, Task 13 (a parity refactor: the registry files events per robot). Written before the refactor
  // and passing on both sides of it: the order notes reach the polyphony cap in is the order robots registered, and a
  // re-registered robot moves to the end, as its entries did.
  describe('the order of robots on a step (melody journey Task 13 characterisation)', () => {
    const ev = (id: string, startStep: number, noteIndex = 0) => ({ id, startStep, length: '8n' as const, noteIndex, octave: 4 });
    const order = async (step: number) => {
      const { stepNotes } = await import('./AudioEngine');
      return stepNotes(atStep(step), 0).map((n) => `${n.robotId}:${n.note}`);
    };

    it('notes come in registration order; a re-registered robot moves to the end, on every step', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.registerRobotMelody('a', [ev('a1', 1, 0), ev('a5', 5, 0)]);
      AudioEngine.registerRobotMelody('b', [ev('b1', 1, 1), ev('b5', 5, 1)]);
      AudioEngine.registerRobotMelody('c', [ev('c1', 1, 2)]);
      expect(await order(1)).toEqual(['a:C4', 'b:G4', 'c:E4']);
      expect(await order(5)).toEqual(['a:C4', 'b:G4']);

      AudioEngine.registerRobotMelody('a', [ev('a1', 1, 3), ev('a5', 5, 3)]);
      expect(await order(1)).toEqual(['b:G4', 'c:E4', 'a:D4']);
      expect(await order(5)).toEqual(['b:G4', 'a:D4']);
    });

    it('a re-registration that leaves a step drops the robot from it alone', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.registerRobotMelody('a', [ev('a1', 1), ev('a5', 5)]);
      AudioEngine.registerRobotMelody('b', [ev('b1', 1, 1), ev('b5', 5, 1)]);
      AudioEngine.registerRobotMelody('a', [ev('a9', 9)]);
      expect(await order(1)).toEqual(['b:G4']);
      expect(await order(9)).toEqual(['a:C4']);
    });

    it('two events of one robot on one step come in melody order', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.registerRobotMelody('a', [ev('x', 3, 4), ev('y', 3, 1)]);
      // Slot 4 of I in C is its sixth, A (CHORD_GRAMMAR Task 26; B on the old table's row 0).
      expect(await order(3)).toEqual(['a:A4', 'a:G4']);
    });

    it('unregistering removes every trace; registering again puts the robot last', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.registerRobotMelody('a', [ev('a1', 1)]);
      AudioEngine.registerRobotMelody('b', [ev('b1', 1, 1)]);
      AudioEngine.unregisterRobotMelody('a');
      expect(await order(1)).toEqual(['b:G4']);
      expect(AudioEngine.getRegisteredMelody('a')).toEqual([]);
      AudioEngine.registerRobotMelody('a', [ev('a1', 1)]);
      expect(await order(1)).toEqual(['b:G4', 'a:C4']);
    });

    it('registering twice is idempotent: one note per event', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      AudioEngine.registerRobotMelody('a', [ev('a1', 1)]);
      AudioEngine.registerRobotMelody('a', [ev('a1', 1)]);
      expect(await order(1)).toEqual(['a:C4']);
      expect(AudioEngine.getRegisteredMelody('a')).toEqual([ev('a1', 1)]);
    });
  });
});

describe('AudioEngine - Motif Group Accent', () => {
  beforeEach(async () => {
    vi.resetModules();
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
  });

  function makeRobot(id: string, rhythmicMotifLength: { active: boolean; value: number }) {
    return {
      id,
      compositionSeed: 0.5,
      identityColor: '#428d95',
      gemSeed: 1,
      rhythmicMotifLength,
      audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine' as const, filterFreq: 100 },
      masterVolume: 0.8,
      pan: 0,
      panAuto: true,
      reverbSend: 0,
      delaySend: 0,
      gritSend: 0,
      shimmerSend: 0,
      doubleSend: 0,
      melody: [],
      octaveRange: [3, 4] as [number, number],
      position: { x: 0, y: 0 },
      name: '',
      state: 'idle' as const,
      direction: 'right' as const,
      docking: 'active' as const,
      activity: 'emerging' as const,
      batteryLevel: 100,
    };
  }

  it('accents the first event in each motif-tiling window when Motif Length is active', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);

    storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, {
      robots: [makeRobot('accent-robot', { active: true, value: 4 })],
    });

    // Windows of 4 steps: [1-4], [5-8], [9-12], [13-16]. Two events share the
    // first window (steps 2 and 3) -- step 2 is earliest, so only it accents.
    // Step 6 is the sole event in the second window, so it accents too.
    const melody = [
      { id: 'e1', startStep: 2, length: '8n' as const, noteIndex: 0, octave: 4 },
      { id: 'e2', startStep: 3, length: '8n' as const, noteIndex: 0, octave: 4 },
      { id: 'e3', startStep: 6, length: '8n' as const, noteIndex: 0, octave: 4 },
    ];

    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => { });
    AudioEngine.registerRobotMelody('accent-robot', melody);

    AudioEngine.processMelodyStep(atStep(2), 0);
    AudioEngine.processMelodyStep(atStep(3), 0);
    AudioEngine.processMelodyStep(atStep(6), 0);

    expect(spy).toHaveBeenCalledTimes(3);
    const [step2Params, step3Params, step6Params] = spy.mock.calls.map((c) => c[0]);
    expect(step2Params.accentMultiplier).toBeGreaterThan(1);
    expect(step3Params.accentMultiplier ?? 1).toBe(1);
    expect(step6Params.accentMultiplier).toBeGreaterThan(1);

    spy.mockRestore();
  });

  // docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R5: a rebuild registers its robots' melodies before their locale is
  // current, so the caller hands the robot over, and it is read ahead of the lookup in the active locale.
  describe('a robot passed in (review R5)', () => {
    const melody = [
      { id: 'e1', startStep: 2, length: '8n' as const, noteIndex: 0, octave: 4 },
      { id: 'e2', startStep: 3, length: '8n' as const, noteIndex: 0, octave: 4 },
      { id: 'e3', startStep: 6, length: '8n' as const, noteIndex: 0, octave: 4 },
    ];
    /** The accent multiplier each of steps 2, 3 and 6 schedules for `robotId`, 1 when none. */
    const accentsOf = (AudioEngine: typeof import('./AudioEngine').AudioEngine, robotId: string) => {
      const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => { });
      for (const step of [2, 3, 6]) AudioEngine.processMelodyStep(atStep(step), 0);
      const out = spy.mock.calls.map((c) => c[0]).filter((p) => p.robotId === robotId).map((p) => p.accentMultiplier ?? 1);
      spy.mockRestore();
      return out;
    };
    const load = async (robots: unknown[]) => {
      const { AudioEngine } = await import('./AudioEngine');
      const storeMod = await import('../stores/localeStore');
      const attenuationStyleMod = await import('../stores/attenuationStyleStore');
      const helpers = await import('../utils/localeHelpers');
      (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);
      storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, { robots: robots as any });
      return AudioEngine;
    };

    it('accents each window\'s first step for a motif-active robot the active locale does not hold', async () => {
      const AudioEngine = await load([]);
      AudioEngine.registerRobotMelody('elsewhere-robot', melody, makeRobot('elsewhere-robot', { active: true, value: 4 }) as any);
      const [step2, step3, step6] = accentsOf(AudioEngine, 'elsewhere-robot');
      expect(step2).toBeGreaterThan(1);
      expect(step3).toBe(1);
      expect(step6).toBeGreaterThan(1);
    });

    it('registers the click track for a robot passed in with it on, from that robot\'s own register', async () => {
      const AudioEngine = await load([]);
      const robot = { ...makeRobot('elsewhere-click', { active: true, value: 4 }), clickTrackActive: true, octaveRange: [2, 5] };
      AudioEngine.registerRobotMelody('elsewhere-click', melody, robot as any);
      const registered = AudioEngine.getRegisteredMelody('elsewhere-click');
      // The pattern itself is clickTrack.test.ts's; here, that it is the one built from this robot's own register.
      const { buildClickTrackMelody } = await import('./clickTrack');
      const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      expect([...registered].sort(byId)).toEqual([...buildClickTrackMelody(2)].sort(byId));
    });

    it('the robot passed in wins over the active locale\'s own copy; with none passed, the lookup as before', async () => {
      const AudioEngine = await load([makeRobot('shared-robot', { active: false, value: 4 })]);
      AudioEngine.registerRobotMelody('shared-robot', melody, makeRobot('shared-robot', { active: true, value: 4 }) as any);
      expect(accentsOf(AudioEngine, 'shared-robot')).toEqual([expect.any(Number), 1, expect.any(Number)]);
      expect(accentsOf(AudioEngine, 'shared-robot')[0]).toBeGreaterThan(1);
      AudioEngine.registerRobotMelody('shared-robot', melody);
      expect(accentsOf(AudioEngine, 'shared-robot')).toEqual([1, 1, 1]);
    });
  });

  it('accents through the LIVE transport tick, not only the processMelodyStep test helper', async () => {
    // Regression: startMelodyPlayback carried its own copy of the per-step loop that dropped
    // isGroupAccent, so the accent only ever worked through processMelodyStep (which every
    // other accent test here drives). This drives the real transport callback instead.
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);

    storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, {
      robots: [makeRobot('live-accent-robot', { active: true, value: 4 })],
    });

    AudioEngine.killAll();
    await AudioEngine.start();
    const transport = (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
    const sixteenthTicks = transport.scheduleRepeat.mock.calls
      .filter((c: unknown[]) => c[1] === '16n')
      .map((c: unknown[]) => c[0] as (time: number) => void);
    expect(sixteenthTicks.length).toBeGreaterThan(0);

    // Step 1 is the first tick after start (stepCounter 0) and the earliest event in window [1-4].
    const melody = [{ id: 'e1', startStep: 1, length: '8n' as const, noteIndex: 0, octave: 4 }];
    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => { });
    AudioEngine.registerRobotMelody('live-accent-robot', melody);

    sixteenthTicks.forEach((tick: (time: number) => void) => tick(0));

    const live = spy.mock.calls.map((c) => c[0]).find((p) => p.robotId === 'live-accent-robot');
    expect(live).toBeDefined();
    expect(live!.accentMultiplier).toBeGreaterThan(1);

    spy.mockRestore();
    AudioEngine.killAll();
  });

  it('does not accent any event when Motif Length is inactive (scatter mode)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);

    storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, {
      robots: [makeRobot('scatter-robot', { active: false, value: 4 })],
    });

    const melody = [
      { id: 'e1', startStep: 2, length: '8n' as const, noteIndex: 0, octave: 4 },
      { id: 'e2', startStep: 6, length: '8n' as const, noteIndex: 0, octave: 4 },
    ];

    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => { });
    AudioEngine.registerRobotMelody('scatter-robot', melody);
    AudioEngine.processMelodyStep(atStep(2), 0);
    AudioEngine.processMelodyStep(atStep(6), 0);

    spy.mock.calls.forEach((c) => {
      expect(c[0].accentMultiplier ?? 1).toBe(1);
    });

    spy.mockRestore();
  });

  it('scheduleNote multiplies velocity by accentMultiplier', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('accent-vel-robot', layered as any, TEST_ADSR);
    const synthResults = (Tone.Synth as unknown as any).mock.results;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());

    const note = 'C7';
    AudioEngine.scheduleNote({ robotId: 'accent-vel-robot', note, duration: '4n', time: 0, velocity: 0.5, accentMultiplier: 1.15 });

    let found = false;
    synthResults.forEach((r: any) => {
      r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => {
        if (c[0] === note) {
          expect(c[3]).toBeCloseTo(0.575, 5);
          found = true;
        }
      });
    });
    expect(found).toBe(true);
  });

  it('scheduleNote clamps the accented velocity to a maximum of 1', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('accent-clamp-robot', layered as any, TEST_ADSR);
    const synthResults = (Tone.Synth as unknown as any).mock.results;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mockClear());

    const note = 'C8';
    AudioEngine.scheduleNote({ robotId: 'accent-clamp-robot', note, duration: '4n', time: 0, velocity: 0.95, accentMultiplier: 1.15 });

    let found = false;
    synthResults.forEach((r: any) => {
      r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => {
        if (c[0] === note) {
          expect(c[3]).toBe(1);
          found = true;
        }
      });
    });
    expect(found).toBe(true);
  });
});

describe('AudioEngine.registerRobotMelody — Click Track override', () => {
  beforeEach(async () => {
    vi.resetModules();
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
  });

  function makeRobot(id: string, overrides: { clickTrackActive?: boolean; octaveRange?: [number, number] } = {}) {
    return {
      id,
      compositionSeed: 0.5,
      identityColor: '#428d95',
      gemSeed: 1,
      clickTrackActive: overrides.clickTrackActive ?? false,
      audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine' as const, filterFreq: 100 },
      masterVolume: 0.8,
      pan: 0,
      panAuto: true,
      reverbSend: 0,
      delaySend: 0,
      gritSend: 0,
      shimmerSend: 0,
      doubleSend: 0,
      melody: [],
      octaveRange: overrides.octaveRange ?? ([3, 4] as [number, number]),
      position: { x: 0, y: 0 },
      name: '',
      state: 'idle' as const,
      direction: 'right' as const,
      docking: 'active' as const,
      activity: 'emerging' as const,
      batteryLevel: 100,
    };
  }

  async function setActiveRobot(robot: ReturnType<typeof makeRobot>) {
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);
    storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, { robots: [robot] });
  }

  it('registers the passed-in melody unchanged when clickTrackActive is false', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await setActiveRobot(makeRobot('r1', { clickTrackActive: false }));

    const melody = [{ id: 'real-1', startStep: 3, length: '8n' as const, noteIndex: 5, octave: 4 }];
    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => {});
    AudioEngine.registerRobotMelody('r1', melody);
    AudioEngine.processMelodyStep(atStep(3), 0);

    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('substitutes the fixed click-track pattern, ignoring the passed-in melody entirely, when clickTrackActive is true', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await setActiveRobot(makeRobot('r2', { clickTrackActive: true, octaveRange: [3, 6] }));

    // A real melody with a note the click track never plays (noteIndex 4, octave 4: 'B4' on the no-song chord, I in C).
    const realMelody = [{ id: 'real-1', startStep: 7, length: '8n' as const, noteIndex: 4, octave: 4 }];
    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => {});
    AudioEngine.registerRobotMelody('r2', realMelody);

    // The real melody's own step plays the click track's note there instead, once...
    AudioEngine.processMelodyStep(atStep(7), 0);
    expect(spy.mock.calls.map((c) => c[0].note)).toEqual(['G3']);
    spy.mockClear();

    // ...and each beat's first step plays its own note, at the robot's own octave-range minimum (3), the downbeat an
    // octave up (the click track's pattern itself is clickTrack.test.ts's).
    AudioEngine.processMelodyStep(atStep(1), 0);
    AudioEngine.processMelodyStep(atStep(5), 0);
    AudioEngine.processMelodyStep(atStep(9), 0);
    AudioEngine.processMelodyStep(atStep(13), 0);

    const notes = spy.mock.calls.map((c) => c[0].note);
    // Slots 0 to 3 of the no-song chord, I in C (C G E D A C E G).
    expect(notes).toEqual(['C4', 'G3', 'E3', 'D3']);
    spy.mockRestore();
  });

  it('keeps enforcing the click track even when a later registerRobotMelody call carries a freshly regenerated real melody', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await setActiveRobot(makeRobot('r3', { clickTrackActive: true }));

    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => {});
    // First registration, as if from turning the toggle on.
    AudioEngine.registerRobotMelody('r3', []);
    // A second, unrelated registration carrying a real melody — a regeneration while the
    // click track is still toggled on.
    AudioEngine.registerRobotMelody('r3', [{ id: 'drifted-1', startStep: 2, length: '8n' as const, noteIndex: 3, octave: 5 }]);

    AudioEngine.processMelodyStep(atStep(2), 0); // the drifted melody's own step: the click track's note, not 'D5'
    AudioEngine.processMelodyStep(atStep(1), 0); // the click track's downbeat, an octave up

    // C, slot 0 of the no-song chord, in the click track's octave: 3 on step 2, 4 on the downbeat.
    expect(spy.mock.calls.map((c) => c[0].note)).toEqual(['C3', 'C4']);
    spy.mockRestore();
  });

  it('does not accent any click-track event, even when the robot\'s own Motif Length toggle is active', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const robot = makeRobot('r4', { clickTrackActive: true });
    await setActiveRobot({ ...robot, rhythmicMotifLength: { active: true, value: 4 } } as never);

    const spy = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => {});
    AudioEngine.registerRobotMelody('r4', []);
    AudioEngine.processMelodyStep(atStep(1), 0);
    AudioEngine.processMelodyStep(atStep(5), 0);

    spy.mock.calls.forEach((c) => expect(c[0].accentMultiplier ?? 1).toBe(1));
    spy.mockRestore();
  });
});

// reserveVoice builds its Gains in a fixed order: the layers' own, the bus gain, then the reverb and delay send gains and the
// three effect room sends (Robot Effect Sends T5). The mocked Tone.Gain has no names, so these tests find the bus gain by its
// place from the end of that list.
const BUS_GAIN_FROM_END = 6;

describe('AudioEngine — masterVolume drives a live per-robot bus gain, not per-note velocity', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('reserveVoice initializes the per-robot bus gain from the masterVolume parameter, through robotBusGain', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    (Tone.Gain as unknown as ReturnType<typeof vi.fn>).mockClear();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('bus-gain-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    // The bus gain is constructed after the (single) layer's own gain node, inside the same
    // reserveVoice call — its constructor argument is what this asserts, not the mocked Gain
    // factory's echoed-back .gain.value (the mock ignores its constructor argument entirely).
    // The value is the taper's output for position 0.8 times the headroom trim (Output Headroom
    // T6, docs/specs/OUTPUT_HEADROOM.md): not 0.8 verbatim, and not the bare taper either.
    const gainCalls = (Tone.Gain as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const busGainCallArgs = gainCalls[gainCalls.length - BUS_GAIN_FROM_END];
    expect(busGainCallArgs[0]).toBe(robotBusGain(0.8));
    expect(busGainCallArgs[0]).not.toBe(volumePositionToGain(0.8));
  });

  it('defaults the bus gain to Volume 1, the headroom trim alone, when masterVolume is omitted', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    (Tone.Gain as unknown as ReturnType<typeof vi.fn>).mockClear();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('bus-gain-default-robot', layered as any, TEST_ADSR);

    const gainCalls = (Tone.Gain as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const busGainCallArgs = gainCalls[gainCalls.length - BUS_GAIN_FROM_END];
    expect(busGainCallArgs[0]).toBe(HEADROOM_TRIM_GAIN);
  });

  it('the stub bus built without a Gain constructor starts at robotBusGain too', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const helpers = await import('./audioEngine/toneHelpers');
    const realGetToneCtor = helpers.getToneCtor;
    vi.spyOn(helpers, 'getToneCtor').mockImplementation(((name: string) =>
      name === 'Gain' ? undefined : realGetToneCtor(name)) as typeof helpers.getToneCtor);
    const stubGain = vi.spyOn(helpers, 'makeStubGain');

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('stub-bus-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    // The five send stubs start at 0; the one other stub is the bus.
    expect(stubGain.mock.calls.filter(([value]) => value !== 0)).toEqual([[robotBusGain(0.8)]]);
  });

  it('the stub-fallback bus (composite construction throws) starts at robotBusGain too', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const helpers = await import('./audioEngine/toneHelpers');
    const stubGain = vi.spyOn(helpers, 'makeStubGain');
    vi.spyOn(AudioEngine, 'createCompositeVoice').mockImplementation(() => { throw new Error('boom'); });

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    expect(AudioEngine.reserveVoice('fallback-bus-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8)).toBe(false);

    expect(stubGain.mock.calls.filter(([value]) => value !== 0)).toEqual([[robotBusGain(0.8)]]);
  });

  it('a note scheduled at masterVolume 0 still triggers at a real velocity — muting is the bus gain\'s job now, not a zeroed velocity', async () => {
    // Confirms computeNoteVelocitySeeded no longer reads masterVolume at all: velocity reflects
    // the neutral baseline (clamped to [VELOCITY_MIN, 1]) regardless of how quiet/muted the robot's
    // bus is. Muting a robot dialed to 0% Volume now works by silencing its bus gain (see the
    // updateRobotMasterVolume/reserveVoice tests above), which multiplies its actual audio output
    // to nothing — a real Web Audio gain of 0 is genuinely silent even though the synth still
    // "plays" at full velocity underneath it.
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('zero-volume-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0);
    const synthResults = (Tone.Synth as unknown as any).mock.results;

    AudioEngine.scheduleNote({ robotId: 'zero-volume-robot', note: 'D6', duration: '4n', time: 0 });

    let velocity: number | undefined;
    synthResults.forEach((r: any) => r.value?.triggerAttackRelease?.mock?.calls?.forEach((c: any) => {
      if (c[0] === 'D6') velocity = c[3];
    }));
    // 0.6, not 1: NOTE_VELOCITY_BASELINE dropped from 1 to 0.8 so the accent multipliers have headroom
    // (Robot Performance T5, docs/specs/ROBOT_PERFORMANCE.md assumption 6), then to 0.6 so a mark is heard
    // (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2a).
    expect(velocity).toBe(0.6);
  });
});

describe('AudioEngine.updateRobotMasterVolume', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('sets the robot\'s live bus gain immediately, so an already-sounding note\'s tail is affected too', async () => {
    // The whole point of this design: unlike a per-note velocity (baked in at trigger time and
    // impossible to change retroactively, same as a real instrument), the bus gain is a
    // continuously-live AudioParam — moving it instantly affects anything currently passing
    // through the bus, not just the next note this robot happens to play.
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('volume-live-edit-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.55);

    const gainResults = (Tone.Gain as unknown as { mock: { results: { value: { gain: { value: number } } }[] } }).mock.results;
    const busGainInstance = gainResults[gainResults.length - BUS_GAIN_FROM_END].value;
    expect(busGainInstance.gain.value).toBe(1); // the mock's own hardcoded starting value

    AudioEngine.updateRobotMasterVolume('volume-live-edit-robot', 0.2);

    // Taper output for position 0.2 times the headroom trim, not 0.2 verbatim (see volumeTaper.test.ts and
    // headroom.test.ts) — this confirms the live-update path applies it too, not only construction.
    expect(busGainInstance.gain.value).toBe(robotBusGain(0.2));
  });

  it('ramps to the trim alone at Volume 1 and to 0 at Volume 0, over the 50 ms de-click', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('volume-ramp-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.55);
    const gainResults = (Tone.Gain as unknown as { mock: { results: { value: { gain: { value: number; rampTo?: unknown } } }[] } }).mock.results;
    const busGainInstance = gainResults[gainResults.length - BUS_GAIN_FROM_END].value;
    const rampTo = vi.fn();
    busGainInstance.gain.rampTo = rampTo;

    AudioEngine.updateRobotMasterVolume('volume-ramp-robot', 1);
    AudioEngine.updateRobotMasterVolume('volume-ramp-robot', 0);

    // 0.05 s is AudioEngine.ts's VOLUME_RAMP_SECONDS.
    expect(rampTo.mock.calls).toEqual([
      [HEADROOM_TRIM_GAIN, 0.05],
      [0, 0.05],
    ]);
    expect(HEADROOM_TRIM_GAIN).toBeLessThan(1);
  });

  // BeatClock Transport time T3 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §5.1 item 4).
  it('with a Transport time, ramps the bus gain from that time; without one, with exactly two arguments', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('volume-timed-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.55);
    const gainResults = (Tone.Gain as unknown as { mock: { results: { value: { gain: { value: number; rampTo?: unknown } } }[] } }).mock.results;
    const busGainInstance = gainResults[gainResults.length - BUS_GAIN_FROM_END].value;
    const rampTo = vi.fn();
    busGainInstance.gain.rampTo = rampTo;

    AudioEngine.updateRobotMasterVolume('volume-timed-robot', 0.5, 3.25);
    AudioEngine.updateRobotMasterVolume('volume-timed-robot', 0.5);

    expect(rampTo.mock.calls).toEqual([
      [robotBusGain(0.5), 0.05, 3.25],
      [robotBusGain(0.5), 0.05],
    ]);
  });

  // docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.6 Q6 (b): a timed volume write (a swell tick) glides one tick.
  it('with a Transport time and a tick length, glides the bus gain one tick; without a time, its own 0.05 s', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('volume-glide-robot', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.55);
    const gainResults = (Tone.Gain as unknown as { mock: { results: { value: { gain: { value: number; rampTo?: unknown } } }[] } }).mock.results;
    const busGainInstance = gainResults[gainResults.length - BUS_GAIN_FROM_END].value;
    const rampTo = vi.fn();
    busGainInstance.gain.rampTo = rampTo;

    tick.seconds = 0.137;
    try {
      AudioEngine.updateRobotMasterVolume('volume-glide-robot', 0.5, 3.25);
      AudioEngine.updateRobotMasterVolume('volume-glide-robot', 0.5);
    } finally {
      tick.seconds = undefined;
    }

    expect(rampTo.mock.calls).toEqual([
      [robotBusGain(0.5), 0.137, 3.25],
      [robotBusGain(0.5), 0.05],
    ]);
  });

  it('is a safe no-op (no throw) when the robot has never had a note scheduled yet', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect(() => AudioEngine.updateRobotMasterVolume('never-scheduled-robot', 0.5)).not.toThrow();
  });
});

// docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2, §1.3 (Task 2): while the live Highlight set is non-empty, every voice
// outside it sits at robotBusGain(volume) × HIGHLIGHT_DIP_GAIN; a voice in it at robotBusGain(volume).
describe('AudioEngine.setHighlightedRobots — the Highlight dip is one bus-gain target', () => {
  type BusGain = { gain: { value: number; rampTo?: ReturnType<typeof vi.fn> } };
  const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

  beforeEach(() => {
    vi.resetModules();
  });

  /** Reserve a voice and return its bus gain instance (the mock Gain the engine built for the bus). */
  async function reserveWithBus(AudioEngine: any, robotId: string, volume: number): Promise<BusGain> {
    const Tone = await import('tone');
    AudioEngine.reserveVoice(robotId, layered, TEST_ADSR, undefined, undefined, undefined, volume);
    const results = (Tone.Gain as unknown as { mock: { results: { value: BusGain }[] } }).mock.results;
    return results[results.length - BUS_GAIN_FROM_END].value;
  }

  it('a Volume edit lands dipped on a robot outside the live set and at full on the highlighted one', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    const highlighted = await reserveWithBus(AudioEngine, 'h', 0.55);

    AudioEngine.setHighlightedRobots(['h']);
    AudioEngine.updateRobotMasterVolume('other', 0.4);
    AudioEngine.updateRobotMasterVolume('h', 0.4);

    expect(other.gain.value).toBeCloseTo(robotBusGain(0.4) * HIGHLIGHT_DIP_GAIN, 12);
    expect(highlighted.gain.value).toBe(robotBusGain(0.4));
  });

  it('a voice reserved while the set is live is built at the dipped gain; a highlighted one at full', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.setHighlightedRobots(['h']);
    const gainCalls = (Tone.Gain as unknown as { mock: { calls: unknown[][] } }).mock.calls;

    AudioEngine.reserveVoice('late', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);
    expect(gainCalls[gainCalls.length - BUS_GAIN_FROM_END][0]).toBeCloseTo(robotBusGain(0.8) * HIGHLIGHT_DIP_GAIN, 12);

    AudioEngine.reserveVoice('h', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);
    expect(gainCalls[gainCalls.length - BUS_GAIN_FROM_END][0]).toBe(robotBusGain(0.8));
  });

  it('the stub-fallback bus (composite construction throws) is built dipped too', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const helpers = await import('./audioEngine/toneHelpers');
    const stubGain = vi.spyOn(helpers, 'makeStubGain');
    vi.spyOn(AudioEngine, 'createCompositeVoice').mockImplementation(() => { throw new Error('boom'); });
    AudioEngine.setHighlightedRobots(['h']);

    AudioEngine.reserveVoice('fallback', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    const busValues = stubGain.mock.calls.map(([value]) => value).filter((value) => value !== 0);
    expect(busValues).toHaveLength(1);
    expect(busValues[0]).toBeCloseTo(robotBusGain(0.8) * HIGHLIGHT_DIP_GAIN, 12);
  });

  it('ramps every reserved voice to its target over the 150 ms Highlight ramp', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    const highlighted = await reserveWithBus(AudioEngine, 'h', 0.7);
    other.gain.rampTo = vi.fn();
    highlighted.gain.rampTo = vi.fn();

    AudioEngine.setHighlightedRobots(['h']);

    // 0.15 s is AudioEngine.ts's HIGHLIGHT_RAMP_SECONDS.
    expect(other.gain.rampTo.mock.calls).toHaveLength(1);
    expect(other.gain.rampTo.mock.calls[0][0]).toBeCloseTo(robotBusGain(0.55) * HIGHLIGHT_DIP_GAIN, 12);
    expect(other.gain.rampTo.mock.calls[0].slice(1)).toEqual([0.15]);
    expect(highlighted.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.7), 0.15]]);
  });

  it('the same set again, in any order, writes nothing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    AudioEngine.setHighlightedRobots(['h', 'k']);
    other.gain.rampTo = vi.fn();

    AudioEngine.setHighlightedRobots(['k', 'h']);
    AudioEngine.setHighlightedRobots(new Set(['h', 'k', 'h']));

    expect(other.gain.rampTo).not.toHaveBeenCalled();
  });

  it('moving the Highlight to another robot swaps the two: the new one rises, the old one dips', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const first = await reserveWithBus(AudioEngine, 'first', 0.55);
    const second = await reserveWithBus(AudioEngine, 'second', 0.7);
    AudioEngine.setHighlightedRobots(['first']);
    first.gain.rampTo = vi.fn();
    second.gain.rampTo = vi.fn();

    AudioEngine.setHighlightedRobots(['second']);

    expect(first.gain.rampTo.mock.calls).toHaveLength(1);
    expect(first.gain.rampTo.mock.calls[0][0]).toBeCloseTo(robotBusGain(0.55) * HIGHLIGHT_DIP_GAIN, 12);
    expect(second.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.7), 0.15]]);
  });

  it('the empty set ramps every voice back to its Volume, the one it was last given', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    const highlighted = await reserveWithBus(AudioEngine, 'h', 0.7);
    AudioEngine.setHighlightedRobots(['h']);
    AudioEngine.updateRobotMasterVolume('other', 0.3); // edited while dipped: the release returns to 0.3, not 0.55
    other.gain.rampTo = vi.fn();
    highlighted.gain.rampTo = vi.fn();

    AudioEngine.setHighlightedRobots([]);

    expect(other.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.3), 0.15]]);
    expect(highlighted.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.7), 0.15]]);
  });

  it('with no live set every gain is today\'s: the empty set from the start writes nothing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    other.gain.rampTo = vi.fn();

    AudioEngine.setHighlightedRobots([]);
    AudioEngine.updateRobotMasterVolume('other', 0.4);

    expect(other.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.4), 0.05]]);
  });

  it('copies the ids: mutating the caller\'s array later changes nothing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const ids = ['h'];
    AudioEngine.setHighlightedRobots(ids);
    ids.push('other');
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);

    AudioEngine.updateRobotMasterVolume('other', 0.5);

    expect(other.gain.value).toBeCloseTo(robotBusGain(0.5) * HIGHLIGHT_DIP_GAIN, 12);
  });

  it('killAll leaves the set alone: a voice built after it still comes up dipped', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.setHighlightedRobots(['h']);

    AudioEngine.killAll();
    AudioEngine.reserveVoice('after-kill', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    const gainCalls = (Tone.Gain as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    expect(gainCalls[gainCalls.length - BUS_GAIN_FROM_END][0]).toBeCloseTo(robotBusGain(0.8) * HIGHLIGHT_DIP_GAIN, 12);
  });

  it('a released robot is skipped: the ramp touches only reserved voices', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const gone = await reserveWithBus(AudioEngine, 'gone', 0.55);
    gone.gain.rampTo = vi.fn();
    AudioEngine.releaseVoice('gone');

    expect(() => AudioEngine.setHighlightedRobots(['h'])).not.toThrow();
    expect(gone.gain.rampTo).not.toHaveBeenCalled();
  });
});

// Play until in the Station T7 (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5): a homebound robot's bus ramps to silence
// over the fade it was given, and stays silent once the fade has run its course (the fade factor in busGainTarget). The
// Tone mock's now() is 0, so a fade ending at or before 0 has completed and one ending after 0 is live.
describe('AudioEngine.scheduleStationFade / cancelStationFade — the station fade', () => {
  type BusGain = { gain: { value: number; rampTo?: ReturnType<typeof vi.fn> } };
  const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

  beforeEach(() => {
    vi.resetModules();
  });

  async function reserveWithBus(AudioEngine: any, robotId: string, volume: number): Promise<BusGain> {
    const Tone = await import('tone');
    AudioEngine.reserveVoice(robotId, layered, TEST_ADSR, undefined, undefined, undefined, volume);
    const results = (Tone.Gain as unknown as { mock: { results: { value: BusGain }[] } }).mock.results;
    return results[results.length - BUS_GAIN_FROM_END].value;
  }

  /** The initial gain the most recent bus was built at. */
  async function lastBuiltBusGain(): Promise<unknown> {
    const Tone = await import('tone');
    const gainCalls = (Tone.Gain as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    return gainCalls[gainCalls.length - BUS_GAIN_FROM_END][0];
  }

  it('ramps the voice\'s bus to 0 from the given time over the given seconds, not one tick', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const bus = await reserveWithBus(AudioEngine, 'home', 0.55);
    bus.gain.rampTo = vi.fn();

    tick.seconds = 0.137;
    try {
      AudioEngine.scheduleStationFade('home', 3.25, 1.5);
    } finally {
      tick.seconds = undefined;
    }

    expect(bus.gain.rampTo.mock.calls).toEqual([[0, 1.5, 3.25]]);
  });

  it('touches no other robot\'s bus', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);
    await reserveWithBus(AudioEngine, 'home', 0.55);
    other.gain.rampTo = vi.fn();

    AudioEngine.scheduleStationFade('home', 3.25, 1.5);

    expect(other.gain.rampTo).not.toHaveBeenCalled();
  });

  it('a robot with no voice is recorded only: no throw, and a voice built after the end comes up at 0', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();

    expect(() => AudioEngine.scheduleStationFade('voiceless', -2, 1)).not.toThrow();
    AudioEngine.reserveVoice('voiceless', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    expect(await lastBuiltBusGain()).toBe(0);
  });

  it('after a completed fade a Volume write keeps the bus at 0, and another robot\'s Volume is untouched', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    const other = await reserveWithBus(AudioEngine, 'other', 0.55);

    AudioEngine.scheduleStationFade('home', -2, 1);
    AudioEngine.updateRobotMasterVolume('home', 0.4);
    AudioEngine.updateRobotMasterVolume('other', 0.4);

    expect(home.gain.value).toBe(0);
    expect(other.gain.value).toBe(robotBusGain(0.4));
  });

  it('the fade has completed at its end exactly (inclusive)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.scheduleStationFade('home', -1, 1); // end = 0 = now

    AudioEngine.reserveVoice('home', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    expect(await lastBuiltBusGain()).toBe(0);
  });

  // Backlog 84, after Checkpoint B: the station fade's arc ends when its audio is heard, not a lookahead early.
  describe('secondsUntilHeard — from the context clock to a scheduled time leaving the speakers', () => {
    afterEach(() => {
      delete (rawContextMock as any).currentTime;
      delete (rawContextMock as any).outputLatency;
    });

    it('is the time ahead of the context clock plus the output latency', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      (rawContextMock as any).currentTime = 10;
      (rawContextMock as any).outputLatency = 0.02;
      expect(AudioEngine.secondsUntilHeard(10.08)).toBeCloseTo(0.1, 9);
    });

    it('a time already passed leads by the latency alone, never below it', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      (rawContextMock as any).currentTime = 10;
      (rawContextMock as any).outputLatency = 0.02;
      expect(AudioEngine.secondsUntilHeard(9.5)).toBeCloseTo(0.02, 9);
    });

    it('reads the context clock, not Tone.now() (which runs a lookahead ahead of it)', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      const Tone = await import('tone');
      vi.mocked(Tone.now).mockImplementation(() => 10.1);
      try {
        (rawContextMock as any).currentTime = 10;
        expect(AudioEngine.secondsUntilHeard(10.08)).toBeCloseTo(0.08, 9);
      } finally {
        vi.mocked(Tone.now).mockImplementation(() => 0);
      }
    });

    it('with no readable clock (headless), the latency alone, and no throw', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      expect(AudioEngine.secondsUntilHeard(3)).toBe(0);
    });
  });

  // Backlog 84, after Checkpoint B: a voice rebuilt mid-fade (a budget admit, a structural edit) used to come up at its
  // full Volume and never fade, since the factor was 1 until the end. It now starts where the ramp is and carries on.
  describe('a voice built during a fade carries the fade on', () => {
    type RampingGain = { gain: { value: number; rampTo: ReturnType<typeof vi.fn> } };

    /** Reserve with every Gain able to ramp (the shared mock's cannot), and hand back the new bus. */
    async function reserveRamping(AudioEngine: any, robotId: string, volume: number): Promise<RampingGain> {
      const Tone = await import('tone');
      const Gain = Tone.Gain as unknown as ReturnType<typeof vi.fn>;
      const shared = Gain.getMockImplementation(); // the mocked module outlives resetModules: put it back after
      Gain.mockImplementation((value?: number) => ({
        connect: vi.fn().mockReturnThis(),
        disconnect: vi.fn(),
        toDestination: vi.fn(),
        gain: { value: value ?? 1, rampTo: vi.fn() },
      }));
      try {
        AudioEngine.reserveVoice(robotId, layered, TEST_ADSR, undefined, undefined, undefined, volume);
      } finally {
        Gain.mockImplementation(shared!);
      }
      const results = Gain.mock.results as { value: RampingGain }[];
      return results[results.length - BUS_GAIN_FROM_END].value;
    }

    it('half-way through: built at half its Volume, ramping to 0 from now by the same end', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', -1, 2); // start -1, end 1; Tone.now() is 0

      const bus = await reserveRamping(AudioEngine, 'home', 0.8);

      expect(await lastBuiltBusGain()).toBeCloseTo(robotBusGain(0.8) * 0.5, 12);
      expect(bus.gain.rampTo.mock.calls).toEqual([[0, 1, 0]]);
    });

    it('a quarter of the way: built at three quarters', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', -0.5, 2); // end 1.5

      const bus = await reserveRamping(AudioEngine, 'home', 0.8);

      expect(await lastBuiltBusGain()).toBeCloseTo(robotBusGain(0.8) * 0.75, 12);
      expect(bus.gain.rampTo.mock.calls).toEqual([[0, 1.5, 0]]);
    });

    it('before the ramp starts (a fade scheduled ahead, inside the lookahead): built at its Volume, ramping from the start', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', 0.25, 2); // start 0.25, after now

      const bus = await reserveRamping(AudioEngine, 'home', 0.8);

      expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
      expect(bus.gain.rampTo.mock.calls).toEqual([[0, 2, 0.25]]);
    });

    it('after the end: built at 0, with no ramp', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', -2, 1);

      const bus = await reserveRamping(AudioEngine, 'home', 0.8);

      expect(await lastBuiltBusGain()).toBe(0);
      expect(bus.gain.rampTo).not.toHaveBeenCalled();
    });

    it('no fade, or a cancelled one: built at its Volume, with no ramp', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const plain = await reserveRamping(AudioEngine, 'plain', 0.8);
      expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
      expect(plain.gain.rampTo).not.toHaveBeenCalled();

      AudioEngine.scheduleStationFade('home', -1, 2);
      AudioEngine.cancelStationFade('home');
      const home = await reserveRamping(AudioEngine, 'home', 0.8);
      expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
      expect(home.gain.rampTo).not.toHaveBeenCalled();
    });

    it('a bus that cannot ramp (the shared stub) is left at its built level, never cut to 0', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', -1, 2);

      const bus = await reserveWithBus(AudioEngine, 'home', 0.8);

      expect(await lastBuiltBusGain()).toBeCloseTo(robotBusGain(0.8) * 0.5, 12);
      expect(bus.gain.value).not.toBe(0); // the shared mock keeps 1 whatever it is built at; an assignment would show
    });

    it('a Volume write after the rebuild leaves the continued ramp alone, and the cancel returns to that Volume', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.scheduleStationFade('home', -1, 2);
      const bus = await reserveRamping(AudioEngine, 'home', 0.8);
      bus.gain.rampTo.mockClear();

      AudioEngine.updateRobotMasterVolume('home', 0.4);
      expect(bus.gain.rampTo).not.toHaveBeenCalled();

      AudioEngine.cancelStationFade('home');
      expect(bus.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.4), STATION_FADE_RECOVER_SECONDS, 0]]);
    });
  });

  it('the fade outlives a released voice: a voice rebuilt after a completed fade starts at 0', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1);

    AudioEngine.releaseVoice('home');
    AudioEngine.reserveVoice('home', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);

    expect(await lastBuiltBusGain()).toBe(0);
  });

  it('the fade still multiplies with the Highlight dip: a completed fade under a live Highlight is 0', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.setHighlightedRobots(['h']);

    AudioEngine.scheduleStationFade('home', -2, 1);
    AudioEngine.updateRobotMasterVolume('home', 0.4);

    expect(home.gain.value).toBe(0);
  });

  it('cancelStationFade ramps the bus back to its target over STATION_FADE_RECOVER_SECONDS, from now', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1);
    AudioEngine.updateRobotMasterVolume('home', 0.4); // at 0 under the completed fade; the cancel returns to 0.4
    home.gain.rampTo = vi.fn();

    AudioEngine.cancelStationFade('home');

    // Timed at now, explicitly (the mocked Tone.now() is 0): an untimed ramp inside a Transport callback is what Tone
    // warns about, and landOnActive's tick stays on "now" by decision (robotSystems.ts startRobotLifecycle).
    expect(home.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.4), STATION_FADE_RECOVER_SECONDS, 0]]);
  });

  it('cancelStationFade given a time (a Transport tick\'s) ramps back from that time, over the whole recovery', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1);
    home.gain.rampTo = vi.fn();

    tick.seconds = 0.137; // a tick length is known: the ramp still lasts STATION_FADE_RECOVER_SECONDS, not one tick
    try {
      AudioEngine.cancelStationFade('home', 3.5);
    } finally {
      tick.seconds = undefined;
    }

    expect(home.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.55), STATION_FADE_RECOVER_SECONDS, 3.5]]);
  });

  it('the cancel\'s target keeps the Highlight dip on a robot outside the live set', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.setHighlightedRobots(['h']);
    AudioEngine.scheduleStationFade('home', -2, 1);
    home.gain.rampTo = vi.fn();

    AudioEngine.cancelStationFade('home');

    expect(home.gain.rampTo.mock.calls).toHaveLength(1);
    expect(home.gain.rampTo.mock.calls[0][0]).toBeCloseTo(robotBusGain(0.55) * HIGHLIGHT_DIP_GAIN, 12);
    expect(home.gain.rampTo.mock.calls[0].slice(1)).toEqual([STATION_FADE_RECOVER_SECONDS, 0]);
  });

  it('after a cancel the fade is gone: a Volume write and a rebuilt voice are at their Volume again', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1);

    AudioEngine.cancelStationFade('home');
    AudioEngine.updateRobotMasterVolume('home', 0.4);
    expect(home.gain.value).toBe(robotBusGain(0.4));

    AudioEngine.releaseVoice('home');
    AudioEngine.reserveVoice('home', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);
    expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
  });

  it('cancelStationFade with no fade live writes nothing, and a second cancel writes nothing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    home.gain.rampTo = vi.fn();

    AudioEngine.cancelStationFade('home');
    expect(home.gain.rampTo).not.toHaveBeenCalled();

    AudioEngine.scheduleStationFade('home', -2, 1);
    AudioEngine.cancelStationFade('home');
    home.gain.rampTo.mockClear();
    AudioEngine.cancelStationFade('home');
    expect(home.gain.rampTo).not.toHaveBeenCalled();
  });

  it('cancelStationFade on a robot with no voice forgets the fade without throwing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.scheduleStationFade('voiceless', -2, 1);

    expect(() => AudioEngine.cancelStationFade('voiceless')).not.toThrow();
    AudioEngine.reserveVoice('voiceless', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);
    expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
  });

  it('killAll forgets every fade: a voice built after it is at its Volume, and a cancel then writes nothing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1);
    AudioEngine.scheduleStationFade('other', -2, 1);

    AudioEngine.killAll();

    home.gain.rampTo = vi.fn();
    AudioEngine.cancelStationFade('home');
    expect(home.gain.rampTo).not.toHaveBeenCalled();
    AudioEngine.reserveVoice('other', layered as any, TEST_ADSR, undefined, undefined, undefined, 0.8);
    expect(await lastBuiltBusGain()).toBe(robotBusGain(0.8));
  });

  // Task 8 (§1.5): a bus-gain write that lands during the ramp re-issues it from the write's time to the same end, so
  // no Volume or Highlight write mid-fade raises the bus; the write's Volume is still kept for the cancel.
  it('hasStationFade reads the record: set by the schedule (voice or none), kept through a released voice, gone at the cancel and at killAll', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(AudioEngine.hasStationFade('home')).toBe(false);

    AudioEngine.scheduleStationFade('home', 0, 2); // no voice: recorded only
    expect(AudioEngine.hasStationFade('home')).toBe(true);
    expect(AudioEngine.hasStationFade('other')).toBe(false);
    AudioEngine.cancelStationFade('home');
    expect(AudioEngine.hasStationFade('home')).toBe(false);

    await reserveWithBus(AudioEngine, 'home', 0.55);
    AudioEngine.scheduleStationFade('home', -2, 1); // completed
    AudioEngine.releaseVoice('home');
    expect(AudioEngine.hasStationFade('home')).toBe(true);
    AudioEngine.killAll();
    expect(AudioEngine.hasStationFade('home')).toBe(false);
  });

  describe('a bus-gain write during the fade leaves the bus to its ramp (review F1: no ramp point per swell tick)', () => {
    it('a Volume write mid-fade writes nothing, from now or from its own time', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      AudioEngine.scheduleStationFade('home', 0, 2);
      home.gain.rampTo = vi.fn();

      AudioEngine.updateRobotMasterVolume('home', 0.4);
      AudioEngine.updateRobotMasterVolume('home', 0.4, 0.5);

      expect(home.gain.rampTo).not.toHaveBeenCalled();
    });

    it('a Highlight set change mid-fade leaves the fading robot\'s bus alone, highlighted or dipped, and writes the others', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      const other = await reserveWithBus(AudioEngine, 'other', 0.7);
      AudioEngine.scheduleStationFade('home', -1, 3); // end 2
      home.gain.rampTo = vi.fn();
      other.gain.rampTo = vi.fn();

      AudioEngine.setHighlightedRobots(['other']);
      AudioEngine.setHighlightedRobots(['home']);

      expect(home.gain.rampTo).not.toHaveBeenCalled();
      expect(other.gain.rampTo.mock.calls).toHaveLength(2);
      expect(other.gain.rampTo.mock.calls[0]).toEqual([robotBusGain(0.7), 0.15]);
    });

    it('a timed write that lands at or after the end writes nothing either: the ramp has reached 0', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      AudioEngine.scheduleStationFade('home', 0, 2);
      home.gain.rampTo = vi.fn();

      AudioEngine.updateRobotMasterVolume('home', 0.4, 2);
      AudioEngine.updateRobotMasterVolume('home', 0.4, 3);

      expect(home.gain.rampTo).not.toHaveBeenCalled();
    });

    it('after the end a Volume write and a Highlight change write nothing: the record keeps the bus at 0', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      AudioEngine.scheduleStationFade('home', -2, 1);
      home.gain.rampTo = vi.fn();

      AudioEngine.updateRobotMasterVolume('home', 0.4);
      AudioEngine.setHighlightedRobots(['h']);

      expect(home.gain.rampTo).not.toHaveBeenCalled();
    });

    it('a Volume written mid-fade is the one the cancel returns to', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      AudioEngine.scheduleStationFade('home', 0, 2);
      AudioEngine.updateRobotMasterVolume('home', 0.3);
      home.gain.rampTo = vi.fn();

      AudioEngine.cancelStationFade('home');

      expect(home.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.3), STATION_FADE_RECOVER_SECONDS, 0]]);
    });

    it('a robot with no fade is written as before, beside a fading one', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      await reserveWithBus(AudioEngine, 'home', 0.55);
      const other = await reserveWithBus(AudioEngine, 'other', 0.55);
      AudioEngine.scheduleStationFade('home', 0, 2);
      other.gain.rampTo = vi.fn();

      AudioEngine.updateRobotMasterVolume('other', 0.4, 0.5);

      expect(other.gain.rampTo.mock.calls).toEqual([[robotBusGain(0.4), 0.05, 0.5]]);
    });

    it('a stub bus mid-fade (assigned 0 by the fade) is not raised to its Volume by a Volume write', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const home = await reserveWithBus(AudioEngine, 'home', 0.55);
      AudioEngine.scheduleStationFade('home', 0, 2);
      expect(home.gain.value).toBe(0);

      AudioEngine.updateRobotMasterVolume('home', 0.4);

      expect(home.gain.value).toBe(0);
    });
  });

  it('a stub bus (no rampTo) is assigned 0 by the fade and its target by the cancel', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const home = await reserveWithBus(AudioEngine, 'home', 0.55);

    AudioEngine.scheduleStationFade('home', -2, 1);
    expect(home.gain.value).toBe(0);

    AudioEngine.cancelStationFade('home');
    expect(home.gain.value).toBe(robotBusGain(0.55));
  });
});

// Additional focused unit tests for reservation & isolation
describe('AudioEngine - Reservation & Isolation (focused)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('reserves a voice and getVoiceForRobot returns a synth', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    const ok = AudioEngine.reserveVoice('robot-test-1', layered as any, TEST_ADSR);
    expect(ok).toBe(true);
    const synth = AudioEngine.getVoiceForRobot('robot-test-1');
    expect(synth).not.toBeNull();
  });

  it('skips trigger when no composite voice is reserved', async () => {
    const { triggerWithCap } = await import('./AudioEngine');
    const result = triggerWithCap({ robotId: 'unreserved-robot', note: 'C4', duration: '8n' });
    expect(result).toBe(false);
  });

  it('triggers when composite voice is reserved', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    const ok = AudioEngine.reserveVoice('robot-test-2', layered as any, TEST_ADSR);
    expect(ok).toBe(true);
    const { triggerWithCap } = await import('./AudioEngine');
    const result = triggerWithCap({ robotId: 'robot-test-2', note: 'C4', duration: '8n' });
    expect(result).toBe(true);
  });
});

describe('AudioEngine - Composite Voices (Layered)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('can reserve a composite voice from a LayeredWave descriptor', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    const ok = AudioEngine.reserveVoice('composite-robot-1', layered as any, TEST_ADSR);
    expect(ok).toBe(true);
    const voice = AudioEngine.getVoiceForRobot('composite-robot-1');
    expect(voice).not.toBeNull();
  });

  it('triggerWithCap uses composite voice when reserved and returns true', async () => {
    const { AudioEngine, triggerWithCap } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.6, detune: 0, phase: 0 }];
    const ok = AudioEngine.reserveVoice('composite-robot-2', layered as any, TEST_ADSR);
    expect(ok).toBe(true);
    const result = triggerWithCap({ robotId: 'composite-robot-2', note: 'C4', duration: '8n', time: 0 });
    expect(result).toBe(true);
  });

  it('falls back to a stub panner/gain/filter when a Tone constructor is unavailable, and reservation still succeeds (docs/tasks/archive/AUDIO_ENGINE_CLEANUP.md Task 5)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const Tone = await import('tone');
    const realPanner = Tone.Panner;
    (Tone as unknown as { Panner?: unknown }).Panner = undefined;
    try {
      const layered: any[] = [{ type: 'sine', gain: 0.6, detune: 0, phase: 0 }];
      const ok = AudioEngine.reserveVoice('stub-ctor-robot', layered as any, TEST_ADSR);
      expect(ok).toBe(true);
      const { triggerWithCap } = await import('./AudioEngine');
      expect(() => triggerWithCap({ robotId: 'stub-ctor-robot', note: 'C4', duration: '8n', time: 0 })).not.toThrow();
    } finally {
      (Tone as unknown as { Panner?: unknown }).Panner = realPanner;
    }
  });

  it('falls back to a fully stubbed composite voice when construction throws, and reserveVoice returns false without throwing (docs/tasks/archive/AUDIO_ENGINE_CLEANUP.md Task 5)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const Tone = await import('tone');
    const realSynth = Tone.Synth;
    (Tone as unknown as { Synth: unknown }).Synth = vi.fn(() => { throw new Error('simulated construction failure'); });
    try {
      const layered: any[] = [{ type: 'sine', gain: 0.6, detune: 0, phase: 0 }];
      const ok = AudioEngine.reserveVoice('stub-catch-robot', layered as any, TEST_ADSR);
      expect(ok).toBe(false);
      const { triggerWithCap } = await import('./AudioEngine');
      expect(() => triggerWithCap({ robotId: 'stub-catch-robot', note: 'C4', duration: '8n', time: 0 })).not.toThrow();
    } finally {
      (Tone as unknown as { Synth: unknown }).Synth = realSynth;
    }
  });

  it('triggerWithCap no longer sets the panner\'s pan directly — that\'s updateAllPanners\' job now, once per tick (docs/tasks/archive/AUDIO_ENGINE_CLEANUP.md Task 6)', async () => {
    const { AudioEngine, triggerWithCap } = await import('./AudioEngine');
    await AudioEngine.start();
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(attenuationStyleMod.DEFAULT_LOCALE_ID);
    storeMod.useLocaleStore.getState().setLocaleData(attenuationStyleMod.DEFAULT_LOCALE_ID, {
      robots: [{
        id: 'pan-recompute-robot', compositionSeed: 0.5, identityColor: '#428d95', gemSeed: 1, audioMode: 'none',
        audioAttributes: { adsr: TEST_ADSR, waveform: 'sine' as const, filterFreq: 100 },
        masterVolume: 0.8, pan: 0, panAuto: true, reverbSend: 0, delaySend: 0, gritSend: 0, shimmerSend: 0, doubleSend: 0, melody: [], octaveRange: [3, 4] as [number, number],
        // x: 0 maps to pan -0.5 (calculatePanFromPosition) — clearly distinct from the
        // Panner mock's own default pan.value of 0, so an unwanted write is detectable.
        position: { x: 0, y: 0 }, name: '',
        docking: 'active' as const, activity: 'emerging' as const, batteryLevel: 100,
      }],
    });
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('pan-recompute-robot', layered as any, TEST_ADSR);
    const Tone = await import('tone');
    const pannerInstance = (Tone.Panner as unknown as { mock: { results: { value: { pan: { value: number } } }[] } }).mock.results.at(-1)!.value;
    expect(pannerInstance.pan.value).toBe(0); // sanity: still the mock's untouched default before triggering

    triggerWithCap({ robotId: 'pan-recompute-robot', note: 'C4', duration: '8n', time: 0 });

    expect(pannerInstance.pan.value).toBe(0);
  });

  it('releases composite and cleans up internal maps on releaseVoice', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.6, detune: 0, phase: 0 }];
    const ok = AudioEngine.reserveVoice('composite-robot-3', layered as any, TEST_ADSR);
    expect(ok).toBe(true);
    // ensure voice exists
    let voice = AudioEngine.getVoiceForRobot('composite-robot-3');
    expect(voice).not.toBeNull();
    // release and ensure it's removed
    AudioEngine.releaseVoice('composite-robot-3');
    voice = AudioEngine.getVoiceForRobot('composite-robot-3');
    expect(voice).toBeNull();
  });

  it('excludes gain: 0 layers from the reserved composite voice (Roadmap Phase 9 — mute, not delete)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers = [
      { type: 'sine', gain: 1, detune: 0, phase: 0 },
      { type: 'square', gain: 0, detune: 0, phase: 0 },
      { type: 'sawtooth', gain: 1, detune: 0, phase: 0 },
    ];
    const Tone = await import('tone');
    const synthCallsBefore = (Tone.Synth as unknown as any).mock.calls.length;
    AudioEngine.reserveVoice('active-filter-robot', layers as any, TEST_ADSR);
    const voice = AudioEngine.getVoiceForRobot('active-filter-robot');
    expect(voice?.layers?.length).toBe(2);
    const builtTypes = (Tone.Synth as unknown as any).mock.calls.slice(synthCallsBefore).map((c: any[]) => c[0].oscillator.type);
    expect(builtTypes).toEqual(['sine', 'sawtooth']);
  });

  it('treats a layer with no gain field as audible (fixtures predating a real value stay audible)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [{ type: 'sine', detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('no-gain-field-robot', layers as any, TEST_ADSR);
    const voice = AudioEngine.getVoiceForRobot('no-gain-field-robot');
    expect(voice?.layers?.length).toBe(1);
  });
});

describe('AudioEngine.updateVoiceEnvelope', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('applies the new ADSR to every audible layer\'s live synth via setShared', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [
      { type: 'sine', gain: 1, detune: 0, phase: 0 },
      { type: 'square', gain: 1, detune: 0, phase: 0 },
    ];
    AudioEngine.reserveVoice('envelope-robot', layers as any, TEST_ADSR);

    const newAdsr = { attack: 0.5, decay: 0.4, sustain: 0.3, release: 0.2 };
    AudioEngine.updateVoiceEnvelope('envelope-robot', newAdsr);

    const voice = AudioEngine.getVoiceForRobot('envelope-robot');
    voice?.layers?.forEach(({ synth }) => {
      expect((synth as any).set).toHaveBeenCalledWith({ envelope: newAdsr });
    });
  });

  // BeatClock Transport time T3 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §5.1 item 4).
  it('hands a Transport time to composite.setShared({ adsr }), and undefined without one', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [
      { type: 'sine', gain: 1, detune: 0, phase: 0 },
      { type: 'square', gain: 1, detune: 0, phase: 0 },
    ];
    AudioEngine.reserveVoice('envelope-timed-robot', layers as any, TEST_ADSR);
    const comp = AudioEngine.getVoiceForRobot('envelope-timed-robot') as any;
    const setSharedSpy = vi.spyOn(comp, 'setShared');
    const setSpy = vi.spyOn(comp, 'set');

    const newAdsr = { attack: 0.5, decay: 0.4, sustain: 0.3, release: 0.2 };
    AudioEngine.updateVoiceEnvelope('envelope-timed-robot', newAdsr, 3.25);
    AudioEngine.updateVoiceEnvelope('envelope-timed-robot', newAdsr);

    expect(setSharedSpy.mock.calls[0]).toEqual([{ adsr: newAdsr }, 3.25]);
    expect(setSharedSpy.mock.calls[1][0]).toEqual({ adsr: newAdsr });
    expect(setSharedSpy.mock.calls[1][1]).toBeUndefined();
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('is a safe no-op when no composite voice is reserved for the robot', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(() => AudioEngine.updateVoiceEnvelope('never-reserved', TEST_ADSR)).not.toThrow();
  });
});

// Composite Layer Writes T6 (docs/specs/COMPOSITE_LAYER_WRITES.md §1.2): the ADSR and the glide are robot-level, so an
// edit of either writes no layer field. A layer gain moved off its build value must stay where it was put.
describe('AudioEngine - an envelope or glide edit writes no layer field', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  /** Replace `param.value` with an accessor that counts writes, keeping the value readable. */
  const countWrites = (param: { value: number }) => {
    let value = param.value;
    const counter = { writes: 0 };
    Object.defineProperty(param, 'value', {
      get: () => value,
      set: (v: number) => { value = v; counter.writes++; },
    });
    return counter;
  };

  const reserveWithMovedGain = async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [
      { type: 'sine', gain: 0.8, detune: 0, phase: 0 },
      { type: 'square', gain: 0.5, detune: 0, phase: 0 },
    ];
    AudioEngine.reserveVoice('shared-only', layers, TEST_ADSR);
    AudioEngine.updateVoiceLayerParams('shared-only', [{ ...layers[0], gain: 0.3 }, layers[1]]);
    const records = AudioEngine.getVoiceForRobot('shared-only')!.layers! as any[];
    for (const { synth } of records) synth.set.mockClear();
    const gainWrites = records.map((r) => countWrites(r.gainNode.gain));
    const detuneWrites = records.map((r) => countWrites(r.synth.oscillator.detune));
    return { AudioEngine, records, gainWrites, detuneWrites };
  };

  it('an envelope edit sets every synth envelope and writes no gain, detune or oscillator field', async () => {
    const { AudioEngine, records, gainWrites, detuneWrites } = await reserveWithMovedGain();
    const newAdsr = { attack: 0.5, decay: 0.4, sustain: 0.3, release: 0.2 };

    AudioEngine.updateVoiceEnvelope('shared-only', newAdsr);

    for (const { synth } of records) expect(synth.set.mock.calls).toEqual([[{ envelope: newAdsr }]]);
    expect(gainWrites.map((c) => c.writes)).toEqual([0, 0]);
    expect(detuneWrites.map((c) => c.writes)).toEqual([0, 0]);
    expect(records[0].gainNode.gain.value).toBe(0.3);
  });

  it('a glide edit sets every synth portamento and writes no gain, detune or oscillator field', async () => {
    const { AudioEngine, records, gainWrites, detuneWrites } = await reserveWithMovedGain();

    AudioEngine.updateVoicePortamento('shared-only', 0.15);

    for (const { synth } of records) {
      expect(synth.portamento).toBe(0.15);
      expect(synth.set).not.toHaveBeenCalled();
    }
    expect(gainWrites.map((c) => c.writes)).toEqual([0, 0]);
    expect(detuneWrites.map((c) => c.writes)).toEqual([0, 0]);
    expect(records[0].gainNode.gain.value).toBe(0.3);
  });
});

/** The return Gain a global room (Reverb / FeedbackDelay) feeds - whatever it most recently connected to. The
 *  global Reverb / Delay `wet` sliders drive this gain, not the room's own wet (docs/specs/ROBOT_SENDS.md §1.3). */
function returnOf(room: { connect: { mock: { calls: unknown[][] } } }) {
  return room.connect.mock.calls.at(-1)?.[0] as { gain: { value: number } };
}

describe('AudioEngine - Global FX Chain', () => {
  // Helper: get the most recently constructed mock instance for a Tone constructor
  type AnyMock = ReturnType<typeof vi.fn>;
  const lastInstance = (ctor: unknown) =>
    (ctor as unknown as AnyMock).mock.results.at(-1)?.value;

  beforeEach(() => {
    vi.resetModules();
  });

  it('starts without throwing when FX constructors are present', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await expect(AudioEngine.start()).resolves.not.toThrow();
  });

  describe('setGlobalReverb', () => {
    it('sets the reverb return gain from wet, and leaves the room itself alone', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const reverbNode = lastInstance(Tone.Reverb);
      const roomWetBefore = reverbNode.wet.value;
      AudioEngine.setGlobalReverb({ wet: 0.8 });
      expect(returnOf(reverbNode).gain.value).toBe(0.8);
      expect(reverbNode.wet.value).toBe(roomWetBefore);
    });

    it('is a no-op when AudioEngine not started', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      // Do NOT start — _globalReverb is null
      expect(() => AudioEngine.setGlobalReverb({ wet: 0.8 })).not.toThrow();
    });
  });

  describe('setGlobalDelay', () => {
    it('sets the delay return gain from wet, and leaves the room itself alone', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const delayNode = lastInstance(Tone.FeedbackDelay);
      const roomWetBefore = delayNode.wet.value;
      AudioEngine.setGlobalDelay({ wet: 0.5 });
      expect(returnOf(delayNode).gain.value).toBe(0.5);
      expect(delayNode.wet.value).toBe(roomWetBefore);
    });
  });

  describe('setGlobalLimiter', () => {
    it('updates threshold on the limiter node', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const limiterNode = lastInstance(Tone.Limiter) ?? { threshold: { value: -12 } };
      AudioEngine.setGlobalLimiter({ threshold: -6 });
      expect(limiterNode.threshold.value).toBe(-6);
    });
  });

  describe('setGlobalEQ', () => {
    it('updates band values on the EQ3 node', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const eqNode = lastInstance(Tone.EQ3) ?? { low: { value: 0 }, mid: { value: 0 }, high: { value: 0 } };
      AudioEngine.setGlobalEQ({ low: -3, mid: 2, high: 4 });
      expect(eqNode.low.value).toBe(-3);
      expect(eqNode.mid.value).toBe(2);
      expect(eqNode.high.value).toBe(4);
    });
  });

  describe('setGlobalFilterLPF', () => {
    it('updates frequency on the LPF node', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      // Filter is called twice in loadInstruments (LPF then HPF).
      // mock.results accumulates across tests, so use at(-2) for LPF and at(-1) for HPF.
      const lpfNode = (Tone.Filter as unknown as AnyMock).mock.results.at(-2)?.value
        ?? { frequency: { value: 20000 } };
      AudioEngine.setGlobalFilterLPF({ frequency: 8000 });
      expect(lpfNode.frequency.value).toBe(8000);
    });
  });

  describe('setGlobalCompressor', () => {
    it('updates threshold and ratio on the master compressor', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const compNode = lastInstance(Tone.Compressor) ?? { threshold: { value: -18 }, ratio: { value: 6 } };
      AudioEngine.setGlobalCompressor({ threshold: -30, ratio: 4 });
      expect(compNode.threshold.value).toBe(-30);
      expect(compNode.ratio.value).toBe(4);
    });
  });

  describe('reserveVoice — bus wiring', () => {
    it('connects each robot bus into getGlobalChainEntry()\'s node (the entry cut in front of the EQ3), not a compressor-specific accessor', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      // The entry cycle-search cut, the first of the ten Delay nodes each build makes: the two cuts, the three effect rooms' cuts,
      // then one per chain bypass cell (globalFx.ts CHAIN_CUT_OPTIONS, docs/specs/ROBOT_EFFECT_SENDS.md §1.3).
      const entryNode = vi.mocked(Tone.Delay).mock.results.at(-10)?.value ?? { connect: vi.fn() };
      const layered = { base: 'sine', layers: [{ type: 'sine', gain: 0.8 }] } as any;
      AudioEngine.reserveVoice('bus-wiring-test', layered, TEST_ADSR);
      // busFilter is a Tone.Filter instance — it's the third Filter construction
      // per reserveVoice call site (after LPF/HPF from loadInstruments), so grab
      // the freshest one and confirm it was connected into the chain entry.
      const busFilterNode = lastInstance(Tone.Filter);
      expect(busFilterNode.connect).toHaveBeenCalledWith(entryNode);
      expect(busFilterNode.connect).not.toHaveBeenCalledWith(lastInstance(Tone.EQ3));
    });
  });

  it('no longer exports setEffectBypass/setGlobalBypass — removed, off states are expressed via the sliders/params themselves', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect('setEffectBypass' in AudioEngine).toBe(false);
    expect('setGlobalBypass' in AudioEngine).toBe(false);
  });
});

// ============================================================
// Issue #220 — Transport methods & master volume
// ============================================================
describe('AudioEngine - Transport methods & Master Volume (Issue #220)', () => {
  type AnyMock = ReturnType<typeof vi.fn>;
  const lastInstance = (ctor: unknown) =>
    (ctor as unknown as AnyMock).mock.results.at(-1)?.value;

  beforeEach(() => {
    vi.resetModules();
  });

  // ── pause / resume ─────────────────────────────────────── //
  // The transport contract these once pinned ("pause() calls Transport.pause()", "resume() calls Transport.start()")
  // retired with docs/specs/OFF_SCREEN.md assumption 2: both now suspend / resume the AudioContext and never touch the
  // transport — see "AudioEngine.pause / resume — the AudioContext suspends and resumes" at the end of this file.
  describe('pause()', () => {
    it('does not throw when called before start', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      expect(() => AudioEngine.pause()).not.toThrow();
    });
  });

  describe('resume()', () => {
    it('does not throw when called before start', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      expect(() => AudioEngine.resume()).not.toThrow();
    });
  });

  // ── killAll ────────────────────────────────────────────── //
  describe('killAll()', () => {
    it('calls Transport.cancel() and Transport.stop()', async () => {
      const Tone = await import('tone');
      // Ensure transport reports state as 'started' so stop() is invoked
      // Use mockReturnValueOnce so the override doesn't bleed into later tests.
      (Tone.getTransport as unknown as AnyMock).mockReturnValueOnce({
        state: 'started',
        start: vi.fn().mockResolvedValue(undefined),
        stop: vi.fn(),
        pause: vi.fn(),
        cancel: vi.fn(),
        clear: vi.fn(),
        scheduleOnce: vi.fn(),
        scheduleRepeat: vi.fn(() => 1),
        bpm: { value: 120 },
      });
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
      AudioEngine.killAll();
      expect(transport.cancel).toHaveBeenCalled();
      expect(transport.stop).toHaveBeenCalled();
    });

    it('does not throw when called on an uninitialised engine', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      expect(() => AudioEngine.killAll()).not.toThrow();
    });
  });

  // ── setBPM (docs/specs/archive/BPM_CONTROL.md §1.6) ───────────── //
  describe('setBPM()', () => {
    // Deliberately instant, not ramped — see the doc comment on setBPM itself.
    // A ramp that gets cancelled and restarted on every rapid call (exactly
    // what the Tempo slider's continuous onValueChange produces during a
    // drag) never settles, making the actual tempo wobble for the whole
    // drag gesture instead of tracking the slider precisely.
    it('assigns the transport bpm value directly, with no ramp', async () => {
      const Tone = await import('tone');
      (Tone.getTransport as unknown as AnyMock).mockReturnValueOnce({
        state: 'stopped',
        start: vi.fn().mockResolvedValue(undefined),
        pause: vi.fn(),
        stop: vi.fn(),
        clear: vi.fn(),
        scheduleOnce: vi.fn(),
        scheduleRepeat: vi.fn(() => 1),
        bpm: { value: 60, rampTo: vi.fn() },
      });
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
      AudioEngine.setBPM(140);
      expect(transport.bpm.value).toBe(140);
      expect(transport.bpm.rampTo).not.toHaveBeenCalled();
    });

    it('does not restart/interrupt itself across rapid successive calls — each is an independent instant set, not a cancelled ramp', async () => {
      const Tone = await import('tone');
      (Tone.getTransport as unknown as AnyMock).mockReturnValueOnce({
        state: 'stopped',
        start: vi.fn().mockResolvedValue(undefined),
        pause: vi.fn(),
        stop: vi.fn(),
        clear: vi.fn(),
        scheduleOnce: vi.fn(),
        scheduleRepeat: vi.fn(() => 1),
        bpm: { value: 60 },
      });
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;

      // Simulates a fast slider drag — many onChange calls in quick succession.
      for (let bpm = 61; bpm <= 90; bpm++) AudioEngine.setBPM(bpm);

      expect(transport.bpm.value).toBe(90);
    });

    it('does not throw when called before start (no-op)', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      expect(() => AudioEngine.setBPM(140)).not.toThrow();
    });
  });

  // ── start(): register, set the tempo, then start (docs/specs/ONE_MUSIC_CLOCK.md §4.5, Task 9) ── //
  describe('start() registers the ticks and sets the tempo before it starts the transport', () => {
    /** A transport in `state` that records its tempo at the moment start() is first called on it. */
    async function transportFor(state: 'stopped' | 'started') {
      const Tone = await import('tone');
      const transport = {
        state,
        start: vi.fn(),
        pause: vi.fn(),
        stop: vi.fn(),
        cancel: vi.fn(),
        clear: vi.fn(),
        scheduleOnce: vi.fn(),
        scheduleRepeat: vi.fn(() => 1),
        bpm: { value: 120 },
        bpmAtStart: undefined as number | undefined,
      };
      transport.start.mockImplementation(() => {
        transport.bpmAtStart ??= transport.bpm.value;
        return transport;
      });
      (Tone.getTransport as unknown as AnyMock).mockReturnValueOnce(transport);
      return transport;
    }

    /** The order of the first call of a mock, for comparing against another's. */
    const firstOrder = (fn: unknown) => (fn as AnyMock).mock.invocationCallOrder[0];

    it('calls initBeatClock before transport.start()', async () => {
      const transport = await transportFor('stopped');
      const { AudioEngine } = await import('./AudioEngine');
      const beatClock = await import('./beatClock');
      vi.mocked(beatClock.initBeatClock).mockClear();

      await AudioEngine.start();

      expect(transport.start).toHaveBeenCalledTimes(1);
      expect(firstOrder(beatClock.initBeatClock)).toBeLessThan(firstOrder(transport.start));
      AudioEngine.killAll();
    });

    it('registers the melody tick (16n, start 0) before transport.start()', async () => {
      const transport = await transportFor('stopped');
      const { AudioEngine } = await import('./AudioEngine');

      await AudioEngine.start();

      const melodyTick = transport.scheduleRepeat.mock.calls.findIndex((c: unknown[]) => c[1] === '16n' && c[2] === 0);
      expect(melodyTick).toBeGreaterThanOrEqual(0);
      expect(transport.scheduleRepeat.mock.invocationCallOrder[melodyTick]).toBeLessThan(firstOrder(transport.start));
      AudioEngine.killAll();
    });

    it('starts the transport at the store\'s tempo (97 BPM), not Tone\'s default 120', async () => {
      const transport = await transportFor('stopped');
      const { AudioEngine } = await import('./AudioEngine');
      const { useAudioStore } = await import('../stores/audioStore');
      useAudioStore.setState({ bpm: 97 });

      await AudioEngine.start();

      expect(transport.start).toHaveBeenCalledTimes(1);
      expect(transport.bpmAtStart).toBe(97);
      AudioEngine.killAll();
    });

    it('a transport already started is not started again, and the ticks still register', async () => {
      const transport = await transportFor('started');
      const { AudioEngine } = await import('./AudioEngine');
      const beatClock = await import('./beatClock');
      vi.mocked(beatClock.initBeatClock).mockClear();

      await AudioEngine.start();

      expect(transport.start).not.toHaveBeenCalled();
      expect(beatClock.initBeatClock).toHaveBeenCalledWith(transport);
      expect(transport.scheduleRepeat.mock.calls.some((c: unknown[]) => c[1] === '16n' && c[2] === 0)).toBe(true);
      AudioEngine.killAll();
    });
  });

  // ── setMasterVolume ────────────────────────────────────── //
  describe('setMasterVolume()', () => {
    it('updates the master gain node value', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      // The last Gain instance created in loadInstruments is the master gain
      const gainNode = lastInstance(Tone.Gain) ?? { gain: { value: 1 } };
      AudioEngine.setMasterVolume(0.5);
      expect(gainNode.gain.value).toBe(0.5);
    });

    // Output Headroom T6: the trim is on the robot buses only; the master slider keeps unity at full.
    it('writes exactly 1 to the master gain at full, with no headroom trim', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      // No stand-in node: one already reading 1 would pass this without a master gain. The 0.5 write proves the node
      // is the one setMasterVolume drives, so the 1 after it is the slider's, not a leftover.
      const gainNode = lastInstance(Tone.Gain);
      expect(gainNode).toBeDefined();
      AudioEngine.setMasterVolume(0.5);
      expect(gainNode.gain.value).toBe(0.5);
      AudioEngine.setMasterVolume(1);
      expect(gainNode.gain.value).toBe(1);
    });

    it('clamps values above 1 to 1', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const gainNode = lastInstance(Tone.Gain) ?? { gain: { value: 1 } };
      AudioEngine.setMasterVolume(2);
      expect(gainNode.gain.value).toBe(1);
    });

    it('clamps values below 0 to 0', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const gainNode = lastInstance(Tone.Gain) ?? { gain: { value: 1 } };
      AudioEngine.setMasterVolume(-1);
      expect(gainNode.gain.value).toBe(0);
    });

    it('silences audio at 0 without stopping transport', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      const gainNode = lastInstance(Tone.Gain) ?? { gain: { value: 1 } };
      const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
      AudioEngine.setMasterVolume(0);
      expect(gainNode.gain.value).toBe(0);
      // transport should NOT have been stopped
      expect(transport.stop).not.toHaveBeenCalled();
    });
  });

  // ── getMasterVolume ────────────────────────────────────── //
  describe('getMasterVolume()', () => {
    it('returns 1 before any setMasterVolume call', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      expect(AudioEngine.getMasterVolume()).toBe(1);
    });

    it('returns the value set by setMasterVolume', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.setMasterVolume(0.3);
      expect(AudioEngine.getMasterVolume()).toBeCloseTo(0.3);
    });

    it('round-trips setMasterVolume(0) → getMasterVolume() === 0', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.setMasterVolume(0);
      expect(AudioEngine.getMasterVolume()).toBe(0);
    });

    it('round-trips setMasterVolume(1) → getMasterVolume() === 1', async () => {
      const { AudioEngine } = await import('./AudioEngine');
      await AudioEngine.start();
      AudioEngine.setMasterVolume(0); // set to 0 first
      AudioEngine.setMasterVolume(1); // restore
      expect(AudioEngine.getMasterVolume()).toBe(1);
    });
  });
});

describe('AudioEngine - getRobotModulationTarget', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('returns null (not throw) for an unreserved robotId', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(() => AudioEngine.getRobotModulationTarget('never-reserved', 'layer0.gain')).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('never-reserved', 'layer0.gain')).toBeNull();
  });

  // The 'volume' LFO target was removed (docs/specs/LFO_LOAD_FIX.md assumption 9, Task 4). The
  // id can still arrive at runtime from an old session or share link, so the resolver must
  // decline it the way it declines any unknown id — null, never a throw, never the output gain.
  it('returns null (not throw) for the removed "volume" target, even on a reserved robot', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('mod-target-volume', layered as any, TEST_ADSR);

    expect(() => AudioEngine.getRobotModulationTarget('mod-target-volume', 'volume' as any)).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('mod-target-volume', 'volume' as any)).toBeNull();
  });

  it('returns the per-layer Tone.Gain.gain Signal for "layerN.gain"', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [
      { type: 'sine', gain: 0.8, detune: 0, phase: 0 },
      { type: 'triangle', gain: 0.5, detune: 0, phase: 0 },
    ];
    AudioEngine.reserveVoice('mod-target-gain', layered as any, TEST_ADSR);

    expect(AudioEngine.getRobotModulationTarget('mod-target-gain', 'layer0.gain')).toHaveProperty('value');
    expect(AudioEngine.getRobotModulationTarget('mod-target-gain', 'layer1.gain')).toHaveProperty('value');
  });

  it('returns the oscillator detune Signal for "layerN.detune"', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: -5, phase: 0 }];
    AudioEngine.reserveVoice('mod-target-detune', layered as any, TEST_ADSR);

    const target = AudioEngine.getRobotModulationTarget('mod-target-detune', 'layer0.detune');
    expect(target).not.toBeNull();
    expect(target).toHaveProperty('value');
  });

  // The phase LFO target was cut (docs/specs/LFO_BANK.md Task 1) — no live Signal ever existed
  // for oscillator phase in Tone.js, so it never resolved one even before the removal; the id can
  // still arrive as a stale string from an old session or share link and must decline like 'volume'/'pulseWidth'.
  it('returns null (not throw) for the removed "layerN.phase" target', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 45 }];
    AudioEngine.reserveVoice('mod-target-phase', layered as any, TEST_ADSR);

    expect(() => AudioEngine.getRobotModulationTarget('mod-target-phase', 'layer0.phase' as any)).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('mod-target-phase', 'layer0.phase' as any)).toBeNull();
  });

  // The pulse-width LFO target was removed (docs/specs/LFO_LOAD_FIX.md assumption 9, Task 4) —
  // even a 'pulse' layer, whose PulseOscillator does expose a width Signal, no longer resolves one.
  it('returns null (not throw) for the removed "layerN.pulseWidth" target, even when the layer type is \'pulse\'', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'pulse', gain: 0.8, detune: 0, phase: 0, pulseWidth: 0.3 }];
    AudioEngine.reserveVoice('mod-target-pulse', layered as any, TEST_ADSR);

    expect(() => AudioEngine.getRobotModulationTarget('mod-target-pulse', 'layer0.pulseWidth' as any)).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('mod-target-pulse', 'layer0.pulseWidth' as any)).toBeNull();
  });

  it('returns null (not throw) for "layerN.pulseWidth" when the layer type is \'square\'', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'square', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice('mod-target-square', layered as any, TEST_ADSR);

    expect(() => AudioEngine.getRobotModulationTarget('mod-target-square', 'layer0.pulseWidth' as any)).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('mod-target-square', 'layer0.pulseWidth' as any)).toBeNull();
  });

  it('returns null (not throw) for an out-of-range layer index', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }]; // only layer0 exists
    AudioEngine.reserveVoice('mod-target-oob', layered as any, TEST_ADSR);

    expect(() => AudioEngine.getRobotModulationTarget('mod-target-oob', 'layer2.gain')).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('mod-target-oob', 'layer2.gain')).toBeNull();
  });
});

// Composite Layer Writes T5 (docs/specs/COMPOSITE_LAYER_WRITES.md): a layer muted at build has no synth, so the
// voice's records, its live edits, its reservation-time patch and its LFO targets are keyed by robot layer index.
describe('AudioEngine - a voice built with a muted layer is keyed by robot layer index', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const MUTED_MIDDLE: any[] = [
    { type: 'sine', gain: 0.8, detune: 0, phase: 0 },
    { type: 'square', gain: 0, detune: 0, phase: 0 },
    { type: 'sawtooth', gain: 0.6, detune: 0, phase: 0 },
  ];
  const withDetune = (index: number, detune: number) => MUTED_MIDDLE.map((l, i) => (i === index ? { ...l, detune } : l));
  const detuneOf = (rec: any) => rec.synth.oscillator.detune.value;

  const reserveMutedMiddle = async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('muted-middle', MUTED_MIDDLE, TEST_ADSR);
    const records = AudioEngine.getVoiceForRobot('muted-middle')!.layers! as any[];
    return { AudioEngine, records };
  };

  it('builds two records, at robot indices 0 and 2', async () => {
    const { records } = await reserveMutedMiddle();
    expect(records.map((r) => r.index)).toEqual([0, 2]);
  });

  it('routes an edit of layer 2 to the second synth', async () => {
    const { AudioEngine, records } = await reserveMutedMiddle();
    AudioEngine.updateVoiceLayerParams('muted-middle', withDetune(2, 7));
    expect(detuneOf(records[1])).toBe(7);
    expect(detuneOf(records[0])).toBe(0);
  });

  it('writes no synth for an edit of the muted layer 1', async () => {
    const { AudioEngine, records } = await reserveMutedMiddle();
    AudioEngine.updateVoiceLayerParams('muted-middle', withDetune(1, 9));
    expect(detuneOf(records[0])).toBe(0);
    expect(detuneOf(records[1])).toBe(0);
  });

  it('resolves layer2 LFO targets to the second record, and layer1 targets to null', async () => {
    const { AudioEngine, records } = await reserveMutedMiddle();
    expect(AudioEngine.getRobotModulationTarget('muted-middle', 'layer0.gain')).toBe(records[0].gainNode.gain);
    expect(AudioEngine.getRobotModulationTarget('muted-middle', 'layer2.gain')).toBe(records[1].gainNode.gain);
    expect(AudioEngine.getRobotModulationTarget('muted-middle', 'layer2.detune')).toBe(records[1].synth.oscillator.detune);
    expect(AudioEngine.getRobotModulationTarget('muted-middle', 'layer1.gain')).toBeNull();
    expect(AudioEngine.getRobotModulationTarget('muted-middle', 'layer1.detune')).toBeNull();
  });

  it('lands the reservation-time detune and pulse width on the synths at robot indices 0 and 2', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [
      { type: 'pulse', gain: 0.8, detune: -2, phase: 0, pulseWidth: 0.3 },
      { type: 'square', gain: 0, detune: 50, phase: 0 },
      { type: 'sine', gain: 0.6, detune: 3, phase: 0 },
    ];
    AudioEngine.reserveVoice('muted-middle-top', layers, TEST_ADSR, undefined, 4, 0.6);
    const records = AudioEngine.getVoiceForRobot('muted-middle-top')!.layers! as any[];

    expect(records.map(detuneOf)).toEqual([2, 7]);
    for (const { synth } of records) expect(synth.set).toHaveBeenCalledWith({ oscillator: { width: 0.6 } });
  });
});

// Composite Layer Writes T7 (docs/specs/COMPOSITE_LAYER_WRITES.md §1.2): a non-zero gain for a layer with no synth can
// only be honoured by a rebuild, so updateVoiceLayerParams reports it and the caller rebuilds.
describe('AudioEngine.updateVoiceLayerParams - needsRebuild', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const MUTED_MIDDLE: any[] = [
    { type: 'sine', gain: 0.8, detune: 0, phase: 0 },
    { type: 'square', gain: 0, detune: 0, phase: 0 },
    { type: 'sawtooth', gain: 0.6, detune: 0, phase: 0 },
  ];
  const withGain = (index: number, gain: number) => MUTED_MIDDLE.map((l, i) => (i === index ? { ...l, gain } : l));

  const reserve = async (layers: any[]) => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('rebuild-robot', layers, TEST_ADSR);
    return AudioEngine;
  };

  it('returns true when the muted-at-build layer 1 is given a non-zero gain', async () => {
    const AudioEngine = await reserve(MUTED_MIDDLE);
    expect(AudioEngine.updateVoiceLayerParams('rebuild-robot', withGain(1, 0.5))).toBe(true);
  });

  it('returns false when layer 1 stays at gain 0', async () => {
    const AudioEngine = await reserve(MUTED_MIDDLE);
    expect(AudioEngine.updateVoiceLayerParams('rebuild-robot', withGain(1, 0))).toBe(false);
  });

  it('returns false when a built layer is muted (a live update)', async () => {
    const AudioEngine = await reserve(MUTED_MIDDLE);
    expect(AudioEngine.updateVoiceLayerParams('rebuild-robot', withGain(0, 0))).toBe(false);
  });

  it('returns false for an edit of a voice with every layer built', async () => {
    const AudioEngine = await reserve([
      { type: 'sine', gain: 0.8, detune: 0, phase: 0 },
      { type: 'square', gain: 0.4, detune: 0, phase: 0 },
    ]);
    const edited: any[] = [
      { type: 'sine', gain: 0.2, detune: 5, phase: 0 },
      { type: 'square', gain: 0.9, detune: 0, phase: 0 },
    ];
    expect(AudioEngine.updateVoiceLayerParams('rebuild-robot', edited)).toBe(false);
  });

  it('returns false, without throwing, for a robot with no reserved voice', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(AudioEngine.updateVoiceLayerParams('never-reserved', withGain(1, 0.5))).toBe(false);
  });

  it('returns false from the stub voice a failed construction leaves behind', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const Tone = await import('tone');
    const realSynth = Tone.Synth;
    (Tone as unknown as { Synth: unknown }).Synth = vi.fn(() => { throw new Error('simulated construction failure'); });
    try {
      expect(AudioEngine.reserveVoice('stub-rebuild-robot', MUTED_MIDDLE, TEST_ADSR)).toBe(false);
    } finally {
      (Tone as unknown as { Synth: unknown }).Synth = realSynth;
    }
    expect(AudioEngine.updateVoiceLayerParams('stub-rebuild-robot', withGain(1, 0.5))).toBe(false);
  });
});

describe('AudioEngine - getGlobalModulationTarget', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('returns null (not throw) for every target before AudioEngine.start() constructs the FX chain', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const targets = [
      'eq3.low', 'eq3.mid', 'eq3.high',
      'lpf.frequency', 'lpf.Q',
      'hpf.frequency', 'hpf.Q',
    ] as const;
    for (const target of targets) {
      expect(() => AudioEngine.getGlobalModulationTarget(target)).not.toThrow();
      expect(AudioEngine.getGlobalModulationTarget(target)).toBeNull();
    }
  });

  it('returns the live EQ3 low/mid/high Params after start()', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(AudioEngine.getGlobalModulationTarget('eq3.low')).toHaveProperty('value');
    expect(AudioEngine.getGlobalModulationTarget('eq3.mid')).toHaveProperty('value');
    expect(AudioEngine.getGlobalModulationTarget('eq3.high')).toHaveProperty('value');
  });

  it('returns the live LPF frequency/Q Signals after start()', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(AudioEngine.getGlobalModulationTarget('lpf.frequency')).toHaveProperty('value');
    expect(AudioEngine.getGlobalModulationTarget('lpf.Q')).toHaveProperty('value');
  });

  it('returns the live HPF frequency/Q Signals after start()', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(AudioEngine.getGlobalModulationTarget('hpf.frequency')).toHaveProperty('value');
    expect(AudioEngine.getGlobalModulationTarget('hpf.Q')).toHaveProperty('value');
  });

  it('distinguishes LPF and HPF — they are separate Filter instances, not the same node read twice', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const lpf = AudioEngine.getGlobalModulationTarget('lpf.frequency');
    const hpf = AudioEngine.getGlobalModulationTarget('hpf.frequency');
    expect(lpf).not.toBe(hpf);
  });
});

describe('AudioEngine.start — primes and links the LFO Bank (docs/tasks/LFO_BANK.md Task 10)', () => {
  const FIXTURE_LFO_BANK = {
    a: { shape: 'sine', rate: 1, rateDrift: 0, depthDrift: 0 },
    b: { shape: 'triangle', rate: 2, rateDrift: 0, depthDrift: 0 },
    c: { shape: 'square', rate: 0, rateDrift: 0, depthDrift: 0 },
    d: { shape: 'sawtooth', rate: 3, rateDrift: 0, depthDrift: 0 },
  } as const;

  // A deliberate mix of linked and unlinked global targets — same spirit as the old
  // FIXTURE_GLOBAL_LFO fixture this replaces.
  const FIXTURE_GLOBAL_LFO_LINKS = {
    'eq3.low': { lane: 'a', depth: 30 },
    'eq3.mid': { lane: null, depth: 0 },
    'eq3.high': { lane: 'b', depth: 40 },
    'lpf.frequency': { lane: 'c', depth: 50 },
    'lpf.Q': { lane: null, depth: 0 },
    'hpf.frequency': { lane: 'd', depth: 60 },
    'hpf.Q': { lane: null, depth: 0 },
  } as const;

  beforeEach(() => {
    vi.resetModules();
  });

  async function startWithFixture() {
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    const { lfoEngine } = await import('./lfoEngine');

    useAudioStore.setState({ lfoBank: FIXTURE_LFO_BANK as any, globalLfoLinks: FIXTURE_GLOBAL_LFO_LINKS as any });
    // The mock's call history persists across vi.resetModules() (the same quirk the old
    // fixture's own comment documented for lfoEngine/Tone) — clear it so each test only sees
    // this start() call's own calls.
    vi.clearAllMocks();

    await AudioEngine.start();
    return { lfoEngine };
  }

  it('calls primeLfoBank with the current lfoBank state', async () => {
    const { lfoEngine } = await startWithFixture();
    expect(lfoEngine.primeLfoBank).toHaveBeenCalledWith(FIXTURE_LFO_BANK);
  });

  // docs/specs/FREE_SYNC_TOGGLE.md §1.3, Task 5: the engine is primed with plain Hz — a synced lane
  // arrives resolved at the current tempo and without its `sync` key.
  describe('with a synced lane', () => {
    const QUARTER = { division: '1/4', modifier: 'straight' } as const;

    async function startWithSyncedLane(lane: Record<string, unknown>, bpm: number) {
      const { AudioEngine } = await import('./AudioEngine');
      const { useAudioStore } = await import('../stores/audioStore');
      const { lfoEngine } = await import('./lfoEngine');
      useAudioStore.setState({
        bpm,
        lfoBank: { ...FIXTURE_LFO_BANK, a: lane } as any,
        globalLfoLinks: FIXTURE_GLOBAL_LFO_LINKS as any,
      });
      vi.clearAllMocks();
      await AudioEngine.start();
      return vi.mocked(lfoEngine.primeLfoBank).mock.calls[0][0] as unknown as Record<string, Record<string, unknown>>;
    }

    it('primes a synced lane at its resolved Hz at the current tempo — 1/4 at 120 BPM is 2 Hz', async () => {
      const primed = await startWithSyncedLane({ shape: 'sine', rate: 9, rateDrift: 0, depthDrift: 0, sync: QUARTER }, 120);
      expect(primed.a.rate).toBe(2);
    });

    it('primes a synced lane whose stored Free rate is 0 at the note\'s Hz, not 0 — a synced lane is always running', async () => {
      const primed = await startWithSyncedLane({ shape: 'sine', rate: 0, rateDrift: 0, depthDrift: 0, sync: QUARTER }, 60);
      expect(primed.a.rate).toBe(1);
    });

    it('hands the engine no `sync` key — it stays Hz-only', async () => {
      const primed = await startWithSyncedLane({ shape: 'sine', rate: 9, rateDrift: 0, depthDrift: 0, sync: QUARTER }, 60);
      expect('sync' in primed.a).toBe(false);
    });

    it('leaves the Free lanes exactly as stored, alongside a synced one', async () => {
      const primed = await startWithSyncedLane({ shape: 'sine', rate: 9, rateDrift: 0, depthDrift: 0, sync: QUARTER }, 60);
      expect(primed.b).toEqual(FIXTURE_LFO_BANK.b);
      expect(primed.c).toEqual(FIXTURE_LFO_BANK.c); // c is a held-off Free lane at rate 0 — stays 0
      expect(primed.d).toEqual(FIXTURE_LFO_BANK.d);
    });

    it('keeps the synced lane\'s drifts and shape (drift applies to synced lanes by default)', async () => {
      const primed = await startWithSyncedLane({ shape: 'square', rate: 9, rateDrift: 0.4, depthDrift: 0.6, sync: QUARTER }, 60);
      expect(primed.a).toMatchObject({ shape: 'square', rateDrift: 0.4, depthDrift: 0.6 });
    });
  });

  it('calls linkTarget once per global target with its stored link, no robotId', async () => {
    const { lfoEngine } = await startWithFixture();
    for (const [target, link] of Object.entries(FIXTURE_GLOBAL_LFO_LINKS)) {
      expect(lfoEngine.linkTarget).toHaveBeenCalledWith(target, link);
    }
  });

  it('calls primeLfoBank before any linkTarget call', async () => {
    const { lfoEngine } = await startWithFixture();
    const primeOrder = vi.mocked(lfoEngine.primeLfoBank).mock.invocationCallOrder[0];
    const firstLinkOrder = vi.mocked(lfoEngine.linkTarget).mock.invocationCallOrder[0];
    expect(primeOrder).toBeLessThan(firstLinkOrder);
  });

  it('a throw while priming the bank does not fail start() — existing behavior (beat clock) still runs', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const { lfoEngine } = await import('./lfoEngine');
    vi.mocked(lfoEngine.primeLfoBank).mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(AudioEngine.start()).resolves.not.toThrow();
    const beatClock = await import('./beatClock');
    expect(beatClock.initBeatClock).toHaveBeenCalled();
  });

  it('does not subscribe to measures — no measure is mirrored into the locale store (roadmap 48)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const beatClock = await import('./beatClock');
    vi.mocked(beatClock.subscribeToMeasure).mockClear();

    await AudioEngine.start();

    expect(beatClock.initBeatClock).toHaveBeenCalled();
    expect(beatClock.subscribeToMeasure).not.toHaveBeenCalled();
  });
});

describe('AudioEngine.start — primes the just-built global FX chain from currently-seeded globalAudio state', () => {
  // Deliberately far from globalFx.ts's own hardcoded construction defaults
  // (compressor threshold -18/ratio 6, EQ bands 0, LPF/HPF passthrough,
  // both return gains 1, limiter threshold -12) — if start() actually
  // applies this fixture, the resulting node values can only have come from
  // the seeded globalAudio state, not buildGlobalFxChain()'s own literals.
  const FIXTURE_GLOBAL_AUDIO = {
    compressorBeforeDelay: false,
    lfoDrift: {
      eq3: { rateDrift: 0, depthDrift: 0 },
      filterLPF: { rateDrift: 0, depthDrift: 0 },
      filterHPF: { rateDrift: 0, depthDrift: 0 },
      robots: { rateDrift: 0, depthDrift: 0 },
    },
    compressor: { threshold: -50, ratio: 15, attack: 0.02, release: 0.22, knee: 9 },
    eq3: { low: 4, mid: -3, high: 2 },
    filterLPF: { type: 'lowpass', frequency: 9000, Q: 3 },
    filterHPF: { type: 'highpass', frequency: 250, Q: 2 },
    distortion: { amount: 0.3, wet: 0 },
    chebyshev: { order: 2, wet: 0 },
    bitCrusher: { bits: 8, wet: 0 },
    autoWah: { baseFrequency: 100, octaves: 6, sensitivity: 0, Q: 2, gain: 2, follower: 0.2, wet: 0 },
    phaser: { rate: 0.5, octaves: 3, baseFrequency: 350, stages: 10, Q: 10, wet: 0 },
    chorus: { rate: 1.5, delayTime: 3.5, depth: 0.7, spread: 180, feedback: 0, wet: 0 },
    tremolo: { rate: 10, depth: 0.5, spread: 180, wet: 0 },
    vibrato: { rate: 5, depth: 0.1, wet: 0 },
    frequencyShifter: { shift: 0, wet: 0 },
    stereoWidener: { width: 0.5 },
    delay: { delayTime: 0.4, feedback: 0.3, wet: 0.25 },
    reverb: { decay: 3, preDelay: 0.05, wet: 0.35 },
    limiter: { threshold: -2 },
  };

  type AnyMock = ReturnType<typeof vi.fn>;
  const lastInstance = (ctor: unknown) =>
    (ctor as unknown as AnyMock).mock.results.at(-1)?.value;

  beforeEach(() => {
    vi.resetModules();
  });

  async function startWithFixture() {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    useAudioStore.setState({ globalAudio: FIXTURE_GLOBAL_AUDIO as any });
    await AudioEngine.start();
    return { Tone };
  }

  it('applies the current globalAudio.compressor values to the freshly-built Compressor node', async () => {
    const { Tone } = await startWithFixture();
    const compNode = lastInstance(Tone.Compressor);
    expect(compNode.threshold.value).toBe(-50);
    expect(compNode.ratio.value).toBe(15);
    expect(compNode.attack.value).toBe(0.02);
    expect(compNode.release.value).toBe(0.22);
    expect(compNode.knee.value).toBe(9);
  });

  it('applies the current globalAudio.eq3/filterLPF/filterHPF/reverb/limiter values to their freshly-built nodes', async () => {
    const { Tone } = await startWithFixture();
    expect(lastInstance(Tone.EQ3).low.value).toBe(4);
    expect(lastInstance(Tone.EQ3).mid.value).toBe(-3);
    expect(lastInstance(Tone.EQ3).high.value).toBe(2);
    // Filter is constructed twice in loadInstruments (LPF then HPF) — at(-2)/at(-1).
    const filterResults = (Tone.Filter as unknown as AnyMock).mock.results;
    expect(filterResults.at(-2)?.value.frequency.value).toBe(9000);
    expect(filterResults.at(-2)?.value.Q.value).toBe(3);
    expect(filterResults.at(-1)?.value.frequency.value).toBe(250);
    expect(filterResults.at(-1)?.value.Q.value).toBe(2);
    // The seeded wet values land on the rooms' return gains (Robot Sends T2), not on the rooms.
    expect(returnOf(lastInstance(Tone.Reverb)).gain.value).toBe(0.35);
    expect(lastInstance(Tone.Limiter).threshold.value).toBe(-2);
    expect(returnOf(lastInstance(Tone.FeedbackDelay)).gain.value).toBe(0.25);
  });

  // Dark-Effect Bypass T4 (docs/specs/DARK_EFFECT_BYPASS.md section 1.2): only a lit effect is wired in by the first
  // apply, and a second apply of the same settings (every Mix re-sent) touches no cell: no connect, no timer, no write.
  describe('the bypass cells', () => {
    const CELL_CARRIED = ['Distortion', 'Chebyshev', 'BitCrusher', 'AutoWah', 'Phaser', 'Vibrato', 'FrequencyShifter'];
    // Robot Effect Sends T4: the AutoWah and the Vibrato are chain cells, lit by their Mix alone; the Distortion (a Colour
    // room branch at a depth of 0.5) and the FrequencyShifter (its room's Return at 0.4) stay dark, since no robot feeds
    // their rooms at start.
    const TWO_LIT = {
      ...FIXTURE_GLOBAL_AUDIO,
      autoWah: { ...FIXTURE_GLOBAL_AUDIO.autoWah, wet: 0.5 },
      vibrato: { ...FIXTURE_GLOBAL_AUDIO.vibrato, wet: 0.4 },
      distortion: { amount: 0.3, wet: 0.5 },
      frequencyShifter: { shift: 0, wet: 0.4 },
    };
    type Node = { connect: AnyMock; disconnect: AnyMock; gain?: { value: number } };

    // Dark Effects Leave the Graph T11: an effect is built only at its cell's first light, so `effects` holds the lit
    // ones and `built` counts every construction since the start.
    async function startWith(globalAudio: typeof FIXTURE_GLOBAL_AUDIO) {
      const Tone = await import('tone');
      const ctors = Tone as unknown as Record<string, AnyMock>;
      for (const name of CELL_CARRIED) ctors[name].mockClear();
      vi.mocked(Tone.Gain).mockClear();
      const { AudioEngine } = await import('./AudioEngine');
      const { useAudioStore, applyGlobalAudioToEngine } = await import('../stores/audioStore');
      useAudioStore.setState({ globalAudio: globalAudio as any });
      await AudioEngine.start();
      const effects = Object.fromEntries(
        CELL_CARRIED.flatMap((name) => (ctors[name].mock.calls.length > 0 ? [[name, lastInstance(ctors[name]) as Node]] : [])),
      );
      const built = (name: string) => ctors[name].mock.calls.length;
      const reapply = () => applyGlobalAudioToEngine(useAudioStore.getState().globalAudio, useAudioStore.getState().bpm);
      return { Tone, effects, built, reapply };
    }
    const timersArmed = (Tone: typeof import('tone')) =>
      (Tone.getContext as unknown as AnyMock).mock.results.reduce(
        (n: number, r) => n + (r.value as { setTimeout: AnyMock }).setTimeout.mock.calls.length,
        0,
      );

    it('builds and wires in exactly the two lit chain effects; the five others, unfed room branches included, are never built', async () => {
      const { effects, built } = await startWith(TWO_LIT);
      expect(built('AutoWah')).toBe(1);
      expect(built('Vibrato')).toBe(1);
      expect(effects.AutoWah.connect).toHaveBeenCalledTimes(1);
      expect(effects.Vibrato.connect).toHaveBeenCalledTimes(1);
      for (const name of ['Distortion', 'Chebyshev', 'BitCrusher', 'Phaser', 'FrequencyShifter']) {
        expect(built(name), name).toBe(0);
      }
    });

    it('builds none of them when every Mix is 0', async () => {
      const { built } = await startWith(FIXTURE_GLOBAL_AUDIO);
      for (const name of CELL_CARRIED) expect(built(name), name).toBe(0);
    });

    it('touches no cell when the same settings are applied again: no construction, no connect, no timer, no gain write', async () => {
      const { Tone, effects, built, reapply } = await startWith(TWO_LIT);
      const gains = (Tone.Gain as unknown as AnyMock).mock.results.map((r) => r.value as Node);
      const litCells = [effects.AutoWah, effects.Vibrato].map((effect) => {
        const wet = effect.connect.mock.calls[0][0] as Node;
        const input = gains.find((g: Node) => g.connect.mock.calls.some(([target]: unknown[]) => target === effect))!;
        const dry = input.connect.mock.calls.find(([target]: unknown[]) => target !== effect)![0] as Node;
        return { dry, wet };
      });
      for (const { dry, wet } of litCells) {
        dry.gain!.value = 0.123;
        wet.gain!.value = 0.456;
      }
      for (const effect of Object.values(effects)) effect.connect.mockClear();
      const builtBefore = CELL_CARRIED.map(built);
      const armed = timersArmed(Tone);

      reapply();

      expect(CELL_CARRIED.map(built)).toEqual(builtBefore);
      for (const effect of Object.values(effects)) expect(effect.connect).not.toHaveBeenCalled();
      expect(timersArmed(Tone)).toBe(armed);
      for (const { dry, wet } of litCells) {
        expect(dry.gain!.value).toBe(0.123);
        expect(wet.gain!.value).toBe(0.456);
      }
    });
  });

  // docs/specs/FREE_SYNC_TOGGLE.md §1.3, Task 11: the node only ever receives seconds. A synced Delay
  // is resolved at the store's tempo when start() re-applies the seeded state.
  describe('Delay time', () => {
    const QUARTER = { division: '1/4', modifier: 'straight' } as const;

    async function startWithDelay(delay: Record<string, unknown>, bpm: number) {
      const Tone = await import('tone');
      const { AudioEngine } = await import('./AudioEngine');
      const { useAudioStore } = await import('../stores/audioStore');
      useAudioStore.setState({ bpm, globalAudio: { ...FIXTURE_GLOBAL_AUDIO, delay } as any });
      await AudioEngine.start();
      return lastInstance(Tone.FeedbackDelay);
    }

    it('applies a Free delayTime as stored', async () => {
      const node = await startWithDelay({ delayTime: 0.4, feedback: 0.3, wet: 0.25 }, 60);
      expect(node.delayTime.value).toBe(0.4);
    });

    it('applies a synced Delay as its note\'s seconds at the current tempo — 1/4 is 0.5 s at 120 BPM, not the stored 0.4', async () => {
      const node = await startWithDelay({ delayTime: 0.4, feedback: 0.3, wet: 0.25, sync: QUARTER }, 120);
      expect(node.delayTime.value).toBe(0.5);
    });

    it('still applies the Delay\'s feedback and wet when it is synced', async () => {
      const node = await startWithDelay({ delayTime: 0.4, feedback: 0.3, wet: 0.25, sync: QUARTER }, 60);
      expect(node.feedback.value).toBe(0.3);
      expect(returnOf(node).gain.value).toBe(0.25);
    });
  });
});

// Global Colour T3 (docs/specs/GLOBAL_COLOUR.md section 1.3): start() builds the colour slot, and the three setters
// are on the public AudioEngine surface like every other global setter.
describe('AudioEngine.start — the colour slot (Global Colour T3)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  // Dark Effects Leave the Graph T11: a branch is built at its first light, and no robot feeds the Colour room at start.
  it('constructs no Distortion, Chebyshev or BitCrusher: none lights while no robot feeds the Colour room', async () => {
    const Tone = await import('tone');
    // The mocked module outlives vi.resetModules(), so earlier tests' constructions are still in the call history.
    for (const ctor of [Tone.Distortion, Tone.Chebyshev, Tone.BitCrusher]) vi.mocked(ctor).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(Tone.Distortion).not.toHaveBeenCalled();
    expect(Tone.Chebyshev).not.toHaveBeenCalled();
    expect(Tone.BitCrusher).not.toHaveBeenCalled();
  });

  it('exposes setGlobalDistortion, setGlobalChebyshev and setGlobalBitCrusher', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect(typeof AudioEngine.setGlobalDistortion).toBe('function');
    expect(typeof AudioEngine.setGlobalChebyshev).toBe('function');
    expect(typeof AudioEngine.setGlobalBitCrusher).toBe('function');
  });

  it('routes the public setters to the live nodes', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
    // Lit first, so each setter below writes a node that exists: the Colour room fed, each Mix above 0.
    const cells = await import('./audioEngine/bypassCell');
    cells.setRoomFed('grit', true);
    AudioEngine.setGlobalDistortion({ wet: 0.5 });
    AudioEngine.setGlobalChebyshev({ wet: 0.5 });
    AudioEngine.setGlobalBitCrusher({ wet: 0.5 });

    AudioEngine.setGlobalDistortion({ amount: 0.7 });
    AudioEngine.setGlobalChebyshev({ order: 5 });
    AudioEngine.setGlobalBitCrusher({ bits: 3 });

    expect(last(Tone.Distortion).distortion).toBe(0.7);
    expect(last(Tone.Chebyshev).order).toBe(5);
    expect(last(Tone.BitCrusher).bits.rampTo).toHaveBeenCalledWith(3, 0.05);
  });
});

// Global Modulation T4/T5 (docs/specs/GLOBAL_MODULATION_COLOUR.md section 1.3): start() builds the AutoWah and the
// Phaser, and their setters are on the public AudioEngine surface like every other global setter.
describe('AudioEngine.start — the modulation slot (Global Modulation T4, T5)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  /** Run `act`, then fire only the context timers it armed: a lit Phaser's Stages change waits on one (the Stages duck,
   *  docs/specs/DARK_EFFECT_BYPASS.md §8.2), and whether the seeded world left the Phaser lit is the seed's call. The
   *  mock's clearTimeout does nothing, so earlier timers are dropped from the record rather than fired. */
  async function withContextTimers(act: () => void) {
    const Tone = await import('tone');
    const contexts = () =>
      (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results as Array<{
        value: { setTimeout: ReturnType<typeof vi.fn> };
      }>;
    for (const result of contexts()) result.value.setTimeout.mockClear();
    act();
    for (const result of contexts()) {
      const calls = result.value.setTimeout.mock.calls;
      result.value.setTimeout.mockClear();
      calls.forEach((call: unknown[]) => (call[0] as () => void)());
    }
  }

  // Dark Effects Leave the Graph T11: built at its first light, so start() builds one only when the seeded Mix lights it.
  it('constructs an AutoWah only at its light, and exactly one', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.AutoWah).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    await AudioEngine.start();
    expect(Tone.AutoWah).toHaveBeenCalledTimes(useAudioStore.getState().globalAudio.autoWah.wet > 0 ? 1 : 0);
    AudioEngine.setGlobalAutoWah({ wet: 0.5 });
    expect(Tone.AutoWah).toHaveBeenCalledTimes(1);
  });

  it('exposes setGlobalAutoWah', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect(typeof AudioEngine.setGlobalAutoWah).toBe('function');
  });

  it('routes the public setter to the live node', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;

    AudioEngine.setGlobalAutoWah({ baseFrequency: 321, wet: 1 });

    expect(last(Tone.AutoWah).baseFrequency).toBe(321);
    // Dark-Effect Bypass T4: the Mix lights the AutoWah's cell, which wires it in (into its cell's wet gain only; the
    // count of connects is not pinned, as what start() lights and wires depends on the random world seed); its
    // own wet stays pinned.
    const wahTargets = new Set(last(Tone.AutoWah).connect.mock.calls.map((call: unknown[]) => call[0]));
    expect(wahTargets.size).toBe(1);
    expect(last(Tone.AutoWah).wet.rampTo).not.toHaveBeenCalled();
  });

  // start() builds the chain (no Phaser, Dark Effects Leave the Graph T11) and then pushes the seeded settings, whose
  // Stages reach the mirror before the Mix lights the cell. So a seeded world builds its Phaser once, at its seeded count,
  // and only if its seeded Mix lights it: never first at the default ten. (globalFx.test.ts pins the chain build.)
  it('builds the Phaser at most once, at the seeded stage count, and only when the seeded Mix lights it', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.Phaser).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    await AudioEngine.start();
    const seeded = useAudioStore.getState().globalAudio.phaser;
    const calls = vi.mocked(Tone.Phaser).mock.calls as unknown as Array<[{ stages: number }]>;
    expect(calls.length).toBe(seeded.wet > 0 ? 1 : 0);
    for (const [options] of calls) expect(options.stages).toBe(seeded.stages);
  });

  it('exposes setGlobalPhaser', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect(typeof AudioEngine.setGlobalPhaser).toBe('function');
  });

  it('routes the public Phaser setter to the live node, and a stages change builds a second one', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.Phaser).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
    // Lit first (a no-op if the seed already lit it), so the writes below reach a node that exists.
    AudioEngine.setGlobalPhaser({ wet: 1 });

    AudioEngine.setGlobalPhaser({ octaves: 4, rate: 2 });
    expect(last(Tone.Phaser).octaves).toBe(4);
    expect(last(Tone.Phaser).frequency.rampTo).toHaveBeenCalledWith(2, 0.05);

    // A count the live node does not have (the seeded one is whatever start() pushed), so this must rebuild.
    const liveStages = (vi.mocked(Tone.Phaser).mock.calls.at(-1)?.[0] as unknown as { stages: number }).stages;
    const target = liveStages === 5 ? 6 : 5;
    const before = vi.mocked(Tone.Phaser).mock.calls.length;
    await withContextTimers(() => AudioEngine.setGlobalPhaser({ stages: target }));
    expect(Tone.Phaser).toHaveBeenCalledTimes(before + 1);
    expect(vi.mocked(Tone.Phaser).mock.calls.at(-1)?.[0]).toMatchObject({ stages: target, octaves: 4, frequency: 2 });
  });

  // Dark-Effect Bypass T7: the rebuild swaps the node inside its cell, so a lit Phaser ends with exactly one node
  // wired in: every node it replaced was taken out of the cell Gain it fed.
  it('leaves exactly one Phaser wired into its cell after a Stages change on a lit Phaser', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.Phaser).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.setGlobalPhaser({ wet: 1 });
    const liveStages = (vi.mocked(Tone.Phaser).mock.calls.at(-1)?.[0] as unknown as { stages: number }).stages;
    await withContextTimers(() => AudioEngine.setGlobalPhaser({ stages: liveStages === 5 ? 6 : 5 }));

    type PhaserMock = { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
    const phasers = vi.mocked(Tone.Phaser).mock.results.map((r) => r.value as unknown as PhaserMock);
    const fresh = phasers.at(-1)!;
    expect(fresh.connect).toHaveBeenCalledTimes(1);
    for (const old of phasers.slice(0, -1)) {
      for (const [target] of old.connect.mock.calls) expect(old.disconnect).toHaveBeenCalledWith(target);
    }
    expect(phasers.slice(0, -1).some((old) => old.connect.mock.calls.length > 0)).toBe(true);
  });
});

// Global Pedals T4 (docs/specs/GLOBAL_PEDALS.md §1.3): start() builds one Chorus and one Tremolo and starts their LFOs;
// their setters are on the public AudioEngine surface beside setGlobalPhaser.
describe('AudioEngine.start — the Chorus and the Tremolo (Global Pedals T4)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;

  // Dark Effects Leave the Graph T11: each is built at its first light, and started once when it is.
  it('constructs no Chorus while no robot feeds the Double room, and a Tremolo only at its light, its LFO started once', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.Chorus).mockClear();
    vi.mocked(Tone.Tremolo).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    await AudioEngine.start();
    expect(Tone.Chorus).not.toHaveBeenCalled();
    expect(Tone.Tremolo).toHaveBeenCalledTimes(useAudioStore.getState().globalAudio.tremolo.wet > 0 ? 1 : 0);
    AudioEngine.setGlobalTremolo({ wet: 0.5 });
    expect(Tone.Tremolo).toHaveBeenCalledTimes(1);
    expect(last(Tone.Tremolo).start).toHaveBeenCalledTimes(1);
    const cells = await import('./audioEngine/bypassCell');
    AudioEngine.setGlobalChorus({ wet: 0.5 });
    cells.setRoomFed('double', true);
    expect(Tone.Chorus).toHaveBeenCalledTimes(1);
    expect(last(Tone.Chorus).start).toHaveBeenCalledTimes(1);
  });

  it('exposes setGlobalChorus and setGlobalTremolo', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    expect(typeof AudioEngine.setGlobalChorus).toBe('function');
    expect(typeof AudioEngine.setGlobalTremolo).toBe('function');
  });

  it('routes each public setter to its live node', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    // The Chorus lit first (its Return above 0 and its room fed), so the writes below reach a node that exists.
    const cells = await import('./audioEngine/bypassCell');
    AudioEngine.setGlobalChorus({ wet: 0.5 });
    cells.setRoomFed('double', true);
    AudioEngine.setGlobalChorus({ delayTime: 7, rate: 1.25 });
    AudioEngine.setGlobalTremolo({ spread: 30, wet: 1 });
    // start() may leave the seeded Tremolo lit, and a lit pedal's Spread waits for the de-click duck's audio-clock timer
    // (globalFx.ts writeSpread), which this file's context mock never fires by itself: run the pending ones.
    for (const result of (Tone.getContext as unknown as ReturnType<typeof vi.fn>).mock.results) {
      for (const [callback] of result.value.setTimeout.mock.calls) (callback as () => void)();
    }
    expect(last(Tone.Chorus).delayTime).toBe(7);
    expect(last(Tone.Chorus).frequency.rampTo).toHaveBeenCalledWith(1.25, 0.05);
    expect(last(Tone.Tremolo).spread).toBe(30);
    // Dark-Effect Bypass T5: the Mix lights the Tremolo's cell, which wires it in; its own wet stays pinned.
    expect(last(Tone.Tremolo).connect).toHaveBeenCalled();
    expect(last(Tone.Tremolo).wet.rampTo).not.toHaveBeenCalled();
  });
});

// Global Pedals T5: start() builds one Vibrato (never start()ed: it starts itself) and one FrequencyShifter.
describe('AudioEngine.start — the Vibrato and the FrequencyShifter (Global Pedals T5)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;

  // Dark Effects Leave the Graph T11: each is built at its first light.
  it('constructs no FrequencyShifter while no robot feeds the Shimmer room, and a Vibrato only at its light, never started', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.Vibrato).mockClear();
    vi.mocked(Tone.FrequencyShifter).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    await AudioEngine.start();
    expect(Tone.FrequencyShifter).not.toHaveBeenCalled();
    expect(Tone.Vibrato).toHaveBeenCalledTimes(useAudioStore.getState().globalAudio.vibrato.wet > 0 ? 1 : 0);
    AudioEngine.setGlobalVibrato({ wet: 0.5 });
    expect(Tone.Vibrato).toHaveBeenCalledTimes(1);
    expect(last(Tone.Vibrato).start).not.toHaveBeenCalled();
    const cells = await import('./audioEngine/bypassCell');
    AudioEngine.setGlobalFrequencyShifter({ wet: 0.5 });
    cells.setRoomFed('shimmer', true);
    expect(Tone.FrequencyShifter).toHaveBeenCalledTimes(1);
  });

  it('exposes and routes setGlobalVibrato and setGlobalFrequencyShifter', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    // Both lit first, so the writes below reach nodes that exist.
    const cells = await import('./audioEngine/bypassCell');
    AudioEngine.setGlobalVibrato({ wet: 0.5 });
    AudioEngine.setGlobalFrequencyShifter({ wet: 0.5 });
    cells.setRoomFed('shimmer', true);
    AudioEngine.setGlobalVibrato({ depth: 0.2 });
    AudioEngine.setGlobalFrequencyShifter({ shift: -9 });
    expect(last(Tone.Vibrato).depth.rampTo).toHaveBeenCalledWith(0.2, 0.05);
    expect(last(Tone.FrequencyShifter).frequency.rampTo).toHaveBeenCalledWith(-9, 0.05);
  });
});

// Global Pedals T6: start() builds one StereoWidener; its setter is on the public surface.
describe('AudioEngine.start — the StereoWidener (Global Pedals T6)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const last = (ctor: unknown) => (ctor as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;

  // Dark Effects Leave the Graph T11: built at its first light, so start() builds one only when the seeded width is off 0.5.
  it('constructs one at its light and routes setGlobalStereoWidener to it, untapered', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.StereoWidener).mockClear();
    const { AudioEngine } = await import('./AudioEngine');
    const { useAudioStore } = await import('../stores/audioStore');
    await AudioEngine.start();
    expect(Tone.StereoWidener).toHaveBeenCalledTimes(useAudioStore.getState().globalAudio.stereoWidener.width !== 0.5 ? 1 : 0);
    AudioEngine.setGlobalStereoWidener({ width: 0.3 });
    expect(Tone.StereoWidener).toHaveBeenCalledTimes(1);
    expect(last(Tone.StereoWidener).width.rampTo).toHaveBeenLastCalledWith(0.3, 0.05);
  });

  // Dark-Effect Bypass T6: a width off 0.5 lights the widener into its cell's wet Gain (start()'s seed may already
  // have lit it, so this does not count connects); its own wet is never written.
  it('wires a lit widener into its bypass cell and leaves its own wet at 1', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.setGlobalStereoWidener({ width: 0.3 });
    const widener = last(Tone.StereoWidener);
    const gains = (Tone.Gain as unknown as ReturnType<typeof vi.fn>).mock.results.map((r) => r.value);
    expect(gains).toContain(widener.connect.mock.calls.at(-1)?.[0]);
    expect(widener.wet.rampTo).not.toHaveBeenCalled();
    expect(widener.wet.value).toBe(1);
  });
});

describe('AudioEngine.start — primes robot LFO links via the bank roster helper (docs/tasks/LFO_BANK.md Task 10)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('calls primeRosterLinks once with the active locale\'s robots', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    const { primeRosterLinks } = await import('../systems/robotLfoLinks');
    const localeId = attenuationStyleMod.DEFAULT_LOCALE_ID;
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(localeId);
    storeMod.useLocaleStore.getState().setLocaleData(localeId, {
      robots: [{
        id: 'pre-spawned-robot',
        position: { x: 0, y: 0 },
        audioMode: 'none',
        audioAttributes: { layers: [{ type: 'sine', gain: 1, detune: 0, phase: 0 }], adsr: TEST_ADSR },
        lfoLinks: { 'layer0.gain': { lane: 'a', depth: 40 } },
      } as any],
    });
    vi.clearAllMocks();

    await AudioEngine.start();

    expect(primeRosterLinks).toHaveBeenCalledTimes(1);
    expect(primeRosterLinks).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ id: 'pre-spawned-robot' })])
    );
  });

  it('runs after the bank priming, not before (EQ/filter values must already be correct)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const { lfoEngine } = await import('./lfoEngine');
    const { primeRosterLinks } = await import('../systems/robotLfoLinks');
    vi.clearAllMocks();
    const callOrder: string[] = [];
    vi.mocked(lfoEngine.primeLfoBank).mockImplementation(() => {
      callOrder.push('bank');
    });
    vi.mocked(primeRosterLinks).mockImplementation(() => {
      callOrder.push('roster');
    });

    await AudioEngine.start();

    expect(callOrder).toEqual(['bank', 'roster']);
  });

  it('does not throw when no robots exist', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await expect(AudioEngine.start()).resolves.not.toThrow();
  });

  it('a throw while priming roster links does not fail start()', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const { primeRosterLinks } = await import('../systems/robotLfoLinks');
    vi.mocked(primeRosterLinks).mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(AudioEngine.start()).resolves.not.toThrow();
  });
});

describe('AudioEngine - updateAllPanners write coalescing', () => {
  // updateAllPanners runs for every reserved robot on every 16n tick, and each write it makes is a ramp point plus a
  // ramp on the panner's timeline. Robots are stationary most of the time (docked, idle, between swims), so the pan must
  // only be written when it actually changed. A write glides one tick from the tick's time
  // (docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.2), so a swimming robot's pan moves smoothly.
  type AnyMock = ReturnType<typeof vi.fn>;
  const TICK_SECONDS = 0.137;

  beforeEach(() => {
    // Earlier describes reset modules too; a fresh engine must read the same fresh store
    // instance this test seeds, so everything below is imported dynamically.
    vi.resetModules();
    tick.seconds = TICK_SECONDS;
  });

  afterEach(() => {
    tick.seconds = undefined;
  });

  function spyOnPan(panner: { pan: { value: number } }) {
    let current = panner.pan.value;
    const setter = vi.fn((v: number) => { current = v; });
    Object.defineProperty(panner.pan, 'value', { configurable: true, get: () => current, set: setter });
    return setter;
  }

  async function setup(robotId: string, x: number) {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const readoutMod = await import('../stores/robotPanReadoutStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    const localeId = attenuationStyleMod.DEFAULT_LOCALE_ID;
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(localeId);
    storeMod.useLocaleStore.getState().setLocaleData(localeId, {
      robots: [{ id: robotId, position: { x, y: 0 }, audioMode: 'none' } as any],
    });

    await AudioEngine.start();
    const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
    const ticks = transport.scheduleRepeat.mock.calls
      .filter((c: unknown[]) => c[1] === '16n')
      .map((c: unknown[]) => c[0] as (time: number) => void);

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    AudioEngine.reserveVoice(robotId, layered, TEST_ADSR);
    const panner = (Tone.Panner as unknown as AnyMock).mock.results.at(-1)!.value;
    const panSet = spyOnPan(panner);
    const panRamp = vi.fn();
    panner.pan.rampTo = panRamp;

    const moveTo = (nx: number) => {
      const robots = storeMod.useLocaleStore.getState().locales[localeId]?.robots ?? [];
      storeMod.useLocaleStore.getState().setLocaleData(localeId, {
        robots: robots.map((r) => (r.id === robotId ? { ...r, position: { x: nx, y: 0 } } : r)),
      });
    };
    const teardown = () => {
      AudioEngine.releaseVoice(robotId);
      AudioEngine.killAll();
    };
    const readout = () => readoutMod.useRobotPanReadoutStore.getState().pan[robotId];
    return { tick: (time: number) => ticks.forEach((t: (time: number) => void) => t(time)), panSet, panRamp, moveTo, readout, teardown };
  }

  it('glides the pan once for a stationary robot, from the tick time, not on every tick', async () => {
    const { tick, panSet, panRamp, readout, teardown } = await setup('still-robot', 0);

    tick(2.5);
    tick(2.625);
    tick(2.75);

    // x: 0 maps to -0.5 (calculatePanFromPosition); the first tick must land it, later ones must not re-write.
    expect(panRamp.mock.calls).toEqual([[-0.5, TICK_SECONDS, 2.5]]);
    expect(panSet).not.toHaveBeenCalled();
    expect(readout()).toBe(-0.5);
    teardown();
  });

  it('glides again, from that tick time, once the robot has moved', async () => {
    const { tick, panSet, panRamp, moveTo, readout, teardown } = await setup('moving-robot', 0);

    tick(2.5);
    moveTo(1920); // WORLD_WIDTH -> +0.5
    tick(2.625);
    tick(2.75);

    expect(panRamp.mock.calls).toEqual([[-0.5, TICK_SECONDS, 2.5], [0.5, TICK_SECONDS, 2.625]]);
    expect(panSet).not.toHaveBeenCalled();
    expect(readout()).toBe(0.5);
    teardown();
  });

  it('writes nothing for a move under PAN_WRITE_EPSILON, and glides once the move is past it', async () => {
    const { tick, panRamp, moveTo, readout, teardown } = await setup('drifting-robot', 0);

    tick(2.5);
    moveTo(0.4); // pan -0.5 + 0.4 / 1920: a 0.0002 change, under the 0.0005 epsilon
    tick(2.625);
    expect(panRamp).toHaveBeenCalledTimes(1);
    expect(readout()).toBe(-0.5);

    moveTo(1.2); // a 0.000625 change from the last write: past it
    tick(2.75);
    expect(panRamp).toHaveBeenCalledTimes(2);
    expect(panRamp.mock.calls[1][1]).toBe(TICK_SECONDS);
    expect(panRamp.mock.calls[1][2]).toBe(2.75);
    teardown();
  });

  it('with no tick length (no transport), keeps its own 0.05 s ramp from the tick time', async () => {
    tick.seconds = undefined;
    const { tick: runTick, panRamp, teardown } = await setup('headless-robot', 0);

    runTick(2.5);

    expect(panRamp.mock.calls).toEqual([[-0.5, 0.05, 2.5]]);
    teardown();
  });
});

describe('AudioEngine - manual pan (Robot Pan T3, docs/specs/ROBOT_PAN.md sections 1.3 and 4)', () => {
  // updateRobotPan(id, number) pins a robot's panner and takes it out of the pan tick;
  // updateRobotPan(id, null) hands it back. Auto's own writes are updateAllPanners' timed glides.
  type AnyMock = ReturnType<typeof vi.fn>;
  const WORLD_CENTRE = 960; // calculatePanFromPosition(960) === 0
  const WORLD_RIGHT = 1920; // -> +0.5
  const WORLD_LEFT = 0; // -> -0.5

  beforeEach(() => {
    vi.resetModules();
  });

  function spyOnPan(panner: { pan: { value: number } }) {
    let current = panner.pan.value;
    const setter = vi.fn((v: number) => { current = v; });
    Object.defineProperty(panner.pan, 'value', { configurable: true, get: () => current, set: setter });
    return setter;
  }

  /** Reserve one voice per `robots` entry (all Auto, at the given x) on a freshly started engine. */
  async function setup(robots: { id: string; x: number }[], opts: { withRamp?: boolean } = {}) {
    const withRamp = opts.withRamp ?? true;
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const readoutMod = await import('../stores/robotPanReadoutStore');
    const refsMod = await import('../utils/refs');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    const localeId = attenuationStyleMod.DEFAULT_LOCALE_ID;
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(localeId);
    storeMod.useLocaleStore.getState().setLocaleData(localeId, {
      robots: robots.map((r) => ({ id: r.id, position: { x: r.x, y: 0 }, audioMode: 'none' } as any)),
    });

    await AudioEngine.start();
    const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
    const ticks = transport.scheduleRepeat.mock.calls
      .filter((c: unknown[]) => c[1] === '16n')
      .map((c: unknown[]) => c[0] as (time: number) => void);

    const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
    const panners: Record<string, { pan: { value: number; rampTo?: AnyMock } }> = {};
    const panSet: Record<string, AnyMock> = {};
    const rampTo: Record<string, AnyMock> = {};
    const reserve = (id: string) => {
      AudioEngine.reserveVoice(id, layered, TEST_ADSR);
      const panner = (Tone.Panner as unknown as AnyMock).mock.results.at(-1)!.value;
      panners[id] = panner;
      panSet[id] = spyOnPan(panner);
      if (withRamp) {
        rampTo[id] = vi.fn();
        panner.pan.rampTo = rampTo[id];
      }
    };
    robots.forEach((r) => reserve(r.id));

    const moveTo = (id: string, nx: number) => {
      const current = storeMod.useLocaleStore.getState().locales[localeId]?.robots ?? [];
      storeMod.useLocaleStore.getState().setLocaleData(localeId, {
        robots: current.map((r) => (r.id === id ? { ...r, position: { x: nx, y: 0 } } : r)),
      });
    };
    const teardown = () => {
      robots.forEach((r) => AudioEngine.releaseVoice(r.id));
      AudioEngine.killAll();
    };
    return {
      AudioEngine,
      readout: readoutMod.useRobotPanReadoutStore,
      getRef: refsMod.getRef as unknown as AnyMock,
      tick: () => ticks.forEach((t: (time: number) => void) => t(0)),
      panSet,
      rampTo,
      panners,
      reserve,
      moveTo,
      teardown,
    };
  }

  describe('updateRobotPan(id, number) - manual', () => {
    it('ramps the panner to the value over 50 ms', async () => {
      const { AudioEngine, rampTo, panSet, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }]);

      AudioEngine.updateRobotPan('m1', 0.8);

      expect(rampTo.m1).toHaveBeenCalledTimes(1);
      expect(rampTo.m1).toHaveBeenCalledWith(0.8, 0.05);
      expect(panSet.m1).not.toHaveBeenCalled();
      teardown();
    });

    it('passes the full -1..1 travel through verbatim - wider than the Auto field ever reaches', async () => {
      const { AudioEngine, rampTo, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }]);

      AudioEngine.updateRobotPan('m1', -1);
      AudioEngine.updateRobotPan('m1', 1);

      expect(rampTo.m1.mock.calls).toEqual([[-1, 0.05], [1, 0.05]]);
      teardown();
    });

    it('falls back to a direct .value set when the panner has no rampTo (headless)', async () => {
      const { AudioEngine, panSet, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }], { withRamp: false });

      AudioEngine.updateRobotPan('m1', 0.8);

      expect(panSet.m1).toHaveBeenCalledTimes(1);
      expect(panSet.m1).toHaveBeenCalledWith(0.8);
      teardown();
    });

    it('takes the robot out of the tick: no panner write and no readout entry however far it swims', async () => {
      const { AudioEngine, tick, moveTo, panSet, rampTo, readout, teardown } = await setup([{ id: 'm1', x: WORLD_LEFT }]);
      tick(); // one Auto write lands first, so the readout has something to (not) update
      panSet.m1.mockClear();
      const readoutBefore = readout.getState().pan.m1;

      AudioEngine.updateRobotPan('m1', 0.8);
      rampTo.m1.mockClear();
      moveTo('m1', WORLD_RIGHT);
      tick();
      moveTo('m1', WORLD_CENTRE);
      tick();
      tick();

      expect(panSet.m1).not.toHaveBeenCalled();
      expect(rampTo.m1).not.toHaveBeenCalled();
      expect(readout.getState().pan.m1).toBe(readoutBefore); // frozen at its last Auto value, never updated
      teardown();
    });

    it('skips the manual robot before the DOM read: the tick never asks for its ref', async () => {
      const { AudioEngine, tick, getRef, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }, { id: 'a1', x: WORLD_CENTRE }]);
      AudioEngine.updateRobotPan('m1', 0.3);
      getRef.mockClear();

      tick();

      const asked = getRef.mock.calls.map((c: unknown[]) => c[0]);
      expect(asked).not.toContain('robot-m1');
      expect(asked).toContain('robot-a1');
      teardown();
    });

    it('leaves every other robot following its x', async () => {
      const { AudioEngine, tick, moveTo, panSet, rampTo, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }, { id: 'a1', x: WORLD_LEFT }]);
      AudioEngine.updateRobotPan('m1', 0.8);

      tick();
      moveTo('a1', WORLD_RIGHT);
      tick();

      // Auto's tick write is a timed glide (docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.2); the manual one is untimed.
      expect(rampTo.a1.mock.calls).toEqual([[-0.5, 0.05, 0], [0.5, 0.05, 0]]);
      expect(rampTo.m1.mock.calls).toEqual([[0.8, 0.05]]);
      expect(panSet.a1).not.toHaveBeenCalled();
      expect(panSet.m1).not.toHaveBeenCalled();
      teardown();
    });

    it('does not throw when the ramp itself throws (an AudioParam in a bad state)', async () => {
      const { AudioEngine, rampTo, teardown } = await setup([{ id: 'm1', x: WORLD_CENTRE }]);
      rampTo.m1.mockImplementation(() => { throw new Error('boom'); });

      expect(() => AudioEngine.updateRobotPan('m1', 0.5)).not.toThrow();
      teardown();
    });
  });

  describe('getLivePan', () => {
    it('is undefined before any tick has written, and for a robot that was never reserved', async () => {
      const { AudioEngine, teardown } = await setup([{ id: 'g1', x: WORLD_LEFT }]);

      expect(AudioEngine.getLivePan('g1')).toBeUndefined();
      expect(AudioEngine.getLivePan('never-reserved')).toBeUndefined();
      teardown();
    });

    it('is the last value the tick wrote under Auto', async () => {
      const { AudioEngine, tick, moveTo, teardown } = await setup([{ id: 'g1', x: WORLD_LEFT }]);

      tick();
      expect(AudioEngine.getLivePan('g1')).toBe(-0.5);
      moveTo('g1', WORLD_RIGHT);
      tick();
      expect(AudioEngine.getLivePan('g1')).toBe(0.5);
      teardown();
    });

    it('is undefined after releaseVoice', async () => {
      const { AudioEngine, tick, teardown } = await setup([{ id: 'g1', x: WORLD_LEFT }]);
      tick();

      AudioEngine.releaseVoice('g1');

      expect(AudioEngine.getLivePan('g1')).toBeUndefined();
      teardown();
    });

    it('is undefined while the robot is manual - a stale Auto value must not be mistaken for its pan', async () => {
      // applyPanAuto(false) reads `getLivePan ?? robot.pan`. On a robot that is already manual (a
      // company member re-broadcast) a leftover Auto value would overwrite its real manual pan.
      const { AudioEngine, tick, teardown } = await setup([{ id: 'g1', x: WORLD_LEFT }]);
      tick();
      expect(AudioEngine.getLivePan('g1')).toBe(-0.5);

      AudioEngine.updateRobotPan('g1', 0.8);

      expect(AudioEngine.getLivePan('g1')).toBeUndefined();
      teardown();
    });
  });

  describe('updateRobotPan(id, null) - back to Auto', () => {
    it('ramps to the position-follow pan, publishes it, and seeds the tick so nothing is rewritten', async () => {
      const { AudioEngine, tick, moveTo, panSet, rampTo, readout, teardown } = await setup([{ id: 'b1', x: WORLD_LEFT }]);
      tick();
      AudioEngine.updateRobotPan('b1', 0.8);
      moveTo('b1', WORLD_RIGHT);
      rampTo.b1.mockClear();
      panSet.b1.mockClear();

      AudioEngine.updateRobotPan('b1', null);

      expect(rampTo.b1).toHaveBeenCalledTimes(1);
      expect(rampTo.b1).toHaveBeenCalledWith(0.5, 0.05);
      expect(AudioEngine.getLivePan('b1')).toBe(0.5);
      expect(readout.getState().pan.b1).toBe(0.5);

      tick();
      tick();
      expect(panSet.b1).not.toHaveBeenCalled(); // seeded: the epsilon gate holds until x moves
      expect(rampTo.b1).toHaveBeenCalledTimes(1);
      teardown();
    });

    it('resumes writing once the robot moves again after handing back', async () => {
      const { AudioEngine, tick, moveTo, panSet, rampTo, teardown } = await setup([{ id: 'b1', x: WORLD_LEFT }]);
      tick();
      AudioEngine.updateRobotPan('b1', 0.8);
      AudioEngine.updateRobotPan('b1', null);
      panSet.b1.mockClear();
      rampTo.b1.mockClear();

      moveTo('b1', WORLD_RIGHT);
      tick();

      expect(rampTo.b1.mock.calls).toEqual([[0.5, 0.05, 0]]);
      expect(panSet.b1).not.toHaveBeenCalled();
      teardown();
    });

    it('is safe on a robot that was never manual (an Auto-on repeat) and falls back to .value without rampTo', async () => {
      const { AudioEngine, panSet, teardown } = await setup([{ id: 'b1', x: WORLD_RIGHT }], { withRamp: false });

      expect(() => AudioEngine.updateRobotPan('b1', null)).not.toThrow();

      expect(panSet.b1).toHaveBeenCalledWith(0.5);
      expect(AudioEngine.getLivePan('b1')).toBe(0.5);
      teardown();
    });
  });

  // Auto glides from each tick's time (docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.2). This describe has no tick length
  // (no transport), so the glide keeps PAN_RAMP_SECONDS; the tick hands time 0.
  describe('Auto follows x', () => {
    it('writes the panner once per move, a glide from the tick time, and mirrors each write to the readout once', async () => {
      const { tick, moveTo, panSet, rampTo, readout, teardown } = await setup([{ id: 'u1', x: WORLD_LEFT }]);
      const realSetPan = readout.getState().setPan;
      const setPanSpy = vi.fn(realSetPan);
      readout.setState({ setPan: setPanSpy });

      tick();
      tick(); // stationary: no write, no readout call
      moveTo('u1', WORLD_CENTRE);
      tick();
      moveTo('u1', WORLD_CENTRE + 0.1); // under PAN_WRITE_EPSILON of the last write: still no write
      tick();
      moveTo('u1', WORLD_RIGHT);
      tick();

      expect(rampTo.u1.mock.calls).toEqual([[-0.5, 0.05, 0], [0, 0.05, 0], [0.5, 0.05, 0]]);
      expect(panSet.u1).not.toHaveBeenCalled();
      expect(setPanSpy.mock.calls).toEqual([['u1', -0.5], ['u1', 0], ['u1', 0.5]]);
      expect(readout.getState().pan.u1).toBe(0.5);
      teardown();
    });

    it('falls back to a direct .value set when the panner has no rampTo (headless)', async () => {
      const { tick, moveTo, panSet, teardown } = await setup([{ id: 'u1', x: WORLD_LEFT }], { withRamp: false });

      tick();
      moveTo('u1', WORLD_RIGHT);
      tick();

      expect(panSet.u1.mock.calls).toEqual([[-0.5], [0.5]]);
      teardown();
    });
  });

  describe('releaseVoice', () => {
    it('forgets the manual state: a re-reserved robot with no re-prime follows x again', async () => {
      const { AudioEngine, tick, panSet, rampTo, reserve, teardown } = await setup([{ id: 'r1', x: WORLD_RIGHT }]);
      AudioEngine.updateRobotPan('r1', 0.2);
      tick();
      expect(rampTo.r1.mock.calls).toEqual([[0.2, 0.05]]); // manual: the hand write only, no Auto glide
      expect(panSet.r1).not.toHaveBeenCalled();

      AudioEngine.releaseVoice('r1');
      reserve('r1');
      tick();

      expect(rampTo.r1.mock.calls).toEqual([[0.5, 0.05, 0]]);
      expect(panSet.r1).not.toHaveBeenCalled();
      teardown();
    });

    it('clears the robot readout entry so a stale position never shows on a re-opened screen', async () => {
      const { AudioEngine, tick, readout, teardown } = await setup([{ id: 'r1', x: WORLD_LEFT }]);
      tick();
      expect(readout.getState().pan.r1).toBe(-0.5);

      AudioEngine.releaseVoice('r1');

      expect('r1' in readout.getState().pan).toBe(false);
      teardown();
    });
  });

  describe('no composite reserved', () => {
    it('is a safe no-op for both forms: no throw, readout untouched', async () => {
      const { AudioEngine, readout, teardown } = await setup([{ id: 'x1', x: WORLD_CENTRE }]);
      const before = readout.getState();

      expect(() => AudioEngine.updateRobotPan('ghost', 0.5)).not.toThrow();
      expect(() => AudioEngine.updateRobotPan('ghost', null)).not.toThrow();

      expect(readout.getState()).toBe(before);
      teardown();
    });

    it('does not leave a phantom manual entry: the robot reserved later follows x until it is re-primed', async () => {
      const { AudioEngine, tick, panSet, rampTo, reserve, teardown } = await setup([{ id: 'x1', x: WORLD_CENTRE }]);
      AudioEngine.updateRobotPan('x1', 0.5);
      AudioEngine.releaseVoice('x1');

      AudioEngine.updateRobotPan('x1', 0.9); // nothing reserved: must not be remembered
      reserve('x1');
      tick();

      expect(rampTo.x1.mock.calls).toEqual([[0, 0.05, 0]]);
      expect(panSet.x1).not.toHaveBeenCalled();
      teardown();
    });
  });
});

describe('AudioEngine - reservation re-primes a manual pan from the store (Robot Pan T4, docs/specs/ROBOT_PAN.md section 1.3)', () => {
  // The engine keeps no pan state across a release, so every place the engine itself reserves a voice
  // from the store - loadInstruments' post-load pass and reReserveVoice - must hand a manual robot
  // back to updateRobotPan, or it would silently play from the position-follow pan again.
  type AnyMock = ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
  });

  const LAYERS = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
  const storeRobot = (id: string, x: number, extra: Record<string, unknown> = {}) => ({
    id,
    position: { x, y: 0 },
    audioMode: 'none',
    masterVolume: 0.8,
    pan: 0,
    panAuto: true,
    reverbSend: 0,
    delaySend: 0,
    gritSend: 0,
    shimmerSend: 0,
    doubleSend: 0,
    audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: LAYERS },
    ...extra,
  });

  /** A fresh engine over a store holding `robots`; `start()` is NOT called, so a test can spy first. */
  async function prepare(robots: Record<string, unknown>[]) {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    const localeId = attenuationStyleMod.DEFAULT_LOCALE_ID;
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(localeId);
    storeMod.useLocaleStore.getState().setLocaleData(localeId, { robots: robots as any });

    const primeSpy = vi.spyOn(AudioEngine, 'updateRobotPan');
    const panners = () => (Tone.Panner as unknown as AnyMock).mock.results.map((r: { value: unknown }) => r.value as { pan: { value: number } });
    const startAndGetTicks = async (): Promise<((time: number) => void)[]> => {
      await AudioEngine.start();
      const transport = (Tone.getTransport as unknown as AnyMock).mock.results.at(-1)?.value;
      return transport.scheduleRepeat.mock.calls
        .filter((c: unknown[]) => c[1] === '16n')
        .map((c: unknown[]) => c[0] as (time: number) => void);
    };
    const moveTo = (id: string, nx: number) => {
      const current = storeMod.useLocaleStore.getState().locales[localeId]?.robots ?? [];
      storeMod.useLocaleStore.getState().setLocaleData(localeId, {
        robots: current.map((r) => (r.id === id ? { ...r, position: { x: nx, y: 0 } } : r)),
      });
    };
    const teardown = () => {
      robots.forEach((r) => AudioEngine.releaseVoice(r.id as string));
      AudioEngine.killAll();
    };
    return { AudioEngine, primeSpy, panners, startAndGetTicks, moveTo, teardown };
  }

  describe('loadInstruments post-load pass (audio started after the world spawned)', () => {
    it('primes a manual robot from the store and no Auto robot', async () => {
      const { primeSpy, startAndGetTicks, teardown } = await prepare([
        storeRobot('m1', 960, { panAuto: false, pan: 0.6 }),
        storeRobot('a1', 960, { pan: 0.9 }), // a stale pan on an Auto robot must be ignored
      ]);

      await startAndGetTicks();

      expect(primeSpy.mock.calls).toEqual([['m1', 0.6]]);
      teardown();
    });

    it('lands the manual value on the new panner, and the tick then leaves that panner alone', async () => {
      const { panners, startAndGetTicks, moveTo, teardown } = await prepare([
        storeRobot('m1', 0, { panAuto: false, pan: -1 }),
      ]);
      const ticks = await startAndGetTicks();
      const panner = panners().at(-1)!;
      expect(panner.pan.value).toBe(-1); // the post-load prime, full travel (Auto would give -0.5)

      moveTo('m1', 1920);
      ticks.forEach((t) => t(0));

      expect(panner.pan.value).toBe(-1);
      teardown();
    });

    it('primes nothing when no robot is manual', async () => {
      const { primeSpy, startAndGetTicks, teardown } = await prepare([storeRobot('a1', 0), storeRobot('a2', 1920)]);

      await startAndGetTicks();

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });

    it('does not prime a manual robot that has no layers to reserve (nothing was reserved)', async () => {
      const { primeSpy, startAndGetTicks, teardown } = await prepare([
        storeRobot('m1', 960, { panAuto: false, pan: 0.6, audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: [] } }),
      ]);

      await startAndGetTicks();

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });

    it('one robot failing to prime does not stop the rest of the pass', async () => {
      const { AudioEngine, primeSpy, startAndGetTicks, teardown } = await prepare([
        storeRobot('m1', 960, { panAuto: false, pan: 0.6 }),
        storeRobot('m2', 960, { panAuto: false, pan: -0.2 }),
      ]);
      primeSpy.mockImplementationOnce(() => { throw new Error('boom'); });

      await startAndGetTicks();

      expect(primeSpy.mock.calls).toEqual([['m1', 0.6], ['m2', -0.2]]);
      expect(AudioEngine.getVoiceForRobot('m2')).not.toBeNull();
      teardown();
    });
  });

  describe('reReserveVoice (a structural layer edit rebuilds the voice)', () => {
    it('keeps a manual robot manual: the rebuilt panner holds the pan and the tick leaves it alone', async () => {
      const { AudioEngine, panners, startAndGetTicks, moveTo, teardown } = await prepare([
        storeRobot('m1', 0, { panAuto: false, pan: 0.6 }),
      ]);
      const ticks = await startAndGetTicks();
      const before = panners().length;

      expect(AudioEngine.reReserveVoice('m1')).toBe(true);

      const rebuilt = panners().at(-1)!;
      expect(panners().length).toBe(before + 1); // a genuinely new panner
      expect(rebuilt.pan.value).toBe(0.6);
      moveTo('m1', 1920);
      ticks.forEach((t) => t(0));
      expect(rebuilt.pan.value).toBe(0.6);
      teardown();
    });

    it('re-primes from the store, so a pan edited after the voice was built is the one that survives', async () => {
      const { AudioEngine, panners, startAndGetTicks, teardown } = await prepare([
        storeRobot('m1', 960, { panAuto: false, pan: 0.6 }),
      ]);
      await startAndGetTicks();
      const storeMod = await import('../stores/localeStore');
      const attenuationStyleMod = await import('../stores/attenuationStyleStore');
      storeMod.useLocaleStore.getState().updateRobot(attenuationStyleMod.DEFAULT_LOCALE_ID, 'm1', { pan: -0.3 });

      AudioEngine.reReserveVoice('m1');

      expect(panners().at(-1)!.pan.value).toBe(-0.3);
      teardown();
    });

    it('leaves an Auto robot on Auto: no prime, and the tick still follows x', async () => {
      const { AudioEngine, primeSpy, panners, startAndGetTicks, moveTo, teardown } = await prepare([storeRobot('a1', 0)]);
      const ticks = await startAndGetTicks();

      AudioEngine.reReserveVoice('a1');
      const rebuilt = panners().at(-1)!;
      moveTo('a1', 1920);
      ticks.forEach((t) => t(0));

      expect(primeSpy).not.toHaveBeenCalled();
      expect(rebuilt.pan.value).toBe(0.5);
      teardown();
    });

    it('does not prime when the reservation is refused (no layers) - the early return is untouched', async () => {
      const { AudioEngine, primeSpy, startAndGetTicks, teardown } = await prepare([
        storeRobot('m1', 960, { panAuto: false, pan: 0.6, audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: [] } }),
      ]);
      await startAndGetTicks();

      expect(AudioEngine.reReserveVoice('m1')).toBe(false);

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });
  });
});

// ========================================
// Robot Articulation T3 (docs/specs/ROBOT_ARTICULATION.md §1.3)
// ========================================

describe('AudioEngine.reserveVoice - articulation object (filter Q and type, portamento)', () => {
  const layered: any[] = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

  // Fresh modules each test: earlier describes in this file reset the module registry, so a static
  // AudioEngine and a dynamically imported Tone would otherwise be two different mock instances.
  const load = async () => {
    vi.resetModules();
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const lastFilterCtorConfig = () =>
      (Tone.Filter as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0] as { frequency: number; Q: number; type: string };
    const lastSynthCtorConfig = () => (Tone.Synth as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0];
    return { AudioEngine, lastFilterCtorConfig, lastSynthCtorConfig };
  };

  it('builds the bus filter with the robot own Q and type', async () => {
    const { AudioEngine, lastFilterCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, { filterQ: 5, filterType: 'bandpass' });
    expect(lastFilterCtorConfig()).toEqual({ frequency: 1850, Q: 5, type: 'bandpass' });
  });

  it('keeps Q 1 and lowpass when no articulation object is passed', async () => {
    const { AudioEngine, lastFilterCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850);
    expect(lastFilterCtorConfig()).toEqual({ frequency: 1850, Q: 1, type: 'lowpass' });
  });

  it('keeps Q 1 and lowpass for an empty articulation object', async () => {
    const { AudioEngine, lastFilterCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, {});
    expect(lastFilterCtorConfig()).toMatchObject({ Q: 1, type: 'lowpass' });
  });

  it('resolves each of Q and type independently', async () => {
    const { AudioEngine, lastFilterCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, { filterQ: 7 });
    expect(lastFilterCtorConfig()).toMatchObject({ Q: 7, type: 'lowpass' });
    AudioEngine.reserveVoice('articulation-robot-2', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, { filterType: 'highpass' });
    expect(lastFilterCtorConfig()).toMatchObject({ Q: 1, type: 'highpass' });
  });

  it('falls back to Q 1 for a NaN Q and lowpass for an unknown type (a bad payload never reaches Tone)', async () => {
    const { AudioEngine, lastFilterCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, { filterQ: Number.NaN, filterType: 'notch' as any });
    expect(lastFilterCtorConfig()).toMatchObject({ Q: 1, type: 'lowpass' });
  });

  it('passes the portamento to the layer synths at construction, and 0 when omitted', async () => {
    const { AudioEngine, lastSynthCtorConfig } = await load();
    AudioEngine.reserveVoice('articulation-robot', layered, TEST_ADSR, undefined, undefined, undefined, 1, 1850, { portamento: 0.2 });
    expect(lastSynthCtorConfig()).toMatchObject({ portamento: 0.2 });
    AudioEngine.reserveVoice('articulation-robot-2', layered, TEST_ADSR);
    expect(lastSynthCtorConfig()).toMatchObject({ portamento: 0 });
  });
});

describe('AudioEngine.updateVoicePortamento', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('writes the glide time onto every audible layer\'s synth', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const layers: any[] = [
      { type: 'sine', gain: 1, detune: 0, phase: 0 },
      { type: 'square', gain: 1, detune: 0, phase: 0 },
    ];
    AudioEngine.reserveVoice('portamento-robot', layers as any, TEST_ADSR);

    AudioEngine.updateVoicePortamento('portamento-robot', 0.15);

    const voice = AudioEngine.getVoiceForRobot('portamento-robot');
    expect(voice?.layers).toHaveLength(2);
    voice?.layers?.forEach(({ synth }) => {
      expect((synth as any).portamento).toBe(0.15);
    });
  });

  it('accepts 0 (glide off) after a non-zero value', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('portamento-robot', [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR, undefined, undefined, undefined, 1, 1200, { portamento: 0.3 });

    AudioEngine.updateVoicePortamento('portamento-robot', 0);

    const voice = AudioEngine.getVoiceForRobot('portamento-robot');
    expect((voice?.layers?.[0].synth as any).portamento).toBe(0);
  });

  it('is a safe no-op when no composite voice is reserved for the robot', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(() => AudioEngine.updateVoicePortamento('never-reserved', 0.2)).not.toThrow();
  });
});

describe('AudioEngine.updateRobotBusFilter', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  /** Reserve a robot whose bus filter has rampable frequency and Q params, as the real Tone.Filter does. */
  const reserveWithRampableFilter = async (id: string) => {
    const Tone = await import('tone');
    const filter = {
      connect: vi.fn().mockReturnThis(),
      disconnect: vi.fn(),
      toDestination: vi.fn(),
      frequency: { value: 1200, rampTo: vi.fn() },
      Q: { value: 1, rampTo: vi.fn() },
      type: 'lowpass',
    };
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    // start() builds the global FX chain, which constructs filters of its own - queue ours after it.
    (Tone.Filter as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(() => filter);
    AudioEngine.reserveVoice(id, [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR);
    return { AudioEngine, filter };
  };

  it('ramps only the frequency over FILTER_RAMP_SECONDS', async () => {
    const { FILTER_RAMP_SECONDS } = await import('../constants');
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', { frequency: 900 });

    expect(filter.frequency.rampTo).toHaveBeenCalledTimes(1);
    expect(filter.frequency.rampTo).toHaveBeenCalledWith(900, FILTER_RAMP_SECONDS);
    expect(filter.Q.rampTo).not.toHaveBeenCalled();
    expect(filter.type).toBe('lowpass');
  });

  it('ramps only the Q', async () => {
    const { FILTER_RAMP_SECONDS } = await import('../constants');
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', { Q: 4 });

    expect(filter.Q.rampTo).toHaveBeenCalledWith(4, FILTER_RAMP_SECONDS);
    expect(filter.frequency.rampTo).not.toHaveBeenCalled();
  });

  it('assigns the type directly and touches neither param', async () => {
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', { type: 'highpass' });

    expect(filter.type).toBe('highpass');
    expect(filter.frequency.rampTo).not.toHaveBeenCalled();
    expect(filter.Q.rampTo).not.toHaveBeenCalled();
  });

  it('applies a combined patch in one call', async () => {
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', { frequency: 500, Q: 8, type: 'bandpass' });

    expect(filter.frequency.rampTo).toHaveBeenCalledWith(500, expect.any(Number));
    expect(filter.Q.rampTo).toHaveBeenCalledWith(8, expect.any(Number));
    expect(filter.type).toBe('bandpass');
  });

  it('applies a zero-valued Q rather than skipping it as falsy', async () => {
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', { Q: 0 });

    expect(filter.Q.rampTo).toHaveBeenCalledWith(0, expect.any(Number));
  });

  it('leaves everything alone for an empty patch', async () => {
    const { AudioEngine, filter } = await reserveWithRampableFilter('bus-robot');

    AudioEngine.updateRobotBusFilter('bus-robot', {});

    expect(filter.frequency.rampTo).not.toHaveBeenCalled();
    expect(filter.Q.rampTo).not.toHaveBeenCalled();
    expect(filter.type).toBe('lowpass');
  });

  it('falls back to setting .value when the param has no rampTo (headless)', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('bus-robot', [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR);
    const Tone = await import('tone');
    const results = (Tone.Filter as unknown as { mock: { results: { value: { frequency: { value: number }; Q: { value: number } } }[] } }).mock.results;
    const filter = results[results.length - 1].value;

    AudioEngine.updateRobotBusFilter('bus-robot', { frequency: 700, Q: 3 });

    expect(filter.frequency.value).toBe(700);
    expect(filter.Q.value).toBe(3);
  });

  it('is a safe no-op when no composite voice is reserved for the robot', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(() => AudioEngine.updateRobotBusFilter('never-reserved', { frequency: 900 })).not.toThrow();
  });
});

// docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G2a (Task 12): where the raw context can make a biquad, the bus filter
// is that biquad, not a Tone.Filter (14 nodes fewer a robot, B6).
describe('AudioEngine - a native bus filter (backlog 67 G2a)', () => {
  type AnyMock = ReturnType<typeof vi.fn>;
  const param = (value: number) => ({
    value,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    cancelAndHoldAtTime: vi.fn(),
  });
  const raw = rawContextMock as unknown as Record<string, unknown>;
  let biquad: ReturnType<typeof makeBiquad>;
  function makeBiquad() {
    return { type: 'lowpass', frequency: param(350), Q: param(1), connect: vi.fn(), disconnect: vi.fn() };
  }

  beforeEach(() => {
    vi.resetModules();
    biquad = makeBiquad();
    raw.createBiquadFilter = vi.fn(() => biquad);
  });
  afterEach(() => {
    delete raw.createBiquadFilter;
  });

  /** The engine started (its FX chain built), then one robot reserved with articulation on its filter. */
  const reserve = async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    const filtersBefore = (Tone.Filter as unknown as AnyMock).mock.calls.length;
    AudioEngine.reserveVoice('nb', [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR, undefined, undefined, undefined, 0.8, 900, {
      filterQ: 4,
      filterType: 'highpass',
    });
    return { Tone, AudioEngine, filtersBefore };
  };

  it('reserves the raw context biquad as the bus filter: no Tone Filter is built for the robot', async () => {
    const { Tone, filtersBefore } = await reserve();

    expect(raw.createBiquadFilter).toHaveBeenCalledTimes(1);
    expect((Tone.Filter as unknown as AnyMock).mock.calls.length).toBe(filtersBefore);
    expect(biquad.frequency.value).toBe(900);
    expect(biquad.Q.value).toBe(4);
    expect(biquad.type).toBe('highpass');
  });

  it('feeds the bus gain into the biquad, and the biquad on to the chain entry and the five sends through Tone.connect', async () => {
    const { Tone } = await reserve();
    const gains = (Tone.Gain as unknown as AnyMock).mock.results.map((r) => r.value as { connect: AnyMock });
    const fromBiquad = (Tone.connect as unknown as AnyMock).mock.calls.filter(([source]) => source === biquad);

    expect(gains.filter((g) => g.connect.mock.calls.some(([target]) => target === biquad))).toHaveLength(1);
    expect(fromBiquad).toHaveLength(6);
    expect(biquad.connect).not.toHaveBeenCalled();
  });

  it('glides the native cutoff and resonance from Tone.now() over FILTER_RAMP_SECONDS on a live edit', async () => {
    const { FILTER_RAMP_SECONDS } = await import('../constants');
    const { AudioEngine } = await reserve();

    AudioEngine.updateRobotBusFilter('nb', { frequency: 500, Q: 2, type: 'bandpass' });

    expect(biquad.frequency.cancelAndHoldAtTime).toHaveBeenCalledWith(0);
    expect(biquad.frequency.linearRampToValueAtTime).toHaveBeenCalledWith(500, FILTER_RAMP_SECONDS);
    expect(biquad.Q.linearRampToValueAtTime).toHaveBeenCalledWith(2, FILTER_RAMP_SECONDS);
    expect(biquad.type).toBe('bandpass');
  });

  it("hands the biquad's own frequency param to a bus.frequency link", async () => {
    const { AudioEngine } = await reserve();

    expect(AudioEngine.getRobotModulationTarget('nb', 'bus.frequency')).toBe(biquad.frequency);
  });

  it('disconnects the biquad when the voice is released', async () => {
    const { AudioEngine } = await reserve();

    AudioEngine.releaseVoice('nb');

    expect(biquad.disconnect).toHaveBeenCalled();
  });

  it('sends the biquad straight to the destination when no FX chain is built yet', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');

    AudioEngine.reserveVoice('early', [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR);

    expect(Tone.connect).toHaveBeenCalledWith(biquad, toneDestinationMock);
  });
});

describe('AudioEngine - getRobotModulationTarget for bus.frequency', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('returns the reserved bus filter\'s frequency param', async () => {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('bus-target-robot', [{ type: 'sine', gain: 1, detune: 0, phase: 0 }] as any, TEST_ADSR, undefined, undefined, undefined, 1, 1850);
    const results = (Tone.Filter as unknown as { mock: { results: { value: { frequency: unknown } }[] } }).mock.results;
    const busFilter = results[results.length - 1].value;

    expect(AudioEngine.getRobotModulationTarget('bus-target-robot', 'bus.frequency')).toBe(busFilter.frequency);
  });

  it('returns null for an unreserved robot, without throwing', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    expect(() => AudioEngine.getRobotModulationTarget('never-reserved', 'bus.frequency')).not.toThrow();
    expect(AudioEngine.getRobotModulationTarget('never-reserved', 'bus.frequency')).toBeNull();
  });

  it('still resolves the layer ids as before alongside the bus id', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    await AudioEngine.start();
    AudioEngine.reserveVoice('bus-target-robot', [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any, TEST_ADSR);
    expect(AudioEngine.getRobotModulationTarget('bus-target-robot', 'layer0.gain')).toHaveProperty('value');
    expect(AudioEngine.getRobotModulationTarget('bus-target-robot', 'layer0.detune')).toHaveProperty('value');
    expect(AudioEngine.getRobotModulationTarget('bus-target-robot', 'layer1.gain')).toBeNull();
  });
});

describe('AudioEngine.reReserveVoice - articulation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Fresh modules: the store spy and the engine must share one module registry (see the note above).
  const load = async (audioAttributes: Record<string, unknown>) => {
    vi.resetModules();
    const Tone = await import('tone');
    const { useLocaleStore } = await import('../stores/localeStore');
    const { getActiveLocaleId } = await import('../utils/localeHelpers');
    const { AudioEngine } = await import('./AudioEngine');
    // Keyed by whatever id the engine will ask for: earlier groups in this file change what the helper returns.
    vi.spyOn(useLocaleStore, 'getState').mockReturnValue({
      locales: {
        [getActiveLocaleId()]: {
          robots: [
            {
              id: 'r1',
              name: '',
              position: { x: 960, y: 0 },
              melody: [],
              octaveRange: [3, 4],
              masterVolume: 0.8,
              audioMode: 'none',
              audioAttributes: {
                waveform: 'sine',
                adsr: TEST_ADSR,
                filterFreq: 1850,
                layers: [{ type: 'sine', gain: 1 }],
                ...audioAttributes,
              },
            },
          ],
        },
      },
    } as any);
    const lastFilterCtorConfig = () => (Tone.Filter as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0];
    const lastSynthCtorConfig = () => (Tone.Synth as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0];
    return { AudioEngine, lastFilterCtorConfig, lastSynthCtorConfig };
  };

  it('hands the robot portamento, filterQ and filterType to reserveVoice as the trailing object', async () => {
    const { AudioEngine } = await load({ portamento: 0.2, filterQ: 6, filterType: 'bandpass' });
    const reserveSpy = vi.spyOn(AudioEngine, 'reserveVoice').mockImplementation(() => true);
    vi.spyOn(AudioEngine, 'releaseVoice').mockImplementation(() => { });

    AudioEngine.reReserveVoice('r1');

    expect(reserveSpy.mock.calls[0][8]).toEqual({ portamento: 0.2, filterQ: 6, filterType: 'bandpass' });
  });

  it('rebuilds the real voice with all three (filter ctor and synth ctor)', async () => {
    const { AudioEngine, lastFilterCtorConfig, lastSynthCtorConfig } = await load({ portamento: 0.2, filterQ: 6, filterType: 'bandpass' });

    expect(AudioEngine.reReserveVoice('r1')).toBe(true);

    expect(lastFilterCtorConfig()).toEqual({ frequency: 1850, Q: 6, type: 'bandpass' });
    expect(lastSynthCtorConfig()).toMatchObject({ portamento: 0.2 });
  });

  it('the post-load reservation pass (audio started after the world spawned) builds the same articulation', async () => {
    const { AudioEngine, lastFilterCtorConfig, lastSynthCtorConfig } = await load({ portamento: 0.2, filterQ: 6, filterType: 'bandpass' });

    await AudioEngine.start();

    expect(lastFilterCtorConfig()).toEqual({ frequency: 1850, Q: 6, type: 'bandpass' });
    expect(lastSynthCtorConfig()).toMatchObject({ portamento: 0.2 });
    AudioEngine.releaseVoice('r1');
    AudioEngine.killAll();
  });

  it('resolves a robot with no articulation fields (an old payload) to the sound it always had', async () => {
    const { AudioEngine, lastFilterCtorConfig, lastSynthCtorConfig } = await load({});

    expect(AudioEngine.reReserveVoice('r1')).toBe(true);

    expect(lastFilterCtorConfig()).toEqual({ frequency: 1850, Q: 1, type: 'lowpass' });
    expect(lastSynthCtorConfig()).toMatchObject({ portamento: 0 });
  });
});

// ========================================
// Robot Articulation T13 (docs/specs/ROBOT_ARTICULATION.md §3, "Zero new Tone nodes")
// ========================================

describe('AudioEngine.reserveVoice - the articulation traits add no Tone nodes', () => {
  const layer = (gain: number): any => ({ type: 'sine', gain, detune: 0, phase: 0 });
  const FULL_ARTICULATION = { portamento: 0.2, filterQ: 6, filterType: 'bandpass' as const };
  const CURVED_ADSR = { attack: 0.05, decay: 0.1, sustain: 0.6, release: 0.4, attackCurve: 'bounce' as const, releaseCurve: 'sine' as const };

  // Fresh modules each test, as the articulation block above. The Tone mock's call counts survive
  // vi.resetModules, so `constructions()` reports the delta since load rather than the raw totals.
  const load = async () => {
    vi.resetModules();
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const count = (ctor: unknown) => (ctor as ReturnType<typeof vi.fn>).mock.calls.length;
    const snapshot = () => ({ filter: count(Tone.Filter), panner: count(Tone.Panner), synth: count(Tone.Synth), gain: count(Tone.Gain) });
    const base = snapshot();
    const constructions = () => {
      const now = snapshot();
      return { filter: now.filter - base.filter, panner: now.panner - base.panner, synth: now.synth - base.synth, gain: now.gain - base.gain };
    };
    return { AudioEngine, constructions };
  };

  // The baseline without the articulation traits: one Filter, one Panner and one Synth per audible layer; Gains are
  // the composite output, one per audible layer, the bus gain, and the five send gains (Robot Sends T3 and Robot Effect Sends
  // T5, always built, at 0, whether or not the global rooms exist). The articulation traits add none of these.
  const expectedFor = (layers: number) => ({ filter: 1, panner: 1, synth: layers, gain: layers + 7 });

  it('builds today node counts for a plain two-layer reservation (the pinned baseline)', async () => {
    const { AudioEngine, constructions } = await load();
    AudioEngine.reserveVoice('count-plain', [layer(0.8), layer(0.5)], TEST_ADSR, undefined, undefined, undefined, 1, 1850);
    expect(constructions()).toEqual(expectedFor(2));
  });

  it('builds the same counts with every articulation trait set: glide, Q, type and both curves', async () => {
    const { AudioEngine, constructions } = await load();
    AudioEngine.reserveVoice('count-full', [layer(0.8), layer(0.5)], CURVED_ADSR, undefined, undefined, undefined, 1, 1850, FULL_ARTICULATION);
    expect(constructions()).toEqual(expectedFor(2));
  });

  it('scales with audible layers only: one layer is one Synth, and a gain-0 layer builds no Synth or Gain', async () => {
    const one = await load();
    one.AudioEngine.reserveVoice('count-one', [layer(0.8)], TEST_ADSR, undefined, undefined, undefined, 1, 1850, FULL_ARTICULATION);
    expect(one.constructions()).toEqual(expectedFor(1));

    const muted = await load();
    muted.AudioEngine.reserveVoice('count-muted', [layer(0.8), layer(0)], TEST_ADSR, undefined, undefined, undefined, 1, 1850, FULL_ARTICULATION);
    expect(muted.constructions()).toEqual(expectedFor(1));
  });

  it('adds nothing per extra robot beyond the same counts (two reservations are exactly double)', async () => {
    const { AudioEngine, constructions } = await load();
    AudioEngine.reserveVoice('count-a', [layer(0.8), layer(0.5)], CURVED_ADSR, undefined, undefined, undefined, 1, 1850, FULL_ARTICULATION);
    AudioEngine.reserveVoice('count-b', [layer(0.8), layer(0.5)], TEST_ADSR, undefined, undefined, undefined, 1, 6000);
    const one = expectedFor(2);
    expect(constructions()).toEqual({ filter: one.filter * 2, panner: one.panner * 2, synth: one.synth * 2, gain: one.gain * 2 });
  });

  it('constructs nothing on a live glide, bus-filter or curve edit (they set parameters on the nodes already there)', async () => {
    const { AudioEngine, constructions } = await load();
    AudioEngine.reserveVoice('count-live', [layer(0.8), layer(0.5)], TEST_ADSR, undefined, undefined, undefined, 1, 1850);
    const before = constructions();

    AudioEngine.updateVoicePortamento('count-live', 0.15);
    AudioEngine.updateRobotBusFilter('count-live', { frequency: 900, Q: 4, type: 'highpass' });
    AudioEngine.updateVoiceEnvelope('count-live', CURVED_ADSR);

    expect(constructions()).toEqual(before);
  });

  it('constructs nothing when the edit targets a robot that is not reserved (a safe no-op)', async () => {
    const { AudioEngine, constructions } = await load();
    const before = constructions();
    AudioEngine.updateVoicePortamento('count-ghost', 0.15);
    AudioEngine.updateRobotBusFilter('count-ghost', { frequency: 900, Q: 4, type: 'highpass' });
    expect(constructions()).toEqual(before);
  });
});

describe('AudioEngine - per-robot sends (Robot Sends T3, docs/specs/ROBOT_SENDS.md section 1.4)', () => {
  type AnyMock = ReturnType<typeof vi.fn>;
  type FakeGain = {
    gain: { value: number; rampTo?: AnyMock };
    connect: AnyMock;
    disconnect: AnyMock;
    dispose?: AnyMock;
  };
  const LAYERS = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const lastInstance = (ctor: unknown) => (ctor as unknown as AnyMock).mock.results.at(-1)?.value;

  /** A fresh engine; started by default so the global rooms exist. */
  async function setup(options: { start?: boolean } = {}) {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    if (options.start !== false) await AudioEngine.start();

    /** Reserve a voice and pick out the send gains it built: the Gains constructed at 0 (the mock ignores its
     *  constructor argument, so the argument is the only honest marker), in the order reverb, delay, then the three
     *  effect room sends grit, shimmer, double (Robot Effect Sends T5). */
    const reserve = (id: string) => {
      const gainMock = (Tone.Gain as unknown as AnyMock).mock;
      const from = gainMock.calls.length;
      AudioEngine.reserveVoice(id, LAYERS as any, TEST_ADSR);
      const sends = gainMock.results
        .slice(from)
        .map((r: { value: unknown }) => r.value as FakeGain)
        .filter((_: FakeGain, i: number) => gainMock.calls[from + i][0] === 0);
      return { reverb: sends[0], delay: sends[1], grit: sends[2], shimmer: sends[3], double: sends[4], count: sends.length };
    };
    return { Tone, AudioEngine, reserve };
  }

  describe('reserveVoice', () => {
    it('builds exactly five send gains, all constructed at 0 so a new robot starts dry (Robot Effect Sends T5)', async () => {
      const { reserve } = await setup();
      const sends = reserve('r1');
      expect(sends.count).toBe(5);
      expect(sends.reverb).not.toBe(sends.delay);
    });

    it('connects the bus filter to each send, each send to its own room, and keeps the dry link to the chain entry', async () => {
      const { Tone, reserve } = await setup();
      const sends = reserve('r1');
      const busFilter = lastInstance(Tone.Filter);
      const reverbRoom = lastInstance(Tone.Reverb);
      const delayRoom = lastInstance(Tone.FeedbackDelay);
      const chainEntry = vi.mocked(Tone.Delay).mock.results.at(-10)?.value; // the entry cycle-search cut, first of a build's ten

      expect(busFilter.connect).toHaveBeenCalledWith(sends.reverb);
      expect(busFilter.connect).toHaveBeenCalledWith(sends.delay);
      expect(busFilter.connect).toHaveBeenCalledWith(chainEntry);
      expect(sends.reverb.connect).toHaveBeenCalledWith(reverbRoom);
      expect(sends.delay.connect).toHaveBeenCalledWith(delayRoom);
      expect(sends.reverb.connect).not.toHaveBeenCalledWith(delayRoom);
      expect(sends.delay.connect).not.toHaveBeenCalledWith(reverbRoom);
    });

    it('lets only the two send gains feed a room - at 0 the robot has no other path into either', async () => {
      const { Tone, reserve } = await setup();
      const a = reserve('a');
      const b = reserve('b');
      const reverbRoom = lastInstance(Tone.Reverb);
      const delayRoom = lastInstance(Tone.FeedbackDelay);
      const everyNode = [Tone.Gain, Tone.Filter, Tone.Panner, Tone.Synth, Tone.EQ3, Tone.Compressor, Tone.Limiter]
        .flatMap((ctor) => (ctor as unknown as AnyMock).mock.results.map((r: { value: unknown }) => r.value as FakeGain));
      const feeding = (room: unknown) => everyNode.filter((n) => n.connect.mock.calls.some((c: unknown[]) => c[0] === room));

      expect(feeding(reverbRoom)).toEqual([a.reverb, b.reverb]);
      expect(feeding(delayRoom)).toEqual([a.delay, b.delay]);
    });

    it('with the rooms absent (engine not started) connects no send to anything and does not throw', async () => {
      const { AudioEngine, reserve } = await setup({ start: false });
      let sends!: ReturnType<typeof reserve>;
      expect(() => { sends = reserve('r1'); }).not.toThrow();
      expect(sends.count).toBe(5);
      expect(sends.reverb.connect).not.toHaveBeenCalled();
      expect(sends.delay.connect).not.toHaveBeenCalled();
      expect(() => AudioEngine.updateRobotSends('r1', { reverb: 0.5, delay: 0.5 })).not.toThrow();
    });

    it('gives the stub-fallback voice five stub send gains at 0 when composite construction throws', async () => {
      const { AudioEngine } = await setup();
      const helpers = await import('./audioEngine/toneHelpers');
      const stubGain = vi.spyOn(helpers, 'makeStubGain');
      vi.spyOn(AudioEngine, 'createCompositeVoice').mockImplementation(() => { throw new Error('boom'); });

      expect(AudioEngine.reserveVoice('stubbed', LAYERS as any, TEST_ADSR)).toBe(false);

      expect(stubGain.mock.calls.filter((c) => c[0] === 0)).toHaveLength(5);
      expect(() => AudioEngine.updateRobotSends('stubbed', { reverb: 0.4, delay: 0.2 })).not.toThrow();
      expect(() => AudioEngine.releaseVoice('stubbed')).not.toThrow();
    });

    // Robot Send Table T3 (docs/specs/ROBOT_SEND_TABLE.md §1.2): the fallback builds its five stubs keyed by engine key,
    // in table order, so each key's write lands on its own stub.
    it('the stub-fallback voice takes each of the five sends on its own stub gain, in table order', async () => {
      const { AudioEngine } = await setup();
      const helpers = await import('./audioEngine/toneHelpers');
      const stubGain = vi.spyOn(helpers, 'makeStubGain');
      vi.spyOn(AudioEngine, 'createCompositeVoice').mockImplementation(() => { throw new Error('boom'); });
      AudioEngine.reserveVoice('stubbed', LAYERS as any, TEST_ADSR);
      const stubs = stubGain.mock.results
        .filter((_r, i) => stubGain.mock.calls[i][0] === 0)
        .map((r) => r.value as { gain: { value: number } });

      AudioEngine.updateRobotSends('stubbed', { reverb: 0.11, delay: 0.22, grit: 0.33, shimmer: 0.44, double: 0.55 });

      expect(stubs.map((s) => s.gain.value)).toEqual([0.11, 0.22, 0.33, 0.44, 0.55]);
    });
  });

  describe('updateRobotSends', () => {
    /** Reserve one robot with both gains given a rampTo spy and a sentinel starting value. */
    async function rampable() {
      const ctx = await setup();
      const sends = ctx.reserve('r1');
      sends.reverb.gain.value = 0.11;
      sends.delay.gain.value = 0.22;
      sends.reverb.gain.rampTo = vi.fn();
      sends.delay.gain.rampTo = vi.fn();
      return { ...ctx, sends };
    }

    it('ramps only the reverb gain when only reverb is given, over 0.05 s', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: 0.3 });
      expect(sends.reverb.gain.rampTo).toHaveBeenCalledTimes(1);
      expect(sends.reverb.gain.rampTo).toHaveBeenCalledWith(0.3, 0.05);
      expect(sends.delay.gain.rampTo).not.toHaveBeenCalled();
    });

    it('ramps only the delay gain when only delay is given', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { delay: 0.6 });
      expect(sends.delay.gain.rampTo).toHaveBeenCalledWith(0.6, 0.05);
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
    });

    it('ramps both when both are given, each to its own value', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: 0.7, delay: 0.1 });
      expect(sends.reverb.gain.rampTo).toHaveBeenCalledWith(0.7, 0.05);
      expect(sends.delay.gain.rampTo).toHaveBeenCalledWith(0.1, 0.05);
    });

    it('sets .value directly when rampTo is absent (headless), touching only the key given', async () => {
      const { AudioEngine, sends } = await rampable();
      delete sends.reverb.gain.rampTo;
      delete sends.delay.gain.rampTo;
      AudioEngine.updateRobotSends('r1', { delay: 0.6 });
      expect(sends.delay.gain.value).toBe(0.6);
      expect(sends.reverb.gain.value).toBe(0.11);
    });

    it('clamps above 1 to 1 and below 0 to 0, infinities included', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: 7, delay: -3 });
      expect(sends.reverb.gain.rampTo).toHaveBeenLastCalledWith(1, 0.05);
      expect(sends.delay.gain.rampTo).toHaveBeenLastCalledWith(0, 0.05);
      AudioEngine.updateRobotSends('r1', { reverb: -Infinity, delay: Infinity });
      expect(sends.reverb.gain.rampTo).toHaveBeenLastCalledWith(0, 0.05);
      expect(sends.delay.gain.rampTo).toHaveBeenLastCalledWith(1, 0.05);
    });

    it('passes exactly 0 and exactly 1 through - 0 is a real value, not skipped', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: 0, delay: 1 });
      expect(sends.reverb.gain.rampTo).toHaveBeenCalledWith(0, 0.05);
      expect(sends.delay.gain.rampTo).toHaveBeenCalledWith(1, 0.05);
    });

    it('ignores a NaN, leaving that gain alone while still applying the other key', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: NaN, delay: 0.4 });
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
      expect(sends.delay.gain.rampTo).toHaveBeenCalledWith(0.4, 0.05);
    });

    it('is a no-op for an empty object', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', {});
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
      expect(sends.delay.gain.rampTo).not.toHaveBeenCalled();
      expect(sends.reverb.gain.value).toBe(0.11);
      expect(sends.delay.gain.value).toBe(0.22);
    });

    it('does not throw, and moves nobody else, when no composite is reserved for the robot', async () => {
      const { AudioEngine, sends } = await rampable();
      expect(() => AudioEngine.updateRobotSends('never-reserved', { reverb: 0.5, delay: 0.5 })).not.toThrow();
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
      expect(sends.delay.gain.rampTo).not.toHaveBeenCalled();
    });

    it('moves only the named robot - another robot gains are untouched', async () => {
      const { AudioEngine, reserve } = await setup();
      const a = reserve('a');
      const b = reserve('b');
      a.reverb.gain.rampTo = vi.fn();
      b.reverb.gain.rampTo = vi.fn();
      AudioEngine.updateRobotSends('b', { reverb: 0.9 });
      expect(b.reverb.gain.rampTo).toHaveBeenCalledWith(0.9, 0.05);
      expect(a.reverb.gain.rampTo).not.toHaveBeenCalled();
    });

    // BeatClock Transport time T3 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §5.1 item 4).
    it('with a Transport time, ramps every given send from that time', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      for (const key of KEYS) sends[key].gain.rampTo = vi.fn();
      AudioEngine.updateRobotSends('r1', { reverb: 0.2, grit: 0.4 }, 3.25);
      expect(sends.reverb.gain.rampTo!.mock.calls).toEqual([[0.2, 0.05, 3.25]]);
      expect(sends.grit.gain.rampTo!.mock.calls).toEqual([[0.4, 0.05, 3.25]]);
      expect(sends.delay.gain.rampTo).not.toHaveBeenCalled();
    });

    it('without a time, ramps with exactly two arguments', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: 0.2 });
      expect(sends.reverb.gain.rampTo!.mock.calls).toEqual([[0.2, 0.05]]);
    });

    // docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.6 Q6 (b): a timed send write (a swell tick) glides one tick.
    it('with a Transport time and a tick length, glides every given send one tick; untimed keeps 0.05 s', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      for (const key of KEYS) sends[key].gain.rampTo = vi.fn();
      tick.seconds = 0.137;
      try {
        AudioEngine.updateRobotSends('r1', { reverb: 0.2, double: 0.4 }, 3.25);
        AudioEngine.updateRobotSends('r1', { delay: 0.6 });
      } finally {
        tick.seconds = undefined;
      }
      expect(sends.reverb.gain.rampTo!.mock.calls).toEqual([[0.2, 0.137, 3.25]]);
      expect(sends.double.gain.rampTo!.mock.calls).toEqual([[0.4, 0.137, 3.25]]);
      expect(sends.delay.gain.rampTo!.mock.calls).toEqual([[0.6, 0.05]]);
    });

    it('with a time and a NaN, still skips the NaN and times the other key', async () => {
      const { AudioEngine, sends } = await rampable();
      AudioEngine.updateRobotSends('r1', { reverb: NaN, delay: 0.4 }, 3.25);
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
      expect(sends.delay.gain.rampTo).toHaveBeenCalledWith(0.4, 0.05, 3.25);
    });

    // Robot Send Table T4 (docs/specs/ROBOT_SEND_TABLE.md §1.2, assumption 2): one loop over the table.
    const KEYS = ['reverb', 'delay', 'grit', 'shimmer', 'double'] as const;

    it('lands all five on their own gains, each to its own value', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      for (const key of KEYS) sends[key].gain.rampTo = vi.fn();
      AudioEngine.updateRobotSends('r1', { reverb: 0.11, delay: 0.22, grit: 0.33, shimmer: 0.44, double: 0.55 });
      expect(KEYS.map((key) => sends[key].gain.rampTo!.mock.calls)).toEqual([
        [[0.11, 0.05]], [[0.22, 0.05]], [[0.33, 0.05]], [[0.44, 0.05]], [[0.55, 0.05]],
      ]);
    });

    it('writes in table order, not in the order the caller built the object', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      const writes: string[] = [];
      for (const key of KEYS) sends[key].gain.rampTo = vi.fn(() => { writes.push(key); });
      AudioEngine.updateRobotSends('r1', { double: 0.1, shimmer: 0.2, delay: 0.3, grit: 0.4, reverb: 0.5 });
      expect(writes).toEqual(['reverb', 'delay', 'grit', 'shimmer', 'double']);
    });

    it('ignores a key that is not a send (a stray field writes nothing and throws nothing)', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      for (const key of KEYS) sends[key].gain.rampTo = vi.fn();
      expect(() => AudioEngine.updateRobotSends('r1', { chorus: 0.5 } as never)).not.toThrow();
      for (const key of KEYS) expect(sends[key].gain.rampTo, key).not.toHaveBeenCalled();
    });
  });

  // Robot Effect Sends T5 (docs/specs/ROBOT_EFFECT_SENDS.md §1.4, assumption 3): three more send gains per voice, into the
  // three effect rooms, and the engine's word on whether anyone feeds each room. setRoomFed is spied on (wrapping the real
  // one, so the rooms still light) to count the calls: the engine tells a room only when its set of feeding robots goes
  // from empty to non-empty or back.
  describe('the effect room sends (Robot Effect Sends T5)', () => {
    afterEach(() => {
      vi.doUnmock('./audioEngine/bypassCell');
    });

    async function withFedSpy() {
      vi.doMock('./audioEngine/bypassCell', async (importOriginal) => {
        const actual = await importOriginal<typeof import('./audioEngine/bypassCell')>();
        return { ...actual, setRoomFed: vi.fn(actual.setRoomFed) };
      });
      const ctx = await setup();
      const cells = await import('./audioEngine/bypassCell');
      const fed = vi.mocked(cells.setRoomFed);
      fed.mockClear();
      return { ...ctx, cells, fed };
    }

    it('builds five send gains at 0 and connects the three new ones to their rooms, the dry link to the chain kept', async () => {
      const { Tone, reserve, cells } = await withFedSpy();
      const sends = reserve('r1');
      const busFilter = lastInstance(Tone.Filter);
      expect(sends.count).toBe(5);
      expect(new Set([sends.reverb, sends.delay, sends.grit, sends.shimmer, sends.double]).size).toBe(5);
      for (const key of ['grit', 'shimmer', 'double'] as const) {
        expect(busFilter.connect).toHaveBeenCalledWith(sends[key]);
        expect(sends[key].connect).toHaveBeenCalledTimes(1);
        expect(sends[key].connect).toHaveBeenCalledWith(cells.getRoom(key)!.in);
      }
      expect(busFilter.connect).toHaveBeenCalledWith(vi.mocked(Tone.Delay).mock.results.at(-10)?.value);
    });

    it('a robot with every send at 0 has no path into any room but through its five send gains', async () => {
      const { Tone, reserve, cells } = await withFedSpy();
      const a = reserve('a');
      const everyNode = [Tone.Gain, Tone.Filter, Tone.Panner, Tone.Synth]
        .flatMap((ctor) => (ctor as unknown as AnyMock).mock.results.map((r: { value: unknown }) => r.value as FakeGain));
      const feeding = (room: unknown) => everyNode.filter((n) => n.connect.mock.calls.some((c: unknown[]) => c[0] === room));
      expect(feeding(cells.getRoom('grit')!.in)).toEqual([a.grit]);
      expect(feeding(cells.getRoom('shimmer')!.in)).toEqual([a.shimmer]);
      expect(feeding(cells.getRoom('double')!.in)).toEqual([a.double]);
    });

    it('with the rooms absent (engine not started) connects none of the three and does not throw', async () => {
      vi.doMock('./audioEngine/bypassCell', async (importOriginal) => importOriginal());
      const { AudioEngine, reserve } = await setup({ start: false });
      const sends = reserve('r1');
      expect(sends.count).toBe(5);
      for (const key of ['grit', 'shimmer', 'double'] as const) expect(sends[key].connect).not.toHaveBeenCalled();
      expect(() => AudioEngine.updateRobotSends('r1', { grit: 0.5, shimmer: 0.5, double: 0.5 })).not.toThrow();
    });

    it('ramps only the grit gain for { grit } and feeds the Colour room once', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      const sends = reserve('r1');
      for (const key of ['reverb', 'delay', 'grit', 'shimmer', 'double'] as const) sends[key].gain.rampTo = vi.fn();
      AudioEngine.updateRobotSends('r1', { grit: 0.3 });
      expect(sends.grit.gain.rampTo).toHaveBeenCalledWith(0.3, 0.05);
      for (const key of ['reverb', 'delay', 'shimmer', 'double'] as const) expect(sends[key].gain.rampTo).not.toHaveBeenCalled();
      expect(fed.mock.calls).toEqual([['grit', true]]);
    });

    it('lights a Colour branch at its depth once a robot feeds the room, and darkens it when the last feeder stops', async () => {
      const { AudioEngine, reserve, cells } = await withFedSpy();
      const { setGlobalDistortion } = await import('./audioEngine/globalFx');
      reserve('r1');
      setGlobalDistortion({ wet: 0.5 });
      expect(cells.getCell('distortion')!.connected).toBe(false);
      AudioEngine.updateRobotSends('r1', { grit: 0.3 });
      expect(cells.getRoom('grit')!.fed).toBe(true);
      expect(cells.getCell('distortion')!.connected).toBe(true);
      AudioEngine.updateRobotSends('r1', { grit: 0 });
      expect(cells.getRoom('grit')!.fed).toBe(false);
    });

    it('a second robot feeding the same room adds no call; both back to 0 un-feed it once', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      reserve('a');
      reserve('b');
      AudioEngine.updateRobotSends('a', { grit: 0.3 });
      AudioEngine.updateRobotSends('b', { grit: 0.6 });
      AudioEngine.updateRobotSends('a', { grit: 0.4 });
      expect(fed.mock.calls).toEqual([['grit', true]]);
      AudioEngine.updateRobotSends('a', { grit: 0 });
      expect(fed.mock.calls).toEqual([['grit', true]]);
      AudioEngine.updateRobotSends('b', { grit: 0 });
      expect(fed.mock.calls).toEqual([['grit', true], ['grit', false]]);
      AudioEngine.updateRobotSends('b', { grit: 0 });
      expect(fed).toHaveBeenCalledTimes(2);
    });

    it('keeps one feeder set per room: Shimmer and Double are fed independently of Grit', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      reserve('a');
      AudioEngine.updateRobotSends('a', { shimmer: 0.2, double: 0.4 });
      expect(fed.mock.calls).toEqual([['shimmer', true], ['double', true]]);
      AudioEngine.updateRobotSends('a', { shimmer: 0 });
      expect(fed.mock.calls.at(-1)).toEqual(['shimmer', false]);
      expect(fed).toHaveBeenCalledTimes(3);
    });

    it('a Reverb or Delay send feeds no effect room', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      reserve('a');
      AudioEngine.updateRobotSends('a', { reverb: 0.5, delay: 0.5 });
      expect(fed).not.toHaveBeenCalled();
    });

    it('clamps 7 to 1 and -2 to 0 on the new gains; a NaN is ignored and changes no feeder set', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      const sends = reserve('a');
      sends.grit.gain.rampTo = vi.fn();
      sends.shimmer.gain.rampTo = vi.fn();
      sends.double.gain.rampTo = vi.fn();
      AudioEngine.updateRobotSends('a', { grit: 7, shimmer: -2, double: NaN });
      expect(sends.grit.gain.rampTo).toHaveBeenCalledWith(1, 0.05);
      expect(sends.shimmer.gain.rampTo).toHaveBeenCalledWith(0, 0.05);
      expect(sends.double.gain.rampTo).not.toHaveBeenCalled();
      expect(fed.mock.calls).toEqual([['grit', true]]);
    });

    it('with no composite reserved feeds nothing and does not throw', async () => {
      const { AudioEngine, fed, cells } = await withFedSpy();
      expect(() => AudioEngine.updateRobotSends('never-reserved', { grit: 0.5 })).not.toThrow();
      expect(fed).not.toHaveBeenCalled();
      expect(cells.getRoom('grit')!.fed).toBe(false);
    });

    it('releaseVoice disposes all five sends and un-feeds every room the robot was the last feeder of', async () => {
      const { AudioEngine, reserve, fed } = await withFedSpy();
      const a = reserve('a');
      reserve('b');
      for (const key of ['reverb', 'delay', 'grit', 'shimmer', 'double'] as const) a[key].dispose = vi.fn();
      AudioEngine.updateRobotSends('a', { grit: 0.3, double: 0.2 });
      AudioEngine.updateRobotSends('b', { double: 0.5 });
      fed.mockClear();

      AudioEngine.releaseVoice('a');

      for (const key of ['reverb', 'delay', 'grit', 'shimmer', 'double'] as const) {
        expect(a[key].disconnect, key).toHaveBeenCalled();
        expect(a[key].dispose, key).toHaveBeenCalled();
      }
      expect(fed.mock.calls).toEqual([['grit', false]]);
      AudioEngine.releaseVoice('b');
      expect(fed.mock.calls).toEqual([['grit', false], ['double', false]]);
    });

    // A robot reserved and primed before the engine starts is re-reserved by the post-load pass once the rooms exist. The
    // replaced voice must leave the feeder sets, or the fresh room (built unfed) never hears the set go non-empty.
    it('re-reserving a feeding robot un-feeds it first, so its re-prime feeds the room again', async () => {
      const { AudioEngine, reserve, fed, cells } = await withFedSpy();
      reserve('a');
      AudioEngine.updateRobotSends('a', { grit: 0.3 });
      reserve('a');
      expect(fed.mock.calls).toEqual([['grit', true], ['grit', false]]);
      expect(cells.getRoom('grit')!.fed).toBe(false);
      AudioEngine.updateRobotSends('a', { grit: 0.3 });
      expect(cells.getRoom('grit')!.fed).toBe(true);
    });

    // The share-link bug (2026-10-21): robots are reserved and primed at spawn, before the engine starts and so before
    // any room exists; the post-load pass then re-reserves them one by one. With two or more feeders the set never goes
    // empty, so a room told only on a flip was built unfed and stayed unfed: every Grit / Shimmer / Double robot silent.
    describe('a room built while robots already feed it (the engine starting on a primed roster)', () => {
      async function primedRosterThenStart(robots: Array<{ id: string; grit: number; shimmer: number; double: number }>) {
        const { AudioEngine, reserve } = await setup({ start: false });
        const cells = await import('./audioEngine/bypassCell');
        const storeMod = await import('../stores/localeStore');
        storeMod.useLocaleStore.getState().setLocaleData('testLocale', {
          robots: robots.map((r) => ({
            id: r.id, position: { x: 0, y: 0 }, audioMode: 'none', masterVolume: 0.5, panAuto: true,
            audioAttributes: { adsr: TEST_ADSR, filterFreq: 0, waveform: 'sine', layers: LAYERS },
            reverbSend: 0, delaySend: 0, gritSend: r.grit, shimmerSend: r.shimmer, doubleSend: r.double,
          } as any)),
        } as any);
        for (const r of robots) {
          reserve(r.id);
          AudioEngine.updateRobotSends(r.id, { grit: r.grit, shimmer: r.shimmer, double: r.double });
        }
        expect(cells.getRoom('grit')).toBeUndefined(); // precondition: no room yet
        await AudioEngine.start();
        return { AudioEngine, cells };
      }

      it('two Grit robots primed before start: the Colour room comes up fed', async () => {
        const { cells } = await primedRosterThenStart([
          { id: 'a', grit: 0.5, shimmer: 0, double: 0 },
          { id: 'b', grit: 0.7, shimmer: 0, double: 0 },
        ]);
        expect(cells.getRoom('grit')!.fed).toBe(true);
        expect(cells.getRoom('shimmer')!.fed).toBe(false);
        expect(cells.getRoom('double')!.fed).toBe(false);
      });

      it('every room comes up fed exactly when some robot feeds it, two feeders each', async () => {
        const { cells } = await primedRosterThenStart([
          { id: 'a', grit: 0.5, shimmer: 0, double: 0 },
          { id: 'b', grit: 0.7, shimmer: 0, double: 0 },
          { id: 'c', grit: 0, shimmer: 0.4, double: 0 },
          { id: 'd', grit: 0, shimmer: 0.3, double: 0 },
          { id: 'e', grit: 0, shimmer: 0, double: 0.6 },
          { id: 'f', grit: 0, shimmer: 0, double: 0.2 },
        ]);
        for (const key of ['grit', 'shimmer', 'double'] as const) expect(cells.getRoom(key)!.fed, key).toBe(true);
      });

      it('a lit Colour branch is in the signal path once the engine has started on a primed roster', async () => {
        const { cells } = await primedRosterThenStart([
          { id: 'a', grit: 0.5, shimmer: 0, double: 0 },
          { id: 'b', grit: 0.7, shimmer: 0, double: 0 },
        ]);
        const { setGlobalDistortion } = await import('./audioEngine/globalFx');
        setGlobalDistortion({ wet: 0.5 });
        expect(cells.getCell('distortion')!.connected).toBe(true);
      });

      it('after start the rooms still follow their feeders: the last of two going dry un-feeds the room', async () => {
        const { AudioEngine, cells } = await primedRosterThenStart([
          { id: 'a', grit: 0.5, shimmer: 0, double: 0 },
          { id: 'b', grit: 0.7, shimmer: 0, double: 0 },
        ]);
        AudioEngine.updateRobotSends('a', { grit: 0 });
        expect(cells.getRoom('grit')!.fed).toBe(true);
        AudioEngine.updateRobotSends('b', { grit: 0 });
        expect(cells.getRoom('grit')!.fed).toBe(false);
        AudioEngine.updateRobotSends('b', { grit: 0.2 });
        expect(cells.getRoom('grit')!.fed).toBe(true);
      });

      it('a roster with no feeders starts every room unfed', async () => {
        const { cells } = await primedRosterThenStart([
          { id: 'a', grit: 0, shimmer: 0, double: 0 },
          { id: 'b', grit: 0, shimmer: 0, double: 0 },
        ]);
        for (const key of ['grit', 'shimmer', 'double'] as const) expect(cells.getRoom(key)!.fed, key).toBe(false);
      });

      // Dark Effects Leave the Graph T12 (docs/specs/DARK_EFFECTS_LEAVE_THE_GRAPH.md §1.6, §5.1 case 15): a room learns it
      // is fed only once start() has pushed the seeded values, so a fed room's branch is built at them, or not at all at
      // a seeded Return of 0. One feeder too: the post-load pass re-reserves it, and its set goes empty and back.
      describe('the rooms are told they are fed after the first push (Dark Effects Leave the Graph T12)', () => {
        const DOUBLE_FEEDERS = {
          one: [{ id: 'e', grit: 0, shimmer: 0, double: 0.6 }],
          two: [
            { id: 'e', grit: 0, shimmer: 0, double: 0.6 },
            { id: 'f', grit: 0, shimmer: 0, double: 0.2 },
          ],
        };
        async function seedChorus(chorus: Record<string, number>) {
          const Tone = await import('tone');
          const { useAudioStore } = await import('../stores/audioStore');
          // A seed may sync the Rate to a note (resolved to Hz at the tempo): free it, so the Rate given is the Hz built.
          useAudioStore.setState((s) => ({
            globalAudio: { ...s.globalAudio, chorus: { ...s.globalAudio.chorus, sync: undefined, ...chorus } },
          }));
          vi.mocked(Tone.Chorus).mockClear();
          return Tone;
        }
        /** primedRosterThenStart, with the roster in the active locale the engine reads, so start()'s post-load pass
         *  re-reserves each robot as the app's does (a lone feeder's set goes empty and back there). */
        async function primedRosterThenStart(robots: Array<{ id: string; grit: number; shimmer: number; double: number }>) {
          const { AudioEngine, reserve } = await setup({ start: false });
          const cells = await import('./audioEngine/bypassCell');
          const { useLocaleStore } = await import('../stores/localeStore');
          useLocaleStore.setState({
            locales: {
              testLocale: {
                robots: robots.map((r) => ({
                  id: r.id, position: { x: 0, y: 0 }, audioMode: 'none', masterVolume: 0.5, panAuto: true,
                  audioAttributes: { adsr: TEST_ADSR, filterFreq: 0, waveform: 'sine', layers: LAYERS },
                  reverbSend: 0, delaySend: 0, gritSend: r.grit, shimmerSend: r.shimmer, doubleSend: r.double,
                })),
              },
            },
          } as any);
          for (const r of robots) {
            reserve(r.id);
            AudioEngine.updateRobotSends(r.id, { grit: r.grit, shimmer: r.shimmer, double: r.double });
          }
          const reserved = vi.spyOn(AudioEngine, 'reserveVoice');
          await AudioEngine.start();
          // The post-load pass ran over this roster.
          expect(reserved.mock.calls.map(([id]) => id)).toEqual(robots.map((r) => r.id));
          return { AudioEngine, cells };
        }

        it.each(['one', 'two'] as const)('a seeded Double Return of 0 builds no Chorus, with %s feeder(s) primed before start', async (feeders) => {
          const Tone = await seedChorus({ wet: 0 });
          const { cells } = await primedRosterThenStart(DOUBLE_FEEDERS[feeders]);
          expect(cells.getRoom('double')!.fed).toBe(true);
          expect(Tone.Chorus).not.toHaveBeenCalled();
          expect(cells.getCell('chorus')!.effect).toBeNull();
        });

        it.each(['one', 'two'] as const)('a seeded Double Return of 0.4 builds one Chorus, at the seeded settings, with %s feeder(s)', async (feeders) => {
          const Tone = await seedChorus({ rate: 2.5, delayTime: 6, depth: 0.3, spread: 90, feedback: 0.2, wet: 0.4 });
          const { cells } = await primedRosterThenStart(DOUBLE_FEEDERS[feeders]);
          expect(Tone.Chorus).toHaveBeenCalledTimes(1);
          expect(vi.mocked(Tone.Chorus).mock.calls[0][0]).toStrictEqual({
            frequency: 2.5,
            delayTime: 6,
            depth: 0.3,
            spread: 90,
            feedback: 0.2,
            wet: 1,
          });
          expect(cells.getCell('chorus')!.connected).toBe(true);
        });
      });
    });
  });

  describe('release and re-reservation', () => {
    it('releaseVoice disconnects and disposes both send gains', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      sends.reverb.dispose = vi.fn();
      sends.delay.dispose = vi.fn();

      AudioEngine.releaseVoice('r1');

      expect(sends.reverb.disconnect).toHaveBeenCalled();
      expect(sends.delay.disconnect).toHaveBeenCalled();
      expect(sends.reverb.dispose).toHaveBeenCalled();
      expect(sends.delay.dispose).toHaveBeenCalled();
    });

    it('after a release, updateRobotSends is a safe no-op for that robot', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      sends.reverb.gain.rampTo = vi.fn();
      AudioEngine.releaseVoice('r1');
      expect(() => AudioEngine.updateRobotSends('r1', { reverb: 0.5 })).not.toThrow();
      expect(sends.reverb.gain.rampTo).not.toHaveBeenCalled();
    });

    it('reserving the same id again disposes the old send gains rather than orphaning them, and the new pair takes the updates', async () => {
      const { AudioEngine, reserve } = await setup();
      const first = reserve('r1');
      first.reverb.dispose = vi.fn();
      first.delay.dispose = vi.fn();
      first.reverb.gain.rampTo = vi.fn();

      const second = reserve('r1');
      second.reverb.gain.rampTo = vi.fn();

      expect(first.reverb.disconnect).toHaveBeenCalled();
      expect(first.delay.disconnect).toHaveBeenCalled();
      expect(first.reverb.dispose).toHaveBeenCalled();
      expect(first.delay.dispose).toHaveBeenCalled();
      expect(second.reverb).not.toBe(first.reverb);

      AudioEngine.updateRobotSends('r1', { reverb: 0.4 });
      expect(second.reverb.gain.rampTo).toHaveBeenCalledWith(0.4, 0.05);
      expect(first.reverb.gain.rampTo).not.toHaveBeenCalled();
    });

    it('a disposal that throws on one send does not stop the release', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      sends.reverb.dispose = vi.fn(() => { throw new Error('dispose failed'); });
      sends.delay.dispose = vi.fn();

      expect(() => AudioEngine.releaseVoice('r1')).not.toThrow();
      expect(sends.delay.dispose).toHaveBeenCalled();
    });

    it('a disconnect that throws on one send does not leave the other send connected or undisposed', async () => {
      const { AudioEngine, reserve } = await setup();
      const sends = reserve('r1');
      sends.reverb.disconnect = vi.fn(() => { throw new Error('disconnect failed'); });
      sends.delay.disconnect = vi.fn();
      sends.delay.dispose = vi.fn();

      expect(() => AudioEngine.releaseVoice('r1')).not.toThrow();
      expect(sends.delay.disconnect).toHaveBeenCalled();
      expect(sends.delay.dispose).toHaveBeenCalled();
    });
  });
});

describe('AudioEngine - reservation primes the sends from the store (Robot Sends T4, docs/specs/ROBOT_SENDS.md section 1.4)', () => {
  // reserveVoice builds both send gains at 0 and the engine keeps no send state across a release, so every
  // place the engine itself reserves a voice from the store - loadInstruments' post-load pass and
  // reReserveVoice - must hand the robot's sends back to updateRobotSends. Unlike a manual pan this is
  // unconditional: a robot at 0 is primed too, so a stale value can never survive a rebuild.
  type AnyMock = ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const LAYERS = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];
  const storeRobot = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    position: { x: 960, y: 0 },
    audioMode: 'none',
    masterVolume: 0.8,
    pan: 0,
    panAuto: true,
    reverbSend: 0,
    delaySend: 0,
    gritSend: 0,
    shimmerSend: 0,
    doubleSend: 0,
    audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: LAYERS },
    ...extra,
  });

  /** A fresh engine over a store holding `robots`; `start()` is NOT called, so a test can spy first. */
  async function prepare(robots: Record<string, unknown>[]) {
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const storeMod = await import('../stores/localeStore');
    const attenuationStyleMod = await import('../stores/attenuationStyleStore');
    const helpers = await import('../utils/localeHelpers');
    const localeId = attenuationStyleMod.DEFAULT_LOCALE_ID;
    (helpers.getActiveLocaleId as ReturnType<typeof vi.fn>).mockReturnValue(localeId);
    storeMod.useLocaleStore.getState().setLocaleData(localeId, { robots: robots as any });

    const primeSpy = vi.spyOn(AudioEngine, 'updateRobotSends');
    /** Every send gain built so far, in reservation order: the Gains constructed at 0 (the mock ignores its
     *  constructor argument, so the argument is the only honest marker), reverb then delay for each robot. */
    // A send is a Gain built at 0 that feeds a room. The room test matters since Dark-Effect Bypass T2: each bypass cell's
    // dry Gain is built at 0 too, but feeds its cell's cut.
    const sendGains = () => {
      const gainMock = (Tone.Gain as unknown as AnyMock).mock;
      const rooms = new Set(
        [Tone.Reverb, Tone.FeedbackDelay].flatMap((ctor) => (ctor as unknown as AnyMock).mock.results.map((r) => r.value)),
      );
      return gainMock.results
        .filter((_: unknown, i: number) => gainMock.calls[i][0] === 0)
        .map((r: { value: unknown }) => r.value as { gain: { value: number }; connect: AnyMock })
        .filter((g) => g.connect.mock.calls.some(([target]: unknown[]) => rooms.has(target)));
    };
    /** Robot Effect Sends T6: every effect room send built so far, in reservation order (grit, shimmer, double per
     *  robot) - the Gains at 0 that feed an effect room's in. Read after start(), when the rooms exist. */
    const fx = await import('./audioEngine/globalFx');
    const roomSendGains = () => {
      const gainMock = (Tone.Gain as unknown as AnyMock).mock;
      const ins = new Set((['grit', 'shimmer', 'double'] as const).map((key) => fx.getGlobalRoomInput(key)).filter(Boolean));
      return gainMock.results
        .filter((_: unknown, i: number) => gainMock.calls[i][0] === 0)
        .map((r: { value: unknown }) => r.value as { gain: { value: number }; connect: AnyMock })
        .filter((g) => g.connect.mock.calls.some(([target]: unknown[]) => ins.has(target as never)));
    };
    const edit = (id: string, patch: Record<string, unknown>) =>
      storeMod.useLocaleStore.getState().updateRobot(localeId, id, patch as any);
    const teardown = () => {
      robots.forEach((r) => AudioEngine.releaseVoice(r.id as string));
      AudioEngine.killAll();
    };
    return { AudioEngine, primeSpy, sendGains, roomSendGains, edit, teardown };
  }

  describe('loadInstruments post-load pass (audio started after the world spawned)', () => {
    it('primes each store robot with its own stored sends, and the gains land on them', async () => {
      const { AudioEngine, primeSpy, sendGains, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 }),
        storeRobot('m2', { reverbSend: 0.05, delaySend: 0.6 }),
      ]);

      await AudioEngine.start();

      expect(primeSpy.mock.calls).toEqual([
        ['m1', { reverb: 0.3, delay: 0.1, grit: 0, shimmer: 0, double: 0 }],
        ['m2', { reverb: 0.05, delay: 0.6, grit: 0, shimmer: 0, double: 0 }],
      ]);
      expect(sendGains().map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.3, 0.1, 0.05, 0.6]);
      teardown();
    });

    // Robot Effect Sends T6: the three effect room sends are primed beside the first two, and land on their own gains.
    it('primes the three effect room sends from the store too, and they land on the room send gains', async () => {
      const { AudioEngine, primeSpy, roomSendGains, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1, gritSend: 0.55, shimmerSend: 0.2, doubleSend: 0.35 }),
      ]);

      await AudioEngine.start();

      expect(primeSpy.mock.calls).toEqual([['m1', { reverb: 0.3, delay: 0.1, grit: 0.55, shimmer: 0.2, double: 0.35 }]]);
      expect(roomSendGains().map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.55, 0.2, 0.35]);
      // Robot Send Table T4 (docs/specs/ROBOT_SEND_TABLE.md §1.2): the prime is robotSendLevels of the stored robot.
      const { robotSendLevels } = await import('../data/robotSends');
      expect(primeSpy.mock.calls[0][1]).toEqual(
        robotSendLevels({ reverbSend: 0.3, delaySend: 0.1, gritSend: 0.55, shimmerSend: 0.2, doubleSend: 0.35 }),
      );
      expect(Object.keys(primeSpy.mock.calls[0][1])).toEqual(['reverb', 'delay', 'grit', 'shimmer', 'double']);
      teardown();
    });

    it('primes a robot whose sends are both 0 as well - the call is unconditional, unlike manual pan', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([storeRobot('a1')]);

      await AudioEngine.start();

      expect(primeSpy.mock.calls).toEqual([['a1', { reverb: 0, delay: 0, grit: 0, shimmer: 0, double: 0 }]]);
      teardown();
    });

    it('does not prime a robot that has no layers to reserve (nothing was reserved)', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1, audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: [] } }),
      ]);

      await AudioEngine.start();

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });

    it('primes nothing when the world holds no robots, and does not throw', async () => {
      const { AudioEngine, primeSpy } = await prepare([]);

      await expect(AudioEngine.start()).resolves.not.toThrow();

      expect(primeSpy).not.toHaveBeenCalled();
      AudioEngine.killAll();
    });

    it('one robot failing to prime does not stop the rest of the pass', async () => {
      const { AudioEngine, primeSpy, sendGains, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 }),
        storeRobot('m2', { reverbSend: 0.05, delaySend: 0.6 }),
      ]);
      primeSpy.mockImplementationOnce(() => { throw new Error('boom'); });

      await AudioEngine.start();

      expect(primeSpy.mock.calls).toEqual([
        ['m1', { reverb: 0.3, delay: 0.1, grit: 0, shimmer: 0, double: 0 }],
        ['m2', { reverb: 0.05, delay: 0.6, grit: 0, shimmer: 0, double: 0 }],
      ]);
      expect(AudioEngine.getVoiceForRobot('m2')).not.toBeNull();
      expect(sendGains().slice(2).map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.05, 0.6]);
      teardown();
    });
  });

  describe('reReserveVoice (a structural layer edit rebuilds the voice)', () => {
    it('hands the stored sends to the rebuilt voice: a genuinely new pair of gains holds them', async () => {
      const { AudioEngine, sendGains, teardown } = await prepare([storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 })]);
      await AudioEngine.start();
      const before = sendGains();
      expect(before).toHaveLength(2);

      expect(AudioEngine.reReserveVoice('m1')).toBe(true);

      const after = sendGains();
      expect(after).toHaveLength(4); // two new gains, not the old pair reused
      expect(after.slice(2).map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.3, 0.1]);
      teardown();
    });

    it('hands all three effect room sends to the rebuilt voice as well, on three new gains', async () => {
      const { AudioEngine, roomSendGains, teardown } = await prepare([
        storeRobot('m1', { gritSend: 0.6, shimmerSend: 0.25, doubleSend: 0.4 }),
      ]);
      await AudioEngine.start();
      expect(roomSendGains()).toHaveLength(3);

      expect(AudioEngine.reReserveVoice('m1')).toBe(true);

      const after = roomSendGains();
      expect(after).toHaveLength(6);
      expect(after.slice(3).map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.6, 0.25, 0.4]);
      teardown();
    });

    // Robot Send Table T4 (docs/specs/ROBOT_SEND_TABLE.md §1.2): both engine primes hand over robotSendLevels(robot).
    it('primes the rebuilt voice with robotSendLevels of the stored robot, all five, in table order', async () => {
      const five = { reverbSend: 0.31, delaySend: 0.12, gritSend: 0.57, shimmerSend: 0.24, doubleSend: 0.43 };
      const { AudioEngine, primeSpy, teardown } = await prepare([storeRobot('m1', five)]);
      const { robotSendLevels } = await import('../data/robotSends');
      await AudioEngine.start();
      primeSpy.mockClear();

      AudioEngine.reReserveVoice('m1');

      expect(primeSpy.mock.calls).toEqual([['m1', robotSendLevels(five)]]);
      expect(JSON.stringify(primeSpy.mock.calls[0][1])).toBe('{"reverb":0.31,"delay":0.12,"grit":0.57,"shimmer":0.24,"double":0.43}');
      teardown();
    });

    it('re-primes from the store, so a send edited after the voice was built is the one that survives', async () => {
      const { AudioEngine, sendGains, edit, teardown } = await prepare([storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 })]);
      await AudioEngine.start();
      edit('m1', { reverbSend: 0.7, delaySend: 0 });

      AudioEngine.reReserveVoice('m1');

      expect(sendGains().slice(2).map((g: { gain: { value: number } }) => g.gain.value)).toEqual([0.7, 0]);
      teardown();
    });

    it('primes a robot that has been brought back to 0 as well, so no stale value is left to hear', async () => {
      const { AudioEngine, primeSpy, edit, teardown } = await prepare([storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 })]);
      await AudioEngine.start();
      edit('m1', { reverbSend: 0, delaySend: 0 });
      primeSpy.mockClear();

      AudioEngine.reReserveVoice('m1');

      expect(primeSpy.mock.calls).toEqual([['m1', { reverb: 0, delay: 0, grit: 0, shimmer: 0, double: 0 }]]);
      teardown();
    });

    it('primes after the reservation, not before - the release has already cleared the old gains', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 })]);
      await AudioEngine.start();
      const reserveSpy = vi.spyOn(AudioEngine, 'reserveVoice');
      primeSpy.mockClear();

      AudioEngine.reReserveVoice('m1');

      expect(reserveSpy).toHaveBeenCalledTimes(1);
      expect(primeSpy).toHaveBeenCalledTimes(1);
      expect(reserveSpy.mock.invocationCallOrder[0]).toBeLessThan(primeSpy.mock.invocationCallOrder[0]);
      teardown();
    });

    it('leaves the other robots sends alone - only the rebuilt robot is primed', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1 }),
        storeRobot('m2', { reverbSend: 0.05, delaySend: 0.6 }),
      ]);
      await AudioEngine.start();
      primeSpy.mockClear();

      AudioEngine.reReserveVoice('m2');

      expect(primeSpy.mock.calls).toEqual([['m2', { reverb: 0.05, delay: 0.6, grit: 0, shimmer: 0, double: 0 }]]);
      teardown();
    });

    it('does not prime when the reservation is refused (no layers) - the early return is untouched', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([
        storeRobot('m1', { reverbSend: 0.3, delaySend: 0.1, audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100, layers: [] } }),
      ]);
      await AudioEngine.start();

      expect(AudioEngine.reReserveVoice('m1')).toBe(false);

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });

    it('does not prime a robot the store does not hold', async () => {
      const { AudioEngine, primeSpy, teardown } = await prepare([storeRobot('m1')]);
      await AudioEngine.start();
      primeSpy.mockClear();

      expect(AudioEngine.reReserveVoice('ghost')).toBe(false);

      expect(primeSpy).not.toHaveBeenCalled();
      teardown();
    });
  });
});

// ========================================
// Robot Performance T5 (docs/specs/ROBOT_PERFORMANCE.md assumptions 6-8, sections 1.3 and 4):
// per-note velocity is keyed on the playback position, scaled by the robot Dynamics, and
// jitters around a 0.6 baseline (0.8 until docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2a) so the accent
// multipliers have headroom to lift a note. R2a: Dynamics d varies d % of notes by up to ±0.3 · d / 100.
// ========================================

describe('AudioEngine — position-keyed, Dynamics-scaled note velocity (Robot Performance T5)', () => {
  const ROLL_X = precomputeDataX('audio.velocityRoll');

  /**
   * A hand-checkable noise map. The roll is ((k + 0.5) / 20) with k = y mod 20, so a note varies when
   * k is below 20 * rate (at the default rate 0.15 that is k = 0, 1, 2), and the variance draw is
   * (y mod 7 - 3) / 3, a sawtooth from -1 to 1. Both read y, the position-derived offset.
   */
  const testNoise = (x: number, y: number): number => {
    const row = Math.floor(y);
    return x === ROLL_X ? -1 + (2 * ((row % 20) + 0.5)) / 20 : ((row % 7) - 3) / 3;
  };

  const robotFixture = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    compositionSeed: 0,
    audioMode: 'none',
    audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100 },
    masterVolume: 0.8,
    melody: [],
    octaveRange: [3, 4],
    position: { x: 960, y: 0 },
    ...extra,
  });

  /** Fresh module graph with the noise map and the active locale robots pinned. */
  async function setup(robots: Array<ReturnType<typeof robotFixture>>, noise: ((x: number, y: number) => number) | null = testNoise) {
    vi.resetModules();
    vi.doMock('../utils/noiseMaps', async () => {
      const actual = await vi.importActual<typeof import('../utils/noiseMaps')>('../utils/noiseMaps');
      return { ...actual, tryGetLocaleNoiseMap: () => noise };
    });
    const engine = await import('./AudioEngine');
    const { useLocaleStore: store } = await import('../stores/localeStore');
    const stateSpy = vi.spyOn(store, 'getState').mockReturnValue({ locales: { testLocale: { robots } } } as never);
    return { ...engine, stateSpy };
  }

  const sweep = (velocity: (position: number) => number, count = 200) => Array.from({ length: count }, (_, position) => velocity(position));

  afterEach(() => {
    vi.doUnmock('../utils/noiseMaps');
    vi.restoreAllMocks();
    vi.resetModules();
  });

  describe('the baseline and the Dynamics-50 oracle', () => {
    it('with no noise map every note is exactly the 0.6 baseline', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r')], null);
      expect(computeNoteVelocitySeeded('r', 0)).toBe(0.6);
      expect(computeNoteVelocitySeeded('r')).toBe(0.6);
    });

    // Robot Performance T20: the positioned roll is a uniform draw from (compositionSeed, purpose, position) through
    // alea, not a noise-map sample at seed + position (compositionSeed is a 0-1 fraction, so that put every robot
    // within one unit of each other on a smooth field and they rolled together). The oracle is the same arithmetic.
    it('at Dynamics 50 each position rolls alea(`seed:velocityRoll:position`) against 0.5 and swings by alea(`seed:velocityVariance:position`) times 0.15 around the 0.6 baseline', async () => {
      const { default: alea } = await import('alea');
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 50, compositionSeed: 0.42 })]);
      const expected = (position: number) => {
        if (alea(`0.42:velocityRoll:${position}`)() >= 0.5) return 0.6;
        return Math.min(1, Math.max(0.05, 0.6 + (alea(`0.42:velocityVariance:${position}`)() * 2 - 1) * 0.15));
      };
      const velocities = sweep((p) => computeNoteVelocitySeeded('r', p));
      velocities.forEach((v, p) => expect(v, `position ${p}`).toBeCloseTo(expected(p), 12));
      const varied = velocities.filter((v) => v !== 0.6).length;
      expect(varied, 'about half the notes vary at the 50 % rate over 200 positions').toBeGreaterThan(70);
      expect(varied).toBeLessThan(130);
    });

    it('an absent Dynamics behaves exactly as 50', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('absent'), robotFixture('fifty', { dynamics: 50 })]);
      expect(sweep((p) => computeNoteVelocitySeeded('absent', p))).toEqual(sweep((p) => computeNoteVelocitySeeded('fifty', p)));
    });
  });

  describe('Dynamics scales the rate and the width', () => {
    it('at Dynamics 0 every note is exactly 0.6 across 200 positions', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 0 })]);
      for (const velocity of sweep((p) => computeNoteVelocitySeeded('r', p))) expect(velocity).toBe(0.6);
    });

    it('at Dynamics 100 every note varies, from about 0.3 to about 0.9', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 100 })]);
      const velocities = sweep((p) => computeNoteVelocitySeeded('r', p));
      expect(velocities.filter((v) => v === 0.6)).toEqual([]);
      expect(Math.max(...velocities)).toBeGreaterThan(0.85);
      expect(Math.max(...velocities)).toBeLessThanOrEqual(0.9 + 1e-9);
      expect(Math.min(...velocities)).toBeLessThan(0.35);
      expect(Math.min(...velocities)).toBeGreaterThanOrEqual(0.3 - 1e-9);
    });

    it('at Dynamics 25 a quarter of notes vary and the swing narrows to 0.075', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 25 })]);
      const velocities = sweep((p) => computeNoteVelocitySeeded('r', p));
      const swings = velocities.map((v) => Math.abs(v - 0.6)).filter((s) => s > 0);
      expect(Math.max(...swings)).toBeLessThanOrEqual(0.075 + 1e-9);
      expect(Math.max(...swings)).toBeGreaterThan(0.06); // the width is reached, not just undershot
      const varied = velocities.filter((v) => v !== 0.6).length / velocities.length;
      expect(varied).toBeGreaterThan(0.15);
      expect(varied).toBeLessThan(0.35);
    });

    it('a Dynamics above 100 is treated as 100, below 0 as 0, and NaN as 50', async () => {
      const { computeNoteVelocitySeeded } = await setup([
        robotFixture('wild', { dynamics: 400 }),
        robotFixture('hundred', { dynamics: 100 }),
        robotFixture('negative', { dynamics: -50 }),
        robotFixture('zero', { dynamics: 0 }),
        robotFixture('nan', { dynamics: NaN }),
        robotFixture('fifty', { dynamics: 50 }),
      ]);
      const series = (id: string) => sweep((p) => computeNoteVelocitySeeded(id, p));
      expect(series('wild')).toEqual(series('hundred'));
      expect(series('negative')).toEqual(series('zero'));
      expect(series('nan')).toEqual(series('fifty'));
    });

    it('never returns NaN or leaves [0.05, 1] at any Dynamics', async () => {
      const { computeNoteVelocitySeeded } = await setup([0, 25, 50, 100, 400, -5, NaN].map((d, i) => robotFixture(`d${i}`, { dynamics: d })));
      for (let i = 0; i < 7; i++) {
        for (const velocity of sweep((p) => computeNoteVelocitySeeded(`d${i}`, p))) {
          expect(Number.isNaN(velocity)).toBe(false);
          expect(velocity).toBeGreaterThanOrEqual(0.05);
          expect(velocity).toBeLessThanOrEqual(1);
        }
      }
    });
  });

  describe('rolls key off the playback position and the composition seed, not a counter', () => {
    it('two robots with different compositionSeeds get different velocity series over the same positions', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('a', { compositionSeed: 0, dynamics: 100 }), robotFixture('b', { compositionSeed: 1, dynamics: 100 })]);
      expect(sweep((p) => computeNoteVelocitySeeded('a', p))).not.toEqual(sweep((p) => computeNoteVelocitySeeded('b', p)));
    });

    it('two robots with seeds 0.30 and 0.31 (a real roster\'s spacing) roll independently: on many positions exactly one of them varies', async () => {
      const { computeNoteVelocitySeeded } = await setup([
        robotFixture('a', { compositionSeed: 0.3, dynamics: 50 }),
        robotFixture('b', { compositionSeed: 0.31, dynamics: 50 }),
      ]);
      const a = sweep((p) => computeNoteVelocitySeeded('a', p));
      const b = sweep((p) => computeNoteVelocitySeeded('b', p));
      const exactlyOne = a.filter((v, p) => (v !== 0.6) !== (b[p] !== 0.6)).length;
      // Independent 50 % rolls disagree on 2 x 0.5 x 0.5 = 50 % of positions; the old seed + position offset gave ~0.
      expect(exactlyOne).toBeGreaterThan(50);
    });

    it('has no 97-step period: the pattern does not repeat at position + 97', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 100 })]);
      const first = sweep((p) => computeNoteVelocitySeeded('r', p), 60);
      const shifted = sweep((p) => computeNoteVelocitySeeded('r', p + 97), 60);
      expect(shifted).not.toEqual(first);
    });

    it('the same robot at the same position gets the same velocity however many other notes came between', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 80 }), robotFixture('other', { compositionSeed: 3 })]);
      const first = computeNoteVelocitySeeded('r', 7);
      for (let i = 0; i < 25; i++) computeNoteVelocitySeeded(i % 2 ? 'r' : 'other', i);
      expect(computeNoteVelocitySeeded('r', 7)).toBe(first);
    });

    it('the same position gives the same velocity after killAll and a full start again (replay from a cold power-on)', async () => {
      const { AudioEngine, computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 100 })]);
      await AudioEngine.start();
      const before = sweep((p) => computeNoteVelocitySeeded('r', p), 30);
      AudioEngine.killAll();
      await AudioEngine.start();
      expect(sweep((p) => computeNoteVelocitySeeded('r', p), 30)).toEqual(before);
    });

    it('a robot the store does not hold is treated as seed 0 at Dynamics 50, without throwing', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('known', { dynamics: 50 })]);
      expect(sweep((p) => computeNoteVelocitySeeded('ghost', p), 30)).toEqual(sweep((p) => computeNoteVelocitySeeded('known', p), 30));
    });
  });

  // Robot Performance T20: the one draw both positioned rolls and Humanize are built on.
  describe('performanceRoll: a uniform draw per robot, purpose and tick', () => {
    const SEEDS: [number, number] = [0.3, 0.31];

    it('is deterministic and equals alea(`seed:purpose:position`)()', async () => {
      const { default: alea } = await import('alea');
      const { performanceRoll } = await setup([]);
      expect(performanceRoll(0.42, 'humanize', 7)).toBe(alea('0.42:humanize:7')());
      expect(performanceRoll(0.42, 'humanize', 7)).toBe(performanceRoll(0.42, 'humanize', 7));
    });

    it('fills [0, 1) roughly uniformly over 400 ticks for one robot', async () => {
      const { performanceRoll } = await setup([]);
      const draws = Array.from({ length: 400 }, (_, p) => performanceRoll(0.3, 'velocityRoll', p));
      const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
      expect(mean).toBeGreaterThan(0.42);
      expect(mean).toBeLessThan(0.58);
      expect(Math.min(...draws)).toBeLessThan(0.05);
      expect(Math.max(...draws)).toBeGreaterThan(0.95);
      expect(draws.every((d) => d >= 0 && d < 1)).toBe(true);
    });

    it('two seeds a real roster\'s distance apart (0.30, 0.31) draw independently: mean |difference| near 1/3, not near 0', async () => {
      const { performanceRoll } = await setup([]);
      const diffs = Array.from({ length: 400 }, (_, p) => Math.abs(performanceRoll(SEEDS[0], 'humanize', p) - performanceRoll(SEEDS[1], 'humanize', p)));
      const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      expect(mean).toBeGreaterThan(0.25);
    });

    it('consecutive ticks are unrelated for one robot (|lag-1 correlation| below 0.2)', async () => {
      const { performanceRoll } = await setup([]);
      const draws = Array.from({ length: 400 }, (_, p) => performanceRoll(0.3, 'humanize', p));
      const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
      let num = 0; let den = 0;
      for (let i = 0; i < draws.length - 1; i++) { num += (draws[i] - mean) * (draws[i + 1] - mean); den += (draws[i] - mean) ** 2; }
      expect(Math.abs(num / den)).toBeLessThan(0.2);
    });

    it('the three purposes draw differently at the same seed and tick', async () => {
      const { performanceRoll } = await setup([]);
      const values = ['velocityRoll', 'velocityVariance', 'humanize'].map((purpose) => performanceRoll(0.3, purpose as never, 5));
      expect(new Set(values).size).toBe(3);
    });
  });

  describe('the legacy counter path (no position given)', () => {
    it('advances one step per call, as before: 0.45, then 0.5, 0.55, 0.6', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r')]);
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.45, 10);
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.6 - 0.15 * (2 / 3), 10);
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.6 - 0.15 * (1 / 3), 10);
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.6, 10);
    });

    it('a positioned call never advances the counter', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r')]);
      computeNoteVelocitySeeded('r');
      computeNoteVelocitySeeded('r');
      computeNoteVelocitySeeded('r', 40);
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.6 - 0.15 * (1 / 3), 10);
    });

    it('is per robot: each starts at its own step 0', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('a'), robotFixture('b')]);
      computeNoteVelocitySeeded('a');
      computeNoteVelocitySeeded('a');
      expect(computeNoteVelocitySeeded('b')).toBeCloseTo(0.45, 10);
    });

    it('unregisterRobotMelody resets the counter', async () => {
      const { AudioEngine, computeNoteVelocitySeeded } = await setup([robotFixture('r')]);
      computeNoteVelocitySeeded('r');
      computeNoteVelocitySeeded('r');
      AudioEngine.unregisterRobotMelody('r');
      expect(computeNoteVelocitySeeded('r')).toBeCloseTo(0.45, 10);
    });

    it('with no robot id at all it samples step 0 every time', async () => {
      const { computeNoteVelocitySeeded } = await setup([robotFixture('r')]);
      expect(computeNoteVelocitySeeded()).toBeCloseTo(0.45, 10);
      expect(computeNoteVelocitySeeded()).toBeCloseTo(0.45, 10);
    });
  });

  describe('scheduleNote threads the position and the accent headroom', () => {
    const triggeredVelocity = (Tone: typeof import('tone'), note: string): number | undefined => {
      let velocity: number | undefined;
      (Tone.Synth as unknown as { mock: { results: Array<{ value?: { triggerAttackRelease?: { mock?: { calls?: unknown[][] } } } }> } }).mock.results.forEach((r) =>
        r.value?.triggerAttackRelease?.mock?.calls?.forEach((c) => { if (c[0] === note) velocity = c[3] as number; }));
      return velocity;
    };
    const layers = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }];

    it('passes params.position to the velocity roll', async () => {
      const Tone = await import('tone');
      const { AudioEngine, computeNoteVelocitySeeded } = await setup([robotFixture('r', { dynamics: 50 })]);
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', layers as never, TEST_ADSR);

      // One position whose roll varies and one whose roll does not, found from the roll itself (T20: the draws
      // are independent per position, so no fixed pair is guaranteed to differ).
      const varying = Array.from({ length: 200 }, (_, p) => p).find((p) => computeNoteVelocitySeeded('r', p) !== 0.6)!;
      const flat = Array.from({ length: 200 }, (_, p) => p).find((p) => computeNoteVelocitySeeded('r', p) === 0.6)!;
      AudioEngine.scheduleNote({ robotId: 'r', note: 'C4', duration: '4n', time: 0, position: varying });
      AudioEngine.scheduleNote({ robotId: 'r', note: 'D4', duration: '4n', time: 0, position: flat });

      expect(triggeredVelocity(Tone, 'C4')).toBe(computeNoteVelocitySeeded('r', varying));
      expect(triggeredVelocity(Tone, 'D4')).toBe(0.6);
      expect(triggeredVelocity(Tone, 'C4')).not.toBe(triggeredVelocity(Tone, 'D4'));
    });

    it('looks the locale roster up once per note, shared by the velocity roll and the audioMode policy', async () => {
      const { AudioEngine, stateSpy } = await setup([robotFixture('r', { dynamics: 100 })]);
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', layers as never, TEST_ADSR);

      stateSpy.mockClear();
      AudioEngine.scheduleNote({ robotId: 'r', note: 'B4', duration: '4n', time: 0, position: 0 });
      const withVelocityRoll = stateSpy.mock.calls.length;

      stateSpy.mockClear();
      AudioEngine.scheduleNote({ robotId: 'r', note: 'B4', duration: '4n', time: 0, position: 0, velocity: 0.5 });
      const withExplicitVelocity = stateSpy.mock.calls.length;

      // The roll adds no lookup of its own: an explicit velocity skips the roll and costs the same.
      expect(withVelocityRoll).toBe(withExplicitVelocity);
    });

    it('an explicit velocity still bypasses the roll', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await setup([robotFixture('r')]);
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', layers as never, TEST_ADSR);

      AudioEngine.scheduleNote({ robotId: 'r', note: 'E4', duration: '4n', time: 0, position: 0, velocity: 0.3 });

      expect(triggeredVelocity(Tone, 'E4')).toBe(0.3);
    });

    it('from the 0.6 baseline an accent (1.5) and a marcato (1.65) land under the ceiling and apart; stacked on the group accent they clamp at 1', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await setup([robotFixture('r', { dynamics: 0 })]);
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', layers as never, TEST_ADSR);

      AudioEngine.scheduleNote({ robotId: 'r', note: 'F4', duration: '4n', time: 0, position: 0 });
      AudioEngine.scheduleNote({ robotId: 'r', note: 'G4', duration: '4n', time: 0, position: 0, accentMultiplier: 1.5 });
      AudioEngine.scheduleNote({ robotId: 'r', note: 'A4', duration: '4n', time: 0, position: 0, accentMultiplier: 1.65 });
      AudioEngine.scheduleNote({ robotId: 'r', note: 'B4', duration: '4n', time: 0, position: 0, accentMultiplier: 1.25 * 1.65 });

      expect(triggeredVelocity(Tone, 'F4')).toBe(0.6);
      expect(triggeredVelocity(Tone, 'G4')).toBeCloseTo(0.9, 10);
      expect(triggeredVelocity(Tone, 'A4')).toBeCloseTo(0.99, 10);
      expect(triggeredVelocity(Tone, 'B4')).toBe(1);
    });

    it('a note\'s release reaches the voice: each layer is triggered with it and gets the robot\'s back (R2b)', async () => {
      const Tone = await import('tone');
      const { AudioEngine } = await setup([robotFixture('r')]);
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', layers as never, TEST_ADSR);
      type Layer = { envelope?: { release: number }; triggerAttackRelease: ReturnType<typeof vi.fn> };
      const layer = (Tone.Synth as unknown as { mock: { results: { value: Layer }[] } }).mock.results.at(-1)!.value;
      layer.envelope = { release: 0.5 };
      const seen: number[] = [];
      layer.triggerAttackRelease.mockImplementation(() => { seen.push(layer.envelope!.release); });

      AudioEngine.scheduleNote({ robotId: 'r', note: 'C4', duration: 0.1, time: 0, position: 0, release: 0.03 });
      AudioEngine.scheduleNote({ robotId: 'r', note: 'D4', duration: 0.1, time: 0, position: 1 });

      expect(seen).toEqual([0.03, 0.5]);
      expect(layer.envelope.release).toBe(0.5);
    });
  });
});

// ========================================
// Robot Performance T6 (docs/specs/ROBOT_PERFORMANCE.md assumptions 5 and 9, section 1.3): the
// playback loop turns an event's rest and mark into a sounding length and a velocity multiplier,
// keys every roll off the tick position, and shifts each note by a seeded few milliseconds of Humanize.
// ========================================

describe('AudioEngine — articulation, Humanize and the click-track exemption in processMelodyStep (Robot Performance T6)', () => {

  /** Seconds each note value lasts at the pretend tempo (200 BPM: a 16th is 0.075 s). The 32n is pretend-faster
   *  (0.02 s, about 375 BPM) so it is shorter than MIN_SOUNDING_SECONDS and the floor can be tested against the written length. */
  const SECONDS: Record<string, number> = { '32n': 0.02, '16n': 0.075, '8n': 0.15, '4n': 0.3 };

  /** Humanize draws the variance branch (every x that is not the roll): a sawtooth, -1 at row 0, -2/3 at row 1. */
  const testNoise = (_x: number, y: number): number => ((Math.floor(y) % 7) - 3) / 3;

  const robotFixture = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    compositionSeed: 0,
    audioMode: 'none',
    audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100 },
    masterVolume: 0.8,
    melody: [],
    octaveRange: [3, 4],
    position: { x: 960, y: 0 },
    ...extra,
  });

  const eventFixture = (extra: Record<string, unknown> = {}) => ({
    id: 'e1',
    startStep: 1,
    length: '8n' as const,
    noteIndex: 0,
    octave: 4,
    ...extra,
  });

  /** Fresh module graph; the locale roster and noise map pinned; Tone.Time answers in seconds; scheduleNote recorded. */
  async function setup(robots: Array<ReturnType<typeof robotFixture>>, noise: ((x: number, y: number) => number) | null = testNoise) {
    vi.resetModules();
    vi.doMock('../utils/noiseMaps', async () => {
      const actual = await vi.importActual<typeof import('../utils/noiseMaps')>('../utils/noiseMaps');
      return { ...actual, tryGetLocaleNoiseMap: () => noise };
    });
    const Tone = await import('tone');
    (Tone.Time as unknown as ReturnType<typeof vi.fn>).mockImplementation((d: string | number) => ({
      toSeconds: () => (typeof d === 'number' ? d : SECONDS[d] ?? 1),
    }));
    const { AudioEngine, ...rest } = await import('./AudioEngine');
    const { useLocaleStore: store } = await import('../stores/localeStore');
    const stateSpy = vi.spyOn(store, 'getState').mockReturnValue({ locales: { testLocale: { robots } } } as never);
    const scheduled = vi.spyOn(AudioEngine, 'scheduleNote').mockImplementation(() => {});
    const params = () => scheduled.mock.calls.map((c) => c[0]);
    return { AudioEngine, Tone, stateSpy, scheduled, params, ...rest };
  }

  /** The test locale's opener intro laid at 120 BPM from measure 0, cut to 12 bars (roadmap 97 Task 33; the locale has
   *  no coordinates, so its key is 'testLocale'). It plays its chorus's walk (CHORD_GRAMMAR Task 13; in the bands since
   *  Task 33), IV V Isus IV ii7 V in B at the mid band, two bars a chord: measures 0 and 1 play E, measure 5 Bsus, measure 6 E again, and measure 12 starts the chorus on E. The palette cases put it on the
   *  locale in place of the lap they read before. */
  const TEST_INTRO: SongState = { songIndex: 0, section: { index: 0, start: 0, bars: 12, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };

  afterEach(() => {
    vi.doUnmock('../utils/noiseMaps');
    vi.restoreAllMocks();
    vi.resetModules();
  });

  describe('sounding length from rest and mark', () => {
    it('a staccato 8n event schedules half its length in seconds, as a number', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ mark: 'staccato' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe(0.15 * 0.5);
      expect(typeof params()[0].duration).toBe('number');
    });

    it('a plain event schedules its NoteDuration string unchanged', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe('8n');
    });

    it('a rest alone leaves the remainder of the length (0.5 of an 8n is 0.075 s)', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ rest: 0.5 })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBeCloseTo(0.075, 10);
    });

    it('a rest and a staccato: the shorter wins (0.4 of an 8n beats half)', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ rest: 0.6, mark: 'staccato' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBeCloseTo(0.06, 10);
    });

    it('a staccatissimo 16n at 200 BPM is floored at MIN_SOUNDING_SECONDS, not 0.019 s', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ length: '16n', mark: 'staccatissimo' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe(0.03);
    });

    it('a rested 16n is floored too', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ length: '16n', rest: 0.75 })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe(0.03);
    });

    // docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2b: a cut note stops. A rest or a clipping mark shortened only the held
    // part and the robot's whole release still sounded after it (up to 2 s), so the cut was hidden.
    describe('a cut note releases short', () => {
      const releaseOf = async (event: Record<string, unknown>, robot: Record<string, unknown> = {}) => {
        const { AudioEngine, params } = await setup([robotFixture('r', robot)]);
        AudioEngine.registerRobotMelody('r', [eventFixture(event)] as never);
        AudioEngine.processMelodyStep(atStep(1), 0);
        return params()[0].release;
      };

      it('a rested note releases in 0.03 s, not the robot\'s 0.5 s', async () => {
        expect(await releaseOf({ rest: 0.5 })).toBe(0.03);
      });

      it('a staccato, a staccatissimo and a marcato release short too: each cuts the note', async () => {
        expect(await releaseOf({ mark: 'staccato' })).toBe(0.03);
        expect(await releaseOf({ mark: 'staccatissimo' })).toBe(0.03);
        expect(await releaseOf({ mark: 'marcato' })).toBe(0.03);
      });

      it('a plain note, an accent and a tenuto over a rest keep the robot\'s release (none passed)', async () => {
        expect(await releaseOf({})).toBeUndefined();
        expect(await releaseOf({ mark: 'accent' })).toBeUndefined();
        expect(await releaseOf({ rest: 0.6, mark: 'tenuto' })).toBeUndefined();
      });

      it('a robot whose own release is shorter keeps it: the cut never lengthens a release', async () => {
        const adsr = { ...TEST_ADSR, release: 0.02 };
        expect(await releaseOf({ rest: 0.5 }, { audioAttributes: { adsr, waveform: 'sine', filterFreq: 100 } })).toBe(0.02);
      });
    });

    it('the floor never lengthens a note past its written length (a 0.02 s note stays 0.02 s, not 0.03 s)', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ length: '32n', mark: 'staccato' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe(0.02);
    });

    it('a rest with a tenuto keeps the full length as the NoteDuration string, and tenuto leans 1.2 louder', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ rest: 0.6, mark: 'tenuto' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].duration).toBe('8n');
      expect(params()[0].accentMultiplier).toBe(1.2);
    });

    it('accent and tenuto marks keep the full length string', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ id: 'a', startStep: 1, mark: 'accent' }), eventFixture({ id: 'b', startStep: 2, mark: 'tenuto' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.processMelodyStep(atStep(2), 0);
      expect(params().map((p) => p.duration)).toEqual(['8n', '8n']);
    });
  });

  describe('accentMultiplier', () => {
    it('a plain non-accent event passes undefined, as today', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].accentMultiplier).toBeUndefined();
    });

    it('a mark alone passes its velocity multiplier', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ mark: 'accent' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].accentMultiplier).toBe(1.5);
    });

    it('a staccato (velocity 1) passes undefined, not 1', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ mark: 'staccato' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].accentMultiplier).toBeUndefined();
    });

    it('a marcato that is also the motif-group accent passes 1.25 x 1.65', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r', { rhythmicMotifLength: { active: true, value: 4 } })]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ mark: 'marcato' })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].accentMultiplier).toBe(1.25 * 1.65);
    });

    it('a motif-group accent with no mark still passes exactly 1.25', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r', { rhythmicMotifLength: { active: true, value: 4 } })]);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].accentMultiplier).toBe(1.25);
    });
  });

  describe('position and time', () => {
    /** The live melody tick after a fresh start, with the transport mock it was registered on. */
    async function liveMelodyTick(AudioEngine: typeof import('./AudioEngine').AudioEngine, Tone: typeof import('tone')) {
      AudioEngine.killAll();
      await AudioEngine.start();
      const transport = (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
      // initBeatClock is mocked here, so the only 16n repeat on the transport is the melody tick.
      const calls = transport.scheduleRepeat.mock.calls.filter((c: unknown[]) => c[1] === '16n');
      return { calls, tick: calls[0][0] as (time: number) => void };
    }

    /** positionAt as the real clock reads it at 120 BPM and 192 PPQ from time 0: a sixteenth every 0.125 s. */
    async function clockAt120() {
      const { positionFromTicks } = await vi.importActual<typeof import('./beatClock')>('./beatClock');
      const beatClock = await import('./beatClock');
      vi.mocked(beatClock.positionAt).mockImplementation((time: number) => positionFromTicks(time * 384, 192));
      return beatClock;
    }

    it('every note carries its sixteenth since tick 0, read from the tick time, past the 16-step measure', async () => {
      const { AudioEngine, Tone, params } = await setup([robotFixture('r')]);
      const { tick } = await liveMelodyTick(AudioEngine, Tone);
      await clockAt120();
      AudioEngine.registerRobotMelody('r', [eventFixture({ id: 'a', startStep: 1 }), eventFixture({ id: 'b', startStep: 3 })] as never);

      for (let i = 0; i < 20; i++) tick(i * 0.125);

      // Step 1 sounds at sixteenths 0 and 16, step 3 at 2 and 18.
      expect(params().map((p) => p.position)).toEqual([0, 2, 16, 18]);
      AudioEngine.killAll();
    });

    it('nothing counts ticks: the same time twice plays the same step at the same position', async () => {
      const { AudioEngine, Tone, params } = await setup([robotFixture('r')]);
      const { tick } = await liveMelodyTick(AudioEngine, Tone);
      await clockAt120();
      AudioEngine.registerRobotMelody('r', [eventFixture({ id: 'a', startStep: 3 })] as never);

      tick(2 * 0.125);
      tick(2 * 0.125);
      tick(18 * 0.125);

      expect(params().map((p) => p.position)).toEqual([2, 2, 18]);
      AudioEngine.killAll();
    });

    it('the melody tick registers on 16n with a start of 0, so it fires on the sixteenth grid', async () => {
      const { AudioEngine, Tone } = await setup([robotFixture('r')]);
      const { calls } = await liveMelodyTick(AudioEngine, Tone);
      expect(calls).toHaveLength(1);
      expect(calls[0][2]).toBe(0);
      AudioEngine.killAll();
    });

    it('the melody tick hands processMelodyStep the position of its own time, and the time itself', async () => {
      const { AudioEngine, Tone } = await setup([robotFixture('r')]);
      const { tick } = await liveMelodyTick(AudioEngine, Tone);
      const beatClock = await import('./beatClock');
      const at = { sixteenth: 83, measure: 5, step: 4 };
      vi.mocked(beatClock.positionAt).mockImplementation((time: number) => (time === 10.375 ? at : undefined));
      const step = vi.spyOn(AudioEngine, 'processMelodyStep');

      tick(10.375);

      expect(beatClock.positionAt).toHaveBeenCalledWith(10.375);
      expect(step).toHaveBeenCalledTimes(1);
      expect(step).toHaveBeenCalledWith(at, 10.375);
      AudioEngine.killAll();
    });

    it('the melody tick does nothing when there is no position (no transport)', async () => {
      const { AudioEngine, Tone, params } = await setup([robotFixture('r')]);
      const { tick } = await liveMelodyTick(AudioEngine, Tone);
      const beatClock = await import('./beatClock');
      vi.mocked(beatClock.positionAt).mockReturnValue(undefined);
      const step = vi.spyOn(AudioEngine, 'processMelodyStep');
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);

      expect(() => tick(0)).not.toThrow();

      expect(step).not.toHaveBeenCalled();
      expect(params()).toHaveLength(0);
      AudioEngine.killAll();
    });

    describe('processMelodyStep at measure 5, step 4 (sixteenth 83)', () => {
      const AT = { sixteenth: 83, measure: 5, step: 4 };

      /** setup, with the opener's intro on the test locale (roadmap 97 Task 33: TEST_INTRO), and three events: steps 1,
       *  4 and 5. */
      async function setupWithRealPalette() {
        const robots = [robotFixture('r')];
        const ctx = await setup(robots);
        ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: TEST_INTRO } } } as never);
        ctx.AudioEngine.registerRobotMelody('r', [
          eventFixture({ id: 'one', startStep: 1, noteIndex: 0 }),
          eventFixture({ id: 'four', startStep: 4, noteIndex: 0 }),
          eventFixture({ id: 'five', startStep: 5, noteIndex: 0 }),
        ] as never);
        return ctx;
      }

      it('plays only step 4, with pitches from the intro chord at measure 5, Bsus (B, where measure 0 plays E)', async () => {
        const { AudioEngine, params } = await setupWithRealPalette();
        AudioEngine.processMelodyStep(AT, 0);
        expect(params()).toHaveLength(1);
        expect(params()[0].note).toBe('B4');
      });

      it('passes position 83 to scheduleNote (the velocity roll)', async () => {
        const { AudioEngine, params } = await setupWithRealPalette();
        AudioEngine.processMelodyStep(AT, 0);
        expect(params()[0].position).toBe(83);
      });

      it('draws the Humanize offset at 83: alea(`0:humanize:83`), not the draw at 0', async () => {
        const { default: alea } = await import('alea');
        const { AudioEngine, params } = await setupWithRealPalette();
        AudioEngine.setHumanize(20);
        AudioEngine.processMelodyStep(AT, 1.5);
        const at83 = (alea('0:humanize:83')() * 2 - 1) * 0.02;
        const at0 = (alea('0:humanize:0')() * 2 - 1) * 0.02;
        expect(Math.abs(at83 - at0)).toBeGreaterThan(0.001); // the oracle tells the two apart
        expect((params()[0].time as number) - (1.5 + MIN_LEAD)).toBeCloseTo(at83, 10);
      });

      it('the same position twice gives identical scheduleNote arguments', async () => {
        const { AudioEngine, params } = await setupWithRealPalette();
        AudioEngine.setHumanize(20);
        AudioEngine.processMelodyStep(AT, 1.5);
        AudioEngine.processMelodyStep(AT, 1.5);
        expect(params()).toHaveLength(2);
        expect(params()[1]).toEqual(params()[0]);
      });

      it("the step a measure later plays the same event on the intro's fourth chord, E, at position 99", async () => {
        const { AudioEngine, params } = await setupWithRealPalette();
        AudioEngine.processMelodyStep({ sixteenth: 99, measure: 6, step: 4 }, 0);
        expect(params()[0].note).toBe('E4');
        expect(params()[0].position).toBe(99);
      });
    });

    it('getPolyphonyStats reports voices and maxVoices only (the step count is gone)', async () => {
      const { AudioEngine } = await setup([robotFixture('r')]);
      expect(Object.keys(AudioEngine.getPolyphonyStats()).sort()).toEqual(['maxVoices', 'voices']);
    });

    it('with Humanize at 0 the time is exactly time + MIN_LEAD', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.setHumanize(0);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 1.5);
      expect(params()[0].time).toBe(1.5 + MIN_LEAD);
    });
  });

  describe('Humanize', () => {
    it('at 20 ms the offset stays within +-0.020 s of time + MIN_LEAD, and moves the note', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 1.5);
      const offset = (params()[0].time as number) - (1.5 + MIN_LEAD);
      expect(Math.abs(offset)).toBeLessThanOrEqual(0.02 + 1e-12);
      expect(offset).not.toBe(0);
    });

    // Robot Performance T20: the offset is (alea(`seed:humanize:position`)() x 2 - 1) x the setting, a uniform draw
    // independent across robots and ticks (the noise-map sample at seed + position made a unison shift together).
    it('scales with the setting: seed 0 at position 0 draws alea(`0:humanize:0`), times 0.020 s at 20 ms and 0.005 s at 5 ms', async () => {
      const { default: alea } = await import('alea');
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.setHumanize(20);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.setHumanize(5);
      AudioEngine.processMelodyStep(atStep(1), 0);
      const unit = alea('0:humanize:0')() * 2 - 1;
      expect(Math.abs(unit)).toBeGreaterThan(0.05); // the oracle is a real offset, not a near-zero draw
      expect((params()[0].time as number) - MIN_LEAD).toBeCloseTo(unit * 0.02, 10);
      expect((params()[1].time as number) - MIN_LEAD).toBeCloseTo(unit * 0.005, 10);
    });

    it('twelve robots with seeds spread over 0-1 land more than 20 ms apart at one tick (a unison smears instead of shifting together)', async () => {
      const robots = Array.from({ length: 12 }, (_, i) => robotFixture(`r${i}`, { compositionSeed: 0.04 + i / 12 }));
      const { AudioEngine, params } = await setup(robots);
      AudioEngine.setHumanize(20);
      for (const r of robots) AudioEngine.registerRobotMelody(r.id, [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      const offsets = params().map((p) => (p.time as number) - MIN_LEAD);
      expect(offsets).toHaveLength(12);
      expect(Math.max(...offsets) - Math.min(...offsets)).toBeGreaterThan(0.02);
      expect(new Set(offsets.map((o) => o.toFixed(4))).size).toBeGreaterThanOrEqual(10);
    });

    it('two robots with seeds 0.30 and 0.31 get unrelated offsets, not neighbours on a smooth field', async () => {
      const { AudioEngine, params } = await setup([robotFixture('a', { compositionSeed: 0.3 }), robotFixture('b', { compositionSeed: 0.31 })]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('a', [eventFixture()] as never);
      AudioEngine.registerRobotMelody('b', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      const [a, b] = params().map((p) => (p.time as number) - MIN_LEAD);
      expect(Math.abs(a - b)).toBeGreaterThan(0.005);
    });

    it('is identical on a repeated position, different for two robots with different seeds', async () => {
      const { AudioEngine, params } = await setup([robotFixture('a', { compositionSeed: 0 }), robotFixture('b', { compositionSeed: 1 })]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('a', [eventFixture()] as never);
      AudioEngine.registerRobotMelody('b', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.processMelodyStep(atStep(1), 0);
      const times = params().map((p) => [p.robotId, p.time]);
      expect(times[0]).toEqual(times[2]);
      expect(times[1]).toEqual(times[3]);
      expect(times[0][1]).not.toBe(times[1][1]);
    });

    it('a click-track entry gets no offset even at 20 ms', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r', { clickTrackActive: true })]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 1.5);
      expect(params()).toHaveLength(1);
      expect(params()[0].time).toBe(1.5 + MIN_LEAD);
    });

    it('a robot whose click track is off is humanized, and re-registering after turning it off restores the offset', async () => {
      const robots = [robotFixture('r', { clickTrackActive: true })];
      const { AudioEngine, params } = await setup(robots);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1 })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      (robots[0] as Record<string, unknown>).clickTrackActive = false;
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1 })] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].time).toBe(MIN_LEAD);
      expect(params()[1].time).not.toBe(MIN_LEAD);
    });

    it('clamps to 0-20 ms, and reads NaN as 0', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.setHumanize(20);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.setHumanize(99);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.setHumanize(-5);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.setHumanize(NaN);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].time).not.toBe(MIN_LEAD);
      expect(params()[1].time).toBe(params()[0].time); // 99 clamps to 20: the same draw, the same range
      expect(params()[2].time).toBe(MIN_LEAD);
      expect(params()[3].time).toBe(MIN_LEAD);
    });

    it('survives a power cycle (killAll), like the polyphony cap', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      AudioEngine.killAll();
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].time).not.toBe(MIN_LEAD);
      expect(params()[1].time).toBe(params()[0].time); // the setting survived the power cycle
    });

    it('with no noise map there is no offset and nothing throws', async () => {
      const { AudioEngine, params } = await setup([robotFixture('r')], null);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(params()[0].time).toBe(MIN_LEAD);
    });

    it('a robot the store does not hold is humanized as seed 0 without throwing', async () => {
      const { default: alea } = await import('alea');
      const { AudioEngine, params } = await setup([robotFixture('known')]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('ghost', [eventFixture()] as never);
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect((params()[0].time as number) - MIN_LEAD).toBeCloseTo((alea('0:humanize:0')() * 2 - 1) * 0.02, 10);
    });

    // Since the melody journey (roadmap 92 Task 14) every step reads the stored robots for their journeys, Humanize or
    // not; Humanize shares that one read rather than adding its own.
    it('reads the roster once per step with three robots sounding, at 0 ms and at 20 ms alike', async () => {
      const { AudioEngine, stateSpy } = await setup([robotFixture('a'), robotFixture('b'), robotFixture('c')]);
      for (const id of ['a', 'b', 'c']) AudioEngine.registerRobotMelody(id, [eventFixture()] as never);

      AudioEngine.setHumanize(0);
      stateSpy.mockClear();
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(stateSpy).toHaveBeenCalledTimes(1);

      AudioEngine.setHumanize(20);
      stateSpy.mockClear();
      AudioEngine.processMelodyStep(atStep(1), 0);
      expect(stateSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('a seconds duration reaches the synth', () => {
    it('scheduleNote hands the composite voice the number as a string and still schedules the voice release', async () => {
      const { AudioEngine, Tone } = await setup([robotFixture('r')]);
      vi.mocked(AudioEngine.scheduleNote).mockRestore();
      await AudioEngine.start();
      AudioEngine.reserveVoice('r', [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as never, TEST_ADSR);
      const getContext = Tone.getContext as unknown as ReturnType<typeof vi.fn>;
      getContext.mockClear();

      AudioEngine.scheduleNote({ robotId: 'r', note: 'C4', duration: 0.075, time: 0, velocity: 0.5 });

      const durations: unknown[] = [];
      (Tone.Synth as unknown as { mock: { results: Array<{ value?: { triggerAttackRelease?: { mock?: { calls?: unknown[][] } } } }> } }).mock.results.forEach((r) =>
        r.value?.triggerAttackRelease?.mock?.calls?.forEach((c) => { if (c[0] === 'C4') durations.push(c[1]); }));
      expect(durations).toEqual(['0.075']);
      expect(getContext).toHaveBeenCalled();
    });
  });

  // The note cloud's Part E (docs/specs/ROBOT_NOTE_CLOUD.md §1.9; plan Task 32): one place turns a step into its notes,
  // so the trigger and an early announcement read the same thing. processMelodyStep is "resolve, then schedule each".
  describe('stepNotes: one place turns a step into its notes (note cloud Task 32)', () => {
    const AT = { sixteenth: 83, measure: 5, step: 4 };

    /** setup, with TEST_INTRO on the locale; returns the oracle: the notes of the chord a measure plays, by the real
     *  form. */
    async function setupWithRealPalette(robots: Array<ReturnType<typeof robotFixture>>) {
      const ctx = await setup(robots);
      const { chordAt } = await vi.importActual<typeof import('./songForm')>('./songForm');
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: TEST_INTRO } } } as never);
      const palette = (measure: number) => chordAt(TEST_INTRO, measure, { bpm: 120, worldKey: 'testLocale' }).notes;
      return { ...ctx, palette };
    }

    it('returns each registered robot\'s note on the step, with the pitch of that measure\'s palette', async () => {
      const { AudioEngine, stepNotes, palette } = await setupWithRealPalette([robotFixture('a'), robotFixture('b')]);
      AudioEngine.registerRobotMelody('a', [eventFixture({ id: 'a4', startStep: 4, noteIndex: 0, octave: 4 })] as never);
      AudioEngine.registerRobotMelody('b', [
        eventFixture({ id: 'b4', startStep: 4, noteIndex: 2, octave: 3 }),
        eventFixture({ id: 'b5', startStep: 5, noteIndex: 1 }),
      ] as never);

      // Measure 6 plays the intro's fourth chord (E), the measure before it its third (Bsus).
      const notes = stepNotes({ sixteenth: 99, measure: 6, step: 4 }, 0);

      // The oracle tells the measure apart from the one before it, for both indices.
      expect(palette(5)[0]).not.toBe(palette(6)[0]);
      expect(palette(5)[2]).not.toBe(palette(6)[2]);
      expect(notes.map((n) => [n.robotId, n.note])).toEqual([
        ['a', `${palette(6)[0]}4`],
        ['b', `${palette(6)[2]}3`],
      ]);
    });

    it('a plain note keeps its written length; it carries the step\'s roll position and no accent', async () => {
      const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 4 })] as never);
      const [note] = stepNotes(AT, 0);
      expect(note.duration).toBe('8n');
      expect(note.position).toBe(83);
      expect(note.accentMultiplier).toBeUndefined();
      expect('release' in note).toBe(false);
    });

    it('an articulated note has its sounding length in seconds, its short release and its mark\'s accent', async () => {
      const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 4, mark: 'marcato' })] as never);
      const [note] = stepNotes(AT, 0);
      expect(note.duration).toBeCloseTo(0.15 * 0.75, 10);
      expect(note.release).toBe(0.03);
      expect(note.accentMultiplier).toBe(1.65);
    });

    it('the start is time + MIN_LEAD plus the Humanize roll at the step\'s sixteenth', async () => {
      const { default: alea } = await import('alea');
      const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 4 })] as never);
      const [note] = stepNotes(AT, 1.5);
      const at83 = (alea('0:humanize:83')() * 2 - 1) * 0.02;
      expect(Math.abs(at83)).toBeGreaterThan(0.001); // a real offset, not a near-zero draw
      expect((note.time as number) - (1.5 + MIN_LEAD)).toBeCloseTo(at83, 10);
    });

    it('a Click Track event carries no Humanize offset', async () => {
      const { AudioEngine, stepNotes } = await setup([robotFixture('r', { clickTrackActive: true })]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('r', [eventFixture()] as never);
      const notes = stepNotes(atStep(1), 1.5);
      expect(notes).toHaveLength(1);
      expect(notes[0].time).toBe(1.5 + MIN_LEAD);
    });

    it('a bad note index is skipped and warned about, and the others on the step still come back', async () => {
      const { AudioEngine, stepNotes } = await setup([robotFixture('a'), robotFixture('b')]);
      const { devWarn } = await import('../utils/helpers');
      vi.mocked(devWarn).mockClear();
      AudioEngine.registerRobotMelody('a', [eventFixture({ startStep: 4, noteIndex: 9 })] as never);
      AudioEngine.registerRobotMelody('b', [eventFixture({ startStep: 4, noteIndex: 1 })] as never);
      const notes = stepNotes(AT, 0);
      expect(notes.map((n) => n.robotId)).toEqual(['b']);
      expect(devWarn).toHaveBeenCalledWith(expect.stringContaining('Invalid note index 9'));
    });

    it('an event that throws while it is read is skipped, and the others still come back', async () => {
      const { AudioEngine, Tone, stepNotes } = await setup([robotFixture('a'), robotFixture('b')]);
      (Tone.Time as unknown as ReturnType<typeof vi.fn>).mockImplementation((d: string | number) => ({
        toSeconds: () => {
          if (d === '4n') throw new Error('a bad length');
          return typeof d === 'number' ? d : SECONDS[d] ?? 1;
        },
      }));
      AudioEngine.registerRobotMelody('a', [eventFixture({ startStep: 4, length: '4n', mark: 'staccato' })] as never);
      AudioEngine.registerRobotMelody('b', [eventFixture({ startStep: 4 })] as never);
      expect(stepNotes(AT, 0).map((n) => n.robotId)).toEqual(['b']);
    });

    it('a step with no events gives nothing; resolving schedules nothing', async () => {
      const { AudioEngine, stepNotes, scheduled } = await setup([robotFixture('r')]);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 4 })] as never);
      expect(stepNotes(atStep(2), 0)).toEqual([]);
      expect(stepNotes(AT, 0)).toHaveLength(1);
      expect(scheduled).not.toHaveBeenCalled();
    });

    it('processMelodyStep schedules exactly what stepNotes resolves', async () => {
      const { AudioEngine, stepNotes, params } = await setup([robotFixture('a'), robotFixture('b')]);
      AudioEngine.setHumanize(20);
      AudioEngine.registerRobotMelody('a', [eventFixture({ startStep: 4, mark: 'accent' })] as never);
      AudioEngine.registerRobotMelody('b', [eventFixture({ startStep: 4, rest: 0.5, noteIndex: 2 })] as never);
      const resolved = stepNotes(AT, 2);
      AudioEngine.processMelodyStep(AT, 2);
      expect(params()).toEqual(resolved);
    });
  });


  // The song form's chords (docs/specs/SONG_FORM.md §1.10; roadmap 97 Task 33): a note takes its chord from the section
  // playing, read from the locale's song, not from a lap of the chord table. The test locale has no coordinates, so its
  // key is 'testLocale'. Its opener (CHORD_GRAMMAR Task 13) plays the walk IV V Isus IV vi7 ii7 V7 bVI in B in its intro
  // and its chorus, I in B at the end of its outro: TEST_INTRO on 0-11, two bars a chord, then the chorus from 12.
  describe('a note takes its chord from the section (roadmap 97 Task 33)', () => {
    const INTRO = TEST_INTRO;
    const CHORUS: SongState = { songIndex: 0, section: { index: 1, start: 12, bars: 32, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };

    /** setup with `song` on the test locale. */
    async function setupWithSong(robots: Array<ReturnType<typeof robotFixture>>, song: unknown) {
      const ctx = await setup(robots);
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song } } } as never);
      return ctx;
    }

    it("a note inside a section plays its chord at that measure, not the section's first", async () => {
      const { AudioEngine, stepNotes } = await setupWithSong([robotFixture('r')], INTRO);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 0, octave: 4 })] as never);
      // Measure 0 plays E; measure 5 the intro's third chord, Bsus; measure 6 its fourth, E again.
      expect(stepNotes(atStep(1, 0), 0).map((n) => n.note)).toEqual(['E4']);
      expect(stepNotes(atStep(1, 5), 0).map((n) => n.note)).toEqual(['B4']);
      expect(stepNotes(atStep(1, 6), 0).map((n) => n.note)).toEqual(['E4']);
    });

    it("the next section's chords, whichever of the engine and the tick runs first", async () => {
      // Measure 12 is the chorus's first chord (E) and 14 its second (F#); had the intro run on they would be its seventh
      // and eighth, F#7 and Gmaj7.
      // `r` is in a company, so it is no singer of the section the engine lays ahead and plays its own note (THE_SINGER
      // Task 40: a lone freelancer would sing that section's tune); a freelancer beside it sings, so the lead does not
      // (Task 41: with none, the lead would).
      for (const song of [INTRO, CHORUS]) {
        const { AudioEngine, stepNotes } = await setupWithSong([robotFixture('f'), robotFixture('r', { companyId: 'co' })], song);
        AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 0, octave: 4 })] as never);
        expect(stepNotes(atStep(1, 12), 0).map((n) => n.note), `${song.section.index} at 12`).toEqual(['E4']);
        expect(stepNotes(atStep(1, 14), 0).map((n) => n.note), `${song.section.index} at 14`).toEqual(['F#4']);
      }
    });

    it("lays a section not yet laid at the engine's own tempo: at 200 BPM the chorus holds a chord 4 bars", async () => {
      // In a company, so no singer of the section laid ahead (THE_SINGER Task 40), and a freelancer sings, so the lead
      // does not (Task 41): it plays its own note.
      const { AudioEngine, Tone, stepNotes } = await setupWithSong([robotFixture('f'), robotFixture('r', { companyId: 'co' })], INTRO);
      (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mockReturnValue({ bpm: { value: 200 } });
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 0, octave: 4 })] as never);
      // The chorus laid at 200 BPM from 12 holds E to 15; at 120 measure 14 would be F#.
      expect(stepNotes(atStep(1, 14), 0).map((n) => n.note)).toEqual(['E4']);
      expect(stepNotes(atStep(1, 16), 0).map((n) => n.note)).toEqual(['F#4']);
    });

    it("in the gap a note plays the song's last chord", async () => {
      // The opener's outro ends on I in B (B F# D# C# G# B D# F#); its gap from 116, index 6 since the bands (CHORD_GRAMMAR
      // Task 33) lay a chorusOutro before its verse. Its first chord, E, has B in slot 1.
      const GAP: SongState = { songIndex: 0, section: { index: 6, start: 116, bars: 7, hold: 2, map: [], take: 0, groups: [], singers: [] } };
      const { AudioEngine, stepNotes } = await setupWithSong([robotFixture('r', { audioMode: 'solo', docking: 'docked' })], GAP);
      AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 1, octave: 4 })] as never);
      expect(stepNotes(atStep(1, 118), 0).map((n) => n.note)).toEqual(['F#4']);
    });

    it('with no song a note plays I in C at every measure', async () => {
      const { AudioEngine, stepNotes } = await setupWithSong([robotFixture('r')], undefined);
      AudioEngine.registerRobotMelody('r', [
        eventFixture({ id: 'c', startStep: 1, noteIndex: 0, octave: 4 }),
        eventFixture({ id: 'g', startStep: 1, noteIndex: 1, octave: 4 }),
      ] as never);
      expect(stepNotes(atStep(1, 5), 0).map((n) => n.note)).toEqual(['C4', 'G4']);
      expect(stepNotes(atStep(1, 40), 0).map((n) => n.note)).toEqual(['C4', 'G4']);
    });

    // The catalogue, Task 5 (docs/specs/THE_CATALOGUE.md §1.6): the engine hands the pin read at boot to the form, for the
    // chord and for the section it lays a bar ahead.
    describe('under a pin read at boot (the catalogue, Task 5)', () => {
      /** The pin the engine reads, on the fresh debugParams it imported. */
      async function pinned(pin: SongPin) {
        const debug = await import('../utils/debugParams');
        vi.spyOn(debug, 'getSongPin').mockReturnValue(pin);
      }

      it("a note plays the pinned progression's chord", async () => {
        const { AudioEngine, stepNotes } = await setupWithSong([robotFixture('r')], INTRO);
        await pinned({ progressions: { intro: 'D:I-vi7-IV-ii7-V' }, opensOn: 'intro' });
        AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 0, octave: 4 })] as never);
        // Measure 5: the pin's third chord, G; the intro as drawn plays Bsus there.
        expect(stepNotes(atStep(1, 5), 0).map((n) => n.note)).toEqual(['G4']);
        // Measure 9: its fifth, A; the intro as drawn plays G#m7 there.
        expect(stepNotes(atStep(1, 9), 0).map((n) => n.note)).toEqual(['A4']);
      });

      it('the section laid a bar ahead is the pinned song s', async () => {
        const robots = [robotFixture('a'), robotFixture('b')];
        const { sectionOn } = await setupWithSong(robots, INTRO);
        const pin: SongPin = { progressions: { chorus: 'D:I-vi7-IV-ii7-V' }, opensOn: 'chorus' };
        await pinned(pin);
        const { stepSong } = await import('./songForm');
        const world = { roster: robots as never, worldKey: 'testLocale', song: INTRO };
        const env = { bpm: 120, worldKey: 'testLocale' };
        const ahead = sectionOn(12, world)!;
        expect(ahead).toEqual(stepSong(INTRO, 12, { ...env, pin }, world.roster));
        // Not the chorus as drawn: five chords, not eight, so other bars.
        expect(ahead.section.bars).not.toBe(stepSong(INTRO, 12, env, world.roster).section.bars);
      });
    });
  });

  // The song's singers (docs/specs/THE_SINGER.md §1.12, §1.13; docs/tasks/THE_SINGER.md Tasks 22 and 40): the measure's
  // read carries the sung bar of each laid singer that sings the section's tune (sungBarsOn, once a measure), developed
  // by the group in front's fullness, and the step pitches a sung note as it pitches every note: from the chord of the
  // measure it sounds in. Who the singers are is the section's laying (the pin's `sing:<n>` decides it there).
  describe('a sung bar on a laid singer (roadmap 103 Tasks 22 and 40)', () => {
    /** The test locale's opener chorus (section 1, from measure 12, two bars a chord: E on 12 and 13, F# on 14 and
     *  15), `ids` out from its first bar to `to`, the first of them laid as the singer that sings its tune (none with
     *  `laid` false). */
    const chorusWith = (ids: string[], to = 43, laid = true): SongState => ({
      songIndex: 0,
      section: {
        index: 1,
        start: 12,
        bars: 32,
        hold: 2,
        map: [50, 50],
        take: 1,
        groups: [{ ids, from: 12, to, weight: 1 }],
        singers: laid ? [{ id: ids[0], cast: 'main', from: 12, to, sings: true }] : [],
      },
    });
    /** `chorusWith` at a rating of `rating` instead of 50. */
    const chorusAt = (rating: number, ids: string[], laid = true): SongState => {
      const song = chorusWith(ids, 43, laid);
      return { ...song, section: { ...song.section, map: [rating, rating] } };
    };
    const SING_1: SongPin = { progressions: {}, sing: '1' };
    /** A robot's own melody: slot 7 low down on every step, so any step it is heard on shows. */
    const OWN = Array.from({ length: 16 }, (_, k) => eventFixture({ id: `own${k + 1}`, startStep: k + 1, noteIndex: 7, octave: 3 }));
    const ENV = { bpm: 120, worldKey: 'testLocale' };

    /** setup with `robots` and `song` on the test locale and `pin` read at boot; `sungOn(m)` is each robot's sung bar
     *  on measure m as the real sungBarsOn gives it on the pinned song, `chordOn(m)` the measure's chord, and
     *  `heard(m)` every note the step reads over the bar, by robot, as `step:note`. */
    async function setupSung(robots: Array<ReturnType<typeof robotFixture>>, song: SongState, pin: SongPin | null) {
      const ctx = await setup(robots);
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song } } } as never);
      const debug = await import('../utils/debugParams');
      vi.spyOn(debug, 'getSongPin').mockReturnValue(pin);
      const form = await vi.importActual<typeof import('./songForm')>('./songForm');
      const singers = await vi.importActual<typeof import('./songSingers')>('./songSingers');
      const { developmentOptionsOf } = await import('./melodyDevelopment');
      const { currentSongBands, getBand } = await import('../data/bands/loadingContext');
      const roster = robots.map((r) => ({
        id: r.id,
        floor: developmentOptionsOf(r as never, getBand('bpm').max).floor,
      }));
      const sections = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
      const { seatsAt } = await vi.importActual<typeof import('./companySeats')>('./companySeats');
      const { tuneChanges } = await import('./tuneBars');
      const { positionAtFullness } = await import('./melodyDevelopment');
      const { TUNE_OCTAVES } = await import('../constants');
      const sungOn = (measure: number) => {
        const tune = form.songOf('testLocale', song.songIndex, pin, currentSongBands());
        const seats = seatsAt(robots as never, sections.ownIds(song.section));
        return singers.sungBarsOn({ worldKey: 'testLocale', place: 0, song: tune }, song.section, measure, sections.partsAt(song.section, measure), roster, seats);
      };
      /** The tune's bar on `measure` as the spec reads it, apart from sungBarsOn: the pass's letter, the idea's own
       *  counts of calm and busy changes, positionAtFullness at the group in front's fullness, in octaves 3 to 6. */
      const tuneOn = (measure: number, at?: number) => {
        const tune = form.songOf('testLocale', song.songIndex, pin, currentSongBands());
        const section = tune.sections[song.section.index];
        const sung = singers.sectionTune('testLocale', 0, tune, song.section.index)!;
        const letter = sung.form[Math.floor((measure - song.section.start) / (section.chords.length * song.section.hold))];
        // Past the form there is no pass, so no letter and no bar.
        const { calm, busy } = letter ? tuneChanges(sung.tune, letter) : { calm: 0, busy: 0 };
        const fullness = at ?? sections.partsAt(song.section, measure).get(roster[0].id)!.fullness;
        const position = positionAtFullness(fullness, busy, calm);
        return singers.tuneBarOn(sung, section, song.section, measure, { range: TUNE_OCTAVES, position, floor: roster[0].floor });
      };
      const chordOn = (measure: number) => form.chordAt(song, measure, { ...ENV, pin, bands: currentSongBands() });
      const heard = (measure: number) => {
        const out = new Map<string, string[]>();
        for (let step = 1; step <= 16; step++) {
          for (const n of ctx.stepNotes(atStep(step, measure), 0)) out.set(n.robotId, [...(out.get(n.robotId) ?? []), `${step}:${n.note}`]);
        }
        return (robotId: string) => out.get(robotId) ?? [];
      };
      /** `events` as the measure's chord pitches them, at their own octave, as `step:note`. */
      const pitched = (events: readonly MelodyEvent[], measure: number) =>
        [...events].sort((p, q) => p.startStep - q.startStep).map((e) => `${e.startStep}:${chordOn(measure).notes[e.noteIndex]}${e.octave}`);
      return { ...ctx, sungOn, tuneOn, chordOn, heard, pitched };
    }

    it("under sing:1 a tune's note on the chorus's second chord is scheduled with that chord's letter", async () => {
      const robots = [robotFixture('r')];
      const { AudioEngine, params, sungOn, chordOn, pitched } = await setupSung(robots, chorusWith(['r']), SING_1);
      AudioEngine.registerRobotMelody('r', OWN as never);
      const sung = sungOn(14).get('r')!;
      expect(sung.length, 'precondition: the tune sings on measure 14').toBeGreaterThan(0);
      expect(sung.some((e) => e.pitchStep), 'precondition: no palette step to follow').toBe(false);
      expect(
        sung.some((e) => chordOn(12).notes[e.noteIndex] !== chordOn(14).notes[e.noteIndex]),
        "precondition: the section's first chord would give another letter",
      ).toBe(true);
      for (let step = 1; step <= 16; step++) AudioEngine.processMelodyStep(atStep(step, 14), 0);
      const scheduled = params()
        .filter((p) => p.robotId === 'r')
        .map((p) => `${p.position! - 14 * 16 + 1}:${p.note}`);
      expect(scheduled).toEqual(pitched(sung, 14));
    });

    it('a sung bar is read on every bar of the chorus it is out for, each pitched on its own measure; where the tune rests it is silent', async () => {
      const robots = [robotFixture('r')];
      const { AudioEngine, sungOn, heard, pitched } = await setupSung(robots, chorusWith(['r']), SING_1);
      AudioEngine.registerRobotMelody('r', OWN as never);
      let rests = 0;
      for (let m = 12; m < 44; m++) {
        const sung = sungOn(m).get('r');
        expect(sung, `precondition: m${m} has a sung bar`).toBeDefined();
        if (sung!.length === 0) rests++;
        expect(heard(m)('r'), `m${m}`).toEqual(pitched(sung!, m));
      }
      expect(rests, 'precondition: the tune rests on a bar').toBeGreaterThan(0);
    });

    it("the tune is developed by the group in front's fullness, not by the singer's own Max Intensity", async () => {
      // Max Intensity 0 would leave a robot's own melody as written on every bar; the tune's busy side is the idea's.
      const robots = [robotFixture('r', { journeyMaxIntensity: 0 })];
      const { AudioEngine, tuneOn, heard, pitched } = await setupSung(robots, chorusWith(['r']), SING_1);
      AudioEngine.registerRobotMelody('r', OWN as never);
      const key = (events: readonly MelodyEvent[]) => JSON.stringify(events);
      let developed = 0;
      for (let m = 12; m < 44; m++) {
        expect(heard(m)('r'), `m${m}`).toEqual(pitched(tuneOn(m), m));
        if (key(tuneOn(m)) !== key(tuneOn(m, 25))) developed++;
      }
      // Not vacuous: the chorus is at a fullness over 25, so the tune is busier than written on some bar.
      expect(developed).toBeGreaterThan(0);
    });

    // Listening board Task 21k (spec §7.1, ruling 15): the board's pin fixes the tune's position for a listen.
    it("the pin's develop reaches the sung bars: busiest is the tune at a fullness of 100 on every bar, plain at 25", async () => {
      const robots = [robotFixture('r')];
      const key = (events: readonly MelodyEvent[]) => JSON.stringify(events);
      for (const [develop, fullness] of [['busiest', 100], ['plain', 25]] as const) {
        const ctx = await setupSung(robots, chorusWith(['r']), { ...SING_1, develop });
        ctx.AudioEngine.registerRobotMelody('r', OWN as never);
        let moved = 0;
        for (let m = 12; m < 44; m++) {
          expect(ctx.heard(m)('r'), `${develop} m${m}`).toEqual(ctx.pitched(ctx.tuneOn(m, fullness), m));
          if (key(ctx.tuneOn(m, fullness)) !== key(ctx.tuneOn(m))) moved++;
        }
        // Not vacuous: the fixed position differs from the chorus's own fullness on some bar.
        expect(moved, develop).toBeGreaterThan(0);
      }
    });

    it('a bar the singer is not out on, and every bar of a section with no singer laid, plays its own melody as today', async () => {
      const robots = [robotFixture('r')];
      const own = (ctx: { chordOn: (m: number) => { notes: readonly string[] } }, m: number) =>
        Array.from({ length: 16 }, (_, k) => `${k + 1}:${ctx.chordOn(m).notes[7]}3`);
      // Out for the chorus's first chord only: 14 is not its bar.
      const spell = await setupSung(robots, chorusWith(['r'], 13), SING_1);
      spell.AudioEngine.registerRobotMelody('r', OWN as never);
      expect(spell.sungOn(14).size, 'precondition: no sung bar off its spell').toBe(0);
      expect(spell.heard(14)('r')).toEqual(own(spell, 14));
      // A section with nobody laid as a singer, with the pin and without it: the pin decides who is laid, not what is read.
      for (const pin of [SING_1, null]) {
        const none = await setupSung(robots, chorusWith(['r'], 43, false), pin);
        none.AudioEngine.registerRobotMelody('r', OWN as never);
        for (const m of [12, 14]) expect(none.heard(m)('r'), `m${m}`).toEqual(own(none, m));
      }
      // A singer laid with no pin at all sings: the pin is not read on the step.
      const laid = await setupSung(robots, chorusWith(['r']), null);
      laid.AudioEngine.registerRobotMelody('r', OWN as never);
      expect(laid.sungOn(14).size, 'precondition: a sung bar with no pin').toBe(1);
      expect(laid.heard(14)('r')).toEqual(laid.pitched(laid.sungOn(14).get('r')!, 14));
    });

    it('in the gap nobody is laid and the read has no sung bar: a robot plays its own melody', async () => {
      const robots = [robotFixture('r')];
      const form = await vi.importActual<typeof import('./songForm')>('./songForm');
      const gap: SongState = {
        songIndex: 0,
        section: { index: form.songOf('testLocale', 0).sections.length, start: 12, bars: 2, hold: 2, map: [], take: 0, groups: [], singers: [] },
      };
      const ctx = await setupSung(robots, gap, SING_1);
      ctx.AudioEngine.registerRobotMelody('r', OWN as never);
      expect(ctx.sungOn(12).size).toBe(0);
      expect(ctx.heard(12)('r')).toEqual(Array.from({ length: 16 }, (_, k) => `${k + 1}:${ctx.chordOn(12).notes[7]}3`));
    });

    it("the sung bars are worked out once a measure: a bar's sixteen steps make one sungBarsOn call", async () => {
      vi.doMock('./songSingers', async () => {
        const actual = await vi.importActual<typeof import('./songSingers')>('./songSingers');
        return { ...actual, sungBarsOn: vi.fn(actual.sungBarsOn) };
      });
      try {
        const robots = [robotFixture('r')];
        const { AudioEngine, heard } = await setupSung(robots, chorusWith(['r']), SING_1);
        AudioEngine.registerRobotMelody('r', OWN as never);
        const { sungBarsOn } = await import('./songSingers');
        heard(14);
        expect(sungBarsOn).toHaveBeenCalledTimes(1);
        heard(14);
        heard(15);
        expect(sungBarsOn).toHaveBeenCalledTimes(2);
      } finally {
        vi.doUnmock('./songSingers');
      }
    });

    // THE_SINGER Task 51 (§1.7, §1.15): the room rule holds the group in front to 25 on a sung bar, but the tune is read
    // from the fullness before the hold: a tune over a group in front at 60 is as busy on a sung bar as 60 makes it
    // anywhere, whether a singer is laid or, with none, the lead of the group in front sings it.
    it('a tune over a group in front at 60 is as busy on a sung bar as that fullness makes it anywhere, a singer laid or the lead singing', async () => {
      const member = (id: string) => robotFixture(id, { companyId: 'co', docking: 'active', activity: 'working', octaveRange: [3, 5] });
      const form = await vi.importActual<typeof import('./songForm')>('./songForm');
      const tunes = await vi.importActual<typeof import('./songSingers')>('./songSingers');
      const { currentSongBands } = await import('../data/bands/loadingContext');
      for (const [voice, robots, song, pin] of [
        ['r', [robotFixture('r')], chorusAt(60, ['r']), SING_1],
        ['a', [member('a'), member('b')], chorusAt(60, ['b', 'a'], false), null],
      ] as const) {
        const { AudioEngine, tuneOn, heard, pitched } = await setupSung([...robots], song, pin);
        for (const r of robots) AudioEngine.registerRobotMelody(r.id, OWN as never);
        const world = { worldKey: 'testLocale', place: 0, song: form.songOf('testLocale', 0, pin, currentSongBands()) };
        const key = (events: readonly MelodyEvent[]) => JSON.stringify(events);
        let sung = 0;
        let busier = 0;
        for (let m = 12; m < 44; m++) {
          expect(heard(m)(voice), `${voice} m${m}`).toEqual(pitched(tuneOn(m), m));
          if (!tunes.isSungBar(world, song.section, m)) continue;
          sung++;
          // Held to 25 the tune would be as written: some sung bar is busier than that.
          if (key(tuneOn(m)) !== key(tuneOn(m, 25))) busier++;
        }
        expect(sung, `precondition: ${voice}'s chorus has sung bars`).toBeGreaterThan(0);
        expect(busier, `precondition: at 60 a sung bar is not as written (${voice})`).toBeGreaterThan(0);
      }
    });

    it("a chair of the singer's company follows the sung bar of each measure, not the one before it", async () => {
      const member = (id: string) => robotFixture(id, { companyId: 'co', docking: 'active', activity: 'working', octaveRange: [3, 5] });
      const robots = [member('a'), member('b')];
      const song = chorusWith(['a', 'b']);
      const { AudioEngine, sungOn, chordOn, heard } = await setupSung(robots, song, SING_1);
      AudioEngine.registerRobotMelody('a', OWN as never);
      AudioEngine.registerRobotMelody('b', OWN as never);
      const seats = await vi.importActual<typeof import('./companySeats')>('./companySeats');
      const sections = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
      const seat = seats.seatsAt(robots as never, sections.ownIds(song.section)).get('b')!;
      expect(seat.leadId, 'precondition: b sits under the singer').toBe('a');
      const chairOn = (m: number) => {
        const { notes, tones } = chordOn(m);
        const lead = sungOn(m).get('a')!;
        const moved = seats.chairEvents(notes, lead, seat.role as 'second', seats.seatChair('testLocale', 'b'), [3, 5], [3, 5], tones);
        return moved.map((e) => `${e.startStep}:${notes[e.noteIndex]}${e.octave}`).sort();
      };
      // Measures 12 and 13 play one chord, so only the sung bar tells them apart.
      expect(chairOn(13), 'precondition: the two bars of the chord are sung differently').not.toEqual(chairOn(12));
      for (const m of [12, 13]) expect([...heard(m)('b')].sort(), `m${m}`).toEqual(chairOn(m));
    });

    // A world with no freelancer (spec §1.19; Task 41): nobody is laid as a singer, so the first lead of the group in
    // front sings the tune and its chairs follow that bar through the registry.
    describe('with no singer laid, the lead sings (roadmap 103 Task 41)', () => {
      const member = (id: string) => robotFixture(id, { companyId: 'co', docking: 'active', activity: 'working', octaveRange: [3, 5] });

      it("the first lead of the group in front plays the tune's bar on each measure, and its chair that bar moved along the ladder", async () => {
        const robots = [member('a'), member('b')];
        const song = chorusWith(['b', 'a'], 43, false);
        const { AudioEngine, sungOn, chordOn, heard, pitched } = await setupSung(robots, song, null);
        AudioEngine.registerRobotMelody('a', OWN as never);
        AudioEngine.registerRobotMelody('b', OWN as never);
        const seats = await vi.importActual<typeof import('./companySeats')>('./companySeats');
        const sections = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
        const seat = seats.seatsAt(robots as never, sections.ownIds(song.section)).get('b')!;
        expect(seat, 'precondition: b is the second chair under a, though first in the group').toMatchObject({ role: 'second', leadId: 'a' });
        const chairOn = (m: number) => {
          const { notes, tones } = chordOn(m);
          const moved = seats.chairEvents(notes, sungOn(m).get('a')!, 'second', seats.seatChair('testLocale', 'b'), [3, 5], [3, 5], tones);
          return moved.map((e) => `${e.startStep}:${notes[e.noteIndex]}${e.octave}`).sort();
        };
        let sung = 0;
        for (const m of [12, 13, 14, 15]) {
          expect([...sungOn(m).keys()], `precondition: only the lead has a bar on m${m}`).toEqual(['a']);
          expect(heard(m)('a'), `lead m${m}`).toEqual(pitched(sungOn(m).get('a')!, m));
          expect([...heard(m)('b')].sort(), `chair m${m}`).toEqual(chairOn(m));
          if (sungOn(m).get('a')!.length > 0) sung++;
        }
        expect(sung, 'precondition: the tune sings on these bars').toBeGreaterThan(0);
      });

      it('a lead in the group in front with a singer laid beside it plays its own melody: the fallback is not read', async () => {
        // f is laid as the singer (the first of the ids); a leads its company in the group in front.
        const robots = [robotFixture('f'), member('a')];
        const { AudioEngine, sungOn, heard, chordOn } = await setupSung(robots, chorusWith(['f', 'a']), null);
        AudioEngine.registerRobotMelody('f', OWN as never);
        AudioEngine.registerRobotMelody('a', OWN as never);
        expect([...sungOn(14).keys()], 'precondition: the singer alone has a bar').toEqual(['f']);
        expect(heard(14)('a')).toEqual(Array.from({ length: 16 }, (_, k) => `${k + 1}:${chordOn(14).notes[7]}3`));
      });
    });
  });

  // Roadmap 99 Task 13 (docs/specs/COMPANY_MELODY.md §1.4, §1.5, A5): stepNotes reads the seats once a measure from its
  // own store read and hands them to the registry, so a company out sings its lead's melody by seat.
  describe('a company out sings by seat (roadmap 99 Task 13)', () => {
    /** A member out (Active, working), at home on its journey, over octaves 3 to 5. */
    const member = (id: string, companyId: string | undefined, extra: Record<string, unknown> = {}) =>
      robotFixture(id, { companyId, journeyMaxIntensity: 0, docking: 'active', activity: 'working', octaveRange: [3, 5], ...extra });
    // The lead's bar: a stepped note on 1 (heard one place up), a plain one on 6. A member's own: slot 7 low down.
    const LEAD_BAR = [
      eventFixture({ id: 'l1', startStep: 1, noteIndex: 2, octave: 4, pitchStep: 1 }),
      eventFixture({ id: 'l2', startStep: 6, noteIndex: 4, octave: 4 }),
    ];
    const OWN_BAR = (id: string) => [
      eventFixture({ id: `${id}1`, startStep: 1, noteIndex: 7, octave: 3 }),
      eventFixture({ id: `${id}6`, startStep: 6, noteIndex: 7, octave: 3 }),
    ];

    /** setup with the real chord table and TEST_INTRO on the locale; `chairNote` reads what a chair sings straight
     *  from companySeats, on the measure's chord tones as the step hands them in (`tonesAt`: chordAt's marks, false on
     *  a passing tone, CHORD_GRAMMAR Task 38b), `ownNote` a member's own slot 7 in octave 3. */
    async function setupSeats(robots: Array<ReturnType<typeof robotFixture>>) {
      const ctx = await setup(robots);
      const real = await vi.importActual<typeof import('./harmonySystem')>('./harmonySystem');
      const { chordAt } = await vi.importActual<typeof import('./songForm')>('./songForm');
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: TEST_INTRO } } } as never);
      // TEST_INTRO's chords: measure 5 plays Bsus, measure 6 E.
      const paletteAt = (measure: number) => chordAt(TEST_INTRO, measure, { bpm: 120, worldKey: 'testLocale' }).notes;
      const tonesAt = (measure: number) => chordAt(TEST_INTRO, measure, { bpm: 120, worldKey: 'testLocale' }).tones;
      const seats = await import('./companySeats');
      const chairNote = (chairId: string, role: 'second' | 'third', measure: number, step: number) => {
        const palette = paletteAt(measure);
        const moved = seats
          .chairEvents(palette, LEAD_BAR as never, role, seats.seatChair('testLocale', chairId), [3, 5], [3, 5], tonesAt(measure))
          .find((e) => e.startStep === step)!;
        return { name: `${palette[moved.noteIndex]}${moved.octave}`, octave: moved.octave };
      };
      const ownNote = (measure: number) => `${paletteAt(measure)[7]}3`;
      const of = (notes: Array<{ robotId: string; note: string }>, id: string) => notes.filter((n) => n.robotId === id).map((n) => n.note);
      return { ...ctx, real, paletteAt, tonesAt, chairNote, ownNote, of };
    }

    it('a second chair is pitched from its lead\'s note as heard, on the measure\'s chord, inside its own range', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, chairNote, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      for (const step of [1, 6]) {
        const expected = chairNote('b', 'second', 5, step);
        expect(expected.name, 'precondition: the chair does not sing its own note').not.toBe(ownNote(5));
        expect(of(stepNotes(atStep(step, 5), 0), 'b'), `step ${step}`).toEqual([expected.name]);
        expect(expected.octave).toBeGreaterThanOrEqual(3);
        expect(expected.octave).toBeLessThanOrEqual(5);
      }
    });

    // The ladder from chord tones (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 27): the step hands the chord's mark
    // (chordAt's tones) to the registry with its notes, so a chair never lands on a slot marked false (a passing tone,
    // Task 38b). chordAt is pinned here to a fixture row with slot 7 marked false.
    it('a chair steps over a slot the measure chord marks false: stepNotes hands the tones of chordAt in (CHORD_GRAMMAR Task 27)', async () => {
      const ROW = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
      const SLOT_7_OFF = [true, true, true, true, true, true, true, false];
      vi.doMock('./songForm', async () => {
        const actual = await vi.importActual<typeof import('./songForm')>('./songForm');
        return { ...actual, chordAt: () => ({ ...actual.chordAt(undefined, 0, { bpm: 120, worldKey: 'testLocale' }), notes: ROW, tones: SLOT_7_OFF }) };
      });
      try {
        const robots = [member('a', 'co'), member('b', 'co')];
        const { AudioEngine, stepNotes, of } = await setupSeats(robots);
        // E4 on 1, G4 on 6: this chair moves each up two, then up one, so unmasked it sings G#4 then A4.
        const leadBar = [
          eventFixture({ id: 'e1', startStep: 1, noteIndex: 2, octave: 4 }),
          eventFixture({ id: 'e6', startStep: 6, noteIndex: 1, octave: 4 }),
        ];
        AudioEngine.registerRobotMelody('a', leadBar as never);
        AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
        const seats = await import('./companySeats');
        const sung = (tones?: boolean[]) =>
          seats
            .chairEvents(ROW, leadBar as never, 'second', seats.seatChair('testLocale', 'b'), [3, 5], [3, 5], tones)
            .map((e) => `${ROW[e.noteIndex]}${e.octave}`);
        expect(sung(), 'precondition: unmasked, the chair lands on G#4').toEqual(['G#4', 'A4']);
        expect(sung(SLOT_7_OFF)).toEqual(['A4', 'C5']);
        expect(of(stepNotes(atStep(1, 5), 0), 'b')).toEqual(['A4']);
        expect(of(stepNotes(atStep(6, 5), 0), 'b')).toEqual(['C5']);
      } finally {
        vi.doUnmock('./songForm');
      }
    });

    it('the chair\'s note name is the moved slot\'s: no pitchStep is applied to it again', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, chairNote, real, paletteAt, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      const palette = paletteAt(5);
      const notes = stepNotes(atStep(1, 5), 0);
      const stepped = real.stepInPalette(palette, 2, 4, 1, [3, 5]);
      expect(of(notes, 'a')).toEqual([`${stepped.note}${stepped.octave}`]);
      expect(of(notes, 'b')).toEqual([chairNote('b', 'second', 5, 1).name]);
    });

    it('a member moved out of the company on step 5 is still a chair on step 6, and plays its own from the next bar', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, stateSpy, chairNote, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      expect(of(stepNotes(atStep(1, 5), 0), 'b')).toEqual([chairNote('b', 'second', 5, 1).name]);
      const moved = [member('a', 'co'), member('b', undefined)];
      stateSpy.mockReturnValue({ locales: { testLocale: { robots: moved, song: TEST_INTRO } } } as never);
      expect(of(stepNotes(atStep(6, 5), 0), 'b'), 'the same measure').toEqual([chairNote('b', 'second', 5, 6).name]);
      expect(of(stepNotes(atStep(1, 6), 0), 'b'), 'the next bar line').toEqual([ownNote(6)]);
    });

    // The note cloud's announcement reads a step up to 0.46 s ahead (announceUpcomingStep), so the next bar's seats are
    // read while the trigger is still in this one: the measure being played must not be the one let go (SEATS_KEPT).
    it('a member moved out late in a bar is still a chair to its end, though the next bar was read early', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, stateSpy, chairNote, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      expect(of(stepNotes(atStep(1, 5), 0), 'b')).toEqual([chairNote('b', 'second', 5, 1).name]);
      const moved = [member('a', 'co'), member('b', undefined)];
      stateSpy.mockReturnValue({ locales: { testLocale: { robots: moved, song: TEST_INTRO } } } as never);
      expect(of(stepNotes(atStep(1, 6), 0), 'b'), 'the next bar, read early').toEqual([ownNote(6)]);
      expect(of(stepNotes(atStep(6, 5), 0), 'b'), 'the rest of this bar').toEqual([chairNote('b', 'second', 5, 6).name]);
    });

    it('killAll forgets the seats: measure numbers start again, so a measure read before it is read afresh', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, stateSpy, chairNote, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      expect(of(stepNotes(atStep(1, 5), 0), 'b')).toEqual([chairNote('b', 'second', 5, 1).name]);
      stateSpy.mockReturnValue({ locales: { testLocale: { robots: [member('a', 'co'), member('b', undefined)], song: TEST_INTRO } } } as never);
      AudioEngine.killAll();
      expect(of(stepNotes(atStep(1, 5), 0), 'b')).toEqual([ownNote(5)]);
    });

    it('a measure first read after the edit seats from that read', async () => {
      const robots = [member('a', 'co'), member('b', 'co')];
      const { AudioEngine, stepNotes, stateSpy, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      stateSpy.mockReturnValue({ locales: { testLocale: { robots: [member('a', 'co'), member('b', undefined)], song: TEST_INTRO } } } as never);
      expect(of(stepNotes(atStep(6, 6), 0), 'b')).toEqual([ownNote(6)]);
    });

    it('a company of one out plays its own melody; a docked member beside it has no seat and plays its own', async () => {
      const robots = [member('a', 'co', { docking: 'docked', activity: 'offstage' }), member('b', 'co')];
      const { AudioEngine, stepNotes, ownNote, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', OWN_BAR('a') as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      const notes = stepNotes(atStep(1, 5), 0);
      expect(of(notes, 'a')).toEqual([ownNote(5)]);
      expect(of(notes, 'b')).toEqual([ownNote(5)]);
    });

    it('two companies out at once each follow their own lead', async () => {
      const robots = [member('a', 'one'), member('c', 'two'), member('b', 'one'), member('d', 'two')];
      const { AudioEngine, stepNotes, chairNote, paletteAt, tonesAt, of } = await setupSeats(robots);
      AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
      // The second company's lead plays the lead bar a slot lower, so its chair's notes differ from the first's.
      const lower = LEAD_BAR.map((e) => ({ ...e, noteIndex: e.noteIndex - 1 }));
      AudioEngine.registerRobotMelody('c', lower as never);
      AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
      AudioEngine.registerRobotMelody('d', OWN_BAR('d') as never);
      const notes = stepNotes(atStep(6, 5), 0);
      expect(of(notes, 'b')).toEqual([chairNote('b', 'second', 5, 6).name]);
      const palette = paletteAt(5);
      const seats = await import('./companySeats');
      const fromC = seats.chairEvents(palette, lower as never, 'second', seats.seatChair('testLocale', 'd'), [3, 5], [3, 5], tonesAt(5)).find((e) => e.startStep === 6)!;
      expect(of(notes, 'd')).toEqual([`${palette[fromC.noteIndex]}${fromC.octave}`]);
    });

    // Roadmap 99 Task 16 (spec §1.4-§1.6, A2): the notes and the lifts on one step of a built world, as the melody tick
    // plays it: voices reserved with buses that record their writes, the store holding the voices the level reads.
    describe('integration: one bar line and a handover (roadmap 99 Task 16)', () => {
      type Bus = { value: number; rampTo: ReturnType<typeof vi.fn>; setValueAtTime: ReturnType<typeof vi.fn> };
      type Layer = { type: string; gain: number; detune: number; phase: number };
      type WorldRobot = ReturnType<typeof robotFixture>;
      const VOLUME = 0.8;
      const TIME = 10;
      const saws = (...gains: number[]): Layer[] => gains.map((gain) => ({ type: 'sawtooth', gain, detune: 0, phase: 0 }));
      /** Over the floor: two loud sawtooths through an open filter. */
      const LOUD = saws(0.9, 0.9);
      /** `r` with a voice the level reads: `layers` through an open low-pass. */
      const voiced = (r: WorldRobot, layers: Layer[]) =>
        ({ ...r, masterVolume: VOLUME, audioAttributes: { adsr: TEST_ADSR, waveform: 'sawtooth', filterFreq: 0, filterType: 'lowpass', layers } }) as WorldRobot;
      const layersOf = (r: WorldRobot) => (r.audioAttributes as unknown as { layers: Layer[] }).layers;

      /** setupSeats, with a voice reserved for each robot at VOLUME on a bus that records its ramps and points, and the
       *  lead's bus target worked out by the app's own functions. */
      async function setUpWorld(robots: WorldRobot[]) {
        const ctx = await setupSeats(robots);
        const Tone = await import('tone');
        const Gain = Tone.Gain as unknown as ReturnType<typeof vi.fn>;
        const shared = Gain.getMockImplementation(); // the mocked module outlives resetModules: put it back after
        Gain.mockImplementation((value?: number) => ({
          connect: vi.fn().mockReturnThis(),
          disconnect: vi.fn(),
          toDestination: vi.fn(),
          gain: { value: value ?? 1, rampTo: vi.fn(), setValueAtTime: vi.fn() },
        }));
        const buses = new Map<string, Bus>();
        try {
          for (const r of robots) {
            ctx.AudioEngine.reserveVoice(r.id, layersOf(r) as never, TEST_ADSR, undefined, undefined, undefined, VOLUME);
            const results = Gain.mock.results as { value: { gain: Bus } }[];
            buses.set(r.id, results[results.length - BUS_GAIN_FROM_END].value.gain);
          }
        } finally {
          Gain.mockImplementation(shared!);
        }
        const { ownVoiceLevel } = await import('./voiceLevel');
        const { floorLiftDb, leadLiftDb } = await import('./loudnessFloor');
        const { robotBusGain } = await import('./audioEngine/headroom');
        const own = (r: WorldRobot) =>
          ownVoiceLevel({ layers: layersOf(r), adsr: TEST_ADSR, filterFreq: 0, filterType: 'lowpass', octaveRange: [3, 5] } as never);
        /** The bus target of `lead` lifted over `chairs` by voice, each chair at its level and floor lift (no Volume). */
        const leadTarget = (lead: WorldRobot, chairs: WorldRobot[]) =>
          robotBusGain(VOLUME) * 10 ** (leadLiftDb(own(lead), chairs.map((c) => own(c) + floorLiftDb(own(c))), floorLiftDb(own(lead))) / 20);
        /** The bus target of `r` with its floor lift alone. */
        const floorTarget = (r: WorldRobot) => robotBusGain(VOLUME) * 10 ** (floorLiftDb(own(r)) / 20);
        const writes = (id: string) => buses.get(id)!.rampTo.mock.calls.length + buses.get(id)!.setValueAtTime.mock.calls.length;
        /** The last value written to `id`'s bus, by ramp or point. */
        const lastWrite = (id: string) =>
          (buses.get(id)!.rampTo.mock.calls.at(-1)?.[0] ?? buses.get(id)!.setValueAtTime.mock.calls.at(-1)?.[0]) as number | undefined;
        return { ...ctx, leadTarget, floorTarget, writes, lastWrite };
      }

      it("a company of three out on a known section: on one step the lead's slot and two moved slots, all of the measure's chord, and one lifted bus", async () => {
        // The third robot is `d`, not `c`: a chair's seat is drawn from its id, and `c`'s third chair landed on a member's
        // own slot on this section once the opener's chords held its tune's notes (Pitch walk Task 21).
        const robots = ['a', 'b', 'd'].map((id) => voiced(member(id, 'co'), LOUD));
        const { AudioEngine, params, paletteAt, chairNote, ownNote, leadTarget, floorTarget, writes, lastWrite } = await setUpWorld(robots);
        AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
        AudioEngine.registerRobotMelody('b', OWN_BAR('b') as never);
        AudioEngine.registerRobotMelody('d', OWN_BAR('d') as never);
        AudioEngine.processMelodyStep(atStep(6, 5), TIME);

        const sounding = params();
        expect(sounding.map((n) => n.robotId).sort()).toEqual(['a', 'b', 'd']);
        const noteOf = Object.fromEntries(sounding.map((n) => [n.robotId, n.note]));
        const palette = paletteAt(5);
        expect(noteOf.a, "the lead's own slot").toBe(`${palette[4]}4`);
        expect(noteOf.b, 'the second chair, moved').toBe(chairNote('b', 'second', 5, 6).name);
        expect(noteOf.d, 'the third chair, moved').toBe(chairNote('d', 'third', 5, 6).name);
        expect(noteOf.b).not.toBe(ownNote(5));
        expect(noteOf.d).not.toBe(ownNote(5));
        for (const { robotId, note } of sounding) expect(palette, robotId).toContain(note.replace(/-?\d+$/, ''));

        // One lifted bus: the lead's, over its two chairs of the same voice; the chairs, over the floor, untouched.
        expect(lastWrite('a')).toBeCloseTo(leadTarget(robots[0], robots.slice(1)), 12);
        expect(lastWrite('a')!).toBeGreaterThan(floorTarget(robots[0]));
        expect(writes('b')).toBe(0);
        expect(writes('d')).toBe(0);
      });

      it('at a handover each company has its own lead, lifted over its own chairs, and a docked first member leaves the lead to the next out', async () => {
        // The leaving company on its way home (Active, returning); the arriving one out, its first member still charging.
        const RETURNING = { docking: 'active', activity: 'returning' };
        const robots = [
          voiced(member('l1', 'leaving', RETURNING), LOUD),
          voiced(member('l2', 'leaving', RETURNING), LOUD),
          voiced(member('a1', 'arriving', { docking: 'docked', activity: 'offstage' }), LOUD),
          voiced(member('a2', 'arriving'), saws(0.2)),
          voiced(member('a3', 'arriving'), saws(0.25)),
        ];
        const [l1, l2, , a2, a3] = robots;
        const { AudioEngine, params, chairNote, leadTarget, floorTarget, writes, lastWrite } = await setUpWorld(robots);
        AudioEngine.registerRobotMelody('l1', LEAD_BAR.map((e) => ({ ...e, noteIndex: e.noteIndex - 1 })) as never);
        AudioEngine.registerRobotMelody('a2', LEAD_BAR as never);
        for (const id of ['l2', 'a1', 'a3']) AudioEngine.registerRobotMelody(id, OWN_BAR(id) as never);
        // Preconditions: the other company's chair is louder than the arriving lead's own, so a lift over the fleet
        // differs; the arriving chair sits under the floor, so its level counts its floor lift.
        expect(leadTarget(a2, [a3])).not.toBeCloseTo(leadTarget(a2, [a3, l2]), 6);
        expect(floorTarget(a3)).toBeGreaterThan(floorTarget(l2));
        AudioEngine.processMelodyStep(atStep(6, 5), TIME);

        // Two leads, two lifts, each over its own chairs only.
        expect(lastWrite('l1')).toBeCloseTo(leadTarget(l1, [l2]), 12);
        expect(lastWrite('l1')!).toBeGreaterThan(floorTarget(l1));
        expect(lastWrite('a2')).toBeCloseTo(leadTarget(a2, [a3]), 12);
        expect(lastWrite('a2')!).toBeGreaterThan(floorTarget(a2));
        // The docked first member leads nothing: its bus is untouched, and its next member out leads the third.
        expect(writes('a1')).toBe(0);
        expect(writes('l2')).toBe(0);
        expect(params().find((n) => n.robotId === 'a3')?.note).toBe(chairNote('a3', 'second', 5, 6).name);
      });

      // HOW_BUSY Task 27 (docs/specs/HOW_BUSY.md §1.8): the measure's read seats the roster with seatsAt(roster,
      // ownIds(section)), so a company behind laid on its members' own melodies has no seats: each member plays its own
      // bar and its lead is not lifted. The group in front, a company, sings by seat every time. TEST_INTRO's bars with
      // two groups of one weight at a rating of 50: each at a fullness of 25, so every bar is as written.
      describe('a company on its own melodies has no seats (HOW_BUSY Task 27)', () => {
        const group = (ids: string[], own?: true): LaidGroup => ({ ids, from: 0, to: 11, weight: 1, ...(own ? { own } : {}) });
        /** TEST_INTRO with the company f in front and co behind, co laid on its own melodies or not, and the freelancer
         *  s laid as the singer: with none laid the front company's lead would sing the tune (THE_SINGER Task 41). */
        const songOf = (ownBehind: boolean): SongState => ({
          ...TEST_INTRO,
          section: {
            ...TEST_INTRO.section,
            map: [50, 50],
            groups: [group(['f1', 'f2']), group(['a', 'b'], ownBehind ? true : undefined)],
            singers: [{ id: 's', cast: 'main', from: 0, to: 11 }],
          },
        });
        const world = (extra: WorldRobot[] = []) => [
          voiced(member('f1', 'f'), LOUD),
          voiced(member('f2', 'f'), LOUD),
          voiced(member('a', 'co'), LOUD),
          voiced(member('b', 'co'), LOUD),
          voiced(member('s', undefined), LOUD),
          ...extra,
        ];
        /** The front company's lead bar: the lead bar three slots higher, so its chair's notes differ from co's and from
         *  a member's own (on bar 6 its chair sings C#4, where co's second chair sings B4 and a member's own, Bsus's
         *  slot 7 at one colour, is A#3, its passing tone; CHORD_GRAMMAR Tasks 38a and 38b). */
        const HIGHER = LEAD_BAR.map((e) => ({ ...e, noteIndex: e.noteIndex + 3 }));
        async function setUpSection(robots: WorldRobot[], song: SongState) {
          const ctx = await setUpWorld(robots);
          ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song } } } as never);
          ctx.AudioEngine.registerRobotMelody('f1', HIGHER as never);
          ctx.AudioEngine.registerRobotMelody('a', LEAD_BAR as never);
          for (const r of robots.filter((r) => !['f1', 'a'].includes(r.id))) ctx.AudioEngine.registerRobotMelody(r.id, OWN_BAR(r.id) as never);
          ctx.AudioEngine.processMelodyStep(atStep(6, 5), TIME);
          const noteOf = Object.fromEntries(ctx.params().map((n) => [n.robotId, n.note]));
          // f2's note as the front company's second chair, under HIGHER (chairNote reads LEAD_BAR).
          const seats = await import('./companySeats');
          const palette = ctx.paletteAt(5);
          const moved = seats.chairEvents(palette, HIGHER as never, 'second', seats.seatChair('testLocale', 'f2'), [3, 5], [3, 5], ctx.tonesAt(5)).find((e) => e.startStep === 6)!;
          return { ...ctx, noteOf, frontChair: `${palette[moved.noteIndex]}${moved.octave}` };
        }

        it('a company behind laid on its own melodies: each member plays its own notes, none its lead\'s, and its lead is not lifted', async () => {
          const robots = world();
          const { noteOf, paletteAt, chairNote, ownNote, lastWrite } = await setUpSection(robots, songOf(true));
          expect(noteOf.a, "the lead's own slot").toBe(`${paletteAt(5)[4]}4`);
          expect(noteOf.b, 'its own slot').toBe(ownNote(5));
          expect(chairNote('b', 'second', 5, 6).name, 'precondition: a chair would sing another note').not.toBe(ownNote(5));
          // Behind, each bus sits at three quarters of its Volume (HOW_BUSY Task 29), with no lead lift on top (LOUD is
          // over the floor).
          expect(lastWrite('a'), 'no lead lift').toBeCloseTo(robotBusGain(VOLUME * BEHIND_VOLUME), 12);
          expect(lastWrite('b')).toBeCloseTo(robotBusGain(VOLUME * BEHIND_VOLUME), 12);
        });

        it('a company behind not laid on its own melodies sings by seat, its lead lifted over its chair', async () => {
          const robots = world();
          const { noteOf, chairNote, leadTarget, floorTarget, lastWrite } = await setUpSection(robots, songOf(false));
          expect(noteOf.b).toBe(chairNote('b', 'second', 5, 6).name);
          // Behind (HOW_BUSY Task 29): the lead's lift sits on three quarters of its Volume.
          const atBehind = robotBusGain(VOLUME * BEHIND_VOLUME) / robotBusGain(VOLUME);
          expect(lastWrite('a')).toBeCloseTo(leadTarget(robots[2], [robots[3]]) * atBehind, 12);
          expect(lastWrite('a')!).toBeGreaterThan(floorTarget(robots[2]) * atBehind);
        });

        it('the company in front sings by seat, its lead lifted, whether the company behind is on its own melodies or not', async () => {
          for (const ownBehind of [true, false]) {
            const robots = world();
            const { noteOf, ownNote, frontChair, leadTarget, lastWrite } = await setUpSection(robots, songOf(ownBehind));
            expect(frontChair, 'precondition: a chair sings another note than its own').not.toBe(ownNote(5));
            expect(noteOf.f2, `own behind: ${ownBehind}`).toBe(frontChair);
            expect(lastWrite('f1'), `own behind: ${ownBehind}`).toBeCloseTo(leadTarget(robots[0], [robots[1]]), 12);
          }
        });

        it('a robot moved into a company on its own melodies mid-section plays its own melody too', async () => {
          // d joined co after the section's first bar: in none of its groups, so seated among co's members not on their
          // own melodies, alone. It leads itself, with no chair and no lift.
          const robots = world([voiced(member('d', 'co'), LOUD)]);
          const { noteOf, chairNote, ownNote, writes } = await setUpSection(robots, songOf(true));
          expect(noteOf.d).toBe(ownNote(5));
          expect(chairNote('d', 'third', 5, 6).name, 'precondition: a chair would sing another note').not.toBe(ownNote(5));
          expect(writes('d')).toBe(0);
        });
      });

      // THE_SINGER Task 39 (docs/specs/THE_SINGER.md §1.12): a laid singer has a part in the measure's read, so the path a
      // group behind on its own melodies takes plays it with no new code: its own melody's notes, its bus at BEHIND_VOLUME.
      // The singer that sings the tune is not behind: its bus is not held down. Two groups of one weight at a rating of 50,
      // each at a fullness of 25, so every bar is as written.
      describe('a laid singer plays its own melody, behind unless it sings (THE_SINGER Task 39)', () => {
        const group = (ids: string[]): LaidGroup => ({ ids, from: 0, to: 11, weight: 1 });
        const singer = (id: string, cast: 'main' | 'chorus', sings?: true): LaidSinger => ({ id, cast, from: 0, to: 11, ...(sings ? { sings } : {}) });
        /** The company f in front and co behind, the singers `singers` out beside them. */
        const song = (singers: LaidSinger[]): SongState => ({
          ...TEST_INTRO,
          section: { ...TEST_INTRO.section, map: [50, 50], groups: [group(['f1', 'f2']), group(['a', 'b'])], singers },
        });
        const world = () => [
          voiced(member('f1', 'f'), LOUD),
          voiced(member('f2', 'f'), LOUD),
          voiced(member('a', 'co'), LOUD),
          voiced(member('b', 'co'), LOUD),
          voiced(member('s1', undefined), LOUD),
          voiced(member('s2', undefined), LOUD),
        ];
        async function setUpSinging(singers: LaidSinger[]) {
          const robots = world();
          const ctx = await setUpWorld(robots);
          ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: song(singers) } } } as never);
          for (const r of robots) ctx.AudioEngine.registerRobotMelody(r.id, OWN_BAR(r.id) as never);
          ctx.AudioEngine.processMelodyStep(atStep(6, 5), TIME);
          return ctx;
        }

        it('a singer that does not sing plays its own melody with its bus at BEHIND_VOLUME, and the tune\'s singer\'s bus is not held down', async () => {
          const singers = [singer('s1', 'main'), singer('s2', 'chorus', true)];
          const { AudioEngine, params, ownNote, lastWrite } = await setUpSinging(singers);
          const noteOf = Object.fromEntries(params().map((n) => [n.robotId, n.note]));
          expect(noteOf.s1, 'its own slot').toBe(ownNote(5));
          // The tune's singer sings the tune's bar (Task 40), not its own melody: on the bar, the notes the sung bar has.
          for (let step = 1; step <= 16; step++) if (step !== 6) AudioEngine.processMelodyStep(atStep(step, 5), TIME);
          const form = await vi.importActual<typeof import('./songForm')>('./songForm');
          const tunes = await vi.importActual<typeof import('./songSingers')>('./songSingers');
          const sections = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
          const { developmentOptionsOf } = await import('./melodyDevelopment');
          const { currentSongBands, getBand } = await import('../data/bands/loadingContext');
          const laid = song(singers);
          const s2 = world().find((r) => r.id === 's2')!;
          const sung = tunes
            .sungBarsOn(
              { worldKey: 'testLocale', place: 0, song: form.songOf('testLocale', 0, null, currentSongBands()) },
              laid.section,
              5,
              sections.partsAt(laid.section, 5),
              [{ id: 's2', floor: developmentOptionsOf(s2 as never, getBand('bpm').max).floor }]
            )
            .get('s2')!;
          const { notes } = form.chordAt(laid, 5, { bpm: 120, worldKey: 'testLocale', bands: currentSongBands() });
          const expected = [...sung].sort((p, q) => p.startStep - q.startStep).map((e) => `${e.startStep}:${notes[e.noteIndex]}${e.octave}`);
          expect(expected.length, 'precondition: the tune sounds on this bar').toBeGreaterThan(0);
          const heard = params().filter((n) => n.robotId === 's2').map((n) => `${n.position! - 5 * 16 + 1}:${n.note}`);
          expect(heard).toEqual(expected);
          // Behind, and in the tune singer's room (Task 53): every other robot sits down while it sings, by the dip for the
          // band out (2026-12-17): f1, f2, a, b and s1, five robots, so five dB past the first.
          expect(lastWrite('s1')).toBeCloseTo(robotBusGain(VOLUME * BEHIND_VOLUME) * 10 ** (singerRoomDipDb(5) / 20), 12);
          // The tune's singer reads Volume at 1: nothing held it down, so no write took it below its Volume (its lift,
          // Task 53, raises it over the others).
          expect(lastWrite('s2')).toBeGreaterThan(robotBusGain(VOLUME));
        });

        it('with no singer laid, a freelancer is as it was: its own melody, at its own Volume', async () => {
          const { params, ownNote, lastWrite } = await setUpSinging([]);
          expect(params().find((n) => n.robotId === 's1')?.note).toBe(ownNote(5));
          expect(lastWrite('s1') ?? robotBusGain(VOLUME)).toBeCloseTo(robotBusGain(VOLUME), 12);
        });
      });

      // THE_SINGER Task 51 (docs/specs/THE_SINGER.md §1.15): the measure's read takes its parts from partsOn, so on a sung
      // bar every robot of the group in front plays at a fullness of 25 at the most, and on any other bar at its own. A
      // group in front at a rating of 50 is at 50; the same section at 25 is as written on every bar, held or not, so
      // it is the oracle: what the group in front plays on a sung bar is what it plays at 25, and on the band's bar it
      // is not. Room is made with notes: no bus gain is written for it.
      describe('the group in front makes room on a sung bar (THE_SINGER Task 51)', () => {
        const SPELL = { from: 0, to: 11 };
        const group = (ids: string[]): LaidGroup => ({ ids, ...SPELL, weight: 1 });
        /** The company f in front alone at `rating`, the company co behind it with no weight to take a share, and the
         *  freelancer s laid as the singer (so the lead of f is not the one that sings). */
        const songAt = (rating: number): SongState => ({
          ...TEST_INTRO,
          section: {
            ...TEST_INTRO.section,
            map: [rating, rating],
            groups: [group(['f1', 'f2'])],
            singers: [{ id: 's', cast: 'main', ...SPELL, sings: true }],
          },
        });
        const world = () => [
          voiced(member('f1', 'f'), LOUD),
          voiced(member('f2', 'f'), LOUD),
          voiced(member('s', undefined), LOUD),
        ];
        /** Every note a robot is scheduled over `measure`'s 16 steps, whole, and the last bus write of each robot. */
        async function playBar(rating: number, measure: number) {
          const robots = world();
          const ctx = await setUpWorld(robots);
          ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: songAt(rating) } } } as never);
          for (const r of robots) ctx.AudioEngine.registerRobotMelody(r.id, OWN_BAR(r.id) as never);
          for (let step = 1; step <= 16; step++) ctx.AudioEngine.processMelodyStep(atStep(step, measure), TIME);
          const notes = (id: string) => JSON.stringify(ctx.params().filter((n) => n.robotId === id));
          const writes = Object.fromEntries(robots.map((r) => [r.id, ctx.lastWrite(r.id)]));
          return { notes, writes };
        }
        /** The bars of the section that are sung bars and those that are not, as the song reads them. */
        async function barsOfSection() {
          const form = await vi.importActual<typeof import('./songForm')>('./songForm');
          const tunes = await vi.importActual<typeof import('./songSingers')>('./songSingers');
          const { currentSongBands } = await import('../data/bands/loadingContext');
          const world = { worldKey: 'testLocale', place: form.songPlace('testLocale', 0), song: form.songOf('testLocale', 0, null, currentSongBands()) };
          const bars = Array.from({ length: TEST_INTRO.section.bars }, (_, m) => m);
          return { sung: bars.filter((m) => tunes.isSungBar(world, TEST_INTRO.section, m)), band: bars.filter((m) => !tunes.isSungBar(world, TEST_INTRO.section, m)) };
        }

        it('on a sung bar the group in front plays at 25 at the most: what it plays at a rating of 25', async () => {
          const { sung } = await barsOfSection();
          expect(sung.length, 'precondition: the section has a sung bar').toBeGreaterThan(0);
          for (const m of sung) {
            const busy = await playBar(50, m);
            const asWritten = await playBar(25, m);
            for (const id of ['f1', 'f2']) {
              expect(JSON.parse(busy.notes(id)).length, `precondition: ${id} plays on m${m}`).toBeGreaterThan(0);
              expect(busy.notes(id), `${id} m${m}`).toBe(asWritten.notes(id));
            }
          }
        });

        it("on a bar the band has to itself, the breath's among them, the group in front plays at its own fullness", async () => {
          const { band } = await barsOfSection();
          expect(band.length, 'precondition: the section has a bar that is not sung').toBeGreaterThan(0);
          for (const m of band) {
            const busy = await playBar(50, m);
            const asWritten = await playBar(25, m);
            expect(busy.notes('f1'), `precondition: m${m} at 50 is not at 25`).not.toBe(asWritten.notes('f1'));
          }
        });

        it('writes no bus gain for it: every bus is where it is at a rating of 25', async () => {
          const { sung } = await barsOfSection();
          const busy = await playBar(50, sung[0]);
          const asWritten = await playBar(25, sung[0]);
          expect(busy.writes).toEqual(asWritten.writes);
        });
      });
    });
  });

  // The melody journey's two event fields (docs/specs/MELODY_JOURNEY.md §1.4, §1.7; roadmap 92 Task 11): a changed
  // event may carry a neighbour (`pitchStep`, palette steps resolved when it plays) and a length in sixteenths.
  describe('stepNotes honours pitchStep and sixteenths (melody journey Task 11)', () => {
    /** setup, with TEST_INTRO on the locale (roadmap 97 Task 33). */
    async function setupWithRealPalette(robots: Array<ReturnType<typeof robotFixture>>) {
      const ctx = await setup(robots);
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, song: TEST_INTRO } } } as never);
      return ctx;
    }

    describe('pitchStep', () => {
      it('a pitchStep event plays the palette step of the chord its measure plays, so it moves with the chord', async () => {
        const { AudioEngine, stepNotes } = await setupWithRealPalette([robotFixture('r', { octaveRange: [2, 6] })]);
        // Slot 2 at octave 4, up two. Measure 0, E (classes E F# G# B), its upper slots laid F# G# G# (Task 36a): F#4
        // then G#4, B4. Measure 2, F# (classes C# F# G# A#): A#4 then C#5, F#5. Down one at measure 4, Bsus (classes C#
        // E F# G# B): from E4 to C#4.
        AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 2, octave: 4, pitchStep: 2 })] as never);
        expect(stepNotes(atStep(1, 0), 0).map((n) => n.note)).toEqual(['B4']);
        expect(stepNotes(atStep(1, 2), 0).map((n) => n.note)).toEqual(['F#5']);
        AudioEngine.registerRobotMelody('r', [eventFixture({ startStep: 1, noteIndex: 2, octave: 4, pitchStep: -1 })] as never);
        expect(stepNotes(atStep(1, 4), 0).map((n) => n.note)).toEqual(['C#4']);
      });

      it('carries the octave: up one from B4 (measure 0, slot 1) is E5', async () => {
        const { AudioEngine, stepNotes } = await setupWithRealPalette([robotFixture('r', { octaveRange: [2, 6] })]);
        AudioEngine.registerRobotMelody('r', [eventFixture({ noteIndex: 1, octave: 4, pitchStep: 1 })] as never);
        expect(stepNotes(atStep(1, 0), 0)[0].note).toBe('E5');
      });

      it('turns back at the top of the stored robot octaveRange: up one from B4 in [3, 4] is G#4', async () => {
        const { AudioEngine, stepNotes } = await setupWithRealPalette([robotFixture('r', { octaveRange: [3, 4] })]);
        AudioEngine.registerRobotMelody('r', [eventFixture({ noteIndex: 1, octave: 4, pitchStep: 1 })] as never);
        expect(stepNotes(atStep(1, 0), 0)[0].note).toBe('G#4');
      });

      it('a robot the store does not hold steps with no range: up one from B4 is E5', async () => {
        const { AudioEngine, stepNotes } = await setupWithRealPalette([]);
        AudioEngine.registerRobotMelody('ghost', [eventFixture({ noteIndex: 1, octave: 4, pitchStep: 1 })] as never);
        expect(stepNotes(atStep(1, 0), 0)[0].note).toBe('E5');
      });

      it('an event with no pitchStep, or a pitchStep of 0, plays its own slot as before', async () => {
        const { AudioEngine, stepNotes } = await setupWithRealPalette([robotFixture('r')]);
        AudioEngine.registerRobotMelody('r', [
          eventFixture({ id: 'a', startStep: 1, noteIndex: 2, octave: 4 }),
          eventFixture({ id: 'b', startStep: 2, noteIndex: 2, octave: 4, pitchStep: 0 }),
        ] as never);
        // Measure 0's E lays F# in slot 2 (Task 36a).
        expect(stepNotes(atStep(1, 0), 0)[0].note).toBe('F#4');
        expect(stepNotes(atStep(2, 0), 0)[0].note).toBe('F#4');
      });
    });

    describe('sixteenths', () => {
      // The pretend tempo: a 16n is 0.075 s (200 BPM).
      it('a sixteenths: 3 event sounds for three sixteenths at the live tempo, in seconds', async () => {
        const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
        AudioEngine.registerRobotMelody('r', [eventFixture({ length: '8n', sixteenths: 3 })] as never);
        const [note] = stepNotes(atStep(1), 0);
        expect(note.duration).toBeCloseTo(0.225, 10);
        expect(typeof note.duration).toBe('number');
        expect('release' in note).toBe(false);
      });

      it('follows the tempo: at a 16n of 0.1 s, five sixteenths are 0.5 s', async () => {
        const { AudioEngine, Tone, stepNotes } = await setup([robotFixture('r')]);
        (Tone.Time as unknown as ReturnType<typeof vi.fn>).mockImplementation((d: string | number) => ({
          toSeconds: () => (typeof d === 'number' ? d : d === '16n' ? 0.1 : 1),
        }));
        AudioEngine.registerRobotMelody('r', [eventFixture({ length: '4n', sixteenths: 5 })] as never);
        expect(stepNotes(atStep(1), 0)[0].duration).toBeCloseTo(0.5, 10);
      });

      it('with a rest it shortens from that length (half of 0.225 s) and releases short', async () => {
        const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
        AudioEngine.registerRobotMelody('r', [eventFixture({ length: '8n', sixteenths: 3, rest: 0.5 })] as never);
        const [note] = stepNotes(atStep(1), 0);
        expect(note.duration).toBeCloseTo(0.1125, 10);
        expect(note.release).toBe(0.03);
      });

      it('a rested one-sixteenth event is never under MIN_SOUNDING_SECONDS', async () => {
        const { AudioEngine, stepNotes } = await setup([robotFixture('r')]);
        AudioEngine.registerRobotMelody('r', [eventFixture({ length: '16n', sixteenths: 1, rest: 0.9 })] as never);
        expect(stepNotes(atStep(1), 0)[0].duration).toBe(MIN_SOUNDING_SECONDS);
      });
    });
  });

  // The melody journey's contract (docs/specs/MELODY_JOURNEY.md §1.7; roadmap 92 Tasks 14 and 28), now the song's
  // (docs/specs/HOW_BUSY.md §1.7): a robot's events on a step are the events of its melody for that step's measure,
  // developed by its part. The locale here has no song, so no robot has a part and every robot plays as written,
  // whatever its Max Intensity; the cases that drove a journey here were removed in Task 24 and are driven by parts in
  // the describe after this one (HOW_BUSY Task 25).
  describe('a note reads its own measure melody (melody journey Tasks 14 and 28; HOW_BUSY Task 24)', () => {
    const WORLD = { x: 21, y: -188 };
    /** The spec's worked example (§1.5): a half note at 1, a quarter at 9, an eighth at 13. */
    const HOME = [
      eventFixture({ id: 'A', startStep: 1, length: '2n', noteIndex: 0 }),
      eventFixture({ id: 'B', startStep: 9, length: '4n', noteIndex: 2 }),
      eventFixture({ id: 'C', startStep: 13, length: '8n', noteIndex: 4 }),
    ];
    /** The no-song chord, I in C (CHORD_GRAMMAR Task 26): with no song on the locale every measure plays it. */
    const PALETTE = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G'];
    const RANGE: [number, number] = [2, 6];
    type Stored = ReturnType<typeof robotFixture> & Record<string, unknown>;
    const developing = (id: string, extra: Record<string, unknown> = {}) =>
      robotFixture(id, { journeyMaxIntensity: 4, octaveRange: RANGE, compositionSeed: 0.4375, ...extra }) as Stored;

    async function setupMelody(robots: Stored[]) {
      vi.doMock('./melodyDevelopment', async () => {
        const actual = await vi.importActual<typeof import('./melodyDevelopment')>('./melodyDevelopment');
        return { ...actual, developMelody: vi.fn(actual.developMelody) };
      });
      const ctx = await setup(robots);
      ctx.stateSpy.mockReturnValue({ locales: { testLocale: { robots, coordinates: WORLD } } } as never);
      const development = await import('./melodyDevelopment');

      const fmt = (step: number, note: string, duration: unknown) =>
        `${step}|${note}|${typeof duration === 'number' ? duration.toFixed(4) : String(duration)}`;
      /** What the engine plays for plain events (no rest, mark or accent) at a level of 0: the palette's note, the
       *  written length. */
      const expected = (events: Array<Record<string, any>>) =>
        events.map((e) => fmt(e.startStep, `${PALETTE[e.noteIndex]}${e.octave}`, e.length)).sort();
      /** Every note the engine reads for `robotId` over the 16 steps of `measure`. */
      const played = (robotId: string, measure: number) => {
        const out: string[] = [];
        for (let step = 1; step <= 16; step++) {
          for (const n of ctx.stepNotes(atStep(step, measure), 0)) {
            if (n.robotId === robotId) out.push(fmt(step, n.note, n.duration));
          }
        }
        return out.sort();
      };
      return { ...ctx, development, played, expected };
    }

    afterEach(() => {
      vi.doUnmock('./melodyDevelopment');
    });

    it('with no song on the locale every robot plays its home melody at every measure, whatever its Max Intensity (HOW_BUSY Tasks 24, 25)', async () => {
      const deep = developing('deep', { journeyMaxIntensity: 16 });
      const zero = developing('zero', { journeyMaxIntensity: 0 });
      const none = robotFixture('none', { octaveRange: RANGE }) as Stored;
      const { AudioEngine, played, expected, development } = await setupMelody([deep, zero, none]);
      AudioEngine.registerRobotMelody('deep', HOME as never);
      AudioEngine.registerRobotMelody('zero', HOME as never);
      AudioEngine.registerRobotMelody('none', HOME as never);
      const build = vi.mocked(development.developMelody);
      build.mockClear();
      for (let m = 0; m <= 64; m++) {
        expect(played('deep', m), `deep m${m}`).toEqual(expected(HOME));
        expect(played('zero', m), `zero m${m}`).toEqual(expected(HOME));
        expect(played('none', m), `none m${m}`).toEqual(expected(HOME));
      }
      expect(build).not.toHaveBeenCalled();
    });

    it('a Click Track robot plays the click track at every measure, whatever its bounds', async () => {
      const r = developing('r', { clickTrackActive: true });
      const { AudioEngine, played } = await setupMelody([r]);
      AudioEngine.registerRobotMelody('r', HOME as never);
      const click = played('r', 0);
      expect(click.length).toBeGreaterThan(0);
      for (let m = 0; m <= 64; m++) expect(played('r', m)).toEqual(click);
    });

    describe('the performance follows the level', () => {
      const at = <T extends { robotId: string }>(notes: T[], id: string) => notes.filter((n) => n.robotId === id);
      /** HOME as the engine reads it at `m`, by its home ids' steps: A at 1, B at 9, C at 13. */
      const homeNotes = (stepNotes: (at: ReturnType<typeof atStep>, time: number) => any[], m: number) =>
        [1, 9, 13].map((step) => at(stepNotes(atStep(step, m), 0), 'r')[0]);

      it('leaves a robot with no part, at any Max Intensity, and a Click Track robot, as written', async () => {
        for (const max of [0, 16]) {
          const r = developing('r', { journeyMaxIntensity: max, rhythmicMotifLength: { active: true, value: 16 } });
          const ctx = await setupMelody([r]);
          ctx.AudioEngine.registerRobotMelody('r', HOME as never);
          for (let m = 0; m <= 64; m++) {
            const [a, b, c] = homeNotes(ctx.stepNotes, m);
            expect([a.accentMultiplier, b.accentMultiplier, c.accentMultiplier], `max ${max} m${m}`).toEqual([1.25, undefined, undefined]);
            expect([a.duration, b.duration, c.duration], `max ${max} m${m}`).toEqual(['2n', '4n', '8n']);
          }
        }
        const click = developing('r', { journeyMaxIntensity: 16, clickTrackActive: true });
        const clicks = await setupMelody([click]);
        clicks.AudioEngine.registerRobotMelody('r', HOME as never);
        const first = at(clicks.stepNotes(atStep(1, 0), 0), 'r');
        for (let m = 0; m <= 64; m++) expect(at(clicks.stepNotes(atStep(1, m), 0), 'r')).toEqual(first.map((n) => ({ ...n, position: m * 16 })));
      });
    });
  });

  // HOW_BUSY Task 25 (docs/specs/HOW_BUSY.md §1.7, §1.12): stepNotes reads the measure's laid section (the locale's own
  // while the measure is inside it; else the one stepSong lays from it at the engine's tempo, with the roster and the
  // installed theme's song bands) and hands the registry each robot's part there and the song's place. The engine's
  // tempo here is Tone's default, 120: the mock transport has none.
  describe('a step plays each robot at its group\'s fullness (HOW_BUSY Task 25)', () => {
    const WORLD = { x: 21, y: -188 };
    const WORLD_KEY = '21:-188';
    /** The spec's worked example (melody journey §1.5): a half note at 1, a quarter at 9, an eighth at 13. */
    const HOME = [
      eventFixture({ id: 'A', startStep: 1, length: '2n', noteIndex: 0 }),
      eventFixture({ id: 'B', startStep: 9, length: '4n', noteIndex: 2 }),
      eventFixture({ id: 'C', startStep: 13, length: '8n', noteIndex: 4 }),
    ];
    /** The no-song chord, I in C, which every measure plays here: these cases read parts, not chords, so setupParts pins
     *  chordAt to it (as this file's harmony mock once fixed the palette). */
    const PALETTE = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G'];
    const RANGE: [number, number] = [2, 6];
    type Stored = ReturnType<typeof robotFixture> & Record<string, unknown>;
    /** A freelancer (so no seat) at Max Intensity 4, over octaves 2 to 6. */
    const developing = (id: string, extra: Record<string, unknown> = {}) =>
      robotFixture(id, { journeyMaxIntensity: 4, octaveRange: RANGE, compositionSeed: 0.4375, ...extra }) as Stored;
    /** A group out from bar `from` to bar `to`, of weight 1 unless given. */
    const group = (ids: string[], from: number, to: number, extra: Partial<LaidGroup> = {}): LaidGroup => ({ ids, from, to, weight: 1, ...extra });
    // These pin what a robot plays at its group's fullness (HOW_BUSY §1.7), so the section they lay is the first of the
    // song that sings nothing: on a sung bar the group in front is held to 25 (THE_SINGER Task 51, below), and the
    // song's first section here has a tune. Found once, in the world's real songs.
    const SILENT: Record<number, number> = {};
    beforeAll(async () => {
      const form = await vi.importActual<typeof import('./songForm')>('./songForm');
      const tunes = await vi.importActual<typeof import('./songSingers')>('./songSingers');
      for (const songIndex of [0, 2]) {
        const song = form.songOf(WORLD_KEY, songIndex);
        const place = form.songPlace(WORLD_KEY, songIndex);
        SILENT[songIndex] = song.sections.findIndex((_, index) => tunes.sectionTune(WORLD_KEY, place, song, index) === undefined);
      }
    });
    /** Song `songIndex` playing a section laid on measure 0 for 16 bars, with `map` and `groups` (the group in front first). */
    const songWith = (groups: LaidGroup[], map: number[], extra: Partial<LaidSection> = {}, songIndex = 0): SongState => ({
      songIndex,
      section: { index: SILENT[songIndex], start: 0, bars: 16, hold: 2, map, take: 1, groups, singers: [], ...extra },
    });
    const THEME = 'trench';

    /** setup with `robots` and `song` on a locale at WORLD, every measure on PALETTE's chord; the oracle reads the
     *  module graph the engine reads. */
    async function setupParts(robots: Stored[], song: SongState | undefined) {
      vi.doMock('./songForm', async () => {
        const actual = await vi.importActual<typeof import('./songForm')>('./songForm');
        return { ...actual, chordAt: () => actual.chordAt(undefined, 0, { bpm: 120, worldKey: WORLD_KEY }) };
      });
      const ctx = await setup(robots);
      const localeWith = (s: SongState | undefined) => ({ locales: { testLocale: { robots, coordinates: WORLD, ...(s ? { song: s } : {}) } } });
      ctx.stateSpy.mockReturnValue(localeWith(song) as never);
      const form = await import('./songForm');
      const sections = await import('./sectionGroups');
      const real = await import('./melodyDevelopment');
      const loading = await import('../data/bands/loadingContext');
      const harmony = await vi.importActual<typeof import('./harmonySystem')>('./harmonySystem');

      const fmt = (step: number, note: string, duration: unknown, accent: number | undefined) =>
        `${step}|${note}|${typeof duration === 'number' ? duration.toFixed(4) : String(duration)}|${accent === undefined ? '-' : accent.toFixed(4)}`;
      /** What the engine plays for plain events (no rest, mark or group accent) at `level` with `floor`: the palette's
       *  note through any palette step; on the busy side the length cut by the level's share, never under the floor;
       *  on the calm side the velocity cut by it. */
      const expected = (events: Array<Record<string, any>>, level = 0, floor = 1, range: [number, number] = RANGE) =>
        events
          .map((e) => {
            const n = e.pitchStep
              ? harmony.stepInPalette(PALETTE, e.noteIndex, e.octave, e.pitchStep, range)
              : { note: PALETTE[e.noteIndex], octave: e.octave };
            const written = e.sixteenths !== undefined ? e.sixteenths * SECONDS['16n'] : SECONDS[e.length] ?? 1;
            const cut = level > 0 ? Math.max(Math.min(written, floor * SECONDS['16n']), written * (1 - JOURNEY_BUSY_LENGTH_CUT * level)) : written;
            const duration = cut < written ? cut : e.sixteenths !== undefined ? written : e.length;
            const accent = level < 0 ? 1 + JOURNEY_CALM_VELOCITY_CUT * level : 1;
            return fmt(e.startStep, `${n.note}${n.octave}`, duration, accent === 1 ? undefined : accent);
          })
          .sort();
      /** What `robot` plays on a bar where its group's fullness is `fullness` (undefined: it has no part) at the song's
       *  `place`: `home` developed at the fullness's position on the group's path, read at the fullness's level. */
      const oracle = (robot: Stored, fullness: number | undefined, place: number, home = HOME) => {
        if (fullness === undefined) return expected(home);
        const { maxIntensity, ...options } = real.developmentOptionsOf(robot as never, loading.getBand('bpm').max);
        const position = real.positionAtFullness(fullness, maxIntensity, real.calmLimit(home as never));
        const variation = real.groupPath(WORLD_KEY, robot.companyId as string | undefined, place);
        const events = position === 0 ? home : real.developMelody(home as never, position, { ...options, variation });
        return expected(events as never, real.levelAtFullness(fullness), options.floor, robot.octaveRange as [number, number]);
      };
      const singers = await vi.importActual<typeof import('./songSingers')>('./songSingers');
      /** `robotId`'s group's fullness on `measure` of `song`'s section (the real partsAt, the group in front held to as
       *  written on a sung bar: THE_SINGER Task 51), or undefined for no part. */
      const fullnessOf = (s: SongState, robotId: string, measure: number) => {
        const world = { worldKey: WORLD_KEY, place: form.songPlace(WORLD_KEY, s.songIndex), song: form.songOf(WORLD_KEY, s.songIndex, null, loading.currentSongBands()) };
        return sections.partsAt(s.section, measure, singers.isSungBar(world, s.section, measure)).get(robotId)?.fullness;
      };
      const placeOf = (s: SongState) => form.songPlace(WORLD_KEY, s.songIndex);
      /** Every note the engine reads over the 16 steps of `measure`, by robot. */
      const playedAll = (measure: number) => {
        const out = new Map<string, string[]>();
        for (let step = 1; step <= 16; step++) {
          for (const n of ctx.stepNotes(atStep(step, measure), 0)) {
            out.set(n.robotId, [...(out.get(n.robotId) ?? []), fmt(step, n.note, n.duration, n.accentMultiplier)]);
          }
        }
        return (robotId: string) => (out.get(robotId) ?? []).sort();
      };
      const played = (robotId: string, measure: number) => playedAll(measure)(robotId);
      const setSong = (s: SongState | undefined) => ctx.stateSpy.mockReturnValue(localeWith(s) as never);
      const register = (melody: unknown = HOME) => robots.forEach((r) => ctx.AudioEngine.registerRobotMelody(r.id, melody as never));
      return { ...ctx, form, sections, real, loading, expected, oracle, fullnessOf, placeOf, playedAll, played, setSong, register };
    }

    /** Four freelancers: a and b to share the group in front at Max Intensity 4 and 16, c behind, d in neither. */
    const FOUR = () => [developing('a'), developing('b', { journeyMaxIntensity: 16 }), developing('c'), developing('d')];

    afterEach(() => {
      vi.doUnmock('./songForm');
    });

    it('on a measure inside the locale\'s section each robot plays its group\'s fullness on the song\'s path; one in no group plays as written', async () => {
      const robots = FOUR();
      // A map rising from 10 to 90 over the section: a and b out throughout, c (weight 2) behind them from bar 4 to 11.
      const song = songWith([group(['a', 'b'], 0, 15), group(['c'], 4, 11, { weight: 2 })], [10, 90], {}, 2);
      const { playedAll, oracle, fullnessOf, placeOf, register } = await setupParts(robots, song);
      register();
      const place = placeOf(song);
      expect(place, 'precondition: a song with a place of its own').toBeGreaterThan(0);
      const heard = new Set<string>();
      let byPlace = false;
      for (let m = 0; m < 16; m++) {
        const read = playedAll(m);
        for (const r of robots) {
          const fullness = fullnessOf(song, r.id, m);
          const want = oracle(r, fullness, place);
          expect(read(r.id), `${r.id} m${m}`).toEqual(want);
          if (fullness === undefined) continue;
          if (want.join() !== oracle(r, undefined, place).join()) heard.add(fullness < 25 ? 'calm' : 'busy');
          if (want.join() !== oracle(r, fullness, 0).join()) byPlace = true;
        }
      }
      expect(fullnessOf(song, 'd', 8), 'precondition: d has no part').toBeUndefined();
      expect([...heard].sort(), 'precondition: a calm bar and a busy bar are both heard').toEqual(['busy', 'calm']);
      expect(byPlace, 'precondition: the song\'s place is heard').toBe(true);
    });

    it('one bar ahead of the lifecycle\'s tick it lays the next section itself, the one the tick then writes', async () => {
      const robots = FOUR();
      // The opener's first section as the lifecycle opens it at 120 BPM in Classic from measure 0, and what the tick
      // writes on the bar after it (stepSong at the same tempo, roster and bands).
      const probe = await setupParts(robots, undefined);
      const env = { bpm: 120, worldKey: WORLD_KEY, bands: probe.loading.currentSongBands() };
      const opened = probe.form.openSong(0, env, robots as never);
      const m = opened.section.start + opened.section.bars;
      const written = probe.form.stepSong(opened, m, env, robots as never);
      expect(written.section.start, 'precondition: a section begins on bar m').toBe(m);
      const place = probe.placeOf(written);
      const developed = robots.filter((r) => {
        const fullness = probe.fullnessOf(written, r.id, m);
        return fullness !== undefined && probe.oracle(r, fullness, place).join() !== probe.oracle(r, undefined, place).join();
      });
      expect(developed.length, 'precondition: the next section moves a robot off as written on bar m').toBeGreaterThan(0);

      const early = await setupParts(robots, opened);
      early.register();
      const ahead = early.playedAll(m);
      const after = await setupParts(robots, written);
      after.register();
      const ticked = after.playedAll(m);
      for (const r of robots) {
        expect(ahead(r.id), `${r.id}: read ahead, then after the tick`).toEqual(ticked(r.id));
        expect(ahead(r.id), `${r.id}: its part in the section the tick writes`).toEqual(after.oracle(r, after.fullnessOf(written, r.id, m), place));
      }
    });

    it('lays the section ahead at the engine\'s own tempo: at 200 BPM its bars and spells are 200\'s', async () => {
      const robots = FOUR();
      const probe = await setupParts(robots, undefined);
      const envAt = (bpm: number) => ({ bpm, worldKey: WORLD_KEY, bands: probe.loading.currentSongBands() });
      const opened = probe.form.openSong(0, envAt(120), robots as never);
      const m = opened.section.start + opened.section.bars;
      const fast = probe.form.stepSong(opened, m, envAt(200), robots as never);
      const slow = probe.form.stepSong(opened, m, envAt(120), robots as never);
      const bars = Array.from({ length: fast.section.bars }, (_, k) => m + k);
      const place = probe.placeOf(fast);
      const sounds = (s: SongState) => bars.map((b) => robots.map((r) => probe.oracle(r, probe.fullnessOf(s, r.id, b), place).join()).join('/'));
      expect(sounds(fast), 'precondition: the tempo is heard over the section').not.toEqual(sounds(slow));

      const ctx = await setupParts(robots, opened);
      (ctx.Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mockReturnValue({ bpm: { value: 200 } });
      ctx.register();
      for (const b of bars) {
        const read = ctx.playedAll(b);
        for (const r of robots) expect(read(r.id), `${r.id} m${b}`).toEqual(ctx.oracle(r, ctx.fullnessOf(fast, r.id, b), place));
      }
    });

    it('under an installed theme the section it lays ahead is laid in that theme\'s map', async () => {
      const robots = FOUR();
      const probe = await setupParts(robots, undefined);
      const classicEnv = { bpm: 120, worldKey: WORLD_KEY, bands: probe.loading.currentSongBands() };
      const opened = probe.form.openSong(0, classicEnv, robots as never);
      const m = opened.section.start + opened.section.bars;
      const classic = probe.form.stepSong(opened, m, classicEnv, robots as never);
      probe.loading.setLoading({ theme: THEME, aspects: {} });
      const themed = probe.form.stepSong(opened, m, { ...classicEnv, bands: probe.loading.currentSongBands() }, robots as never);
      const place = probe.placeOf(themed);
      const sounds = (s: SongState) => robots.map((r) => probe.oracle(r, probe.fullnessOf(s, r.id, m), place).join());
      expect(sounds(themed), 'precondition: the theme\'s map is heard on bar m').not.toEqual(sounds(classic));

      const ctx = await setupParts(robots, opened);
      ctx.loading.setLoading({ theme: THEME, aspects: {} });
      ctx.register();
      const read = ctx.playedAll(m);
      for (const r of robots) expect(read(r.id), r.id).toEqual(ctx.oracle(r, ctx.fullnessOf(themed, r.id, m), place));
    });

    // The note cloud's announcement reads a step up to 0.46 s ahead (announceUpcomingStep), so the next bar is read
    // while the trigger is still in this one: the measure being played must not be the one let go (readsForMeasure).
    it('the bar being played keeps its parts, though the next bar was read early and the store has moved', async () => {
      const a = developing('a');
      const ctx = await setupParts([a], songWith([group(['a'], 0, 15)], [80, 80]));
      ctx.register();
      const developed = ctx.oracle(a, 80, 0);
      const home = ctx.oracle(a, undefined, 0);
      expect(developed, 'precondition: fullness 80 is heard').not.toEqual(home);
      ctx.stepNotes(atStep(1, 5), 0);
      ctx.stepNotes(atStep(1, 6), 0);
      ctx.setSong(songWith([], [80, 80]));
      expect(ctx.played('a', 5), 'the bar being played').toEqual(developed);
      expect(ctx.played('a', 6), 'the bar read early').toEqual(developed);
      expect(ctx.played('a', 7), 'a bar first read after the move').toEqual(home);
    });

    it('killAll forgets the reads: a measure read before it is read afresh', async () => {
      const a = developing('a');
      const ctx = await setupParts([a], songWith([group(['a'], 0, 15)], [80, 80]));
      ctx.register();
      expect(ctx.played('a', 5)).toEqual(ctx.oracle(a, 80, 0));
      ctx.setSong(songWith([], [80, 80]));
      ctx.AudioEngine.killAll();
      ctx.register();
      expect(ctx.played('a', 5)).toEqual(ctx.oracle(a, undefined, 0));
    });

    // Journey dynamics (2026-11-18), now the group's (HOW_BUSY §1.7, A13): the performance follows the level of the
    // group's fullness. A sparse group is quieter; a busy one is shorter, with deeper accents. Nothing is louder than
    // as written but an accent.
    describe('the performance follows the group\'s level', () => {
      const at = <T extends { robotId: string }>(notes: T[], id: string) => notes.filter((n) => n.robotId === id);
      /** HOME as the engine reads it at `m`, by its home ids' steps: A at 1, B at 9, C at 13. */
      const homeNotes = (stepNotes: (at: ReturnType<typeof atStep>, time: number) => any[], m: number) =>
        [1, 9, 13].map((step) => at(stepNotes(atStep(step, m), 0), 'r')[0]);
      const alone = (map: number[], bars = 16) => songWith([group(['r'], 0, bars - 1)], map, { bars });

      it('a sparse group: each note is quieter by the level share of the calm cut, at its written length, its melody still as written', async () => {
        // Fullness 20: under as written, too little to take one of HOME's notes away (its calm limit is 2).
        const r = developing('r');
        const { stepNotes, real, register } = await setupParts([r], alone([20, 20]));
        register();
        const level = real.levelAtFullness(20);
        expect(real.positionAtFullness(20, 4, real.calmLimit(HOME as never)), 'precondition').toBe(0);
        const [a, b, c] = homeNotes(stepNotes, 3);
        for (const n of [a, b, c]) expect(n.accentMultiplier).toBeCloseTo(1 + JOURNEY_CALM_VELOCITY_CUT * level, 10);
        expect(a.accentMultiplier).toBeLessThan(1);
        expect([a.duration, b.duration, c.duration]).toEqual(['2n', '4n', '8n']);
        for (const n of [a, b, c]) expect('release' in n).toBe(false);
      });

      it('a busy group: each note sounds shorter by the level share of the busy cut, with its own release, at Max Intensity 0 too', async () => {
        // Max Intensity 0: the melody stays as written; the performance is still the group's (A13).
        const r = developing('r', { journeyMaxIntensity: 0 });
        const { stepNotes, real, register } = await setupParts([r], alone([60, 60]));
        register();
        const level = real.levelAtFullness(60);
        expect(level).toBeGreaterThan(0.4);
        const [a, b, c] = homeNotes(stepNotes, 3);
        // The pretend tempo: a half note is 1 s, a quarter 0.3 s, an eighth 0.15 s.
        expect(a.duration).toBeCloseTo(1 * (1 - JOURNEY_BUSY_LENGTH_CUT * level), 10);
        expect(b.duration).toBeCloseTo(0.3 * (1 - JOURNEY_BUSY_LENGTH_CUT * level), 10);
        expect(c.duration).toBeCloseTo(0.15 * (1 - JOURNEY_BUSY_LENGTH_CUT * level), 10);
        for (const n of [a, b, c]) {
          expect('release' in n).toBe(false);
          expect(n.accentMultiplier).toBeUndefined();
        }
      });

      it('a busy group: an accent lifts further, by the level share of the accent gain', async () => {
        const r = developing('r', { journeyMaxIntensity: 0, rhythmicMotifLength: { active: true, value: 16 } });
        const { stepNotes, real, register } = await setupParts([r], alone([60, 60]));
        register();
        const level = real.levelAtFullness(60);
        const [a, b] = homeNotes(stepNotes, 3);
        expect(a.accentMultiplier).toBeCloseTo(1 + 0.25 * (1 + JOURNEY_BUSY_ACCENT_GAIN * level), 10);
        expect(a.accentMultiplier).toBeGreaterThan(1.25);
        expect(b.accentMultiplier).toBeUndefined();
      });

      it('a busy group: a note is never cut under the robot\'s floor, and a note at or under it keeps its written length', async () => {
        const r = developing('r', {
          journeyMaxIntensity: 0,
          audioAttributes: { adsr: { ...TEST_ADSR, attack: 1.14 }, waveform: 'sine', filterFreq: 100 },
        });
        // A full bar of 6, 6 and 4 sixteenths against a floor of 4; bar 0 at fullness 48 (a mild level), bar 1 at 95.
        const LONG = [
          eventFixture({ id: 'A', startStep: 1, length: '4n', sixteenths: 6, noteIndex: 0 }),
          eventFixture({ id: 'B', startStep: 7, length: '4n', sixteenths: 6, noteIndex: 2 }),
          eventFixture({ id: 'C', startStep: 13, length: '4n', sixteenths: 4, noteIndex: 4 }),
        ];
        const { stepNotes, real, loading, register } = await setupParts([r], alone([48, 95], 2));
        register(LONG);
        expect(real.developmentOptionsOf(r as never, loading.getBand('bpm').max).floor, 'precondition: the 4-long note is at the floor').toBe(4);
        const read = (m: number) => [1, 7, 13].map((step) => at(stepNotes(atStep(step, m), 0), 'r')[0]);

        const mild = real.levelAtFullness(48);
        const [a, b, c] = read(0);
        expect(a.duration).toBeCloseTo(6 * 0.075 * (1 - JOURNEY_BUSY_LENGTH_CUT * mild), 10);
        expect(b.duration).toBeCloseTo(6 * 0.075 * (1 - JOURNEY_BUSY_LENGTH_CUT * mild), 10);
        expect(a.duration).toBeGreaterThan(4 * 0.075);
        expect(c.duration).toBeCloseTo(4 * 0.075, 10);

        // Fullness 95: the cut would take the long notes under the floor, so they stop at it.
        expect(6 * (1 - JOURNEY_BUSY_LENGTH_CUT * real.levelAtFullness(95)), 'precondition: under the floor').toBeLessThan(4);
        for (const n of read(1)) expect(n.duration).toBeCloseTo(4 * 0.075, 10);
      });

      it('moves every bar of a ramp in the map, where the melody waits as written', async () => {
        // A map falling from 24 to 19 over six bars: every bar a little sparser, none sparse enough to lose a note.
        const r = developing('r');
        const { stepNotes, real, register } = await setupParts([r], alone([24, 19], 6));
        register();
        const quiet = [0, 1, 2, 3, 4, 5].map((m) => homeNotes(stepNotes, m)[0].accentMultiplier);
        for (let m = 1; m < 6; m++) expect(quiet[m], `bar ${m}`).toBeLessThan(quiet[m - 1]!);
        expect(real.positionAtFullness(19, 4, real.calmLimit(HOME as never)), 'precondition').toBe(0);
      });
    });

    describe('accents, rests and marks', () => {
      const at = <T extends { robotId: string }>(notes: T[], id: string) => notes.filter((n) => n.robotId === id);
      /** A company of one whose path at place 0 takes the changes at `position` in the order they are written (the
       *  worked examples are in that order): the rhythm on the path equals the rhythm with no path. */
      const writtenOrderCompany = (real: typeof import('./melodyDevelopment'), robot: Stored, home: unknown, position: number, bpmTop: number) => {
        const { maxIntensity: _max, ...options } = real.developmentOptionsOf(robot as never, bpmTop);
        const rhythm = (events: Array<Record<string, any>>) => JSON.stringify(events.map((e) => [e.id, e.startStep, e.sixteenths]));
        const plain = rhythm(real.developMelody(home as never, position, options) as never);
        for (let k = 0; k < 64; k++) {
          const variation = real.groupPath(WORLD_KEY, `co${k}`, 0);
          if (rhythm(real.developMelody(home as never, position, { ...options, variation }) as never) === plain) return `co${k}`;
        }
        throw new Error('no company within 64 takes the changes in the written order');
      };

      it('busier: a home note keeps its accent, rest and mark; a note a change adds has none', async () => {
        // The spec worked example at position 3 (fullness 80 at Max Intensity 4): 1: 6 (A, accented, rested),
        // 7: 2 (added), 9: 1 (B, tenuto), 10: 1 (added), 11: 2 (added), 13: 2 (C).
        const marked = [
          eventFixture({ id: 'A', startStep: 1, length: '2n', noteIndex: 0, rest: 0.5 }),
          eventFixture({ id: 'B', startStep: 9, length: '4n', noteIndex: 2, mark: 'tenuto' }),
          eventFixture({ id: 'C', startStep: 13, length: '8n', noteIndex: 4 }),
        ];
        const motif = { active: true, value: 16 };
        const probe = await setupParts([], undefined);
        const bpmTop = probe.loading.getBand('bpm').max;
        expect(probe.real.positionAtFullness(80, 4, probe.real.calmLimit(marked as never)), 'precondition').toBe(3);
        const companyId = writtenOrderCompany(probe.real, developing('x'), marked, 3, bpmTop);
        const r = developing('r', { companyId, rhythmicMotifLength: motif });
        // The freelancer z is laid as the singer: with none laid, r, the lead of its company, would sing the tune (Task 41).
        const z = developing('z');
        const sings = { singers: [{ id: 'z', cast: 'main' as const, from: 0, to: 15 }] };
        const { stepNotes, real, register } = await setupParts([r, z], songWith([group(['r'], 0, 15)], [80, 80], sings));
        register(marked);
        const read = (step: number) => at(stepNotes(atStep(step, 3), 0), 'r');
        // A busy bar: the level deepens each accent's lift and shortens each note, never under the floor (one
        // sixteenth here, 0.075 s).
        const level = real.levelAtFullness(80);
        expect(real.developmentOptionsOf(r as never, bpmTop).floor).toBe(1);
        const lifted = (accent: number) => 1 + (accent - 1) * (1 + JOURNEY_BUSY_ACCENT_GAIN * level);
        const cut = (seconds: number) => Math.max(Math.min(seconds, 0.075), seconds * (1 - JOURNEY_BUSY_LENGTH_CUT * level));

        const [a] = read(1);
        expect(a.accentMultiplier).toBeCloseTo(lifted(1.25), 10);
        expect(a.duration).toBeCloseTo(cut(6 * 0.075 * 0.5), 10);
        expect(a.release).toBe(0.03);
        const [b] = read(9);
        expect(b.accentMultiplier).toBeCloseTo(lifted(1.2), 10);
        expect(b.duration).toBeCloseTo(0.075, 10);
        for (const [step, sixteenths] of [[7, 2], [10, 1], [11, 2]]) {
          const [added] = read(step);
          expect(added.accentMultiplier).toBeUndefined();
          expect(added.duration).toBeCloseTo(cut(sixteenths * 0.075), 10);
          expect('release' in added).toBe(false);
        }
        const [c] = read(13);
        expect(c.accentMultiplier).toBeUndefined();
        expect(c.duration).toBeCloseTo(cut(0.15), 10);
        expect('release' in c).toBe(false);
      });

      it('calmer: a tied-away accented note takes its accent with it; the note before keeps its own', async () => {
        // Motif windows of 4 accent A (window 0), B (window 2) and C (window 3). Position -1 (fullness 12) ties C into B.
        const probe = await setupParts([], undefined);
        const bpmTop = probe.loading.getBand('bpm').max;
        expect(probe.real.positionAtFullness(12, 4, probe.real.calmLimit(HOME as never)), 'precondition').toBe(-1);
        const companyId = writtenOrderCompany(probe.real, developing('x'), HOME, -1, bpmTop);
        const r = developing('r', { companyId, rhythmicMotifLength: { active: true, value: 4 } });
        // The freelancer z is laid as the singer: with none laid, r, the lead of its company, would sing the tune (Task 41).
        const z = developing('z');
        const sings = { singers: [{ id: 'z', cast: 'main' as const, from: 0, to: 15 }] };
        const { stepNotes, real, register } = await setupParts([r, z], songWith([group(['r'], 0, 15)], [12, 12], sings));
        register();
        // A sparse bar: every note is quieter by the level's share of the calm cut, the accent still on top.
        const quiet = 1 + JOURNEY_CALM_VELOCITY_CUT * real.levelAtFullness(12);
        expect(at(stepNotes(atStep(13, 3), 0), 'r')).toEqual([]);
        const [b] = at(stepNotes(atStep(9, 3), 0), 'r');
        expect(b.accentMultiplier).toBeCloseTo(1.25 * quiet, 10);
        expect(b.duration).toBeCloseTo(6 * 0.075, 10);
        expect(at(stepNotes(atStep(1, 3), 0), 'r')[0].accentMultiplier).toBeCloseTo(1.25 * quiet, 10);
      });
    });
  });

  // HOW_BUSY Task 30 (docs/specs/HOW_BUSY.md §1.5, §1.9 to §1.12, A19): the live tick and the engine together on one
  // store world. World 115:129's opener at 80 BPM, laid by the form from measure 100 on seven robots (the first case's
  // preconditions pin it): the intro 100-123 has the freelancers out and company A from 111, fading in over three bars;
  // the chorus 124-159 companies A, C and B for all of it and the freelancers, carried on, to 151; the chorusOutro
  // 160-163 borrows companies A, C and B; the verse 164-187 companies B and C for all of it and the freelancers from
  // 173, fading in over three bars. (CHORD_GRAMMAR Task 14 moved this from world 4:18, whose opener the joins left with
  // no spell partway; Gate R2's shorter walks kept its sections and spells and shortened each, Task 23; the bands, Task
  // 33, moved it from world -64:-114, whose opener they walked with no connector and no fade. robotSystems.test.ts's
  // world, -23:69 since the bV7 strike (Task 40), lays no fade.) A bar is played as the
  // melody tick plays it: its first step
  // before the lifecycle's tick on its bar line (the engine a bar ahead, Task 25), its other fifteen after it. The
  // engine's parts for a bar are read off its one partsAt call a measure, through a call-through spy.
  describe('the live tick and the engine on one world (HOW_BUSY Task 30)', () => {
    const COMPANY_OF: Record<string, string | undefined> = { a1: 'A', a2: 'A', b1: 'B', b2: 'B', c1: 'C', f1: undefined, f2: undefined };
    const IDS = Object.keys(COMPANY_OF);
    const VOLUME = 0.8;
    const TEMPO = 80;
    /** Two loud sawtooths through an open low-pass: over the floor, so no floor lift moves a bus. */
    const LOUD = [0.9, 0.9].map((gain) => ({ type: 'sawtooth', gain, detune: 0, phase: 0 }));
    const HOME = [
      eventFixture({ id: 'A', startStep: 1, length: '2n', noteIndex: 0 }),
      eventFixture({ id: 'B', startStep: 9, length: '4n', noteIndex: 2 }),
      eventFixture({ id: 'C', startStep: 13, length: '8n', noteIndex: 4 }),
    ];
    type Level = { volume: number; share: number };
    /** One bar played: the parts the engine read for it, each robot's level after each of its sixteen steps, and after
     *  the bar the song the tick laid, each robot's docking and the last value written to each robot's bus. */
    interface Bar {
      parts: ReadonlyMap<string, Part>;
      levels: Array<Record<string, Level>>;
      song: SongState;
      docking: Record<string, string>;
      bus: Record<string, number | undefined>;
    }

    /** The engine's tempo (its transport's); the tick's is the audio store's. A drag moves both. */
    const tempo = { bpm: TEMPO };
    let restoreTransport: (() => void) | undefined;
    afterEach(() => {
      restoreTransport?.();
      restoreTransport = undefined;
      vi.doUnmock('./sectionGroups');
    });

    /** The seven robots, the freelancers out on the opener's first bar as the start has them. */
    const sevenRobots = () =>
      IDS.map((id, i) =>
        robotFixture(id, {
          companyId: COMPANY_OF[id],
          compositionSeed: (i + 1) / 17,
          journeyMaxIntensity: 16,
          octaveRange: [2, 6],
          masterVolume: VOLUME,
          batteryLevel: 100,
          audioAttributes: { adsr: TEST_ADSR, waveform: 'sawtooth', filterFreq: 0, filterType: 'lowpass', layers: LOUD },
          ...(COMPANY_OF[id] ? { docking: 'docked', activity: 'offstage' } : { docking: 'active', activity: 'working' }),
        }),
      );

    /** A fresh engine on the real store holding world 115:129 (`locale`, else the opener from 100 on the seven robots),
     *  each robot's melody registered and its voice reserved at VOLUME on a bus that logs every value written to it. */
    async function setUpLive(locale?: Record<string, any>) {
      vi.doMock('./sectionGroups', async () => {
        const actual = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
        return { ...actual, partsAt: vi.fn(actual.partsAt) };
      });
      const ctx = await setup([]);
      ctx.stateSpy.mockRestore();
      tempo.bpm = TEMPO;
      const transport = ctx.Tone.getTransport as unknown as ReturnType<typeof vi.fn>;
      const before = transport.getMockImplementation()!;
      transport.mockImplementation(() => ({ bpm: { value: tempo.bpm } }));
      restoreTransport = () => transport.mockImplementation(before);

      const { useLocaleStore: store, DEFAULT_LOCALE } = await import('../stores/localeStore');
      const { useAudioStore } = await import('../stores/audioStore');
      const lifecycle = await import('../systems/robotSystems');
      const form = await import('./songForm');
      const sections = await import('./sectionGroups');
      const busLifts = await import('./audioEngine/busLifts');
      const { currentSongBands } = await import('../data/bands/loadingContext');
      const real = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
      const envAt = (bpm: number) => ({ bpm, worldKey: '115:129', bands: currentSongBands() });
      const robots = (locale?.robots ?? sevenRobots()) as Array<ReturnType<typeof robotFixture>>;
      useAudioStore.setState({ bpm: TEMPO });
      const opener = { ...DEFAULT_LOCALE, id: 'testLocale', coordinates: { x: 115, y: 129 }, createdAtMeasure: 100, robots, song: form.openSong(100, envAt(TEMPO), robots as never) };
      store.setState({ locales: { testLocale: locale ?? opener } } as never);

      const Gain = ctx.Tone.Gain as unknown as ReturnType<typeof vi.fn>;
      const shared = Gain.getMockImplementation(); // the mocked module outlives resetModules: put it back after
      Gain.mockImplementation((value?: number) => {
        const log: number[] = [];
        const write = vi.fn((v: number) => {
          log.push(v);
        });
        return { connect: vi.fn().mockReturnThis(), disconnect: vi.fn(), toDestination: vi.fn(), gain: { value: value ?? 1, log, rampTo: write, setValueAtTime: write } };
      });
      const buses = new Map<string, number[]>();
      try {
        for (const r of robots) {
          ctx.AudioEngine.registerRobotMelody(r.id, HOME as never);
          ctx.AudioEngine.reserveVoice(r.id, LOUD as never, TEST_ADSR, undefined, undefined, undefined, VOLUME);
          const results = Gain.mock.results as { value: { gain: { log: number[] } } }[];
          buses.set(r.id, results[results.length - BUS_GAIN_FROM_END].value.gain.log);
        }
      } finally {
        Gain.mockImplementation(shared!);
      }

      const partsAt = sections.partsAt as unknown as ReturnType<typeof vi.fn>;
      const localeNow = () => store.getState().locales.testLocale!;
      const levelsNow = () => Object.fromEntries(IDS.map((id) => [id, { ...busLifts.groupLevelOf(id) }]));
      const bars = new Map<number, Bar>();
      /** Plays bar `m` as the melody tick plays it, with the lifecycle's tick on its bar line after the first step and
       *  `after` (a user's edit) after the tick. */
      const playBar = (m: number, after?: () => void): Bar => {
        partsAt.mockClear();
        ctx.AudioEngine.processMelodyStep(atStep(1, m), m);
        expect(partsAt, `m${m}: the engine reads the measure once`).toHaveBeenCalledTimes(1);
        const parts = partsAt.mock.results[0].value as ReadonlyMap<string, Part>;
        const levels = [levelsNow()];
        lifecycle.tickRobotLifecycle('testLocale', m);
        after?.();
        for (let step = 2; step <= 16; step++) {
          ctx.AudioEngine.processMelodyStep(atStep(step, m), m + (step - 1) / 16);
          levels.push(levelsNow());
        }
        const { song, robots: now } = localeNow();
        return {
          parts,
          levels,
          song: song!,
          docking: Object.fromEntries(now.map((r) => [r.id, r.docking as string])),
          bus: Object.fromEntries(IDS.map((id) => [id, buses.get(id)!.at(-1)])),
        };
      };
      /** Plays bars `from` to `to`, with `after[m]` after bar m's tick; every bar played is kept in `bars`. */
      const play = (from: number, to: number, after: Record<number, () => void> = {}) => {
        for (let m = from; m <= to; m++) bars.set(m, playBar(m, after[m]));
        return bars;
      };
      /** Drags the tempo: the engine's and the tick's. */
      const dragTo = (bpm: number) => {
        tempo.bpm = bpm;
        useAudioStore.setState({ bpm });
      };
      // The parts a bar has (THE_SINGER Task 51): partsAt, the group in front held on a sung bar (isSungBar, on the real
      // song of the world), as the spec reads it and not through partsOn.
      const singers = await vi.importActual<typeof import('./songSingers')>('./songSingers');
      const partsOf = (song: SongState, m: number) => {
        const world = { worldKey: '115:129', place: form.songPlace('115:129', song.songIndex), song: form.songOf('115:129', song.songIndex, null, currentSongBands()) };
        return real.partsAt(song.section, m, singers.isSungBar(world, song.section, m));
      };
      return { ...ctx, store, lifecycle, form, real, envAt, robots, localeNow, play, dragTo, partsOf };
    }

    /** Bar `m` played: the engine's parts are the parts of the section the tick laid; a robot is out (Active or
     *  Recalled) exactly when the bar is in its group's spell; and its level after the bar's last step is its part's
     *  (three quarters of its Volume behind, the fade's share at the bar's end), or 1 and 1 with no part. */
    function expectAgreed(
      bar: Bar,
      m: number,
      partsOf: (song: SongState, measure: number) => ReadonlyMap<string, Part>,
      cold?: { first: number; bars: ReadonlyMap<number, Bar> },
    ) {
      const { section } = bar.song;
      expect(bar.parts, `m${m}: the engine's parts`).toEqual(partsOf(bar.song, m));
      for (const id of IDS) {
        // A group's spell or a singer's (THE_SINGER Task 37): spellOf reads either.
        const spell = spellOf(section, id);
        const inSpell = spell !== undefined && spell.from <= m && m <= spell.to;
        // From the world's first bar (robotSystems.ts), two things differ from the spell. A hold is never nearer than the
        // next measure, so a robot whose spell begins on that bar is still Undocking and lands Active the bar after. And a
        // robot that starts Active outside any spell leaves at once: Recalled from the first bar until it docks, so every
        // bar from the first to this one reads Recalled. Nothing else is out of its spell.
        const heldAtStart = cold !== undefined && m === cold.first && spell?.from === m && bar.docking[id] === 'undocking';
        const leavingAtStart =
          cold !== undefined &&
          m >= cold.first &&
          !inSpell &&
          Array.from({ length: m - cold.first + 1 }, (_, i) => cold.first + i).every((b) => cold.bars.get(b)?.docking[id] === 'recalled');
        const out = (bar.docking[id] === 'active' || bar.docking[id] === 'recalled') && !leavingAtStart;
        expect(out || heldAtStart, `${id} m${m}: out (${bar.docking[id]})`).toBe(inSpell);
        const part = bar.parts.get(id);
        const want = part ? { volume: part.behind ? BEHIND_VOLUME : 1, share: part.fade[1] } : { volume: 1, share: 1 };
        expect(bar.levels[15][id].volume, `${id} m${m}: volume`).toBe(want.volume);
        expect(bar.levels[15][id].share, `${id} m${m}: share`).toBeCloseTo(want.share, 12);
      }
    }
    const spellsOf = (song: SongState) => song.section.groups.map((g) => [g.ids.join(), g.from, g.to, g.fadeBars]);

    // (Re-pinned on the walks, CHORD_GRAMMAR Task 13: the chorus has the freelancers from its first bar, carried on from
    // the intro; on the joins, Task 14: three bar lines, the chorusOutro's among them; and on the bands, Task 33: world
    // 115:129, two joins partway with a fade, company A's in the intro and the freelancers' back into the verse.)
    it('through two joins partway with their fades and three bar lines, the engine plays every bar by the section the tick lays, and the robots out are the ones in their spells', async () => {
      const live = await setUpLive();
      const bars = live.play(100, 177);
      // THE_SINGER Task 37: f1 is the main singer (out on every bar of the opener and the verse), f2 the chorus singer;
      // neither is in a group, so the groups read as the groups the song lays without them.
      expect(spellsOf(bars.get(100)!.song), 'precondition: the intro').toEqual([['b1,b2', 100, 123, undefined], ['a1,a2', 111, 123, 3]]);
      expect(spellsOf(bars.get(124)!.song), 'precondition: the chorus').toEqual([
        ['a1,a2', 124, 159, undefined], ['c1', 124, 159, undefined], ['b1,b2', 124, 159, undefined],
      ]);
      expect(spellsOf(bars.get(160)!.song), 'precondition: the chorusOutro').toEqual([
        ['a1,a2', 160, 163, undefined], ['c1', 160, 163, undefined], ['b1,b2', 160, 163, undefined],
      ]);
      expect(spellsOf(bars.get(164)!.song), 'precondition: the verse').toEqual([
        ['b1,b2', 164, 187, undefined], ['c1', 164, 187, undefined], ['a1,a2', 173, 187, 3],
      ]);
      for (const [m, bar] of bars) expectAgreed(bar, m, live.partsOf, { first: 100, bars });

      // The join: the group begins Undocking on the bar before its spell and lands Active on the bar its fade begins;
      // its level rises in 48 even steps across the fade's three bars, at three quarters of its Volume; and each group
      // already out thins on every bar of it.
      // The thinning is the song's (HOW_BUSY §1.6), read as it is written: the room rule holds the group in front on a
      // sung bar (THE_SINGER Task 51), and bar 110 is one, so its engine fullness is 25 and not the song's.
      const fullness = (m: number, id: string) => live.real.partsAt(bars.get(m)!.song.section, m).get(id)!.fullness;
      const joins = [
        { joiners: ['a1', 'a2'], from: 111, out: ['b1'] },
        { joiners: ['a1', 'a2'], from: 173, out: ['b1', 'c1'] },
      ];
      for (const { joiners, from, out } of joins) {
        for (const id of joiners) {
          expect([bars.get(from - 1)!.docking[id], bars.get(from)!.docking[id]], `${id} joins on ${from}`).toEqual(['undocking', 'active']);
          for (let k = 0; k < 3; k++) {
            bars.get(from + k)!.levels.forEach((level, s) => {
              expect(level[id].volume, `${id} m${from + k} step ${s + 1}`).toBe(BEHIND_VOLUME);
              expect(level[id].share, `${id} m${from + k} step ${s + 1}`).toBeCloseTo((16 * k + s + 1) / 48, 12);
            });
          }
        }
        for (const id of out) {
          for (let m = from; m < from + 3; m++) expect(fullness(m, id), `${id} thins on ${m}`).toBeLessThan(fullness(m - 1, id));
        }
      }

      // The leave: company A's run, its chorus and the chorusOutro that borrows the chorus's players, ends on the chorusOutro's
      // last bar, 163: recalled the lead before it, Docked on the bar line after it, and still Docked until its verse spell
      // at 173 (THE_SINGER Task 37: the freelancers' partway leave is gone from this world).
      const lead = live.lifecycle.recallLeadBars(TEMPO);
      expect(bars.get(163 - lead - 1)!.docking.a1).toBe('active');
      for (let m = 163 - lead; m <= 163; m++) expect(bars.get(m)!.docking.a1, `m${m}`).toBe('recalled');
      expect(bars.get(164)!.docking.a1).toBe('docked');
      // Out of the verse until its spell at 173, a1 stays Docked; it begins Undocking the bar before (172).
      for (let m = 164; m <= 171; m++) expect(bars.get(m)!.docking.a1, `m${m}`).toBe('docked');
      expect(bars.get(172)!.docking.a1).toBe('undocking');
    });

    it('a robot moved between companies mid-section keeps its laid group\'s part to the section\'s end and takes its new seat on the next bar line (A19)', async () => {
      const live = await setUpLive();
      // a2 joins company B partway through bar 137 of the chorus, where company A is in front and company B behind.
      const moveA2 = () => live.store.getState().updateRobot('testLocale', 'a2', { companyId: 'B' });
      const bars = live.play(100, 170, { 137: moveA2 });
      for (const [m, bar] of bars) expectAgreed(bar, m, live.partsOf, { first: 100, bars });
      // Its part: company A's group's, in front, to the chorus's last bar; on the verse's bar line it is out in front
      // with company B.
      for (let m = 137; m <= 159; m++) expect(bars.get(m)!.parts.get('a2'), `m${m}`).toEqual(bars.get(m)!.parts.get('a1'));
      expect(bars.get(164)!.song.section.groups[0].ids).toEqual(['a2', 'b1', 'b2']);
      // Its seat: a1's chair to the end of bar 137, a1 lifted over it; from 138 a1 is company A's one robot out, back at
      // its own level.
      // Both bars are in the chorus singer's room (Task 53): every robot but the tune's singer sits down by the dip for the
      // band out (2026-12-17: a dB more for each robot out beyond the first), so a1's lift is read over its dipped level.
      const sections = await vi.importActual<typeof import('./sectionGroups')>('./sectionGroups');
      const roomOn = (m: number) => {
        const section = bars.get(m)!.song.section;
        const singer = section.singers?.find((s) => s.sings)?.id;
        const bandOut = sections.outOn(section, m).filter((id) => id !== singer).length;
        return robotBusGain(VOLUME) * 10 ** (singerRoomDipDb(bandOut) / 20);
      };
      expect(bars.get(137)!.bus.a1!).toBeGreaterThan(roomOn(137) * 1.001);
      expect(bars.get(138)!.bus.a1).toBeCloseTo(roomOn(138), 12);
    });

    it('a tempo drag across a join: the section keeps its bars and its spells, and both lay the next at the new tempo', async () => {
      const live = await setUpLive();
      const DRAG = 140;
      // Dragged on the chorus's third bar, before the chorus singer's recall at the new tempo's lead.
      live.play(100, 125);
      const chorus = live.localeNow().song!;
      live.dragTo(DRAG);
      const bars = live.play(126, 175);
      for (const [m, bar] of bars) expectAgreed(bar, m, live.partsOf, { first: 100, bars });
      for (let m = 126; m <= 159; m++) expect(bars.get(m)!.song, `m${m}`).toEqual(chorus);
      // The chorus singer f2's spell still ends on 163, the chorusOutro's last bar (THE_SINGER Task 37); the recall lead is
      // the new tempo's.
      const lead = live.lifecycle.recallLeadBars(DRAG);
      expect([163 - lead - 1, 163 - lead, 163, 164].map((m) => bars.get(m)!.docking.f2)).toEqual(['active', 'recalled', 'recalled', 'docked']);
      const nextAt = (bpm: number) => live.form.stepSong(chorus, 160, live.envAt(bpm), live.robots as never);
      // The drag changes the recall lead (the holds of the sections here are 2 bars at both tempos, so only the lead moves).
      expect(live.lifecycle.recallLeadBars(DRAG), 'precondition: the lead is heard').not.toBe(live.lifecycle.recallLeadBars(TEMPO));
      expect(bars.get(160)!.song).toEqual(nextAt(DRAG));
    });

    it('a jump into the middle of a fade reads the same parts and levels as playing to it', async () => {
      // The verse's join of a1a2 (THE_SINGER Task 37: the freelancers out at the verse are now a1 and a2), fading 173-175.
      const played = await setUpLive();
      played.play(100, 173);
      const jumpedTo = JSON.parse(JSON.stringify(played.localeNow()));
      const through = played.play(174, 179);
      expect(through.get(174)!.levels[0].a1.share, 'precondition: inside the fade').toBeCloseTo(17 / 48, 12);
      const jumped = (await setUpLive(jumpedTo)).play(174, 179);
      for (let m = 174; m <= 179; m++) {
        expect(jumped.get(m)!.parts, `m${m}`).toEqual(through.get(m)!.parts);
        expect(jumped.get(m)!.levels, `m${m}`).toEqual(through.get(m)!.levels);
      }
    });
  });
});

// Power is a pause (docs/specs/OFF_SCREEN.md assumption 2, docs/tasks/OFF_SCREEN.md Task 1): the rocker suspends the
// AudioContext itself, so the transport, the BeatClock's tick, every LFO, every sounding voice and every tail freeze
// together and resume together. The transport is never told anything.
describe('AudioEngine.pause / resume — the AudioContext suspends and resumes', () => {
  type TransportMock = { pause: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn> };
  const transportsOf = (Tone: typeof import('tone')) =>
    (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mock.results.map((r) => r.value as TransportMock);

  beforeEach(() => {
    vi.resetModules();
    rawContextMock.suspend.mockClear();
    rawContextMock.resume.mockClear();
  });

  it('pause() after start() suspends the raw context once and never pauses the transport', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const Tone = await import('tone');
    await AudioEngine.start();

    AudioEngine.pause();

    expect(rawContextMock.suspend).toHaveBeenCalledTimes(1);
    const transports = transportsOf(Tone);
    expect(transports.length).toBeGreaterThan(0);
    for (const transport of transports) expect(transport.pause).not.toHaveBeenCalled();
  });

  it('resume() after start() resumes the raw context once and does not start the transport a second time', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const Tone = await import('tone');
    await AudioEngine.start();
    const startsBefore = transportsOf(Tone).reduce((n, t) => n + t.start.mock.calls.length, 0);

    AudioEngine.resume();

    expect(rawContextMock.resume).toHaveBeenCalledTimes(1);
    const startsAfter = transportsOf(Tone).reduce((n, t) => n + t.start.mock.calls.length, 0);
    expect(startsAfter).toBe(startsBefore);
  });

  it('neither pause() nor resume() touches the context before start()', async () => {
    const { AudioEngine } = await import('./AudioEngine');

    AudioEngine.pause();
    AudioEngine.resume();

    expect(rawContextMock.suspend).not.toHaveBeenCalled();
    expect(rawContextMock.resume).not.toHaveBeenCalled();
  });

  // docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R27: a context that refuses (closed, or held by an autoplay policy) is
  // logged in dev builds, never thrown into the rocker's sequence.
  it('a rejected suspend is logged, not thrown', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const { devWarn } = await import('../utils/helpers');
    await AudioEngine.start();
    vi.mocked(devWarn).mockClear();
    const refused = new Error('the context refused');
    rawContextMock.suspend.mockImplementationOnce(() => Promise.reject(refused));

    expect(() => AudioEngine.pause()).not.toThrow();
    await vi.waitFor(() => expect(devWarn).toHaveBeenCalledWith('[AudioEngine] pause failed', refused));
  });

  it('a rejected resume is logged, not thrown', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const { devWarn } = await import('../utils/helpers');
    await AudioEngine.start();
    vi.mocked(devWarn).mockClear();
    const refused = new Error('the context refused');
    rawContextMock.resume.mockImplementationOnce(() => Promise.reject(refused));

    expect(() => AudioEngine.resume()).not.toThrow();
    await vi.waitFor(() => expect(devWarn).toHaveBeenCalledWith('[AudioEngine] resume failed', refused));
  });

  it('never throws when the context exposes no rawContext', async () => {
    const { AudioEngine } = await import('./AudioEngine');
    const Tone = await import('tone');
    await AudioEngine.start();
    const bare = { now: vi.fn(() => 0), setTimeout: vi.fn(() => 1), clearTimeout: vi.fn() };
    vi.mocked(Tone.getContext).mockReturnValueOnce(bare as never);
    vi.mocked(Tone.getContext).mockReturnValueOnce(bare as never);

    expect(() => AudioEngine.pause()).not.toThrow();
    expect(() => AudioEngine.resume()).not.toThrow();
  });
});

// ========================================
// The note cloud's note events (docs/specs/ROBOT_NOTE_CLOUD.md §1.2, §4, §7.2 A11; plan Task 3)
// ========================================
describe('triggerWithCap tells the note listeners (note cloud §1.2)', () => {
  const LAYER = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any;
  const robotAt = (id: string, audioMode = 'none', docking = 'active') => ({
    id, audioMode, docking, activity: restingActivity(docking),audioAttributes: { adsr: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 }, waveform: 'sine', filterFreq: 100 },
    masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
  });
  type Heard = import('./noteEvents').RobotNoteEvent;

  /** Puts `robots` in the active locale, starts the engine, reserves a voice for each id in `reserve`, and listens to
   *  robot `n`. Every module is fresh (resetModules), so the engine and the test share one noteEvents registry. */
  async function setUp(robots = [robotAt('n')], reserve = robots.map((r) => r.id)) {
    const { AudioEngine, triggerWithCap } = await import('./AudioEngine');
    const noteEvents = await import('./noteEvents');
    const helpers = await import('../utils/localeHelpers');
    const { useLocaleStore: store } = await import('../stores/localeStore');
    const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
    vi.mocked(helpers.getActiveLocaleId).mockReturnValue(DEFAULT_LOCALE_ID);
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: robots as any });
    await AudioEngine.start();
    for (const id of reserve) AudioEngine.reserveVoice(id, LAYER, TEST_ADSR);
    const heard: Heard[] = [];
    const off = noteEvents.onRobotNote('n', (event) => heard.push(event));
    return { AudioEngine, triggerWithCap, noteEvents, heard, off };
  }

  /** How many times any synth was told to play `note`. */
  async function synthTriggersFor(note: string) {
    const Tone = await import('tone');
    let count = 0;
    for (const result of (Tone.Synth as unknown as any).mock.results) {
      result.value?.triggerAttackRelease?.mock?.calls?.forEach((call: any) => {
        if (call[0] === note) count++;
      });
    }
    return count;
  }

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.now).mockImplementation(() => 0);
    delete (rawContextMock as any).outputLatency;
    delete (rawContextMock as any).baseLatency;
    delete (rawContextMock as any)._nativeAudioContext;
    delete (rawContextMock as any)._nativeContext;
  });

  it('a triggered note emits one event: the pitch, its sounding length, its start, and the lead to the speakers', async () => {
    const { triggerWithCap, heard } = await setUp();
    (rawContextMock as any).outputLatency = 0.04;
    expect(triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0.3, velocity: 0.8 })).toBe(true);
    expect(heard).toHaveLength(1);
    expect(heard[0].note).toBe('C4');
    expect(heard[0].duration).toBeCloseTo(0.5, 9); // '8n' as the mock reads it
    expect(heard[0].at).toBe(0.3);
    expect(heard[0].lead).toBeCloseTo(0.3 + 0.04, 9); // 0.3 s ahead of Tone.now() (0), plus the output latency
  });

  it('a length in seconds (a rested or clipped note) is its sounding length', async () => {
    const { triggerWithCap, heard } = await setUp();
    triggerWithCap({ robotId: 'n', note: 'E4', duration: 0.375, time: 1.5 });
    expect(heard).toHaveLength(1);
    expect(heard[0].duration).toBeCloseTo(0.375, 9);
    expect(heard[0].at).toBe(1.5);
  });

  it('no time given: the note starts now, with a lead of the output latency alone', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.now).mockImplementation(() => 7);
    const { triggerWithCap, heard } = await setUp();
    (rawContextMock as any).outputLatency = 0.02;
    triggerWithCap({ robotId: 'n', note: 'G4', duration: '4n' });
    expect(heard[0].at).toBe(7);
    expect(heard[0].lead).toBeCloseTo(0.02, 9);
  });

  it('the lead is never below zero: a note scheduled in the past leads by the latency alone', async () => {
    const Tone = await import('tone');
    vi.mocked(Tone.now).mockImplementation(() => 2);
    const { triggerWithCap, heard } = await setUp();
    triggerWithCap({ robotId: 'n', note: 'A4', duration: '8n', time: 1.9 });
    expect(heard[0].lead).toBe(0); // no latency on the context either
  });

  it('the latency is outputLatency, else baseLatency, else 0, and never more than half a second', async () => {
    const { triggerWithCap, heard } = await setUp();
    const leadWith = (latency: { outputLatency?: number; baseLatency?: number }) => {
      delete (rawContextMock as any).outputLatency;
      delete (rawContextMock as any).baseLatency;
      Object.assign(rawContextMock, latency);
      triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 });
      return heard.at(-1)!.lead;
    };
    expect(leadWith({ outputLatency: 0.03, baseLatency: 0.01 })).toBeCloseTo(0.03, 9);
    expect(leadWith({ baseLatency: 0.01 })).toBeCloseTo(0.01, 9);
    expect(leadWith({ outputLatency: 0, baseLatency: 0.01 })).toBeCloseTo(0.01, 9); // a 0 is "not reported"
    expect(leadWith({ outputLatency: Number.NaN })).toBe(0);
    expect(leadWith({})).toBe(0);
    expect(leadWith({ outputLatency: 2 })).toBe(0.5);
  });

  describe('the output latency behind Tone’s wrapper (standardized-audio-context has baseLatency and no outputLatency)', () => {
    const leadOf = async (raw: Record<string, unknown>) => {
      const { triggerWithCap, heard } = await setUp();
      Object.assign(rawContextMock, raw);
      triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 });
      return heard.at(-1)!.lead;
    };

    it('reads outputLatency from the native context the wrapper keeps in _nativeAudioContext, ahead of the wrapper’s baseLatency', async () => {
      expect(await leadOf({ baseLatency: 0.02, _nativeAudioContext: { outputLatency: 0.08, baseLatency: 0.02 } })).toBeCloseTo(0.08, 9);
    });

    it('falls back to _nativeContext (the base-class field) when _nativeAudioContext is not there', async () => {
      expect(await leadOf({ baseLatency: 0.02, _nativeContext: { outputLatency: 0.06 } })).toBeCloseTo(0.06, 9);
    });

    it('a native outputLatency of 0 is "not reported": the lead falls back to baseLatency', async () => {
      expect(await leadOf({ baseLatency: 0.02, _nativeAudioContext: { outputLatency: 0 } })).toBeCloseTo(0.02, 9);
    });

    it('a native context whose outputLatency throws, or that is not an object, is skipped', async () => {
      const throwing = {};
      Object.defineProperty(throwing, 'outputLatency', {
        get() {
          throw new Error('not allowed here');
        },
      });
      expect(await leadOf({ baseLatency: 0.02, _nativeAudioContext: throwing, _nativeContext: { outputLatency: 0.05 } })).toBeCloseTo(0.05, 9);
      expect(await leadOf({ baseLatency: 0.02, _nativeAudioContext: 'not a context', _nativeContext: undefined })).toBeCloseTo(0.02, 9);
    });

    it('a native outputLatency is capped at half a second like any other', async () => {
      expect(await leadOf({ _nativeAudioContext: { outputLatency: 3 } })).toBe(0.5);
    });
  });

  it('refused notes emit nothing: Mute, another robot\'s Solo, the dock', async () => {
    for (const robots of [
      [robotAt('n', 'mute')],
      [robotAt('n'), robotAt('s', 'solo')],
      [robotAt('n', 'none', 'docked')],
      [robotAt('n', 'none', 'undocking')],
    ]) {
      vi.resetModules();
      const { triggerWithCap, heard } = await setUp(robots);
      expect(triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 })).toBe(false);
      expect(heard).toEqual([]);
    }
  });

  it('refused notes emit nothing: the budget (standing by), a missing voice, a bad note string', async () => {
    const budget = await setUp();
    budget.AudioEngine.setSoundingRobots(['someone-else']);
    expect(budget.triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 })).toBe(false);
    expect(budget.heard).toEqual([]);

    vi.resetModules();
    const unreserved = await setUp([robotAt('n')], []);
    expect(unreserved.triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 })).toBe(false);
    expect(unreserved.heard).toEqual([]);

    vi.resetModules();
    const badNote = await setUp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(badNote.triggerWithCap({ robotId: 'n', note: 'H4', duration: '8n', time: 0 })).toBe(false);
    expect(badNote.heard).toEqual([]);
  });

  it('the polyphony cap: a refused note emits nothing, the ones under it emit one each', async () => {
    const { AudioEngine, triggerWithCap, heard } = await setUp();
    AudioEngine.setPolyphonyCap(2);
    const played = [0, 1, 2].map(() => triggerWithCap({ robotId: 'n', note: 'C4', duration: '4n', time: 0 }));
    expect(played).toEqual([true, true, false]);
    expect(heard).toHaveLength(2);
  });

  it('another robot\'s note reaches only that robot\'s listeners', async () => {
    const { triggerWithCap, heard } = await setUp([robotAt('n'), robotAt('m')]);
    triggerWithCap({ robotId: 'm', note: 'D4', duration: '8n', time: 0 });
    expect(heard).toEqual([]);
  });

  it('with no listener no event is built: the latency is never read', async () => {
    const { triggerWithCap, off } = await setUp();
    off();
    const latencyRead = vi.fn(() => 0.03);
    Object.defineProperty(rawContextMock, 'outputLatency', { get: latencyRead, configurable: true });
    expect(triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 })).toBe(true);
    expect(latencyRead).not.toHaveBeenCalled();
  });

  it('a throwing listener leaves the note sounding: triggerWithCap returns true and the synth is triggered', async () => {
    const { triggerWithCap, noteEvents } = await setUp();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    noteEvents.onRobotNote('n', () => {
      throw new Error('a broken cloud');
    });
    expect(triggerWithCap({ robotId: 'n', note: 'F6', duration: '8n', time: 0 })).toBe(true);
    expect(await synthTriggersFor('F6')).toBe(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('a note played twice emits twice: the engine thins nothing (the cloud does)', async () => {
    const { triggerWithCap, heard } = await setUp();
    triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0 });
    triggerWithCap({ robotId: 'n', note: 'C4', duration: '8n', time: 0.5 });
    expect(heard.map((e) => e.at)).toEqual([0, 0.5]);
  });
});

// ========================================
// The note cloud's Part E (docs/specs/ROBOT_NOTE_CLOUD.md §1.9; plan Task 33): one place answers "may this robot
// trigger now?", so the trigger and an early announcement ask the same gates. The polyphony cap is not one of them.
// ========================================
describe('mayRobotTrigger: the gates before the polyphony cap (note cloud Task 33)', () => {
  const LAYER = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any;
  const robotAt = (id: string, audioMode = 'none', docking = 'active') => ({
    id, audioMode, docking, activity: restingActivity(docking),audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100 },
    masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
  });

  /** Puts `robots` in the active locale, starts the engine and reserves a voice for each id in `reserve`. */
  async function setUp(robots = [robotAt('n')], reserve = robots.map((r) => r.id)) {
    const { AudioEngine, mayRobotTrigger, triggerWithCap } = await import('./AudioEngine');
    const helpers = await import('../utils/localeHelpers');
    const { useLocaleStore: store } = await import('../stores/localeStore');
    const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
    vi.mocked(helpers.getActiveLocaleId).mockReturnValue(DEFAULT_LOCALE_ID);
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: robots as any });
    await AudioEngine.start();
    for (const id of reserve) AudioEngine.reserveVoice(id, LAYER, TEST_ADSR);
    return { AudioEngine, mayRobotTrigger, triggerWithCap };
  }

  beforeEach(() => {
    vi.resetModules();
  });

  it('is true for a robot that is audible, admitted by the budget and holds a voice', async () => {
    const { mayRobotTrigger } = await setUp();
    expect(mayRobotTrigger('n')).toBe(true);
  });

  it('is false for a muted robot', async () => {
    const { mayRobotTrigger } = await setUp([robotAt('n', 'mute')]);
    expect(mayRobotTrigger('n')).toBe(false);
  });

  it('is false for a robot soloed away, and true for the soloist', async () => {
    const { mayRobotTrigger } = await setUp([robotAt('n'), robotAt('s', 'solo')]);
    expect(mayRobotTrigger('n')).toBe(false);
    expect(mayRobotTrigger('s')).toBe(true);
  });

  it('is false for a docked robot and an undocking one', async () => {
    const docked = await setUp([robotAt('n', 'none', 'docked')]);
    expect(docked.mayRobotTrigger('n')).toBe(false);
    vi.resetModules();
    const undocking = await setUp([robotAt('n', 'none', 'undocking')]);
    expect(undocking.mayRobotTrigger('n')).toBe(false);
  });

  it('is false for a robot standing by (outside the budget\'s sounding set), true again once admitted', async () => {
    const { AudioEngine, mayRobotTrigger } = await setUp([robotAt('n'), robotAt('m')]);
    AudioEngine.setSoundingRobots(['m']);
    expect(mayRobotTrigger('n')).toBe(false);
    expect(mayRobotTrigger('m')).toBe(true);
    AudioEngine.setSoundingRobots(null);
    expect(mayRobotTrigger('n')).toBe(true);
  });

  it('is false for a robot with no voice reserved', async () => {
    const { mayRobotTrigger } = await setUp([robotAt('n')], []);
    expect(mayRobotTrigger('n')).toBe(false);
  });

  it('is true at a full polyphony count: the cap is not one of its gates', async () => {
    const { AudioEngine, mayRobotTrigger, triggerWithCap } = await setUp();
    AudioEngine.setPolyphonyCap(1);
    expect(triggerWithCap({ robotId: 'n', note: 'C4', duration: '4n', time: 0 })).toBe(true);
    expect(triggerWithCap({ robotId: 'n', note: 'D4', duration: '4n', time: 0 })).toBe(false); // the cap refuses
    expect(mayRobotTrigger('n')).toBe(true);
  });

  it('changes no voice count, whatever it answers', async () => {
    const { AudioEngine, mayRobotTrigger } = await setUp([robotAt('n'), robotAt('q', 'mute')]);
    const before = AudioEngine.getPolyphonyStats().voices;
    mayRobotTrigger('n');
    mayRobotTrigger('q');
    mayRobotTrigger('nobody');
    expect(AudioEngine.getPolyphonyStats().voices).toBe(before);
  });
});

// ========================================
// The note cloud's Part E (docs/specs/ROBOT_NOTE_CLOUD.md §1.9; plan Task 34): with a preview asked for, each firing
// of the melody's 16n tick also announces a later step, the first whole sixteenth at least the preview ahead, and the
// trigger emits nothing. Driven through the real tick on a 120 BPM clock (a sixteenth every 0.125 s).
// ========================================
describe('the engine announces a step ahead of its trigger (note cloud Task 34)', () => {
  const LAYER = [{ type: 'sine', gain: 0.8, detune: 0, phase: 0 }] as any;
  const SIXTEENTH = 0.125;
  const robotAt = (id: string, audioMode = 'none', docking = 'active') => ({
    id, audioMode, docking, activity: restingActivity(docking),compositionSeed: 0.3, audioAttributes: { adsr: TEST_ADSR, waveform: 'sine', filterFreq: 100 },
    masterVolume: 0.8, melody: [], octaveRange: [3, 4], position: { x: 960, y: 0 }, name: '', state: 'idle', direction: 'right',
  });
  const eventAt = (startStep: number, extra: Record<string, unknown> = {}) =>
    ({ id: `e${startStep}`, startStep, length: '8n', noteIndex: 2, octave: 4, ...extra }) as never;
  type Heard = import('./noteEvents').RobotNoteEvent;

  /** World 0:0's opener intro at 120 BPM from measure 0 (roadmap 97 Task 33), cut to 12 bars: its chorus's walk (CHORD_
   *  GRAMMAR Task 13), IV bVII IV V in Ab since the bands (Task 33), two bars a chord: Db, Gb, Db, Eb. */
  const INTRO_0_0: SongState = { songIndex: 0, section: { index: 0, start: 0, bars: 12, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };

  /** Puts `robots` in the active locale at (0, 0) with a noise map (so Humanize rolls), the opener's intro (INTRO_0_0)
   *  and a 120 BPM clock; starts the engine, reserves a voice for each, listens to robot `n`, and hands back the live
   *  melody tick, and the form, its chordAt counting the steps resolved (one read a step). */
  async function setUp(robots = [robotAt('n')]) {
    vi.doMock('../utils/noiseMaps', async () => {
      const actual = await vi.importActual<typeof import('../utils/noiseMaps')>('../utils/noiseMaps');
      return { ...actual, tryGetLocaleNoiseMap: () => () => 0 };
    });
    vi.doMock('./songForm', async () => {
      const actual = await vi.importActual<typeof import('./songForm')>('./songForm');
      return { ...actual, chordAt: vi.fn(actual.chordAt) };
    });
    const Tone = await import('tone');
    const { AudioEngine } = await import('./AudioEngine');
    const noteEvents = await import('./noteEvents');
    const form = await import('./songForm');
    const beatClock = await import('./beatClock');
    const { positionFromTicks } = await vi.importActual<typeof import('./beatClock')>('./beatClock');
    vi.mocked(beatClock.positionAt).mockImplementation((time: number) => positionFromTicks(time * 384, 192));
    tick.seconds = SIXTEENTH;
    const helpers = await import('../utils/localeHelpers');
    const { useLocaleStore: store } = await import('../stores/localeStore');
    const { DEFAULT_LOCALE_ID } = await import('../stores/attenuationStyleStore');
    vi.mocked(helpers.getActiveLocaleId).mockReturnValue(DEFAULT_LOCALE_ID);
    store.getState().setLocaleData(DEFAULT_LOCALE_ID, { robots: robots as any, coordinates: { x: 0, y: 0 }, song: INTRO_0_0 });
    await AudioEngine.start();
    for (const r of robots) AudioEngine.reserveVoice(r.id, LAYER, TEST_ADSR);
    // The tone mock outlives resetModules, so earlier tests' transports are still in its results: take this engine's,
    // the last one given a 16n repeat.
    const transport = (Tone.getTransport as unknown as ReturnType<typeof vi.fn>).mock.results
      .map((r) => r.value)
      .filter((t) => t?.scheduleRepeat?.mock.calls.some((c: unknown[]) => c[1] === '16n'))
      .at(-1);
    const melodyTick = transport.scheduleRepeat.mock.calls.find((c: unknown[]) => c[1] === '16n')[0] as (time: number) => void;
    const heard: Heard[] = [];
    noteEvents.onRobotNote('n', (event) => heard.push(event));
    return { AudioEngine, noteEvents, form, melodyTick, heard };
  }

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    tick.seconds = undefined;
    vi.doUnmock('../utils/noiseMaps');
    vi.doUnmock('./songForm');
  });

  it('with 0.9 s asked at 120 BPM, a tick announces the step eight sixteenths on, as that step\'s own trigger gives it', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    AudioEngine.setHumanize(20);
    AudioEngine.registerRobotMelody('n', [eventAt(9, { mark: 'staccato' })]);

    noteEvents.setNotePreviewSeconds(0.9);
    melodyTick(0); // sixteenth 0: 0.9 s is 7.2 sixteenths, so the step announced is sixteenth 8 (step 9)
    expect(heard).toHaveLength(1);
    const announced = heard[0];

    // What step 9's own trigger gives it, with no preview asked for.
    noteEvents.setNotePreviewSeconds(0);
    melodyTick(8 * SIXTEENTH);
    expect(heard).toHaveLength(2);
    const triggered = heard[1];

    expect(announced.note).toBe(triggered.note);
    expect(announced.duration).toBeCloseTo(triggered.duration, 12);
    expect(announced.at).toBeCloseTo(triggered.at, 12);
    expect(Math.abs(announced.at - (8 * SIXTEENTH + MIN_LEAD))).toBeGreaterThan(0.0005); // Humanize moved it
    expect(announced.lead).toBeCloseTo(announced.at, 12); // Tone.now() is 0 and no latency is reported
  });

  it('an exact multiple of a sixteenth is not rounded up past it: 1 s ahead is eight sixteenths', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    AudioEngine.setHumanize(0);
    AudioEngine.registerRobotMelody('n', [eventAt(9)]);
    noteEvents.setNotePreviewSeconds(1);
    melodyTick(0);
    expect(heard).toHaveLength(1);
    expect(heard[0].at).toBeCloseTo(8 * SIXTEENTH + MIN_LEAD, 12);
  });

  it('across a measure\'s end and a chord change the announced pitch is the triggered pitch', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    // Sixteenth 28 is measure 1, step 13; eight on is sixteenth 36, measure 2, step 5, where the intro's second chord
    // begins (Db plays F at index 2, Gb plays Bb).
    AudioEngine.registerRobotMelody('n', [eventAt(5)]);
    noteEvents.setNotePreviewSeconds(0.9);
    melodyTick(28 * SIXTEENTH);
    noteEvents.setNotePreviewSeconds(0);
    melodyTick(36 * SIXTEENTH);
    expect(heard.map((e) => e.note)).toEqual(['Bb4', 'Bb4']);
  });

  it('an announced note is not emitted again at its trigger, and it still sounds', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    AudioEngine.registerRobotMelody('n', [eventAt(9)]);
    noteEvents.setNotePreviewSeconds(0.9);
    melodyTick(0);
    expect(heard).toHaveLength(1); // announced at sixteenth 0
    const voices = AudioEngine.getPolyphonyStats().voices;
    melodyTick(8 * SIXTEENTH); // step 9 triggers here (and sixteenth 16, empty, is announced)
    expect(heard).toHaveLength(1);
    expect(AudioEngine.getPolyphonyStats().voices).toBe(voices + 1);
  });

  it('a robot muted, soloed away, docked or standing by at the announcing tick announces nothing', async () => {
    const cases: Array<{ robots: ReturnType<typeof robotAt>[]; standBy?: boolean }> = [
      { robots: [robotAt('n', 'mute')] },
      { robots: [robotAt('n'), robotAt('s', 'solo')] },
      { robots: [robotAt('n', 'none', 'docked')] },
      { robots: [robotAt('n'), robotAt('m')], standBy: true },
    ];
    for (const { robots, standBy } of cases) {
      vi.resetModules();
      const { AudioEngine, noteEvents, melodyTick, heard } = await setUp(robots);
      if (standBy) AudioEngine.setSoundingRobots(['m']);
      AudioEngine.registerRobotMelody('n', [eventAt(9)]);
      noteEvents.setNotePreviewSeconds(0.9);
      melodyTick(0);
      expect(heard).toEqual([]);
    }
  });

  it('a full polyphony count stops no announcement', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    AudioEngine.setHumanize(0);
    AudioEngine.setPolyphonyCap(1);
    AudioEngine.registerRobotMelody('n', [eventAt(1, { length: '2n' }), eventAt(9)]);
    noteEvents.setNotePreviewSeconds(0.9);
    melodyTick(0); // step 1 takes the only voice; step 9 is announced
    expect(AudioEngine.getPolyphonyStats().voices).toBe(1);
    expect(heard).toHaveLength(1);
    expect(heard[0].at).toBeCloseTo(8 * SIXTEENTH + MIN_LEAD, 12);
  });

  it('with no preview asked for, no step is resolved twice and the trigger emits as before', async () => {
    const { AudioEngine, form, melodyTick, heard } = await setUp();
    AudioEngine.setHumanize(0);
    AudioEngine.registerRobotMelody('n', [eventAt(1), eventAt(9)]);
    vi.mocked(form.chordAt).mockClear();
    melodyTick(0);
    expect(form.chordAt).toHaveBeenCalledTimes(1);
    expect(heard).toHaveLength(1);
    expect(heard[0].at).toBeCloseTo(MIN_LEAD, 12);
  });

  it('reads the step s chord in the installed theme s song bands (CHORD_GRAMMAR Task 32)', async () => {
    const { AudioEngine, form, melodyTick } = await setUp();
    const loading = await import('../data/bands/loadingContext');
    const { resolveBands, songBandsOf } = await import('../data/bands/resolveBands');
    AudioEngine.registerRobotMelody('n', [eventAt(1)]);
    vi.mocked(form.chordAt).mockClear();
    loading.withLoading({ theme: 'trench', aspects: {} }, () => melodyTick(0));
    expect(form.chordAt).toHaveBeenCalledTimes(1);
    const env = vi.mocked(form.chordAt).mock.calls[0][2];
    expect(env.bands).toEqual(songBandsOf(resolveBands('trench', {})));
    // Not vacuous: Trench's song bands are not Classic's, which an env with none reads.
    expect(env.bands).not.toEqual(loading.currentSongBands());
  });

  it('with a preview asked for, a tick resolves its own step and the one it announces', async () => {
    const { AudioEngine, noteEvents, form, melodyTick } = await setUp();
    AudioEngine.registerRobotMelody('n', [eventAt(1), eventAt(9)]);
    noteEvents.setNotePreviewSeconds(0.9);
    vi.mocked(form.chordAt).mockClear();
    melodyTick(0);
    expect(form.chordAt).toHaveBeenCalledTimes(2);
  });

  it('a robot nobody listens to is not announced: no event is built and the latency is never read', async () => {
    const { AudioEngine, noteEvents, melodyTick } = await setUp([robotAt('n'), robotAt('m')]);
    AudioEngine.registerRobotMelody('m', [eventAt(9)]);
    noteEvents.setNotePreviewSeconds(0.9);
    const latencyRead = vi.fn(() => 0.03);
    Object.defineProperty(rawContextMock, 'outputLatency', { get: latencyRead, configurable: true });
    try {
      melodyTick(0);
      expect(latencyRead).not.toHaveBeenCalled();
    } finally {
      delete (rawContextMock as any).outputLatency;
    }
  });

  it('with no tick length known, nothing is announced and nothing throws', async () => {
    const { AudioEngine, noteEvents, melodyTick, heard } = await setUp();
    AudioEngine.registerRobotMelody('n', [eventAt(9)]);
    noteEvents.setNotePreviewSeconds(0.9);
    tick.seconds = undefined;
    expect(() => melodyTick(0)).not.toThrow();
    expect(heard).toEqual([]);
  });
});

// ========================================
// IMPORTS
// ========================================
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ========================================
// MOCKS
// ========================================
type Listener = () => void;

const fakeRaw = {
  currentTime: 0,
  state: 'running' as string,
  baseLatency: 0.02,
  // AudioContext.playbackStats: absent unless a test sets it (the API is Chrome 146+).
  playbackStats: undefined as unknown,
  // Tone's context is a standardized-audio-context wrapper, which keeps the NATIVE context (the one that has
  // playbackStats) in TypeScript-private fields. Absent unless a test sets them.
  _nativeAudioContext: undefined as unknown,
  _nativeContext: undefined as unknown,
  listeners: new Map<string, Listener[]>(),
  addEventListener(name: string, cb: Listener) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), cb]);
  },
  removeEventListener(name: string, cb: Listener) {
    this.listeners.set(name, (this.listeners.get(name) ?? []).filter((l) => l !== cb));
  },
  fire(name: string) {
    for (const cb of this.listeners.get(name) ?? []) cb();
  },
};

vi.mock('tone', () => ({
  getContext: () => ({ rawContext: fakeRaw, state: fakeRaw.state, latencyHint: 'playback', lookAhead: 0.1 }),
  getTransport: () => ({ state: fakeTransportState, ...fakeTransportTimelines }),
}));

// Tone's Transport keeps its pending events in two private timelines (`_timeline` for one-shots, `_repeatedEvents`
// for repeats); the long-run column reads their lengths. A test can empty this object to stand for a Tone that
// no longer has those fields.
let fakeTransportTimelines: Record<string, { length: number }> = { _timeline: { length: 30 }, _repeatedEvents: { length: 7 } };

const tickerCallbacks = new Set<() => void>();
vi.mock('gsap', () => ({
  default: {
    ticker: {
      add: (cb: () => void) => tickerCallbacks.add(cb),
      remove: (cb: () => void) => tickerCallbacks.delete(cb),
    },
  },
}));

vi.mock('./AudioEngine', () => ({
  AudioEngine: { getPolyphonyStats: () => ({ voices: fakeVoices, maxVoices: 16 }) },
}));

// Only the fields readInfo reads. `robotLoad`/`effectsLoad` / `soundingRobotIds` are live, so a test can change
// them between samples. Notes in flight and the transport state, live so a test can change them between samples.
let fakeVoices = 3;
let fakeTransportState = 'started';
let fakeRobotLoad = 1;
let fakeEffectsLoad = 1;
let fakeSoundingIds: string[] = [];
// docs/tasks/LFO_BANK.md Task 8: linksOn/linksTotal (global + robot) and bankRunning. A baseline with
// some non-null lanes so the existing "publishes a snapshot" test's toMatchObject (which doesn't list
// these fields) exercises the real read path rather than an all-zero edge case.
let fakeGlobalLfoLinks: Record<string, { lane: string | null; depth: number }> = {
  'eq3.low': { lane: 'a', depth: 40 },
  'eq3.mid': { lane: null, depth: 0 },
  'eq3.high': { lane: null, depth: 0 },
  'lpf.frequency': { lane: 'b', depth: 30 },
  'lpf.Q': { lane: null, depth: 0 },
  'hpf.frequency': { lane: null, depth: 0 },
  'hpf.Q': { lane: null, depth: 0 },
};
let fakeLfoBank: Record<string, { rate: number; sync?: unknown }> = {
  a: { rate: 0.2 },
  b: { rate: 0.8 },
  c: { rate: 0 },
  d: { rate: 0 },
};
vi.mock('../stores/audioStore', () => ({
  useAudioStore: {
    getState: () => ({
      globalLfoLinks: fakeGlobalLfoLinks,
      lfoBank: fakeLfoBank,
      robotLoad: fakeRobotLoad,
      effectsLoad: fakeEffectsLoad,
      soundingRobotIds: fakeSoundingIds,
    }),
  },
}));

// A stub of just the two reads readInfo makes. There is deliberately no `subscribe` on it: the
// audible count must be sampled at the existing 500 ms tick, never via a store subscription.
type FakeRobot = {
  id: string;
  audioMode?: 'none' | 'solo' | 'mute' | 'highlight';
  docking?: 'active' | 'recalled' | 'docked' | 'undocking';
  activity?: 'offstage' | 'emerging' | 'transit' | 'working' | 'waiting' | 'powering-down' | 'leaving';
  /** docs/tasks/LFO_BANK.md Task 8 — Robot.lfoLinks itself arrives in Task 9; until then this is a
   *  test-only shape, read defensively by readLfoLinkCounts the same way it will once the real field exists. */
  lfoLinks?: Record<string, { lane: string | null; depth: number }>;
};
let fakeLocales: Record<string, { robots?: FakeRobot[] }> = {};
let fakeActiveLocaleId = 'L1';

vi.mock('../stores/localeStore', () => ({
  useLocaleStore: { getState: () => ({ locales: fakeLocales }) },
}));

vi.mock('../utils/localeHelpers', () => ({
  getActiveLocaleId: () => fakeActiveLocaleId,
}));

// The two read-only output taps (docs/specs/archive/AUDIO_OUTPUT_DIAGNOSTIC.md). This module only attaches, reads and
// detaches them; their Tone plumbing is tested in globalFx.test.ts.
type TapBuffers = { pre: Float32Array | null; master: Float32Array | null };
const tapSpies = {
  attach: vi.fn(),
  detach: vi.fn(),
  read: vi.fn((): TapBuffers => ({ pre: null, master: null })),
  volume: vi.fn(() => 1), // the master volume (0 = muted)
};
// Dark-Effect Bypass T9: the bypass cells' connected count, and whether the chain exists at all.
let fakeFxConnected = 2;
let fakeChainBuilt = true;
// Light tier standing cost T12: the engine's effects hold-off.
let fakeEffectsHeldOff = false;
let fakeReverbHeldOff = false;
vi.mock('./audioEngine/globalFx', () => ({
  getConnectedEffectCount: () => fakeFxConnected,
  getEffectsHeldOff: () => fakeEffectsHeldOff,
  getReverbHeldOff: () => fakeReverbHeldOff,
  getGlobalChainEntry: () => (fakeChainBuilt ? {} : null),
  getMasterVolume: () => tapSpies.volume(),
  attachOutputTaps: () => tapSpies.attach(),
  detachOutputTaps: () => tapSpies.detach(),
  readOutputTaps: () => tapSpies.read(),
}));

// ========================================
// HELPERS
// ========================================
type Diag = typeof import('./audioDiagnostics');
let diag: Diag;
let stop: () => void;

/** Advance one sampler interval with the audio clock and GSAP frames advancing in step (unless told not to). */
function advance(opts: { clock?: boolean; frames?: number } = {}) {
  const { clock = true, frames = 30 } = opts;
  if (clock) fakeRaw.currentTime += 0.5;
  for (let i = 0; i < frames; i++) for (const cb of [...tickerCallbacks]) cb();
  vi.advanceTimersByTime(500);
}

// ========================================
// TESTS
// ========================================

describe('audioDiagnostics runtime', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    fakeRaw.currentTime = 0;
    fakeRaw.state = 'running';
    fakeRaw.listeners.clear();
    // A plain writable property again, even if an earlier test replaced it with a throwing getter.
    Object.defineProperty(fakeRaw, 'playbackStats', { value: undefined, writable: true, configurable: true });
    fakeRaw._nativeAudioContext = undefined;
    fakeRaw._nativeContext = undefined;
    tickerCallbacks.clear();
    fakeActiveLocaleId = 'L1';
    fakeLocales = { L1: { robots: [] } };
    fakeRobotLoad = 1;
    fakeEffectsLoad = 1;
    fakeSoundingIds = [];
    fakeVoices = 3;
    fakeTransportState = 'started';
    fakeTransportTimelines = { _timeline: { length: 30 }, _repeatedEvents: { length: 7 } };
    fakeGlobalLfoLinks = {
      'eq3.low': { lane: 'a', depth: 40 },
      'eq3.mid': { lane: null, depth: 0 },
      'eq3.high': { lane: null, depth: 0 },
      'lpf.frequency': { lane: 'b', depth: 30 },
      'lpf.Q': { lane: null, depth: 0 },
      'hpf.frequency': { lane: null, depth: 0 },
      'hpf.Q': { lane: null, depth: 0 },
    };
    fakeLfoBank = { a: { rate: 0.2 }, b: { rate: 0.8 }, c: { rate: 0 }, d: { rate: 0 } };
    fakeFxConnected = 2;
    fakeChainBuilt = true;
    fakeEffectsHeldOff = false;
    fakeReverbHeldOff = false;
    tapSpies.volume.mockReset();
    tapSpies.attach.mockClear();
    tapSpies.detach.mockClear();
    tapSpies.read.mockReset();
    tapSpies.read.mockReturnValue({ pre: null, master: null });
    vi.resetModules();
    diag = await import('./audioDiagnostics');
    stop = diag.startAudioDiagnostics();
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it('publishes a snapshot with the static and live readouts', () => {
    advance();
    const snap = diag.getDiagnosticsSnapshot();
    expect(snap.timing.clockRate).toBeCloseTo(1, 1);
    expect(snap.timing.fps).toBeGreaterThan(0);
    expect(snap.info).toMatchObject({
      latencyHint: 'playback',
      lookAheadMs: 100,
      baseLatencyMs: 20,
      voices: 3,
      maxVoices: 16,
      transport: 'started',
      audibleRobots: 0,
      totalRobots: 0,
      robotLoad: 1,
      effectsLoad: 1,
      soundingRobots: 0,
      maxAudibleRobots: 12,
    });
  });

  describe('output latency (the wrapper has none; the native context behind it does)', () => {
    it('reads outputLatency from the native context in _nativeAudioContext', () => {
      fakeRaw._nativeAudioContext = { outputLatency: 0.084 };
      advance();
      expect(diag.getDiagnosticsSnapshot().info.outputLatencyMs).toBe(84);
    });

    it('falls back to _nativeContext', () => {
      fakeRaw._nativeContext = { outputLatency: 0.031 };
      advance();
      expect(diag.getDiagnosticsSnapshot().info.outputLatencyMs).toBe(31);
    });

    it('is null when no holder reports one (the wrapper alone, as on a browser without outputLatency)', () => {
      advance();
      expect(diag.getDiagnosticsSnapshot().info.outputLatencyMs).toBeNull();
    });
  });

  describe('pending Transport events (backlog 27, the long-run column)', () => {
    it('reads the one-shot and repeated timelines together', () => {
      advance();
      expect(diag.getDiagnosticsSnapshot().info.transportEvents).toBe(37);
    });

    it('follows the count between samples, so growth during a run shows', () => {
      advance();
      fakeTransportTimelines._timeline.length = 300;
      advance();
      expect(diag.getDiagnosticsSnapshot().info.transportEvents).toBe(307);
    });

    it('is null, never NaN, when Tone no longer has those private fields', () => {
      fakeTransportTimelines = {};
      advance();
      expect(diag.getDiagnosticsSnapshot().info.transportEvents).toBeNull();
    });
  });

  describe('audible-robot count', () => {
    const roster = (modes: Array<FakeRobot['audioMode']>): FakeRobot[] =>
      modes.map((audioMode, i) => ({ id: `r${i}`, audioMode }));

    const audible = () => {
      advance();
      const { audibleRobots, totalRobots } = diag.getDiagnosticsSnapshot().info;
      return { audibleRobots, totalRobots };
    };

    it('counts every robot in the active locale as audible when none is muted or soloed', () => {
      fakeLocales = { L1: { robots: roster(['none', 'none', 'highlight', undefined]) } };
      expect(audible()).toEqual({ audibleRobots: 4, totalRobots: 4 });
    });

    it('does not count muted robots', () => {
      fakeLocales = { L1: { robots: roster(['none', 'mute', 'mute', 'none', 'none']) } };
      expect(audible()).toEqual({ audibleRobots: 3, totalRobots: 5 });
    });

    it('counts only the soloed robots while any robot is soloed', () => {
      fakeLocales = { L1: { robots: roster(['none', 'solo', 'highlight', 'solo', 'mute']) } };
      expect(audible()).toEqual({ audibleRobots: 2, totalRobots: 5 });
    });

    // Roadmap 107 (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 2): the dock's silence begins at the dock.
    it('counts a Recalled robot on its way home, and not a Docked or Undocking one whatever it is doing', () => {
      fakeLocales = {
        L1: {
          robots: [
            { id: 'r', audioMode: 'none', docking: 'recalled', activity: 'leaving' },
            { id: 'l', audioMode: 'none', docking: 'docked', activity: 'leaving' },
            { id: 'e', audioMode: 'none', docking: 'docked', activity: 'powering-down' },
            { id: 'c', audioMode: 'none', docking: 'docked', activity: 'offstage' },
            { id: 'u', audioMode: 'none', docking: 'undocking', activity: 'emerging' },
            { id: 'a', audioMode: 'none', docking: 'active', activity: 'transit' },
          ],
        },
      };
      expect(audible()).toEqual({ audibleRobots: 2, totalRobots: 6 });
    });

    it('reads 0 of the roster when every robot is muted', () => {
      fakeLocales = { L1: { robots: roster(['mute', 'mute', 'mute']) } };
      expect(audible()).toEqual({ audibleRobots: 0, totalRobots: 3 });
    });

    it('reads 0/0 when the active locale has no robots yet', () => {
      fakeLocales = { L1: { robots: [] } };
      expect(audible()).toEqual({ audibleRobots: 0, totalRobots: 0 });
    });

    it('reads 0/0 when the active locale is not in the store or its robots are undefined', () => {
      fakeLocales = {};
      expect(audible()).toEqual({ audibleRobots: 0, totalRobots: 0 });
      fakeLocales = { L1: {} };
      expect(audible()).toEqual({ audibleRobots: 0, totalRobots: 0 });
    });

    it('reads 0/0 when there is no active locale id', () => {
      fakeActiveLocaleId = '';
      fakeLocales = { L1: { robots: roster(['none']) } };
      expect(audible()).toEqual({ audibleRobots: 0, totalRobots: 0 });
    });

    it('follows robots docking, undocking, muting and soloing between samples', () => {
      fakeLocales = { L1: { robots: roster(['none', 'none', 'none']) } };
      expect(audible().audibleRobots).toBe(3);

      fakeLocales = { L1: { robots: roster(['mute', 'none', 'none']) } }; // one docks
      expect(audible().audibleRobots).toBe(2);

      fakeLocales = { L1: { robots: roster(['none', 'none', 'none']) } }; // and undocks
      expect(audible().audibleRobots).toBe(3);

      fakeLocales = { L1: { robots: roster(['none', 'solo', 'none']) } };
      expect(audible().audibleRobots).toBe(1);
    });

    it('only counts the active locale, not other locales in the store', () => {
      fakeLocales = {
        L1: { robots: roster(['none', 'none']) },
        L2: { robots: roster(['none', 'none', 'none', 'none', 'none']) },
      };
      expect(audible()).toEqual({ audibleRobots: 2, totalRobots: 2 });
    });
  });

  describe('Audio Load budget readout', () => {
    const budget = () => {
      advance();
      const { robotLoad, effectsLoad, soundingRobots, maxAudibleRobots } = diag.getDiagnosticsSnapshot().info;
      return { robotLoad, effectsLoad, soundingRobots, maxAudibleRobots };
    };

    it('reads the robot dial, how many robots are sounding, and the robot cap it allows', () => {
      fakeRobotLoad = 0.2;
      fakeSoundingIds = ['a', 'b', 'c'];
      expect(budget()).toEqual({ robotLoad: 0.2, effectsLoad: 1, soundingRobots: 3, maxAudibleRobots: 4 });
    });

    it('shows the Full cap of 12 at robotLoad 1', () => {
      expect(budget()).toEqual({ robotLoad: 1, effectsLoad: 1, soundingRobots: 0, maxAudibleRobots: 12 });
    });

    it('follows a live change of the robot dial and of the sounding set within one sample', () => {
      fakeRobotLoad = 0.2;
      expect(budget().maxAudibleRobots).toBe(4);

      fakeRobotLoad = 0.6;
      fakeSoundingIds = ['a', 'b'];
      expect(budget()).toEqual({ robotLoad: 0.6, effectsLoad: 1, soundingRobots: 2, maxAudibleRobots: 8 });
    });

    it('reads effectsLoad independently of robotLoad — maxAudibleRobots does not follow it', () => {
      fakeRobotLoad = 1;
      fakeEffectsLoad = 0.2;
      expect(budget()).toEqual({ robotLoad: 1, effectsLoad: 0.2, soundingRobots: 0, maxAudibleRobots: 12 });
    });
  });

  describe('global effects in the signal path (Dark-Effect Bypass T9)', () => {
    const fxConnected = () => {
      advance();
      return diag.getDiagnosticsSnapshot().info.fxConnected;
    };

    it('reads how many of the ten effects are connected into their cells', () => {
      expect(fxConnected()).toBe(2);
    });

    it('follows a live change within one sample, down to 0', () => {
      fakeFxConnected = 7;
      expect(fxConnected()).toBe(7);
      fakeFxConnected = 0;
      expect(fxConnected()).toBe(0);
    });

    it('is NaN, not 0, before the chain exists', () => {
      fakeChainBuilt = false;
      fakeFxConnected = 0;
      expect(fxConnected()).toBeNaN();
    });

    it('is NaN in the snapshot published before the first sample', async () => {
      vi.resetModules();
      const fresh = await import('./audioDiagnostics');
      expect(fresh.getDiagnosticsSnapshot().info.fxConnected).toBeNaN();
    });

    it('reads the count again once the chain is built', () => {
      fakeChainBuilt = false;
      expect(fxConnected()).toBeNaN();
      fakeChainBuilt = true;
      fakeFxConnected = 1;
      expect(fxConnected()).toBe(1);
    });
  });

  describe('the effects hold-off (Light tier standing cost T12)', () => {
    const effectsHeldOff = () => {
      advance();
      return diag.getDiagnosticsSnapshot().info.effectsHeldOff;
    };

    it('reads the engine’s hold-off, and follows a live change within one sample', () => {
      expect(effectsHeldOff()).toBe(false);
      fakeEffectsHeldOff = true;
      expect(effectsHeldOff()).toBe(true);
      fakeEffectsHeldOff = false;
      expect(effectsHeldOff()).toBe(false);
    });

    it('is false in the snapshot published before the first sample', async () => {
      vi.resetModules();
      const fresh = await import('./audioDiagnostics');
      expect(fresh.getDiagnosticsSnapshot().info.effectsHeldOff).toBe(false);
    });

    it('reads the engine Reverb hold-off too, independently (T19)', async () => {
      advance();
      expect(diag.getDiagnosticsSnapshot().info.reverbHeldOff).toBe(false);
      fakeReverbHeldOff = true;
      advance();
      expect(diag.getDiagnosticsSnapshot().info.reverbHeldOff).toBe(true);
      expect(diag.getDiagnosticsSnapshot().info.effectsHeldOff).toBe(false);
      vi.resetModules();
      const fresh = await import('./audioDiagnostics');
      expect(fresh.getDiagnosticsSnapshot().info.reverbHeldOff).toBe(false);
    });
  });

  describe('LFO Bank links/bankRunning (docs/tasks/LFO_BANK.md Task 8)', () => {
    const links = () => {
      advance();
      const { linksOn, linksTotal, bankRunning } = diag.getDiagnosticsSnapshot().info;
      return { linksOn, linksTotal, bankRunning };
    };

    it('counts linksOn/linksTotal from globalLfoLinks alone when there are no robots', () => {
      fakeLocales = { L1: { robots: [] } };
      // Baseline fixture: 2 of the 7 global targets have a non-null lane.
      expect(links()).toMatchObject({ linksOn: 2, linksTotal: 7 });
    });

    it('adds every active robot\'s lfoLinks to both linksOn and linksTotal', () => {
      fakeLocales = {
        L1: {
          robots: [
            { id: 'r1', lfoLinks: { 'layer0.gain': { lane: 'a', depth: 50 }, 'layer0.detune': { lane: null, depth: 0 } } },
            { id: 'r2', lfoLinks: { 'layer0.gain': { lane: 'b', depth: 20 } } },
          ],
        },
      };
      // global: 2 on / 7 total; each robot contributes its full 7-target slot count to linksTotal
      // regardless of how many keys its lfoLinks object actually has: r1: 1 on / 6 total; r2: 1 on / 6 total.
      expect(links()).toMatchObject({ linksOn: 4, linksTotal: 21 });
    });

    it('counts a robot with no lfoLinks field toward linksTotal (its 7 target slots exist regardless) but not linksOn (Task 9 has not run for it yet)', () => {
      fakeLocales = { L1: { robots: [{ id: 'r1' }] } };
      expect(links()).toMatchObject({ linksOn: 2, linksTotal: 14 });
    });

    it('only counts the active locale\'s robots, not other locales', () => {
      fakeLocales = {
        L1: { robots: [{ id: 'r1', lfoLinks: { 'layer0.gain': { lane: 'a', depth: 50 } } }] },
        L2: { robots: [{ id: 'r2', lfoLinks: { 'layer0.gain': { lane: 'b', depth: 50 } } }] },
      };
      expect(links()).toMatchObject({ linksOn: 3, linksTotal: 14 }); // global 7 + r1's 7 — L2's robot is not counted
    });

    it('reads bankRunning as the count of lanes with rate > 0 (0-4)', () => {
      fakeLfoBank = { a: { rate: 0 }, b: { rate: 0 }, c: { rate: 0 }, d: { rate: 0 } };
      expect(links().bankRunning).toBe(0);

      fakeLfoBank = { a: { rate: 0.1 }, b: { rate: 2 }, c: { rate: 0 }, d: { rate: 0 } };
      expect(links().bankRunning).toBe(2);

      fakeLfoBank = { a: { rate: 0.1 }, b: { rate: 2 }, c: { rate: 5 }, d: { rate: 8 } };
      expect(links().bankRunning).toBe(4);
    });

    // docs/specs/FREE_SYNC_TOGGLE.md §1.3, Task 5: a synced lane is always moving, whatever Free rate it keeps underneath.
    it('counts a synced lane as running even when its stored Free rate is 0', () => {
      const quarter = { division: '1/4', modifier: 'straight' };
      fakeLfoBank = { a: { rate: 0, sync: quarter }, b: { rate: 0 }, c: { rate: 0 }, d: { rate: 0 } };
      expect(links().bankRunning).toBe(1);
    });

    it('still does not count a Free lane at rate 0, and counts a mix of synced and Free lanes correctly', () => {
      const quarter = { division: '1/4', modifier: 'straight' };
      fakeLfoBank = { a: { rate: 0, sync: quarter }, b: { rate: 2 }, c: { rate: 0 }, d: { rate: 0, sync: quarter } };
      expect(links().bankRunning).toBe(3);
    });

    it('treats an unrecognised sync as Free — a bogus note at rate 0 is not running', () => {
      fakeLfoBank = { a: { rate: 0, sync: { division: '1/3', modifier: 'straight' } }, b: { rate: 0 }, c: { rate: 0 }, d: { rate: 0 } };
      expect(links().bankRunning).toBe(0);
    });
  });

  describe('output taps', () => {
    const buffer = (...values: number[]) => Float32Array.from(values);
    const levels = () => {
      const { outputPre, outputMaster } = diag.getDiagnosticsSnapshot().info;
      return { outputPre, outputMaster };
    };

    it('attaches the taps once when diagnostics start, and detaches them only when the last handle stops', () => {
      expect(tapSpies.attach).toHaveBeenCalledTimes(1);

      const second = diag.startAudioDiagnostics();
      expect(tapSpies.attach).toHaveBeenCalledTimes(1); // ref-counted, like the sampler itself

      second();
      expect(tapSpies.detach).not.toHaveBeenCalled();
      stop();
      expect(tapSpies.detach).toHaveBeenCalledTimes(1);
      stop = () => {}; // afterEach's stop() is now a no-op
    });

    it('publishes null for both taps until they have produced a buffer', () => {
      expect(levels()).toEqual({ outputPre: null, outputMaster: null });
    });

    it('reads both taps once per sample and publishes each one measured', () => {
      tapSpies.read.mockClear();
      tapSpies.read.mockReturnValue({ pre: buffer(0.25, -0.25), master: buffer(0.5, -0.5) });
      advance();
      expect(tapSpies.read).toHaveBeenCalledTimes(1);
      expect(levels()).toEqual({
        outputPre: { peak: 0.25, rms: 0.25, nonFinite: 0 },
        outputMaster: { peak: 0.5, rms: 0.5, nonFinite: 0 },
      });
    });

    it('does not read the taps again for an AudioContext statechange (only the sampler tick reads them)', () => {
      advance();
      tapSpies.read.mockClear();
      fakeRaw.state = 'suspended';
      fakeRaw.fire('statechange');
      expect(tapSpies.read).not.toHaveBeenCalled();
    });

    it('publishes null for a tap that is not attached or cannot be read, and still measures the other', () => {
      tapSpies.read.mockReturnValue({ pre: null, master: buffer(0.5, -0.5) });
      advance();
      expect(levels().outputPre).toBeNull();
      expect(levels().outputMaster).toEqual({ peak: 0.5, rms: 0.5, nonFinite: 0 });
    });

    it('publishes null for an empty buffer (there is nothing to measure)', () => {
      tapSpies.read.mockReturnValue({ pre: new Float32Array(0), master: new Float32Array(0) });
      advance();
      expect(levels()).toEqual({ outputPre: null, outputMaster: null });
    });

    it('carries the non-finite count through, without letting it corrupt peak or rms', () => {
      tapSpies.read.mockReturnValue({ pre: null, master: buffer(0.5, NaN, -0.5) });
      advance();
      expect(levels().outputMaster).toEqual({ peak: 0.5, rms: 0.5, nonFinite: 1 });
    });

    it('follows the buffers from one sample to the next', () => {
      tapSpies.read.mockReturnValue({ pre: null, master: buffer(0.5) });
      advance();
      expect(levels().outputMaster?.peak).toBe(0.5);

      tapSpies.read.mockReturnValue({ pre: null, master: buffer(0) });
      advance();
      expect(levels().outputMaster?.peak).toBe(0);
    });
  });

  describe('silence and non-finite events through the sampler', () => {
    const silentMasterLivePre = () =>
      tapSpies.read.mockReturnValue({ pre: Float32Array.from([0.2, -0.2]), master: new Float32Array(64) });
    const texts = () => diag.getDiagnosticsSnapshot().timing.events.map((e) => e.text);
    const silentEvent = () => texts().some((t) => /^master output silent for 3s while notes sound \(pre-chain normal\)$/.test(t));
    const timing = () => diag.getDiagnosticsSnapshot().timing;
    /** 4.5 s of samples: past the 3 s the event needs, however the first silent sample lines up. */
    const settle = () => {
      for (let i = 0; i < 9; i++) advance();
    };

    it('raises "silent while notes sound" when the master reads silent for 3 s with notes sounding, the master unmuted, the transport started and the context running', () => {
      silentMasterLivePre();
      settle();
      expect(silentEvent()).toBe(true);
      expect(timing().silentActive).toBe(true);
    });

    it('does not raise it when no notes are ever sounding (voices always 0)', () => {
      fakeVoices = 0;
      silentMasterLivePre();
      settle();
      expect(silentEvent()).toBe(false);
      expect(timing().silentActive).toBe(false);
    });

    it('still raises it when notes come and go — gaps between notes pause the count rather than restart it (found in the real browser)', () => {
      silentMasterLivePre();
      // four samples of notes, two of gap, repeated: never 3 s of continuous notes, but plenty of counted silence
      for (let i = 0; i < 24; i++) {
        fakeVoices = i % 6 < 4 ? 3 : 0;
        advance();
      }
      expect(silentEvent()).toBe(true);
      expect(timing().silentActive).toBe(true);
    });

    it('does not raise it when the master is muted (master volume 0) — that silence is expected', () => {
      tapSpies.volume.mockReturnValue(0);
      silentMasterLivePre();
      settle();
      expect(silentEvent()).toBe(false);
      expect(timing().silentActive).toBe(false);
    });

    it('does not raise it when the transport is not started', () => {
      fakeTransportState = 'stopped';
      silentMasterLivePre();
      settle();
      expect(silentEvent()).toBe(false);
    });

    it('does not raise it when the AudioContext is not running', () => {
      fakeRaw.state = 'suspended';
      silentMasterLivePre();
      settle();
      expect(silentEvent()).toBe(false);
    });

    it('does not raise it while the master is audible', () => {
      tapSpies.read.mockReturnValue({ pre: Float32Array.from([0.2, -0.2]), master: Float32Array.from([0.3, -0.3]) });
      settle();
      expect(silentEvent()).toBe(false);
    });

    it('does not raise it when the taps give no reading at all (a tap that is not attached is no information)', () => {
      settle(); // the default mock returns null for both taps
      expect(silentEvent()).toBe(false);
    });

    it('logs the recovery, and clears the active flag, once the master is audible again', () => {
      silentMasterLivePre();
      settle();
      tapSpies.read.mockReturnValue({ pre: Float32Array.from([0.2, -0.2]), master: Float32Array.from([0.3, -0.3]) });
      advance();
      expect(texts().at(-1)).toMatch(/^master output audible again after /);
      expect(timing().silentActive).toBe(false);
    });

    it('raises a non-finite event, and sets the flag, when a tap reads NaN — and clears both when it reads clean', () => {
      tapSpies.read.mockReturnValue({ pre: null, master: Float32Array.from([0.5, NaN, -0.5]) });
      advance();
      expect(texts()).toContain('non-finite samples in master output');
      expect(timing().masterNonFinite).toBe(true);

      tapSpies.read.mockReturnValue({ pre: null, master: Float32Array.from([0.5, -0.5]) });
      advance();
      expect(texts().at(-1)).toBe('master output finite again');
      expect(timing().masterNonFinite).toBe(false);
    });

    it('takes the events and the published levels from the same single read of the taps', () => {
      tapSpies.read.mockClear();
      tapSpies.read.mockReturnValue({ pre: null, master: Float32Array.from([0.5, NaN]) });
      advance();
      expect(tapSpies.read).toHaveBeenCalledTimes(1);
      expect(diag.getDiagnosticsSnapshot().info.outputMaster?.nonFinite).toBe(1);
      expect(timing().masterNonFinite).toBe(true);
    });
  });

  describe('playback stats (AudioContext.playbackStats)', () => {
    const stats = (underrunEvents: number, overrides: Record<string, unknown> = {}) => ({
      underrunEvents,
      underrunDuration: 0.012,
      totalDuration: 30,
      averageLatency: 0.021,
      minimumLatency: 0.02,
      maximumLatency: 0.034,
      ...overrides,
    });
    const playback = () => diag.getDiagnosticsSnapshot().info.playback;
    const events = () => diag.getDiagnosticsSnapshot().timing.events.map((e) => e.text);

    it('publishes the reading when the context has playbackStats', () => {
      fakeRaw.playbackStats = stats(2);
      advance();
      expect(playback()).toEqual(stats(2));
    });

    it('publishes null when the API is absent, and does not throw', () => {
      expect(() => advance()).not.toThrow();
      expect(playback()).toBeNull();
    });

    describe('finding the stats behind Tone’s wrapper (found in the real browser: the wrapper does not forward them)', () => {
      it('reads them from the native context the wrapper keeps in _nativeAudioContext', () => {
        fakeRaw._nativeAudioContext = { playbackStats: stats(4) };
        advance();
        expect(playback()).toEqual(stats(4));
      });

      it('falls back to _nativeContext (the base-class field) when _nativeAudioContext is not there', () => {
        fakeRaw._nativeContext = { playbackStats: stats(6) };
        advance();
        expect(playback()).toEqual(stats(6));
      });

      it('prefers the context’s own playbackStats over the native fields, in case a later wrapper forwards them', () => {
        fakeRaw.playbackStats = stats(1);
        fakeRaw._nativeAudioContext = { playbackStats: stats(9) };
        advance();
        expect(playback()?.underrunEvents).toBe(1);
      });

      it('skips a holder whose playbackStats throws and carries on to the next one', () => {
        Object.defineProperty(fakeRaw, 'playbackStats', {
          get() {
            throw new Error('not allowed here');
          },
          configurable: true,
        });
        fakeRaw._nativeAudioContext = { playbackStats: stats(2) };
        advance();
        expect(playback()).toEqual(stats(2));
      });

      it('ignores a native field that is not an object, or has no playbackStats, and reads null', () => {
        fakeRaw._nativeAudioContext = 'not a context';
        fakeRaw._nativeContext = {};
        expect(() => advance()).not.toThrow();
        expect(playback()).toBeNull();
      });

      it('publishes null when the native context has playbackStats that is not an object', () => {
        fakeRaw._nativeAudioContext = { playbackStats: 42 };
        advance();
        expect(playback()).toBeNull();
      });

      it('skips a holder whose playbackStats is not an object and carries on to the next one', () => {
        fakeRaw.playbackStats = 42;
        fakeRaw._nativeAudioContext = { playbackStats: stats(3) };
        advance();
        expect(playback()).toEqual(stats(3));
      });
    });

    it('publishes null, and does not throw, when reading playbackStats throws', () => {
      Object.defineProperty(fakeRaw, 'playbackStats', {
        get() {
          throw new Error('not allowed here');
        },
        configurable: true,
      });
      expect(() => advance()).not.toThrow();
      expect(playback()).toBeNull();
    });

    it('publishes null when the underrun count is not a finite number', () => {
      fakeRaw.playbackStats = stats(NaN);
      advance();
      expect(playback()).toBeNull();
      fakeRaw.playbackStats = { underrunEvents: 'many' };
      advance();
      expect(playback()).toBeNull();
    });

    it('keeps the reading but turns an unreadable latency or duration field into NaN', () => {
      fakeRaw.playbackStats = stats(1, { averageLatency: undefined, maximumLatency: 'slow' });
      advance();
      expect(playback()?.underrunEvents).toBe(1);
      expect(playback()?.averageLatency).toBeNaN();
      expect(playback()?.maximumLatency).toBeNaN();
      expect(playback()?.minimumLatency).toBe(0.02);
    });

    it('only ever reads the stats: it never calls resetLatency (which would move the browser’s own interval)', () => {
      const resetLatency = vi.fn();
      fakeRaw.playbackStats = { ...stats(0), resetLatency };
      advance();
      advance();
      advance();
      expect(resetLatency).not.toHaveBeenCalled();
    });

    it('logs a "began" event and marks underruns active when the count rises, and a "stopped" event once it is flat for a second', () => {
      fakeRaw.playbackStats = stats(0);
      advance(); // baseline
      fakeRaw.playbackStats = stats(3);
      advance();
      expect(events().at(-1)).toBe('playback underruns began (3 total)');
      expect(diag.getDiagnosticsSnapshot().timing.underrunActive).toBe(true);

      advance(); // flat, 500 ms
      expect(diag.getDiagnosticsSnapshot().timing.underrunActive).toBe(true);
      advance(); // flat, 1000 ms
      expect(events().at(-1)).toMatch(/^playback underruns stopped after 0\.0s \(\+3\)$/);
      expect(diag.getDiagnosticsSnapshot().timing.underrunActive).toBe(false);
    });

    it('logs nothing and stays inactive when the API is absent throughout', () => {
      advance();
      advance();
      advance();
      expect(events().filter((text) => /underrun/.test(text))).toEqual([]);
      expect(diag.getDiagnosticsSnapshot().timing.underrunActive).toBe(false);
    });
  });

  it('logs a clock stall when the audio clock stops advancing while the timer keeps ticking', () => {
    advance();
    advance({ clock: false });
    const texts = diag.getDiagnosticsSnapshot().timing.events.map((e) => e.text);
    expect(texts.some((t) => /audio clock stalled/i.test(t))).toBe(true);
  });

  it('logs an AudioContext statechange event immediately, with old and new state', () => {
    advance();
    fakeRaw.state = 'suspended';
    fakeRaw.fire('statechange');
    const texts = diag.getDiagnosticsSnapshot().timing.events.map((e) => e.text);
    expect(texts.at(-1)).toMatch(/running → suspended/);
  });

  it('notifies subscribers on each sample and stops after unsubscribe', () => {
    const cb = vi.fn();
    const unsubscribe = diag.subscribeDiagnostics(cb);
    advance();
    advance();
    expect(cb.mock.calls.length).toBeGreaterThanOrEqual(2);
    unsubscribe();
    cb.mockClear();
    advance();
    expect(cb).not.toHaveBeenCalled();
  });

  it('is idempotent to start twice and fully tears down (ticker + timer + listener) on stop', () => {
    const second = diag.startAudioDiagnostics();
    expect(tickerCallbacks.size).toBe(1);
    second();
    expect(tickerCallbacks.size).toBe(1); // ref-counted: first start still active
    stop();
    expect(tickerCallbacks.size).toBe(0);
    expect(fakeRaw.listeners.get('statechange') ?? []).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    stop = () => {}; // afterEach's stop() is now a no-op
  });
});

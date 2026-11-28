import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { GLOBAL_LFO_TARGET_IDS, LFO_LANE_IDS } from '../types/lfo';
import { resolveDelayTimeSeconds, resolveLaneForEngine, resolveSyncedRateHz } from '../utils/tempoSync';
import { PEDAL_RATE_RANGE_HZ } from '../types/globalAudio';
import { isNoteValue } from '../data/noteValues';

// Ensure AudioEngine is mocked before importing the store so the module's
// import of AudioEngine receives the mock. The store now calls the full
// global-FX setter surface (Task 6), not just setBPM — keep this mock's
// shape matching what audioStore.ts actually depends on.
vi.mock('../engine/AudioEngine', () => ({
  AudioEngine: {
    setBPM: vi.fn(),
    setGlobalCompressor: vi.fn(),
    setGlobalEQ: vi.fn(),
    setGlobalFilterLPF: vi.fn(),
    setGlobalFilterHPF: vi.fn(),
    setGlobalLimiter: vi.fn(),
    setGlobalDelay: vi.fn(),
    setGlobalReverb: vi.fn(),
    setGlobalDistortion: vi.fn(),
    setGlobalChebyshev: vi.fn(),
    setGlobalBitCrusher: vi.fn(),
    setGlobalAutoWah: vi.fn(),
    setGlobalPhaser: vi.fn(),
    setGlobalChorus: vi.fn(),
    setGlobalTremolo: vi.fn(),
    setGlobalVibrato: vi.fn(),
    setGlobalFrequencyShifter: vi.fn(),
    setGlobalStereoWidener: vi.fn(),
    setMasterVolume: vi.fn(),
    setHumanize: vi.fn(),
    setTuneAmount: vi.fn(),
  },
}));

// audioStore.ts imports wireGlobalFxChain directly from globalFx.ts (Task 9) —
// no circular-import risk here since globalFx.ts has zero store-layer imports.
vi.mock('../engine/audioEngine/globalFx', () => ({
  wireGlobalFxChain: vi.fn(),
}));

// Whether the engine's LFO Bank is primed (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R2): false by default, as before
// the first power-on; a test sets it true to stand for a bank AudioEngine.start() has built.
const bankPrimed = vi.hoisted(() => ({ value: false }));

// The LFO Bank engine (docs/tasks/LFO_BANK.md Task 7).
vi.mock('../engine/lfoEngine', () => ({
  lfoEngine: {
    isBankPrimed: vi.fn(() => bankPrimed.value),
    primeLfoBank: vi.fn(),
    setBankShape: vi.fn(),
    setBankRate: vi.fn(),
    setBankRateDrift: vi.fn(),
    setBankDepthDrift: vi.fn(),
    getBankSettings: vi.fn(),
    linkTarget: vi.fn(() => true),
    unlinkTarget: vi.fn(),
    disposeRobotLinks: vi.fn(),
    setDriftEnabled: vi.fn(),
    setFilterLinksEnabled: vi.fn(),
  },
}));

// Whether the AudioContext is running (roadmap 17.2.8): false by default, as at module load before any
// user gesture; a test sets it true to stand for a powered-on engine, false with the bank primed for a pause.
const engineRunning = vi.hoisted(() => ({ value: false }));
vi.mock('../engine/lfoShared', () => ({ isAudioContextRunning: () => engineRunning.value }));

describe('useAudioStore - setBPM', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('updates store bpm and delegates to AudioEngine.setBPM', async () => {
    // Import after mock so the store picks up the mocked AudioEngine
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');

    const initial = useAudioStore.getState().bpm;
    expect(typeof initial).toBe('number');

    // Call setter
    useAudioStore.getState().setBPM(140);

    // Store updated
    expect(useAudioStore.getState().bpm).toBe(140);

    // Delegated to AudioEngine
    expect(AudioEngine.setBPM).toHaveBeenCalledWith(140);
  });
});

describe('useAudioStore - regenerateGlobalAudioFromSeed', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('seeds globalAudio for the current Attenuation Style on module load (app init)', async () => {
    // Importing the store is the trigger under test — its module-scope sync
    // runs at import time, before any explicit action is called.
    await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');

    expect(AudioEngine.setGlobalReverb).toHaveBeenCalled();
    expect(AudioEngine.setGlobalCompressor).toHaveBeenCalled();
  });

  it('lands the Reverb and Delay return levels at full (1) for every Attenuation Style - never a quiet 0', async () => {
    // Robot Sends T6 (docs/specs/ROBOT_SENDS.md §1.2): the old ~1-in-4 quiet Delay roll moved to the robots
    // (each robot's own delaySend), so the store's global wet is the rooms' fixed full return. Replaces the
    // old statistical quiet-rate spot check, which can no longer be true.
    const { useAudioStore } = await import('./audioStore');
    const SAMPLE_ATTENUATION_STYLES = 40;
    for (let i = 0; i < SAMPLE_ATTENUATION_STYLES; i++) {
      useAudioStore.getState().regenerateGlobalAudioFromSeed(`store-delay-sample-${i}`, `StoreDelaySample${i}`);
      const { delay, reverb } = useAudioStore.getState().globalAudio;
      expect(delay.wet, `delay style ${i}`).toBe(1);
      expect(reverb.wet, `reverb style ${i}`).toBe(1);
    }
  });

  it('fixes filterLPF/filterHPF type to their identity', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { globalAudio } = useAudioStore.getState();
    expect(globalAudio.filterLPF.type).toBe('lowpass');
    expect(globalAudio.filterHPF.type).toBe('highpass');
  });

  it('calls every AudioEngine setGlobal* setter with the resulting values', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const { globalAudio, bpm } = useAudioStore.getState();

    expect(AudioEngine.setGlobalCompressor).toHaveBeenCalledWith(globalAudio.compressor);
    expect(AudioEngine.setGlobalEQ).toHaveBeenCalledWith(globalAudio.eq3);
    expect(AudioEngine.setGlobalFilterLPF).toHaveBeenCalledWith(globalAudio.filterLPF);
    expect(AudioEngine.setGlobalFilterHPF).toHaveBeenCalledWith(globalAudio.filterHPF);
    expect(AudioEngine.setGlobalLimiter).toHaveBeenCalledWith(globalAudio.limiter);
    // The engine only ever hears the resolved delay: `sync` stripped, `delayTime` in seconds at the
    // current tempo. The seeded Delay is Sync or Free depending on the (random, per-boot) default
    // Attenuation Style, so this must hold for both — a Free delay resolves to itself.
    const { sync: _sync, ...engineDelay } = globalAudio.delay;
    expect(AudioEngine.setGlobalDelay).toHaveBeenCalledWith({
      ...engineDelay,
      delayTime: resolveDelayTimeSeconds(globalAudio.delay, bpm),
    });
    expect(AudioEngine.setGlobalReverb).toHaveBeenCalledWith(globalAudio.reverb);
    // Global Colour T4: the three colour blocks reach their nodes whole.
    expect(AudioEngine.setGlobalDistortion).toHaveBeenCalledWith(globalAudio.distortion);
    expect(AudioEngine.setGlobalChebyshev).toHaveBeenCalledWith(globalAudio.chebyshev);
    expect(AudioEngine.setGlobalBitCrusher).toHaveBeenCalledWith(globalAudio.bitCrusher);
    // Global Modulation T6: the AutoWah whole, and the Phaser resolved (`sync` stripped, `rate` in Hz at the tempo).
    expect(AudioEngine.setGlobalAutoWah).toHaveBeenCalledWith(globalAudio.autoWah);
    const { sync: _phaserSync, ...enginePhaser } = globalAudio.phaser;
    expect(AudioEngine.setGlobalPhaser).toHaveBeenCalledWith({
      ...enginePhaser,
      rate: resolveSyncedRateHz(globalAudio.phaser, bpm, PEDAL_RATE_RANGE_HZ),
    });
  });

  it('is deterministic — calling it twice with the same Attenuation Style produces the same globalAudio', async () => {
    const { useAudioStore } = await import('./audioStore');
    const first = useAudioStore.getState().globalAudio;
    useAudioStore.getState().regenerateGlobalAudioFromSeed('pelagos', 'Pelagos');
    const second = useAudioStore.getState().globalAudio;
    expect(second).toEqual(first);
  });

  it('produces different globalAudio for a different Attenuation Style', async () => {
    const { useAudioStore } = await import('./audioStore');
    const pelagos = useAudioStore.getState().globalAudio;
    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');
    const other = useAudioStore.getState().globalAudio;
    expect(other).not.toEqual(pelagos);
  });

  it('preserves compressorBeforeDelay across a reseed — it is not seeded, so an Attenuation Style switch must not silently reset a live user choice back to default', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setCompressorBeforeDelay(true);

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().globalAudio.compressorBeforeDelay).toBe(true);
  });

  it('follows setCurrentAttenuationStyleId — switching the active Attenuation Style reseeds globalAudio automatically', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { useAttenuationStyleStore, DEFAULT_PELAGOS } = await import('./attenuationStyleStore');
    const { AudioEngine } = await import('../engine/AudioEngine');

    const before = useAudioStore.getState().globalAudio;
    useAttenuationStyleStore.getState().addAttenuationStyle({ ...DEFAULT_PELAGOS, id: 'zenith', name: 'Zenith' });
    vi.clearAllMocks();

    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId('zenith');

    expect(useAudioStore.getState().globalAudio).not.toEqual(before);
    expect(AudioEngine.setGlobalReverb).toHaveBeenCalled();
  });

  it('does not throw and leaves globalAudio unchanged when currentAttenuationStyleId matches no Attenuation Style', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { useAttenuationStyleStore } = await import('./attenuationStyleStore');
    const before = useAudioStore.getState().globalAudio;

    expect(() => useAttenuationStyleStore.getState().setCurrentAttenuationStyleId('does-not-exist')).not.toThrow();
    expect(useAudioStore.getState().globalAudio).toEqual(before);
  });

  it('does not redundantly recompute when currentAttenuationStyleId is set to its current value', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { useAttenuationStyleStore } = await import('./attenuationStyleStore');
    const { AudioEngine } = await import('../engine/AudioEngine');

    void useAudioStore.getState();
    vi.clearAllMocks();
    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId(useAttenuationStyleStore.getState().currentAttenuationStyleId);

    expect(AudioEngine.setGlobalReverb).not.toHaveBeenCalled();
  });
});

describe('useAudioStore - setGlobalAudio pushes to AudioEngine', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('updates globalAudio state for the given effect/partial', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setGlobalAudio('compressor', { threshold: -30 });
    expect(useAudioStore.getState().globalAudio.compressor.threshold).toBe(-30);
  });

  it('calls the matching AudioEngine setter with the partial', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setGlobalAudio('compressor', { threshold: -30 });
    expect(AudioEngine.setGlobalCompressor).toHaveBeenCalledWith({ threshold: -30 });

    useAudioStore.getState().setGlobalAudio('eq3', { low: 4 });
    expect(AudioEngine.setGlobalEQ).toHaveBeenCalledWith({ low: 4 });

    useAudioStore.getState().setGlobalAudio('filterLPF', { frequency: 8000 });
    expect(AudioEngine.setGlobalFilterLPF).toHaveBeenCalledWith({ frequency: 8000 });

    useAudioStore.getState().setGlobalAudio('filterHPF', { Q: 5 });
    expect(AudioEngine.setGlobalFilterHPF).toHaveBeenCalledWith({ Q: 5 });

    useAudioStore.getState().setGlobalAudio('limiter', { threshold: -6 });
    expect(AudioEngine.setGlobalLimiter).toHaveBeenCalledWith({ threshold: -6 });

    useAudioStore.getState().setGlobalAudio('delay', { feedback: 0.4 });
    expect(AudioEngine.setGlobalDelay).toHaveBeenCalledWith({ feedback: 0.4 });

    useAudioStore.getState().setGlobalAudio('reverb', { wet: 0.6 });
    expect(AudioEngine.setGlobalReverb).toHaveBeenCalledWith({ wet: 0.6 });
  });

  // BeatClock Transport time T5 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §5.1 item 6): the global swell pool's time passes
  // through the action to the engine setter; nothing about it is stored.
  describe('a Transport time passes through to the setter', () => {
    it('hands the time to the matching setter as its second argument', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();

      useAudioStore.getState().setGlobalAudio('filterLPF', { frequency: 900 }, 8);
      useAudioStore.getState().setGlobalAudio('filterHPF', { Q: 5 }, 8.25);
      useAudioStore.getState().setGlobalAudio('eq3', { low: 4 }, 8.5);

      expect(vi.mocked(AudioEngine.setGlobalFilterLPF).mock.calls).toEqual([[{ frequency: 900 }, 8]]);
      expect(vi.mocked(AudioEngine.setGlobalFilterHPF).mock.calls).toEqual([[{ Q: 5 }, 8.25]]);
      expect(vi.mocked(AudioEngine.setGlobalEQ).mock.calls).toEqual([[{ low: 4 }, 8.5]]);
    });

    it('a time of 0 is a time, not a missing one', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();
      useAudioStore.getState().setGlobalAudio('eq3', { high: -2 }, 0);
      expect(vi.mocked(AudioEngine.setGlobalEQ).mock.calls).toEqual([[{ high: -2 }, 0]]);
    });

    it('without a time (or an explicit undefined), the setter gets the one-argument call a UI edit always made', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();
      useAudioStore.getState().setGlobalAudio('filterHPF', { Q: 5 });
      useAudioStore.getState().setGlobalAudio('filterHPF', { Q: 6 }, undefined);
      expect(vi.mocked(AudioEngine.setGlobalFilterHPF).mock.calls).toEqual([[{ Q: 5 }], [{ Q: 6 }]]);
      expect(vi.mocked(AudioEngine.setGlobalFilterHPF).mock.calls.map((call) => call.length)).toEqual([1, 1]);
    });

    it('an empty partial with a time writes nothing and pushes nothing', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();
      const before = useAudioStore.getState().globalAudio;
      useAudioStore.getState().setGlobalAudio('eq3', { low: undefined }, 8);
      expect(useAudioStore.getState().globalAudio).toBe(before);
      expect(AudioEngine.setGlobalEQ).not.toHaveBeenCalled();
    });

    it('stores nothing about the time: the block holds just the edit, and no state key appears', async () => {
      const { useAudioStore } = await import('./audioStore');
      const before = useAudioStore.getState().globalAudio.filterLPF;
      const keysBefore = Object.keys(useAudioStore.getState()).sort();
      useAudioStore.getState().setGlobalAudio('filterLPF', { frequency: 900 }, 8);
      expect(useAudioStore.getState().globalAudio.filterLPF).toEqual({ ...before, frequency: 900 });
      expect(Object.keys(useAudioStore.getState()).sort()).toEqual(keysBefore);
    });
  });

  // Global Colour T4 (docs/specs/GLOBAL_COLOUR.md section 1.4).
  describe('the colour blocks', () => {
    it('routes setGlobalAudio(bitCrusher, { wet }) to the BitCrusher setter with exactly that partial, and updates state', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();

      useAudioStore.getState().setGlobalAudio('bitCrusher', { wet: 0.4 });

      expect(AudioEngine.setGlobalBitCrusher).toHaveBeenCalledTimes(1);
      expect(AudioEngine.setGlobalBitCrusher).toHaveBeenCalledWith({ wet: 0.4 });
      expect(useAudioStore.getState().globalAudio.bitCrusher.wet).toBe(0.4);
    });

    it('routes distortion and chebyshev the same way, each to its own setter only', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();

      useAudioStore.getState().setGlobalAudio('distortion', { amount: 0.8 });
      expect(AudioEngine.setGlobalDistortion).toHaveBeenCalledWith({ amount: 0.8 });
      expect(AudioEngine.setGlobalChebyshev).not.toHaveBeenCalled();
      expect(AudioEngine.setGlobalBitCrusher).not.toHaveBeenCalled();

      useAudioStore.getState().setGlobalAudio('chebyshev', { order: 5 });
      expect(AudioEngine.setGlobalChebyshev).toHaveBeenCalledWith({ order: 5 });
      expect(AudioEngine.setGlobalDistortion).toHaveBeenCalledTimes(1);
    });

    it('merges a partial into its block, so editing one field keeps the other', async () => {
      const { useAudioStore } = await import('./audioStore');
      useAudioStore.getState().setGlobalAudio('chebyshev', { order: 3, wet: 0.5 });
      useAudioStore.getState().setGlobalAudio('chebyshev', { order: 6 });
      expect(useAudioStore.getState().globalAudio.chebyshev).toStrictEqual({ order: 6, wet: 0.5 });
    });

    it('treats an undefined-valued colour key as no edit: no state write and no engine push', async () => {
      const { useAudioStore } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      const before = useAudioStore.getState().globalAudio.distortion;
      vi.clearAllMocks();

      useAudioStore.getState().setGlobalAudio('distortion', { amount: undefined });

      expect(AudioEngine.setGlobalDistortion).not.toHaveBeenCalled();
      expect(useAudioStore.getState().globalAudio.distortion).toStrictEqual(before);
    });

    it('applyGlobalAudioToEngine pushes all three colour blocks whole, after the filters', async () => {
      const { useAudioStore, applyGlobalAudioToEngine } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      // Values that differ from the defaults and from each other, so a swapped pair cannot pass by coincidence.
      const globalAudio = {
        ...useAudioStore.getState().globalAudio,
        distortion: { amount: 0.61, wet: 0.37 },
        chebyshev: { order: 5, wet: 0.23 },
        bitCrusher: { bits: 11, wet: 0.19 },
      };
      vi.clearAllMocks();

      applyGlobalAudioToEngine(globalAudio, 120);

      expect(AudioEngine.setGlobalDistortion).toHaveBeenCalledWith({ amount: 0.61, wet: 0.37 });
      expect(AudioEngine.setGlobalChebyshev).toHaveBeenCalledWith({ order: 5, wet: 0.23 });
      expect(AudioEngine.setGlobalBitCrusher).toHaveBeenCalledWith({ bits: 11, wet: 0.19 });

      const order = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
      expect(order(AudioEngine.setGlobalFilterHPF)).toBeLessThan(order(AudioEngine.setGlobalDistortion));
      expect(order(AudioEngine.setGlobalDistortion)).toBeLessThan(order(AudioEngine.setGlobalChebyshev));
      expect(order(AudioEngine.setGlobalChebyshev)).toBeLessThan(order(AudioEngine.setGlobalBitCrusher));
    });
  });

  // Spec amendment 2026-10-21 (docs/tasks/ROBOT_EFFECT_SENDS.md T17.2): the Colour room has no master Return, so the
  // store has no block, setter or push for it. The AudioEngine mock above lists no setGlobalColourRoom, so a push that
  // came back would throw here.
  describe('no Colour room block', () => {
    it('the store state has no colourRoom key', async () => {
      const { useAudioStore } = await import('./audioStore');
      expect('colourRoom' in useAudioStore.getState().globalAudio).toBe(false);
    });

    it('applyGlobalAudioToEngine goes from the Bit Crusher straight to the AutoWah, even given a stray block', async () => {
      const { useAudioStore, applyGlobalAudioToEngine } = await import('./audioStore');
      const { AudioEngine } = await import('../engine/AudioEngine');
      const globalAudio = { ...useAudioStore.getState().globalAudio, colourRoom: { wet: 0.37 } };
      vi.clearAllMocks();

      expect(() => applyGlobalAudioToEngine(globalAudio, 120)).not.toThrow();

      const order = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
      expect(order(AudioEngine.setGlobalBitCrusher)).toBeLessThan(order(AudioEngine.setGlobalAutoWah));
    });
  });
});

// Global Modulation T6 (docs/specs/GLOBAL_MODULATION_COLOUR.md section 1.4).
describe('useAudioStore - the modulation blocks', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('routes setGlobalAudio(autoWah, { wet }) to the AutoWah setter with exactly that partial, and updates state', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setGlobalAudio('autoWah', { wet: 0.5 });

    expect(AudioEngine.setGlobalAutoWah).toHaveBeenCalledTimes(1);
    expect(AudioEngine.setGlobalAutoWah).toHaveBeenCalledWith({ wet: 0.5 });
    expect(useAudioStore.getState().globalAudio.autoWah.wet).toBe(0.5);
    expect(AudioEngine.setGlobalPhaser).not.toHaveBeenCalled();
  });

  it('routes a Phaser edit that is not a Rate or Sync edit to the Phaser setter exactly as given: no rate is added', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setGlobalAudio('phaser', { Q: 4 });
    useAudioStore.getState().setGlobalAudio('phaser', { stages: 6 });

    expect(vi.mocked(AudioEngine.setGlobalPhaser).mock.calls).toStrictEqual([[{ Q: 4 }], [{ stages: 6 }]]);
    expect(AudioEngine.setGlobalAutoWah).not.toHaveBeenCalled();
    expect(useAudioStore.getState().globalAudio.phaser.stages).toBe(6);
  });

  it('merges a partial into its block, so editing one AutoWah field keeps the others', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setGlobalAudio('autoWah', { baseFrequency: 220, octaves: 4 });
    useAudioStore.getState().setGlobalAudio('autoWah', { octaves: 5 });
    const wah = useAudioStore.getState().globalAudio.autoWah;
    expect([wah.baseFrequency, wah.octaves]).toStrictEqual([220, 5]);
    expect(Object.keys(wah).sort()).toStrictEqual(['Q', 'baseFrequency', 'follower', 'gain', 'octaves', 'sensitivity', 'wet']);
  });

  it('treats an undefined-valued pedal key as no edit: no state write and no engine push', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const before = useAudioStore.getState().globalAudio;
    vi.clearAllMocks();

    useAudioStore.getState().setGlobalAudio('autoWah', { wet: undefined });
    useAudioStore.getState().setGlobalAudio('phaser', { rate: undefined });

    expect(AudioEngine.setGlobalAutoWah).not.toHaveBeenCalled();
    expect(AudioEngine.setGlobalPhaser).not.toHaveBeenCalled();
    expect(useAudioStore.getState().globalAudio.autoWah).toStrictEqual(before.autoWah);
    expect(useAudioStore.getState().globalAudio.phaser).toStrictEqual(before.phaser);
  });

  it('applyGlobalAudioToEngine pushes both pedal blocks whole (the Phaser with Hz and no sync), after the colour slot and before the limiter', async () => {
    const { useAudioStore, applyGlobalAudioToEngine } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    // Values that differ from the defaults and from each other, so a swapped pair cannot pass by coincidence.
    const globalAudio = {
      ...useAudioStore.getState().globalAudio,
      autoWah: { baseFrequency: 210, octaves: 4.5, sensitivity: -17, Q: 3.5, gain: 7, follower: 0.31, wet: 0.19 },
      phaser: { rate: 2.2, octaves: 4, baseFrequency: 640, stages: 7, Q: 6, wet: 0.23 },
    };
    vi.clearAllMocks();

    applyGlobalAudioToEngine(globalAudio, 120);

    expect(AudioEngine.setGlobalAutoWah).toHaveBeenCalledWith(globalAudio.autoWah);
    expect(AudioEngine.setGlobalPhaser).toHaveBeenCalledWith({ rate: 2.2, octaves: 4, baseFrequency: 640, stages: 7, Q: 6, wet: 0.23 });

    const order = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    expect(order(AudioEngine.setGlobalBitCrusher)).toBeLessThan(order(AudioEngine.setGlobalAutoWah));
    expect(order(AudioEngine.setGlobalAutoWah)).toBeLessThan(order(AudioEngine.setGlobalPhaser));
    expect(order(AudioEngine.setGlobalPhaser)).toBeLessThan(order(AudioEngine.setGlobalLimiter));
  });

  it('applyGlobalAudioToEngine pushes each pedal exactly once, so a restore rebuilds the Phaser at most once', async () => {
    const { useAudioStore, applyGlobalAudioToEngine } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    vi.clearAllMocks();

    applyGlobalAudioToEngine(useAudioStore.getState().globalAudio, 120);

    expect(AudioEngine.setGlobalAutoWah).toHaveBeenCalledTimes(1);
    expect(AudioEngine.setGlobalPhaser).toHaveBeenCalledTimes(1);
  });
});

describe('useAudioStore - no setEffectEnabled/setGlobalBypassEnabled', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('no longer exposes setEffectEnabled/setGlobalBypassEnabled, or globalBypass/enabled fields — removed, off states are expressed via the params/sliders themselves', async () => {
    const { useAudioStore } = await import('./audioStore');
    const state = useAudioStore.getState();
    expect('setEffectEnabled' in state).toBe(false);
    expect('setGlobalBypassEnabled' in state).toBe(false);
    expect('globalBypass' in state.globalAudio).toBe(false);
    expect('enabled' in state.globalAudio.reverb).toBe(false);
  });
});

describe('useAudioStore - setCompressorBeforeDelay', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('starts false (Natural Decay) before any action runs', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().globalAudio.compressorBeforeDelay).toBe(false);
  });

  it('setting true updates state and calls wireGlobalFxChain(true)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { wireGlobalFxChain } = await import('../engine/audioEngine/globalFx');
    vi.clearAllMocks();

    useAudioStore.getState().setCompressorBeforeDelay(true);

    expect(useAudioStore.getState().globalAudio.compressorBeforeDelay).toBe(true);
    expect(wireGlobalFxChain).toHaveBeenCalledWith(true);
  });

  it('setting false updates state and calls wireGlobalFxChain(false)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { wireGlobalFxChain } = await import('../engine/audioEngine/globalFx');
    useAudioStore.getState().setCompressorBeforeDelay(true);
    vi.clearAllMocks();

    useAudioStore.getState().setCompressorBeforeDelay(false);

    expect(useAudioStore.getState().globalAudio.compressorBeforeDelay).toBe(false);
    expect(wireGlobalFxChain).toHaveBeenCalledWith(false);
  });
});

describe('useAudioStore - lfoBank state (docs/tasks/LFO_BANK.md Task 8)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('has one entry per LfoLaneId, JSON-serializable', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoBank } = useAudioStore.getState();
    expect(Object.keys(lfoBank).sort()).toEqual([...LFO_LANE_IDS].sort());
    expect(() => JSON.stringify(lfoBank)).not.toThrow();
  });
});

describe('useAudioStore - setLfoBank', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('updates lfoBank state for the given lane/partial', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setLfoBank('b', { rate: 2 });
    expect(useAudioStore.getState().lfoBank.b.rate).toBe(2);
  });

  it('calls setBankRate and no other engine setter when only rate is given', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    // Pin lane b Free: the default Attenuation Style's name is random per boot and may seed it Sync,
    // in which case a rate edit (correctly) pushes the synced Hz instead of the typed rate.
    useAudioStore.setState({
      lfoBank: { ...useAudioStore.getState().lfoBank, b: { shape: 'sine', rate: 1, rateDrift: 0, depthDrift: 0 } },
    });
    vi.clearAllMocks();

    useAudioStore.getState().setLfoBank('b', { rate: 2 });

    expect(lfoEngine.setBankRate).toHaveBeenCalledWith('b', 2);
    expect(lfoEngine.setBankShape).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRateDrift).not.toHaveBeenCalled();
    expect(lfoEngine.setBankDepthDrift).not.toHaveBeenCalled();
  });

  it('calls only the engine setters for the fields actually given, for every other field', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setLfoBank('a', { shape: 'square', depthDrift: 0.5 });

    expect(lfoEngine.setBankShape).toHaveBeenCalledWith('a', 'square');
    expect(lfoEngine.setBankDepthDrift).toHaveBeenCalledWith('a', 0.5);
    expect(lfoEngine.setBankRate).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRateDrift).not.toHaveBeenCalled();
  });

  it('merges the partial onto the lane\'s existing settings — other fields survive', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setLfoBank('c', { rate: 3 });
    useAudioStore.getState().setLfoBank('c', { shape: 'triangle' });

    expect(useAudioStore.getState().lfoBank.c).toMatchObject({ rate: 3, shape: 'triangle' });
  });

  it('touches only the named lane — every other lane\'s settings are untouched', async () => {
    const { useAudioStore } = await import('./audioStore');
    const before = useAudioStore.getState().lfoBank;

    useAudioStore.getState().setLfoBank('d', { rate: 7 });

    expect(useAudioStore.getState().lfoBank.a).toEqual(before.a);
    expect(useAudioStore.getState().lfoBank.b).toEqual(before.b);
    expect(useAudioStore.getState().lfoBank.c).toEqual(before.c);
  });

  it('is a safe no-op for an undefined partial — e.g. a hole left by a malformed session payload — instead of throwing', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    const before = useAudioStore.getState().lfoBank;
    vi.clearAllMocks();

    expect(() => useAudioStore.getState().setLfoBank('a', undefined as unknown as Partial<import('../types/lfo').BankLfoSettings>)).not.toThrow();

    expect(useAudioStore.getState().lfoBank).toEqual(before);
    expect(lfoEngine.setBankShape).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRate).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRateDrift).not.toHaveBeenCalled();
    expect(lfoEngine.setBankDepthDrift).not.toHaveBeenCalled();
  });
});

describe('useAudioStore - globalLfoLinks state (docs/tasks/LFO_BANK.md Task 8)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('has one entry per GlobalLfoTargetId, JSON-serializable', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { globalLfoLinks } = useAudioStore.getState();
    expect(Object.keys(globalLfoLinks).sort()).toEqual([...GLOBAL_LFO_TARGET_IDS].sort());
    expect(() => JSON.stringify(globalLfoLinks)).not.toThrow();
  });
});

describe('useAudioStore - setGlobalLfoLink', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('updates globalLfoLinks state for the given target', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setGlobalLfoLink('eq3.low', { lane: 'a', depth: 40 });
    expect(useAudioStore.getState().globalLfoLinks['eq3.low']).toEqual({ lane: 'a', depth: 40 });
  });

  it('calls linkTarget with the target and link, and no robotId', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setGlobalLfoLink('eq3.low', { lane: 'a', depth: 40 });

    expect(lfoEngine.linkTarget).toHaveBeenCalledWith('eq3.low', { lane: 'a', depth: 40 });
    expect(lfoEngine.linkTarget).toHaveBeenCalledTimes(1);
  });

  it('touches only the named target — every other target\'s link is untouched', async () => {
    const { useAudioStore } = await import('./audioStore');
    const before = useAudioStore.getState().globalLfoLinks;

    useAudioStore.getState().setGlobalLfoLink('hpf.Q', { lane: 'b', depth: 30 });

    expect(useAudioStore.getState().globalLfoLinks['eq3.low']).toEqual(before['eq3.low']);
  });

  it('is a safe no-op for an undefined link — e.g. a hole left by a malformed session payload — instead of throwing', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    const before = useAudioStore.getState().globalLfoLinks;
    vi.clearAllMocks();

    expect(() => useAudioStore.getState().setGlobalLfoLink('eq3.low', undefined as unknown as import('../types/lfo').LfoLink)).not.toThrow();

    expect(useAudioStore.getState().globalLfoLinks).toEqual(before);
    expect(lfoEngine.linkTarget).not.toHaveBeenCalled();
  });
});

describe('useAudioStore - LFO Bank / global links Attenuation-Style-sync seeding (docs/tasks/LFO_BANK.md Task 8)', () => {
  beforeEach(() => {
    vi.resetModules();
    // The lfoEngine mock's call history persists across vi.resetModules() (same quirk documented
    // elsewhere in this file) — clear it so each test only sees its own fresh import's calls.
    vi.clearAllMocks();
  });

  it('seeds lfoBank for the current Attenuation Style on module load (app init)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { lfoBank } = useAudioStore.getState();
    // The four lanes draw from disjoint rate bands (LFO_BANK_RATE_BANDS) — seeded, not left
    // at DEFAULT_BANK_LFO's inert rate 0 for every lane.
    const rates = LFO_LANE_IDS.map((lane) => lfoBank[lane].rate);
    expect(rates.every((r) => r > 0)).toBe(true);
  });

  it('seeds globalLfoLinks for the current Attenuation Style on module load (app init)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { globalLfoLinks } = useAudioStore.getState();
    // At least one of the 7 global targets should have rolled a lane across a real seed —
    // same statistical-spot-check style as the lfoBank seeding test above.
    const lanes = GLOBAL_LFO_TARGET_IDS.map((t) => globalLfoLinks[t].lane);
    expect(lanes.some((lane) => lane !== null)).toBe(true);
  });

  it('does not touch the bank engine during seeding — data-only, deferred to AudioEngine.start() (Task 10)', async () => {
    await import('./audioStore');
    const { lfoEngine } = await import('../engine/lfoEngine');

    expect(lfoEngine.primeLfoBank).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRate).not.toHaveBeenCalled();
    expect(lfoEngine.setBankShape).not.toHaveBeenCalled();
    expect(lfoEngine.linkTarget).not.toHaveBeenCalled();
  });

  it('follows setCurrentAttenuationStyleId — switching reseeds lfoBank and globalLfoLinks automatically', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { useAttenuationStyleStore, DEFAULT_PELAGOS } = await import('./attenuationStyleStore');

    const beforeBank = useAudioStore.getState().lfoBank;
    const beforeLinks = useAudioStore.getState().globalLfoLinks;
    useAttenuationStyleStore.getState().addAttenuationStyle({ ...DEFAULT_PELAGOS, id: 'zenith-bank', name: 'ZenithBank' });
    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId('zenith-bank');

    expect(useAudioStore.getState().lfoBank).not.toEqual(beforeBank);
    expect(useAudioStore.getState().globalLfoLinks).not.toEqual(beforeLinks);
  });
});

// The push follows the bank, not the context (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R2): a primed bank takes the
// new lanes and links while the context runs and while a pause has it suspended; before the first start primes the
// bank from the store, nothing is pushed, even with the context already running.
describe('useAudioStore - an Attenuation Style switch re-primes a primed bank and its global links (roadmap 17.2.8)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    engineRunning.value = false;
    bankPrimed.value = false;
  });
  afterEach(() => {
    engineRunning.value = false;
    bankPrimed.value = false;
  });

  /** Loads the store with the engine off (module load comes before any gesture), then switches to a new
   *  Attenuation Style with the bank `primed` or not and the context `running` or not; mock calls are cleared just
   *  before the switch. */
  async function switchStyle({ primed, running }: { primed: boolean; running: boolean }) {
    const { useAudioStore } = await import('./audioStore');
    const { useAttenuationStyleStore, DEFAULT_PELAGOS } = await import('./attenuationStyleStore');
    const { lfoEngine } = await import('../engine/lfoEngine');
    const { AudioEngine: engine } = await import('../engine/AudioEngine');
    const before = useAudioStore.getState();
    useAttenuationStyleStore.getState().addAttenuationStyle({ ...DEFAULT_PELAGOS, id: 'zenith-reprime', name: 'ZenithReprime' });
    bankPrimed.value = primed;
    engineRunning.value = running;
    vi.clearAllMocks();
    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId('zenith-reprime');
    return { before, after: useAudioStore.getState(), lfoEngine, engine };
  }

  it('pushes every lane of the new bank to the running engine, resolved for the engine', async () => {
    const { before, after, lfoEngine } = await switchStyle({ primed: true, running: true });

    // The switch has to change the bank, or this test would pass on the old lanes by coincidence.
    expect(after.lfoBank).not.toEqual(before.lfoBank);
    for (const lane of LFO_LANE_IDS) {
      const engineLane = resolveLaneForEngine(after.lfoBank[lane], after.bpm);
      expect(lfoEngine.setBankShape).toHaveBeenCalledWith(lane, engineLane.shape);
      expect(lfoEngine.setBankRate).toHaveBeenCalledWith(lane, engineLane.rate);
      expect(lfoEngine.setBankRateDrift).toHaveBeenCalledWith(lane, engineLane.rateDrift);
      expect(lfoEngine.setBankDepthDrift).toHaveBeenCalledWith(lane, engineLane.depthDrift);
    }
    expect(lfoEngine.setBankShape).toHaveBeenCalledTimes(LFO_LANE_IDS.length);
    // The tempo reseed re-pushes the OLD bank's synced lanes first (reapplyTempoSyncedValues); the new
    // bank's rate must be each lane's last word, or a synced lane keeps the old rate.
    for (const lane of LFO_LANE_IDS) {
      const rateCalls = vi.mocked(lfoEngine.setBankRate).mock.calls.filter(([l]) => l === lane);
      expect(rateCalls.at(-1)).toEqual([lane, resolveLaneForEngine(after.lfoBank[lane], after.bpm).rate]);
    }
    // primeLfoBank no-ops once the bank exists; the push is per lane, never a rebuild.
    expect(lfoEngine.primeLfoBank).not.toHaveBeenCalled();
  });

  it('relinks every global target with the new links', async () => {
    const { before, after, lfoEngine } = await switchStyle({ primed: true, running: true });

    expect(after.globalLfoLinks).not.toEqual(before.globalLfoLinks);
    for (const target of GLOBAL_LFO_TARGET_IDS) {
      expect(lfoEngine.linkTarget).toHaveBeenCalledWith(target, after.globalLfoLinks[target]);
    }
    expect(lfoEngine.linkTarget).toHaveBeenCalledTimes(GLOBAL_LFO_TARGET_IDS.length);
  });

  it("relinks only after the new globalAudio reached the engine (a link's swing reads the target's current value)", async () => {
    const { lfoEngine, engine } = await switchStyle({ primed: true, running: true });

    expect(lfoEngine.linkTarget).toHaveBeenCalled(); // or the order below holds vacuously (min of nothing)
    expect(engine.setGlobalEQ).toHaveBeenCalled();
    const firstLink = Math.min(...vi.mocked(lfoEngine.linkTarget).mock.invocationCallOrder);
    const lastTargetPush = Math.max(
      ...vi.mocked(engine.setGlobalEQ).mock.invocationCallOrder,
      ...vi.mocked(engine.setGlobalFilterLPF).mock.invocationCallOrder,
      ...vi.mocked(engine.setGlobalFilterHPF).mock.invocationCallOrder
    );
    expect(firstLink).toBeGreaterThan(lastTargetPush);
  });

  it('pushes every lane and relinks every global target while a pause has the context suspended, once the bank is primed', async () => {
    const { before, after, lfoEngine } = await switchStyle({ primed: true, running: false });

    expect(after.lfoBank).not.toEqual(before.lfoBank);
    for (const lane of LFO_LANE_IDS) {
      const engineLane = resolveLaneForEngine(after.lfoBank[lane], after.bpm);
      expect(lfoEngine.setBankShape).toHaveBeenCalledWith(lane, engineLane.shape);
      expect(vi.mocked(lfoEngine.setBankRate).mock.calls.filter(([l]) => l === lane).at(-1)).toEqual([lane, engineLane.rate]);
      expect(lfoEngine.setBankRateDrift).toHaveBeenCalledWith(lane, engineLane.rateDrift);
      expect(lfoEngine.setBankDepthDrift).toHaveBeenCalledWith(lane, engineLane.depthDrift);
    }
    for (const target of GLOBAL_LFO_TARGET_IDS) {
      expect(lfoEngine.linkTarget).toHaveBeenCalledWith(target, after.globalLfoLinks[target]);
    }
  });

  it('pushes nothing while the context runs but the bank is not yet primed: the first start primes it from the store', async () => {
    const { lfoEngine } = await switchStyle({ primed: false, running: true });

    expect(lfoEngine.setBankShape).not.toHaveBeenCalled();
    expect(lfoEngine.setBankRateDrift).not.toHaveBeenCalled();
    expect(lfoEngine.setBankDepthDrift).not.toHaveBeenCalled();
    expect(lfoEngine.linkTarget).not.toHaveBeenCalled();
  });

  it('pushes nothing to the bank engine before the bank is primed (the context not running either)', async () => {
    const { before, after, lfoEngine } = await switchStyle({ primed: false, running: false });

    expect(after.lfoBank).not.toEqual(before.lfoBank); // the store still reseeds
    expect(lfoEngine.setBankShape).not.toHaveBeenCalled();
    // The only rate pushes are the tempo reseed's existing re-push of the OLD bank's synced lanes, which
    // only records a value until the bank is primed (reapplyTempoSyncedValues); none is the new bank's.
    for (const [lane] of vi.mocked(lfoEngine.setBankRate).mock.calls) {
      expect(isNoteValue(before.lfoBank[lane].sync)).toBe(true);
    }
    expect(lfoEngine.setBankRateDrift).not.toHaveBeenCalled();
    expect(lfoEngine.setBankDepthDrift).not.toHaveBeenCalled();
    expect(lfoEngine.linkTarget).not.toHaveBeenCalled();
    expect(lfoEngine.primeLfoBank).not.toHaveBeenCalled();
  });
});

describe('useAudioStore - pingVarianceAutomation / setPingVarianceAutomation', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('seeds into [0.10, 0.60] on module load (the first regenerateGlobalAudioFromSeed call) — docs/specs/archive/AUTOMATION_FREQUENCY_DURATION_SPLIT.md §1.2, narrowed from [0.33, 0.66]', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { pingVarianceAutomation } = useAudioStore.getState();
    expect(pingVarianceAutomation).toBeGreaterThanOrEqual(0.10);
    expect(pingVarianceAutomation).toBeLessThanOrEqual(0.60);
  });

  it('setPingVarianceAutomation updates the store directly — a plain write, no AudioEngine call', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const reverbCallsBefore = vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length;

    useAudioStore.getState().setPingVarianceAutomation(0.9);
    expect(useAudioStore.getState().pingVarianceAutomation).toBe(0.9);

    expect(vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length).toBe(reverbCallsBefore);
  });

  it('carries the seeded value forward across a later Attenuation Style switch — does not reseed', async () => {
    const { useAudioStore } = await import('./audioStore');
    const seeded = useAudioStore.getState().pingVarianceAutomation;

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().pingVarianceAutomation).toBe(seeded);
  });

  it('carries a hand-dragged value forward across a later Attenuation Style switch too', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setPingVarianceAutomation(0.9); // outside the [0.10, 0.60] seed range, so it's unambiguous

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().pingVarianceAutomation).toBe(0.9);
  });

  it('no longer coexists with the old audioSwellsEnabled/setAudioSwellsEnabled fields it replaces (docs/tasks/archive/PING-VARIANCE-AUTOMATION.md Task 7)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const state = useAudioStore.getState();
    expect('audioSwellsEnabled' in state).toBe(false);
    expect('setAudioSwellsEnabled' in state).toBe(false);
  });
});

describe('useAudioStore - swellFrequency / setSwellFrequency (docs/specs/archive/AUTOMATION_FREQUENCY_DURATION_SPLIT.md §1.5)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('seeds into [2, 8] on module load (the first regenerateGlobalAudioFromSeed call)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { swellFrequency } = useAudioStore.getState();
    expect(swellFrequency).toBeGreaterThanOrEqual(2);
    expect(swellFrequency).toBeLessThanOrEqual(8);
  });

  it('setSwellFrequency updates the store directly — a plain write, no AudioEngine call', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const reverbCallsBefore = vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length;

    useAudioStore.getState().setSwellFrequency(20);
    expect(useAudioStore.getState().swellFrequency).toBe(20);

    expect(vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length).toBe(reverbCallsBefore);
  });

  it('carries the seeded value forward across a later Attenuation Style switch — does not reseed', async () => {
    const { useAudioStore } = await import('./audioStore');
    const seeded = useAudioStore.getState().swellFrequency;

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().swellFrequency).toBe(seeded);
  });

  it('carries a hand-dragged value forward across a later Attenuation Style switch too', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setSwellFrequency(20); // outside the [2, 8] seed range, so it's unambiguous

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().swellFrequency).toBe(20);
  });
});

describe('useAudioStore - swellDuration / setSwellDuration (docs/specs/archive/AUTOMATION_FREQUENCY_DURATION_SPLIT.md §1.5)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('seeds into [2, 8] on module load (the first regenerateGlobalAudioFromSeed call)', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { swellDuration } = useAudioStore.getState();
    expect(swellDuration).toBeGreaterThanOrEqual(2);
    expect(swellDuration).toBeLessThanOrEqual(8);
  });

  it('setSwellDuration updates the store directly — a plain write, no AudioEngine call', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const reverbCallsBefore = vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length;

    useAudioStore.getState().setSwellDuration(20);
    expect(useAudioStore.getState().swellDuration).toBe(20);

    expect(vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length).toBe(reverbCallsBefore);
  });

  it('carries the seeded value forward across a later Attenuation Style switch — does not reseed', async () => {
    const { useAudioStore } = await import('./audioStore');
    const seeded = useAudioStore.getState().swellDuration;

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().swellDuration).toBe(seeded);
  });

  it('carries a hand-dragged value forward across a later Attenuation Style switch too', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setSwellDuration(20); // outside the [2, 8] seed range, so it's unambiguous

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().swellDuration).toBe(20);
  });
});

// docs/specs/ROBOT_PERFORMANCE.md assumption 9 / docs/tasks/ROBOT_PERFORMANCE.md Task 11 — Humanize, a Pacing scalar in whole ms,
// seeded once and PUSHED to the engine (AudioEngine.setHumanize): the playback loop never reads this store.
describe('useAudioStore - humanize / setHumanize (Robot Performance Task 11)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  // The mock outlives vi.resetModules, so it is cleared BEFORE the store is imported: the seeding push happens at import.
  async function loadStore() {
    const { AudioEngine } = await import('../engine/AudioEngine');
    const push = vi.mocked(AudioEngine.setHumanize);
    push.mockClear();
    const { useAudioStore } = await import('./audioStore');
    return { useAudioStore, push };
  }

  it('seeds a whole number in [2, 6] on module load (the first regenerateGlobalAudioFromSeed call)', async () => {
    const { useAudioStore } = await loadStore();
    const { humanize } = useAudioStore.getState();
    expect(Number.isInteger(humanize)).toBe(true);
    expect(humanize).toBeGreaterThanOrEqual(2);
    expect(humanize).toBeLessThanOrEqual(6);
  });

  it('pushes the seeded value to the engine once, on module load, and never pushes the unseeded sentinel', async () => {
    const { useAudioStore, push } = await loadStore();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(useAudioStore.getState().humanize);
    push.mock.calls.forEach(([ms]) => expect(ms).toBeGreaterThanOrEqual(0));
  });

  it.each([
    [7.9, 7],
    [12, 12],
    [0, 0],
    [20, 20],
    [40, 20],
    [-1, 0],
    [-0.5, 0],
    [0.9, 0],
    [Infinity, 20],
    [-Infinity, 0],
  ])('setHumanize(%s) stores %s and pushes the same stored value to the engine', async (given, stored) => {
    const { useAudioStore, push } = await loadStore();
    push.mockClear();

    useAudioStore.getState().setHumanize(given);

    expect(useAudioStore.getState().humanize).toBe(stored);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(stored);
  });

  it('setHumanize(NaN) is read as 0, in the store and at the engine (the engine reads a NaN as 0 too)', async () => {
    const { useAudioStore, push } = await loadStore();
    push.mockClear();

    useAudioStore.getState().setHumanize(NaN);

    expect(useAudioStore.getState().humanize).toBe(0);
    expect(push).toHaveBeenCalledWith(0);
  });

  it('setHumanize touches no global effect (the push to the engine is its only side effect)', async () => {
    const { useAudioStore } = await loadStore();
    const { AudioEngine } = await import('../engine/AudioEngine');
    const reverbCallsBefore = vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length;
    const bpmCallsBefore = vi.mocked(AudioEngine.setBPM).mock.calls.length;

    useAudioStore.getState().setHumanize(15);

    expect(vi.mocked(AudioEngine.setGlobalReverb).mock.calls.length).toBe(reverbCallsBefore);
    expect(vi.mocked(AudioEngine.setBPM).mock.calls.length).toBe(bpmCallsBefore);
  });

  it('carries the seeded value forward across a later Attenuation Style switch — does not reseed, does not push again', async () => {
    const { useAudioStore, push } = await loadStore();
    const seeded = useAudioStore.getState().humanize;
    push.mockClear();

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().humanize).toBe(seeded);
    expect(push).not.toHaveBeenCalled();
  });

  it('carries a hand-set value forward too — in the store and at the engine', async () => {
    const { useAudioStore, push } = await loadStore();
    useAudioStore.getState().setHumanize(18); // outside the [2, 6] seed range, so it is unambiguous
    push.mockClear();

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().humanize).toBe(18);
    expect(push).not.toHaveBeenCalled();
  });

  it('a hand-set 0 is a value, not an unseeded store: a later switch leaves it at 0 and pushes nothing', async () => {
    const { useAudioStore, push } = await loadStore();
    useAudioStore.getState().setHumanize(0);
    push.mockClear();

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().humanize).toBe(0);
    expect(push).not.toHaveBeenCalled();
  });
});

// docs/specs/WORLD_MELODY.md §1.15 / docs/tasks/WORLD_MELODY.md Task 27: the world tune's dial, a Pacing scalar in whole
// percent, drawn with each world's name as the tempo is (never carried from world to world, as Humanize is) and PUSHED
// to the engine (AudioEngine.setTuneAmount): the playback loop never reads this store.
describe('useAudioStore - tuneAmount / setTuneAmount (the world melody dial)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  // The mock outlives vi.resetModules, so it is cleared BEFORE the store is imported: the seeding push happens at import.
  async function loadStore() {
    const { AudioEngine } = await import('../engine/AudioEngine');
    const push = vi.mocked(AudioEngine.setTuneAmount);
    push.mockClear();
    const { useAudioStore } = await import('./audioStore');
    const { CLASSIC } = await import('../data/bands/classic');
    const { generateTuneAmount } = await import('../utils/globalAudioSeed');
    const { useAttenuationStyleStore, selectCurrentAttenuationStyle } = await import('./attenuationStyleStore');
    const style = () => selectCurrentAttenuationStyle(useAttenuationStyleStore.getState())!;
    return { useAudioStore, push, AudioEngine, band: CLASSIC.tuneAmount, generateTuneAmount, useAttenuationStyleStore, style };
  }

  it('on module load the dial is a whole number inside its band: the draw of the world name', async () => {
    const { useAudioStore, band, generateTuneAmount, style } = await loadStore();
    const { tuneAmount } = useAudioStore.getState();
    expect(Number.isInteger(tuneAmount)).toBe(true);
    expect(tuneAmount).toBeGreaterThanOrEqual(band.min);
    expect(tuneAmount).toBeLessThanOrEqual(band.max);
    expect(tuneAmount).toBe(generateTuneAmount(style().id, style().name));
  });

  it('pushes the drawn value to the engine once, on module load', async () => {
    const { useAudioStore, push } = await loadStore();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(useAudioStore.getState().tuneAmount);
  });

  it('is 0, off, until the first draw: with no world named when the store loads, nothing is drawn or pushed', async () => {
    const { AudioEngine } = await import('../engine/AudioEngine');
    const push = vi.mocked(AudioEngine.setTuneAmount);
    push.mockClear();
    const { useAttenuationStyleStore } = await import('./attenuationStyleStore');
    useAttenuationStyleStore.setState({ currentAttenuationStyleId: 'no-such-world' });
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().tuneAmount).toBe(0);
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    [42.9, 42],
    [55, 55],
    [0, 0],
    [100, 100],
    [150, 100],
    [-5, 0],
    [-0.5, 0],
    [0.9, 0],
    [Infinity, 100],
    [-Infinity, 0],
    [NaN, 0],
  ])('setTuneAmount(%s) stores %s and pushes the same stored value to the engine', async (given, stored) => {
    const { useAudioStore, push } = await loadStore();
    push.mockClear();

    useAudioStore.getState().setTuneAmount(given);

    expect(useAudioStore.getState().tuneAmount).toBe(stored);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(stored);
  });

  it('setTuneAmount calls no other engine setter, and moves nothing else in the store', async () => {
    const { useAudioStore, AudioEngine } = await loadStore();
    const others = Object.entries(AudioEngine).filter(([name]) => name !== 'setTuneAmount').map(([, fn]) => vi.mocked(fn as () => void));
    const callsBefore = others.map((fn) => fn.mock.calls.length);
    const { tuneAmount: _was, ...before } = useAudioStore.getState();

    useAudioStore.getState().setTuneAmount(15);

    expect(others.map((fn) => fn.mock.calls.length)).toEqual(callsBefore);
    const { tuneAmount, ...after } = useAudioStore.getState();
    expect(tuneAmount).toBe(15);
    expect(after).toEqual(before);
  });

  it('regenerateTuneAmountFromSeed draws the name given and pushes it, a hand-set value replaced', async () => {
    const { useAudioStore, push, generateTuneAmount, band } = await loadStore();
    useAudioStore.getState().setTuneAmount(20); // outside the band, so it cannot be a draw
    expect(band.min).toBeGreaterThan(20);
    push.mockClear();

    useAudioStore.getState().regenerateTuneAmountFromSeed('a-different-as-id', 'Zenith');

    const drawn = generateTuneAmount('a-different-as-id', 'Zenith');
    expect(useAudioStore.getState().tuneAmount).toBe(drawn);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(drawn);
  });

  it('a change of the world name draws the dial again and pushes it: it is not carried from world to world', async () => {
    const { useAudioStore, push, generateTuneAmount, useAttenuationStyleStore, style } = await loadStore();
    useAudioStore.getState().setTuneAmount(20);
    useAudioStore.getState().setHumanize(18);
    push.mockClear();

    const next = { ...style(), id: 'tune-dial-second-world', name: 'Zenith' };
    useAttenuationStyleStore.getState().addAttenuationStyle(next);
    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId(next.id);

    const drawn = generateTuneAmount(next.id, next.name);
    expect(useAudioStore.getState().tuneAmount).toBe(drawn);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith(drawn);
    // Humanize, on its own seed-once path, is carried; the dial is not built on it.
    expect(useAudioStore.getState().humanize).toBe(18);

    // And again on the next name: a hand-set 0 is a value like any other, and it is replaced too.
    useAudioStore.getState().setTuneAmount(0);
    push.mockClear();
    const third = { ...style(), id: 'tune-dial-third-world', name: 'Halcyon Drift' };
    useAttenuationStyleStore.getState().addAttenuationStyle(third);
    useAttenuationStyleStore.getState().setCurrentAttenuationStyleId(third.id);
    expect(useAudioStore.getState().tuneAmount).toBe(generateTuneAmount(third.id, third.name));
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('a draw of the Audio Rig for another name leaves the dial alone: only its own draw moves it', async () => {
    const { useAudioStore, push } = await loadStore();
    useAudioStore.getState().setTuneAmount(20);
    push.mockClear();

    useAudioStore.getState().regenerateGlobalAudioFromSeed('a-different-as-id', 'Zenith');
    useAudioStore.getState().regenerateBpmFromSeed('a-different-as-id', 'Zenith');

    expect(useAudioStore.getState().tuneAmount).toBe(20);
    expect(push).not.toHaveBeenCalled();
  });
});

describe('useAudioStore - volume / setVolume / setMuted (docs/specs/archive/GLOBAL_VOLUME_CONTROL.md §1.3, §4)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('defaults volume to 1 on a fresh module import', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().volume).toBe(1);
  });

  it('setVolume updates store.volume to exactly the given value', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setVolume(0.42);
    expect(useAudioStore.getState().volume).toBe(0.42);
  });

  it('setVolume calls AudioEngine.setMasterVolume with volumePositionToGain(volume), not the raw position', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const { volumePositionToGain } = await import('../engine/audioEngine/volumeTaper');
    vi.clearAllMocks();

    useAudioStore.getState().setVolume(0.5);

    expect(AudioEngine.setMasterVolume).toHaveBeenCalledWith(volumePositionToGain(0.5));
  });

  it('setVolume clears isMuted, even when it was already true — dragging the slider while muted auto-unmutes to the dragged-to level', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.setState({ isMuted: true });

    useAudioStore.getState().setVolume(0.8);

    expect(useAudioStore.getState().isMuted).toBe(false);
  });

  it('setVolume is a harmless no-op on isMuted when it was already false', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.setState({ isMuted: false });

    useAudioStore.getState().setVolume(0.3);

    expect(useAudioStore.getState().isMuted).toBe(false);
  });

  it('setMuted(true) sets isMuted and calls AudioEngine.setMasterVolume(0), without touching volume', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setVolume(0.65);
    const { AudioEngine } = await import('../engine/AudioEngine');
    vi.clearAllMocks();

    useAudioStore.getState().setMuted(true);

    expect(useAudioStore.getState().isMuted).toBe(true);
    expect(useAudioStore.getState().volume).toBe(0.65);
    expect(AudioEngine.setMasterVolume).toHaveBeenCalledWith(0);
  });

  it('setMuted(false) reads the LIVE volume already in state — not a stale/default snapshot', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const { volumePositionToGain } = await import('../engine/audioEngine/volumeTaper');
    // Set a non-default volume, then mute — mirroring the real interaction order
    // (drag to 0.7, then mute) — without going through setVolume's own auto-unmute,
    // so isMuted genuinely starts true here.
    useAudioStore.setState({ volume: 0.7, isMuted: true });
    vi.clearAllMocks();

    useAudioStore.getState().setMuted(false);

    expect(useAudioStore.getState().isMuted).toBe(false);
    expect(AudioEngine.setMasterVolume).toHaveBeenCalledWith(volumePositionToGain(0.7));
  });

  it('preMuteVolume/setPreMuteVolume no longer exist on the store', async () => {
    const { useAudioStore } = await import('./audioStore');
    const state = useAudioStore.getState();
    expect('preMuteVolume' in state).toBe(false);
    expect('setPreMuteVolume' in state).toBe(false);
  });
});

describe('useAudioStore - robotLoad / effectsLoad / soundingRobotIds (docs/specs/archive/AUDIO_LOAD_BUDGET.md §3, §4)', () => {
  const originalMatchMedia = window.matchMedia;

  /** Stub `(pointer: coarse)` — jsdom has no matchMedia of its own. */
  function stubCoarsePointer(coarse: boolean) {
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(pointer: coarse)' && coarse,
    })) as unknown as typeof window.matchMedia;
  }

  /** Load a fresh copy of the store as if the page had booted with this query string. */
  async function loadFreshWithQuery(query: string) {
    window.history.replaceState({}, '', `/${query}`);
    vi.resetModules();
    return import('./audioStore');
  }

  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    window.matchMedia = originalMatchMedia;
    vi.resetModules();
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    window.matchMedia = originalMatchMedia;
    vi.resetModules();
  });

  describe('robotLoad / effectsLoad at boot', () => {
    it('are both 1 (Full, today’s behavior) with no params on a desktop-like device', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      expect(useAudioStore.getState().robotLoad).toBe(1);
      expect(useAudioStore.getState().effectsLoad).toBe(1);
    });

    it('?load= pins both axes together: 0.2 with light, 0.6 with standard, 1 with full', async () => {
      for (const [preset, value] of [
        ['light', 0.2],
        ['standard', 0.6],
        ['full', 1],
      ] as const) {
        const { useAudioStore } = await loadFreshWithQuery(`?load=${preset}`);
        expect(useAudioStore.getState().robotLoad).toBe(value);
        expect(useAudioStore.getState().effectsLoad).toBe(value);
      }
    });

    it('?fxLoad= pins the effects axis independently of ?load=', async () => {
      const { useAudioStore } = await loadFreshWithQuery('?load=full&fxLoad=light');
      expect(useAudioStore.getState().robotLoad).toBe(1);
      expect(useAudioStore.getState().effectsLoad).toBe(0.2);
    });

    it('falls back to detection for an invalid ?load=, on both axes', async () => {
      expect((await loadFreshWithQuery('?load=bogus')).useAudioStore.getState().robotLoad).toBe(1);
      expect((await loadFreshWithQuery('?load=bogus')).useAudioStore.getState().effectsLoad).toBe(1);
      stubCoarsePointer(true);
      expect((await loadFreshWithQuery('?load=bogus')).useAudioStore.getState().robotLoad).toBe(0.2);
      expect((await loadFreshWithQuery('?load=bogus')).useAudioStore.getState().effectsLoad).toBe(0.2);
    });

    it('default to Light (0.2) on a coarse-pointer, phone-like device', async () => {
      stubCoarsePointer(true);
      const { useAudioStore } = await loadFreshWithQuery('');
      expect(useAudioStore.getState().robotLoad).toBe(0.2);
      expect(useAudioStore.getState().effectsLoad).toBe(0.2);
    });

    it('does not throw when matchMedia is missing or throws — it just reads as a non-phone', async () => {
      // @ts-expect-error — simulating an environment without matchMedia
      window.matchMedia = undefined;
      expect((await loadFreshWithQuery('')).useAudioStore.getState().robotLoad).toBe(1);
      window.matchMedia = (() => {
        throw new Error('no matchMedia here');
      }) as unknown as typeof window.matchMedia;
      expect((await loadFreshWithQuery('')).useAudioStore.getState().effectsLoad).toBe(1);
    });
  });

  describe('setRobotLoad / setEffectsLoad', () => {
    it('each set their own axis to exactly the given value, leaving the other alone', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setRobotLoad(0.37);
      expect(useAudioStore.getState().robotLoad).toBe(0.37);
      expect(useAudioStore.getState().effectsLoad).toBe(1);
      useAudioStore.getState().setEffectsLoad(0.12);
      expect(useAudioStore.getState().effectsLoad).toBe(0.12);
      expect(useAudioStore.getState().robotLoad).toBe(0.37);
    });

    it('each clamp to [0, 1] and treat NaN as Full', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setRobotLoad(-1);
      expect(useAudioStore.getState().robotLoad).toBe(0);
      useAudioStore.getState().setRobotLoad(2);
      expect(useAudioStore.getState().robotLoad).toBe(1);
      useAudioStore.getState().setRobotLoad(0.4);
      useAudioStore.getState().setRobotLoad(NaN);
      expect(useAudioStore.getState().robotLoad).toBe(1);

      useAudioStore.getState().setEffectsLoad(-1);
      expect(useAudioStore.getState().effectsLoad).toBe(0);
      useAudioStore.getState().setEffectsLoad(2);
      expect(useAudioStore.getState().effectsLoad).toBe(1);
    });

    it('are plain state writes: no engine call, and no other field changes', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      const { AudioEngine } = await import('../engine/AudioEngine');
      vi.clearAllMocks();
      const before = { ...useAudioStore.getState() };

      useAudioStore.getState().setRobotLoad(0.2);

      for (const fn of Object.values(AudioEngine)) expect(fn).not.toHaveBeenCalled();
      const after = useAudioStore.getState();
      expect(after.robotLoad).toBe(0.2);
      expect({ ...after, robotLoad: before.robotLoad }).toEqual(before);
    });
  });

  describe('soundingRobotIds', () => {
    it('defaults to an empty list', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      expect(useAudioStore.getState().soundingRobotIds).toEqual([]);
    });

    it('is written by setSoundingRobotIds', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setSoundingRobotIds(['r1', 'r2']);
      expect(useAudioStore.getState().soundingRobotIds).toEqual(['r1', 'r2']);
    });

    it('does not write, and so does not notify subscribers, when the set is unchanged', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setSoundingRobotIds(['r1', 'r2']);
      const stored = useAudioStore.getState().soundingRobotIds;
      const listener = vi.fn();
      const unsubscribe = useAudioStore.subscribe(listener);

      useAudioStore.getState().setSoundingRobotIds(['r1', 'r2']); // same content, new array
      useAudioStore.getState().setSoundingRobotIds(stored); // the very same array

      expect(listener).not.toHaveBeenCalled();
      expect(useAudioStore.getState().soundingRobotIds).toBe(stored);

      useAudioStore.getState().setSoundingRobotIds(['r2', 'r1']); // a different order IS a change (arrival order matters)
      expect(listener).toHaveBeenCalledTimes(1);
      unsubscribe();
    });

    it('treats a shrunken or emptied set as a change', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setSoundingRobotIds(['r1', 'r2']);
      useAudioStore.getState().setSoundingRobotIds(['r1']);
      expect(useAudioStore.getState().soundingRobotIds).toEqual(['r1']);
      useAudioStore.getState().setSoundingRobotIds([]);
      expect(useAudioStore.getState().soundingRobotIds).toEqual([]);
    });

    it('is not changed by setRobotLoad/setEffectsLoad (only the budget system derives it)', async () => {
      const { useAudioStore } = await loadFreshWithQuery('');
      useAudioStore.getState().setSoundingRobotIds(['r1']);
      useAudioStore.getState().setRobotLoad(0.1);
      useAudioStore.getState().setEffectsLoad(0.1);
      expect(useAudioStore.getState().soundingRobotIds).toEqual(['r1']);
    });
  });

  it('stays JSON-serialisable with both fields set (state holds no runtime objects)', async () => {
    const { useAudioStore } = await loadFreshWithQuery('?load=light');
    useAudioStore.getState().setSoundingRobotIds(['r1', 'r2']);
    const roundTripped = JSON.parse(JSON.stringify(useAudioStore.getState()));
    expect(roundTripped.robotLoad).toBe(0.2);
    expect(roundTripped.effectsLoad).toBe(0.2);
    expect(roundTripped.soundingRobotIds).toEqual(['r1', 'r2']);
  });
});

describe('useAudioStore - filterLinksHeldOff / driftHeldOff (docs/tasks/LFO_BANK.md Task 3)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('starts with filter links not held off and drift not held off', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().filterLinksHeldOff).toBe(false);
    expect(useAudioStore.getState().driftHeldOff).toBe(false);
  });

  it('setFilterLinksHeldOff writes once', async () => {
    const { useAudioStore } = await import('./audioStore');
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);

    useAudioStore.getState().setFilterLinksHeldOff(true);

    expect(useAudioStore.getState().filterLinksHeldOff).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('a repeat with the same value is a no-op write', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setFilterLinksHeldOff(true);
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);

    useAudioStore.getState().setFilterLinksHeldOff(true);

    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('setDriftHeldOff writes only when the flag changes', async () => {
    const { useAudioStore } = await import('./audioStore');
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);

    useAudioStore.getState().setDriftHeldOff(false); // already false
    expect(listener).not.toHaveBeenCalled();

    useAudioStore.getState().setDriftHeldOff(true);
    expect(useAudioStore.getState().driftHeldOff).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('stays JSON-serialisable with both set', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setFilterLinksHeldOff(true);
    useAudioStore.getState().setDriftHeldOff(true);
    const roundTripped = JSON.parse(JSON.stringify(useAudioStore.getState()));
    expect(roundTripped.filterLinksHeldOff).toBe(true);
    expect(roundTripped.driftHeldOff).toBe(true);
  });
});

describe('useAudioStore - reverbHeldOff (Light tier standing cost T19)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('starts not held off; setReverbHeldOff writes once and a repeat is a no-op write', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().reverbHeldOff).toBe(false);
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);
    useAudioStore.getState().setReverbHeldOff(true);
    expect(useAudioStore.getState().reverbHeldOff).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    useAudioStore.getState().setReverbHeldOff(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useAudioStore.getState().effectsHeldOff).toBe(false);
    expect(JSON.parse(JSON.stringify(useAudioStore.getState())).reverbHeldOff).toBe(true);
    unsubscribe();
  });
});

describe('useAudioStore - effectsHeldOff (Light tier standing cost T11)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('starts with the effects not held off', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().effectsHeldOff).toBe(false);
  });

  it('setEffectsHeldOff writes once, and a repeat with the same value is a no-op write', async () => {
    const { useAudioStore } = await import('./audioStore');
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);

    useAudioStore.getState().setEffectsHeldOff(true);
    expect(useAudioStore.getState().effectsHeldOff).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    useAudioStore.getState().setEffectsHeldOff(true);
    expect(listener).toHaveBeenCalledTimes(1);

    useAudioStore.getState().setEffectsHeldOff(false);
    expect(useAudioStore.getState().effectsHeldOff).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('is independent of the LFO held-off flags', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setEffectsHeldOff(true);
    expect(useAudioStore.getState().driftHeldOff).toBe(false);
    expect(useAudioStore.getState().filterLinksHeldOff).toBe(false);
    expect(useAudioStore.getState().busFilterLinksHeldOff).toBe(false);
  });

  it('stays JSON-serialisable', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setEffectsHeldOff(true);
    expect(JSON.parse(JSON.stringify(useAudioStore.getState())).effectsHeldOff).toBe(true);
  });
});

describe('useAudioStore - busFilterLinksHeldOff (Robot Articulation T14b)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('starts with the robot bus-filter links not held off', async () => {
    const { useAudioStore } = await import('./audioStore');
    expect(useAudioStore.getState().busFilterLinksHeldOff).toBe(false);
  });

  it('setBusFilterLinksHeldOff writes once, and a repeat with the same value is a no-op write', async () => {
    const { useAudioStore } = await import('./audioStore');
    const listener = vi.fn();
    const unsubscribe = useAudioStore.subscribe(listener);

    useAudioStore.getState().setBusFilterLinksHeldOff(true);
    expect(useAudioStore.getState().busFilterLinksHeldOff).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    useAudioStore.getState().setBusFilterLinksHeldOff(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('is independent of the global filter and drift flags', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setBusFilterLinksHeldOff(true);
    expect(useAudioStore.getState().filterLinksHeldOff).toBe(false);
    expect(useAudioStore.getState().driftHeldOff).toBe(false);
    useAudioStore.getState().setFilterLinksHeldOff(true);
    useAudioStore.getState().setBusFilterLinksHeldOff(false);
    expect(useAudioStore.getState().filterLinksHeldOff).toBe(true);
  });

  it('stays JSON-serialisable', async () => {
    const { useAudioStore } = await import('./audioStore');
    useAudioStore.getState().setBusFilterLinksHeldOff(true);
    expect(JSON.parse(JSON.stringify(useAudioStore.getState())).busFilterLinksHeldOff).toBe(true);
  });
});

// docs/tasks/OFF_SCREEN_FINAL_FIXES.md F17: applyGlobalHalfMoves writes only the moved fields. A moved field the new draw
// lacks (a Sync pick gone Free; no real theme column reaches it) is removed, never left as `sync: undefined` or as the
// old pick, and the block is pushed again so its setter resolves it Free.
describe('useAudioStore - applyGlobalHalfMoves (final fixes F17)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('a moved Sync pick the new draw lacks leaves the Delay Free: no sync key, the Free time pushed, every other field standing', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { AudioEngine } = await import('../engine/AudioEngine');
    const { NOTE_VALUES } = await import('../data/noteValues');
    const store = useAudioStore.getState();
    store.setGlobalAudio('delay', { delayTime: 0.3, feedback: 0.45 });
    useAudioStore.setState((s) => ({ globalAudio: { ...s.globalAudio, delay: { ...s.globalAudio.delay, sync: NOTE_VALUES[2] } } }));
    vi.mocked(AudioEngine.setGlobalDelay).mockClear();

    store.applyGlobalHalfMoves({ globalAudio: { delay: { sync: undefined } }, lfoBank: {}, globalLfoLinks: {} });

    const { delay } = useAudioStore.getState().globalAudio;
    expect('sync' in delay).toBe(false);
    expect(delay.feedback).toBe(0.45);
    expect(AudioEngine.setGlobalDelay).toHaveBeenCalledWith(expect.objectContaining({ delayTime: 0.3 }));
  });

  it('a lane whose moved pick the new draw lacks goes Free, and its other fields stand', async () => {
    const { useAudioStore } = await import('./audioStore');
    const { NOTE_VALUES } = await import('../data/noteValues');
    const store = useAudioStore.getState();
    store.replaceLfoBankLane('a', { ...store.lfoBank.a, rate: 0.5, sync: NOTE_VALUES[2] });

    useAudioStore.getState().applyGlobalHalfMoves({ globalAudio: {}, lfoBank: { a: { sync: undefined } }, globalLfoLinks: {} });

    const lane = useAudioStore.getState().lfoBank.a;
    expect('sync' in lane).toBe(false);
    expect(lane.rate).toBe(0.5);
  });
});

// docs/tasks/OFF_SCREEN_FINAL_FIXES.md F21 (Crawford, 2026-11-01: "a new tempo should impact all notes"): a theme's new
// tempo snaps every Sync pick it no longer allows to the nearest note it does allow; a pick still allowed stays.
describe('useAudioStore - applyGlobalHalfMoves snaps the Sync picks a new tempo disallows (final fixes F21)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  const setup = async () => {
    const { useAudioStore } = await import('./audioStore');
    const notes = await import('../data/noteValues');
    const tempo = await import('../utils/tempoSync');
    const NEW_BPM = 200;
    const has = (list: readonly import('../data/noteValues').NoteValue[], nv: import('../data/noteValues').NoteValue) =>
      list.some((a) => notes.noteValueEquals(a, nv));
    return { useAudioStore, notes, tempo, NEW_BPM, has };
  };

  it('a bank lane on a note the new tempo disallows snaps to the nearest allowed one; one still allowed stays', async () => {
    const { useAudioStore, notes, tempo, NEW_BPM, has } = await setup();
    const allowed = tempo.allowedLaneNoteValues(NEW_BPM);
    const disallowed = notes.NOTE_VALUES.find((nv) => !has(allowed, nv))!;
    expect(disallowed, 'a note 200 BPM disallows for a lane').toBeDefined();
    const kept = allowed[0];
    const store = useAudioStore.getState();
    store.replaceLfoBankLane('a', { ...store.lfoBank.a, sync: disallowed });
    store.replaceLfoBankLane('b', { ...store.lfoBank.b, sync: kept });

    useAudioStore.getState().applyGlobalHalfMoves({ bpm: NEW_BPM, globalAudio: {}, lfoBank: {}, globalLfoLinks: {} });

    const { lfoBank } = useAudioStore.getState();
    expect(lfoBank.a.sync).toEqual(notes.nearestNoteValue(notes.noteValueHz(disallowed, NEW_BPM), NEW_BPM, allowed, 'hz'));
    expect(has(allowed, lfoBank.a.sync!)).toBe(true);
    expect(lfoBank.b.sync).toEqual(kept);
  });

  /** A tempo and a note that tempo disallows in `allowedAt`'s range, from a spread of tempos. */
  const offTempo = async (allowedAt: (bpm: number) => import('../data/noteValues').NoteValue[]) => {
    const notes = await import('../data/noteValues');
    for (const bpm of [30, 40, 60, 200, 300]) {
      const allowed = allowedAt(bpm);
      const note = notes.NOTE_VALUES.find((nv) => !allowed.some((a) => notes.noteValueEquals(a, nv)));
      if (note && allowed.length > 0) return { bpm, note, allowed };
    }
    throw new Error('no tempo disallows a note in this range');
  };

  it('the Delay on a note the new tempo disallows snaps to the nearest allowed one, in seconds', async () => {
    const { useAudioStore, notes, tempo } = await setup();
    const { bpm, note, allowed } = await offTempo(tempo.allowedDelayNoteValues);
    useAudioStore.setState((st) => ({ globalAudio: { ...st.globalAudio, delay: { ...st.globalAudio.delay, sync: note } } }));
    useAudioStore.getState().applyGlobalHalfMoves({ bpm, globalAudio: {}, lfoBank: {}, globalLfoLinks: {} });
    expect(useAudioStore.getState().globalAudio.delay.sync).toEqual(
      notes.nearestNoteValue(notes.noteValueSeconds(note, bpm), bpm, allowed, 'seconds'),
    );
  });

  it('a synced-rate block on a note the new tempo disallows snaps to the nearest allowed one over the pedal range', async () => {
    const { useAudioStore, notes, tempo } = await setup();
    const { PEDAL_RATE_RANGE_HZ } = await import('../types/globalAudio');
    const { bpm, note, allowed } = await offTempo((b) => tempo.allowedRateNoteValues(b, PEDAL_RATE_RANGE_HZ));
    useAudioStore.setState((st) => ({ globalAudio: { ...st.globalAudio, chorus: { ...st.globalAudio.chorus, sync: note } } }));
    useAudioStore.getState().applyGlobalHalfMoves({ bpm, globalAudio: {}, lfoBank: {}, globalLfoLinks: {} });
    expect(useAudioStore.getState().globalAudio.chorus.sync).toEqual(
      notes.nearestNoteValue(notes.noteValueHz(note, bpm), bpm, allowed, 'hz'),
    );
  });

  it('moves with no new tempo snap nothing', async () => {
    const { useAudioStore, notes, tempo, NEW_BPM, has } = await setup();
    const disallowed = notes.NOTE_VALUES.find((nv) => !has(tempo.allowedLaneNoteValues(NEW_BPM), nv))!;
    useAudioStore.getState().setBPM(NEW_BPM);
    const store = useAudioStore.getState();
    store.replaceLfoBankLane('a', { ...store.lfoBank.a, sync: disallowed });
    useAudioStore.getState().applyGlobalHalfMoves({ globalAudio: {}, lfoBank: {}, globalLfoLinks: {} });
    expect(useAudioStore.getState().lfoBank.a.sync).toEqual(disallowed);
  });
});

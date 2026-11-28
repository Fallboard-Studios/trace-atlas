// ========================================
// IMPORTS
// ========================================
import { create } from 'zustand';

import { AudioEngine } from '../engine/AudioEngine';
import { wireGlobalFxChain } from '../engine/audioEngine/globalFx';
import { volumePositionToGain } from '../engine/audioEngine/volumeTaper';
import { lfoEngine } from '../engine/lfoEngine';
import {
  generateGlobalAudioSettings,
  generateLfoBankSettings,
  generateGlobalLfoLinks,
  generatePingVarianceAutomation,
  generateSwellFrequency,
  generateSwellDuration,
  generateHumanize,
  generateTuneAmount,
} from '../utils/globalAudioSeed';
import { AUDIO_LOAD_PRESETS, HUMANIZE_MIN_MS, HUMANIZE_MAX_MS, TUNE_AMOUNT_MAX, TUNE_AMOUNT_MIN } from '../constants';
import { clampAudioLoad, detectCoarsePointer, resolveInitialAudioLoad, resolveInitialEffectsLoad } from '../utils/audioBudget';
import { generateAttenuationStyleBpm } from '../utils/bpmSeed';
import {
  allowedDelayNoteValues,
  allowedLaneNoteValues,
  allowedRateNoteValues,
  delayToFree,
  delayToSync,
  laneToFree,
  laneToSync,
  resolveDelayTimeSeconds,
  resolveLaneForEngine,
  resolveLaneRateHz,
  resolveSyncedRateHz,
  syncedRateToFree,
  syncedRateToSync,
} from '../utils/tempoSync';
import { useAttenuationStyleStore, selectCurrentAttenuationStyle } from './attenuationStyleStore';
import { DEFAULT_LFO_LINK, DEFAULT_BANK_LFO } from '../data/lfoConfig';
import { isNoteValue, nearestNoteValue, noteValueEquals, noteValueHz, noteValueSeconds, type NoteValue } from '../data/noteValues';
import { withLoading } from '../data/bands/loadingContext';
import type { LoadingIdentity } from '../data/bands/loadingIdentity';
import { deepEqual } from '../utils/math';

import type { DelaySettings, GlobalAudioSettings } from '../types/globalAudio';
import {
  DEFAULT_GLOBAL_AUDIO_SETTINGS,
  PEDAL_RATE_RANGE_HZ,
  PEDAL_RATE_STEP_HZ,
  SYNCED_RATE_KEYS,
  type SyncedRateKey,
} from '../types/globalAudio';
import {
  GLOBAL_LFO_TARGET_IDS,
  LFO_LANE_IDS,
  type GlobalLfoTargetId,
  type LfoLaneId,
  type BankLfoSettings,
  type LfoLink,
} from '../types/lfo';

// ========================================
// TYPES
// ========================================

/** Keys of GlobalAudioSettings that are effect-param objects (excludes the one top-level flag). */
type EffectKey = Exclude<keyof GlobalAudioSettings, 'compressorBeforeDelay'>;

/**
 * What a loading change moves in the global half (docs/tasks/OFF_SCREEN_FINAL_FIXES.md F17): the tempo when it moves, and
 * per Audio Rig block, bank lane and global link, only the fields whose seeded value moves, as the new loading draws
 * them. A block's `sync` is one field, compared whole: the Sync pick. Built by deriveGlobalHalfMoves, written by
 * applyGlobalHalfMoves.
 */
export interface GlobalHalfMoves {
  bpm?: number;
  /** The timing scatter, when the loading's `humanize` band moves its draw (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6). */
  humanize?: number;
  /** The world tune's dial, when the loading's `tuneAmount` band moves its draw (docs/specs/WORLD_MELODY.md §1.15). */
  tuneAmount?: number;
  globalAudio: { [K in EffectKey]?: Partial<GlobalAudioSettings[K]> };
  lfoBank: { [L in LfoLaneId]?: Partial<BankLfoSettings> };
  globalLfoLinks: { [T in GlobalLfoTargetId]?: Partial<LfoLink> };
}

/**
 * The engine is seconds-only (docs/specs/FREE_SYNC_TOGGLE.md §1.3): a Delay partial that carries
 * `delayTime` or `sync` is pushed with its time RESOLVED from the stored Delay at `bpm`, and `sync`
 * never reaches the engine. Anything else — an Audio Swell's `{ wet }`, a `{ feedback }` edit — is
 * forwarded exactly as given, so a synced Delay's time isn't re-pushed on every swell tick. Reads the
 * store lazily (it runs only from inside setGlobalAudio, after the merge), so GLOBAL_SETTER below
 * still builds at module scope without touching useAudioStore during import.
 */
function setGlobalDelayResolved(params: Partial<DelaySettings>): void {
  if (!('delayTime' in params) && !('sync' in params)) {
    AudioEngine.setGlobalDelay(params);
    return;
  }
  const { sync: _sync, ...rest } = params;
  const { globalAudio, bpm } = useAudioStore.getState();
  AudioEngine.setGlobalDelay({ ...rest, delayTime: resolveDelayTimeSeconds(globalAudio.delay, bpm) });
}

/** What a synced-rate block's engine setter takes: Hz only, never a `sync`. */
type EngineRateBlock<K extends SyncedRateKey> = Partial<Omit<GlobalAudioSettings[K], 'sync'>>;

/** The engine setter of a synced-rate block. Looked up at call time, unlike GLOBAL_SETTER's direct entries, so a
 *  vi.spyOn on one of these setters after import still sees the store's pushes (AudioRigEffectPanel.test.tsx). */
function engineRateSetter<K extends SyncedRateKey>(key: K): (params: EngineRateBlock<K>) => void {
  const setters: { [P in SyncedRateKey]: (params: EngineRateBlock<P>) => void } = {
    phaser: AudioEngine.setGlobalPhaser,
    chorus: AudioEngine.setGlobalChorus,
    tremolo: AudioEngine.setGlobalTremolo,
    vibrato: AudioEngine.setGlobalVibrato,
  };
  return setters[key];
}

/** The engine-facing copy of a whole synced-rate block: `sync` stripped, `rate` resolved to Hz at `bpm`. */
function resolvedRateBlock<K extends SyncedRateKey>(block: GlobalAudioSettings[K], bpm: number): EngineRateBlock<K> {
  const { sync: _sync, ...rest } = block;
  return { ...rest, rate: resolveSyncedRateHz(block, bpm, PEDAL_RATE_RANGE_HZ) } as EngineRateBlock<K>;
}

/**
 * The synced-rate counterpart of setGlobalDelayResolved, one per block (docs/specs/GLOBAL_PEDALS.md §1.4, generalised
 * from the Phaser's, docs/specs/GLOBAL_MODULATION_COLOUR.md §1.4): the engine hears Hz only, so a partial that carries
 * `rate` or `sync` is pushed with its rate RESOLVED from the stored block at `bpm` and `sync` never reaches the engine.
 * Any other edit is forwarded exactly as given, so a synced rate is not re-pushed on every unrelated edit. Reads the
 * store lazily, as the Delay's does.
 */
function setGlobalRateResolved<K extends SyncedRateKey>(key: K): (params: Partial<GlobalAudioSettings[K]>) => void {
  return (params) => {
    if (!('rate' in params) && !('sync' in params)) {
      engineRateSetter(key)(params as EngineRateBlock<K>);
      return;
    }
    const { sync: _sync, ...rest } = params;
    const { globalAudio, bpm } = useAudioStore.getState();
    engineRateSetter(key)({ ...rest, rate: resolveSyncedRateHz(globalAudio[key], bpm, PEDAL_RATE_RANGE_HZ) } as EngineRateBlock<K>);
  };
}

/**
 * `partial` minus every undefined-valued key. A merge spreads `undefined` over a stored value as
 * readily as a real one, so without this `{ sync: undefined }` would land an `undefined`-valued
 * key in state (docs/specs/FREE_SYNC_TOGGLE.md §3: a Free result carries NO `sync` key, never
 * `sync: undefined`) and act as a hidden Sync -> Free path that bypasses the mode actions. With it,
 * an undefined-valued key is simply not an edit: a merge can never delete a key.
 */
function definedKeys<T extends object>(partial: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(partial).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/** Routes a setGlobalAudio(effect, partial, time?) call to its matching AudioEngine setter. Only the setters a global
 *  swell reaches (EQ, LPF, HPF) declare the time; the rest take one parameter and are assignable as they are. */
const GLOBAL_SETTER: { [K in EffectKey]: (params: Partial<GlobalAudioSettings[K]>, time?: number) => void } = {
  compressor: AudioEngine.setGlobalCompressor,
  eq3: AudioEngine.setGlobalEQ,
  filterLPF: AudioEngine.setGlobalFilterLPF,
  filterHPF: AudioEngine.setGlobalFilterHPF,
  limiter: AudioEngine.setGlobalLimiter,
  delay: setGlobalDelayResolved,
  reverb: AudioEngine.setGlobalReverb,
  distortion: AudioEngine.setGlobalDistortion,
  chebyshev: AudioEngine.setGlobalChebyshev,
  bitCrusher: AudioEngine.setGlobalBitCrusher,
  autoWah: AudioEngine.setGlobalAutoWah,
  phaser: setGlobalRateResolved('phaser'),
  chorus: setGlobalRateResolved('chorus'),
  tremolo: setGlobalRateResolved('tremolo'),
  vibrato: setGlobalRateResolved('vibrato'),
  frequencyShifter: AudioEngine.setGlobalFrequencyShifter,
  stereoWidener: AudioEngine.setGlobalStereoWidener,
};

/**
 * Push every effect's current param values onto AudioEngine's live Tone FX
 * chain. Used both by regenerateGlobalAudioFromSeed (fresh seed values, right
 * after generating them) and by AudioEngine.start() (right after
 * buildGlobalFxChain() constructs fresh nodes — which start on globalFx.ts's
 * own hardcoded construction literals, not whatever's already seeded in the
 * store; regenerateGlobalAudioFromSeed's own push runs at module load, long
 * before those nodes exist, so it lands as a no-op on every one of these
 * setters and needs re-applying once real nodes exist).
 *
 * `bpm` is the tempo a synced Delay resolves at (docs/specs/FREE_SYNC_TOGGLE.md §1.3). It is a
 * parameter, not read from the store, so a caller that is about to change the tempo can pass the
 * one that will actually be in force.
 */
export function applyGlobalAudioToEngine(globalAudio: GlobalAudioSettings, bpm: number): void {
  const { sync: _sync, ...delay } = globalAudio.delay;
  AudioEngine.setGlobalCompressor(globalAudio.compressor);
  AudioEngine.setGlobalEQ(globalAudio.eq3);
  AudioEngine.setGlobalFilterLPF(globalAudio.filterLPF);
  AudioEngine.setGlobalFilterHPF(globalAudio.filterHPF);
  // The colour slot, in chain order (docs/specs/GLOBAL_COLOUR.md §1.4).
  AudioEngine.setGlobalDistortion(globalAudio.distortion);
  AudioEngine.setGlobalChebyshev(globalAudio.chebyshev);
  AudioEngine.setGlobalBitCrusher(globalAudio.bitCrusher);
  // The modulation slot, in chain order after Colour (docs/specs/GLOBAL_MODULATION_COLOUR.md §1.4). The Phaser goes in
  // as Hz with `stages` included, so a restore into a different count rebuilds the node once.
  AudioEngine.setGlobalAutoWah(globalAudio.autoWah);
  AudioEngine.setGlobalPhaser(resolvedRateBlock<'phaser'>(globalAudio.phaser, bpm));
  // Global Pedals, in chain order after the Phaser (docs/specs/GLOBAL_PEDALS.md §1.4): the three LFO pedals as Hz, then
  // the shifter, then the Width stage (which sits after the Compressor, before the Limiter).
  AudioEngine.setGlobalChorus(resolvedRateBlock<'chorus'>(globalAudio.chorus, bpm));
  AudioEngine.setGlobalTremolo(resolvedRateBlock<'tremolo'>(globalAudio.tremolo, bpm));
  AudioEngine.setGlobalVibrato(resolvedRateBlock<'vibrato'>(globalAudio.vibrato, bpm));
  AudioEngine.setGlobalFrequencyShifter(globalAudio.frequencyShifter);
  AudioEngine.setGlobalStereoWidener(globalAudio.stereoWidener);
  AudioEngine.setGlobalLimiter(globalAudio.limiter);
  AudioEngine.setGlobalDelay({ ...delay, delayTime: resolveDelayTimeSeconds(globalAudio.delay, bpm) });
  AudioEngine.setGlobalReverb(globalAudio.reverb);
}

/**
 * Re-push every tempo-synced value's resolved float after a tempo change (docs/specs/FREE_SYNC_TOGGLE.md
 * §1.6). Free values never move with tempo, so they are never touched. Synchronous and safe before audio
 * starts — lfoEngine.setBankRate just records the value until the lanes are primed, and the delay
 * setter no-ops without a node.
 */
/** One whole lane to the bank engine, resolved for it (Hz-only, `sync` stripped). Safe before audio starts:
 *  each setter only records the value until the lanes are primed. */
function pushLaneToEngine(lane: LfoLaneId, settings: BankLfoSettings, bpm: number): void {
  const engineLane = resolveLaneForEngine(settings, bpm);
  lfoEngine.setBankShape(lane, engineLane.shape);
  lfoEngine.setBankRate(lane, engineLane.rate);
  lfoEngine.setBankRateDrift(lane, engineLane.rateDrift);
  lfoEngine.setBankDepthDrift(lane, engineLane.depthDrift);
}

function reapplyTempoSyncedValues(state: Pick<AudioStore, 'bpm' | 'lfoBank' | 'globalAudio'>): void {
  for (const lane of LFO_LANE_IDS) {
    const settings = state.lfoBank[lane];
    if (isNoteValue(settings.sync)) lfoEngine.setBankRate(lane, resolveLaneRateHz(settings, state.bpm));
  }
  const { delay } = state.globalAudio;
  if (isNoteValue(delay.sync)) AudioEngine.setGlobalDelay({ delayTime: resolveDelayTimeSeconds(delay, state.bpm) });
  // The Phaser and the three LFO pedals (docs/specs/GLOBAL_PEDALS.md §1.4): one push each for a synced block, none for a Free one.
  for (const key of SYNCED_RATE_KEYS) {
    const block = state.globalAudio[key];
    if (isNoteValue(block.sync)) {
      engineRateSetter(key)({ rate: resolveSyncedRateHz(block, state.bpm, PEDAL_RATE_RANGE_HZ) });
    }
  }
}

/** Initial lfoBank — DEFAULT_BANK_LFO per lane (inert: rate 0, no drift) until the AS-sync below seeds real values. */
function buildDefaultLfoBank(): Record<LfoLaneId, BankLfoSettings> {
  const result = {} as Record<LfoLaneId, BankLfoSettings>;
  for (const lane of LFO_LANE_IDS) {
    result[lane] = { ...DEFAULT_BANK_LFO };
  }
  return result;
}

/** Initial globalLfoLinks — DEFAULT_LFO_LINK's 7 global entries (lane: null, depth: 0) until the
 *  AS-sync below seeds real values. */
function buildDefaultGlobalLfoLinks(): Record<GlobalLfoTargetId, LfoLink> {
  const result = {} as Record<GlobalLfoTargetId, LfoLink>;
  for (const target of GLOBAL_LFO_TARGET_IDS) {
    result[target] = { ...DEFAULT_LFO_LINK[target] };
  }
  return result;
}

/** Sentinel for "not yet seeded this session" — outside [0, 1], the domain of
 *  every real value (seeded or hand-dragged). regenerateGlobalAudioFromSeed
 *  uses this to seed pingVarianceAutomation exactly once per session and
 *  carry it forward across every later Attenuation Style switch
 *  (docs/specs/archive/PING-VARIANCE-AUTOMATION.md §1.2) — the field-level
 *  equivalent of how compressorBeforeDelay already survives regeneration via
 *  the current-value spread a few lines below, except that field never needs
 *  a "have I seeded yet" check because its generator always returns the
 *  same static default, never a genuinely-seeded value. */
const PING_VARIANCE_AUTOMATION_UNSEEDED = -1;

/** Same shape as PING_VARIANCE_AUTOMATION_UNSEEDED, for the two new Pacing
 *  fields (docs/specs/archive/AUTOMATION_FREQUENCY_DURATION_SPLIT.md §1.5) — outside
 *  each field's real [2, 8] domain. */
const SWELL_FREQUENCY_UNSEEDED = -1;
const SWELL_DURATION_UNSEEDED = -1;

/** Same shape for Humanize (docs/specs/ROBOT_PERFORMANCE.md assumption 9) — outside its real [0, 20] ms domain. */
const HUMANIZE_UNSEEDED = -1;

/**
 * The Robot Load slider's position at page load (docs/specs/archive/AUDIO_LOAD_BUDGET.md §4.2): a valid `?load=`
 * wins, otherwise Light on a coarse-pointer (phone-like) device and Full elsewhere. Browser-only, read
 * once at module load like seedUtils' URL params; anything without a window is Full (today's behavior).
 */
function readInitialRobotLoad(): number {
  if (typeof window === 'undefined') return AUDIO_LOAD_PRESETS.full;
  return resolveInitialAudioLoad({ search: window.location.search, coarsePointer: detectCoarsePointer() });
}

/**
 * The Effects Load slider's position at page load: a valid `?fxLoad=` wins, then `?load=` (so an
 * existing `?load=` link keeps pinning both sliders together), then device detection.
 */
function readInitialEffectsLoad(): number {
  if (typeof window === 'undefined') return AUDIO_LOAD_PRESETS.full;
  return resolveInitialEffectsLoad({ search: window.location.search, coarsePointer: detectCoarsePointer() });
}

export interface AudioStore {
  bpm: number;
  globalAudio: GlobalAudioSettings;
  /** The four LFO Bank lanes — world-level, seeded per Attenuation Style (docs/tasks/LFO_BANK.md Task 8). */
  lfoBank: Record<LfoLaneId, BankLfoSettings>;
  /** One LFO Bank link per global-chain target — seeded per Attenuation Style alongside lfoBank. Additive,
   *  same as lfoBank above. */
  globalLfoLinks: Record<GlobalLfoTargetId, LfoLink>;
  isMuted: boolean;
  /** Live master-volume slider position, [0, 1] — Header's volume slider's single source
   *  of truth. Default 1 (100%), never persisted across sessions. The engine's actual live gain
   *  is `isMuted ? 0 : volumePositionToGain(volume)` — see setVolume/setMuted below.
   *  docs/specs/archive/GLOBAL_VOLUME_CONTROL.md §1.3. */
  volume: number;
  /** Continuous automation-amount fraction, [0, 1] — the Audio Rig's "Ping
   *  Variance Automation" slider, replacing the former audioSwellsEnabled
   *  boolean (docs/specs/archive/PING-VARIANCE-AUTOMATION.md). Read directly by
   *  audioSwells.ts's own tick: a plain UI-adjacent value, not tied to
   *  AudioEngine. Seeded once per session (regenerateGlobalAudioFromSeed's
   *  first call), then carried forward across every future Attenuation Style
   *  switch — freely draggable via the Audio Rig slider at any time. */
  pingVarianceAutomation: number;
  /** Swells per measure ([0, 24], sliderLog) — the Audio Rig's Pacing
   *  "Frequency" slider (docs/specs/archive/AUTOMATION_FREQUENCY_DURATION_SPLIT.md
   *  §1.3). 0 is the sole on/off switch for the whole Audio Swells system
   *  (replacing pingVarianceAutomation's former on/off role). Seeded once
   *  per session, then carried forward across every future Attenuation
   *  Style switch, same as pingVarianceAutomation. */
  swellFrequency: number;
  /** Total swell length in measures ([1, 24], sliderLinear) — the Audio
   *  Rig's Pacing "Duration" slider. Replaces the former per-swell-randomized
   *  independent rising/falling picks with one shared total; the rising/
   *  falling split within that total still varies per swell. Seeded once
   *  per session, carried forward like swellFrequency/pingVarianceAutomation. */
  swellDuration: number;
  /** How far, in whole ms, every robot's notes may land off the grid ([0, 20]) — the Pacing "Humanize" slider
   *  (docs/specs/ROBOT_PERFORMANCE.md assumption 9). Seeded once per session in [2, 6], then carried forward across
   *  Attenuation Style switches like swellDuration. The playback loop never reads this: setHumanize and the seeding
   *  branch PUSH it to AudioEngine.setHumanize. */
  humanize: number;
  /** The world tune's dial, in whole percent ([0, 100]) — the Pacing "Melody" slider (docs/specs/WORLD_MELODY.md
   *  §1.15): the share of the fleet's spans that carry the world's tune, 0 as off. Drawn with each world's name, as
   *  `bpm` is (regenerateTuneAmountFromSeed), so a new name replaces a hand-set value; it is never carried from world
   *  to world as `humanize` is, and it has no unseeded sentinel: 0 until the first draw, at module load. The playback
   *  loop never reads this: setTuneAmount PUSHES it to AudioEngine.setTuneAmount. */
  tuneAmount: number;
  /** The Robot Load slider, [0, 1] — 1 (Full) is today's behavior exactly; lower values cap audible
   *  robots, polyphony and (at load time) latency. Initialised at boot from `?load=` / device detection,
   *  changed only through `setRobotLoad`. docs/specs/archive/AUDIO_LOAD_BUDGET.md. */
  robotLoad: number;
  /** The Effects Load slider, [0, 1] — 1 (Full) is today's behavior exactly; lower values cap drift,
   *  filter LFOs and the robot-LFO count. Initialised at boot from `?fxLoad=` / `?load=` / device
   *  detection, changed only through `setEffectsLoad`. docs/specs/archive/AUDIO_LOAD_BUDGET.md. */
  effectsLoad: number;
  /** Robots currently allowed to sound under the Audio Load budget, in admission order. Derived, and
   *  written only by audioBudgetSystem (via `setSoundingRobotIds`) — never edited by hand. */
  soundingRobotIds: string[];
  /** Whether the dial currently holds the filter (LPF/HPF) LFO links off — their pickers grey out while it does; EQ-gain
   *  links are never affected. Derived; written only by audioBudgetSystem. docs/tasks/LFO_BANK.md Task 3. */
  filterLinksHeldOff: boolean;
  /** Whether the dial currently holds each robot's own bus-filter cutoff LFO link ('bus.frequency') off: true when the
   *  bus tier is off OR the global filter tier is. The Filter subsection's link greys out while it does. Derived; written
   *  only by audioBudgetSystem. Robot Articulation T14b. */
  busFilterLinksHeldOff: boolean;
  /** Whether the dial currently holds drift ("stacked" LFOs) off — the drift sliders grey out while it does. Derived. */
  driftHeldOff: boolean;
  /** Whether the dial currently holds the pedals and colour effects dark (below LOAD_EFFECTS_MIN) — their Mix rows grey
   *  out while it does, the stored Mix kept. Derived; written only by audioBudgetSystem. docs/specs/LIGHT_TIER_STANDING_COST.md H1. */
  effectsHeldOff: boolean;
  /** Whether the dial currently holds the global Reverb off (below LOAD_REVERB_MIN) — its rows and every Reverb send row
   *  grey out while it does, the stored values kept. Derived; written only by audioBudgetSystem. */
  reverbHeldOff: boolean;
  setBPM: (bpm: number) => void;
  /**
   * Reseed `bpm` for the given Attenuation Style — draws a fresh value via
   * generateAttenuationStyleBpm and pushes it through the existing setBPM
   * action (state write + AudioEngine.setBPM). Called from the module-scope
   * Attenuation Style sync below, FIRST, so everything it reseeds afterwards
   * resolves against the new tempo (docs/specs/FREE_SYNC_TOGGLE.md §1.7).
   * A coordinates-only retransmit never reaches it.
   */
  regenerateBpmFromSeed: (attenuationStyleId: string, attenuationStyleName: string) => void;
  /**
   * Merge `partial` into one effect block and push it to the engine. `time` is a pass-through for the swell tick (the
   * Transport callback's time, docs/specs/BEATCLOCK_TRANSPORT_TIME.md §3), handed to the engine setter and never
   * stored; a UI edit passes none and lands now.
   */
  setGlobalAudio: <K extends EffectKey>(
    effect: K,
    partial: Partial<GlobalAudioSettings[K]>,
    time?: number
  ) => void;
  /**
   * Flips Delay Time between Free (Float) and Sync (Anchored) (docs/specs/FREE_SYNC_TOGGLE.md §1.5):
   * Free -> Sync snaps delayTime to the nearest allowed note at the current tempo, Sync -> Free keeps
   * the seconds the user was hearing. A whole-object replacement of `globalAudio.delay`, so the Free
   * result carries no `sync` key; pushes the resolved delayTime to the engine.
   */
  setDelaySyncMode: (synced: boolean) => void;
  /**
   * Flips a synced-rate block's Rate between Free and Sync (docs/specs/GLOBAL_PEDALS.md §1.4, generalised from the
   * Phaser's, docs/specs/GLOBAL_MODULATION_COLOUR.md §1.5): the Phaser's, the Chorus's, the Tremolo's or the
   * Vibrato's, the Delay's shape in Hz. Free -> Sync snaps `rate` to the nearest allowed note at the current tempo;
   * Sync -> Free keeps the Hz the user was hearing, on the 0.05 Hz pedal grid over PEDAL_RATE_RANGE_HZ. A
   * whole-object replacement of the block, so a Free result carries no `sync` key; then the resolved rate is pushed
   * to that block's engine setter.
   */
  setPedalSyncMode: (key: SyncedRateKey, synced: boolean) => void;
  /** Sets isMuted and pushes the resulting gain to AudioEngine — 0 when muted,
   *  volumePositionToGain(volume) (the live slider position) when not. Owns its own
   *  AudioEngine call, matching every other audioStore setter's shape (setBPM, etc.) —
   *  Header.tsx doesn't call AudioEngine directly for mute either.
   *  docs/specs/archive/GLOBAL_VOLUME_CONTROL.md §1.3, §1.5. */
  setMuted: (muted: boolean) => void;
  /** Sets the master-volume slider position and pushes the tapered gain to AudioEngine.
   *  Always also clears isMuted — dragging the slider while muted un-mutes as a side
   *  effect, jumping straight to the dragged-to level. docs/specs/archive/GLOBAL_VOLUME_CONTROL.md §1.3. */
  setVolume: (volume: number) => void;
  /** Sets the Audio Rig "Ping Variance Automation" slider — a plain state
   *  write, no AudioEngine call; audioSwells.ts reads this fraction fresh
   *  on its own next tick (both for scaling a newly-created swell's peak
   *  and for the 0%-forced-return check). */
  setPingVarianceAutomation: (value: number) => void;
  /** Sets the Audio Rig "Frequency" slider — a plain state write, no AudioEngine call. */
  setSwellFrequency: (value: number) => void;
  /** Sets the Audio Rig "Duration" slider — a plain state write, no AudioEngine call. */
  setSwellDuration: (value: number) => void;
  /** Sets the Pacing "Humanize" slider: truncated to whole ms, clamped to [0, 20] (NaN reads as 0), written, and pushed to
   *  AudioEngine.setHumanize — the only way the value reaches the playback loop. */
  setHumanize: (ms: number) => void;
  /** Sets the Pacing "Melody" slider (docs/specs/WORLD_MELODY.md §1.15): truncated to a whole percent, clamped to
   *  [0, 100] (NaN reads as 0), written, and pushed to AudioEngine.setTuneAmount — the only way the value reaches the
   *  playback loop. */
  setTuneAmount: (amount: number) => void;
  /**
   * Draw `tuneAmount` for the given Attenuation Style (generateTuneAmount, on the world's name) and write it through
   * setTuneAmount. Called from the module-scope Attenuation Style sync below, beside regenerateBpmFromSeed: at page
   * load and on every change of the world's name. A coordinates-only retransmit never reaches it.
   */
  regenerateTuneAmountFromSeed: (attenuationStyleId: string, attenuationStyleName: string) => void;
  /** Sets the Robot Load slider, clamped to [0, 1] (NaN → Full). A plain state write — the budget
   *  system reacts to it; nothing here touches the engine. Leaves effectsLoad untouched. */
  setRobotLoad: (robotLoad: number) => void;
  /** Sets the Effects Load slider, clamped to [0, 1] (NaN → Full). A plain state write — the budget
   *  system reacts to it; nothing here touches the engine. Leaves robotLoad untouched. */
  setEffectsLoad: (effectsLoad: number) => void;
  /** Writes the derived sounding set. Skips the write entirely — no new state, no subscriber
   *  notification — when the ids (and their order) are unchanged. */
  setSoundingRobotIds: (ids: readonly string[]) => void;
  /** Writes whether filter (LPF/HPF) LFO links are held off; skips the write when unchanged. */
  setFilterLinksHeldOff: (heldOff: boolean) => void;
  /** Writes whether the robot bus-filter LFO links are held off; skips the write when unchanged. */
  setBusFilterLinksHeldOff: (heldOff: boolean) => void;
  /** Writes whether drift is held off; skips the write when unchanged. */
  setDriftHeldOff: (heldOff: boolean) => void;
  /** Writes whether the effects are held off; skips the write when unchanged. */
  setEffectsHeldOff: (heldOff: boolean) => void;
  /** Writes whether the Reverb is held off; skips the write when unchanged. */
  setReverbHeldOff: (heldOff: boolean) => void;
  /**
   * Swap the compressor's chain position — false (default) = "Natural Decay"
   * (compressor after Delay+Reverb), true = "Controlled Decay" (compressor
   * before both). Updates state and rewires the live Tone FX chain via
   * globalFx.ts's wireGlobalFxChain().
   */
  setCompressorBeforeDelay: (value: boolean) => void;
  /**
   * Regenerate `globalAudio` for the given Attenuation Style from the seed
   * (generateGlobalAudioSettings, src/utils/globalAudioSeed.ts) and push the
   * result into AudioEngine's live Tone FX chain.
   */
  regenerateGlobalAudioFromSeed: (attenuationStyleId: string, attenuationStyleName: string) => void;
  /**
   * Sets one LFO Bank lane's settings (docs/tasks/LFO_BANK.md Task 8) — updates state, then calls
   * the matching lfoEngine setter (setBankShape/Rate/RateDrift/DepthDrift) ONLY for the field(s)
   * actually given in `partial`. The engine only ever sees Hz: a `rate` or `sync` in the partial
   * pushes the lane's RESOLVED rate (docs/specs/FREE_SYNC_TOGGLE.md §1.3), so a Free-rate edit on a
   * synced lane re-sends the synced Hz rather than the number just typed.
   *
   * A merge can never delete a key, so this cannot turn a synced lane Free — that is
   * setLfoBankLaneSyncMode / replaceLfoBankLane. An undefined-valued key (`{ sync: undefined }`)
   * is dropped before the merge, not spread over the stored value.
   */
  setLfoBank: (lane: LfoLaneId, partial: Partial<BankLfoSettings>) => void;
  /**
   * Writes one lane WHOLE (no merge) and pushes all of it to lfoEngine — shape, the resolved Hz, both
   * drifts. The only way to drop a lane's `sync` key (docs/specs/FREE_SYNC_TOGGLE.md assumption 6);
   * also what a session restore uses, so a Free lane in a loaded session cannot inherit the live
   * lane's stale `sync`.
   */
  replaceLfoBankLane: (lane: LfoLaneId, settings: BankLfoSettings) => void;
  /**
   * Flips one lane between Free (Float) and Sync (Anchored) (docs/specs/FREE_SYNC_TOGGLE.md §1.5):
   * Free -> Sync snaps the rate to the nearest allowed note at the current tempo, Sync -> Free keeps
   * the Hz the user was hearing. A whole-object replacement, so the Free result carries no `sync` key.
   */
  setLfoBankLaneSyncMode: (lane: LfoLaneId, synced: boolean) => void;
  /** Sets one global-chain target's LFO Bank link — updates state and calls lfoEngine.linkTarget
   *  (no robotId — global-chain targets are never robot-scoped). */
  setGlobalLfoLink: (target: GlobalLfoTargetId, link: LfoLink) => void;
  /**
   * Regenerate `lfoBank` for the given Attenuation Style from the seed (generateLfoBankSettings).
   * Data-only — does NOT touch lfoEngine ("no real Tone node before AudioContext exists");
   * AudioEngine.start() (Task 10) primes the bank.
   */
  regenerateLfoBankFromSeed: (attenuationStyleId: string, attenuationStyleName: string) => void;
  /** Regenerate `globalLfoLinks` for the given Attenuation Style from the seed
   *  (generateGlobalLfoLinks). Data-only, same reasoning as regenerateLfoBankFromSeed above. */
  regenerateGlobalLfoLinksFromSeed: (attenuationStyleId: string, attenuationStyleName: string) => void;
  /**
   * Write what a loading change moves in the global half, and only that (docs/tasks/OFF_SCREEN_FINAL_FIXES.md F17;
   * Crawford: a theme or aspect change resets only the attributes it moves). The tempo first, through setBPM, so every
   * kept Sync pick is re-pushed resolved at the new tempo (docs/specs/FREE_SYNC_TOGGLE.md §1.6); then each moved Audio Rig block's fields, pushed through its engine setter as
   * setGlobalAudio pushes a hand edit; then the moved bank lanes and global links, pushed only to a primed engine, as
   * pushLfoBankAndLinksToEngine pushes (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R2). Everything else stands. Last,
   * with a new tempo, every Sync pick it no longer allows snaps to the nearest allowed note (F21; Crawford: "a new tempo
   * should impact all notes"): the bank lanes, the Delay and the synced-rate blocks, each in its own unit and range.
   */
  applyGlobalHalfMoves: (moves: GlobalHalfMoves) => void;
}

// ========================================
// STORE
// ========================================
export const useAudioStore = create<AudioStore>((set, get) => ({
  bpm: 60,
  globalAudio: { ...DEFAULT_GLOBAL_AUDIO_SETTINGS },
  lfoBank: buildDefaultLfoBank(),
  globalLfoLinks: buildDefaultGlobalLfoLinks(),
  isMuted: false,
  volume: 1,
  pingVarianceAutomation: PING_VARIANCE_AUTOMATION_UNSEEDED, // real value assigned by the first regenerateGlobalAudioFromSeed call below (module-load AS-sync)
  swellFrequency: SWELL_FREQUENCY_UNSEEDED, // real value assigned by the first regenerateGlobalAudioFromSeed call below (module-load AS-sync)
  swellDuration: SWELL_DURATION_UNSEEDED, // real value assigned by the first regenerateGlobalAudioFromSeed call below (module-load AS-sync)
  humanize: HUMANIZE_UNSEEDED, // real value assigned (and pushed to the engine) by the first regenerateGlobalAudioFromSeed call below
  tuneAmount: TUNE_AMOUNT_MIN, // off until the module-load AS-sync below draws it, as bpm is 60 until then
  robotLoad: readInitialRobotLoad(),
  effectsLoad: readInitialEffectsLoad(),
  soundingRobotIds: [],
  filterLinksHeldOff: false,
  busFilterLinksHeldOff: false,
  driftHeldOff: false,
  effectsHeldOff: false,
  reverbHeldOff: false,

  setBPM: (bpm) => {
    set({ bpm });
    // Delegate to AudioEngine — the only module allowed to call Tone.js directly.
    // AudioEngine.setBPM guards against calling Transport before audio is started.
    AudioEngine.setBPM(bpm);
    reapplyTempoSyncedValues(get());
  },

  regenerateBpmFromSeed: (attenuationStyleId, attenuationStyleName) => {
    get().setBPM(generateAttenuationStyleBpm(attenuationStyleId, attenuationStyleName));
  },

  setGlobalAudio: (effect, partial, time) => {
    // An undefined-valued key is not an edit (definedKeys above); a partial with nothing left
    // in it is a no-op — no state write, no engine push.
    const edit = definedKeys(partial);
    if (Object.keys(edit).length === 0) return;
    set((state) => ({
      globalAudio: {
        ...state.globalAudio,
        [effect]: {
          ...(state.globalAudio[effect] as object),
          ...edit,
        },
      },
    }));
    // GLOBAL_SETTER's per-key parameter types are correct individually; TS can't
    // narrow the union across the generic K at the call site without this cast,
    // the same shape AudioEngine.ts's own ModulationTarget alias resolves for its
    // own unavoidable union return type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const setter = GLOBAL_SETTER[effect] as (params: any, time?: number) => void;
    // The swell tick's time goes to the setter as its second argument; without one the call is exactly the
    // one-argument push a UI edit always made, so none of the setters that never take a time see a second argument.
    if (time === undefined) setter(edit);
    else setter(edit, time);
  },

  setDelaySyncMode: (synced) => {
    const { globalAudio, bpm } = get();
    const delay = synced ? delayToSync(globalAudio.delay, bpm) : delayToFree(globalAudio.delay, bpm);
    set({ globalAudio: { ...globalAudio, delay } });
    AudioEngine.setGlobalDelay({ delayTime: resolveDelayTimeSeconds(delay, bpm) });
  },

  setPedalSyncMode: (key, synced) => {
    const { globalAudio, bpm } = get();
    const block: GlobalAudioSettings[typeof key] = synced
      ? syncedRateToSync(globalAudio[key], bpm, PEDAL_RATE_RANGE_HZ)
      : syncedRateToFree(globalAudio[key], bpm, PEDAL_RATE_RANGE_HZ, PEDAL_RATE_STEP_HZ);
    set({ globalAudio: { ...globalAudio, [key]: block } });
    engineRateSetter(key)({ rate: resolveSyncedRateHz(block, bpm, PEDAL_RATE_RANGE_HZ) });
  },

  setCompressorBeforeDelay: (value) => {
    set((state) => ({ globalAudio: { ...state.globalAudio, compressorBeforeDelay: value } }));
    wireGlobalFxChain(value);
  },

  setMuted: (muted) => {
    set({ isMuted: muted });
    AudioEngine.setMasterVolume(muted ? 0 : volumePositionToGain(get().volume));
  },
  setVolume: (volume) => {
    set({ volume, isMuted: false });
    AudioEngine.setMasterVolume(volumePositionToGain(volume));
  },
  setPingVarianceAutomation: (value) => {
    set({ pingVarianceAutomation: value });
  },
  setSwellFrequency: (value) => {
    set({ swellFrequency: value });
  },
  setSwellDuration: (value) => {
    set({ swellDuration: value });
  },
  setHumanize: (ms) => {
    const humanize = Number.isNaN(ms) ? HUMANIZE_MIN_MS : Math.min(HUMANIZE_MAX_MS, Math.max(HUMANIZE_MIN_MS, Math.trunc(ms)));
    set({ humanize });
    AudioEngine.setHumanize(humanize);
  },

  setTuneAmount: (amount) => {
    const tuneAmount = Number.isNaN(amount) ? TUNE_AMOUNT_MIN : Math.min(TUNE_AMOUNT_MAX, Math.max(TUNE_AMOUNT_MIN, Math.trunc(amount)));
    set({ tuneAmount });
    AudioEngine.setTuneAmount(tuneAmount);
  },

  regenerateTuneAmountFromSeed: (attenuationStyleId, attenuationStyleName) => {
    get().setTuneAmount(generateTuneAmount(attenuationStyleId, attenuationStyleName));
  },
  setRobotLoad: (robotLoad) => {
    set({ robotLoad: clampAudioLoad(robotLoad) });
  },
  setEffectsLoad: (effectsLoad) => {
    set({ effectsLoad: clampAudioLoad(effectsLoad) });
  },
  setSoundingRobotIds: (ids) => {
    const current = get().soundingRobotIds;
    if (ids.length === current.length && ids.every((id, i) => id === current[i])) return;
    set({ soundingRobotIds: [...ids] });
  },
  setFilterLinksHeldOff: (heldOff) => {
    if (get().filterLinksHeldOff !== heldOff) set({ filterLinksHeldOff: heldOff });
  },
  setBusFilterLinksHeldOff: (heldOff) => {
    if (get().busFilterLinksHeldOff !== heldOff) set({ busFilterLinksHeldOff: heldOff });
  },
  setDriftHeldOff: (heldOff) => {
    if (get().driftHeldOff !== heldOff) set({ driftHeldOff: heldOff });
  },
  setEffectsHeldOff: (heldOff) => {
    if (get().effectsHeldOff !== heldOff) set({ effectsHeldOff: heldOff });
  },
  setReverbHeldOff: (heldOff) => {
    if (get().reverbHeldOff !== heldOff) set({ reverbHeldOff: heldOff });
  },

  regenerateGlobalAudioFromSeed: (attenuationStyleId, attenuationStyleName) => {
    // compressorBeforeDelay is NOT seeded — generateGlobalAudioSettings
    // always returns DEFAULT_GLOBAL_AUDIO_SETTINGS' value for it, which is
    // correct for the very first call (module load, state is still the
    // fresh default) but wrong for every later one (an Attenuation Style
    // switch after the user has already flipped it): overwriting a live user
    // choice back to default here, with nothing to push that reset to the
    // engine, would silently desync the UI from the actual live audio graph.
    // Carry the CURRENT value forward instead — same effect on first call,
    // correct on every later one.
    const generated = generateGlobalAudioSettings(attenuationStyleId, attenuationStyleName);
    const current = get().globalAudio;
    const globalAudio: GlobalAudioSettings = {
      ...generated,
      compressorBeforeDelay: current.compressorBeforeDelay,
    };
    // pingVarianceAutomation seeds once per session, then carries forward
    // across every later switch — deliberately NOT spread from `current`
    // like compressorBeforeDelay above; that field always regenerates to the
    // same static default so overwriting with `current` is safe on every
    // call. pingVarianceAutomation's generator returns a genuinely different
    // value each time, so "already seeded" is tracked
    // via the PING_VARIANCE_AUTOMATION_UNSEEDED sentinel instead — this key
    // is simply omitted from the set() call below on every later switch,
    // and Zustand's default merge leaves the current value untouched
    // (docs/specs/archive/PING-VARIANCE-AUTOMATION.md §1.2).
    const pingVarianceAutomation = get().pingVarianceAutomation === PING_VARIANCE_AUTOMATION_UNSEEDED
      ? generatePingVarianceAutomation(attenuationStyleId, attenuationStyleName)
      : undefined;
    // swellFrequency/swellDuration join the same seed-once/carry-forward
    // group as pingVarianceAutomation above (docs/specs/
    // AUTOMATION_FREQUENCY_DURATION_SPLIT.md §1.5) — same sentinel-gated
    // mechanism, duplicated for each field.
    const swellFrequency = get().swellFrequency === SWELL_FREQUENCY_UNSEEDED
      ? generateSwellFrequency(attenuationStyleId, attenuationStyleName)
      : undefined;
    const swellDuration = get().swellDuration === SWELL_DURATION_UNSEEDED
      ? generateSwellDuration(attenuationStyleId, attenuationStyleName)
      : undefined;
    // humanize joins the same group (docs/specs/ROBOT_PERFORMANCE.md assumption 9), and is pushed to the engine the one time
    // it is seeded; a later switch leaves both the store and the engine at whatever the user set.
    const humanize = get().humanize === HUMANIZE_UNSEEDED
      ? generateHumanize(attenuationStyleId, attenuationStyleName)
      : undefined;
    set({
      globalAudio,
      ...(pingVarianceAutomation !== undefined ? { pingVarianceAutomation } : {}),
      ...(swellFrequency !== undefined ? { swellFrequency } : {}),
      ...(swellDuration !== undefined ? { swellDuration } : {}),
      ...(humanize !== undefined ? { humanize } : {}),
    });
    if (humanize !== undefined) AudioEngine.setHumanize(humanize);
    // bpm is already the new Attenuation Style's tempo: the AS-sync reseeds it before globalAudio.
    applyGlobalAudioToEngine(globalAudio, get().bpm);
  },

  setLfoBank: (lane, partial) => {
    // Defense in depth against a hole left by malformed/untrusted data (a hand-trimmed share
    // link, a corrupted localStorage blob) reaching this far — the restore boundary is supposed
    // to supply every lane (applySessionPayload's backfill for a save, fillWorldFromSeed in
    // seedBaseline.ts for a world link), but a caller passing `undefined` here should never throw
    // regardless.
    if (!partial) return;
    // An undefined-valued key is not an edit (definedKeys above): `{ sync: undefined }` neither
    // lands `undefined` in state nor turns the lane Free — that is setLfoBankLaneSyncMode's job.
    const edit = definedKeys(partial);
    if (Object.keys(edit).length === 0) return;
    set((state) => ({ lfoBank: { ...state.lfoBank, [lane]: { ...state.lfoBank[lane], ...edit } } }));
    // Read the MERGED lane back: what the engine should hear depends on the whole lane, not the
    // partial (a `rate` edit on a synced lane must not reach the engine as that rate).
    const { lfoBank, bpm } = get();
    const next = lfoBank[lane];
    if (edit.shape !== undefined) lfoEngine.setBankShape(lane, edit.shape);
    if ('rate' in edit || 'sync' in edit) lfoEngine.setBankRate(lane, resolveLaneRateHz(next, bpm));
    if (edit.rateDrift !== undefined) lfoEngine.setBankRateDrift(lane, resolveLaneForEngine(next, bpm).rateDrift);
    if (edit.depthDrift !== undefined) lfoEngine.setBankDepthDrift(lane, edit.depthDrift);
  },

  replaceLfoBankLane: (lane, settings) => {
    // Same defense-in-depth as setLfoBank above.
    if (!settings) return;
    set((state) => ({ lfoBank: { ...state.lfoBank, [lane]: settings } }));
    pushLaneToEngine(lane, settings, get().bpm);
  },

  setLfoBankLaneSyncMode: (lane, synced) => {
    const { lfoBank, bpm } = get();
    const next = synced ? laneToSync(lfoBank[lane], bpm) : laneToFree(lfoBank[lane], bpm);
    get().replaceLfoBankLane(lane, next);
  },

  setGlobalLfoLink: (target, link) => {
    // Same defense-in-depth as setLfoBank above.
    if (!link) return;
    set((state) => ({ globalLfoLinks: { ...state.globalLfoLinks, [target]: link } }));
    lfoEngine.linkTarget(target, link);
  },

  // Data-only, deliberately: this runs at module load / on every Attenuation
  // Style switch, long before any user gesture — pushing to lfoEngine here
  // would construct a real Tone.LFO before an AudioContext exists, violating
  // "initialize audio only from an explicit user gesture" (CLAUDE.md) and
  // throwing outright in headless/test environments. AudioEngine.start()
  // (Task 10) is the only safe point to prime the bank and its links, since
  // it runs after Tone.start() succeeds (a running AudioContext; the transport
  // starts later, docs/specs/ONE_MUSIC_CLOCK.md §4.5).
  regenerateLfoBankFromSeed: (attenuationStyleId, attenuationStyleName) => {
    const lfoBank = generateLfoBankSettings(attenuationStyleId, attenuationStyleName);
    set({ lfoBank });
  },

  regenerateGlobalLfoLinksFromSeed: (attenuationStyleId, attenuationStyleName) => {
    const globalLfoLinks = generateGlobalLfoLinks(attenuationStyleId, attenuationStyleName);
    set({ globalLfoLinks });
  },

  applyGlobalHalfMoves: (moves) => {
    if (moves.bpm !== undefined) get().setBPM(moves.bpm);
    if (moves.humanize !== undefined) get().setHumanize(moves.humanize);
    if (moves.tuneAmount !== undefined) get().setTuneAmount(moves.tuneAmount);
    for (const effect of Object.keys(moves.globalAudio) as EffectKey[]) {
      const partial = moves.globalAudio[effect]!;
      if (!Object.values(partial).includes(undefined)) {
        get().setGlobalAudio(effect, partial);
        continue;
      }
      // A field the new draw lacks (a Sync pick gone Free; none under the real columns) is no edit to setGlobalAudio,
      // which drops an undefined key: the block is written whole, and pushed whole so its setter resolves it again.
      const block = withMoves(get().globalAudio[effect], partial);
      set((state) => ({ globalAudio: { ...state.globalAudio, [effect]: block } }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the same union narrowing setGlobalAudio casts for
      (GLOBAL_SETTER[effect] as (params: any) => void)(block);
    }
    const primed = lfoEngine.isBankPrimed();
    for (const lane of Object.keys(moves.lfoBank) as LfoLaneId[]) {
      const settings = withMoves(get().lfoBank[lane], moves.lfoBank[lane]!);
      set((state) => ({ lfoBank: { ...state.lfoBank, [lane]: settings } }));
      if (primed) pushLaneToEngine(lane, settings, get().bpm);
    }
    for (const target of Object.keys(moves.globalLfoLinks) as GlobalLfoTargetId[]) {
      const link = withMoves(get().globalLfoLinks[target], moves.globalLfoLinks[target]!);
      set((state) => ({ globalLfoLinks: { ...state.globalLfoLinks, [target]: link } }));
      if (primed) lfoEngine.linkTarget(target, link);
    }
    if (moves.bpm !== undefined) snapSyncedNotesToTempo(primed);
  },
}));

/** `sync`, or the nearest of `allowed` to it at `bpm` when `allowed` lacks it; undefined when nothing needs to move
 *  (not synced, still allowed, or a tempo that allows no note at all, where the resolver's clamp stands). */
function snappedNote(sync: NoteValue | undefined, bpm: number, allowed: readonly NoteValue[], unit: 'hz' | 'seconds'): NoteValue | undefined {
  if (!isNoteValue(sync) || allowed.length === 0 || allowed.some((nv) => noteValueEquals(nv, sync))) return undefined;
  return nearestNoteValue(unit === 'hz' ? noteValueHz(sync, bpm) : noteValueSeconds(sync, bpm), bpm, allowed, unit);
}

/**
 * After a theme's new tempo (applyGlobalHalfMoves; docs/tasks/OFF_SCREEN_FINAL_FIXES.md F21): every Sync pick the tempo
 * no longer allows takes the nearest note it does allow, measured in the pick's own unit at the new tempo. A lane is
 * written and, on a primed engine, pushed (R2); the Delay and a synced-rate block go through setGlobalAudio, whose
 * setter resolves the new note at the tempo. A pick still allowed is left alone.
 */
function snapSyncedNotesToTempo(primed: boolean): void {
  const store = useAudioStore.getState();
  const { bpm } = store;
  const laneAllowed = allowedLaneNoteValues(bpm);
  for (const lane of LFO_LANE_IDS) {
    const settings = useAudioStore.getState().lfoBank[lane];
    const sync = snappedNote(settings.sync, bpm, laneAllowed, 'hz');
    if (!sync) continue;
    const next = { ...settings, sync };
    useAudioStore.setState((state) => ({ lfoBank: { ...state.lfoBank, [lane]: next } }));
    if (primed) pushLaneToEngine(lane, next, bpm);
  }
  const delaySync = snappedNote(store.globalAudio.delay.sync, bpm, allowedDelayNoteValues(bpm), 'seconds');
  if (delaySync) store.setGlobalAudio('delay', { sync: delaySync });
  const rateAllowed = allowedRateNoteValues(bpm, PEDAL_RATE_RANGE_HZ);
  for (const key of SYNCED_RATE_KEYS) {
    const sync = snappedNote(useAudioStore.getState().globalAudio[key].sync, bpm, rateAllowed, 'hz');
    if (sync) store.setGlobalAudio(key, { sync } as Partial<GlobalAudioSettings[typeof key]>);
  }
}

// ========================================
// A LOADING CHANGE IN PLACE (docs/tasks/OFF_SCREEN_FINAL_FIXES.md F17)
// ========================================

/** `current` with `moves` laid over it; a moved field the new draw lacks (a Sync pick gone Free) is removed, so a Free
 *  block carries no `sync` key, never `sync: undefined`. */
function withMoves<B extends object>(current: B, moves: Partial<B>): B {
  const next = { ...current, ...moves };
  for (const key of Object.keys(moves) as (keyof B)[]) if (moves[key] === undefined) delete next[key];
  return next;
}

/** Per key of two same-shaped records of blocks, the block fields whose two values disagree, as `to` holds them. A
 *  block nothing moved in is left out. */
function movedBlocks<K extends string, B extends object>(from: Record<K, B>, to: Record<K, B>): Partial<Record<K, Partial<B>>> {
  const out: Partial<Record<K, Partial<B>>> = {};
  for (const key of Object.keys(to) as K[]) {
    const moved: Partial<B> = {};
    const fields = new Set([...Object.keys(from[key]), ...Object.keys(to[key])]) as Set<keyof B>;
    let any = false;
    for (const field of fields) {
      if (deepEqual(from[key][field], to[key][field])) continue;
      moved[field] = to[key][field];
      any = true;
    }
    if (any) out[key] = moved;
  }
  return out;
}

/**
 * What a loading change from `from` to `to` moves in the global half, pure (docs/tasks/OFF_SCREEN_FINAL_FIXES.md F17):
 * bpm, the Audio Rig, the LFO Bank and the global links drawn from the Attenuation Style's seed under each loading, the
 * way the style-sync draws them, and Humanize, the one seed-once field with a band (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md
 * T6: a style switch still carries it forward, a loading change draws it again; the other seed-once fields and
 * compressorBeforeDelay are never drawn per loading), and the world tune's dial (docs/specs/WORLD_MELODY.md §1.15), and
 * per field what the two draws disagree on. That can be any
 * global row either theme's column names (docs/specs/THEME_AND_ASPECTS_REFINEMENT.md §1.5), any pedal or colour node the
 * lit rule lights under one theme and leaves to the coin under the other, and the Sync picks the new tempo changes (the
 * bank's and the synced blocks' allowed notes follow the tempo). So an untweaked world written with these ends equal to
 * a fresh draw under `to`, and a tweak on any other field stands.
 */
export function deriveGlobalHalfMoves(
  attenuationStyleId: string,
  attenuationStyleName: string,
  from: LoadingIdentity,
  to: LoadingIdentity,
): GlobalHalfMoves {
  const draw = (identity: LoadingIdentity) =>
    withLoading(identity, () => {
      const { compressorBeforeDelay: _flag, ...blocks } = generateGlobalAudioSettings(attenuationStyleId, attenuationStyleName);
      return {
        bpm: generateAttenuationStyleBpm(attenuationStyleId, attenuationStyleName),
        blocks,
        lfoBank: generateLfoBankSettings(attenuationStyleId, attenuationStyleName),
        globalLfoLinks: generateGlobalLfoLinks(attenuationStyleId, attenuationStyleName),
        humanize: generateHumanize(attenuationStyleId, attenuationStyleName),
        tuneAmount: generateTuneAmount(attenuationStyleId, attenuationStyleName),
      };
    });
  const before = draw(from);
  const after = draw(to);
  return {
    ...(before.bpm !== after.bpm ? { bpm: after.bpm } : {}),
    ...(before.humanize !== after.humanize ? { humanize: after.humanize } : {}),
    ...(before.tuneAmount !== after.tuneAmount ? { tuneAmount: after.tuneAmount } : {}),
    globalAudio: movedBlocks(before.blocks, after.blocks) as GlobalHalfMoves['globalAudio'],
    lfoBank: movedBlocks(before.lfoBank, after.lfoBank),
    globalLfoLinks: movedBlocks(before.globalLfoLinks, after.globalLfoLinks),
  };
}

// ========================================
// ATTENUATION STYLE SYNC
// ========================================
// Keep bpm, globalAudio, lfoBank and globalLfoLinks seeded from whichever
// Attenuation Style is active — seeds immediately for the one active at load
// (satisfies "app init"), then re-seeds on every future
// currentAttenuationStyleId change (satisfies "any future Attenuation Style
// switch") without requiring every future call site of
// setCurrentAttenuationStyleId to remember to also call each regenerate*.
// Mirrors attenuationStyleStore.ts's own module-scope noise-map priming
// (`getAttenuationStyleNoiseMap('pelagos', 'Pelagos')`).
//
// bpm reseeds FIRST: the tempo is an Attenuation Style property now
// (docs/specs/FREE_SYNC_TOGGLE.md §1.7, inverting BPM_CONTROL.md §1.3's
// locale seeding), and the globalAudio push right after it must resolve
// against the new tempo. A coordinates-only retransmit never changes the
// Attenuation Style, so it never reaches this and a hand-dragged tempo
// survives a coordinate move.
function syncGlobalAudioToCurrentAttenuationStyle(): void {
  const attenuationStyle = selectCurrentAttenuationStyle(useAttenuationStyleStore.getState());
  if (!attenuationStyle) return;
  useAudioStore.getState().regenerateBpmFromSeed(attenuationStyle.id, attenuationStyle.name);
  // The world tune's dial is drawn with the name too (docs/specs/WORLD_MELODY.md §1.15): again for every world, a
  // hand-set value replaced, where Humanize below is seeded once and carried.
  useAudioStore.getState().regenerateTuneAmountFromSeed(attenuationStyle.id, attenuationStyle.name);
  useAudioStore.getState().regenerateGlobalAudioFromSeed(attenuationStyle.id, attenuationStyle.name);
  useAudioStore.getState().regenerateLfoBankFromSeed(attenuationStyle.id, attenuationStyle.name);
  useAudioStore.getState().regenerateGlobalLfoLinksFromSeed(attenuationStyle.id, attenuationStyle.name);
  // The two regenerates are data-only (they also run at module load, before any gesture), so a switch pushes the
  // new bank and links here (roadmap 17.2.8) once the engine has a bank: every lane, then every global link.
  // Last on purpose: the bpm reseed above re-pushed the OLD bank's synced lanes, and linkTarget's swing reads
  // each target's current value, which the globalAudio push above has just set.
  pushLfoBankAndLinksToEngine();
}

/**
 * The store's whole LFO Bank and every global link to the engine, once the bank is primed
 * (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R2): with the context running, or suspended by a pause, since a world
 * changed while the tablet is off must still reach the lanes. Before the first start there is no bank, and
 * AudioEngine.start() primes it from this same store state. The style-sync above ends with it, and so does
 * worldTransition's loading change, which keeps the style and so fires no style-sync.
 */
export function pushLfoBankAndLinksToEngine(): void {
  if (!lfoEngine.isBankPrimed()) return;
  const { lfoBank, globalLfoLinks, bpm } = useAudioStore.getState();
  for (const lane of LFO_LANE_IDS) pushLaneToEngine(lane, lfoBank[lane], bpm);
  for (const target of GLOBAL_LFO_TARGET_IDS) lfoEngine.linkTarget(target, globalLfoLinks[target]);
}

syncGlobalAudioToCurrentAttenuationStyle();
useAttenuationStyleStore.subscribe((state, prevState) => {
  if (state.currentAttenuationStyleId !== prevState.currentAttenuationStyleId) {
    syncGlobalAudioToCurrentAttenuationStyle();
  }
});

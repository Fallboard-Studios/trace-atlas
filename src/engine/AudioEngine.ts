// ========================================
// IMPORTS
// ========================================
import * as Tone from 'tone';
import gsap from 'gsap';
import alea from 'alea';
import { useLocaleStore } from '../stores/localeStore';
import { useRobotPanReadoutStore } from '../stores/robotPanReadoutStore';
import { getActiveLocaleId } from '../utils/localeHelpers';

import type { ADSREnvelope, MelodyEvent, NoteDuration, WaveformType, Robot, RobotFilterType } from '../types/Robot';
import type { OscillatorLayer } from '../types/layeredAudio';
import { GLOBAL_LFO_TARGET_IDS, type RobotLfoTargetId } from '../types/lfo';
import { ROBOT_SENDS, isRoomSendKey, recordByEngineKey, robotSendLevels, type SendEngineKey } from '../data/robotSends';
import { paletteForMeasure, stepInPalette } from './harmonySystem';
import { resetBeatClock, initBeatClock, positionAt, getTickSeconds, type MusicPosition } from './beatClock';
import { MIN_LEAD, MAX_POLYPHONY, FILTER_RAMP_SECONDS, PERFORMANCE_MIN, PERFORMANCE_MAX, HUMANIZE_MIN_MS, HUMANIZE_MAX_MS, MIN_SOUNDING_SECONDS, CUT_RELEASE_SECONDS, NOTE_LATENCY_MAX_SECONDS, STATION_FADE_RECOVER_SECONDS, DEFAULT_NOTE_OCTAVE, JOURNEY_BUSY_ACCENT_GAIN, JOURNEY_BUSY_LENGTH_CUT, JOURNEY_CALM_VELOCITY_CUT, TUNE_AMOUNT_MAX, TUNE_AMOUNT_MIN, TUNE_BARS, TUNE_OPENER_TIED_AWAY_MAX } from '../constants';
import { emitRobotNote, getNotePreviewSeconds, hasRobotNoteListener } from './noteEvents';
import { emitTuneSingers } from './tuneSingerEvents';
import { readContextSeconds } from './nativeContext';
import { DEFAULT_DYNAMICS } from './melodyGenerator';
import { resolveArticulation } from './articulation';
import { robotJourney, worldKeyOf } from './melodyJourney';
import { tiedAwayShare, tiesAway, worldTune } from './worldTune';
import { ownVoiceLevel, sungVoiceLevel, type VoiceSettings } from './voiceLevel';
import { floorLiftDb, singerLiftDb } from './loudnessFloor';
import { tuneOrder, tunePartsAt, tunePlaceAt, type TunePlace, type TunePresentation } from './tunePresentation';
import {
  entriesForStep,
  hasRegisteredMelodies,
  registerMelody,
  registeredEvents,
  unregisterMelody,
  type MeasureCast,
  type TuneLead,
  type TunePart,
} from './audioEngine/melodyRegistry';
import { getBand } from '../data/bands/loadingContext';

import { getRef } from '../utils/refs';
import { precomputeDataX } from '../utils/getSeededVal';
import { tryGetLocaleNoiseMap } from '../utils/noiseMaps';
import { devWarn } from '../utils/helpers';
import { clampSend } from '../utils/clampSend';
import { isRobotAudible } from '../utils/robotAudibility';
import { getLeadOverride, getTunePresentationOverride, isFloorOff, isTuneAlways } from '../utils/debugParams';
import { resolveLfoBankForEngine } from '../utils/tempoSync';
import { lfoEngine } from './lfoEngine';
import { calculatePanFromPosition } from './audioEngine/panning';
import {
  buildBusFilter,
  glideBusFilter,
  isNativeBusFilter,
  resolveBusFilterCutoff,
  resolveBusFilterQ,
  resolveBusFilterType,
  type BusFilter,
  type BusFilterContext,
} from './audioEngine/busFilter';
import { HIGHLIGHT_DIP_GAIN, TUNE_CLEAR_GAIN, TUNE_DIP_GAIN, robotBusGain } from './audioEngine/headroom';
import { volumePositionToGain } from './audioEngine/volumeTaper';
import { getToneCtor, toneHasWebAudio, makeStubPanner, makeStubGain, makeStubFilter, type MinimalToneNode, type ModulationTarget } from './audioEngine/toneHelpers';
import { createCompositeVoice, type CompositeVoice } from './audioEngine/compositeVoice';
import { disposeVoiceNodes, rampOrSet, rampOver, type RampableParam, type VoiceEntry } from './audioEngine/voiceEntry';
import { ROOM_KEYS, setRoomFed, type RoomKey } from './audioEngine/bypassCell';
import { createStandingBy } from './audioEngine/standingBy';
import {
  buildGlobalFxChain,
  getGlobalChainEntry,
  getGlobalReverbRoom,
  getGlobalDelayRoom,
  getGlobalRoomInput,
  waitForGlobalReverbReady,
  setMasterVolume,
  getMasterVolume,
  setGlobalReverb,
  setGlobalDelay,
  setGlobalFilterLPF,
  setGlobalFilterHPF,
  setGlobalEQ,
  setGlobalCompressor,
  setGlobalLimiter,
  setGlobalDistortion,
  setGlobalChebyshev,
  setGlobalBitCrusher,
  setGlobalAutoWah,
  setGlobalPhaser,
  setGlobalChorus,
  setGlobalTremolo,
  setGlobalVibrato,
  setGlobalFrequencyShifter,
  setGlobalStereoWidener,
  getGlobalModulationTarget,
  setEffectsHeldOff,
  setReverbHeldOff,
} from './audioEngine/globalFx';

// ========================================
// TYPES
// ========================================
export interface NoteParams {
  robotId: string;
  note: string;
  /** A written note value, or a sounding length in seconds (a rested or clipped note, from processMelodyStep).
   * A number reaches the synth as its string, which Tone.Time reads as seconds. */
  duration: NoteDuration | number;
  time?: number;
  velocity?: number;
  /** Multiplies the resolved velocity (before clamping to 1). Used for the
   * motif-group accent — see GROUP_ACCENT_MULTIPLIER — the marks' velocities, and the journey's level: a deeper accent
   * on the busy side, a quieter note on the calm side (stepNotes). */
  accentMultiplier?: number;
  /** The roll position the velocity roll keys off, together with the robot's compositionSeed: the sixteenths since the
   * transport's tick 0 at the note's step (processMelodyStep's MusicPosition, docs/specs/ONE_MUSIC_CLOCK.md §4.4), so a
   * replay from power-on repeats the pattern and two robots at the same tick differ. Absent: the legacy per-robot
   * counter. Robot Performance, docs/specs/ROBOT_PERFORMANCE.md §1.3. */
  position?: number;
  /** This note's release in seconds, in place of the robot's for this note alone (a cut note's, from
   * processMelodyStep). Absent: the robot's own. docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2b. */
  release?: number;
}

// ========================================
// CONSTANTS
// ========================================
// NOTE: MAX_POLYPHONY and MIN_LEAD are provided from src/constants for consistency across modules
/** Fraction of notes that receive a random velocity offset, at Dynamics 100: every note. */
const VELOCITY_VARIANCE_RATE = 1;
/** Maximum ± deviation applied to a note's velocity when variance is triggered, at Dynamics 100: 0.3 either side of
 *  the 0.6 baseline, 0.3 to 0.9 (about -6 to +3.5 dB). */
const VELOCITY_VARIANCE_AMOUNT = 0.3;
/** The Dynamics value that gives the variance rate and width exactly as the two constants above. Dynamics / this
 *  scales both: 0 is flat, 50 is half the notes by up to ±0.15. Was 50 with a 0.15 rate and ±0.25 (at most 30 % of
 *  notes at 100) until docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2a: too few notes moved to hear Dynamics. */
const DYNAMICS_FULL = 100;
/** Length of the velocity-roll pattern: the noise offset is (compositionSeed + position) mod this. Prime, so the
 *  pattern does not line up with the 16-step measure and repeats only every 97 steps. */
const VELOCITY_PERIOD = 97;
/** Minimum effective note velocity after clamping (prevents silent notes). */
const VELOCITY_MIN = 0.05;
/**
 * Velocity multiplier applied to the earliest event in each motif-tiling
 * repeat window, when a robot's rhythmicMotifLength toggle is active — an
 * accent on the "downbeat" of each tiled group. No effect in scatter mode
 * (rhythmicMotifLength.active === false), since there are no groups to accent.
 */
const GROUP_ACCENT_MULTIPLIER = 1.25;
/** Ramp duration for a live updateRobotMasterVolume change — short enough to feel instant, long
 *  enough to avoid an audible click on the underlying AudioParam. */
const VOLUME_RAMP_SECONDS = 0.05;
/** Ramp duration for the Highlight dip and its release (docs/specs/MONITOR_MODE_TRUSTWORTHY.md assumption A2): longer
 *  than a Volume edit's, since every bus moves at once and a slower glide reads as a mix move. The ear gate names it. */
const HIGHLIGHT_RAMP_SECONDS = 0.15;
/** Ramp duration for the world tune's dip, its clear level and their release (docs/specs/WORLD_MELODY.md §1.14, A20):
 *  half a second from the bar line, so the others fall back under the tune's first note and come up as slowly. A first
 *  cut; the ear gate names it. */
const TUNE_DIP_RAMP_SECONDS = 0.5;
/** Ramp duration for a live updateRobotPan change (a slider edit or Auto switching either way) —
 *  the same short glide as VOLUME_RAMP_SECONDS, in a constant of its own so the two can be tuned
 *  apart. docs/specs/ROBOT_PAN.md §1.3. Auto's per-tick write glides one tick instead, and uses this
 *  only when no tick length is known (rampOrSet). */
const PAN_RAMP_SECONDS = 0.05;
/** Ramp duration for a live updateRobotSends change - the same short glide as VOLUME_RAMP_SECONDS and
 *  PAN_RAMP_SECONDS, in a constant of its own. docs/specs/ROBOT_SENDS.md §1.4. */
const SEND_RAMP_SECONDS = 0.05;

// Precompute data X positions for seeded noise sampling (module scope — hot path safe)
const VELOCITY_ROLL_X = precomputeDataX('audio.velocityRoll');
const VELOCITY_VARIANCE_X = precomputeDataX('audio.velocityVariance');

/** What a positioned roll is for; part of the draw's key, so the three never share a value at one tick. */
export type PerformanceRollPurpose = 'velocityRoll' | 'velocityVariance' | 'humanize';

/**
 * The one draw the positioned velocity roll, its variance and Humanize are built on (Robot Performance T20): a
 * uniform [0, 1) value from alea over `seed:purpose:position`. Independent across robots, purposes and ticks, and a
 * pure function of its inputs, so a replay from power-on repeats it. It replaced sampling the locale noise map at
 * `compositionSeed + position`: compositionSeed is a 0-1 fraction, so every robot sat within one unit of the others on a
 * smooth field and a unison rolled, and shifted, together. The legacy no-position path still reads the noise map.
 */
export function performanceRoll(compositionSeed: number, purpose: PerformanceRollPurpose, position: number): number {
  return alea(`${compositionSeed}:${purpose}:${position}`)();
}

// Validates a resolved pitch string before triggering (e.g. "C4", "F#3", "Bb2") — hoisted to
// module scope, same "precompute once, not per-note" discipline as VELOCITY_ROLL_X/
// VELOCITY_VARIANCE_X above, since triggerWithCap runs on the per-note hot path.
const NOTE_RE = /^[A-Ga-g][b#]{0,2}\d+$/;

// ========================================
// MODULE STATE
// ========================================
let initialized = false;
// instrumentsLoaded intentionally survives killAll() — the FX chain
// (compressor, reverb, delay, etc.) is expensive to rebuild and remains valid
// across a killAll and the full start after it. Only a full page reload resets it.
let instrumentsLoaded = false;
// Reservation state
let activeVoices = 0;
// Audio Load Budget (docs/specs/archive/AUDIO_LOAD_BUDGET.md §4.3) — pushed in by audioBudgetSystem, never read from a
// store here (AudioEngine imports the stores dynamically for load-order reasons). Both default to "no
// restriction", so the engine behaves exactly as before until something pushes them.
// Robots allowed to sound; null = every robot (no budget running).
let soundingRobots: ReadonlySet<string> | null = null;
// Simultaneous-note ceiling; MAX_POLYPHONY = Full.
let polyphonyCap = MAX_POLYPHONY;
// The live Highlight set (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.3): the highlighted robots that are sounding,
// pushed by audioBudgetSystem. Non-empty, it dips every other bus (busGainTarget). Survives killAll().
let highlightedLive: ReadonlySet<string> = new Set();
// Humanize (docs/specs/ROBOT_PERFORMANCE.md assumption 9): how far, in ms, a note may land off the grid. Pushed in
// by audioStore like the two values above, never read from a store on the tick (audioStore imports this module).
// 0 = machine-exact, which is also the state until something pushes a value.
let humanizeMs = 0;
// The world tune's dial (docs/specs/WORLD_MELODY.md §1.15): the share of spans that carry the tune, 0 to 100. Pushed
// in by audioStore like the values above, never read from a store on the tick. 0 = no tune, which is also the state
// until something pushes a value. Survives killAll().
let tuneAmount = 0;
// The casts kept (§1.12, §1.13; docs/specs/WORLD_MELODY_B.md §1.5): each measure's cast for the last few measures read,
// each part's robot for its last few cycles, keyed `${part}@${cycleStart}`, and each span's presentation after the
// fallback (B4), keyed by the span's first measure, for one world key at one dial value. A read under another key or
// value starts again, and killAll drops it. Nothing here is a running count: a measure read out of turn is answered
// from the measure, the roster and who can sing now.
interface CastMemo {
  worldKey: string;
  amount: number;
  byMeasure: Map<number, MeasureCast | null>;
  byCycle: Map<string, string>;
  bySpan: Map<number, TunePresentation | null>;
}
let tuneCasts: CastMemo | null = null;
// The tune's dip as the melody tick last took it (§1.14; spec B §1.7): the measure it was taken for, the robots with a
// part in it (exempt), and the gain every other robot sits at (the dip, or the clear level). No part, no dip.
// busGainTarget reads it. killAll clears it, so a replaced world starts with none.
let tuneDip: { measure: number; exempt: ReadonlySet<string>; gain: number; lift: ReadonlyMap<string, number> } | null = null;
// The loudness floor's lifts (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7; backlog 96): robotId → the gain its bus is
// raised by, as the melody tick last took it (takeFloorLifts), beside what it was read from (FloorReads). busGainTarget
// multiplies the gain in. Kept across a rebuilt voice, so the new voice is built where its robot's lift was; killAll
// drops every one with the world.
/** What a robot's voice level reads off the store, compared each step (F14): the layers and the envelope by identity,
 *  the filter's three values and the octave range's two. */
interface FloorReads {
  layers: unknown;
  adsr: unknown;
  filterFreq: unknown;
  filterQ: unknown;
  filterType: unknown;
  low: unknown;
  high: unknown;
}
const floorLifts = new Map<string, { gain: number; reads: FloorReads }>();
// Global FX chain (compressor, reverb/delay/limiter/EQ/filters, master
// gain) lives in src/engine/audioEngine/globalFx.ts as its own module state.

// The melody registry (what each robot plays, its developed positions kept) lives in
// src/engine/audioEngine/melodyRegistry.ts as its own module state.

let scheduledTickId: number | null = null;

// Cache Tone.Transport instance returned by Tone.getTransport() so repeated calls
// return the same mock instance in tests and the same runtime transport in-app.
let _transport: ReturnType<typeof Tone.getTransport> | null = null;
// Composite voices (created from LayeredWave descriptors, src/engine/audioEngine/compositeVoice.ts) stored separately
const compositeVoices: Map<string, VoiceEntry> = new Map();

// The station fades live (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5): robotId → the audio times its bus ramp starts
// and reaches 0. Outlives a released voice; goes only through cancelStationFade and killAll.
const stationFades = new Map<string, { start: number; end: number }>();

/**
 * The share of its regular level a robot's bus has under its station fade at the engine's now (§1.5): 1 with no fade or
 * before the ramp starts, 0 from its end, and the ramp's own straight line between, so a voice built mid-fade starts
 * where the ramp is. The clock is read only for a robot with a fade, so the per-tick Volume writes and the headless
 * stub path never touch it.
 */
function stationFadeFactor(robotId: string): number {
  const fade = stationFades.get(robotId);
  if (fade === undefined) return 1;
  const now = Tone.now();
  if (now >= fade.end) return 0;
  if (now <= fade.start) return 1;
  return (fade.end - now) / (fade.end - fade.start);
}

/**
 * A voice built while its robot's station fade is live carries the ramp on to the same end (§1.5, after Checkpoint B):
 * from now, or from the ramp's start when that is still ahead. Built at `busGainTarget`, which already holds the fade's
 * share, so the ramp continues from where it is. A bus that can neither ramp nor take a timed point (the headless
 * stub) is left at its built level rather than cut to 0.
 */
function continueStationFade(robotId: string, busGain: Tone.Gain): void {
  const fade = stationFades.get(robotId);
  if (fade === undefined) return;
  const gain = busGain.gain as unknown as RampableParam;
  if (typeof gain.rampTo !== 'function' && typeof gain.setValueAtTime !== 'function') return;
  const from = Math.max(Tone.now(), fade.start);
  if (from >= fade.end) return;
  rampOver(gain, 0, fade.end - from, from);
}

/** A robot's bus gain target: its Volume through `robotBusGain`, dipped by `HIGHLIGHT_DIP_GAIN` while a Highlight is
 *  live and this robot is not one (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2), by the world tune's level while the
 *  measure has a cast and this robot has no part in it (docs/specs/WORLD_MELODY.md §1.14; WORLD_MELODY_B.md §1.7), and
 *  0 once its station fade has run its course (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5). A robot under both dips
 *  takes the deeper of the two, never their product (A20). The loudness floor's lift multiplies all of it
 *  (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4): it is part of the robot's own level. Every bus-gain write goes through it. */
function busGainTarget(robotId: string, masterVolume: number): number {
  const underHighlight = highlightedLive.size > 0 && !highlightedLive.has(robotId) ? HIGHLIGHT_DIP_GAIN : 1;
  const underTune = tuneDip !== null && tuneDip.exempt.size > 0 && !tuneDip.exempt.has(robotId) ? tuneDip.gain : 1;
  // A singer takes the larger of its floor lift and its singer lift, and its floor lift alone under a Highlight that
  // dips it: the Highlight wins.
  const floor = floorLifts.get(robotId)?.gain ?? 1;
  const lift = underHighlight < 1 ? floor : Math.max(floor, tuneDip?.lift.get(robotId) ?? 1);
  return robotBusGain(masterVolume) * Math.min(underHighlight, underTune) * lift * stationFadeFactor(robotId);
}

/** What the voice level reads off a stored robot (voiceLevel.ts), or null when the store holds no layers for it. A
 *  layer with no gain sounds, as reserveVoice builds it. */
function storedVoiceOf(robot: Robot): VoiceSettings | null {
  const audio = robot.audioAttributes;
  const layers = audio?.layers;
  if (!layers?.length) return null;
  return {
    layers: layers.map((layer) => ({ type: layer.type, gain: layer.gain ?? 1, pulseWidth: layer.pulseWidth })),
    adsr: audio.adsr,
    filterFreq: audio.filterFreq,
    filterQ: audio.filterQ,
    filterType: audio.filterType,
    octaveRange: robot.octaveRange ?? [DEFAULT_NOTE_OCTAVE, DEFAULT_NOTE_OCTAVE],
  };
}

/** What `storedVoiceOf` reads off a stored robot (or off none), for the step's comparison. */
function floorReadsOf(robot: Robot | undefined): FloorReads {
  const audio = robot?.audioAttributes;
  return {
    layers: audio?.layers,
    adsr: audio?.adsr,
    filterFreq: audio?.filterFreq,
    filterQ: audio?.filterQ,
    filterType: audio?.filterType,
    low: robot?.octaveRange?.[0],
    high: robot?.octaveRange?.[1],
  };
}

/** Whether two reads are the same: each field by identity (`Object.is`, so a NaN matches itself). */
function sameFloorReads(a: FloorReads, b: FloorReads): boolean {
  return (Object.keys(a) as (keyof FloorReads)[]).every((key) => Object.is(a[key], b[key]));
}

/**
 * The loudness floor's lifts for the step (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7), from the step's own read of
 * the store: for each robot with a voice and no station fade, its own voice level through `floorLiftDb`, as a gain. The
 * level is worked out again only when what it reads has changed since the robot's last look (F14), so a step with no
 * edit costs a comparison a robot and no arithmetic, and an edit is followed within one sixteenth whatever made it (a
 * hand edit, a broadcast, the deal, a load, a swell; F15). A robot the roster does not hold, or whose layers it does
 * not hold, gets none. A robot with a station fade recorded is left to its fade and its lift as it was. A step with no
 * melody registered plays nothing, so it takes nothing and reads nothing (as the notes do, `stepNotes`). Under the dev
 * server's `?floor=off` (utils/debugParams, spec Q5) it takes nothing either, so every robot sits at its Volume.
 *
 * Takes the lifts only: it hands back each robot whose lift moved, with whether it is the robot's first, and
 * `writeFloorLifts` writes them once the measure's dip has been taken.
 */
function takeFloorLifts(world: () => ActiveWorld): ReadonlyMap<string, boolean> {
  const moved = new Map<string, boolean>();
  if (compositeVoices.size === 0 || !hasRegisteredMelodies() || isFloorOff()) return moved;
  let roster: readonly Robot[];
  try {
    roster = world().roster;
  } catch (err) {
    devWarn('[AudioEngine] the floor lift could not read the world', err);
    return moved;
  }
  for (const robotId of compositeVoices.keys()) {
    if (stationFades.has(robotId)) continue;
    try {
      const robot = roster.find((r) => r.id === robotId);
      const reads = floorReadsOf(robot);
      const kept = floorLifts.get(robotId);
      if (kept !== undefined && sameFloorReads(kept.reads, reads)) continue;
      const voice = robot ? storedVoiceOf(robot) : null;
      const lift = voice ? 10 ** (floorLiftDb(ownVoiceLevel(voice)) / 20) : 1;
      floorLifts.set(robotId, { gain: lift, reads });
      if ((kept?.gain ?? 1) !== lift) moved.set(robotId, kept === undefined);
    } catch (err) {
      devWarn('[AudioEngine] the floor lift failed', err);
    }
  }
  return moved;
}

/**
 * Write the step's moved floor lifts (`takeFloorLifts`): a bus whose lift moved ramps to its new target over one tick
 * from `time`, and a robot's first lift lands as a point at `time`, before its first note (plan Q7). A bus the measure's
 * dip has just ramped (`dipped`) already carries the move on the dip's own ramp, so it gets no second write: one write
 * a bus a step (spec §1.7).
 */
function writeFloorLifts(moved: ReadonlyMap<string, boolean>, dipped: ReadonlySet<string>, time: number): void {
  for (const [robotId, first] of moved) {
    const entry = compositeVoices.get(robotId);
    if (!entry || dipped.has(robotId)) continue;
    try {
      const target = busGainTarget(robotId, entry.masterVolume);
      const gain = entry.busGain.gain as unknown as RampableParam;
      if (first && typeof gain.setValueAtTime === 'function') gain.setValueAtTime(target, time);
      else writeBusGain(robotId, entry, target, VOLUME_RAMP_SECONDS, time);
    } catch (err) {
      devWarn('[AudioEngine] the floor lift failed', err);
    }
  }
}

/** A Volume's taper alone, in dB: 0 at full Volume, `-Infinity` at 0 (spec §1.5, F10). The trim every bus shares is
 *  left out, since it moves the singer and the rest alike. */
function volumeTaperDb(masterVolume: number): number {
  return 20 * Math.log10(volumePositionToGain(masterVolume));
}

/**
 * Each singer's bus lift for the measure (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.5, F9, F10; backlog 96), as a gain: put
 * `TUNE_SINGER_MARGIN_DB` over the loudest robot of the rest as it sounds, never under the singer's own floor lift and
 * never over the cap (`singerLiftDb`). The rest is every other robot with a voice that is not singing this measure and
 * has no station fade, each read at its own voice level, its floor lift, its Volume's taper, and the measure's `dip`
 * where it is not exempt. The singer is read at its sung level and its voice's Volume taper; a cast singer always has a
 * voice (canSing), and one without has no bus to lift. A robot the roster does not hold, or whose layers it does not
 * hold, is in neither: such a singer gets no lift. Read once a measure, by takeTuneDip, for the one or two singers.
 * Under the dev server's `?floor=off` (spec Q5) no singer is lifted, and nothing is read.
 */
function singerLifts(
  singing: ReadonlySet<string>,
  world: () => ActiveWorld,
  dip: { exempt: ReadonlySet<string>; gain: number },
): ReadonlyMap<string, number> {
  const lifts = new Map<string, number>();
  if (singing.size === 0 || isFloorOff()) return lifts;
  try {
    const { roster } = world();
    const voiceAt = (robotId: string) => {
      const robot = roster.find((r) => r.id === robotId);
      return robot ? storedVoiceOf(robot) : null;
    };
    const dipDb = 20 * Math.log10(dip.gain);
    const rest: number[] = [];
    for (const [robotId, entry] of compositeVoices) {
      if (singing.has(robotId) || stationFades.has(robotId)) continue;
      const voice = voiceAt(robotId);
      if (!voice) continue;
      const own = ownVoiceLevel(voice);
      rest.push(own + floorLiftDb(own) + volumeTaperDb(entry.masterVolume) + (dip.exempt.has(robotId) ? 0 : dipDb));
    }
    for (const robotId of singing) {
      const entry = compositeVoices.get(robotId);
      const voice = entry ? voiceAt(robotId) : null;
      if (!entry || !voice) continue;
      const lift = singerLiftDb(sungVoiceLevel(voice) + volumeTaperDb(entry.masterVolume), rest, floorLiftDb(ownVoiceLevel(voice)));
      lifts.set(robotId, 10 ** (lift / 20));
    }
  } catch (err) {
    devWarn('[AudioEngine] the singer lift failed', err);
  }
  return lifts;
}

/**
 * The dip a measure's cast puts the fleet under (docs/specs/WORLD_MELODY_B.md §1.7, B12): every robot with a part in
 * it is exempt, `own` and `rest` included, and every other robot sits at the clear level when the cast is in the clear
 * and at the dip otherwise. No cast, nobody exempt, and so no dip. Pure.
 */
export function tuneDipOf(cast: MeasureCast | null): { exempt: ReadonlySet<string>; gain: number } {
  return { exempt: new Set(cast?.parts.map((part) => part.robotId) ?? []), gain: cast?.clear ? TUNE_CLEAR_GAIN : TUNE_DIP_GAIN };
}

/** The robots actually singing a bar of the world's tune this measure (world melody B §1.6): a part's `own` and
 *  `rest` are not singing, whatever else they are exempt from. Pure. Read by takeTuneDip for tuneSingerEvents, which
 *  the dev server's red ring listens to (useTuneSingerRing), and by singerLifts. */
export function singingIdsOf(cast: MeasureCast | null): ReadonlySet<string> {
  return new Set(cast?.parts.filter((part) => part.sings !== 'own' && part.sings !== 'rest').map((part) => part.robotId) ?? []);
}

/**
 * The world tune's dip for the tick's measure (docs/specs/WORLD_MELODY.md §1.14), taken once a measure by the melody
 * tick, on the first of the measure's steps that fires: the measure's cast (tuneCastAt) and the level the others sit
 * at (tuneDipOf), the clear level on a statement in the clear (A21; spec B B11) and the dip on every other bar that has
 * a cast. With no cast, none. busGainTarget reads what is taken here, so a voice built later and every Volume or
 * Highlight write land on it. `world` is the step's own read of the store, shared with its notes.
 *
 * Each reserved voice whose target this moves ramps to its new one over TUNE_DIP_RAMP_SECONDS from `time`, the tick's
 * own (A20). A voice whose target has not moved gets no write: the lead when a span begins, everybody from one bar to
 * the next under the same lead at the same level, a robot already deeper under a Highlight. A robot with a station
 * fade recorded is left to its fade, as in writeBusGain. So nothing is written but on a change, and only by the
 * measure's first step.
 *
 * Hands back the robots whose bus it ramped. The step's floor lifts are taken before it, so a ramp here lands on the
 * new lift too, and `writeFloorLifts` leaves those buses alone (backlog 96, spec §1.7).
 */
function takeTuneDip(measure: number, world: () => ActiveWorld, time: number): ReadonlySet<string> {
  const ramped = new Set<string>();
  if (tuneDip !== null && tuneDip.measure === measure) return ramped;
  const cast = castIn(world, measure);
  const ramping = [...compositeVoices].filter(([robotId]) => !stationFades.has(robotId));
  const before = ramping.map(([robotId, entry]) => busGainTarget(robotId, entry.masterVolume));
  const singing = singingIdsOf(cast);
  const dip = tuneDipOf(cast);
  tuneDip = { measure, ...dip, lift: singerLifts(singing, world, dip) };
  emitTuneSingers(singing);
  ramping.forEach(([robotId, entry], i) => {
    const target = busGainTarget(robotId, entry.masterVolume);
    if (target === before[i]) return;
    try {
      rampOver(entry.busGain.gain as unknown as RampableParam, target, TUNE_DIP_RAMP_SECONDS, time);
      ramped.add(robotId);
    } catch (err) {
      devWarn('[AudioEngine] the tune dip ramp failed', err);
    }
  });
  return ramped;
}

/**
 * Write a robot's bus gain: ramp to `target` over `seconds` (`rampOrSet`, from `time` when a tick gives one). A robot
 * with a station fade recorded is left alone (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5, §8.4): its bus is on the
 * fade's ramp, at 0 past its end, or built where the ramp is (`continueStationFade`), and nothing may raise it, so there
 * is nothing to write. Re-issuing the ramp from each write's time, as first built, kept the same line and added a ramp
 * point per swell tick for it (review F1). The Volume itself still lands in `entry.masterVolume` (the caller's), which
 * the cancel returns to. Volume and Highlight writes both come through here.
 */
function writeBusGain(robotId: string, entry: VoiceEntry, target: number, seconds: number, time?: number): void {
  if (stationFades.has(robotId)) return;
  rampOrSet(entry.busGain.gain as unknown as RampableParam, target, seconds, time);
}

/** Store a robot's new voice, tearing down the one it replaces so a second reservation never orphans a live graph. */
function storeVoice(robotId: string, entry: VoiceEntry): void {
  const previous = compositeVoices.get(robotId);
  if (previous) {
    disposeVoiceNodes(previous);
    // The new voice's sends start at 0, so the robot feeds nothing until it is primed again.
    unfeedRooms(robotId);
  }
  compositeVoices.set(robotId, entry);
}

/** A voice's five send gains, all at 0 (dry): live Tone.Gains, or stubs when there is no constructor (headless, or the
 *  fallback voice). Built in table order (docs/specs/ROBOT_SEND_TABLE.md §1.2); every reservation site primes them. */
function buildSendGains(GainCtor: (new (...args: unknown[]) => Tone.Gain) | undefined): Record<SendEngineKey, Tone.Gain> {
  return recordByEngineKey(() => (GainCtor ? new GainCtor(0) : makeStubGain(0) as unknown as Tone.Gain));
}

/** The room a send feeds: the Reverb and Delay rooms by their getters, an effect room by its in. Null while the room is
 *  not built (headless, or before the FX chain), and the send then gets no downstream edge. */
function sendTargetOf(key: SendEngineKey): Tone.ToneAudioNode | null {
  if (isRoomSendKey(key)) return getGlobalRoomInput(key);
  return key === 'reverb' ? getGlobalReverbRoom() : getGlobalDelayRoom();
}

/**
 * Robot Effect Sends (docs/specs/ROBOT_EFFECT_SENDS.md §1.4, assumption 3): the reserved robots whose send into each
 * effect room is above 0. A room is told (setRoomFed) only when its set becomes empty or non-empty, so a second feeder
 * or a level change within the room costs no crossing. Runtime-only module state, never in a store.
 */
const roomFeeders: Record<RoomKey, Set<string>> = { grit: new Set(), shimmer: new Set(), double: new Set() };

/** Whether the rooms have been told who feeds them: false until start() has pushed the seeded values
 *  (docs/specs/DARK_EFFECTS_LEAVE_THE_GRAPH.md §1.6). Until then a flip only updates its set: the post-load pass
 *  re-reserves each robot, and a lone feeder's set goes empty and back there, which would light the room's branch, and
 *  so build its effect, at the defaults. */
let roomsTold = false;

/** Add or remove `robotId` as a feeder of `key`'s room, telling the room when that flips whether anyone feeds it.
 *  Stays on "now" by decision: a room going light or dark is a room-state change, not a swell value, so the swell
 *  tick's time is not passed here even when a send swell reaches 0 (docs/specs/BEATCLOCK_TRANSPORT_TIME.md §3). */
function setRoomFeeder(key: RoomKey, robotId: string, feeding: boolean): void {
  const feeders = roomFeeders[key];
  const was = feeders.size > 0;
  if (feeding) feeders.add(robotId);
  else feeders.delete(robotId);
  const now = feeders.size > 0;
  if (was !== now && roomsTold) setRoomFed(key, now);
}

/** Tone's raw context for buildBusFilter; undefined where a mocked Tone has no getContext. */
function rawContextForBusFilter(): BusFilterContext['rawContext'] {
  try {
    return Tone.getContext().rawContext as unknown as BusFilterContext['rawContext'];
  } catch {
    return undefined;
  }
}

/** Connect the bus filter on into a Tone node: a native biquad through Tone.connect, since its own connect cannot take
 *  a Tone node (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G2a); a Tone.Filter or the stub through its own. */
function connectBusFilterTo(busFilter: BusFilter, destination: unknown): void {
  if (isNativeBusFilter(busFilter)) Tone.connect(busFilter as never, destination as never);
  else (busFilter as unknown as { connect?: (target?: unknown) => unknown }).connect?.(destination);
}

/** A released (or replaced) voice feeds no room any more. */
function unfeedRooms(robotId: string): void {
  for (const key of ROOM_KEYS) setRoomFeeder(key, robotId, false);
}

// Per-robot note counter used for deterministic seeded sampling (mod 97)
const robotNoteIndex = new Map<string, number>();

// Last pan value written to each reserved robot's panner — see updateAllPanners.
const lastPanByRobot = new Map<string, number>();
/**
 * Robots whose Auto is off: updateAllPanners skips them, updateRobotPan owns their panner. The
 * localeStore (`robot.pan` / `robot.panAuto`) is the source of truth, so nothing here survives a
 * release — releaseVoice clears it and every reservation site re-primes a manual robot from the
 * store (docs/specs/ROBOT_PAN.md §1.3, assumption 8).
 */
const manualPanByRobot = new Map<string, number>();
/** Pan is in [-0.5, 0.5]; a change under this is inaudible and not worth an automation event. */
const PAN_WRITE_EPSILON = 0.0005;


// ========================================
// INTERNAL FUNCTIONS
// ========================================

/** Robots in the currently active locale (empty array if locale/robots are absent). */
function getActiveLocaleRobots(): Robot[] {
  const store = useLocaleStore.getState();
  return store.locales[getActiveLocaleId()]?.robots ?? [];
}

/** The articulation fields a robot hands to reserveVoice (each absent on a robot that never set it). */
function articulationOf(robot: Robot): { portamento?: number; filterQ?: number; filterType?: RobotFilterType } {
  const { portamento, filterQ, filterType } = robot.audioAttributes;
  return { portamento, filterQ, filterType };
}

/** Find a robot by id within the currently active locale. */
function findActiveRobot(robotId: string): Robot | undefined {
  return getActiveLocaleRobots().find((r) => r.id === robotId);
}

/**
 * Excludes any layer with `gain === 0` from a reserveVoice descriptor — Roadmap Phase 9's
 * "mute, don't delete" model for Coaxial/Harmonic, replacing the old separate `active` flag
 * (removed — see `OscillatorLayer`'s own doc comment). A layer with no `gain` field at all is
 * treated as audible (`!== 0`, not a strict truthy check), so callers/fixtures that predate
 * the field keep their existing audible behavior rather than silently going quiet.
 *
 * `indices[k]` is the robot layer index of the k-th audible layer, so the composite can key its records by it
 * (docs/specs/COMPOSITE_LAYER_WRITES.md). A descriptor with no layers left builds its `base` alone, index 0, which is
 * the composite's default for an empty `indices`.
 */
function filterAudibleLayers(
  descriptor: OscillatorLayer[] | { base?: WaveformType; layers?: OscillatorLayer[] },
): { audible: OscillatorLayer[] | { base?: WaveformType; layers?: OscillatorLayer[] }; indices: number[] } {
  const keep = (layers: OscillatorLayer[]) => {
    const indices: number[] = [];
    layers.forEach((l, i) => { if (l.gain !== 0) indices.push(i); });
    return { kept: indices.map((i) => layers[i]), indices };
  };
  if (Array.isArray(descriptor)) {
    const { kept, indices } = keep(descriptor);
    return { audible: kept, indices };
  }
  if (descriptor.layers) {
    const { kept, indices } = keep(descriptor.layers);
    return { audible: { ...descriptor, layers: kept }, indices };
  }
  return { audible: descriptor, indices: [] };
}

/**
 * Get the robot's current visual X position from the DOM.
 * Reads the current GSAP-animated x transform value from the SVG element.
 * Falls back to stored state position if ref not found or transform unavailable.
 *
 * @param robotId - Robot ID
 * @returns Current visual X position (from DOM) or stored X position (from state)
 */
function getRobotVisualX(robotId: string): number {
  try {
    const ref = getRef(`robot-${robotId}`);
    if (ref) {
      // Read the current x transform applied by GSAP
      const visualX = gsap.getProperty(ref, 'x') as number;
      if (typeof visualX === 'number' && !isNaN(visualX)) {
        return visualX;
      }
    }
  } catch (err) {
    devWarn('[AudioEngine] getRobotVisualX failed', err);
  }

  // Fallback: read position from state
  try {
    const robot = findActiveRobot(robotId);
    return robot?.position.x ?? 960; // Default to center if not found
  } catch (err) {
    devWarn('[AudioEngine] getRobotVisualX.stateFallback failed', err);
    return 960; // Default to center
  }
}

/**
 * Initialize the global FX chain and compressor.
 * All composite voices route through this chain.
 */
async function loadInstruments(): Promise<void> {
  if (instrumentsLoaded) return;

  // Master compressor + global FX chain construction/wiring lives in
  // src/engine/audioEngine/globalFx.ts.
  buildGlobalFxChain();
  // The rooms are built unfed and learn whether they are fed only after start()'s first push (roomsTold).

  instrumentsLoaded = true;

  // If robots spawned before AudioEngine initialized, reserve their composite voices now.
  try {
    const robots = getActiveLocaleRobots();
    if (robots.length > 0) {
      robots.forEach((robot: Robot) => {
        try {
          const layers = (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers;
          if (Array.isArray(layers) && layers.length > 0) {
            AudioEngine.reserveVoice(
              robot.id,
              layers,
              robot.audioAttributes.adsr,
              robot.audioAttributes?.phase,
              robot.audioAttributes?.detune,
              (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers?.[0]?.pulseWidth,
              robot.masterVolume,
              robot.audioAttributes?.filterFreq,
              articulationOf(robot),
            );
            // The engine keeps no pan state across a reservation; the store does (Robot Pan §1.3).
            if (robot.panAuto === false) AudioEngine.updateRobotPan(robot.id, robot.pan);
            // Likewise the sends: a new voice starts dry, and unlike a manual pan every robot is primed (Robot Sends §1.4).
            AudioEngine.updateRobotSends(robot.id, robotSendLevels(robot));
          }
        } catch (err) {
          devWarn('[AudioEngine] Failed post-load reservation for robot', robot.id, err);
        }
      });
    }
  } catch (err) {
    devWarn('[AudioEngine] Post-load reservation pass failed', err);
  }
}

/**
 * Schedule voice release at the exact time note ends.
 *
 * Uses `Tone.getContext().setTimeout` — a real-seconds, AudioContext-clock-based
 * timeout — NOT `transport.scheduleOnce`. `transport.scheduleOnce`'s `'+N'` offset
 * resolves against the TRANSPORT's own tick timeline (`Transport.scheduleOnce` ->
 * `TransportTimeClass(...).toTicks()`), converting the real-seconds delay into a
 * fixed tick position using the tempo in effect at schedule time. If BPM changes
 * before that tick position is reached (docs/specs/archive/BPM_CONTROL.md's live Tempo
 * slider makes this routine now), the real time it takes to reach that fixed tick
 * shifts — releases fire late (bpm decreased) or early (bpm increased). Enough
 * skew strands `activeVoices` at `MAX_POLYPHONY`, silently blocking every new
 * trigger ("plays a few more notes, then nothing"). `context.setTimeout` is
 * genuinely tempo-independent: it fires `delayFromNow` real seconds later
 * regardless of anything `Transport.bpm` does in between.
 */
function scheduleVoiceRelease(duration: NoteDuration | number, time: number): number {
  const durSec = Tone.Time(duration).toSeconds();
  // `time` is an absolute AudioContext timestamp; `Tone.now()` is the current
  // AudioContext time, so their difference is the lookahead until the note fires.
  const delayFromNow = Math.max(0, (time - Tone.now()) + durSec + 0.04);

  try {
    Tone.getContext().setTimeout(() => {
      activeVoices = Math.max(0, activeVoices - 1);
    }, delayFromNow);
  } catch (err) {
    devWarn('[AudioEngine] scheduleVoiceRelease failed', err);
    activeVoices = Math.max(0, activeVoices - 1);
    devWarn('[AudioEngine] Failed to schedule voice release, immediate fallback', err);
  }
  return time + durSec;
}

// The Audio Load budget's ledger of voices (docs/specs/LIGHT_TIER_STANDING_COST.md H2, audioEngine/standingBy.ts):
// who stands by and carries no voice, and whose voice is owed back. The voice work stays here.
const standingBy = createStandingBy({
  hasVoice: (robotId) => compositeVoices.has(robotId),
  releaseVoice: (robotId) => AudioEngine.releaseVoice(robotId),
  disposeLinks: (robotId) => lfoEngine.disposeRobotLinks(robotId),
  releaseSeconds: (robotId) => findActiveRobot(robotId)?.audioAttributes?.adsr?.release ?? 0,
  rebuildVoice: (robotId) => AudioEngine.reReserveVoice(robotId),
});

/** A write to a robot with no voice warns in dev, except for one the budget released: it has none by design. */
function warnNoVoice(where: string, robotId: string): void {
  if (!standingBy.isReleased(robotId)) devWarn(`[AudioEngine] ${where}: no composite reserved for ${robotId}`);
}

/**
 * Update all reserved panners' pan values once per tick to avoid frequent DOM reads
 * and per-trigger panner updates which can cause main-thread jank.
 * Called from the Transport tick with the scheduled `time`; each write glides one tick from it
 * (docs/specs/SWELL_PHASE_PULSE_WIDTH_CUT.md §8.2), so a swimming robot's pan moves smoothly.
 */
function updateAllPanners(time?: number): void {
  try {
    for (const [robotId, entry] of compositeVoices.entries()) {
      try {
        // Auto off: updateRobotPan owns this panner. Skipped before the DOM read, so it is also cheaper.
        if (manualPanByRobot.has(robotId)) continue;
        const visualX = getRobotVisualX(robotId);
        const panValue = calculatePanFromPosition(visualX);
        // Each glide is a ramp point plus a ramp on the panner's timeline, and robots are stationary
        // most of the time, so skip the write unless the pan actually moved. lastPanByRobot is
        // cleared in releaseVoice.
        const previous = lastPanByRobot.get(robotId);
        if (previous !== undefined && Math.abs(previous - panValue) < PAN_WRITE_EPSILON) continue;
        rampOrSet(entry.panner.pan as unknown as RampableParam, panValue, PAN_RAMP_SECONDS, time);
        lastPanByRobot.set(robotId, panValue);
        // The Pan slider's readout under Auto — only on a write this loop already makes, so Auto's
        // audio is unchanged and a stationary robot costs nothing.
        useRobotPanReadoutStore.getState().setPan(robotId, panValue);
      } catch (err) {
        devWarn('[AudioEngine] Failed to update composite panner for', robotId, err);
      }
    }
  } catch (err) {
    devWarn('[AudioEngine] updateAllPanners failed', err);
  }
}
/**
 * The output's own latency in seconds (note cloud spec §7.2 A11): the context's `outputLatency`, else its
 * `baseLatency`, else 0, capped at NOTE_LATENCY_MAX_SECONDS. A 0, a negative or a non-number is "not reported" (a
 * device's output cannot have no latency), so it falls through to the next. Tone's wrapper has no `outputLatency`, so
 * each is read from the native context behind it too (readContextSeconds; docs/todo/archive/tonejs-fixes.md item 1).
 */
function outputLatencySeconds(): number {
  const raw = Tone.getContext().rawContext;
  const latency = readContextSeconds(raw, 'outputLatency') ?? readContextSeconds(raw, 'baseLatency');
  return latency === undefined ? 0 : Math.min(latency, NOTE_LATENCY_MAX_SECONDS);
}

/**
 * Tell a robot's note listeners about a note that will sound (note cloud spec §1.2, §4): its pitch, its sounding
 * length (`end` less `at`), its scheduled start, and the lead until it leaves the speakers. Called by triggerWithCap
 * past every gate. `emitRobotNote` already keeps a throwing listener from the caller; this guard covers the reads.
 */
function announceTriggeredNote(robotId: string, note: string, at: number, end: number): void {
  try {
    emitRobotNote(robotId, {
      lead: Math.max(0, at - Tone.now()) + outputLatencySeconds(),
      duration: end - at,
      at,
      note,
    });
  } catch (err) {
    devWarn('[AudioEngine] announceTriggeredNote failed', err);
  }
}

/**
 * Announce a later step's notes ahead of their trigger (note cloud spec §1.9; plan Task 34). Run by the melody's 16n
 * tick, only while a listener has asked for a preview (`setNotePreviewSeconds`). The step announced is the first whole
 * sixteenth at least the preview on; its place in the music is `positionAt` of its own time, its notes come from
 * `stepNotes` (the reads the trigger makes), and each robot with a listener is asked `mayRobotTrigger` as things stand
 * now. The polyphony cap refuses no announcement. While a preview is asked for, triggerWithCap emits nothing.
 */
function announceUpcomingStep(time: number): void {
  const preview = getNotePreviewSeconds();
  if (preview <= 0) return;
  try {
    const sixteenth = getTickSeconds(time);
    if (sixteenth === undefined) return;
    // Rounded up to a whole sixteenth: never less than asked (a float error can only make it one more).
    const ahead = Math.ceil(preview / sixteenth);
    const laterTime = time + ahead * sixteenth;
    const later = positionAt(laterTime);
    if (!later) return;
    for (const params of stepNotes(later, laterTime)) {
      if (!hasRobotNoteListener(params.robotId) || !mayRobotTrigger(params.robotId)) continue;
      const at = params.time ?? laterTime;
      announceTriggeredNote(params.robotId, params.note, at, at + Tone.Time(params.duration).toSeconds());
    }
  } catch (err) {
    devWarn('[AudioEngine] announceUpcomingStep failed', err);
  }
}

/**
 * May this robot trigger now? (note cloud spec §1.9; plan Task 33.) The gates that come before the polyphony cap, in
 * one place, so triggerWithCap and an early announcement ask the same thing: Mute, Solo and the dock
 * (`isRobotAudible`), the Audio Load budget (`soundingRobots`) and a reserved voice. Reads only; it counts no voice.
 * The cap, the voice count and the note-string check stay in triggerWithCap.
 */
export function mayRobotTrigger(robotId: string): boolean {
  // Enforce audioMode (mute/solo) here — this is the sole enforcement point,
  // not a backup: scheduleNote's own audioMode block only handles highlight
  // attenuation. Checked before the polyphony cap so a muted/non-solo
  // robot's note never consumes a polyphony slot — that note was never going
  // to play either way. No devLog on the mute/solo branches below —
  // muted/non-solo robots hit this on every note attempt, and that's
  // routine, intended behavior, not something worth logging per-note.
  try {
    const localeRobots = getActiveLocaleRobots();
    if (localeRobots.length > 0) {
      const robotFromStore = localeRobots.find((r) => r.id === robotId);
      // anySolo, not the array — isRobotAudible.ts's own signature was narrowed to just what it
      // actually reads (bugfix, found live via RobotSelectionCard's own re-render storm); this
      // call site isn't React-rendered so it wasn't part of that bug, but keeps the same contract.
      const anySolo = localeRobots.some((r) => r.audioMode === 'solo');
      if (!isRobotAudible(robotFromStore?.audioMode, anySolo, robotFromStore?.docking, robotFromStore?.activity)) {
        return false;
      }
      // Highlight attenuation is handled in scheduleNote; skip here to avoid double-attenuation.
    }
  } catch (err) {
    devWarn('[AudioEngine] triggerWithCap.audioMode failed', err);
  }

  // Audio-load budget: a robot standing by (eligible, but over the budget) neither triggers nor takes a
  // polyphony slot. After the mute/solo check above and before the cap, so it never counts against it.
  if (soundingRobots !== null && !soundingRobots.has(robotId)) {
    return false;
  }

  if (!compositeVoices.has(robotId)) {
    devWarn(`[AudioEngine] No composite voice reserved for ${robotId}, skipping note`);
    return false;
  }
  if (!compositeVoices.get(robotId)?.composite) {
    devWarn('[AudioEngine] No composite voice available, skipping note');
    return false;
  }
  return true;
}

/**
 * Trigger note with polyphony cap enforcement.
 * Applies per-robot synth selection and ADSR envelope when provided.
 * Returns true if note was triggered, false if skipped by a gate (mayRobotTrigger), the cap or a bad note string.
 */
export function triggerWithCap(params: NoteParams): boolean {
  const { robotId, note, duration, time } = params;

  if (!mayRobotTrigger(robotId)) return false;

  if (activeVoices >= polyphonyCap) {
    return false;
  }

  // mayRobotTrigger has just found the voice; this only narrows the type.
  const synth = compositeVoices.get(robotId)?.composite;
  if (!synth) return false;

  const scheduleTime = time ?? Tone.now();
  activeVoices++;

  try {
    // Validate note string before touching the synth — an invalid note can start
    // an oscillator attack before throwing, leaving voices permanently open.
    if (!NOTE_RE.test(note)) {
      activeVoices = Math.max(0, activeVoices - 1);
      console.warn(`[AudioEngine] Invalid note string "${note}", skipping`);
      return false;
    }

    // Pan is no longer recomputed here on every note — updateAllPanners (called once per
    // 16th-note tick from startMelodyPlayback) already keeps every reserved robot's panner
    // current at a strictly higher resolution than any single robot's own note-trigger rate,
    // so this was pure duplicate work on the hot path (docs/tasks/archive/AUDIO_ENGINE_CLEANUP.md Task 6).
    // A seconds number goes to the synth as its string: Tone.Time reads "0.075" as seconds, and the composite
    // voice stringifies its duration anyway (it accepts NoteDuration | string).
    synth.triggerAttackRelease(note, typeof duration === 'number' ? String(duration) : duration, scheduleTime, params.velocity ?? NOTE_VELOCITY_BASELINE, params.release);
    const noteEnd = scheduleVoiceRelease(duration, scheduleTime);
    standingBy.recordNoteEnd(robotId, noteEnd);
    // Past every gate: the note will sound, so its listeners hear of it (the note cloud, spec §1.2). Free when nobody
    // listens; its own guard, so nothing here can un-count the voice that is now sounding. While a preview is asked
    // for, the tick has already announced it (announceUpcomingStep, spec §1.9), so it is not told twice.
    if (getNotePreviewSeconds() <= 0 && hasRobotNoteListener(robotId)) announceTriggeredNote(robotId, note, scheduleTime, noteEnd);
    return true;
  } catch (err) {
    console.error('[AudioEngine] Failed to trigger note:', err);
    activeVoices = Math.max(0, activeVoices - 1);
    return false;
  }
}

/**
 * Start the main melody playback loop (16th-note tick — 16 steps = 1 measure,
 * matching melodyGenerator's own subdivision model). A start of 0 puts the tick on the sixteenth grid, and each
 * firing reads its step, measure and roll position from its own time (docs/specs/ONE_MUSIC_CLOCK.md §4.4): nothing
 * counts ticks, so a lost or late firing cannot shift the steps after it.
 */
function startMelodyPlayback(): void {
  if (scheduledTickId !== null) return;

  const transport = _transport ?? Tone.getTransport();

  scheduledTickId = transport.scheduleRepeat((time: number) => {
    const at = positionAt(time);
    if (!at) return;

    // Update panners once per tick to reduce per-note DOM reads and main-thread work.
    updateAllPanners(time);

    // One shared per-step loop (processMelodyStep) — this used to carry its own copy that
    // dropped isGroupAccent, so the motif accent only ever worked through the test helper.
    AudioEngine.processMelodyStep(at, time);

    // The note cloud's early notes (spec §1.9): a later step, announced only while a listener asks for a preview.
    announceUpcomingStep(time);
  }, '16n', 0);
}

// ========================================
// AUDIOENGINE SINGLETON (FUNCTIONAL)
// ========================================

/**
 * Neutral per-note velocity baseline. Roadmap Phase 9 moved overall robot loudness off per-note
 * velocity and onto each robot's own live bus gain (see reserveVoice's masterVolume parameter and
 * updateRobotMasterVolume) — a robot's masterVolume no longer feeds this at all, avoiding
 * double-applying the same scaling twice. This baseline is just where the small performance-level
 * variance below jitters around; it isn't itself a volume control.
 */
const NOTE_VELOCITY_BASELINE = 0.6;
// Robot Performance (docs/specs/ROBOT_PERFORMANCE.md assumption 6): 0.8, down from 1. At 1 the baseline sat at
// the velocity ceiling, so every "louder" multiplier (the 1.25 motif-group accent, the accent marks) could only
// lift a note the variance had first pushed down. Then 0.6 (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2a): from 0.8
// an accent rose about 2 dB and marcato met it at the ceiling, too little to hear; 0.6 leaves 4.4 dB. About 2.5 dB
// quieter fleet-wide again. Volume is a separate bus gain and untouched.

function clampVelocity(velocity: number): number {
  return Math.min(1, Math.max(VELOCITY_MIN, velocity));
}

/**
 * A robot's Dynamics for the velocity roll: its 0-100 value, clamped, with an absent or non-finite one reading as
 * the neutral default. The store already clamps what it writes; this keeps a hand-built robot, or a NaN, from ever
 * reaching the synth as a NaN velocity.
 */
function resolveDynamics(robot?: Robot): number {
  const dynamics = robot?.dynamics;
  if (typeof dynamics !== 'number' || !Number.isFinite(dynamics)) return DEFAULT_DYNAMICS;
  return Math.max(PERFORMANCE_MIN, Math.min(PERFORMANCE_MAX, dynamics));
}

/**
 * Deterministic, locale-seeded velocity computation.
 * Decides whether to vary this note and by how much, around NOTE_VELOCITY_BASELINE. With a `position` the two draws
 * are `performanceRoll(compositionSeed, purpose, position)`: uniform, independent across robots and ticks, and a pure
 * function of their inputs, so a replay from power-on repeats the pattern and two robots at the same tick differ
 * (T20). With no `position` (tests, callers outside the playback loop) it falls back to the legacy per-robot counter
 * sampling the locale noise map at precomputed X positions. Either way the noise map's presence gates the roll. The robot's
 * Dynamics scales the variance rate and width (100 = every note by up to ±0.3, 0 = flat). Falls back to no variance when the
 * noise map is unavailable. `robot` is the store robot when the caller already has it; otherwise it is looked up.
 */
export function computeNoteVelocitySeeded(robotId?: string, position?: number, robot?: Robot): number {
  const localeId = getActiveLocaleId();
  const noiseMap = tryGetLocaleNoiseMap(localeId);
  if (!noiseMap) return clampVelocity(NOTE_VELOCITY_BASELINE);

  const storeRobot = robot ?? (robotId ? findActiveRobot(robotId) : undefined);
  const scale = resolveDynamics(storeRobot) / DYNAMICS_FULL;
  const rate = VELOCITY_VARIANCE_RATE * scale; // at most 1: resolveDynamics caps the scale at 1
  const width = VELOCITY_VARIANCE_AMOUNT * scale;

  // The two draws: the roll in [0, 1) against the rate, and the signed variance in [-1, 1].
  let roll: number;
  let variance: number;
  if (position !== undefined) {
    const seed = storeRobot?.compositionSeed ?? 0;
    roll = performanceRoll(seed, 'velocityRoll', position);
    variance = performanceRoll(seed, 'velocityVariance', position) * 2 - 1;
  } else {
    const idx = robotId ? (robotNoteIndex.get(robotId) ?? 0) : 0;
    const offset = idx % VELOCITY_PERIOD;
    if (robotId) robotNoteIndex.set(robotId, (idx + 1) % VELOCITY_PERIOD);
    roll = (noiseMap(VELOCITY_ROLL_X, offset) + 1) / 2; // map [-1,1] -> [0,1]
    variance = noiseMap(VELOCITY_VARIANCE_X, offset);
  }

  if (roll >= rate) return clampVelocity(NOTE_VELOCITY_BASELINE);
  return clampVelocity(NOTE_VELOCITY_BASELINE + variance * width);
}

/**
 * Humanize (docs/specs/ROBOT_PERFORMANCE.md assumption 9): a function from a robot id to how many seconds early or
 * late its note lands this tick, within ± humanizeMs. The roster is the one stepNotes read for the step, not one read
 * per note; the per-robot work is a find over the roster and one `performanceRoll(seed, 'humanize', position)` draw
 * (T20), uniform and independent across robots and ticks, so a unison smears rather than shifting together, and a
 * replay repeats. The locale noise map is only checked for presence (no active locale, no offset). Returns a constant 0
 * when Humanize is off or there is no noise map. MIN_LEAD less the largest offset still leaves 80 ms of lead, inside
 * CLAUDE.md's 50-100 ms rule.
 */
function humanizeOffsetFor(position: number, roster: readonly Robot[]): (robotId: string) => number {
  if (humanizeMs <= 0) return () => 0;
  const noiseMap = tryGetLocaleNoiseMap(getActiveLocaleId());
  if (!noiseMap) return () => 0;
  const range = humanizeMs / 1000;
  return (robotId) => {
    const seed = roster.find((r) => r.id === robotId)?.compositionSeed ?? 0;
    return (performanceRoll(seed, 'humanize', position) * 2 - 1) * range;
  };
}

// ========================================
// THE WORLD TUNE'S LEAD (docs/specs/WORLD_MELODY.md §1.12, §1.13)
// ========================================

/** How many measures' casts and how many cycles a part's robot is kept for (tuneCastAt). The trigger reads a measure
 *  and the early announcement one a little ahead of it, so a few of each is all that is ever read again. A cast has
 *  up to two parts, each keeping its own cycles. */
const TUNE_MEASURES_KEPT = 8;
const TUNE_CYCLES_KEPT = 3;
const TUNE_PARTS_MAX = 2;

/** Keeps `value` under `key` as the newest, and sends the oldest out past `limit`. */
function keepNewest<K, V>(kept: Map<K, V>, key: K, value: V, limit: number): void {
  kept.delete(key);
  kept.set(key, value);
  if (kept.size > limit) kept.delete(kept.keys().next().value!);
}

/** The active world as a step reads it: its robots, and its key (its coordinates; the locale's id for one with none). */
export interface ActiveWorld {
  roster: readonly Robot[];
  worldKey: string;
}

/** One read of the store for the active world. */
function activeWorld(): ActiveWorld {
  const localeId = getActiveLocaleId();
  const locale = useLocaleStore.getState().locales?.[localeId];
  return { roster: locale?.robots ?? [], worldKey: locale?.coordinates ? worldKeyOf(locale.coordinates) : localeId };
}

/**
 * Can `robot` be handed the tune for the part that starts on `statementStart` and runs `length` measures (§1.12, A18;
 * spec B §1.5, B13)? Not on the Click Track, with no station fade recorded, not leaving on one of the part's measures
 * (`exitsAtMeasure`), and able to trigger now (`mayRobotTrigger`: Mute, Solo, the dock, the Audio Load budget, a
 * voice). So a robot is not handed a part it would fade out of. `length` is TUNE_BARS (2) for alternating's statement
 * and duet's cycle; wandering's one-bar part passes 1.
 */
function canSing(robot: Robot, statementStart: number, length: number = TUNE_BARS): boolean {
  if (robot.clickTrackActive || stationFades.has(robot.id)) return false;
  const exits = robot.exitsAtMeasure;
  if (exits !== undefined && exits >= statementStart && exits < statementStart + length) return false;
  return mayRobotTrigger(robot.id);
}

/** Does a cycle's kept lead still have the tune? (A19.) While the store holds it, off the Click Track, and it can
 *  still trigger. A fade or an exit turn that comes after it was handed the tune does not take the tune from it. */
function stillLeads(robot: Robot | undefined): boolean {
  return robot !== undefined && !robot.clickTrackActive && mayRobotTrigger(robot.id);
}

/**
 * The robot a part keeps for its cycle (§1.12 A19; spec B §1.5, B8): the one kept under `key` while it still leads
 * (stillLeads), else `choose()`'s, kept in its turn. None to choose leaves nothing kept, so the next measure asks again.
 */
function partRobot(memo: CastMemo, key: string, robotOf: (robotId: string) => Robot | undefined, choose: () => string | undefined): string | undefined {
  let robotId = memo.byCycle.get(key);
  if (robotId === undefined || !stillLeads(robotOf(robotId))) {
    robotId = choose();
    if (robotId === undefined) memo.byCycle.delete(key);
    else keepNewest(memo.byCycle, key, robotId, TUNE_CYCLES_KEPT * TUNE_PARTS_MAX);
  }
  return robotId;
}

/** Is `robotId` slow in `worldKey` (spec B §1.5, B5): its journey floor, read at `bpmTop`, ties a note of the tune
 *  away. A robot the roster does not hold is not slow (nothing to ask). */
function isSlowSinger(roster: readonly Robot[], worldKey: string, bpmTop: number, robotId: string): boolean {
  const robot = roster.find((r) => r.id === robotId);
  return robot !== undefined && tiesAway(worldTune(worldKey), robotJourney(robot, worldKey, bpmTop).floor);
}

/** Is `robotId` too slow to give a span its first hearing in `worldKey` (Task 19, Gate B): its journey floor, read at
 *  `bpmTop`, ties away more than TUNE_OPENER_TIED_AWAY_MAX of the tune's notes (tiedAwayShare). A robot the roster does
 *  not hold is not. */
function tooSlowToOpen(roster: readonly Robot[], worldKey: string, bpmTop: number, robotId: string): boolean {
  const robot = roster.find((r) => r.id === robotId);
  return robot !== undefined && tiedAwayShare(worldTune(worldKey), robotJourney(robot, worldKey, bpmTop).floor) > TUNE_OPENER_TIED_AWAY_MAX;
}

/** The quick-first order (spec B §1.5, B6; Task 19): tuneOrder split three ways, each keeping its place among its own:
 *  the robots not slow in this world (isSlowSinger), then the slow ones within the cut, then those too slow to open a
 *  span (tooSlowToOpen). It casts every first hearing: alternating's lead, duet's first part, wandering's bar 0, and
 *  both of sparse's edges. The listening switch's `first` still leads the whole order, quick or slow (tuneOrder's own
 *  rule), applied after the split so it is never moved by it. */
function quickFirstOrder(
  roster: readonly Robot[],
  worldKey: string,
  carried: number,
  bpmTop: number,
  first: string | undefined,
): string[] {
  const order = tuneOrder(worldKey, roster, carried);
  const isSlow = (id: string) => isSlowSinger(roster, worldKey, bpmTop, id);
  const isTooSlow = (id: string) => tooSlowToOpen(roster, worldKey, bpmTop, id);
  const result = [
    ...order.filter((id) => !isSlow(id)),
    ...order.filter((id) => isSlow(id) && !isTooSlow(id)),
    ...order.filter((id) => isSlow(id) && isTooSlow(id)),
  ];
  if (first === undefined || !result.includes(first)) return result;
  return [first, ...result.filter((id) => id !== first)];
}

/** `robot`'s group (spec B §1.5, B7): its `companyId`, or an id of its own when it is a freelancer, so two
 *  freelancers are always of different groups and a freelancer is always another group from a company robot. */
function groupOf(robot: Robot): string {
  return robot.companyId ?? `freelancer:${robot.id}`;
}

/**
 * Alternating, wandering or sparse's one part on `place`'s measure (spec B §1.5): the first of the quick-first order
 * that can sing from the part's cycle, kept for the cycle while it still leads (partRobot). Wandering and sparse are
 * not yet built (plan, Architecture Decisions): `presentation` is read as alternating for both until their tasks.
 */
function castSingle(
  memo: CastMemo,
  roster: readonly Robot[],
  worldKey: string,
  place: TunePlace,
  bpmTop: number,
  first: string | undefined,
): TunePart[] {
  const parts = tunePartsAt(worldKey, place, 'alternating');
  const robotOf = (robotId: string) => roster.find((r) => r.id === robotId);
  const cast: TunePart[] = [];
  if (parts.first) {
    const { sings, cycleStart } = parts.first;
    const firstAble = () =>
      quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).find((id) => {
        const robot = robotOf(id);
        return robot !== undefined && canSing(robot, cycleStart);
      });
    const robotId = partRobot(memo, `first@${cycleStart}`, robotOf, firstAble);
    if (robotId !== undefined) cast.push({ robotId, sings });
  }
  return cast;
}

/**
 * Duet's two parts on `place`'s measure (spec B §1.5, §1.4, B7, B8): the first part is the first of the quick-first
 * order that can sing from the cycle (as castSingle's); the second is the first of the order as it is (tuneOrder)
 * that can sing from the cycle and is of another group than the first (groupOf). Each is kept for the cycle while it
 * still leads (partRobot), one that cannot replaced from that measure by the same rule. With no first part there is
 * no second either (nothing to be another group from); with no second, the first sings alone.
 */
function castDuet(
  memo: CastMemo,
  roster: readonly Robot[],
  worldKey: string,
  place: TunePlace,
  bpmTop: number,
  first: string | undefined,
): TunePart[] {
  const parts = tunePartsAt(worldKey, place, 'duet');
  const robotOf = (robotId: string) => roster.find((r) => r.id === robotId);
  const cast: TunePart[] = [];
  if (!parts.first) return cast;
  const { sings: firstSings, cycleStart } = parts.first;
  const firstAble = () =>
    quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).find((id) => {
      const robot = robotOf(id);
      return robot !== undefined && canSing(robot, cycleStart);
    });
  const firstId = partRobot(memo, `first@${cycleStart}`, robotOf, firstAble);
  if (firstId === undefined) return cast;
  cast.push({ robotId: firstId, sings: firstSings });
  if (!parts.second) return cast;
  const { sings: secondSings } = parts.second;
  const firstGroup = groupOf(robotOf(firstId)!);
  const secondAble = () =>
    tuneOrder(worldKey, roster, place.carried, first).find((id) => {
      if (id === firstId) return false;
      const robot = robotOf(id);
      return robot !== undefined && groupOf(robot) !== firstGroup && canSing(robot, cycleStart);
    });
  const secondId = partRobot(memo, `second@${cycleStart}`, robotOf, secondAble);
  if (secondId !== undefined) cast.push({ robotId: secondId, sings: secondSings });
  return cast;
}

/** The robots of `worldKey`'s order (as it is: tuneOrder) that can sing a one-bar part on `place`'s measure (spec B
 *  §1.5, B9): wandering's rotation reads this set fresh every bar, and the fallback reads it once at the span's
 *  first measure read. Nothing kept: a pure read of who is out now. */
function wanderingAble(roster: readonly Robot[], worldKey: string, place: TunePlace, first: string | undefined): string[] {
  const measure = place.span.start + place.barOfSpan;
  return tuneOrder(worldKey, roster, place.carried, first).filter((id) => {
    const robot = roster.find((r) => r.id === id);
    return robot !== undefined && canSing(robot, measure, 1);
  });
}

/**
 * Wandering's one part on `place`'s measure (spec B §1.5, B9): a rotation, not a tally, so a jump to any bar rebuilds
 * it from the robots out now. The bar's list is the robots that can sing a one-bar part (wanderingAble), with bar 0's
 * singer (the first of the quick-first order that can sing there) moved to its front when it is among them; bar k is
 * sung by that list's robot `k mod length`. Nothing kept: the same robots out give the same singer at the same bar,
 * whichever is asked first.
 */
function castWandering(
  roster: readonly Robot[],
  worldKey: string,
  place: TunePlace,
  bpmTop: number,
  first: string | undefined,
): TunePart[] {
  const parts = tunePartsAt(worldKey, place, 'wandering');
  if (!parts.first) return [];
  const able = wanderingAble(roster, worldKey, place, first);
  if (able.length === 0) return [];
  const bar0Singer = quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).find((id) => {
    const robot = roster.find((r) => r.id === id);
    return robot !== undefined && canSing(robot, place.span.start, 1);
  });
  const list = bar0Singer !== undefined && able.includes(bar0Singer) ? [bar0Singer, ...able.filter((id) => id !== bar0Singer)] : able;
  return [{ robotId: list[place.barOfSpan % list.length], sings: parts.first.sings }];
}

/**
 * Sparse's edges on `place`'s measure (spec B §1.5, B10): the first bar's singer is the first of the quick-first
 * order that can sing it, kept while it still leads (partRobot, as its own one-bar part); the last bar's is the
 * first of the quick-first order that can sing it and is not the first bar's singer as kept — fetched here even when
 * bar 0 was never itself read, so it is always "as the engine kept it" — else that singer again. The bars between
 * have no part (tunePartsAt), so no dip (§1.7).
 */
function castSparse(
  memo: CastMemo,
  roster: readonly Robot[],
  worldKey: string,
  place: TunePlace,
  bpmTop: number,
  first: string | undefined,
): TunePart[] {
  const parts = tunePartsAt(worldKey, place, 'sparse');
  if (!parts.first) return [];
  const { sings, cycleStart } = parts.first;
  const robotOf = (robotId: string) => roster.find((r) => r.id === robotId);
  const able = (measure: number) =>
    quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).find((id) => {
      const robot = robotOf(id);
      return robot !== undefined && canSing(robot, measure, 1);
    });
  const firstBarMeasure = place.span.start;
  const firstId = partRobot(memo, `first@${firstBarMeasure}`, robotOf, () => able(firstBarMeasure));
  if (cycleStart === firstBarMeasure) return firstId === undefined ? [] : [{ robotId: firstId, sings }];
  const robotId = partRobot(memo, `second@${cycleStart}`, robotOf, () => {
    const other = quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).find((id) => {
      const robot = robotOf(id);
      return id !== firstId && robot !== undefined && canSing(robot, cycleStart, 1);
    });
    if (other !== undefined) return other;
    const kept = firstId !== undefined ? robotOf(firstId) : undefined;
    return kept !== undefined && canSing(kept, cycleStart, 1) ? firstId : undefined;
  });
  return robotId === undefined ? [] : [{ robotId, sings }];
}

/** How many of the span's casts after the fallback are kept (presentationFor), as the measures and cycles are. */
const TUNE_SPANS_KEPT = 3;

/**
 * Who could give `place`'s span its first hearing (Task 19, Gate B; Crawford 2026-11-30: a slow robot's first hearing
 * is "too smeared"), among the robots that can sing the drawn presentation's opening part (one bar for wandering and
 * sparse, a statement otherwise) at the span's first measure: 'open' when one of them is not too slow to open it
 * (tooSlowToOpen) or is the listening switch's `first`; 'tooSlow' when every one is too slow; 'none' when nobody can.
 */
function spanOpener(roster: readonly Robot[], worldKey: string, place: TunePlace, bpmTop: number, first: string | undefined): 'open' | 'tooSlow' | 'none' {
  const length = place.presentation === 'wandering' || place.presentation === 'sparse' ? 1 : TUNE_BARS;
  const able = quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).filter((id) => {
    const robot = roster.find((r) => r.id === id);
    return robot !== undefined && canSing(robot, place.span.start, length);
  });
  if (able.length === 0) return 'none';
  return able.some((id) => id === first || !tooSlowToOpen(roster, worldKey, bpmTop, id)) ? 'open' : 'tooSlow';
}

/**
 * The presentation `place`'s span is cast as, after the fallback (spec B §1.5, B4), decided once, at the first
 * measure of the span this is asked for (a jump into the middle of a span decides it there), and kept per span. With
 * nobody able to open it (spanOpener 'none'), nothing is decided: null for this measure, asked again at the next. With
 * only robots too slow to open it able ('tooSlow'), null, no tune, for the whole span (Task 19, Gate B); else
 *  - duet, when castDuet casts both its parts there;
 *  - wandering, when two robots or more can sing a one-bar part there (wanderingAble);
 *  - sparse, when one robot or more can sing a one-bar part at the span's first bar;
 * else alternating for the whole span. Duet's own read of castDuet also fills its parts' first choices, so the cast
 * built straight after reuses them.
 */
function presentationFor(
  memo: CastMemo,
  roster: readonly Robot[],
  worldKey: string,
  place: TunePlace,
  bpmTop: number,
  first: string | undefined,
): TunePresentation | null {
  const spanKey = place.span.start;
  const kept = memo.bySpan.get(spanKey);
  if (kept !== undefined) return kept;
  const opener = spanOpener(roster, worldKey, place, bpmTop, first);
  if (opener === 'none') return null;
  let decided: TunePresentation | null;
  if (opener === 'tooSlow') {
    decided = null;
  } else if (place.presentation === 'alternating') {
    decided = 'alternating';
  } else if (place.presentation === 'duet') {
    decided = castDuet(memo, roster, worldKey, place, bpmTop, first).length === 2 ? 'duet' : 'alternating';
  } else if (place.presentation === 'wandering') {
    decided = wanderingAble(roster, worldKey, place, first).length >= 2 ? 'wandering' : 'alternating';
  } else {
    const ableAtFirstBar = quickFirstOrder(roster, worldKey, place.carried, bpmTop, first).some((id) => {
      const robot = roster.find((r) => r.id === id);
      return robot !== undefined && canSing(robot, place.span.start, 1);
    });
    decided = ableAtFirstBar ? 'sparse' : 'alternating';
  }
  keepNewest(memo.bySpan, spanKey, decided, TUNE_SPANS_KEPT);
  return decided;
}

/**
 * The cast of `place`'s measure (spec B §1.5), or null when no part has a robot. The presentation the span is cast as
 * (presentationFor) says what each part sings and who may sing it (castSingle, castDuet, castWandering, castSparse).
 * The cast is in the clear on the span's first TUNE_BARS bars where a part sings the tune, after a span without it
 * (B11), which on alternating is feature A's statement in the clear.
 */
function castOn(memo: CastMemo, roster: readonly Robot[], worldKey: string, place: TunePlace): MeasureCast | null {
  // The switch's other half: the robot at a place of the roster, counted from 1, put first in the order.
  const leadPlace = getLeadOverride();
  const first = leadPlace === null ? undefined : roster[leadPlace - 1]?.id;
  const bpmTop = getBand('bpm').max;
  const presentation = presentationFor(memo, roster, worldKey, place, bpmTop, first);
  if (presentation === null) return null;
  const cast =
    presentation === 'duet'
      ? castDuet(memo, roster, worldKey, place, bpmTop, first)
      : presentation === 'wandering'
        ? castWandering(roster, worldKey, place, bpmTop, first)
        : presentation === 'sparse'
          ? castSparse(memo, roster, worldKey, place, bpmTop, first)
          : castSingle(memo, roster, worldKey, place, bpmTop, first);
  if (cast.length === 0) return null;
  const clear = place.afterSilence && place.barOfSpan < TUNE_BARS && cast.some(({ sings }) => sings === 0 || sings === 1);
  return { presentation, parts: cast, clear };
}

/** tuneCastAt on a world the caller reads (`world`), so a step that has read the store hands its read on, and with the
 *  dial off the store is not read at all. */
function castIn(world: () => ActiveWorld, measure: number): MeasureCast | null {
  // The listening switch (§1.16; spec B §1.8, B14), read on the dev server only: every span carries the tune,
  // whatever the dial, and a named presentation (not just `always`) has every span draw it, span 0 included.
  const always = isTuneAlways();
  const named = getTunePresentationOverride();
  // Off: no place is asked for, nothing is read and nothing is kept.
  if (tuneAmount === TUNE_AMOUNT_MIN && !always) return null;
  const { roster, worldKey } = world();
  if (tuneCasts === null || tuneCasts.worldKey !== worldKey || tuneCasts.amount !== tuneAmount) {
    tuneCasts = { worldKey, amount: tuneAmount, byMeasure: new Map(), byCycle: new Map(), bySpan: new Map() };
  }
  const kept = tuneCasts.byMeasure.get(measure);
  if (kept !== undefined) return kept;
  const place = tunePlaceAt(worldKey, tuneAmount, measure, named ?? always);
  const cast = place ? castOn(tuneCasts, roster, worldKey, place) : null;
  keepNewest(tuneCasts.byMeasure, measure, cast, TUNE_MEASURES_KEPT);
  return cast;
}

/**
 * The cast of the world's tune in `measure`, or null (spec B §1.5): the presentation the span is cast as, the robots
 * with a part on this measure and what each sings, and whether the others sit at the clear level. There is none while
 * the dial is 0, none where the measure has no place (tunePlaceAt: a span without the tune), and none where no part
 * has a robot that can sing, so the next measure asks again.
 *
 * A part's robot is chosen when its cycle's first measure is first asked for, and kept for the cycle while it can
 * still trigger (stillLeads), so a robot earlier in the order that comes out mid-cycle waits for the next (A19). When
 * it no longer can, the first robot that can sing has the measure being asked for and keeps the cycle in turn.
 *
 * A measure's cast is kept once read, so the trigger, the early announcement and the dip agree whatever changes
 * between their reads. What is kept is for one world key at one dial value, a few measures deep; a new key or value
 * starts again, and killAll drops it.
 *
 * The listening switch (§1.16, utils/debugParams, the dev server only) is handed in here: under `?tune=always` every
 * span carries the tune, span 0 and a dial of 0 included, and under `?lead=<n>` the roster's n-th robot is first in
 * the order.
 */
export function tuneCastAt(measure: number): MeasureCast | null {
  return castIn(activeWorld, measure);
}

/**
 * The robot singing the world's tune in `measure`, or null (§1.12, §1.13): the cast's first part (tuneCastAt) as
 * feature A's lead, its id, the bar of the tune it sings (null where it sings its own melody) and whether this is a
 * statement in the clear. On an alternating span that is feature A's lead, measure for measure. Kept as a view of the
 * cast (plan, Architecture Decisions: its cases in AudioEngine.test.ts are the proof the cast changed nothing).
 */
export function tuneLeadAt(measure: number): TuneLead | null {
  const cast = castIn(activeWorld, measure);
  if (cast === null) return null;
  const [{ robotId, sings }] = cast.parts;
  return { robotId, bar: sings === 0 || sings === 1 ? sings : null, clear: cast.clear };
}

/**
 * A step's notes (note cloud spec §1.9; plan Task 32): every registered robot's events on `at.step`, from its melody
 * for `at.measure` (entriesOnStep, melody journey §1.7), read as it will sound.
 * The one place that turns a step into notes, so the trigger (processMelodyStep) and an early announcement read the
 * same thing and cannot drift. Pure as far as the audio goes: it schedules nothing and counts no voice.
 *
 * - pitch: `paletteForMeasure(at.measure)` at the event's note index, with its octave (4 if none), moved `pitchStep`
 *   palette steps when the event has one (stepInPalette, inside the stored robot's octave range; melody journey §1.7);
 * - length: the written NoteDuration, or `sixteenths` sixteenths in seconds at the live tempo when the event has one
 *   (melody journey §1.4), or, for a rested or clipped note, its sounding length in seconds at the live tempo
 *   (floored at MIN_SOUNDING_SECONDS, never longer than written) with a short release (docs/specs/
 *   ROBOT_PERFORMANCE.md §1.3; docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2b);
 * - accent: the motif-group accent times the mark's velocity, absent when 1;
 * - the journey's level (the entry's `level`, journeyAt): on the busy side the note sounds shorter, never under the
 *   robot's floor, and an accent lifts further; on the calm side the note is quieter (journey dynamics);
 * - start: `time + MIN_LEAD` plus the Humanize roll at `at.sixteenth` (none for a Click Track entry);
 * - position: `at.sixteenth`, the roll position the velocity roll keys off (docs/specs/ONE_MUSIC_CLOCK.md §4.4).
 *
 * The measure's lead (tuneLeadAt's read, world melody §1.13) is asked once a step and handed to the registry with the
 * measure's palette: on a bar of the world's tune the lead's events are the tune's, and they resolve like any other
 * (a slot through the palette, a length in sixteenths, no accent, the lead's Humanize roll). The trigger and an early
 * announcement both ask here, and a measure's lead is kept once read, so they agree.
 *
 * A bad note index is skipped with a dev warning; an event that throws while it is read is skipped alone.
 */
export function stepNotes(at: MusicPosition, time: number, readWorld: () => ActiveWorld = activeWorld): NoteParams[] {
  if (!hasRegisteredMelodies()) return [];
  // One store read per step (melody journey §1.7): the robots' settings, the world key and the Humanize seeds. The
  // trigger hands in its own read (`readWorld`), which the measure's dip shares.
  const world = readWorld();
  const { roster, worldKey } = world;
  const robotOf = (robotId: string) => roster.find((r) => r.id === robotId);
  const bpmTop = getBand('bpm').max;
  // The measure's palette, read once a step by whichever needs it first: the lead's bar of the tune, which is sung on
  // this chord (world melody §1.13), or the notes' pitches below.
  let palette: string[] | undefined;
  const paletteOnce = () => (palette ??= paletteForMeasure(at.measure));
  const cast = castIn(() => world, at.measure);
  // Only a part that sings the tune or rests changes what the registry hands back: own is what no part gets.
  const playsTune = cast !== null && cast.parts.some(({ sings }) => sings !== 'own');
  const events = entriesForStep(robotOf, worldKey, bpmTop, at, playsTune ? { parts: cast.parts, palette: paletteOnce() } : undefined);
  if (events.length === 0) return [];
  const notes = paletteOnce();
  const position = at.sixteenth;
  const humanizeOffset = humanizeOffsetFor(position, roster);
  const out: NoteParams[] = [];
  // A sixteenth at the live tempo, in seconds: read once a step, by the first note that needs it (inside its own try).
  let sixteenth: number | undefined;
  const sixteenthSeconds = () => (sixteenth ??= Tone.Time('16n').toSeconds());

  events.forEach(({ robotId, event, isGroupAccent, clickTrack, level = 0, floor = 1 }) => {
    // Each event is isolated: one robot's bad event must not cost the rest of the step.
    try {
      const noteName = notes[event.noteIndex];
      if (!noteName) {
        devWarn(`[AudioEngine] Invalid note index ${event.noteIndex} for robot ${robotId}`);
        return;
      }
      let octave = event.octave ?? DEFAULT_NOTE_OCTAVE;
      let pitchName = noteName;
      // A neighbour (melody journey §1.4, §1.7): palette steps from the event's own note, in this measure's palette,
      // turned back at the stored robot's octave range (no range for a robot the store does not hold).
      if (event.pitchStep) {
        const stepped = stepInPalette(notes, event.noteIndex, octave, event.pitchStep, robotOf(robotId)?.octaveRange);
        pitchName = stepped.note;
        octave = stepped.octave;
      }

      const art = resolveArticulation(event);
      // A length in sixteenths (melody journey §1.4) sounds for that many sixteenths at the live tempo, in seconds.
      let duration: NoteDuration | number =
        event.sixteenths !== undefined ? sixteenthSeconds() * event.sixteenths : event.length;
      let release: number | undefined;
      if (art.length < 1) {
        const writtenSeconds = typeof duration === 'number' ? duration : Tone.Time(event.length).toSeconds();
        duration = Math.min(writtenSeconds, Math.max(MIN_SOUNDING_SECONDS, writtenSeconds * art.length));
        const ownRelease = robotOf(robotId)?.audioAttributes?.adsr?.release;
        release = typeof ownRelease === 'number' ? Math.min(CUT_RELEASE_SECONDS, ownRelease) : CUT_RELEASE_SECONDS;
      }
      // The performance follows the journey's level (journey dynamics). Busy: the note sounds shorter by the level's
      // share of the busy cut, never under the robot's floor (its attack would not climb) and on its own release, so
      // nothing but the length moves. A note already at or under the floor is left as it is.
      if (level > 0) {
        const soundingSeconds = typeof duration === 'number' ? duration : Tone.Time(duration).toSeconds();
        const floorSeconds = Math.max(MIN_SOUNDING_SECONDS, sixteenthSeconds() * floor);
        const cut = Math.max(Math.min(soundingSeconds, floorSeconds), soundingSeconds * (1 - JOURNEY_BUSY_LENGTH_CUT * level));
        if (cut < soundingSeconds) duration = cut;
      }
      // Busy: an accent's lift over an unaccented note grows by the level's share of the accent gain. Calm: every note
      // is quieter by the level's share of the calm cut. Nothing but an accent is louder than home.
      const accent = (isGroupAccent ? GROUP_ACCENT_MULTIPLIER : 1) * art.velocity;
      const lifted = level > 0 ? 1 + (accent - 1) * (1 + JOURNEY_BUSY_ACCENT_GAIN * level) : accent;
      const accentMultiplier = level < 0 ? lifted * (1 + JOURNEY_CALM_VELOCITY_CUT * level) : lifted;

      out.push({
        robotId,
        note: `${pitchName}${octave}`,
        duration,
        time: time + MIN_LEAD + (clickTrack ? 0 : humanizeOffset(robotId)),
        accentMultiplier: accentMultiplier === 1 ? undefined : accentMultiplier,
        position,
        ...(release !== undefined ? { release } : {}),
      });
    } catch (err) {
      devWarn(`[AudioEngine] Failed to read the note for robot ${robotId}`, err);
    }
  });
  return out;
}

export const AudioEngine = {
  async start(): Promise<void> {
    if (initialized) return;

    await Tone.start();
    await loadInstruments();

    // Reverb generates its impulse response asynchronously — wait before transport starts
    await waitForGlobalReverbReady();

    const transport = Tone.getTransport();
    _transport = transport;
    // The store's tempo, read with the seeded state below; the transport takes it before it starts.
    let storeBpm: number | undefined;

    // Prime the LFO Bank from the current seeded state and link every global target with its
    // stored link (docs/specs/LFO_BANK.md) — this is the one point guaranteed to run after
    // Tone.start() has succeeded (a running AudioContext; nothing here needs a started transport, see
    // docs/tasks/ONE_MUSIC_CLOCK.md Task 1), so it's the only safe place to construct the
    // underlying Tone.LFO lane nodes. AS-sync's regenerateLfoBankFromSeed/
    // regenerateGlobalLfoLinksFromSeed (audioStore.ts) are deliberately data-only for exactly this
    // reason — they run before any user gesture.
    // The store by dynamic import, deliberately: audioStore.ts's GLOBAL_SETTER reads AudioEngine.setGlobal*
    // eagerly at its own module scope (see this function's own earlier verified-by-trying note), so a
    // static top-level import of it here would be premature. lfoEngine.ts and this module import each
    // other at the top; that cycle is safe because each only calls into the other inside functions.
    try {
      const { useAudioStore, applyGlobalAudioToEngine } = await import('../stores/audioStore');
      const { globalAudio, lfoBank, globalLfoLinks, bpm } = useAudioStore.getState();
      storeBpm = bpm;
      // buildGlobalFxChain() (above) just constructed every FX node from its
      // own hardcoded literal defaults — not whatever's already seeded in
      // globalAudio. regenerateGlobalAudioFromSeed's own push (AS-sync,
      // module load) ran long before these nodes existed, so it landed as a
      // no-op; re-apply the current state now that real nodes exist. Must
      // run before the link loop below: linkTarget's swing math reads each
      // target's CURRENT value, so EQ/filter values need to be correct first.
      applyGlobalAudioToEngine(globalAudio, bpm);
      // The engine is Hz-only: a synced lane is primed at its note's Hz at the current tempo, with
      // `sync` stripped (docs/specs/FREE_SYNC_TOGGLE.md §1.3).
      lfoEngine.primeLfoBank(resolveLfoBankForEngine(lfoBank, bpm));
      for (const target of GLOBAL_LFO_TARGET_IDS) {
        lfoEngine.linkTarget(target, globalLfoLinks[target]);
      }
    } catch (err) {
      devWarn('[AudioEngine] priming the LFO bank failed', err);
    }
    // The rooms are built unfed, and no feeder flip has reached them yet (roomsTold): tell each where its set stands now,
    // robots reserved and primed at spawn included. Only now, after the push above, so a fed room's branch is built at
    // the seeded values, or not at all at a seeded Return of 0 (docs/specs/DARK_EFFECTS_LEAVE_THE_GRAPH.md §1.6). Outside
    // the try: a failed push still leaves the rooms told.
    roomsTold = true;
    for (const key of ROOM_KEYS) setRoomFed(key, roomFeeders[key].size > 0);

    // Robot half of the same priming: a robot that spawned before AudioEngine was initialized
    // already had its composite voice reserved by the post-load reservation pass in
    // loadInstruments() above, but nothing linked its seeded lane links into the bank until now.
    // Runs after the bank priming above for the same reason that block's own comment gives:
    // linkTarget's swing math reads live state. Dynamic import: robotLfoLinks.ts is a system
    // (src/systems), and the engine imports nothing from there at the top.
    try {
      const { primeRosterLinks } = await import('../systems/robotLfoLinks');
      primeRosterLinks(getActiveLocaleRobots());
    } catch (err) {
      devWarn('[AudioEngine] priming robot LFO links failed', err);
    }

    // Register, set the tempo, then start (docs/specs/ONE_MUSIC_CLOCK.md §4.5): both 16n ticks start on the grid at
    // tick 0, so the first firing is measure 0, step 1, at the world's tempo from the first sixteenth. setBPM cannot
    // set it here (it waits for `initialized`), so the tempo is written directly.
    initBeatClock(transport);
    startMelodyPlayback();
    if (storeBpm !== undefined) {
      try {
        transport.bpm.value = storeBpm;
      } catch (err) {
        devWarn('[AudioEngine] setting the tempo before start failed', err);
      }
    }
    // Always start audio transport at 0 so music begins at measure 0 regardless
    // of the world time. Do NOT realign transport.position with store.
    if (transport.state !== 'started') {
      transport.start();
    }

    initialized = true;
  },

  /**
   * Schedule a note using NoteParams. If `adsr` are not provided
   * the robot's current `audioAttributes` are looked up in the store and
   * applied at scheduling time.
   */
  scheduleNote(params: NoteParams): void {
    const { robotId, note, duration, time } = params;
    let effectiveVelocity = params.velocity;

    // The active locale's robots, looked up once per note: the velocity roll reads this robot's
    // compositionSeed and Dynamics.
    let localeRobots: Robot[] = [];
    try {
      localeRobots = getActiveLocaleRobots();
    } catch (err) {
      devWarn('[AudioEngine] scheduleNote.getActiveLocaleRobots failed', err);
    }
    const robotFromStore = localeRobots.find((r) => r.id === robotId);

    if (robotId && effectiveVelocity === undefined) {
      // No masterVolume lookup needed here anymore — overall robot loudness is the live bus gain's
      // job (reserveVoice's masterVolume parameter, updateRobotMasterVolume), not per-note velocity.
      effectiveVelocity = computeNoteVelocitySeeded(robotId, params.position, robotFromStore);
    }

    if (params.accentMultiplier !== undefined && effectiveVelocity !== undefined) {
      effectiveVelocity = Math.min(1, effectiveVelocity * params.accentMultiplier);
    }

    // Mute and Solo are enforced in triggerWithCap; Highlight is a bus-gain dip (setHighlightedRobots), never a velocity
    // change (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2).
    triggerWithCap({ robotId, note, duration, time, velocity: effectiveVelocity, release: params.release });
  },

  /**
   * Reserve a composite voice for a robot from a LayeredWave descriptor.
   * Creates per-robot bus nodes (panner → gain → filter → compressor).
   * Returns true if reserved, false if creation failed.
   *
   * @param robotId - Robot ID
   * @param descriptor - LayeredWave descriptor from the robot's audioAttributes. Any layer with
   *   `gain === 0` (Roadmap Phase 9 — Coaxial/Harmonic muted, not deleted; no separate `active`
   *   flag) is excluded from the composite voice actually built: no synth node is created for it,
   *   though its full config stays in `Robot` state untouched. A layer with no `gain` field at
   *   all is treated as audible, for backward compatibility with fixtures/callers that predate
   *   a real value.
   * @param adsr - The robot's one shared ADSR envelope (Roadmap Phase 9), applied identically to
   *   every included layer's synth at construction — the same "one shared value applied across
   *   every layer" role `phase`/`detune`/`pulseWidth` play below.
   * @param phase - Optional oscillator phase (degrees) applied across all layers
   * @param detune - Optional detune (cents) applied across all layers
   * @param pulseWidth - Optional pulse width (0..1) applied across all layers
   * @param masterVolume - The robot's Volume slider position (0..1, Roadmap Phase 9's live-fader
   *   fix), defaulting to 1 when omitted. Passed through `robotBusGain` (the shared taper, then the
   *   headroom trim, docs/specs/OUTPUT_HEADROOM.md — not a raw pass-through, see volumeTaper.ts and
   *   headroom.ts) before being applied as the initial value of the robot's live per-robot bus
   *   gain. Unlike `adsr`/`phase`/`detune`, this is not baked into any note's own trigger — it's
   *   a continuously-live AudioParam on the bus every note from this robot passes through,
   *   updatable afterward via `updateRobotMasterVolume` without re-reserving.
   * @param filterFreq - The robot's seeded `audioAttributes.filterFreq` (Hz): the cutoff of the
   *   per-robot bus low-pass (`composite.output → panner → busGain → busFilter → chain entry`).
   *   The same number once drove the hand-drawn robots' body detail and greeble count; gem
   *   robots (Phase 39) give it no visual mapping. `0` opens the filter fully ("no filter", Robot.ts);
   *   omitted keeps the legacy fixed 1,200 Hz so older callers/fixtures sound as before.
   * @param articulation - The robot's optional `portamento` (seconds of glide per layer synth), `filterQ`
   *   and `filterType` (the bus filter's resonance and shape). Every field absent resolves to the sound
   *   this engine always had: no glide, Q 1, lowpass. docs/specs/ROBOT_ARTICULATION.md §1.3.
   *
   * Refused (false, nothing built) for a robot standing by — every reservation site (spawn, a cold power-on, the
   * post-load pass, an edit's rebuild) goes through here, so none can hand it a voice; admission rebuilds it
   * (`setSoundingRobots`). docs/specs/LIGHT_TIER_STANDING_COST.md H2.
   */
  reserveVoice(
    robotId: string,
    descriptor: OscillatorLayer[] | { base?: WaveformType; layers?: OscillatorLayer[] },
    adsr: ADSREnvelope,
    phase?: number,
    detune?: number,
    pulseWidth?: number,
    masterVolume?: number,
    filterFreq?: number,
    articulation?: { portamento?: number; filterQ?: number; filterType?: RobotFilterType },
  ): boolean {
    if (standingBy.refuseReservation(robotId)) return false;
    try {
      const { audible: audibleDescriptor, indices } = filterAudibleLayers(descriptor);
      const composite = AudioEngine.createCompositeVoice(audibleDescriptor, adsr, articulation?.portamento, indices);

      const PannerCtor = getToneCtor<Tone.Panner>('Panner');
      const GainCtorLocal = getToneCtor<Tone.Gain>('Gain');

      const volume = masterVolume ?? 1;
      const initialBusGain = busGainTarget(robotId, volume);
      const busCutoff = resolveBusFilterCutoff(filterFreq);
      const panner = PannerCtor ? new PannerCtor({ pan: 0 }) : makeStubPanner() as unknown as Tone.Panner;
      const busGain = GainCtorLocal ? new GainCtorLocal(initialBusGain) : makeStubGain(initialBusGain) as unknown as Tone.Gain;
      // The sends start at 0 (dry); every reservation site primes them from the store afterwards.
      const sends = buildSendGains(GainCtorLocal);
      // The raw context's biquad where it can make one (backlog 67 G2a), else a Tone.Filter, else the stub.
      const busFilter: BusFilter = buildBusFilter(
        { rawContext: rawContextForBusFilter(), FilterCtor: getToneCtor<Tone.Filter>('Filter') as BusFilterContext['FilterCtor'] },
        {
          frequency: busCutoff,
          Q: resolveBusFilterQ(articulation?.filterQ),
          type: resolveBusFilterType(articulation?.filterType),
        },
      ) ?? (makeStubFilter() as unknown as Tone.Filter);

      // Connect graph: composite.output -> panner -> busGain -> busFilter -> master compressor/destination
      try { composite.output.connect(panner); } catch (e) { devWarn('[AudioEngine] composite.output.connect failed', e); }
      try { (panner as unknown as { connect?: (target?: unknown) => unknown }).connect?.(busGain); } catch (e) { devWarn('[AudioEngine] panner.connect failed', e); }
      try { (busGain as unknown as { connect?: (target?: unknown) => unknown }).connect?.(busFilter); } catch (e) { devWarn('[AudioEngine] busGain.connect failed', e); }
      try {
        const chainEntry = getGlobalChainEntry();
        if (chainEntry) {
          connectBusFilterTo(busFilter, chainEntry);
        } else if (isNativeBusFilter(busFilter)) {
          Tone.connect(busFilter as never, Tone.getDestination());
        } else {
          (busFilter as unknown as { toDestination?: () => unknown }).toDestination?.();
        }
      } catch (e) {
        devWarn('[AudioEngine] busFilter connection failed', e);
      }
      // Wet path: busFilter (post-Volume, post-bus-filter) -> send -> room, one send per ROBOT_SENDS row. The dry link
      // above is untouched, so at send 0 the only way into a room is through these gains. A room that does not exist
      // (headless, or before the FX chain is built) simply gets no connection.
      try {
        for (const { engineKey } of ROBOT_SENDS) {
          connectBusFilterTo(busFilter, sends[engineKey]);
          const target = sendTargetOf(engineKey);
          if (target) sends[engineKey].connect(target);
        }
      } catch (e) {
        devWarn('[AudioEngine] send connection failed', e);
      }

      storeVoice(robotId, { composite, panner, busGain, masterVolume: volume, busFilter, sends });
      continueStationFade(robotId, busGain);
      // Apply optional top-level detune/phase/pulseWidth across composite layers when provided
      try {
        if (typeof detune === 'number' || typeof phase === 'number' || typeof pulseWidth === 'number') {
          // Over audibleDescriptor (what createCompositeVoice actually built), each entry placed at its layer's robot
          // index, with holes for the muted ones, as `set` routes patch i to robot layer i.
          const effectiveLayers = Array.isArray(audibleDescriptor)
            ? audibleDescriptor
            : (audibleDescriptor.layers && audibleDescriptor.layers.length > 0 ? audibleDescriptor.layers : [{ type: audibleDescriptor.base ?? 'sine', gain: 1, detune: 0, phase: 0 } as OscillatorLayer]);
          const layersParam: Partial<OscillatorLayer>[] = [];
          effectiveLayers.forEach((l, k) => {
            layersParam[indices[k] ?? k] = {
              type: l.type,
              detune: typeof detune === 'number' ? (l.detune ?? 0) + detune : undefined,
              phase: typeof phase === 'number' ? phase : undefined,
              pulseWidth: typeof pulseWidth === 'number' ? pulseWidth : l.pulseWidth,
            };
          });
          composite.set({ layers: layersParam });
        }
      } catch (e) {
        devWarn('[AudioEngine] Failed to apply composite phase/detune/width at reservation time', e);
      }
      return true;
    } catch (err) {
      // With no WebAudio under Tone (jsdom, Node) the failure is certain and expected, not news: every robot a test
      // spawns against the real engine landed here, 652 warnings in a full run on 2026-11-10.
      if (toneHasWebAudio()) devWarn('[AudioEngine] Failed to create composite voice:', err);
      // Fall back to a minimal, test-friendly composite stub so callers can reserve and trigger safely
      const stubComposite = {
        output: ({ connect: () => { } } as MinimalToneNode) as unknown as Tone.Gain,
        triggerAttackRelease: (_note: string, _dur: NoteDuration | string, _time?: number, _vel?: number) => { },
        set: (_params: unknown) => ({ unrouted: [] }),
        setShared: (_params: unknown) => { },
        layerAt: (_index: number) => undefined,
        dispose: () => { },
      } as unknown as CompositeVoice;
      const panner = makeStubPanner() as unknown as Tone.Panner;
      const volume = masterVolume ?? 1;
      const busGain = makeStubGain(busGainTarget(robotId, volume)) as unknown as Tone.Gain;
      const busFilter = makeStubFilter() as unknown as Tone.Filter;
      storeVoice(robotId, {
        composite: stubComposite, panner, busGain, masterVolume: volume, busFilter, sends: buildSendGains(undefined),
      });
      return false;
    }
  },

  /** Release a robot's composite voice and clean up its bus nodes. */
  releaseVoice(robotId: string): void {
    const comp = compositeVoices.get(robotId);
    if (!comp) return;
    disposeVoiceNodes(comp);
    compositeVoices.delete(robotId);
    unfeedRooms(robotId);
    robotNoteIndex.delete(robotId);
    standingBy.forgetNoteEnd(robotId);
    lastPanByRobot.delete(robotId);
    manualPanByRobot.delete(robotId);
    useRobotPanReadoutStore.getState().clearPan(robotId);
  },

  /** Return the composite voice reserved for a robot, or null if none. */
  getVoiceForRobot(robotId?: string): CompositeVoice | null {
    if (!robotId) return null;
    return compositeVoices.get(robotId)?.composite ?? null;
  },

  /**
   * Resolve the live, connectable Tone Signal/Param for a robot-level LFO
   * modulation target (docs/tasks/archive/LFO_INTEGRATION_PLAN.md Task 9). Returns
   * null — never throws — for: an unreserved robotId, an out-of-range layer
   * index, a layer muted at build (`layerN` is robot layer N, `layerAt`; it has no synth until the
   * unmute rebuild re-primes it, docs/specs/COMPOSITE_LAYER_WRITES.md §7 Q5), and any id outside the current RobotLfoTargetId set — including
   * the removed 'volume', 'layerN.pulseWidth' (docs/specs/LFO_LOAD_FIX.md
   * assumption 9) and 'layerN.phase' (docs/specs/LFO_BANK.md Task 1 — Tone.js
   * never had a live Signal for oscillator phase in the first place) targets,
   * which can still arrive as strings from an old session or share link and
   * must decline like any unknown id.
   */
  getRobotModulationTarget(robotId: string, target: RobotLfoTargetId): ModulationTarget | null {
    try {
      const voice = AudioEngine.getVoiceForRobot(robotId);
      if (!voice) return null;

      if (target === 'bus.frequency') {
        // A native biquad's frequency is an AudioParam: a link connects into it additively, as into a Signal.
        return (compositeVoices.get(robotId)?.busFilter.frequency as unknown as ModulationTarget | undefined) ?? null;
      }

      const match = /^layer(\d+)\.(gain|detune)$/.exec(target);
      if (!match) return null;
      const layerEntry = voice.layerAt(Number(match[1]));
      if (!layerEntry) return null;
      const field = match[2];

      if (field === 'gain') {
        const gain = (layerEntry.gainNode as unknown as { gain?: unknown })?.gain;
        return (gain as ModulationTarget | undefined) ?? null;
      }
      const osc = (layerEntry.synth as unknown as { oscillator?: { detune?: unknown } })?.oscillator;
      return (osc?.detune as ModulationTarget | undefined) ?? null;
    } catch (err) {
      devWarn('[AudioEngine] getRobotModulationTarget failed', err);
      return null;
    }
  },

  /**
   * Resolve the live, connectable Tone Signal/Param for a global-chain LFO
   * modulation target. Implementation lives in
   * src/engine/audioEngine/globalFx.ts — this is a direct reference to that
   * module's export, kept on the public AudioEngine surface.
   */
  getGlobalModulationTarget,

  /**
   * Deterministic re-reservation helper used by UI/store updates.
   * Reads the robot's current `audioAttributes` from the locale store,
   * calls `releaseVoice(robotId)` then `reserveVoice(...)` with the
   * freshly-read `phase`, `detune`, and `pulseWidth` values so
   * updates from the store are applied immediately to the reserved voice.
   * Returns true when reservation succeeded.
   *
   * `given` is the store robot when the caller already has it, used ahead of the lookup in the active locale: a
   * rebuild deals its robots before their new locale is current, so the lookup would miss every one of them
   * (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R4).
   */
  reReserveVoice(robotId: string, given?: Robot): boolean {
    try {
      const robot = given ?? findActiveRobot(robotId);
      if (!robot) return false;
      const layers = (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers;
      if (!Array.isArray(layers) || layers.length === 0) return false;

      AudioEngine.releaseVoice(robotId);
      const reserved = AudioEngine.reserveVoice(
        robotId,
        layers,
        robot.audioAttributes.adsr,
        robot.audioAttributes?.phase,
        robot.audioAttributes?.detune,
        (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers?.[0]?.pulseWidth,
        robot.masterVolume,
        robot.audioAttributes?.filterFreq,
        articulationOf(robot),
      );
      // releaseVoice just cleared this robot's manual pan; hand it back from the store (Robot Pan §1.3).
      // Done here, not by the caller, so every reReserveVoice caller is covered.
      if (robot.panAuto === false) AudioEngine.updateRobotPan(robotId, robot.pan);
      // And the rebuilt voice's send gains start at 0, so hand them back too (Robot Sends §1.4).
      AudioEngine.updateRobotSends(robotId, robotSendLevels(robot));
      return reserved;
    } catch (err) {
      devWarn('[AudioEngine] reReserveVoice failed', err);
      return false;
    }
  },

  /**
   * Apply updated continuous-layer parameters to a reserved CompositeVoice
   * without rebuilding the underlying node graph. Pass the robot's whole `layers`: the composite routes entry i to
   * robot layer i and writes only the fields that differ from what it last wrote there
   * (docs/specs/COMPOSITE_LAYER_WRITES.md).
   *
   * Two-tier update rule (documented):
   * - Continuous params (gain, detune, phase, pulseWidth): use this method — instant, no gap in audio.
   * - Structural changes (type/waveform, add/delete layer): use `reReserveVoice` — may cause brief silence.
   * - A non-zero gain on a layer muted at build (no synth to land on): this method returns `true`, and the caller
   *   rebuilds (docs/specs/COMPOSITE_LAYER_WRITES.md §7 Q1). `false` otherwise, and when no voice is reserved.
   *
   * `time`: the tick's time, docs/specs/BEATCLOCK_TRANSPORT_TIME.md (a swell passes it; a UI edit does not).
   */
  updateVoiceLayerParams(robotId: string, layers: OscillatorLayer[], time?: number): boolean {
    try {
      const entry = compositeVoices.get(robotId);
      if (!entry) {
        warnNoVoice('updateVoiceLayerParams', robotId);
        return false;
      }

      try {
        // Pass the full layers array as required by the composite.set contract
        return entry.composite.set({ layers: layers as Partial<OscillatorLayer>[] }, time).unrouted.length > 0;
      } catch (err) {
        devWarn('[AudioEngine] Failed to apply layer params on composite', err);
      }
    } catch (err) {
      devWarn('[AudioEngine] updateVoiceLayerParams failed', err);
    }
    return false;
  },

  /**
   * Apply an updated shared ADSR envelope to every audible layer's live synth, without rebuilding
   * the underlying node graph (Roadmap Phase 9 — Ping Contour drawer's live edits).
   *
   * Sends only the envelope, through `composite.setShared({ adsr })`: one of the two robot-level fields; no layer
   * field is written (docs/specs/COMPOSITE_LAYER_WRITES.md §1.2). No structural change, no audio gap.
   *
   * `time`: the tick's time, docs/specs/BEATCLOCK_TRANSPORT_TIME.md (a swell passes it; a UI edit does not). It is
   * carried through; the composite ignores it, as the envelope is a setting.
   */
  updateVoiceEnvelope(robotId: string, adsr: ADSREnvelope, time?: number): void {
    try {
      const entry = compositeVoices.get(robotId);
      if (!entry?.composite.layers) {
        warnNoVoice('updateVoiceEnvelope', robotId);
        return;
      }
      try {
        entry.composite.setShared({ adsr }, time);
      } catch (err) {
        devWarn('[AudioEngine] Failed to apply envelope on composite', err);
      }
    } catch (err) {
      devWarn('[AudioEngine] updateVoiceEnvelope failed', err);
    }
  },

  /**
   * Set the glide time (seconds) on every audible layer's live synth - updateVoiceEnvelope's shape: only the
   * portamento, through `composite.setShared`, so no layer field is written, no node is rebuilt and nothing is
   * cut off (docs/specs/COMPOSITE_LAYER_WRITES.md §1.2). 0 turns the glide off. A safe no-op (devWarn) when no composite is reserved: the store holds the
   * value and every reservation path re-reads it.
   */
  updateVoicePortamento(robotId: string, seconds: number): void {
    try {
      const entry = compositeVoices.get(robotId);
      if (!entry?.composite.layers) {
        warnNoVoice('updateVoicePortamento', robotId);
        return;
      }
      try {
        entry.composite.setShared({ portamento: seconds });
      } catch (err) {
        devWarn('[AudioEngine] Failed to apply portamento on composite', err);
      }
    } catch (err) {
      devWarn('[AudioEngine] updateVoicePortamento failed', err);
    }
  },

  /**
   * Live-edit a robot's bus filter (docs/specs/ROBOT_ARTICULATION.md §1.3), any subset of cutoff `frequency`
   * (Hz), resonance `Q` and `type`. Frequency and Q glide over FILTER_RAMP_SECONDS when the live param can
   * ramp, else are assigned (headless); `type` is assigned outright. A native biquad (backlog 67 G2a) glides with
   * the Web Audio calls from Tone's now, as a Tone ramp starts. A safe no-op (devWarn, as
   * updateRobotMasterVolume) when no composite is reserved: the store already holds the values.
   */
  updateRobotBusFilter(robotId: string, patch: { frequency?: number; Q?: number; type?: RobotFilterType }): void {
    const entry = compositeVoices.get(robotId);
    if (!entry) {
      warnNoVoice('updateRobotBusFilter', robotId);
      return;
    }
    try {
      if (isNativeBusFilter(entry.busFilter)) {
        glideBusFilter(entry.busFilter, patch, FILTER_RAMP_SECONDS, Tone.now());
        return;
      }
      const filter = entry.busFilter as unknown as { frequency: RampableParam; Q: RampableParam; type: string };
      if (patch.frequency !== undefined) rampOrSet(filter.frequency, patch.frequency, FILTER_RAMP_SECONDS);
      if (patch.Q !== undefined) rampOrSet(filter.Q, patch.Q, FILTER_RAMP_SECONDS);
      if (patch.type !== undefined) filter.type = patch.type;
    } catch (err) {
      devWarn('[AudioEngine] updateRobotBusFilter failed', err);
    }
  },

  /**
   * Immediately updates a robot's live per-robot bus gain (Robot Options' RobotDisplaySection
   * Volume slider) — a continuously-live AudioParam, not a value baked into each note's own
   * trigger, so this affects anything currently sounding through the bus (an already-ringing
   * note's release tail included), not just the next note this robot happens to play. `masterVolume`
   * is the 0..1 slider position, passed through `robotBusGain` first (the shared taper, then the
   * headroom trim, docs/specs/OUTPUT_HEADROOM.md) — a linear position applied directly as gain
   * would feel almost flat across most of the fader (human loudness perception is roughly
   * logarithmic), so the actual gain follows a perceptual taper instead; see volumeTaper.ts.
   * Ramps over a short duration when the live Tone.Gain param supports it, to avoid an audible
   * click; falls back to a direct value assignment in headless/test environments
   * where it doesn't. A safe no-op (with a devWarn, matching updateVoiceLayerParams/
   * updateVoiceEnvelope's existing pattern) when no composite voice is reserved for the robot.
   * `time`: the tick's time, docs/specs/BEATCLOCK_TRANSPORT_TIME.md (a swell passes it; a UI edit does not).
   */
  updateRobotMasterVolume(robotId: string, masterVolume: number, time?: number): void {
    const entry = compositeVoices.get(robotId);
    if (!entry) {
      warnNoVoice('updateRobotMasterVolume', robotId);
      return;
    }
    try {
      entry.masterVolume = masterVolume;
      const targetGain = busGainTarget(robotId, masterVolume);
      writeBusGain(robotId, entry, targetGain, VOLUME_RAMP_SECONDS, time);
    } catch (err) {
      devWarn('[AudioEngine] updateRobotMasterVolume failed', err);
    }
  },

  /**
   * Robot Sends (docs/specs/ROBOT_SENDS.md §1.4): ramp a robot's send gains into the global Reverb and Delay
   * rooms. Either key may be omitted; a value is clamped to [SEND_MIN, SEND_MAX] and a NaN is ignored (it has
   * no sensible clamp), so one bad key never blocks the other. Ramps over SEND_RAMP_SECONDS on `rampTo` when the
   * live param supports it, else sets `.value` (headless). A safe no-op (devWarn, as updateRobotMasterVolume)
   * when no composite is reserved: the store already holds the value and every reservation site re-primes it.
   * Robot Effect Sends (docs/specs/ROBOT_EFFECT_SENDS.md §1.4): `grit`, `shimmer` and `double` ramp the effect room
   * sends the same way, and each also moves the robot in or out of its room's feeder set (roomFeeders).
   * One loop in table order whatever order the caller built `sends` in (docs/specs/ROBOT_SEND_TABLE.md §1.2).
   * `time`: the tick's time, docs/specs/BEATCLOCK_TRANSPORT_TIME.md (a swell passes it; a UI edit does not).
   */
  updateRobotSends(
    robotId: string,
    sends: Partial<Record<SendEngineKey, number>>,
    time?: number,
  ): void {
    const entry = compositeVoices.get(robotId);
    if (!entry) {
      warnNoVoice('updateRobotSends', robotId);
      return;
    }
    try {
      for (const { engineKey: key } of ROBOT_SENDS) {
        const requested = sends[key];
        if (requested === undefined || Number.isNaN(requested)) continue;
        const level = clampSend(requested);
        rampOrSet(entry.sends[key].gain as unknown as RampableParam, level, SEND_RAMP_SECONDS, time);
        // Reverb and Delay are fixed rooms with no feeder set; the three effect rooms light only while someone feeds them.
        if (isRoomSendKey(key)) setRoomFeeder(key, robotId, level > 0);
      }
    } catch (err) {
      devWarn('[AudioEngine] updateRobotSends failed', err);
    }
  },

  /**
   * Robot Pan (docs/specs/ROBOT_PAN.md §1.3). With a number (Auto off): pin the robot's panner there
   * (full −1…1, wider than the Auto field's ±0.5) and stop updateAllPanners touching it. With `null`
   * (Auto on): ramp to the position-follow pan the robot has right now, seed lastPanByRobot with it so
   * the tick's epsilon gate resumes without a second jump, publish it to the readout store, and hand the
   * robot back to the tick. Only the panner is affected — the robot itself keeps moving either way.
   * Ramps over PAN_RAMP_SECONDS on `rampTo` when the live param supports it, else sets `.value`
   * (headless). A safe no-op (devWarn, as updateRobotMasterVolume) when no composite is reserved: the
   * store already holds the value, and every reservation site re-primes a manual robot from it.
   */
  updateRobotPan(robotId: string, value: number | null): void {
    const entry = compositeVoices.get(robotId);
    if (!entry) {
      warnNoVoice('updateRobotPan', robotId);
      return;
    }
    try {
      let target: number;
      if (value === null) {
        manualPanByRobot.delete(robotId);
        target = calculatePanFromPosition(getRobotVisualX(robotId));
        lastPanByRobot.set(robotId, target);
        useRobotPanReadoutStore.getState().setPan(robotId, target);
      } else {
        manualPanByRobot.set(robotId, value);
        // A stale Auto value must not linger: getLivePan would hand it to applyPanAuto(false) as if it
        // were this robot's pan, and the tick's epsilon gate must not short-circuit its first write.
        lastPanByRobot.delete(robotId);
        target = value;
      }
      rampOrSet(entry.panner.pan as unknown as RampableParam, target, PAN_RAMP_SECONDS);
    } catch (err) {
      devWarn('[AudioEngine] updateRobotPan failed', err);
    }
  },

  /**
   * The pan the tick last wrote for a robot under Auto (−0.5…0.5): what the Pan slider shows, and what
   * Auto-off turns into the robot's own `pan`. `undefined` before the first write, while the robot is
   * manual, and after releaseVoice. A pure map read — never touches the DOM. docs/specs/ROBOT_PAN.md §1.3.
   */
  getLivePan(robotId: string): number | undefined {
    return lastPanByRobot.get(robotId);
  },

  /**
   * Create a composite voice made of multiple oscillator layers.
   * Construction itself lives in src/engine/audioEngine/compositeVoice.ts — this is a
   * direct reference to that module's export, kept on the public AudioEngine surface
   * so every existing call site (AudioEngine.createCompositeVoice(...)) still works.
   */
  createCompositeVoice,

  /**
   * Register or replace a robot's melody used by the engine's playback scheduler.
   *
   * Behavior:
   * - Replaces any previous registration for `robotId` in the internal
   *   `melodyRegistry` so subsequent scheduler ticks will use the new melody; the robot
   *   moves to the end of the registry's order.
   * - This method is safe to call from the main thread; it mutates module-scoped
   *   registry data but does not touch the Tone.Transport scheduling directly.
   * - The scheduler reads `melodyRegistry` on the transport tick; callers should
   *   expect the new melody to take effect on the next scheduled tick after
   *   registration.
   * - When the robot's own `clickTrackActive` flag (Robot.ts) is true, `melody` is ignored
   *   entirely and the fixed click-track pattern (src/engine/clickTrack.ts) is registered
   *   instead — enforced *here*, the one funnel every melody-registration call site shares
   *   (spawn, Reset Melody, Density/Motif/Note Variance edits,
   *   this file's own per-loop rhythmic/tonal variance), rather than trusting each call site to
   *   remember to check the flag itself. See docs/MELODY_SYSTEM.md's Click Track note.
   *
   * @param robotId - Unique robot identifier
   * @param melody - Array of `MelodyEvent` describing start steps and notes; superseded by
   *   the click-track pattern while this robot's `clickTrackActive` is true.
   * @param given - The store robot when the caller already has it, read ahead of the lookup in the
   *   active locale for the click-track flag and the motif accent: a rebuild registers its robots'
   *   melodies before their new locale is current, where the lookup finds none
   *   (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R5).
   */
  registerRobotMelody(robotId: string, melody: MelodyEvent[], given?: Robot): void {
    registerMelody(robotId, melody, given ?? findActiveRobot(robotId));
  },

  unregisterRobotMelody(robotId: string): void {
    robotNoteIndex.delete(robotId);
    unregisterMelody(robotId);
  },

  /**
   * Test helper: return the currently registered melody events for a robot, grouped by step in the order the steps
   * first appear in its melody. A read-only snapshot of the internal registry for tests.
   */
  getRegisteredMelody(robotId: string): MelodyEvent[] {
    return registeredEvents(robotId);
  },

  /**
   * Process a single melody step: invokes `AudioEngine.scheduleNote` for every registered
   * event whose `startStep` equals `currentStep`, with the motif-group accent applied.
   *
   * This IS the live per-step loop — startMelodyPlayback's 16n transport tick calls it
   * directly. It used to be a test-only mirror of a second copy inside the tick, and the two
   * drifted (the live copy dropped `isGroupAccent`, so the accent never played in the app).
   * Tests drive it directly because it's synchronous and transport-free.
   *
   * @param at - where the tick sits in the music: `at.step` (1..16) picks the events, `at.measure` the palette, and
   *   `at.sixteenth` is the roll position for velocity and Humanize (docs/specs/ONE_MUSIC_CLOCK.md §4.4)
   * @param time - absolute AudioContext time passed through from transport
   */
  processMelodyStep(at: MusicPosition, time: number): void {
    // One read of the store for the step, by whichever asks first: the measure's dip, or the notes.
    let world: ActiveWorld | undefined;
    const worldOnce = () => (world ??= activeWorld());
    // The loudness floor (backlog 96, §1.7): every robot's lift from this step's read, taken before the measure's dip
    // and written after it, where the dip's own ramp has not already carried it: one write a bus a step.
    const movedLifts = takeFloorLifts(worldOnce);
    // The world tune's dip (world melody §1.14): taken once a measure, before the measure's first notes, and ramped
    // from this tick's time where it moves a bus.
    const dipped = takeTuneDip(at.measure, worldOnce, time);
    writeFloorLifts(movedLifts, dipped, time);
    // Resolve, then schedule each (note cloud plan Task 32): stepNotes is the one place a step becomes notes.
    for (const params of stepNotes(at, time, worldOnce)) {
      // Each note is isolated: an exception from one robot's scheduleNote must not drop the rest of the step.
      try {
        AudioEngine.scheduleNote(params);
      } catch (err) {
        devWarn(`[AudioEngine] Failed to schedule note for robot ${params.robotId}`, err);
      }
    }
  },



  getPolyphonyStats(): { voices: number; maxVoices: number } {
    return {
      voices: activeVoices,
      maxVoices: polyphonyCap,
    };
  },

  /**
   * Audio Load Budget: the robots allowed to sound. Standing-by robots are refused in triggerWithCap (no
   * trigger, no polyphony slot). `null` lifts the restriction; an empty list silences everyone. Copies the
   * ids, so later mutation of the caller's array changes nothing. Survives killAll() (a replaced paused world).
   *
   * A robot the budget released (`setStandingByRobots`) is rebuilt here when it enters the set, and every one of them
   * on `null`, which also stands nobody by; a robot in the set is never standing by, whichever of the two calls came
   * first. Returns the robots this call rebuilt, for the caller to prime their links
   * (docs/specs/LIGHT_TIER_STANDING_COST.md H2).
   */
  setSoundingRobots(ids: Iterable<string> | null): string[] {
    soundingRobots = ids === null ? null : new Set(ids);
    return standingBy.admit(soundingRobots);
  },

  /**
   * Light tier standing cost H2 (docs/specs/LIGHT_TIER_STANDING_COST.md): the eligible robots outside the sounding set,
   * and the muted robots at every tier (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G1). Each gives up its voice and
   * its LFO links once its last note has rung out, and `reserveVoice` refuses it while it stands by. One that stops
   * standing by without being admitted (a solo) keeps a voice it still has and stays released if it had none, until
   * `setSoundingRobots` admits it. A solo never stands a robot by, so at Full only the muted robots are released.
   * Copies the ids; re-sending the same set does nothing.
   */
  setStandingByRobots(ids: Iterable<string>): void {
    standingBy.setStandingBy(ids);
  },

  /**
   * The live Highlight set (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2–§1.3): the highlighted robots that are sounding,
   * pushed by audioBudgetSystem before the sounding set. While it is non-empty every other bus sits at its Volume times
   * `HIGHLIGHT_DIP_GAIN`; each reserved voice ramps to its new target over `HIGHLIGHT_RAMP_SECONDS`, and a voice built
   * later starts there (`busGainTarget`). Copies the ids; the same set again writes nothing; the empty set releases the
   * dip. Survives killAll(), like the polyphony cap.
   */
  setHighlightedRobots(ids: Iterable<string>): void {
    const next = new Set(ids);
    if (next.size === highlightedLive.size && [...next].every((id) => highlightedLive.has(id))) return;
    highlightedLive = next;
    for (const [robotId, entry] of compositeVoices) {
      try {
        const target = busGainTarget(robotId, entry.masterVolume);
        writeBusGain(robotId, entry, target, HIGHLIGHT_RAMP_SECONDS);
      } catch (err) {
        devWarn('[AudioEngine] setHighlightedRobots failed', err);
      }
    }
  },

  /**
   * A homebound robot's station fade (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5): its bus ramps to silence from
   * `time` over `seconds`, and `busGainTarget` keeps it at 0 once the fade has run its course, so a later Volume or
   * Highlight write, or a voice rebuilt in the station, stays silent. A robot with no voice is recorded only.
   */
  scheduleStationFade(robotId: string, time: number, seconds: number): void {
    stationFades.set(robotId, { start: time, end: time + seconds });
    const entry = compositeVoices.get(robotId);
    if (!entry) return;
    try {
      rampOver(entry.busGain.gain as unknown as RampableParam, 0, seconds, time);
    } catch (err) {
      devWarn('[AudioEngine] scheduleStationFade failed', err);
    }
  },

  /**
   * The station fade is off (§1.5): the record goes and the bus ramps back to its target over
   * `STATION_FADE_RECOVER_SECONDS`, from `time` (a Transport tick's, the fade system's Solo cancel) or else from
   * `Tone.now()`, named rather than left out: both callers run inside Transport callbacks, where an untimed ramp is
   * what Tone warns about, and `landOnActive`'s measure tick stays on "now" by decision (robotSystems.ts). A no-op with
   * no fade recorded, so every `Active` landing may call it.
   */
  cancelStationFade(robotId: string, time?: number): void {
    if (!stationFades.delete(robotId)) return;
    const entry = compositeVoices.get(robotId);
    if (!entry) return;
    try {
      const target = busGainTarget(robotId, entry.masterVolume);
      rampOver(entry.busGain.gain as unknown as RampableParam, target, STATION_FADE_RECOVER_SECONDS, time ?? Tone.now());
    } catch (err) {
      devWarn('[AudioEngine] cancelStationFade failed', err);
    }
  },

  /**
   * Whether a station fade is recorded for the robot: set by `scheduleStationFade` (voice or none), kept through
   * `'charging'` and a released voice, gone at `cancelStationFade` and `killAll`. The station fade system reads it for
   * an `'entering'` robot as "this entry's fade has started": every Active landing cancels, so no record outlives an
   * entry into the next one.
   */
  hasStationFade(robotId: string): boolean {
    return stationFades.has(robotId);
  },

  /**
   * Audio Load Budget: the simultaneous-note ceiling, clamped to [0, MAX_POLYPHONY] (NaN → MAX_POLYPHONY).
   * Applies to NEW triggers only — lowering it below the notes already sounding never forcibly releases
   * them (that could strand the voice counter); the counter drains as each release fires. Survives killAll().
   */
  setPolyphonyCap(cap: number): void {
    polyphonyCap = Number.isNaN(cap) ? MAX_POLYPHONY : Math.min(MAX_POLYPHONY, Math.max(0, Math.floor(cap)));
  },

  /**
   * Humanize: how far off the grid, in milliseconds, a note may land (docs/specs/ROBOT_PERFORMANCE.md assumption 9).
   * Clamped to [HUMANIZE_MIN_MS, HUMANIZE_MAX_MS]; NaN reads as 0 (machine-exact). Applies from the next tick.
   * Survives killAll() (a replaced paused world): the store is the source of truth and pushes it, like the polyphony
   * cap.
   */
  setHumanize(ms: number): void {
    humanizeMs = Number.isNaN(ms) ? HUMANIZE_MIN_MS : Math.min(HUMANIZE_MAX_MS, Math.max(HUMANIZE_MIN_MS, ms));
  },

  /**
   * The world tune's dial (docs/specs/WORLD_MELODY.md §1.15): the share of spans that carry the tune, in percent.
   * Clamped to [TUNE_AMOUNT_MIN, TUNE_AMOUNT_MAX]; NaN reads as 0, which is off. Applies from the next measure read
   * (tuneLeadAt), which starts its kept leads again under the new value. Survives killAll() (a replaced paused world):
   * the store is the source of truth and pushes it, like Humanize.
   */
  setTuneAmount(amount: number): void {
    tuneAmount = Number.isNaN(amount) ? TUNE_AMOUNT_MIN : Math.min(TUNE_AMOUNT_MAX, Math.max(TUNE_AMOUNT_MIN, amount));
  },

  /** Returns the current AudioContext time (seconds). Use for note scheduling offsets. */
  now(): number {
    return Tone.now();
  },

  /**
   * Seconds from now until audio scheduled at `time` leaves the speakers: `time` less the context clock (its
   * `currentTime`, not `Tone.now()`, which already runs a lookahead ahead of it), never below 0, plus the output latency
   * (`outputLatencySeconds`, as the note events count it). The station fade system stretches a robot's entry arc by it,
   * so the body is gone when the fade is heard to end, not a lookahead early (backlog 84, after Checkpoint B). With no
   * readable clock (headless), the latency alone. The clock is read here, not through `readContextSeconds`: that reads
   * a latency and treats 0 as "not reported", while a clock at 0 (a context just started) is a real reading.
   */
  secondsUntilHeard(time: number): number {
    let ahead = 0;
    try {
      const clock = (Tone.getContext().rawContext as unknown as { currentTime?: unknown }).currentTime;
      if (typeof clock === 'number' && Number.isFinite(clock)) ahead = Math.max(0, time - clock);
    } catch {
      // No context to read: the latency alone.
    }
    return ahead + outputLatencySeconds();
  },

  /**
   * Update Tone.Transport BPM. No-op if AudioEngine has not been started
   * (audio context not yet running) to avoid errors in headless environments.
   *
   * Deliberately an instant assignment, not a ramp. BPM/tempo isn't a
   * continuously-summed audio signal like Gain — it only governs when
   * future notes get scheduled, so an instant change doesn't produce a
   * click the way an instant Gain jump does; there's nothing here for a
   * ramp to protect against. Worse, a ramp actively hurts: the Audio Rig
   * Tempo slider's onChange fires continuously during a drag (Radix's
   * onValueChange, not onValueCommit), far more often than any short ramp
   * could complete — each call would cancel the previous still-in-flight
   * ramp and restart a new one (Tone.Param.rampTo's own
   * cancelAndHoldAtTime behavior), so the tempo would never actually
   * settle for the whole drag gesture. That's exactly what surfaced as a
   * real, reported bug: the beat became audibly unstable ("wishy-washy",
   * no locatable downbeat) while dragging, not just "different." Standard
   * DAW behavior — and this function's own original pre-ramp shape —
   * applies tempo changes instantly for the same reason.
   */
  setBPM(bpm: number): void {
    if (!initialized) return;
    const transport = _transport ?? Tone.getTransport();
    try {
      transport.bpm.value = bpm;
    } catch (err) { devWarn('[AudioEngine] setBPM failed', err); }
  },

  /**
   * Power is a pause (docs/specs/OFF_SCREEN.md assumption 2): suspend the AudioContext itself, so the transport, the
   * BeatClock's 16n tick (and with it the battery lifecycle), the melody and swell ticks, every LFO, every sounding
   * voice and every tail freeze together — and resume() continues them all from where they stopped, mid-note. The
   * transport is never told anything. A no-op before start(); a rejected suspend (the context already closed) is logged.
   */
  pause(): void {
    if (!initialized) return;
    try {
      const raw = Tone.getContext().rawContext as unknown as { suspend?: () => Promise<void> } | undefined;
      void raw?.suspend?.()?.catch((err: unknown) => devWarn('[AudioEngine] pause failed', err));
    } catch (err) {
      devWarn('[AudioEngine] pause failed', err);
    }
  },

  /** The other half of pause(): resume the suspended AudioContext in place. A no-op before start(); a rejected resume
   *  (a browser's autoplay policy, a context dropped during a long suspend) is logged, in dev builds only (devWarn),
   *  and nothing falls back: powerController.resume() is unconditional, so the world reads 'running' over a context
   *  that may still be suspended. Whether a long pause on iOS Safari refuses the resume is unmeasured
   *  (docs/todo/backlog.md item 42; docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R24). */
  resume(): void {
    if (!initialized) return;
    try {
      const raw = Tone.getContext().rawContext as unknown as { resume?: () => Promise<void> } | undefined;
      void raw?.resume?.()?.catch((err: unknown) => devWarn('[AudioEngine] resume failed', err));
    } catch (err) {
      devWarn('[AudioEngine] resume failed', err);
    }
  },

  /**
   * Hard stop: cancel scheduled transport events, release active voices,
   * stop transport, and reset position to 0.
   */
  killAll(): void {
    try {
      const transport = _transport ?? Tone.getTransport();
      try { transport.cancel(); } catch (err) { devWarn('[AudioEngine] transport.cancel failed', err); }

      try {
        if (transport.state === 'started') {
          try { transport.stop(); } catch { /* ignore */ }
        }
      } catch { /* ignore */ }

      try {
        try { (transport as unknown as { seconds?: number }).seconds = 0; } catch {
          try { (transport as unknown as { position?: string }).position = '0:0:0'; } catch { /* ignore */ }
        }
      } catch { /* ignore */ }

      if (scheduledTickId !== null) {
        try { transport.clear(scheduledTickId); } catch (err) { devWarn('[AudioEngine] transport.clear failed', err); }
        scheduledTickId = null;
      }

      activeVoices = 0;
      initialized = false;
      stationFades.clear();
      // The world tune's kept leads and its dip go with the world (world melody §1.13, §1.14); the dial stays.
      tuneCasts = null;
      tuneDip = null;
      // The loudness floor's lifts go with the world too (backlog 96, §1.7).
      floorLifts.clear();
      emitTuneSingers(new Set());
      // Reset beatClock so initBeatClock() re-registers its internal tick on next start.
      // transport.cancel() above cleared the old 16n tick; resetBeatClock() lets it be recreated.
      resetBeatClock();
    } catch (err) {
      devWarn('[AudioEngine] killAll failed', err);
    }
  },

  // ========================================
  // GLOBAL FX CHAIN — direct references to src/engine/audioEngine/globalFx.ts's
  // exports, kept on the public AudioEngine surface so every existing call
  // site (AudioEngine.setGlobalReverb(...), etc.) still works unchanged.
  // ========================================
  setMasterVolume,
  getMasterVolume,
  setGlobalReverb,
  setGlobalDelay,
  setGlobalFilterLPF,
  setGlobalFilterHPF,
  setGlobalEQ,
  setGlobalCompressor,
  setGlobalLimiter,
  setGlobalDistortion,
  setGlobalChebyshev,
  setGlobalBitCrusher,
  setGlobalAutoWah,
  setGlobalPhaser,
  setGlobalChorus,
  setGlobalTremolo,
  setGlobalVibrato,
  setGlobalFrequencyShifter,
  setGlobalStereoWidener,
  // The effects hold-off (docs/specs/LIGHT_TIER_STANDING_COST.md H1): audioBudgetSystem pushes the Effects Load tier here.
  setEffectsHeldOff,
  // The Reverb hold-off (the same spec, §1.6 (2)), pushed beside it.
  setReverbHeldOff,
};

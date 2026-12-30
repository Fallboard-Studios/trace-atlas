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
import { stepInPalette } from './harmonySystem';
import { chordAt, songOf, songPlace, stepSong } from './songForm';
import { partsOn, sungBarsOn } from './songSingers';
import { developmentOptionsOf } from './melodyDevelopment';
import type { Song, SongState } from '../types/song';
import { resetBeatClock, initBeatClock, positionAt, getTickSeconds, type MusicPosition } from './beatClock';
import { MIN_LEAD, MAX_POLYPHONY, FILTER_RAMP_SECONDS, PERFORMANCE_MIN, PERFORMANCE_MAX, HUMANIZE_MIN_MS, HUMANIZE_MAX_MS, MIN_SOUNDING_SECONDS, CUT_RELEASE_SECONDS, NOTE_LATENCY_MAX_SECONDS, EXIT_FADE_RECOVER_SECONDS, DEFAULT_NOTE_OCTAVE, JOURNEY_BUSY_ACCENT_GAIN, JOURNEY_BUSY_LENGTH_CUT, JOURNEY_CALM_VELOCITY_CUT } from '../constants';
import { emitRobotNote, getNotePreviewSeconds, hasRobotNoteListener } from './noteEvents';
import { readContextSeconds } from './nativeContext';
import { DEFAULT_DYNAMICS } from './melodyGenerator';
import { resolveArticulation } from './articulation';
import { worldKeyOf } from '../utils/worldKey';
import {
  clearBusLifts,
  dropGroupLevels,
  dropSeatLifts,
  dropSingerLifts,
  groupLevelOf,
  liftOf,
  singerRoomOf,
  songShareOf,
  takeFloorLifts,
  takeGroupLevels,
  takeSeatLifts,
  takeSingerLifts,
  takeSingerRoom,
  takeSongShare,
} from './audioEngine/busLifts';
import { entriesForStep, hasRegisteredMelodies, registerMelody, registeredEvents, sungBarOf, unregisterMelody, type SungBar } from './audioEngine/melodyRegistry';
import { seatsAt, type Seat } from './companySeats';
import { outOn, ownIds, partsAt, singersOutOn, songShareOn, type Part } from './sectionGroups';
import { currentSongBands, getBand } from '../data/bands/loadingContext';

import { getRef } from '../utils/refs';
import { precomputeDataX } from '../utils/getSeededVal';
import { tryGetLocaleNoiseMap } from '../utils/noiseMaps';
import { devWarn } from '../utils/helpers';
import { clampSend } from '../utils/clampSend';
import { isRobotAudible } from '../utils/robotAudibility';
import { getSongPin, isFloorOff } from '../utils/debugParams';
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
import { HIGHLIGHT_DIP_GAIN, robotBusGain } from './audioEngine/headroom';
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
// The bus lifts (the loudness floor's and the lead's, backlog 96 and roadmap 99) live in
// src/engine/audioEngine/busLifts.ts as its own module state; busGainTarget multiplies them in (liftOf).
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

// The exit fades live (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5): robotId → the audio times its bus ramp starts
// and reaches 0. Outlives a released voice; goes only through cancelExitFade and killAll.
const exitFades = new Map<string, { start: number; end: number }>();

/**
 * The share of its regular level a robot's bus has under its exit fade at the engine's now (§1.5): 1 with no fade or
 * before the ramp starts, 0 from its end, and the ramp's own straight line between, so a voice built mid-fade starts
 * where the ramp is. The clock is read only for a robot with a fade, so the per-tick Volume writes and the headless
 * stub path never touch it.
 */
function exitFadeFactor(robotId: string): number {
  const fade = exitFades.get(robotId);
  if (fade === undefined) return 1;
  const now = Tone.now();
  if (now >= fade.end) return 0;
  if (now <= fade.start) return 1;
  return (fade.end - now) / (fade.end - fade.start);
}

/**
 * A voice built while its robot's exit fade is live carries the ramp on to the same end (§1.5, after Checkpoint B):
 * from now, or from the ramp's start when that is still ahead. Built at `busGainTarget`, which already holds the fade's
 * share, so the ramp continues from where it is. A bus that can neither ramp nor take a timed point (the headless
 * stub) is left at its built level rather than cut to 0.
 */
function continueExitFade(robotId: string, busGain: Tone.Gain): void {
  const fade = exitFades.get(robotId);
  if (fade === undefined) return;
  const gain = busGain.gain as unknown as RampableParam;
  if (typeof gain.rampTo !== 'function' && typeof gain.setValueAtTime !== 'function') return;
  const from = Math.max(Tone.now(), fade.start);
  if (from >= fade.end) return;
  rampOver(gain, 0, fade.end - from, from);
}

/** A robot's bus gain target: its Volume through `robotBusGain`, dipped by `HIGHLIGHT_DIP_GAIN` while a Highlight is
 *  live and this robot is not one (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.2), and 0 once its exit fade has run
 *  its course (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5). The loudness floor's lift multiplies all of it
 *  (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4): it is part of the robot's own level. Its group level
 *  (docs/specs/HOW_BUSY.md §1.9, §1.10; groupLevelOf) reads the Volume position at BEHIND_VOLUME for a group behind,
 *  before the taper, and multiplies in a fading group's share; the stored Volume and its slider do not move. The
 *  song's share (docs/specs/THE_CATALOGUE.md §1.12, A14; songShareOf) multiplies in on every bus alike, a robot in a
 *  laid group or not: a master fade sinks them all, and the master gain stays the Volume control's. While the laid
 *  section's singer sings the tune every robot but the singer is dipped too, by `singerRoomDipDb` of the band out (the
 *  singer's room, busLifts.ts `singerRoomOf`). Every bus-gain write goes through it. */
function busGainTarget(robotId: string, masterVolume: number): number {
  const underHighlight = highlightedLive.size > 0 && !highlightedLive.has(robotId) ? HIGHLIGHT_DIP_GAIN : 1;
  const level = groupLevelOf(robotId);
  const share = level.share * songShareOf();
  return robotBusGain(masterVolume * level.volume) * share * underHighlight * singerRoomOf(robotId) * liftOf(robotId)
    * exitFadeFactor(robotId);
}

/**
 * Take the step's bus lifts (busLifts.ts), before its notes, from the step's own read of the store: the loudness floor's
 * (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.4, §1.7) for each robot with a voice and no exit fade (a robot with a fade
 * recorded is left to its fade and its lift as it was), then the lead's over its chairs (docs/specs/COMPANY_MELODY.md
 * §1.6; roadmap 99), once a measure with the measure's seats (readOn, the same the notes read), then the group levels
 * (docs/specs/HOW_BUSY.md §1.9, §1.10), each step from the same read's parts. A step with no voice or no melody
 * registered plays nothing, so it takes nothing and reads nothing (as the notes do, `stepNotes`). Under the dev
 * server's `?floor=off` (utils/debugParams, spec Q5, A15; HOW_BUSY A17) it takes no lift and drops any lead's and every
 * group level, so every robot sits at its Volume.
 *
 * Last, the song's share (docs/specs/THE_CATALOGUE.md §1.12, A14, A17), from the same read, taken under `?floor=off`
 * too: when it moves, every robot with a voice and no exit fade joins the step's moved set, in a laid group or not,
 * so each bus is still written once. Through the break after a master fade it is 0; its rise on the next song's first
 * step is a point.
 *
 * Hands back each robot whose lift, level or share moved, with whether it is written as a point (the robot's first
 * floor lift, a fade's first step, or the song's share rising); `writeBusLifts` writes them.
 */
function takeBusLifts(world: () => ActiveWorld, at: MusicPosition): ReadonlyMap<string, boolean> {
  const moved = new Map<string, boolean>();
  const floorOff = isFloorOff();
  if (floorOff) {
    for (const robotId of dropSeatLifts()) moved.set(robotId, false);
    for (const robotId of dropSingerLifts()) moved.set(robotId, false);
    for (const robotId of dropGroupLevels()) moved.set(robotId, false);
  }
  if (compositeVoices.size === 0 || !hasRegisteredMelodies()) return moved;
  let read: ActiveWorld;
  try {
    read = world();
  } catch (err) {
    devWarn('[AudioEngine] the bus lifts could not read the world', err);
    return moved;
  }
  const { roster } = read;
  const { seats, parts, share, tune } = readOn(at.measure, read);
  const unfaded = [...compositeVoices.keys()].filter((robotId) => !exitFades.has(robotId));
  const voiced = (id: string) => compositeVoices.has(id);
  if (!floorOff) {
    for (const [robotId, first] of takeFloorLifts(unfaded, roster)) moved.set(robotId, first);
    for (const robotId of takeSeatLifts(at.measure, roster, seats, voiced)) {
      if (!moved.has(robotId)) moved.set(robotId, false);
    }
    // After the leads', so every other robot is read with the lift it has.
    for (const robotId of takeSingerLifts(at.measure, roster, tune?.singer, tune?.out ?? [], voiced, tune?.added ?? [])) {
      if (!moved.has(robotId)) moved.set(robotId, false);
    }
    for (const [robotId, first] of takeGroupLevels(at, parts)) moved.set(robotId, first || (moved.get(robotId) ?? false));
  }
  // The singer's room is the band's, not a lift: it stays under `?floor=off`. When it moves, every bus it reaches is written.
  for (const robotId of takeSingerRoom(tune?.singer, unfaded, tune?.added, tune?.out)) {
    if (!moved.has(robotId)) moved.set(robotId, false);
  }
  const shareMove = takeSongShare(at, share);
  if (shareMove !== 'held') {
    // A rise is the next song's first step after a master fade's break (or a jump): a point, so its first note is at
    // its level (THE_CATALOGUE Task 27).
    const rose = shareMove === 'rose';
    for (const robotId of unfaded) moved.set(robotId, rose || (moved.get(robotId) ?? false));
  }
  return moved;
}

/**
 * Write the step's moved lifts and levels (`takeBusLifts`): a bus whose lift or level moved ramps to its new target
 * over one tick from `time`, and a robot's first floor lift or a fade's first step lands as a point at `time`, before
 * the step's note (plan Q7; HOW_BUSY Task 29). One write a bus a step (spec §1.7), whichever moved. A robot with an
 * exit fade recorded is left to its fade (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5), as `writeBusGain` leaves it.
 */
function writeBusLifts(moved: ReadonlyMap<string, boolean>, time: number): void {
  for (const [robotId, first] of moved) {
    const entry = compositeVoices.get(robotId);
    if (!entry || exitFades.has(robotId)) continue;
    try {
      const target = busGainTarget(robotId, entry.masterVolume);
      const gain = entry.busGain.gain as unknown as RampableParam;
      if (first && typeof gain.setValueAtTime === 'function') gain.setValueAtTime(target, time);
      else writeBusGain(robotId, entry, target, VOLUME_RAMP_SECONDS, time);
    } catch (err) {
      devWarn('[AudioEngine] the bus lift write failed', err);
    }
  }
}

/**
 * Write a robot's bus gain: ramp to `target` over `seconds` (`rampOrSet`, from `time` when a tick gives one). A robot
 * with an exit fade recorded is left alone (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5, §8.4): its bus is on the
 * fade's ramp, at 0 past its end, or built where the ramp is (`continueExitFade`), and nothing may raise it, so there
 * is nothing to write. Re-issuing the ramp from each write's time, as first built, kept the same line and added a ramp
 * point per swell tick for it (review F1). The Volume itself still lands in `entry.masterVolume` (the caller's), which
 * the cancel returns to. Volume and Highlight writes both come through here.
 */
function writeBusGain(robotId: string, entry: VoiceEntry, target: number, seconds: number, time?: number): void {
  if (exitFades.has(robotId)) return;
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
      if (!isRobotAudible(robotFromStore?.audioMode, anySolo, robotFromStore?.docking)) {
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
// A STEP'S NOTES
// ========================================

/** The active world as a step reads it: its robots, its key (its coordinates; the locale's id for one with none), and
 *  where it is in its setlist (the locale's song; none before the lifecycle's first tick). */
export interface ActiveWorld {
  roster: readonly Robot[];
  worldKey: string;
  song?: SongState;
}

/** One read of the store for the active world. */
function activeWorld(): ActiveWorld {
  const localeId = getActiveLocaleId();
  const locale = useLocaleStore.getState().locales?.[localeId];
  return { roster: locale?.robots ?? [], worldKey: locale?.coordinates ? worldKeyOf(locale.coordinates) : localeId, song: locale?.song };
}

/** What a measure plays by, worked out on its first read (docs/specs/COMPANY_MELODY.md §1.4, A5; docs/specs/HOW_BUSY.md
 *  §1.7): the companies' seats, each robot's part in the section the measure falls in, the song's place, the song's
 *  share of every bus at the bar's start and at its end (docs/specs/THE_CATALOGUE.md §1.12; 1 and 1 with no song), and
 *  each singer's sung bar by robot id (docs/specs/THE_SINGER.md §1.12, §1.13; none with no song or no singer laid). */
export interface MeasureRead {
  seats: ReadonlyMap<string, Seat>;
  parts: ReadonlyMap<string, Part>;
  place: number;
  share: readonly [number, number];
  sung: ReadonlyMap<string, SungBar>;
  /** The laid singer that sings the tune on the bar and the robots out on it (THE_SINGER §1.16): the bus's lift and the
   *  room the others give it. None where no laid singer sings it: a section that sings nothing, a world with no
   *  freelancer (its lead sings, and has the lead's lift), the gap. `added` is the laid singers on an added part beside
   *  it (a harmony or a counter-melody, each with a bar on the measure), which the room does not dip. */
  tune: { singer: string; out: readonly string[]; added: readonly string[] } | undefined;
}

/** The song's share with no song: every bus at its level. */
const FULL_SHARE: readonly [number, number] = [1, 1];

// The reads of the measures read most recently (roadmap 99 Task 13; HOW_BUSY Task 25): measure → its MeasureRead, as
// the measure's first read found the store. Read once a measure, so a company edit, a member docking mid-measure or a
// section the tick lays mid-measure is heard on the next bar line, and the section is laid at most once a measure. Two
// are kept, as the trigger and the early announcement read the measures either side of a bar line. killAll clears them
// with the transport's position.
const readsForMeasure = new Map<number, MeasureRead>();
const READS_KEPT = 2;

/** No section, no parts: every robot plays as written (HOW_BUSY A14). */
const NO_PARTS: ReadonlyMap<string, Part> = new Map();

/** No song: nobody sings. */
const NO_SUNG: ReadonlyMap<string, SungBar> = new Map();

/**
 * The sung bars of `measure` in the section `at` lays (docs/specs/THE_SINGER.md §1.12, §1.13): sungBarsOn on the song as
 * chordAt reads it (songOf at the world's key, under the pin and the installed theme's song bands), its place, the
 * laid section's singers, the measure's `parts` (the group in front's fullness, which develops the tune) and the roster
 * in order, each robot with its development floor (a singer sings in TUNE_OCTAVES, whatever its own range) and the
 * measure's `seats`, which find the lead that sings in a world with no singer laid (spec §1.19); each bar through
 * sungBarOf. The pin decides who the singers are, when the section is laid, and, on the listening board alone, may fix
 * the tune's position for a listen (its `develop`; docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §7.1, ruling 15). A bar is known by its events,
 * so two different bars never share a key (a chair keeps its moved bar under it) and the same bar sung again is the
 * same key.
 */
function sungOnMeasure(
  measure: number,
  at: SongState,
  place: number,
  song: Song,
  parts: ReadonlyMap<string, Part>,
  seats: ReadonlyMap<string, Seat>,
  world: ActiveWorld
): ReadonlyMap<string, SungBar> {
  if (at.section.singers.length === 0 && seats.size === 0) return NO_SUNG;
  const bpmTop = getBand('bpm').max;
  const roster = world.roster.map((robot) => ({
    id: robot.id,
    floor: developmentOptionsOf(robot, bpmTop).floor,
  }));
  const develop = getSongPin()?.develop;
  const bars = sungBarsOn({ worldKey: world.worldKey, place, song, develop }, at.section, measure, parts, roster, seats);
  if (bars.size === 0) return NO_SUNG;
  const sung = new Map<string, SungBar>();
  bars.forEach((events, robotId) => sung.set(robotId, sungBarOf(robotId, events, JSON.stringify(events))));
  return sung;
}

/**
 * The song at `measure` (docs/specs/HOW_BUSY.md §1.12): the locale's own while the measure is inside its section; one
 * ahead of the lifecycle's tick, the section that follows as stepSong lays it from there at the engine's tempo, with
 * the roster, the installed theme's song bands and the dev server's `?pin=` (docs/specs/THE_CATALOGUE.md §1.6), so the
 * engine and the tick lay the same one whichever runs first. None with no song (a world before the lifecycle's first
 * tick).
 */
export function sectionOn(measure: number, world: ActiveWorld): SongState | undefined {
  if (!world.song) return undefined;
  const env = { bpm: engineBpm(), worldKey: world.worldKey, bands: currentSongBands(), pin: getSongPin() };
  return stepSong(world.song, measure, env, world.roster);
}

/** `measure`'s read: kept from its first read, or worked out from `world` now (readsForMeasure). */
function readOn(measure: number, world: ActiveWorld): MeasureRead {
  let read = readsForMeasure.get(measure);
  if (!read) {
    const at = sectionOn(measure, world);
    const place = at ? songPlace(world.worldKey, at.songIndex) : 0;
    // The song as the chords read it: the room rule needs its tune to know a sung bar (THE_SINGER §1.15).
    const song = at ? songOf(world.worldKey, at.songIndex, getSongPin(), currentSongBands()) : undefined;
    // Every robot's part with the room rule applied: the group in front held to as written on a sung bar, no gain written.
    const parts = at && song ? partsOn({ worldKey: world.worldKey, place, song }, at.section, measure) : NO_PARTS;
    // A group behind laid on its members' own melodies has no seats (HOW_BUSY §1.8, Task 27).
    const seats = seatsAt(world.roster, at ? ownIds(at.section) : undefined);
    // The tune follows the group in front's fullness from before the hold (§1.7). A laid singer's part already does;
    // with none laid the lead that sings is of the group in front, whose part is held, so its tune reads the open one.
    const tuneParts = at && at.section.singers.length === 0 ? partsAt(at.section, measure) : parts;
    // The singers' bars are developed by the parts' fullness (THE_SINGER Task 40); with none laid, the first lead sings (Task 41).
    const sung = at && song ? sungOnMeasure(measure, at, place, song, tuneParts, seats, world) : NO_SUNG;
    // The laid singer that sings the tune and has its bar on the measure, out on it: not the main singer on a harmony,
    // which has a bar of its own and gets half the tune singer's lift (THE_SINGER §1.16, Open Question 25; `added`).
    const laid = at ? singersOutOn(at.section, measure) : [];
    const singer = laid.find((s) => s.sings === true && sung.has(s.id))?.id;
    // The others laid on an added part with a bar of their own on the measure: the room does not dip them.
    const added = laid.filter((s) => s.sings !== true && sung.has(s.id)).map((s) => s.id);
    read = {
      seats,
      parts,
      place,
      share: at ? songShareOn(at.section, measure) : FULL_SHARE,
      sung,
      tune: at && singer !== undefined ? { singer, out: outOn(at.section, measure), added } : undefined,
    };
    if (readsForMeasure.size >= READS_KEPT) readsForMeasure.delete(readsForMeasure.keys().next().value!);
    readsForMeasure.set(measure, read);
  }
  return read;
}

/** Tone's own transport tempo, read when the engine's transport has none to give (a section laid ahead needs one). */
const TONE_DEFAULT_BPM = 120;

/** The engine's own tempo: its transport's, which setBPM writes; Tone's default before there is a reading. */
function engineBpm(): number {
  try {
    const bpm = (_transport ?? Tone.getTransport())?.bpm?.value;
    if (typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0) return bpm;
  } catch {
    // No transport: the default below.
  }
  return TONE_DEFAULT_BPM;
}

/**
 * A step's notes (note cloud spec §1.9; plan Task 32): every registered robot's events on `at.step`, from its bar for
 * `at.measure` (entriesForStep: its own developed by its part, docs/specs/HOW_BUSY.md §1.7, or its lead's by seat,
 * roadmap 99; the measure's read, readOn, gives the seats, the parts and the song's place), read as it will sound.
 * The one place that turns a step into notes, so the trigger (processMelodyStep) and an early announcement read the
 * same thing and cannot drift. Pure as far as the audio goes: it schedules nothing and counts no voice.
 *
 * - pitch: the chord `at.measure` plays (chordAt on the locale's song, roadmap 97; its built notes, docs/specs/
 *   CHORD_GRAMMAR.md §1.9) at the event's note index, with its octave (4 if none), moved `pitchStep` palette steps when
 *   the event has one (stepInPalette, inside the stored robot's octave range, along the chord's chord tones only;
 *   melody journey §1.7);
 * - length: the written NoteDuration, or `sixteenths` sixteenths in seconds at the live tempo when the event has one
 *   (melody journey §1.4), or, for a rested or clipped note, its sounding length in seconds at the live tempo
 *   (floored at MIN_SOUNDING_SECONDS, never longer than written) with a short release (docs/specs/
 *   ROBOT_PERFORMANCE.md §1.3; docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md R2b);
 * - accent: the motif-group accent times the mark's velocity, absent when 1;
 * - the level of its group's fullness (the entry's `level`, levelAtFullness; 0 with no part): on the busy side the
 *   note sounds shorter, never under the robot's floor, and an accent lifts further; on the calm side the note is
 *   quieter (journey dynamics, HOW_BUSY §1.7, A13);
 * - start: `time + MIN_LEAD` plus the Humanize roll at `at.sixteenth` (none for a Click Track entry);
 * - position: `at.sixteenth`, the roll position the velocity roll keys off (docs/specs/ONE_MUSIC_CLOCK.md §4.4).
 *
 * A bad note index is skipped with a dev warning; an event that throws while it is read is skipped alone.
 */
export function stepNotes(at: MusicPosition, time: number, readWorld: () => ActiveWorld = activeWorld): NoteParams[] {
  if (!hasRegisteredMelodies()) return [];
  // One store read per step (melody journey §1.7): the robots' settings, the world key and the Humanize seeds. The
  // trigger hands in its own read (`readWorld`), which the step's floor lifts share.
  const { roster, worldKey, song } = readWorld();
  const robotOf = (robotId: string) => roster.find((r) => r.id === robotId);
  const bpmTop = getBand('bpm').max;
  // The chord of the section the measure falls in (docs/specs/SONG_FORM.md §1.10): one ahead of the lifecycle's tick is
  // read from the forecast at the engine's own tempo, so the engine and the tick agree whichever runs first, in the
  // installed theme's song bands (docs/specs/CHORD_GRAMMAR.md §1.6) and under the same `?pin=` (THE_CATALOGUE §1.6).
  // A chair's part is moved on it (roadmap 99), so it is read before the entries, along its chord tones only (`tones`, docs/specs/CHORD_GRAMMAR.md §1.9): no chair lands on a passing tone.
  const { notes, tones } = chordAt(song, at.measure, { bpm: engineBpm(), worldKey, bands: currentSongBands(), pin: getSongPin() });
  // The measure's read (HOW_BUSY Task 25): its seats, each robot's part, the song's place and the sung bars (THE_SINGER
  // Task 22), from its first read. A sung note is pitched below as every note is, on this measure's chord.
  const { seats, parts, place, sung } = readOn(at.measure, { roster, worldKey, song });
  const events = entriesForStep(robotOf, worldKey, bpmTop, at, notes, seats, parts, place, tones, sung);
  if (events.length === 0) return [];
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
      // turned back at the stored robot's octave range (no range for a robot the store does not hold), along its chord
      // tones only (`tones`; docs/specs/CHORD_GRAMMAR.md §1.9): a step never lands on a passing tone.
      if (event.pitchStep) {
        const stepped = stepInPalette(notes, event.noteIndex, octave, event.pitchStep, robotOf(robotId)?.octaveRange, tones);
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
      // The performance follows the level of the group's fullness (journey dynamics, HOW_BUSY §1.7). Busy: the note sounds shorter by the level's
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
      continueExitFade(robotId, busGain);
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
    // One read of the store for the step, by whichever asks first: the floor lifts, or the notes.
    let world: ActiveWorld | undefined;
    const worldOnce = () => (world ??= activeWorld());
    // The loudness floor (backlog 96, §1.7) and the lead's lift over its chairs (roadmap 99, once a measure): every
    // robot's lift from this step's read, before the step's notes: one write a bus a step.
    writeBusLifts(takeBusLifts(worldOnce, at), time);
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
   * A Recalled robot's exit fade (docs/specs/PLAY_UNTIL_IN_THE_STATION.md §1.5; docs/specs/ROBOTS_OUT_OF_SIGHT.md
   * §1.13 step 1): its bus ramps to silence from `time` over `seconds`, and `busGainTarget` keeps it at 0 once the fade
   * has run its course, so a later Volume or Highlight write, or a voice rebuilt before its next entrance, stays
   * silent, until a Solo or that entrance cancels it (`cancelExitFade`). A robot with no voice is recorded only.
   */
  scheduleExitFade(robotId: string, time: number, seconds: number): void {
    exitFades.set(robotId, { start: time, end: time + seconds });
    const entry = compositeVoices.get(robotId);
    if (!entry) return;
    try {
      rampOver(entry.busGain.gain as unknown as RampableParam, 0, seconds, time);
    } catch (err) {
      devWarn('[AudioEngine] scheduleExitFade failed', err);
    }
  },

  /**
   * The exit fade is off (§1.5): the record goes and the bus ramps back to its target over
   * `EXIT_FADE_RECOVER_SECONDS`, from `time` (a Transport tick's: the stage cues' Solo cancel, whatever the robot's
   * docking) or else from `Tone.now()`, named rather than left out: both callers run inside Transport callbacks, where
   * an untimed ramp is what Tone warns about, and `landOnActive`'s measure tick stays on "now" by decision
   * (robotSystems.ts). A target of 0 (the break after a master fade, or a Volume of 0) gets no ramp: the bus is at 0 or
   * on the fade's way there, and a ramp still running as the next song starts would pull the bus back down after the
   * share's rise, a point that cancels no ramp (`writeBusLifts`). A no-op with no fade recorded, so every `Active` landing may call it.
   */
  cancelExitFade(robotId: string, time?: number): void {
    if (!exitFades.delete(robotId)) return;
    const entry = compositeVoices.get(robotId);
    if (!entry) return;
    try {
      const target = busGainTarget(robotId, entry.masterVolume);
      if (target === 0) return;
      rampOver(entry.busGain.gain as unknown as RampableParam, target, EXIT_FADE_RECOVER_SECONDS, time ?? Tone.now());
    } catch (err) {
      devWarn('[AudioEngine] cancelExitFade failed', err);
    }
  },

  /**
   * Whether an exit fade is recorded for the robot: set by `scheduleExitFade` (voice or none), kept through
   * `'offstage'` and a released voice, gone at `cancelExitFade` and `killAll`. The stage cues (stageCues.ts) read it
   * as "this exit's fade has started", and as a fade for a Solo to cancel: every Active landing cancels, so no record
   * outlives an exit into the next entrance.
   */
  hasExitFade(robotId: string): boolean {
    return exitFades.has(robotId);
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

  /** Returns the current AudioContext time (seconds). Use for note scheduling offsets. */
  now(): number {
    return Tone.now();
  },

  /**
   * Seconds from now until audio scheduled at `time` leaves the speakers: `time` less the context clock (its
   * `currentTime`, not `Tone.now()`, which already runs a lookahead ahead of it), never below 0, plus the output latency
   * (`outputLatencySeconds`, as the note events count it). The stage cues (stageCues.ts) add it to the seconds they
   * hand the loop, so a robot goes home or slides out by the bar line as it is heard, not a lookahead early (backlog
   * 84, after Checkpoint B; roadmap 107). With no readable clock (headless), the latency alone. The clock is read
   * here, not through `readContextSeconds`: that reads a latency and treats 0 as "not reported", while a clock at 0 (a
   * context just started) is a real reading.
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
      exitFades.clear();
      // The bus lifts go with the world (backlog 96, §1.7), and the measures' reads and the lead's lifts with the
      // transport's position (roadmap 99 Tasks 13, 15; HOW_BUSY Task 25): measure numbers start again.
      clearBusLifts();
      readsForMeasure.clear();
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

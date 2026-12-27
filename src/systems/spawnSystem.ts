// ========================================
// IMPORTS
// ========================================
import alea from 'alea';
import type { NoiseFunction2D } from 'simplex-noise';
import type { Vec2 } from '../types/Vec2';
import type { AudioAttributes, JobType, Robot, RobotFilterType } from '../types/Robot';
import { DockingState } from '../types/Robot';
import {
  DEFAULT_RHYTHMIC_DENSITY,
  DEFAULT_RHYTHMIC_MOTIF_LENGTH,
  DEFAULT_NOTE_VARIANCE,
  DEFAULT_PITCH_REPEAT,
  DEFAULT_DYNAMICS,
  DEFAULT_RESTS,
  DEFAULT_ACCENTS,
} from '../engine/melodyGenerator';
import type { ToggleValue } from '../engine/melodyGenerator';
import { composeRobotMelody, melodyWorldKey } from '../engine/regenerateMelody';
import { AudioEngine } from '../engine/AudioEngine';
import type { OscillatorLayer } from '../types/layeredAudio';
import type { Company } from '../types/Company';
import {
  DEV_TUNING, MAX_ROBOTS,
  INITIAL_COMPANIES_MIN, INITIAL_COMPANIES_MAX, COMPANY_SIZE_MIN, COMPANY_SIZE_MAX, FREELANCERS_MIN, SINGERS_MAX,
  DEFAULT_JOURNEY_MAX_INTENSITY, BACK_HOSTS_ENABLED,
} from '../constants';
import { worldKeyOf } from '../utils/worldKey';
import { entranceOf, forecast, laySongAt, openingPlace, pinFaults, runEnd, type SongEnv } from '../engine/songForm';
import { outOn } from '../engine/sectionGroups';
import type { LaidGroup, LaidSection, LaidSinger, SongPin, SongState } from '../types/song';
import { getSongPin, isDebugEnabled } from '../utils/debugParams';
import { devWarn } from '../utils/helpers';
import { songListing } from './songListing';
import { recordByField, robotSendLevels, type RobotSendField } from '../data/robotSends';
import { currentSongBands, getBand } from '../data/bands/loadingContext';
import type { SongBands } from '../data/bands/bandKeys';
import { founderBands } from '../data/bands/founder';
import { singerBands } from '../data/bands/singer';
import type { RobotAspects } from '../data/bands/dealAspects';
import useLocaleStore from '../stores/localeStore';
import { primeRobotLinks, primeRosterLinks } from './robotLfoLinks';
import {
  composeExclusiveSends,
  composeSends,
  currentEnvelopeBands,
  currentMelodyBands,
  currentMotionBands,
  audibleDensityBand,
  currentPerformanceBands,
  currentSendBands,
  currentVoiceBands,
  deriveEnvelopeFields,
  deriveLfoLinks,
  deriveMelodyFields,
  deriveOctaveRange,
  derivePerformanceFields,
  derivePortamento,
  deriveSendFields,
  deriveVoiceFields,
  seedJourneyMaxIntensity,
  seedToggleValue,
} from './robotFieldDerivation';
import { getLocaleNoiseMap } from '../utils/noiseMaps';
import { getCentredSeededVal, getUniformSeededVal } from '../utils/getSeededVal';
import { quantizeToStep } from '../utils/math';
import { ACCENT_COLORS, ROBOT_IDENTITY_COLOR_NAMES } from '../constants/accentColors';
import type { RobotLfoTargetId, LfoLaneId, LfoLink } from '../types/lfo';
import { tallyLanes } from '../utils/lfoLaneDraw';
import { eligibleWorkSites, layerOf, parkOf, type WorkSite } from './workSites';
import { chooseNextSite } from './siteChoice';
import { robotCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { getRobotGem } from '../components/robot/gem/polygon';

// ========================================
// CONSTANTS
// ========================================
const WORLD_WIDTH = 1920;
const WORLD_HEIGHT = 1080;
/** Distance outside the SVG viewBox where robots spawn before swimming on-screen. */
const OFFSCREEN_OFFSET = 150;
/** The tempo a world's opener is laid out at when spawnInitialRoster's caller names none (a test; the live caller,
 *  worldTransition.ts, hands in the audio store's): 60, the tempo the sims are run at. */
const START_DEFAULT_BPM = 60;

// The robot seeding bands - the ADSR and its shaped stages, the articulation traits and their shares, the Signature
// Array gain, the master volume, the LFO depth windows, the Melody and performance fields - live in the band table
// (src/data/bands/classic.ts, docs/specs/OFF_SCREEN.md assumption 15) and are read with getBand(...) at the point of
// each draw below, never cached at module scope: the table changes per world (band-table T21).

// ========================================
// ROBOT ARTICULATION (docs/specs/ROBOT_ARTICULATION.md §1.2)
// ========================================
// Portamento, envelope curves and the bus filter's resonance and shape are minority traits: most robots keep the plain
// sound (open lowpass, no glide, linear curves) and a few stand out. Each trait's band carries its share as `lit`
// (robot.portamento, robot.shapedAttack, robot.shapedRelease, robot.accentFilterFreq in the band table), compared
// against an even [0, 1) draw, so the edge is the share (docs/specs/EVEN_SEEDED_DRAWS.md §1.4). The shares are the
// ones Robot Articulation's listen heard, when the edges were fitted to a bunched simplex draw; classic.ts records them,
// and robotFieldDerivation.test.ts and spawnSystem.evenDraws.test.ts pin them. The curves and the accent filter are
// drawn in robotFieldDerivation.ts.

/** Mirrors the Volume slider's own step, in percent-space (SEEDED_SLIDER_VALUE_QUANTIZATION). */
const VOLUME_STEP_PERCENT = 1;

/** A robot's master volume from a draw in the robot.masterVolume band: bass robots louder, treble robots quieter
 *  (register mid [1..5], neutral ~3.5), clamped, then quantized in percent-space, not against the stored fraction
 *  directly - the same "avoid a sub-percent grid" reasoning as Ping Variance Automation (globalAudioSeed.ts). */
function masterVolumeFrom(seeded: number, octaveRange: readonly [number, number]): number {
  const registerMid = (octaveRange[0] + octaveRange[1]) / 2;
  const registerBias = (4.5 - registerMid) * 0.05;
  const raw = Math.max(0.5, Math.min(0.95, seeded + registerBias));
  return quantizeToStep(raw * 100, 0, VOLUME_STEP_PERCENT) / 100;
}

/** An original's seeded master volume at `spawnCount`: drawn even in the loaded world's band, biased by its register. A
 *  company member draws none: it takes its founder's (docs/specs/COMPANY_MELODY.md §1.6, after the five-axis review).
 *  spawnRobot and the roster baseline share it, so a loading change can compare it
 *  (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6). */
function seedMasterVolume(noiseMap: NoiseFunction2D, spawnCount: number, octaveRange: readonly [number, number]): number {
  const volume = getBand('robot.masterVolume');
  return masterVolumeFrom(getUniformSeededVal(noiseMap, 'robot.masterVolume', spawnCount, volume.min, volume.max), octaveRange);
}

// Simple word lists for deterministic-looking robot names. ADJECTIVES is exported — reused by
// generateCompanyName below (Roadmap Phase 10), the same "sounds like this universe" half, paired
// with a distinct COMPANY_NOUNS list so a generated company name can never take the exact same
// word-pair form a robot name can (see docs/specs/archive/COMPANIES.md §7.3).
export const ADJECTIVES = ['Iron', 'Null', 'Silent', 'Drift', 'Azure', 'Rust', 'Neon', 'Glass', 'Solar', 'Tidal'];
export const NOUNS = ['Drifter', 'Tide', 'Warden', 'Seeker', 'Courier', 'Wisp', 'Beacon', 'Nomad', 'Rover', 'Pilot'];

function generateRobotName(noiseMap: NoiseFunction2D, offset: number): string {
  const a = ADJECTIVES[Math.floor(getUniformSeededVal(noiseMap, 'robot.name.adj', offset, 0, ADJECTIVES.length))];
  const n = NOUNS[Math.floor(getUniformSeededVal(noiseMap, 'robot.name.noun', offset, 0, NOUNS.length))];
  return `${a} ${n}`;
}

/**
 * Deterministic per-robot identity color (Roadmap Phase 14, docs/specs/
 * COLOR_SCHEME_TRAIT_THEMING.md §1.4) — UI chrome only (RobotSelectionCard/RobotDisplaySection),
 * never the SVG body's own ADSR/waveform-derived HSL fill. Same generation mechanism as
 * generateRobotName above: one even draw against ROBOT_IDENTITY_COLOR_NAMES (the 18 hue
 * keys — black/white/darkGray are deliberately excluded there, not filtered here), so every hue
 * colours an equal share of robots (docs/specs/EVEN_WORLD_DRAWS.md).
 */
function generateRobotIdentityColor(noiseMap: NoiseFunction2D, offset: number): string {
  // Clamped (matching the weighted picks' own last-option fallback, not generateRobotName's
  // unclamped one) since the failure mode of an out-of-range index here is a visibly broken
  // undefined CSS custom property, not just a missing name syllable.
  const index = Math.min(ROBOT_IDENTITY_COLOR_NAMES.length - 1, Math.floor(getUniformSeededVal(noiseMap, 'robot.identityColor', offset, 0, ROBOT_IDENTITY_COLOR_NAMES.length)));
  return ACCENT_COLORS[ROBOT_IDENTITY_COLOR_NAMES[index]];
}

/** Exclusive upper bound for Robot.gemSeed. */
const GEM_SEED_MAX = 2 ** 31;

/**
 * The robot's gem-polygon body seed (Roadmap Phase 39, docs/specs/GEM_POLYGON_ROBOTS.md §1.1) —
 * same shape as generateRobotIdentityColor above: identity, not audio, drawn once at spawn,
 * never inherited from a company founder. An even draw, so seeds rarely repeat across worlds
 * (docs/specs/EVEN_WORLD_DRAWS.md); clamped as a guard, the even draw itself stays under `max`. Exported for the loop sim
 * (lifecycleSim.ts), whose robots carry the bodies spawn gives them.
 */
export function generateGemSeed(noiseMap: NoiseFunction2D, offset: number): number {
  return Math.min(GEM_SEED_MAX - 1, Math.floor(getUniformSeededVal(noiseMap, 'robot.gem.seed', offset, 0, GEM_SEED_MAX)));
}

// Phase 37's seeded greeble set (generateGreebles, GREEBLE_COUNT_RANGE and its three count/kind/
// slot dataIds) was retired in Phase 39 Task 11 — the gem robot's seeded detail is its geometry
// (gemSeed above). The dataIds are retired, not renamed.

// Org-flavored noun list for company names (Roadmap Phase 10) — distinct from robot NOUNS above,
// deliberately, so a company and a robot can never generate the identical name.
export const COMPANY_NOUNS = ['Collective', 'Consortium', 'Guild', 'Division', 'Outfit', 'Crew', 'Cartel', 'Syndicate'];

/**
 * Deterministic, human-legible company name — same generation mechanism as generateRobotName
 * (ADJECTIVES + a word-list draw, the same even draw), but exported: unlike robot names,
 * a company's suggested name is re-shown to the user at Create time (CompanyCrudControls), so it
 * needs a reuse point robot names never did.
 */
export function generateCompanyName(noiseMap: NoiseFunction2D, offset: number): string {
  const a = ADJECTIVES[Math.floor(getUniformSeededVal(noiseMap, 'company.name.adj', offset, 0, ADJECTIVES.length))];
  const n = COMPANY_NOUNS[Math.floor(getUniformSeededVal(noiseMap, 'company.name.noun', offset, 0, COMPANY_NOUNS.length))];
  return `${a} ${n}`;
}

/** Deterministic company ID — mirrors generateRobotId's shape (own dataId, own counter namespace,
 *  no crypto.randomUUID()). Exported (like generateCompanyName/generateCompanyIdentityColor
 *  above) so generateCompanyRosterBaseline below — and Session Storage's sessionDiff.ts, which
 *  needs a company's id to match it against a live company — can call it directly. */
export function generateCompanyId(noiseMap: NoiseFunction2D, index: number): string {
  const idSeed = getUniformSeededVal(noiseMap, 'company.id', index, 0, 1);
  return `company-${index}-${idSeed.toString(36).slice(2, 10)}`;
}

/**
 * Deterministic per-company identity color (docs/specs/archive/COMPANY_SECTION_ENHANCEMENTS.md §1.2) —
 * mirrors generateRobotIdentityColor's own clamped-index-into-ROBOT_IDENTITY_COLOR_NAMES shape,
 * with its own dataId ('company.identityColor') so it draws from a distinct row of the noise map
 * rather than sharing the robot one's seeded stream. Exported (unlike generateCompanyId) only so
 * it can be unit-tested directly — still only called from spawnInitialCompanies below.
 *
 * Reverses docs/specs/archive/COMPANY_SECTION_ENHANCEMENTS.md §7 item 2's "accepted, low-risk" decision
 * to skip collision-avoidance here (Roadmap: Robot Selection Filter Panel Polish §1.4) — retries
 * on collision against `usedColors` (every color already assigned to an earlier company in the
 * same spawnInitialCompanies pass), bounded at ROBOT_IDENTITY_COLOR_NAMES.length attempts, the
 * same bound CompanyCrudControls.tsx's own pickRandomCompanyColor uses for the identical problem
 * on the manual-creation path — but seeded instead of Math.random()-driven, to stay reproducible.
 * Attempt 0 uses the exact same dataId/offset pair as before this fix ('company.identityColor',
 * offset = c), so a seed that never collides produces byte-for-byte the same color it always has;
 * only a seed that would collide now diverges, picking a different (still deterministic) color
 * instead. Each retry gets its own dataId suffix rather than an arithmetic offset shift, so a
 * retry can never accidentally land on another company's own base draw and reintroduce a
 * collision by a different path.
 */
export function generateCompanyIdentityColor(noiseMap: NoiseFunction2D, offset: number, usedColors: string[]): string {
  const used = new Set(usedColors);
  let lastColor = ACCENT_COLORS[ROBOT_IDENTITY_COLOR_NAMES[0]];
  for (let attempt = 0; attempt < ROBOT_IDENTITY_COLOR_NAMES.length; attempt++) {
    const dataId = attempt === 0 ? 'company.identityColor' : `company.identityColor.retry${attempt}`;
    const index = Math.min(ROBOT_IDENTITY_COLOR_NAMES.length - 1, Math.floor(getUniformSeededVal(noiseMap, dataId, offset, 0, ROBOT_IDENTITY_COLOR_NAMES.length)));
    lastColor = ACCENT_COLORS[ROBOT_IDENTITY_COLOR_NAMES[index]];
    if (!used.has(lastColor)) return lastColor;
  }
  // Bound exhausted (every one of the 18 colors already in use) — cannot happen at today's
  // INITIAL_COMPANIES_MAX (3), kept only as the same defensive last-resort
  // pickRandomCompanyColor's own bound uses.
  return lastColor;
}

/**
 * Deterministic, human-legible robot ID — reuses the existing locale noise-map
 * seeding mechanism (same as every other spawn-time attribute) rather than
 * crypto.randomUUID(). Uniqueness is structural, not actively checked: `spawnCount`
 * is a monotonic per-locale counter, embedded directly in the ID string, and
 * the suffix is an even draw under its own 'robot.id' dataId, so it varies from
 * world to world at every spawn count (docs/specs/EVEN_WORLD_DRAWS.md). Required so Session Storage
 * (Phase 20) can reapply Robot Options overrides by ID after the roster
 * regenerates from a reload or shared link — the same coordinates always
 * replay the same spawnCount sequence and therefore the same ID sequence.
 */
function generateRobotId(noiseMap: NoiseFunction2D, spawnCount: number): string {
  const idSeed = getUniformSeededVal(noiseMap, 'robot.id', spawnCount, 0, 1);
  return `robot-${spawnCount}-${idSeed.toString(36).slice(2, 10)}`;
}

/**
 * Deterministic melody-generation seed (Roadmap Phase 31) — own dataId ('robot.compositionSeed'),
 * an even draw (docs/specs/EVEN_SEEDED_DRAWS.md), so seeds rarely repeat across a fleet. Always fresh
 * per robot: computed unconditionally in spawnRobot, a company member's included, never inherited
 * from its founder (same treatment as id/name/melody itself).
 */
export function generateCompositionSeed(noiseMap: NoiseFunction2D, spawnCount: number): number {
  return getUniformSeededVal(noiseMap, 'robot.compositionSeed', spawnCount, 0, 1);
}

// ========================================
// MODULE STATE
// ========================================
/** Per-locale spawn counters — used as deterministic offset for noise sampling. Not stored in Zustand. */
const spawnCounters = new Map<string, number>();

function getAndIncrementSpawnCount(localeId: string): number {
  const count = spawnCounters.get(localeId) ?? 0;
  spawnCounters.set(localeId, count + 1);
  return count;
}

// ========================================
// EXPORTS
// ========================================

/**
 * A seeded spawn position just outside the visible SVG viewBox, below the bottom edge. A Docked
 * robot keeps it, and an Active one with no site free at the world's first bar; spawnInitialRoster
 * moves every other Active robot to its first site's park (placeRosterAtStart), and the work loop
 * owns every position after that (Phase 43).
 */
export function generateSpawnPosition(noiseMap: NoiseFunction2D, offset: number): Vec2 {
  return {
    x: getUniformSeededVal(noiseMap, 'spawn.pos.x', offset, 0, WORLD_WIDTH),
    y: WORLD_HEIGHT + OFFSCREEN_OFFSET + getUniformSeededVal(noiseMap, 'spawn.pos.y', offset, 0, 50),
  };
}

/**
 * A robot's seeded audio attributes: the envelope, glide, register, voice (filter, waveform, layers), phase, detune
 * and pulse width. Sound, not shape: the body's geometry comes from the gem seed (docs/ROBOT_DESIGN.md). A `singer`
 * (docs/specs/THE_SINGER.md §1.9) draws its Envelope and its register under singerBands of the loaded theme's bands,
 * at the theme's tempo band: the attack held under the cap, never the bass register. What is drawn against either
 * (the Volume bias, the low-pass seed) follows the register it lands on, as it follows any robot's.
 */
export function generateAudioAttributes(noiseMap: NoiseFunction2D, offset: number, singer = false): AudioAttributes {
  // Seeded ADSR envelope, every band from the loading context (band-table T21), through the Envelope family's one
  // derivation (revisions Task 8).
  const adsr = deriveEnvelopeFields(noiseMap, offset, singer ? singerBands(currentEnvelopeBands(), getBand('bpm')) : currentEnvelopeBands());

  // Seeded portamento — most robots don't glide; a glider slurs each note into the next — through the Motion family's
  // derivation (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7a).
  const portamento = derivePortamento(noiseMap, offset, currentMotionBands());

  // Seeded octave register — a direct [min, max] tuple, no Hz indirection, through the robot.octaveRegister pick
  // (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6).
  const octaveRegister = singer
    ? singerBands({ 'robot.octaveRegister': getBand('robot.octaveRegister') }, getBand('bpm'))['robot.octaveRegister']
    : getBand('robot.octaveRegister');
  const octaveRange = deriveOctaveRange(noiseMap, offset, octaveRegister);

  // The voice - the bus filter, the waveform and the 3-layer Signature Array - through the Voice family's one
  // derivation (revisions Task 10), handed the register just drawn for the seed rule (docs/specs/ROBOT_LOUDNESS_FLOOR.md
  // §1.6).
  const { filterFreq, filterQ, filterType, waveform, layers } = deriveVoiceFields(noiseMap, offset, currentVoiceBands(), octaveRange);

  // Phase: 0..360 degrees (used for oscillator phase)
  const phase = Math.floor(getUniformSeededVal(noiseMap, 'robot.audio.phase', offset, 0, 361));
  // Detune: default 0 cents (fine pitch adjustment)
  const detune = Math.round(getCentredSeededVal(noiseMap, 'robot.audio.detune', offset, -5, 5));
  // Pulse width: meaningful for pulse/square waves. Default ~0.5 (50% duty).
  const rawPulse = getUniformSeededVal(noiseMap, 'robot.audio.pulseWidth', offset, 0.05, 0.95);
  const pulseWidth = Math.max(0.01, Math.min(0.99, rawPulse));

  // Include `layers` as the canonical audio description. Flat fields are left for compatibility.
  return { adsr, octaveRange, filterFreq, filterQ, filterType, portamento, waveform, phase, detune, pulseWidth, layers } as AudioAttributes;
}

/** The three articulation fields of a robot, as the trailing object `AudioEngine.reserveVoice` takes — read from the
 *  robot itself (not the seed), so a re-registration after an edit sounds like the edited robot. */
function robotArticulation(robot: Robot): { portamento?: number; filterQ?: number; filterType?: RobotFilterType } {
  const { portamento, filterQ, filterType } = robot.audioAttributes;
  return { portamento, filterQ, filterType };
}

// ========================================
// LFO BANK (docs/specs/LFO_BANK.md §1.3)
// ========================================

/**
 * Generate seeded LfoLinks for all 6 RobotLfoTargetId modulation targets under the loaded world's Motion bands,
 * through the Motion family's derivation (deriveLfoLinks, robotFieldDerivation.ts, since
 * docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7a). `priorLaneCounts` is the tally of every already-spawned robot in
 * the locale (computed by spawnRobot before calling this).
 */
export function generateRobotLfoLinks(
  noiseMap: NoiseFunction2D,
  offset: number,
  priorLaneCounts: Readonly<Record<LfoLaneId, number>>,
): Record<RobotLfoTargetId, LfoLink> {
  return deriveLfoLinks(noiseMap, offset, currentMotionBands(), priorLaneCounts);
}

/**
 * A robot's five seeded sends (docs/specs/ROBOT_SENDS.md §1.2, docs/specs/ROBOT_EFFECT_SENDS.md §1.2), from the loaded
 * world's send bands (getBand, band-table T22; Classic's rows are in src/data/bands/classic.ts) at `offset` = spawn
 * count.
 * Reverb and Delay keep the three dataIds Robot Sends shipped (the old global Reverb / Delay `wet` loading rows, moved
 * to the send table by Robot Effect Sends T1 without moving a value), plus the Reverb row's own quiet roll,
 * `robot.send.reverb.quiet`, so a theme's Reverb `lit` is honoured like every other row's (Classic's lit of 1 never goes
 * quiet). All four are even draws (docs/specs/EVEN_SEEDED_DRAWS.md, T9a), so a quarter of the fleet draws no delay
 * under Classic. The Grit, Shimmer and Double sends are uniform
 * per-robot rolls, `robot.send.<room>.lit` and `robot.send.<room>`, every one read on every robot, at most one landing
 * (composeExclusiveSends). One helper serves spawnRobot and generateRobotAudioBaseline for an original, so the two
 * cannot drift; a company member takes its founder's five sends instead (Company Families B5).
 */
export function generateRobotSends(noiseMap: NoiseFunction2D, offset: number): Record<RobotSendField, number> {
  return deriveSendFields(noiseMap, offset, currentSendBands());
}

/** spawnRobot's no-noise-map path (a locale that does not exist yet): the same bands, drawn from alea as
 *  Volume's fallback is. Four draws for Reverb and Delay, since each quiet roll needs its own, then a roll and a value
 *  for each effect room send (`sendGritLit`, `sendGrit`, ...). */
function generateRobotSendsFallback(localeId: string, spawnCount: number): Record<RobotSendField, number> {
  const bands = currentSendBands();
  const reverb = bands.reverbSend;
  const delay = bands.delaySend;
  const firstTwo = composeSends(
    reverb.min + alea(`${localeId}:${spawnCount}:sendReverb`)() * (reverb.max - reverb.min),
    delay.min + alea(`${localeId}:${spawnCount}:sendDelay`)() * (delay.max - delay.min),
    alea(`${localeId}:${spawnCount}:sendReverbQuiet`)(),
    alea(`${localeId}:${spawnCount}:sendQuiet`)(),
    bands,
  );
  const draw = (name: string) => ({
    roll: alea(`${localeId}:${spawnCount}:send${name}Lit`)(),
    t: alea(`${localeId}:${spawnCount}:send${name}`)(),
  });
  return { ...firstTwo, ...composeExclusiveSends({ gritSend: draw('Grit'), shimmerSend: draw('Shimmer'), doubleSend: draw('Double') }, bands) };
}

/**
 * A robot's audio-relevant seeded fields — the shape spawnRobot's founder branch reads from a live
 * Robot object, extracted so it can be replayed for baseline comparison (Session Storage,
 * docs/specs/SESSION_STORAGE.md) without touching the store spawnRobot itself reads from.
 */
export interface RobotAudioBaseline {
  /** Always the robot's own draw — a company member gets its own name, not its founder's. */
  name: string;
  audioAttributes: AudioAttributes;
  octaveRange: [number, number];
  rhythmicDensity: number;
  rhythmicMotifLength: ToggleValue;
  noteVariance: ToggleValue;
  pitchRepeat: number;
  /** Max Intensity (docs/specs/HOW_BUSY.md §1.13): seeded, a member's from its founder like pitchRepeat. */
  journeyMaxIntensity: number;
  /** Robot Performance (docs/specs/ROBOT_PERFORMANCE.md §1.4): seeded, 0-100 integers, a member's from its founder like pitchRepeat. */
  dynamics: number;
  rests: number;
  accents: number;
  /** Mirrors spawnRobot's own lfoLinks branch (Session Storage/LFO Bank Task 18): a member's are its
   *  founder's, an original's freshly drawn (with the roster's running lane tally). */
  lfoLinks: Record<RobotLfoTargetId, LfoLink>;
  /** A member's five sends are its founder's (Company Families B5), so a section sits in one space. */
  reverbSend: number;
  delaySend: number;
  /** Robot Effect Sends (docs/specs/ROBOT_EFFECT_SENDS.md §1.1): unconditional too, at most one of the three above 0. */
  gritSend: number;
  shimmerSend: number;
  doubleSend: number;
  /** An original's own draw, biased by its register (seedMasterVolume); a member's its founder's, so a seeded company
   *  shares one Volume and its lead sits over its chairs by the lift alone (docs/specs/COMPANY_MELODY.md §1.6). What a
   *  loading change compares (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6). A listening choice, so the session diff
   *  never reads it. */
  masterVolume: number;
  /** What the deal loaded this robot under (docs/specs/OFF_SCREEN.md assumption 22), as Robot.loadedUnder; set by
   *  applyDealToBaselines on a dealt robot, absent on the rest. Not a diffed field. */
  loadedUnder?: RobotAspects;
}

/**
 * Replays spawnRobot's draws for an original robot at `spawnCount`, given the baselines already
 * computed for every earlier robot in the same roster (`priorBaselines`, in spawn order, read only
 * for the LFO lane tally) — pure, no store read/write. A company member's baseline is not this but
 * its founder's (memberBaseline, generateRobotRosterBaseline). Only the real-noiseMap path is
 * replayed; spawnRobot's own no-noiseMap `alea(...)` fallback (used only when a locale/coordinates
 * don't exist yet) has nothing meaningful to diff against, so it's not mirrored here. A seeded company's founder
 * (`founder`, founderIndices) draws its Melody fields under the founder band (docs/specs/COMPANY_MELODY.md §1.7), as
 * spawnRobot's `founder` option does. A `singer` (docs/specs/THE_SINGER.md §1.9) draws its Envelope and register under
 * singerBands, as spawnRobot's `singer` option does; generateRobotRosterBaseline hands it in for singerIndices.
 */
export function generateRobotAudioBaseline(
  noiseMap: NoiseFunction2D,
  spawnCount: number,
  priorBaselines: readonly RobotAudioBaseline[],
  founder = false,
  singer = false,
): RobotAudioBaseline {
  const name = generateRobotName(noiseMap, spawnCount);
  const sends = generateRobotSends(noiseMap, spawnCount);

  const audioAttributes = generateAudioAttributes(noiseMap, spawnCount, singer);
  const octaveRange = audioAttributes.octaveRange ?? [2, 4] as [number, number];
  const melodyBands = founder ? founderBands(currentMelodyBands()) : currentMelodyBands();
  const { rhythmicDensity, rhythmicMotifLength, noteVariance, pitchRepeat, journeyMaxIntensity } = deriveMelodyFields(noiseMap, spawnCount, melodyBands, audioAttributes.adsr.attack);
  const { dynamics, rests, accents } = derivePerformanceFields(noiseMap, spawnCount, currentPerformanceBands());
  const priorLaneCounts = tallyLanes(priorBaselines.flatMap((b) => Object.values(b.lfoLinks)));
  const lfoLinks = generateRobotLfoLinks(noiseMap, spawnCount, priorLaneCounts);

  const masterVolume = seedMasterVolume(noiseMap, spawnCount, octaveRange);

  return { name, audioAttributes, octaveRange, rhythmicDensity, rhythmicMotifLength, noteVariance, pitchRepeat, journeyMaxIntensity, dynamics, rests, accents, lfoLinks, ...sends, masterVolume };
}

/** A company member's baseline at `spawnCount` (Company Families §1.11): its founder's, every field inherited — the
 *  voice, the composition and performance settings, the LFO links and the five sends (B5), and the Volume
 *  (docs/specs/COMPANY_MELODY.md §1.6) — with its own name. spawnRobot's founder branch, replayed. */
function memberBaseline(noiseMap: NoiseFunction2D, spawnCount: number, founder: RobotAudioBaseline): RobotAudioBaseline {
  return { ...founder, name: generateRobotName(noiseMap, spawnCount) };
}

/** A seeded company's founder (Company Families B6): its lowest roster index. */
function founderOf(members: readonly number[]): number {
  return Math.min(...members);
}

/**
 * Each company member's founder, by roster index (Company Families B6, founderOf). Founders and freelancers are absent.
 * One reading of generateCompanyMembership for spawnInitialRoster and the baselines alike.
 */
export function companyFounders(membership: readonly (readonly number[])[]): Map<number, number> {
  const founders = new Map<number, number>();
  for (const members of membership) {
    const founder = founderOf(members);
    for (const member of members) if (member !== founder) founders.set(member, founder);
  }
  return founders;
}

/**
 * The roster indices of the seeded companies' founders in `membership` (generateCompanyMembership's;
 * docs/specs/COMPANY_MELODY.md §1.7; roadmap 99 plan, Architecture Decisions): founderOf each company. The one reading
 * of "a founder" that spawn (spawnInitialRoster), the roster baseline and the deal (aspectDeal.ts) share, so they
 * narrow a founder's Melody draw alike and an untouched world still diffs to no overrides. A hand-added robot is never
 * in it.
 */
export function founderIndices(membership: readonly (readonly number[])[]): ReadonlySet<number> {
  return new Set(membership.map(founderOf));
}

/**
 * The roster indices of the seeded singers (docs/specs/THE_SINGER.md §1.9; docs/tasks/THE_SINGER.md Task 30): the first
 * SINGERS_MAX robots in no company of `membership` (generateCompanyMembership's) in a roster of `rosterSize`, lowest
 * first. The one reading of "a seeded singer" that spawn, the roster baseline and the deal (aspectDeal.ts) share, as
 * founderIndices is for a founder. Fewer when the world has fewer freelancers; a hand-added robot is never in it.
 */
export function singerIndices(membership: readonly (readonly number[])[], rosterSize: number): number[] {
  const inCompany = new Set(membership.flat());
  const singers: number[] = [];
  for (let i = 0; i < rosterSize && singers.length < SINGERS_MAX; i++) if (!inCompany.has(i)) singers.push(i);
  return singers;
}

/**
 * Replays spawnInitialRoster's robots for a full `count`-robot roster in spawn order, purely from the noise map: an
 * original through generateRobotAudioBaseline (a seeded founder under the founder band), a company member
 * (generateCompanyMembership) as its founder's baseline with its own name. Used by sessionDiff.ts to compute
 * what a locale's whole roster would look like from the seed alone, to diff a live roster against.
 */
export function generateRobotRosterBaseline(noiseMap: NoiseFunction2D, count: number): RobotAudioBaseline[] {
  const membership = generateCompanyMembership(noiseMap, count);
  const founders = companyFounders(membership);
  const founderSet = founderIndices(membership);
  // The first freelancers sing (docs/specs/THE_SINGER.md §1.9): their Envelope and register draw under singerBands.
  const singerSet = new Set(singerIndices(membership, count));
  const baselines: RobotAudioBaseline[] = [];
  for (let i = 0; i < count; i++) {
    const founder = founders.get(i);
    baselines.push(
      founder === undefined
        ? generateRobotAudioBaseline(noiseMap, i, baselines, founderSet.has(i), singerSet.has(i))
        : memberBaseline(noiseMap, i, baselines[founder]),
    );
  }
  return baselines;
}

/** A spawn-generated company's seed-derived id/name/membership — the shape sessionDiff.ts's
 *  CompanyDiff needs to compare a live Company against; color is deliberately omitted (not part
 *  of CompanyDiff, see docs/specs/SESSION_STORAGE.md §4.1). */
export interface CompanyRosterBaseline {
  id: string;
  name: string;
  robotIds: string[];
}

/**
 * The seeded companies' members as roster indices (Company Families §1.11, Task 4): pure, from the noise map alone, so
 * spawn can know the membership before any robot exists. The draws ('company.count', 'company.size',
 * 'company.member', even since docs/specs/EVEN_WORLD_DRAWS.md) are spawnInitialCompanies' own from before families, in
 * the same order, over a pool of indices instead of live ids. B4's cap: a company takes at most the pool less FREELANCERS_MIN, and a company
 * that cannot then reach COMPANY_SIZE_MIN is not made (B14), nor is any after it (the pool only shrinks). A world the
 * cap does not touch keeps exactly the membership it had. Each company is listed in draw order, so its founder (the
 * lowest index, B6) is `Math.min(...members)`, not `members[0]`.
 */
export function generateCompanyMembership(noiseMap: NoiseFunction2D, rosterSize: number = MAX_ROBOTS): number[][] {
  let pool = Array.from({ length: rosterSize }, (_, i) => i);
  const companyCount = INITIAL_COMPANIES_MIN + Math.floor(
    getUniformSeededVal(noiseMap, 'company.count', 0, 0, INITIAL_COMPANIES_MAX - INITIAL_COMPANIES_MIN + 1)
  );

  const companies: number[][] = [];
  for (let c = 0; c < companyCount; c++) {
    const size = Math.min(pool.length - FREELANCERS_MIN, COMPANY_SIZE_MIN + Math.floor(
      getUniformSeededVal(noiseMap, 'company.size', c, 0, COMPANY_SIZE_MAX - COMPANY_SIZE_MIN + 1)
    ));
    if (size < COMPANY_SIZE_MIN) break;

    const members: number[] = [];
    for (let i = 0; i < size; i++) {
      const idx = Math.floor(getUniformSeededVal(noiseMap, 'company.member', c * 100 + i, 0, pool.length));
      members.push(pool[idx]);
      pool = pool.filter((_, j) => j !== idx);
    }
    companies.push(members);
  }
  return companies;
}

/**
 * The seed-derived companies for a roster of `robotIds` in spawn order: generateCompanyMembership's indices turned
 * into ids, with each company's seeded id and name — pure, no store read/write. spawnInitialCompanies makes the same
 * companies from the same membership, so a fresh world's companies always match this baseline.
 */
export function generateCompanyRosterBaseline(noiseMap: NoiseFunction2D, robotIds: readonly string[]): CompanyRosterBaseline[] {
  return generateCompanyMembership(noiseMap, robotIds.length).map((members, c) => ({
    id: generateCompanyId(noiseMap, c),
    name: generateCompanyName(noiseMap, c),
    robotIds: members.map((i) => robotIds[i]),
  }));
}

/**
 * Create and add a single robot with randomized attributes, registering its
 * melody with AudioEngine. The roster is fixed-size now (see
 * spawnInitialRoster) — this no longer enforces any max/min bounce; callers
 * decide how many robots to create and with what starting docking/battery.
 *
 * @param options.docking Starting DockingState. Default: Active — matches
 *   this function's pre-lifecycle behavior (every spawned robot was
 *   immediately visible/audible), so existing single-call-site callers and
 *   tests are unaffected unless they opt into a different starting state.
 * @param options.batteryLevel Starting battery (0-100). Default: 100.
 * @param options.founderIndex A company member's founder, by roster index (Company Families §1.11):
 *   the robot already in the store at that index. The member takes its voice, composition and
 *   performance settings, LFO links, five sends and Volume (docs/specs/COMPANY_MELODY.md §1.6), and
 *   draws the rest as an original does at its own spawn count; it carries `lineage: { founderIndex }`.
 *   Absent, or with no robot there: an original.
 * @param options.founder A seeded company's founder (founderIndices; docs/specs/COMPANY_MELODY.md §1.7): an original
 *   that draws its Melody fields under the founder band, the alea fallback too. spawnInitialRoster sets it; a lone
 *   spawn leaves it off, so a hand-added robot is never narrowed.
 * @param options.singer A seeded song's singer (docs/specs/THE_SINGER.md §1.9): an original whose Envelope and register
 *   draws read singerBands, the alea fallback's density following the attack it lands on. spawnInitialRoster sets it (singerIndices).
 */
export function spawnRobot(
  localeId: string,
  options?: { docking?: DockingState; batteryLevel?: number; founderIndex?: number; founder?: boolean; singer?: boolean },
): void {
  const docking = options?.docking ?? DockingState.Active;
  const batteryLevel = options?.batteryLevel ?? 100;

  const locale = useLocaleStore.getState().getLocaleById(localeId);
  const robots = locale?.robots ?? [];

  // Resolve locale noise map for deterministic attribute generation
  const noiseMap = locale
    ? getLocaleNoiseMap(localeId, locale.coordinates.x, locale.coordinates.y)
    : null;

  // Monotonically incrementing offset for this locale — ensures each robot is distinct
  const spawnCount = getAndIncrementSpawnCount(localeId);

  // A company member's founder, already spawned (it has the lower index, B6). Members inherit what
  // generateRobotRosterBaseline's memberBaseline replays; everything else is drawn as an original's.
  const founderIndex = options?.founderIndex;
  const founder = founderIndex === undefined ? undefined : robots[founderIndex];

  // Always the robot's own, a member's included -- same treatment as id/name/melody (see
  // generateCompositionSeed's own doc comment).
  const compositionSeed = noiseMap
    ? generateCompositionSeed(noiseMap, spawnCount)
    : alea(`${localeId}:${spawnCount}:compositionSeed`)();

  let audioAttributes: ReturnType<typeof generateAudioAttributes>;
  let octaveRange: [number, number];
  let spawnRhythmicDensity: number;
  let spawnRhythmicMotifLength: ToggleValue;
  let spawnNoteVariance: ToggleValue;
  let spawnPitchRepeat: number;
  let spawnJourneyMaxIntensity: number;
  let spawnDynamics: number;
  let spawnRests: number;
  let spawnAccents: number;
  let spawnLfoLinks: ReturnType<typeof generateRobotLfoLinks>;

  // Roster-aware lane tally (docs/specs/LFO_BANK.md §1.3): every already-spawned robot's own
  // lane picks lean this robot's fresh draw (if any) toward the least-used lanes. Computed
  // unconditionally, before the founder/original branch, since the founder branch's own fallback
  // (founder.lfoLinks ?? generate) may still need it.
  const priorLaneCounts = tallyLanes(robots.flatMap((r) => Object.values(r.lfoLinks ?? {})));

  if (founder) {
    audioAttributes = founder.audioAttributes as ReturnType<typeof generateAudioAttributes>;
    octaveRange = founder.octaveRange;
    spawnRhythmicDensity = founder.rhythmicDensity ?? DEFAULT_RHYTHMIC_DENSITY;
    spawnRhythmicMotifLength = founder.rhythmicMotifLength ?? DEFAULT_RHYTHMIC_MOTIF_LENGTH;
    spawnNoteVariance = founder.noteVariance ?? DEFAULT_NOTE_VARIANCE;
    spawnPitchRepeat = founder.pitchRepeat ?? DEFAULT_PITCH_REPEAT;
    spawnJourneyMaxIntensity = founder.journeyMaxIntensity ?? DEFAULT_JOURNEY_MAX_INTENSITY;
    spawnDynamics = founder.dynamics ?? DEFAULT_DYNAMICS;
    spawnRests = founder.rests ?? DEFAULT_RESTS;
    spawnAccents = founder.accents ?? DEFAULT_ACCENTS;
    spawnLfoLinks = founder.lfoLinks ?? generateRobotLfoLinks(noiseMap ?? ((_x: number, _y: number) => 0 as number), spawnCount, priorLaneCounts);
  } else {
    // Generate audio attributes — octaveRange is seeded directly inside generateAudioAttributes
    audioAttributes = noiseMap
      ? generateAudioAttributes(noiseMap, spawnCount, options?.singer)
      : generateAudioAttributes((_x: number, _y: number) => 0 as number, spawnCount, options?.singer);
    octaveRange = audioAttributes.octaveRange ?? [2, 4] as [number, number];
    spawnLfoLinks = noiseMap
      ? generateRobotLfoLinks(noiseMap, spawnCount, priorLaneCounts)
      : generateRobotLfoLinks((_x: number, _y: number) => 0 as number, spawnCount, priorLaneCounts);

    // The Melody fields from the loading context's bands (band-table T21) - one derivation shared with the baseline
    // and the deal pass (deriveMelodyFields, Task 27); the alea fallbacks map into the same bands. The density reads the
    // attack just drawn (the attack rail, audibleDensityBand). A seeded founder's bands are narrowed to the founder band
    // first (docs/specs/COMPANY_MELODY.md §1.7), so the rail still wins (A18).
    const melodyBands = options?.founder ? founderBands(currentMelodyBands()) : currentMelodyBands();
    if (noiseMap) {
      ({
        rhythmicDensity: spawnRhythmicDensity,
        rhythmicMotifLength: spawnRhythmicMotifLength,
        noteVariance: spawnNoteVariance,
        pitchRepeat: spawnPitchRepeat,
        journeyMaxIntensity: spawnJourneyMaxIntensity,
      } = deriveMelodyFields(noiseMap, spawnCount, melodyBands, audioAttributes.adsr.attack));
    } else {
      const density = audibleDensityBand(melodyBands['robot.rhythmicDensity'], audioAttributes.adsr.attack, melodyBands.bpm);
      spawnRhythmicDensity = Math.round(density.min + alea(`${localeId}:${spawnCount}:density`)() * (density.max - density.min));
      spawnRhythmicMotifLength = seedToggleValue(alea(`${localeId}:${spawnCount}:motifActive`)(), melodyBands['robot.rhythmicMotifLength']);
      spawnNoteVariance = seedToggleValue(alea(`${localeId}:${spawnCount}:nvActive`)(), melodyBands['robot.noteVariance']);
      const repeat = melodyBands['robot.pitchRepeat'];
      spawnPitchRepeat = Math.round(repeat.min + alea(`${localeId}:${spawnCount}:pitchRepeat`)() * (repeat.max - repeat.min));
      spawnJourneyMaxIntensity = seedJourneyMaxIntensity(
        alea(`${localeId}:${spawnCount}:journeyMaxIntensityLit`)(),
        alea(`${localeId}:${spawnCount}:journeyMaxIntensity`)(),
        melodyBands['robot.journeyMaxIntensity'],
      );
    }

    // Robot Performance (docs/specs/ROBOT_PERFORMANCE.md §1.4): the three performance sliders through the family's
    // one derivation (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7a), with the same alea no-noise-map fallback the
    // composition fields have.
    const performanceBands = currentPerformanceBands();
    if (noiseMap) {
      ({ dynamics: spawnDynamics, rests: spawnRests, accents: spawnAccents } = derivePerformanceFields(noiseMap, spawnCount, performanceBands));
    } else {
      const fallback = (key: keyof typeof performanceBands, name: string) => {
        const band = performanceBands[key];
        return Math.round(band.min + alea(`${localeId}:${spawnCount}:${name}`)() * (band.max - band.min));
      };
      spawnDynamics = fallback('robot.dynamics', 'dynamics');
      spawnRests = fallback('robot.rests', 'rests');
      spawnAccents = fallback('robot.accents', 'accents');
    }
  }

  // Seeded melody (Roadmap Phase 31) -- the same recipe and world key regenerateMelody.ts uses for
  // every later edit (composeRobotMelody: the rhythm and performance streams on the world and the
  // rhythm shape, the composition stream on the robot's seed, Company Families §1.11), so a
  // post-spawn edit reverted to its original value reproduces this exact melody, stamps included
  // (no "first-edit ratchet").
  const spawnMelody = composeRobotMelody({
    compositionSeed,
    octaveRange,
    rhythmicDensity: spawnRhythmicDensity,
    rhythmicMotifLength: spawnRhythmicMotifLength,
    noteVariance: spawnNoteVariance,
    pitchRepeat: spawnPitchRepeat,
    rests: spawnRests,
    accents: spawnAccents,
  }, melodyWorldKey(localeId));

  const position = noiseMap ? generateSpawnPosition(noiseMap, spawnCount) : generateSpawnPosition((_x: number, _y: number) => 0 as number, spawnCount);

  const robot: Robot = {
    id: noiseMap ? generateRobotId(noiseMap, spawnCount) : generateRobotId((_x: number, _y: number) => 0 as number, spawnCount),
    compositionSeed,
    name: noiseMap ? generateRobotName(noiseMap, spawnCount) : generateRobotName((_x: number, _y: number) => 0 as number, spawnCount),
    identityColor: noiseMap
      ? generateRobotIdentityColor(noiseMap, spawnCount)
      : generateRobotIdentityColor((_x: number, _y: number) => 0 as number, spawnCount),
    gemSeed: noiseMap
      ? generateGemSeed(noiseMap, spawnCount)
      : generateGemSeed((_x: number, _y: number) => 0 as number, spawnCount),
    position,
    melody: spawnMelody,
    audioAttributes,
    octaveRange,
    // audioMode is the user's Solo/Mute/Highlight alone: a Docked robot is muted by its docking
    // state (robotAudibility.ts's isDockMuted), not by this toggle, and not by withholding voice
    // reservation/melody registration below — those happen unconditionally.
    audioMode: 'none',
    rhythmicDensity: spawnRhythmicDensity,
    rhythmicMotifLength: spawnRhythmicMotifLength,
    noteVariance: spawnNoteVariance,
    pitchRepeat: spawnPitchRepeat,
    // Max Intensity (docs/specs/HOW_BUSY.md §1.13): seeded, a member's its founder's.
    journeyMaxIntensity: spawnJourneyMaxIntensity,
    dynamics: spawnDynamics,
    rests: spawnRests,
    accents: spawnAccents,
    lfoLinks: spawnLfoLinks,
    // A member's is its founder's (docs/specs/COMPANY_MELODY.md §1.6): the lead's lift reads voices, not Volume.
    masterVolume: (() => {
      if (founder) return founder.masterVolume;
      const volume = getBand('robot.masterVolume');
      return noiseMap
        ? seedMasterVolume(noiseMap, spawnCount, octaveRange)
        : masterVolumeFrom(volume.min + alea(`${localeId}:${spawnCount}:mv`)() * (volume.max - volume.min), octaveRange);
    })(),
    // Robot Pan (docs/specs/ROBOT_PAN.md §1.1): every robot starts on Auto at centre — no noise
    // draw, so a world's existing seeded values and its sound are unchanged.
    pan: 0,
    panAuto: true,
    // Robot Sends (docs/specs/ROBOT_SENDS.md §1.2) and Robot Effect Sends (docs/specs/ROBOT_EFFECT_SENDS.md §1.2): all five,
    // a member's from its founder (Company Families B5, so a section sits in one space), an original's its own draw.
    ...(founder
      ? recordByField(({ field }) => founder[field])
      : noiseMap ? generateRobotSends(noiseMap, spawnCount) : generateRobotSendsFallback(localeId, spawnCount)),
    docking,
    // The work loop's starting state: out and waiting where it spawned, or offstage (docs/specs/ROBOTS_OUT_OF_SIGHT.md
    // §1.6); placeRosterAtStart sends a roster's Active robots to their first sites.
    activity: docking === DockingState.Active ? 'waiting' : 'offstage',
    batteryLevel,
    // Members only (spec §1.11): the founder the deal derives it from. Kept when it is moved by hand (B15).
    ...(founder && founderIndex !== undefined ? { lineage: { founderIndex } } : {}),
  };

  // Add to locale store
  useLocaleStore.getState().addRobot(localeId, robot);

  // Every robot gets a reserved voice and registered melody, regardless of
  // docking state — mute is enforced by AudioEngine reading `audioMode` and
  // `docking` at trigger time (see triggerWithCap), not by withholding
  // registration. This is what lets a Solo beat the dock: the synth and
  // melody are already live, so soloing a Docked robot is enough to hear it.
  // Unregister first to guard against duplicate entries if robot id is reused.
  AudioEngine.unregisterRobotMelody(robot.id);
  // Reserve a voice for this robot (best-effort) so its timbre/adsr are isolated.
  // Waveform is applied once here on the idle slot — no mid-playback oscillator rebuilds.
  try {
    const layers = (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers;
    if (Array.isArray(layers) && layers.length > 0) {
      // No manual-pan prime here, unlike the other reservation sites: a spawned robot is always
      // `panAuto: true` (above), so there is nothing to hand the engine (docs/specs/ROBOT_PAN.md §1.3).
      const reserved = AudioEngine.reserveVoice(robot.id, layers, robot.audioAttributes.adsr, robot.audioAttributes.phase, robot.audioAttributes.detune, layers[0]?.pulseWidth, robot.masterVolume, robot.audioAttributes.filterFreq, robotArticulation(robot));
      // The new voice's send gains start at 0; hand them the robot's own sends (docs/specs/ROBOT_SENDS.md §1.4).
      AudioEngine.updateRobotSends(robot.id, robotSendLevels(robot));
      // Prime this robot's seeded lane links into the bank engine now that it has a live voice to
      // connect against (docs/specs/LFO_BANK.md) — without this, seeded links sit in state, shown
      // in the UI, but never actually run until a user happens to edit one.
      if (reserved) {
        try {
          primeRobotLinks(robot);
        } catch (err) {
          if (DEV_TUNING) console.warn('[SpawnSystem] primeRobotLinks failed', err);
        }
      }
    }
  } catch (err) {
    if (DEV_TUNING) console.warn('[SpawnSystem] reserveVoice failed', err);
  }
  // The robot rides along: a rebuild spawns into a locale that is not current yet, where the engine's own lookup would
  // find no robot and register the melody without its motif accents (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R5).
  AudioEngine.registerRobotMelody(robot.id, robot.melody, robot);
}

// ========================================
// THE START OF A WORLD, ON ITS OPENER (roadmap 97, docs/specs/SONG_FORM.md §1.11)
// ========================================

/** Each seeded company member's company id, by roster index: generateCompanyMembership's companies (handed in when
 *  the caller has them) named by generateCompanyId, as spawnInitialCompanies names them. Pure. */
export function companyIdsByIndex(
  noiseMap: NoiseFunction2D,
  membership: readonly (readonly number[])[] = generateCompanyMembership(noiseMap, MAX_ROBOTS),
): Map<number, string> {
  const companyOf = new Map<number, string>();
  membership.forEach((members, c) => {
    const id = generateCompanyId(noiseMap, c);
    for (const i of members) companyOf.set(i, id);
  });
  return companyOf;
}

/** One roster index's start on the song form: its company, its docking and battery, and the two moves the song step
 *  would write for it. */
export interface SongStartEntry {
  companyId?: string;
  docking: DockingState;
  batteryLevel: number;
  entersAtMeasure?: number;
  exitsAtMeasure?: number;
}

/** A laid group as the start lays it out, its robots as roster indices (docs/specs/HOW_BUSY.md §1.5). */
export type StartGroup = Omit<LaidGroup, 'ids'> & { ids: number[] };

/** The section a start lays out (the opener's first, a section at any place, or a break), each group's robots as
 *  roster indices: the start runs before the robots exist, so each caller names the indices by its own robots' ids
 *  (songStartState). */
export type StartSection = Omit<LaidSection, 'groups' | 'singers'> & { groups: StartGroup[]; singers: StartSinger[] };

/** A laid singer as the start lays it out, its robot as a roster index (THE_SINGER Task 34). */
export type StartSinger = Omit<LaidSinger, 'id'> & { id: number };

/** What a start is worked out from: the tempo, the world's key, the measure it starts on, the theme's song bands and
 *  the developer's pin where there is one. */
export interface SongStartEnv {
  bpm: number;
  worldKey: string;
  startMeasure: number;
  bands?: SongBands;
  pin?: SongPin | null;
}

/** A start: each roster index's entry, the section laid with its robots as roster indices, and the song's number. */
export interface SongStart {
  entries: SongStartEntry[];
  section: StartSection;
  songIndex: number;
}

/**
 * The start of a world on its opener, per roster index (spec §1.11): generateSongStartAt at openingPlace, the opener's
 * first section in `bands` (Classic's with none, HOW_BUSY §1.3), or under a `pin` the section a pinned world opens on
 * (docs/specs/THE_CATALOGUE.md §1.6), the song's number 0 or under a pin's song the song it opens
 * (docs/tasks/CHORD_GRAMMAR.md Task 40a).
 */
export function generateSongStart(noiseMap: NoiseFunction2D, env: SongStartEnv): SongStart {
  // openingPlace reads the world's key, the bands and the pin, which a start's env holds as the form's does.
  return generateSongStartAt(noiseMap, env, openingPlace(env));
}

/** The song form's env of a start's: everything but the start measure, with no absent band or pin written in. */
function songEnvOf({ bpm, worldKey, bands, pin }: SongStartEnv): SongEnv {
  return { bpm, worldKey, ...(bands ? { bands } : {}), ...(pin ? { pin } : {}) };
}

/**
 * The start of a world at `place`, per roster index (AUDIO_OVERHAUL_GROUNDWORK §1.5). Pure, from the noise map alone:
 * no store write, no engine call. Section `place.index` of song `place.songIndex` is laid out on `startMeasure` at `bpm`
 * in `bands` (laySongAt; the pin rides in the env and still changes what the song is), any section, a borrower beside
 * its neighbour, one past a song's last its break. The robots it has out on that bar (outOn, HOW_BUSY §1.11) start
 * Active at 100, everyone else Docked at its own 'roster.dockedBattery' draw. Each robot carries the moves the song
 * step writes, by the step's own rule (runEnd, entranceOf): an out robot's exit on the last bar of its run, a home
 * robot's entrance on the first bar of its first spell to come, later in the section laid before any after it. The
 * section comes back with its groups' robots as roster indices, and the song's number beside it.
 */
export function generateSongStartAt(
  noiseMap: NoiseFunction2D,
  env: SongStartEnv,
  place: { songIndex: number; index: number },
): SongStart {
  const { startMeasure } = env;
  const companyOf = companyIdsByIndex(noiseMap);
  // Ids of the start's own, read back to indices through `indexOf` and never seen outside it.
  const roster = Array.from({ length: MAX_ROBOTS }, (_, i) => ({ id: `start-${i}`, companyId: companyOf.get(i) }));
  const indexOf = new Map(roster.map(({ id }, i) => [id, i]));
  const songEnv = songEnvOf(env);
  const song = laySongAt(place, startMeasure, songEnv, roster);
  const sections = [song.section, ...forecast(song, songEnv, roster)];
  const out = new Set(outOn(song.section, startMeasure));

  const entries = roster.map(({ id, companyId }, i): SongStartEntry => {
    const company = companyId !== undefined ? { companyId } : {};
    if (out.has(id)) {
      return { ...company, docking: DockingState.Active, batteryLevel: 100, exitsAtMeasure: runEnd(sections, id) };
    }
    const entersAtMeasure = entranceOf(sections, id, startMeasure);
    return {
      ...company,
      docking: DockingState.Docked,
      batteryLevel: Math.floor(getUniformSeededVal(noiseMap, 'roster.dockedBattery', i, 0, 100)),
      ...(entersAtMeasure !== undefined ? { entersAtMeasure } : {}),
    };
  });
  const toIndices = (list: readonly string[]) => list.map((id) => indexOf.get(id)!);
  return {
    entries,
    section: {
      ...song.section,
      groups: song.section.groups.map((group) => ({ ...group, ids: toIndices(group.ids) })),
      singers: song.section.singers.map((singer) => ({ ...singer, id: indexOf.get(singer.id)! })),
    },
    songIndex: song.songIndex,
  };
}

/** The song a start begins (spec §1.11): song `songIndex` (0, the opener, unless a pin's song opened another;
 *  docs/tasks/CHORD_GRAMMAR.md Task 40a) on the start's section, each group's indices named by `ids[index]`, the
 *  roster's ids in roster order. A copy: nothing of the start's section is shared. */
export function songStartState(section: StartSection, ids: readonly string[], songIndex = 0): SongState {
  const toIds = (list: readonly number[]) => list.map((i) => ids[i]);
  return {
    songIndex,
    section: {
      ...section,
      map: [...section.map],
      groups: section.groups.map((group) => ({ ...group, ids: toIds(group.ids) })),
      singers: section.singers.map((singer) => ({ ...singer, id: ids[singer.id] })),
    },
  };
}

/**
 * Create the full fixed-size roster (MAX_ROBOTS robots) once, at locale load.
 * The world starts on its opener (generateSongStart, roadmap 97): the opener's
 * first section laid out on the locale's createdAtMeasure, the robots its
 * groups have out on that bar Active and everyone else home (HOW_BUSY §1.11),
 * each robot with the moves the song step writes. Then each Active robot is placed
 * at its first site (placeRosterAtStart), and `Locale.song` is written
 * with its groups' roster indices named by the real ids
 * (songStartState). spawnInitialCompanies runs after and makes the same
 * companies from the same membership, so the groups match the store. An
 * Active robot's first job comes with its first site; every later one is the
 * work loop's (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6).
 */
export function spawnInitialRoster(localeId: string, { bpm = START_DEFAULT_BPM }: { bpm?: number } = {}): void {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  const noiseMap = locale ? getLocaleNoiseMap(localeId, locale.coordinates.x, locale.coordinates.y) : null;

  // The companies first (Company Families §1.11): each member spawns from its founder, which has the
  // lower index and so is already in the store. spawnInitialCompanies makes the same companies after.
  const membership = noiseMap ? generateCompanyMembership(noiseMap, MAX_ROBOTS) : [];
  const founders = companyFounders(membership);
  // Each company's founder draws under the founder band (docs/specs/COMPANY_MELODY.md §1.7); its members inherit it.
  const founderSet = founderIndices(membership);
  // The first freelancers sing (singerIndices; docs/specs/THE_SINGER.md §1.9): they draw under singerBands, as the baseline does.
  const singerSet = new Set(singerIndices(membership, MAX_ROBOTS));

  // A world starts on its opener (roadmap 97, spec §1.11), from the noise map at the tempo the caller hands in, the
  // world's key, the measure it was created at, the installed theme's song bands (HOW_BUSY §1.3) and the dev server's
  // `?pin=` (THE_CATALOGUE §1.6), which starts it on the pinned section, or the pinned song and section
  // (docs/tasks/CHORD_GRAMMAR.md Task 40a).
  const pin = getSongPin();
  const env = locale ? { bpm, worldKey: worldKeyOf(locale.coordinates), bands: currentSongBands(), pin } : undefined;
  const start =
    noiseMap && env ? generateSongStart(noiseMap, { ...env, startMeasure: locale?.createdAtMeasure ?? 0 }) : undefined;

  // No locale, nothing to spawn into: the store drops a robot with no locale.
  if (!start || !env) return;

  // What the pin names that the tables do not know is ignored by the form, and said here, once a world.
  for (const fault of pinFaults(pin, env)) devWarn(fault);
  // Every song the world plays, on paper, for the developer's `?debug` (Task 40a): the dev server only.
  if (DEV_TUNING && isDebugEnabled()) console.log(songListing(env));

  for (let i = 0; i < MAX_ROBOTS; i++) {
    spawnRobot(localeId, {
      docking: start.entries[i].docking,
      batteryLevel: start.entries[i].batteryLevel,
      founderIndex: founders.get(i),
      founder: founderSet.has(i),
      singer: singerSet.has(i),
    });
  }

  placeRosterAtStart(localeId, start);
}

/** An Active robot's first place at the world's first bar: a site's park, in its row, with its job, 'transit'; or, with
 *  no site left, a wait where it spawned. */
export type FirstPlace =
  | (Required<Pick<Robot, 'position' | 'layer' | 'job' | 'siteId'>> & { activity: 'transit' })
  | { activity: 'waiting' };

/**
 * The world's first sites (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6, §7.1 A10; roadmap 107 Task 25: one function for spawn
 * and the loop sim). In roster order each Active robot takes a first site with `chooseNextSite` from where it spawned
 * (`sites`, the world's eligible sites, those already taken not ready, the jobs already taken held, the seeded draw
 * `${localeId}:first-sites`) and is placed at that site's park, in its row, with its job, 'transit'; with no site left
 * it waits where it spawned. Keyed by robot id; a robot not Active is absent. Pure.
 */
export function firstPlaces(
  localeId: string,
  robots: readonly Pick<Robot, 'id' | 'docking' | 'job' | 'position' | 'gemSeed'>[],
  sites: ReadonlyMap<string, WorkSite>,
): Map<string, FirstPlace> {
  const rand = alea(`${localeId}:first-sites`);
  const taken = new Set<string>();
  const heldJobs = new Set<JobType>();
  const places = new Map<string, FirstPlace>();
  for (const r of robots) {
    if (r.docking !== DockingState.Active) continue;
    const choice = chooseNextSite({
      robot: { id: r.id, job: r.job, centre: robotCentre(r, getRobotGem(r.gemSeed)) },
      sites: [...sites.values()].map((s) => ({ id: s.id, jobs: s.jobs, park: s.park, ready: !taken.has(s.id) })),
      heldJobs,
      rand,
    });
    if (!choice) {
      places.set(r.id, { activity: 'waiting' });
      continue;
    }
    const site = sites.get(choice.siteId)!;
    taken.add(site.id);
    heldJobs.add(choice.job);
    places.set(r.id, { position: parkOf(r, site), layer: layerOf(site), job: choice.job, siteId: site.id, activity: 'transit' });
  }
  return places;
}

/**
 * The world's first bar (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6, §7.1 A10): placed at spawn, so the still world under
 * the off screen's veil already shows the robots that are out. Each Active robot takes its first place (firstPlaces:
 * a first site's park, or a wait where it spawned). A Docked robot stays 'offstage' at its seeded spawn point below the
 * world. No station. With a start (roadmap 97), each robot carries its two moves too, and the locale its song, its groups'
 * roster indices named by the spawned robots' ids (songStartState). One store write for the whole roster and the
 * song, after the last spawn.
 */
function placeRosterAtStart(
  localeId: string,
  start?: { entries: readonly SongStartEntry[]; section: StartSection; songIndex: number },
): void {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  const robots = locale?.robots ?? [];
  const places = firstPlaces(localeId, robots, eligibleWorkSites(locale?.actors ?? [], { backHosts: BACK_HOSTS_ENABLED }));

  useLocaleStore.getState().setLocaleData(localeId, {
    ...(start ? { song: songStartState(start.section, robots.map((r) => r.id), start.songIndex) } : {}),
    robots: robots.map((r, i) => {
      const move = start?.entries[i];
      return {
        ...r,
        ...(places.get(r.id) ?? { activity: 'offstage' as const }),
        ...(move
          ? {
              ...(move.entersAtMeasure !== undefined ? { entersAtMeasure: move.entersAtMeasure } : {}),
              ...(move.exitsAtMeasure !== undefined ? { exitsAtMeasure: move.exitsAtMeasure } : {}),
            }
          : {}),
      };
    }),
  });
}

/**
 * Create the seeded set of Companies for a fresh locale (Roadmap Phase 10) — 2-3 companies of a
 * seeded 3-4 robots each, from the roster this locale already has (spawnInitialRoster must have run
 * first). The membership is generateCompanyMembership's (Company Families Task 4), turned into this
 * roster's ids, so it matches generateCompanyRosterBaseline by construction: no robot is claimed
 * twice, and at least FREELANCERS_MIN robots stay Freelance (`companyId` undefined). Distinct from
 * `MAX_COMPANIES` (the CRUD ceiling on manual company creation afterward) — this function never
 * reads that constant.
 */
export function spawnInitialCompanies(localeId: string): void {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  if (!locale) return;
  const noiseMap = getLocaleNoiseMap(localeId, locale.coordinates.x, locale.coordinates.y);

  generateCompanyRosterBaseline(noiseMap, locale.robots.map((r) => r.id)).forEach(({ id, name, robotIds }, c) => {
    // usedColors reflects every company generated earlier in this same loop — addCompany (below)
    // runs before the next iteration reaches this line, so useLocaleStore already has them.
    const usedColors = (useLocaleStore.getState().getLocaleById(localeId)?.companies ?? []).map((existing) => existing.color);
    const company: Company = { id, name, color: generateCompanyIdentityColor(noiseMap, c, usedColors), robotIds };
    useLocaleStore.getState().addCompany(localeId, company);
    robotIds.forEach((robotId) => useLocaleStore.getState().updateRobot(localeId, robotId, { companyId: company.id }));
  });
}

/**
 * Re-register every robot's audio with AudioEngine on a cold power-on
 * (powerController.start: the page's first, or one after a replaced paused
 * world's killAll; a resume from a pause never runs it).
 * This release-then-reserve pass predates this phase and was already
 * unconditional on `killAll()` for whichever robots it covered — this phase
 * just widened *which* robots that is: every robot now keeps its voice
 * reserved and melody registered across a dock cycle (the dock's mute is the
 * docking state, robotAudibility.ts's isDockMuted), not just the old
 * `persists`-flagged ones, so every robot needs re-registering here now, not
 * a filtered subset.
 *
 * Note: `AudioEngine.killAll()` itself does not touch the `compositeVoices`
 * map (confirmed by reading it) — voices are not actually known to be
 * invalidated by it. This re-registration may be unnecessary
 * defensive work carried over from before this phase; left as-is rather than
 * removed, since that's a separate, unverified behavior change this phase
 * didn't set out to make.
 */
export function reRegisterAllRobotsAudio(localeId: string): void {
  const robots = useLocaleStore.getState().getLocaleById(localeId)?.robots || [];
  robots.forEach((robot) => {
    AudioEngine.releaseVoice(robot.id);
    try {
      const layers = (robot.audioAttributes as unknown as { layers?: OscillatorLayer[] })?.layers;
      if (Array.isArray(layers) && layers.length > 0) {
        AudioEngine.reserveVoice(robot.id, layers, robot.audioAttributes.adsr, robot.audioAttributes.phase, robot.audioAttributes.detune, layers[0]?.pulseWidth, robot.masterVolume, robot.audioAttributes.filterFreq, robotArticulation(robot));
        // releaseVoice above cleared this robot's engine-side pan; the store is the source of truth,
        // so a manual robot is handed back (docs/specs/ROBOT_PAN.md §1.3).
        if (robot.panAuto === false) AudioEngine.updateRobotPan(robot.id, robot.pan);
        // Same for the sends: the rebuilt voice starts dry, every robot is handed its own back (docs/specs/ROBOT_SENDS.md §1.4).
        AudioEngine.updateRobotSends(robot.id, robotSendLevels(robot));
      }
    } catch (err) {
      if (DEV_TUNING) console.warn('[SpawnSystem] reRegisterAllRobotsAudio: reserveVoice failed for', robot.id, err);
    }
    AudioEngine.unregisterRobotMelody(robot.id);
    AudioEngine.registerRobotMelody(robot.id, robot.melody);
  });
  // One pass over the whole roster, after every reservation — never per-robot inside the loop
  // above (docs/specs/LFO_BANK.md).
  try {
    primeRosterLinks(robots);
  } catch (err) {
    if (DEV_TUNING) console.warn('[SpawnSystem] reRegisterAllRobotsAudio: primeRosterLinks failed', err);
  }
}

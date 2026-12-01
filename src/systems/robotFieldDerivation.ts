// ========================================
// IMPORTS
// ========================================
import type { NoiseFunction2D } from 'simplex-noise';
import type { AudioAttributes, WaveformType, EnvelopeCurveName, RobotFilterType } from '../types/Robot';
import { ENVELOPE_CURVE_NAMES } from '../types/Robot';
import type { ToggleValue } from '../engine/melodyGenerator';
import type { OscillatorLayer } from '../types/layeredAudio';
import { ATTACK_REACH_SHARE, ROBOT_BUS_FILTER_Q, SEND_STEP_PERCENT } from '../constants';
import {
  EXCLUSIVE_SEND_FIELDS,
  SEND_FIELD_ROOM,
  type ExclusiveSendField,
} from '../data/robotSendLoadingRanges';
import type { RobotSendField } from '../data/robotSends';
import { OCTAVE_REGISTER_IDS, OCTAVE_REGISTERS, type OctaveRegisterId } from '../data/octaveRegisters';
import { getBand } from '../data/bands/loadingContext';
import type { BandTable, PickBand, RangeBand, SendBand, ToggleBand } from '../data/bands/bandKeys';
import type { EnvelopeBandKey, MelodyBandKey, MotionBandKey, PerformanceBandKey, VoiceBandKey } from '../data/bands/aspects';
import { LFO_DEPTH_MIN, ROBOT_LFO_TARGET_IDS, type LfoLaneId, type LfoLink, type RobotLfoTargetId } from '../types/lfo';
import { pickLane } from '../utils/lfoLaneDraw';
import type { RobotAudioBaseline } from './spawnSystem';
import { getCentredSeededVal, getUniformSeededVal } from '../utils/getSeededVal';
import { quantizeToStep } from '../utils/math';

/*
 * A robot's seeded fields, family by family (docs/specs/OFF_SCREEN.md assumption 22; docs/tasks/OFF_SCREEN_REVISIONS.md
 * Tasks 8 and 10): each family's one derivation from a robot's own index under the bands it is handed - the loaded
 * world's at spawn (spawnSystem.ts, through the current...Bands readers), an aspect's in the deal (aspectDeal.ts) - so a
 * dealt robot is exactly what it would have been had it spawned under the aspect. Moved out of spawnSystem.ts unchanged
 * (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R13); the articulation shares behind the envelope curves and the accent
 * filter are explained at spawnSystem.ts's ROBOT ARTICULATION note.
 */

// ========================================
// CONSTANTS AND DERIVATIONS
// ========================================
// Signature Array is a fixed 3-slot layer array (Roadmap Phase 9) — Baseline/Coaxial/Harmonic,
// replacing the old variable 1..MAX_LAYERS count.
const LAYER_COUNT = 3;
/** Mirrors the Signature Array Gain slider's own step (SEEDED_SLIDER_VALUE_QUANTIZATION). */
const LAYER_GAIN_STEP = 0.01;

/** Rounds each oscillator layer's Detune to a whole cent (SEEDED_SLIDER_VALUE_QUANTIZATION follow-up). */
const DETUNE_STEP = 1;

/** Share of accent robots the type coin lands bandpass rather than lowpass (never highpass: it would thin a robot out of
 *  the mix). A plain coin over the accent robots, not a band; the seed rule (deriveVoiceFields) turns a few of its
 *  bandpass robots lowpass, so the dealt share is a little under it. */
const ACCENT_BANDPASS_SHARE = 0.4;
/** Mirrors the Resonance slider's own step (SEEDED_SLIDER_VALUE_QUANTIZATION). */
const FILTER_Q_STEP = 0.1;

/**
 * An envelope-curve draw: 'linear' (today's sound) for most robots, otherwise one of the six
 * non-linear names. Two draws — whether this robot shapes the stage at all, then which curve —
 * so the shaped share is set by `shapedThreshold` alone, not by the number of curves.
 */
function seedCurve(noiseMap: NoiseFunction2D, dataId: string, offset: number, shapedThreshold: number): EnvelopeCurveName {
  if (getUniformSeededVal(noiseMap, `${dataId}.shaped`, offset, 0, 1) >= shapedThreshold) return 'linear';
  const shapes = ENVELOPE_CURVE_NAMES.filter((name) => name !== 'linear');
  // Its own row (offset * 10 + 1, the layers' trick) dates from the bunched plain draw, whose neighbouring samples
  // came out low together and left half the curves unreachable. The even draw is independent at any offset; the row
  // stays because a draw keeps its dataId and offset (docs/specs/EVEN_SEEDED_DRAWS.md §3).
  const pick = Math.floor(getUniformSeededVal(noiseMap, `${dataId}.which`, offset * 10 + 1, 0, shapes.length));
  return shapes[Math.min(shapes.length - 1, pick)];
}

/**
 * Seed a Motif Length/Note Variance-shaped { active, value } field from one consolidated [0, 1) draw
 * (docs/specs/archive/STEPPER_TO_SLIDER.md) — replaces the old two-draw (separate active/value) scheme. `raw <
 * band.offShare` lands the field off (value: 0); the remaining `1 - offShare` span maps uniformly onto the whole
 * numbers band.min..band.max (1-8 under Classic: robot.rhythmicMotifLength and robot.noteVariance in the band table,
 * each its own row so the two fields stay independently tunable even though they currently agree). `active` is always
 * derived from the resulting `value > 0`, never drawn independently. The deal pass (Task 27) hands an aspect's band in.
 */
export function seedToggleValue(raw: number, band: ToggleBand): ToggleValue {
  // An off share of 1 is a column's "always off" (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T9): the top of the draw
  // lands off too, where the on span below would be 0 / 0.
  if (raw < band.offShare || band.offShare >= 1) return { active: false, value: 0 };
  const fraction = (raw - band.offShare) / (1 - band.offShare); // 0..1 across the "on" span
  const span = band.max - band.min + 1; // the whole numbers min..max
  const value = band.min + Math.min(span - 1, Math.floor(fraction * span));
  return { active: true, value };
}

/**
 * A robot's journey max intensity from its two even draws (docs/specs/MELODY_JOURNEY.md §1.9): a robot whose `litRoll`
 * is under the band's `lit` takes a whole number inside the band, chosen by `t` (0 to 1), each a full share, the ends
 * included (floored, as detuneLinkDepth is, not rounded); every other robot is 0. A band edge that is not whole draws
 * only the whole numbers inside it; a band with none inside takes the first whole number above its min. Never 0 for a
 * lit robot. Shared by the noise-map draw and spawnRobot's alea fallback.
 */
export function seedJourneyMaxIntensity(litRoll: number, t: number, band: SendBand): number {
  if (!(litRoll < band.lit)) return 0;
  const low = Math.max(1, Math.ceil(band.min));
  const high = Math.max(low, Math.floor(band.max));
  return low + Math.min(high - low, Math.floor(t * (high - low + 1)));
}

/** The five Melody fields a robot draws (docs/specs/MELODY_SYSTEM.md; the journey's max intensity,
 *  docs/specs/MELODY_JOURNEY.md §1.9) - the Melody family's share of the deal. */
export type MelodyFields = Pick<
  RobotAudioBaseline,
  'rhythmicDensity' | 'rhythmicMotifLength' | 'noteVariance' | 'pitchRepeat' | 'journeyMaxIntensity'
>;

/** The bands the Melody draw reads: the family's four, and the tempo the attack rail measures note length at. */
export type MelodyDrawBands = Pick<BandTable, MelodyBandKey | 'bpm'>;

/** The theme's Melody bands as the loading context holds them now (getBand at the draw, band-table T21), and its tempo. */
export function currentMelodyBands(): MelodyDrawBands {
  return {
    'robot.rhythmicDensity': getBand('robot.rhythmicDensity'),
    'robot.noteVariance': getBand('robot.noteVariance'),
    'robot.rhythmicMotifLength': getBand('robot.rhythmicMotifLength'),
    'robot.pitchRepeat': getBand('robot.pitchRepeat'),
    'robot.journeyMaxIntensity': getBand('robot.journeyMaxIntensity'),
    bpm: getBand('bpm'),
  };
}

/**
 * The attack rail: the part of `density` a robot with a linear attack of `attackSeconds` may seed, so its notes reach
 * ATTACK_REACH_SHARE of their peak. Density is a fill rate, so the mean gap between notes is 100 / density sixteenths;
 * measured at the top of the `bpm` band, the fastest tempo the theme seeds, so it holds at any seeded tempo. Robots seed
 * from their coordinates alone, never the tempo (the style seeds it), so the band, not the world's own BPM. A cap under
 * the band's bottom collapses the band onto the cap: the rail wins. A loading rule only; a hand edit goes anywhere.
 */
export function audibleDensityBand(density: RangeBand, attackSeconds: number, bpm: RangeBand): RangeBand {
  const sixteenthSeconds = 15 / bpm.max;
  const cap = (100 * sixteenthSeconds) / (ATTACK_REACH_SHARE * attackSeconds);
  return { min: Math.min(density.min, cap), max: Math.min(density.max, cap) };
}

/** A robot's density at `spawnIndex`: the even draw over its band as the attack rail leaves it. */
export function deriveRhythmicDensity(noiseMap: NoiseFunction2D, spawnIndex: number, bands: Pick<BandTable, 'robot.rhythmicDensity' | 'bpm'>, attackSeconds: number): number {
  const density = audibleDensityBand(bands['robot.rhythmicDensity'], attackSeconds, bands.bpm);
  return Math.round(getUniformSeededVal(noiseMap, 'robot.rhythmicDensity', spawnIndex, density.min, density.max));
}

/**
 * The four Melody fields from a robot's own spawn index under `bands` - the theme's at spawn (currentMelodyBands), an
 * aspect's when the deal re-derives them (applyDealToBaselines: resolveBands(theme, { melody: aspect })). The same
 * noise, dataIds and formulas either way, so a dealt robot is exactly what it would have been had it spawned under the
 * aspect (docs/specs/OFF_SCREEN.md assumption 22). The toggle fields keep the old '.active' dataIds (the '.value' ones
 * are retired: value is derived from this same draw). Every draw is even (docs/specs/EVEN_SEEDED_DRAWS.md), so a
 * toggle's offShare is the share of robots with it off. The density draw reads the robot's attack (`attackSeconds`, its
 * Envelope drawn first): the attack rail, audibleDensityBand. The journey's max intensity is two draws of its own, a lit
 * roll at 'robot.journeyMaxIntensity.lit' and the whole number (seedJourneyMaxIntensity), each at its own dataId, so
 * the other four draw as they did without it.
 */
export function deriveMelodyFields(noiseMap: NoiseFunction2D, spawnIndex: number, bands: MelodyDrawBands, attackSeconds: number): MelodyFields {
  const rhythmicDensity = deriveRhythmicDensity(noiseMap, spawnIndex, bands, attackSeconds);
  const motifRaw = getUniformSeededVal(noiseMap, 'robot.rhythmicMotifLength.active', spawnIndex, 0, 1);
  const rhythmicMotifLength = seedToggleValue(motifRaw, bands['robot.rhythmicMotifLength']);
  const noteVarianceRaw = getUniformSeededVal(noiseMap, 'robot.noteVariance.active', spawnIndex, 0, 1);
  const noteVariance = seedToggleValue(noteVarianceRaw, bands['robot.noteVariance']);
  const repeat = bands['robot.pitchRepeat'];
  const pitchRepeat = Math.round(getUniformSeededVal(noiseMap, 'robot.pitchRepeat', spawnIndex, repeat.min, repeat.max));
  const journeyMaxIntensity = seedJourneyMaxIntensity(
    getUniformSeededVal(noiseMap, 'robot.journeyMaxIntensity.lit', spawnIndex, 0, 1),
    getUniformSeededVal(noiseMap, 'robot.journeyMaxIntensity', spawnIndex, 0, 1),
    bands['robot.journeyMaxIntensity'],
  );
  return { rhythmicDensity, rhythmicMotifLength, noteVariance, pitchRepeat, journeyMaxIntensity };
}

// Waveform types, in the pick's order (robot.waveform's PickBand: Classic's equal weights give ~20 % each, pulse included)
const WAVEFORMS: WaveformType[] = ['sine', 'square', 'triangle', 'sawtooth', 'pulse'];

/**
 * An option from a PickBand (docs/tasks/OFF_SCREEN_REVISIONS.md Task 10): one even draw over [0, total weight) at
 * `dataId` / `offset`, landing on the first option in `order` whose cumulative weight it falls under, so each option's
 * share is its weight's share of the total (20 % each under five unit weights). A zero weight is never drawn; a draw at
 * the very top of the range lands on the last option with a weight. The waveform's pick, and the octave register's since
 * docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6.
 */
function pickWeighted<O extends string>(noiseMap: NoiseFunction2D, dataId: string, offset: number, order: readonly O[], band: PickBand<O>): O {
  const total = order.reduce((sum, option) => sum + band.weights[option], 0);
  const draw = getUniformSeededVal(noiseMap, dataId, offset, 0, total);
  let edge = 0;
  for (const option of order) {
    edge += band.weights[option];
    if (draw < edge) return option;
  }
  return [...order].reverse().find((option) => band.weights[option] > 0) ?? order[order.length - 1];
}

/** A waveform from the robot.waveform pick. */
function pickWaveform(noiseMap: NoiseFunction2D, dataId: string, offset: number, band: PickBand): WaveformType {
  return pickWeighted(noiseMap, dataId, offset, WAVEFORMS, band);
}

/**
 * A robot's seeded octave range at `offset` under the robot.octaveRegister pick (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md
 * T6): one register of OCTAVE_REGISTERS, lowest first, at the dataId the five-way even pick always used. Classic's five
 * unit weights give exactly that pick's register: the draw spans [0, 5) either way, and the cumulative edges are its
 * Math.floor.
 */
export function deriveOctaveRange(noiseMap: NoiseFunction2D, offset: number, band: PickBand<OctaveRegisterId>): [number, number] {
  const [min, max] = OCTAVE_REGISTERS[pickWeighted(noiseMap, 'robot.audio.register', offset, OCTAVE_REGISTER_IDS, band)];
  return [min, max];
}

/** The theme's Envelope bands as the loading context holds them now (getBand at the draw, band-table T21). */
export function currentEnvelopeBands(): Pick<BandTable, EnvelopeBandKey> {
  return {
    'robot.attack': getBand('robot.attack'),
    'robot.decay': getBand('robot.decay'),
    'robot.sustain': getBand('robot.sustain'),
    'robot.release': getBand('robot.release'),
    'robot.shapedAttack': getBand('robot.shapedAttack'),
    'robot.shapedRelease': getBand('robot.shapedRelease'),
  };
}

/**
 * A robot's seeded ADSR envelope at `offset` under `bands` - the theme's at spawn (currentEnvelopeBands), an Envelope
 * aspect's when the deal re-derives it (docs/tasks/OFF_SCREEN_REVISIONS.md Task 8: resolveBands(theme, { envelope })).
 * Extracted from generateAudioAttributes with its dataIds and offsets unchanged, so a dealt robot is exactly what it
 * would have been had it spawned under the aspect, and Classic parity holds. The curves are drawn first: a shaped stage
 * is seeded short, from its own band, whose `lit` is the shaped share (robot.shapedAttack, robot.shapedRelease).
 */
export function deriveEnvelopeFields(
  noiseMap: NoiseFunction2D,
  offset: number,
  bands: Pick<BandTable, EnvelopeBandKey>,
): AudioAttributes['adsr'] {
  const shapedAttack = bands['robot.shapedAttack'];
  const shapedRelease = bands['robot.shapedRelease'];
  const attackCurve = seedCurve(noiseMap, 'robot.audio.attackCurve', offset, shapedAttack.lit);
  const releaseCurve = seedCurve(noiseMap, 'robot.audio.releaseCurve', offset, shapedRelease.lit);
  const attackRange = attackCurve === 'linear' ? bands['robot.attack'] : shapedAttack;
  const releaseRange = releaseCurve === 'linear' ? bands['robot.release'] : shapedRelease;
  const decayRange = bands['robot.decay'];
  const sustainRange = bands['robot.sustain'];
  return {
    attack: getUniformSeededVal(noiseMap, 'robot.audio.attack', offset, attackRange.min, attackRange.max),
    decay: getUniformSeededVal(noiseMap, 'robot.audio.decay', offset, decayRange.min, decayRange.max),
    sustain: getUniformSeededVal(noiseMap, 'robot.audio.sustain', offset, sustainRange.min, sustainRange.max),
    release: getUniformSeededVal(noiseMap, 'robot.audio.release', offset, releaseRange.min, releaseRange.max),
    attackCurve,
    releaseCurve,
  };
}

/** The bands deriveVoiceFields reads: the Voice family's keys, and the layers' detune, a theme's key no family sets
 *  (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6). */
type VoiceDrawKey = VoiceBandKey | 'robot.detune';

/** The theme's Voice bands as the loading context holds them now (getBand at the draw, band-table T21). */
export function currentVoiceBands(): Pick<BandTable, VoiceDrawKey> {
  return {
    'robot.waveform': getBand('robot.waveform'),
    'robot.filterFreq': getBand('robot.filterFreq'),
    'robot.accentFilterFreq': getBand('robot.accentFilterFreq'),
    'robot.accentFilterQ': getBand('robot.accentFilterQ'),
    'robot.layerGain': getBand('robot.layerGain'),
    'robot.detune': getBand('robot.detune'),
  };
}

/** The voice a robot draws: its bus filter, its base waveform and its fixed 3-layer Signature Array. */
type VoiceFields = Pick<AudioAttributes, 'filterFreq' | 'filterQ' | 'filterType' | 'waveform' | 'layers'>;

/** The registers a band-pass takes too much from a pure voice for the loudness floor's cap to give back
 *  (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.6, F12: a median 34, 28 and 21 dB against a cap of 12). */
const SEED_RULE_REGISTERS: readonly OctaveRegisterId[] = ['bass', 'low', 'mid'];

/** The waves with no upper harmonics worth the name: a band-pass over the accent band leaves them nothing at low pitch. */
const PURE_WAVES: ReadonlySet<WaveformType> = new Set(['sine', 'triangle']);

/** Whether `octaveRange` is one of the seed rule's registers. A range that is none of the five registers is not. */
function inSeedRuleRegister(octaveRange: readonly [number, number]): boolean {
  return SEED_RULE_REGISTERS.some((id) => OCTAVE_REGISTERS[id][0] === octaveRange[0] && OCTAVE_REGISTERS[id][1] === octaveRange[1]);
}

/** Whether every sounding layer (dealt a gain above 0, spec F13) is a sine or a triangle, and one sounds. */
function isPureVoice(layers: readonly OscillatorLayer[]): boolean {
  const sounding = layers.filter((layer) => layer.gain > 0);
  return sounding.length > 0 && sounding.every((layer) => PURE_WAVES.has(layer.type));
}

/**
 * A robot's seeded voice at `offset` under `bands` - the theme's at spawn (currentVoiceBands), a Voice aspect's when the
 * deal re-derives it (docs/tasks/OFF_SCREEN_REVISIONS.md Task 10: resolveBands(theme, { voice })). Extracted from
 * generateAudioAttributes with its dataIds and offsets unchanged: the bus filter (an accent robot a darker, resonant one,
 * lowpass or bandpass; the cutoff keeps its own dataId in both tiers), the base waveform and the three layers (type, gain,
 * detune, phase), the waveforms now picked through the robot.waveform PickBand (pickWaveform). The layers' detune draws
 * centred over the robot.detune band (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T6), so most layers sit at or near its
 * middle, 0 cents under Classic; the phase follows no band. Every draw is even (docs/specs/EVEN_SEEDED_DRAWS.md), so
 * each `lit` and ACCENT_BANDPASS_SHARE is the share the coin lands on.
 *
 * The seed rule (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.6): `octaveRange` is the robot's seeded register (the spawn's own
 * draw, the deal's `audioAttributes.octaveRange`). A robot whose coin lands band-pass, whose every sounding layer is a
 * sine or a triangle, and whose register is bass, low or mid takes the low-pass instead, at the cutoff and Q it drew: no
 * lift can reach such a voice. The filter gives way, not the register (F11), so the register, the melody and the seeded
 * Volume stand. Every draw is still taken at its dataId and offset; only the type moves, so the dealt band-pass share
 * is a little under the coin's. Undefined (a register not known) leaves the coin's type. A hand edit is never bent.
 */
export function deriveVoiceFields(
  noiseMap: NoiseFunction2D,
  offset: number,
  bands: Pick<BandTable, VoiceDrawKey>,
  octaveRange: readonly [number, number] | undefined,
): VoiceFields {
  // Seeded bus filter (determines detail level): a common robot is an open lowpass, an accent robot
  // a darker, resonant one (lowpass or bandpass). The cutoff keeps its own dataId in both tiers.
  // The accent band's `lit` is the accent share (robot.accentFilterFreq); the open cutoff and the accent Q are bands too.
  const accentFilter = bands['robot.accentFilterFreq'];
  const accent = getUniformSeededVal(noiseMap, 'robot.audio.filter.accent', offset, 0, 1) < accentFilter.lit;
  const filterRange = accent ? accentFilter : bands['robot.filterFreq'];
  const filterFreq = getUniformSeededVal(noiseMap, 'robot.audio.filterFreq', offset, filterRange.min, filterRange.max);
  const accentQ = bands['robot.accentFilterQ'];
  const filterQ = accent
    ? quantizeToStep(getUniformSeededVal(noiseMap, 'robot.audio.filterQ', offset, accentQ.min, accentQ.max), 0, FILTER_Q_STEP)
    : ROBOT_BUS_FILTER_Q;
  const coinType: RobotFilterType = accent && getUniformSeededVal(noiseMap, 'robot.audio.filter.type', offset, 0, 1) < ACCENT_BANDPASS_SHARE
    ? 'bandpass'
    : 'lowpass';

  // Seeded waveform, through the pick (~20 % each under Classic)
  const waveform = pickWaveform(noiseMap, 'robot.audio.waveform', offset, bands['robot.waveform']);

  // Generate the fixed 3-layer Signature Array (Baseline/Coaxial/Harmonic, Roadmap Phase 9).
  // There is no per-layer ADSR anymore — every layer shares the one `adsr` envelope.
  const layers: OscillatorLayer[] = [];
  const layerGain = bands['robot.layerGain'];
  const detune = bands['robot.detune'];
  for (let i = 0; i < LAYER_COUNT; i++) {
    const layerOffset = offset * 10 + i;
    // Baseline (layers[0]) always seeds a real, audible gain from the band; Coaxial/Harmonic (layers[1]/[2]) each go
    // quiet on a draw under 1 - the band's `lit` (a plain 50/50 under Classic), forcing gain to 0 instead of sampling
    // one — muting doesn't discard the rest of the layer's configuration (see AudioEngine.ts's filterAudibleLayers),
    // so a muted layer still gets a full, ready-to-resume config here.
    const quiet = i !== 0 && getUniformSeededVal(noiseMap, 'robot.audio.layer.quiet', layerOffset, 0, 1) < 1 - layerGain.lit;
    const layerWave: OscillatorLayer = {
      type: pickWaveform(noiseMap, 'robot.audio.layer.waveform', layerOffset, bands['robot.waveform']),
      gain: quiet ? 0 : quantizeToStep(getUniformSeededVal(noiseMap, 'robot.audio.layer.gain', layerOffset, layerGain.min, layerGain.max), 0, LAYER_GAIN_STEP),
      detune: quantizeToStep(getCentredSeededVal(noiseMap, 'robot.audio.layer.detune', layerOffset, detune.min, detune.max), 0, DETUNE_STEP),
      phase: Math.floor(getUniformSeededVal(noiseMap, 'robot.audio.layer.phase', layerOffset, 0, 361)) || 0,
    };
    layers.push(layerWave);
  }

  // The seed rule (spec §1.6), read once the layers are drawn: a pure voice in the low octaves is a lowpass, which only
  // moves a robot whose coin landed bandpass.
  const filterType: RobotFilterType =
    octaveRange !== undefined && inSeedRuleRegister(octaveRange) && isPureVoice(layers) ? 'lowpass' : coinType;
  return { filterFreq, filterQ, filterType, waveform, layers };
}

/** Mirrors the Portamento slider's own step (SEEDED_SLIDER_VALUE_QUANTIZATION). */
const PORTAMENTO_STEP = 0.01;

/** Rounds Depth to a whole percent (SEEDED_SLIDER_VALUE_QUANTIZATION follow-up) — already
 *  stored in percent units (0-100), so no unit conversion needed. */
const LFO_DEPTH_STEP = 1;

/** The theme's Motion bands as the loading context holds them now (getBand at the draw, band-table T21). */
export function currentMotionBands(): Pick<BandTable, MotionBandKey> {
  return {
    'robot.portamento': getBand('robot.portamento'),
    'robot.lfoGainDepth': getBand('robot.lfoGainDepth'),
    'robot.lfoDetuneDepth': getBand('robot.lfoDetuneDepth'),
    'robot.lfoBusDepth': getBand('robot.lfoBusDepth'),
  };
}

/** What a robot draws for Motion: its glide and its seven LFO links. */
export interface MotionFields {
  portamento: number;
  lfoLinks: Record<RobotLfoTargetId, LfoLink>;
}

/**
 * A robot's seeded glide at `offset` under `bands`: most robots don't glide, a glider slurs each note into the next.
 * The band's `lit` is the gliding share, drawn even, so the edge is the share; every other robot is exactly 0. Lifted
 * from generateAudioAttributes with its dataIds and offset unchanged (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7a).
 */
export function derivePortamento(noiseMap: NoiseFunction2D, offset: number, bands: Pick<BandTable, 'robot.portamento'>): number {
  const band = bands['robot.portamento'];
  const glider = getUniformSeededVal(noiseMap, 'robot.audio.portamento.glider', offset, 0, 1) < band.lit;
  return glider ? quantizeToStep(getUniformSeededVal(noiseMap, 'robot.audio.portamento', offset, band.min, band.max), 0, PORTAMENTO_STEP) : 0;
}

/** The band a robot LFO target seeds from (robot.lfoGainDepth, robot.lfoDetuneDepth, robot.lfoBusDepth): its depth
 *  window in percent, with a never-zero floor so a lit link is always audible, and as `lit` the lit share. The on-roll
 *  is even (docs/specs/EVEN_SEEDED_DRAWS.md), so `lit` is the share of robots with the link lit. */
function lfoBandForTarget(target: RobotLfoTargetId, bands: Pick<BandTable, MotionBandKey>): SendBand {
  if (target === 'bus.frequency') return bands['robot.lfoBusDepth'];
  return bands[target.endsWith('.gain') ? 'robot.lfoGainDepth' : 'robot.lfoDetuneDepth'];
}

/**
 * A lit detune link's depth, close to no detune (docs/specs/EVEN_SEEDED_DRAWS.md §1.2; Crawford, 2026-11-01): the
 * centred draw over -1..1, folded so its peak sits at the window's floor, then floored onto the whole-percent grid so
 * every percent gets a full share. Under Classic's 1-10 % window, 1 % is the commonest depth (about 19 % of lit detune
 * links), each percent above it rarer, and 10 % the rarest (about 1 %). Rounding instead would give the floor only half
 * a share and make 2 % the commonest.
 */
function detuneLinkDepth(noiseMap: NoiseFunction2D, dataId: string, offset: number, band: SendBand): number {
  const steps = band.max - band.min;
  const folded = Math.abs(getCentredSeededVal(noiseMap, dataId, offset, -1, 1));
  return quantizeToStep(band.min + Math.min(steps, Math.floor(folded * (steps + 1))), LFO_DEPTH_MIN, LFO_DEPTH_STEP);
}

/**
 * A robot's seeded LfoLinks for every RobotLfoTargetId at `offset` under `bands` — a lane pick per target (docs/specs/
 * LFO_BANK.md §1.3). The quiet share and the depth window are the target's band (lfoBandForTarget). The lane draw is
 * roster-aware: `priorLaneCounts` is the tally of every earlier robot in the roster, and this robot's own earlier
 * targets update a copy of it as the loop goes, so even one robot's targets lean away from each other, not just away
 * from the rest of the roster. Lifted from spawnSystem.ts's generateRobotLfoLinks with its dataIds and offset unchanged
 * (docs/tasks/THEME_AND_ASPECTS_REFINEMENT.md T7a).
 */
export function deriveLfoLinks(
  noiseMap: NoiseFunction2D,
  offset: number,
  bands: Pick<BandTable, MotionBandKey>,
  priorLaneCounts: Readonly<Record<LfoLaneId, number>>,
): Record<RobotLfoTargetId, LfoLink> {
  const counts: Record<LfoLaneId, number> = { ...priorLaneCounts };
  const result = {} as Record<RobotLfoTargetId, LfoLink>;
  for (const target of ROBOT_LFO_TARGET_IDS) {
    const band = lfoBandForTarget(target, bands);
    const quiet = getUniformSeededVal(noiseMap, `robot.lfo.${target}.quiet`, offset, 0, 1) < 1 - band.lit;
    if (quiet) {
      result[target] = { lane: null, depth: 0 };
      continue;
    }
    const laneT = getUniformSeededVal(noiseMap, `robot.lfo.${target}.lane`, offset, 0, 1);
    const lane = pickLane(laneT, counts);
    counts[lane]++;
    const depthId = `robot.lfo.${target}.depth`;
    const depth = target.endsWith('.detune')
      ? detuneLinkDepth(noiseMap, depthId, offset, band)
      : quantizeToStep(getUniformSeededVal(noiseMap, depthId, offset, band.min, band.max), LFO_DEPTH_MIN, LFO_DEPTH_STEP);
    result[target] = { lane, depth };
  }
  return result;
}

/**
 * The Motion family's one derivation (docs/specs/THEME_AND_ASPECTS_REFINEMENT.md §1.5; plan T7a): a robot's glide and
 * links at `offset` under `bands` - the theme's at spawn (currentMotionBands), a Motion aspect's when the deal
 * re-derives it - with `priorLaneCounts` the lane tally of the robots before it.
 */
export function deriveMotionFields(
  noiseMap: NoiseFunction2D,
  offset: number,
  bands: Pick<BandTable, MotionBandKey>,
  priorLaneCounts: Readonly<Record<LfoLaneId, number>>,
): MotionFields {
  return { portamento: derivePortamento(noiseMap, offset, bands), lfoLinks: deriveLfoLinks(noiseMap, offset, bands, priorLaneCounts) };
}

/** The theme's Performance bands as the loading context holds them now (getBand at the draw, band-table T21). */
export function currentPerformanceBands(): Pick<BandTable, PerformanceBandKey> {
  return {
    'robot.dynamics': getBand('robot.dynamics'),
    'robot.rests': getBand('robot.rests'),
    'robot.accents': getBand('robot.accents'),
  };
}

/** What a robot draws for Performance: three 0-100 whole numbers. */
export type PerformanceFields = Pick<RobotAudioBaseline, 'dynamics' | 'rests' | 'accents'>;

/**
 * The Performance family's one derivation (docs/specs/THEME_AND_ASPECTS_REFINEMENT.md §1.5; plan T7a): a robot's
 * dynamics, rests and accents at `offset` under `bands` - the theme's at spawn (currentPerformanceBands), a Performance
 * aspect's when the deal re-derives it - each its own even draw, rounded (docs/specs/ROBOT_PERFORMANCE.md §1.4). Lifted
 * from spawnSystem.ts with its dataIds and offset unchanged.
 */
export function derivePerformanceFields(noiseMap: NoiseFunction2D, offset: number, bands: Pick<BandTable, PerformanceBandKey>): PerformanceFields {
  // Each field's dataId is its band key, as it was before the lift ('robot.dynamics', 'robot.rests', 'robot.accents').
  const draw = (key: PerformanceBandKey) =>
    Math.round(getUniformSeededVal(noiseMap, key, offset, bands[key].min, bands[key].max));
  return { dynamics: draw('robot.dynamics'), rests: draw('robot.rests'), accents: draw('robot.accents') };
}

/** A send fraction quantized in percent space (the Volume shape), so the stored value sits on the slider's
 *  1 % grid and never on a sub-percent one. */
function quantizeSend(raw: number): number {
  return quantizeToStep(raw * 100, 0, SEND_STEP_PERCENT) / 100;
}

/** The five send bands as the loading context holds them now (getBand at the draw, band-table T22). */
export function currentSendBands(): Pick<BandTable, RobotSendField> {
  return {
    reverbSend: getBand('reverbSend'),
    delaySend: getBand('delaySend'),
    gritSend: getBand('gritSend'),
    shimmerSend: getBand('shimmerSend'),
    doubleSend: getBand('doubleSend'),
  };
}

/** Turn the four raw draws into the two stored sends: a quiet roll under 1 - the row's `lit` leaves the robot without
 *  that send at all - the Delay row's 0.25 under Classic; the Reverb row's lit of 1 is never quiet, so its roll, added at
 *  band-table T22 so a theme's Reverb share is honoured like every other row's, moves no Classic robot. The bands are the
 *  caller's: the loaded world's (currentSendBands) at spawn, a Distance aspect's in the deal. Shared by the noise-map draw
 *  and spawnRobot's alea fallback. */
export function composeSends(
  reverbRaw: number,
  delayRaw: number,
  reverbQuietRoll: number,
  delayQuietRoll: number,
  bands: Pick<BandTable, RobotSendField>,
): { reverbSend: number; delaySend: number } {
  return {
    reverbSend: reverbQuietRoll < 1 - bands.reverbSend.lit ? 0 : quantizeSend(reverbRaw),
    delaySend: delayQuietRoll < 1 - bands.delaySend.lit ? 0 : quantizeSend(delayRaw),
  };
}

/**
 * The three effect room sends from their uniform draws (docs/specs/ROBOT_EFFECT_SENDS.md assumption 7): in the order
 * Grit -> Shimmer -> Double, a send lands when its roll is under its row's `lit`, unless an earlier one of the three
 * already landed; a landed send is its value draw mapped into its band, on the 1 % grid. The rest are exactly 0. Both
 * draws of every send are taken by the caller before this runs, so the draw set never depends on what lands. The bands
 * are the caller's, as composeSends' are.
 */
export function composeExclusiveSends(
  draw: Record<ExclusiveSendField, { roll: number; t: number }>,
  bands: Pick<BandTable, RobotSendField>,
): Record<ExclusiveSendField, number> {
  const sends = { gritSend: 0, shimmerSend: 0, doubleSend: 0 };
  let taken = false;
  for (const field of EXCLUSIVE_SEND_FIELDS) {
    const band = bands[field];
    if (draw[field].roll < band.lit && !taken) {
      sends[field] = quantizeSend(band.min + draw[field].t * (band.max - band.min));
      taken = true;
    }
  }
  return sends;
}

/**
 * A robot's five seeded sends at `offset` under `bands` - the loaded world's at spawn (generateRobotSends), a Distance
 * aspect's when the deal re-derives them (docs/tasks/OFF_SCREEN_REVISIONS.md Task 8: resolveBands(theme, { distance })).
 * Extracted from generateRobotSends with its dataIds, offsets and draw order unchanged, so a dealt robot is exactly what
 * it would have been had it spawned under the aspect. The three effect room sends are re-derived too and come out as
 * they were: a Distance column cannot name them (DISTANCE_BAND_KEYS).
 */
export function deriveSendFields(
  noiseMap: NoiseFunction2D,
  offset: number,
  bands: Pick<BandTable, RobotSendField>,
): Record<RobotSendField, number> {
  const reverb = bands.reverbSend;
  const delay = bands.delaySend;
  const firstTwo = composeSends(
    getUniformSeededVal(noiseMap, 'robot.send.reverb', offset, reverb.min, reverb.max),
    getUniformSeededVal(noiseMap, 'robot.send.delay', offset, delay.min, delay.max),
    getUniformSeededVal(noiseMap, 'robot.send.reverb.quiet', offset, 0, 1),
    getUniformSeededVal(noiseMap, 'robot.send.delay.quiet', offset, 0, 1),
    bands,
  );
  const draw = (field: ExclusiveSendField) => {
    const room = SEND_FIELD_ROOM[field];
    return {
      roll: getUniformSeededVal(noiseMap, `robot.send.${room}.lit`, offset),
      t: getUniformSeededVal(noiseMap, `robot.send.${room}`, offset),
    };
  };
  return {
    ...firstTwo,
    ...composeExclusiveSends({ gritSend: draw('gritSend'), shimmerSend: draw('shimmerSend'), doubleSend: draw('doubleSend') }, bands),
  };
}

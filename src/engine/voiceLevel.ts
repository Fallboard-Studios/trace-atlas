/**
 * A robot's voice level (docs/specs/ROBOT_LOUDNESS_FLOOR.md §1.3, backlog 96): an estimate, in dB, of how loud its
 * notes come out with Volume at 100 %, worked out from its sound-shaping settings alone, with no render. The loudness
 * floor and the singer's lift both read it (`loudnessFloor.ts`). Pure: no store, no clock, no Tone.
 */
import { resolveBusFilterCutoff, resolveBusFilterQ, resolveBusFilterType } from './audioEngine/busFilter';
import type { OscillatorLayer } from '@/types/layeredAudio';
import type { ADSREnvelope, RobotFilterType, WaveformType } from '@/types/Robot';

/** What the voice level reads off a robot. Nothing else moves it (spec §1.3, F4). */
export interface VoiceSettings {
  layers: readonly Pick<OscillatorLayer, 'type' | 'gain' | 'pulseWidth'>[];
  adsr: Pick<ADSREnvelope, 'attack' | 'decay' | 'sustain'>;
  filterFreq: number | undefined;
  filterQ: number | undefined;
  filterType: RobotFilterType | undefined;
  octaveRange: readonly [number, number];
}

/** The rate the biquad and the K curve are read at: the probe renders at it, and most contexts run at it. */
const SAMPLE_RATE = 48000;
/** Harmonics are counted up to here, and never more than `MAX_HARMONICS` of them. */
const TOP_HARMONIC_HZ = 12000;
const MAX_HARMONICS = 96;
/** C4, from which each octave's middle (its F sharp) is found. */
const C4_HZ = 261.6256;
/** Tone's PulseOscillator width where a layer gives none (F17: its duty is (1 + width) / 2). */
const TONE_PULSE_WIDTH_DEFAULT = 0.2;
/** What a voice with nothing to sound reads: low and finite, never -Infinity. */
const SILENT_DB = -120;

/** |H|² of the biquad b/a (a0 included) at `hz`. */
function biquadPower(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number, hz: number): number {
  const w = (2 * Math.PI * hz) / SAMPLE_RATE;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2;
  const ni = -(b1 * s1 + b2 * s2);
  const dr = a0 + a1 * c1 + a2 * c2;
  const di = -(a1 * s1 + a2 * s2);
  return (nr * nr + ni * ni) / (dr * dr + di * di);
}

/** The Web Audio biquad's power gain at `hz`: a low-pass and a high-pass read Q in dB, a band-pass as a plain Q. */
function busFilterPower(type: RobotFilterType, cutoffHz: number, q: number, hz: number): number {
  const f0 = Math.min(Math.max(cutoffHz, 10), SAMPLE_RATE / 2 - 1);
  const w0 = (2 * Math.PI * f0) / SAMPLE_RATE;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  if (type === 'bandpass') {
    const alpha = sin / (2 * Math.max(q, 0.0001));
    return biquadPower(alpha, 0, -alpha, 1 + alpha, -2 * cos, 1 - alpha, hz);
  }
  const alpha = sin / (2 * 10 ** (q / 20));
  if (type === 'highpass') {
    return biquadPower((1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha, hz);
  }
  return biquadPower((1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha, hz);
}

/** BS.1770's K curve (its shelf and its high-pass, at 48 kHz) as a power gain at `hz`. */
function kCurvePower(hz: number): number {
  return (
    biquadPower(1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, 0.73248077421585, hz) *
    biquadPower(1, -2, 1, 1, -1.99004745483398, 0.99007225036621, hz)
  );
}

/** Harmonic n's peak amplitude for a unit-peak wave of `type`; `width` is a pulse's. */
function harmonicAmplitude(type: WaveformType, n: number, width: number): number {
  switch (type) {
    case 'sine':
      return n === 1 ? 1 : 0;
    case 'square':
      return n % 2 ? 4 / (Math.PI * n) : 0;
    case 'sawtooth':
      return 2 / (Math.PI * n);
    case 'triangle':
      return n % 2 ? 8 / (Math.PI * Math.PI * n * n) : 0;
    case 'pulse':
      return (4 / (Math.PI * n)) * Math.abs(Math.sin((Math.PI * n * (1 - width)) / 2));
    default:
      return 0;
  }
}

/** The voice's mean-square power at fundamental `f`: every harmonic of every sounding layer, added in power (F1),
 *  each weighed by the bus filter and the K curve. */
function voicePowerAt(
  layers: VoiceSettings['layers'],
  filter: { type: RobotFilterType; cutoffHz: number; q: number },
  f: number,
): number {
  const count = Math.min(MAX_HARMONICS, Math.floor(TOP_HARMONIC_HZ / f));
  let total = 0;
  for (let n = 1; n <= count; n++) {
    const hz = n * f;
    const weight = busFilterPower(filter.type, filter.cutoffHz, filter.q, hz) * kCurvePower(hz);
    for (const layer of layers) {
      const width = Number.isFinite(layer.pulseWidth) ? (layer.pulseWidth as number) : TONE_PULSE_WIDTH_DEFAULT;
      const amplitude = harmonicAmplitude(layer.type, n, width) * layer.gain;
      total += ((amplitude * amplitude) / 2) * weight;
    }
  }
  return total;
}

/**
 * The voice's spectrum, in dB: for the middle of each octave in its range, the power of every harmonic of every
 * sounding layer (gain above 0) through the bus filter and the K curve, averaged in power over the octaves. The
 * filter's cutoff, Q and type resolve as the engine resolves them. Nothing to sound reads low and finite.
 */
export function voiceSpectrumDb(voice: VoiceSettings): number {
  const layers = voice.layers.filter((layer) => layer.gain > 0);
  const filter = {
    type: resolveBusFilterType(voice.filterType),
    cutoffHz: resolveBusFilterCutoff(voice.filterFreq),
    q: resolveBusFilterQ(voice.filterQ),
  };
  const low = Math.min(voice.octaveRange[0], voice.octaveRange[1]);
  const high = Math.max(voice.octaveRange[0], voice.octaveRange[1]);
  let sum = 0;
  let octaves = 0;
  for (let octave = low; octave <= high; octave++) {
    sum += voicePowerAt(layers, filter, C4_HZ * 2 ** (octave - 4) * Math.SQRT2);
    octaves++;
  }
  const power = octaves > 0 ? sum / octaves : 0;
  return power > 0 ? Math.max(SILENT_DB, 10 * Math.log10(power)) : SILENT_DB;
}

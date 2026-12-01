import { describe, it, expect } from 'vitest';
import { OWN_LEVEL_OFFSET_DB, SUNG_LEVEL_OFFSET_DB } from './audioEngine/headroom';
import {
  estimateVoiceLevel,
  ownVoiceLevel,
  sungVoiceLevel,
  voiceSpectrumDb,
  type VoiceSettings,
} from './voiceLevel';
import type { WaveformType } from '@/types/Robot';

// The middle of octave o (its F sharp), as spec §1.3 writes it: worked out here, not read from the module.
const middleHz = (octave: number) => 261.6256 * 2 ** (octave - 4) * Math.SQRT2;
const toDb = (power: number) => 10 * Math.log10(power);
const fromDb = (db: number) => 10 ** (db / 10);

const layer = (type: WaveformType, gain = 1, pulseWidth?: number) => ({ type, gain, pulseWidth });

/** One sounding layer, the filter open (a cutoff of 0), one octave, no envelope to speak of. */
function voice(patch: Partial<VoiceSettings> = {}): VoiceSettings {
  return {
    layers: [layer('sine')],
    adsr: { attack: 0, decay: 0.1, sustain: 1 },
    filterFreq: 0,
    filterQ: 1,
    filterType: 'lowpass',
    octaveRange: [5, 5],
    ...patch,
  };
}

describe('voiceSpectrumDb: the voice spectrum through the bus filter and the K curve (roadmap backlog 96, Task 1)', () => {
  it('reads a unit sine with the filter open at about its mean square, -3 dB, the K curve near 0 dB mid-range', () => {
    const level = voiceSpectrumDb(voice());
    expect(level).toBeGreaterThan(-3.5);
    expect(level).toBeLessThan(-1.5);
  });

  it('weighs by the K curve: about 4 dB more for a sine on its high shelf, and less for one under its low cut', () => {
    const mid = voiceSpectrumDb(voice({ octaveRange: [5, 5] }));
    const shelf = voiceSpectrumDb(voice({ octaveRange: [8, 8] }));
    const deep = voiceSpectrumDb(voice({ octaveRange: [0, 0] }));
    expect(shelf - mid).toBeGreaterThan(2.5);
    expect(shelf - mid).toBeLessThan(4.5);
    expect(mid - deep).toBeGreaterThan(3);
  });

  describe('the bus filter', () => {
    const bandAt = (centreHz: number, type: WaveformType) =>
      voiceSpectrumDb(voice({ layers: [layer(type)], filterType: 'bandpass', filterFreq: centreHz, filterQ: 5 }));

    it('reads a sine an octave under a band-pass centre far under the same sine at the centre', () => {
      const atCentre = bandAt(middleHz(5), 'sine');
      const octaveUnder = bandAt(middleHz(6), 'sine');
      expect(atCentre - octaveUnder).toBeGreaterThan(12);
    });

    it('takes less from a sawtooth an octave under the band than from a sine: its second harmonic is at the centre', () => {
      const sineLoss = bandAt(middleHz(5), 'sine') - bandAt(middleHz(6), 'sine');
      const sawLoss = bandAt(middleHz(5), 'sawtooth') - bandAt(middleHz(6), 'sawtooth');
      expect(sawLoss).toBeGreaterThan(0);
      expect(sawLoss).toBeLessThan(sineLoss - 6);
    });

    it('lowers a sine under a low-pass cutoff below its fundamental, and not under one far over it', () => {
      const open = voiceSpectrumDb(voice());
      const under = voiceSpectrumDb(voice({ filterFreq: middleHz(5) / 4 }));
      const farOver = voiceSpectrumDb(voice({ filterFreq: middleHz(5) * 16 }));
      expect(open - under).toBeGreaterThan(18);
      expect(Math.abs(open - farOver)).toBeLessThan(0.1);
    });

    it('reads a cutoff of 0 as the open filter (the resolver opens it to 20 kHz)', () => {
      expect(voiceSpectrumDb(voice({ filterFreq: 0 }))).toBe(voiceSpectrumDb(voice({ filterFreq: 20000 })));
    });

    it('reads an absent or NaN cutoff, Q and type as the engine does (1200 Hz, Q 1, low-pass)', () => {
      const resolved = voiceSpectrumDb(voice({ filterFreq: 1200, filterQ: 1, filterType: 'lowpass' }));
      expect(voiceSpectrumDb(voice({ filterFreq: undefined, filterQ: undefined, filterType: undefined }))).toBe(resolved);
      expect(voiceSpectrumDb(voice({ filterFreq: Number.NaN, filterQ: Number.NaN }))).toBe(resolved);
    });

    it('lowers a voice under a high-pass over its range', () => {
      const open = voiceSpectrumDb(voice({ layers: [layer('sawtooth')] }));
      const highPass = voiceSpectrumDb(
        voice({ layers: [layer('sawtooth')], filterType: 'highpass', filterFreq: middleHz(5) * 8 }),
      );
      expect(open - highPass).toBeGreaterThan(6);
    });

    it('reads a low-pass Q in dB: Q 12 at the cutoff is 12 dB over Q 0 there (a plain Q 12 would be 21.6)', () => {
      const atCutoff = (filterQ: number) => voiceSpectrumDb(voice({ filterFreq: middleHz(5), filterQ }));
      expect(atCutoff(12) - atCutoff(0)).toBeCloseTo(12, 2);
    });

    it('reads a band-pass Q as a plain Q: a sine at the centre passes whole whatever the Q', () => {
      const atCentre = (filterQ: number) =>
        voiceSpectrumDb(voice({ filterType: 'bandpass', filterFreq: middleHz(5), filterQ }));
      expect(atCentre(8) - atCentre(2)).toBeCloseTo(0, 6);
      expect(atCentre(8) - voiceSpectrumDb(voice())).toBeCloseTo(0, 1);
    });
  });

  describe('the layers', () => {
    it('adds 6 dB when every layer gain doubles', () => {
      const layers = [layer('sawtooth', 0.4), layer('triangle', 0.3)];
      const doubled = layers.map((l) => ({ ...l, gain: l.gain * 2 }));
      expect(voiceSpectrumDb(voice({ layers: doubled })) - voiceSpectrumDb(voice({ layers }))).toBeCloseTo(
        20 * Math.log10(2),
        6,
      );
    });

    it('adds nothing for a muted layer', () => {
      const one = voiceSpectrumDb(voice({ layers: [layer('sawtooth', 0.7)] }));
      expect(voiceSpectrumDb(voice({ layers: [layer('sawtooth', 0.7), layer('square', 0)] }))).toBe(one);
    });

    it('adds a second sounding layer in power: two equal sines are 3 dB over one, not 6', () => {
      const one = voiceSpectrumDb(voice());
      expect(voiceSpectrumDb(voice({ layers: [layer('sine'), layer('sine')] })) - one).toBeCloseTo(
        10 * Math.log10(2),
        6,
      );
    });

    it('sums the two layers powers: a sine and a sawtooth read the power sum of each alone', () => {
      const sine = voiceSpectrumDb(voice({ layers: [layer('sine', 0.5)] }));
      const saw = voiceSpectrumDb(voice({ layers: [layer('sawtooth', 0.8)] }));
      const both = voiceSpectrumDb(voice({ layers: [layer('sine', 0.5), layer('sawtooth', 0.8)] }));
      expect(both).toBeCloseTo(toDb(fromDb(sine) + fromDb(saw)), 6);
    });

    it('reads a pulse width near 1 under one at Tone default width (0.2), and an absent width as that default', () => {
      const atDefault = voiceSpectrumDb(voice({ layers: [layer('pulse', 1, 0.2)] }));
      expect(voiceSpectrumDb(voice({ layers: [layer('pulse')] }))).toBe(atDefault);
      expect(voiceSpectrumDb(voice({ layers: [layer('pulse', 1, Number.NaN)] }))).toBe(atDefault);
      expect(atDefault - voiceSpectrumDb(voice({ layers: [layer('pulse', 1, 0.95)] }))).toBeGreaterThan(6);
    });

    it('reads a square louder than a sawtooth, and a sawtooth louder than a triangle, at one gain', () => {
      const of = (type: WaveformType) => voiceSpectrumDb(voice({ layers: [layer(type)] }));
      expect(of('square')).toBeGreaterThan(of('sawtooth'));
      expect(of('sawtooth')).toBeGreaterThan(of('triangle'));
    });
  });

  describe('the octaves', () => {
    it('averages the power of every octave in the range, not the dB, and not the top octave alone', () => {
      const band = { filterType: 'bandpass' as const, filterFreq: middleHz(4), filterQ: 3 };
      const each = [3, 4, 5].map((o) => voiceSpectrumDb(voice({ ...band, octaveRange: [o, o] })));
      const meanPower = (each.reduce((sum, db) => sum + fromDb(db), 0)) / each.length;
      expect(voiceSpectrumDb(voice({ ...band, octaveRange: [3, 5] }))).toBeCloseTo(toDb(meanPower), 6);
    });

    it('reads a range written high first as the same range', () => {
      const band = { filterType: 'bandpass' as const, filterFreq: middleHz(4), filterQ: 3 };
      expect(voiceSpectrumDb(voice({ ...band, octaveRange: [5, 3] }))).toBe(
        voiceSpectrumDb(voice({ ...band, octaveRange: [3, 5] })),
      );
    });
  });

  describe('a voice with nothing to read', () => {
    it('reads no sounding layer as a finite low value, never NaN or -Infinity', () => {
      for (const layers of [[], [layer('sine', 0)], [layer('sawtooth', Number.NaN)]]) {
        const level = voiceSpectrumDb(voice({ layers }));
        expect(Number.isFinite(level)).toBe(true);
        expect(level).toBeLessThan(-100);
      }
    });

    it('reads a NaN layer gain as a muted layer, not as silencing the layers beside it', () => {
      const saw = voiceSpectrumDb(voice({ layers: [layer('sawtooth', 0.7)] }));
      expect(voiceSpectrumDb(voice({ layers: [layer('sawtooth', 0.7), layer('sine', Number.NaN)] }))).toBe(saw);
    });

    it('reads a NaN octave range as a finite value', () => {
      const level = voiceSpectrumDb(voice({ octaveRange: [Number.NaN, Number.NaN] }));
      expect(Number.isFinite(level)).toBe(true);
    });
  });
});

type Adsr = VoiceSettings['adsr'];

/** Tone's envelope at time t after the attack starts, as Envelope.triggerAttack and
 *  Param.exponentialApproachValueAtTime schedule it (spec F17): a straight attack, then an approach to the sustain
 *  with time constant ln(decay + 1) / ln(200) until 90 % of the decay, then a straight ramp onto the sustain. */
function toneEnvelope(t: number, { attack, decay, sustain }: Adsr): number {
  if (t < attack) return t / attack;
  if (!(decay > 0 && sustain < 1)) return 1;
  const u = t - attack;
  const tau = Math.log(decay + 1) / Math.log(200);
  if (u < 0.9 * decay) return sustain + (1 - sustain) * Math.exp(-u / tau);
  if (u < decay) {
    const from = sustain + (1 - sustain) * Math.exp((-0.9 * decay) / tau);
    return from + ((sustain - from) * (u - 0.9 * decay)) / (0.1 * decay);
  }
  return sustain;
}

/** The envelope mean square over a note first `seconds`, in dB, by sampling: the closed form's oracle. */
function sampledEnvelopeDb(adsr: Adsr, seconds: number): number {
  const steps = 200_000;
  let sum = 0;
  for (let i = 0; i < steps; i++) sum += toneEnvelope(((i + 0.5) / steps) * seconds, adsr) ** 2;
  return toDb(sum / steps);
}

describe('estimateVoiceLevel: the spectrum plus the envelope share over a note (roadmap backlog 96, Task 2)', () => {
  const withAdsr = (adsr: Adsr) => voice({ layers: [layer('sawtooth', 0.6)], adsr });
  const share = (adsr: Adsr, seconds: number) =>
    estimateVoiceLevel(withAdsr(adsr), seconds) - voiceSpectrumDb(withAdsr(adsr));

  it('lowers the level for an attack longer than the note, and a longer note recovers it', () => {
    const slow = { attack: 2, decay: 0.1, sustain: 1 };
    // A straight climb to a third of the way: its mean square over the first second is 1 / 12.
    expect(share(slow, 1)).toBeCloseTo(toDb(1 / 12), 6);
    // Over 8 s: the climb (2 / 3 of a second at full) and 6 s at full, out of 8.
    expect(share(slow, 8)).toBeCloseTo(toDb((2 / 3 + 6) / 8), 6);
    expect(share(slow, 8)).toBeGreaterThan(share(slow, 1));
  });

  it('lowers a long note for a lower sustain, and does not move a note shorter than the attack', () => {
    const at = (sustain: number, seconds: number) => share({ attack: 0.5, decay: 0.3, sustain }, seconds);
    expect(at(0.3, 2)).toBeLessThan(at(0.8, 2) - 3);
    expect(at(0.3, 0.4)).toBe(at(0.8, 0.4));
  });

  it('adds 0 dB at any note length for an attack of 0 and a sustain of 1', () => {
    for (const seconds of [0.05, 1, 2, 10]) {
      expect(share({ attack: 0, decay: 0.4, sustain: 1 }, seconds)).toBeCloseTo(0, 10);
    }
  });

  it('follows Tone decay: the approach, its closing straight ramp, and the hold on the sustain', () => {
    const adsr = { attack: 0.1, decay: 0.8, sustain: 0.25 };
    // Inside the attack, inside the approach, inside the closing ramp (0.82 to 0.9 s), and on the sustain.
    for (const seconds of [0.05, 0.5, 0.85, 2]) {
      expect(share(adsr, seconds)).toBeCloseTo(sampledEnvelopeDb(adsr, seconds), 3);
    }
    expect(share({ attack: 0, decay: 2, sustain: 0 }, 1.5)).toBeCloseTo(
      sampledEnvelopeDb({ attack: 0, decay: 2, sustain: 0 }, 1.5),
      3,
    );
  });

  it('holds the peak for a decay of 0, as Tone does (it decays only for a decay and a sustain under 1)', () => {
    expect(share({ attack: 0.2, decay: 0, sustain: 0.1 }, 1)).toBeCloseTo(
      share({ attack: 0.2, decay: 0.5, sustain: 1 }, 1),
      10,
    );
  });

  it('reads NaN and negative envelope fields, and a note length that is not a positive number, as finite', () => {
    const odd = [
      { attack: Number.NaN, decay: Number.NaN, sustain: Number.NaN },
      { attack: -1, decay: -1, sustain: -1 },
      { attack: 0.3, decay: 0.2, sustain: 2 },
    ];
    for (const adsr of odd) {
      for (const seconds of [1, 0, -1, Number.NaN]) {
        expect(Number.isFinite(estimateVoiceLevel(withAdsr(adsr), seconds))).toBe(true);
      }
    }
  });

  it('reads a NaN sustain as 1, which Tone never decays to (NaN < 1 is false)', () => {
    expect(share({ attack: 0.2, decay: 0.5, sustain: Number.NaN }, 1)).toBeCloseTo(
      share({ attack: 0.2, decay: 0.5, sustain: 1 }, 1),
      10,
    );
  });

  it('reads the spectrum alone for a note length that is not a positive finite number', () => {
    const v = withAdsr({ attack: 0.3, decay: 0.2, sustain: 0.5 });
    for (const seconds of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(estimateVoiceLevel(v, seconds)).toBe(voiceSpectrumDb(v));
    }
  });

  it('reads the own level at 1 s and the sung level at 2 s, each plus its offset', () => {
    const v = withAdsr({ attack: 0.4, decay: 0.5, sustain: 0.5 });
    expect(ownVoiceLevel(v)).toBe(estimateVoiceLevel(v, 1) + OWN_LEVEL_OFFSET_DB);
    expect(sungVoiceLevel(v)).toBe(estimateVoiceLevel(v, 2) + SUNG_LEVEL_OFFSET_DB);
  });
});

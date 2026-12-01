import { describe, it, expect } from 'vitest';
import { voiceSpectrumDb, type VoiceSettings } from './voiceLevel';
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

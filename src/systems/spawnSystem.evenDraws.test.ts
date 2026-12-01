// ========================================
// IMPORTS
// ========================================
import { describe, it, expect } from 'vitest';
import alea from 'alea';
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import type { AudioAttributes } from '../types/Robot';
import { CLASSIC } from '../data/bands/classic';
import { getCentredSeededVal, getUniformSeededVal } from '../utils/getSeededVal';
import { quantizeToStep } from '../utils/math';
import { outerTenths } from '../testUtils/spread';
import { OCTAVE_REGISTERS as REGISTERS } from '../data/octaveRegisters';
import { resolveBands } from '../data/bands/resolveBands';
import { ASPECT_IDS_BY_FAMILY } from '../data/bands/aspects';
import { withLoading } from '../data/bands/loadingContext';
import type { ThemeId } from '../data/bands/themes';
import { audibleDensityBand, currentVoiceBands, deriveVoiceFields } from './robotFieldDerivation';
import { SIM_SEED_COORDS, simNoiseMap } from './lifecycleSim';
import { applyDealToBaselines } from './aspectDeal';
import { companyFounders, generateAudioAttributes, generateCompanyMembership, generateRobotRosterBaseline } from './spawnSystem';

// ========================================
// THE SAMPLE
// ========================================
// Even Seeded Draws (docs/specs/EVEN_SEEDED_DRAWS.md §5.1): spawnSystem.ts's own draws over seeded locale maps, run
// through the real generators. This file mocks nothing, unlike spawnSystem.test.ts, whose spies and forced draws would
// leak into a distribution. 2,000 worlds x 12 robots: about 3,000 gliders, and every tolerance below at least 3
// standard deviations of its share.
const ROBOTS_PER_WORLD = 12;
const SLOTS = Array.from({ length: 2000 }, (_, i) => createNoise2D(alea(`attributes:${i}`))).flatMap((noiseMap) =>
  Array.from({ length: ROBOTS_PER_WORLD }, (_, offset) => ({ noiseMap, offset })),
);
const ATTRIBUTES = SLOTS.map(({ noiseMap, offset }) => generateAudioAttributes(noiseMap, offset));

/** The top-level pulse width generateAudioAttributes seeds; AudioAttributes no longer types it (layers carry their own). */
const pulseWidthOf = (a: AudioAttributes) => (a as AudioAttributes & { pulseWidth?: number }).pulseWidth;

const OCTAVE_REGISTERS: [number, number][] = [[1, 3], [2, 4], [3, 5], [4, 6], [5, 7]];

// ========================================
// TESTS
// ========================================

describe('generateAudioAttributes — glide, register, phase and pulse width even, detune centred (Even Seeded Draws T7)', () => {
  it('every register seeds its even share: 20 % of robots each (+/-3 points)', () => {
    for (const [low, high] of OCTAVE_REGISTERS) {
      const share = ATTRIBUTES.filter((a) => a.octaveRange?.[0] === low && a.octaveRange?.[1] === high).length / ATTRIBUTES.length;
      expect(share, `register ${low}-${high}`).toBeGreaterThanOrEqual(0.17);
      expect(share, `register ${low}-${high}`).toBeLessThanOrEqual(0.23);
    }
  });

  it('a glider\'s glide time fills its band: 8-12 % of gliders in each outer tenth of 0.05-0.2 s', () => {
    const glides = ATTRIBUTES.map((a) => a.portamento ?? 0).filter((p) => p > 0);
    const { bottom, top } = outerTenths(glides, CLASSIC['robot.portamento']);
    expect(bottom, 'bottom tenth').toBeGreaterThanOrEqual(0.08);
    expect(bottom, 'bottom tenth').toBeLessThanOrEqual(0.12);
    expect(top, 'top tenth').toBeGreaterThanOrEqual(0.08);
    expect(top, 'top tenth').toBeLessThanOrEqual(0.12);
  });

  it('phase and pulse width fill their bands: 8-12 % of robots in each outer tenth', () => {
    const fields = {
      phase: { values: ATTRIBUTES.map((a) => a.phase ?? 0), band: { min: 0, max: 361 } },
      pulseWidth: { values: ATTRIBUTES.map((a) => pulseWidthOf(a) ?? 0.5), band: { min: 0.05, max: 0.95 } },
    };
    for (const [field, { values, band }] of Object.entries(fields)) {
      const { bottom, top } = outerTenths(values, band);
      expect(bottom, `${field} bottom tenth`).toBeGreaterThanOrEqual(0.08);
      expect(bottom, `${field} bottom tenth`).toBeLessThanOrEqual(0.12);
      expect(top, `${field} top tenth`).toBeGreaterThanOrEqual(0.08);
      expect(top, `${field} top tenth`).toBeLessThanOrEqual(0.12);
    }
  });

  it('the robot detune is centred on 0 cents: median 0, +4 or more and -4 or less each 1-5 % of robots, every whole cent from -5 to 5', () => {
    const detunes = ATTRIBUTES.map((a) => a.detune ?? 0).sort((a, b) => a - b);
    expect(detunes[Math.floor(detunes.length / 2)]).toBe(0);
    const high = detunes.filter((d) => d >= 4).length / detunes.length;
    const low = detunes.filter((d) => d <= -4).length / detunes.length;
    for (const [side, share] of [['+4 or more', high], ['-4 or less', low]] as const) {
      expect(share, side).toBeGreaterThanOrEqual(0.01);
      expect(share, side).toBeLessThanOrEqual(0.05);
    }
    expect(new Set(detunes)).toEqual(new Set(Array.from({ length: 11 }, (_, i) => i - 5)));
  });

  it('guard: 12.5 % of robots glide (+/-2 points), the share as heard', () => {
    const gliders = ATTRIBUTES.filter((a) => (a.portamento ?? 0) > 0).length / ATTRIBUTES.length;
    expect(gliders).toBeGreaterThanOrEqual(0.105);
    expect(gliders).toBeLessThanOrEqual(0.145);
  });

  it('each of the six draws is the even draw at its own dataId and the robot\'s offset, and the detune the centred one', () => {
    const portamento = CLASSIC['robot.portamento'];
    for (const { noiseMap, offset } of SLOTS.slice(0, 120)) {
      const a = generateAudioAttributes(noiseMap, offset);
      const even = (dataId: string, min = 0, max = 1) => getUniformSeededVal(noiseMap, dataId, offset, min, max);
      const glider = even('robot.audio.portamento.glider') < portamento.lit;
      expect(a.portamento).toBe(glider ? quantizeToStep(even('robot.audio.portamento', portamento.min, portamento.max), 0, 0.01) : 0);
      expect(a.octaveRange).toEqual(OCTAVE_REGISTERS[Math.floor(even('robot.audio.register', 0, OCTAVE_REGISTERS.length))]);
      expect(a.phase).toBe(Math.floor(even('robot.audio.phase', 0, 361)));
      expect(pulseWidthOf(a)).toBe(even('robot.audio.pulseWidth', 0.05, 0.95));
      expect(a.detune).toBe(Math.round(getCentredSeededVal(noiseMap, 'robot.audio.detune', offset, -5, 5)));
    }
  });

  it('fallback: over a constant-zero map (no locale noise) every field is still in its band', () => {
    const zero: NoiseFunction2D = () => 0;
    for (let offset = 0; offset < 12; offset++) {
      const a = generateAudioAttributes(zero, offset);
      expect(a.portamento === 0 || ((a.portamento ?? 0) >= 0.05 - 1e-9 && (a.portamento ?? 0) <= 0.2 + 1e-9)).toBe(true);
      expect(OCTAVE_REGISTERS).toContainEqual(a.octaveRange);
      expect(a.phase).toBeGreaterThanOrEqual(0);
      expect(a.phase).toBeLessThanOrEqual(360);
      expect(a.detune).toBeGreaterThanOrEqual(-5);
      expect(a.detune).toBeLessThanOrEqual(5);
      expect(pulseWidthOf(a)).toBeGreaterThanOrEqual(0.05);
      expect(pulseWidthOf(a)).toBeLessThanOrEqual(0.95);
    }
  });
});

describe('generateRobotRosterBaseline — the attack rail', () => {
  // 300 worlds x 12 robots under Classic, copies included (a copy takes its source's attack and density together).
  const ROSTER = Array.from({ length: 300 }, (_, i) => createNoise2D(alea(`rail:${i}`))).flatMap((noiseMap) =>
    generateRobotRosterBaseline(noiseMap, ROBOTS_PER_WORLD),
  );

  it('no robot seeds a density denser than its attack lets a note reach', () => {
    for (const robot of ROSTER) {
      const { max } = audibleDensityBand(CLASSIC['robot.rhythmicDensity'], robot.audioAttributes.adsr.attack, CLASSIC.bpm);
      expect(robot.rhythmicDensity, `attack ${robot.audioAttributes.adsr.attack}`).toBeLessThanOrEqual(Math.ceil(max));
    }
  });

  it('the rail binds: some robots seed under a narrowed band, and fast attacks still reach the top of the band', () => {
    const narrowed = ROSTER.filter((r) => audibleDensityBand(CLASSIC['robot.rhythmicDensity'], r.audioAttributes.adsr.attack, CLASSIC.bpm).max < 100);
    expect(narrowed.length).toBeGreaterThan(ROSTER.length * 0.2);
    expect(ROSTER.some((r) => r.rhythmicDensity >= 95)).toBe(true);
  });
});

// docs/tasks/ROBOT_LOUDNESS_FLOOR.md Task 14 (spec §1.6): over the 121 sim worlds, no robot the seed deals is band-pass,
// pure (every sounding layer a sine or a triangle) and in the low octaves (bass, low or mid).
describe('the seed rule over the 121 sim worlds (Robot Loudness Floor Task 14)', () => {
  const LOW_OCTAVES = [REGISTERS.bass, REGISTERS.low, REGISTERS.mid].map((range) => range.join('-'));
  const isLow = (range: readonly [number, number] | undefined) => range !== undefined && LOW_OCTAVES.includes(range.join('-'));
  const isPure = (a: Pick<AudioAttributes, 'layers'>) => {
    const sounding = (a.layers ?? []).filter((layer) => layer.gain > 0);
    return sounding.length > 0 && sounding.every((layer) => layer.type === 'sine' || layer.type === 'triangle');
  };
  const allThree = (a: AudioAttributes) => a.filterType === 'bandpass' && isPure(a) && isLow(a.octaveRange);
  const voiceOf = (a: Pick<AudioAttributes, 'filterFreq' | 'filterQ' | 'filterType' | 'waveform' | 'layers'>) => ({
    filterFreq: a.filterFreq, filterQ: a.filterQ, filterType: a.filterType, waveform: a.waveform, layers: a.layers,
  });

  /** Each world's roster as the seed deals it under `theme`, with the spawn index each robot's voice is drawn at (a
   *  company member's founder's, B6) and the voice drawn there at `high`, the coin's own. */
  function grid(theme: ThemeId) {
    return withLoading({ theme, aspects: {} }, () =>
      SIM_SEED_COORDS.map(({ x, y }) => {
        const noiseMap = simNoiseMap(x, y);
        const founders = companyFounders(generateCompanyMembership(noiseMap, ROBOTS_PER_WORLD));
        return generateRobotRosterBaseline(noiseMap, ROBOTS_PER_WORLD).map((robot, i) => {
          const at = founders.get(i) ?? i;
          return { key: `${x}:${y} robot ${i}`, noiseMap, at, robot, coin: deriveVoiceFields(noiseMap, at, currentVoiceBands(), REGISTERS.high) };
        });
      }).flat(),
    );
  }

  for (const theme of ['classic', 'trench'] as const) {
    describe(theme, () => {
      const ROBOTS = grid(theme);

      it('no robot is all three: band-pass, pure and in the low octaves', () => {
        expect(ROBOTS).toHaveLength(121 * ROBOTS_PER_WORLD);
        for (const { key, robot } of ROBOTS) expect(allThree(robot.audioAttributes), key).toBe(false);
      });

      it('every voice is the coin\'s, but for the filter type of the robots the rule changes, each one a low-pass', () => {
        let changed = 0;
        for (const { key, robot, coin } of ROBOTS) {
          const voice = voiceOf(robot.audioAttributes);
          if (voice.filterType !== coin.filterType) {
            changed++;
            expect(voice, key).toStrictEqual({ ...coin, filterType: 'lowpass' });
            expect(isLow(robot.audioAttributes.octaveRange) && isPure(coin), key).toBe(true);
          } else {
            expect(voice, key).toStrictEqual(coin);
          }
        }
        expect(changed).toBeGreaterThan(0); // precondition: the rule has robots to change in this theme
      });
    });
  }

  // Six aspects over 121 worlds is about 17,000 voices at some 0.15 ms each, and as many coins: past the default 5 s.
  it('each Voice aspect, dealt by the deal pass over every Classic world, deals none of the three either', { timeout: 30_000 }, () => {
    const ROBOT_IDS = Array.from({ length: ROBOTS_PER_WORLD }, (_, i) => `robot-${i}`);
    const WORLDS = SIM_SEED_COORDS.map(({ x, y }) => {
      const noiseMap = simNoiseMap(x, y);
      return {
        x, y, noiseMap,
        baselines: generateRobotRosterBaseline(noiseMap, ROBOTS_PER_WORLD),
        founders: companyFounders(generateCompanyMembership(noiseMap, ROBOTS_PER_WORLD)),
      };
    });
    let pureLowCoins = 0;
    for (const voice of ASPECT_IDS_BY_FAMILY.voice) {
      for (const { x, y, noiseMap, baselines, founders } of WORLDS) {
        const dealt = applyDealToBaselines(baselines, ROBOT_IDS, [], { theme: 'classic', aspects: { voice: [voice] } }, noiseMap);
        dealt.forEach((robot, i) => {
          expect(robot.loadedUnder, `${voice} ${x}:${y} robot ${i}`).toEqual({ voice }); // precondition: every robot dealt
          expect(allThree(robot.audioAttributes), `${voice} ${x}:${y} robot ${i}`).toBe(false);
          const coin = deriveVoiceFields(noiseMap, founders.get(i) ?? i, resolveBands('classic', { voice }), REGISTERS.high);
          if (coin.filterType === 'bandpass' && isPure(coin) && isLow(robot.audioAttributes.octaveRange)) pureLowCoins++;
        });
      }
    }
    expect(pureLowCoins).toBeGreaterThan(0); // precondition: the aspects' coins land on robots the rule must change
  });

  it('the coin is still 0.4 of the accent robots; the dealt band-pass share is a little under it (0.33-0.38)', () => {
    const accents = ATTRIBUTES.filter((a) => a.filterQ !== 1);
    const dealt = accents.filter((a) => a.filterType === 'bandpass').length / accents.length;
    expect(dealt).toBeGreaterThanOrEqual(0.33);
    expect(dealt).toBeLessThanOrEqual(0.38);
  });
});

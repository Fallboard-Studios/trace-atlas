// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, vi } from 'vitest';

import { buildHudLines, hudStatus } from './hudLines';
import * as form from '../../engine/songForm';
import { resolveBands, songBandsOf } from '../../data/bands/resolveBands';
import { BYPASS_KEYS } from '../../engine/audioEngine/bypassCell';
import { initDiagState, type DiagState } from '../../utils/audioHealth';
import type { DiagInfo, DiagSnapshot } from '../../engine/audioDiagnostics';
import { chordAt, openSong, songOf, stepSong } from '../../engine/songForm';
import { outOn, songShareOn } from '../../engine/sectionGroups';
import { parseWritten } from '../../engine/chordWalk';
import { isSungBar, sectionTune } from '../../engine/songSingers';
import { worldKeyOf } from '../../utils/worldKey';
import type { LaidGroup, LaidSection, SongPin, SongSection, SongState } from '../../types/song';

// ========================================
// HELPERS
// ========================================

const baseInfo: DiagInfo = {
  latencyHint: 'interactive',
  lookAheadMs: 100,
  baseLatencyMs: 10,
  outputLatencyMs: 30,
  voices: 3,
  maxVoices: 16,
  transport: 'started',
  linksOn: 5,
  linksTotal: 7,
  bankRunning: 2,
  audibleRobots: 5,
  totalRobots: 12,
  robotLoad: 1,
  effectsLoad: 1,
  soundingRobots: 5,
  maxAudibleRobots: 12,
  fxConnected: 2,
  effectsHeldOff: false,
  reverbHeldOff: false,
  transportEvents: 37,
};

const snap = (timing: Partial<DiagState> = {}, info: Partial<DiagInfo> = {}): DiagSnapshot => ({
  timing: { ...initDiagState(0), ctxState: 'running', clockRate: 1, fps: 58, lagMs: 4, maxLagMs: 220, ...timing },
  info: { ...baseInfo, ...info },
});

const world = { seed: 'bravo', x: -150, y: 90 };

// ========================================
// TESTS
// ========================================

describe('hudStatus', () => {
  it('is ok when the context runs, the clock advances, and frames are flowing', () => {
    expect(hudStatus(snap())).toBe('ok');
  });

  it('is bad when the context is not running', () => {
    expect(hudStatus(snap({ ctxState: 'suspended' }))).toBe('bad');
    expect(hudStatus(snap({ ctxState: 'interrupted' }))).toBe('bad');
  });

  it('is bad when the audio clock is stalled or the UI frames have stopped', () => {
    expect(hudStatus(snap({ clockRate: 0.1 }))).toBe('bad');
    expect(hudStatus(snap({ fps: 0 }))).toBe('bad');
  });

  it('is ok (not bad) before the first two samples exist', () => {
    expect(hudStatus(snap({ clockRate: null, fps: null }))).toBe('ok');
  });
});

describe('hudStatus — silent output and non-finite samples', () => {
  it('is bad while the master is silent with notes sounding, and ok again afterwards', () => {
    expect(hudStatus(snap({ silentActive: true }))).toBe('bad');
    expect(hudStatus(snap({ silentActive: false }))).toBe('ok');
  });

  it('is bad while either tap holds non-finite samples', () => {
    expect(hudStatus(snap({ masterNonFinite: true }))).toBe('bad');
    expect(hudStatus(snap({ preNonFinite: true }))).toBe('bad');
    expect(hudStatus(snap({ masterNonFinite: false, preNonFinite: false }))).toBe('ok');
  });

  it('still reports the existing and underrun conditions alongside', () => {
    expect(hudStatus(snap({ ctxState: 'suspended' }))).toBe('bad');
    expect(hudStatus(snap({ underrunActive: true, silentActive: false }))).toBe('bad');
  });
});

describe('hudStatus — playback underruns', () => {
  it('is bad while underruns are occurring, and ok again once they have stopped', () => {
    expect(hudStatus(snap({ underrunActive: true }))).toBe('bad');
    expect(hudStatus(snap({ underrunActive: false }))).toBe('ok');
  });

  it('still reports the existing bad conditions when underruns are not active', () => {
    expect(hudStatus(snap({ ctxState: 'suspended', underrunActive: false }))).toBe('bad');
    expect(hudStatus(snap({ clockRate: 0.1, underrunActive: false }))).toBe('bad');
  });
});

describe('buildHudLines', () => {
  it('shows the pinned world, so a screenshot identifies what was loaded', () => {
    const text = buildHudLines(snap(), world, 65_000).join('\n');
    expect(text).toContain('bravo');
    expect(text).toContain('-150,90');
    expect(text).toContain('1:05');
  });

  it('labels an unpinned seed as random', () => {
    const text = buildHudLines(snap(), { seed: null, x: 1, y: 2 }, 0).join('\n');
    expect(text).toMatch(/random/i);
  });

  it('shows context state, audio clock rate, and transport', () => {
    const text = buildHudLines(snap({ ctxState: 'suspended', clockRate: 0.42 }), world, 0).join('\n');
    expect(text).toContain('suspended');
    expect(text).toContain('x0.42');
    expect(text).toContain('started');
  });

  it('shows the pending Transport event count on the transport line (backlog 27, the long-run column)', () => {
    const lines = buildHudLines(snap(), world, 0);
    expect(lines[1]).toContain('transport started');
    expect(lines[1]).toContain('events 37');
  });

  it('shows a dash for an unknown Transport event count, never null or NaN', () => {
    const text = buildHudLines(snap({}, { transportEvents: null }), world, 0).join('\n');
    expect(text).toContain('events -');
    expect(text).not.toMatch(/null|NaN/);
  });

  it('shows the output latency after the base latency, and a dash when the browser reports none', () => {
    const line = (outputLatencyMs: number | null) =>
      buildHudLines(snap({}, { latencyHint: 'playback', lookAheadMs: 100, baseLatencyMs: 10, outputLatencyMs }), world, 0)[2];
    expect(line(42)).toBe('latency playback   ahead 100ms   base 10ms   output 42ms');
    expect(line(null)).toBe('latency playback   ahead 100ms   base 10ms   output -');
  });

  it('shows latency hint, lookahead, and base latency', () => {
    const text = buildHudLines(snap({}, { latencyHint: 'playback', lookAheadMs: 100 }), world, 0).join('\n');
    expect(text).toContain('playback');
    expect(text).toContain('100ms');
    expect(text).toContain('10ms');
  });

  it('shows voices, fps, and current/max main-thread lag', () => {
    const text = buildHudLines(snap(), world, 0).join('\n');
    expect(text).toContain('3/16');
    expect(text).toContain('58');
    expect(text).toContain('4ms');
    expect(text).toContain('220ms');
  });

  it('shows how many robots are audible out of the roster', () => {
    const lines = buildHudLines(snap({}, { audibleRobots: 7, totalRobots: 12 }), world, 0);
    expect(lines.some((l) => l.includes('audible 7/12'))).toBe(true);
  });

  it('reads "audible 0/0" before any robot exists, and "0/12" when all are silenced', () => {
    const empty = buildHudLines(snap({}, { audibleRobots: 0, totalRobots: 0 }), world, 0).join('\n');
    expect(empty).toContain('audible 0/0');
    expect(empty).not.toMatch(/NaN|undefined|null/);

    const silent = buildHudLines(snap({}, { audibleRobots: 0, totalRobots: 12 }), world, 0).join('\n');
    expect(silent).toContain('audible 0/12');
  });

  it('keeps the audible count on the same line as the voice count (no extra line to scroll)', () => {
    const before = buildHudLines(snap({}, { audibleRobots: 0, totalRobots: 0 }), world, 0).length;
    const after = buildHudLines(snap({}, { audibleRobots: 5, totalRobots: 12 }), world, 0).length;
    expect(after).toBe(before);
    const voicesLine = buildHudLines(snap(), world, 0).find((l) => l.startsWith('voices'));
    expect(voicesLine).toContain('audible 5/12');
  });

  describe('Audio Load caps line', () => {
    const capsLine = (info: Partial<DiagInfo>) =>
      buildHudLines(snap({}, info), world, 0).find((l) => l.startsWith('load'));

    it('reads robot dial·effects dial · sounding n/cap · standing by n · poly used/cap', () => {
      const line = capsLine({
        robotLoad: 0.2,
        effectsLoad: 1,
        soundingRobots: 4,
        maxAudibleRobots: 4,
        audibleRobots: 6,
        voices: 3,
        maxVoices: 8,
      });
      expect(line).toBe('load 20%·fx 100% · sounding 4/4 · standing by 2 · poly 3/8 · fx in 2/10');
    });

    it('shows the two dials independently, not tied to each other', () => {
      expect(capsLine({ robotLoad: 1, effectsLoad: 0.2 })).toMatch(/^load 100%·fx 20% /);
      expect(capsLine({ robotLoad: 0.2, effectsLoad: 1 })).toMatch(/^load 20%·fx 100% /);
    });

    it('at Full reads sounding n/12 and poly n/16 — the same 16 as today’s voices line', () => {
      const info = { robotLoad: 1, effectsLoad: 1, soundingRobots: 7, maxAudibleRobots: 12, audibleRobots: 7, voices: 3, maxVoices: 16 };
      expect(capsLine(info)).toBe('load 100%·fx 100% · sounding 7/12 · standing by 0 · poly 3/16 · fx in 2/10');
      expect(buildHudLines(snap({}, info), world, 0).join('\n')).toContain('voices 3/16');
    });

    it('sits directly under the voices line', () => {
      const lines = buildHudLines(snap(), world, 0);
      const voices = lines.findIndex((l) => l.startsWith('voices'));
      expect(lines[voices + 1]).toMatch(/^load /);
    });

    it('rounds each dial to a whole percent', () => {
      expect(capsLine({ robotLoad: 0.455 })).toMatch(/^load 46%/);
      expect(capsLine({ robotLoad: 0.6 })).toMatch(/^load 60%/);
      expect(capsLine({ robotLoad: 0 })).toMatch(/^load 0%/);
      expect(capsLine({ effectsLoad: 0.455 })).toMatch(/^load \d+%·fx 46%/);
    });

    it('never shows a negative standing-by count, even if the sounding set briefly outruns the audible count', () => {
      expect(capsLine({ audibleRobots: 3, soundingRobots: 5 })).toContain('standing by 0');
    });

    it('shows a dash for any unknown value, never NaN, null or undefined', () => {
      const line = capsLine({
        robotLoad: NaN,
        effectsLoad: NaN,
        soundingRobots: NaN,
        maxAudibleRobots: Infinity,
        audibleRobots: NaN,
        voices: undefined as unknown as number,
        maxVoices: NaN,
        fxConnected: NaN,
      });
      expect(line).toBe('load -·fx - · sounding -/- · standing by - · poly -/- · fx in -/10');
      expect(line).not.toMatch(/NaN|null|undefined|Infinity/);
    });

    describe('the fx in token (Dark-Effect Bypass T9)', () => {
      it('ends the line with how many of the ten effects are in the signal path', () => {
        expect(capsLine({ fxConnected: 0 })).toMatch(/ · poly \d+\/\d+ · fx in 0\/10$/);
        expect(capsLine({ fxConnected: 3 })).toMatch(/ · fx in 3\/10$/);
        expect(capsLine({ fxConnected: 10 })).toMatch(/ · fx in 10\/10$/);
      });

      it('shows a dash over 10 when the count is unknown, never NaN, null, undefined or Infinity', () => {
        for (const fxConnected of [NaN, Infinity, undefined as unknown as number, null as unknown as number]) {
          const line = capsLine({ fxConnected });
          expect(line).toMatch(/ · fx in -\/10$/);
          expect(line).not.toMatch(/NaN|null|undefined|Infinity/);
        }
      });

      it('takes its denominator from BYPASS_KEYS, the list the engine builds its cells from', () => {
        expect(BYPASS_KEYS).toHaveLength(10);
        expect(capsLine({ fxConnected: 1 })).toMatch(new RegExp(` · fx in 1/${BYPASS_KEYS.length}$`));
      });

      it('moves nothing else on the line', () => {
        const without = capsLine({ fxConnected: 4 })!.replace(/ · fx in 4\/10$/, '');
        expect(without).toBe('load 100%·fx 100% · sounding 5/12 · standing by 0 · poly 3/16');
      });
    });
  });

  describe('LFO Bank line (docs/tasks/LFO_BANK.md Task 10 follow-up)', () => {
    it('shows how many of the 4 lanes are running, and links on out of total', () => {
      const lines = buildHudLines(snap({}, { bankRunning: 3, linksOn: 22, linksTotal: 85 }), world, 0);
      expect(lines.some((l) => l.includes('bank 3/4'))).toBe(true);
      expect(lines.some((l) => l.includes('links 22/85'))).toBe(true);
    });

    it('sits directly under the Audio Load caps line', () => {
      const lines = buildHudLines(snap(), world, 0);
      const load = lines.findIndex((l) => l.startsWith('load'));
      expect(lines[load + 1]).toMatch(/^bank /);
    });

    it('shows a dash for unknown values, never NaN, null or undefined', () => {
      const line = buildHudLines(
        snap({}, { bankRunning: NaN, linksOn: undefined as unknown as number, linksTotal: NaN }),
        world,
        0,
      ).find((l) => l.startsWith('bank'));
      expect(line).toBe('bank -/4   links -/-');
      expect(line).not.toMatch(/NaN|null|undefined/);
    });
  });

  // Robot Articulation T14b: the Effects dial gates three LFO tiers, and the Pixel run needs to see which are held off.
  describe('LFO tiers line (Robot Articulation T14b)', () => {
    const tiersLine = (info: Partial<DiagInfo>) => buildHudLines(snap({}, info), world, 0).find((l) => l.startsWith('lfo '));

    it('at Full says every tier is on', () => {
      expect(tiersLine({ effectsLoad: 1 })).toBe('lfo drift on · filter on · bus on');
    });

    it('at Standard says drift and the robot bus links are off while the global filter links are on', () => {
      expect(tiersLine({ effectsLoad: 0.6 })).toBe('lfo drift off · filter on · bus off');
    });

    it('at Light says every tier is off', () => {
      expect(tiersLine({ effectsLoad: 0.2 })).toBe('lfo drift off · filter off · bus off');
    });

    it('flips each tier at its own threshold: filter at 40 %, drift and bus at 80 %', () => {
      expect(tiersLine({ effectsLoad: 0.39 })).toBe('lfo drift off · filter off · bus off');
      expect(tiersLine({ effectsLoad: 0.4 })).toBe('lfo drift off · filter on · bus off');
      expect(tiersLine({ effectsLoad: 0.79 })).toBe('lfo drift off · filter on · bus off');
      expect(tiersLine({ effectsLoad: 0.8 })).toBe('lfo drift on · filter on · bus on');
    });

    it('follows the Effects dial only, not the Robot dial', () => {
      expect(tiersLine({ robotLoad: 0.2, effectsLoad: 1 })).toBe('lfo drift on · filter on · bus on');
      expect(tiersLine({ robotLoad: 1, effectsLoad: 0.2 })).toBe('lfo drift off · filter off · bus off');
    });

    it('sits directly under the LFO Bank line, so the Audio Load caps and bank lines keep their places', () => {
      const lines = buildHudLines(snap(), world, 0);
      const load = lines.findIndex((l) => l.startsWith('load'));
      expect(lines[load + 1]).toMatch(/^bank /);
      expect(lines[load + 2]).toMatch(/^lfo /);
    });

    it('fits the HUD width', () => {
      for (const effectsLoad of [0, 0.2, 0.6, 1]) expect(tiersLine({ effectsLoad })!.length).toBeLessThanOrEqual(52);
      expect(tiersLine({ effectsLoad: 0.2, effectsHeldOff: true })!.length).toBeLessThanOrEqual(52);
      expect(tiersLine({ effectsLoad: 0.2, effectsHeldOff: true, reverbHeldOff: true })!.length).toBeLessThanOrEqual(52);
    });

    // Light tier standing cost T19: the Reverb's tail, and the two together in the 52 columns.
    it('ends with rev off for the Reverb alone, and fx+rev off for both', () => {
      expect(tiersLine({ effectsLoad: 0.2, reverbHeldOff: true })).toBe('lfo drift off · filter off · bus off · rev off');
      expect(tiersLine({ effectsLoad: 0.2, effectsHeldOff: true, reverbHeldOff: true })).toBe('lfo drift off · filter off · bus off · fx+rev off');
      expect(tiersLine({ effectsLoad: NaN, effectsHeldOff: true, reverbHeldOff: true })).toBe('lfo drift - · filter - · bus - · fx+rev off');
    });

    // Light tier standing cost T12: the engine's word on the effects hold-off, so a dropout read says whether the pedals ran.
    it('ends with fx off while the engine holds the effects off, and says nothing of them otherwise', () => {
      expect(tiersLine({ effectsLoad: 0.2, effectsHeldOff: true })).toBe('lfo drift off · filter off · bus off · fx off');
      expect(tiersLine({ effectsLoad: 0.2, effectsHeldOff: false })).toBe('lfo drift off · filter off · bus off');
      expect(tiersLine({ effectsLoad: 1 })).toBe('lfo drift on · filter on · bus on');
    });

    it('reads fx off from the engine, not the dial, and keeps it beside an unknown dial', () => {
      expect(tiersLine({ effectsLoad: 1, effectsHeldOff: true })).toBe('lfo drift on · filter on · bus on · fx off');
      expect(tiersLine({ effectsLoad: NaN, effectsHeldOff: true })).toBe('lfo drift - · filter - · bus - · fx off');
    });

    it('shows a dash for an unknown dial, never guessing a tier or printing NaN, null or undefined', () => {
      for (const effectsLoad of [NaN, undefined as unknown as number, Infinity]) {
        const line = tiersLine({ effectsLoad });
        expect(line).toBe('lfo drift - · filter - · bus -');
        expect(line).not.toMatch(/NaN|null|undefined|Infinity/);
      }
    });
  });

  describe('output level line', () => {
    const outLine = (info: Partial<DiagInfo>) => buildHudLines(snap({}, info), world, 0).find((l) => l.startsWith('out'));
    const level = (peak: number, rms: number, nonFinite = 0) => ({ peak, rms, nonFinite });

    it('reads master peak, master rms and pre-chain peak in dB, one decimal', () => {
      const line = outLine({ outputMaster: level(0.25, 0.1), outputPre: level(0.5, 0.2) });
      expect(line).toBe('out -12.0dB rms -20.0dB  pre -6.0dB  fin ok');
    });

    it('reads a zero level as -inf, not as a number or NaN', () => {
      expect(outLine({ outputMaster: level(0, 0), outputPre: level(0, 0) })).toBe('out -inf rms -inf  pre -inf  fin ok');
    });

    it('shows a dash for a tap with no reading, never null, undefined or NaN', () => {
      expect(outLine({})).toBe('out - rms -  pre -  fin -');
      expect(outLine({ outputMaster: null, outputPre: null })).toBe('out - rms -  pre -  fin -');
      expect(outLine({ outputMaster: level(0.5, 0.25), outputPre: null })).toBe('out -6.0dB rms -12.0dB  pre -  fin ok');
    });

    it('flags non-finite samples from either tap', () => {
      expect(outLine({ outputMaster: level(0.5, 0.25, 3), outputPre: level(0.5, 0.25) })).toMatch(/fin NaN!$/);
      expect(outLine({ outputMaster: level(0.5, 0.25), outputPre: level(0.5, 0.25, 1) })).toMatch(/fin NaN!$/);
    });

    it('stays within 52 characters even at the quietest realistic levels with a non-finite flag', () => {
      const line = outLine({ outputMaster: level(1e-6, 1e-6, 2), outputPre: level(1e-6, 1e-6) })!;
      expect(line).toBe('out -120.0dB rms -120.0dB  pre -120.0dB  fin NaN!');
      expect(line.length).toBeLessThanOrEqual(52);
    });

    it('adds exactly one line and leaves every existing line where it was', () => {
      const without = buildHudLines(snap(), world, 0).filter((l) => !l.startsWith('out'));
      const withLevels = buildHudLines(snap({}, { outputMaster: level(0.5, 0.25), outputPre: level(0.5, 0.25) }), world, 0);
      expect(withLevels.filter((l) => l.startsWith('out'))).toHaveLength(1);
      expect(withLevels.filter((l) => !l.startsWith('out'))).toEqual(without);
    });
  });

  describe('underruns line', () => {
    const underrunLine = (info: Partial<DiagInfo>) =>
      buildHudLines(snap({}, info), world, 0).find((l) => l.startsWith('underruns'));
    const reading = (overrides: Partial<NonNullable<DiagInfo['playback']>> = {}) => ({
      underrunEvents: 3,
      underrunDuration: 0.012,
      totalDuration: 30,
      averageLatency: 0.021,
      minimumLatency: 0.02,
      maximumLatency: 0.034,
      ...overrides,
    });

    it('reads the count, the total underrun time and the average (min-max) latency in milliseconds', () => {
      expect(underrunLine({ playback: reading() })).toBe('underruns 3 (12ms) · lat 21ms (20-34)');
    });

    it('reads a calm context as zero underruns', () => {
      expect(underrunLine({ playback: reading({ underrunEvents: 0, underrunDuration: 0, minimumLatency: 0 }) })).toBe(
        'underruns 0 (0ms) · lat 21ms (0-34)',
      );
    });

    it('says n/a when the browser has no playbackStats (absent, null or undefined)', () => {
      expect(underrunLine({ playback: null })).toBe('underruns n/a');
      expect(underrunLine({})).toBe('underruns n/a');
    });

    it('shows a dash for an unreadable latency, and one dash for a range with an unknown end, never NaN, null or undefined', () => {
      const line = underrunLine({ playback: reading({ averageLatency: NaN, minimumLatency: NaN, maximumLatency: Infinity }) })!;
      expect(line).toBe('underruns 3 (12ms) · lat - (-)');
      expect(line).not.toMatch(/NaN|null|undefined|Infinity/);
      expect(underrunLine({ playback: reading({ maximumLatency: NaN }) })).toBe('underruns 3 (12ms) · lat 21ms (-)');
    });

    it('shows a dash for an unreadable count or total underrun time', () => {
      expect(underrunLine({ playback: reading({ underrunEvents: NaN, underrunDuration: NaN }) })).toBe('underruns - (-) · lat 21ms (20-34)');
    });

    it('stays within 52 characters for large counts and latencies', () => {
      const line = underrunLine({ playback: reading({ underrunEvents: 99999, underrunDuration: 12.3456, averageLatency: 0.5, minimumLatency: 0.1, maximumLatency: 0.9 }) })!;
      expect(line).toBe('underruns 99999 (12346ms) · lat 500ms (100-900)');
      expect(line.length).toBeLessThanOrEqual(52);
    });

    it('sits directly under the output level line, and adds exactly one line', () => {
      const lines = buildHudLines(snap({}, { playback: reading() }), world, 0);
      const out = lines.findIndex((l) => l.startsWith('out'));
      expect(lines[out + 1]).toMatch(/^underruns /);
      expect(lines.filter((l) => l.startsWith('underruns'))).toHaveLength(1);
    });
  });

  it('renders unknown values as a dash rather than "null" or "NaN"', () => {
    const text = buildHudLines(
      snap({ clockRate: null, fps: null }, { baseLatencyMs: null }),
      world,
      0,
    ).join('\n');
    expect(text).not.toMatch(/null|NaN|undefined/);
    expect(text).toContain('-');
  });

  it('lists events with their uptime stamp, newest last', () => {
    const lines = buildHudLines(
      snap({ events: [{ atMs: 92_000, text: 'audio clock stalled (x0.00)' }, { atMs: 122_000, text: 'audio clock recovered after 30.0s' }] }),
      world,
      130_000,
    );
    const stalled = lines.findIndex((l) => l.includes('1:32') && l.includes('stalled'));
    const recovered = lines.findIndex((l) => l.includes('2:02') && l.includes('recovered'));
    expect(stalled).toBeGreaterThan(-1);
    expect(recovered).toBeGreaterThan(stalled);
  });

  it('says so when no events have happened yet', () => {
    expect(buildHudLines(snap(), world, 0).join('\n')).toMatch(/no events/i);
  });
});

// Roadmap 97 Task 34 (docs/specs/SONG_FORM.md §7.1 A17): one line names where the world is in its setlist, so a listen
// can be checked against what played. World 0:0's song 1, as songOf draws it.
describe('buildHudLines — the song line (roadmap 97 Task 34)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const shape = songOf('0:0', 1);
  const chorus = shape.sections.findIndex((s) => s.type === 'chorus');
  const songLines = (lines: string[]) => lines.filter((l) => l.startsWith('song '));
  const inChorus: SongState = {
    songIndex: 1,
    section: { index: chorus, start: 200, bars: 16, hold: 2, map: [50, 50], take: 1, groups: [{ ids: ['a', 'b', 'c', 'd'], from: 200, to: 215, weight: 1 }], singers: [] },
  };

  it('mid-section: the song, the section and its place in the shape, the bar in the section, the hold and the robots out', () => {
    expect(chorus).toBeGreaterThan(0);
    const lines = buildHudLines(snap(), { ...at00, song: inChorus, measure: 204 }, 0);
    expect(songLines(lines)).toEqual([`song 1 · chorus ${chorus + 1}/${shape.sections.length} · bar 5/16 · hold 2 · out 4`]);
  });

  // HOW_BUSY Task 16 (docs/specs/HOW_BUSY.md §1.14): the last token is the robots the section has out on the bar
  // (outOn), where it was the cast's size, so a group that joins partway lifts it on its spell's first bar.
  it('counts the robots out on the bar: out 4 on the bar before a group joins, out 7 on the bar it joins', () => {
    const joins = { ids: ['e', 'f', 'g'], from: 208, to: 215, weight: 0.5 };
    const joining: SongState = { ...inChorus, section: { ...inChorus.section, groups: [...inChorus.section.groups, joins] } };
    const head = `song 1 · chorus ${chorus + 1}/${shape.sections.length}`;
    expect(songLines(buildHudLines(snap(), { ...at00, song: joining, measure: 207 }, 0))).toEqual([`${head} · bar 8/16 · hold 2 · out 4`]);
    expect(songLines(buildHudLines(snap(), { ...at00, song: joining, measure: 208 }, 0))).toEqual([`${head} · bar 9/16 · hold 2 · out 7`]);
    expect(songLines(buildHudLines(snap(), { ...at00, song: joining, measure: 215 }, 0))).toEqual([`${head} · bar 16/16 · hold 2 · out 7`]);
  });

  // The longest types are the connectors the joins lay (docs/specs/CHORD_GRAMMAR.md §1.7), and a song with them runs
  // to ten sections or eleven, so its place takes two digits: world 1:1's song 3, `chorusOutro 5/10` (world 0:0's song
  // 2 until Gate R2's shorter walks left it eight; world 1:1's song 1, `chorusOutro 6/10`, until the bV7 strike,
  // CHORD_GRAMMAR Task 40, left it nine). The line then runs one column past the overlay's 52 and wraps
  // (CHORD_GRAMMAR Task 14's As built: his call at Checkpoint C).
  it('runs to 53 columns at its widest: a section of the longest type in a song of ten, all twelve out on its first bar', () => {
    const at11 = { ...at00, x: 1, y: 1 };
    const ten = (n: number) => songOf('1:1', n).sections;
    const songIndex = [1, 2, 3, 4, 5].find((n) => ten(n).length >= 10 && ten(n).some((s) => s.type.length === 'chorusIntro'.length))!;
    const sections = ten(songIndex);
    const longest = sections.reduce((a, s, i) => (s.type.length > sections[a].type.length ? i : a), 0);
    expect(sections[longest].type).toHaveLength('chorusIntro'.length);
    const twelve = Array.from({ length: 12 }, (_, i) => `r${i}`);
    const widest: SongState = {
      songIndex,
      section: { index: longest, start: 400, bars: 8, hold: 4, map: [50, 50], take: 1, groups: [{ ids: twelve, from: 400, to: 407, weight: 1 }], singers: [] },
    };
    const [line] = songLines(buildHudLines(snap(), { ...at11, song: widest, measure: 400 }, 0));
    expect(line).toBe('song 3 · chorusOutro 5/10 · bar 1/8 · hold 4 · out 12');
    expect(line.length).toBe(53);
  });

  it('counts the bar from 1 on the section first bar to its bars on its last', () => {
    expect(songLines(buildHudLines(snap(), { ...at00, song: inChorus, measure: 200 }, 0))[0]).toContain('· bar 1/16 ·');
    expect(songLines(buildHudLines(snap(), { ...at00, song: inChorus, measure: 215 }, 0))[0]).toContain('· bar 16/16 ·');
  });

  it('in a gap names the gap and its bar', () => {
    const gap: SongState = { songIndex: 1, section: { index: shape.sections.length, start: 300, bars: 9, hold: 4, map: [], take: 0, groups: [], singers: [] } };
    expect(songLines(buildHudLines(snap(), { ...at00, song: gap, measure: 302 }, 0))).toEqual(['song 1 · gap · bar 3/9']);
  });

  it('with no song, or no measure, shows a dash', () => {
    expect(songLines(buildHudLines(snap(), at00, 0))).toEqual(['song -']);
    expect(songLines(buildHudLines(snap(), { ...at00, song: inChorus }, 0))).toEqual(['song -']);
    expect(songLines(buildHudLines(snap(), { seed: null, x: undefined, y: undefined, song: inChorus, measure: 204 }, 0))).toEqual(['song -']);
  });

  // HOW_BUSY Task 31 moved the line after it: the busy line now sits between the song line and the seats line, and
  // reads the song too, so it is left out of the lines compared. The catalogue's Task 6 put the chord line between the
  // song line and the busy line (it reads the song too): re-pinned, `busy` after the song line to `chord`.
  it('the other lines are unchanged, and the song line sits after the underruns, before the chord line', () => {
    const readsTheSong = (l: string) => l.startsWith('song ') || l.startsWith('chord ') || l.startsWith('busy ');
    const without = buildHudLines(snap(), at00, 0);
    const withSong = buildHudLines(snap(), { ...at00, song: inChorus, measure: 204 }, 0);
    expect(withSong.filter((l) => !readsTheSong(l))).toEqual(without.filter((l) => !readsTheSong(l)));
    const line = withSong.findIndex((l) => l.startsWith('song '));
    expect(withSong[line - 1]).toMatch(/^underruns /);
    expect(withSong[line + 1]).toMatch(/^chord /);
  });
});

// The catalogue, Task 6 (docs/specs/THE_CATALOGUE.md §1.6, §1.14): in a pinned world the song line reads the pinned
// song, and ends ` · pin <type>:<key>:<roles>` on a section that plays a pinned written progression (CHORD_GRAMMAR
// §1.13). World 0:0's song 0, opened under a bridge pin: a song 0 in a shape with a bridge, opened on it (the opener
// has none).
describe('buildHudLines — the song line under a pin (the catalogue, Task 6)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const PIN: SongPin = { progressions: { bridge: 'E:vi7-IV-I-V' }, opensOn: 'bridge' };
  const ENV = { bpm: 80, worldKey: '0:0', pin: PIN };
  const ROSTER = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
  const opened = openSong(200, ENV, ROSTER);
  const sections = songOf('0:0', 0, PIN).sections;
  const songLines = (lines: string[]) => lines.filter((l) => l.startsWith('song '));

  it('names the pinned song s section and ends with the pin on it', () => {
    const { index, bars, hold } = opened.section;
    expect(sections[index]).toMatchObject({ type: 'bridge', written: parseWritten('E:vi7-IV-I-V') });
    // Not the song as drawn: the opener has no bridge, and fewer sections.
    expect(songOf('0:0', 0).sections[index]?.type).not.toBe('bridge');
    const out = outOn(opened.section, 201).length;
    const lines = buildHudLines(snap(), { ...at00, song: opened, measure: 201, pin: PIN }, 0);
    expect(songLines(lines)).toEqual([
      `song 0 · bridge ${index + 1}/${sections.length} · bar 2/${bars} · hold ${hold} · out ${out} · pin bridge:E:vi7-IV-I-V`,
    ]);
  });

  it('has no tail on a section of a type not pinned, in a gap, or where the pin is not a key and roles', () => {
    const next = stepSong(opened, opened.section.start + opened.section.bars, ENV, ROSTER);
    expect(sections[next.section.index].type).not.toBe('bridge');
    const line = (song: SongState, measure: number, pin: SongPin) =>
      songLines(buildHudLines(snap(), { ...at00, song, measure, pin }, 0))[0];
    expect(line(next, next.section.start, PIN)).toMatch(/ · out \d+$/);
    const gap: SongState = { songIndex: 0, section: { index: sections.length, start: 500, bars: 4, hold: 2, map: [], take: 0, groups: [], singers: [] } };
    expect(line(gap, 501, PIN)).toBe('song 0 · gap · bar 2/4');
    // A pin the tables do not know plays nothing pinned: the song as drawn, no tail.
    const unknown: SongPin = { progressions: { intro: 'no-such' }, opensOn: 'intro' };
    const intro: SongState = { songIndex: 0, section: { index: 0, start: 600, bars: 12, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };
    expect(line(intro, 600, unknown)).toBe(line(intro, 600, { progressions: {}, opensOn: 'intro' }));
    expect(line(intro, 600, unknown)).toMatch(/^song 0 · intro 1\/\d+ · bar 1\/12 · hold 2 · out 0$/);
  });

  it('ends a forced connector with the pin that forced it, and no other connector', () => {
    const forcing: SongPin = { progressions: { verseOutro: 'A:ii7-V7' }, opensOn: 'verseOutro' };
    // World 0:0's song 1 has a chorusOutro beside its verseOutros (song 2 until the bands, CHORD_GRAMMAR Task 33, which
    // left song 2 none).
    const song = songOf('0:0', 1, forcing).sections;
    const at = (index: number): SongState => ({ songIndex: 1, section: { index, start: 700, bars: 4, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } });
    const line = (index: number) => songLines(buildHudLines(snap(), { ...at00, song: at(index), measure: 700, pin: forcing }, 0))[0];
    const forced = song.findIndex((s) => s.type === 'verseOutro');
    const other = song.findIndex((s) => s.connector !== undefined && s.type !== 'verseOutro');
    expect(song[forced].connector).toBe('pinned');
    expect(line(forced)).toBe(`song 1 · verseOutro ${forced + 1}/${song.length} · bar 1/4 · hold 2 · out 0 · pin verseOutro:A:ii7-V7`);
    expect(other).toBeGreaterThanOrEqual(0);
    expect(line(other)).toMatch(/ · out 0$/);
  });

  it('with no pin, or a null one, reads the song as drawn', () => {
    const intro: SongState = { songIndex: 0, section: { index: 0, start: 600, bars: 12, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };
    const plain = songLines(buildHudLines(snap(), { ...at00, song: intro, measure: 600 }, 0));
    expect(songLines(buildHudLines(snap(), { ...at00, song: intro, measure: 600, pin: null }, 0))).toEqual(plain);
    // The opener's five and, since the bands (CHORD_GRAMMAR Task 33), a breath before its first chorus and a connector
    // after it; since the bV7 strike (Task 40), a connector after its verse too.
    expect(plain[0]).toMatch(/^song 0 · intro 1\/8 · /);
  });
});

// The catalogue, Task 28 (docs/specs/THE_CATALOGUE.md §1.14): the song line says what the song rolled, where it
// applies: ` · x2` on a doubled chorus, ` · end thin` on a thinning ending, ` · end fade NN` on a master fade with the
// song's share at the bar's start in percent; a pinned ending or doubling is marked after the tail it caused. The songs
// are found among the drawn songs of a grid of worlds, as songOf draws them.
describe('buildHudLines — the song line tails (the catalogue, Task 28)', () => {
  const songLines = (lines: string[]) => lines.filter((l) => l.startsWith('song '));
  /** The first song in a grid of worlds (songs 1 to 4 of each) with a section `pick` finds, and that section's index. */
  const findSong = (pick: (s: SongSection) => boolean) => {
    for (let x = -6; x <= 6; x++) {
      for (let y = -6; y <= 6; y++) {
        for (let songIndex = 1; songIndex <= 4; songIndex++) {
          const sections = songOf(`${x}:${y}`, songIndex).sections;
          const index = sections.findIndex(pick);
          if (index >= 0) return { x, y, songIndex, sections, index };
        }
      }
    }
    throw new Error('no song in the grid has the section asked for');
  };
  /** A laid section at `index` of `bars` bars from `start`, four robots out throughout. */
  const laid = (songIndex: number, index: number, start: number, bars: number, extra: Record<string, unknown> = {}): SongState => ({
    songIndex,
    section: { index, start, bars, hold: 2, map: [50, 50], take: 1, groups: [{ ids: ['a', 'b', 'c', 'd'], from: start, to: start + bars - 1, weight: 1 }], singers: [], ...extra },
  });

  it('a doubled chorus ends · x2', () => {
    const { x, y, songIndex, sections, index } = findSong((s) => s.doubled === true);
    expect(sections[index].type).toBe('chorus');
    const lines = buildHudLines(snap(), { seed: 's', x, y, song: laid(songIndex, index, 200, 32), measure: 204 }, 0);
    expect(songLines(lines)).toEqual([`song ${songIndex} · chorus ${index + 1}/${sections.length} · bar 5/32 · hold 2 · out 4 · x2`]);
  });

  it('a thinning ending ends · end thin', () => {
    const { x, y, songIndex, sections, index } = findSong((s) => s.ending === 'thin');
    expect(index).toBe(sections.length - 1);
    const lines = buildHudLines(snap(), { seed: 's', x, y, song: laid(songIndex, index, 300, 32, { ending: 'thin' }), measure: 308 }, 0);
    expect(songLines(lines)).toEqual([`song ${songIndex} · chorus ${index + 1}/${sections.length} · bar 9/32 · hold 2 · out 4 · end thin`]);
  });

  it('a master fade ends · end fade NN, the song s share at the bar s start in percent: 100 on its first bar, 25 halfway', () => {
    const { x, y, songIndex, sections, index } = findSong((s) => s.ending === 'fade');
    const song = laid(songIndex, index, 300, 24, { ending: 'fade' });
    const line = (measure: number) => songLines(buildHudLines(snap(), { seed: 's', x, y, song, measure }, 0))[0];
    const head = `song ${songIndex} · chorus ${index + 1}/${sections.length}`;
    expect(line(300)).toBe(`${head} · bar 1/24 · hold 2 · out 4 · end fade 100`);
    expect(line(312)).toBe(`${head} · bar 13/24 · hold 2 · out 4 · end fade 25`);
    expect(songShareOn(song.section, 312)[0]).toBeCloseTo(0.25, 12);
    // The share at each bar's start, rounded: (23/24)² is 91.84 %, and the last bar's is under a half per cent.
    expect(songShareOn(song.section, 301)[0] * 100).toBeCloseTo(91.84, 2);
    expect(line(301)).toBe(`${head} · bar 2/24 · hold 2 · out 4 · end fade 92`);
    expect(line(323)).toMatch(/ · end fade 0$/);
  });

  it('a pinned ending or doubling is marked after the tail it caused', () => {
    const at00 = { seed: 's', x: 0, y: 0 };
    const fade: SongPin = { progressions: {}, ending: 'fade', opensOn: 'end' };
    const fadeSections = songOf('0:0', 0, fade).sections;
    const last = fadeSections.length - 1;
    expect(fadeSections[last].ending).toBe('fade');
    const fading = songLines(buildHudLines(snap(), { ...at00, song: laid(0, last, 100, 16, { ending: 'fade' }), measure: 100, pin: fade }, 0));
    expect(fading).toEqual([`song 0 · chorus ${last + 1}/${fadeSections.length} · bar 1/16 · hold 2 · out 4 · end fade 100 · pin end:fade`]);

    const thin: SongPin = { progressions: {}, ending: 'thin', opensOn: 'end' };
    const thinSections = songOf('0:0', 0, thin).sections;
    const thinning = songLines(buildHudLines(snap(), { ...at00, song: laid(0, thinSections.length - 1, 100, 16, { ending: 'thin' }), measure: 101, pin: thin }, 0));
    expect(thinning[0]).toMatch(/ · out 4 · end thin · pin end:thin$/);

    const double: SongPin = { progressions: {}, doubled: true, opensOn: 'double' };
    const doubleSong = [1, 2, 3, 4].find((i) => songOf('0:0', i, double).sections.some((s) => s.doubled))!;
    const doubleSections = songOf('0:0', doubleSong, double).sections;
    const doubled = doubleSections.findIndex((s) => s.doubled);
    const doubling = songLines(buildHudLines(snap(), { ...at00, song: laid(doubleSong, doubled, 100, 32), measure: 100, pin: double }, 0));
    expect(doubling).toEqual([`song ${doubleSong} · chorus ${doubled + 1}/${doubleSections.length} · bar 1/32 · hold 2 · out 4 · x2 · pin double`]);
  });

  it('a rolled ending or doubling under a pin that did not ask for it has no pin mark', () => {
    const typePin: SongPin = { progressions: { intro: 'no-such' }, opensOn: 'intro' };
    const doubled = findSong((s) => s.doubled === true);
    const line = songLines(buildHudLines(snap(), { seed: 's', x: doubled.x, y: doubled.y, song: laid(doubled.songIndex, doubled.index, 200, 32), measure: 204, pin: typePin }, 0))[0];
    expect(line).toMatch(/ · out 4 · x2$/);
    const faded = findSong((s) => s.ending === 'fade');
    const song = laid(faded.songIndex, faded.index, 300, 24, { ending: 'fade' });
    const fadeLine = songLines(buildHudLines(snap(), { seed: 's', x: faded.x, y: faded.y, song, measure: 300, pin: typePin }, 0))[0];
    expect(fadeLine).toMatch(/ · out 4 · end fade 100$/);
  });

  it('with a type pinned too, the pinned type s mark comes last', () => {
    const pin: SongPin = { progressions: { chorus: 'A:I-ii7-V-I' }, ending: 'fade', opensOn: 'end' };
    const sections = songOf('0:0', 0, pin).sections;
    const last = sections.length - 1;
    expect(sections[last]).toMatchObject({ type: 'chorus', written: parseWritten('A:I-ii7-V-I'), ending: 'fade' });
    const line = songLines(buildHudLines(snap(), { seed: 's', x: 0, y: 0, song: laid(0, last, 100, 16, { ending: 'fade' }), measure: 100, pin }, 0))[0];
    expect(line).toMatch(/ · out 4 · end fade 100 · pin end:fade · pin chorus:A:I-ii7-V-I$/);
  });

  it('a section the song did not roll anything onto has no tail: the song s other choruses and its plain sections', () => {
    const { x, y, songIndex, sections, index } = findSong((s) => s.doubled === true);
    const other = sections.findIndex((s, i) => i !== index && !s.doubled && !s.ending);
    expect(other).toBeGreaterThanOrEqual(0);
    const line = songLines(buildHudLines(snap(), { seed: 's', x, y, song: laid(songIndex, other, 200, 16), measure: 204 }, 0))[0];
    expect(line).toMatch(/ · out 4$/);
  });
});

// The catalogue, Task 6 (docs/specs/THE_CATALOGUE.md §1.14, A16), in the written form of CHORD_GRAMMAR §1.14 (its Task
// 17): one line names the chord playing, its place in the section, the section's type and key, the chord's role and
// name and its eight notes, so what is corrected by ear is on screen as it is heard. The chord is checked against
// chordAt, the engine's own read.
describe('buildHudLines — the chord line (the catalogue, Task 6; CHORD_GRAMMAR Task 17)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const ENV = { bpm: 80, worldKey: '0:0' };
  const shape = songOf('0:0', 1);
  const chorus = shape.sections.findIndex((s) => s.type === 'chorus');
  const { key } = shape.sections[chorus].written;
  const chords = shape.sections[chorus].chords;
  const inChorus: SongState = {
    songIndex: 1,
    section: { index: chorus, start: 200, bars: chords.length * 2 * 2, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] },
  };
  const chordLines = (world: Parameters<typeof buildHudLines>[1]) => buildHudLines(snap(), world, 0).filter((l) => l.startsWith('chord '));
  const named = (chord: { role: string; name: string; notes: readonly string[] }) => `${chord.role} ${chord.name} · ${chord.notes.join(' ')}`;
  /** The first connector of the grid's corner worlds, songs 0 to 4, that `which` picks, with where it is. */
  const connectorWhere = (which: (s: SongSection) => boolean) => {
    for (let x = 0; x <= 12; x += 1) {
      for (let y = 0; y <= 12; y += 1) {
        for (let n = 0; n <= 4; n += 1) {
          const index = songOf(`${x}:${y}`, n).sections.findIndex((s) => s.connector !== undefined && which(s));
          if (index >= 0) return { x, y, n, index, section: songOf(`${x}:${y}`, n).sections[index] };
        }
      }
    }
    throw new Error('no such connector');
  };

  it('names the chord as chordAt gives it: the section s first bar, a chord change, a pass s last and first chords', () => {
    const last = chords.length;
    const cases: [number, number][] = [[200, 1], [201, 1], [202, 2], [200 + 2 * (last - 1), last], [200 + 2 * last, 1], [201 + 2 * last, 1]];
    for (const [measure, place] of cases) {
      const chord = chordAt(inChorus, measure, ENV);
      expect(named(chord), `measure ${measure}`).toBe(named(chords[place - 1]));
      expect(chordLines({ ...at00, song: inChorus, measure }), `measure ${measure}`).toEqual([`chord ${place}/${last} · chorus in ${key} · ${named(chord)}`]);
    }
    // Not vacuous: the section moves between chords.
    expect(new Set(chords.map(named)).size).toBeGreaterThan(1);
  });

  it('reads a connector searched between two keys with both, leaving then arriving: chord 1/2 · verseOutro A→D · V7 E7 · …', () => {
    const { x, y, n, index, section } = connectorWhere((s) => s.switched !== undefined);
    const laid: SongState = { songIndex: n, section: { index, start: 400, bars: section.chords.length * 2, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };
    const env = { bpm: 80, worldKey: `${x}:${y}` };
    const keys = `${section.switched!.from}→${section.written.key}`;
    expect(section.switched!.from).not.toBe(section.written.key);
    section.chords.forEach((built, c) => {
      const chord = chordAt(laid, 400 + 2 * c, env);
      expect(named(chord)).toBe(named(built));
      expect(chordLines({ seed: 'bravo', x, y, song: laid, measure: 400 + 2 * c })).toEqual([
        `chord ${c + 1}/${section.chords.length} · ${section.type} ${keys} · ${named(chord)}`,
      ]);
    });
  });

  it('reads a connector in one key by its key, as a drawn section reads: chord 1/2 · chorusIntro in D · …', () => {
    const { x, y, n, index, section } = connectorWhere((s) => s.switched === undefined);
    const laid: SongState = { songIndex: n, section: { index, start: 400, bars: section.chords.length * 2, hold: 2, map: [50, 50], take: 1, groups: [], singers: [] } };
    const chord = chordAt(laid, 400, { bpm: 80, worldKey: `${x}:${y}` });
    expect(chordLines({ seed: 'bravo', x, y, song: laid, measure: 400 })).toEqual([
      `chord 1/${section.chords.length} · ${section.type} in ${section.written.key} · ${named(chord)}`,
    ]);
  });

  it('in a break, the chord held: the song s last section on its last chord, as chordAt gives it', () => {
    const gap: SongState = { songIndex: 1, section: { index: shape.sections.length, start: 300, bars: 9, hold: 4, map: [], take: 0, groups: [], singers: [] } };
    const lastSection = shape.sections[shape.sections.length - 1];
    const held = lastSection.chords[lastSection.chords.length - 1];
    for (const measure of [300, 304, 308]) {
      expect(named(chordAt(gap, measure, ENV))).toBe(named(held));
      expect(chordLines({ ...at00, song: gap, measure })).toEqual([`chord held · ${lastSection.type} in ${lastSection.written.key} · ${named(held)}`]);
    }
  });

  it('in a break laid with after (the pin s once), the chord held: that section on its last chord (Task 3b)', () => {
    const lastSection = shape.sections[shape.sections.length - 1];
    const lastOf = (s: SongSection) => s.chords[s.chords.length - 1];
    const songLast = named(lastOf(lastSection));
    // The song's first drawn section (no connector) that ends on neither the song's last chord nor its own first.
    const after = shape.sections.findIndex(
      (s, i) => i < shape.sections.length - 1 && s.connector === undefined && named(lastOf(s)) !== songLast && named(lastOf(s)) !== named(s.chords[0]),
    );
    expect(after).toBeGreaterThanOrEqual(0);
    const followed = shape.sections[after];
    const gap: SongState = {
      songIndex: 1,
      section: { index: shape.sections.length, start: 300, bars: 9, hold: 4, map: [], take: 0, groups: [], singers: [], after },
    };
    for (const measure of [300, 308]) {
      expect(chordLines({ ...at00, song: gap, measure })).toEqual([
        `chord held · ${followed.type} in ${followed.written.key} · ${named(lastOf(followed))}`,
      ]);
    }
  });

  it('under a pin, names the pinned progression s key and chords, as chordAt under the same pin gives them', () => {
    const pin: SongPin = { progressions: { chorus: 'D:I-vi7-IV-ii7-V' }, opensOn: 'chorus' };
    const pinned = songOf('0:0', 1, pin).sections[chorus].chords;
    expect(pinned.map((c) => c.role)).toEqual(['I', 'vi7', 'IV', 'ii7', 'V']);
    for (const [measure, place] of [[200, 1], [204, 3], [208, 5], [210, 1]] as const) {
      const chord = chordAt(inChorus, measure, { ...ENV, pin });
      expect(named(chord)).toBe(named(pinned[place - 1]));
      expect(chordLines({ ...at00, song: inChorus, measure, pin })).toEqual([`chord ${place}/5 · chorus in D · ${named(chord)}`]);
    }
  });

  it('with no song, no measure or no coordinates, shows a dash', () => {
    expect(chordLines(at00)).toEqual(['chord -']);
    expect(chordLines({ ...at00, song: inChorus })).toEqual(['chord -']);
    expect(chordLines({ seed: null, x: undefined, y: undefined, song: inChorus, measure: 204 })).toEqual(['chord -']);
  });

  it('is one line, directly under the song line and before the busy line', () => {
    const lines = buildHudLines(snap(), { ...at00, song: inChorus, measure: 204 }, 0);
    expect(lines.filter((l) => l.startsWith('chord '))).toHaveLength(1);
    const line = lines.findIndex((l) => l.startsWith('chord '));
    expect(lines[line - 1]).toMatch(/^song /);
    expect(lines[line + 1]).toMatch(/^busy /);
  });
});

// Roadmap 99 Task 19 (docs/specs/COMPANY_MELODY.md §1.10, A21): one line names who sits where, read from the same seatsAt
// the engine reads, each company by its lead in roster order, so a listen can be checked against the seats.
describe('buildHudLines — the song in the theme s bands (CHORD_GRAMMAR Task 32)', () => {
  it('reads the song and chord lines from the song in the bands the world hands in, Classic s with none', () => {
    const trench = songBandsOf(resolveBands('trench', {}));
    const at00 = { seed: 'bravo', x: 0, y: 0 };
    const song: SongState = openSong(0, { bpm: 80, worldKey: '0:0', bands: trench }, []);
    const read = vi.spyOn(form, 'songOf');
    try {
      buildHudLines(snap(), { ...at00, song, measure: 2, bands: trench }, 0);
      // The song line and the chord line each read the song.
      expect(read.mock.calls.length).toBeGreaterThanOrEqual(2);
      for (const call of read.mock.calls) expect(call[3]).toEqual(trench);
      read.mockClear();
      buildHudLines(snap(), { ...at00, song, measure: 2 }, 0);
      expect(read.mock.calls.length).toBeGreaterThanOrEqual(2);
      for (const call of read.mock.calls) expect(call[3]).toBeUndefined();
    } finally {
      read.mockRestore();
    }
  });
});

describe('buildHudLines — the seats line (roadmap 99 Task 19)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const OUT = { docking: 'active', activity: 'working' } as const;
  const HOME = { docking: 'docked', activity: 'charging' } as const;
  type Row = { id: string; name: string; companyId?: string; docking: 'active' | 'docked'; activity: 'working' | 'charging' };
  const robot = (name: string, companyId: string | undefined, state: typeof OUT | typeof HOME = OUT): Row =>
    ({ id: `id-${name}`, name, companyId, ...state });
  const seatsOf = (robots: Row[] | undefined) =>
    buildHudLines(snap(), { ...at00, robots }, 0).filter((l) => l.startsWith('seats'));

  it('one company of three out: its lead, then its second and third chairs', () => {
    expect(seatsOf([robot('A', 'c1'), robot('B', 'c1'), robot('C', 'c1')])).toEqual(['seats A L · B 2 · C 3']);
  });

  it('two companies, in roster order of their leads, joined by a bar, each member in roster order', () => {
    const roster = [robot('X', 'c2'), robot('A', 'c1'), robot('Y', 'c2'), robot('B', 'c1'), robot('Z', 'c2')];
    expect(seatsOf(roster)).toEqual(['seats X L · Y 2 · Z 3 | A L · B 2']);
  });

  it('a fourth member out sits with its company as a later lead', () => {
    const roster = [robot('A', 'c1'), robot('B', 'c1'), robot('C', 'c1'), robot('D', 'c1')];
    expect(seatsOf(roster)).toEqual(['seats A L · B 2 · C 3 · D L']);
  });

  it('a company of one out is its lead alone', () => {
    expect(seatsOf([robot('A', 'c1'), robot('B', 'c1', HOME)])).toEqual(['seats A L']);
  });

  it('leaves out freelancers and members home in their station, the next member out taking the lead', () => {
    const roster = [robot('F', undefined), robot('A', 'c1', HOME), robot('B', 'c1'), robot('G', undefined), robot('C', 'c1')];
    expect(seatsOf(roster)).toEqual(['seats B L · C 2']);
  });

  it('nobody seated, an empty roster or no roster at all shows a dash', () => {
    expect(seatsOf([robot('F', undefined), robot('A', 'c1', HOME)])).toEqual(['seats -']);
    expect(seatsOf([])).toEqual(['seats -']);
    expect(seatsOf(undefined)).toEqual(['seats -']);
  });

  // HOW_BUSY Task 31 moved the line before it: the busy line now sits between the song line and the seats line. THE_SINGER
  // Task 55 put the sings line after it: the events now follow the sings line.
  it('the other lines are unchanged, and the seats line sits after the busy line, before the sings line', () => {
    const without = buildHudLines(snap(), at00, 0);
    const withSeats = buildHudLines(snap(), { ...at00, robots: [robot('A', 'c1'), robot('B', 'c1')] }, 0);
    expect(withSeats.filter((l) => !l.startsWith('seats'))).toEqual(without.filter((l) => !l.startsWith('seats')));
    const line = withSeats.findIndex((l) => l.startsWith('seats'));
    expect(withSeats[line - 1]).toMatch(/^busy /);
    expect(withSeats[line + 1]).toMatch(/^sings /);
    expect(withSeats[line + 2]).toMatch(/no events/);
    expect(withSeats).toHaveLength(without.length);
  });
});

// HOW_BUSY Task 31 (docs/specs/HOW_BUSY.md §1.14, A18): one line names what the song asks for on the bar, read from the
// locale's laid section as the engine reads it: the rating, then each group out by its first robot's name, the group
// in front first, with its fullness rounded; `own` after a company on its members' own melodies; `fade k/N` on the bars
// of a fade in. The fullness here is worked by hand from spec §1.6 (up to a rating of 50 the groups out share the
// rating by weight; a fading group's weight counts by its share at the bar's end), not read from sectionGroups.ts.
describe('buildHudLines — the busy line (HOW_BUSY Task 31)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const OUT = { docking: 'active', activity: 'working' } as const;
  const robot = (id: string, name: string, companyId?: string) => ({ id, name, companyId, ...OUT });
  // Company c1 (a, b), company c2 (c, d), freelancers e and f, in a roster that puts a freelancer first.
  const roster = [
    robot('e', 'Drift Tide'),
    robot('a', 'Solar Seeker', 'c1'),
    robot('c', 'Glass Pilot', 'c2'),
    robot('b', 'Tidal Pilot', 'c1'),
    robot('d', 'Null Nomad', 'c2'),
    robot('f', 'Solar Tide'),
  ];
  const whole = (ids: string[], weight: number, extra: Partial<LaidGroup> = {}): LaidGroup => ({ ids, from: 200, to: 215, weight, ...extra });
  // These pin the song's fullness arithmetic (HOW_BUSY §1.6), not the room rule (THE_SINGER Task 51, which holds the
  // group in front on a sung bar and has its own tests below), so they are laid in the song's first section that sings
  // nothing: the line reads the real song at world 0,0, whose section 0 has a tune.
  const key00 = worldKeyOf({ x: 0, y: 0 });
  const song00 = songOf(key00, 1);
  const SILENT = song00.sections.findIndex((_, index) => sectionTune(key00, form.songPlace(key00, 1), song00, index) === undefined);
  const songWith = (groups: LaidGroup[], map = [48, 48]): SongState => ({
    songIndex: 1,
    section: { index: SILENT, start: 200, bars: 16, hold: 2, map, take: 1, groups, singers: [] },
  });
  // `null` for no roster: a default parameter would turn an explicit undefined back into the roster.
  const busyOf = (song: SongState | undefined, measure: number | undefined, robots: typeof roster | null = roster) =>
    buildHudLines(snap(), { ...at00, song, measure, robots: robots ?? undefined }, 0).filter((l) => l.startsWith('busy'));

  it('one group: the rating, then the group by its first robot with the whole rating as its fullness', () => {
    expect(busyOf(songWith([whole(['a', 'b'], 1.5)], [58, 58]), 204)).toEqual(['busy 58 · Solar Seeker 58']);
  });

  it('reads the rating on the bar from the section map, first point on the first bar, last on the last', () => {
    const climbing = songWith([whole(['a', 'b'], 1)], [40, 70]);
    expect(busyOf(climbing, 200)).toEqual(['busy 40 · Solar Seeker 40']);
    expect(busyOf(climbing, 215)).toEqual(['busy 70 · Solar Seeker 70']);
  });

  it('three groups: the group in front first, then the others in their laid order, each sharing the rating by weight', () => {
    const three = songWith([whole(['c', 'd'], 2), whole(['a', 'b'], 1), whole(['e', 'f'], 1)]);
    expect(busyOf(three, 204)).toEqual(['busy 48 · Glass Pilot 24 · Solar Seeker 12 · Drift Tide 12']);
  });

  it('rounds each fullness to a whole number', () => {
    // 48 shared 1 : 1.5 is 19.2 and 28.8.
    const uneven = songWith([whole(['c', 'd'], 1), whole(['a', 'b'], 1.5)]);
    expect(busyOf(uneven, 204)).toEqual(['busy 48 · Glass Pilot 19 · Solar Seeker 29']);
  });

  it('marks own after a company on its own melodies, and never after a group of freelancers alone', () => {
    const own = songWith([whole(['c', 'd'], 2), whole(['a', 'b'], 1, { own: true }), whole(['e', 'f'], 1, { own: true })]);
    expect(busyOf(own, 204)).toEqual(['busy 48 · Glass Pilot 24 · Solar Seeker 12 own · Drift Tide 12']);
  });

  it('marks own after a group of a company and freelancers on its own melodies: the company members sing their own', () => {
    const mixed = songWith([whole(['c', 'd'], 1), whole(['e', 'a', 'b', 'f'], 1, { own: true })]);
    expect(busyOf(mixed, 204)).toEqual(['busy 48 · Glass Pilot 24 · Drift Tide 24 own']);
  });

  it('on each bar of a fade in: fade k/N after the joining group, its weight counted by its share at the bar end', () => {
    const fading = songWith([whole(['c', 'd'], 1), { ids: ['a', 'b'], from: 208, to: 215, weight: 1, fadeBars: 3 }]);
    expect(busyOf(fading, 207)).toEqual(['busy 48 · Glass Pilot 48']);
    expect(busyOf(fading, 208)).toEqual(['busy 48 · Glass Pilot 36 · Solar Seeker 12 fade 1/3']);
    expect(busyOf(fading, 209)).toEqual(['busy 48 · Glass Pilot 29 · Solar Seeker 19 fade 2/3']);
    expect(busyOf(fading, 210)).toEqual(['busy 48 · Glass Pilot 24 · Solar Seeker 24 fade 3/3']);
    expect(busyOf(fading, 211)).toEqual(['busy 48 · Glass Pilot 24 · Solar Seeker 24']);
  });

  it('a group on its own melodies that fades in reads own, then the fade', () => {
    const both = songWith([whole(['c', 'd'], 1), { ids: ['a', 'b'], from: 208, to: 215, weight: 1, fadeBars: 2, own: true }]);
    expect(busyOf(both, 208)).toEqual(['busy 48 · Glass Pilot 32 · Solar Seeker 16 own fade 1/2']);
  });

  it('a group whose spell has ended is not on the line', () => {
    const leaving = songWith([whole(['c', 'd'], 1), { ids: ['a', 'b'], from: 200, to: 207, weight: 1 }]);
    expect(busyOf(leaving, 207)).toEqual(['busy 48 · Glass Pilot 24 · Solar Seeker 24']);
    expect(busyOf(leaving, 208)).toEqual(['busy 48 · Glass Pilot 48']);
  });

  it('with no roster, names each group by its first robot id and marks nothing own', () => {
    const own = songWith([whole(['c', 'd'], 2), whole(['a', 'b'], 1, { own: true }), whole(['e', 'f'], 1)]);
    expect(busyOf(own, 204, null)).toEqual(['busy 48 · c 24 · a 12 · e 12']);
  });

  it('in a gap, with no song or with no measure, shows a dash', () => {
    const gap: SongState = { songIndex: 1, section: { index: 9, start: 300, bars: 9, hold: 4, map: [], take: 0, groups: [], singers: [] } };
    expect(busyOf(gap, 302)).toEqual(['busy -']);
    expect(busyOf(undefined, 204)).toEqual(['busy -']);
    expect(busyOf(songWith([whole(['a', 'b'], 1)]), undefined)).toEqual(['busy -']);
  });

  // The catalogue's Task 6 put the chord line under the song line: re-pinned, the line before `song` to `chord`.
  it('is one line, between the chord line and the seats line', () => {
    const lines = buildHudLines(snap(), { ...at00, song: songWith([whole(['a', 'b'], 1)]), measure: 204, robots: roster }, 0);
    expect(lines.filter((l) => l.startsWith('busy'))).toHaveLength(1);
    const line = lines.findIndex((l) => l.startsWith('busy'));
    expect(lines[line - 1]).toMatch(/^chord /);
    expect(lines[line + 1]).toMatch(/^seats /);
  });

  // The seats line reads seatsAt as the engine does since Task 27: a company the section laid on its own melodies
  // has no seats.
  it('the seats line leaves out a company on its own melodies, as the engine seats it', () => {
    const seatsOf = (song: SongState) =>
      buildHudLines(snap(), { ...at00, song, measure: 204, robots: roster }, 0).filter((l) => l.startsWith('seats'));
    const bySeat = songWith([whole(['c', 'd'], 2), whole(['a', 'b'], 1), whole(['e', 'f'], 1)]);
    const onOwn = songWith([whole(['c', 'd'], 2), whole(['a', 'b'], 1, { own: true }), whole(['e', 'f'], 1)]);
    expect(seatsOf(bySeat)).toEqual(['seats Solar Seeker L · Tidal Pilot 2 | Glass Pilot L · Null Nomad 2']);
    expect(seatsOf(onOwn)).toEqual(['seats Glass Pilot L · Null Nomad 2']);
  });
});

// THE_SINGER Task 51 (docs/specs/THE_SINGER.md §1.15): on a sung bar the group in front is held to as written, and the
// busy line marks it `room` whether or not its number moved. The world and its song are the real ones at the key the
// line reads them in; the sung bars are found with isSungBar, not worked out here.
describe('buildHudLines — the busy line room mark (THE_SINGER Task 51)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const worldKey = worldKeyOf({ x: 0, y: 0 });
  const SONG_INDEX = 1;
  const START = 200;
  const BARS = 24;
  const OUT = { docking: 'active', activity: 'working' } as const;
  const robots = [
    { id: 'a', name: 'Solar Seeker', ...OUT },
    { id: 'b', name: 'Glass Pilot', ...OUT },
  ];
  const song = songOf(worldKey, SONG_INDEX);
  const place = form.songPlace(worldKey, SONG_INDEX);
  const world = { worldKey, place, song };
  const tuned = song.sections.findIndex((_, index) => sectionTune(worldKey, place, song, index) !== undefined);
  const silent = song.sections.findIndex((_, index) => sectionTune(worldKey, place, song, index) === undefined);

  const laid = (index: number, groups: LaidGroup[]): LaidSection => ({ index, start: START, bars: BARS, hold: 2, map: [60, 60], take: 1, groups, singers: [] });
  const front = (): LaidGroup => ({ ids: ['a'], from: START, to: START + BARS - 1, weight: 1 });
  const behind = (): LaidGroup => ({ ids: ['b'], from: START, to: START + BARS - 1, weight: 1 });
  const busyOf = (section: LaidSection, measure: number) =>
    buildHudLines(snap(), { ...at00, song: { songIndex: SONG_INDEX, section }, measure, robots }, 0).filter((l) => l.startsWith('busy'));
  const measures = Array.from({ length: BARS }, (_, k) => START + k);

  it('the song has a section with a tune and one without, each with bars to read', () => {
    expect(tuned).toBeGreaterThanOrEqual(0);
    expect(silent).toBeGreaterThanOrEqual(0);
    const section = laid(tuned, [front()]);
    expect(measures.some((m) => isSungBar(world, section, m))).toBe(true);
    expect(measures.some((m) => !isSungBar(world, section, m))).toBe(true);
  });

  it('marks the group in front room on a sung bar, at the number it is held to', () => {
    const section = laid(tuned, [front()]);
    const sungBars = measures.filter((m) => isSungBar(world, section, m));
    for (const measure of sungBars) expect(busyOf(section, measure), `m${measure}`).toEqual(['busy 60 · Solar Seeker 25 room']);
  });

  it('marks nothing on a bar the band has to itself, the breath among them', () => {
    const section = laid(tuned, [front()]);
    const open = measures.filter((m) => !isSungBar(world, section, m));
    for (const measure of open) expect(busyOf(section, measure), `m${measure}`).toEqual(['busy 60 · Solar Seeker 60']);
  });

  it('marks the group in front and no other on a sung bar; the group behind keeps its number', () => {
    // 48 shared 2 : 1 is 32 and 16: the group in front is held to 25, the group behind is not.
    const section = { ...laid(tuned, [{ ...front(), weight: 2 }, behind()]), map: [48, 48] };
    const measure = measures.find((m) => isSungBar(world, section, m))!;
    expect(busyOf(section, measure)).toEqual(['busy 48 · Solar Seeker 25 room · Glass Pilot 16']);
  });

  it('marks the group in front whether or not its number moved: a group already at 25 or under', () => {
    const section = { ...laid(tuned, [front(), behind()]), map: [30, 30] };
    const measure = measures.find((m) => isSungBar(world, section, m))!;
    // 30 shared 1 : 1 is 15 and 15; neither is raised to 25, and the group in front is marked all the same.
    expect(busyOf(section, measure)).toEqual(['busy 30 · Solar Seeker 15 room · Glass Pilot 15']);
  });

  it('marks nothing in a section that sings nothing, on any bar', () => {
    const section = laid(silent, [front()]);
    for (const measure of measures) expect(busyOf(section, measure), `m${measure}`).toEqual(['busy 60 · Solar Seeker 60']);
  });
});

// THE_SINGER Task 55 (docs/specs/THE_SINGER.md §1.16): the sings line, after the seats line. The world and its song are
// the real ones at the key the line reads them in; what a section sings is asked of sectionTune, not worked out here.
describe('buildHudLines — the sings line (THE_SINGER Task 55)', () => {
  const at00 = { seed: 'bravo', x: 0, y: 0 };
  const worldKey = worldKeyOf({ x: 0, y: 0 });
  const START = 200;
  const robots = [
    { id: 'a', name: 'Solar Seeker', docking: 'active', activity: 'working' },
    { id: 's1', name: 'Tidal Wisp', docking: 'active', activity: 'working' },
    { id: 's2', name: 'Iron Rover', docking: 'active', activity: 'working' },
  ] as const;

  /** A song of the world, its tunes, and a section of it laid on its whole length, the singers as given. */
  const laidOf = (songIndex: number, index: number, singers: LaidSection['singers'], pin?: SongPin) => {
    const song = songOf(worldKey, songIndex, pin);
    const section = song.sections[index];
    const hold = 2;
    const bars = section.chords.length * hold * section.passes;
    const laid: LaidSection = { index, start: START, bars, hold, map: [60, 60], take: 1, groups: [{ ids: ['a'], from: START, to: START + bars - 1, weight: 1 }], singers };
    const sung = sectionTune(worldKey, form.songPlace(worldKey, songIndex), song, index);
    return { song, section, laid, sung, perPass: section.chords.length * hold };
  };
  const singsOf = (songIndex: number, laid: LaidSection, measure: number, pin?: SongPin, world: object = at00) =>
    buildHudLines(snap(), { ...world, song: { songIndex, section: laid }, measure, robots, pin } as never, 0).filter((l) => l.startsWith('sings'));
  const inSpell = (extra: Partial<LaidSection['singers'][number]> = {}) => ({ from: START, to: START + 1000, ...extra });
  const main = (): LaidSection['singers'][number] => ({ id: 's1', cast: 'main', sings: true, ...inSpell() });
  const other = (): LaidSection['singers'][number] => ({ id: 's2', cast: 'chorus', ...inSpell() });

  /** The first song of the world that has a section sung by a tune, of the type asked for, with `passes` or more. */
  const find = (want: (s: { type: string; passes: number; doubled?: boolean }) => boolean, pin?: SongPin) => {
    for (let songIndex = 0; songIndex < 12; songIndex++) {
      const song = songOf(worldKey, songIndex, pin);
      const index = song.sections.findIndex((s, i) => want(s) && sectionTune(worldKey, form.songPlace(worldKey, songIndex), song, i) !== undefined);
      if (index >= 0) return { songIndex, index };
    }
    throw new Error('no such section in the first twelve songs');
  };

  it('names the tune\'s singer with the section type, the pass\'s letter and the pass of its passes, then the other singer on own', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus' && s.passes >= 3);
    const { laid, sung, section, perPass } = laidOf(songIndex, index, [main(), other()]);
    for (let pass = 0; pass < section.passes; pass++) {
      expect(singsOf(songIndex, laid, START + pass * perPass), `pass ${pass + 1}`).toEqual([
        `sings Tidal Wisp ${sung!.type} ${sung!.form[pass]} ${pass + 1}/${section.passes} · Iron Rover own`,
      ]);
    }
  });

  it('is the same on any bar of a pass: the pass is the pass of the bar', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus' && s.passes >= 3);
    const { laid, sung, section, perPass } = laidOf(songIndex, index, [main()]);
    const last = START + section.passes * perPass - 1;
    expect(singsOf(songIndex, laid, last)).toEqual([`sings Tidal Wisp ${sung!.type} ${sung!.form[section.passes - 1]} ${section.passes}/${section.passes}`]);
  });

  it('reads the letter of the pass itself: a doubled chorus\'s second form starts again on its first letter', () => {
    const pin: SongPin = { progressions: {}, doubled: true };
    const { songIndex, index } = find((s) => s.doubled === true, pin);
    const { laid, sung, section, perPass } = laidOf(songIndex, index, [main()], pin);
    const half = section.passes / 2;
    const letter = (pass: number) => singsOf(songIndex, laid, START + (pass - 1) * perPass, pin)[0].match(/ chorus (\S+) \d+\/\d+/)?.[1];
    expect(letter(half + 1)).toBe(sung!.form[0]);
    expect(letter(half + 1)).toBe(letter(1));
    expect(singsOf(songIndex, laid, START + half * perPass, pin)).toEqual([
      `sings Tidal Wisp chorus ${sung!.form[half]} ${half + 1}/${section.passes}`,
    ]);
  });

  it('says rest where the section sings nothing, with the singers out on own', () => {
    const { songIndex } = find(() => true);
    const song = songOf(worldKey, songIndex);
    const none = song.sections.findIndex((_, i) => sectionTune(worldKey, form.songPlace(worldKey, songIndex), song, i) === undefined);
    expect(none).toBeGreaterThanOrEqual(0);
    const { laid } = laidOf(songIndex, none, [other()]);
    expect(singsOf(songIndex, laid, START)).toEqual(['sings rest · Iron Rover own']);
    expect(singsOf(songIndex, { ...laid, singers: [{ ...other(), from: START + 500, to: START + 600 }] }, START)).toEqual(['sings rest']);
  });

  it('says rest when the tune\'s singer is not out on the bar', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus');
    const { laid } = laidOf(songIndex, index, [{ ...main(), from: START + 500, to: START + 600 }, other()]);
    expect(singsOf(songIndex, laid, START)).toEqual(['sings rest · Iron Rover own']);
  });

  it('names a singer with no roster entry by its id', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus');
    const { laid, sung } = laidOf(songIndex, index, [{ ...main(), id: 'gone' }, { ...other(), id: 'also-gone' }]);
    expect(singsOf(songIndex, laid, START)).toEqual([`sings gone ${sung!.type} ${sung!.form[0]} 1/${laidOf(songIndex, index, []).section.passes} · also-gone own`]);
  });

  it('lists a robot laid for two casts once, and not as the other of itself', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus');
    const { laid, sung, section } = laidOf(songIndex, index, [main(), { ...main(), cast: 'chorus', sings: undefined }, other(), { ...other(), cast: 'bridge' }]);
    expect(singsOf(songIndex, laid, START)).toEqual([`sings Tidal Wisp ${sung!.type} ${sung!.form[0]} 1/${section.passes} · Iron Rover own`]);
  });

  it('is a dash in the gap, with no song, no measure, no coordinates, and in a world with no singer laid', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus');
    const { laid, song } = laidOf(songIndex, index, [main(), other()]);
    const gap = { ...laid, index: song.sections.length, singers: [main(), other()] };
    expect(singsOf(songIndex, gap, START)).toEqual(['sings -']);
    expect(singsOf(songIndex, { ...laid, singers: [] }, START)).toEqual(['sings -']);
    const lines = (w: object) => buildHudLines(snap(), w as never, 0).filter((l) => l.startsWith('sings'));
    expect(lines({ ...at00, measure: START, robots })).toEqual(['sings -']);
    expect(lines({ ...at00, song: { songIndex, section: laid }, robots })).toEqual(['sings -']);
    expect(lines({ seed: 'bravo', x: undefined, y: undefined, song: { songIndex, section: laid }, measure: START, robots })).toEqual(['sings -']);
  });

  it('comes right after the seats line', () => {
    const { songIndex, index } = find((s) => s.type === 'chorus');
    const { laid } = laidOf(songIndex, index, [main()]);
    const all = buildHudLines(snap(), { ...at00, song: { songIndex, section: laid }, measure: START, robots }, 0);
    const seats = all.findIndex((l) => l.startsWith('seats'));
    expect(seats).toBeGreaterThanOrEqual(0);
    expect(all[seats + 1].startsWith('sings')).toBe(true);
  });

  it("names the main singer's harmony on a fuller pass where its song adds one, and own on a pass under 67 (THE_SINGER Tasks 62, 63)", () => {
    const { songIndex, index } = find((s) => s.type === 'chorus' && s.passes >= 3);
    // Iron Rover is the main singer, laid with the harmony its song adds, out beside Tidal Wisp, who is cast for the
    // chorus and sings its tune. The line reads what the laid singer adds: drawn or pinned, nothing is drawn again.
    const singers = (adds?: 'harmony' | 'counter'): LaidSection['singers'] => [
      { id: 's2', cast: 'main', ...inSpell(adds ? { adds } : {}) },
      { id: 's1', cast: 'chorus', sings: true, ...inSpell() },
    ];
    const { laid, sung, section } = laidOf(songIndex, index, singers('harmony'));
    const voice = `sings Tidal Wisp chorus ${sung!.form[0]} 1/${section.passes}`;
    expect(singsOf(songIndex, { ...laid, map: [90, 90] }, START)).toEqual([`${voice} · Iron Rover harmony`]);
    expect(singsOf(songIndex, { ...laid, map: [50, 50] }, START)).toEqual([`${voice} · Iron Rover own`]);
    // A song that adds nothing reads own on a fuller pass too.
    expect(singsOf(songIndex, { ...laid, singers: singers(undefined), map: [90, 90] }, START)).toEqual([`${voice} · Iron Rover own`]);
  });

  it("names the main singer's counter-melody on a fuller pass where its song adds one, and own on a pass under 67 (THE_SINGER Task 68)", () => {
    const { songIndex, index } = find((s) => s.type === 'chorus' && s.passes >= 3);
    const singers: LaidSection['singers'] = [
      { id: 's2', cast: 'main', ...inSpell({ adds: 'counter' }) },
      { id: 's1', cast: 'chorus', sings: true, ...inSpell() },
    ];
    const { laid, sung, section } = laidOf(songIndex, index, singers);
    const voice = `sings Tidal Wisp chorus ${sung!.form[0]} 1/${section.passes}`;
    expect(singsOf(songIndex, { ...laid, map: [90, 90] }, START)).toEqual([`${voice} · Iron Rover counter`]);
    expect(singsOf(songIndex, { ...laid, map: [50, 50] }, START)).toEqual([`${voice} · Iron Rover own`]);
  });
});

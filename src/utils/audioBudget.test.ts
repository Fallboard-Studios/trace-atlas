// ========================================
// IMPORTS
// ========================================
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AUDIO_LOAD_PRESETS,
  LOAD_BUS_FILTER_LFOS_MIN,
  LOAD_DRIFT_MIN,
  LOAD_EFFECTS_MIN,
  LOAD_FILTER_LFOS_MIN,
  LOAD_REVERB_MIN,
  LOAD_PLAYBACK_BELOW,
  MAX_POLYPHONY,
  MAX_ROBOTS,
} from '../constants';
import {
  clampAudioLoad,
  describeLimits,
  detectCoarsePointer,
  detectDefaultAudioLoad,
  effectsLoadToLimits,
  latencyForLoad,
  loadToSearchParam,
  orderByArrival,
  parseLoadParam,
  presetForLoad,
  presetForLoads,
  reconcileSounding,
  resolveInitialAudioLoad,
  resolveInitialEffectsLoad,
  robotLoadToLimits,
  singerRanksOf,
  withParam,
  type AdmissionRanks,
} from './audioBudget';

// ========================================
// HELPERS
// ========================================

/** 0, 0.01, … 1 — the whole dial. */
const dial = Array.from({ length: 101 }, (_, i) => i / 100);

/** Both axes at one shared dial position — the shape the single Audio Load dial had before it shipped
 *  as two sliders. A test oracle only: production merges each slider's own independent value. */
const loadToLimits = (load: number) => ({ ...robotLoadToLimits(load), ...effectsLoadToLimits(load) });

// ========================================
// both axes at one shared dial position
// ========================================

describe('the two axes at one shared dial position', () => {
  it('at Full (1): 12 robots, 16 notes, drift, filter LFOs and effects on, playback (backlog 67 G4)', () => {
    // Literal numbers as well as the constants, so a constant that drifts away from today is caught here.
    expect(loadToLimits(1)).toEqual({
      maxAudibleRobots: 12,
      maxPolyphony: 16,
      driftEnabled: true,
      filterLfosEnabled: true,
      busFilterLfosEnabled: true,
      effectsEnabled: true,
      reverbEnabled: true,
      latencyHint: 'playback',
    });
    expect(MAX_ROBOTS).toBe(12);
    expect(MAX_POLYPHONY).toBe(16);
  });

  it('at Light (0.2) is 4 robots, 8 notes, no drift, no filter LFOs, no effects, playback latency', () => {
    expect(loadToLimits(AUDIO_LOAD_PRESETS.light)).toEqual({
      maxAudibleRobots: 4,
      maxPolyphony: 8,
      driftEnabled: false,
      filterLfosEnabled: false,
      busFilterLfosEnabled: false,
      effectsEnabled: false,
      reverbEnabled: false,
      latencyHint: 'playback',
    });
  });

  it('at Standard (0.6) is 8 robots, 12 notes, no drift, filter LFOs and effects on, playback latency (decision J)', () => {
    expect(loadToLimits(AUDIO_LOAD_PRESETS.standard)).toEqual({
      maxAudibleRobots: 8,
      maxPolyphony: 12,
      driftEnabled: false,
      filterLfosEnabled: true,
      busFilterLfosEnabled: false,
      effectsEnabled: true,
      reverbEnabled: true,
      latencyHint: 'playback',
    });
  });

  it('at the bottom of the dial (0) is the floor: 2 robots, 6 notes, everything suspended', () => {
    expect(loadToLimits(0)).toEqual({
      maxAudibleRobots: 2,
      maxPolyphony: 6,
      driftEnabled: false,
      filterLfosEnabled: false,
      busFilterLfosEnabled: false,
      effectsEnabled: false,
      reverbEnabled: false,
      latencyHint: 'playback',
    });
  });

  it('has the preset anchors it documents: Light 0.2, Standard 0.6, Full 1', () => {
    expect(AUDIO_LOAD_PRESETS).toEqual({ light: 0.2, standard: 0.6, full: 1 });
  });

  describe('counts interpolate linearly', () => {
    it('robots = round(2 + 10·t) and polyphony = round(6 + 10·t)', () => {
      for (const t of [0.05, 0.15, 0.33, 0.5, 0.75, 0.9, 0.99]) {
        const limits = loadToLimits(t);
        expect(limits.maxAudibleRobots).toBe(Math.round(2 + 10 * t));
        expect(limits.maxPolyphony).toBe(Math.round(6 + 10 * t));
      }
    });

    it('never decrease as the dial rises, and stay inside their floor and ceiling', () => {
      let previous = loadToLimits(0);
      for (const t of dial) {
        const limits = loadToLimits(t);
        expect(limits.maxAudibleRobots).toBeGreaterThanOrEqual(previous.maxAudibleRobots);
        expect(limits.maxPolyphony).toBeGreaterThanOrEqual(previous.maxPolyphony);
        expect(limits.maxAudibleRobots).toBeGreaterThanOrEqual(2);
        expect(limits.maxAudibleRobots).toBeLessThanOrEqual(MAX_ROBOTS);
        expect(limits.maxPolyphony).toBeGreaterThanOrEqual(6);
        expect(limits.maxPolyphony).toBeLessThanOrEqual(MAX_POLYPHONY);
        previous = limits;
      }
    });

    it('are whole numbers everywhere', () => {
      for (const t of dial) {
        const limits = loadToLimits(t);
        expect(Number.isInteger(limits.maxAudibleRobots)).toBe(true);
        expect(Number.isInteger(limits.maxPolyphony)).toBe(true);
      }
    });
  });

  describe('thresholds are honored on both sides', () => {
    it('switches filter-frequency/Q LFOs on at exactly LOAD_FILTER_LFOS_MIN (0.4)', () => {
      expect(LOAD_FILTER_LFOS_MIN).toBe(0.4);
      expect(loadToLimits(LOAD_FILTER_LFOS_MIN - 1e-9).filterLfosEnabled).toBe(false);
      expect(loadToLimits(LOAD_FILTER_LFOS_MIN).filterLfosEnabled).toBe(true);
      expect(loadToLimits(LOAD_FILTER_LFOS_MIN + 1e-9).filterLfosEnabled).toBe(true);
    });

    it('switches the robot bus-filter LFOs on at exactly LOAD_BUS_FILTER_LFOS_MIN (0.8)', () => {
      expect(LOAD_BUS_FILTER_LFOS_MIN).toBe(0.8);
      expect(loadToLimits(LOAD_BUS_FILTER_LFOS_MIN - 1e-9).busFilterLfosEnabled).toBe(false);
      expect(loadToLimits(LOAD_BUS_FILTER_LFOS_MIN).busFilterLfosEnabled).toBe(true);
      expect(loadToLimits(LOAD_BUS_FILTER_LFOS_MIN + 1e-9).busFilterLfosEnabled).toBe(true);
    });

    it('never has the bus tier on while the global filter tier is off (the bus tier is the stricter of the two)', () => {
      expect(LOAD_BUS_FILTER_LFOS_MIN).toBeGreaterThanOrEqual(LOAD_FILTER_LFOS_MIN);
      for (const t of dial) {
        const limits = loadToLimits(t);
        if (limits.busFilterLfosEnabled) expect(limits.filterLfosEnabled, `${t}`).toBe(true);
      }
    });

    it('keeps the bus tier off while the global filter tier is off even if its own threshold were lower (the effective flag)', async () => {
      vi.resetModules();
      vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), LOAD_BUS_FILTER_LFOS_MIN: 0.1 }));
      try {
        const { effectsLoadToLimits: remocked } = await import('./audioBudget');
        expect(remocked(0.2)).toMatchObject({ filterLfosEnabled: false, busFilterLfosEnabled: false });
        expect(remocked(0.4)).toMatchObject({ filterLfosEnabled: true, busFilterLfosEnabled: true });
      } finally {
        vi.doUnmock('../constants');
        vi.resetModules();
      }
    });

    it('switches the effects (pedals and colour) on at exactly LOAD_EFFECTS_MIN (0.4): Light off, Standard and Full on', () => {
      expect(LOAD_EFFECTS_MIN).toBe(0.4);
      expect(effectsLoadToLimits(0.2).effectsEnabled).toBe(false);
      expect(effectsLoadToLimits(LOAD_EFFECTS_MIN - 1e-9).effectsEnabled).toBe(false);
      expect(effectsLoadToLimits(0.4).effectsEnabled).toBe(true);
      expect(effectsLoadToLimits(0.6).effectsEnabled).toBe(true);
      expect(effectsLoadToLimits(1).effectsEnabled).toBe(true);
      expect(effectsLoadToLimits(Number.NaN).effectsEnabled).toBe(true);
    });

    // Light tier standing cost T19 (Crawford at Gate C, 2026-10-29: the Reverb off at Light, its own threshold).
    it('switches the Reverb on at exactly LOAD_REVERB_MIN (0.4): Light off, Standard and Full on', () => {
      expect(LOAD_REVERB_MIN).toBe(0.4);
      expect(effectsLoadToLimits(0.2).reverbEnabled).toBe(false);
      expect(effectsLoadToLimits(LOAD_REVERB_MIN - 1e-9).reverbEnabled).toBe(false);
      expect(effectsLoadToLimits(0.4).reverbEnabled).toBe(true);
      expect(effectsLoadToLimits(0.6).reverbEnabled).toBe(true);
      expect(effectsLoadToLimits(1).reverbEnabled).toBe(true);
      expect(effectsLoadToLimits(Number.NaN).reverbEnabled).toBe(true);
    });

    it('rides the Effects Load axis only: the Robot Load limits carry no effects flag', () => {
      expect(robotLoadToLimits(0)).not.toHaveProperty('effectsEnabled');
      expect(robotLoadToLimits(0)).not.toHaveProperty('reverbEnabled');
      expect(robotLoadToLimits(1)).not.toHaveProperty('effectsEnabled');
    });

    it('switches drift on at exactly LOAD_DRIFT_MIN (0.8)', () => {
      expect(LOAD_DRIFT_MIN).toBe(0.8);
      expect(loadToLimits(LOAD_DRIFT_MIN - 1e-9).driftEnabled).toBe(false);
      expect(loadToLimits(LOAD_DRIFT_MIN).driftEnabled).toBe(true);
      expect(loadToLimits(LOAD_DRIFT_MIN + 1e-9).driftEnabled).toBe(true);
    });

    it('gives every dial position the playback hint, Full included: LOAD_PLAYBACK_BELOW sits above the dial', () => {
      // Decision J (docs/specs/archive/AUDIO_LOAD_BUDGET.md §7): the Pixel 8 phone run measured playback giving Standard
      // 6.6x fewer output underruns than interactive on bravo (1227 -> 186). Backlog 67 G4
      // (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md, Gate A 2026-11-07): Full too, for about 11 ms more output latency
      // and a 0.03-0.04 lower mean render load on the desktop (B8).
      expect(LOAD_PLAYBACK_BELOW).toBeGreaterThan(1);
      for (const t of dial) expect(loadToLimits(t).latencyHint).toBe('playback');
      expect(loadToLimits(1).latencyHint).toBe('playback');
    });

    it('gives Light, Standard and Full the playback hint (decision J, then backlog 67 G4)', () => {
      expect(loadToLimits(AUDIO_LOAD_PRESETS.light).latencyHint).toBe('playback');
      expect(loadToLimits(AUDIO_LOAD_PRESETS.standard).latencyHint).toBe('playback');
      expect(loadToLimits(AUDIO_LOAD_PRESETS.full).latencyHint).toBe('playback');
    });

    it('turns features on in the order drift last: filter LFOs before drift', () => {
      const filterOn = dial.find((t) => loadToLimits(t).filterLfosEnabled)!;
      const driftOn = dial.find((t) => loadToLimits(t).driftEnabled)!;
      expect(filterOn).toBeLessThan(driftOn);
    });
  });

  describe('out-of-range and non-finite input', () => {
    it('clamps below 0 to the floor and above 1 to Full', () => {
      expect(loadToLimits(-3)).toEqual(loadToLimits(0));
      expect(loadToLimits(-Infinity)).toEqual(loadToLimits(0));
      expect(loadToLimits(7)).toEqual(loadToLimits(1));
      expect(loadToLimits(Infinity)).toEqual(loadToLimits(1));
    });

    it('treats NaN as Full (the safe, today’s-behavior default)', () => {
      expect(loadToLimits(NaN)).toEqual(loadToLimits(1));
    });
  });
});

// ========================================
// clampAudioLoad
// ========================================

describe('clampAudioLoad', () => {
  it('leaves a value already on the dial alone', () => {
    for (const t of dial) expect(clampAudioLoad(t)).toBe(t);
  });

  it('clamps to [0, 1], including infinities', () => {
    expect(clampAudioLoad(-0.5)).toBe(0);
    expect(clampAudioLoad(-Infinity)).toBe(0);
    expect(clampAudioLoad(1.5)).toBe(1);
    expect(clampAudioLoad(Infinity)).toBe(1);
  });

  it('treats NaN as Full, matching the split limits', () => {
    expect(clampAudioLoad(NaN)).toBe(1);
  });
});

// ========================================
// withParam — the `load` key
// ========================================

describe('withParam on the load key', () => {
  it('adds ?load= to an empty query', () => {
    expect(withParam('', 'load', 'light')).toBe('?load=light');
  });

  it('appends after the other params and leaves them byte-for-byte alone (a bare ?debug stays bare)', () => {
    expect(withParam('?debug&seed=bravo&x=-150&y=90', 'load', 'light')).toBe('?debug&seed=bravo&x=-150&y=90&load=light');
    expect(withParam('?seed=a%20b&latency=playback', 'load', '45')).toBe('?seed=a%20b&latency=playback&load=45');
  });

  it('replaces an existing load in place, keeping its position', () => {
    expect(withParam('?load=full&debug', 'load', 'light')).toBe('?load=light&debug');
    expect(withParam('?debug&load=full&seed=x', 'load', 'standard')).toBe('?debug&load=standard&seed=x');
  });

  it('collapses a repeated load to one', () => {
    expect(withParam('?load=a&x=1&load=b', 'load', 'light')).toBe('?load=light&x=1');
  });

  it('removes load when given null, and the whole query when nothing else is left', () => {
    expect(withParam('?debug&load=light', 'load', null)).toBe('?debug');
    expect(withParam('?load=light', 'load', null)).toBe('');
    expect(withParam('', 'load', null)).toBe('');
    expect(withParam('?debug', 'load', null)).toBe('?debug');
  });

  it('accepts a query without the leading ?', () => {
    expect(withParam('debug&load=full', 'load', 'light')).toBe('?debug&load=light');
  });

  it('does not touch a param that merely starts with "load" or another key ending in load', () => {
    expect(withParam('?loader=1&preload=2', 'load', 'light')).toBe('?loader=1&preload=2&load=light');
    expect(withParam('?loader=1&load=full', 'load', null)).toBe('?loader=1');
  });

  it('round-trips through resolveInitialAudioLoad for every whole percent', () => {
    for (let percent = 0; percent <= 100; percent++) {
      const load = percent / 100;
      const search = withParam('?debug', 'load', loadToSearchParam(load));
      expect(resolveInitialAudioLoad({ search, coarsePointer: false }), `${percent}%`).toBe(load);
    }
  });
});

// ========================================
// detectCoarsePointer
// ========================================

describe('detectCoarsePointer', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it('reads (pointer: coarse)', () => {
    window.matchMedia = vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' })) as unknown as typeof window.matchMedia;
    expect(detectCoarsePointer()).toBe(true);
    window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
    expect(detectCoarsePointer()).toBe(false);
  });

  it('is false, without throwing, when matchMedia is missing or throws', () => {
    // @ts-expect-error — simulating an environment without matchMedia
    window.matchMedia = undefined;
    expect(detectCoarsePointer()).toBe(false);
    window.matchMedia = (() => {
      throw new Error('boom');
    }) as unknown as typeof window.matchMedia;
    expect(detectCoarsePointer()).toBe(false);
  });
});

// ========================================
// presetForLoad
// ========================================

describe('presetForLoad', () => {
  it('names the preset a dial position sits on', () => {
    expect(presetForLoad(0.2)).toBe('light');
    expect(presetForLoad(0.6)).toBe('standard');
    expect(presetForLoad(1)).toBe('full');
  });

  it('is null between presets, so a slider dragged off a preset leaves the radio with nothing selected', () => {
    for (const t of [0, 0.19, 0.21, 0.45, 0.59, 0.61, 0.99]) expect(presetForLoad(t), String(t)).toBeNull();
  });

  it('agrees with loadToSearchParam about which positions are presets (same whole-percent rounding)', () => {
    for (const t of dial) {
      const named = ['light', 'standard', 'full'].includes(loadToSearchParam(t));
      expect(presetForLoad(t) !== null, String(t)).toBe(named);
    }
    expect(presetForLoad(0.2004)).toBe('light');
  });

  it('treats out-of-range values by clamping and NaN as Full', () => {
    expect(presetForLoad(7)).toBe('full');
    expect(presetForLoad(NaN)).toBe('full');
    expect(presetForLoad(-1)).toBeNull();
  });
});

// ========================================
// describeLimits
// ========================================

describe('describeLimits', () => {
  it('at Light reads what is capped and what is off, and ends there', () => {
    expect(describeLimits(loadToLimits(AUDIO_LOAD_PRESETS.light))).toBe(
      'Up to 4 robots · 8 notes · no drift, filter LFOs, pedals, colour or reverb',
    );
  });

  it('at Full says everything is on (no robot-LFO cap clause, docs/specs/LFO_BANK.md Task 2)', () => {
    expect(describeLimits(loadToLimits(AUDIO_LOAD_PRESETS.full))).toBe('Up to 12 robots · 16 notes · all LFOs and drift');
  });

  it('lists what is off as one list: two things joined by "or", more by commas and a final "or"', () => {
    const full = loadToLimits(1);
    expect(describeLimits({ ...full, driftEnabled: false })).toBe('Up to 12 robots · 16 notes · no drift');
    expect(describeLimits({ ...full, driftEnabled: false, reverbEnabled: false })).toBe('Up to 12 robots · 16 notes · no drift or reverb');
    expect(describeLimits({ ...full, driftEnabled: false, filterLfosEnabled: false, reverbEnabled: false })).toBe(
      'Up to 12 robots · 16 notes · no drift, filter LFOs or reverb',
    );
  });

  it('names the Reverb when it is off, on its own or after the effects, and never when it is on', () => {
    const full = loadToLimits(1);
    expect(describeLimits({ ...full, reverbEnabled: false })).toBe('Up to 12 robots · 16 notes · no reverb');
    expect(describeLimits({ ...full, effectsEnabled: false, reverbEnabled: false })).toContain('no pedals, colour or reverb');
    for (const t of dial) {
      const limits = loadToLimits(t);
      expect(/\breverb\b/.test(describeLimits(limits)), `${t}`).toBe(!limits.reverbEnabled);
    }
  });

  it('names the effects tier when it is off, on its own or beside the LFO tiers, and never when it is on', () => {
    const full = loadToLimits(1);
    expect(describeLimits({ ...full, effectsEnabled: false })).toBe('Up to 12 robots · 16 notes · no pedals or colour');
    expect(describeLimits({ ...full, driftEnabled: false, effectsEnabled: false })).toContain('no drift, pedals or colour');
    for (const t of dial) {
      const limits = loadToLimits(t);
      const text = describeLimits(limits);
      expect(/\bpedals\b/.test(text) && /\bcolour\b/.test(text), `${t}`).toBe(!limits.effectsEnabled);
    }
  });

  it('at Standard names drift and the robot filter LFOs as off (the global filter tier is on)', () => {
    expect(describeLimits(loadToLimits(AUDIO_LOAD_PRESETS.standard))).toBe(
      'Up to 8 robots · 12 notes · no drift or robot filter LFOs',
    );
  });

  it('never names the latency, at either hint, anywhere on the dial (backlog 67 T17b: every position is playback)', () => {
    for (const t of dial) {
      for (const latencyHint of ['playback', 'interactive'] as const) {
        const text = describeLimits({ ...loadToLimits(t), latencyHint });
        expect(text, `${t} ${latencyHint}`).not.toMatch(/latency|playback|interactive|next load/i);
      }
    }
  });

  it('names a bus tier that is off on its own, and a global filter tier that is off on its own', () => {
    const full = loadToLimits(1);
    expect(describeLimits({ ...full, busFilterLfosEnabled: false })).toContain('no robot filter LFOs');
    expect(describeLimits({ ...full, busFilterLfosEnabled: false })).not.toContain('all LFOs');
    expect(describeLimits({ ...full, filterLfosEnabled: false, busFilterLfosEnabled: false })).toContain('no filter LFOs');
    expect(describeLimits({ ...full, driftEnabled: false })).toMatch(/no drift$/);
  });

  it('says all LFOs and drift only when drift, the filter tier and the bus tier are all on', () => {
    for (const t of dial) {
      const limits = loadToLimits(t);
      const allOn = limits.driftEnabled && limits.filterLfosEnabled && limits.busFilterLfosEnabled;
      expect(describeLimits(limits).includes('all LFOs and drift'), `${t}`).toBe(allOn);
    }
  });

  it('names each LFO tier correctly on both sides of the thresholds', () => {
    expect(describeLimits(loadToLimits(LOAD_FILTER_LFOS_MIN - 0.01))).toContain('no drift, filter LFOs');
    expect(describeLimits(loadToLimits(LOAD_FILTER_LFOS_MIN))).toContain('no drift or robot filter LFOs');
    expect(describeLimits(loadToLimits(LOAD_DRIFT_MIN - 0.01))).toContain('no drift');
    expect(describeLimits(loadToLimits(LOAD_DRIFT_MIN))).toContain('all LFOs and drift');
  });

  it('never mentions a robot-LFO count, anywhere on the dial (docs/specs/LFO_BANK.md Task 2 removed the cap)', () => {
    for (const t of dial) {
      expect(describeLimits(loadToLimits(t)), `${t}`).not.toContain('robot LFOs');
    }
  });

  it('is well-formed across the whole dial: starts "Up to n robots", never Infinity, NaN or undefined', () => {
    for (const t of dial) {
      const text = describeLimits(loadToLimits(t));
      expect(text, `${t}`).toMatch(/^Up to \d+ robots · \d+ notes · /);
      expect(text, `${t}`).not.toMatch(/Infinity|NaN|undefined|null/);
    }
  });

  it('uses the right counts for the limits it is given', () => {
    const text = describeLimits({ ...loadToLimits(1), maxAudibleRobots: 7, maxPolyphony: 11 });
    expect(text).toContain('Up to 7 robots');
    expect(text).toContain('11 notes');
  });
});

// ========================================
// latencyForLoad
// ========================================

describe('latencyForLoad', () => {
  it('is playback for Light, Standard and Full (decision J, then backlog 67 G4)', () => {
    expect(latencyForLoad(AUDIO_LOAD_PRESETS.light)).toBe('playback');
    expect(latencyForLoad(AUDIO_LOAD_PRESETS.standard)).toBe('playback');
    expect(latencyForLoad(AUDIO_LOAD_PRESETS.full)).toBe('playback');
  });

  it('agrees with loadToLimits across the whole dial, and treats NaN as Full (playback)', () => {
    for (const t of dial) expect(latencyForLoad(t)).toBe(loadToLimits(t).latencyHint);
    expect(latencyForLoad(NaN)).toBe('playback');
  });
});

// ========================================
// parseLoadParam / loadToSearchParam
// ========================================

describe('parseLoadParam', () => {
  it('accepts the three preset names, case-insensitively', () => {
    expect(parseLoadParam('light')).toBe(0.2);
    expect(parseLoadParam('Standard')).toBe(0.6);
    expect(parseLoadParam('FULL')).toBe(1);
  });

  it('accepts a percent from 0 to 100 and returns it as a 0–1 dial value', () => {
    expect(parseLoadParam('0')).toBe(0);
    expect(parseLoadParam('45')).toBe(0.45);
    expect(parseLoadParam('100')).toBe(1);
    expect(parseLoadParam('7.5')).toBe(0.075);
  });

  it('ignores surrounding whitespace', () => {
    expect(parseLoadParam('  light ')).toBe(0.2);
    expect(parseLoadParam(' 45 ')).toBe(0.45);
  });

  it('rejects everything else with null', () => {
    for (const bad of ['', ' ', 'abc', 'lite', '-1', '101', '100.1', 'NaN', 'Infinity', '1e2', '45%', '4 5', '.5', '5.', '--5']) {
      expect(parseLoadParam(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(parseLoadParam(null)).toBeNull();
    expect(parseLoadParam(undefined)).toBeNull();
  });
});

describe('loadToSearchParam', () => {
  it('serializes a preset value to its name and any other value to a whole percent', () => {
    expect(loadToSearchParam(0.2)).toBe('light');
    expect(loadToSearchParam(0.6)).toBe('standard');
    expect(loadToSearchParam(1)).toBe('full');
    expect(loadToSearchParam(0.45)).toBe('45');
    expect(loadToSearchParam(0)).toBe('0');
  });

  it('names a value that rounds to a preset’s percent, so a nudged slider still reads as the preset', () => {
    expect(loadToSearchParam(0.2004)).toBe('light');
    expect(loadToSearchParam(0.5996)).toBe('standard');
  });

  it('round-trips every whole percent through parseLoadParam exactly', () => {
    for (let percent = 0; percent <= 100; percent++) {
      const load = percent / 100;
      expect(parseLoadParam(loadToSearchParam(load)), `${percent}%`).toBe(load);
    }
  });

  it('clamps out-of-range input and treats NaN as Full', () => {
    expect(loadToSearchParam(-1)).toBe('0');
    expect(loadToSearchParam(5)).toBe('full');
    expect(loadToSearchParam(NaN)).toBe('full');
  });
});

// ========================================
// detection and the boot-time resolver
// ========================================

describe('detectDefaultAudioLoad', () => {
  it('is Light on a coarse-pointer (phone-like) device and Full otherwise (decision D)', () => {
    expect(detectDefaultAudioLoad({ coarsePointer: true })).toBe(AUDIO_LOAD_PRESETS.light);
    expect(detectDefaultAudioLoad({ coarsePointer: false })).toBe(AUDIO_LOAD_PRESETS.full);
  });
});

describe('resolveInitialAudioLoad', () => {
  const desktop = { coarsePointer: false };
  const phone = { coarsePointer: true };

  it('uses detection when there is no ?load=', () => {
    expect(resolveInitialAudioLoad({ search: '', ...desktop })).toBe(1);
    expect(resolveInitialAudioLoad({ search: '', ...phone })).toBe(0.2);
    expect(resolveInitialAudioLoad({ search: '?debug&seed=bravo', ...phone })).toBe(0.2);
  });

  it('lets a valid ?load= beat detection, in either direction', () => {
    expect(resolveInitialAudioLoad({ search: '?load=full', ...phone })).toBe(1);
    expect(resolveInitialAudioLoad({ search: '?load=light', ...desktop })).toBe(0.2);
    expect(resolveInitialAudioLoad({ search: '?load=45', ...desktop })).toBe(0.45);
    expect(resolveInitialAudioLoad({ search: '?load=0', ...phone })).toBe(0);
  });

  it('falls back to detection for an invalid or empty ?load=', () => {
    expect(resolveInitialAudioLoad({ search: '?load=bogus', ...phone })).toBe(0.2);
    expect(resolveInitialAudioLoad({ search: '?load=bogus', ...desktop })).toBe(1);
    expect(resolveInitialAudioLoad({ search: '?load=', ...phone })).toBe(0.2);
    expect(resolveInitialAudioLoad({ search: '?load=150', ...desktop })).toBe(1);
  });

  it('finds ?load= among other params, with or without the leading ?', () => {
    expect(resolveInitialAudioLoad({ search: '?debug&load=standard&seed=x', ...desktop })).toBe(0.6);
    expect(resolveInitialAudioLoad({ search: 'load=standard', ...desktop })).toBe(0.6);
  });

  it('uses the first ?load= if it is repeated', () => {
    expect(resolveInitialAudioLoad({ search: '?load=light&load=full', ...desktop })).toBe(0.2);
  });
});

// ========================================
// orderByArrival
// ========================================

describe('orderByArrival', () => {
  it('keeps still-eligible robots in the order they arrived and appends newly eligible ones in roster order', () => {
    expect(orderByArrival(['c', 'a'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'a', 'b', 'd']);
  });

  it('drops robots that are no longer eligible', () => {
    expect(orderByArrival(['a', 'b', 'c'], ['a', 'c'])).toEqual(['a', 'c']);
  });

  it('re-queues a robot that left and came back at the back of the line', () => {
    const afterLeaving = orderByArrival(['a', 'b', 'c'], ['b', 'c']);
    expect(orderByArrival(afterLeaving, ['a', 'b', 'c'])).toEqual(['b', 'c', 'a']);
  });

  it('returns the same array when nothing changed, so callers can skip work', () => {
    const previous = ['b', 'a'];
    expect(orderByArrival(previous, ['a', 'b'])).toBe(previous);
  });

  it('handles empty inputs and repeated ids in the eligible list', () => {
    expect(orderByArrival([], [])).toEqual([]);
    expect(orderByArrival([], ['a', 'b'])).toEqual(['a', 'b']);
    expect(orderByArrival(['a'], [])).toEqual([]);
    expect(orderByArrival([], ['a', 'a', 'b'])).toEqual(['a', 'b']);
  });
});

// ========================================
// reconcileSounding
// ========================================

describe('reconcileSounding', () => {
  // `eligible` is in ARRIVAL order (see orderByArrival) — that order is what makes admission first-come-first-served.
  const none: string[] = [];
  const noRanks: AdmissionRanks = { soloIds: none, highlightIds: none };
  const solos = (...soloIds: string[]): AdmissionRanks => ({ soloIds, highlightIds: none });
  const highlights = (...highlightIds: string[]): AdmissionRanks => ({ soloIds: none, highlightIds });

  describe('first come, first served', () => {
    it('admits eligible robots in order up to the cap and leaves the rest waiting', () => {
      expect(reconcileSounding(none, ['a', 'b', 'c', 'd', 'e'], noRanks,3)).toEqual(['a', 'b', 'c']);
    });

    it('admits everyone when the cap is not reached', () => {
      expect(reconcileSounding(none, ['a', 'b'], noRanks,4)).toEqual(['a', 'b']);
    });

    it('lets incumbents keep their slot even when earlier-arrived robots are waiting', () => {
      // c is sounding; a and b arrived (waited) earlier in the list but c holds a slot.
      expect(reconcileSounding(['c'], ['a', 'b', 'c', 'd'], noRanks,2)).toEqual(['c', 'a']);
    });

    it('gives a freed slot to the earliest waiter, not to roster (alphabetical) order', () => {
      // a, b sounding at cap 2; q then p arrived and wait. a leaves — q (earliest waiter) gets the slot, not p.
      const afterDeparture = reconcileSounding(['a', 'b'], ['b', 'q', 'p'], noRanks,2);
      expect(afterDeparture).toEqual(['b', 'q']);
    });

    it('does not let an explicit unmute jump the queue: a robot that just became eligible waits behind earlier waiters', () => {
      const arrival = orderByArrival(['a', 'b', 'c'], ['a', 'b', 'c', 'z']); // z just un-docked
      expect(reconcileSounding(['a', 'b'], arrival, noRanks,2)).toEqual(['a', 'b']);
    });

    it('drops robots that are no longer eligible and hands their slots to waiters', () => {
      expect(reconcileSounding(['a', 'b', 'c'], ['a', 'c', 'd', 'e'], noRanks,3)).toEqual(['a', 'c', 'd']);
    });

    it('drops everyone when nobody is eligible', () => {
      expect(reconcileSounding(['a', 'b'], none, noRanks,4)).toEqual([]);
    });
  });

  describe('changing the cap', () => {
    it('evicts last-in, first-out when the cap is lowered', () => {
      expect(reconcileSounding(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'], noRanks,2)).toEqual(['a', 'b']);
    });

    it('admits waiters, in order, when the cap is raised', () => {
      expect(reconcileSounding(['a', 'b'], ['a', 'b', 'c', 'd', 'e'], noRanks,4)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('a cap of 0 silences everyone', () => {
      expect(reconcileSounding(['a', 'b'], ['a', 'b', 'c'], noRanks,0)).toEqual([]);
    });

    it('treats a fractional cap as its floor and a NaN cap as no cap', () => {
      expect(reconcileSounding(none, ['a', 'b', 'c'], noRanks,2.9)).toEqual(['a', 'b']);
      expect(reconcileSounding(none, ['a', 'b', 'c'], noRanks,NaN)).toEqual(['a', 'b', 'c']);
      expect(reconcileSounding(none, ['a', 'b', 'c'], noRanks,Infinity)).toEqual(['a', 'b', 'c']);
    });
  });

  describe('solo always sounds', () => {
    it('admits a soloed robot immediately and evicts the newest non-solo robot when full', () => {
      expect(reconcileSounding(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd', 's'], solos('s'), 4)).toEqual(['a', 'b', 'c', 's']);
    });

    it('admits a solo into a free slot without evicting anyone', () => {
      expect(reconcileSounding(['a'], ['a', 's'], solos('s'), 4)).toEqual(['a', 's']);
    });

    it('never lets a later solo evict an earlier solo', () => {
      // s1 and s2 are soloed; the newest NON-solo (b) goes, not s2.
      expect(reconcileSounding(['s1', 'a', 's2', 'b'], ['s1', 'a', 's2', 'b', 's3'], solos('s1', 's2', 's3'), 4))
        .toEqual(['s1', 'a', 's2', 's3']);
    });

    it('makes a later solo wait when every slot already holds a solo (first-come among solos)', () => {
      expect(reconcileSounding(['s1', 's2'], ['s1', 's2', 's3'], solos('s1', 's2', 's3'), 2)).toEqual(['s1', 's2']);
    });

    it('caps more solos than slots at the limit, first-come', () => {
      expect(reconcileSounding(none, ['s1', 's2', 's3', 's4', 's5'], solos('s1', 's2', 's3', 's4', 's5'), 3))
        .toEqual(['s1', 's2', 's3']);
    });

    it('never lets a later non-solo arrival evict a solo', () => {
      expect(reconcileSounding(['s'], ['s', 'a'], solos('s'), 1)).toEqual(['s']);
    });

    it('when the cap is lowered, evicts non-solo robots newest-first before touching any solo', () => {
      expect(reconcileSounding(['a', 's', 'b', 'c'], ['a', 's', 'b', 'c'], solos('s'), 2)).toEqual(['a', 's']);
      expect(reconcileSounding(['a', 's'], ['a', 's'], solos('s'), 1)).toEqual(['s']);
    });

    it('when only solos remain and the cap is still lower, evicts the newest solo', () => {
      expect(reconcileSounding(['s1', 's2', 's3'], ['s1', 's2', 's3'], solos('s1', 's2', 's3'), 2)).toEqual(['s1', 's2']);
    });

    it('ignores a soloId that is not eligible', () => {
      expect(reconcileSounding(none, ['a'], solos('ghost'), 2)).toEqual(['a']);
    });
  });

  describe('Highlight ranks between Solo and Auto (spec §1.4)', () => {
    it('admits a Highlight into a free slot in arrival order, evicting nobody', () => {
      expect(reconcileSounding(['a'], ['a', 'h'], highlights('h'), 4)).toEqual(['a', 'h']);
    });

    it('a Highlight evicts the newest Auto robot when the cap is full', () => {
      expect(reconcileSounding(['a', 'b', 'c'], ['a', 'b', 'c', 'h'], highlights('h'), 3)).toEqual(['a', 'b', 'h']);
    });

    it('a Highlight skips past Solos and Highlights to evict the newest Auto', () => {
      // b is the only Auto in; the Solo and the earlier Highlight keep their slots.
      expect(reconcileSounding(['b', 's', 'h1'], ['b', 's', 'h1', 'h2'], { soloIds: ['s'], highlightIds: ['h1', 'h2'] }, 3))
        .toEqual(['s', 'h1', 'h2']);
    });

    it('a Highlight waits when every slot holds a Solo or a Highlight', () => {
      expect(reconcileSounding(['s', 'h1'], ['s', 'h1', 'h2'], { soloIds: ['s'], highlightIds: ['h1', 'h2'] }, 2))
        .toEqual(['s', 'h1']);
    });

    it('a Highlight that waits keeps its place: it is admitted first when a slot frees', () => {
      // a was an earlier arrival than h2, but h2 outranks it for the freed slot.
      expect(reconcileSounding(['x'], ['x', 'a', 'h2'], highlights('h2'), 2)).toEqual(['x', 'h2']);
    });

    it('more Highlights than slots are admitted first-come, never evicting one another', () => {
      expect(reconcileSounding(none, ['h1', 'h2', 'h3', 'a'], highlights('h1', 'h2', 'h3'), 2)).toEqual(['h1', 'h2']);
      expect(reconcileSounding(['h1', 'h2'], ['h1', 'h2', 'h3'], highlights('h1', 'h2', 'h3'), 2)).toEqual(['h1', 'h2']);
    });

    it('a later Auto arrival never evicts a Highlight', () => {
      expect(reconcileSounding(['h'], ['h', 'a'], highlights('h'), 1)).toEqual(['h']);
    });

    it('a Solo evicts the newest Auto before any Highlight', () => {
      expect(reconcileSounding(['a', 'h', 'b'], ['a', 'h', 'b', 's'], { soloIds: ['s'], highlightIds: ['h'] }, 3))
        .toEqual(['a', 'h', 's']);
    });

    it('a Solo evicts the newest Highlight when no Auto is in', () => {
      expect(reconcileSounding(['h1', 'h2'], ['h1', 'h2', 's'], { soloIds: ['s'], highlightIds: ['h1', 'h2'] }, 2))
        .toEqual(['h1', 's']);
    });

    it('a Solo waits only when every slot holds a Solo', () => {
      expect(reconcileSounding(['s1', 's2'], ['s1', 's2', 's3'], solos('s1', 's2', 's3'), 2)).toEqual(['s1', 's2']);
      expect(reconcileSounding(['s1', 'h'], ['s1', 'h', 's2'], { soloIds: ['s1', 's2'], highlightIds: ['h'] }, 2))
        .toEqual(['s1', 's2']);
    });

    it('a fallen cap evicts the newest Auto, then the newest Highlight, then the newest Solo', () => {
      const previous = ['s1', 'a1', 'h1', 'a2', 's2', 'h2'];
      const ranks: AdmissionRanks = { soloIds: ['s1', 's2'], highlightIds: ['h1', 'h2'] };
      expect(reconcileSounding(previous, previous, ranks, 5)).toEqual(['s1', 'a1', 'h1', 's2', 'h2']);
      expect(reconcileSounding(previous, previous, ranks, 4)).toEqual(['s1', 'h1', 's2', 'h2']);
      expect(reconcileSounding(previous, previous, ranks, 3)).toEqual(['s1', 'h1', 's2']);
      expect(reconcileSounding(previous, previous, ranks, 2)).toEqual(['s1', 's2']);
      expect(reconcileSounding(previous, previous, ranks, 1)).toEqual(['s1']);
    });

    it('a robot whose Highlight is removed keeps its slot', () => {
      const previous = ['a', 'h'];
      expect(reconcileSounding(previous, ['a', 'h', 'b'], noRanks,2)).toBe(previous);
    });

    it('a robot both soloed and highlighted ranks as a Solo', () => {
      // As a Solo it evicts the newest Highlight; as a Highlight it would wait.
      expect(reconcileSounding(['h1', 'h2'], ['h1', 'h2', 'sh'], { soloIds: ['sh'], highlightIds: ['h1', 'h2', 'sh'] }, 2))
        .toEqual(['h1', 'sh']);
    });

    it('ignores a highlightId that is not eligible', () => {
      expect(reconcileSounding(['a'], ['a', 'b'], highlights('ghost'), 1)).toEqual(['a']);
    });

    it('returns previous itself when a Highlight changes nothing', () => {
      const previous = ['h', 'a'];
      expect(reconcileSounding(previous, ['h', 'a', 'b'], highlights('h'), 2)).toBe(previous);
    });
  });

  describe('the group in front ranks between Highlight and Auto (HOW_BUSY §1.12, A22, Q5)', () => {
    const fronts = (...frontIds: string[]): AdmissionRanks => ({ soloIds: none, highlightIds: none, frontIds });

    it('at a cap of 4 with four Auto robots sounding, three of the group in front arriving put out the three newest', () => {
      const previous = ['a1', 'a2', 'a3', 'a4'];
      const eligible = [...previous, 'f1', 'f2', 'f3'];
      expect(reconcileSounding(previous, eligible, fronts('f1', 'f2', 'f3'), 4)).toEqual(['a1', 'f1', 'f2', 'f3']);
    });

    it('takes a free slot without putting anyone out', () => {
      expect(reconcileSounding(['a1'], ['a1', 'f1'], fronts('f1'), 4)).toEqual(['a1', 'f1']);
    });

    it('with every slot held by the group in front, a fifth of it waits', () => {
      const previous = ['f1', 'f2', 'f3', 'f4'];
      expect(reconcileSounding(previous, [...previous, 'f5'], fronts('f1', 'f2', 'f3', 'f4', 'f5'), 4)).toBe(previous);
    });

    it('waits first come first served: the earlier arrival takes the one Auto slot there is', () => {
      expect(reconcileSounding(['fa', 'a1'], ['fa', 'a1', 'fc', 'fb'], fronts('fa', 'fb', 'fc'), 2)).toEqual(['fa', 'fc']);
    });

    it('never puts out a Highlight or a Solo', () => {
      const previous = ['s', 'h'];
      const ranks: AdmissionRanks = { soloIds: ['s'], highlightIds: ['h'], frontIds: ['f'] };
      expect(reconcileSounding(previous, ['s', 'h', 'f'], ranks, 2)).toBe(previous);
    });

    it('a Highlight puts out the newest Auto first, then the newest of the group in front once no Auto is left', () => {
      const ranks: AdmissionRanks = { soloIds: none, highlightIds: ['h'], frontIds: ['f1', 'f2'] };
      expect(reconcileSounding(['f1', 'a1', 'f2'], ['f1', 'a1', 'f2', 'h'], ranks, 3)).toEqual(['f1', 'f2', 'h']);
      expect(reconcileSounding(['f1', 'f2'], ['f1', 'f2', 'h'], ranks, 2)).toEqual(['f1', 'h']);
    });

    it('a Solo puts out the newest Auto, then the newest of the group in front, then the newest Highlight', () => {
      const ranks: AdmissionRanks = { soloIds: ['s'], highlightIds: ['h'], frontIds: ['f1', 'f2'] };
      expect(reconcileSounding(['h', 'f1', 'a1', 'f2'], ['h', 'f1', 'a1', 'f2', 's'], ranks, 4)).toEqual(['h', 'f1', 'f2', 's']);
      expect(reconcileSounding(['h', 'f1', 'f2'], ['h', 'f1', 'f2', 's'], ranks, 3)).toEqual(['h', 'f1', 's']);
      expect(reconcileSounding(['h', 'f1'], ['h', 'f1', 's'], ranks, 2)).toEqual(['h', 's']);
      expect(reconcileSounding(['h', 'h2'], ['h', 'h2', 's'], { ...ranks, highlightIds: ['h', 'h2'] }, 2)).toEqual(['h', 's']);
    });

    it('a fallen cap puts out the newest Auto, then of the group in front, then Highlight, then Solo', () => {
      const previous = ['s1', 'a1', 'f1', 'h1', 'a2', 'f2', 's2', 'h2'];
      const ranks: AdmissionRanks = { soloIds: ['s1', 's2'], highlightIds: ['h1', 'h2'], frontIds: ['f1', 'f2'] };
      const at = (cap: number) => reconcileSounding(previous, previous, ranks, cap);
      expect(at(7)).toEqual(['s1', 'a1', 'f1', 'h1', 'f2', 's2', 'h2']);
      expect(at(6)).toEqual(['s1', 'f1', 'h1', 'f2', 's2', 'h2']);
      expect(at(5)).toEqual(['s1', 'f1', 'h1', 's2', 'h2']);
      expect(at(4)).toEqual(['s1', 'h1', 's2', 'h2']);
      expect(at(3)).toEqual(['s1', 'h1', 's2']);
      expect(at(2)).toEqual(['s1', 's2']);
      expect(at(1)).toEqual(['s1']);
    });

    it('a later Auto arrival never puts out the group in front', () => {
      expect(reconcileSounding(['f'], ['f', 'a'], fronts('f'), 1)).toEqual(['f']);
    });

    it('an id in two lists takes its highest rank', () => {
      // x is in front and highlighted: as a Highlight it puts out the newest of the group in front; in front, it would wait.
      const highlighted: AdmissionRanks = { soloIds: none, highlightIds: ['x'], frontIds: ['f1', 'f2', 'x'] };
      expect(reconcileSounding(['f1', 'f2'], ['f1', 'f2', 'x'], highlighted, 2)).toEqual(['f1', 'x']);
      // y is in front and soloed: as a Solo it puts out the newest Highlight; in front, it would wait.
      const soloed: AdmissionRanks = { soloIds: ['y'], highlightIds: ['h1', 'h2'], frontIds: ['y'] };
      expect(reconcileSounding(['h1', 'h2'], ['h1', 'h2', 'y'], soloed, 2)).toEqual(['h1', 'y']);
    });

    it('ignores a frontId that is not eligible', () => {
      expect(reconcileSounding(['a'], ['a', 'b'], fronts('ghost'), 1)).toEqual(['a']);
    });

    it('returns previous itself when the group in front changes nothing, and the same input twice gives the same array', () => {
      const previous = ['f1', 'a1'];
      expect(reconcileSounding(previous, ['f1', 'a1', 'a2'], fronts('f1'), 2)).toBe(previous);
      const once = reconcileSounding(['a1', 'a2'], ['a1', 'a2', 'f1'], fronts('f1'), 2);
      expect(reconcileSounding(once, ['a1', 'a2', 'f1'], fronts('f1'), 2)).toBe(once);
    });

    it('with no frontIds, or an empty list, admits as before', () => {
      const cases: [string[], string[], AdmissionRanks, number][] = [
        [['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd', 's'], solos('s'), 4],
        [['b', 's', 'h1'], ['b', 's', 'h1', 'h2'], { soloIds: ['s'], highlightIds: ['h1', 'h2'] }, 3],
        [['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'], noRanks, 2],
        [none, ['a', 'b', 'c', 'd', 'e'], noRanks, 3],
      ];
      for (const [previous, eligible, ranks, cap] of cases) {
        const without = reconcileSounding(previous, eligible, ranks, cap);
        expect(reconcileSounding(previous, eligible, { ...ranks, frontIds: [] }, cap)).toEqual(without);
        expect(reconcileSounding(previous, eligible, { ...ranks, frontIds: undefined }, cap)).toEqual(without);
      }
    });
  });

  // THE_SINGER Task 54 (spec §1.16, Open Question 22): two ranks over the group in front, the tune's singer then the
  // other singers out, so Solo, Highlight, the tune's singer, the other singers, the group in front, Auto.
  describe("the tune's singer and the other singers rank over the group in front (THE_SINGER Task 54)", () => {
    const ranked = (over: Partial<AdmissionRanks>): AdmissionRanks => ({ soloIds: none, highlightIds: none, ...over });

    it("with four allowed, the tune's singer is admitted before the group in front, though it arrives last", () => {
      const eligible = ['f1', 'f2', 'f3', 'f4', 't'];
      const ranks = ranked({ frontIds: ['f1', 'f2', 'f3', 'f4'], tuneIds: ['t'] });
      expect(reconcileSounding(none, eligible, ranks, 4)).toEqual(['t', 'f1', 'f2', 'f3']);
    });

    it("admits the tune's singer, then the other singers, then the group in front, then the rest", () => {
      const eligible = ['a1', 'f1', 'f2', 's1', 's2', 't'];
      const ranks = ranked({ frontIds: ['f1', 'f2'], tuneIds: ['t'], singerIds: ['s1', 's2'] });
      expect(reconcileSounding(none, eligible, ranks, 3)).toEqual(['t', 's1', 's2']);
      expect(reconcileSounding(none, eligible, ranks, 4)).toEqual(['t', 's1', 's2', 'f1']);
      expect(reconcileSounding(none, eligible, ranks, 5)).toEqual(['t', 's1', 's2', 'f1', 'f2']);
    });

    it("a tune's singer arriving when four sound takes the place of the newest Auto robot, then the newest of the group in front", () => {
      const ranks = ranked({ frontIds: ['f1', 'f2'], tuneIds: ['t'] });
      expect(reconcileSounding(['f1', 'a1', 'a2', 'f2'], ['f1', 'a1', 'a2', 'f2', 't'], ranks, 4)).toEqual(['f1', 'a1', 'f2', 't']);
      expect(reconcileSounding(['f1', 'f2', 'a1'], ['f1', 'f2', 'a1', 't'], ranks, 3)).toEqual(['f1', 'f2', 't']);
      expect(reconcileSounding(['f1', 'f2'], ['f1', 'f2', 't'], ranks, 2)).toEqual(['f1', 't']);
    });

    it('another singer puts out the newest of the group in front but never the tune\'s singer', () => {
      const ranks = ranked({ frontIds: ['f1', 'f2'], tuneIds: ['t'], singerIds: ['s'] });
      expect(reconcileSounding(['t', 'f1', 'f2'], ['t', 'f1', 'f2', 's'], ranks, 3)).toEqual(['t', 'f1', 's']);
      expect(reconcileSounding(['t'], ['t', 's'], ranks, 1)).toEqual(['t']);
    });

    it("a Highlight or a Solo puts out a singer, the other singers before the tune's, and a singer never puts either out", () => {
      const ranks: AdmissionRanks = { soloIds: ['so'], highlightIds: ['h'], tuneIds: ['t'], singerIds: ['s'] };
      expect(reconcileSounding(['t', 's'], ['t', 's', 'h'], ranks, 2)).toEqual(['t', 'h']);
      expect(reconcileSounding(['t', 'h'], ['t', 'h', 'so'], ranks, 2)).toEqual(['h', 'so']);
      expect(reconcileSounding(['so', 'h'], ['so', 'h', 't', 's'], ranks, 2)).toEqual(['so', 'h']);
    });

    it("a fallen cap puts out the newest Auto, then of the group in front, then the other singers, then the tune's singer, Highlight, Solo", () => {
      const previous = ['s1', 'a1', 'f1', 'h1', 't', 'a2', 'f2', 'x1', 'x2'];
      const ranks: AdmissionRanks = { soloIds: ['s1'], highlightIds: ['h1'], frontIds: ['f1', 'f2'], tuneIds: ['t'], singerIds: ['x1', 'x2'] };
      const at = (cap: number) => reconcileSounding(previous, previous, ranks, cap);
      expect(at(8)).toEqual(['s1', 'a1', 'f1', 'h1', 't', 'f2', 'x1', 'x2']);
      expect(at(6)).toEqual(['s1', 'f1', 'h1', 't', 'x1', 'x2']);
      expect(at(4)).toEqual(['s1', 'h1', 't', 'x1']);
      expect(at(3)).toEqual(['s1', 'h1', 't']);
      expect(at(2)).toEqual(['s1', 'h1']);
    });

    it('an id in two lists takes its highest rank, and an id that is not eligible is ignored', () => {
      // t is in front and the tune's singer: as the tune's singer it puts out the newest of the group in front.
      const both = ranked({ frontIds: ['f1', 'f2', 't'], tuneIds: ['t'] });
      expect(reconcileSounding(['f1', 'f2'], ['f1', 'f2', 't'], both, 2)).toEqual(['f1', 't']);
      // s is a singer and the tune's singer: it ranks as the tune's, so another singer cannot put it out.
      const twice = ranked({ tuneIds: ['s'], singerIds: ['s', 'o'] });
      expect(reconcileSounding(['s'], ['s', 'o'], twice, 1)).toEqual(['s']);
      expect(reconcileSounding(['a'], ['a', 'b'], ranked({ tuneIds: ['ghost'], singerIds: ['ghost'] }), 1)).toEqual(['a']);
    });

    it('with no tuneIds or singerIds, or empty lists, admits as before', () => {
      const cases: [string[], string[], AdmissionRanks, number][] = [
        [['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd', 'f'], ranked({ frontIds: ['f'] }), 4],
        [['b', 's', 'h1'], ['b', 's', 'h1', 'h2'], { soloIds: ['s'], highlightIds: ['h1', 'h2'] }, 3],
        [none, ['a', 'b', 'c', 'd', 'e'], noRanks, 3],
      ];
      for (const [previous, eligible, ranks, cap] of cases) {
        const without = reconcileSounding(previous, eligible, ranks, cap);
        expect(reconcileSounding(previous, eligible, { ...ranks, tuneIds: [], singerIds: [] }, cap)).toEqual(without);
        expect(reconcileSounding(previous, eligible, { ...ranks, tuneIds: undefined, singerIds: undefined }, cap)).toEqual(without);
      }
    });

    it('returns previous itself when the singers change nothing', () => {
      const previous = ['t', 's'];
      const ranks = ranked({ tuneIds: ['t'], singerIds: ['s'], frontIds: ['f'] });
      expect(reconcileSounding(previous, ['t', 's', 'f'], ranks, 2)).toBe(previous);
    });
  });

  // The one place the system and the busy run split a section's singers into the two ranks (THE_SINGER Task 54).
  describe('singerRanksOf: the tune\'s singer and the other singers, from a section\'s singers', () => {
    it('the singers that sing the tune are the tune\'s, the rest the others, each id once, in order', () => {
      const singers = [{ id: 'm' }, { id: 'c', sings: true }, { id: 'b', sings: false }];
      expect(singerRanksOf(singers)).toEqual({ tuneIds: ['c'], singerIds: ['m', 'b'] });
    });

    it('a robot laid for two casts is one id, and the tune\'s wins over the other', () => {
      const singers = [{ id: 'a' }, { id: 'a', sings: true }, { id: 'b' }, { id: 'b' }];
      expect(singerRanksOf(singers)).toEqual({ tuneIds: ['a'], singerIds: ['b'] });
    });

    it('no singers, no ranks', () => {
      expect(singerRanksOf([])).toEqual({ tuneIds: [], singerIds: [] });
    });
  });

  describe('reference stability and purity', () => {
    it('returns the very same array when nothing changed (so the caller can skip the store write)', () => {
      const previous = ['a', 'b'];
      expect(reconcileSounding(previous, ['a', 'b', 'c'], noRanks,2)).toBe(previous); // full, c still waiting
      expect(reconcileSounding(previous, ['a', 'b'], noRanks,5)).toBe(previous); // room to spare, nobody waiting
    });

    it('returns the same empty array reference for empty-to-empty', () => {
      const previous: string[] = [];
      expect(reconcileSounding(previous, none, noRanks,3)).toBe(previous);
      expect(reconcileSounding(previous, ['a'], noRanks,0)).toBe(previous);
    });

    it('returns a new array (not the previous one) when the set changed, and never mutates its inputs', () => {
      const previous = ['a', 'b'];
      const eligible = ['a', 'b', 'c'];
      const result = reconcileSounding(previous, eligible, noRanks, 3);
      expect(result).not.toBe(previous);
      expect(result).toEqual(['a', 'b', 'c']);
      expect(previous).toEqual(['a', 'b']);
      expect(eligible).toEqual(['a', 'b', 'c']);
    });

    it('never puts an id in twice, even if the eligible list repeats it', () => {
      expect(reconcileSounding(none, ['a', 'a', 'b', 'b'], noRanks,4)).toEqual(['a', 'b']);
      expect(reconcileSounding(['a'], ['a', 'a'], solos('a', 'a'), 4)).toEqual(['a']);
    });
  });

  describe('invariants over random sequences (property check)', () => {
    /** Small deterministic PRNG so a failure is reproducible. */
    const makeRandom = (seed: number) => () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];

    it('holds for every step of many random eligibility / solo / cap changes', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const random = makeRandom(seed);
        let sounding: readonly string[] = [];
        let arrival: readonly string[] = [];
        for (let step = 0; step < 80; step++) {
          const eligibleNow = ids.filter(() => random() < 0.55);
          const soloIds = eligibleNow.filter(() => random() < 0.12);
          const cap = Math.floor(random() * 14);
          arrival = orderByArrival(arrival, eligibleNow);

          const next = reconcileSounding(sounding, arrival, { soloIds, highlightIds: none }, cap);
          const label = `seed ${seed} step ${step} cap ${cap}`;

          // Never exceeds the cap, only sounds eligible robots, no duplicates.
          expect(next.length, label).toBeLessThanOrEqual(cap);
          expect(next.every((id) => eligibleNow.includes(id)), label).toBe(true);
          expect(new Set(next).size, label).toBe(next.length);

          // Work-conserving: an empty slot never coexists with a waiting robot.
          if (next.length < cap) expect(next.length, label).toBe(eligibleNow.length);

          // Solo priority: a waiting solo implies no non-solo holds a slot (a non-solo would have been evicted).
          const waitingSolo = soloIds.some((id) => !next.includes(id));
          if (waitingSolo && cap > 0) expect(next.every((id) => soloIds.includes(id)), label).toBe(true);

          // Incumbents that survive keep their relative order.
          const survivors = sounding.filter((id) => next.includes(id));
          expect(next.filter((id) => survivors.includes(id)), label).toEqual(survivors);

          // A fixed point: feeding the result back in with the same inputs changes nothing.
          expect(reconcileSounding(next, arrival, { soloIds, highlightIds: none }, cap), label).toBe(next);

          sounding = next;
        }
      }
    });

    it('holds the three-way rank over random Solo / Highlight / cap changes', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const random = makeRandom(seed);
        let sounding: readonly string[] = [];
        let arrival: readonly string[] = [];
        for (let step = 0; step < 80; step++) {
          const eligibleNow = ids.filter(() => random() < 0.6);
          const soloIds = eligibleNow.filter(() => random() < 0.1);
          const highlightIds = eligibleNow.filter((id) => !soloIds.includes(id) && random() < 0.2);
          const cap = Math.floor(random() * 14);
          arrival = orderByArrival(arrival, eligibleNow);

          const next = reconcileSounding(sounding, arrival, { soloIds, highlightIds }, cap);
          const label = `seed ${seed} step ${step} cap ${cap}`;
          const isAuto = (id: string): boolean => !soloIds.includes(id) && !highlightIds.includes(id);

          expect(next.length, label).toBeLessThanOrEqual(cap);
          expect(next.every((id) => eligibleNow.includes(id)), label).toBe(true);
          expect(new Set(next).size, label).toBe(next.length);
          if (next.length < cap) expect(next.length, label).toBe(eligibleNow.length);

          // A waiting Solo means every slot holds a Solo.
          if (cap > 0 && soloIds.some((id) => !next.includes(id))) {
            expect(next.every((id) => soloIds.includes(id)), label).toBe(true);
          }
          // A waiting Highlight means no Auto robot holds a slot.
          if (cap > 0 && highlightIds.some((id) => !next.includes(id))) {
            expect(next.some(isAuto), label).toBe(false);
          }

          const survivors = sounding.filter((id) => next.includes(id));
          expect(next.filter((id) => survivors.includes(id)), label).toEqual(survivors);
          expect(reconcileSounding(next, arrival, { soloIds, highlightIds }, cap), label).toBe(next);

          sounding = next;
        }
      }
    });

    it('holds the four-way rank over random Solo / Highlight / group in front / cap changes (HOW_BUSY A22)', () => {
      for (let seed = 1; seed <= 60; seed++) {
        const random = makeRandom(seed);
        let sounding: readonly string[] = [];
        let arrival: readonly string[] = [];
        for (let step = 0; step < 80; step++) {
          const eligibleNow = ids.filter(() => random() < 0.6);
          const soloIds = eligibleNow.filter(() => random() < 0.1);
          const highlightIds = eligibleNow.filter(() => random() < 0.15);
          // The group in front: a run of the roster, some of it not eligible, some of it highlighted or soloed too.
          const from = Math.floor(random() * ids.length);
          const frontIds = ids.slice(from, from + 1 + Math.floor(random() * 5));
          const cap = Math.floor(random() * 14);
          arrival = orderByArrival(arrival, eligibleNow);
          const ranks: AdmissionRanks = { soloIds, highlightIds, frontIds };

          const next = reconcileSounding(sounding, arrival, ranks, cap);
          const label = `seed ${seed} step ${step} cap ${cap}`;
          const isSolo = (id: string) => soloIds.includes(id);
          const isHighlight = (id: string) => !isSolo(id) && highlightIds.includes(id);
          const isFront = (id: string) => !isSolo(id) && !isHighlight(id) && frontIds.includes(id);
          const isAuto = (id: string) => !isSolo(id) && !isHighlight(id) && !isFront(id);
          const waits = (test: (id: string) => boolean) => cap > 0 && eligibleNow.some((id) => test(id) && !next.includes(id));

          expect(next.length, label).toBeLessThanOrEqual(cap);
          expect(next.every((id) => eligibleNow.includes(id)), label).toBe(true);
          expect(new Set(next).size, label).toBe(next.length);
          if (next.length < cap) expect(next.length, label).toBe(eligibleNow.length);

          // A waiting Solo means every slot holds a Solo; a waiting Highlight, a Solo or a Highlight; a waiting robot
          // of the group in front, no Auto robot.
          if (waits(isSolo)) expect(next.every(isSolo), label).toBe(true);
          if (waits(isHighlight)) expect(next.every((id) => isSolo(id) || isHighlight(id)), label).toBe(true);
          if (waits(isFront)) expect(next.some(isAuto), label).toBe(false);

          const survivors = sounding.filter((id) => next.includes(id));
          expect(next.filter((id) => survivors.includes(id)), label).toEqual(survivors);
          expect(reconcileSounding(next, arrival, ranks, cap), label).toBe(next);

          sounding = next;
        }
      }
    });
  });
});

// ========================================
// robotLoadToLimits / effectsLoadToLimits (the two-slider split)
// ========================================

describe('the two axes combined', () => {
  it('lets the two axes move independently', () => {
    const merged = { ...robotLoadToLimits(AUDIO_LOAD_PRESETS.full), ...effectsLoadToLimits(AUDIO_LOAD_PRESETS.light) };
    expect(merged.maxAudibleRobots).toBe(12);
    expect(merged.maxPolyphony).toBe(16);
    expect(merged.latencyHint).toBe('playback');
    expect(merged.driftEnabled).toBe(false);
    expect(merged.filterLfosEnabled).toBe(false);
    expect(merged.busFilterLfosEnabled).toBe(false);
  });

  it('the bus tier follows the Effects axis only, not the Robot axis', () => {
    expect({ ...robotLoadToLimits(0), ...effectsLoadToLimits(1) }.busFilterLfosEnabled).toBe(true);
    expect({ ...robotLoadToLimits(1), ...effectsLoadToLimits(0) }.busFilterLfosEnabled).toBe(false);
  });
});

// ========================================
// presetForLoads
// ========================================

describe('presetForLoads', () => {
  it('names the preset only when both axes sit on the same one', () => {
    expect(presetForLoads(AUDIO_LOAD_PRESETS.light, AUDIO_LOAD_PRESETS.light)).toBe('light');
    expect(presetForLoads(AUDIO_LOAD_PRESETS.standard, AUDIO_LOAD_PRESETS.standard)).toBe('standard');
    expect(presetForLoads(AUDIO_LOAD_PRESETS.full, AUDIO_LOAD_PRESETS.full)).toBe('full');
  });

  it('is null when the axes disagree, even if each alone sits on a preset', () => {
    expect(presetForLoads(AUDIO_LOAD_PRESETS.full, AUDIO_LOAD_PRESETS.light)).toBeNull();
    expect(presetForLoads(AUDIO_LOAD_PRESETS.light, AUDIO_LOAD_PRESETS.standard)).toBeNull();
  });

  it('is null when neither axis sits on a preset', () => {
    expect(presetForLoads(0.45, 0.45)).toBeNull();
  });
});

// ========================================
// withParam on another key
// ========================================

describe('withParam', () => {
  it('operates on a different key without disturbing an existing load param', () => {
    expect(withParam('?load=standard', 'fxLoad', 'light')).toBe('?load=standard&fxLoad=light');
    expect(withParam('?load=standard&fxLoad=full', 'fxLoad', 'light')).toBe('?load=standard&fxLoad=light');
    expect(withParam('?load=standard&fxLoad=full', 'fxLoad', null)).toBe('?load=standard');
  });
});

// ========================================
// resolveInitialEffectsLoad
// ========================================

describe('resolveInitialEffectsLoad', () => {
  const desktop = { coarsePointer: false };
  const phone = { coarsePointer: true };

  it('uses a valid ?fxLoad= over everything else', () => {
    expect(resolveInitialEffectsLoad({ search: '?fxLoad=light&load=full', ...desktop })).toBe(0.2);
    expect(resolveInitialEffectsLoad({ search: '?fxLoad=45', ...desktop })).toBe(0.45);
  });

  it('falls back to ?load= when ?fxLoad= is absent or invalid', () => {
    expect(resolveInitialEffectsLoad({ search: '?load=standard', ...desktop })).toBe(0.6);
    expect(resolveInitialEffectsLoad({ search: '?fxLoad=bogus&load=standard', ...desktop })).toBe(0.6);
  });

  it('falls back to device detection when neither param is present', () => {
    expect(resolveInitialEffectsLoad({ search: '', ...desktop })).toBe(1);
    expect(resolveInitialEffectsLoad({ search: '', ...phone })).toBe(0.2);
  });
});

// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, afterEach, vi } from 'vitest';

import {
  parseLatencyParam,
  parseDebugParam,
  parseNotesParam,
  parseTuneParam,
  parseLeadParam,
  readTuneSwitch,
  parseFloorParam,
  readFloorOff,
} from './debugParams';
import { MAX_ROBOTS } from '../constants';

// ========================================
// TESTS
// ========================================

describe('parseLatencyParam', () => {
  it('accepts the three Web Audio latency hints', () => {
    expect(parseLatencyParam('interactive')).toBe('interactive');
    expect(parseLatencyParam('balanced')).toBe('balanced');
    expect(parseLatencyParam('playback')).toBe('playback');
  });

  it('is case-insensitive', () => {
    expect(parseLatencyParam('PlayBack')).toBe('playback');
  });

  it('rejects null, empty, and unknown values (leaves Tone on its default)', () => {
    expect(parseLatencyParam(null)).toBeNull();
    expect(parseLatencyParam(undefined)).toBeNull();
    expect(parseLatencyParam('')).toBeNull();
    expect(parseLatencyParam('fast')).toBeNull();
    expect(parseLatencyParam('0.5')).toBeNull();
  });
});

describe('parseDebugParam', () => {
  it('treats a bare ?debug (empty string) and common truthy values as on', () => {
    expect(parseDebugParam('')).toBe(true);
    expect(parseDebugParam('1')).toBe(true);
    expect(parseDebugParam('true')).toBe(true);
    expect(parseDebugParam('audio')).toBe(true);
  });

  it('treats an absent param and explicit off values as off', () => {
    expect(parseDebugParam(null)).toBe(false);
    expect(parseDebugParam(undefined)).toBe(false);
    expect(parseDebugParam('0')).toBe(false);
    expect(parseDebugParam('false')).toBe(false);
    expect(parseDebugParam('off')).toBe(false);
  });
});

describe('parseNotesParam (the note cloud A/B switch, spec 1.6)', () => {
  it('is on when the param is absent', () => {
    expect(parseNotesParam(null)).toBe(true);
    expect(parseNotesParam(undefined)).toBe(true);
  });

  it('is on for a bare ?notes (an empty value)', () => {
    expect(parseNotesParam('')).toBe(true);
  });

  it('is off for off, OFF, 0 and false', () => {
    expect(parseNotesParam('off')).toBe(false);
    expect(parseNotesParam('OFF')).toBe(false);
    expect(parseNotesParam('0')).toBe(false);
    expect(parseNotesParam('false')).toBe(false);
    expect(parseNotesParam('False')).toBe(false);
  });

  it('is on for any other value', () => {
    expect(parseNotesParam('on')).toBe(true);
    expect(parseNotesParam('1')).toBe(true);
    expect(parseNotesParam('no')).toBe(true);
  });
});

// docs/specs/WORLD_MELODY.md §1.16 (A24, Q5) / docs/tasks/WORLD_MELODY.md Task 32: the world melody's listening switch,
// two query parameters read on the dev server only. docs/specs/WORLD_MELODY_B.md §1.8, B14 (roadmap 95 feature B
// Task 16): `?tune=` also takes one of the four presentation names.
describe('parseTuneParam (the listening switch: every span carries the tune, or one presentation)', () => {
  it('is on with no named presentation for always, in any case', () => {
    expect(parseTuneParam('always')).toEqual({ always: true, presentation: null });
    expect(parseTuneParam('ALWAYS')).toEqual({ always: true, presentation: null });
    expect(parseTuneParam('Always')).toEqual({ always: true, presentation: null });
  });

  it('is on, with that presentation named, for each of the four names, in any case', () => {
    for (const presentation of ['alternating', 'duet', 'wandering', 'sparse'] as const) {
      expect(parseTuneParam(presentation), presentation).toEqual({ always: true, presentation });
      expect(parseTuneParam(presentation.toUpperCase()), presentation).toEqual({ always: true, presentation });
    }
  });

  it('is off when absent, for a bare ?tune, for an unknown name, and for anything else', () => {
    expect(parseTuneParam(null)).toEqual({ always: false, presentation: null });
    expect(parseTuneParam(undefined)).toEqual({ always: false, presentation: null });
    expect(parseTuneParam('')).toEqual({ always: false, presentation: null });
    for (const other of ['1', 'on', 'true', 'yes', 'never', 'always ', ' always', 'alway', 'alwayss', '100', 'solo', 'duets', ' duet']) {
      expect(parseTuneParam(other), other).toEqual({ always: false, presentation: null });
    }
  });
});

describe('parseLeadParam (the listening switch: one robot first in the order)', () => {
  it('reads 1 to MAX_ROBOTS as that place of the roster', () => {
    expect(MAX_ROBOTS).toBe(12);
    for (let place = 1; place <= MAX_ROBOTS; place++) expect(parseLeadParam(String(place))).toBe(place);
    expect(parseLeadParam('03')).toBe(3);
  });

  it('reads nothing from a place outside the roster, a fraction, a word, a sign or nothing at all', () => {
    expect(parseLeadParam(null)).toBeNull();
    expect(parseLeadParam(undefined)).toBeNull();
    for (const other of ['', '0', '13', '100', '2.5', '3.0', 'three', '-1', '+3', ' 3', '3 ', '1e1', '0x3', 'NaN', 'Infinity', '3,4']) {
      expect(parseLeadParam(other), JSON.stringify(other)).toBeNull();
    }
  });
});

describe('readTuneSwitch (the three parameters, on the dev server only)', () => {
  it('reads all three from a query string when the dev flag is on', () => {
    expect(readTuneSwitch('?tune=always&lead=3', true)).toEqual({ always: true, presentation: null, lead: 3 });
    expect(readTuneSwitch('?lead=12', true)).toEqual({ always: false, presentation: null, lead: 12 });
    expect(readTuneSwitch('?tune=ALWAYS', true)).toEqual({ always: true, presentation: null, lead: null });
    expect(readTuneSwitch('?debug&tune=always&notes=off&lead=1', true)).toEqual({ always: true, presentation: null, lead: 1 });
    expect(readTuneSwitch('', true)).toEqual({ always: false, presentation: null, lead: null });
    expect(readTuneSwitch('?tune&lead', true)).toEqual({ always: false, presentation: null, lead: null });
    expect(readTuneSwitch('?tune=1&lead=13', true)).toEqual({ always: false, presentation: null, lead: null });
    expect(readTuneSwitch('?tune=duet&lead=5', true)).toEqual({ always: true, presentation: 'duet', lead: 5 });
    expect(readTuneSwitch('?tune=SPARSE', true)).toEqual({ always: true, presentation: 'sparse', lead: null });
    expect(readTuneSwitch('?tune=solo', true)).toEqual({ always: false, presentation: null, lead: null });
  });

  it('reads all three as off with the dev flag off, whatever the query says', () => {
    for (const query of ['?tune=always&lead=3', '?tune=always', '?lead=1', '?tune=ALWAYS&lead=12', '', '?tune=1&lead=0', '?tune=duet&lead=5']) {
      expect(readTuneSwitch(query, false), query).toEqual({ always: false, presentation: null, lead: null });
    }
  });
});

describe('parseFloorParam (the loudness floor comparison switch, backlog 96 Task 16)', () => {
  it('reads off for off in any case', () => {
    for (const off of ['off', 'OFF', 'Off', 'oFf']) expect(parseFloorParam(off), off).toBe(true);
  });

  it('reads on when absent, bare, or any other value', () => {
    expect(parseFloorParam(null)).toBe(false);
    expect(parseFloorParam(undefined)).toBe(false);
    for (const other of ['', 'on', '0', 'false', 'no', ' off', 'off ', 'offf', 'of', 'always', '1']) {
      expect(parseFloorParam(other), JSON.stringify(other)).toBe(false);
    }
  });
});

describe('readFloorOff (?floor=off, on the dev server only)', () => {
  it('reads ?floor=off from a query string when the dev flag is on', () => {
    expect(readFloorOff('?floor=off', true)).toBe(true);
    expect(readFloorOff('?floor=OFF', true)).toBe(true);
    expect(readFloorOff('?debug&tune=always&floor=off&lead=2', true)).toBe(true);
    expect(readFloorOff('', true)).toBe(false);
    expect(readFloorOff('?floor', true)).toBe(false);
    expect(readFloorOff('?floor=on', true)).toBe(false);
    expect(readFloorOff('?floor=0', true)).toBe(false);
    expect(readFloorOff('?tune=always', true)).toBe(false);
  });

  it('reads on with the dev flag off, whatever the query says', () => {
    for (const query of ['?floor=off', '?floor=OFF', '?debug&floor=off', '', '?floor=on']) {
      expect(readFloorOff(query, false), query).toBe(false);
    }
  });
});

describe('boot-time URL params', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.resetModules();
  });

  async function loadFreshWithQuery(query: string) {
    window.history.replaceState({}, '', `/${query}`);
    vi.resetModules();
    return import('./debugParams');
  }

  it('is off / unset with no query string', async () => {
    const fresh = await loadFreshWithQuery('');
    expect(fresh.isDebugEnabled()).toBe(false);
    expect(fresh.getLatencyOverride()).toBeNull();
  });

  it('reads ?debug and ?latency= independently', async () => {
    const both = await loadFreshWithQuery('?debug&latency=playback');
    expect(both.isDebugEnabled()).toBe(true);
    expect(both.getLatencyOverride()).toBe('playback');

    const latencyOnly = await loadFreshWithQuery('?latency=balanced');
    expect(latencyOnly.isDebugEnabled()).toBe(false);
    expect(latencyOnly.getLatencyOverride()).toBe('balanced');

    const debugOnly = await loadFreshWithQuery('?debug=1');
    expect(debugOnly.isDebugEnabled()).toBe(true);
    expect(debugOnly.getLatencyOverride()).toBeNull();
  });

  it('draws the note cloud unless ?notes=off', async () => {
    const plain = await loadFreshWithQuery('');
    expect(plain.isNoteCloudEnabled()).toBe(true);

    const off = await loadFreshWithQuery('?debug&notes=off');
    expect(off.isNoteCloudEnabled()).toBe(false);
    expect(off.isDebugEnabled()).toBe(true);

    const bare = await loadFreshWithQuery('?notes');
    expect(bare.isNoteCloudEnabled()).toBe(true);
  });

  it('reads ?tune=always and ?lead=<n> under the test runner, which is a dev build', async () => {
    expect(import.meta.env.DEV).toBe(true);
    const plain = await loadFreshWithQuery('');
    expect(plain.isTuneAlways()).toBe(false);
    expect(plain.getLeadOverride()).toBeNull();
    expect(plain.getTunePresentationOverride()).toBeNull();

    const both = await loadFreshWithQuery('?tune=always&lead=7');
    expect(both.isTuneAlways()).toBe(true);
    expect(both.getLeadOverride()).toBe(7);
    expect(both.getTunePresentationOverride()).toBeNull();

    const bad = await loadFreshWithQuery('?tune=on&lead=13&debug');
    expect(bad.isTuneAlways()).toBe(false);
    expect(bad.getLeadOverride()).toBeNull();
    expect(bad.isDebugEnabled()).toBe(true);
    expect(bad.getTunePresentationOverride()).toBeNull();
  });

  it('reads ?tune=<presentation> as always with that presentation named (roadmap 95 feature B Task 16)', async () => {
    const duet = await loadFreshWithQuery('?tune=duet&lead=4');
    expect(duet.isTuneAlways()).toBe(true);
    expect(duet.getTunePresentationOverride()).toBe('duet');
    expect(duet.getLeadOverride()).toBe(4);

    const unknown = await loadFreshWithQuery('?tune=solo');
    expect(unknown.isTuneAlways()).toBe(false);
    expect(unknown.getTunePresentationOverride()).toBeNull();
  });

  it('reads neither ?tune=always nor ?lead=<n> outside a dev build: with DEV_TUNING off both are off, and ?debug still reads', async () => {
    vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), DEV_TUNING: false }));
    try {
      const built = await loadFreshWithQuery('?tune=always&lead=7&debug');
      expect(built.isTuneAlways()).toBe(false);
      expect(built.getLeadOverride()).toBeNull();
      expect(built.isDebugEnabled()).toBe(true);
      expect(built.getTunePresentationOverride()).toBeNull();

      const named = await loadFreshWithQuery('?tune=duet');
      expect(named.isTuneAlways()).toBe(false);
      expect(named.getTunePresentationOverride()).toBeNull();
    } finally {
      vi.doUnmock('../constants');
    }
  });

  it('shows the tune-singer ring on the dev server alone, whatever the query (Crawford, 2026-11-30: "Dev-server only")', async () => {
    expect((await loadFreshWithQuery('')).isTuneRingEnabled()).toBe(true);
    vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), DEV_TUNING: false }));
    try {
      expect((await loadFreshWithQuery('')).isTuneRingEnabled()).toBe(false);
      expect((await loadFreshWithQuery('?tune=duet&debug')).isTuneRingEnabled()).toBe(false);
    } finally {
      vi.doUnmock('../constants');
    }
  });

  it('reads ?floor=off at boot on the dev server alone (backlog 96 Task 16)', async () => {
    expect((await loadFreshWithQuery('')).isFloorOff()).toBe(false);
    expect((await loadFreshWithQuery('?floor=on')).isFloorOff()).toBe(false);
    const off = await loadFreshWithQuery('?floor=Off&tune=always');
    expect(off.isFloorOff()).toBe(true);
    expect(off.isTuneAlways()).toBe(true);
    vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), DEV_TUNING: false }));
    try {
      const built = await loadFreshWithQuery('?floor=off&debug');
      expect(built.isFloorOff()).toBe(false);
      expect(built.isDebugEnabled()).toBe(true);
    } finally {
      vi.doUnmock('../constants');
    }
  });

  it('ignores an invalid ?latency= value', async () => {
    const fresh = await loadFreshWithQuery('?latency=warp');
    expect(fresh.getLatencyOverride()).toBeNull();
  });
});

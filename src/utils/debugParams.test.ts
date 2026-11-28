// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, afterEach, vi } from 'vitest';

import { parseLatencyParam, parseDebugParam, parseNotesParam, parseTuneParam, parseLeadParam, readTuneSwitch } from './debugParams';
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
// two query parameters read on the dev server only.
describe('parseTuneParam (the listening switch: every span carries the tune)', () => {
  it('is on for always, in any case', () => {
    expect(parseTuneParam('always')).toBe(true);
    expect(parseTuneParam('ALWAYS')).toBe(true);
    expect(parseTuneParam('Always')).toBe(true);
  });

  it('is off when absent, for a bare ?tune, and for anything else', () => {
    expect(parseTuneParam(null)).toBe(false);
    expect(parseTuneParam(undefined)).toBe(false);
    expect(parseTuneParam('')).toBe(false);
    for (const other of ['1', 'on', 'true', 'yes', 'never', 'always ', ' always', 'alway', 'alwayss', '100']) {
      expect(parseTuneParam(other), other).toBe(false);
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

describe('readTuneSwitch (the two parameters, on the dev server only)', () => {
  it('reads both from a query string when the dev flag is on', () => {
    expect(readTuneSwitch('?tune=always&lead=3', true)).toEqual({ always: true, solo: false, lead: 3, mark: false });
    expect(readTuneSwitch('?lead=12', true)).toEqual({ always: false, solo: false, lead: 12, mark: false });
    expect(readTuneSwitch('?tune=ALWAYS', true)).toEqual({ always: true, solo: false, lead: null, mark: false });
    expect(readTuneSwitch('?debug&tune=always&notes=off&lead=1', true)).toEqual({ always: true, solo: false, lead: 1, mark: false });
    expect(readTuneSwitch('', true)).toEqual({ always: false, solo: false, lead: null, mark: false });
    expect(readTuneSwitch('?tune&lead', true)).toEqual({ always: false, solo: false, lead: null, mark: false });
    expect(readTuneSwitch('?tune=1&lead=13', true)).toEqual({ always: false, solo: false, lead: null, mark: false });
  });

  it('reads ?tune=solo (any case) as the tune on every bar, and as nothing else', () => {
    expect(readTuneSwitch('?tune=solo', true)).toEqual({ always: false, solo: true, lead: null, mark: false });
    expect(readTuneSwitch('?tune=SOLO&lead=2&showlead', true)).toEqual({ always: false, solo: true, lead: 2, mark: true });
    for (const off of ['?tune=always', '?tune=solos', '?tune', '?solo', '']) expect(readTuneSwitch(off, true).solo, off).toBe(false);
  });

  it('reads ?showlead as the mark on the singer: present means on, as ?debug reads', () => {
    expect(readTuneSwitch('?showlead', true).mark).toBe(true);
    expect(readTuneSwitch('?seed=Kryndara&showlead=1', true).mark).toBe(true);
    expect(readTuneSwitch('?showlead&tune=always&lead=2', true)).toEqual({ always: true, solo: false, lead: 2, mark: true });
    for (const off of ['', '?showlead=0', '?showlead=off', '?showlead=false', '?debug']) {
      expect(readTuneSwitch(off, true).mark, off).toBe(false);
    }
  });

  it('reads them all as off with the dev flag off, whatever the query says', () => {
    for (const query of ['?tune=always&lead=3', '?tune=always', '?lead=1', '?tune=ALWAYS&lead=12', '', '?tune=1&lead=0', '?showlead', '?tune=solo']) {
      expect(readTuneSwitch(query, false), query).toEqual({ always: false, solo: false, lead: null, mark: false });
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

    const both = await loadFreshWithQuery('?tune=always&lead=7');
    expect(both.isTuneAlways()).toBe(true);
    expect(both.getLeadOverride()).toBe(7);

    const bad = await loadFreshWithQuery('?tune=on&lead=13&debug');
    expect(bad.isTuneAlways()).toBe(false);
    expect(bad.getLeadOverride()).toBeNull();
    expect(bad.isDebugEnabled()).toBe(true);
    expect(bad.isSingerMarked()).toBe(false);

    const marked = await loadFreshWithQuery('?showlead');
    expect(marked.isSingerMarked()).toBe(true);
    expect(marked.isTuneAlways()).toBe(false);
    expect(marked.isTuneSolo()).toBe(false);

    const solo = await loadFreshWithQuery('?tune=solo');
    expect(solo.isTuneSolo()).toBe(true);
    expect(solo.isTuneAlways()).toBe(false);
  });

  it('reads neither ?tune=always nor ?lead=<n> outside a dev build: with DEV_TUNING off both are off, and ?debug still reads', async () => {
    vi.doMock('../constants', async (importOriginal) => ({ ...(await importOriginal<typeof import('../constants')>()), DEV_TUNING: false }));
    try {
      const built = await loadFreshWithQuery('?tune=always&lead=7&debug&showlead');
      expect(built.isTuneAlways()).toBe(false);
      expect((await loadFreshWithQuery('?tune=solo')).isTuneSolo()).toBe(false);
      expect(built.getLeadOverride()).toBeNull();
      expect(built.isSingerMarked()).toBe(false);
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

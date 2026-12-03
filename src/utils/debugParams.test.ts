// ========================================
// IMPORTS
// ========================================
import { describe, it, expect, afterEach, vi } from 'vitest';

import {
  parseLatencyParam,
  parseDebugParam,
  parseNotesParam,
  parseFloorParam,
  readFloorOff,
} from './debugParams';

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

  it('reads ?floor=off at boot on the dev server alone (backlog 96 Task 16)', async () => {
    expect((await loadFreshWithQuery('')).isFloorOff()).toBe(false);
    expect((await loadFreshWithQuery('?floor=on')).isFloorOff()).toBe(false);
    const off = await loadFreshWithQuery('?floor=Off&tune=always');
    expect(off.isFloorOff()).toBe(true);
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

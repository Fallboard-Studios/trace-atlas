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
  parsePinParam,
  readSongPin,
} from './debugParams';
import { parseWritten } from '../engine/chordWalk';
import { TUNE_STYLES, type TuneStyle } from '../data/tuneStyles';
import type { SongPin } from '../types/song';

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

describe('parsePinParam (?pin=, docs/specs/THE_CATALOGUE.md §1.6)', () => {
  it('reads a section type pin, an ending and a doubled chorus, each alone', () => {
    expect(parsePinParam('chorus:lift')).toEqual({
      progressions: { chorus: 'lift' },
      opensOn: 'chorus',
    });
    expect(parsePinParam('end:fade')).toEqual({ progressions: {}, ending: 'fade', opensOn: 'end' });
    expect(parsePinParam('double')).toEqual({ progressions: {}, doubled: true, opensOn: 'double' });
  });

  it('reads the three together, and opens on the first part written', () => {
    const body = { progressions: { chorus: 'lift' }, ending: 'fade', doubled: true };
    expect(parsePinParam('chorus:lift,end:fade,double')).toEqual({ ...body, opensOn: 'chorus' });
    expect(parsePinParam('end:fade,double,chorus:lift')).toEqual({ ...body, opensOn: 'end' });
    expect(parsePinParam('double,chorus:lift,end:fade')).toEqual({ ...body, opensOn: 'double' });
  });

  it('reads two section types side by side', () => {
    expect(parsePinParam('bridge:far-side,chorus:lift')).toEqual({
      progressions: { bridge: 'far-side', chorus: 'lift' },
      opensOn: 'bridge',
    });
  });

  it('trims each part and each side, and skips empty parts', () => {
    expect(parsePinParam(' chorus : lift , double ')).toEqual({
      progressions: { chorus: 'lift' },
      doubled: true,
      opensOn: 'chorus',
    });
    expect(parsePinParam(',chorus:lift,,double,')).toEqual({
      progressions: { chorus: 'lift' },
      doubled: true,
      opensOn: 'chorus',
    });
  });

  it('reads nothing from an absent, empty or malformed pin', () => {
    expect(parsePinParam(null)).toBeNull();
    expect(parsePinParam(undefined)).toBeNull();
    for (const raw of [
      '',
      ' ',
      ',',
      ',,',
      'chorus',
      'chorus:',
      ':lift',
      ':',
      'end:',
      'end',
      'doubled',
      'Double',
      'double:x',
    ]) {
      expect(parsePinParam(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it('drops a malformed part, keeps the rest, and opens on the first part kept', () => {
    expect(parsePinParam('chorus,verse:lift')).toEqual({
      progressions: { verse: 'lift' },
      opensOn: 'verse',
    });
    expect(parsePinParam(':lift,end:thin')).toEqual({
      progressions: {},
      ending: 'thin',
      opensOn: 'end',
    });
    expect(parsePinParam('double:x,bridge:far-side')).toEqual({
      progressions: { bridge: 'far-side' },
      opensOn: 'bridge',
    });
  });

  it('keeps the first part for a type or an ending read twice', () => {
    expect(parsePinParam('chorus:lift,chorus:flat-side')).toEqual({
      progressions: { chorus: 'lift' },
      opensOn: 'chorus',
    });
    expect(parsePinParam('end:thin,end:fade')).toEqual({
      progressions: {},
      ending: 'thin',
      opensOn: 'end',
    });
    expect(parsePinParam('double,double,chorus:lift')).toEqual({
      progressions: { chorus: 'lift' },
      doubled: true,
      opensOn: 'double',
    });
  });

  it('keeps a type and its written progression, split at the first colon: the key s colon stays in the rest (CHORD_GRAMMAR §1.13)', () => {
    expect(parsePinParam('verse:A:I-ii7-V-I')).toEqual({ progressions: { verse: 'A:I-ii7-V-I' }, opensOn: 'verse' });
    expect(parsePinParam('verseOutro:A:ii7-V7,chorus:Eb:vi7-IV-I-V,end:fade')).toEqual({
      progressions: { verseOutro: 'A:ii7-V7', chorus: 'Eb:vi7-IV-I-V' },
      ending: 'fade',
      opensOn: 'verseOutro',
    });
    expect(parseWritten(parsePinParam('verse:A:I-ii7-V-I')!.progressions.verse)).toEqual({ key: 'A', roles: ['I', 'ii7', 'V', 'I'] });
  });

  it('parses the old id form as a rest the chord grammar does not read: chorus:lift pins nothing', () => {
    const rest = parsePinParam('chorus:lift')!.progressions.chorus;
    expect(rest).toBe('lift');
    expect(parseWritten(rest)).toBeUndefined();
  });

  it('keeps a type and an id as written, capitals and all, and an id may hold a colon', () => {
    expect(parsePinParam('verseOutro:pre-chorus')).toEqual({
      progressions: { verseOutro: 'pre-chorus' },
      opensOn: 'verseOutro',
    });
    expect(parsePinParam('Chorus:Lift')).toEqual({
      progressions: { Chorus: 'Lift' },
      opensOn: 'Chorus',
    });
    expect(parsePinParam('chorus:a:b')).toEqual({
      progressions: { chorus: 'a:b' },
      opensOn: 'chorus',
    });
  });

  it('parses parts the tables would not know: the form ignores them, not the parse', () => {
    expect(parsePinParam('bogus:thing')).toEqual({
      progressions: { bogus: 'thing' },
      opensOn: 'bogus',
    });
    expect(parsePinParam('end:loud')).toEqual({ progressions: {}, ending: 'loud', opensOn: 'end' });
  });

  it('reads a band, a song and a section as typed, none of them a part the world opens on (CHORD_GRAMMAR Task 40a)', () => {
    expect(parsePinParam('band:low,song:2,section:3')).toEqual({ progressions: {}, band: 'low', song: '2', section: '3' });
    expect(parsePinParam('band:mid')).toEqual({ progressions: {}, band: 'mid' });
    expect(parsePinParam('section:4')).toEqual({ progressions: {}, section: '4' });
    // Beside a type, the type is the part it opens on, wherever it is written.
    expect(parsePinParam('song:2,verse:A:I-IV-V-I,section:3,end:fade')).toEqual({
      progressions: { verse: 'A:I-IV-V-I' },
      song: '2',
      section: '3',
      ending: 'fade',
      opensOn: 'verse',
    });
    // As typed: the form reads them, and pinFaults names what it cannot.
    expect(parsePinParam('band:loud,song:x,section:0')).toEqual({ progressions: {}, band: 'loud', song: 'x', section: '0' });
    // A band, a song or a section is never a progression.
    expect(parsePinParam('band:low')?.progressions).toEqual({});
  });

  it('drops a band, a song or a section with an empty side, bare, or read twice (CHORD_GRAMMAR Task 40a)', () => {
    for (const raw of ['band:', 'song:', 'section:', 'band', 'song', 'section', ' band : , song: ']) {
      expect(parsePinParam(raw), JSON.stringify(raw)).toBeNull();
    }
    expect(parsePinParam('band:low,band:high,song:1,song:4,section:2,section:5')).toEqual({
      progressions: {},
      band: 'low',
      song: '1',
      section: '2',
    });
    expect(parsePinParam(' band : high , chorus:lift ')).toEqual({ progressions: { chorus: 'lift' }, band: 'high', opensOn: 'chorus' });
  });

  it('reads a singer as typed, never a part the world opens on (THE_SINGER Task 19)', () => {
    expect(parsePinParam('sing:4')).toEqual({ progressions: {}, sing: '4' });
    expect(parsePinParam('section:3,sing:4')).toEqual({ progressions: {}, section: '3', sing: '4' });
    // Beside a type, a band, a song and a section, the type is still the part it opens on.
    expect(parsePinParam('sing:4,band:low,song:2,section:3,chorus:A:I-IV-V-I')).toEqual({
      progressions: { chorus: 'A:I-IV-V-I' },
      band: 'low',
      song: '2',
      section: '3',
      sing: '4',
      opensOn: 'chorus',
    });
    // As typed: pinFaults names what the form cannot read.
    expect(parsePinParam('sing:x')).toEqual({ progressions: {}, sing: 'x' });
    expect(parsePinParam(' sing : 13 ')).toEqual({ progressions: {}, sing: '13' });
    // A singer is never a progression.
    expect(parsePinParam('sing:4')?.progressions).toEqual({});
  });

  it('drops a singer with an empty side, bare, or read twice (THE_SINGER Task 19)', () => {
    for (const raw of ['sing:', 'sing', ' sing : ', ':4']) {
      expect(parsePinParam(raw), JSON.stringify(raw)).toBeNull();
    }
    expect(parsePinParam('sing:4,sing:7')).toEqual({ progressions: {}, sing: '4' });
    expect(parsePinParam('sing:,sing:7')).toEqual({ progressions: {}, sing: '7' });
  });

  it('reads a cast as typed, never a part the world opens on (THE_SINGER Task 33)', () => {
    expect(parsePinParam('cast:two')).toEqual({ progressions: {}, cast: 'two' });
    expect(parsePinParam('cast:two')?.opensOn).toBeUndefined();
    // Beside a type, a singer and a place, the type is still the part it opens on.
    expect(parsePinParam('cast:three,band:low,section:3,chorus:A:I-IV-V-I')).toEqual({
      progressions: { chorus: 'A:I-IV-V-I' },
      band: 'low',
      section: '3',
      cast: 'three',
      opensOn: 'chorus',
    });
    // As typed: pinFaults names what the form cannot read.
    expect(parsePinParam(' cast : four ')).toEqual({ progressions: {}, cast: 'four' });
    // A cast is never a progression.
    expect(parsePinParam('cast:two')?.progressions).toEqual({});
  });

  it('drops a cast with an empty side, bare, or read twice (THE_SINGER Task 33)', () => {
    for (const raw of ['cast:', 'cast', ' cast : ']) {
      expect(parsePinParam(raw), JSON.stringify(raw)).toBeNull();
    }
    expect(parsePinParam('cast:one,cast:three')).toEqual({ progressions: {}, cast: 'one' });
    expect(parsePinParam('cast:,cast:three')).toEqual({ progressions: {}, cast: 'three' });
  });

  it('reads a join as typed, never a part the world opens on (THE_SINGER Task 60)', () => {
    expect(parsePinParam('join:counter')).toEqual({ progressions: {}, join: 'counter' });
    expect(parsePinParam('join:counter')?.opensOn).toBeUndefined();
    // Beside a type, a cast and a place, the type is still the part it opens on.
    expect(parsePinParam('cast:two,join:harmony,band:low,chorus:A:I-IV-V-I')).toEqual({
      progressions: { chorus: 'A:I-IV-V-I' },
      band: 'low',
      cast: 'two',
      join: 'harmony',
      opensOn: 'chorus',
    });
    // As typed: pinFaults names what the form cannot read.
    expect(parsePinParam(' join : duet ')).toEqual({ progressions: {}, join: 'duet' });
    // A join is never a progression.
    expect(parsePinParam('join:counter')?.progressions).toEqual({});
  });

  it('drops a join with an empty side, bare, or read twice (THE_SINGER Task 60)', () => {
    for (const raw of ['join:', 'join', ' join : ']) {
      expect(parsePinParam(raw), JSON.stringify(raw)).toBeNull();
    }
    expect(parsePinParam('join:none,join:counter')).toEqual({ progressions: {}, join: 'none' });
    expect(parsePinParam('join:,join:counter')).toEqual({ progressions: {}, join: 'counter' });
  });

  it('reads a type named like an object property as a type of its own', () => {
    const pin = parsePinParam(
      'constructor:lift,toString:far-side,constructor:flat-side,__proto__:drift'
    );
    expect(pin?.opensOn).toBe('constructor');
    expect(Object.keys(pin?.progressions ?? {})).toEqual(['constructor', 'toString', '__proto__']);
    expect(pin?.progressions.constructor).toBe('lift');
    expect(Object.getOwnPropertyDescriptor(pin?.progressions, '__proto__')?.value).toBe('drift');
  });
});

describe('readSongPin (?pin=, on the dev server only)', () => {
  it('reads ?pin= from a query string when the dev flag is on', () => {
    expect(readSongPin('?seed=kr1nd4ra&x=12&y=68&debug&pin=chorus:lift', true)).toEqual({
      progressions: { chorus: 'lift' },
      opensOn: 'chorus',
    });
    expect(readSongPin('?pin=chorus%3Alift%2Cend%3Afade', true)).toEqual({
      progressions: { chorus: 'lift' },
      ending: 'fade',
      opensOn: 'chorus',
    });
    expect(readSongPin('', true)).toBeNull();
    expect(readSongPin('?pin', true)).toBeNull();
    expect(readSongPin('?pin=chorus', true)).toBeNull();
    expect(readSongPin('?debug&floor=off', true)).toBeNull();
    // A band, a song and a section alone (CHORD_GRAMMAR Task 40a).
    expect(readSongPin('?seed=kr1nd4ra&x=12&y=68&debug&pin=song:2,section:3,band:low', true)).toEqual({
      progressions: {},
      song: '2',
      section: '3',
      band: 'low',
    });
  });

  it('reads a singer from the query on the dev server (THE_SINGER Task 19)', () => {
    expect(readSongPin('?seed=kr1nd4ra&x=12&y=68&debug&pin=section:3,sing:4', true)).toEqual({
      progressions: {},
      section: '3',
      sing: '4',
    });
  });

  it('reads a cast from the query on the dev server (THE_SINGER Task 33)', () => {
    expect(readSongPin('?seed=kr1nd4ra&x=12&y=68&debug&pin=cast:two', true)).toEqual({ progressions: {}, cast: 'two' });
  });

  it('reads a join from the query on the dev server (THE_SINGER Task 60)', () => {
    expect(readSongPin('?seed=kr1nd4ra&x=12&y=68&debug&pin=cast:two,join:harmony', true)).toEqual({
      progressions: {},
      cast: 'two',
      join: 'harmony',
    });
  });

  it('never reads once from the query: only the board sets it (AUDIO_OVERHAUL_LISTENING_BOARD Task 3)', () => {
    expect(readSongPin('?pin=once', true)).toBeNull();
    for (const query of ['?pin=once:true', '?pin=once,section:3', '?pin=section:3,once:1']) {
      expect(readSongPin(query, true)?.once, query).toBeUndefined();
    }
  });

  it('never reads develop from the query: only the board sets it (AUDIO_OVERHAUL_LISTENING_BOARD Task 21k)', () => {
    for (const query of ['?pin=develop:busiest', '?pin=develop:plain,section:3', '?pin=section:3,develop']) {
      expect(readSongPin(query, true)?.develop, query).toBeUndefined();
    }
  });

  it('reads no pin with the dev flag off, whatever the query says', () => {
    for (const query of ['?pin=chorus:lift', '?debug&pin=end:fade,double', '', '?pin=double', '?pin=sing:4', '?pin=section:3,sing:4', '?pin=cast:two', '?pin=join:counter']) {
      expect(readSongPin(query, false), query).toBeNull();
    }
  });
});

/** The module loaded afresh under `query`: its boot-time reads run again. */
async function loadFreshWithQuery(query: string) {
  window.history.replaceState({}, '', `/${query}`);
  vi.resetModules();
  return import('./debugParams');
}

describe('boot-time URL params', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.resetModules();
  });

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

  it('reads ?pin= at boot on the dev server alone (the catalogue, Task 1)', async () => {
    expect((await loadFreshWithQuery('')).getSongPin()).toBeNull();
    expect((await loadFreshWithQuery('?debug&pin=chorus')).getSongPin()).toBeNull();
    const pinned = await loadFreshWithQuery(
      '?seed=kr1nd4ra&x=12&y=68&debug&pin=bridge:far-side,end:thin'
    );
    expect(pinned.getSongPin()).toEqual({
      progressions: { bridge: 'far-side' },
      ending: 'thin',
      opensOn: 'bridge',
    });
    expect(pinned.isDebugEnabled()).toBe(true);
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      DEV_TUNING: false,
    }));
    try {
      const built = await loadFreshWithQuery('?pin=chorus:lift&debug');
      expect(built.getSongPin()).toBeNull();
      expect(built.isDebugEnabled()).toBe(true);
    } finally {
      vi.doUnmock('../constants');
    }
  });

  it('hands back a pin whose change does not reach the next read', async () => {
    const fresh = await loadFreshWithQuery('?pin=chorus:lift,double');
    const first = fresh.getSongPin();
    if (!first) throw new Error('no pin read');
    (first.progressions as Record<string, string>).chorus = 'flat-side';
    (first.progressions as Record<string, string>).bridge = 'far-side';
    first.opensOn = 'end';
    first.ending = 'fade';
    expect(fresh.getSongPin()).toEqual({
      progressions: { chorus: 'lift' },
      doubled: true,
      opensOn: 'chorus',
    });
  });

  it('ignores an invalid ?latency= value', async () => {
    const fresh = await loadFreshWithQuery('?latency=warp');
    expect(fresh.getLatencyOverride()).toBeNull();
  });
});

describe('setSongPin (the board sets the pin, on the dev server only; docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3)', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.resetModules();
  });

  it('hands the pin set back through getSongPin, a copy each call', async () => {
    const fresh = await loadFreshWithQuery('');
    const pin = { progressions: { chorus: 'A:I-ii7-V-I' }, song: '1', section: '3' };
    fresh.setSongPin(pin, true);
    const first = fresh.getSongPin();
    expect(first).toEqual(pin);
    expect(first).not.toBe(pin);
    const second = fresh.getSongPin();
    expect(second).toEqual(pin);
    expect(second).not.toBe(first);
    expect(second?.progressions).not.toBe(first?.progressions);
  });

  it('replaces a pin read from the address', async () => {
    const fresh = await loadFreshWithQuery('?pin=chorus:lift,double');
    fresh.setSongPin({ progressions: {}, song: '2' }, true);
    expect(fresh.getSongPin()).toEqual({ progressions: {}, song: '2' });
  });

  it('does not let a change to the pin handed in reach the next read', async () => {
    const fresh = await loadFreshWithQuery('');
    const pin: SongPin = { progressions: { chorus: 'lift' }, song: '1' };
    fresh.setSongPin(pin, true);
    (pin.progressions as Record<string, string>).chorus = 'flat-side';
    (pin.progressions as Record<string, string>).bridge = 'far-side';
    pin.song = '4';
    pin.ending = 'fade';
    expect(fresh.getSongPin()).toEqual({ progressions: { chorus: 'lift' }, song: '1' });
  });

  it("does not let a change to the candidate handed in, its style's lists and objects included, reach the next read", async () => {
    const fresh = await loadFreshWithQuery('');
    // The style's lists and window are the test's own, so changing them leaves the shipped Hymn table alone.
    const moveOdds: [number, number, number, number, number] = [...TUNE_STYLES.hymn.moveOdds];
    const cells = [...TUNE_STYLES.hymn.cells];
    const window = { behind: 2, ahead: 9 };
    const style: TuneStyle = { ...TUNE_STYLES.hymn, moveOdds, cells, window };
    const candidate = { type: 'chorus' as const, style, stream: 'board:s', key: 'k1' };
    const pin: SongPin = { progressions: {}, candidate };
    const before = structuredClone(pin);
    fresh.setSongPin(pin, true);
    moveOdds[0] = 0.9;
    window.behind = 7;
    cells.push(cells[0]);
    candidate.key = 'k2';
    expect(fresh.getSongPin()).toEqual(before);
  });

  it('hands a candidate of its own on each read, its style and its lists too', async () => {
    const fresh = await loadFreshWithQuery('');
    const style: TuneStyle = { ...TUNE_STYLES.hymn, window: { behind: 2, ahead: 9 } };
    fresh.setSongPin({ progressions: {}, candidate: { type: 'verse', style, stream: 'board:s', key: 'k1' } }, true);
    const first = fresh.getSongPin()?.candidate;
    const second = fresh.getSongPin()?.candidate;
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(second?.style).not.toBe(first?.style);
    expect(second?.style.window).not.toBe(first?.style.window);
    expect(second?.style.moveOdds).not.toBe(first?.style.moveOdds);
    expect(second?.style.cells).not.toBe(first?.style.cells);
    // Nor is the record handed in shared with a read.
    expect(first?.style).not.toBe(style);
  });

  it('clears the pin when handed null', async () => {
    const fresh = await loadFreshWithQuery('?pin=chorus:lift');
    expect(fresh.getSongPin()).not.toBeNull();
    fresh.setSongPin(null, true);
    expect(fresh.getSongPin()).toBeNull();
  });

  it('changes nothing with the dev flag off, a pin or null', async () => {
    const fresh = await loadFreshWithQuery('?pin=chorus:lift,double');
    const before = fresh.getSongPin();
    fresh.setSongPin({ progressions: { verse: 'far-side' }, song: '2' }, false);
    expect(fresh.getSongPin()).toEqual(before);
    fresh.setSongPin(null, false);
    expect(fresh.getSongPin()).toEqual(before);

    const unpinned = await loadFreshWithQuery('');
    unpinned.setSongPin({ progressions: {}, song: '2' }, false);
    expect(unpinned.getSongPin()).toBeNull();
  });

  it('reads the dev flag from DEV_TUNING when none is handed in', async () => {
    const dev = await loadFreshWithQuery('');
    dev.setSongPin({ progressions: {}, song: '2' });
    expect(dev.getSongPin()).toEqual({ progressions: {}, song: '2' });
    vi.doMock('../constants', async (importOriginal) => ({
      ...(await importOriginal<typeof import('../constants')>()),
      DEV_TUNING: false,
    }));
    try {
      const built = await loadFreshWithQuery('');
      built.setSongPin({ progressions: {}, song: '2' });
      expect(built.getSongPin()).toBeNull();
    } finally {
      vi.doUnmock('../constants');
    }
  });
});

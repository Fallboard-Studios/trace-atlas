// ========================================
// IMPORTS
// ========================================
/// Pure string parsing, read once from the URL at module load, same as seedUtils.ts. The constant is the dev flag the
// loudness floor's comparison switch is read under.
import { DEV_TUNING } from '../constants';
import type { SongPin } from '../types/song';

// ========================================
// TYPES
// ========================================

/** The Web Audio `AudioContextLatencyCategory` values. */
export type LatencyHint = 'interactive' | 'balanced' | 'playback';

// ========================================
// FUNCTIONS
// ========================================

/**
 * Parse a `?latency=` URL param. Only the three standard latency categories are accepted
 * (case-insensitive); anything else returns `null`, i.e. "leave Tone on its default".
 */
export function parseLatencyParam(raw: string | null | undefined): LatencyHint | null {
  const value = raw?.toLowerCase();
  return value === 'interactive' || value === 'balanced' || value === 'playback' ? value : null;
}

/**
 * Parse a `?debug` URL param. Present (including the bare `?debug`, which arrives as an empty
 * string) means on; absent or an explicit `0`/`false`/`off` means off.
 */
export function parseDebugParam(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) return false;
  const value = raw.toLowerCase();
  return value !== '0' && value !== 'false' && value !== 'off';
}

/**
 * Parse a `?notes=` URL param, the note cloud's A/B switch (ROBOT_NOTE_CLOUD.md §1.6, §7.2 A8).
 * Only an explicit `off`/`0`/`false` (case-insensitive) turns the cloud off; absent, a bare
 * `?notes` and anything else leave it on. `?debug`'s reading, but on when absent.
 */
export function parseNotesParam(raw: string | null | undefined): boolean {
  return raw === null || raw === undefined || parseDebugParam(raw);
}

/**
 * Parse a `?floor=` URL param, the loudness floor's comparison switch (docs/specs/ROBOT_LOUDNESS_FLOOR.md Q5): true
 * (the floor is off) for `off` alone, in any case. Absent, a bare `?floor` and any other value leave the floor on.
 */
export function parseFloorParam(raw: string | null | undefined): boolean {
  return raw?.toLowerCase() === 'off';
}

/**
 * Whether `?floor=off` turns the loudness floor off, read only when `dev` is true (DEV_TUNING: the dev server).
 * Outside it the floor is on whatever the query says. Pure: the flag is handed in.
 */
export function readFloorOff(search: string, dev: boolean): boolean {
  return dev && parseFloorParam(new URLSearchParams(search).get('floor'));
}

/** The parts of a pin that say where and how the world plays, not what (docs/tasks/CHORD_GRAMMAR.md Task 40a): the
 *  band every section is laid in, the song and section it opens on, the robot that sings (docs/tasks/THE_SINGER.md
 *  Task 19), the casting every song plays at (Task 33) and the part its fuller choruses add (Task 60). */
const PLACE_PARTS = ['band', 'song', 'section', 'sing', 'cast', 'join'] as const;
type PlacePart = (typeof PLACE_PARTS)[number];
const placePartOf = (name: string): PlacePart | undefined => PLACE_PARTS.find((part) => part === name);

/**
 * Parse a `?pin=` URL param (docs/specs/THE_CATALOGUE.md §1.6): parts between commas, each side trimmed.
 * `<type>:<key>:<roles>` pins a section type to a written progression (docs/specs/CHORD_GRAMMAR.md §1.13: split at the
 * first colon, so `verse:A:I-ii7-V-I` keeps `verse` and `A:I-ii7-V-I`, both as written), `end:<kind>` an ending, and
 * `double` the doubled chorus; `band:<band>`, `song:<n>` and `section:<n>` (docs/tasks/CHORD_GRAMMAR.md Task 40a) the
 * band every section is laid in and the song and section the world opens on; `sing:<n>` (docs/tasks/THE_SINGER.md
 * Task 19) the robot that sings, its number in the roster; `cast:<kind>` (Task 33) the casting every song plays at;
 * `join:<part>` (Task 60) the part its fuller choruses add. A part with an empty side, a bare word other than `double`,
 * `double` with a colon, and a second part for a type, an ending, a band, a song, a section, a singer, a cast or a join
 * already read are dropped. `opensOn` is the first part kept that the world can open on: a type, `end` or `double`,
 * never a band, a song, a section, a singer, a cast or a join. Null with no part kept. Pure string parsing: nothing is
 * checked against the tables here.
 */
export function parsePinParam(raw: string | null | undefined): SongPin | null {
  if (raw === null || raw === undefined) return null;
  const progressions = new Map<string, string>();
  const placed: Partial<Record<PlacePart, string>> = {};
  let ending: string | undefined;
  let doubled = false;
  let opensOn: string | undefined;
  for (const part of raw.split(',')) {
    const colon = part.indexOf(':');
    const left = (colon < 0 ? part : part.slice(0, colon)).trim();
    const right = colon < 0 ? undefined : part.slice(colon + 1).trim();
    const place = placePartOf(left);
    let kept: string | undefined;
    if (right === undefined) {
      if (left === 'double') {
        doubled = true;
        kept = 'double';
      }
    } else if (left === '' || right === '' || left === 'double') {
      // A side left empty, or `double` given a value: nothing to read.
    } else if (left === 'end') {
      if (ending === undefined) {
        ending = right;
        kept = 'end';
      }
    } else if (place) {
      // Read, but never a part the world opens on.
      placed[place] ??= right;
    } else if (!progressions.has(left)) {
      progressions.set(left, right);
      kept = left;
    }
    opensOn ??= kept;
  }
  if (opensOn === undefined && Object.keys(placed).length === 0) return null;
  // fromEntries defines own properties, so a type named `__proto__` or `constructor` is a key like any other.
  const pin: SongPin = { progressions: Object.fromEntries(progressions), ...placed };
  if (opensOn !== undefined) pin.opensOn = opensOn;
  if (ending !== undefined) pin.ending = ending;
  if (doubled) pin.doubled = true;
  return pin;
}

/**
 * The `?pin=` pin, read only when `dev` is true (DEV_TUNING: the dev server), as readFloorOff is. Outside it no
 * world is pinned, whatever the query says. Pure: the flag is handed in.
 */
export function readSongPin(search: string, dev: boolean): SongPin | null {
  return dev ? parsePinParam(new URLSearchParams(search).get('pin')) : null;
}

// ========================================
// BOOT-TIME URL READ (browser only)
// ========================================

let LATENCY_OVERRIDE: LatencyHint | null = null;
let DEBUG_ENABLED = false;
let NOTE_CLOUD_ENABLED = true;
let FLOOR_OFF = false;
let SONG_PIN: SongPin | null = null;

if (typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  LATENCY_OVERRIDE = parseLatencyParam(params.get('latency'));
  DEBUG_ENABLED = parseDebugParam(params.get('debug'));
  NOTE_CLOUD_ENABLED = parseNotesParam(params.get('notes'));
  FLOOR_OFF = readFloorOff(window.location.search, DEV_TUNING);
  SONG_PIN = readSongPin(window.location.search, DEV_TUNING);
}

/** The `?latency=` override, or `null` when none was given (or it was invalid). */
export function getLatencyOverride(): LatencyHint | null {
  return LATENCY_OVERRIDE;
}

/** Whether `?debug` asked for the on-screen audio diagnostics readout. */
export function isDebugEnabled(): boolean {
  return DEBUG_ENABLED;
}

/** Whether the note cloud is drawn: false only under `?notes=off` (or `0`/`false`). */
export function isNoteCloudEnabled(): boolean {
  return NOTE_CLOUD_ENABLED;
}

/** Whether `?floor=off` turned the loudness floor off, for the ear gate's comparison: the dev server only. Never
 *  stored, saved or linked. */
export function isFloorOff(): boolean {
  return FLOOR_OFF;
}

/** The `?pin=` pin read at boot on the dev server, or the one `setSongPin` last set, or null. A copy each call, so a
 *  caller's change never reaches the next read. Never stored, saved, linked or shown. */
export function getSongPin(): SongPin | null {
  return copyPin(SONG_PIN);
}

/** Replaces the pin with a copy of `pin` (null clears it), only when `dev` is true (DEV_TUNING: the dev server);
 *  outside it, nothing changes. The listening board's way in (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.3): a
 *  change to `pin` after the call never reaches the next read. Never stored, saved, linked or shown. */
export function setSongPin(pin: SongPin | null, dev: boolean = DEV_TUNING): void {
  if (!dev) return;
  SONG_PIN = copyPin(pin);
}

/** A pin's copy, its progressions copied too, and its candidate whole (its style's lists and objects included), so
 *  neither side's change reaches the other. */
function copyPin(pin: SongPin | null): SongPin | null {
  if (!pin) return null;
  const { candidate, ...rest } = pin;
  return {
    ...rest,
    progressions: { ...pin.progressions },
    ...(candidate ? { candidate: structuredClone(candidate) } : {}),
  };
}

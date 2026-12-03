// ========================================
// IMPORTS
// ========================================
/// Pure string parsing, read once from the URL at module load, same as seedUtils.ts. The constant is the dev flag the
// loudness floor's comparison switch is read under.
import { DEV_TUNING } from '../constants';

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

// ========================================
// BOOT-TIME URL READ (browser only)
// ========================================

let LATENCY_OVERRIDE: LatencyHint | null = null;
let DEBUG_ENABLED = false;
let NOTE_CLOUD_ENABLED = true;
let FLOOR_OFF = false;

if (typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  LATENCY_OVERRIDE = parseLatencyParam(params.get('latency'));
  DEBUG_ENABLED = parseDebugParam(params.get('debug'));
  NOTE_CLOUD_ENABLED = parseNotesParam(params.get('notes'));
  FLOOR_OFF = readFloorOff(window.location.search, DEV_TUNING);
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

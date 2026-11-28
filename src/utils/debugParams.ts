// ========================================
// IMPORTS
// ========================================
/// Pure string parsing, read once from the URL at module load, same as seedUtils.ts. The constants are the dev flag the
// world melody's listening switch is read under, and the roster's size.
import { DEV_TUNING, MAX_ROBOTS } from '../constants';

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
 * Parse a `?tune=` URL param, half of the world melody's listening switch (docs/specs/WORLD_MELODY.md §1.16): on only
 * for `always` (case-insensitive), which makes every span carry the tune. Absent, a bare `?tune` and anything else are
 * off.
 */
export function parseTuneParam(raw: string | null | undefined): boolean {
  return raw?.toLowerCase() === 'always';
}

/**
 * Parse a `?lead=` URL param, the other half (§1.16): the place of the roster, from 1 to MAX_ROBOTS, whose robot is
 * put first in the order of singers. A whole number written in digits alone; anything else, and a place outside the
 * roster, is `null`: no override.
 */
export function parseLeadParam(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined || !/^\d+$/.test(raw)) return null;
  const place = Number(raw);
  return place >= 1 && place <= MAX_ROBOTS ? place : null;
}

/** The listening switch as read: whether every span carries the tune, the roster place put first, if any, and whether
 *  the robot singing the tune wears a red ring in the world (`?showlead`, a finding aid). */
export interface TuneSwitch {
  always: boolean;
  /** `?tune=solo`: the tune on every bar, back to back, the others at the clear level. */
  solo: boolean;
  lead: number | null;
  mark: boolean;
}

/**
 * The world melody's listening switch from a query string (§1.16, A24): `?tune=always`, `?lead=<n>` and `?showlead`
 * (present means on, as `?debug` reads), read only when `dev` is true (DEV_TUNING: the dev server). Outside it all
 * three read as off whatever the query says, so a built app never plays or draws under the switch. Pure: the flag is
 * handed in.
 */
export function readTuneSwitch(search: string, dev: boolean): TuneSwitch {
  if (!dev) return { always: false, solo: false, lead: null, mark: false };
  const params = new URLSearchParams(search);
  return {
    always: parseTuneParam(params.get('tune')),
    solo: params.get('tune')?.toLowerCase() === 'solo',
    lead: parseLeadParam(params.get('lead')),
    mark: parseDebugParam(params.get('showlead')),
  };
}

// ========================================
// BOOT-TIME URL READ (browser only)
// ========================================

let LATENCY_OVERRIDE: LatencyHint | null = null;
let DEBUG_ENABLED = false;
let NOTE_CLOUD_ENABLED = true;
let TUNE_SWITCH: TuneSwitch = { always: false, solo: false, lead: null, mark: false };

if (typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  LATENCY_OVERRIDE = parseLatencyParam(params.get('latency'));
  DEBUG_ENABLED = parseDebugParam(params.get('debug'));
  NOTE_CLOUD_ENABLED = parseNotesParam(params.get('notes'));
  TUNE_SWITCH = readTuneSwitch(window.location.search, DEV_TUNING);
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

/** Whether `?tune=always` asked for every span to carry the world's tune: the dev server only. Never stored, saved or
 *  linked. */
export function isTuneAlways(): boolean {
  return TUNE_SWITCH.always;
}

/** Whether `?tune=solo` asked for the tune on every bar, back to back, the others at the clear level: the dev server
 *  only. Never stored, saved or linked. */
export function isTuneSolo(): boolean {
  return TUNE_SWITCH.solo;
}

/** The roster place `?lead=<n>` puts first in the order of singers, or `null`: the dev server only. Never stored,
 *  saved or linked. */
export function getLeadOverride(): number | null {
  return TUNE_SWITCH.lead;
}

/** Whether `?showlead` asked for a red ring on the robot singing the tune: the dev server only. Never stored, saved
 *  or linked. */
export function isSingerMarked(): boolean {
  return TUNE_SWITCH.mark;
}

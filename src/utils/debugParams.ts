// ========================================
// IMPORTS
// ========================================
/// Pure string parsing, read once from the URL at module load, same as seedUtils.ts. The constants are the dev flag the
// world melody's listening switch is read under, and the roster's size.
import { DEV_TUNING, MAX_ROBOTS } from '../constants';
import { TUNE_PRESENTATIONS, type TunePresentation } from '../engine/tunePresentation';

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
 * Parse a `?tune=` URL param, half of the world melody's listening switch (docs/specs/WORLD_MELODY.md §1.16, spec B
 * §1.8, B14): on for `always` (case-insensitive), which makes every span carry the tune, or for one of the four
 * presentation names (also case-insensitive), which plays as `always` with every span drawing that presentation,
 * span 0 included. Absent, a bare `?tune`, an unknown name (`?tune=solo`) and anything else are off.
 */
export function parseTuneParam(raw: string | null | undefined): { always: boolean; presentation: TunePresentation | null } {
  const value = raw?.toLowerCase();
  if (value === 'always') return { always: true, presentation: null };
  const presentation = (TUNE_PRESENTATIONS as readonly string[]).includes(value ?? '') ? (value as TunePresentation) : null;
  return presentation === null ? { always: false, presentation: null } : { always: true, presentation };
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

/** The listening switch as read: whether every span carries the tune, the presentation named (if any, spec B B14),
 *  and the roster place put first, if any. */
export interface TuneSwitch {
  always: boolean;
  presentation: TunePresentation | null;
  lead: number | null;
}

/**
 * The world melody's listening switch from a query string (§1.16, A24; spec B §1.8, B14): `?tune=always`,
 * `?tune=<presentation>` and `?lead=<n>`, read only when `dev` is true (DEV_TUNING: the dev server). Outside it both
 * read as off whatever the query says, so a built app never plays under the switch. Pure: the flag is handed in.
 */
export function readTuneSwitch(search: string, dev: boolean): TuneSwitch {
  if (!dev) return { always: false, presentation: null, lead: null };
  const params = new URLSearchParams(search);
  const { always, presentation } = parseTuneParam(params.get('tune'));
  return { always, presentation, lead: parseLeadParam(params.get('lead')) };
}

/**
 * Parse a `?floor=` URL param, the loudness floor's comparison switch (docs/specs/ROBOT_LOUDNESS_FLOOR.md Q5): true
 * (the floor is off) for `off` alone, in any case. Absent, a bare `?floor` and any other value leave the floor on.
 */
export function parseFloorParam(raw: string | null | undefined): boolean {
  return raw?.toLowerCase() === 'off';
}

/**
 * Whether `?floor=off` turns the loudness floor and the singer's lift off, read only when `dev` is true (DEV_TUNING:
 * the dev server), as `?tune=` is. Outside it the floor is on whatever the query says. Pure: the flag is handed in.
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
let TUNE_SWITCH: TuneSwitch = { always: false, presentation: null, lead: null };
let FLOOR_OFF = false;

if (typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  LATENCY_OVERRIDE = parseLatencyParam(params.get('latency'));
  DEBUG_ENABLED = parseDebugParam(params.get('debug'));
  NOTE_CLOUD_ENABLED = parseNotesParam(params.get('notes'));
  TUNE_SWITCH = readTuneSwitch(window.location.search, DEV_TUNING);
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

/** Whether `?tune=always` asked for every span to carry the world's tune: the dev server only. Never stored, saved or
 *  linked. */
export function isTuneAlways(): boolean {
  return TUNE_SWITCH.always;
}

/** Whether the world view draws the red ring on the robot singing the tune: on the dev server alone (DEV_TUNING), so a
 *  built app shows none (Crawford, 2026-11-30: "Dev-server only"; it is not one of the guardrail's overlays). */
export function isTuneRingEnabled(): boolean {
  return DEV_TUNING;
}

/** The presentation `?tune=<presentation>` named (spec B §1.8, B14), or `null` for a plain `?tune=always` or no
 *  switch: the dev server only. Never stored, saved or linked. */
export function getTunePresentationOverride(): TunePresentation | null {
  return TUNE_SWITCH.presentation;
}

/** The roster place `?lead=<n>` puts first in the order of singers, or `null`: the dev server only. Never stored,
 *  saved or linked. */
export function getLeadOverride(): number | null {
  return TUNE_SWITCH.lead;
}

/** Whether `?floor=off` turned the loudness floor and the singer's lift off, for the ear gate's comparison: the dev
 *  server only. Never stored, saved or linked. */
export function isFloorOff(): boolean {
  return FLOOR_OFF;
}

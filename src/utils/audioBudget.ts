// ========================================
// IMPORTS
// ========================================
// Constants and copy only — no Tone, no stores — so audioContextSetup can use this before any Tone node exists.
import {
  AUDIO_LOAD_PRESETS,
  LOAD_AUDIBLE_ROBOTS_MIN,
  LOAD_BUS_FILTER_LFOS_MIN,
  LOAD_DRIFT_MIN,
  LOAD_EFFECTS_MIN,
  LOAD_FILTER_LFOS_MIN,
  LOAD_PLAYBACK_BELOW,
  LOAD_REVERB_MIN,
  LOAD_POLYPHONY_MIN,
  MAX_POLYPHONY,
  MAX_ROBOTS,
} from '../constants';
import { CONTENT, fill, optionsRecord } from '@/content';

// ========================================
// TYPES
// ========================================

/** The two Web Audio latency categories the budget chooses between. */
export type LoadLatencyHint = 'playback' | 'interactive';

/**
 * The caps the Robot Load slider sets (docs/specs/archive/AUDIO_LOAD_BUDGET.md §1.2, "shipped as two sliders"
 * note): how much is sounding at once, plus the boot-time latency hint (an output-buffer concern, not
 * a modulation-cost one, so it rides this axis rather than the effects one).
 */
export interface RobotLoadLimits {
  /** How many robots may sound at once (LOAD_AUDIBLE_ROBOTS_MIN..MAX_ROBOTS). */
  maxAudibleRobots: number;
  /** Simultaneous-note ceiling (LOAD_POLYPHONY_MIN..MAX_POLYPHONY). */
  maxPolyphony: number;
  /** Only meaningful at page load — a context's latencyHint is fixed at creation. */
  latencyHint: LoadLatencyHint;
}

/** The caps the Effects Load slider sets: LFO/drift modulation cost, and whether the pedals and colour run. */
export interface EffectsLoadLimits {
  /** The pedals and colour effects: every chain cell and room branch lit from its Mix (false = held dark, Mix kept). */
  effectsEnabled: boolean;
  /** The global Reverb: its output wired to its return (false = unwired, Amount, Length and Pre-Delay kept). */
  reverbEnabled: boolean;
  /** Drift ("stacked" LFOs). */
  driftEnabled: boolean;
  /** Global lpf/hpf frequency + Q LFOs (EQ-gain LFOs are always allowed). */
  filterLfosEnabled: boolean;
  /** A robot's own bus-filter cutoff LFO ('bus.frequency'): effective, so false whenever the global filter tier is off too. */
  busFilterLfosEnabled: boolean;
}

/** Every cap either Audio Load slider sets, combined — what `describeLimits` and the diagnostics HUD read. */
export type LoadLimits = RobotLoadLimits & EffectsLoadLimits;

// ========================================
// HELPERS
// ========================================

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

// ========================================
// FUNCTIONS
// ========================================

/** Clamp to the dial's 0–1 range; NaN is Full, the safe "today's behavior" default. */
export function clampAudioLoad(audioLoad: number): number {
  if (Number.isNaN(audioLoad)) return AUDIO_LOAD_PRESETS.full;
  return Math.min(1, Math.max(0, audioLoad));
}

/** The Robot Load slider in, its caps out — linear for the counts, threshold for the latency hint. */
export function robotLoadToLimits(robotLoad: number): RobotLoadLimits {
  const load = clampAudioLoad(robotLoad);
  return {
    maxAudibleRobots: Math.round(lerp(LOAD_AUDIBLE_ROBOTS_MIN, MAX_ROBOTS, load)),
    maxPolyphony: Math.round(lerp(LOAD_POLYPHONY_MIN, MAX_POLYPHONY, load)),
    latencyHint: load < LOAD_PLAYBACK_BELOW ? 'playback' : 'interactive',
  };
}

/** The Effects Load slider in, its caps out — thresholds for the booleans. */
export function effectsLoadToLimits(effectsLoad: number): EffectsLoadLimits {
  const load = clampAudioLoad(effectsLoad);
  return {
    effectsEnabled: load >= LOAD_EFFECTS_MIN,
    reverbEnabled: load >= LOAD_REVERB_MIN,
    driftEnabled: load >= LOAD_DRIFT_MIN,
    filterLfosEnabled: load >= LOAD_FILTER_LFOS_MIN,
    // Effective, not raw: a bus link is also held off whenever the global filter tier is, so consumers read one flag.
    busFilterLfosEnabled: load >= LOAD_FILTER_LFOS_MIN && load >= LOAD_BUS_FILTER_LFOS_MIN,
  };
}

/** The latency hint for a Robot Load slider position (used at page load, before any Tone node exists). */
export function latencyForLoad(audioLoad: number): LoadLatencyHint {
  return robotLoadToLimits(audioLoad).latencyHint;
}

/** What describeLimits names as switched off: the option keys of `fleet.quality.limits.off`. */
type OffItem = 'drift' | 'filterLfos' | 'robotFilterLfos' | 'pedals' | 'colour' | 'reverb';

// "a or b", "a, b or c": the copy's British English, the conjunction the platform's own.
const OFF_LIST = new Intl.ListFormat('en-GB', { type: 'disjunction' });

/**
 * One line saying what a dial position means, for the Audio Load readout — e.g. "Up to 4 robots · 8 notes · no drift,
 * filter LFOs, pedals, colour or reverb", every word from `fleet.quality.limits.*`. It never names the latency hint:
 * every position boots at playback (backlog 67 T17b). Never prints Infinity or NaN.
 */
export function describeLimits(limits: LoadLimits): string {
  const parts = [
    fill('fleet.quality.limits.robots', { n: String(limits.maxAudibleRobots) }),
    fill('fleet.quality.limits.notes', { n: String(limits.maxPolyphony) }),
  ];
  // The bus tier is only named when the global filter tier is on: with it off, "filter LFOs" already covers both.
  const off: OffItem[] = [];
  if (!limits.driftEnabled) off.push('drift');
  if (!limits.filterLfosEnabled) off.push('filterLfos');
  else if (!limits.busFilterLfosEnabled) off.push('robotFilterLfos');
  if (!limits.effectsEnabled) off.push('pedals', 'colour');
  if (!limits.reverbEnabled) off.push('reverb');
  const offNames = optionsRecord('fleet.quality.limits.off');
  parts.push(
    off.length === 0
      ? CONTENT['fleet.quality.limits.allOn'].human
      : fill('fleet.quality.limits.off', { list: OFF_LIST.format(off.map((item) => offNames[item].humanLabel)) }),
  );
  return parts.join(' · ');
}

const PRESET_NAMES = Object.keys(AUDIO_LOAD_PRESETS) as Array<keyof typeof AUDIO_LOAD_PRESETS>;
const PERCENT = /^\d+(\.\d+)?$/;

/**
 * Parse a `?load=` URL param: a preset name (light|standard|full, case-insensitive) or a percent from
 * 0 to 100. Anything else — including an empty value — returns `null`, i.e. "not pinned".
 */
export function parseLoadParam(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const value = raw.trim().toLowerCase();
  const preset = PRESET_NAMES.find((name) => name === value);
  if (preset) return AUDIO_LOAD_PRESETS[preset];
  if (!PERCENT.test(value)) return null;
  const percent = Number(value);
  return percent <= 100 ? percent / 100 : null;
}

/**
 * The preset a dial position sits on — judged at whole-percent resolution, like the slider — or null when it is
 * between presets (so a slider dragged off a preset leaves the radio with nothing selected).
 */
export function presetForLoad(audioLoad: number): keyof typeof AUDIO_LOAD_PRESETS | null {
  const percent = Math.round(clampAudioLoad(audioLoad) * 100);
  return PRESET_NAMES.find((name) => Math.round(AUDIO_LOAD_PRESETS[name] * 100) === percent) ?? null;
}

/**
 * The preset the shared radio shows selected: only when BOTH the Robot Load and Effects Load sliders
 * sit on the SAME preset — the two-slider extension of `presetForLoad`'s "off a preset leaves the
 * radio unselected" rule. Clicking a preset sets both sliders to it, so this is selected right after;
 * dragging either slider away from the other desyncs them and clears the radio.
 */
export function presetForLoads(robotLoad: number, effectsLoad: number): keyof typeof AUDIO_LOAD_PRESETS | null {
  const robotPreset = presetForLoad(robotLoad);
  return robotPreset !== null && robotPreset === presetForLoad(effectsLoad) ? robotPreset : null;
}

/**
 * The `?load=` value for a dial position: a preset's name when the value rounds to that preset's
 * percent, otherwise a whole percent. `parseLoadParam(loadToSearchParam(x))` gives back x to the percent.
 */
export function loadToSearchParam(audioLoad: number): string {
  return presetForLoad(audioLoad) ?? String(Math.round(clampAudioLoad(audioLoad) * 100));
}

/**
 * `search` with its `name` param set to `value` — or removed when `value` is null — and every other param left
 * byte-for-byte alone (a bare `?debug` stays bare, which URLSearchParams would not preserve). An existing `name`
 * is replaced in place (repeats collapse to one); otherwise it is appended. Returns "" when nothing is left.
 */
export function withParam(search: string, name: string, value: string | null): string {
  const parts = search.replace(/^\?/, '').split('&').filter(Boolean);
  const isParam = (part: string): boolean => part.split('=')[0] === name;
  const next: string[] = [];
  let placed = false;
  for (const part of parts) {
    if (!isParam(part)) next.push(part);
    else if (!placed && value !== null) {
      next.push(`${name}=${value}`);
      placed = true;
    }
  }
  if (!placed && value !== null) next.push(`${name}=${value}`);
  return next.length > 0 ? `?${next.join('&')}` : '';
}

/** Whether the primary pointer is coarse (phone-like). Browser-only; false without matchMedia or if it throws. */
export function detectCoarsePointer(): boolean {
  try {
    return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  } catch {
    return false;
  }
}

/** Phone-like devices (a coarse primary pointer) default to Light; everything else to Full (decision D). */
export function detectDefaultAudioLoad(env: { coarsePointer: boolean }): number {
  return env.coarsePointer ? AUDIO_LOAD_PRESETS.light : AUDIO_LOAD_PRESETS.full;
}

/** The Robot Load slider's position at page load: a valid `?load=` wins, otherwise device detection. */
export function resolveInitialAudioLoad(env: { search: string; coarsePointer: boolean }): number {
  const pinned = parseLoadParam(new URLSearchParams(env.search).get('load'));
  return pinned ?? detectDefaultAudioLoad(env);
}

/**
 * The Effects Load slider's position at page load: a valid `?fxLoad=` wins, otherwise it falls back to
 * whatever the Robot Load slider resolves to (`?load=`, then device detection) — so an existing
 * `?load=` link still pins both sliders together, and `?fxLoad=` is only needed to pin them apart.
 */
export function resolveInitialEffectsLoad(env: { search: string; coarsePointer: boolean }): number {
  const pinned = parseLoadParam(new URLSearchParams(env.search).get('fxLoad'));
  return pinned ?? resolveInitialAudioLoad(env);
}

// ========================================
// ADMISSION — which robots sound when more are eligible than slots
// ========================================

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

const sameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

function lastIndexWhere(ids: readonly string[], test: (id: string) => boolean): number {
  for (let i = ids.length - 1; i >= 0; i--) if (test(ids[i])) return i;
  return -1;
}

/**
 * The eligible robots in the order they became eligible: robots already queued keep their place, newly
 * eligible ones join the back in roster order, and robots that left drop out (so one that docks and
 * undocks re-queues at the back). This ordering is what makes admission first-come-first-served —
 * `reconcileSounding` only ever sees the result. Returns `previousOrder` itself when nothing changed.
 */
export function orderByArrival(previousOrder: readonly string[], eligibleNow: readonly string[]): readonly string[] {
  const eligible = unique(eligibleNow);
  const eligibleSet = new Set(eligible);
  const kept = previousOrder.filter((id) => eligibleSet.has(id));
  const keptSet = new Set(kept);
  const next = [...kept, ...eligible.filter((id) => !keptSet.has(id))];
  return sameOrder(next, previousOrder) ? previousOrder : next;
}

/** Admission rank: a Solo outranks a Highlight, which outranks the tune's singer, then the other singers out, then the
 *  group in front, which outranks an Auto robot (THE_SINGER spec §1.16, Open Question 22). */
const AUTO = 0;
const FRONT = 1;
const SINGER = 2;
const TUNE = 3;
const HIGHLIGHT = 4;
const SOLO = 5;

/** The ranked subsets of the eligible robots, named so the lists cannot be swapped at a call site. An id in more than
 *  one takes its highest rank; an id that is not eligible is ignored. */
export interface AdmissionRanks {
  soloIds: readonly string[];
  highlightIds: readonly string[];
  /** The playing section's group in front (docs/specs/HOW_BUSY.md §1.12, A22; sectionGroups.ts's frontIds). Absent or
   *  empty, nobody holds the rank and the order is the ranks around it. */
  frontIds?: readonly string[];
  /** The laid singer that `sings`, the voice of the section's tune (THE_SINGER spec §1.16): over every other singer and
   *  the group in front, under a Highlight. Absent or empty, nobody holds the rank. */
  tuneIds?: readonly string[];
  /** The other singers out on the section (THE_SINGER spec §1.16): over the group in front, under the tune's singer.
   *  Absent or empty, nobody holds the rank. */
  singerIds?: readonly string[];
}

/**
 * A section's singers as the budget's two singer ranks (THE_SINGER spec §1.16, Task 54): the ones that `sing` the tune,
 * and the rest. A robot laid for two casts is one id, and the tune's rank wins. The system (a laid section's singers) and
 * the busy run (the singers out on a bar) both split them here.
 */
export function singerRanksOf(singers: readonly { id: string; sings?: boolean }[]): { tuneIds: string[]; singerIds: string[] } {
  const tuneIds = [...new Set(singers.filter((s) => s.sings === true).map((s) => s.id))];
  const singerIds = [...new Set(singers.map((s) => s.id).filter((id) => !tuneIds.includes(id)))];
  return { tuneIds, singerIds };
}

/**
 * First-come-first-served admission ranked Solo, then Highlight, then the tune's singer, then the other singers, then
 * the group in front, then Auto (docs/specs/archive/AUDIO_LOAD_BUDGET.md §1.3; docs/specs/MONITOR_MODE_TRUSTWORTHY.md
 * §1.4; docs/specs/HOW_BUSY.md §1.12, A22; docs/specs/THE_SINGER.md §1.16). `previous` is the current sounding set in
 * admission order; `eligible` is every robot `isRobotAudible` allows, **in arrival order** (see `orderByArrival`);
 * `ranks` holds the soloed, highlighted, tune's-singer, other-singer and in-front subsets (`AdmissionRanks`).
 *
 * 1. Keep every still-eligible member of `previous`, in order.
 * 2. If the cap fell, evict the newest Auto robot, then the newest of the group in front, then the newest other
 *    singer, then the tune's singer, then the newest Highlight, then the newest Solo, until it fits.
 * 3. Admit each rank from the top down (Solo, Highlight, the tune's singer, the other singers, the group in front),
 *    each robot not yet in, in arrival order: into a free slot, else by evicting the newest robot of the lowest rank
 *    below its own; one that finds only its own rank and those above waits (first-come).
 * 4. Fill any free slots from arrival order, so a freed slot goes to the earliest waiter.
 *
 * Returns `previous` itself (same reference) when nothing changed, so the caller can skip the store write.
 * A NaN cap means no cap.
 */
export function reconcileSounding(
  previous: readonly string[],
  eligible: readonly string[],
  { soloIds, highlightIds, frontIds = [], tuneIds = [], singerIds = [] }: AdmissionRanks,
  maxAudibleRobots: number,
): readonly string[] {
  const cap = Number.isNaN(maxAudibleRobots) ? Infinity : Math.max(0, Math.floor(maxAudibleRobots));
  const arrival = unique(eligible);
  const eligibleSet = new Set(arrival);
  const solo = new Set(soloIds.filter((id) => eligibleSet.has(id)));
  const highlight = new Set(highlightIds.filter((id) => eligibleSet.has(id)));
  const tune = new Set(tuneIds.filter((id) => eligibleSet.has(id)));
  const singer = new Set(singerIds.filter((id) => eligibleSet.has(id)));
  const front = new Set(frontIds.filter((id) => eligibleSet.has(id)));
  const rank = (id: string): number =>
    solo.has(id) ? SOLO : highlight.has(id) ? HIGHLIGHT : tune.has(id) ? TUNE : singer.has(id) ? SINGER : front.has(id) ? FRONT : AUTO;

  const next = unique(previous).filter((id) => eligibleSet.has(id));
  const newestOfRank = (r: number): number => lastIndexWhere(next, (id) => rank(id) === r);

  // Step 2: the newest of the lowest rank present goes first.
  while (next.length > cap) {
    const lowest = Math.min(...next.map(rank));
    next.splice(newestOfRank(lowest), 1);
  }

  // Steps 3 to 5: each rank evicts only the ranks below it, newest of the lowest first.
  const admit = (r: number): void => {
    for (const id of arrival) {
      if (rank(id) !== r || next.includes(id)) continue;
      if (next.length >= cap) {
        let evict = -1;
        for (let below = AUTO; below < r && evict === -1; below++) evict = newestOfRank(below);
        if (evict === -1) continue; // every slot holds this rank or higher — this one waits
        next.splice(evict, 1);
      }
      next.push(id);
    }
  };
  admit(SOLO);
  admit(HIGHLIGHT);
  admit(TUNE);
  admit(SINGER);
  admit(FRONT);

  for (const id of arrival) {
    if (next.length >= cap) break;
    if (!next.includes(id)) next.push(id);
  }

  return sameOrder(next, previous) ? previous : next;
}


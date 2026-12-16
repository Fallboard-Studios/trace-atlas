// ========================================
// IMPORTS
// ========================================
import { AudioEngine } from '../engine/AudioEngine';
import { lfoEngine } from '../engine/lfoEngine';
import { frontIds } from '../engine/sectionGroups';
import { useAttenuationStyleStore } from '../stores/attenuationStyleStore';
import { useAudioStore } from '../stores/audioStore';
import { useLocaleStore } from '../stores/localeStore';
import { MAX_POLYPHONY } from '../constants';
import type { LoadLimits } from '../utils/audioBudget';
import {
  detectCoarsePointer,
  detectDefaultAudioLoad,
  effectsLoadToLimits,
  loadToSearchParam,
  orderByArrival,
  parseLoadParam,
  reconcileSounding,
  robotLoadToLimits,
  withParam,
} from '../utils/audioBudget';
import { getActiveLocaleId } from '../utils/localeHelpers';
import { isDockMuted, isRobotAudible } from '../utils/robotAudibility';
import { primeRobotLinks } from './robotLfoLinks';

// ========================================
// MODULE STATE (runtime-only — never in Zustand)
// ========================================
// Audio Load Budget (docs/specs/archive/AUDIO_LOAD_BUDGET.md §4.4). Module-singleton start/stop pair, the same
// shape as startRobotLifecycle/stopRobotLifecycle. Nothing here depends on the transport, so a power
// cycle (AudioEngine.killAll) neither tears it down nor clears what it has pushed.

let unsubscribers: Array<() => void> | null = null;
/** id:audioMode:docking of every robot in the active locale — the only thing the locale subscription reacts to. */
let lastSignature = '';
/** Eligible robots in the order they became eligible (drives first-come-first-served). */
let arrivalOrder: readonly string[] = [];
/** The set currently pushed to the engine and the store. */
let sounding: readonly string[] = [];
/** The standing-by robots last pushed to the engine (docs/specs/LIGHT_TIER_STANDING_COST.md H2), joined. */
let pushedStandingBy = '';
/** The live Highlight set last pushed to the engine (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.3), joined. */
let pushedHighlighted = '';
let pushedPolyphony: number | null = null;
/** URL mirror (decision H), one pair per axis: the load the device would default to, and whether a valid
 *  ?load=/?fxLoad= was in the URL at boot. */
let defaultRobotLoad = 1;
let bootHadLoadParam = false;
let defaultEffectsLoad = 1;
let bootHadFxLoadParam = false;
/** The tier-relevant part of the limits last applied to lfoEngine and the effects hold-off, so roster churn and irrelevant dial nudges do nothing. */
let appliedTierKey = '';

// ========================================
// INTERNAL FUNCTIONS
// ========================================

function activeRobots() {
  return useLocaleStore.getState().locales[getActiveLocaleId()]?.robots ?? [];
}

/** The robots of the group in front of the active locale's laid section (docs/specs/HOW_BUSY.md §1.12, A22): the
 *  store's section, the one the lifecycle's tick wrote, never the engine's read. None with no song, or in a gap. */
function activeFrontIds(): readonly string[] {
  const song = useLocaleStore.getState().locales[getActiveLocaleId()]?.song;
  return song ? frontIds(song.section) : [];
}

/**
 * The laid section's singers, as the budget ranks them (THE_SINGER spec §1.16, Task 54): the one that `sings`, the
 * voice of the section's tune, and the other singers the section lays. The store's section is the one the tick laid on
 * the bar the section began, so the bar is not read here: a singer that is not out is not eligible, and the budget
 * ignores an id that is not eligible. None with no song, or in a gap with no singer laid.
 */
function activeSingerRanks(): { tuneIds: readonly string[]; singerIds: readonly string[] } {
  const singers = useLocaleStore.getState().locales[getActiveLocaleId()]?.song?.section.singers ?? [];
  const tuneIds = [...new Set(singers.filter((s) => s.sings === true).map((s) => s.id))];
  const singerIds = [...new Set(singers.map((s) => s.id).filter((id) => !tuneIds.includes(id)))];
  return { tuneIds, singerIds };
}

/**
 * The active locale plus `id:audioMode:docking:inStation` per robot, then the ids of the group in front, the tune's
 * singer and the other singers. `updateRobot` rewrites the locale on every battery tick and swell write (backlog items
 * 21–27), so subscribing to the robots themselves would run this 12×/measure; the signature only changes when a
 * robot's audibility or rank can. `inStation` is one bit of `activity` (`'charging'`, backlog 84: the dock's silence
 * begins there), so the work loop's other legs change nothing. The group in front (HOW_BUSY Task 30b) and the singers
 * (THE_SINGER Task 54) move only on a section's bar line, so the tick that lays a new section reconciles even when no
 * robot's docking changes.
 */
function signature(): string {
  const localeId = getActiveLocaleId();
  const robots = useLocaleStore.getState().locales[localeId]?.robots ?? [];
  const robotsPart = robots.map((r) => `${r.id}:${r.audioMode ?? ''}:${r.docking}:${r.activity === 'charging' ? 1 : 0}`).join(',');
  const { tuneIds, singerIds } = activeSingerRanks();
  return `${localeId}|${robotsPart}|${activeFrontIds().join(',')}|${tuneIds.join(',')}|${singerIds.join(',')}`;
}

function applySet(next: readonly string[]): void {
  sounding = next;
  primeRebuilt(AudioEngine.setSoundingRobots(next));
  useAudioStore.getState().setSoundingRobotIds(next);
}

/**
 * A rebuilt voice starts with no LFO links (its params are new): prime each robot the engine rebuilt, from the store,
 * before any trigger — the rebuildVoice pair, reReserveVoice then primeRobotLinks (docs/specs/LIGHT_TIER_STANDING_COST.md H2).
 */
function primeRebuilt(ids: readonly string[]): void {
  const robots = activeRobots();
  for (const id of ids) {
    const robot = robots.find((r) => r.id === id);
    if (robot) primeRobotLinks(robot);
  }
}

/** The eligible robots outside the sounding set stand by and carry no voice (H2), and so do the muted robots, docked or
 *  muted by the user (docs/specs/DESKTOP_FULL_TIER_STANDING_COST.md G1); pushed only when that list changes. */
function applyStandingBy(next: readonly string[], force: boolean): void {
  const key = next.join(',');
  if (!force && key === pushedStandingBy) return;
  pushedStandingBy = key;
  AudioEngine.setStandingByRobots(next);
}

/** The live Highlight set: the highlighted robots that are sounding (docs/specs/MONITOR_MODE_TRUSTWORTHY.md §1.3).
 *  Pushed only when it changes, and before `applySet`, so a voice the admission rebuilds is built at the right dip. */
function applyHighlighted(next: readonly string[], force: boolean): void {
  const key = next.join(',');
  if (!force && key === pushedHighlighted) return;
  pushedHighlighted = key;
  AudioEngine.setHighlightedRobots(next);
}

/** Recompute the sounding set and the ceiling from the current roster and dial; push only what changed. */
function reconcile(force = false): void {
  const robots = activeRobots();
  const anySolo = robots.some((r) => r.audioMode === 'solo');
  const eligible = robots.filter((r) => isRobotAudible(r.audioMode, anySolo, r.docking, r.activity)).map((r) => r.id);
  const soloIds = robots.filter((r) => r.audioMode === 'solo').map((r) => r.id);
  const highlighted = new Set(robots.filter((r) => r.audioMode === 'highlight').map((r) => r.id));
  // G1: a muted robot triggers nothing, so it stands by at every tier — muted by the user, or by the dock unless it is
  // soloed (Solo beats the dock). A solo-silenced one keeps its voice, since an un-solo would readmit eleven at once.
  // The dock mutes only once the robot is in its station (backlog 84), so a homebound Docked robot keeps its voice.
  const mutedIds = robots
    .filter((r) => r.audioMode === 'mute' || (isDockMuted(r.docking, r.activity) && r.audioMode !== 'solo'))
    .map((r) => r.id);
  const { robotLoad, effectsLoad } = useAudioStore.getState();
  const limits: LoadLimits = { ...robotLoadToLimits(robotLoad), ...effectsLoadToLimits(effectsLoad) };

  arrivalOrder = orderByArrival(arrivalOrder, eligible);
  // The group in front is admitted before the rest (HOW_BUSY §1.12, Q5): a robot of a group behind gives its slot to
  // an arriving robot of the group in front. The section's singers are admitted before it (THE_SINGER §1.16): the
  // tune's singer first, then the other singers.
  const ranks = { soloIds, highlightIds: [...highlighted], frontIds: activeFrontIds(), ...activeSingerRanks() };
  const next = reconcileSounding(sounding, arrivalOrder, ranks, limits.maxAudibleRobots);
  applyHighlighted(next.filter((id) => highlighted.has(id)), force);
  if (force || next !== sounding) applySet(next);
  const soundingNow = new Set(next);
  applyStandingBy([...arrivalOrder.filter((id) => !soundingNow.has(id)), ...mutedIds], force);

  if (limits.maxPolyphony !== pushedPolyphony) {
    pushedPolyphony = limits.maxPolyphony;
    AudioEngine.setPolyphonyCap(limits.maxPolyphony);
  }

  applyTiers(limits, force);
}

/**
 * The Effects Load tiers. The LFO tiers (docs/specs/archive/AUDIO_LOAD_BUDGET.md §1.4): turn drift, filter (LPF/HPF) LFO
 * links and each robot's bus-filter cutoff link on or off — EQ-gain links and every other robot LFO are always allowed,
 * docs/specs/LFO_BANK.md Task 2 removed the robot-LFO cap and Task 4 moved the filter rule itself into the engine;
 * the bus tier is Robot Articulation T14b. The effects tier (docs/specs/LIGHT_TIER_STANDING_COST.md H1): every pedal
 * and colour effect held dark, its Mix kept; and the Reverb tier (the same spec, §1.6 (2)): the Reverb's output unwired.
 * Then publish the held-off state the UI greys out from.
 * Only when a tier limit has actually changed (or on force) — the roster changing, or a dial nudge inside one
 * tier, changes none of it.
 */
function applyTiers(limits: LoadLimits, force = false): void {
  const key = [limits.driftEnabled, limits.filterLfosEnabled, limits.busFilterLfosEnabled, limits.effectsEnabled, limits.reverbEnabled].join('|');
  if (!force && key === appliedTierKey) return;
  appliedTierKey = key;
  lfoEngine.setDriftEnabled(limits.driftEnabled);
  lfoEngine.setFilterLinksEnabled(limits.filterLfosEnabled);
  lfoEngine.setBusFilterLinksEnabled(limits.busFilterLfosEnabled);
  AudioEngine.setEffectsHeldOff(!limits.effectsEnabled);
  AudioEngine.setReverbHeldOff(!limits.reverbEnabled);
  useAudioStore.getState().setDriftHeldOff(!limits.driftEnabled);
  useAudioStore.getState().setFilterLinksHeldOff(!limits.filterLfosEnabled);
  // busFilterLfosEnabled is already false whenever the global filter tier is, so the UI greys the link for the same reason it goes quiet.
  useAudioStore.getState().setBusFilterLinksHeldOff(!limits.busFilterLfosEnabled);
  useAudioStore.getState().setEffectsHeldOff(!limits.effectsEnabled);
  useAudioStore.getState().setReverbHeldOff(!limits.reverbEnabled);
}

/**
 * One axis's mirrored search-param value: omitted when the value equals what a reload would default to
 * anyway AND the param was absent at boot — so Full on a desktop drops it, while Full on a phone (whose
 * auto-default is Light) stays explicit.
 */
function mirroredParamValue(load: number, defaultForAxis: number, hadParamAtBoot: boolean): string | null {
  const isDefault = Math.round(load * 100) === Math.round(defaultForAxis * 100);
  return isDefault && !hadParamAtBoot ? null : loadToSearchParam(load);
}

/**
 * Mirror both sliders into the address bar with history.replaceState (no history entries), so a reload keeps
 * them and a link can carry them. Every other param is preserved. `?load=` (robotLoad) and `?fxLoad=`
 * (effectsLoad) are mirrored independently, each against its own axis's default/boot-param state — the same
 * rule `?load=` already used alone, now applied twice. A no-op outside a browser; a throwing replaceState
 * (sandboxed frame) is ignored.
 */
function mirrorLoadToUrl(robotLoad: number, effectsLoad: number): void {
  if (typeof window === 'undefined') return;
  let search = withParam(window.location.search, 'load', mirroredParamValue(robotLoad, defaultRobotLoad, bootHadLoadParam));
  search = withParam(search, 'fxLoad', mirroredParamValue(effectsLoad, defaultEffectsLoad, bootHadFxLoadParam));
  if (search === window.location.search) return;
  try {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${search}${window.location.hash}`);
  } catch {
    // Not fatal: the dial still works, it just is not mirrored.
  }
}

function onPossibleRosterChange(): void {
  const next = signature();
  if (next === lastSignature) return;
  lastSignature = next;
  reconcile();
}

// ========================================
// PUBLIC API
// ========================================

/**
 * Start budgeting: subscribe to the active locale's robots (through a signature) and to `robotLoad`/`effectsLoad`,
 * and push the sounding set and polyphony ceiling to the engine, writing `soundingRobotIds` only when the
 * set really changes. Idempotent. Started once from main.tsx before first power-on.
 */
export function startAudioBudget(): void {
  if (unsubscribers !== null) return;
  arrivalOrder = [];
  sounding = [];
  pushedPolyphony = null;
  lastSignature = signature();
  if (typeof window !== 'undefined') {
    const defaultLoad = detectDefaultAudioLoad({ coarsePointer: detectCoarsePointer() });
    defaultRobotLoad = defaultLoad;
    defaultEffectsLoad = defaultLoad;
    const params = new URLSearchParams(window.location.search);
    bootHadLoadParam = parseLoadParam(params.get('load')) !== null;
    bootHadFxLoadParam = parseLoadParam(params.get('fxLoad')) !== null;
  }
  reconcile(true); // always establish the engine's set, even when it is empty

  unsubscribers = [
    useLocaleStore.subscribe(onPossibleRosterChange),
    // The active locale id lives in the Attenuation Style store, so a locale switch needs its own listener.
    useAttenuationStyleStore.subscribe(onPossibleRosterChange),
    useAudioStore.subscribe((state, prev) => {
      if (state.robotLoad !== prev.robotLoad || state.effectsLoad !== prev.effectsLoad) {
        reconcile();
        mirrorLoadToUrl(state.robotLoad, state.effectsLoad);
      }
    }),
  ];
}

/**
 * Stop budgeting: unsubscribe everything and release the restrictions (engine set back to "no budget",
 * ceiling back to MAX_POLYPHONY, `soundingRobotIds` cleared), so a stopped system can never leave robots
 * silenced. Idempotent; a no-op when never started.
 */
export function stopAudioBudget(): void {
  if (unsubscribers === null) return;
  unsubscribers.forEach((unsubscribe) => unsubscribe());
  unsubscribers = null;
  arrivalOrder = [];
  sounding = [];
  pushedPolyphony = null;
  appliedTierKey = '';
  lastSignature = '';
  // No Highlight is live without the budget; released first, so a voice rebuilt below comes up undipped. The pushed key
  // may go stale: a restart's reconcile is forced.
  AudioEngine.setHighlightedRobots([]);
  // null also stands nobody by; every robot the budget released is rebuilt, and primed here.
  primeRebuilt(AudioEngine.setSoundingRobots(null));
  AudioEngine.setPolyphonyCap(MAX_POLYPHONY);
  useAudioStore.getState().setSoundingRobotIds([]);
  // Lift every Effects Load tier too: drift back on, every suspended filter link reconnected, the effects and the Reverb relit.
  lfoEngine.setDriftEnabled(true);
  lfoEngine.setFilterLinksEnabled(true);
  lfoEngine.setBusFilterLinksEnabled(true);
  AudioEngine.setEffectsHeldOff(false);
  AudioEngine.setReverbHeldOff(false);
  useAudioStore.getState().setDriftHeldOff(false);
  useAudioStore.getState().setFilterLinksHeldOff(false);
  useAudioStore.getState().setBusFilterLinksHeldOff(false);
  useAudioStore.getState().setEffectsHeldOff(false);
  useAudioStore.getState().setReverbHeldOff(false);
}

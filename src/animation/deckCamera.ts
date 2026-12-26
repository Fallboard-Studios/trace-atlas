// ========================================
// DECK CAMERA (docs/specs/DECK_CAMERA_FOLLOW.md §1.2, §1.4, Phase 46)
// ========================================
// A runtime module in the pattern of timelineMap.ts / refs.ts: module-level state, no React, no
// store state of its own (CLAUDE.md: runtime-only objects like DOM elements stay out of Zustand);
// it only reads robots from the locale store. It holds the touch/release input model: a finger (or
// pointer) on the deck scroller freezes the camera and kills any float in flight; letting go starts
// the cooldown clock; a wheel does both at once. It also holds the pick algorithm (which robot to
// follow) and the one gsap.ticker handler that runs the loop: float to the pick, follow it up to
// DECK_CAMERA_FOLLOW_MS or until it powers down to go home, rest DECK_CAMERA_COOLDOWN_MS, pick again.
// The scroller's dimensions are measured at registration and on resize, never per frame, and with
// nothing to scroll the camera stands down (backlog item 26, candidate 2). Nothing here reads audio
// state or calls AudioEngine (CLAUDE.md "Strict Separation").

// ========================================
// IMPORTS
// ========================================
import gsap from 'gsap';

import {
  DECK_CAMERA_COOLDOWN_MS,
  DECK_CAMERA_FOLLOW_MS,
  DECK_CAMERA_MIN_BATTERY_PCT,
  DECK_CAMERA_PAN_S,
  DECK_CAMERA_TIMELINE_ID,
} from '@/constants/deckCamera';
import { WORLD_BOUNDS } from '@/constants/sceneDepth';
import { useAttenuationStyleStore, selectCurrentAttenuationStyle } from '@/stores/attenuationStyleStore';
import { useLocaleStore } from '@/stores/localeStore';
import { useUIStore } from '@/stores/uiStore';
import { DockingState, type Robot } from '@/types/Robot';
import { setTimeline, killTimeline } from '@/animation/timelineMap';
import { getRef } from '@/utils/refs';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import { getWorldState } from '@/systems/worldState';

// ========================================
// MODULE STATE
// ========================================
let scroller: HTMLElement | null = null;
/** The scroller's `scrollWidth` and `clientWidth`, measured when it is registered and again on each
 *  resize (`measure`), never per frame: read right after GSAP's transform writes they force a
 *  layout, and the ticker used to read them every frame for a scroll range that is 0 on every
 *  desktop window (backlog item 26, candidate 2; docs/PERFORMANCE.md "Desktop full-screen
 *  underruns are raster-bound"). */
let scrollWidth = 0;
let clientWidth = 0;
let resizeObserver: ResizeObserver | null = null;
/** A finger or pointer is down on the scroller: the camera does nothing until it lifts. */
let held = false;
/** When the user last let go (or wheeled), or the last follow ended. `-Infinity` at boot, so the
 *  first pick has no wait. */
let cooldownStartedAt = -Infinity;
/** The robot the camera is tracking each frame; null while floating, resting or held. */
let subjectId: string | null = null;
/** When the float to the subject landed, which is when its follow time begins. */
let followStartedAt = 0;
/** Identifies the float in flight, so a stale tween callback (one cancelled or replaced since)
 *  can tell it is no longer current. Null when no float is in flight. A finished tween stays
 *  registered in timelineMap, so that map cannot answer this. */
let currentFloat: number | null = null;
let floatCount = 0;

/** The robot the camera is floating to or following, for the world view's indicator. Unlike
 *  `subjectId` it is set when the float begins, so the marker appears as the camera heads there. */
let followedId: string | null = null;
const followedListeners = new Set<() => void>();

/** The robot or company whose screen was most recently open. The store clears the live selection
 *  before the hub tile closes (spec assumption 11), so the edit-return overrides keep their own copy. */
let lastSelected: { kind: 'robot' | 'company'; id: string } | null = null;
let unsubscribeUI: (() => void) | null = null;

/** Names the followed robot (or none) and tells subscribers, only if it changed. */
function setFollowed(id: string | null): void {
  if (followedId === id) return;
  followedId = id;
  followedListeners.forEach((listener) => listener());
}

/** Drops whatever the camera was doing on its own: the float in flight and the followed robot. */
function cancelAutomaticMotion(): void {
  currentFloat = null;
  subjectId = null;
  setFollowed(null);
}

/** Reads the scroller's two dimensions once. */
function measure(): void {
  if (!scroller) return;
  scrollWidth = scroller.scrollWidth;
  clientWidth = scroller.clientWidth;
}

/** How far the scroller can scroll: 0 on any viewport at or wider than the stage's 16:9, which is
 *  every desktop window. */
function scrollRange(): number {
  return Math.max(0, scrollWidth - clientWidth);
}

/** A resize: re-measure, and with nothing left to scroll stand down — a float or follow would keep
 *  writing a constant scrollLeft and keep the marker up for nothing. A range that opens needs no
 *  action: the next tick picks. */
function handleResize(): void {
  measure();
  if (scrollRange() === 0) {
    cancelAutomaticMotion();
    killTimeline(DECK_CAMERA_TIMELINE_ID);
  }
}

/** Touch or pointer down: freeze the camera where it is. */
function handleHold(): void {
  held = true;
  cancelAutomaticMotion();
  killTimeline(DECK_CAMERA_TIMELINE_ID);
}

/** Touch or pointer up: the cooldown starts from the release. */
function handleRelease(): void {
  held = false;
  cooldownStartedAt = performance.now();
}

/** A wheel has no "down" phase worth holding for, so it freezes and releases in the same breath
 *  (spec §1.4). */
function handleWheel(): void {
  cancelAutomaticMotion();
  killTimeline(DECK_CAMERA_TIMELINE_ID);
  handleRelease();
}

const LISTENERS: ReadonlyArray<readonly [string, () => void]> = [
  ['pointerdown', handleHold],
  ['touchstart', handleHold],
  ['wheel', handleWheel],
  ['pointerup', handleRelease],
  ['touchend', handleRelease],
  // A cancelled touch (system gesture, notification, rotation) never sends an up event; without
  // these `held` would stay true and freeze the camera until the scroller is re-registered.
  ['pointercancel', handleRelease],
  ['touchcancel', handleRelease],
];

// ========================================
// EXPORTS
// ========================================

/**
 * Remembers (or forgets) the deck's scroll container and attaches/detaches the seven user-input
 * listeners (hold, release, cancel, wheel). There is no `scroll` listener: with touch and release as the only "the user did
 * something" signals, the camera's own `scrollLeft` writes can never be mistaken for one. Changing
 * or dropping the scroller lets go of any hold, since its `pointerup` would never arrive, and
 * drops any float or follow, which belonged to the old scroller. While a scroller is registered a
 * single `gsap.ticker` handler (`tick`) does the per-frame work, and a `ResizeObserver` on the
 * scroller keeps the measured dimensions current (`handleResize`); where there is none (jsdom)
 * the registration measure stands.
 */
export function registerDeckScroller(el: HTMLElement | null): void {
  if (scroller) {
    for (const [type, handler] of LISTENERS) scroller.removeEventListener(type, handler);
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  gsap.ticker.remove(tick);
  unsubscribeUI?.();
  unsubscribeUI = null;
  lastSelected = null;
  scroller = el;
  scrollWidth = 0;
  clientWidth = 0;
  held = false;
  cancelAutomaticMotion();
  killTimeline(DECK_CAMERA_TIMELINE_ID);
  if (scroller) {
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(scroller);
    }
    for (const [type, handler] of LISTENERS) scroller.addEventListener(type, handler);
    gsap.ticker.add(tick);
    unsubscribeUI = useUIStore.subscribe(onUIChange);
  }
}

/** The id of the robot the camera is floating to or following, or null. For `useSyncExternalStore`. */
export function getFollowedRobotId(): string | null {
  return followedId;
}

/** Calls `listener` whenever the followed robot changes; returns the unsubscribe. */
export function subscribeFollowedRobot(listener: () => void): () => void {
  followedListeners.add(listener);
  return () => {
    followedListeners.delete(listener);
  };
}

/**
 * A robot's camera target: its live scene x (spec assumption 5), scaled to the stage's actual
 * pixel width and centred in the viewport, clamped to the scroller's scroll range. `null` when
 * the robot has no ref yet, there is no scroller, or there is nothing to scroll. The scroller's
 * dimensions are the measured ones; nothing is read from the element here.
 */
function targetFor(robotId: string): number | null {
  if (!scroller) return null;
  const max = scrollRange();
  if (max === 0) return null;
  const el = getRef(`robot-${robotId}`);
  if (!el) return null;
  const x = Number(gsap.getProperty(el, 'x'));
  const scale = scrollWidth / WORLD_BOUNDS.width;
  return Math.min(max, Math.max(0, x * scale - clientWidth / 2));
}

/** `targetFor`, exported for tests. */
export const deckCameraTargetFor = targetFor;

/** The active locale's robots, found the way OceanScene finds its locale. */
function currentRobots(): Robot[] {
  const localeId = selectCurrentAttenuationStyle(useAttenuationStyleStore.getState())?.currentLocaleId;
  return (localeId && useLocaleStore.getState().getLocaleById(localeId)?.robots) || [];
}

/** A robot going out of sight (powering down, then leaving) or gone: one the camera does not pick
 *  and lets go of (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 8). A robot still finishing its
 *  job after its dock is none of these. */
function isOutOfSight(robot: Robot): boolean {
  return (
    robot.activity === 'powering-down' ||
    robot.activity === 'leaving' ||
    robot.activity === 'offstage'
  );
}

/** The ids of the current locale's robots that are out and about (`Active` or `Recalled`, and in
 *  view: not powering down, leaving, hidden or emerging), the pool the camera picks from (spec
 *  §1.3; docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 8). Reads the locale the way OceanScene
 *  does. */
export function undockedRobotIds(): string[] {
  return currentRobots()
    .filter(
      (r) =>
        (r.docking === DockingState.Active || r.docking === DockingState.Recalled) &&
        !isOutOfSight(r) &&
        r.activity !== 'emerging',
    )
    .map((r) => r.id);
}

/**
 * Chooses which of `candidateIds` to follow (spec §1.3): the lowest battery among those above
 * `DECK_CAMERA_MIN_BATTERY_PCT`, else the lowest overall; a tie goes to the robot whose target is
 * nearest the scroller's current position, i.e. whose centre is nearest the viewport centre. Ids
 * not in the current locale are skipped. Returns `null` for an empty pool and restarts the
 * cooldown, so the next attempt is a full `DECK_CAMERA_COOLDOWN_MS` away. Starts no motion.
 */
export function pick(candidateIds: string[]): string | null {
  const pool = currentRobots().filter((r) => candidateIds.includes(r.id));
  if (pool.length === 0) {
    cooldownStartedAt = performance.now();
    return null;
  }
  const preferred = pool.filter((r) => r.batteryLevel > DECK_CAMERA_MIN_BATTERY_PCT);
  const ranked = preferred.length > 0 ? preferred : pool;
  const lowest = Math.min(...ranked.map((r) => r.batteryLevel));
  const tied = ranked.filter((r) => r.batteryLevel === lowest);
  const from = scroller?.scrollLeft ?? 0;
  const distance = (id: string) => {
    const target = targetFor(id);
    return target === null ? Infinity : Math.abs(target - from);
  };
  return tied.reduce((best, r) => (distance(r.id) < distance(best.id) ? r : best)).id;
}

/** Builds, registers and plays the `deck-camera` tween toward `robotId` (spec §1.2, assumptions 4,
 *  8, 9). `setTimeline` kills any tween already registered under `DECK_CAMERA_TIMELINE_ID`.
 *
 *  The tween eases a progress value, not the scroll position: each update writes
 *  `start + progress × (live target − start)`, re-reading the robot's position (`targetFor`) as the
 *  follow does. A fixed `scrollTo` landed where the robot *was* when the float began, so a robot
 *  that moved meanwhile — worst when it crossed the camera's path — got a hard jump on the first
 *  follow write (Crawford, 2026-10-12). Chasing the live target lands exactly where the follow's
 *  first write goes, and because the ease flattens to zero slope at the end, the camera arrives at
 *  the robot's own velocity: the float blends into the follow. `x` is the target at pick time, kept
 *  as the fallback when the robot's ref vanishes mid-float. */
function createCameraTween(x: number, robotId: string): void {
  if (!scroller) return;
  const el = scroller;
  const duration = prefersReducedMotion() ? 0 : DECK_CAMERA_PAN_S;
  const float = ++floatCount;
  currentFloat = float;
  setFollowed(robotId);
  const start = el.scrollLeft;
  let lastTarget = x;
  const progress = { p: 0 };
  const write = (): void => {
    lastTarget = targetFor(robotId) ?? lastTarget;
    el.scrollLeft = start + progress.p * (lastTarget - start);
  };
  const tl = gsap.timeline({ paused: true });
  tl.to(progress, {
    p: 1,
    duration,
    onUpdate: write,
    // Landing starts the follow; being killed (touch, wheel, an override) starts a rest. Either
    // is ignored if the float was cancelled or replaced meanwhile.
    onComplete: () => {
      if (currentFloat !== float) return;
      // A zero-duration tween (reduced motion) can complete without an update: land explicitly.
      progress.p = 1;
      write();
      currentFloat = null;
      subjectId = robotId;
      followStartedAt = performance.now();
    },
    onInterrupt: () => {
      if (currentFloat !== float) return;
      currentFloat = null;
      setFollowed(null);
      cooldownStartedAt = performance.now();
    },
    // power1.inOut, not power2 (too sharp at the spec's 0.8s, read as a snap) or sine (too flat
    // in the middle, still read as abrupt — Crawford, manual check): a stronger, longer slow-in
    // and slow-out than sine, short of power2's sharper curve.
    ease: 'power1.inOut',
  });
  setTimeline(DECK_CAMERA_TIMELINE_ID, tl, 'world');
  tl.play();
}

/** Floats the camera to a robot if its target resolves, and follows it once it lands, dropping
 *  whatever it was following. Returns whether the float started. */
export function moveCameraTo(robotId: string): boolean {
  const x = targetFor(robotId);
  if (x === null) return false;
  cancelAutomaticMotion();
  createCameraTween(x, robotId);
  return true;
}

/** Lets go of the followed robot and starts the rest before the next pick. */
function endFollow(now: number): void {
  killTimeline(DECK_CAMERA_TIMELINE_ID);
  subjectId = null;
  setFollowed(null);
  cooldownStartedAt = now;
}

/** While following: tracks the subject's live position, until it powers down to go home
 *  (`'powering-down'`, `'leaving'` or `'offstage'`; a Docked robot still finishing its job stays
 *  followed), leaves the locale or its follow time is up (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13
 *  step 8). */
function followSubject(el: HTMLElement, id: string, now: number): void {
  const robot = currentRobots().find((r) => r.id === id);
  if (!robot || isOutOfSight(robot) || now - followStartedAt >= DECK_CAMERA_FOLLOW_MS) {
    endFollow(now);
    return;
  }
  const target = targetFor(id);
  if (target !== null) el.scrollLeft = target;
}

interface EditReturnState {
  selectedRobotId: string | null;
  selectedCompanyId: string | null;
  activeHubTile: unknown;
}

/** Edit-return (spec §1.4): remembers the robot or company whose screen is open, and when the hub
 *  closes back to the Deck floats there with no cooldown wait. A robot must still be out and about,
 *  else the loop carries on untouched; a company is `pick`ed from its undocked members, or from
 *  every undocked robot when it has none (assumption 13). */
function onUIChange(state: EditReturnState, prev: EditReturnState): void {
  if (state.selectedRobotId && state.selectedRobotId !== prev.selectedRobotId) {
    lastSelected = { kind: 'robot', id: state.selectedRobotId };
  }
  if (state.selectedCompanyId && state.selectedCompanyId !== prev.selectedCompanyId) {
    lastSelected = { kind: 'company', id: state.selectedCompanyId };
  }
  if (prev.activeHubTile === null || state.activeHubTile !== null || lastSelected === null) return;
  const undocked = undockedRobotIds();
  if (lastSelected.kind === 'robot') {
    if (undocked.includes(lastSelected.id)) moveCameraTo(lastSelected.id);
    return;
  }
  const companyId = lastSelected.id;
  const members = currentRobots().filter((r) => r.companyId === companyId && undocked.includes(r.id));
  const winner = pick(members.length > 0 ? members.map((r) => r.id) : undocked);
  if (winner !== null) moveCameraTo(winner);
}

/** The one per-frame handler (spec §1.2): tracks the subject, or once the cooldown has passed
 *  picks the next robot. Does nothing while the user holds the scroller, while a float is in
 *  flight, or while there is nothing to scroll — nor while the world is paused (the tablet off):
 *  gsap's ticker runs on through the pause, and a float built and played here would slip past
 *  timelineMap's paused-on-arrival guard, which pauses only a timeline already playing when it is
 *  registered (docs/tasks/OFF_SCREEN_REVIEW_FOLLOWUPS.md R26, item 1). A follow's time keeps running on
 *  the wall clock, so one that ran out during the pause ends on the first tick after it. */
function tick(): void {
  if (!scroller || held || scrollRange() === 0 || getWorldState() === 'paused') return;
  const now = performance.now();
  if (subjectId !== null) {
    followSubject(scroller, subjectId, now);
    return;
  }
  if (currentFloat !== null || now - cooldownStartedAt < DECK_CAMERA_COOLDOWN_MS) return;
  const id = pick(undockedRobotIds());
  // A winner whose ref has not mounted cannot be floated to: rest rather than retry every frame.
  if (id !== null && !moveCameraTo(id)) cooldownStartedAt = now;
}

// ========================================
// TEST-ONLY
// ========================================

/** The input model's state, for assertions. */
export function __deckCameraStateForTest(): { held: boolean; cooldownStartedAt: number } {
  return { held, cooldownStartedAt };
}

/** Resets the module to its just-imported state: not held, no float or follow, boot cooldown
 *  sentinel. */
export function __resetDeckCameraForTest(): void {
  held = false;
  cooldownStartedAt = -Infinity;
  lastSelected = null;
  followedListeners.clear();
  cancelAutomaticMotion();
}

// ========================================
// workLoop (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6/§1.13/§1.14, roadmap 107; the site cycle from Phase 43)
// ========================================
// The visual side of a robot's working life, on wall-clock time. There are no stations: a robot
// leaves behind cover or past the edge of the world, and comes back out from there.
//
// The cycle: out in view at a site → work (recalled or not) → (docked) go home after the music →
// 'offstage' → (undocking) slide out on the cue → back to a site.
//
// The site cycle, for an Active robot: next() → chooseNextSite → 'transit' (swim to the park, site
// held) → 'working' (buildJobTimeline: lock → run → unlock) → release with a cooldown → next(). No
// ready site → 'waiting' (one finite bob of WAIT_RETRY_SECONDS) → next().
//
// The world's first bar (spec §1.6, Task 23): spawn writes each Active robot 'transit' at a first
// site's park and each Docked one 'offstage' below the world (placeRosterAtStart). A mount with no
// loop hides only the 'offstage' ones, so the still world under the veil already shows the rest; at
// startWorkLoop each is adopted where it stands, and one at its park keeps its job there and works.
//
// Recalled changes nothing the loop does (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13, roadmap 107 Task 24j): every robot,
// whatever its docking, is decided as an Active one, and one that reaches its park works the job. The site choice and
// the spot search are siteAndSpot.ts's (Task 24a): they read only what groundOf hands them (drawing from the run's
// `rand`); this module holds the spot and starts the leg.
//
// Going home (§1.13 step 3, Tasks 24i, 24j): the stage cue tick calls goHome for a Docked robot in view — a working robot
// finishes its job, one moving stands where it is → 'powering-down' (lit, until the later of its bar line as heard and
// its job's end, then its seeded pause; then the body's power handle takes it dark over POWER_DOWN_SECONDS) → 'leaving'
// (one swim straight to findHideSpot's `hidden` in its own row, the others' spots taken, the other way when the cue drew
// it, §1.14, Task 24r; its spot held) → 'offstage'
// (autoAlpha 0 at `hidden`, its spot let go). The pause and the power-down are `home-` steps. Coming back, it slides out
// — 'emerging' (emergeOnBar on the cue tick, Task 18, after the wait the cue drew for it, §1.14, Task 24o; or, Active
// while still 'offstage', the missed cue at once over half a bar, Task 21) → its site.
//
// Background buildings host only with `backHosts` (BACK_HOSTS_ENABLED, J4). A site in the other
// robot layer from the robot's own is offered only when the leg to it has a layer switch point
// clear of every midground silhouette (layerSwitch.ts, spec §1.10); with none it sits out that
// decision.
//
// Layer-aware legs (Task 34, spec §1.10): a leg that ends in the other robot row splits at its
// switch point — two swims, each from rest. In both directions the back-row robot stays opaque and
// a front-row copy (a mover holding an SVG `<use>`, in OceanScene's dissolve div) is what fades, over
// LAYER_DISSOLVE_SECONDS from the switch point, so the haze between the rows blends in. A row switch
// is a write of `layer` and nothing else: the robot's mover keeps its place in the DOM and Robot.tsx
// only moves its `data-scene-slot` (and OceanScene.css its z-index), so there is no re-mount to wait
// for (Phase 53 Task 14, spec §1.5). The write reaches the DOM before the next frame paints (Zustand
// renders through useSyncExternalStore), body or no body, so the caller carries straight on and a
// dissolve started or a copy removed in the same call keeps that frame whole.
// Front → back: at the switch point `layer` is written and the leg goes straight on — the copy fades
// 1 → 0 over the second swim. Back → front: the robot stays in the back row while the copy fades
// 0 → 1; once the swim and the fade are both done `layer` is written and the (now opaque) copy
// removed in the same call, so no frame shows one without the other. Either way `.robot__row` eases
// to the destination row's scale (BACK_LAYER_SCALE or 1) over the second swim. A leg given no switch
// point, with none found, switches where the robot is: only toPark's leg can reach that (no site ready, it
// swims to the nearest park whatever its row). A site in the other row is offered only with its point, and a leave
// stays in its row.
//
// Every decision reads the robot's `docking`, so the visuals converge on the lifecycle however far
// the Transport ran ahead (a hidden tab). The lifecycle tick (robotSystems.ts) reaches this module
// only through onLifecycleChange; React reaches it through onRobotMounted (Robot.tsx), once per real
// mount; the start and stop pairs are startLocaleSystems' and tearDownPausedWorld's (worldTransition.ts). A power-off
// only pauses the loop's clock (pauseWorkLoop / resumeWorkLoop, powerController).
//
// Module state is runtime only, never Zustand: an Actor write would re-render every factory layer
// (spec §1.7). Site ids are actor ids — unique within a world (checked over the 121-seed grid),
// and the state is cleared on every stop, so ids from two worlds never meet.
//
// Every callback calls only work-loop functions or store writes — never AudioEngine (Strict
// Separation) — and drops itself if the loop was stopped or restarted since it was scheduled.

// ========================================
// IMPORTS
// ========================================
import gsap from 'gsap';
import Alea from 'alea';

import { siteCooldown } from './siteChoice';
import { eligibleWorkSites, layerOf, parkOf, rowOfRobot, rowScale, type RobotLayer, type WorkSite } from './workSites';
import { getMidgroundSilhouettes } from './midgroundSilhouettes';
import { getRowCover, nearestExit, type HideSpot, type RowCover } from './cover';
import {
  bandSpot,
  bodyScaleOf,
  chooseSite,
  chooseSlideOut,
  heldSpot,
  nearestPark,
  searchFrom,
  slideRest,
  stopOff,
  switchPointFor,
  type Found,
  type Ground,
  type HeldSpot,
  type LeaveTo,
  type SiteSlot,
} from './siteAndSpot';
import { createSwimTimeline } from '../animation/swimAnimation';
import { getTimeline, killTimeline, setTimeline, timelineMap } from '../animation/timelineMap';
import { getOrbiterWork, getPowerHandle } from '../animation/robotMotionRegistry';
import { buildJobTimeline } from '../animation/jobMoves/buildJobTimeline';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { decorTier } from '../animation/jobMoves/decor/decorTier';
import { GEM_CANVAS_H, gemWidth, getRobotGem } from '../components/robot/gem/polygon';
import { useLocaleStore } from '../stores/localeStore';
import { useAudioStore } from '../stores/audioStore';
import { getRef, type RefElement } from '../utils/refs';
import { prefersReducedMotion } from '../utils/reducedMotion';
import {
  BACK_HOSTS_ENABLED,
  BACK_LAYER_SCALE,
  BOB_PX,
  EXIT_FADE_MIN_STEPS,
  LAYER_DISSOLVE_SECONDS,
  POWER_DOWN_SECONDS,
  POWER_UP_SECONDS,
  SLIDE_OUT_WAIT_SHARE,
  SWIM_SPEED,
  WAIT_RETRY_SECONDS,
} from '../constants';
import type { Box } from '../types/Box';
import { DockingState, type Robot } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';

// ========================================
// TYPES
// ========================================
export interface WorkLoopOptions {
  /** Wall-clock seconds. Default `gsap.ticker.time`. */
  now?: () => number;
  /** A uniform [0, 1) draw for job switches. Default: seeded from the locale id. */
  rand?: () => number;
  /** Whether background buildings host work sites. Default `BACK_HOSTS_ENABLED`. */
  backHosts?: boolean;
}

/** A site's runtime state: who holds it, and when its rest runs out (siteAndSpot.ts). */
export type { SiteSlot };

/** The lifecycle transitions with a visual consequence (spec §1.1). Undocking is a hold only. */
export type LifecycleChange = 'recalled' | 'active' | 'docked';

/** A slide out's spread, the cue's two draws (stageCues.ts, spec §1.14): `wait`, the share of SLIDE_OUT_WAIT_SHARE of
 *  its seconds it holds hidden before it slides, and `reach`, the share of SLIDE_OUT_REACH_MAX of the way toward its
 *  stop-off (with `to`), else its site's park, it comes past `short` (siteAndSpot.slideRest). Each in [0, 1). With
 *  `to`, the stop-off's two fractions (spec §1.16, siteAndSpot.stopOff). The loop draws none of them. */
export interface SlideSpread {
  wait: number;
  reach: number;
  to?: { x: number; y: number };
}

/** No spread: today's slide, the whole of its seconds, to just clear of its cover. */
const NO_SPREAD: SlideSpread = { wait: 0, reach: 0 };

interface LoopRun {
  localeId: string;
  /** Every eligible work site in the world, by actor id. Fixed for the run. */
  sites: Map<string, WorkSite>;
  /** Everything solid between the robot layers (midgroundSilhouettes.ts) — what a layer switch
   *  must stay clear of. Fixed for the run. */
  midground: Box[];
  siteState: Map<string, SiteSlot>;
  /** The loop's clock: `baseNow` minus every paused span (pauseWorkLoop / resumeWorkLoop), frozen while paused. */
  now: () => number;
  /** Wall-clock seconds as given (`WorkLoopOptions.now`, default `gsap.ticker.time`); only `now` above reads it. */
  baseNow: () => number;
  rand: () => number;
  /** What is solid in front of each robot row (cover.ts): where a leaving robot hides. Read once at start. */
  cover: Record<RobotLayer, RowCover>;
  /** The spot each robot going behind cover or coming out uses, by robot id: a robot swimming off holds it from its
   *  swim's start until 'offstage' (spec §1.13 step 3), one sliding out from the slide's start to its end (spec §1.6).
   *  Each records the row its spot is in. A cover spot carries its box at `hidden` in scene units and is held: the box
   *  is what the search takes for the other robots in the same row (spec §7.1 A13). The edge carries none: never held. */
  spots: Map<string, HeldSpot>;
  /** The site each robot that came out with none ready is headed for, by robot id (spec §1.6 step 1, §7.2 Q4): the
   *  nearest site, ready or not, held by nobody for it. Kept from the slide out until it sets off for that site's park. */
  headedFor: Map<string, WorkSite>;
  /** The stop-off each robot that slid out with the cue's `to` swims through before its first job, by robot id (spec
   *  §1.16, stopOff): set or cleared by every slide out, taken as the swim to it starts (setOff, whose arrival carries
   *  the site on), and dropped by standStill and adopt. */
  stopOffs: Map<string, Vec2>;
  /** Each robot going home (goHome, spec §1.13 step 3), by robot id: kept from the call until 'offstage'. An adopt drops
   *  it, and the adopt of a Docked robot that was going home starts it afresh (homeNow). One finishing its job is still
   *  'working', so this, not the activity, says it is going home. */
  homeward: Map<string, Homeward>;
}

/** A robot going home: when, on the loop's clock, its hold's bar line is heard, and its own pause after that; whether
 *  its power-down has begun (`dark`), which a call back reads: before it, the robot is still lit (spec §1.13 step 6);
 *  whether its swim off searches the other way (`otherWay`, the cue's draw, spec §1.14 step 4); and its band spot draw
 *  (`to`, the cue's, spec §1.17), which an edge leave swims by; none for adopt's going home at once. */
interface Homeward {
  at: number;
  pause: number;
  dark: boolean;
  otherWay: boolean;
  to?: LeaveTo;
}

// ========================================
// CONSTANTS
// ========================================
/** The timeline keys this loop owns. `slide-` covers each robot's slide out from behind cover; `dissolve-` a
 *  layer switch's copy fade; `home-` a robot going home's pause and then its power-down; `wake-` the wait before a
 *  coming-back robot's power-up (not `power-`: that is the body's own tween, usePowerMotion). */
const LOOP_KEY_PREFIXES = ['work-', 'swim-', 'bob-wait-', 'slide-', 'home-', 'wake-', 'dissolve-'] as const;

/** A robot's own legs other than its job and its dissolve, by key prefix. */
const LEG_KEY_PREFIXES = ['swim-', 'bob-wait-', 'slide-', 'home-', 'wake-'] as const;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** How far the body may sit from the store's position and still count as there. GSAP keeps
 *  transforms to about four decimals, so a body at rest reads a hair off a fractional position. */
const SETTLE_EPSILON = 0.01;

// ========================================
// STATE
// ========================================
let run: LoopRun | null = null;
/** Power is a pause (docs/specs/OFF_SCREEN.md assumption 4): the base clock reading at which the current pause began
 *  (null while running), and the seconds every finished pause took, which the loop's clock subtracts — so a `readyAt`
 *  stamped before a pause means the same thing after it. Both reset with the run. */
let pauseAtBase: number | null = null;
let pausedSeconds = 0;

/** Each dissolve copy's per-frame follower, by robot id (startFollowing). Runtime only. */
const followers = new Map<string, () => void>();

// ========================================
// HELPERS
// ========================================
function robotOf(loop: LoopRun, robotId: string): Robot | undefined {
  return useLocaleStore.getState().getRobotById(loop.localeId, robotId);
}

function robotsOf(localeId: string): Robot[] {
  return useLocaleStore.getState().getLocaleById(localeId)?.robots ?? [];
}

function write(loop: LoopRun, robotId: string, updates: Partial<Robot>): void {
  useLocaleStore.getState().updateRobot(loop.localeId, robotId, updates);
}

const bodyOf = (robotId: string) => getRef(`robot-${robotId}`);

/** An instant set on a body. `immediateRender` makes it land now even while the global timeline
 *  is paused, which a plain gsap.set does not. */
function place(el: RefElement, vars: gsap.TweenVars): void {
  gsap.set(el, { ...vars, immediateRender: true });
}

/** Hidden where the store has it (spec §1.6): `autoAlpha` 0 at its position, nothing written. An 'offstage' robot is
 *  already behind cover or past the edge, so this shows nothing going. */
function hideWhereItIs(robot: Robot): void {
  const el = bodyOf(robot.id);
  if (el) place(el, { x: robot.position.x, y: robot.position.y, autoAlpha: 0 });
}

/** A callback that runs only if `loop` is still the live run. */
function live<A extends unknown[]>(loop: LoopRun, fn: (...args: A) => void): (...args: A) => void {
  return (...args) => {
    if (run === loop) fn(...args);
  };
}

const actorsOf = (localeId: string) => useLocaleStore.getState().getLocaleById(localeId)?.actors ?? [];

/** What a choice reads (siteAndSpot.ts): the run's sites, cover, spots and clock, with the roster as it stands now. */
function groundOf(loop: LoopRun): Ground {
  return {
    sites: loop.sites,
    siteState: loop.siteState,
    midground: loop.midground,
    cover: loop.cover,
    spots: loop.spots,
    now: loop.now,
    rand: loop.rand,
    robots: robotsOf(loop.localeId),
  };
}

/** A timeline with no target that lasts `duration` — for a robot with no mounted body. */
function timed(duration: number, onComplete: () => void): gsap.core.Timeline {
  return gsap.timeline({ paused: true, onComplete }).to({}, { duration });
}

/** Run a job timeline to its end without its callback, so the orbiters dock and the bob rests. */
function finishJobSilently(robotId: string): void {
  const job = getTimeline(`work-${robotId}`);
  if (!job) return;
  job.progress(1, true);
  getOrbiterWork(robotId)?.unlock();
  killTimeline(`work-${robotId}`);
}

// ----------------------------------------
// The back row's scale and the dissolve copy (spec §1.10)
// ----------------------------------------
/** Robot.tsx's `.robot__row` — what carries the row scale. */
const rowGroupOf = (robotId: string) => bodyOf(robotId)?.querySelector<SVGGElement>('.robot__row') ?? null;

/** The gem canvas centre, in `.robot__row`'s parent space — the point `g.gem` scales about too,
 *  so body and row scale compose the way sceneToOrbiterLocal assumes. */
function rowOrigin(robot: Robot): string {
  const gem = getRobotGem(robot.gemSeed);
  return `${gemWidth(gem) / 2} ${GEM_CANVAS_H / 2}`;
}

/** The row at `scale` now (an adoption, or a body that mounted mid-ease). */
function placeRow(robot: Robot, scale: number): void {
  const row = rowGroupOf(robot.id);
  if (row) place(row, { scale, svgOrigin: rowOrigin(robot) });
}

/** Ease the row to `scale` over the whole of `tl` (a swim), if it isn't there already. */
function easeRowWith(tl: gsap.core.Timeline, robot: Robot, scale: number): void {
  const row = rowGroupOf(robot.id);
  if (!row) return;
  const from = Number(gsap.getProperty(row, 'scaleX'));
  if (from === scale) return;
  const svgOrigin = rowOrigin(robot);
  tl.fromTo(row, { scale: from, svgOrigin }, { scale, svgOrigin, duration: tl.duration(), ease: 'sine.inOut', immediateRender: false }, 0);
}

const dissolveLayer = () => getRef('robot-dissolve-layer');

/** Take the robot's dissolve copy away (if any), and stop it following the robot. */
function removeCopy(robotId: string): void {
  stopFollowing(robotId);
  dissolveLayer()?.querySelectorAll(`.mover--dissolve[data-dissolve-copy="${robotId}"]`).forEach((copy) => copy.remove());
}

/**
 * A dissolve copy (spec §1.5): a mover (OceanScene.css) holding an svg the size of the robot's gem
 * canvas, whose `<use>` draws the robot's group; `overflow: visible` lets the halo and orbiters
 * outside the canvas show, as they do on the robot. The robot's x/y/rotation are its own mover's, not
 * the group's, so the `<use>` draws the robot at the canvas origin and the copy's wrapper has to be
 * carried to where the robot is: see followBody.
 */
function createCopy(robot: Robot): HTMLDivElement {
  const gem = getRobotGem(robot.gemSeed);
  const width = gemWidth(gem);
  const copy = document.createElement('div');
  copy.className = 'mover mover--dissolve';
  copy.setAttribute('data-dissolve-copy', robot.id);
  const svg = copy.appendChild(document.createElementNS(SVG_NS, 'svg'));
  svg.setAttribute('class', 'mover__svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(GEM_CANVAS_H));
  svg.setAttribute('viewBox', `0 0 ${width} ${GEM_CANVAS_H}`);
  svg.setAttribute('overflow', 'visible');
  const use = svg.appendChild(document.createElementNS(SVG_NS, 'use'));
  use.setAttribute('href', `#world-robot-${robot.id}`);
  return copy;
}

/**
 * Put `copy` where `body` is now, and keep it there every frame for as long as the copy exists
 * (spec §1.5, assumption 13). Both are canvas-sized movers turning
 * about their centre, so equal x, y and rotation lay one exactly over the other. Three quick setters,
 * so a frame costs three writes and no tween.
 *
 * The frame is a `gsap.ticker` listener, not a callback of the fade: the copy outlives its fade (a
 * back → front copy stays opaque until the swim arrives, many seconds on), and a finished timeline
 * updates nothing, which left the copy frozen while the robot swam on. A ticker listener also runs
 * after every timeline has updated, so it never reads a body one frame stale. It is removed with the
 * copy (removeCopy, the stop, the fade's own end) — one per robot, kept in `followers`.
 */
function startFollowing(robotId: string, copy: HTMLElement, body: RefElement): void {
  stopFollowing(robotId);
  place(copy, { transformOrigin: '50% 50%' });
  const setX = gsap.quickSetter(copy, 'x', 'px');
  const setY = gsap.quickSetter(copy, 'y', 'px');
  const setRotation = gsap.quickSetter(copy, 'rotation', 'deg');
  const follow = () => {
    setX(Number(gsap.getProperty(body, 'x')));
    setY(Number(gsap.getProperty(body, 'y')));
    setRotation(Number(gsap.getProperty(body, 'rotation')));
  };
  follow();
  followers.set(robotId, follow);
  gsap.ticker.add(follow);
}

/** Stop the robot's copy following it. */
function stopFollowing(robotId: string): void {
  const follow = followers.get(robotId);
  if (!follow) return;
  gsap.ticker.remove(follow);
  followers.delete(robotId);
}

/** A dissolve, ended: its fade killed and its copy gone. */
function endDissolve(robotId: string): void {
  killTimeline(`dissolve-${robotId}`);
  removeCopy(robotId);
}

/**
 * The layer switch's dissolve, keyed `dissolve-${robotId}`: a front-row copy (a mover, see
 * createCopy) of the robot's group fades `'out'` (1 → 0, then goes — front → back) or `'in'`
 * (0 → 1, and stays until the swim arrives and intoFrontRow's layer write removes it — back → front) over
 * LAYER_DISSOLVE_SECONDS. With no body or no copy layer there is nothing to see: `onDone` at once.
 */
function dissolve(loop: LoopRun, robot: Robot, kind: 'out' | 'in', onDone: () => void): void {
  const layer = dissolveLayer();
  const body = bodyOf(robot.id);
  endDissolve(robot.id);
  if (!body || !layer) {
    onDone();
    return;
  }
  const copy = layer.appendChild(createCopy(robot));
  startFollowing(robot.id, copy, body);
  const out = kind === 'out';
  const tl = gsap.timeline({
    paused: true,
    // Its own copy only — a newer dissolve for the robot killed this fade (endDissolve) before it could end.
    onComplete: live(loop, () => {
      if (out) {
        stopFollowing(robot.id);
        copy.remove();
      }
      onDone();
    }),
  });
  tl.fromTo(copy, { opacity: out ? 1 : 0 }, { opacity: out ? 0 : 1, duration: LAYER_DISSOLVE_SECONDS, ease: 'none' }, 0);
  setTimeline(`dissolve-${robot.id}`, tl, 'world');
  tl.play();
}

/** Every leg the robot has in flight, gone (its job finished silently first) and its dissolve ended. */
function killLegs(robotId: string): void {
  finishJobSilently(robotId);
  for (const prefix of LEG_KEY_PREFIXES) killTimeline(`${prefix}${robotId}`);
  endDissolve(robotId);
}

/**
 * Where the body really is. The store's position is the last leg's destination, so a leg cut off
 * mid-swim (or mid-bob) leaves the body ahead of it; the next leg must start from the body.
 */
function settle(loop: LoopRun, robot: Robot): Robot {
  const el = bodyOf(robot.id);
  if (!el) return robot;
  const position = { x: Number(gsap.getProperty(el, 'x')), y: Number(gsap.getProperty(el, 'y')) };
  if (Math.hypot(position.x - robot.position.x, position.y - robot.position.y) < SETTLE_EPSILON) return robot;
  write(loop, robot.id, { position });
  return robotOf(loop, robot.id) ?? robot;
}

/** Give up any site the robot holds with no cooldown — it never worked there (J1 readiness sim). */
function abandonSites(loop: LoopRun, robotId: string): void {
  for (const [siteId, slot] of loop.siteState) {
    if (slot.heldBy === robotId) loop.siteState.set(siteId, { heldBy: undefined, readyAt: loop.now() });
  }
  if (robotOf(loop, robotId)?.siteId !== undefined) write(loop, robotId, { siteId: undefined });
}

// ========================================
// LEGS — SITES
// ========================================
/** Swim to `destination` (a robot position), the row easing to `scale` on the way; write the
 *  position on arrival, then `onArrive`. */
function swimTo(loop: LoopRun, robot: Robot, destination: Vec2, scale: number, onArrive: () => void): void {
  const arrive = live(loop, () => {
    write(loop, robot.id, { position: destination });
    onArrive();
  });
  const swim = createSwimTimeline(robot, destination, arrive);
  if (swim) {
    easeRowWith(swim, robot, scale);
    return;
  }
  // No body to swim (createSwimTimeline returned null and did nothing): the same travel time,
  // keyed like a swim, so stop can kill it.
  const distance = Math.hypot(destination.x - robot.position.x, destination.y - robot.position.y);
  const tl = timed(distance / SWIM_SPEED, arrive);
  setTimeline(`swim-${robot.id}`, tl, 'world');
  tl.play();
}

/**
 * A leg to `destination` (a robot position) in robot row `layer`, then `onArrive`. In the robot's
 * own row, one swim. Into the other, it splits at the switch point (`point`, else the robot's
 * answer from findLayerSwitchPoint, else where it is): see the header for the two directions.
 */
function legTo(
  loop: LoopRun,
  robot: Robot,
  destination: Vec2,
  layer: RobotLayer,
  onArrive: () => void,
  point?: Vec2,
): void {
  const from = rowOfRobot(robot);
  if (from === layer) {
    swimTo(loop, robot, destination, rowScale(layer), onArrive);
    return;
  }
  const at = point ?? switchPointFor(robot, destination, loop.midground) ?? { ...robot.position };
  swimTo(loop, robot, at, rowScale(from), () => {
    const here = robotOf(loop, robot.id);
    if (!here) return;
    if (layer === 'background') intoBackRow(loop, here, destination, onArrive);
    else intoFrontRow(loop, here, destination, onArrive);
  });
}

/** Front → back, at the switch point: write the back row, then swim on easing to the back row's
 *  scale while the front copy fades out over it. */
function intoBackRow(loop: LoopRun, robot: Robot, destination: Vec2, onArrive: () => void): void {
  write(loop, robot.id, { layer: 'background' }); // the row switch: see the header
  const here = robotOf(loop, robot.id);
  if (!here) return;
  dissolve(loop, here, 'out', () => {});
  swimTo(loop, here, destination, BACK_LAYER_SCALE, onArrive);
}

/** Back → front, at the switch point: swim on in the back row easing to 1 while the front copy
 *  fades in over it; when both are done, write the front row and let the copy go, in one call. */
function intoFrontRow(loop: LoopRun, robot: Robot, destination: Vec2, onArrive: () => void): void {
  let waiting = 2;
  const settled = () => {
    if (--waiting > 0) return;
    const here = robotOf(loop, robot.id);
    if (!here) {
      removeCopy(robot.id); // gone from the roster: nobody left to follow
      return;
    }
    write(loop, robot.id, { layer: 'foreground' }); // the row switch and the copy's removal, one call
    removeCopy(robot.id);
    onArrive();
  };
  dissolve(loop, robot, 'in', settled);
  swimTo(loop, robot, destination, 1, settled);
}

function transit(loop: LoopRun, robot: Robot, site: WorkSite, job: Robot['job'], point?: Vec2): void {
  loop.siteState.set(site.id, { heldBy: robot.id, readyAt: 0 }); // readyAt is set on release
  write(loop, robot.id, { activity: 'transit', siteId: site.id, job });
  const park = parkOf(robot, site);
  legTo(loop, robot, park, layerOf(site), () => work(loop, robot.id, site), point);
}

/** At the site's park: the job, whatever the robot's docking (spec §1.13: a robot finishes the job it reaches; one going
 *  home stands still before it gets here). */
function work(loop: LoopRun, robotId: string, site: WorkSite): void {
  const robot = robotOf(loop, robotId);
  if (!robot) return;
  write(loop, robotId, { activity: 'working' });
  const { bpm, robotLoad } = useAudioStore.getState();
  const done = live(loop, () => {
    getOrbiterWork(robotId)?.unlock();
    release(loop, robotId, site.id);
    next(robotId);
  });

  const robotEl = bodyOf(robotId);
  if (!robotEl) {
    const tl = timed(jobDuration(bpm), done);
    setTimeline(`work-${robotId}`, tl, 'world');
    tl.play();
    return;
  }
  buildJobTimeline({
    robot,
    robotEl,
    site,
    job: robot.job!,
    orbiters: getOrbiterWork(robotId)?.lock() ?? [],
    bpm,
    decorTier: decorTier(robotLoad),
    bodyScale: bodyScaleOf(robot),
    layerScale: rowScale(rowOfRobot(robot)),
    reducedMotion: prefersReducedMotion(),
    onComplete: done,
  }).play();
}

/** Leave a site: it rests for siteCooldown(eligible site count) before anyone takes it again. */
function release(loop: LoopRun, robotId: string, siteId: string): void {
  loop.siteState.set(siteId, { heldBy: undefined, readyAt: loop.now() + siteCooldown(loop.sites.size) });
  write(loop, robotId, { siteId: undefined });
}

/** One finite bob in place lasting `seconds` (a pause under reduced motion), then ask again: no ready site, whatever
 *  the robot's docking (a Recalled robot is decided as an Active one, spec §1.13). */
function wait(loop: LoopRun, robot: Robot, seconds = WAIT_RETRY_SECONDS): void {
  write(loop, robot.id, { activity: 'waiting', siteId: undefined });
  const again = live(loop, () => next(robot.id));
  const el = bodyOf(robot.id);
  const tl = el && !prefersReducedMotion()
    ? gsap.timeline({ paused: true, onComplete: again }).to(el, {
      y: robot.position.y - BOB_PX,
      duration: seconds / 2,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: 1,
    })
    : timed(seconds, again);
  setTimeline(`bob-wait-${robot.id}`, tl, 'world');
  tl.play();
}

// ========================================
// LEGS — COVER
// ========================================
/** Keep `found` as the robot's spot in row `row` (heldSpot): a cover one is held (its box at `hidden` taken by the
 *  others' searches; spec §7.1 A13), the edge kept but never held. */
function hold(loop: LoopRun, robotId: string, found: Found, row: RobotLayer): void {
  loop.spots.set(robotId, heldSpot(found, row));
}

/** Whether the robot's slide out is under way: part-way through. A finished slide stays registered under its key until
 *  the next one replaces it, so being set is not enough. A paused one (power off) is still running. */
function slideRunning(robotId: string): boolean {
  const slide = getTimeline(`slide-${robotId}`);
  return slide !== undefined && slide.progress() < 1;
}

/**
 * The slide out (spec §1.6), keyed `slide-${robotId}` in the `'world'` scope. Its first site and its spot are
 * chooseSlideOut's (siteAndSpot.ts, shared with the loop sim; roadmap 107 Task 26): a ready site chosen from where it
 * hid (it comes out in the site's row, so no switch point is asked), and the spot from that site's park, in that row,
 * with the others' spots taken. Here the site is held (§7.1 A15) and its job written, as transit does, and the spot is
 * held until the slide ends. The row is written and set, then the body is placed at `hidden` and
 * shown (§7.1 A8: only where it is covered), 'emerging', and slides `hidden` → `rest` over `seconds` on sine.out (it
 * comes to rest in view). With no body, the same time on a stand-in. Its end is endSlideOut. No ready site (§7.2 Q4):
 * the same toward the nearest site's park, ready or not, with nothing held and no job written; the robot is headed for
 * that site (`headedFor`). A world with no site at all: nothing.
 *
 * Its turn (§1.14 step 2): the timeline first holds the body at `hidden` for `spread.wait × SLIDE_OUT_WAIT_SHARE ×
 * seconds` (a share of the bar, so a fast bar keeps a slide), then slides over what is left, so it still ends at
 * `seconds`. Its length (§1.14 step 3): `rest` is slideRest's, `spread.reach` of the way it may come from `short`
 * toward the site's park, no faster than a swim over that run. With the cue's `spread.to` (§1.16) the line runs toward
 * the stop-off instead (stopOff over the run's sites), kept for setOff, which swims through it first.
 *
 * Powered down coming back (§1.13 step 5): the body is set to the floor before it is shown, and powers up over the
 * slide's last `powerUp` seconds (POWER_UP_SECONDS, or the whole of the run after the wait if that is shorter), so it is
 * lit as its entrance is heard.
 */
function slideOut(loop: LoopRun, robot: Robot, seconds: number, spread: SlideSpread, powerUp?: number): void {
  const waitFor = spread.wait * SLIDE_OUT_WAIT_SHARE * seconds;
  const runFor = seconds - waitFor;
  const choice = chooseSlideOut(groundOf(loop), robot);
  if (!choice) return;
  const { site, job, found } = choice;
  const row = layerOf(site);
  const { hidden } = found.spot;
  const via = spread.to ? stopOff(robot, site, loop.sites.values(), spread.to) : undefined;
  const rest = slideRest(found.spot, via ?? parkOf(robot, site), spread.reach, runFor);
  if (via) loop.stopOffs.set(robot.id, via);
  else loop.stopOffs.delete(robot.id);
  if (job) loop.siteState.set(site.id, { heldBy: robot.id, readyAt: 0 }); // readyAt is set on release
  else loop.headedFor.set(robot.id, site);
  hold(loop, robot.id, found, row);
  const given = job ? { siteId: site.id, job } : {};
  write(loop, robot.id, { activity: 'emerging', ...given, layer: row, position: hidden });
  placeRow(robot, rowScale(row));
  const done = live(loop, () => endSlideOut(loop, robot.id, site, rest));
  const el = bodyOf(robot.id);
  getPowerHandle(robot.id)?.set(0);
  if (el) place(el, { x: hidden.x, y: hidden.y, autoAlpha: 1 });
  wake(loop, robot.id, seconds, powerUp ?? Math.min(runFor, POWER_UP_SECONDS));
  const tl = el
    ? gsap.timeline({ paused: true, onComplete: done }).fromTo(
      el,
      { x: hidden.x, y: hidden.y },
      { x: rest.x, y: rest.y, duration: runFor, ease: 'sine.out' },
      waitFor,
    )
    : timed(seconds, done);
  setTimeline(`slide-${robot.id}`, tl, 'world');
  tl.play();
}

/** The slide out's end: at `rest` (slideRest's), the spot let go. Active by then, it sets off (setOff); still
 *  Undocking, it waits there, 'emerging', and the 'active' seam sends it (sendOut). */
function endSlideOut(loop: LoopRun, robotId: string, site: WorkSite, rest: Vec2): void {
  loop.spots.delete(robotId);
  write(loop, robotId, { position: rest });
  const robot = robotOf(loop, robotId);
  if (robot?.docking === DockingState.Active) setOff(loop, robot, site);
}

/** Off from a slide out to `site`. With a stop-off (spec §1.16 step 4): first a swim to it, 'transit', in the site's
 *  row, whatever it holds kept, then off again from there. Then: headed for it with nothing held (`headedFor`), a swim
 *  to its park in its row, 'transit' with no site, and the decision there (a site come ready, else a wait: §1.6 step
 *  1); else to its held site (transit's leg). */
function setOff(loop: LoopRun, robot: Robot, site: WorkSite): void {
  const via = loop.stopOffs.get(robot.id);
  if (via) {
    loop.stopOffs.delete(robot.id);
    write(loop, robot.id, { activity: 'transit' });
    legTo(loop, robot, via, layerOf(site), () => {
      const here = robotOf(loop, robot.id);
      if (here) setOff(loop, here, site);
    });
    return;
  }
  if (loop.headedFor.delete(robot.id)) toPark(loop, robot, site);
  else transit(loop, robot, site, robot.job);
}

/** Headed for `site` with nothing held: 'transit' with no site, a swim to its park in its row, and the decision there. */
function toPark(loop: LoopRun, robot: Robot, site: WorkSite): void {
  write(loop, robot.id, { activity: 'transit' });
  const park = parkOf(robot, site);
  legTo(loop, robot, park, layerOf(site), () => next(robot.id));
}

/** The missed cue (spec §1.6, §7.1 A14): Active and still 'offstage' (a re-mount mid-bar, or an Undocking bar shorter
 *  than the slide could use). It slides out at once over half a bar — EXIT_FADE_MIN_STEPS sixteenths at the live tempo
 *  — then, Active at the slide's end, goes to work. Heard as it comes out: the engine's, not the loop's. It powers up
 *  over the whole half bar (spec §1.13 step 5). A world with no site at all (a test fixture: jobCoverage.ts gives every
 *  real world sites) leaves it hidden, as slideOut does. */
function missedCue(loop: LoopRun, robot: Robot): void {
  const seconds = halfBar();
  slideOut(loop, robot, seconds, NO_SPREAD, seconds);
}

/** Half a bar at the live tempo: EXIT_FADE_MIN_STEPS sixteenths, the missed cue's length (spec §1.6, §1.13 step 6). */
function halfBar(): number {
  return (EXIT_FADE_MIN_STEPS * 60) / useAudioStore.getState().bpm / 4;
}

/**
 * The power-up of a robot coming back (spec §1.13 steps 5 and 6): the body's power handle (usePowerMotion) tweens it lit
 * over `over` seconds, ending `until` seconds from now (its entrance as heard). When that starts later than now, a
 * target-less wait keyed `wake-${robotId}` in the `'world'` scope comes first, killed with the robot's other legs. With
 * no world body there is no handle and nothing to see.
 */
function wake(loop: LoopRun, robotId: string, until: number, over: number): void {
  const start = Math.max(0, until - over);
  const up = () => getPowerHandle(robotId)?.up(until - start);
  if (start === 0) {
    up();
    return;
  }
  const tl = timed(start, live(loop, up));
  setTimeline(`wake-${robotId}`, tl, 'world');
  tl.play();
}

/** 'active' for an 'emerging' robot. Mid-slide out: nothing, the slide's end sends it. Waiting at its rest after one,
 *  headed for a site or holding its first: off now (setOff). Holding where adopt left it, with nothing held (Task 23a,
 *  spec §1.6 Adopt): it decides from where it is, as the slide out does — a ready site (transit), else a swim to the
 *  nearest site's park (toPark), else (a world with no site) a wait. */
function sendOut(loop: LoopRun, robot: Robot): void {
  if (slideRunning(robot.id)) return;
  const here = settle(loop, robot);
  const headed = loop.headedFor.get(robot.id);
  if (headed) {
    setOff(loop, here, headed);
    return;
  }
  const held = robot.siteId ? loop.sites.get(robot.siteId) : undefined;
  if (held && loop.siteState.get(held.id)?.heldBy === robot.id) {
    setOff(loop, here, held);
    return;
  }
  const choice = chooseSite(groundOf(loop), here);
  if (choice) {
    transit(loop, here, choice.site, choice.job, choice.point);
    return;
  }
  const closest = nearestPark(loop.sites.values(), here);
  if (closest) toPark(loop, here, closest);
  else wait(loop, here);
}

// ========================================
// LEGS — GOING HOME (spec §1.13 step 3)
// ========================================
/** One step of going home, keyed `home-${robotId}` in the `'world'` scope: a target-less wait of `seconds`, then `then`.
 *  The same with a body or without: the pause moves nothing, and the power-down is the body's own tween. */
function homeStep(loop: LoopRun, robotId: string, seconds: number, then: () => void): void {
  const tl = timed(seconds, live(loop, then));
  setTimeline(`home-${robotId}`, tl, 'world');
  tl.play();
}

/** Stopped where it is, for going home: its swim, bob or slide dropped (it stands where its body is, written there), any
 *  site it holds or is headed for given up with no cooldown (it never worked there). */
function standStill(loop: LoopRun, robot: Robot): void {
  killLegs(robot.id);
  abandonSites(loop, robot.id);
  loop.headedFor.delete(robot.id);
  loop.stopOffs.delete(robot.id);
  settle(loop, robot);
}

/** The pause: 'powering-down', lit, until the later of its bar line as heard and now (its job's end, or the call), then
 *  its own pause more; then the power-down, at once when there is nothing to wait. */
function pauseHome(loop: LoopRun, robotId: string, home: Homeward): void {
  write(loop, robotId, { activity: 'powering-down' });
  const seconds = Math.max(0, home.at - loop.now()) + home.pause;
  if (seconds > 0) homeStep(loop, robotId, seconds, () => powerDown(loop, robotId));
  else powerDown(loop, robotId);
}

/** The power-down: the body's power handle (usePowerMotion) tweens it to the battery dim's floor over POWER_DOWN_SECONDS,
 *  and the loop waits as long. With no world body there is no handle: the wait alone. Then the swim off. */
function powerDown(loop: LoopRun, robotId: string): void {
  const home = loop.homeward.get(robotId);
  if (home) home.dark = true;
  getPowerHandle(robotId)?.down(POWER_DOWN_SECONDS);
  homeStep(loop, robotId, POWER_DOWN_SECONDS, () => swimOff(loop, robotId));
}

/** The swim off: findHideSpot in its own row from where its body is, the others' spots taken, the other way if its
 *  going home says so; the spot held; 'leaving', and one swim straight to `hidden`, no stop at `short` and no row
 *  switch. The edge with the cue's band spot draw (spec §1.17 step 4): a swim to its band spot, then on to the
 *  nearest of the left, right and top edges from there, with no stop between. Its end is endHome. */
function swimOff(loop: LoopRun, robotId: string): void {
  killTimeline(`home-${robotId}`);
  const current = robotOf(loop, robotId);
  if (!current) return;
  const robot = settle(loop, current);
  const row = rowOfRobot(robot);
  const home = loop.homeward.get(robotId);
  const found = searchFrom(groundOf(loop), robot, home?.otherWay ?? false);
  hold(loop, robotId, found, row);
  write(loop, robotId, { activity: 'leaving' });
  if (found.spot.kind === 'edge' && home?.to) {
    const band = bandSpot(robot, row, loop.sites.values(), home.to);
    swimTo(loop, robot, band, rowScale(row), () => {
      const there = robotOf(loop, robotId);
      if (!there) return;
      const out = nearestExit(found.box, band);
      swimTo(loop, there, out, rowScale(row), () => endHome(loop, robotId, out));
    });
    return;
  }
  const { hidden } = found.spot;
  swimTo(loop, robot, hidden, rowScale(row), () => endHome(loop, robotId, hidden));
}

/** Home: `autoAlpha` 0 at `hidden` (swimTo wrote the position), the spot let go, no longer going home, 'offstage'. */
function endHome(loop: LoopRun, robotId: string, hidden: Vec2): void {
  const el = bodyOf(robotId);
  if (el) place(el, { x: hidden.x, y: hidden.y, autoAlpha: 0 });
  loop.spots.delete(robotId);
  loop.homeward.delete(robotId);
  write(loop, robotId, { activity: 'offstage' });
}

// ========================================
// LEGS — CALLED BACK (spec §1.13 step 6)
// ========================================
/**
 * Going home given up: no longer homeward. Finishing its job, it finishes it (its end calls next(), which decides) and
 * this answers null. Otherwise it stops where it is (standStill: the pause, the power-down's wait or the swim off killed,
 * written where its body is), its spot let go, and this answers whether it had begun to power down.
 */
function giveUpHome(loop: LoopRun, robot: Robot): boolean | null {
  const dark = loop.homeward.get(robot.id)?.dark ?? false;
  loop.homeward.delete(robot.id);
  if (robot.activity === 'working' && getTimeline(`work-${robot.id}`)) return null;
  standStill(loop, robot);
  loop.spots.delete(robot.id);
  return dark;
}

/**
 * Called back while still in view (the cue's slide out for an Undocking robot going home): it stops going home. Before
 * its power-down it stays lit: finishing its job, it stands where it is at the job's end (next()); in its pause, it
 * stands now. Powering down or swimming off, it stops where it is, and powers up to end `seconds` from now, as its
 * entrance is heard (wake, as the slide out does). Standing, it is 'emerging' in place, with no slide, until the
 * 'active' seam decides from there (sendOut).
 */
function callBack(loop: LoopRun, robot: Robot, seconds: number): void {
  const dark = giveUpHome(loop, robot);
  if (dark === null) return;
  write(loop, robot.id, { activity: 'emerging' });
  if (dark) wake(loop, robot.id, seconds, Math.min(seconds, POWER_UP_SECONDS));
}

/** 'active' on a robot still going home (the cue never called it back): it gives up going home and, dark, powers up over
 *  half a bar, heard as it does; then it decides from where it is. Finishing its job, its job's end decides. */
function backToWork(loop: LoopRun, robot: Robot): void {
  const dark = giveUpHome(loop, robot);
  if (dark === null) return;
  if (dark) {
    const seconds = halfBar();
    wake(loop, robot.id, seconds, seconds);
  }
  const here = robotOf(loop, robot.id);
  if (here) resume(loop, here);
}

// ========================================
// DECISIONS
// ========================================
/** The decision, from wherever the robot is: a ready site, else a wait. Whatever its docking (spec §1.13): Recalled
 *  changes nothing the loop does, and a Docked robot goes home only when the stage cues call goHome. */
function resume(loop: LoopRun, robot: Robot): void {
  const choice = chooseSite(groundOf(loop), robot);
  if (choice) transit(loop, robot, choice.site, choice.job, choice.point);
  else wait(loop, robot);
}

/**
 * Take over a mounted robot from scratch (spec §1.6 "Adopt": a power-on or a real re-mount): its legs are dropped and its
 * site, its spot and the site it was headed for given up. 'offstage': Active, it takes the missed cue (as next() does);
 * otherwise (Docked, Undocking, or Recalled between its swim off's end and its dock) it is hidden where it is — shown,
 * it would come out from behind cover only to hide again. Any other activity: its row's scale
 * set (whatever a cut-off leg left it at) and shown. 'emerging' and still Undocking (a slide out cut short): it holds
 * where its body is, written there, and waits for the 'active' seam, which decides from there (sendOut; Task 23a,
 * ruled 2026-12-25). Otherwise it decides from where its body is, whatever its docking (spec §1.13: a Docked one goes
 * home when the stage cues call goHome). A 'transit' robot at its park keeps its job there: chooseNextSite
 * keeps a job at the nearest ready site hosting it, here distance 0, so the swim is zero-length and it works.
 *
 * A robot that was going home (spec §1.13 step 9, Task 24m; wasGoingHome): Docked, it is set dark before it is shown
 * where it is and goes home at once, with no wait for its bar line and no pause (homeNow). Undocking (called back, the
 * cue's call not yet seen), it is 'emerging' where it is and waits for the 'active' seam, as a called-back robot does;
 * its fresh body is lit, and one left dark (a restart) powers up over POWER_UP_SECONDS. Neither is shown lit and then
 * taken dark.
 */
function adopt(loop: LoopRun, robot: Robot): void {
  const wasHome = loop.homeward.has(robot.id);
  killLegs(robot.id);
  abandonSites(loop, robot.id);
  loop.spots.delete(robot.id);
  loop.headedFor.delete(robot.id);
  loop.stopOffs.delete(robot.id);
  loop.homeward.delete(robot.id);
  const current = robotOf(loop, robot.id) ?? robot;
  if (current.activity === 'offstage') {
    if (current.docking === DockingState.Active) {
      missedCue(loop, current);
      return;
    }
    hideWhereItIs(current);
    return;
  }
  const homeward = wasGoingHome(current, wasHome);
  const goesHome = homeward && current.docking === DockingState.Docked;
  if (goesHome) getPowerHandle(current.id)?.set(0);
  placeRow(current, rowScale(rowOfRobot(current)));
  const el = bodyOf(current.id);
  if (el) place(el, { autoAlpha: 1 });
  const here = settle(loop, current);
  if (goesHome) {
    homeNow(loop, here.id);
    return;
  }
  if (homeward && here.docking === DockingState.Undocking) {
    write(loop, here.id, { activity: 'emerging' });
    getPowerHandle(here.id)?.up(POWER_UP_SECONDS);
    return;
  }
  if (here.activity === 'emerging' && here.docking === DockingState.Undocking) return;
  resume(loop, here);
}

/** Whether an adopted robot was going home (spec §1.13 step 9): the run had it going home (a re-mount), or it stands
 *  'powering-down' or 'leaving' (a run's start, which remembers nothing). */
function wasGoingHome(robot: Robot, wasHome: boolean): boolean {
  return wasHome || robot.activity === 'powering-down' || robot.activity === 'leaving';
}

/** Home at once for an adopted Docked robot, already set dark (spec §1.13 step 9): going home with `seconds` and `pause`
 *  0, so the pause is skipped and the power-down's step (from the floor, so nothing shows) leads to the swim off. It
 *  searches the nearest, whatever the cue drew (spec §1.14 step 4). */
function homeNow(loop: LoopRun, robotId: string): void {
  const home: Homeward = { at: loop.now(), pause: 0, dark: true, otherWay: false };
  loop.homeward.set(robotId, home);
  pauseHome(loop, robotId, home);
}

// ========================================
// EXPORTS
// ========================================
/**
 * Start the loop for `localeId`, adopting every robot already mounted (a power-on mounts the
 * scene before initializeLocale starts the loop). Idempotent — a no-op while a loop is running.
 */
export function startWorkLoop(localeId: string, options: WorkLoopOptions = {}): void {
  if (run) return;
  pauseAtBase = null;
  pausedSeconds = 0;
  const baseNow = options.now ?? (() => gsap.ticker.time);
  const loop: LoopRun = {
    localeId,
    sites: eligibleWorkSites(actorsOf(localeId), { backHosts: options.backHosts ?? BACK_HOSTS_ENABLED }),
    midground: getMidgroundSilhouettes(localeId),
    siteState: new Map(),
    baseNow,
    // Frozen at the pause's start while paused; otherwise wall time less every paused span.
    now: () => (pauseAtBase ?? baseNow()) - pausedSeconds,
    rand: options.rand ?? Alea(`${localeId}:work`),
    cover: { foreground: getRowCover(localeId, 'foreground'), background: getRowCover(localeId, 'background') },
    spots: new Map(),
    headedFor: new Map(),
    stopOffs: new Map(),
    homeward: new Map(),
  };
  run = loop;
  for (const robot of robotsOf(localeId)) {
    if (bodyOf(robot.id)) adopt(loop, robot);
  }
}

/**
 * Stop the loop: every `work-*`, `swim-*`, `bob-wait-*`, `slide-*`, `home-*`, `wake-*` and `dissolve-*` timeline
 * is killed and the site state, spots and robots going home cleared (they go with the run). A job in
 * progress is first run to its end without its callback, so the orbiters are back on their docks
 * and the bob at rest before they're unlocked.
 * Every dissolve copy goes. A robot written to the other row stays there (a slot is not undone).
 * Idempotent.
 */
export function stopWorkLoop(): void {
  if (!run) return;
  run = null;
  pauseAtBase = null;
  pausedSeconds = 0;
  for (const key of [...timelineMap.keys()]) {
    if (!LOOP_KEY_PREFIXES.some((p) => key.startsWith(p))) continue;
    if (key.startsWith('work-')) finishJobSilently(key.slice('work-'.length));
    else killTimeline(key);
  }
  for (const robotId of [...followers.keys()]) stopFollowing(robotId);
  dissolveLayer()?.querySelectorAll('.mover--dissolve[data-dissolve-copy]').forEach((copy) => copy.remove());
}

/**
 * Freeze the loop's clock (docs/specs/OFF_SCREEN.md assumption 4): from here until resumeWorkLoop(), `now()` returns
 * the moment the pause began, so no site cooldown runs out while the tablet is off. Only the clock — the loop's own
 * timelines pause through their `'world'` scope (timelineMap.ts), which powerController drives beside this call.
 * Idempotent; a no-op with no loop running.
 */
export function pauseWorkLoop(): void {
  if (!run || pauseAtBase !== null) return;
  pauseAtBase = run.baseNow();
}

/** The other half of pauseWorkLoop(): add the paused span to the clock's offset and let `now()` run again from where it
 *  stopped. A no-op when not paused or with no loop running. */
export function resumeWorkLoop(): void {
  if (!run || pauseAtBase === null) return;
  pausedSeconds += run.baseNow() - pauseAtBase;
  pauseAtBase = null;
}

/**
 * The loop's decision point for a robot, called as each leg ends. Leaving: the swim off in flight
 * decides, so nothing. Offstage: the missed cue if it's Active again. Going home (goHome): its job's end
 * starts the pause; once it is 'powering-down' the step in flight decides. Undocking in view (called back finishing its
 * job, spec §1.13 step 6, or never sent home: a Docked bar the cue did not see): it stands where it is, 'emerging', for
 * the 'active' seam. Otherwise, whatever its docking, a
 * ready site (`chooseNextSite`) or a wait (spec §1.13: Recalled changes nothing).
 */
export function next(robotId: string): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot) return;
  if (robot.activity === 'leaving') return;
  if (robot.activity === 'offstage') {
    if (robot.docking === DockingState.Active) missedCue(loop, robot);
    return;
  }
  const home = loop.homeward.get(robotId);
  if (home) {
    if (robot.activity !== 'powering-down') pauseHome(loop, robotId, home);
    return;
  }
  if (robot.docking === DockingState.Undocking) {
    write(loop, robotId, { activity: 'emerging' });
    return;
  }
  resume(loop, robot);
}

/**
 * Going home (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 3), called by the stage cue tick for a Docked robot in view,
 * with `seconds` until its hold's bar line is heard and its own seeded `pause`. It stops taking work: a robot working
 * finishes its job (its orbiters fly home as ever); one in transit or bobbing stands where it is, its site released with
 * no cooldown. It waits, lit and 'powering-down', until the later of `seconds` and its job's end, then `pause` more;
 * powers down over POWER_DOWN_SECONDS (the body's power handle); then swims off, 'leaving', straight to its spot's
 * `hidden` in its own row, the spot held until 'offstage'; with `otherWay` (the cue's draw, spec §1.14 step 4), the
 * nearest cover the other way when there is one; with `to` (the cue's band spot draw, spec §1.17) and the edge chosen,
 * by its band spot and out past the edge nearest it. The loop reads no transport and draws nothing: the music's time
 * and the draws reach it only through `seconds`, `otherWay` and `to`. A no-op unless the loop is running and the robot
 * is one of its locale's, Docked, not 'offstage' and not already going home.
 */
export function goHome(robotId: string, seconds: number, pause: number, otherWay = false, to?: LeaveTo): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot || robot.docking !== DockingState.Docked || robot.activity === 'offstage' || loop.homeward.has(robotId)) return;
  const home: Homeward = { at: loop.now() + seconds, pause, dark: false, otherWay, to };
  loop.homeward.set(robotId, home);
  loop.spots.delete(robotId); // a slide out's spot, if it held one, is not where it goes: it searches when it swims off
  if (robot.activity === 'working' && getTimeline(`work-${robotId}`)) return; // the job's end calls next(): the pause
  standStill(loop, robot);
  pauseHome(loop, robotId, home);
}

/** Whether the robot is going home (goHome called, or adopted Docked while going home; not yet 'offstage'): the stage
 *  cues read it so the cue is sent once, since a robot finishing its job is still 'working'. False with no loop
 *  running. */
export function goingHome(robotId: string): boolean {
  return run?.homeward.has(robotId) ?? false;
}

/**
 * The slide out (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6), with the seconds until the robot's entrance is heard: its first
 * site held, shown at `hidden` behind cover or past the edge, `hidden` → its rest over `seconds`, then to work once it is
 * Active, set dark as it is shown and lit as its entrance is heard (spec §1.13 step 5). Still in view and going home
 * (spec §1.13 step 6): called back (callBack), to end lit on the entrance where it stops. A no-op unless the loop is
 * running, the robot is one of its locale's, Undocking, and `'offstage'` (so not already emerging) or going home (so
 * not already called back). Called by the stage cue tick (stageCues.ts, Tasks 20, 24k), which draws the slide's
 * `spread` (spec §1.14; none, today's slide); a call back has no slide and reads none.
 */
export function emergeOnBar(robotId: string, seconds: number, spread: SlideSpread = NO_SPREAD): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot || robot.docking !== DockingState.Undocking) return;
  if (robot.activity === 'offstage') slideOut(loop, robot, seconds, spread);
  else if (loop.homeward.has(robotId)) callBack(loop, robot, seconds);
}

/** The cover spot a robot holds (a swim off, or a slide out), for tests. Undefined if none (an edge, or nothing held), or
 *  with no loop. */
export function getHeldSpot(robotId: string): HideSpot | undefined {
  const kept = run?.spots.get(robotId);
  return kept?.box ? kept.spot : undefined;
}

/**
 * The lifecycle tick's visual seam (spec §1.7), called after the tick's own store writes.
 * `'recalled'`: nothing (spec §1.13) — the robot works on as an Active one until it is Docked, when the stage cues
 * send it home (goHome). `'active'`: still going home (the cue never called it back, spec §1.13 step 6), it gives up
 * going home where it is and decides, dark powering up over half a bar (backToWork); offstage, the missed cue (missedCue);
 * emerging, it is sent on (sendOut); bobbing, swimming to a job or working, the leg goes on.
 * `'docked'`: nothing — the stage cues send it home (goHome).
 */
export function onLifecycleChange(localeId: string, robotId: string, to: LifecycleChange): void {
  const loop = run;
  if (!loop || loop.localeId !== localeId) return;
  const robot = robotOf(loop, robotId);
  if (!robot) return;

  if (to === 'active') {
    if (loop.homeward.has(robotId)) {
      backToWork(loop, robot);
    } else if (robot.activity === 'offstage') {
      missedCue(loop, robot);
    } else if (robot.activity === 'emerging') {
      sendOut(loop, robot);
    }
  }
}

/**
 * A world-context robot body has mounted (Robot.tsx) — a real mount: a row switch no longer
 * re-mounts (Phase 53 Task 14). With the loop running for its locale, the loop adopts it. With none
 * yet (a power-on, spec §1.6 "The world's first bar"), only an 'offstage' robot is hidden, where it
 * is; the rest stay shown where they stand, so the still world under the veil already has the robots
 * that are out at their sites. Nothing is written until startWorkLoop adopts them.
 */
export function onRobotMounted(localeId: string, robotId: string): void {
  const robot = useLocaleStore.getState().getRobotById(localeId, robotId);
  if (!robot) return;
  if (run) {
    if (run.localeId !== localeId) return;
    adopt(run, robot);
    return;
  }
  if (robot.activity === 'offstage') hideWhereItIs(robot);
}

/** A site's runtime state, for tests and diagnostics. Undefined if never taken this run. */
export function getSiteState(siteId: string): Readonly<SiteSlot> | undefined {
  return run?.siteState.get(siteId);
}

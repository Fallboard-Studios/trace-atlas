// ========================================
// workLoop (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.6/§1.7, Phase 43)
// ========================================
// The visual side of a robot's working life, on wall-clock time.
//
// The site cycle (Task 22), for an Active robot: next() → chooseNextSite → 'transit' (swim to the
// park, site held) → 'working' (buildJobTimeline: lock → run → unlock) → release with a cooldown →
// next(). No ready site → 'waiting' (one finite bob of WAIT_RETRY_SECONDS) → next().
//
// Waiting its time (spec §1.4, roadmap 107 Task 16): a recall changes nothing on the spot; at its
// next decision a Recalled robot bobs while the trip from here fits in the time left before its
// deadline (lastBarIn: the cue tick before its last bar), the last bob cut so it arrives by then and
// the last bar's own tick starts its whole-bar fade, and with no deadline yet bobs once; then it
// leaves on the same search. Past its deadline, or Docked or Undocking, it leaves now.
//
// Leaving (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, roadmap 107 Task 13): a robot that isn't Active
// leaves — 'leaving' (findHideSpot in its own row from its body, the spots other robots in that row
// hold taken; a cover spot held from the decision, the edge never; one swim to the spot's `short`,
// no row switch) → 'hiding' (it holds at `short`, visible and playing, until the cue tick calls
// hideOnBar: the slide `short` → `hidden` over the seconds until the fade is heard to end, no fade
// and no scale, Task 14) → 'offstage' (autoAlpha 0 at `hidden`, its spot let go). Coming back, it
// slides out — 'emerging' (emergeOnBar on the cue tick, Task 18; or, Active while still 'offstage',
// the missed cue at once over half a bar, Task 21) → its site. Only adopt still plays the station
// arc (until Task 23), with the robot's halo ripple and the station's own (stationRipple.ts).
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
// point, with none found, switches where the robot is (since roadmap 107 Task 13 no leg reaches that:
// a site in the other row is offered only with its point, and a leave stays in its row).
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

import { chooseNextSite, heldJobs, siteCooldown } from './siteChoice';
import { isWorkSiteEligible } from './jobHosts';
import { getWorkSite, type WorkSite } from './workSites';
import { getStations, nearestFreeStation, type Station } from './stations';
import { getMidgroundSilhouettes } from './midgroundSilhouettes';
import { findHideSpot, getRowCover, type HideSpot, type RowCover } from './cover';
import { createSwimTimeline } from '../animation/swimAnimation';
import { getTimeline, killTimeline, setTimeline, timelineMap } from '../animation/timelineMap';
import { getArcDecorator, getOrbiterWork } from '../animation/robotMotionRegistry';
import { playStationRipple } from '../animation/stationRipple';
import { findLayerSwitchPoint, robotBoxAt } from '../animation/layerSwitch';
import { buildJobTimeline } from '../animation/jobMoves/buildJobTimeline';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { decorTier } from '../animation/jobMoves/decor/decorTier';
import { positionForCentre, robotCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { GEM_CANVAS_H, gemWidth, getRobotGem } from '../components/robot/gem/polygon';
import type { ArcKind } from '../components/robot/gem/useHaloMotion';
import { bodyShapeFromAdsr, calculateBodyScale } from '../components/robot/robotVisualHelpers';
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
  STATION_ARC_SECONDS,
  STATION_PORT_SCALE,
  STATION_REDUCED_ARC_SECONDS,
  SWIM_SPEED,
  WAIT_RETRY_SECONDS,
} from '../constants';
import type { Box } from '../types/Box';
import { DockingState, type Robot, type RobotActivity } from '../types/Robot';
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

/** A site's runtime state: who holds it, and when its rest runs out. */
export interface SiteSlot {
  heldBy?: string;
  readyAt: number;
}

/** The lifecycle transitions with a visual consequence (spec §1.1). Undocking is a hold only. */
export type LifecycleChange = 'recalled' | 'active' | 'docked';

interface LoopRun {
  localeId: string;
  /** Every eligible work site in the world, by actor id. Fixed for the run. */
  sites: Map<string, WorkSite>;
  /** Everything solid between the robot layers (midgroundSilhouettes.ts) — what a layer switch
   *  must stay clear of. Fixed for the run. */
  midground: Box[];
  siteState: Map<string, SiteSlot>;
  stations: Station[];
  /** The loop's clock: `baseNow` minus every paused span (pauseWorkLoop / resumeWorkLoop), frozen while paused. */
  now: () => number;
  /** Wall-clock seconds as given (`WorkLoopOptions.now`, default `gsap.ticker.time`); only `now` above reads it. */
  baseNow: () => number;
  rand: () => number;
  /** When the cue tick before each Recalled robot's last bar (measure `dockingHoldUntilMeasure − 1`) runs, on `now`'s
   *  clock, by robot id (spec §1.4): the deadline to be 'hiding', so the last bar's own tick starts a whole-bar fade.
   *  Told every sixteenth by the cue tick (lastBarIn); dropped at 'active' and 'offstage'. */
  lastBarAt: Map<string, number>;
  /** What is solid in front of each robot row (cover.ts): where a leaving robot hides. Read once at start. */
  cover: Record<RobotLayer, RowCover>;
  /** The spot each leaving robot is headed for, by robot id, kept from the decision to leave until 'offstage' or a
   *  turn-back: where its slide goes; and a Recalled robot's planned spot while it bobs, swims to a job and works it
   *  (spec §1.4), let go at 'active'. Each records the row its spot is in, which a robot swimming to a site in the other
   *  row is not yet in. A cover spot carries its box at `hidden` in scene units and is held: the box is what the search
   *  takes for the other robots in the same row (spec §7.1 A13). The edge carries none: never held. */
  spots: Map<string, { spot: HideSpot; row: RobotLayer; box?: Box }>;
  /** The site each robot that came out with none ready is headed for, by robot id (spec §1.6 step 1, §7.2 Q4): the
   *  nearest site, ready or not, held by nobody for it. Kept from the slide out until it sets off for that site's park. */
  headedFor: Map<string, WorkSite>;
}

type RobotLayer = NonNullable<Robot['layer']>;

// ========================================
// CONSTANTS
// ========================================
/** The timeline keys this loop owns. `station-` covers each robot's arcs and each station's ripple;
 *  `slide-` each robot's slide behind cover; `dissolve-` a layer switch's copy fade. */
const LOOP_KEY_PREFIXES = ['work-', 'swim-', 'bob-wait-', 'station-', 'slide-', 'dissolve-'] as const;

/** A robot's own legs other than its job and its dissolve, by key prefix. */
const LEG_KEY_PREFIXES = ['swim-', 'bob-wait-', 'station-', 'slide-'] as const;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A station's occupants (spec §1.6): robots heading in, entering or charging there. */
const OCCUPYING: ReadonlySet<RobotActivity> = new Set(['leaving', 'hiding', 'offstage']);

/** The activities in which a Recalled robot holds its planned spot (spec §1.4): a bob, a swim to a job, the job. */
const PLANNING: ReadonlySet<RobotActivity> = new Set(['waiting', 'transit', 'working']);

/** The exit arc's scale ease — the station sketch's √v, so the robot blooms out of the port. */
const sqrtEase = (t: number) => Math.sqrt(t);

/** How far the body may sit from the store's position and still count as there. GSAP keeps
 *  transforms to about four decimals, so a body at rest reads a hair off a fractional position. */
const SETTLE_EPSILON = 0.01;

/** Seconds of slack too few to bob for: what the last bob, cut to the slack, leaves of it is rounding, and a bob that
 *  short finishes inside GSAP's play() and decides again at once on an unmoved clock, without end. Leave instead
 *  (at most this early: spec §7.1 A4). */
const SLACK_EPSILON = 0.001;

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

function writeTo(localeId: string, robotId: string, updates: Partial<Robot>): void {
  useLocaleStore.getState().updateRobot(localeId, robotId, updates);
}

function write(loop: LoopRun, robotId: string, updates: Partial<Robot>): void {
  writeTo(loop.localeId, robotId, updates);
}

const bodyOf = (robotId: string) => getRef(`robot-${robotId}`);

/** An instant set on a body. `immediateRender` makes it land now even while the global timeline
 *  is paused, which a plain gsap.set does not. */
function place(el: RefElement, vars: gsap.TweenVars): void {
  gsap.set(el, { ...vars, immediateRender: true });
}

const isDockedOrUndocking = (robot: Robot) =>
  robot.docking === DockingState.Docked || robot.docking === DockingState.Undocking;

/** A callback that runs only if `loop` is still the live run. */
function live<A extends unknown[]>(loop: LoopRun, fn: (...args: A) => void): (...args: A) => void {
  return (...args) => {
    if (run === loop) fn(...args);
  };
}

function isReady(loop: LoopRun, siteId: string, t: number): boolean {
  const slot = loop.siteState.get(siteId);
  return !slot || (!slot.heldBy && t >= slot.readyAt);
}

const actorsOf = (localeId: string) => useLocaleStore.getState().getLocaleById(localeId)?.actors ?? [];

/** The world's eligible work sites (spec §1.3/§1.5), by actor id. */
function eligibleSites(localeId: string, backHosts: boolean): Map<string, WorkSite> {
  const sites = new Map<string, WorkSite>();
  for (const actor of actorsOf(localeId)) {
    if (!isWorkSiteEligible(actor, { backHosts })) continue;
    const site = getWorkSite(actor);
    if (site) sites.set(site.id, site);
  }
  return sites;
}

/** The robot layer a site is worked from: background sites from the back row, the rest the front. */
const layerOf = (site: WorkSite): RobotLayer => (site.depth === 'background' ? 'background' : 'foreground');

/** The robot row a robot is drawn in (OceanScene), unset meaning the front. */
const rowOfRobot = (robot: Robot): RobotLayer => robot.layer ?? 'foreground';

/** A robot row's scale: the back row is drawn BACK_LAYER_SCALE smaller. */
const rowScale = (layer: RobotLayer) => (layer === 'background' ? BACK_LAYER_SCALE : 1);

/** The robot's switch point toward `destination` (a robot position), or null (layerSwitch.ts). */
function switchPointFor(loop: LoopRun, robot: Robot, destination: Vec2): Vec2 | null {
  const gem = getRobotGem(robot.gemSeed);
  return findLayerSwitchPoint(robot.position, destination, robotBoxAt(gem, bodyScaleOf(robot)), loop.midground);
}

/**
 * Whether the robot can reach the site: in its own layer always; in the other only when the leg
 * to its park has a layer switch point (spec §1.10) — none, and the site is skipped this decision.
 * A found point goes in `points`, so the leg uses the decision's answer.
 */
function reachable(loop: LoopRun, robot: Robot, site: WorkSite, points: Map<string, Vec2>): boolean {
  if (layerOf(site) === rowOfRobot(robot)) return true;
  const point = switchPointFor(loop, robot, positionForCentre(site.park, getRobotGem(robot.gemSeed)));
  if (point) points.set(site.id, point);
  return point !== null;
}

/** Robots per station among its occupants, leaving `selfId` out. */
function occupancy(robots: Robot[], selfId: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of robots) {
    if (r.id === selfId || !r.stationId || !r.activity || !OCCUPYING.has(r.activity)) continue;
    counts[r.stationId] = (counts[r.stationId] ?? 0) + 1;
  }
  return counts;
}

/** The port position (a robot `position`, not a centre) for this robot's gem. */
const portPosition = (station: Station, robot: Robot) => positionForCentre(station.port, getRobotGem(robot.gemSeed));

/** The body-scale dial RobotBody's audio memo computes, read at job start. */
function bodyScaleOf(robot: Robot): number {
  const octaveRange = robot.audioAttributes.octaveRange ?? robot.octaveRange;
  return calculateBodyScale(octaveRange, bodyShapeFromAdsr(robot.audioAttributes.adsr).scale);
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

/** A leg cut short (a turn-back): the swim, the bob and the dissolve go. */
function dropLeg(robotId: string): void {
  killTimeline(`swim-${robotId}`);
  killTimeline(`bob-wait-${robotId}`);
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
  const at = point ?? switchPointFor(loop, robot, destination) ?? { ...robot.position };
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
  const park = positionForCentre(site.park, getRobotGem(robot.gemSeed));
  legTo(loop, robot, park, layerOf(site), () => work(loop, robot.id, site), point);
}

/** At the site's park: the job, unless the robot isn't Active and it no longer fits (spec §1.4), when the site is given
 *  up with no cooldown — it never worked there — and the robot decides again. A robot that isn't Active and works holds
 *  the spot its arrival's search found, its planned spot. */
function work(loop: LoopRun, robotId: string, site: WorkSite): void {
  const robot = robotOf(loop, robotId);
  if (!robot) return;
  if (robot.docking !== DockingState.Active) {
    const plan = planOnArrival(loop, robot, site);
    if (!plan) {
      abandonSites(loop, robotId);
      next(robotId);
      return;
    }
    hold(loop, robotId, plan, layerOf(site));
  }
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

/** One finite bob in place lasting `seconds` (a pause under reduced motion), then ask again: no ready site, or a
 *  Recalled robot with time to spare before it must leave (spec §1.4). */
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
// LEGS — STATIONS
// ========================================
/**
 * The station arc, keyed `station-${robotId}`: `'spawn'` appears at the port (scale
 * STATION_PORT_SCALE → 1 on √v, autoAlpha 0 → 1), `'despawn'` vanishes into it (scale 1 →
 * STATION_PORT_SCALE on v², autoAlpha 1 → 0), both over STATION_ARC_SECONDS. Since roadmap 107
 * Task 14 only the exit plays it (a leaving robot slides behind cover: hideOnBar). The robot's halo
 * ripple rides on the arc and the station's ripple plays beside it, both over the same duration.
 * Reduced motion: a fade in place over STATION_REDUCED_ARC_SECONDS, no scale and no station ripple.
 */
function stationArc(
  loop: LoopRun,
  robot: Robot,
  kind: ArcKind,
  station: Station | undefined,
  onDone: () => void,
): void {
  const key = `station-${robot.id}`;
  const done = live(loop, onDone);
  const reduced = prefersReducedMotion();
  const duration = reduced ? STATION_REDUCED_ARC_SECONDS : STATION_ARC_SECONDS;
  const el = bodyOf(robot.id);
  if (!el) {
    const tl = timed(duration, done);
    setTimeline(key, tl, 'world');
    tl.play();
    return;
  }

  const appear = kind === 'spawn';
  const tl = gsap.timeline({ paused: true, onComplete: done });
  tl.fromTo(el, { autoAlpha: appear ? 0 : 1 }, { autoAlpha: appear ? 1 : 0, duration, ease: 'none' }, 0);
  if (reduced) {
    tl.set(el, { scale: 1 }, 0);
  } else {
    tl.fromTo(
      el,
      { scale: appear ? STATION_PORT_SCALE : 1 },
      { scale: appear ? 1 : STATION_PORT_SCALE, duration, ease: appear ? sqrtEase : 'power1.in' },
      0,
    );
  }
  getArcDecorator(robot.id)?.(kind, duration, tl);
  if (!reduced && station) playStationRipple(station.id, kind, robot.identityColor, duration);
  setTimeline(key, tl, 'world');
  tl.play();
}

/**
 * Out of the station: the slot frees as the robot appears, then it goes to work. It leaves from the
 * back row (Task 34b, spec §1.6) — between the station's L4 and L3 — so a robot not already there is
 * written to it first, and the arc plays on the same body at once (Phase 53 Task 14), at the back
 * row's scale. The arc's first frame is the body hidden, so nothing shows in the front row on the way.
 */
function exitStation(loop: LoopRun, robot: Robot): void {
  write(loop, robot.id, { activity: 'emerging' });
  const station = loop.stations.find((s) => s.id === robot.stationId);
  if (rowOfRobot(robot) !== 'background') write(loop, robot.id, { layer: 'background' });
  const here = robotOf(loop, robot.id);
  if (!here) return;
  placeRow(here, BACK_LAYER_SCALE);
  stationArc(loop, here, 'spawn', station, () => next(robot.id));
}

/** The robot's drawn box relative to its position, at its body scale and row `row`'s (its own by default; spec §1.3):
 *  what the spot search places. Read when the spot is chosen (spec §7.1 A11). */
function hideBoxOf(robot: Robot, row: RobotLayer = rowOfRobot(robot)): Box {
  return robotBoxAt(getRobotGem(robot.gemSeed), bodyScaleOf(robot) * rowScale(row));
}

/** Whether the leg to `site` ends only once the front copy has faded in too (intoFrontRow): back row to front, with a
 *  body and the dissolve layer to fade a copy over (without either, dissolve ends at once). Task 17b. */
const waitsForFade = (robot: Robot, site: WorkSite) =>
  rowOfRobot(robot) === 'background' && layerOf(site) === 'foreground' && !!bodyOf(robot.id) && !!dissolveLayer();

/** The leg to `site`'s park, in seconds: through `point`, the layer switch point, when the site is in the other row. A
 *  back-to-front leg's second swim takes at least the copy's fade, which it waits for (waitsForFade; Task 17b). */
function swimSeconds(robot: Robot, site: WorkSite, point?: Vec2): number {
  const park = positionForCentre(site.park, getRobotGem(robot.gemSeed));
  const via = point ?? park;
  const first = Math.hypot(via.x - robot.position.x, via.y - robot.position.y) / SWIM_SPEED;
  const second = Math.hypot(park.x - via.x, park.y - via.y) / SWIM_SPEED;
  return first + (waitsForFade(robot, site) ? Math.max(second, LAYER_DISSOLVE_SECONDS) : second);
}

/** The boxes the spots held by robots other than `selfId` in row `row` cover (spec §1.4: the search's `taken`). Each
 *  held spot's own row counts, not the row its robot is in now (one swimming to a site in the other row holds its
 *  spot there). A robot gone from the roster holds nothing. */
function takenIn(loop: LoopRun, row: RobotLayer, selfId: string): Box[] {
  const taken: Box[] = [];
  for (const [id, held] of loop.spots) {
    if (id !== selfId && held.box && held.row === row && robotOf(loop, id)) taken.push(held.box);
  }
  return taken;
}

/** A spot search's answer and the box (relative to the robot's position) it placed. */
interface Found {
  spot: HideSpot;
  box: Box;
}

/** The spot findHideSpot gives the robot in row `row` from `from` (a robot position), the other robots' spots in that row
 *  taken (its own, if any, is not). */
function searchAt(loop: LoopRun, robot: Robot, from: Vec2, row: RobotLayer): Found {
  const box = hideBoxOf(robot, row);
  return { spot: findHideSpot(loop.cover[row], box, from, takenIn(loop, row, robot.id)), box };
}

/** The spot the robot would leave for from its body in its own row: where it would go now, and (its `short`) the trip
 *  from here (spec §1.4). */
const searchFrom = (loop: LoopRun, robot: Robot): Found => searchAt(loop, robot, robot.position, rowOfRobot(robot));

/** The seconds from `from` to a search's `short` at SWIM_SPEED. */
const tripTo = (found: Found, from: Vec2) => Math.hypot(found.spot.short.x - from.x, found.spot.short.y - from.y) / SWIM_SPEED;

/** The spot from `site`'s park, in the site's row, with the others' spots taken: the job's planned spot. */
const planFromPark = (loop: LoopRun, robot: Robot, site: WorkSite): Found =>
  searchAt(loop, robot, positionForCentre(site.park, getRobotGem(robot.gemSeed)), layerOf(site));

/** Keep `found` as the robot's spot in row `row`: a cover one is held (its box at `hidden` taken by the others' searches;
 *  spec §7.1 A13), the edge kept but never held. */
function hold(loop: LoopRun, robotId: string, found: Found, row: RobotLayer): void {
  const { spot, box } = found;
  const { hidden } = spot;
  loop.spots.set(robotId, spot.kind === 'cover'
    ? { spot, row, box: { x0: hidden.x + box.x0, y0: hidden.y + box.y0, x1: hidden.x + box.x1, y1: hidden.y + box.y1 } }
    : { spot, row });
}

/**
 * For a robot that isn't Active, arrived at `site`'s park: the spot from the park with the others' spots taken, when the
 * job and the trip to it still fit before the robot's deadline (spec §1.4), else null. Always null Docked or Undocking
 * (late: it leaves), or Recalled and not yet told its deadline (it decides again, which bobs once: spec §7.1 A3).
 */
function planOnArrival(loop: LoopRun, robot: Robot, site: WorkSite): Found | null {
  const lastBarAt = loop.lastBarAt.get(robot.id);
  if (robot.docking !== DockingState.Recalled || lastBarAt === undefined) return null;
  const plan = planFromPark(loop, robot, site);
  const job = jobDuration(useAudioStore.getState().bpm);
  return job + tripTo(plan, robot.position) <= lastBarAt - loop.now() ? plan : null;
}

/**
 * Leave now (spec §1.4), for `found`: the search the decision already made, else one made here (a leave nothing weighed
 * first: a late robot). The spot is kept for the slide, and a cover one is held from here (its box taken; the edge never
 * is); 'leaving', and one swim to the spot's `short` in the robot's row — no row switch, no station. On arrival
 * 'hiding': it holds at `short`, visible and still playing, until the cue tick's hideOnBar slides it in on the bar line.
 */
function leave(loop: LoopRun, robot: Robot, found: Found = searchFrom(loop, robot)): void {
  const row = rowOfRobot(robot);
  const { spot } = found;
  hold(loop, robot.id, found, row);
  write(loop, robot.id, { activity: 'leaving', siteId: undefined });
  swimTo(loop, robot, spot.short, rowScale(row), () => write(loop, robot.id, { activity: 'hiding' }));
}

/** Whether the robot's slide behind cover is under way: part-way forward, or reversing. A finished slide stays
 *  registered under its key until the next one replaces it, so being set is not enough; a reversed one is killed at the
 *  reverse's end, so being reversed is. A paused one (power off) is still running. Exported for the stage cues, which
 *  read it for a 'hiding' robot as "this hide has started". */
export function slideRunning(robotId: string): boolean {
  const slide = getTimeline(`slide-${robotId}`);
  return slide !== undefined && (slide.progress() < 1 || slide.reversed());
}

/** Where a 'hiding' robot slides to: the spot it left for, or (with none kept, a robot written 'hiding' from outside the
 *  loop) the one findHideSpot gives from where it holds. */
function hiddenOf(loop: LoopRun, robot: Robot): Vec2 {
  const kept = loop.spots.get(robot.id)?.spot;
  if (kept) return kept.hidden;
  const row = rowOfRobot(robot);
  return findHideSpot(loop.cover[row], hideBoxOf(robot), robot.position, takenIn(loop, row, robot.id)).hidden;
}

/**
 * The slide behind cover (spec §1.4), keyed `slide-${robotId}` in the `'world'` scope: the body's `x` and `y` from where
 * it holds to `hidden` over `seconds` on sine.in (it starts from rest) — no fade, no scale, no halo ripple, and the same
 * under reduced motion. With no body, the same time on a stand-in. Its end is endSlide.
 */
function slideIn(loop: LoopRun, robot: Robot, seconds: number): void {
  const hidden = hiddenOf(loop, robot);
  const done = live(loop, () => endSlide(loop, robot.id, hidden));
  const el = bodyOf(robot.id);
  const tl = el
    ? gsap.timeline({ paused: true, onComplete: done }).fromTo(
      el,
      { x: robot.position.x, y: robot.position.y },
      { x: hidden.x, y: hidden.y, duration: seconds, ease: 'sine.in' },
    )
    : timed(seconds, done);
  setTimeline(`slide-${robot.id}`, tl, 'world');
  tl.play();
}

/** The slide's end. Fully hidden: `autoAlpha` 0 (it can't be seen through a gap or clicked), the position written, the
 *  spot let go and the deadline dropped, 'offstage'. Active again by then (the guard): it slides back out instead. */
function endSlide(loop: LoopRun, robotId: string, hidden: Vec2): void {
  const robot = robotOf(loop, robotId);
  const slide = getTimeline(`slide-${robotId}`);
  if (!robot) return;
  if (robot.docking === DockingState.Active && slide) {
    slideBack(loop, robotId, slide);
    return;
  }
  const el = bodyOf(robotId);
  if (el) place(el, { x: hidden.x, y: hidden.y, autoAlpha: 0 });
  loop.spots.delete(robotId);
  loop.lastBarAt.delete(robotId);
  write(loop, robotId, { activity: 'offstage', position: hidden });
}

/** Back out from where the slide is: its end unhooked, it reverses, and at the reverse's end it is killed (so a later
 *  hide starts a fresh one), the spot let go and the robot decides from where it held. Already reversing, the same
 *  again (GSAP's reverse() sets the direction, it does not toggle it). */
function slideBack(loop: LoopRun, robotId: string, slide: gsap.core.Timeline): void {
  slide.eventCallback('onComplete', null);
  slide.eventCallback(
    'onReverseComplete',
    live(loop, () => {
      killTimeline(`slide-${robotId}`);
      loop.spots.delete(robotId);
      const here = robotOf(loop, robotId);
      if (here) resume(loop, settle(loop, here));
    }),
  );
  slide.reverse();
}

/**
 * The slide out (spec §1.6), keyed `slide-${robotId}` in the `'world'` scope. Its first site, chosen from where it hid
 * (`chooseNextSite` among the ready sites: it comes out in the site's row, so no switch point is asked), is held from
 * here (§7.1 A15) and its job written, as transit does; its spot is the one from that site's park, in that row, with the
 * others' spots taken, held until the slide ends. The row is written and set, then the body is placed at `hidden` and
 * shown (§7.1 A8: only where it is covered), 'emerging', and slides `hidden` → `short` over `seconds` on sine.out (it
 * comes to rest in view). With no body, the same time on a stand-in. Its end is endSlideOut. No ready site (§7.2 Q4):
 * the same toward the nearest site's park, ready or not, with nothing held and no job written; the robot is headed for
 * that site (`headedFor`). A world with no site at all: nothing.
 */
function slideOut(loop: LoopRun, robot: Robot, seconds: number): void {
  const t = loop.now();
  const choice = chooseAmong(loop, robot, [...loop.sites.values()], (s) => isReady(loop, s.id, t));
  const site = choice ? loop.sites.get(choice.siteId)! : nearestSite(loop, robot);
  if (!site) return;
  const row = layerOf(site);
  const found = planFromPark(loop, robot, site);
  const { hidden, short } = found.spot;
  if (choice) loop.siteState.set(site.id, { heldBy: robot.id, readyAt: 0 }); // readyAt is set on release
  else loop.headedFor.set(robot.id, site);
  hold(loop, robot.id, found, row);
  const given = choice ? { siteId: site.id, job: choice.job } : {};
  write(loop, robot.id, { activity: 'emerging', ...given, layer: row, position: hidden });
  placeRow(robot, rowScale(row));
  const done = live(loop, () => endSlideOut(loop, robot.id, site, short));
  const el = bodyOf(robot.id);
  if (el) place(el, { x: hidden.x, y: hidden.y, autoAlpha: 1 });
  const tl = el
    ? gsap.timeline({ paused: true, onComplete: done }).fromTo(
      el,
      { x: hidden.x, y: hidden.y },
      { x: short.x, y: short.y, duration: seconds, ease: 'sine.out' },
    )
    : timed(seconds, done);
  setTimeline(`slide-${robot.id}`, tl, 'world');
  tl.play();
}

/** The slide out's end: at rest at `short`, the spot let go. Active by then, it sets off (setOff); still Undocking, it
 *  waits there, 'emerging', and the 'active' seam sends it (sendOut). */
function endSlideOut(loop: LoopRun, robotId: string, site: WorkSite, short: Vec2): void {
  loop.spots.delete(robotId);
  write(loop, robotId, { position: short });
  const robot = robotOf(loop, robotId);
  if (robot?.docking === DockingState.Active) setOff(loop, robot, site);
}

/** Off from a slide out to `site`: headed for it with nothing held (`headedFor`), a swim to its park in its row,
 *  'transit' with no site, and the decision there (a site come ready, else a wait: §1.6 step 1); else to its held site
 *  (transit's leg). */
function setOff(loop: LoopRun, robot: Robot, site: WorkSite): void {
  if (!loop.headedFor.delete(robot.id)) {
    transit(loop, robot, site, robot.job);
    return;
  }
  write(loop, robot.id, { activity: 'transit' });
  const park = positionForCentre(site.park, getRobotGem(robot.gemSeed));
  legTo(loop, robot, park, layerOf(site), () => next(robot.id));
}

/** The missed cue (spec §1.6, §7.1 A14): Active and still 'offstage' (a re-mount mid-bar, or an Undocking bar shorter
 *  than the slide could use). It slides out at once over half a bar — EXIT_FADE_MIN_STEPS sixteenths at the live tempo
 *  — then, Active at the slide's end, goes to work. Heard as it comes out: the engine's, not the loop's. A world with
 *  no site at all (a test fixture: jobCoverage.ts gives every real world sites) leaves it hidden, as slideOut does. */
function missedCue(loop: LoopRun, robot: Robot): void {
  slideOut(loop, robot, (EXIT_FADE_MIN_STEPS * 60) / useAudioStore.getState().bpm / 4);
}

/** 'active' for an 'emerging' robot. Mid-slide out: nothing, the slide's end sends it. Waiting at `short` after one,
 *  headed for a site or holding its first: off now (setOff). Out of a station by the arc (the old path, until Task 23):
 *  nothing, the arc's end decides. */
function sendOut(loop: LoopRun, robot: Robot): void {
  if (slideRunning(robot.id)) return;
  const headed = loop.headedFor.get(robot.id);
  if (headed) {
    setOff(loop, settle(loop, robot), headed);
    return;
  }
  if (!robot.siteId) return;
  const site = loop.sites.get(robot.siteId);
  if (site && loop.siteState.get(site.id)?.heldBy === robot.id) setOff(loop, settle(loop, robot), site);
}

/** Docked or Undocking: hidden at its station's port (the nearest free one if it has none), offstage. */
function hideAtStation(localeId: string, robot: Robot, stations: Station[]): void {
  const station = stations.find((s) => s.id === robot.stationId)
    ?? nearestFreeStation(robotCentre(robot, getRobotGem(robot.gemSeed)), stations, occupancy(robotsOf(localeId), robot.id));
  const position = station ? portPosition(station, robot) : robot.position;
  const el = bodyOf(robot.id);
  if (el) place(el, { x: position.x, y: position.y, autoAlpha: 0 });
  placeRow(robot, 1);
  // Stations are in the front row. Hidden, so the slot change shows nothing.
  const layer = rowOfRobot(robot) === 'background' ? { layer: 'foreground' as const } : {};
  run?.lastBarAt.delete(robot.id);
  writeTo(localeId, robot.id, { activity: 'offstage', position, ...layer, ...(station ? { stationId: station.id } : {}) });
}

// ========================================
// DECISIONS
// ========================================
/** A site `chooseSite` picked: the site, its job, and the switch point of the leg to it when it is in the other row. */
interface Choice {
  site: WorkSite;
  job: Robot['job'];
  point?: Vec2;
}

/** `chooseNextSite` (its variety and keep-your-job rules) among `sites`, those `ready` accepts offered as ready. */
function chooseAmong(loop: LoopRun, robot: Robot, sites: WorkSite[], ready: (site: WorkSite) => boolean) {
  return chooseNextSite({
    robot: { id: robot.id, job: robot.job, centre: robotCentre(robot, getRobotGem(robot.gemSeed)) },
    sites: sites.map((s) => ({ id: s.id, jobs: s.jobs, park: s.park, ready: ready(s) })),
    heldJobs: heldJobs(robotsOf(loop.localeId), robot.id),
    rand: loop.rand,
  });
}

/** The site whose park is nearest the robot's centre, ready or not (ties to the earlier, as chooseNextSite's nearest).
 *  Null in a world with no site. */
function nearestSite(loop: LoopRun, robot: Robot): WorkSite | null {
  const centre = robotCentre(robot, getRobotGem(robot.gemSeed));
  let best: WorkSite | null = null;
  let bestDistance = Infinity;
  for (const site of loop.sites.values()) {
    const d = Math.hypot(site.park.x - centre.x, site.park.y - centre.y);
    if (d < bestDistance) {
      best = site;
      bestDistance = d;
    }
  }
  return best;
}

/** A ready site among those the robot can reach (an Active robot's choice: no fit, no search). Null when none is. */
function chooseSite(loop: LoopRun, robot: Robot): Choice | null {
  const t = loop.now();
  const points = new Map<string, Vec2>();
  const choice = chooseAmong(loop, robot, [...loop.sites.values()], (s) => isReady(loop, s.id, t) && reachable(loop, robot, s, points));
  return choice && { site: loop.sites.get(choice.siteId)!, job: choice.job, point: points.get(choice.siteId) };
}

/**
 * A Recalled robot's job, with `left` seconds to its deadline (spec §1.4, the lazy search ruled 2026-12-25). Its
 * candidates, worked out once (the switch points with them): the ready sites it can reach whose swim and job fit in
 * `left`, with no search. A site is chosen among them, and it alone is searched from its park with the other robots'
 * spots taken: if the swim, the job and that trip fit, with no slack (§7.1 A5), the robot holds that spot, its planned
 * spot, and swims to the site: true. If not, the site is dropped and the choice made again among the rest. At most one
 * pass per candidate, so no site is searched twice and the decision ends; false with none left, and nothing done.
 */
function takeJobThatFits(loop: LoopRun, robot: Robot, left: number): boolean {
  const t = loop.now();
  const job = jobDuration(useAudioStore.getState().bpm);
  const points = new Map<string, Vec2>();
  const candidates = [...loop.sites.values()].filter((s) =>
    isReady(loop, s.id, t) && reachable(loop, robot, s, points) && swimSeconds(robot, s, points.get(s.id)) + job <= left);
  const dropped = new Set<string>();
  for (let pass = 0; pass < candidates.length; pass++) {
    const choice = chooseAmong(loop, robot, candidates, (s) => !dropped.has(s.id));
    if (!choice) return false;
    const site = loop.sites.get(choice.siteId)!;
    const point = points.get(site.id);
    const plan = planFromPark(loop, robot, site);
    const park = positionForCentre(site.park, getRobotGem(robot.gemSeed));
    if (swimSeconds(robot, site, point) + job + tripTo(plan, park) <= left) {
      hold(loop, robot.id, plan, layerOf(site));
      transit(loop, robot, site, choice.job, point);
      return true;
    }
    dropped.add(site.id);
  }
  return false;
}

/**
 * The decision for a robot that isn't Active (spec §1.4), from wherever it is. Recalled with its deadline (lastBarAt:
 * the cue tick before its last bar) still ahead: a job if one fits (takeJobThatFits), else a bob while the trip from
 * here fits in the time left, cut so the last one ends when it is time to go (spec §7.1 A4), holding the spot that
 * search found (its planned spot), else leave now on the same search. Recalled and not yet told its deadline: one bob,
 * then decide again. Past its deadline, or Docked or Undocking and still in view (late): leave now.
 */
function goOrWait(loop: LoopRun, robot: Robot): void {
  if (robot.docking !== DockingState.Recalled) {
    leave(loop, robot);
    return;
  }
  const lastBarAt = loop.lastBarAt.get(robot.id);
  if (lastBarAt === undefined) {
    wait(loop, robot);
    return;
  }
  const left = lastBarAt - loop.now();
  if (left <= 0) {
    leave(loop, robot);
    return;
  }
  if (takeJobThatFits(loop, robot, left)) return;
  const found = searchFrom(loop, robot);
  const trip = tripTo(found, robot.position);
  if (left - trip > SLACK_EPSILON) {
    hold(loop, robot.id, found, rowOfRobot(robot));
    wait(loop, robot, Math.min(WAIT_RETRY_SECONDS, left - trip));
    return;
  }
  leave(loop, robot, found);
}

/** The decision, from wherever the robot is: if it isn't Active, leave or wait (goOrWait), else a site or a wait. */
function resume(loop: LoopRun, robot: Robot): void {
  if (robot.docking !== DockingState.Active) {
    goOrWait(loop, robot);
    return;
  }
  const choice = chooseSite(loop, robot);
  if (choice) transit(loop, robot, choice.site, choice.job, choice.point);
  else wait(loop, robot);
}

/**
 * Take over a mounted robot from scratch: its legs are dropped and its site, its spot and the site it was headed for
 * given up, then it is hidden in its station (Docked/Undocking), exits it ('emerging', or 'offstage' but Active), or is
 * shown at full size and decides from where its body is.
 */
function adopt(loop: LoopRun, robot: Robot): void {
  killLegs(robot.id);
  abandonSites(loop, robot.id);
  loop.spots.delete(robot.id);
  loop.headedFor.delete(robot.id);
  const current = robotOf(loop, robot.id) ?? robot;
  if (isDockedOrUndocking(current)) {
    hideAtStation(loop.localeId, current, loop.stations);
    return;
  }
  // Its row's scale, whatever a cut-off leg left it at (a leave stays in its row; the station paths are front-row: 1).
  placeRow(current, rowScale(rowOfRobot(current)));
  if (current.activity === 'emerging' || current.activity === 'offstage') {
    exitStation(loop, current);
    return;
  }
  const el = bodyOf(current.id);
  if (el) place(el, { autoAlpha: 1, scale: 1 });
  resume(loop, settle(loop, current));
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
    sites: eligibleSites(localeId, options.backHosts ?? BACK_HOSTS_ENABLED),
    midground: getMidgroundSilhouettes(localeId),
    siteState: new Map(),
    stations: getStations(localeId),
    baseNow,
    // Frozen at the pause's start while paused; otherwise wall time less every paused span.
    now: () => (pauseAtBase ?? baseNow()) - pausedSeconds,
    rand: options.rand ?? Alea(`${localeId}:work`),
    lastBarAt: new Map(),
    cover: { foreground: getRowCover(localeId, 'foreground'), background: getRowCover(localeId, 'background') },
    spots: new Map(),
    headedFor: new Map(),
  };
  run = loop;
  for (const robot of robotsOf(localeId)) {
    if (bodyOf(robot.id)) adopt(loop, robot);
  }
}

/**
 * Stop the loop: every `work-*`, `swim-*`, `bob-wait-*`, `station-*`, `slide-*` and `dissolve-*` timeline
 * is killed and the site state, spots and last-bar deadlines cleared (they go with the run). A job in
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
 * The loop's decision point for a robot, called as each leg ends. Leaving or hiding: the leg
 * in flight decides, so nothing. Offstage: the missed cue if it's Active again. Otherwise, if it isn't
 * Active, leave or wait (goOrWait), else a ready site (`chooseNextSite`) or a wait.
 */
export function next(robotId: string): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot) return;
  if (robot.activity === 'leaving' || robot.activity === 'hiding') return;
  if (robot.activity === 'offstage') {
    if (robot.docking === DockingState.Active) missedCue(loop, robot);
    return;
  }
  resume(loop, robot);
}

/**
 * The slide behind cover (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, §1.5), called by the stage cues on the sixteenth that
 * starts the robot's fade, with the seconds until the fade is heard to end: `short` → `hidden` over `seconds`, ending
 * in `'offstage'` (or back out if the robot is Active by then). A no-op unless the loop is running, the robot is one of
 * its locale's, `'hiding'`, and has no slide under way.
 */
export function hideOnBar(robotId: string, seconds: number): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot || robot.activity !== 'hiding' || slideRunning(robotId)) return;
  slideIn(loop, robot, seconds);
}

/**
 * The slide out (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6), with the seconds until the robot's entrance is heard: its first
 * site held, shown at `hidden` behind cover or past the edge, `hidden` → `short` over `seconds`, then to work once it is
 * Active. A no-op unless the loop is running, the robot is one of its locale's, Undocking and `'offstage'` (so not
 * already emerging). Called by the stage cue tick (stageCues.ts, Task 20).
 */
export function emergeOnBar(robotId: string, seconds: number): void {
  const loop = run;
  if (!loop) return;
  const robot = robotOf(loop, robotId);
  if (!robot || robot.docking !== DockingState.Undocking || robot.activity !== 'offstage') return;
  slideOut(loop, robot, seconds);
}

/**
 * The seconds until the cue tick before a Recalled robot's last bar runs (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, §1.5
 * step 1): a robot just short of cover by then is 'hiding' when the last bar's own tick starts its whole-bar fade. Told
 * by the stage cue tick every sixteenth: kept as a deadline on the loop's own clock (`now() + seconds`), each call
 * overwriting the last, so a tempo change reaches it on the next sixteenth and a pause moves it with the clock. The loop
 * reads no transport. Dropped at 'active', at 'offstage' and on stop. A no-op with no loop running.
 */
export function lastBarIn(robotId: string, seconds: number): void {
  run?.lastBarAt.set(robotId, run.now() + seconds);
}

/** A robot's last-bar deadline on the loop's clock (lastBarIn), for tests. Undefined if none, or with no loop. */
export function getLastBarAt(robotId: string): number | undefined {
  return run?.lastBarAt.get(robotId);
}

/** The cover spot a robot holds (a leave, or a Recalled robot's planned spot), for tests. Undefined if none (an edge, or
 *  nothing held), or with no loop. */
export function getHeldSpot(robotId: string): HideSpot | undefined {
  const kept = run?.spots.get(robotId);
  return kept?.box ? kept.spot : undefined;
}

/**
 * The lifecycle tick's visual seam (spec §1.7), called after the tick's own store writes.
 * `'recalled'`: nothing on the spot (spec §1.4, §7.1 A18) — a swim swims on, a job, a bob or an
 * exit finishes, and the next decision (goOrWait) waits or leaves. `'active'`: offstage, the missed cue (missedCue);
 * emerging, it is sent on (sendOut); leaving, it turns back (its spot let go) and goes to work; hiding, it turns back
 * where it holds — at once while it holds there, else the slide reverses and it resumes at the reverse's end
 * (turnBackAtCover); bobbing, swimming to a job or working, its planned spot is let go and the leg goes on.
 * `'docked'`: nothing — the slide ends in 'offstage' on its own.
 */
export function onLifecycleChange(localeId: string, robotId: string, to: LifecycleChange): void {
  const loop = run;
  if (!loop || loop.localeId !== localeId) return;
  const robot = robotOf(loop, robotId);
  if (!robot) return;

  if (to === 'active') {
    loop.lastBarAt.delete(robotId);
    if (robot.activity === 'offstage') {
      missedCue(loop, robot);
    } else if (robot.activity === 'leaving') {
      dropLeg(robotId);
      loop.spots.delete(robotId);
      resume(loop, settle(loop, robot));
    } else if (robot.activity === 'hiding') {
      turnBackAtCover(loop, robot);
    } else if (robot.activity === 'emerging') {
      sendOut(loop, robot);
    } else if (robot.activity && PLANNING.has(robot.activity)) {
      loop.spots.delete(robotId); // its planned spot (spec §1.4); the leg, job or bob goes on
    }
  }
}

/**
 * Active again before it is hidden (spec §1.4 "Turn-back"). Holding at `short`, it resumes at once, its spot let go.
 * Mid-slide, the slide backs out from where it is and the robot resumes at the reverse's end (slideBack). The volume's
 * return is the engine's (landOnActive → cancelExitFade).
 */
function turnBackAtCover(loop: LoopRun, robot: Robot): void {
  const slide = getTimeline(`slide-${robot.id}`);
  if (!slideRunning(robot.id) || !slide) {
    loop.spots.delete(robot.id);
    resume(loop, settle(loop, robot));
    return;
  }
  slideBack(loop, robot.id, slide);
}

/**
 * A world-context robot body has mounted (Robot.tsx) — a real mount: a row switch no longer
 * re-mounts (Phase 53 Task 14). With the loop running for its locale, the loop adopts it. With none
 * yet (a power-on), Docked and Undocking robots are hidden at their station and emerging or offstage
 * ones hidden in place, so nothing shows for a frame before startWorkLoop adopts them.
 */
export function onRobotMounted(localeId: string, robotId: string): void {
  const robot = useLocaleStore.getState().getRobotById(localeId, robotId);
  if (!robot) return;
  if (run) {
    if (run.localeId !== localeId) return;
    adopt(run, robot);
    return;
  }
  if (isDockedOrUndocking(robot)) {
    hideAtStation(localeId, robot, getStations(localeId));
  } else if (robot.activity === 'emerging' || robot.activity === 'offstage') {
    const el = bodyOf(robotId);
    if (el) place(el, { autoAlpha: 0 });
  }
}

/** A site's runtime state, for tests and diagnostics. Undefined if never taken this run. */
export function getSiteState(siteId: string): Readonly<SiteSlot> | undefined {
  return run?.siteState.get(siteId);
}

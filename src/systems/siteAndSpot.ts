// ========================================
// siteAndSpot (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.6, §1.13; roadmap 107 Task 24a, cut to this in Task 24n)
// ========================================
// The work loop's two choices, worked out from what it hands them (its Ground: the run's sites and their state, the
// cover, the held spots, the clock and the roster): where a robot works next, and where it goes out of sight.
//
// The site (chooseSite, chooseAmong: chooseNextSite over the sites that are ready, isReady), with a site's reach
// (switchPointFor: a layer switch point, layerSwitch.ts). The spot (searchFrom for the swim off, planFromPark for the
// slide out, heldSpot for what the loop keeps) over the robot's box at its body scale (bodyScaleOf), and where the slide
// out comes to rest (slideRest, §1.14 step 3); the slide out's site and spot together (chooseSlideOut, Task 26); and
// the stop-off it heads for before its first job (stopOff, §1.16). The robot's row and its park at a site are
// workSites.ts's (rowOfRobot, rowScale, parkOf).
//
// It reads only its Ground and draws from `ground.rand` (chooseNextSite's seeded stream); nothing here starts a leg,
// writes the store or reads the scene: it answers, and workLoop.ts holds the spot and starts the leg. It imports nothing
// from workLoop.ts.

// ========================================
// IMPORTS
// ========================================
import { chooseNextSite, heldJobs, nearest, type HeldJobsRobot } from './siteChoice';
import { layerOf, parkOf, rowOfRobot, rowScale, type RobotLayer, type WorkSite } from './workSites';
import { findHideSpot, type HideSpot, type RowCover } from './cover';
import { findLayerSwitchPoint, robotBoxAt } from '../animation/layerSwitch';
import { positionForCentre, robotCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { getRobotGem } from '../components/robot/gem/polygon';
import { bodyShapeFromAdsr, calculateBodyScale } from '../components/robot/robotVisualHelpers';
import { LEAVE_BAND, SLIDE_OUT_REACH_MAX, SLIDE_OUT_STOP_MARGIN, SLIDE_OUT_STOP_REACH, SWIM_SPEED, WORLD_WIDTH } from '../constants';
import type { Box } from '../types/Box';
import type { JobType, Robot } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';

// ========================================
// TYPES
// ========================================
/** A site's runtime state: who holds it, and when its rest runs out. */
export interface SiteSlot {
  heldBy?: string;
  readyAt: number;
}

/** A robot's kept spot and the row it is in. A cover spot carries its box at `hidden` in scene units and is held: the
 *  box is what the search takes for the other robots in the same row (spec §7.1 A13). The edge carries none. */
export interface HeldSpot {
  spot: HideSpot;
  row: RobotLayer;
  box?: Box;
}

/** A spot search's answer and the box (relative to the robot's position) it placed. */
export interface Found {
  spot: HideSpot;
  box: Box;
}

/** A site chosen: the site, its job, and the switch point of the leg to it when it is in the other row. */
export interface Choice {
  site: WorkSite;
  job: Robot['job'];
  point?: Vec2;
}

/** What a choice reads of the robot it is made for: its id and job, where it is and in which row, and what its box is
 *  drawn from (its gem seed and the audio its body scale reads). A whole Robot is one; the loop sim's robots carry no
 *  more (roadmap 107 Task 25). */
export type LoopRobot = Pick<Robot, 'id' | 'job' | 'position' | 'layer' | 'gemSeed' | 'audioAttributes' | 'octaveRange'>;

/** What the loop hands a choice: read only, read at the moment it is made. */
export interface Ground {
  /** Every eligible work site in the world, by actor id. */
  sites: ReadonlyMap<string, WorkSite>;
  siteState: ReadonlyMap<string, SiteSlot>;
  /** Everything solid between the robot layers — what a layer switch must stay clear of. */
  midground: readonly Box[];
  /** What is solid in front of each robot row (cover.ts). */
  cover: Readonly<Record<RobotLayer, RowCover>>;
  /** Each robot's kept spot, by robot id. */
  spots: ReadonlyMap<string, HeldSpot>;
  /** The loop's clock, in seconds. */
  now: () => number;
  /** A uniform [0, 1) draw for chooseNextSite. */
  rand: () => number;
  /** The world's roster: what the variety rule and the held spots read of each robot. */
  robots: readonly HeldJobsRobot[];
}

// ========================================
// THE ROBOT'S BOX
// ========================================
/** The body-scale dial RobotBody's audio memo computes. */
export function bodyScaleOf(robot: Pick<Robot, 'audioAttributes' | 'octaveRange'>): number {
  const octaveRange = robot.audioAttributes.octaveRange ?? robot.octaveRange;
  return calculateBodyScale(octaveRange, bodyShapeFromAdsr(robot.audioAttributes.adsr).scale);
}

/** The robot's drawn box relative to its position, at its body scale and row `row`'s (its own by default; spec §1.3):
 *  what the spot search places. Read when the spot is chosen (spec §7.1 A11). */
function hideBoxOf(robot: LoopRobot, row: RobotLayer = rowOfRobot(robot)): Box {
  return robotBoxAt(getRobotGem(robot.gemSeed), bodyScaleOf(robot) * rowScale(row));
}

// ========================================
// SITES
// ========================================
/** Whether the site is free at `t`: held by nobody, and its rest run out (a site never held is ready). */
export function isReady(ground: Ground, siteId: string, t: number): boolean {
  const slot = ground.siteState.get(siteId);
  return !slot || (!slot.heldBy && t >= slot.readyAt);
}

/** The robot's switch point toward `destination` (a robot position), clear of `midground`, or null (layerSwitch.ts). */
export function switchPointFor(robot: LoopRobot, destination: Vec2, midground: readonly Box[]): Vec2 | null {
  const gem = getRobotGem(robot.gemSeed);
  return findLayerSwitchPoint(robot.position, destination, robotBoxAt(gem, bodyScaleOf(robot)), midground);
}

/**
 * Whether the robot can reach the site: in its own layer always; in the other only when the leg
 * to its park has a layer switch point (spec §1.10) — none, and the site is skipped this decision.
 * A found point goes in `points`, so the leg uses the decision's answer.
 */
function reachable(ground: Ground, robot: LoopRobot, site: WorkSite, points: Map<string, Vec2>): boolean {
  if (layerOf(site) === rowOfRobot(robot)) return true;
  const point = switchPointFor(robot, parkOf(robot, site), ground.midground);
  if (point) points.set(site.id, point);
  return point !== null;
}

/** `chooseNextSite` (its variety and keep-your-job rules) among `sites`, those `ready` accepts offered as ready. */
export function chooseAmong(ground: Ground, robot: LoopRobot, sites: WorkSite[], ready: (site: WorkSite) => boolean) {
  return chooseNextSite({
    robot: { id: robot.id, job: robot.job, centre: robotCentre(robot, getRobotGem(robot.gemSeed)) },
    sites: sites.map((s) => ({ id: s.id, jobs: s.jobs, park: s.park, ready: ready(s) })),
    heldJobs: heldJobs(ground.robots, robot.id),
    rand: ground.rand,
  });
}

/** A ready site among those the robot can reach (an Active robot's choice: no fit, no search). Null when none is. */
export function chooseSite(ground: Ground, robot: LoopRobot): Choice | null {
  const t = ground.now();
  const points = new Map<string, Vec2>();
  const choice = chooseAmong(ground, robot, [...ground.sites.values()], (s) => isReady(ground, s.id, t) && reachable(ground, robot, s, points));
  return choice && { site: ground.sites.get(choice.siteId)!, job: choice.job, point: points.get(choice.siteId) };
}

// ========================================
// SPOTS
// ========================================
/** The boxes the spots held by robots other than `selfId` in row `row` cover (spec §1.4: the search's `taken`). Each
 *  held spot's own row counts, not the row its robot is in now (one swimming to a site in the other row holds its
 *  spot there). A robot gone from the roster holds nothing. */
function takenIn(ground: Ground, row: RobotLayer, selfId: string): Box[] {
  const taken: Box[] = [];
  for (const [id, held] of ground.spots) {
    if (id !== selfId && held.box && held.row === row && ground.robots.some((r) => r.id === id)) taken.push(held.box);
  }
  return taken;
}

/** The spot findHideSpot gives the robot in row `row` from `from` (a robot position), the other robots' spots in that row
 *  taken (its own, if any, is not); with `otherWay`, the nearest cover the other way when there is one (spec §1.14). */
function searchAt(ground: Ground, robot: LoopRobot, from: Vec2, row: RobotLayer, otherWay = false): Found {
  const box = hideBoxOf(robot, row);
  return { spot: findHideSpot(ground.cover[row], box, from, takenIn(ground, row, robot.id), otherWay), box };
}

/** The spot the robot leaves for from where it is, in its own row: the swim off's (spec §1.13 step 3). `otherWay` is
 *  the cue's draw, handed on by goHome (spec §1.14 step 4). */
export const searchFrom = (ground: Ground, robot: LoopRobot, otherWay = false): Found =>
  searchAt(ground, robot, robot.position, rowOfRobot(robot), otherWay);

/** The spot from `site`'s park, in the site's row, with the others' spots taken: where the slide out to that site starts
 *  and ends (spec §1.6). */
export const planFromPark = (ground: Ground, robot: LoopRobot, site: WorkSite): Found =>
  searchAt(ground, robot, parkOf(robot, site), layerOf(site));

/** Where a slide out comes to rest (spec §1.14 step 3): `reach × SLIDE_OUT_REACH_MAX` of the way from `spot.short`
 *  toward `toward` (the slide's aim: its stop-off, spec §1.16, or with none the site's park, planFromPark's `from`),
 *  pulled back along that line so the run past `short` is at most `max(0, runSeconds × SWIM_SPEED − |short −
 *  hidden|)`: the slide `hidden` → rest over `runSeconds` is never faster than a swim, unless `hidden` → `short`
 *  already was (it keeps `short`). `short` at the aim gives `short`. The line is not checked against cover past
 *  `short`, as no swim is. Pure: the loop and the sim share it. */
export function slideRest(spot: Pick<HideSpot, 'hidden' | 'short'>, toward: Vec2, reach: number, runSeconds: number): Vec2 {
  const { hidden, short } = spot;
  const dx = toward.x - short.x;
  const dy = toward.y - short.y;
  const length = Math.hypot(dx, dy);
  const cap = Math.max(0, runSeconds * SWIM_SPEED - Math.hypot(short.x - hidden.x, short.y - hidden.y));
  const past = Math.min(reach * SLIDE_OUT_REACH_MAX * length, cap);
  if (past === 0) return { x: short.x, y: short.y };
  return { x: short.x + (dx / length) * past, y: short.y + (dy / length) * past };
}

/** A slide out's stop-off, near its job (spec §1.16 step 2, amended 2026-12-29): the robot position whose centre is
 *  `to.x` of the way along `site.park.x ± SLIDE_OUT_STOP_REACH`, kept between SLIDE_OUT_STOP_MARGIN and WORLD_WIDTH −
 *  SLIDE_OUT_STOP_MARGIN, and `to.y` of the way along `site.park.y ± SLIDE_OUT_STOP_REACH`, kept at least
 *  SLIDE_OUT_STOP_MARGIN from the top and no lower than the lowest park among `sites` in `site`'s row (`site` among
 *  them), so it is never lower than where work happens. Not checked against cover, as no swim is. Pure: the loop and
 *  the sim share it. */
export function stopOff(robot: Pick<Robot, 'gemSeed'>, site: WorkSite, sites: Iterable<WorkSite>, to: { x: number; y: number }): Vec2 {
  const row = layerOf(site);
  const { park } = site;
  let bottom = park.y;
  for (const s of sites) if (layerOf(s) === row) bottom = Math.max(bottom, s.park.y);
  const left = Math.max(SLIDE_OUT_STOP_MARGIN, park.x - SLIDE_OUT_STOP_REACH);
  const right = Math.min(WORLD_WIDTH - SLIDE_OUT_STOP_MARGIN, park.x + SLIDE_OUT_STOP_REACH);
  const top = Math.max(SLIDE_OUT_STOP_MARGIN, park.y - SLIDE_OUT_STOP_REACH);
  const low = Math.min(bottom, park.y + SLIDE_OUT_STOP_REACH);
  return positionForCentre({ x: left + to.x * (right - left), y: top + to.y * (low - top) }, getRobotGem(robot.gemSeed));
}

/** A leave's band spot (spec §1.17 step 2): the robot position whose centre lies in the band of three strips LEAVE_BAND
 *  deep along the world's left, top and right, the side strips from the top down to the lowest park among `sites` in
 *  `row` (LEAVE_BAND when the row has none), so it is never lower than where work happens. `to.along` walks the band's
 *  length up the left strip from that bottom, across the top between the side strips and down the right; `to.depth` is
 *  how far in from that strip's edge, as a share of LEAVE_BAND. Not checked against cover, as no swim is. Pure: the loop
 *  and the sim share it. */
export function bandSpot(robot: Pick<Robot, 'gemSeed'>, row: RobotLayer, sites: Iterable<WorkSite>, to: LeaveTo): Vec2 {
  let bottom = -Infinity;
  for (const s of sites) if (layerOf(s) === row) bottom = Math.max(bottom, s.park.y);
  if (bottom === -Infinity) bottom = LEAVE_BAND;
  const top = WORLD_WIDTH - 2 * LEAVE_BAND;
  const s = to.along * (2 * bottom + top);
  const depth = to.depth * LEAVE_BAND;
  let centre: Vec2;
  if (s < bottom) centre = { x: depth, y: bottom - s };
  else if (s < bottom + top) centre = { x: LEAVE_BAND + (s - bottom), y: depth };
  else centre = { x: WORLD_WIDTH - depth, y: s - bottom - top };
  return positionForCentre(centre, getRobotGem(robot.gemSeed));
}

/** A leave's band spot draw (spec §1.17 step 1): `along` the band, then `depth` into it, each in [0, 1). */
export interface LeaveTo {
  along: number;
  depth: number;
}

/** A slide out's site and spot: the site it comes out toward, the job it takes there when that site was ready (held from
 *  the slide's start), null when none was (it is headed for the nearest site's park with nothing held), and the spot from
 *  that site's park. */
export interface SlideOutChoice {
  site: WorkSite;
  job: JobType | null;
  found: Found;
}

/** The site whose park is nearest the robot's centre, ready or not: siteChoice.ts's `nearest` over `sites`. Null when
 *  there is no site. The slide out's fallback and the loop's, when no site is ready. */
export function nearestPark(sites: Iterable<WorkSite>, robot: LoopRobot): WorkSite | null {
  return nearest(robotCentre(robot, getRobotGem(robot.gemSeed)), sites);
}

/** The slide out's site and spot (spec §1.6 steps 1 and 2, roadmap 107 Task 26), for the loop and the sim: a ready site
 *  by chooseAmong (ready at the ground's clock), else nearestPark (§7.2 Q4); then planFromPark. Null in a world with no
 *  site. */
export function chooseSlideOut(ground: Ground, robot: LoopRobot): SlideOutChoice | null {
  const t = ground.now();
  const choice = chooseAmong(ground, robot, [...ground.sites.values()], (s) => isReady(ground, s.id, t));
  const site = choice ? ground.sites.get(choice.siteId)! : nearestPark(ground.sites.values(), robot);
  if (!site) return null;
  return { site, job: choice ? choice.job : null, found: planFromPark(ground, robot, site) };
}

/** `found` as the robot's kept spot in row `row`: a cover one with its box at `hidden` (taken by the others' searches;
 *  spec §7.1 A13), the edge with none, never held. */
export function heldSpot(found: Found, row: RobotLayer): HeldSpot {
  const { spot, box } = found;
  const { hidden } = spot;
  return spot.kind === 'cover'
    ? { spot, row, box: { x0: hidden.x + box.x0, y0: hidden.y + box.y0, x1: hidden.x + box.x1, y1: hidden.y + box.y1 } }
    : { spot, row };
}

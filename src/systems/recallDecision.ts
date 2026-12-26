// ========================================
// recallDecision (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.4, roadmap 107 Task 24a)
// ========================================
// What a robot that isn't Active does next, worked out from what the work loop hands it (its Ground: the run's sites
// and their state, the cover, the held spots, the deadlines, the clock, the roster and the tempo). It reads only its
// Ground and draws from `ground.rand` (chooseNextSite's seeded stream); nothing here starts a leg, writes the store or
// reads the scene: it answers, and workLoop.ts holds the spot and starts the leg it names.
//
// The decision (goOrWait): Recalled with its deadline still ahead, a job if one fits (takeJobThatFits), else a bob
// while the trip from here fits, holding the spot that search found, else leave on the same search. Recalled with no
// deadline yet, one bob. Past its deadline, or Docked or Undocking, leave now. At a site's park, whether the job still
// fits (planOnArrival).
//
// Beside it, what the loop's other choices share with it: the robot's row and box, a site's readiness and reach (a
// layer switch point, layerSwitch.ts), and chooseNextSite's choice among sites (chooseAmong, chooseSite).
//
// It imports nothing from workLoop.ts.

// ========================================
// IMPORTS
// ========================================
import { chooseNextSite, heldJobs } from './siteChoice';
import { layerOf, type WorkSite } from './workSites';
import { findHideSpot, type HideSpot, type RowCover } from './cover';
import { findLayerSwitchPoint, robotBoxAt } from '../animation/layerSwitch';
import { jobDuration } from '../animation/jobMoves/jobDuration';
import { positionForCentre, robotCentre } from '../animation/jobMoves/sceneToOrbiterLocal';
import { getRobotGem } from '../components/robot/gem/polygon';
import { bodyShapeFromAdsr, calculateBodyScale } from '../components/robot/robotVisualHelpers';
import { BACK_LAYER_SCALE, LAYER_DISSOLVE_SECONDS, SWIM_SPEED, WAIT_RETRY_SECONDS } from '../constants';
import type { Box } from '../types/Box';
import { DockingState, type Robot } from '../types/Robot';
import type { Vec2 } from '../types/Vec2';

// ========================================
// TYPES
// ========================================
export type RobotLayer = NonNullable<Robot['layer']>;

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

/** A job that fits (takeJobThatFits): the choice, and the spot from its park, its planned spot. */
export interface FittingJob extends Choice {
  plan: Found;
}

/** What goOrWait says to do. `job`: hold `plan` in the site's row and swim to the site. `wait`: hold `hold` (when given)
 *  in the robot's row and bob for `seconds`. `leave`: leave for `found`. */
export type Decision =
  | { kind: 'job'; take: FittingJob }
  | { kind: 'wait'; seconds: number; hold?: Found }
  | { kind: 'leave'; found: Found };

/** What the loop hands a decision: read only, read at the moment it is made. */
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
  /** When the cue tick before each Recalled robot's last bar runs, on `now`'s clock, by robot id. */
  lastBarAt: ReadonlyMap<string, number>;
  /** The loop's clock, in seconds. */
  now: () => number;
  /** A uniform [0, 1) draw for chooseNextSite. */
  rand: () => number;
  /** The world's roster. */
  robots: readonly Robot[];
  /** The live tempo, for the job's length. */
  bpm: number;
  /** Whether a dissolve copy can fade for the robot: it has a body, and the dissolve layer is there. */
  canDissolve: (robotId: string) => boolean;
}

// ========================================
// CONSTANTS
// ========================================
/** Seconds of slack too few to bob for: what the last bob, cut to the slack, leaves of it is rounding, and a bob that
 *  short finishes inside GSAP's play() and decides again at once on an unmoved clock, without end. Leave instead
 *  (at most this early: spec §7.1 A4). */
const SLACK_EPSILON = 0.001;

// ========================================
// THE ROBOT'S ROW AND BOX
// ========================================
/** The robot row a robot is drawn in (OceanScene), unset meaning the front. */
export const rowOfRobot = (robot: Robot): RobotLayer => robot.layer ?? 'foreground';

/** A robot row's scale: the back row is drawn BACK_LAYER_SCALE smaller. */
export const rowScale = (layer: RobotLayer) => (layer === 'background' ? BACK_LAYER_SCALE : 1);

/** The body-scale dial RobotBody's audio memo computes. */
export function bodyScaleOf(robot: Robot): number {
  const octaveRange = robot.audioAttributes.octaveRange ?? robot.octaveRange;
  return calculateBodyScale(octaveRange, bodyShapeFromAdsr(robot.audioAttributes.adsr).scale);
}

/** The robot's drawn box relative to its position, at its body scale and row `row`'s (its own by default; spec §1.3):
 *  what the spot search places. Read when the spot is chosen (spec §7.1 A11). */
function hideBoxOf(robot: Robot, row: RobotLayer = rowOfRobot(robot)): Box {
  return robotBoxAt(getRobotGem(robot.gemSeed), bodyScaleOf(robot) * rowScale(row));
}

/** The robot's park at `site`: the robot position that centres it on the site's park. */
const parkOf = (robot: Robot, site: WorkSite) => positionForCentre(site.park, getRobotGem(robot.gemSeed));

// ========================================
// SITES
// ========================================
/** Whether the site is free at `t`: held by nobody, and its rest run out (a site never held is ready). */
export function isReady(ground: Ground, siteId: string, t: number): boolean {
  const slot = ground.siteState.get(siteId);
  return !slot || (!slot.heldBy && t >= slot.readyAt);
}

/** The robot's switch point toward `destination` (a robot position), clear of `midground`, or null (layerSwitch.ts). */
export function switchPointFor(robot: Robot, destination: Vec2, midground: readonly Box[]): Vec2 | null {
  const gem = getRobotGem(robot.gemSeed);
  return findLayerSwitchPoint(robot.position, destination, robotBoxAt(gem, bodyScaleOf(robot)), midground);
}

/**
 * Whether the robot can reach the site: in its own layer always; in the other only when the leg
 * to its park has a layer switch point (spec §1.10) — none, and the site is skipped this decision.
 * A found point goes in `points`, so the leg uses the decision's answer.
 */
function reachable(ground: Ground, robot: Robot, site: WorkSite, points: Map<string, Vec2>): boolean {
  if (layerOf(site) === rowOfRobot(robot)) return true;
  const point = switchPointFor(robot, parkOf(robot, site), ground.midground);
  if (point) points.set(site.id, point);
  return point !== null;
}

/** `chooseNextSite` (its variety and keep-your-job rules) among `sites`, those `ready` accepts offered as ready. */
export function chooseAmong(ground: Ground, robot: Robot, sites: WorkSite[], ready: (site: WorkSite) => boolean) {
  return chooseNextSite({
    robot: { id: robot.id, job: robot.job, centre: robotCentre(robot, getRobotGem(robot.gemSeed)) },
    sites: sites.map((s) => ({ id: s.id, jobs: s.jobs, park: s.park, ready: ready(s) })),
    heldJobs: heldJobs(ground.robots, robot.id),
    rand: ground.rand,
  });
}

/** A ready site among those the robot can reach (an Active robot's choice: no fit, no search). Null when none is. */
export function chooseSite(ground: Ground, robot: Robot): Choice | null {
  const t = ground.now();
  const points = new Map<string, Vec2>();
  const choice = chooseAmong(ground, robot, [...ground.sites.values()], (s) => isReady(ground, s.id, t) && reachable(ground, robot, s, points));
  return choice && { site: ground.sites.get(choice.siteId)!, job: choice.job, point: points.get(choice.siteId) };
}

// ========================================
// SPOTS
// ========================================
/** Whether the leg to `site` ends only once the front copy has faded in too (workLoop's intoFrontRow): back row to
 *  front, with a body and the dissolve layer to fade a copy over (without either, the dissolve ends at once). Task 17b. */
const waitsForFade = (ground: Ground, robot: Robot, site: WorkSite) =>
  rowOfRobot(robot) === 'background' && layerOf(site) === 'foreground' && ground.canDissolve(robot.id);

/** The leg to `site`'s park, in seconds: through `point`, the layer switch point, when the site is in the other row. A
 *  back-to-front leg's second swim takes at least the copy's fade, which it waits for (waitsForFade; Task 17b). */
function swimSeconds(ground: Ground, robot: Robot, site: WorkSite, point?: Vec2): number {
  const park = parkOf(robot, site);
  const via = point ?? park;
  const first = Math.hypot(via.x - robot.position.x, via.y - robot.position.y) / SWIM_SPEED;
  const second = Math.hypot(park.x - via.x, park.y - via.y) / SWIM_SPEED;
  return first + (waitsForFade(ground, robot, site) ? Math.max(second, LAYER_DISSOLVE_SECONDS) : second);
}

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
 *  taken (its own, if any, is not). */
function searchAt(ground: Ground, robot: Robot, from: Vec2, row: RobotLayer): Found {
  const box = hideBoxOf(robot, row);
  return { spot: findHideSpot(ground.cover[row], box, from, takenIn(ground, row, robot.id)), box };
}

/** The spot the robot would leave for from its body in its own row: where it would go now, and (its `short`) the trip
 *  from here (spec §1.4). */
export const searchFrom = (ground: Ground, robot: Robot): Found => searchAt(ground, robot, robot.position, rowOfRobot(robot));

/** The seconds from `from` to a search's `short` at SWIM_SPEED. */
const tripTo = (found: Found, from: Vec2) => Math.hypot(found.spot.short.x - from.x, found.spot.short.y - from.y) / SWIM_SPEED;

/** The spot from `site`'s park, in the site's row, with the others' spots taken: the job's planned spot. */
export const planFromPark = (ground: Ground, robot: Robot, site: WorkSite): Found =>
  searchAt(ground, robot, parkOf(robot, site), layerOf(site));

/** `found` as the robot's kept spot in row `row`: a cover one with its box at `hidden` (taken by the others' searches;
 *  spec §7.1 A13), the edge with none, never held. */
export function heldSpot(found: Found, row: RobotLayer): HeldSpot {
  const { spot, box } = found;
  const { hidden } = spot;
  return spot.kind === 'cover'
    ? { spot, row, box: { x0: hidden.x + box.x0, y0: hidden.y + box.y0, x1: hidden.x + box.x1, y1: hidden.y + box.y1 } }
    : { spot, row };
}

// ========================================
// THE DECISION
// ========================================
/**
 * For a robot that isn't Active, arrived at `site`'s park: the spot from the park with the others' spots taken, when the
 * job and the trip to it still fit before the robot's deadline (spec §1.4), else null. Always null Docked or Undocking
 * (late: it leaves), or Recalled and not yet told its deadline (it decides again, which bobs once: spec §7.1 A3).
 */
export function planOnArrival(ground: Ground, robot: Robot, site: WorkSite): Found | null {
  const lastBarAt = ground.lastBarAt.get(robot.id);
  if (robot.docking !== DockingState.Recalled || lastBarAt === undefined) return null;
  const plan = planFromPark(ground, robot, site);
  const job = jobDuration(ground.bpm);
  return job + tripTo(plan, robot.position) <= lastBarAt - ground.now() ? plan : null;
}

/**
 * A Recalled robot's job, with `left` seconds to its deadline (spec §1.4, the lazy search ruled 2026-12-25). Its
 * candidates, worked out once (the switch points with them): the ready sites it can reach whose swim and job fit in
 * `left`, with no search. A site is chosen among them, and it alone is searched from its park with the other robots'
 * spots taken: if the swim, the job and that trip fit, with no slack (§7.1 A5), that is the job, its spot the planned
 * spot. If not, the site is dropped and the choice made again among the rest. At most one pass per candidate, so no
 * site is searched twice and the decision ends; null with none left.
 */
function takeJobThatFits(ground: Ground, robot: Robot, left: number): FittingJob | null {
  const t = ground.now();
  const job = jobDuration(ground.bpm);
  const points = new Map<string, Vec2>();
  const candidates = [...ground.sites.values()].filter((s) =>
    isReady(ground, s.id, t) && reachable(ground, robot, s, points) && swimSeconds(ground, robot, s, points.get(s.id)) + job <= left);
  const dropped = new Set<string>();
  for (let pass = 0; pass < candidates.length; pass++) {
    const choice = chooseAmong(ground, robot, candidates, (s) => !dropped.has(s.id));
    if (!choice) return null;
    const site = ground.sites.get(choice.siteId)!;
    const point = points.get(site.id);
    const plan = planFromPark(ground, robot, site);
    if (swimSeconds(ground, robot, site, point) + job + tripTo(plan, parkOf(robot, site)) <= left) {
      return { site, job: choice.job, point, plan };
    }
    dropped.add(site.id);
  }
  return null;
}

/**
 * The decision for a robot that isn't Active (spec §1.4), from wherever it is. Recalled with its deadline (lastBarAt:
 * the cue tick before its last bar) still ahead: a job if one fits (takeJobThatFits), else a bob while the trip from
 * here fits in the time left, cut so the last one ends when it is time to go (spec §7.1 A4), holding the spot that
 * search found (its planned spot), else leave now on the same search. Recalled and not yet told its deadline: one bob,
 * then decide again. Past its deadline, or Docked or Undocking and still in view (late): leave now.
 */
export function goOrWait(ground: Ground, robot: Robot): Decision {
  if (robot.docking !== DockingState.Recalled) return { kind: 'leave', found: searchFrom(ground, robot) };
  const lastBarAt = ground.lastBarAt.get(robot.id);
  if (lastBarAt === undefined) return { kind: 'wait', seconds: WAIT_RETRY_SECONDS };
  const left = lastBarAt - ground.now();
  if (left <= 0) return { kind: 'leave', found: searchFrom(ground, robot) };
  const take = takeJobThatFits(ground, robot, left);
  if (take) return { kind: 'job', take };
  const found = searchFrom(ground, robot);
  const trip = tripTo(found, robot.position);
  if (left - trip > SLACK_EPSILON) return { kind: 'wait', seconds: Math.min(WAIT_RETRY_SECONDS, left - trip), hold: found };
  return { kind: 'leave', found };
}

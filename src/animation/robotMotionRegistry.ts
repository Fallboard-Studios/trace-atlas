// ========================================
// robotMotionRegistry (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.8, Phase 43)
// ========================================
// The work loop's only bridge to React-owned robot motion, keyed by robot id — the same shape as
// `utils/refs.ts`'s setRef/getRef/deleteRef. World-context `RobotBody`s register on mount and
// delete on unmount; cards and the detail avatar never register, so a lookup always means the
// robot drawn in the world. Three maps: the halo's arc decorator, the orbiter lock and the body's power handle
// (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4, Task 24h).
//
// Deletes take an optional owner: a delete only removes the entry if it is still that owner's,
// so an old mount's cleanup running after a new mount's register (a remount) can't strip the new one.
//
// (Phase 43 J4 kept a third thing here, a set of robots "layer switching", so the re-mount a row
// switch caused could be told from a real mount. A row switch is a write of `layer` now and
// re-mounts nothing — Phase 53 Task 15, docs/specs/PER_MOVER_COMPOSITOR_LAYERS.md §1.5 — so it is gone.)

// ========================================
// IMPORTS
// ========================================
import type { ArcDecorator } from '../components/robot/gem/useHaloMotion';

// ========================================
// TYPES
// ========================================
/** What `useOrbiterMotion` (world only) hands the work loop for a job. */
export interface OrbiterWork {
  /** Stops count-change hops and returns the shown orbiters' `.gem__orbiter-local` groups, at
   *  rest, in `cornerOrder`. */
  lock(): SVGGElement[];
  /** Clears the lock and catches the count up in one pass. */
  unlock(): void;
}

/** What `usePowerMotion` (world only) hands the work loop and the slide out: the body's power, 1 lit and 0 at the
 *  battery dim's deepest look (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4). */
export interface PowerHandle {
  /** Tweens to 0 over `seconds`, from where the body stands. */
  down(seconds: number): void;
  /** Tweens to 1 over `seconds`, from where the body stands. */
  up(seconds: number): void;
  /** Goes to `level` at once, stopping any tween. */
  set(level: number): void;
}

// ========================================
// STATE
// ========================================
const arcDecorators = new Map<string, ArcDecorator>();
const orbiterWork = new Map<string, OrbiterWork>();
const powerHandles = new Map<string, PowerHandle>();

// ========================================
// HELPERS
// ========================================
function deleteOwned<T>(map: Map<string, T>, robotId: string, owner?: T): void {
  if (owner !== undefined && map.get(robotId) !== owner) return;
  map.delete(robotId);
}

// ========================================
// EXPORTS
// ========================================
export function registerArcDecorator(robotId: string, decorate: ArcDecorator): void {
  arcDecorators.set(robotId, decorate);
}

export function getArcDecorator(robotId: string): ArcDecorator | undefined {
  return arcDecorators.get(robotId);
}

/** Removes the robot's decorator — only if it is still `owner`'s, when an owner is given. */
export function deleteArcDecorator(robotId: string, owner?: ArcDecorator): void {
  deleteOwned(arcDecorators, robotId, owner);
}

export function registerOrbiterWork(robotId: string, control: OrbiterWork): void {
  orbiterWork.set(robotId, control);
}

export function getOrbiterWork(robotId: string): OrbiterWork | undefined {
  return orbiterWork.get(robotId);
}

/** Removes the robot's orbiter control — only if it is still `owner`'s, when an owner is given. */
export function deleteOrbiterWork(robotId: string, owner?: OrbiterWork): void {
  deleteOwned(orbiterWork, robotId, owner);
}

export function registerPowerHandle(robotId: string, handle: PowerHandle): void {
  powerHandles.set(robotId, handle);
}

export function getPowerHandle(robotId: string): PowerHandle | undefined {
  return powerHandles.get(robotId);
}

/** Removes the robot's power handle — only if it is still `owner`'s, when an owner is given. */
export function deletePowerHandle(robotId: string, owner?: PowerHandle): void {
  deleteOwned(powerHandles, robotId, owner);
}

/** Clear every map (for testing/reset). */
export function clearRobotMotionRegistry(): void {
  arcDecorators.clear();
  orbiterWork.clear();
  powerHandles.clear();
}

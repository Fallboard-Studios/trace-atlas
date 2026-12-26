import { describe, it, expect, beforeEach, vi } from 'vitest';

import * as registry from './robotMotionRegistry';
import {
  registerArcDecorator,
  getArcDecorator,
  deleteArcDecorator,
  registerOrbiterWork,
  getOrbiterWork,
  deleteOrbiterWork,
  registerPowerHandle,
  getPowerHandle,
  deletePowerHandle,
  clearRobotMotionRegistry,
  type OrbiterWork,
  type PowerHandle,
} from './robotMotionRegistry';
import type { ArcDecorator } from '@/components/robot/gem/useHaloMotion';

// Spec §1.8 (docs/specs/ROBOT_JOBS_AND_STATIONS.md): the work loop reaches React-owned motion
// through this registry, by robot id, the way animation modules reach SVG refs through refs.ts.

const decorator = (): ArcDecorator => vi.fn();
const work = (): OrbiterWork => ({ lock: vi.fn(() => []), unlock: vi.fn() });
const power = (): PowerHandle => ({ down: vi.fn(), up: vi.fn(), set: vi.fn() });

describe('robotMotionRegistry — arc decorators', () => {
  beforeEach(() => clearRobotMotionRegistry());

  it('get returns what register stored, per robot id', () => {
    const a = decorator();
    const b = decorator();
    registerArcDecorator('r1', a);
    registerArcDecorator('r2', b);
    expect(getArcDecorator('r1')).toBe(a);
    expect(getArcDecorator('r2')).toBe(b);
  });

  it('an unregistered id returns undefined', () => {
    expect(getArcDecorator('nobody')).toBeUndefined();
  });

  it('delete removes the entry', () => {
    registerArcDecorator('r1', decorator());
    deleteArcDecorator('r1');
    expect(getArcDecorator('r1')).toBeUndefined();
  });

  it('a later register replaces the earlier one', () => {
    const a = decorator();
    const b = decorator();
    registerArcDecorator('r1', a);
    registerArcDecorator('r1', b);
    expect(getArcDecorator('r1')).toBe(b);
  });

  it('delete with an owner that is no longer registered leaves the newer entry alone (a stale unmount after a remount)', () => {
    const old = decorator();
    const next = decorator();
    registerArcDecorator('r1', old);
    registerArcDecorator('r1', next);
    deleteArcDecorator('r1', old);
    expect(getArcDecorator('r1')).toBe(next);
    deleteArcDecorator('r1', next);
    expect(getArcDecorator('r1')).toBeUndefined();
  });

  it('clearRobotMotionRegistry empties both maps', () => {
    registerArcDecorator('r1', decorator());
    registerOrbiterWork('r1', work());
    clearRobotMotionRegistry();
    expect(getArcDecorator('r1')).toBeUndefined();
    expect(getOrbiterWork('r1')).toBeUndefined();
  });
});

describe('robotMotionRegistry — orbiter work controls', () => {
  beforeEach(() => clearRobotMotionRegistry());

  it('get returns what register stored, per robot id', () => {
    const a = work();
    registerOrbiterWork('r1', a);
    expect(getOrbiterWork('r1')).toBe(a);
    expect(getOrbiterWork('r2')).toBeUndefined();
  });

  it('delete removes the entry; a stale owner leaves the newer entry alone', () => {
    const old = work();
    const next = work();
    registerOrbiterWork('r1', old);
    registerOrbiterWork('r1', next);
    deleteOrbiterWork('r1', old);
    expect(getOrbiterWork('r1')).toBe(next);
    deleteOrbiterWork('r1');
    expect(getOrbiterWork('r1')).toBeUndefined();
  });

  it('the two maps are independent — deleting a decorator keeps the same id’s orbiter work', () => {
    const w = work();
    registerArcDecorator('r1', decorator());
    registerOrbiterWork('r1', w);
    deleteArcDecorator('r1');
    expect(getOrbiterWork('r1')).toBe(w);
  });
});

// Phase 53 Task 15 (docs/specs/PER_MOVER_COMPOSITOR_LAYERS.md §1.5): a row switch no longer re-mounts
// the robot, so there is nothing to mark. The layerSwitching set and its three functions (Phase 43
// Task 34) are gone, and the registry is exactly its two maps.
describe('robotMotionRegistry — no layer-switch marks (Phase 53 Task 15)', () => {
  const REMOVED = ['markLayerSwitching', 'isLayerSwitching', 'clearLayerSwitching'];

  it('exports exactly the three maps\' functions and the reset (the power handle joined in Task 24h)', () => {
    expect(Object.keys(registry).sort()).toEqual([
      'clearRobotMotionRegistry',
      'deleteArcDecorator',
      'deleteOrbiterWork',
      'deletePowerHandle',
      'getArcDecorator',
      'getOrbiterWork',
      'getPowerHandle',
      'registerArcDecorator',
      'registerOrbiterWork',
      'registerPowerHandle',
    ]);
    for (const name of REMOVED) expect(registry).not.toHaveProperty(name);
  });

  it('clearRobotMotionRegistry clears every map', () => {
    registerArcDecorator('r1', decorator());
    registerOrbiterWork('r1', work());
    registerPowerHandle('r1', power());
    clearRobotMotionRegistry();
    expect(getArcDecorator('r1')).toBeUndefined();
    expect(getOrbiterWork('r1')).toBeUndefined();
    expect(getPowerHandle('r1')).toBeUndefined();
  });
});

// Task 24h (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4): the world body hands the work loop a power handle, as
// useOrbiterMotion hands it the orbiter lock.
describe('robotMotionRegistry — power handles (Task 24h)', () => {
  beforeEach(() => clearRobotMotionRegistry());

  it('a power handle registered for a robot is returned for it, and for no other robot', () => {
    const a = power();
    registerPowerHandle('r1', a);
    expect(getPowerHandle('r1')).toBe(a);
    expect(getPowerHandle('r2')).toBeUndefined();
  });

  it('delete (the unmount) removes it; a stale owner leaves the newer handle alone', () => {
    const old = power();
    const next = power();
    registerPowerHandle('r1', old);
    registerPowerHandle('r1', next);
    deletePowerHandle('r1', old);
    expect(getPowerHandle('r1')).toBe(next);
    deletePowerHandle('r1', next);
    expect(getPowerHandle('r1')).toBeUndefined();
  });

  it('the power map is independent of the other two', () => {
    const p = power();
    registerPowerHandle('r1', p);
    registerOrbiterWork('r1', work());
    deleteOrbiterWork('r1');
    expect(getPowerHandle('r1')).toBe(p);
  });
});

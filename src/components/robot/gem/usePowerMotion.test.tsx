// ========================================
// usePowerMotion — the world body's power handle (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4, Task 24h)
// ========================================
// Real GSAP. The power tween is driven by hand through its registered key (`power-${id}`), so no test waits on a
// frame. What is read is the two levels the tween writes on the body's root as CSS custom properties: the lights'
// share of their level and the facets' share of their contrast, which RobotGem's lights and facets read.
import { useRef, Profiler } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

vi.unmock('gsap');
// One GSAP, as in the built app (the real-GSAP useGSAP recipe).
gsap.registerPlugin(useGSAP);

import { usePowerMotion, powerDim, POWER_LIGHT_VAR, POWER_FACET_VAR } from './usePowerMotion';
import { RobotGem } from './RobotGem';
import { getRobotGem } from './polygon';
import { gemPalette } from './gemPalette';
import { orbiterPlan } from './orbiterMotion';
import { GEM_BATTERY_CONTRAST_FLOOR } from './gemShading';
import { computeBatteryDimOpacity } from '../robotVisualHelpers';
import { getTimeline, getTimelineScope, killAllTimelines, timelineMap } from '../../../animation/timelineMap';
import { clearRobotMotionRegistry, getPowerHandle, type PowerHandle } from '../../../animation/robotMotionRegistry';
import { useLocaleStore } from '../../../stores/localeStore';
import { useUIStore } from '../../../stores/uiStore';

// ========================================
// FIXTURES
// ========================================
const GEM_SEED = 20261004;
const GEM = getRobotGem(GEM_SEED);
const PLAN = orbiterPlan(GEM_SEED);
const PALETTE = gemPalette(GEM, '#41ad9f', 1, [1, 0.15], 20);
const KEY = 'power-r1';
/** The battery dim's deepest look: the lights' floor. */
const LIGHT_FLOOR = computeBatteryDimOpacity(0);

let renders = 0;

function Harness({ dimOpacity = 1, context = 'world', enabled = true, robotId = 'r1' }: {
  dimOpacity?: number;
  context?: 'world' | 'avatar';
  enabled?: boolean;
  robotId?: string;
}) {
  // A stable ref, as RobotBody's own, so a re-render does not re-run the registration.
  const ref = useRef<SVGGElement>(null);
  usePowerMotion({ root: ref, robotId, context, dimOpacity, enabled });
  return (
    <Profiler id="body" onRender={() => { renders += 1; }}>
      <svg>
        <RobotGem
          ref={ref}
          gem={GEM}
          palette={PALETTE}
          lightOpacity={0.7}
          scale={1}
          orbiters={{ size: 1, count: 1, cornerOrder: PLAN.cornerOrder, motion: true }}
          halo={{ color: '#41ad9f', gradientId: `halo-world-${robotId}` }}
          power
        />
      </svg>
    </Profiler>
  );
}

function root(container: HTMLElement): SVGGElement {
  const el = container.querySelector<SVGGElement>('g.gem');
  if (!el) throw new Error('no gem root');
  return el;
}

/** The two levels the tween last wrote; 1 each when it has written nothing (the vars' fallback). */
function levels(container: HTMLElement): { light: number; facets: number } {
  const read = (name: string) => {
    const v = root(container).style.getPropertyValue(name);
    return v === '' ? 1 : Number(v);
  };
  return { light: read(POWER_LIGHT_VAR), facets: read(POWER_FACET_VAR) };
}

function handle(id = 'r1'): PowerHandle {
  const h = getPowerHandle(id);
  if (!h) throw new Error(`no power handle for ${id}`);
  return h;
}

/** The registered power tween, moved to `progress` (1 = finished). */
function powerTo(progress: number): void {
  const tl = getTimeline(KEY);
  if (!tl) throw new Error('no power tween registered');
  act(() => {
    tl.progress(progress);
  });
}

// ========================================
// TESTS
// ========================================
describe('powerDim — the power dim and the battery dim combine as the deeper of the two', () => {
  it('lit (level 1) leaves the battery dim alone, whatever it is', () => {
    for (const dim of [1, 0.75, 0.5, 0.1]) expect(powerDim(1, dim)).toEqual({ light: 1, facets: 1 });
  });

  it('at the floor (level 0) with a full battery: the lights at the floor, the facets at the contrast floor', () => {
    const at = powerDim(0, 1);
    expect(at.light).toBeCloseTo(LIGHT_FLOOR, 10);
    expect(at.facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR, 10);
  });

  it('at the floor with a half-dim battery: only the rest of the way down is the power dim’s', () => {
    const at = powerDim(0, 0.5);
    expect(at.light).toBeCloseTo(LIGHT_FLOOR / 0.5, 10);
    expect(at.facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR / 0.5, 10);
  });

  it('at the battery’s deepest the power dim adds nothing, at any level', () => {
    for (const level of [0, 0.5, 1]) expect(powerDim(level, LIGHT_FLOOR)).toEqual({ light: 1, facets: 1 });
  });

  it('halfway down with a full battery: halfway between lit and the floor', () => {
    const at = powerDim(0.5, 1);
    expect(at.light).toBeCloseTo((1 + LIGHT_FLOOR) / 2, 10);
    expect(at.facets).toBeCloseTo((1 + GEM_BATTERY_CONTRAST_FLOOR) / 2, 10);
  });
});

describe('usePowerMotion — the world body’s power handle', () => {
  beforeEach(() => {
    killAllTimelines();
    clearRobotMotionRegistry();
    renders = 0;
  });

  afterEach(() => {
    cleanup();
    killAllTimelines();
    clearRobotMotionRegistry();
    vi.unstubAllGlobals();
  });

  it('a world body registers a handle under its robot id, lit to begin with', () => {
    const { container } = render(<Harness />);
    expect(getPowerHandle('r1')).toBeDefined();
    expect(levels(container)).toEqual({ light: 1, facets: 1 });
  });

  it('down(1) brings the lights to the floor and the facets to the contrast floor over 1 s, on power-${id}', () => {
    const { container } = render(<Harness />);
    act(() => handle().down(1));
    const tl = getTimeline(KEY);
    expect(tl?.duration()).toBeCloseTo(1, 5);
    // A world timeline: a power-off pauses it with the rest of the world.
    expect(getTimelineScope(KEY)).toBe('world');

    powerTo(0.5);
    const mid = levels(container);
    expect(mid.light).toBeLessThan(1);
    expect(mid.light).toBeGreaterThan(LIGHT_FLOOR);
    expect(mid.facets).toBeLessThan(1);
    expect(mid.facets).toBeGreaterThan(GEM_BATTERY_CONTRAST_FLOOR);

    powerTo(1);
    expect(levels(container).light).toBeCloseTo(LIGHT_FLOOR, 5);
    expect(levels(container).facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR, 5);
  });

  it('up(1) brings them back to lit over 1 s', () => {
    const { container } = render(<Harness />);
    act(() => handle().set(0));
    act(() => handle().up(1));
    expect(getTimeline(KEY)?.duration()).toBeCloseTo(1, 5);
    powerTo(1);
    expect(levels(container).light).toBeCloseTo(1, 5);
    expect(levels(container).facets).toBeCloseTo(1, 5);
  });

  it('a second call re-targets from where the body stands, not from either end', () => {
    const { container } = render(<Harness />);
    act(() => handle().down(1));
    powerTo(0.5);
    const mid = levels(container).light;
    act(() => handle().up(1));
    expect(levels(container).light).toBeCloseTo(mid, 5);
  });

  it('set(0) is immediate, with no tween, and stops one in flight', () => {
    const { container } = render(<Harness />);
    act(() => handle().down(1));
    powerTo(0.3);
    act(() => handle().set(0));
    expect(timelineMap.has(KEY)).toBe(false);
    expect(levels(container).light).toBeCloseTo(LIGHT_FLOOR, 5);
    expect(levels(container).facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR, 5);
    act(() => handle().set(1));
    expect(levels(container)).toEqual({ light: 1, facets: 1 });
  });

  it('the battery dim and the power dim combine as the deeper of the two, and a battery change while dark re-applies', () => {
    const { container, rerender } = render(<Harness dimOpacity={0.5} />);
    expect(levels(container)).toEqual({ light: 1, facets: 1 });
    act(() => handle().set(0));
    expect(levels(container).light).toBeCloseTo(LIGHT_FLOOR / 0.5, 5);
    expect(levels(container).facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR / 0.5, 5);

    rerender(<Harness dimOpacity={1} />);
    expect(levels(container).light).toBeCloseTo(LIGHT_FLOOR, 5);
    expect(levels(container).facets).toBeCloseTo(GEM_BATTERY_CONTRAST_FLOOR, 5);
  });

  it('the tween writes nothing to the store and renders nothing per frame', () => {
    const { container } = render(<Harness />);
    const rendersBefore = renders;
    const writes = vi.fn();
    const unsubLocale = useLocaleStore.subscribe(writes);
    const unsubUi = useUIStore.subscribe(writes);

    act(() => handle().down(1));
    for (const p of [0.1, 0.4, 0.7, 1]) powerTo(p);
    act(() => handle().up(1));
    powerTo(1);
    act(() => handle().set(0));
    unsubLocale();
    unsubUi();

    expect(writes).not.toHaveBeenCalled();
    expect(renders).toBe(rendersBefore);
    expect(levels(container).light).toBeCloseTo(LIGHT_FLOOR, 5);
  });

  it('reduced motion uses the same tween (it moves nothing)', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    render(<Harness />);
    act(() => handle().down(1));
    expect(getTimeline(KEY)?.duration()).toBeCloseTo(1, 5);
  });

  it('an avatar, or a card (disabled), registers nothing', () => {
    render(<Harness context="avatar" robotId="r-avatar" />);
    render(<Harness enabled={false} robotId="r-card" />);
    expect(getPowerHandle('r-avatar')).toBeUndefined();
    expect(getPowerHandle('r-card')).toBeUndefined();
  });

  it('unmount kills power-${id} and unregisters the handle', () => {
    const { unmount } = render(<Harness />);
    act(() => handle().down(1));
    expect(timelineMap.has(KEY)).toBe(true);
    unmount();
    expect(timelineMap.has(KEY)).toBe(false);
    expect(getPowerHandle('r1')).toBeUndefined();
  });
});

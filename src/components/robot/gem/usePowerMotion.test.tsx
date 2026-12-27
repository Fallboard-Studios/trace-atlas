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

import {
  usePowerMotion,
  powerDim,
  glowFlicker,
  POWER_LIGHT_VAR,
  POWER_FACET_VAR,
  POWER_GLOW_VAR,
  type GlowKeyframe,
} from './usePowerMotion';
import { GLOW_FLICKERS, GLOW_FLICKER_LOW, GLOW_FLICKER_MIN_SECONDS } from '../../../constants';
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

/** The glow's power level the handle last wrote; 1 when it has written nothing (the var's fallback). */
function glow(container: HTMLElement): number {
  const v = root(container).style.getPropertyValue(POWER_GLOW_VAR);
  return v === '' ? 1 : Number(v);
}

/** The dips of a flicker: every low but the last keyframe (a power-down's last step is to 0). */
function dips(keys: GlowKeyframe[]): { at: number; level: number; length: number }[] {
  const out: { at: number; level: number; length: number }[] = [];
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (keys[i].level >= GLOW_FLICKER_LOW) continue;
    const before = i === 0 ? 0 : keys[i - 1].at;
    out.push({ at: keys[i].at, level: keys[i].level, length: keys[i + 1].at - before });
  }
  return out;
}

/** Samples the registered power tween from 0 to 1 in `steps`, reading the glow and the lights at each. */
function sample(container: HTMLElement, steps = 200): { glow: number[]; light: number[] } {
  const glowAt: number[] = [];
  const lightAt: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    powerTo(i / steps);
    glowAt.push(glow(container));
    lightAt.push(levels(container).light);
  }
  return { glow: glowAt, light: lightAt };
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

describe('glowFlicker — the glow’s keyframes for a power window (spec §1.15 step 3)', () => {
  it('a 1 s window holds GLOW_FLICKERS (3) dips', () => {
    expect(GLOW_FLICKERS).toBe(3);
    for (const id of ['r1', 'r2', 'r3', 'r4']) {
      expect(dips(glowFlicker(id, 'down', 1))).toHaveLength(3);
      expect(dips(glowFlicker(id, 'up', 1))).toHaveLength(3);
    }
  });

  it('a short window holds fewer, and one too short for a dip holds none: a plain step to the target', () => {
    const short = 3 * GLOW_FLICKER_MIN_SECONDS;
    expect(dips(glowFlicker('r1', 'down', short)).length).toBeLessThan(3);
    expect(dips(glowFlicker('r1', 'down', short)).length).toBeGreaterThan(0);
    for (const seconds of [0, GLOW_FLICKER_MIN_SECONDS, 1.9 * GLOW_FLICKER_MIN_SECONDS]) {
      expect(glowFlicker('r1', 'down', seconds)).toEqual([{ at: seconds, level: 0 }]);
      expect(glowFlicker('r1', 'up', seconds)).toEqual([{ at: seconds, level: 1 }]);
    }
  });

  it('no dip is shorter than GLOW_FLICKER_MIN_SECONDS, and every low is under GLOW_FLICKER_LOW', () => {
    for (const seconds of [0.2, 0.3, 0.5, 1, 2, 5]) {
      for (const direction of ['down', 'up'] as const) {
        for (const id of ['r1', 'r2', 'r3', 'r4', 'r5']) {
          for (const dip of dips(glowFlicker(id, direction, seconds))) {
            expect(dip.length).toBeGreaterThanOrEqual(GLOW_FLICKER_MIN_SECONDS - 1e-9);
            expect(dip.level).toBeGreaterThanOrEqual(0);
            expect(dip.level).toBeLessThan(GLOW_FLICKER_LOW);
          }
        }
      }
    }
  });

  it('no one-second span holds more than three dips', () => {
    for (const seconds of [0.5, 1, 1.5, 3, 10]) {
      for (const direction of ['down', 'up'] as const) {
        for (const id of ['r1', 'r2', 'r3', 'r4', 'r5']) {
          const at = dips(glowFlicker(id, direction, seconds)).map((d) => d.at);
          for (let t = -1; t <= seconds; t += 0.01) {
            expect(at.filter((a) => a >= t && a <= t + 1).length).toBeLessThanOrEqual(3);
          }
        }
      }
    }
  });

  it('it ends on the target at exactly `seconds`, in time order', () => {
    for (const seconds of [0.3, 1, 2.5]) {
      const down = glowFlicker('r1', 'down', seconds);
      const up = glowFlicker('r1', 'up', seconds);
      expect(down[down.length - 1]).toEqual({ at: seconds, level: 0 });
      expect(up[up.length - 1]).toEqual({ at: seconds, level: 1 });
      for (const keys of [down, up]) {
        for (let i = 1; i < keys.length; i += 1) expect(keys[i].at).toBeGreaterThanOrEqual(keys[i - 1].at);
        expect(keys[0].at).toBeGreaterThan(0);
      }
    }
  });

  it('the same robot and direction flicker the same way; two robots, and down and up, apart', () => {
    expect(glowFlicker('r1', 'down', 1)).toEqual(glowFlicker('r1', 'down', 1));
    expect(glowFlicker('r1', 'up', 1)).toEqual(glowFlicker('r1', 'up', 1));
    expect(dips(glowFlicker('r1', 'down', 1))).not.toEqual(dips(glowFlicker('r2', 'down', 1)));
    const downAt = dips(glowFlicker('r1', 'down', 1)).map((d) => d.at);
    const upAt = dips(glowFlicker('r1', 'up', 1)).map((d) => d.at);
    expect(downAt).not.toEqual(upAt);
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

  it('down(1) flickers the glow, dipping and rising, to 0 at 1 s, while the body’s lights fall smoothly', () => {
    const { container } = render(<Harness />);
    act(() => handle().down(1));
    expect(getTimeline(KEY)?.duration()).toBeCloseTo(1, 5);
    const { glow: g, light } = sample(container);
    const end = g.length - 1;
    // It rises somewhere before the end: a dip came back.
    expect(g.slice(0, end).some((v, i) => i > 0 && v > g[i - 1] + 1e-6)).toBe(true);
    expect(Math.min(...g.slice(0, end))).toBeLessThan(GLOW_FLICKER_LOW);
    expect(g[end]).toBeCloseTo(0, 5);
    for (const v of g) {
      expect(v).toBeGreaterThanOrEqual(-1e-9);
      expect(v).toBeLessThanOrEqual(1 + 1e-9);
    }
    // The body never flickers: its lights only fall.
    for (let i = 1; i < light.length; i += 1) expect(light[i]).toBeLessThanOrEqual(light[i - 1] + 1e-9);
    expect(light[end]).toBeCloseTo(LIGHT_FLOOR, 5);
  });

  it('up(1) mirrors it: the glow flickers on to 1 at 1 s, while the lights rise smoothly', () => {
    const { container } = render(<Harness />);
    act(() => handle().set(0));
    act(() => handle().up(1));
    const { glow: g, light } = sample(container);
    const end = g.length - 1;
    // It falls somewhere on the way up: a dip.
    expect(g.slice(0, end).some((v, i) => i > 0 && v < g[i - 1] - 1e-6)).toBe(true);
    expect(g[end]).toBeCloseTo(1, 5);
    for (let i = 1; i < light.length; i += 1) expect(light[i]).toBeGreaterThanOrEqual(light[i - 1] - 1e-9);
    expect(light[end]).toBeCloseTo(1, 5);
  });

  it('under reduced motion the glow tweens with the body: it never rises on the way down, nor falls on the way up', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    const { container } = render(<Harness />);
    act(() => handle().down(1));
    const down = sample(container).glow;
    for (let i = 1; i < down.length; i += 1) expect(down[i]).toBeLessThanOrEqual(down[i - 1] + 1e-9);
    expect(down[down.length - 1]).toBeCloseTo(0, 5);
    act(() => handle().up(1));
    const up = sample(container).glow;
    for (let i = 1; i < up.length; i += 1) expect(up[i]).toBeGreaterThanOrEqual(up[i - 1] - 1e-9);
    expect(up[up.length - 1]).toBeCloseTo(1, 5);
  });

  it('set writes the glow at once, no flicker', () => {
    const { container } = render(<Harness />);
    act(() => handle().set(0));
    expect(glow(container)).toBe(0);
    act(() => handle().set(1));
    expect(glow(container)).toBe(1);
    act(() => handle().set(0.4));
    expect(glow(container)).toBeCloseTo(0.4, 10);
  });

  it('a down over an up mid-flicker starts the glow from where it stands', () => {
    const { container } = render(<Harness />);
    act(() => handle().set(0));
    act(() => handle().up(1));
    // At the first dip's low (the window is 1 s, so its time is its progress).
    powerTo(dips(glowFlicker('r1', 'up', 1))[0].at);
    const at = glow(container);
    // Mid-flicker: neither end, so starting from 1 or 0 would show.
    expect(at).toBeGreaterThan(0.05);
    expect(at).toBeLessThan(0.95);
    act(() => handle().down(1));
    expect(glow(container)).toBeCloseTo(at, 10);
    powerTo(0.001);
    expect(Math.abs(glow(container) - at)).toBeLessThan(0.1);
  });

  it('a power-down never lights the glow above where it stood: a dark robot stays dark, a dim one flickers dim', () => {
    const { container } = render(<Harness />);
    act(() => handle().set(0));
    act(() => handle().down(1));
    for (const v of sample(container).glow) expect(v).toBeCloseTo(0, 10);

    act(() => handle().set(0));
    act(() => handle().up(1));
    powerTo(0.1);
    const at = glow(container);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(1);
    act(() => handle().down(1));
    const g = sample(container).glow;
    for (const v of g) expect(v).toBeLessThanOrEqual(at + 1e-9);
    expect(g[g.length - 1]).toBeCloseTo(0, 5);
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

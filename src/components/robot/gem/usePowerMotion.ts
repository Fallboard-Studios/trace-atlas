// ========================================
// usePowerMotion (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.13 step 4, Task 24h)
// ========================================
// The world body's power: a robot going home powers down before it swims off, and one sliding out powers up as it
// comes. Power is the battery dim at its deepest look, reached by a tween: the lights to 0.1 of their level and the
// facets' contrast to GEM_BATTERY_CONTRAST_FLOOR. In the world context this hook registers a `PowerHandle` in
// robotMotionRegistry, as useOrbiterMotion registers its lock; cards and the avatar register nothing, so a lookup that
// finds nothing (headless too) does nothing.
//
// How it shows without a render: the tween moves a plain level (1 lit, 0 at the floor) and writes two numbers on the
// body's root `g.gem` as CSS custom properties, the lights' share of their level and the facets' share of their
// contrast. RobotGem's lights group reads the first as its opacity. Its facets read the second as their opacity over a
// flat underlay in the face colour, so a lower opacity flattens each facet toward the face: its lightness offset from
// the face, which is the contrast, scales with the opacity. Nothing reaches React or the store per frame.
//
// The battery dim is drawn by React (lightOpacity and the facets' contrast already carry it), so the two numbers are
// what is left for the power dim to take: the deeper of the two shows. A battery change while dark re-applies them.
// It calls no engine (Strict Separation) and reads no transport.

// ========================================
// IMPORTS
// ========================================
import { useLayoutEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';

import { setTimeline, killTimeline } from '../../../animation/timelineMap';
import { registerPowerHandle, deletePowerHandle, type PowerHandle } from '../../../animation/robotMotionRegistry';
import { computeBatteryDimOpacity } from '../robotVisualHelpers';
import { GEM_BATTERY_CONTRAST_FLOOR } from './gemShading';

// ========================================
// TYPES
// ========================================
export interface UsePowerMotionOptions {
  /** `g.gem` — the root the two power levels are written on. */
  root: RefObject<SVGGElement | null>;
  robotId: string;
  context: 'world' | 'avatar';
  /** The battery dim RobotBody drew with (computeBatteryDimOpacity, 0.1..1). */
  dimOpacity: number;
  /** Cards pass `false`: nothing is registered. */
  enabled: boolean;
}

// ========================================
// CONSTANTS
// ========================================
/** The CSS custom property RobotGem's lights group reads as its opacity. */
export const POWER_LIGHT_VAR = '--gem-light-power';
/** The CSS custom property RobotGem's facets read as their opacity over the flat underlay. */
export const POWER_FACET_VAR = '--gem-facet-power';
/** The CSS custom property RobotGem's glow group multiplies its battery dim by (docs/specs/ROBOTS_OUT_OF_SIGHT.md
 *  §1.15): 1 until the power handle writes it (Task 27b). */
export const POWER_GLOW_VAR = '--gem-glow-power';

/** The lights' floor: the battery dim's deepest look (0.1 of their level). */
const LIGHT_FLOOR = computeBatteryDimOpacity(0);

// ========================================
// HELPERS
// ========================================
/**
 * What the power dim takes at `level` (1 lit, 0 at the floor) from a body the battery has dimmed to `dimOpacity`:
 * the lights' share of their drawn opacity and the facets' share of their drawn contrast, each 1 when the battery's
 * own dim is already as deep. The shown dim is the deeper of the two.
 */
export function powerDim(level: number, dimOpacity: number): { light: number; facets: number } {
  const powerLight = LIGHT_FLOOR + (1 - LIGHT_FLOOR) * level;
  const powerContrast = GEM_BATTERY_CONTRAST_FLOOR + (1 - GEM_BATTERY_CONTRAST_FLOOR) * level;
  // The battery's contrast share, as batteryFacetContrast draws it.
  const batteryContrast = Math.max(dimOpacity, GEM_BATTERY_CONTRAST_FLOOR);
  return {
    light: Math.min(1, powerLight / dimOpacity),
    facets: Math.min(1, powerContrast / batteryContrast),
  };
}

// ========================================
// HOOK
// ========================================
export function usePowerMotion({ root, robotId, context, dimOpacity, enabled }: UsePowerMotionOptions): void {
  const key = `power-${robotId}`;
  // The level the tween moves; runtime only, never in Zustand.
  const levelRef = useRef({ level: 1 });
  const dimRef = useRef(dimOpacity);

  // Re-applied on every battery tier change, so the deeper of the two dims follows the battery while dark. The
  // first run writes the lit values, which equal the vars' fallback.
  useLayoutEffect(() => {
    dimRef.current = dimOpacity;
    if (!enabled || context !== 'world' || !root.current) return;
    const { light, facets } = powerDim(levelRef.current.level, dimOpacity);
    root.current.style.setProperty(POWER_LIGHT_VAR, String(light));
    root.current.style.setProperty(POWER_FACET_VAR, String(facets));
  }, [dimOpacity, enabled, context, root]);

  // A layout effect, registered before the parent Robot's mount hands the robot to the work loop (as the orbiter
  // lock is), so a robot adopted dark is set inside that mount.
  useLayoutEffect(() => {
    if (!enabled || context !== 'world') return;
    const proxy = levelRef.current;
    const apply = () => {
      const el = root.current;
      if (!el) return;
      const { light, facets } = powerDim(proxy.level, dimRef.current);
      el.style.setProperty(POWER_LIGHT_VAR, String(light));
      el.style.setProperty(POWER_FACET_VAR, String(facets));
    };
    const tweenTo = (level: number, seconds: number) => {
      // `setTimeline` kills the tween the key held where it stands, so this one eases on from there.
      const tl = gsap.timeline();
      tl.to(proxy, { level, duration: Math.max(0, seconds), ease: 'sine.inOut', onUpdate: apply });
      setTimeline(key, tl, 'world');
    };
    const handle: PowerHandle = {
      down: (seconds) => tweenTo(0, seconds),
      up: (seconds) => tweenTo(1, seconds),
      set: (level) => {
        killTimeline(key);
        proxy.level = Math.min(1, Math.max(0, level));
        apply();
      },
    };
    registerPowerHandle(robotId, handle);
    return () => {
      killTimeline(key);
      deletePowerHandle(robotId, handle);
    };
  }, [robotId, context, enabled, root, key]);
}

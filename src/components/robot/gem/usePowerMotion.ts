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
//
// The glow (§1.15 step 3, Task 27b) is a third level, `--gem-glow-power`, written on the same root by the same
// timeline: only the glow flickers. `down` and `up` run `glowFlicker`'s seeded dips beside the body's smooth tween,
// both ending at `seconds`; under reduced motion the glow tweens with the body; `set` writes it at once.
// It calls no engine (Strict Separation) and reads no transport.

// ========================================
// IMPORTS
// ========================================
import { useLayoutEffect, useRef, type RefObject } from 'react';
import gsap from 'gsap';
import alea from 'alea';

import { GLOW_FLICKERS, GLOW_FLICKER_LOW, GLOW_FLICKER_MIN_SECONDS } from '../../../constants';
import { prefersReducedMotion } from '../../../utils/reducedMotion';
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

/** No dip is longer than this share of its slot, so the glow stands lit between two dips. */
const DIP_MAX_SHARE = 0.8;
/** A dip starts no earlier than this share of its slot's spare room, so the glow stands lit a moment before each. */
const DIP_PLACE_FLOOR = 0.25;
/** More than three dips are allowed only in slots this long, so no one-second span holds more than three. */
const WIDE_SLOT_SECONDS = 0.5;

// ========================================
// HELPERS
// ========================================
/** One step of the glow's flicker: the glow's power `level` reached at `at` seconds into the window. */
export interface GlowKeyframe {
  at: number;
  level: number;
}

/** How many dips a window of `seconds` holds: up to GLOW_FLICKERS, each in its own slot of the window (the last slot
 *  is the step to the target) no shorter than GLOW_FLICKER_MIN_SECONDS, and more than three only when the slots are
 *  half a second or longer. */
function flickerCount(seconds: number): number {
  for (let n = GLOW_FLICKERS; n > 0; n -= 1) {
    const slot = seconds / (n + 1);
    if (slot >= GLOW_FLICKER_MIN_SECONDS && (n <= 3 || slot >= WIDE_SLOT_SECONDS)) return n;
  }
  return 0;
}

/**
 * The glow's keyframes for a power window (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 3), in time order, the last
 * the target (0 down, 1 up) at exactly `seconds`. The window is cut into n + 1 equal slots. A power-down's glow
 * stands lit through the first n, each holding one dip (lit, to a seeded low under GLOW_FLICKER_LOW, lit again), and
 * goes out over the last; a power-up is the mirror: it comes on over the first slot and dips in the rest. Each dip's
 * length, place and depth are drawn from `Alea(\`${robotId}:glow-flicker:${direction}\`)`, so each robot has its own
 * flicker and the same robot flickers the same way each time. The window's start is left out: the first step eases
 * from wherever the glow stands.
 */
export function glowFlicker(robotId: string, direction: 'down' | 'up', seconds: number): GlowKeyframe[] {
  const total = Math.max(0, seconds);
  const target = direction === 'down' ? 0 : 1;
  const n = flickerCount(total);
  if (n === 0) return [{ at: total, level: target }];

  const rand = alea(`${robotId}:glow-flicker:${direction}`);
  const slot = total / (n + 1);
  // A power-down's shape, from the window's start: lit, the dips, then out over the last slot.
  const points: GlowKeyframe[] = [];
  for (let i = 0; i < n; i += 1) {
    const length = GLOW_FLICKER_MIN_SECONDS + rand() * Math.max(0, DIP_MAX_SHARE * slot - GLOW_FLICKER_MIN_SECONDS);
    const spare = slot - length;
    const start = i * slot + spare * (DIP_PLACE_FLOOR + (1 - DIP_PLACE_FLOOR) * rand());
    const low = rand() * GLOW_FLICKER_LOW;
    points.push({ at: start, level: 1 }, { at: start + length / 2, level: low }, { at: start + length, level: 1 });
  }
  points.push({ at: n * slot, level: 1 }, { at: total, level: 0 });
  if (direction === 'down') return points;
  // A power-up is the mirror in time: on over the first slot, then the dips, ending lit at `seconds`.
  const mirrored = points.map((p) => ({ at: total - p.at, level: p.level })).reverse();
  // The first mirrored point is the window's start (left out); the glow then holds lit to the end.
  return [...mirrored.slice(1), { at: total, level: target }];
}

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
  const levelRef = useRef({ level: 1, glow: 1 });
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
      el.style.setProperty(POWER_GLOW_VAR, String(proxy.glow));
    };
    const tweenTo = (direction: 'down' | 'up', seconds: number) => {
      const level = direction === 'down' ? 0 : 1;
      const duration = Math.max(0, seconds);
      // `setTimeline` kills the tween the key held where it stands, so this one eases on from there.
      const tl = gsap.timeline();
      if (prefersReducedMotion()) {
        // No flicker: the glow tweens with the body.
        tl.to(proxy, { level, glow: level, duration, ease: 'sine.inOut', onUpdate: apply });
      } else {
        tl.to(proxy, { level, duration, ease: 'sine.inOut', onUpdate: apply }, 0);
        // The glow's flicker: each step eases from where the last left it, the first from where the glow stands. A
        // power-down flickers at the glow's level as it stands (its keyframes scaled by it), so it never lights a
        // dark or dim glow up to flicker it: a robot already dark stays dark.
        const scale = direction === 'down' ? proxy.glow : 1;
        let from = 0;
        for (const { at, level } of glowFlicker(robotId, direction, duration)) {
          tl.to(proxy, { glow: level * scale, duration: at - from, ease: 'sine.inOut', onUpdate: apply }, from);
          from = at;
        }
      }
      setTimeline(key, tl, 'world');
    };
    const handle: PowerHandle = {
      down: (seconds) => tweenTo('down', seconds),
      up: (seconds) => tweenTo('up', seconds),
      set: (level) => {
        killTimeline(key);
        proxy.level = Math.min(1, Math.max(0, level));
        proxy.glow = proxy.level;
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

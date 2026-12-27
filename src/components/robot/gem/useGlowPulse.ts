// ========================================
// useGlowPulse (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4, Task 27c)
// ========================================
// The world body's glow swells with its robot's own notes. The hook listens with `onRobotNote` (audio to picture
// only: it is handed what a note is, never the engine) and writes a fourth level on the body's root, `--gem-glow-pulse`,
// which RobotGem's glow group multiplies its opacity by. Each note, when it leaves the speakers (its `lead`), lifts the
// level from where it stands to 1 over GLOW_PULSE_RISE_SECONDS, then eases it back to GLOW_PULSE_FLOOR over
// GLOW_PULSE_FALL_SECONDS. A note that lands mid-swell takes over from the level it finds, so nothing pops.
//
// Notes are told of before they sound, and a busy part has several told of and not yet sounding, so each note does
// not simply replace the motion at once: the hook keeps the swell under way and the notes still to land (runtime
// only, never React or the store), and `pulseLevelAt` works out the level at any moment from them. Each note rebuilds
// the robot's one timeline, `glow-pulse-${robotId}` in timelineMap's `'world'` scope (it pauses with the world), whose
// clock runs from now to the last swell's end and writes that level as it goes.
//
// Under reduced motion it writes 1 and does not listen. It calls no engine, schedules nothing and reads no transport
// (Strict Separation).

// ========================================
// IMPORTS
// ========================================
import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';

import { GLOW_PULSE_FALL_SECONDS, GLOW_PULSE_FLOOR, GLOW_PULSE_RISE_SECONDS } from '../../../constants';
import { onRobotNote } from '../../../engine/noteEvents';
import { killTimeline, setTimeline } from '../../../animation/timelineMap';
import { prefersReducedMotion } from '../../../utils/reducedMotion';

// ========================================
// TYPES
// ========================================
export interface UseGlowPulseOptions {
  /** `g.gem` — the root the pulse level is written on. */
  root: RefObject<SVGGElement | null>;
  robotId: string;
  /** The world body alone; the avatar and cards pass `false`: nothing is written or listened to. */
  enabled: boolean;
}

/** One note's swell: it starts at `start` seconds (on the pulse's own clock) from the level `from`. */
export interface GlowSwell {
  start: number;
  from: number;
}

/** What the pulse is doing, seconds on its own clock: the level before any swell, the swell under way (if any), and
 *  the start times of the notes told of and not yet landed, in order. */
export interface GlowPulseState {
  level: number;
  swell: GlowSwell | null;
  pending: number[];
}

// ========================================
// CONSTANTS
// ========================================
/** The CSS custom property RobotGem's glow group multiplies its opacity by (1 until this hook writes it). */
export const GLOW_PULSE_VAR = '--gem-glow-pulse';

// ========================================
// HELPERS
// ========================================
const sineOut = (p: number) => Math.sin((p * Math.PI) / 2);
const sineInOut = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2;

/** A swell's level at `t`: from its `from` up to 1 over the rise, then down to the floor over the fall, then the floor. */
function swellAt({ start, from }: GlowSwell, t: number): number {
  const dt = Math.max(0, t - start);
  if (dt < GLOW_PULSE_RISE_SECONDS) return from + (1 - from) * sineOut(dt / GLOW_PULSE_RISE_SECONDS);
  const fall = dt - GLOW_PULSE_RISE_SECONDS;
  if (fall < GLOW_PULSE_FALL_SECONDS) return 1 + (GLOW_PULSE_FLOOR - 1) * sineInOut(fall / GLOW_PULSE_FALL_SECONDS);
  return GLOW_PULSE_FLOOR;
}

/** The swell under way at `t`: the last note landed by then, each taking over from the level the one before left. */
function swellBy(state: GlowPulseState, t: number): GlowSwell | null {
  let swell = state.swell;
  for (const start of state.pending) {
    if (start > t) break;
    swell = { start, from: swell ? swellAt(swell, start) : state.level };
  }
  return swell;
}

/** The pulse's level at `t` seconds on its clock. Pure. */
export function pulseLevelAt(state: GlowPulseState, t: number): number {
  const swell = swellBy(state, t);
  return swell ? swellAt(swell, t) : state.level;
}

/** The same pulse seen from `t`: its clock restarted there, the notes landed by then folded into the swell. */
function rebase(state: GlowPulseState, t: number): GlowPulseState {
  const swell = swellBy(state, t);
  const level = swell ? swellAt(swell, t) : state.level;
  const live = swell && t < swell.start + GLOW_PULSE_RISE_SECONDS + GLOW_PULSE_FALL_SECONDS;
  return {
    level,
    swell: live ? { start: swell.start - t, from: swell.from } : null,
    pending: state.pending.filter((s) => s > t).map((s) => s - t),
  };
}

/** When the pulse comes to rest: the last swell's end. */
function restsAt(state: GlowPulseState): number {
  const last = state.pending.length ? state.pending[state.pending.length - 1] : state.swell?.start;
  return last === undefined ? 0 : last + GLOW_PULSE_RISE_SECONDS + GLOW_PULSE_FALL_SECONDS;
}

// ========================================
// HOOK
// ========================================
export function useGlowPulse({ root, robotId, enabled }: UseGlowPulseOptions): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    const el = root.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.style.setProperty(GLOW_PULSE_VAR, '1');
      return;
    }
    const key = `glow-pulse-${robotId}`;
    let state: GlowPulseState = { level: GLOW_PULSE_FLOOR, swell: null, pending: [] };
    let timeline: gsap.core.Timeline | null = null;
    let written = '';
    const write = (level: number) => {
      const value = String(level);
      if (value === written) return;
      written = value;
      root.current?.style.setProperty(GLOW_PULSE_VAR, value);
    };
    write(GLOW_PULSE_FLOOR);

    const unsubscribe = onRobotNote(robotId, ({ lead }) => {
      // Where the pulse stands now, on a clock restarted here; then the new note joins those still to land.
      state = rebase(state, timeline ? timeline.time() : 0);
      const pending = [...state.pending, Math.max(0, lead)].sort((a, b) => a - b);
      const next: GlowPulseState = { ...state, pending };
      state = next;
      const end = restsAt(next);
      const clock = { t: 0 };
      const tl = gsap.timeline();
      tl.to(clock, { t: end, duration: end, ease: 'none', onUpdate: () => write(pulseLevelAt(next, clock.t)) });
      timeline = tl;
      // `setTimeline` kills the last one where it stands; this one carries on from there.
      setTimeline(key, tl, 'world');
    });
    return () => {
      unsubscribe();
      killTimeline(key);
    };
  }, [robotId, enabled, root]);
}

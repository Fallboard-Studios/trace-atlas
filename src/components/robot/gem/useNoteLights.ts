// ========================================
// useNoteLights (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4, Task 27d)
// ========================================
// The world body's two lights, in the top of its body, flash with its robot's own notes, taking turns. The hook
// listens with `onRobotNote` (audio to picture only: it is handed what a note is, never the engine) and hands the
// notes to the lights in turn: the first note told of to the left light, the next to the right, and so on, so each
// light has every other note and twice the time between its notes. It writes each light's level as the opacity of
// that light's own inner group, `g.gem__note-light[data-note-light="left|right"]` under the root (Task 27h: an opacity
// does not inherit, so a flash restyles that group alone, where a property on the root restyled the whole body). Group
// opacities multiply, so the flash multiplies the lights' dial and never sets it. Each note, when it leaves the
// speakers (its `lead`), lifts its light from where it stands to 1 over NOTE_LIGHT_RISE_SECONDS, then eases it back to
// NOTE_LIGHT_FLOOR over NOTE_LIGHT_FALL_SECONDS. A note that lands mid-flash on its light takes over from the level it
// finds, so nothing pops.
//
// Notes are told of before they sound, and a busy part has several told of and not yet sounding, so each note does
// not simply replace its light's motion at once: each side keeps its flash under way and its notes still to land
// (runtime only, never React or the store), and `flashLevelAt` works out a light's level at any moment from them. Each
// note rebuilds the robot's one timeline, `note-lights-${robotId}` in timelineMap's `'world'` scope (it pauses with
// the world), whose clock runs from now to the later side's rest and writes both levels as it goes.
//
// Under reduced motion it writes 1 on both and does not listen. It calls no engine, schedules nothing and reads no
// transport (Strict Separation).

// ========================================
// IMPORTS
// ========================================
import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';

import { NOTE_LIGHT_FALL_SECONDS, NOTE_LIGHT_FLOOR, NOTE_LIGHT_RISE_SECONDS } from '../../../constants';
import { onRobotNote } from '../../../engine/noteEvents';
import { killTimeline, setTimeline } from '../../../animation/timelineMap';
import { prefersReducedMotion } from '../../../utils/reducedMotion';

// ========================================
// TYPES
// ========================================
export interface UseNoteLightsOptions {
  /** `g.gem` — the root whose two note-light groups the levels are written on. */
  root: RefObject<SVGGElement | null>;
  robotId: string;
  /** The world body alone; the avatar and cards pass `false`: nothing is written or listened to. */
  enabled: boolean;
}

/** One note's flash: it starts at `start` seconds (on the lights' own clock) from the level `from`. */
export interface LightFlash {
  start: number;
  from: number;
}

/** What one light is doing, seconds on the lights' own clock: its level before any flash, the flash under way (if
 *  any), and the start times of its notes told of and not yet landed, in order. */
export interface NoteLightState {
  level: number;
  flash: LightFlash | null;
  pending: number[];
}

type Side = 'left' | 'right';

// ========================================
// CONSTANTS
// ========================================
/** The attribute RobotGem marks each note-light group with, `left` or `right`: the group this hook writes that side's
 *  level on, as its opacity (1 until written). */
export const NOTE_LIGHT_ATTR = 'data-note-light';

const FLASH_SECONDS = NOTE_LIGHT_RISE_SECONDS + NOTE_LIGHT_FALL_SECONDS;

// ========================================
// HELPERS
// ========================================
const sineOut = (p: number) => Math.sin((p * Math.PI) / 2);
const sineInOut = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2;

/** A flash's level at `t`: from its `from` up to 1 over the rise, then down to the floor over the fall, then the floor. */
function flashAt({ start, from }: LightFlash, t: number): number {
  const dt = Math.max(0, t - start);
  if (dt < NOTE_LIGHT_RISE_SECONDS) return from + (1 - from) * sineOut(dt / NOTE_LIGHT_RISE_SECONDS);
  const fall = dt - NOTE_LIGHT_RISE_SECONDS;
  if (fall < NOTE_LIGHT_FALL_SECONDS) return 1 + (NOTE_LIGHT_FLOOR - 1) * sineInOut(fall / NOTE_LIGHT_FALL_SECONDS);
  return NOTE_LIGHT_FLOOR;
}

/** The flash under way at `t`: the last note landed by then, each taking over from the level the one before left. */
function flashBy(state: NoteLightState, t: number): LightFlash | null {
  let flash = state.flash;
  for (const start of state.pending) {
    if (start > t) break;
    flash = { start, from: flash ? flashAt(flash, start) : state.level };
  }
  return flash;
}

/** A light's level at `t` seconds on the lights' clock. Pure. */
export function flashLevelAt(state: NoteLightState, t: number): number {
  const flash = flashBy(state, t);
  return flash ? flashAt(flash, t) : state.level;
}

/** The same light seen from `t`: its clock restarted there, the notes landed by then folded into the flash. */
function rebase(state: NoteLightState, t: number): NoteLightState {
  const flash = flashBy(state, t);
  const level = flash ? flashAt(flash, t) : state.level;
  const live = flash && t < flash.start + FLASH_SECONDS;
  return {
    level,
    flash: live ? { start: flash.start - t, from: flash.from } : null,
    pending: state.pending.filter((s) => s > t).map((s) => s - t),
  };
}

/** When a light comes to rest: its last flash's end. */
function restsAt(state: NoteLightState): number {
  const last = state.pending.length ? state.pending[state.pending.length - 1] : state.flash?.start;
  return last === undefined ? 0 : last + FLASH_SECONDS;
}

// ========================================
// HOOK
// ========================================
export function useNoteLights({ root, robotId, enabled }: UseNoteLightsOptions): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    if (!root.current) return;
    // Each side's group, found once and found again when the one held has left the document (a re-render that redrew
    // the Top's lights); with it, what was last written on it, so a redrawn group is written even at the same level.
    const held: Record<Side, { el: SVGGElement | null; value: string }> = {
      left: { el: null, value: '' },
      right: { el: null, value: '' },
    };
    const write = (side: Side, level: number) => {
      const slot = held[side];
      if (!slot.el?.isConnected) {
        slot.el = root.current?.querySelector<SVGGElement>(`g.gem__note-light[${NOTE_LIGHT_ATTR}="${side}"]`) ?? null;
        slot.value = '';
        if (!slot.el) return;
      }
      const value = String(level);
      if (value === slot.value) return;
      slot.value = value;
      slot.el.style.opacity = value;
    };
    if (prefersReducedMotion()) {
      write('left', 1);
      write('right', 1);
      return;
    }
    const key = `note-lights-${robotId}`;
    const rest = (): NoteLightState => ({ level: NOTE_LIGHT_FLOOR, flash: null, pending: [] });
    let lights: Record<Side, NoteLightState> = { left: rest(), right: rest() };
    let turn: Side = 'left';
    let timeline: gsap.core.Timeline | null = null;
    write('left', NOTE_LIGHT_FLOOR);
    write('right', NOTE_LIGHT_FLOOR);

    const unsubscribe = onRobotNote(robotId, ({ lead }) => {
      // Where both lights stand now, on a clock restarted here; then the new note joins its light's notes to land.
      const now = timeline ? timeline.time() : 0;
      const side = turn;
      turn = side === 'left' ? 'right' : 'left';
      const left = rebase(lights.left, now);
      const right = rebase(lights.right, now);
      const mine = side === 'left' ? left : right;
      const withNote: NoteLightState = { ...mine, pending: [...mine.pending, Math.max(0, lead)].sort((a, b) => a - b) };
      const next: Record<Side, NoteLightState> =
        side === 'left' ? { left: withNote, right } : { left, right: withNote };
      lights = next;
      const end = Math.max(restsAt(next.left), restsAt(next.right));
      const clock = { t: 0 };
      const tl = gsap.timeline();
      tl.to(clock, {
        t: end,
        duration: end,
        ease: 'none',
        onUpdate: () => {
          write('left', flashLevelAt(next.left, clock.t));
          write('right', flashLevelAt(next.right, clock.t));
        },
      });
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

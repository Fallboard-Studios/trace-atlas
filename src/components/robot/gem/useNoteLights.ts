// ========================================
// useNoteLights (docs/specs/ROBOTS_OUT_OF_SIGHT.md §1.15 step 4, Tasks 27d, 33g)
// ========================================
// The world body's NOTE_LIGHT_COUNT (four) lights, in the top of its body, flash with its robot's own notes, in
// ping-pong. The hook listens with `onRobotNote` (audio to picture only: it is handed what a note is, never the engine)
// and hands the notes to the lights numbered from the left by `pingPongLight`: 0, 1, 2, 3, 2, 1, 0, 1, and on, so the
// nearest two notes on one light are two notes apart, twice the time between notes. It writes each light's level as
// the opacity of that light's own inner group, `g.gem__note-light[data-note-light="0".."3"]` under the root (Task 27h:
// an opacity does not inherit, so a flash restyles that group alone, where a property on the root restyled the whole
// body). Group opacities multiply, so the flash multiplies the lights' dial and never sets it. Each note, when it
// leaves the speakers (its `lead`), lifts its light from where it stands to 1 over NOTE_LIGHT_RISE_SECONDS, then eases
// it back to NOTE_LIGHT_FLOOR over NOTE_LIGHT_FALL_SECONDS. A note that lands mid-flash on its light takes over from
// the level it finds, so nothing pops.
//
// Notes are told of before they sound, and a busy part has several told of and not yet sounding, so each note does
// not simply replace its light's motion at once: each light keeps its flash under way and its notes still to land
// (runtime only, never React or the store), and `flashLevelAt` works out a light's level at any moment from them. Each
// note rebuilds the robot's one timeline, `note-lights-${robotId}` in timelineMap's `'world'` scope (it pauses with
// the world), whose clock runs from now to the last light's rest and writes every level as it goes.
//
// Each light wears its note's colour (§1.15 step 4, amended 2026-12-29, Task 33e): `noteLightColour` lays the twelve
// pitch classes round the colour wheel in fifths, and the timeline writes a light's colour as its group's `fill` style
// (the circles inherit it) when the note lands, with its flash; `.gem__note-light`'s fill transition eases the change.
// At rest a light keeps its last note's colour; before its first note it wears the group's own fill attribute.
//
// Under reduced motion it writes 1 on every light and does not listen. It calls no engine, schedules nothing and reads no
// transport (Strict Separation).

// ========================================
// IMPORTS
// ========================================
import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';

import {
  NOTE_LIGHT_COUNT,
  NOTE_LIGHT_FALL_SECONDS,
  NOTE_LIGHT_FLOOR,
  NOTE_LIGHT_LIGHTNESS,
  NOTE_LIGHT_RISE_SECONDS,
  NOTE_LIGHT_SATURATION,
} from '../../../constants';
import { onRobotNote } from '../../../engine/noteEvents';
import { pitchClassOf } from '../notes/noteCloudModel';
import { killTimeline, setTimeline } from '../../../animation/timelineMap';
import { prefersReducedMotion } from '../../../utils/reducedMotion';

// ========================================
// TYPES
// ========================================
export interface UseNoteLightsOptions {
  /** `g.gem` — the root whose note-light groups the levels are written on. */
  root: RefObject<SVGGElement | null>;
  robotId: string;
  /** The world body alone; the avatar and cards pass `false`: nothing is written or listened to. */
  enabled: boolean;
}

/** A note told of and not yet landed: when it lands, seconds on the lights' own clock, and its colour (null: the
 *  colour as it stands). */
export interface PendingNote {
  start: number;
  colour: string | null;
}

/** One note's flash: it starts at `start` seconds (on the lights' own clock) from the level `from`, in `colour`. */
export interface LightFlash {
  start: number;
  from: number;
  colour: string | null;
}

/** What one light is doing, seconds on the lights' own clock: its level and colour before any flash (null: never
 *  given one), the flash under way (if any), and its notes told of and not yet landed, in order. */
export interface NoteLightState {
  level: number;
  colour: string | null;
  flash: LightFlash | null;
  pending: PendingNote[];
}

// ========================================
// CONSTANTS
// ========================================
/** The attribute RobotGem marks each note-light group with, the light's number from the left (`0` to
 *  NOTE_LIGHT_COUNT − 1, Task 33g): the group this hook writes that light's level on, as its opacity (1 until written). */
export const NOTE_LIGHT_ATTR = 'data-note-light';

const FLASH_SECONDS = NOTE_LIGHT_RISE_SECONDS + NOTE_LIGHT_FALL_SECONDS;
/** The lights' numbers, 0 to NOTE_LIGHT_COUNT − 1. */
const LIGHTS = Array.from({ length: NOTE_LIGHT_COUNT }, (_, i) => i);

// ========================================
// HELPERS
// ========================================
/** A note's colour (§1.15 step 4, amended 2026-12-29): its pitch class, the octave stripped, laid round the colour
 *  wheel in fifths, C at hue 0, G at 30, D at 60 and on round, so one key's notes keep one stretch of the wheel. Null
 *  for a note that does not parse. Pure. */
export function noteLightColour(note: string): string | null {
  const pc = pitchClassOf(note);
  if (pc === null) return null;
  const hue = ((pc * 7) % 12) * 30;
  return `hsl(${hue}, ${NOTE_LIGHT_SATURATION}%, ${NOTE_LIGHT_LIGHTNESS}%)`;
}

/** The light the k-th note told of goes to, of `n` numbered from the left (§1.15 step 4, Task 33g): ping-pong across
 *  the Top and back, 0, 1, … n − 1, n − 2, … 1, then 0 again, a cycle of 2(n − 1) with no jump; 0 when n is 1. Pure. */
export function pingPongLight(k: number, n: number): number {
  if (n <= 1) return 0;
  const p = k % (2 * (n - 1));
  return p < n ? p : 2 * (n - 1) - p;
}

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

/** The flash under way at `t`: the last note landed by then, each taking over from the level and colour the one
 *  before left (a note with no colour keeps the colour as it stands). */
function flashBy(state: NoteLightState, t: number): LightFlash | null {
  let flash = state.flash;
  for (const { start, colour } of state.pending) {
    if (start > t) break;
    const before = flash ? flash.colour : state.colour;
    flash = { start, from: flash ? flashAt(flash, start) : state.level, colour: colour ?? before };
  }
  return flash;
}

/** A light's level at `t` seconds on the lights' clock. Pure. */
export function flashLevelAt(state: NoteLightState, t: number): number {
  const flash = flashBy(state, t);
  return flash ? flashAt(flash, t) : state.level;
}

/** A light's colour at `t` seconds on the lights' clock: its last landed note's, null before any. Pure. */
function flashColourAt(state: NoteLightState, t: number): string | null {
  const flash = flashBy(state, t);
  return flash ? flash.colour : state.colour;
}

/** The same light seen from `t`: its clock restarted there, the notes landed by then folded into the flash. */
function rebase(state: NoteLightState, t: number): NoteLightState {
  const flash = flashBy(state, t);
  const level = flash ? flashAt(flash, t) : state.level;
  const colour = flash ? flash.colour : state.colour;
  const live = flash && t < flash.start + FLASH_SECONDS;
  return {
    level,
    colour,
    flash: live ? { start: flash.start - t, from: flash.from, colour: flash.colour } : null,
    pending: state.pending.filter((p) => p.start > t).map((p) => ({ start: p.start - t, colour: p.colour })),
  };
}

/** When a light comes to rest: its last flash's end. */
function restsAt(state: NoteLightState): number {
  const last = state.pending.length ? state.pending[state.pending.length - 1].start : state.flash?.start;
  return last === undefined ? 0 : last + FLASH_SECONDS;
}

// ========================================
// HOOK
// ========================================
export function useNoteLights({ root, robotId, enabled }: UseNoteLightsOptions): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    if (!root.current) return;
    // Each light's group, found once and found again when the one held has left the document (a re-render that redrew
    // the Top's lights); with it, what was last written on it, so a redrawn group is written even at the same level and
    // colour. A null colour writes none: the group keeps its own fill attribute.
    const held = LIGHTS.map(() => ({ el: null as SVGGElement | null, value: '', fill: null as string | null }));
    const write = (light: number, level: number, colour: string | null = null) => {
      const slot = held[light];
      if (!slot.el?.isConnected) {
        slot.el = root.current?.querySelector<SVGGElement>(`g.gem__note-light[${NOTE_LIGHT_ATTR}="${light}"]`) ?? null;
        slot.value = '';
        slot.fill = null;
        if (!slot.el) return;
      }
      const value = String(level);
      if (value !== slot.value) {
        slot.value = value;
        slot.el.style.opacity = value;
      }
      if (colour !== null && colour !== slot.fill) {
        slot.fill = colour;
        slot.el.style.fill = colour;
      }
    };
    if (prefersReducedMotion()) {
      for (const light of LIGHTS) write(light, 1);
      return;
    }
    const key = `note-lights-${robotId}`;
    const rest = (): NoteLightState => ({ level: NOTE_LIGHT_FLOOR, colour: null, flash: null, pending: [] });
    let lights: NoteLightState[] = LIGHTS.map(rest);
    let told = 0; // notes told of so far: the next goes to pingPongLight(told)
    let timeline: gsap.core.Timeline | null = null;
    for (const light of LIGHTS) write(light, NOTE_LIGHT_FLOOR);

    const unsubscribe = onRobotNote(robotId, ({ lead, note }) => {
      // Where every light stands now, on a clock restarted here; then the new note joins its light's notes to land.
      const now = timeline ? timeline.time() : 0;
      const mine = pingPongLight(told++, NOTE_LIGHT_COUNT);
      const landing: PendingNote = { start: Math.max(0, lead), colour: noteLightColour(note) };
      const next = lights.map((state, light) => {
        const seen = rebase(state, now);
        return light === mine ? { ...seen, pending: [...seen.pending, landing].sort((a, b) => a.start - b.start) } : seen;
      });
      lights = next;
      const end = Math.max(...next.map(restsAt));
      const clock = { t: 0 };
      const tl = gsap.timeline();
      tl.to(clock, {
        t: end,
        duration: end,
        ease: 'none',
        onUpdate: () => {
          next.forEach((state, light) => write(light, flashLevelAt(state, clock.t), flashColourAt(state, clock.t)));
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

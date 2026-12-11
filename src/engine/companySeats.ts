// ========================================
// THE COMPANY'S SEATS (docs/specs/COMPANY_MELODY.md)
// ========================================
// A company out sings its lead's melody by seat: its members out, in roster order, dealt lead, second chair, third
// chair round robin; a chair sings its lead's notes moved along the chord's ladder. Pure: everything is worked out
// from the roster, the world key, the chord and the lead's events handed in. No store, no clock, no Tone, no GSAP.
import alea from 'alea';

import { DEFAULT_NOTE_OCTAVE, SEAT_CHAIR_UP_ODDS, SEAT_SECOND_CHAIR_ODDS, SEAT_THIRD_CHAIR_ODDS } from '../constants';
import type { MelodyEvent, Robot } from '../types/Robot';
import { isDockMuted } from '../utils/robotAudibility';
import { chordLadder, pitchClass, stepInPalette } from './harmonySystem';
import { DEFAULT_SUBDIVISIONS } from './melodyGenerator';

// ========================================
// THE SEATS (§1.3, §1.4)
// ========================================

/** The three seats of a company's members out (spec §1.3). */
export type SeatRole = 'lead' | 'second' | 'third';

/** What the seats read of a robot, in roster order: its id, its company, and whether it is out. */
export type SeatRobot = Pick<Robot, 'id' | 'companyId' | 'docking' | 'activity'>;

/** A robot's seat this measure: its role and its company's first lead (itself, for the first lead). */
export interface Seat {
  role: SeatRole;
  leadId: string;
}

/** The order seats are dealt in, round robin down a company's members out (spec §1.3). */
const SEAT_ORDER: readonly SeatRole[] = ['lead', 'second', 'third'];

/**
 * The seats of every company with members out, by robot id (spec §1.4): the members out (not isDockMuted, A1) of each
 * company in roster order, dealt lead, second, third round robin. Every seat names its company's first lead: the
 * first lead names itself, and a later lead (the fourth out, the seventh, ...) names the first, whose melody it sings
 * (Gate A, Crawford 2026-12-03: "a fourth member should play the first lead's melody"). A freelancer, a docked
 * member and a company with nobody out have none. Mute, Solo and the Audio Load
 * budget are not read (A3). Entries are in roster order. Pure.
 *
 * `onOwn`: the robots the section playing laid on their own melodies (sectionGroups.ts's ownIds; docs/specs/HOW_BUSY.md
 * §1.8). None of them has a seat; the members of a company not in it are seated among themselves, as above. With no
 * set, or an empty one, the seats are as above exactly.
 */
export function seatsAt(roster: readonly SeatRobot[], onOwn?: ReadonlySet<string>): ReadonlyMap<string, Seat> {
  const seats = new Map<string, Seat>();
  const dealt = new Map<string, { count: number; leadId: string }>();
  for (const robot of roster) {
    if (robot.companyId === undefined || isDockMuted(robot.docking, robot.activity) || onOwn?.has(robot.id)) continue;
    const company = dealt.get(robot.companyId) ?? { count: 0, leadId: robot.id };
    const role = SEAT_ORDER[company.count % SEAT_ORDER.length];
    seats.set(robot.id, { role, leadId: company.leadId });
    company.count += 1;
    dealt.set(robot.companyId, company);
  }
  return seats;
}

// ========================================
// A CHAIR (§1.5)
// ========================================

/** A chair's seeded version (spec §1.5, A7): its direction along the chord's ladder, and one roll per sixteenth of the
 *  bar, keyed on a lead note's startStep (rolls[startStep - 1]). The robot's own, the same in either chair role. */
export interface SeatChair {
  up: boolean;
  rolls: readonly number[];
}

/**
 * A chair robot's seeded version (spec §1.5, A7): the stream `${worldKey}:seat:${robotId}`, its first draw up under
 * SEAT_CHAIR_UP_ODDS, then DEFAULT_SUBDIVISIONS rolls, one per sixteenth, every roll taken whether a lead note starts
 * on its sixteenth or not. Keyed on the sixteenth, not the note's order, a note keeps its harmony as the lead develops
 * around it. Pure.
 */
export function seatChair(worldKey: string, robotId: string): SeatChair {
  const rand = alea(`${worldKey}:seat:${robotId}`);
  const up = rand() < SEAT_CHAIR_UP_ODDS;
  return { up, rolls: Array.from({ length: DEFAULT_SUBDIVISIONS }, () => rand()) };
}

/** Each chair role's intervals in rungs, in the order of its odds (spec §1.5). */
const CHAIR_TABLES = {
  second: { odds: SEAT_SECOND_CHAIR_ODDS, intervals: [2, 1, 0] },
  third: { odds: SEAT_THIRD_CHAIR_ODDS, intervals: [3, 4, 5] },
} as const;

/**
 * The interval a roll under 1 gives a chair `role`, in rungs of the chord's ladder (spec §1.5; Crawford's tables; the
 * parts bin's): the second chair 2, 1 or 0 (the lead's own note) on SEAT_SECOND_CHAIR_ODDS, the third 3, 4 or 5 on
 * SEAT_THIRD_CHAIR_ODDS. Each interval has its share's stretch, laid end to end, and a roll on a boundary goes to the
 * later one. Pure.
 */
export function chairInterval(role: 'second' | 'third', roll: number): number {
  const { odds, intervals } = CHAIR_TABLES[role];
  let end = 0;
  for (const [i, share] of odds.entries()) {
    end += share;
    if (roll < end) return intervals[i];
  }
  return intervals[intervals.length - 1];
}

// ========================================
// THE MOVE (§1.5)
// ========================================

/** A slot of the chord and the octave it sounds in. */
export interface SoundingSlot {
  noteIndex: number;
  octave: number;
}

/**
 * The slot and octave a lead's event sounds on `palette` (spec §1.5, A6): its noteIndex at its octave (DEFAULT_NOTE_OCTAVE
 * if it has none), moved pitchStep places as stepInPalette moves it inside `octaveRange`, exactly as the engine's step
 * sounds it: along the chord tones only where `tones`, the chord's chord-tone mark, is given (docs/specs/
 * CHORD_GRAMMAR.md §1.9, plan Task 35). A stepped note is named by the first slot that holds it. So a chair follows the
 * lead as it is heard, not as it was drawn. Pure.
 */
export function leadSounding(
  palette: readonly string[],
  event: MelodyEvent,
  octaveRange: readonly [number, number] | undefined,
  tones?: readonly boolean[],
): SoundingSlot {
  const octave = event.octave ?? DEFAULT_NOTE_OCTAVE;
  if (!event.pitchStep) return { noteIndex: event.noteIndex, octave };
  const stepped = stepInPalette(palette, event.noteIndex, octave, event.pitchStep, octaveRange, tones);
  return { noteIndex: palette.indexOf(stepped.note), octave: stepped.octave };
}

/**
 * The slot a chair sings for the lead's sounding slot (spec §1.5, A8; the parts bin's chairSlot, its room counted into
 * the chair's range): from the lead's rung of chordLadder(palette) (the rung of its pitch class, so a lead on a slot
 * the chord repeats moves from its class's rung), in the lead's octave when that is inside `range`, else the range's
 * middle, `interval` rungs up or down. Past the ladder's ends the move walks on into the next octave, rung for rung,
 * as far as `range` reaches; where there is no room the interval falls by one in the same direction until it fits,
 * down to the lead's own rung, so a note with no room at all doubles the lead in the chair's register. The result is
 * the rung's slot, the first that holds its note, and the octave the move ends in, inside `range`.
 *
 * With `tones` (the chord's chord-tone mark; docs/specs/CHORD_GRAMMAR.md §1.9) the ladder is built from chord tones
 * only, so a chair never lands on a passing tone. A lead on a passing tone (its class off the ladder) counts from the
 * chord tone next to it in the chair's direction, so an interval of 0 is that tone (Claude's fill-in, for Gate R3);
 * where that tone is past the range, the move falls back to the chord tone the other side. Pure.
 */
export function chairSlot(
  palette: readonly string[],
  lead: SoundingSlot,
  interval: number,
  up: boolean,
  range: readonly [number, number],
  tones?: readonly boolean[],
): SoundingSlot {
  const ladder = chordLadder(palette, tones);
  const leadClass = pitchClass(palette[lead.noteIndex]);
  const classes = ladder.map((slot) => pitchClass(palette[slot]));
  const own = classes.indexOf(leadClass);
  // Off the ladder: the rung above the lead's class going up (the count of rungs below it), the rung below going down.
  const below = classes.filter((pc) => pc < leadClass).length;
  const rung = own >= 0 ? own : up ? below : below - 1;
  const [min, max] = range;
  const octave = lead.octave >= min && lead.octave <= max ? lead.octave : Math.floor((min + max) / 2);
  // Positions along the ladder laid octave on octave over the range: the start, and the room either way (less than
  // none for a passing-tone lead whose next chord tone is past the range, which turns the move back by one).
  const from = octave * ladder.length + rung;
  const room = up ? (max + 1) * ladder.length - 1 - from : from - min * ladder.length;
  const moved = from + (up ? 1 : -1) * Math.min(interval, room);
  const crossed = Math.floor(moved / ladder.length);
  return { noteIndex: ladder[moved - crossed * ladder.length], octave: crossed };
}

/**
 * A chair's bar from its lead's (spec §1.5, A9, A10): each of `leadEvents` sounded on `palette` inside `leadRange`
 * (leadSounding), then moved by chairSlot the interval its sixteenth's roll gives `role`, in the chair's direction,
 * inside `chairRange`. The lead event's id, startStep, length, sixteenths, rest and mark are kept; the moved noteIndex
 * and octave replace its own; it carries no pitchStep (the slot is already moved) and no pitchLocked. `tones`, the
 * chord's chord-tone mark, is handed to leadSounding (the lead heard along the chord tones, as the step sounds it) and
 * to chairSlot, so no chair lands on a passing tone. A `lead` role returns the
 * events as given. Pure.
 */
export function chairEvents(
  palette: readonly string[],
  leadEvents: readonly MelodyEvent[],
  role: SeatRole,
  chair: SeatChair,
  leadRange: readonly [number, number] | undefined,
  chairRange: readonly [number, number],
  tones?: readonly boolean[],
): MelodyEvent[] {
  if (role === 'lead') return [...leadEvents];
  return leadEvents.map((event) => {
    const interval = chairInterval(role, chair.rolls[event.startStep - 1]);
    const slot = chairSlot(palette, leadSounding(palette, event, leadRange, tones), interval, chair.up, chairRange, tones);
    const moved: MelodyEvent = {
      id: event.id,
      startStep: event.startStep,
      length: event.length,
      noteIndex: slot.noteIndex,
      octave: slot.octave,
    };
    if (event.sixteenths !== undefined) moved.sixteenths = event.sixteenths;
    if (event.rest !== undefined) moved.rest = event.rest;
    if (event.mark !== undefined) moved.mark = event.mark;
    return moved;
  });
}

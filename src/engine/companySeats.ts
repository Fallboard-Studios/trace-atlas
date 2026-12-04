// ========================================
// THE COMPANY'S SEATS (docs/specs/COMPANY_MELODY.md)
// ========================================
// A company out sings its lead's melody by seat: its members out, in roster order, dealt lead, second chair, third
// chair round robin; a chair sings its lead's notes moved along the chord's ladder. Pure: everything is worked out
// from the roster, the world key, the chord and the lead's events handed in. No store, no clock, no Tone, no GSAP.
import alea from 'alea';

import { SEAT_CHAIR_UP_ODDS, SEAT_SECOND_CHAIR_ODDS, SEAT_THIRD_CHAIR_ODDS } from '../constants';
import type { Robot } from '../types/Robot';
import { isDockMuted } from '../utils/robotAudibility';
import { DEFAULT_SUBDIVISIONS } from './melodyGenerator';

// ========================================
// THE SEATS (§1.3, §1.4)
// ========================================

/** The three seats of a company's members out (spec §1.3). */
export type SeatRole = 'lead' | 'second' | 'third';

/** What the seats read of a robot, in roster order: its id, its company, and whether it is out. */
export type SeatRobot = Pick<Robot, 'id' | 'companyId' | 'docking' | 'activity'>;

/** A robot's seat this measure: its role and its company's lead (itself, for a lead). */
export interface Seat {
  role: SeatRole;
  leadId: string;
}

/** The order seats are dealt in, round robin down a company's members out (spec §1.3). */
const SEAT_ORDER: readonly SeatRole[] = ['lead', 'second', 'third'];

/**
 * The seats of every company with members out, by robot id (spec §1.4): the members out (not isDockMuted, A1) of each
 * company in roster order, dealt lead, second, third round robin. A chair names its company's first lead; a lead
 * names itself. A freelancer, a docked member and a company with nobody out have none. Mute, Solo and the Audio Load
 * budget are not read (A3). Entries are in roster order. Pure.
 */
export function seatsAt(roster: readonly SeatRobot[]): ReadonlyMap<string, Seat> {
  const seats = new Map<string, Seat>();
  const dealt = new Map<string, { count: number; leadId: string }>();
  for (const robot of roster) {
    if (robot.companyId === undefined || isDockMuted(robot.docking, robot.activity)) continue;
    const company = dealt.get(robot.companyId) ?? { count: 0, leadId: robot.id };
    const role = SEAT_ORDER[company.count % SEAT_ORDER.length];
    seats.set(robot.id, { role, leadId: role === 'lead' ? robot.id : company.leadId });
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

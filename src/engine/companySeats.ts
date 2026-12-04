// ========================================
// THE COMPANY'S SEATS (docs/specs/COMPANY_MELODY.md)
// ========================================
// A company out sings its lead's melody by seat: its members out, in roster order, dealt lead, second chair, third
// chair round robin; a chair sings its lead's notes moved along the chord's ladder. Pure: everything is worked out
// from the roster, the world key, the chord and the lead's events handed in. No store, no clock, no Tone, no GSAP.
import type { Robot } from '../types/Robot';
import { isDockMuted } from '../utils/robotAudibility';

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

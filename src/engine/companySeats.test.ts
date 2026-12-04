import { describe, expect, it } from 'vitest';

import { DockingState, type RobotActivity } from '../types/Robot';
import { type Seat, type SeatRobot, seatsAt } from './companySeats';

/** A roster robot: out (Active, working) unless told otherwise. */
function bot(
  id: string,
  companyId?: string,
  docking: DockingState = DockingState.Active,
  activity: RobotActivity = 'working',
): SeatRobot {
  return { id, companyId, docking, activity };
}

/** The seat map as plain [id, role, leadId] rows in the map's order. */
function rows(seats: ReadonlyMap<string, Seat>): [string, string, string][] {
  return [...seats].map(([id, seat]) => [id, seat.role, seat.leadId]);
}

// The seats (docs/specs/COMPANY_MELODY.md §1.3, §1.4): each company's members that are out, in roster order, dealt
// lead, second, third round robin. Ids are deliberately out of sort order so the roster, not the id, decides.
describe('seatsAt', () => {
  it('three out give lead, second, third in roster order, each naming the lead', () => {
    const roster = [bot('r9', 'a'), bot('r2', 'a'), bot('r5', 'a')];
    expect(rows(seatsAt(roster))).toEqual([
      ['r9', 'lead', 'r9'],
      ['r2', 'second', 'r9'],
      ['r5', 'third', 'r9'],
    ]);
  });

  it('four out give lead, second, third, lead; a lead names itself', () => {
    const roster = [bot('r9', 'a'), bot('r2', 'a'), bot('r5', 'a'), bot('r1', 'a')];
    expect(rows(seatsAt(roster))).toEqual([
      ['r9', 'lead', 'r9'],
      ['r2', 'second', 'r9'],
      ['r5', 'third', 'r9'],
      ['r1', 'lead', 'r1'],
    ]);
  });

  it('six out go round twice; the second round of chairs follows the first lead', () => {
    const roster = ['f', 'e', 'd', 'c', 'b', 'a'].map((id) => bot(id, 'co'));
    expect(rows(seatsAt(roster))).toEqual([
      ['f', 'lead', 'f'],
      ['e', 'second', 'f'],
      ['d', 'third', 'f'],
      ['c', 'lead', 'c'],
      ['b', 'second', 'f'],
      ['a', 'third', 'f'],
    ]);
  });

  it('two out give lead and second', () => {
    expect(rows(seatsAt([bot('r7', 'a'), bot('r3', 'a')]))).toEqual([
      ['r7', 'lead', 'r7'],
      ['r3', 'second', 'r7'],
    ]);
  });

  it('one out is a lead alone', () => {
    expect(rows(seatsAt([bot('r7', 'a')]))).toEqual([['r7', 'lead', 'r7']]);
  });

  it('a company with nobody out has no seats; an empty roster has none', () => {
    const home = [bot('r1', 'a', DockingState.Docked, 'charging'), bot('r2', 'a', DockingState.Docked, 'charging')];
    expect(seatsAt(home).size).toBe(0);
    expect(seatsAt([]).size).toBe(0);
  });

  it('a docked first member is skipped and the seats close up: the second member leads', () => {
    const roster = [
      bot('r1', 'a', DockingState.Docked, 'charging'),
      bot('r2', 'a'),
      bot('r3', 'a'),
      bot('r4', 'a'),
    ];
    expect(rows(seatsAt(roster))).toEqual([
      ['r2', 'lead', 'r2'],
      ['r3', 'second', 'r2'],
      ['r4', 'third', 'r2'],
    ]);
  });

  it('a docked member in the middle is skipped and the members after it close up', () => {
    const roster = [bot('r1', 'a'), bot('r2', 'a', DockingState.Docked, 'charging'), bot('r3', 'a')];
    expect(rows(seatsAt(roster))).toEqual([
      ['r1', 'lead', 'r1'],
      ['r3', 'second', 'r1'],
    ]);
  });

  it('a member landed Docked but still returning or entering is out; at charging it is not', () => {
    for (const activity of ['returning', 'entering'] as const) {
      const roster = [bot('r1', 'a', DockingState.Docked, activity), bot('r2', 'a')];
      expect(rows(seatsAt(roster))).toEqual([
        ['r1', 'lead', 'r1'],
        ['r2', 'second', 'r1'],
      ]);
    }
  });

  it('a recalled member swimming home is out and keeps its seat', () => {
    const roster = [bot('r1', 'a', DockingState.Recalled, 'returning'), bot('r2', 'a'), bot('r3', 'a')];
    expect(rows(seatsAt(roster))).toEqual([
      ['r1', 'lead', 'r1'],
      ['r2', 'second', 'r1'],
      ['r3', 'third', 'r1'],
    ]);
  });

  it('an Undocking member (still in its station) is not yet out', () => {
    const roster = [bot('r1', 'a', DockingState.Undocking, 'charging'), bot('r2', 'a')];
    expect(rows(seatsAt(roster))).toEqual([['r2', 'lead', 'r2']]);
  });

  it('a robot with no activity yet (not in the store) is out, as isDockMuted reads it', () => {
    const roster: SeatRobot[] = [
      { id: 'r1', companyId: 'a', docking: DockingState.Docked, activity: undefined as unknown as RobotActivity },
      bot('r2', 'a'),
    ];
    expect(rows(seatsAt(roster))).toEqual([
      ['r1', 'lead', 'r1'],
      ['r2', 'second', 'r1'],
    ]);
  });

  it('freelancers have no seat, out or not', () => {
    const roster = [bot('f1'), bot('r1', 'a'), bot('f2'), bot('r2', 'a'), bot('f3', undefined, DockingState.Docked, 'charging')];
    const seats = seatsAt(roster);
    expect(seats.has('f1')).toBe(false);
    expect(seats.has('f2')).toBe(false);
    expect(seats.has('f3')).toBe(false);
    expect(rows(seats)).toEqual([
      ['r1', 'lead', 'r1'],
      ['r2', 'second', 'r1'],
    ]);
  });

  it('two companies out at once, interleaved on the roster, each have their own lead and round', () => {
    const roster = [bot('a1', 'A'), bot('b1', 'B'), bot('a2', 'A'), bot('b2', 'B'), bot('b3', 'B'), bot('a3', 'A')];
    const seats = seatsAt(roster);
    expect(seats.get('a1')).toEqual({ role: 'lead', leadId: 'a1' });
    expect(seats.get('a2')).toEqual({ role: 'second', leadId: 'a1' });
    expect(seats.get('a3')).toEqual({ role: 'third', leadId: 'a1' });
    expect(seats.get('b1')).toEqual({ role: 'lead', leadId: 'b1' });
    expect(seats.get('b2')).toEqual({ role: 'second', leadId: 'b1' });
    expect(seats.get('b3')).toEqual({ role: 'third', leadId: 'b1' });
  });

  it('the roster order decides, not the ids nor any company list: the same robots reordered reseat', () => {
    // Company.robotIds might read r1, r2, r3; seatsAt takes no company, so only the roster's order counts.
    const forward = seatsAt([bot('r1', 'a'), bot('r2', 'a'), bot('r3', 'a')]);
    const backward = seatsAt([bot('r3', 'a'), bot('r2', 'a'), bot('r1', 'a')]);
    expect(forward.get('r1')).toEqual({ role: 'lead', leadId: 'r1' });
    expect(backward.get('r3')).toEqual({ role: 'lead', leadId: 'r3' });
    expect(backward.get('r1')).toEqual({ role: 'third', leadId: 'r3' });
  });

  it('Mute and Solo change nothing: a muted lead still leads', () => {
    const plain = [bot('r1', 'a'), bot('r2', 'a'), bot('r3', 'a')];
    const moded = [
      { ...bot('r1', 'a'), audioMode: 'mute' },
      { ...bot('r2', 'a'), audioMode: 'solo' },
      { ...bot('r3', 'a'), audioMode: 'highlight' },
    ];
    expect(rows(seatsAt(moded))).toEqual(rows(seatsAt(plain)));
  });

  it('is pure: the same roster gives the same map twice, and the roster is not changed', () => {
    const roster = [bot('r1', 'a'), bot('f1'), bot('r2', 'a'), bot('b1', 'B')];
    const before = JSON.stringify(roster);
    expect(rows(seatsAt(roster))).toEqual(rows(seatsAt(roster)));
    expect(JSON.stringify(roster)).toBe(before);
  });
});

import alea from 'alea';
import { describe, expect, it } from 'vitest';

import { DockingState, type MelodyEvent, type RobotActivity } from '../types/Robot';
import {
  chairInterval,
  chairSlot,
  leadSounding,
  type Seat,
  seatChair,
  type SeatRobot,
  seatsAt,
} from './companySeats';
import { chordLadder, chordRow, stepInPalette } from './harmonySystem';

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

// A chair's seeded version (docs/specs/COMPANY_MELODY.md §1.5, A7): the stream world:seat:robot, its direction on the
// first draw, then one roll per sixteenth of the bar, sixteen of them, used or not.
describe('seatChair', () => {
  const KEY = '12:68';

  it('reads the stream world:seat:robot: the direction under one half, then sixteen rolls', () => {
    for (const robotId of ['r-1', 'r-2', 'robot-abc', 'x']) {
      const rand = alea(`${KEY}:seat:${robotId}`);
      const up = rand() < 0.5;
      const rolls = Array.from({ length: 16 }, () => rand());
      expect(seatChair(KEY, robotId), robotId).toEqual({ up, rolls });
    }
  });

  it('gives exactly sixteen rolls, each under 1', () => {
    const { rolls } = seatChair(KEY, 'r-1');
    expect(rolls).toHaveLength(16);
    for (const roll of rolls) {
      expect(roll).toBeGreaterThanOrEqual(0);
      expect(roll).toBeLessThan(1);
    }
  });

  it('gives the same robot the same chair twice, two robots different chairs, one robot different chairs in two worlds', () => {
    expect(seatChair(KEY, 'r-1')).toEqual(seatChair(KEY, 'r-1'));
    expect(seatChair(KEY, 'r-1').rolls).not.toEqual(seatChair(KEY, 'r-2').rolls);
    expect(seatChair(KEY, 'r-1').rolls).not.toEqual(seatChair('0:0', 'r-1').rolls);
  });

  it('points up for about half of robots: within three points of 50 % over 2,000 ids', () => {
    let up = 0;
    for (let i = 0; i < 2000; i++) if (seatChair(KEY, `robot-${i}`).up) up++;
    expect(Math.abs(up / 2000 - 0.5)).toBeLessThan(0.03);
  });
});

// A roll read against its role's table (spec §1.5; Crawford's tables of 2026-12-01).
describe('chairInterval', () => {
  it('reads the second chair as 2 under 0.90, 1 under 0.97, 0 otherwise; a roll on a boundary goes to the later one', () => {
    const at = (roll: number) => chairInterval('second', roll);
    expect([0, 0.5, 0.89].map(at)).toEqual([2, 2, 2]);
    expect([0.9, 0.96].map(at)).toEqual([1, 1]);
    expect([0.97, 0.99, 0.999999].map(at)).toEqual([0, 0, 0]);
  });

  it('reads the third chair as 3 under 0.35, 4 under 0.60, 5 otherwise; a roll on a boundary goes to the later one', () => {
    const at = (roll: number) => chairInterval('third', roll);
    expect([0, 0.2, 0.34].map(at)).toEqual([3, 3, 3]);
    expect([0.35, 0.59].map(at)).toEqual([4, 4]);
    expect([0.6, 0.99, 0.999999].map(at)).toEqual([5, 5, 5]);
  });

  it('over 10,000 even rolls sits within two points of 90 / 7 / 3 and 35 / 25 / 40', () => {
    const shares = (role: 'second' | 'third', intervals: number[]) => {
      const counts = intervals.map(() => 0);
      for (let i = 0; i < 10000; i++) counts[intervals.indexOf(chairInterval(role, (i + 0.5) / 10000))]++;
      return counts.map((count) => count / 10000);
    };
    const near = (got: number[], want: number[]) =>
      got.forEach((share, i) => expect(Math.abs(share - want[i])).toBeLessThan(0.02));
    near(shares('second', [2, 1, 0]), [0.9, 0.07, 0.03]);
    near(shares('third', [3, 4, 5]), [0.35, 0.25, 0.4]);
  });
});

/** A lead event on the grid's first sixteenth. */
function ev(noteIndex: number, octave: number, pitchStep?: number): MelodyEvent {
  return { id: 'e', startStep: 1, length: '4n', noteIndex, octave, ...(pitchStep === undefined ? {} : { pitchStep }) };
}

// C G E D B C E G: the ladder C D E G B at slots 0 3 2 1 4.
const CGE = chordRow(0);

// The lead's note as it sounds (spec §1.5, A6): its slot moved pitchStep places as stepInPalette moves it.
describe('leadSounding', () => {
  it('a home event (no pitchStep) is its own slot and octave', () => {
    expect(leadSounding(CGE, ev(2, 4), [3, 5])).toEqual({ noteIndex: 2, octave: 4 });
    expect(leadSounding(CGE, ev(6, 3), undefined)).toEqual({ noteIndex: 6, octave: 3 });
    expect(leadSounding(CGE, ev(1, 5, 0), [3, 5])).toEqual({ noteIndex: 1, octave: 5 });
  });

  it('a home event outside the range is not turned: the engine sounds it where it is written', () => {
    expect(leadSounding(CGE, ev(2, 6), [3, 4])).toEqual({ noteIndex: 2, octave: 6 });
  });

  it('an event with no octave sounds in octave 4, as the engine reads it', () => {
    const event = { ...ev(2, 0), octave: undefined } as unknown as MelodyEvent;
    expect(leadSounding(CGE, event, undefined)).toEqual({ noteIndex: 2, octave: 4 });
  });

  it('a stepped event lands where stepInPalette lands it, the octave carried across the top', () => {
    // Up one from B4 is C5: slot 0, octave 5.
    expect(leadSounding(CGE, ev(4, 4, 1), undefined)).toEqual({ noteIndex: 0, octave: 5 });
    // Down one from C4 is B3.
    expect(leadSounding(CGE, ev(0, 4, -1), [3, 5])).toEqual({ noteIndex: 4, octave: 3 });
  });

  it('a stepped event is turned back inside the range: up one from B4 in [3, 4] is G4', () => {
    expect(leadSounding(CGE, ev(4, 4, 1), [3, 4])).toEqual({ noteIndex: 1, octave: 4 });
  });

  it('a step onto a class the chord holds twice lands on its first slot', () => {
    // Up one from D4 (slot 3) is E4: E is at slots 2 and 6, so slot 2.
    expect(leadSounding(CGE, ev(3, 4, 1), undefined)).toEqual({ noteIndex: 2, octave: 4 });
  });

  it('agrees with stepInPalette for every slot, step and row, inside a range', () => {
    for (let row = 0; row < 12; row++) {
      const palette = chordRow(row);
      for (let slot = 0; slot < 8; slot++) {
        for (let step = -4; step <= 4; step++) {
          const heard = stepInPalette(palette, slot, 4, step, [3, 5]);
          const got = leadSounding(palette, ev(slot, 4, step), [3, 5]);
          expect(palette[got.noteIndex]).toBe(heard.note);
          expect(got.octave).toBe(heard.octave);
        }
      }
    }
  });
});

// The slot a chair sings (spec §1.5, A8): interval rungs along the ladder laid over the chair's range, in its
// direction, falling by one while there is no room.
describe('chairSlot', () => {
  it('two rungs up from the bottom of a five-rung chord: C4 up two is E4', () => {
    expect(chairSlot(CGE, { noteIndex: 0, octave: 4 }, 2, true, [4, 4])).toEqual({ noteIndex: 2, octave: 4 });
  });

  it('two rungs down: E4 down two is C4; an interval of 0 is the lead own rung', () => {
    expect(chairSlot(CGE, { noteIndex: 2, octave: 4 }, 2, false, [4, 4])).toEqual({ noteIndex: 0, octave: 4 });
    expect(chairSlot(CGE, { noteIndex: 1, octave: 4 }, 0, true, [4, 4])).toEqual({ noteIndex: 1, octave: 4 });
  });

  it('with a one-octave range a move past the top falls to the largest that fits: G4 up two is B4', () => {
    expect(chairSlot(CGE, { noteIndex: 1, octave: 4 }, 2, true, [4, 4])).toEqual({ noteIndex: 4, octave: 4 });
  });

  it('a move from the top rung upward in a one-octave range is the lead own slot', () => {
    expect(chairSlot(CGE, { noteIndex: 4, octave: 4 }, 3, true, [4, 4])).toEqual({ noteIndex: 4, octave: 4 });
  });

  it('a move from the bottom rung downward in a one-octave range is the lead own slot', () => {
    expect(chairSlot(CGE, { noteIndex: 0, octave: 4 }, 2, false, [4, 4])).toEqual({ noteIndex: 0, octave: 4 });
    // D4 down two has room for one: C4.
    expect(chairSlot(CGE, { noteIndex: 3, octave: 4 }, 2, false, [4, 4])).toEqual({ noteIndex: 0, octave: 4 });
  });

  it('with two octaves of range it walks into the next octave: G4 up two is C5, C4 down two is G3', () => {
    expect(chairSlot(CGE, { noteIndex: 1, octave: 4 }, 2, true, [4, 5])).toEqual({ noteIndex: 0, octave: 5 });
    expect(chairSlot(CGE, { noteIndex: 0, octave: 4 }, 2, false, [3, 4])).toEqual({ noteIndex: 1, octave: 3 });
  });

  it('with two octaves it falls only past the range end: G4 up five is G5, G5 up five is B5', () => {
    expect(chairSlot(CGE, { noteIndex: 1, octave: 4 }, 5, true, [4, 5])).toEqual({ noteIndex: 1, octave: 5 });
    expect(chairSlot(CGE, { noteIndex: 1, octave: 5 }, 5, true, [4, 5])).toEqual({ noteIndex: 4, octave: 5 });
  });

  it('a chord with a repeated class moves by classes, not slots', () => {
    // G C E C G E B D: the ladder C D E G B at slots 1 7 2 0 6. C at slot 3 (a repeat) up two is E (slot 2);
    // G at slot 4 (a repeat) up one is B (slot 6).
    const repeats = ['G', 'C', 'E', 'C', 'G', 'E', 'B', 'D'];
    expect(chairSlot(repeats, { noteIndex: 3, octave: 4 }, 2, true, [4, 4])).toEqual({ noteIndex: 2, octave: 4 });
    expect(chairSlot(repeats, { noteIndex: 4, octave: 4 }, 1, true, [4, 4])).toEqual({ noteIndex: 6, octave: 4 });
    // A lead on a repeat with no room moves to its class's rung slot, the same note.
    expect(chairSlot(repeats, { noteIndex: 4, octave: 4 }, 0, true, [4, 4])).toEqual({ noteIndex: 0, octave: 4 });
  });

  it('starts from the lead octave when it is inside the range, else from the range middle', () => {
    // Lead E6, range [3, 4]: the middle is 3, so E3 up two is B3.
    expect(chairSlot(CGE, { noteIndex: 2, octave: 6 }, 2, true, [3, 4])).toEqual({ noteIndex: 4, octave: 3 });
    // Lead E2, range [3, 5]: the middle is 4, so E4 down one is D4.
    expect(chairSlot(CGE, { noteIndex: 2, octave: 2 }, 1, false, [3, 5])).toEqual({ noteIndex: 3, octave: 4 });
    // Lead E5, range [3, 5]: inside, so E5 up two is B5.
    expect(chairSlot(CGE, { noteIndex: 2, octave: 5 }, 2, true, [3, 5])).toEqual({ noteIndex: 4, octave: 5 });
  });

  it('a lead outside the range with no room at all gives its slot in the chair start octave', () => {
    // Lead B6, range [4, 4]: start B4, up has no room.
    expect(chairSlot(CGE, { noteIndex: 4, octave: 6 }, 2, true, [4, 4])).toEqual({ noteIndex: 4, octave: 4 });
  });

  it('every result is a ladder slot inside the range, min(interval, room) rungs from the start', () => {
    for (let row = 0; row < 12; row++) {
      const palette = chordRow(row);
      const ladder = chordLadder(palette);
      const rungOf = (slot: number) => ladder.findIndex((s) => palette[s] === palette[slot]);
      for (let slot = 0; slot < 8; slot++) {
        for (const [lo, hi] of [[4, 4], [3, 5], [2, 3]] as const) {
          for (const leadOctave of [1, 3, 4, 6]) {
            for (let interval = 0; interval <= 5; interval++) {
              for (const up of [true, false]) {
                const got = chairSlot(palette, { noteIndex: slot, octave: leadOctave }, interval, up, [lo, hi]);
                expect(ladder).toContain(got.noteIndex);
                expect(got.octave).toBeGreaterThanOrEqual(lo);
                expect(got.octave).toBeLessThanOrEqual(hi);
                const startOctave = leadOctave >= lo && leadOctave <= hi ? leadOctave : Math.floor((lo + hi) / 2);
                const from = startOctave * ladder.length + rungOf(slot);
                const room = up ? (hi + 1) * ladder.length - 1 - from : from - lo * ladder.length;
                const to = got.octave * ladder.length + ladder.indexOf(got.noteIndex);
                expect(Math.abs(to - from)).toBe(Math.min(interval, room));
                if (to !== from) expect(to > from).toBe(up);
              }
            }
          }
        }
      }
    }
  });
});

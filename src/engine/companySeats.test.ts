import alea from 'alea';
import { describe, expect, it } from 'vitest';

import { DockingState, type MelodyEvent, type RobotActivity } from '../types/Robot';
import {
  chairEvents,
  chairInterval,
  chairSlot,
  leadSounding,
  type Seat,
  seatChair,
  type SeatRobot,
  seatsAt,
} from './companySeats';
import { chordLadder, pitchClass, stepInPalette, voiceChord } from './harmonySystem';
import { ROLES } from '../data/chordRoles';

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

  // Gate A (Crawford, 2026-12-03): "a fourth member should play the first lead's melody".
  it('four out give lead, second, third, lead; the later lead names the first lead', () => {
    const roster = [bot('r9', 'a'), bot('r2', 'a'), bot('r5', 'a'), bot('r1', 'a')];
    expect(rows(seatsAt(roster))).toEqual([
      ['r9', 'lead', 'r9'],
      ['r2', 'second', 'r9'],
      ['r5', 'third', 'r9'],
      ['r1', 'lead', 'r9'],
    ]);
  });

  it('seven out: the third round opens on another later lead, naming the first', () => {
    const roster = ['g', 'f', 'e', 'd', 'c', 'b', 'a'].map((id) => bot(id, 'co'));
    expect(seatsAt(roster).get('a')).toEqual({ role: 'lead', leadId: 'g' });
  });

  it('a later lead in each of two interleaved companies names its own company first lead', () => {
    const roster = ['a1', 'b1', 'a2', 'b2', 'a3', 'b3', 'a4', 'b4'].map((id) => bot(id, id[0]));
    const seats = seatsAt(roster);
    expect(seats.get('a4')).toEqual({ role: 'lead', leadId: 'a1' });
    expect(seats.get('b4')).toEqual({ role: 'lead', leadId: 'b1' });
  });

  it('six out go round twice; the later lead and the second round of chairs all follow the first lead', () => {
    const roster = ['f', 'e', 'd', 'c', 'b', 'a'].map((id) => bot(id, 'co'));
    expect(rows(seatsAt(roster))).toEqual([
      ['f', 'lead', 'f'],
      ['e', 'second', 'f'],
      ['d', 'third', 'f'],
      ['c', 'lead', 'f'],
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

// A group behind laid on its members' own melodies (docs/specs/HOW_BUSY.md §1.8; Task 26): seatsAt takes the section's
// robots on their own melodies and gives none of them a seat. The members not in the set sit among themselves.
describe('seatsAt with robots on their own melodies (HOW_BUSY Task 26)', () => {
  it('a company wholly in the set has no seats', () => {
    const roster = [bot('r1', 'a'), bot('r2', 'a'), bot('r3', 'a')];
    expect(rows(seatsAt(roster, new Set(['r1', 'r2', 'r3'])))).toEqual([]);
  });

  it('with no set, or an empty one, the seats are today\'s exactly', () => {
    const roster = [bot('a1', 'A'), bot('f1'), bot('b1', 'B'), bot('a2', 'A'), bot('b2', 'B', DockingState.Docked, 'charging'), bot('a3', 'A'), bot('a4', 'A')];
    const today = [
      ['a1', 'lead', 'a1'],
      ['b1', 'lead', 'b1'],
      ['a2', 'second', 'a1'],
      ['a3', 'third', 'a1'],
      ['a4', 'lead', 'a1'],
    ];
    expect(rows(seatsAt(roster))).toEqual(today);
    expect(rows(seatsAt(roster, undefined))).toEqual(today);
    expect(rows(seatsAt(roster, new Set()))).toEqual(today);
  });

  it('a member moved in mid-section, not in the set, is a lead alone and names itself', () => {
    // r1 and r2 were laid on their own melodies; r3 joined company a after the section's first bar.
    const roster = [bot('r1', 'a'), bot('r3', 'a'), bot('r2', 'a')];
    expect(rows(seatsAt(roster, new Set(['r1', 'r2'])))).toEqual([['r3', 'lead', 'r3']]);
  });

  it('the members of a company not in the set sit among themselves, in roster order', () => {
    const roster = [bot('r1', 'a'), bot('r2', 'a'), bot('r3', 'a'), bot('r4', 'a')];
    expect(rows(seatsAt(roster, new Set(['r1', 'r3'])))).toEqual([
      ['r2', 'lead', 'r2'],
      ['r4', 'second', 'r2'],
    ]);
  });

  it('the set reaches only its own robots: another company is seated as today', () => {
    const roster = [bot('a1', 'A'), bot('b1', 'B'), bot('a2', 'A'), bot('b2', 'B')];
    expect(rows(seatsAt(roster, new Set(['a1', 'a2'])))).toEqual([
      ['b1', 'lead', 'b1'],
      ['b2', 'second', 'b1'],
    ]);
  });

  it('a robot in the set is absent from the map, whatever else it is: out, docked or a freelancer', () => {
    const roster = [bot('r1', 'a'), bot('r2', 'a', DockingState.Docked, 'charging'), bot('f1'), bot('r3', 'a')];
    const seats = seatsAt(roster, new Set(['r1', 'r2', 'f1']));
    for (const id of ['r1', 'r2', 'f1']) expect(seats.has(id), id).toBe(false);
    expect(rows(seats)).toEqual([['r3', 'lead', 'r3']]);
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

// C G E D B C E G (the old chord table's row 0, a fixture since Task 26): the ladder C D E G B at slots 0 3 2 1 4.
const CGE = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
/** The chords swept (CHORD_GRAMMAR Task 26): every role in C as the recipe voices it, at one colour and two by turns,
 *  so roots on most pitch classes and ladders of four and five rungs, fifteen chords where the old table had twelve
 *  rows (every key at both colours, 360, times the sweeps out in a full run). */
const VOICED = ROLES.map((role, i) => voiceChord(role.name, 'C', i % 2 === 0 ? 2 : 1).notes);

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

  it('agrees with stepInPalette for every slot, step and voiced chord, inside a range', () => {
    for (const palette of VOICED) {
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

  // The pitch step masked (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 35): on a leaving row the lead is heard as the
  // engine's step sounds it, along the chord tones only, so it never sounds a bridge tone it was not written on.
  describe('with the chord-tone mask (CHORD_GRAMMAR Task 35)', () => {
    // IV in C leaving for V: F C A G A F# A C, the F# in slot 5 a bridge tone.
    const LEAVING = ['F', 'C', 'A', 'G', 'A', 'F#', 'A', 'C'];
    const TONES = [true, true, true, true, true, false, true, true];

    it('a stepped event steps over the bridge tone: up one from F4 is G4, down one from G4 is F4', () => {
      expect(leadSounding(LEAVING, ev(0, 4, 1), undefined), 'precondition: unmasked, F#4').toEqual({ noteIndex: 5, octave: 4 });
      expect(leadSounding(LEAVING, ev(0, 4, 1), undefined, TONES)).toEqual({ noteIndex: 3, octave: 4 });
      expect(leadSounding(LEAVING, ev(3, 4, -1), [3, 5], TONES)).toEqual({ noteIndex: 0, octave: 4 });
    });

    it('a home event on the bridge tone is its own slot: the note written there sounds', () => {
      expect(leadSounding(LEAVING, ev(5, 4), [3, 5], TONES)).toEqual({ noteIndex: 5, octave: 4 });
    });

    it('agrees with stepInPalette under the mask for every slot and step, and never sounds the bridge slot when stepped', () => {
      for (let slot = 0; slot < 8; slot++) {
        for (let step = -4; step <= 4; step++) {
          const heard = stepInPalette(LEAVING, slot, 4, step, [3, 5], TONES);
          const got = leadSounding(LEAVING, ev(slot, 4, step), [3, 5], TONES);
          expect(LEAVING[got.noteIndex], `${slot} ${step}`).toBe(heard.note);
          expect(got.octave, `${slot} ${step}`).toBe(heard.octave);
          if (step !== 0) expect(TONES[got.noteIndex], `${slot} ${step}`).toBe(true);
        }
      }
    });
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
    for (const palette of VOICED) {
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

// The ladder from chord tones (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 27): a chair never lands on a slot its
// chord's mask marks a bridge tone.
describe('chairSlot with a chord-tone mask', () => {
  // A leaving row of I in C: G# in slot 7 a bridge tone. Unmasked the ladder is C D E G G# A (six rungs); masked,
  // C D E G A at slots 0 3 2 1 4.
  const LEAVING = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
  const SLOT_7_BRIDGE = [true, true, true, true, true, true, true, false];

  it('steps over the bridge tone: E4 up two is A4, not G#4; G4 up one is A4', () => {
    expect(chairSlot(LEAVING, { noteIndex: 2, octave: 4 }, 2, true, [4, 5])).toEqual({ noteIndex: 7, octave: 4 });
    expect(chairSlot(LEAVING, { noteIndex: 2, octave: 4 }, 2, true, [4, 5], SLOT_7_BRIDGE)).toEqual({ noteIndex: 4, octave: 4 });
    expect(chairSlot(LEAVING, { noteIndex: 1, octave: 4 }, 1, true, [4, 5], SLOT_7_BRIDGE)).toEqual({ noteIndex: 4, octave: 4 });
    expect(chairSlot(LEAVING, { noteIndex: 4, octave: 4 }, 1, false, [4, 5], SLOT_7_BRIDGE)).toEqual({ noteIndex: 1, octave: 4 });
  });

  it('the ladder has one rung fewer, so the octave turns a rung sooner: C4 up five is C5, not A4', () => {
    expect(chairSlot(LEAVING, { noteIndex: 0, octave: 4 }, 5, true, [4, 5])).toEqual({ noteIndex: 4, octave: 4 });
    expect(chairSlot(LEAVING, { noteIndex: 0, octave: 4 }, 5, true, [4, 5], SLOT_7_BRIDGE)).toEqual({ noteIndex: 0, octave: 5 });
  });

  it('every slot true moves as no mask, for every voiced chord, slot, interval and direction', () => {
    const ALL = [true, true, true, true, true, true, true, true];
    for (const palette of VOICED) {
      for (let slot = 0; slot < 8; slot++) {
        for (let interval = 0; interval <= 5; interval++) {
          for (const up of [true, false]) {
            const lead = { noteIndex: slot, octave: 4 };
            expect(chairSlot(palette, lead, interval, up, [3, 5], ALL)).toEqual(chairSlot(palette, lead, interval, up, [3, 5]));
          }
        }
      }
    }
  });

  // A lead may sing the bridge tone itself (its slot 7 on a leaving bar, Task 35). Claude's fill-in, for Gate R3: the
  // chair counts from the chord tone next to it in the chair's own direction, so an interval of 0 is that tone.
  it('a lead on the bridge tone moves from the chord tone next to it in the chair direction', () => {
    const fromBridge = (interval: number, up: boolean, range: [number, number]) =>
      chairSlot(LEAVING, { noteIndex: 7, octave: 4 }, interval, up, range, SLOT_7_BRIDGE);
    // G#4 up: 0 is A4, 1 is C5, 2 is D5.
    expect(fromBridge(0, true, [4, 5])).toEqual({ noteIndex: 4, octave: 4 });
    expect(fromBridge(1, true, [4, 5])).toEqual({ noteIndex: 0, octave: 5 });
    expect(fromBridge(2, true, [4, 5])).toEqual({ noteIndex: 3, octave: 5 });
    // G#4 down: 0 is G4, 2 is D4.
    expect(fromBridge(0, false, [4, 5])).toEqual({ noteIndex: 1, octave: 4 });
    expect(fromBridge(2, false, [4, 5])).toEqual({ noteIndex: 3, octave: 4 });
    // Up from G#4 in a one-octave range: A4 fits, past it there is no room.
    expect(fromBridge(3, true, [4, 4])).toEqual({ noteIndex: 4, octave: 4 });
  });

  it('a lead on a bridge tone past the ladder ends, with no room that way, takes the chord tone the other way', () => {
    // B a bridge tone above every rung of C G E D A C E B: up from B4 in [4, 4] would be C5; A4 instead.
    const aboveAll = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'B'];
    expect(chairSlot(aboveAll, { noteIndex: 7, octave: 4 }, 0, true, [4, 4], SLOT_7_BRIDGE)).toEqual({ noteIndex: 4, octave: 4 });
    // With room it is C5.
    expect(chairSlot(aboveAll, { noteIndex: 7, octave: 4 }, 0, true, [4, 5], SLOT_7_BRIDGE)).toEqual({ noteIndex: 0, octave: 5 });
    // C# a bridge tone below every rung of D A F# E B D F# C#: down from C#4 in [4, 4] would be B3; D4 instead.
    const belowAll = ['D', 'A', 'F#', 'E', 'B', 'D', 'F#', 'C#'];
    expect(chairSlot(belowAll, { noteIndex: 7, octave: 4 }, 2, false, [4, 4], SLOT_7_BRIDGE)).toEqual({ noteIndex: 0, octave: 4 });
    expect(chairSlot(belowAll, { noteIndex: 7, octave: 4 }, 0, false, [3, 4], SLOT_7_BRIDGE)).toEqual({ noteIndex: 4, octave: 3 });
  });

  it('never lands on a bridge tone, inside the range, for any lead, interval, direction and range', () => {
    // Each voiced chord with a bridge tone in slot 7, then in slots 6 and 7: a class the chord does not hold.
    for (const palette of VOICED) {
      const held = new Set(palette.map(pitchClass));
      const off = ['C#', 'D#', 'F#', 'G#', 'A#', 'C', 'D', 'E', 'F', 'G', 'A', 'B'].filter((name) => !held.has(pitchClass(name)));
      for (const bridges of [[7], [6, 7]]) {
        const notes = palette.map((name, slot) => (bridges.includes(slot) ? off[bridges.indexOf(slot)] : name));
        const tones = notes.map((_, slot) => !bridges.includes(slot));
        const ladder = chordLadder(notes, tones);
        for (let slot = 0; slot < 8; slot++) {
          for (const [lo, hi] of [[4, 4], [3, 5]] as const) {
            for (let interval = 0; interval <= 5; interval++) {
              for (const up of [true, false]) {
                const got = chairSlot(notes, { noteIndex: slot, octave: 4 }, interval, up, [lo, hi], tones);
                const label = `${notes.join(' ')} slot ${slot} ${interval} ${up ? 'up' : 'down'} [${lo}, ${hi}]`;
                expect(tones[got.noteIndex], label).toBe(true);
                expect(ladder, label).toContain(got.noteIndex);
                expect(got.octave, label).toBeGreaterThanOrEqual(lo);
                expect(got.octave, label).toBeLessThanOrEqual(hi);
              }
            }
          }
        }
      }
    }
  });
});

// A chair's bar from its lead's (spec §1.5, A9, A10): the lead's rhythm note for note, each slot moved by the roll of
// its note's sixteenth.
describe('chairEvents', () => {
  /** A chair whose rolls are 0.5 (second: 2, third: 4) except where given, by sixteenth. */
  function handChair(up: boolean, rollsAt: Record<number, number> = {}) {
    return { up, rolls: Array.from({ length: 16 }, (_, i) => rollsAt[i + 1] ?? 0.5) };
  }

  // On C G E D B C E G, ranges [4, 5]: C4 at 1, G4 at 5 (rested, accented), E4 on the repeat slot 6 at 9 (a tied
  // length), and B4 stepped up one (sounding C5) at 13.
  const LEAD: MelodyEvent[] = [
    { id: 'a', startStep: 1, length: '4n', noteIndex: 0, octave: 4 },
    { id: 'b', startStep: 5, length: '8n', noteIndex: 1, octave: 4, rest: 0.25, mark: 'accent' },
    { id: 'c', startStep: 9, length: '4n', noteIndex: 6, octave: 4, sixteenths: 3 },
    { id: 'd', startStep: 13, length: '4n', noteIndex: 4, octave: 4, pitchStep: 1, pitchLocked: true },
  ];
  // Rolls: 0.5 at 1 and 13, 0.95 at 5, 0.99 at 9.
  const CHAIR = handChair(true, { 5: 0.95, 9: 0.99 });

  it('a second chair moves each note by the roll of its sixteenth, keeping the lead rhythm, marks and ids', () => {
    expect(chairEvents(CGE, LEAD, 'second', CHAIR, [4, 5], [4, 5])).toEqual([
      // 2 up from C4: E4.
      { id: 'a', startStep: 1, length: '4n', noteIndex: 2, octave: 4 },
      // 1 up from G4: B4.
      { id: 'b', startStep: 5, length: '8n', noteIndex: 4, octave: 4, rest: 0.25, mark: 'accent' },
      // 0: E4, at its class's first slot.
      { id: 'c', startStep: 9, length: '4n', noteIndex: 2, octave: 4, sixteenths: 3 },
      // The lead sounds C5; 2 up: E5. No pitchStep, no pitchLocked.
      { id: 'd', startStep: 13, length: '4n', noteIndex: 2, octave: 5 },
    ]);
  });

  it('a third chair on the same bar and rolls sings different slots from the second', () => {
    const third = chairEvents(CGE, LEAD, 'third', CHAIR, [4, 5], [4, 5]);
    // 4 up from C4: B4; 5 up from G4: G5; 5 up from E4: E5; 4 up from C5: B5.
    expect(third.map((e) => [e.noteIndex, e.octave])).toEqual([
      [4, 4],
      [1, 5],
      [2, 5],
      [4, 5],
    ]);
    const second = chairEvents(CGE, LEAD, 'second', CHAIR, [4, 5], [4, 5]);
    expect(third.map((e) => [e.noteIndex, e.octave])).not.toEqual(second.map((e) => [e.noteIndex, e.octave]));
  });

  it('follows the direction: a chair down moves each note down', () => {
    const down = chairEvents(CGE, LEAD.slice(0, 1), 'second', handChair(false), [4, 5], [3, 5]);
    // 2 down from C4: G3.
    expect(down.map((e) => [e.noteIndex, e.octave])).toEqual([[1, 3]]);
  });

  it('follows a developed lead as heard: the stepped note is moved from where it sounds', () => {
    const [moved] = chairEvents(CGE, [LEAD[3]], 'second', handChair(true), [4, 4], [4, 5]);
    // In a [4, 4] lead range B4 up one turns back to G4; 2 up from G4 is C5.
    expect([moved.noteIndex, moved.octave]).toEqual([0, 5]);
    expect('pitchStep' in moved).toBe(false);
  });

  it('a note added later in start order leaves the other notes harmony unchanged (the roll is keyed on the sixteenth)', () => {
    // In order, the second and third notes would take rolls 2 and 3; keyed on the sixteenth they take 9 and 13.
    const chair = handChair(true, { 2: 0.95, 3: 0.99 });
    const sparse = [LEAD[0], LEAD[2]];
    const filled = [LEAD[0], { ...LEAD[1], startStep: 3 }, LEAD[2]];
    const before = chairEvents(CGE, sparse, 'second', chair, [4, 5], [4, 5]);
    const after = chairEvents(CGE, filled, 'second', chair, [4, 5], [4, 5]);
    expect(after[0]).toEqual(before[0]);
    expect(after[2]).toEqual(before[1]);
    // And the note's own roll at sixteenth 3 (0.99, interval 0) is what the added note took.
    expect([after[1].noteIndex, after[1].octave]).toEqual([1, 4]);
  });

  it('agrees with leadSounding then chairSlot on each note, for a seeded chair', () => {
    const chair = seatChair('12:68', 'r-3');
    for (const role of ['second', 'third'] as const) {
      const got = chairEvents(CGE, LEAD, role, chair, [4, 5], [3, 5]);
      LEAD.forEach((event, i) => {
        const want = chairSlot(
          CGE,
          leadSounding(CGE, event, [4, 5]),
          chairInterval(role, chair.rolls[event.startStep - 1]),
          chair.up,
          [3, 5],
        );
        expect({ noteIndex: got[i].noteIndex, octave: got[i].octave }).toEqual(want);
      });
    }
  });

  it('hands the chord-tone mask to chairSlot: the bar differs only where a move lands on or crosses the bridge tone', () => {
    // C G E D A C E G# with G# (slot 7) a bridge tone; a second chair up, 2 rungs on every note (rolls 0.5).
    const leaving = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
    const tones = [true, true, true, true, true, true, true, false];
    const lead: MelodyEvent[] = [
      { id: 'a', startStep: 1, length: '4n', noteIndex: 0, octave: 4 },
      { id: 'b', startStep: 5, length: '4n', noteIndex: 2, octave: 4 },
      { id: 'c', startStep: 9, length: '4n', noteIndex: 1, octave: 4 },
      { id: 'd', startStep: 13, length: '4n', noteIndex: 4, octave: 4 },
    ];
    const at = (events: MelodyEvent[]) => events.map((e) => [leaving[e.noteIndex], e.octave]);
    const plain = chairEvents(leaving, lead, 'second', handChair(true), [4, 5], [4, 5]);
    const masked = chairEvents(leaving, lead, 'second', handChair(true), [4, 5], [4, 5], tones);
    // C4 up two and A4 up two pass no G#: alike. E4 up two lands on G#4, G4 up two crosses it: one rung further.
    expect(at(plain)).toEqual([['E', 4], ['G#', 4], ['A', 4], ['D', 5]]);
    expect(at(masked)).toEqual([['E', 4], ['A', 4], ['C', 5], ['D', 5]]);
    // The same as chairSlot with the mask, note for note.
    lead.forEach((event, i) => {
      expect({ noteIndex: masked[i].noteIndex, octave: masked[i].octave }).toEqual(
        chairSlot(leaving, { noteIndex: event.noteIndex, octave: 4 }, 2, true, [4, 5], tones),
      );
    });
  });

  // The pitch step masked (CHORD_GRAMMAR Task 35): the lead is heard along the chord tones (leadSounding with the mask),
  // so a chair moves from the note the lead sounds, never from a bridge tone it was stepped onto unmasked.
  it('hands the mask to leadSounding too: a lead stepped down from G4 is heard on F4, not the bridge F#4', () => {
    // IV in C leaving for V: F C A G A F# A C, F# (slot 5) a bridge tone; a second chair up, 2 rungs (rolls 0.5).
    const leaving = ['F', 'C', 'A', 'G', 'A', 'F#', 'A', 'C'];
    const tones = [true, true, true, true, true, false, true, true];
    const stepped: MelodyEvent[] = [{ id: 'g', startStep: 1, length: '4n', noteIndex: 3, octave: 4, pitchStep: -1 }];
    const [moved] = chairEvents(leaving, stepped, 'second', handChair(true), [4, 5], [4, 5], tones);
    // Heard on F4 (rung F of C F G A), up two is A4. Heard on F#4, the rung above it, G, up two would be C5.
    expect([leaving[moved.noteIndex], moved.octave]).toEqual(['A', 4]);
    expect({ noteIndex: moved.noteIndex, octave: moved.octave }).toEqual(
      chairSlot(leaving, leadSounding(leaving, stepped[0], [4, 5], tones), 2, true, [4, 5], tones),
    );
  });

  it('a lead role returns the events as given; an empty bar is empty; the lead bar is not changed', () => {
    const before = JSON.stringify(LEAD);
    expect(chairEvents(CGE, LEAD, 'lead', CHAIR, [4, 5], [4, 5])).toEqual(LEAD);
    expect(chairEvents(CGE, [], 'second', CHAIR, [4, 5], [4, 5])).toEqual([]);
    chairEvents(CGE, LEAD, 'third', CHAIR, [4, 5], [4, 5]);
    expect(JSON.stringify(LEAD)).toBe(before);
  });
});

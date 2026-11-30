// ========================================
// IMPORTS
// ========================================
// The sweep of docs/specs/WORLD_MELODY.md §5.1 over the tunes of the 121 sim worlds, in its own file so it runs in
// parallel with the unit file (as melodyDevelopment.worlds.test.ts does).
import { describe, it, expect } from 'vitest';
import { singersTune, tiesAway, worldTune } from './worldTune';
import type { TuneSinger, WorldTune } from './worldTune';
import { commonNotes, paletteForMeasure } from './harmonySystem';
import { worldKeyOf } from './melodyJourney';
import { NOTE_INDEX_WEIGHTS } from './melodyGenerator';
import { SIM_SEED_COORDS } from '../systems/lifecycleSim';
import { TUNE_BARS, TUNE_LONG_MIN_SIXTEENTHS } from '../constants';

// ========================================
// THE WORLDS
// ========================================
interface SweepWorld {
  key: string;
  tune: WorldTune;
}

/** Every sim world's tune, keyed as the engine keys a world: its coordinates. */
const WORLDS: SweepWorld[] = SIM_SEED_COORDS.map((coordinates) => {
  const key = worldKeyOf(coordinates);
  return { key, tune: worldTune(key) };
});

// ========================================
// HELPERS
// ========================================
/** The two bars in sixteenths. */
const GRID = 16 * TUNE_BARS;

/** Collects every world's failure of `check`, so a miss names the world and the run makes one assertion. */
function sweep(check: (world: SweepWorld) => string | null): string[] {
  const misses: string[] = [];
  for (const world of WORLDS) {
    const miss = check(world);
    if (miss) misses.push(`${world.key}: ${miss}`);
  }
  return misses.slice(0, 20);
}

/** The sixteenths a tune's notes of one kind cover. */
const covered = (tune: WorldTune, long: boolean) =>
  tune.notes.filter((note) => note.sixteenths >= TUNE_LONG_MIN_SIXTEENTHS === long).reduce((sum, note) => sum + note.sixteenths, 0);

/** Every chord the table plays, read a measure at a time over four laps of today's table: no count of how many
 *  measures a chord holds. */
const CHORDS: string[][] = (() => {
  const byNotes = new Map<string, string[]>();
  for (let measure = 0; measure < 96; measure++) {
    const palette = paletteForMeasure(measure);
    byNotes.set(palette.join(' '), palette);
  }
  return [...byNotes.values()];
})();

/** Every floor a robot's attack can have, in sixteenths: 1, where it sings every note, to a whole bar. */
const FLOORS = Array.from({ length: 16 }, (_, i) => i + 1);

/** Semitones above C: the sweep's own reading of a note name, not the module's. */
const SEMIS: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11,
};

/** How many semitones apart two notes are, the short way round. */
const apart = (a: string, b: string) => Math.min(Math.abs(SEMIS[a] - SEMIS[b]), 12 - Math.abs(SEMIS[a] - SEMIS[b]));

/** Singers whose attack reaches every note: a seeded robot's three octaves low, middle and high, and one octave. */
const SINGERS: TuneSinger[] = [
  { floor: 1, octaveRange: [3, 5] },
  { floor: 1, octaveRange: [1, 3] },
  { floor: 1, octaveRange: [5, 7] },
  { floor: 1, octaveRange: [4, 4] },
];

// ========================================
// TESTS
// ========================================
describe('worldTune over the 121 sim worlds (spec §5.1)', () => {
  it('sweeps every world, each with a tune of its own key', () => {
    expect(WORLDS).toHaveLength(121);
    expect(new Set(WORLDS.map((world) => world.key)).size).toBe(121);
  });

  it('gives every world at least one note', () => {
    expect(sweep(({ tune }) => (tune.notes.length > 0 ? null : 'no note'))).toEqual([]);
  });

  it('never overlaps two notes or leaves the two bars', () => {
    expect(sweep(({ tune }) => {
      for (const [i, note] of tune.notes.entries()) {
        if (!Number.isInteger(note.start) || !Number.isInteger(note.sixteenths) || note.sixteenths < 1) return `a note off the grid at ${note.start}`;
        const end = note.start + note.sixteenths;
        if (note.start < 0 || end > GRID) return `a note outside the two bars at ${note.start}`;
        if (i + 1 < tune.notes.length && end > tune.notes[i + 1].start) return `notes overlap at ${note.start}`;
      }
      return null;
    })).toEqual([]);
  });

  it('meets the long share exactly, and covers no more short sixteenths than the short share', () => {
    expect(sweep(({ tune }) => {
      if (covered(tune, true) !== tune.shares.long) return `${covered(tune, true)} long sixteenths of ${tune.shares.long}`;
      return covered(tune, false) <= tune.shares.short ? null : `${covered(tune, false)} short sixteenths of ${tune.shares.short}`;
    })).toEqual([]);
    // The shares aimed for are the two bars, whatever was met.
    expect(sweep(({ tune }) => (tune.shares.long + tune.shares.short + tune.shares.rest === GRID ? null : 'the shares do not sum to the two bars'))).toEqual([]);
  });

  it('keeps every note as a place in the commonest notes, 0 to 7', () => {
    expect(sweep(({ tune }) => {
      const off = tune.notes.find((note) => !Number.isInteger(note.common) || note.common < 0 || note.common >= NOTE_INDEX_WEIGHTS.length);
      return off ? `a place of ${off.common}` : null;
    })).toEqual([]);
    expect(NOTE_INDEX_WEIGHTS).toHaveLength(8);
  });

  it('is led by each of long notes, short notes and rests somewhere on the grid', () => {
    // Precondition for the checks above: the 121 worlds are not all one kind of tune.
    expect([...new Set(WORLDS.map(({ tune }) => tune.leader))].sort()).toEqual(['long', 'rest', 'short']);
  });
});

describe('singersTune over the 121 sim worlds, on every chord the table plays (spec §5.1, §5.5)', () => {
  it('reads the chords a measure at a time, and finds several', () => {
    expect(CHORDS.length).toBeGreaterThan(1);
  });

  it('plays every note from a slot of its chord, 0 to 7, in an octave of the singer, one event a note', () => {
    let read = 0;
    expect(sweep(({ tune }) => {
      for (const palette of CHORDS) {
        for (const singer of SINGERS) {
          const events = singersTune(tune, palette, singer).flat();
          if (events.length !== tune.notes.length) return `${events.length} events on ${palette.join(' ')}, and ${tune.notes.length} notes`;
          for (const event of events) {
            if (!Number.isInteger(event.noteIndex) || event.noteIndex < 0 || event.noteIndex > 7) return `slot ${event.noteIndex} on ${palette.join(' ')}`;
            if (palette[event.noteIndex] === undefined) return `no note on slot ${event.noteIndex} of ${palette.join(' ')}`;
            if (event.octave < singer.octaveRange[0] || event.octave > singer.octaveRange[1]) return `octave ${event.octave} outside ${singer.octaveRange}`;
          }
          read += events.length;
        }
      }
      return null;
    })).toEqual([]);
    expect(read).toBeGreaterThan(10_000);
  });

  it('plays every note as itself where the chord holds it, and as a chord note no further off than any other where it does not', () => {
    // The sweep's own reading of a chord: every note a tune sounds is a note of its measure's chord (spec §5.5), the
    // nearest there is, and the octave makes a bend the small step it looks like. In three octaves the middle one has
    // room for a bend either way.
    const names = commonNotes();
    const [singer] = SINGERS;
    const middle = Math.floor((singer.octaveRange[0] + singer.octaveRange[1]) / 2);
    let held = 0;
    let bent = 0;
    let acrossTheOctave = 0;
    expect(sweep(({ tune }) => {
      for (const palette of CHORDS) {
        const events = singersTune(tune, palette, singer).flat();
        for (const [i, note] of tune.notes.entries()) {
          const name = names[note.common];
          const played = palette[events[i].noteIndex];
          const nearest = Math.min(...palette.map((chordNote) => apart(chordNote, name)));
          const bend = SEMIS[played] + 12 * (events[i].octave - middle) - SEMIS[name];
          if (Math.abs(bend) !== nearest) return `${name} plays as ${played}${events[i].octave} on ${palette.join(' ')}, and a chord note is ${nearest} away`;
          if (events[i].noteIndex !== palette.findIndex((chordNote) => SEMIS[chordNote] === SEMIS[played])) return `${played} not from its first slot on ${palette.join(' ')}`;
          if (nearest === 0) held++;
          else bent++;
          if (events[i].octave !== middle) acrossTheOctave++;
        }
      }
      return null;
    })).toEqual([]);
    // Preconditions: the worlds' tunes are held on some chords and bent on others, some bends across C or B.
    expect(held).toBeGreaterThan(1000);
    expect(bent).toBeGreaterThan(1000);
    expect(acrossTheOctave).toBeGreaterThan(10);
  });

  it('writes every event inside its bar, at the note length', () => {
    expect(sweep(({ tune }) => {
      for (const palette of CHORDS) {
        const bars = singersTune(tune, palette, SINGERS[0]);
        if (bars.length !== TUNE_BARS) return `${bars.length} bars`;
        const written = bars.flatMap((events, bar) => events.map((event) => `${bar * 16 + event.startStep - 1}+${event.sixteenths}`));
        if (bars.some((events) => events.some((event) => event.startStep < 1 || event.startStep > 16))) return 'a start step outside 1 to 16';
        if (written.join(' ') !== tune.notes.map((note) => `${note.start}+${note.sixteenths}`).join(' ')) return `on ${palette.join(' ')}: ${written.join(' ')}`;
      }
      return null;
    })).toEqual([]);
  });
});

describe('a slow singer over the 121 sim worlds, at every floor from 1 to 16 (spec §1.8, §5.1)', () => {
  /** What a singer with a floor sings of a tune on a chord: each event with the sixteenth it starts on, counted from
   *  the tune's first. */
  const sungAt = (tune: WorldTune, floor: number, palette: string[] = CHORDS[0]) =>
    singersTune(tune, palette, { floor, octaveRange: [3, 5] }).flatMap((events, bar) => events.map((event) => ({ ...event, start: bar * 16 + event.startStep - 1 })));

  it('sings at least one note of every tune at every floor', () => {
    expect(sweep(({ tune }) => {
      for (const floor of FLOORS) if (sungAt(tune, floor).length === 0) return `no note at a floor of ${floor}`;
      return null;
    })).toEqual([]);
  });

  it('keeps every note the floor reaches and no other; where it reaches none, the tune longest note alone, the earliest of equals', () => {
    let standIns = 0;
    expect(sweep(({ tune }) => {
      for (const floor of FLOORS) {
        const reached = tune.notes.filter((note) => note.sixteenths >= floor);
        const longest = Math.max(...tune.notes.map((note) => note.sixteenths));
        const want = reached.length > 0 ? reached : [tune.notes.find((note) => note.sixteenths === longest)!];
        if (reached.length === 0) standIns++;
        const got = sungAt(tune, floor).map((event) => event.start);
        if (got.join(' ') !== want.map((note) => note.start).join(' ')) return `at a floor of ${floor}: starts ${got.join(' ')}, not ${want.map((note) => note.start).join(' ')}`;
      }
      return null;
    })).toEqual([]);
    // Precondition: many tunes have no note 16 long, so the longest note stands in.
    expect(standIns).toBeGreaterThan(100);
  });

  it('sounds each kept note on through the notes tied into it: to the end of the last note before the next kept one, never shorter than written', () => {
    let tied = 0;
    expect(sweep(({ tune }) => {
      for (const floor of FLOORS) {
        const sung = sungAt(tune, floor);
        for (const [i, event] of sung.entries()) {
          const own = tune.notes.find((note) => note.start === event.start)!;
          // The notes from this one up to the next kept note: the last of them is where it stops sounding.
          const until = i + 1 < sung.length ? sung[i + 1].start : Infinity;
          const through = tune.notes.filter((note) => note.start >= event.start && note.start < until);
          const last = through[through.length - 1];
          const end = event.start + (event.sixteenths ?? 0);
          if (end !== last.start + last.sixteenths) return `at a floor of ${floor}: the note on ${event.start} ends on ${end}, not ${last.start + last.sixteenths}`;
          if (end < own.start + own.sixteenths) return `at a floor of ${floor}: the note on ${event.start} is cut short`;
          if (through.length > 1) tied++;
        }
      }
      return null;
    })).toEqual([]);
    expect(tied).toBeGreaterThan(1000);
  });

  it('names a singer slow (tiesAway) exactly when it sounds fewer notes than a floor of 1, at floors 1 to 7 (spec B §1.5)', () => {
    let slow = 0;
    let quick = 0;
    expect(sweep(({ tune }) => {
      const whole = sungAt(tune, 1).length;
      for (let floor = 1; floor <= 7; floor++) {
        const fewer = sungAt(tune, floor).length < whole;
        if (tiesAway(tune, floor) !== fewer) return `at a floor of ${floor}: tiesAway ${tiesAway(tune, floor)}, fewer notes ${fewer}`;
        if (fewer) slow++;
        else quick++;
      }
      return null;
    })).toEqual([]);
    // Precondition: both answers are met, many times.
    expect(slow).toBeGreaterThan(100);
    expect(quick).toBeGreaterThan(100);
  });

  it('keeps each kept note on the pitch it was struck on, on every chord', () => {
    expect(sweep(({ tune }) => {
      for (const palette of CHORDS) {
        const written = new Map(sungAt(tune, 1, palette).map((event) => [event.id, event]));
        for (const floor of FLOORS) {
          for (const event of sungAt(tune, floor, palette)) {
            const asWritten = written.get(event.id);
            if (!asWritten) return `at a floor of ${floor}: an event that is no note of the tune`;
            if (event.noteIndex !== asWritten.noteIndex || event.octave !== asWritten.octave || event.start !== asWritten.start) {
              return `at a floor of ${floor} on ${palette.join(' ')}: the note on ${event.start} moved`;
            }
          }
        }
      }
      return null;
    })).toEqual([]);
  });
});

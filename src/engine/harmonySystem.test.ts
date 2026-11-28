import { describe, expect, it } from 'vitest';

import { commonLadder, commonNotes, nextChordStart, noteOnChord, paletteForMeasure, stepInPalette } from './harmonySystem';

// The palette is a pure function of the measure (docs/specs/ONE_MUSIC_CLOCK.md §4.3): no repeat, no stored palette,
// so nothing here mocks the clock.
describe('paletteForMeasure', () => {
  // The twelve entries as literal note content, so a drift in the table or the index math fails on a wrong note.
  const ENTRIES = [
    ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'],
    ['C', 'G', 'F', 'D', 'A', 'C', 'F', 'F'],
    ['D', 'A', 'F', 'D', 'A', 'C', 'F', 'D'],
    ['F', 'G', 'B', 'D', 'G', 'D', 'G', 'G'],
    ['G', 'D', 'B', 'A', 'B', 'D', 'A', 'G'],
    ['A', 'D', 'C', 'G', 'E', 'C', 'A', 'E'],
    ['Bb', 'D', 'C', 'G', 'F', 'C', 'Bb', 'F'],
    ['Bb', 'Eb', 'C', 'G', 'F', 'D', 'Bb', 'Eb'],
    ['Ab', 'Eb', 'C', 'G', 'Ab', 'D', 'Ab', 'Eb'],
    ['Db', 'F', 'C', 'Ab', 'Bb', 'Db', 'Ab', 'F'],
    ['B', 'F#', 'D#', 'C#', 'A', 'B', 'D#', 'F#'],
    ['E', 'C', 'G#', 'D', 'Bb', 'E', 'G#', 'B'],
  ];
  // Measure m plays entry floor(m / 2) % 12, written out rather than recomputed.
  const ENTRY_AT_MEASURE = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 0, 0];

  it.each(ENTRY_AT_MEASURE.map((entry, measure) => [measure, entry]))('measure %i plays entry %i', (measure, entry) => {
    expect(paletteForMeasure(measure)).toEqual(ENTRIES[entry]);
  });

  it('holds each entry for two measures: 1 is still entry 0, 23 still entry 11', () => {
    expect(paletteForMeasure(1)).toEqual(ENTRIES[0]);
    expect(paletteForMeasure(23)).toEqual(ENTRIES[11]);
  });

  it('wraps on every lap, not only the first: measure 24 and 48 give entry 0, 241 entry 0, 263 entry 11', () => {
    expect(paletteForMeasure(24)).toEqual(ENTRIES[0]);
    expect(paletteForMeasure(48)).toEqual(ENTRIES[0]);
    expect(paletteForMeasure(241)).toEqual(ENTRIES[0]);
    expect(paletteForMeasure(263)).toEqual(ENTRIES[11]);
  });

  it('returns a copy: mutating the result leaves the next call unchanged', () => {
    const first = paletteForMeasure(4);
    first[0] = 'Z';
    first.push('X');
    expect(paletteForMeasure(4)).toEqual(ENTRIES[2]);
    expect(paletteForMeasure(5)).toEqual(ENTRIES[2]);
  });
});

// A neighbour (docs/specs/MELODY_JOURNEY.md §1.4, §1.7): the palette's distinct pitch classes in rising order, moved
// through pitchStep places from the event's own class, the octave carried across the top and the bottom.
describe('stepInPalette', () => {
  // C G E D B C E G: the classes C, D, E, G, B. Slots: 0 C, 1 G, 2 E, 3 D, 4 B.
  const CGE = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];

  it('steps through the classes in pitch order, not slot order: up one from E4 is G4', () => {
    expect(stepInPalette(CGE, 2, 4, 1)).toEqual({ note: 'G', octave: 4 });
  });

  it('carries the octave across the top: up one from B4 is C5', () => {
    expect(stepInPalette(CGE, 4, 4, 1)).toEqual({ note: 'C', octave: 5 });
  });

  it('carries the octave across the bottom: down one from C4 is B3', () => {
    expect(stepInPalette(CGE, 0, 4, -1)).toEqual({ note: 'B', octave: 3 });
  });

  it('a pitchStep of 0 is the palette own note at the event octave', () => {
    expect(stepInPalette(CGE, 1, 3, 0)).toEqual({ note: 'G', octave: 3 });
    expect(stepInPalette(CGE, 7, 5, 0)).toEqual({ note: 'G', octave: 5 });
  });

  it('two steps are two single steps, either way and across the octave', () => {
    const once = (slotNote: { note: string; octave: number }, dir: number) =>
      stepInPalette(CGE, CGE.indexOf(slotNote.note), slotNote.octave, dir);
    for (const [slot, octave] of [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 2]] as const) {
      const start = { note: CGE[slot], octave };
      expect(stepInPalette(CGE, slot, octave, 2)).toEqual(once(once(start, 1), 1));
      expect(stepInPalette(CGE, slot, octave, -2)).toEqual(once(once(start, -1), -1));
    }
    // Written out: up two from G4 is C5, down two from D4 is B3, up five from C4 is C5 (a full lap of five classes).
    expect(stepInPalette(CGE, 1, 4, 2)).toEqual({ note: 'C', octave: 5 });
    expect(stepInPalette(CGE, 3, 4, -2)).toEqual({ note: 'B', octave: 3 });
    expect(stepInPalette(CGE, 0, 4, 5)).toEqual({ note: 'C', octave: 5 });
  });

  it('a one-class palette steps by octaves', () => {
    const one = ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A'];
    expect(stepInPalette(one, 3, 4, 1)).toEqual({ note: 'A', octave: 5 });
    expect(stepInPalette(one, 3, 4, -2)).toEqual({ note: 'A', octave: 2 });
  });

  it('reads sharps and flats: in Db F C Ab Bb the classes are C Db F Ab Bb', () => {
    const flats = ['Db', 'F', 'C', 'Ab', 'Bb', 'Db', 'Ab', 'F'];
    expect(stepInPalette(flats, 2, 4, 1)).toEqual({ note: 'Db', octave: 4 });
    expect(stepInPalette(flats, 4, 4, 1)).toEqual({ note: 'C', octave: 5 });
    expect(stepInPalette(flats, 1, 4, 1)).toEqual({ note: 'Ab', octave: 4 });
    const sharps = ['B', 'F#', 'D#', 'C#', 'A', 'B', 'D#', 'F#'];
    // C# D# F# A B: down one from C#4 is B3; up one from D#4 is F#4.
    expect(stepInPalette(sharps, 3, 4, -1)).toEqual({ note: 'B', octave: 3 });
    expect(stepInPalette(sharps, 2, 4, 1)).toEqual({ note: 'F#', octave: 4 });
  });

  it('at the top of octaveRange the step turns back: up one from B5 in [3, 5] is G5', () => {
    expect(stepInPalette(CGE, 4, 5, 1, [3, 5])).toEqual({ note: 'G', octave: 5 });
  });

  it('at the bottom of octaveRange the step turns back: down one from C3 in [3, 5] is D3', () => {
    expect(stepInPalette(CGE, 0, 3, -1, [3, 5])).toEqual({ note: 'D', octave: 3 });
  });

  it('a step that stays inside the range is not turned: up one from B4 in [3, 5] is C5', () => {
    expect(stepInPalette(CGE, 4, 4, 1, [3, 5])).toEqual({ note: 'C', octave: 5 });
  });

  it('when the opposite step leaves too, the event own note plays', () => {
    // A one-octave range and a one-class palette: either way leaves it.
    const one = ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A'];
    expect(stepInPalette(one, 0, 4, 1, [4, 4])).toEqual({ note: 'A', octave: 4 });
    // Five classes, a one-octave range, six steps: up and down both leave.
    expect(stepInPalette(CGE, 2, 4, 6, [4, 4])).toEqual({ note: 'E', octave: 4 });
  });

  it('every step from every slot of every palette lands inside the range when the event is inside it', () => {
    for (let measure = 0; measure < 24; measure += 2) {
      const palette = paletteForMeasure(measure);
      for (let slot = 0; slot < 8; slot++) {
        for (const octave of [3, 4]) {
          for (let step = -7; step <= 7; step++) {
            const { octave: out } = stepInPalette(palette, slot, octave, step, [3, 4]);
            expect(out).toBeGreaterThanOrEqual(3);
            expect(out).toBeLessThanOrEqual(4);
          }
        }
      }
    }
  });
});

// The notes the chords use most (docs/specs/WORLD_MELODY.md §1.6): a world's tune keeps each of its notes as a place
// in this list. A note is a pitch class, so a sharp and its flat are one, under the spelling the table gives first.
describe('commonNotes', () => {
  const TODAY = ['D', 'C', 'G', 'F', 'A', 'B', 'Bb', 'Ab'];

  it('gives the eight notes the most chords hold, commonest first: D, C, G, F, A, B, Bb, Ab', () => {
    // Held by 10, 9, 8, 6, 5, 5, 4 and 3 of the twelve chords. A comes before B on slots (8 against 7). Ab, counted
    // with the last chord's G#, comes before Eb and E, three chords each, on slots (7 against 6 and 6).
    expect(commonNotes()).toEqual(TODAY);
  });

  it('ranks the table paletteForMeasure plays', () => {
    const played: string[][] = [];
    for (let measure = 0; measure < 24; measure += 2) played.push(paletteForMeasure(measure));
    expect(commonNotes(played)).toEqual(commonNotes());
  });

  it('ranks by chords before slots, and by slots between notes that as many chords hold', () => {
    // E is in two chords, a slot in each. G, B and A are in one chord, with seven, four and three slots.
    const table = [
      ['E', 'G', 'G', 'G', 'G', 'G', 'G', 'G'],
      ['E', 'A', 'A', 'A', 'B', 'B', 'B', 'B'],
    ];
    expect(commonNotes(table)).toEqual(['E', 'G', 'B', 'A']);
  });

  it('ranks notes equal on chords and slots from C upward, whichever the table names first', () => {
    const fromBDown = [['B', 'A', 'F#', 'Eb', 'D', 'C#', 'C', 'Bb']];
    expect(commonNotes(fromBDown)).toEqual(['C', 'C#', 'D', 'Eb', 'F#', 'A', 'Bb', 'B']);
  });

  it('counts a sharp and its flat as one note, under the spelling the table gives first', () => {
    // G# and Ab are one note in two chords; C and D are in one each. Counted apart, G# and Ab would rank last.
    const sharpFirst = [
      ['G#', 'C', 'C', 'C', 'C', 'C', 'C', 'C'],
      ['Ab', 'D', 'D', 'D', 'D', 'D', 'D', 'D'],
    ];
    expect(commonNotes(sharpFirst)).toEqual(['G#', 'C', 'D']);
    expect(commonNotes([sharpFirst[1], sharpFirst[0]])).toEqual(['Ab', 'C', 'D']);
  });

  it('gives eight of a table with more notes, every note of one with fewer, and none of an empty table', () => {
    // Seven notes are in both chords, Bb and Eb in one each: Eb, the lower from C, is the eighth and Bb is left out.
    const nineNotes = [
      ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb'],
      ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Eb'],
    ];
    expect(commonNotes(nineNotes)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Eb']);
    expect(commonNotes([['G', 'G', 'D', 'D', 'G', 'G', 'D', 'D']])).toEqual(['D', 'G']);
    expect(commonNotes([])).toEqual([]);
  });

  it('returns a copy: changing the result leaves the next call unchanged', () => {
    const first = commonNotes();
    first[0] = 'Z';
    first.pop();
    expect(commonNotes()).toEqual(TODAY);
  });
});

// A tune note on a chord (docs/specs/WORLD_MELODY.md §1.7): the slot that holds it, or the closest chord note where
// the chord lacks it, and the octave a bend across C or B moves it by.
describe('commonLadder', () => {
  it('lists the places of the commonest notes from C upward: today C D F G Ab A Bb B', () => {
    const names = commonNotes();
    expect(names).toEqual(['D', 'C', 'G', 'F', 'A', 'B', 'Bb', 'Ab']);
    expect(commonLadder()).toEqual([1, 0, 3, 2, 7, 4, 6, 5]);
    expect(commonLadder().map((place) => names[place])).toEqual(['C', 'D', 'F', 'G', 'Ab', 'A', 'Bb', 'B']);
  });

  it('names every place once, as many as commonNotes has, for a table a test writes', () => {
    const table = [['B', 'E', 'G'], ['E', 'G', 'B'], ['A', 'E']];
    // Commonest first: E, G, B, A. From C upward: E, G, A, B.
    expect(commonNotes(table)).toEqual(['E', 'G', 'B', 'A']);
    expect(commonLadder(table)).toEqual([0, 1, 3, 2]);
  });

  it('reads a sharp and its flat as one pitch, wherever the spelling puts its letter', () => {
    // Cb is B, the top of the ladder, and B# is C, the bottom.
    const table = [['Cb', 'F', 'B#'], ['Cb', 'F'], ['Cb']];
    expect(commonNotes(table)).toEqual(['Cb', 'F', 'B#']);
    expect(commonLadder(table)).toEqual([2, 1, 0]);
  });

  it('hands out a list of its own: a write to one changes no later read', () => {
    const first = commonLadder();
    first.reverse();
    expect(commonLadder()).toEqual([1, 0, 3, 2, 7, 4, 6, 5]);
  });
});

describe('noteOnChord', () => {
  // Slots: 0 C, 1 G, 2 E, 3 D, 4 B, then C, E and G again.
  const CGE = ['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'];
  // Slots: 0 G, 1 D, 2 B, 3 A.
  const GDB = ['G', 'D', 'B', 'A', 'B', 'D', 'A', 'G'];
  // Slots: 0 Db, 1 F, 2 C, 3 Ab, 4 Bb.
  const FLATS = ['Db', 'F', 'C', 'Ab', 'Bb', 'Db', 'Ab', 'F'];
  // Slots: 0 B, 1 F#, 2 D#, 3 C#, 4 A.
  const SHARPS = ['B', 'F#', 'D#', 'C#', 'A', 'B', 'D#', 'F#'];
  /** The tune notes a chord holds, as a caller hands them in. */
  const using = (...names: string[]) => new Set(names);

  it('plays a note the chord holds from the first slot that holds it, as written', () => {
    expect(noteOnChord(CGE, 'C')).toEqual({ noteIndex: 0, octaveShift: 0 });
    expect(noteOnChord(CGE, 'G')).toEqual({ noteIndex: 1, octaveShift: 0 });
    expect(noteOnChord(CGE, 'E')).toEqual({ noteIndex: 2, octaveShift: 0 });
    expect(noteOnChord(CGE, 'B')).toEqual({ noteIndex: 4, octaveShift: 0 });
  });

  it('finds a held note under either spelling: an Eb on a chord that spells it D#', () => {
    expect(noteOnChord(SHARPS, 'Eb')).toEqual({ noteIndex: 2, octaveShift: 0 });
    expect(noteOnChord(SHARPS, 'Db')).toEqual({ noteIndex: 3, octaveShift: 0 });
    expect(noteOnChord(FLATS, 'G#')).toEqual({ noteIndex: 3, octaveShift: 0 });
    expect(noteOnChord(FLATS, 'A#')).toEqual({ noteIndex: 4, octaveShift: 0 });
  });

  it('plays a note the chord lacks as the chord note fewest semitones away, down or up', () => {
    // On C G E D B: F is a semitone over E, F# a semitone under G, Ab a semitone over G, Bb a semitone under B.
    expect(noteOnChord(CGE, 'F')).toEqual({ noteIndex: 2, octaveShift: 0 });
    expect(noteOnChord(CGE, 'F#')).toEqual({ noteIndex: 1, octaveShift: 0 });
    expect(noteOnChord(CGE, 'Ab')).toEqual({ noteIndex: 1, octaveShift: 0 });
    expect(noteOnChord(CGE, 'Bb')).toEqual({ noteIndex: 4, octaveShift: 0 });
    // On G D B A nothing is a semitone from E or F: E plays as the D two under it, F as the G two over it.
    expect(noteOnChord(GDB, 'E')).toEqual({ noteIndex: 1, octaveShift: 0 });
    expect(noteOnChord(GDB, 'F')).toEqual({ noteIndex: 0, octaveShift: 0 });
  });

  it('moves a bend down past C an octave down, and a bend up past B an octave up', () => {
    // G D B A has no C: it plays as the B a semitone under it, which is in the octave below.
    expect(noteOnChord(GDB, 'C')).toEqual({ noteIndex: 2, octaveShift: -1 });
    // C G F D A has no B: it plays as the C a semitone over it, in the octave above.
    expect(noteOnChord(['C', 'G', 'F', 'D', 'A', 'C', 'F', 'F'], 'B')).toEqual({ noteIndex: 0, octaveShift: 1 });
    // Two semitones across: C as the Bb under it on Bb F G, Bb as the C over it on E C G.
    expect(noteOnChord(['Bb', 'F', 'G', 'Bb', 'F', 'G', 'Bb', 'F'], 'C')).toEqual({ noteIndex: 0, octaveShift: -1 });
    expect(noteOnChord(['E', 'C', 'G', 'E', 'C', 'G', 'E', 'C'], 'Bb')).toEqual({ noteIndex: 1, octaveShift: 1 });
  });

  it('two equally close and nothing in use: the lower, so on B F# D# C# A a C plays as the B under it', () => {
    // B is a semitone under C and C# a semitone over it; the B is in the octave below.
    expect(noteOnChord(SHARPS, 'C')).toEqual({ noteIndex: 0, octaveShift: -1 });
    expect(noteOnChord(SHARPS, 'C', using())).toEqual({ noteIndex: 0, octaveShift: -1 });
    // On C G E D B: Db, between C and D, plays as C; A, between G and B, plays as G.
    expect(noteOnChord(CGE, 'Db')).toEqual({ noteIndex: 0, octaveShift: 0 });
    expect(noteOnChord(CGE, 'A')).toEqual({ noteIndex: 1, octaveShift: 0 });
  });

  it('two equally close: the one the tune is not using on this chord', () => {
    expect(noteOnChord(SHARPS, 'C', using('B'))).toEqual({ noteIndex: 3, octaveShift: 0 });
    expect(noteOnChord(SHARPS, 'C', using('C#'))).toEqual({ noteIndex: 0, octaveShift: -1 });
    // The upper of the two can be past B: on Bb D C G F, a B plays as the C over it when the tune uses the Bb.
    const BB = ['Bb', 'D', 'C', 'G', 'F', 'C', 'Bb', 'F'];
    expect(noteOnChord(BB, 'B')).toEqual({ noteIndex: 0, octaveShift: 0 });
    expect(noteOnChord(BB, 'B', using('Bb'))).toEqual({ noteIndex: 2, octaveShift: 1 });
  });

  it('two equally close, both in use or neither: the lower', () => {
    expect(noteOnChord(SHARPS, 'C', using('B', 'C#'))).toEqual({ noteIndex: 0, octaveShift: -1 });
    expect(noteOnChord(SHARPS, 'C', using('D#', 'A'))).toEqual({ noteIndex: 0, octaveShift: -1 });
  });

  it('reads the notes in use by pitch class: a G# in use is the chord Ab', () => {
    // On Db F C Ab Bb an A sits between Ab and Bb; on B F# D# C# A a D sits between C# and D#.
    expect(noteOnChord(FLATS, 'A')).toEqual({ noteIndex: 3, octaveShift: 0 });
    expect(noteOnChord(FLATS, 'A', using('G#'))).toEqual({ noteIndex: 4, octaveShift: 0 });
    expect(noteOnChord(SHARPS, 'D')).toEqual({ noteIndex: 3, octaveShift: 0 });
    expect(noteOnChord(SHARPS, 'D', using('Db'))).toEqual({ noteIndex: 2, octaveShift: 0 });
  });

  it('settles only a tie by the notes in use: a closer note plays though the tune uses it', () => {
    expect(noteOnChord(CGE, 'F', using('E'))).toEqual({ noteIndex: 2, octaveShift: 0 });
    expect(noteOnChord(GDB, 'F', using('G'))).toEqual({ noteIndex: 0, octaveShift: 0 });
  });

  it('on a chord of one note, bends the short way to it, and six semitones off takes the lower way', () => {
    const allOf = (name: string) => [name, name, name, name, name, name, name, name];
    // Three semitones under C, in the octave below; four over B, in the octave above.
    expect(noteOnChord(allOf('A'), 'C')).toEqual({ noteIndex: 0, octaveShift: -1 });
    expect(noteOnChord(allOf('Eb'), 'B')).toEqual({ noteIndex: 0, octaveShift: 1 });
    // Six either way: the F# under C is an octave down, the C under F# is not.
    expect(noteOnChord(allOf('F#'), 'C')).toEqual({ noteIndex: 0, octaveShift: -1 });
    expect(noteOnChord(allOf('C'), 'F#')).toEqual({ noteIndex: 0, octaveShift: 0 });
  });

  it('an empty chord has nothing to bend to: slot 0, as written', () => {
    expect(noteOnChord([], 'C')).toEqual({ noteIndex: 0, octaveShift: 0 });
  });

  it('on every chord of the table, every note plays the first slot of a chord note no further off than any other, moved an octave only across C or B', () => {
    // Semitones above C: the oracle own table, not the module one.
    const SEMIS: Record<string, number> = {
      C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11,
    };
    const apart = (a: string, b: string) => Math.min(Math.abs(SEMIS[a] - SEMIS[b]), 12 - Math.abs(SEMIS[a] - SEMIS[b]));
    let bent = 0;
    let down = 0;
    let up = 0;
    for (let measure = 0; measure < 24; measure += 2) {
      const palette = paletteForMeasure(measure);
      for (const name of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
        const where = `${name} on ${palette.join(' ')}`;
        const { noteIndex, octaveShift } = noteOnChord(palette, name);
        const played = palette[noteIndex];
        expect(noteIndex, where).toBe(palette.findIndex((n) => SEMIS[n] === SEMIS[played]));
        // The bend as it sounds: the shift makes it the small step, never the long way round.
        const bend = SEMIS[played] + 12 * octaveShift - SEMIS[name];
        expect(Math.abs(bend), where).toBe(Math.min(...palette.map((n) => apart(n, name))));
        if (bend !== 0) bent++;
        if (octaveShift < 0) down++;
        if (octaveShift > 0) up++;
      }
    }
    // Preconditions: the table bends notes, and bends some across C and some across B.
    expect(bent).toBeGreaterThan(50);
    expect(down).toBeGreaterThan(0);
    expect(up).toBeGreaterThan(0);
  });
});

// Where a chord begins (docs/specs/WORLD_MELODY.md §1.9): the one read of how long a chord holds that leaves the
// module, so a caller that needs a chord boundary never counts a chord measures itself.
describe('nextChordStart', () => {
  it('gives a chord first measure itself', () => {
    // Today a chord holds two measures, so the even measures.
    for (const measure of [0, 2, 4, 22, 24, 46, 1000]) expect(nextChordStart(measure)).toBe(measure);
  });

  it('gives a measure inside a chord the first measure of the next chord', () => {
    expect(nextChordStart(1)).toBe(2);
    expect(nextChordStart(3)).toBe(4);
    // Across the end of the table: measure 23 is the last of the twelfth chord, and 24 starts the first again.
    expect(nextChordStart(23)).toBe(24);
    expect(nextChordStart(1001)).toBe(1002);
  });

  it('agrees with paletteForMeasure over the first 48 measures: the palette changes on every measure it returns, and on none it passes over', () => {
    const begins = (m: number) => m === 0 || paletteForMeasure(m).join() !== paletteForMeasure(m - 1).join();
    let inside = 0;
    for (let measure = 0; measure < 48; measure++) {
      // The oracle: walk on from the measure to the first one the palette changes on.
      let want = measure;
      while (!begins(want)) want++;
      expect(nextChordStart(measure), `measure ${measure}`).toBe(want);
      if (want !== measure) inside++;
    }
    // Precondition: some of those measures sit inside a chord, so both halves of the rule are read.
    expect(inside).toBeGreaterThan(0);
  });
});

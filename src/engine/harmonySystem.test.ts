import { describe, expect, it } from 'vitest';

import { KEYS, ROLES } from '../data/chordRoles';
import type { KeyName, Quality } from '../data/chordRoles';

import {
  chordLadder,
  chordScale,
  chordTones,
  pitchClass,
  spellChord,
  stepInPalette,
  voiceChord,
  type EighthNotes,
} from './harmonySystem';

// Every chord the app plays (CHORD_GRAMMAR Task 26): every role in every key at one and two colours, as voiceChord
// voices it. The twelve rows of the old table went with the stone; these are the palettes a step and a ladder now read.
const VOICED = KEYS.flatMap((key) =>
  ROLES.flatMap((role) => ([1, 2] as const).map((colours) => ({ label: `${role.name} in ${key} at ${colours}`, notes: voiceChord(role.name, key, colours).notes }))),
);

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

  it('every step from every slot of every voiced chord lands inside the range when the event is inside it', () => {
    for (const { label, notes } of VOICED) {
      for (let slot = 0; slot < 8; slot++) {
        for (const octave of [3, 4]) {
          for (let step = -7; step <= 7; step++) {
            const { octave: out } = stepInPalette(notes, slot, octave, step, [3, 4]);
            expect(out, `${label} slot ${slot} octave ${octave} step ${step}`).toBeGreaterThanOrEqual(3);
            expect(out, `${label} slot ${slot} octave ${octave} step ${step}`).toBeLessThanOrEqual(4);
          }
        }
      }
    }
  });
});

// A chord's ladder (docs/specs/COMPANY_MELODY.md §1.5; the parts bin's): the slots of its distinct pitch classes,
// lowest to highest from C, each the first slot that holds its class. Four to six rungs, one octave.
describe('chordLadder', () => {
  // Semitones above C, read independently of harmonySystem's own pitchClass.
  const SEMIS: Record<string, number> = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6,
    G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
  };

  it('every voiced chord: four or five rungs, each the first slot of a distinct class, in rising pitch class', () => {
    for (const { label, notes } of VOICED) {
      const ladder = chordLadder(notes);
      expect(ladder.length, label).toBeGreaterThanOrEqual(4);
      expect(ladder.length, label).toBeLessThanOrEqual(5);
      const classes = ladder.map((slot) => SEMIS[notes[slot]]);
      // Rising, so no class twice.
      for (let i = 1; i < classes.length; i++) expect(classes[i], label).toBeGreaterThan(classes[i - 1]);
      // Every class the chord holds has a rung.
      expect(new Set(classes), label).toEqual(new Set(notes.map((name) => SEMIS[name])));
      // Each rung is the first slot holding its class.
      for (const slot of ladder) {
        expect(notes.findIndex((name) => SEMIS[name] === SEMIS[notes[slot]]), label).toBe(slot);
      }
    }
  });

  it('the old table s C row C G E D B C E G is C D E G B at slots 0 3 2 1 4', () => {
    expect(chordLadder(['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'])).toEqual([0, 3, 2, 1, 4]);
  });

  it('I in C at two colours, C G E D A C E G, is C D E G A at slots 0 3 2 1 4', () => {
    expect(chordLadder(voiceChord('I', 'C', 2).notes)).toEqual([0, 3, 2, 1, 4]);
  });

  it('a class the row holds twice maps to the lower slot, not the later one', () => {
    // G C E C G E B D: G at 0 and 4, C at 1 and 3, E at 2 and 5. Rungs C D E G B.
    expect(chordLadder(['G', 'C', 'E', 'C', 'G', 'E', 'B', 'D'])).toEqual([1, 7, 2, 0, 6]);
  });

  it('two spellings of one class are one rung, at the first spelling slot', () => {
    // Eb at 1 and D# at 4 are one class.
    expect(chordLadder(['C', 'Eb', 'G', 'C', 'D#', 'G', 'Bb', 'C'])).toEqual([0, 1, 2, 6]);
  });

  // The ladder from chord tones (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 27): a slot marked false (a bridge tone)
  // is never a rung.
  describe('with a chord-tone mask', () => {
    const LEAVING = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
    const SLOT_7_BRIDGE = [true, true, true, true, true, true, true, false];

    it('a bridge tone in slot 7 is not a rung: C G E D A C E G# with slot 7 masked is C D E G A', () => {
      expect(chordLadder(LEAVING)).toEqual([0, 3, 2, 1, 7, 4]);
      expect(chordLadder(LEAVING, SLOT_7_BRIDGE)).toEqual([0, 3, 2, 1, 4]);
    });

    it('every slot true is the ladder with no mask, for every voiced chord', () => {
      const ALL = [true, true, true, true, true, true, true, true];
      for (const { label, notes } of VOICED) expect(chordLadder(notes, ALL), label).toEqual(chordLadder(notes));
    });

    it('a masked slot whose class another chord-tone slot holds keeps the class, at that slot', () => {
      // E at 2 and 6: slot 2 masked, so E is the rung at slot 6.
      expect(chordLadder(['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G'], [true, true, false, true, true, true, true, true]))
        .toEqual([0, 3, 6, 1, 4]);
    });

    it('two bridge tones, at 6 and 7, both leave the ladder', () => {
      const notes = ['C', 'G', 'E', 'D', 'A', 'C', 'F#', 'G#'];
      expect(chordLadder(notes, [true, true, true, true, true, true, false, false])).toEqual([0, 3, 2, 1, 4]);
    });

    it('no rung is ever a masked slot, for any one or two back slots masked on any voiced chord', () => {
      for (const { label, notes } of VOICED) {
        for (const masked of [[5], [6], [7], [5, 6], [6, 7], [5, 7]]) {
          const tones = notes.map((_, slot) => !masked.includes(slot));
          const ladder = chordLadder(notes, tones);
          for (const slot of ladder) expect(tones[slot], `${label} ${masked}`).toBe(true);
          // Every class a chord-tone slot holds still has its rung (the back slots repeat the skeleton).
          expect(ladder.length, `${label} ${masked}`).toBe(chordLadder(notes).length);
        }
      }
    });
  });

  it('a one-class row is one rung', () => {
    expect(chordLadder(['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A'])).toEqual([0]);
  });
});

// The recipe's tones per quality, read off spec §1.9's table as semitones above the root, an oracle of the test's
// own: the skeleton (root, fifth, third or fourth) then the first and second colour.
const MAJOR = [0, 7, 4, 14, 9];
const QUALITY_TONES: Record<Quality, readonly number[]> = {
  major: MAJOR,
  major7: [0, 7, 4, 11, 14],
  minor7: [0, 7, 3, 10, 17],
  dominant7: [0, 7, 4, 10, 14],
  // Gate R3's strike (plan Task 31): III7's flat nine, a dominant 7 whose second colour is the flat ninth.
  dominant7b9: [0, 7, 4, 10, 13],
  sus: [0, 7, 5, 14, 9],
};
/** `names` without the flat ninth's: the one name a row may flat beside sharps (D7b9 is D F# A C Eb; Task 31). */
const withoutFlatNinth = (names: readonly string[], root: number, quality: Quality) =>
  quality === 'dominant7b9' ? names.filter((name) => pitchClass(name) !== (root + 13) % 12) : [...names];
const QUALITIES = Object.keys(QUALITY_TONES) as Quality[];
const rootIn = (key: KeyName, degree: number) => (KEYS.indexOf(key) + degree) % 12;

// Spelling (docs/specs/CHORD_GRAMMAR.md §1.10; plan Task 24): a chord spelt from its root by letter steps; a black
// root tried flat then sharp, the clean one winning and the key's side deciding a tie.
describe('spellChord', () => {
  it('spells G flat major as Gb Bb Db', () => {
    expect(spellChord(6, [0, 4, 7], 'Gb')).toEqual(['Gb', 'Bb', 'Db']);
  });

  it('spells F sharp minor 7 in A as F# A C# E', () => {
    expect(spellChord(6, [0, 3, 7, 10], 'A')).toEqual(['F#', 'A', 'C#', 'E']);
  });

  it('spells a white root by its own letter, the accidentals following: B major is B D# F#, E major E G# B', () => {
    expect(spellChord(11, [0, 4, 7], 'C')).toEqual(['B', 'D#', 'F#']);
    expect(spellChord(4, [0, 4, 7], 'E')).toEqual(['E', 'G#', 'B']);
    expect(spellChord(10, [0, 4, 7], 'A')).toEqual(['Bb', 'D', 'F']);
  });

  it('spells A flat dominant 7 in flats throughout, the ninth too', () => {
    expect(spellChord(8, QUALITY_TONES.dominant7, 'Eb')).toEqual(['Ab', 'Eb', 'C', 'Gb', 'Bb']);
  });

  it('keeps the only clean spelling whatever the key: D flat major is flats in a sharp key too', () => {
    expect(spellChord(1, [0, 4, 7], 'Db')).toEqual(['Db', 'F', 'Ab']);
    expect(spellChord(1, [0, 4, 7], 'E')).toEqual(['Db', 'F', 'Ab']);
    // C sharp minor 7: D flat minor would need F flat, so it is sharps even in a flat key.
    expect(spellChord(1, [0, 3, 7, 10], 'Ab')).toEqual(['C#', 'E', 'G#', 'B']);
  });

  it('decides a tie by the key: F sharp major is sharps in a sharp key and G flat major in a flat key', () => {
    expect(spellChord(6, [0, 4, 7], 'A')).toEqual(['F#', 'A#', 'C#']);
    expect(spellChord(6, [0, 4, 7], 'Db')).toEqual(['Gb', 'Bb', 'Db']);
    expect(spellChord(3, [0, 3, 7, 10], 'B')).toEqual(['D#', 'F#', 'A#', 'C#']);
    expect(spellChord(3, [0, 3, 7, 10], 'F')).toEqual(['Eb', 'Gb', 'Bb', 'Db']);
  });

  it('refuses a double accidental alone: E flat major in a sharp key, not D# F## A#', () => {
    expect(spellChord(3, [0, 4, 7], 'E')).toEqual(['Eb', 'G', 'Bb']);
  });

  it('counts C as a flat key in a tie', () => {
    expect(spellChord(6, [0, 4, 7], 'C')).toEqual(['Gb', 'Bb', 'Db']);
  });

  it('reads an interval past the octave as its letter step: the ninth and the eleventh', () => {
    expect(spellChord(2, [0, 14, 17], 'C')).toEqual(['D', 'E', 'G']);
  });

  // Neither spelling of a dominant 7 on C sharp / D flat is clean (Cb in one, E# in the other), so the key's side
  // is taken and the one forbidden name is named plainly: a gap in spec §1.10, put to Crawford at Gate R3.
  it('takes the key side when neither spelling is clean, naming Cb as B and E# as F', () => {
    expect(spellChord(1, QUALITY_TONES.dominant7, 'Gb')).toEqual(['Db', 'Ab', 'F', 'B', 'Eb']);
    expect(spellChord(1, QUALITY_TONES.dominant7, 'A')).toEqual(['C#', 'G#', 'F', 'B', 'D#']);
  });

  it('spells a flat ninth by the letter above the root, flat over a sharp third: D7b9 is D A F# C Eb, E7b9 E B G# D F', () => {
    expect(spellChord(2, QUALITY_TONES.dominant7b9, 'Bb')).toEqual(['D', 'A', 'F#', 'C', 'Eb']);
    expect(spellChord(4, QUALITY_TONES.dominant7b9, 'C')).toEqual(['E', 'B', 'G#', 'D', 'F']);
    // C sharp 7 flat 9 in A: C# G# E# B D and Db Ab F Cb Ebb both unclean, so the key's side, E# named F.
    expect(spellChord(1, QUALITY_TONES.dominant7b9, 'A')).toEqual(['C#', 'G#', 'F', 'B', 'D']);
  });

  it('returns names in the order of the intervals handed in, one per interval', () => {
    expect(spellChord(0, [7, 0, 4, 7], 'C')).toEqual(['G', 'C', 'E', 'G']);
    expect(spellChord(0, [], 'C')).toEqual([]);
  });

  it.each(KEYS.map((key) => [key]))(
    'spells every role in %s cleanly: right pitches, one kind of accidental but a flat ninth, no Cb Fb E# B# or double',
    (key) => {
      for (const role of ROLES) {
        const root = rootIn(key as KeyName, role.degree);
        const tones = QUALITY_TONES[role.quality];
        const names = spellChord(root, tones, key as KeyName);
        expect(names.map(pitchClass), role.name).toEqual(tones.map((t) => (root + t) % 12));
        for (const name of names) {
          expect(name, `${role.name} ${name}`).toMatch(/^[A-G][#b]?$/);
          expect(['Cb', 'Fb', 'E#', 'B#'], `${role.name} ${name}`).not.toContain(name);
        }
        const joined = withoutFlatNinth(names, root, role.quality).join('');
        expect(joined.includes('#') && joined.includes('b'), `${role.name} ${joined}`).toBe(false);
      }
    },
  );
});

// The wrong-note guard's scales (spec §1.9): major for major, major 7 and sus; dorian for minor 7; mixolydian for
// dominant 7.
describe('chordScale', () => {
  const sorted = (pcs: readonly number[]) => [...pcs].sort((a, b) => a - b);
  const classesOf = (names: string[]) => sorted(names.map(pitchClass));

  it('is D dorian for a minor 7 on D: the classes of D E F G A B C', () => {
    expect(sorted(chordScale('minor7', 2))).toEqual(classesOf(['D', 'E', 'F', 'G', 'A', 'B', 'C']));
  });

  it('is the major scale for major, major 7 and sus', () => {
    const cMajor = classesOf(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(sorted(chordScale('major', 0))).toEqual(cMajor);
    expect(sorted(chordScale('major7', 0))).toEqual(cMajor);
    expect(sorted(chordScale('sus', 0))).toEqual(cMajor);
  });

  it('is mixolydian for a dominant 7: G7 holds F and not F sharp', () => {
    expect(sorted(chordScale('dominant7', 7))).toEqual(classesOf(['G', 'A', 'B', 'C', 'D', 'E', 'F']));
  });

  it('is phrygian dominant for a dominant 7 flat 9: E7b9 holds F and G sharp, not F sharp or G', () => {
    expect(sorted(chordScale('dominant7b9', 4))).toEqual(classesOf(['E', 'F', 'G#', 'A', 'B', 'C', 'D']));
  });

  it('wraps a root past B: a major scale on A flat', () => {
    expect(sorted(chordScale('major', 8))).toEqual(classesOf(['Ab', 'Bb', 'C', 'Db', 'Eb', 'F', 'G']));
  });

  it.each(QUALITIES.map((q) => [q]))('%s: seven classes on every root, holding its chord tones', (quality) => {
    for (let root = 0; root < 12; root++) {
      const scale = chordScale(quality as Quality, root);
      expect(new Set(scale).size).toBe(7);
      for (const pc of scale) expect(pc >= 0 && pc < 12 && Number.isInteger(pc)).toBe(true);
      for (const tone of QUALITY_TONES[quality as Quality]) expect(scale).toContain((root + tone) % 12);
    }
  });
});

// The recipe's five tones by name (plan Task 28): what the sweep reads a slot's reason and its chord-tone check from.
describe('chordTones', () => {
  it('names the recipe of each quality in its order: the skeleton, then the first and the second colour', () => {
    const names = (quality: Quality) => chordTones(quality, 0).map((t) => t.name);
    expect(names('major')).toEqual(['root', 'fifth', 'third', 'ninth', 'sixth']);
    expect(names('major7')).toEqual(['root', 'fifth', 'third', 'seventh', 'ninth']);
    expect(names('minor7')).toEqual(['root', 'fifth', 'third', 'seventh', 'eleventh']);
    expect(names('dominant7')).toEqual(['root', 'fifth', 'third', 'seventh', 'ninth']);
    expect(names('dominant7b9')).toEqual(['root', 'fifth', 'third', 'seventh', 'flat ninth']);
    expect(names('sus')).toEqual(['root', 'fifth', 'fourth', 'ninth', 'sixth']);
  });

  it('gives each tone as a pitch class on the root: Bm7 is B F# D A E', () => {
    expect(chordTones('minor7', 11).map((t) => t.pc)).toEqual(['B', 'F#', 'D', 'A', 'E'].map(pitchClass));
  });

  it('wraps past B and reads the ninth and the eleventh within the octave: Ab7 is Ab Eb C Gb Bb', () => {
    expect(chordTones('dominant7', 8).map((t) => t.pc)).toEqual(['Ab', 'Eb', 'C', 'Gb', 'Bb'].map(pitchClass));
    expect(chordTones('minor7', 9).map((t) => t.pc)).toEqual(['A', 'E', 'C', 'G', 'D'].map(pitchClass));
  });

  it.each(QUALITIES.map((q) => [q]))('%s: the tones voiceChord plays, on every root of every key', (quality) => {
    for (const key of KEYS) {
      for (const role of ROLES.filter((r) => r.quality === quality)) {
        const root = rootIn(key, role.degree);
        const tones = chordTones(quality as Quality, root).map((t) => t.pc);
        expect(tones, `${role.name} in ${key}`).toEqual(QUALITY_TONES[quality as Quality].map((s) => (root + s) % 12));
        for (const n of [1, 2] as const)
          for (const name of voiceChord(role.name, key, n).notes) expect(tones).toContain(pitchClass(name));
      }
    }
  });
});

// The recipe (spec §1.9; plan Task 25): slots 0 to 2 the skeleton, 3 and 4 the colours (one colour: slot 4 repeats
// the third or fourth), 5 to 7 root, third, fifth with no chord before (led from one: the describe after this).
describe('voiceChord', () => {
  const COLOURS = [1, 2] as const;

  it('voices I in C at two colours as C G E D A C E G', () => {
    expect(voiceChord('I', 'C', 2).notes).toEqual(['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G']);
  });

  it('voices I in C at one colour as C G E D E C E G: slot 4 repeats the third', () => {
    expect(voiceChord('I', 'C', 1).notes).toEqual(['C', 'G', 'E', 'D', 'E', 'C', 'E', 'G']);
  });

  it('voices ii7 in A at two colours as B F# D A E B D F#', () => {
    expect(voiceChord('ii7', 'A', 2).notes).toEqual(['B', 'F#', 'D', 'A', 'E', 'B', 'D', 'F#']);
  });

  it('voices Isus in C with the fourth where the third would be: C G F D A C F G, and C G F D F C F G', () => {
    expect(voiceChord('Isus', 'C', 2).notes).toEqual(['C', 'G', 'F', 'D', 'A', 'C', 'F', 'G']);
    expect(voiceChord('Isus', 'C', 1).notes).toEqual(['C', 'G', 'F', 'D', 'F', 'C', 'F', 'G']);
  });

  it('puts each quality first colour in slot 3: the major 7, the seventh, the seventh', () => {
    expect(voiceChord('bVI', 'C', 2).notes).toEqual(['Ab', 'Eb', 'C', 'G', 'Bb', 'Ab', 'C', 'Eb']);
    expect(voiceChord('V7', 'C', 2).notes).toEqual(['G', 'D', 'B', 'F', 'A', 'G', 'B', 'D']);
    expect(voiceChord('vi7', 'C', 1).notes).toEqual(['A', 'E', 'C', 'G', 'C', 'A', 'C', 'E']);
  });

  // Gate R3's strike (plan Task 31): III7 is a dominant 7 flat 9, its flat nine back (Crawford's "for now" at Gate R2).
  it('voices III7 in C as E7b9: E B G# D F E G# B, the flat ninth its second colour, and E B G# D G# E G# B at one', () => {
    expect(voiceChord('III7', 'C', 2).notes).toEqual(['E', 'B', 'G#', 'D', 'F', 'E', 'G#', 'B']);
    expect(voiceChord('III7', 'C', 1).notes).toEqual(['E', 'B', 'G#', 'D', 'G#', 'E', 'G#', 'B']);
    expect(voiceChord('III7', 'C', 2).name).toBe('E7b9');
  });

  it('voices III7 in F as A7b9, the flat ninth a flat beside the sharp third: A E C# G Bb', () => {
    const chord = voiceChord('III7', 'F', 2);
    expect(chord.name).toBe('A7b9');
    expect(chord.notes.slice(0, 5)).toEqual(['A', 'E', 'C#', 'G', 'Bb']);
  });

  it('leaves the other dominant 7s on the plain ninth: V7, II7 and bV7 in C', () => {
    expect(voiceChord('V7', 'C', 2).notes[4]).toBe('A');
    expect(voiceChord('II7', 'C', 2).notes[4]).toBe('E');
    expect(voiceChord('bV7', 'C', 2).notes[4]).toBe('G#');
  });

  it('names the chord from its spelt root and its quality', () => {
    expect(voiceChord('ii7', 'A', 2).name).toBe('Bm7');
    expect(voiceChord('V7', 'A', 2).name).toBe('E7');
    expect(voiceChord('bVI', 'C', 2).name).toBe('Abmaj7');
    expect(voiceChord('Isus', 'C', 1).name).toBe('Csus');
    expect(voiceChord('V', 'G', 2).name).toBe('D');
    expect(voiceChord('IV', 'Db', 2).name).toBe('Gb');
    expect(voiceChord('V', 'B', 2).name).toBe('F#');
  });

  it('spells the root the same at one colour and at two, so the name never moves with the colours', () => {
    for (const key of KEYS) {
      for (const role of ROLES) {
        const one = voiceChord(role.name, key, 1);
        const two = voiceChord(role.name, key, 2);
        expect(one.name, `${role.name} in ${key}`).toBe(two.name);
        expect(one.notes.slice(0, 4), `${role.name} in ${key}`).toEqual(two.notes.slice(0, 4));
      }
    }
  });

  it('carries the role, marks every slot a chord tone, and leaves no leaving row', () => {
    const chord = voiceChord('vi7', 'Eb', 2);
    expect(chord.role).toBe('vi7');
    expect(chord.tones).toEqual([true, true, true, true, true, true, true, true]);
    expect(chord.leaving).toBeUndefined();
  });

  it('throws on a role the table lacks', () => {
    expect(() => voiceChord('vii', 'C', 2)).toThrow(/vii/);
    expect(() => voiceChord('constructor', 'C', 2)).toThrow();
  });

  it.each(KEYS.flatMap((key) => COLOURS.map((colours) => [key, colours])))(
    'voices every role in %s at %i colour(s) by the recipe: spelt cleanly, every slot a tone of its scale',
    (key, colours) => {
      const k = key as KeyName;
      const n = colours as 1 | 2;
      for (const role of ROLES) {
        const root = rootIn(k, role.degree);
        const [, fifth, third, first, second] = QUALITY_TONES[role.quality];
        const slots = [0, fifth, third, first, n === 2 ? second : third, 0, third, fifth];
        const chord = voiceChord(role.name, k, n);
        const label = `${role.name} in ${k} at ${n}: ${chord.notes.join(' ')}`;
        expect(chord.notes, label).toHaveLength(8);
        expect(chord.notes.map(pitchClass), label).toEqual(slots.map((s) => (root + s) % 12));
        for (const name of chord.notes) {
          expect(name, label).toMatch(/^[A-G][#b]?$/);
          expect(['Cb', 'Fb', 'E#', 'B#'], label).not.toContain(name);
        }
        const joined = withoutFlatNinth(chord.notes, root, role.quality).join('');
        expect(joined.includes('#') && joined.includes('b'), label).toBe(false);
        expect(new Set(chord.notes).size, label).toBe(n === 2 ? 5 : 4);
        const scale = chordScale(role.quality, root);
        for (const name of chord.notes) expect(scale, label).toContain(pitchClass(name));
        // The notes are the recipe's tones as spellChord spells them, and the name starts with the spelt root.
        const spelt = spellChord(root, QUALITY_TONES[role.quality], k);
        for (const name of chord.notes) expect(spelt, label).toContain(name);
        expect(chord.name.startsWith(chord.notes[0]), label).toBe(true);
        expect(chord.name.slice(chord.notes[0].length), label).toBe(SUFFIXES[role.quality]);
      }
    },
  );
});

// The voice-led back slots (spec §1.9; plan Task 34): given the chord before, each of slots 5 to 7 takes the tone of the
// new chord nearest the note that slot held, in semitones round the octave, a tie going down; with none, root, third,
// fifth (the describe before this).
describe('voiceChord: the voice-led back slots (CHORD_GRAMMAR Task 34)', () => {
  const COLOURS = [1, 2] as const;
  const C_MAJOR = voiceChord('I', 'C', 2);
  const mod12 = (n: number) => ((n % 12) + 12) % 12;
  /** Semitones between two pitch classes the short way round the octave. */
  const apart = (a: number, b: number) => Math.min(mod12(a - b), mod12(b - a));

  it('leads slot 5 from C major (C G E D A C E G) to G major: C goes to B, not G', () => {
    expect(C_MAJOR.notes).toEqual(['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G']);
    expect(voiceChord('V', 'C', 2, C_MAJOR).notes[5]).toBe('B');
    expect(voiceChord('V', 'C', 1, C_MAJOR).notes[5]).toBe('B');
  });

  it('leads C E G to B D G into G major at one colour: C to B, E to D, G stays', () => {
    expect(voiceChord('V', 'C', 1, C_MAJOR).notes).toEqual(['G', 'D', 'B', 'A', 'B', 'B', 'D', 'G']);
  });

  it('keeps E where G major at two colours holds it, its sixth: B E G', () => {
    expect(voiceChord('V', 'C', 2, C_MAJOR).notes).toEqual(['G', 'D', 'B', 'A', 'E', 'B', 'E', 'G']);
  });

  it('goes down on a tie: D, two from C and two from E, takes C in A minor 7 at one colour', () => {
    const g = voiceChord('V', 'C', 1);
    expect(g.notes.slice(5)).toEqual(['G', 'B', 'D']);
    // G stays; B takes C, one up, over A, two down; D is two from C and two from E, and goes down to C.
    expect(voiceChord('vi7', 'C', 1, g).notes.slice(5)).toEqual(['G', 'C', 'C']);
  });

  it('leads from the back slots of the chord before alone, a note no chord tone of it held as any other', () => {
    const behind: { notes: EighthNotes } = { notes: ['Ab', 'Eb', 'C', 'G', 'Bb', 'C', 'E', 'G'] };
    expect(voiceChord('V', 'C', 1, behind).notes).toEqual(voiceChord('V', 'C', 1, C_MAJOR).notes);
    // F# takes G, one up; C# takes D, one up, over B; G# is one from G and one from A, and goes down to G.
    const bridged: { notes: EighthNotes } = { notes: ['C', 'G', 'E', 'D', 'A', 'F#', 'C#', 'G#'] };
    expect(voiceChord('V', 'C', 1, bridged).notes.slice(5)).toEqual(['G', 'D', 'G']);
  });

  it('voices root, third, fifth in the back slots with no chord before', () => {
    expect(voiceChord('V', 'C', 1).notes.slice(5)).toEqual(['G', 'B', 'D']);
    expect(voiceChord('ii7', 'A', 2).notes.slice(5)).toEqual(['B', 'D', 'F#']);
  });

  it('leaves the front slots, the name and the marks as with no chord before', () => {
    const led = voiceChord('ii7', 'C', 2, C_MAJOR);
    const plain = voiceChord('ii7', 'C', 2);
    expect(led.notes.slice(0, 5)).toEqual(plain.notes.slice(0, 5));
    expect(led.name).toBe(plain.name);
    expect(led.role).toBe('ii7');
    expect(led.tones).toEqual([true, true, true, true, true, true, true, true]);
    expect(led.leaving).toBeUndefined();
    // Led from C major, Dm7 (D A F C G at two) moves C E G to C F G: C stays, E takes F, G stays.
    expect(led.notes.slice(5)).toEqual(['C', 'F', 'G']);
  });

  it('keeps every back slot the nearest tone of the new chord, spelt as it spells it, the lower on a tie, in its scale: every role in every key at both colours, led from every chord in C and in G flat', () => {
    const befores = (['C', 'Gb'] as const).flatMap((key) => ROLES.flatMap((role) => COLOURS.map((n) => voiceChord(role.name, key, n))));
    // Some 25,000 chords: each fault is listed and the list checked once, so the sweep stays fast in a full run.
    const faults: string[] = [];
    let ties = 0;
    let moved = 0;
    for (const key of KEYS) {
      for (const role of ROLES) {
        for (const n of COLOURS) {
          const plain = voiceChord(role.name, key, n);
          const front = plain.notes.slice(0, 5);
          const classes = front.map(pitchClass);
          const scale = chordScale(role.quality, rootIn(key, role.degree));
          for (const before of befores) {
            const led = voiceChord(role.name, key, n, before);
            const label = `${role.name} in ${key} at ${n} from ${before.notes.join(' ')}: ${led.notes.join(' ')}`;
            if (led.notes.slice(0, 5).join() !== front.join()) faults.push(`${label}: the front moved`);
            if (new Set(led.notes).size !== (n === 2 ? 5 : 4)) faults.push(`${label}: distinct notes`);
            for (const slot of [5, 6, 7]) {
              const held = pitchClass(before.notes[slot]);
              const taken = led.notes[slot];
              const pc = pitchClass(taken);
              const nearest = Math.min(...classes.map((c) => apart(c, held)));
              if (!front.includes(taken)) faults.push(`${label} slot ${slot}: not a front slot's note as spelt`);
              if (!scale.includes(pc)) faults.push(`${label} slot ${slot}: off the scale`);
              if (apart(pc, held) !== nearest) faults.push(`${label} slot ${slot}: not the nearest`);
              if (classes.some((c) => c !== pc && apart(c, held) === nearest)) {
                ties += 1;
                if (mod12(held - pc) !== nearest) faults.push(`${label} slot ${slot}: the tie went up`);
              }
              if (taken !== plain.notes[slot]) moved += 1;
            }
          }
        }
      }
    }
    expect(faults).toEqual([]);
    // Not vacuous: ties met, and the lead moves back slots off root, third, fifth.
    expect(ties).toBeGreaterThan(100);
    expect(moved).toBeGreaterThan(1000);
  });
});

// A chord name's ending by quality, the test's own reading of the names the HUD and the sweep print.
const SUFFIXES: Record<Quality, string> = {
  major: '',
  major7: 'maj7',
  minor7: 'm7',
  dominant7: '7',
  dominant7b9: '7b9',
  sus: 'sus',
};

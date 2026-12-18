import alea from 'alea';
import { describe, expect, it } from 'vitest';

import { BACK_KEPT_ODDS } from '../constants';
import { KEYS, ROLES } from '../data/chordRoles';
import type { KeyName, Quality } from '../data/chordRoles';

import {
  chordLadder,
  chordScale,
  chordTones,
  pitchClass,
  slotOrder,
  spellChord,
  stepInPalette,
  voiceChord,
  type BackDraws,
  type EighthNotes,
} from './harmonySystem';

// Every chord the app plays (CHORD_GRAMMAR Task 26): every role in every key at one and two colours, as voiceChord
// voices it, with its chord-tone marks (a passing tone false; Task 38b). The twelve rows of the old table went with the
// stone; these are the palettes a step and a ladder now read.
const VOICED = KEYS.flatMap((key) =>
  ROLES.flatMap((role) =>
    ([1, 2] as const).map((colours) => {
      const chord = voiceChord(role.name, key, colours);
      return { label: `${role.name} in ${key} at ${colours}`, notes: chord.notes, tones: chord.tones };
    }),
  ),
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

  // The pitch step masked (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 35, Crawford at Gate R3): with the chord's mark
  // the classes are its chord tones only, so a step never lands on a slot marked false (a passing tone, Task 38b).
  describe('with the chord-tone mask (CHORD_GRAMMAR Task 35)', () => {
    // A fixture row of IV in C, F C A G A F# A C, its F# in slot 5 marked false. Chord-tone classes C F G A.
    const ROW = ['F', 'C', 'A', 'G', 'A', 'F#', 'A', 'C'];
    const MASK = [true, true, true, true, true, false, true, true];

    it('steps over a slot marked false: up one from F4 is G4, down one from G4 is F4', () => {
      expect(stepInPalette(ROW, 0, 4, 1), 'precondition: unmasked, F# is the next class up').toEqual({ note: 'F#', octave: 4 });
      expect(stepInPalette(ROW, 0, 4, 1, undefined, MASK)).toEqual({ note: 'G', octave: 4 });
      expect(stepInPalette(ROW, 3, 4, -1, undefined, MASK)).toEqual({ note: 'F', octave: 4 });
      expect(stepInPalette(ROW, 0, 4, 2, undefined, MASK)).toEqual({ note: 'A', octave: 4 });
    });

    it('steps from a slot marked false from the chord tone next to it in the step direction; no step plays it', () => {
      expect(stepInPalette(ROW, 5, 4, 1, undefined, MASK)).toEqual({ note: 'G', octave: 4 });
      expect(stepInPalette(ROW, 5, 4, -1, undefined, MASK)).toEqual({ note: 'F', octave: 4 });
      expect(stepInPalette(ROW, 5, 4, 2, undefined, MASK)).toEqual({ note: 'A', octave: 4 });
      expect(stepInPalette(ROW, 5, 4, -2, undefined, MASK)).toEqual({ note: 'C', octave: 4 });
      expect(stepInPalette(ROW, 5, 4, 0, undefined, MASK)).toEqual({ note: 'F#', octave: 4 });
    });

    it('carries the octave from a slot marked false past every chord tone, and turns back at the range', () => {
      // C G E C E B E G with B (slot 5) marked false: classes C E G, the B above them all.
      const top = ['C', 'G', 'E', 'C', 'E', 'B', 'E', 'G'];
      const at5 = [true, true, true, true, true, false, true, true];
      expect(stepInPalette(top, 5, 4, 1, undefined, at5)).toEqual({ note: 'C', octave: 5 });
      expect(stepInPalette(top, 5, 4, -1, undefined, at5)).toEqual({ note: 'G', octave: 4 });
      expect(stepInPalette(top, 5, 4, 4, undefined, at5)).toEqual({ note: 'C', octave: 6 });
      expect(stepInPalette(top, 5, 4, 1, [3, 4], at5)).toEqual({ note: 'G', octave: 4 });
      // C# below every class of D A F# E B D F# C#: down one is B3, up one D4.
      const low = ['D', 'A', 'F#', 'E', 'B', 'D', 'F#', 'C#'];
      const at7 = [true, true, true, true, true, true, true, false];
      expect(stepInPalette(low, 7, 4, -1, undefined, at7)).toEqual({ note: 'B', octave: 3 });
      expect(stepInPalette(low, 7, 4, 1, undefined, at7)).toEqual({ note: 'D', octave: 4 });
    });

    it('every mark true steps as no mark does', () => {
      const all = [true, true, true, true, true, true, true, true];
      for (const { label, notes } of VOICED.slice(0, 60)) {
        for (let slot = 0; slot < 8; slot++) {
          for (const step of [-3, -1, 1, 2, 5]) {
            expect(stepInPalette(notes, slot, 4, step, [3, 5], all), `${label} ${slot} ${step}`).toEqual(stepInPalette(notes, slot, 4, step, [3, 5]));
          }
        }
      }
    });

    // The slots a played chord marks false are its passing tones (Task 38b): the mask's case over every chord the app
    // voices.
    it('never lands on a slot marked false: every step from every slot of every voiced chord, its passing tones marked', () => {
      const faults: string[] = [];
      let crossed = 0;
      for (const { label, notes, tones } of VOICED) {
        const own = new Set(notes.filter((_, slot) => tones[slot]).map(pitchClass));
        for (let slot = 0; slot < 8; slot++) {
          for (const range of [undefined, [3, 4] as [number, number]]) {
            for (let step = -6; step <= 6; step++) {
              if (step === 0) continue;
              const got = stepInPalette(notes, slot, 4, step, range, tones);
              // A step that leaves the range both ways plays the event's own note, which a note written on a passing
              // tone's slot is: not a landing.
              const itself = got.note === notes[slot] && got.octave === 4;
              if (!own.has(pitchClass(got.note)) && !itself) faults.push(`${label} slot ${slot} step ${step}: ${got.note}`);
              if (got.note !== stepInPalette(notes, slot, 4, step, range).note) crossed += 1;
            }
          }
        }
      }
      expect(faults).toEqual([]);
      // Not vacuous: the mask moves many steps off where the unmasked step lands.
      expect(crossed).toBeGreaterThan(500);
    });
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

  it('every voiced chord, by its marks: four or five rungs, each the first slot of a distinct chord-tone class, in rising pitch class', () => {
    for (const { label, notes, tones } of VOICED) {
      const ladder = chordLadder(notes, tones);
      expect(ladder.length, label).toBeGreaterThanOrEqual(4);
      expect(ladder.length, label).toBeLessThanOrEqual(5);
      const classes = ladder.map((slot) => SEMIS[notes[slot]]);
      // Rising, so no class twice.
      for (let i = 1; i < classes.length; i++) expect(classes[i], label).toBeGreaterThan(classes[i - 1]);
      // Every class a chord-tone slot holds has a rung, and no passing tone's.
      expect(new Set(classes), label).toEqual(new Set(notes.filter((_, slot) => tones[slot]).map((name) => SEMIS[name])));
      // Each rung is the first slot holding its class.
      for (const slot of ladder) {
        expect(notes.findIndex((name) => SEMIS[name] === SEMIS[notes[slot]]), label).toBe(slot);
      }
    }
  });

  it('the old table s C row C G E D B C E G is C D E G B at slots 0 3 2 1 4', () => {
    expect(chordLadder(['C', 'G', 'E', 'D', 'B', 'C', 'E', 'G'])).toEqual([0, 3, 2, 1, 4]);
  });

  it('I in C at two colours, C G E D A D A F with F a passing tone, is C D E G A at slots 0 3 2 1 4', () => {
    const chord = voiceChord('I', 'C', 2);
    expect(chordLadder(chord.notes, chord.tones)).toEqual([0, 3, 2, 1, 4]);
  });

  it('a class the row holds twice maps to the lower slot, not the later one', () => {
    // G C E C G E B D: G at 0 and 4, C at 1 and 3, E at 2 and 5. Rungs C D E G B.
    expect(chordLadder(['G', 'C', 'E', 'C', 'G', 'E', 'B', 'D'])).toEqual([1, 7, 2, 0, 6]);
  });

  it('two spellings of one class are one rung, at the first spelling slot', () => {
    // Eb at 1 and D# at 4 are one class.
    expect(chordLadder(['C', 'Eb', 'G', 'C', 'D#', 'G', 'Bb', 'C'])).toEqual([0, 1, 2, 6]);
  });

  // The ladder from chord tones (docs/specs/CHORD_GRAMMAR.md §1.9; plan Task 27): a slot marked false (a passing tone,
  // Task 38b) is never a rung.
  describe('with a chord-tone mask', () => {
    const ROW = ['C', 'G', 'E', 'D', 'A', 'C', 'E', 'G#'];
    const SLOT_7_OFF = [true, true, true, true, true, true, true, false];

    it('a slot marked false in slot 7 is not a rung: C G E D A C E G# with slot 7 masked is C D E G A', () => {
      expect(chordLadder(ROW)).toEqual([0, 3, 2, 1, 7, 4]);
      expect(chordLadder(ROW, SLOT_7_OFF)).toEqual([0, 3, 2, 1, 4]);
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

    it('two slots marked false, at 6 and 7, both leave the ladder', () => {
      const notes = ['C', 'G', 'E', 'D', 'A', 'C', 'F#', 'G#'];
      expect(chordLadder(notes, [true, true, true, true, true, true, false, false])).toEqual([0, 3, 2, 1, 4]);
    });

    it('no rung is ever a masked slot, for any one or two back slots masked on any voiced chord', () => {
      for (const { label, notes, tones: own } of VOICED) {
        for (const masked of [[5], [6], [7], [5, 6], [6, 7], [5, 7]]) {
          const tones = notes.map((_, slot) => own[slot] && !masked.includes(slot));
          const ladder = chordLadder(notes, tones);
          for (const slot of ladder) expect(tones[slot], `${label} ${masked}`).toBe(true);
          // Every class a chord-tone slot holds still has its rung (a back slot's chord tone repeats the front's).
          expect(ladder.length, `${label} ${masked}`).toBe(chordLadder(notes, own).length);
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
/** `names` without the flat ninth's and the flat thirteenth's: the names a row may flat beside sharps (D7b9 is D F# A C
 *  Eb, Task 31; its passing tone Bb, the flat thirteenth of its phrygian dominant, Task 38b). */
const withoutFlatNinth = (names: readonly string[], root: number, quality: Quality) =>
  quality === 'dominant7b9' ? names.filter((name) => ![(root + 13) % 12, (root + 8) % 12].includes(pitchClass(name))) : [...names];
const QUALITIES = Object.keys(QUALITY_TONES) as Quality[];
const rootIn = (key: KeyName, degree: number) => (KEYS.indexOf(key) + degree) % 12;
// Each quality's scale as semitones above the root (spec §1.9's table), the test's own oracle; the notes a quality
// takes out of it (Task 38b); a passing tone is a note of the one off the recipe and not the other, in scale order.
// A diatonic chord, its five recipe tones all in its key's major scale, passes on the key's notes instead (Task 38c),
// in their order from its root.
const SCALE: Record<Quality, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  major7: [0, 2, 4, 5, 7, 9, 11],
  sus: [0, 2, 4, 5, 7, 9, 11],
  minor7: [0, 2, 3, 5, 7, 9, 10],
  dominant7: [0, 2, 4, 5, 7, 9, 10],
  dominant7b9: [0, 1, 4, 5, 7, 8, 10],
};
const TAKEN_OUT: Partial<Record<Quality, readonly number[]>> = { sus: [4] };
/** Whether a `quality` chord on `root` is diatonic in `key`: every one of its recipe tones in the key's major scale. */
const diatonicIn = (quality: Quality, root: number, key: KeyName) =>
  QUALITY_TONES[quality].every((t) => SCALE.major.includes((root + t - KEYS.indexOf(key) + 24) % 12));
const passingOf = (quality: Quality, root: number, key: KeyName) => {
  const steps = diatonicIn(quality, root, key)
    ? SCALE.major.map((s) => (KEYS.indexOf(key) + s - root + 24) % 12).sort((a, b) => a - b)
    : SCALE[quality];
  return steps
    .filter((s) => !QUALITY_TONES[quality].some((t) => t % 12 === s) && !(TAKEN_OUT[quality] ?? []).includes(s))
    .map((s) => (root + s) % 12);
};
/** Whether `pc` is a half step from a class of `others` other than its own. */
const rubs = (pc: number, others: readonly number[]) => others.some((o) => o !== pc && ((o - pc + 12) % 12 === 1 || (pc - o + 12) % 12 === 1));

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

  it.each(QUALITIES.map((q) => [q]))('%s: the tones voiceChord plays on its chord-tone slots, on every root of every key', (quality) => {
    for (const key of KEYS) {
      for (const role of ROLES.filter((r) => r.quality === quality)) {
        const root = rootIn(key, role.degree);
        const tones = chordTones(quality as Quality, root).map((t) => t.pc);
        expect(tones, `${role.name} in ${key}`).toEqual(QUALITY_TONES[quality as Quality].map((s) => (root + s) % 12));
        for (const n of [1, 2] as const) {
          const chord = voiceChord(role.name, key, n);
          // A passing tone (marked false; Task 38b) is none of them.
          chord.notes.forEach((name, slot) => expect(tones.includes(pitchClass(name)), `${role.name} in ${key} slot ${slot}`).toBe(chord.tones[slot]));
        }
      }
    }
  });
});

// The recipe (spec §1.9; plan Task 25): slots 0 to 2 the skeleton, 3 and 4 the colours (one colour: slot 4 repeats
// the third or fourth). Slots 5 to 7 with no chord before and no draws (plan Tasks 38a and 38b): the colours, then the
// passing tones, then root, fifth, third, each group in the recipe's or the scale's order, at most one passing tone
// rubbing (kept and picked on draws, and the passing tones: the describes after this).
describe('voiceChord', () => {
  const COLOURS = [1, 2] as const;

  it('voices I in C at two colours as C G E D A D A F: the two colours, then a passing tone', () => {
    expect(voiceChord('I', 'C', 2).notes).toEqual(['C', 'G', 'E', 'D', 'A', 'D', 'A', 'F']);
  });

  it('voices I in C at one colour as C G E D E D F C: slot 4 repeats the third; its one colour, a passing tone, the root', () => {
    expect(voiceChord('I', 'C', 1).notes).toEqual(['C', 'G', 'E', 'D', 'E', 'D', 'F', 'C']);
  });

  it('voices ii7 in A at two colours as B F# D A E A E C#', () => {
    expect(voiceChord('ii7', 'A', 2).notes).toEqual(['B', 'F#', 'D', 'A', 'E', 'A', 'E', 'C#']);
  });

  it('voices Isus in C with the fourth where the third would be: C G F D A D A B, and C G F D F D B C', () => {
    expect(voiceChord('Isus', 'C', 2).notes).toEqual(['C', 'G', 'F', 'D', 'A', 'D', 'A', 'B']);
    expect(voiceChord('Isus', 'C', 1).notes).toEqual(['C', 'G', 'F', 'D', 'F', 'D', 'B', 'C']);
  });

  it('puts each quality first colour in slot 3: the major 7, the seventh, the seventh', () => {
    expect(voiceChord('bVI', 'C', 2).notes).toEqual(['Ab', 'Eb', 'C', 'G', 'Bb', 'G', 'Bb', 'Db']);
    expect(voiceChord('V7', 'C', 2).notes).toEqual(['G', 'D', 'B', 'F', 'A', 'F', 'A', 'C']);
    expect(voiceChord('vi7', 'C', 1).notes).toEqual(['A', 'E', 'C', 'G', 'C', 'G', 'B', 'A']);
  });

  // Gate R3's strike (plan Task 31): III7 is a dominant 7 flat 9, its flat nine back (Crawford's "for now" at Gate R2).
  it('voices III7 in C as E7b9: E B G# D F D F A, the flat ninth its second colour, and E B G# D G# D A E at one', () => {
    expect(voiceChord('III7', 'C', 2).notes).toEqual(['E', 'B', 'G#', 'D', 'F', 'D', 'F', 'A']);
    expect(voiceChord('III7', 'C', 1).notes).toEqual(['E', 'B', 'G#', 'D', 'G#', 'D', 'A', 'E']);
    expect(voiceChord('III7', 'C', 2).name).toBe('E7b9');
  });

  it('voices III7 in F as A7b9, the flat ninth a flat beside the sharp third: A E C# G Bb', () => {
    const chord = voiceChord('III7', 'F', 2);
    expect(chord.name).toBe('A7b9');
    expect(chord.notes.slice(0, 5)).toEqual(['A', 'E', 'C#', 'G', 'Bb']);
  });

  it('leaves the other dominant 7s on the plain ninth: V7 and II7 in C', () => {
    expect(voiceChord('V7', 'C', 2).notes[4]).toBe('A');
    expect(voiceChord('II7', 'C', 2).notes[4]).toBe('E');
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

  it('carries the role, and marks its own notes chord tones and its passing tone not', () => {
    // Cm7 C G Eb Bb F, then D, the first of its passing tones (C dorian's D and A).
    const chord = voiceChord('vi7', 'Eb', 2);
    expect(chord.role).toBe('vi7');
    expect(chord.notes.slice(5)).toEqual(['Bb', 'F', 'D']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, true, false]);
  });

  it('throws on a role the table lacks', () => {
    expect(() => voiceChord('vii', 'C', 2)).toThrow(/vii/);
    expect(() => voiceChord('constructor', 'C', 2)).toThrow();
  });

  it.each(KEYS.flatMap((key) => COLOURS.map((colours) => [key, colours])))(
    'voices every role in %s at %i colour(s) by the recipe: spelt cleanly, every chord tone a tone of its scale',
    (key, colours) => {
      const k = key as KeyName;
      const n = colours as 1 | 2;
      for (const role of ROLES) {
        const root = rootIn(k, role.degree);
        const [, fifth, third, first, second] = QUALITY_TONES[role.quality];
        // The back slots with no draws (Tasks 38a, 38b): the colours, then the passing tones in scale order (a diatonic
        // chord's the key's, Task 38c), the second only where the first does not rub or it does not, then the root.
        const own = [0, fifth, third, first, ...(n === 2 ? [second] : [])].map((s) => (root + s) % 12);
        const [p, q] = passingOf(role.quality, root, k);
        const lastAtOne = q !== undefined && !(rubs(p, own) && rubs(q, own)) ? q : root;
        const back = n === 2 ? [first, second].map((s) => (root + s) % 12).concat(p) : [(root + first) % 12, p, lastAtOne];
        const front = [0, fifth, third, first, n === 2 ? second : third].map((s) => (root + s) % 12);
        const chord = voiceChord(role.name, k, n);
        const label = `${role.name} in ${k} at ${n}: ${chord.notes.join(' ')}`;
        expect(chord.notes, label).toHaveLength(8);
        expect(chord.notes.map(pitchClass), label).toEqual([...front, ...back]);
        for (const name of chord.notes) {
          expect(name, label).toMatch(/^[A-G][#b]?$/);
          expect(['Cb', 'Fb', 'E#', 'B#'], label).not.toContain(name);
        }
        const joined = withoutFlatNinth(chord.notes, root, role.quality).join('');
        expect(joined.includes('#') && joined.includes('b'), label).toBe(false);
        const chordTonesOf = chord.notes.filter((_, slot) => chord.tones[slot]);
        expect(new Set(chordTonesOf).size, label).toBe(n === 2 ? 5 : 4);
        // Its chord tones in its own scale; its passing tones are the back slots' above (a diatonic chord's the key's).
        const scale = chordScale(role.quality, root);
        for (const name of chordTonesOf) expect(scale, label).toContain(pitchClass(name));
        // The chord tones are the recipe's as spellChord spells them, and the name starts with the spelt root.
        const spelt = spellChord(root, QUALITY_TONES[role.quality], k);
        for (const name of chordTonesOf) expect(spelt, label).toContain(name);
        expect(chord.name.startsWith(chord.notes[0]), label).toBe(true);
        expect(chord.name.slice(chord.notes[0].length), label).toBe(SUFFIXES[role.quality]);
      }
    },
  );
});

// The back slots kept and picked (spec §1.9; plan Task 38a, Crawford 2026-12-09): slots 5 to 7 for colour, each on a
// draw pair of its own, a keep and a pick. Kept first, slot by slot: under BACK_KEPT_ODDS a slot keeps the note it held
// in the chord before where the new chord has it among its own and no slot has kept it already, spelt as the new chord
// spells it. Then each slot not kept takes, on its pick draw, an even pick of what is left of the first group with a
// note no back slot holds: the chord's colours (its own only), then its passing tones (Task 38b, the describe after
// this), then its root, fifth and third (or fourth).
describe('voiceChord: the back slots kept and picked (CHORD_GRAMMAR Task 38a)', () => {
  const COLOURS = [1, 2] as const;
  /** Nothing kept, every pick the group's first: as with no draws. */
  const NONE: BackDraws = [[1, 0], [1, 0], [1, 0]];
  /** Every slot keeps where it can; every pick the group's first. */
  const ALL_KEPT: BackDraws = [[0, 0], [0, 0], [0, 0]];
  /** A row whose back slots hold `back`, its front I in C's. */
  const holding = (...back: string[]): { notes: EighthNotes } => ({ notes: ['C', 'G', 'E', 'D', 'A', ...back] as EighthNotes });

  it('keeps slot 5 s E from the chord before on a keep draw under the odds, and picks A then D for the others', () => {
    const chord = voiceChord('I', 'C', 2, holding('E', 'C', 'G'), undefined, [[0.4, 0], [0.9, 0.6], [0.9, 0]]);
    expect(chord.notes).toEqual(['C', 'G', 'E', 'D', 'A', 'E', 'A', 'D']);
  });

  it('keeps on a draw just under BACK_KEPT_ODDS, never on one at it', () => {
    const under = BACK_KEPT_ODDS - 1e-9;
    expect(voiceChord('I', 'C', 2, holding('E', 'C', 'G'), undefined, [[under, 0], [1, 0], [1, 0]]).notes[5]).toBe('E');
    expect(voiceChord('I', 'C', 2, holding('E', 'C', 'G'), undefined, [[BACK_KEPT_ODDS, 0], [1, 0], [1, 0]]).notes[5]).toBe('D');
  });

  it('keeps in any of the three slots, each on its own draw', () => {
    // G major (G D B A E at two) from a row whose back holds B, E, D: each slot keeps alone on its own draw; a slot
    // past the colours picks C, the first of G major's passing tones (Task 38b).
    const before = holding('B', 'E', 'D');
    expect(voiceChord('V', 'C', 2, before, undefined, [[0, 0], [1, 0], [1, 0]]).notes.slice(5)).toEqual(['B', 'A', 'E']);
    expect(voiceChord('V', 'C', 2, before, undefined, [[1, 0], [0, 0], [1, 0]]).notes.slice(5)).toEqual(['A', 'E', 'C']);
    expect(voiceChord('V', 'C', 2, before, undefined, [[1, 0], [1, 0], [0, 0]]).notes.slice(5)).toEqual(['A', 'E', 'D']);
    expect(voiceChord('V', 'C', 2, before, undefined, ALL_KEPT).notes.slice(5)).toEqual(['B', 'E', 'D']);
  });

  it('never keeps a note the new chord lacks, nor one a slot before it has kept: no note twice in slots 5 to 7', () => {
    // C# F# G# are none of G major's: every slot picks.
    expect(voiceChord('V', 'C', 2, holding('C#', 'F#', 'G#'), undefined, ALL_KEPT).notes.slice(5)).toEqual(['A', 'E', 'C']);
    // E three times (the voice-led slots' gathering): slot 5 keeps it, 6 and 7 pick round it.
    expect(voiceChord('I', 'C', 2, holding('E', 'E', 'E'), undefined, ALL_KEPT).notes.slice(5)).toEqual(['E', 'D', 'A']);
  });

  it('never picks a note a later slot keeps: slot 7 keeps D, so slots 5 and 6 take A, then a passing tone', () => {
    expect(voiceChord('I', 'C', 2, holding('F#', 'C#', 'D'), undefined, [[1, 0], [1, 0], [0, 0]]).notes.slice(5)).toEqual(['A', 'F', 'D']);
  });

  it('spells a kept note as the new chord spells it: D# kept into E flat major is Eb', () => {
    // bIII in C is Eb Bb G F C at two colours.
    expect(voiceChord('bIII', 'C', 2, holding('D#', 'C#', 'F#'), undefined, [[0, 0], [1, 0], [1, 0]]).notes[5]).toBe('Eb');
  });

  it('stays within the chord s own colours: at one colour the second is never kept or picked', () => {
    // I in C at one colour is C G E D E: A, its sixth, is the second colour it does not play.
    expect(voiceChord('I', 'C', 1, holding('A', 'C', 'G'), undefined, ALL_KEPT).notes.slice(5)).toEqual(['D', 'C', 'G']);
    // The highest picks: D, its colour; B, a passing tone; F rubs too, so the highest of root, fifth and third.
    const highest: BackDraws = [[1, 0.99], [1, 0.99], [1, 0.99]];
    expect(voiceChord('I', 'C', 1, undefined, undefined, highest).notes.slice(5)).toEqual(['D', 'B', 'E']);
  });

  it('picks evenly in the group left on the pick draw: the colours either way round, then the root, fifth or third', () => {
    expect(voiceChord('I', 'C', 2, undefined, undefined, [[1, 0.5], [1, 0], [1, 0]]).notes.slice(5)).toEqual(['A', 'D', 'F']);
    // At one colour, after D and F (one rub in, so B is passed over): the root, the fifth or the third.
    expect(voiceChord('I', 'C', 1, undefined, undefined, [[1, 0], [1, 0], [1, 0]]).notes.slice(5)).toEqual(['D', 'F', 'C']);
    expect(voiceChord('I', 'C', 1, undefined, undefined, [[1, 0], [1, 0], [1, 0.5]]).notes.slice(5)).toEqual(['D', 'F', 'G']);
    expect(voiceChord('I', 'C', 1, undefined, undefined, [[1, 0], [1, 0], [1, 0.99]]).notes.slice(5)).toEqual(['D', 'F', 'E']);
  });

  it('keeps nothing with no chord before, whatever the draws', () => {
    expect(voiceChord('I', 'C', 2, undefined, undefined, ALL_KEPT).notes).toEqual(voiceChord('I', 'C', 2).notes);
    expect(voiceChord('I', 'C', 2, holding('E', 'C', 'G'), undefined, NONE).notes).toEqual(voiceChord('I', 'C', 2).notes);
  });

  it('leaves the front slots, the name, the order and the front s marks as they are with no draws', () => {
    const led = voiceChord('ii7', 'C', 2, holding('E', 'C', 'G'), [1, 0, 2, 4, 3], ALL_KEPT);
    const plain = voiceChord('ii7', 'C', 2, undefined, [1, 0, 2, 4, 3]);
    expect(led.notes.slice(0, 5)).toEqual(plain.notes.slice(0, 5));
    expect(led.name).toBe(plain.name);
    expect(led.order).toEqual([1, 0, 2, 4, 3]);
    // Dm7 (D A F C G at two) from E C G: C and G kept in slots 6 and 7, its two colours; slot 5 picks E, the first of
    // its passing tones (Task 38b), marked.
    expect(led.notes.slice(5)).toEqual(['E', 'C', 'G']);
    expect(led.tones).toEqual([true, true, true, true, true, false, true, true]);
  });

  it('every role in every key at both colours, led from every chord in C and in G flat on seeded draws: the back slots the chord s own or passing, none twice, each kept where it could be, the picks colours first', () => {
    const befores = (['C', 'Gb'] as const).flatMap((key) => ROLES.flatMap((role) => COLOURS.map((n) => voiceChord(role.name, key, n))));
    const rand = alea('task-38a back slots');
    // Some 22,000 chords: each fault is listed and the list checked once, so the sweep stays fast in a full run.
    const faults: string[] = [];
    let could = 0;
    let kept = 0;
    let colourFirst = 0;
    for (const key of KEYS) {
      for (const role of ROLES) {
        for (const n of COLOURS) {
          const plain = voiceChord(role.name, key, n);
          const front = plain.notes.slice(0, 5);
          const own = front.map(pitchClass);
          const colours = (n === 2 ? [3, 4] : [3]).map((slot) => own[slot]);
          for (const before of befores) {
            const draws: BackDraws = [[rand(), rand()], [rand(), rand()], [rand(), rand()]];
            const order = [0, 1, 2, 3, 4];
            const led = voiceChord(role.name, key, n, before, order, draws);
            const label = `${role.name} in ${key} at ${n} from ${before.notes.join(' ')} on ${draws.join(' ')}: ${led.notes.join(' ')}`;
            if (led.notes.slice(0, 5).join() !== front.join()) faults.push(`${label}: the front moved`);
            const back = led.notes.slice(5).map(pitchClass);
            if (new Set(back).size !== 3) faults.push(`${label}: a note twice in the back slots`);
            const took = new Set<number>();
            back.forEach((pc, i) => {
              const slot = 5 + i;
              // A passing tone (marked false) is Task 38b's describe's to check.
              if (led.tones[slot] && !front.includes(led.notes[slot])) faults.push(`${label} slot ${slot}: not the chord s own note as spelt`);
              const held = pitchClass(before.notes[slot]);
              const may = own.includes(held) && !took.has(held);
              const keeps = may && draws[i][0] < BACK_KEPT_ODDS;
              if (may) could += 1;
              if (keeps) {
                kept += 1;
                took.add(held);
                if (pc !== held) faults.push(`${label} slot ${slot}: not kept`);
              }
            });
            // A slot that did not keep and plays a passing tone or the root, fifth or third does so only once every
            // colour is in.
            back.forEach((pc, i) => {
              const keptHere = took.has(pitchClass(before.notes[5 + i])) && pc === pitchClass(before.notes[5 + i]);
              if (keptHere || colours.includes(pc)) return;
              if (colours.every((c) => back.includes(c))) colourFirst += 1;
              else faults.push(`${label} slot ${5 + i}: a passing tone or root, fifth or third before a colour`);
            });
          }
        }
      }
    }
    expect(faults).toEqual([]);
    // Not vacuous: keeps met, at about the odds of the slots that could keep, and triad notes picked after the colours.
    expect(could).toBeGreaterThan(10000);
    expect(Math.abs(kept / could - BACK_KEPT_ODDS)).toBeLessThan(0.02);
    expect(colourFirst).toBeGreaterThan(1000);
  });
});

// Passing tones in the back slots (spec §1.9; plan Task 38b, Crawford 2026-12-09): "scale notes off the chord, on any
// bar", picked after the colours and before root, fifth and third, in scale order. A chord's passing tones are the notes
// of its scale (chordScale) that are none of its recipe's five tones and not one its quality takes out (the sus chord's
// major third). "Up to one half step rub is fine per chord": at most one passing tone a half step from another note the
// chord plays. Marked false, so the chairs' ladder and the pitch step pass them by.
describe('voiceChord: passing tones (CHORD_GRAMMAR Task 38b)', () => {
  const COLOURS = [1, 2] as const;
  const ALL_TRUE = [true, true, true, true, true, true, true, true];
  /** A row whose back slots hold `back`, its front I in C's. */
  const holding = (...back: string[]): { notes: EighthNotes } => ({ notes: ['C', 'G', 'E', 'D', 'A', ...back] as EighthNotes });

  it('voices I in C at one colour as C G E D E D F C: its colour, then F, a passing tone, marked; B, a second rub, skipped', () => {
    const chord = voiceChord('I', 'C', 1);
    expect(chord.notes).toEqual(['C', 'G', 'E', 'D', 'E', 'D', 'F', 'C']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, false, true]);
  });

  it('voices I in C at two colours as C G E D A D A F: its two colours, then the passing tone, marked', () => {
    const chord = voiceChord('I', 'C', 2);
    expect(chord.notes).toEqual(['C', 'G', 'E', 'D', 'A', 'D', 'A', 'F']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, true, false]);
  });

  it('skips a second rub for the next group: B picked first in I in C at one colour, F is passed over for the root', () => {
    const chord = voiceChord('I', 'C', 1, undefined, undefined, [[1, 0], [1, 0.99], [1, 0]]);
    expect(chord.notes.slice(5)).toEqual(['D', 'B', 'C']);
    expect(chord.tones.slice(5)).toEqual([true, false, true]);
  });

  it('plays two passing tones where only one rubs: bVI in C at one colour is Ab Eb C G C G Db F, Db on C, F on nothing', () => {
    const chord = voiceChord('bVI', 'C', 1);
    expect(chord.notes).toEqual(['Ab', 'Eb', 'C', 'G', 'C', 'G', 'Db', 'F']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, false, false]);
  });

  it('picks the passing tones evenly on the pick draw, in scale order: F or B in I in C', () => {
    expect(voiceChord('I', 'C', 2, undefined, undefined, [[1, 0], [1, 0], [1, 0.49]]).notes[7]).toBe('F');
    expect(voiceChord('I', 'C', 2, undefined, undefined, [[1, 0], [1, 0], [1, 0.5]]).notes[7]).toBe('B');
  });

  it('never plays the third a sus chord takes out: Isus in C has no E in its back slots, whatever the draws and the chord before', () => {
    const values = [0, 0.3, 0.5, 0.7, 0.99];
    for (const n of COLOURS) {
      for (const a of values) {
        for (const b of values) {
          for (const c of values) {
            for (const before of [undefined, holding('E', 'E', 'E'), holding('B', 'E', 'F')]) {
              const chord = voiceChord('Isus', 'C', n, before, undefined, [[a, a], [b, b], [c, c]]);
              expect(chord.notes.slice(5), `${n} ${a} ${b} ${c} ${before?.notes.join(' ')}`).not.toContain('E');
            }
          }
        }
      }
    }
    // B is its one passing tone, and it rubs the root: at two colours after D and A.
    expect(voiceChord('Isus', 'C', 2).notes.slice(5)).toEqual(['D', 'A', 'B']);
  });

  it('keeps a passing tone of the chord before only where the new chord has it as its own, then a chord tone', () => {
    // F, I in C's passing tone, is IV's root: slot 7 keeps it, marked a chord tone.
    const IV = voiceChord('IV', 'C', 2, holding('D', 'A', 'F'), undefined, [[1, 0], [1, 0], [0, 0]]);
    expect(IV.notes).toEqual(['F', 'C', 'A', 'G', 'D', 'G', 'D', 'F']);
    expect(IV.tones).toEqual(ALL_TRUE);
    // B, I in C's other, is none of ii7's (D F A C G): never kept, so slot 5 picks a colour.
    expect(voiceChord('ii7', 'C', 2, holding('B', 'A', 'F'), undefined, [[0, 0], [1, 0], [1, 0]]).notes[5]).toBe('C');
  });

  it('spells a passing tone from the root s letter, the key side s plain name where that is not clean', () => {
    // E major (V in A): A, the fourth; D the key's (Task 38c).
    expect(voiceChord('V', 'A', 2).notes.slice(5)).toEqual(['F#', 'C#', 'A']);
    expect(voiceChord('V', 'A', 2, undefined, undefined, [[1, 0], [1, 0], [1, 0.99]]).notes[7]).toBe('D');
    // G flat major (I in G flat): its fourth Cb is not clean, so B. B major (IV in G flat, its root Cb spelt B): its
    // raised fourth E# is F, its seventh A#.
    expect(voiceChord('I', 'Gb', 2).notes[7]).toBe('B');
    expect(voiceChord('IV', 'Gb', 2).notes[7]).toBe('F');
    expect(voiceChord('IV', 'Gb', 2, undefined, undefined, [[1, 0], [1, 0], [1, 0.99]]).notes[7]).toBe('A#');
  });

  it('every role in every key at both colours, led from every chord in C and in G flat on seeded draws: each passing tone in its scale (a diatonic chord s key, Task 38c), off its recipe, not taken out, at most one rubbing, marked, spelt cleanly; picked after the colours and before root, fifth and third', () => {
    const befores = (['C', 'Gb'] as const).flatMap((key) => ROLES.flatMap((role) => COLOURS.map((n) => voiceChord(role.name, key, n))));
    const rand = alea('task-38b passing tones');
    const faults: string[] = [];
    let passing = 0;
    let rubbing = 0;
    let twoPassing = 0;
    let triadAfter = 0;
    for (const key of KEYS) {
      for (const role of ROLES) {
        const root = rootIn(key, role.degree);
        const offered = passingOf(role.quality, root, key);
        const recipe = QUALITY_TONES[role.quality].map((t) => (root + t) % 12);
        for (const n of COLOURS) {
          const own = (n === 2 ? recipe : recipe.slice(0, 4));
          for (const before of befores) {
            const draws: BackDraws = [[rand(), rand()], [rand(), rand()], [rand(), rand()]];
            const led = voiceChord(role.name, key, n, before, undefined, draws);
            const label = `${role.name} in ${key} at ${n} from ${before.notes.join(' ')} on ${draws.join(' ')}: ${led.notes.join(' ')}`;
            const pcs = led.notes.map(pitchClass);
            // The marks: true on the chord's own notes, false on its passing tones; nothing else is played.
            pcs.forEach((pc, slot) => {
              if (led.tones[slot] !== own.includes(pc)) faults.push(`${label} slot ${slot}: marked ${led.tones[slot]}`);
              if (!own.includes(pc) && !offered.includes(pc)) faults.push(`${label} slot ${slot}: neither its own nor a passing tone`);
            });
            const passed = [5, 6, 7].filter((slot) => !led.tones[slot]);
            passing += passed.length;
            if (passed.length > 1) twoPassing += 1;
            const rubbed = passed.filter((slot) => rubs(pcs[slot], pcs));
            rubbing += rubbed.length;
            if (rubbed.length > 1) faults.push(`${label}: ${rubbed.length} passing tones rub`);
            // Spelt cleanly, the row of one kind of accidental (the flat ninth aside).
            for (const slot of passed) {
              const name = led.notes[slot];
              if (!/^[A-G][#b]?$/.test(name) || ['Cb', 'Fb', 'E#', 'B#'].includes(name)) faults.push(`${label} slot ${slot}: ${name} not clean`);
            }
            const joined = withoutFlatNinth(led.notes, root, role.quality).join('');
            if (joined.includes('#') && joined.includes('b')) faults.push(`${label}: sharps and flats`);
            // A slot not kept that plays the root, fifth or third does so only where no passing tone could be picked:
            // every one in the back slots, or each left one rubbing beside one that rubs.
            const keptSlots = new Set<number>();
            const keptClasses = new Set<number>();
            [5, 6, 7].forEach((slot, i) => {
              const held = pitchClass(before.notes[slot]);
              if (!(draws[i][0] < BACK_KEPT_ODDS) || !own.includes(held) || keptClasses.has(held)) return;
              keptSlots.add(slot);
              keptClasses.add(held);
            });
            const back = pcs.slice(5);
            const open = offered.filter((pc) => !back.includes(pc) && !(rubs(pc, own) && rubbed.length > 0));
            for (const slot of [5, 6, 7]) {
              if (keptSlots.has(slot) || !recipe.slice(0, 3).includes(pcs[slot])) continue;
              if (open.length > 0) faults.push(`${label} slot ${slot}: root, fifth or third with ${open.join(' ')} left`);
              else if (passed.length > 0 || offered.length > 0) triadAfter += 1;
            }
          }
        }
      }
    }
    expect(faults).toEqual([]);
    // Not vacuous: passing tones, rubs, chords with two, and triad notes after them all met.
    expect(passing).toBeGreaterThan(10000);
    expect(rubbing).toBeGreaterThan(5000);
    expect(twoPassing).toBeGreaterThan(300);
    expect(triadAfter).toBeGreaterThan(1000);
  });
});

// A diatonic chord's passing tones in its key (plan Task 38c; Crawford 2026-12-09: "keep passing tones in the key for
// diatonic chords", drawn on the key's notes). A chord whose five recipe tones are all in its key's major scale passes
// on the key's notes off its recipe, in their order from its root; any other on its own scale's (Task 38b). A diatonic
// chord's passing tone takes its letter by its degree in the key, counted from the root's.
describe('voiceChord: a diatonic chord s passing tones in its key (CHORD_GRAMMAR Task 38c)', () => {
  /** Slot 7 of `role` in `key` at two colours, nothing kept, on a pick draw of `pick`: its first or last passing tone. */
  const seventh = (role: string, key: KeyName, pick: number) =>
    voiceChord(role, key, 2, undefined, undefined, [[1, 0], [1, 0], [1, pick]]).notes[7];

  it('voices IV in C as F C A G D G D B: the key s B and E, never Bb', () => {
    const chord = voiceChord('IV', 'C', 2);
    expect(chord.notes).toEqual(['F', 'C', 'A', 'G', 'D', 'G', 'D', 'B']);
    expect(chord.tones).toEqual([true, true, true, true, true, true, true, false]);
    expect(seventh('IV', 'C', 0.99)).toBe('E');
  });

  it('voices iii7 in C as E B G D A D A F: the key s F and C, not F# and C#', () => {
    expect(voiceChord('iii7', 'C', 2).notes).toEqual(['E', 'B', 'G', 'D', 'A', 'D', 'A', 'F']);
    expect(seventh('iii7', 'C', 0.99)).toBe('C');
  });

  it('passes V in C on C or F and vi7 on B or F: the key s notes, not F#', () => {
    expect([seventh('V', 'C', 0), seventh('V', 'C', 0.99)]).toEqual(['C', 'F']);
    expect([seventh('vi7', 'C', 0), seventh('vi7', 'C', 0.99)]).toEqual(['B', 'F']);
  });

  it('keeps a borrowed chord on its own scale: bVII in C passes on Eb or A, bVI on Db or F', () => {
    expect([seventh('bVII', 'C', 0), seventh('bVII', 'C', 0.99)]).toEqual(['Eb', 'A']);
    expect([seventh('bVI', 'C', 0), seventh('bVI', 'C', 0.99)]).toEqual(['Db', 'F']);
  });

  it('spells a diatonic chord s passing tone by its degree in the key: IV s raised fourth is C# in D and C in D flat', () => {
    // G major in D: the key's C# (not Db) and F#.
    expect([seventh('IV', 'D', 0), seventh('IV', 'D', 0.99)]).toEqual(['C#', 'F#']);
    // G flat major in D flat: the key's C and F.
    expect([seventh('IV', 'Db', 0), seventh('IV', 'Db', 0.99)]).toEqual(['C', 'F']);
    // E major in A (V): the key's A and D.
    expect([seventh('V', 'A', 0), seventh('V', 'A', 0.99)]).toEqual(['A', 'D']);
  });

  it('every role in every key at both colours on seeded draws: a diatonic chord passes only on its key s notes, any other only on its own scale s, and each reaches notes the other lacks', () => {
    const rand = alea('task-38c diatonic passing tones');
    const faults: string[] = [];
    let keyNotOwn = 0;
    let ownNotKey = 0;
    for (const key of KEYS) {
      const inKey = (pc: number) => SCALE.major.includes((pc - KEYS.indexOf(key) + 12) % 12);
      for (const role of ROLES) {
        const root = rootIn(key, role.degree);
        const diatonic = diatonicIn(role.quality, root, key);
        const own = chordScale(role.quality, root);
        for (const n of [1, 2] as const) {
          for (let i = 0; i < 24; i++) {
            const chord = voiceChord(role.name, key, n, undefined, undefined, [[1, rand()], [1, rand()], [1, rand()]]);
            [5, 6, 7].forEach((slot) => {
              if (chord.tones[slot]) return;
              const pc = pitchClass(chord.notes[slot]);
              const label = `${role.name} in ${key} at ${n}: ${chord.notes.join(' ')} slot ${slot}`;
              if (diatonic && !inKey(pc)) faults.push(`${label}: off the key`);
              if (!diatonic && !own.includes(pc)) faults.push(`${label}: off its own scale`);
              if (diatonic && !own.includes(pc)) keyNotOwn += 1;
              if (!diatonic && !inKey(pc)) ownNotKey += 1;
            });
          }
        }
      }
    }
    expect(faults).toEqual([]);
    // Not vacuous: the key reaches a diatonic chord's notes off its own scale (F over G in C), and a borrowed chord
    // still passes off the key (Eb over Bb in C).
    expect(keyNotOwn).toBeGreaterThan(100);
    expect(ownNotKey).toBeGreaterThan(100);
  });
});

// The slot order (plan Task 36a; Crawford 2026-12-09): a chord's five front tones laid in an order its song draws, so a
// melody's index 0 is the root most of the time, not always. The tones, the name, the marks and the back slots stay.
describe('voiceChord: the slot order (CHORD_GRAMMAR Task 36a)', () => {
  const COLOURS = [1, 2] as const;
  const HEADS = [[0, 1], [1, 0]];
  const UPPERS = [[2, 3, 4], [2, 4, 3], [3, 2, 4], [3, 4, 2], [4, 2, 3], [4, 3, 2]];
  const ORDERS = HEADS.flatMap((head) => UPPERS.map((upper) => [...head, ...upper]));

  it('lays I in C with its root and fifth swapped as G C E D A D A F: the back slots as in the recipe s order', () => {
    expect(voiceChord('I', 'C', 2, undefined, [1, 0, 2, 3, 4]).notes).toEqual(['G', 'C', 'E', 'D', 'A', 'D', 'A', 'F']);
  });

  it('lays the upper slots in the order given: [0, 1, 4, 2, 3] voices I in C as C G A E D D A F', () => {
    expect(voiceChord('I', 'C', 2, undefined, [0, 1, 4, 2, 3]).notes).toEqual(['C', 'G', 'A', 'E', 'D', 'D', 'A', 'F']);
  });

  it('carries the order it was laid in, the recipe s own when none is given', () => {
    expect(voiceChord('ii7', 'A', 2).order).toEqual([0, 1, 2, 3, 4]);
    expect(voiceChord('ii7', 'A', 2, undefined, [1, 0, 3, 4, 2]).order).toEqual([1, 0, 3, 4, 2]);
  });

  it('moves no tone, name, mark or back slot, whatever the order: every role in every key at both colours, all twelve orders, led and not', () => {
    const before = voiceChord('V7', 'Gb', 2);
    const faults: string[] = [];
    for (const key of KEYS) {
      for (const role of ROLES) {
        for (const n of COLOURS) {
          for (const led of [undefined, before]) {
            const plain = voiceChord(role.name, key, n, led);
            for (const order of ORDERS) {
              const laid = voiceChord(role.name, key, n, led, order);
              const label = `${role.name} in ${key} at ${n} ${led ? 'led' : 'plain'} on ${order.join('')}: ${laid.notes.join(' ')}`;
              if (laid.notes.slice(0, 5).join() !== order.map((slot) => plain.notes[slot]).join()) faults.push(`${label}: the front`);
              if (laid.notes.slice(5).join() !== plain.notes.slice(5).join()) faults.push(`${label}: the back slots`);
              if (laid.name !== plain.name) faults.push(`${label}: the name`);
              if (laid.tones.join() !== plain.tones.join()) faults.push(`${label}: the marks`);
            }
          }
        }
      }
    }
    expect(faults).toEqual([]);
  });
});

// Which order a chord is laid in (plan Task 36a; Crawford 2026-12-09): root and fifth swapped on the first draw under
// rootFifth; slots 2 to 4 in one of their five other orders on the second under upper, the one that keeps the most of
// the chord before's notes where it had them (slot for slot, by pitch class), so a robot on that slot plays the same
// note twice; the orders that keep as many picked evenly on the same draw.
describe('slotOrder (CHORD_GRAMMAR Task 36a)', () => {
  const ODDS = { rootFifth: 0.15, upper: 0.4 };
  const C_MAJOR = voiceChord('I', 'C', 2);

  it('lays the recipe s order on draws at or over the odds', () => {
    expect(slotOrder('I', 'C', 2, [0.15, 0.4], ODDS)).toEqual([0, 1, 2, 3, 4]);
    expect(slotOrder('I', 'C', 2, [0.9, 0.9], ODDS, C_MAJOR)).toEqual([0, 1, 2, 3, 4]);
  });

  it('swaps root and fifth on a first draw under rootFifth alone: 0.3 is under the upper odds but not the swap s', () => {
    expect(slotOrder('I', 'C', 2, [0.1, 0.9], ODDS)).toEqual([1, 0, 2, 3, 4]);
    expect(slotOrder('I', 'C', 2, [0.3, 0.9], ODDS)).toEqual([0, 1, 2, 3, 4]);
  });

  it('with no chord before, lays slots 2 to 4 in each of their five other orders evenly over a second draw under upper, never the recipe s', () => {
    expect([0.04, 0.12, 0.2, 0.28, 0.36].map((draw) => slotOrder('I', 'C', 2, [0.9, draw], ODDS).slice(2))).toEqual([
      [2, 4, 3],
      [3, 2, 4],
      [3, 4, 2],
      [4, 2, 3],
      [4, 3, 2],
    ]);
    expect(slotOrder('I', 'C', 2, [0.9, 0.3999], ODDS).slice(2)).toEqual([4, 3, 2]);
    expect(slotOrder('I', 'C', 2, [0.9, 0], ODDS).slice(2)).toEqual([2, 4, 3]);
  });

  it('C to G: lays G s upper slots E B A, keeping E and A where C major had them, whatever the draw under upper', () => {
    // C major C G E D A; G major G D B A E. Of the five other orders only E B A keeps two of E D A in place.
    for (const draw of [0.01, 0.2, 0.39]) expect(slotOrder('V', 'C', 2, [0.5, draw], ODDS, C_MAJOR)).toEqual([0, 1, 4, 2, 3]);
    expect(slotOrder('V', 'C', 2, [0.1, 0.2], ODDS, C_MAJOR)).toEqual([1, 0, 4, 2, 3]);
    const g = voiceChord('V', 'C', 2, C_MAJOR, [0, 1, 4, 2, 3]);
    expect(g.notes).toEqual(['G', 'D', 'E', 'B', 'A', 'A', 'E', 'C']);
    expect([g.notes[2], g.notes[4]]).toEqual([C_MAJOR.notes[2], C_MAJOR.notes[4]]);
  });

  it('picks evenly among the orders that keep as many: Am7 from C major keeps D in slot 3 two ways', () => {
    // Am7 A E C G D: C D G and G D C each keep C major's D in slot 3; the other three keep nothing.
    expect(slotOrder('vi7', 'C', 2, [0.5, 0.1], ODDS, C_MAJOR)).toEqual([0, 1, 2, 4, 3]);
    expect(slotOrder('vi7', 'C', 2, [0.5, 0.3], ODDS, C_MAJOR)).toEqual([0, 1, 3, 4, 2]);
  });

  it('reorders even where the recipe s own order would keep the most: I after I keeps one note, never all three', () => {
    // E A D, D E A and A D E each keep one of E D A; E D A itself is not drawn once the reorder is.
    expect(slotOrder('I', 'C', 2, [0.5, 0.1], ODDS, C_MAJOR)).toEqual([0, 1, 2, 4, 3]);
    expect(slotOrder('I', 'C', 2, [0.5, 0.2], ODDS, C_MAJOR)).toEqual([0, 1, 3, 2, 4]);
    expect(slotOrder('I', 'C', 2, [0.5, 0.39], ODDS, C_MAJOR)).toEqual([0, 1, 4, 3, 2]);
  });

  it('reads the chord before by pitch class, not by spelling: an Fb held in slot 2 counts for E', () => {
    // Read by name, E B A would keep only the A, tied with B E A, and a low draw would take B E A.
    const spelt: { notes: EighthNotes } = { notes: ['C', 'G', 'Fb', 'D', 'A', 'C', 'E', 'G'] };
    for (const draw of [0.01, 0.1, 0.39]) expect(slotOrder('V', 'C', 2, [0.5, draw], ODDS, spelt)).toEqual([0, 1, 4, 2, 3]);
  });

  it('never reorders on odds of 0, whatever the draw', () => {
    expect(slotOrder('V', 'C', 2, [0, 0], { rootFifth: 0, upper: 0 }, C_MAJOR)).toEqual([0, 1, 2, 3, 4]);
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

// The tune's say in a back slot (docs/specs/THE_PITCH_WALK.md §1.6; plan Task 1): `reserve`, the pitch classes a chord's
// tune needs of it, are laid first into slots 5, 6 and 7 in order, spelt as a passing tone is and marked false, and the
// chord says which slots they filled. The slots left are picked as before.
describe('voiceChord: the reserve (THE_PITCH_WALK Task 1)', () => {
  const NO_BEFORE = undefined;
  const NO_ORDER = undefined;
  const NO_BACK = undefined;

  it('lays a reserved B in slot 5, marked false, and picks the colours left after it', () => {
    const chord = voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [11]);
    expect(chord.notes).toEqual(['C', 'G', 'E', 'D', 'A', 'B', 'D', 'A']);
    expect(chord.tones).toEqual([true, true, true, true, true, false, true, true]);
    expect(chord.reserved).toEqual([5]);
  });

  it('lays a reserve of three, a front tone among them ignored, in order into slots 5 and 6, and picks slot 7', () => {
    // F, A, B on I in C at two: A is a front tone. F then B, then the first colour left.
    const chord = voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [5, 9, 11]);
    expect(chord.notes.slice(5)).toEqual(['F', 'B', 'D']);
    expect(chord.tones.slice(5)).toEqual([false, false, true]);
    expect(chord.reserved).toEqual([5, 6]);
  });

  it('fills all three slots from three notes the front lacks, and picks nothing', () => {
    // I in C at one colour plays C G E D E: F, A and B are all fresh, A its second colour.
    const chord = voiceChord('I', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [5, 9, 11]);
    expect(chord.notes.slice(5)).toEqual(['F', 'A', 'B']);
    expect(chord.tones.slice(5)).toEqual([false, false, false]);
    expect(chord.reserved).toEqual([5, 6, 7]);
  });

  it('is today s chord, with no reserved key, on no reserve, an empty one, and one of front tones alone', () => {
    const today = voiceChord('I', 'C', 2);
    expect(voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [])).toEqual(today);
    expect(voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [7, 4])).toEqual(today);
    expect('reserved' in voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [])).toBe(false);
    expect('reserved' in voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [7])).toBe(false);
    expect('reserved' in today).toBe(false);
  });

  // The switch (THE_PITCH_WALK Task 10): on the V of Db at one colour, the reserve F (slot 5) rubs the passing tone G♭
  // a pick would take, so the pick goes elsewhere; no picked passing tone rubs a reserved note.
  it('picks no passing tone that rubs a reserved note, on any draws', () => {
    const rand = alea('reserve-rub');
    const misses: string[] = [];
    for (let k = 0; k < 300; k++) {
      // One pair a back slot (keep draw, pick draw), slots 5 to 7.
      const back: [number, number][] = [0, 1, 2].map(() => [rand(), rand()]);
      const chord = voiceChord('V', 'Db', 1, undefined, undefined, back, [5]);
      expect(chord.notes[5]).toBe('F');
      const rubbing = [6, 7].filter(
        (slot) => !chord.tones[slot] && Math.abs(pitchClass(chord.notes[slot]) - 5) === 1
      );
      if (rubbing.length > 0) misses.push(`draw ${k}: ${chord.notes.slice(5).join(' ')}`);
    }
    expect(misses.slice(0, 3)).toEqual([]);
  });

  it('lays a note once, whatever the reserve repeats', () => {
    const chord = voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [11, 11]);
    expect(chord.notes.slice(5)).toEqual(['B', 'D', 'A']);
    expect(chord.reserved).toEqual([5]);
  });

  it('lays the second colour at one colour, which the front leaves out, as the recipe spells it, marked false', () => {
    // I in C at one colour plays C G E D E; its second colour is A.
    const chord = voiceChord('I', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [9]);
    expect(chord.notes).toEqual(['C', 'G', 'E', 'D', 'E', 'A', 'D', 'F']);
    expect(chord.tones.slice(5)).toEqual([false, true, false]);
    expect(chord.reserved).toEqual([5]);
  });

  it('spells the second colour by the recipe, not by the key s plain name: VI in C at one colour lays F#, never Gb', () => {
    const chord = voiceChord('VI', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [6]);
    expect(chord.notes[5]).toBe('F#');
    expect(chord.tones[5]).toBe(false);
    expect(chord.reserved).toEqual([5]);
  });

  it('spells a reserved passing tone as passingOf does: a borrowed chord by its interval, a diatonic one by its degree', () => {
    expect(voiceChord('bVII', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [3]).notes[5]).toBe('Eb');
    expect(voiceChord('IV', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [11]).notes[5]).toBe('B');
  });

  it('moves no reserved slot when the front is laid in another order', () => {
    const plain = voiceChord('I', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [11]);
    const turned = voiceChord('I', 'C', 2, NO_BEFORE, [1, 0, 2, 3, 4], NO_BACK, [11]);
    expect(turned.notes.slice(5)).toEqual(plain.notes.slice(5));
    expect(turned.order).toEqual([1, 0, 2, 3, 4]);
    expect(turned.reserved).toEqual([5]);
  });

  it('throws on a reserved note that is no note the chord can play', () => {
    // Isus in C takes the third out of its scale: E is nothing a back slot may play.
    expect(() => voiceChord('Isus', 'C', 2, NO_BEFORE, NO_ORDER, NO_BACK, [4])).toThrow(/reserve/);
  });

  it('throws on a reserve of more than three fresh notes, never dropping the fourth', () => {
    // I in C at one colour: F, A and B are the three a back slot may play; C sharp is a fourth, and no note of the chord.
    expect(() => voiceChord('I', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [5, 9, 11, 1])).toThrow(/more than three/);
    expect(() => voiceChord('I', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [1, 5, 9, 11])).toThrow(/more than three/);
  });

  it('counts a repeat or a front tone toward no limit: three fresh notes among them still lay', () => {
    const chord = voiceChord('I', 'C', 1, NO_BEFORE, NO_ORDER, NO_BACK, [5, 5, 0, 9, 7, 11]);
    expect(chord.notes.slice(5)).toEqual(['F', 'A', 'B']);
    expect(chord.reserved).toEqual([5, 6, 7]);
  });
});

// The keeps and the picks round a reserved slot, and the rub (docs/specs/THE_PITCH_WALK.md §1.6, §3; plan Task 2): a kept
// note never lands in a reserved slot, the slots left keep and pick each on its own pair of `back` (the pairs do not
// shift), and a reserved note that rubs is the chord's one rub, so no pick after it rubs; two that rub are both laid.
describe('voiceChord: the reserve with the keeps, the picks and the rub (THE_PITCH_WALK Task 2)', () => {
  const NO_ORDER = undefined;
  /** I in C's front with `back` in its back slots. */
  const holding = (...back: string[]): { notes: EighthNotes } => ({ notes: ['C', 'G', 'E', 'D', 'A', ...back] as EighthNotes });

  it('lays the reserved B in slot 5 though slot 5 would keep E, then picks A and D as the keeps and picks did before', () => {
    const draws: BackDraws = [[0.4, 0], [0.9, 0.6], [0.9, 0]];
    // With no reserve slot 5 keeps E (Task 38a's first test: C G E D A E A D).
    expect(voiceChord('I', 'C', 2, holding('E', 'C', 'G'), NO_ORDER, draws).notes.slice(5)).toEqual(['E', 'A', 'D']);
    const chord = voiceChord('I', 'C', 2, holding('E', 'C', 'G'), NO_ORDER, draws, [11]);
    expect(chord.notes.slice(5)).toEqual(['B', 'A', 'D']);
    expect(chord.tones.slice(5)).toEqual([false, true, true]);
    expect(chord.reserved).toEqual([5]);
  });

  it('keeps slot 6 on its own pair, back[1], with slot 5 reserved: the pairs do not shift', () => {
    // Slot 6 keeps G on 0.2; slot 7 picks the first colour left on 0.9. Slot 6 on back[0] (0.9) would pick D, slot 7 A.
    const chord = voiceChord('I', 'C', 2, holding('C', 'G', 'E'), NO_ORDER, [[0.9, 0], [0.2, 0], [0.9, 0]], [11]);
    expect(chord.notes.slice(5)).toEqual(['B', 'G', 'D']);
  });

  it('keeps slot 7 on its own pair, back[2], with slot 5 reserved: the pairs do not shift', () => {
    // Slot 6 picks D on 0.9; slot 7 keeps E on 0.2. Slot 7 on back[1] (0.9) would pick A.
    const chord = voiceChord('I', 'C', 2, holding('C', 'G', 'E'), NO_ORDER, [[0.9, 0], [0.9, 0], [0.2, 0]], [11]);
    expect(chord.notes.slice(5)).toEqual(['B', 'D', 'E']);
  });

  it('keeps nothing into a reserved slot whatever the keep draws, and the reserved notes stay in order', () => {
    const chord = voiceChord('I', 'C', 1, holding('E', 'C', 'G'), NO_ORDER, [[0, 0], [0, 0], [0, 0]], [5, 9]);
    expect(chord.notes.slice(5, 7)).toEqual(['F', 'A']);
    expect(chord.reserved).toEqual([5, 6]);
    expect(chord.notes[7]).toBe('G');
  });

  it('counts a reserved rub as the one rub of the chord: I in C at one colour with F reserved picks D then C, never B', () => {
    // F rubs E. Without it the same draws pick D F C (the passing tone F rubs E and lets no second rub in).
    expect(voiceChord('I', 'C', 1).notes.slice(5)).toEqual(['D', 'F', 'C']);
    const chord = voiceChord('I', 'C', 1, undefined, NO_ORDER, undefined, [5]);
    expect(chord.notes.slice(5)).toEqual(['F', 'D', 'C']);
    expect(chord.tones.slice(5)).toEqual([false, true, true]);
    expect(chord.reserved).toEqual([5]);
  });

  it('lays two reserved notes that both rub, F and B on I in C at one colour, both marked false', () => {
    const chord = voiceChord('I', 'C', 1, undefined, NO_ORDER, undefined, [5, 11]);
    expect(chord.notes.slice(5)).toEqual(['F', 'B', 'D']);
    expect(chord.tones.slice(5)).toEqual([false, false, true]);
    expect(chord.reserved).toEqual([5, 6]);
  });
});

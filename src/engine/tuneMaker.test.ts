import alea from 'alea';
import { describe, expect, it, vi } from 'vitest';

import { counterBar, ideaOnChords, tuneBar, tuneChanges } from './tuneBars';
import {
  counterOf,
  coreTones,
  directionOf,
  formFor,
  heightOf,
  ideaBody,
  landingsOf,
  relanded,
  nearestStep,
  sounded,
  stepDegrees,
  stepScale,
  stepsBetween,
  toneAt,
  tuneCells,
  tuneNeeds,
  tuneWindow,
  tuneWindowOf,
  writeBody,
  writeIdea,
  writeTune,
} from './tuneMaker';
import type { Idea, IdeaCells, Tune, TuneNote } from './tuneMaker';
import type { ReadNote } from './tuneBars';
import { chordTones, pitchClass, voiceChord } from './harmonySystem';
import { eventSixteenths } from './melodyDevelopment';
import { chordOf } from './songWalks';
import { TUNE_OCTAVES, TUNE_REDRAWS_MAX, TUNE_SLOTS_PER_CHORD } from '../constants';
import { OCTAVE_REGISTERS } from '../data/octaveRegisters';
import { KEYS, ROLES, roleOf } from '../data/chordRoles';
import type { KeyName } from '../data/chordRoles';
import { cellNotes } from '../data/tuneCells';
import { TUNE_CELLS, TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName, TuneFamily } from '../data/tuneTables';
import { TUNE_STYLES } from '../data/tuneStyles';
import type { TuneStyle } from '../data/tuneStyles';
import type { MelodyEvent } from '../types/Robot';
import type { BuiltChord, SongCharacter, Written } from '../types/song';

// Groundwork Task 8: a made-up style filed in the table beside Hymn, so its describe reads it as TUNE_STYLES['made-up'].
// Three cells and one family, a window of 3 behind and 10 ahead (thirteen semitones, where Hymn's is nineteen), every B
// the swap, landings of 4 slots. The rest of the table is the real one.
vi.mock('../data/tuneStyles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/tuneStyles')>();
  const madeUp: TuneStyle = {
    ...actual.TUNE_STYLES.hymn,
    // SongCharacter has one member; the made-up id is cast to it (the groundwork plan's Task 8).
    id: 'made-up' as SongCharacter,
    cells: ['push', 'long-short-short', 'skip'],
    families: ['middle'],
    window: { behind: 3, ahead: 10 },
    bSwapOdds: 1,
    landingSlots: 4,
  };
  const table: Record<string, TuneStyle> = { ...actual.TUNE_STYLES, [madeUp.id]: madeUp };
  return { ...actual, TUNE_STYLES: table, styleOf: (character: string) => table[character] };
});

// The tune maker (docs/specs/THE_SINGER.md §1.4 to §1.7, §5.1; plan docs/tasks/THE_SINGER.md Tasks 2 to 11). A height
// is semitones over C of the tune's octave 0, so C is 0, the G over it 7 and the C over that 12.

const C = 0;
const D = 2;
const E = 4;
const F = 5;
const G = 7;
const A = 9;

/** Hymn, the style every case before Groundwork Task 6 was written in (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2). */
const HYMN = TUNE_STYLES.hymn;

describe('Task 2: coreTones', () => {
  it('is the recipe first four: root, fifth, third (or fourth), first colour', () => {
    expect(coreTones('I', 'C')).toEqual([C, G, E, D]);
    expect(coreTones('ii7', 'C')).toEqual([D, A, F, C]);
    expect(coreTones('Isus', 'C')).toEqual([C, G, F, D]);
    expect(coreTones('V7', 'G')).toEqual([D, A, 6, C]);
  });

  it('every role in every key: four different pitch classes, each rung one to five semitones', () => {
    for (const key of KEYS) {
      for (const role of ROLES) {
        const core = coreTones(role.name, key);
        expect(new Set(core).size).toBe(4);
        for (const pc of core) {
          for (const octave of [-1, 0, 1]) {
            const from = pc + 12 * octave;
            const up = stepDegrees(core, from, 1) - from;
            const down = from - stepDegrees(core, from, -1);
            expect(up).toBeGreaterThanOrEqual(1);
            expect(up).toBeLessThanOrEqual(5);
            expect(down).toBeGreaterThanOrEqual(1);
            expect(down).toBeLessThanOrEqual(5);
          }
        }
      }
    }
  });
});

// The pitch walk (docs/specs/THE_PITCH_WALK.md; plan docs/tasks/THE_PITCH_WALK.md Task 3). The step scale: the notes a
// chord's line moves on, in order up from the root.
describe('Pitch walk Task 3: stepScale', () => {
  const B = 11;
  const Bb = 10;
  const Eb = 3;

  it('I in C is C D E F G A B', () => {
    expect(stepScale('I', 'C')).toEqual([C, D, E, F, G, A, B]);
  });

  it('Isus in C has six notes and no E: the sus scale has no major third', () => {
    const scale = stepScale('Isus', 'C');
    expect(scale).toHaveLength(6);
    expect(scale).not.toContain(E);
    expect(scale[0]).toBe(C);
  });

  it('bVII in C is B-flat major from B-flat', () => {
    expect(stepScale('bVII', 'C')).toEqual([Bb, C, D, Eb, F, G, A]);
  });

  it('V in C starts on G and is the key scale', () => {
    expect(stepScale('V', 'C')).toEqual([G, A, B, C, D, E, F]);
  });

  it('IV in C is the key scale from F, a B natural and not a B-flat', () => {
    expect(stepScale('IV', 'C')).toEqual([F, G, A, B, C, D, E]);
  });

  it('every role in every key: six classes on a sus and seven on the rest, in order up from the root, holding the four core tones', () => {
    for (const key of KEYS) {
      for (const role of ROLES) {
        const scale = stepScale(role.name, key);
        const core = coreTones(role.name, key);
        expect(scale).toHaveLength(roleOf(role.name)?.quality === 'sus' ? 6 : 7);
        expect(scale[0]).toBe(core[0]);
        const above = scale.map((pc) => (pc - scale[0] + 12) % 12);
        expect([...above].sort((a, b) => a - b)).toEqual(above);
        expect(new Set(scale).size).toBe(scale.length);
        for (const pc of core) expect(scale).toContain(pc);
      }
    }
  });

  it('every role the key owns is the key major scale, in every key', () => {
    const owned = ['I', 'ii7', 'iii7', 'IV', 'V', 'V7', 'vi7'];
    for (const key of KEYS) {
      const keyScale = [0, 2, 4, 5, 7, 9, 11].map((step) => (pitchClass(key) + step) % 12).sort((a, b) => a - b);
      for (const role of owned) {
        expect([...stepScale(role, key)].sort((a, b) => a - b)).toEqual(keyScale);
      }
    }
  });

  it('an unknown role throws', () => {
    expect(() => stepScale('nonesuch', 'C')).toThrow();
  });
});

describe('Task 2: the rungs', () => {
  const I = coreTones('I', 'C');
  const IV = coreTones('IV', 'C');

  it('one rung up from E on I in C is G and one down is D', () => {
    expect(stepDegrees(I, E, 1)).toBe(G);
    expect(stepDegrees(I, E, -1)).toBe(D);
  });

  it('one rung up from G is C, an octave higher; down from C is the G under it', () => {
    expect(stepDegrees(I, G, 1)).toBe(12);
    expect(stepDegrees(I, C, -1)).toBe(G - 12);
  });

  it('steps several rungs and none at 0', () => {
    expect(stepDegrees(I, C, 2)).toBe(E);
    expect(stepDegrees(I, C, 4)).toBe(12);
    expect(stepDegrees(I, E, -2)).toBe(C);
    expect(stepDegrees(I, E, 0)).toBe(E);
  });

  it('from a note off the ladder a rung is the next ladder note that way', () => {
    expect(stepDegrees(I, F, 1)).toBe(G);
    expect(stepDegrees(I, F, -1)).toBe(E);
  });

  it('the core tone of IV in C nearest E is F', () => {
    expect(nearestStep(IV, E)).toBe(F);
    expect(nearestStep(IV, E + 12)).toBe(F + 12);
  });

  it('a tie goes to the lower', () => {
    // I in C: C# (1) is a semitone from C and from D.
    expect(nearestStep(I, 1)).toBe(C);
    // IV in C: B (11) is two from A and one from the C over it; Bb (10) is one from A and two from C.
    expect(nearestStep(IV, 11)).toBe(12);
    expect(nearestStep(IV, 10)).toBe(A);
    // F (5) on I is one from E and two from G.
    expect(nearestStep(I, F)).toBe(E);
    // A note on the ladder is its own nearest.
    expect(nearestStep(I, G)).toBe(G);
  });

  it('the rungs between two notes, signed; a note off the chord counts from its nearest core tone', () => {
    expect(stepsBetween(I, C, E)).toBe(2);
    expect(stepsBetween(I, E, C)).toBe(-2);
    expect(stepsBetween(I, G, 12)).toBe(1);
    expect(stepsBetween(I, D, D + 12)).toBe(4);
    expect(stepsBetween(I, E, E)).toBe(0);
    // F reads as E (its nearest, the lower on a tie with G being two away): E to G is one rung.
    expect(stepsBetween(I, F, G)).toBe(1);
    // On IV in C, E reads as F: F to A is two rungs (F G A).
    expect(stepsBetween(IV, E, A)).toBe(2);
  });
});

// The pitch walk (docs/specs/THE_PITCH_WALK.md §1.3, §5.1; plan docs/tasks/THE_PITCH_WALK.md Task 14). The three
// readers on the step scale laid octave on octave; generic over any pitch-class list, so on a core-tone list they are
// the rungs the writers still step on.
describe('Pitch walk Task 14: stepDegrees, nearestStep, stepsBetween', () => {
  const B = 11;
  const Bb = 10;
  const Eb = 3;
  const I = stepScale('I', 'C');
  const Isus = stepScale('Isus', 'C');
  const bVII = stepScale('bVII', 'C');

  describe('stepDegrees', () => {
    it('a step up from E on I in C is F and one down is D', () => {
      expect(stepDegrees(I, E, 1)).toBe(F);
      expect(stepDegrees(I, E, -1)).toBe(D);
    });

    it('a step up from B is the C an octave higher (11 to 12) and one down from C is the B under it', () => {
      expect(stepDegrees(I, B, 1)).toBe(12);
      expect(stepDegrees(I, C, -1)).toBe(B - 12);
    });

    it('steps several at once and none at 0', () => {
      expect(stepDegrees(I, C, 3)).toBe(F);
      expect(stepDegrees(I, F, -3)).toBe(C);
      expect(stepDegrees(I, C, 7)).toBe(12);
      expect(stepDegrees(I, C, -7)).toBe(-12);
      expect(stepDegrees(I, E, 0)).toBe(E);
    });

    it('works the same in any octave, above and below 0', () => {
      expect(stepDegrees(I, E + 24, 1)).toBe(F + 24);
      expect(stepDegrees(I, E - 24, -1)).toBe(D - 24);
      expect(stepDegrees(I, B + 12, 1)).toBe(24);
    });

    it('a step is a scale note, not a semitone: over Isus in C the line goes D F G', () => {
      expect(stepDegrees(Isus, D, 1)).toBe(F);
      expect(stepDegrees(Isus, F, 1)).toBe(G);
      expect(stepDegrees(Isus, F, -1)).toBe(D);
    });

    it('from a note off the scale one step is the first scale note that way', () => {
      expect(stepDegrees(I, 1, 1)).toBe(D);
      expect(stepDegrees(I, 1, -1)).toBe(C);
      expect(stepDegrees(I, 1, 2)).toBe(E);
      expect(stepDegrees(I, 1, -2)).toBe(B - 12);
    });

    it('steps a scale that wraps the octave in order up from its root (bVII in C)', () => {
      expect(stepDegrees(bVII, Bb, 1)).toBe(12);
      expect(stepDegrees(bVII, 12, 1)).toBe(D + 12);
      expect(stepDegrees(bVII, Bb, -1)).toBe(A);
      expect(stepDegrees(bVII, C, -1)).toBe(Bb - 12);
      expect(stepDegrees(bVII, Bb, 7)).toBe(Bb + 12);
    });
  });

  describe('nearestStep', () => {
    it('a note on the scale is its own nearest', () => {
      for (const pc of I) expect(nearestStep(I, pc)).toBe(pc);
      expect(nearestStep(I, G + 12)).toBe(G + 12);
    });

    it('from a note off a borrowed chord scale (C-sharp on bVII in C) it is the nearer of C and D, the lower on a tie', () => {
      expect(nearestStep(bVII, 1)).toBe(C);
      expect(nearestStep(bVII, 1 + 12)).toBe(C + 12);
      expect(nearestStep(bVII, 1 - 12)).toBe(C - 12);
    });

    it('a tie goes to the lower where the scale wraps the octave too (B on bVII is a semitone from B-flat and from C)', () => {
      expect(nearestStep(bVII, B)).toBe(Bb);
      expect(nearestStep(bVII, B + 12)).toBe(Bb + 12);
    });

    it('is the nearer one when the two are not level', () => {
      // Isus in C has a gap of three from D to F: E (4) is two from D and one from F; D-sharp (3) is one from D, two from F.
      expect(nearestStep(Isus, E)).toBe(F);
      expect(nearestStep(Isus, E - 12)).toBe(F - 12);
      expect(nearestStep(Isus, 3)).toBe(D);
    });

    it('a note between two neighbours a whole tone apart is level, the lower (E on bVII, D-sharp on I)', () => {
      expect(nearestStep(bVII, E)).toBe(Eb);
      expect(nearestStep(I, 3)).toBe(D);
    });
  });

  describe('stepsBetween', () => {
    it('counts the steps from one note to another, signed: up is positive', () => {
      expect(stepsBetween(I, C, E)).toBe(2);
      expect(stepsBetween(I, E, C)).toBe(-2);
      expect(stepsBetween(I, B, 12)).toBe(1);
      expect(stepsBetween(I, C, 12)).toBe(7);
      expect(stepsBetween(I, E, E)).toBe(0);
      expect(stepsBetween(I, 12, C)).toBe(-7);
    });

    it('counts across octaves and below 0', () => {
      expect(stepsBetween(I, C - 12, E + 12)).toBe(16);
      expect(stepsBetween(I, E + 12, C - 12)).toBe(-16);
    });

    it('counts a step the sus scale does not have as no step: D to G on Isus is two', () => {
      expect(stepsBetween(Isus, D, G)).toBe(2);
    });

    it('a note off the scale counts from its nearest, either end', () => {
      // bVII in C: C-sharp reads as C, E (4) reads as E-flat (3); C D E-flat is two.
      expect(stepsBetween(bVII, 1, 4)).toBe(2);
      expect(stepsBetween(bVII, 4, 1)).toBe(-2);
      // From the nearest, not from the scale's root: B-flat (10) to the F over it (17) is four; C-sharp to F is three.
      expect(stepsBetween(bVII, Bb, F + 12)).toBe(4);
      expect(stepsBetween(bVII, 1, F)).toBe(3);
    });
  });

  // The hand cases on a core-tone list are the describe above ("the rungs"); this is the same list read in full.
  describe('on a core-tone list, the ladder the writers step on', () => {
    it('over every role in every key, from every height of three octaves, they agree with a brute-force ladder laid out in full', () => {
      // The reference is the ladder as a sorted list over thirteen octaves, read by index.
      for (const key of KEYS) {
        for (const role of ROLES) {
          const core = coreTones(role.name, key);
          const ladder = [...Array(13).keys()]
            .flatMap((o) => core.map((pc) => pc + 12 * (o - 6)))
            .sort((a, b) => a - b);
          const nearestIndex = (h: number) => {
            let best = 0;
            ladder.forEach((note, i) => {
              if (Math.abs(note - h) < Math.abs(ladder[best] - h)) best = i;
            });
            return best;
          };
          for (let h = -12; h < 24; h++) {
            expect(nearestStep(core, h)).toBe(ladder[nearestIndex(h)]);
            const at = nearestIndex(h);
            // A step from a note off the ladder is not a count of places on it, so only a ladder note is stepped.
            if (ladder.includes(h)) {
              for (let n = -6; n <= 6; n++) expect(stepDegrees(core, h, n)).toBe(ladder[at + n]);
            }
            for (const to of [h - 13, h - 5, h, h + 1, h + 9, h + 14]) {
              expect(stepsBetween(core, h, to)).toBe(nearestIndex(to) - at);
            }
          }
        }
      }
    });
  });

  it('stepping n then counting the steps back gives n, on every role in every key', () => {
    for (const key of KEYS) {
      for (const role of ROLES) {
        const scale = stepScale(role.name, key);
        for (const from of scale) {
          for (let n = -9; n <= 9; n++) {
            expect(stepsBetween(scale, from, stepDegrees(scale, from, n))).toBe(n);
          }
        }
      }
    }
  });
});

describe('Task 2: tuneCells', () => {
  const CELLS = Object.keys(TUNE_CELLS) as TuneCellName[];
  const FAMILIES = Object.keys(TUNE_FORMS);
  const streams = Array.from({ length: 1000 }, (_, i) => `w${i}:song:opener:tune:chorus`);

  it('the same stream gives the same answer; another stream may give another', () => {
    expect(tuneCells('x:song:opener:tune:verse', TUNE_STYLES.hymn)).toEqual(
      tuneCells('x:song:opener:tune:verse', TUNE_STYLES.hymn)
    );
    const answers = new Set(
      streams.slice(0, 50).map((s) => JSON.stringify(tuneCells(s, TUNE_STYLES.hymn)))
    );
    expect(answers.size).toBeGreaterThan(10);
  });

  it('A is none of `taken` and B is never A', () => {
    const taken: TuneCellName[] = ['walk', 'dotted'];
    for (const stream of streams) {
      const plain = tuneCells(stream, TUNE_STYLES.hymn);
      expect(plain.B.busy).not.toBe(plain.A.busy);
      const cells = tuneCells(stream, TUNE_STYLES.hymn, taken);
      expect(taken).not.toContain(cells.A.busy);
      expect(cells.B.busy).not.toBe(cells.A.busy);
      expect(CELLS).toContain(cells.A.busy);
      expect(CELLS).toContain(cells.B.busy);
    }
  });

  it('the family never moves with `taken`, and B follows A alone', () => {
    const taken: TuneCellName[] = ['walk', 'lilt'];
    for (const stream of streams) {
      const plain = tuneCells(stream, TUNE_STYLES.hymn);
      const cells = tuneCells(stream, TUNE_STYLES.hymn, taken);
      expect(cells.family).toBe(plain.family);
      if (cells.A.busy === plain.A.busy && cells.A.plain === plain.A.plain) {
        expect(cells.B).toEqual(plain.B);
      }
    }
  });

  it('each family comes about one time in four, and every cell is drawn for A and for B', () => {
    const counts = new Map<string, number>();
    const seenA = new Set<string>();
    const seenB = new Set<string>();
    for (const stream of streams) {
      const { family, A, B } = tuneCells(stream, TUNE_STYLES.hymn);
      counts.set(family, (counts.get(family) ?? 0) + 1);
      seenA.add(A.busy).add(A.plain);
      seenB.add(B.busy).add(B.plain);
    }
    for (const family of FAMILIES) {
      expect(counts.get(family) ?? 0).toBeGreaterThan(200);
      expect(counts.get(family) ?? 0).toBeLessThan(300);
    }
    expect(seenA.size).toBe(10);
    expect(seenB.size).toBe(10);
  });
});

// Groundwork Task 5: a style restricts the draw (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2, §5.1 row 1).
describe('Groundwork Task 5: tuneCells draws from the style', () => {
  // The file's made-up style (the mock at the top), filed under its own id: three cells of three counts (5, 3 and 6
  // notes) and one family, none of them first in its table.
  const madeUp: TuneStyle = TUNE_STYLES['made-up' as SongCharacter];
  const streams = Array.from({ length: 1000 }, (_, i) => `w${i}:song:opener:tune:bridge`);
  // Nothing taken; two cells outside the style; one of its own; two of its own (one left, of one count: the second
  // cell falls back to the style's others); all three (the first cell falls back to the whole style).
  const TAKEN: readonly (readonly TuneCellName[])[] = [
    [],
    ['walk', 'dotted'],
    ['push'],
    ['push', 'skip'],
    ['push', 'long-short-short', 'skip'],
  ];

  it('draws no cell and no family outside the style, whatever is taken (over 1000 streams)', () => {
    for (const taken of TAKEN) {
      for (const stream of streams) {
        const { family, A, B } = tuneCells(stream, madeUp, taken);
        expect(family).toBe('middle');
        for (const cell of [A.busy, A.plain, B.busy, B.plain]) expect(madeUp.cells).toContain(cell);
      }
    }
  });

  it('draws each of its three cells for A and for B', () => {
    const seenA = new Set<string>();
    const seenB = new Set<string>();
    for (const stream of streams) {
      const { A, B } = tuneCells(stream, madeUp);
      seenA.add(A.busy).add(A.plain);
      seenB.add(B.busy).add(B.plain);
    }
    expect([...seenA].sort()).toEqual([...madeUp.cells].sort());
    expect([...seenB].sort()).toEqual([...madeUp.cells].sort());
  });
});

// The pitch walk, Task 22: two cells an idea (spec §1.4 rule 1, §1.5; the cells' draws in the plan's Architecture
// Decisions). The busier of a pair plays the first phrase, the other the second.
describe('Pitch walk Task 22: tuneCells, two cells an idea', () => {
  const CELLS = Object.keys(TUNE_CELLS) as TuneCellName[];
  const countOf = (cell: TuneCellName) => cellNotes(cell).length;
  const streams = Array.from({ length: 500 }, (_, i) => `w${i}:song:opener:tune:verse`);
  const TAKEN: readonly (readonly TuneCellName[])[] = [
    [],
    ['walk'],
    ['walk', 'dotted'],
    ['skip', 'push'],
    ['walk', 'dotted', 'turn', 'lilt', 'run-up'],
  ];

  it("A's two cells differ in count and the busier is busy; B's likewise (over 500 streams)", () => {
    for (const stream of streams) {
      const { A, B } = tuneCells(stream, TUNE_STYLES.hymn);
      for (const pair of [A, B]) {
        expect(countOf(pair.busy)).toBeGreaterThan(countOf(pair.plain));
      }
    }
  });

  it("B's busy cell is never A's busy, whatever is taken", () => {
    for (const taken of TAKEN) {
      for (const stream of streams) {
        const { A, B } = tuneCells(stream, TUNE_STYLES.hymn, taken);
        expect(B.busy).not.toBe(A.busy);
        expect(B.plain).not.toBe(A.busy);
      }
    }
  });

  it("A's busy and plain cells are none of `taken`", () => {
    for (const taken of TAKEN) {
      for (const stream of streams) {
        const { A } = tuneCells(stream, TUNE_STYLES.hymn, taken);
        expect(taken).not.toContain(A.busy);
        expect(taken).not.toContain(A.plain);
      }
    }
  });

  it('takes five draws on the stream whatever `taken` holds', () => {
    for (const taken of TAKEN) {
      let reads = 0;
      const rand = alea('count');
      tuneCells('count', TUNE_STYLES.hymn, taken, () => (reads++, rand()));
      expect(reads).toBe(5);
    }
  });

  it('the family never moves with `taken`', () => {
    for (const stream of streams) {
      const family = tuneCells(stream, TUNE_STYLES.hymn).family;
      for (const taken of TAKEN) expect(tuneCells(stream, TUNE_STYLES.hymn, taken).family).toBe(family);
    }
  });

  it('every cell comes up as a busy and as a plain cell, for A and for B', () => {
    const seen = { Abusy: new Set<string>(), Aplain: new Set<string>(), Bplain: new Set<string>() };
    for (const stream of streams) {
      const { A, B } = tuneCells(stream, TUNE_STYLES.hymn);
      seen.Abusy.add(A.busy);
      seen.Aplain.add(A.plain);
      seen.Bplain.add(B.plain);
    }
    // Busy cells are those of four notes or more; plain, any but the six-note skip.
    expect(seen.Abusy.size).toBe(CELLS.filter((cell) => countOf(cell) >= 4).length);
    expect(seen.Aplain.size).toBeGreaterThanOrEqual(8);
    expect(seen.Bplain.size).toBeGreaterThanOrEqual(8);
  });

  it('an idea carries the two cells it was written in', () => {
    const w = written('C', 'I vi7 IV V');
    const cells: IdeaCells = { busy: 'run-up', plain: 'lilt' };
    expect(writeIdea(w, HYMN, cells, alea('carried')).cells).toEqual(cells);
  });

  it('a statement in a cell of n notes plays n - 1 moves: the busy cell plays the first phrase whole', () => {
    const w = written('C', 'I vi7 IV V');
    for (const busy of CELLS.filter((cell) => countOf(cell) >= 4)) {
      const notes = ideaBody(w, HYMN, { busy, plain: 'long-short-short' }, alea(`n:${busy}`));
      const statement = notes.filter((note) => note.chord === 0);
      expect(statement).toHaveLength(countOf(busy));
      expect(statement.map((note) => note.slot)).toEqual(cellNotes(busy).map((note) => note.slot));
    }
  });

  it('the second phrase plays the plain cell: its notes and its slots, not the busy cell’s', () => {
    const w = written('C', 'I vi7 IV V');
    for (const plain of ['long-short-short', 'dotted-long'] as const) {
      const notes = ideaBody(w, HYMN, { busy: 'walk', plain }, alea('plain'));
      // Chord 2 is the second phrase's.
      expect(notes.filter((note) => note.chord === 2).map((note) => note.slots)).toEqual(
        cellNotes(plain).map((note) => note.slots)
      );
      expect(notes.filter((note) => note.chord === 0).map((note) => note.slots)).toEqual(
        cellNotes('walk').map((note) => note.slots)
      );
    }
  });
});

// ---- shared by the idea's tasks ----

const CELL_NAMES = Object.keys(TUNE_CELLS) as TuneCellName[];
const written = (key: KeyName, roles: string): Written => ({ key, roles: roles.split(' ') });
/** An idea's two cells with `busy` busy: the plain cell is the three-note `long-short-short` (the body plays only the
 *  busy cell until Task 23, so a test of the first phrase reads `busy` alone). */
const cellsFor = (busy: TuneCellName): IdeaCells => ({ busy, plain: 'long-short-short' });
/** Each chord's core tones: the ladder the writers' rules step on. */
const coresOf = (w: Written) => w.roles.map((role) => coreTones(role, w.key));
/** Each chord's step scale: the list a note's degree is read on. */
const framesOf = (w: Written) => w.roles.map((role) => stepScale(role, w.key));
/** Draws from a fixed list, then 0.5 forever. */
const draws = (...list: number[]) => {
  let i = 0;
  return () => (i < list.length ? list[i++] : 0.5);
};
const heightIn = (note: TuneNote, frames: readonly (readonly number[])[]) =>
  heightOf(note, frames[note.chord]);
const firstPhraseOf = (w: Written) => Math.ceil((w.roles.length - 1) / 2);
const pcOf = (h: number) => ((h % 12) + 12) % 12;

/** The sweep's progressions: four, five and six chords, each in every key in turn. */
const SWEEP_ROLES = ['I vi7 IV V', 'I iii7 vi7 IV V', 'I ii7 V vi7 IV V'];
const SWEEP_SEEDS = 200;
const sweepCases = SWEEP_ROLES.flatMap((roles) =>
  Array.from({ length: SWEEP_SEEDS }, (_, seed) => ({
    w: written(KEYS[seed % 12], roles),
    cell: CELL_NAMES[seed % CELL_NAMES.length],
    seed,
  }))
);
/** The body of a sweep case and its kind. */
const readOf = (c: (typeof sweepCases)[number]) =>
  writeBody(c.w, HYMN, cellsFor(c.cell), alea(`body:${c.w.roles.join(' ')}:${c.seed}`));
const bodyOf = (c: (typeof sweepCases)[number]) => readOf(c).notes;

/** The notes of `notes` that are a start (the first note of the idea, or of a later chord: each chord plays one
 *  statement), not a move from the note before. */
const isStart = (_w: Written, notes: readonly TuneNote[], i: number) =>
  i === 0 || notes[i].chord !== notes[i - 1].chord;

describe('Task 3: ideaBody, rules 1 to 6', () => {
  it('on I vi7 IV V in C the notes sit on the cell slots over three chords and the fourth is empty', () => {
    const notes = ideaBody(written('C', 'I vi7 IV V'), HYMN, cellsFor('walk'), alea('task 3'));
    expect(new Set(notes.map((n) => n.chord))).toEqual(new Set([0, 1, 2]));
    // walk is 4 4 4 4; the first phrase (chords 0 and 1) closes chord 1 over its last four slots. The second phrase
    // (chord 2) plays the plain cell, long-short-short: 8 4 4.
    expect(notes.filter((n) => n.chord === 0).map((n) => [n.slot, n.slots])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
      [12, 4],
    ]);
    expect(notes.filter((n) => n.chord === 1).map((n) => [n.slot, n.slots])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
    ]);
    expect(notes.filter((n) => n.chord === 2).map((n) => [n.slot, n.slots])).toEqual([
      [0, 8],
      [8, 4],
      [12, 4],
    ]);
  });

  it('every note: an even slot, 2 to 8 slots, its side of the middle, a degree of its step scale; the last chord holds nothing', () => {
    for (const c of sweepCases) {
      const notes = bodyOf(c);
      expect(notes.length).toBeGreaterThan(0);
      for (const n of notes) {
        expect(n.slot % 2).toBe(0);
        expect([2, 4, 6, 8]).toContain(n.slots);
        const middle = TUNE_SLOTS_PER_CHORD / 2;
        if (n.slot < middle) expect(n.slot + n.slots).toBeLessThanOrEqual(middle);
        expect(n.slot + n.slots).toBeLessThanOrEqual(TUNE_SLOTS_PER_CHORD);
        const scale = stepScale(c.w.roles[n.chord], c.w.key);
        expect(n.tone.degree).toBeLessThan(scale.length);
        expect(scale).toContain(pcOf(heightOf(n, scale)));
        expect(n.chord).toBeLessThan(c.w.roles.length - 1);
      }
      for (let i = 1; i < notes.length; i++) {
        const [a, b] = [notes[i - 1], notes[i]];
        expect(a.chord < b.chord || a.slot + a.slots <= b.slot).toBe(true);
      }
    }
  });

  it('the phrases are 2 and 1, 2 and 2, 3 and 2 chords: only the first phrase last chord closes early', () => {
    for (const c of sweepCases) {
      const notes = bodyOf(c);
      const closing = firstPhraseOf(c.w) - 1;
      for (let chord = 0; chord < c.w.roles.length - 1; chord++) {
        const ends = notes.filter((n) => n.chord === chord).map((n) => n.slot + n.slots);
        const last = Math.max(...ends);
        if (chord === closing)
          expect(last).toBeLessThanOrEqual(TUNE_SLOTS_PER_CHORD - HYMN.halfCloseSlots);
        else expect(last).toBe(TUNE_SLOTS_PER_CHORD);
      }
    }
    expect(
      [4, 5, 6].map((n) => [
        firstPhraseOf(written('C', 'I '.repeat(n).trim())),
        n - 1 - firstPhraseOf(written('C', 'I '.repeat(n).trim())),
      ])
    ).toEqual([
      [2, 1],
      [2, 2],
      [3, 2],
    ]);
  });

  it('no note leaves the window; no move is over two steps; a skip is followed by a step back; no note three times running (the last statement’s one varied note is the Task 24 describe’s)', () => {
    for (const c of sweepCases) {
      const { notes, kind } = readOf(c);
      const lastChord = notes.at(-1)!.chord;
      const frames = framesOf(c.w);
      const h = notes.map((n) => heightIn(n, frames));
      const [behind, ahead] =
        kind === 'down'
          ? [HYMN.window.ahead, HYMN.window.behind - HYMN.aHeadroom]
          : [HYMN.window.behind, HYMN.window.ahead - HYMN.aHeadroom];
      for (const x of h) {
        expect(x).toBeGreaterThanOrEqual(h[0] - behind);
        expect(x).toBeLessThanOrEqual(h[0] + ahead);
      }
      let last: number | undefined;
      for (let i = 1; i < notes.length; i++) {
        if (isStart(c.w, notes, i) || notes[i].chord === lastChord) {
          last = undefined;
          continue;
        }
        const move = stepsBetween(frames[notes[i].chord], h[i - 1], h[i]);
        expect(Math.abs(move)).toBeLessThanOrEqual(2);
        if (last !== undefined && Math.abs(last) === 2) expect(move).toBe(-Math.sign(last));
        last = move;
      }
      for (let i = 2; i < h.length; i++) expect(h[i] === h[i - 1] && h[i] === h[i - 2]).toBe(false);
    }
  });

  it('each later chord of the first phrase makes the figure moves from the note of its own step scale nearest the first note (a falling idea starts each a step lower: the Task 23 describe)', () => {
    let repeats = 0;
    let exact = 0;
    for (const c of sweepCases) {
      const { notes, kind } = readOf(c);
      if (kind === 'down') continue;
      const frames = framesOf(c.w);
      const h = notes.map((n) => heightIn(n, frames));
      const movesOn = (chord: number) => {
        const at = notes.flatMap((n, i) => (n.chord === chord ? [i] : []));
        return {
          start: h[at[0]],
          moves: at.slice(1).map((i) => stepsBetween(frames[chord], h[i - 1], h[i])),
        };
      };
      const figure = movesOn(0);
      for (let chord = 1; chord < firstPhraseOf(c.w); chord++) {
        repeats++;
        const copy = movesOn(chord);
        const start = nearestStep(frames[chord], h[0]);
        // The start is the nearest note of the chord's step scale, a step up only where it would sound a third time.
        expect([start, stepDegrees(frames[chord], start, 1)]).toContain(copy.start);
        // The copy is the figure, cut short where it closes: the window never turns a move (the figure is drawn
        // inside it less its kind's reach); only a same-note move that would sound a third time is a step up.
        copy.moves.forEach((move, k) => {
          const want = figure.moves[k];
          expect(move === want || (want === 0 && move === 1)).toBe(true);
        });
        if (copy.start === start && copy.moves.every((m, k) => m === figure.moves[k])) exact++;
      }
    }
    expect(repeats).toBeGreaterThan(0);
    // The rest (about 2 %) start a step up, where the start would sound a third time running.
    expect(exact / repeats).toBeGreaterThan(0.95);
  });

  it('the half close: a note that would start in the last four slots is gone, one that would run in is cut short', () => {
    // I IV V: a body of two chords, the figure (with its half close) and one chord of the second phrase.
    const walk = ideaBody(written('C', 'I IV V'), HYMN, cellsFor('walk'), alea('close'));
    expect(walk.filter((n) => n.chord === 0).map((n) => [n.slot, n.slots])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
    ]);
    const dotted = ideaBody(written('C', 'I IV V'), HYMN, cellsFor('dotted-long'), alea('close'));
    expect(dotted.filter((n) => n.chord === 0).map((n) => [n.slot, n.slots])).toEqual([
      [0, 6],
      [6, 2],
      [8, 4],
    ]);
    const run = ideaBody(written('C', 'I IV V'), HYMN, cellsFor('run-up'), alea('close'));
    expect(run.filter((n) => n.chord === 0).map((n) => [n.slot, n.slots])).toEqual([
      [0, 2],
      [2, 2],
      [4, 4],
      [8, 4],
    ]);
  });

  it('the first note is the third, the fifth or the root by Hymn’s startOdds', () => {
    const w = written('C', 'I vi7 IV V');
    const first = (draw: number) => ideaBody(w, HYMN, cellsFor('walk'), draws(draw))[0].tone;
    // On I in C (C D E F G A B): the third is degree 2, the fifth degree 4, the root degree 0.
    expect(first(0)).toEqual({ degree: 2, octave: 0 });
    expect(first(0.49)).toEqual({ degree: 2, octave: 0 });
    expect(first(0.5)).toEqual({ degree: 4, octave: 0 });
    expect(first(0.84)).toEqual({ degree: 4, octave: 0 });
    expect(first(0.85)).toEqual({ degree: 0, octave: 0 });
    expect(first(0.999)).toEqual({ degree: 0, octave: 0 });
  });

  it('a draw of 0.4 is the same note in the figure', () => {
    // The start (0.1), the kind (0.1, moved up); the first move is a step down with no draw, so the 0.4 is the second
    // move's.
    const notes = ideaBody(written('C', 'I vi7 IV V'), HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.4));
    expect(notes[2].tone).toEqual(notes[1].tone);
  });

  it('the second phrase’s start is counted in steps on the new chord’s step scale', () => {
    // I IV V in C, walk: the third (E), moved up (0.1), a step down (D), up (E, 0.65), down (D, dropped by the half
    // close), the shift under 0.8 (0.4): three steps over E on IV (F G A B C D E): A.
    const w = written('C', 'I IV V');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.65, 0.1, 0.4));
    const frames = framesOf(w);
    expect(notes.filter((n) => n.chord === 0).map((n) => heightIn(n, frames))).toEqual([E, D, E]);
    const start = heightIn(notes.find((n) => n.chord === 1)!, frames);
    expect(start).toBe(A);
    expect(stepsBetween(frames[1], E, start)).toBe(3);
  });

  it('a move that would leave the window goes the other way', () => {
    // From the root (C): a step down to B, then a skip down (0.85) would reach G, five under C: it goes up to D.
    const w = written('C', 'I vi7 IV V');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.9, 0.1, 0.85, 0.5));
    const frames = framesOf(w);
    expect(notes.slice(0, 3).map((n) => heightIn(n, frames))).toEqual([C, -1, D]);
  });

  it('after a skip the next move is a step back, with no draw taken', () => {
    // From E: a step down to D (no draw), a skip up to F (0.95); the step back to E (no draw) is dropped by the half
    // close, and the 0.65 after the skip is never read.
    const w = written('C', 'I vi7 IV V');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.95, 0.65, 0.1));
    const frames = framesOf(w);
    expect(notes.slice(0, 3).map((n) => heightIn(n, frames))).toEqual([E, D, F]);
  });

  it('the same note twice running stands (a third is a step up, the Task 21 describe)', () => {
    const w = written('C', 'I vi7 IV V');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.4, 0.4));
    const frames = framesOf(w);
    expect(notes.slice(0, 3).map((n) => heightIn(n, frames))).toEqual([E, D, D]);
  });

  it('a progression of two chords has a body of one, the figure with its half close; one of one chord has none', () => {
    const two = ideaBody(written('C', 'I V'), HYMN, cellsFor('walk'), alea('two'));
    expect(two.map((n) => [n.chord, n.slot])).toEqual([
      [0, 0],
      [0, 4],
      [0, 8],
    ]);
    expect(ideaBody(written('C', 'I'), HYMN, cellsFor('walk'), alea('one'))).toEqual([]);
  });

  it('the same draws give the same body', () => {
    const w = written('Eb', 'I iii7 vi7 IV V');
    expect(ideaBody(w, HYMN, cellsFor('skip'), alea('same'))).toEqual(
      ideaBody(w, HYMN, cellsFor('skip'), alea('same'))
    );
  });

  it('a start handed in is the first note, and the window is counted from it', () => {
    const w = written('C', 'I vi7 IV V');
    const frames = framesOf(w);
    const kinds = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const { notes, kind } = writeBody(w, HYMN, cellsFor('walk'), alea(`from:${seed}`), 12);
      kinds.add(kind);
      const { low, high } = tuneWindow(12, HYMN, directionOf(kind));
      expect(heightIn(notes[0], frames)).toBe(12);
      for (const n of notes) {
        expect(heightIn(n, frames)).toBeGreaterThanOrEqual(low);
        expect(heightIn(n, frames)).toBeLessThanOrEqual(high - HYMN.aHeadroom);
      }
    }
    expect(kinds.size).toBe(4);
  });
});

describe('Pitch walk Task 21: the ladder is the step scale', () => {
  const Eb = 3;
  /** A draw count: the draws a body takes from `rand`. */
  const counting = (...list: number[]) => {
    const next = draws(...list);
    const read = { count: 0 };
    return {
      read,
      rand: () => {
        read.count++;
        return next();
      },
    };
  };
  const heightsOf = (w: Written, notes: readonly TuneNote[], chord: number) =>
    notes.filter((n) => n.chord === chord).map((n) => heightIn(n, framesOf(w)));

  it('the figure’s first move is a step down and takes no draw', () => {
    // I V, walk (four notes): the start is one draw, the kind one, the first move none, the other two moves one each,
    // then the variation's two (the last note under 0.2).
    const w = written('C', 'I V');
    const { rand, read } = counting(0.1, 0.1, 0.5, 0.5, 0.2, 0.5);
    const notes = ideaBody(w, HYMN, cellsFor('walk'), rand);
    expect(read.count).toBe(6);
    expect(heightsOf(w, notes, 0).slice(0, 2)).toEqual([E, D]);
  });

  it('a skip is paid back by a step the other way, with no draw', () => {
    // From G: a step down to F (no draw); a skip up (0.95) to A; the step back to G with no draw. The run-up cell
    // keeps four notes: three draws (the start, the kind, the skip) and the variation's two, no more. The step back is
    // G; the variation moves that last note a step the way the step back went (down), to F.
    const w = written('C', 'I V');
    const { rand, read } = counting(0.5, 0.1, 0.95, 0.2, 0.5);
    const notes = ideaBody(w, HYMN, cellsFor('run-up'), rand);
    expect(heightsOf(w, notes, 0)).toEqual([G, F, A, F]);
    expect(read.count).toBe(5);
  });

  it('the figure’s odds read in steps, in order: down, the same, up, a skip down, a skip up', () => {
    const w = written('C', 'I V');
    const third = (draw: number) =>
      heightsOf(w, ideaBody(w, HYMN, cellsFor('walk'), draws(0.5, 0.1, draw)), 0)[2];
    // From G, the first move to F; then from F.
    expect(third(0.1)).toBe(E);
    // The edges of the row (0.35, 0.45): 0.32 is still a step down and 0.47 already a step up.
    expect(third(0.32)).toBe(E);
    expect(third(0.47)).toBe(G);
    expect(third(0.4)).toBe(F);
    expect(third(0.6)).toBe(G);
    expect(third(0.95)).toBe(A);
    // A skip down from F would reach D, under the window (four under G is D flat): it turns, to the skip up.
    expect(third(0.85)).toBe(A);
  });

  it('a draw at 0.4 is the same note in the figure; a third running is a step up', () => {
    const w = written('C', 'I vi7 IV V');
    const same = heightsOf(w, ideaBody(w, HYMN, cellsFor('run-up'), draws(0.1, 0.1, 0.4, 0.4)), 0);
    // E, a step down to D, the same D, then D a third time: a step up, E.
    expect(same).toEqual([E, D, D, E]);
  });

  it('a skip down that would leave the window goes the other way', () => {
    // From the root C: a step down to B under it, then a skip down (0.85) to G, five under C: outside the four under.
    const w = written('C', 'I vi7 IV V');
    const notes = ideaBody(w, HYMN, cellsFor('run-up'), draws(0.9, 0.1, 0.85));
    expect(heightsOf(w, notes, 0).slice(0, 3)).toEqual([C, -1, D]);
  });

  it('the figure over 500 seeds: a step against the direction first, steps, repeats and skips paid back, never three running, all on the scale', () => {
    for (const c of sweepCases) {
      const frames = framesOf(c.w);
      const { notes, kind } = readOf(c);
      const h = notes.map((n) => heightIn(n, frames));
      const figure = notes.flatMap((n, i) => (n.chord === 0 ? [i] : []));
      expect(stepsBetween(frames[0], h[figure[0]], h[figure[1]])).toBe(kind === 'down' ? 1 : -1);
      const lastChord = notes.at(-1)!.chord;
      let last: number | undefined;
      for (let i = 1; i < notes.length; i++) {
        // The last statement has one varied note (Task 24): its moves are that describe's.
        if (isStart(c.w, notes, i) || notes[i].chord === lastChord) {
          last = undefined;
          continue;
        }
        const move = stepsBetween(frames[notes[i].chord], h[i - 1], h[i]);
        expect(Math.abs(move)).toBeLessThanOrEqual(2);
        if (last !== undefined && Math.abs(last) === 2) expect(move).toBe(-Math.sign(last));
        last = move;
      }
      for (let i = 0; i < notes.length; i++) {
        expect(frames[notes[i].chord]).toContain(pcOf(h[i]));
        if (i >= 2) expect(h[i] === h[i - 1] && h[i] === h[i - 2]).toBe(false);
      }
    }
  });

  it('the figure again on a chord the key owns is the same notes', () => {
    // E, a step down to D, up to E, up to F; on IV in C (the key's own notes) the same, the last note dropped by the half close.
    const w = written('C', 'I IV V I');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.5, 0.5));
    expect(heightsOf(w, notes, 0)).toEqual([E, D, E, F]);
    expect(heightsOf(w, notes, 1)).toEqual([E, D, E]);
  });

  it('the figure again on a borrowed chord is the same steps on its own scale', () => {
    // On bVII in C (B flat C D E flat F G A) the nearest note to E is E flat, a tie going to the lower: E flat, D, E flat.
    const w = written('C', 'I bVII V I');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.5, 0.5));
    expect(heightsOf(w, notes, 0)).toEqual([E, D, E, F]);
    expect(heightsOf(w, notes, 1)).toEqual([Eb, D, Eb]);
  });

  it('the second phrase’s shift is read in steps on a borrowed chord’s own scale', () => {
    // I IV bVII I: the second phrase is bVII alone (B flat C D E flat F G A). The nearest note to E is E flat (a tie to
    // the lower); the shift (0.5, under 0.8) is three steps up from it: F G A.
    const w = written('C', 'I IV bVII I');
    const notes = ideaBody(w, HYMN, cellsFor('walk'), draws(0.1, 0.1, 0.5, 0.5, 0.5));
    const frames = framesOf(w);
    const near = nearestStep(frames[2], E);
    expect(near).toBe(Eb);
    const start = heightsOf(w, notes, 2)[0];
    expect(start).toBe(A);
    expect(stepsBetween(frames[2], near, start)).toBe(3);
  });
});

describe('Task 4: landingsOf, rule 8', () => {
  const homeIn = (roles: string, before: number, first = before) => {
    const w = written('C', roles);
    const frames = framesOf(w);
    const { home, air } = landingsOf(w, HYMN, before, first);
    return {
      home: heightIn(home, frames),
      air: heightIn(air, frames),
      frames,
      role: w.roles.at(-1)!,
      homeNote: home,
      airNote: air,
    };
  };

  it('in C, home on … I is C, on … IV C, on … V G, on … ii7 D (its triad holds none of C, E and G)', () => {
    expect(homeIn('V I', C).home).toBe(C);
    expect(homeIn('I IV', C).home).toBe(C);
    expect(homeIn('I V', G).home).toBe(G);
    expect(homeIn('I ii7', D).home).toBe(D);
  });

  it('in another key: home on … I in A is A, on … V in Eb Bb', () => {
    const inA = written('A', 'V I');
    expect(pcOf(heightOf(landingsOf(inA, HYMN, A, A).home, framesOf(inA)[1]))).toBe(A);
    const inEb = written('Eb', 'I V');
    expect(pcOf(heightOf(landingsOf(inEb, HYMN, 10, 10).home, framesOf(inEb)[1]))).toBe(10);
  });

  it('home takes the octave nearest the note before, the one at or under it on a tie', () => {
    expect(homeIn('V I', G, 0).home).toBe(12);
    expect(homeIn('V I', 6, 0).home).toBe(C);
    expect(homeIn('V I', D, 0).home).toBe(C);
    expect(homeIn('V I', -5, 0).home).toBe(C);
    // From -7 the C at -12 is nearer, but under the window (4 under the first note): the C at 0 is taken.
    expect(homeIn('V I', -7, 0).home).toBe(C);
    expect(homeIn('V I', -7, -8).home).toBe(-12);
  });

  it('the landing in the air is the nearer of the first colour and the fifth, never home', () => {
    // … I in C: the colour is D, the fifth G.
    expect(homeIn('V I', E, 0).air).toBe(D);
    expect(homeIn('V I', A, 0).air).toBe(G);
    // … IV in C, where home is the chord's fifth (C): the first colour (G) whatever is nearer.
    const iv = homeIn('I IV', C, 0);
    expect(iv.home).toBe(C);
    expect(pcOf(iv.air)).toBe(G);
    for (const before of [-7, -3, 0, 2, 4, 7, 9, 12]) {
      for (const roles of ['V I', 'I IV', 'I V', 'I ii7', 'I vi7', 'I iii7', 'I bVII', 'I Isus']) {
        const got = homeIn(roles, before, 0);
        expect(pcOf(got.air)).not.toBe(pcOf(got.home));
        const core = coreTones(got.role, 'C');
        expect([core[1], core[3]]).toContain(pcOf(got.air));
      }
    }
  });

  it('on a tie the landing in the air takes the lower of the first colour and the fifth', () => {
    // … bVI in C is Ab, Eb, C, G: home is its third (C), the colour G and the fifth Eb are four apart, so a note
    // before can sit midway. From F (5): Eb at 3 and G at 7, Eb the lower. From B (-1): G at -5 and Eb at 3, G the lower
    // (the window's first note is B itself, so the G at -5, four under it, is inside).
    expect(homeIn('I bVI', F, 0).air).toBe(3);
    expect(homeIn('I bVI', -1, -1).air).toBe(-5);
  });

  it('each landing is one note of 8 slots on slot 0 of the last chord, inside the window', () => {
    for (const before of [-7, -5, 0, 5, 9, 12]) {
      for (const roles of ['V I', 'I IV', 'I V', 'I ii7', 'I vi7 IV V', 'ii7 V7 I']) {
        const got = homeIn(roles, before, 0);
        for (const [note, h] of [
          [got.homeNote, got.home],
          [got.airNote, got.air],
        ] as const) {
          expect(note.chord).toBe(roles.split(' ').length - 1);
          expect(note.slot).toBe(0);
          expect(note.slots).toBe(8);
          expect(h).toBeGreaterThanOrEqual(-HYMN.window.behind);
          expect(h).toBeLessThanOrEqual(HYMN.window.ahead - HYMN.aHeadroom);
        }
      }
    }
  });

  it('where the nearest octave is outside the window, the other is taken', () => {
    // From the top of the window (12), D on … ii7 is nearest at 14, over it: the D at 2 is taken.
    expect(homeIn('I ii7', 12, 0).home).toBe(D);
  });
});

describe('Task 5: writeIdea, rule 9', () => {
  /** Draws from a list, counting what was read; then 0.5 forever. */
  const tape = (...list: number[]) => {
    const read = { count: 0 };
    const rand = () => (read.count < list.length ? list[read.count++] : (read.count++, 0.5));
    return { rand, read };
  };

  // I V in C, walk: E; moved up (0.1); a step down (D, no draw); down again (C); down (B, turned up by the window and dropped by the
  // half close, its draw taken); the variation's two draws (the last note, under 0.2). The span is read below.
  const W = written('C', 'I V');
  const GOOD = [0.1, 0.1, 0.1, 0.1, 0.2, 0.5];

  it('the idea is whole: its cell, its body before the last chord, its landings on the last chord', () => {
    for (const c of sweepCases) {
      const idea = writeIdea(c.w, HYMN, cellsFor(c.cell), alea(`idea:${c.w.roles.join(' ')}:${c.seed}`));
      expect(idea.cells).toEqual(cellsFor(c.cell));
      expect(idea.landing.home.chord).toBe(c.w.roles.length - 1);
      expect(idea.landing.air.chord).toBe(c.w.roles.length - 1);
      expect(idea.notes.every((n) => n.chord < c.w.roles.length - 1)).toBe(true);
    }
  });

  it('the first try body is the idea; the landings follow its last note', () => {
    const idea = writeIdea(W, HYMN, cellsFor('walk'), draws(...GOOD));
    const body = ideaBody(W, HYMN, cellsFor('walk'), draws(...GOOD));
    expect(idea.notes).toEqual(body);
    const frames = framesOf(W);
    expect(idea.landing).toEqual(
      landingsOf(W, HYMN, heightIn(body.at(-1)!, frames), heightIn(body[0], frames))
    );
  });

  it('the same draws give the same idea', () => {
    const w = written('F', 'I iii7 vi7 IV V');
    expect(writeIdea(w, HYMN, cellsFor('turn'), alea('same idea'))).toEqual(
      writeIdea(w, HYMN, cellsFor('turn'), alea('same idea'))
    );
  });

  // A flat try: G, moved up (0.1), a step down to F, F again, (G, dropped); the variation moves the last F up to G (the
  // figure's last move was none: the direction's way); home on V is G. Span 2.
  const FLAT = [0.5, 0.1, 0.4, 0.4, 0.2, 0.5];
  const GOOD_TRY = GOOD;

  it('a span under five semitones is drawn again from where the draws had got to', () => {
    const { rand, read } = tape(...FLAT, ...FLAT, ...FLAT, ...GOOD_TRY);
    const idea = writeIdea(W, HYMN, cellsFor('walk'), rand);
    // The idea is the good try, and counts the three tries before it (Task 25: `redraws`).
    expect(idea).toEqual({ ...writeIdea(W, HYMN, cellsFor('walk'), draws(...GOOD_TRY)), redraws: 3 });
    expect(idea.flat).toBeUndefined();
    expect(read.count).toBe(FLAT.length * 3 + GOOD_TRY.length);
  });

  it('after twenty redraws the last is kept and marked flat', () => {
    const flats = Array.from({ length: 21 }, () => FLAT).flat();
    const { rand, read } = tape(...flats, ...GOOD_TRY);
    const idea = writeIdea(W, HYMN, cellsFor('walk'), rand);
    expect(idea.flat).toBe(true);
    // Task 25: a flat redraw still marks flat, counts its twenty tries, and is never `low` (no high point asked).
    expect(idea.redraws).toBe(TUNE_REDRAWS_MAX);
    expect(idea.low).toBeUndefined();
    expect(read.count).toBe(FLAT.length * 21);
    expect(idea.notes).toEqual(ideaBody(W, HYMN, cellsFor('walk'), draws(...FLAT)));
  });

  it('the span counts the home landing: a narrow body landing far is kept', () => {
    // The flat try's body (G F G, two semitones) on I IV: home on IV is C, the C over G, so the span is seven.
    const W2 = written('C', 'I IV');
    const idea = writeIdea(W2, HYMN, cellsFor('walk'), draws(...FLAT));
    expect(idea.notes).toEqual(ideaBody(W2, HYMN, cellsFor('walk'), draws(...FLAT)));
    expect(heightIn(idea.landing.home, framesOf(W2))).toBe(12);
  });

  it('one more good try in the twenty-first place is still taken', () => {
    const flats = Array.from({ length: 20 }, () => FLAT).flat();
    expect(writeIdea(W, HYMN, cellsFor('walk'), draws(...flats, ...GOOD_TRY)).flat).toBeUndefined();
  });

  it('over 500 seeds on a four-chord progression few ideas are kept flat', () => {
    let flat = 0;
    for (let seed = 0; seed < 500; seed++) {
      const idea = writeIdea(
        written(KEYS[seed % 12], 'I vi7 IV V'),
        HYMN,
        cellsFor(CELL_NAMES[seed % 10]),
        alea(`flat:${seed}`)
      );
      if (idea.flat) flat++;
    }
    expect(flat).toBeLessThan(25);
  });

  it('a start handed in is every try first note', () => {
    const frames = framesOf(W);
    const idea = writeIdea(W, HYMN, cellsFor('walk'), alea('from'), 7);
    expect(heightIn(idea.notes[0], frames)).toBe(7);
  });
});

describe('Pitch walk Task 17: the between note struck from the writers', () => {
  it('takes no draw between the body and the landings: the body takes every draw an idea takes', () => {
    const W = written('C', 'I V');
    // I V in C, walk: E, two up, one back, one down: a leap with a long note beside it, where a draw used to be taken.
    const list = [0.1, 0.95, 0.1, 0.5, 0.7];
    let bodyReads = 0;
    const bodyRand = draws(...list);
    ideaBody(W, HYMN, cellsFor('walk'), () => (bodyReads++, bodyRand()));
    let ideaReads = 0;
    const ideaRand = draws(...list);
    const idea = writeIdea(W, HYMN, cellsFor('walk'), () => (ideaReads++, ideaRand()));
    expect(idea.flat).toBeUndefined();
    expect(ideaReads).toBe(bodyReads);
  });
});

describe('Task 6: B, and writeTune', () => {
  const W4 = written('C', 'I vi7 IV V');
  const tuneStreams = Array.from({ length: 500 }, (_, i) => `w${i}:song:slot:${i % 4}:tune:verse`);
  const tuneWritten = (i: number) => written(KEYS[i % 12], SWEEP_ROLES[i % 3]);
  const notesWithTone = (idea: Idea) =>
    [...idea.notes, idea.landing.home, idea.landing.air];
  const peakOf = (idea: Idea, frames: readonly (readonly number[])[]) =>
    Math.max(...notesWithTone(idea).map((n) => heightIn(n, frames)));
  /** The tune's window B is written in: the one window round A's first note. */
  const capOf = (tune: Tune, frames: readonly (readonly number[])[]) =>
    tuneWindow(heightIn(tune.A.notes[0], frames), HYMN, directionOf(tune.A.kind));
  /** B's first note (spec §1.5): a step over A's first note on the first chord's step scale where A rises, and over the
   *  first note of A's last first-phrase statement where A falls. */
  const bFirstOf = (w: Written, tune: Tune, frames: readonly (readonly number[])[]) => {
    const chord = tune.A.kind === 'down' ? firstPhraseOf(w) - 1 : 0;
    const base = tune.A.notes.find((n) => n.chord === chord)!;
    return stepDegrees(frames[0], heightIn(base, frames), 1);
  };

  it('one progression and stream twice give one tune; another stream another', () => {
    expect(writeTune(W4, HYMN, 'x:song:opener:tune:chorus')).toEqual(
      writeTune(W4, HYMN, 'x:song:opener:tune:chorus')
    );
    const tunes = new Set(tuneStreams.slice(0, 20).map((s) => JSON.stringify(writeTune(W4, HYMN, s))));
    expect(tunes.size).toBe(20);
  });

  it('the family and both cells are tuneCells; A is none of taken and B is not A', () => {
    const taken: TuneCellName[] = ['walk', 'push'];
    for (const stream of tuneStreams.slice(0, 100)) {
      const tune = writeTune(W4, HYMN, stream, taken);
      const cells = tuneCells(stream, TUNE_STYLES.hymn, taken);
      expect(tune.family).toBe(cells.family);
      expect(tune.A.cells).toEqual(cells.A);
      // Task 26: a swapped B is A's cells traded, so only an own-figure B has its own.
      expect(tune.B.cells).toEqual(tune.B.swap ? cells.A : cells.B);
      expect(taken).not.toContain(tune.A.cells.busy);
      if (!tune.B.swap) expect(tune.B.cells.busy).not.toBe(tune.A.cells.busy);
    }
  });

  it('A is its own stream idea, whatever B is: in the whole window where B is the swap (Task 26)', () => {
    for (const stream of tuneStreams.slice(0, 100)) {
      const tune = writeTune(W4, HYMN, stream);
      expect(tune.A).toEqual(
        writeIdea(W4, HYMN, tune.A.cells, alea(`${stream}:A`), undefined, tune.B.swap ? 'tune' : undefined)
      );
    }
  });

  it('Task 25: B starts a step over A (first note, or the last first-phrase start where A falls), in each of 500 seeds', () => {
    let falling = 0;
    tuneStreams.forEach((stream, i) => {
      const w = tuneWritten(i);
      const frames = framesOf(w);
      const tune = writeTune(w, HYMN, stream);
      // Task 26: a swapped B starts on A's first note, not over it (its own describe).
      if (tune.B.swap) return;
      if (tune.A.kind === 'down') falling++;
      expect(heightIn(tune.B.notes[0], frames)).toBe(bFirstOf(w, tune, frames));
    });
    // The falling reading is exercised, not just the rising one.
    expect(falling).toBeGreaterThan(20);
  });

  it('Task 25: B is over A, or it is low, and no note of B was moved after its body was written, in each of 500 seeds', () => {
    let redrawn = 0;
    let lowKept = 0;
    tuneStreams.forEach((stream, i) => {
      const w = tuneWritten(i);
      const frames = framesOf(w);
      const tune = writeTune(w, HYMN, stream);
      // Task 26: a swapped B is held to no high point (its own describe).
      if (tune.B.swap) return;
      const aPeak = peakOf(tune.A, frames);
      // B's notes are the idea its own stream draws from its first note, as written: nothing moved afterwards. The
      // stream's first draw is the swap's (Task 26).
      const ownStream = () => {
        const rand = alea(`${stream}:B`);
        rand();
        return rand;
      };
      const written25 = writeIdea(
        w,
        HYMN,
        tune.B.cells,
        ownStream(),
        bFirstOf(w, tune, frames),
        capOf(tune, frames),
        aPeak
      );
      expect(tune.B).toEqual(written25);
      if (peakOf(tune.B, frames) <= aPeak) {
        expect(tune.B.low).toBe(true);
        lowKept++;
      } else expect(tune.B.low).toBeUndefined();
      // The tries counted independently: one idea at a time on B's stream, no peak asked, until one is over A's. A try
      // that was itself flat redrew inside the call and put the shared stream out of step, so those seeds are not read.
      const shared = ownStream();
      let tries = 0;
      let replay = writeIdea(w, HYMN, tune.B.cells, shared, bFirstOf(w, tune, frames), capOf(tune, frames));
      while (!replay.redraws && peakOf(replay, frames) <= aPeak && tries < TUNE_REDRAWS_MAX) {
        tries++;
        replay = writeIdea(w, HYMN, tune.B.cells, shared, bFirstOf(w, tune, frames), capOf(tune, frames));
      }
      if (replay.redraws) return;
      expect(tune.B.redraws).toBe(tries > 0 ? tries : undefined);
      expect(tune.B.notes).toEqual(replay.notes);
      if (tries > 0) redrawn++;
    });
    // The redraw does the work the fix-up did: a good share of the seeds take one.
    expect(redrawn).toBeGreaterThan(20);
    // A tune whose B stays under A exists, so "no note was moved" is tested where a fix-up would have moved one.
    expect(lowKept).toBeGreaterThan(0);
  });

  it('Task 25: a B pinned under A is drawn TUNE_REDRAWS_MAX times again, kept, and marked low', () => {
    const frames = framesOf(W4);
    // A peak no note reaches: the high-point redraw can never be satisfied.
    const idea = writeIdea(W4, HYMN, cellsFor('walk'), alea('pinned'), 4, undefined, 1000);
    expect(idea.low).toBe(true);
    expect(idea.redraws).toBe(TUNE_REDRAWS_MAX);
    expect(peakOf(idea, frames)).toBeLessThan(1000);
  });

  it('Task 25: a B over A takes no redraw mark', () => {
    // A peak under any note: no redraw is needed and none is marked.
    const idea = writeIdea(W4, HYMN, cellsFor('walk'), alea('over'), 4, undefined, -1000);
    expect(idea.flat).toBeUndefined();
    expect(idea.low).toBeUndefined();
    expect(idea.redraws).toBeUndefined();
  });

  it('every note of the tune, landings included, sits in its window: HYMN.window.behind under A first note to HYMN.window.ahead over it, in each of 500 seeds', () => {
    const out: string[] = [];
    tuneStreams.forEach((stream, i) => {
      const w = tuneWritten(i);
      const frames = framesOf(w);
      const tune = writeTune(w, HYMN, stream);
      const { low, high } = capOf(tune, frames);
      for (const n of [...notesWithTone(tune.A), ...notesWithTone(tune.B)]) {
        const h = heightIn(n, frames);
        if (h < low || h > high) out.push(`${stream}: ${h} outside ${low} to ${high}`);
      }
    });
    expect(out).toEqual([]);
  });

  it('B is written by the kind’s rules, not a climb: the figure again on chord 1, the half close kept', () => {
    // From E: the kind is up (0.1), the figure's two drawn moves are each a step up (0.45): E D E F. Chord 1 plays the
    // figure again, not a climb, and keeps the half close on the first phrase's last chord.
    const frames = framesOf(W4);
    const notes = ideaBody(W4, HYMN, cellsFor('walk'), draws(0.1, 0.45, 0.45), E);
    const movesOn = (chord: number) => {
      const h = notes.filter((n) => n.chord === chord).map((n) => heightIn(n, frames));
      return h.slice(1).map((x, i) => stepsBetween(frames[chord], h[i], x));
    };
    expect(movesOn(0)).toEqual([-1, 1, 1]);
    expect(movesOn(1)).toEqual([-1, 1]);
    expect(Math.max(...notes.filter((n) => n.chord === 1).map((n) => n.slot + n.slots))).toBe(12);
  });

  it('B is written whatever the family', () => {
    const families = new Set<string>();
    for (const stream of tuneStreams.slice(0, 200)) {
      const tune = writeTune(W4, HYMN, stream);
      families.add(tune.family);
      expect(tune.B.notes.length).toBeGreaterThan(0);
    }
    expect(families.size).toBe(4);
  });
});

describe('Task 7: formFor', () => {
  const FAMILY_NAMES = Object.keys(TUNE_FORMS) as (keyof typeof TUNE_FORMS)[];

  it('two, three and four passes give the table forms', () => {
    expect(formFor('sentence', 3)).toBe('aaB');
    for (const family of FAMILY_NAMES) {
      for (const passes of [2, 3, 4] as const)
        expect(formFor(family, passes)).toBe(TUNE_FORMS[family][passes]);
    }
  });

  it('one pass sings the family last letter: B for sentence and halves, A for answer and middle', () => {
    expect(formFor('sentence', 1)).toBe('B');
    expect(formFor('halves', 1)).toBe('B');
    expect(formFor('answer', 1)).toBe('A');
    expect(formFor('middle', 1)).toBe('A');
  });

  it('five passes or more start the form for four again, the last letter a capital', () => {
    expect(formFor('sentence', 5)).toBe('aabBA');
    expect(formFor('sentence', 6)).toBe('aabBaA');
    expect(formFor('sentence', 8)).toBe('aabBaabB');
    expect(formFor('answer', 5)).toBe('aAaAA');
    expect(formFor('middle', 7)).toBe('aAbAaAB');
  });

  it('for 1 to 12 passes of each family: that many letters, ending on a capital', () => {
    for (const family of FAMILY_NAMES) {
      for (let passes = 1; passes <= 12; passes++) {
        const form = formFor(family, passes);
        expect(form).toHaveLength(passes);
        expect(form).toMatch(/^[aAbB]+$/);
        expect(form.at(-1)).toMatch(/[AB]/);
      }
    }
  });

  it('no pass sings nothing', () => {
    expect(formFor('sentence', 0)).toBe('');
  });
});

// ---- shared by the reading's tasks ----

/** A section's built chords as the walk builds them: each role voiced in its key at `colours`, led from the one
 *  before, and (with `needs`, what `tuneNeeds` gives) holding the notes its tune sounds that the front does not. */
const chordsFor = (
  w: Written,
  colours: 1 | 2,
  needs?: readonly (readonly number[])[]
): BuiltChord[] => {
  const chords: BuiltChord[] = [];
  w.roles.forEach((role, i) =>
    chords.push(
      chordOf(role, w.key, colours, chords[i - 1], undefined, undefined, needs?.[i])
    )
  );
  return chords;
};
/** A section on `w`; given `tune`, its chords hold every note the tune's two ideas sound (the reserve), as the song's
 *  walk builds them, since a step-scale tune sounds notes the chord's front does not. */
const sectionOf = (w: Written, colours: 1 | 2 = 2, tune?: Tune) => ({
  written: w,
  chords: chordsFor(w, colours, tune && tuneNeeds(tune, w, colours, ['A', 'B'])),
  colours,
});
/** A paper note: the note at `height` as a degree of the step scale `scale`. */
const toned = (
  chord: number,
  slot: number,
  slots: number,
  scale: readonly number[],
  height: number
): TuneNote => ({ chord, slot, slots, tone: toneAt(scale, height) });
/** A fixture tune whose A is `notes` and its landings, B the same. */
const fixtureTune = (notes: TuneNote[], landing: { home: TuneNote; air: TuneNote }): Tune => {
  const idea: Idea = { cells: cellsFor('walk'), kind: 'up', notes, landing };
  return { style: 'hymn', family: 'sentence', A: idea, B: idea };
};

describe('Task 8: ideaOnChords', () => {
  const W2 = written('C', 'I V');
  const [I, V] = framesOf(W2);
  const landing = { home: toned(1, 0, 8, V, G), air: toned(1, 0, 8, V, D + 12) };

  it('a core note is the first slot of its chord that holds its note, in the octave its height gives', () => {
    // I in C with the third laid first: E C G D A ...
    const first = {
      ...chordOf('I', 'C', 2),
      ...voiceChord('I', 'C', 2, undefined, [2, 0, 1, 3, 4]),
    };
    const section = { written: W2, chords: [first, chordOf('V', 'C', 2)], colours: 2 as const };
    const tune = fixtureTune([toned(0, 0, 8, I, E + 12), toned(0, 8, 8, I, G)], landing);
    const read = ideaOnChords(tune, 'A', section);
    expect(read[0]).toMatchObject({ chord: 0, slot: 0, slots: 8, noteIndex: 0, octave: 1 });
    expect(first.notes[read[1].noteIndex]).toBe('G');
    expect(read[1]).toMatchObject({ slot: 8, slots: 8, octave: 0 });
  });

  it('a note held twice by a chord takes the first slot that holds it', () => {
    // At one colour I in C is C G E D E D F C: E on slots 2 and 4.
    const section = { written: W2, chords: [chordOf('I', 'C', 1), chordOf('V', 'C', 1)], colours: 1 as const };
    const tune = fixtureTune([toned(0, 0, 16, I, E)], landing);
    expect(ideaOnChords(tune, 'A', section)[0].noteIndex).toBe(2);
  });

  it('the letter picks the idea and the landing: a capital home, a small letter in the air', () => {
    const section = sectionOf(W2);
    const air = { ...landing.air };
    const tuneA: Tune = {
      style: 'hymn',
      family: 'sentence',
      A: { cells: cellsFor('walk'), kind: 'up', notes: [toned(0, 0, 16, I, C)], landing },
      B: {
        cells: cellsFor('walk'), kind: 'up',
        notes: [toned(0, 0, 16, I, G)],
        landing: { home: landing.home, air },
      },
    };
    const letterOf = (r: ReturnType<typeof ideaOnChords>[number]) =>
      section.chords[r.chord].notes[r.noteIndex];
    expect(ideaOnChords(tuneA, 'a', section).map(letterOf)).toEqual(['C', 'D']);
    expect(ideaOnChords(tuneA, 'A', section).map(letterOf)).toEqual(['C', 'G']);
    expect(ideaOnChords(tuneA, 'B', section).map(letterOf)).toEqual(['G', 'G']);
    expect(ideaOnChords(tuneA, 'b', section).map(letterOf)).toEqual(['G', 'D']);
    expect(ideaOnChords(tuneA, 'a', section).at(-1)).toMatchObject({
      chord: 1,
      slot: 0,
      slots: 8,
      octave: 1,
    });
  });

  it('a tune read on a one-colour and a two-colour voicing of one progression gives the same core notes by letter and octave', () => {
    for (let seed = 0; seed < 200; seed++) {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `colours:${seed}`);
      const one = sectionOf(w, 1, tune);
      const two = sectionOf(w, 2, tune);
      for (const letter of ['a', 'A', 'b', 'B']) {
        const named = (s: typeof one) =>
          ideaOnChords(tune, letter, s)
            .map((r) => `${r.chord}:${r.slot}:${s.chords[r.chord].notes[r.noteIndex]}${r.octave}`);
        expect(named(one)).toEqual(named(two));
      }
    }
  });

  it('every core note sounds its own pitch on the first slot that holds it, every slot 0 to 7', () => {
    for (let seed = 0; seed < 200; seed++) {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const frames = framesOf(w);
      const tune = writeTune(w, HYMN, `pitch:${seed}`);
      const section = sectionOf(w, seed % 2 === 0 ? 1 : 2, tune);
      for (const letter of ['a', 'B']) {
        const idea = letter === 'a' ? tune.A : tune.B;
        const paper = [...idea.notes, letter === 'a' ? idea.landing.air : idea.landing.home].filter(
          (n) => n.tone
        );
        const read = ideaOnChords(tune, letter, section);
        expect(read).toHaveLength(paper.length);
        read.forEach((r, k) => {
          const h = heightIn(paper[k], frames);
          const pcs = section.chords[r.chord].notes.map(pitchClass);
          expect(r.noteIndex).toBeGreaterThanOrEqual(0);
          expect(r.noteIndex).toBeLessThanOrEqual(7);
          expect(r.noteIndex).toBe(pcs.indexOf(pcOf(h)));
          expect(r.octave).toBe(Math.floor(h / 12));
        });
      }
    }
  });

  it('a chord that lacks a core tone drops that note and nothing else', () => {
    const plain = chordOf('I', 'C', 2);
    const noThird = {
      ...plain,
      notes: plain.notes.map((n) => (n === 'E' ? 'C' : n)) as BuiltChord['notes'],
    };
    const section = { written: W2, chords: [noThird, chordOf('V', 'C', 2)], colours: 2 as const };
    const tune = fixtureTune(
      [toned(0, 0, 4, I, C), toned(0, 4, 4, I, E), toned(0, 8, 8, I, G)],
      landing
    );
    expect(ideaOnChords(tune, 'A', section).map((r) => [r.slot, r.slots])).toEqual([
      [0, 4],
      [8, 8],
      [0, 8],
    ]);
  });
});

describe('Task 9: tuneBar, in bars', () => {
  const W2 = written('C', 'I V');
  const [I, V] = framesOf(W2);
  const landing = { home: toned(1, 0, 8, V, G), air: toned(1, 0, 8, V, D + 12) };
  const walk = fixtureTune(
    [toned(0, 0, 4, I, C), toned(0, 4, 4, I, E), toned(0, 8, 4, I, G), toned(0, 12, 4, I, E)],
    landing
  );
  const steps = (events: MelodyEvent[]) => events.map((e) => [e.startStep, eventSixteenths(e)]);

  it('at a hold of 1, a note of 4 slots on slot 4 is one event on step 5, 4 sixteenths long', () => {
    const bar = tuneBar(walk, HYMN, 'A', sectionOf(W2), { chord: 0, bar: 0, hold: 1 });
    expect(bar[1]).toMatchObject({ startStep: 5, sixteenths: 4 });
    expect(steps(bar)).toEqual([
      [1, 4],
      [5, 4],
      [9, 4],
      [13, 4],
    ]);
  });

  it('each event is the read note: its slot index and octave, its own id, no rest and no mark', () => {
    const section = sectionOf(W2);
    const read = ideaOnChords(walk, 'A', section);
    const bar = tuneBar(walk, HYMN, 'A', section, { chord: 0, bar: 0, hold: 1 });
    bar.forEach((e, k) => {
      expect(e.noteIndex).toBe(read[k].noteIndex);
      expect(e.octave).toBe(read[k].octave);
      expect(e.rest).toBeUndefined();
      expect(e.mark).toBeUndefined();
    });
    expect(new Set(bar.map((e) => e.id)).size).toBe(bar.length);
  });

  it('at a hold of 2 a chord is two bars: slot 8 is step 1 of the second, and the landing fills its first bar', () => {
    const section = sectionOf(W2);
    expect(steps(tuneBar(walk, HYMN, 'A', section, { chord: 0, bar: 0, hold: 2 }))).toEqual([
      [1, 8],
      [9, 8],
    ]);
    expect(steps(tuneBar(walk, HYMN, 'A', section, { chord: 0, bar: 1, hold: 2 }))).toEqual([
      [1, 8],
      [9, 8],
    ]);
    expect(steps(tuneBar(walk, HYMN, 'A', section, { chord: 1, bar: 0, hold: 2 }))).toEqual([[1, 16]]);
    expect(tuneBar(walk, HYMN, 'A', section, { chord: 1, bar: 1, hold: 2 })).toEqual([]);
  });

  it('at a hold of 1 the landing ends on step 8 and the bar second half is empty', () => {
    expect(steps(tuneBar(walk, HYMN, 'a', sectionOf(W2), { chord: 1, bar: 0, hold: 1 }))).toEqual([
      [1, 8],
    ]);
  });

  it('at a hold of 4 a note of 8 slots is two events, one a bar, each on step 1 and 16 sixteenths long', () => {
    const section = sectionOf(W2);
    const bars = [0, 1, 2, 3].map((bar) =>
      steps(tuneBar(walk, HYMN, 'A', section, { chord: 1, bar, hold: 4 }))
    );
    expect(bars).toEqual([[[1, 16]], [[1, 16]], [], []]);
  });

  it('at a hold of 4 a note of 6 slots on slot 0 is 16 sixteenths in the first bar and 8 on step 1 of the second', () => {
    const dotted = fixtureTune(
      [toned(0, 0, 6, I, C), toned(0, 6, 2, I, D), toned(0, 8, 8, I, E)],
      landing
    );
    const section = sectionOf(W2);
    const bars = [0, 1, 2, 3].map((bar) =>
      steps(tuneBar(dotted, HYMN, 'A', section, { chord: 0, bar, hold: 4 }))
    );
    expect(bars).toEqual([
      [[1, 16]],
      [
        [1, 8],
        [9, 8],
      ],
      [[1, 16]],
      [[1, 16]],
    ]);
  });

  it('a chord or a bar past the idea holds nothing', () => {
    expect(tuneBar(walk, HYMN, 'A', sectionOf(W2), { chord: 2, bar: 0, hold: 1 })).toEqual([]);
    expect(tuneBar(walk, HYMN, 'A', sectionOf(W2), { chord: 0, bar: 1, hold: 1 })).toEqual([]);
  });

  it('at a hold of 1, 2 and 4, over 200 seeds: every event inside its bar, and a chord bars hold its notes whole', () => {
    for (let seed = 0; seed < 200; seed++) {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `bars:${seed}`);
      const section = sectionOf(w, seed % 2 === 0 ? 1 : 2, tune);
      for (const letter of ['a', 'A', 'b', 'B']) {
        const read = ideaOnChords(tune, letter, section);
        for (const hold of [1, 2, 4] as const) {
          w.roles.forEach((_, chord) => {
            let total = 0;
            for (let bar = 0; bar < hold; bar++) {
              for (const e of tuneBar(tune, HYMN, letter, section, { chord, bar, hold })) {
                expect(e.startStep).toBeGreaterThanOrEqual(1);
                expect(e.startStep + eventSixteenths(e) - 1).toBeLessThanOrEqual(16);
                expect(e.noteIndex).toBeGreaterThanOrEqual(0);
                expect(e.noteIndex).toBeLessThanOrEqual(7);
                total += eventSixteenths(e);
              }
            }
            const written = read
              .filter((r) => r.chord === chord)
              .reduce((sum, r) => sum + r.slots * hold, 0);
            expect(total).toBe(written);
          });
        }
      }
    }
  }, 30_000);
});

describe('Task 10: tuneBar, in a singer octave', () => {
  const W2 = written('C', 'I V');
  const [I, V] = framesOf(W2);
  const landing = { home: toned(1, 0, 8, V, G), air: toned(1, 0, 8, V, D + 12) };
  const walk = fixtureTune(
    [toned(0, 0, 4, I, C), toned(0, 4, 4, I, E), toned(0, 8, 4, I, G), toned(0, 12, 4, I, C + 12)],
    landing
  );
  const firstOctave = (range: readonly [number, number]) =>
    tuneBar(walk, HYMN, 'A', sectionOf(W2), { chord: 0, bar: 0, hold: 1 }, { range })[0].octave;

  it('in a range of 2 to 4, a tune whose first note would sit in octave 4 with notes above the range sits an octave lower', () => {
    // The window runs from 4 under C (octave -1 of the tune) to 15 over it (octave 1): three octaves.
    expect(firstOctave([3, 5])).toBe(4);
    expect(firstOctave([2, 4])).toBe(3);
  });

  it('each seeded register places the first note as near octave 4 as the window allows', () => {
    expect(firstOctave(OCTAVE_REGISTERS.bass)).toBe(2);
    expect(firstOctave(OCTAVE_REGISTERS.low)).toBe(3);
    expect(firstOctave(OCTAVE_REGISTERS.mid)).toBe(4);
    expect(firstOctave(OCTAVE_REGISTERS.high)).toBe(5);
    expect(firstOctave(OCTAVE_REGISTERS.treble)).toBe(6);
    // A wide range takes octave 4 itself.
    expect(firstOctave([1, 7])).toBe(4);
  });

  it('a range of one octave folds a note outside it an octave in; no slot and no step moves', () => {
    const section = sectionOf(W2);
    const at = { chord: 0, bar: 0, hold: 1 } as const;
    const placed = tuneBar(walk, HYMN, 'A', section, at, { range: [4, 4] });
    const wide = tuneBar(walk, HYMN, 'A', section, at, { range: [3, 5] });
    expect(placed.map((e) => e.octave)).toEqual([4, 4, 4, 4]);
    expect(wide.map((e) => e.octave)).toEqual([4, 4, 4, 5]);
    expect(placed.map((e) => [e.startStep, e.noteIndex, e.sixteenths])).toEqual(
      wide.map((e) => [e.startStep, e.noteIndex, e.sixteenths])
    );
  });

  /** Every event of a pass at a hold of 1, as a pitch: its slot note's pitch class and its octave. */
  const pitches = (
    tune: Tune,
    letter: string,
    section: ReturnType<typeof sectionOf>,
    range: readonly [number, number]
  ) =>
    section.written.roles.flatMap((_, chord) =>
      tuneBar(tune, HYMN, letter, section, { chord, bar: 0, hold: 1 }, { range }).map(
        (e) => pitchClass(section.chords[chord].notes[e.noteIndex]) + 12 * e.octave
      )
    );

  describe('over 200 tunes', () => {
    const cases = Array.from({ length: 200 }, (_, seed) => {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `octave:${seed}`);
      return { w, tune, section: sectionOf(w, 2, tune) };
    });
    const ranges = Object.values(OCTAVE_REGISTERS);

    it('every note of both ideas sounds inside each seeded range', () => {
      for (const { tune, section } of cases) {
        for (const range of ranges) {
          for (const letter of ['a', 'A', 'b', 'B']) {
            for (const h of pitches(tune, letter, section, range)) {
              expect(Math.floor(h / 12)).toBeGreaterThanOrEqual(range[0]);
              expect(Math.floor(h / 12)).toBeLessThanOrEqual(range[1]);
            }
          }
        }
      }
    }, 30_000);

    it('in TUNE_OCTAVES every tune is sung whole, A first note in octave 4 (a falling tune, whose window reaches fifteen semitones down, in the nearest octave that holds it), a whole number of octaves from a range that holds anything', () => {
      let raised = 0;
      for (const { w, tune, section } of cases) {
        const paper = paperOf(w, tune);
        const fits = [3, 4, 5, 6].filter(
          (octave) =>
            paper.low + (octave - paper.aFirst) >= TUNE_OCTAVES[0] &&
            paper.high + (octave - paper.aFirst) <= TUNE_OCTAVES[1]
        );
        const want = fits.reduce((best, o) => (Math.abs(o - 4) < Math.abs(best - 4) ? o : best));
        for (const letter of ['a', 'A', 'b', 'B']) {
          const sung = pitches(tune, letter, section, TUNE_OCTAVES);
          const wide = pitches(tune, letter, section, [0, 9]);
          const apart = sung.map((h, i) => h - wide[i]);
          expect(new Set(apart).size).toBe(1);
          expect(apart[0] % 12).toBe(0);
          for (const h of sung) {
            expect(Math.floor(h / 12)).toBeGreaterThanOrEqual(TUNE_OCTAVES[0]);
            expect(Math.floor(h / 12)).toBeLessThanOrEqual(TUNE_OCTAVES[1]);
          }
        }
        const octave = Math.floor(pitches(tune, 'A', section, TUNE_OCTAVES)[0] / 12);
        expect(octave).toBe(want);
        if (tune.A.kind !== 'down') expect(octave).toBe(4);
        else if (octave !== 4) raised++;
      }
      expect(raised).toBeGreaterThan(0);
    }, 30_000);

    /** A tune on paper as octaves: A first note's, the tune's one window, and every note's (both landings of each
     *  idea). */
    const paperOf = (w: Written, tune: Tune) => {
      const frames = framesOf(w);
      const aFirst = heightIn(tune.A.notes[0] ?? tune.A.landing.home, frames);
      const window = tuneWindow(aFirst, HYMN, directionOf(tune.A.kind));
      const notes = [tune.A, tune.B].flatMap((idea) =>
        [...idea.notes, idea.landing.home, idea.landing.air].map((n) =>
          Math.floor(heightIn(n, frames) / 12)
        )
      );
      return {
        aFirst: Math.floor(aFirst / 12),
        low: Math.floor(window.low / 12),
        high: Math.floor(window.high / 12),
        notes,
      };
    };
    /** Whether some octave holds every note of the tune inside `range` (no note folded). */
    const notesHeld = (w: Written, tune: Tune, range: readonly [number, number]) => {
      const { notes } = paperOf(w, tune);
      return Math.max(...notes) - Math.min(...notes) <= range[1] - range[0];
    };

    it('A first note is in the octave nearest 4 that keeps the one window inside the range', () => {
      let windowHeld = 0;
      for (const { w, tune, section } of cases) {
        const paper = paperOf(w, tune);
        for (const range of ranges) {
          const octaves = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
          const fits = octaves.filter((octave) => {
            const shift = octave - paper.aFirst;
            return paper.low + shift >= range[0] && paper.high + shift <= range[1];
          });
          if (fits.length === 0) continue;
          windowHeld++;
          const want = fits.reduce((best, o) => (Math.abs(o - 4) < Math.abs(best - 4) ? o : best));
          expect(Math.floor(pitches(tune, 'A', section, range)[0] / 12)).toBe(want);
        }
      }
      expect(windowHeld).toBeGreaterThan(cases.length * 3);
    });

    it('where no octave holds the window, the one that leaves the fewest notes outside, then A first note nearest 4', () => {
      let fallbacks = 0;
      // The seeded ranges are three octaves and hold any window of nineteen semitones; these two do not.
      const narrow = [
        [3, 4],
        [5, 6],
      ] as const;
      for (const { w, tune, section } of cases) {
        const paper = paperOf(w, tune);
        for (const range of narrow) {
          const octaves = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
          const shifted = (octave: number) => octave - paper.aFirst;
          const windowFits = octaves.some(
            (o) => paper.low + shifted(o) >= range[0] && paper.high + shifted(o) <= range[1]
          );
          if (windowFits) continue;
          fallbacks++;
          const out = (o: number) =>
            paper.notes.filter((n) => n + shifted(o) < range[0] || n + shifted(o) > range[1])
              .length;
          const want = octaves.reduce((best, o) =>
            out(o) < out(best) || (out(o) === out(best) && Math.abs(o - 4) < Math.abs(best - 4))
              ? o
              : best
          );
          // A first note itself may lie outside a range this narrow, and is then folded in.
          const folded = Math.min(range[1], Math.max(range[0], want));
          expect(Math.floor(pitches(tune, 'A', section, range)[0] / 12)).toBe(folded);
        }
      }
      expect(fallbacks).toBeGreaterThan(0);
    });

    it('B keeps its height against A: one octave shift for the whole tune', () => {
      let checked = 0;
      for (const { w, tune, section } of cases) {
        const frames = framesOf(w);
        const paperA = heightIn(tune.A.notes[0], frames);
        const paperB = heightIn(tune.B.notes[0], frames);
        for (const range of [...ranges, [0, 8] as const]) {
          if (!notesHeld(w, tune, range)) continue;
          checked++;
          const a = pitches(tune, 'A', section, range)[0];
          const b = pitches(tune, 'B', section, range)[0];
          expect(b - a).toBe(paperB - paperA);
        }
      }
      expect(checked).toBeGreaterThan(cases.length * 5);
    });

    it('two singers whose ranges sit an octave apart sing one tune a whole number of octaves apart, note for note: an octave where the window has one place in each (a rising tune, or a falling one whose window spans three octave numbers)', () => {
      let forced = 0;
      for (const { w, tune, section } of cases) {
        if (!notesHeld(w, tune, OCTAVE_REGISTERS.low)) continue;
        const paper = paperOf(w, tune);
        for (const letter of ['a', 'B']) {
          const low = pitches(tune, letter, section, OCTAVE_REGISTERS.low);
          const mid = pitches(tune, letter, section, OCTAVE_REGISTERS.mid);
          const apart = mid.map((h, i) => h - low[i]);
          expect(new Set(apart).size).toBe(1);
          expect(apart[0] % 12).toBe(0);
          // A falling window that spans two octave numbers has two places in each range, and A's first note is put
          // nearest octave 4 in both (octaveShift's rule, unchanged), which may be the same octave.
          if (tune.A.kind !== 'down' || paper.high - paper.low === 2) {
            expect(mid).toEqual(low.map((h) => h + 12));
            forced++;
          }
        }
      }
      expect(forced).toBeGreaterThan(cases.length / 2);
    });
  });
});

describe('Task 11: developed, calmer and busier', () => {
  // I IV V in C. Chord 0: C (6 slots), E (2), G (4), then the half close. Chord 1: A (4), F (2), G (2),
  // the C over (8). The landing: G on V.
  const W3 = written('C', 'I IV V');
  const [I, IV, V] = framesOf(W3);
  const fixture = fixtureTune(
    [
      toned(0, 0, 6, I, C),
      toned(0, 6, 2, I, E),
      toned(0, 8, 4, I, G),
      toned(1, 0, 4, IV, A),
      toned(1, 4, 2, IV, F),
      toned(1, 6, 2, IV, G),
      toned(1, 8, 8, IV, C + 12),
    ],
    { home: toned(2, 0, 8, V, G), air: toned(2, 0, 8, V, D + 12) }
  );
  const section = sectionOf(W3);
  const WIDE = [0, 8] as const;
  /** Each chord's events at a hold of 1, as [step, sixteenths]. */
  const shape = (position: number, floor = 1, tune: Tune = fixture) =>
    [0, 1, 2].map((chord) =>
      tuneBar(tune, HYMN, 'A', section, { chord, bar: 0, hold: 1 }, { range: WIDE, position, floor }).map(
        (e) => [e.startStep, eventSixteenths(e)]
      )
    );

  it('at position -1 the last note off a quarter is tied into the note before it', () => {
    // The G on slot 6 of chord 1 into the F; the E on slot 6 of chord 0 is the next change, not this one.
    expect(shape(-1)).toEqual([
      shape(0)[0],
      [
        [1, 4],
        [5, 4],
        [9, 8],
      ],
      [[1, 8]],
    ]);
  });

  it('position 0 is the tune as written', () => {
    expect(shape(0)).toEqual([
      [
        [1, 6],
        [7, 2],
        [9, 4],
      ],
      [
        [1, 4],
        [5, 2],
        [7, 2],
        [9, 8],
      ],
      [[1, 8]],
    ]);
  });

  it('each calm step ties one more note: the notes off a quarter, then the second and fourth quarters', () => {
    // -1: G on slot 6 of chord 1 into F. -2: E on slot 6 of chord 0 into C. -3: F on slot 4 of chord 1 into A. Left:
    // each chord first slot and middle.
    expect(shape(-2)).toEqual([
      [
        [1, 8],
        [9, 4],
      ],
      [
        [1, 4],
        [5, 4],
        [9, 8],
      ],
      [[1, 8]],
    ]);
    expect(shape(-3)).toEqual([
      [
        [1, 8],
        [9, 4],
      ],
      [
        [1, 8],
        [9, 8],
      ],
      [[1, 8]],
    ]);
  });

  it('within each kind the last note goes first', () => {
    // Two notes off a quarter in one chord: slot 6 is tied before slot 2.
    const two = fixtureTune(
      [toned(0, 0, 2, I, C), toned(0, 2, 4, I, D), toned(0, 6, 2, I, E), toned(0, 8, 4, I, G)],
      fixture.A.landing
    );
    expect(shape(-1, 1, two)[0]).toEqual([
      [1, 2],
      [3, 6],
      [9, 4],
    ]);
  });

  it('each busy step strikes one note again halfway, the longest first and the first on a tie', () => {
    // +1: the C of 8 slots. +2: the landing (8). +3: the C of 6. +4: the G of 4. +5: the A of 4. No change adds a note of
    // its own.
    expect(shape(1)[1]).toEqual([
      [1, 4],
      [5, 2],
      [7, 2],
      [9, 4],
      [13, 4],
    ]);
    expect(shape(2)[2]).toEqual([
      [1, 4],
      [5, 4],
    ]);
    expect(shape(3)[0]).toEqual([
      [1, 3],
      [4, 3],
      [7, 2],
      [9, 4],
    ]);
    expect(shape(4)[0]).toEqual([
      [1, 3],
      [4, 3],
      [7, 2],
      [9, 2],
      [11, 2],
    ]);
    expect(shape(5)[1]).toEqual([
      [1, 2],
      [3, 2],
      [5, 2],
      [7, 2],
      [9, 4],
      [13, 4],
    ]);
  });

  it('a note struck again keeps its pitch, and a leap adds no note of its own', () => {
    const notes = (position: number) =>
      tuneBar(fixture, HYMN, 'A', section, { chord: 1, bar: 0, hold: 1 }, { range: WIDE, position }).map(
        (e) => pitchClass(section.chords[1].notes[e.noteIndex]) + 12 * e.octave
      );
    const asWritten = notes(0);
    // A to F is a leap of 4 from a note of 4 slots: a leap cuts nothing. +2 strikes the C again.
    expect(notes(2)).toEqual([asWritten[0], asWritten[1], asWritten[2], asWritten[3], asWritten[3]]);
    // +5 reaches the A: struck again on its own pitch.
    expect(notes(5)).toEqual([
      asWritten[0],
      asWritten[0],
      asWritten[1],
      asWritten[2],
      asWritten[3],
      asWritten[3],
    ]);
  });

  it('tuneChanges counts both sides, and a position past either end plays the end', () => {
    expect(tuneChanges(fixture, 'A')).toEqual({ calm: 3, busy: 5 });
    expect(shape(-10)).toEqual(shape(-3));
    expect(shape(10)).toEqual(shape(5));
    expect(shape(5)).not.toEqual(shape(4));
  });

  it('a busy change that would leave a note under the floor is skipped, and the others still land', () => {
    // Floor 4 at a hold of 1: the C of 6 (3 and 3), the G of 4 and the A of 4 (2 and 2) are skipped.
    expect(shape(5, 4)).toEqual([
      [
        [1, 6],
        [7, 2],
        [9, 4],
      ],
      [
        [1, 4],
        [5, 2],
        [7, 2],
        [9, 4],
        [13, 4],
      ],
      [
        [1, 4],
        [5, 4],
      ],
    ]);
    expect(shape(2, 4)).toEqual(shape(5, 4));
    // At a hold of 2 the same floor is 2 slots: the A of 4 lands, the last of the five.
    const held2 = tuneBar(
      fixture,
      HYMN,
      'A',
      section,
      { chord: 1, bar: 0, hold: 2 },
      { range: WIDE, position: 5, floor: 4 }
    );
    expect(held2.map((e) => [e.startStep, eventSixteenths(e)])).toEqual([
      [1, 4],
      [5, 4],
      [9, 4],
      [13, 4],
    ]);
  });

  it('a skipped change does not count: the notes that fit are struck, longest first, and the rest stay', () => {
    // Floor 7 at a hold of 2: 3.5 slots. Chord 0: C (6), D (2), E (4), D (4). Chord 1: F (8) leaps to the C over (8).
    // Only a note of 8 slots halves to 4 or more: F, the C over and the landing, in that order. The C of 6 (3 and 3) and the notes of 4 are skipped, and no position past the third moves.
    const tune = fixtureTune(
      [
        toned(0, 0, 6, I, C),
        toned(0, 6, 2, I, D),
        toned(0, 8, 4, I, E),
        toned(0, 12, 4, I, D),
        toned(1, 0, 8, IV, F),
        toned(1, 8, 8, IV, C + 12),
      ],
      fixture.A.landing
    );
    const bar = (chord: number, position: number) =>
      tuneBar(
        tune,
        HYMN,
        'A',
        section,
        { chord, bar: 0, hold: 2 },
        { range: WIDE, position, floor: 7 }
      ).map((e) => [e.startStep, eventSixteenths(e)]);
    expect(bar(0, 3)).toEqual([
      [1, 12],
      [13, 4],
    ]);
    expect(bar(1, 1)).toEqual([
      [1, 8],
      [9, 8],
    ]);
    expect(bar(1, 3)).toEqual(bar(1, 1));
    expect(bar(0, 9)).toEqual(bar(0, 3));
    expect(bar(2, 3)).toEqual([
      [1, 8],
      [9, 8],
    ]);
    expect(bar(2, 2)).toEqual([[1, 16]]);
  });

  it('a leap beside a long note is no busy change of its own: two notes of 8 slots and the landing count three', () => {
    // C (8) leaps to G (8): the leap strikes nothing of its own: three.
    const leap = fixtureTune(
      [toned(0, 0, 8, I, C), toned(0, 8, 8, I, G)],
      { home: toned(1, 0, 8, IV, F), air: toned(1, 0, 8, IV, A) }
    );
    expect(tuneChanges(leap, 'A').busy).toBe(3);
  });

  it('a calm change never drops a note, whatever the floor', () => {
    expect(shape(-3, 16)).toEqual(shape(-3, 1));
  });

  describe('at every position, on 200 seeds at a hold of 1, 2 and 4', () => {
    /** A pass of a letter as events in its chords: [chord, its sixteenth from the chord start, length, pitch]. */
    const spans = (
      tune: Tune,
      letter: string,
      s: ReturnType<typeof sectionOf>,
      hold: 1 | 2 | 4,
      position: number
    ) =>
      s.written.roles.flatMap((_, chord) =>
        Array.from({ length: hold }, (_, bar) =>
          tuneBar(tune, HYMN, letter, s, { chord, bar, hold }, { range: WIDE, position }).map((e) => ({
            chord,
            start: 16 * bar + e.startStep - 1,
            end: 16 * bar + e.startStep - 1 + eventSixteenths(e),
            inBar: e.startStep >= 1 && e.startStep + eventSixteenths(e) - 1 <= 16,
            pitch: pitchClass(s.chords[chord].notes[e.noteIndex]) + 12 * e.octave,
          }))
        ).flat()
      );
    /** Which sixteenths of the pass sound, as one string: a mark a sixteenth, six chords of up to four bars. */
    const sounding = (list: ReturnType<typeof spans>) => {
      const marks = new Array<string>(6 * 64).fill('.');
      for (const n of list) for (let k = n.start; k < n.end; k++) marks[64 * n.chord + k] = 'x';
      return marks.join('');
    };

    /** What a developed note breaks, if anything (an empty string where it holds). */
    const missOf = (
      n: ReturnType<typeof spans>[number],
      asWritten: ReturnType<typeof spans>,
      position: number
    ) => {
      if (!n.inBar) return 'outside its bar';
      const home = asWritten.find(
        (x) => x.chord === n.chord && x.start <= n.start && n.end <= x.end
      );
      if (position < 0) {
        // A tie: it starts on a written start with its pitch.
        const at = asWritten.find((x) => x.chord === n.chord && x.start === n.start);
        return at?.pitch === n.pitch ? '' : 'a calm note off a written start or pitch';
      }
      if (!home) return 'a busy note inside no written note';
      if (home.start === n.start)
        return n.pitch === home.pitch ? '' : 'a written start with another pitch';
      // An added note: struck again on its written note.
      return n.pitch === home.pitch ? '' : 'an added note not struck again';
    };

    it('no written note start or pitch moves, and nothing sounds where the tune as written rests', () => {
      const misses: string[] = [];
      for (let seed = 0; seed < 200; seed++) {
        const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
        const tune = writeTune(w, HYMN, `develop:${seed}`);
        const s = sectionOf(w, seed % 2 === 0 ? 1 : 2, tune);
        const letter = ['a', 'A', 'b', 'B'][seed % 4];
        const { calm, busy } = tuneChanges(tune, letter);
        for (const hold of [1, 2, 4] as const) {
          const asWritten = spans(tune, letter, s, hold, 0);
          const heard = sounding(asWritten);
          for (let position = -calm - 1; position <= busy + 1; position++) {
            const at = `seed ${seed} hold ${hold} position ${position}`;
            const developed = spans(tune, letter, s, hold, position);
            if (sounding(developed) !== heard)
              misses.push(`${at}: sounds where the tune as written does not`);
            for (const n of developed) {
              // At a hold of 4 a bar line cuts notes into pieces: starts are compared at 1 and 2.
              const miss =
                hold === 4 ? (n.inBar ? '' : 'outside its bar') : missOf(n, asWritten, position);
              if (miss) misses.push(`${at}: ${miss}`);
            }
          }
        }
      }
      expect(misses).toEqual([]);
    }, 60_000);

    it('at the calm end each chord keeps only its first slot and its middle', () => {
      for (let seed = 0; seed < 200; seed++) {
        const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
        const tune = writeTune(w, HYMN, `calm:${seed}`);
        const s = sectionOf(w, 2, tune);
        const letter = ['a', 'A', 'b', 'B'][seed % 4];
        const starts = spans(tune, letter, s, 1, -tuneChanges(tune, letter).calm).map(
          (n) => n.start
        );
        for (const start of starts) expect([0, 8]).toContain(start);
      }
    });
  });
});

describe('Task 12: relanded', () => {
  it('on its own written progression idea A is itself', () => {
    // (B can differ: where its high note was moved after it landed, it lands again from the note it has now.)
    for (let seed = 0; seed < 100; seed++) {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `reland:${seed}`);
      expect(relanded(tune, HYMN, w).A).toEqual(tune.A);
    }
  });

  it('on a last role swapped, both ideas land again on the new last chord from their own last note, B in the tune window; nothing else moves', () => {
    const w = written('C', 'I vi7 IV V');
    const ended = written('C', 'I vi7 IV I');
    const frames = framesOf(ended);
    for (let seed = 0; seed < 100; seed++) {
      const tune = writeTune(w, HYMN, `swap:${seed}`);
      const again = relanded(tune, HYMN, ended);
      const whole = tuneWindow(heightIn(tune.A.notes[0], frames), HYMN, directionOf(tune.A.kind));
      const caps = { A: { low: whole.low, high: whole.high - HYMN.aHeadroom }, B: whole };
      expect(again.family).toBe(tune.family);
      for (const idea of ['A', 'B'] as const) {
        const { notes } = tune[idea];
        expect(again[idea].notes).toEqual(notes);
        const last = notes.at(-1)!;
        expect(again[idea].landing).toEqual(
          landingsOf(ended, HYMN, heightIn(last, frames), heightIn(notes[0], frames), caps[idea])
        );
        // I in C lands home on C.
        expect(pcOf(heightIn(again[idea].landing.home, frames))).toBe(C);
      }
    }
  });

  it('given the progression it was written on, a note on a chord swapped for a sus of fewer notes keeps its height or takes the nearest note', () => {
    const w = written('C', 'I vi7 IV V');
    const ended = written('C', 'I vi7 IV Isus');
    const was = framesOf(w);
    const now = framesOf(ended);
    // V's seventh is its degree 6; Isus has six notes, so a degree 6 reads off the end of it.
    expect(was[3]).toHaveLength(7);
    expect(now[3]).toHaveLength(6);
    const tune = writeTune(w, HYMN, 'sus:seat');
    const note: TuneNote = { chord: 3, slot: 0, slots: 8, tone: { degree: 6, octave: 4 } };
    const withNote = { ...tune, A: { ...tune.A, notes: [...tune.A.notes, note] } };
    const seated = relanded(withNote, HYMN, ended, w);
    const out = seated.A.notes.at(-1)!;
    const height = heightIn(out, now);
    expect(Number.isNaN(height)).toBe(false);
    expect(now[3]).toContain(pcOf(height));
    // Nearest to where it was (a tie to the lower).
    const was6 = heightIn(note, was);
    const near = Array.from({ length: 25 }, (_, k) => was6 - 12 + k).filter((h) =>
      now[3].includes(pcOf(h))
    );
    expect(Math.abs(height - was6)).toBe(Math.min(...near.map((h) => Math.abs(h - was6))));
    // The notes on chords it did not swap do not move.
    expect(seated.A.notes.slice(0, -1)).toEqual(tune.A.notes);
  });
});

describe('Task 66: counterOf, the counter-melody’s rhythm', () => {
  const HALF = TUNE_SLOTS_PER_CHORD / 2;
  const W2 = written('C', 'I V');
  const [I, V] = framesOf(W2);
  const landing = { home: toned(1, 0, 8, V, G), air: toned(1, 0, 8, V, D + 12) };
  /** What the counter-melody plays in one half of one chord: each note's slot and length. */
  const half = (notes: readonly TuneNote[], chord: number, h: 0 | 1) =>
    notes
      .filter((n) => n.chord === chord && Math.floor(n.slot / HALF) === h)
      .map((n) => [n.slot, n.slots]);
  const ideaOf = (notes: TuneNote[]): Idea => ({ cells: cellsFor('walk'), kind: 'up', notes, landing });

  it('where the tune holds one long note, it plays two notes of 4 slots', () => {
    const idea = ideaOf([toned(0, 0, 8, I, C)]);
    expect(half(counterOf(idea, 'home', W2), 0, 0)).toEqual([
      [0, 4],
      [4, 4],
    ]);
  });

  it('where the tune starts two notes or more, it plays one note of 8 slots', () => {
    const idea = ideaOf([
      toned(0, 0, 4, I, C),
      toned(0, 4, 4, I, E),
      toned(0, 8, 2, I, C),
      toned(0, 10, 2, I, E),
      toned(0, 12, 2, I, G),
      toned(0, 14, 2, I, E),
    ]);
    const notes = counterOf(idea, 'home', W2);
    expect(half(notes, 0, 0)).toEqual([[0, 8]]);
    expect(half(notes, 0, 1)).toEqual([[8, 8]]);
  });

  it('two notes is the least that moves: a half that starts two takes one of 8, a half that starts one takes two of 4', () => {
    const idea = ideaOf([toned(0, 0, 6, I, C), toned(0, 6, 2, I, E), toned(0, 8, 8, I, G - 12)]);
    const notes = counterOf(idea, 'home', W2);
    expect(half(notes, 0, 0)).toEqual([[0, 8]]);
    expect(half(notes, 0, 1)).toEqual([
      [8, 4],
      [12, 4],
    ]);
  });

  it('a note held through its half starts nothing in the half after: a rest, with two notes of 4', () => {
    const idea = ideaOf([toned(0, 0, 8, I, C)]);
    expect(half(counterOf(idea, 'home', W2), 0, 1)).toEqual([
      [8, 4],
      [12, 4],
    ]);
  });

  it('the landing’s half and the breath after it are filled with two notes of 4 each', () => {
    const idea = ideaOf([toned(0, 0, 8, I, C), toned(0, 8, 8, I, E)]);
    for (const which of ['home', 'air'] as const) {
      const notes = counterOf(idea, which, W2);
      expect(half(notes, 1, 0)).toEqual([
        [0, 4],
        [4, 4],
      ]);
      expect(half(notes, 1, 1)).toEqual([
        [8, 4],
        [12, 4],
      ]);
    }
  });

  it('the landing is a note the tune starts: with one more start in its half the half is one note of 8', () => {
    const short = { home: toned(1, 0, 4, V, G), air: toned(1, 0, 4, V, D + 12) };
    const idea: Idea = { cells: cellsFor('walk'), kind: 'up', notes: [toned(1, 4, 4, V, D)], landing: short };
    for (const which of ['home', 'air'] as const) {
      expect(half(counterOf(idea, which, W2), 1, 0)).toEqual([[0, 8]]);
    }
  });

  it('each note carries its chord, its slot, its length and its tone', () => {
    const idea = ideaOf([toned(0, 0, 8, I, C), toned(0, 8, 8, I, E)]);
    for (const note of counterOf(idea, 'home', W2)) {
      expect(Object.keys(note).sort()).toEqual(['chord', 'slot', 'slots', 'tone']);
    }
  });

  it('is the same on every call: it takes no stream', () => {
    const idea = ideaOf([toned(0, 0, 4, I, C), toned(0, 4, 4, I, E), toned(0, 8, 8, I, G - 12)]);
    expect(counterOf(idea, 'air', W2)).toEqual(counterOf(idea, 'air', W2));
  });

  describe('over 200 seeds, both ideas, both landings, three progressions', () => {
    it('every half of every chord is filled, on the grid, and plays by the tune’s starts', () => {
      for (const roles of SWEEP_ROLES) {
        for (let seed = 0; seed < 200; seed++) {
          const w = written(KEYS[seed % 12], roles);
          const tune = writeTune(w, HYMN, `counter:${roles}:${seed}`);
          for (const which of ['A', 'B'] as const) {
            for (const end of ['home', 'air'] as const) {
              const idea = tune[which];
              const tuneNotes = [...idea.notes, idea.landing[end]];
              const notes = counterOf(idea, end, w);
              for (let chord = 0; chord < w.roles.length; chord++) {
                for (const h of [0, 1] as const) {
                  const starts = tuneNotes.filter(
                    (n) => n.chord === chord && Math.floor(n.slot / HALF) === h
                  ).length;
                  const plays = half(notes, chord, h);
                  const base = h * HALF;
                  expect(plays).toEqual(
                    starts <= 1
                      ? [
                          [base, HALF / 2],
                          [base + HALF / 2, HALF / 2],
                        ]
                      : [[base, HALF]]
                  );
                }
              }
              // nothing outside the chords, in order
              expect(notes.every((n) => n.chord >= 0 && n.chord < w.roles.length)).toBe(true);
              expect([...notes].sort((a, b) => a.chord - b.chord || a.slot - b.slot)).toEqual(
                notes
              );
            }
          }
        }
      }
    });
  });
});

describe('Task 67: counterOf, the counter-melody’s notes', () => {
  const W = written('C', 'I I');
  const [I] = framesOf(W);
  /** The chord's core tones: the ladder the counter-melody steps on. */
  const [ICore] = coresOf(W);
  /** A fixture idea on two chords of the same role: the tune holds `x1` the first half of chord 0 and `x2` the second,
   *  then lands on `y` (both landings) on chord 1. Its counter-melody is eight notes: four on chord 0, four on
   *  chord 1 (the landing's half, then the breath). */
  const counterOver = (x1: number, x2: number, y: number) => {
    const landing = { home: toned(1, 0, 8, I, y), air: toned(1, 0, 8, I, y) };
    const idea: Idea = {
      cells: cellsFor('walk'), kind: 'up',
      notes: [toned(0, 0, 8, I, x1), toned(0, 8, 8, I, x2)],
      landing,
    };
    return counterOf(idea, 'home', W).map((note) => heightOf(note, I));
  };
  /** Every core tone of `I` laid in octaves, low to high. */
  const ladder = [-24, -12, 0, 12, 24, 36].flatMap((o) => ICore.map((pc) => pc + o)).sort((a, b) => a - b);
  /** The nearest core tone a third or more under `tune`: the top of the ladder at or under tune - 3. */
  const under = (tune: number) => Math.max(...ladder.filter((h) => h <= tune - 3));

  it('where the tune steps up, the next note is a rung down', () => {
    const h = counterOver(C + 12, G + 12, G + 12);
    // notes 0 and 1 sound against the first half's C; note 2 is the first against the G over it
    expect(h[2]).toBe(stepDegrees(ICore, h[1], -1));
    expect(h[2]).toBeLessThan(h[1]);
  });

  it('where the tune steps down, the next note is a rung up', () => {
    const h = counterOver(C + 12, G + 12, E + 12);
    expect(h[4]).toBe(stepDegrees(ICore, h[3], 1));
    expect(h[4]).toBeGreaterThan(h[3]);
  });

  it('where the tune stays, the same rung', () => {
    const h = counterOver(C + 12, G + 12, G + 12);
    expect(h[1]).toBe(h[0]);
    expect(h[3]).toBe(h[2]);
    expect(h[5]).toBe(h[4]);
  });

  it('the first note is the nearest core tone a third or more under the tune’s note, and a third exactly will do', () => {
    expect(counterOver(G + 12, G + 12, G + 12)[0]).toBe(E + 12);
    expect(counterOver(E + 12, E + 12, E + 12)[0]).toBe(under(E + 12));
    expect(counterOver(E + 12, E + 12, E + 12)[0]).toBe(C + 12);
  });

  it('a move that would close on the tune takes the nearest core tone a third or more under instead', () => {
    const h = counterOver(C + 12, C + 12, E);
    // the tune stepped down, so the move is a rung up: it would land within a third of the E
    expect(stepDegrees(ICore, h[3], 1)).toBeGreaterThan(E - 3);
    expect(h[4]).toBe(under(E));
  });

  it('a move that would go over the tune takes the nearest core tone a third or more under instead', () => {
    const h = counterOver(C + 12, C + 12, C);
    expect(stepDegrees(ICore, h[3], 1)).toBeGreaterThan(C);
    expect(h[4]).toBe(under(C));
    expect(h[4]).toBeLessThan(C);
  });

  it('a note holds under the lowest note the tune sounds in its span, not only the one sounding as it starts', () => {
    // The tune starts on G and steps down to C in the first half chord: the counter-melody holds one note of 8 slots
    // there, and it is a third or more under the C, the lowest, not only under the G it started against.
    const landing = { home: toned(1, 0, 8, I, C + 12), air: toned(1, 0, 8, I, C + 12) };
    const idea: Idea = {
      cells: cellsFor('walk'), kind: 'up',
      notes: [toned(0, 0, 4, I, G + 12), toned(0, 4, 4, I, C + 12)],
      landing,
    };
    const first = counterOf(idea, 'home', W)[0];
    expect(first.slots).toBe(8);
    expect(heightOf(first, I)).toBe(under(C + 12));
    expect(heightOf(first, I)).toBeLessThan(under(G + 12));
  });

  it('a note’s span is the half it plays: a note the tune starts in the next half does not bound it', () => {
    const landing = { home: toned(1, 0, 8, I, C + 12), air: toned(1, 0, 8, I, C + 12) };
    const idea: Idea = {
      cells: cellsFor('walk'), kind: 'up',
      notes: [toned(0, 0, 8, I, G + 12), toned(0, 8, 8, I, C + 12)],
      landing,
    };
    const notes = counterOf(idea, 'home', W);
    // the first half starts one note, the G: two notes of 4 slots, both under the G
    expect(notes.slice(0, 2).map((n) => heightOf(n, I))).toEqual([under(G + 12), under(G + 12)]);
  });

  it('in a rest it reads the tune’s last note', () => {
    const landing = { home: toned(1, 0, 8, I, C + 12), air: toned(1, 0, 8, I, C + 12) };
    const idea: Idea = { cells: cellsFor('walk'), kind: 'up', notes: [toned(0, 0, 4, I, G + 12)], landing };
    const notes = counterOf(idea, 'home', W);
    // chord 0's second half: the tune starts nothing, and the last note it played (not the landing's) is read
    for (const note of notes.filter((n) => n.chord === 0)) {
      expect(heightOf(note, I)).toBe(E + 12);
    }
  });

  it('in the breath its two notes walk down a rung at a time from the note before', () => {
    const h = counterOver(C + 12, C + 12, G + 12);
    expect(h[6]).toBe(stepDegrees(ICore, h[5], -1));
    expect(h[7]).toBe(stepDegrees(ICore, h[6], -1));
    expect(h[6]).toBeLessThan(h[5]);
    expect(h[7]).toBeLessThan(h[6]);
  });

  it('the breath’s notes are the landing’s half’s successors: chord 1 slots 8 and 12', () => {
    const idea: Idea = {
      cells: cellsFor('walk'), kind: 'up',
      notes: [toned(0, 0, 8, I, C + 12), toned(0, 8, 8, I, C + 12)],
      landing: { home: toned(1, 0, 8, I, G + 12), air: toned(1, 0, 8, I, G + 12) },
    };
    const notes = counterOf(idea, 'home', W);
    expect(notes.slice(6).map((n) => [n.chord, n.slot])).toEqual([
      [1, 8],
      [1, 12],
    ]);
  });

  describe('over 200 seeds, both ideas, both landings, three progressions', () => {
    it('every note is a core tone of its chord, a third or more under every note the tune sounds in its span, never over it', () => {
      for (const roles of SWEEP_ROLES) {
        for (let seed = 0; seed < 200; seed++) {
          const w = written(KEYS[seed % 12], roles);
          const cores = coresOf(w);
          const frames = framesOf(w);
          const tune = writeTune(w, HYMN, `counter-notes:${roles}:${seed}`);
          for (const which of ['A', 'B'] as const) {
            for (const end of ['home', 'air'] as const) {
              const idea = tune[which];
              const sounding = [...idea.notes, idea.landing[end]]
                .sort((a, b) => a.chord - b.chord || a.slot - b.slot);
              for (const note of counterOf(idea, end, w)) {
                expect(note.tone).toBeDefined();
                const core = cores[note.chord];
                const height = heightOf(note, frames[note.chord]);
                expect(core).toContain(((height % 12) + 12) % 12);
                const sounds = sounding.filter(
                  (n) => n.chord < note.chord || (n.chord === note.chord && n.slot <= note.slot)
                );
                const tuneNote = sounds.at(-1) ?? sounding[0];
                // the note sounding as it starts, and every note the tune starts before this one ends
                const starts = sounding.filter(
                  (n) => n.chord === note.chord && n.slot > note.slot && n.slot < note.slot + note.slots
                );
                for (const t of [tuneNote, ...starts]) {
                  expect(height).toBeLessThanOrEqual(heightOf(t, frames[t.chord]) - 3);
                }
              }
            }
          }
        }
      }
    });
  });
});

describe('Review of Tasks 66 to 71: counterOf’s floor, a note under it jumps up an octave', () => {
  const W = written('C', 'I I');
  const [I] = framesOf(W);
  /** The floor, in the frame of paper heights: octave 3 of a frame whose octaves count from 0. */
  const FLOOR = 36;
  /** A tune of two chords of the same role: `x1` the first half of chord 0, `x2` the second, then `y` on chord 1. */
  const ideaOver = (x1: number, x2: number, y: number): Idea => ({
    cells: cellsFor('walk'), kind: 'up',
    notes: [toned(0, 0, 8, I, x1), toned(0, 8, 8, I, x2)],
    landing: { home: toned(1, 0, 8, I, y), air: toned(1, 0, 8, I, y) },
  });
  /** The tune climbs from C in octave 3 to the G of octave 4 over it: the counter-melody's first notes sit under the
   *  floor beside the C, and the note against the G steps a rung down from them, still under the floor. */
  const climbing = ideaOver(C + 36, G + 48, G + 48);
  const as = (floor?: number) => counterOf(climbing, 'home', W, framesOf(W), floor);
  const place = (n: TuneNote) => [n.chord, n.slot];

  it('with no floor it is the line as written', () => {
    expect(as(undefined)).toEqual(counterOf(climbing, 'home', W));
  });

  it('no note is under the floor', () => {
    expect(as(FLOOR).length).toBeGreaterThan(0);
    for (const note of as(FLOOR)) expect(heightOf(note, I)).toBeGreaterThanOrEqual(FLOOR);
  });

  it('a note under the floor that can jump up an octave and stay a third under the tune does, to the same core tone', () => {
    const written_ = as(undefined);
    const second = written_.findIndex((n) => n.chord === 0 && n.slot === 8);
    expect(heightOf(written_[second], I)).toBeLessThan(FLOOR);
    const floored = as(FLOOR).find((n) => n.chord === 0 && n.slot === 8)!;
    expect(heightOf(floored, I)).toBe(heightOf(written_[second], I) + 12);
    expect(floored.tone!.degree).toBe(written_[second].tone!.degree);
    expect(floored.tone!.octave).toBe(written_[second].tone!.octave + 1);
  });

  it('a note it would put within a third of the tune, or over it, is left out: a rest, and the rest are as they were', () => {
    const places = as(FLOOR).map(place);
    // against the C the notes are a third or more under the C, a jump up an octave puts them over it
    expect(places).not.toContainEqual([0, 0]);
    expect(places).not.toContainEqual([0, 4]);
    expect(places).toContainEqual([0, 8]);
    expect(as(FLOOR).length).toBeLessThan(as(undefined).length);
  });

  it('the line is the one the rules write: each note that sounds is its written note, the fewest whole octaves up', () => {
    const line = as(undefined);
    for (const floor of [FLOOR, 40, 48]) {
      for (const note of as(floor)) {
        const was = line.find((n) => n.chord === note.chord && n.slot === note.slot)!;
        const up = heightOf(note, I) - heightOf(was, I);
        expect(note.tone!.degree).toBe(was.tone!.degree);
        expect(up % 12).toBe(0);
        // at or over the floor; one that moved moved the fewest octaves: one fewer would be under it
        expect(heightOf(note, I)).toBeGreaterThanOrEqual(floor);
        if (up > 0) expect(heightOf(note, I) - 12).toBeLessThan(floor);
      }
    }
  });

  it('a floor two octaves over a note takes it up two octaves: the nearest height at or over the floor', () => {
    const was = as(undefined).find((n) => n.chord === 0 && n.slot === 8)!;
    const high = as(48).find((n) => n.chord === 0 && n.slot === 8)!;
    expect(heightOf(was, I)).toBe(28);
    expect(heightOf(high, I)).toBe(52);
  });

  it('a jump never puts a note over the lowest note the tune sounds in its span, less a third', () => {
    for (const note of as(FLOOR)) {
      const tuneLow = note.chord === 0 ? (note.slot < 8 ? C + 36 : G + 48) : G + 48;
      expect(heightOf(note, I)).toBeLessThanOrEqual(tuneLow - 3);
    }
  });

  it('a rung of the breath’s walk down that falls under the floor jumps up too', () => {
    const breath = as(FLOOR).filter((n) => n.chord === 1 && n.slot >= 8);
    expect(breath.length).toBe(2);
    for (const note of breath) expect(heightOf(note, I)).toBeGreaterThanOrEqual(FLOOR);
  });
});

describe('Task 68: counterBar, the counter-melody in bars', () => {
  const W2 = written('C', 'I V');
  const [I, V] = framesOf(W2);
  const section = sectionOf(W2);
  /** A tune whose first half chord moves (two starts: the counter-melody holds one note of 8), whose second holds
   *  (one start: two notes of 4), then lands on the V (the landing's half, then the breath: two notes of 4 each). */
  const moving = fixtureTune([toned(0, 0, 4, I, E + 12), toned(0, 4, 4, I, G + 12), toned(0, 8, 8, I, G + 12)], {
    home: toned(1, 0, 8, V, G + 12),
    air: toned(1, 0, 8, V, D + 24),
  });
  const RANGE = TUNE_OCTAVES;
  const steps = (events: MelodyEvent[]) => events.map((e) => [e.startStep, eventSixteenths(e)]);
  /** Every event of a pass at `hold`, bar by bar. */
  const passOf = (tune: Tune, letter: string, sec: typeof section, hold: 1 | 2 | 4, range: readonly [number, number] = RANGE, ceiling = range[1]) =>
    sec.written.roles.flatMap((_, chord) =>
      Array.from({ length: hold }, (__, bar) => counterBar(tune, HYMN, letter, sec, { chord, bar, hold }, range, ceiling))
    );

  it('at a hold of 1 the first chord is a note of 8 slots (16 steps, then the second half: two of 4 slots, 8 steps each)', () => {
    // 8 slots at a hold of 1 are 8 sixteenths: one note on step 1, then the second half's two notes of 4 slots
    expect(steps(counterBar(moving, HYMN, 'A', section, { chord: 0, bar: 0, hold: 1 }, RANGE))).toEqual([
      [1, 8],
      [9, 4],
      [13, 4],
    ]);
  });

  it('each event is a note index 0 to 7 with its own id, no rest and no mark', () => {
    const bar = counterBar(moving, HYMN, 'A', section, { chord: 0, bar: 0, hold: 1 }, RANGE);
    for (const e of bar) {
      expect(e.noteIndex).toBeGreaterThanOrEqual(0);
      expect(e.noteIndex).toBeLessThanOrEqual(7);
      expect(e.rest).toBeUndefined();
      expect(e.mark).toBeUndefined();
    }
    expect(new Set(bar.map((e) => e.id)).size).toBe(bar.length);
  });

  it('at a hold of 4 a note of 8 slots is cut at the bar line and struck again: two events on step 1, 16 steps each', () => {
    const bars = [0, 1, 2, 3].map((bar) => counterBar(moving, HYMN, 'A', section, { chord: 0, bar, hold: 4 }, RANGE));
    expect(bars.map(steps)).toEqual([[[1, 16]], [[1, 16]], [[1, 16]], [[1, 16]]]);
    expect(bars[1][0]).toMatchObject({ noteIndex: bars[0][0].noteIndex, octave: bars[0][0].octave });
    expect(bars[0][0].id).not.toBe(bars[1][0].id);
  });

  it('at a hold of 2 a chord is two bars: the first half is one note of 16 steps in the first bar', () => {
    expect(steps(counterBar(moving, HYMN, 'A', section, { chord: 0, bar: 0, hold: 2 }, RANGE))).toEqual([
      [1, 16],
    ]);
    expect(steps(counterBar(moving, HYMN, 'A', section, { chord: 0, bar: 1, hold: 2 }, RANGE))).toEqual([
      [1, 8],
      [9, 8],
    ]);
  });

  it('is the counter-melody counterOf writes, undeveloped, read on the section: each note is the slot that holds its tone', () => {
    const paper = counterOf(moving.A, 'home', W2);
    // a range with no floor to speak of: the whole line is read, none of it left out
    const events = passOf(moving, 'A', section, 1, [0, 9]).flat();
    expect(events).toHaveLength(paper.length);
    events.forEach((e, k) => {
      const frame = [I, V][paper[k].chord];
      const note = section.chords[paper[k].chord].notes[e.noteIndex];
      expect(pitchClass(note)).toBe(frame[paper[k].tone!.degree]);
    });
  });

  it('a small letter reads the landing in the air and a capital the one at home', () => {
    const pitchesOf = (letter: string) =>
      passOf(moving, letter, section, 1)
        .flat()
        .map((e) => e.noteIndex + 8 * e.octave);
    const home = counterOf(moving.A, 'home', W2).map((n) => heightOf(n, [I, V][n.chord]));
    const air = counterOf(moving.A, 'air', W2).map((n) => heightOf(n, [I, V][n.chord]));
    expect(home).not.toEqual(air);
    expect(pitchesOf('A')).not.toEqual(pitchesOf('a'));
  });

  it('takes no draw: the same bar every time', () => {
    const at = { chord: 1, bar: 0, hold: 1 } as const;
    expect(counterBar(moving, HYMN, 'A', section, at, RANGE)).toEqual(counterBar(moving, HYMN, 'A', section, at, RANGE));
  });

  describe('its octave', () => {
    const sound = (tune: Tune, letter: string, sec: typeof section, range: readonly [number, number], ceiling = range[1]) =>
      passOf(tune, letter, sec, 1, range, ceiling).flat();

    it('is the tune’s octave as its singer sings it where the main singer’s ceiling holds it, whatever its own range would choose', () => {
      // The tune's range [4, 6] holds its window (4 under the first note to 15 over: octaves 1 and 2 on paper) on one
      // shift, the one that puts its first note (octave 1 on paper) in octave 4. The counter-melody takes that shift,
      // not the one a wide range of its own would choose.
      const tuneFirst = tuneBar(moving, HYMN, 'A', section, { chord: 0, bar: 0, hold: 1 }, { range: [4, 6] })[0].octave;
      expect(tuneFirst).toBe(4);
      const paper = counterOf(moving.A, 'home', W2);
      const events = sound(moving, 'A', section, [4, 6], 9);
      // a note that would sit under the range's floor (octave 4) jumps up an octave, out of the bass
      const placed = paper.map((n) => Math.floor(heightOf(n, [I, V][n.chord]) / 12) + (tuneFirst - 1));
      expect(placed.some((o) => o < 4)).toBe(true);
      expect(events.length).toBeGreaterThan(placed.filter((o) => o >= 4).length);
      expect(events.length).toBeLessThanOrEqual(paper.length);
      for (const e of events) expect(e.octave).toBeGreaterThanOrEqual(4);
    });

    it('a main singer whose range sits lower sings it an octave under', () => {
      // a range whose floor holds the whole line, so the ceiling alone moves it
      const same = sound(moving, 'A', section, [0, 6]);
      const highest = Math.max(...same.map((e) => e.octave));
      // a ceiling one under the highest note: the whole pass sits one octave lower, no more
      const lower = sound(moving, 'A', section, [0, 6], highest - 1);
      expect(lower.map((e) => e.octave)).toEqual(same.map((e) => e.octave - 1));
      // two under: two octaves lower
      expect(sound(moving, 'A', section, [0, 6], highest - 2).map((e) => e.octave)).toEqual(same.map((e) => e.octave - 2));
      // a ceiling that holds it as it is moves nothing
      expect(sound(moving, 'A', section, [0, 6], highest).map((e) => e.octave)).toEqual(same.map((e) => e.octave));
      expect(lower.map((e) => [e.startStep, e.noteIndex, e.sixteenths])).toEqual(
        same.map((e) => [e.startStep, e.noteIndex, e.sixteenths])
      );
    });
  });

  describe('over 200 seeds, both ideas, both landings', () => {
    const cases = Array.from({ length: 200 }, (_, seed) => {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `counter-bars:${seed}`);
      return { w, tune, sec: sectionOf(w, seed % 2 === 0 ? 1 : 2, tune) };
    });

    it('at a hold of 1, 2 and 4 every event is inside its bar with an index of 0 to 7, and a chord holds its notes whole', () => {
      for (const { w, tune, sec } of cases) {
        for (const letter of ['a', 'A', 'b', 'B']) {
          const idea = letter.toLowerCase() === 'b' ? tune.B : tune.A;
          const paper = counterOf(idea, letter === letter.toUpperCase() ? 'home' : 'air', w);
          for (const hold of [1, 2, 4] as const) {
            w.roles.forEach((_, chord) => {
              let total = 0;
              for (let bar = 0; bar < hold; bar++) {
                for (const e of counterBar(tune, HYMN, letter, sec, { chord, bar, hold }, [0, 9])) {
                  expect(e.startStep).toBeGreaterThanOrEqual(1);
                  expect(e.startStep + eventSixteenths(e) - 1).toBeLessThanOrEqual(16);
                  expect(e.noteIndex).toBeGreaterThanOrEqual(0);
                  expect(e.noteIndex).toBeLessThanOrEqual(7);
                  expect(e.octave).toBeLessThanOrEqual(9);
                  total += eventSixteenths(e);
                }
              }
              // every half of every chord is filled: the chord's 8 slots, as many sixteenths as the hold
              expect(total).toBe(paper.filter((n) => n.chord === chord).reduce((sum, n) => sum + n.slots * hold, 0));
            });
          }
        }
      }
    }, 60_000);

    it('no counter-melody note sounds level with or over the tune at any sixteenth the two sound together', () => {
      /** A pass at a hold of 1 as a pitch per sixteenth of the pass. */
      const line = (events: MelodyEvent[][], sec: typeof section) => {
        const out: (number | undefined)[] = [];
        events.forEach((bar, chord) =>
          bar.forEach((e) => {
            for (let k = 0; k < eventSixteenths(e); k++)
              out[16 * chord + e.startStep - 1 + k] = pitchClass(sec.chords[chord].notes[e.noteIndex]) + 12 * e.octave;
          })
        );
        return out;
      };
      let checked = 0;
      for (const { w, tune, sec } of cases) {
        for (const letter of ['a', 'A', 'b', 'B']) {
          const tuned = line(
            w.roles.map((_, chord) => tuneBar(tune, HYMN, letter, sec, { chord, bar: 0, hold: 1 }, { range: RANGE })),
            sec
          );
          const counter = line(passOf(tune, letter, sec, 1), sec);
          counter.forEach((pitch, at) => {
            if (pitch === undefined || tuned[at] === undefined) return;
            expect(pitch, `seed ${w.key} ${w.roles.join(' ')} ${letter} at ${at}`).toBeLessThan(tuned[at]!);
            checked++;
          });
        }
      }
      expect(checked).toBeGreaterThan(20_000);
    }, 60_000);

    it('stays out of the bass: no note under the range’s floor, a note jumps up an octave and is left out only where it cannot', () => {
      let paperNotes = 0;
      let sung = 0;
      for (const { w, tune, sec } of cases) {
        for (const letter of ['a', 'A', 'b', 'B']) {
          paperNotes += counterOf(letter.toLowerCase() === 'b' ? tune.B : tune.A, letter === letter.toUpperCase() ? 'home' : 'air', w).length;
          for (const e of passOf(tune, letter, sec, 1).flat()) {
            expect(e.octave).toBeGreaterThanOrEqual(RANGE[0]);
            sung++;
          }
        }
      }
      // a few notes cannot jump up and stay under the tune and are left out; nearly all are sung (over 99 %)
      expect(paperNotes - sung).toBeGreaterThan(0);
      expect(sung).toBeGreaterThan(paperNotes * 0.99);
    }, 60_000);
  });
});

// ---- Pitch walk Task 4: tuneNeeds, what a chord needs (docs/specs/THE_PITCH_WALK.md §1.6) ----
describe('Pitch walk Task 4: tuneNeeds', () => {
  const B = 11;
  // The fixtures' notes are degrees of the step scale, whose first four recipe tones are the chord's core tones: I in
  // C is C D E F G A B, Isus in C is C D F G A B-flat (no E). The names are the chord's, whose core tones the notes are.
  const ICore = stepScale('I', 'C');
  const IsusCore = stepScale('Isus', 'C');
  const IIVI = written('C', 'I IV V I');
  const landingOn = (chord: number, core: readonly number[]) => ({
    home: toned(chord, 0, 4, core, 0),
    air: toned(chord, 0, 4, core, 7),
  });
  const ideaOf = (notes: TuneNote[], landing: Idea['landing']): Idea => ({
    cells: cellsFor('walk'), kind: 'up',
    notes,
    landing,
  });
  /** The front tones of `role` in `key` at `colours`: the recipe's first five at two, first four at one. */
  const frontAt = (role: string, key: KeyName, colours: 1 | 2): number[] => {
    const quality = roleOf(role)?.quality;
    if (!quality) throw new Error(`frontAt: no role ${role}`);
    return chordTones(quality, coreTones(role, key)[0])
      .slice(0, colours === 2 ? 5 : 4)
      .map((tone) => tone.pc);
  };

  it('the proof: A sounds D and F on the I; D is a front tone and F is not, so the I needs F and nothing else', () => {
    const A = ideaOf(
      [
        toned(0, 0, 4, ICore, D),
        toned(0, 4, 4, ICore, E),
        toned(0, 8, 2, ICore, F),
        toned(0, 10, 2, ICore, G),
      ],
      landingOn(3, ICore)
    );
    const needs = tuneNeeds({ style: 'hymn', family: 'sentence', A, B: A }, IIVI, 2, ['A']);
    expect(needs[0]).toEqual([F]);
    expect(needs[1]).toEqual([]);
    expect(needs[2]).toEqual([]);
    expect(needs[3]).toEqual([]);
  });

  it('a chord’s list is in order up from its root, not in slot order, each class once', () => {
    // D an octave up, B, G, F, then E: the B is sounded before the F, and the F comes first in the list.
    const A = ideaOf(
      [
        toned(0, 0, 4, ICore, 14),
        toned(0, 4, 2, ICore, B),
        toned(0, 6, 4, ICore, G),
        toned(0, 10, 2, ICore, F),
        toned(0, 12, 4, ICore, E),
      ],
      landingOn(3, ICore)
    );
    const needs = tuneNeeds({ style: 'hymn', family: 'sentence', A, B: A }, IIVI, 1, ['A']);
    expect(needs[0]).toEqual([F, B]);
  });

  it('letters: A reads A alone, B reads B alone, and both is their union with no class twice', () => {
    const ideaA = ideaOf(
      [toned(0, 0, 4, ICore, E), toned(0, 4, 2, ICore, F), toned(0, 6, 4, ICore, G)],
      landingOn(3, ICore)
    );
    const ideaB = ideaOf(
      [toned(0, 0, 4, ICore, 14), toned(0, 4, 2, ICore, B), toned(0, 6, 4, ICore, G)],
      landingOn(3, ICore)
    );
    const tune: Tune = { style: 'hymn', family: 'sentence', A: ideaA, B: ideaB };
    expect(tuneNeeds(tune, IIVI, 1, ['A'])[0]).toEqual([F]);
    expect(tuneNeeds(tune, IIVI, 1, ['B'])[0]).toEqual([B]);
    expect(tuneNeeds(tune, IIVI, 1, ['A', 'B'])[0]).toEqual([F, B]);
    const same: Tune = { style: 'hymn', family: 'sentence', A: ideaA, B: ideaA };
    expect(tuneNeeds(same, IIVI, 1, ['A', 'B'])[0]).toEqual([F]);
  });

  it('at one colour the second colour counts where the tune sounds it; at two colours it is a front tone and does not', () => {
    // E, then A (the sixth, the second colour of I), then D an octave up
    const A = ideaOf(
      [toned(0, 0, 4, ICore, E), toned(0, 4, 2, ICore, 9), toned(0, 6, 4, ICore, 14)],
      landingOn(3, ICore)
    );
    const tune: Tune = { style: 'hymn', family: 'sentence', A, B: A };
    expect(tuneNeeds(tune, IIVI, 1, ['A'])[0]).toEqual([9]);
    expect(tuneNeeds(tune, IIVI, 2, ['A'])[0]).toEqual([]);
  });

  it('on Isus in C the fourth and the ninth are front tones at two colours, so a tune sounding them needs nothing', () => {
    const A = ideaOf(
      [toned(0, 0, 4, IsusCore, D), toned(0, 6, 4, IsusCore, F)],
      landingOn(1, ICore)
    );
    const needs = tuneNeeds({ style: 'hymn', family: 'sentence', A, B: A }, written('C', 'Isus I'), 2, ['A']);
    expect(needs[0]).toEqual([]);
    expect(needs[1]).toEqual([]);
  });

  it('over 200 tunes on three progressions at both colours: every list has at most three classes, each a step-scale note and not a front tone, up from the root', () => {
    for (const roles of SWEEP_ROLES) {
      for (let seed = 0; seed < SWEEP_SEEDS; seed++) {
        const key = KEYS[seed % 12];
        const w = written(key, roles);
        const tune = writeTune(w, HYMN, `needs:${roles}:${seed}`);
        for (const colours of [1, 2] as const) {
          tuneNeeds(tune, w, colours, ['A', 'B']).forEach((list, c) => {
            const role = w.roles[c];
            const root = coreTones(role, key)[0];
            const scale = stepScale(role, key);
            const front = frontAt(role, key, colours);
            expect(list.length).toBeLessThanOrEqual(3);
            for (const pc of list) {
              expect(scale).toContain(pc);
              expect(front).not.toContain(pc);
            }
            const above = list.map((pc) => (pc - root + 12) % 12);
            expect(above).toEqual([...above].sort((a, b) => a - b));
            expect(new Set(list).size).toBe(list.length);
          });
        }
      }
    }
  }, 60_000);
});

describe('Pitch walk Task 16: a paper note is a degree of its chord’s step scale', () => {
  const VERSE = written('C', 'I vi7 IV V');

  it('a written note has a degree and an octave, and no place', () => {
    const tone = writeIdea(VERSE, HYMN, cellsFor('walk'), alea('seed')).notes[0].tone!;
    expect(tone).toHaveProperty('degree');
    expect(tone).toHaveProperty('octave');
    expect(tone).not.toHaveProperty('place');
  });

  it('heightOf reads a degree on the step scale: on I in C and on bVII in C (a borrowed scale), both octaves', () => {
    const I = stepScale('I', 'C');
    const bVII = stepScale('bVII', 'C');
    expect(heightOf({ chord: 0, slot: 0, slots: 4, tone: { degree: 2, octave: 0 } }, I)).toBe(E);
    expect(heightOf({ chord: 0, slot: 0, slots: 4, tone: { degree: 2, octave: 1 } }, I)).toBe(E + 12);
    expect(heightOf({ chord: 0, slot: 0, slots: 4, tone: { degree: 4, octave: 0 } }, I)).toBe(G);
    // bVII in C is B-flat C D E-flat F G A: its step scale is the chord's own, root up.
    expect(heightOf({ chord: 0, slot: 0, slots: 4, tone: { degree: 0, octave: 0 } }, bVII)).toBe(10);
    // bVII in C is B-flat C D E-flat F G A: its degree 3 is E-flat (3), an octave up 15; its core tone at index 3 is the
    // ninth, C (0), so indexing the degree into the core tones would not give this.
    expect(heightOf({ chord: 0, slot: 0, slots: 4, tone: { degree: 3, octave: 1 } }, bVII)).toBe(15);
  });

  it('every note of a tune, a landing and a counter-melody is a degree of its chord’s step scale; the landings and the counter-melody sound core tones', () => {
    for (const roles of SWEEP_ROLES) {
      for (let seed = 0; seed < 20; seed++) {
        const w = written(KEYS[seed % 12], roles);
        const tune = writeTune(w, HYMN, `degree:${roles}:${seed}`);
        for (const idea of [tune.A, tune.B]) {
          const counter = counterOf(idea, 'home', w);
          const core = [idea.landing.home, idea.landing.air, ...counter];
          for (const n of [...idea.notes, ...core]) {
            const scale = stepScale(w.roles[n.chord], w.key);
            const degree = n.tone.degree;
            expect(Number.isInteger(degree)).toBe(true);
            expect(degree).toBeGreaterThanOrEqual(0);
            expect(degree).toBeLessThan(scale.length);
            expect(scale).toContain(pcOf(heightOf(n, scale)));
          }
          for (const n of core) {
            expect(coreTones(w.roles[n.chord], w.key)).toContain(
              pcOf(heightOf(n, stepScale(w.roles[n.chord], w.key)))
            );
          }
        }
      }
    }
  });
});

describe('Pitch walk Task 19: the fields and the reader branch struck', () => {
  it('every note an idea holds is sounded: its body, its home landing and its landing in the air', () => {
    let ideas = 0;
    for (let seed = 0; seed < 200; seed++) {
      const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
      const tune = writeTune(w, HYMN, `sounded:${seed}`);
      for (const idea of [tune.A, tune.B]) {
        ideas++;
        expect(sounded(idea)).toHaveLength(idea.notes.length + 2);
        for (const note of sounded(idea)) expect(note.tone).toBeDefined();
      }
    }
    expect(ideas).toBe(400);
  });

  it('a note has a degree and an octave and no between flag, on paper and read', () => {
    const tone = { degree: 0, octave: 0 };
    // @ts-expect-error a TuneNote has no `between` key: no between note is written
    const paper: TuneNote = { chord: 0, slot: 0, slots: 2, tone, between: true };
    // @ts-expect-error a TuneNote's tone is required
    const toneless: TuneNote = { chord: 0, slot: 0, slots: 2 };
    const read: ReadNote = {
      chord: 0,
      slot: 0,
      slots: 2,
      noteIndex: 0,
      octave: 0,
      // @ts-expect-error a ReadNote has no `between` key either
      between: true,
    };
    expect([paper, toneless, read]).toHaveLength(3);
  });

  describe('calm changes', () => {
    // I IV V in C; chord 0: C (6), E (2) (the E off a quarter), G (8); chord 1: A (4), F (4).
    const W3 = written('C', 'I IV V');
    const [I, IV, V] = framesOf(W3);
    const fixture = fixtureTune(
      [
        toned(0, 0, 6, I, C),
        toned(0, 6, 2, I, E),
        toned(0, 8, 8, I, G),
        toned(1, 0, 4, IV, A),
        toned(1, 4, 4, IV, F),
      ],
      { home: toned(2, 0, 8, V, G), air: toned(2, 0, 8, V, D + 12) }
    );
    const section = sectionOf(W3);

    it('the calm count is the notes off a quarter and the second and fourth quarters', () => {
      // E (chord 0, slot 6, off a quarter) and F (chord 1, slot 4, a second quarter); the G on the middle, the first of
      // a chord and the landing are never tied.
      expect(tuneChanges(fixture, 'A').calm).toBe(2);
    });

    it('ties the notes off a quarter, then the second and fourth quarters, the last first in each, and nothing else', () => {
      const lengths = (position: number) =>
        [0, 1].map((chord) =>
          tuneBar(
            fixture,
            HYMN,
            'A',
            section,
            { chord, bar: 0, hold: 1 },
            { range: [0, 8], position, floor: 1 }
          ).map((e) => [e.startStep, eventSixteenths(e)])
        );
      // -1: the E off a quarter is tied into the C: C lasts 8 slots.
      expect(lengths(-1)[0]).toEqual([
        [1, 8],
        [9, 8],
      ]);
      // -2: the F on slot 4 of chord 1 is off no quarter, so the second-quarter note, the F, goes: A is 8.
      expect(lengths(-2)[1]).toEqual([[1, 8]]);
      // Two calm changes in all: a position past them is the end.
      expect(lengths(-9)).toEqual(lengths(-2));
    });
  });
});

describe('Pitch walk Task 20: the one window', () => {
  const seeds = Array.from({ length: 500 }, (_, i) => i);
  const tuneOf = (seed: number) => {
    const w = written(KEYS[seed % 12], SWEEP_ROLES[seed % 3]);
    return { w, frames: framesOf(w), tune: writeTune(w, HYMN, `one-window:${seed}`) };
  };
  const heightsOf = (idea: Idea, frames: readonly (readonly number[])[]) =>
    sounded(idea).map((note) => heightIn(note, frames));

  it('tuneWindow is behind against the direction and ahead its way: up 4 under to 15 over, down 15 under to 4 over', () => {
    expect(tuneWindow(40, HYMN, 'up')).toEqual({ low: 36, high: 55 });
    expect(tuneWindow(40, HYMN, 'down')).toEqual({ low: 25, high: 44 });
    expect(tuneWindow(40, HYMN)).toEqual(tuneWindow(40, HYMN, 'up'));
  });

  it('no note of A, of B or of any landing is under A first note less 4 or over it plus 15 (a falling A: under it less 15 or over it plus 4), in each of 500 seeds', () => {
    const out: string[] = [];
    for (const seed of seeds) {
      const { frames, tune } = tuneOf(seed);
      const first = heightIn(tune.A.notes[0], frames);
      const [behind, ahead] = tune.A.kind === 'down' ? [15, 4] : [4, 15];
      for (const [letter, idea] of [['A', tune.A], ['B', tune.B]] as const) {
        for (const h of heightsOf(idea, frames)) {
          if (h < first - behind || h > first + ahead) out.push(`${seed} ${letter}: ${h - first}`);
        }
      }
    }
    expect(out).toEqual([]);
  });

  it('A keeps the headroom where B is its own figure: no note of A, its landings included, is over the window’s top less 2', () => {
    const out: string[] = [];
    let falling = 0;
    for (const seed of seeds) {
      const { frames, tune } = tuneOf(seed);
      // Task 26: a swapped tune's A may use the top (its own describe).
      if (tune.B.swap) continue;
      const first = heightIn(tune.A.notes[0], frames);
      const top = first + (tune.A.kind === 'down' ? 4 : 15) - 2;
      if (tune.A.kind === 'down') falling++;
      for (const h of heightsOf(tune.A, frames)) if (h > top) out.push(`${seed}: ${h - first}`);
    }
    expect(out).toEqual([]);
    expect(falling).toBeGreaterThan(0);
  });

  it('B may use the top: some B in 500 seeds sounds over the window’s top less 2', () => {
    const over = seeds.filter((seed) => {
      const { frames, tune } = tuneOf(seed);
      const first = heightIn(tune.A.notes[0], frames);
      const top = first + (tune.A.kind === 'down' ? 4 : 15) - 2;
      return heightsOf(tune.B, frames).some((h) => h > top);
    });
    expect(over.length).toBeGreaterThan(0);
  });

  it('a window handed to writeIdea overrides the window round the first note: the idea and its landings keep inside it', () => {
    const w = written('C', 'I vi7 IV V');
    const frames = framesOf(w);
    for (const seed of seeds.slice(0, 100)) {
      const window = tuneWindow(0, HYMN, 'up');
      const idea = writeIdea(w, HYMN, cellsFor('walk'), alea(`handed:${seed}`), 4, window);
      for (const h of heightsOf(idea, frames)) {
        expect(h).toBeGreaterThanOrEqual(window.low);
        expect(h).toBeLessThanOrEqual(window.high);
      }
    }
  });

  it('relanded lands both ideas inside the one window: A its own, B the tune’s', () => {
    const w = written('C', 'I vi7 IV V');
    const ended = written('C', 'I vi7 IV I');
    const frames = framesOf(ended);
    for (const seed of seeds.slice(0, 100)) {
      const again = relanded(writeTune(w, HYMN, `reland-window:${seed}`), HYMN, ended);
      const first = heightIn(again.A.notes[0], frames);
      const window = tuneWindow(first, HYMN, directionOf(again.A.kind));
      for (const idea of [again.A, again.B]) {
        for (const note of [idea.landing.home, idea.landing.air]) {
          expect(heightIn(note, frames)).toBeGreaterThanOrEqual(window.low);
          expect(heightIn(note, frames)).toBeLessThanOrEqual(window.high);
        }
      }
      if (writeTune(w, HYMN, `reland-window:${seed}`).B.swap) continue;
      for (const note of [again.A.landing.home, again.A.landing.air]) {
        expect(heightIn(note, frames)).toBeLessThanOrEqual(window.high - HYMN.aHeadroom);
      }
    }
  });
});

describe('Pitch walk Task 23: the kind and the second half', () => {
  /** `I IV V I`: a body of three, the first phrase I IV and the second phrase V alone. */
  const W3 = written('C', 'I IV V I');
  /** `I iii7 vi7 IV V`: a body of four, the first phrase I iii7 and the second vi7 IV. */
  const W5 = written('C', 'I iii7 vi7 IV V');
  /** `I ii7 V vi7 IV V`: a body of five, the first phrase I ii7 V and the second vi7 IV. */
  const W6 = written('C', 'I ii7 V vi7 IV V');
  const pair = (busy: TuneCellName, plain: TuneCellName): IdeaCells => ({ busy, plain });
  const WALK = pair('walk', 'long-short-short');
  // The kind draws, one each: up under 0.35, down under 0.5, again under 0.75, inverted over it.
  const UP = 0.1;
  const DOWN = 0.4;
  const AGAIN = 0.6;
  const INVERTED = 0.9;
  const heightsOn = (w: Written, notes: readonly TuneNote[], chord: number) =>
    notes.filter((n) => n.chord === chord).map((n) => heightIn(n, framesOf(w)));
  const movesOn = (w: Written, notes: readonly TuneNote[], chord: number) => {
    const h = heightsOn(w, notes, chord);
    return h.slice(1).map((x, i) => stepsBetween(framesOf(w)[chord], h[i], x));
  };
  /** Draws, counting what was read. */
  const counted = (...list: number[]) => {
    const next = draws(...list);
    const read = { count: 0 };
    return { read, rand: () => (read.count++, next()) };
  };

  it('the kind is one draw after the first note, on HYMN.kindOdds in order: up, down, again, inverted', () => {
    const kindAt = (draw: number) => writeBody(W3, HYMN, WALK, draws(0.1, draw)).kind;
    expect([0.1, 0.4, 0.6, 0.9].map(kindAt)).toEqual(['up', 'down', 'again', 'inverted']);
    expect([0.34, 0.35, 0.49, 0.5, 0.74, 0.75].map(kindAt)).toEqual([
      'up',
      'down',
      'down',
      'again',
      'again',
      'inverted',
    ]);
    expect(HYMN.kindOdds).toEqual([0.35, 0.15, 0.25, 0.25]);
  });

  it('a start handed in still draws the kind, and a progression of one chord has a kind and no body', () => {
    const { rand, read } = counted(DOWN);
    expect(writeBody(W3, HYMN, WALK, rand, 4).kind).toBe('down');
    // The kind, then the figure's two drawn moves (the first is forced), then the shift, then the variation's two: six
    // draws on I IV V I.
    expect(read.count).toBe(6);
    const one = writeBody(written('C', 'I'), HYMN, WALK, draws(0.1, INVERTED));
    expect(one.kind).toBe('inverted');
    expect(one.notes).toEqual([]);
  });

  it('the draws on a body of four chords: the start, the kind, the figure’s moves, then one draw (the shift, the again start) for the second phrase, none for inverted or for the chain’s step, then the variation’s two (none under again)', () => {
    // I iii7 vi7 IV V in C, walk: the first note, the kind, the figure's two drawn moves (the first is forced), and a
    // second phrase of two chords. A second chord's start is a step further with no draw.
    const read = (kind: number) => {
      const { rand, read: counter } = counted(0.1, kind);
      ideaBody(W5, HYMN, WALK, rand);
      return counter.count;
    };
    expect(read(UP)).toBe(7);
    expect(read(DOWN)).toBe(7);
    expect(read(AGAIN)).toBe(5);
    expect(read(INVERTED)).toBe(6);
  });

  it('writeIdea carries the kind of its body', () => {
    for (let seed = 0; seed < 50; seed++) {
      const idea = writeIdea(W5, HYMN, WALK, alea(`kind carried:${seed}`));
      expect(['up', 'down', 'again', 'inverted']).toContain(idea.kind);
    }
  });

  it('the figure’s first move is a step against the direction: down for a rising idea, up for a falling one', () => {
    const w = W3;
    const rising = writeBody(w, HYMN, WALK, draws(0.1, UP)).notes;
    const falling = writeBody(w, HYMN, WALK, draws(0.1, DOWN)).notes;
    expect(movesOn(w, rising, 0)[0]).toBe(-1);
    expect(movesOn(w, falling, 0)[0]).toBe(1);
    for (const kind of [AGAIN, INVERTED]) {
      expect(movesOn(w, writeBody(w, HYMN, WALK, draws(0.1, kind)).notes, 0)[0]).toBe(-1);
    }
  });

  it('moved up: the second phrase starts three steps over the figure’s first note on its chord’s scale under a shift draw below 0.8, four at or over it', () => {
    const frames = framesOf(W3);
    const startUnder = (shift: number) =>
      heightsOn(W3, ideaBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.5, shift)), 2)[0];
    // E, the figure E D E F (one step down with no draw, then 0.5 twice, each a step up); V is the key's own scale.
    expect(startUnder(0.5)).toBe(stepDegrees(frames[2], E, 3));
    expect(startUnder(0.79)).toBe(stepDegrees(frames[2], E, 3));
    expect(startUnder(0.8)).toBe(stepDegrees(frames[2], E, 4));
    expect(stepDegrees(frames[2], E, 3)).toBe(A);
  });

  it('moved: the shift is measured from the figure’s first note, not from the last note sounded before the half close', () => {
    // E, D (forced), C (0.1, a step down), D (0.5): the first phrase's second chord copies E D C, so the last note
    // before the half close is C, not E. The shift (0.5) is still three steps over E.
    const frames = framesOf(W5);
    const notes = ideaBody(W5, HYMN, WALK, draws(0.1, UP, 0.1, 0.5, 0.5));
    expect(heightsOn(W5, notes, 1).at(-1)).toBe(C);
    expect(heightsOn(W5, notes, 2)[0]).toBe(stepDegrees(frames[2], E, 3));
    expect(heightsOn(W5, notes, 3)[0]).toBe(stepDegrees(frames[3], E, 4));
  });

  it('moved: the plain cell plays the figure’s first moves, a step the other way first (the leap paid back)', () => {
    // Read on the first chord of a second phrase of two: the last chord's statement carries the variation (Task 24).
    const notes = ideaBody(W5, HYMN, pair('skip', 'long-short-short'), draws(0.1, UP, 0.5, 0.5, 0.5, 0.5, 0.5));
    const figure = movesOn(W5, notes, 0);
    const statement = notes.filter((n) => n.chord === 2);
    expect(statement.map((n) => [n.slot, n.slots])).toEqual(
      cellNotes('long-short-short').map((note) => [note.slot, note.slots])
    );
    expect(movesOn(W5, notes, 2)).toEqual(figure.slice(0, 2));
    expect(movesOn(W5, notes, 2)[0]).toBe(-1);
  });

  it('moved: a second chord of the second phrase starts a step further the direction’s way', () => {
    const frames = framesOf(W5);
    const up = ideaBody(W5, HYMN, WALK, draws(0.1, UP, 0.5, 0.5, 0.5));
    expect(heightsOn(W5, up, 2)[0]).toBe(stepDegrees(frames[2], E, 3));
    expect(heightsOn(W5, up, 3)[0]).toBe(stepDegrees(frames[3], E, 4));
    const down = ideaBody(W5, HYMN, WALK, draws(0.1, DOWN, 0.5, 0.5, 0.5));
    expect(heightsOn(W5, down, 2)[0]).toBe(stepDegrees(frames[2], E, -3));
    expect(heightsOn(W5, down, 3)[0]).toBe(stepDegrees(frames[3], E, -4));
  });

  it('moved down: the first phrase’s chords each start a step lower than the chord before', () => {
    const frames = framesOf(W6);
    const notes = ideaBody(W6, HYMN, WALK, draws(0.1, DOWN, 0.5, 0.5, 0.5));
    const starts = [0, 1, 2].map((chord) => heightsOn(W6, notes, chord)[0]);
    expect(starts[0]).toBe(E);
    expect(stepsBetween(frames[1], starts[0], starts[1])).toBe(-1);
    expect(stepsBetween(frames[2], starts[1], starts[2])).toBe(-1);
  });

  it('again: the same note under a draw below 0.5, else the chord’s core tone nearest the figure’s first note; a second chord repeats it', () => {
    const frames = framesOf(W3);
    // A skip up for the figure's second move (E D F, then the step back): the statement of two moves is E D F, whose
    // highest note is its last, so the variation (it raises the highest) leaves the start alone.
    const start = (draw: number) =>
      heightsOn(W3, ideaBody(W3, HYMN, WALK, draws(0.1, AGAIN, 0.95, draw)), 2)[0];
    const core = nearestStep(coreTones('V', 'C'), E);
    expect(start(0.2)).toBe(nearestStep(frames[2], E));
    expect(start(0.49)).toBe(E);
    expect(start(0.5)).toBe(core);
    expect(core).not.toBe(E);
    const two = (draw: number) => {
      const notes = ideaBody(W5, HYMN, WALK, draws(0.1, AGAIN, 0.95, draw));
      return [2, 3].map((chord) => heightsOn(W5, notes, chord)[0]);
    };
    expect(two(0.2)).toEqual([E, E]);
    expect(two(0.7)).toEqual([nearestStep(coreTones('vi7', 'C'), E), nearestStep(coreTones('IV', 'C'), E)]);
  });

  it('again: the plain cell plays the figure’s first moves from that start', () => {
    // Read on the first of two second-phrase chords: the last statement carries the variation (Task 24).
    const notes = ideaBody(W5, HYMN, WALK, draws(0.1, AGAIN, 0.5, 0.5, 0.2));
    expect(movesOn(W5, notes, 2)).toEqual(movesOn(W5, notes, 0).slice(0, 2));
  });

  it('inverted: from the figure’s first note, every move the other way, and a second chord repeats it', () => {
    const notes = ideaBody(W5, HYMN, WALK, draws(0.1, INVERTED, 0.5, 0.5));
    const figure = movesOn(W5, notes, 0);
    expect(figure).toEqual([-1, 1, 1]);
    for (const chord of [2, 3]) expect(heightsOn(W5, notes, chord)[0]).toBe(E);
    expect(movesOn(W5, notes, 2)).toEqual([1, -1]);
    // The second chord repeats it, but for the last statement's one varied note (Task 24).
    const [one, two] = [2, 3].map((chord) => heightsOn(W5, notes, chord));
    expect(one.filter((h, k) => h !== two[k])).toHaveLength(1);
  });

  it('inverted: a skip is mirrored with its step back, a repeat stays a repeat', () => {
    // E, a step down D (forced), a skip up F (0.95), the step back E (forced): moves -1, 2, -1.
    const notes = ideaBody(W5, HYMN, pair('push', 'long-short-short'), draws(0.1, INVERTED, 0.95, 0.5, 0.5));
    expect(movesOn(W5, notes, 0).slice(0, 3)).toEqual([-1, 2, -1]);
    expect(movesOn(W5, notes, 2)).toEqual([1, -2]);
  });

  it('the statements: the busy cell’s slots in the first phrase, the plain cell’s in the second', () => {
    const cells = pair('skip', 'dotted-long');
    const notes = ideaBody(W5, HYMN, cells, draws(0.1, UP, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5));
    const slotsOf = (chord: number) => notes.filter((n) => n.chord === chord).map((n) => n.slots);
    const lengthsOf = (cell: TuneCellName) => cellNotes(cell).map((note) => note.slots);
    expect(slotsOf(0)).toEqual(lengthsOf('skip'));
    expect(slotsOf(2)).toEqual(lengthsOf('dotted-long'));
    expect(slotsOf(3)).toEqual(lengthsOf('dotted-long'));
  });

  describe('over 500 seeds and three progressions', () => {
    const cases = Array.from({ length: 500 }, (_, i) => {
      const w = written(KEYS[i % 12], ['I IV V I', 'I iii7 vi7 IV V', 'I ii7 V vi7 IV V'][i % 3]);
      const cells = tuneCells(`task23:${i}`, TUNE_STYLES.hymn).A;
      const { notes, kind } = writeBody(w, HYMN, cells, alea(`task23:body:${i}`));
      return { i, w, cells, notes, kind, frames: framesOf(w) };
    });
    const dirOf = (kind: string) => (kind === 'down' ? -1 : 1);

    it('every kind is drawn, and each keeps inside the window of its direction with A’s headroom at the top', () => {
      const seen = new Set<string>();
      for (const c of cases) {
        seen.add(c.kind);
        const first = heightIn(c.notes[0], c.frames);
        const { low, high } = tuneWindow(first, HYMN, c.kind === 'down' ? 'down' : 'up');
        for (const n of c.notes) {
          const h = heightIn(n, c.frames);
          expect(h).toBeGreaterThanOrEqual(low);
          expect(h).toBeLessThanOrEqual(high - HYMN.aHeadroom);
        }
      }
      expect([...seen].sort()).toEqual(['again', 'down', 'inverted', 'up']);
    });

    it('no statement turns: every move is the figure’s (mirrored for inverted), each statement starts where its kind says', () => {
      const out: string[] = [];
      const shifts = new Set<number>();
      let second = 0;
      for (const c of cases) {
        const dir = dirOf(c.kind);
        const firstPhrase = firstPhraseOf(c.w);
        const first = heightIn(c.notes[0], c.frames);
        const figure = movesOn(c.w, c.notes, 0);
        let shift: number | undefined;
        let sameNote: boolean | undefined;
        let before = first;
        for (let chord = 1; chord < c.w.roles.length - 1; chord++) {
          const scale = c.frames[chord];
          const start = heightsOn(c.w, c.notes, chord)[0];
          const near = nearestStep(scale, first);
          const mirrored = c.kind === 'inverted' && chord >= firstPhrase;
          // The last statement has one varied note (Task 24): its moves, and under `again` its start, are that describe's.
          const varied = chord === c.w.roles.length - 2;
          movesOn(c.w, c.notes, chord).forEach((m, k) => {
            const want = mirrored ? -figure[k] : figure[k];
            // A same-note move that would sound a third time running is a step the direction’s way.
            if (!varied && m !== want && !(want === 0 && m === dir)) {
              out.push(`${c.i} chord ${chord} move ${k}: ${m} not ${want}`);
            }
          });
          if (chord < firstPhrase) {
            const want = c.kind === 'down' ? stepDegrees(scale, nearestStep(scale, before), -1) : near;
            if (![want, stepDegrees(scale, want, dir)].includes(start)) out.push(`${c.i} chord ${chord} start`);
            before = start;
            continue;
          }
          second++;
          const s = chord - firstPhrase;
          if (c.kind === 'up' || c.kind === 'down') {
            const steps = dir * stepsBetween(scale, near, start);
            shift ??= steps;
            shifts.add(shift);
            if (steps !== shift + s) out.push(`${c.i} chord ${chord} moved start ${steps} not ${shift + s}`);
          } else if (c.kind === 'again' && !varied) {
            const core = nearestStep(coreTones(c.w.roles[chord], c.w.key), first);
            // The first chord of the second phrase says which; a second chord repeats it, a step on only where the
            // start would sound a third time running.
            const asNear = [near, stepDegrees(scale, near, dir)];
            const asCore = [core, stepDegrees(scale, core, dir)];
            if (s === 0) {
              if (!asNear.includes(start) && !asCore.includes(start)) out.push(`${c.i} chord ${chord} again start`);
              if (asNear.includes(start) !== asCore.includes(start)) sameNote = asNear.includes(start);
            } else if (sameNote !== undefined) {
              const want = sameNote ? near : core;
              if (![want, stepDegrees(scale, want, dir)].includes(start)) out.push(`${c.i} chord ${chord} again start repeated`);
            }
          } else if (c.kind === 'inverted' && ![near, stepDegrees(scale, near, dir)].includes(start)) {
            out.push(`${c.i} chord ${chord} inverted start`);
          }
        }
      }
      expect(out).toEqual([]);
      expect(second).toBeGreaterThan(0);
      // The shift is a fourth (three steps) or a fifth (four) and both are drawn.
      expect([...shifts].sort()).toEqual([3, 4]);
    });
  });
});

describe('Pitch walk Task 26: B the swap', () => {
  const cases = Array.from({ length: 500 }, (_, i) => {
    const w = written(KEYS[i % 12], SWEEP_ROLES[Math.floor(i / 12) % 3]);
    const stream = `swap:${i}`;
    return {
      i,
      w,
      stream,
      frames: framesOf(w),
      tune: writeTune(w, HYMN, stream),
      draw: alea(`${stream}:B`)(),
    };
  });
  const swapped = cases.filter((c) => c.tune.B.swap);
  const own = cases.filter((c) => !c.tune.B.swap);
  type Case = (typeof cases)[number];
  /** An idea's heights on one chord, in order. */
  const on = (c: Case, idea: Idea, chord: number) =>
    idea.notes.filter((n) => n.chord === chord).map((n) => heightIn(n, c.frames));
  const slotsOn = (idea: Idea, chord: number) =>
    idea.notes.filter((n) => n.chord === chord).map((n) => n.slots);
  const cellLengths = (cell: TuneCellName): number[] => cellNotes(cell).map((note) => note.slots);
  /** An idea's moves on one chord, in steps on the chord's scale. */
  const movesOn = (c: Case, idea: Idea, chord: number) => {
    const h = on(c, idea, chord);
    return h.slice(1).map((x, i) => stepsBetween(c.frames[chord], h[i], x));
  };
  /** Whether the two notes before `chord` are level: a start on that note is turned a step (a note never sounds three
   *  times running), so the same start may sit a step off in A, whose busy cell leaves other notes before it than B's
   *  plain cell does. */
  const levelBefore = (c: Case, idea: Idea, chord: number) => {
    const before = idea.notes.filter((n) => n.chord < chord).map((n) => heightIn(n, c.frames));
    return before.length >= 2 && before.at(-1) === before.at(-2);
  };
  /** B's statement on `chord` starts where A's does, but where the turn above may apply. */
  const sameStart = (c: Case, chord: number) =>
    levelBefore(c, c.tune.A, chord) ||
    levelBefore(c, c.tune.B, chord) ||
    on(c, c.tune.B, chord)[0] === on(c, c.tune.A, chord)[0];

  it('B is the swap exactly when the first draw on B’s stream is under HYMN.bSwapOdds, 0.4 of the tunes', () => {
    expect(HYMN.bSwapOdds).toBe(0.4);
    for (const c of cases) expect(c.tune.B.swap === true).toBe(c.draw < HYMN.bSwapOdds);
    expect(swapped.length).toBeGreaterThan(165);
    expect(swapped.length).toBeLessThan(235);
    expect(own.length).toBe(cases.length - swapped.length);
    for (const c of own) expect(c.tune.B.swap).toBeUndefined();
  });

  it('a swapped B has A’s cells and A’s kind', () => {
    for (const c of swapped) {
      expect(c.tune.B.cells).toEqual(c.tune.A.cells);
      expect(c.tune.B.kind).toBe(c.tune.A.kind);
    }
  });

  it('the first phrase is A’s figure in A’s plain cell, from A’s first note: each chord’s moves are the first of A’s, in the plain cell’s slots', () => {
    for (const c of swapped) {
      const { A, B } = c.tune;
      const phrase = firstPhraseOf(c.w);
      expect(heightIn(B.notes[0], c.frames)).toBe(heightIn(A.notes[0], c.frames));
      const plain = cellLengths(A.cells.plain);
      for (let chord = 0; chord < phrase; chord++) {
        const b = on(c, B, chord);
        expect(b.length).toBeGreaterThan(0);
        expect(movesOn(c, B, chord)).toEqual(movesOn(c, A, chord).slice(0, b.length - 1));
        expect(sameStart(c, chord)).toBe(true);
        // The half close keeps what starts before its quiet slots; every other chord plays the whole plain cell.
        if (chord < phrase - 1) {
          expect(b.length).toBe(plain.length);
          expect(slotsOn(B, chord)).toEqual(plain);
        } else expect(b.length).toBeLessThanOrEqual(plain.length);
      }
    }
  });

  it('the second phrase is A’s figure whole in A’s busy cell under A’s kind and start: A’s statement is the front of it', () => {
    let checked = 0;
    for (const c of swapped) {
      const { A, B } = c.tune;
      const phrase = firstPhraseOf(c.w);
      const last = c.w.roles.length - 2;
      const busy = cellLengths(A.cells.busy);
      for (let chord = phrase; chord <= last; chord++) {
        expect(slotsOn(B, chord)).toEqual(busy);
        const a = on(c, A, chord);
        if (chord < last) {
          expect(movesOn(c, B, chord).slice(0, a.length - 1)).toEqual(movesOn(c, A, chord));
          expect(sameStart(c, chord)).toBe(true);
          checked++;
        } else if (A.kind !== 'again') {
          // The last statement is varied in one note, never its first (an `again` variation may raise it).
          expect(sameStart(c, chord)).toBe(true);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('B is writeBody on A’s plan: the first draw on B’s stream is the swap, the next are B’s own variation, in the tune’s window', () => {
    let tested = 0;
    for (const c of swapped) {
      const { A, B } = c.tune;
      // A's plan is read off its stream where A took no redraw.
      if (A.redraws) continue;
      const planned = writeBody(c.w, HYMN, A.cells, alea(`${c.stream}:A`), undefined, 'tune');
      expect(planned.notes).toEqual(A.notes);
      const rand = alea(`${c.stream}:B`);
      rand();
      const first = heightIn(A.notes[0], c.frames);
      const window = tuneWindow(first, HYMN, directionOf(A.kind));
      expect(B.notes).toEqual(writeBody(c.w, HYMN, A.cells, rand, undefined, window, planned.plan).notes);
      tested++;
    }
    expect(tested).toBeGreaterThan(100);
  });

  it('the swap takes only its variation from B’s stream: two draws, none under again', () => {
    let again = 0;
    let other = 0;
    for (const c of cases.slice(0, 200)) {
      const cells = c.tune.A.cells;
      const planned = writeBody(c.w, HYMN, cells, alea(`plan:${c.i}`));
      let reads = 0;
      const rand = alea(`own:${c.i}`);
      writeBody(c.w, HYMN, cells, () => (reads++, rand()), undefined, undefined, planned.plan);
      expect(reads).toBe(planned.kind === 'again' ? 0 : 2);
      if (planned.kind === 'again') again++;
      else other++;
    }
    expect(again).toBeGreaterThan(10);
    expect(other).toBeGreaterThan(10);
  });

  it('a swapped B’s variation is its own: other draws change the last statement and leave every statement before it', () => {
    let varied = 0;
    for (const c of cases.slice(0, 200)) {
      const cells = c.tune.A.cells;
      const planned = writeBody(c.w, HYMN, cells, alea(`plan:${c.i}`));
      if (planned.kind === 'again') continue;
      const swap = (...tail: number[]) =>
        writeBody(c.w, HYMN, cells, draws(...tail), undefined, undefined, planned.plan).notes;
      const last = swap(0.2, 0.5);
      const inner = swap(0.9, 0.9);
      const lastChord = last.at(-1)!.chord;
      expect(last.filter((n) => n.chord < lastChord)).toEqual(
        inner.filter((n) => n.chord < lastChord)
      );
      if (JSON.stringify(last) !== JSON.stringify(inner)) varied++;
    }
    expect(varied).toBeGreaterThan(50);
  });

  it('no lift, no high-point redraw: a swapped B is never low, takes no redraw, and may sit at or under A’s peak', () => {
    let under = 0;
    for (const c of swapped) {
      expect(c.tune.B.low).toBeUndefined();
      expect(c.tune.B.redraws).toBeUndefined();
      expect(c.tune.B.flat).toBeUndefined();
      const peak = (idea: Idea) => Math.max(...sounded(idea).map((n) => heightIn(n, c.frames)));
      if (peak(c.tune.B) <= peak(c.tune.A)) under++;
    }
    expect(under).toBeGreaterThan(20);
  });

  it('an own-figure B has its own cells, never A’s (its high point and its first note are the Task 6 tests’)', () => {
    let different = 0;
    for (const c of own) {
      expect(c.tune.B.cells).toEqual(tuneCells(c.stream, TUNE_STYLES.hymn).B);
      if (JSON.stringify(c.tune.B.cells) !== JSON.stringify(c.tune.A.cells)) different++;
    }
    expect(different).toBe(own.length);
  });

  it('A keeps the headroom only when B is its own figure: a swapped tune’s A may use the top', () => {
    const topOf = (c: Case) => {
      const first = heightIn(c.tune.A.notes[0], c.frames);
      return first + (c.tune.A.kind === 'down' ? 4 : 15);
    };
    const over = (c: Case, top: number) =>
      sounded(c.tune.A).some((n) => heightIn(n, c.frames) > top - HYMN.aHeadroom);
    for (const c of own) expect(over(c, topOf(c))).toBe(false);
    const used = swapped.filter((c) => over(c, topOf(c)));
    expect(used.length).toBeGreaterThan(0);
    // The one window still holds every note of a swapped tune, landings included.
    for (const c of swapped) {
      const first = heightIn(c.tune.A.notes[0], c.frames);
      const { low, high } = tuneWindow(first, HYMN, directionOf(c.tune.A.kind));
      for (const idea of [c.tune.A, c.tune.B]) {
        for (const n of sounded(idea)) {
          expect(heightIn(n, c.frames)).toBeGreaterThanOrEqual(low);
          expect(heightIn(n, c.frames)).toBeLessThanOrEqual(high);
        }
      }
    }
  });

  it('a window of "tune" writes the idea in the whole of the tune’s window', () => {
    const w = written('C', 'I vi7 IV V');
    const frames = framesOf(w);
    let top = 0;
    for (let seed = 0; seed < 300; seed++) {
      const idea = writeIdea(w, HYMN, cellsFor('walk'), alea(`whole:${seed}`), undefined, 'tune');
      const first = heightIn(idea.notes[0], frames);
      const { low, high } = tuneWindow(first, HYMN, directionOf(idea.kind));
      for (const n of sounded(idea)) {
        expect(heightIn(n, frames)).toBeGreaterThanOrEqual(low);
        expect(heightIn(n, frames)).toBeLessThanOrEqual(high);
        if (heightIn(n, frames) > high - HYMN.aHeadroom) top++;
      }
    }
    expect(top).toBeGreaterThan(0);
  });

  it('relanded lands a swapped tune’s A in the whole window and an own-figure tune’s A under the headroom', () => {
    const w = written('C', 'I vi7 IV V');
    const ended = written('C', 'I vi7 IV I');
    const frames = framesOf(ended);
    let checked = 0;
    for (let seed = 0; seed < 400; seed++) {
      const tune = writeTune(w, HYMN, `reland-swap:${seed}`);
      const again = relanded(tune, HYMN, ended);
      const aFirst = heightIn(again.A.notes[0], frames);
      const direction = directionOf(again.A.kind);
      const window = tune.B.swap
        ? tuneWindow(aFirst, HYMN, direction)
        : {
            ...tuneWindow(aFirst, HYMN, direction),
            high: tuneWindow(aFirst, HYMN, direction).high - HYMN.aHeadroom,
          };
      const last = again.A.notes.at(-1)!;
      expect(again.A.landing).toEqual(
        landingsOf(ended, HYMN, heightIn(last, frames), aFirst, window)
      );
      if (tune.B.swap) checked++;
    }
    expect(checked).toBeGreaterThan(80);
  });

  it('relanded on a fixture: a swapped tune’s A lands on the top the headroom would have kept it from; an own-figure tune’s A does not', () => {
    // I IV I in C: A starts on C (0) and its last note is the C at 12 over it. Its landing in the air is the chord's first
    // colour D at 14 (two from the C), which is inside the window (15) and over the headroom's top (13).
    const ended = written('C', 'I IV I');
    const frames = framesOf(ended);
    const note = (chord: number, height: number): TuneNote => ({
      chord,
      slot: 0,
      slots: 2,
      tone: toneAt(frames[chord], height),
    });
    const landing = { home: note(2, 0), air: note(2, 0) };
    const idea: Idea = {
      cells: { busy: 'walk', plain: 'long-short-short' },
      kind: 'up',
      notes: [note(0, 0), note(1, 12)],
      landing,
    };
    const air = (swap: boolean) =>
      heightIn(
        relanded(
          { style: 'hymn', family: 'sentence' as TuneFamily, A: idea, B: swap ? { ...idea, swap: true } : idea },
          HYMN,
          ended
        ).A.landing.air,
        frames
      );
    expect(air(true)).toBe(14);
    expect(air(false)).toBeLessThanOrEqual(13);
  });

  it('tuneCells is still five draws, and a swapped tune’s B cells are still drawn, though A’s are used', () => {
    for (const c of swapped.slice(0, 50)) {
      let reads = 0;
      const rand = alea(c.stream);
      tuneCells(c.stream, TUNE_STYLES.hymn, [], () => (reads++, rand()));
      expect(reads).toBe(5);
      expect(tuneCells(c.stream, TUNE_STYLES.hymn).A).toEqual(c.tune.A.cells);
    }
  });
});

describe('Pitch walk Task 24: the variation', () => {
  const W3 = written('C', 'I IV V I');
  const W5 = written('C', 'I iii7 vi7 IV V');
  const pair = (busy: TuneCellName, plain: TuneCellName): IdeaCells => ({ busy, plain });
  const WALK = pair('walk', 'long-short-short');
  const B = 11;
  const UP = 0.1;
  const DOWN = 0.4;
  const AGAIN = 0.6;
  // The two variation draws read after the body's: the first picks the last note (under 0.5) or an inner one, the
  // second picks which inner note, evenly.
  const LAST = 0.2;
  const INNER = 0.9;
  /** The heights of the last statement (the body's last chord). */
  const lastOf = (w: Written, notes: readonly TuneNote[]) => {
    const frames = framesOf(w);
    const chord = notes.at(-1)!.chord;
    return notes.filter((n) => n.chord === chord).map((n) => heightIn(n, frames));
  };
  const counted = (...list: number[]) => {
    const next = draws(...list);
    const read = { count: 0 };
    return { read, rand: () => (read.count++, next()) };
  };

  it('moved up, the draw under 0.5: the last note moves one step the way the figure’s last move went, every other note the kind’s', () => {
    // E D E F, a statement of three on V from A (three steps over E): A G A. The figure's last move was up.
    const body = (...after: number[]) => ideaBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.5, 0.5, ...after));
    expect(lastOf(W3, body(LAST, 0.5))).toEqual([A, G, B]);
    // The first statement is untouched.
    const first = body(LAST, 0.5).filter((n) => n.chord === 0);
    expect(first.map((n) => heightIn(n, framesOf(W3)))).toEqual([E, D, E, F]);
  });

  it('the last note goes the figure’s last move’s way: a figure that ended down sends it down', () => {
    // E D E D: the figure's last move is a step down.
    const notes = ideaBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.1, 0.5, LAST, 0.5));
    expect(lastOf(W3, notes)).toEqual([A, G, G]);
  });

  it('the figure’s last move was none: the direction’s way, up for a rising idea, down for a falling one', () => {
    // E D E E: the figure's last move is the same note.
    expect(lastOf(W3, ideaBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.4, 0.5, LAST, 0.5)))).toEqual([A, G, B]);
    // Falling: E F E E, the statement three steps under E on V: B C B, its last note down to A.
    const falling = ideaBody(W3, HYMN, WALK, draws(0.1, DOWN, 0.1, 0.4, 0.5, LAST, 0.5));
    expect(lastOf(W3, falling)).toEqual([-1, C, -3]);
  });

  it('the draw at 0.5 or over picks an inner note, the direction’s way: the pick is even over the notes between the first and the last', () => {
    // E D D E F (a push): the statement of four on V plays the first three moves, A G G A.
    const push = pair('push', 'walk');
    const body = (...after: number[]) =>
      ideaBody(W3, HYMN, push, draws(0.1, UP, 0.4, 0.5, 0.5, 0.5, ...after));
    expect(lastOf(W3, body(0.5, 0.2))).toEqual([A, A, G, A]);
    expect(lastOf(W3, body(0.5, 0.9))).toEqual([A, G, A, A]);
    // Either side of the edge of the odds (Hymn's varyOdds.last, 0.5): 0.49 is the last note, 0.5 an inner one.
    expect(lastOf(W3, body(0.49, 0.2))).toEqual([A, G, G, B]);
  });

  it('an inner note goes the direction’s way, down for a falling idea (turned up where that sounds a third time running)', () => {
    // B C B on V (a falling idea, the figure E F E E): the inner C down to B would sound B three times running, so it
    // goes the other way, up to D (the same turn as the rising case below).
    const notes = ideaBody(W3, HYMN, WALK, draws(0.1, DOWN, 0.1, 0.4, 0.5, INNER, 0.5));
    expect(lastOf(W3, notes)).toEqual([-1, D, -1]);
    // With room: a push E F F E D, the statement of four on V three steps under E, B C C B; the inner pick 0.2 takes
    // the first inner note, C, one step down to B.
    const push = ideaBody(W3, HYMN, pair('push', 'walk'), draws(0.1, DOWN, 0.4, 0.1, 0.1, 0.5, INNER, 0.2));
    expect(lastOf(W3, push)).toEqual([-1, -1, C, -1]);
  });

  it('an inner note that would sound a third time running goes the other way', () => {
    // A G A: the inner G up to A would give A A A, so it goes down to F.
    expect(lastOf(W3, ideaBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.5, 0.5, INNER, 0.5)))).toEqual([A, F, A]);
  });

  it('a statement of two notes has no inner room: the pick is the last note, the direction’s way', () => {
    // I V, long-short-short (slots 0, 8, 12): a body of one chord; the half close drops the note at 12, leaving E D.
    // The figure's moves are down, down (E D C), so the last draw sends D down to C, the inner draw (no room: the last
    // note) the direction's way, up to E.
    const w = written('C', 'I V');
    const cells = pair('long-short-short', 'long-short-short');
    expect(lastOf(w, ideaBody(w, HYMN, cells, draws(0.1, UP, 0.1, LAST, 0.5)))).toEqual([E, C]);
    expect(lastOf(w, ideaBody(w, HYMN, cells, draws(0.1, UP, 0.1, INNER, 0.5)))).toEqual([E, E]);
  });

  it('again: the statement’s highest note moves a step up with no draw, the first of two that tie', () => {
    // E D E from E on V: the first E, the highest of two, goes up to F.
    const { rand, read } = counted(0.1, AGAIN, 0.5, 0.5, 0.2);
    const notes = ideaBody(W3, HYMN, WALK, rand);
    expect(lastOf(W3, notes)).toEqual([F, D, E]);
    // The first note, the kind, the figure's two drawn moves, the again start: five, none for the variation.
    expect(read.count).toBe(5);
  });

  it('a change that would leave the window goes the other way', () => {
    // E D E F F, then a statement of four on vi7 and IV: the last statement C B C D is at the window's top, 14, so
    // the last note's step up leaves it and goes down to C. With room (the window's top 16) it goes up to E.
    const push = pair('push', 'walk');
    const draw = () => draws(UP, 0.5, 0.5, 0.4, 0.9, LAST, 0.5);
    const inside = writeBody(W5, HYMN, push, draw(), E, { low: -11, high: 14 }).notes;
    const roomy = writeBody(W5, HYMN, push, draw(), E, { low: -11, high: 16 }).notes;
    expect(lastOf(W5, inside)).toEqual([12, 11, 12, 12]);
    expect(lastOf(W5, roomy)).toEqual([12, 11, 12, 16]);
  });

  describe('over 500 seeds and three progressions', () => {
    const PROGRESSIONS = ['I IV V I', 'I iii7 vi7 IV V', 'I ii7 V vi7 IV V'];
    const cases = Array.from({ length: 500 }, (_, i) => {
      const w = written(KEYS[i % 12], PROGRESSIONS[i % 3]);
      const cells = tuneCells(`task24:${i}`, TUNE_STYLES.hymn).A;
      const stream = alea(`task24:body:${i}`);
      const log: number[] = [];
      const { notes, kind } = writeBody(w, HYMN, cells, () => {
        const draw = stream();
        log.push(draw);
        return draw;
      });
      return { i, w, cells, notes, kind, log, frames: framesOf(w) };
    });
    /** The body again on the same draws but for the variation's own (the last two draws, none for `again`). */
    const replay = (c: (typeof cases)[number], ...tail: number[]) =>
      writeBody(c.w, HYMN, c.cells, draws(...c.log.slice(0, c.log.length - 2), ...tail)).notes;

    it('exactly one note of the last statement differs from the kind’s statement, by one step', () => {
      const bad: string[] = [];
      let long = 0;
      let short = 0;
      for (const c of cases) {
        if (c.kind === 'again') continue;
        const chord = c.notes.at(-1)!.chord;
        const scale = c.frames[chord];
        const heights = lastOf(c.w, c.notes);
        // The kind's statement: the last note from a draw that picks an inner note (which leaves it as the kind wrote
        // it), every note before it from a draw that picks the last (which leaves those). A statement of three or
        // more has an inner note; two notes have none, and only the last note can differ.
        const onLast = lastOf(c.w, replay(c, LAST, 0.5));
        const onInner = lastOf(c.w, replay(c, INNER, 0));
        const n = heights.length;
        if (n >= 3) {
          long++;
          const kind = [...onLast.slice(0, n - 1), onInner[n - 1]];
          const off = heights.flatMap((h, k) => (h === kind[k] ? [] : [k]));
          if (off.length !== 1) bad.push(`${c.i}: ${off.length} notes differ`);
          else if (Math.abs(stepsBetween(scale, kind[off[0]], heights[off[0]])) !== 1) bad.push(`${c.i}: not a step`);
        } else {
          // No inner note: only the last differs, and the two draws put it one step either side of the kind's.
          short++;
          const head = heights.slice(0, n - 1);
          if (head.join() !== onLast.slice(0, n - 1).join() || head.join() !== onInner.slice(0, n - 1).join()) {
            bad.push(`${c.i}: a short statement's head moved`);
          }
          const apart = Math.abs(stepsBetween(scale, onLast[n - 1], onInner[n - 1]));
          if (![0, 2].includes(apart)) bad.push(`${c.i}: short last ${apart} apart`);
        }
        // Everything before the last statement is the kind's own.
        const before = c.notes.slice(0, c.notes.length - n).map((x) => heightIn(x, c.frames));
        const kept = replay(c, LAST, 0.5).slice(0, c.notes.length - n).map((x) => heightIn(x, c.frames));
        expect(before).toEqual(kept);
      }
      expect(bad).toEqual([]);
      // The varied statement's moves stay within three steps: a skip of two, then a varied note one step further.
      for (const c of cases) {
        const chord = c.notes.at(-1)!.chord;
        const h = lastOf(c.w, c.notes);
        for (let k = 1; k < h.length; k++) {
          expect(Math.abs(stepsBetween(c.frames[chord], h[k - 1], h[k]))).toBeLessThanOrEqual(3);
        }
      }
      expect(long).toBeGreaterThan(100);
      expect(short + long).toBeGreaterThan(200);
    });

    it('under again the statement’s highest note is a step over the rest of the top, with no draw: the draws are the body’s alone', () => {
      let again = 0;
      let refused = 0;
      for (const c of cases) {
        if (c.kind !== 'again') continue;
        again++;
        const all = c.notes.map((n) => heightIn(n, c.frames));
        const heights = lastOf(c.w, c.notes);
        const scale = c.frames[c.notes.at(-1)!.chord];
        const top = Math.max(...heights);
        const under = stepDegrees(scale, top, -1);
        // A top that stands alone is the raised note (the exact fixtures above pin the step and the tie).
        if (heights.filter((h) => h === top).length > 1) {
          // The step up was refused (it would sound a third time running or leave the window): the highest note
          // went down, a step under the notes left at the top.
          refused++;
          const offset = all.length - heights.length;
          const up = stepDegrees(scale, top, 1);
          const window = tuneWindow(all[0], HYMN, 'up').high - HYMN.aHeadroom;
          const mends = heights.some((h, j) => {
            if (h !== under) return false;
            const trial = all.slice();
            trial[offset + j] = up;
            return up > window || trial.some((x, k) => k >= 2 && x === trial[k - 1] && x === trial[k - 2]);
          });
          expect(mends).toBe(true);
        }
        // The same draws read the same body whatever follows them: no draw is taken for the variation.
        expect(writeBody(c.w, HYMN, c.cells, draws(...c.log, 0.99, 0.01)).notes).toEqual(c.notes);
      }
      expect(again).toBeGreaterThan(50);
      expect(refused).toBeLessThan(again / 5);
    });

    it('no note sounds three times running, and every note keeps inside the window', () => {
      for (const c of cases) {
        const h = c.notes.map((n) => heightIn(n, c.frames));
        for (let k = 2; k < h.length; k++) expect(h[k] === h[k - 1] && h[k] === h[k - 2]).toBe(false);
        const { low, high } = tuneWindow(h[0], HYMN, directionOf(c.kind));
        for (const x of h) {
          expect(x).toBeGreaterThanOrEqual(low);
          expect(x).toBeLessThanOrEqual(high - HYMN.aHeadroom);
        }
      }
    });
  });
});

// Groundwork Task 6: the body's numbers come from the style (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2). Each case
// hands in a made-up style that differs from Hymn in one number, on draws Hymn reads another way.
describe('Groundwork Task 6: the body writes by the style handed in', () => {
  /**`I IV V I`: a body of three, the first phrase I IV and the second phrase V alone. */
  const W3 = written('C', 'I IV V I');
  /** `I iii7 vi7 IV V`: a body of four. */
  const W5 = written('C', 'I iii7 vi7 IV V');
  const WALK: IdeaCells = { busy: 'walk', plain: 'long-short-short' };
  // The kind draws under Hymn: up under 0.35, again from 0.5 to 0.75.
  const UP = 0.1;
  const AGAIN = 0.6;
  const SEEDS = Array.from({ length: 100 }, (_, i) => `style:${i}`);

  it('writeBody: start odds of [0, 0, 1] start every idea on the root', () => {
    const rootOnly: TuneStyle = { ...HYMN, startOdds: [0, 0, 1] };
    // Under Hymn a first draw of 0.1 is the third.
    expect(writeBody(W3, HYMN, WALK, draws(0.1, UP)).first).toBe(E);
    expect(writeBody(W3, rootOnly, WALK, draws(0.1, UP)).first).toBe(C);
    for (const seed of SEEDS) expect(writeBody(W3, rootOnly, WALK, alea(seed)).first).toBe(C);
  });

  it('writeBody and writeIdea: kind odds of [0, 0, 0, 1] make every idea inverted', () => {
    const invertedOnly: TuneStyle = { ...HYMN, kindOdds: [0, 0, 0, 1] };
    expect(writeBody(W3, HYMN, WALK, draws(0.1, UP)).kind).toBe('up');
    expect(writeBody(W3, invertedOnly, WALK, draws(0.1, UP)).kind).toBe('inverted');
    for (const seed of SEEDS) {
      expect(writeBody(W5, invertedOnly, WALK, alea(seed)).kind).toBe('inverted');
      expect(writeIdea(W5, invertedOnly, WALK, alea(seed)).kind).toBe('inverted');
    }
  });

  it('writeBody: move odds of one step up make every drawn move of the figure a step up', () => {
    const upOnly: TuneStyle = { ...HYMN, moveOdds: [0, 0, 1, 0, 0] };
    // walk's figure: its first move a step against the direction (no draw), its other two drawn. Under Hymn a draw of
    // 0.1 is a step down.
    expect(writeBody(W3, HYMN, WALK, draws(0.1, UP, 0.1, 0.1)).plan.figure[1]).toBe(-1);
    expect(writeBody(W3, upOnly, WALK, draws(0.1, UP, 0.1, 0.1)).plan.figure).toEqual([-1, 1, 1]);
  });

  it('writeBody: leap steps of one and two shift a moved idea by them', () => {
    const near: TuneStyle = { ...HYMN, leapSteps: { fourth: 1, fifth: 2 } };
    // The start, the kind, the figure's two drawn moves, then the shift's draw: 0.1 is a fourth, 0.9 a fifth.
    const shift = (style: TuneStyle, draw: number) =>
      writeBody(W3, style, WALK, draws(0.1, UP, 0.5, 0.5, draw)).plan.shift;
    expect([shift(HYMN, 0.1), shift(HYMN, 0.9)]).toEqual([3, 4]);
    expect([shift(near, 0.1), shift(near, 0.9)]).toEqual([1, 2]);
  });

  it('writeBody: a moved figure keeps the fifth’s steps and one more under its window’s top, by the style', () => {
    const noLeap: TuneStyle = { ...HYMN, leapSteps: { fourth: 0, fifth: 0 } };
    const SKIP: IdeaCells = { busy: 'skip', plain: 'long-short-short' };
    // On I in C from G (the fifth, 0.6), moved up: A's window tops out at the G an octave over it. skip's six notes:
    // a step down to F, then every drawn move a step up (0.5): G A B C. Hymn's figure keeps five steps under the top G,
    // so climbs no higher than B (the C is turned down); a fifth of no steps keeps one, and the C sounds.
    const peak = (style: TuneStyle) =>
      Math.max(
        ...writeBody(W3, style, SKIP, draws(0.6, UP, 0.5, 0.5, 0.5, 0.5))
          .notes.filter((n) => n.chord === 0)
          .map((n) => heightIn(n, framesOf(W3)))
      );
    expect(peak(HYMN)).toBe(11);
    expect(peak(noLeap)).toBe(12);
  });

  it('writeBody: leap odds of no fourth shift every moved idea a fifth', () => {
    const fifthOnly: TuneStyle = { ...HYMN, leapOdds: { fourth: 0 } };
    expect(writeBody(W3, HYMN, WALK, draws(0.1, UP, 0.5, 0.5, 0.1)).plan.shift).toBe(3);
    expect(writeBody(W3, fifthOnly, WALK, draws(0.1, UP, 0.5, 0.5, 0.1)).plan.shift).toBe(4);
  });

  it('writeBody: again-same odds of 1 start every again idea’s second half on the same note', () => {
    const alwaysSame: TuneStyle = { ...HYMN, againSameOdds: 1 };
    // The again start's draw follows the figure's two: 0.9 is over Hymn's half.
    expect(writeBody(W3, HYMN, WALK, draws(0.1, AGAIN, 0.5, 0.5, 0.9)).plan.sameNote).toBe(false);
    expect(writeBody(W3, alwaysSame, WALK, draws(0.1, AGAIN, 0.5, 0.5, 0.9)).plan.sameNote).toBe(true);
  });

  it('writeBody: vary odds of no last note vary an inner one whatever the draw', () => {
    const innerOnly: TuneStyle = { ...HYMN, varyOdds: { last: 0 } };
    // The variation's first draw: under 0.5 Hymn varies the last note, over it an inner one.
    const notes = (style: TuneStyle, draw: number) =>
      writeBody(W3, style, WALK, draws(0.1, UP, 0.5, 0.5, 0.5, draw, 0.5)).notes;
    expect(notes(HYMN, 0.2)).not.toEqual(notes(HYMN, 0.9));
    expect(notes(innerOnly, 0.2)).toEqual(notes(HYMN, 0.9));
  });

  it('ideaBody: a half close of 8 slots leaves the last 8 slots of the first phrase’s last chord empty', () => {
    const longClose: TuneStyle = { ...HYMN, halfCloseSlots: 8 };
    // I IV V I: the first phrase is I IV, so its last chord is IV (chord 1). walk is 4 4 4 4.
    const endsOnIV = (notes: readonly TuneNote[]) =>
      notes.filter((n) => n.chord === 1).map((n) => n.slot + n.slots);
    expect(Math.max(...endsOnIV(ideaBody(W3, HYMN, WALK, draws(0.1, UP))))).toBe(12);
    for (const seed of SEEDS) {
      const ends = endsOnIV(ideaBody(W3, longClose, WALK, alea(seed)));
      expect(ends.length).toBeGreaterThan(0);
      expect(Math.max(...ends)).toBeLessThanOrEqual(TUNE_SLOTS_PER_CHORD - 8);
    }
  });

  it('writeIdea: a span min of two keeps a try that spans two semitones', () => {
    const narrow: TuneStyle = { ...HYMN, spanMin: 2 };
    // I V in C, walk: G, moved up, a step down to F, F again, (G, dropped); the variation moves the last F up to G; home
    // on V is G. Span 2 (Task 5's flat try).
    const W = written('C', 'I V');
    const FLAT = [0.5, 0.1, 0.4, 0.4, 0.2, 0.5];
    expect(writeIdea(W, HYMN, WALK, draws(...FLAT)).redraws).toBeGreaterThan(0);
    const idea = writeIdea(W, narrow, WALK, draws(...FLAT));
    expect(idea.redraws).toBeUndefined();
    expect(idea.flat).toBeUndefined();
    expect(idea.notes).toEqual(ideaBody(W, narrow, WALK, draws(...FLAT)));
  });
});

// Groundwork Task 7: the window and the landing come from the style (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2).
describe('Groundwork Task 7: the window and the landing by the style handed in', () => {
  /** `I iii7 vi7 IV V`: a body of four. */
  const W5 = written('C', 'I iii7 vi7 IV V');
  const WALK: IdeaCells = { busy: 'walk', plain: 'long-short-short' };
  const SEEDS = Array.from({ length: 200 }, (_, i) => `window:${i}`);
  /** A window of 2 behind and 9 ahead: eleven semitones, where Hymn's is nineteen. */
  const narrow: TuneStyle = { ...HYMN, window: { behind: 2, ahead: 9 } };
  /** A headroom of 6 under the top of A's own window, where Hymn's is 2: a rising A's window is then 13 semitones. */
  const roomy: TuneStyle = { ...HYMN, aHeadroom: 6 };

  it('tuneWindow: a narrower window gives that window, either way', () => {
    expect(tuneWindow(40, HYMN, 'up')).toEqual({ low: 36, high: 55 });
    expect(tuneWindow(40, narrow, 'up')).toEqual({ low: 38, high: 49 });
    expect(tuneWindow(40, narrow, 'down')).toEqual({ low: 31, high: 42 });
  });

  it('writeBody: a tune window handed in as `tune` is the style’s window round the first note', () => {
    // The notes outside the narrow window, written out rather than read through tuneWindow: 2 behind and 9 ahead of
    // the first note.
    const outside = (style: TuneStyle) =>
      SEEDS.flatMap((seed) => {
        const { notes, kind, first } = writeBody(W5, style, WALK, alea(seed), undefined, 'tune');
        const [low, high] = directionOf(kind) === 'up' ? [first - 2, first + 9] : [first - 9, first + 2];
        return notes.map((n) => heightIn(n, framesOf(W5))).filter((h) => h < low || h > high);
      });
    // Under Hymn's window some notes leave it; under the narrow style none does.
    expect(outside(HYMN).length).toBeGreaterThan(0);
    expect(outside(narrow)).toEqual([]);
  });

  it('writeBody: A’s own window keeps the style’s headroom under its top', () => {
    // Rising ideas only: a falling one's top is its window's `behind` (4) over its first note, under a headroom of 6.
    const tops = (style: TuneStyle) =>
      SEEDS.flatMap((seed) => {
        const { notes, kind, first } = writeBody(W5, style, WALK, alea(seed));
        if (directionOf(kind) === 'down') return [];
        const { high } = tuneWindow(first, style, 'up');
        return [high - Math.max(...notes.map((n) => heightIn(n, framesOf(W5))))];
      });
    // Under Hymn some rising body climbs to within 6 of the top; under a headroom of 6 none does.
    expect(Math.min(...tops(HYMN))).toBeLessThan(6);
    expect(Math.min(...tops(roomy))).toBeGreaterThanOrEqual(6);
  });

  it('landingsOf: with no window handed in, home keeps the style’s headroom', () => {
    // I V I in C, before the C an octave up and the first note the C at 0: Hymn's window tops out at 13, so home is
    // the C at 12; a headroom of 6 tops it out at 9, so home is the C at 0.
    const w = written('C', 'I V I');
    const frames = framesOf(w);
    expect(heightIn(landingsOf(w, HYMN, 12, 0).home, frames)).toBe(12);
    expect(heightIn(landingsOf(w, roomy, 12, 0).home, frames)).toBe(0);
  });

  it('landingsOf: a made-up landingSlots lands both notes that long', () => {
    const short: TuneStyle = { ...HYMN, landingSlots: 4 };
    const w = written('C', 'I V I');
    expect(landingsOf(w, HYMN, 4).home.slots).toBe(8);
    const { home, air } = landingsOf(w, short, 4);
    expect([home.slots, air.slots]).toEqual([4, 4]);
  });
});

// Groundwork Task 8: writeTune takes the style, and a tune names it (docs/specs/AUDIO_OVERHAUL_GROUNDWORK.md §1.2, §5.1
// rows 2 and 3). The made-up style is the one the file's mock files beside Hymn.
describe('Groundwork Task 8: writeTune writes in the style handed in, and the tune names it', () => {
  const MADE_UP = TUNE_STYLES['made-up' as SongCharacter];
  /** `I iii7 vi7 IV V`: a body of four. */
  const W5 = written('C', 'I iii7 vi7 IV V');
  const FRAMES = framesOf(W5);
  const STREAMS = Array.from({ length: 200 }, (_, i) => `w${i}:song:opener:tune:verse`);
  const aFirstOf = (tune: Tune) => heightIn(tune.A.notes[0] ?? tune.A.landing.home, FRAMES);
  /** The made-up window round A's first note, written out rather than read through tuneWindow: 3 behind and 10 ahead
   *  of it, on A's direction. */
  const madeUpWindow = (tune: Tune) => {
    const first = aFirstOf(tune);
    return directionOf(tune.A.kind) === 'up'
      ? { low: first - 3, high: first + 10 }
      : { low: first - 10, high: first + 3 };
  };
  /** Every note of every tune in `style`, its landings counted, that leaves the made-up window. */
  const outside = (style: TuneStyle) =>
    STREAMS.flatMap((stream) => {
      const tune = writeTune(W5, style, stream);
      const { low, high } = madeUpWindow(tune);
      return [...sounded(tune.A), ...sounded(tune.B)]
        .map((note) => heightIn(note, FRAMES))
        .filter((h) => h < low || h > high);
    });

  it('a tune carries the id of the style it was written in', () => {
    expect(writeTune(W5, HYMN, STREAMS[0]).style).toBe('hymn');
    expect(writeTune(W5, MADE_UP, STREAMS[0]).style).toBe('made-up');
  });

  it('every tune in the made-up style sits inside its window, over 200 streams; Hymn’s leave it', () => {
    expect(outside(HYMN).length).toBeGreaterThan(0);
    expect(outside(MADE_UP)).toEqual([]);
  });

  it('every B in the made-up style is the swap, over 200 streams; Hymn’s are not all', () => {
    const swaps = (style: TuneStyle) =>
      STREAMS.filter((stream) => writeTune(W5, style, stream).B.swap === true).length;
    expect(swaps(HYMN)).toBeLessThan(STREAMS.length);
    expect(swaps(MADE_UP)).toBe(STREAMS.length);
  });

  it('the made-up style’s tunes draw only its cells and its family, over 200 streams', () => {
    for (const stream of STREAMS) {
      const tune = writeTune(W5, MADE_UP, stream);
      expect(tune.family).toBe('middle');
      for (const cell of [tune.A.cells.busy, tune.A.cells.plain, tune.B.cells.busy, tune.B.cells.plain]) {
        expect(MADE_UP.cells).toContain(cell);
      }
    }
  });

  // Listening board Task 8a: the readers are handed the style the tune was written in (no longer read by its id).
  it('tuneWindowOf reads the window of the style handed in, the one the tune was written in', () => {
    for (const stream of STREAMS.slice(0, 50)) {
      const tune = writeTune(W5, MADE_UP, stream);
      expect(tuneWindowOf(tune, MADE_UP, FRAMES)).toEqual(madeUpWindow(tune));
    }
  });

  /** Both landings of both ideas, their lengths in slots. */
  const landingSlotsOf = ({ A, B }: Tune) =>
    [A.landing.home, A.landing.air, B.landing.home, B.landing.air].map((note) => note.slots);

  it('writeTune lands both ideas by the style handed in', () => {
    expect(landingSlotsOf(writeTune(W5, HYMN, STREAMS[0]))).toEqual([8, 8, 8, 8]);
    expect(landingSlotsOf(writeTune(W5, MADE_UP, STREAMS[0]))).toEqual([4, 4, 4, 4]);
  });

  it('relanded lands by the style handed in, the one the tune was written in', () => {
    expect(landingSlotsOf(relanded(writeTune(W5, HYMN, STREAMS[0]), HYMN, W5))).toEqual([8, 8, 8, 8]);
    expect(landingSlotsOf(relanded(writeTune(W5, MADE_UP, STREAMS[0]), MADE_UP, W5))).toEqual([4, 4, 4, 4]);
  });
});

// Listening board Task 8a: a tune's readers take its style as an argument and read no table
// (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.1, §1.3). A candidate's tune still names Hymn, so a reader that looked
// its style up by its id would read the wrong window, or throw on an id the table lacks.
describe('Listening board Task 8a: relanded and tuneWindowOf read the style handed in', () => {
  /** A style no table holds, not even the file's mock: a window of 2 behind and 9 ahead (Hymn's is 4 and 15), landings
   *  of 4 slots (Hymn's 8), every B the swap so A keeps no headroom. */
  const UNFILED: TuneStyle = {
    ...HYMN,
    id: 'unfiled' as SongCharacter,
    window: { behind: 2, ahead: 9 },
    landingSlots: 4,
    bSwapOdds: 1,
  };
  const w = written('C', 'I vi7 IV V');
  const ended = written('C', 'I vi7 IV I');
  const frames = framesOf(ended);
  const STREAMS = Array.from({ length: 50 }, (_, i) => `unfiled:${i}`);
  const aFirstOf = (tune: Tune) => heightIn(tune.A.notes[0] ?? tune.A.landing.home, frames);

  it('relanded lands both ideas by landingsOf in the style handed in, in its window; the notes do not move', () => {
    for (const stream of STREAMS) {
      const tune = writeTune(w, UNFILED, stream);
      const again = relanded(tune, UNFILED, ended);
      // Every B is the swap, so A lands in the whole window too.
      const whole = tuneWindow(aFirstOf(tune), UNFILED, directionOf(tune.A.kind));
      for (const idea of ['A', 'B'] as const) {
        const { notes } = tune[idea];
        expect(again[idea].notes).toEqual(notes);
        const last = notes.at(-1)!;
        expect(again[idea].landing, stream).toEqual(
          landingsOf(ended, UNFILED, heightIn(last, frames), heightIn(notes[0], frames), whole)
        );
        expect(again[idea].landing.home.slots).toBe(4);
      }
    }
  });

  it('tuneWindowOf is tuneWindow round A’s first note in the style handed in, not Hymn’s', () => {
    for (const stream of STREAMS) {
      const tune = writeTune(w, UNFILED, stream);
      const direction = directionOf(tune.A.kind);
      expect(tuneWindowOf(tune, UNFILED, frames)).toEqual(tuneWindow(aFirstOf(tune), UNFILED, direction));
      expect(tuneWindowOf(tune, UNFILED, frames)).not.toEqual(tuneWindow(aFirstOf(tune), HYMN, direction));
    }
  });
});

import { describe, expect, it } from 'vitest';

import { coreTones, nearestCore, rungsBetween, stepRungs, tuneCells } from './tuneMaker';
import { KEYS, ROLES } from '../data/chordRoles';
import { TUNE_CELLS, TUNE_FORMS } from '../data/tuneTables';
import type { TuneCellName } from '../data/tuneTables';

// The tune maker (docs/specs/THE_SINGER.md §1.4 to §1.7, §5.1; plan docs/tasks/THE_SINGER.md Tasks 2 to 11). A height
// is semitones over C of the tune's octave 0, so C is 0, the G over it 7 and the C over that 12.

const C = 0;
const D = 2;
const E = 4;
const F = 5;
const G = 7;
const A = 9;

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
            const up = stepRungs(core, from, 1) - from;
            const down = from - stepRungs(core, from, -1);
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

describe('Task 2: the rungs', () => {
  const I = coreTones('I', 'C');
  const IV = coreTones('IV', 'C');

  it('one rung up from E on I in C is G and one down is D', () => {
    expect(stepRungs(I, E, 1)).toBe(G);
    expect(stepRungs(I, E, -1)).toBe(D);
  });

  it('one rung up from G is C, an octave higher; down from C is the G under it', () => {
    expect(stepRungs(I, G, 1)).toBe(12);
    expect(stepRungs(I, C, -1)).toBe(G - 12);
  });

  it('steps several rungs and none at 0', () => {
    expect(stepRungs(I, C, 2)).toBe(E);
    expect(stepRungs(I, C, 4)).toBe(12);
    expect(stepRungs(I, E, -2)).toBe(C);
    expect(stepRungs(I, E, 0)).toBe(E);
  });

  it('from a note off the ladder a rung is the next ladder note that way', () => {
    expect(stepRungs(I, F, 1)).toBe(G);
    expect(stepRungs(I, F, -1)).toBe(E);
  });

  it('the core tone of IV in C nearest E is F', () => {
    expect(nearestCore(IV, E)).toBe(F);
    expect(nearestCore(IV, E + 12)).toBe(F + 12);
  });

  it('a tie goes to the lower', () => {
    // I in C: C# (1) is a semitone from C and from D.
    expect(nearestCore(I, 1)).toBe(C);
    // IV in C: B (11) is two from A and one from the C over it; Bb (10) is one from A and two from C.
    expect(nearestCore(IV, 11)).toBe(12);
    expect(nearestCore(IV, 10)).toBe(A);
    // F (5) on I is one from E and two from G.
    expect(nearestCore(I, F)).toBe(E);
    // A note on the ladder is its own nearest.
    expect(nearestCore(I, G)).toBe(G);
  });

  it('the rungs between two notes, signed; a note off the chord counts from its nearest core tone', () => {
    expect(rungsBetween(I, C, E)).toBe(2);
    expect(rungsBetween(I, E, C)).toBe(-2);
    expect(rungsBetween(I, G, 12)).toBe(1);
    expect(rungsBetween(I, D, D + 12)).toBe(4);
    expect(rungsBetween(I, E, E)).toBe(0);
    // F reads as E (its nearest, the lower on a tie with G being two away): E to G is one rung.
    expect(rungsBetween(I, F, G)).toBe(1);
    // On IV in C, E reads as F: F to A is two rungs (F G A).
    expect(rungsBetween(IV, E, A)).toBe(2);
  });
});

describe('Task 2: tuneCells', () => {
  const CELLS = Object.keys(TUNE_CELLS) as TuneCellName[];
  const FAMILIES = Object.keys(TUNE_FORMS);
  const streams = Array.from({ length: 1000 }, (_, i) => `w${i}:song:opener:tune:chorus`);

  it('the same stream gives the same answer; another stream may give another', () => {
    expect(tuneCells('x:song:opener:tune:verse')).toEqual(tuneCells('x:song:opener:tune:verse'));
    const answers = new Set(streams.slice(0, 50).map((s) => JSON.stringify(tuneCells(s))));
    expect(answers.size).toBeGreaterThan(10);
  });

  it('A is none of `taken` and B is never A', () => {
    const taken: TuneCellName[] = ['walk', 'dotted'];
    for (const stream of streams) {
      const plain = tuneCells(stream);
      expect(plain.B).not.toBe(plain.A);
      const cells = tuneCells(stream, taken);
      expect(taken).not.toContain(cells.A);
      expect(cells.B).not.toBe(cells.A);
      expect(CELLS).toContain(cells.A);
      expect(CELLS).toContain(cells.B);
    }
  });

  it('takes three draws whatever `taken` holds: the family never moves, and B follows A alone', () => {
    const taken: TuneCellName[] = ['walk', 'lilt'];
    for (const stream of streams) {
      const plain = tuneCells(stream);
      const cells = tuneCells(stream, taken);
      expect(cells.family).toBe(plain.family);
      if (cells.A === plain.A) expect(cells.B).toBe(plain.B);
    }
  });

  it('each family comes about one time in four, and every cell is drawn for A and for B', () => {
    const counts = new Map<string, number>();
    const seenA = new Set<string>();
    const seenB = new Set<string>();
    for (const stream of streams) {
      const { family, A, B } = tuneCells(stream);
      counts.set(family, (counts.get(family) ?? 0) + 1);
      seenA.add(A);
      seenB.add(B);
    }
    for (const family of FAMILIES) {
      expect(counts.get(family) ?? 0).toBeGreaterThan(200);
      expect(counts.get(family) ?? 0).toBeLessThan(300);
    }
    expect(seenA.size).toBe(10);
    expect(seenB.size).toBe(10);
  });
});

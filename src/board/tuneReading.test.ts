// Run under jsdom, the page's environment: the board imports tuneSweep.ts, and this test is where a harness-only
// import would show (the plan's risk table).
import { describe, expect, it } from 'vitest';
import { tuneReading } from './tuneReading';
import { chordOf } from '../engine/songWalks';
import { writeTune } from '../engine/tuneMaker';
import type { Idea, Tune, TuneNote } from '../engine/tuneMaker';
import type { TuneSection } from '../engine/tuneBars';
import { readIdea, tuneRow } from '../systems/tuneSweep';
import { TUNE_STYLES } from '../data/tuneStyles';
import type { TuneStyle } from '../data/tuneStyles';
import type { BuiltChord, Written } from '../types/song';

// What a tune did (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.5; plan Task 15), read off the tune itself.

const WRITTEN: Written = { key: 'C', roles: ['I', 'vi7', 'IV', 'V'] };
const chords: BuiltChord[] = [];
WRITTEN.roles.forEach((role, i) => chords.push(chordOf(role, WRITTEN.key, 2, chords[i - 1])));
const SECTION: TuneSection = { written: WRITTEN, chords, colours: 2 };

/** A note on paper: chord, slot, slots, its degree in the chord's step scale and its octave, the name's own. On I in C
 *  the degrees run C D E F G A B; on vi7 A B C D E F G; on IV F G A B C D E; on V G A B C D E F. */
const at = (chord: number, slot: number, degree: number, octave: number, slots = 4): TuneNote => ({
  chord,
  slot,
  slots,
  tone: { degree, octave },
});

/** A, moved up, read four octaves up (its first note, E0, sits in octave 4):
 *  I: E D E G (a step down, a step up, a skip up); vi7: G G A G (a repeat, a step up, a step down);
 *  IV: A C A C (three skips), C5 reached twice, first on slot 4; V: home G4 (the key's fifth), in the air A4 (V's
 *  ninth, a colour). Lowest D4, highest C5: a span of 10. The second phrase (IV) starts on A, three steps over the
 *  figure's E, a step and two semitones from the G before it. */
const HAND_A: Idea = {
  cells: { busy: 'walk', plain: 'turn' },
  kind: 'up',
  notes: [
    at(0, 0, 2, 0),
    at(0, 4, 1, 0),
    at(0, 8, 2, 0),
    at(0, 12, 4, 0),
    at(1, 0, 6, 0),
    at(1, 4, 6, 0),
    at(1, 8, 0, 0),
    at(1, 12, 6, 0),
    at(2, 0, 2, 0),
    at(2, 4, 4, 1),
    at(2, 8, 2, 0),
    at(2, 12, 4, 1),
  ],
  landing: { home: at(3, 0, 0, 0, 8), air: at(3, 0, 1, 0, 8) },
};

/** B, its own figure played again, all steps: I: G F G A; vi7: A G A; IV: A G A B; V: home G4, in the air D5 (V's
 *  fifth), its highest note, so its peak is the landing's place. */
const HAND_B: Idea = {
  cells: { busy: 'dotted', plain: 'lilt' },
  kind: 'again',
  notes: [
    at(0, 0, 4, 0),
    at(0, 4, 3, 0),
    at(0, 8, 4, 0),
    at(0, 12, 5, 0),
    at(1, 0, 0, 0),
    at(1, 4, 6, 0),
    at(1, 8, 0, 0),
    at(2, 0, 2, 0),
    at(2, 4, 1, 0),
    at(2, 8, 2, 0),
    at(2, 12, 3, 0),
  ],
  landing: { home: at(3, 0, 0, 0, 8), air: at(3, 0, 4, 1, 8) },
};

const HAND: Tune = { style: 'hymn', family: 'answer', A: HAND_A, B: HAND_B };

describe('tuneReading', () => {
  describe('on a hand-made tune of known notes', () => {
    const reading = tuneReading('chorus', HAND, SECTION);

    it('reads the family', () => {
      expect(reading.family).toBe('answer');
    });

    it("reads A's cells, kind and moves by size", () => {
      expect(reading.A.cells).toEqual({ busy: 'walk', plain: 'turn' });
      expect(reading.A.kind).toBe('up');
      expect(reading.A.moves).toEqual({ step: 4, repeat: 1, skip: 4, wider: 0 });
    });

    it("reads A's span, its lowest and highest note", () => {
      expect(reading.A.span).toBe(10);
      expect(reading.A.lowest).toBe('D4');
      expect(reading.A.highest).toBe('C5');
    });

    it('puts the peak on the first of two highest notes', () => {
      expect(reading.A.peak).toEqual({ chord: 2, slot: 4 });
    });

    it("reads both landings' tones", () => {
      expect(reading.A.landings).toEqual({ home: 'fifth', air: 'colour' });
      expect(reading.B.landings).toEqual({ home: 'fifth', air: 'fifth' });
    });

    it("reads the second phrase's heard leap and shift", () => {
      expect(reading.A.heardLeap).toEqual({ steps: 1, semitones: 2 });
      expect(reading.A.shift).toBe(3);
    });

    it("reads B as B, apart from A: its moves, and its peak on the air landing's place", () => {
      expect(reading.B.cells).toEqual({ busy: 'dotted', plain: 'lilt' });
      expect(reading.B.moves).toEqual({ step: 8, repeat: 0, skip: 0, wider: 0 });
      expect(reading.B.peak).toEqual({ chord: 3, slot: 0 });
      expect(reading.B.highest).toBe('D5');
    });

    it("hands back each idea's chords and their eight positions, as the row reads them", () => {
      const row = tuneRow('chorus', HAND, SECTION);
      expect(reading.A.chords).toEqual(row.ideas.A.chords);
      expect(reading.B.chords).toEqual(row.ideas.B.chords);
      expect(reading.A.chords.every((chord) => chord.positions.length === 8)).toBe(true);
    });

    it("carries all of readIdea's reading of each idea, its variation and again start included", () => {
      const row = tuneRow('chorus', HAND, SECTION);
      expect(reading.A).toMatchObject({ ...readIdea(row, 'A') });
      expect(reading.B).toMatchObject({ ...readIdea(row, 'B') });
      expect('againStart' in reading.B).toBe(true);
    });

    it('leaves out a place the tune has none of', () => {
      for (const key of ['flat', 'low', 'redraws', 'swap', 'againStart'] as const) {
        expect(key in reading.A).toBe(false);
      }
    });

    it('is plain JSON', () => {
      expect(JSON.parse(JSON.stringify(reading))).toStrictEqual(reading);
    });
  });

  it("carries an idea's flat, low and redraws where the tune has them", () => {
    const kept: Tune = { ...HAND, B: { ...HAND_B, flat: true, low: true, redraws: 20 } };
    const reading = tuneReading('chorus', kept, SECTION);
    expect(reading.B).toMatchObject({ flat: true, low: true, redraws: 20 });
    expect('flat' in reading.A).toBe(false);
  });

  it('reads no heard leap, shift or variation in an idea with no body', () => {
    const bare: Tune = { ...HAND, A: { ...HAND_A, notes: [] } };
    const { A } = tuneReading('chorus', bare, SECTION);
    expect(A.moves).toEqual({ step: 0, repeat: 0, skip: 0, wider: 0 });
    for (const key of ['heardLeap', 'shift', 'againStart', 'variation'] as const) {
      expect(key in A).toBe(false);
    }
  });

  describe('on a tune written from a style whose B is always the swap', () => {
    const style: TuneStyle = { ...TUNE_STYLES.hymn, bSwapOdds: 1 };
    const tune = writeTune(WRITTEN, style, 'board:test:swap');
    const reading = tuneReading('chorus', tune, SECTION);

    it("marks B the swap, with A's cells, and A not", () => {
      expect(reading.B.swap).toBe(true);
      expect(reading.B.cells).toEqual(reading.A.cells);
      expect('swap' in reading.A).toBe(false);
    });

    it("carries readIdea's reading of each idea, the swap's variation included", () => {
      const row = tuneRow('chorus', tune, SECTION);
      expect(reading.A).toMatchObject({ ...readIdea(row, 'A') });
      expect(reading.B).toMatchObject({ ...readIdea(row, 'B') });
      expect('variation' in reading.B).toBe(true);
    });

    it('is plain JSON', () => {
      expect(JSON.parse(JSON.stringify(reading))).toStrictEqual(reading);
    });
  });
});

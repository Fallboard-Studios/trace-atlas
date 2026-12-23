import { describe, expect, it } from 'vitest';
import { chordLengths, chordPlaceIn, counterBar, holdsIn, placeIn, tuneBar } from './tuneBars';
import type { TuneSection } from './tuneBars';
import { directionOf, framesOf, heightOf, tuneWindow, writeTune } from './tuneMaker';
import type { Tune } from './tuneMaker';
import { chordOf } from './songWalks';
import { TUNE_STYLES, type TuneStyle } from '../data/tuneStyles';
import type { BuiltChord, SongCharacter, Written } from '../types/song';

// Where a measure falls in a laid section when its chords are of different lengths (AUDIO_OVERHAUL_GROUNDWORK §1.6;
// the plan's Task 18). A chord is `lengths[c]` holds long, one where no length is written.

const HOLDS = [1, 2, 4] as const;
const START = 7;

/** A section of `count` chords, with `lengths` written on its progression where given. */
const sectionOf = (count: number, lengths?: readonly number[]) => {
  const written: Written = { key: 'A', roles: Array.from({ length: count }, () => 'I') };
  return {
    chords: Array.from({ length: count }, (_, c) => `chord ${c}`),
    written: lengths ? { ...written, lengths } : written,
  };
};

/** The oracle: every bar of one pass, laid out chord by chord, each chord's bars counted from its own first. */
const passOf = (lengths: readonly number[], hold: number) =>
  lengths.flatMap((length, chord) => Array.from({ length: length * hold }, (_, bar) => ({ chord, bar })));

describe('chordLengths and holdsIn (§1.6)', () => {
  it('reads the written lengths, and sums them to the holds in a pass', () => {
    expect(chordLengths(sectionOf(3, [2, 1, 1]))).toEqual([2, 1, 1]);
    expect(holdsIn(sectionOf(3, [2, 1, 1]))).toBe(4);
    expect(chordLengths(sectionOf(2, [4, 1]))).toEqual([4, 1]);
    expect(holdsIn(sectionOf(2, [4, 1]))).toBe(5);
  });

  it('counts a chord one hold where no length is written: on the progression, or no progression at all', () => {
    expect(chordLengths(sectionOf(3))).toEqual([1, 1, 1]);
    expect(holdsIn(sectionOf(3))).toBe(3);
    expect(holdsIn({ chords: ['a', 'b', 'c', 'd'] })).toBe(4);
  });
});

describe('placeIn (§1.6): the chord a measure plays and the bar inside it', () => {
  for (const lengths of [[2, 1, 1], [4, 1]]) {
    for (const hold of HOLDS) {
      it(`with lengths [${lengths}] at a hold of ${hold}, on every measure of two passes`, () => {
        const section = sectionOf(lengths.length, lengths);
        const pass = passOf(lengths, hold);
        for (let m = 0; m < 2 * pass.length; m += 1) {
          expect(placeIn(section, { start: START, hold }, START + m), `bar ${m}`).toEqual(pass[m % pass.length]);
        }
      });
    }
  }

  it('with [2, 1, 1] at a hold of 2: chord 0 for four bars, then chords 1 and 2 for two each, then round again', () => {
    const section = sectionOf(3, [2, 1, 1]);
    const at = (m: number) => placeIn(section, { start: START, hold: 2 }, START + m);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(at)).toEqual([
      { chord: 0, bar: 0 },
      { chord: 0, bar: 1 },
      { chord: 0, bar: 2 },
      { chord: 0, bar: 3 },
      { chord: 1, bar: 0 },
      { chord: 1, bar: 1 },
      { chord: 2, bar: 0 },
      { chord: 2, bar: 1 },
      { chord: 0, bar: 0 },
    ]);
  });

  it('with no lengths gives what [1, 1, …] gives, on every measure of two passes at every hold', () => {
    const ones = sectionOf(4, [1, 1, 1, 1]);
    for (const hold of HOLDS) {
      for (let m = 0; m < 2 * 4 * hold; m += 1) {
        const want = placeIn(ones, { start: START, hold }, START + m);
        expect(placeIn(sectionOf(4), { start: START, hold }, START + m), `hold ${hold}, bar ${m}`).toEqual(want);
        expect(placeIn({ chords: ['a', 'b', 'c', 'd'] }, { start: START, hold }, START + m)).toEqual(want);
      }
    }
  });

  it('before the section s first bar, its first chord, bar 0', () => {
    const section = sectionOf(3, [2, 1, 1]);
    for (const hold of HOLDS) {
      expect(placeIn(section, { start: START, hold }, START - 1)).toEqual({ chord: 0, bar: 0 });
      expect(placeIn(section, { start: START, hold }, 0)).toEqual({ chord: 0, bar: 0 });
    }
  });

  it('chordPlaceIn is its chord', () => {
    const section = sectionOf(2, [4, 1]);
    for (const hold of HOLDS) {
      for (let m = -1; m < 2 * 5 * hold; m += 1) {
        expect(chordPlaceIn(section, { start: START, hold }, START + m)).toBe(
          placeIn(section, { start: START, hold }, START + m).chord
        );
      }
    }
  });
});

// Listening board Task 8a: a tune sits in a singer's range by the window of the style handed in, not the style its id
// names (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.1, §1.3). Every tune here names Hymn.
describe('Listening board Task 8a: tuneBar and counterBar place a tune by the style handed in', () => {
  const HYMN = TUNE_STYLES.hymn;
  /** A window of exactly two octaves on A's way (Hymn's is nineteen semitones round A's first note), so it spans three
   *  octave numbers whatever A's first note: a range of three octaves holds it on one shift alone, the one that puts its
   *  low end on the range's floor. In no table. */
  const WIDE: TuneStyle = { ...HYMN, id: 'wide' as SongCharacter, window: { behind: 0, ahead: 24 } };
  /** WIDE's window and nothing else of it: other cells, landings and odds, and another id. */
  const WIDE_TWIN: TuneStyle = {
    ...HYMN,
    id: 'wide-twin' as SongCharacter,
    cells: ['push', 'skip'],
    landingSlots: 4,
    bSwapOdds: 1,
    window: WIDE.window,
  };
  const RANGE = [3, 5] as const;
  const w: Written = { key: 'C', roles: ['I', 'vi7', 'IV', 'V'] };
  const chords: BuiltChord[] = [];
  w.roles.forEach((role, i) => chords.push(chordOf(role, w.key, 2, chords[i - 1])));
  const section: TuneSection = { written: w, chords, colours: 2 };
  const frames = framesOf(w);
  const tunes = Array.from({ length: 40 }, (_, i) => writeTune(w, HYMN, `wide:${i}`));
  /** Every event of a pass at a hold of 1: `bar` for each chord in turn. */
  const passOf = (bar: (chord: number) => ReturnType<typeof tuneBar>) => w.roles.map((_, chord) => bar(chord));
  const at = (chord: number) => ({ chord, bar: 0, hold: 1 }) as const;
  /** The one shift WIDE's window takes in RANGE: its low end's octave onto the range's floor. */
  const wideShift = (tune: Tune) => {
    const first = tune.A.notes[0] ?? tune.A.landing.home;
    const { low } = tuneWindow(heightOf(first, frames[first.chord]), WIDE, directionOf(tune.A.kind));
    return RANGE[0] - Math.floor(low / 12);
  };

  it('tuneBar with a singer moves every note by the shift the handed style’s window asks for', () => {
    for (const tune of tunes) {
      for (const letter of ['A', 'b']) {
        const shift = wideShift(tune);
        const paper = passOf((chord) => tuneBar(tune, WIDE, letter, section, at(chord)));
        const placed = passOf((chord) => tuneBar(tune, WIDE, letter, section, at(chord), { range: RANGE }));
        expect(placed).toEqual(
          paper.map((bar) =>
            bar.map((e) => ({ ...e, octave: Math.min(RANGE[1], Math.max(RANGE[0], e.octave + shift)) }))
          )
        );
      }
    }
  });

  it('tuneBar and counterBar read the window alone, and a window other than Hymn’s places some tune otherwise', () => {
    let differs = 0;
    for (const tune of tunes) {
      const sung = (style: TuneStyle) =>
        passOf((chord) => tuneBar(tune, style, 'A', section, at(chord), { range: RANGE }));
      const counter = (style: TuneStyle) =>
        passOf((chord) => counterBar(tune, style, 'A', section, at(chord), RANGE, 9));
      expect(sung(WIDE_TWIN)).toEqual(sung(WIDE));
      expect(counter(WIDE_TWIN)).toEqual(counter(WIDE));
      if (
        JSON.stringify(sung(WIDE)) !== JSON.stringify(sung(HYMN)) &&
        JSON.stringify(counter(WIDE)) !== JSON.stringify(counter(HYMN))
      ) {
        differs += 1;
      }
    }
    expect(differs).toBeGreaterThan(0);
  });
});

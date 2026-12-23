import { describe, expect, it } from 'vitest';
import { boardExport, exportFileName, type BoardExportInput } from './boardExport';
import { markKey, type BoardMarks, type MarkEntry, type MarkWhere } from './boardMarks';
import { candidatesOf } from './boardRound';
import { HYMN_01 } from './rounds/hymn-01';
import type { TuneIdeaReading, TuneReading } from './tuneReading';

// The export's object and file name (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7; plan Task 17).

const CANDIDATES = candidatesOf(HYMN_01, { worldKey: 'kr1nd4ra-key', place: 1, type: 'chorus' });

/** An idea's reading, made up: `span` tells one candidate's from another's. */
function idea(span: number): TuneIdeaReading {
  return {
    cells: { busy: 'run-up', plain: 'walk' },
    kind: 'up',
    moves: { step: 9, repeat: 1, skip: 2, wider: 0 },
    span,
    lowest: 'E4',
    highest: 'C#5',
    peak: { chord: 2, slot: 4 },
    landings: { home: 'tonic', air: 'fifth' },
    chords: [{ name: 'C', positions: [{ kind: 'note', note: 'E4' }, { kind: 'held' }, { kind: 'rest' }] }],
  };
}

/** Candidate `n`'s made-up reading: its ideas' spans are `n` and `n + 10`. */
function reading(n: number): TuneReading {
  return { family: 'answer', A: idea(n), B: { ...idea(n + 10), swap: true } };
}

const READINGS = CANDIDATES.map((candidate) => reading(candidate.number));

const INPUT_BASE = {
  world: { seed: 'kr1nd4ra', x: 12, y: 68, theme: 'classic', worldKey: 'kr1nd4ra-key' },
  song: 1,
  section: { index: 3, type: 'chorus', written: 'A:I-V-vi-IV', passes: 2, hold: 2 },
  round: HYMN_01,
  candidates: CANDIDATES,
  readings: READINGS,
  exportedAt: new Date('2026-12-22T10:04:00.000Z'),
} as const satisfies Omit<BoardExportInput, 'marks'>;

/** Where candidate `number` of INPUT_BASE's world, song, type and round is marked. */
function whereOf(number: number): MarkWhere {
  return { seed: 'kr1nd4ra', x: 12, y: 68, theme: 'classic', song: 1, type: 'chorus', style: 'hymn', round: 1, number };
}

/** Three marked (2 keep with a note, 5 bin, 8 love), and one noted with no mark (6). */
const MARKS: BoardMarks = {
  [markKey(whereOf(2))]: { mark: 'keep', note: 'the second half drags' },
  [markKey(whereOf(5))]: { mark: 'bin' },
  [markKey(whereOf(8))]: { mark: 'love' },
  [markKey(whereOf(6))]: { note: 'try it slower' },
};

const INPUT: BoardExportInput = { ...INPUT_BASE, marks: MARKS };

describe('boardExport', () => {
  it('holds the world, song, section, style and round as §1.7 names them', () => {
    const out = boardExport(INPUT);
    expect(out.version).toBe(1);
    expect(out.exportedAt).toBe('2026-12-22T10:04:00.000Z');
    expect(out.world).toEqual({ seed: 'kr1nd4ra', x: 12, y: 68, theme: 'classic', worldKey: 'kr1nd4ra-key' });
    expect(out.song).toBe(1);
    expect(out.section).toEqual({ index: 3, type: 'chorus', written: 'A:I-V-vi-IV', passes: 2, hold: 2 });
    expect(out.style).toBe('hymn');
    expect(out.round).toBe(1);
    expect(Object.keys(out)).toEqual([
      'version',
      'exportedAt',
      'world',
      'song',
      'section',
      'style',
      'round',
      'candidates',
    ]);
  });

  it('holds all eight candidates in order, the unmarked ones too', () => {
    const out = boardExport(INPUT);
    expect(out.candidates.map((candidate) => candidate.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('gives each candidate its number, stream, dials, style, reading and faults', () => {
    const out = boardExport(INPUT);
    out.candidates.forEach((candidate, i) => {
      const source = CANDIDATES[i];
      expect(candidate.number).toBe(source.number);
      expect(candidate.stream).toBe(source.stream);
      expect(candidate.dials).toEqual(source.dials);
      expect(candidate.style).toEqual(source.style);
      expect(candidate.reading).toEqual(reading(source.number));
      expect(candidate.faults).toEqual(source.faults);
    });
  });

  it('marks the first alone as the centre', () => {
    const [first, ...rest] = boardExport(INPUT).candidates;
    expect(first.centre).toBe(true);
    for (const candidate of rest) expect(candidate).not.toHaveProperty('centre');
  });

  it("holds only the dials the round moves, each candidate's own", () => {
    const out = boardExport(INPUT);
    const moved = Object.keys(HYMN_01.dials).sort();
    for (const candidate of out.candidates) expect(Object.keys(candidate.dials).sort()).toEqual(moved);
    expect(out.candidates[1].dials).not.toEqual(out.candidates[0].dials);
    expect(out.candidates[1].dials).toEqual(CANDIDATES[1].dials);
  });

  it('gives the three marked their verdict and the other five none', () => {
    const out = boardExport(INPUT);
    const verdicts = out.candidates.map((candidate) => candidate.verdict);
    expect(verdicts).toEqual([undefined, 'keep', undefined, undefined, 'bin', undefined, undefined, 'love']);
    for (const number of [1, 3, 4, 6, 7]) {
      expect(out.candidates[number - 1]).not.toHaveProperty('verdict');
    }
  });

  it('keeps a note beside a mark and without one, and none where there is none', () => {
    const out = boardExport(INPUT);
    expect(out.candidates[1].note).toBe('the second half drags');
    expect(out.candidates[5].note).toBe('try it slower');
    for (const number of [1, 3, 4, 5, 7, 8]) {
      expect(out.candidates[number - 1]).not.toHaveProperty('note');
    }
  });

  it("reads no other world's, theme's, song's, type's or round's marks", () => {
    const elsewhere: Partial<MarkWhere>[] = [
      { seed: 'other' },
      { x: 13 },
      { y: 69 },
      { theme: 'trench' },
      { song: 2 },
      { type: 'verse' },
      { round: 2 },
    ];
    const entry: MarkEntry = { mark: 'love', note: 'elsewhere' };
    const marks: BoardMarks = Object.fromEntries(
      elsewhere.map((part) => [markKey({ ...whereOf(3), ...part }), entry])
    );
    const out = boardExport({ ...INPUT_BASE, marks });
    for (const candidate of out.candidates) {
      expect(candidate).not.toHaveProperty('verdict');
      expect(candidate).not.toHaveProperty('note');
    }
  });

  it("reads the marks of the world, theme, song and type it is given, not only the first's", () => {
    const where: MarkWhere = { ...whereOf(4), seed: 'other', x: 3, y: 9, theme: 'trench', song: 2, type: 'verse' };
    const out = boardExport({
      ...INPUT_BASE,
      world: { seed: 'other', x: 3, y: 9, theme: 'trench', worldKey: 'other-key' },
      song: 2,
      section: { ...INPUT_BASE.section, type: 'verse' },
      marks: { [markKey(where)]: { mark: 'keep', note: 'here' } },
    });
    expect(out.candidates[3].verdict).toBe('keep');
    expect(out.candidates[3].note).toBe('here');
  });

  it('leaves the reading out of a candidate that has none', () => {
    const readings = READINGS.map((one, i) => (i === 4 ? undefined : one));
    const out = boardExport({ ...INPUT, readings });
    expect(out.candidates[4]).not.toHaveProperty('reading');
    expect(out.candidates[3].reading).toEqual(reading(4));
  });

  it('is plain JSON', () => {
    const out = boardExport(INPUT);
    expect(JSON.parse(JSON.stringify(out))).toStrictEqual(out);
  });
});

describe('exportFileName', () => {
  it('names the style, round, world, theme, song and type', () => {
    expect(exportFileName(INPUT)).toBe('tune-board-hymn-1-kr1nd4ra-12-68-classic-song1-chorus.json');
  });

  it('names another theme under another theme', () => {
    const input: BoardExportInput = { ...INPUT, world: { ...INPUT.world, theme: 'trench' } };
    expect(exportFileName(input)).toBe('tune-board-hymn-1-kr1nd4ra-12-68-trench-song1-chorus.json');
  });

  it('names another song, type and round', () => {
    const input: BoardExportInput = {
      ...INPUT,
      song: 3,
      section: { ...INPUT.section, type: 'verse' },
      round: { ...HYMN_01, round: 2 },
    };
    expect(exportFileName(input)).toBe('tune-board-hymn-2-kr1nd4ra-12-68-classic-song3-verse.json');
  });
});

import { describe, expect, it } from 'vitest';
import {
  BOARD_MARKS_KEY,
  markKey,
  readMarks,
  setMark,
  setNote,
  type MarkStorage,
  type MarkWhere,
} from './boardMarks';
import { STORAGE_KEY } from '../utils/sessionStorageEngine';
import type { SongCharacter } from '../types/song';

// Marks and notes (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7; plan Task 16), through a fake storage.

/** A storage that keeps its items in a map and remembers every key it was written under. */
function fakeStorage(items: Record<string, string> = {}): MarkStorage & { written: string[] } {
  const map = new Map(Object.entries(items));
  const written: string[] = [];
  return {
    written,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      written.push(key);
      map.set(key, value);
    },
  };
}

const WHERE: MarkWhere = {
  seed: 'kr1nd4ra',
  x: 12,
  y: 68,
  theme: 'classic',
  song: 1,
  type: 'chorus',
  style: 'hymn',
  round: 1,
  number: 3,
};

describe('a mark', () => {
  it('set is read back', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep' });
  });

  it('set again is cleared', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'love');
    setMark(storage, WHERE, 'love');
    expect(readMarks(storage)[markKey(WHERE)]).toBeUndefined();
  });

  it('of a different kind replaces it', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    setMark(storage, WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'bin' });
  });

  it('hands back the marks as they now stand', () => {
    const storage = fakeStorage();
    expect(setMark(storage, WHERE, 'keep')).toEqual(readMarks(storage));
    expect(setMark(storage, WHERE, 'keep')).toEqual({});
  });
});

describe('a note', () => {
  it('is kept without a mark', () => {
    const storage = fakeStorage();
    setNote(storage, WHERE, 'the second half drags');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ note: 'the second half drags' });
  });

  it('is kept beside a mark, and the mark beside it', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    setNote(storage, WHERE, 'lifts');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep', note: 'lifts' });
    setMark(storage, WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'bin', note: 'lifts' });
    setMark(storage, WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ note: 'lifts' });
  });

  it('emptied is gone, and a candidate with neither mark nor note is gone', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    setNote(storage, WHERE, 'lifts');
    setNote(storage, WHERE, '');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep' });
    setMark(storage, WHERE, 'keep');
    expect(readMarks(storage)).toEqual({});
  });

  it('hands back the marks as they now stand', () => {
    const storage = fakeStorage();
    expect(setNote(storage, WHERE, 'lifts')).toEqual(readMarks(storage));
  });
});

describe('the key', () => {
  const others: [string, MarkWhere][] = [
    ['another seed', { ...WHERE, seed: 'other' }],
    ['another x', { ...WHERE, x: 13 }],
    ['another y', { ...WHERE, y: 69 }],
    ['another theme', { ...WHERE, theme: 'trench' }],
    ['another song', { ...WHERE, song: 2 }],
    ['another type', { ...WHERE, type: 'verse' }],
    // Hymn is the one style today: a style that does not exist yet stands in for the next.
    ['another style', { ...WHERE, style: 'ballad' as SongCharacter }],
    ['another round', { ...WHERE, round: 2 }],
    ['another candidate', { ...WHERE, number: 4 }],
  ];

  it.each(others)('of %s is not read as this one', (_, other) => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    setNote(storage, other, 'theirs');
    const marks = readMarks(storage);
    expect(marks[markKey(WHERE)]).toEqual({ mark: 'keep' });
    expect(marks[markKey(other)]).toEqual({ note: 'theirs' });
    expect(markKey(other)).not.toBe(markKey(WHERE));
  });
});

describe('a reload', () => {
  it('shows the marks and notes', () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'love');
    setNote(storage, WHERE, 'this one');
    setNote(storage, { ...WHERE, number: 5 }, 'flat');
    const again = fakeStorage({ [BOARD_MARKS_KEY]: storage.getItem(BOARD_MARKS_KEY) ?? '' });
    expect(readMarks(again)).toEqual({
      [markKey(WHERE)]: { mark: 'love', note: 'this one' },
      [markKey({ ...WHERE, number: 5 })]: { note: 'flat' },
    });
  });
});

describe('the storage', () => {
  it("writes only the board's own key", () => {
    const storage = fakeStorage();
    setMark(storage, WHERE, 'keep');
    setNote(storage, WHERE, 'lifts');
    expect(BOARD_MARKS_KEY).toBe('trace-atlas.tune-board.v1');
    expect(storage.written).toEqual([BOARD_MARKS_KEY, BOARD_MARKS_KEY]);
    expect(storage.written).not.toContain(STORAGE_KEY);
  });

  it('keeps the other keys it holds as they were', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '{"saves":[]}' });
    setMark(storage, WHERE, 'keep');
    expect(storage.getItem(STORAGE_KEY)).toBe('{"saves":[]}');
  });

  it.each([
    ['nothing stored', undefined],
    ['text that is not JSON', '{not json'],
    ['JSON null', 'null'],
    ['a number', '7'],
    ['a list', '[1,2]'],
  ])('reads %s as no marks', (_, text) => {
    const storage = fakeStorage(text === undefined ? {} : { [BOARD_MARKS_KEY]: text });
    expect(readMarks(storage)).toEqual({});
  });

  it('drops an entry it cannot read, and keeps the rest', () => {
    const good = markKey(WHERE);
    const storage = fakeStorage({
      [BOARD_MARKS_KEY]: JSON.stringify({
        [good]: { mark: 'keep', note: 'lifts' },
        a: 5,
        b: null,
        c: { mark: 'maybe' },
        d: { note: 9 },
        e: { mark: 'bin', note: 9 },
      }),
    });
    expect(readMarks(storage)).toEqual({ [good]: { mark: 'keep', note: 'lifts' }, e: { mark: 'bin' } });
  });

  it('marks over broken stored text without throwing', () => {
    const storage = fakeStorage({ [BOARD_MARKS_KEY]: '{not json' });
    expect(() => setMark(storage, WHERE, 'keep')).not.toThrow();
    expect(readMarks(storage)).toEqual({ [markKey(WHERE)]: { mark: 'keep' } });
  });

  it('never throws when the storage itself does', () => {
    const broken: MarkStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readMarks(broken)).toEqual({});
    expect(setMark(broken, WHERE, 'keep')).toEqual({ [markKey(WHERE)]: { mark: 'keep' } });
    expect(setNote(broken, WHERE, 'lifts')).toEqual({ [markKey(WHERE)]: { note: 'lifts' } });
  });
});

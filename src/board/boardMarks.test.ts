import { describe, expect, it } from 'vitest';
import {
  BOARD_MARKS_KEY,
  markKey,
  readMarks,
  setMark,
  setNote,
  type BoardMarks,
  type Mark,
  type MarkStorage,
  type MarkWhere,
} from './boardMarks';
import { STORAGE_KEY } from '../utils/sessionStorageEngine';
import type { SongCharacter } from '../types/song';

// Marks and notes (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7; plan Tasks 16 and 21a), through a fake storage.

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

/** The board as it uses the marks (plan Task 21a): read once on a page load, then each mark and note worked out over
 *  the marks the last call handed back. */
function board(storage: MarkStorage) {
  let marks: BoardMarks = readMarks(storage);
  return {
    mark: (where: MarkWhere, mark: Mark) => (marks = setMark(storage, marks, where, mark)),
    note: (where: MarkWhere, note: string) => (marks = setNote(storage, marks, where, note)),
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
    board(storage).mark(WHERE, 'keep');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep' });
  });

  it('set again is cleared', () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'love');
    page.mark(WHERE, 'love');
    expect(readMarks(storage)[markKey(WHERE)]).toBeUndefined();
  });

  it('of a different kind replaces it', () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'keep');
    page.mark(WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'bin' });
  });

  it('hands back the marks as they now stand', () => {
    const storage = fakeStorage();
    const page = board(storage);
    expect(page.mark(WHERE, 'keep')).toEqual(readMarks(storage));
    expect(page.mark(WHERE, 'keep')).toEqual({});
  });
});

describe('a note', () => {
  it('is kept without a mark', () => {
    const storage = fakeStorage();
    board(storage).note(WHERE, 'the second half drags');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ note: 'the second half drags' });
  });

  it('is kept beside a mark, and the mark beside it', () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'keep');
    page.note(WHERE, 'lifts');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep', note: 'lifts' });
    page.mark(WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'bin', note: 'lifts' });
    page.mark(WHERE, 'bin');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ note: 'lifts' });
  });

  it('emptied is gone, and a candidate with neither mark nor note is gone', () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'keep');
    page.note(WHERE, 'lifts');
    page.note(WHERE, '');
    expect(readMarks(storage)[markKey(WHERE)]).toEqual({ mark: 'keep' });
    page.mark(WHERE, 'keep');
    expect(readMarks(storage)).toEqual({});
  });

  it('hands back the marks as they now stand', () => {
    const storage = fakeStorage();
    expect(board(storage).note(WHERE, 'lifts')).toEqual(readMarks(storage));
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
    const page = board(storage);
    page.mark(WHERE, 'keep');
    page.note(other, 'theirs');
    const marks = readMarks(storage);
    expect(marks[markKey(WHERE)]).toEqual({ mark: 'keep' });
    expect(marks[markKey(other)]).toEqual({ note: 'theirs' });
    expect(markKey(other)).not.toBe(markKey(WHERE));
  });
});

describe('a reload', () => {
  it('shows the marks and notes', () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'love');
    page.note(WHERE, 'this one');
    page.note({ ...WHERE, number: 5 }, 'flat');
    const again = fakeStorage({ [BOARD_MARKS_KEY]: storage.getItem(BOARD_MARKS_KEY) ?? '' });
    expect(readMarks(again)).toEqual({
      [markKey(WHERE)]: { mark: 'love', note: 'this one' },
      [markKey({ ...WHERE, number: 5 })]: { note: 'flat' },
    });
  });

  it('a page loaded over stored marks keeps them as it marks more', () => {
    const storage = fakeStorage();
    board(storage).mark(WHERE, 'keep');
    board(storage).note({ ...WHERE, number: 5 }, 'flat');
    expect(readMarks(storage)).toEqual({
      [markKey(WHERE)]: { mark: 'keep' },
      [markKey({ ...WHERE, number: 5 })]: { note: 'flat' },
    });
  });
});

describe('the marks handed in (plan Task 21a)', () => {
  it('are what a mark is worked out over, not the stored text', () => {
    const other = { ...WHERE, number: 6 };
    const storage = fakeStorage({
      [BOARD_MARKS_KEY]: JSON.stringify({ [markKey(other)]: { mark: 'bin' } }),
    });
    const handed: BoardMarks = { [markKey({ ...WHERE, number: 7 })]: { note: 'mine' } };
    const marks = setMark(storage, handed, WHERE, 'keep');
    const expected = {
      [markKey({ ...WHERE, number: 7 })]: { note: 'mine' },
      [markKey(WHERE)]: { mark: 'keep' },
    };
    expect(marks).toEqual(expected);
    // What is handed back is the board's own; what is stored is the stored marks with the one entry changed (plan Task
    // 21f), so another board's entry stays and the board's other entries are not written by this call.
    expect(readMarks(storage)).toEqual({
      [markKey(other)]: { mark: 'bin' },
      [markKey(WHERE)]: { mark: 'keep' },
    });
    expect(setNote(storage, handed, WHERE, 'lifts')).toEqual({
      [markKey({ ...WHERE, number: 7 })]: { note: 'mine' },
      [markKey(WHERE)]: { note: 'lifts' },
    });
  });

  it('a mark pressed again is cleared from the marks handed in', () => {
    const storage = fakeStorage();
    expect(
      setMark(storage, { [markKey(WHERE)]: { mark: 'love', note: 'a' } }, WHERE, 'love')
    ).toEqual({
      [markKey(WHERE)]: { note: 'a' },
    });
  });

  it('are not changed by the call', () => {
    const handed: BoardMarks = { [markKey(WHERE)]: { mark: 'keep' } };
    setMark(fakeStorage(), handed, WHERE, 'bin');
    setNote(fakeStorage(), handed, WHERE, 'lifts');
    expect(handed).toEqual({ [markKey(WHERE)]: { mark: 'keep' } });
  });

  it('lose nothing made earlier when the storage refuses every write', () => {
    const refusing: MarkStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    };
    const page = board(refusing);
    page.mark(WHERE, 'keep');
    expect(page.note({ ...WHERE, number: 5 }, 'flat')).toEqual({
      [markKey(WHERE)]: { mark: 'keep' },
      [markKey({ ...WHERE, number: 5 })]: { note: 'flat' },
    });
  });
});

describe('two boards on one storage (plan Task 21f)', () => {
  const second = { ...WHERE, number: 2 };
  const fifth = { ...WHERE, number: 5 };

  it("keep each other's marks, each handed back its own", () => {
    const storage = fakeStorage();
    const first = board(storage);
    const other = board(storage);

    first.mark(second, 'keep');
    expect(other.mark(fifth, 'love')).toEqual({ [markKey(fifth)]: { mark: 'love' } });

    expect(readMarks(storage)).toEqual({
      [markKey(second)]: { mark: 'keep' },
      [markKey(fifth)]: { mark: 'love' },
    });
  });

  it("a board clearing its own entry leaves the other's", () => {
    const storage = fakeStorage();
    const first = board(storage);
    const other = board(storage);

    first.mark(second, 'keep');
    other.note(fifth, 'flat');
    first.mark(second, 'keep');

    expect(readMarks(storage)).toEqual({ [markKey(fifth)]: { note: 'flat' } });
  });

  it("a board's stale copy of another key never undoes the other board's change to it", () => {
    const storage = fakeStorage({
      [BOARD_MARKS_KEY]: JSON.stringify({ [markKey(second)]: { mark: 'keep' } }),
    });
    const first = board(storage);
    const other = board(storage);

    first.mark(second, 'bin');
    other.note(fifth, 'flat');
    expect(readMarks(storage)).toEqual({
      [markKey(second)]: { mark: 'bin' },
      [markKey(fifth)]: { note: 'flat' },
    });

    first.mark(second, 'bin');
    other.note(fifth, 'flatter');
    expect(readMarks(storage)).toEqual({ [markKey(fifth)]: { note: 'flatter' } });
  });

  it("a write lays only its own entry over the stored marks: one made while the storage refused stays the page's", () => {
    const map = new Map<string, string>();
    let refuse = true;
    const storage: MarkStorage = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        if (refuse) throw new Error('full');
        map.set(key, value);
      },
    };
    const page = board(storage);

    page.mark(second, 'keep');
    refuse = false;
    // The page keeps both (plan Task 21a); the storage takes the entry written, as the stored marks with that one
    // entry changed (spec §1.7), so the refused one is kept there when it is next touched.
    expect(page.mark(fifth, 'bin')).toEqual({
      [markKey(second)]: { mark: 'keep' },
      [markKey(fifth)]: { mark: 'bin' },
    });
    expect(readMarks(storage)).toEqual({ [markKey(fifth)]: { mark: 'bin' } });
  });
});

describe('the storage', () => {
  it("writes only the board's own key", () => {
    const storage = fakeStorage();
    const page = board(storage);
    page.mark(WHERE, 'keep');
    page.note(WHERE, 'lifts');
    expect(BOARD_MARKS_KEY).toBe('trace-atlas.tune-board.v1');
    expect(storage.written).toEqual([BOARD_MARKS_KEY, BOARD_MARKS_KEY]);
    expect(storage.written).not.toContain(STORAGE_KEY);
  });

  it('keeps the other keys it holds as they were', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '{"saves":[]}' });
    board(storage).mark(WHERE, 'keep');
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
    expect(readMarks(storage)).toEqual({
      [good]: { mark: 'keep', note: 'lifts' },
      e: { mark: 'bin' },
    });
  });

  it('marks over broken stored text without throwing', () => {
    const storage = fakeStorage({ [BOARD_MARKS_KEY]: '{not json' });
    expect(() => board(storage).mark(WHERE, 'keep')).not.toThrow();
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
    const page = board(broken);
    expect(page.mark(WHERE, 'keep')).toEqual({ [markKey(WHERE)]: { mark: 'keep' } });
    expect(page.note(WHERE, 'lifts')).toEqual({
      [markKey(WHERE)]: { mark: 'keep', note: 'lifts' },
    });
  });
});

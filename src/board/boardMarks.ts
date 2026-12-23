// ========================================
// MARKS AND NOTES (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7)
// ========================================
// Pure: a candidate's mark and note, kept in a storage handed in. No React, no store, no engine state.
import type { ThemeId } from '../data/bands/themes';
import type { TuneType } from '../engine/songSingers';
import type { SongCharacter } from '../types/song';

/** The board's one local storage key (spec §7.2), apart from the session store's `trace-atlas.sessions.v1`. Factory
 *  Reset's `localStorage.clear()` clears it with the rest. */
export const BOARD_MARKS_KEY = 'trace-atlas.tune-board.v1';

/** A mark on a candidate (§1.7): Keep, Bin or Love. */
export type Mark = 'keep' | 'bin' | 'love';

const MARKS: ReadonlySet<string> = new Set<Mark>(['keep', 'bin', 'love']);

/** A candidate's mark and note, each kept only when it has one. */
export interface MarkEntry {
  readonly mark?: Mark;
  readonly note?: string;
}

/** Every candidate's mark and note, by markKey. Plain JSON. */
export type BoardMarks = Readonly<Record<string, MarkEntry>>;

/** The part of `localStorage` the marks use, handed in so a test can give a fake. */
export type MarkStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Which candidate a mark is on (§1.7): the world (its seed, x, y and theme: under another theme the same place plays
 *  its songs in other bands), the song's number, the tune type, the style, the round and the candidate's number. */
export interface MarkWhere {
  readonly seed: string;
  readonly x: number;
  readonly y: number;
  readonly theme: ThemeId;
  readonly song: number;
  readonly type: TuneType;
  readonly style: SongCharacter;
  readonly round: number;
  readonly number: number;
}

/** The key a candidate's mark and note are kept under (§1.7): its nine parts as a JSON list, so a seed holding any
 *  separator never runs into the part after it. */
export function markKey(where: MarkWhere): string {
  const { seed, x, y, theme, song, type, style, round, number } = where;
  return JSON.stringify([seed, x, y, theme, song, type, style, round, number]);
}

/** A stored entry as a MarkEntry, keeping a known mark and a text note; none when it keeps neither. */
function entryOf(value: unknown): MarkEntry | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  const { mark, note } = value as Record<string, unknown>;
  const entry: MarkEntry = {
    ...(typeof mark === 'string' && MARKS.has(mark) ? { mark: mark as Mark } : {}),
    ...(typeof note === 'string' && note !== '' ? { note } : {}),
  };
  return entry.mark === undefined && entry.note === undefined ? undefined : entry;
}

/** The stored marks and notes (§1.7). None at all on absence, text that is not a JSON object, or a storage that
 *  throws; an entry it cannot read is dropped and the rest kept. Never throws. */
export function readMarks(storage: MarkStorage): BoardMarks {
  let parsed: unknown;
  try {
    parsed = JSON.parse(storage.getItem(BOARD_MARKS_KEY) ?? '{}');
  } catch {
    return {};
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const marks: Record<string, MarkEntry> = {};
  for (const [key, value] of Object.entries(parsed)) {
    const entry = entryOf(value);
    if (entry !== undefined) marks[key] = entry;
  }
  return marks;
}

/** The marks with `where`'s entry made `entry` (dropped when it keeps neither mark nor note), written under the
 *  board's key. A storage that throws on the write (full, blocked) is ignored: the marks come back all the same. */
function writeEntry(storage: MarkStorage, where: MarkWhere, entry: MarkEntry): BoardMarks {
  const key = markKey(where);
  const { [key]: _old, ...rest } = readMarks(storage);
  const kept = entryOf(entry);
  const marks: BoardMarks = kept === undefined ? rest : { ...rest, [key]: kept };
  try {
    storage.setItem(BOARD_MARKS_KEY, JSON.stringify(marks));
  } catch {
    /* storage unavailable: the marks last this page's life */
  }
  return marks;
}

/** Marks the candidate at `where` with `mark` (§1.7): the same mark again clears it; another replaces it. Its note
 *  stays. Hands back the marks as they now stand. */
export function setMark(storage: MarkStorage, where: MarkWhere, mark: Mark): BoardMarks {
  const old = readMarks(storage)[markKey(where)];
  return writeEntry(storage, where, { note: old?.note, mark: old?.mark === mark ? undefined : mark });
}

/** Sets the note of the candidate at `where` (§1.7); an empty note clears it. Its mark stays. Hands back the marks as
 *  they now stand. */
export function setNote(storage: MarkStorage, where: MarkWhere, note: string): BoardMarks {
  const old = readMarks(storage)[markKey(where)];
  return writeEntry(storage, where, { mark: old?.mark, note });
}

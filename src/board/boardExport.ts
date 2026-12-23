// ========================================
// THE EXPORT (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7; plan Task 17)
// ========================================
// Pure: the export's object and its file name. The download itself (a Blob and a link's click) is Board's (plan Task
// 20). No React, no store, no engine state.
import type { ThemeId } from '../data/bands/themes';
import type { TuneStyle } from '../data/tuneStyles';
import type { TuneType } from '../engine/songSingers';
import { markKey, type BoardMarks, type Mark } from './boardMarks';
import type { BoardCandidate, BoardRound, DialName, DialValue } from './boardRound';
import type { TuneReading } from './tuneReading';
import type { SongCharacter } from '../types/song';

/** What an export is built from (§1.7): the world's identity and key, the song's number, the section (its number
 *  counted from 1 as `?debug` counts it, its type, its written progression in pin form, its passes and its hold), the
 *  round, its eight candidates and their readings in the same order (none for a candidate whose tune was not written),
 *  the marks and notes as readMarks gives them, and the time of the export. */
export interface BoardExportInput {
  readonly world: {
    readonly seed: string;
    readonly x: number;
    readonly y: number;
    readonly theme: ThemeId;
    readonly worldKey: string;
  };
  readonly song: number;
  readonly section: {
    readonly index: number;
    readonly type: TuneType;
    readonly written: string;
    readonly passes: number;
    readonly hold: number;
  };
  readonly round: Pick<BoardRound, 'style' | 'round'>;
  readonly candidates: readonly BoardCandidate[];
  readonly readings: readonly (TuneReading | undefined)[];
  readonly marks: BoardMarks;
  readonly exportedAt: Date;
}

/** One candidate in the export (§1.7): `centre` on the centre alone, `reading` where its tune was written, `verdict`
 *  and `note` where it has them. */
export interface BoardExportCandidate {
  number: number;
  centre?: true;
  stream: string;
  dials: Partial<Record<DialName, DialValue>>;
  style: TuneStyle;
  reading?: TuneReading;
  faults: string[];
  verdict?: Mark;
  note?: string;
}

/** The export's object (§1.7), `version: 1`, field for field. Plain JSON. */
export interface BoardExport {
  version: 1;
  exportedAt: string;
  world: { seed: string; x: number; y: number; theme: ThemeId; worldKey: string };
  song: number;
  section: { index: number; type: TuneType; written: string; passes: number; hold: number };
  style: SongCharacter;
  round: number;
  candidates: BoardExportCandidate[];
}

/** A plain copy of `value`: an export shares no object with the board's own candidates, readings or round. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * The export of the picked world, song, type and round (§1.7). Every candidate is in it, in the order given, marked or
 * not; each holds its number, `centre` (the centre alone), its stream, the dials the round moves with its own values,
 * the whole style its tune was written from, its reading (where there is one) and its faults, then its mark as
 * `verdict` and its note where it has them, read from `marks` under markKey of the world, song, type, style, round
 * and its number. An unmarked candidate has no `verdict` key at all.
 */
export function boardExport(input: BoardExportInput): BoardExport {
  const { world, song, section, round, candidates, readings, marks } = input;
  return plain({
    version: 1,
    exportedAt: input.exportedAt.toISOString(),
    world: { seed: world.seed, x: world.x, y: world.y, theme: world.theme, worldKey: world.worldKey },
    song,
    section: {
      index: section.index,
      type: section.type,
      written: section.written,
      passes: section.passes,
      hold: section.hold,
    },
    style: round.style,
    round: round.round,
    candidates: candidates.map((candidate, i): BoardExportCandidate => {
      const reading = readings[i];
      const entry =
        marks[
          markKey({
            seed: world.seed,
            x: world.x,
            y: world.y,
            theme: world.theme,
            song,
            type: section.type,
            style: round.style,
            round: round.round,
            number: candidate.number,
          })
        ];
      return {
        number: candidate.number,
        ...(candidate.centre ? { centre: true as const } : {}),
        stream: candidate.stream,
        dials: candidate.dials,
        style: candidate.style,
        ...(reading !== undefined ? { reading } : {}),
        faults: [...candidate.faults],
        ...(entry?.mark !== undefined ? { verdict: entry.mark } : {}),
        ...(entry?.note !== undefined ? { note: entry.note } : {}),
      };
    }),
  });
}

/** The export's file name (§1.7): `tune-board-<style>-<round>-<seed>-<x>-<y>-<theme>-song<n>-<type>.json`. */
export function exportFileName(input: BoardExportInput): string {
  const { world, song, section, round } = input;
  const parts = [round.style, round.round, world.seed, world.x, world.y, world.theme, `song${song}`, section.type];
  return `tune-board-${parts.join('-')}.json`;
}

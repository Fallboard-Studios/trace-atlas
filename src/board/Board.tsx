// ========================================
// IMPORTS
// ========================================
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_WORLD, type BoardWorld } from './boardWorld';
import { BOARD_WORDS } from './boardWords';
import { candidatesOf, type BoardCandidate, type BoardRound } from './boardRound';
import { boardExport, exportFileName, type BoardExport } from './boardExport';
import {
  markKey,
  readMarks,
  setMark,
  setNote,
  type Mark,
  type MarkStorage,
  type MarkWhere,
} from './boardMarks';
import { tuneReading, type TuneReading } from './tuneReading';
import { newestRound } from './rounds';
import { CandidateRow, type PlayWay } from './CandidateRow';
import { isDebugEnabled } from '../utils/debugParams';
import type { TuneType } from '../engine/songSingers';
import type { SongPin } from '../types/song';
import './Board.css';

// ========================================
// HELPERS
// ========================================

/** The section types a tune is written for, in the order the pick lists them. */
const TYPES = Object.keys(BOARD_WORDS.picks.types) as TuneType[];

/** The round the board plays by default (spec §1.4): Hymn's newest. */
const HYMN = newestRound('hymn');

/** One console line of a listen's report, under `?debug` (spec §7.1, rulings 6 and 8). */
function log(line: string): void {
  console.log(`[board] ${line}`);
}

/** The export written to a file the browser downloads (spec §1.7). */
function downloadJson(name: string, data: BoardExport): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The pin a listen of `candidate` is played under (spec §1.6, step 2), and its reading worked out under: with the
 *  address pin's `cast` and `join` (spec §7.1, ruling 14), before the candidate, which `copyPin` writes last, so the pin
 *  reads back from the engine as the same JSON (plan Task 21g). */
function pinOf(
  song: number,
  section: number,
  type: TuneType,
  candidate: BoardCandidate,
  castJoin: Pick<SongPin, 'cast' | 'join'>
): SongPin {
  const { style, stream, key } = candidate;
  return {
    progressions: {},
    song: String(song),
    section: String(section),
    once: true,
    ...castJoin,
    candidate: { type, style, stream, key },
  };
}

/** `pin` played `way` (spec §7.1, ruling 15): as it is for the song's way; else with its `develop`, put before the
 *  candidate so the pin still reads back as the same JSON (plan Task 21g). Readings are never worked out under it. */
function wayPin(pin: SongPin, way: PlayWay): SongPin {
  if (way === 'song') return pin;
  const { candidate, ...head } = pin;
  return { ...head, develop: way, ...(candidate ? { candidate } : {}) };
}

// ========================================
// COMPONENT
// ========================================

export interface BoardProps {
  /** The world the board reads and plays (boardWorld.ts's); a fake in a test. */
  readonly world?: BoardWorld;
  /** The round heard (spec §1.4): the newest round of Hymn, the style the board's rounds are on; another in a test. */
  readonly round?: BoardRound;
  /** Where the marks and notes are kept (spec §1.7): the page's local storage. */
  readonly storage?: MarkStorage;
  /** Hands the export to the listener: a file the browser downloads. */
  readonly download?: (name: string, data: BoardExport) => void;
}

/**
 * The listening board (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.6, §1.7; plan Task 20): the picks (a song, 1 by
 * default, and a section type, the chorus by default), and for the song's first section of that type the round's eight
 * candidates (the newest Hymn round's by default), each read from its own tune under the very pin it is played under.
 * Play on a row starts a listen of it from the top, and Undeveloped and Developed the same listen with the tune as written
 * or as busy as development makes it (ruling 15); Replay, Previous and Next play the row last played or its nearest
 * neighbour with no fault, in the way it was played, wrapping at neither end; a faulty candidate is never played nor its tune written (spec
 * §1.4). The row playing is marked until the listen ends. Marks and notes live in the board's state, read from
 * `storage` once and written to it on each change (boardMarks.ts); the export is boardExport's. A song that plays no
 * section of the type shows the empty state. Under `?debug` the world's report of each measure is logged (plan Task
 * 7d). Reads its world only through `world` (spec §4); playAt runs one build at a time itself (plan Task 7b), so no
 * button guards it.
 */
export function Board({
  world = BOARD_WORLD,
  round = HYMN,
  storage = window.localStorage,
  download = downloadJson,
}: BoardProps) {
  const [song, setSong] = useState(1);
  const [type, setType] = useState<TuneType>('chorus');
  const [marks, setMarks] = useState(() => readMarks(storage));
  /** The row last played (its index), the way it was played, whether its listen is still going, and that listen's
   *  number (`listens`). */
  const [current, setCurrent] = useState<{
    index: number;
    way: PlayWay;
    playing: boolean;
    listen: number;
  } | null>(null);
  /** Plays so far this mount, so each listen has a number of its own: a listen's end clears only its own playing mark,
   *  never one a later Play made, on another row or on the same row of a new pick (plan Task 21c). A plain count, kept
   *  outside the state as nothing renders it. */
  const listens = useRef(0);

  useEffect(() => {
    world.build();
  }, [world]);

  const identity = useMemo(() => world.identity(), [world]);
  const castJoin = useMemo(() => world.castJoin(), [world]);
  const board = useMemo(() => {
    const number = world.firstSectionOf(song, type);
    if (number === undefined) return undefined;
    const candidates = candidatesOf(round, {
      worldKey: identity.worldKey,
      place: world.songPlace(song),
      type,
    });
    const pins = candidates.map((candidate) => pinOf(song, number, type, candidate, castJoin));
    // The picked section as the centre's pinned song lays it, for the export: a candidate changes no section's written
    // progression or passes, and the centre is never faulty (Task 14's round test).
    const section = world.songOf(song, pins[0]).sections[number - 1];
    // A faulty candidate is never played (spec §1.4), so its tune is never written: the maker is not handed its style.
    const readings = pins.map((pin, i): TuneReading | undefined => {
      if (candidates[i].faults.length > 0) return undefined;
      const sung = world.songOf(song, pin);
      const sings = world.sectionTune(song, sung, number - 1);
      return sings && tuneReading(sings.type, sings.tune, sung.sections[number - 1]);
    });
    return { number, section, candidates, pins, readings };
  }, [world, round, identity, castJoin, song, type]);

  /** A new pick (spec §1.6; plan Task 21b): a listen still playing, its tail included, is stopped first, so nothing of
   *  the old pick sounds unmarked and the new pick's songs are not worked out under playing audio. */
  const pick = (nextSong: number, nextType: TuneType) => {
    if (current?.playing) world.stopListen().catch((error: unknown) => console.error(error));
    setSong(nextSong);
    setType(nextType);
    setCurrent(null);
  };

  const play = (index: number, way: PlayWay) => {
    if (!board) return;
    const listen = ++listens.current;
    setCurrent({ index, way, playing: true, listen });
    const end = () =>
      setCurrent((now) => (now?.listen === listen ? { ...now, playing: false } : now));
    world
      .playAt(wayPin(board.pins[index], way), end, isDebugEnabled() ? log : undefined)
      .then((laid) => {
        if (!laid) end();
      })
      .catch((error: unknown) => {
        end();
        console.error(error);
      });
  };

  const { seed, x, y, theme } = identity;
  const whereOf = (number: number): MarkWhere => ({
    seed,
    x,
    y,
    theme,
    song,
    type,
    style: round.style,
    round: round.round,
    number,
  });

  const exportRound = () => {
    if (!board) return;
    const { section } = board;
    const input = {
      world: identity,
      song,
      section: {
        index: board.number,
        type,
        written: `${section.written.key}:${section.written.roles.join('-')}`,
        passes: section.passes,
        hold: world.hold(),
      },
      round,
      candidates: board.candidates,
      readings: board.readings,
      marks,
      exportedAt: new Date(),
    };
    download(exportFileName(input), boardExport(input));
  };

  /** The nearest row past the one last played, `step` a row at a time, that has no fault (spec §1.4); none past either
   *  end, which never wraps. */
  const neighbour = (step: number) => {
    if (!board || current === null) return undefined;
    for (let i = current.index + step; i >= 0 && i < board.candidates.length; i += step) {
      if (board.candidates[i].faults.length === 0) return i;
    }
    return undefined;
  };
  const previous = neighbour(-1);
  const next = neighbour(1);
  const buttons = BOARD_WORDS.buttons;

  return (
    <main className="board">
      <h1>{BOARD_WORDS.title}</h1>
      <div className="board-picks">
        <label>
          {BOARD_WORDS.picks.song}{' '}
          <input
            type="number"
            min={0}
            value={song}
            onChange={(e) => pick(Math.max(0, Math.floor(Number(e.target.value))), type)}
          />
        </label>
        <label>
          {BOARD_WORDS.picks.type}{' '}
          <select value={type} onChange={(e) => pick(song, e.target.value as TuneType)}>
            {TYPES.map((each) => (
              <option key={each} value={each}>
                {BOARD_WORDS.picks.types[each]}
              </option>
            ))}
          </select>
        </label>
        <span className="board-round">{BOARD_WORDS.picks.round(round.style, round.round)}</span>
        <button
          type="button"
          disabled={current === null}
          onClick={() => current && play(current.index, current.way)}
        >
          {buttons.replay}
        </button>
        <button
          type="button"
          disabled={previous === undefined}
          onClick={() => current && previous !== undefined && play(previous, current.way)}
        >
          {buttons.previous}
        </button>
        <button
          type="button"
          disabled={next === undefined}
          onClick={() => current && next !== undefined && play(next, current.way)}
        >
          {buttons.next}
        </button>
        <button type="button" disabled={!board} onClick={exportRound}>
          {buttons.export}
        </button>
      </div>

      {board ? (
        board.candidates.map((candidate, i) => {
          const entry = marks[markKey(whereOf(candidate.number))];
          return (
            <CandidateRow
              key={candidate.number}
              candidate={candidate}
              centreDials={board.candidates[0].dials}
              reading={board.readings[i]}
              mark={entry?.mark}
              note={entry?.note ?? ''}
              playing={current?.index === i && current.playing}
              way={current?.index === i ? current.way : undefined}
              onMark={(mark: Mark) =>
                setMarks(setMark(storage, marks, whereOf(candidate.number), mark))
              }
              onNote={(note) => setMarks(setNote(storage, marks, whereOf(candidate.number), note))}
              onPlay={(way) => play(i, way)}
            />
          );
        })
      ) : (
        <p className="board-empty">
          {BOARD_WORDS.empty.noSection(song, BOARD_WORDS.picks.types[type])}
        </p>
      )}
    </main>
  );
}

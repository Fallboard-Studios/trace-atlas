import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Board, type BoardProps } from './Board';
import type { BoardWorld } from './boardWorld';
import { BOARD_WORDS } from './boardWords';
import { candidatesOf, type BoardCandidate, type BoardRound } from './boardRound';
import { boardExport, exportFileName, type BoardExport } from './boardExport';
import { readMarks, type MarkStorage } from './boardMarks';
import { tuneReading, type TuneIdeaReading, type TuneReading } from './tuneReading';
import { newestRound } from './rounds';
import { songOf, songPlace } from '../engine/songForm';
import { pinFormOf } from '../engine/chordWalk';
import { sectionTune, type TuneType } from '../engine/songSingers';
import { getSongPin, setSongPin } from '../utils/debugParams';
import type { LaidSection, SectionType, SongPin, TuneCandidate } from '../types/song';

// The board (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.6, §1.7; plan Task 20): Kryndara's songs read through a
// fake world whose song and tune are the engine's own at Kryndara's key, under Classic's bands; its playAt a spy that
// lays a made-up section and never ends on its own; the marks kept in a fake storage.

const IDENTITY = { seed: 'kr1nd4ra', x: 12, y: 68, theme: 'classic', worldKey: '12:68' } as const;
const KEY = IDENTITY.worldKey;
const HOLD = 4;
const TYPES: readonly TuneType[] = ['verse', 'chorus', 'bridge'];

const firstOf = (song: number, type: SectionType): number | undefined => {
  const index = songOf(KEY, song, null).sections.findIndex((section) => section.type === type);
  return index < 0 ? undefined : index + 1;
};

type PlayAt = BoardWorld['playAt'];

/** A section as a listen lays it: the fake's every listen, which then runs until its `onEnd` is called. */
const LAID: LaidSection = {
  index: 0,
  start: 0,
  bars: 8,
  hold: HOLD,
  map: [],
  take: 1,
  groups: [],
  singers: [],
};

function fakeWorld(castJoin: ReturnType<BoardWorld['castJoin']> = {}) {
  const playAt = vi.fn<PlayAt>(async () => LAID);
  const stopListen = vi.fn<BoardWorld['stopListen']>(async () => {});
  const songOfSpy = vi.fn<BoardWorld['songOf']>((song, pin) => songOf(KEY, song, pin));
  const world: BoardWorld = {
    build: vi.fn(),
    identity: () => ({ ...IDENTITY }),
    castJoin: () => ({ ...castJoin }),
    hold: () => HOLD,
    songPlace: (song) => songPlace(KEY, song),
    songOf: songOfSpy,
    sectionTune: (song, sung, index) => sectionTune(KEY, songPlace(KEY, song), sung, index),
    firstSectionOf: firstOf,
    playAt,
    stopListen,
  };
  return { world, playAt, stopListen, songOf: songOfSpy };
}

function fakeStorage(): MarkStorage {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

const ROUND = newestRound('hymn');

/** The picked section's place, its first section of `type` (counted from 1) and its eight candidates. */
function picked(song: number, type: TuneType) {
  const place = songPlace(KEY, song);
  const section = firstOf(song, type)!;
  const candidates = candidatesOf(ROUND, { worldKey: KEY, place, type });
  return { section, candidates };
}

const tuneCandidate = (type: TuneType, c: BoardCandidate): TuneCandidate => ({
  type,
  style: c.style,
  stream: c.stream,
  key: c.key,
});

/** The pin a listen of candidate `c` of song `song`'s first `type` is played under. */
const pinOf = (song: number, type: TuneType, c: BoardCandidate): SongPin => ({
  progressions: {},
  song: String(song),
  section: String(firstOf(song, type)),
  once: true,
  candidate: tuneCandidate(type, c),
});

/** Candidate `c`'s reading, from its own pinned song. */
function readingOf(song: number, type: TuneType, c: BoardCandidate): TuneReading | undefined {
  const sung = songOf(KEY, song, pinOf(song, type, c));
  const index = firstOf(song, type)! - 1;
  const tune = sectionTune(KEY, songPlace(KEY, song), sung, index);
  return tune && tuneReading(tune.type, tune.tune, sung.sections[index]);
}

/** A strip's text alternative for an idea's reading (RhythmStrip's). */
const stripLabel = (idea: 'A' | 'B', read: TuneIdeaReading): string =>
  BOARD_WORDS.strip.label(
    idea,
    read.chords.map((chord) => ({ name: chord.name, kinds: chord.positions.map((p) => p.kind) }))
  );

const rows = () => screen.queryAllByRole('region', { name: /^Candidate \d+$/ });
const row = (n: number) => screen.getByRole('region', { name: BOARD_WORDS.row.candidate(n) });
const button = (name: string) => screen.getByRole('button', { name });

function renderBoard(props: Partial<BoardProps> = {}, castJoin: ReturnType<BoardWorld['castJoin']> = {}) {
  const { world, playAt, stopListen, songOf: songOfSpy } = fakeWorld(castJoin);
  const storage = props.storage ?? fakeStorage();
  const download = vi.fn<NonNullable<BoardProps['download']>>();
  const view = render(<Board world={world} storage={storage} download={download} {...props} />);
  return { ...view, world, playAt, stopListen, songOf: songOfSpy, storage, download };
}

/** The two picks, by their names. */
const songPick = () => screen.getByRole('spinbutton', { name: BOARD_WORDS.picks.song });
const typePick = () => screen.getByRole('combobox', { name: BOARD_WORDS.picks.type });

afterEach(() => {
  cleanup();
});

describe('Board', () => {
  it("shows eight rows for Kryndara's song 1 chorus, each with its own tune's reading", () => {
    renderBoard();

    expect(rows()).toHaveLength(8);
    const { candidates } = picked(1, 'chorus');
    const labels = new Set<string>();
    candidates.forEach((candidate, i) => {
      const reading = readingOf(1, 'chorus', candidate)!;
      expect(reading, `candidate ${i + 1}`).toBeDefined();
      const strips = within(row(i + 1))
        .getAllByRole('img')
        .map((strip) => strip.getAttribute('aria-label'));
      expect(strips, `candidate ${i + 1}`).toEqual([
        stripLabel('A', reading.A),
        stripLabel('B', reading.B),
      ]);
      labels.add(strips.join('|'));
    });
    // The candidates' tunes differ, so a row reading another's tune (the centre's, the unpinned song's) is seen.
    expect(labels.size).toBeGreaterThan(1);
  });

  it("plays row 3 under a pin of the song, the chorus's first section, once and candidate 3's, marked until it ends", async () => {
    const { playAt } = renderBoard();
    const { candidates } = picked(1, 'chorus');

    await act(async () => {
      fireEvent.click(within(row(3)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });

    expect(playAt).toHaveBeenCalledTimes(1);
    expect(playAt.mock.calls[0][0]).toEqual(pinOf(1, 'chorus', candidates[2]));
    expect(within(row(3)).getByText(BOARD_WORDS.row.playing)).toBeTruthy();

    const onEnd = playAt.mock.calls[0][1]!;
    act(() => onEnd());
    expect(within(row(3)).queryByText(BOARD_WORDS.row.playing)).toBeNull();
  });

  it("Next after row 3 plays candidate 4's, Replay the same, Previous candidate 3's", async () => {
    const { playAt } = renderBoard();
    const { candidates } = picked(1, 'chorus');

    await act(async () => {
      fireEvent.click(within(row(3)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.next)));
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.replay)));
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.previous)));

    expect(playAt.mock.calls.map((call) => call[0].candidate)).toEqual(
      [2, 3, 3, 2].map((i) => tuneCandidate('chorus', candidates[i]))
    );
    expect(within(row(3)).getByText(BOARD_WORDS.row.playing)).toBeTruthy();
    expect(within(row(4)).queryByText(BOARD_WORDS.row.playing)).toBeNull();
  });

  // Plan Task 21g: the engine keys its song memo on the pin's JSON (songOf), and setSongPin and each getSongPin copy
  // the pin (copyPin, which writes the candidate last), so the live listen's first read hits the song Board read only
  // if the pin reads back as the same JSON. (The memo's other parts, the world key and the bands, are the same on both
  // sides: melodyWorldKey and the engine's worldKey are worldKeyOf of the locale's coordinates.)
  it('hands playAt a pin that reads back from the engine as the same JSON, on every row', async () => {
    const { playAt } = renderBoard();
    for (let n = 1; n <= 8; n++) {
      await act(async () => {
        fireEvent.click(within(row(n)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
      });
    }
    expect(playAt).toHaveBeenCalledTimes(8);
    try {
      playAt.mock.calls.forEach(([pin], i) => {
        setSongPin(pin, true);
        expect(JSON.stringify(getSongPin()), `row ${i + 1}`).toBe(JSON.stringify(pin));
      });
    } finally {
      setSongPin(null, true);
    }
  });

  // Task 21j (spec §7.1, ruling 14): the address pin's cast and join ride every pin a listen and a reading are under.
  it("puts the world's cast and join on every pin it plays and reads under, before the candidate, and the pin reads back the same", async () => {
    const { candidates } = picked(1, 'chorus');
    const { playAt, songOf: songOfSpy } = renderBoard({}, { cast: 'two', join: 'harmony' });

    // The export's one call for the centre, then one reading for each candidate with no fault.
    expect(songOfSpy.mock.calls.length, 'the readings are worked out').toBe(1 + candidates.filter((c) => c.faults.length === 0).length);
    for (const [, read] of songOfSpy.mock.calls) {
      expect(read, 'every reading').toMatchObject({ cast: 'two', join: 'harmony' });
    }
    await act(async () => {
      fireEvent.click(within(row(3)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });

    const [pin] = playAt.mock.calls[0];
    expect(pin).toEqual({ ...pinOf(1, 'chorus', candidates[2]), cast: 'two', join: 'harmony' });
    expect(Object.keys(pin).at(-1), 'the candidate stays last').toBe('candidate');
    try {
      setSongPin(pin, true);
      expect(JSON.stringify(getSongPin())).toBe(JSON.stringify(pin));
    } finally {
      setSongPin(null, true);
    }
  });

  // Task 21k (spec §7.1, ruling 15): the tune undeveloped and developed, on the pin as develop.
  describe('the tune undeveloped and developed (plan Task 21k)', () => {
    const press = async (n: number, name: string) => {
      await act(async () => {
        fireEvent.click(within(row(n)).getByRole('button', { name }));
      });
    };

    it('Developed plays the row under its pin with develop busiest, Undeveloped plain, Play none', async () => {
      const { playAt } = renderBoard();
      const { candidates } = picked(1, 'chorus');
      await press(3, BOARD_WORDS.buttons.developed);
      await press(3, BOARD_WORDS.buttons.undeveloped);
      await press(3, BOARD_WORDS.buttons.play);
      const base = pinOf(1, 'chorus', candidates[2]);
      const { candidate, ...head } = base;
      expect(playAt.mock.calls.map(([pin]) => pin)).toStrictEqual([
        { ...head, develop: 'busiest', candidate },
        { ...head, develop: 'plain', candidate },
        base,
      ]);
      expect(within(row(3)).queryByText(BOARD_WORDS.row.playing)).toBeTruthy();
    });

    it('puts develop after cast and join and before the candidate, so the pin reads back as the same JSON', async () => {
      const { playAt } = renderBoard({}, { cast: 'two', join: 'harmony' });
      await press(3, BOARD_WORDS.buttons.developed);
      const [pin] = playAt.mock.calls[0];
      expect(Object.keys(pin).slice(-4)).toEqual(['cast', 'join', 'develop', 'candidate']);
      try {
        setSongPin(pin, true);
        expect(JSON.stringify(getSongPin())).toBe(JSON.stringify(pin));
      } finally {
        setSongPin(null, true);
      }
    });

    it('Replay and Next keep the way the row was played, and the row names it', async () => {
      const { playAt } = renderBoard();
      await press(3, BOARD_WORDS.buttons.developed);
      expect(within(row(3)).getByText(BOARD_WORDS.row.playingWays.busiest)).toBeTruthy();
      await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.replay)));
      await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.next)));
      await press(4, BOARD_WORDS.buttons.undeveloped);
      await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.previous)));
      expect(playAt.mock.calls.map(([pin]) => pin.develop)).toEqual([
        'busiest',
        'busiest',
        'busiest',
        'plain',
        'plain',
      ]);
      expect(within(row(3)).getByText(BOARD_WORDS.row.playingWays.plain)).toBeTruthy();
    });
  });

  it('with no cast or join, hands playAt the pin as before', async () => {
    const { playAt } = renderBoard();
    const { candidates } = picked(1, 'chorus');
    await act(async () => {
      fireEvent.click(within(row(3)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });
    expect(playAt.mock.calls[0][0]).toEqual(pinOf(1, 'chorus', candidates[2]));
  });

  it('Previous on row 1 and Next on row 8 ask for nothing, as neither end wraps', async () => {
    const { playAt } = renderBoard();

    await act(async () => {
      fireEvent.click(within(row(1)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.previous)));
    expect(playAt).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(within(row(8)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
    });
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.next)));
    expect(playAt).toHaveBeenCalledTimes(2);
  });

  describe('a change of pick (plan Task 21b)', () => {
    const playRow3 = async () => {
      await act(async () => {
        fireEvent.click(within(row(3)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
      });
    };

    it('during a listen stops it, and leaves no row playing', async () => {
      const { stopListen } = renderBoard();
      await playRow3();

      fireEvent.change(typePick(), { target: { value: 'verse' } });

      expect(stopListen).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(BOARD_WORDS.row.playing)).toBeNull();
    });

    it('of the song during a listen stops it', async () => {
      const { stopListen } = renderBoard();
      await playRow3();

      fireEvent.change(songPick(), { target: { value: '2' } });

      expect(stopListen).toHaveBeenCalledTimes(1);
    });

    it('with nothing played stops nothing', () => {
      const { stopListen } = renderBoard();

      fireEvent.change(typePick(), { target: { value: 'verse' } });
      fireEvent.change(songPick(), { target: { value: '2' } });

      expect(stopListen).not.toHaveBeenCalled();
    });

    it('after the listen has ended stops nothing', async () => {
      const { playAt, stopListen } = renderBoard();
      await playRow3();
      act(() => playAt.mock.calls[0][1]!());

      fireEvent.change(typePick(), { target: { value: 'verse' } });

      expect(stopListen).not.toHaveBeenCalled();
    });

    it('stops a listen once, though a second pick follows', async () => {
      const { stopListen } = renderBoard();
      await playRow3();

      fireEvent.change(typePick(), { target: { value: 'verse' } });
      fireEvent.change(songPick(), { target: { value: '2' } });

      expect(stopListen).toHaveBeenCalledTimes(1);
    });
  });

  describe("a superseded listen's end (plan Task 21c)", () => {
    const playOn = async (n: number) => {
      await act(async () => {
        fireEvent.click(within(row(n)).getByRole('button', { name: BOARD_WORDS.buttons.play }));
      });
    };
    /** The fake's next listen held: its build settles only when the test says, rejecting or laying nothing. */
    const holdNext = (playAt: ReturnType<typeof fakeWorld>['playAt']) => {
      let settle:
        | { reject: (error: Error) => void; resolve: (laid: undefined) => void }
        | undefined;
      playAt.mockImplementationOnce(
        () =>
          new Promise<LaidSection | undefined>((resolve, reject) => {
            settle = { reject, resolve };
          })
      );
      return () => settle!;
    };
    const playingIn = (n: number) => within(row(n)).queryByText(BOARD_WORDS.row.playing) !== null;
    // A failed build is logged (Board's catch): kept off the run's output, and restored even when a case fails.
    let quiet: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
      quiet.mockRestore();
    });

    it.each([
      [
        'rejects',
        (s: ReturnType<ReturnType<typeof holdNext>>) => s.reject(new Error('build failed')),
      ],
      ['lays nothing', (s: ReturnType<ReturnType<typeof holdNext>>) => s.resolve(undefined)],
    ])('on another row leaves the new row playing when the old build %s', async (_, settleOld) => {
      const { playAt } = renderBoard();
      const old = holdNext(playAt);
      await playOn(3);
      await playOn(4);

      await act(async () => settleOld(old()));

      expect(playingIn(4)).toBe(true);
      expect(playingIn(3)).toBe(false);
    });

    it('on the same row of a new pick leaves the new listen playing when the old build fails', async () => {
      const song = [2, 3, 4, 5, 6, 7].find((each) => firstOf(each, 'chorus') !== undefined)!;
      const { playAt } = renderBoard();
      const old = holdNext(playAt);
      await playOn(3);
      fireEvent.change(songPick(), { target: { value: String(song) } });
      await playOn(3);
      expect(playAt.mock.calls[1][0].song).toBe(String(song));

      await act(async () => old().reject(new Error('build failed')));

      expect(playingIn(3)).toBe(true);
    });
  });

  // A round whose A's headroom is drawn as high as 9: past the window's behind (4) a candidate has a fault, under it
  // none (candidateFaults), so some of its eight are faulty and some are not.
  const faulty: BoardRound = {
    style: 'hymn',
    round: 99,
    dials: { aHeadroom: { centre: 2, range: { min: 1, max: 9 } } },
  };
  const faultyCandidates = () =>
    candidatesOf(faulty, { worldKey: KEY, place: songPlace(KEY, 1), type: 'chorus' });

  it('Next and Previous skip a faulty row, and a faulty row is given no reading', async () => {
    const candidates = faultyCandidates();
    const ok = (i: number) => candidates[i].faults.length === 0;
    // Two playable rows with a faulty one or more between them.
    const from = candidates.findIndex((_, i) => ok(i) && i + 1 < candidates.length && !ok(i + 1));
    const to = candidates.findIndex((_, i) => i > from && ok(i));
    expect(from, 'a playable row before a faulty one').toBeGreaterThanOrEqual(0);
    expect(to, 'a playable row after it').toBeGreaterThan(from + 1);
    const { playAt } = renderBoard({ round: faulty });

    await act(async () => {
      fireEvent.click(
        within(row(from + 1)).getByRole('button', { name: BOARD_WORDS.buttons.play })
      );
    });
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.next)));
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.previous)));

    expect(playAt.mock.calls.map((call) => call[0].candidate)).toEqual(
      [from, to, from].map((i) => tuneCandidate('chorus', candidates[i]))
    );
    expect(within(row(from + 2)).getByText(BOARD_WORDS.empty.noReading)).toBeTruthy();
    expect(within(row(from + 2)).queryAllByRole('img')).toHaveLength(0);
  });

  it('Next asks for nothing when only faulty rows lie after the row played', async () => {
    const candidates = faultyCandidates();
    const playable = candidates.flatMap((c, i) => (c.faults.length === 0 ? [i] : []));
    const last = playable[playable.length - 1];
    expect(last, 'a playable row with only faulty rows after it').toBeLessThan(
      candidates.length - 1
    );
    const { playAt } = renderBoard({ round: faulty });

    await act(async () => {
      fireEvent.click(
        within(row(last + 1)).getByRole('button', { name: BOARD_WORDS.buttons.play })
      );
    });
    expect((button(BOARD_WORDS.buttons.next) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => fireEvent.click(button(BOARD_WORDS.buttons.next)));
    expect(playAt).toHaveBeenCalledTimes(1);
  });

  it('a Keep on a row is shown and survives a remount on the same storage', () => {
    const storage = fakeStorage();
    const first = renderBoard({ storage });
    const keep = () => within(row(2)).getByRole('button', { name: BOARD_WORDS.marks.keep });

    fireEvent.click(keep());
    expect(keep().getAttribute('aria-pressed')).toBe('true');
    first.unmount();

    renderBoard({ storage });
    expect(keep().getAttribute('aria-pressed')).toBe('true');
    expect(
      within(row(3))
        .getByRole('button', { name: BOARD_WORDS.marks.keep })
        .getAttribute('aria-pressed')
    ).toBe('false');
  });

  it('keeps every mark made when the storage refuses its writes (plan Task 21a)', () => {
    const refusing: MarkStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    };
    renderBoard({ storage: refusing });
    const markOn = (n: number, name: string) => within(row(n)).getByRole('button', { name });

    fireEvent.click(markOn(2, BOARD_WORDS.marks.keep));
    fireEvent.click(markOn(6, BOARD_WORDS.marks.love));
    fireEvent.change(within(row(5)).getByRole('textbox'), { target: { value: 'drags' } });

    expect(markOn(2, BOARD_WORDS.marks.keep).getAttribute('aria-pressed')).toBe('true');
    expect(markOn(6, BOARD_WORDS.marks.love).getAttribute('aria-pressed')).toBe('true');
    expect((within(row(5)).getByRole('textbox') as HTMLInputElement).value).toBe('drags');
  });

  it('a type the song does not play shows the empty state and no rows', () => {
    let absent: { song: number; type: TuneType } | undefined;
    for (let song = 1; song < 8 && !absent; song++) {
      const type = TYPES.find((each) => firstOf(song, each) === undefined);
      if (type) absent = { song, type };
    }
    expect(absent).toBeDefined();
    const { song, type } = absent!;
    renderBoard();

    fireEvent.change(screen.getByRole('spinbutton', { name: BOARD_WORDS.picks.song }), {
      target: { value: String(song) },
    });
    fireEvent.change(screen.getByRole('combobox', { name: BOARD_WORDS.picks.type }), {
      target: { value: type },
    });

    expect(rows()).toHaveLength(0);
    expect(
      screen.getByText(BOARD_WORDS.empty.noSection(song, BOARD_WORDS.picks.types[type]))
    ).toBeTruthy();
  });

  it('Export hands the download the object and file name boardExport gives for the marks made', () => {
    const { download, storage } = renderBoard();

    fireEvent.click(within(row(2)).getByRole('button', { name: BOARD_WORDS.marks.keep }));
    fireEvent.click(within(row(6)).getByRole('button', { name: BOARD_WORDS.marks.love }));
    fireEvent.change(within(row(5)).getByRole('textbox'), { target: { value: 'drags' } });
    fireEvent.click(button(BOARD_WORDS.buttons.export));

    expect(download).toHaveBeenCalledTimes(1);
    const [name, exported] = download.mock.calls[0] as [string, BoardExport];
    const { section, candidates } = picked(1, 'chorus');
    const laid = songOf(KEY, 1, pinOf(1, 'chorus', candidates[0])).sections[section - 1];
    const input = {
      world: IDENTITY,
      song: 1,
      section: {
        index: section,
        type: 'chorus' as const,
        written: exported.section.written,
        passes: laid.passes,
        hold: HOLD,
      },
      round: ROUND,
      candidates,
      readings: candidates.map((c) => readingOf(1, 'chorus', c)),
      marks: readMarks(storage),
      exportedAt: new Date(exported.exportedAt),
    };
    expect(exported).toEqual(boardExport(input));
    // The written progression in pin form (§1.7), checked against the pin grammar's own writer, the section type
    // aside, not against a copy of Board's template.
    expect(`chorus:${exported.section.written}`).toBe(pinFormOf('chorus', laid.written));
    expect(name).toBe(exportFileName(input));
    expect(exported.candidates.filter((c) => c.verdict !== undefined)).toHaveLength(2);
    expect(exported.candidates[4].note).toBe('drags');
  });
});

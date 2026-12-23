import { describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CandidateRow, type CandidateRowProps } from './CandidateRow';
import { BOARD_WORDS } from './boardWords';
import { candidatesOf, type BoardCandidate, type DialName, type DialValue } from './boardRound';
import { tuneReading, type TuneReading } from './tuneReading';
import { HYMN_01 } from './rounds/hymn-01';
import { chordOf } from '../engine/songWalks';
import { writeTune } from '../engine/tuneMaker';
import type { TuneSection } from '../engine/tuneBars';
import type { BuiltChord, Written } from '../types/song';

// One row of the board (docs/specs/AUDIO_OVERHAUL_LISTENING_BOARD.md §1.7, §1.4; plan Task 19): round 1's candidates
// at a made-up world, each tune written on its own stream over a hand-built chorus and read.

const WRITTEN: Written = { key: 'C', roles: ['I', 'vi7', 'IV', 'V'] };
const chords: BuiltChord[] = [];
WRITTEN.roles.forEach((role, i) => chords.push(chordOf(role, WRITTEN.key, 2, chords[i - 1])));
const SECTION: TuneSection = { written: WRITTEN, chords, colours: 2 };

const CANDIDATES = candidatesOf(HYMN_01, { worldKey: 'row-test', place: 1, type: 'chorus' });
const CENTRE = CANDIDATES[0];
const SECOND = CANDIDATES[1];

const readingOf = (candidate: BoardCandidate): TuneReading =>
  tuneReading('chorus', writeTune(WRITTEN, candidate.style, candidate.stream), SECTION);

/** A dial's value as the board says it. */
const say = (dial: DialName, value: DialValue): string =>
  (BOARD_WORDS.dials[dial].say as (v: DialValue) => string)(value);

const renderRow = (overrides: Partial<CandidateRowProps> = {}) => {
  const props: CandidateRowProps = {
    candidate: SECOND,
    centreDials: CENTRE.dials,
    reading: readingOf(SECOND),
    note: '',
    playing: false,
    onMark: vi.fn(),
    onNote: vi.fn(),
    onPlay: vi.fn(),
    ...overrides,
  };
  render(<CandidateRow {...props} />);
  return {
    props,
    row: screen.getByRole('region', { name: BOARD_WORDS.row.candidate(props.candidate.number) }),
  };
};

/** The row's entry for `dial`: its value and the centre's beside it, as shown. */
const dialEntry = (row: HTMLElement, dial: DialName) => {
  const entry = [...row.querySelectorAll('.candidate-row-dial')].find(
    (el) =>
      el.querySelector('.candidate-row-dial-name')?.textContent === BOARD_WORDS.dials[dial].name
  );
  if (!entry) throw new Error(`no entry for ${dial}`);
  return {
    value: entry.querySelector('.candidate-row-dial-value')?.textContent,
    centre: entry.querySelector('.candidate-row-dial-centre')?.textContent,
  };
};

/** The row's part for idea `idea`: its cells, its marks and its strip. */
const ideaPart = (row: HTMLElement, idea: 'A' | 'B'): HTMLElement => {
  const part = row.querySelector<HTMLElement>(`.candidate-row-idea-${idea}`);
  if (!part) throw new Error(`no part for ${idea}`);
  return part;
};

describe('CandidateRow', () => {
  it('shows every moved dial with this candidate\u2019s value in words and the centre\u2019s beside it', () => {
    const { row } = renderRow();
    const moved = Object.keys(SECOND.dials) as DialName[];
    expect(moved.length).toBeGreaterThan(0);
    // The draws differ from the centre somewhere, so a row showing the centre's values in place of its own is caught.
    expect(
      moved.some((dial) => say(dial, SECOND.dials[dial]!) !== say(dial, CENTRE.dials[dial]!))
    ).toBe(true);
    for (const dial of moved) {
      expect(dialEntry(row, dial)).toEqual({
        value: say(dial, SECOND.dials[dial]!),
        centre: BOARD_WORDS.row.centreValue(say(dial, CENTRE.dials[dial]!)),
      });
    }
    expect(row.querySelectorAll('.candidate-row-dial')).toHaveLength(moved.length);
  });

  it('names its number, and no centre on a drawn candidate\u2019s row', () => {
    const { row } = renderRow();
    expect(within(row).getByRole('heading').textContent).toBe(BOARD_WORDS.row.candidate(2));
    expect(within(row).queryByText(BOARD_WORDS.row.centre)).toBeNull();
  });

  it('on the centre\u2019s own row, says it is the centre and shows its values with none beside', () => {
    const { row } = renderRow({ candidate: CENTRE, reading: readingOf(CENTRE) });
    expect(within(row).getByRole('heading').textContent).toContain(BOARD_WORDS.row.centre);
    const dial = Object.keys(CENTRE.dials)[0] as DialName;
    expect(dialEntry(row, dial).value).toBe(say(dial, CENTRE.dials[dial]!));
    expect(row.querySelector('.candidate-row-dial-centre')).toBeNull();
  });

  it('shows the family and each idea\u2019s cells its tune drew, and a strip for A and for B', () => {
    const reading = readingOf(SECOND);
    const { row } = renderRow({ reading });
    expect(within(row).getByText(reading.family)).toBeTruthy();
    expect(within(row).getAllByRole('img')).toHaveLength(2);
    const stripLabel = (idea: 'A' | 'B') =>
      BOARD_WORDS.strip.label(
        idea,
        reading[idea].chords.map((chord) => ({
          name: chord.name,
          kinds: chord.positions.map((position) => position.kind),
        }))
      );
    // A's and B's rhythms differ here, so a B strip drawn from A's chords is caught.
    expect(stripLabel('A').slice(1)).not.toBe(stripLabel('B').slice(1));
    for (const idea of ['A', 'B'] as const) {
      const part = ideaPart(row, idea);
      const { busy, plain } = reading[idea].cells;
      expect(within(part).getByText(BOARD_WORDS.row.cells(busy, plain))).toBeTruthy();
      expect(within(part).getByRole('img').getAttribute('aria-label')).toBe(stripLabel(idea));
    }
  });

  it('shows flat, low, the redraws and the swap on the idea kept so, and none where it is not', () => {
    const plain = readingOf(SECOND);
    const reading: TuneReading = {
      ...plain,
      A: { ...plain.A, flat: true, redraws: 4, low: undefined, swap: undefined },
      B: { ...plain.B, low: true, swap: true, flat: undefined, redraws: undefined },
    };
    const { row } = renderRow({ reading });
    const a = ideaPart(row, 'A');
    const b = ideaPart(row, 'B');
    expect(within(a).queryByText(BOARD_WORDS.row.flat)).toBeTruthy();
    expect(within(a).queryByText(BOARD_WORDS.row.redraws(4))).toBeTruthy();
    expect(within(a).queryByText(BOARD_WORDS.row.low)).toBeNull();
    expect(within(a).queryByText(BOARD_WORDS.row.swap)).toBeNull();
    expect(within(b).queryByText(BOARD_WORDS.row.low)).toBeTruthy();
    expect(within(b).queryByText(BOARD_WORDS.row.swap)).toBeTruthy();
    expect(within(b).queryByText(BOARD_WORDS.row.flat)).toBeNull();
    expect(within(b).queryByText(/redrawn/)).toBeNull();
  });

  it('says so when no tune was written, with no strips', () => {
    const { row } = renderRow({ reading: undefined });
    expect(within(row).getByText(BOARD_WORDS.empty.noReading)).toBeTruthy();
    expect(within(row).queryAllByRole('img')).toHaveLength(0);
  });

  it('calls onMark with the mark of the button pressed', () => {
    const { row, props } = renderRow();
    fireEvent.click(within(row).getByRole('button', { name: BOARD_WORDS.marks.keep }));
    fireEvent.click(within(row).getByRole('button', { name: BOARD_WORDS.marks.bin }));
    fireEvent.click(within(row).getByRole('button', { name: BOARD_WORDS.marks.love }));
    expect(props.onMark).toHaveBeenNthCalledWith(1, 'keep');
    expect(props.onMark).toHaveBeenNthCalledWith(2, 'bin');
    expect(props.onMark).toHaveBeenNthCalledWith(3, 'love');
  });

  it('reads the pressed mark as pressed and the others as not', () => {
    const { row } = renderRow({ mark: 'love' });
    const pressed = (name: string) =>
      within(row).getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed(BOARD_WORDS.marks.love)).toBe('true');
    expect(pressed(BOARD_WORDS.marks.keep)).toBe('false');
    expect(pressed(BOARD_WORDS.marks.bin)).toBe('false');
  });

  it('shows its note in a named box, and typing calls onNote with the text', () => {
    const { row, props } = renderRow({ note: 'drags' });
    const box = within(row).getByRole('textbox', { name: BOARD_WORDS.row.note(2) });
    expect((box as HTMLInputElement).value).toBe('drags');
    fireEvent.change(box, { target: { value: 'drags at the end' } });
    expect(props.onNote).toHaveBeenCalledWith('drags at the end');
  });

  it('plays a sound candidate when Play is pressed', () => {
    const { row, props } = renderRow();
    const play = within(row).getByRole('button', { name: BOARD_WORDS.buttons.play });
    expect((play as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(play);
    expect(props.onPlay).toHaveBeenCalledTimes(1);
    expect(props.onPlay).toHaveBeenCalledWith('song');
    expect(within(row).queryByText(BOARD_WORDS.row.faults)).toBeNull();
  });

  // Task 21k (spec §7.1, ruling 15): the tune undeveloped and developed, beside Play.
  it('plays the tune undeveloped and developed from their own buttons', () => {
    const { row, props } = renderRow();
    fireEvent.click(within(row).getByRole('button', { name: BOARD_WORDS.buttons.undeveloped }));
    fireEvent.click(within(row).getByRole('button', { name: BOARD_WORDS.buttons.developed }));
    expect(vi.mocked(props.onPlay).mock.calls).toEqual([['plain'], ['busiest']]);
  });

  it('disables Undeveloped and Developed on a faulty candidate, as Play', () => {
    const { row, props } = renderRow({
      candidate: { ...SECOND, faults: [BOARD_WORDS.faults.cells] },
    });
    for (const name of [BOARD_WORDS.buttons.undeveloped, BOARD_WORDS.buttons.developed]) {
      const each = within(row).getByRole('button', { name });
      expect((each as HTMLButtonElement).disabled, name).toBe(true);
      fireEvent.click(each);
    }
    expect(props.onPlay).not.toHaveBeenCalled();
  });

  it('names the way it is playing when it is not the song\u2019s', () => {
    for (const way of ['plain', 'busiest'] as const) {
      const { row } = renderRow({ playing: true, way });
      expect(within(row).getByText(BOARD_WORDS.row.playingWays[way]), way).toBeTruthy();
      expect(within(row).queryByText(BOARD_WORDS.row.playing), way).toBeNull();
      cleanup();
    }
    renderRow({ playing: true, way: 'song' });
    expect(screen.getByText(BOARD_WORDS.row.playing)).toBeTruthy();
  });

  it('shows a faulty candidate\u2019s faults and disables its Play', () => {
    const fault = BOARD_WORDS.faults.cells;
    const { row, props } = renderRow({ candidate: { ...SECOND, faults: [fault] } });
    expect(within(row).getByText(fault)).toBeTruthy();
    const play = within(row).getByRole('button', { name: BOARD_WORDS.buttons.play });
    expect((play as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(play);
    expect(props.onPlay).not.toHaveBeenCalled();
  });

  it('says it is playing while it plays', () => {
    const { row } = renderRow({ playing: true });
    expect(within(row).getByText(BOARD_WORDS.row.playing)).toBeTruthy();
  });

  it('says nothing of playing when it is not', () => {
    const { row } = renderRow({ playing: false });
    expect(within(row).queryByText(BOARD_WORDS.row.playing)).toBeNull();
  });

  it('gives every control a name and a native element a keyboard reaches', () => {
    const { row } = renderRow();
    const buttons = within(row).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      BOARD_WORDS.buttons.play,
      BOARD_WORDS.buttons.undeveloped,
      BOARD_WORDS.buttons.developed,
      BOARD_WORDS.marks.keep,
      BOARD_WORDS.marks.bin,
      BOARD_WORDS.marks.love,
    ]);
    for (const control of [...buttons, within(row).getByRole('textbox')]) {
      expect(['BUTTON', 'INPUT']).toContain(control.tagName);
    }
  });
});
